// ---------- pixel art, drawn in code ----------
const VH = 180; let VW = 360;
const mk = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d'); g.imageSmoothingEnabled = false; return [c, g]; };
const PAL = { y: '#ffd23f', Y: '#c98f1b', s: '#e8b088', k: '#10181c', o: '#ff7a2f', w: '#fff6d6', n: '#2b4b6e', b: '#131a20', l: '#ffffff', g: '#9fb4b8', G: '#5f777c',
  p: '#c92f58', P: '#ff6379', h: '#ffc3b0', d: '#6b1838', t: '#1f8f9a', T: '#54d6d0', D: '#0e4b58', a: '#ffb837' };
function sprite(rows) {
  const w = Math.max(...rows.map((r) => r.length)), h = rows.length, make = (flip, white) => {
    const [c, g] = mk(w, h);
    rows.forEach((r, y) => [...r].forEach((ch, x) => { if (PAL[ch]) { g.fillStyle = white ? '#fff' : PAL[ch]; g.fillRect(flip ? w - 1 - x : x, y, 1, 1); } }));
    return c;
  };
  return { w, h, r: make(0), l: make(1), fr: make(0, 1), fl: make(1, 1) };
}
const body = ['....yyyy....', '...yyyyyyl..', '..kYYYYYYl..', '...kssksk...', '...ssssss...', '....sss.....', '..oowoowo...', '.ooowoowoos.', '.soowoowogGg', '..wwwwwwo.G.', '...ooooo....'];
const SPR = {
  man: [
    sprite([...body, '...nnnnn....', '...nn.nn....', '...nn.nn....', '...bb.bbb...']),
    sprite([...body, '...nnnnnn...', '..nnn..nn...', '..nn....nn..', '..bb....bb..']),
    sprite([...body, '...nnnnn....', '....nnnn....', '....nnnn....', '....bbbb....'])
  ],
  crawl: [
    sprite(['....PPP....', '..PPhhPPp..', '.PPhlhPPPp.', '.PPPPPPPpp.', 'ppPkPPkPpp.', '.p.pp.pp.pp', 'p..p..p...p']),
    sprite(['...........', '...PPPPP...', '..PhhPPPp..', '.PPhlhPPPp.', '.PPkPPkPpp.', 'pp.pp.pp.p.', '.p..pp..pp.'])
  ],
  eel: [
    sprite(['...........TTTT...', '..TT.....TTtTTTT..', '.TttTTTTTtttPkTTT.', 'Ttt.tttttttttTTTTT', 'D....DDtttttDDDttD', '.......DDDDD..DDD.']),
    sprite(['...........TTTT...', '.........TTtTTTT..', 'T..TTTTTTtttPkTTT.', 'TTTttttttttttTTTTT', '.tt..DDtttttDDDttD', '.......DDDDD..DDD.'])
  ],
  lamp: [
    sprite(['.......aaa....', '......awwwa...', '..pp...aaa....', '.p..p.........', '.p...PPPP.....', '.p.PPPhhPPP...', '..PPPhhPPPPp..', '..PPkkPPkkPp..', '.pPPkkPPkkPpp.', '.pPPPPPPPPPpp.', '.pPlPlPlPlPpp.', '..ppppppppp...', '..pp.pp.pp....', '.pp..pp..pp...']),
    sprite(['......aaa.....', '.....awwwa....', '..ppp.aaa.....', '.p...p........', '.p...PPPP.....', '.p.PPPhhPPP...', '..PPPhhPPPPp..', '..PPkkPPkkPp..', '.pPPkkPPkkPpp.', '.pPPPPPPPPPpp.', '.pPlPlPlPlPpp.', '..ppppppppp...', '...pp.pp.pp...', '..pp..pp..pp..'])
  ],
  cell: sprite(['.GGG.', 'yyyyy', 'yywyy', 'ywwwy', 'yywyy', 'yyyyy', 'kkkkk'])
};
// A small sign-writer's alphabet, five rows high.
const FONT = {};
'A.#.#.#####.##.#|B##.#.###.#.###.|C.###..#..#...##|D##.#.##.##.###.|E####..##.#..###|F####..##.#..#..|G.###..#.##.#.##|H#.##.#####.##.#|I###.#..#..#.###|K#.##.###.#.##.#|L#..#..#..#..###|N##.#.##.##.##.#|O.#.#.##.##.#.#.|P##.#.###.#..#..|R##.#.###.#.##.#|S.###...#...###.|T###.#..#..#..#.|U#.##.##.##.####|V#.##.##.##.#.#.|Y#.##.#.#..#..#.'.split('|').forEach((s) => { FONT[s[0]] = [3, s.slice(1)]; });
FONT.M = [5, '#...###.###.#.##...##...#']; FONT.W = [5, '#...##...##.#.###.###...#']; FONT[' '] = [2, '..........'];
function sign(g, text, cx, y, col) {
  const cs = [...text.toUpperCase()].map((c) => FONT[c] || FONT[' ']); let x = Math.round(cx - cs.reduce((a, c) => a + c[0] + 1, -1) / 2);
  g.fillStyle = col;
  for (const [w, bits] of cs) { for (let i = 0; i < bits.length; i++) if (bits[i] === '#') g.fillRect(x + (i % w), y + ((i / w) | 0), 1, 1); x += w + 1; }
}
const rnd = (seed) => () => ((seed = Math.imul(seed ^ (seed >>> 15), 2246822519) + 0x9e3779b9 | 0), ((seed ^ (seed >>> 13)) >>> 0) / 4294967296);
const R = (g, c, x, y, w, h) => { g.fillStyle = c; g.fillRect(x | 0, y | 0, w | 0, h | 0); };

