import * as R from './scoring.js?v=myamaxar';
import { tile, hand, face, showNumbers } from './tiles.js?v=myamaxar';
showNumbers(true);
import * as store from './store.js?v=myamaxar';
import { getKey, setKey, shrink, readTiles } from './reader.js?v=myamaxar';

const app = document.getElementById('app'), toastEl = document.getElementById('toast');
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const fmt = n => (n < 0 ? '−' : '') + Math.abs(n).toLocaleString('en', { maximumFractionDigits: 2 });
const signed = n => (n > 0 ? '+' : '') + fmt(n);
const money = (n, r) => `${n < 0 ? '−' : ''}${r.currency || 'Rp'} ${Math.abs(n * r.unit).toLocaleString('id-ID', { maximumFractionDigits: 2 })}`;
const plural = (n, w) => `${fmt(n)} ${w}${n === 1 || w === 'fan' ? '' : 's'}`;
const day = t => new Date(t).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' });
const time = t => new Date(t).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });
const cls = n => (n < 0 ? 'minus' : n > 0 ? 'plus' : '');

let ui = { view: 'home' }, room = null, stop = null, visit = 0;

// ---------- Room data ----------
const nights = () => Object.entries(room?.data?.nights || {}).sort(([a], [b]) => (a < b ? -1 : 1)).map(([id, n]) => ({
  id, ...n, rules: { ...R.DEFAULT_RULES, ...n.rules },
  hands: Object.entries(n.hands || {}).sort(([a], [b]) => (a < b ? -1 : 1)).map(([id, h]) => ({ id, ...h })) }));
const current = () => { const a = nights(); return a.find(n => n.id === ui.night) || a[a.length - 1]; };
const totals = n => n.hands.reduce((t, h) => t.map((v, i) => v + (h.deltas?.[i] || 0)), [0, 0, 0, 0]);
const PRACTICE = { players: R.WIND_NAMES.map(w => `${w} seat`), rules: R.DEFAULT_RULES, hands: [] };

function write(path, value, done, undo) {
  // Firebase queues the write while offline, so don't wait for it before moving on.
  store.save(room.code, path, value).catch(e => toast(/permission/i.test(e.message) ? 'Not saved. Only the room leader can change scores.' : `Not saved. ${e.message}`));
  if (done) toast(done, undo);
}

// ---------- Screens ----------
function home() {
  const rooms = store.knownRooms();
  return `<div class="stack-l">
    <header class="stack">
      ${hand(['R', 'R', 'R', '3p', '4p', '5p', '7s', '7s', '7s'], 'hero')}
      <h1>Photograph the winning hand. Get the points.</h1>
      <p>Hong Kong mahjong scoring for people who don't know the scoring. One person keeps the score, and the site works out who owes whom.</p>
    </header>
    <section class="stack">
      <button class="btn main wide" data-act="setup">Start a room</button>
      ${store.live ? `<form class="row code" data-form="join">
        <label class="vh" for="code">Room code</label>
        <input class="grow" style="width:auto" id="code" name="code" type="text" maxlength="6" placeholder="Code" autocomplete="off" autocapitalize="characters" required>
        <button class="btn line">Join room</button>
      </form>` : ''}
    </section>
    ${rooms.length ? `<section><h2>Your rooms</h2><ul class="list sheet" style="margin-top:12px">${rooms.map(r => `<li class="row between">
      <a class="grow" href="#r/${r.code}">${store.live ? `<b>${r.code}</b><br><span class="soft small">${esc(r.names)}</span>` : `<b>${esc(r.names)}</b><br><span class="soft small">Last opened ${day(r.seen)}</span>`}</a>
      <button class="link" data-act="forget" data-v="${r.code}" aria-label="Remove room ${r.code}">Remove</button></li>`).join('')}</ul></section>` : ''}
    <section class="row">
      <a class="btn line grow" href="play/">Play online</a><a class="btn line grow" href="#practice">Count one hand</a><a class="btn line grow" href="#guide">Learn the points</a>
    </section>
  </div>`;
}

const field = (name, label, value, attr = '', help = '') => `<div><label for="${name}">${label}</label><input id="${name}" name="${name}" value="${esc(value)}" ${attr}>${help ? `<p class="help">${help}</p>` : ''}</div>`;
const choose = (name, label, value, options, help = '') => `<div><label for="${name}">${label}</label><select id="${name}" name="${name}">${options.map(([v, t]) => `<option value="${v}" ${String(v) === String(value) ? 'selected' : ''}>${t}</option>`).join('')}</select>${help ? `<p class="help">${help}</p>` : ''}</div>`;

