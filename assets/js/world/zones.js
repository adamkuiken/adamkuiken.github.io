import * as THREE from 'three';
import { centerX, sAtZ, zAtS, ROAD_END } from './road.js';
import { smooth, lerp, fbm, ridge, noise, clamp } from './util.js';

/*
  The trip, in order. Each zone owns a height function and a colour function;
  neighbouring zones cross-fade over BLEND units of road.
*/
export const ZONE_IDS = ['city', 'beach', 'bridge', 'savanna', 'farm', 'desert', 'forest', 'autumn', 'alpine', 'coast'];
export const BOUNDS = [440, 640, 800, 990, 1170, 1350, 1840, 2100, 2400];
const BLEND = 40;

export function zoneRange(id) {
  const i = ZONE_IDS.indexOf(id);
  return [i === 0 ? -900 : BOUNDS[i - 1], i === BOUNDS.length ? 3400 : BOUNDS[i]];
}

function zoneIndex(s) {
  let i = 0;
  while (i < BOUNDS.length && s >= BOUNDS[i]) i++;
  return i;
}

const _blend = [0, 0, 0];
function blendAt(s) {
  const i = zoneIndex(s);
  if (i < BOUNDS.length && s > BOUNDS[i] - BLEND) {
    _blend[0] = i; _blend[1] = i + 1; _blend[2] = smooth(BOUNDS[i] - BLEND, BOUNDS[i] + BLEND, s);
  } else if (i > 0 && s < BOUNDS[i - 1] + BLEND) {
    _blend[0] = i - 1; _blend[1] = i; _blend[2] = smooth(BOUNDS[i - 1] - BLEND, BOUNDS[i - 1] + BLEND, s);
  } else {
    _blend[0] = i; _blend[1] = i; _blend[2] = 0;
  }
  return _blend;
}

/* ---------- heights ---------- */
const HEIGHT = [
  // city: flat, with a lake on the left along the lakefront park
  (s, u) => {
    const lake = smooth(60, 120, s) * (1 - smooth(300, 360, s));
    return u < -60 ? -4.5 * smooth(62, 92, -u) * lake : 0;
  },
  // beach: sea to the left, dunes to the right
  (s, u, x, z) => {
    if (u < 0) return -5.5 * smooth(14, 48, -u);
    return 2.2 * fbm(x * 0.03, z * 0.03) * smooth(22, 60, u) + 16 * fbm(x * 0.01, z * 0.01) * smooth(160, 420, u);
  },
  // bridge: open water
  () => -9,
  // savanna: gentle swells, big far hills
  (s, u, x, z) => {
    const au = Math.abs(u);
    return 3 * fbm(x * 0.025, z * 0.025) * smooth(12, 50, au) + 45 * fbm(x * 0.006, z * 0.006) * smooth(180, 520, au);
  },
  // farm: almost flat
  (s, u, x, z) => {
    const au = Math.abs(u);
    return 1.6 * fbm(x * 0.02, z * 0.02) * smooth(12, 50, au) + 20 * fbm(x * 0.008, z * 0.008) * smooth(260, 620, au);
  },
  // desert: dunes and far ridges
  (s, u, x, z) => {
    const au = Math.abs(u);
    return 4 * fbm(x * 0.03, z * 0.03) * smooth(14, 60, au) + 38 * ridge(x * 0.006, z * 0.006) * smooth(220, 600, au);
  },
  // forest: rolling hills and mountains behind
  (s, u, x, z) => {
    const au = Math.abs(u);
    return 16 * fbm(x * 0.018, z * 0.018) * smooth(16, 110, au) + 160 * ridge(x * 0.004, z * 0.004) * smooth(200, 560, au);
  },
  // autumn woods
  (s, u, x, z) => {
    const au = Math.abs(u);
    return 10 * fbm(x * 0.02, z * 0.02) * smooth(16, 100, au) + 95 * ridge(x * 0.0045, z * 0.0045) * smooth(240, 600, au);
  },
  // alpine pass
  (s, u, x, z) => {
    const au = Math.abs(u);
    return 24 * fbm(x * 0.02, z * 0.02) * smooth(16, 90, au) + 220 * ridge(x * 0.004, z * 0.004) * smooth(150, 520, au);
  },
  // night coast: hills to the left, cliff to the sea on the right, and the sea past the road's end
  (s, u, x, z) => {
    const au = Math.abs(u);
    const h = u < 0
      ? 12 * fbm(x * 0.02, z * 0.02) * smooth(16, 110, au) + 70 * ridge(x * 0.005, z * 0.005) * smooth(220, 600, au)
      : -12 * smooth(30, 46, u);
    return lerp(h, -12, smooth(ROAD_END + 25, ROAD_END + 70, s));
  },
];

