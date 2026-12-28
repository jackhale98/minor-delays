// ---------- drawing ----------
const $ = (id) => document.getElementById(id), cv = $('c'), g = cv.getContext('2d');
let shade, sg, upright = false, box = { x: 0, y: 0, w: 1, h: 1 };
function layout() {
  const app = $('app'), cs = getComputedStyle(app), l = parseFloat(cs.paddingLeft), t = parseFloat(cs.paddingTop), W = app.clientWidth - l - parseFloat(cs.paddingRight), H = app.clientHeight - t - parseFloat(cs.paddingBottom);
  if (W < 50 || H < 50) return;
  upright = matchMedia('(pointer: coarse)').matches && W < H && W < 620; $('turn').hidden = !upright; $('stage').style.visibility = upright ? 'hidden' : '';
  if (upright) { pause(); return; }
  let w = W, h = H; if (w / h < 1.55) h = w / 1.6; if (w / h > 2.35) w = h * 2.35;
  const s = $('stage'), x = l + (W - w) / 2, y = t + (H - h) / 2;
  s.style.width = w + 'px'; s.style.height = h + 'px'; s.style.fontSize = clamp(Math.min(h / 23, w / 44), 12, 21) + 'px'; s.classList.toggle('tight', h < 360);
  s.style.left = x + 'px'; s.style.top = y + 'px'; box = { x, y, w, h }; scrollTo(0, 0);
  VW = Math.round(VH * w / h); cv.width = VW; cv.height = VH; g.imageSmoothingEnabled = false; [shade, sg] = mk(VW, VH);
  if (A) A.cam = clamp(P.x - VW / 2, 0, Math.max(0, A.w - VW));
}
const toStage = (e) => [e.clientX - box.x, e.clientY - box.y];

