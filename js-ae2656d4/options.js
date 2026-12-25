// The Options pages: what can be changed, what it says, and what happens when it does.
import * as C from './career.js';
import * as In from './input.js';

const pct = v => Math.round(v * 100), O = () => C.save.opt;
/** A list of fixed choices. `vals` holds [value, label] pairs. */
const pick = (k, t, d, vals, after) => ({ k, t, d, get: () => { const v = O()[k]; return (vals.find(x => x[0] === v) || vals[0])[1]; }, step: (n, g, wrap) => { const i = Math.max(0, vals.findIndex(x => x[0] === O()[k])), j = i + n; O()[k] = vals[wrap ? (j + vals.length) % vals.length : Math.min(vals.length - 1, Math.max(0, j))][0]; after?.(g); } });
/** A value from lo to hi in steps, shown as a bar. */
const bar = (k, t, d, [lo, hi, by], after, show = v => pct(v)) => ({ k, t, d, bar: () => (O()[k] - lo) / (hi - lo), get: () => show(O()[k]), step: (n, g, wrap) => { let v = Math.round((O()[k] + n * by) / by) * by; if (wrap && v > hi + 1e-6) v = lo; O()[k] = +Math.min(hi, Math.max(lo, v)).toFixed(3); after?.(g); } });
/** One part of the graphics. Changing it makes the overall quality "Custom". */
const part = (k, t, d, vals) => ({ k: 'g-' + k, t, d, get: g => { const v = g.q[k]; return vals.reduce((a, b) => Math.abs(b[0] - v) < Math.abs(a[0] - v) ? b : a)[1]; }, step: (n, g, wrap) => {
  const v = g.q[k], i = vals.reduce((a, b, j) => Math.abs(b[0] - v) < Math.abs(vals[a][0] - v) ? j : a, 0), j = i + n, o = O(); if (o.quality !== 'custom') { o.base = g.qName; o.gfx = {}; o.quality = 'custom'; }
  o.gfx[k] = vals[wrap ? (j + vals.length) % vals.length : Math.min(vals.length - 1, Math.max(0, j))][0]; if (k === 'particles') o.gfx.flakes = Math.round(o.gfx.particles * .72); g.applyQuality();
} });
const keyRow = ([a, t, d]) => ({ k: 'key-' + a, t, d: d + ' Choose it, then press the new key.', html: () => In.keysOf(a).slice(0, 2).map(In.drawKey).join(' '), bind: ['key', a] });
const padRow = a => { const [, t, d] = In.ACTIONS.find(x => x[0] === a); return { k: 'pad-' + a, t, d: d + ' Choose it, then press the new button. The left stick always steers and the right stick always does tricks.', html: () => In.drawPad(In.padOf(a)), bind: ['pad', a] }; };
const setup = () => In.setup(O());

