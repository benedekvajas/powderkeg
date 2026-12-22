// Keyboard, gamepad and touch, all folded into the one input struct the sim reads.
import { clamp } from './util.js';

const HELD = new Set(); const on = (...k) => k.some(x => HELD.has(x));
const touch = { x: 0, y: 0, b: {} };
export const device = { kind: 'keys', keys: 'wasd' };
const menuListeners = []; export const onMenu = f => menuListeners.push(f);
const fire = k => menuListeners.forEach(f => f(k));
const MENU = { ArrowUp: 'up', KeyW: 'up', ArrowDown: 'down', KeyS: 'down', ArrowLeft: 'left', KeyA: 'left', ArrowRight: 'right', KeyD: 'right', Enter: 'ok', Space: 'ok', Escape: 'back', KeyP: 'pause', Backspace: 'back' };

const typing = e => e.target?.tagName === 'INPUT';
addEventListener('keydown', e => {
  if (typing(e)) { if (e.code === 'Enter' || e.code === 'Escape' || e.code === 'ArrowDown') { e.preventDefault(); e.target.blur(); fire('down'); } return; }
  if (e.ctrlKey || e.metaKey || e.altKey) return;
  if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space', 'Enter', 'Backspace', 'Tab'].includes(e.code)) e.preventDefault();
  device.kind = 'keys'; if (/^Arrow/.test(e.code)) device.keys = 'arrows'; else if (/^Key[WASD]$/.test(e.code)) device.keys = 'wasd'; if (!e.repeat || /^(Arrow|Key[WASD]$)/.test(e.code)) if (MENU[e.code]) fire(MENU[e.code]); if (!e.repeat) HELD.delete(e.code); HELD.add(e.code); // pressed again: goes to the end, as the newest
});
addEventListener('keyup', e => HELD.delete(e.code)); addEventListener('blur', () => HELD.clear());

/** -1, 0 or 1. Rolling from A to D holds both for a moment: the newest counts, so there is no gap in the turn. */
function pair(minus, plus) { let r = 0; for (const k of HELD) if (minus.includes(k)) r = -1; else if (plus.includes(k)) r = 1; return r; }

