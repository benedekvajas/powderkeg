// The mountain: one continuous descent described in course coordinates.
//   s = distance down the course (metres measured down the hill), p = metres right of the centre line.
// World space: x is right, y is up, -z is downhill.
import { clamp, lerp, smooth, noise, rng, deg } from './util.js';

// ---- Feature shorthands. All s values are relative to their section. -------------------------
export const K = (s, p, size = 'm', w) => ({ t: 'kicker', s, p, ...{ s: { len: 11, h: 2.4, w: 7 }, m: { len: 15, h: 4.2, w: 9 }, l: { len: 20, h: 6.6, w: 12 }, xl: { len: 26, h: 9, w: 16 } }[size], ...(w ? { w } : {}) });
export const R = (s, len, p0, p1 = p0, h = 1, o = {}) => ({ t: 'rail', s, len, p0, p1, h, ...o });
export const PIT = (s, len, depth = 34) => ({ t: 'pit', s, len, depth });
export const DROP = (s, h, len = 9) => ({ t: 'drop', s, h, len });
export const SHELF = (s, len, p0, p1, h) => ({ t: 'shelf', s, len, p0, p1, h });
export const ISLE = (s, p, r = 7, kind) => ({ t: 'isle', s, p, r, kind });
// Rollers: a row of waves across the whole piste. Gully: the piste becomes a winding, banked channel.
/** One big thing standing on the track, r metres around. What it looks like is up to the track. */
export const BIG = (s, p, r = 2.4) => ({ t: 'isle', s, p, r, kind: 'big' });
export const ROLL = (s, len, h = 1.7, wave = 36) => ({ t: 'roll', s, len, h, wave });
export const GULLY = (s, len, amp = 6, wave = 150, h = 6) => ({ t: 'gully', s, len, amp, wave, h });

/** A parked car, and a row of traffic barriers. */
export const CAR = (s, p) => ({ t: 'car', s, p }), BAR = (s, p) => ({ t: 'barrier', s, p });
/** Item race features: a boost pad, and a row of item boxes at the given sideways positions. */
export const PAD = (s, p = 0, w = 4.4) => ({ t: 'pad', s, p, w });
export const BOX = (s, ...ps) => ({ t: 'box', s, ps });
export const S = (name, len, slope, head, W, o = {}, feats = []) => ({ name, len, slope, head, W, L: 1, R: 1, ...o, feats });
// Sections added when the runs were made longer. Positions written before that go through X() below.
const N_ = (...a) => ({ ...S(...a), added: true });

