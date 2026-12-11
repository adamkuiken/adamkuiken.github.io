import * as THREE from 'three';

/* ---------- math ---------- */
export const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
export const lerp = (a, b, t) => a + (b - a) * t;
export const smooth = (a, b, x) => {
  const t = clamp((x - a) / (b - a));
  return t * t * (3 - 2 * t);
};
export const easeInOut = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
export const easeOutBack = (t) => {
  const c1 = 1.5, c3 = c1 + 1;
  return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2);
};

/** Deterministic PRNG (mulberry32) so the world is identical on every visit. */
export function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function hash2(ix, iz) {
  let h = (Math.imul(ix | 0, 374761393) + Math.imul(iz | 0, 668265263)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}

/** Smooth value noise in [0,1]. */
export function noise(x, z) {
  const ix = Math.floor(x), iz = Math.floor(z);
  const fx = x - ix, fz = z - iz;
  const ux = fx * fx * (3 - 2 * fx), uz = fz * fz * (3 - 2 * fz);
  const a = hash2(ix, iz), b = hash2(ix + 1, iz), c = hash2(ix, iz + 1), d = hash2(ix + 1, iz + 1);
  return lerp(lerp(a, b, ux), lerp(c, d, ux), uz);
}

export function fbm(x, z, oct = 3) {
  let v = 0, amp = 0.5, f = 1, n = 0;
  for (let i = 0; i < oct; i++) {
    v += amp * noise(x * f + i * 17.3, z * f - i * 9.1);
    n += amp; amp *= 0.5; f *= 2.03;
  }
  return v / n;
}

export function ridge(x, z, oct = 4) {
  let v = 0, amp = 0.5, f = 1, n = 0;
  for (let i = 0; i < oct; i++) {
    let r = 1 - Math.abs(noise(x * f + i * 31.7, z * f + i * 7.7) * 2 - 1);
    r *= r;
    v += amp * r; n += amp; amp *= 0.5; f *= 2.1;
  }
  return v / n;
}

/* ---------- geometry kit ----------
   Props are built from primitive "parts" merged into one geometry with vertex
   colours, so every prop type is a single InstancedMesh sharing one toon material. */
const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler();
const _p = new THREE.Vector3(), _s = new THREE.Vector3();

export function part(geo, color, { p = [0, 0, 0], r = [0, 0, 0], s = 1, flat = false } = {}) {
  const g = geo.index ? geo.toNonIndexed() : geo.clone();
  geo.dispose();
  _e.set(r[0], r[1], r[2]);
  _q.setFromEuler(_e);
  const sc = Array.isArray(s) ? s : [s, s, s];
  _m.compose(_p.set(p[0], p[1], p[2]), _q, _s.set(sc[0], sc[1], sc[2]));
  g.applyMatrix4(_m);
  if (flat) g.computeVertexNormals();
  return { g, color };
}

const _c = new THREE.Color();
export function merge(parts) {
  let n = 0;
  for (const p of parts) n += p.g.attributes.position.count;
  const pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), col = new Float32Array(n * 3);
  let o = 0;
  for (const p of parts) {
    const P = p.g.attributes.position, N = p.g.attributes.normal;
    pos.set(P.array, o * 3);
    nor.set(N.array, o * 3);
    const fn = typeof p.color === 'function';
    if (!fn) _c.set(p.color);
    for (let i = 0; i < P.count; i++) {
      if (fn) _c.set(p.color(P.getX(i), P.getY(i), P.getZ(i), Math.floor(i / 3)));
      col[(o + i) * 3] = _c.r; col[(o + i) * 3 + 1] = _c.g; col[(o + i) * 3 + 2] = _c.b;
    }
    o += P.count;
    p.g.dispose();
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  g.computeBoundingSphere();
  return g;
}

/** Collects instance transforms + colours, then emits one InstancedMesh. */
export class Batch {
  constructor(geo, mat, { shadow = true } = {}) {
    this.geo = geo; this.mat = mat; this.shadow = shadow;
    this.mats = []; this.cols = [];
  }
  add(x, y, z, { ry = 0, rx = 0, rz = 0, s = 1, color = null } = {}) {
    _e.set(rx, ry, rz, 'YXZ');
    _q.setFromEuler(_e);
    const sc = Array.isArray(s) ? s : [s, s, s];
    this.mats.push(new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), _q.clone(), new THREE.Vector3(sc[0], sc[1], sc[2])));
    this.cols.push(color);
  }
  build() {
    if (!this.mats.length) return null;
    const mesh = new THREE.InstancedMesh(this.geo, this.mat, this.mats.length);
    const white = new THREE.Color(1, 1, 1);
    const anyColor = this.cols.some(Boolean);
    this.mats.forEach((m, i) => {
      mesh.setMatrixAt(i, m);
      if (anyColor) mesh.setColorAt(i, this.cols[i] ? _c.set(this.cols[i]) : white);
    });
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    mesh.computeBoundingSphere();
    mesh.castShadow = this.shadow;
    mesh.receiveShadow = true;
    return mesh;
  }
}

/* ---------- canvas helpers ---------- */
export function loadImage(src) {
  return new Promise((resolve) => {
    const img = new Image();
    img.decoding = 'async';
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
}
