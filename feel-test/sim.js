// ---------- the fight ----------
const DT = 1 / 60, TAU = Math.PI * 2, calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v), dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y), pick = (a) => a[(Math.random() * a.length) | 0];
const VOICE = [['Sparks', '#ffd23f'], ['Harbormaster', '#54d6d0'], ['Old Rust', '#ff9a5c']];
// Every car is one of these, settled by its number, so a real car is the same car whenever and whoever rides it.
const CARS = [
  { n: 'poles', posts: [118, 224, 330].map((x) => ({ x, y: 112, r: 3 })) },
  { n: 'flooded', posts: [160, 290].map((x) => ({ x, y: 112, r: 3 })), wet: [[96, 100, 30], [220, 136, 38], [350, 104, 32]], add: 'eel' },
  { n: 'benches', posts: [[92, 94], [92, 134], [180, 114], [268, 94], [268, 134], [356, 114]].map(([x, y]) => ({ x, y, r: 9, seat: 1 })), add: 'lamp' },
  { n: 'live floor', posts: [118, 330].map((x) => ({ x, y: 112, r: 3 })), short: 1 },
  { n: 'blackout', posts: [118, 224, 330].map((x) => ({ x, y: 112, r: 3 })), dark: 0.86 }
];
const POWERS = {
  arc: { v: 0, n: 'Arc weld', d: 'Your hits jump to one more growth nearby.', max: 3 },
  quick: { v: 0, n: 'Quick charge', d: 'Moving charges your weapon 40% faster.', max: 2 },
  wire: { v: 0, n: 'Live wire', d: 'Dashing shocks everything you pass.', max: 2 },
  under: { v: 1, n: 'Undertow', d: 'Each release shoves the growth away from you.', max: 2 },
  deep: { v: 1, n: 'Deep lungs', d: 'One more health cell, and one healed.', max: 3 },
  rip: { v: 1, n: 'Riptide', d: 'Your Power button is ready a third sooner.', max: 2 },
  corr: { v: 2, n: 'Corrode', d: 'Hits keep eating away for 3 seconds.', max: 3 },
  brake: { v: 2, n: 'Hard braking', d: 'Growth thrown by the brakes takes triple damage.', max: 1, car: true },
  bolts: { v: 2, n: 'Loose bolts', d: 'Releases hit 35% harder.', max: 3 },
  surge: { v: 1, n: 'Storm surge', d: 'Sparks and the Harbormaster together: the shove also shocks what it touches.', max: 1, need: ['arc', 'under'] },
  galv: { v: 0, n: 'Galvanic rot', d: 'Sparks and Old Rust together: corroded growth bursts when it dies.', max: 1, need: ['arc', 'corr'] }
};
const WEAPON = {
  rivet: { n: 'Rivet gun', d: 'Moving loads rivets. Stop to fire them.', power: 'Ring', cd: 8 },
  coil: { n: 'Third-rail coil', d: 'Moving lays a live trail. Stop to set it off.', power: 'Chain', cd: 9 }
};
const has = (k) => G.up[k] || 0;

let G = null; // the run: weapon, powers, health, where we are
let A = null; // the arena in play
let P = null;
const inp = { x: 0, y: 0, dash: 0, pow: 0, tool: 0 };

function newRun(weapon) {
  G = { weapon, up: {}, hp: 5, max: 5, dir: 1, at: HUB, hops: 0, train: null, event: null, kills: 0, dmg: 1, shift: shiftAt(), foot: false };
}
function arena(kind, w, top, bot, art, o = {}) {
  A = { kind, w, top, bot, art, t: 0, en: [], shots: [], orbs: [], fx: [], zaps: [], pud: [], marks: [], hearts: [], bait: null, posts: [], shake: 0, stop: 0, speed: 0, lurch: 0, warn: 0, dark: 0.62, lit: 0, over: false, cam: 0, nests: 0, ...o };
  P = { x: w / 2, y: (top + bot) / 2, vx: 0, vy: 0, face: 1, inv: 1, dash: 0, dashCd: 0, powCd: 0, toolCd: 0, still: 9, moved: 0, charge: 0, trail: [], burst: 0, burstT: 0, fireT: 0.4, step: 0, thrown: 0, dx: 1, dy: 0, full: false };
  if (G.event && G.event.kind === 'dark') A.dark = 0.9;
}

