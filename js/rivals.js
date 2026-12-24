// The other riders as people: how they ride, what they say, and who they have it in for.
import * as THREE from 'three';
import { clamp } from './util.js';
import { save, store, RIDERS } from './career.js';

// dare: how often they take side routes. rough: how likely they are to start something. style: tricks or speed. keeps: never lets a grudge fade.
export const TRAITS = {
  rika: { dare: .4, rough: .12, style: .7 }, dez: { dare: .85, rough: .2, style: .25 }, moose: { dare: .12, rough: .6, style: .35 },
  zsofi: { dare: .35, rough: .05, style: .98 }, kofi: { dare: .5, rough: .1, style: .92 }, ada: { dare: .6, rough: .04, style: .2, keeps: true },
};
const SAY = {
  rika: { hi: ['Last one down buys the noodles.', 'I already know how this ends.'], back: ['Funny. I was just thinking about last time.'], mad: ['Oh, you want to play?', 'Noted.'], hunt: ['Behind you.'], got: ['Land first, explain later.'], miss: ['Okay, that was quick.'], pass: ['Excuse me, coming through!'], passed: ['Go on, I like a target.'], fell: ['Nice landing. Which part was it?'], won: ['Extra broth for me.'], lost: ['Fine. Noodles are on me.'] },
  dez: { hi: ['Clock is running.', 'I have somewhere to be.'], back: ['You owe me two seconds. I counted.'], mad: ['That cost me time!', 'Wrong parcel, my friend.'], hunt: ['Special delivery.'], got: ['Delivered.'], miss: ['No one home?'], pass: ['Too slow!', 'Shortcut. Always the shortcut.'], passed: ['Wrong way round, that.'], fell: ['Keep moving, keep moving!'], won: ['On time, as always.'], lost: ['There was traffic.'] },
  moose: { hi: ['Morning. Mind the elbows.', 'Plenty of room. Mostly mine.'], back: ['You again. Good.'], mad: ['That is one.', 'You will want to stay ahead of me.'], hunt: ['Timber.'], got: ['Now we are even.'], miss: ['Hm. Fast feet.'], pass: ['Passing on your left. And your right.'], passed: ['Small and quick. I see.'], fell: ['The mountain did that one, not me.'], won: ['Big fellow, big finish.'], lost: ['Well ridden. Truly.'] },
  zsofi: { hi: ['Ready? One, two, three, four!', 'Watch the airs, not the clock.'], back: ['Ah, my favourite off-beat.'], mad: ['Hey! I was mid-solo!', 'Rude. Loud, but rude.'], hunt: ['Drum fill!'], got: ['And that is the crash cymbal.'], miss: ['Ooh, nice timing.'], pass: ['Keep up with the tempo!'], passed: ['Save me a jump!'], fell: ['You dropped the beat.'], won: ['Encore?'], lost: ['You played that better than me.'] },
  kofi: { hi: ['Cameras on me, please.', 'Try to look good behind me.'], back: ['The villain returns!'], mad: ['Not the jacket!', 'They filmed that, you know.'], hunt: ['Smile for this one.'], got: ['Now that is a highlight.'], miss: ['Cut! Take two.'], pass: ['Did you get my good side?'], passed: ['Enjoy it, I love a comeback.'], fell: ['Ouch. In slow motion too.'], won: ['Thank you, thank you, no photos. Okay, some photos.'], lost: ['I let the crowd have a surprise.'] },
  ada: { hi: ['Clean lines only.', 'You will see my tracks.'], back: ['I remember.'], mad: ['That was a mistake.', 'I do not forget lines or people.'], hunt: ['Correction.'], got: ['Balanced.'], miss: ['Better.'], pass: ['Predictable.'], passed: ['Interesting.'], fell: ['Too much edge.'], won: ['As expected.'], lost: ['Again. Tomorrow. Same mountain.'] },
};
const pick = a => a[Math.random() * a.length | 0], WIND = .85, REACH = 4.4;
export const grudges = () => RIDERS.filter(d => (save.mood[d.id] || 0) > 0 && d.id !== save.rider);