let last = []; let axis = 0;
function pad() { let g = null; try { g = [...(navigator.getGamepads?.() || [])].find(x => x && x.connected); } catch { /* blocked by the host page */ } return g; }
/** Menu navigation from the gamepad; call once per frame. */
export function pollMenu() {
  const g = pad(); if (!g) return; const b = g.buttons.map(x => x.pressed), hit = i => b[i] && !last[i], ay = g.axes[1] || 0, ax = g.axes[0] || 0;
  if (b.some(Boolean) || Math.hypot(ax, ay) > .4) device.kind = 'pad';
  if (hit(12)) fire('up'); if (hit(13)) fire('down'); if (hit(14)) fire('left'); if (hit(15)) fire('right'); if (hit(0)) fire('ok'); if (hit(1)) fire('cancel'); if (hit(9)) fire('pause');
  const d = Math.abs(ay) > .6 ? (ay > 0 ? 'down' : 'up') : Math.abs(ax) > .6 ? (ax > 0 ? 'right' : 'left') : 0; if (d && d !== axis) fire(d); axis = d; last = b;
}
/** True while a gamepad is being used, so prompts switch over during play too. */
function notePad(g) { if (g.buttons.some(b => b.pressed) || Math.hypot(g.axes[0] || 0, g.axes[1] || 0) > .5) device.kind = 'pad'; }
/** What arrives right now, for the check on the controls screen. */
export function arriving() {
  const g = pad();
  return { keys: [...HELD].map(k => k.replace(/^Key|^Digit/, '').replace(/^Arrow(?=.)/, 'Arrow ').replace(/^(Shift|Control|Alt)(Left|Right)$/, '$1')), pad: g && (g.id.replace(/\s*\(.*$/, '').trim() || 'Controller'), buttons: g ? g.buttons.map((b, i) => b.pressed || b.value > .3 ? i : -1).filter(i => i >= 0) : [], x: g?.axes[0] || 0, y: g?.axes[1] || 0 };
}
let shoveL = false, resetL = false, fireL = false;
export function read(I) {
  let steer = pair(['KeyA', 'ArrowLeft'], ['KeyD', 'ArrowRight']), pitch = pair(['KeyS', 'ArrowDown'], ['KeyW', 'ArrowUp']);
  let jump = on('Space'), boost = on('ShiftLeft', 'ShiftRight', 'KeyH', 'KeyB'), grabs = (on('KeyJ', 'KeyZ', 'KeyY') ? 1 : 0) | (on('KeyK', 'KeyX') ? 2 : 0) | (on('KeyL', 'KeyC') ? 4 : 0) | (on('KeyI', 'KeyV') ? 8 : 0), shove = on('KeyF', 'KeyE'), fire = on('KeyG', 'KeyT'), reset = on('KeyR'); // Y sits where Z does on a Hungarian or German keyboard
  boost ||= mouse.r; if (mouse.l) grabs |= 1;
  const g = pad();
  if (g) {
    notePad(g); const dz = v => Math.abs(v) < .16 ? 0 : (v - Math.sign(v) * .16) / .84, b = i => g.buttons[i] && (g.buttons[i].pressed || g.buttons[i].value > .3);
    // A held key beats the stick instead of being added to it: a worn stick that rests off centre would bend or cancel the turn
    steer ||= dz(g.axes[0] || 0) + (b(15) ? 1 : 0) - (b(14) ? 1 : 0); pitch ||= -dz(g.axes[1] || 0) + (b(12) ? 1 : 0) - (b(13) ? 1 : 0);
    jump ||= b(0); boost ||= b(2); shove ||= b(1); fire ||= b(3); reset ||= b(8); grabs |= (b(4) ? 1 : 0) | (b(5) ? 2 : 0) | (b(6) ? 4 : 0) | (b(7) ? 8 : 0);
  }
  const t = touch.b; steer += touch.x; pitch += touch.y; jump ||= !!t.jump; fire ||= !!t.fire; shove ||= !!t.shove; boost ||= !!t.boost; grabs |= (t.grab1 ? 1 : 0) | (t.grab2 ? 2 : 0);
  I.steer = clamp(steer, -1, 1); I.pitch = clamp(pitch, -1, 1); I.jump = jump; I.boost = boost; I.grabs = grabs; 
  // Presses stay set until a physics step has seen them: fast screens draw more often than the physics runs
  I.shove ||= shove && !shoveL; shoveL = shove; I.fire ||= fire && !fireL; fireL = fire; I.reset ||= reset && !resetL; resetL = reset;
}
/** Buttons still held when play resumes must not count as fresh presses. */
export const settle = () => { shoveL = resetL = fireL = true; };
export const lookBack = () => on('KeyQ', 'KeyN') || !!pad()?.buttons[11]?.pressed;
export function rumble(strong, weak, ms) { try { pad()?.vibrationActuator?.playEffect?.('dual-rumble', { duration: ms, strongMagnitude: strong, weakMagnitude: weak }); } catch { /* optional */ } }
export function setupTouch(el) {
  const stick = el.querySelector('#stick'), knob = stick.firstElementChild;
  const move = e => { const r = stick.getBoundingClientRect(); let x = (e.clientX - r.left - r.width / 2) / 56, y = (e.clientY - r.top - r.height / 2) / 56; const l = Math.hypot(x, y); if (l > 1) { x /= l; y /= l; } knob.style.transform = `translate(${x * 46}px,${y * 46}px)`; touch.x = Math.abs(x) < .2 ? 0 : x; touch.y = Math.abs(y) < .35 ? 0 : -y; };
  stick.addEventListener('pointerdown', e => { stick.setPointerCapture(e.pointerId); move(e); }); stick.addEventListener('pointermove', e => { if (stick.hasPointerCapture(e.pointerId)) move(e); });
  for (const k of ['pointerup', 'pointercancel']) stick.addEventListener(k, () => { touch.x = touch.y = 0; knob.style.transform = ''; });
  el.querySelectorAll('button').forEach(b => { const k = b.dataset.t; b.addEventListener('pointerdown', e => { b.setPointerCapture(e.pointerId); if (k === 'pause') fire('pause'); else touch.b[k] = true; }); for (const u of ['pointerup', 'pointercancel']) b.addEventListener(u, () => { touch.b[k] = false; }); });
}

// ---- Button prompts ----
export const prompts = { pad: 'ps' }; // 'ps' or 'xbox', chosen in Settings
const PS = { cross: ['Cross', '#8fbcff', 'M6 6L18 18M18 6L6 18'], circle: ['Circle', '#ff7a7a', 'M12 5a7 7 0 1 0 .01 0Z'], square: ['Square', '#ff9ad6', 'M6 6H18V18H6Z'], triangle: ['Triangle', '#5fe3b8', 'M12 4.5L19 17H5Z'] };
const PAD = {
  ps: { power: 'triangle', jump: 'cross', boost: 'square', shove: 'circle', g1: 'L1', g2: 'R1', g4: 'L2', g8: 'R2', steer: '#stick', lr: '#lr', ud: '#ud', left: '#left', right: '#right', up: '#up', down: '#down', pause: 'Options', reset: 'Create', look: 'R3' },
  xbox: { power: 'Y', jump: 'A', boost: 'X', shove: 'B', g1: 'LB', g2: 'RB', g4: 'LT', g8: 'RT', steer: '#stick', lr: '#lr', ud: '#ud', left: '#left', right: '#right', up: '#up', down: '#down', pause: 'Menu', reset: 'View', look: 'R3' },
};
const KEYS = {
  wasd: { power: 'G', jump: 'Space', boost: 'Shift', shove: 'F', g1: 'J', g2: 'K', g4: 'L', g8: 'I', steer: 'W A S D', lr: 'A D', ud: 'W S', left: 'A', right: 'D', up: 'W', down: 'S', pause: 'Esc', reset: 'R', look: 'Q' },
  arrows: { power: 'G', jump: 'Space', boost: 'Shift', shove: 'F', g1: 'Z', g2: 'X', g4: 'C', g8: 'V', steer: '← → ↑ ↓', lr: '← →', ud: '↑ ↓', left: '←', right: '→', up: '↑', down: '↓', pause: 'Esc', reset: 'R', look: 'Q' },
};
const XB = { A: '#6fdc6a', B: '#ff7a6a', X: '#6ab6ff', Y: '#ffd84d' };
const ringed = (label, inner) => `<svg class="ps" viewBox="-3 -3 30 30" role="img" aria-label="${label}"><circle cx="12" cy="12" r="14" fill="#14222b" stroke="#fff" stroke-width="1.6"/>${inner}</svg>`;
/** The stick, pushed the way it should go. `dirs` are the arrows to show. */
const stick = (label, x, y, dirs) => `<svg class="ps stick" viewBox="-7 -7 38 38" role="img" aria-label="${label}"><circle cx="12" cy="12" r="12" fill="#14222b" stroke="#7fa3ae" stroke-width="1.6"/>${dirs.map(d => `<path d="M12 -5.5L16.500 -.500H7.500Z" fill="#ffe14d" transform="rotate(${{ up: 0, right: 90, down: 180, left: 270 }[d]} 12 12)"/>`).join('')}<circle cx="${12 + x}" cy="${12 + y}" r="7.400" fill="#eef4f6" stroke="#04222b" stroke-width="1.400"/><circle cx="${12 + x}" cy="${12 + y}" r="4.400" fill="none" stroke="#9db4bc" stroke-width="1.300"/></svg>`;
const mouseIcon = (label, side) => `<svg class="ps" viewBox="-3 -3 30 30" role="img" aria-label="${label}"><rect x="3" y="-1" width="18" height="26" rx="9" fill="#14222b" stroke="#fff" stroke-width="1.800"/><path d="${side === 'l' ? 'M12 -1A9 9 0 0 0 3 8V11H12Z' : 'M12 -1A9 9 0 0 1 21 8V11H12Z'}" fill="#ffe14d"/><path d="M12 0V11" stroke="#fff" stroke-width="1.500"/></svg>`;
const DRAW = {
  '#left': stick('Left stick to the left', -5, 0, ['left']), '#right': stick('Left stick to the right', 5, 0, ['right']), '#up': stick('Left stick up', 0, -5, ['up']), '#down': stick('Left stick down', 0, 5, ['down']),
  '#lr': stick('Left stick left or right', 0, 0, ['left', 'right']), '#ud': stick('Left stick up or down', 0, 0, ['up', 'down']), '#stick': stick('Left stick', 0, 0, ['up', 'right', 'down', 'left']),
  '#ml': mouseIcon('Left mouse button', 'l'), '#mr': mouseIcon('Right mouse button', 'r'),
};
const cap = k => k.split(' ').map(k => DRAW[k] || (PS[k] ? ringed(PS[k][0], `<path d="${PS[k][2]}" fill="none" stroke="${PS[k][1]}" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round"/>`) : XB[k] && k.length === 1 && prompts.now === 'xbox' ? ringed(k, `<text x="12" y="17.500" text-anchor="middle" font-family="Barlow Semi Condensed,sans-serif" font-weight="700" font-size="17" fill="${XB[k]}">${k}</text>`) : /^[LR][1BT23]$/.test(k) ? `<span class="shl ${/[2T]/.test(k) ? 'trig' : k[1] === '3' ? 'click' : ''}">${k}</span>` : /^(Options|Create|Menu|View)$/.test(k) ? `<span class="shl small">${k}</span>` : `<span class="key">${k}</span>`)).join('');
export const scheme = () => device.kind === 'pad' ? prompts.pad : device.keys;
export const buttons = (name, set = scheme()) => { prompts.now = set; return cap(name === 'ml' || name === 'mr' ? '#' + name : (PAD[set] || KEYS[set])[name]); };
/** Turn "Hold {boost} + {g1}" into key caps for whatever the player is holding. */
export const say = (text, set) => text.replace(/\{(\w+)\}/g, (_, k) => k === 'grab' ? buttons('g1', set) : buttons(k, set));

// ---- Mouse: left button grabs, right button boosts ----
const mouse = { l: false, r: false };
export function setupMouse(view) {
  view.addEventListener('contextmenu', e => e.preventDefault());
  view.addEventListener('mousedown', e => { if (e.button === 0) mouse.l = true; if (e.button === 2) mouse.r = true; });
  addEventListener('mouseup', e => { if (e.button === 0) mouse.l = false; if (e.button === 2) mouse.r = false; }); addEventListener('blur', () => { mouse.l = mouse.r = false; });
}
