import * as THREE from 'three';
import { loadImage } from './util.js';
import { pointAt, tangentAt, rightAt, ROAD_HALF } from './road.js';
import { heightAt } from './zones.js';
import { centerX } from './road.js';

const FONT = '"Bangers", Impact, "Arial Black", sans-serif';
const PI = Math.PI;

/* ======================= 2D drawing helpers ======================= */
function makeCanvas(w, h) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  return [c, c.getContext('2d')];
}

function rr(g, x, y, w, h, r) {
  g.beginPath();
  g.moveTo(x + r, y);
  g.arcTo(x + w, y, x + w, y + h, r);
  g.arcTo(x + w, y + h, x, y + h, r);
  g.arcTo(x, y + h, x, y, r);
  g.arcTo(x, y, x + w, y, r);
  g.closePath();
}

function text(g, str, x, y, { size, color = '#fff', stroke = null, lw = 0, align = 'left', maxW = Infinity, shadow = null, glow = null }) {
  let sz = size;
  g.font = `${sz}px ${FONT}`;
  while (g.measureText(str).width > maxW && sz > 12) { sz -= 2; g.font = `${sz}px ${FONT}`; }
  g.textAlign = align;
  g.textBaseline = 'middle';
  g.lineJoin = 'round';
  if (shadow) { g.fillStyle = shadow; g.fillText(str, x + sz * 0.07, y + sz * 0.07); if (stroke) { g.strokeStyle = shadow; g.lineWidth = lw || sz * 0.14; g.strokeText(str, x + sz * 0.07, y + sz * 0.07); } }
  if (stroke) { g.strokeStyle = stroke; g.lineWidth = lw || sz * 0.14; g.strokeText(str, x, y); }
  if (glow) {
    g.save();
    g.shadowColor = glow; g.shadowBlur = sz * 0.5;
    g.fillStyle = color;
    for (let i = 0; i < 3; i++) g.fillText(str, x, y);
    g.restore();
  }
  g.fillStyle = color;
  g.fillText(str, x, y);
  return sz;
}

function dots(g, x, y, w, h, color, step = 16, r = 3) {
  g.save();
  g.beginPath(); g.rect(x, y, w, h); g.clip();
  g.fillStyle = color;
  let row = 0;
  for (let yy = y; yy < y + h + step; yy += step * 0.866, row++) {
    for (let xx = x + (row % 2 ? step / 2 : 0); xx < x + w + step; xx += step) {
      g.beginPath(); g.arc(xx, yy, r, 0, PI * 2); g.fill();
    }
  }
  g.restore();
}

function drawImg(g, img, x, y, w, h, fit = 'contain') {
  if (!img) return;
  const ir = img.width / img.height, br = w / h;
  let dw, dh;
  if ((fit === 'contain') === (ir > br)) { dw = w; dh = w / ir; } else { dh = h; dw = h * ir; }
  g.save();
  g.beginPath(); g.rect(x, y, w, h); g.clip();
  g.drawImage(img, x + (w - dw) / 2, y + (h - dh) / 2, dw, dh);
  g.restore();
}

function burst(g, cx, cy, ro, ri, n, fill, stroke = '#111') {
  g.beginPath();
  for (let i = 0; i < n * 2; i++) {
    const a = (i / (n * 2)) * PI * 2 - PI / 2;
    const r = i % 2 ? ri : ro;
    g.lineTo(cx + Math.cos(a) * r, cy + Math.sin(a) * r);
  }
  g.closePath();
  g.fillStyle = fill; g.fill();
  g.lineWidth = 7; g.strokeStyle = stroke; g.stroke();
}

function arrow(g, x, y, size, color, angle = -PI / 4) {
  g.save();
  g.translate(x, y); g.rotate(angle);
  g.fillStyle = color;
  g.beginPath();
  g.moveTo(size * 0.55, 0);
  g.lineTo(0, -size * 0.5);
  g.lineTo(0, -size * 0.18);
  g.lineTo(-size * 0.55, -size * 0.18);
  g.lineTo(-size * 0.55, size * 0.18);
  g.lineTo(0, size * 0.18);
  g.lineTo(0, size * 0.5);
  g.closePath(); g.fill();
  g.restore();
}

