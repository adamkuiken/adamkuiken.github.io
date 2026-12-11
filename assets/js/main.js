import { STOPS, GANTRIES, ART, CHAPTERS, SECTIONS } from './stops.js';

/*
  Scroll drives the trip. The page's scroll range is split into a timeline:
    intro → [drive → focus-in → hold → focus-out] × every stop
  While "holding" at a sign, extra scroll moves a long panel's text instead of the car.
*/

const root = document.documentElement;
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const lerp = (a, b, t) => a + (b - a) * t;
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const easeInOut = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
const easeOutCubic = (t) => 1 - Math.pow(1 - t, 3);

const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
const CFG = {
  introVh: 0.8,
  unitVh: 0.0046,     // scroll (in viewport heights) per world unit driven
  focusInVh: 0.55,
  holdMinVh: 0.4,
  holdPadVh: 0.3,
  focusOutVh: 0.4,
  park: 17,           // the car stops this far before each sign
};
const SECTION_COLORS = {
  about: '#ffd23f', career: '#118c4f', projects: '#ff8c2b', art: '#ef3e36',
  skills: '#1f7ae0', certifications: '#1f7ae0', resume: '#3fa9f5', contact: '#ff4fd8', making: '#ff9f1c',
};

const ui = {
  canvas: $('#scene'),
  cover: $('.cover'),
  track: $('.track'),
  scrim: $('.scrim'),
  sfx: $('.sfx'),
  hint: $('.scroll-hint'),
  routeStops: $('.route__stops'),
  routeCar: $('.route__car'),
  menu: $('#menu'),
  toggle: $('.nav-toggle'),
  lightbox: $('.lightbox'),
};

const panels = STOPS.map((st) => {
  const el = document.getElementById(st.id);
  return {
    st, el,
    body: $('.panel__body', el),
    content: $('.panel__content', el),
    natW: 1, natH: 1, cx: 0, cy: 0, overflow: 0,
    tilt: (st.exit % 2 ? -1 : 1) * 0.6,
  };
});
const chapters = CHAPTERS.map((c) => ({ ...c, el: document.getElementById(c.el) }));

const drive = {
  world: null,
  running: false,
  timeline: null,
  layoutW: 0, layoutH: 0,
  cur: 0, prevS: 0, speed: 0, time: 0, last: 0,
  tween: null,
  lastInput: 0, touching: false,
  sfxDone: false,
  activeIndex: -1,
  lastSample: null,
  lastRender: 0, readyAt: 0,
  routeButtons: [],
  menuLinks: $$('.menu a[data-nav]'),
};

/* ===================================================================
   Common UI (both modes)
   =================================================================== */
document.querySelectorAll('[data-year]').forEach((n) => (n.textContent = new Date().getFullYear()));

function closeMenu() {
  ui.menu.classList.remove('is-open');
  ui.toggle.setAttribute('aria-expanded', 'false');
}
ui.toggle.addEventListener('click', () => {
  const open = ui.menu.classList.toggle('is-open');
  ui.toggle.setAttribute('aria-expanded', open ? 'true' : 'false');
});
document.addEventListener('click', (e) => {
  if (ui.menu.classList.contains('is-open') && !ui.menu.contains(e.target) && !ui.toggle.contains(e.target)) closeMenu();
});

// in-page navigation
$$('[data-nav]').forEach((a) => {
  a.addEventListener('click', (e) => {
    const sec = SECTIONS.find((s) => s.id === a.dataset.nav);
    if (!sec) return;
    closeMenu();
    if (isDrive()) {
      e.preventDefault();
      goToSection(sec, true);
      history.replaceState(null, '', '#' + sec.id);
    }
  });
});

// switch between drive and comic
$$('[data-mode-toggle]').forEach((b) => b.addEventListener('click', () => setMode(isDrive() ? 'comic' : 'drive')));
$$('[data-mode-set]').forEach((b) => b.addEventListener('click', (e) => {
  if (b.dataset.modeSet === 'comic' && isDrive()) { e.preventDefault(); setMode('comic'); }
}));

