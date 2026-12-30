import * as E from './engine.js?v=myamaxar';
import { decide, advise } from './bot.js?v=myamaxar';
import * as sound from './sound.js?v=myamaxar';
import { ideas } from './plan.js?v=myamaxar';
import { SAY, FACES, THROW, GROUPS, moodOf, known } from './emotes.js?v=myamaxar';
import { morph } from './morph.js?v=myamaxar';
import { portrait, robot, COUNT } from './people.js?v=myamaxar';
import { hurl } from './throw.js?v=myamaxar';
import * as net from './net.js?v=myamaxar';
import { tile, hand, face, showNumbers } from '../js/tiles.js?v=myamaxar';
import { FAN, WINDS, WIND_NAMES, DEFAULT_RULES, tileName, sortTiles, tableValue } from '../js/scoring.js?v=myamaxar';

const app = document.getElementById('app'), toastEl = document.getElementById('toast');
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const fmt = n => (n < 0 ? '−' : '') + Math.abs(n).toLocaleString('en', { maximumFractionDigits: 2 });
const signed = n => (n > 0 ? '+' : '') + fmt(n);
const disk = {
  get(k) { try { return JSON.parse(localStorage.getItem('mjo:' + k)); } catch { return null; } },
  set(k, v) { try { localStorage.setItem('mjo:' + k, JSON.stringify(v)); } catch { /* private mode: refresh won't resume */ } },
  del(k) { try { localStorage.removeItem('mjo:' + k); } catch { /* nothing saved */ } },
};
const COMPUTERS = ['Bot 1', 'Bot 2', 'Bot 3'];
const asGuest = new URLSearchParams(location.search).has('guest'); // ?guest lets a second tab join on the same computer

// ---------- 3D table and sounds ----------
const feltEl = document.getElementById('felt');
const detail = () => disk.get('detail') ?? !matchMedia('(pointer: coarse)').matches; // tablets and phones start with the smooth look
const calm = () => { document.documentElement.classList.toggle('calm', !!disk.get('calm')); table3d?.setCalm(!!disk.get('calm')); };
let table3d = null, no3d = false, demo = null;
import('./scene.js?v=myamaxar').then(async m => { table3d = await m.createScene(feltEl); demo = m.demoView(); table3d.onCue(onCue); table3d.setDetail(detail()); calm(); table3d.ready(); stage(); })
  .catch(e => { console.warn('3D table is off', e); feltEl.innerHTML = ''; no3d = true; render(); });
// Deep colours that real sets come in: they stand out on green felt and never glare.
const BACKS = ['#1d7a74', '#7d2436', '#22437f', '#7c4a22', '#5a3673', '#3a4a5e', '#9a4527'];
let backNow = '';
function paintBacks() { // a new colour every round, the same for everyone at the table
  const v = S?.v; if (!v) return; const seed = [...String(S.lobby.code)].reduce((n, c) => (n * 31 + c.charCodeAt(0)) >>> 0, 7), hex = BACKS[(seed + v.handNo * 3) % BACKS.length];
  if (hex === backNow) return; if (table3d) backNow = hex; const dark = '#' + [1, 3, 5].map(i => Math.round(parseInt(hex.slice(i, i + 2), 16) * .6).toString(16).padStart(2, '0')).join('');
  document.documentElement.style.setProperty('--back', hex); document.documentElement.style.setProperty('--back-low', dark); table3d?.setBack(hex);
}
function stage() { // lay the 3D picture exactly under the part of the page that shows the table
  const el = app.querySelector('.stage'); feltEl.hidden = !el || !table3d; if (!table3d) paintBacks();
  if (!el || !table3d) return;
  const b = el.getBoundingClientRect();
  Object.assign(feltEl.style, { left: b.left + scrollX + 'px', top: b.top + scrollY + 'px', width: b.width + 'px', height: b.height + 'px' });
  paintBacks(); const v = S?.v || demo;
  if (stage.v !== v) { stage.v = v; const ms = table3d.update(v); if (ms) opening(v, ms); }
  table3d.resize(Math.round(b.width), Math.round(b.height), S?.v ? (b.width < 700 ? 74 : 58) : 0);
}
addEventListener('resize', () => stage());
// iPads only allow sound after a finger lifts, laptops already when it presses.
for (const k of ['pointerdown', 'pointerup', 'click', 'keydown']) addEventListener(k, () => { sound.unlock(); if (S?.v) sound.musicOn(true); }, { passive: true });
const CALLS = { pung: 'Pong!', chow: 'Chow!', kong: 'Kong!', win: 'Win!' };
function react(before, v) {
  if (!before) return sound.musicOn(true);
  if (before.tick === v.tick) return;
  if (v.stopped && !before.stopped) { ui = { ...ui, menu: false, sure: null, ideas: false, emotes: false, peek: false, board: true, cheered: true }; opened(); sound.play('win'); confetti(); return; }
  if (v.handNo !== before.handNo) { ui.peek = ui.board = ui.ideas = ui.emotes = false; table3d?.resetZoom(); if (!table3d) { sound.play('deal'); opening(v, 0); } return; }
  if (before.phase === 'arrange') { sound.play('go'); banner('Game on!'); return; }
  const e = v.event;
  if (CALLS[e?.type] && (before.event?.type !== e.type || before.event?.p !== e.p || v.phase === 'over')) {
    ui.call = { p: e.p, text: e.type === 'win' && v.result?.from == null ? 'Self-draw win!' : CALLS[e.type], big: e.type === 'win', until: Date.now() + 1700 }; setTimeout(render, 1750);
    sound.play(e.type === 'win' && e.p !== v.seat ? 'lose' : e.type);
    if (e.type === 'win') { sound.play('win'); if (e.p === v.seat) confetti(); }
  } else if (v.discards.length > before.discards.length) { sound.play('tile'); sound.sayTile(v.discards[v.discards.length - 1].t); }
  if (v.opt && !before.opt && v.phase === 'discard') { sound.play('draw'); sound.play('turn'); } else if (v.phase === 'claim' && v.opt) sound.play('turn');
}
const fxEl = document.getElementById('fx'), lessMotion = matchMedia('(prefers-reduced-motion: reduce)'), still = { get matches() { return lessMotion.matches || !!disk.get('calm'); } };
function show(html, ms) { const d = document.createElement('div'); d.innerHTML = html; const nodes = [...d.childNodes]; fxEl.append(...nodes); if (ms) setTimeout(() => nodes.forEach(n => n.remove()), ms); return nodes[0]; }
const banner = (text, cls = '') => show(`<b class="banner ${cls}">${esc(text)}</b>`, 1200);
function confetti() {
  if (!still.matches) show(Array.from({ length: 60 }, () => `<i style="left:${Math.random() * 100}%;background:hsl(${[42, 8, 165, 210, 330][Math.floor(Math.random() * 5)]} 85% 58%);animation-delay:${Math.random() * .8}s;animation-duration:${2 + Math.random() * 1.6}s;--x:${Math.random() * 160 - 80}px;--r:${Math.random() * 900}deg"></i>`).join(''), 4600);
}
// The start of a round: dice, then the deal. Buttons appear when it is done.
let openTimer;
function opening(v, ms) {
  if (still.matches) return;
  ui.opening = v.handNo; ui.shown = 0; clearTimeout(openTimer);
  if (ms) { openTimer = setTimeout(opened, 9000); return render(); } // the 3D table calls onCue below; this is only a safety net
  let k = 0; const next = () => { onCue('mine'); if (++k < 4) openTimer = setTimeout(next, 220); else openTimer = setTimeout(opened, 350); }; next();
}
const opened = () => { clearTimeout(openTimer); if (ui.opening != null) { ui.opening = null; render(); } };
function onCue(name) {
  if (name === 'done') return opened();
  if (name === 'sum') { const d = S?.v?.dice; return d && banner(`Dice: ${d.reduce((a, b) => a + b)}`, 'small'); }
  if (name === 'mine') { ui.shown = (ui.shown || 0) + 4; sound.play('hand4'); return render(); }
  sound.play(name);
}

