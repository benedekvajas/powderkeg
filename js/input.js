// Keyboard, gamepad and touch, all folded into the one input struct the sim reads.
import { clamp } from './util.js';

const HELD = new Set(); const on = (...k) => k.some(x => HELD.has(x));
const touch = { x: 0, y: 0, b: {} };
export const device = { kind: 'keys', keys: 'wasd' };
const menuListeners = []; export const onMenu = f => menuListeners.push(f);
const fire = k => menuListeners.forEach(f => f(k));
const MENU = { ArrowUp: 'up', KeyW: 'up', ArrowDown: 'down', KeyS: 'down', ArrowLeft: 'left', KeyA: 'left', ArrowRight: 'right', KeyD: 'right', Enter: 'ok', Space: 'ok', Escape: 'back', KeyP: 'pause', Backspace: 'back' };

const typing = e => e.target?.tagName === 'INPUT';
/** Which key it was. Some remapping tools and remote desktops leave the physical code empty, so fall back to the letter. */
const codeOf = e => e.code && e.code !== 'Unidentified' ? e.code : /^[a-z]$/i.test(e.key || '') ? 'Key' + e.key.toUpperCase() : e.key === ' ' ? 'Space' : e.key === 'Shift' ? 'ShiftLeft' : e.key || '';
const letGo = () => HELD.clear();
let keyT = 0; // when a key was last pressed: whatever was used last, keys or controller, is in charge
addEventListener('keydown', e => {
  const c = codeOf(e);
  if (typing(e)) { if (c === 'Enter' || c === 'Escape' || c === 'ArrowDown') { e.preventDefault(); e.target.blur(); fire('down'); } return; }
  if (e.ctrlKey || e.metaKey || e.altKey) return;
  const dir = /^(Arrow|Key[WASD]$)/.test(c);
  if (dir || ['Space', 'Enter', 'Backspace', 'Tab'].includes(c)) e.preventDefault();
  if (!e.repeat) { keyT = performance.now(); HELD.delete(c); } // pressed again: goes to the end, as the newest
  if (!e.shiftKey) { HELD.delete('ShiftLeft'); HELD.delete('ShiftRight'); } // Windows forgets to report one Shift when both were down
  device.kind = 'keys'; if (/^Arrow/.test(c)) device.keys = 'arrows'; else if (dir) device.keys = 'wasd'; HELD.add(c); if (!e.repeat || dir) if (MENU[c]) fire(MENU[c]);
}, true);
addEventListener('keyup', e => { HELD.delete(codeOf(e)); if (!e.shiftKey) { HELD.delete('ShiftLeft'); HELD.delete('ShiftRight'); } }, true);
addEventListener('blur', letGo); addEventListener('pagehide', letGo); document.addEventListener('visibilitychange', () => { if (document.hidden) letGo(); });
/** -1, 0 or 1. With both directions down the newest wins, so a key that got stuck can't cancel the other one. */
function pair(minus, plus) { let r = 0; for (const k of HELD) if (minus.includes(k)) r = -1; else if (plus.includes(k)) r = 1; return r; }

