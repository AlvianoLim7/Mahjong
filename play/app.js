import * as E from './engine.js';
import { decide } from './bot.js';
import * as net from './net.js';
import { tile, hand, face } from '../js/tiles.js';
import { FAN, WINDS, WIND_NAMES, DEFAULT_RULES, tileName, sortTiles, isBonus } from '../js/scoring.js';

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
let audio;
addEventListener('pointerdown', () => { try { audio ||= new AudioContext(); if (audio.state === 'suspended') audio.resume(); } catch { /* no sound here */ } }, { passive: true });
function knock(when = 0, loud = 1) { // two hard tiles touching: a very short burst of filtered noise
  if (!audio || audio.state !== 'running' || disk.get('mute')) return;
  const t = audio.currentTime + when, n = Math.floor(audio.sampleRate * .06), buf = audio.createBuffer(1, n, audio.sampleRate), d = buf.getChannelData(0);
  for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * Math.exp(-i / n * 14);
  for (const [freq, q, vol] of [[2300 + Math.random() * 500, 3, .9], [5200, 2, .35], [700, 1.5, .5]]) {
    const src = audio.createBufferSource(), band = audio.createBiquadFilter(), g = audio.createGain();
    src.buffer = buf; band.type = 'bandpass'; band.frequency.value = freq; band.Q.value = q; g.gain.value = vol * loud; src.connect(band).connect(g).connect(audio.destination); src.start(t);
  }
}
function chime() {
  if (!audio || audio.state !== 'running' || disk.get('mute')) return;
  [523, 659, 784, 1047].forEach((f, i) => { const o = audio.createOscillator(), g = audio.createGain(), t = audio.currentTime + i * .11; o.type = 'triangle'; o.frequency.value = f; g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(.16, t + .02); g.gain.exponentialRampToValueAtTime(.001, t + .7); o.connect(g).connect(audio.destination); o.start(t); o.stop(t + .75); });
}
const CALLS = { pung: 'Pung!', chow: 'Chow!', kong: 'Kong!', win: 'Win!' };
function react(before, v) {
  if (!before || before.tick === v.tick) return;
  if (v.handNo !== before.handNo) { ui.peek = false; table3d?.resetZoom(); for (let i = 0; i < 9; i++) knock(i * .07 + Math.random() * .03, .35); return; }
  const e = v.event;
  if (CALLS[e?.type] && (before.event?.type !== e.type || before.event?.p !== e.p || v.phase === 'over')) {
    ui.call = { p: e.p, text: CALLS[e.type], until: Date.now() + 1500 }; setTimeout(render, 1550);
    if (e.type === 'win') chime(); else { knock(); knock(.07, .8); knock(.13, .8); }
  } else if (v.discards.length > before.discards.length) knock(0, .9);
}

let H = null, guest = null; // H: this phone runs the game. guest: we joined someone else's.
let S = null, ui = {}, timers = [];  // S: what we may see { lobby, v, clockAt }
const every = (ms, f) => timers.push(setInterval(f, ms));