// ---------- Reactions ----------
const faceOf = i => { const v = S?.v; if (!v) return null; return app.querySelector(`.plate.p${(i - v.seat + 4) % 4} .face`); };
function react2(from, e, to) { // draws a reaction that somebody sent
  if (disk.get('noemotes') || !S?.v || document.hidden) return;
  const a = faceOf(from)?.getBoundingClientRect(); if (!a?.width) return; const x = a.left + a.width / 2, side = x > innerWidth * .6 ? 'r' : x < innerWidth * .4 ? 'l' : 'c', low = a.top > innerHeight * .55;
  if (THROW[e]) {
    const target = faceOf(to); if (!target) return; hurl(e, faceOf(from), target, THROW[e][0], still.matches);
    if (to === S.v.seat) { navigator.vibrate?.(e === 'poke' ? [120, 60, 120] : 60); if (e === 'poke') banner(`${S.v.players[from].name} colek kamu!`, 'small'); }
    return;
  }
  const [icon, text] = SAY[e] || FACES[e], talk = !!SAY[e]; fxEl.querySelector(`[data-by="${from}"]`)?.remove();
  show(`<span class="bubble ${side} ${low ? 'low' : ''} ${talk ? 'talk' : 'mood'} m-${e}" data-by="${from}" style="left:${Math.min(innerWidth - 12, Math.max(12, side === 'l' ? a.left : side === 'r' ? a.right : x))}px;top:${low ? a.top - 10 : a.bottom + 10}px"><i>${icon}</i>${talk ? esc(text) : ''}</span>`, 2600);
  if (!sound.sayClip(e)) sound.play(talk ? ['lama', 'pop', 'cry', 'cool'][moodOf(e)] : e);
}
let emoteAt = 0;
function sendEmote(e, to) {
  if (!S?.v || Date.now() - emoteAt < 1000) return; emoteAt = Date.now();
  if (H) shout(0, e, to); else { guest.net?.send({ k: 'emote', e, to, rev: guest.rev }); react2(S.v.seat, e, to); }
}
function shout(from, e, to) { // host: pass a reaction on to everybody else
  if (!known(e) || !H?.G) return; to = THROW[e] ? to : null; if (to != null && (!(to >= 0 && to < 4) || to === from)) return;
  const s = H.seats[from]; if (Date.now() - (s.shoutAt || 0) < 900) return; s.shoutAt = Date.now();
  H.seats.forEach((x, i) => { if (x.id && i !== from) H.net?.send(x.id, { emote: { from, e, to } }); }); react2(from, e, to);
  if (to != null && to > 0 && !H.seats[to].id && from !== to && Math.random() < .75) setTimeout(() => { if (H?.G) shout(to, e === 'rose' ? 'love' : Math.random() < .5 ? 'mad' : ['tomato', 'sandal', 'tile', 'intip', 'panas'][Math.floor(Math.random() * 5)], from); }, 1700); // bots answer back
}

let H = null, guest = null; // H: this phone runs the game. guest: we joined someone else's.
let S = null, ui = {}, timers = [];  // S: what we may see { lobby, v, clockAt }
const every = (ms, f) => timers.push(setInterval(f, ms));

// ---------- Host ----------
const AWAY = 16000;
async function startHost(saved) {
  leave(); H = saved || { code: net.newCode(), ver: 2, rules: { ...DEFAULT_RULES, minFan: 1 }, limit: 60, rounds: 8, seats: [{ name: disk.get('name') || 'Host', pic: disk.get('pic') || 0 }, {}, {}, {}], G: null, rev: 1, me: ui.solo ? null : await net.newIdentity(), solo: ui.solo };
  if (H.ver !== 2) Object.assign(H, { ver: 2, G: null, rounds: 8 }); // a game saved by an older version can't continue
  H.seats.forEach(s => { s.seen = 0; });
  H.up = 0;
  if (!H.solo) {
    history.replaceState(null, '', '#' + H.code);
    H.net = await net.host(H.code, H.me, { onChange: n => { H.up = n; render(); }, onMessage: fromFriend });
    keepAwake();
  }
  every(500, hostTick); changed();
}
const seatName = i => H.seats[i].id || !i ? H.seats[i].name : COMPUTERS[i - 1];
const lobbyFor = i => ({ code: H.code, started: !!H.G, you: i, rules: H.rules, limit: H.limit, rounds: H.rounds, solo: H.solo,
  seats: H.seats.map((s, k) => ({ name: seatName(k), pic: s.pic || 0, computer: !!k && !s.id, away: !!s.id && Date.now() - s.seen > AWAY })) });
const packFor = i => ({ rev: H.rev, lobby: lobbyFor(i), v: H.G ? seen(i) : null, next: H.G?.phase === 'over' ? { ready: H.seats.map((s, k) => !!H.next?.[k]), left: H.nextAt ? Math.max(0, H.nextAt - Date.now()) : null } : null, left: H.deadline ? Math.max(0, H.deadline - Date.now()) : null });
// Working out tips takes a moment, so do it once per position.
let known3 = new Map(), knownKey = '';
function seen(i) {
  const G = H.G, key = [G.handNo, G.tick, G.phase, JSON.stringify(G.claims), JSON.stringify(G.ready), G.names.join()].join('|');
  if (key !== knownKey) { knownKey = key; known3 = new Map(); }
  if (!known3.has(i)) known3.set(i, { ...E.view(G, i), tip: !i || H.seats[i].id ? advise(G, i) : null });
  return known3.get(i);
}
function saveHost() { const { net: _, up, deadline, botAt, next, nextAt, ...rest } = H; disk.set(H.solo ? 'solo' : 'host', rest); }
function changed() {
  H.rev++;
  if (H.G) H.G.names = H.seats.map((_, i) => seatName(i));
  if (H.tick !== H.G?.tick) H.since = Date.now();
  if (H.tick !== H.G?.tick || !H.deadline) {
    H.tick = H.G?.tick;
    H.deadline = H.limit && H.G && H.G.phase !== 'over' && !H.solo ? Date.now() + (H.G.phase === 'arrange' ? Math.max(60, H.limit) : H.limit) * 1000 : null;
    H.botAt = Date.now() + (H.G?.phase === 'claim' ? 500 : 900);
  }
  saveHost(); H.seats.forEach((s, i) => { if (s.id) H.net?.send(s.id, packFor(i)); });
  receive(packFor(0));
}
function hostTick() {
  const away = H.seats.map(s => !!s.id && Date.now() - s.seen > AWAY).join();
  if (away !== H.away) { H.away = away; return changed(); }
  const G = H.G; if (!G) return;
  if (G.phase === 'over') { // next round: when everyone is ready, or 15 seconds after the first person is
    if (G.length && G.history.length >= G.length) return;
    const here = H.seats.map((s, i) => i).filter(i => !i || (H.seats[i].id && Date.now() - H.seats[i].seen < AWAY)), yes = here.filter(i => H.next?.[i]);
    if (yes.length && (yes.length === here.length || (H.nextAt && Date.now() > H.nextAt))) return deal();
    if (!yes.length && H.nextAt) { H.nextAt = null; return changed(); }
    if (yes.length && !H.nextAt) { H.nextAt = Date.now() + 15000; return changed(); }
    return;
  }
  if (G.phase === 'discard' && (!G.turn || H.seats[G.turn].id) && H.nagged !== G.tick && Date.now() - H.since > 22000) { // a bored bot
    H.nagged = G.tick; const bots = [1, 2, 3].filter(i => !H.seats[i].id); if (bots.length && Math.random() < .7) shout(bots[Math.floor(Math.random() * bots.length)], ['yawn', ...Object.keys(GROUPS[0][1])][Math.floor(Math.random() * 7)], null);
  }
  const late = H.deadline && Date.now() > H.deadline + 1500;
  if (Date.now() < H.botAt) return;
  for (let p = 0; p < 4; p++) {
    const s = H.seats[p], auto = late || (p && (!s.id || Date.now() - s.seen > AWAY));
    if (auto && E.options(G, p)) { E.act(G, p, decide(G, p)); H.botAt = Date.now() + 700; return changed(); }
  }
}
function fromFriend(id, m) {
  if (!H) return;
  let i = H.seats.findIndex(s => s.id === id);
  if (i < 0) {
    if (m.k !== 'hi') return;
    i = H.seats.findIndex((s, k) => k && !s.id);
    if (i < 0) return H.net.send(id, { full: true });
    let name = String(m.name || 'Friend').slice(0, 14).trim() || 'Friend';
    for (let n = 2; H.seats.some(s => s.name === name); n++) name = name.replace(/ \d$/, '') + ' ' + n;
    H.seats[i] = { id, name, pic: Math.abs(m.pic | 0) % COUNT, seen: Date.now() }; toast(`${name} joined`);
    return changed();
  }
  const s = H.seats[i]; s.seen = Date.now();
  if (m.k === 'bye') { H.seats[i] = {}; toast(`${s.name} left. The computer takes over.`); return changed(); }
  if (m.k === 'emote') { shout(i, m.e, m.to); return; }
  if (m.k === 'ready') { setReady(i, !!m.on, m.tick); }
  if (m.k === 'act' && H.G && m.tick === H.G.tick && E.act(H.G, i, m.a)) return changed();
  // Always answer, and take a step: browsers slow down timers in a background tab, but not messages.
  H.net.send(id, m.rev !== H.rev ? packFor(i) : { ok: true });
  hostTick();
}
const deal = () => {
  if (H.G?.phase === 'over' && H.G.length && H.G.history.length >= H.G.length) { H.G = null; if (H.usual) { H.rounds = H.usual; H.usual = 0; } } // that game is finished: start a new one
  H.G ||= E.newGame(H.seats.map((_, i) => seatName(i)), H.rules);
  H.G.rules = { ...H.rules, pay: 'discarder', sevenPairs: true }; H.G.length = H.rounds; H.next = {}; H.nextAt = null; E.startHand(H.G); H.deadline = null; changed();
};
function setReady(i, on, tick) { // before a round starts, and again before the next one. You can change your mind.
  const G = H.G; if (!G || tick !== G.tick) return;
  if (G.phase === 'arrange') { if (!!G.ready[i] !== on && E.act(G, i, { type: on ? 'ready' : 'unready' })) changed(); }
  else if (G.phase === 'over' && !!H.next?.[i] !== on) { H.next = { ...H.next, [i]: on }; changed(); hostTick(); }
}
const extend = () => { H.usual ||= H.rounds; H.rounds = H.G.length = H.G.history.length + 4; deal(); };
function endGame() { // stop here: everyone goes to the final scores
  const G = H?.G; if (!G) return; ui.menu = false; ui.sure = null;
  if (!G.history.length) { H.G = null; H.next = {}; return changed(); }
  E.stop(G); H.next = {}; H.nextAt = null; changed();
}

