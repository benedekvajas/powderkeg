// The way round for players whose networks do not let them connect directly: a free public message server (MQTT over a web socket) passes notes on to everybody in the room.
// It only ever sees sealed notes: topic and key come from the room code. It drops whatever comes faster than ten a second, so nobody sends faster than RATE.
const SERVER = 'wss://broker.emqx.io:8084/mqtt', RATE = 112, HELLO = 4000, PING = 25000, BIG = 24000;
const enc = new TextEncoder(), dec = new TextDecoder(), str = s => { const b = enc.encode(s); return [b.length >> 8, b.length & 255, ...b]; };
/** One MQTT 3.1.1 packet. */
function packet(head, ...parts) {
  let n = parts.reduce((a, p) => a + p.length, 0); const len = []; do { let x = n % 128; n = Math.floor(n / 128); if (n) x |= 128; len.push(x); } while (n);
  const o = new Uint8Array(1 + len.length + parts.reduce((a, p) => a + p.length, 0)); o[0] = head; o.set(len, 1); let i = 1 + len.length; for (const p of parts) { o.set(p, i); i += p.length; } return o;
}

/** code: the room. note(): what to send now, or null. onNote(o): somebody else's. url: another server than the public one (used by the tests). */
export async function openRelay(code, id, { note, onNote, url = SERVER }) {
  const base = await crypto.subtle.importKey('raw', enc.encode('powderkeg ' + code), 'PBKDF2', false, ['deriveBits']), bits = new Uint8Array(await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: enc.encode('powderkeg-relay-1'), iterations: 150000 }, base, 384));
  const key = await crypto.subtle.importKey('raw', bits.slice(0, 32), 'AES-GCM', false, ['encrypt', 'decrypt']), topic = 'powderkeg/' + Array.from(bits.slice(32), x => x.toString(16).padStart(2, '0')).join('');
  const seal = async o => { const iv = crypto.getRandomValues(new Uint8Array(12)), c = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, enc.encode(JSON.stringify(o)))), b = new Uint8Array(12 + c.length); b.set(iv); b.set(c, 12); return b; };
  const bye = await seal({ id, bye: 1 }); let ws = null, up = false, shut = false, wait = 1000, buf = new Uint8Array(0), sent = 0, ping = 0, due = false, busy = false, timer = 0;
  const put = b => { if (up && ws.readyState === 1) ws.send(packet(0x30, str(topic), b)); };
  const read = async b => { try { const o = JSON.parse(dec.decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: b.slice(0, 12) }, key, b.slice(12)))); if (!shut && o && typeof o.id === 'string' && o.id !== id && o.id.length < 100) onNote(o); } catch { /* not one of ours */ } };
  const take = e => {
    const a = new Uint8Array(e.data), j = new Uint8Array(buf.length + a.length); j.set(buf); j.set(a, buf.length); buf = j;
    for (;;) {
      let n = 0, m = 1, i = 1, x = 128; while (x & 128) { if (i >= buf.length) return; if (i > 4) return ws.close(); x = buf[i++]; n += (x & 127) * m; m *= 128; } if (buf.length < i + n) return;
      const type = buf[0] >> 4, b = buf.slice(i, i + n); buf = buf.slice(i + n);
      if (type === 2) { if (b[1]) return ws.close(); ws.send(packet(0x82, [0, 1], str(topic), [0])); } // let in: listen to the room
      if (type === 9) { up = true; wait = 1000; sent = 0; send(true); }
      if (type === 3 && n < BIG) read(b.slice(2 + (b[0] << 8 | b[1])));
    }
  };
  const open = () => { if (shut) return; buf = new Uint8Array(0); try { ws = new WebSocket(url, 'mqtt'); } catch { return; } ws.binaryType = 'arraybuffer'; ws.onopen = () => ws.send(packet(0x10, str('MQTT'), [4, 2, 0, 60], str('pk' + Array.from(crypto.getRandomValues(new Uint8Array(9)), x => x.toString(36)).join('').slice(0, 16)))); ws.onmessage = take; ws.onclose = () => { up = false; if (!shut) { setTimeout(open, wait); wait = Math.min(30000, wait * 2); } }; };
  /** Sends the newest state, at most every RATE ms. Without anybody who needs it, only a hello now and then. */
  const send = async (now = false) => {
    if (!up || shut) return; if (busy) { due ||= now; return; } const t = performance.now(), left = sent + RATE - t; if (left > 0) { due ||= now; if (now && !timer) timer = setTimeout(() => { timer = 0; send(true); }, left); return; } if (!now && t - sent < HELLO) return;
    busy = true; due = false; sent = t; try { put(await seal(note())); } finally { busy = false; } if (due) send(true);
  };
  const beat = setInterval(() => { const t = performance.now(); if (up && t - ping > PING) { ping = t; ws.send(packet(0xC0)); } send(); }, 1000), gone = () => put(bye); addEventListener('pagehide', gone); open();
  return { send: () => send(true), get up() { return up; }, close() { if (shut) return; put(bye); shut = true; clearInterval(beat); clearTimeout(timer); removeEventListener('pagehide', gone); const w = ws; setTimeout(() => w?.close(), 200); } };
}