function setup() {
  const edit = ui.mode === 'edit', n = current(), r = n?.rules || R.DEFAULT_RULES, p = n?.players || ['', '', '', ''];
  return `<button class="link back" data-act="close">Back</button>
  <form class="sheet bleed stack" data-form="setup">
    <h2>${edit ? 'Names and house rules' : ui.mode === 'night' ? 'New game night' : 'Who is playing?'}</h2>
    <p>${edit ? 'Rule changes only count for hands you score from now on.' : 'Enter names in seat order. East deals first, then go around to the right (counter-clockwise).'}</p>
    ${R.WIND_NAMES.map((w, i) => field('p' + i, edit ? `Started as ${w}` : w, p[i], 'type="text" maxlength="16" required autocomplete="off"')).join('')}
    ${field('unit', 'Money per point, in rupiah', r.unit || '', 'type="number" min="0" step="any" inputmode="decimal" placeholder="0"', 'Leave empty to count points only. At 500, a normal 3-fan win off a discard is worth Rp 4.000.')}
    <details ${edit ? 'open' : ''}><summary>House rules</summary><div class="stack">
      ${choose('minFan', 'Fewest fan needed to win', r.minFan, [0, 1, 2, 3, 4, 5].map(v => [v, v === 3 ? '3 (most common)' : v]), 'Nobody reaching it? Lower this to 1 while you learn.')}
      ${choose('maxFan', 'Most fan a hand can count', r.maxFan, [[8, 8], [10, '10 (common)'], [13, 13]])}
      ${choose('pay', 'When someone wins off a discard', r.pay, [['discarder', 'Only the discarder pays'], ['shared', 'Discarder pays half, the others a quarter each']])}
      ${choose('table', 'How points grow', r.table, [['half', 'Slower after 4 fan (10 fan = 128)'], ['full', 'Double every fan (10 fan = 1,024)']], 'Doubling gets expensive very quickly.')}
      ${choose('flowers', 'Flower and season tiles', r.flowers, [[true, 'We play with them'], [false, 'We leave them out']])}
      ${choose('sevenPairs', 'Seven pairs', r.sevenPairs, [[true, 'Counts, 4 fan'], [false, 'Not allowed']])}
    </div></details>
    <button class="btn main wide ${ui.busy ? 'busy' : ''}" ${ui.busy ? 'disabled' : ''}>${edit ? 'Save changes' : ui.mode === 'night' ? 'Start game night' : 'Start room'}</button>
    ${ui.error ? `<p class="err" role="alert">${esc(ui.error)}</p>` : ''}
  </form>`;
}