// ---------- Friend ----------
async function startGuest(code) {
  leave(); history.replaceState(null, '', location.pathname + location.search + '#' + code);
  if (!asGuest) disk.set('last', code); // so a refresh goes straight back to the seat
  let me = asGuest ? JSON.parse(sessionStorage.getItem('mjo:id') || 'null') : disk.get('id');
  if (!me) { me = await net.newIdentity(); if (asGuest) sessionStorage.setItem('mjo:id', JSON.stringify(me)); else disk.set('id', me); }
  const g = guest = { code, up: 0, heard: 0, since: Date.now(), rev: 0, pending: null };
  const hi = () => g.net.send({ k: 'hi', name: disk.get('name'), pic: disk.get('pic') || 0, rev: g.rev });
  render();
  g.net = await net.join(code, me, {
    onChange: n => { g.up = n; if (!S) render(); },
    onHost: first => { g.heard = Date.now(); if (g.gone) hostGone(); if (first) hi(); },
    onMessage: m => {
      if (guest !== g) return;
      if (m.ok) return;
      if (m.emote) return react2(m.emote.from, m.emote.e, m.emote.to);
      if (m.full) { g.full = true; return render(); }
      if (m.rev < g.rev) return;
      g.rev = m.rev; if (g.pending && (m.v?.tick !== g.pending.tick || !m.v.opt)) { g.pending = null; ui.sent = false; }
      receive(m);
    } });
  if (guest !== g) return g.net.close();
  every(2500, () => { if (!g.full) hi(); if (S || Date.now() - g.since > 12000) hostGone(); });
  every(1200, () => { if (g.pending) g.net.send(g.pending); if (g.want) { if (g.want.tick !== S?.v?.tick || amReady() === g.want.on) g.want = null; else g.net.send(g.want); } });
  keepAwake();
}
const hostGone = () => { const gone = Date.now() - guest.heard > 14000; if (gone !== !!guest.gone) { guest.gone = gone; render(); } };

// ---------- Shared ----------
function receive(m) {
  const before = S?.v, newly = !S; S = { ...m, clockAt: m.left == null ? null : Date.now() + m.left, nextAt: m.next?.left == null ? null : Date.now() + m.next.left };
  const v = S.v;
  if (!before || !v || before.tick !== v.tick) { ui.sel = null; ui.sent = false; }
  if (v?.opt && before?.tick !== v.tick) { if (v.phase !== 'arrange') navigator.vibrate?.(v.opt.win != null ? [80, 60, 80] : 40); }
  document.title = v?.opt ? 'Your turn! Mahjong table' : 'Mahjong table';
  if (v) { arrange(before, v); react(before, v); } else { if (before) { ui = {}; sound.musicOn(false); } if (newly) ui.menu = false; }
  render();
}
function play(a) {
  if (!S?.v || ui.sent) return;
  if (H) { if (E.act(H.G, 0, a)) changed(); return; }
  ui.sent = true; guest.pending = { k: 'act', tick: S.v.tick, a, rev: guest.rev }; guest.net.send(guest.pending); render();
}
const amReady = () => (S?.v?.phase === 'arrange' ? S.v.players[S.v.seat].ready : !!S?.next?.ready[S.v.seat]);
function toggleReady() {
  const on = !(guest?.want ? guest.want.on : amReady()); sound.play(on ? 'turn' : 'pick');
  if (H) return setReady(0, on, H.G.tick);
  guest.want = { k: 'ready', on, tick: S.v.tick, rev: guest.rev }; guest.net.send(guest.want); render();
}
function leave() { sound.musicOn(false); timers.forEach(clearInterval); timers = []; H?.net?.close(); guest?.net?.close(); H = guest = S = null; document.title = 'Mahjong table'; }
let awake; async function keepAwake() { try { if (document.visibilityState === 'visible') awake = await navigator.wakeLock?.request('screen'); } catch { /* not allowed on this phone */ } }
document.addEventListener('visibilitychange', () => { if ((H && !H.solo) || guest) keepAwake(); });

// ---------- Your tiles, in your own order ----------
function arrange(before, v) {
  const stamp = S.lobby.code + '/' + v.handNo; let mine = ui.mine;
  if (ui.stamp !== stamp) { ui.stamp = stamp; ui.got = -1; try { const k = JSON.parse(sessionStorage.getItem('mjo:order')); mine = k?.stamp === stamp ? k.mine : null; } catch { mine = null; } mine ||= [...v.hand]; }
  const need = [...v.hand], kept = [];
  for (const [i, t] of mine.entries()) { // drop tiles that left the hand, starting with the exact one that was thrown
    const k = need.indexOf(t); if (k >= 0 && !(ui.gone === i && mine.filter(x => x === t).length > v.hand.filter(x => x === t).length)) { need.splice(k, 1); kept.push(t); }
  }
  ui.gone = null; ui.mine = [...kept, ...need];
  if (!before || before.tick !== v.tick || before.handNo !== v.handNo) ui.got = v.drawn && v.phase !== 'arrange' ? (need.length ? ui.mine.length - 1 : ui.mine.lastIndexOf(v.drawn)) : -1;
  keepOrder();
}
const keepOrder = () => { try { sessionStorage.setItem('mjo:order', JSON.stringify({ stamp: ui.stamp, mine: ui.mine })); } catch { /* order resets on refresh */ } };
function reorder(order) { // order[k] = which tile (old number) goes to place k
  ui.mine = order.map(i => ui.mine[i]); ui.got = order.indexOf(ui.got); ui.sel = ui.sel == null ? null : order.indexOf(ui.sel); keepOrder();
}
let drag = null, dragged = 0;
app.addEventListener('pointerdown', e => {
  const el = e.target.closest('.mine .tile'); if (!el || (e.pointerType === 'mouse' && e.button)) return;
  drag = { i: +el.dataset.v, el, id: e.pointerId, x: e.clientX, y: e.clientY, on: false };
});
const shift = (el, x, y) => { el.style.transform = x || y ? `translate(${x}px,${y}px)` : ''; };
function slide() { // the other tiles make room while you are still holding yours
  drag.order.forEach((i, k) => shift(drag.tiles[i], drag.spots[k].left - drag.spots[i].left, drag.spots[k].top - drag.spots[i].top));
}
addEventListener('pointermove', e => {
  if (!drag || e.pointerId !== drag.id) return;
  if (!drag.on) {
    if (Math.hypot(e.clientX - drag.x, e.clientY - drag.y) < 7) return;
    drag.tiles = [...app.querySelectorAll('.mine .tile')]; drag.spots = drag.tiles.map(t => t.getBoundingClientRect()); drag.order = drag.tiles.map((_, i) => i); drag.row = app.querySelector('.mine').getBoundingClientRect();
    const b = drag.spots[drag.i]; drag.on = true; drag.dx = drag.x - b.left; drag.dy = drag.y - b.top;
    drag.ghost = drag.el.cloneNode(true); drag.ghost.className = 'tile ghost'; drag.ghost.style.setProperty('--tw', b.width + 'px'); document.body.append(drag.ghost); drag.el.classList.add('lifted'); sound.play('pick');
  }
  e.preventDefault(); drag.px = e.clientX; drag.py = e.clientY; drag.raf ||= requestAnimationFrame(follow);
}, { passive: false });
function follow() {
  if (!drag?.on) return; drag.raf = 0; const { px, py } = drag;
  drag.ghost.style.transform = `translate3d(${px - drag.dx}px,${py - drag.dy}px,0) rotate(3deg) scale(1.1)`;
  const throwing = !!(S.v?.opt?.discard && !ui.sent && py < drag.row.top - 30);
  if (throwing !== drag.throwing) { drag.throwing = throwing; drag.ghost.classList.toggle('throw', throwing); app.classList.toggle('dropping', throwing); }
  let k = 0, near = Infinity; drag.spots.forEach((b, i) => { const d = Math.hypot(px - b.left - b.width / 2, (py - b.top - b.height / 2) * 1.5); if (d < near) { near = d; k = i; } });
  const order = drag.tiles.map((_, i) => i).filter(i => i !== drag.i); order.splice(throwing ? drag.i : k, 0, drag.i);
  if (order.join() !== drag.order.join()) { drag.order = order; slide(); }
}
function drop(e, cancel) {
  if (!drag || (e && e.pointerId !== drag.id)) return; const d = drag; if (!d.on) { drag = null; return; }
  if (e && !cancel) { d.px = e.clientX; d.py = e.clientY; follow(); } cancelAnimationFrame(d.raf); drag = null; dragged = Date.now(); app.classList.remove('dropping');
  d.tiles.forEach(t => { t.style.transition = 'none'; t.style.transform = ''; }); // the redraw below puts them in the same places for real
  if (cancel || !d.throwing) {
    if (!cancel) reorder(d.order); const b = d.spots[cancel ? d.i : d.order.indexOf(d.i)];
    d.ghost.animate([{ transform: d.ghost.style.transform }, { transform: `translate3d(${b.left}px,${b.top}px,0)` }], { duration: 110, easing: 'ease-out' }).onfinish = () => d.ghost.remove(); sound.play('pick');
  } else { d.ghost.remove(); ui.gone = d.i; play({ type: 'discard', tile: ui.mine[d.i] }); }
  render(); void app.offsetWidth; app.querySelectorAll('.mine .tile').forEach(t => { t.style.transition = ''; });
}
addEventListener('pointerup', e => drop(e)); addEventListener('pointercancel', e => drop(e, true));
app.addEventListener('keydown', e => {
  const el = e.target.closest?.('.mine .tile'), by = { ArrowLeft: -1, ArrowRight: 1 }[e.key]; if (!el || !by) return;
  const i = +el.dataset.v, to = i + by; if (to < 0 || to >= ui.mine.length) return; e.preventDefault(); const o = ui.mine.map((_, k) => k); o.splice(to, 0, ...o.splice(i, 1)); reorder(o); sound.play('pick'); render(); app.querySelector(`.mine [data-v="${to}"]`)?.focus();
});

