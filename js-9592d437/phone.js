// The game on a phone: a controller in the hands, the same screens as on a big display.
// The page is laid out at least TALL points high, which leaves room for everything, and is then shrunk to the real screen as one piece.
// Style rules that ask for the size of the window get the size of that page instead.
const root = document.documentElement;
/** W, H: the page in its own points. k: how much smaller it is on the glass. */
export const phone = { on: false, ios: false, app: false, W: innerWidth, H: innerHeight, k: 1, turned: true };
const TALL = 540, LEAST = .58, MOST = .64; // points high; never smaller than this however low the browser window is, and no bigger on a big phone: it shows more, not larger letters

/** A phone is a small screen that is touched. Tablets and laptops keep the normal page. */
const isPhone = () => window.__phone ?? (matchMedia('(pointer: coarse)').matches && Math.min(screen.width, screen.height) <= 500);
const NEED = { 'max-width': (v, w) => w <= v, 'min-width': (v, w) => w >= v, 'max-height': (v, w, h) => h <= v, 'min-height': (v, w, h) => h >= v };
/** A style sheet for a window of w by h points. */
export const fitted = (css, w, h) => css.replace(/\((max|min)-(width|height):\s*([\d.]+)px\)/g, (_, m, d, v) => NEED[`${m}-${d}`](+v, Math.max(w, 1170), h) ? '(min-width: 1px)' : '(max-width: 1px)').replace(/(-?[\d.]+)vw\b/g, (_, n) => `${+(n * w / 100).toFixed(2)}px`).replace(/(-?[\d.]+)vh\b/g, (_, n) => `${+(n * h / 100).toFixed(2)}px`);

phone.on = isPhone();
const sheets = [], probe = document.createElement('div');
function insets() { if (window.__insets) return window.__insets; const s = getComputedStyle(probe); return ['Top', 'Right', 'Bottom', 'Left'].map(k => parseFloat(s['padding' + k]) || 0); }
/** Lays the page out again after the phone was turned or the browser changed its bars. */
export function layout() {
  if (!phone.on) { phone.W = innerWidth; phone.H = innerHeight; return; }
  phone.turned = innerWidth >= innerHeight; const w = Math.max(innerWidth, innerHeight), h = Math.min(innerWidth, innerHeight), k = phone.k = Math.min(MOST, Math.max(LEAST, h / TALL)), W = phone.W = Math.round(w / k), H = phone.H = Math.round(h / k);
  Object.assign(document.body.style, { position: 'fixed', left: 0, top: 0, width: W + 'px', height: H + 'px', transformOrigin: '0 0', transform: `scale(${k})` });
  insets().forEach((v, i) => root.style.setProperty(['--st', '--sr', '--sb', '--sl'][i], Math.round(v / k) + 'px')); for (const s of sheets) { const t = fitted(s.css, W, H); if (t !== s.now) s.el.textContent = s.now = t; }
}
/** True while Safari's bars take away part of the screen. */
const bars = () => phone.safari && phone.turned && Math.min(screen.width, screen.height) - innerHeight > 24;
/** What a phone draws differently: more points for its fine screen, less that costs memory. */
export const SMALL = { light: {}, low: { px: 1.5, min: .55 }, high: { px: 2, shadow: 2048, groove: 1024, min: .5, particles: 2200 }, ultra: { px: 2.5, shadow: 2048, msaa: 4, view: 1400, min: .5, particles: 4000 } };
/** Where to begin on a phone that has not shown yet what it can do. perf() in main.js goes on from there. */
export const guess = gpu => /Apple/i.test(gpu) ? Math.min(screen.width, screen.height) >= 390 ? 'high' : 'low' : /Adreno.{0,8}[78]\d\d|Mali-G7[1-9]\d|Immortalis|Xclipse/i.test(gpu) ? 'high' : 'low';
export async function start() {
  if (!phone.on) return; phone.ios = /iPhone|iPod/.test(navigator.userAgent); phone.app = matchMedia('(display-mode: standalone), (display-mode: fullscreen)').matches || navigator.standalone === true;
  phone.safari = phone.ios && !phone.app && window.top === window; if (phone.safari) { root.classList.add('roomy'); const tall = document.createElement('div'); tall.style.height = '250vh'; root.append(tall); } // Safari takes its bars away while a page is scrolled, so there is something to scroll behind the game
  root.classList.add('phone'); probe.style.cssText = 'position:fixed;visibility:hidden;pointer-events:none;padding:env(safe-area-inset-top) env(safe-area-inset-right) env(safe-area-inset-bottom) env(safe-area-inset-left)'; root.append(probe);
  for (const el of document.querySelectorAll('link[rel=stylesheet], style')) {
    if (el.href && new URL(el.href).origin !== location.origin) continue; let css = el.textContent;
    if (el.href) try { const r = await fetch(el.href); css = r.ok ? await r.text() : ''; } catch { continue; }
    if (!css) continue; const s = document.createElement('style'); el.after(s); sheets.push({ css, el: s, now: '' }); el.disabled = true; if (!el.href) el.media = 'not all';
  }
  if (navigator.audioSession) try { navigator.audioSession.type = 'playback'; } catch { /* the silent switch then mutes the game */ }
  document.addEventListener('visibilitychange', () => { if (!document.hidden) stayAwake(true); }); layout();
}
/** The screen must not go dark while only a controller is touched. */
let lock = null; export async function stayAwake(on) { try { if (on && !lock) { lock = await navigator.wakeLock?.request('screen') || null; lock?.addEventListener('release', () => { lock = null; }); } else if (!on && lock) { const l = lock; lock = null; await l.release(); } } catch { lock = null; } }