const scale = () => 1 + G.hops * 0.13;
function spawn(t, x, y, o = {}) {
  const S = SHIFT[G.shift], hp = { crawl: 3, eel: 9, lamp: 7, nest: 30 }[t] * scale() * (t === 'nest' ? 1 : S.hp);
  const e = { t, x, y, vx: 0, vy: 0, hp, max: hp, r: { crawl: 5, eel: 7, lamp: 7, nest: 13 }[t], tm: 0.6 + Math.random(), st: 0, fl: 0, rust: 0, rustT: 0, stun: 0, ph: Math.random() * 9, face: 1, sleep: false, ...o };
  A.en.push(e); if (t === 'nest') A.nests++;
  return e;
}
/** Something is about to come up here: a second's warning on the floor first. */
function mark(t) {
  let x, y, k = 0;
  do { x = 20 + Math.random() * (A.w - 40); y = A.top + 8 + Math.random() * (A.bot - A.top - 14); } while (++k < 30 && (Math.hypot(x - P.x, y - P.y) < 62 || Math.abs(x - P.x) > VW * 0.62));
  A.marks.push({ t, x, y, tm: 0.8 });
}
function pulse(n, mix) { for (let i = 0; i < n; i++) if (A.en.length + A.marks.length < 9 + G.hops * 1.5) mark(pick(mix)); }

function burst(x, y, col, n, sp = 70) { for (let i = 0; i < n; i++) { const a = Math.random() * TAU, s = sp * (0.3 + Math.random()); A.fx.push({ x, y: y - 4, vx: Math.cos(a) * s, vy: Math.sin(a) * s * 0.7, t: 0.25 + Math.random() * 0.35, col, s: Math.random() < 0.3 ? 2 : 1 }); } }
function zap(x1, y1, x2, y2) { const pts = [[x1, y1]], n = Math.max(2, Math.hypot(x2 - x1, y2 - y1) / 9 | 0); for (let i = 1; i < n; i++) pts.push([x1 + (x2 - x1) * i / n + (Math.random() - 0.5) * 7, y1 + (y2 - y1) * i / n + (Math.random() - 0.5) * 7]); pts.push([x2, y2]); A.zaps.push({ pts, t: 0.14 }); }
const wake = (e) => { if (e.sleep) { e.sleep = false; e.tm = 0.5; e.stun = 0.35; for (const o of A.en) if (o.sleep && dist(o, e) < 46) { o.sleep = false; o.stun = 0.6; } } };