/** Ground height at world z and lateral offset u (u = x - centerX(z)). */
export function heightAt(z, u, s = sAtZ(z)) {
  const x = centerX(z) + u;
  const [a, b, t] = blendAt(s);
  let h = HEIGHT[a](s, u, x, z);
  if (t > 0 && b !== a) h = lerp(h, HEIGHT[b](s, u, x, z), t);
  if (Math.abs(u) < 8) h = Math.min(h, -0.06);
  return h;
}

/** Height of the land under the road centre, ignoring the road cut (used to find the bridge). */
export function rawHeightAt(s) {
  const z = zAtS(s), x = centerX(z);
  const [a, b, t] = blendAt(s);
  let h = HEIGHT[a](s, 0, x, z);
  if (t > 0 && b !== a) h = lerp(h, HEIGHT[b](s, 0, x, z), t);
  return h;
}

/* ---------- colours ---------- */
const K = (hex) => new THREE.Color(hex);
const COL = {
  sidewalk: K('#d3cab6'), concrete: K('#b9b2a5'), concrete2: K('#a59e92'),
  grass: K('#7cc45a'), grass2: K('#62ad48'),
  sand: K('#f3db95'), wetSand: K('#d4b874'), duneGrass: K('#b8c56c'),
  seabed: K('#2f6b8c'),
  sav: K('#e6b955'), sav2: K('#cf973a'), sav3: K('#a5b456'), murram: K('#c8693d'),
  farmShoulder: K('#9ccb62'),
  fields: ['#8dc63f', '#c9da6e', '#e8c547', '#6fa84a', '#b98b4b', '#a6d05a'].map(K),
  des: K('#eba868'), des2: K('#d8874f'), des3: K('#c46e45'), desShoulder: K('#d9935f'),
  forest: K('#4f9b4b'), forest2: K('#3d8443'), forestShoulder: K('#86a95c'),
  rock: K('#8d8fa3'), snow: K('#f3f6ff'),
  aut: K('#cba24a'), aut2: K('#a9803a'), aut3: K('#8fa048'), autShoulder: K('#b8a35c'),
  alp: K('#eef1fb'), alp2: K('#d2d9ee'), alpRock: K('#8a8ca6'), alpShoulder: K('#c6cbe0'),
  coast: K('#4f8c5e'), coast2: K('#3f7650'), cliff: K('#7e8094'),
};

const _t1 = new THREE.Color(), _t2 = new THREE.Color();

function mountainTint(o, h, rockAt, snowAt) {
  if (h > rockAt) o.lerp(COL.rock, smooth(rockAt, rockAt + 12, h));
  if (h > snowAt) o.lerp(COL.snow, smooth(snowAt, snowAt + 10, h));
  return o;
}