export const MAIN = { id: 'mountain', cross: 30, turn: 24, bends: 1, sections: [
  // ---- The Crown: bare ridges, seracs and blue ice above the clouds ----
  S('Drop In', 160, 20, 0, 16, { L: -1, R: -1 }, [K(105, 0, 's', 9)]),
  S('Razorback', 340, 17, 25, 15, { L: -1, R: -1 }, [R(50, 60, -6, -6), K(135, 4, 'm'), R(195, 70, 5, 2, 1.2), K(290, -3, 'm')]),
  S('First Light Bowl', 300, 21, -20, 27, {}, [K(60, -13, 'm'), K(60, 13, 'm'), K(150, 0, 'l'), R(215, 60, -14, -10), R(215, 60, 14, 10)]),
  N_('The Swells', 360, 18, 12, 21, {}, [ROLL(35, 175, 1.7, 35), K(232, -7, 'm'), R(228, 80, 8, 4, 1.1), K(318, 6, 'm')]),
  S('Blue Ice', 360, 15, -40, 14, { R: -1, ice: 1 }, [R(40, 110, -5, 4, 1.1), K(190, -4, 'm'), R(245, 80, 6, 0, 1.4)]),
  S('Crevasse Field', 340, 20, 5, 22, { ice: .4 }, [K(75, 0, 'm', 44), PIT(92, 24), R(74, 62, -14, -14, 4.4, { fly: 1 }), K(215, 0, 'l', 44), PIT(237, 32), R(214, 74, 13, 13, 6.8, { fly: 1 })]),
  S('Serac Split', 400, 18, 30, 30, { ridge: 13 }, [R(70, 80, -17, -17), K(175, -17, 'm'), R(235, 70, -19, -15, 1.2), K(80, 17, 'm'), K(175, 18, 'm'), K(275, 17, 'l')]),
  S('Glacier Pipe', 300, 17, 0, 16, { pipe: 1 }, []),
  S('The Cornice', 300, 22, -25, 20, {}, [DROP(70, 11), K(150, -8, 'm'), R(150, 60, 8, 8), DROP(245, 13)]),
  N_('Frozen Throat', 320, 16, 15, 13, { tunnel: 1, cave: 1, ice: .7 }, [R(45, 95, -5, 5, 1.1), K(165, -4, 's', 6), R(195, 90, 5, -4, 1.2)]),
  N_('The Couloir', 320, 26, -15, 11, { chute: 1 }, [K(120, 0, 'm'), R(210, 60, -4, -4)]),
  N_('The Staircase', 400, 17, 20, 24, {}, [DROP(55, 6), K(105, -10, 'm'), DROP(140, 7), R(150, 55, 9, 9, 1.1), DROP(225, 8), K(270, 9, 'm'), DROP(310, 9), K(355, -8, 's')]),
  S('Cloudbreak', 300, 19, 10, 20, { L: -1 }, [R(35, 90, 7, -3, 1.2), K(65, -9, 'm'), K(195, 0, 'xl')]),
  N_('Windlip', 420, 18, -30, 26, {}, [SHELF(40, 130, -25, -13, 6), R(75, 80, -19, -19, .9), K(95, 6, 'm'), SHELF(205, 130, 13, 25, 6.5), R(240, 85, 19, 19, .9), K(230, -8, 'l'), K(350, 0, 'm')]),
  // ---- Ember Timber: forest at sunset, log slides and the old mill ----
  S('Treeline', 300, 17, 25, 20, {}, [K(60, -5, 'm'), R(125, 70, 6, 6, 1, { log: 1 }), ISLE(150, -7, 5), K(235, 0, 'm')]),
  S("Logger's Line", 380, 16, -10, 18, {}, [R(40, 80, -8, -4, 1, { log: 1 }), K(60, 8, 'm'), R(155, 90, 6, 6, 1.3, { log: 1 }), K(180, -7, 'm'), R(285, 60, 0, 0, 1, { log: 1 })]),
  N_('Snake Gully', 420, 17, 15, 17, { gully: 1 }, [GULLY(25, 370, 7.5, 125, 6.5)]),
  N_('Old Growth', 360, 16, -20, 26, { giants: 1 }, [ISLE(55, -9, 3, 'giant'), ISLE(105, 8, 3, 'giant'), ISLE(160, -4, 3, 'giant'), ISLE(215, 13, 3, 'giant'), ISLE(262, -12, 3, 'giant'), R(75, 75, -17, -14, 1, { log: 1 }), R(170, 75, 6, 3, 1.1, { log: 1 }), K(305, 0, 'm')]),
  S('The Sawmill', 340, 15, -35, 18, { mill: 1 }, [SHELF(50, 130, -17, -6, 5.5), R(75, 90, -11, -11, .9), K(110, 7, 'm'), K(245, 0, 'l')]),
  S('Switchback East', 240, 16, 45, 15, {}, [R(60, 80, 6, 3), K(165, -5, 'm')]),
  S('Switchback West', 240, 16, -45, 15, {}, [R(60, 80, -6, -3), K(165, 5, 'm')]),
  N_('Lake Drop', 160, 23, -20, 22, {}, [K(75, 0, 'l')]),
  N_('Frozen Lake', 300, 7, 0, 32, { ice: 1, lake: 1 }, [R(50, 90, -11, -11, 1.1, { log: 1 }), K(75, 9, 's'), R(160, 90, 12, 8, 1.1, { log: 1 }), K(200, -8, 'm')]),
  S('The Hollow', 340, 19, 0, 28, { ridge: 10 }, [ISLE(110, -20, 4), ISLE(190, -11, 4), K(70, -14, 'm'), K(245, -15, 'l'), R(60, 90, 14, 18, 1, { log: 1 }), R(190, 90, 18, 13, 1.2, { log: 1 })]),
  S('River Gap', 280, 18, 10, 20, { river: 1 }, [K(105, 0, 'l', 40), PIT(127, 30, 26), R(104, 72, -12, -12, 6.8, { fly: 1, log: 1 }), R(210, 50, 7, 7)]),
  S('Fire Road', 380, 17, 30, 17, {}, [K(45, 5, 'm'), R(100, 110, -7, 0, 1.2, { log: 1 }), K(150, 8, 's'), ISLE(245, 0, 4), K(290, -6, 'm'), K(290, 6, 'm')]),
  S('Timber Bowl', 400, 20, -10, 29, {}, [K(55, -14, 'm'), K(55, 14, 'm'), R(60, 60, 0, 0, 1.2), K(165, 0, 'xl'), R(275, 80, -12, -12, 1), R(275, 80, 12, 12, 1), K(290, 0, 'l')]),
  N_('The Trestle', 300, 15, 25, 11, { L: -1, R: -1, trestle: 1 }, [R(35, 105, -3.2, -3.2, .8), R(35, 105, 3.2, 3.2, .8), K(165, 0, 'm'), R(205, 75, -3.2, -3.2, .8), R(205, 75, 3.2, 3.2, .8)]),
  N_('Fire Lookout', 420, 20, -25, 25, { ridge: 11, lookout: 1 }, [K(75, -4, 's'), R(80, 80, -14, -16, 1.2, { log: 1 }), K(185, -14, 'l'), R(195, 85, 15, 12, 1.2, { log: 1 }), DROP(330, 9), K(372, 0, 'm')]),
  // ---- Neonfall: the night festival town at the base ----
  S('Outskirts', 280, 17, -25, 18, {}, [R(35, 90, 5, -3, 1.1, { neon: 1 }), K(70, -9, 'm'), K(200, 0, 'l')]),
  S('Rooftops', 360, 18, 10, 19, {}, [SHELF(35, 120, 5, 18, 6), R(65, 80, 11, 11, .9, { neon: 1 }), K(80, -8, 'm'), SHELF(195, 125, -18, -5, 6), R(220, 85, -11, -11, .9, { neon: 1 }), K(240, 9, 'm')]),
  N_('Night Market', 360, 15, -25, 16, { town: 1, market: 1 }, [R(35, 85, 7, 4, 1.2, { neon: 1 }), K(65, -6, 'm'), SHELF(150, 110, -13, -4, 4.5), R(180, 75, -8.5, -8.5, .9, { neon: 1 }), K(190, 7, 'm'), K(305, 0, 'm')]),
  S('Arcade Alley', 360, 14, 40, 13, { town: 1 }, [R(30, 120, -6, -6, 1.2, { neon: 1 }), K(110, 5, 'm'), R(180, 120, 6, 4, 1.2, { neon: 1 }), K(230, -5, 'm')]),
  S('Light Tunnel', 220, 15, -15, 12, { tunnel: 1 }, [R(40, 120, 0, 0, 1.2, { neon: 1 })]),
  S('Lantern Park', 420, 17, -20, 25, {}, [K(50, -10, 'm'), K(50, 10, 'm'), R(125, 60, -13, -9, 1, { neon: 1 }), R(125, 60, 13, 9, 1, { neon: 1 }), K(150, 0, 'l'), R(250, 90, 0, 0, 1.2, { neon: 1 }), K(265, -14, 'm'), K(265, 14, 'm'), K(365, 0, 'l')]),
  S('The Overpass', 320, 16, 25, 18, { town: 1 }, [K(85, 0, 'l', 36), PIT(107, 28, 22), R(84, 72, 10, 10, 6.8, { fly: 1, neon: 1 }), K(210, -6, 'm'), R(215, 70, 6, 6, 1.1, { neon: 1 })]),
  N_('Rail Yard', 420, 15, -15, 24, { yard: 1 }, [R(105, 65, -13, -13, 1, { neon: 1 }), R(30, 75, -4, -4, 1.1, { neon: 1 }), R(30, 75, 5, 5, 1, { neon: 1 }), SHELF(135, 110, 12, 21, 4.5), R(165, 75, 16.5, 16.5, .9, { neon: 1 }), K(150, -9, 'm'), R(255, 85, -13, -8, 1.1, { neon: 1 }), R(280, 80, 0, 4, 1.2, { neon: 1 }), K(375, 0, 'm')]),
  N_('The Big Hill', 440, 25, 10, 22, { hill: 1 }, [K(120, 0, 'xl', 20), R(330, 60, -10, -10, 1.1, { neon: 1 }), R(330, 60, 10, 10, 1.1, { neon: 1 })]),
  S('Megawatt Pipe', 720, 16, 0, 16, { pipe: 1 }, [R(90, 90, 0, 0, 1, { neon: 1 }), K(250, 0, 's', 6), R(360, 100, 0, 0, 1, { neon: 1 }), K(530, 0, 's', 6), R(600, 80, 0, 0, 1, { neon: 1 })]),
  N_('The Funfair', 380, 15, -20, 22, { fair: 1 }, [ROLL(30, 150, 1.6, 34), K(205, -9, 'm'), K(205, 9, 'm'), R(255, 85, 0, 0, 1.2, { neon: 1 })]),
  N_('The Metro', 300, 15, 20, 13, { tunnel: 1 }, [R(35, 105, -5, -5, 1, { neon: 1 }), R(90, 105, 5, 5, 1, { neon: 1 }), K(215, 0, 's', 7)]),
  S('The Stadium', 360, 18, 0, 27, { stadium: 1 }, [R(35, 60, -12, -12, 1.1, { neon: 1 }), R(35, 60, 12, 12, 1.1, { neon: 1 }), K(65, 0, 'm'), K(170, 0, 'xl')]),
  S('Run Out', 340, 5, 0, 30, { stadium: 1 }, []),
] };

