// Short Fuse runs: three races from peak to town, three lives, and a build made of random picks. Rules only, no rendering.
import { save, store, RIDERS } from './career.js';
import { POWERS } from './powers.js';
import * as M from './mountain.js';

export const STOPS = [
  { id: 'run-0', short: true, run: true, type: 'race', zone: 'crown', name: 'The Crown', from: 20, to: M.Z1 - 20, skill: .24, goals: [] },
  { id: 'run-1', short: true, run: true, type: 'race', zone: 'timber', name: 'Ember Timber', from: M.Z1 + 20, to: M.Z2 - 50, skill: .4, goals: [] },
  { id: 'run-2', short: true, run: true, boss: true, type: 'race', zone: 'neon', name: 'Neonfall', from: M.Z2 + 30, to: M.FINISH, skill: .56, goals: [] },
];
export const REFLEX = {
  shell: { name: 'Snow Shell', d: 'Blocks one hit. A clean landing with a trick rebuilds it.' },
  payback: { name: 'Payback', d: 'Whoever hits you gets a snowball straight back.' },
  bang: { name: 'Crash Blast', d: 'When you crash, riders close to you go down too.' },
  cat: { name: 'Cat Feet', d: 'Saves your first bad landing in each race.' },
};
// up/down are the two sides of every piece. `stat` adds to the rider, `sim` sets rules in the simulation.
export const GEAR = {
  glide: { slot: 'wax', name: 'Glide Wax', up: 'Higher top speed', down: 'Looser turns', stat: { edge: -3 }, sim: { top: .09 } },
  momentum: { slot: 'wax', name: 'Momentum Wax', up: 'You speed up the longer you don\'t brake', down: 'Braking or crashing resets it', sim: { mo: .15 } },
  thermals: { slot: 'clothes', name: 'Thermals', up: 'Warm muscles: faster spins and flips', down: 'Smaller jumps', stat: { spin: 4, air: -2.5 } },
  puffer: { slot: 'clothes', name: 'Puffer Jacket', up: 'Shoves and snowballs barely move you', down: 'Slower spins', stat: { spin: -2.5 }, sim: { tough: 1 } },
  loud: { slot: 'clothes', name: 'Loud Jacket', up: 'Tricks fill the Fuse faster', down: 'Rivals aim at you first', sim: { fill: .4, loud: 1 } },
  long: { slot: 'board', name: 'Long Board', up: 'More speed on straights', down: 'Slower spins', stat: { spin: -2.5 }, sim: { straight: .13 } },
  park: { slot: 'board', name: 'Park Board', up: 'Bigger pop and softer landings', down: 'Lower top speed', stat: { air: 4, guts: 4 }, sim: { top: -.05 } },
  boombox: { slot: 'gadget', name: 'Boombox', up: 'Half as much time again to link tricks', down: 'Rivals hear you coming: shorter shove reach', sim: { combo: .5, reach: -.9 } },
};
export const SLOT = { wax: 'Wax', clothes: 'Clothes', board: 'Board', gadget: 'Gadget' };
const ACTIVE = Object.keys(POWERS).filter(k => k !== 'shove');
// Pairs that make a build. From the second pick on, one item always goes with something you carry.
const PAIRS = [['mine', 'thermals'], ['mine', 'park'], ['spring', 'thermals'], ['spring', 'boombox'], ['spring', 'loud'], ['spring', 'cat'], ['boost', 'long'], ['boost', 'glide'], ['boost', 'momentum'], ['hook', 'puffer'], ['hook', 'bang'], ['hook', 'momentum'], ['ball', 'loud'], ['ball', 'payback'], ['ice', 'glide'], ['ice', 'shell'], ['white', 'shell'], ['white', 'long'], ['thermals', 'park'], ['loud', 'shell'], ['park', 'boombox'], ['puffer', 'bang'], ['shove', 'puffer']];

export const nameOf = id => (POWERS[id] || REFLEX[id] || GEAR[id]).name;
export const kindOf = id => POWERS[id] ? 'ability' : REFLEX[id] ? 'reflex' : 'gear';
export const boss = () => RIDERS.find(r => r.id === (save.rider === 'ada' ? 'rika' : 'ada'));
const pick = (a, r) => a.splice(r() * a.length | 0, 1)[0];

