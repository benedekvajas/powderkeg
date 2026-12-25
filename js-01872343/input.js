// Keyboard, gamepad and touch, all folded into the one input struct the sim reads.
import { clamp } from './util.js';

const HELD = new Set(); const on = (...k) => k.some(x => HELD.has(x));
// ---- Which key or button does what. Everything here can be changed in Options. ----
export const ACTIONS = [
  ['left', 'Steer left', 'Also spins to the left in the air.'], ['right', 'Steer right', 'Also spins to the right in the air.'], ['up', 'Tuck, frontflip', 'Faster in a straight line, hardly turns.'], ['down', 'Brake, backflip', 'Slows you down before a corner.'],
  ['jump', 'Jump', 'Hold to load, let go at the lip.'], ['drift', 'Drift', 'Swings the board around for hard corners at any speed. In the air it steers your flight. In The Keg Run there is no drift: here it does flip tricks in the air.'], ['boost', 'Boost', 'Burns the Fuse for speed, as long as you hold it. In The Keg Run one press is one hard push.'], ['shove', 'Shove', 'Or your second ability.'], ['fire', 'Item or ability', 'Uses what you carry.'],
  ['g1', 'Grab 1', 'Indy in the air, a nose butter on snow, a nosepress on a rail.'], ['g2', 'Grab 2', 'Mute in the air, a tail butter on snow, a tailpress on a rail.'], ['g4', 'Grab 3', 'Method in the air, a boardslide on a rail.'], ['g8', 'Grab 4', 'Stalefish in the air, a bluntslide on a rail.'],
  ['a1', 'First ability', 'The Keg Run: costs a part of the Fuse.'], ['a2', 'Second ability', 'The Keg Run: you pick it after the first race.'],
  ['spring', 'Springboard', 'Cinder Run only: up in the air, with no ramp.'], ['ball', 'Snowball', 'Cinder Run only: at the rider ahead of you.'], ['hook', 'Grapple', 'Cinder Run only: pulls you to the rider ahead.'],
  ['look', 'Look back', 'Who is behind you.'], ['reset', 'Back on the track', 'Costs a little time.'],
];
export const DEFAULT_KEYS = { left: ['KeyA', 'ArrowLeft'], right: ['KeyD', 'ArrowRight'], up: ['KeyW', 'ArrowUp'], down: ['KeyS', 'ArrowDown'], jump: ['Space'], drift: ['KeyH', 'KeyB'], boost: ['ShiftLeft', 'ShiftRight'], shove: ['KeyF', 'KeyE'], fire: ['KeyG', 'KeyT'], a1: ['KeyU'], a2: ['KeyO'], spring: ['Digit1'], ball: ['Digit2'], hook: ['Digit3'], g1: ['KeyJ', 'KeyZ', 'KeyY'], g2: ['KeyK', 'KeyX'], g4: ['KeyL', 'KeyC'], g8: ['KeyI', 'KeyV'], look: ['KeyQ', 'KeyN'], reset: ['KeyR'] }; // Y sits where Z does on a Hungarian or German keyboard
export const DEFAULT_PAD = { jump: 0, drift: 2, boost: 7, shove: 1, fire: 3, a1: 4, a2: 5, spring: 6, ball: 4, hook: 5, look: 11, reset: 8 };
let keys = { ...DEFAULT_KEYS }, pads = { ...DEFAULT_PAD }, tune = { dead: .16, curve: 1, flip: 1, rumble: 1 };
/** Take over the player's choices from the save file. */
export function setup(o) {
  keys = { ...DEFAULT_KEYS, ...o.keys }; pads = { ...DEFAULT_PAD, ...o.pads }; tune = { dead: o.dead ?? .16, curve: [1.7, 1, .7][o.curve ?? 1], flip: o.flip ? -1 : 1, rumble: o.rumble ?? 1 }; prompts.pad = o.pad; labels();
}
const RESERVED = new Set(['Escape', 'Enter', 'Tab', 'F5', 'F11', 'F12']); let catcher = null;
/** Hand the next key or button press to `f` instead of the game. f(null) means cancelled. */
export function capture(kind, f) { catcher = f ? { kind, f, idle: false } : null; }
/** Two actions that never meet in the same mode may share a button. */
const OWN = ['a1', 'a2'], CINDER = ['spring', 'ball', 'hook', 'fire'], clash = (a, b) => !(OWN.includes(a) && CINDER.includes(b) || OWN.includes(b) && CINDER.includes(a));
/** Give a key to an action. Whoever had it gets the old key of this action in return. */
export function bindKey(o, act, code) {
  const all = { ...DEFAULT_KEYS, ...o.keys }, was = all[act][0], out = {}; if (was === code) return;
  for (const k in all) out[k] = !clash(k, act) ? all[k] : k === act ? [code, ...all[k].slice(1).filter(c => c !== code)] : all[k].includes(code) ? all[k][0] === code ? [was, ...all[k].slice(1)] : all[k].filter(c => c !== code) : all[k];
  o.keys = out; setup(o);
}
export function bindPad(o, act, i) { const all = { ...DEFAULT_PAD, ...o.pads }, was = all[act]; for (const k in all) if (all[k] === i && clash(k, act)) all[k] = was; all[act] = i; o.pads = all; setup(o); }