const COLOR = [
  // city
  (s, u, x, z, h, o) => {
    const au = Math.abs(u);
    if (au < 10) return o.copy(COL.sidewalk);
    if (h < -0.3) return o.copy(COL.wetSand);
    const parkR = u > 0 ? smooth(95, 115, s) * (1 - smooth(240, 260, s)) * (1 - smooth(110, 130, u)) : 0;
    const parkL = u < 0 ? smooth(55, 80, s) * (1 - smooth(340, 365, s)) : 0;
    o.copy(COL.concrete).lerp(COL.concrete2, noise(x * 0.04, z * 0.04) > 0.55 ? 1 : 0);
    const park = Math.max(parkR, parkL);
    if (park > 0) o.lerp(_t1.copy(COL.grass).lerp(COL.grass2, noise(x * 0.07, z * 0.07)), park);
    return o;
  },
  // beach
  (s, u, x, z, h, o) => {
    if (Math.abs(u) < 10) return o.copy(COL.sand);
    if (u < 0) return o.copy(COL.sand).lerp(COL.wetSand, smooth(-0.2, -1.6, h));
    return o.copy(COL.sand).lerp(COL.duneGrass, smooth(30, 60, u) * (noise(x * 0.05, z * 0.05) > 0.4 ? 1 : 0.4));
  },
  // bridge (sea bed)
  (s, u, x, z, h, o) => o.copy(COL.seabed),
  // savanna
  (s, u, x, z, h, o) => {
    if (Math.abs(u) < 10.5) return o.copy(COL.murram);
    const n = noise(x * 0.035, z * 0.035);
    o.copy(COL.sav);
    if (n > 0.62) o.copy(COL.sav2);
    else if (n < 0.3) o.copy(COL.sav3);
    return o;
  },
  // farm: patchwork fields
  (s, u, x, z, h, o) => {
    if (Math.abs(u) < 11) return o.copy(COL.farmShoulder);
    const fx = Math.floor((x + 1000) / 46), fz = Math.floor((z + 4000) / 34);
    const k = Math.floor(noise(fx * 0.71 + 0.5, fz * 0.53 + 0.5) * COL.fields.length * 0.999 + (fx * 7 + fz * 3) % 2) % COL.fields.length;
    return o.copy(COL.fields[k]);
  },
  // desert
  (s, u, x, z, h, o) => {
    if (Math.abs(u) < 10.5) return o.copy(COL.desShoulder);
    const n = noise(x * 0.03, z * 0.03);
    o.copy(n > 0.6 ? COL.des2 : COL.des);
    if (h > 14) o.lerp(COL.des3, smooth(14, 26, h));
    return o;
  },
  // forest
  (s, u, x, z, h, o) => {
    if (Math.abs(u) < 10.5) return o.copy(COL.forestShoulder);
    o.copy(noise(x * 0.04, z * 0.04) > 0.55 ? COL.forest2 : COL.forest);
    return mountainTint(o, h, 48, 92);
  },
  // autumn
  (s, u, x, z, h, o) => {
    if (Math.abs(u) < 10.5) return o.copy(COL.autShoulder);
    const n = noise(x * 0.04, z * 0.04);
    o.copy(n > 0.62 ? COL.aut2 : n < 0.3 ? COL.aut3 : COL.aut);
    return mountainTint(o, h, 40, 70);
  },
  // alpine
  (s, u, x, z, h, o) => {
    if (Math.abs(u) < 10.5) return o.copy(COL.alpShoulder);
    const n = noise(x * 0.05, z * 0.05);
    o.copy(n > 0.6 ? COL.alp2 : COL.alp);
    if (h > 30 && h < 120 && noise(x * 0.02 + 40, z * 0.02) > 0.55) o.lerp(COL.alpRock, 0.85);
    return o;
  },
  // coast
  (s, u, x, z, h, o) => {
    if (Math.abs(u) < 10.5) return o.copy(COL.coast2);
    if (h < -0.6) return o.copy(COL.cliff);
    return o.copy(noise(x * 0.05, z * 0.05) > 0.5 ? COL.coast2 : COL.coast);
  },
];

export function colorAt(z, u, h, out, s = sAtZ(z)) {
  const x = centerX(z) + u;
  const [a, b, t] = blendAt(s);
  COLOR[a](s, u, x, z, h, out);
  if (t > 0 && b !== a) out.lerp(COLOR[b](s, u, x, z, h, _t2), t);
  return out;
}

/* ---------- terrain mesh ---------- */
const U_HALF = [0, 4, 7, 8.5, 10, 11.5, 13, 15, 17.5, 20, 24, 28, 33, 39, 46, 54, 63, 74, 87, 102, 120, 142, 168, 200, 240, 290, 350, 420, 500, 600, 700, 800];
const U_COLS = [...U_HALF.slice(1).reverse().map((v) => -v), ...U_HALF];

export const TERRAIN_Z_TOP = 650;
export const TERRAIN_S_END = 3350;

