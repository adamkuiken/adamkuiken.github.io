import * as THREE from 'three';

/* Three-tone cel shading ramp shared by every toon material. */
export function makeGradientMap() {
  const data = new Uint8Array([92, 170, 255]);
  const tex = new THREE.DataTexture(data, data.length, 1, THREE.RedFormat);
  tex.minFilter = THREE.NearestFilter;
  tex.magFilter = THREE.NearestFilter;
  tex.generateMipmaps = false;
  tex.needsUpdate = true;
  return tex;
}

const FULLSCREEN_VERT = /* glsl */`
  varying vec2 vUv;
  void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`;

/*
  Comic post pass:
   - ink outlines from the depth buffer (Laplacian of 1/z: zero on flat planes,
     strong on silhouettes and creases)
   - Ben-Day halftone dots in the darker tones
   - speed lines when the car is moving fast
   - paper grain + vignette
*/
const POST_FRAG = /* glsl */`
  precision highp float;
  uniform sampler2D tColor;
  uniform sampler2D tDepth;
  uniform vec2 uRes;
  uniform float uNear, uFar, uPx, uDots, uTime, uSpeed, uAspect, uFogNear, uFogFar, uFlash;
  uniform vec3 uInk;
  varying vec2 vUv;

  float rawDepth(vec2 uv){ return texture2D(tDepth, uv).x; }
  float invZ(vec2 uv){
    float d = rawDepth(uv);
    float viewZ = (uNear * uFar) / ((uFar - uNear) * d - uFar);
    return -1.0 / viewZ;
  }
  float hash(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  vec3 toSRGB(vec3 c){
    c = clamp(c, 0.0, 1.0);
    return mix(c * 12.92, 1.055 * pow(c, vec3(1.0/2.4)) - 0.055, step(0.0031308, c));
  }

  void main(){
    vec2 px = uPx / uRes;
    float c = invZ(vUv);
    float l = invZ(vUv - vec2(px.x, 0.0));
    float r = invZ(vUv + vec2(px.x, 0.0));
    float d = invZ(vUv - vec2(0.0, px.y));
    float u = invZ(vUv + vec2(0.0, px.y));
    float lap = (abs(l + r - 2.0 * c) + abs(u + d - 2.0 * c)) / max(c, 1e-7);
    float jump = max(max(abs(l - c), abs(r - c)), max(abs(u - c), abs(d - c))) / max(c, 1e-7);
    float edge = max(smoothstep(0.022, 0.06, lap), smoothstep(0.3, 0.6, jump));
    float lin = 1.0 / max(c, 1e-7);
    edge *= 1.0 - 0.75 * smoothstep(uFogNear, uFogFar, lin);

    vec3 col = toSRGB(texture2D(tColor, vUv).rgb);
    float lum = dot(col, vec3(0.299, 0.587, 0.114));

    // halftone (skip the sky, it draws its own dots)
    bool sky = rawDepth(vUv) >= 0.99999;
    if (!sky) {
      vec2 fc = mat2(0.7071, -0.7071, 0.7071, 0.7071) * (gl_FragCoord.xy / uDots);
      float dist = length(fract(fc) - 0.5);
      float amt = clamp((0.6 - lum) / 0.5, 0.0, 1.0);
      float rad = sqrt(amt) * 0.6;
      float dotm = 1.0 - smoothstep(rad - 0.09, rad + 0.09, dist);
      col = mix(col, col * 0.6, dotm * 0.7);
    }

    // a touch more punch
    col = mix(vec3(lum), col, 1.12);

    // ink
    col = mix(col, uInk, clamp(edge, 0.0, 1.0));

    // speed lines
    vec2 p = (vUv - 0.5) * vec2(uAspect, 1.0);
    float ang = atan(p.y, p.x) + 3.14159265;
    float rr = length(p);
    float k = ang * 38.0;
    float n = hash(vec2(floor(k), floor(uTime * 16.0)));
    float w = fract(k);
    float line = step(0.84, n) * smoothstep(0.0, 0.2, w) * smoothstep(0.6, 0.35, w);
    line *= smoothstep(0.36 + n * 0.12, 0.85, rr);
    col = mix(col, vec3(1.0), line * uSpeed * 0.8);

    // paper grain + vignette + flash
    col += (hash(gl_FragCoord.xy + fract(uTime)) - 0.5) * 0.025;
    col *= 1.0 - 0.22 * smoothstep(0.5, 1.0, rr);
    col = mix(col, vec3(1.0), uFlash);

    gl_FragColor = vec4(col, 1.0);
  }`;