const put = (s, x, y, left, white) => g.drawImage(white ? (left ? s.fl : s.fr) : left ? s.l : s.r, Math.round(x - s.w / 2), Math.round(y - s.h));
const shadow = (x, y, w) => { g.fillStyle = '#04161b66'; g.fillRect(x - w / 2 | 0, y - 1 | 0, w, 2); g.fillRect(x - w / 2 + 1 | 0, y - 2 | 0, w - 2, 4); };
function backdrop() {
  // What runs past the windows: tunnel lamps under the harbor, or the marsh and the town at night.
  const v = A.speed, x0 = A.t; A.run = (A.run || 0) + v * DT * (G.dir ? 1 : -1);
  if (A.open) { g.fillStyle = '#0a2b3a'; g.fillRect(0, 0, VW, 64); g.fillStyle = '#cfe0d8'; g.fillRect(VW * 0.7, 19, 6, 6); for (let i = -1; i < 26; i++) { const x = ((i * 19 - A.run * 0.25) % 494 + 494) % 494 - 20, h = 5 + hash('h' + i) % 9; g.fillStyle = '#071f2a'; g.fillRect(x, 33 - h, 15, h + 4); if (h > 8) { g.fillStyle = '#ffd98a'; g.fillRect(x + 4, 28, 1, 1); } } g.fillStyle = '#17505a'; g.fillRect(0, 36, VW, 28); for (let i = 0; i < 16; i++) { const x = ((i * 31 - A.run) % 496 + 496) % 496 - 20; g.fillStyle = '#2b8b92'; g.fillRect(x, 38 + i % 3 * 2, 9, 1); } }
  else { g.fillStyle = '#081d24'; g.fillRect(0, 0, VW, 64); for (let i = 0; i < 9; i++) { const x = ((i * 57 - A.run * 3) % 513 + 513) % 513 - 40; g.fillStyle = '#0f3641'; g.fillRect(x + 20, 0, 5, 64); g.fillStyle = v > 60 ? '#ffb837' : '#c98f1b'; g.fillRect(x, 24, 3 + v * 0.08, 2); } }
}
function draw() {
  if (!A) return;
  const sx = calm ? 0 : (Math.random() - 0.5) * A.shake, sy = calm ? 0 : (Math.random() - 0.5) * A.shake, rumble = A.kind === 'car' && A.speed > 40 && !calm ? Math.round(Math.sin(A.t * 23) * 0.5) : 0, cx = Math.round(A.cam + sx), cy = Math.round(sy + rumble);
  g.setTransform(1, 0, 0, 1, 0, 0); g.fillStyle = '#04161b'; g.fillRect(0, 0, VW, VH);
  if (A.kind === 'car') backdrop();
  g.setTransform(1, 0, 0, 1, -cx, -cy); g.drawImage(A.art, 0, 0);
  if (A.lit && A.artLit) { g.globalAlpha = Math.min(1, A.lit); g.drawImage(A.artLit, 0, 0); g.globalAlpha = 1; }
  A.under?.();
  for (const q of A.pud) { g.globalAlpha = Math.min(0.75, q.t); g.fillStyle = '#1f8f9a'; const r = q.r | 0, H = r > 20 ? 9 : 4; for (let k = -H; k <= H; k += 1) { const w = r * Math.sqrt(1 - k * k / (H + 1) ** 2); g.fillRect(q.x - w | 0, q.y + k | 0, w * 2 | 0, 1); } g.fillStyle = '#54d6d0'; g.fillRect(q.x - 4 | 0, q.y - 2 | 0, 5, 1); } g.globalAlpha = 1;
  for (const s of A.shs || []) { const on = s.t < 1.5; g.strokeStyle = on ? '#fff' : '#ffb837'; g.strokeRect((s.x - 16 | 0) + 0.5, (s.y - 9 | 0) + 0.5, 32, 18); if (on) { g.fillStyle = '#ffd23f66'; g.fillRect(s.x - 16 | 0, s.y - 9 | 0, 32, 18); } }
  for (const m of A.marks) { const r = 9 - m.tm * 6, on = (m.tm * 12 | 0) % 2; g.fillStyle = on ? PAL.P : PAL.p; for (let i = 0; i < 6; i++) { const a = i / 6 * TAU + m.tm * 3; g.fillRect(m.x + Math.cos(a) * r | 0, m.y + Math.sin(a) * r * 0.6 | 0, 2, 2); } g.fillRect(m.x - 1 | 0, m.y - 1 | 0, 3, 2); }
  if (P.trail.length > 1) for (const q of P.trail) { g.fillStyle = Math.random() < 0.3 ? '#fff' : P.full ? '#ffd23f' : '#59b8ff'; g.fillRect(q.x - 1 | 0, q.y - 1 | 0, 3, 2); }
  for (const h of A.hearts) if (h.t > 2 || (h.t * 8 | 0) % 2) { shadow(h.x, h.y, 6); put(SPR.cell, h.x, h.y - 1 + Math.sin(A.t * 5) * 1.5, 0); }
  if (A.bait) { shadow(A.bait.x, A.bait.y, 8); put(SPR.cell, A.bait.x, A.bait.y, 0, (A.bait.t * (6 + (3.4 - A.bait.t) * 4) | 0) % 2); }
  // charge, drawn round the feet
  if (!A.over) { const n = 16, on = Math.round(P.charge * n); for (let i = 0; i < n; i++) { const a = -Math.PI / 2 + i / n * TAU; g.fillStyle = i < on ? (P.full ? '#fff' : '#ffd23f') : '#04161b55'; g.fillRect(P.x + Math.cos(a) * 11 - 0.5 | 0, P.y + Math.sin(a) * 5.5 - 1 | 0, 2, 1); } if (P.braced > 0) { P.braced -= DT; g.strokeStyle = '#fff'; g.strokeRect((P.x - 12 | 0) + 0.5, (P.y - 17 | 0) + 0.5, 24, 21); } }
  const all = [...A.en.map((e) => [e.y, 0, e]), ...A.posts.map((o) => [o.y, 1, o]), [P.y, 2]].sort((a, b) => a[0] - b[0]);
  for (const [, k, e] of all) {
    if (k === 1) { if (o_pole(e)) continue; }
    else if (k === 2) {
      if (A.over && G.hp <= 0) { shadow(P.x, P.y, 14); g.save(); g.translate(P.x | 0, P.y - 3 | 0); g.rotate(Math.PI / 2); g.drawImage(SPR.man[0].r, -8, -6); g.restore(); continue; }
      if (P.inv > 0 && P.inv < 1 && (A.t * 16 | 0) % 2 && !A.over) continue;
      shadow(P.x, P.y, 12); const f = P.still > 0 || P.thrown > 0 ? SPR.man[0] : SPR.man[1 + (P.step | 0) % 2], k2 = P.kick > 0 ? -P.face : 0; put(f, P.x + k2, P.y - (P.still === 0 && (P.step | 0) % 2 ? 1 : 0), P.face < 0, P.fl > 0);
      if (P.still > 0.05 && G.weapon === 'coil') { g.fillStyle = Math.random() < 0.5 ? '#fff' : '#59b8ff'; g.fillRect(P.x + P.face * 6 | 0, P.y - 9 | 0, 2, 2); }
    } else {
      if (e.t === 'nest') { nest(e); continue; }
      const S = SPR[e.t], fr = S[(e.ph * (e.t === 'crawl' ? 7 : 3) | 0) % 2], hop = e.t === 'crawl' && !e.sleep ? Math.abs(Math.sin(e.ph * 9)) * 2 : 0;
      if (e.t === 'eel' && e.st === 1) { const n = e.tm < 0.3; g.fillStyle = n ? '#fff' : PAL.P; for (let i = 8; i < 120; i += n ? 5 : 8) g.fillRect(e.x + e.ax * i | 0, e.y - 3 + e.ay * i | 0, 2, 2); }
      shadow(e.x, e.y, S[0].w - 3); const jit = e.stun > 0 && !e.sleep ? Math.random() * 2 - 1 : e.st === 1 ? Math.random() - 0.5 : 0; put(e.sleep ? S[0] : fr, e.x + jit, e.y - hop, e.face < 0, e.fl > 0);
      if (e.sleep) { g.fillStyle = '#04161b77'; g.fillRect(e.x - 5 | 0, e.y - 7 | 0, 10, 7); g.fillStyle = '#cfe0d8'; const z = (A.t + e.ph) % 2; if (z < 1.3) g.fillRect(e.x + 4 + z * 2 | 0, e.y - 9 - z * 5 | 0, 2, 1); }
      if (e.hp < e.max && e.max > 6) { g.fillStyle = '#04161b'; g.fillRect(e.x - 8 | 0, e.y - S[0].h - 4 | 0, 16, 2); g.fillStyle = PAL.P; g.fillRect(e.x - 8 | 0, e.y - S[0].h - 4 | 0, 16 * e.hp / e.max, 2); }
    }
  }
  for (const s of A.shots) { g.strokeStyle = s.big ? '#fff' : '#ffe9ad'; g.lineWidth = s.big ? 2 : 1; g.beginPath(); g.moveTo(s.x, s.y); g.lineTo(s.x - s.vx * 0.026, s.y - s.vy * 0.026); g.stroke(); } g.lineWidth = 1;
  for (const o of A.orbs) { g.fillStyle = PAL.p; g.fillRect(o.x - 3 | 0, o.y - 2 | 0, 6, 4); g.fillRect(o.x - 2 | 0, o.y - 3 | 0, 4, 6); g.fillStyle = '#fff'; g.fillRect(o.x - 1 | 0, o.y - 1 | 0, 2, 2); }
  for (const f of A.fx) { if (f.ring) { g.strokeStyle = f.col || PAL.P; g.globalAlpha = Math.min(1, f.t * 5); g.beginPath(); g.ellipse(f.x, f.y - 3, f.r * (1 - f.t * 1.6), f.r * (1 - f.t * 1.6) * 0.65, 0, 0, TAU); g.stroke(); g.globalAlpha = 1; } else { g.fillStyle = f.col; g.fillRect(f.x | 0, f.y | 0, f.s, f.s); } }
  for (const z of A.zaps) { for (const [c, w] of [['#59b8ff', 3], ['#fff', 1]]) { g.strokeStyle = c; g.lineWidth = w; g.beginPath(); z.pts.forEach((p, i) => (i ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1]))); g.stroke(); } } g.lineWidth = 1;
  A.above?.();
  // the dark, with holes in it where there is light
  const dk = A.dark * (1 - A.lit); if (dk > 0.02) {
    sg.globalCompositeOperation = 'source-over'; sg.clearRect(0, 0, VW, VH); sg.fillStyle = `rgba(3,17,24,${dk})`; sg.fillRect(0, 0, VW, VH); sg.globalCompositeOperation = 'destination-out';
    const hole = (x, y, r) => sg.drawImage(HOLE, x - cx - r, y - cy - r, r * 2, r * 2); hole(P.x, P.y - 8, 74); hole(P.x + P.dx * 34, P.y - 6 + P.dy * 26, 56);
    for (const e of A.en) if (!e.sleep) hole(e.x, e.y - 6, e.t === 'nest' ? 44 : e.t === 'lamp' ? 28 : 13); for (const o of A.orbs) hole(o.x, o.y, 14); for (const s of A.shots) hole(s.x, s.y, 14); for (const z of A.zaps) hole(z.pts[z.pts.length >> 1][0], z.pts[z.pts.length >> 1][1], 40); if (A.bait) hole(A.bait.x, A.bait.y, 40); for (const m of A.marks) hole(m.x, m.y, 14); for (const h of A.hearts) hole(h.x, h.y, 16); A.lights?.(hole);
    g.setTransform(1, 0, 0, 1, 0, 0); g.drawImage(shade, 0, 0); g.setTransform(1, 0, 0, 1, -cx, -cy);
  }
  g.globalCompositeOperation = 'lighter'; g.globalAlpha = 0.28; const lamp = (k, x, y, r) => g.drawImage(GLOW[k], x - r, y - r, r * 2, r * 2);
  for (const e of A.en) if (!e.sleep) lamp(e.t === 'eel' ? 't' : 'p', e.x, e.y - 5, e.t === 'nest' ? 40 : 14); for (const o of A.orbs) lamp('p', o.x, o.y, 11); if (P.full) lamp('y', P.x, P.y - 6, 20); if (A.bait) lamp('y', A.bait.x, A.bait.y, 34); g.globalAlpha = 1; g.globalCompositeOperation = 'source-over';
  // health
  g.setTransform(1, 0, 0, 1, 0, 0); for (let i = 0; i < G.max; i++) { const x = 8 + i * 9; g.fillStyle = '#04161b'; g.fillRect(x - 1, 7, 8, 12); g.fillStyle = '#5f777c'; g.fillRect(x + 1, 7, 4, 2); g.fillStyle = i < G.hp ? (G.hp === 1 ? PAL.P : '#ffd23f') : '#17414c'; g.fillRect(x, 9, 6, 9); if (i < G.hp) { g.fillStyle = '#fff6d6'; g.fillRect(x + 1, 10, 1, 6); } }
  if (stick) { const k = VH / box.h; g.globalAlpha = 0.5; g.strokeStyle = '#dcebe2'; g.beginPath(); g.arc(stick.x0 * k, stick.y0 * k, 19, 0, TAU); g.stroke(); g.fillStyle = '#dcebe2'; g.beginPath(); g.arc(stick.x0 * k + inp.x * 15, stick.y0 * k + inp.y * 15, 7, 0, TAU); g.fill(); g.globalAlpha = 1; }
}
function o_pole(o) { shadow(o.x, o.y, o.r * 2 + 4); if (o.seat) { R(g, '#123c70', o.x - 13, o.y - 9, 26, 10); R(g, '#2f86ea', o.x - 13, o.y - 15, 26, 7); R(g, '#1d5fae', o.x - 13, o.y - 8, 26, 4); R(g, '#0c2830', o.x, o.y - 15, 1, 11); } else if (o.col) { g.fillStyle = A.lit > 0.5 ? '#b9cbc7' : '#2a5561'; g.fillRect(o.x - o.r | 0, o.y - 58 | 0, o.r * 2, 58); g.fillStyle = A.lit > 0.5 ? '#e8f2ea' : '#3a6b77'; g.fillRect(o.x - o.r | 0, o.y - 58 | 0, 2, 58); g.fillStyle = '#2f86ea'; g.fillRect(o.x - o.r | 0, o.y - 30 | 0, o.r * 2, 4); } else { g.fillStyle = '#8a7431'; g.fillRect(o.x - 1 | 0, o.y - 70 | 0, 3, 70); g.fillStyle = '#ffd23f'; g.fillRect(o.x - 1 | 0, o.y - 70 | 0, 1, 70); } }
function nest(e) {
  const b = 1 + Math.sin(e.ph * 3) * 0.06 + (e.fl > 0 ? 0.08 : 0), r = rnd(hash(e.x | 0)); shadow(e.x, e.y + 3, 34);
  for (let i = 0; i < 26; i++) { const a = r() * TAU, d = Math.sqrt(r()) * 15 * b, x = e.x + Math.cos(a) * d, y = e.y - 9 + Math.sin(a) * d * 0.75, s = 4 + r() * 5; g.fillStyle = e.fl > 0 ? '#fff' : [PAL.d, PAL.p, PAL.p, PAL.P][(r() * 4) | 0]; g.fillRect(x - s / 2 | 0, y - s / 2 | 0, s | 0, s | 0); }
  g.fillStyle = PAL.h; g.fillRect(e.x - 4 | 0, e.y - 14 | 0, 8, 8); g.fillStyle = '#fff'; g.fillRect(e.x - 2 | 0, e.y - 12 | 0, 4, 4);
  g.fillStyle = '#04161b'; g.fillRect(e.x - 16 | 0, e.y - 30 | 0, 32, 3); g.fillStyle = PAL.P; g.fillRect(e.x - 16 | 0, e.y - 30 | 0, 32 * e.hp / e.max, 3);
}

