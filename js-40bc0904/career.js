// Riders, events, upgrades, unlocks and the save file. Pure data plus a little bookkeeping.
import { fmtTime, fmtNum } from './util.js';
import * as M from './mountain.js';
import { courseOf } from './courses.js';
import { squeeze, unsqueeze } from './modes.js';

export const RIDERS = [
  { id: 'rika', name: 'Rika', full: 'Rika Storm', from: 'Sapporo', bio: 'Learned to ride on the roof of a noodle shop. Lands first, explains later.', stats: { speed: 5, edge: 6, air: 5, spin: 7, guts: 5 }, sig: 0, look: { jacket: '#ff4b1f', pants: '#14324a', accent: '#ffd23d', hat: '#14324a', skin: '#f0c09a', hair: '#1d1a22', head: 'buns', lens: '#35d6ff', cut: 'yoke', emblem: 'bowl', slim: 1, boots: '#f3e6c4' } },
  { id: 'dez', name: 'Dez', full: 'Dez Moreau', from: 'Marseille', bio: 'Former courier. Treats every slope like the last delivery of the day.', stats: { speed: 7, edge: 6, air: 4, spin: 5, guts: 5 }, sig: 3, look: { jacket: '#1fa7a0', pants: '#e9e3d2', accent: '#ff6a3c', hat: '#ff6a3c', skin: '#8a5a3c', hair: '#19130f', head: 'cap', lens: '#ffd23d', cut: 'block', emblem: 'arrow', trim: '#ffd23d', boots: '#3a2a20' } },
  { id: 'moose', name: 'Moose', full: 'Moose Halvorsen', from: 'Tromsø', bio: 'Two metres tall, never knocked over twice by the same person.', stats: { speed: 6, edge: 4, air: 5, spin: 4, guts: 9 }, sig: 2, look: { manner: 'proud', jacket: '#c8322b', pants: '#3a3f47', accent: '#e8e2d0', hat: '#e8e2d0', skin: '#f2c7a6', hair: '#b5652a', head: 'pom', beard: 1, big: 1.16, lens: '#9be15d', cut: 'plaid', emblem: 'antlers', boots: '#6b4a2e', gloves: '#8a5a34' } },
  { id: 'juno', name: 'Juno', full: 'Juno Vale', from: 'Reykjavik', bio: 'Plays drums at night, rides to the same tempo in the morning.', stats: { speed: 5, edge: 5, air: 8, spin: 6, guts: 4 }, sig: 4, look: { manner: 'wave', jacket: '#f4f0e6', pants: '#a3204b', accent: '#17c3a6', hat: '#17c3a6', skin: '#f3cdb0', hair: '#a63d1e', head: 'beanie', long: 1, lens: '#ff4f8b', cut: 'drum', emblem: 'drum', trim: '#a3204b', slim: 1, ink: '#a3204b', boots: '#2b2430' } },
  { id: 'kofi', name: 'Kofi', full: 'Kofi Blaze', from: 'Accra', bio: 'Saw snow for the first time at nineteen. Has not looked back uphill since.', stats: { speed: 6, edge: 5, air: 6, spin: 8, guts: 3 }, sig: 5, need: 3, look: { manner: 'point', jacket: '#ffc21a', pants: '#1c5a3a', accent: '#d8262c', hat: '#d8262c', skin: '#7a4d35', hair: '#f2f2f2', head: 'mohawk', lens: '#ffffff', cut: 'zig', emblem: 'sun', ink: '#1c5a3a', boots: '#f2f2f2', gloves: '#d8262c' } },
  { id: 'ada', name: 'Ada', full: 'Ada Voss', from: 'Innsbruck', bio: 'Downhill champion, bored of gates. Holds the peak-to-base record.', stats: { speed: 9, edge: 7, air: 4, spin: 4, guts: 5 }, sig: 1, need: 9, look: { manner: 'proud', jacket: '#23272e', pants: '#23272e', accent: '#3fe0ff', hat: '#eef3f7', skin: '#f5d3bb', hair: '#e7d28f', head: 'helmet', lens: '#ff5a1f', cut: 'race', emblem: 'peak', slim: 1, boots: '#dfe8ee', frame: '#eef3f7' } },
];