// YouTube: load the player only when asked
$$('.video-btn').forEach((btn) => btn.addEventListener('click', () => {
  const f = document.createElement('iframe');
  f.src = `https://www.youtube-nocookie.com/embed/${btn.dataset.youtube}?autoplay=1&rel=0`;
  f.title = btn.dataset.title || 'Video';
  f.allow = 'accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture';
  f.allowFullscreen = true;
  btn.replaceWith(f);
}));

// lightbox for the gallery
$$('.gallery__item').forEach((b) => b.addEventListener('click', () => {
  const img = $('.lightbox__img', ui.lightbox);
  const thumb = $('img', b);
  img.src = b.dataset.full;
  img.alt = thumb ? thumb.alt : '';
  root.style.overflow = 'hidden';
  ui.lightbox.showModal();
}));
ui.lightbox.addEventListener('close', () => { root.style.overflow = ''; });
ui.lightbox.addEventListener('click', (e) => { if (e.target === ui.lightbox) ui.lightbox.close(); });

function isDrive() { return root.classList.contains('mode-drive'); }

function savePref(mode) { try { localStorage.setItem('ak-mode', mode); } catch (e) { /* private mode */ } }

/* ===================================================================
   Mode switching
   =================================================================== */
async function setMode(mode) {
  closeMenu();
  savePref(mode);
  if (mode === 'comic') {
    const sec = currentSectionDrive();
    stopDrive();
    root.classList.remove('mode-drive', 'is-loading');
    root.classList.add('mode-comic');
    resetOverlayStyles();
    const target = sec && document.getElementById(sec.comic);
    requestAnimationFrame(() => {
      if (target && sec.id !== 'home') target.scrollIntoView({ block: 'start' });
      else window.scrollTo(0, 0);
    });
  } else {
    const sec = currentSectionComic();
    root.classList.remove('mode-comic');
    root.classList.add('mode-drive');
    const ok = await startDrive();
    if (ok && sec) goToSection(sec, false);
  }
}

function currentSectionComic() {
  let best = SECTIONS[0];
  for (const sec of SECTIONS) {
    const el = document.getElementById(sec.comic);
    if (el && el.getBoundingClientRect().top < window.innerHeight * 0.4) best = sec;
  }
  return best;
}

function currentSectionDrive() {
  const s = drive.lastSample;
  if (!s || s.i < 0 || (s.seg.type === 'drive' && s.t < 0.5 && s.i === 0)) return SECTIONS[0];
  const stop = STOPS[s.seg.type === 'drive' && s.t < 0.5 ? Math.max(0, s.i - 1) : s.i];
  return SECTIONS.find((x) => x.id === stop.section) || SECTIONS[0];
}

function resetOverlayStyles() {
  for (const p of panels) {
    p.el.removeAttribute('style');
    p.content.removeAttribute('style');
    p.el.classList.remove('is-active', 'is-live', 'has-more');
    p.el.inert = false;
  }
  for (const c of chapters) { c.el.removeAttribute('style'); c.el.classList.remove('is-active'); }
  ui.cover.removeAttribute('style');
  ui.cover.inert = false;
  ui.track.style.height = '';
  $$('.menu a').forEach((a) => a.removeAttribute('aria-current'));
}

function fallbackToComic(err) {
  console.error('3D drive unavailable, showing the comic layout instead.', err);
  root.classList.remove('mode-drive', 'is-loading');
  root.classList.add('mode-comic', 'no-webgl');
  resetOverlayStyles();
}

/* ===================================================================
   Drive mode
   =================================================================== */
function lowPowerDevice() {
  const coarse = matchMedia('(pointer: coarse)').matches;
  const cores = navigator.hardwareConcurrency || 4;
  return coarse || cores <= 4 || Math.min(screen.width, screen.height) < 600;
}