function handLine(h, n) {
  if (h.type === 'draw') return 'Nobody won';
  if (h.type === 'manual') return esc(h.note || 'Points changed by hand');
  const w = esc(n.players[h.winner]);
  return `${w} won ${plural(h.fan, 'fan')}, ${h.from == null ? 'drew it' : `off ${esc(n.players[h.from])}`}`;
}
function roomView() {
  const n = current(), all = nights(), lead = room.leader;
  if (!n) return `<p class="wait">This room has no games yet.</p>`;
  const t = totals(n), d = R.nextDeal(n.hands), latest = n.id === all[all.length - 1].id, r = n.rules, debts = R.settle(t);
  const everyone = {};
  all.forEach(x => totals(x).forEach((v, i) => { const e = everyone[x.players[i]] ||= { p: 0, m: 0 }; e.p += v; e.m += v * x.rules.unit; }));
  return `<div class="stack">
    <div class="row between"><a class="back" href="#">All rooms</a>${store.live ? `<button class="btn line" data-act="invite">Invite, code ${room.code}</button>` : ''}</div>
    ${room.online ? '' : '<p class="note" role="status">You are offline. New scores are sent when the internet is back. Keep this page open.</p>'}
    ${latest ? '' : `<p class="note">Looking at ${day(n.created)}. <button class="link" data-act="night" data-v="">Back to the latest night</button></p>`}
    <section class="table" aria-label="Scores">
      ${n.players.map((p, i) => `<div class="seat s${i}"><div class="name">${tile(R.WINDS[(i - d.dealer + 4) % 4])}<span>${esc(p)}</span></div>
        <div class="big">${fmt(t[i])}</div>${i === d.dealer ? '<span class="dealer">Dealer</span>' : ''}</div>`).join('')}
      <div class="centre">${tile(R.WINDS[d.round])}<span>${R.WIND_NAMES[d.round]} round<br>Hand ${n.hands.length + 1}</span></div>
    </section>
    ${lead && latest ? `<button class="btn main wide" data-act="score">Score a win</button>
      <div class="row"><button class="btn line grow" data-act="draw">Nobody won</button><button class="btn line grow" data-act="manual">Enter points</button></div>`
      : lead ? '' : '<p class="soft">You are watching. Scores appear here as the leader saves them.</p>'}
    <section class="sheet stack">
      <h2>Settle up</h2>
      ${debts.length ? `<div>${debts.map(x => `<div class="pay"><span>${esc(n.players[x.from])} pays ${esc(n.players[x.to])}</span><b>${r.unit ? money(x.v, r) : plural(x.v, 'point')}</b></div>`).join('')}</div>` : '<p>All even. Nobody owes anything.</p>'}
      ${debts.length ? `<div class="row between"><button class="btn line" data-act="share">Share result</button>
        ${lead ? `<button class="link" data-act="paid">${n.paid ? 'Paid. Undo' : 'Mark as paid'}</button>` : n.paid ? '<b class="plus">Paid</b>' : ''}</div>` : ''}
    </section>
    <section class="sheet stack">
      <h2>Hands</h2>
      ${n.hands.length ? `<ul class="list">${[...n.hands].reverse().map(h => `<li><details><summary><span class="grow">${handLine(h, n)}</span><span class="soft small">${time(h.t)}</span></summary>
        <div class="stack">${h.tiles ? hand(h.tiles, 'tiny') : ''}
        ${h.items ? `<p class="small">${h.items.map(i => `${esc(R.FAN[i.id]?.n)} ${i.fan}`).join(', ')}</p>` : ''}
        <div>${n.players.map((p, i) => `<div class="pay"><span>${esc(p)}</span><b class="${cls(h.deltas?.[i])}">${signed(h.deltas?.[i] || 0)}</b></div>`).join('')}</div>
        ${lead ? `<button class="link danger" data-act="delete" data-v="${h.id}">Delete this hand</button>` : ''}</div></details></li>`).join('')}</ul>` : `<p>${lead ? 'Play a hand, then score the winner here.' : 'No hands saved yet.'}</p>`}
    </section>
    ${all.length > 1 ? `<section class="sheet stack"><h2>All game nights</h2>
      <table><tr><th>Player</th><th>Points</th>${r.unit ? '<th>Money</th>' : ''}</tr>${Object.entries(everyone).sort((a, b) => b[1].p - a[1].p).map(([p, v]) => `<tr><td>${esc(p)}</td><td class="${cls(v.p)}">${signed(v.p)}</td>${r.unit ? `<td>${money(v.m, { currency: r.currency, unit: 1 })}</td>` : ''}</tr>`).join('')}</table>
      <ul class="list">${[...all].reverse().map(x => `<li class="row between"><button class="link" data-act="night" data-v="${x.id}">${day(x.created)}</button><span class="soft small">${plural(x.hands.length, 'hand')}${x.paid ? ', paid' : ''}</span></li>`).join('')}</ul></section>` : ''}
    <div class="row between">${lead ? `<button class="link" data-act="setup" data-v="night">New game night</button><button class="link" data-act="setup" data-v="edit">Names and rules</button>` : ''}<a class="back" href="#guide">Learn the points</a></div>
  </div>`;
}

const SPECIAL = [['replacement', 1], ['doubleKong', 1], ['heavenly', 1], ['robbing', 0], ['last', -1], ['earthly', 0]];
function specials(s) { // only the ones that are possible for this kind of win
  const self = s.from === 'self', dealer = s.winner === s.dealer;
  return SPECIAL.filter(([id, need]) => (need === -1 || need === +self) && (id !== 'heavenly' || dealer) && (id !== 'earthly' || (!dealer && s.from === s.dealer))).map(x => x[0]);
}
function compute() {
  const s = ui.s, n = ui.practice ? PRACTICE : current(), ready = s.winner != null && s.from != null;
  const allowed = specials(s), special = s.special.filter(x => allowed.includes(x));
  const res = R.scoreHand(s.tiles, { seat: ((s.winner ?? 0) - s.dealer + 4) % 4, round: s.round, self: s.from === 'self', concealed: s.concealed, pairWait: s.pairWait, special }, n.rules);
  const from = s.from === 'self' ? null : s.from;
  return { n, s, ready, res, from, special, deltas: ready && res.ok ? R.payments(res.fan, s.winner, from, n.rules) : null };
}
const opt = (act, v, on, text, small = '') => `<button type="button" class="opt" data-act="${act}" data-v="${v}" aria-pressed="${!!on}">${text}${small ? `<small>${small}</small>` : ''}</button>`;