function hit(e, d, o = {}) {
  if (e.hp <= 0) return;
  wake(e);
  e.hp -= d * G.dmg; e.fl = 0.08;
  if (o.kx !== undefined && e.t !== 'nest') { e.vx += o.kx; e.vy += o.ky; }
  if (has('corr') && !o.dot) { e.rust = has('corr') * 0.9; e.rustT = 3; }
  if (has('arc') && !o.arc) {
    let from = e; const seen = [e];
    for (let i = 0; i < has('arc'); i++) { const n = near(from, 52, seen); if (!n) break; zap(from.x, from.y - 5, n.x, n.y - 5); hit(n, Math.max(0.7, d * 0.5), { arc: true }); seen.push(n); from = n; }
  }
  if (e.hp <= 0) die(e);
}
function die(e) {
  G.kills++; P.powCd = Math.max(0, P.powCd - 0.35); sfx('pop');
  burst(e.x, e.y, PAL.P, e.t === 'nest' ? 60 : 10); burst(e.x, e.y, PAL.h, 5);
  if (has('galv') && e.rustT > 0) { A.fx.push({ ring: 1, x: e.x, y: e.y, t: 0.25, r: 34 }); for (const o of A.en) if (o !== e && o.hp > 0 && dist(o, e) < 34) hit(o, 3, { arc: true }); }
  if (e.t === 'nest') { A.nests--; A.shake = 7; A.stop = 0.12; for (let i = 0; i < 2; i++) A.hearts.push({ x: e.x + i * 12 - 6, y: e.y + 6, t: 14 }); }
  else if (Math.random() < (e.t === 'crawl' ? 0.035 : 0.09)) A.hearts.push({ x: e.x, y: e.y, t: 9 });
}
function near(p, r, skipped = []) { let b = null, bd = r; for (const e of A.en) { if (e.hp <= 0 || skipped.includes(e)) continue; const d = dist(p, e) - e.r + (e.sleep ? 60 : 0); if (d < bd) { bd = d; b = e; } } return b; }
function hurt(fromX, fromY) {
  if (P.inv > 0 || P.dash > 0 || A.over) return;
  G.hp--; P.inv = 1.1; P.fl = 0.1; A.shake = 6; A.stop = 0.07; sfx('hurt'); navigator.vibrate?.(40); burst(P.x, P.y, '#fff6d6', 14);
  const d = Math.hypot(P.x - fromX, P.y - fromY) || 1; P.vx += (P.x - fromX) / d * 130; P.vy += (P.y - fromY) / d * 90;
  if (G.hp <= 0) { A.over = true; sfx('down'); setTimeout(() => ended(false), 900); }
}

/** Stopping: everything stored by moving goes off at once. */
function release() {
  const c = P.charge, k = 1 + 0.35 * has('bolts');
  if (G.weapon === 'rivet') { P.burst = Math.round(c * 8) + (c > 0.3 ? has('bolts') : 0); P.burstT = 0.02; P.k = k; }
  else {
    const T = P.trail; if (T.length > 2) {
      const seen = new Set(), dmg = (3 + 7 * c) * k;
      for (let i = 1; i < T.length; i++) zap(T[i - 1].x, T[i - 1].y, T[i].x, T[i].y);
      for (const q of T) for (const e of [...A.en]) if (!seen.has(e) && Math.hypot(e.x - q.x, e.y - q.y) < 13 + e.r) { seen.add(e); hit(e, dmg); }
      for (const q of T) if (Math.random() < 0.5) burst(q.x, q.y, '#d8f0ff', 1, 40);
      sfx('zap'); if (seen.size) A.shake = Math.max(A.shake, 2 + seen.size); P.fireT = 0.4;
    }
    P.trail = [];
  }
  if (has('under') && c > 0.35) {
    const r = 46 + 14 * has('under'); A.fx.push({ ring: 1, x: P.x, y: P.y, t: 0.3, r, col: PAL.T });
    for (const e of [...A.en]) { const d = dist(e, P); if (d < r + e.r) { const q = 190 / (d || 1); if (e.t !== 'nest') { e.vx += (e.x - P.x) * q; e.vy += (e.y - P.y) * q; } if (has('surge')) { zap(P.x, P.y - 6, e.x, e.y - 5); hit(e, 2.5, { arc: true }); } } }
  }
  P.charge = 0; P.full = false;
}
function shoot(a, d, o = {}) { A.shots.push({ x: P.x + Math.cos(a) * 7, y: P.y - 6 + Math.sin(a) * 5, vx: Math.cos(a) * 270, vy: Math.sin(a) * 270, t: 0.85, d, ...o }); }
function aimAt(e) { return Math.atan2(e.y - 4 - (P.y - 6), e.x - P.x); }