async function startDrive() {
  if (!drive.world) {
    root.classList.add('is-loading');
    try {
      // Let the cover paint in its final font before the heavy 3D build starts
      // (the 3D code is already downloading in parallel via modulepreload).
      await Promise.race([document.fonts.ready, new Promise((r) => setTimeout(r, 1200))]);
      await new Promise((r) => requestAnimationFrame(() => setTimeout(r, 0)));
      const { createWorld } = await import('./world/world.js');
      drive.world = await createWorld(ui.canvas, { stops: STOPS, gantries: GANTRIES, art: ART, lowPower: lowPowerDevice() });
      buildRoute();
    } catch (err) {
      fallbackToComic(err);
      return false;
    }
  }
  if (!isDrive()) return false;
  history.scrollRestoration = 'manual';
  onResize(true);
  drive.cur = window.scrollY;
  drive.prevS = sample(drive.cur).carS;
  drive.running = true;
  drive.last = performance.now();
  drive.readyAt = drive.last;
  drive.lastRender = 0;
  requestAnimationFrame(frame);
  // two frames so the first image is on screen before the loader goes
  requestAnimationFrame(() => requestAnimationFrame(() => root.classList.remove('is-loading')));
  return true;
}

function stopDrive() {
  drive.running = false;
  drive.tween = null;
}

/* ---------- measuring + timeline ---------- */
function measurePanels() {
  for (const p of panels) {
    p.el.style.transform = 'translate(-50%, -50%)';
    p.content.style.transform = '';
  }
  for (const p of panels) {
    const r = p.el.getBoundingClientRect();
    p.natW = r.width; p.natH = r.height;
    p.cx = r.left + r.width / 2; p.cy = r.top + r.height / 2;
    p.overflow = Math.max(0, Math.ceil(p.content.offsetHeight - p.body.clientHeight));
    p.el.classList.toggle('has-more', p.overflow > 4);
  }
}

function buildTimeline() {
  const vh = drive.layoutH;
  const unit = vh * CFG.unitVh;
  const segs = [];
  let px = 0;
  const push = (o) => { o.start = px; o.end = px + o.len; px += o.len; segs.push(o); };
  push({ type: 'intro', len: vh * CFG.introVh, i: -1 });
  let sPrev = 0;
  STOPS.forEach((st, i) => {
    const park = st.s - CFG.park;
    push({ type: 'drive', len: Math.max(vh * 0.35, (park - sPrev) * unit), s0: sPrev, s1: park, i });
    push({ type: 'in', len: vh * CFG.focusInVh, i, park });
    const ov = panels[i].overflow;
    push({ type: 'hold', len: Math.max(vh * CFG.holdMinVh, ov + vh * CFG.holdPadVh), i, park, ov });
    // the panel leaves scrolled to its end, so focus-out needs the same overflow
    if (i < STOPS.length - 1) push({ type: 'out', len: vh * CFG.focusOutVh, i, park, ov });
    sPrev = park;
  });
  return { segs, total: px };
}

// accelerate away from a stop, cruise, brake into the next one
function trapezoid(t, a = 0.2, d = 0.28) {
  const vmax = 1 / (1 - a / 2 - d / 2);
  if (t < a) return (vmax * t * t) / (2 * a);
  if (t < 1 - d) return vmax * (a / 2 + (t - a));
  const r = 1 - t;
  return 1 - (vmax * r * r) / (2 * d);
}

