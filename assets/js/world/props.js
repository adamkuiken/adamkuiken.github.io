import * as THREE from 'three';
import { part, merge, Batch, rng, lerp, noise } from './util.js';
import { centerX, zAtS, yawAt, pointAt, roadY, ROAD_END } from './road.js';
import { heightAt, zoneRange, rawHeightAt } from './zones.js';

const PI = Math.PI;

/* ======================= prop geometries ======================= */
function pineGeo(snowy) {
  const g1 = snowy ? '#5f9c7c' : '#2f7d46', g2 = snowy ? '#6fae8a' : '#3a8f4f', g3 = snowy ? '#83c09c' : '#46a35a';
  const snow = '#f4f7ff';
  const cone = (r, h, y, c) => part(new THREE.ConeGeometry(r, h, 7, snowy ? 3 : 1), snowy ? (x, yy) => (yy > y + h / 6 - 0.01 ? snow : c) : c, { p: [0, y, 0], flat: true });
  return merge([
    part(new THREE.CylinderGeometry(0.25, 0.35, 1.8, 6), '#7a5230', { p: [0, 0.9, 0] }),
    cone(2.2, 3.2, 2.7, g1),
    cone(1.75, 2.8, 4.2, g2),
    cone(1.2, 2.4, 5.6, g3),
  ]);
}

function roundTreeGeo() {
  return merge([
    part(new THREE.CylinderGeometry(0.28, 0.4, 2.6, 6), '#8a6a4a', { p: [0, 1.3, 0] }),
    part(new THREE.IcosahedronGeometry(2.4, 0), '#ffffff', { p: [0, 4.1, 0], flat: true }),
    part(new THREE.IcosahedronGeometry(1.6, 0), '#f2f2f2', { p: [1.3, 3.5, 0.6], flat: true }),
  ]);
}

function palmGeo() {
  const parts = [];
  let x = 0, y = 0, lean = 0;
  for (let i = 0; i < 6; i++) {
    lean += 0.07;
    parts.push(part(new THREE.CylinderGeometry(0.22, 0.28, 1.3, 6), i % 2 ? '#a07a4a' : '#8a6a3c', { p: [x, y + 0.65, 0], r: [0, 0, -lean] }));
    x += Math.sin(lean) * 1.2; y += Math.cos(lean) * 1.2;
  }
  for (let k = 0; k < 7; k++) {
    const a = (k / 7) * PI * 2;
    parts.push(part(new THREE.BoxGeometry(0.8, 0.08, 3.4), k % 2 ? '#3fa34d' : '#2f8a3f', {
      p: [x + Math.sin(a) * 1.5, y - 0.25, Math.cos(a) * 1.5], r: [0.38, a, 0], flat: true,
    }));
  }
  parts.push(part(new THREE.SphereGeometry(0.28, 6, 4), '#6b4a2a', { p: [x + 0.3, y - 0.3, 0.2] }));
  parts.push(part(new THREE.SphereGeometry(0.28, 6, 4), '#6b4a2a', { p: [x - 0.2, y - 0.35, -0.25] }));
  return merge(parts);
}

function umbrellaGeo() {
  return merge([
    part(new THREE.CylinderGeometry(0.06, 0.06, 2.6, 5), '#ffffff', { p: [0, 1.3, 0] }),
    part(new THREE.ConeGeometry(1.7, 0.8, 8, 1, true), (x, y, z, f) => (Math.floor(f / 2) % 2 ? '#ef3e36' : '#ffffff'), { p: [0, 2.7, 0] }),
  ]);
}

function acaciaGeo() {
  return merge([
    part(new THREE.CylinderGeometry(0.2, 0.36, 3.4, 6), '#6b4a30', { p: [0, 1.7, 0], r: [0, 0, 0.12] }),
    part(new THREE.CylinderGeometry(0.12, 0.18, 2.2, 5), '#6b4a30', { p: [-0.7, 3.2, 0], r: [0, 0, 0.7] }),
    part(new THREE.CylinderGeometry(4.4, 3.2, 0.9, 9), '#7c9a3a', { p: [0.2, 3.9, 0], flat: true }),
    part(new THREE.CylinderGeometry(2.6, 2.2, 0.7, 8), '#8aab44', { p: [-1.4, 4.4, 0.5], flat: true }),
  ]);
}

function tuftGeo() {
  return merge([
    part(new THREE.ConeGeometry(0.22, 1.3, 4), '#d9a640', { p: [0, 0.6, 0], r: [0.15, 0, 0.1], flat: true }),
    part(new THREE.ConeGeometry(0.2, 1.1, 4), '#c8952f', { p: [0.3, 0.5, 0.1], r: [0, 0, -0.35], flat: true }),
    part(new THREE.ConeGeometry(0.2, 1.0, 4), '#e2b24c', { p: [-0.25, 0.45, -0.1], r: [0.2, 0, 0.35], flat: true }),
  ]);
}

function rockGeo() {
  return merge([part(new THREE.DodecahedronGeometry(1, 0), '#9a98a8', { flat: true })]);
}

