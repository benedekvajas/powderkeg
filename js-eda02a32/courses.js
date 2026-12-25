// The courses besides the mountain: a city at night, and two short experimental tracks. Data only.
import { S, K, R, PIT, DROP, SHELF, ISLE, ROLL, GULLY, PAD, CAR, BAR, placed } from './mountain.js';

/** Corners in a row, one for every letter: L or R. They look like the place before them. */
const turn = (way, len, deg, W) => ({ way, len, deg, W });
/** Put a track together from places and the corners between them. */
function track(list) {
  const all = []; let last = null;
  for (const x of list) {
    if (!x.way) { all.push(last = x); continue; }
    const { pipe, lake, trestle, hill, gully, river, lookout, mill, ...b } = last;
    last = { ...b, feats: [], bend: true, ridge: 0, ice: 0, L: 1, R: 1, slope: Math.min(21, Math.max(16, b.slope + 1.5)), W: x.W || Math.min(17, Math.max(12, b.W)), len: x.len };
    for (const c of x.way) all.push({ ...last, feats: [], head: c === 'L' ? -x.deg : x.deg });
  }
  return all;
}

// The light along each course, in the same shape as the mountain's own (env.js)
const DUSK = [
  { s: 0, top: '#2c5fae', hor: '#ffbe7c', fog: '#e0a684', sun: '#ffb468', I: 3.6, hs: '#a9bfe8', hg: '#b48f86', H: 1.35, az: -.75, el: .32, den: .0011, night: 0 },
  { s: 2600, top: '#27407f', hor: '#ff8a4c', fog: '#c4715c', sun: '#ff8038', I: 3.6, hs: '#7f92cc', hg: '#a0605a', H: 1.3, az: -.68, el: .2, den: .0013, night: .1 },
  { s: 5400, top: '#1c2c62', hor: '#ff6f3c', fog: '#94505a', sun: '#ff6a30', I: 3, hs: '#6f82c2', hg: '#8a5258', H: 1.35, az: -.62, el: .13, den: .0015, night: .3 },
];
const DARK = [
  { s: 0, top: '#050d24', hor: '#1f4a78', fog: '#15304f', sun: '#a9c4ff', I: 1.45, hs: '#4a70b0', hg: '#2c4566', H: 1.7, az: .7, el: .7, den: .0015, night: 1 },
  { s: 99999, top: '#070a26', hor: '#2a3f7c', fog: '#1a2850', sun: '#b4c0ff', I: 1.45, hs: '#5068b0', hg: '#303f66', H: 1.7, az: .7, el: .72, den: .0015, night: 1 },
];
const NIGHT = [
  { s: 0, top: '#060a22', hor: '#2f4690', fog: '#1c2a54', sun: '#b0c4ff', I: 1.15, hs: '#5068b4', hg: '#383c66', H: 1.15, az: -.95, el: .7, den: .0010, night: 1 },
  { s: 2000, top: '#070a22', hor: '#5a3a80', fog: '#33285a', sun: '#acc4ff', I: .95, hs: '#4e62b0', hg: '#443a62', H: 1.1, az: -.95, el: .66, den: .0015, night: 1 },
  { s: 4650, top: '#040b24', hor: '#235a78', fog: '#1c3c58', sun: '#a9c8ff', I: 1.1, hs: '#4870ac', hg: '#2a4460', H: 1.15, az: -.95, el: .6, den: .0014, night: 1 },
  { s: 99999, top: '#040c26', hor: '#2a6a82', fog: '#173650', sun: '#a9c8ff', I: 1.25, hs: '#4a74b0', hg: '#2a4864', H: 1.15, az: -.95, el: .56, den: .0013, night: 1 },
];