function scoreView() {
  const { n, s, ready, res, deltas } = compute(), names = n.players.map(esc);
  const need = !s.tiles.length ? 'Add tiles' : !res.ok ? 'Check tiles' : s.winner == null ? 'Who won?' : s.from == null ? 'How did they win?' : !res.enough ? 'Not enough fan' : '';
  return `<button class="link back" data-act="close">Back</button>
  <div class="stack">
  <section class="sheet bleed stack">
    <h2>The winning hand</h2>
    ${s.photo ? `<img class="photo" src="${s.photo}" alt="Your photo of the hand">` : '<p>Lay all the winner\'s tiles face up in one or two rows, flowers too. Fill the frame and avoid glare.</p>'}
    <div class="row"><label class="btn main grow ${s.reading ? 'busy' : ''}" style="margin-bottom:7px" tabindex="0" data-filelabel>${s.reading ? 'Reading tiles' : s.photo ? 'Take another photo' : 'Take a photo'}<input class="vh" type="file" accept="image/*" data-photo ${s.reading ? 'disabled' : ''} tabindex="-1"></label>
      <button class="link" data-act="key">Photo key</button></div>
    ${ui.keyOpen ? keyForm() : ''}
    ${s.photoError ? `<p class="err" role="alert">${esc(s.photoError)}</p>` : ''}
    ${s.read ? `<p><b>Compare this with the photo.</b> The reader makes mistakes. ${s.unsure.length ? 'It was unsure about the yellow tiles.' : ''}</p>` : ''}
    <div class="hand tray" aria-label="Tiles in the hand">${s.tiles.map((t, i) => `<button class="tile ${s.sel === i ? 'sel' : ''} ${s.unsure.includes(i) ? 'check' : ''}" data-act="pick" data-v="${i}" aria-label="${R.tileName(t)}, tap to change">${face(t)}</button>`).join('') || '<span class="soft">No tiles yet. Take a photo, or tap tiles below.</span>'}</div>
    ${s.sel != null ? `<div class="row between"><span>Tap the right tile below to swap ${R.tileName(s.tiles[s.sel]).toLowerCase()}.</span><button class="btn line" data-act="remove">Remove it</button></div>`
      : s.tiles.length ? `<div class="row between"><span>${plural(s.tiles.length, 'tile')}. Tap one to change it.</span><button class="link" data-act="clear">Clear all</button></div>` : ''}
    <div class="picker" aria-label="${s.sel != null ? 'Swap for' : 'Add a tile'}">${[...['m', 's', 'p'].map(x => R.PLAY_TILES.filter(t => t[1] === x)), [...R.WINDS, ...R.DRAGONS], ...(n.rules.flowers ? [R.BONUS_TILES] : [])]
      .map(row => `<div class="hand">${row.map(t => `<button class="tile" data-act="add" data-v="${t}" aria-label="${R.tileName(t)}">${face(t)}</button>`).join('')}</div>`).join('')}</div>
    ${!res.ok && s.tiles.length ? `<div class="err">${esc(res.message)}${res.suspects?.length ? `<p style="margin-top:8px">Look at these again. Changing one of them could complete the hand:</p>${hand(res.suspects)}` : ''}</div>` : ''}
  </section>
  <section class="sheet bleed stack">
    <h2>${ui.practice ? 'Where does the winner sit?' : 'Who won?'}</h2>
    <div class="opts">${names.map((p, i) => opt('winner', i, s.winner === i, p, ui.practice ? '' : `${R.WIND_NAMES[(i - s.dealer + 4) % 4]} seat`)).join('')}</div>
    ${s.winner != null ? `<h3>Where did the last tile come from?</h3>
    <div class="opts">${opt('from', 'self', s.from === 'self', 'Drew it from the wall')}${names.map((p, i) => (i === s.winner ? '' : opt('from', i, s.from === i, `${p} discarded it`))).join('')}</div>` : ''}
    ${s.from != null ? `<h3>Anything special?</h3>
    <div class="opts" style="grid-template-columns:1fr">${opt('concealed', '', s.concealed, 'Hidden hand', 'Never took a discard to make an open set')}
      ${s.concealed && res.asksPairWait || s.pairWait && s.from !== 'self' ? opt('pairWait', '', s.pairWait, 'The last tile finished the pair', 'Decides whether the triplets are all hidden') : ''}
      ${specials(s).map(id => opt('special', id, s.special.includes(id), R.FAN[id].n, R.FAN[id].w)).join('')}</div>` : ''}
    <details><summary>Table wind ${R.WIND_NAMES[s.round]}${ui.practice ? '' : `, dealer ${names[s.dealer]}`}</summary><div class="stack">
      ${choose('round', 'Table wind', s.round, R.WIND_NAMES.map((w, i) => [i, w]))}
      ${ui.practice ? '' : choose('dealer', 'Dealer', s.dealer, names.map((p, i) => [i, p]))}
      <p class="help">Worked out from the hands so far. Change it if you lost track.</p></div></details>
  </section>
  ${res.ok ? `<section class="sheet bleed stack" id="result">
    <h2>${plural(res.fan, 'fan')}${deltas && res.enough ? `, ${plural(deltas[s.winner], 'point')}` : ''}</h2>
    ${res.sets ? `<div class="sets">${res.sets.map(x => hand(x.tiles)).join('')}${hand([res.pair, res.pair])}</div>` : ''}
    <ul class="list">${res.items.map(i => `<li class="fan"><b>${R.FAN[i.id].n} <span class="zh soft">${R.FAN[i.id].zh}</span></b><b class="num">${i.fan}</b><p>${R.FAN[i.id].w}</p></li>`).join('') || '<li>Nothing in this hand earns fan. It is a "chicken hand".</li>'}</ul>
    ${res.capped ? `<p>Worth ${res.raw}, but your rules stop at ${n.rules.maxFan}.</p>` : ''}
    ${!ready ? '<p>Fill in who won and how. That can add more fan.</p>' : ''}
    ${ready && !res.enough ? `<p class="err">Your rules need at least ${n.rules.minFan} fan, so this is not a win. If they already called it, use Enter points for the penalty you agree on.</p>` : ''}
    ${deltas && res.enough ? `<div>${names.map((p, i) => `<div class="pay"><span>${p}</span><b class="${cls(deltas[i])}">${signed(deltas[i])}${n.rules.unit ? ` (${money(deltas[i], n.rules)})` : ''}</b></div>`).join('')}</div>` : ''}
  </section>` : ''}
  </div>
  <div class="bar"><span class="big" aria-live="polite">${need || `${plural(res.fan, 'fan')}, ${plural(deltas[s.winner], 'point')}`}</span>
    ${ui.practice ? (s.tiles.length ? '<button class="btn line" data-act="reset" style="border-color:#a9bdb7">New hand</button>' : '') : `<button class="btn main" data-act="savewin" ${need || s.reading ? 'disabled' : ''}>Save hand</button>`}</div>`;
}
const keyForm = () => `<form class="stack" data-form="key" style="background:var(--tint);border-radius:10px;padding:14px">
  <div><label for="ai">Key for reading photos</label><input id="ai" name="ai" type="password" autocomplete="off" value="${esc(getKey())}" placeholder="Google or Claude API key">
  <p class="help">Get a Google key at <a href="https://aistudio.google.com/apikey" target="_blank" rel="noopener">aistudio.google.com/apikey</a>, or use a Claude API key. It stays on this phone and is only sent to that company, together with the photo. Photos are not saved in the room.</p></div>
  <div class="row"><button class="btn main">Save key</button>${getKey() ? '<button type="button" class="link danger" data-act="dropkey">Remove key</button>' : ''}</div></form>`;

