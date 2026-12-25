// Screens and in-race display of the Keg Run. Mixed into the UI class.
import * as C from './career.js';
import * as M from './mountain.js';
import { ICON } from './icons.js';
import { KIT, KINDS, POINTS, EACH, COOL, price, parts, FLIPS, NEAR } from './brown.js';
import { TUNE } from './sim.js';
import { LEVELS, raceOf } from './brownGame.js';
import { RUNS, HALOGEN } from './tracks.js';
import { Tutor, STEPS } from './tutor.js';
import { say, scheme, device, prompts, keysOf, padOf, keyName, padName, drawKey } from './input.js';
import { rng, clamp } from './util.js';
import { Crew } from './crew.js';

const $ = s => document.querySelector(s), ORD = ['', '1st', '2nd', '3rd', '4th', '5th', '6th'], esc = s => String(s).replace(/[&<>"]/g, c => `&#${c.charCodeAt(0)};`);
/** The price of an ability: the Fuse with its three parts, and the ones it takes burning. Without an ability: all of it. */
const many = (id, lv) => parts(id, lv) > 1 ? 'two parts' : 'one part';
const fee = (id, lv) => `<svg class="fee" viewBox="0 0 46 14" aria-label="${id ? many(id, lv) : 'all three parts'} of the Fuse">${[0, 1, 2].map(i => `<path d="M${4 + i * 14.5} 1h12l-2.600 12h-12z" fill="${!id || i < parts(id, lv) ? '#ff8a2e' : '#0b0e1a'}" stroke="currentColor" stroke-width="1.600"/>`).join('')}</svg>`;
const title = (id, lv) => lv > 1 ? KIT[id].up : KIT[id].name, what = (id, lv) => lv > 1 ? KIT[id].d2 : KIT[id].d;

/** What can be ridden: a match of three races, or one race through Halogen. */
const RIDES = [['The Keg Run', 'three races'], ['Halogen', 'one race']];
const OUT = '<button class="btn leave" data-a="askLeave">Main menu</button>';
export const BrownUI = {
  // ---- the front page ----
  brown() { this.brFront(false); },
  halogen() { this.brFront(true); },
  /** The front page of whichever of the two was open last. */
  brHome() { this.brFront(this.g.brown.one); },
  brFront(one) {
    const g = this.g, B = g.brown, S = B.save, R = one ? B.city : S; B.one = !!one; B.m = null; g.net.leave(); g.preview(raceOf(0, one)); const me = g.rider(), n = C.medalCount();
    const head = one ? { t: 'Halogen', p: 'One long race through a city at night, from the highest roof down to the sea. Tricks, Fuse, boost and abilities work as in The Keg Run.', L: [['First ability', 'At random', 'Everybody is dealt one before the start.'], ['Second ability', 'Your choice', 'You pick it yourself before the start, once you know the first one.'], ['Who wins', 'First to the sea', 'No points and no second race. Whoever is first over the line wins.']].map(x => [HALOGEN.color, ...x]) }
      : { t: 'The Keg Run', p: 'Six riders, three races, five abilities. Do tricks to fill your Fuse, then burn it for speed or for trouble.', L: RUNS.map((t, i) => [t.color, `Map of race ${i + 1}`, t.name, t.blurb]) };
    const kept = !R.played ? 'They have the same abilities and rules as you.' : one ? `Races won: ${R.won} of ${R.played}.${R.time ? ` Your best time: ${time(R.time)}.` : ''}` : `Matches won: ${R.won} of ${R.played}.`;
    this.show('brown', `<section class="page br"><div class="head"><h2>${head.t}</h2><button class="btn" data-a="brownHow">Controls and rules</button><button class="btn" data-a="title">Back</button></div><div class="brmain"><p class="brlead">${head.p}</p>
      <ol class="brmaps">${head.L.map(([c, s, b, d]) => `<li style="--c:${c}"><small>${s}</small><b>${b}</b><span>${d}</span></li>`).join('')}</ol>
      <div class="brset"><div><h3>Rider</h3><div class="chips">${C.RIDERS.filter(x => (x.need || 0) <= n || x === me).map(x => `<button data-a="brRider:${x.id}" id="br-${x.id}" class="${x === me ? 'on' : ''}" style="--c:${x.look.jacket}">${x.name}</button>`).join('')}</div><small>They look different and ride the same.</small></div><div><h3>Computer riders</h3><div class="chips">${Object.entries(LEVELS).map(([k, x]) => `<button data-a="brLevel:${k}" id="bl-${k}" class="${S.level === k ? 'on' : ''}">${x.name}</button>`).join('')}</div><small>${kept}</small></div></div>
      <div class="row"><button class="btn go" data-a="brGo" autofocus>Ride alone</button><button class="btn go alt" data-a="brFriends">With friends</button><button class="btn go alt" data-a="brTutor">Tutorial${S.taught ? '' : ', 3 minutes'}</button></div></div></section>`, () => this.title(), '.go');
  },
  brRider(id) { C.save.rider = id; C.store(); this.brHome(); $('#br-' + id)?.focus(); },
  brLevel(k) { this.g.brown.save.level = k; C.store(); this.brHome(); $('#bl-' + k)?.focus(); },
  /** The first time, the controls come before the match. */
  brGo() { if (!C.save.seen.brown) { this.brAfter = true; return this.brownHow(); } this.g.brown.begin(); },
  // ---- the tutorial ----
  brTutor() { const B = this.g.brown; (B.tutor ||= new Tutor(this.g)).open(); },
  /** Text of a step with its button pictures. */
  teachText(T, t) { return say(t.replace('{need}', ['', 'one', 'two', 'three', 'four', 'five'][T.need] || '').replace('{who}', esc(T.who))); },
  /** A new step. Time stands still until it has been read. */
  teachCard(T) {
    const X = T.step, n = STEPS.length; $('#school').hidden = true; this.show('teach', `<section class="page br teachcard"><div class="teachbox"><small>Step ${T.i + 1} of ${n}</small><h2>${X.t}</h2><p class="do">${this.teachText(T, X.d)}</p>${X.table ? `<ul class="flips">${X.table.map(([k, n]) => `<li><span>${say(k)}</span><b>${n}</b></li>`).join('')}</ul>` : ''}${X.more ? `<p class="why">${this.teachText(T, X.more)}</p>` : ''}<button class="btn go" data-a="teachGo" autofocus>Try it</button></div></section>`, () => this.g.pause(true));
  },
  teachGo() { this.g.brown.tutor.go(); },
  /** While riding: what to do, what went wrong last time, and how far along. */
  teach(T, quiet) {
    const e = $('#school'), X = T?.step; e.hidden = !X || !!quiet; if (e.hidden) return; this.teachWas = scheme(); e.innerHTML = `<b>${X.t}</b><p>${this.teachText(T, X.kept || X.d)}</p>${T.say ? `<p class="hint">${this.teachText(T, T.say)}</p>` : ''}<div>${STEPS.map((_, k) => `<i class="${k < T.i ? 'on' : k === T.i ? 'now' : ''}"></i>`).join('')}</div>`;
  },
  taught() {
    const to = this.brAfter === 'lobby'; this.brAfter = false; const L = [['{jump}', 'Jump, let go right at the edge'], ['{lr}', 'Steer, on the snow and in the air'], ['{drift}', 'Flip trick in the air'], ['{grabs}', 'Grab in the air'], ['{boost}', 'Boost, takes a full Fuse'], ['{a1} {a2}', `Your two abilities, ${COOL} seconds between two uses`], ['{shove}', 'Shove whoever rides beside you'], [device.kind === 'pad' ? '{fire}' : '{look}', 'Look back']];
    this.show('taught', `<section class="page br learned"><div class="head"><h2>You are ready</h2></div><div class="brmain"><p class="brlead">Everything you need, once more. Tricks fill the Fuse, the Fuse pays for boost and abilities, and whoever is first over the line gets the most points.</p><ul class="teachlist">${L.map(([k, t]) => `<li><span>${say(k)}</span>${t}</li>`).join('')}</ul></div><div class="row"><button class="btn go" data-a="${to ? 'brFriends' : 'brGo'}" autofocus>${to ? 'On to your friends' : 'Ride alone'}</button><button class="btn" data-a="brHome">Back to ${RIDES[+!!this.g.brown.one][0]}</button></div></section>`, () => this.brHome());
  },
  /** The first time the buttons and rules come up once. The tutorial is offered there, but nobody has to do it. */
  brFriends() { if (!C.save.seen.brown) { this.brAfter = 'lobby'; return this.brownHow(); } this.lobby('brown'); },
  brStart() { C.save.seen.brown = 1; C.store(); const to = this.brAfter; this.brAfter = false; if (to === 'lobby') this.lobby('brown'); else this.g.brown.begin(); },

  // ---- with friends ----
  /** The button that goes on. With friends everybody presses it, and the match goes on when all have, or after a while. */
  goOn(label, act) { return this.g.net.crew.s ? `<button class="btn go" data-a="brReady" id="crewbtn" autofocus>${label}</button><p class="crewwait" id="crewwait"></p>` : `<button class="btn go" data-a="${act}" autofocus>${label}</button>`; },
  brReady() { const K = this.g.net.crew, one = K.s?.at === 'deal' && K.s.d.one; K.say(one ? { pick: this.second } : {}); if (one) this.deal(); this.liveKey = ''; this.brLive(); this.g.audio.fx('pick'); },
  crewSay(t) { this.crewT = t; this.crewTo = performance.now() + 15000; this.crewKey = this.liveKey = ''; },
  crewWord() { return this.crewT && performance.now() < this.crewTo ? this.crewT : ''; },
  /** Names in a sentence. */
  names(L) { const n = L.map(i => esc(this.g.brown.name(i))); return n.length < 2 ? n.join('') : `${n.slice(0, -1).join(', ')} and ${n.at(-1)}`; },
  /** Every frame in a match with friends: who is still missing and how long it can take. */
  brLive() {
    const K = this.g.net.crew, B = this.g.brown; if (!K.s) return; if (this.screen === 'brWait') return this.waitLive(); if (this.screen === 'points') this.nextLive();
    if (!!this.crewAlone !== K.lone) { this.crewAlone = K.lone; if (!K.lone && $('#crewbtn')) K.show(false); } // they are back: the button says again what it said before
    const e = $('#crewwait'); if (!e) return; const sec = Math.max(0, Math.ceil((K.until - performance.now()) / 1000)), W = K.waiting().filter(i => i !== B.mine), turn = K.s.at === 'draft' ? B.m.picker : -1, b = $('#crewbtn');
    const t = K.lone ? `Everybody else left. The match ends in ${sec} s unless they come back` : turn >= 0 ? turn === B.mine ? K.ready ? 'Sent' : `${sec} s left to pick` : B.seats[turn].b ? '' : `${esc(B.name(turn))} has ${sec} s` : K.ready ? W.length ? `Waiting for ${this.names(W)}, ${sec} s at most` : 'Here we go' : `${sec} s left`, key = t + K.ready + this.crewWord(); if (key === this.liveKey && e.innerHTML) return; this.liveKey = key;
    e.innerHTML = this.crewWord() ? `<b>${esc(this.crewWord())}</b> ${t}` : t; if (b && b.disabled !== K.ready) { b.disabled = K.ready; if (K.ready) b.textContent = 'Ready'; } if (b && K.lone) b.textContent = 'End the match';
  },
  /** The friends' lobby, kept current without redrawing it under anyone's hands. */
  brLobby() {
    const N = this.g.net; if (!N.here || !N.room) return; const L = N.members(); if (!L.length) return; const h = L.find(m => !m.d.b) || L[0], on = L.some(m => m.d.b), lead = L.find(m => m.d.B), lv = (N.crew.follow(lead ? lead.d.B.cpu ? lead.d.lv : 'off' : h.me ? N.crew.level : h.d.lv, lead ? lead.d.one : h.me ? N.crew.one : h.d.one), N.crew.level), one = N.crew.one, cpu = lv !== 'off', other = N.members('items').filter(m => !m.me), key = JSON.stringify([N.trouble, N.mixed, this.crewWord(), L.map(m => [m.id, m.name, m.rider.id, !!m.d.b, Math.round(N.delay(m.id) / 20), N.far(m.id), N.far(m.id, true)]), lv, one, other.length]); if (key === this.crewKey) return; this.crewKey = key; this.g.brown.one = !!one; $('#crewtitle').textContent = `${RIDES[one][0]} with friends`; $('#crewwhat').textContent = one ? 'Up to six of you ride one race through the city, the same rules as alone.' : 'Up to six of you ride one match: three races, the same rules as alone.'; [0, 1].forEach(i => { const b = $('#co-' + i); b.classList.toggle('on', i === one); b.disabled = !h.me || on; });
    const looks = Crew.dress(L.slice(0, 6)); $('#crew').innerHTML = L.map((m, i) => { const r = C.RIDERS.find(r => r.id === looks[i]) || m.rider; return `<li style="--c:${r.look.jacket}" class="${m.me ? 'me' : ''}"><b>${esc(m.name)}</b><span>${m.me ? 'You, ' : ''}as ${r.name}${r !== m.rider ? `, because ${m.rider.name} is taken` : ''}${m === h && !on ? ', starts the match' : ''}</span><small>${m.d.b ? 'In a match' : m.me ? '' : N.delayWord(m.id)}</small></li>`; }).join('');
    const alone = L.length === 1; $('#crewnote').textContent = this.crewWord() || (N.mixed ? 'Somebody in this room has a different version of the game. All of you: reload the page with Ctrl+F5.' : alone && N.trouble === 'peer-connect-failed' ? 'Someone tried to join, but your networks do not allow a direct connection, and the relay server did not get through either. Both of you: reload the page and try again.' : alone && N.trouble === 'relay-failed' && !N.room.up ? 'The free servers that introduce players cannot be reached right now. You can still ride against computer riders.' : N.trouble === 'room-full' ? 'This room is full.' : on && one ? 'A race is on. Stay here: you ride in the next one.' : on ? L.some(m => m.d.B?.cpu) ? 'A match is on. Stay here: when the race they are in is over, you take over a computer rider and ride with them.' : 'A match is on. Stay here: when the race they are in is over, you get a place and ride with them.' : alone && other.length ? `${other.map(m => m.name).join(', ')} is in the lobby of the Item race, not here.` : alone ? cpu ? 'Nobody else is here yet. You can start already: friends who come later take over a computer rider after the race.' : 'Nobody else is here yet. The match can start as soon as one friend is here, or right away if you switch computer riders on.' : h.me ? 'You were here first, so you start the match. Friends who come later can still get in after a race.' : `${h.name} was here first and starts the match.`) + N.farWord(L);
    for (const k of ['off', ...Object.keys(LEVELS)]) { const b = $('#cl-' + k); b.classList.toggle('on', k === lv); b.disabled = !h.me || on; } const go = $('#crewgo'), was = go.disabled; go.disabled = !h.me || on || alone && !cpu; go.textContent = on ? 'Waiting for their race' : h.me ? alone && !cpu ? 'Waiting for a friend' : one ? 'Start the race' : 'Start the match' : `Waiting for ${h.name}`; if (was && !go.disabled && document.activeElement !== $('#nick')) go.focus();
  },
  /** Over the line while others are still riding. */
  brWait() { this.show('brWait', `<section class="page br brwait"><div class="head"><h2>You are down</h2><span class="brsub" id="waitsub"></span>${OUT}</div><ol id="waitlist"></ol></section>`, null); this.waitKey = ''; this.waitLive(); },
  waitLive() {
    const B = this.g.brown, O = B.held || B.order(), sec = Math.ceil(B.left), left = O.filter(r => !r.done && !r.out && !B.seats[r.seat].b && r.seat !== B.mine).map(r => r.seat);
    const h = O.map((r, i) => `<li class="${r.seat === B.mine ? 'me' : ''}"><b>${ORD[i + 1]}</b>${this.chip(r.seat)}<span>${r.done ? time(r.done) : r.out ? 'Left the race' : B.held ? 'Out of time' : `${Math.max(0, Math.round((this.g.ev.to - r.sim.s) / 10) * 10)} m to go`}</span></li>`).join(''), s = B.held ? 'Time is up' : left.length ? `Waiting for ${this.names(left)}, ${sec} s at most` : 'Everybody is down'; const k = h + s; if (k === this.waitKey) return; this.waitKey = k; $('#waitlist').innerHTML = h; $('#waitsub').innerHTML = s;
  },

  // ---- controls and rules ----
  brownHow(tab) {
    if (tab === 'keys' || tab === 'pad') this.brTab = tab; if (tab === 'pause') this.brFrom = 'pause'; const pad = prompts.pad, kb = (this.brTab || (scheme() === pad ? 'pad' : 'keys')) === 'keys', set = kb ? 'wasd' : pad, K = t => say(t, set), one = this.brFrom === 'pause' ? this.g.ev?.one : this.g.brown.one;
    const row = `<div class="row">${this.brAfter ? `<button class="btn go" data-a="brStart" autofocus>${this.brAfter === 'lobby' ? 'Got it, to my friends' : 'Got it, start'}</button>` : ''}${this.brAfter && !this.g.brown.save.taught ? '<button class="btn go alt" data-a="brTutor">Do the tutorial, 3 minutes</button>' : ''}<button class="btn" data-a="options:x">Change buttons</button></div>`; // the first time it stands on top, where nobody has to scroll for it
    this.show('brownHow', `<section class="page br ${this.brAfter ? 'firsthow' : ''}"><div class="head"><h2>Controls and rules</h2><div class="tabs"><button data-a="brownHow:pad" id="h-pad" class="${kb ? '' : 'on'}">Controller</button><button data-a="brownHow:keys" id="h-keys" class="${kb ? 'on' : ''}">Keyboard</button></div>${this.brAfter ? '' : '<button class="btn" data-a="brBack">Back</button>'}</div>${this.brAfter ? row : ''}
      <div class="brhow"><div class="brdraw">${kb ? board() : padDraw(pad)}<div class="brrules match"><h3>${one ? 'Halogen is one race.' : 'One match is three races.'}</h3><p>You start standing on a powder keg. There is no countdown: a spark burns along the fuse, and when it gets there the keg blows and the race is on. Jump ${K('{jump}')} just before that, with the spark in the green, and the blast throws you forward. The fuse is different every race, the same for everybody.</p>${one ? `<ul><li><b>First</b><span>You get one ability at random.</span></li><li><b>Second</b><span>You pick another one yourself, before the start.</span></li><li><b>Win</b><span>First over the line wins. There are no points.</span></li><li><b>Roofs</b><span>Snow along the edges keeps you on the roofs. Only a jump over the side of a straight roof takes you down, and then you are put back on it and lose a few seconds.</span></li></ul></div></div><div class="brrules">` : `<ul><li><b>Race 1</b><span>You get one ability at random.</span></li><li><b>Race 2</b><span>You pick your second ability first. Whoever is last picks first.</span></li><li><b>Race 3</b><span>You take one upgraded ability: your own gets better, or a new one replaces one of yours. This race counts double.</span></li></ul>
      <p class="brpts">${POINTS.map((p, i) => `<span>${ORD[i + 1]}<b>${p}</b></span>`).join('')}</p><p>Most points after three races wins. If two riders have the same points, the one who finished ahead in the last race wins.</p></div></div><div class="brrules">`}
      <h3>Tricks fill the Fuse. The Fuse pays for everything else.</h3><ul><li><b>Trick</b><span>Jump, spin, flip, grab, ride rails. Every trick adds to the Fuse. The same one again adds less.</span></li>${FLIPS ? `<li><b>Flip trick</b><span>Tap ${K('{drift}')} in the air and the board turns under your feet. Where you steer while you tap picks which one: <em>nothing or left</em> Kickflip, <em>right</em> Heelflip, <em>up</em> Impossible, <em>down</em> Shove-it. Hold the button and it goes round again, double, triple. Different ones in one jump build a combo, and so does a grab after them. Land before the board is back and you crash.</span></li>` : ''}<li><b>Kegs</b><span>The little powder kegs add to it too. Over a ramp they show a perfect jump: let go of ${K('{jump}')} right at the edge. The faster you ride, the further out they hang. Over most big ramps they zigzag, the same way every time, so steer after them in the air. All five fill a good half of one of its three parts. They are yours alone.</span></li><li><b>Boost</b><span>It takes a full Fuse. Press ${K('{boost}')} and all three parts ${fee()} go up in one huge push, and while it burns nothing can hit you. So it is one boost or three abilities. Pick your moment: on a clear stretch, before a big ramp, near the finish, or to get going again after a hit.</span></li><li><b>Ability</b><span>${K('{a1}')} and ${K('{a2}')} use your abilities. An ability takes one part of the Fuse ${fee('ball')}, only the Plunger takes two ${fee('plunger')}. After that the same one needs ${COOL} seconds, its box counts them down. Hit somebody and you get a push and some Fuse back.</span></li><li><b>Behind</b><span>The further you are behind the leader, the faster tricks fill your Fuse, up to twice as fast. It shows next to the Fuse.</span></li><li><b>Safe</b><span>Whoever was hit can not be hit again for eight seconds.</span></li></ul></div></div>
      <ul class="brkit">${KINDS.map(id => `<li style="--c:${KIT[id].color}"><i>${ICON[id]}</i><div><b>${KIT[id].name}</b><p>${KIT[id].d}</p><small>To get away: ${KIT[id].out[0].toLowerCase() + KIT[id].out.slice(1)}.</small></div></li>`).join('')}</ul>
      ${this.brAfter ? '' : row}</section>`, () => this.brBack(), tab === 'keys' || tab === 'pad' ? '#h-' + tab : '.go, .btn');
  },
  brBack() { const p = this.brFrom === 'pause'; this.brFrom = null; this.brAfter = false; if (p && this.g.state === 'play') this.pauseMenu(); else this.brHome(); },

  // ---- between the races ----
  chip(i) { const B = this.g.brown, d = B.def(i); return `<span class="rchip ${i === B.mine ? 'me' : ''}" style="--c:${d.look.jacket}">${i === B.mine ? 'You' : esc(B.name(i))}</span>`; },
  carry(kit, big) { return `<span class="carry ${big ? 'big' : ''}">${kit.map(k => k ? `<i style="--c:${KIT[k.id].color}" title="${title(k.id, k.lv)}" class="${k.lv > 1 ? 'up' : ''}">${ICON[k.id]}</i>` : '<i class="none"></i>').join('')}</span>`; },
  /** Everybody has been dealt one ability. */
  deal(focus) {
    if (this.g.brown.m.d.one) return this.dealOne(focus);
    const B = this.g.brown, d = B.m.d, k = d.kit[B.mine][0], t = B.m.course;
    this.show('deal', `<section class="page br"><div class="head"><h2>Your first ability</h2>${OUT}</div><div class="brdeal"><div class="mine" style="--c:${KIT[k.id].color}"><i>${ICON[k.id]}</i><div><b>${KIT[k.id].name}</b><p>${KIT[k.id].d}</p><p class="press">Press ${say('{a1}')} to use it. Each use takes ${many(k.id, k.lv)} ${fee(k.id, k.lv)} of your Fuse, so do tricks. A hit gives you a push and some Fuse back.</p></div></div><div><h3>What the others got, and how to get away from it</h3><ul class="brothers">${d.kit.map((q, i) => i === B.mine ? '' : `<li style="--c:${KIT[q[0].id].color}">${this.chip(i)}<i>${ICON[q[0].id]}</i><b>${KIT[q[0].id].name}</b><span>${KIT[q[0].id].out}</span></li>`).join('')}</ul></div></div><div class="row">${this.goOn(`Race 1: ${t.name}`, 'brRide')}</div></section>`, null); this.liveKey = '';
  },
  /** Halogen: one ability at random, and one to pick. Something is always chosen, so nobody starts without. */
  dealOne(focus) {
    const B = this.g.brown, K = this.g.net.crew, d = B.m.d, [k, q] = d.kit[B.mine], sel = this.second = K.s ? K.want || q.id : q.id, shut = K.s && K.ready;
    const cards = KINDS.filter(id => id !== k.id).map(id => `<button data-a="brSecond:${id}" id="sc-${id}" class="${id === sel ? 'on' : ''}" style="--c:${KIT[id].color}" aria-pressed="${id === sel}" ${shut ? 'disabled' : ''}><i>${ICON[id]}</i><b>${KIT[id].name}</b><p>${KIT[id].d}</p><span class="goes">${id === sel ? `You take this one, on ${say('{a2}')}` : ''}</span><small>${fee(id, 1)}</small></button>`).join('');
    this.show('deal', `<section class="page br"><div class="head"><h2>Pick your second ability</h2><span class="brsub">Halogen</span>${OUT}</div><div class="brdraft one"><div><h3>Your first, at random</h3><div class="first" style="--c:${KIT[k.id].color}"><i>${ICON[k.id]}</i><b>${KIT[k.id].name}</b><p>${KIT[k.id].d}</p><span class="goes">On ${say('{a1}')} ${fee(k.id, 1)}</span></div><h3>What the others were dealt</h3><ul class="brorder">${d.kit.map((x, i) => i === B.mine ? '' : `<li>${this.chip(i)}${this.carry([x[0]])}</li>`).join('')}</ul></div><div class="brcards two">${cards}</div></div><div class="row">${this.goOn(`Start with ${KIT[k.id].name} and ${KIT[sel].name}`, 'brRide')}</div></section>`, null, focus); this.liveKey = '';
  },
  brSecond(id) { const B = this.g.brown, K = this.g.net.crew; if (K.s) { if (K.ready) return; K.want = id; K.net.key = ''; } else B.m.second(B.mine, id); this.g.audio.fx('pick'); this.dealOne('.go'); },
  brRide() { this.g.brown.ride(); },
  /** After a race: who finished where, what it paid, and how the match stands. */
  points() {
    if (this.g.brown.m.d.one) return this.homeOne();
    const B = this.g.brown, m = B.m, d = m.d, T = m.table(), n = d.places.length, end = m.over, w = T[0].seat, my = 1 + T.findIndex(x => x.seat === B.mine), pl = 1 + d.places[n - 1].indexOf(B.mine), t = B.over, crew = this.g.net.crew.s, tie = T.length > 1 && T[0].pts === T[1].pts;
    const rows = T.map((x, i) => { const at = k => 1 + (d.places[k]?.indexOf(x.seat) ?? -1); return `<tr class="${x.seat === B.mine ? 'me' : ''}"><td>${i + 1}</td><td>${this.chip(x.seat)}</td><td>${this.carry(d.kit[x.seat])}</td>${[0, 1, 2].map(k => `<td class="${k === n - 1 ? 'new' : ''}">${at(k) ? ORD[at(k)] : ''}</td>`).join('')}<td class="gain">${at(n - 1) ? `+${d.gain[x.seat]}` : ''}</td><td class="tot">${x.pts}</td></tr>`; }).join('');
    const lead = T[0].pts - T.find(x => x.seat === B.mine).pts, most = 2 * (POINTS[0] - POINTS[T.length - 1]);
    const word = end ? `${w === B.mine ? 'You win the match' : `${esc(B.name(w))} wins the match`}${tie ? `, tied on ${T[0].pts} points but ahead in the last race` : ` with ${T[0].pts} points`}.` : my === 1 ? 'You lead the match. The one in front is the one everybody aims at.' : `${esc(B.name(w))} leads you by ${lead} ${lead === 1 ? 'point' : 'points'}.${n === 2 ? ` The last race counts double: 20 points for first, ${lead <= most ? 'so you can still win' : 'so you can still climb'}.` : ''}`;
    this.show('points', `<section class="page br"><div class="head"><h2>${end ? w === B.mine ? 'You win' : `${esc(B.name(w))} wins` : pl ? `You finished ${ORD[pl]}` : 'You are in'}</h2>${end ? `<span class="brsub">You came ${ORD[my]} in the match</span>` : `<span class="brsub">Race ${n} of 3, ${RUNS[n - 1].name}</span>`}${OUT}</div><div class="brscore"><table><thead><tr><th></th><th></th><th>Abilities</th><th>Race 1</th><th>Race 2</th><th>Race 3</th><th>${end ? 'Final' : 'This race'}</th><th>Points</th></tr></thead><tbody>${rows}</tbody></table><div><p class="brword">${word}</p>${t ? `<p>You used abilities ${count(t.used)}, hit others ${count(t.hits)} and got hit ${count(t.taken)}.</p>` : ''}</div></div>${end ? this.nextRide() : ''}<div class="row">${end ? `${this.goOn(crew ? 'Play again' : 'New match', 'brAgain')}<button class="btn" data-a="brHome">${crew ? 'Leave' : 'Done'}</button>` : this.goOn(n === 1 ? 'Pick a second ability' : 'Upgrade or swap an ability', 'draft')}</div></section>`, null); this.liveKey = '';
    this.g.audio.fx((end ? w === B.mine : pl <= Math.ceil(B.seats.length / 2)) ? 'cheer' : 'low');
  },
  /** Halogen is over: places and times, nothing else to count. */
  homeOne() {
    const B = this.g.brown, d = B.m.d, L = d.places[0], pl = 1 + L.indexOf(B.mine), t = B.over, crew = this.g.net.crew.s, at = Object.fromEntries((B.times || []).map(([s, done, left]) => [s, [done, left]])), first = at[L[0]]?.[0], S = B.city, my = at[B.mine]?.[0], name = L[0] >= 0 ? esc(B.name(L[0])) : 'Somebody who left';
    const how = i => { const x = at[i]; return !x ? '' : x[0] ? i === L[0] || !first ? time(x[0]) : `${time(x[0])}<small>+${(x[0] - first).toFixed(1)} s</small>` : `${Math.round(x[1] / 10) * 10} m ${B.held ? 'short' : 'to go'}`; };
    const rows = L.map((i, n) => i < 0 ? '' : `<tr class="${i === B.mine ? 'me' : ''}"><td>${n + 1}</td><td>${this.chip(i)}</td><td>${this.carry(d.kit[i])}</td><td class="tm">${how(i)}</td></tr>`).join('');
    const word = pl === 1 ? 'You were first at the sea.' : !pl ? `${name} was first at the sea.` : `${name} was first at the sea${my && first ? `, ${(my - first).toFixed(1)} seconds before you` : ''}.`, best = !t || !my ? '' : B.record ? `${time(my)} is your best time so far.` : S.time ? `Your best time is ${time(S.time)}.` : '';
    this.show('points', `<section class="page br"><div class="head"><h2>${pl === 1 ? 'You win' : pl ? `You finished ${ORD[pl]}` : `${name} wins`}</h2><span class="brsub">Halogen</span>${OUT}</div><div class="brscore"><table><thead><tr><th></th><th></th><th>Abilities</th><th>Time</th></tr></thead><tbody>${rows}</tbody></table><div><p class="brword">${word}</p>${best ? `<p>${best}</p>` : ''}${t ? `<p>You used abilities ${count(t.used)}, hit others ${count(t.hits)} and got hit ${count(t.taken)}.</p>` : ''}</div></div>${this.nextRide()}<div class="row">${this.goOn('Race again', 'brAgain')}<button class="btn" data-a="brHome">${crew ? 'Leave' : 'Done'}</button></div></section>`, null); this.liveKey = '';
    this.g.audio.fx(pl && pl <= Math.ceil(B.seats.length / 2) ? 'cheer' : 'low');
  },
  /** With friends, whoever looks after the match may switch between the two before the next one. */
  nextRide() { return this.g.net.crew.s ? `<div class="nextride"><h3>Next</h3><div class="chips">${RIDES.map(([n, d], i) => `<button data-a="brNext:${i}" id="nr-${i}">${n}, ${d}</button>`).join('')}</div><small id="nrwho"></small></div>` : ''; },
  brNext(i) { const K = this.g.net.crew; if (K.host !== K.net.myId) return; K.one = +i; K.net.key = ''; this.nextLive(); },
  nextLive() { const K = this.g.net.crew, L = [0, 1].map(i => $('#nr-' + i)), lead = K.host === K.net.myId, key = [K.one, lead, K.host].join(); if (!L[0] || L[0].dataset.k === key) return; L[0].dataset.k = key; L.forEach((b, i) => { b.classList.toggle('on', i === K.one); b.disabled = !lead; }); const h = K.s.seats.findIndex(x => x.p === K.host); $('#nrwho').textContent = lead ? 'You choose for everybody.' : h >= 0 ? `${this.g.brown.name(h)} chooses.` : ''; const b = $('#crewbtn'); if (b && !K.ready) b.textContent = K.one !== K.s.d.one ? `On to ${RIDES[K.one][0]}` : K.one ? 'Race again' : 'Play again'; },
  brAgain() { this.g.brown.begin(); },
  /** Two of each ability on the table. Last place picks first. */
  draft(focus) {
    const B = this.g.brown, crew = this.g.net.crew, m = B.m, d = m.d, turn = m.picker, mine = turn === B.mine && !crew.ready, first = d.race === 1, t = m.course, my = d.kit[B.mine];
    const order = d.order.map((i, k) => `<li class="${k === d.turn ? 'now' : k < d.turn ? 'done' : ''}">${this.chip(i)}${this.carry(d.kit[i])}</li>`).join('');
    const done = d.order.indexOf(B.mine) < d.turn, cards = KINDS.map(id => { const how = done ? 'done' : m.can(B.mine, id), left = d.left[id], ok = ['new', 'up', 'swap'].includes(how), lv = first ? 1 : 2, dim = !left ? 'gone' : !ok ? 'no' : '';
      const note = !left ? 'All gone' : done ? '' : how === 'have' ? 'You already have this one' : how === 'max' ? 'Already upgraded' : how === 'up' ? 'Upgrades the one you have' : how === 'swap' ? 'Replaces one of yours' : `Goes on ${say('{a2}')}`;
      return `<button data-a="brPick:${id}" id="pk-${id}" class="${dim} ${how === 'up' && left ? 'up' : ''}" style="--c:${KIT[id].color}" ${mine && ok ? '' : 'disabled'}><i>${ICON[id]}</i><b>${title(id, lv)}</b><p>${what(id, lv)}</p><span class="goes">${note}</span><small>${left ? `${fee(id, lv)} ${left} left` : ''}</small></button>`; }).join('');
    const say2 = turn < 0 ? `Next: race ${d.race + 1}, ${t.name}` : turn === B.mine ? first ? 'Your turn' : 'Your turn, all of these are upgraded' : `${esc(B.name(turn))} is picking`;
    this.show('draft', `<section class="page br"><div class="head"><h2>${first ? 'Pick a second ability' : 'Upgrade or swap'}</h2><span class="brsub ${mine ? 'go' : ''}">${say2}</span>${OUT}</div><div class="brdraft"><div><h3>Last place picks first</h3><ol class="brorder">${order}</ol><p class="brnext" style="--c:${t.color}"><small>Next race${d.race === 2 ? ', counts double' : ''}</small><b>${t.name}</b>${t.blurb}</p></div><div class="brcards">${cards}</div></div><div class="row">${turn < 0 ? this.goOn(`Race ${d.race + 1}: ${t.name}`, 'brRide') : crew.s ? '<p class="crewwait" id="crewwait"></p>' : ''}${mine && !first ? '<button class="btn" data-a="brKeep">Keep what I have</button>' : ''}<div class="brmine">You carry ${my.map((k, i) => k ? `<span>${say(i ? '{a2}' : '{a1}')} ${title(k.id, k.lv)}</span>` : '').join('')}</div></div></section>`, null, focus || (turn < 0 ? '.go' : undefined)); this.liveKey = '';
    clearTimeout(this.brT); if (crew.s) { if (mine && this.turnWas !== crew.k) { this.turnWas = crew.k; this.g.audio.fx('got', .7); } return; } if (turn >= 0 && !mine && this.g.brown.seats[turn].b) this.brT = setTimeout(() => { if (this.screen !== 'draft') return; const c = m.choose(turn); if (!m.pick(turn, c.id, c.slot)) m.skip(); this.g.audio.fx('got', .5); this.draft(); }, 850);
  },
  brKeep() { const K = this.g.net.crew; if (K.s) K.say({ keep: 1 }); else this.g.brown.keep(); this.draft(); },
  brTake(id, slot = 1) { const K = this.g.net.crew; if (K.s) K.say({ pick: id, slot }); else this.g.brown.pick(id, slot); this.g.audio.fx('pick'); this.draft(); },
  brPick(id) {
    const B = this.g.brown, m = B.m, how = m.can(B.mine, id); if (how !== 'swap') return this.brTake(id);
    const k = m.d.kit[B.mine], b = i => `<button data-a="brSwap:${id}-${i}" ${i ? '' : 'autofocus'} style="--c:${KIT[k[i].id].color}"><span class="goes">Put it on ${say(i ? '{a2}' : '{a1}')}</span><small>You lose</small><i>${ICON[k[i].id]}</i><b>${title(k[i].id, k[i].lv)}</b><p>${what(k[i].id, k[i].lv)}</p></button>`;
    this.show('brSwapping', `<section class="page br"><div class="head"><h2>${KIT[id].up} replaces which one?</h2></div><div class="picks two">${b(0)}${b(1)}</div><div class="row"><button class="btn" data-a="draft">Back</button></div></section>`, () => this.draft());
  },
  brSwap(a) { const [id, s] = a.split('-'); this.brTake(id, +s); },

  // ---- in the race ----
  brownStart(ev) {
    const B = this.g.brown; this.brKey = this.jetKey = this.feedKey = this.tabKey = ''; this.chaseKey = null; this.fuse(null); $('#slots').innerHTML = '<div></div><div></div><div></div>'; $('#feed').innerHTML = $('#match').innerHTML = ''; $('#hud').classList.toggle('teaching', !!ev.tutor); $('#school').hidden = true; if (ev.tutor) { $('#intro').className = ''; if (ev.tutor.tries) this.teach(ev.tutor); return; } this.lineStart(); const t = B.m.course, e = $('#intro'), k = B.m.d.kit[B.mine];
    e.innerHTML = `<div style="--c:${t.color}"><small>${ev.one ? 'One race. First over the line wins. Map:' : `Race ${ev.race + 1} of 3${ev.race === 2 ? ', counts double' : ''}. Map:`}</small><b>${t.name}</b><p>${ev.race ? '' : ev.one ? 'Tricks fill the Fuse. One part of it pays for an ability, a full one for a boost.' : 'Tricks fill the Fuse. One part of it pays for your ability, a full one for a boost.'}</p>${k.map((q, i) => q ? `<p class="brline"><i style="--c:${KIT[q.id].color}">${ICON[q.id]}</i><span>${say(i ? '{a2}' : '{a1}')} ${title(q.id, q.lv)}<small>${what(q.id, q.lv)}</small></span></p>` : '').join('')}</div>`; e.className = 'on';
  },
  /** Where all riders are on the track, on a line from the start at the bottom to the finish at the top. People stand out from computer riders. */
  lineStart() {
    const B = this.g.brown; $('#line').innerHTML = `<em>${FLAG}Finish</em><svg aria-hidden="true">${B.R.map(r => `<path stroke="${B.def(r.seat).look.jacket}"/>`).join('')}</svg>` + B.R.map(r => `<i style="--c:${B.def(r.seat).look.jacket}"></i><p style="--c:${B.def(r.seat).look.jacket}">${r.seat === B.mine ? '' : PERSON}<b>${r.seat === B.mine ? 'You' : esc(B.name(r.seat))}</b><span></span></p>`).join(''); this.lineT = 0; this.lineKey = [];
  },
  lineLive(B, S) {
    const e = $('#line'), H = e.clientHeight; if (!H || (this.lineT = (this.lineT || 0) + 1) % 4 !== 1) return; const ev = this.g.ev, N = ev.net && this.g.net, ways = e.querySelectorAll('path'), dots = e.querySelectorAll('i'), tags = e.querySelectorAll('p'); if (tags.length !== B.R.length) return;
    const L = B.R.map((r, i) => ({ r, i, u: r.done ? 1 : clamp((r.sim.s - ev.from) / (ev.to - ev.from)) })), size = tags[0].offsetHeight + 3, rank = B.order();
    // Names that would lie on top of each other move apart as a group, the leader on top
    L.sort((a, b) => rank.indexOf(a.r) - rank.indexOf(b.r)); const heaps = []; L.forEach((x, n) => { x.at = H * (1 - x.u); let h = { sum: x.at - n * size, of: [x] }; while (heaps.length && heaps.at(-1).sum / heaps.at(-1).of.length > h.sum / h.of.length) { const g = heaps.pop(); h = { sum: g.sum + h.sum, of: [...g.of, ...h.of] }; } heaps.push(h); });
    let n = 0; for (const h of heaps) for (const x of h.of) x.y = clamp(h.sum / h.of.length, 0, H - (L.length - 1) * size) + n++ * size;
    for (const { r, i, at, y } of L) {
      const me = r.seat === B.mine, human = !me && !!B.seats[r.seat].p && !N?.gone?.[r.seat], d = Math.round(Math.abs(r.sim.s - S.s) / 10) * 10, t = r.done ? 'finished' : r.out ? 'left' : me ? '' : `${d} m`, c = me ? 'me' : r.out ? 'out' : human ? 'pal' : '', k = `${at | 0}|${y | 0}|${t}|${c}`; if (this.lineKey[i] === k) continue; this.lineKey[i] = k;
      dots[i].style.transform = `translateY(${at.toFixed(1)}px)`; tags[i].style.transform = `translateY(${y.toFixed(1)}px)`; ways[i].setAttribute('d', `M34 ${at.toFixed(1)}L6 ${y.toFixed(1)}H0`); if (dots[i].className !== c) dots[i].className = tags[i].className = c; tags[i].lastChild.textContent = t;
    }
  },
  /** The fuse on the start line, burning towards the keg. */
  fuse(Q, gone) {
    const e = $('#gauge'); if (!Q) { e.className = ''; this.gQ = null; document.body.classList.remove('squeezing'); return; }
    if (this.gQ !== Q) {
      this.gQ = Q; document.body.classList.add('squeezing'); const D = drawFuse(Q.q), [kx, ky] = D.end;
      e.innerHTML = `<b>${say('Jump {jump} in the green, just before it blows')}</b><svg viewBox="0 0 900 330" role="img" aria-label="A fuse burning towards a powder keg"><path class="bed" d="${D.d}"/><g class="rope"></g><path class="ash" d="${D.d}"/>
        <g class="keg" transform="translate(${kx} ${ky})"><path d="M-46 6q46-17 92 0q22 50 0 100q-46 17-92 0q-22-50 0-100z" fill="#b8622a" stroke="#0b0e1a" stroke-width="7"/><path d="M-20 0q-9 56 0 112M20 0q9 56 0 112" stroke="#7a3a14" stroke-width="5" fill="none"/><path d="M-56 32q56 17 112 0M-56 82q56 17 112 0" stroke="#2b2622" stroke-width="11" fill="none"/><path d="M0 40l7 13 14 2-10 10 2 15-13-7-13 7 2-15-10-10 14-2z" fill="#ffd23a"/></g>
        <g class="spark"><circle r="30" fill="#ff8a2e" opacity=".35"/><path d="M0-27L6-8L26-9L10 4L17 23L0 11L-17 23L-10 4L-26-9L-6-8Z" fill="#ffe14a" stroke="#ff6a1f" stroke-width="4" stroke-linejoin="round"/><circle r="8" fill="#fff"/></g><g class="boom" transform="translate(${kx} ${ky + 50})"><path d="M0-120L26-52L92-86L62-20L132 0L62 24L88 92L22 58L0 128L-24 58L-92 88L-60 22L-132 0L-62-22L-90-88L-26-52Z" fill="#ff7a1f" stroke="#0b0e1a" stroke-width="8" stroke-linejoin="round"/><path d="M0-66L15-28L52-46L34-10L72 0L34 13L48 50L12 32L0 70L-13 32L-50 48L-33 12L-72 0L-34-12L-50-48L-14-28Z" fill="#ffe14a"/><text y="20" text-anchor="middle">GO</text></g></svg><p><i style="--c:#dcae72"></i>Rope<i style="--c:#ff6a2a"></i>Powder: fast<i style="--c:#58a6f0"></i>Wet: slow</p><strong></strong>`;
      const P = this.gP = e.querySelector('.bed'), len = this.gL = P.getTotalLength(), seg = (a, b, c, w = 13, x = '') => `<path d="${D.d}" stroke="${c}" stroke-width="${w}" stroke-dasharray="0 ${(a * len).toFixed(1)} ${((b - a) * len).toFixed(1)} 9999" ${x}/>`; let at = 0, h = '';
      for (const [l, k] of Q.q.legs) { h += seg(at, Math.min(1, at + l + .004), ['#58a6f0', '#dcae72', '#ff6a2a'][k]); at += l; } const g0 = Q.where(Q.q.w), y0 = Q.where(Q.q.w + NEAR); h += seg(y0, g0, '#ffd23a', 20) + seg(g0, 1, '#1fe08a', 28); e.querySelector('.rope').innerHTML = h; this.gA = e.querySelector('.ash'); this.gS = e.querySelector('.spark'); this.gK = e.querySelector('.keg'); this.gW = e.querySelector('strong'); this.gX = -1;
    }
    const x = Q.at; if (x !== this.gX || Q.lit) { this.gX = x; const p = this.gP.getPointAtLength(x * this.gL), z = Q.lit ? .8 + Math.random() * .5 : 0; this.gS.setAttribute('transform', `translate(${p.x.toFixed(1)} ${p.y.toFixed(1)}) rotate(${Math.random() * 70 | 0}) scale(${(Q.fast < 1e-4 ? z * .5 : z).toFixed(2)})`); this.gA.setAttribute('stroke-dasharray', `${(x * this.gL).toFixed(1)} 9999`); }
    const c = `on ${Q.end}${gone ? ' blown' : Q.lit ? ' lit' : ''}`; if (e.className !== c) { e.className = c; this.gW.textContent = { green: 'Perfect! The blast throws you forward', near: 'Good, a bit early', none: 'Too early. Normal start', burst: 'Too late! You got all of it' }[Q.end] || ''; }
  },
  /** The boxes over the Fuse, 0 and 1 for the abilities, 2 for boost. how: 'hit' it was used, 'back' its pause is over, 'no' it can't be used now. */
  slotDo(i, how) { const e = $('#slots').children[i]; if (!e) return; e.classList.remove('hit', 'back', 'no'); void e.offsetWidth; e.classList.add(how); },
  /** The running combo stands beside the three boxes, or higher up where the speed leaves no room. Their width follows the names and texts in them. */
  seat(slots) {
    const e = $('#combo'), on = e.classList.contains('on'), key = on ? `${slots}${this.jetKey}${innerWidth}x${innerHeight}` : '';
    if (!on || key === this.seatKey) return; this.seatKey = key;
    if (innerWidth < 1101 || document.documentElement.classList.contains('phone')) { e.style.left = e.style.width = e.style.bottom = ''; return; }
    const box = $('#slots').getBoundingClientRect(), beside = box.right + 16, gap = $('#speed').getBoundingClientRect().left - 16 - beside, low = gap >= 236, room = innerWidth - 176 - beside, above = !low && room < 236; // in a narrow window over the boxes, right of the rider
    const from = above ? innerWidth / 2 + 90 : beside, w = above ? 240 : Math.min(300, low ? gap : room);
    e.style.width = `${w}px`; e.style.left = `${from + w / 2}px`; e.style.bottom = low ? '' : above ? `${innerHeight - box.top + 12}px` : '158px';
  },
  /** Boost and the two abilities with what they would do right now, who hit whom, and how the match stands. */
  brownHud(B, S) {
    if (this.g.ev.tutor && this.teachWas !== scheme() && !$('#school').hidden) this.teach(this.g.ev.tutor);
    this.lineLive(B, S); const R = B.rules, me = this.g.me, bar = R.bar(S), L = [0, 1].map(i => R.info(me, i)), dist = x => Math.max(1, Math.round((x.sim.s - S.s) / 5) * 5);
    const line = q => q.st === 'empty' ? 'Pick one after this race' : q.st === 'cool' ? `Ready in ${Math.ceil(q.left)} s` : q.st === 'alone' ? 'No one ahead' : q.near >= 0 ? q.near ? `${q.near} ${q.near === 1 ? 'rider' : 'riders'} in reach` : 'Nobody beside you' : q.to.length ? `At ${q.to.map(x => x.def.name).join(', ')}${q.to.length === 1 ? `, ${dist(q.to[0])} m` : ''}` : 'Drops behind you';
    const key = scheme() + L.map(q => q.st + (q.k?.id || '') + (q.k?.lv || '') + line(q)).join('|'), dress = (e, c) => { if (e.className.replace(/ (hit|back|no)\b/g, '') !== c) e.className = c + (/ (hit|back|no)\b/.exec(e.className)?.[0] || ''); }; if (key !== this.brKey) { this.brKey = key; L.forEach((q, i) => { const e = $('#slots').children[i]; dress(e, `slot ${q.st === 'wait' ? 'ready' : q.st}`); e.style.setProperty('--c', q.k ? KIT[q.k.id].color : '#6b759b'); e.innerHTML = `<i>${q.k ? ICON[q.k.id] : ''}${q.st === 'cool' ? `<s>${Math.ceil(q.left)}</s>` : ''}</i><div><b>${say(i ? '{a2}' : '{a1}')} ${q.k ? title(q.k.id, q.k.lv) : 'Empty'}</b><span>${q.st === 'poor' ? `Needs ${many(q.k.id, q.k.lv)}` : line(q)}</span></div><u></u>`; }); }
    L.forEach((q, i) => { const f = (q.k ? Math.min(1, bar / price(q.k.id, q.k.lv)) : 0).toFixed(2), e = $('#slots').children[i]; if (e.f !== f) { e.f = f; e.style.setProperty('--f', f); } const k = q.st === 'cool' ? (q.left / COOL).toFixed(3) : 0; if (e.k !== k) { e.k = k; e.style.setProperty('--k', k); } });
    { // boost: on while it burns, ready with a full Fuse
      const J = TUNE.jet, e = $('#slots').children[2], on = S.jet > 0, full = S.meter > 1 - 1e-6, st = on ? 'on' : full ? 'ready big' : 'poor', t = on ? 'Boosting' : !full ? 'Needs a full Fuse' : S.jetAsk > J.soon ? 'When you land' : 'Ready', key = scheme() + st + t;
      if (key !== this.jetKey) { this.jetKey = key; dress(e, `slot jet ${st}`); e.innerHTML = `<i>${ICON.boost}</i><div><b>${say('{boost}')} Boost</b><span>${t}</span></div><u></u>`; }
      const f = (on ? S.jet / J.t : Math.min(1, S.meter)).toFixed(2); if (e.f !== f) { e.f = f; e.style.setProperty('--f', f); } if (full && !this.jetFull && !on) this.slotDo(2, 'back'); this.jetFull = full;
    }
    this.seat(key);
    const c = me.done || S.meter > .999 || !(me.chase >= .1) ? '' : `You are behind: tricks fill ×${(1 + Math.round(me.chase * 10) / 10).toFixed(1)}`; if (c !== this.chaseKey) { this.chaseKey = c; const e = $('#chase'); e.hidden = !c; e.textContent = c; }
    const F = R.feed.filter(x => R.time - x.t < 5), fk = F.map(x => x.t).join(); if (fk !== this.feedKey) { this.feedKey = fk; $('#feed').innerHTML = F.map(x => `<li class="${x.by === me || x.to === me ? 'mine' : ''}">${this.chip(x.by.seat)}<i style="--c:${KIT[x.id].color}">${ICON[x.id]}</i>${this.chip(x.to.seat)}</li>`).join(''); }
    if ((this.tabT = (this.tabT || 0) + 1) % 12 === 0) {
      const d = B.m.d, T = d.race ? B.m.table(B.order().map(r => r.seat), true) : [], h = T.length ? `<b>${d.race === 2 ? 'Match, if it ended now' : 'Points, if it ended now'}</b><ol>${T.map(x => `<li class="${x.seat === B.mine ? 'me' : ''}">${this.chip(x.seat)}<span>${x.pts}</span></li>`).join('')}</ol>` : ''; if (h !== this.tabKey) { this.tabKey = h; $('#match').innerHTML = h; }
      const N = this.g.net, c = this.g.hold ? `Waiting for ${N.race ? N.race.seats.map((s, i) => s.p && s.p !== N.myId && !N.members().find(m => m.id === s.p)?.d.ok ? B.name(i) : '').filter(Boolean).join(', ') || 'the start' : 'the start'}` : B.left ? `Race ends in ${Math.ceil(B.left)}` : d.one ? time(Math.max(0, this.g.st.time)).slice(0, -1) : `Race ${d.race + 1} of 3`; if (this.brClock !== c) { this.brClock = c; $('#clock').textContent = c; $('#clock').classList.toggle('hurry', !!B.left); }
    }
  },
};
const PERSON = '<svg viewBox="0 0 20 20" role="img" aria-label="friend"><circle cx="10" cy="5.5" r="4.500"/><path d="M1.500 20c0-6 3-9 8.500-9s8.500 3 8.500 9z"/></svg>', FLAG = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 1h3v22H3zM8 2h14v12H8z"/><path d="M8 2h3.500v4H8zM15 2h3.500v4H15zM11.500 6H15v4h-3.500zM18.500 6H22v4h-3.500zM8 10h3.500v4H8zM15 10h3.500v4H15z" fill="#0b0e1a"/></svg>';
const time = t => `${Math.floor(t / 60)}:${(t % 60).toFixed(2).padStart(5, '0')}`, count = n => n === 1 ? 'once' : n === 2 ? 'twice' : `${n} times`;

// ---- the two drawings ----
/** Every key the mode uses, lit up on a keyboard. Follows the player's own bindings. */
function board() {
  const ROWS = [['Digit1', 'Digit2', 'Digit3', 'Digit4', 'Digit5', 'Digit6', 'Digit7', 'Digit8', 'Digit9', 'Digit0'], ['KeyQ', 'KeyW', 'KeyE', 'KeyR', 'KeyT', 'KeyY', 'KeyU', 'KeyI', 'KeyO', 'KeyP'], ['KeyA', 'KeyS', 'KeyD', 'KeyF', 'KeyG', 'KeyH', 'KeyJ', 'KeyK', 'KeyL'], ['ShiftLeft', 'KeyZ', 'KeyX', 'KeyC', 'KeyV', 'KeyB', 'KeyN', 'KeyM'], ['ControlLeft', 'AltLeft', 'Space', 'AltRight']];
  const G = { left: ['steer', 'Left,|spin'], right: ['steer', 'Right,|spin'], up: ['steer', 'Tuck,|flip'], down: ['steer', 'Brake,|flip'], jump: ['jump', 'Jump'], ...(FLIPS ? { drift: ['trick', 'Flip|trick'] } : {}), boost: ['boost', 'Boost'], a1: ['abil', 'Ability|1'], a2: ['abil', 'Ability|2'], shove: ['side', 'Shove'], g1: ['trick', 'Grab'], g2: ['trick', 'Grab'], g4: ['trick', 'Grab'], g8: ['trick', 'Grab'], look: ['side', 'Look|back'], reset: ['side', 'Back on|track'] }, by = {}; for (const a in G) { const c = keysOf(a)[0]; if (c) by[c] = G[a]; }
  const WIDE = { ShiftLeft: 1.6, ControlLeft: 1.5, AltLeft: 1.3, Space: 5.6, AltRight: 1.3 }, IN = [.5, .8, 0, 0, 0], extra = Object.keys(by).filter(c => !ROWS.flat().includes(c)); if (extra.length) ROWS.push(extra); const U = 100; let out = '';
  ROWS.slice(1).forEach((r, i) => { let x = (IN[i] || 0) * U; const y = i * U; for (const c of r) { const w = (WIDE[c] || 1) * U - 8, g = by[c], L = g ? g[1].split('|') : []; out += `<g class="${g?.[0] || 'off'}"><rect x="${x}" y="${y}" width="${w}" height="92" rx="13"/><text x="${x + 12}" y="${y + 34}" class="k">${esc(keyName(c))}</text>${L.map((t, k) => `<text x="${x + 12}" y="${y + 82 - (L.length - 1 - k) * 20}">${t}</text>`).join('')}</g>`; x += (WIDE[c] || 1) * U; } });
  return `<svg class="kbsvg" viewBox="-3 -3 1056 ${(ROWS.length - 1) * U}" role="img" aria-label="Keyboard with the keys of this mode">${out}</svg>${legend(true)}`;
}
const legend = kb => `<ul class="kblegend"><li class="steer">Steer, also in the air. A nudge only steers, hold it to spin or flip</li><li class="jump">Jump</li><li class="trick">Tricks: ${FLIPS ? 'flip the board or grab' : 'grab'} in the air, ${kb ? 'grind on rails, butter on snow' : 'grind on rails'}</li><li class="boost">Boost, takes a full Fuse</li><li class="abil">Your two abilities</li></ul>`;
/** The line of a fuse, from the match to the keg. Always inside 900 by 330. */
function drawFuse(q) {
  const r = rng(q.z + 1), P = [], N = 150, n = 2.4 + r() * 1.4, f = r() * 6.28, A = 66 + r() * 26, ex = 800, ey = 178; let end = [ex, ey];
  for (let i = 0; i <= N; i++) {
    const u = i / N, in0 = Math.min(1, u * 7), out = Math.min(1, (1 - u) * 6); let x = 46 + (ex - 46) * u, y = 150;
    if (q.shape === 'waves') y += A * Math.sin(u * n * 6.28 + f) * (.6 + .4 * Math.sin(u * 9 + f)); if (q.shape === 'zigzag') { const t = (u * n * 1.3 + f) % 1; y += A * (Math.abs(t - .5) * 4 - 1); }
    if (q.shape === 'loops') { const a = u * 6.28 * Math.round(n + 1.5) + 3.14, R = 74 * Math.min(in0, out); x += Math.sin(a) * R; y -= Math.cos(a) * R * 1.05; } if (q.shape === 'spiral') { const a = (1 - u) * 6.28 * (1.6 + (n - 2.4) * .4) + 4.71, R = 1 - .8 * u; x = 450 + Math.cos(a) * 390 * R; y = 150 + Math.sin(a) * 128 * R; end = null; }
    P.push([x, y]);
  }
  if (!end) { end = P.at(-1); end[1] = Math.min(178, end[1]); } else for (let i = 0; i < P.length; i++) { const u = i / N, k = Math.max(0, (u - .8) / .2); P[i][1] += (ey - P[i][1]) * k * k * (3 - 2 * k); }
  if (q.flip) for (const p of P) p[0] = 900 - p[0]; return { d: 'M' + P.map(p => p[0].toFixed(1) + ' ' + p[1].toFixed(1)).join('L'), end: P.at(-1) };
}
const SHAPE = { cross: '✕', circle: '○', square: '□', triangle: '△' };
/** The controller with a line to every part that does something. */
function padDraw(set) {
  const at = { 0: [512, 262, 'r'], 1: [548, 226, 'r'], 2: [476, 226, 'r'], 3: [512, 190, 'r'], 4: [196, 96, 'l'], 5: [512, 96, 'r'], 6: [196, 58, 'l'], 7: [512, 58, 'r'], 8: [262, 150, 'l'], 9: [446, 150, 'r'], 11: [430, 306, 'r'] };
  const does = [['a1', 'Ability 1', 'abil'], ['a2', 'Ability 2', 'abil'], ['boost', 'Boost', 'boost'], ['shove', 'Shove', 'side'], ['jump', 'Jump', 'jump'], ...(FLIPS ? [['drift', 'Flip trick, in the air', 'trick']] : []), ['fire', 'Look back', 'side'], ['reset', 'Back on the track', 'side']];
  const L = does.map(([a, t, c]) => ({ i: padOf(a), t, c })).filter(x => at[x.i]).map(x => ({ ...x, x: at[x.i][0], y: at[x.i][1], side: at[x.i][2] }));
  L.push({ t: 'Steer. In the air: spin, flip', c: 'steer', x: 278, y: 306, side: 'l', n: 'Left stick' }, { t: 'Grab in the air, grind on rails', c: 'trick', x: 430, y: 306, side: 'r', n: 'Right stick' });
  const col = { abil: '#ffc21a', boost: '#ff7a3c', jump: '#19f0c8', steer: '#8fd0ff', trick: '#ff8fd0', side: '#c3cbe6' }; let out = '';
  for (const s of ['l', 'r']) { const G = L.filter(x => x.side === s).sort((a, b) => a.y - b.y), step = 400 / Math.max(1, G.length); G.forEach((q, i) => { const y = Math.max(28, 28 + i * Math.min(66, step)), X = s === 'l' ? 96 : 640; out += `<path d="M${q.x} ${q.y}L${s === 'l' ? X + 34 : X - 14} ${y - 6}H${s === 'l' ? X + 6 : X}" fill="none" stroke="${col[q.c]}" stroke-width="2.500" opacity=".85"/><circle cx="${q.x}" cy="${q.y}" r="5" fill="${col[q.c]}"/><text x="${s === 'l' ? X : X + 6}" y="${y - 8}" text-anchor="${s === 'l' ? 'end' : 'start'}" class="n" style="fill:${col[q.c]}">${q.n || SHAPE[padName(q.i, set)] || padName(q.i, set)}</text><text x="${s === 'l' ? X : X + 6}" y="${y + 15}" text-anchor="${s === 'l' ? 'end' : 'start'}">${q.t}</text>`; }); }
  const face = (x, y, d, c) => `<circle cx="${x}" cy="${y}" r="17" fill="#1b2138" stroke="#fff" stroke-width="2"/><g transform="translate(${x - 9} ${y - 9}) scale(.75)"><path d="${d}" fill="none" stroke="${c}" stroke-width="3" stroke-linejoin="round" stroke-linecap="round"/></g>`, ps = set === 'ps';
  const letters = (x, y, t, c) => `<circle cx="${x}" cy="${y}" r="17" fill="#1b2138" stroke="#fff" stroke-width="2"/><text x="${x}" y="${y + 7}" text-anchor="middle" style="fill:${c}" class="n">${t}</text>`;
  return `<svg class="padsvg" viewBox="-190 0 1120 436" role="img" aria-label="Controller with the buttons of this mode"><g fill="#141a2e" stroke="#e8edf7" stroke-width="3"><path d="M160 74q0-26 30-26h12q26 0 30 26zM476 74q4-26 30-26h12q30 0 30 26z"/><rect x="158" y="82" width="78" height="26" rx="12"/><rect x="472" y="82" width="78" height="26" rx="12"/><path d="M232 118H476C560 104 590 140 604 214C618 290 626 372 584 380C540 388 520 332 486 318H222C188 332 168 388 124 380C82 372 90 290 104 214C118 140 148 104 232 118Z"/></g><rect x="290" y="126" width="128" height="78" rx="10" fill="#0f1426" stroke="#e8edf7" stroke-width="2"/><g fill="#1b2138" stroke="#e8edf7" stroke-width="2"><path d="M186 190h20v20h20v20h-20v20h-20v-20h-20v-20h20z"/><circle cx="278" cy="282" r="33"/><circle cx="430" cy="282" r="33"/></g><circle cx="278" cy="282" r="20" fill="#e8edf7"/><circle cx="430" cy="282" r="20" fill="#e8edf7"/>${ps ? face(512, 262, 'M6 6L18 18M18 6L6 18', '#8fbcff') + face(548, 226, 'M12 5a7 7 0 1 0 .01 0Z', '#ff7a7a') + face(476, 226, 'M6 6H18V18H6Z', '#ff9ad6') + face(512, 190, 'M12 4.500L19 17H5Z', '#5fe3b8') : letters(512, 262, 'A', '#6fdc6a') + letters(548, 226, 'B', '#ff7a6a') + letters(476, 226, 'X', '#6ab6ff') + letters(512, 190, 'Y', '#ffd84d')}${out}</svg>${legend()}`;
}
