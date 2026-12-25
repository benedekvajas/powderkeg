// Game loop, camera, events and rendering.
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import * as M from './mountain.js';
import * as C from './career.js';
import { RiderSim, SUPERS, interact, newInput } from './sim.js';
import { Bot } from './ai.js';
import { Environment } from './env.js';
import { Scenery, makeMaterials, uniforms, gate, CHUNK } from './scenery.js';
import { city, loadCity, touch } from './city.js';
import { ball, solids } from './solid.js';
import { power } from './cityView.js';
import { RiderModel } from './riderModel.js';
import { Grooves } from './grooves.js';
import { Powers, POWERS, RIVAL } from './powers.js';
import { PowerView } from './powerView.js';
import { Arsenal, ARMS, COST } from './arsenal.js';
import { makeMode, ended, packInput, unpackInput } from './modes.js';
import { ModeView } from './modeView.js';
import { Items, itemOf } from './items.js';
import { ItemView } from './itemView.js';
import { BrownView } from './brownView.js';
import { trackOf, itemRace } from './tracks.js';
import { BrownRun, EVEN } from './brownGame.js';
import { KIT } from './brown.js';
import { courseOf } from './courses.js';
import { ART } from './trackArt.js';
import { FX, Avalanche, FinalShader } from './fx.js';
import { Audio } from './audio.js';
import { Rivals, TRAITS } from './rivals.js';
import { Run, boss } from './run.js';
import { UI } from './ui.js';
import { Net } from './net.js';
import * as In from './input.js';
import * as Phone from './phone.js';
import { clamp, damp, lerp, rng, smooth, wrapPi, fmtTime, fmtNum } from './util.js';

const $ = s => document.querySelector(s), STEP = 1 / 120;
const QUALITY = {
  light: { px: .75, shadow: 0, ext: 38, view: 430, msaa: 0, particles: 420, flakes: 220, detail: .3, bloom: 0, direct: true, lite: true, min: .4 },
  low: { px: 1, groove: 1024, shadow: 1024, ext: 38, view: 620, msaa: 0, particles: 1200, flakes: 700, detail: .6, bloom: 0, min: .5 },
  high: { px: 1.5, groove: 2048, shadow: 2048, ext: 58, view: 1000, msaa: 4, particles: 3000, flakes: 2200, detail: 1, bloom: .6, min: .55 },
  ultra: { px: 2, groove: 2048, shadow: 4096, ext: 95, view: 1900, msaa: 8, particles: 7000, flakes: 5000, detail: 1.7, bloom: .65, min: .6 },
};
const v = new THREE.Vector3(), w = new THREE.Vector3(), pq = new THREE.Quaternion(), still = new THREE.Vector3();

/** The course an event is ridden on. null: the mountain. */
const TRICKS = new Set(Object.values(KIT).map(k => k.trick)); // hits have their own words on the screen
const placeOf = e => e.items || e.brown ? trackOf(e.course) : courseOf(e.course) || null;