function manualView() {
  const n = current();
  return `<button class="link back" data-act="close">Back</button><form class="sheet bleed stack" data-form="manual"><h2>Enter points</h2>
    <p>For a false win penalty, or to fix a mistake. Points taken from one player must go to another, so the four numbers have to add up to zero.</p>
    ${n.players.map((p, i) => field('d' + i, esc(p), '', 'type="number" step="any" placeholder="0"')).join('')}
    ${field('note', 'Reason', '', 'type="text" maxlength="60" placeholder="False win by Budi"')}
    <button class="btn main wide">Save points</button>${ui.error ? `<p class="err" role="alert">${esc(ui.error)}</p>` : ''}</form>`;
}
function guide() {
  const group = (title, text, ids) => `<section class="sheet bleed stack"><h2>${title}</h2><p>${text}</p><ul class="list">${ids.map(id => { const f = R.FAN[id]; return `<li class="fan"><b>${f.n} <span class="zh soft">${f.zh}</span></b><b class="num">${f.f}</b><p>${f.w}</p>${f.ex ? hand(f.ex, 'tiny') : ''}</li>`; }).join('')}</ul></section>`;
  const v = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13];
  return `<button class="link back" data-act="back">Back</button><div class="stack"><h1>How points work</h1>
    <p>A win is 4 sets and a pair. A set is a run (3-4-5 of one suit), a triplet, or a kong (four the same). The hand earns fan for patterns. Add up the fan, then look up the points.</p>
    <section class="sheet bleed stack"><h2>Fan to points</h2><table><tr><th>Fan</th><th>Slower</th><th>Doubling</th></tr>${v.map(f => `<tr><td>${f}</td><td>${fmt(R.tableValue(f, 'half'))}</td><td>${fmt(R.tableValue(f, 'full'))}</td></tr>`).join('')}</table>
      <p>Win off a discard: you get this number. Draw the tile yourself: each of the other three pays you half of it, so you get one and a half times as much.</p></section>
    ${group('Sets worth fan', 'These add to almost any hand.', ['redDragon', 'greenDragon', 'whiteDragon', 'seatWind', 'roundWind'])}
    ${group('Whole-hand patterns', 'Start here when choosing what to aim for.', ['allChows', 'allPungs', 'mixedSuit', 'sevenPairs', 'oneSuit', 'mixedEnds', 'smallDragons', 'bigDragons', 'smallWinds'])}
    ${group('How you won, and flowers', 'Added on top of the patterns.', ['self', 'concealed', 'noFlowers', 'ownFlower', 'ownSeason', 'allFlowers', 'allSeasons', 'last', 'replacement', 'robbing', 'doubleKong'])}
    ${group('Rare big hands', 'These count alone. Nothing else is added.', ['allHonors', 'hiddenPungs', 'allEnds', 'nineGates', 'bigWinds', 'allKongs', 'thirteenOrphans', 'heavenly', 'earthly'])}</div>`;
}
function inviteView() {
  const link = `${location.origin}${location.pathname}#r/${room.code}`;
  return `<button class="link back" data-act="close">Back</button><section class="sheet bleed stack"><h2>Room ${room.code}</h2>
    ${store.live ? `<p>Anyone with this link can see the scores. Only the leader can change them.</p>
    <p style="overflow-wrap:anywhere"><b>${esc(link)}</b></p><button class="btn main wide" data-act="sendlink" data-v="${esc(link)}">Send link to friends</button>`
      : '<p class="err">Live sharing is off, so friends can\'t open this room on their phones yet. Follow part 2 of the README to turn it on.</p>'}
    ${store.live && room.leader ? `<details><summary>Lead from another phone</summary><div class="stack"><p>This link lets a phone change scores. Send it to yourself as a backup, because clearing this browser's data removes your leader access. Don't send it to the group.</p><button class="btn line" data-act="copy" data-v="${esc(`${link}/k/${store.leaderKey(room.code)}`)}">Copy leader link</button></div></details>` : ''}</section>`;
}