/* ======================= sign faces ======================= */
function drawGuide(sp, img) {
  const W = 1024, H = 614;
  const [c, g] = makeCanvas(W, H);
  g.fillStyle = '#0a6b3b'; g.fillRect(0, 0, W, H);
  dots(g, 0, 0, W, H, 'rgba(0,0,0,0.12)', 18, 3.4);
  g.strokeStyle = '#fff'; g.lineWidth = 12; rr(g, 22, 22, W - 44, H - 44, 36); g.stroke();
  const tab = `EXIT ${sp.exit}`;
  g.font = `58px ${FONT}`;
  const tw = g.measureText(tab).width + 60;
  g.fillStyle = '#ffd23f'; rr(g, 58, 54, tw, 80, 14); g.fill();
  g.lineWidth = 6; g.strokeStyle = '#111'; g.stroke();
  text(g, tab, 58 + tw / 2, 96, { size: 58, color: '#111', align: 'center' });

  if (sp.dests) {
    text(g, sp.lines[0], W - 70, 96, { size: 70, color: '#fff', align: 'right', maxW: W - tw - 200 });
    const angles = [-3 * PI / 4, -PI / 2, -PI / 4];
    sp.dests.forEach((d, i) => {
      const y = 228 + i * 118;
      arrow(g, 120, y, 70, '#fff', angles[i]);
      text(g, d, 190, y + 4, { size: 96, color: '#fff', maxW: W - 260 });
    });
    return c;
  }

  const colW = img ? 560 : W - 150;
  const lines = sp.lines;
  let y = lines.length > 1 ? 222 : 262;
  for (const line of lines) { text(g, line, 72, y, { size: lines.length > 1 ? 104 : 124, color: '#fff', maxW: colW }); y += lines.length > 1 ? 106 : 124; }
  if (sp.note) { text(g, sp.note, 72, y - 30, { size: 40, color: '#d8f5e3', maxW: colW }); y += 30; }
  arrow(g, 98, y + 18, 54, '#fff');
  text(g, sp.sub, 150, y + 20, { size: 60, color: '#fff', maxW: colW - 80 });
  if (img) {
    const bx = 650, by = 170, bw = 314, bh = 300;
    g.fillStyle = sp.imageBg || '#fff'; rr(g, bx, by, bw, bh, 22); g.fill();
    drawImg(g, img, bx + 16, by + 16, bw - 32, bh - 32, sp.imageFit || 'contain');
    g.lineWidth = 9; g.strokeStyle = '#fff'; rr(g, bx, by, bw, bh, 22); g.stroke();
  }
  if (sp.badge) {
    burst(g, W - 190, 112, 104, 74, 14, '#ffd23f');
    g.save(); g.translate(W - 190, 116); g.rotate(-0.14);
    text(g, sp.badge, 0, 0, { size: 46, color: '#ef3e36', stroke: '#111', lw: 7, align: 'center', maxW: 150 });
    g.restore();
  }
  return c;
}

