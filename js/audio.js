// Plays the recorded music and sounds. Music comes in stems (drums, music, lit) that follow the ride; sounds share one file.
import { clamp } from './util.js';
import { AT, SONGS, MARK } from './sounds.js';

const LOOPS = ['glide', 'carve', 'wind', 'grind', 'boost', 'crowd', 'slide'];
const VARIANTS = { pop: 2, crash: 2, rail: 2, cheer: 2, fwork: 2 }; // sounds with more than one take
// Notes these sounds were recorded around, so they can be moved into the key of the song (0 = C). 'major' ones use the song's major side.
const KEYED = { trick: 0, bank: 0, bankbig: 0, lit: 9, go: 9, super: 9, rocket: 9, perfect: 9 }, MAJOR = new Set(['bank', 'bankbig', 'super']);
const DUCK = { boom: .25, lit: .45, crash: .5, mine: .6, super: .7, rocket: .75 }; // the music steps back for the big ones
const semis = n => Math.pow(2, n / 12), near = n => ((n + 6) % 12 + 12) % 12 - 6;

const OLD = { hock: 'throw', eat: 'gulp', whistle: 'throw', gurgle: 'squelch', fartlong: 'fart1', fartbig: 'fart1', wet0: 'fart0', wet1: 'toot', wet2: 'squelch', smack: 'slap', splatwet: 'splat', squelch2: 'squelch', cough: 'toot', slam: 'loo', suck: 'plop', puke: 'squelch', eww: 'low', spill: 'squelch', pop2: 'plop' };
export class Audio {
  constructor(opt) { this.opt = opt; this.ready = false; this.song = 'menu'; this.files = new Map(); this.decoded = new Map(); this.voice = null; this.last = {}; this.linked = 0; }

  /** Must be called from a click or key press the first time. */
  start() {
    if (this.ready) { if (this.ctx.state === 'suspended') this.ctx.resume(); return; }
    const C = window.AudioContext || window.webkitAudioContext; if (!C) return; let x; try { x = this.ctx = new C({ latencyHint: 'interactive' }); } catch { return; } this.ready = true;
    const G = (v, to) => { const g = x.createGain(); g.gain.value = v; if (to) g.connect(to); return g; }, F = (type, f, to) => { const b = x.createBiquadFilter(); b.type = type; b.frequency.value = f; b.connect(to); return b; };
    // A gentle limiter on the way out: only the loudest moments touch it
    this.out = x.createDynamicsCompressor(); this.out.threshold.value = -5; this.out.knee.value = 4; this.out.ratio.value = 12; this.out.attack.value = .003; this.out.release.value = .16; this.out.connect(x.destination);
    this.music = G(this.opt.music * .8, this.out); this.duck = G(1, this.music); this.lp = F('lowpass', 20000, this.duck); this.sfx = G(this.opt.sfx, this.out);
    this.stems = { drums: G(1, this.lp), music: G(1, this.lp), lit: G(0, this.lp) };
    // Tunnel echo for the board and the drums
    const n = x.sampleRate * 1.7 | 0, ir = x.createBuffer(2, n, x.sampleRate); for (let c = 0; c < 2; c++) { const d = ir.getChannelData(c); let p = 0; for (let i = 0; i < n; i++) { const t = i / n; p += ((Math.random() * 2 - 1) - p) * (.65 - .5 * t); d[i] = p * Math.pow(1 - t, 3.2); } }
    this.room = x.createConvolver(); this.room.buffer = ir; this.room.connect(this.out); this.sendS = G(0, this.room); this.sfx.connect(this.sendS); this.sendM = G(0, this.room); this.stems.drums.connect(this.sendM);
    this.init();
  }
  async init() {
    try {
      const b = this.bank = await this.decode('sfx'), d = b.getChannelData(0); let i = 0; while (i < b.sampleRate / 2 && Math.abs(d[i]) < .4) i++; this.shift = i < b.sampleRate / 2 ? i / b.sampleRate - MARK : 0;
      const x = this.ctx; this.loops = {};
      for (const k of LOOPS) { const s = x.createBufferSource(), g = x.createGain(), p = x.createStereoPanner(), f = x.createBiquadFilter(), [at, len] = AT[k]; s.buffer = b; s.loop = true; s.loopStart = at + this.shift; s.loopEnd = s.loopStart + len; f.type = 'lowpass'; f.frequency.value = 20000; g.gain.value = 0; s.connect(f).connect(g).connect(p).connect(this.sfx); s.start(0, s.loopStart + Math.random() * len); this.loops[k] = { s, g, p, f }; }
    } catch (e) { console.warn('Sounds could not be loaded', e); }
    await this.load(this.song); this.sync(); for (const k in SONGS) for (const s of SONGS[k].stems) await this.fetch(`${k}-${s}`).catch(() => {}); // the rest arrives quietly, ready for later
  }
  fetch(name) {
    if (!this.files.has(name)) { const raw = globalThis.POWDERKEG_AUDIO?.[name]; const p = raw ? Promise.resolve(Uint8Array.from(atob(raw), c => c.charCodeAt(0)).buffer) : fetch(`audio/${name}.mp3`).then(r => { if (!r.ok) throw new Error(name + ' ' + r.status); return r.arrayBuffer(); }); p.catch(() => this.files.delete(name)); this.files.set(name, p); }
    return this.files.get(name);
  }
  async decode(name) { return this.ctx.decodeAudioData((await this.fetch(name)).slice(0)); }
  /** Get a song ready to play. Keeps the two most recent ones in memory. */
  load(name) {
    if (!this.decoded.has(name)) { const p = Promise.all(SONGS[name].stems.map(s => this.decode(`${name}-${s}`))).then(b => Object.fromEntries(SONGS[name].stems.map((s, i) => [s, b[i]]))); p.catch(() => this.decoded.delete(name)); this.decoded.set(name, p); }
    else { const p = this.decoded.get(name); this.decoded.delete(name); this.decoded.set(name, p); }
    for (const k of this.decoded.keys()) if (this.decoded.size > 2 && k !== this.voice?.name && k !== name) this.decoded.delete(k);
    return this.decoded.get(name).catch(e => { console.warn('Music could not be loaded', e); return null; });
  }