export const EVENTS = [
  { id: 'n-race', zone: 'neon', type: 'race', name: 'Last Call', from: M.Z2 + 30, to: M.FINISH, blurb: 'Six riders, rooftops to stadium. The town is watching.', skill: .2 },
  { id: 'n-jam', zone: 'neon', type: 'trick', name: 'Lantern Jam', from: M.X(6350), to: M.X(7650), blurb: 'Down the arcade, through the light tunnel and into a park full of lanterns.', goals: [8000, 22000, 50000] },
  { id: 'n-pipe', zone: 'neon', type: 'trick', name: 'Megawatt Pipe', from: M.X(7660) - 5, to: M.X(8375), blurb: 'Wall to wall under the floodlights.', goals: [8000, 18000, 38000] },
  { id: 't-race', zone: 'timber', type: 'race', name: 'Burn Line', from: M.Z1 + 20, to: M.Z2 - 50, blurb: 'Log rails, two switchbacks and a river with no bridge.', skill: .5 },
  { id: 't-jam', zone: 'timber', type: 'trick', name: 'Bowl Session', from: M.X(4315), to: M.X(5690), blurb: 'The Hollow, the river and Fire Road into Timber Bowl. Doubles welcome.', goals: [12000, 35000, 80000] },
  { id: 't-air', zone: 'timber', type: 'air', name: 'River Gap', from: M.X(4570), to: M.X(4910), blurb: 'One jump, one trick. Make it count.', goals: [1500, 3200, 5500] },
  { id: 'c-race', zone: 'crown', type: 'race', name: 'First Light', from: 20, to: M.Z1 - 20, blurb: 'Ridge, ice and crevasses. No nets where it matters.', skill: .7 },
  { id: 'c-jam', zone: 'crown', type: 'trick', name: 'Glacier Session', from: M.X(1165), to: M.X(2499), blurb: 'Serac lines, the natural pipe and off the cornice.', goals: [14000, 34000, 68000] },
  { id: 'c-slide', zone: 'crown', type: 'slide', name: 'Avalanche', from: M.X(420), to: M.Z1 - 20, blurb: 'The cornice went. Stay ahead of it.', goals: [164, 150, 138] },
  { id: 'all', zone: 'all', type: 'race', name: 'Peak to Base', from: 20, to: M.FINISH, blurb: 'The whole mountain in one breath.', skill: .82 },
];
// The city, the two experiments and the game modes. Positions are metres on the course without its corners, `placed` puts them where they are now.
const on = (course, e) => { const c = courseOf(course); if (!c && course !== 'mountain') return; EVENTS.push({ zone: course, goals: [], ...e, course: c ? course : undefined, from: M.placed(c, e.from), to: e.to ? M.placed(c, e.to) : M.sectionStart(c, c.finish) + 300 }); };
on('city', { id: 'x-race', type: 'race', name: 'Blackout', from: 20, to: 5490, skill: .35, blurb: 'The whole city goes dark. Six riders bring the lights back, from the highest roof to the sea.' });
on('city', { id: 'x-roof', type: 'trick', name: 'Rooftop Session', from: 20, to: 1190, goals: [10000, 26000, 56000], blurb: 'Roof to roof, nothing in between.' });
on('city', { id: 'x-pipe', type: 'trick', name: 'Storm Drain', from: 1530, to: 1965, goals: [6000, 15000, 32000], blurb: "The city's biggest pipe, and it is frozen." });
on('city', { id: 'x-neon', type: 'race', name: 'Neon Canyon', from: 1980, to: 3440, skill: .55, need: 2, blurb: 'Six riders between the signs, all the way to the flyover.' });
on('city', { id: 'x-park', type: 'trick', name: 'Winter Park', from: 3460, to: 4300, goals: [9000, 25000, 55000], need: 2, blurb: 'Big firs, small lights, soft landings.' });
on('city', { id: 'x-air', type: 'air', name: 'Billboard Drop', from: 565, to: 870, goals: [1800, 3800, 6500], need: 3, blurb: 'One jump off the biggest sign in town.' });
on('cinder', { id: 'e-cinder', group: 'lab', type: 'race', rule: 'powers', name: 'Cinder Run', from: 20, skill: .5, blurb: 'Faster from the first metre, and the Fuse pays for abilities. Six riders who use them too.', rules: 'You ride faster than usual all the time. The Fuse no longer gives speed: a third of it pays for one ability, and with a full Fuse the next one is the big version.' });
on('slip', { id: 'e-slip', group: 'lab', type: 'race', rule: 'burst', name: 'Slipstream', from: 20, skill: .5, blurb: 'Thirty-four tight corners. Fill the Fuse, light it, and hold on until it is spent.', rules: 'The Fuse waits until it is full. Then one press sets off a boost that runs until it is spent. Drifts fill the Fuse twice as fast, and tricks during a boost make it last longer.' });
on('mountain', { id: 'm-spark', group: 'modes', type: 'spark', name: 'Last Spark', from: 20, to: 14360, goals: [1800, 4000, 8000], blurb: 'Forty seconds on the clock. Tricks buy more.', rules: 'The clock burns down. Every combo you bank buys time, the bigger the better. Arches give more, embers a little, and a fall costs three seconds. A lit Fuse halves the burn. How far do you get?' });
on('city', { id: 'm-knock', group: 'modes', type: 'knock', name: 'Knockout', from: 20, to: 5490, blurb: 'Six riders. When the bell rings, the last one is out.', rules: 'A bell rings every twenty seconds or so, and whoever is last at that moment is out. The bells come faster and faster until one rider is left.' });
on('mountain', { id: 'm-keg', group: 'modes', type: 'keg', name: 'Powder Keg', from: 4640, to: 14360, blurb: 'One keg, a burning fuse, and nobody wants it.', rules: 'Whoever holds the keg when it goes off is out. Touch another rider to pass it on, or shove them from further away. The holder rides faster and boosts for free. The next keg falls on whoever is last.' });
{ const s = M.sectionStart(courseOf('slip'), 'Overload') - 88; on('slip', { id: 'm-copy', group: 'modes', type: 'copy', name: 'Copycat', from: s, to: s + 333, blurb: 'One big ramp. Beat the trick, or take a letter.', rules: 'One rider sets a trick, the other has to score more on the same ramp. Fail, and you take a letter. Spell KEG and you are done. Three rivals, each better than the last.' }); }
on('cinder', { id: 'm-gates', group: 'modes', type: 'gates', name: 'Gate Rush', from: 20, to: 3200, goals: [114, 101, 90], blurb: 'A slalom against the clock, and against yourself.', rules: 'Ride between the poles. A missed gate costs two seconds, and a clean row fills the Fuse faster and faster. The blue rider is the gold run, and later your own best one.' });
// Trick school: one skill at a time. `ok(sim, event)` ticks a step off; {names} become button prompts.
const grabName = /Indy|Mute|Method|Stalefish|Rocket|Nosegrab|Crail|Tailgrab|Roast Beef|Seatbelt|Double Grab/, railName = /50-50|slide|press|Grind/;
export const SCHOOL = { id: 'school', type: 'school', zone: 'neon', name: 'Trick school', from: M.X(6925), to: M.X(7262), goals: [] };
export const LESSONS = [
  { t: 'Carve', d: 'Push {lr} and hold it. Upright the edge bites and you turn tight. Tucked with {up} you are faster, but you hardly turn.', ok: S => S.mode === 'ground' && S.carve > .75 && S.speed > 14 && S.slide < .4 },
  { t: 'Slash', d: 'Too fast for the corner? Hold {down} together with {lr}. The board slides sideways and throws up a wall of snow.', ok: S => S.mode === 'ground' && S.input.pitch < -.4 && Math.abs(S.input.steer) > .5 && S.slide > .5 },
  { t: 'Drift', d: 'Hold {drift} and push {lr} to get round any corner, however fast. Let go once you are round: the longer you held it, the harder it throws you out of the corner.', ok: S => S.mode === 'ground' && S.drift > .8 && Math.abs(S.input.steer) > .5 && S.slip > 5 },
  { t: 'Jump', d: 'Hold {jump} on the way up a ramp. Let go right at the lip for a perfect pop.', ok: (S, e) => e.type === 'takeoff' && e.charge > .25 },
  { t: 'Spin', d: 'In the air, push {lr}. Let go before you land. Hold {drift} as well and you steer the flight instead of spinning.', ok: (S, e) => e.type === 'trick' && /\d{3}/.test(e.name) },
  { t: 'Grab', d: 'In the air, hold {grabs}. Every direction is another grab. Let go before you land.', ok: (S, e) => e.type === 'trick' && grabName.test(e.name) },
  { t: 'Spin and grab', d: 'Same jump, both at once: {lr} and {g1}. It scores as one bigger trick.', ok: (S, e) => e.type === 'trick' && /\d{3}/.test(e.name) && grabName.test(e.name) },
  { t: 'Get on a rail', d: 'Line up with a glowing rail. Hold {jump}, let go just before it starts, and come down on top.', ok: (S, e) => e.type === 'rail' },
  { t: 'Balance', d: 'On the rail, watch the needle over your head. It tips to one side: push {lr} to the other. Stay on for a second and a half.', ok: S => S.mode === 'rail' && S.railT > 1.5 },
  { t: 'Boardslide', d: 'Jump at a rail and push {lr} for a moment, a quarter turn. Come down with the board across it.', ok: (S, e) => e.type === 'rail' && S.railStyle === 'Boardslide' },
  { t: 'Switch grinds', d: 'On a rail, use {grabs} to change the grind. Every new one is an extra trick in the combo.', ok: (S, e) => e.type === 'grind' },
  { t: 'Butter', d: 'After a landing, hold {g1} on the snow. It keeps the combo alive until the next jump. Balance with {lr}: the longer you hold, the harder it gets.', ok: (S, e) => e.type === 'trick' && /Butter/.test(e.name) },
  { t: 'Revert', d: 'Tap {drift} the moment you land. The board swings round and the combo lives on until the next jump or rail.', ok: (S, e) => e.type === 'revert' },
  { t: 'Link three', d: 'Do three tricks without the yellow timer running out. Revert or butter after each landing.', ok: S => S.combo.items.length >= 3 },
  { t: 'Bank it', d: 'Now ride straight. When the timer ends, the combo pays out. A crash would have lost it.', ok: (S, e) => e.type === 'bank' },
  { t: 'Light the Fuse', d: 'Tricks, drifts and clean corners fill the bar at the bottom left. Fill it to the end.', ok: S => S.od > 0 },
  { t: 'Signature trick', d: 'On a big jump, hold {boost} and {g1} together until the trick finishes.', ok: (S, e) => e.type === 'super' },
];
// The first step of the roguelike mode: one race that tests spending the Fuse on abilities. Not part of the career.
export const SHORT = { id: 'short', short: true, type: 'race', zone: 'neon', name: 'Short Fuse', from: M.Z2 + 30, to: M.FINISH, skill: .3, goals: [] };
export const NEED = { neon: 0, timber: 2, crown: 5, all: 9, mountain: 0, city: 0, cinder: 0, slip: 0 }; // medals of any colour that open each area
export const PLACE = { neon: 'Neonfall', timber: 'Ember Timber', crown: 'The Crown', all: 'Top to bottom', mountain: 'Powderkeg Peak', city: 'Halogen', cinder: 'Cinder Run', slip: 'Slipstream' };
/** The name of the map something is ridden on: one name for one map, wherever it shows up. The mountain is one map with three areas. */
export const mapOf = e => { const area = !e.course && ['neon', 'timber', 'crown'].includes(e.zone) && PLACE[e.zone]; return e.items || e.brown ? e.name : e.course ? PLACE[e.zone] : `${PLACE.mountain}${area ? `, ${e.type === 'free' ? 'from ' : ''}${area}` : ''}`; };
/** Medals it takes to ride this event. */
export const needOf = e => Math.max(NEED[e.zone] || 0, e.need || 0);
export const eventOf = id => EVENTS.find(e => e.id === id);
export const TYPE = { race: 'Race', item: 'Item race', trick: 'Trick contest', air: 'Big air', slide: 'Survival', free: 'Freeride', school: 'Trick school', spark: 'Last Spark', knock: 'Knockout', keg: 'Powder Keg', copy: 'Copycat', gates: 'Gate Rush' };
export const COLOR = { race: '#ff8a3c', item: '#ffb52e', trick: '#ffe14d', air: '#6fd0ff', slide: '#ff7cc4', spark: '#ff6a2e', knock: '#ff4f5e', keg: '#ffb52e', copy: '#b58cff', gates: '#4fc3ff' };
/** What you have to do, in one line. */
export const HOW = { race: 'Finish in the top three', item: 'No tricks. Ride through the boxes and use what is inside', trick: 'Score points with tricks before the finish', air: 'One jump. Land the biggest trick you can', slide: 'Reach the finish before the avalanche reaches you',
  spark: 'Keep the clock alive. Every metre counts', knock: 'Do not be last when the bell rings', keg: 'Do not hold the keg when it goes off', copy: 'Beat every trick, or take a letter', gates: 'Through every gate, as fast as you can' };