function drawBillboard(sp, imgs) {
  const W = 1024, H = 512;
  const [c, g] = makeCanvas(W, H);
  const exitBurst = () => {
    burst(g, 112, 104, 96, 66, 12, '#ef3e36');
    text(g, 'EXIT', 112, 82, { size: 40, color: '#fff' , align: 'center' });
    text(g, String(sp.exit), 112, 124, { size: 58, color: '#ffd23f', stroke: '#111', lw: 8, align: 'center' });
  };

  if (sp.variant === 'about') {
    g.fillStyle = '#ffd23f'; g.fillRect(0, 0, W, H);
    dots(g, 0, 0, W, H, 'rgba(239,62,54,0.35)', 20, 5);
    g.fillStyle = '#fff'; g.fillRect(36, 36, 382, H - 72);
    drawImg(g, imgs[0], 48, 48, 358, H - 96, 'cover');
    g.lineWidth = 10; g.strokeStyle = '#111'; g.strokeRect(36, 36, 382, H - 72);
    text(g, sp.title, 720, 150, { size: 140, color: '#ef3e36', stroke: '#111', lw: 16, align: 'center', shadow: '#111', maxW: 560 });
    // speech-bubble subtitle
    g.fillStyle = '#fff'; rr(g, 470, 262, 500, 190, 40); g.fill();
    g.lineWidth = 8; g.strokeStyle = '#111'; g.stroke();
    g.beginPath(); g.moveTo(490, 330); g.lineTo(420, 300); g.lineTo(496, 380); g.closePath(); g.fillStyle = '#fff'; g.fill();
    g.beginPath(); g.moveTo(490, 330); g.lineTo(420, 300); g.lineTo(496, 380); g.stroke();
    g.fillStyle = '#fff'; g.fillRect(476, 320, 30, 64);
    (sp.subLines || [sp.sub]).forEach((l, i, a) => text(g, l, 720, 357 + (i - (a.length - 1) / 2) * 54, { size: 50, color: '#111', align: 'center', maxW: 460 }));
    g.lineWidth = 16; g.strokeStyle = '#111'; g.strokeRect(8, 8, W - 16, H - 16);
    return c;
  }

  if (sp.variant === 'resume') {
    g.fillStyle = '#1f7ae0'; g.fillRect(0, 0, W, H);
    dots(g, 0, 0, W, H, 'rgba(255,255,255,0.13)', 20, 4.5);
    const img = imgs[0];
    const ph = H - 64, pw = img ? ph * (img.width / img.height) : ph * 0.77;
    g.save();
    g.translate(48 + pw / 2, H / 2); g.rotate(-0.045);
    g.fillStyle = '#111'; g.fillRect(-pw / 2 + 12, -ph / 2 + 12, pw, ph);
    g.fillStyle = '#fff'; g.fillRect(-pw / 2, -ph / 2, pw, ph);
    if (img) g.drawImage(img, -pw / 2 + 6, -ph / 2 + 6, pw - 12, ph - 12);
    g.lineWidth = 6; g.strokeStyle = '#111'; g.strokeRect(-pw / 2, -ph / 2, pw, ph);
    g.restore();
    const cx = 48 + pw + (W - 48 - pw) / 2;
    text(g, sp.title, cx, 132, { size: 124, color: '#ffd23f', stroke: '#111', lw: 16, align: 'center', shadow: '#111', maxW: W - pw - 130 });
    g.fillStyle = '#fff'; rr(g, cx - 260, 230, 520, 90, 18); g.fill();
    g.lineWidth = 8; g.strokeStyle = '#111'; g.stroke();
    text(g, sp.sub, cx, 277, { size: 50, color: '#111', align: 'center', maxW: 480 });
    g.fillStyle = '#ffd23f'; rr(g, cx - 250, 358, 370, 86, 16); g.fill();
    g.lineWidth = 8; g.strokeStyle = '#111'; g.stroke();
    arrow(g, cx - 205, 401, 58, '#111', PI / 2);
    text(g, 'GRAB THE PDF', cx - 160, 404, { size: 54, color: '#111', maxW: 270 });
    burst(g, W - 104, H - 100, 78, 54, 12, '#ef3e36');
    text(g, 'EXIT', W - 104, H - 118, { size: 32, color: '#fff', align: 'center' });
    text(g, String(sp.exit), W - 104, H - 84, { size: 46, color: '#ffd23f', stroke: '#111', lw: 7, align: 'center' });
    g.lineWidth = 16; g.strokeStyle = '#111'; g.strokeRect(8, 8, W - 16, H - 16);
    return c;
  }

  if (sp.variant === 'gallery') {
    g.fillStyle = '#111'; g.fillRect(0, 0, W, H);
    const cols = 3, rows = 2, gap = 12;
    const cw = (W - gap * (cols + 1)) / cols, ch = (H - gap * (rows + 1)) / rows;
    imgs.forEach((im, i) => {
      const cx = i % cols, cy = Math.floor(i / cols);
      g.fillStyle = '#f6efe0';
      g.fillRect(gap + cx * (cw + gap), gap + cy * (ch + gap), cw, ch);
      drawImg(g, im, gap + cx * (cw + gap), gap + cy * (ch + gap), cw, ch, 'cover');
    });
    g.save();
    g.translate(W / 2, H / 2); g.rotate(-0.06);
    g.fillStyle = '#ffd23f'; g.fillRect(-W * 0.42, -62, W * 0.84, 124);
    g.lineWidth = 9; g.strokeStyle = '#111'; g.strokeRect(-W * 0.42, -62, W * 0.84, 124);
    text(g, sp.title, 0, 4, { size: 108, color: '#ef3e36', stroke: '#111', lw: 12, align: 'center' });
    g.restore();
    exitBurst();
    g.lineWidth = 16; g.strokeStyle = '#111'; g.strokeRect(8, 8, W - 16, H - 16);
    return c;
  }

  // image billboard (projects)
  g.fillStyle = sp.bg || '#fff'; g.fillRect(0, 0, W, H);
  dots(g, 0, 0, W, H - 128, sp.dotColor || 'rgba(0,0,0,0.08)', 18, 4);
  drawImg(g, imgs[0], 210, 34, W - 260, H - 196, 'contain');
  g.fillStyle = '#ffd23f'; g.fillRect(0, H - 132, W, 132);
  g.fillStyle = '#111'; g.fillRect(0, H - 140, W, 10);
  text(g, sp.title, W / 2, H - 64, { size: 78, color: '#111', align: 'center', maxW: W - 80 });
  exitBurst();
  g.lineWidth = 16; g.strokeStyle = '#111'; g.strokeRect(8, 8, W - 16, H - 16);
  return c;
}