// ---------- Screens ----------
function home() {
  const code = net.cleanCode(location.hash.slice(1)), saved = disk.get('host'), solo = disk.get('solo');
  return `<div class="stack-l"><header class="stack">
    ${no3d ? '' : '<div class="stage hero3d"></div>'}
    <h1>${code ? 'Your friend saved you a seat' : 'Mahjong night, from anywhere'}</h1>
    <p>Hong Kong rules for up to four friends. Empty seats are played by the computer, and the game counts the points for you.</p></header>
    <form class="sheet stack" data-form="${code ? 'join' : 'host'}">
      <div><label for="name">Your name</label><input id="name" name="name" type="text" maxlength="14" required autocomplete="nickname" value="${esc(disk.get('name') || '')}"></div>
      <div><span class="lab" id="piclab">Your picture</span><div class="pics" role="group" aria-labelledby="piclab">${Array.from({ length: COUNT }, (_, i) => `<button type="button" class="face" data-act="pic" data-v="${i}" aria-pressed="${(disk.get('pic') || 0) === i}" aria-label="Picture ${i + 1}">${portrait(i)}</button>`).join('')}</div></div>
      ${code ? `<input type="hidden" name="code" value="${code}"><button class="btn main wide">Join table ${net.showCode(code)}</button>` : '<button class="btn main wide">Open a table for friends</button>'}
    </form>
    ${code ? '<button class="link" data-act="home">Open my own table instead</button>' : `
    <form class="row code" data-form="code"><label class="vh" for="code">Table code</label>
      <input class="grow" id="code" name="code" type="text" maxlength="9" placeholder="Code" autocomplete="off" required><button class="btn line">Join table</button></form>
    ${saved ? `<div class="note row between"><span>Your table ${net.showCode(saved.code)} is still open.</span><button class="btn line" data-act="resume">Continue it</button></div>` : ''}
    <div class="row"><button class="btn line grow" data-act="solo">Practice against the computer</button>${solo?.G ? '<button class="btn line grow" data-act="resumesolo">Continue practice</button>' : ''}</div>
    <button class="link" data-act="help">How points work</button>`}</div>`;
}
const pick = (name, label, value, options, help = '') => `<div><label for="${name}">${label}</label><select id="${name}" name="${name}">${options.map(([v, t]) => `<option value="${v}" ${String(v) === String(value) ? 'selected' : ''}>${t}</option>`).join('')}</select>${help ? `<p class="help">${help}</p>` : ''}</div>`;
const rulesForm = L => `<details ${ui.rules ? 'open' : ''} data-rules><summary>House rules</summary><div class="stack">
  ${pick('rounds', 'Rounds in a game', L.rounds, [[4, '4 rounds (quick)'], [8, '8 rounds'], [16, '16 rounds (full game)'], [0, 'Keep going until we stop']], 'After the last round you see the final scores.')}
  ${pick('minFan', 'Smallest hand that may win', L.rules.minFan, [[0, 'Any complete hand'], [1, '1 fan (best while learning)'], [2, '2 fan'], [3, '3 fan (most common in Hong Kong)'], [4, '4 fan'], [5, '5 fan']], 'Fan is the value of a hand, not the points. All triplets is 3 fan, for example. With a 3 fan minimum, cheaper hands are not allowed to win.')}
  ${pick('maxFan', 'Biggest hand counts as', L.rules.maxFan, [[8, '8 fan'], [10, '10 fan (common)'], [13, '13 fan']], 'A limit, so one lucky hand does not decide the whole game.')}
  ${pick('table', 'Points for each fan', L.rules.table, [['half', `Gentle: 3 fan = 8, 6 fan = 32, 8 fan = 64`], ['full', 'Steep: 3 fan = 8, 6 fan = 64, 8 fan = 256']])}
  ${pick('flowers', 'Flower and season tiles', L.rules.flowers, [[true, 'Play with them'], [false, 'Leave them out']])}
  ${L.solo ? '' : pick('limit', 'Time for each move', L.limit, [[30, '30 seconds'], [60, '1 minute'], [120, '2 minutes'], [0, 'No limit']], 'When time runs out, the computer makes the move.')}
  <p class="help">Winning off a discard: only the person who discarded pays. Drawing the winning tile yourself: everyone pays. Changes count from the next round.</p></div></details>`;