const BY_PLACE = ['race', 'knock', 'keg', 'copy'], BY_TIME = ['slide', 'gates'];
export const byPlace = e => BY_PLACE.includes(e.type), byTime = e => BY_TIME.includes(e.type);
/** A goal or a result of this event, in words. */
export const valueText = (e, x) => byTime(e) || e.type === 'race' ? fmtTime(x) : fmtNum(x) + (e.type === 'spark' ? ' m' : '');
export const goalText = e => byPlace(e) ? 'Finish in the top three' : byTime(e) ? `Gold under ${fmtTime(e.goals[2])}` : `Gold at ${valueText(e, e.goals[2])}`;
export const medalFor = (e, r) => byPlace(e) ? (r.place <= 3 ? 4 - r.place : 0) : e.type === 'slide' ? (r.caught ? 0 : e.goals.filter(g => r.time <= g).length || 1) : e.type === 'gates' ? e.goals.filter(g => r.time <= g).length : e.goals.filter(g => r.score >= g).length;
export const PRIZE = [150, 600, 1100, 2000];
export const UPS = [['speed', 'Speed', 'Higher top speed'], ['edge', 'Edge', 'Tighter carves, more grip on ice'], ['air', 'Pop', 'Bigger ollies'], ['spin', 'Spin', 'Faster rotation'], ['guts', 'Guts', 'Forgiving landings']];
export const upCost = lvl => 500 + lvl * 450;

