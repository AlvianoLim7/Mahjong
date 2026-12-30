// Passes messages between the host and friends through public relays (MQTT 3.1.1 over WebSocket).
// Each friend's messages are locked with a key only that friend and the host have,
// so nobody else, relays and other players included, can read a hand.
import { RELAYS } from './relays.js?v=myamaxar';

const enc = new TextEncoder(), dec = new TextDecoder();
const LETTERS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
export const newCode = () => Array.from(crypto.getRandomValues(new Uint8Array(8)), b => LETTERS[b % 32]).join('');
export const cleanCode = s => String(s).toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 8);
export const showCode = c => c.slice(0, 4) + '-' + c.slice(4);
const b64 = u => { let s = ''; new Uint8Array(u).forEach(b => { s += String.fromCharCode(b); }); return btoa(s); };
const un64 = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));
const hex = u => Array.from(new Uint8Array(u), b => b.toString(16).padStart(2, '0')).join('');

// ---------- Relay connection ----------
const str = s => { const b = enc.encode(s); return [b.length >> 8, b.length & 255, ...b]; };
function packet(head, body) {
  const len = []; let n = body.length;
  do { let d = n % 128; n = n >> 7; if (n) d |= 128; len.push(d); } while (n);
  const out = new Uint8Array(1 + len.length + body.length);
  out.set([head, ...len]); out.set(body, 1 + len.length);
  return out;
}
class Relay {
  constructor(url, topics, onMessage, onChange) { Object.assign(this, { url, topics, onMessage, onChange, up: false, wait: 1000 }); this.open(); }
  open() {
    if (this.closed) return;
    let ws; try { ws = new WebSocket(this.url, 'mqtt'); } catch { return; }
    this.ws = ws; ws.binaryType = 'arraybuffer'; let buf = new Uint8Array(0);
    const slow = setTimeout(() => !this.up && ws.close(), 10000);
    ws.onopen = () => ws.send(packet(0x10, [...str('MQTT'), 4, 2, 0, 50, ...str('tt' + hex(crypto.getRandomValues(new Uint8Array(9))))]));
    ws.onmessage = e => {
      const more = new Uint8Array(e.data), all = new Uint8Array(buf.length + more.length);
      all.set(buf); all.set(more, buf.length); buf = all;
      for (;;) {
        let n = 0, shift = 0, i = 1, b;
        do { if (i >= buf.length) return; b = buf[i++]; n |= (b & 127) << shift; shift += 7; } while (b & 128 && i < 5);
        if (buf.length < i + n) return;
        this.packet(buf[0] >> 4, buf.slice(i, i + n), buf[0]); buf = buf.slice(i + n);
      }
    };
    ws.onclose = () => { clearTimeout(slow); clearInterval(this.ping); this.up = false; this.onChange(); if (!this.closed) { setTimeout(() => this.open(), this.wait); this.wait = Math.min(this.wait * 2, 20000); } };
    ws.onerror = () => {};
  }
  packet(type, body, head) {
    if (type === 2) {
      if (body[1]) return this.ws.close();
      this.up = true; this.wait = 1000;
      this.ws.send(packet(0x82, [0, 1, ...this.topics.flatMap(t => [...str(t), 0])]));
      this.ping = setInterval(() => this.ws.readyState === 1 && this.ws.send(packet(0xc0, [])), 25000);
    } else if (type === 9) this.onChange();
    else if (type === 3) { const n = body[0] << 8 | body[1]; this.onMessage(dec.decode(body.slice(2, 2 + n)), dec.decode(body.slice(2 + n + (head & 6 ? 2 : 0)))); }
  }
  send(topic, text) { if (this.up && this.ws.readyState === 1) this.ws.send(packet(0x30, new Uint8Array([...str(topic), ...enc.encode(text)]))); }
  close() { this.closed = true; this.ws?.close(); }
}
class Bus {
  constructor(topics, onMessage, onChange) {
    this.seen = new Set();
    this.relays = RELAYS.map(u => new Relay(u, topics, (t, text) => {
      if (text.length > 60000 || this.seen.has(text)) return; // the same message arrives once per relay
      this.seen.add(text); if (this.seen.size > 500) this.seen.delete(this.seen.values().next().value);
      let m; try { m = JSON.parse(text); } catch { return; }
      onMessage(t, m);
    }, () => onChange(this.up())));
  }
  up() { return this.relays.filter(r => r.up).length; }
  send(topic, m) { const text = JSON.stringify(m); this.relays.forEach(r => r.send(topic, text)); }
  close() { this.relays.forEach(r => r.close()); }
}