export class Run {
  constructor(data, rnd = Math.random) { this.d = data; this.rnd = rnd; }
  static begin(rnd = Math.random) { const d = { stop: 0, lives: 3, kit: [ACTIVE[rnd() * ACTIVE.length | 0], 'shove'], reflex: null, gear: {}, lv: {}, offers: [], picks: 0, log: [], over: '' }; save.run = d; store(); return new Run(d, rnd); }
  static load() { return save.run ? new Run(save.run) : null; }
  get ev() { return STOPS[this.d.stop]; }
  has(id) { const d = this.d; return d.kit.includes(id) || d.reflex === id || Object.values(d.gear).includes(id); }
  get owned() { const d = this.d; return [...d.kit, d.reflex, ...Object.values(d.gear)].filter(Boolean); }
  /** The carried item this one goes well with, if any. */
  mate(id) { const p = PAIRS.find(p => p.includes(id) && this.has(p[0] === id ? p[1] : p[0])); return p ? (p[0] === id ? p[1] : p[0]) : null; }

  /** Three different items of the wanted kind. What you own can come back once, as an upgrade. */
  offer(kind) {
    const d = this.d, ok = id => !(this.has(id) && (REFLEX[id] || d.lv[id] > 1)), ab = [...ACTIVE, ...Object.keys(REFLEX)].filter(ok), ge = Object.keys(GEAR).filter(ok), pool = kind === 'ability' ? ab : kind === 'gear' ? ge : [...ab, ...ge], out = [];
    if (d.picks) { const m = pool.filter(id => this.mate(id) && !this.has(id)); if (m.length) { const x = pick(m, this.rnd); out.push(x); pool.splice(pool.indexOf(x), 1); } }
    let ups = 0; while (out.length < 3 && pool.length) { const x = pick(pool, this.rnd); if (this.has(x) && ups++) continue; out.push(x); }
    return { kind, items: out.sort(() => this.rnd() - .5) };
  }
  /** Settle a race. A win earns an ability and a piece of gear; a loss costs a life, still earns one pick, and the race is ridden again. */
  finish(win, place, time) {
    const d = this.d; d.log.push({ stop: d.stop, win, place, time: +time.toFixed(2) }); save.runs ||= { n: 0, won: 0 };
    if (win) { if (d.stop === STOPS.length - 1) { d.over = 'won'; save.runs.won++; } else { d.stop++; d.offers = ['ability', 'gear']; } }
    else { d.lives--; if (d.lives <= 0) d.over = 'lost'; else d.offers = ['any']; }
    if (d.over) save.runs.n++; this.next(); store();
  }
  next() { const d = this.d; if (typeof d.offers[0] === 'string') d.offers[0] = this.offer(d.offers[0]); store(); }
  /** What the pick replaces or improves, in words. */
  note(id) {
    const d = this.d; if (this.has(id)) return POWERS[id] ? 'Upgrade: costs half as much Fuse' : 'Upgrade: works half as strongly again';
    if (GEAR[id]) { const o = d.gear[GEAR[id].slot]; return o ? `Replaces your ${nameOf(o)}` : ''; } if (REFLEX[id]) return d.reflex ? `Replaces your ${nameOf(d.reflex)}` : ''; return '';
  }
  /** Take an item. Abilities need a button (slot 0 or 1) unless they are an upgrade. Returns false when the slot is missing. */
  take(id, slot) {
    const d = this.d; if (this.has(id)) d.lv[id] = 2; else if (POWERS[id]) { if (slot === undefined) return false; delete d.lv[d.kit[slot]]; d.kit[slot] = id; } else if (REFLEX[id]) d.reflex = id; else { const s = GEAR[id].slot; delete d.lv[d.gear[s]]; d.gear[s] = id; }
    this.done(); return true;
  }
  done() { const d = this.d; d.picks++; d.offers.shift(); this.next(); }

  /** Rider numbers with the gear on, and the rules the gear changes. */
  stats(base) { const o = { ...base }; for (const id of Object.values(this.d.gear)) { const k = this.d.lv[id] > 1 ? 1.5 : 1, g = GEAR[id]; for (const s in g.stat) o[s] = Math.max(0, o[s] + g.stat[s] * (g.stat[s] > 0 ? k : 1)); } return o; }
  rules() { const o = {}; for (const id of Object.values(this.d.gear)) { const k = this.d.lv[id] > 1 ? 1.5 : 1, g = GEAR[id].sim; for (const s in g) o[s] = (o[s] || 0) + g[s] * (g[s] > 0 ? k : 1); } return o; }
}