// ---------- sound ----------
let ac = null, mute = false;
const tone = (f, f2, t, type = 'square', v = 0.05, at = 0) => { const o = ac.createOscillator(), a = ac.createGain(), s = ac.currentTime + at; o.type = type; o.frequency.setValueAtTime(f, s); o.frequency.exponentialRampToValueAtTime(Math.max(20, f2), s + t); a.gain.setValueAtTime(v, s); a.gain.exponentialRampToValueAtTime(0.0001, s + t); o.connect(a).connect(ac.destination); o.start(s); o.stop(s + t); };
const lastS = {};
function sfx(k) {
  if (!ac || mute || ac.state !== 'running') return; const t = ac.currentTime; if (t - (lastS[k] || 0) < 0.035) return; lastS[k] = t;
  ({ rivet: () => tone(520 + Math.random() * 90, 120, 0.07, 'square', 0.045), tick: () => tone(330, 140, 0.05, 'square', 0.025), pop: () => tone(260, 50, 0.12, 'triangle', 0.09), hurt: () => tone(180, 40, 0.3, 'sawtooth', 0.1), down: () => { tone(300, 60, 0.7, 'triangle', 0.12); }, zap: () => { for (let i = 0; i < 5; i++) tone(900 + Math.random() * 900, 90, 0.07, 'sawtooth', 0.035, i * 0.022); }, ring: () => tone(700, 160, 0.2, 'square', 0.05), dash: () => tone(150, 420, 0.1, 'triangle', 0.06), full: () => tone(880, 1320, 0.07, 'triangle', 0.05), spit: () => tone(420, 210, 0.13, 'triangle', 0.05), screech: () => { tone(1500, 900, 0.5, 'sawtooth', 0.02); tone(1530, 870, 0.55, 'sawtooth', 0.02); }, door: () => { tone(660, 660, 0.18, 'triangle', 0.08); tone(523, 523, 0.3, 'triangle', 0.08, 0.2); }, win: () => [392, 494, 587, 784].forEach((f, i) => tone(f, f, 0.35, 'triangle', 0.08, i * 0.12)) })[k]?.();
}