// ---------- Host ----------
const AWAY = 16000;
async function startHost(saved) {
  leave(); H = saved || { code: net.newCode(), rules: { ...DEFAULT_RULES, minFan: 3 }, limit: 60, seats: [{ name: disk.get('name') || 'Host' }, {}, {}, {}], G: null, rev: 1, me: ui.solo ? null : await net.newIdentity(), solo: ui.solo };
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
const lobbyFor = i => ({ code: H.code, started: !!H.G, you: i, rules: H.rules, limit: H.limit, solo: H.solo,
  seats: H.seats.map((s, k) => ({ name: seatName(k), computer: !!k && !s.id, away: !!s.id && Date.now() - s.seen > AWAY })) });
const packFor = i => ({ rev: H.rev, lobby: lobbyFor(i), v: H.G ? E.view(H.G, i) : null, left: H.deadline ? Math.max(0, H.deadline - Date.now()) : null });
function saveHost() { const { net: _, up, deadline, botAt, ...rest } = H; disk.set(H.solo ? 'solo' : 'host', rest); }
function changed() {
  H.rev++;
  if (H.G) H.G.names = H.seats.map((_, i) => seatName(i));
  if (H.tick !== H.G?.tick || !H.deadline) {
    H.tick = H.G?.tick;
    H.deadline = H.limit && H.G && H.G.phase !== 'over' && !H.solo ? Date.now() + H.limit * 1000 : null;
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
    H.seats[i] = { id, name, seen: Date.now() }; toast(`${name} joined`);
    return changed();
  }
  const s = H.seats[i]; s.seen = Date.now();
  if (m.k === 'bye') { H.seats[i] = {}; toast(`${s.name} left. The computer takes over.`); return changed(); }
  if (m.k === 'act' && H.G && m.tick === H.G.tick && E.act(H.G, i, m.a)) return changed();
  // Always answer, and take a step: browsers slow down timers in a background tab, but not messages.
  H.net.send(id, m.rev !== H.rev ? packFor(i) : { ok: true });
  hostTick();
}
const deal = () => { H.G ||= E.newGame(H.seats.map((_, i) => seatName(i)), H.rules); H.G.rules = { ...H.rules }; E.startHand(H.G); H.deadline = null; changed(); };

// ---------- Friend ----------
async function startGuest(code) {
  leave(); history.replaceState(null, '', location.pathname + location.search + '#' + code);
  if (!asGuest) disk.set('last', code); // so a refresh goes straight back to the seat
  let me = asGuest ? JSON.parse(sessionStorage.getItem('mjo:id') || 'null') : disk.get('id');
  if (!me) { me = await net.newIdentity(); if (asGuest) sessionStorage.setItem('mjo:id', JSON.stringify(me)); else disk.set('id', me); }
  const g = guest = { code, up: 0, heard: 0, since: Date.now(), rev: 0, pending: null };
  const hi = () => g.net.send({ k: 'hi', name: disk.get('name'), rev: g.rev });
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
  const before = S?.v; S = { ...m, clockAt: m.left == null ? null : Date.now() + m.left };
  const v = S.v;
  if (!before || !v || before.tick !== v.tick) { ui.sel = null; ui.sent = false; }
  if (v?.opt && before?.tick !== v.tick) { navigator.vibrate?.(v.opt.win != null ? [80, 60, 80] : 40); }
  document.title = v?.opt ? 'Your turn! Mahjong table' : 'Mahjong table';
  if (v) react(before, v);
  render(before && v && before.discards.length < v.discards.length);
}
function play(a) {
  if (!S?.v || ui.sent) return;
  if (H) { if (E.act(H.G, 0, a)) changed(); return; }
  ui.sent = true; guest.pending = { k: 'act', tick: S.v.tick, a, rev: guest.rev }; guest.net.send(guest.pending); render();
}
function leave() { timers.forEach(clearInterval); timers = []; H?.net?.close(); guest?.net?.close(); H = guest = S = null; document.title = 'Mahjong table'; }
let awake; async function keepAwake() { try { if (document.visibilityState === 'visible') awake = await navigator.wakeLock?.request('screen'); } catch { /* not allowed on this phone */ } }
document.addEventListener('visibilitychange', () => { if ((H && !H.solo) || guest) keepAwake(); });

// ---------- Screens ----------
function home() {
  const code = net.cleanCode(location.hash.slice(1)), saved = disk.get('host'), solo = disk.get('solo');
  return `<div class="stack-l"><header class="stack">
    <div class="stage hero3d"></div>
    <h1>${code ? 'Your friend saved you a seat' : 'Mahjong night, from anywhere'}</h1>
    <p>Hong Kong rules for up to four friends. Empty seats are played by the computer, and the game counts the points for you.</p></header>
    <form class="sheet stack" data-form="${code ? 'join' : 'host'}">
      <div><label for="name">Your name</label><input id="name" name="name" type="text" maxlength="14" required autocomplete="nickname" value="${esc(disk.get('name') || '')}"></div>
      ${code ? `<input type="hidden" name="code" value="${code}"><button class="btn main wide">Join table ${net.showCode(code)}</button>` : '<button class="btn main wide">Open a table for friends</button>'}
    </form>
    ${code ? '<button class="link" data-act="home">Open my own table instead</button>' : `
    <form class="row code" data-form="code"><label class="vh" for="code">Table code</label>
      <input class="grow" id="code" name="code" type="text" maxlength="9" placeholder="Code" autocomplete="off" required><button class="btn line">Join table</button></form>
    ${saved ? `<div class="note row between"><span>Your table ${net.showCode(saved.code)} is still open.</span><button class="btn line" data-act="resume">Continue it</button></div>` : ''}
    <div class="row"><button class="btn line grow" data-act="solo">Practice against the computer</button>${solo?.G ? '<button class="btn line grow" data-act="resumesolo">Continue practice</button>' : ''}</div>
    <p><a href="../#guide">Learn the points</a></p>`}</div>`;
}
const pick = (name, label, value, options, help = '') => `<div><label for="${name}">${label}</label><select id="${name}" name="${name}">${options.map(([v, t]) => `<option value="${v}" ${String(v) === String(value) ? 'selected' : ''}>${t}</option>`).join('')}</select>${help ? `<p class="help">${help}</p>` : ''}</div>`;
const rulesForm = L => `<details ${ui.rules ? 'open' : ''} data-rules><summary>House rules</summary><div class="stack">
  ${pick('minFan', 'Fewest fan needed to win', L.rules.minFan, [[0, 0], [1, '1 (easiest while learning)'], [2, 2], [3, '3 (most common)'], [4, 4], [5, 5]])}
  ${pick('maxFan', 'Most fan a hand can count', L.rules.maxFan, [[8, 8], [10, '10 (common)'], [13, 13]])}
  ${pick('pay', 'When someone wins off a discard', L.rules.pay, [['discarder', 'Only the discarder pays'], ['shared', 'Discarder pays half, the others a quarter each']])}
  ${pick('table', 'How points grow', L.rules.table, [['half', 'Slower after 4 fan'], ['full', 'Double every fan']])}
  ${pick('flowers', 'Flower and season tiles', L.rules.flowers, [[true, 'Play with them'], [false, 'Leave them out']])}
  ${pick('sevenPairs', 'Seven pairs', L.rules.sevenPairs, [[true, 'Counts, 4 fan'], [false, 'Not allowed']])}
  ${L.solo ? '' : pick('limit', 'Time for each move', L.limit, [[30, '30 seconds'], [60, '1 minute'], [120, '2 minutes'], [0, 'No limit']], 'When time runs out, the computer makes the move.')}
  <p class="help">Changes count from the next hand.</p></div></details>`;
const link = () => `${location.origin}${location.pathname}#${S.lobby.code}`;
function lobby() {
  const L = S.lobby;
  return `<div class="stack"><button class="link back" data-act="leave">Leave table</button>
    ${L.solo ? '<h1>Practice table</h1>' : `<p>Table code</p><p class="codebig">${net.showCode(L.code)}</p>
    ${H ? `<button class="btn main wide" data-act="invite">Send link to friends</button>${H.up ? '' : '<p class="note" role="status">Connecting. Friends can join in a moment.</p>'}` : ''}`}
    <section class="sheet"><h2>Seats</h2>${L.seats.map((s, i) => `<div class="seatrow">${tile(WINDS[i])}<span class="grow"><b>${esc(s.name)}</b>${i === L.you ? ' (you)' : ''}</span>
      <span class="soft small">${s.computer ? 'open seat' : s.away ? 'connection lost' : i ? 'ready' : 'host'}</span></div>`).join('')}</section>
    ${H ? `<section class="sheet stack"><form>${rulesForm(L)}</form><button class="btn main wide" data-act="deal">Start the game</button><p class="help">${L.solo ? '' : 'Open seats are played by the computer. Friends can still take one later.'}</p></section>`
      : `<p>Waiting for ${esc(L.seats[0].name)} to start. You need ${L.rules.minFan} fan to win at this table. <a href="../#guide">Learn the points</a></p>`}</div>`;
}
const meldHtml = m => `<span class="meld">${m.hidden ? (m.tiles.length ? `<span class="tile down"></span>${tile(m.tiles[0])}${tile(m.tiles[0])}<span class="tile down"></span>` : '<span class="tile down"></span>'.repeat(4)) : m.tiles.map(t => tile(t)).join('')}</span>`;
function result(v) {
  const r = v.result, n = i => esc(v.players[i].name);
  const extra = r.type === 'win' && r.sets ? `<div class="sets">${r.sets.map(x => hand(x.tiles)).join('')}${hand([r.pair, r.pair])}</div>` : r.type === 'win' ? hand(sortTiles(v.players[r.winner].hand), 'shown') : '';
  return `<section class="sheet stack"><h2>${r.type === 'draw' ? 'Nobody won. The wall is empty.' : `${r.winner === v.seat ? 'You win' : `${n(r.winner)} wins`} with ${r.fan} fan`}</h2>
    ${r.type === 'win' ? `<p>${r.from == null ? 'Drew' : `${r.from === v.seat ? 'You' : n(r.from)} gave away`} the ${tileName(r.tile).toLowerCase()}${r.from == null ? ' from the wall, so everyone pays.' : '.'}</p>${extra}
    <ul class="list">${r.items.map(i => `<li class="fan"><b>${FAN[i.id].n} <span class="zh soft">${FAN[i.id].zh}</span></b><b class="num">${i.fan}</b><p>${FAN[i.id].w}</p></li>`).join('') || '<li>No patterns, a "chicken hand".</li>'}</ul>${r.raw > r.fan ? `<p>Worth ${r.raw}, but this table stops at ${v.rules.maxFan}.</p>` : ''}` : ''}
    <table><tr><th>Player</th><th>This hand</th><th>Total</th></tr>${v.players.map((p, i) => `<tr><td>${n(i)}</td><td class="${r.deltas[i] < 0 ? 'minus' : r.deltas[i] ? 'plus' : ''}">${signed(r.deltas[i])}</td><td><b>${fmt(p.score)}</b></td></tr>`).join('')}</table>
    ${H ? '<button class="btn main wide" data-act="deal">Deal next hand</button>' : `<p><b>Waiting for ${esc(S.lobby.seats[0].name)} to deal the next hand.</b></p>`}
    <details><summary>See everyone's tiles</summary><div class="stack">${v.players.map((p, i) => `<div><b>${n(i)}</b><div class="melds shown">${p.melds.map(meldHtml).join('')}${hand(p.hand, 'shown')}</div></div>`).join('')}</div></details>
    ${H ? `<form>${rulesForm(S.lobby)}</form>` : ''}</section>`;
}
function status(v) {
  const name = i => esc(v.players[i].name), o = v.opt;
  if (ui.sent) return 'Sending your move…';
  if (v.phase === 'claim') {
    const what = `${v.last.from === v.seat ? 'You' : name(v.last.from)} ${v.last.robbing ? 'added' : 'discarded'} ${tileName(v.last.tile).toLowerCase()}${v.last.robbing ? ' to a kong' : ''}.`;
    return o ? `${what} Do you want it?` : `${what} Checking if anyone wants it.`;
  }
  if (o) return ui.sel != null ? `Discard ${tileName(v.hand[ui.sel]).toLowerCase()}? Tap it again.` : 'Your turn. Tap a tile to discard.';
  return `${name(v.turn)} is thinking.`;
}
const COLORS = ['#d8453e', '#2f7fd1', '#e29a1f', '#8a5bd0'];
const avatar = (v, i) => `<span class="face" style="--c:${COLORS[i]}">${S.lobby.seats[i].computer ? '<svg viewBox="0 0 24 24"><path d="M12 3v3M6 8h12a2 2 0 0 1 2 2v7a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2v-7a2 2 0 0 1 2-2z" fill="none" stroke="#fff" stroke-width="2"/><circle cx="9" cy="13" r="1.6" fill="#fff"/><circle cx="15" cy="13" r="1.6" fill="#fff"/></svg>' : esc([...v.players[i].name][0] || '?')}</span>`;
function table() {
  const v = S.v, o = ui.sent ? null : v.opt, L = S.lobby, over = v.phase === 'over';
  const gotAt = v.drawn ? v.hand.lastIndexOf(v.drawn) : -1;
  const order = v.hand.map((t, i) => i).sort((a, b) => (a === gotAt) - (b === gotAt) || tileOrder(v.hand[a]) - tileOrder(v.hand[b]));
  const call = i => (ui.call?.p === i && Date.now() < ui.call.until ? `<b class="call ${ui.call.text === 'Win!' ? 'big' : ''}">${ui.call.text}</b>` : '');
  const plate = k => { const i = (v.seat + k) % 4, p = v.players[i];
    return `<div class="plate p${k} ${v.turn === i && v.phase === 'discard' ? 'on' : ''}">${avatar(v, i)}<span class="tag"><b>${esc(k ? p.name : 'You')}</b><small>${i === v.dealer ? '<i>Dealer</i> ' : ''}${fmt(p.score)}${L.seats[i].away ? ', away' : ''}</small></span>${call(i)}</div>`; };
  const last = v.discards.length - 1, buttons = [];
  if (o) {
    if (o.win != null) buttons.push(`<button class="btn move win" data-act="win">Win, ${o.win} fan</button>`);
    if (v.phase === 'claim') {
      const t = v.last.tile;
      if (o.kong) buttons.push(`<button class="btn move kong" data-act="kong">Kong ${hand([t, t, t, t])}</button>`);
      if (o.pung) buttons.push(`<button class="btn move pung" data-act="pung">Pung ${hand([t, t, t])}</button>`);
      (o.chow || []).forEach(r => buttons.push(`<button class="btn move chow" data-act="chow" data-v="${r.join()}">Chow ${hand(sortTiles([...r, t]))}</button>`));
      buttons.push('<button class="btn move skip" data-act="pass">Skip</button>');
    } else {
      o.kongs.forEach(t => buttons.push(`<button class="btn move kong" data-act="selfkong" data-v="${t}">Kong ${hand([t])}</button>`));
      if (ui.sel != null) buttons.push(`<button class="btn move throw" data-act="discard">Discard ${hand([v.hand[ui.sel]])}</button>`);
    }
  }
  const tip = o?.short != null ? `Complete, but only ${o.short} fan. This table needs ${v.rules.minFan}.`
    : v.waits.length ? `Waiting for ${v.waits.map(w => `${tile(w.t)} ${w.enough ? `${w.fan} fan` : `only ${w.fan} fan`}${w.left ? '' : ', none left'}`).join(' ')}` : '';
  const warn = guest?.gone ? `No signal from ${esc(L.seats[0].name)}'s phone. The game continues when they open the page again.` : H && !H.solo && !H.up ? 'Your internet dropped. Reconnecting.' : '';
  return `<header class="hud"><button class="chip" data-act="menu" aria-expanded="${!!ui.menu}">Menu</button><span class="chip"><span><b>${WIND_NAMES[v.round]} round</b>, hand ${v.handNo}, ${v.wall} left</span></span></header>
    ${ui.menu ? `<div class="sheet stack menu"><p>${L.solo ? 'Practice table.' : `Table ${net.showCode(L.code)}.`} You need ${v.rules.minFan} fan to win.</p><div class="row">${L.solo ? '' : '<button class="btn line" data-act="invite">Send link to friends</button>'}<a class="btn line" href="../#guide" target="_blank" rel="noopener">Learn the points</a><button class="btn line" data-act="mute">${disk.get('mute') ? 'Turn sound on' : 'Turn sound off'}</button></div><div class="row between"><button class="link danger" data-act="leave">Leave table</button><button class="link" data-act="menu">Close menu</button></div></div>` : ''}
    <section class="stage" data-act="zoom" aria-label="Table. ${last >= 0 ? `Last discard: ${tileName(v.discards[last].t)}` : 'No discards yet'}">
      ${plate(3)}${plate(2)}${plate(1)}
      ${no3d && !over ? `<div class="pool">${v.players.map((p, i) => (p.melds.length || p.flowers.length ? `<div class="melds" title="${esc(p.name)}">${p.melds.map(meldHtml).join('')}${p.flowers.map(t => tile(t)).join('')}</div>` : '')).join('')}<div class="hand">${v.discards.map((d, i) => tile(d.t, i === last ? 'last' : '')).join('')}</div></div>` : ''}
    </section>
    ${warn ? `<p class="note warn" role="alert">${warn}</p>` : ''}
    <section class="dock ${v.turn === v.seat && v.phase === 'discard' ? 'on' : ''}" aria-label="Your tiles">
      ${buttons.length ? `<div class="do">${buttons.join('')}</div>` : ''}
      <div class="bar1">${plate(0)}<div class="say"><span role="status">${over ? '' : status(v)}</span>${tip && !over ? `<span class="tip">${tip}</span>` : ''}</div>${v.last && !over ? tile(v.last.tile, 'peek') : ''}<span class="clock" data-clock></span></div>
      ${over ? '<div class="row between"><button class="btn move skip" data-act="peek">' + (ui.peek ? 'Show the result' : 'Look at the table') + '</button></div>' : `<div class="hand mine">${order.map(i => `<button class="tile ${ui.sel === i ? 'sel' : ''} ${i === gotAt ? 'got' : ''}" data-act="tile" data-v="${i}" ${o?.discard ? '' : 'disabled'} aria-label="${tileName(v.hand[i])}${i === gotAt ? ', just drawn' : ''}">${face(v.hand[i])}</button>`).join('')}</div>`}
    </section>
    ${over && !ui.peek ? `<div class="over">${result(v)}</div>` : ''}`;
}
const tileOrder = t => (isBonus(t) ? 99 : 'msp'.indexOf(t[1]) >= 0 && t[1] ? 'msp'.indexOf(t[1]) * 10 + +t[0] : 30 + 'ESWNRGB'.indexOf(t));
function joining() {
  const slow = Date.now() - guest.since > 12000 && !guest.heard;
  return `<div class="stack" style="padding-top:18vh"><h1>${guest.full ? 'This table is full' : guest.gone || slow ? 'Can\'t find that table' : 'Finding your seat…'}</h1>
    <p>${guest.full ? 'All four seats are taken.' : guest.gone || slow ? (guest.up ? `Check the code, and ask the host to keep the page open on their phone. Code: ${net.showCode(guest.code)}` : 'This network seems to block the game. Try mobile data instead of Wi-Fi, or the other way around.') : `Connecting to table ${net.showCode(guest.code)}.`}</p>
    <button class="btn line" data-act="leave">Back to start</button></div>`;
}
function render(fresh) {
  const a = document.activeElement, mark = a?.dataset?.act && [a.dataset.act, a.dataset.v];
  if (a && app.contains(a) && a.matches('input,select') && S && !fresh && ui.screen === 'lobby' && !S.v) return; // don't close an open menu
  ui.fresh = fresh === true;
  const inGame = !!S?.v; ui.screen = inGame ? 'table' : S ? 'lobby' : guest ? 'join' : 'home';
  const details = [...app.querySelectorAll('details')].map(d => d.open), key = ui.screen + (S?.v?.phase === 'over' ? S.v.handNo : ''), same = app.dataset.view === key;
  app.className = inGame ? 'game' : ''; app.dataset.view = key;
  const scrolled = app.querySelector('.over')?.scrollTop;
  app.innerHTML = { home, lobby, table, join: joining }[ui.screen]();
  if (scrolled && app.querySelector('.over')) app.querySelector('.over').scrollTop = scrolled;
  if (same) app.querySelectorAll('details').forEach((d, i) => { if (details[i]) d.open = true; }); else scrollTo(0, 0);
  if (mark) app.querySelector(`[data-act="${mark[0]}"]${mark[1] != null ? `[data-v="${CSS.escape(mark[1])}"]` : ''}`)?.focus({ preventScroll: true });
  stage(); clock();
}
function clock() {
  const el = app.querySelector('[data-clock]'); if (!el) return;
  const s = S?.clockAt ? Math.ceil((S.clockAt - Date.now()) / 1000) : null;
  el.textContent = s == null || s > 20 ? '' : Math.max(0, s); el.classList.toggle('low', s != null && s <= 10);
}
setInterval(clock, 500);
let toastTimer;
function toast(text) { toastEl.innerHTML = `<div>${esc(text)}</div>`; clearTimeout(toastTimer); toastTimer = setTimeout(() => { toastEl.innerHTML = ''; }, 3500); }

// ---------- Actions ----------
const start = f => f.catch(e => { console.error(e); leave(); render(); toast('Could not open the table. Update your browser or try another one.'); });
const acts = {
  home: () => { history.replaceState(null, '', location.pathname); render(); },
  solo: () => { ui.solo = true; start(startHost()); }, resumesolo: () => start(startHost(disk.get('solo'))), resume: () => start(startHost(disk.get('host'))),
  deal: () => deal(), menu: () => { ui.menu = !ui.menu; render(); }, zoom: () => table3d?.toggleZoom(), peek: () => { ui.peek = !ui.peek; render(); },
  mute: () => { disk.set('mute', !disk.get('mute')); render(); },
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
  tile: v => { if (ui.sel === +v) return acts.discard(); ui.sel = +v; render(); },
  discard: () => play({ type: 'discard', tile: S.v.hand[ui.sel] }),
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
  if (name === 'limit') H.limit = +value; else H.rules = { ...H.rules, [name]: ['minFan', 'maxFan'].includes(name) ? +value : value === 'true' ? true : value === 'false' ? false : value };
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
