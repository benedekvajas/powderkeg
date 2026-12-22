// Racing friends without Claude: players connect straight to each other (WebRTC). Free public relays only introduce them, by a hash of the room code.
// Looks to net.js exactly like the page host's "room": peers(), onPeers(), presence(). Used by the website version only.
import { joinRoom } from '../vendor/trystero.js';

const ABC = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'; // nothing that looks like something else
export const newCode = () => Array.from(crypto.getRandomValues(new Uint32Array(6)), x => ABC[x % ABC.length]).join('');
export const cleanCode = s => String(s ?? '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6);
const BIG = 24000; // no honest message comes near this many bytes

/** relays: own introduction servers instead of the public ones, separated by spaces (used by the tests). */
export async function openRoom(code, relays, onTrouble) {
  const room = joinRoom({ appId: 'powderkeg-snowboarding-item-race', password: 'pk-' + code, identity: 'none', maxUsers: 8, relayConfig: { ...(relays ? { urls: relays.split(/\s+/) } : { redundancy: 6 }), warnOnRelayFailure: false } }, 'race-' + code);
  const say = room.makeAction('pk'), others = new Map(); let mine = {}, seq = 0, shut = false; const { peerId } = await room.getSelf();
  // Only the newest state matters: while a message to someone is still on its way, later ones wait and are merged into one
  const send = async (id, o) => { if (shut || o.busy || o.sent === seq) return; o.busy = true; const n = seq; try { await say.send({ n, o: mine }, { target: id }); o.sent = n; } catch { o.sent = -1; await new Promise(r => setTimeout(r, 250)); } o.busy = false; if (others.get(id) === o) send(id, o); };
  room.onPeerJoin(({ peerId: id }) => { const o = { presence: {}, n: -1, sent: -1, busy: false }; others.set(id, o); send(id, o); });
  room.onPeerLeave(({ peerId: id }) => others.delete(id));
  say.onReceive(({ byteLength }) => byteLength < BIG);
  say.onMessage((m, { peerId: id }) => { const p = others.get(id); if (!p || !m || typeof m !== 'object' || !(m.n > p.n) || !m.o || typeof m.o !== 'object') return; p.n = m.n; p.presence = m.o; });
  room.onError(e => onTrouble(e.code));
  return {
    peers: () => [{ peer: peerId, sameTab: true, kind: 'viewer', presence: mine }, ...[...others].map(([k, o]) => ({ peer: k, sameTab: false, kind: 'viewer', presence: o.presence }))],
    onPeers: () => () => {},
    async presence(p) { mine = { ...mine, ...p }; for (const k in mine) if (mine[k] === null) delete mine[k]; seq++; for (const [id, o] of others) send(id, o); },
    async close() { shut = true; await room.leave().catch(() => {}); },
  };
}