// ---- Side routes: narrow lines away from the piste. Faster, thanks to speed strips and tighter bends, and far less forgiving.
// at: [s, p, lift] points along the line, lift = metres above the piste. w: half the width. strips: speed strips. ob: [s, p from the middle of the line].
MAIN.routes = [
  { id: 'ledge', name: 'The Ledge', kind: 'Over the void', w: 3.4, at: [[850, 8, 0], [900, 18, .5], [950, 24, 1.5], [1060, 24, 3], [1105, 17, 4.5]], strips: [915, 965, 1015, 1065], ob: [], drop: 1 },
  { id: 'shelf', name: 'Top Shelf', kind: 'High line', w: 3.8, at: [[2205, -12, 0], [2250, -24, 5], [2310, -31, 10], [2410, -31, 11], [2462, -19, 9]], strips: [2262, 2325, 2385, 2440], ob: [[2350, 2.4], [2372, -2.4]], drop: 1 },
  { id: 'sawcut', name: 'Saw Cut', kind: 'Shortcut', w: 3.6, at: [[3668, 12, 0], [3714, 25, 1], [3765, 32, 1], [3890, 31, 1], [3945, 20, 1], [3985, 9, 0]], strips: [3722, 3780, 3838, 3896], ob: [[3758, -2.5], [3812, 2.4], [3872, -2.4]] },
  { id: 'zipper', name: 'The Zipper', kind: 'Shortcut', w: 3.5, at: [[3892, -11, 0], [3938, -23, 1], [3985, -31, 1], [4160, -31, 1], [4212, -20, 1], [4252, -9, 0]], strips: [3950, 4012, 4074, 4136], ob: [[3985, 2.4], [4046, -2.4], [4108, 2.4], [4186, -2.3]] },
  { id: 'fox', name: 'Fox Run', kind: 'High line', w: 3.6, at: [[5008, -10, 0], [5050, -22, 4], [5110, -30, 9], [5225, -30, 10], [5280, -17, 8]], strips: [5062, 5128, 5188, 5248], ob: [[5156, 2.4], [5216, -2.4]], drop: 1 },
  { id: 'alley', name: 'Back Alley', kind: 'Shortcut', w: 3.6, at: [[5790, 11, 0], [5835, 24, 1], [5880, 31, 1], [5965, 31, 1], [6015, 21, 1], [6050, 11, 0]], strips: [5846, 5905, 5965], ob: [[5878, -2.4], [5936, 2.4]] },
  { id: 'skyway', name: 'The Skyway', kind: 'High line', w: 3.6, at: [[6520, -7, 0], [6565, -19, 4], [6620, -29, 9], [6880, -30, 10], [6945, -17, 8]], strips: [6580, 6655, 6730, 6805, 6880], ob: [[6690, 2.4], [6760, -2.4], [6830, 2.4]], drop: 1 },
  { id: 'icefall', name: 'The Icefall', kind: 'High line', w: 3.7, in: 'Windlip', at: [[150, -13, 0], [195, -25, 4], [250, -32, 9], [345, -32, 10], [398, -20, 8]], strips: [208, 268, 325, 380], ob: [[292, 2.4], [330, -2.4]], drop: 1 },
  { id: 'lookout', name: 'Lookout Line', kind: 'High line', w: 3.6, in: 'Fire Lookout', at: [[70, 13, 0], [115, 24, 4], [170, 31, 9], [265, 31, 10], [318, 18, 9]], strips: [128, 190, 250, 300], ob: [[210, -2.4], [270, 2.4]], drop: 1 },
  { id: 'signal', name: 'Signal Bridge', kind: 'High line', w: 3.6, in: 'Rail Yard', at: [[60, -11, 0], [105, -22, 4], [160, -31, 9], [285, -31, 10], [340, -18, 8]], strips: [118, 180, 240, 298], ob: [[208, 2.4], [262, -2.4]], drop: 1 },
  { id: 'loft', name: 'Lantern Loft', kind: 'High line', w: 3.7, at: [[7040, 20, 0], [7088, 29, 4], [7140, 35, 8], [7225, 35, 9], [7285, 23, 7]], strips: [7102, 7160, 7218], ob: [[7186, -2.4], [7240, 2.4]], drop: 1 },
];
/** Positions within a course: every section knows where it starts, and routes written relative to a section are placed. */
function lay(c) {
  if (c.bends) c.sections = addBends(c);
  let a = 0, o = 0; for (const s of c.sections) { s.from = a; a += s.len; s.to = a; if (!s.added && !s.bend) { s.old = o; o += s.len; } } c.length = a;
  const start = name => c.sections.find(s => s.name === name && !s.bend).from;
  if (!c.plain || c.gaps) fillGaps(c, start);
  for (const r of c.routes) { const f = r.in ? (a => s => a + s)(start(r.in)) : s => moved(c, s); r.at.forEach(q => { q[0] = f(q[0]); }); r.ob.forEach(q => { q[0] = f(q[0]); }); r.strips = r.strips.map(f); }
  c.laid = true; return start;
}
const NEVER = s => s.pipe || s.tunnel || s.bridge || s.pier;
/** Corners. The sections are mostly straight, because jumps need room to land. Between them the piste swings from side to side,
    tight enough that nobody gets round flat out. A straight run comes first when the section before ends with a jump. */
function addBends(c) {
  const A = c.sections, all = []; let turn = 1;
  A.forEach((a, i) => {
    all.push(a); const b = A[i + 1]; if (!i || !b || b.goal || NEVER(a) && NEVER(b)) return;
    if (c.routes.some(r => crosses(c, r, i))) return; // side routes stay in one piece
    let clear = 0; // how far past the end of this section somebody may still be in the air
    for (const f of a.feats) { if (f.t === 'kicker') clear = Math.max(clear, f.s + f.len + 34 + f.h * 9 - a.len); if (f.t === 'rail' || f.t === 'pit' || f.t === 'shelf') clear = Math.max(clear, f.s + f.len + 25 - a.len); }
    // A traverse is flatter than the fall line, so it falls away a little more
    const base = { ...(NEVER(a) ? b : a), feats: [], bend: true, ridge: 0, skull: 0, flush: 0, cone: 0, outfall: 0, W: clamp(Math.min(a.W, b.W) + 2, 14, 19), slope: clamp((a.slope + b.slope) / 2 + 2, 15, 22), ice: Math.min(a.ice || 0, b.ice || 0) };
    if (clear > 8) all.push({ ...base, feats: [], len: Math.ceil(clear), head: a.head });
    // One swing, a chicane or a snake, never the same twice in a row
    const n = [2, 1, 3, 2, 1][i % 5]; if (Math.abs(a.head) > 12) turn = -Math.sign(a.head); // always the longer way round
    for (let k = 0; k < n; k++, turn = -turn) all.push({ ...base, feats: [], len: n === 3 ? 62 : 74, head: turn * (n === 3 ? 44 : 50) });
  });
  return all;
}
/** Does this side route run past the end of section i, as the course was drawn? */
function crosses(c, r, i) {
  const S0 = c.sections, end = S0.slice(0, i + 1).reduce((x, s) => x + s.len, 0);
  let k = 0, o = 0; const starts = S0.map(s => { const x = [k, o]; k += s.len; if (!s.added) o += s.len; return x; });
  const at = s => { if (c !== MAIN && !r.in) return s; if (r.in) return starts[S0.findIndex(q => q.name === r.in)][0] + s; let j = 0; S0.forEach((q, n) => { if (!q.added && starts[n][1] <= s) j = n; }); return starts[j][0] + s - starts[j][1]; };
  return at(r.at[0][0]) < end + 10 && at(r.at.at(-1)[0]) > end - 10;
}
/** Nobody should ride for more than a few seconds without something to jump off or grind on. Wherever the drawn course leaves a hole,
    this puts in a small ramp where there is room to land, or a rail that follows the corner on its inside. */
