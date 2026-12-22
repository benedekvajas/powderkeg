// Riders, events, upgrades, unlocks and the save file. Pure data plus a little bookkeeping.
import { fmtTime, fmtNum } from './util.js';
import * as M from './mountain.js';

export const RIDERS = [
  { id: 'rika', name: 'Rika', full: 'Rika Storm', from: 'Sapporo', bio: 'Learned to ride on the roof of a noodle shop. Lands first, explains later.', stats: { speed: 5, edge: 6, air: 5, spin: 7, guts: 5 }, sig: 0, look: { jacket: '#ff4b1f', pants: '#14324a', accent: '#ffd23d', hat: '#14324a', skin: '#f0c09a', hair: '#1d1a22', head: 'buns', lens: '#35d6ff', cut: 'yoke', emblem: 'bowl', slim: 1, boots: '#f3e6c4' } },
  { id: 'dez', name: 'Dez', full: 'Dez Moreau', from: 'Marseille', bio: 'Former courier. Treats every slope like the last delivery of the day.', stats: { speed: 7, edge: 6, air: 4, spin: 5, guts: 5 }, sig: 3, look: { jacket: '#1fa7a0', pants: '#e9e3d2', accent: '#ff6a3c', hat: '#ff6a3c', skin: '#8a5a3c', hair: '#19130f', head: 'cap', lens: '#ffd23d', cut: 'block', emblem: 'arrow', trim: '#ffd23d', boots: '#3a2a20' } },
  { id: 'moose', name: 'Moose', full: 'Moose Halvorsen', from: 'Tromsø', bio: 'Two metres tall, never knocked over twice by the same person.', stats: { speed: 6, edge: 4, air: 5, spin: 4, guts: 9 }, sig: 2, look: { jacket: '#c8322b', pants: '#3a3f47', accent: '#e8e2d0', hat: '#e8e2d0', skin: '#f2c7a6', hair: '#b5652a', head: 'pom', beard: 1, big: 1.16, lens: '#9be15d', cut: 'plaid', emblem: 'antlers', boots: '#6b4a2e', gloves: '#8a5a34' } },
  { id: 'zsofi', name: 'Zsófi', full: 'Zsófi Varga', from: 'Budapest', bio: 'Plays drums at night, rides to the same tempo in the morning.', stats: { speed: 5, edge: 5, air: 8, spin: 6, guts: 4 }, sig: 4, look: { jacket: '#f4f0e6', pants: '#a3204b', accent: '#17c3a6', hat: '#17c3a6', skin: '#f3cdb0', hair: '#a63d1e', head: 'beanie', long: 1, lens: '#ff4f8b', cut: 'drum', emblem: 'drum', trim: '#a3204b', slim: 1, ink: '#a3204b', boots: '#2b2430' } },
  { id: 'kofi', name: 'Kofi', full: 'Kofi Blaze', from: 'Accra', bio: 'Saw snow for the first time at nineteen. Has not looked back uphill since.', stats: { speed: 6, edge: 5, air: 6, spin: 8, guts: 3 }, sig: 5, need: 3, look: { jacket: '#ffc21a', pants: '#1c5a3a', accent: '#d8262c', hat: '#d8262c', skin: '#5b3826', hair: '#f2f2f2', head: 'mohawk', lens: '#ffffff', cut: 'zig', emblem: 'sun', ink: '#1c5a3a', boots: '#f2f2f2', gloves: '#d8262c' } },
  { id: 'ada', name: 'Ada', full: 'Ada Voss', from: 'Innsbruck', bio: 'Downhill champion, bored of gates. Holds the peak-to-base record.', stats: { speed: 9, edge: 7, air: 4, spin: 4, guts: 5 }, sig: 1, need: 9, look: { jacket: '#23272e', pants: '#23272e', accent: '#3fe0ff', hat: '#eef3f7', skin: '#f5d3bb', hair: '#e7d28f', head: 'helmet', lens: '#ff5a1f', cut: 'race', emblem: 'peak', slim: 1, boots: '#dfe8ee', frame: '#eef3f7' } },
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
  { id: 'c-slide', zone: 'crown', type: 'slide', name: 'Avalanche', from: M.X(420), to: M.Z1 - 20, blurb: 'The cornice went. Stay ahead of it.', goals: [142, 126, 113] },
  { id: 'all', zone: 'all', type: 'race', name: 'Peak to Base', from: 20, to: M.FINISH, blurb: 'The whole mountain in one breath.', skill: .82 },
];
// Trick school: one skill at a time. `ok(sim, event)` ticks a step off; {names} become button prompts.
const grabName = /Indy|Mute|Method|Stalefish|Rocket|Nosegrab|Crail|Tailgrab|Roast Beef|Seatbelt|Double Grab/, railName = /50-50|slide|press|Grind/;
export const SCHOOL = { id: 'school', type: 'school', zone: 'neon', name: 'Trick school', from: M.X(6925), to: M.X(7262), goals: [] };
export const LESSONS = [
  { t: 'Jump', d: 'Hold {jump} on the way up a ramp. Let go right at the lip for a perfect pop.', ok: (S, e) => e.type === 'takeoff' && e.charge > .25 },
  { t: 'Spin', d: 'In the air, push {lr}. Let go before you land.', ok: (S, e) => e.type === 'trick' && /\d{3}/.test(e.name) },
  { t: 'Grab', d: 'In the air, hold {g1}, {g2}, {g4} or {g8}. Let go before you land.', ok: (S, e) => e.type === 'trick' && grabName.test(e.name) },
  { t: 'Spin and grab', d: 'Same jump, both at once: {lr} with {g1}. It scores as one bigger trick.', ok: (S, e) => e.type === 'trick' && /\d{3}/.test(e.name) && grabName.test(e.name) },
  { t: 'Get on a rail', d: 'Line up with a glowing rail. Hold {jump}, let go just before it starts, and come down on top.', ok: (S, e) => e.type === 'rail' },
  { t: 'Balance', d: 'On the rail, watch the needle over your head. It tips to one side: push {lr} to the other. Stay on for a second and a half.', ok: S => S.mode === 'rail' && S.railT > 1.5 },
  { t: 'Switch grinds', d: 'On a rail, press {g1}, {g2}, {g4} or {g8} to change the grind. Every new one is an extra trick in the combo.', ok: (S, e) => e.type === 'grind' },
  { t: 'Butter', d: 'After a landing, hold {g1} on the snow. It keeps the combo alive until the next jump. Balance with {lr}: the longer you hold, the harder it gets.', ok: (S, e) => e.type === 'trick' && /Butter/.test(e.name) },
  { t: 'Link three', d: 'Do three tricks without the yellow timer running out. Butter after each landing.', ok: S => S.combo.items.length >= 3 },
  { t: 'Bank it', d: 'Now ride straight. When the timer ends, the combo pays out. A crash would have lost it.', ok: (S, e) => e.type === 'bank' },
  { t: 'Light the Fuse', d: 'Tricks fill the bar at the bottom left. Fill it to the end.', ok: S => S.od > 0 },
  { t: 'Signature trick', d: 'On a big jump, hold {boost} and {g1} together until the trick finishes.', ok: (S, e) => e.type === 'super' },
];
// The first step of the roguelike mode: one race that tests spending the Fuse on abilities. Not part of the career.
export const SHORT = { id: 'short', short: true, type: 'race', zone: 'neon', name: 'Short Fuse', from: M.Z2 + 30, to: M.FINISH, skill: .3, goals: [] };
export const NEED = { neon: 0, timber: 2, crown: 5, all: 9 }; // medals of any colour that open each area
export const PLACE = { neon: 'Neonfall', timber: 'Ember Timber', crown: 'The Crown', all: 'Peak to Base' };
export const TYPE = { race: 'Race', item: 'Item race', trick: 'Trick contest', air: 'Big air', slide: 'Survival', free: 'Freeride', school: 'Trick school' };
export const COLOR = { race: '#ff8a3c', item: '#ffb52e', trick: '#ffe14d', air: '#6fd0ff', slide: '#ff7cc4' };
/** What you have to do, in one line. */
export const HOW = { race: 'Finish in the top three', item: 'No tricks. Ride through the boxes and use what is inside', trick: 'Score points with tricks before the finish', air: 'One jump. Land the biggest trick you can', slide: 'Reach the finish before the avalanche reaches you' };
export const goalText = e => e.type === 'race' ? 'Finish in the top three' : e.type === 'slide' ? `Gold under ${fmtTime(e.goals[2])}` : `Gold at ${fmtNum(e.goals[2])}`;
export const medalFor = (e, r) => e.type === 'race' ? (r.place <= 3 ? 4 - r.place : 0) : e.type === 'slide' ? (r.caught ? 0 : e.goals.filter(g => r.time <= g).length || 1) : e.goals.filter(g => r.score >= g).length;
export const PRIZE = [150, 600, 1100, 2000];
export const UPS = [['speed', 'Speed', 'Higher top speed'], ['edge', 'Edge', 'Tighter carves, more grip on ice'], ['air', 'Pop', 'Bigger ollies'], ['spin', 'Spin', 'Faster rotation'], ['guts', 'Guts', 'Forgiving landings']];
export const upCost = lvl => 500 + lvl * 450;