  volumes() { if (!this.ready) return; const t = this.ctx.currentTime; this.music.gain.setTargetAtTime(this.opt.music * .8, t, .03); this.sfx.gain.setTargetAtTime(this.paused ? 0 : this.opt.sfx, t, .03); }
  /** Change song. drop: seconds until the main part should hit, for the countdown. */
  play(name, drop = null) {
    if (this.song === name && drop === null) return; this.song = name; this.dropAt = drop === null ? null : (this.ready ? this.ctx.currentTime : 0) + drop; this.sync();
  }
  async sync() {
    if (!this.ready) return; const name = this.song, job = this.job = {}, b = await this.load(name); if (!b || this.job !== job) return;
    const x = this.ctx, J = SONGS[name], bar = 240 / J.bpm, now = x.currentTime + .06; let pos = 0;
    if (this.dropAt !== null && this.dropAt !== undefined) pos = J.drop * bar - (this.dropAt - now); else if (this.voice && name !== 'menu') pos = Math.max(0, J.drop - 1) * bar; // crossing into a new zone: one bar of lead-in, then the drop
    pos = (pos % J.len + J.len) % J.len; const old = this.voice, fade = old ? this.dropAt != null ? .35 : 1.5 : .05, g = x.createGain(); g.gain.value = 0; g.gain.setValueAtTime(0, now); g.gain.linearRampToValueAtTime(1, now + fade); this.dropAt = null;
    const v = this.voice = { name, gains: [], src: [] };
    for (const s in b) { const n = x.createBufferSource(), len = s === 'lit' ? J.litLen : J.len; n.buffer = b[s]; n.loop = true; n.loopStart = J.pre; n.loopEnd = J.pre + len; const h = x.createGain(); h.gain.value = 0; h.gain.setValueAtTime(0, now); h.gain.linearRampToValueAtTime(1, now + fade); n.connect(h).connect(this.stems[s]); n.start(now, J.pre + pos % len); v.src.push(n); v.gains.push(h); }
    if (old) for (let i = 0; i < old.src.length; i++) { const h = old.gains[i].gain; h.cancelScheduledValues(now); h.setValueAtTime(h.value, now); h.linearRampToValueAtTime(0, now + fade); old.src[i].stop(now + fade + .05); }
  }
  pause(on) { this.paused = on; if (!this.ready) return; this.sfx.gain.setTargetAtTime(on ? 0 : this.opt.sfx, this.ctx.currentTime, .05); this.hold = on; if (on) this.lp.frequency.setTargetAtTime(420, this.ctx.currentTime, .08); }