const KEY = 'powderkeg-save-1';
const fresh = () => ({ cash: 0, medals: {}, best: {}, ups: {}, rider: 'rika', fails: {}, kit: ['ball', 'shove'], routes: {}, mood: {}, run: null, runs: null, items: {}, course: 3, tape: null, opt: { quality: 'auto', music: .2, sfx: .2, soft: 1, shake: 1, pad: 'ps', fps: 0, res: 'auto', target: 60, blur: 1, rumble: 1, dead: .16, curve: 1, flip: 0, help: 0, cam: 1, lens: 1, unit: 'km', keys: {}, pads: {} }, seen: {} });
export const save = fresh();
export function load() { try { const x = JSON.parse((localStorage.getItem(KEY) || 'null').replaceAll('zsofi', 'juno')); if (x) { if (x.course !== 3) for (const id of ['n-race', 't-race', 'c-race', 'c-slide', 'all']) delete x.best?.[id]; /* the tracks changed, old times no longer compare */ Object.assign(save, fresh(), x, { course: 3 }); const o = x.opt || {}, old = !o.soft && o.music === .7 && o.sfx === .8; /* the start volumes until 24 December: whoever never touched them gets the new ones */ save.opt = { ...fresh().opt, ...o, ...(old ? { music: .2, sfx: .2 } : {}), soft: 1 }; } } catch { /* private window: play without a save */ } return save; }
export function store() { try { localStorage.setItem(KEY, JSON.stringify(save)); return true; } catch { return false; } }
export function wipe() { const o = save.opt; Object.assign(save, fresh()); save.opt = o; store(); }
export const medalCount = () => Object.values(save.medals).filter(x => x > 0).length;
export const riderStats = r => { const u = save.ups[r.id] || {}, o = {}; for (const k in r.stats) o[k] = Math.min(10, r.stats[k] + (u[k] || 0)); return o; };
/** The player's best Gate Rush, to race against. */
export const keepTape = t => { save.tape = { ...t, keys: squeeze(t.keys) }; };
export const bestTape = () => save.tape?.keys ? { ...save.tape, keys: unsqueeze(save.tape.keys) } : null;