function hands(dt) {
  const w = G.weapon;
  if (P.still < 0.05 || P.thrown > 0) return;
  if (w === 'rivet') {
    if (P.burst > 0) { P.burstT -= dt; if (P.burstT <= 0) { const e = near(P, 200); P.burstT = 0.055; P.burst--; const a = e ? aimAt(e) : P.face > 0 ? 0 : Math.PI; shoot(a + (Math.random() - 0.5) * 0.16, 1.5 * P.k, { big: 1 }); P.kick = 0.05; sfx('rivet'); if (e) P.face = e.x > P.x ? 1 : -1; } return; }
    P.fireT -= dt; const e = near(P, 190);
    if (P.fireT <= 0 && e) { P.fireT = 0.46 - 0.24 * Math.min(1, P.still / 2.5); shoot(aimAt(e), 1); P.kick = 0.05; P.face = e.x > P.x ? 1 : -1; sfx('tick'); }
  } else {
    P.fireT -= dt; const e = near(P, 72);
    if (P.fireT <= 0 && e) { P.fireT = 0.42; zap(P.x + P.face * 6, P.y - 8, e.x, e.y - 5); hit(e, 2.2); P.face = e.x > P.x ? 1 : -1; sfx('tick'); }
  }
}
function powerUp() {
  if (P.powCd > 0) return; P.powCd = WEAPON[G.weapon].cd * (1 - 0.33 * has('rip')); A.shake = 4;
  if (G.weapon === 'rivet') { for (let i = 0; i < 18; i++) shoot(i / 18 * TAU, 2.6, { big: 1, pierce: 2 }); sfx('ring'); }
  else { let from = P; const seen = []; for (let i = 0; i < 7; i++) { const e = near(from, i ? 75 : 120, seen); if (!e) break; zap(from.x, from.y - 6, e.x, e.y - 5); hit(e, 5); e.stun = 0.9; seen.push(e); from = e; } sfx('zap'); if (!seen.length) P.powCd = 0.6; }
}
function throwBait() { if (P.toolCd > 0) return; P.toolCd = 13; A.bait = { x: clamp(P.x + P.dx * 46, 16, A.w - 16), y: clamp(P.y + P.dy * 34, A.top + 6, A.bot - 4), t: 3.4 }; sfx('ring'); }

function player(dt) {
  const S = SHIFT[G.shift], mag = Math.min(1, Math.hypot(inp.x, inp.y)), want = mag > 0.22;
  for (const k of ['inv', 'dashCd', 'powCd', 'toolCd', 'thrown', 'kick', 'fl']) if (P[k] > 0) P[k] -= dt;
  if (inp.pow) { inp.pow = 0; powerUp(); } if (inp.tool) { inp.tool = 0; throwBait(); }
  if (want) { P.dx = inp.x / Math.hypot(inp.x, inp.y); P.dy = inp.y / Math.hypot(inp.x, inp.y); }
  if (inp.dash) { inp.dash = 0; if (P.dashCd <= 0 && P.thrown <= 0) { P.dash = 0.17; P.dashCd = 1; P.charge = Math.min(1, P.charge + 0.3); P.hitBy = new Set(); sfx('dash'); } }
  const go = (vx, vy) => {
    P.x += vx * dt; P.y += vy * dt;
    for (const o of A.posts) { const d = Math.hypot(P.x - o.x, P.y - o.y); if (d < o.r + 4 && d > 0) { P.x = o.x + (P.x - o.x) / d * (o.r + 4); P.y = o.y + (P.y - o.y) / d * (o.r + 4); } }
    P.x = clamp(P.x, 14, A.w - 14); P.y = clamp(P.y, A.top + (A.doorIn && A.doorIn(P.x) ? -10 : 4), A.bot - 1);
  };
  let moving = false;
  if (P.dash > 0) {
    P.dash -= dt; moving = true; go(P.dx * 255, P.dy * 215); if (Math.random() < 0.7) A.fx.push({ x: P.x, y: P.y - 6, vx: 0, vy: 0, t: 0.18, col: '#fff6d6', s: 2 });
    if (has('wire')) for (const e of [...A.en]) if (!P.hitBy.has(e) && dist(e, P) < 18 + e.r) { P.hitBy.add(e); zap(P.x, P.y - 5, e.x, e.y - 5); hit(e, 2.5 * has('wire')); }
  } else if (P.thrown <= 0 && want && !A.over) {
    let sp = 82; for (const q of A.pud) if (Math.hypot(P.x - q.x, (P.y - q.y) * 1.7) < q.r) sp = 58;
    moving = true; go(P.dx * sp * mag, P.dy * sp * 0.86 * mag); P.step += dt * 9 * mag; if (Math.abs(P.dx) > 0.2) P.face = P.dx > 0 ? 1 : -1;
  }
  P.vx *= Math.exp(-7 * dt); P.vy *= Math.exp(-7 * dt); if (Math.abs(P.vx) + Math.abs(P.vy) > 3) go(P.vx, P.vy);
  if (moving) {
    P.still = 0; P.moved += dt; P.burst = 0; P.charge = Math.min(1, P.charge + dt / 1.15 * S.charge * (1 + 0.4 * has('quick')));
    if (P.charge >= 1 && !P.full) { P.full = true; sfx('full'); }
    if (G.weapon === 'coil') { const l = P.trail[P.trail.length - 1]; if (!l || Math.hypot(l.x - P.x, l.y - P.y) > 7) P.trail.push({ x: P.x, y: P.y }); while (P.trail.length > 18 + 5 * has('bolts')) P.trail.shift(); }
  } else {
    if (P.still === 0 && P.moved > 0.1) release();
    P.still += dt; P.moved = 0;
  }
  if (!A.over) hands(dt);
  for (const h of A.hearts) if (Math.hypot(h.x - P.x, h.y - P.y) < 13) { h.t = 0; if (G.hp < G.max) G.hp++; sfx('full'); burst(h.x, h.y, '#ffd23f', 8); }
}