function fillGaps(c, start) {
  const busy = [], A = c.sections, zone = s => c.zone ? c.zone.id : s > start('Outskirts') ? 'neon' : s > start('Treeline') ? 'timber' : 'crown';
  for (const q of A) {
    if (q.pipe) busy.push([q.from, q.to]);
    for (const f of q.feats) { const a = q.from + f.s, e = { kicker: [25, f.len + 45 + f.h * 8], rail: [10, f.len + 15], pit: [30, f.len + 40], drop: [15, 50], shelf: [5, f.len + 10], roll: [5, f.len + 10], gully: [5, f.len + 10] }[f.t]; if (e) busy.push([a - e[0], a + e[1]]); }
  }
  const into = s => A.find(q => s < q.to) || A.at(-1);
  const taken = (s0, s1, p) => A.some(q => q.feats.some(f => (f.t === 'car' || f.t === 'barrier' || f.t === 'isle') && q.from + f.s > s0 && q.from + f.s < s1 && Math.abs(f.p - p) < 4.5 + (f.r || 0) * .5)); // cars and islands stand in the way
  const goal = A.find(q => q.goal), finish = goal ? goal.from + 60 : c.finish ? start(c.finish) + 300 : c.length; busy.push([finish - 60, c.length]); busy.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const add = []; let n = 0, a = 95;
  for (const [from, to] of busy) {
    while (from - a > 78) {
      const s = a + 12, room = from - a, q = into(s); let straight = 0; while (straight < 130 && Math.abs(into(s + straight).head - q.head) < 12) straight += 5; // how far until the piste turns
      const far = into(s + 45).head - q.head, W = Math.min(q.W, into(s + 50).W), side = Math.abs(far) > 12 ? Math.sign(far) : n % 4 < 2 ? 1 : -1, off = Math.max(q.ridge > 0 ? 14 : 4, W * .45), z = zone(s); n++; // the inside of the next corner
      if (straight >= 90 && room > 100 && n % 3) { // two small ones side by side where the piste is wide, else one a little off the middle
        const k = K(0, 0, straight >= 125 && room > 135 && !q.tunnel ? 'm' : 's');
        for (const e of [side, -side]) if ((e === side || W >= 19) && !taken(s - 5, s + 100, e * off)) add.push([s, { ...k, p: e * off }]);
        a = s + k.len + 42 + k.h * 8;
      } else { const len = clamp(room - 30, 38, 58), p = side * off * (taken(s - 5, s + len + 30, side * off) ? -1 : 1); add.push([s, R(0, len, p, p, 1, z === 'neon' ? { neon: 1 } : z === 'timber' ? { log: 1 } : {})]); a = s + len + 32; }
    }
    a = Math.max(a, to);
  }
  for (const [s, f] of add) { const q = into(s); f.s = s - q.from; q.feats.push(f); }
}
/** Where a position on the mountain from before it grew is now. */
const moved = (c, old) => { let hit = c.sections[0]; for (const s of c.sections) if (!s.added && !s.bend && s.old <= old) hit = s; return hit.from + old - hit.old; };
export const X = old => moved(MAIN, old);
/** Where a position on a course is now that the corners are in. `drawn` counts the sections without them. */
export function placed(c, drawn) {
  c = c || MAIN; if (!c.laid) lay(c); if (c.trial) return drawn; let added = 0; for (const s of c.sections) if (s.bend) { if (s.from - added < drawn) added += s.len; } return drawn + added;
}
export const sectionStart = (c, name) => { if (!c.laid) lay(c); return c.sections.find(s => s.name === name && !s.bend).from; };
MAIN.finish = 'The Stadium'; const start = lay(MAIN);
/** Where Ember Timber and Neonfall begin on the mountain, and the end of the last race. */
export const Z1 = start('Treeline'), Z2 = start('Outskirts'), FINISH = X(8680);
export const ZONES = [
  { id: 'crown', name: 'The Crown', from: 0, to: Z1 },
  { id: 'timber', name: 'Ember Timber', from: Z1, to: Z2 },
  { id: 'neon', name: 'Neonfall', from: Z2, to: X(8740) },
];
// ---- The course being ridden. use() swaps all of this for another one.
export let course = MAIN, SECTIONS = MAIN.sections, ROUTES = MAIN.routes, LENGTH = MAIN.length;
/** Style borders: positions before S1 look like the Crown, before S2 like Ember Timber, the rest like Neonfall. */
export let S1 = Z1, S2 = Z2;
/** The last finish line on this course. */
export let FINAL = FINISH;
let hint = 0;
export const sectionAt = s => { const x = SECTIONS[hint]; if (x && s < x.to && s >= x.from) return x; const i = SECTIONS.findIndex(q => s < q.to); return SECTIONS[hint = i < 0 ? SECTIONS.length - 1 : i]; };
export const zoneAt = s => course.zone || ZONES[s < Z1 ? 0 : s < Z2 ? 1 : 2];

// ---- Tables at 1 m resolution ----------------------------------------------------------------
let N = 0, T = {};
const tab = () => new Float32Array(N + 2);
function blur(a, r, passes = 2) {
  for (let k = 0; k < passes; k++) {
    const o = Float32Array.from(a); let sum = 0;
    for (let i = -r; i <= r; i++) sum += o[clamp(i, 0, N)];
    for (let i = 0; i <= N; i++) { a[i] = sum / (2 * r + 1); sum += o[clamp(i + r + 1, 0, N)] - o[clamp(i - r, 0, N)]; }
  }
  return a;
}
export const kickers = [], rails = [], pits = [], shelves = [], isles = [], drops = [], rolls = [], gullies = [], pads = [], boxes = [], gates = [];
const at = (a, s) => { s = clamp(s, 0, N); const i = s | 0; return a[i] + (a[i + 1] - a[i]) * (s - i); };
export const widthAt = s => at(T.W, s);
export const pipeAt = s => at(T.pipe, s);
export const iceAt = s => at(T.ice, s);
export const baseY = s => at(T.b, s);
/** How deep the gully is here, and where its bottom runs. */
export const gullyAt = s => at(T.gully, s), gullyMid = s => at(T.mid, s);
export const headAt = s => at(T.head, s) * deg;
/** City: how high the ride runs above the streets, how high those streets are, and metres from the middle to the houses, which stop a rider (0: nothing to hit). */
export const deckAt = s => at(T.deck, s), floorY = s => at(T.floor, s), wallAt = s => { const w = at(T.wall, s); return w > 0 && w < 28.5 ? widthAt(s) + w : 0; };
export const sideAt = (s, right) => at(right ? T.R : T.L, s);

// ---- Side route tables, 1 m apart: where the middle of the line runs and how high it sits
export const routeP = (r, s) => { const x = clamp(s - r.s0, 0, r.s1 - r.s0), i = x | 0; return r.P[i] + (r.P[i + 1] - r.P[i]) * (x - i); };
const routeH = (r, s) => { const x = clamp(s - r.s0, 0, r.s1 - r.s0), i = x | 0; return r.H[i] + (r.H[i + 1] - r.H[i]) * (x - i); };
/** The side route at a spot, with m metres to spare around it. */
export const routeAt = (s, p, m = 0) => ROUTES.find(r => s > r.s0 - 2 && s < r.s1 + 2 && Math.abs(p - routeP(r, s)) < r.w + m);
/** True where scenery has to stay out of the way of a side route. */
export const routeNear = (s, p, m = 2, ds = 0) => ROUTES.some(r => s > r.s0 - 8 - ds && s < r.s1 + (r.drop ? 45 : 12) + ds && [s - ds, s, s + ds].some(x => Math.abs(p - routeP(r, x)) < r.w + m));