function drawNeon(sp) {
  const W = 1024, H = 560;
  const [c, g] = makeCanvas(W, H);
  g.fillStyle = '#1b1035'; g.fillRect(0, 0, W, H);
  g.strokeStyle = 'rgba(255,255,255,0.05)'; g.lineWidth = 3;
  for (let y = 0; y < H; y += 40) {
    g.beginPath(); g.moveTo(0, y); g.lineTo(W, y); g.stroke();
    for (let x = (y / 40) % 2 ? 0 : 50; x < W; x += 100) { g.beginPath(); g.moveTo(x, y); g.lineTo(x, y + 40); g.stroke(); }
  }
  g.save();
  g.shadowColor = '#3fe0ff'; g.shadowBlur = 30;
  g.strokeStyle = '#b8f6ff'; g.lineWidth = 10;
  for (let i = 0; i < 2; i++) { rr(g, 40, 40, W - 80, H - 80, 40); g.stroke(); }
  g.restore();
  text(g, sp.title, W / 2, 210, { size: 150, color: '#ffe3f8', glow: '#ff4fd8', align: 'center', maxW: W - 140 });
  text(g, sp.sub, W / 2, 360, { size: 64, color: '#d9fbff', glow: '#3fe0ff', align: 'center', maxW: W - 200 });
  g.save();
  g.shadowColor = '#ffd23f'; g.shadowBlur = 24;
  g.strokeStyle = '#fff3b0'; g.lineWidth = 9; g.lineJoin = 'round';
  for (let i = 0; i < 2; i++) {
    g.beginPath(); g.moveTo(330, 450); g.lineTo(650, 450); g.lineTo(650, 425); g.lineTo(700, 462); g.lineTo(650, 499); g.lineTo(650, 474); g.lineTo(330, 474); g.closePath(); g.stroke();
  }
  g.restore();
  return c;
}

/* work-zone sign for the bonus "how I made this" stop */
function hazard(g, x, y, w, h, step = 40) {
  g.save();
  g.beginPath(); g.rect(x, y, w, h); g.clip();
  g.fillStyle = '#ffd23f'; g.fillRect(x, y, w, h);
  g.fillStyle = '#111';
  for (let k = -h; k < w + h; k += step * 2) {
    g.beginPath();
    g.moveTo(x + k, y + h); g.lineTo(x + k + step, y + h); g.lineTo(x + k + step + h, y); g.lineTo(x + k + h, y);
    g.closePath(); g.fill();
  }
  g.restore();
  g.lineWidth = 6; g.strokeStyle = '#111'; g.strokeRect(x, y, w, h);
}

function gear(g, cx, cy, r, teeth, color, hole) {
  g.save();
  g.translate(cx, cy);
  g.beginPath();
  for (let i = 0; i < teeth * 2; i++) {
    const a0 = (i / (teeth * 2)) * PI * 2, a1 = ((i + 1) / (teeth * 2)) * PI * 2;
    g.arc(0, 0, i % 2 ? r * 0.76 : r, a0, a1);
  }
  g.closePath();
  g.fillStyle = color; g.fill();
  g.beginPath(); g.arc(0, 0, r * 0.34, 0, PI * 2);
  g.fillStyle = hole; g.fill();
  g.restore();
}