const link = () => `${location.origin}${location.pathname}#${S.lobby.code}`;
function lobby() {
  const L = S.lobby;
  return `<div class="stack"><button class="link back" data-act="leave">Leave table</button>
    ${L.solo ? '<h1>Practice table</h1>' : `<p>Table code</p><p class="codebig">${net.showCode(L.code)}</p>
    ${H ? `<button class="btn main wide" data-act="invite">Send link to friends</button>${H.up ? '' : '<p class="note" role="status">Connecting. Friends can join in a moment.</p>'}` : ''}`}
    <section class="sheet"><h2>Seats</h2>${L.seats.map((s, i) => `<div class="seatrow">${avatar(L, i)}${tile(WINDS[i])}<span class="grow"><b>${esc(s.name)}</b>${i === L.you ? ' (you)' : ''}</span>
      <span class="soft small">${s.computer ? 'open seat' : s.away ? 'connection lost' : i ? 'ready' : 'host'}</span></div>`).join('')}</section>
    ${H ? `<section class="sheet stack"><form>${rulesForm(L)}</form><button class="btn main wide" data-act="deal">Start the game</button><p class="help">${L.solo ? '' : 'Open seats are played by the computer. Friends can still take one later.'}</p></section>`
      : `<p>Waiting for ${esc(L.seats[0].name)} to start. A hand needs at least ${L.rules.minFan} fan to win.</p><button class="btn line" data-act="help">How points work</button>`}</div>`;
}
const meldHtml = m => `<span class="meld">${m.hidden ? (m.tiles.length ? `<span class="tile down"></span>${tile(m.tiles[0])}${tile(m.tiles[0])}<span class="tile down"></span>` : '<span class="tile down"></span>'.repeat(4)) : m.tiles.map(t => tile(t)).join('')}</span>`;
const place = (v, i) => ['You', 'Right', 'Across', 'Left'][(i - v.seat + 4) % 4];
const ladder = (v, fan) => { const from = Math.max(0, Math.min(fan - 3, v.rules.maxFan - 6)); return `<div class="ladder" role="img" aria-label="${fan} fan is worth ${tableValue(fan, v.rules.table)} points">${Array.from({ length: Math.min(7, v.rules.maxFan + 1 - from) }, (_, k) => from + k).map(f => `<span class="${f === fan ? 'here' : ''}"><small>${f} fan</small><b>${fmt(tableValue(f, v.rules.table))}</b></span>`).join('')}</div>`; };
function winningHand(v) { // the sets, with the last tile marked
  const r = v.result, badge = `<span class="tile won">${face(r.tile)}<i>${r.from == null ? 'Drawn' : 'Taken'}</i></span>`;
  if (!r.sets) { const h = sortTiles(v.players[r.winner].hand); h.splice(h.indexOf(r.tile), 1); return `<div class="sets"><div class="hand">${h.map(t => tile(t)).join('')}</div>${badge}</div>`; }
  const melds = v.players[r.winner].melds.map(m => m.type + m.tiles.join()); let marked = false;
  const group = (tiles, open) => `<div class="hand">${tiles.map(t => { if (!open && !marked && t === r.tile) { marked = true; return badge; } return tile(t); }).join('')}</div>`;
  return `<div class="sets">${r.sets.map(x => { const k = melds.indexOf(x.type + x.tiles.join()); if (k >= 0) melds.splice(k, 1); return group(x.tiles, k >= 0); }).join('')}${group([r.pair, r.pair])}</div>`;
}
function result(v) {
  if (!v.result) return board(v);
  const r = v.result, L = S.lobby, n = i => esc(v.players[i].name), won = r.type === 'win', mine = r.deltas[v.seat], value = won ? tableValue(r.fan, v.rules.table) : 0;
  const role = i => (!won ? '' : i === r.winner ? `<em class="good">${r.from == null ? 'Self-draw win' : 'Won off a discard'}</em>` : i === r.from ? '<em class="bad">Discarded it</em>' : r.from == null ? '<em>Pays half</em>' : '<em>Pays nothing</em>');
  const rows = [0, 1, 2, 3].map(i => (v.seat + i) % 4).sort((a, b) => (b === r.winner) - (a === r.winner) || (b === r.from) - (a === r.from));
  const sum = won ? r.items.map(i => i.fan).join(' + ') : '';
  return `<section class="panel" aria-label="Round result" data-stick><h2 class="plaque">Round ${v.history.length} result</h2>
    <div class="res">
      <div class="mybox ${mine > 0 ? 'up' : mine < 0 ? 'down' : ''}"><span>${mine > 0 ? 'You gain' : mine < 0 ? 'You lose' : 'No change for you'}</span><b class="big">${mine ? signed(mine) : '0'}</b><span>Your total: <b>${fmt(v.players[v.seat].score)}</b></span></div>
      <ul class="rows">${rows.map(i => { const p = v.players[i], w = i === r.winner;
        return `<li class="${w ? 'winner' : ''}"><div class="line">${avatar(L, i)}<span class="nm"><b>${n(i)}</b><small>${place(v, i)}${i === v.dealer ? ', dealer' : ''}</small></span>${role(i)}<b class="amt ${r.deltas[i] > 0 ? 'good' : r.deltas[i] < 0 ? 'bad' : ''}">${signed(r.deltas[i])}</b></div>
          ${w ? `${winningHand(v)}<p class="quick">${sum && r.items.length > 1 ? `${sum} = ` : ''}${r.fan} fan, worth ${fmt(value)} points${r.from == null ? `. Everyone pays half: 3 × ${fmt(value / 2)} = ${fmt(value * 1.5)}` : ''}</p>` : i === r.from ? `<p class="gave">${tile(r.tile)} This ${tileName(r.tile).toLowerCase()} finished ${n(r.winner)}'s hand.</p>` : ''}
          <details><summary>Show all tiles</summary><div class="melds">${p.melds.map(meldHtml).join('')}${hand(sortTiles(p.hand))}${p.flowers.length ? hand(p.flowers) : ''}</div></details></li>`; }).join('')}</ul>
      ${won ? `<div class="why"><h3>Why ${fmt(r.deltas[r.winner])} points?</h3>
        <p class="step"><b>1. Count the fan.</b> Each pattern in the hand is worth some fan.</p>
        <ul class="fans">${r.items.map(i => `<li><span><b>${FAN[i.id].n}</b> ${FAN[i.id].w}</span><b class="num">${i.fan}</b></li>`).join('') || '<li><span>No pattern at all, a plain hand.</span><b class="num">0</b></li>'}</ul>
        <p class="sum">${r.items.length > 1 ? `${sum} = ` : ''}<b>${r.raw} fan</b>${r.raw > r.fan ? `, limited to ${r.fan} by your house rules` : ''}</p>
        <p class="step"><b>2. Turn fan into points.</b> More fan is worth much more. ${r.fan} fan is worth ${fmt(value)} points.</p>${ladder(v, r.fan)}
        <p class="step"><b>3. Who pays?</b> ${r.from != null ? `${n(r.from)} discarded the winning tile, so only ${n(r.from)} pays: ${fmt(value)}.` : `${n(r.winner)} drew the winning tile, so all three pay half of ${fmt(value)}: ${fmt(value / 2)} each, ${fmt(value * 1.5)} in total.`}</p></div>`
      : '<p class="why">The wall ran out before anyone won, so no points change hands. The same dealer deals again.</p>'}
    </div>
    ${v.final || L.solo ? '' : `<p class="readies">${[0, 1, 2, 3].filter(i => !L.seats[i].computer).map(i => `<span class="${S.next?.ready[i] ? 'yes' : ''}">${n(i)}${S.next?.ready[i] ? ' is ready' : L.seats[i].away ? ' is away' : ' is looking'}</span>`).join('')}</p>`}
    <div class="acts">${v.final ? '<button class="btn move gold" data-act="board">See final scores</button>' : readyButton()}
      <button class="btn move blue" data-act="peek">View table</button>${v.final ? '' : '<button class="btn move blue" data-act="board">Scoreboard</button>'}</div>
    ${H && !v.final ? `<form class="sheet">${rulesForm(L)}</form>` : ''}</section>`;
}
function readyButton() {
  const on = guest?.want ? guest.want.on : amReady();
  return S.lobby.solo ? '<button class="btn move gold" data-act="toggleready">Next round</button>' : `<button class="btn move ${on ? 'skip' : 'gold'}" data-act="toggleready">${on ? 'Not ready yet' : 'Ready for next round'}<span class="count" data-next></span></button>`;
}
function board(v) { // ranking on top, every round underneath
  const L = S.lobby, over = v.phase === 'over', rank = [0, 1, 2, 3].sort((a, b) => v.players[b].score - v.players[a].score), wins = i => v.history.filter(h => h.winner === i).length;
  const posOf = i => 1 + rank.filter(x => v.players[x].score > v.players[i].score).length;
  return `<section class="panel" aria-label="Scoreboard"><h2 class="plaque">${v.final ? 'Final result' : 'Scoreboard'}</h2>
    ${v.final ? `<p class="champ">${rank.filter(i => posOf(i) === 1).map(i => (i === v.seat ? 'You' : esc(v.players[i].name))).join(' and ')} ${posOf(v.seat) === 1 || rank.filter(i => posOf(i) === 1).length > 1 ? 'win' : 'wins'} the game!</p>` : ''}
    <ol class="rank">${rank.map(i => `<li class="r${posOf(i)}"><span class="pos">${posOf(i)}</span>${avatar(L, i)}<span class="nm"><b>${esc(v.players[i].name)}</b><small>${wins(i)} ${wins(i) === 1 ? 'win' : 'wins'}</small></span><b class="amt">${fmt(v.players[i].score)}</b></li>`).join('')}</ol>
    <div class="scroll"><table class="log"><thead><tr><th scope="col">Round</th>${v.players.map(p => `<th scope="col">${esc(p.name)}</th>`).join('')}</tr></thead>
      <tbody>${v.history.map((h, k) => `<tr><th scope="row">${k + 1}<small>${h.type === 'draw' ? 'no winner' : `${h.fan} fan`}</small></th>${h.deltas.map((d, i) => `<td class="${i === h.winner ? 'w' : ''}"><span class="${d > 0 ? 'good' : d < 0 ? 'bad' : ''}">${d ? signed(d) : '0'}</span>${i === h.winner ? `<small>${h.from == null ? 'self-draw' : 'won'}</small>` : i === h.from ? '<small>discarded</small>' : ''}</td>`).join('')}</tr>`).join('') || '<tr><td colspan="5">No rounds finished yet.</td></tr>'}</tbody>
      <tfoot><tr><th scope="row">Total</th>${v.players.map(p => `<td><b>${fmt(p.score)}</b></td>`).join('')}</tr></tfoot></table></div>
    <div class="acts">${v.final ? (H ? '<button class="btn move gold" data-act="deal">Play a new game</button><button class="btn move blue" data-act="extend">4 more rounds</button>' : `<p>Waiting for ${esc(L.seats[0].name)}.</p>`) : ''}${v.stopped ? '' : `<button class="btn move blue" data-act="board">${over ? 'Back to the round' : 'Back to the game'}</button>`}
      <button class="btn move blue" data-act="sharescore">Share scores</button>${v.final ? '<button class="btn move skip" data-act="leave">Leave table</button>' : ''}</div></section>`;
}
function help() {
  const rows = ids => `<ul class="fans">${ids.map(id => `<li><span><b>${FAN[id].n}</b> ${FAN[id].w}</span><b class="num">${FAN[id].f}</b></li>`).join('')}</ul>`, table = S?.lobby?.rules?.table || 'half';
  return `<div class="over" data-key="help"><section class="panel" aria-label="How points work"><h2 class="plaque">How points work</h2><div class="why">
    <h3>Fan is not points</h3><p>Fan measures how special a hand is. You add up the fan first, then this table turns it into points.</p>
    <div class="ladder all">${Array.from({ length: 11 }, (_, f) => `<span><small>${f} fan</small><b>${fmt(tableValue(f, table))}</b></span>`).join('')}</div>
    <h3>Who pays</h3><p>If you win off a discard, only the person who discarded it pays you. If you draw the winning tile yourself, all three pay you half each, so you get one and a half times as much.</p>
    <h3>Dragons</h3><p>A set of 3 or 4 of any dragon adds 1 fan each. Only sets count, a pair gives nothing by itself.</p>${rows(['smallDragons', 'bigDragons'])}
    <h3>Winds</h3><p>Two winds matter to you: your own seat wind (shown next to your name) and the table wind (shown in the middle). A set of either adds 1 fan. If they are the same wind, that set adds 2. Sets of the other winds add nothing.</p>${rows(['smallWinds', 'bigWinds'])}
    <h3>Flowers and seasons</h3><p>They are set aside and replaced, so they never take up space in your hand. Your own number is East 1, South 2, West 3, North 4.</p>${rows(['noFlowers', 'ownFlower', 'ownSeason', 'allFlowers'])}
    <h3>Whole-hand patterns</h3>${rows(['allChows', 'allPungs', 'mixedSuit', 'sevenPairs', 'oneSuit'])}<h3>How you won</h3>${rows(['self', 'concealed', 'last', 'replacement', 'robbing'])}
    <h3>Rare big hands</h3><p>These count alone, nothing else is added.</p>${rows(['allHonors', 'hiddenPungs', 'allEnds', 'nineGates', 'allKongs', 'thirteenOrphans'])}</div>
    <div class="acts"><button class="btn move gold" data-act="help">Close</button></div></section></div>`;
}
function ideasView(v) {
  const { list, extra, left } = ideas(v), one = t => tileName(t).toLowerCase();
  const need = t => `<span class="need">${tile(t)}<small>${left(t)} left</small></span>`;
  const group = g => (g.kind === 'missing' ? `<div class="grp">${g.need.map(need).join('')}</div>` : `<div class="grp ${g.kind === 'part' || g.kind === 'single' ? 'half' : 'done'}">${g.tiles.map(t => tile(t)).join('')}${g.need.map((t, i) => (i ? '<em>or</em>' : '') + need(t)).join('')}</div>`);
  const mine = v.players[v.seat].melds;
  return `<section class="panel ideas" aria-label="Hand ideas"><h2 class="plaque">Hand ideas</h2>
    <p>What your tiles could become. Faded tiles are the ones you still need, with how many you haven't seen yet.</p>
    <ul class="rows">${list.map((x, i) => `<li class="${i ? '' : 'winner'}"><div class="line"><span class="nm"><b>${x.name}</b><small>${x.how}</small></span>${i ? '' : '<em class="good">Best for now</em>'}<b class="amt">${x.fan} fan<small>${fmt(x.points)} points</small></b></div>
      <p class="away">${x.away <= 0 ? 'Complete!' : x.away === 1 ? 'Just 1 more tile to win' : `${x.away} more tiles to win`}${x.enough ? '' : `. Needs at least ${v.rules.minFan} fan here, so add a dragon or wind set`}</p>
      <div class="grps">${mine.map(m => `<div class="grp done">${meldHtml(m)}</div>`).join('')}${x.groups.map(group).join('')}${x.open ? `<div class="grp open">+ ${x.open} more ${x.pairs ? (x.open > 1 ? 'pairs' : 'pair') : x.open > 1 ? 'sets' : 'set'}</div>` : ''}</div>
      ${x.rest.length ? `<div class="spare"><small>Not needed</small>${hand(x.rest)}</div>` : ''}</li>`).join('')}</ul>
    ${extra.length ? `<div class="why"><h3>Easy extra fan</h3>${extra.map(e => `<p class="gave">${tile(e.t)}${tile(e.t)} One more ${one(e.t)} adds ${e.fan} fan. ${e.left ? `${e.left} not seen yet.` : 'But all of them are gone.'}</p>`).join('')}</div>` : ''}
    <div class="acts"><button class="btn move gold" data-act="ideas">Back to the table</button></div></section>`;
}
function emoteTray(v) {
  const L = S.lobby, target = ui.target != null && ui.target !== v.seat ? ui.target : (v.seat + 1) % 4;
  const btn = (k, icon, label, cls = '') => `<button class="emo ${cls}" data-act="emote" data-v="${k}" aria-label="${esc(label)}">${icon}${cls === 'word' ? ` ${esc(label)}` : ''}</button>`;
  return `<div class="tray3" data-key="emotes"><div class="tabs" role="group" aria-label="Kind of message">${GROUPS.map(([n], i) => `<button data-act="saytab" data-v="${i}" aria-pressed="${i === (ui.saytab || 0)}">${n}</button>`).join('')}</div><div class="words">${Object.entries(GROUPS[ui.saytab || 0][1]).map(([k, [i, t]]) => btn(k, i, t, 'word')).join('')}</div><div class="faces">${Object.entries(FACES).map(([k, [i, t]]) => btn(k, i, t)).join('')}</div>
    <div class="aim"><span>Throw at</span>${[3, 2, 1].map(k => (v.seat + k) % 4).map(i => `<button class="who3" data-act="target" data-v="${i}" aria-pressed="${i === target}">${avatar(L, i)}<small>${esc(v.players[i].name)}</small></button>`).join('')}</div>
    <div class="faces">${Object.entries(THROW).map(([k, [i, t]]) => btn(k, k === 'tile' ? `<span class="tile">${face('R')}</span>` : i, t)).join('')}</div></div>`;
}
const COLORS = ['#b5483f', '#33709f', '#a8772b', '#6d55a0'];
const avatar = (L, i) => `<span class="face">${L.seats[i].computer ? robot(COLORS[i]) : portrait(L.seats[i].pic)}</span>`;
function status(v) {
  const name = i => esc(v.players[i].name), o = v.opt;
  if (v.phase === 'arrange') { const late = v.players.filter((p, i) => !p.ready && i !== v.seat).map(p => esc(p.name)); return ui.opening === v.handNo ? 'Rolling the dice and dealing.' : !amReady() ? 'Arrange your tiles, then tap Ready.' : `Waiting for ${late.join(', ') || 'the others'}.`; }
  if (ui.sent) return 'Sending your move…';
  if (v.phase === 'claim') {
    const what = `${v.last.from === v.seat ? 'You' : name(v.last.from)} ${v.last.robbing ? 'added' : 'discarded'} ${tileName(v.last.tile).toLowerCase()}${v.last.robbing ? ' to a kong' : ''}.`;
    return o ? `${what} Do you want it?` : `${what} Checking if anyone wants it.`;
  }
  if (o) return ui.sel != null ? `Discard ${tileName(ui.mine[ui.sel]).toLowerCase()}? Tap it again.` : 'Your turn. Drag a tile onto the table, or tap it.';
  return `${name(v.turn)} is thinking.`;
}
function table() {
  const v = S.v, waiting = ui.opening === v.handNo && v.phase === 'arrange', o = ui.sent || waiting ? null : v.opt, L = S.lobby, over = v.phase === 'over', tips = !disk.get('notips'), adv = tips && !over ? v.tip : null;
  const call = i => (ui.call?.p === i && Date.now() < ui.call.until ? `<b class="call ${ui.call.big ? 'big' : ''}">${ui.call.text}</b>` : '');
  const plate = k => { const i = (v.seat + k) % 4, p = v.players[i];
    return `<div class="plate p${k} ${v.turn === i && v.phase === 'discard' ? 'on' : ''}" ${k ? `data-act="aim" data-v="${i}"` : ''}>${avatar(L, i)}<span class="tag"><b><span class="ink">${'東南西北'[(i - v.dealer + 4) % 4]}</span> ${esc(k ? p.name : 'You')}</b><small>${i === v.dealer ? '<i>Dealer</i> ' : ''}${v.phase === 'arrange' ? (p.ready && !waiting ? '<i>Ready</i>' : '…') : fmt(p.score)}${L.seats[i].away ? ', away' : ''}</small></span>${call(i)}</div>`; };
  const last = v.discards.length - 1, buttons = [], star = (type, tiles) => (adv?.a?.type === type && (!tiles || adv.a.tiles?.join() === tiles.join()) ? 'advised' : '');
  if (v.phase === 'arrange' && !waiting) buttons.push(`<button class="btn move ${(guest?.want ? guest.want.on : amReady()) ? 'skip' : 'gold'}" data-act="toggleready">${(guest?.want ? guest.want.on : amReady()) ? 'Not ready yet' : 'I\'m ready'}</button><button class="btn move blue" data-act="sort">Sort for me</button>`);
  if (o) {
    if (o.win != null) buttons.push(`<button class="btn move win" data-act="win">Win, ${o.win} fan</button>`);
    if (v.phase === 'claim') {
      const t = v.last.tile;
      if (o.kong) buttons.push(`<button class="btn move kong ${star('kong')}" data-act="kong">Kong ${hand([t, t, t, t])}</button>`);
      if (o.pung) buttons.push(`<button class="btn move pung ${star('pung')}" data-act="pung">Pong ${hand([t, t, t])}</button>`);
      (o.chow || []).forEach(r => buttons.push(`<button class="btn move chow ${star('chow', r)}" data-act="chow" data-v="${r.join()}">Chow ${hand(sortTiles([...r, t]))}</button>`));
      buttons.push(`<button class="btn move skip ${star('pass')}" data-act="pass">Skip</button>`);
    } else if (o.discard) {
      o.kongs.forEach(t => buttons.push(`<button class="btn move kong" data-act="selfkong" data-v="${t}">Kong ${hand([t])}</button>`));
      if (ui.sel != null) buttons.push(`<button class="btn move throw" data-act="discard">Discard ${hand([ui.mine[ui.sel]])}</button>`);
    }
  }
  const info = o?.short != null ? `Your hand is complete but only ${o.short} fan. This table needs ${v.rules.minFan}.`
    : v.waits.length ? `One tile away! You need ${v.waits.map(w => `${tile(w.t)} ${w.enough ? `${w.fan} fan` : `(only ${w.fan} fan)`}${w.left ? '' : ', none left'}`).join(' ')}` : '';
  const advice = adv ? (o && !o.ready && adv.text ? adv.text : `Aim for ${adv.goal}.`) : '';
  const hint = adv?.a?.type === 'discard' && o ? ui.mine.lastIndexOf(adv.a.tile) : -1;
  const warn = guest?.gone ? `No signal from ${esc(L.seats[0].name)}'s phone. The game continues when they open the page again.` : H && !H.solo && !H.up ? 'Your internet dropped. Reconnecting.' : '';
  return `<header class="hud" data-key="hud"><button class="chip" data-act="menu" aria-expanded="${!!ui.menu}">Menu</button><button class="chip" data-act="board">Scores</button><button class="chip" data-act="exit">Exit</button><span class="chip"><span><b>Round ${over ? v.history.length : v.history.length + 1}${v.length ? ` of ${v.length}` : ''}</b>, ${v.wall} left</span></span></header>
    ${ui.menu ? `<div class="sheet stack menu" data-key="menu"><p>${L.solo ? 'Practice table.' : `Table ${net.showCode(L.code)}.`} ${WIND_NAMES[v.round]} is the table wind. A hand needs at least ${v.rules.minFan} fan to win.</p>
      ${[['music', 'Music'], ['fx', 'Sound effects'], ['voice', 'Voice']].map(([k, n]) => `<div class="vol"><label for="vol-${k}">${n}</label><input type="range" id="vol-${k}" min="0" max="100" step="5" value="${sound.level[k]}" data-vol="${k}"><output>${sound.level[k] || 'off'}</output></div>`).join('')}
      <div><span class="lab" id="tonguelab">Voice language</span><div class="tabs light" role="group" aria-labelledby="tonguelab">${Object.entries(sound.TONGUES).map(([k, n]) => `<button data-act="tongue" data-v="${k}" aria-pressed="${sound.tongue === k}">${n}</button>`).join('')}</div></div>
      <div class="opts">${[['tips', 'Tips', tips], ['emotes', 'Reactions', !disk.get('noemotes')], ['numbers', 'Tile numbers', !!disk.get('numbers')], ['calm', 'Animations', !disk.get('calm')], ...(table3d ? [['detail', 'Extra detail', detail()]] : [])].map(([k, n, on]) => `<button class="opt" data-act="set" data-v="${k}" ${on == null ? '' : `aria-pressed="${on}"`}>${n}${on == null ? '' : `: ${on ? 'on' : 'off'}`}</button>`).join('')}</div>
      <div class="row">${L.solo ? '' : '<button class="btn line" data-act="invite">Send link to friends</button>'}<button class="btn line" data-act="help">How points work</button></div>${ui.sure ? sure(v) : `<div class="row exits">${H ? '<button class="btn end" data-act="ask" data-v="end">End game</button>' : ''}<button class="btn end" data-act="ask" data-v="leave">Leave table</button></div>`}<button class="link" data-act="menu">Close menu</button></div>` : ''}
    <section class="stage" data-key="stage" data-act="zoom" aria-label="Table. ${last >= 0 ? `Last discard: ${tileName(v.discards[last].t)}` : 'No discards yet'}">
      ${plate(3)}${plate(2)}${plate(1)}
      ${no3d && !over ? `<div class="pool">${v.players.map(p => (p.melds.length || p.flowers.length ? `<div class="melds" title="${esc(p.name)}">${p.melds.map(meldHtml).join('')}${p.flowers.map(t => tile(t)).join('')}</div>` : '')).join('')}<div class="hand">${v.discards.map((d, i) => tile(d.t, i === last ? 'last' : '')).join('')}</div></div>` : ''}
      <span class="dropzone">Let go to discard</span>
    </section>
    ${warn ? `<p class="note warn" data-key="warn" role="alert">${warn}</p>` : ''}
    <section class="dock ${o && (v.phase !== 'claim') ? 'on' : ''}" data-key="dock" aria-label="Your tiles">
      ${buttons.length ? `<div class="do" data-key="do">${buttons.join('')}</div>` : ''}
      ${ui.emotes ? emoteTray(v) : ''}
      <div class="bar1" data-key="bar1">${plate(0)}<div class="say"><span role="status">${over ? '' : status(v)}</span>${info && !over ? `<span class="tip">${info}</span>` : ''}</div>${v.last && !over ? tile(v.last.tile, 'peek') : ''}<span class="clock" data-clock></span>${over ? '' : `<button class="round" data-act="ideas" aria-label="Hand ideas" title="Hand ideas"><svg viewBox="0 0 24 24"><path d="M9 18h6M10 21h4M12 3a6 6 0 0 0-3.5 10.9c.6.5 1 1.2 1 2.1h5c0-.9.4-1.6 1-2.1A6 6 0 0 0 12 3z" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg></button>`}<button class="round" data-act="emotes" aria-expanded="${!!ui.emotes}" aria-label="Reactions" title="Reactions"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="12" cy="12" r="9"/><path d="M8 14q4 4 8 0M9 9.5v.1M15 9.5v.1"/></svg></button></div>
      ${advice ? `<p class="advice" data-key="advice"><b>Tip</b> ${esc(advice)}</p>` : ''}
      ${over ? '<div class="row between"><button class="btn move gold" data-act="peek">Show the result</button></div>' : `<div class="hand mine ${waiting ? 'dealt' : ''}" data-key="mine">${ui.mine.map((t, i) => `<button class="tile ${ui.sel === i ? 'sel' : ''} ${i === ui.got ? 'got' : ''} ${i === hint ? 'hint' : ''}" ${waiting ? `style="${i < (ui.shown >= 16 ? 99 : ui.shown) ? `animation-delay:${(i % 4) * 35}ms` : 'display:none'}"` : ''} data-act="tile" data-v="${i}" aria-label="${tileName(t)}${i === ui.got ? ', just drawn' : ''}${i === hint ? ', suggested discard' : ''}">${face(t)}</button>`).join('')}</div>`}
    </section>
    ${ui.board || v.stopped ? `<div class="over" data-key="board">${board(v)}</div>` : ui.ideas && !over ? `<div class="over" data-key="ideas">${ideasView(v)}</div>` : over && !ui.peek ? `<div class="over" data-key="result${v.handNo}">${result(v)}</div>` : ''}`;
}
function sure(v) { // asks once more before something that affects the game
  const end = ui.sure === 'end', friends = S.lobby.seats.some((s, i) => i && !s.computer), mid = v.phase !== 'over';
  const text = end ? (v.history.length ? `Finish now and show the final scores${friends ? ' to everyone' : ''}?${mid ? ' This unfinished round won\'t count.' : ''}` : 'No round is finished yet, so there are no scores. Go back to the table settings?')
    : H ? (friends ? 'You are the host, so the game pauses for everyone until you continue it. To finish properly, use End game.' : 'Your game is saved. You can continue it from the start page.') : 'The computer takes over your seat. The others keep playing.';
  return `<div class="note stack" role="alertdialog" aria-label="${end ? 'End game' : 'Leave table'}"><p>${text}</p><div class="row"><button class="btn end grow" data-act="${end ? 'endgame' : 'leave'}">${end ? 'End game' : 'Leave table'}</button><button class="btn line grow" data-act="ask" data-v="">Keep playing</button></div></div>`;
}
function joining() {
  const slow = Date.now() - guest.since > 12000 && !guest.heard;
  return `<div class="stack" style="padding-top:18vh"><h1>${guest.full ? 'This table is full' : guest.gone || slow ? 'Can\'t find that table' : 'Finding your seat…'}</h1>
    <p>${guest.full ? 'All four seats are taken.' : guest.gone || slow ? (guest.up ? `Check the code, and ask the host to keep the page open on their phone. Code: ${net.showCode(guest.code)}` : 'This network seems to block the game. Try mobile data instead of Wi-Fi, or the other way around.') : `Connecting to table ${net.showCode(guest.code)}.`}</p>
    <button class="btn line" data-act="leave">Back to start</button></div>`;
}
function render() {
  if (drag?.on) { stage(); return; } // finish the drag first, then redraw
  ui.screen = S?.v ? 'table' : S ? 'lobby' : guest ? 'join' : 'home';
  const same = app.dataset.view === ui.screen; app.dataset.view = ui.screen;
  if (app.className !== (S?.v ? 'game' : ui.screen)) app.className = S?.v ? 'game' : ui.screen;
  if (!same) app.replaceChildren();
  morph(app, { home, lobby, table, join: joining }[ui.screen]() + (ui.help ? help() : ''));
  if (!same) scrollTo(0, 0);
  stage(); clock();
}
function clock() {
  const nx = app.querySelector('[data-next]'); if (nx) nx.textContent = S?.nextAt ? ` (${Math.max(0, Math.ceil((S.nextAt - Date.now()) / 1000))})` : '';
  const el = app.querySelector('[data-clock]'); if (!el) return;
  const s = S?.clockAt ? Math.ceil((S.clockAt - Date.now()) / 1000) : null;
  if (s != null && s <= 5 && s > 0 && s !== clock.last && S.v?.opt) sound.play('tick'); clock.last = s;
  el.textContent = s == null || s > (S.v?.phase === 'arrange' ? 99 : 20) ? '' : Math.max(0, s); el.classList.toggle('low', s != null && s <= 10);
}
if (disk.get('pic') == null) disk.set('pic', Math.floor(Math.random() * COUNT));
setInterval(clock, 500); showNumbers(disk.get('numbers')); calm();
let toastTimer;
function toast(text) { toastEl.innerHTML = `<div>${esc(text)}</div>`; clearTimeout(toastTimer); toastTimer = setTimeout(() => { toastEl.innerHTML = ''; }, 3500); }