const KEY = 'powderkeg-save-1';
const fresh = () => ({ cash: 0, medals: {}, best: {}, ups: {}, rider: 'rika', fails: {}, kit: ['ball', 'shove'], routes: {}, mood: {}, run: null, runs: null, items: {}, course: 2, opt: { quality: 'auto', music: .7, sfx: .8, shake: 1, pad: 'ps', fps: 0 }, seen: {} });
export const save = fresh();
export function load() { try { const x = JSON.parse(localStorage.getItem(KEY)); if (x) { if (x.course !== 2) for (const id of ['n-race', 't-race', 'c-race', 'c-slide', 'all']) delete x.best?.[id]; /* the races got longer, old times no longer compare */ Object.assign(save, fresh(), x, { course: 2 }); save.opt = { ...fresh().opt, ...x.opt }; } } catch { /* private window: play without a save */ } return save; }
export function store() { try { localStorage.setItem(KEY, JSON.stringify(save)); return true; } catch { return false; } }
export function wipe() { const o = save.opt; Object.assign(save, fresh()); save.opt = o; store(); }
export const medalCount = () => Object.values(save.medals).filter(x => x > 0).length;
export const riderStats = r => { const u = save.ups[r.id] || {}, o = {}; for (const k in r.stats) o[k] = Math.min(10, r.stats[k] + (u[k] || 0)); return o; };