// ---------- Locks ----------
const lock = async (key, data) => {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  return { i: b64(iv), c: b64(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, enc.encode(JSON.stringify(data)))) };
};
const unlock = async (key, m) => JSON.parse(dec.decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: un64(m.i) }, key, un64(m.c))));
async function roomKeys(code) {
  const base = await crypto.subtle.importKey('raw', enc.encode(code), 'PBKDF2', false, ['deriveBits']);
  const bits = new Uint8Array(await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: enc.encode('tile-tally-play-1'), iterations: 150000 }, base, 512));
  return { topic: 'tt1/' + hex(bits.slice(0, 16)), key: await crypto.subtle.importKey('raw', bits.slice(32), 'AES-GCM', false, ['encrypt', 'decrypt']) };
}
const CURVE = { name: 'ECDH', namedCurve: 'P-256' };
export async function newIdentity() {
  const k = await crypto.subtle.generateKey(CURVE, true, ['deriveKey']);
  return { priv: await crypto.subtle.exportKey('jwk', k.privateKey), pub: b64(await crypto.subtle.exportKey('raw', k.publicKey)) };
}
const pairKey = async (me, theirPub) => crypto.subtle.deriveKey(
  { ...CURVE, public: await crypto.subtle.importKey('raw', un64(theirPub), CURVE, false, []) },
  await crypto.subtle.importKey('jwk', me.priv, CURVE, false, ['deriveKey']), { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
const idOf = async pub => hex(await crypto.subtle.digest('SHA-256', un64(pub))).slice(0, 24);

/** The host. onMessage(friendId, data), and send(friendId, data) back. */
export async function host(code, me, { onMessage, onChange }) {
  const { topic, key } = await roomKeys(code), friends = new Map();
  const bus = new Bus([topic + '/h'], async (t, m) => {
    try {
      const k = friends.get(m.p)?.key || await pairKey(me, m.p), data = await unlock(k, m), id = await idOf(m.p);
      if (friends.size > 40 && !friends.has(m.p)) return;
      friends.set(m.p, { key: k, id });
      onMessage(id, data);
    } catch { /* not for us */ }
  }, onChange);
  const beacon = async () => bus.up() && bus.send(topic + '/b', await lock(key, { pub: me.pub }));
  const timer = setInterval(beacon, 3000);
  return {
    async send(id, data) { for (const f of friends.values()) if (f.id === id) bus.send(`${topic}/g/${id}`, await lock(f.key, data)); },
    close() { clearInterval(timer); bus.close(); },
  };
}
/** A friend. onHost() fires every time the host shows a sign of life. */
export async function join(code, me, { onMessage, onHost, onChange }) {
  const { topic, key } = await roomKeys(code), id = await idOf(me.pub); let hostPub, k;
  const bus = new Bus([topic + '/b', `${topic}/g/${id}`], async (t, m) => {
    try {
      if (t.endsWith('/b')) {
        const { pub } = await unlock(key, m), first = !k;
        if (pub !== hostPub) { const next = await pairKey(me, pub); hostPub = pub; k = next; }
        onHost(first);
      } else if (k) { const data = await unlock(k, m); onHost(false); onMessage(data); }
    } catch { /* not for us */ }
  }, onChange);
  return { async send(data) { if (k) bus.send(topic + '/h', { p: me.pub, ...await lock(k, data) }); }, close() { bus.close(); } };
}