/** The growth: branching coral that has spread over whatever it is drawn on. */
function growth(g, r, x, y, n, up) {
  let pts = [[x, y, r() * 6.3]];
  for (let k = 0; k < n; k++) {
    const p = pts[(r() * pts.length) | 0], a = p[2] + (r() - 0.5) * 1.6, q = [p[0] + Math.cos(a) * 3, p[1] + Math.sin(a) * (up ? 2 : 1.4), a];
    R(g, r() < 0.5 ? PAL.d : PAL.p, q[0], q[1], 3, 2); if (r() < 0.25) R(g, PAL.P, q[0], q[1] - 1, 2, 2); if (r() < 0.05) R(g, PAL.h, q[0], q[1] - 1, 1, 1);
    pts.push(q);
  }
}
/** Inside the car. The windows are left open so the tunnel can run past behind them. */
function carArt(w) {
  const [c, g] = mk(w, VH), r = rnd(7);
  R(g, '#17414c', 0, 0, w, 64); R(g, '#0f303a', 0, 0, w, 9); R(g, '#d6b24a', 0, 9, w, 1);
  for (let x = 14; x < w - 40; x += 62) {
    const door = ((x - 14) / 62) % 3 === 1;
    if (door) {
      R(g, '#0c2830', x - 4, 12, 52, 52); R(g, '#2a6674', x, 14, 21, 50); R(g, '#2a6674', x + 23, 14, 21, 50); R(g, '#d6b24a', x + 21, 14, 2, 50);
      g.clearRect(x + 4, 19, 13, 25); g.clearRect(x + 27, 19, 13, 25); R(g, '#ffb837', x + 19, 10, 6, 2);
    } else {
      R(g, '#0c2830', x - 2, 15, 48, 28); g.clearRect(x, 17, 44, 24); R(g, '#e8f2ea', x + 4, 11, 14, 3); R(g, '#2f86ea', x + 20, 11, 9, 3);
      R(g, '#1d5fae', x - 4, 46, 52, 12); R(g, '#2f86ea', x - 4, 46, 52, 3); R(g, '#123c70', x - 4, 58, 52, 6);
      for (let s = 0; s < 3; s++) R(g, '#123c70', x + 12 + s * 17, 47, 1, 10);
      if (r() < 0.6) growth(g, r, x + r() * 40, 50, 26, 1);
    }
  }
  R(g, '#20404a', 0, 64, w, 98); for (let i = 0; i < 700; i++) R(g, r() < 0.5 ? '#26505b' : '#1a363f', r() * w, 64 + r() * 96, 1 + r() * 2, 1);
  R(g, '#2b5b67', 0, 64, w, 1); R(g, '#d6b24a', 0, 160, w, 2); R(g, '#0c2830', 0, 162, w, 18); R(g, '#17414c', 0, 165, w, 3);
  for (let i = 0; i < 9; i++) growth(g, r, r() * w, 70 + r() * 88, 12, 0);
  R(g, '#0c2830', 0, 0, 8, VH); R(g, '#0c2830', w - 8, 0, 8, VH); R(g, '#2a6674', 8, 9, 2, 153); R(g, '#2a6674', w - 10, 9, 2, 153);
  return c;
}
/** A platform: the track along the top, the name on the wall. Lit is how it looks once it runs again. */
function stationArt(w, name, lit, open) {
  const [c, g] = mk(w, VH), r = rnd(hash(name));
  if (open) { R(g, lit ? '#2d5f86' : '#0a2b3a', 0, 0, w, 40); for (let i = 0; i < 60; i++) R(g, lit ? '#cfe6f2' : '#3d7180', r() * w, r() * 26, 1, 1); R(g, lit ? '#e8f2ea' : '#5b8a90', w * 0.7, 6, 7, 7);
    for (let x = 0; x < w; x += 9 + r() * 16) R(g, lit ? '#1f4668' : '#071f2a', x, 22 + r() * 8, 10 + r() * 14, 20); if (lit) for (let i = 0; i < 40; i++) R(g, '#ffd98a', r() * w, 28 + r() * 8, 1, 1);
    R(g, lit ? '#3f7a86' : '#0f3641', 0, 38, w, 5); }
  else { R(g, lit ? '#d9e8df' : '#17414c', 0, 0, w, 43); g.fillStyle = lit ? '#bcd2c8' : '#12343d'; for (let y = 0; y < 43; y += 6) for (let x = (y / 6) % 2 ? 0 : -6; x < w; x += 12) { g.fillRect(x, y, 12, 1); g.fillRect(x, y, 1, 6); } }
  R(g, lit ? '#2f86ea' : '#1b4a72', 0, 9, w, 11);
  for (let x = 80; x < w; x += 150) { const tw = name.length * 4 + 14; R(g, lit ? '#0d3f8f' : '#0f2f49', x - tw / 2, 8, tw, 13); sign(g, name, x, 12, lit ? '#ffffff' : '#7fa3b4'); }
  R(g, '#0a1c22', 0, 43, w, 15); for (let x = 0; x < w; x += 8) R(g, '#2a2a26', x, 47, 5, 8); R(g, lit ? '#b9c6c6' : '#4d6467', 0, 48, w, 1); R(g, lit ? '#b9c6c6' : '#4d6467', 0, 53, w, 1);
  R(g, lit ? '#8fa8a4' : '#0c2830', 0, 58, w, 2); R(g, lit ? '#ffd23f' : '#8a7431', 0, 60, w, 5); g.fillStyle = lit ? '#d9a91f' : '#6a5a28'; for (let x = 1; x < w; x += 3) g.fillRect(x, 62, 1, 1);
  R(g, lit ? '#7f9c9a' : '#1d3f49', 0, 65, w, 115); g.fillStyle = lit ? '#8dabA7' : '#234a55'; for (let y = 65; y < 180; y += 14) for (let x = ((y - 65) / 14) % 2 ? 0 : -12; x < w; x += 24) g.fillRect(x, y, 23, 13);
  if (lit) { for (let x = 60; x < w; x += 150) { R(g, '#5b3d28', x, 154, 40, 3); R(g, '#3f2a1c', x + 3, 157, 3, 5); R(g, '#3f2a1c', x + 34, 157, 3, 5); R(g, '#3f8f4f', x + 60, 150, 8, 6); R(g, '#5bb56a', x + 58, 146, 6, 6); R(g, '#8a4f32', x + 59, 156, 10, 6); } }
  else { for (let i = 0; i < 22; i++) growth(g, r, r() * w, r() < 0.4 ? 30 + r() * 12 : 80 + r() * 90, 16, 0); for (let i = 0; i < 5; i++) { g.fillStyle = '#17606a'; const x = r() * w, y = 90 + r() * 70; for (let k = -4; k <= 4; k++) g.fillRect(x - (20 - k * k), y + k, 2 * (20 - k * k), 1); g.fillStyle = '#2b8b92'; g.fillRect(x - 9, y - 2, 8, 1); } }
  return c;
}
/** The train from the platform side. */
function trainArt(w, doors) {
  const [c, g] = mk(w, 52);
  R(g, '#e8f2ea', 0, 2, w, 44); R(g, '#b9cbc7', 0, 0, w, 3); R(g, '#2f86ea', 0, 30, w, 9); R(g, '#ffd23f', 0, 39, w, 2); R(g, '#10181c', 0, 46, w, 6); R(g, '#7d9694', 0, 43, w, 3);
  for (let x = 12; x < w - 30; x += 40) { R(g, '#10333d', x, 9, 28, 17); R(g, '#ffe9ad', x + 1, 10, 26, 15); R(g, '#c9b27a', x + 1, 21, 26, 4); }
  for (const d of doors) { R(g, '#8ea6a4', d - 17, 5, 34, 41); R(g, '#10333d', d - 14, 7, 28, 39); }
  R(g, '#10181c', 0, 0, 3, 46); R(g, '#10181c', w - 3, 0, 3, 46);
  return c;
}
function glow(col, r) { const [c, g] = mk(r * 2, r * 2), q = g.createRadialGradient(r, r, 0, r, r, r); q.addColorStop(0, col); q.addColorStop(1, 'transparent'); g.fillStyle = q; g.fillRect(0, 0, r * 2, r * 2); return c; }
const HOLE = glow('#000', 64), GLOW = { p: glow('#ff6379', 32), y: glow('#ffd23f', 32), b: glow('#59b8ff', 32), t: glow('#38cfd0', 32) };
/** The tunnel on foot: rails underfoot, lamps dead, everything asleep. */
function tunnelArt(w, open, seed) {
  const [c, g] = mk(w, VH), r = rnd(seed);
  if (open) { R(g, '#0a2b3a', 0, 0, w, 60); for (let i = 0; i < 80; i++) R(g, '#3d7180', r() * w, r() * 34, 1, 1); R(g, '#cfe0d8', w * 0.6, 8, 8, 8); for (let x = 0; x < w; x += 9 + r() * 14) R(g, '#071f2a', x, 34 + r() * 8, 12 + r() * 12, 26); for (let x = 0; x < w; x += 3) R(g, '#1b4a44', x, 54 - r() * 6, 1, 10); }
  else { R(g, '#12343d', 0, 0, w, 60); for (let x = 0; x < w; x += 46) { R(g, '#0c2830', x, 0, 8, 60); R(g, '#1d4a55', x + 8, 0, 2, 60); R(g, '#2a3f3a', x + 22, 14, 6, 3); } R(g, '#0c2830', 0, 26, w, 2); R(g, '#5f777c', 0, 34, w, 1); R(g, '#5f777c', 0, 37, w, 1); }
  R(g, '#17303a', 0, 60, w, 120); for (let i = 0; i < 2200; i++) R(g, ['#1e3c47', '#122830', '#26505b'][(r() * 3) | 0], r() * w, 62 + r() * 116, 2, 1);
  for (let x = 0; x < w; x += 14) { R(g, '#3a2f26', x, 84, 7, 62); R(g, '#4c3e32', x, 84, 7, 2); }
  for (const y of [94, 134]) { R(g, '#0c1a20', 0, y + 2, w, 2); R(g, '#8ba0a2', 0, y, w, 2); }
  R(g, '#5a4a20', 0, 158, w, 4); R(g, '#8a7431', 0, 158, w, 1);
  for (let i = 0; i < w / 40; i++) growth(g, r, r() * w, r() < 0.5 ? 40 + r() * 20 : 150 + r() * 24, 22, 1);
  return c;
}
