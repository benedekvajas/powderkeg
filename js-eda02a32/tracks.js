// The item race tracks. Each one is its own course with its own look. Data only.
import { S, K, R, PIT, DROP, SHELF, ISLE, BIG, ROLL, GULLY, PAD, BOX, sectionStart } from './mountain.js';
import { HALOGEN } from './courses.js';
export { HALOGEN };

const row = s => BOX(s, -9, -3, 3, 9), wide = s => BOX(s, -13, -7, 7, 13);
/** A fast rail that takes over where a high pass ends. */
const FAST = (s, len, p0, p1, h) => R(s, len, p0, p1, h, { fly: 1, fast: 1, neon: 1 });
/** The little ramp at the end of a high pass that throws you onto the rail. */
const LIP = (s, p) => K(s - 12, p, 's', 7);
/** A high pass: up a ramp at the edge, along the top, then a fast rail back down. e: which edge. */
const high = (id, name, sec, s, e, W, len = 250, o = {}) => ({ id, name, kind: 'High pass', w: 3.7, in: sec, at: [[s, e * W * .62, 0], [s + 45, e * (W + 4), 4], [s + 100, e * (W + 11), 9], [s + len - 60, e * (W + 11), 10], [s + len, e * (W + 11), 9.5]], strips: [s + 58, s + 118, s + len - 70], ob: [], drop: 1, ...o });
/** An underground pass: down beside the track, through the hill and out again. */
const under = (id, name, sec, s, e, W, len, o = {}) => ({ id, name, kind: 'Underground', w: 3.9, in: sec, under: 1, at: [[s, e * W * .62, 0], [s + 45, e * (W + 5), -2.5], [s + 88, e * (W + 13), -6.5], [s + len - 88, e * (W + 13), -6.5], [s + len - 42, e * (W + 4), -2.5], [s + len, e * W * .55, 0]], strips: [s + 70, s + 70 + (len - 140) * .33, s + 70 + (len - 140) * .66, s + len - 70], ob: [], ...o });