export class Rivals {
  constructor(g, racers, me, race) {
    this.g = g; this.me = me; this.race = race; this.mute = !!g.ev.net; // real people speak for themselves
    this.R = racers.filter(r => r !== me); this.t = 0; this.quiet = 0; this.queue = null; this.group = new THREE.Group(); g.scene.add(this.group); me.sim.player = true;
    for (const r of this.R) { const T = TRAITS[r.def.id]; r.mood = race && !this.mute ? save.mood[r.def.id] || 0 : 0; r.wrong = 0; r.cd = 5 + Math.random() * 5; r.dodged = 0; r.wind = 0; r.bold = race && Math.random() < T.rough * (g.ev.run ? .6 : 1); if (r.bot) { r.bot.dare = T.dare * (race ? .8 : 1); r.bot.style = T.style; } r.tag = this.tag(r); this.group.add(r.tag.s); }
  }
  /** A name over every rival, red once they are after you. */
  tag(r) {
    const c = document.createElement('canvas'); c.width = this.g.ev.brown ? 400 : 256; c.height = 80; const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, transparent: true, depthWrite: false, toneMapped: false })); s.center.set(.5, 0); s.renderOrder = 6; const o = { c, t, s, k: '' }; this.paint(r, o); return o;
  }
  paint(r, o = r.tag) {
    const k = r.wind > 0 ? 'w' : r.mood > 0 ? 'm' : 'n', kit = this.g.ev.brown ? r.kit.filter(Boolean) : [], pics = kit.map(q => this.g.brown.badge(q.id)), id = k + kit.map((q, i) => q.id + q.lv + (pics[i] ? 1 : 0)); if (o.k === id) return; o.k = id; const x = o.c.getContext('2d'), M = o.c.width / 2; x.clearRect(0, 0, M * 2, 80); x.font = '34px "Dela Gothic One", Impact, sans-serif'; x.textBaseline = 'middle'; const n = r.def.name + (k === 'w' ? '!' : ''), w = x.measureText(n).width, W = w + (k === 'n' ? 30 : 74) + kit.length * 54, X = M - W / 2;
    x.fillStyle = k === 'w' ? '#ffd93b' : k === 'm' ? '#d41f12' : 'rgba(6,22,32,.78)'; x.beginPath(); x.roundRect(X, 10, W, 54, 10); x.fill(); x.fillStyle = k === 'w' ? '#1a0a05' : '#fff'; x.textAlign = 'right'; x.fillText(n, X + W - 15 - kit.length * 54, 38); pics.forEach((p, i) => { const px = X + W - 8 - (kit.length - i) * 54; x.fillStyle = '#0b0e1acc'; x.beginPath(); x.roundRect(px, 14, 50, 46, 8); x.fill(); if (p) x.drawImage(p, px + 5, 17, 40, 40); if (kit[i].lv > 1) { x.fillStyle = '#ffe14d'; x.fillRect(px + 4, 55, 42, 4); } }); // what they carry
    if (k !== 'n') { x.translate(X + 28, 38); x.beginPath(); x.moveTo(0, -20); x.bezierCurveTo(14, -6, 13, 2, 11, 9); x.bezierCurveTo(8, 21, -9, 21, -11, 8); x.bezierCurveTo(-13, 0, -7, -4, -6, -10); x.bezierCurveTo(-2, -7, 0, -12, 0, -20); x.fill(); x.setTransform(1, 0, 0, 1, 0, 0); }
    o.t.needsUpdate = true;
  }
  say(r, what, force = false) { if (this.mute) return; const L = SAY[r.def.id]?.[what]; if (!L || (!force && (this.quiet > 0 || Math.random() < .25))) return; this.quiet = force ? 3.2 : 7; this.g.ui.say(r.def, pick(L), r.mood > 0); }
  /** Before the start: whoever holds a grudge speaks first. */
  greet() { if (!this.R.length || !this.race) return; const m = this.g.ev.boss ? this.R.find(r => r.boss) : this.R.filter(r => r.mood > 0).sort((a, b) => b.mood - a.mood)[0]; this.say(m || pick(this.R), m?.mood > 0 ? 'back' : 'hi', true); }
  /** Someone floored or hit someone. */
  hit(victim, by) {
    if (!this.race || this.mute) return;
    if (by === this.me && victim !== this.me) { victim.mood = Math.min(3, victim.mood + 1); victim.wrong++; victim.cd = 4 + Math.random() * 3; this.say(victim, 'mad', true); this.g.ui.note(`${victim.def.name} will remember that`); }
    else if (victim === this.me) this.even(by);
  }
  even(r) { if (r.mood > 0) r.wrong = 0; r.mood = 0; r.bold = false; r.dodged = 0; r.cd = 16; this.say(r, 'got', true); }
  fell() { const n = this.near(16); if (n) this.say(n, 'fell'); }
  near(d) { const s = this.me.sim.s; return this.R.filter(r => Math.abs(r.sim.s - s) < d && r.sim.mode !== 'crash').sort((a, b) => Math.abs(a.sim.s - s) - Math.abs(b.sim.s - s))[0]; }

  step(dt, over) {
    if (!this.race || this.mute) return; this.t += dt; this.quiet -= dt; const M = this.me.sim; const items = !!this.g.items; let busy = over || this.t < 7 || items; // in item races the boxes do the fighting
    for (const r of this.R) if (r.wind > 0) busy = true;
    for (const r of this.R) {
      const S = r.sim, ds = S.s - M.s, d = S.pos.distanceTo(M.pos), angry = r.mood > 0 || r.bold; r.cd -= dt;
      if (!items) r.bot.hunt = angry && !over && r.cd < 3 && Math.abs(ds) < 32 && !M.route && M.mode !== 'crash' && M.oob <= 0 ? M : null;
      if (r.was !== undefined && !over && this.t > 6 && r.was * ds < 0 && Math.abs(ds) < 6 && !S.route) this.say(r, ds > 0 ? 'pass' : 'passed'); r.was = ds || r.was;
      if (r.wind > 0) { // the swing is on its way: be somewhere else, or swing first
        r.wind -= dt; if (S.mode === 'crash' || S.oob > 0 || M.mode === 'crash' || M.oob > 0 || over) { r.wind = 0; r.cd = 7; continue; }
        if (r.wind <= 0) { r.wind = 0; r.cd = 8; S.shoveT = .35;
          if (d < REACH && M.immune <= 0 && M.mode === 'ground') { this.g.audio.fx('shove', 1); const P = this.g.powers; if (!M.short || M.struck()) { P?.payback(r); if (M.gear.tough) { M.splat(); r.mood = 0; r.cd = 12; continue; } M.crash(`${r.def.name} shoved you`); this.even(r); } }
          else { this.g.audio.fx('shove', .3); M.addTrick('Sidestep', 400); M.fill(.1); this.g.ui.call('Dodged', '', 'var(--mint)'); if (++r.dodged >= 2) { r.mood = 0; r.bold = false; r.wrong = 0; } this.say(r, 'miss', true); }
        }
      } else if (!busy && r.bot.hunt && r.cd <= 0 && d < REACH - .7 && S.mode === 'ground' && M.mode === 'ground' && M.immune <= 0 && S.wobble <= 0) { r.wind = WIND; busy = true; this.g.audio.fx('warn'); this.say(r, 'hunt', true); }
    }
  }
  /** What the screen shows about the most urgent rival. */
  get threat() { const r = this.R.find(r => r.wind > 0); return r && { key: 's' + r.def.id, kind: `${r.def.name} is swinging`, how: this.me.kit && !this.me.kit.includes('shove') ? 'Jump, or steer away' : 'Shove first, or jump away', left: r.wind, of: WIND }; }
  draw(cam) {
    // Riders coming up from behind get a marker at the bottom edge, so nobody arrives unannounced
    const M = this.me.sim, back = this.race && !this.g.finished ? this.R.filter(r => r.sim.oob <= 0 && !r.done && M.s - r.sim.s > 1.5 && M.s - r.sim.s < 45).sort((a, b) => b.sim.s - a.sim.s).slice(0, 2) : [];
    this.g.ui.behind(back.map(r => ({ id: r.def.id, name: r.def.name, d: Math.round(M.s - r.sim.s), x: clamp((r.sim.p - M.p) / 9, -1, 1), near: clamp(1 - (M.s - r.sim.s) / 45), mad: r.mood > 0 || r.wind > 0, fast: r.sim.speed > M.speed + .5 })));
    for (const r of this.R) { const o = r.tag, p = r.view || r.sim.pos, d = p.distanceTo(cam.position), on = r.model.group.visible && d > 4 && d < (r.mood > 0 ? 75 : 42) && r.sim.oob <= 0; o.s.visible = on; if (!on) continue; this.paint(r); const k = Math.max(d, 9) * (r.wind > 0 ? .15 : .105); o.s.scale.set(k * o.c.width / 256, k * 80 / 256, 1); o.s.position.set(p.x, p.y + 2.15, p.z); o.s.material.opacity = clamp((d - 4) / 3) * (r.mood > 0 ? 1 : clamp((42 - d) / 14)); }
  }
  /** After the race: grudges carry over to the next one, old ones fade. */
  finish(place, table) {
    if (!this.race || this.mute) return null; for (const r of this.R) save.mood[r.def.id] = r.wrong > 0 || TRAITS[r.def.id].keeps ? r.mood : Math.max(0, r.mood - 1);
    const by = n => this.R.find(r => r.def.full === n), i = table.findIndex(x => x.me), mad = this.R.filter(r => save.mood[r.def.id] > 0).sort((a, b) => save.mood[b.def.id] - save.mood[a.def.id])[0], r = mad || by((i > 0 ? table[0] : table[1])?.name) || this.R[0]; store();
    return r && { def: r.def, line: pick(SAY[r.def.id][mad ? 'mad' : table.findIndex(x => x.name === r.def.full) < i ? 'won' : 'lost']), mad: !!mad };
  }
  dispose() { this.g.ui.behind([]); this.group.removeFromParent(); for (const r of this.R) { r.tag.t.dispose(); r.tag.s.material.dispose(); } this.me.sim.player = false; }
}