const touch = { x: 0, y: 0, b: {} };
export const device = { kind: 'keys', keys: 'wasd' };
const menuListeners = []; export const onMenu = f => menuListeners.push(f);
const fire = k => menuListeners.forEach(f => f(k));
const MENU = { ArrowUp: 'up', KeyW: 'up', ArrowDown: 'down', KeyS: 'down', ArrowLeft: 'left', KeyA: 'left', ArrowRight: 'right', KeyD: 'right', Enter: 'ok', Space: 'ok', Escape: 'back', KeyP: 'pause', Backspace: 'back', KeyQ: 'prev', KeyE: 'next' };

const typing = e => e.target?.tagName === 'INPUT';
addEventListener('keydown', e => {
  if (catcher) { e.preventDefault(); e.stopPropagation(); if (e.repeat) return; if (e.code === 'Escape') { const c = catcher; catcher = null; c.f(null); } else if (catcher.kind === 'key' && !RESERVED.has(e.code)) { const c = catcher; catcher = null; c.f(e.code); } return; }
  if (typing(e)) { if (e.code === 'Enter' || e.code === 'Escape' || e.code === 'ArrowDown') { e.preventDefault(); e.target.blur(); fire('down'); } return; }
  if (e.ctrlKey || e.metaKey || e.altKey) return;
  if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space', 'Enter', 'Backspace', 'Tab'].includes(e.code)) e.preventDefault();
  device.kind = 'keys'; if (/^Arrow/.test(e.code)) device.keys = 'arrows'; else if (/^Key[WASD]$/.test(e.code)) device.keys = 'wasd'; if (!e.repeat || /^(Arrow|Key[WASD]$)/.test(e.code)) if (MENU[e.code]) fire(MENU[e.code]); if (!e.repeat) HELD.delete(e.code); HELD.add(e.code); // pressed again: goes to the end, as the newest
});
addEventListener('keyup', e => HELD.delete(e.code)); addEventListener('blur', () => HELD.clear());

/** -1, 0 or 1. Rolling from A to D holds both for a moment: the newest counts, so there is no gap in the turn. */
function pair(minus, plus) { let r = 0; for (const k of HELD) if (minus.includes(k)) r = -1; else if (plus.includes(k)) r = 1; return r; }