// ---------- where things happen ----------
const save = (() => { try { return { clear: [HUB], weapon: 'rivet', alerts: 0, seen: 0, ...JSON.parse(localStorage.getItem('minor-delays.feel-test') || '{}') }; } catch (e) { return { clear: [HUB], weapon: 'rivet', alerts: 0, seen: 0 }; } })();
const keep = () => { try { localStorage.setItem('minor-delays.feel-test', JSON.stringify(save)); } catch (e) { /* played without a memory */ } };
const isClear = (i) => save.clear.includes(i) && !(G && G.event && G.event.i === i);
let screen = 'map', paused = true, sample = null;
const msg = (t) => { $('msg').textContent = t; }, hint = (t) => { $('hint').hidden = !t; $('hint').textContent = t || ''; };
function show(name, html) { if (A?.kind === 'platform') { if (name !== 'play') openMenu(); else if (menuAt) { const long = Date.now() - menuAt > 4e3; closeMenu(); if (long && held && G.shift !== 'owl') { msg('They held the train for you'); setTimeout(() => msg(''), 1800); } } } screen = name; paused = name !== 'play'; const s = $('scr'); s.hidden = name === 'play'; s.className = name; s.innerHTML = html || ''; $('hud').hidden = name === 'map'; stick = null; inp.x = inp.y = inp.dash = inp.pow = inp.tool = 0; if (name !== 'play') s.querySelector('button')?.focus({ preventScroll: true }); }
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const ends = (dir) => ST[dir ? LAST : 0][0];