function enemy(e, dt) {
  const S = SHIFT[G.shift]; e.fl -= dt; e.ph += dt;
  if (e.rustT > 0) { e.rustT -= dt; e.hp -= e.rust * G.dmg * dt; if (Math.random() < 0.1) burst(e.x, e.y, '#ff9a5c', 1, 20); if (e.hp <= 0) return die(e); }
  if (e.sleep) { const d = dist(e, P); if (d < (P.still > 0.3 ? 20 : P.dash > 0 ? 70 : Math.hypot(inp.x, inp.y) < 0.6 ? 26 : 42)) wake(e); return; }
  e.x += e.vx * dt; e.y += e.vy * dt; const f = Math.exp(-(e.st === 2 ? 0.6 : 6) * dt); e.vx *= f; e.vy *= f;
  if (e.stun > 0) { e.stun -= dt; }
  else if (e.t !== 'nest') {
    const T = A.bait && dist(e, A.bait) < 170 ? A.bait : P, dx = T.x - e.x, dy = T.y - e.y, d = Math.hypot(dx, dy) || 1; if (e.st !== 2) e.face = dx > 0 ? 1 : -1;
    let mx = 0, my = 0;
    if (e.t === 'crawl') { const s = (34 + G.hops * 1.5) * S.spd, w = Math.sin(e.ph * 3) * 0.45; mx = (dx / d - dy / d * w) * s; my = (dy / d + dx / d * w) * s; }
    else if (e.t === 'eel') {
      e.tm -= dt;
      if (e.st === 0) { mx = dx / d * 27; my = dy / d * 27; if (e.tm < 0 && d < 150) { e.st = 1; e.tm = 0.7; e.ax = dx / d; e.ay = dy / d; } }
      else if (e.st === 1) { if (e.tm > 0.3) { e.ax = dx / d; e.ay = dy / d; } if (e.tm < 0) { e.st = 2; e.tm = 0.5; e.vx = e.ax * 260; e.vy = e.ay * 260; e.wet = 0; sfx('dash'); } }
      else { e.wet -= dt; if (e.wet < 0 && e.tm > 0) { e.wet = 0.09; A.pud.push({ x: e.x, y: e.y, r: 11, t: 5 }); if (A.pud.length > 26) A.pud.splice(A.pud.findIndex((q) => q.t < 99), 1); } if (e.tm < -0.25) { e.st = 0; e.tm = 1.1 + Math.random(); } }
    } else {
      e.tm -= dt; const s = d < 85 ? -24 : d > 135 ? 26 : 0; mx = dx / d * s - dy / d * 13 * Math.sin(e.ph * 0.7); my = dy / d * s + dx / d * 13 * Math.sin(e.ph * 0.7);
      if (e.st === 0 && e.tm < 0) { e.st = 1; e.tm = 0.55; }
      else if (e.st === 1) { mx = my = 0; if (e.tm < 0) { e.st = 0; e.tm = 2.3; const a = Math.atan2(dy, dx); for (const o of P.still > 0.9 ? [-0.3, 0, 0.3] : [0]) A.orbs.push({ x: e.x, y: e.y - 10, vx: Math.cos(a + o) * 74, vy: Math.sin(a + o) * 74, t: 4 }); sfx('spit'); } }
    }
    e.x += mx * dt; e.y += my * dt;
    for (const o of A.en) if (o !== e && !o.sleep) { const q = Math.hypot(e.x - o.x, e.y - o.y), m = (e.r + o.r) * 0.85; if (q < m && q > 0) { e.x += (e.x - o.x) / q * 22 * dt; e.y += (e.y - o.y) / q * 22 * dt; } }
  } else {
    e.tm -= dt; e.ring = (e.ring ?? 3 + Math.random() * 2) - dt;
    if (e.tm < 0) { e.tm = 3.6 / S.n; if (A.en.length < 10 + G.hops) { const t = Math.random() < 0.18 + G.hops * 0.03 ? 'eel' : Math.random() < 0.14 ? 'lamp' : 'crawl', a = Math.random() * TAU; spawn(t, e.x + Math.cos(a) * 18, e.y + Math.sin(a) * 12, { stun: 0.4 }); burst(e.x, e.y, PAL.P, 6); } }
    if (e.ring < 0 && dist(e, P) < 170) { e.ring = 5; const o = Math.random(); for (let i = 0; i < 9; i++) { const a = (i + o) / 9 * TAU; A.orbs.push({ x: e.x, y: e.y - 8, vx: Math.cos(a) * 52, vy: Math.sin(a) * 52, t: 4 }); } sfx('spit'); }
  }
  for (const o of A.posts) { const d = Math.hypot(e.x - o.x, e.y - o.y); if (d < o.r + e.r * 0.6 && d > 0) { e.x = o.x + (e.x - o.x) / d * (o.r + e.r * 0.6); e.y = o.y + (e.y - o.y) / d * (o.r + e.r * 0.6); } }
  const ox = e.x; e.x = clamp(e.x, 14, A.w - 14); e.y = clamp(e.y, A.top + 3, A.bot);
  if (ox !== e.x && Math.abs(e.vx) > 90) { if (A.lurch > 0 || e.slam) { hit(e, has('brake') ? 6 : 2); e.stun = 0.7; e.slam = false; burst(e.x, e.y, '#fff', 5); } e.vx *= -0.2; }
  if (e.hp > 0 && e.stun <= 0 && dist(e, P) < e.r + 4) hurt(e.x, e.y);
}