// ---- Course <-> world -------------------------------------------------------------------------
let PC = 42; // beyond this the cross-course lines run straight sideways so bends never fold over
export function toWorld(s, p, out) {
  const q = clamp(p, -PC, PC), sn = at(T.sin, s), cs = at(T.cos, s);
  out.x = at(T.c, s) + q * cs + (p - q);
  out.z = -(s - q * sn);
  return out;
}
const co = { s: 0, p: 0 };
export function toCourse(x, z, out = co) {
  const d = -z; let s = d, was = d, err = 0;
  for (let k = 0; k < 9; k++) { // in a tight corner simple steps close in slowly, so aim along the line through the last two
    const sn = at(T.sin, s), cs = at(T.cos, s), e = d + clamp((x - at(T.c, s)) * cs - (d - s) * sn, -PC, PC) * sn - s;
    if (Math.abs(e) < 1e-4) break;
    const m = k && Math.abs(s - was) > 1e-9 ? clamp((e - err) / (s - was), -2.5, -.35) : -1; was = s; err = e; s -= e / m;
  }
  const cs = at(T.cos, s), near = (x - at(T.c, s)) * cs - (d - s) * at(T.sin, s), q = clamp(near, -PC, PC);
  out.s = s; out.p = q + (near - q) / cs; // further out the lines run straight sideways, see toWorld
  return out;
}

// ---- Height ------------------------------------------------------------------------------------
const PIPE_FLAT = 5, PIPE_R = 9.5, PIPE_MAX = .965;
export const PIPE_LIP = PIPE_FLAT + PIPE_R * PIPE_MAX;
const pipeH = q => {
  if (q <= PIPE_FLAT) return 0;
  const t = Math.min((q - PIPE_FLAT) / PIPE_R, PIPE_MAX);
  return PIPE_R * (1 - Math.sqrt(1 - t * t));
};
const shelfH = (f, s, p) => {
  if (s < f.s || s > f.s + f.len + 2) return 0;
  const a = smooth(f.p0 - 1.6, f.p0 + 1.2, p) * (1 - smooth(f.p1 - 1.2, f.p1 + 1.6, p));
  return a ? f.h * a * smooth(f.s, f.s + 45, s) * (1 - smooth(f.s + f.len, f.s + f.len + 2, s)) : 0;
};
/** Snow height at a course position, without ramps. `top`: the surface above underground passes instead of their floor. */
export function terrain(s, p, top = false) {
  const W = at(T.W, s), pipe = at(T.pipe, s), a = Math.abs(p);
  let h = at(T.b, s);
  // Sides: snow banks that keep riders in, or a berm followed by a fall
  const side = at(p > 0 ? T.R : T.L, s), over = a - W;
  let edge = 0;
  if (over > -7 && course.city) { // snow the ploughs pushed aside and level ground up to the houses, or a low kerb of snow and then the drop to the streets
    const o = over + 7; edge = lerp(.8 * smooth(1, 6.5, o) - at(T.deck, s) * smooth(8.2, 9.8, o), 2.4 * (1 - Math.exp(-.021 * o * o / 2.4)), smooth(-.9, .9, side));
  } else if (over > -7) {
    const o = over + 7;
    const wall = o < 22 ? .021 * o * o : .021 * 484 + (o - 22) * .92 * Math.exp(-(o - 22) / 130);
    const wallCap = 62 * (1 - Math.exp(-wall / 62));
    const berm = 2.6 * smooth(0, 7, o) - 95 * smooth(9, 46, o);
    edge = lerp(berm, wallCap, smooth(-.9, .9, side));
  }
  const nat = 1 - pipe;
  if (nat > .001) {
    h += edge * nat;
    const r = at(T.ridge, s);
    if (r > .05) h += r * Math.exp(-p * p / 26) * nat;
    const g = at(T.gully, s);
    if (g > .05) h += g * (1 - Math.exp(-(Math.max(0, Math.abs(p - at(T.mid, s)) - 3.5) ** 2) / 34)) * nat;
    const calm = smooth(30, 80, s);
    h += (noise(s * .035 + 7, p * .06) * .5 + noise(s * .11, p * .13 + 40) * .05) * nat * calm;
  }
  if (pipe > .001) h += (pipeH(a) + Math.max(0, a - 20) * .35) * pipe;
  if (over > 12) { if (!course.city) h += (noise(s * .022, p * .025) * 9 + noise(s * .07, p * .08) * 2.6) * smooth(12, 60, over); else if (sectionAt(s).park) h += (noise(s * .03, p * .035) + 1) * 1.7 * smooth(12, 40, over); } // the park rolls gently
  for (const f of shelves) if (s > f.s && s < f.s + f.len + 3) h += shelfH(f, s, p);
  const pit = at(T.pit, s);
  if (pit > .01) h -= pit * (1 - smooth(W + 4, W + 26, a));
  for (const r of ROUTES) if (s > r.s0 && s < r.s1 + 1.5 && p * r.side > 0) {
    if (top && r.under && s > r.c0 && s < r.c1) continue; // the snow above a tunnel
    const d = Math.abs(p - routeP(r, s)); if (d > r.w + 3) continue;
    const k = (1 - smooth(r.w, r.w + 3, d)) * smooth(r.s0, r.s0 + 22, s) * (r.drop ? 1 - smooth(r.s1 - .5, r.s1 + 1.5, s) : 1 - smooth(r.s1 - 24, r.s1, s));
    if (k > 0) h += (at(T.b, s) + routeH(r, s) + .5 * (d / r.w) ** 4 + noise(s * .06, p * .1) * .12 - h) * k;
  }
  return h;
}
/** Find where an underground pass has enough snow above it to be a tunnel. */
function cover(r) {
  const deep = s => terrain(s, routeP(r, s), true) - terrain(s, routeP(r, s)) > TUBE + .8; r.c0 = 1e9; r.c1 = 1e9 + 1; // nothing covered while measuring
  const raw = s => { r.c0 = -1; r.c1 = 1e9; const y = deep(s); r.c0 = 1e9; r.c1 = 1e9 + 1; return y; };
  let a = r.s0 + 20, b = r.s1 - 16; while (a < b && !raw(a)) a += 2; while (b > a && !raw(b)) b -= 2; r.c0 = Math.ceil(a / 4) * 4; r.c1 = Math.floor(b / 4) * 4;
}
/** The underground pass around a spot, if any. */
export const tubeAt = (s, p) => ROUTES.find(r => r.under && s > r.c0 && s < r.c1 && Math.abs(p - routeP(r, s)) < r.w + 4);
/** Height of the roof in an underground pass, above its floor. */
export const TUBE = 6.6;
/** Height a ramp adds, unclamped sideways so normals on the deck stay clean. */
export const rampRise = (k, s) => k.h * Math.pow(clamp((s - k.s) / k.len, 0, 1.2), 1.65);
export function kickerAt(s, p) {
  for (const k of kickers) { if (k.s > s) break; if (s <= k.s + k.len && Math.abs(p - k.p) <= k.w / 2) return k; }
  return null;
}
const c2 = { s: 0, p: 0 };
/** Ground under a world position. out: {h, s, p, ramp} */
export function ground(x, z, out) {
  toCourse(x, z, c2);
  const k = kickerAt(c2.s, c2.p);
  out.s = c2.s; out.p = c2.p; out.ramp = k;
  out.h = terrain(c2.s, c2.p) + (k ? rampRise(k, c2.s) : 0);
  return out;
}
const E = .35;
const hAs = (x, z, k) => { toCourse(x, z, c2); return terrain(c2.s, c2.p) + (k ? rampRise(k, c2.s) : 0); };
export function normalAt(x, z, ramp, n) {
  const dx = hAs(x + E, z, ramp) - hAs(x - E, z, ramp), dz = hAs(x, z + E, ramp) - hAs(x, z - E, ramp);
  return n.set(-dx, 2 * E, -dz).normalize();
}
export const pitAt = s => pits.find(q => s > q.s - 1 && s < q.s + q.len + 1);