function cactusGeo() {
  const c = '#3f9b55', c2 = '#358a4a';
  return merge([
    part(new THREE.CylinderGeometry(0.45, 0.5, 5, 8), c, { p: [0, 2.5, 0] }),
    part(new THREE.SphereGeometry(0.45, 8, 4, 0, PI * 2, 0, PI / 2), c, { p: [0, 5, 0] }),
    part(new THREE.CylinderGeometry(0.28, 0.28, 1.2, 6), c2, { p: [0.75, 2.2, 0], r: [0, 0, PI / 2] }),
    part(new THREE.CylinderGeometry(0.3, 0.3, 1.9, 6), c2, { p: [1.3, 3.05, 0] }),
    part(new THREE.SphereGeometry(0.3, 6, 3, 0, PI * 2, 0, PI / 2), c2, { p: [1.3, 4.0, 0] }),
    part(new THREE.CylinderGeometry(0.26, 0.26, 1.0, 6), c2, { p: [-0.65, 3.0, 0], r: [0, 0, PI / 2] }),
    part(new THREE.CylinderGeometry(0.28, 0.28, 1.4, 6), c2, { p: [-1.1, 3.6, 0] }),
    part(new THREE.SphereGeometry(0.28, 6, 3, 0, PI * 2, 0, PI / 2), c2, { p: [-1.1, 4.3, 0] }),
  ]);
}

function streetLightGeo() {
  return merge([
    part(new THREE.CylinderGeometry(0.12, 0.18, 7.5, 6), '#5c6170', { p: [0, 3.75, 0] }),
    part(new THREE.BoxGeometry(2.3, 0.16, 0.16), '#5c6170', { p: [1.1, 7.4, 0] }),
    part(new THREE.BoxGeometry(1.0, 0.28, 0.55), '#3f4352', { p: [2.2, 7.3, 0] }),
  ]);
}

function bulbGeo() {
  const g = new THREE.BoxGeometry(0.8, 0.1, 0.42);
  g.translate(2.2, 7.13, 0);
  return g;
}

function haybaleGeo() {
  return merge([part(new THREE.CylinderGeometry(1, 1, 1.6, 10), '#e3c25a', { p: [0, 1, 0], r: [0, 0, PI / 2] })]);
}

function brickGeo() {
  const parts = [part(new THREE.BoxGeometry(2, 1.2, 4), '#ffffff', { p: [0, 0.6, 0] })];
  for (let i = 0; i < 2; i++) for (let j = 0; j < 4; j++) {
    parts.push(part(new THREE.CylinderGeometry(0.32, 0.32, 0.32, 10), '#ffffff', { p: [-0.5 + i, 1.36, -1.5 + j] }));
  }
  return merge(parts);
}

function mountainGeo() {
  const g = new THREE.ConeGeometry(1, 1, 9, 3);
  g.translate(0, 0.5, 0);
  return merge([part(g, (x, y) => (y > 0.72 ? '#f4f6ff' : y > 0.4 ? '#8a8fa8' : '#7b7f99'), { flat: true })]);
}

function mesaGeo() {
  const g = new THREE.CylinderGeometry(0.85, 1, 1, 9, 4);
  g.translate(0, 0.5, 0);
  return merge([part(g, (x, y) => (y > 0.98 ? '#e9a66a' : ['#c9653c', '#e08a52', '#b9573a', '#d77a48'][Math.min(3, Math.floor(y * 4))]), { flat: true })]);
}

function cloudGeo() {
  const parts = [];
  const blobs = [[0, 0, 0, 1.4], [1.5, -0.2, 0.2, 1.05], [-1.5, -0.25, -0.1, 1.0], [0.6, 0.6, -0.3, 0.95], [-0.7, 0.45, 0.4, 0.85]];
  blobs.forEach(([x, y, z, r]) => parts.push(part(new THREE.IcosahedronGeometry(r, 1), '#ffffff', { p: [x, y, z], s: [1, 0.78, 1], flat: true })));
  return merge(parts);
}

function boatGeo() {
  return merge([
    part(new THREE.BoxGeometry(1.4, 0.6, 4), '#ffffff', { p: [0, 0.3, 0] }),
    part(new THREE.BoxGeometry(1.5, 0.18, 4.1), '#ef3e36', { p: [0, 0.6, 0] }),
    part(new THREE.CylinderGeometry(0.06, 0.06, 4.4, 4), '#6b4a30', { p: [0, 2.6, 0.2] }),
    part(new THREE.BoxGeometry(0.06, 3.6, 2.2), '#fff8e0', { p: [0, 2.7, -0.9] }),
  ]);
}