const DOORS = [90, 230, 370];
/** The hub's platform. Real trains come and go; the growth creeps in while you wait. */
function platform() {
  letGo();
  arena('platform', 460, 66, 172, stationArt(460, 'Maverick', false, false), { posts: [{ x: 160, y: 112, r: 5, col: 1 }, { x: 300, y: 112, r: 5, col: 1 }], dark: 0.42, train: null, next: 5, held: 0, paid: 0 });
  P.y = 130; const art = trainArt(460, DOORS); let ride = departures().filter((d) => d.t > now() - 5e3), tick = 0; const owl = G.shift === 'owl';
  A.doorIn = (x) => A.train && A.train.open && DOORS.some((d) => Math.abs(x - d) < 13);
  A.under = () => { const T = A.train; if (T) { g.drawImage(art, T.x | 0, 4); if (T.open) for (const d of DOORS) { g.fillStyle = '#17414c'; g.fillRect(d - 13, 11, 26, 38); g.fillStyle = '#ffe9ad'; g.fillRect(d - 13, 11, 26, 3); g.fillStyle = (A.t * 3 | 0) % 2 ? '#ffd23f' : '#c98f1b'; g.fillRect(d - 5, 54, 10, 2); g.fillRect(d - 3, 52, 6, 2); g.fillRect(d - 1, 50, 2, 2); } } if (owl) { g.fillStyle = '#ffb837'; for (const x of [16, 444]) { const s = x < 99 ? -1 : 1; g.fillRect(x, 118, 2, 8); g.fillRect(x + s * 2, 120, 2, 4); } } };
  A.lights = (hole) => { if (A.train) for (const d of DOORS) hole(A.train.x + d, 40, 50); if (owl) { hole(14, 122, 40); hole(446, 122, 40); } };
  const board = () => {
    ride = departures().filter((d) => d.t > now() - (A.train?.d.id === d.id ? 6e4 : 4e3));
    $('board').innerHTML = owl ? `<div style="display:block"><b>Last train gone.</b> First train ${esc(clock(ride[0].t))}</div>` : ride.slice(0, A.train ? 1 : 3).map((d) => { const s = (d.t - now()) / 1000, here = A.train?.d.id === d.id; return `<div class="${here ? '' : 'off'}"><b>${ends(d.dir)}</b><span>${here ? 'Boarding' : s < 50 ? Math.max(1, Math.ceil(s)) + ' sec' : Math.round(s / 60) + ' min'}</span><span>${LOAD[d.load][0]}, ${VOICE[d.voice][0]}</span></div>`; }).join('');
    $('bSkip').hidden = owl || !!A.train || !ride[0] || ride[0].t - now() < 12e3;
  };
  $('bSkip').onclick = () => { const d = ride.find((x) => x.t > now()); if (d) { skip += Math.max(0, d.t - now() - 6e3); board(); } };
  $('board').hidden = false; $('top').hidden = true; board();
  hint(owl ? 'Walk off either end of the platform and into the tunnel.' : 'Move with your left thumb. Stop to attack. Walk through the doors to board.');
  A.tick = (dt) => {
    if ((tick -= dt) < 0) { tick = 0.5; board(); }
    if (owl) { if (P.x < 18 || P.x > A.w - 18) { G.dir = P.x > 99 ? 1 : 0; G.foot = true; G.train = null; hop(); } }
    else {
      A.held += dt; A.next -= dt;
      if (A.next < 0) { A.next = 7.5; pulse(1 + Math.min(4, A.held / 25 | 0), A.held > 80 ? ['crawl', 'eel', 'lamp'] : A.held > 45 ? ['crawl', 'crawl', 'eel'] : ['crawl']); }
      if (A.held > 60 * (A.paid + 1) && A.paid < 3) { A.paid++; return choose('You held the platform', 'The wait paid off. Take a power while the next train comes.', null, () => play()); }
      const T = A.train, d = ride[0];
      if (!T && d && d.t - now() < 3200) { A.train = { d, x: d.dir ? -470 : 470, t: 3, open: false, times: rideTimes(d) }; }
      if (T) {
        T.t -= dt; const side = T.d.dir ? -1 : 1;
        if (!T.gone && T.t > 0) T.x = side * 470 * Math.pow(T.t / 3, 2);
        else if (!T.open && !T.gone) { T.x = 0; T.open = true; T.t = 0; T.left = 20; sfx('door'); msg(`${ends(T.d.dir)} train`); setTimeout(() => msg(''), 1400); }
        else if (T.open) { T.left -= dt; if (T.left < 4) msg(T.left > 0 ? 'Doors closing' : ''); if (P.y < A.top + 1 && A.doorIn(P.x)) return boardTrain(T.d, T.times); if (T.left < 0) { T.open = false; T.gone = 0.01; msg(''); sfx('door'); } }
        else { T.gone += dt; T.x = -side * 470 * Math.pow(T.gone / 2.2, 2); if (T.gone > 2.2) A.train = null; }
      }
    }
  };
  play();
}
function boardTrain(d, times = rideTimes(d)) { letGo(); G.train = d; G.nos = feed.cars.find((c) => c.trip === d.id)?.nos || null; if (!G.nos?.length) G.nos = null; G.dir = d.dir; G.foot = false; G.first = LOAD[d.load][2]; msg(''); sfx('door'); G.times = null; times.then((t) => { if (!G || G.train !== d) return; G.times = t; if (G.hops === 0 && A?.kind === 'car') A.retime?.(); }); hop(); }
const nextStop = () => G.at + (G.dir ? 1 : -1);
/** One stretch of track, station to station: in the car, or on foot when nothing is running. */
function hop() {
  const to = nextStop(), S = SHIFT[G.shift], open = Math.min(G.at, to) >= 5;
  $('board').hidden = true; $('bSkip').hidden = true; $('top').hidden = false; $('topT').textContent = `${G.foot ? 'Walking to' : 'Next stop'} ${ST[to][0]}`; hint('');
  if (G.foot) return walk(to, open);
  const from = G.at, length = () => { const T = G.times, real = T && T[to] > T[from] ? (T[to] - T[from]) / 1000 : hopSecs(from, G.dir); return clamp(real / 3, 18, 60) * (G.event?.kind === 'held' ? 1.5 : 1); };
  let len = length(); const load = LOAD[G.train.load][1];
  const no = G.nos ? G.nos[G.hops % G.nos.length] : null, C = CARS[hash(no || G.train.id + '/' + G.hops) % CARS.length];
  arena('car', 448, 66, 159, carArt(448), { open, posts: C.posts.map((o) => ({ ...o })), dark: C.dark || (open ? 0.34 : 0.48), short: C.short, left: len, next: 1.2 }); if (G.event?.kind === 'dark') A.dark = 0.9;
  for (const [x, y, r] of C.wet || []) A.pud.push({ x, y, r, t: 1e9 });
  $('topT').textContent += no ? `. Car ${no}, ${C.n}` : `. Next car: ${C.n}`;
  const mix = ['crawl', 'crawl', 'crawl', ...(G.hops > 0 || len > 30 ? ['eel'] : []), ...(G.hops > 1 ? ['lamp', 'eel'] : []), ...(C.add && G.hops ? [C.add] : [])], jolts = [len * (0.35 + Math.random() * 0.25)]; if (!save.seen) hint('When the brakes hit, stand still. Anything moving gets thrown.');
  A.retime = () => { if (A.t < 4) { A.left += length() - len; len = length(); jolts[0] = len * (0.35 + Math.random() * 0.25); } };
  A.tick = (dt) => {
    A.left -= dt; $('topB').style.width = clamp(100 * (1 - A.left / len), 0, 100) + '%'; A.speed += ((A.left > 2 ? 170 : A.warn > 0 || A.lurch > 0 ? 60 : 0) - A.speed) * dt * 1.6;
    if (A.left > 3) { A.next -= dt; if (A.next < 0) { A.next = 6; pulse(Math.round((2.6 + G.hops * 0.6) * S.n * load), mix); } }
    if (jolts.length && len - A.left > jolts[0]) { jolts.shift(); A.warn = 1; msg(`Brakes! ${G.dir ? '\u203a\u203a\u203a' : '\u2039\u2039\u2039'}`); setTimeout(() => { msg(''); if (save.seen < 2) hint(''); }, 1500); save.seen++; keep(); }
    if (A.left < 1 && !A.end) { A.end = true; A.warn = 1; msg(`${ST[to][0]} ${G.dir ? '\u203a\u203a\u203a' : '\u2039\u2039\u2039'}`); }
    if (A.left < -0.6 && !A.over) { if (A.en.length + A.marks.length) msg(A.left < -2 ? 'Clear the car' : ''); else { A.over = true; msg(''); sfx('door'); setTimeout(() => arrive(to), 500); } }
  };
  play();
}
function walk(to, open) {
  const w = 900, d = G.dir, S = SHIFT.owl; arena('walk', w, 68, 172, tunnelArt(w, open, 100 + to), { dark: open ? 0.5 : 0.7 }); P.x = d ? 20 : w - 20; P.y = 120; A.cam = d ? 0 : w - VW;
  const n = Math.round((11 + G.hops * 2) * S.n); for (let i = 0; i < n; i++) { const c = 130 + (i / n) * (w - 260) + Math.random() * 40; spawn(Math.random() < 0.16 + G.hops * 0.03 ? 'eel' : Math.random() < 0.12 + G.hops * 0.03 ? 'lamp' : 'crawl', d ? c : w - c, 78 + Math.random() * 88, { sleep: true }); }
  hint('Go gently and it stays asleep. Dashing and attacking wake it.');
  A.tick = () => { const k = d ? P.x / w : 1 - P.x / w; $('topB').style.width = k * 100 + '%'; if (k > 0.3) hint(''); if (k > 0.975 && !A.over) { A.over = true; setTimeout(() => arrive(to), 300); } };
  play();
}
function arrive(to) {
  G.at = to; G.hops++; const running = isClear(to); if (running && G.hp < G.max) G.hp++;
  if (G.train?.live) { const d = G.train; rideTimes(d).then((t) => { if (t && G && G.train === d) G.times = { ...G.times, ...t }; }); }
  const say = running ? `The people at ${ST[to][0]} patch you up.` : 'Dark, and something is moving on the platform.';
  let n = G.hops === 1 && G.first ? G.first : 1; const v = G.hops === 1 && G.train ? G.train.voice : null; if (G.event && G.hops === 1) n++;
  const again = () => (--n >= 0 ? choose(ST[to][0], say, v, again) : fork(to, running)); again();
}
/** Three powers from the voices on the radio; take one. */
function choose(title, say, v, then) {
  const can = Object.keys(POWERS).filter((k) => has(k) < POWERS[k].max && (!POWERS[k].need || POWERS[k].need.every(has)) && !(POWERS[k].car && G.foot)), duo = can.filter((k) => POWERS[k].need), pool = can.filter((k) => !POWERS[k].need).sort(() => Math.random() - 0.5);
  const from = v === null ? pool : [...pool.filter((k) => POWERS[k].v === v), ...pool.filter((k) => POWERS[k].v !== v)], three = [...duo.slice(0, 1), ...from].slice(0, 3);
  if (!three.length) return then();
  show('pick', `<div class="panel"><h2>${esc(title)}</h2><p>${esc(say)}</p><div class="cards">${three.map((k) => { const p = POWERS[k]; return `<button class="card" data-k="${k}" style="--v:${VOICE[p.v][1]}"><small>${VOICE[p.v][0]}</small><h3>${p.n}${has(k) ? ' ' + 'I'.repeat(has(k) + 1) : ''}</h3>${p.d}</button>`; }).join('')}</div></div>`);
  $('scr').onclick = (e) => { const k = e.target.closest('[data-k]')?.dataset.k; if (!k) return; G.up[k] = has(k) + 1; if (k === 'deep') { G.max++; G.hp = Math.min(G.max, G.hp + 1); } sfx('full'); $('scr').onclick = null; then(); };
}
function fork(to, running) {
  const end = to === 0 || to === LAST, nx = to + (G.dir ? 1 : -1), T = !end && !G.foot && G.times, real = T && T[nx] > T[to] ? T : null, mins = end ? 0 : Math.max(1, Math.round((real ? (real[nx] - real[to]) / 1000 : hopSecs(to, G.dir)) / 60));
  show('fork', `<div class="panel"><h2>${esc(ST[to][0])}</h2><p>${running ? 'Lights on, kettle on. You could stop here.' : G.event?.i === to ? `This is where the alert is. ${esc(KIND[G.event.kind][0])}.` : 'Nobody has stood on this platform in years.'}${end ? ' The line ends here.' : ''}${real ? ` The real train gets to ${esc(ST[nx][0])} at ${clock(real[nx])}.` : ''}</p><div class="row">
  ${running ? '<button class="go alt" id="off">End the shift here</button>' : '<button class="go" id="off">Get off and clear it</button>'}
  ${end ? '' : `<button class="go ${running ? '' : 'alt'}" id="on">${G.foot ? 'Walk on' : 'Ride on'} to ${esc(ST[nx][0])}, ${mins} min</button>`}</div></div>`);
  $('off').onclick = () => (running ? home() : station(to)); if (!end) $('on').onclick = hop;
}
/** Getting off: burn out the nests that feed on the station's power, and the lights come back. */
function station(i) {
  const far = Math.abs(i - HUB), w = 560, open = i >= 5; G.event && G.event.i === i && (G.eventHere = true);
  arena('station', w, 66, 174, stationArt(w, ST[i][0], false, open), { artLit: stationArt(w, ST[i][0], true, open), posts: [150, 280, 410].map((x) => ({ x, y: 116, r: 6, col: 1 })), dark: 0.52 }); if (G.event?.kind === 'dark') A.dark = 0.9;
  P.x = 40; P.y = 120; const n = 2 + (far > 2 ? 1 : 0) + (far > 5 ? 1 : 0); for (let k = 0; k < n; k++) spawn('nest', 200 + (k + 0.5) * (330 / n), k % 2 ? 152 : 92, { hp: 42 + far * 5 + G.hops * 3, max: 42 + far * 5 + G.hops * 3, tm: 1.5 + k }); A.nests = n;
  $('top').hidden = false; $('topB').style.width = '0%'; $('topT').textContent = 'Nests'; $('board').hidden = $('bSkip').hidden = true; hint('');
  let lit = false; msg('Burn out the nests'); setTimeout(() => msg(''), 1700);
  A.tick = (dt) => {
    $('topB').style.width = 100 * (1 - A.nests / n) + '%';
    if (A.nests <= 0 && !lit) { lit = true; A.over = true; for (const e of [...A.en]) { e.hp = 0; burst(e.x, e.y, PAL.P, 8); } A.orbs = []; A.marks = []; P.inv = 99; A.lit = 0.01; sfx('win'); setTimeout(() => ended(true), 3000); }
    if (lit) A.lit = Math.min(1, A.lit + dt * 0.55);
  };
  play();
}
function ended(won) {
  const i = G.at, ev = G.event; hint(''); msg('');
  if (won) { if (!save.clear.includes(i)) save.clear.push(i); if (G.eventHere) save.alerts++; keep(); }
  const left = ST.length - save.clear.length;
  show('end', `<div class="panel"><h2>${won ? `${esc(ST[i][0])} is running again` : 'The last train brings you home'}</h2><p>${won ? esc(ST[i][1]) + (G.eventHere ? ' You worked a live alert.' : '') + (left ? ` ${left} still dark.` : ' Every station on the Blue Line is lit.') : `You got ${G.hops} ${G.hops === 1 ? 'stop' : 'stops'} out and burned back ${G.kills}. It is still dark out there.`}</p><div class="row"><button class="go" id="home">Back to Maverick</button></div></div>`);
  $('home').onclick = home;
}
function home() { letGo(); G = null; A = null; msg(''); hint(''); $('board').hidden = $('bSkip').hidden = true; map(); }
const play = () => { show('play'); };