function render() {
  const a = document.activeElement, mark = a?.dataset?.act && [a.dataset.act, a.dataset.v];
  const open = [...app.querySelectorAll('details')].map(d => d.open), was = app.dataset.view;
  const v = ui.view;
  app.innerHTML = { home, setup, score: scoreView, manual: manualView, guide, invite: inviteView, room: roomView,
    wait: () => '<p class="wait">Opening room…</p>', gone: () => `<div class="stack" style="padding-top:20vh"><h1>${esc(ui.title)}</h1><p>${esc(ui.text)}</p><a class="btn main" href="#">Go to start</a></div>` }[v]();
  app.dataset.view = v;
  if (was === v && v !== 'room') app.querySelectorAll('details').forEach((d, i) => { if (open[i]) d.open = true; });
  if (was !== v) scrollTo(0, 0);
  if (mark) app.querySelector(`[data-act="${mark[0]}"][data-v="${CSS.escape(mark[1] ?? '')}"]`)?.focus({ preventScroll: true });
}
let toastTimer;
function toast(text, undo) {
  toastEl.innerHTML = `<div><span>${esc(text)}</span>${undo ? '<button class="link">Undo</button>' : ''}</div>`;
  if (undo) toastEl.querySelector('button').onclick = () => { undo(); toastEl.innerHTML = ''; };
  clearTimeout(toastTimer); toastTimer = setTimeout(() => { toastEl.innerHTML = ''; }, undo ? 8000 : 5000);
}

// ---------- Actions ----------
const blank = () => ({ tiles: [], unsure: [], sel: null, winner: null, from: null, concealed: false, pairWait: false, special: [], ...R.nextDeal(ui.practice ? [] : current().hands) });
const go = (view, extra = {}) => { ui = { night: ui.night, practice: ui.practice, view, ...extra }; render(); };
function saveHand(h, text) {
  const n = current(), path = `nights/${n.id}/hands/${store.newId()}`;
  write(path, { t: Date.now(), ...h }, text, () => write(path, null, 'Undone'));
  go('room');
}
async function shareText(text) {
  try { if (navigator.share) return await navigator.share({ text }); } catch (e) { if (e.name === 'AbortError') return; }
  open('https://wa.me/?text=' + encodeURIComponent(text), '_blank', 'noopener');
}