  /** Follow the player every frame. */
  ride(S, tunnel, crowd, slide = 0) {
    if (!this.ready) return; const t = this.ctx.currentTime, set = (p, v, k = .06) => p.setTargetAtTime(v, t, k), sp = S ? S.speed : 0, fast = clamp(sp / 48), ground = S && S.mode === 'ground', air = S && S.mode === 'air';
    // Big air: the drums drop out and the music goes under water, then everything slams back on landing. A crash slows the tape.
    const big = air && S.airT > .35 && S.ttl > .22, down = S && S.mode === 'crash';
    set(this.stems.drums.gain, big ? 0 : 1, big ? .1 : .008); set(this.lp.frequency, this.hold ? 420 : down ? 700 : big ? 1100 : 20000, big || down ? .12 : .025); set(this.stems.lit.gain, S && S.od > 0 ? 1 : 0, .15);
    set(this.sendS.gain, tunnel ? .5 : 0, .15); set(this.sendM.gain, tunnel ? .22 : 0, .15); if (this.voice && down !== this.wasDown) { this.wasDown = down; for (const n of this.voice.src) n.playbackRate.setTargetAtTime(down ? .86 : 1, t, down ? .16 : .1); }
    const L = this.loops; if (!L) return; const edge = ground ? clamp((S.carve || 0) * .6 + (S.slide || 0) * .6 + (S.deep || 0) * .2) * clamp(sp / 14) : 0;
    set(L.glide.g.gain, ground ? .1 + .5 * fast : 0, .035); set(L.glide.s.playbackRate, .8 + fast * .5, .15); set(L.glide.f.frequency, 900 + 7000 * fast, .1);
    set(L.carve.g.gain, edge * .62, .03); set(L.carve.s.playbackRate, .86 + fast * .3, .1); set(L.carve.p.pan, S && ground ? clamp((S.lean || 0) * .35, -.4, .4) : 0, .08);
    set(L.wind.g.gain, fast * fast * (air ? 1 : .5), .12); set(L.wind.s.playbackRate, .75 + fast * .6, .2); set(L.grind.g.gain, S && S.mode === 'rail' ? .5 : 0, .012); set(L.grind.s.playbackRate, .88 + fast * .22, .1);
    set(L.crowd.g.gain, crowd * .55, .4); set(L.slide.g.gain, slide * 1.5, .2);
    const boost = !!(S && S.boosting && !down), rocket = S && S.rocket > 0; set(L.boost.g.gain, boost ? rocket ? .95 : .7 : 0, boost ? .07 : .1); if (boost !== this.boosting) { this.boosting = boost; if (!rocket && this.gap('boost', .22)) this.shot(boost ? 'boostOn' : 'boostOff', 1); }
  }
  gap(k, s) { const t = this.ctx.currentTime; if (t - (this.last[k] ?? -9) < s) return false; this.last[k] = t; return true; }
  /** Play one sound. rate moves its pitch, pan its side. */
  shot(k, v = 1, rate = 1, pan = 0, delay = 0) {
    if (!this.bank || !AT[k] || v < .02) return; const x = this.ctx, s = x.createBufferSource(), g = x.createGain(), [at, len] = AT[k], t = x.currentTime + delay; s.buffer = this.bank; s.playbackRate.value = rate; g.gain.value = v; let o = s.connect(g); if (pan) { const p = x.createStereoPanner(); p.pan.value = clamp(pan, -1, 1); o = o.connect(p); } o.connect(this.sfx); s.start(t, at + this.shift, len);
  }
  /** n: for tricks, how many are linked so far. Each one steps up the scale of the song. */
  fx(k, v = 1, pan = 0, n = 0) {
    if (!AT[k] && !AT[k + 0] && OLD[k]) k = OLD[k];
    if (!this.ready || this.ctx.state !== 'running') return; let name = k, rate = 1; const J = SONGS[this.voice?.name || 'menu'], t = this.ctx.currentTime;
    if (k === 'land') { name = 'land' + (v > .95 ? 2 : v > .55 ? 1 : 0); v = clamp(v, .25, 1); } if (k === 'shove' && v < .5) { name = 'swing'; v = 1; } if (k === 'bank' && v > 1.05) name = 'bankbig'; if (k === 'cheer') v = clamp(v * .8, 0, 1);
    if (k === 'strip') { name = 'boostOn'; rate = 1.3; v = .8; }
    if (VARIANTS[k]) name = k + (Math.random() * VARIANTS[k] | 0); if (!this.gap(name, k === 'cheer' ? 1.2 : .035)) return;
    if (k in KEYED) { let step = 0; if (k === 'trick') { const i = Math.min(Math.max(0, n - 1), 9); step = J.scale[i % 5] + 12 * (i / 5 | 0); } const minor = J.scale[1] === 3; rate = semis(near(J.root + (MAJOR.has(k) && minor ? 3 : 0) - KEYED[k]) + step); }
    else if (!['strip', 'move', 'ok', 'back', 'count', 'warn'].includes(k)) rate = 1 + (Math.random() - .5) * .09; if (k === 'pick' && n) rate = 1 + .05 * n;
    if (DUCK[k] && v > .5) { const g = this.duck.gain; g.cancelScheduledValues(t); g.setTargetAtTime(DUCK[k], t, .012); g.setTargetAtTime(1, t + .16, .28); }
    this.shot(name, v, rate, pan);
  }
}