const key = (o, s = 0) => ({ s, ...o });
export const TRACKS = [
  {
    id: 'bone', name: 'Bone Canyon', blurb: 'A dig site in a red canyon. Ride through the ribs of something enormous.', plain: true, color: '#ff9a4d', zone: { id: 'crown', name: 'Bone Canyon' }, song: 'crown', from: 20,
    pal: { snow: '#fff3e6', ice: '#ffd9a8', rock: '#b4553a', deep: '#5a1f2a' }, tube: { wall: ['#7a4a35', '#93583c', '#6a3d2e', '#a3694a'], floor: '#e9c9a4', glow: '#ffc46b', post: '#5b3a28' },
    keys: [key({ top: '#2b7fb8', hor: '#ffd3a1', fog: '#f0c39c', sun: '#ffe2b0', I: 3.9, hs: '#cfe0f5', hg: '#c98f72', H: 1.25, az: -.8, el: .5, den: .0009, night: 0 }), key({ top: '#3a6fb0', hor: '#ffb478', fog: '#eaa47e', sun: '#ffc987', I: 3.7, hs: '#c4cff0', hg: '#bb7a62', H: 1.3, az: -.7, el: .36, den: .0011, night: 0 }, 7000)],
    sections: [
      S('Dig Site', 300, 16, 0, 20, {}, [row(150), PAD(215, 0, 6)]),
      S('The Rib Cage', 420, 15, 18, 21, { ribs: 1 }, [PAD(60, -7), PAD(60, 7), row(170), PAD(255, 0, 5), K(340, 0, 'm', 14)]),
      S('Tar Flats', 340, 16, -22, 26, {}, [ISLE(110, -8, 5, 'rock'), ISLE(170, 9, 5, 'rock'), PAD(120, 14), PAD(185, -14), wide(270)]),
      S('The Old Mine', 480, 17, -42, 19, {}, [K(110, 5, 'm'), PAD(190, -6), row(290), K(385, -4, 'm')]),
      S('Wishbone', 420, 18, 20, 29, { ridge: 11 }, [PAD(70, -16), PAD(70, 16), BOX(170, -19, -13, 13, 19), K(240, -16, 'm'), K(240, 16, 'm'), PAD(345, 0, 5)]),
      S('The Spine', 560, 18, -10, 20, {}, [LIP(314, 31), FAST(320, 190, 31, 9, 3.4), row(120), PAD(220, -6), K(300, -7, 'm'), PAD(400, -10), BOX(470, -10, -4, 2)]),
      S('Geyser Field', 380, 15, 30, 24, { geysers: 1 }, [ROLL(40, 215, 1.8, 36), wide(60), PAD(300, -8), PAD(300, 8)]),
      S('Worm Hole', 460, 17, -48, 18, {}, [row(90), K(180, -5, 'm'), PAD(265, 5), BOX(380, -8, -2, 4)]),
      S('Skull Drop', 420, 23, 12, 21, { skull: 1 }, [PAD(40, 0, 7), K(118, 0, 'xl', 18), row(330)]),
      S('Fossil Gully', 440, 17, -15, 18, {}, [GULLY(25, 390, 7, 130, 6.5), PAD(60, 0, 5), PAD(190, 0, 5), PAD(320, 0, 5)]),
      S('Rope Bridge', 300, 15, 25, 11, { L: -1, R: -1, trestle: 1 }, [BOX(70, -6, 0, 6), PAD(150, -5, 3.4), PAD(150, 5, 3.4), K(235, 0, 'm')]),
      S('The Boneyard', 560, 18, -20, 22, { bones: 1 }, [LIP(324, -33), FAST(330, 185, -33, -8, 3.4), BOX(110, 0, 5, 10), PAD(200, 8), ISLE(265, 3, 4, 'rock'), PAD(410, 10), row(480)]),
      S('Museum Hall', 320, 15, 22, 14, { tunnel: 1, hall: 1 }, [BOX(80, -8, -3, 3, 8), PAD(170, 0, 5), PAD(250, 0, 5)]),
      S('Tail Whip', 440, 18, -35, 20, {}, [K(90, 6, 'm'), row(200), PAD(270, -8), K(350, 0, 'l')]),
      S('Last Bones', 420, 17, 12, 24, { ribs: 1, stadium: 0 }, [PAD(60, -8), PAD(60, 8), wide(140), K(230, 0, 'l'), PAD(330, 0, 6)]),
      S('Camp', 360, 6, 0, 28, { camp: 1 }, []),
    ],
    routes: [
      under('mine', 'The Old Mine', 'The Old Mine', 60, -1, 19, 380),
      high('spine', 'Along the Spine', 'The Spine', 62, 1, 20, 252),
      under('worm', 'Worm Hole', 'Worm Hole', 40, -1, 18, 380),
      high('yard', 'Over the Bones', 'The Boneyard', 72, -1, 22, 252),
    ],
  },
  {
    id: 'flush', name: 'Flushing Falls', blurb: 'The spa town with the worst plumbing on the mountain. Everything goes down the same toilet, you included.', plain: true, color: '#9dff4a', zone: { id: 'neon', name: 'Flushing Falls' }, song: 'neon', from: 20, words: { big: 'ducks', tree: 'brushes' },
    pal: { snow: '#eef6ff', ice: '#6fdc3a', rock: '#3d5a56', deep: '#4a7a1f' }, tube: { wall: ['#4e7a6a', '#5f8f7c', '#3f6658', '#6fa08c'], floor: '#a8e07a', glow: '#c9ffd8', post: '#2a4038' },
    keys: [key({ top: '#0a0f30', hor: '#4a3f86', fog: '#27304f', sun: '#b9ffd0', I: 1.45, hs: '#5a78b8', hg: '#3a5a4a', H: 1.6, az: .7, el: .7, den: .0014, night: 1 }), key({ top: '#071022', hor: '#2f6a4a', fog: '#1c3f38', sun: '#c6ffb0', I: 1.4, hs: '#4a7a9a', hg: '#3f6a3a', H: 1.6, az: .7, el: .75, den: .0016, night: 1 }, 7000)],
    sections: [
      S('Spa Terrace', 300, 16, 0, 19, { town: 1 }, [row(150), PAD(220, 0, 6)]),
      S('The Duck Pond', 400, 11, 25, 28, { pond: 1, ice: .55 }, [BIG(85, 0), BIG(130, -11), BIG(130, 11), row(175), BIG(225, 5), BIG(225, -17), BIG(280, -6, 3), BIG(280, 16, 3), PAD(105, 6), PAD(250, -12), PAD(340, 0, 6)]),
      S('Soap Suds', 380, 18, -30, 22, { suds: 1 }, [ROLL(35, 235, 1.9, 38), PAD(60, -8), PAD(60, 8), wide(170), K(315, 0, 'l')]),
      S('Backed-Up Alley', 460, 15, 45, 17, { town: 1 }, [row(80), K(150, 5, 'm'), PAD(225, -6), BOX(300, -4, 2, 8), K(380, -4, 'm')]),
      S('Slime Slide', 440, 20, -35, 21, { ice: .85, slime: 1 }, [PAD(80, 9), PAD(170, -9), wide(230), PAD(300, 9), PAD(370, -9)]),
      S('The Overflow', 560, 17, 15, 20, { duct: 1 }, [LIP(314, 31), FAST(320, 190, 31, 9, 3.4), row(110), PAD(215, -7), K(300, -7, 'm'), PAD(395, -10), BOX(470, -10, -4, 2)]),
      S('The Paper Mill', 380, 16, -25, 29, { ridge: 10, rolls: 1 }, [PAD(60, -16), PAD(60, 16), BOX(150, -20, -14, 14, 20), K(235, -15, 'm'), K(235, 15, 'm'), PAD(335, 0, 5)]),
      S('The Big Flush', 340, 22, 10, 18, { flush: 1 }, [row(70), PAD(150, -5), PAD(150, 5), PAD(235, 0, 6)]),
      S('The U-Bend', 420, 15, 40, 14, { tunnel: 1, ubend: 1, glow: '#bfe9ff', wall: ['#dfeaf0', '#c8d9e2', '#dfeaf0', '#b4cad6'], ice: .3 }, [PAD(60, 0, 5), BOX(130, -8, -3, 3, 8), PAD(205, -5), PAD(205, 5), BOX(290, -5, 0, 5), PAD(360, 0, 5)]),
      S('The Outfall', 320, 20, 0, 21, { outfall: 1 }, [K(85, 0, 'l', 44), PIT(107, 28, 22), row(230), PAD(285, 0, 6)]),
      S('Sludge Works', 460, 16, -48, 18, { works: 1 }, [row(90), K(180, -5, 'm'), PAD(265, 5), BOX(380, -8, -2, 4)]),
      S('Golden Falls', 400, 21, 25, 21, { gold: 1 }, [DROP(60, 6), PAD(110, -8), PAD(110, 8), DROP(170, 7), wide(230), K(315, 0, 'l')]),
      S('Tank Farm', 560, 17, -15, 22, { works: 2 }, [LIP(324, -33), FAST(330, 185, -33, -8, 3.4), BOX(110, 0, 5, 10), PAD(200, 8), BIG(262, 3, 2.6), PAD(410, 10), row(480)]),
      S('High Street', 380, 15, 40, 17, { town: 1 }, [row(90), PAD(160, -7), PAD(160, 7), K(230, 0, 'm'), PAD(320, 0, 5)]),
      S('Last Drop', 340, 19, -20, 21, { suds: 1 }, [PAD(50, 0, 6), wide(120), K(210, 0, 'l'), PAD(295, 0, 6)]),
      S('Wash Up', 360, 6, 0, 28, { pond: 2 }, []),
    ],
    routes: [
      under('sewer', 'The Sewer', 'Backed-Up Alley', 55, -1, 17, 370),
      high('duct', 'The Overflow', 'The Overflow', 62, 1, 20, 252),
      under('drain', 'The Main Drain', 'Sludge Works', 40, -1, 18, 380),
      high('tanks', 'Over the Tanks', 'Tank Farm', 72, -1, 22, 252),
    ],
  },
  {
    id: 'fondue', name: 'Mount Fondue', blurb: 'A volcano full of melted cheese. The track goes in at the top and comes out hungry.', plain: true, color: '#ffc62e', zone: { id: 'timber', name: 'Mount Fondue' }, song: 'timber', from: 20, words: { big: 'crackers', tree: 'broccoli', rock: 'bread' },
    pal: { snow: '#fff7dc', ice: '#ffd23a', rock: '#e0952a', deep: '#ff8a1a' }, tube: { wall: ['#f0b83a', '#e6a52a', '#f7c952', '#d9962a'], floor: '#ffe39a', glow: '#ff9a3a', post: '#a8431f' },
    keys: [key({ top: '#33307a', hor: '#ff9a5a', fog: '#d98f6a', sun: '#ffb45a', I: 3.5, hs: '#9a90d0', hg: '#c08a4a', H: 1.35, az: -.7, el: .27, den: .0011, night: .1 }), key({ top: '#241a5a', hor: '#ff6a3a', fog: '#a8503f', sun: '#ff8038', I: 3.4, hs: '#7f78c0', hg: '#b8702a', H: 1.35, az: -.6, el: .17, den: .0013, night: .25 }, 7000)],
    sections: [
      S('Rind Ridge', 300, 17, 0, 18, {}, [row(150), PAD(215, 0, 6)]),
      S('Holey Slope', 420, 18, -25, 24, { holes: 1 }, [PAD(60, -10), PAD(60, 10), wide(150), K(225, -9, 'm'), K(225, 9, 'm'), PAD(320, 0, 6)]),
      S('Cracker Field', 400, 15, 20, 27, { snacks: 1 }, [BIG(80, 4, 2.8), BIG(125, -10, 2.8), BIG(125, 15, 2.8), row(170), BIG(220, 0, 3), BIG(265, 12, 2.8), BIG(265, -14, 2.8), PAD(100, -4), PAD(245, 6), PAD(345, 0, 6)]),
      S('The Cellar', 480, 16, 42, 19, { cellar: 1 }, [K(110, 5, 'm'), PAD(190, -6), row(290), K(385, -4, 'm')]),
      S('Grater Drop', 400, 23, -15, 20, { grater: 1 }, [DROP(70, 7), PAD(120, -8), PAD(120, 8), DROP(185, 8), wide(230), K(292, 0, 'm')]),
      S('Fork Bridge', 560, 17, -20, 20, { forks: 1 }, [LIP(314, 31), FAST(320, 190, 31, 9, 3.4), row(120), PAD(220, -6), K(300, -7, 'm'), PAD(400, -10), BOX(470, -10, -4, 2)]),
      S('Melted Mile', 460, 14, 35, 22, { ice: .8, melt: 1 }, [PAD(60, 0, 6), PAD(140, 10), wide(210), PAD(280, -10), PAD(350, 10)]),
      S('The Slopes of Doom', 360, 21, 0, 22, { cone: 1 }, [row(60), K(150, 0, 'xl', 18), PAD(300, 0, 6)]),
      S('The Crater', 420, 16, -30, 14, { tunnel: 1, crater: 1, glow: '#ff9a2e', wall: ['#c97a1e', '#a85f1c', '#d98a22', '#8f4a1a'] }, [PAD(60, 0, 5), BOX(130, -8, -3, 3, 8), PAD(210, -5), PAD(210, 5), BOX(300, -5, 0, 5), PAD(370, 0, 5)]),
      S('Boil Over', 340, 20, 0, 22, { melt: 1 }, [K(90, 0, 'l', 46), PIT(112, 30, 24), row(240), PAD(300, 0, 6)]),
      S('Lava Tubes', 460, 17, 48, 18, { cellar: 2 }, [row(90), K(180, -5, 'm'), PAD(265, 5), BOX(380, -8, -2, 4)]),
      S('Fondue Gully', 440, 17, -15, 18, { snacks: 1 }, [GULLY(25, 390, 7, 130, 6.5), PAD(60, 0, 5), PAD(190, 0, 5), PAD(320, 0, 5)]),
      S('Breadstick Pass', 560, 18, 20, 22, { sticks: 1 }, [LIP(324, -33), FAST(330, 185, -33, -8, 3.4), BOX(110, 0, 5, 10), PAD(200, 8), BIG(262, 3, 2.6), PAD(410, 10), row(480)]),
      S('The Cheese Board', 420, 18, -35, 21, { holes: 1, snacks: 1 }, [PAD(60, -8), PAD(60, 8), wide(140), K(230, 0, 'l'), PAD(340, 0, 6)]),
      S('Dinner Time', 360, 6, 0, 28, { feast: 1 }, []),
    ],
    routes: [
      under('cellar', 'The Cheese Cellar', 'The Cellar', 60, -1, 19, 380),
      high('fork', 'The Long Fork', 'Fork Bridge', 62, 1, 20, 252),
      under('lava', 'The Lava Tube', 'Lava Tubes', 40, -1, 18, 380),
      high('sticks', 'Over the Breadsticks', 'Breadstick Pass', 72, -1, 22, 252),
    ],
  },
];
for (const t of TRACKS) t.to = t.sections.slice(0, -1).reduce((a, s) => a + s.len, 0);
export const trackOf = id => TRACKS.find(t => t.id === id) || RUNS.find(t => t.id === id) || (id === 'run-hill' ? HILL : id === HALOGEN.id ? HALOGEN : undefined);
/** The race event for a track. */
export const itemRace = t => ({ id: 'item-' + t.id, items: true, course: t.id, type: 'race', zone: t.zone.id, name: t.name, from: t.from, to: t.to, skill: .55, goals: [] });

