// Racing friends without Claude: players connect straight to each other (WebRTC). Free public relays only introduce them, by a hash of the room code.
// Where a network does not allow that, relay.js passes the same messages on. Every message has a number, so it does not matter which way the newest one came.
// Looks to net.js exactly like the page host's "room": peers(), onPeers(), presence(). Used by the website version only.
import { joinRoom } from '../vendor/trystero.js';
import { openRelay } from './relay.js';

const ABC = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'; // nothing that looks like something else
export const newCode = () => Array.from(crypto.getRandomValues(new Uint32Array(6)), x => ABC[x % ABC.length]).join('');
export const cleanCode = s => String(s ?? '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6);
const BIG = 24000, LOST = 20000, MOST = 7; // no honest message comes near this many bytes. ms without a word over the way round until somebody counts as gone. Others in a room

/** own: servers to use instead of the public ones, separated by spaces: introduction servers, and mqtt=ws://... for the way round (used by the tests). */
export async function openRoom(code, own, onTrouble) {
  const list = own ? own.split(/\s+/) : [], relays = list.filter(x => /^wss?:/.test(x)), mqtt = list.find(x => x.startsWith('mqtt='))?.slice(5), stun = list.filter(x => /^stun:/.test(x));
  // trickleIce false: every offer already says how to be reached. Sent one by one, the library loses what comes right behind an offer, and two ordinary home routers never find each other (nat/nat.sh shows it)
  const room = joinRoom({ appId: 'powderkeg-snowboarding-item-race', password: 'pk-' + code, identity: 'none', trickleIce: false, maxUsers: MOST + 1, ...(stun.length ? { rtcConfig: { iceServers: [{ urls: stun }] } } : {}), relayConfig: { ...(relays.length ? { urls: relays } : { redundancy: 6 }), warnOnRelayFailure: false } }, 'race-' + code);
  const say = room.makeAction('pk'), others = new Map(); let mine = {}, seq = 0, shut = false; const { peerId } = await room.getSelf(), now = () => performance.now();
  // near: there is a direct connection. at: when they were last heard over the way round. hears: they have a direct connection to us
  const get = id => { let o = others.get(id); if (!o && others.size < MOST) others.set(id, o = { presence: {}, n: -1, sent: -1, busy: false, near: false, at: 0, hears: false, since: now() }); return o; };
  const news = (o, m) => { if (!(m.n > o.n) || !m.o || typeof m.o !== 'object') return; o.n = m.n; o.presence = m.o; };
  // Only the newest state matters: while a message to someone is still on its way, later ones wait and are merged into one
  const send = async (id, o) => { if (shut || !o.near || o.busy || o.sent === seq) return; o.busy = true; const n = seq; try { await say.send({ n, o: mine }, { target: id }); o.sent = n; } catch { o.sent = -1; await new Promise(r => setTimeout(r, 250)); } o.busy = false; if (others.get(id) === o) send(id, o); };
  room.onPeerJoin(({ peerId: id }) => { const o = get(id); if (!o) return; o.near = true; o.sent = -1; send(id, o); });
  room.onPeerLeave(({ peerId: id }) => { const o = others.get(id); if (!o) return; o.near = false; if (now() - o.at > LOST) others.delete(id); });
  say.onReceive(({ byteLength }) => byteLength < BIG);
  say.onMessage((m, { peerId: id }) => { const o = others.get(id); if (o && m && typeof m === 'object') news(o, m); });
  room.onError(e => onTrouble(e.code));
  const far = () => { let n = false; for (const [id, o] of others) { if (!o.near && now() - o.at > LOST) others.delete(id); else if (o.at && now() - o.at < LOST && !(o.near && o.hears)) n = true; } return n; }; // does anybody need the way round?
  const relay = own && !mqtt ? { send() {}, close() {}, up: false } : await openRelay(code, peerId, {
    url: mqtt, note: () => ({ id: peerId, n: seq, o: mine, d: [...others].filter(([, o]) => o.near).map(([id]) => id) }),
    onNote: m => { if (m.bye) { const o = others.get(m.id); if (o && !o.near) others.delete(m.id); return; } const known = others.has(m.id), o = get(m.id); if (!o) return; o.at = now(); o.hears = Array.isArray(m.d) && m.d.includes(peerId); news(o, m); if (!known) relay.send(); },
  }).catch(e => { console.warn(e); return { send() {}, close() {}, up: false }; });
  return {
    peers: () => [{ peer: peerId, sameTab: true, kind: 'viewer', presence: mine }, ...[...others].map(([k, o]) => ({ peer: k, sameTab: false, kind: 'viewer', presence: o.presence }))],
    onPeers: () => () => {},
    get up() { return relay.up; },
    /** Is this player only reached over the way round? long: and not just because the direct connection needs a few seconds. */
    far: (id, long) => { const o = others.get(id); return !!o && !(o.near && (o.hears || !o.at)) && !(long && now() - o.since < 20000); },
    async presence(p) { mine = { ...mine, ...p }; for (const k in mine) if (mine[k] === null) delete mine[k]; seq++; for (const [id, o] of others) send(id, o); if (far()) relay.send(); },
    async close() { shut = true; relay.close(); await room.leave().catch(() => {}); },
  };
}