function step(dt) {
  if (A.stop > 0) { A.stop -= dt; return; }
  A.t += dt; if (A.shake > 0) A.shake = Math.max(0, A.shake - 22 * dt);
  player(dt);
  for (const e of [...A.en]) if (e.hp > 0) enemy(e, dt);
  A.en = A.en.filter((e) => e.hp > 0);
  for (const s of A.shots) {
    s.x += s.vx * dt; s.y += s.vy * dt; s.t -= dt;
    if (s.x < 8 || s.x > A.w - 8 || s.y < A.top - 16 || s.y > A.bot + 4) { s.t = 0; burst(s.x, s.y + 4, '#ffe9ad', 2, 30); }
    for (const e of A.en) if (s.t > 0 && e.hp > 0 && !(s.seen && s.seen.includes(e)) && Math.hypot(s.x - e.x, s.y + 5 - e.y) < e.r + 3) { hit(e, s.d, { kx: s.vx * 0.13, ky: s.vy * 0.1 }); burst(s.x, s.y + 4, PAL.h, 2, 40); if (s.pierce) { s.pierce--; (s.seen ??= []).push(e); } else s.t = 0; }
  }
  A.shots = A.shots.filter((s) => s.t > 0);
  for (const o of A.orbs) { o.x += o.vx * dt; o.y += o.vy * dt; o.t -= dt; if (o.x < 10 || o.x > A.w - 10 || o.y < A.top - 12 || o.y > A.bot || A.posts.some((q) => q.seat && Math.hypot(o.x - q.x, o.y + 4 - q.y) < q.r)) o.t = 0; if (o.t > 0 && Math.hypot(o.x - P.x, o.y - (P.y - 6)) < 7) { if (P.dash <= 0) { hurt(o.x, o.y); o.t = 0; } } }
  A.orbs = A.orbs.filter((o) => o.t > 0);
  for (const f of A.fx) { f.t -= dt; if (!f.ring) { f.x += f.vx * dt; f.y += f.vy * dt; f.vx *= 0.93; f.vy *= 0.93; } } A.fx = A.fx.filter((f) => f.t > 0);
  for (const z of A.zaps) z.t -= dt; A.zaps = A.zaps.filter((z) => z.t > 0);
  for (const q of A.pud) q.t -= dt; A.pud = A.pud.filter((q) => q.t > 0);
  for (const h of A.hearts) h.t -= dt; A.hearts = A.hearts.filter((h) => h.t > 0);
  for (const m of A.marks) { m.tm -= dt; if (m.tm <= 0) { spawn(m.t, m.x, m.y, { stun: 0.25 }); burst(m.x, m.y, PAL.P, 6); } } A.marks = A.marks.filter((m) => m.tm > 0);
  if (A.bait) { A.bait.t -= dt; if (A.bait.t <= 0) { const b = A.bait; A.bait = null; A.shake = 6; sfx('zap'); A.fx.push({ ring: 1, x: b.x, y: b.y, t: 0.35, r: 44, col: '#ffd23f' }); burst(b.x, b.y, '#ffd23f', 26, 110); for (const e of [...A.en]) if (dist(e, b) < 44 + e.r) hit(e, 6); } }
  if ((A.short || G.event?.kind === 'live') && !A.over) shorts(dt);
  if (A.warn > 0) { A.warn -= dt; if (A.warn <= 0) brake(); }
  if (A.lurch > 0) A.lurch -= dt;
  if (!A.over || A.lit) A.tick?.(dt);
  const cx = clamp(P.x - VW / 2, 0, Math.max(0, A.w - VW)); A.cam = A.w <= VW ? (A.w - VW) / 2 : A.cam + (cx - A.cam) * Math.min(1, dt * 7);
}
/** The driverless train brakes. Stand still and you are braced; be on the move and you go with it, like everything else. */
function brake() {
  const d = G.dir ? 1 : -1; A.lurch = 0.6; A.shake = 5; sfx('screech');
  for (const e of A.en) { e.vx += d * 330; e.stun = Math.max(e.stun, 0.6); e.slam = true; if (has('brake')) hit(e, 2, { arc: true }); }
  if (P.still < 0.12 && P.dash <= 0) { P.vx += d * 300; P.thrown = 0.5; P.charge = 0; P.trail = []; } else { P.charge = 1; P.braced = 0.7; }
}
function shorts(dt) {
  A.sh = (A.sh ?? 2) - dt; A.shs ??= [];
  if (A.sh < 0) { A.sh = 2.4; A.shs.push({ x: clamp(P.x + (Math.random() - 0.5) * 120, 24, A.w - 24), y: A.top + 10 + Math.random() * (A.bot - A.top - 18), t: 2.6 }); }
  for (const s of A.shs) { s.t -= dt; if (s.t < 1.5) { if (Math.random() < 0.2) zap(s.x - 16, s.y, s.x + 16, s.y); if (Math.hypot(P.x - s.x, (P.y - s.y) * 1.5) < 18) hurt(s.x, s.y); for (const e of A.en) if (!s.hit && Math.hypot(e.x - s.x, e.y - s.y) < 18) hit(e, 0.1, { arc: true, dot: true }); } } A.shs = A.shs.filter((s) => s.t > 0);
}