function drawRoadwork(sp, exit) {
  const W = 1024, H = 640;
  const [c, g] = makeCanvas(W, H);
  const orange = '#ff8c2b';
  g.fillStyle = '#111'; g.fillRect(0, 0, W, H);
  g.fillStyle = orange; rr(g, 14, 14, W - 28, H - 28, 30); g.fill();
  dots(g, 14, 14, W - 28, H - 28, 'rgba(0,0,0,0.1)', 18, 3.2);
  g.lineWidth = 10; g.strokeStyle = '#111'; rr(g, 38, 38, W - 76, H - 76, 22); g.stroke();

  const tab = `EXIT ${exit}`;
  g.font = `54px ${FONT}`;
  const tw = g.measureText(tab).width + 54;
  g.fillStyle = '#111'; rr(g, 68, 66, tw, 76, 12); g.fill();
  text(g, tab, 68 + tw / 2, 106, { size: 54, color: orange, align: 'center' });

  burst(g, W - 152, 120, 84, 58, 12, '#ffd23f');
  g.save(); g.translate(W - 152, 124); g.rotate(-0.12);
  text(g, 'BONUS!', 0, 0, { size: 44, color: '#111', align: 'center' });
  g.restore();

  gear(g, 158, 300, 74, 10, '#111', orange);
  gear(g, 248, 398, 46, 8, '#111', orange);
  const lines = ['HOW I', 'MADE THIS!'];
  text(g, lines[0], 330, 238, { size: 122, color: '#111', maxW: W - 400 });
  text(g, lines[1], 330, 356, { size: 122, color: '#111', maxW: W - 400 });

  hazard(g, 62, 448, W - 124, 46);
  text(g, sp.sub, W / 2, 548, { size: 54, color: '#111', align: 'center', maxW: W - 150 });
  return c;
}

function shieldPath(g, x0, y0, w, h) {
  g.beginPath();
  g.moveTo(x0, y0 + h * 0.12);
  g.quadraticCurveTo(x0 + w * 0.25, y0 - h * 0.02, x0 + w * 0.5, y0 + h * 0.06);
  g.quadraticCurveTo(x0 + w * 0.75, y0 - h * 0.02, x0 + w, y0 + h * 0.12);
  g.lineTo(x0 + w, y0 + h * 0.45);
  g.bezierCurveTo(x0 + w, y0 + h * 0.8, x0 + w * 0.62, y0 + h * 0.92, x0 + w * 0.5, y0 + h);
  g.bezierCurveTo(x0 + w * 0.38, y0 + h * 0.92, x0, y0 + h * 0.8, x0, y0 + h * 0.45);
  g.closePath();
}

function drawShield(sh, exit) {
  const W = 512, H = 560;
  const [c, g] = makeCanvas(W, H);
  const pad = 14;
  shieldPath(g, pad, pad, W - pad * 2, H - pad * 2); g.fillStyle = '#111'; g.fill();
  shieldPath(g, pad + 12, pad + 12, W - pad * 2 - 24, H - pad * 2 - 24); g.fillStyle = '#fff'; g.fill();
  g.save();
  shieldPath(g, pad + 26, pad + 26, W - pad * 2 - 52, H - pad * 2 - 52); g.clip();
  g.fillStyle = '#1f4fbf'; g.fillRect(0, 0, W, H);
  dots(g, 0, 0, W, H, 'rgba(0,0,0,0.14)', 16, 3);
  g.fillStyle = '#d3202a'; g.fillRect(0, 0, W, 170);
  g.fillStyle = '#fff'; g.fillRect(0, 164, W, 12);
  g.restore();
  text(g, sh.top, W / 2, 118, { size: 64, color: '#fff', align: 'center', maxW: W - 120 });
  text(g, sh.mid, W / 2, 278, { size: 120, color: '#fff', align: 'center', maxW: W - 120 });
  text(g, sh.bot, W / 2, 392, { size: 58, color: '#ffd23f', align: 'center', maxW: W - 160 });
  return c;
}