function sample(px) {
  const tl = drive.timeline;
  px = clamp(px, 0, tl.total);
  let seg = tl.segs[tl.segs.length - 1];
  for (const s of tl.segs) if (px < s.end) { seg = s; break; }
  const t = seg.len > 0 ? clamp((px - seg.start) / seg.len) : 1;
  const o = { seg, t, px, i: seg.i, introT: 1, focus: 0, carS: 0, holdY: 0 };
  switch (seg.type) {
    case 'intro': o.introT = t; o.carS = 0; break;
    case 'drive': o.carS = lerp(seg.s0, seg.s1, trapezoid(t)); break;
    case 'in': o.carS = seg.park; o.focus = t; break;
    case 'hold': {
      o.carS = seg.park; o.focus = 1;
      const pad = (seg.len - seg.ov) / 2;
      o.holdY = clamp(px - seg.start - pad, 0, seg.ov);
      break;
    }
    case 'out': o.carS = seg.park; o.focus = 1 - t; o.holdY = seg.ov; break;
  }
  return o;
}

function holdStartPx(i) {
  const seg = drive.timeline.segs.find((s) => s.type === 'hold' && s.i === i);
  return seg ? seg.start + 1 : 0;
}

function onResize(force = false) {
  if (!drive.world) return;
  const w = window.innerWidth, h = window.innerHeight;
  drive.world.resize(w, h);
  // mobile URL bars change the height constantly; only re-flow the trip for real changes
  if (!force && w === drive.layoutW && Math.abs(h - drive.layoutH) < 160) return;
  const before = drive.timeline ? sample(window.scrollY) : null;
  drive.layoutW = w; drive.layoutH = h;
  measurePanels();
  drive.timeline = buildTimeline();
  ui.track.style.height = `${drive.timeline.total + h}px`;
  layoutRoute();
  if (before) {
    const idx = drive.timeline.segs.findIndex((s) => s.type === before.seg.type && s.i === before.seg.i);
    if (idx >= 0) {
      const seg = drive.timeline.segs[idx];
      const px = seg.start + before.t * seg.len;
      window.scrollTo(0, px);
      drive.cur = px;
    }
  }
}
let resizeTimer = 0;
window.addEventListener('resize', () => {
  if (!isDrive() || !drive.world) return;
  drive.world.resize(window.innerWidth, window.innerHeight);
  clearTimeout(resizeTimer);
  resizeTimer = setTimeout(() => onResize(false), 160);
});
document.fonts && document.fonts.ready.then(() => { if (isDrive() && drive.world) onResize(true); });

/* ---------- route map ---------- */
function buildRoute() {
  ui.routeStops.innerHTML = '';
  const items = [{ id: null, label: 'Start', section: 'home' }, ...STOPS];
  items.forEach((st, k) => {
    const li = document.createElement('li');
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'route__stop';
    const label = st.id ? `Exit ${st.exit}: ${st.label}` : 'Start';
    b.dataset.label = label;
    b.setAttribute('aria-label', label);
    b.style.setProperty('--c', SECTION_COLORS[st.section] || '#fff');
    b.addEventListener('click', () => (st.id ? goToStop(k - 1, true) : goToPx(0, true)));
    li.appendChild(b);
    ui.routeStops.appendChild(li);
  });
  drive.routeButtons = $$('.route__stop', ui.routeStops);
}

function layoutRoute() {
  const tl = drive.timeline;
  const lis = $$('li', ui.routeStops);
  lis.forEach((li, k) => {
    const px = k === 0 ? 0 : holdStartPx(k - 1);
    li.style.left = `${(px / tl.total) * 100}%`;
  });
}

/* ---------- navigation ---------- */
function goToPx(px, animate, focusEl = null) {
  const target = clamp(px, 0, drive.timeline.total);
  if (!animate || reducedMotion) {
    window.scrollTo(0, target);
    drive.cur = target;
    drive.prevS = sample(target).carS;
    if (focusEl) focusEl.focus({ preventScroll: true });
    return;
  }
  const start = window.scrollY;
  const dist = target - start;
  const dur = clamp((Math.abs(dist) / drive.layoutH) * 90, 700, 2400);
  drive.tween = { start, dist, t0: performance.now(), dur, focusEl };
}