// ---- Keg Run: three short courses, one for each race ----
// Something to ride every few seconds, side by side with the boost pads: jump and fill the Fuse, or keep low and keep the speed.
const look = (id, o) => { const t = trackOf(id); return { ...o, art: id, plain: true, solid: true, gaps: 1, bends: 1, color: t.color, zone: t.zone, song: t.song, pal: t.pal, tube: t.tube, keys: t.keys, words: t.words, from: 20 }; };
export const RUNS = [
  look('bone', {
    id: 'run-bone', pace: [116, 116, 153, 145, 166, 178, 178, 159, 155, 172, 155, 159, 178, 146, 152, 147, 158, 155, 158, 158, 178, 147, 159, 170, 168, 172, 154, 165, 147, 158, 169, 169, 169, 178], name: 'Bone Canyon', blurb: 'Wide and fast, with the biggest jumps.', good: ['ball', 'plunger'],
    sections: [
      S('Dig Site', 230, 17, 0, 21, {}, [K(105, -8, 'm'), K(105, 8, 'm'), PAD(120, 0, 5)]),
      S('The Rib Cage', 400, 17, 16, 22, { ribs: 1 }, [PAD(45, 0, 5), R(70, 65, -11, -8, 1.1), K(85, 9, 'm'), PAD(200, -11), K(225, 0, 'l', 14), PAD(330, -9), PAD(330, 9)]),
      S('Wishbone', 420, 18, -18, 29, { ridge: 11 }, [K(70, -17, 'm'), R(60, 80, 16, 18, 1.1), PAD(175, 17), K(195, 16, 'm'), R(190, 75, -18, -15, 1.1), PAD(290, -16), K(315, -16, 'm'), PAD(330, 16)]),
      S('Tar Flats', 400, 16, 22, 26, {}, [K(60, -14, 'm'), K(60, 14, 'm'), PAD(75, 0, 6), K(190, 0, 'l', 14), R(185, 75, -17, -13, 1.1), R(185, 75, 17, 13, 1.1), PAD(330, -10), PAD(330, 10)]),
      S('The Spine', 560, 18, -10, 20, {}, [LIP(314, 31), FAST(320, 190, 31, 9, 3.4), K(80, -5, 'm'), PAD(100, 8), K(205, -5, 'l'), R(200, 85, -14, -14, 1.1), PAD(365, -8), R(390, 90, -3, -10, 1.1), PAD(500, 0, 5)]),
      S('Geyser Field', 400, 16, 28, 24, { geysers: 1 }, [ROLL(40, 215, 1.8, 36), R(70, 70, -14, -14, 1.1), R(70, 70, 14, 14, 1.1), PAD(165, 0, 6), K(290, -9, 'm'), K(290, 9, 'm'), PAD(310, 0, 5)]),
      S('Worm Hole', 460, 17, 46, 18, {}, [K(75, 5, 'm'), PAD(170, -6), R(190, 70, 7, 4, 1.1), K(235, -6, 'm'), PAD(330, 5), K(365, 0, 'm')]),
      S('Skull Drop', 420, 23, 10, 21, { skull: 1 }, [PAD(35, 0, 7), K(118, 0, 'xl', 18), R(305, 60, -9, -9, 1.1), PAD(325, 0, 5), R(305, 60, 9, 9, 1.1)]),
      S('Rope Bridge', 320, 15, 25, 12, { L: -1, R: -1, trestle: 1 }, [R(45, 60, 0, 0, 1.1), PAD(125, -6, 3.4), PAD(125, 6, 3.4), K(165, 0, 'm'), PAD(295, 0, 4)]),
      S('The Boneyard', 560, 18, -20, 22, { bones: 1 }, [LIP(324, -33), FAST(330, 185, -33, -8, 3.4), K(70, 8, 'm'), R(60, 75, -4, -4, 1.1), PAD(180, 10), K(215, 9, 'm'), R(300, 80, 4, 9, 1.1), K(415, 10, 'm'), PAD(440, 0, 5)]),
      S('Museum Hall', 340, 15, 22, 15, { tunnel: 1, hall: 1 }, [R(40, 80, 0, 0, 1.1), PAD(60, -7), PAD(60, 7), K(150, -5, 's'), K(150, 5, 's'), R(215, 80, -6, -3, 1.1), PAD(250, 5)]),
      S('Tail Whip', 440, 18, -35, 20, {}, [K(80, 7, 'm'), PAD(95, -7), R(90, 70, -9, -9, 1.1), K(215, -7, 'm'), PAD(230, 8), R(225, 75, 9, 6, 1.1), K(340, 0, 'l', 14)]),
      S('Last Bones', 440, 19, 12, 24, { bones: 1 }, [PAD(55, -9), PAD(55, 9), K(95, -9, 'm'), K(95, 9, 'm'), R(90, 70, 0, 0, 1.2), PAD(215, 0, 6), K(255, 0, 'xl', 18)]),
      S('Camp', 360, 6, 0, 28, { camp: 1, goal: 1 }, []),
    ],
    routes: [high('b-spine', 'Along the Spine', 'The Spine', 62, 1, 20, 252), under('b-worm', 'Worm Hole', 'Worm Hole', 40, -1, 18, 380), high('b-yard', 'Over the Bones', 'The Boneyard', 72, -1, 22, 252)],
  }),
  look('fondue', {
    id: 'run-fondue', pace: [114, 153, 156, 178, 166, 176, 170, 152, 170, 149, 169, 178, 178, 178, 159, 161, 178, 172, 169, 170, 137, 159, 148, 159, 153, 160, 178, 178, 157, 148, 178], name: 'Mount Fondue', blurb: 'Tight and bumpy. Whatever you leave behind you, someone rides into.', good: ['banana', 'salami'],
    sections: [
      S('Rind Ridge', 220, 17, 0, 18, {}, [K(100, 0, 'm', 12), PAD(150, -8), PAD(150, 8)]),
      S('Holey Slope', 420, 18, -25, 24, { holes: 1 }, [PAD(50, 0, 6), K(90, -10, 'm'), K(90, 10, 'm'), R(85, 70, 0, 0, 1.2), PAD(205, -11), PAD(205, 11), K(240, 0, 'l', 14), R(235, 75, -16, -16, 1.1), R(235, 75, 16, 16, 1.1)]),
      S('Grater Drop', 380, 22, -15, 20, { grater: 1 }, [DROP(45, 7), PAD(90, 0, 5), R(105, 60, -9, -9, 1.1), K(120, 8, 'm'), DROP(210, 8), PAD(255, -8), K(280, 5, 'm')]),
      S('Cracker Field', 420, 16, 20, 27, { snacks: 1 }, [K(60, 0, 'm', 12), BIG(130, -17, 2.8), BIG(130, 17, 2.8), R(165, 70, -9, -9, 1.1), R(165, 70, 9, 9, 1.1), BIG(245, 0, 2.8), PAD(250, -11), PAD(250, 11), K(295, -12, 'm'), K(295, 12, 'm')]),
      S('The Cellar', 480, 17, 42, 19, { cellar: 1 }, [K(80, 5, 'm'), PAD(95, -7), R(190, 75, 7, 4, 1.1), K(215, -5, 'm'), PAD(310, 6), K(345, 5, 'm'), PAD(445, 0, 5)]),
      S('Fondue Gully', 420, 17, 15, 18, { snacks: 1 }, [GULLY(20, 380, 7, 130, 6.5), PAD(60, 0, 5), K(110, 0, 's', 9), PAD(200, 0, 5), K(255, 0, 's', 9), PAD(340, 0, 5)]),
      S('Fork Bridge', 560, 18, -20, 20, { forks: 1 }, [LIP(314, 31), FAST(320, 190, 31, 9, 3.4), K(70, -6, 'm'), PAD(110, 7), R(165, 75, -9, -6, 1.1), K(185, 5, 'm'), PAD(290, -8), K(320, -7, 'm'), R(400, 70, -10, -10, 1.1), PAD(440, 0, 5)]),
      S('Melted Mile', 440, 16, 35, 22, { ice: .8, melt: 1 }, [PAD(50, -9), PAD(50, 9), R(80, 90, 0, 0, 1.2), K(90, -11, 'm'), K(90, 11, 'm'), PAD(220, 9), R(240, 90, -10, 6, 1.1), K(355, 0, 'm', 12)]),
      S('The Slopes of Doom', 360, 22, 0, 22, { cone: 1 }, [PAD(50, 0, 6), R(60, 65, -11, -11, 1.1), R(60, 65, 11, 11, 1.1), K(160, 0, 'xl', 18), PAD(310, 0, 6)]),
      S('The Crater', 360, 17, -28, 15, { tunnel: 1, crater: 1, glow: '#ff9a2e', wall: ['#c97a1e', '#a85f1c', '#d98a22', '#8f4a1a'] }, [R(50, 85, -6, -6, 1.1), PAD(70, 5), K(170, 5, 's'), PAD(200, -6), R(230, 80, 6, 4, 1.1), PAD(310, 0, 5)]),
      S('Boil Over', 300, 20, 0, 22, { melt: 1 }, [K(90, 0, 'l', 46), PIT(112, 30, 24), PAD(245, 0, 6)]),
      S('Breadstick Pass', 560, 18, 20, 22, { sticks: 1 }, [LIP(324, -33), FAST(330, 185, -33, -8, 3.4), K(70, 9, 'm'), R(65, 75, -3, -3, 1.1), PAD(185, 9), K(220, 5, 'l'), R(215, 70, 14, 14, 1.1), PAD(395, 9), K(430, 9, 'm')]),
      S('The Cheese Board', 440, 19, -35, 21, { holes: 1, snacks: 1 }, [PAD(50, 0, 6), K(85, -9, 'm'), R(80, 70, 8, 8, 1.1), K(205, 9, 'm'), R(200, 70, -9, -9, 1.1), PAD(300, 0, 6), K(335, 0, 'l', 14)]),
      S('Dinner Time', 360, 6, 0, 28, { feast: 1, goal: 1 }, []),
    ],
    routes: [under('b-cellar', 'The Cheese Cellar', 'The Cellar', 60, -1, 19, 380), high('b-fork', 'The Long Fork', 'Fork Bridge', 62, 1, 20, 252), high('b-sticks', 'Over the Breadsticks', 'Breadstick Pass', 72, -1, 22, 252)],
  }),
  look('flush', {
    id: 'run-flush', pace: [116, 153, 145, 155, 142, 169, 178, 156, 158, 178, 159, 161, 178, 169, 170, 161, 178, 159, 163, 178, 178, 169, 169, 161, 158, 169, 178, 170, 159, 178], name: 'Flushing Falls', blurb: 'The final. Tunnels, bathtubs and a jump down the biggest drain in the world. Counts double.', good: ['loo', 'banana'],
    sections: [
      S('Spa Terrace', 230, 17, 0, 19, { town: 1 }, [K(105, -6, 'm'), PAD(120, 6), PAD(180, 0, 5)]),
      S('The Duck Pond', 420, 15, 25, 28, { pond: 1, ice: .55 }, [K(60, -13, 'm'), K(60, 13, 'm'), PAD(70, 0, 6), BIG(125, 0, 3), R(175, 75, 0, 0, 1.2), BIG(205, -15, 3), BIG(205, 15, 3), PAD(270, -9), PAD(270, 9), K(305, 0, 'l', 14)]),
      S('Backed-Up Alley', 460, 16, 40, 17, { town: 1 }, [R(40, 70, -8, -8, 1.1), K(70, 5, 'm'), PAD(150, -6), K(195, 6, 'm'), R(210, 75, -7, -4, 1.1), PAD(300, 6), K(355, 0, 'm', 11)]),
      S('Soap Suds', 400, 18, -5, 22, { suds: 1 }, [ROLL(35, 215, 1.9, 38), PAD(60, -8), PAD(60, 8), R(80, 80, 0, 0, 1.2), R(180, 70, -12, -12, 1.1), R(180, 70, 12, 12, 1.1), K(290, 0, 'l', 14)]),
      S('Slime Slide', 420, 20, -30, 21, { ice: .8, slime: 1 }, [PAD(50, 8), K(75, -7, 'm'), PAD(165, -9), K(195, 8, 'm'), PAD(280, 9), R(275, 75, -9, -6, 1.1), PAD(375, -6)]),
      S('The Overflow', 560, 18, 15, 20, { duct: 1 }, [LIP(314, 31), FAST(320, 190, 31, 9, 3.4), K(80, -7, 'm'), PAD(120, 6), R(170, 75, -9, -5, 1.1), K(200, 6, 'm'), PAD(290, -9), K(325, -7, 'm'), R(410, 75, -10, -8, 1.1), PAD(440, 1, 5)]),
      S('The Outfall', 330, 21, 0, 21, { outfall: 1 }, [PAD(40, 0, 6), K(95, 0, 'l', 44), PIT(117, 28, 22), R(235, 60, -9, -9, 1.1), R(235, 60, 9, 9, 1.1), PAD(260, 0, 5)]),
      S('The U-Bend', 380, 16, 38, 14, { tunnel: 1, ubend: 1, glow: '#bfe9ff', wall: ['#dfeaf0', '#c8d9e2', '#dfeaf0', '#b4cad6'], ice: .3 }, [PAD(50, 0, 5), R(80, 90, -5, -5, 1.1), K(105, 5, 's'), PAD(190, -5), R(215, 85, 5, 3, 1.1), K(245, -5, 's'), PAD(330, 0, 5)]),
      S('The Paper Mill', 400, 17, -25, 29, { ridge: 10, rolls: 1 }, [K(70, 16, 'm'), R(60, 80, -16, -18, 1.1), PAD(175, -16), K(200, -16, 'm'), R(195, 75, 17, 15, 1.1), PAD(300, 16), K(325, 16, 'm'), PAD(330, -16)]),
      S('Golden Falls', 400, 22, 25, 21, { gold: 1 }, [DROP(45, 6), PAD(95, 0, 6), K(130, -8, 'm'), K(130, 8, 'm'), DROP(235, 7), R(255, 70, -8, -8, 1.1), R(255, 70, 8, 8, 1.1), PAD(345, 0, 6)]),
      S('Tank Farm', 560, 18, -15, 22, { works: 2 }, [LIP(324, -33), FAST(330, 185, -33, -8, 3.4), K(75, 7, 'm'), PAD(90, -5), R(180, 80, 2, 8, 1.1), K(205, 14, 'm'), PAD(310, 4), K(335, 8, 'm'), PAD(450, 8)]),
      S('High Street', 400, 16, 40, 17, { town: 1 }, [R(45, 75, -6, -6, 1.1), PAD(60, 6), K(80, 6, 'm'), PAD(190, -6), K(215, -5, 'm'), R(205, 80, 8, 5, 1.1), K(330, 0, 'm', 11)]),
      S('The Big Flush', 330, 22, 10, 19, { flush: 1 }, [PAD(45, -6), PAD(45, 6), R(65, 60, 0, 0, 1.2), PAD(170, 0, 6), K(215, 0, 'l', 16)]),
      S('Wash Up', 360, 6, 0, 28, { pond: 2, goal: 1 }, []),
    ],
    routes: [under('b-sewer', 'The Sewer', 'Backed-Up Alley', 55, -1, 17, 370), high('b-duct', 'The Overflow', 'The Overflow', 62, 1, 20, 252), high('b-tanks', 'Over the Tanks', 'Tank Farm', 72, -1, 22, 252)],
  }),
];
/** Where the tutorial is ridden: ramps, a rail and kegs, the first ramp with kegs straight ahead and the others in a zigzag. */
export const HILL = look('bone', {
  id: 'run-hill', pace: [112, 126, 130, 130], name: 'Practice Hill', blurb: '', good: [],
  sections: [S('Practice Hill', 900, 20, 0, 21, {}, [{ ...K(130, 0, 'm', 13), bend: 0 }, { ...K(290, 0, 'l', 15), bend: 1 }, R(450, 70, -8, -8, 1.1), K(455, 7, 'm'), { ...K(600, 0, 'l', 15), bend: -1 }, R(760, 80, 8, 8, 1.1), R(760, 80, -8, -8, 1.1)]), S('Lodge', 420, 24, 0, 16, { camp: 1, goal: 1 }, [])],
  routes: [],
});
export const runOf = id => RUNS.find(t => t.id === id);
for (const t of [...RUNS, HILL]) t.to = sectionStart(t, t.sections.find(s => s.goal).name); // the line is where the last slope ends