// ---------- Maverick: the bulb map ----------
let when = 'now', timer = 0;
function map() {
  if (when === 'now') skip = 0; else skip = nextShift(when) - Date.now();
  show('map', `<div id="map"><header><h1>Minor Delays</h1><div id="src"></div></header>
  <div id="enamel"><div id="line"><div id="bulbs">${Array.from({ length: LAST * 4 + 1 }, (_, i) => (i % 4 ? `<i style="left:${i / (LAST * 4) * 100}%"></i>` : '')).join('')}${ST.map((s, i) => `<div class="st" data-i="${i}" style="left:${i / LAST * 100}%"><span>${s[0]}</span><b></b></div>`).join('')}</div></div><div id="key"><span id="lit"></span><span id="shift"></span></div></div>
  <div id="al"></div><footer><div class="wp">${Object.entries(WEAPON).map(([k, w]) => `<button data-w="${k}" aria-pressed="${save.weapon === k}">${w.n}<small>${w.d}</small></button>`).join('')}</div><button class="go" id="start">Go down to the platform</button></footer></div>`);
  $('scr').onclick = (e) => { const w = e.target.closest('[data-w]')?.dataset.w; if (w) { save.weapon = w; keep(); document.querySelectorAll('[data-w]').forEach((b) => b.setAttribute('aria-pressed', b.dataset.w === w)); } };
  $('start').onclick = () => { $('scr').onclick = null; sound(); const ev = eventNow(); newRun(save.weapon); G.event = ev || null; $('bPow').querySelector('span').textContent = WEAPON[save.weapon].power; platform(); };
  bulbs();
}
const eventNow = () => (skip ? sample : feed.alerts[0] || sample);
function bulbs() {
  if (screen !== 'map') return; const ev = eventNow(), k = shiftAt();
  document.querySelectorAll('.st').forEach((s) => { const i = +s.dataset.i; s.className = `st${save.clear.includes(i) && ev?.i !== i ? ' lit' : ''}${i === HUB ? ' hub' : ''}${ev?.i === i ? ' ev' : ''}`; });
  const on = document.querySelectorAll('#bulbs > i'); on.forEach((b) => (b.className = ''));
  const tr = trainsNow(); for (const t of tr) { let n = Math.round(t.at * 4); if (n % 4 === 0) n += t.dir ? (n < LAST * 4 ? 1 : -1) : n > 0 ? -1 : 1; const b = on[n - 1 - Math.floor(n / 4)]; if (b) b.className = t.dir ? 'on' : 'on w'; }
  $('lit').textContent = `${save.clear.length} of 12 lit. ${tr.length} ${tr.length === 1 ? 'train' : 'trains'} out${save.alerts ? `. Alerts worked: ${save.alerts}` : ''}`;
  $('shift').innerHTML = `${clock(now())}, ${SHIFT[k].name.toLowerCase()}.<i class="more"> ${SHIFT[k].text}</i>`;
  $('src').textContent = when !== 'now' ? 'Trying another hour, on the MBTA timetable' : feed.state === 'live' ? 'Live MBTA trains' : feed.state === 'trying' ? 'Looking for the live feed' : 'On the MBTA timetable: no live feed';
  const al = $('al'), html = '<p><span>' + (ev ? `<b>${ev.sample ? 'Sample alert' : 'Live alert'}: ${esc(ST[ev.i][0])}.</b> ${esc(KIND[ev.kind][0])}.<i class="more"> ${esc(KIND[ev.kind][1])}</i></span>${ev.sample ? '<button data-t="noalert">Remove</button>' : ''}` : `${feed.state === 'live' ? 'No service alerts on the Blue Line right now.' : 'Alerts come from the live feed.'}</span><button data-t="alert">Try a sample</button>`) + '</p>';
  const times = `<p>Test hours: ${[['now', 'now'], ['rush', 'rush'], ['late', 'late'], ['owl', 'no trains']].map(([a, b]) => (a === when ? `<b>${b}</b>` : `<button data-t="${a}">${b}</button>`)).join('')}</p>`;
  if (al.dataset.h !== html + times) { al.dataset.h = html + times; al.innerHTML = html + times; al.querySelectorAll('[data-t]').forEach((b) => (b.onclick = () => { const t = b.dataset.t; if (t === 'alert') sample = { i: pick([5, 6, 7, 3, 2]), kind: pick(['dark', 'held', 'live']), text: '', sample: true }; else if (t === 'noalert') sample = null; else { when = t; skip = t === 'now' ? 0 : nextShift(t) - Date.now(); } bulbs(); })); }
}