function goToStop(i, animate) {
  goToPx(holdStartPx(i), animate, panels[i] && panels[i].el);
}

function goToSection(sec, animate) {
  if (!drive.timeline) return;
  if (!sec.stop) return goToPx(0, animate);
  const i = STOPS.findIndex((s) => s.id === sec.stop);
  if (i >= 0) goToStop(i, animate);
}

function currentStopIndex() {
  const px = window.scrollY + 2;
  let idx = -1;
  STOPS.forEach((_, i) => { if (holdStartPx(i) <= px) idx = i; });
  return idx;
}

window.addEventListener('keydown', (e) => {
  if (!isDrive() || !drive.timeline || e.altKey || e.ctrlKey || e.metaKey) return;
  if (ui.lightbox.open || /INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName)) return;
  const cur = currentStopIndex();
  if (e.key === 'ArrowRight' || e.key === 'n') {
    e.preventDefault();
    goToStop(Math.min(STOPS.length - 1, cur + 1), true);
  } else if (e.key === 'ArrowLeft' || e.key === 'p') {
    e.preventDefault();
    const atHold = drive.lastSample && drive.lastSample.seg.type === 'hold' && drive.lastSample.i === cur;
    const target = atHold ? cur - 1 : cur;
    if (target < 0) goToPx(0, true); else goToStop(target, true);
  }
});

// any manual input cancels an automatic scroll
const cancelTween = () => { drive.tween = null; drive.lastInput = performance.now(); };
window.addEventListener('wheel', cancelTween, { passive: true });
window.addEventListener('touchstart', () => { cancelTween(); drive.touching = true; }, { passive: true });
window.addEventListener('touchend', () => { drive.touching = false; drive.lastInput = performance.now(); }, { passive: true });
window.addEventListener('keydown', (e) => { if (/Arrow|Page|Home|End| /.test(e.key)) drive.lastInput = performance.now(); });
window.addEventListener('scroll', () => { if (!drive.tween) drive.lastInput = performance.now(); }, { passive: true });

/* ---------- gentle settling ----------
   If the reader stops scrolling half-way into a sign, finish the move for them
   so a panel is never left half-faded. */
function maybeSettle(now) {
  if (drive.tween || drive.touching || now - drive.lastInput < 280) return;
  const s = drive.lastSample;
  if (!s || Math.abs(window.scrollY - drive.cur) > 2) return;
  if (s.seg.type === 'in' && s.t > 0.3 && s.t < 0.999) {
    drive.tween = { start: window.scrollY, dist: s.seg.end + 1 - window.scrollY, t0: now, dur: 420 };
  } else if (s.seg.type === 'out' && s.t > 0.001 && s.t < 0.4) {
    drive.tween = { start: window.scrollY, dist: s.seg.start - 1 - window.scrollY, t0: now, dur: 380 };
  }
}

/* ---------- adaptive resolution ----------
   While driving, estimate what a frame costs the GPU. If it's over the 60 fps budget,
   render fewer pixels: GPU time grows with pixel count (quality²), so jump straight to
   a scale that should fit (~13 ms), never below half resolution. */
const gov = { frames: [], gpu: [], gpuSeen: 0, lastChange: 0 };
function governQuality(frameMs, now) {
  const w = drive.world;
  if (w.gpu && w.gpu.count !== gov.gpuSeen) { gov.gpu.push(w.gpu.last); gov.gpuSeen = w.gpu.count; }
  if (frameMs > 100 || now - drive.readyAt < 1500) return; // tab switch, warm-up
  gov.frames.push(frameMs);
  if (gov.frames.length < 60) return;
  const n = gov.frames.length;
  const mean = gov.frames.reduce((a, b) => a + b, 0) / n;
  const sd = Math.sqrt(gov.frames.reduce((a, b) => a + (b - mean) ** 2, 0) / n);
  const gpuMean = gov.gpu.length >= 20 ? gov.gpu.reduce((a, b) => a + b, 0) / gov.gpu.length : null;
  gov.frames = []; gov.gpu = [];
  if (w.quality <= 0.5 || now - gov.lastChange < 1000) return;
  let load = null;
  if (gpuMean != null) load = gpuMean; // measured on the GPU
  // otherwise use frame times, but not when they're a steady ~33 ms: that's a 30 fps
  // cap (battery saver modes), which fewer pixels wouldn't fix
  else if (mean > 22 && !(sd < 2.5 && mean > 31 && mean < 36)) load = mean;
  if (load != null && load > 16) {
    w.setQuality(Math.max(0.5, w.quality * Math.min(0.85, Math.sqrt(13 / load))));
    gov.lastChange = now;
  }
}