class Game {
  constructor() {
    C.load(); this.canvas = $('#view');
    const r = this.renderer = new THREE.WebGLRenderer({ canvas: this.canvas, antialias: false, powerPreference: 'high-performance' });
    r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFShadowMap; r.toneMapping = THREE.ACESFilmicToneMapping; r.toneMappingExposure = 1.02;
    this.gpu = ''; try { const x = r.getContext().getExtension('WEBGL_debug_renderer_info'); this.gpu = r.getContext().getParameter(x ? x.UNMASKED_RENDERER_WEBGL : r.getContext().RENDERER) || ''; } catch { /* keep blank */ }
    this.scene = new THREE.Scene(); this.cam = new THREE.PerspectiveCamera(68, 1, .15, 6000); this.env = new Environment(this.scene); this.audio = new Audio(C.save.opt);
    this.time = 0; this.acc = 0; this.state = 'attract'; this.racers = []; this.scale = 1; this.slow = 0; this.shake = 0; this.flash = 0; this.dir = new THREE.Vector3(0, 0, -1); this.camP = new THREE.Vector3(); this.look = new THREE.Vector3(); this.st = { time: 0, place: 1, gap: 0 }; this.queue = [];
    this.brown = new BrownRun(this); this.net = new Net(this); this.ui = new UI(this); In.setupTouch($('#touch')); if (!Phone.phone.on) In.setupMouse(this.canvas); else In.device.kind = 'pad'; In.setup(C.save.opt); this.touch = !Phone.phone.on && matchMedia('(pointer: coarse)').matches && !matchMedia('(any-pointer: fine)').matches; document.body.classList.toggle('touching', this.touch);
    addEventListener('resize', () => this.resize()); document.addEventListener('visibilitychange', () => { if (document.hidden && this.state === 'play' && !this.paused) this.pause(true); });
    document.addEventListener('fullscreenchange', () => { if (!document.fullscreenElement && this.state === 'play' && !this.finished && !this.ui.screen) this.pause(true); }); // in full screen the browser keeps Escape for itself: the key that left it was meant for the menu
  }
  /** True when the browser draws 3D on the processor instead of a graphics card. */
  get software() { return /swiftshader|llvmpipe|basic render|software/i.test(this.gpu); }
  gpuName() { const m = this.gpu.match(/ANGLE \([^,]*,\s*([^,]*?)(\s*\(0x|\s*Direct3D|,)/); return (m ? m[1] : this.gpu) || 'unknown'; }
  pickQuality() { const o = C.save.opt.quality, g = this.gpu; if (o === 'custom') return C.save.opt.base || 'high'; if (o !== 'auto') return o; if (this.software) return 'light'; if (Phone.phone.on) return C.save.opt.phone || Phone.guess(g); if (this.touchOnly()) return 'low'; if (/RTX\s?(50[5-9]0|40[6-9]0|3080|3090)|RX\s?(9070|7[89]00|69)|M[2-9]\s?(Max|Ultra)/i.test(g)) return 'ultra'; return 'high'; }
  /** The chosen quality, with the player's own changes on top. */
  preset(n) { const o = C.save.opt, q = { ...QUALITY[n], ...(Phone.phone.on ? Phone.SMALL[n] : null), ...(o.quality === 'custom' ? o.gfx : null) }; if (q.bloom || q.msaa) q.direct = false; return q; }
  touchOnly() { return matchMedia('(pointer: coarse)').matches && innerWidth < 1100; }
  applyQuality(first) {
    const n = this.pickQuality(); this.qName = n; const q = this.preset(n), old = this.full; this.q = this.full = q; this.scale = 1;
    if ((this.grooves?.n || 0) !== (q.groove || 0)) { this.grooves?.dispose(); this.grooves = q.groove ? new Grooves(q.groove) : null; } this.shed = 0; this.env.shadows(q.shadow, q.ext); this.renderer.shadowMap.enabled = q.shadow > 0; this.renderer.shadowMap.needsUpdate = true;
    if (!first && old && old.detail !== q.detail) {
      this.home?.dispose(); this.home = null; this.scenery.city?.dispose();
      if (!!old.lite !== !!q.lite) this.mats = makeMaterials(q.lite);
      for (const c of this.scenery.chunks) if (c) { c.removeFromParent(); c.traverse(o => { if (o.isMesh && !Object.values(this.scenery.geo).includes(o.geometry)) o.geometry.dispose(); }); } this.scenery = new Scenery(this.scene, this.mats, q.detail, q.lite); solids(this.scenery.grid); this.lazy(this.focus?.s || 0); }
    if (!first && old && (old.particles !== q.particles || old.flakes !== q.flakes || !!old.lite !== !!q.lite || !!old.shadow !== !!q.shadow)) { this.fx.snow.pts.removeFromParent(); this.fx.spark.pts.removeFromParent(); this.fx.flakes.removeFromParent(); this.fx.pm.removeFromParent(); this.fx.shade.removeFromParent(); this.fx.wind.removeFromParent(); this.fx.hoop.removeFromParent(); this.fx.blob.removeFromParent(); this.fx.clearRiders(); this.fx = new FX(this.scene, q); this.fx.alwaysBlob = !q.shadow; this.racers.forEach((r, i) => this.fx.rider(i, r.def.look.accent)); }
    this.composer?.dispose(); const rt = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: q.msaa }); const c = this.composer = new EffectComposer(this.renderer, rt);
    c.addPass(new RenderPass(this.scene, this.cam)); this.bloom = q.bloom ? new UnrealBloomPass(new THREE.Vector2(256, 256), q.bloom, .55, 1.15) : null; if (this.bloom) c.addPass(this.bloom); const out = new OutputPass(); c.addPass(out);
    // One broken pixel would be blurred into a black screen, so both passes that read the picture check it first
    const fix = (m, a, b) => { const s = m.fragmentShader.replace(a, b); if (s === m.fragmentShader) console.error('picture check is missing'); m.fragmentShader = s; };
    if (this.bloom) fix(this.bloom.materialHighPassFilter, /vec4 texel = [^;]+;/, `$&
      uvec3 bits = floatBitsToUint(texel.rgb) & 0x7f800000u; if (any(equal(bits, uvec3(0x7f800000u)))) texel = vec4(0.); texel = vec4(clamp(texel.rgb, 0., 60.), 1.);`);
    fix(out.material, /gl_FragColor = texture2D\([^;]+;/, '$& gl_FragColor.rgb = min(max(gl_FragColor.rgb, 0.), 60.);'); this.final = new ShaderPass(FinalShader); c.addPass(this.final); this.resize();
  }
  resize() { Phone.layout(); const W = innerWidth, H = innerHeight, o = C.save.opt.res, dpr = devicePixelRatio || 1, p = o === 'auto' ? Math.min(dpr, this.q.px) * this.scale : dpr * o; this.renderer.setPixelRatio(p); this.renderer.setSize(W, H, false); this.composer.setPixelRatio(p); this.composer.setSize(W, H); this.cam.aspect = W / H; this.cam.updateProjectionMatrix(); this.cam.userData.pxh = H * p; this.final.uniforms.asp.value = W / H; }

  async boot() {
    try { await Promise.race([Promise.all(['78px "Dela Gothic One"', '600 20px "Barlow Semi Condensed"'].map(f => document.fonts.load(f))), new Promise(r => setTimeout(r, 2500))]); } catch { /* fallback fonts */ }
    this.q = this.preset(this.pickQuality()); this.mats = makeMaterials(this.q.lite); this.scenery = new Scenery(this.scene, this.mats, this.q.detail, this.q.lite); this.fx = new FX(this.scene, this.q); this.fx.alwaysBlob = !this.q.shadow; this.applyQuality(true);
    this.attractS = M.Z1 + 30; await this.prepare(M.Z1 - 100, M.Z1 + 1100); this.ui.title(); this.net.invited(); addEventListener('hashchange', () => this.net.invited()); this.frame0 = performance.now(); if (!window.__manual) requestAnimationFrame(t => this.frame(t)); $('#load').classList.add('off'); this.booted = true; if (Phone.phone.on) this.plug = new Phone.Ready(this, In, C);
  }
  /** Switch between the mountain and an item race track. The mountain's scenery is kept, a track's is thrown away. */
  onCourse(t) {
    if (!M.use(t)) return false; this.queue = []; const make = () => new Scenery(this.scene, this.mats, this.q.detail, this.q.lite);
    if (this.home) this.scenery.dispose(); else if (t) { this.home = this.scenery; this.home.hide(); }
    if (t) this.scenery = make(); else { this.scenery = this.home || make(); this.home = null; }
    solids(this.scenery.grid); return true;
  }
  /** Build the chunks between two course positions, updating the loading bar. */
  async prepare(a, b) {
    if (M.course.city && !city.ready) { const L = $('#load'); L.classList.remove('off'); $('#loadmsg').textContent = 'Building the city'; $('#load i').style.width = '0%'; await loadCity(512, k => { $('#load i').style.width = `${k * 100}%`; }); }
    const need = []; for (let i = Math.max(0, Math.floor(a / CHUNK)); i <= Math.min(this.scenery.n - 1, Math.ceil(b / CHUNK)); i++) if (!this.scenery.chunks[i]) need.push(i); if (!need.length) return;
    const L = $('#load'); L.classList.remove('off'); $('#loadmsg').textContent = 'Shaping the mountain'; let t = performance.now();
    for (let i = 0; i < need.length; i++) { this.scenery.build(need[i]); $('#load i').style.width = `${(i + 1) / need.length * 100}%`; if (performance.now() - t > 30) { await new Promise(r => setTimeout(r)); t = performance.now(); } }
    this.warm(); L.classList.add('off');
  }

  /** Send every built chunk to the graphics card behind the loading screen, so nothing hitches mid-run. */
  warm() {
    if (this.software) return; const L = []; for (const c of this.scenery.chunks) if (c && !c.userData.warm) { c.userData.warm = true; c.visible = true; c.traverse(o => { if (o.isMesh && o.frustumCulled) { o.frustumCulled = false; L.push(o); } }); }
    this.draw(); for (const o of L) o.frustumCulled = true;
  }

  // ---- cast ----
  rider() { return C.RIDERS.find(r => r.id === C.save.rider) || C.RIDERS[0]; }
  clear() { for (const r of this.racers) r.model.dispose(); this.racers = []; this.fx.clearRiders(); this.gates?.forEach(g => g.removeFromParent()); this.gates = []; this.slide?.dispose(); this.slide = null; this.powers = null; this.rivals?.dispose(); this.rivals = null; this.powerView?.dispose(); this.powerView = null; this.arsenal = this.mode = null; this.modeView?.dispose(); this.modeView = null; this.items = null; this.itemView?.dispose(); this.itemView = null; $('#smear').style.opacity = $('#inloo').style.opacity = 0; this.hideRider(); }
  add(def, stats, s, p, bot) { const sim = new RiderSim(stats); sim.reset(s, p); sim.signature = def.sig; const model = new RiderModel(def.look, def.name, this.q.lite, !bot && !this.racers.length); this.scene.add(model.group); model.attachScarf(this.scene); const r = { def, sim, model, bot: bot ? new Bot(sim, bot) : null, pp: sim.pos.clone(), pq: sim.q.clone(), done: 0 }; this.racers.push(r); this.fx.rider(this.racers.length - 1, def.look.accent); return r; }
  attract(t = null) {
    this.onCourse(t); this.state = 'attract'; this.paused = false; this.ev = null; this.clear(); this.audio.play('menu'); this.audio.pause(false); const d = C.RIDERS, k = Math.floor(Math.random() * 3); const s = this.attractS || (t ? (t.from ?? 20) + 250 : [M.X(420), M.Z1 + 30, M.Z2 + 60][k]); this.attractS = 0;
    for (let i = 0; i < 3; i++) { const r = this.add(d[(k + i) % 6], { speed: 5, edge: 6, air: 6, spin: 7, guts: 8 }, s - i * 7, (i - 1) * 5, { skill: .9, style: .8, seed: Math.random() * 1e6 | 0, aggro: 0 }); r.sim.vel.copy(r.sim.f).multiplyScalar(18); r.sim.meter = .6; } this.snapCam();
  }
  /** Move the riders behind the menu to where the event starts. */
  preview(e) {
    const t = placeOf(e); this.wanted = e; if (t?.city && !city.ready) { if (this.state !== 'attract') this.attract(); loadCity().then(() => { if (this.wanted === e && this.state === 'attract') this.preview(e); }); return; } if (this.state !== 'attract' || !this.racers.length || M.course !== (t || M.MAIN)) { this.attractS = e.from + 70; this.attract(t); } const s = e.from + 70; for (let i = Math.floor((s - 100) / CHUNK); i <= Math.floor((s + 250) / CHUNK); i++) if (i >= 0) this.scenery.build(i); this.lazy(s);
    this.racers.forEach((r, i) => { r.sim.reset(s - i * 8, (i - 1) * 4, 16); r.bot.goal = null; r.bot.seen.clear(); }); this.fx.riders.forEach(r => { r.track.clear(); r.tr.forEach(t => t.clear()); }); this.snapCam();
  }
  lazy(s) { for (let i = Math.floor((s - 100) / CHUNK); i < Math.floor((s + this.q.view) / CHUNK) + 1; i++) if (i >= 0 && i < this.scenery.n && !this.scenery.chunks[i] && !this.queue.includes(i)) this.queue.push(i); }
  showRider(def) {
    this.hideRider(); if (this.state === 'attract') { for (const r of this.racers) r.model.dispose(); this.racers = []; this.fx.clearRiders(); } this.onCourse(null);
    const S = new RiderSim(def.stats); S.reset(M.Z1 + 80, 0); S.q.identity(); this.state = 'show'; this.lazy(S.s); const m = new RiderModel(def.look, def.name, this.q.lite); this.scene.add(m.group); m.attachScarf(this.scene); this.showing = { S, m, t: 0 };
  }
  hideRider() { if (this.showing) { this.showing.m.dispose(); this.showing = null; } }

  // ---- events ----
  /** Who else is on the hill in the game modes and the experiments, and what the Fuse does. */
  cast(ev, pl, others, rnd) {
    this.tape = null; this.taped = false; pl.sim.player = true; const bot = (skill, style, aggro, reach = 1) => ({ skill, style, aggro, reach, seed: rnd() * 1e6 | 0 }), fails = Math.min(3, C.save.fails[ev.id] || 0) * .015;
    if (ev.type === 'knock' || ev.type === 'keg') {
      // Knockout has weaker and stronger riders, so the first bells are for the weak ones. The keg is fairer with equals
      const turn = rnd() * 5 | 0; others.forEach((d, i) => { const r = this.add(d, d.stats, ev.from, [-7, -4.6, -2.3, 2.3, 4.6][i], bot(.45 + rnd() * .35, .35 + rnd() * .4, .3)); r.pace = (ev.type === 'knock' ? .84 + (i + turn) % 5 * .033 : .96 + rnd() * .07) - fails; });
    } else if (ev.type === 'copy') { // three rivals, each better than the one before
      ['moose', 'dez', 'kofi', 'juno', 'rika', 'ada'].map(id => others.find(d => d.id === id)).filter(Boolean).slice(0, 3).forEach((d, i) => { this.add(d, d.stats, ev.from, 0, bot([.35, .6, .95][i], [.5, .7, 1][i], 0, [.55, .78, 1][i])).pace = 1; });
    } else if (ev.type === 'gates') {
      const T = this.demo ? null : C.bestTape(), seed = rnd() * 1e9 | 0; let g; if (T) { g = this.add(C.RIDERS.find(r => r.id === T.rider) || pl.def, T.stats, ev.from, 0); g.keys = T.keys; g.played = 0; g.quick = T.quick; g.sim.rnd = rng(T.seed); g.sim.help = T.help; g.sim.player = g.sim.steers = g.sim.finale = true; this.taped = true; }
      else g = this.add(others[4], others[4].stats, ev.from, 0, { skill: .9, style: 0, seed: 77, aggro: 0 }); // finishes just inside the gold time
      g.ghost = true; g.pace = 1; pl.sim.rnd = rng(seed); this.tape = { rider: pl.def.id, stats: { ...pl.sim.stats }, seed, help: pl.sim.help, quick: false, keys: [] };
    }
    if (ev.rule) for (const r of this.racers) { const S = r.sim; S.rule = ev.rule; if (ev.rule === 'powers') S.meter = COST; else { S.meter = r === pl ? .55 : .3 + rnd() * .3; S.fillRate = 1.35; } } // the first burst comes early, and the next is never far
    if (ev.rule === 'powers') { this.arsenal = new Arsenal(this.racers, pl, rnd() * 1e9 | 0, this.demo); this.powerView = new PowerView(this.scene, this.q.lite); }
    if (this.mode = makeMode(this)) this.modeView = new ModeView(this.scene, this.q.lite);
  }
  // What the rules of a mode can do with the run
  say(t, sub = '', color = 0) { this.ui.call(t, sub, ['', '#bfe4ff', 'var(--mint)', '', '#ff7a5c'][color]); }
  small(t) { this.ui.small(t); }
  beep(k, vol = 1, n = 0) { this.audio.fx(k, vol, 0, n); }
  blast(p) { this.fx.burst(v.copy(p).setY(p.y + 1), 160, 26, { r: 4.5, g: 1.7, b: .35 }, .6, 1.1, 3); this.fx.puff(p, 120, 18, 1.2, still, 8); const d = p.distanceTo(this.cam.position), k = clamp(1 - d / 220); this.audio.fx('boom', .3 + k * .7); this.shake = Math.max(this.shake, 1.5 * k); this.flash = Math.max(this.flash, .5 * k); }
  alive() { return this.racers.filter(r => !r.out).length; }
  autopilot() { return this.demo ? this.auto : null; }
  /** This rider is out for good. */
  dropOut(r) { this.fx.puff(r.sim.pos, 40, 9, .9, still, 6); this.bench(r, true); }
  /** Take a rider off the hill, or bring them back. */
  bench(r, off) { r.out = off; r.sim.events.length = 0; r.at = 0; r.sim.oob = off ? 1e9 : 0; if (!off) r.sim.mode = 'ground'; }
  put(r, s, p, speed) { const S = r.sim; S.wrapUp(); S.events.length = 0; r.at = 0; S.loopTo(s, p, speed); S.dropCombo(); r.pp.copy(S.pos); r.pq.copy(S.q); const t = this.fx.riders.get(this.racers.indexOf(r)); t?.track.clear(); t?.tr.forEach(x => x.clear()); }
  /** The picture jumps to another place. */
  cut() { this.snapCam(); this.flash = .5; }
  /** The mode has a result, whether or not anybody is at the finish line. */
  endMode(place, score) { this.st.place = place; this.finish(false, { place, score }); }

  async start(ev) {
    this.audio.start(); this.state = 'load'; this.ev = ev; this.ui.show('', ''); $('#hud').hidden = true; this.clear(); this.queue = []; if (this.lower) { this.lower = false; this.applyQuality(); } this.onCourse(placeOf(ev)); await this.prepare(ev.from - 150, Math.min(ev.to + 420, M.LENGTH + 200));
    const me = ev.brown ? this.brown.def(this.brown.mine) : this.rider(), run = this.run = ev.run ? Run.load() : null, pl = this.add(me, run ? run.stats(me.stats) : ev.brown ? EVEN : ev.short || ev.items ? me.stats : C.riderStats(me), ev.from, 0, null); this.me = pl; this.auto = new Bot(pl.sim, { skill: .8, style: ev.type === 'trick' ? .85 : .3, seed: 5, aggro: 0 }); pl.sim.fresh = !!this.demo; pl.sim.steers = pl.sim.finale = true; pl.sim.help = this.demo ? 1 : C.save.opt.help;
    const others = C.RIDERS.filter(r => r !== me), rnd = rng(Date.now() & 0xffff), seats = ev.net && !ev.brown && this.seat(ev, pl);
    if (ev.type === 'race' && !seats && !ev.brown) others.forEach((d, i) => { const k = ev.skill, st = {}; for (const q in d.stats) st[q] = clamp(d.stats[q] - 1.5 + k * 3, 1, 10); const r = this.add(d, st, ev.from, [-7.5, -5, -2.5, 2.5, 5][i], { skill: k * .7 + .25 + rnd() * .15, style: .25 + rnd() * .6, seed: rnd() * 1e6 | 0, aggro: .15 + k * .5 }); r.sim.clear = s => { const d = this.me.sim.s - s; return this.finished || d > 60 || d < -180; }; r.pace = .85 + k * .245 - Math.min(3, C.save.fails[ev.id] || 0) * .018 + (rnd() - .5) * .04; });
    this.racers.filter(r => r.bot && r.pace).sort((a, b) => b.pace - a.pace).forEach((r, i) => { r.slot = i; r.passed = false; });
    if (ev.type === 'free') others.slice(0, 2).forEach((d, i) => { const r = this.add(d, d.stats, ev.from + 12 + i * 9, i ? 6 : -6, { skill: .8, style: .8, seed: rnd() * 1e6 | 0, aggro: 0 }); r.pace = .95; });
    if (run) { const G = pl.sim.gear = run.rules(); pl.kit = [...run.d.kit]; pl.lv = run.d.lv; pl.reflex = run.d.reflex; if (G.fill) pl.sim.fillRate = 1 + G.fill; if (ev.boss) { const b = this.racers.find(r => r.def.id === boss().id); b.boss = true; b.pace += .035; b.slot = 0; this.racers.filter(r => r.bot && r !== b).sort((x, y) => y.pace - x.pace).forEach((r, i) => { r.slot = i + 1; }); } }
    if (ev.short) { for (const r of this.racers) if (r !== pl) r.kit = [RIVAL[r.def.id]]; if (!run) { pl.kit = [...C.save.kit]; pl.reflex = 'shell'; } this.powers = new Powers(this.racers, pl); this.powers.loud = !!pl.sim.gear.loud; if (this.powers.loud) this.powers.meCd = 3; this.powerView = new PowerView(this.scene, this.q.lite); }
    if (ev.items) { this.items = new Items(this.racers, pl); if (seats) this.net.ready(seats, this.items); this.itemView = new ItemView(this.scene, this.q.lite, this.items); pl.sim.power = 1.03; }
    if (ev.brown) { this.items = this.brown.cast(ev, pl); if (ev.net) this.net.ready(this.brown.R, this.items); this.itemView = new BrownView(this.scene, this.q.lite, this.items); }
    this.rivals = this.racers.length > 1 ? new Rivals(this, this.racers, pl, ev.type === 'race' && !ev.brown) : null; { const P = this.powers || this.items; if (P && !ev.brown) P.onHit = (r, by) => this.rivals.hit(r, by); }
    if (ev.id === 't-air') pl.sim.meter = .999; if (ev.type === 'slide') this.slide = new Avalanche(this.scene);
    this.cast(ev, pl, others, rnd);
    this.lesson = 0; $('#school').hidden = true; this.gates = ev.type === 'school' ? [] : [gate(ev.from + 14, ev.type === 'free' ? 'FREERIDE' : ev.name.toUpperCase(), '#ff4b1f'), ...(ev.type === 'copy' || ev.tutor ? [] : [gate(ev.to, 'FINISH', '#ffe14d')])]; this.gates.forEach(g => this.scene.add(g));
    this.st = { time: 0, place: 1, gap: 90, end: 0, cheer: 0 }; this.countT = ev.type === 'free' || ev.type === 'school' ? .6 : ev.brown ? this.brown.lead() : window.__manual ? 3.4 : 5; // test scripts expect the short countdown
    this.hold = !!ev.net; this.menu = false; this.tableChanged = false; if (ev.net) this.countT = ev.brown ? this.brown.lead() : 5; else this.audio.play(M.zoneAt(ev.from + 1).id, this.countT); this.counted = 9; this.goHeld = false; this.goAt = 9; this.slideS = ev.from - 95; this.paused = false; this.state = 'play'; this.zone = null; this.finished = false; this.caught = false;
    this.ui.hide(); this.ui.hudStart(ev, this.racers); if (ev.net) this.ui.call('Waiting for everyone to load'); setTimeout(() => { if (this.ev === ev && this.state === 'play') this.rivals?.greet(); }, this.countT * 1000 + 300); if (ev.type !== 'free' && ev.type !== 'school' && !ev.brown) this.ui.tip('quick', 'Quick start: press {jump} just before GO and hold it', 3.2); $('#touch').hidden = !this.touch; if (ev.type === 'school') { pl.sim.meter = .35; pl.sim.fillRate = 2.5; pl.sim.freeBoost = true; this.ui.lesson(0); } this.snapCam(); this.camIntro = 1; for (const r of this.racers) r.sim.events.length = 0;
  }
  // ---- racing friends ----
  startNet(race) { this.start({ ...itemRace(trackOf(race.track)), id: 'net-' + race.id, net: race }); }
  /** Put everyone in the seat the race says. The player stays first in our own list. */
  seat(ev, pl) {
    const L = ev.net.seats, mine = Math.max(0, L.findIndex(s => s.p && s.p === this.net.myId)), X = [-7.5, -4.5, -1.5, 1.5, 4.5, 7.5];
    if (L[mine]?.n) pl.def = { ...pl.def, name: L[mine].n, full: L[mine].n }; return L.map((s, i) => { let r = pl; if (i !== mine) { const d = C.RIDERS.find(x => x.id === s.r), st = {}; for (const q in d.stats) st[q] = s.b ? clamp(d.stats[q] - 1.5 + ev.skill * 3, 1, 10) : d.stats[q]; const n = s.b ? d.name : s.n || d.name; r = this.add({ ...d, name: n, full: s.b ? d.full : n }, st, ev.from, 0, null); this.drive(r, s); } r.sim.reset(ev.from, X[i]); r.pp.copy(r.sim.pos); return r; });
  }
  /** Hand a rider to the computer. */
  drive(r, s) {
    if (this.ev.brown) { const k = s.k || .45; r.bot = new Bot(r.sim, { skill: k, style: s.y || .55, seed: (s.s || 7) + this.ev.race, aggro: .12 }); r.pace = (s.w || .89) - (M.course.ease || 0); r.taste = s.t || .6; r.sim.clear = null; return; }
    r.bot = new Bot(r.sim, { skill: s.k || .62, style: .3, seed: s.s || 7, aggro: .3 }); const T = TRAITS[r.def.id]; r.bot.dare = T.dare * .8; r.pace = s.w || .97; r.sim.clear = null;
  }
  /** Everyone has loaded: start the clock. late: how long ago the word was given, so that GO comes at the same moment everywhere. */
  go(late = 0) { this.countT = (this.ev.brown ? this.brown.lead() : 3.9) - Math.min(3, late); this.goDue = performance.now() + this.countT * 1000; this.counted = 9; this.ui.call(''); this.audio.play(M.zoneAt(this.ev.from + 1).id, this.countT); }
  retry() { if (!this.ev.run && !this.ev.net) this.start(this.ev); }
  quit() { $('#touch').hidden = true; const e = this.ev; $('#school').hidden = true; if (e.brown) { this.net.leave(); this.attract(trackOf(e.course)); this.ui.brHome(); } else if (e.items) { const t = trackOf(e.course); this.attractS = t.from + 250; this.attract(t); if (e.net) { this.net.endRace(); this.ui.lobby(); } else this.ui.items(t.id); } else if (e.run) { const S = this.me.sim; if (!this.finished) { this.run.finish(false, this.st.place, this.st.time); const l = this.run.d.log.at(-1); if (l) l.quit = 1; } S.events.length = 0; this.attract(); this.ui.run(); } else if (e.short) { this.attract(); this.ui.short(); } else if (e.type === 'free' || e.type === 'school') this.ui.title(); else { this.attract(); this.ui.map(e.id); } }
  pause(on) { on = on === true || on === 'true'; if (this.state !== 'play') return; if (this.finished) { if (on && this.ev.brown && !this.ev.tutor) this.ui.askLeave(); return; } if (this.ev.net) this.menu = on; else { this.paused = on; this.audio.pause(on); } if (on) this.ui.pauseMenu(); else { In.settle(); this.ui.hide(); if (this.ev.tutor?.up) { this.paused = true; this.ui.teachCard(this.ev.tutor); } } }

  // ---- simulation ----
  fixed(dt) {
    const G = this.powers || this.items, R = this.racers, sims = R.filter(r => !r.out && !r.ghost).map(r => r.sim), play = this.state === 'play', st = this.st, ride = play && !this.finished;
    if (play && this.hold) { for (const r of R) { r.pp.copy(r.sim.pos); r.pq.copy(r.sim.q); } return; }
    if (play && this.countT > 0) { this.countT -= dt; if (this.ev.net && !this.hold) this.countT = Math.min(this.countT, (this.goDue - performance.now()) / 1000); // with friends GO is at the same moment for everybody, however slow the computer
      const n = Math.ceil(this.countT); if (n < this.counted && n < 4) { this.counted = n; if (this.ev.type !== 'free' && this.ev.type !== 'school' && (!this.ev.brown || !n)) { this.ui.count(n > 0 ? n : this.ev.brown ? '' : 'GO'); this.audio.fx(n > 0 ? 'count' : 'go'); if (!n) setTimeout(() => this.ui.count(''), 900); } } if (this.countT > 0) { const j = this.me.sim.input.jump; if (j && !this.goHeld) this.goAt = this.countT; this.goHeld = j; if (this.ev.brown) this.brown.burn(dt, j); for (const r of R) { r.pp.copy(r.sim.pos); r.pq.copy(r.sim.q); r.sim.input.jump = this.me === r && r.sim.input.jump; } return; } const quick = !this.ev.brown && this.goHeld && this.goAt < .5 && this.ev.type !== 'free' && this.ev.type !== 'school'; if (quick) { C.save.seen.quick = 1; C.store(); this.ui.untip('quick'); this.ui.call('Quick start', '', 'var(--mint)'); this.audio.fx('clean'); } for (const r of R) { r.sim.vel.copy(r.sim.f).multiplyScalar((r === this.me && quick) || r.quick ? 21 : 14); if (this.tape) this.tape.quick = quick; r.sim.input.jump = false; r.sim.charge = 0; } if (this.ev.brown) this.brown.launch(); this.goReal = performance.now(); }
    if (play && !this.finished) st.time += dt;
    if (ride) this.mode?.guide?.();
    if (ride && this.tape) { const I = this.me.sim.input; if (this.demo) this.auto.think(dt, sims); const k = packInput(I); unpackInput(k, I); this.tape.keys.push(k); } // what is ridden is what goes on the tape, down to the last bit
    R.forEach(r => {
      r.pp.copy(r.sim.pos); r.pq.copy(r.sim.q); r.at = r.sim.events.length; if (r.out) return;
      if (r.keys && !r.bot) { if (r.played < r.keys.length) unpackInput(r.keys[r.played++], r.sim.input); else r.bot = new Bot(r.sim, { skill: .8, style: 0, seed: 5 }); }
      if (r.bot) { r.bot.think(dt, sims); if (play && G) G.think(r, dt); if (play && (this.ev.type === 'race' || this.ev.type === 'knock')) r.sim.power = this.packPower(r); else if (play && !(ride && this.ev.type === 'keg')) r.sim.power = r.pace || 1; }
      else if (r === this.me && (this.finished || (this.demo && !this.tape))) this.auto.think(dt, sims);
      if (r === this.me && play && G && !this.finished) { if (this.demo) G.think(r, dt); else G.player(r); }
      if (play && r.done && r.sim.mode === 'ground' && (!this.items || this.ev.brown)) { const I = r.sim.input; I.pitch = -1; I.steer *= .4; I.jump = I.boost = I.drift = false; } // over the line: sit up and slide to a stop in front of the stands
      r.sim.step(dt); if (play && this.ev.type === 'school') this.loopSchool(r.sim); else if (play && !this.ev.tutor && !r.done && !r.net && r.sim.s >= this.ev.to && this.ev.type !== 'copy') { r.done = st.time + (this.finished ? st.after || 0 : 0); }
    });
    if (sims.length > 1) interact(sims); if (play) { G?.step(dt); if (!this.finished) this.arsenal?.step(dt); if (!this.finished) this.mode?.step(dt); this.rivals?.step(dt, this.finished); if (this.ev.brown) this.brown.step(dt); }
    if (!play) { if (this.state === 'attract' && this.racers[0]?.sim.s > (M.course === M.MAIN ? M.X(8500) : (M.course.to ?? M.FINAL) - 200)) this.attract(M.course === M.MAIN ? null : M.course); return; }
    if (this.finished) st.after = (st.after || 0) + dt;
    if (!(this.finished && this.mode)) st.place = 1 + R.filter(r => r !== this.me && !r.out && !r.ghost && (r.done ? (!this.me.done || r.done < this.me.done) : !this.me.done && r.sim.s > this.me.sim.s)).length;
    if (this.slide) { const sp = 23 + st.time * .055, lead = this.me.sim.s - this.slideS, down = this.me.sim.mode === 'crash' || this.me.sim.oob > 0; this.slideS += (sp + clamp((lead - 66) / 60, 0, 1) * 14) * (down ? .4 : 1) * dt; st.gap = this.me.sim.s - this.slideS; if (st.gap < 60 && Math.random() < dt * (70 - st.gap)) { const S = this.me.sim, k = Math.random() < .5 ? -1 : 1, a = this.fx.amb; w.crossVectors(S.f, S.n); const o = k * (3 + Math.random() * 6); this.fx.snow.add(S.pos.x + w.x * o - S.f.x * 9, S.pos.y + 1 + Math.random() * 3, S.pos.z + w.z * o - S.f.z * 9, S.vel.x * 1.7, 2 + Math.random() * 3, S.vel.z * 1.7, 1.6 + Math.random() * 2, .9, a.r, a.g, a.b, .32, 1, 1.4); } if (st.gap < 3 && !this.finished) this.finish(true); }
    if (!this.finished && this.me.done) this.finish(false);
  }
  /**
   * Rivals ride their own race. The only help is out of sight: someone far behind rides a little harder, someone far in front eases off a little.
   * On screen, and for as long as the player can look back at them, nobody gets anything.
   */
  packPower(r) {
    let lead = this.me.sim.s; if (this.ev.net) for (const x of this.racers) if (!x.bot && !x.done) lead = Math.max(lead, x.sim.s); const gap = lead - r.sim.s; if (this.finished) return r.pace;
    if (this.ev.type === 'knock') return r.pace * (1 + clamp((gap - 30) / 110) * .14 - clamp((-gap - 20) / 100) * .14); // a tight pack: every bell should be close
    return r.pace * (1 + clamp((gap - 90) / 200) * .07 - clamp((-gap - 150) / 250) * .06);
  }
  /** Trick school runs the same stretch over and over, keeping the combo and the Fuse. */
  loopSchool(S) {
    if (this.lesson >= C.LESSONS.length - 1 && S.od > 0 && !S.det) S.od = Math.max(S.od, 6);
    // The Fuse stays just short of full until the lesson about it, so the earlier lessons are about plain tricks
    S.easy = this.lesson < C.LESSONS.length - 1; S.fuseCap = this.lesson < C.LESSONS.length - 2 ? .85 : 1;
    if (S.s < this.ev.to || (S.mode !== 'ground' && S.s < this.ev.to + 120)) return;
    const c = S.combo, k = S.taken, p = clamp(S.p, -8, 8); S.reset(this.ev.from, p, Math.max(20, Math.min(30, S.speed))); S.combo = c; S.reps = {}; k.clear(); this.fx.riders.forEach(r => { r.track.clear(); r.tr.forEach(t => t.clear()); }); this.racers[0].pp.copy(S.pos); this.flash = .5; this.snapCam();
  }
  learn(S, e) {
    const L = C.LESSONS[this.lesson]; if (!L || !L.ok(S, e)) return; this.lesson++; this.audio.fx('bank'); this.ui.call(L.t, 'Done', 'var(--mint)');
    if (this.lesson < C.LESSONS.length) { this.ui.lesson(this.lesson); return; }
    this.ui.lesson(99); const ev = this.ev; setTimeout(() => { if (this.ev !== ev || this.state !== 'play') return; const first = !C.save.seen.school; for (const k of ['school', 'steer', 'drift', 'kick', 'slash', 'revert', 'jump', 'spin', 'grab', 'boost', 'rail', 'butter', 'sig']) C.save.seen[k] = 1; if (first) C.save.cash += 500; C.store(); this.attract(); this.ui.graduate(); }, 1900);
  }
  finish(caught, end) {
    const S = this.me.sim, ev = this.ev, M2 = this.mode; if (S.mode === 'air' && S.scoreAir && !caught && !S.plain) S.scoreAir(false); if (S.mode === 'rail') S.scoreGrind(true); S.bank(); S.clearAir(); this.finished = true; S.fresh = true; S.help = 1; this.st.after = 0; this.caught = caught; S.input = Object.assign(S.input, newInput()); if (M2 || this.arsenal) { S.freeBoost = false; S.power = 1; }
    if (end) this.audio.fx(end.place <= 3 ? 'cheer' : 'low'); else if (caught) S.crash('Caught by the slide'); else { this.audio.fx('cheer', 1.6); this.audio.fx('bank'); const late = ev.net && ev.brown; if (late) setTimeout(() => { if (this.ev === ev && this.state === 'play') this.ui.call(['', '1st', '2nd', '3rd', '4th', '5th', '6th'][1 + (this.brown.held || this.brown.order()).indexOf(this.me)]); }, 900); /* the others' times are still on their way */ this.ui.call(late ? 'Over the line' : ev.type === 'race' || ev.type === 'knock' || ev.type === 'keg' ? ['', '1st', '2nd', '3rd', '4th', '5th', '6th'][this.st.place] : 'Finish'); for (let i = 0; i < 6; i++) setTimeout(() => { if (this.ev === ev) { this.fx.firework(ev.to + 60); this.audio.fx('fwork'); } }, i * 330); }
    this.result = { place: this.st.place, time: this.st.time, score: S.score, points: S.score, caught, ...end }; if (!end) M2?.close?.(this.result); this.endBoard = null; const lose = ev.run && !this.won(); if (lose) setTimeout(() => { if (this.ev === ev && this.state === 'play') { this.audio.fx('crash'); this.audio.fx('low'); this.ui.lostLife(this.run.d.lives - 1, ev.boss ? `${boss().name} finished ahead of you. You had to beat ${boss().name}.` : `You finished ${['', '1st', '2nd', '3rd', '4th', '5th', '6th'][this.st.place]}. Only the top three keep their life.`); } }, 1100); setTimeout(() => { if (this.ev === ev && this.state === 'play' && this.finished) this.showResults(); }, caught ? 2200 : lose ? 4700 : end ? 3000 : 3400);
  }
  /** Did this race of a run count? */
  won() { const b = this.racers.find(x => x.boss), r = this.result; return b ? !b.done || b.done > r.time : r.place <= 3; }
  showResults() {
    const ev0 = this.ev;
    if (this.ev.brown) { $('#touch').hidden = true; if (ev0.net) this.ui.brWait(); else this.brown.raceOver(); return; }
    const ev = this.ev, r = this.result, S = this.me.sim, sv = C.save; r.ev = ev; r.medal = ev.type === 'free' || ev.short || ev.items ? 0 : C.medalFor(ev, r); const before = C.medalCount();
    const old = sv.medals[ev.id] || 0, less = ev.type === 'race' || C.byPlace(ev) || C.byTime(ev), key = ev.type === 'race' || C.byTime(ev) ? r.time : C.byPlace(ev) ? r.place : r.score; if (ev.items) { const b = sv.items[ev.course], n = { t: Math.min(b?.t || 1e9, r.time), place: Math.min(b?.place || 9, r.place) }; r.isBest = b && n.t < b.t; sv.items[ev.course] = n; } else if (ev.type !== 'free' && !ev.short && !r.caught) { const b = sv.best[ev.id]; if (b === undefined || (less ? key < b : key > b)) { r.isBest = b !== undefined; sv.best[ev.id] = key; if (this.tape && !this.demo) C.keepTape(this.tape); } sv.medals[ev.id] = Math.max(old, r.medal); }
    if (ev.run) { const b = this.racers.find(x => x.boss); r.win = this.won(); r.boss = b?.def; this.run.finish(r.win, r.place, r.time); r.run = this.run.d; }
    if (ev.short || ev.items) r.tally = this.me.tally; r.cash = ev.short ? 0 : ev.items ? [0, 800, 500, 350, 200, 150, 100][r.place] : Math.round(((ev.type === 'free' ? 0 : C.PRIZE[r.medal] * (r.medal > old ? 1 : .35)) + Math.min(1500, S.score / 60)) / 10) * 10; if (r.points !== r.score) r.points = S.score; sv.cash += r.cash; C.store(); const now = C.medalCount(); r.opened = Object.keys(C.NEED).filter(z => before < C.NEED[z] && now >= C.NEED[z]).map(z => C.PLACE[z]).join(' and ');
    if (ev.type !== 'free' && !ev.short && !ev.items) sv.fails[ev.id] = r.medal ? 0 : (sv.fails[ev.id] || 0) + 1;
    Object.assign(r, { bestTrick: S.bestTrick, combo: S.maxCombo, air: S.bestAir, top: S.topSpeed });
    if (ev.type === 'race') this.standings(r);
    if (ev.type === 'trick' || ev.type === 'air') { const rnd = rng(ev.id.length * 77 + ev.goals[0]); r.table = [...C.RIDERS.filter(x => x !== this.me.def).map((x, i) => ({ name: x.full, n: Math.round(ev.goals[2] * [.94, .62, .4, .27, .15][i] * (.9 + rnd() * .15) / 10) * 10 })), { name: this.me.def.full, me: true, n: r.score }].sort((a, b) => b.n - a.n).map(x => ({ ...x, v: fmtNum(x.n) })); }
    if (ev.type === 'race' && this.rivals) r.word = this.rivals.finish(r.place, r.table);
    // Say how close it was
    if (r.table && ev.type === 'race' && r.place > 1) { const i = r.table.findIndex(x => x.me), a = r.table[i - 1]; if (a) r.close = `${(r.time - a.t).toFixed(1)} s behind ${a.name.split(' ')[0]}`; }
    if (ev.goals?.length && r.medal < 3 && !r.caught && ev.type !== 'free') { const g = ev.goals[r.medal], m = ['bronze', 'silver', 'gold'][r.medal]; r.close = C.byTime(ev) ? `${(r.time - g).toFixed(1)} s off ${m}` : `${C.valueText(ev, g - r.score)} short of ${m}`; }
    if (r.missed) r.close = `${r.missed} ${r.missed === 1 ? 'gate' : 'gates'} missed, +${r.missed * 2} s${r.close ? `. ${r.close}` : ''}`;
    C.store(); $('#touch').hidden = true; this.ui.results(r);
  }

  standings(r) {
    const me = this.me, ev = this.ev; r.table = this.racers.map(x => ({ name: x.def.full, me: x === me, out: ev.net && x !== me && !x.done, t: x === me ? r.time : x.done || r.time + (this.st.after || 0) + Math.max(0, ev.to - x.sim.s) / 30 })).sort((a, b) => a.t - b.t).map(x => ({ ...x, v: x.out ? 'Still riding' : fmtTime(x.t) }));
    if (ev.net) r.place = 1 + r.table.findIndex(x => x.me);
  }

  // ---- per-frame reactions ----
  react(r, i) {
    if (r.out || r.ghost) { r.sim.events.length = 0; return; }
    const S = r.sim, me = r === this.me && this.state === 'play', A = this.audio, near = me ? 1 : clamp(1 - S.pos.distanceTo(this.cam.position) / 40) * .4, pan = me ? 0 : clamp(w.copy(S.pos).applyMatrix4(this.cam.matrixWorldInverse).x / 9, -.8, .8);
    if (!me && this.state === 'play') { const d = S.s - this.me.sim.s; if (r.gapWas * d < 0 && Math.abs(d) < 5 && near && Math.abs(S.speed - this.me.sim.speed) > 1.5) A.fx('whoosh', near * 2, pan); r.gapWas = d; } // someone goes past
    for (const e of S.events) {
      if (e.type === 'takeoff') { if (e.charge > 0 && near) A.fx('pop', near, pan); this.fx.puff(S.pos, me ? 14 : 5, 3, .35, S.vel);
        if (S.free && e.charge > 0) { const c = clamp(e.charge); this.fx.puff(S.pos, Math.round((me ? 34 : 10) * c), 4 + 4 * c, .55, S.vel, 3 + 3 * c); if (near) A.shot('whoosh', near * (.22 + .5 * c), 1.35 - .4 * c, pan); if (me) { this.kick = Math.max(this.kick || 0, .3 + .6 * c); this.shake = Math.max(this.shake, .16 + .16 * c); In.rumble(.2 + .4 * c, .3 + .4 * c, 60 + 70 * c); } } }
      if (e.type === 'land') { const k = clamp(e.impact / 16); if (near && e.air > .3) A.fx('land', near * (.3 + k), pan); this.fx.puff(S.pos, Math.round((me ? 44 : 12) * k), 5 + k * 6, .6, S.vel, 4); if (me) { this.shake = Math.max(this.shake, k * .5); if (S.free) { this.dip = Math.min(.55, k * .6); this.fx.puff(S.pos, Math.round(26 * k), 9, .8, S.vel, 2); } In.rumble(k * .8, k * .4, 160); if (e.clean && e.scored) { A.fx('clean'); this.fx.ringAt(S.pos); this.kick = .7; } if (e.sketchy) this.ui.call('Sketchy'); if (e.air > 2.6) { A.fx('cheer'); } } }
      if (e.type === 'crash') { this.fx.puff(S.pos, 40, 8, .9, S.vel, 6); if (near) A.fx('crash', near, pan); if (me) { this.shake = 1.1; In.rumble(1, 1, 350); this.ui.call(this.caught ? 'Buried' : 'Wiped out', this.caught ? '' : e.why + '. Mash jump to get up'); } }
      if (e.type === 'pickup') { this.fx.burst(v.set(e.x, e.y, e.z), me ? 16 : 5, 7, { r: 4, g: 1.6, b: .3 }, .22, .5); if (me) A.fx('pick', 1, 0, e.n); }
      if (e.type === 'arc' && me) { A.fx('bank', .8); this.ui.landed('All five kegs', 0, `+${Math.round((e.fuse || .16) * 100)}% Fuse`); In.rumble(.2, .6, 120); }
      if (e.type === 'rail' && near) A.fx('rail', near, pan); if (e.type === 'grind' && near) A.fx('rail', near * .5, pan);
      if (e.type === 'slip') { this.fx.puff(S.pos, me ? 26 : 8, 5, .6, S.vel, 4); if (near) A.fx('shove', near * .8, pan); if (me) { this.shake = .6; In.rumble(.7, .5, 200); this.ui.call(e.rail ? 'Slipped off' : 'Lost your balance', 'Combo lost'); } }
      if (this.powers) this.powerFx(r, e, me, near, pan); if (this.arsenal) this.armFx(r, e, me, near, pan); if (this.ev?.brown) this.brown.fx(r, e, me, near, pan); else if (this.items) this.itemFx(r, e, me, near, pan);
      if ((e.type === 'flick' || e.type === 'flickOn') && near) { A.fx('pop', near * .55, pan); } if (e.type === 'caught' && near) { A.fx('clean', me ? .5 : near * .3, pan); if (me) { In.rumble(.1, .35, 50); this.ui.flip(); } }
      if (e.type === 'driftKick') { this.fx.puff(S.pos, Math.round((me ? 30 : 8) * e.k), 5, .55, S.vel, 3.5); this.fx.burst(v.copy(S.pos).addScaledVector(S.f, -.8).setY(S.pos.y + .2), Math.round((me ? 22 : 6) * e.k), 6, { r: 1.5, g: 4, b: 4 }, .22, .4); if (me) { A.fx('strip', .4 + .5 * e.k); this.kick = Math.max(this.kick || 0, .35 + .65 * e.k); In.rumble(.15 + .3 * e.k, .5 * e.k, 100); } }
      if (e.type === 'revert') { this.fx.puff(S.pos, me ? 24 : 6, 4.5, .5, S.vel, 2.5); if (near) A.fx('shove', near * .4, pan); if (me) this.ui.landed('Revert'); }
      if (e.type === 'railSide' && near) A.fx('rail', near * .3, pan);
      if (e.type === 'shockwave') { this.fx.burst(S.pos, 200, 42, { r: 1.5, g: 4, b: 4 }, .7, 1.3, 1); this.fx.puff(S.pos, 160, 26, 1.3, S.vel, 9); A.fx('boom'); if (me) for (const x of this.racers) if (x !== r && !x.out && x.sim.pos.distanceTo(S.pos) < 45 && x.sim.mode !== 'crash' && x.sim.oob <= 0 && !x.net) { x.sim.crash('Caught in the blast'); this.rivals?.hit(x, r); } }
      if (e.type === 'floored') { const x = this.racers.find(q => q.sim === e.who); if (x) this.rivals?.hit(x, r); }
      if (!me) continue; this.did(S, e); if (e.type === 'crash' && !/shoved you/.test(e.why)) this.rivals?.fell();
      if (e.type === 'route' && this.items) { this.ui.call(e.r.name, e.r.under ? 'Underground' : 'High pass', e.r.under ? '#c8ff5a' : '#ff7cc4'); this.ui.untip('under'); this.ui.untip('high'); } else if (e.type === 'route') { const seen = C.save.routes[e.r.id]; this.ui.call(e.r.name, seen ? e.r.kind : `${e.r.kind}. Ride the pink strips and stay on it`, '#ff7cc4'); this.ui.untip('route'); this.routeT = this.st.time; }
      if (e.type === 'routeEnd' && e.ok && !this.items) { const first = !C.save.routes[e.r.id], t = this.st.time - this.routeT; C.save.routes[e.r.id] = Math.min(C.save.routes[e.r.id] || 99, +t.toFixed(2)); if (first && !this.demo) { C.save.cash += 250; this.ui.call('Side route found', `${Object.keys(C.save.routes).length} of ${M.ROUTES.length}, +250 credits`, '#ff7cc4'); A.fx('bankbig'); } C.store(); A.fx('cheer'); }
      if (e.type === 'strip') { A.fx(e.pad ? 'pad' : 'strip'); this.kick = 1; this.shake = Math.max(this.shake, .18); In.rumble(.3, .5, 110); this.fx.burst(v.copy(S.pos).setY(S.pos.y + .2), 18, 8, { r: 4, g: .5, b: 2.2 }, .28, .45); }
      if (e.type === 'perfect') { A.fx('perfect'); this.ui.landed('Perfect pop'); this.kick = 1; In.rumble(.2, .7, 90); } if (this.ev.type === 'school') this.learn(S, e);
      if (e.type === 'trick') { A.fx('trick', 1, 0, S.combo.items.length); if (!this.ev.brown || !TRICKS.has(e.name)) this.ui.landed(e.name, e.pts, this.ev.brown ? `+${Math.max(1, Math.round(e.fuse * 100))}% Fuse` : ''); if (e.pts >= 3000) A.fx('cheer'); } if (e.type === 'bank') { A.fx('bank', .6 + clamp(e.total / 20000)); if (!this.ev.brown) this.ui.bank(e); C.save.cash += 0; }
      if (e.type === 'overdrive') { A.fx('lit'); this.flash = .35; if (S.rule === 'burst') { this.kick = 1; A.fx('rocket'); this.ui.call('Burning', 'Tricks make it last longer', 'var(--lemon)'); } else this.ui.call('Fuse lit', this.ev.brown ? 'Boost is free until it burns out. Abilities still cost the same' : this.powers ? 'Your next ability is free, and stronger' : 'Boosting burns it faster. In the air, boost + grab does a signature trick', 'var(--lemon)'); In.rumble(.4, .8, 300); }
      if (e.type === 'fuseReady') { A.fx('lit', .6); In.rumble(.2, .6, 200); if (S.rule === 'press' && this.fullFor === this.ev) this.ui.small('Fuse full: boost ready'); else this.ui.call('Fuse full', S.rule === 'burst' ? In.say('{boost} sets it off') : S.rule === 'press' ? In.say('{boost} burns all of it in one boost') : 'The next ability is the big one', 'var(--lemon)', 1); this.fullFor = this.ev; }
      if (e.type === 'closeCall') { A.fx('whoosh'); In.rumble(0, .5, 80); }
      if (e.type === 'shockwave') { this.flash = .8; this.shake = 1.4; this.kick = 1; In.rumble(1, 1, 500); this.ui.call('Shockwave', '+5,000', 'var(--mint)'); }
      if (e.type === 'noroom') this.ui.call('Too low', 'Signature tricks need a second in the air');
      if (e.type === 'super') { A.fx('super'); A.fx('cheer'); this.flash = .18; this.fx.burst(v.copy(S.pos).setY(S.pos.y + 1), 90, 15, { r: 4, g: 2, b: .4 }, .4, .9); }
      if (this.ev.brown && /charge|detonate|detEnd/.test(e.type)) continue;
      if (e.type === 'charge' && e.n === 4) setTimeout(() => this.ui.call('Running hot', 'Stronger boost, bigger signatures'), 900); if (e.type === 'detonate') { A.fx('boom'); this.flash = .9; this.shake = 1.4; this.fx.burst(v.copy(S.pos), 260, 34, { r: 1.5, g: 4, b: 4 }, .7, 1.6, 2); setTimeout(() => this.ui.call('Detonation', 'One minute of free boost', 'var(--mint)'), 500); }
      if (e.type === 'fall') { $('#fade').style.opacity = 1; this.ui.call(e.why); } if (e.type === 'respawn') { $('#fade').style.opacity = 0; this.snapCam(); this.fx.riders.get(i).track.clear(); }
      if (e.type === 'shove') { A.fx('shove', e.hit ? 1 : .4); if (e.hit) { this.shake = .5; this.ui.call(this.ev.brown ? 'You shoved them' : 'Takedown'); } }
    }
    S.events.length = 0;
  }
  /** Sounds, mess and words for the item races. */
  itemFx(r, e, me, near, pan) {
    const S = r.sim, A = this.audio, U = this.ui, up = h => v.copy(S.pos).setY(S.pos.y + h), brown = { r: .34, g: .18, b: .06 }, yellow = { r: 1.1, g: .85, b: .06 };
    if (e.type === 'box') { this.fx.burst(v.set(e.x, e.y + 1.4, e.z), me ? 34 : 14, 9, { r: 4, g: 2.6, b: .6 }, .26, .6); if (near) A.fx('gift', near, pan); if (me && e.got) { A.fx('roll', .8); C.save.seen.box = 1; U.untip('box'); } }
    if (e.type === 'useItem') {
      const k = { ball: 'throw', poop: 'throw', lax: 'gulp', snow: 'squelch', stew: 'fart1', salami: 'swing', plunger: 'throw', loo: 'throw', slipper: 'granny', goat: 'goat', plough: 'horn' }[e.id], loud = e.id === 'plough' || e.id === 'slipper'; A.fx(k, loud ? 1 : near, loud ? 0 : pan); if (e.id === 'lax') setTimeout(() => A.fx('fart0', near, pan), 650);
      if (me) { this.shake = Math.max(this.shake, .2); In.rumble(.5, .4, 160); C.save.seen.useItem = 1; U.untip('useItem'); U.untip('steady'); if (e.id === 'stew' || e.id === 'goat') this.kick = 1; } else if (loud) U.note(`${r.def.name} used ${itemOf(e.id).name}`);
    }
    if (e.type === 'slap') { A.fx(e.n ? 'slap' : 'swing', near, pan); if (e.n && near) this.fx.burst(up(1), 26, 11, { r: 4, g: 3, b: 1 }, .3, .4); if (me && !e.n) U.call('Missed'); }
    if (e.type === 'hurt') {
      const w2 = e.how; A.fx({ ball: 'splat', poop: 'squelch', brown: 'squelch', yellow: 'squelch', cloud: 'toot', loo: 'loo', plunger: 'plop' }[w2] || 'slap', e.me ? Math.max(near, .5) : near, pan); if (w2 === 'poop') A.fx('fart1', near * .6, pan);
      const c = w2 === 'poop' || w2 === 'brown' ? brown : w2 === 'yellow' ? yellow : w2 === 'cloud' ? { r: .4, g: .6, b: .1 } : null; if (c) for (let i = 0; i < (me ? 40 : 20); i++) this.fx.snow.add(S.pos.x, S.pos.y + .8, S.pos.z, S.vel.x + (Math.random() - .5) * 11, 2 + Math.random() * 6, S.vel.z + (Math.random() - .5) * 11, .35, .8, c.r, c.g, c.b, .9, 9, 1.2); else this.fx.puff(up(1), me ? 46 : 24, 8, .7, S.vel, 5);
      if (me) { this.shake = w2 === 'cloud' ? .3 : 1; In.rumble(.9, .7, 260); const by = e.by || 'Someone'; U.call({ ball: 'Snowballed', poop: 'Direct hit', brown: 'You rode through it', yellow: 'Yellow snow', cloud: 'Stink cloud', loo: 'Occupied', salami: 'Salami', goat: 'Headbutted', plough: 'Ploughed', slipper: 'Slippered', plunger: 'Plungered' }[w2], { ball: `By ${by}`, poop: `${by} threw that`, brown: `${by} left it there`, yellow: `${by} made that`, cloud: `${by} had the bean stew`, loo: `With love from ${by}`, salami: `${by} swung first`, goat: `${by} is riding a goat`, plough: 'Next time, get to the edge', slipper: `${by} called Granny`, plunger: `${by} is pulling up to you` }[w2]); }
      else if (e.me) { A.fx('clean', .7); U.call(`${r.def.name} hit`, '', 'var(--mint)'); In.rumble(.2, .5, 90); }
    }
    if (e.type === 'crumble') { this.fx.puff(v.set(e.x, e.y + 1, e.z), 40, 9, .9, S.vel, 7); this.fx.burst(v, 30, 10, { r: .5, g: 1.4, b: 3 }, .4, .7); A.fx('loo', near, pan); }
    if (!me) return; if (e.type === 'gotItem') A.fx('got'); if (e.type === 'threat') A.fx(/slipper/i.test(e.kind) ? 'granny' : 'warn'); if (e.type === 'dodged') { U.call('Dodged', '', 'var(--mint)'); A.fx('clean', .6); } if (e.type === 'shrug') { this.shake = .3; U.call('Goats feel nothing', '', 'var(--mint)'); } if (e.type === 'notarget') { A.fx('low'); U.call('No one ahead'); }
  }
  /** Per frame: stains, steam, farts, and what the player can still see. */
  itemLook(S, dt) {
    if (this.ev?.brown) return this.brown.look(S, dt);
    const I = this.items, set = (id, k) => { const o = clamp(k).toFixed(2); if (this[id + 'O'] !== o) { this[id + 'O'] = o; $('#' + id).style.opacity = o; } }; set('smear', S.smear > 0 ? S.smear / .9 : 0); set('inloo', S.loo > 0 ? S.loo / .2 : 0);
    for (const r of this.racers) { r.model.stain(r.sim.yellow ? '#ffe04a' : ''); if (r.lax > 0 && r.sim.pos.distanceTo(this.cam.position) < 40 && Math.random() < dt * 2.4) this.audio.fx(['fart0', 'fart1', 'toot'][Math.random() * 3 | 0], r === this.me ? .8 : .35, 0); if (r.sim.goat > 0 && Math.random() < dt * .6 && r.sim.pos.distanceTo(this.cam.position) < 40) this.audio.fx('goat', .6); }
    this.steam(S, dt); this.ui.item(this.me, I);
  }
  /** Steam and fumes that belong to the track. */
  steam(S, dt) {
    const art = ART[M.course.art || M.course.id], st = art?.steam; if (st && (this.steamT = (this.steamT || 0) - dt) < 0) { this.steamT = .06; const a = this.fx.amb; for (const q of st(S.s)) if (Math.sin(this.time * .9 + q.x) > -.35) { const c = art.puff || { r: a.r, g: a.g, b: a.b, up: 13, size: 1.7 }; this.fx.snow.add(q.x, q.y, q.z, (Math.random() - .5) * 2, c.up * (1 + Math.random() * .5), (Math.random() - .5) * 2, 2.2, c.size, c.r, c.g, c.b, .3, c.up > 9 ? 5 : 0, 2.4); } }
  }
  itemTips(S) {
    const U = this.ui, K = C.save.seen, g = S.mode === 'ground', n = this.me.item, near = f => M.ROUTES.some(r => !!r.under === f && S.s > r.s0 - 95 && S.s < r.s0 - 15);
    const T = [['useItem', n, `{power} uses your ${n ? itemOf(n.id).name : ''}`], ['steer', g, '{lr} steers, {up} tucks for speed, {down} brakes'], ['box', g && M.boxes.some(b => b.s > S.s && b.s < S.s + 90), 'Ride through a box to get an item'], ['under', g && !S.route && near(true), 'Lime arrows lead to an underground shortcut'], ['high', g && !S.route && near(false), 'Pink arrows lead to a high pass. The rail at the end is the fastest line'], ['jump', g && this.st.time > 14 && M.kickers.some(k => k.s > S.s && k.s < S.s + 60 && Math.abs(k.p - S.p) < 12), 'Hold {jump}, let go at the lip. {lr} steers in the air']];
    for (const [id, when, text] of T) if (when && U.tip(id, text)) return;
  }
  /** Sounds, sparks and words for the Short Fuse abilities. */
  powerFx(r, e, me, near, pan) {
    const S = r.sim, A = this.audio, U = this.ui, K = C.save.seen, set = k => { if (!K[k]) { K[k] = 1; C.store(); U.untip(k); } };
    if (e.type === 'power') { A.fx({ ball: 'throw', boost: 'rocket', mine: 'plant', spring: 'strip', hook: 'throw', ice: 'plant', white: 'whoosh' }[e.id], near, pan); if (e.id === 'boost') this.fx.burst(v.copy(S.pos), me ? 50 : 16, 11, { r: 4, g: 1.6, b: .4 }, .35, .6); if (me) { this.shake = Math.max(this.shake, e.id === 'boost' ? .5 : .15); In.rumble(.5, .5, 160); set('power'); if (e.blast) { set('blast'); this.flash = .2; U.call(POWERS[e.id].name, POWERS[e.id].blast, 'var(--lemon)'); } } }
    if (e.type === 'splat') { this.fx.puff(v.copy(S.pos).setY(S.pos.y + 1), me ? 46 : 26, 7, .7, S.vel, 5); A.fx('splat', near, pan); if (me) { this.shake = .8; In.rumble(.8, .6, 220); U.call('Snowballed', 'Combo lost'); } }
    if (e.type === 'mine') { this.fx.burst(v.set(e.x, e.y + .4, e.z), 46, 13, e.own ? { r: .5, g: 4, b: 3 } : { r: 4, g: 1.2, b: .3 }, .4, .8); this.fx.puff(v, 40, 9, 1, S.vel, 9); A.fx('mine', near, pan); }
    if (e.type === 'shellBreak') { this.fx.burst(v.copy(S.pos).setY(S.pos.y + .9), 36, 8, { r: 1.6, g: 2.6, b: 3.4 }, .22, .6); A.fx('shell', near, pan); if (me) { this.shake = .4; U.call('Blocked', 'Land a clean trick to rebuild your shell', 'var(--mint)'); } }
    if (e.type === 'slick' || e.type === 'blind') { this.fx.puff(v.copy(S.pos).setY(S.pos.y + 1), 26, 6, .7, S.vel, 4); A.fx(e.type === 'slick' ? 'shell' : 'splat', near, pan); if (me) { this.shake = .5; In.rumble(.5, .7, 200); U.call(e.type === 'slick' ? 'On ice' : 'Whiteout', e.type === 'slick' ? 'No steering for a moment' : 'Hold your line'); } }
    if (e.type === 'hooked') { A.fx('shove', near, pan); if (me) { this.shake = .6; U.call('Hooked', 'They sling past you'); } }
    if (!me) return;
    if (e.type === 'cat') { A.fx('clean'); U.call('Cat Feet', 'Saved that landing', 'var(--mint)'); } if (e.type === 'shrug') { this.shake = .3; U.call('Shrugged off', '', 'var(--mint)'); } if (e.type === 'payback') U.call('Payback', 'A snowball is on its way', 'var(--mint)');
    if (e.type === 'bang' || e.type === 'quake') { A.fx('mine'); this.shake = 1; this.fx.burst(v.copy(S.pos), 80, 20, { r: 4, g: 1.6, b: .4 }, .4, .8); this.fx.ringAt(S.pos); } if (e.type === 'swap') { this.snapCam(); this.flash = .5; A.fx('rocket'); this.fx.riders.get(this.racers.indexOf(r))?.track.clear(); }
    if (e.type === 'launch') { this.shake = .7; if (e.own) set('ownmine'); U.call(e.own ? 'Lift-off' : 'Mined', e.own ? '' : 'Combo lost. Get the board under you', e.own ? 'var(--mint)' : ''); } if (e.type === 'shellUp') A.fx('shellup');
    if (e.type === 'threat') A.fx('warn'); if (e.type === 'dodged') U.call('Dodged', '', 'var(--mint)'); if (e.type === 'nofuse') { A.fx('low'); U.deny(); } if (e.type === 'notarget') { A.fx('low'); U.call('No one ahead'); }
  }
  /** Sounds, sparks and words for the abilities of Cinder Run. */
  armFx(r, e, me, near, pan) {
    const S = r.sim, A = this.audio, U = this.ui, K = C.save.seen, up = () => v.copy(S.pos).setY(S.pos.y + 1), w = ARMS[e.id];
    if (e.type === 'arm') {
      A.fx({ ball: 'throw', boost: 'rocket', mine: 'plant', spring: 'pad', hook: 'throw', ice: 'plant', white: 'whoosh' }[e.id], near, pan); if (e.id === 'boost') this.fx.burst(up(), me ? 50 : 16, 11, { r: 4, g: 1.6, b: .4 }, .35, .6); if (e.id === 'spring') this.fx.ringAt(S.pos);
      if (me) { this.shake = Math.max(this.shake, e.id === 'boost' ? .5 : .15); In.rumble(.5, .5, 160); if (!K['p-use']) { K['p-use'] = 1; C.store(); U.untip('p-use'); } if (e.big) { K['p-big'] = 1; U.untip('p-big'); this.kick = 1; U.call(w.big, '', w.color); } }
    }
    if (e.type === 'armDry' && me) { A.fx('low'); if (e.poor) U.deny(); else U.call(e.id === 'hook' ? 'No one ahead' : 'Only from the snow'); }
    if (e.type === 'armDid' && me) { A.fx('clean', .8); U.small(`${w.name === 'Superboost' ? 'Rammed' : w.trick} ${e.who}`); In.rumble(.2, .5, 90); }
    if (e.type === 'mine') { this.fx.burst(v.set(e.x, e.y + .4, e.z), 46, 13, e.own ? { r: .5, g: 4, b: 3 } : { r: 4, g: 1.2, b: .3 }, .4, .8); this.fx.puff(v, 40, 9, 1, S.vel, 9); A.fx('mine', near, pan); }
    if (e.type === 'quake') { A.fx('mine', near, pan); this.fx.ringAt(S.pos); this.fx.puff(S.pos, 70, 16, 1, S.vel, 6); if (me) this.shake = 1; }
    if (e.type === 'armHit') {
      if (e.id !== 'mine') { this.fx.puff(up(), me ? 46 : 26, 7, .7, S.vel, 5); A.fx({ ball: 'splat', white: 'splat', ice: 'shell' }[e.id] || 'shove', near, pan); }
      if (me) { this.shake = .7; In.rumble(.8, .6, 220); if (e.self) { U.call('Lift-off', '', 'var(--mint)'); return; } U.call(w.hit, `By ${e.by}`); }
    }
    if (!me) return; if (e.type === 'threat') A.fx('warn', .7); if (e.type === 'dodged') U.call('Dodged', '', 'var(--mint)'); if (e.type === 'swap') { this.cut(); A.fx('rocket'); this.fx.riders.get(this.racers.indexOf(r))?.track.clear(); }
  }
  /** A tip comes back until the player has done the move once. */
  tips(S) {
    const U = this.ui, K = C.save.seen; if (this.ev.type === 'school' || this.finished || this.countT > 0 || this.st.time < 1.5) return; if (this.ev.brown) return this.brown.tips(S); if (this.items) return this.itemTips(S);
    const near = f => M.kickers.some(k => k.s > S.s && k.s < S.s + 60 && Math.abs(k.p - S.p) < 14 && f !== 0), air = S.mode === 'air' && S.airT > .1 && S.ttl > .8, ground = S.mode === 'ground';
    const P = this.powers, kit = this.me.kit, X = this.arsenal, t = this.ev.type; const T = [
      ['m-spark', t === 'spark', 'Every combo you bank buys time. Take every arch'], ['m-knock', t === 'knock', 'The last rider at the bell is out. The list on the left says who that would be now'], ['m-keg', t === 'keg', 'Stay away from the rider with the keg. If you get it, touch somebody'],
      ['m-copy', t === 'copy' && ground, 'Land more points off this ramp than the other rider did'], ['m-gates', t === 'gates', 'Ride between the poles: red, blue, red, blue'], ['p-big', X && S.meter >= 1, 'The Fuse is full: the next ability is the big version'], ['p-use', X && S.meter >= COST - .01, 'The Fuse pays for abilities: {boost} speed, {spring} jump, {ball} throw, {hook} pull, {drop} drop'],
      ...(P ? [['blast', S.od > 0 && S.blast, 'Fuse lit. Your next ability is free and stronger'], ['power', S.od <= 0 && S.meter >= 1 / 3 && !['ball', 'hook'].includes(kit[0]) || P.ahead(this.me).length > 0 && S.meter >= 1 / 3, `{power} spends Fuse on your ${POWERS[kit[0]].name}`], ['ownmine', K.power && ground && kit.includes('mine') && P.state(S, 'mine'), `Hold {jump} and press ${kit[0] === 'mine' ? '{power}' : '{shove}'} to throw a mine ahead, then ride over it`]] : []),
      ['steer', ground, '{lr} carves, {up} tucks: faster, but you hardly turn. {down} brakes'],
      ['drift', ground && S.speed > 18 && Math.abs(S.input.steer) > .6 && S.slide > .2, 'Too fast for a corner? Hold {drift} and steer: you drift round it'],
      ['kick', ground && K.drift && S.driftT > .5, 'The longer a drift, the harder it throws you out of the corner when you let go of {drift}'],
      ['revert', ground && K.kick && S.landT < .8 && S.combo.items.length > 0, 'Tap {drift} just as you land: a revert keeps the combo going to the next trick'],
      ['slash', ground && K.drift && S.slide > .45, 'To slow down in a corner, {down} and {lr} together slash the board sideways'],
      ['b-lit', S.rule === 'burst' && S.meter >= 1, 'The Fuse is full. {boost} sets it off, and it burns until it is spent'], ['b-fill', S.rule === 'burst' && ground, 'Drift through the corners: that fills the Fuse fastest'],
      ['jump', ground && near(), 'Ramp ahead. Hold {jump}, let go right at the lip for a perfect pop'],
      ['sig', S.od > 0 && S.rule !== 'powers', 'Fuse lit. On a big jump, hold {boost} with {g1} until the trick finishes'],
      ['spin', air, '{lr} spins and bends your flight, {ud} flips. Let go before you land'], ['airsteer', air && K.spin, 'Hold {drift} in the air: {lr} steers without spinning'], ['grab', air && K.spin, 'Hold {grabs} to grab. Let go before you land'],
      ['boost', ground && S.meter > .3 && S.rule === 'classic', 'Hold {boost} to spend the Fuse on speed. Corners, drifts and tricks fill it'], ['route', ground && !S.route && M.ROUTES.some(r => S.s > r.s0 - 75 && S.s < r.s0 - 12), 'Pink arrows mark a side route: faster, and easier to fall off'],
      ['rail', ground && K.grab && M.rails.some(r => r.s > S.s + 5 && r.s < S.s + 50 && Math.abs(r.p0 - S.p) < 9), 'Rail ahead. {jump} just before it, and come down on top'],
      ['poise', S.mode === 'rail' || S.press, 'Watch the needle: push {lr} away from it to stay up'], ['grinds', S.mode === 'rail' && (K.poise || 0) > 1, 'Use {grabs} on a rail to switch grinds'],
      ['shove', (!P || kit[1] === 'shove') && this.racers.length > 2 && this.st.time > 25 && this.racers.some(r => r !== this.me && r.sim.pos.distanceTo(S.pos) < 7), 'Close to a rival? {shove} shoves them over'],
    ];
    for (const [id, when, text] of T) if (when && U.tip(id, text)) return;
  }
  /** Mark a move as learned the first time it is really done. */
  did(S, e) {
    const K = C.save.seen, set = k => { if (!K[k]) { K[k] = 1; C.store(); this.ui.untip(k); } };
    if (e.type === 'takeoff' && e.charge > .2) set('jump'); if (e.type === 'rail') { set('rail'); K.poise = (K.poise || 0) + 1; } if (e.type === 'grind') set('grinds'); if (e.type === 'driftKick') { if (K.drift) set('kick'); set('drift'); } if (e.type === 'revert') set('revert'); if (e.type === 'super') set('sig'); if (e.type === 'shove' && e.hit) set('shove');
    if (e.type === 'trick') { if (/\d{3}|flip/.test(e.name)) set('spin'); if (S.grabTime > .22) set('grab'); if (/Butter/.test(e.name)) set('butter'); }
  }
  snapCam() { this.snap = true; }
  camera(S, pos, dt) {
    const c = this.cam, sh = C.save.opt.shake, sp = S.speed, air = S.mode === 'air', snap = this.snap; this.snap = false;
    v.copy(S.vel); if (v.length() < 3 || S.mode === 'crash' && sp < 6) { const h = M.headAt(S.s); v.set(Math.sin(h), 0, -Math.cos(h)); } if (S.inPipe && air || M.pipeAt(S.s) > .5) { const h = M.headAt(S.s); v.setY(0).normalize().multiplyScalar(.55).add(w.set(Math.sin(h), 0, -Math.cos(h))); } v.y = 0; v.normalize();
    if (snap) this.dir.copy(v); else this.dir.lerp(v, 1 - Math.exp(-(air ? 2.4 : 3.8) * dt)).normalize();
    this.airC = damp(this.airC || 0, air ? 1 : 0, air ? 2 : 5, dt); this.bst = damp(this.bst || 0, S.boosting ? 1 : 0, 6, dt); this.sup = damp(this.sup || 0, S.super ? 1 : 0, 4, dt);
    // High and wide: the rider sits below the middle with the track ahead in view above them. The lens widens with speed, so the camera moves in a little to keep the rider's size
    this.kick = Math.max(0, (this.kick || 0) - dt * 2.5); const lens = .7 / Math.tan(c.fov * Math.PI / 360), far = [.78, 1, 1.3][C.save.opt.cam ?? 1];
    let d = (5.1 + clamp(sp / 55) * .9 + this.airC * 1.1) * lerp(1, lens, .7) * far, up = (2.6 + this.airC * .3) * far; const ang = this.sup * .75; w.copy(this.dir).applyAxisAngle(v.set(0, 1, 0), ang);
    if (this.camIntro > 0 && this.countT > 0) { const k = smooth(0, 3, this.countT); w.applyAxisAngle(v, k * 2.4); d += k * 2.5; } if (this.finished && this.st.after > .6) { w.applyAxisAngle(v, Math.min(2.6, (this.st.after - .6) * .9)); }
    if (this.state === 'play' && !this.finished && In.lookBack(this.ev.brown)) w.negate();
    // Follow the slope, not every ripple in the snow
    this.vy = snap ? S.vel.y : damp(this.vy, S.vel.y, 7, dt); this.sy = snap || air || Math.abs(this.sy - pos.y) > 1.2 ? pos.y : damp(this.sy + this.vy * dt, pos.y, 6, dt); pos = this.cp ||= new THREE.Vector3(); pos.copy(S.pos); pos.y = this.sy;
    // The camera stands on the slope of the mountain, so steep parts show as much of the track as flat ones
    const hd = M.headAt(S.s), hx = Math.sin(hd), hz = -Math.cos(hd), fall = (M.baseY(S.s) - M.baseY(S.s + 14)) / 14; this.fall = snap ? fall : damp(this.fall ?? fall, fall, 3, dt);
    if (S.free) { // the rider leaves the camera behind for a moment: up in the picture on the way up, down in it on the way down, and a dip when they land
      const rise = air ? clamp((S.vel.y + Math.hypot(S.vel.x, S.vel.z) * this.fall) * .11, -.7, 1.35) : 0; this.rise = snap ? 0 : damp(this.rise || 0, rise, air ? 7 : 10, dt); this.dip = snap ? 0 : damp(this.dip || 0, 0, 8, dt); pos.y -= this.rise + this.dip * sh; }
    const t = v.copy(pos).addScaledVector(w, -d); up += d * (w.x * hx + w.z * hz) * this.fall * .8; const g = M.ground(t.x, t.z, gg).h; t.y = Math.max(pos.y + up, lerp(Math.min(g + 1.7, pos.y + 7), g + 1.7, this.airC));
    if (snap) { this.camP.copy(t); this.look.copy(pos); this.relY = t.y - pos.y; } this.relY = damp(this.relY, t.y - pos.y, 7, dt);
    // Rise over what is coming before it arrives, so a snow wall never throws the camera up
    let need = g; for (const k of [.06, .12, .2, .28]) need = Math.max(need, M.ground(t.x + S.vel.x * k, t.z + S.vel.z * k, gg).h - S.vel.y * k); need = clamp(need + .9 - (pos.y + this.relY), 0, 9); this.lift = snap ? need : damp(this.lift || 0, need, need > this.lift ? 11 : 4, dt);
    this.camP.set(t.x, Math.max(pos.y + this.relY + this.lift, g + .4), t.z);
    if (M.course.city) { // never inside a wall, a roof or a pillar
      const o = v.set(0, 0, 0), P = this.camP; for (let i = 0; i < 3 && ball(P.x + o.x, P.y + o.y, P.z + o.z, .55); i++) { const k = touch.depth + .02; o.x += touch.x * k; o.y += touch.y * k; o.z += touch.z * k; }
      this.aside ||= new THREE.Vector3(); if (snap) this.aside.copy(o); else this.aside.lerp(o, 1 - Math.exp(-(o.lengthSq() > this.aside.lengthSq() ? 9 : 3) * dt)); P.add(this.aside);
    }
    const see = (9 - this.airC * 3) * (this.state === 'play' && !this.finished && In.lookBack(this.ev.brown) ? -1 : 1); w.copy(pos).addScaledVector(this.dir, see); w.y = pos.y + .9 - see * (this.dir.x * hx + this.dir.z * hz) * this.fall * .85 + (S.mode === 'ground' ? 0 : clamp(S.vel.y * .05, -1.6, .3)); if (this.finished) w.lerp(v.copy(pos).setY(pos.y + 1), .8);
    if (snap) this.lookR = w.clone().sub(pos); this.lookR.lerp(v.copy(w).sub(pos), 1 - Math.exp(-9 * dt)); this.look.copy(pos).add(this.lookR);
    this.shake = Math.max(0, this.shake - dt * 2.2); const k = sh * (this.shake ** 2 * .35 + this.bst * (S.jet > 0 ? .05 : .025) + (S.mode === 'ground' ? clamp(sp / 60) ** 2 * .008 + (S.slide || 0) * clamp(sp / 25) * .012 : 0) + (this.slide ? clamp(1 - this.st.gap / 60) * .12 : 0)), T = this.time;
    c.position.copy(this.camP).add(v.set(Math.sin(T * 47) * k, Math.sin(T * 39 + 2) * k, Math.sin(T * 43 + 4) * k)); c.lookAt(this.look); this.camRoll = damp(this.camRoll || 0, S.mode === 'ground' ? -S.lean * .075 * clamp(sp / 20) : 0, 5, dt); c.rotateZ(this.camRoll);
    const wide = C.save.opt.lens, f = 70 + (clamp(sp / 52) * 16 + this.bst * (S.jet > 0 ? 11 : 7) + this.kick * 4) * wide + this.airC * 2; c.fov = snap ? f : damp(c.fov, f, 5, dt); c.updateProjectionMatrix();
    if (this.final) { this.final.uniforms.blur.value = (clamp((sp - 26) / 40) * .028 + this.bst * .05) * C.save.opt.blur; }
  }
  showcase(dt) {
    const s = this.showing, S = s.S; s.t += dt; const c = this.cam, p = S.pos, h = M.headAt(S.s) + 2.55; S.q.setFromAxisAngle(v.set(0, 1, 0), Math.PI / 2 - (h - 1.2) - .25 + Math.sin(s.t * .6) * .75); S.vel.set(0, 0, 0); s.m.update(S, dt, { pose: s.t < .9 ? 'cheer' : s.m.look.manner || 'idle' });
    v.set(Math.sin(h - 1.2), 0, -Math.cos(h - 1.2)); w.set(-v.z, 0, v.x); c.position.copy(p).addScaledVector(v, 3.45).addScaledVector(w, 0); c.position.y = Math.max(p.y + 1.25, M.ground(c.position.x, c.position.z, gg).h + .7); const wide = innerWidth > 820; w.crossVectors(v, new THREE.Vector3(0, 1, 0)); c.lookAt(v.copy(p).addScaledVector(w, wide ? Math.min(1.5, .84 * innerWidth / innerHeight) : 0).setY(p.y + .95)); c.fov = 48; c.updateProjectionMatrix(); this.final.uniforms.blur.value = 0; return { s: S.s, pos: p };
  }

  frame(now) {
    requestAnimationFrame(t => this.frame(t)); const dt = Math.min(.1, (now - this.frame0) / 1000); this.frame0 = now; this.perf(dt); this.plug?.tick(dt); this.tick(dt); this.draw(); this.ui.fps(this.avg, this.scale);
  }
  /** Hold about 60 frames a second: first by drawing fewer pixels, then (on Auto) by dropping effects. */
  perf(dt) {
    if (document.hidden || this.state === 'load' || this.queue.length || dt > .4) return;
    this.avg = lerp(this.avg || .016, dt, dt > .05 ? .06 : .035); this.pt = (this.pt || 0) + dt; this.calm = (this.calm || 0) + dt; if (this.pt < 1.3) return; this.pt = 0; const q = this.q, ms = this.avg;
    if (C.save.opt.res !== 'auto') return; const goal = 1 / C.save.opt.target;
    if (ms > goal * 1.17) {
      this.calm = 0; const helped = !this.was || ms < this.was * .95; this.was = ms;
      if (this.scale > q.min && (helped || (this.stuck = (this.stuck || 0) + 1) < 3)) { this.scale = Math.max(q.min, this.scale * clamp(Math.sqrt(goal * .99 / ms), .65, .92)); this.resize(); }
      else if (C.save.opt.quality === 'auto' && this.shed < 3) { this.shed++; this.was = 0; this.stuck = 0; if (this.shed === 1) this.q = { ...q, direct: true }; if (this.shed === 2) { this.env.sun.castShadow = false; this.fx.alwaysBlob = true; } if (this.shed === 3) this.q = { ...this.q, view: Math.min(q.view, 480) }; }
      else if (Phone.phone.on && C.save.opt.quality === 'auto' && this.qName !== 'light') { C.save.opt.phone = this.qName === 'low' ? 'light' : 'low'; C.store(); this.lower = true; } // too much for this phone: the next race is drawn more simply
    } else { this.was = 0; if (this.calm > 9 && ms < goal * 1.032 && this.scale < 1 && (this.raised = this.raised || 0) < 4) { this.raised++; this.calm = 0; this.scale = Math.min(1, this.scale * 1.15); this.resize(); } }
  }
  tick(dt) {
    In.pollMenu(); if (this.ui.screen === 'how') this.ui.check(); if (this.ui.screen === 'options') this.ui.optFps(); this.time += dt; uniforms.time.value = this.time; if (this.queue.length) this.scenery.build(this.queue.shift());
    this.net.update(); if (this.ui.screen === 'lobby') this.ui.lobbyLive(); if (this.net.crew.s) this.ui.brLive();
    if (this.ev?.net && this.state === 'play' && !this.hold && this.countT <= 0 && !this.finished) { const t = (performance.now() - this.goReal) / 1000; if (t - this.st.time > .3) this.st.time = t; } // a race with friends runs on real time, also for a slow computer
    if (this.tableChanged && this.ui.screen === 'results' && this.ev?.net) { this.tableChanged = false; this.standings(this.result); this.ui.results(this.result); }
    if (this.state === 'load') return; let f;
    if (this.showing) f = this.showcase(dt);
    else {
      if (!this.paused) {
        if (this.state === 'play' && !this.finished && !this.demo) { In.read(this.me.sim.input); { const S = this.me.sim, I = S.input; if (S.free && S.mode === 'ground') I.steer = Math.sign(I.steer) * Math.abs(I.steer) ** 1.3; } /* a slightly pushed stick only corrects the line */ if (this.menu) Object.assign(this.me.sim.input, newInput()); this.ev.tutor?.mute(this.me.sim.input); }
        this.acc += dt; while (this.acc >= STEP) { this.fixed(STEP); this.acc -= STEP; const I = this.me?.sim.input; if (I && this.state === 'play') I.shove = I.fire = I.reset = false; }
        const lead = this.state === 'play' ? this.me : this.racers[0]; if (!lead) return; const a = this.acc / STEP;
        this.racers.forEach((r, i) => { // draw between physics steps so high refresh rates stay smooth
          const S = r.sim; v.copy(S.pos); pq.copy(S.q); r.keep = r.keep || new THREE.Vector3(); r.keep.copy(S.pos); if (r.pp.distanceTo(S.pos) < 4) { S.pos.lerpVectors(r.pp, r.keep, a); S.q.slerpQuaternions(r.pq, pq, a); }
          const far = S.pos.distanceTo(this.cam.position); let nearby = r === lead || r.out ? !r.out : (far > 2.4 && far < (this.q.lite ? 80 : 160));
          // A rival right against the lens would hide the run
          if (nearby && r !== lead && this.state === 'play') { // a rival between the camera and the player turns see-through
            const c = v.copy(lead.view || lead.sim.pos).sub(this.cam.position), t = w.copy(S.pos).sub(this.cam.position).dot(c) / Math.max(1, c.lengthSq()), side = w.addScaledVector(c, -t).length();
            r.see = damp(r.see ?? 1, t > 0 && t < .9 ? lerp(.12, 1, smooth(.7, 1.7, side)) : 1, 12, dt); if (r.ghost) r.see = Math.min(.55, r.see) * smooth(1.2, 5, S.pos.distanceTo(lead.sim.pos)); r.model.fade(r.see); if (this.q.lite && r.see < .5 && !r.ghost) nearby = false;
          }
          r.model.group.visible = nearby; r.model.scarf.visible = nearby; if (nearby) { r.model.update(S, dt); r.model.setGlow(r.ghost ? '#2f9bff' : S.det > 0 ? '#19f0c8' : '#ff6a1f', r.ghost ? .9 : S.od > 0 || S.rule === 'press' && S.meter > .999 ? .35 + .2 * Math.sin(this.time * 14) : 0); this.fx.updateRider(i, S, r.model, dt, r === lead); }
          r.view = r.view || new THREE.Vector3(); r.view.copy(S.pos); this.react(r, i); if (r === lead) this.camera(S, r.view, dt); S.pos.copy(r.keep); S.q.copy(pq);
        });
        const S = lead.sim; f = { s: S.s, pos: lead.view };
        if (this.powers || this.arsenal) this.powerView.update(this.powers || this.arsenal, this.fx, this.time); if (this.mode) this.modeView.update(this, this.fx, this.time); if (this.items) { this.itemView.update(this.items, this.fx, this.time); this.itemLook(S, dt); } this.rivals?.draw(this.cam);
        if (this.slide) this.slide.update(this.slideS, this.time, this.fx);
        if (this.state === 'attract') this.lazy(S.s);
        const zone = M.zoneAt(S.s); if (this.state === 'play') { if (this.ev.type === 'school' && this.schemeWas !== In.scheme()) { this.schemeWas = In.scheme(); this.ui.lesson(this.lesson); } this.audio.play(zone.id); const K = C.save.seen; if (!K.steer && Math.abs(S.lean) > .6) { this.turned = (this.turned || 0) + dt; if (this.turned > 1) { K.steer = 1; this.ui.untip('steer'); } } if (!K.slash && K.drift && S.slide > .6 && S.input.pitch < -.4) { K.slash = 1; this.ui.untip('slash'); } if (!K.airsteer && S.mode === 'air' && S.input.drift && Math.abs(S.input.steer) > .4) { K.airsteer = 1; this.ui.untip('airsteer'); } if (!K.boost && S.boosting && !S.od) { K.boost = 1; this.ui.untip('boost'); } this.tips(S); if (this.powers) this.ui.power(S, this.powers, this.me.kit); if (this.arsenal) this.ui.arms(this.me, this.arsenal); if (this.mode) this.ui.board(this.finished ? this.endBoard ||= ended(this, this.mode.board()) : this.mode.board()); const wh = clamp(S.blind / 1.1) * .84; if (this.whiteO !== wh) { this.whiteO = wh; $('#white').style.opacity = wh; } this.ui.threat(this.rivals?.threat || this.powers?.threat || this.items?.threat || this.arsenal?.threat); this.ui.hud(S, this.ev, this.st, this.racers, dt); if (zone.id === 'neon' && Math.random() < dt * .22) this.fx.firework(S.s + 260); }
        const sec = M.sectionAt(S.s); this.audio.ride(this.state === 'play' ? S : null, sec.tunnel || !!S.under, sec.stadium || sec.hill || sec.fair || sec.name === 'Megawatt Pipe' ? 1 : sec.town ? .45 : 0, this.slide ? clamp(1 - this.st.gap / 160) : 0);
        this.fx.update(dt, this.cam, this.env, S, this.time, this.state === 'play'); if (this.grooves) this.grooves.update(this.renderer, this.racers, S.pos);
      }
    }
    if (f) { this.focus = f; } if (!this.focus) return; const F = this.focus; if (this.showing) this.fx.update(dt, this.cam, this.env, this.showing.S, this.time, false);
    this.env.update(F.s, F.pos, this.cam, this.time); uniforms.night.value = this.env.night; this.scenery.show(F.s, 130, this.q.view, this.cam); if (this.scenery.city) this.current(); this.scenery.city?.tick(this.time, (this.cam.userData.pxh || innerHeight) / 2 / Math.tan(this.cam.fov * Math.PI / 360), this.env.fog.density); this.env.far.visible = !M.course.city; this.flash = Math.max(0, this.flash - dt * 1.6);
    if (this.final) { this.final.uniforms.flash.value = this.flash * .5; }
  }
  /** Blackout: the light comes back as the first rider gets there, a little ahead of them. */
  current() {
    const dark = this.ev?.id === 'x-race' && this.state === 'play'; if (!dark) { power.value.set(0, 1, 0, 0); this.lead = 0; return; }
    let at = -1e9; for (const r of this.racers) if (r.sim.s < 1e6) at = Math.max(at, -r.sim.pos.z); at += this.countT > 0 ? -60 : 130; if (this.finished) at += 900;
    if (!this.lead || this.lead > at + 900) this.lead = -this.racers[0].sim.pos.z - 60; this.lead = Math.max(this.lead, Math.min(at, this.lead + 2.2)); power.value.set(this.lead, 0, 0, 0);
  }
  draw() { if (this.q.direct) { this.renderer.setRenderTarget(null); this.renderer.render(this.scene, this.cam); } else this.composer.render(); }
}
const gg = {};
const game = new Game(); window.game = game;
Phone.start().then(() => game.boot()).catch(e => { console.error(e); $('#loadmsg').textContent = 'This browser could not start the 3D view. Try a current Chrome, Edge or Firefox with hardware acceleration on.'; });