// ---- Rails as sampled polylines ------------------------------------------------------------------
export function railPoint(r, d, out) {
  d = clamp(d, 0, r.total); let i = clamp(Math.floor(d / r.total * (r.pts.length - 1)), 0, r.pts.length - 2);
  while (i > 0 && r.cum[i] > d) i--; while (i < r.pts.length - 2 && r.cum[i + 1] < d) i++;
  const a = r.pts[i], b = r.pts[i + 1], L = r.cum[i + 1] - r.cum[i], t = (d - r.cum[i]) / L;
  out.x = lerp(a.x, b.x, t); out.y = lerp(a.y, b.y, t); out.z = lerp(a.z, b.z, t);
  out.tx = (b.x - a.x) / L; out.ty = (b.y - a.y) / L; out.tz = (b.z - a.z) / L;
  return out;
}

// ---- Things to hit and things to collect ------------------------------------------------------------
// Buckets of 20 m keep lookups cheap.
export const obstacles = [], pickups = [];
export const obBucket = new Map();
const nearFeature = (s, p, m) => kickers.some(k => s > k.s - 30 && s < k.s + k.len + 140 && Math.abs(p - k.p) < k.w / 2 + m) || rails.some(r => s > r.s - 20 && s < r.end + 15 && Math.abs(p - lerp(r.p0, r.p1, clamp((s - r.s) / r.len))) < m + 1.5) || pits.some(q => s > q.s - 40 && s < q.s + q.len + 30);
const addOb = (s, p, r, kind, scale, h = 6, onRoute = false) => {
  if (!onRoute && (routeNear(s, p, r * scale + 1.6) || rails.some(q => q.fast && s > q.s - 6 && s < q.end + 70 && Math.abs(p - lerp(q.p0, q.p1, clamp((s - q.s) / q.len))) < 6))) return;
  if (course.solid && !onRoute && kickers.some(k => s > k.s - 90 && s < k.s && Math.abs(p - k.p) < k.w / 2 + 4)) return; // the run-up to a jump is clear
  const w = toWorld(s, p, { x: 0, y: 0, z: 0 });
  const o = { s, p, r, kind, scale, x: w.x, z: w.z, y: terrain(s, p), h };
  obstacles.push(o);
  const k = Math.floor(s / 20); if (!obBucket.has(k)) obBucket.set(k, []); obBucket.get(k).push(o);
};

/** The sparks over a ramp hang on the flight of a perfect jump. slow: nobody gets them lower than this speed. usual: where they wait until a rider comes close. Speeds in m/s. */
export const ARC = { n: 5, f: [.14, .3, .46, .62, .78], slow: 28, usual: 36, push: 2, g: 18,
  // Where the stick bends the flight, the kegs over a big jump zigzag: out to one side, across to the other and back, so somebody has to steer after them. A steady push of `push2` m/s2 that changes sides at these parts of the flight. Short jumps have only time for a hook
  f2: [.14, .31, .48, .65, .82], push2: 20, wide: 6,
  turns(T) { const k = clamp((T - 1.6) / 1), a = .26 - .12 * k, b = .62 - .12 * k; return [a, b, b + .36]; },
  power: T => Math.min(ARC.push2, ARC.wide / (.0262 * T * T)) * clamp((T - .8) / .4),
  /** The push at part u of a flight of T seconds. */
  pull(u, T) { const [a, b, c] = ARC.turns(T); return (u < a ? 1 : u < b ? -1 : u < c ? 1 : -1) * ARC.power(T); },
  /** How far to the side the flight is by then, in metres. */
  side(u, T) { let x = 0, v = 0, t0 = 0, sg = 1; for (const e of [...ARC.turns(T), 9]) { const d = Math.min(u, e) - t0; x += v * d + sg * d * d / 2; if (u <= e) break; v += sg * d; sg = -sg; t0 = e; } return x * ARC.power(T) * T * T; } };