export const PAGES = {
  display: ['Display', () => [
    ...document.fullscreenEnabled === false || document.documentElement.requestFullscreen === undefined ? [] : [{ k: 'full', t: 'Full screen', d: 'Fills the whole screen. Press Escape to leave it.', get: () => document.fullscreenElement ? 'On' : 'Off', step: (_, g) => { const p = document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen?.(); p?.catch?.(() => {}); setTimeout(() => g.ui.screen === 'options' && g.ui.options(), 300); } }],
    pick('res', 'Resolution', 'Automatic draws fewer pixels when the picture would stutter. A fixed number stays as it is.', [['auto', 'Automatic'], [.5, '50%'], [.6, '60%'], [.7, '70%'], [.8, '80%'], [.9, '90%'], [1, '100%'], [1.25, '125%'], [1.5, '150%']], g => { g.scale = 1; g.resize(); }),
    pick('target', 'Aim for', 'How smooth automatic resolution tries to keep the game. Pick what your screen can show.', [[60, '60 fps'], [90, '90 fps'], [120, '120 fps'], [144, '144 fps'], [30, '30 fps']]),
    pick('fps', 'Frame rate counter', 'Shows frames per second in the corner.', [[0, 'Off'], [1, 'On']]),
  ]],
  graphics: ['Graphics', g => [
    { k: 'quality', t: 'Overall quality', d: `Sets everything on this page at once. Automatic picks by your graphics card: ${g.gpuName()}.`, get: g => ({ auto: `Automatic, ${{ light: 'light', low: 'low', high: 'high', ultra: 'ultra' }[g.qName]}`, light: 'Light', low: 'Low', high: 'High', ultra: 'Ultra', custom: 'Custom' })[O().quality], step: (n, g, wrap) => { const L = ['auto', 'light', 'low', 'high', 'ultra'], i = Math.max(0, L.indexOf(O().quality)) + n; O().quality = L[wrap ? (i + 5) % 5 : Math.min(4, Math.max(0, i))]; g.applyQuality(); } },
    part('shadow', 'Shadows', 'Sharper shadows from riders, trees and buildings. One of the bigger costs.', [[0, 'Off'], [1024, 'Low'], [2048, 'High'], [4096, 'Very high']]),
    part('view', 'View distance', 'How far down the mountain you can see trees and buildings.', [[430, 'Short'], [620, 'Medium'], [1000, 'Far'], [1900, 'Very far']]),
    part('detail', 'Trees and crowds', 'How many there are. Changing it rebuilds the mountain for a moment.', [[.3, 'Few'], [.6, 'Some'], [1, 'Many'], [1.7, 'Packed']]),
    part('particles', 'Powder', 'Snow spray, sparks and falling snow.', [[420, 'Light'], [1200, 'Medium'], [3000, 'Heavy'], [7000, 'Blizzard']]),
    part('msaa', 'Smooth edges', 'Takes the stair steps off rails and roofs.', [[0, 'Off'], [2, 'Low'], [4, 'High'], [8, 'Very high']]),
    part('bloom', 'Glow', 'Light spills from neon, sparks and the sun.', [[0, 'Off'], [.35, 'Soft'], [.65, 'Full']]),
    bar('blur', 'Motion blur', 'Smears the edges of the picture at speed. Turn it down if it bothers you.', [0, 1, .1]),
  ]],
  sound: ['Sound', () => [
    bar('music', 'Music', 'All songs were made for this game.', [0, 1, .1], g => g.audio.volumes()),
    bar('sfx', 'Sound effects', 'Board, wind, crowd and everything else.', [0, 1, .1], g => g.audio.volumes()),
  ]],
  controls: ['Controls', () => [
    { k: 'how', t: 'Controls and combos', d: 'Every move on one page, with a live test of your keys and buttons.', html: () => 'Open', go: g => g.ui.how('options') },
    pick('pad', 'Controller buttons', 'Which button names the game shows.', [['ps', 'PlayStation'], ['xbox', 'Xbox']], setup),
    bar('rumble', 'Vibration', 'How strongly the controller shakes on landings and crashes.', [0, 1, .1], g => { setup(); In.rumble(.8, .5, 180); }),
    bar('dead', 'Stick dead zone', 'How far the stick moves before anything happens. Raise it if you drift without touching the stick.', [.04, .4, .02], setup),
    pick('curve', 'Stick response', 'Gentle gives finer steering near the middle. Direct turns hard at once.', [[1, 'Normal'], [2, 'Direct'], [0, 'Gentle']], setup),
    pick('flip', 'Stick up and down', 'Reversed: pull back to tuck and flip forwards.', [[0, 'Normal'], [1, 'Reversed']], setup),
    { head: 'Keyboard' }, ...In.ACTIONS.map(keyRow), { head: 'Controller' }, ...Object.keys(In.DEFAULT_PAD).map(padRow),
    { k: 'defaults', t: 'Restore all buttons', d: 'Puts every key and button back where it was at the start.', html: () => '', go: g => { O().keys = {}; O().pads = {}; setup(); g.ui.options(); } },
  ]],
  game: ['Game', g => [
    pick('help', 'Steering help', 'Off: the board goes where you point it. Light and Strong turn you back toward the track when you let go.', [[0, 'Off'], [.5, 'Light'], [1, 'Strong']], g => { if (g.me) g.me.sim.help = O().help; }),
    pick('cam', 'Camera distance', 'How far behind you the camera rides.', [[0, 'Close'], [1, 'Normal'], [2, 'Far']]),
    pick('lens', 'Speed lens', 'How much the picture widens as you go faster.', [[1, 'Normal'], [1.5, 'Strong'], [0, 'Off']]),
    bar('shake', 'Camera shake', 'Shakes on landings, crashes and boost.', [0, 1, .1]),
    pick('unit', 'Speed shown in', 'For the number at the bottom right.', [['km', 'km/h'], ['mph', 'mph']]),
    { k: 'tips', t: 'Show the tips again', d: 'Brings back the hints for moves you have already learned.', html: () => g.ui.tipsBack ? 'Done' : '', go: g => { C.save.seen = {}; C.store(); g.ui.tipsBack = true; g.ui.options(); } },
    { k: 'wipe', t: g.ui.sure ? 'Sure? Everything goes' : 'Erase career', d: 'Deletes medals, credits, upgrades and records. Options stay.', html: () => '', go: g => { if (g.ui.sure) { C.wipe(); g.ui.sure = false; } else g.ui.sure = true; g.ui.options(); } },
  ]],
};

