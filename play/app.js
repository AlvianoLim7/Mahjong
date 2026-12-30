import * as E from './engine.js';
import { decide, advise } from './bot.js';
import * as sound from './sound.js';
import { portrait, robot, COUNT } from './people.js';
import * as net from './net.js';
import { tile, hand, face, showNumbers } from '../js/tiles.js';
import { FAN, WINDS, WIND_NAMES, DEFAULT_RULES, tileName, sortTiles, tableValue } from '../js/scoring.js';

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
let table3d = null, no3d = false, demo = null;
import('./scene.js').then(async m => { table3d = await m.createScene(feltEl); demo = m.demoView(); table3d.ready(); stage(); })
  .catch(e => { console.warn('3D table is off', e); feltEl.innerHTML = ''; no3d = true; render(); });
function stage() { // lay the 3D picture exactly under the part of the page that shows the table
  const el = app.querySelector('.stage'); feltEl.hidden = !el || !table3d;
  if (!el || !table3d) return;
  const b = el.getBoundingClientRect();
  Object.assign(feltEl.style, { left: b.left + scrollX + 'px', top: b.top + scrollY + 'px', width: b.width + 'px', height: b.height + 'px' });
  const v = S?.v || demo;
  if (stage.v !== v) { table3d.update(v); stage.v = v; }
  table3d.resize(Math.round(b.width), Math.round(b.height), S?.v ? (b.width < 700 ? 74 : 58) : 0);
}
addEventListener('resize', () => stage());
addEventListener('pointerdown', () => { sound.unlock(); if (S?.v) sound.musicOn(true); }, { passive: true });
const CALLS = { pung: 'Pong!', chow: 'Chow!', kong: 'Kong!', win: 'Win!' };
function react(before, v) {
  if (!before) return sound.musicOn(true);
  if (before.tick === v.tick) return;
  if (v.handNo !== before.handNo) { ui.peek = ui.board = false; table3d?.resetZoom(); return sound.play('deal'); }
  if (before.phase === 'arrange') { sound.play('go'); banner('Game on!'); return; }
  const e = v.event;
  if (CALLS[e?.type] && (before.event?.type !== e.type || before.event?.p !== e.p || v.phase === 'over')) {
    ui.call = { p: e.p, text: e.type === 'win' && v.result?.from == null ? 'Self-draw win!' : CALLS[e.type], big: e.type === 'win', until: Date.now() + 1700 }; setTimeout(render, 1750);
    sound.play(e.type === 'win' && e.p !== v.seat ? 'lose' : e.type);
    if (e.type === 'win') { sound.play('win'); if (e.p === v.seat) confetti(); }
  } else if (v.discards.length > before.discards.length) sound.play('tile');
  if (v.opt && !before.opt && v.phase === 'discard') { sound.play('draw'); sound.play('turn'); } else if (v.phase === 'claim' && v.opt) sound.play('turn');
}
const fxEl = document.getElementById('fx'), still = matchMedia('(prefers-reduced-motion: reduce)');
function banner(text) { fxEl.innerHTML = `<b class="banner">${esc(text)}</b>`; setTimeout(() => { fxEl.innerHTML = ''; }, 1300); }
function confetti() {
  if (still.matches) return;
  fxEl.innerHTML = Array.from({ length: 70 }, () => `<i style="left:${Math.random() * 100}%;background:hsl(${[42, 8, 165, 210, 330][Math.floor(Math.random() * 5)]} 85% 58%);animation-delay:${Math.random() * .8}s;animation-duration:${2 + Math.random() * 1.6}s;--x:${Math.random() * 160 - 80}px;--r:${Math.random() * 900}deg"></i>`).join('');
  setTimeout(() => { fxEl.innerHTML = ''; }, 4600);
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
const packFor = i => ({ rev: H.rev, lobby: lobbyFor(i), v: H.G ? { ...E.view(H.G, i), tip: !i || H.seats[i].id ? advise(H.G, i) : null } : null, left: H.deadline ? Math.max(0, H.deadline - Date.now()) : null });
function saveHost() { const { net: _, up, deadline, botAt, ...rest } = H; disk.set(H.solo ? 'solo' : 'host', rest); }
function changed() {
  H.rev++;
  if (H.G) H.G.names = H.seats.map((_, i) => seatName(i));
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
  const G = H.G; if (!G || G.phase === 'over') return;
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
  if (m.k === 'act' && H.G && m.tick === H.G.tick && E.act(H.G, i, m.a)) return changed();
  // Always answer, and take a step: browsers slow down timers in a background tab, but not messages.
  H.net.send(id, m.rev !== H.rev ? packFor(i) : { ok: true });
  hostTick();
}
const deal = () => {
  if (H.G?.phase === 'over' && H.G.length && H.G.history.length >= H.G.length) H.G = null; // that game is finished: start a new one
  H.G ||= E.newGame(H.seats.map((_, i) => seatName(i)), H.rules);
  H.G.rules = { ...H.rules, pay: 'discarder', sevenPairs: true }; H.G.length = H.rounds; E.startHand(H.G); H.deadline = null; changed();
};
const extend = () => { H.rounds = H.G.history.length + 4; deal(); };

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
      if (m.full) { g.full = true; return render(); }
      if (m.rev < g.rev) return;
      g.rev = m.rev; if (g.pending && (m.v?.tick !== g.pending.tick || !m.v.opt)) { g.pending = null; ui.sent = false; }
      receive(m);
    } });
  if (guest !== g) return g.net.close();
  every(2500, () => { if (!g.full) hi(); if (S || Date.now() - g.since > 12000) hostGone(); });
  every(1200, () => g.pending && g.net.send(g.pending));
  keepAwake();
}
const hostGone = () => { const gone = Date.now() - guest.heard > 14000; if (gone !== !!guest.gone) { guest.gone = gone; render(); } };