// ---- Controllers ----
// Virtual controllers and bridges can report a stick or a direction button as held for ever. Such a direction counts
// only once it has been seen at rest, and a controller counts only while it was used more recently than the keys.
const PADS = new Map(); let active = -1;
const val = v => Number.isFinite(v) ? v : 0, down = b => !!b && (b.pressed || b.value > .3), isDir = i => i > 11 && i < 16;
function scan() {
  let all = []; try { all = [...(navigator.getGamepads?.() || [])].filter(x => x && x.connected); } catch { /* blocked by the host page */ }
  const now = performance.now(); let newest = null, cur = null;
  for (const g of all) {
    let m = PADS.get(g.index); if (!m || m.id !== g.id) PADS.set(g.index, m = { id: g.id, at: [val(g.axes[0]), val(g.axes[1])], live: [false, false], held: [], free: [], t: -1 });
    for (let i = 0; i < 2; i++) { const v = val(g.axes[i]); if (Math.abs(v) < .5) m.live[i] = true; if (Math.abs(v - m.at[i]) > .2) { m.at[i] = v; if (m.live[i]) m.t = now; } }
    g.buttons.forEach((b, i) => { const p = down(b); if (!p) m.free[i] = true; if (p && !m.held[i] && (m.free[i] || !isDir(i))) m.t = now; m.held[i] = p; });
    m.g = g; if (g.index === active) cur = m; if (!newest || m.t > newest.t) newest = m;
  }
  // A real controller and its virtual copy both report the same press: stay with one until it has gone quiet
  if (newest && newest !== cur && (!cur || now - cur.t > 600)) { cur = newest; active = cur.g.index; last = [...cur.held]; if (newest.t === now) last = []; axis = 0; }
  if (!all.length) { active = -1; return null; } if (cur.t > keyT) device.kind = 'pad'; return cur;
}
const using = () => { const m = scan(); return m && m.t > keyT ? m : null; };
const press = (m, i) => !!m.held[i] && (!isDir(i) || !!m.free[i]);
const lever = (m, i) => m.live[i] ? val(m.g.axes[i]) : 0;
let last = [], axis = 0;
/** Menu navigation from the gamepad; call once per frame. */
export function pollMenu() {
  const m = using(); if (!m) return; const b = m.held.map((_, i) => press(m, i)), hit = i => b[i] && !last[i], ax = lever(m, 0), ay = lever(m, 1);
  if (hit(12)) fire('up'); if (hit(13)) fire('down'); if (hit(14)) fire('left'); if (hit(15)) fire('right'); if (hit(0)) fire('ok'); if (hit(1)) fire('cancel'); if (hit(9)) fire('pause');
  const d = Math.abs(ay) > .6 ? (ay > 0 ? 'down' : 'up') : Math.abs(ax) > .6 ? (ax > 0 ? 'right' : 'left') : 0; if (d && d !== axis) fire(d); axis = d; last = b;
}
/** What arrives right now, for the check on the controls screen. */
export function arriving() {
  const m = scan(), name = m && (m.id.replace(/\s*\(.*$/, '').trim() || 'Controller'), stuck = m && (!m.live[0] || !m.live[1] || [12, 13, 14, 15].some(i => m.held[i] && !m.free[i]));
  return { keys: [...HELD].map(k => k.replace(/^Key|^Digit|^Arrow(?=.)/, x => x === 'Arrow' ? 'Arrow ' : '').replace(/^(Shift|Control|Alt)(Left|Right)$/, '$1')), pad: name, stuck, buttons: m ? m.held.map((p, i) => p && press(m, i) ? i : -1).filter(i => i >= 0) : [], x: m ? lever(m, 0) : 0, y: m ? lever(m, 1) : 0 };
}
let shoveL = false, resetL = false, fireL = false;
export function read(I) {
  const kx = pair(['KeyA', 'ArrowLeft'], ['KeyD', 'ArrowRight']), ky = pair(['KeyS', 'ArrowDown'], ['KeyW', 'ArrowUp']); let steer = kx, pitch = ky;
  let jump = on('Space'), boost = on('ShiftLeft', 'ShiftRight', 'KeyH', 'KeyB'), grabs = (on('KeyJ', 'KeyZ', 'KeyY') ? 1 : 0) | (on('KeyK', 'KeyX') ? 2 : 0) | (on('KeyL', 'KeyC') ? 4 : 0) | (on('KeyI', 'KeyV') ? 8 : 0), shove = on('KeyF', 'KeyE'), fire = on('KeyG', 'KeyT'), reset = on('KeyR'); // Y sits where Z does on a Hungarian or German keyboard
  boost ||= mouse.r; if (mouse.l) grabs |= 1;
  const m = using();
  if (m) {
    const dz = v => Math.abs(v) < .16 ? 0 : (v - Math.sign(v) * .16) / .84, b = i => press(m, i);
    if (!kx && !ky) { steer = dz(lever(m, 0)) + b(15) - b(14); pitch = -dz(lever(m, 1)) + b(12) - b(13); } // never added to the keys: opposite directions would cancel out
    jump ||= b(0); boost ||= b(2); shove ||= b(1); fire ||= b(3); reset ||= b(8); grabs |= (b(4) ? 1 : 0) | (b(5) ? 2 : 0) | (b(6) ? 4 : 0) | (b(7) ? 8 : 0);
  }
  const t = touch.b; if (touch.x || touch.y) { steer = touch.x; pitch = touch.y; } jump ||= !!t.jump; fire ||= !!t.fire; shove ||= !!t.shove; boost ||= !!t.boost; grabs |= (t.grab1 ? 1 : 0) | (t.grab2 ? 2 : 0);
  I.steer = clamp(steer, -1, 1); I.pitch = clamp(pitch, -1, 1); I.jump = jump; I.boost = boost; I.grabs = grabs;
  // Presses stay set until a physics step has seen them: fast screens draw more often than the physics runs
  I.shove ||= shove && !shoveL; shoveL = shove; I.fire ||= fire && !fireL; fireL = fire; I.reset ||= reset && !resetL; resetL = reset;
}
/** Buttons still held when play resumes must not count as fresh presses. */
export const settle = () => { shoveL = resetL = fireL = true; };
export const lookBack = () => on('KeyQ', 'KeyN') || !!using()?.held[11];
export function rumble(strong, weak, ms) { try { using()?.g.vibrationActuator?.playEffect?.('dual-rumble', { duration: ms, strongMagnitude: strong, weakMagnitude: weak }); } catch { /* optional */ } }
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