// ---- before the first ride: the sound, the controller, and the four buttons on its shoulders ----
const SHOULDERS = [[4, 'L1', 'a1', 14], [5, 'R1', 'a2', 15], [7, 'R2', 'boost', 1], [6, 'L2', null, null]]; // button, name, what it does here, and which button can stand in for it
const HELP = ['Nothing? Connect it in the Bluetooth settings of the phone.', `Nothing? <br>1. It must be connected in the Bluetooth settings, in its iPhone mode. <b>GameSir G8+:</b> switch it off, hold Logo and B until the light is blue, forget the old entry on the phone and pair it again. No blue light: Logo and Y, red.<br>2. AssistiveTouch must be off: Settings, Accessibility, Touch.`];
/** Stays until the phone and the controller are ready. In: the input module, C: the save, g: the game. */
export class Ready {
  constructor(g, In, C) {
    this.g = g; this.In = In; this.C = C; this.seen = new Set(); this.first = true; this.up = false; this.asked = false; this.touched = false; this.taps = 0; this.had = this.known = false; this.gone = 0;
    const d = this.el = document.createElement('div'); d.id = 'ready'; d.hidden = true; this.box = document.createElement('div'); d.append(this.box); document.body.append(d); d.addEventListener('click', e => { const b = e.target.closest('button'); if (b) this.press(b.dataset.r); if (!phone.app && document.fullscreenEnabled && !document.fullscreenElement) root.requestFullscreen({ navigationUI: 'hide' }).then(() => screen.orientation?.lock?.('landscape')).catch(() => {}); });
    // In a Home Screen app the tap lands on a text field that opens no keyboard: that holds the page in focus, and iPhones pass a controller only to the page in focus
    if (phone.ios && phone.app) { const f = this.field = document.createElement('input'); f.id = 'hold'; f.inputMode = 'none'; f.autocomplete = 'off'; f.setAttribute('aria-label', 'Tap once to use the controller'); f.addEventListener('pointerdown', () => f.blur()); f.addEventListener('input', () => { f.value = ''; }); d.prepend(f); }
    const t = document.createElement('div'); t.id = 'turn'; t.innerHTML = '<div><b>Turn your phone sideways</b><p>If the picture stays upright, switch off the rotation lock.</p></div>'; root.append(t);
    for (const e of ['pointerup', 'touchend', 'click']) addEventListener(e, () => { this.touched = true; if (e === 'click') this.taps++; g.audio.start(); }, { capture: true, passive: true }); document.addEventListener('visibilitychange', () => { if (document.hidden) this.touched = false; }); for (const e of ['orientationchange', 'resize']) addEventListener(e, () => { for (const ms of [60, 400, 1000]) setTimeout(() => g.resize(), ms); }); this.open();
  }
  get sound() { return this.g.audio.ctx?.state === 'running'; }
  open() { if (!this.first) this.touched = false; this.up = true; this.el.hidden = false; this.key = ''; this.t = this.wait = 0; }
  close() { this.up = false; this.first = false; this.el.hidden = true; this.C.save.opt.padok = this.dark.length ? 0 : 1; this.C.store(); this.In.settle(); this.g.ui.wake(); stayAwake(true); }
  /** The shoulder buttons that have not been heard yet. After they all worked once, they are not asked for again. */
  get dark() { return this.C.save.opt.padok ? [] : SHOULDERS.filter(([i]) => !this.seen.has(i)); }
  /** Every frame. True while this is what the player should look at. */
  tick(dt) {
    const g = this.g, a = this.In.arriving(), down = i => a.buttons.includes(i), was = a.pad && !this.had ? a.buttons : this.was || [], hit = i => down(i) && !was.includes(i); for (const i of a.buttons) this.seen.add(i); // the press that wakes the controller only wakes it
    this.gone = a.pad ? 0 : this.gone + dt; this.wait = a.pad || !this.touched ? 0 : (this.wait || 0) + dt; const stuck = phone.app && phone.ios && this.wait > 7, wide = !bars(); if (a.pad) { this.had = this.known = true; } else this.had = false;
    if (!phone.turned && g.state === 'play' && !g.paused && !g.finished) g.pause(true);
    if (!this.up) { // riding needs a controller, and in the menus it is missed once it was there: iPhones drop it after typing
      if (a.pad || (g.state !== 'play' && !(this.known && this.gone > 1 && document.activeElement?.tagName !== 'INPUT'))) { this.was = a.buttons; return false; } if (g.state === 'play' && !g.paused && !g.finished) g.pause(true); this.open();
    }
    const place = !!a.pad && !this.placed && this.In.lettered(); // which of the four round buttons is the lowest?
    if (place && (hit(0) || hit(1))) { if (hit(1)) this.In.crossOver(); this.placed = true; this.was = [0, 1]; this.key = ''; return true; }
    const ok = !place && hit(0), back = !place && hit(1); this.was = a.buttons; const dark = this.dark;
    if (this.asked) { if (ok) this.press('swap'); else if (back) this.press('again'); if (!dark.length) this.asked = false; }
    else if (a.pad && ok) this.press('on'); else if (a.pad && (this.sound || !this.first) && !dark.length && !place && wide) { if ((this.t += dt) > .8) this.close(); } else this.t = 0;
    const key = [this.sound, this.touched, a.pad, place, dark.length, this.asked, this.first, stuck, wide].join('|'); if (this.up && key !== this.key) { this.key = key; this.draw(a.pad, dark, place, stuck, wide); this.fit(); }
    const s = this.up && this.el.querySelector('.sees'), t = s && this.report; if (s && s.textContent !== t) s.textContent = t; return true;
  }
  /** Low browser windows: everything a little smaller instead of cut off. */
  fit() { const s = this.el.querySelector('section'), c = getComputedStyle(this.el), room = this.el.clientHeight - parseFloat(c.paddingTop) - parseFloat(c.paddingBottom), h = s.offsetHeight + 24; s.style.zoom = h > room ? Math.max(.6, room / h) : 1; }
  /** One line for a screenshot: what this phone tells the game. */
  get report() { const v = navigator.userAgent.match(/Version\/([\d.]+)/)?.[1]; return `What the game sees: ${this.In.sees()}. ${phone.app ? 'Home Screen app' : v && phone.ios ? 'Safari ' + v : 'Browser'}, ${this.taps || 'no'} tap${this.taps === 1 ? '' : 's'}, page ${document.hasFocus() ? 'in focus' : 'not in focus'}, ${innerWidth} x ${innerHeight}.`; }
  draw(pad, dark, place, stuck, wide) {
    const li = (ok, h, p) => `<li class="${ok ? 'ok' : ''}"><i></i><div><b>${h}</b><p>${p}</p></div></li>`, lamps = SHOULDERS.map(([i, n]) => `<em class="${this.seen.has(i) ? 'on' : ''}">${n}</em>`).join(''), miss = dark.filter(x => x[2]);
    if (this.asked && pad && miss.length) { this.box.innerHTML = `<section><h2>Not heard yet: ${miss.map(x => x[1]).join(', ')}</h2><p class="lamps">${lamps}</p><p>Press ${miss.length > 1 ? 'them' : 'it'} now. If ${miss.length > 1 ? 'they stay' : 'it stays'} dark, this phone does not pass ${miss.length > 1 ? 'them' : 'it'} on to games. Then other buttons can do the work: ${miss.map(([, n, , to]) => `${to > 11 ? `the ${this.In.padName(to).toLowerCase()} arrow button` : this.In.padName(to)} instead of ${n}`).join(', ')}.</p><div class="row"><button class="btn go" data-r="swap">${this.In.say('{jump}')} Use those</button><button class="btn" data-r="again">${this.In.say('{shove}')} Try the buttons again</button><button class="btn" data-r="keep">Leave it as it is</button></div></section>`; return; }
    this.box.innerHTML = `<section><h2>${this.first ? 'Get ready' : 'Where is the controller?'}</h2><ul>${this.first || !this.touched && !pad ? li(this.sound && (this.touched || !!pad), 'Tap the screen once', this.sound && (this.touched || pad) ? 'Done' : phone.ios ? 'It turns the sound on, and an iPhone passes on the controller only after a tap.' : 'It turns the sound on.') : ''}${li(!!pad && !place, pad ? 'Controller' : this.In.barred() ? 'Controllers are blocked here' : stuck ? 'No controller in the Home Screen app' : 'Then press any button on the controller', pad ? place ? `${esc(pad)}. Now press the lowest of the four round buttons.` : `${esc(pad)}. ${this.In.say('{jump}')} is the lowest of the four round buttons.` : this.In.barred() ? 'This phone gives no controller to a page that sits inside another site or app. Open the website version of the game directly in Safari.' : stuck ? `Your iPhone may keep it from apps on the Home Screen. In Safari the game gets it: <b>${esc(location.host + location.pathname)}</b><br>For an icon that opens Safari: Share, Add to Home Screen, and switch off Open as Web App.` : HELP[+phone.ios])}${phone.safari && this.g.net.direct && (pad || !wide) ? li(wide, 'Full screen', wide ? 'On' : 'Swipe up on the screen once. Or tap the sign left of the address and choose Hide Toolbar.') : ''}${this.C.save.opt.padok || !pad || place ? '' : li(!dark.length, 'Shoulder buttons', `Press each one: <span class="lamps">${lamps}</span>`)}</ul><div class="row">${place ? '' : pad ? `<button class="btn go" data-r="on">${this.In.say('{jump}')} Go on</button>` : `${stuck ? '<button class="btn go" data-r="safari">Open in Safari</button>' : ''}<button class="btn" data-r="look">Only look around</button>`}</div><p class="sees"></p></section>`;
  }
  press(r) {
    if (r === 'again') { this.asked = false; this.key = ''; } if (r === 'on') { if (this.dark.some(x => x[2])) { this.asked = true; this.key = ''; } else this.close(); } if (r === 'keep') { this.close(); this.C.save.opt.padok = 1; this.C.store(); }
    if (r === 'safari') location.href = 'x-safari-' + location.href.split('#')[0];
    if (r === 'look') { this.up = this.first = this.known = false; this.el.hidden = true; if (this.g.state === 'play') this.g.ui.toMain(); }
    if (r === 'swap') { for (const [, , act, to] of this.dark) if (act) this.In.bindPad(this.C.save.opt, act, to); if (this.C.save.opt.pads?.shove === 7) this.In.bindPad(this.C.save.opt, 'shove', 13); this.close(); this.C.save.opt.padok = 1; this.C.store(); }
  }
}
const esc = t => t.replace(/[&<>"]/g, c => `&#${c.charCodeAt(0)};`);