// ---------- Shared ----------
function receive(m) {
  const before = S?.v, newly = !S; S = { ...m, clockAt: m.left == null ? null : Date.now() + m.left };
  const v = S.v;
  if (!before || !v || before.tick !== v.tick) { ui.sel = null; ui.sent = false; }
  if (v?.opt && before?.tick !== v.tick) { if (v.phase !== 'arrange') navigator.vibrate?.(v.opt.win != null ? [80, 60, 80] : 40); }
  document.title = v?.opt ? 'Your turn! Mahjong table' : 'Mahjong table';
  if (v) { arrange(before, v); react(before, v); } else if (newly) ui.menu = false;
  render(before && v && before.discards.length < v.discards.length);
}
function play(a) {
  if (!S?.v || ui.sent) return;
  if (H) { if (E.act(H.G, 0, a)) changed(); return; }
  ui.sent = true; guest.pending = { k: 'act', tick: S.v.tick, a, rev: guest.rev }; guest.net.send(guest.pending); render();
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
function move(from, to) { // put tile number "from" in front of tile number "to"
  const order = ui.mine.map((_, i) => i); const [x] = order.splice(from, 1); order.splice(to > from ? to - 1 : to, 0, x);
  ui.mine = order.map(i => ui.mine[i]); ui.got = order.indexOf(ui.got); ui.sel = ui.sel == null ? null : order.indexOf(ui.sel); keepOrder(); sound.play('pick');
}
let drag = null, dragged = 0;
app.addEventListener('pointerdown', e => {
  const el = e.target.closest('.mine .tile'); if (!el || (e.pointerType === 'mouse' && e.button)) return;
  drag = { i: +el.dataset.v, el, id: e.pointerId, x: e.clientX, y: e.clientY, on: false };
});
addEventListener('pointermove', e => {
  if (!drag || e.pointerId !== drag.id) return;
  if (!drag.on) {
    if (Math.hypot(e.clientX - drag.x, e.clientY - drag.y) < 9) return;
    const b = drag.el.getBoundingClientRect(); drag.on = true; drag.dx = drag.x - b.left; drag.dy = drag.y - b.top;
    drag.ghost = drag.el.cloneNode(true); drag.ghost.className = 'tile ghost'; drag.ghost.style.setProperty('--tw', b.width + 'px'); document.body.append(drag.ghost); drag.el.classList.add('lifted');
    drag.caret = document.createElement('span'); drag.caret.className = 'caret'; app.querySelector('.mine').append(drag.caret); sound.play('pick');
  }
  e.preventDefault(); drag.ghost.style.transform = `translate(${e.clientX - drag.dx}px,${e.clientY - drag.dy}px) rotate(3deg) scale(1.08)`;
  const row = app.querySelector('.mine').getBoundingClientRect(), throwing = S.v?.opt?.discard && !ui.sent && e.clientY < row.top - 34;
  drag.throwing = throwing; drag.ghost.classList.toggle('throw', !!throwing); app.classList.toggle('dropping', !!throwing); drag.caret.hidden = !!throwing;
  let best = null; for (const t of app.querySelectorAll('.mine .tile')) { const b = t.getBoundingClientRect(), cx = b.left + b.width / 2, d = Math.hypot(e.clientX - cx, (e.clientY - b.top - b.height / 2) * 1.6); if (!best || d < best.d) best = { d, b, i: +t.dataset.v, after: e.clientX > cx }; }
  drag.to = best.i + (best.after ? 1 : 0);
  drag.caret.style.cssText = `left:${(best.after ? best.b.right : best.b.left) - row.left - 1}px;top:${best.b.top - row.top}px;height:${best.b.height}px`;
}, { passive: false });
function drop(e, cancel) {
  if (!drag || (e && e.pointerId !== drag.id)) return; const d = drag; drag = null; if (!d.on) return;
  d.ghost.remove(); app.classList.remove('dropping'); dragged = Date.now();
  if (!cancel) { if (d.throwing) { ui.gone = d.i; play({ type: 'discard', tile: ui.mine[d.i] }); } else if (d.to !== d.i && d.to !== d.i + 1) move(d.i, d.to); }
  render();
}
addEventListener('pointerup', e => drop(e)); addEventListener('pointercancel', e => drop(e, true));
app.addEventListener('keydown', e => {
  const el = e.target.closest?.('.mine .tile'), by = { ArrowLeft: -1, ArrowRight: 1 }[e.key]; if (!el || !by) return;
  const i = +el.dataset.v, to = i + by; if (to < 0 || to >= ui.mine.length) return; e.preventDefault(); move(i, by > 0 ? to + 1 : to); render(); app.querySelector(`.mine [data-v="${to}"]`)?.focus();
});

// ---------- Screens ----------
function home() {
  const code = net.cleanCode(location.hash.slice(1)), saved = disk.get('host'), solo = disk.get('solo');
  return `<div class="stack-l"><header class="stack">
    <div class="stage hero3d"></div>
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
    <div class="acts">${v.final ? '<button class="btn move gold" data-act="board">See final scores</button>' : H ? '<button class="btn move gold" data-act="deal">Next round</button>' : `<p>Waiting for ${esc(L.seats[0].name)} to start the next round.</p>`}
      <button class="btn move blue" data-act="peek">View table</button>${v.final ? '' : '<button class="btn move blue" data-act="board">Scoreboard</button>'}</div>
    ${H && !v.final ? `<form class="sheet">${rulesForm(L)}</form>` : ''}</section>`;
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
    <div class="acts">${v.final ? (H ? '<button class="btn move gold" data-act="deal">Play a new game</button><button class="btn move blue" data-act="extend">4 more rounds</button>' : `<p>Waiting for ${esc(L.seats[0].name)}.</p>`) : ''}<button class="btn move blue" data-act="board">${over ? 'Back to the round' : 'Back to the game'}</button>
      <button class="btn move blue" data-act="sharescore">Share scores</button></div></section>`;
}
function help() {
  const rows = ids => `<ul class="fans">${ids.map(id => `<li><span><b>${FAN[id].n}</b> ${FAN[id].w}</span><b class="num">${FAN[id].f}</b></li>`).join('')}</ul>`, table = S?.lobby?.rules?.table || 'half';
  return `<div class="over"><section class="panel" aria-label="How points work"><h2 class="plaque">How points work</h2><div class="why">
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
const COLORS = ['#b5483f', '#33709f', '#a8772b', '#6d55a0'];
const avatar = (L, i) => `<span class="face">${L.seats[i].computer ? robot(COLORS[i]) : portrait(L.seats[i].pic)}</span>`;
function status(v) {
  const name = i => esc(v.players[i].name), o = v.opt;
  if (v.phase === 'arrange') { const late = v.players.filter((p, i) => !p.ready && i !== v.seat).map(p => esc(p.name)); return o && !ui.sent ? 'Arrange your tiles, then tap Ready.' : `Waiting for ${late.join(', ') || 'the others'}.`; }
  if (ui.sent) return 'Sending your move…';
  if (v.phase === 'claim') {
    const what = `${v.last.from === v.seat ? 'You' : name(v.last.from)} ${v.last.robbing ? 'added' : 'discarded'} ${tileName(v.last.tile).toLowerCase()}${v.last.robbing ? ' to a kong' : ''}.`;
    return o ? `${what} Do you want it?` : `${what} Checking if anyone wants it.`;
  }
  if (o) return ui.sel != null ? `Discard ${tileName(ui.mine[ui.sel]).toLowerCase()}? Tap it again.` : 'Your turn. Drag a tile onto the table, or tap it.';
  return `${name(v.turn)} is thinking.`;
}
function table() {
  const v = S.v, o = ui.sent ? null : v.opt, L = S.lobby, over = v.phase === 'over', tips = !disk.get('notips'), adv = tips && !over ? v.tip : null;
  const call = i => (ui.call?.p === i && Date.now() < ui.call.until ? `<b class="call ${ui.call.big ? 'big' : ''}">${ui.call.text}</b>` : '');
  const plate = k => { const i = (v.seat + k) % 4, p = v.players[i];
    return `<div class="plate p${k} ${v.turn === i && v.phase === 'discard' ? 'on' : ''}">${avatar(L, i)}<span class="tag"><b><span class="ink">${'東南西北'[(i - v.dealer + 4) % 4]}</span> ${esc(k ? p.name : 'You')}</b><small>${i === v.dealer ? '<i>Dealer</i> ' : ''}${v.phase === 'arrange' ? (p.ready ? '<i>Ready</i>' : '…') : fmt(p.score)}${L.seats[i].away ? ', away' : ''}</small></span>${call(i)}</div>`; };
  const last = v.discards.length - 1, buttons = [], star = (type, tiles) => (adv?.a?.type === type && (!tiles || adv.a.tiles?.join() === tiles.join()) ? 'advised' : '');
  if (o) {
    if (o.ready) buttons.push('<button class="btn move gold" data-act="ready">I\'m ready</button><button class="btn move skip" data-act="sort">Sort for me</button>');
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
  return `<header class="hud"><button class="chip" data-act="menu" aria-expanded="${!!ui.menu}">Menu</button><button class="chip" data-act="board">Scores</button><span class="chip"><span><b>Round ${over ? v.history.length : v.history.length + 1}${v.length ? ` of ${v.length}` : ''}</b>, ${v.wall} left</span></span></header>
    ${ui.menu ? `<div class="sheet stack menu"><p>${L.solo ? 'Practice table.' : `Table ${net.showCode(L.code)}.`} ${WIND_NAMES[v.round]} is the table wind. A hand needs at least ${v.rules.minFan} fan to win.</p>
      <div class="opts">${[['music', 'Music', sound.on.music], ['fx', 'Sounds and voice', sound.on.fx], ['tips', 'Tips', tips], ['numbers', 'Numbers on tiles', !!disk.get('numbers')]].map(([k, n, on]) => `<button class="opt" data-act="set" data-v="${k}" aria-pressed="${on}">${n}: ${on ? 'on' : 'off'}</button>`).join('')}</div>
      <div class="row">${L.solo ? '' : '<button class="btn line" data-act="invite">Send link to friends</button>'}<button class="btn line" data-act="help">How points work</button></div><div class="row between"><button class="link danger" data-act="leave">Leave table</button><button class="link" data-act="menu">Close menu</button></div></div>` : ''}
    <section class="stage" data-act="zoom" aria-label="Table. ${last >= 0 ? `Last discard: ${tileName(v.discards[last].t)}` : 'No discards yet'}">
      ${plate(3)}${plate(2)}${plate(1)}
      ${no3d && !over ? `<div class="pool">${v.players.map(p => (p.melds.length || p.flowers.length ? `<div class="melds" title="${esc(p.name)}">${p.melds.map(meldHtml).join('')}${p.flowers.map(t => tile(t)).join('')}</div>` : '')).join('')}<div class="hand">${v.discards.map((d, i) => tile(d.t, i === last ? 'last' : '')).join('')}</div></div>` : ''}
      <span class="dropzone">Let go to discard</span>
    </section>
    ${warn ? `<p class="note warn" role="alert">${warn}</p>` : ''}
    <section class="dock ${o && (v.phase !== 'claim') ? 'on' : ''}" aria-label="Your tiles">
      ${buttons.length ? `<div class="do">${buttons.join('')}</div>` : ''}
      <div class="bar1">${plate(0)}<div class="say"><span role="status">${over ? '' : status(v)}</span>${info && !over ? `<span class="tip">${info}</span>` : ''}</div>${v.last && !over ? tile(v.last.tile, 'peek') : ''}<span class="clock" data-clock></span></div>
      ${advice ? `<p class="advice"><b>Tip</b> ${esc(advice)}</p>` : ''}
      ${over ? '<div class="row between"><button class="btn move gold" data-act="peek">Show the result</button></div>' : `<div class="hand mine">${ui.mine.map((t, i) => `<button class="tile ${ui.sel === i ? 'sel' : ''} ${i === ui.got ? 'got' : ''} ${i === hint ? 'hint' : ''}" data-act="tile" data-v="${i}" aria-label="${tileName(t)}${i === ui.got ? ', just drawn' : ''}${i === hint ? ', suggested discard' : ''}">${face(t)}</button>`).join('')}</div>`}
    </section>
    ${ui.board ? `<div class="over">${board(v)}</div>` : over && !ui.peek ? `<div class="over">${result(v)}</div>` : ''}`;
}
function joining() {
  const slow = Date.now() - guest.since > 12000 && !guest.heard;
  return `<div class="stack" style="padding-top:18vh"><h1>${guest.full ? 'This table is full' : guest.gone || slow ? 'Can\'t find that table' : 'Finding your seat…'}</h1>
    <p>${guest.full ? 'All four seats are taken.' : guest.gone || slow ? (guest.up ? `Check the code, and ask the host to keep the page open on their phone. Code: ${net.showCode(guest.code)}` : 'This network seems to block the game. Try mobile data instead of Wi-Fi, or the other way around.') : `Connecting to table ${net.showCode(guest.code)}.`}</p>
    <button class="btn line" data-act="leave">Back to start</button></div>`;
}
function render(fresh) {
  if (drag?.on) { stage(); return; } // finish the drag first, then redraw
  const a = document.activeElement, mark = a?.dataset?.act && [a.dataset.act, a.dataset.v];
  if (a && app.contains(a) && a.matches('input,select') && S && !fresh && ui.screen === 'lobby' && !S.v) return; // don't close an open menu
  ui.fresh = fresh === true;
  const inGame = !!S?.v; ui.screen = inGame ? 'table' : S ? 'lobby' : guest ? 'join' : 'home';
  const details = [...app.querySelectorAll('details')].map(d => d.open), key = ui.screen + (S?.v?.phase === 'over' ? S.v.handNo : ''), same = app.dataset.view === key + !!ui.help + !!ui.board;
  app.className = inGame ? 'game' : ui.screen; app.dataset.view = key + !!ui.help + !!ui.board;
  const typed = ui.screen === 'home' ? [...app.querySelectorAll('input[id]')].map(x => [x.id, x.value]) : []; // keep half-typed names and codes
  const scrolled = app.querySelector('.over')?.scrollTop;
  app.innerHTML = { home, lobby, table, join: joining }[ui.screen]() + (ui.help ? help() : '');
  for (const [id, value] of typed) { const x = document.getElementById(id); if (x && value) x.value = value; }
  if (scrolled && app.querySelector('.over')) app.querySelector('.over').scrollTop = scrolled;
  if (same) app.querySelectorAll('details').forEach((d, i) => { if (details[i]) d.open = true; }); else scrollTo(0, 0);
  if (mark) app.querySelector(`[data-act="${mark[0]}"]${mark[1] != null ? `[data-v="${CSS.escape(mark[1])}"]` : ''}`)?.focus({ preventScroll: true });
  stage(); clock();
}
function clock() {
  const el = app.querySelector('[data-clock]'); if (!el) return;
  const s = S?.clockAt ? Math.ceil((S.clockAt - Date.now()) / 1000) : null;
  if (s != null && s <= 5 && s > 0 && s !== clock.last && S.v?.opt) sound.play('tick'); clock.last = s;
  el.textContent = s == null || s > (S.v?.phase === 'arrange' ? 99 : 20) ? '' : Math.max(0, s); el.classList.toggle('low', s != null && s <= 10);
}
if (disk.get('pic') == null) disk.set('pic', Math.floor(Math.random() * COUNT));
setInterval(clock, 500); showNumbers(disk.get('numbers'));
let toastTimer;
function toast(text) { toastEl.innerHTML = `<div>${esc(text)}</div>`; clearTimeout(toastTimer); toastTimer = setTimeout(() => { toastEl.innerHTML = ''; }, 3500); }

// ---------- Actions ----------
const start = f => f.catch(e => { console.error(e); leave(); render(); toast('Could not open the table. Update your browser or try another one.'); });
const acts = {
  home: () => { history.replaceState(null, '', location.pathname); render(); },
  solo: () => { ui.solo = true; start(startHost()); }, resumesolo: () => start(startHost(disk.get('solo'))), resume: () => start(startHost(disk.get('host'))),
  deal: () => { ui.board = ui.peek = ui.cheered = false; deal(); }, menu: () => { ui.menu = !ui.menu; render(); }, zoom: () => table3d?.toggleZoom(), peek: () => { ui.peek = !ui.peek; render(); },
  set: k => { if (k === 'tips') disk.set('notips', !disk.get('notips')); else if (k === 'numbers') { disk.set('numbers', !disk.get('numbers')); showNumbers(disk.get('numbers')); } else sound.toggle(k); render(); },
  pic: v => { const f = app.querySelector('#name'); if (f?.value) disk.set('name', f.value.trim().slice(0, 14)); disk.set('pic', +v); render(); },
  help: () => { ui.help = !ui.help; ui.menu = false; render(); }, board: () => { ui.board = !ui.board; ui.menu = false; if (ui.board && S.v.final && !ui.cheered) { ui.cheered = true; confetti(); sound.play('win'); } render(); },
  ready: () => { sound.play('tile'); play({ type: 'ready' }); }, sort: () => { ui.mine = sortTiles(ui.mine); ui.got = -1; keepOrder(); sound.play('deal'); render(); }, extend: () => extend(),
  sharescore: async () => { const v = S.v, text = `Mahjong scores after ${v.history.length} rounds\n${[...v.players].sort((a, b) => b.score - a.score).map((p, i) => `${i + 1}. ${p.name}: ${fmt(p.score)}`).join('\n')}`; try { if (navigator.share) return await navigator.share({ text }); } catch (e) { if (e.name === 'AbortError') return; } navigator.clipboard?.writeText(text).then(() => toast('Scores copied. Paste them in your group chat.')); },
  leave: () => {
    if (H && !H.solo && H.seats.some(s => s.id) && !confirm('You are the host. If you leave, the game stops for everyone until you continue it.')) return;
    if (guest) { timers.forEach(clearInterval); guest.net?.send({ k: 'bye' }); disk.del('last'); }
    ui = {}; setTimeout(() => { leave(); history.replaceState(null, '', location.pathname); render(); }, guest ? 150 : 0);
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
app.addEventListener('change', e => {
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