/** Mixed into the UI class. */
export const OptionsUI = {
  options(from) {
    if (from) this.setFrom = from; const g = this.g, tab = this.optTab ||= 'display', rows = this.optRows = PAGES[tab][1](g), foc = this.optF?.[tab];
    this.show('options', `<section class="opts dark"><p class="over-t">Make it yours</p><h2>Options</h2><div class="otabs">${In.say(In.device.kind === 'pad' ? '<span class="shl">L1</span>' : '<span class="key">Q</span>')}${Object.entries(PAGES).map(([k, [n]]) => `<button data-a="optPage:${k}" id="op-${k}" tabindex="-1" class="${k === tab ? 'on' : ''}">${n}</button>`).join('')}${In.device.kind === 'pad' ? '<span class="shl">R1</span>' : '<span class="key">E</span>'}</div><div class="olist">${rows.map((r, i) => r.head ? `<h3>${r.head}</h3>` : `<button data-a="optGo:${i}" id="o-${r.k}" class="orow">${this.optRow(r)}</button>`).join('')}</div><aside class="paper" id="opinfo"></aside><footer class="ofoot"><span class="vary"></span><button class="btn plainb" data-a="leaveSet" tabindex="-1">Back</button></footer></section>`, () => this.leaveSet(), foc && document.getElementById ? '#' + foc : '.orow');
    if (!document.activeElement?.classList.contains('orow')) this.show2(); this.optInfo(document.activeElement);
  },
  show2() { document.querySelector('.orow')?.focus({ preventScroll: true }); },
  optRow(r) { return `<b>${r.t}</b><span>${r.bar ? `<i class="obar"><i style="width:${(r.bar() * 100).toFixed(0)}%"></i></i>` : ''}${r.step ? '<em>‹</em>' : ''}<u>${r.html ? r.html() : r.get(this.g)}</u>${r.step ? '<em>›</em>' : ''}</span>`; },
  optPage(k) { this.optTab = k; this.sure = false; this.g.audio.fx('move'); this.options(); },
  /** Q and E, L1 and R1. */
  optTurn(n) { const L = Object.keys(PAGES), i = (L.indexOf(this.optTab) + n + L.length) % L.length; this.optPage(L[i]); },
  optAt(b) { const i = b?.dataset?.a?.match(/^optGo:(\d+)$/)?.[1]; return i === undefined ? null : this.optRows[+i]; },
  /** Left and right change the highlighted value. */
  optStep(n, b = document.activeElement, wrap) {
    const r = this.optAt(b); if (!r?.step) return false; r.step(n, this.g, wrap); C.store(); this.g.audio.fx('move');
    // Every row is redrawn: the overall quality and its parts change each other
    this.optRows.forEach((x, i) => { if (x.head) return; const e = document.getElementById('o-' + x.k); if (e) e.innerHTML = this.optRow(x); }); this.optInfo(b); return true;
  },
  optGo(i, b) {
    const r = this.optRows[+i]; if (r.step) return this.optStep(1, b, true); if (r.go) return r.go(this.g);
    if (r.bind) { const [kind, a] = r.bind, o = O(); b.classList.add('wait'); b.querySelector('u').textContent = kind === 'key' ? 'Press a key' : 'Press a button'; In.capture(kind, c => { if (this.screen !== 'options') return; if (c !== null) { if (kind === 'key') In.bindKey(o, a, c); else In.bindPad(o, a, c); C.store(); this.g.audio.fx('pick'); } this.options(); }); }
  },
  optInfo(b) {
    const r = this.optAt(b), e = document.getElementById('opinfo'); if (!r || !e) return; (this.optF ||= {})[this.optTab] = 'o-' + r.k;
    e.innerHTML = `<h3>${r.t}</h3><p>${r.d}</p><small id="opfps"></small>`; const f = document.querySelector('.ofoot .vary'); if (f) f.innerHTML = r.step ? `${In.say('{lr}')} Change` : `${In.device.kind === 'pad' ? In.say('{jump}') : '<span class="key">Enter</span>'} ${r.bind ? 'Then press the new one' : 'Choose'}`; this.optFps(true);
  },
  optFps(now) { if (!now && (this.opT = (this.opT || 0) + 1) % 20) return; const e = document.getElementById('opfps'); if (e && this.g.avg) e.textContent = `Now ${Math.round(1 / this.g.avg)} frames a second, ${Math.round(this.g.scale * (O().res === 'auto' ? 1 : O().res) * 100)}% resolution`; },
  leaveSet() { this.sure = false; this.tipsBack = false; In.capture('', null); if (this.g.ev && this.g.state === 'play') this.pauseMenu(); else this.title(); },
};