export class ComicPost {
  constructor(renderer) {
    this.renderer = renderer;
    const depth = new THREE.DepthTexture(1, 1);
    depth.type = THREE.FloatType;
    this.rt = new THREE.WebGLRenderTarget(1, 1, {
      type: THREE.HalfFloatType,
      depthTexture: depth,
      depthBuffer: true,
    });
    this.material = new THREE.ShaderMaterial({
      uniforms: {
        tColor: { value: this.rt.texture },
        tDepth: { value: depth },
        uRes: { value: new THREE.Vector2(1, 1) },
        uNear: { value: 0.5 }, uFar: { value: 1500 },
        uPx: { value: 1 }, uDots: { value: 6 },
        uTime: { value: 0 }, uSpeed: { value: 0 }, uAspect: { value: 1 },
        uFogNear: { value: 160 }, uFogFar: { value: 1000 },
        uFlash: { value: 0 },
        uInk: { value: new THREE.Color(0.06, 0.05, 0.07) },
      },
      vertexShader: FULLSCREEN_VERT,
      fragmentShader: POST_FRAG,
      depthTest: false,
      depthWrite: false,
    });
    this.quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.material);
    this.quad.frustumCulled = false;
    this.scene = new THREE.Scene();
    this.scene.add(this.quad);
    this.cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  }

  setSize(w, h, dpr) {
    const W = Math.max(1, Math.floor(w * dpr)), H = Math.max(1, Math.floor(h * dpr));
    this.rt.setSize(W, H);
    const u = this.material.uniforms;
    u.uRes.value.set(W, H);
    u.uPx.value = Math.max(1.25, dpr * 1.2);
    u.uDots.value = 5.5 * dpr;
    u.uAspect.value = w / h;
  }

  render(scene, camera) {
    const u = this.material.uniforms;
    u.uNear.value = camera.near;
    u.uFar.value = camera.far;
    this.renderer.setRenderTarget(this.rt);
    this.renderer.render(scene, camera);
    this.renderer.setRenderTarget(null);
    this.renderer.render(this.scene, this.cam);
  }
}

/* ---------- sky dome: flat comic gradient, halftone bands, inked sun/moon, stars ---------- */
export function buildSky() {
  const geo = new THREE.SphereGeometry(1000, 32, 16);
  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    uniforms: {
      uTop: { value: new THREE.Color() },
      uHor: { value: new THREE.Color() },
      uDisc: { value: new THREE.Color() },
      uSunDir: { value: new THREE.Vector3(0, 1, 0) },
      uNight: { value: 0 },
      uDots: { value: 6 },
    },
    vertexShader: /* glsl */`
      varying vec3 vDir;
      void main(){
        vDir = normalize(position);
        vec4 p = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        gl_Position = p.xyww;
      }`,
    fragmentShader: /* glsl */`
      uniform vec3 uTop, uHor, uDisc, uSunDir;
      uniform float uNight, uDots;
      varying vec3 vDir;
      float hash3(vec3 p){ return fract(sin(dot(p, vec3(12.9898, 78.233, 37.719))) * 43758.5453); }
      void main(){
        vec3 d = normalize(vDir);
        float t = pow(smoothstep(-0.02, 0.36, d.y), 0.85);
        vec3 col = mix(uHor, uTop, t);

        // Lichtenstein dots, growing toward the zenith
        vec2 fc = mat2(0.7071, -0.7071, 0.7071, 0.7071) * (gl_FragCoord.xy / uDots);
        float dd = length(fract(fc) - 0.5);
        float amt = smoothstep(0.2, 0.95, t);
        float r = 0.4 * sqrt(amt);
        float dotm = 1.0 - smoothstep(r - 0.08, r + 0.08, dd);
        col = mix(col, col * 0.78, dotm);

        // stars
        if (uNight > 0.01 && d.y > 0.02) {
          vec3 sp = d * 140.0;
          vec3 cell = floor(sp);
          float n = hash3(cell);
          float st = step(0.975, n) * (1.0 - smoothstep(0.06, 0.2, length(fract(sp) - 0.5)));
          col = mix(col, vec3(1.0, 0.97, 0.85), st * uNight);
        }

        // sun / moon with an ink ring
        float sd = dot(d, normalize(uSunDir));
        float size = mix(0.9975, 0.9988, uNight);
        float disc = smoothstep(size - 0.00025, size + 0.00025, sd);
        float ring = smoothstep(size - 0.0016, size - 0.0011, sd) * (1.0 - disc);
        col += uDisc * pow(max(sd, 0.0), 40.0) * 0.18;
        col = mix(col, uDisc, disc);
        col = mix(col, vec3(0.05), ring);
        gl_FragColor = vec4(col, 1.0);
      }`,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.frustumCulled = false;
  mesh.renderOrder = -10;
  return mesh;
}