function drawGantry(gp) {
  const W = 1024, H = 268;
  const [c, g] = makeCanvas(W, H);
  if (gp.variant === 'start') {
    const sq = 34;
    for (let y = 0; y < H; y += sq) for (let x = 0; x < W; x += sq) {
      g.fillStyle = ((x + y) / sq) % 2 ? '#111' : '#fff';
      g.fillRect(x, y, sq, sq);
    }
    g.fillStyle = '#ffd23f'; g.fillRect(200, 40, W - 400, H - 80);
    g.lineWidth = 10; g.strokeStyle = '#111'; g.strokeRect(200, 40, W - 400, H - 80);
    text(g, gp.title, W / 2, H / 2 + 6, { size: 150, color: '#ef3e36', stroke: '#111', lw: 14, align: 'center' });
    return c;
  }
  g.fillStyle = '#0a6b3b'; g.fillRect(0, 0, W, H);
  dots(g, 0, 0, W, H, 'rgba(0,0,0,0.12)', 18, 3.4);
  g.strokeStyle = '#fff'; g.lineWidth = 10; rr(g, 16, 16, W - 32, H - 32, 26); g.stroke();
  text(g, gp.title, 60, H / 2 + 4, { size: 120, color: '#fff', maxW: 600 });
  text(g, gp.sub, W - 60, H / 2 - 40, { size: 56, color: '#ffd23f', align: 'right', maxW: 360 });
  arrow(g, W - 230, H / 2 + 56, 64, '#fff', PI / 2);
  arrow(g, W - 120, H / 2 + 56, 64, '#fff', PI / 2);
  return c;
}

/* ======================= 3D builders ======================= */
function tex(canvas, aniso) {
  const t = new THREE.CanvasTexture(canvas);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = aniso;
  return t;
}

const SIGN_SPECS = {
  guide: { w: 10, h: 6, bottom: 2.7, lat: 11.5 },
  billboard: { w: 14, h: 7, bottom: 3.4, lat: 14 },
  gallery: { w: 16, h: 8, bottom: 3.2, lat: 15 },
  neon: { w: 10, h: 5.5, bottom: 4.4, lat: 11 },
  shields: { w: 11, h: 5.4, bottom: 2.6, lat: 11.5 },
  roadwork: { w: 10.5, h: 6.56, bottom: 2.6, lat: 11.5 },
};

export function signSpec(stop) {
  const t = stop.sign.type === 'billboard' && stop.sign.variant === 'gallery' ? 'gallery' : stop.sign.type;
  return SIGN_SPECS[t];
}

/** Reserve the ground around each sign so no trees grow in front of it. */
export function reserveSigns(reserve, { stops, gantries, art }) {
  for (const st of stops) {
    const sp = signSpec(st);
    const lat = st.side * sp.lat;
    reserve.add(st.s, lat, 16);
    reserve.add(st.s - 10, lat - st.side * 3, 14);
    reserve.add(st.s - 24, st.side * 6, 12);
  }
  for (const gp of gantries) { reserve.add(gp.s, -9, 5); reserve.add(gp.s, 9, 5); }
  for (const a of art) reserve.add(a.s, a.side * a.lat, 9);
}

function placeRoadside(group, s, lat, side, angle = 0.55) {
  const p = pointAt(s, lat);
  const u = p.x - centerX(p.z);
  p.y = Math.max(0, heightAt(p.z, u));
  group.position.copy(p);
  const T = tangentAt(s), R = rightAt(s);
  const n = T.clone().multiplyScalar(-1).addScaledVector(R, -side * angle).normalize();
  group.lookAt(p.clone().add(n));
  group.updateMatrixWorld(true);
  return n;
}

function faceInfo(group, localCenter, normal, w, h) {
  const center = group.localToWorld(localCenter.clone());
  const up = new THREE.Vector3(0, 1, 0);
  const right = new THREE.Vector3().crossVectors(up, normal).normalize();
  return { center, normal: normal.clone(), right, up, w, h };
}

const breathe = () => new Promise((r) => setTimeout(r, 0));