const acts = {
  setup: v => go('setup', { mode: v || 'new' }),
  close: () => (ui.practice || !room ? (location.hash ? location.hash = '' : go('home')) : go('room')),
  back: () => (history.length > 1 ? history.back() : location.hash = ''),
  forget: v => { if (confirm(store.live ? `Remove room ${v} from this phone? The scores stay online, but you lose leader access here.` : `Delete this room and all its scores? This cannot be undone.`)) { store.forget(v); render(); } },
  night: v => { ui.night = v || null; render(); scrollTo(0, 0); },
  score: () => go('score', { s: blank() }),
  draw: () => { const d = R.nextDeal(current().hands); saveHand({ type: 'draw', ...d, deltas: [0, 0, 0, 0] }, 'Saved: nobody won'); },
  manual: () => go('manual'), invite: () => go('invite'),
  delete: v => { const n = current(), h = n.hands.find(x => x.id === v); const { id, ...data } = h; const p = `nights/${n.id}/hands/${v}`; write(p, null, 'Hand deleted', () => write(p, data, 'Hand is back')); },
  paid: () => { const n = current(); write(`nights/${n.id}/paid`, n.paid ? null : true, n.paid ? 'Marked as not paid' : 'Marked as paid'); },
  share: () => { const n = current(), t = totals(n), r = n.rules; shareText(`Mahjong, ${day(n.created)}\n${n.players.map((p, i) => `${p}: ${signed(t[i])}`).join('\n')}\n\n${R.settle(t).map(x => `${n.players[x.from]} pays ${n.players[x.to]} ${r.unit ? money(x.v, r) : plural(x.v, 'point')}`).join('\n')}`); },
  sendlink: v => shareText(`Mahjong scores, live: ${v}`),
  copy: v => navigator.clipboard.writeText(v).then(() => toast('Leader link copied'), () => prompt('Copy this link', v)),
  key: () => { ui.keyOpen = !ui.keyOpen; render(); },
  dropkey: () => { setKey(''); ui.keyOpen = false; render(); toast('Key removed'); },
  pick: v => { ui.s.sel = ui.s.sel === +v ? null : +v; render(); },
  add: v => { const s = ui.s; if (s.sel != null) { s.tiles[s.sel] = v; s.unsure = s.unsure.filter(i => i !== s.sel); s.sel = null; } else if (s.tiles.length < 26) s.tiles.push(v); render(); },
  remove: () => { const s = ui.s; s.tiles.splice(s.sel, 1); s.unsure = s.unsure.filter(i => i !== s.sel).map(i => (i > s.sel ? i - 1 : i)); s.sel = null; render(); },
  clear: () => { Object.assign(ui.s, { tiles: [], unsure: [], sel: null, read: false }); render(); },
  reset: () => { ui.s = blank(); render(); scrollTo(0, 0); },
  winner: v => { const s = ui.s; s.winner = +v; if (s.from === s.winner) s.from = null; render(); },
  from: v => { ui.s.from = v === 'self' ? v : +v; render(); },
  concealed: () => { ui.s.concealed = !ui.s.concealed; if (!ui.s.concealed) ui.s.pairWait = false; render(); },
  pairWait: () => { ui.s.pairWait = !ui.s.pairWait; render(); },
  special: v => { const s = ui.s; s.special = s.special.includes(v) ? s.special.filter(x => x !== v) : [...s.special, v]; render(); },
  savewin: () => {
    const { n, s, ready, res, from, special, deltas } = compute();
    if (!ready || !res.ok || !res.enough) return;
    saveHand({ type: 'win', dealer: s.dealer, round: s.round, winner: s.winner, from, fan: res.fan, items: res.items, special, tiles: R.sortTiles(s.tiles), deltas }, `Saved: ${n.players[s.winner]} gets ${fmt(deltas[s.winner])}`);
  },
};
app.addEventListener('click', e => { const b = e.target.closest('[data-act]'); if (b && !b.disabled) acts[b.dataset.act](b.dataset.v); });
app.addEventListener('keydown', e => { if (e.target.matches('[data-filelabel]') && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); e.target.querySelector('input').click(); } });