let last = []; let axis = 0;
// A Home Screen app on an iPhone: asking for controllers before the page was tapped may leave it without one for good, so the first question waits for a tap
let asking = navigator.standalone !== true; if (!asking) addEventListener('click', () => { asking = true; }, true);
let mine = -1, crossed = '', refused = false;
/** Every controller the browser shows to this page. */
function all() { if (!asking) return []; try { refused = !navigator.getGamepads; return [...(navigator.getGamepads?.() || [])].filter(x => x && x.connected); } catch { refused = true; return []; } } // some host pages forbid it
/** The controller in use. With more than one connected it is the one that had a button pressed last. */
function pad() {
  const L = all(); if (L.length > 1) mine = (L.find(g => g.index !== mine && g.buttons.some(b => b.pressed) && !L.some(o => o.index === mine && o.buttons.some(b => b.pressed))) || { index: mine }).index;
  const g = L.find(g => g.index === mine) || L[0] || null; return g && g.id === crossed ? { id: g.id, mapping: g.mapping, index: g.index, axes: g.axes, vibrationActuator: g.vibrationActuator, buttons: [...g.buttons].map((b, i, B) => i < 4 ? B[i ^ 1] : b) } : g;
}
/** iPhones report a Nintendo style controller by the letters on it instead of by place, so the right button can arrive as the lowest one. */
export const lettered = () => /pro controller|joy-?con|nintendo|switch/i.test(pad()?.id || '');
/** Changes the four round buttons of this controller over, in pairs. */
export function crossOver() { const g = pad(); if (g) crossed = crossed === g.id ? '' : g.id; }
/** True when the page around the game keeps controllers from it. */
export const barred = () => { all(); return refused; };
/** What the browser tells about controllers, in words, so that a problem can be seen instead of guessed. */
export function sees() {
  const L = all(); if (refused) return 'this browser does not let the page use controllers'; if (!L.length) return 'no controller';
  return L.map(g => { const down = [...g.buttons].map((b, i) => b.pressed || b.value > .3 ? i : -1).filter(i => i >= 0); return `${g.id || 'a controller without a name'}, ${g.mapping || 'unknown'} layout, ${g.buttons.length} buttons${down.length ? `, pressed: ${down.join(' ')}` : ''}`; }).join(' + ');
}
/** Menu navigation from the gamepad; call once per frame. */
export function pollMenu() {
  const g = pad(); if (!g) return; const b = g.buttons.map(x => x.pressed || x.value > .5), hit = i => b[i] && !last[i], ay = g.axes[1] || 0, ax = g.axes[0] || 0;
  if (b.some(Boolean) || Math.hypot(ax, ay) > .4) device.kind = 'pad';
  if (catcher) { const i = b.findIndex((x, i) => x && !last[i]); last = b; if (i === 9) { const c = catcher; catcher = null; c.f(null); } else if (catcher.kind === 'pad' && i >= 0 && !(i > 11 && i < 16)) { const c = catcher; catcher = null; c.f(i); } return; }
  if (hit(12)) fire('up'); if (hit(13)) fire('down'); if (hit(14)) fire('left'); if (hit(15)) fire('right'); if (hit(0)) fire('ok'); if (hit(1)) fire('cancel'); if (hit(9)) fire('pause'); if (hit(4)) fire('prev'); if (hit(5)) fire('next');
  const d = Math.abs(ay) > .6 ? (ay > 0 ? 'down' : 'up') : Math.abs(ax) > .6 ? (ax > 0 ? 'right' : 'left') : 0; if (d && d !== axis) fire(d); axis = d; last = b;
}
/** True while a gamepad is being used, so prompts switch over during play too. */
function notePad(g) { if (g.buttons.some(b => b.pressed) || Math.max(Math.hypot(g.axes[0] || 0, g.axes[1] || 0), Math.hypot(g.axes[2] || 0, g.axes[3] || 0)) > .5) device.kind = 'pad'; }
/** What arrives right now, for the check on the controls screen. */
export function arriving() {
  const g = pad();
  return { keys: [...HELD].map(k => k.replace(/^Key|^Digit/, '').replace(/^Arrow(?=.)/, 'Arrow ').replace(/^(Shift|Control|Alt)(Left|Right)$/, '$1')), pad: g && (g.id.replace(/\s*\(.*$/, '').replace(/\s+(Extended )?Gamepad$/, '').trim() || 'Controller'), buttons: g ? g.buttons.map((b, i) => b.pressed || b.value > .3 ? i : -1).filter(i => i >= 0) : [], x: g?.axes[0] || 0, y: g?.axes[1] || 0, rx: g?.axes[2] || 0, ry: g?.axes[3] || 0 };
}
let shoveL = false, resetL = false, fireL = false;
/** One axis of the left stick: a dead zone in the middle, then the chosen response. */
const dz = v => { const a = Math.abs(v), d = tune.dead; return a < d ? 0 : Math.sign(v) * Math.pow(Math.min(1, (a - d) / Math.max(.05, .98 - d)), tune.curve); };
// The right stick does tricks: eight directions are eight grabs, and pushing it while pressing it in gives the last two.
// The straight directions are the four plain grabs (the same bits as the grab keys), the slanted ones are two of them together.
const RIGHT = 1, LEFT = 2, UP = 4, DOWN = 8, rs = { bits: 0, x: 0, y: 0, want: 0, t: 0 };
function rightStick(g) {
  const x = g.axes[2] || 0, y = g.axes[3] || 0, l = Math.hypot(x, y); rs.x = x; rs.y = y;
  if (l < (rs.bits ? .34 : .5)) { rs.bits = rs.want = 0; return 0; }
  const a = Math.round(Math.atan2(-y, x) / (Math.PI / 4)) & 7, press = g.buttons[11]?.pressed; // 0 right, 2 up, 4 left, 6 down
  const bits = press ? (Math.abs(x) > Math.abs(y) ? RIGHT | LEFT : UP | DOWN) : [RIGHT, RIGHT | UP, UP, UP | LEFT, LEFT, LEFT | DOWN, DOWN, DOWN | RIGHT][a], now = performance.now();
  // Passing through a neighbouring direction, or letting the stick spring back, must not change the grab
  if (bits !== rs.want) { rs.want = bits; rs.t = now; } if (!rs.bits || bits === rs.bits || (now - rs.t > 70 && l > .7)) rs.bits = bits; return rs.bits;
}
export function read(I) {
  const k = a => on(...keys[a]); let steer = pair(keys.left, keys.right), pitch = pair(keys.down, keys.up) * 1, nose = 0, grind = 0;
  let jump = k('jump'), boost = k('boost'), drift = k('drift'), grabs = (k('g1') ? 1 : 0) | (k('g2') ? 2 : 0) | (k('g4') ? 4 : 0) | (k('g8') ? 8 : 0), shove = k('shove'), fire = k('fire'), reset = k('reset');
  boost ||= mouse.r; if (mouse.l) grabs |= 1; const t = touch.b; grabs |= (t.grab1 ? 1 : 0) | (t.grab2 ? 2 : 0);
  if (grabs) { nose = grabs & 5 ? 1 : -1; grind = grabs & 1 ? 1 : grabs & 2 ? 2 : grabs & 4 ? 3 : 4; }
  const g = pad();
  if (g) {
    notePad(g); const b = i => g.buttons[i] && (g.buttons[i].pressed || g.buttons[i].value > .3), p = a => b(pads[a]), cross = i => b(i) && !Object.values(pads).includes(i); // the arrow buttons steer too, unless one of them was given something else to do
   
    // A held key beats the stick instead of being added to it: a worn stick that rests off centre would bend or cancel the turn
    steer ||= dz(g.axes[0] || 0) + (cross(15) ? 1 : 0) - (cross(14) ? 1 : 0); pitch ||= (-dz(g.axes[1] || 0) + (cross(12) ? 1 : 0) - (cross(13) ? 1 : 0)) * tune.flip;
    jump ||= p('jump'); boost ||= p('boost'); drift ||= p('drift'); shove ||= p('shove'); fire ||= p('fire'); reset ||= p('reset');
    const r = rightStick(g); if (r && !grabs) { grabs = r; nose = Math.abs(rs.y) > .3 ? (rs.y < 0 ? 1 : -1) : rs.x > 0 ? 1 : -1; grind = Math.abs(rs.x) > Math.abs(rs.y) ? (rs.x < 0 ? 3 : 4) : rs.y < 0 ? 1 : 2; }
  }
  steer += touch.x; pitch += touch.y; jump ||= !!t.jump; fire ||= !!t.fire; shove ||= !!t.shove; boost ||= !!t.boost; drift ||= !!t.drift;
  { const g = pad(), p = a => !!g && (g.buttons[pads[a]]?.pressed || g.buttons[pads[a]]?.value > .3); I.a1 = k('a1') || p('a1') || !!t.fire; I.a2 = k('a2') || p('a2') || !!t.shove; }
  I.steer = clamp(steer, -1, 1); I.pitch = clamp(pitch, -1, 1); I.jump = jump; I.boost = boost; I.drift = drift; I.grabs = grabs; I.nose = nose; I.grind = grind;
  { const g = pad(), p = a => !!g && (g.buttons[pads[a]]?.pressed || g.buttons[pads[a]]?.value > .3); I.powers = (boost ? 1 : 0) | (k('spring') || p('spring') ? 2 : 0) | (k('ball') || p('ball') || t.shove ? 4 : 0) | (k('hook') || p('hook') ? 8 : 0) | (fire || on('Digit4') ? 16 : 0); }
  // Presses stay set until a physics step has seen them: fast screens draw more often than the physics runs
  I.shove ||= shove && !shoveL; shoveL = shove; I.fire ||= fire && !fireL; fireL = fire; I.reset ||= reset && !resetL; resetL = reset;
}
/** Buttons still held when play resumes must not count as fresh presses. */
export const settle = () => { shoveL = resetL = fireL = true; last = pad()?.buttons.map(b => b.pressed || b.value > .5) || []; };
/** Pressing the right stick in looks back, unless it is also being pushed: then it is a grab. */
export const lookBack = main => { if (on(...keys.look)) return true; const g = pad(); if (main && g?.buttons[pads.fire]?.pressed) return true; return !!g?.buttons[pads.look]?.pressed && (pads.look !== 11 || Math.hypot(g.axes[2] || 0, g.axes[3] || 0) < .34); };
export function rumble(strong, weak, ms) { if (!tune.rumble) return; try { pad()?.vibrationActuator?.playEffect?.('dual-rumble', { duration: ms, strongMagnitude: strong * tune.rumble, weakMagnitude: weak * tune.rumble }); } catch { /* optional */ } }
export function setupTouch(el) {
  const stick = el.querySelector('#stick'), knob = stick.firstElementChild;
  const move = e => { const r = stick.getBoundingClientRect(); let x = (e.clientX - r.left - r.width / 2) / 56, y = (e.clientY - r.top - r.height / 2) / 56; const l = Math.hypot(x, y); if (l > 1) { x /= l; y /= l; } knob.style.transform = `translate(${x * 46}px,${y * 46}px)`; touch.x = Math.abs(x) < .2 ? 0 : x; touch.y = Math.abs(y) < .35 ? 0 : -y; };
  stick.addEventListener('pointerdown', e => { stick.setPointerCapture(e.pointerId); move(e); }); stick.addEventListener('pointermove', e => { if (stick.hasPointerCapture(e.pointerId)) move(e); });
  for (const k of ['pointerup', 'pointercancel']) stick.addEventListener(k, () => { touch.x = touch.y = 0; knob.style.transform = ''; });
  el.querySelectorAll('button').forEach(b => { const k = b.dataset.t; b.addEventListener('pointerdown', e => { b.setPointerCapture(e.pointerId); if (k === 'pause') fire('pause'); else touch.b[k] = true; }); for (const u of ['pointerup', 'pointercancel']) b.addEventListener(u, () => { touch.b[k] = false; }); });
}

// ---- Button prompts ----
export const prompts = { pad: 'ps' }; // 'ps' or 'xbox', chosen in Options
const PS = { cross: ['Cross', '#8fbcff', 'M6 6L18 18M18 6L6 18'], circle: ['Circle', '#ff7a7a', 'M12 5a7 7 0 1 0 .01 0Z'], square: ['Square', '#ff9ad6', 'M6 6H18V18H6Z'], triangle: ['Triangle', '#5fe3b8', 'M12 4.5L19 17H5Z'] };
const PADKEY = { ps: ['cross', 'circle', 'square', 'triangle', 'L1', 'R1', 'L2', 'R2', 'Create', 'Options', 'L3', 'R3', 'Up', 'Down', 'Left', 'Right', 'PS'], xbox: ['A', 'B', 'X', 'Y', 'LB', 'RB', 'LT', 'RT', 'View', 'Menu', 'L3', 'R3', 'Up', 'Down', 'Left', 'Right', 'Home'] };
const STICKS = { steer: '#stick', lr: '#lr', ud: '#ud', left: '#left', right: '#right', up: '#up', down: '#down', g1: '#rright', g2: '#rleft', g4: '#rup', g8: '#rdown', grabs: '#r', nose: '#rup', tail: '#rdown', pressin: '#rin', slideL: '#rleft', slideR: '#rright' };
const NAMES = { Space: 'Space', ArrowLeft: '←', ArrowRight: '→', ArrowUp: '↑', ArrowDown: '↓', ShiftLeft: 'Shift', ShiftRight: 'Right Shift', ControlLeft: 'Ctrl', ControlRight: 'Right Ctrl', AltLeft: 'Alt', AltRight: 'Right Alt', CapsLock: 'Caps', Backquote: '`', Minus: '-', Equal: '=', BracketLeft: '[', BracketRight: ']', Backslash: '\\', Semicolon: ';', Quote: "'", Comma: ',', Period: '.', Slash: '/', IntlBackslash: '<', Backspace: 'Backspace' };
let layout = null; try { navigator.keyboard?.getLayoutMap?.().then(m => { layout = m; labels(); }).catch(() => {}); } catch { /* not offered here */ }
/** What is printed on a key. On a Hungarian or German keyboard Z and Y swap places. */
export const keyName = c => NAMES[c] || (/^(Key|Digit)/.test(c) && layout?.get(c)?.toUpperCase()) || c.replace(/^Key|^Digit/, '').replace(/^Numpad/, 'Num ');
export const padName = (i, set = prompts.pad) => PADKEY[set][i] || 'Button ' + (i + 1);
export const keysOf = a => keys[a].filter((c, i, L) => c !== 'KeyY' || i === 0), padOf = a => pads[a];
const KEYS = { wasd: {}, arrows: {} };
function labels() {
  for (const [set, i] of [['wasd', 0], ['arrows', 1]]) { const K = KEYS[set], n = a => { const c = keys[a][i] || keys[a][0]; return c === 'ShiftRight' && keys[a][0] === 'ShiftLeft' ? 'Shift' : keyName(c); }; for (const [a] of ACTIONS) K[a] = n(a); Object.assign(K, { power: K.fire, drop: '4', steer: [K.up, K.left, K.down, K.right].join('|'), lr: K.left + '|' + K.right, ud: K.up + '|' + K.down, grabs: [K.g1, K.g2, K.g4, K.g8].join('|'), nose: K.g1, tail: K.g2, slideL: K.g4, slideR: K.g8, pressin: K.g1 + '|' + K.g2, pause: 'Esc' }); }
}
labels();
const XB = { A: '#6fdc6a', B: '#ff7a6a', X: '#6ab6ff', Y: '#ffd84d' };
const ringed = (label, inner) => `<svg class="ps" viewBox="-3 -3 30 30" role="img" aria-label="${label}"><circle cx="12" cy="12" r="14" fill="#14222b" stroke="#fff" stroke-width="1.6"/>${inner}</svg>`;
/** A stick, pushed the way it should go. `dirs` are the arrows to show. The right one carries an R. */
const stick = (label, x, y, dirs, r = '') => `<svg class="ps stick" viewBox="-7 -7 38 38" role="img" aria-label="${label}"><circle cx="12" cy="12" r="12" fill="#14222b" stroke="${r ? '#ffc21a' : '#7fa3ae'}" stroke-width="1.6"/>${dirs.map(d => `<path d="M12 -5.5L16.500 -.500H7.500Z" fill="${r ? '#ffc21a' : '#ffe14d'}" transform="rotate(${{ up: 0, right: 90, down: 180, left: 270 }[d]} 12 12)"/>`).join('')}<circle cx="${12 + x}" cy="${12 + y}" r="7.400" fill="#eef4f6" stroke="#04222b" stroke-width="1.400"/>${r ? `<text x="${12 + x}" y="${15.6 + y}" text-anchor="middle" font-family="Barlow Semi Condensed,sans-serif" font-weight="700" font-size="10.500" fill="#04222b">${r}</text>` : `<circle cx="${12 + x}" cy="${12 + y}" r="4.400" fill="none" stroke="#9db4bc" stroke-width="1.300"/>`}</svg>`;
const mouseIcon = (label, side) => `<svg class="ps" viewBox="-3 -3 30 30" role="img" aria-label="${label}"><rect x="3" y="-1" width="18" height="26" rx="9" fill="#14222b" stroke="#fff" stroke-width="1.800"/><path d="${side === 'l' ? 'M12 -1A9 9 0 0 0 3 8V11H12Z' : 'M12 -1A9 9 0 0 1 21 8V11H12Z'}" fill="#ffe14d"/><path d="M12 0V11" stroke="#fff" stroke-width="1.500"/></svg>`;
const DRAW = {
  '#left': stick('Left stick to the left', -5, 0, ['left']), '#right': stick('Left stick to the right', 5, 0, ['right']), '#up': stick('Left stick up', 0, -5, ['up']), '#down': stick('Left stick down', 0, 5, ['down']),
  '#lr': stick('Left stick left or right', 0, 0, ['left', 'right']), '#ud': stick('Left stick up or down', 0, 0, ['up', 'down']), '#stick': stick('Left stick', 0, 0, ['up', 'right', 'down', 'left']),
  '#rleft': stick('Right stick to the left', -5, 0, ['left'], 'R'), '#rright': stick('Right stick to the right', 5, 0, ['right'], 'R'), '#rup': stick('Right stick up', 0, -5, ['up'], 'R'), '#rdown': stick('Right stick down', 0, 5, ['down'], 'R'), '#r': stick('Right stick, any direction', 0, 0, ['up', 'right', 'down', 'left'], 'R'), '#rin': stick('Right stick pushed and pressed in', 5, 0, ['right'], 'R3'),
  '#ml': mouseIcon('Left mouse button', 'l'), '#mr': mouseIcon('Right mouse button', 'r'),
};
const cap = k => k.split('|').map(k => DRAW[k] || (PS[k] ? ringed(PS[k][0], `<path d="${PS[k][2]}" fill="none" stroke="${PS[k][1]}" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round"/>`) : XB[k] && k.length === 1 && prompts.now === 'xbox' ? ringed(k, `<text x="12" y="17.500" text-anchor="middle" font-family="Barlow Semi Condensed,sans-serif" font-weight="700" font-size="17" fill="${XB[k]}">${k}</text>`) : /^[LR][1BT23]$/.test(k) && prompts.now !== 'wasd' && prompts.now !== 'arrows' ? `<span class="shl ${/[2T]/.test(k) ? 'trig' : k[1] === '3' ? 'click' : ''}">${k}</span>` : /^(Options|Create|Menu|View|Home|PS)$/.test(k) ? `<span class="shl small">${k}</span>` : `<span class="key">${k.replace(/[&<>]/g, c => `&#${c.charCodeAt(0)};`)}</span>`)).join('');
export const scheme = () => device.kind === 'pad' ? prompts.pad : device.keys;
const PADACT = { power: 'fire', drop: 'fire', pause: 9 };
export const buttons = (name, set = scheme()) => {
  prompts.now = set; if (name === 'ml' || name === 'mr') return cap('#' + name); const K = KEYS[set]; if (K) return cap(K[name] || '');
  return cap(STICKS[name] || PADKEY[set][name === 'pause' ? 9 : pads[PADACT[name] || name]] || '');
};
/** One key or button drawn by its code, for the Options screen. */
export const drawKey = c => { prompts.now = 'wasd'; return cap(keyName(c)); }, drawPad = i => { prompts.now = prompts.pad; return cap(padName(i)); };
/** Turn "Hold {boost} + {g1}" into key caps for whatever the player is holding. */
export const say = (text, set) => text.replace(/\{(\w+)\}/g, (_, k) => k === 'grab' ? buttons('g1', set) : buttons(k, set));

// ---- Mouse: left button grabs, right button boosts ----
const mouse = { l: false, r: false };
export function setupMouse(view) {
  view.addEventListener('contextmenu', e => e.preventDefault());
  view.addEventListener('mousedown', e => { if (e.button === 0) mouse.l = true; if (e.button === 2) mouse.r = true; });
  addEventListener('mouseup', e => { if (e.button === 0) mouse.l = false; if (e.button === 2) mouse.r = false; }); addEventListener('blur', () => { mouse.l = mouse.r = false; });
}