/** Which way the kegs over this ramp go first and how much: -1 far to the left, 1 far to the right, 0 straight on. The same every time, so it can be learned. Never off the piste, into trees or off a side route. */
export function bendOf(k) {
  if (k.bend !== undefined) return k.bend; const s0 = k.s + k.len, c = {}, room = ROUTES.some(r => s0 > r.s0 - 8 && s0 < r.s1 && Math.abs(routeP(r, s0) - k.p) < 9) || rails.some(r => r.fast && r.s > s0 && r.s < s0 + 190 && Math.abs(r.p0 - k.p) < 9) ? 0 : .9; let best = 0, score = room;
  for (const sd of [1, -1, .75, -.75, .55, -.55]) { let bad = 0; for (const v of [30, 38, 46]) { const f = flight(k, v, 0, k.p, 9.3, sd), hs = f.T; for (const u of [.8, 1, 1.12]) { const q = f.at(hs * u); toCourse(q.x, q.z, c); const W = widthAt(c.s) - 4; bad += Math.max(0, Math.abs(c.p) - W - 1) * .4; if (pipeAt(c.s) > .3) bad += .3; if (u >= 1) for (let b = Math.floor(c.s / 20) - 1; b <= Math.floor(c.s / 20) + 1; b++) for (const o of obBucket.get(b) || []) if (Math.abs(o.s - c.s) < 9 && Math.abs(o.p - c.p) < 2 + o.r * o.scale) bad += .5; } }
    const r = Math.sin(k.s * 12.9898) * 43758.5453, q = bad + ((r - Math.floor(r) > .5 ? 1 : -1) === Math.sign(sd) ? 0 : .3) + (Math.abs(k.p) > 4 && Math.sign(k.p) !== Math.sign(sd) ? .35 : 0) + (1 - Math.abs(sd)); // out first and then back in: whoever misses the turn lands on the piste, not beside it
      if (q < score) { score = q; best = sd; } }
  return k.bend = best;
}
/** The flight off a ramp: ridden at speed v, `rel` away from straight on, over the lip at p, jump let go right at the edge with this much pop. */
export function flight(k, v, rel, p, pop = 9.3, side = 0) {
  const s = k.s + k.len, w = toWorld(s, p, {}), h = headAt(s) + rel, hx = Math.sin(h), hz = -Math.cos(h), y0 = hAs(w.x, w.z, k), m = (y0 - hAs(w.x - hx * .6, w.z - hz * .6, k)) / .6, c = 1 / Math.hypot(1, m), sn = m * c, V = Math.max(ARC.slow, v) + ARC.push;
  const nx = -sn * .4, ny = c * .4 + .6, nl = pop / Math.hypot(nx, ny), vh = V * c + nx * nl, vy = V * sn + ny * nl; let T = .6, B = 0; const at = t => { const b = B && B * ARC.side(t / T, T); return { x: w.x + hx * vh * t - hz * b, y: y0 + vy * t - ARC.g * t * t / 2, z: w.z + hz * vh * t + hx * b }; };
  for (; T < 5; T += .1) { const q = at(T); if (q.y < hAs(q.x, q.z, null)) break; } B = side; return { at, T };
}
export function arcOver(...a) { const f = flight(...a); return (a[5] ? ARC.f2 : ARC.f).map(u => { const q = f.at(f.T * u); q.y += .9; return q; }); }
/** Holes that the track goes through on courses where things are solid: tunnels, the skull, the way into the mountain and the big toilet. From s to `to`, w metres free to each side and h metres high. */
const holes = () => SECTIONS.flatMap(q => [q.tunnel && { s: q.from, to: q.to, w: Math.min(14.4, q.W - (q.hall ? 2.6 : 1)), h: 10.4 }, q.skull && { s: q.from + 250, to: q.from + 290, w: widthAt(q.from + 268) - 4.5, h: 12.5 }, q.cone && { s: q.to - 8, to: q.to, w: 12.5, h: 10 }, q.flush && { s: q.to - 9, to: q.to + 6, w: 11, h: 9 }]).filter(Boolean);
/** Lay out a course: tables, features, routes, rails, obstacles and pickups. */
function build() {
  N = LENGTH + 700;
  T = { slope: tab(), head: tab(), W: tab(), L: tab(), R: tab(), ridge: tab(), pipe: tab(), ice: tab(), town: tab(), c: tab(), b: tab(), sin: tab(), cos: tab(), pit: tab(), gully: tab(), mid: tab(), deck: tab(), wall: tab(), floor: tab() };
  PC = course.cross || 42; hint = 0;
  for (let i = 0; i <= N; i++) {
    const s = sectionAt(i);
    T.slope[i] = s.slope; T.head[i] = i < 60 ? 0 : s.head; T.W[i] = s.W; T.L[i] = s.L; T.R[i] = s.R;
    T.ridge[i] = s.ridge && i > s.from + 45 && i < s.to - 45 ? s.ridge : 0;
    T.pipe[i] = s.pipe && i > s.from + 12 && i < s.to - 12 ? 1 : 0;
    T.ice[i] = s.ice || 0; T.town[i] = s.town || s.tunnel ? 1 : 0;
    if (course.city) { T.deck[i] = s.deck || 0; T.wall[i] = s.wall || 30; }
  }
  if (course.city) { blur(T.deck, 16); blur(T.wall, 14); }
  blur(T.slope, 30); blur(T.head, course.turn || 38); blur(T.W, 22); blur(T.L, 45); blur(T.R, 45); blur(T.ridge, 22); blur(T.pipe, 14); blur(T.ice, 18); blur(T.town, 15);
  for (const a of [kickers, rails, pits, shelves, isles, drops, rolls, gullies, pads, boxes, obstacles, pickups]) a.length = 0; obBucket.clear();
  const cars = [], bars = [];
  for (const sec of SECTIONS) for (const f of sec.feats) {
    const g = { ...f, s: f.s + sec.from, sec };
    ({ kicker: kickers, rail: rails, pit: pits, shelf: shelves, isle: isles, drop: drops, roll: rolls, gully: gullies, pad: pads, box: boxes, car: cars, barrier: bars })[f.t].push(g);
  }
  kickers.sort((a, b) => a.s - b.s); rails.sort((a, b) => a.s - b.s);
  // Rideable width never drops below a full-width ramp
  {
    let c = 0, b = 0;
    for (let i = 0; i <= N; i++) {
      T.c[i] = c; T.b[i] = b;
      const th = T.head[i] * deg;
      T.sin[i] = Math.sin(th); T.cos[i] = Math.cos(th);
      c += Math.tan(th); b -= Math.tan(T.slope[i] * deg);
    }
    for (const d of drops) for (let i = 0; i <= N; i++) T.b[i] -= d.h * smooth(d.s, d.s + d.len, i);
    for (const r of rolls) for (let i = Math.floor(r.s); i <= r.s + r.len; i++) T.b[i] += r.h * .5 * (1 - Math.cos((i - r.s) / r.wave * Math.PI * 2)) * smooth(r.s, r.s + r.wave, i) * (1 - smooth(r.s + r.len - 6, r.s + r.len, i));
    for (const g of gullies) for (let i = Math.floor(g.s); i <= g.s + g.len; i++) { const e = smooth(g.s, g.s + 45, i) * (1 - smooth(g.s + g.len - 40, g.s + g.len, i)); T.gully[i] = g.h * e; T.mid[i] = g.amp * e * Math.sin((i - g.s) / g.wave * Math.PI * 2); }
    for (const q of pits) for (let i = Math.floor(q.s) - 3; i < q.s + q.len + 4; i++) T.pit[i] = q.depth * smooth(q.s, q.s + 3, i) * (1 - smooth(q.s + q.len - 3, q.s + q.len, i));
    if (course.city) { // the streets below follow the ride, but smoothly, and never rise above it
      for (let i = 0; i <= N; i++) T.floor[i] = T.b[i] - T.deck[i]; const even = blur(Float32Array.from(T.floor), 60); for (let i = 0; i <= N; i++) T.floor[i] = Math.min(even[i], T.floor[i] + 1) - 1.4;
    }
  }
  for (const r of ROUTES) {
    const A = r.at, n = r.at.at(-1)[0] - A[0][0]; r.s0 = A[0][0]; r.s1 = A.at(-1)[0]; r.mid = (r.s0 + r.s1) / 2; r.side = Math.sign(A[2][1]); r.P = new Float32Array(n + 2); r.H = new Float32Array(n + 2);
    const m = k => A.map((q, i) => { const a = A[Math.max(0, i - 1)], b = A[Math.min(A.length - 1, i + 1)]; return (b[k] - a[k]) / (b[0] - a[0]); }), mp = m(1), mh = m(2);
    for (let i = 0; i <= n + 1; i++) { const s = r.s0 + Math.min(i, n); let j = 0; while (j < A.length - 2 && s > A[j + 1][0]) j++; const a = A[j], b = A[j + 1], L = b[0] - a[0], t = (s - a[0]) / L, t2 = t * t, t3 = t2 * t, h = (k, d) => (2 * t3 - 3 * t2 + 1) * a[k] + (t3 - 2 * t2 + t) * L * d[j] + (3 * t2 - 2 * t3) * b[k] + (t3 - t2) * L * d[j + 1]; r.P[i] = h(1, mp); r.H[i] = r.under ? h(2, mh) : Math.max(0, h(2, mh)); }
  }
  for (const r of ROUTES) if (r.under) cover(r);
  for (const r of rails) {
    const n = Math.max(4, Math.round(r.len / 2)); r.pts = []; r.cum = [0];
    const y0 = terrain(r.s, r.p0), y1 = terrain(r.s + r.len, r.p1);
    for (let i = 0; i <= n; i++) {
      const t = i / n, s = r.s + r.len * t, q = { x: 0, y: 0, z: 0 };
      const p = lerp(r.p0, r.p1, smooth(0, 1, t));
      toWorld(s, p, q);
      // Flying rails span a gap in a straight line, others hug the snow with a gentle rise
      q.y = r.fly ? lerp(y0 + r.h + .2, y1 + 1.2, t) + Math.sin(t * Math.PI) * 1.2 : terrain(s, p) + r.h * (.75 + .45 * Math.sin(t * Math.PI));
      if (i) { const o = r.pts[i - 1]; r.cum.push(r.cum[i - 1] + Math.hypot(q.x - o.x, q.y - o.y, q.z - o.z)); }
      r.pts.push(q);
    }
    // Take the wobble of the snow out of the line
    if (!r.fly) for (let k = 0; k < 3; k++) for (let i = 1; i < n; i++) r.pts[i].y = (r.pts[i - 1].y + 2 * r.pts[i].y + r.pts[i + 1].y) / 4;
    r.total = r.cum[n]; r.end = r.s + r.len;
  }
    const rnd = rng(77);
    // Nobody should land on a tree they could not see: keep islands out of the lanes behind ramps and rails
    const lanes = [...kickers.map(k => [k.s + k.len + 18, k.s + k.len + 125, k.p, k.w / 2]), ...rails.map(r => [r.end + 8, r.end + 95, r.p1, 1.5])];
    const hit = (f, p, r) => lanes.some(([a, b, q, h]) => f.s + r > a && f.s - r < b && Math.abs(p - q) < h + r + 1.6);
    for (const f of [...isles]) {
      const r = f.kind === 'big' ? f.r : f.kind === 'giant' ? 1.3 : f.r / 2 + .7, W = widthAt(f.s) - 4; if (!hit(f, f.p, r)) continue;
      let p = null; for (let d = 1; d < 40 && p === null; d++) for (const q of [f.p + d * (Math.sign(f.p) || 1), f.p - d * (Math.sign(f.p) || 1)]) if (p === null && Math.abs(q) < W && !hit(f, q, r)) p = q;
      if (p === null) isles.splice(isles.indexOf(f), 1); else f.p = p;
    }
    // Nothing in the way right behind a corner, where nobody can see it coming
    for (const f of [...isles]) { const q = sectionAt(f.s); if (f.s - q.from < 75 && sectionAt(q.from - 1).bend) isles.splice(isles.indexOf(f), 1); }
    for (const f of isles) {
      const kind = f.kind || (zoneAt(f.s).id === 'crown' ? 'spire' : 'tree');
      if (kind === 'big') { addOb(f.s, f.p, f.r, 'big', 1, f.r * 1.7); continue; }
      if (kind === 'giant') { addOb(f.s, f.p, 1.25, 'giant', 1, 30); continue; }
      for (let i = 0; i < 5; i++) addOb(f.s + (rnd() - .5) * f.r * 2.4, f.p + (rnd() - .5) * f.r, .7, kind, 1 + rnd() * .5);
    }
    for (const c of cars) addOb(c.s, c.p, 1.15, 'car', 1, 1.35);
    for (const c of bars) addOb(c.s, c.p, .7, 'barrier', 1, .85);
    for (let s = 90; s < LENGTH; s += 5) {
      const sec = sectionAt(s); if (course.city && !sec.park) continue; const z = zoneAt(s).id, W = widthAt(s);
      if (sec.tunnel || sec.lake || sec.trestle || pipeAt(s) > .05 || pits.some(q => s > q.s - 6 && s < q.s + q.len + 6)) continue;
      for (const side of [-1, 1]) {
        if (sideAt(s, side > 0) < .4) continue;
        if (z === 'crown') { if (rnd() < (course.plain ? .1 : .2)) addOb(s + rnd() * 4, side * (W + (course.plain ? 7 : 3) + rnd() * 9), 1.3, rnd() < .55 ? 'spire' : 'rock', .8 + rnd() * 1.3); }
        else if (!sec.town && !sec.stadium && !sec.yard && !sec.fair && !sec.hill && rnd() < (z === 'timber' ? .62 : .3)) addOb(s + rnd() * 4, side * (W + 1.5 + rnd() * 9), .55, 'tree', .85 + rnd() * .7);
      }
      // The odd obstacle on the open slope, always away from ramps and rails
      if (rnd() < .035 && !sec.town && !sec.stadium && !sec.lake && !sec.gully && !sec.giants && !sec.hill && !sec.yard && !sec.fair && W > 17) {
        const p = (rnd() * 2 - 1) * (W - 6);
        if (!nearFeature(s, p, 5) && !(sec.ridge && Math.abs(p) < 9)) addOb(s, p, z === 'crown' ? 1.1 : .55, z === 'crown' ? 'rock' : 'tree', .9 + rnd() * .3);
      }
    }
    for (const r of ROUTES) for (const [s, d] of r.ob) { const z = zoneAt(s).id; addOb(s, routeP(r, s) + d, z === 'crown' ? .9 : .5, z === 'crown' ? 'rock' : 'tree', z === 'crown' ? .75 : .8, 6, true); }
    gates.length = 0; if (course.solid) gates.push(...holes()); if (course.holes) gates.push(...course.holes);
  // Embers: along rails, over ramps, and trails that show the line
    if (course.plain && !course.gaps) return;
    const add = (s, p, up) => { const w = toWorld(s, p, { x: 0, y: 0, z: 0 }); pickups.push({ s, p, x: w.x, y: terrain(s, p) + up, z: w.z }); };
    for (const r of rails) for (let i = 1; i <= 4; i++) { const q = railPoint(r, r.total * i / 5, {}); pickups.push({ s: lerp(r.s, r.end, i / 5), p: lerp(r.p0, r.p1, smooth(0, 1, i / 5)), x: q.x, y: q.y + 1.1, z: q.z }); }
    for (const k of kickers) arcOver(k, ARC.usual, 0, k.p).forEach((q, j) => { toCourse(q.x, q.z, c2); pickups.push({ s: c2.s, p: c2.p, ...q, k, j }); }); // each rider gets them on their own flight, see RiderSim.aimArc
    for (const q of SECTIONS) if (q.pipe) for (let s = q.from + 40; s < q.to - 30; s += 28) add(s, (Math.round(s / 28) % 2 ? 1 : -1) * 13.6, 10.5);
    if (!course.plain) for (let s = 120; s < LENGTH - 350; s += 62) { const W = widthAt(s), p0 = (rnd() * 2 - 1) * (W - 7); if (pipeAt(s) > .05 || nearFeature(s, p0, 2)) continue; for (let i = 0; i < 3; i++) add(s + i * 6, p0, 1); }
    for (const r of ROUTES) for (let s = r.s0 + 34; s < r.s1 - 8; s += 13) add(s, routeP(r, s), 1);
    sortPickups();
}
export function sortPickups() { pickups.sort((a, b) => a.s - b.s); pickups.forEach((p, i) => { p.i = i; if (p.k) (p.k.sparks ||= [])[p.j] = i; }); }
/** Switch to another course ({ id, zone, sections, routes, ... }), or back to the mountain. */
export function use(c) {
  c = c || MAIN; if (c === course && N) return false; if (!c.laid) lay(c);
  course = c; SECTIONS = c.sections; ROUTES = c.routes; LENGTH = c.length; S1 = Z1; S2 = Z2;
  FINAL = c.finish ? c.sections.find(s => s.name === c.finish && !s.bend).from + 300 : c.length; if (c.zone) { S1 = c.zone.id === 'crown' ? 1e6 : -1e3; S2 = c.zone.id === 'neon' ? -1e3 : 1e6 + 1; }
  build(); c.tubes = ROUTES.some(r => r.under); return true;
}
build();