/* ---------- frame ---------- */
function frame(now) {
  if (!drive.running) return;
  const dt = Math.min(0.05, Math.max(0.001, (now - drive.last) / 1000));
  drive.last = now;
  drive.time += dt;

  if (drive.tween) {
    const tw = drive.tween;
    const k = clamp((now - tw.t0) / tw.dur);
    window.scrollTo(0, tw.start + tw.dist * easeInOut(k));
    if (k >= 1) {
      drive.tween = null;
      drive.lastInput = now;
      if (tw.focusEl) tw.focusEl.focus({ preventScroll: true });
    }
  }

  const target = window.scrollY;
  drive.cur += (target - drive.cur) * (1 - Math.exp(-dt * 7.5));
  if (Math.abs(target - drive.cur) < 0.5) drive.cur = target;

  const st = sample(drive.cur);
  drive.lastSample = st;
  const rawSpeed = (st.carS - drive.prevS) / dt;
  drive.prevS = st.carS;
  drive.speed = lerp(drive.speed, rawSpeed, 1 - Math.exp(-dt * 6));

  // Parked (nobody scrolling): draw less often to save battery: 20 fps behind an open
  // sign, 30 fps elsewhere. Only a few slow things move then (clouds, water, turbines).
  const idle = !drive.tween && !drive.touching && target === drive.cur
    && Math.abs(drive.speed) < 0.3 && now - drive.lastInput > 1500;
  const gap = idle ? (st.focus >= 1 ? 50 : 33) : 0;
  if (now - drive.lastRender >= gap - 4) {
    drive.world.update({
      carS: st.carS,
      speed: drive.speed,
      introT: st.introT,
      focus: st.focus,
      focusId: st.i >= 0 ? STOPS[st.i].id : null,
    }, Math.min(0.1, drive.lastRender ? (now - drive.lastRender) / 1000 : dt), drive.time);
    drive.world.render();
    if (!idle && drive.lastRender) governQuality(now - drive.lastRender, now);
    drive.lastRender = now;
  }
  updateOverlay(st);
  maybeSettle(now);
  requestAnimationFrame(frame);
}