export async function buildTerrain(gradientMap, lowPower) {
  const step = lowPower ? 5 : 4;
  const zTop = TERRAIN_Z_TOP, zBot = zAtS(TERRAIN_S_END);
  const rows = Math.floor((zTop - zBot) / step) + 1;
  const cols = U_COLS.length;
  const P = new Float32Array(rows * cols * 3);
  const C = new Float32Array(rows * cols * 3);
  const col = new THREE.Color();

  let slice = performance.now();
  for (let i = 0; i < rows; i++) {
    // work in ~30 ms slices so a slow phone never freezes while this is built
    if (performance.now() - slice > 30) { await new Promise((r) => setTimeout(r, 0)); slice = performance.now(); }
    const z = zTop - i * step;
    const cx = centerX(z);
    const s = sAtZ(z);
    for (let j = 0; j < cols; j++) {
      const u = U_COLS[j];
      const h = heightAt(z, u, s);
      const o = (i * cols + j) * 3;
      P[o] = cx + u; P[o + 1] = h; P[o + 2] = z;
      colorAt(z, u, h, col, s);
      C[o] = col.r; C[o + 1] = col.g; C[o + 2] = col.b;
    }
  }

  // normals from neighbours across the whole grid (no seams between chunks)
  const Nrm = new Float32Array(rows * cols * 3);
  const a = new THREE.Vector3(), b = new THREE.Vector3(), n = new THREE.Vector3();
  const at = (i, j, v) => {
    const o = (i * cols + j) * 3;
    return v.set(P[o], P[o + 1], P[o + 2]);
  };
  const tmp = new THREE.Vector3();
  for (let i = 0; i < rows; i++) {
    for (let j = 0; j < cols; j++) {
      at(i, Math.min(cols - 1, j + 1), a).sub(at(i, Math.max(0, j - 1), tmp));
      at(Math.min(rows - 1, i + 1), j, b).sub(at(Math.max(0, i - 1), j, tmp));
      n.crossVectors(a, b).normalize();
      const o = (i * cols + j) * 3;
      Nrm[o] = n.x; Nrm[o + 1] = n.y; Nrm[o + 2] = n.z;
    }
  }

  const group = new THREE.Group();
  const mat = new THREE.MeshToonMaterial({ vertexColors: true, gradientMap });
  const CH = 40;
  for (let i0 = 0; i0 < rows - 1; i0 += CH) {
    const i1 = Math.min(rows - 1, i0 + CH);
    const R = i1 - i0 + 1;
    const pos = new Float32Array(R * cols * 3), nor = new Float32Array(R * cols * 3), clr = new Float32Array(R * cols * 3);
    pos.set(P.subarray(i0 * cols * 3, (i1 + 1) * cols * 3));
    nor.set(Nrm.subarray(i0 * cols * 3, (i1 + 1) * cols * 3));
    clr.set(C.subarray(i0 * cols * 3, (i1 + 1) * cols * 3));
    const idx = [];
    for (let r = 0; r < R - 1; r++) {
      for (let j = 0; j < cols - 1; j++) {
        const v00 = r * cols + j, v01 = v00 + 1, v10 = v00 + cols, v11 = v10 + 1;
        idx.push(v00, v01, v10, v01, v11, v10);
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
    g.setAttribute('color', new THREE.BufferAttribute(clr, 3));
    g.setIndex(idx);
    g.computeBoundingSphere();
    const m = new THREE.Mesh(g, mat);
    m.receiveShadow = true;
    group.add(m);
  }
  return group;
}

/* ---------- water ---------- */
export function buildWater() {
  const zTop = TERRAIN_Z_TOP - 20, zBot = zAtS(TERRAIN_S_END) + 20;
  const geo = new THREE.PlaneGeometry(1400, zTop - zBot, 1, 1);
  geo.rotateX(-Math.PI / 2);
  const mat = new THREE.ShaderMaterial({
    uniforms: {
      uDeep: { value: new THREE.Color('#1f7cc9') },
      uLight: { value: new THREE.Color('#47a9e8') },
      uFog: { value: new THREE.Color('#ffffff') },
      uFogNear: { value: 160 }, uFogFar: { value: 1000 },
      uTime: { value: 0 },
    },
    vertexShader: /* glsl */`
      varying vec3 vW;
      void main(){
        vec4 w = modelMatrix * vec4(position, 1.0);
        vW = w.xyz;
        gl_Position = projectionMatrix * viewMatrix * w;
      }`,
    fragmentShader: /* glsl */`
      uniform vec3 uDeep, uLight, uFog;
      uniform float uFogNear, uFogFar, uTime;
      varying vec3 vW;
      void main(){
        float band = 0.5 + 0.5 * sin(vW.z * 0.021 + vW.x * 0.013 + uTime * 0.25);
        vec3 col = mix(uDeep, uLight, step(0.55, band) * 0.6);
        // dashed, wiggly ink-style wave lines
        float k = vW.z * 0.08 + sin(vW.x * 0.11 + uTime * 0.8) * 0.35;
        float f = abs(fract(k) - 0.5);
        float d = length(vW - cameraPosition);
        float width = 0.035 + d * 0.0002;
        float line = 1.0 - smoothstep(width, width + 0.03, f);
        float seg = step(0.62, fract(sin(floor(k) * 12.9898 + floor(vW.x * 0.035 + floor(k) * 0.5) * 78.233) * 43758.5453));
        col = mix(col, vec3(1.0), line * seg * 0.9 * (1.0 - smoothstep(120.0, 380.0, d)));
        col = mix(col, uFog, smoothstep(uFogNear, uFogFar, d));
        gl_FragColor = vec4(col, 1.0);
      }`,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.position.set(0, -1.0, (zTop + zBot) / 2);
  return mesh;
}

/* ---------- environment / time of day ---------- */
const ENV_KEYS = [
  { s: -500, top: '#46a8f0', hor: '#fff1c9', sun: '#fff1d0', sunI: 2.3, sky: '#d6ecff', gnd: '#9a8a6a', hemi: 1.35, elev: 26, azim: -40, night: 0, cloud: '#ffffff', w1: '#1f7cc9', w2: '#47a9e8', disc: '#fff3a8' },
  { s: 300, top: '#3aa2f2', hor: '#fff3d0', sun: '#fff4dc', sunI: 2.5, sky: '#d6ecff', gnd: '#9a8a6a', hemi: 1.35, elev: 34, azim: -35, night: 0, cloud: '#ffffff', w1: '#1f7cc9', w2: '#47a9e8', disc: '#fff3a8' },
  { s: 600, top: '#1e8fff', hor: '#c9f2ff', sun: '#ffffff', sunI: 2.7, sky: '#d9f2ff', gnd: '#b59e74', hemi: 1.35, elev: 50, azim: -20, night: 0, cloud: '#ffffff', w1: '#1b74c4', w2: '#43b4ef', disc: '#fff6c2' },
  { s: 905, top: '#2e8be0', hor: '#ffe2a2', sun: '#fff0c8', sunI: 2.8, sky: '#ffe9c0', gnd: '#a88250', hemi: 1.3, elev: 58, azim: -10, night: 0, cloud: '#ffffff', w1: '#1b74c4', w2: '#43b4ef', disc: '#fff3a8' },
  { s: 1085, top: '#41aef2', hor: '#effad2', sun: '#ffffff', sunI: 2.6, sky: '#e2f6ff', gnd: '#8aa060', hemi: 1.3, elev: 55, azim: 0, night: 0, cloud: '#ffffff', w1: '#1b74c4', w2: '#43b4ef', disc: '#fff3a8' },
  { s: 1265, top: '#2a7bd6', hor: '#ffd392', sun: '#ffe8b8', sunI: 2.9, sky: '#ffe2b8', gnd: '#b0703f', hemi: 1.25, elev: 48, azim: 10, night: 0, cloud: '#fff8ec', w1: '#1b74c4', w2: '#43b4ef', disc: '#ffe27a' },
  { s: 1600, top: '#3593d3', hor: '#dcf2e6', sun: '#fff4dc', sunI: 2.5, sky: '#d8efe6', gnd: '#58804a', hemi: 1.3, elev: 38, azim: 20, night: 0, cloud: '#ffffff', w1: '#1b74c4', w2: '#43b4ef', disc: '#fff3a8' },
  { s: 1990, top: '#4573c4', hor: '#ffc07e', sun: '#ffc98a', sunI: 2.4, sky: '#ffd9b0', gnd: '#8a6a40', hemi: 1.2, elev: 15, azim: 32, night: 0, cloud: '#fff0dc', w1: '#2a5ea8', w2: '#5a8ed0', disc: '#ffb347' },
  { s: 2250, top: '#3a2b78', hor: '#ff8a66', sun: '#ff9a6a', sunI: 1.7, sky: '#c9a0d8', gnd: '#6a5070', hemi: 1.15, elev: 5, azim: 40, night: 0.3, cloud: '#ffb3c1', w1: '#2b2f6e', w2: '#5a4a8e', disc: '#ff6a3d' },
  { s: 2450, top: '#0d1340', hor: '#3c2c70', sun: '#bfd0ff', sunI: 1.0, sky: '#5a6ab8', gnd: '#2a2a4a', hemi: 0.95, elev: 34, azim: -30, night: 1, cloud: '#4a4f86', w1: '#0b1a3d', w2: '#1c3566', disc: '#fff3c4' },
];
const COLOR_KEYS = ['top', 'hor', 'sun', 'sky', 'gnd', 'cloud', 'w1', 'w2', 'disc'];
const NUM_KEYS = ['sunI', 'hemi', 'elev', 'azim', 'night'];
ENV_KEYS.forEach((k) => COLOR_KEYS.forEach((c) => (k[c] = new THREE.Color(k[c]))));

export function makeEnv() {
  const e = {};
  COLOR_KEYS.forEach((c) => (e[c] = new THREE.Color()));
  NUM_KEYS.forEach((n) => (e[n] = 0));
  return e;
}

export function envAt(s, out) {
  let i = 0;
  while (i < ENV_KEYS.length - 1 && s > ENV_KEYS[i + 1].s) i++;
  const A = ENV_KEYS[i], B = ENV_KEYS[Math.min(i + 1, ENV_KEYS.length - 1)];
  const t = A === B ? 0 : smooth(A.s, B.s, s);
  COLOR_KEYS.forEach((c) => out[c].copy(A[c]).lerp(B[c], t));
  NUM_KEYS.forEach((n) => (out[n] = lerp(A[n], B[n], t)));
  out.night = clamp(out.night);
  return out;
}