// ---------- Actions ----------
const start = f => f.catch(e => { console.error(e); leave(); render(); toast('Could not open the table. Update your browser or try another one.'); });
const acts = {
  home: () => { history.replaceState(null, '', location.pathname); render(); },
  solo: () => { ui.solo = true; start(startHost()); }, resumesolo: () => start(startHost(disk.get('solo'))), resume: () => start(startHost(disk.get('host'))),
  deal: () => { ui.board = ui.peek = ui.cheered = false; deal(); }, menu: () => { ui.menu = !ui.menu; ui.sure = null; render(); }, exit: () => { ui.menu = true; ui.board = ui.ideas = ui.emotes = false; ui.sure = null; render(); app.querySelector('.exits')?.scrollIntoView({ block: 'nearest' }); }, ask: v => { ui.sure = v || null; render(); app.querySelector('.menu [role=alertdialog]')?.scrollIntoView({ block: 'nearest' }); }, endgame: () => endGame(), zoom: () => table3d?.toggleZoom(), peek: () => { ui.peek = !ui.peek; render(); },
  set: k => { if (k === 'tips') disk.set('notips', !disk.get('notips')); else if (k === 'numbers') { disk.set('numbers', !disk.get('numbers')); showNumbers(disk.get('numbers')); } else if (k === 'emotes') disk.set('noemotes', !disk.get('noemotes')); else if (k === 'calm') { disk.set('calm', !disk.get('calm')); calm(); } else if (k === 'detail') { disk.set('detail', !detail()); table3d?.setDetail(detail()); } render(); },
  pic: v => { const f = app.querySelector('#name'); if (f?.value) disk.set('name', f.value.trim().slice(0, 14)); disk.set('pic', +v); render(); },
  help: () => { ui.help = !ui.help; ui.menu = false; render(); }, board: () => { ui.board = !ui.board; ui.menu = false; if (ui.board && S.v.final && !ui.cheered) { ui.cheered = true; confetti(); sound.play('win'); } render(); },
  saytab: v => { ui.saytab = +v; render(); }, tongue: v => { sound.setTongue(v); sound.sayTile('R'); render(); },
  aim: v => { ui.target = +v; ui.emotes = true; render(); }, toggleready: () => toggleReady(), ideas: () => { ui.ideas = !ui.ideas; ui.emotes = false; sound.play('pick'); render(); }, emotes: () => { ui.emotes = !ui.emotes; render(); },
  emote: k => { sendEmote(k, THROW[k] ? (ui.target != null && ui.target !== S.v.seat ? ui.target : (S.v.seat + 1) % 4) : null); ui.emotes = false; render(); }, target: v => { ui.target = +v; render(); }, sort: () => { ui.mine = sortTiles(ui.mine); ui.got = -1; keepOrder(); sound.play('deal'); render(); }, extend: () => extend(),
  sharescore: async () => { const v = S.v, text = `Mahjong scores after ${v.history.length} rounds\n${[...v.players].sort((a, b) => b.score - a.score).map((p, i) => `${i + 1}. ${p.name}: ${fmt(p.score)}`).join('\n')}`; try { if (navigator.share) return await navigator.share({ text }); } catch (e) { if (e.name === 'AbortError') return; } navigator.clipboard?.writeText(text).then(() => toast('Scores copied. Paste them in your group chat.')); },
  leave: () => {
    if (guest) { timers.forEach(clearInterval); guest.net?.send({ k: 'bye' }); disk.del('last'); }
    setTimeout(() => { ui = {}; leave(); history.replaceState(null, '', location.pathname); render(); }, guest ? 150 : 0);
  },
  invite: async () => {
    const text = `Play mahjong with me: ${link()}`;
    try { if (navigator.share) return await navigator.share({ text }); } catch (e) { if (e.name === 'AbortError') return; }
    navigator.clipboard?.writeText(text).then(() => toast('Link copied. Paste it in your group chat.'), () => prompt('Copy this link', link()));
  },
  tile: v => { if (Date.now() - dragged < 350 || !S.v.opt?.discard) return; if (ui.sel === +v) return acts.discard(); ui.sel = +v; sound.play('pick'); render(); },
  discard: () => { ui.gone = ui.sel; play({ type: 'discard', tile: ui.mine[ui.sel] }); },
  win: () => play({ type: 'win' }), pung: () => play({ type: 'pung' }), kong: () => play({ type: 'kong' }), pass: () => play({ type: 'pass' }),
  selfkong: v => play({ type: 'kong', tile: v }), chow: v => play({ type: 'chow', tiles: v.split(',') }),
};
app.addEventListener('click', e => { const b = e.target.closest('[data-act]'); if (b && !b.disabled) acts[b.dataset.act](b.dataset.v); });
app.addEventListener('submit', e => {
  e.preventDefault(); const d = Object.fromEntries(new FormData(e.target)), kind = e.target.dataset.form;
  if (d.name != null) disk.set('name', d.name.trim().slice(0, 14) || 'Player');
  if (kind === 'host') { ui.solo = false; start(startHost()); }
  if (kind === 'join') start(startGuest(d.code));
  if (kind === 'code') { const c = net.cleanCode(d.code); if (c.length !== 8) return toast('A table code has 8 letters and numbers.'); const n = document.getElementById('name').value.trim(); if (!n) { document.getElementById('name').focus(); return toast('Type your name first.'); } disk.set('name', n); start(startGuest(c)); }
});
app.addEventListener('input', e => { const k = e.target.dataset?.vol; if (!k) return; sound.setLevel(k, +e.target.value); e.target.nextElementSibling.textContent = +e.target.value || 'off'; });
app.addEventListener('change', e => {
  const k = e.target.dataset?.vol; if (k) { if (k === 'fx') sound.play('tile'); if (k === 'voice') sound.sayTile('1s'); return; }
  const { name, value } = e.target; if (!H || !app.querySelector('[data-rules]')?.contains(e.target)) return;
  if (name === 'limit' || name === 'rounds') H[name] = +value; else H.rules = { ...H.rules, [name]: ['minFan', 'maxFan'].includes(name) ? +value : value === 'true' ? true : value === 'false' ? false : value };
  ui.rules = true; e.target.blur(); changed();
});
function route() {
  const code = net.cleanCode(location.hash.slice(1)), saved = disk.get('host');
  if (H?.code === code || (guest?.code === code)) return;
  leave();
  if (code.length === 8 && saved?.code === code && !asGuest) return start(startHost(saved));
  if (code.length === 8 && disk.get('name') && disk.get('last') === code) return start(startGuest(code));
  render();
}
addEventListener('hashchange', route);
route();
