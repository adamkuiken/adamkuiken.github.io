import * as THREE from 'three';

/*
  The road is a function x = centerX(z) that always heads toward -z, so every
  world point maps cleanly to (s = distance along road, u = sideways offset).
  Terrain, props and signs are all placed in that road-relative space.
*/
export const ROAD_HALF = 6;      // half width of the asphalt
export const LANE = 3;           // car drives in the right lane
export const ROAD_START = -340;  // s where the asphalt begins (behind the start line)
export const ROAD_END = 2790;    // s where the road ends at the cliff (past the last exit)

const Z0 = 800, Z1 = -3700;
const N = Z0 - Z1 + 1;
const XS = new Float64Array(N);
const SS = new Float64Array(N);

/** Road surface height: flat everywhere except the arch over the sea (s ≈ 610–830). */
export function roadY(s) {
  const a = Math.min(1, Math.max(0, (s - 585) / 70));
  const b = Math.min(1, Math.max(0, (s - 790) / 70));
  const sa = a * a * (3 - 2 * a), sb = b * b * (3 - 2 * b);
  return 6.5 * sa * (1 - sb);
}

export function centerX(z) {
  const d = -z;
  return 34 * Math.sin(d * 0.0042) + 20 * Math.sin(d * 0.0102 + 1.3) + 7 * Math.sin(d * 0.019 + 0.4);
}

(function buildTable() {
  let s = 0;
  for (let i = 0; i < N; i++) {
    XS[i] = centerX(Z0 - i);
    if (i > 0) {
      const dx = XS[i] - XS[i - 1];
      s += Math.sqrt(1 + dx * dx);
    }
    SS[i] = s;
  }
  const off = SS[Z0]; // index Z0 is z = 0  ->  s = 0
  for (let i = 0; i < N; i++) SS[i] -= off;
})();

export function sAtZ(z) {
  const f = Z0 - z;
  const i = Math.max(0, Math.min(N - 2, Math.floor(f)));
  const t = f - i;
  return SS[i] + (SS[i + 1] - SS[i]) * t;
}

export function zAtS(s) {
  let lo = 0, hi = N - 1;
  if (s <= SS[0]) return Z0;
  if (s >= SS[hi]) return Z1;
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1;
    if (SS[mid] <= s) lo = mid; else hi = mid;
  }
  const t = (s - SS[lo]) / (SS[hi] - SS[lo]);
  return Z0 - (lo + t);
}

/** Road frame at distance s: centre point, forward tangent T and right vector R (all in XZ). */
export function frame(s, out = {}) {
  const z = zAtS(s);
  const x = centerX(z);
  const dx = centerX(z - 0.5) - centerX(z + 0.5);
  const len = Math.hypot(dx, 1);
  out.x = x; out.z = z;
  out.tx = dx / len; out.tz = -1 / len;
  out.rx = 1 / len; out.rz = dx / len;
  return out;
}

const _f = {};
/** World point at distance s, `lat` units to the right of the centre line, height y. */
export function pointAt(s, lat = 0, y = 0, out = new THREE.Vector3()) {
  frame(s, _f);
  return out.set(_f.x + _f.rx * lat, y, _f.z + _f.rz * lat);
}

export function tangentAt(s, out = new THREE.Vector3()) {
  frame(s, _f);
  return out.set(_f.tx, 0, _f.tz);
}

export function rightAt(s, out = new THREE.Vector3()) {
  frame(s, _f);
  return out.set(_f.rx, 0, _f.rz);
}

/** Yaw (rotation about Y) that points an object's +Z along the road direction. */
export function yawAt(s) {
  frame(s, _f);
  return Math.atan2(_f.tx, _f.tz);
}

/* ---------- road mesh ---------- */
function roadTexture() {
  const c = document.createElement('canvas');
  c.width = 256; c.height = 512;
  const g = c.getContext('2d');
  g.fillStyle = '#4a4f5e';
  g.fillRect(0, 0, 256, 512);
  // speckle for a hand-inked asphalt feel
  for (let i = 0; i < 900; i++) {
    g.fillStyle = Math.random() < 0.5 ? 'rgba(0,0,0,0.12)' : 'rgba(255,255,255,0.06)';
    g.fillRect(Math.random() * 256, Math.random() * 512, 2, 2);
  }
  // edge lines
  g.fillStyle = '#f4f1e6';
  g.fillRect(14, 0, 9, 512);
  g.fillRect(233, 0, 9, 512);
  // dashed centre line, inked
  g.fillStyle = '#111';
  g.fillRect(118, 40, 20, 232);
  g.fillStyle = '#ffd23f';
  g.fillRect(121, 43, 14, 226);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = THREE.ClampToEdgeWrapping;
  t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

export function buildRoad(gradientMap) {
  const step = 2;
  const rows = Math.ceil((ROAD_END - ROAD_START) / step) + 1;
  const pos = new Float32Array(rows * 2 * 3);
  const uv = new Float32Array(rows * 2 * 2);
  const idx = [];
  for (let i = 0; i < rows; i++) {
    const s = ROAD_START + i * step;
    frame(s, _f);
    for (let k = 0; k < 2; k++) {
      const lat = k === 0 ? -ROAD_HALF : ROAD_HALF;
      const o = (i * 2 + k);
      pos[o * 3] = _f.x + _f.rx * lat;
      pos[o * 3 + 1] = roadY(s) + 0.03;
      pos[o * 3 + 2] = _f.z + _f.rz * lat;
      uv[o * 2] = k;
      uv[o * 2 + 1] = s / 18;
    }
    if (i > 0) {
      const a = (i - 1) * 2, b = a + 1, c = i * 2, d = c + 1;
      idx.push(a, b, c, b, d, c);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  const mat = new THREE.MeshToonMaterial({ map: roadTexture(), gradientMap });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.receiveShadow = true;
  return mesh;
}