/* ======================= building material (procedural windows) ======================= */
function buildingMaterial(gradientMap, uniforms) {
  const mat = new THREE.MeshToonMaterial({ gradientMap, color: 0xffffff });
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.uNight = uniforms.uNight;
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vBW;\nvarying vec3 vBN;')
      .replace('#include <project_vertex>', `#include <project_vertex>
        vec4 bw = vec4(transformed, 1.0);
        #ifdef USE_INSTANCING
          bw = instanceMatrix * bw;
        #endif
        vBW = (modelMatrix * bw).xyz;
        vBN = normal;`);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vBW;\nvarying vec3 vBN;\nuniform float uNight;\nfloat bWin = 0.0;')
      .replace('#include <color_fragment>', `#include <color_fragment>
        if (abs(vBN.y) < 0.5) {
          float along = abs(vBN.x) > 0.5 ? vBW.z : vBW.x;
          vec2 g = vec2(along / 2.6, (vBW.y - 0.6) / 3.4);
          vec2 f = fract(g);
          float win = step(0.24, f.x) * step(f.x, 0.76) * step(0.3, f.y) * step(f.y, 0.8) * step(1.0, g.y);
          float lit = step(0.55, fract(sin(dot(floor(g) + floor(vBW.xz / 37.0) * 7.0, vec2(12.9898, 78.233))) * 43758.5453));
          vec3 glass = mix(vec3(0.16, 0.32, 0.62), vec3(0.55, 0.78, 1.0), step(0.6, f.y + f.x * 0.25));
          diffuseColor.rgb = mix(diffuseColor.rgb, glass, win * 0.85);
          bWin = win * lit;
        }`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        totalEmissiveRadiance += vec3(1.0, 0.72, 0.3) * bWin * uNight * 1.4;`);
  };
  return mat;
}

/* ======================= placement helpers ======================= */
export class Reserve {
  constructor() { this.list = []; }
  add(s, u, r) { this.list.push({ s, u, r }); }
  hit(s, u, pad = 0) {
    for (const q of this.list) {
      const ds = s - q.s, du = u - q.u, r = q.r + pad;
      if (ds * ds + du * du < r * r) return true;
    }
    return false;
  }
}

function scatter(R, reserve, { s0, s1, count, uMin, uMax, side = 0, bias = 1.4, minH = -0.25, maxH = Infinity, pad = 0, skip }, place) {
  let placed = 0, tries = 0;
  while (placed < count && tries < count * 8) {
    tries++;
    const s = lerp(s0, s1, R());
    const sg = side || (R() < 0.5 ? -1 : 1);
    const u = sg * lerp(uMin, uMax, Math.pow(R(), bias));
    if (reserve.hit(s, u, pad)) continue;
    if (skip && skip(s, u)) continue;
    const z = zAtS(s);
    const h = heightAt(z, u, s);
    if (h < minH || h > maxH) continue;
    place(centerX(z) + u, h, z, s, u);
    placed++;
  }
}

/* ======================= build everything ======================= */
export async function buildProps({ gradientMap, reserve, lowPower }) {
  const breathe = () => new Promise((r) => setTimeout(r, 0)); // yield between zones while loading
  const R = rng(20261210);
  const D = lowPower ? 0.55 : 1;
  const n = (v) => Math.round(v * D);
  const root = new THREE.Group();
  const updaters = [];
  const matVC = new THREE.MeshToonMaterial({ vertexColors: true, gradientMap });
  const uniforms = { uNight: { value: 0 } };
  const bulbMat = new THREE.MeshBasicMaterial({ color: '#fff3b0' });
  const toon = (c) => new THREE.MeshToonMaterial({ color: c, gradientMap });

  const B = {
    pine: new Batch(pineGeo(false), matVC),
    snowPine: new Batch(pineGeo(true), matVC),
    round: new Batch(roundTreeGeo(), matVC),
    palm: new Batch(palmGeo(), matVC),
    umbrella: new Batch(umbrellaGeo(), matVC),
    acacia: new Batch(acaciaGeo(), matVC),
    tuft: new Batch(tuftGeo(), matVC, { shadow: false }),
    rock: new Batch(rockGeo(), matVC),
    cactus: new Batch(cactusGeo(), matVC),
    light: new Batch(streetLightGeo(), matVC),
    bulb: new Batch(bulbGeo(), bulbMat, { shadow: false }),
    hay: new Batch(haybaleGeo(), matVC),
    brick: new Batch(brickGeo(), matVC),
    mountain: new Batch(mountainGeo(), matVC, { shadow: false }),
    mesa: new Batch(mesaGeo(), matVC, { shadow: false }),
    boat: new Batch(boatGeo(), matVC, { shadow: false }),
    building: new Batch((() => { const g = new THREE.BoxGeometry(1, 1, 1); g.translate(0, 0.5, 0); return g; })(), buildingMaterial(gradientMap, uniforms)),
    post: new Batch(merge([part(new THREE.BoxGeometry(0.25, 1.5, 0.25), '#8a6a4a', { p: [0, 0.75, 0] })]), matVC, { shadow: false }),
    rail: new Batch(merge([
      part(new THREE.BoxGeometry(0.1, 0.16, 1), '#c9a57a', { p: [0, 0.55, 0] }),
      part(new THREE.BoxGeometry(0.1, 0.16, 1), '#c9a57a', { p: [0, 1.15, 0] }),
    ]), matVC, { shadow: false }),
    box: new Batch(merge([part(new THREE.BoxGeometry(1, 1, 1), '#ffffff', { p: [0, 0.5, 0] })]), matVC),
  };

  const pick = (arr) => arr[Math.floor(R() * arr.length)];
  const range = (id) => zoneRange(id);

  /* ---------- CITY ---------- */
  {
    const [, s1] = range('city');
    const palette = ['#5fa8d3', '#f2e3bc', '#e4746a', '#7a8fbf', '#f4b860', '#9ccfbd', '#c9b6e4', '#d9d4c7', '#ef8f5a'];
    const parkR = (s, u) => u > 0 && s > 90 && s < 265 && u < 125;
    const parkL = (s, u) => u < 0 && s > 50 && s < 370;
    let placed = 0, tries = 0;
    const target = n(260);
    while (placed < target && tries < target * 10) {
      tries++;
      const s = lerp(-700, s1 - 25, R());
      const side = R() < 0.5 ? -1 : 1;
      const w = lerp(9, 22, R()), d = lerp(9, 22, R());
      const u = side * (12 + w * 0.6 + Math.pow(R(), 1.3) * 230);
      if (parkR(s, u) || parkL(s, u) || reserve.hit(s, u, w * 0.6)) continue;
      const z = zAtS(s);
      if (heightAt(z, u, s) < -0.2) continue;
      const downtown = s < 110 ? 1 : 0.35;
      const h = lerp(12, 30, R()) + downtown * Math.pow(R(), 1.6) * 70 * (1 - Math.min(1, Math.abs(u) / 300));
      const c = pick(palette);
      B.building.add(centerX(z) + u, -0.1, z, { s: [w, h, d], color: c });
      if (R() < 0.35) {
        B.building.add(centerX(z) + u, h - 0.1, z, { s: [w * 0.6, lerp(4, 12, R()), d * 0.6], color: c });
      }
      placed++;
    }
    // park trees
    scatter(R, reserve, { s0: 55, s1: 365, count: n(70), uMin: 12, uMax: 120, bias: 1.1, skip: (s, u) => !(parkR(s, u) || parkL(s, u)) || (u > 30 && u < 72 && s > 145 && s < 215) }, (x, y, z) => {
      B.round.add(x, y, z, { ry: R() * 6, s: lerp(0.8, 1.2, R()), color: pick(['#5fbf4a', '#4fae3f', '#76c95a']) });
    });
    // sailboats on the lake
    for (let i = 0; i < 5; i++) {
      const s = lerp(110, 320, R()), u = -lerp(110, 260, R());
      const z = zAtS(s);
      if (heightAt(z, u, s) < -1.2) B.boat.add(centerX(z) + u, -1.0, z, { ry: R() * 6 });
    }
  }

  /* ---------- streetlights (city + night coast) ---------- */
  const addLights = (s0, s1, every) => {
    for (let s = s0; s <= s1; s += every) {
      for (const side of [-1, 1]) {
        const lat = side * 8.6;
        if (reserve.hit(s, lat, 1)) continue;
        if (rawHeightAt(s) < -0.4 || roadY(s) > 0.1) continue;
        const p = pointAt(s, lat);
        const ry = yawAt(s) + (side < 0 ? PI : 0);
        B.light.add(p.x, 0, p.z, { ry });
        B.bulb.add(p.x, 0, p.z, { ry });
      }
    }
  };
  addLights(-330, 420, 36);
  addLights(2410, ROAD_END - 10, 30);

  await breathe();
  /* ---------- BEACH ---------- */
  {
    const [s0, s1] = range('beach');
    scatter(R, reserve, { s0: s0 - 20, s1: s1 + 10, count: n(80), uMin: 13, uMax: 110, side: 1, bias: 1.6 }, (x, y, z) => {
      B.palm.add(x, y - 0.1, z, { ry: R() * 6, s: lerp(0.85, 1.25, R()) });
    });
    scatter(R, reserve, { s0, s1: s1 - 30, count: n(18), uMin: 13, uMax: 26, side: -1, bias: 1, minH: -0.5 }, (x, y, z) => {
      B.palm.add(x, y - 0.1, z, { ry: R() * 6, s: lerp(0.9, 1.2, R()) });
    });
    scatter(R, reserve, { s0, s1: s1 - 40, count: n(22), uMin: 14, uMax: 30, side: -1, bias: 1, minH: -0.7 }, (x, y, z) => {
      B.umbrella.add(x, y, z, { ry: R() * 6, rz: (R() - 0.5) * 0.2 });
    });
    for (let i = 0; i < 6; i++) {
      const s = lerp(s0, s1 + 120, R()), u = -lerp(70, 300, R());
      const z = zAtS(s);
      if (heightAt(z, u, s) < -1.3) B.boat.add(centerX(z) + u, -1.0, z, { ry: R() * 6, s: 1.3 });
    }
  }

  await breathe();
  /* ---------- BRIDGE (wherever the land under the road drops below the sea) ---------- */
  {
    const deckCol = '#d1c9b8', pillarCol = '#a8a195', railCol = '#e4572e';
    let first = null, last = null;
    for (let s = 520; s < 900; s += 2) {
      if (roadY(s) > 0.15) { if (first === null) first = s; last = s; }
    }
    if (first !== null) {
      // deck slab (or a solid embankment where the ramp is still over land)
      for (let s = first - 2; s <= last + 2; s += 4) {
        const p = pointAt(s, 0), ry = yawAt(s), y = roadY(s);
        const overWater = rawHeightAt(s) < -1.2;
        const bottom = overWater ? y - 1.4 : -2;
        B.box.add(p.x, bottom, p.z, { ry, s: [13.6, y - 0.02 - bottom, 4.3], color: deckCol });
      }
      for (let s = first + 8; s <= last - 6; s += 22) {
        if (rawHeightAt(s) > -1.2) continue;
        const y = roadY(s);
        for (const lat of [-4, 4]) {
          const p = pointAt(s, lat);
          B.box.add(p.x, -11, p.z, { ry: yawAt(s), s: [1.6, y - 1.2 + 11, 1.6], color: pillarCol });
        }
      }
      for (let s = first; s <= last; s += 3) {
        const y = roadY(s);
        for (const lat of [-6.7, 6.7]) {
          const p = pointAt(s, lat), ry = yawAt(s);
          B.box.add(p.x, y, p.z, { ry, s: [0.22, 1.2, 0.22], color: railCol });
          B.box.add(p.x, y + 1.1, p.z, { ry, rx: -Math.atan2(roadY(s + 1.5) - roadY(s - 1.5), 3), s: [0.2, 0.2, 3.1], color: railCol });
        }
      }
      // two portal towers
      for (const s of [first + (last - first) * 0.33, first + (last - first) * 0.67]) {
        const ry = yawAt(s), y = roadY(s);
        for (const lat of [-7.6, 7.6]) {
          const p = pointAt(s, lat);
          B.box.add(p.x, -1, p.z, { ry, s: [1.1, y + 17, 1.1], color: railCol });
        }
        const p = pointAt(s, 0);
        B.box.add(p.x, y + 15, p.z, { ry, s: [16.4, 1.1, 1.1], color: railCol });
        B.box.add(p.x, y + 12.2, p.z, { ry, s: [16.4, 0.6, 0.8], color: railCol });
      }
    }
  }

  await breathe();
  /* ---------- SAVANNA ---------- */
  {
    const [s0, s1] = range('savanna');
    scatter(R, reserve, { s0: s0 + 20, s1: s1 + 20, count: n(55), uMin: 15, uMax: 280, bias: 1.5 }, (x, y, z) => {
      B.acacia.add(x, y - 0.1, z, { ry: R() * 6, s: lerp(0.8, 1.35, R()) });
    });
    scatter(R, reserve, { s0: s0 + 10, s1: s1 + 30, count: n(320), uMin: 10.5, uMax: 130, bias: 1.8 }, (x, y, z) => {
      B.tuft.add(x, y - 0.05, z, { ry: R() * 6, s: lerp(0.8, 1.6, R()) });
    });
    scatter(R, reserve, { s0, s1, count: n(30), uMin: 14, uMax: 200 }, (x, y, z) => {
      B.rock.add(x, y, z, { ry: R() * 6, s: [lerp(0.8, 2.2, R()), lerp(0.6, 1.4, R()), lerp(0.8, 2, R())], color: '#b49a7c' });
    });
    // one tall snow-capped mountain on the horizon
    const z = zAtS(980);
    B.mountain.add(centerX(z) - 560, -5, z, { s: [300, 230, 300] });
    B.mountain.add(centerX(z) - 380, -5, z - 120, { s: [170, 110, 170] });
  }

  await breathe();
  /* ---------- FARM ---------- */
  {
    const [s0, s1] = range('farm');
    for (let s = s0 + 10; s < s1 - 6; s += 4) {
      for (const side of [-1, 1]) {
        const lat = side * 10.6;
        if (reserve.hit(s, lat, 2)) continue;
        const p = pointAt(s, lat), ry = yawAt(s);
        B.post.add(p.x, 0, p.z, { ry });
        const p2 = pointAt(s + 2, lat);
        B.rail.add(p2.x, 0, p2.z, { ry: yawAt(s + 2), s: [1, 1, 4] });
      }
    }
    scatter(R, reserve, { s0, s1, count: n(46), uMin: 16, uMax: 120, bias: 1.2 }, (x, y, z) => {
      B.hay.add(x, y - 0.1, z, { ry: R() * 6 });
    });
    scatter(R, reserve, { s0, s1, count: n(30), uMin: 20, uMax: 260, bias: 1.2 }, (x, y, z) => {
      B.round.add(x, y, z, { ry: R() * 6, s: lerp(0.9, 1.3, R()), color: pick(['#5fbf4a', '#4fae3f']) });
    });
  }

  await breathe();
  /* ---------- DESERT ---------- */
  {
    const [s0, s1] = range('desert');
    scatter(R, reserve, { s0: s0 - 10, s1: s1 + 10, count: n(95), uMin: 12, uMax: 220, bias: 1.5 }, (x, y, z) => {
      B.cactus.add(x, y - 0.1, z, { ry: R() * 6, s: lerp(0.7, 1.3, R()) });
    });
    scatter(R, reserve, { s0, s1, count: n(60), uMin: 12, uMax: 160 }, (x, y, z) => {
      B.rock.add(x, y, z, { ry: R() * 6, s: [lerp(0.8, 2.5, R()), lerp(0.6, 1.6, R()), lerp(0.8, 2.2, R())], color: '#c98a5a' });
    });
    for (let i = 0; i < 16; i++) {
      const s = lerp(s0 - 40, s1 + 60, R()), u = (R() < 0.5 ? -1 : 1) * lerp(70, 360, R());
      const z = zAtS(s), rad = lerp(14, 42, R());
      B.mesa.add(centerX(z) + u, heightAt(z, u, s) - 1, z, { ry: R() * 6, s: [rad, lerp(14, 42, R()), rad * lerp(0.7, 1.2, R())] });
    }
  }

  await breathe();
  /* ---------- FOREST (projects) ---------- */
  {
    const [s0, s1] = range('forest');
    scatter(R, reserve, { s0: s0 - 20, s1: s1 + 20, count: n(700), uMin: 13, uMax: 340, bias: 1.7, maxH: 90, pad: 4 }, (x, y, z) => {
      B.pine.add(x, y - 0.2, z, { ry: R() * 6, s: lerp(0.75, 1.5, R()) });
    });
    scatter(R, reserve, { s0, s1, count: n(40), uMin: 12, uMax: 100 }, (x, y, z) => {
      B.rock.add(x, y, z, { ry: R() * 6, s: [lerp(0.8, 2, R()), lerp(0.6, 1.4, R()), lerp(0.8, 2, R())] });
    });
  }

  await breathe();
  /* ---------- AUTUMN (art) ---------- */
  {
    const [s0, s1] = range('autumn');
    scatter(R, reserve, { s0: s0 - 10, s1: s1 + 10, count: n(430), uMin: 13, uMax: 300, bias: 1.6, maxH: 70, pad: 3 }, (x, y, z) => {
      B.round.add(x, y - 0.1, z, { ry: R() * 6, s: lerp(0.8, 1.4, R()), color: pick(['#ff8a2b', '#ef3e36', '#ffc93c', '#f26a2e', '#d94a2b']) });
    });
    scatter(R, reserve, { s0, s1, count: n(70), uMin: 20, uMax: 300, bias: 1.4, maxH: 70, pad: 3 }, (x, y, z) => {
      B.pine.add(x, y - 0.2, z, { ry: R() * 6, s: lerp(0.8, 1.3, R()) });
    });
  }

  await breathe();
  /* ---------- ALPINE (skills) ---------- */
  {
    const [s0, s1] = range('alpine');
    scatter(R, reserve, { s0: s0 - 10, s1: s1 + 10, count: n(430), uMin: 13, uMax: 300, bias: 1.6, maxH: 110, pad: 4 }, (x, y, z) => {
      B.snowPine.add(x, y - 0.2, z, { ry: R() * 6, s: lerp(0.8, 1.5, R()) });
    });
    scatter(R, reserve, { s0, s1, count: n(40), uMin: 12, uMax: 120 }, (x, y, z) => {
      B.rock.add(x, y, z, { ry: R() * 6, s: [lerp(1, 2.5, R()), lerp(0.7, 1.6, R()), lerp(1, 2.2, R())], color: '#8a8ca6' });
    });
  }

  await breathe();
  /* ---------- NIGHT COAST (contact) ---------- */
  {
    const [s0] = range('coast');
    scatter(R, reserve, { s0: s0 - 10, s1: ROAD_END + 40, count: n(180), uMin: 13, uMax: 260, side: -1, bias: 1.5, pad: 4 }, (x, y, z) => {
      B.pine.add(x, y - 0.2, z, { ry: R() * 6, s: lerp(0.8, 1.4, R()), color: '#9fb4c8' });
    });
    for (let i = 0; i < 4; i++) {
      const s = lerp(s0 + 40, ROAD_END + 200, R()), u = lerp(90, 320, R());
      const z = zAtS(s);
      if (heightAt(z, u, s) < -1.3) B.boat.add(centerX(z) + u, -1.0, z, { ry: R() * 6, s: 1.2 });
    }
  }

  for (const k in B) {
    const m = B[k].build();
    if (!m) continue;
    if (lowPower) m.castShadow = false;
    root.add(m);
  }

  /* ======================= set pieces ======================= */
  await breathe();
  setPieces(root, updaters, { toon, reserve, R, bulbMat, lowPower });

  return {
    root,
    uniforms,
    bulbMat,
    update(t, dt) { for (const u of updaters) u(t, dt); },
  };
}

/* ---------- unique, hand-placed pieces ---------- */
function setPieces(root, updaters, { toon, R, bulbMat }) {
  const shadowy = (o) => { o.traverse((c) => { if (c.isMesh) { c.castShadow = true; c.receiveShadow = true; } }); return o; };
  const place = (obj, s, lat, ryOff = 0, y = null) => {
    const p = pointAt(s, lat);
    const z = p.z;
    const u = p.x - centerX(z);
    obj.position.set(p.x, y === null ? heightAt(z, u) : y, p.z);
    obj.rotation.y = yawAt(s) + ryOff;
    root.add(shadowy(obj));
    return obj;
  };
  const box = (w, h, d, mat, x = 0, y = 0, z = 0) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
    m.position.set(x, y, z);
    return m;
  };

  /* Soccer pitch at the lakefront park (About Me) */
  {
    const c = document.createElement('canvas');
    c.width = 640; c.height = 420;
    const g = c.getContext('2d');
    for (let i = 0; i < 10; i++) {
      g.fillStyle = i % 2 ? '#5db84a' : '#6cc957';
      g.fillRect(i * 64, 0, 64, 420);
    }
    g.strokeStyle = '#fff'; g.lineWidth = 6;
    g.strokeRect(20, 20, 600, 380);
    g.beginPath(); g.moveTo(320, 20); g.lineTo(320, 400); g.stroke();
    g.beginPath(); g.arc(320, 210, 54, 0, PI * 2); g.stroke();
    g.strokeRect(20, 120, 90, 180); g.strokeRect(530, 120, 90, 180);
    g.strokeRect(20, 165, 36, 90); g.strokeRect(584, 165, 36, 90);
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    const field = new THREE.Group();
    const plane = new THREE.Mesh(new THREE.PlaneGeometry(52, 34), new THREE.MeshToonMaterial({ map: tex, gradientMap: toon('#fff').gradientMap }));
    plane.rotation.x = -PI / 2;
    plane.rotation.z = PI / 2;
    plane.position.y = 0.06;
    plane.receiveShadow = true;
    field.add(plane);
    const white = toon('#ffffff');
    for (const end of [-1, 1]) {
      const goal = new THREE.Group();
      goal.add(box(0.25, 2.6, 0.25, white, -3.7, 1.3, 0), box(0.25, 2.6, 0.25, white, 3.7, 1.3, 0), box(7.65, 0.25, 0.25, white, 0, 2.6, 0));
      goal.position.z = end * 24.5;
      field.add(goal);
    }
    const ball = new THREE.Mesh(new THREE.IcosahedronGeometry(0.7, 1), new THREE.MeshToonMaterial({ vertexColors: true, gradientMap: white.gradientMap }));
    const cols = [];
    const nTri = ball.geometry.attributes.position.count / 3;
    for (let f = 0; f < nTri; f++) { const k = f % 5 === 0 ? 0.03 : 1; for (let v = 0; v < 3; v++) cols.push(k, k, k); }
    ball.geometry.setAttribute('color', new THREE.Float32BufferAttribute(cols, 3));
    ball.geometry.computeVertexNormals();
    ball.position.set(4, 0.7, -6);
    field.add(ball);
    place(field, 180, 52, 0, 0);
  }

  /* Barn + silo (farm) */
  {
    const red = toon('#c8312b'), roof = toon('#5b3a33'), white = toon('#fff8ec');
    const barn = new THREE.Group();
    barn.add(box(10, 6, 14, red, 0, 3, 0));
    const prism = new THREE.Mesh(new THREE.CylinderGeometry(6.3, 6.3, 14.6, 3), roof);
    prism.rotation.x = -PI / 2;
    prism.position.y = 9.15;
    barn.add(prism);
    barn.add(box(0.1, 4.5, 4, white, 5.05, 2.25, 0), box(0.1, 2, 2, white, 5.05, 7.6, 0));
    const silo = new THREE.Group();
    silo.add(new THREE.Mesh(new THREE.CylinderGeometry(2.6, 2.6, 15, 14), toon('#c9ced8')));
    silo.children[0].position.y = 7.5;
    const dome = new THREE.Mesh(new THREE.SphereGeometry(2.6, 14, 7, 0, PI * 2, 0, PI / 2), toon('#9aa3b5'));
    dome.position.y = 15;
    silo.add(dome);
    silo.position.set(0, 0, -11);
    barn.add(silo);
    place(barn, 1110, -44, PI);
  }

  /* Wind turbines (farm) */
  {
    const white = toon('#f6f6f2'), grey = toon('#d6d9e0');
    const spots = [[1010, -90], [1050, -150], [1095, 120], [1140, 80], [1160, -110], [1120, 210]];
    for (const [s, lat] of spots) {
      const t = new THREE.Group();
      const tower = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.85, 30, 10), white);
      tower.position.y = 15;
      const nac = box(1.3, 1.3, 3.4, grey, 0, 30.4, 0.3);
      const rotor = new THREE.Group();
      rotor.position.set(0, 30.4, 2.2);
      const hub = new THREE.Mesh(new THREE.SphereGeometry(0.75, 10, 6), white);
      rotor.add(hub);
      for (let k = 0; k < 3; k++) {
        const arm = new THREE.Group();
        arm.rotation.z = (k / 3) * PI * 2;
        arm.add(box(0.9, 13, 0.22, white, 0, 6.8, 0));
        rotor.add(arm);
      }
      t.add(tower, nac, rotor);
      place(t, s, lat, PI);
      const speed = 0.9 + R() * 0.6, phase = R() * 6;
      rotor.rotation.z = phase;
      updaters.push((time, dt) => { rotor.rotation.z -= dt * speed; });
    }
  }

  /* Oil pumpjacks (desert / energy) */
  {
    const orange = toon('#f28c28'), dark = toon('#3b3f52'), steel = toon('#8a90a2');
    const spots = [[1215, -34], [1240, 40], [1290, -52], [1318, 30], [1190, 70]];
    for (const [s, lat] of spots) {
      const pj = new THREE.Group();
      pj.add(box(1.8, 0.5, 8, dark, 0, 0.25, 0));
      for (const zz of [-0.7, 0.7]) for (const xx of [-0.6, 0.6]) {
        const leg = box(0.3, 5.2, 0.3, steel, xx, 2.6, zz * 0.55);
        leg.rotation.x = zz > 0 ? -0.16 : 0.16;
        pj.add(leg);
      }
      const pivot = new THREE.Group();
      pivot.position.set(0, 5.1, 0);
      pivot.add(box(0.55, 0.65, 8, orange, 0, 0, 0));
      const head = box(0.6, 2.4, 1.1, orange, 0, -0.75, 4.2);
      pivot.add(head);
      pivot.add(box(0.5, 1.7, 1.4, dark, 0, -1.1, -3.6));
      pj.add(pivot);
      pj.add(box(0.1, 3.2, 0.1, steel, 0, 1.9, 4.6));
      place(pj, s, lat, R() * 6);
      const ph = R() * 6;
      updaters.push((time) => { pivot.rotation.x = Math.sin(time * 1.7 + ph) * 0.26; });
    }
  }

  /* LEGO-style bricks next to the Fusion 360 billboard (it was built to pattern-cut LEGO) */
  {
    const colors = ['#ef3e36', '#ffd23f', '#1f7ae0', '#3fae4f', '#ffffff'];
    const g = new THREE.Group();
    const geo = brickGeo();
    const mat = new THREE.MeshToonMaterial({ vertexColors: true, gradientMap: toon('#fff').gradientMap });
    const spots = [[0, 0, 0, 0.2], [2.6, 0, 1.2, 1.1], [1.2, 1.2, 0.6, 0.3], [-3.2, 0, -2.5, 2.2], [4.5, 0, -3.8, 0.7], [-1.4, 0, 4.4, 1.6], [3.4, 1.2, 1.2, 1.1]];
    spots.forEach(([x, y, z, r], i) => {
      const m = new THREE.Mesh(geo, mat.clone());
      m.material.color = new THREE.Color(colors[i % colors.length]);
      m.position.set(x * 1.6, y * 1.6, z * 1.6);
      m.rotation.y = r;
      m.scale.setScalar(1.6);
      g.add(m);
    });
    place(g, 1478, 30, 0);
  }

  /* Diner at the end of the road (contact) */
  {
    const d = new THREE.Group();
    d.add(box(15, 4.6, 8, toon('#d9dde8'), 0, 2.3, 0));
    d.add(box(15.1, 0.7, 8.1, toon('#e4572e'), 0, 3.3, 0));
    d.add(box(15.6, 0.5, 8.6, toon('#3b3f58'), 0, 4.85, 0));
    const glow = new THREE.MeshBasicMaterial({ color: '#ffd98a' });
    d.add(box(12.5, 1.7, 0.12, glow, 0, 1.9, 4.05));
    d.add(box(1.6, 3.0, 0.14, toon('#1f7ae0'), -6.1, 1.5, 4.07));
    const neon = new THREE.MeshBasicMaterial({ color: '#ff4fd8' });
    d.add(box(15.6, 0.16, 0.16, neon, 0, 5.15, 4.35));
    d.add(box(0.16, 0.16, 8.6, neon, 7.85, 5.15, 0), box(0.16, 0.16, 8.6, neon, -7.85, 5.15, 0));
    place(d, 2666, 22, PI / 2);
  }

  /* Work zone around the bonus "How I made this" stop */
  {
    const orange = toon('#ff7a1a'), white = toon('#ffffff'), black = toon('#2a2b33');
    const coneGeo = new THREE.ConeGeometry(0.42, 1.1, 12); coneGeo.translate(0, 0.63, 0);
    const bandGeo = new THREE.CylinderGeometry(0.25, 0.31, 0.2, 12); bandGeo.translate(0, 0.66, 0);
    const baseGeo = new THREE.BoxGeometry(0.95, 0.08, 0.95); baseGeo.translate(0, 0.04, 0);
    const cone = () => {
      const c = new THREE.Group();
      c.add(new THREE.Mesh(coneGeo, orange), new THREE.Mesh(bandGeo, white), new THREE.Mesh(baseGeo, black));
      return c;
    };
    // a line of cones on the left shoulder leading up to the sign
    for (let i = 0; i < 7; i++) place(cone(), 2764 + i * 7, -7.2);
    const barricade = () => {
      const b = new THREE.Group();
      for (const y of [0.8, 1.4]) {
        for (let k = 0; k < 4; k++) b.add(box(0.72, 0.32, 0.12, (k + (y > 1 ? 1 : 0)) % 2 ? orange : white, -1.08 + k * 0.72, y, 0));
      }
      b.add(box(0.12, 1.7, 0.12, black, -1.45, 0.85, 0), box(0.12, 1.7, 0.12, black, 1.45, 0.85, 0));
      return b;
    };
    place(barricade(), 2803, -9.8, PI / 2);
    place(barricade(), 2833, -9.8, PI / 2);
  }

  /* Road-end barrier */
  {
    const red = toon('#ef3e36'), white = toon('#ffffff'), post = toon('#5c6170');
    const b = new THREE.Group();
    for (let k = 0; k < 8; k++) {
      for (const y of [1.0, 2.0]) {
        b.add(box(1.55, 0.7, 0.25, (k + (y > 1.5 ? 1 : 0)) % 2 ? red : white, -5.4 + k * 1.55, y, 0));
      }
    }
    b.add(box(0.35, 2.6, 0.35, post, -6.4, 1.3, 0.3), box(0.35, 2.6, 0.35, post, 6.4, 1.3, 0.3));
    place(b, ROAD_END - 3, 0, 0, 0);
  }
}

/* ---------- comic clouds along the whole route ---------- */
export function buildClouds(gradientMap) {
  const mat = new THREE.MeshToonMaterial({ vertexColors: true, gradientMap, emissive: new THREE.Color('#ffffff') });
  const b = new Batch(cloudGeo(), mat, { shadow: false });
  const R = rng(777);
  for (let s = -700; s < 3300; s += 48) {
    const u = (R() < 0.5 ? -1 : 1) * lerp(30, 420, R());
    const z = zAtS(s + R() * 40);
    b.add(centerX(z) + u, lerp(70, 150, R()), z, { ry: R() * 6, s: lerp(6, 15, R()) });
  }
  const mesh = b.build();
  mesh.castShadow = false;
  mesh.receiveShadow = false;
  return { mesh, mat };
}
