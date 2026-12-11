import * as THREE from 'three';
import { makeGradientMap, ComicPost, buildSky } from './comic.js';
import { buildRoad, pointAt, tangentAt, rightAt, roadY, LANE, ROAD_START } from './road.js';
import { buildTerrain, buildWater, envAt, makeEnv } from './zones.js';
import { buildProps, buildClouds, Reserve } from './props.js';
import { buildSigns, reserveSigns } from './signs.js';
import { buildCar } from './car.js';
import { clamp, lerp, smooth, easeInOut } from './util.js';

const DEG = Math.PI / 180;
const UP = new THREE.Vector3(0, 1, 0);

// hand the main thread back between build steps so the page stays responsive while loading
const breathe = () => new Promise((r) => setTimeout(r, 0));

export async function createWorld(canvas, { stops, gantries, art, lowPower }) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
  renderer.setClearColor(0x000000, 1);
  renderer.shadowMap.enabled = !lowPower;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  const aniso = Math.min(8, renderer.capabilities.getMaxAnisotropy());

  const scene = new THREE.Scene();
  scene.fog = new THREE.Fog(0xffffff, 160, 1000);
  const camera = new THREE.PerspectiveCamera(50, 1, 0.5, 1500);

  const gradientMap = makeGradientMap();
  const hemi = new THREE.HemisphereLight(0xffffff, 0x888888, 1.3);
  scene.add(hemi);
  const sun = new THREE.DirectionalLight(0xffffff, 2.5);
  sun.castShadow = !lowPower;
  sun.shadow.mapSize.set(2048, 2048);
  Object.assign(sun.shadow.camera, { left: -60, right: 60, top: 60, bottom: -60, near: 1, far: 400 });
  sun.shadow.bias = -0.0006;
  sun.shadow.normalBias = 0.06;
  scene.add(sun, sun.target);

  // --- world content ---
  const reserve = new Reserve();
  reserveSigns(reserve, { stops, gantries, art });
  // start the sign art (fonts + images) loading while the terrain is built
  const signsReady = buildSigns({ stops, gantries, art, gradientMap, aniso });
  await breathe();
  scene.add(await buildTerrain(gradientMap, lowPower));
  await breathe();
  const water = buildWater();
  scene.add(water);
  scene.add(buildRoad(gradientMap));
  await breathe();
  const props = await buildProps({ gradientMap, reserve, lowPower });
  scene.add(props.root);
  await breathe();
  const clouds = buildClouds(gradientMap);
  scene.add(clouds.mesh);
  const sky = buildSky();
  scene.add(sky);
  const car = buildCar(gradientMap);
  car.blob.visible = lowPower;
  scene.add(car.object);
  const signs = await signsReady;
  scene.add(signs.group);
  await breathe();

  const post = new ComicPost(renderer);
  const env = makeEnv();
  let quality = 1;
  const gl = renderer.getContext();
  const timer = gl.getExtension('EXT_disjoint_timer_query_webgl2');
  const pending = [];
  const gpu = { last: 0, count: 0 };

  // --- scratch ---
  const carPos = new THREE.Vector3(), T = new THREE.Vector3(), Rv = new THREE.Vector3();
  const chasePos = new THREE.Vector3(), chaseLook = new THREE.Vector3();
  const introPos = new THREE.Vector3(), introLook = new THREE.Vector3();
  const focusPos = new THREE.Vector3();
  const pos = new THREE.Vector3(), look = new THREE.Vector3();
  const qA = new THREE.Quaternion(), qB = new THREE.Quaternion();
  const m4 = new THREE.Matrix4();
  const lightDir = new THREE.Vector3(), discDir = new THREE.Vector3();
  const bulbDay = new THREE.Color('#d8d2b0'), bulbNight = new THREE.Color('#fff3b0');
  let width = 1, height = 1;

  function lookQuat(from, to, out) {
    m4.lookAt(from, to, UP);
    return out.setFromRotationMatrix(m4);
  }

  function chase(s) {
    const back = Math.max(s - 13, ROAD_START + 2);
    pointAt(back, LANE * 0.6, roadY(back) + 5.2, chasePos);
    const ahead = s + 14;
    pointAt(ahead, LANE * 0.6, roadY(ahead) + 1.4, chaseLook);
  }

  function intro(t) {
    // orbit from a low front three-quarter hero shot round to the chase position
    const e = easeInOut(t);
    const theta = lerp(2.5, 0.0, e);
    const r = lerp(10.5, 13, e);
    const h = lerp(1.5, 5.2, e);
    introPos.copy(carPos)
      .addScaledVector(T, -Math.cos(theta) * r)
      .addScaledVector(Rv, -Math.sin(theta) * r - 1.2 * e);
    introPos.y = carPos.y + h;
    // frame the car to one side so the cover text has room
    const aspect = width / height;
    const camRight = new THREE.Vector3().subVectors(carPos, introPos).setY(0).normalize().cross(UP);
    introLook.copy(carPos).setY(carPos.y + 1.2);
    const k = 1 - e;
    if (aspect >= 1) introLook.addScaledVector(camRight, -3.4 * k);
    else introLook.y += 2.6 * k;
    const w = smooth(0.6, 1, t);
    introPos.lerp(chasePos, w);
    introLook.lerp(chaseLook, w);
  }

  function focus(face) {
    const tanV = Math.tan((camera.fov / 2) * DEG);
    const tanH = tanV * camera.aspect;
    const fill = 0.94;
    const D = Math.max(face.h / fill / (2 * tanV), face.w / fill / (2 * tanH));
    focusPos.copy(face.center).addScaledVector(face.normal, D);
  }

  function applyEnv(s, time) {
    envAt(s, env);
    const night = env.night;
    hemi.color.copy(env.sky);
    hemi.groundColor.copy(env.gnd);
    hemi.intensity = env.hemi;
    sun.color.copy(env.sun);
    sun.intensity = env.sunI;
    const el = Math.max(8, env.elev) * DEG, az = (env.azim + 25) * DEG;
    lightDir.set(Math.cos(el) * Math.sin(az), Math.sin(el), Math.cos(el) * Math.cos(az)).normalize();
    // the drawn sun/moon sits low ahead of the driver so it stays in frame
    const del = Math.min(13, env.elev * 0.3 + 3.5) * DEG, daz = -env.azim * DEG;
    discDir.set(-Math.cos(del) * Math.sin(daz), Math.sin(del), -Math.cos(del) * Math.cos(daz)).normalize();

    scene.fog.color.copy(env.hor);
    scene.fog.near = lerp(170, 110, night);
    scene.fog.far = lerp(1050, 780, night);

    const su = sky.material.uniforms;
    su.uTop.value.copy(env.top);
    su.uHor.value.copy(env.hor);
    su.uDisc.value.copy(env.disc);
    su.uSunDir.value.copy(discDir);
    su.uNight.value = night;

    const wu = water.material.uniforms;
    wu.uDeep.value.copy(env.w1);
    wu.uLight.value.copy(env.w2);
    wu.uFog.value.copy(env.hor);
    wu.uFogNear.value = scene.fog.near;
    wu.uFogFar.value = scene.fog.far;
    wu.uTime.value = time;

    clouds.mat.color.copy(env.cloud);
    clouds.mat.emissive.copy(env.cloud).multiplyScalar(0.35);

    props.uniforms.uNight.value = night;
    props.bulbMat.color.copy(bulbDay).lerp(bulbNight, night);
    signs.setNight(night);

    const pu = post.material.uniforms;
    pu.uFogNear.value = scene.fog.near;
    pu.uFogFar.value = scene.fog.far;
    return night;
  }

  const api = {
    renderer,
    faces: signs.faces,
    resize(w, h) {
      width = w; height = h;
      const dpr = Math.max(0.5, Math.min(window.devicePixelRatio || 1, lowPower ? 1.25 : 1.75) * quality);
      renderer.setPixelRatio(dpr);
      renderer.setSize(w, h, false);
      camera.aspect = w / h;
      // keep the road readable in portrait
      camera.fov = w / h < 0.8 ? 62 : 50;
      camera.updateProjectionMatrix();
      post.setSize(w, h, dpr);
      sky.material.uniforms.uDots.value = 6.5 * dpr;
    },

    /**
     * state: { carS, speed, introT, focus, focusId }
     */
    update(state, dt, time) {
      const s = state.carS;
      pointAt(s, LANE, roadY(s), carPos);
      tangentAt(s, T);
      rightAt(s, Rv);

      car.object.position.copy(carPos);
      const pitch = Math.atan2(roadY(s + 2) - roadY(s - 2), 4);
      car.object.lookAt(carPos.clone().add(T).setY(carPos.y + Math.tan(pitch)));
      const night = applyEnv(s, time);
      car.update(dt, state.speed, time, smooth(0.15, 0.8, night));

      chase(s);
      if (state.introT < 1) {
        intro(state.introT);
        pos.copy(introPos); look.copy(introLook);
      } else {
        pos.copy(chasePos); look.copy(chaseLook);
      }
      lookQuat(pos, look, qA);

      const f = state.focus;
      const face = state.focusId && signs.faces[state.focusId];
      if (face && f > 0) {
        focus(face);
        lookQuat(focusPos, face.center, qB);
        const e = easeInOut(f);
        pos.lerp(focusPos, e);
        pos.y += Math.sin(Math.PI * e) * 2.2;
        qA.slerp(qB, e);
      }
      camera.position.copy(pos);
      camera.quaternion.copy(qA);
      camera.updateMatrixWorld();

      sky.position.copy(camera.position);
      sun.position.copy(carPos).addScaledVector(lightDir, 150);
      sun.target.position.copy(carPos);
      sun.target.updateMatrixWorld();

      props.update(time, dt);
      signs.update(time);
      const pu = post.material.uniforms;
      pu.uTime.value = time;
      pu.uSpeed.value = clamp((Math.abs(state.speed) - 25) / 70) * (1 - f);
    },

    render() {
      // time the frame on the GPU where the browser allows it (most desktop Chrome);
      // results arrive a frame or two later
      let q = null;
      if (timer && pending.length < 4) { q = gl.createQuery(); gl.beginQuery(timer.TIME_ELAPSED_EXT, q); }
      post.render(scene, camera);
      if (q) { gl.endQuery(timer.TIME_ELAPSED_EXT); pending.push(q); }
      while (pending.length && gl.getQueryParameter(pending[0], gl.QUERY_RESULT_AVAILABLE)) {
        const done = pending.shift();
        if (!gl.getParameter(timer.GPU_DISJOINT_EXT)) {
          gpu.last = gl.getQueryParameter(done, gl.QUERY_RESULT) / 1e6;
          gpu.count++;
        }
        gl.deleteQuery(done);
      }
    },

    /** GPU frame time in ms ({ last, count }), or null where the browser doesn't expose it. */
    gpu: timer ? gpu : null,

    /** Screen-space rect (CSS px) of a sign face for the current camera. */
    projectFace(id) {
      const face = signs.faces[id];
      if (!face) return null;
      let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
      const v = new THREE.Vector3();
      for (const [sx, sy] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
        v.copy(face.center).addScaledVector(face.right, (sx * face.w) / 2).addScaledVector(face.up, (sy * face.h) / 2);
        v.project(camera);
        if (v.z > 1) return null;
        const x = (v.x * 0.5 + 0.5) * width, y = (-v.y * 0.5 + 0.5) * height;
        minX = Math.min(minX, x); maxX = Math.max(maxX, x);
        minY = Math.min(minY, y); maxY = Math.max(maxY, y);
      }
      return { x: minX, y: minY, w: maxX - minX, h: maxY - minY };
    },

    /** Render-resolution multiplier (1 = full). Lowered at runtime when the GPU can't keep up. */
    get quality() { return quality; },
    setQuality(q) {
      quality = clamp(q, 0.3, 1);
      api.resize(width, height);
    },
  };

  // Compile every shader and upload every texture before the drive starts, so nothing
  // is first prepared mid-drive (a visible hitch). compileAsync lets the browser compile
  // in parallel where it supports KHR_parallel_shader_compile.
  const textures = new Set();
  scene.traverse((o) => {
    for (const m of Array.isArray(o.material) ? o.material : o.material ? [o.material] : []) {
      for (const v of Object.values(m)) if (v && v.isTexture) textures.add(v);
      if (m.uniforms) for (const u of Object.values(m.uniforms)) if (u && u.value && u.value.isTexture) textures.add(u.value);
    }
  });
  let n = 0;
  for (const t of textures) {
    if (t.isRenderTargetTexture || t.isDepthTexture) continue;
    renderer.initTexture(t);
    if (++n % 4 === 0) await breathe();
  }
  const hidden = [];
  scene.traverse((o) => { if (!o.visible) { hidden.push(o); o.visible = true; } }); // e.g. night-only headlight pool
  try {
    // The scene is drawn into the post-processing target, and three.js picks shader
    // variants by output target (linear vs sRGB), so compile with that target bound.
    // compileAsync creates the programs synchronously, then waits for them to finish.
    renderer.setRenderTarget(post.rt);
    const sceneReady = renderer.compileAsync(scene, camera);
    renderer.setRenderTarget(null);
    await sceneReady;
    await renderer.compileAsync(post.scene, post.cam);
  } catch (e) {
    renderer.setRenderTarget(null);
    // shaders will simply compile on first use
  }
  for (const o of hidden) o.visible = false;
  return api;
}