async function photo(file) {
  const s = ui.s;
  Object.assign(s, { reading: true, photoError: '' }); render();
  try {
    s.photo = await shrink(file); if (ui.s === s) render();
    const got = await readTiles(s.photo);
    Object.assign(s, { tiles: got.tiles, unsure: got.unsure, sel: null, read: true });
  } catch (e) { s.photoError = e.message; }
  s.reading = false; if (ui.s === s) render();
}
app.addEventListener('change', e => {
  const el = e.target;
  if (el.matches('[data-photo]')) {
    const f = el.files[0]; el.value = ''; if (!f) return;
    if (!getKey()) { ui.keyOpen = true; ui.pending = f; ui.s.photoError = 'Add a photo key first. You only do this once on this phone.'; render(); document.getElementById('ai')?.focus(); return; }
    photo(f);
  } else if (ui.view === 'score' && (el.name === 'round' || el.name === 'dealer')) { ui.s[el.name] = +el.value; render(); }
});
const forms = {
  join: d => { const c = d.code.toUpperCase().replace(/[^A-Z0-9]/g, ''); if (c.length !== 6) return toast('A room code has 6 letters and numbers.'); location.hash = 'r/' + c; },
  key: d => { setKey(d.ai); ui.keyOpen = false; ui.s.photoError = ''; const f = ui.pending; ui.pending = null; if (d.ai && f) photo(f); else { render(); toast(d.ai ? 'Key saved on this phone' : 'Key removed'); } },
  manual: d => {
    const deltas = [0, 1, 2, 3].map(i => +d['d' + i] || 0), total = deltas.reduce((a, b) => a + b);
    if (Math.abs(total) > 1e-9 || deltas.every(v => !v)) { const bad = deltas.every(v => !v) ? 'Enter at least two numbers.' : `These add up to ${fmt(total)}. They must add up to 0.`; return toast(bad); }
    saveHand({ type: 'manual', ...R.nextDeal(current().hands), deltas, note: d.note.trim() }, 'Points saved');
  },
  setup: async d => {
    const players = [0, 1, 2, 3].map(i => d['p' + i].trim());
    if (new Set(players.map(p => p.toLowerCase())).size < 4 || players.some(p => !p)) return toast('Give each player a different name.');
    const rules = { minFan: +d.minFan, maxFan: +d.maxFan, pay: d.pay, table: d.table, flowers: d.flowers === 'true', sevenPairs: d.sevenPairs === 'true', unit: Math.max(0, +d.unit || 0), currency: 'Rp' };
    if (ui.mode === 'edit') { const id = current().id; write(`nights/${id}/players`, players); write(`nights/${id}/rules`, rules, 'Changes saved'); return go('room'); }
    const night = { created: Date.now(), players, rules };
    if (ui.mode === 'night') { ui.night = null; write(`nights/${store.newId()}`, night, 'New game night started'); return go('room'); }
    const btn = app.querySelector('form .btn.main'); btn.disabled = true; btn.classList.add('busy');
    try { location.hash = 'r/' + await store.createRoom(night); }
    catch (e) { btn.disabled = false; btn.classList.remove('busy'); toast(firebaseHelp(e)); }
  },
};
app.addEventListener('submit', e => { e.preventDefault(); forms[e.target.dataset.form](Object.fromEntries(new FormData(e.target))); });
const firebaseHelp = e => (/operation-not-allowed|configuration-not-found|admin-restricted/.test(e.code || e.message) ? 'Turn on Anonymous sign-in in Firebase (README, part 2).'
  : /permission/i.test(e.message) ? 'Firebase refused. Paste the database rules (README, part 2).' : /api-key/.test(e.code) ? 'The Firebase apiKey in config.js is wrong.' : `Could not start the room. ${e.message}`);

// ---------- Which page ----------
async function route() {
  const me = ++visit, [page, code, , key] = location.hash.slice(1).split('/');
  stop?.(); stop = null; room = null; ui = { view: 'home' };
  if (page === 'practice') { ui.practice = true; ui.s = blank(); return go('score', { s: ui.s }); }
  if (page === 'guide') return go('guide');
  if (page !== 'r' || !code) return render();
  if (key) history.replaceState(null, '', '#r/' + code); // keep the leader key out of the address bar
  go('wait');
  try {
    const off = await store.openRoom(code, key, st => {
      if (me !== visit) return;
      if (!st.room) return go('gone', { title: `No room ${code}`, text: store.live ? 'Check the code with the room leader.' : 'A room only opens in the browser that made it.' });
      room = { code, data: st.room, leader: st.leader, online: st.online };
      if (ui.view === 'wait' || ui.view === 'gone') go('room'); else if (ui.view === 'room') render();
    });
    if (me !== visit) off(); else stop = off;
  } catch (e) { if (me === visit) go('gone', { title: 'Could not open the room', text: firebaseHelp(e) }); }
}
addEventListener('hashchange', route);
route();
