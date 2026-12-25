// Menus and heads-up display.
import { ROUTES } from './mountain.js';
import * as M from './mountain.js';
import * as C from './career.js';
import { clamp, fmtNum, fmtTime, lerp, noise } from './util.js';
import { onMenu, say, prompts, scheme, arriving } from './input.js';
import { phone } from './phone.js';
import { POWERS, FIRE } from './powers.js';
import { grudges } from './rivals.js';
import { Run, STOPS, REFLEX, GEAR, SLOT, nameOf, kindOf, boss } from './run.js';
import { ICON } from './icons.js';
import { ITEMS, itemOf } from './items.js';
import { TRACKS, trackOf, itemRace } from './tracks.js';
import { cleanName } from './util.js';
import { LEVELS } from './brownGame.js';
import { OptionsUI } from './options.js';
import { ARMS, COST } from './arsenal.js';
import { COURSES, courseOf } from './courses.js';
import { BrownUI } from './brownUI.js';

const $ = s => document.querySelector(s), ui = $('#ui');
const medal = (n, big = '') => `<i class="medal m${n || 0} ${big}" title="${['No medal', 'Bronze', 'Silver', 'Gold'][n || 0]}"></i>`;

const PIN = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 1.500a8 8 0 0 0-8 8c0 6 8 13 8 13s8-7 8-13a8 8 0 0 0-8-8zm0 11a3.200 3.200 0 1 1 0-6.400 3.200 3.200 0 0 1 0 6.400z"/></svg>';
/** Which map this is ridden on. */
const mapTag = (name, big = '') => `<em class="maptag ${big}">${PIN}Map: ${name}</em>`;
const typeTag = (t, big = '') => `<span class="type ${big}" style="--c:${C.COLOR[t]}"><i>${ICON[t]}</i>${C.TYPE[t]}</span>`;
const times = n => n === 0 ? 'zero times' : n === 1 ? 'once' : n === 2 ? 'twice' : `${n} times`;
const esc = s => String(s).replace(/[&<>"]/g, c => `&#${c.charCodeAt(0)};`);
const PADNAMES = { ps: ['✕', '○', '□', '△', 'L1', 'R1', 'L2', 'R2', 'Create', 'Options', 'L3', 'R3', 'Up', 'Down', 'Left', 'Right', 'PS'], xbox: ['A', 'B', 'X', 'Y', 'LB', 'RB', 'LT', 'RT', 'View', 'Menu', 'L3', 'R3', 'Up', 'Down', 'Left', 'Right', 'Home'] };
const unit = () => C.save.opt.unit === 'mph' ? 'mph' : 'km/h', speedIn = v => v * (C.save.opt.unit === 'mph' ? 2.23694 : 3.6);
const ORD = ['', '1st', '2nd', '3rd', '4th', '5th', '6th'];
/** The edge between the menu and the picture: dark paper that is burning away, with a thin line of embers and some smoke behind it. */
function burntEdge() {
  const c = document.createElement('canvas'), W = c.width = 420, H = c.height = 620, x = c.getContext('2d'), img = x.createImageData(W, H), D = img.data;
  for (let y = 0; y < H; y++) {
    const e = 74 + 52 * noise(y * .011, 3.1) + 17 * noise(y * .045, 8.7) + 5 * noise(y * .21, 1.3), lit = clamp(.62 + .9 * noise(y * .03, 5.5)) * (.75 + .25 * noise(y * .5, 9));
    for (let i = 0; i < W; i++) {
      const d = i - e, o = (y * W + i) * 4, far = clamp(1 - i / W), smoke = d < 0 ? .95 : .5 * Math.exp(-d / 62) * clamp(.8 + .35 * noise(i * .012 - y * .004, y * .009)) * Math.min(1, far * 3);
      const char = d < 0 ? Math.exp(d / 16) : 0, hot = lit * Math.exp(-((d / 1.5) ** 2)), glow = lit * .42 * Math.exp(-Math.abs(d) / 9), a = clamp(smoke + hot + glow * .8), k = a ? 1 / a : 0;
      D[o] = Math.min(255, (11 * smoke + 26 * char * lit + 255 * hot + 255 * glow) * k); D[o + 1] = Math.min(255, (14 * smoke + 6 * char * lit + 176 * hot + 92 * glow) * k); D[o + 2] = Math.min(255, (26 * smoke + 70 * hot + 14 * glow) * k); D[o + 3] = a * 255;
    }
  }
  x.putImageData(img, 0, 0); document.documentElement.style.setProperty('--burnt', `url(${c.toDataURL()})`);
}
const ropeX = (y, H) => 34 + Math.sin(y / H * 6 + .4) * 7 - Math.pow(y / H, 3) * 26;
/** The title, painted as orange letters with snow on top. */
const LOGO = `<svg id="logo" viewBox="0 0 600 330" role="img" aria-label="Powderkeg"><defs><linearGradient id="lg" x1="0" y1="0" x2="0" y2="1"><stop offset=".2" stop-color="#ffcf33"/><stop offset="1" stop-color="#ff6a1f"/></linearGradient><clipPath id="cap1"><path d="M0 0H600V48Q585 66 568 50T532 62T500 48T468 70T430 52T395 60T360 46T322 68T288 50T250 58T214 46T178 66T140 50T104 62T70 48T30 64T0 50Z"/></clipPath><clipPath id="cap2"><path d="M0 150H600V204Q585 222 568 206T532 218T500 204T468 226T430 208T395 216T360 202T322 224T288 206T250 214T214 202T178 222T140 206T104 218T70 204T30 220T0 206Z"/></clipPath></defs><g transform="skewX(-9) rotate(-4 300 160) translate(50 12)" font-family="Dela Gothic One,Impact,sans-serif" font-size="146" letter-spacing="-5">${[['POWDER', 126, 1, 126], ['KEG', 280, 2, 150]].map(([t, y, n, s]) => `<g font-size="${s}"><text x="10" y="${y + 13}" fill="#0b0e1a" stroke="#0b0e1a" stroke-width="22" stroke-linejoin="round" textLength="${n === 1 ? 530 : 330}" lengthAdjust="spacingAndGlyphs">${t}</text><text x="7" y="${y + 9}" fill="#e23c12" stroke="#e23c12" stroke-width="8" textLength="${n === 1 ? 530 : 330}" lengthAdjust="spacingAndGlyphs">${t}</text><text x="0" y="${y}" fill="url(#lg)" textLength="${n === 1 ? 530 : 330}" lengthAdjust="spacingAndGlyphs">${t}</text><text x="0" y="${y}" clip-path="url(#cap${n})" fill="#fff" stroke="#fff" stroke-width="5" stroke-linejoin="round" textLength="${n === 1 ? 530 : 330}" lengthAdjust="spacingAndGlyphs">${t}</text></g>`).join('')}</g></svg>`;
/** Screens of a match between the races. They have no way back, only out. */
const BETWEEN = new Set(['deal', 'points', 'draft', 'brWait']);
export class UI {
  constructor(game) {
    ui.addEventListener('focusin', e => { this.aim(e.target); this.rope(); if (this.screen === 'options') this.optInfo(e.target); });
    this.g = game; this.screen = ''; this.back = null;
    for (const el of [ui, $('#ask')]) {
      el.addEventListener('click', e => { const b = e.target.closest('button'); if (!b || b.disabled) return; this.g.audio.start(); this.g.audio.fx('ok'); this.act(b); });
      el.addEventListener('mousemove', e => { const b = e.target.closest('button'); if (b && !b.disabled && document.activeElement !== b) b.focus({ preventScroll: true }); });
    }
    const mb = $('#menubtn'); mb.addEventListener('pointerdown', e => e.preventDefault()); mb.addEventListener('click', () => { if (!this.screen) this.g.pause(true); }); // a click must not leave the button focused, or the jump key would press it again
    burntEdge(); addEventListener('resize', () => { this.ropeH = 0; this.rope(); }); onMenu(k => this.key(k));
  }
  key(k) {
    const g = this.g, A = $('#ask'), ask = !A.hidden; if (g.plug?.up) return;
    if (!ask && !this.screen) { if (k === 'pause' || k === 'back') g.pause(true); return; } // 'cancel' is the pad's circle: an ability while riding, back in menus
    if (k === 'cancel') k = 'back';
    if (ask && (k === 'pause' || k === 'back')) { g.audio.fx('back'); this.stay(); return; }
    if (k === 'pause') { if (this.screen === 'pause') g.pause(false); else if (this.screen === 'teach') g.pause(true); else if (BETWEEN.has(this.screen)) this.askLeave(); return; }
    const all = [...(ask ? A : ui).querySelectorAll('button:not(:disabled)')], cur = document.activeElement; if (k === 'back') { if (this.back) { g.audio.fx('back'); this.back(); } else if (BETWEEN.has(this.screen)) this.askLeave(); return; }
    if (k === 'prev' || k === 'next') { if (this.screen === 'options') this.optTurn(k === 'next' ? 1 : -1); return; }
    if (!all.includes(cur)) { all[0]?.focus(); return; }
    if (this.screen === 'options' && (k === 'left' || k === 'right')) { this.optStep(k === 'left' ? -1 : 1); return; }
    if (k === 'ok') { cur.click(); return; }
    const a = cur.getBoundingClientRect(), x = a.left + a.width / 2, y = a.top + a.height / 2; let best = null, bd = 1e9;
    for (const b of all) { if (b === cur) continue; const r = b.getBoundingClientRect(), dx = clamp(x, r.left, r.right) - x, dy = clamp(y, r.top, r.bottom) - y, X = r.left + r.width / 2 - x, Z = r.top + r.height / 2 - y; const ok = k === 'up' ? Z < -4 && dy < -1 : k === 'down' ? Z > 4 && dy > 1 : k === 'left' ? X < -4 && dx < -1 : X > 4 && dx > 1; if (!ok) continue; const v = k === 'up' || k === 'down'; const d = (v ? Math.abs(dy) : Math.abs(dx)) + (v ? Math.abs(dx) : Math.abs(dy)) * 2.5 + Math.hypot(X, Z) * .05; if (d < bd) { bd = d; best = b; } }
    if (best) { best.focus(); best.scrollIntoView({ block: 'nearest' }); g.audio.fx('move'); } else if (k === 'up' || k === 'down') for (const e of [ui, ui.firstElementChild]) e?.scrollBy({ top: (k === 'up' ? -.5 : .5) * phone.H, behavior: 'smooth' }); // no button that way: there may be more to read
  }
  show(name, html, back = null, focus) { $('#lost').className = $('#intro').className = ''; this.screen = name; this.back = back; ui.innerHTML = html; ui.scrollTop = 0; const f = focus ? ui.querySelector(focus) : ui.querySelector('[autofocus]') || ui.querySelector('button:not(:disabled):not(.leave)'); if ($('#ask').hidden) f?.focus({ preventScroll: true }); $('#hud').hidden = name !== '' && name !== 'pause'; ui.querySelectorAll('.menu button').forEach((b, i) => b.style.setProperty('--i', i)); this.rope(); }
  /** A tap on the screen takes the highlight away. Give it back, or the next press on the controller would seem to do nothing. */
  wake() { if (this.screen && !ui.contains(document.activeElement)) (ui.querySelector('[autofocus]') || ui.querySelector('button:not(:disabled):not(.leave)'))?.focus({ preventScroll: true }); }
  /** The fuse along the left burns down to whatever is highlighted. */
  rope() {
    const e = $('#rope'), on = /^(title|free|options|pause|giveUp|graduate)$/.test(this.screen) && phone.W > 820; if (e.hidden === on) e.hidden = !on; if (!on) return; const H = phone.H;
    if (this.ropeH !== H) { this.ropeH = H; let d = `M74 ${H * .16}Q${ropeX(0, H) + 4} ${H * .15} ${ropeX(H * .24, H)} ${H * .24}`; for (let y = H * .24 + 20; y < H + 20; y += 20) d += `L${ropeX(y, H).toFixed(1)} ${y}`; const L = (c, w, x = '') => `<path d="${d}" fill="none" stroke="${c}" stroke-width="${w}" ${x}/>`; e.innerHTML = `<svg width="74" height="${H}">${L('#17130f', 13)}${L('#4b4238', 8, 'stroke-dasharray="7 3"')}</svg><svg class="un" width="74" height="${H}">${L('#6d5f45', 13)}${L('#efe3c2', 9.5)}${L('#a8966c', 9.5, 'stroke-dasharray="2.500 5.500"')}</svg><b>${[0, 47, 100, 160, 215, 290, 330].map((a, i) => `<i style="--a:${a}deg;animation-delay:${-i * .07}s"></i>`).join('')}</b>`; }
    const f = document.activeElement, r = ui.contains(f) && f.getBoundingClientRect(), y = r ? clamp((r.top + r.height / 2) / phone.k, H * .24, H - 30) : H * .5; e.children[1].style.clipPath = `inset(${y}px -40px 0 -40px)`; e.children[2].style.transform = `translate(${ropeX(y, H)}px,${y}px)`;
  }
  hide() { $('#ask').hidden = true; this.screen = ''; this.back = null; ui.innerHTML = ''; this.rope(); $('#hud').hidden = false; $('#view').focus({ preventScroll: true }); }
  act(b) { const [f, a] = (b.dataset.a || '').split(':'); if (this[f]) this[f](a, b); else if (this.g[f]) this.g[f](a); }

  /** Out of a match from a screen between the races, where time cannot stand still for a menu: one question, on top of whatever is there. */
  askLeave() {
    if (this.g.brown.m?.over && this.screen === 'points') return this.toMain(); const A = $('#ask'); if (!A.hidden) return;
    A.innerHTML = `<section class="over"><h2>Leave this match?</h2><p class="big">${this.leaving()}</p><div class="menu"><button data-a="stay">Keep playing</button><button data-a="toMain">Leave to the main menu</button></div></section>`; A.hidden = false; A.querySelector('button').focus({ preventScroll: true });
  }
  /** What leaving a match means. */
  leaving() { const s = this.g.net.crew.s; return s ? s.cpu ? 'Your friends ride on, and a computer rider takes your place.' : 'Your friends ride on without you. If you come back to the same room, you get your points back after their race.' : 'The match ends here and is not kept.'; }
  stay() { $('#ask').hidden = true; (ui.querySelector('[autofocus]:not(:disabled)') || ui.querySelector('button:not(:disabled):not(.leave)'))?.focus({ preventScroll: true }); }
  toMain() { $('#ask').hidden = $('#touch').hidden = $('#school').hidden = true; clearTimeout(this.brT); this.title(); }
  title() {
    this.g.net.leave(); this.g.attract(); const n = C.medalCount();
    this.show('title', `<section class="title"><h1 style="margin:0">${LOGO}</h1><div class="menu"><button data-a="brown" class="main" autofocus>The Keg Run<small>Three races, tricks, bananas and one Portaloo too many. Alone or with friends</small></button><button data-a="halogen" class="main">Halogen<small>One long race through the city at night, with the same rules. Alone or with friends</small></button><button data-a="lab">Experimental</button><button data-a="riders">Riders</button><button data-a="options:x">Options</button></div>${this.slow()}</section>`);
  }
  /** Everything that is not the main mode. */
  lab() {
    const n = C.medalCount(); if (this.g.state !== 'attract') this.g.attract(); const L = [['map', 'Ride the mountain', `Races, trick events and medals${n ? `. You have ${n} of ${C.EVENTS.length}` : ''}`, 'Powderkeg Peak'], ['city', 'City events', 'The older races and trick events there, without abilities', 'Halogen'], ['run', `Short Fuse${C.save.run && !C.save.run.over ? ': carry on' : ''}`, 'Three races, three lives, random gear', 'Powderkeg Peak'], ['items', 'Item race', 'Boxes, ten items, no tricks', TRACKS.map(t => t.name).join(', ')], ['modes', 'Game modes', 'Five modes and two experiments', [...new Set(C.EVENTS.filter(e => e.group).map(C.mapOf))].join(', ')], ['school', 'Trick school', 'Learn every trick in three minutes', 'Powderkeg Peak'], ['free', 'Freeride', 'No clock, no rivals', 'you choose'], ['how:lab', 'Their controls', 'A few buttons differ from The Keg Run']];
    this.show('lab', `<section class="title lab"><h2>Experimental</h2><p class="foot">Older modes and ideas we are trying out. They stay playable and may change.</p><div class="menu">${L.map(([a, t, d, m], i) => `<button data-a="${a}" ${i ? '' : 'autofocus'}>${t}<small>${d}${m ? `. <em>Map${m.includes(',') ? 's' : ''}: ${m}</em>` : ''}</small></button>`).join('')}<button data-a="title">Back</button></div></section>`, () => this.title());
  }
  /** The game modes and the two experiments, one row each. */
  modes(sel) {
    const row = e => { const b = C.save.best[e.id]; return `<button class="mode" data-a="brief:${e.id}" id="ev-${e.id}" style="--c:${e.group === 'lab' ? '#19f0c8' : C.COLOR[e.type]}"><i>${ICON[e.rule === 'powers' ? 'boost' : e.rule === 'burst' ? 'bang' : e.type]}</i><b>${e.name}</b>${mapTag(C.mapOf(e))}<span>${e.blurb}</span><small>${medal(C.save.medals[e.id])}${b === undefined ? 'Not ridden yet' : `Best: ${this.bestText(e, b)}`}</small></button>`; }, of = g => C.EVENTS.filter(e => e.group === g).map(row).join('');
    if (this.g.state !== 'attract' || this.g.racers.length < 3) this.g.attract(); this.show('modes', `<section class="page modelist"><div class="head"><h2>Game modes</h2><button class="btn" data-a="title">Back</button></div><div><div class="rows">${of('modes')}</div><h3>Two experiments: which one is more fun?</h3><div class="rows">${of('lab')}</div></div></section>`, () => this.title(), sel ? '#ev-' + sel : '.mode');
  }
  /** The city and its events. It is built the first time somebody comes here. */
  city(sel) {
    const n = C.medalCount(), row = e => { const b = C.save.best[e.id], need = C.needOf(e), shut = n < need; return `<button class="mode" data-a="brief:${e.id}" id="ev-${e.id}" style="--c:${C.COLOR[e.type]}" ${shut ? 'disabled' : ''}><i>${ICON[e.type]}</i><b>${e.name}</b><span>${e.blurb}</span><small>${shut ? `Opens at ${need} medals` : `${medal(C.save.medals[e.id])}${b === undefined ? 'Not ridden yet' : `Best: ${this.bestText(e, b)}`}`}</small></button>`; }, E = C.EVENTS.filter(e => e.zone === 'city' && !e.group);
    this.show('city', `<section class="page modelist"><div class="head"><h2>City events</h2><button class="btn" data-a="ride:city">Freeride</button><button class="btn" data-a="title">Back</button></div><div><p style="font-size:19px;margin:0 0 12px">The older events on the Halogen map, with the older controls. The big Halogen race is in the main menu.</p><div class="rows">${E.map(row).join('')}</div></div></section>`, () => this.title(), sel ? '#ev-' + sel : '.mode');
    this.g.preview(E[0]);
  }
  bestText(e, b) { return C.byPlace(e) && e.type !== 'race' ? ORD[b] : C.valueText(e, b); }
  /** Back to the list an event is chosen from. */
  list(id) { const e = C.eventOf(id); if (e?.group) this.modes(id); else if (e?.zone === 'city') this.city(id); else this.map(id); }
  /** Shown only when the browser is not using the graphics card. */
  slow() {
    if (!this.g.software) return ''; const app = /Claude\//.test(navigator.userAgent);
    return `<div class="slow"><b>Running without your graphics card</b><p>${app ? 'The Claude app is drawing this game on the processor, so it is slow and looks plain. Open it in Chrome or Edge to use your graphics card.' : 'This browser is drawing on the processor. In Chrome or Edge, open Settings, System, turn on graphics acceleration, then restart the browser.'}</p>${app ? '<a href="./" target="_blank" rel="noopener">Open in your browser</a>' : ''}</div>`;
  }
  // ---- Item races ----
  items(id) {
    const t = trackOf(id) || trackOf(this.trackId) || TRACKS[0]; this.trackId = t.id; this.g.preview(itemRace(t)); const b = C.save.items[t.id];
    this.show('items', `<section class="page itemrace"><div class="head"><h2>Item race</h2><button class="btn" data-a="itemList">All ten items</button><button class="btn" data-a="title">Back</button></div><div class="itembody"><div class="tracks">${TRACKS.map(x => { const q = C.save.items[x.id]; return `<button data-a="track:${x.id}" id="t-${x.id}" class="${x === t ? 'on' : ''}" style="--c:${x.color}"><b>${x.name}</b><span>${q ? `Best: ${ORD[q.place]}, ${fmtTime(q.t)}` : 'Not ridden yet'}</span></button>`; }).join('')}</div><div class="brief">${typeTag('item', 'big')}<h2>${t.name}</h2>${mapTag(t.name)}<p>${t.blurb}</p><ul class="irules"><li><i>${ICON.item}</i><span>Ride through a box, then press ${say('{power}')} to use what you got. The further back you are, the nastier it gets.</span></li><li><i class="pad"></i>Orange arrows on the snow push you forward.</li><li><i class="lime"></i>Lime arrows lead underground, pink ones to a high pass. Both are shortcuts if you stay on them.</li></ul><div class="row"><button class="btn go" data-a="race:${t.id}" autofocus>Race</button><button class="btn" data-a="lobby:items">Race friends</button><button class="btn" data-a="riders:items">Change rider</button></div><p class="as">Riding as ${this.g.rider().name}. No tricks here, only speed and bad manners.</p></div></div></section>`, () => this.title(), id ? '.go' : undefined);
  }
  track(id) { this.items(id); $('#t-' + id)?.focus(); }
  race(id) { this.g.start(itemRace(trackOf(id))); }
  /** Racing friends: who is here, which track (or how good the computer riders are), and go. kind: 'brown' or 'items'. */
  async lobby(kind) {
    const N = this.g.net; if (kind === 'brown' || kind === 'items') N.kind = kind; const br = N.kind === 'brown', name = C.save.name || ''; N.name = cleanName(name); N.rider = this.g.rider().id; if (this.g.ev?.net) { N.endRace(); this.g.attract(br ? null : trackOf(N.track)); this.g.ev = null; } if (!N.here) { N.track = this.trackId || N.track; if (br) N.crew.one = +!!this.g.brown.one; } const n = C.medalCount();
    this.show('lobby', `<section class="page itemrace crew"><div class="head"><h2 id="crewtitle">${br ? 'Play with friends' : 'Race friends'}</h2><button class="btn" data-a="${br ? 'brHome' : 'items'}">Back</button></div><div class="itembody"><div class="who">${N.direct ? '<div class="code"><span>Room code<b id="code">&nbsp;</b></span><button class="btn" data-a="copyLink" id="copylink" disabled>Copy invitation link</button></div>' : ''}<ol id="crew"><li class="wait">Connecting</li></ol><p id="crewnote"></p></div><div class="brief"><p class="big" id="crewwhat">${br ? 'Up to six of you ride one match: three races, the same rules as alone.' : 'Up to six of you race on the same track. Computer riders fill the empty places.'}</p><label class="nick">Your name<input id="nick" maxlength="12" autocomplete="off" spellcheck="false" placeholder="${this.g.rider().name}"></label><div class="chips" id="crewrider" aria-label="Your rider">${C.RIDERS.filter(x => br || (x.need || 0) <= n).map(x => `<button data-a="crewRider:${x.id}" id="cr-${x.id}" class="${x.id === N.rider ? 'on' : ''}" style="--c:${x.look.jacket}">${x.name}</button>`).join('')}</div>${br ? `<div class="crewrow"><h3 class="crewh">What you ride</h3><div class="chips" id="crewone"><button data-a="crewOne:0" id="co-0">The Keg Run, three races</button><button data-a="crewOne:1" id="co-1">Halogen, one race</button></div></div><div class="crewrow"><h3 class="crewh">Computer riders</h3><div class="chips" id="crewlevel"><button data-a="crewLevel:off" id="cl-off">Off</button>${Object.entries(LEVELS).map(([k, x]) => `<button data-a="crewLevel:${k}" id="cl-${k}">${x.name}</button>`).join('')}</div></div>` : `<div class="chips" id="crewtrack">${TRACKS.map(x => `<button data-a="crewTrack:${x.id}" id="ct-${x.id}" style="--c:${x.color}">${x.name}</button>`).join('')}</div>`}<div class="row"><button class="btn go" data-a="crewGo" id="crewgo" disabled>Start the ${br ? 'match' : 'race'}</button></div>${N.direct ? '<form class="nick join" id="join"><label for="joincode">Got a code from a friend?</label><div><input id="joincode" maxlength="7" autocomplete="off" autocapitalize="characters" spellcheck="false" placeholder="ABC234"><button class="btn">Join</button></div></form><p class="as">Send a friend the invitation link, or tell them the code. You connect directly to each other, so players in the same room can see each other’s internet address. If a network blocks that, a free public server passes everything on, encrypted, with more delay.</p>' : '<p class="as">To invite someone: press Share on this page, add them, and send them the link. They need to be signed in to Claude. Then they open the game and choose ' + (br ? 'The Keg Run or Halogen, then With friends' : 'Item race, Race friends') + '.</p>'}</div></div></section>`, () => br ? this.brown() : this.items());
    const f = $('#nick'); f.value = name; f.addEventListener('input', () => { C.save.name = N.name = cleanName(f.value); C.store(); }); this.crewKey = '';
    $('#join')?.addEventListener('submit', async e => { e.preventDefault(); const c = $('#joincode').value.toUpperCase().replace(/[^A-Z0-9]/g, ''); if (c.length !== 6) { $('#crewnote').textContent = 'A room code has six letters or digits.'; return; } $('#crew').innerHTML = '<li class="wait">Connecting</li>'; this.crewKey = ''; if (await N.move(c) && this.screen === 'lobby') this.lobby(); });
    const on = await N.enter(); if (on && N.direct && this.screen === 'lobby') { $('#code').textContent = N.code; $('#copylink').disabled = false; history.replaceState(null, '', N.hash); }
    if (!on && this.screen === 'lobby') { $('#crew').innerHTML = '<li class="wait">Not connected</li>'; $('#crewnote').textContent = N.why === 'offline' ? 'This copy of the game is not online. To race friends, open the online version.' : N.direct ? 'This browser could not open a connection. Try a current Chrome, Edge or Firefox, or another network.' : 'Claude did not let this page connect. You need to be signed in to Claude, and invited to the game by name. A public link is not enough.'; }
  }
  async copyLink(_, b) { let ok = true; try { await navigator.clipboard.writeText(this.g.net.link); } catch { ok = false; } if (!ok) { $('#crewnote').textContent = this.g.net.link; return; } b.textContent = 'Copied'; setTimeout(() => { b.textContent = 'Copy invitation link'; }, 1600); }
  crewRider(id) { C.save.rider = id; C.store(); this.g.net.rider = id; document.querySelectorAll('#crewrider button').forEach(b => b.classList.toggle('on', b.id === 'cr-' + id)); $('#nick').placeholder = this.g.rider().name; }
  crewTrack(id) { const L = this.g.net.members(); if (L[0] && !L[0].me) return; this.g.net.track = this.trackId = id; }
  crewLevel(k) { const L = this.g.net.members(); if (L[0] && !L[0].me) return; this.g.net.crew.level = k; this.crewKey = ''; }
  crewOne(i) { const L = this.g.net.members(); if (L[0] && !L[0].me) return; this.g.net.crew.one = +i; this.crewKey = ''; }
  crewGo() { this.g.net.begin(); }
  /** Keep the list current without redrawing the screen under anyone's hands. */
  lobbyLive() {
    if (this.g.net.kind === 'brown') return this.brLobby(); const N = this.g.net; if (!N.here || !N.room) return; const L = N.members(); if (!L.length) return; const h = L[0], track = trackOf(h.me ? N.track : h.d.k) || TRACKS[0], busy = L.some(m => m.d.in), key = JSON.stringify([N.trouble, N.mixed, L.map(m => [m.id, m.name, m.rider.id, m.d.in, Math.round(N.delay(m.id) / 20), N.far(m.id)]), track.id]); if (key === this.crewKey) return; this.crewKey = key;
    $('#crew').innerHTML = L.map((m, i) => `<li style="--c:${m.rider.look.jacket}" class="${m.me ? 'me' : ''}"><b>${m.name}</b><span>${m.rider.name}${m.me ? ', you' : ''}${i ? '' : ', starts the race'}</span><small>${m.d.in ? 'In a race' : i >= 6 ? 'Next race' : m.me ? '' : N.delayWord(m.id)}</small></li>`).join('');
    $('#crewnote').textContent = N.mixed ? 'Somebody in this room has a different version of the game. All of you: reload the page with Ctrl+F5.' : L.length === 1 && N.trouble === 'peer-connect-failed' ? 'Someone tried to join, but your networks do not allow a direct connection, and the relay server did not get through either. Both of you: reload the page and try again.' : L.length === 1 && N.trouble === 'relay-failed' && !N.room.up ? 'The free servers that introduce players cannot be reached right now. You can still race computer riders.' : N.trouble === 'room-full' ? 'This room is full.' : busy ? 'A race is on. The next one can start when they are back here.' : L.length === 1 ? 'Nobody else is here yet. You can start alone against five computer riders.' : h.me ? 'You were here first, so you pick the track and start the race.' : `${h.name} was here first, picks the track and starts the race.`;
    for (const t of TRACKS) { const b = $('#ct-' + t.id); b.classList.toggle('on', t === track); b.disabled = !h.me; } const go = $('#crewgo'), was = go.disabled; go.disabled = !h.me || busy; go.textContent = h.me ? 'Start the race' : `Waiting for ${h.name}`; if (was && !go.disabled && document.activeElement !== $('#nick')) go.focus();
  }
  itemList() {
    this.show('itemList', `<section class="page itemrace"><div class="head"><h2>What is in the boxes</h2><button class="btn" data-a="items" autofocus>Back</button></div><ul class="itemlist">${Object.entries(ITEMS).filter(([, x]) => !x.off).map(([k, x]) => `<li><i>${ICON[k]}</i><b>${x.name}</b><p>${x.d}</p><small>${x.out}</small></li>`).join('')}</ul></section>`, () => this.items());
  }
  /** The item slot during a race. */
  item(r, I) {
    const e = $('#item'), roll = r.roll > 0, it = r.item, L = Object.keys(ITEMS).filter(k => !ITEMS[k].off), id = roll ? L[(I.time * 13 | 0) % L.length] : it?.id, key = `${roll}${id}${it?.n}${scheme()}${r.sim.held > 0}${r.lax > 0}`; if (this.cache.item === key) return; const was = this.cache.itemId; this.cache.item = key; this.cache.itemId = roll ? '' : id;
    e.className = roll ? 'roll' : id ? was === id ? 'have' : 'have new' : ''; e.innerHTML = id ? `<i>${ICON[id]}</i>${roll ? '' : `<div><b>${itemOf(id).name}${it.n > 1 ? ` ×${it.n}` : ''}</b><span>${say('{power}')} Use it</span></div>`}` : `<i>${ICON.item}</i><div><span>${r.lax > 0 ? 'Brewing' : 'No item'}</span></div>`;
  }
  quit() { this.g.quit(); }
  school() { this.g.start(C.SCHOOL); }
  lesson(i) { const e = $('#school'), L = C.LESSONS[i]; e.hidden = !L; this.li = i; if (L) e.innerHTML = `<b>${L.t}</b><p>${say(L.d)}</p><div>${C.LESSONS.map((_, k) => `<i class="${k < i ? 'on' : k === i ? 'now' : ''}"></i>`).join('')}</div>`; }
  graduate() { this.show('graduate', `<section class="over"><h2>You can ride</h2><p style="font-size:21px;max-width:44ch">You know everything the career asks for. The first race is waiting in Neonfall.</p><div class="menu"><button data-a="brief:n-race" autofocus>First race</button><button data-a="school">Practise again</button><button data-a="title">Title</button></div></section>`, () => this.title()); }
  fps(avg, scale) { const o = C.save.opt.fps, e = $('#fps'); if (e.hidden !== !o) e.hidden = !o; if (!o || (this.fpsT = (this.fpsT || 0) + 1) % 15) return; e.textContent = `${Math.round(1 / Math.max(avg, .001))} fps, ${Math.round(scale * 100)}% resolution`; }
  // ---- Short Fuse runs ----
  /** The run so far: where you are, what you carry, what comes next. */
  run() {
    const R = Run.load(), d = R?.d; if (this.g.state === 'attract') this.g.preview(STOPS[d && !d.over ? d.stop : 0]);
    if (!d) return this.runIntro(); if (d.over) return this.runOver(); if (d.offers.length) return this.runPick();
    const ev = R.ev, last = d.log[d.log.length - 1], b = boss();
    const stops = STOPS.map((s, i) => { const w = d.log.find(l => l.stop === i && l.win), n = d.log.filter(l => l.stop === i && !l.win).length; return `<li class="${w ? 'won' : i === d.stop ? 'now' : ''}"><b>${s.name}</b><span>${w ? `Finished ${ORD[w.place]}` : i === 2 ? `Finish ahead of ${b.name}` : 'Finish in the top three'}${n && !w ? `, tried ${n === 1 ? 'once' : 'twice'}` : ''}</span></li>`; }).join('');
    this.show('run', `<section class="page run"><div class="head"><h2>Short Fuse</h2>${this.lives(d.lives)}</div><div class="runmap"><div><ol class="stops">${stops}</ol><p class="stakes">${last && !last.win ? `<b>${last.quit ? 'You gave up' : `You finished ${ORD[last.place]}`} and lost a life.</b> Same race again, with one more item.` : d.stop ? 'Down the mountain you go. Rivals get quicker from here.' : `You start with a shove and one random ability. Every race earns more.`} <b>${d.stop === 2 ? `Finish behind ${b.name}` : 'Finish fourth or worse'} and you lose ${d.lives === 1 ? 'your last life. The run would end' : 'a life'}.</b></p></div><div><h3>What you carry</h3>${this.build(d)}</div></div><div class="row"><button class="btn go" data-a="rideRun" autofocus>Drop in</button><button class="btn" data-a="title">Title</button><button class="btn" data-a="endRun">${this.sure ? 'Sure? The run ends here' : 'End this run'}</button></div></section>`, () => this.title()); this.sure = false;
  }
  runIntro() {
    const s = C.save.runs; this.show('runIntro', `<section class="page run"><div class="head"><h2>Short Fuse</h2></div><div class="runhow"><p>Three races, from the peak to town. No two runs give you the same tools.</p><ol><li><b>Survive</b><span class="liverule">${this.lives(3)} Finish in the top three. If you don't, you lose a life and ride that race again. No lives left ends the run. Crashing costs time, never a life.</span></li><li><b>Trick</b><span>Tricks fill the Fuse. Abilities and boost spend it.</span></li><li><b>Pick</b><span>A good race earns a new ability and a piece of gear, each one of three random items. Fourth or worse costs a life and still earns one item.</span></li><li><b>Carry</b><span>Two abilities, one on ${say('{power}')} and one on ${say('{shove}')}. Any ability fits either button. One reflex and four pieces of gear work by themselves.</span></li><li><b>Finish</b><span>Top three moves you on. In town you have to beat ${boss().name}.</span></li></ol><p>Medals, credits and upgrades don't count here, so every run starts fair.${s?.n ? ` You have won ${s.won} of ${s.n} ${s.n === 1 ? 'run' : 'runs'}.` : ''}</p></div><div class="row"><button class="btn go" data-a="newRun" autofocus>Start a run</button><button class="btn" data-a="short">Practice race</button><button class="btn" data-a="title">Back</button></div></section>`, () => this.title());
  }
  newRun() { Run.begin(); this.run(); }
  rideRun() { this.g.start(Run.load().ev); }
  endRun() { if (!this.sure) { this.sure = true; this.run(); $('#ui [data-a=endRun]').focus(); return; } this.sure = false; C.save.run = null; C.store(); this.run(); }
  /** `risk` 1 marks the life that is at stake or has just gone. */
  lives(n, risk) { return `<span class="lives" aria-label="${n} of 3 lives left">${[0, 1, 2].map(i => `<i class="${i < n ? 'on' : ''}${risk && i === (risk === 2 ? n : n - 1) ? risk === 2 ? ' gone' : ' risk' : ''}">${ICON.life}</i>`).join('')}<b>${n ? `${n} ${n === 1 ? 'life' : 'lives'} left` : 'No lives left'}</b></span>`; }
  build(d) {
    const row = (id, key, s) => `<li data-s="${s}" class="${id ? kindOf(id) : 'none'}"><i>${id ? ICON[id] : ''}</i><b>${id ? nameOf(id) + (d.lv[id] > 1 ? ' II' : '') : 'Empty'}</b><small>${key}</small></li>`;
    const box = (t, n, h) => `<div style="--n:${n}"><h4>${t}</h4><ul class="build">${h}</ul></div>`;
    return `<div class="loadout">${box('Abilities, on a button', 2, row(d.kit[0], `Press ${say('{power}')}`, 'k0') + row(d.kit[1], `Press ${say('{shove}')}`, 'k1'))}${box('Reflex, automatic', 1, row(d.reflex, 'Works by itself', 'reflex'))}${box('Gear, always on', 4, Object.keys(SLOT).map(s => row(d.gear[s], SLOT[s], s)).join(''))}</div>`;
  }
  /** One of three. */
  runPick() {
    const R = Run.load(), d = R.d, o = d.offers[0], left = d.offers.length, title = o.kind === 'ability' ? 'Pick an ability' : o.kind === 'gear' ? 'Pick your gear' : 'Pick one to keep going';
    const where = id => POWERS[id] ? R.has(id) ? 'Stays on its button' : `Goes on ${say('{power}')} or ${say('{shove}')}, you choose` : REFLEX[id] ? 'Works by itself, needs no button' : `${SLOT[GEAR[id].slot]} slot, needs no button`, text = id => { const p = POWERS[id], x = REFLEX[id], g = GEAR[id]; return p ? `<p>${p.d}</p><p class="plus">Lit Fuse: ${p.blast.toLowerCase()}</p>` : x ? `<p>${x.d}</p><p class="plus">Costs nothing</p>` : `<p class="plus">${g.up}</p><p class="minus">${g.down}</p>`; };
    this.show('pick', `<section class="page run"><div class="head"><h2>${title}</h2>${left > 1 ? '<span class="found">Gear comes next</span>' : ''}${this.lives(d.lives)}</div><div class="picks">${o.items.map((id, i) => { const m = R.has(id) ? null : R.mate(id), n = R.note(id); return `<button data-a="take:${id}" ${i ? '' : 'autofocus'} class="${kindOf(id)}"><i>${ICON[id]}</i><small>${POWERS[id] ? 'Ability' : REFLEX[id] ? 'Reflex' : SLOT[GEAR[id].slot]}</small><b>${nameOf(id)}${R.has(id) ? ' II' : ''}</b>${text(id)}${m ? `<em>Works with your ${nameOf(m)}</em>` : ''}<span class="goes">${where(id)}</span>${n ? `<em class="note">${n}</em>` : ''}</button>`; }).join('')}</div><div class="slots">${this.build(d)}</div><div class="row"><button class="btn" data-a="skip">Take nothing</button></div></section>`, () => this.title());
  }
  /** Light up the slots the highlighted item can go in. */
  aim(b) {
    const id = b?.dataset?.a?.match(/^take:([a-z]+)$/)?.[1], d = C.save.run; if (this.screen !== 'pick' || !d) return; const R = Run.load();
    const S = !id ? [] : R.has(id) ? [[d.kit[0], 'k0'], [d.kit[1], 'k1'], [d.reflex, 'reflex'], ...Object.keys(SLOT).map(s => [d.gear[s], s])].filter(x => x[0] === id).map(x => x[1]) : POWERS[id] ? ['k0', 'k1'] : REFLEX[id] ? ['reflex'] : [GEAR[id].slot];
    document.querySelectorAll('.build li').forEach(e => e.classList.toggle('here', S.includes(e.dataset.s)));
  }
  take(a) { const [id, slot] = a.split('-'), R = Run.load(); if (!R.take(id, slot === undefined ? undefined : +slot)) return this.swap(id); this.g.audio.fx('pick'); this.run(); }
  skip() { Run.load().done(); this.run(); }
  /** A new ability needs one of the two buttons. */
  swap(id) {
    const d = Run.load().d, b = (s, k) => `<button data-a="take:${id}-${s}" ${s ? 'autofocus' : ''}><span class="goes">Put it on ${say(k)}</span><small>You lose</small><i>${ICON[d.kit[s]]}</i><b>${nameOf(d.kit[s])}${d.lv[d.kit[s]] > 1 ? ' II' : ''}</b><p>${POWERS[d.kit[s]].d}</p></button>`;
    this.show('swap', `<section class="page run"><div class="head"><h2>Which button for ${nameOf(id)}?</h2></div><div class="picks two">${b(0, '{power}')}${b(1, '{shove}')}</div><div class="row"><button class="btn" data-a="runPick">Back</button></div></section>`, () => this.runPick());
  }
  runOver() {
    const d = C.save.run, w = d.over === 'won', b = boss(), t = d.log.filter(l => l.win).reduce((a, l) => a + l.time, 0);
    this.show('runOver', `<section class="page run"><div class="head"><h2>${w ? `You beat ${b.name}` : 'The run ends here'}</h2></div><div class="runmap"><div><ol class="stops">${STOPS.map((s, i) => { const L = d.log.filter(l => l.stop === i); return `<li class="${L.some(l => l.win) ? 'won' : ''}"><b>${s.name}</b><span>${L.length ? L.map(l => ORD[l.place]).join(', then ') : 'Not reached'}</span></li>`; }).join('')}</ol><p>${w ? `Peak to town in ${fmtTime(t)}${d.lives === 3 ? ' without losing a life' : `, with ${d.lives} ${d.lives === 1 ? 'life' : 'lives'} left`}.` : 'Three lives gone. The next run deals you something else.'} You have won ${C.save.runs.won} of ${C.save.runs.n} ${C.save.runs.n === 1 ? 'run' : 'runs'}.</p></div><div><h3>What you carried</h3>${this.build(d)}</div></div><div class="row"><button class="btn go" data-a="newRun" autofocus>New run</button><button class="btn" data-a="title">Title</button></div></section>`, () => this.title());
  }
  /** Pick what sits on the two ability buttons, then race. */
  short(focus) {
    const k = C.save.kit, col = (slot, ids, key, t) => `<div><h3>${say(key)} ${t}</h3>${ids.map(id => { const p = POWERS[id]; return `<button data-a="kit:${slot}-${id}" id="k-${slot}-${id}" class="${k[slot] === id ? 'on' : ''}" aria-pressed="${k[slot] === id}"><b>${p.name}</b><span>${p.d}</span><small>${p.free ? 'Free' : `One segment. With the Fuse lit: ${p.blast.toLowerCase()}`}</small></button>`; }).join('')}</div>`;
    this.show('short', `<section class="page"><div class="head"><h2>Practice race</h2><button class="btn go" data-a="goShort" autofocus>Drop in</button><button class="btn" data-a="shuffle">Shuffle</button><button class="btn" data-a="run">Back</button></div><div class="kitpick"><p>One race in town to try the abilities. Tricks fill the Fuse, which has three segments. Spend one on an ability or on about two seconds of boost. Rivals do the same, and your Snow Shell blocks one hit. Land a clean trick to rebuild it. Medals, credits and upgrades don't count here.</p>${col(0, FIRE, '{power}', 'First ability')}${col(1, ['shove', ...FIRE], '{shove}', 'Second ability')}</div></section>`, () => this.run(), focus);
  }
  kit(a) { const [s, id] = a.split('-'), k = C.save.kit, o = 1 - s; if (k[o] === id) k[o] = k[s] === 'shove' ? FIRE.find(x => x !== id) : k[s]; k[s] = id; C.store(); this.short(`#k-${s}-${id}`); }
  shuffle() { const f = [...FIRE].sort(() => Math.random() - .5), b = ['shove', ...FIRE].filter(x => x !== f[0]); C.save.kit = [f[0], b[Math.random() * b.length | 0]]; C.store(); this.short('.go'); }
  goShort() { this.g.start(C.SHORT); }
  free() {
    const n = C.medalCount(), b = (z, s, t) => `<button data-a="ride:${s}" ${n < C.NEED[z] ? 'disabled' : ''}>${t}${n < C.NEED[z] ? ` (${C.NEED[z]} medals)` : ''}</button>`;
    this.show('free', `<section class="title"><h2 style="font-size:clamp(34px,5vw,70px)">Drop in where?</h2><p style="max-width:44ch;font-size:19px;margin:6px 0 12px">No clock and no judges. Every start runs all the way down.</p><div class="menu">${b('neon', M.Z2 + 30, 'Neonfall')}${b('timber', M.Z1 + 20, 'Ember Timber')}${b('crown', 20, `The Crown, ${(M.FINISH / 1000).toFixed(0)} km`)}${COURSES.map(c => `<button data-a="ride:${c.id}">${c.name}</button>`).join('')}<button data-a="title">Back</button></div></section>`, () => this.title());
  }
  ride(s) { const c = courseOf(s), like = c && C.EVENTS.find(e => e.course === s && e.rule); if (c) { this.g.start({ id: 'free', type: 'free', name: 'Freeride', course: s, rule: like?.rule, from: 20, to: M.sectionStart(c, c.finish) + 300, zone: s, goals: [] }); return; } this.g.start({ id: 'free', type: 'free', name: 'Freeride', from: +s, to: M.FINISH, zone: M.zoneAt(+s).id, goals: [] }); }
  map(sel) {
    if (M.course !== M.MAIN) this.g.attract();
    const n = C.medalCount(), pts = []; const k = [980, 700]; for (let s = 0; s <= M.FINISH + 50; s += 50) { const w = M.toWorld(s, 0, {}); pts.push([w.x, M.baseY(s)]); }
    const xs = pts.map(p => p[0]), x0 = Math.min(...xs), x1 = Math.max(...xs), X = x => 330 + (x - x0) / (x1 - x0) * 330, Yy = y => 78 + (y / pts.at(-1)[1]) * 560, at = s => { const p = pts[Math.round(s / 50)]; return [X(p[0]), Yy(p[1])]; };
    const seg = (a, b) => 'M' + pts.slice(a / 50, b / 50 + 1).map(p => `${X(p[0]).toFixed(1)} ${Yy(p[1]).toFixed(1)}`).join('L');
    const top = at(0), svg = `<svg viewBox="0 0 980 700" role="img" aria-label="The mountain with its three areas"><path d="M0 700L150 470L250 500L${top[0] - 60} 150L${top[0]} 48L${top[0] + 70} 170L760 430L830 400L980 640L980 700Z" fill="#dfeff6"/><path d="M${top[0]} 48L${top[0] + 70} 170L760 430L830 400L980 640L980 700L640 700L560 430L${top[0] + 24} 210Z" fill="#a9cbdc"/><path d="M0 700L150 470L190 482L120 700Z" fill="#a9cbdc"/>${Array.from({ length: 74 }, (_, i) => { const t = (i * .618) % 1, y = 330 + t * 230, sd = i % 2 ? 1 : -1, cx = 480 + sd * (120 + (i * 37 % 200)); return `<path d="M${cx} ${y - 26}l11 30h-22z" fill="#1d5c52"/>`; }).join('')}${Array.from({ length: 26 }, (_, i) => { const x = 130 + i * 29, h = 16 + (i * 23 % 34); return Math.abs(x - at(M.X(8000))[0]) < 34 ? '' : `<path d="M${x} ${676 - h}h21v${h + 10}h-21z" fill="#0d3542"/><path d="M${x + 5} ${682 - h}h4v5h-4zM${x + 12} ${690 - h}h4v5h-4z" fill="#ffe14d"/>`; }).join('')}
      <path d="${seg(0, M.FINISH)}" fill="none" stroke="#04222b" stroke-width="17" stroke-linejoin="round" stroke-linecap="round"/><path d="${seg(0, M.Z1)}" fill="none" stroke="#35b9ff" stroke-width="9" stroke-linecap="round"/><path d="${seg(M.Z1, M.Z2)}" fill="none" stroke="#ff8a2e" stroke-width="9" stroke-linecap="round"/><path d="${seg(M.Z2, M.FINISH)}" fill="none" stroke="#19f0c8" stroke-width="9" stroke-linecap="round"/>
      ${[['The Crown', M.Z1 * .46, '#35b9ff'], ['Ember Timber', (M.Z1 + M.Z2) / 2, '#ff8a2e'], ['Neonfall', (M.Z2 + M.FINISH) / 2, '#19f0c8']].map(([t, s, c]) => { const p = at(s); return `<g transform="translate(${p[0] + 34} ${p[1]})"><path d="M-10 0L6 -21H${t.length * 15.5 + 34}V21H6Z" fill="#04222b"/><text x="17" y="8" font-family="Dela Gothic One,Impact,sans-serif" font-size="23" fill="${c}">${t}</text></g>`; }).join('')}<circle cx="${top[0]}" cy="${top[1]}" r="10" fill="#ff4b1f" stroke="#fff" stroke-width="4"/></svg>`;
    const zone = z => { const lock = n < C.NEED[z]; return `<h3>${C.PLACE[z]}<small>${lock ? `Opens at ${C.NEED[z]} medals, you have ${n}` : ''}</small></h3>${C.EVENTS.filter(e => e.zone === z).map(e => `<button class="ev" data-a="brief:${e.id}" id="ev-${e.id}" ${lock ? 'disabled' : ''}>${medal(C.save.medals[e.id])}<b>${e.name}</b>${typeTag(e.type)}</button>`).join('')}`; };
    this.show('map', `<section class="page"><div class="head"><h2>Powderkeg Peak</h2><span class="found">Side routes ${Object.keys(C.save.routes).length}/${ROUTES.length}</span><span class="cash">${fmtNum(C.save.cash)} cr</span><button class="btn" data-a="riders">Riders</button><button class="btn" data-a="title">Back</button></div><div class="map">${svg}<div class="events">${['neon', 'timber', 'crown', 'all'].map(zone).join('')}</div></div></section>`, () => this.title(), sel ? '#ev-' + sel : C.EVENTS.filter(e => !e.course && !e.group && n >= C.needOf(e) && !C.save.medals[e.id]).map(e => '#ev-' + e.id)[0] || '.ev');
  }
  brief(id) {
    const e = C.EVENTS.find(x => x.id === id), b = C.save.best[id];
    const goals = C.byPlace(e) ? ['3rd', '2nd', '1st'] : e.goals.map(x => C.valueText(e, x));
    this.g.preview(e); this.show('brief', `<section class="page clear"><div class="head"><h2></h2></div><div class="brief">${typeTag(e.type, 'big')}${C.TYPE[e.type] === e.name ? '' : `<h2>${e.name}</h2>`}${mapTag(`${C.mapOf(e)}${e.type === 'copy' ? '' : `, ${((e.to - e.from) / 1000).toFixed(1)} km`}`, 'big')}<p class="rule">${C.HOW[e.type]}</p><p>${e.blurb}</p>${e.rules ? `<p class="rules">${e.rules}</p>` : ''}${e.type === 'race' && grudges().length ? `<p class="word" style="--c:#ff4b2f"><b>${grudges().map(d => d.name).join(' and ')}</b> ${grudges().length > 1 ? 'have' : 'has'} a grudge against you.</p>` : ''}<div class="goals">${goals.map((x, i) => `<span>${medal(i + 1)}${x}</span>`).join('')}</div><p>${b === undefined ? 'No result yet' : 'Your best: ' + this.bestText(e, b)}. Riding as ${this.g.rider().name}.</p><div style="display:flex;gap:10px;flex-wrap:wrap"><button class="btn go" data-a="go:${id}" autofocus>Drop in</button><button class="btn" data-a="riders:${id}">Change rider</button><button class="btn" data-a="list:${id}">Back</button></div></div><p></p></section>`, () => this.list(id), '.go');
  }
  go(id) { this.g.start(C.EVENTS.find(x => x.id === id)); }
  riders(ret, btn, focus) {
    if (ret !== undefined) this.ret = ret; else if (this.screen !== 'riders') this.ret = this.screen === 'map' ? 'map' : ''; const S = C.save, r = this.g.rider(), n = C.medalCount(), u = S.ups[r.id] || {}, st = C.riderStats(r); this.g.showRider(r);
    this.show('riders', `<section class="page clear"><div class="head"><h2>${r.full}</h2><span class="cash">${fmtNum(S.cash)} cr</span></div><div class="col"><div class="riders">${C.RIDERS.map(x => { const lock = (x.need || 0) > n; return `<button data-a="pick:${x.id}" id="r-${x.id}" class="${x === r ? 'on' : ''}" ${lock ? 'disabled' : ''}>${x.name}${lock ? ` (${x.need} medals)` : ''}</button>`; }).join('')}</div><p style="font-size:20px">${r.bio} From ${r.from}. Signature trick: ${['Propeller', 'Comet', 'Six String', 'Sawblade', 'Handstand', 'Boomerang'][r.sig]}.</p>${C.UPS.map(([k, t, d]) => { const l = u[k] || 0, max = st[k] >= 10, c = C.upCost(l); return `<div class="stat" title="${d}"><span>${t}</span><div><i style="width:${r.stats[k] * 10}%"></i><em style="left:${r.stats[k] * 10}%;width:${(st[k] - r.stats[k]) * 10}%"></em></div>${max ? '<b>Maxed</b>' : `<button class="btn" data-a="buy:${k}" id="u-${k}" ${S.cash < c ? 'disabled' : ''}>+1 for ${fmtNum(c)}</button>`}</div>`; }).join('')}<p style="color:var(--mute)">Medals and tricks earn credits. Upgrades stay with the rider.</p><div><button class="btn" data-a="leave">Done</button></div></div><p></p></section>`, () => this.leave(), focus || `#r-${r.id}`);
  }
  leave() { this.g.hideRider(); if (this.ret === 'map') this.map(); else if (this.ret === 'items') this.items(); else if (this.ret) this.brief(this.ret); else this.title(); }
  pick(id) { C.save.rider = id; C.store(); this.riders(undefined, null, '#r-' + id); }
  buy(k) { const r = this.g.rider(), u = C.save.ups[r.id] ||= {}, c = C.upCost(u[k] || 0); if (C.save.cash < c) return; C.save.cash -= c; u[k] = (u[k] || 0) + 1; C.store(); this.riders(undefined, null, '#u-' + k); }
  how(from) {
    if (from) this.howFrom = from; const pad = prompts.pad, tab = this.howTab || (scheme() === pad ? 'pad' : 'keys'), set = tab === 'pad' ? pad : 'wasd', K = t => say(t, set), kb = tab === 'keys';
    const box = (t, sub, rows) => `<div class="moves"><h3>${t}</h3><p>${K(sub)}</p><ul>${rows.map(([k, n, d]) => `<li><span class="btns">${K(k)}</span><b>${n}</b>${d ? `<small>${K(d)}</small>` : ''}</li>`).join('')}</ul></div>`;
    const seq = (n, steps, w) => `<li><b>${n}</b><span class="seq">${steps.map(x => `<i>${K(x)}</i>`).join('<em></em>')}</span><small>${w}</small></li>`;
    this.show('how', `<section class="page"><div class="head"><h2>Controls and combos</h2><div class="tabs">${[['ps', 'PlayStation'], ['xbox', 'Xbox'], ['keys', 'Keyboard and mouse']].map(([k, n]) => `<button data-a="howSet:${k}" id="h-${k}" class="${(kb ? 'keys' : pad) === k ? 'on' : ''}" ${(kb ? 'keys' : pad) === k ? 'autofocus' : ''}>${n}</button>`).join('')}</div><button class="btn" data-a="leaveHow">Back</button></div><div id="check"></div><div class="howto">
      ${box('On the snow', 'Tricks and corners fill the Fuse, boost spends it', [['{lr}', 'Carve'], ['{up}', 'Tuck', 'Faster, but hardly turns'], ['{down}', 'Brake', 'With {lr} it slashes'], ['{drift}', 'Drift', 'Hold in a corner, let go for a push'], ['{jump}', 'Jump', 'Hold to load, let go at the lip'], [kb ? '{boost} {mr}' : '{boost}', 'Boost'], ['{nose} {tail}', 'Butter', 'After a landing. Carries the combo'], ['{drift}', 'Revert', 'Tap it as you land']])}
      ${box('In the air', 'Let go of everything before you land', [['{lr}', 'Spin'], ['{ud}', 'Flip', '{up} front, {down} back'], ['{drift}', 'Steer', 'With {lr}, no spin'], [kb ? '{g1} {ml}' : '{g1}', 'Indy grab'], ['{g2}', 'Mute grab'], ['{g4}', 'Method grab'], ['{g8}', 'Stalefish grab'], kb ? ['{g1} + {g4}', 'More grabs', 'Hold two of them'] : ['{pressin}', 'More grabs', 'Slanted directions, or pressed in']])}
      ${box('On a rail', 'Jump and come down on top to get on', [['{lr}', 'Balance', 'Push away from the needle'], ['{nose}', 'Nosepress'], ['{tail}', 'Tailpress'], ['{slideL}', 'Boardslide', 'Or land a quarter turn'], ['{slideR}', 'Bluntslide'], ['{jump}', 'Tap to hop, hold to leave', 'Spin on the way']])}
      ${box('Any time', 'Items in item races, abilities in Short Fuse', [['{shove}', 'Shove a rival', 'Or your second ability'], ['{power}', 'Use your item', 'Or your first ability'], ['{look}', 'Look back'], ['{reset}', 'Back on the track'], ['{pause}', 'Pause']])}</div>
      <ul class="combos">${seq('Perfect pop', ['Hold {jump}', 'Let go right at the lip'], 'Higher, with a push')}${seq('720 Indy', ['{jump}', '{right} + {g1}', 'Let go', 'Land'], 'Two moves in one trick score more')}${seq('Backflip Method', ['{jump}', '{down} + {g4}', 'Let go', 'Land'], 'Press the direction once you are in the air')}${seq('Long combo', ['Trick', 'Land, tap {drift}', '{jump}', 'Trick'], 'Each new trick raises the multiplier, up to ten times')}${seq('Rail combo', ['{jump} onto it', '{nose}', '{slideL}', '{jump} + {right}'], 'Each kind of grind counts once per rail')}${seq('Signature trick', ['Fuse lit', 'Big jump', 'Hold {boost} + {g1}'], 'Four of them make you stronger, nine give a minute of free boost')}</ul></section>`, () => this.leaveHow());
  }
  /** Lights up whatever arrives, so a key that something else has taken shows at once. Called every frame while the screen is open. */
  check() {
    const el = $('#check'); if (!el) return; const a = arriving(), N = PADNAMES[prompts.pad], dir = [a.x < -.3 ? 'left' : a.x > .3 ? 'right' : '', a.y < -.3 ? 'up' : a.y > .3 ? 'down' : ''].filter(Boolean).join(' and '), rdir = [a.rx < -.3 ? 'left' : a.rx > .3 ? 'right' : '', a.ry < -.3 ? 'up' : a.ry > .3 ? 'down' : ''].filter(Boolean).join(' and '), on = [...a.keys, ...a.buttons.map(i => N[i] || 'Button ' + (i + 1)), ...(dir ? ['Left stick ' + dir] : []), ...(rdir ? ['Right stick ' + rdir] : [])];
    const html = `<b>${on.length ? 'Working' : 'Test your keys'}</b><span>${on.length ? on.map(k => `<span class="key">${esc(k)}</span>`).join(' ') : 'Hold any key or button. It shows up here if the game can see it.'}</span><small>If a key never shows up, a browser extension such as Vimium is probably using it. Turn the extension off for this page, or steer with the arrow keys.${a.pad ? ` Controller found: ${esc(a.pad)}.` : ''}</small>`;
    if (html !== this.checkWas || !el.firstChild) el.innerHTML = this.checkWas = html;
  }
  howSet(k) { this.howTab = k === 'keys' ? 'keys' : 'pad'; if (k !== 'keys') { C.save.opt.pad = prompts.pad = k; C.store(); } this.how(); $('#h-' + k)?.focus(); }
  leaveHow() { const from = this.howFrom, o = from === 'options'; this.howFrom = null; if (o) this.options(); else if (this.g.ev && this.g.state === 'play') this.pauseMenu(); else if (from === 'lab') this.lab(); else this.title(); }
  pauseMenu() { this.show('pause', `<section class="over"><h2>${this.g.ev?.net ? 'The race goes on' : 'Paused'}</h2>${this.g.ev && !this.g.ev.tutor ? mapTag(C.mapOf(this.g.ev), 'big') : ''}<div class="menu"><button data-a="pause" autofocus>Keep riding</button>${this.g.ev?.run || this.g.ev?.net || this.g.ev?.brown ? '' : '<button data-a="retry">Start over</button>'}<button data-a="${this.g.ev?.brown ? 'brownHow:pause' : 'how'}">${this.g.ev?.brown ? 'Controls and rules' : 'Controls and combos'}</button><button data-a="options:x">Options</button>${this.g.ev?.run ? '<button data-a="giveUp">Give up this race: costs a life</button>' : `${this.g.ev?.brown || this.g.ev?.type === 'free' || this.g.ev?.type === 'school' ? '' : '<button data-a="quit">Leave this event</button>'}<button data-a="toMain">Leave to the main menu${this.g.ev?.brown ? `<small>${this.g.ev.tutor ? 'You can start the tutorial again whenever you like.' : this.leaving()}</small>` : ''}</button>`}</div></section>`, () => this.g.pause(false)); }
  /** Leaving a run's race costs a life, so ask first. */
  giveUp() {
    const n = this.g.run.d.lives; this.show('giveUp', `<section class="over"><h2>Give up this race?</h2>${this.lives(n, 1)}<p class="big">${n > 1 ? `It costs one of your ${n === 2 ? 'two' : 'three'} lives. You can ride the same race again.` : 'This is your last life. The run ends here.'}</p><div class="menu"><button data-a="pause" autofocus>Keep riding</button><button data-a="quit">Give up and lose a life</button></div></section>`, () => this.pauseMenu());
  }
  /** The moment a life is lost: what happened, and what is left. */
  lostLife(n, why) { const e = $('#lost'); e.innerHTML = `<div><b>${n ? 'You lost a life' : 'Your last life is gone'}</b>${this.lives(n, 2)}<p>${why}</p></div>`; e.className = 'on'; }
  results(r) {
    const e = r.ev, m = ['', 'Bronze', 'Silver', 'Gold'][r.medal]; const head = e.type === 'free' ? 'Base camp' : e.type === 'spark' ? C.valueText(e, r.score) : e.type === 'gates' ? fmtTime(r.time) : C.byPlace(e) ? ['', 'First', 'Second', 'Third', 'Fourth', 'Fifth', 'Sixth'][r.place] : r.caught ? 'Buried' : m || 'No medal';
    const fact = (t, v) => `<span><b>${v}</b>${t}</span>`; const nxt = C.EVENTS.find(x => !!x.group === !!e.group && x.course === (x.group ? x.course : e.course) && C.medalCount() >= C.needOf(x) && !C.save.medals[x.id]);
    this.show('results', `<section class="res"><div class="where"><b>${e.name}</b>${C.COLOR[e.type] ? typeTag(e.items ? 'item' : e.type) : ''}${C.mapOf(e) === e.name ? '' : mapTag(C.mapOf(e))}</div><h2>${head}</h2>${r.run ? `<p class="verdict ${r.win ? 'win' : 'lose'}">${r.win ? r.boss ? `You beat ${r.boss.name} and won the run.` : 'You move on, with a new ability and a piece of gear.' : `${r.boss ? `${r.boss.name} stayed ahead of you.` : 'Not in the top three.'} You lost a life.`}</p>${this.lives(r.run.lives, r.win ? 0 : 2)}` : ''}${r.medal ? `<div class="award">${medal(r.medal, 'big')}<span>${m}. ${fmtNum(r.cash)} credits earned${r.isBest ? ', and a new best' : ''}.${r.opened ? ` ${r.opened} is open.` : ''}</span></div>` : `<div class="award"><span>${e.items ? `You used ${r.tally.used} ${r.tally.used === 1 ? 'item' : 'items'}, hit rivals ${times(r.tally.hits)} and were hit ${times(r.tally.taken)}. ${fmtNum(r.cash)} credits earned.` : e.short ? `You used ${r.tally.used} ${r.tally.used === 1 ? 'ability' : 'abilities'}, hit rivals ${times(r.tally.hits)} and were hit ${times(r.tally.taken)}. ${r.tally.blocked ? `Your shell blocked ${r.tally.blocked}.` : ''}` : `${fmtNum(r.cash)} credits earned${r.isBest ? ', and a new best' : ''}.`}</span></div>`}${r.word ? `<p class="word" style="--c:${r.word.def.look.jacket}"><b>${r.word.def.name}</b> ${r.word.line}${r.word.mad ? '<small>Still has a grudge. Expect them next race.</small>' : ''}</p>` : ''}${r.close ? `<p style="font-size:24px;color:var(--lemon)">${r.close}</p>` : ''}${r.table ? `<table>${r.table.map((x, i) => `<tr class="${x.me ? 'me' : ''}"><td>${i + 1}</td><td>${x.name}</td><td>${x.v}</td></tr>`).join('')}</table>` : ''}<div class="facts">${fact('Time', fmtTime(r.time))}${e.items ? fact('Boxes', r.tally.boxes) + fact('Best time', fmtTime(C.save.items[e.course].t)) : fact('Score', fmtNum(r.points)) + fact('Best trick', r.bestTrick.name || 'None') + fact('Best combo', fmtNum(r.combo)) + fact('Longest air', r.air.toFixed(1) + ' s')}${fact('Top speed', Math.round(speedIn(r.top)) + ' ' + unit())}</div><div class="row">${e.net ? '<button class="btn go" data-a="quit" autofocus>Back to the others</button>' : e.items ? `<button class="btn go" data-a="retry" autofocus>Ride it again</button><button class="btn" data-a="items">Item race menu</button>` : ''}${nxt && !e.short && r.medal && nxt.id !== e.id ? `<button class="btn go" data-a="brief:${nxt.id}" autofocus>Next: ${nxt.name}</button>` : ''}${r.run ? '<button class="btn go" data-a="quit" autofocus>' + (r.run.over ? 'See the run' : r.win ? 'Pick your items' : 'Pick an item') + '</button>' : ''}${r.run || e.items ? '' : `<button class="btn ${r.medal ? '' : 'go'}" data-a="retry">Ride it again</button>`}${r.run || e.items ? '' : e.short ? '<button class="btn" data-a="short">Change abilities</button>' : `<button class="btn" data-a="list:${e.id}">${e.group ? 'Game modes' : 'The mountain'}</button>`}<button class="btn" data-a="title">Title</button></div></section>`, () => r.run || e.net ? this.g.quit() : e.items ? this.items() : e.short ? this.short() : this.list(e.id), '.go');
  }

  // ---- HUD ----
  hudStart(ev, racers) {
    this.h = { pos: $('#pos'), pb: $('#pos b'), ps: $('#pos span'), clock: $('#clock'), sb: $('#score b'), goal: $('#goal'), sp: $('#speed b'), bar: $('#bar i'), tip2: $('#bar em'), fuse: $('#fuse'), fl: $('#fuselabel'), ch: $('#charges'), combo: $('#combo'), ct: $('#ctricks'), cp: $('#cpts'), cbar: $('#ctime'), air: $('#airtrick'), turn: $('#turning'), call: $('#call'), tip: $('#tip'), line: $('#line'), place: $('#place'), board: $('#board'), small: $('#small') };
    const it = !!ev.items; $('#hud').classList.toggle('items', it); $('#hud').classList.toggle('brown', !!ev.brown); const md = this.h.md = !!this.g.mode, ar = !!this.g.arsenal; $('#hud').classList.toggle('modes', md); this.h.board.innerHTML = md ? '<span></span><b></b><i><em></em></i><small></small><ul></ul>' : ''; this.h.board.className = ''; this.h.small.className = ''; $('#item').hidden = !it; $('#item').className = ''; const pw = !!ev.short; this.h.kit = $('#kit'); this.h.threat = $('#threat'); this.h.rival = $('#rival'); this.h.rival.textContent = ''; $('#chat').className = ''; this.landT = 0; this.h.kit.hidden = !pw && !ar; this.h.kit.className = ar ? 'arms' : ''; this.h.ch.hidden = pw || ar || !!ev.brown; this.h.bar.parentElement.classList.toggle('three', pw || ar || !!ev.brown); this.h.threat.className = ''; this.kitKey = ''; document.querySelectorAll('#touch [data-t=fire], #touch [data-t=shove]').forEach(b => { b.hidden = !pw && !ar && !ev.brown && !(it && b.dataset.t === 'fire'); });
    const h = this.h; h.pos.hidden = racers.length < 2 || ev.type === 'free' || h.md; h.line.hidden = ev.type === 'school'; h.line.innerHTML = racers.map((r, i) => i ? `<i style="--c:${r.def.look.jacket}"></i>` : '<i id="me"></i>').join(''); h.dots = [...h.line.children]; h.ch.innerHTML = '<i></i>'.repeat(9); h.cs = [...h.ch.children];
    h.goal.textContent = ''; h.stake = $('#stake'); h.bal = $('#bal'); h.bal.className = ''; h.needle = $('#bal .needle'); $('#lost').className = ''; const run = ev.run && this.g.run.d; h.stake.hidden = ev.type !== 'race' || it || ev.brown || (!!ev.short && !run); h.stake.innerHTML = `${run ? this.lives(run.lives) : ''}<span></span>`; if (ev.brown) this.brownStart(ev); else this.intro(ev, run); h.combo.className = ''; h.air.textContent = ''; h.tip.className = ''; h.call.className = ''; this.tipT = 0; this.shown = 0; this.sec = null; this.bankT = 0; this.cache = {};
  }
  /** At the start line: what kind of event this is and what counts. */
  intro(ev, run) {
    const e = $('#intro'), t = ev.items ? 'item' : ev.type; if (t === 'free' || t === 'school') { e.innerHTML = `<div style="--c:#7fe0ff"><b>${ev.name}</b>${mapTag(C.mapOf(ev), 'big')}</div>`; e.className = 'on'; return; } if (!C.COLOR[t]) { e.className = ''; return; }
    const rule = run ? ev.boss ? `Finish ahead of ${boss().name}, or lose a life` : 'Finish in the top three, or lose a life' : ev.short ? 'Try your abilities. Nothing is at stake' : C.HOW[t], goals = !run && ev.goals?.length ? ev.goals.map((x, i) => `<span>${medal(i + 1)}${C.valueText(ev, x)}</span>`).join('') : C.byPlace(ev) && !run && !ev.short && !ev.items ? ['3rd', '2nd', '1st'].map((x, i) => `<span>${medal(i + 1)}${x}</span>`).join('') : '';
    e.innerHTML = `<div style="--c:${C.COLOR[t]}"><i>${ICON[t]}</i><b>${C.TYPE[t]}</b>${mapTag(C.mapOf(ev), 'big')}${run ? `<small>Race ${run.stop + 1} of 3</small>` : ev.items || C.TYPE[t] === ev.name || C.mapOf(ev) === ev.name ? '' : `<small>${ev.name}</small>`}<p>${rule}</p>${goals ? `<div class="goals">${goals}</div>` : ''}${run ? this.lives(run.lives, 1) : ''}</div>`; e.className = 'on';
  }
  introDone() { const e = $('#intro'); if (e.className === 'on') e.className = 'off'; }
  /** Is the player's place good enough right now? */
  stake(ev, st, racers) {
    const h = this.h; if (h.stake.hidden) return; const run = ev.run, b = run && ev.boss ? racers.find(r => r.boss) : null, good = b ? b.sim.s < this.g.me.sim.s : st.place <= 3;
    const t = run ? good ? b ? `Safe, ahead of ${b.def.name}` : 'Safe, in the top three' : b ? `${b.def.name} is ahead: you would lose a life` : `${ORD[st.place]} loses a life. Get to 3rd` : good ? `On course for ${['', 'gold', 'silver', 'bronze'][st.place]}` : 'No medal. Get to 3rd'; const k = t + good;
    if (this.cache.stake !== k) { this.cache.stake = k; h.stake.lastChild.textContent = t; h.stake.className = good ? 'good' : 'bad'; }
  }
  /** The needle over the rider's head on rails and in butters. */
  balance(S) {
    const h = this.h, on = (S.mode === 'rail' && !S.super) || (S.press && S.mode === 'ground' && S.pressT > .15), k = Math.abs(S.bal || 0), c = on ? k > .62 ? 'on bad' : k > .34 ? 'on warn' : 'on' : ''; if (h.bal.className !== c) h.bal.className = c; if (!on) return;
    h.needle.style.transform = `rotate(${(clamp(S.bal, -1, 1) * 62).toFixed(1)}deg)`; const n = C.save.seen.poise || 0, t = n < 8 ? k > .3 ? say(S.bal > 0 ? '{left}' : '{right}') : '' : ''; if (this.cache.bt !== t) { this.cache.bt = t; h.bal.lastElementChild.innerHTML = t; }
  }
  set(k, el, v) { if (this.cache[k] !== v) { this.cache[k] = v; el.textContent = v; } }
  hud(S, ev, st, racers, dt) {
    const sc = scheme(); if (sc !== this.menuFor) { this.menuFor = sc; $('#menubtn').innerHTML = `${say('{pause}')} Menu`; }
    const h = this.h; if (!h) return;
    if (st.time > .1) this.introDone(); this.stake(ev, st, racers); this.balance(S);
    if (!h.pos.hidden) { this.set('p', h.pb, st.place); this.set('ps', h.ps, ['', 'st', 'nd', 'rd', 'th', 'th', 'th'][st.place]); }
    if (!h.md && !ev.brown) this.set('t', h.clock, fmtTime(st.time)); this.shown = lerp(this.shown, S.score, 1 - Math.exp(-9 * dt)); this.set('s', h.sb, fmtNum(Math.round(this.shown / 10) * 10 + (Math.abs(S.score - this.shown) < 6 ? S.score - Math.round(this.shown / 10) * 10 : 0)));
    if (h.md) { const i = ev.goals.findIndex(x => C.byTime(ev) ? this.bv <= x : this.bv < x), k = C.byTime(ev) ? [2, 1, 0].find(i => this.bv <= ev.goals[i]) : i; this.set('g', h.goal, !ev.goals.length ? '' : k === undefined || k < 0 ? C.byTime(ev) ? 'Past the bronze time' : 'Past the gold mark' : `${['Bronze', 'Silver', 'Gold'][k]} at ${C.valueText(ev, ev.goals[k])}`); } else if (ev.goals?.length && ev.type !== 'slide') { const i = ev.goals.findIndex(x => S.score < x); this.set('g', h.goal, i < 0 ? 'Gold score reached' : `${['Bronze', 'Silver', 'Gold'][i]} at ${fmtNum(ev.goals[i])}`); } else if (ev.type === 'slide') this.set('g', h.goal, `Slide ${Math.max(0, Math.round(st.gap))} m behind`);
    this.set('v', h.sp, Math.round(speedIn(S.speed))); this.set('vu', h.sp.nextElementSibling, unit()); const full = S.rule === 'press' && S.meter > .999, lit = S.od > 0 || full, f = S.det > 0 ? S.det / 60 : S.od > 0 ? clamp(S.od / 15) : S.meter; h.bar.style.transform = `scaleX(${f.toFixed(3)})`; h.tip2.style.left = `calc(${(f * 100).toFixed(1)}% - 4px)`; h.tip2.style.opacity = f > .01 ? 1 : 0;
    h.fuse.className = S.det > 0 ? 'lit det' : lit ? 'lit' : S.meter < .12 && S.boosting ? 'low' : ''; this.set('f', h.fl, S.det > 0 ? 'Detonation' : full ? 'Fuse full' : lit ? (ev.short && S.blast ? 'Lit. Next ability is free' : 'Lit. Boost + grab') : 'Fuse'); h.cs.forEach((c, i) => { const k = i < S.charges ? (S.charges >= 4 && i >= 4 || S.det > 0 ? 'hot' : 'on') : ''; if (c.className !== k) c.className = k; });
    const c = S.combo; this.bankT -= dt; if (c.items.length) { h.combo.className = 'on'; this.set('ct', h.ct, c.items.length > 1 ? `${c.items.length} tricks linked` : 'Link another trick'); this.set('cp', h.cp, ev.brown ? `Fuse ×${Math.sqrt(S.mult).toFixed(1)}` : `${fmtNum(c.base)} × ${S.mult}`); this.keep(S, c); h.cbar.style.transform = `scaleX(${clamp(c.t / 2.6)})`; } else if (this.bankT <= 0 && h.combo.className) h.combo.className = '';
    // One place for trick names: building in the air, then the result for a moment
    const k = S.mode === 'air' && S.flick ? S.constructor.flipName(S.flick) : ''; if (k !== this.turning) { this.turning = k; h.turn.textContent = k; if (k) this.landT = 0; }
    const live = S.mode === 'air' && !S.oob ? S.airLabel() : S.mode === 'rail' && S.railT > .15 ? S.railStyle : ''; if ((this.landT -= dt) <= 0 || live) { this.set('a', h.air, live); if (live) this.landT = 0; if (h.air.className && h.air.className !== 'caught') h.air.className = ''; }
    if (!h.pos.hidden) { let a = null, b = null; for (const r of racers) if (r.sim !== S) { const d = r.sim.s - S.s; if (d >= 0 && (!a || d < a.d)) a = { r, d }; if (d < 0 && (!b || d > b.d)) b = { r, d }; } const row = (x, w) => x ? `<span class="${x.r.mood > 0 ? 'mad' : ''}">${x.r.def.name} ${Math.round(Math.abs(x.d) / 5) * 5} m ${w}</span>` : ''; const t = row(a, 'ahead') + row(b, 'behind'); if (this.cache.rv !== t) { this.cache.rv = t; h.rival.innerHTML = t; } }
    if (!ev.brown) h.dots.forEach((d, i) => { d.style.top = `calc(${(clamp((racers[i].sim.s - ev.from) / (ev.to - ev.from)) * 100).toFixed(1)}% - 4px)`; });
    const sec = M.sectionAt(S.s).name; if (sec !== this.sec) { this.sec = sec; h.place.textContent = sec; h.place.className = 'on'; this.secT = 3; } if ((this.secT -= dt) < 0) h.place.className = ''; if (this.tipT > 0 && (this.tipT -= dt) <= 0) h.tip.className = '';
  }
  /** Ability buttons, the Snow Shell and the incoming warning. */
  power(S, P, kit) {
    const x = P.me.reflex, on = x === 'shell' ? S.shell : x === 'cat' ? S.cat : !!x; const h = this.h, st = kit.map(id => P.state(S, id)), key = scheme() + st + on; if (key !== this.kitKey) { this.kitKey = key; h.kit.innerHTML = kit.map((id, i) => `<span class="${st[i] || 'off'}">${say(i ? '{shove}' : '{power}')}<b>${POWERS[id].name}</b></span>`).join('') + `${x ? `<span class="shell ${on ? 'ready' : 'off'}"><b>${REFLEX[x].name}</b></span>` : ''}`; }
  }
  /** Cinder Run: every ability on its own button, lit when the Fuse can pay for it. */
  arms(r, X) {
    const S = r.sim, ok = S.meter >= COST - 1e-6, big = S.meter >= 1, aim = !!X.target(), drop = X.nextDrop(r), key = [ok, big, aim, drop, S.mode === 'ground', scheme()].join(); if (key === this.kitKey) return; this.kitKey = key;
    const one = (k, id, can) => `<span class="${!ok ? 'off' : !can ? 'wait' : big ? 'big' : 'ready'}" style="--c:${ARMS[id].color}">${say(`{${k}}`)}<i>${ICON[id]}</i><b>${big ? ARMS[id].big : ARMS[id].name}</b></span>`;
    this.h.kit.innerHTML = one('boost', 'boost', true) + one('spring', 'spring', S.mode === 'ground') + one('ball', 'ball', true) + one('hook', 'hook', aim) + one('drop', drop, true);
  }
  /** What a game mode has to say: one number that counts, and how everybody stands. */
  board(b) {
    const h = this.h, e = h?.board; if (!e?.children.length) return; const [label, big, bar, sub, rows] = e.children, st = this.g.st; this.bv = b.value ?? 0;
    this.set('bl', label, b.label); this.set('bb', big, b.big); this.set('bs', sub, b.sub || ''); const c = b.hot ? 'on hot' : 'on'; if (e.className !== c) e.className = c; bar.hidden = b.bar === undefined; if (!bar.hidden) bar.firstChild.style.transform = `scaleX(${clamp(b.bar).toFixed(3)})`;
    this.set('t', h.clock, b.score || ''); const L = (b.rows || []).map(r => `<li class="${r.me ? 'me ' : ''}${r.out ? 'out ' : ''}${r.mark ? 'mark' : ''}" style="--c:${r.who.look.jacket}"><b>${r.me ? 'You' : r.who.name}</b><span>${r.text}</span></li>`).join(''); if (this.cache.br !== L) { this.cache.br = L; rows.innerHTML = L; }
  }
  /** Small news: time won, who has the keg. */
  small(t) { const e = this.h?.small; if (!e) return; e.className = ''; void e.offsetWidth; e.textContent = t; e.className = 'on'; }
  /** The next thing about to hit the player, with the way out of it. */
  threat(t) {
    const h = this.h; if (t) { if (this.thKey !== t.key || !h.threat.className) { this.thKey = t.key; h.threat.innerHTML = `<b>${t.kind}</b><span>${t.how}</span><i></i>`; h.threat.className = 'on'; } h.threat.lastChild.style.transform = `scaleX(${clamp(t.left / t.of).toFixed(3)})`; } else if (h.threat.className) h.threat.className = '';
  }
  /** A rival says something. */
  say(def, line, mad) { const e = $('#chat'); e.className = ''; void e.offsetWidth; e.style.setProperty('--c', def.look.jacket); e.innerHTML = '<i></i><p><b></b><span></span></p>'; e.querySelector('b').textContent = def.name; e.querySelector('span').textContent = line; e.className = mad ? 'on mad' : 'on'; }
  /** Markers for riders closing in from behind: where they are and whether they are gaining. */
  behind(L) { const e = $('#behind'); while (e.children.length < L.length) e.insertAdjacentHTML('beforeend', '<div><b></b><i></i></div>'); const X = L.map(r => 55 + clamp(r.x, -1, 1) * 17); if (X.length > 1 && Math.abs(X[1] - X[0]) < 13) X[1] = X[1] < X[0] && X[0] > 51 || X[0] > 59 ? X[0] - 13 : X[0] + 13; [...e.children].forEach((x, i) => { const r = L[i]; x.hidden = !r; if (!r) return; const t = `${r.name} ${r.d} m`; if (x.firstChild.textContent !== t) x.firstChild.textContent = t; x.className = (r.mad ? 'mad ' : '') + (r.fast ? 'fast' : ''); x.style.left = `${X[i]}%`; x.style.opacity = (.45 + r.near * .55).toFixed(2); }); }
  note(t) { this.landT = 0; const h = this.h; if (h) { h.place.textContent = t; h.place.className = 'on'; this.secT = 3; } }
  /** The combo is about to pay out: show the way to carry it to the next jump. */
  keep(S, c) {
    const n = C.save.seen.kept || 0, on = n < 12 && S.mode === 'ground' && c.t < 2.1 && (S.press || S.canPress); if (S.press && !this.wasPress) { C.save.seen.kept = n + 1; } this.wasPress = !!S.press;
    const or = S.free ? '' : ' or tap {drift}', t = !on ? '' : S.press ? 'Combo held. Balance with {lr}, let go when you jump' : S.mult > 1 ? `Hold {nose}${or} to keep ×${S.mult} until the next jump` : `Hold {nose}${or} to carry the combo on`; const e = $('#ckeep'); if (this.cache.ck !== t + scheme()) { this.cache.ck = t + scheme(); e.innerHTML = say(t); }
  }
  deny() { const b = this.h.bar.parentElement; b.classList.remove('deny'); void b.offsetWidth; b.classList.add('deny'); }
  /** The board is back under the feet: the name of the flip trick fills in with a jump. */
  flip() { const e = this.h.air; e.classList.remove('caught'); void e.offsetWidth; e.classList.add('caught'); clearTimeout(this.flipT); this.flipT = setTimeout(() => e.classList.remove('caught'), 300); }
  landed(name, pts, gain) { const h = this.h; if (!h) return; this.landT = pts ? 1.3 : .8; this.cache.a = null; h.air.textContent = name; if (pts) { const s = document.createElement('b'); s.textContent = gain || fmtNum(pts); h.air.append(s); } h.air.className = ''; void h.air.offsetWidth; h.air.className = pts ? 'land' : 'land good'; }
  bank(e) { const h = this.h; h.combo.className = 'on bank'; h.ct.textContent = e.n > 1 ? `${e.n} tricks` : 'Landed'; h.cp.textContent = `+${fmtNum(e.total)}`; h.cbar.style.transform = 'scaleX(0)'; this.bankT = 1.3; this.cache.ct = this.cache.cp = null; }
  call(t, sub = '', color = '', html = false) { const c = this.h?.call; if (!c) return; c.className = ''; void c.offsetWidth; c.textContent = t; if (sub) { const s = document.createElement('small'); if (html) s.innerHTML = sub; else s.textContent = sub; c.append(s); } c.style.color = color; c.className = 'on'; }
  tip(id, t, secs = 4) { if (C.save.seen[id] || this.tipT > 0 || !this.h) return false; const n = performance.now(); if (n - (this.tipAt?.[id] || -1e9) < 14000) return false; (this.tipAt ||= {})[id] = n; this.tipId = id; this.h.tip.innerHTML = say(t); this.h.tip.className = 'on'; $('#hud').style.setProperty('--tip', `${this.h.tip.offsetTop + this.h.tip.offsetHeight + 8}px`); this.tipT = secs; return true; }
  untip(id) { if (this.tipId === id && this.tipT > .4) this.tipT = .4; }
  count(t) { $('#count').innerHTML = t ? `<span>${t}</span>` : ''; }
}
Object.assign(UI.prototype, OptionsUI, BrownUI);