// ---------- hands ----------
let stick = null; const keys = {};
const sound = () => { try { ac ??= new (window.AudioContext || window.webkitAudioContext)(); ac.resume(); } catch (e) { /* silent */ } };
cv.addEventListener('pointerdown', (e) => { if (screen !== 'play') return; sound(); const [x, y] = toStage(e); if (x < box.w * 0.6 && !stick) { stick = { id: e.pointerId, x0: x, y0: y }; try { cv.setPointerCapture(e.pointerId); } catch (_) { /* fine */ } } });
cv.addEventListener('pointermove', (e) => { if (!stick || e.pointerId !== stick.id) return; const [x, y] = toStage(e), r = box.h * 0.105; let dx = x - stick.x0, dy = y - stick.y0; const d = Math.hypot(dx, dy); if (d > r * 1.6) { stick.x0 += dx * (1 - r * 1.6 / d); stick.y0 += dy * (1 - r * 1.6 / d); } const k = Math.max(r, d); inp.x = dx / k; inp.y = dy / k; });
for (const t of ['pointerup', 'pointercancel']) cv.addEventListener(t, (e) => { if (stick && e.pointerId === stick.id) { stick = null; inp.x = inp.y = 0; } });
for (const [id, k] of [['bDash', 'dash'], ['bPow', 'pow'], ['bTool', 'tool']]) $(id).addEventListener('pointerdown', (e) => { e.preventDefault(); sound(); if (screen === 'play') inp[k] = 1; });
const KEY = { ArrowLeft: 'l', KeyA: 'l', ArrowRight: 'r', KeyD: 'r', ArrowUp: 'u', KeyW: 'u', ArrowDown: 'd', KeyS: 'd' };
addEventListener('keydown', (e) => { if (screen !== 'play') { if (screen === 'pause' && e.code === 'Escape') $('res').click(); return; } if (KEY[e.code]) { keys[KEY[e.code]] = 1; e.preventDefault(); } if (!e.repeat) { if (e.code === 'Space' || e.code === 'KeyJ') { inp.dash = 1; e.preventDefault(); } if (e.code === 'KeyK' || e.code === 'KeyE') inp.pow = 1; if (e.code === 'KeyL' || e.code === 'KeyQ') inp.tool = 1; if (e.code === 'Escape' || e.code === 'KeyP') pause(); } walkKeys(); });
addEventListener('keyup', (e) => { if (KEY[e.code]) { keys[KEY[e.code]] = 0; walkKeys(); } });
function walkKeys() { if (stick) return; const x = (keys.r || 0) - (keys.l || 0), y = (keys.d || 0) - (keys.u || 0), d = Math.hypot(x, y) || 1; inp.x = x / d; inp.y = y / d; }
function pause() {
  if (screen !== 'play') return;
  show('pause', `<div class="panel"><h2>Paused</h2><p>${A?.kind === 'platform' && G.shift !== 'owl' ? 'They\u2019ll hold the next train for you, for two minutes.' : 'Take your time. Nothing moves until you do.'}</p><p>Move: left thumb, or arrow keys. Dash: Space. Power: K. Bait, which draws the growth and then blows: L.</p><div class="row"><button class="go" id="res">Carry on</button><button class="go alt" id="snd">Sound ${mute ? 'on' : 'off'}</button><button class="go alt" id="quit">Go home</button></div></div>`);
  $('res').onclick = play; $('quit').onclick = home; $('snd').onclick = () => { mute = !mute; $('snd').textContent = `Sound ${mute ? 'on' : 'off'}`; };
}
$('bPause').onclick = pause; addEventListener('contextmenu', (e) => e.preventDefault());
document.addEventListener('visibilitychange', () => { if (document.hidden) pause(); else pull(true); });