export async function buildSigns({ stops, gantries, art, gradientMap, aniso }) {
  try {
    await Promise.race([document.fonts.load(`80px "Bangers"`), new Promise((r) => setTimeout(r, 2500))]);
  } catch (e) { /* fall back to Impact */ }

  const group = new THREE.Group();
  const faces = {};
  const dimmable = [];
  const blinkers = [];
  const lampOn = new THREE.Color('#ffc23d'), lampOff = new THREE.Color('#4a3412');
  const steel = new THREE.MeshToonMaterial({ color: '#9aa0ac', gradientMap });
  const darkSteel = new THREE.MeshToonMaterial({ color: '#4a4f5e', gradientMap });
  const wood = new THREE.MeshToonMaterial({ color: '#8a5a32', gradientMap });
  const basic = (map, dim = true) => {
    const m = new THREE.MeshBasicMaterial({ map });
    if (dim) dimmable.push(m);
    return m;
  };
  const mesh = (geo, mat, x = 0, y = 0, z = 0) => {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x, y, z);
    m.castShadow = true; m.receiveShadow = true;
    return m;
  };

  // load every image any sign needs, in parallel
  const srcs = new Set();
  stops.forEach((st) => (st.sign.images || (st.sign.image ? [st.sign.image] : [])).forEach((s) => srcs.add(s)));
  art.forEach((a) => srcs.add(a.image));
  const imgMap = {};
  await Promise.all([...srcs].map(async (s) => { imgMap[s] = await loadImage(s); }));

  /* ---------- roadside stop signs ---------- */
  for (const st of stops) {
    const sp = st.sign;
    const spec = signSpec(st);
    const g = new THREE.Group();
    const lat = st.side * spec.lat;
    const cy = spec.bottom + spec.h / 2;
    let faceW = spec.w, faceH = spec.h;

    if (sp.type === 'shields') {
      sp.shields.forEach((sh, i) => {
        const x = (i === 0 ? -1 : 1) * 2.75;
        const t = tex(drawShield(sh, st.exit), aniso);
        const front = new THREE.Mesh(new THREE.PlaneGeometry(4.6, 5.0), new THREE.MeshBasicMaterial({ map: t, alphaTest: 0.5 }));
        dimmable.push(front.material);
        front.position.set(x, cy, 0.06);
        const back = new THREE.Mesh(new THREE.PlaneGeometry(4.6, 5.0), new THREE.MeshBasicMaterial({ map: t, alphaTest: 0.5, color: '#55596a' }));
        back.position.set(x, cy, 0.0);
        back.rotation.y = PI;
        back.castShadow = true;
        g.add(front, back, mesh(new THREE.CylinderGeometry(0.16, 0.16, cy), steel, x, cy / 2, -0.15));
      });
    } else if (sp.type === 'roadwork') {
      const t = tex(drawRoadwork(sp, st.exit), aniso);
      g.add(mesh(new THREE.BoxGeometry(spec.w, spec.h, 0.3), [darkSteel, darkSteel, darkSteel, darkSteel, basic(t), darkSteel], 0, cy, 0));
      for (const x of [-spec.w * 0.32, spec.w * 0.32]) g.add(mesh(new THREE.BoxGeometry(0.3, cy, 0.3), steel, x, cy / 2, -0.25));
      // amber warning lamps that take turns blinking
      for (const x of [-spec.w * 0.42, spec.w * 0.42]) {
        const top = spec.bottom + spec.h;
        g.add(mesh(new THREE.BoxGeometry(0.22, 0.55, 0.22), darkSteel, x, top + 0.27, 0));
        const lampMat = new THREE.MeshBasicMaterial({ color: lampOn });
        const lamp = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, 0.28, 14), lampMat);
        lamp.rotation.x = PI / 2;
        lamp.position.set(x, top + 0.75, 0.12);
        g.add(lamp);
        blinkers.push({ mat: lampMat, phase: x > 0 ? PI : 0 });
      }
    } else if (sp.type === 'neon') {
      const t = tex(drawNeon(sp), aniso);
      const mats = [darkSteel, darkSteel, darkSteel, darkSteel, basic(t, false), darkSteel];
      g.add(mesh(new THREE.BoxGeometry(spec.w, spec.h, 0.5), mats, 0, cy, 0));
      g.add(mesh(new THREE.CylinderGeometry(0.3, 0.36, spec.bottom + 0.2, 10), darkSteel, 0, (spec.bottom + 0.2) / 2, -0.5));
      g.add(mesh(new THREE.BoxGeometry(spec.w + 0.4, 0.3, 0.7), darkSteel, 0, spec.bottom - 0.1, 0));
    } else {
      const imgs = (sp.images || [sp.image]).map((s) => imgMap[s]).filter(Boolean);
      const canvas = sp.type === 'guide' ? drawGuide({ ...sp, exit: st.exit }, imgs[0]) : drawBillboard({ ...sp, exit: st.exit }, imgs);
      const t = tex(canvas, aniso);
      const side = sp.type === 'guide' ? steel : darkSteel;
      const mats = [side, side, side, side, basic(t), side];
      const depth = sp.type === 'guide' ? 0.25 : 0.5;
      g.add(mesh(new THREE.BoxGeometry(spec.w, spec.h, depth), mats, 0, cy, 0));
      if (sp.type === 'guide') {
        for (const x of [-3.3, 3.3]) g.add(mesh(new THREE.CylinderGeometry(0.17, 0.17, cy + spec.h * 0.35), steel, x, (cy + spec.h * 0.35) / 2, -0.25));
      } else {
        for (const x of [-spec.w * 0.3, spec.w * 0.3]) g.add(mesh(new THREE.BoxGeometry(0.55, cy, 0.55), darkSteel, x, cy / 2, -0.6));
        g.add(mesh(new THREE.BoxGeometry(spec.w, 0.16, 1.2), darkSteel, 0, spec.bottom - 0.25, 0.35));
        const lampMat = new THREE.MeshBasicMaterial({ color: '#fff3b0' });
        for (let k = -1; k <= 1; k++) {
          g.add(mesh(new THREE.BoxGeometry(0.2, 0.9, 0.2), darkSteel, k * spec.w * 0.33, spec.bottom + spec.h + 0.35, 0.3));
          g.add(mesh(new THREE.BoxGeometry(0.8, 0.3, 0.5), lampMat, k * spec.w * 0.33, spec.bottom + spec.h + 0.8, 0.6));
        }
      }
      faceW = spec.w; faceH = spec.h;
    }

    const n = placeRoadside(g, st.s, lat, st.side);
    group.add(g);
    faces[st.id] = faceInfo(g, new THREE.Vector3(0, cy, 0.3), n, faceW, faceH);
    await breathe(); // one sign per task keeps the page responsive while loading
  }

  /* ---------- overhead gantries ---------- */
  for (const gp of gantries) {
    const g = new THREE.Group();
    const t = tex(drawGantry(gp), aniso);
    const span = (ROAD_HALF + 2.8) * 2;
    const isStart = gp.variant === 'start';
    const faceH = isStart ? 2.8 : 3.4, faceY = isStart ? 8.4 : 8.7;
    for (const x of [-span / 2, span / 2]) g.add(mesh(new THREE.BoxGeometry(0.6, faceY + faceH / 2 + 0.6, 0.6), isStart ? darkSteel : steel, x, (faceY + faceH / 2 + 0.6) / 2, 0));
    g.add(mesh(new THREE.BoxGeometry(span + 0.6, 0.6, 0.6), isStart ? darkSteel : steel, 0, faceY + faceH / 2 + 0.3, 0));
    const fm = basic(t);
    const side = isStart ? darkSteel : steel;
    g.add(mesh(new THREE.BoxGeometry(13, faceH, 0.25), [side, side, side, side, fm, side], 0, faceY, 0.35));
    const p = pointAt(gp.s, 0);
    g.position.copy(p);
    g.lookAt(p.clone().sub(tangentAt(gp.s)));
    group.add(g);
    await breathe();
  }

  /* ---------- roadside art frames (gallery) ---------- */
  for (const a of art) {
    const img = imgMap[a.image];
    if (!img) continue;
    const t = new THREE.Texture(img);
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = aniso;
    t.needsUpdate = true;
    const H = 5.6, W = Math.min(8, H * (img.width / img.height));
    const g = new THREE.Group();
    const bottom = 2.4, cy = bottom + H / 2;
    g.add(mesh(new THREE.BoxGeometry(W + 0.9, H + 0.9, 0.3), wood, 0, cy, 0));
    const pic = new THREE.Mesh(new THREE.PlaneGeometry(W, H), basic(t));
    pic.position.set(0, cy, 0.17);
    g.add(pic);
    for (const x of [-W * 0.32, W * 0.32]) g.add(mesh(new THREE.BoxGeometry(0.3, cy, 0.3), wood, x, cy / 2, -0.25));
    placeRoadside(g, a.s, a.side * a.lat, a.side, 0.75);
    g.rotateZ((a.tilt || 0));
    group.add(g);
  }

  return {
    group,
    faces,
    setNight(night) {
      const k = 1 - 0.38 * night;
      for (const m of dimmable) m.color.setScalar(k);
    },
    update(time) {
      for (const b of blinkers) b.mat.color.copy(Math.sin(time * 5 + b.phase) > 0 ? lampOn : lampOff);
    },
  };
}