export const COURSES = [
  { // From a helipad on the highest roof down to the sea. deck: height above the streets, wall: room to the houses.
    id: 'city', name: 'Halogen', color: '#19f0c8', zone: { id: 'neon', name: 'Halogen' }, city: true, bends: 1, cross: 30, turn: 24, finish: 'Pier Nine', keys: NIGHT,
    sections: [
      S('The Helipad', 170, 18, 0, 15, { L: -1, R: -1, roof: 1, deck: 190 }, [{ ...K(108, 0, 's', 10), len: 12, h: 2.8 }]),
      S('Penthouse Row', 390, 18, 14, 16, { L: -1, R: -1, roof: 1, deck: 185 }, [R(20, 60, -8, -6, 1.1, { neon: 1 }), K(92, 0, 'm', 32), PIT(109, 22, 70), R(91, 60, 10, 10, 4.4, { fly: 1, neon: 1 }), K(196, -7, 'm'), R(205, 65, 7, 5, 1.1, { neon: 1 }), K(292, 0, 'l', 32), PIT(314, 30, 70), R(291, 72, -10, -10, 6.8, { fly: 1, neon: 1 })]),
      S('Billboard Drop', 320, 22, -8, 19, { L: -1, R: -1, roof: 1, deck: 160 }, [DROP(45, 7, 9), K(118, 0, 'xl'), R(235, 60, -11, -9, 1, { neon: 1 }), R(235, 60, 11, 9, 1, { neon: 1 })]),
      S('The Skybridge', 310, 14, -20, 10, { L: -1, R: -1, ice: .35, bridge: 1, deck: 135 }, [R(35, 100, -4, -4, .9, { neon: 1 }), R(60, 100, 4, 4, .9, { neon: 1 }), K(200, 0, 'm')]),
      S('Scaffold Nine', 340, 21, 12, 20, { L: -1, R: -1, site: 1, deck: 80 }, [R(30, 80, -9, -5, 1.4), K(55, 8, 'm'), DROP(130, 9, 9), SHELF(165, 100, 7, 18, 5.5), R(185, 70, 12, 12, .9), K(190, -8, 'l'), DROP(296, 8, 9)]),
      S('Storm Drain', 440, 17, 0, 16, { pipe: 1, drain: 1, wall: 10 }, [R(90, 90, 0, 0, 1, { neon: 1 }), K(235, 0, 's', 6), R(320, 80, 0, 0, 1, { neon: 1 })]),
      S('Neon Canyon', 640, 15, -16, 14, { canyon: 1, wall: 6.5 }, [R(45, 90, 7, 4, 1.2, { neon: 1 }), K(80, -6, 'm'), CAR(165, 11), CAR(171, 11.2), SHELF(190, 110, -13, -4, 4.5), R(215, 75, -8.5, -8.5, .9, { neon: 1 }), K(225, 7, 'm'), K(345, 0, 'l'), K(400, -8, 'm', 8), R(470, 75, -6, -2, 1.2, { neon: 1 }), K(575, 0, 'm')]),
      S('Static Square', 340, 13, 10, 27, { square: 1, wall: 11 }, [K(55, -13, 'm'), K(55, 13, 'm'), R(70, 85, 0, 0, 1.2, { neon: 1 }), K(185, 0, 'xl'), R(195, 70, -17, -14, 1.1, { neon: 1 }), R(195, 70, 17, 14, 1.1, { neon: 1 })]),
      S('The Flyover', 500, 14, 34, 13, { L: -1, R: -1, flyover: 1, deck: 24 }, [BAR(48, -4), BAR(50, 5), R(55, 95, -7, -7, .9), CAR(120, 6), K(172, 0, 'l', 26), PIT(194, 28, 24), R(171, 70, 8, 8, 6.8, { fly: 1 }), CAR(300, -7), CAR(309, -6.2), R(300, 95, 6, 6, 1), K(395, -4, 'm'), BAR(462, 0)]),
      S('Winter Park', 480, 17, -12, 27, { park: 1 }, [ISLE(75, -6, 5), K(70, 12, 'm'), R(110, 75, -16, -12, 1, { neon: 1 }), K(165, 0, 'l'), ISLE(225, 17, 5), R(265, 90, 5, 5, 1.2, { neon: 1 }), K(275, -13, 'm'), ISLE(330, -3, 5), K(390, 0, 'xl')]),
      S('Blue Line', 380, 14, -28, 12, { tunnel: 1, subway: 1, wall: 5 }, [R(45, 105, -5, -5, 1, { neon: 1 }), R(110, 105, 5, 5, 1, { neon: 1 }), K(255, 0, 's'), R(300, 60, 0, 0, 1, { neon: 1 })]),
      S('Brick Row', 420, 16, 18, 14, { oldtown: 1, wall: 6 }, [R(35, 85, 6, 2, 1.2), K(75, -7, 'm'), CAR(150, -11), CAR(156, -11.3), SHELF(165, 105, 4, 13, 4.5), R(188, 72, 8.5, 8.5, .9), K(205, -6, 'm'), K(330, 0, 'l')]),
      S('Container Port', 460, 14, -10, 22, { R: -1, port: 1, deck: 9, wall: 7 }, [R(30, 80, -4, -4, 1.1), SHELF(50, 120, 8, 19, 5.2), R(80, 80, 13, 13, .9, { neon: 1 }), K(120, -10, 'm'), SHELF(215, 110, -20, -9, 5.2), R(240, 78, -14, -14, .9, { neon: 1 }), K(245, 5, 'l'), K(390, 0, 'm')]),
      S('Pier Nine', 360, 17, 0, 26, { pier: 1, wall: 16 }, [R(35, 60, -12, -12, 1.1, { neon: 1 }), R(35, 60, 12, 12, 1.1, { neon: 1 }), K(65, 0, 'm'), K(172, 0, 'xl')]),
      S('Breakwater', 340, 4, 0, 28, { pier: 1, wall: 16 }, []),
    ],
    routes: [
      { id: 'awning', name: 'Awning Line', kind: 'High line', w: 3.4, at: [[2236, 6, 0], [2270, 11, 2], [2315, 14.5, 5.5], [2405, 14.5, 7], [2452, 9, 6]], strips: [2280, 2335, 2385, 2430], ob: [], drop: 1 },
      { id: 'firs', name: 'Between the Firs', kind: 'Shortcut', w: 3.6, at: [[3560, -17, 0], [3605, -30, 1], [3655, -39, 1], [3760, -39, 1], [3815, -28, 1], [3850, -15, 0]], strips: [3618, 3680, 3742], ob: [[3650, 2.4], [3712, -2.4]] },
    ],
  },
  { // A forest at sundown. Every place gives a trick just before a spot where an ability pays off.
    id: 'cinder', name: 'Cinder Run', color: '#ff7a2e', zone: { id: 'timber', name: 'Cinder Run' }, trial: true, cross: 25, turn: 22, finish: 'The Furnace', keys: DUSK, routes: [],
    sections: track([
      S('Kindling', 175, 18, 0, 17, {}, [K(72, 0, 'm')]),
      turn('LR', 68, 48),
      S('Ember Row', 200, 19, 0, 18, {}, [K(38, -7.5, 'm'), K(38, 7.5, 'm'), R(128, 58, 0, 0, 1.1, { log: 1 })]),
      turn('RLR', 64, 47),
      S('Blue Flame', 170, 18, 0, 13, { ice: .2, tunnel: 1, cave: 1 }, [R(25, 75, -5, 4, 1.1), K(105, -4, 's')]),
      turn('L', 72, 44),
      S('Ash Hollow', 260, 18, 0, 17, { gully: 1 }, [GULLY(18, 225, 7, 112, 5.5)]),
      turn('RL', 68, 48),
      S('The Big Smoke', 235, 23, 0, 19, { lookout: 1 }, [K(74, 0, 'xl')]),
      turn('LRLR', 63, 47),
      S('Tinder Pipe', 400, 17, 0, 16, { pipe: 1 }, [R(70, 80, 0, 0, 1, { log: 1 }), K(215, 0, 's', 6), R(290, 70, 0, 0, 1, { log: 1 })]),
      turn('RL', 70, 49),
      S('Woodpile', 220, 18, 0, 19, { mill: 1 }, [R(35, 85, -8, -8, 1.1, { log: 1 }), K(52, 6, 'm'), K(135, -5, 's')]),
      turn('LRL', 64, 48),
      S('Charcoal Lake', 200, 11, 0, 26, { ice: .85, lake: 1 }, [R(30, 80, -10, -10, 1.1, { log: 1 }), R(30, 80, 10, 10, 1.1, { log: 1 }), K(105, 0, 'm')]),
      turn('RL', 70, 50),
      S('Cinder Drop', 200, 19, 0, 19, {}, [DROP(45, 11, 9), K(112, -7, 'm'), R(105, 60, 7, 7, 1.1, { log: 1 })]),
      turn('LR', 68, 48),
      S('The Long Beam', 190, 17, 0, 11, { L: -1, R: -1, trestle: 1 }, [R(30, 100, -3.4, -3.4, .8), R(30, 100, 3.4, 3.4, .8)]),
      turn('RLR', 64, 47, 14),
      S('The Bellows', 190, 19, 0, 18, {}, [ROLL(18, 140, 1.7, 35)]),
      turn('LR', 68, 49),
      S('Backdraft', 215, 19, 0, 19, { river: 1 }, [K(66, 0, 'l', 38), PIT(88, 30, 26), R(65, 72, -11, -11, 6.8, { fly: 1, log: 1 })]),
      turn('LRLR', 63, 47),
      S('The Kiln', 235, 20, 0, 22, {}, [K(35, -9, 'm'), K(35, 9, 'm'), K(130, 0, 'm', 10)]),
      turn('RL', 68, 48),
      S('The Furnace', 360, 18, 0, 25, { stadium: 1 }, [K(45, -9, 'm'), K(45, 9, 'm'), K(160, 0, 'xl')]),
      S('Run Out', 340, 5, 0, 30, { stadium: 1 }, []),
    ]),
  },
  { // A narrow track of light through a small town at night. Tight enough that only a drift gets round at speed.
    id: 'slip', name: 'Slipstream', color: '#35d6ff', zone: { id: 'neon', name: 'Slipstream' }, trial: true, cross: 21, turn: 19, finish: 'The Dynamo', keys: DARK, routes: [],
    sections: track([
      S('Ignition', 175, 19, 0, 15, { town: 1 }, [K(70, 0, 'm')]),
      turn('LR', 64, 53, 13),
      S('Hot Wire', 110, 18, 0, 13, {}, [R(22, 62, -4, 4, 1.1, { neon: 1 })]),
      turn('RLRL', 60, 52),
      S('Pinball Row', 170, 18, 0, 14, { town: 1, market: 1 }, [K(66, 0, 'm'), R(50, 60, -9, -9, 1.1, { neon: 1 })]),
      turn('LR', 64, 54, 13),
      S('The Coil', 110, 18, 0, 12.5, { tunnel: 1 }, [R(20, 65, 0, 0, 1.1, { neon: 1 })]),
      turn('RLR', 64, 50),
      S('Live Rails', 235, 18, 0, 18, { yard: 1 }, [R(25, 75, -8, -8, 1, { neon: 1 }), R(45, 75, 0, 0, 1.1, { neon: 1 }), R(25, 75, 8, 8, 1, { neon: 1 }), K(138, 0, 'm')]),
      turn('LRL', 61, 53, 13),
      S('Spark Gap', 205, 20, 0, 17, {}, [K(62, 0, 'l', 34), PIT(84, 28, 22), R(61, 70, 10, 10, 6.8, { fly: 1, neon: 1 })]),
      turn('RLRL', 60, 53, 13),
      S('Static Pipe', 330, 18, 0, 16, { pipe: 1 }, [R(60, 80, 0, 0, 1, { neon: 1 }), K(195, 0, 's', 6)]),
      turn('LR', 64, 53, 13),
      S('Carousel', 215, 18, 0, 17, { fair: 1 }, [ROLL(12, 105, 1.6, 34), K(128, 0, 's', 8)]),
      turn('RLR', 62, 52, 13.5),
      S('Overload', 250, 24, 0, 18, { hill: 1 }, [K(92, 0, 'xl')]),
      turn('LRLRL', 60, 53, 13),
      S('Short Circuit', 160, 18, 0, 14, { town: 1 }, [K(30, -5, 's'), R(85, 62, 4, 4, 1.1, { neon: 1 })]),
      turn('RL', 64, 54, 13),
      S('The Filament', 110, 18, 0, 12.5, { tunnel: 1 }, [R(20, 65, 4, -4, 1.1, { neon: 1 })]),
      turn('LRLR', 62, 50),
      S('The Dynamo', 360, 18, 0, 23, { stadium: 1 }, [K(45, -8, 'm'), K(45, 8, 'm'), K(160, 0, 'xl')]),
      S('Run Out', 340, 5, 0, 30, { stadium: 1 }, []),
    ]),
  },
];
export const courseOf = id => COURSES.find(c => c.id === id);
/** Halogen as its own race in the main menu, with the rules of the Keg Run. The houses are built for the ramps and rails of the course above, so nothing of it moves: there is only something added. */
export const HALOGEN = { ...structuredClone(COURSES.find(c => c.id === 'city')), id: 'run-city', plain: true, gaps: 1, kerb: true, ease: .015, /* computer riders know the city a little too well */  holes: [{ s: 1158, to: 1168, w: 10, h: 14.5 }, { s: 1462, to: 1482, w: 12, h: 14.5 }, { s: 5131, to: 5511, w: 11, h: 10.4 }] /* through two buildings and the subway, never over them */, from: 20, pace: [120, 157, 153, 171, 159, 143, 160, 149, 147, 160, 159, 162, 157, 171, 178, 161, 164, 134, 138, 159, 150, 159, 151, 169, 139, 159, 178, 160, 163, 160, 162], blurb: 'One long race from the highest roof in the city down to the sea.', good: ['plunger', 'ball'] };
{ // boost pads as on the other maps, three flying rails turned into long blue ones, and a last jump that lands before the line
  const put = (name, ...f) => HALOGEN.sections.find(s => s.name === name).feats.push(...f), rail = (name, s, o) => Object.assign(HALOGEN.sections.find(q => q.name === name).feats.find(f => f.t === 'rail' && f.s === s && f.fly), { fast: 1, neon: 1, ...o });
  put('Penthouse Row', PAD(45, 0, 6), PAD(168, 6), PAD(250, 0, 5)); put('Billboard Drop', PAD(78, 0, 6), PAD(292, 0, 6)); put('The Skybridge', PAD(18, 0, 4), PAD(170, 0, 4)); put('Scaffold Nine', PAD(98, 1), PAD(272, 0, 6)); put('Storm Drain', PAD(45, 0, 5), PAD(285, 0, 5));
  put('Neon Canyon', PAD(38, -6), PAD(148, 0, 5), PAD(312, 0, 5), PAD(540, 4)); put('Static Square', PAD(20, 0, 6), PAD(161, 0, 6), PAD(300, 0, 6)); put('The Flyover', PAD(20, 0, 5), PAD(140, 0, 5), PAD(362, -4)); put('Winter Park', PAD(38, 11), PAD(134, 0, 5), PAD(246, -13), PAD(358, 2, 6));
  put('Blue Line', PAD(22, 2, 5), PAD(225, 0, 4), PAD(362, 0, 5)); put('Brick Row', PAD(18, -4), PAD(138, -1, 5), PAD(298, 0, 5)); put('Container Port', PAD(92, -9), PAD(210, 4), PAD(356, 0, 6)); put('Pier Nine', PAD(165, -9), PAD(165, 9));
  rail('Penthouse Row', 291, { len: 88, p1: -5 }); rail('The Flyover', 171, { len: 125, p1: 1 });
  const E = HALOGEN.sections.find(s => s.name === 'Pier Nine').feats; E.splice(E.findIndex(f => f.t === 'kicker' && f.s === 65), 1); E[E.findIndex(f => f.t === 'kicker')] = K(46, 0, 'l', 20);
}
HALOGEN.to = placed(HALOGEN, 5490);
