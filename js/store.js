// Saves rooms. Uses Firebase when config.js is filled in, otherwise this phone's own storage.
import { firebaseConfig } from '../config.js?v=myajdxl7';

const LETTERS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const random = n => Array.from(crypto.getRandomValues(new Uint8Array(n)), b => LETTERS[b % 32]).join('');
export const newId = () => Date.now().toString(36).padStart(9, '0') + random(4).toLowerCase();
export const live = !!firebaseConfig;

export const disk = {
  get(k, d = null) { try { return JSON.parse(localStorage.getItem('mj:' + k)) ?? d; } catch { return d; } },
  set(k, v) { try { localStorage.setItem('mj:' + k, JSON.stringify(v)); return true; } catch { return false; } },
  del(k) { try { localStorage.removeItem('mj:' + k); } catch { /* nothing saved */ } },
};

let fb, db, uid;
async function connect() {
  if (uid) return;
  fb ||= await import('./firebase.js?v=myajdxl7');
  if (!db) { const app = fb.initializeApp(firebaseConfig); db = fb.getDatabase(app); }
  uid = (await fb.signInAnonymously(fb.getAuth())).user.uid;
}
const at = p => fb.ref(db, p);

function remember(code, extra) {
  const rooms = disk.get('rooms', {});
  rooms[code] = { ...rooms[code], ...extra, seen: Date.now() };
  disk.set('rooms', rooms);
}
export const knownRooms = () => Object.entries(disk.get('rooms', {})).map(([code, r]) => ({ code, ...r })).sort((a, b) => b.seen - a.seen);
export const leaderKey = code => disk.get('rooms', {})[code]?.key;
export function forget(code) { const r = disk.get('rooms', {}); delete r[code]; disk.set('rooms', r); if (!live) disk.del('room:' + code); }

export async function createRoom(night) {
  const key = random(24), room = { created: Date.now(), nights: { [newId()]: night } };
  let code = random(6);
  if (live) {
    await connect();
    try { await fb.set(at(`keys/${code}`), key); }
    catch { code = random(6); await fb.set(at(`keys/${code}`), key); } // that code was taken
    await fb.set(at(`claims/${code}/${uid}`), key);
    await fb.set(at(`rooms/${code}`), room);
  } else if (!disk.set('room:' + code, room)) throw new Error('This browser is blocking saved data. Turn off private browsing and try again.');
  remember(code, { key, names: night.players.join(', ') });
  return code;
}

// Firebase stores lists as numbered entries. Make sure they always come back as lists.
function lists(v) {
  if (!v || typeof v !== 'object') return v;
  const keys = Object.keys(v), out = Object.fromEntries(keys.map(k => [k, lists(v[k])]));
  return keys.length && keys.every((k, i) => k === String(i)) ? Object.values(out) : out;
}

/** Calls onChange({ room, leader, online }) now and after every change. Returns a stop function. */
export async function openRoom(code, key, onChange) {
  key ||= leaderKey(code);
  const state = { room: undefined, leader: false, online: true };
  const seen = room => {
    state.room = room;
    if (room) remember(code, { ...(state.leader ? { key } : {}), names: latestNames(room) });
    onChange({ ...state });
  };
  if (!live) {
    state.leader = true;
    const load = () => seen(disk.get('room:' + code));
    const other = e => e.key === 'mj:room:' + code && load();
    addEventListener('storage', other); addEventListener('mj-local', load); load();
    return () => { removeEventListener('storage', other); removeEventListener('mj-local', load); };
  }
  await connect();
  if (key) state.leader = await fb.set(at(`claims/${code}/${uid}`), key).then(() => true, () => false);
  const stops = [
    fb.onValue(at(`rooms/${code}`), s => seen(lists(s.val()))),
    fb.onValue(at('.info/connected'), s => { state.online = !!s.val(); if (state.room !== undefined) onChange({ ...state }); }),
  ];
  return () => stops.forEach(f => f());
}
const latestNames = room => { const n = room.nights || {}; return (n[Object.keys(n).sort().pop()]?.players || []).join(', '); };

/** Saves (or with null, deletes) one part of a room. */
export function save(code, path, value) {
  if (live) return fb.set(at(`rooms/${code}/${path}`), value);
  const room = disk.get('room:' + code); let o = room; const parts = path.split('/'), last = parts.pop();
  for (const p of parts) o = o[p] ||= {};
  if (value === null) delete o[last]; else o[last] = value;
  if (!disk.set('room:' + code, room)) return Promise.reject(new Error('This phone is out of storage.'));
  dispatchEvent(new Event('mj-local'));
  return Promise.resolve();
}