/* ---------- HTML overlay choreography ---------- */
function updateOverlay(st) {
  const vh = drive.layoutH;

  // cover + scroll hint
  const coverOut = st.seg.type === 'intro' ? smooth(0, 0.45, st.t) : 1;
  ui.cover.style.opacity = String(1 - coverOut);
  ui.cover.style.transform = `translateY(${-coverOut * 80}px)`;
  ui.cover.style.visibility = coverOut >= 1 ? 'hidden' : 'visible';
  ui.cover.inert = coverOut > 0.5;
  ui.hint.style.opacity = String(1 - smooth(0, vh * 0.12, drive.cur));

  if (!drive.sfxDone && st.seg.type === 'intro' && st.t > 0.35) {
    drive.sfxDone = true;
    ui.sfx.classList.add('is-pop');
  }

  // panels
  const active = st.focus > 0 ? st.i : -1;
  const e = easeInOut(st.focus);
  const reveal = clamp((e - 0.5) / 0.45);
  panels.forEach((p, i) => {
    if (i !== active || reveal <= 0) {
      if (p.el.classList.contains('is-active')) {
        p.el.classList.remove('is-active', 'is-live');
        p.el.style.opacity = '0';
        p.el.inert = true;
      } else if (!p.el.inert) p.el.inert = true;
      return;
    }
    const rect = drive.world.projectFace(p.st.id);
    const k = easeOutCubic(reveal);
    let scale = k, dx = 0, dy = 0;
    if (rect) {
      const s0 = Math.min(rect.w / p.natW, rect.h / p.natH);
      scale = lerp(s0, 1, k);
      dx = lerp(rect.x + rect.w / 2 - p.cx, 0, k);
      dy = lerp(rect.y + rect.h / 2 - p.cy, 0, k);
    }
    p.el.classList.add('is-active');
    p.el.classList.toggle('is-live', reveal > 0.6);
    p.el.inert = reveal <= 0.6;
    p.el.style.opacity = String(clamp(reveal * 2.4));
    p.el.style.transform = `translate(-50%, -50%) translate(${dx.toFixed(1)}px, ${dy.toFixed(1)}px) scale(${scale.toFixed(4)}) rotate(${(p.tilt * k).toFixed(2)}deg)`;
    p.content.style.transform = `translateY(${-st.holdY}px)`;
    if (p.overflow > 4) p.el.style.setProperty('--read', (st.holdY / p.overflow).toFixed(3));
  });
  drive.activeIndex = active;
  ui.scrim.style.opacity = String(reveal * 0.9);

  // narration captions under the gantries
  for (const c of chapters) {
    const d = st.carS - c.s;
    const show = st.focus === 0 ? smooth(-90, -50, d) * (1 - smooth(60, 110, d)) : 0;
    c.el.classList.toggle('is-active', show > 0.01);
    c.el.style.opacity = String(show);
    c.el.style.transform = `translateX(${(1 - show) * -30}px)`;
  }

  // route map + menu highlight
  const frac = clamp(drive.cur / drive.timeline.total);
  ui.routeCar.style.left = `calc(22px + (100% - 44px) * ${frac.toFixed(4)})`;
  const cur = currentStopIndex();
  drive.routeButtons.forEach((b, k) => {
    if ((k - 1 === cur) !== (b.getAttribute('aria-current') === 'true')) {
      if (k - 1 === cur) b.setAttribute('aria-current', 'true'); else b.removeAttribute('aria-current');
    }
  });
  const sec = currentSectionDrive();
  drive.menuLinks.forEach((a) => {
    const on = a.dataset.nav === sec.id;
    if (on !== (a.getAttribute('aria-current') === 'true')) {
      if (on) a.setAttribute('aria-current', 'true'); else a.removeAttribute('aria-current');
    }
  });
}

/* ===================================================================
   Boot
   =================================================================== */
(async function boot() {
  if (!isDrive()) return;
  const ok = await startDrive();
  if (!ok) return;
  if (new URLSearchParams(location.search).has('debug')) {
    window.__trip = { drive, sample, goToPx, goToStop, holdStartPx, segs: () => drive.timeline.segs };
  }
  if (!goToHash(false)) {
    window.scrollTo(0, 0);
    drive.cur = 0;
  }
})();

// a hash typed into the address bar, the back button, or a plain #link
window.addEventListener('hashchange', () => { if (isDrive() && drive.timeline) goToHash(true); });

function goToHash(animate) {
  let hash;
  try { hash = decodeURIComponent(location.hash.slice(1)); } catch (e) { return false; }
  if (!hash) return false;
  const stopIdx = STOPS.findIndex((s) => s.id === hash);
  if (stopIdx >= 0) { goToStop(stopIdx, animate); return true; }
  const sec = SECTIONS.find((s) => s.id === hash || s.comic === hash);
  if (sec) { goToSection(sec, animate); return true; }
  return false;
}