// ---------- the clock ----------
let lastT = 0, acc = 0;
function frame(t) {
  const d = Math.min(0.1, (t - lastT) / 1000); lastT = t;
  if (screen === 'play' && !paused && A) { acc += d; while (acc >= DT && screen === 'play' && A) { step(DT); acc -= DT; } if (A) for (const [id, v, m] of [['bDash', P.dashCd, 1], ['bPow', P.powCd, WEAPON[G.weapon].cd], ['bTool', P.toolCd, 13]]) { const b = $(id), h = clamp(v / m * 100, 0, 100) | 0; if (b.h !== h) { b.h = h; b.firstElementChild.style.height = h + '%'; b.classList.toggle('ready', !h); } } }
  if (A) draw(); else { g.setTransform(1, 0, 0, 1, 0, 0); g.drawImage(wall, 0, 0, VW, VH); }
  requestAnimationFrame(frame);
}
let wall;
function hall() { const [c, q] = mk(414, VH), r = rnd(3); R(q, '#12343d', 0, 0, 414, VH); for (let y = 0; y < VH; y += 9) for (let x = (y / 9) % 2 ? -9 : 0; x < 414; x += 18) R(q, ['#17414c', '#153c47', '#194650'][(r() * 3) | 0], x, y, 17, 8); R(q, '#0c2830', 0, 150, 414, 30); for (let i = 0; i < 16; i++) growth(q, r, r() < 0.5 ? r() * 60 : 350 + r() * 64, 52 + r() * (VH - 52), 34, 1); return c; }
// An iPhone can report the old size for a moment after it turns, and settles the space around the notch later still. So follow the
// box itself, padding included, and look again shortly after every turn.
const relay = () => { layout(); for (const ms of [120, 400, 900]) setTimeout(layout, ms); };
for (const e of ['resize', 'orientationchange', 'pageshow']) addEventListener(e, relay);
new ResizeObserver(layout).observe($('app'));
layout(); wall = hall(); map(); requestAnimationFrame(frame);
(async () => { await pull(true); if (feed.state === 'trying') await pull(true); pullAlerts(); bulbs(); })();
setInterval(() => { timer++; bulbs(); if (timer % 20 === 0 && (screen === 'map' || A?.kind === 'platform')) { pull(true); pullAlerts(); } }, 1000);
