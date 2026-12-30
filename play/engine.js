// Hong Kong mahjong: dealing, turns, claims and scoring. The host's browser runs this for everyone.
import { scoreHand, payments, nextDeal, sortTiles, isBonus, PLAY_TILES, BONUS_TILES, DEFAULT_RULES } from '../js/scoring.js?v=myamaxar';

const randomBelow = n => { // no bias, unlike "% n"
  const max = Math.floor(2 ** 32 / n) * n, b = new Uint32Array(1);
  do crypto.getRandomValues(b); while (b[0] >= max);
  return b[0] % n;
};
export function shuffledWall(rules) {
  const w = [...PLAY_TILES.flatMap(t => [t, t, t, t]), ...(rules.flowers ? BONUS_TILES : [])];
  for (let i = w.length - 1; i > 0; i--) { const j = randomBelow(i + 1); [w[i], w[j]] = [w[j], w[i]]; }
  return w;
}
const take = (hand, tiles) => tiles.forEach(t => { const i = hand.indexOf(t); if (i < 0) throw new Error('missing ' + t); hand.splice(i, 1); });
const count = (hand, t) => hand.filter(x => x === t).length;
export const seatWind = (G, p) => (p - G.dealer + 4) % 4;

export const newGame = (names, rules = {}) => ({
  rules: { ...DEFAULT_RULES, ...rules }, names, scores: [0, 0, 0, 0], dealer: 0, round: 0, handNo: 0, tick: 0, phase: 'idle', history: [], length: 0 });

export function startHand(G, wall = shuffledWall(G.rules)) {
  if (G.result) Object.assign(G, nextDeal([{ ...G.result, dealer: G.dealer, round: G.round }]));
  Object.assign(G, { handNo: G.handNo + 1, wall: [...wall], hands: [[], [], [], []], melds: [[], [], [], []], flowers: [[], [], [], []],
    discards: [], last: null, can: {}, claims: {}, result: null, chain: 0, calls: 0, event: null, ready: {}, dice: [1, 2, 3].map(() => randomBelow(6) + 1) });
  for (let i = 0; i < 4; i++) { const p = (G.dealer + i) % 4; G.hands[p] = G.wall.splice(0, i ? 13 : 14); }
  for (let i = 0; i < 4; i++) {
    const p = (G.dealer + i) % 4;
    let k; while ((k = G.hands[p].findIndex(isBonus)) >= 0) { G.flowers[p].push(...G.hands[p].splice(k, 1)); G.hands[p].push(G.wall.pop()); }
  }
  G.replacement = false; G.turn = G.dealer; G.drawn = G.hands[G.dealer][13]; G.phase = 'arrange'; G.stopped = false; G.tick++; // everyone gets time to arrange their tiles
}

// Draws a tile, setting flowers aside and replacing them from the back of the wall.
function draw(G, p, fromBack) {
  G.replacement = fromBack;
  while (G.wall.length) {
    const t = fromBack ? G.wall.pop() : G.wall.shift();
    if (isBonus(t)) { G.flowers[p].push(t); fromBack = G.replacement = true; continue; }
    G.hands[p].push(t); G.drawn = t;
    return true;
  }
  return false;
}
function finish(G, result) {
  G.result = result; G.phase = 'over'; G.can = {}; G.drawn = null; G.tick++;
  result.deltas.forEach((d, i) => { G.scores[i] += d; });
  G.history.push({ dealer: G.dealer, round: G.round, type: result.type, winner: result.winner, from: result.from, fan: result.fan, deltas: result.deltas });
}
/** Ends the whole game now. A round that isn't finished doesn't count. */
export function stop(G) { G.length = G.history.length; G.stopped = true; if (G.phase !== 'over') { G.result = null; G.phase = 'over'; } G.can = {}; G.claims = {}; G.drawn = null; G.tick++; }
const nobody = G => finish(G, { type: 'draw', deltas: [0, 0, 0, 0] });
function beginTurn(G, p) {
  G.turn = p; G.chain = 0; G.can = {}; G.claims = {};
  if (!draw(G, p, false)) return nobody(G);
  G.phase = 'discard'; G.tick++;
}

/** Scores player p's hand. Give a tile when it comes from someone else's discard or kong. */
export function check(G, p, tile = null, robbing = false) {
  const self = !tile, special = [];
  if (self && G.chain >= 2) special.push('doubleKong');
  else if (self && G.replacement) special.push('replacement');
  if (!G.wall.length && !robbing) special.push('last');
  if (robbing) special.push('robbing');
  if (self && !G.discards.length && !G.calls && p === G.dealer) special.push('heavenly');
  if (!self && !robbing && G.discards.length === 1 && !G.calls && G.last?.from === G.dealer) special.push('earthly');
  const hand = tile ? [...G.hands[p], tile] : G.hands[p];
  return scoreHand([...hand, ...G.melds[p].flatMap(m => m.tiles), ...G.flowers[p]], {
    seat: seatWind(G, p), round: G.round, self, special, quick: true, melds: G.melds[p],
    concealed: G.melds[p].every(m => m.hidden), pairWait: !!tile && count(hand, tile) === 2 }, G.rules);
}

/** What player p may do right now, or null. */
export function options(G, p) {
  if (G.phase === 'arrange') return G.ready[p] ? null : { ready: true };
  if (G.phase === 'claim') return p in G.claims ? null : G.can[p] || null;
  if (G.phase !== 'discard' || G.turn !== p) return null;
  const o = { discard: true, kongs: [] };
  if (!G.drawn) return o; // just claimed a tile: must discard
  const s = check(G, p);
  if (s.ok) { if (s.enough) o.win = s.fan; else o.short = s.fan; }
  if (G.wall.length) for (const t of new Set(G.hands[p])) {
    if (count(G.hands[p], t) === 4) o.kongs.push(t);
    else if (G.melds[p].some(m => m.type === 'pung' && m.tiles[0] === t)) o.kongs.push(t);
  }
  return o;
}
function claimsFor(G, p, t, from) {
  const o = {}, h = G.hands[p], s = check(G, p, t);
  if (s.ok) { if (s.enough) o.win = s.fan; else o.short = s.fan; }
  if (G.wall.length) {
    const n = count(h, t);
    if (n >= 2) o.pung = true;
    if (n === 3) o.kong = true;
    if (p === (from + 1) % 4 && /^\d/.test(t)) {
      const at = i => +t[0] + i + t[1];
      const runs = [[-2, -1], [-1, 1], [1, 2]].map(r => r.map(at)).filter(r => r.every(x => h.includes(x)));
      if (runs.length) o.chow = runs;
    }
  }
  return o.win != null || o.pung || o.chow ? o : null;
}
function openClaims(G, make, otherwise) {
  G.can = {}; G.claims = {};
  for (let i = 1; i < 4; i++) { const p = (G.last.from + i) % 4, o = make(p); if (o) G.can[p] = o; }
  if (!Object.keys(G.can).length) return otherwise();
  G.phase = 'claim'; G.tick++;
}
const drawForNext = G => beginTurn(G, (G.last.from + 1) % 4);

const RANK = { win: 3, kong: 2, pung: 2, chow: 1, pass: 0 };
const rank = (G, p, a) => RANK[a] * 10 - (a === 'win' ? (p - G.last.from + 4) % 4 : 0); // nearest player wins a tie
const bestStill = (G, p) => { const o = G.can[p]; return rank(G, p, o.win != null ? 'win' : o.pung ? 'pung' : o.chow ? 'chow' : 'pass'); };
function settleClaims(G) {
  const said = Object.entries(G.claims).map(([p, a]) => ({ p: +p, a, r: rank(G, +p, a.type) })).sort((x, y) => y.r - x.r);
  const top = said[0], waiting = Object.keys(G.can).filter(p => !(p in G.claims)).map(Number);
  if (waiting.some(p => bestStill(G, p) > (top?.r ?? -1))) return; // someone could still outrank it
  if (waiting.length && !top.r) return;
  if (top.a.type === 'pass') return G.last.robbing ? completeKong(G) : drawForNext(G);
  const { p, a } = top, t = G.last.tile, from = G.last.from;
  if (a.type === 'win') return win(G, p, t, from);
  G.discards.pop(); G.calls++;
  const used = a.type === 'chow' ? a.tiles : Array(a.type === 'kong' ? 3 : 2).fill(t);
  take(G.hands[p], used);
  G.melds[p].push({ type: a.type, tiles: sortTiles([...used, t]), from, claimed: t });
  G.event = { p, type: a.type }; G.turn = p; G.drawn = null; G.can = {}; G.claims = {}; G.chain = 0; G.replacement = false; G.phase = 'discard';
  if (a.type === 'kong') { G.chain = 1; if (!draw(G, p, true)) return nobody(G); }
  G.tick++;
}
function win(G, p, tile, from) {
  const robbing = !!(tile && G.last.robbing), s = check(G, p, tile, robbing);
  if (robbing) take(G.hands[from], [tile]);
  else if (tile) G.discards.pop();
  if (tile) G.hands[p].push(tile);
  G.event = { p, type: 'win' };
  finish(G, { type: 'win', winner: p, from, tile: tile || G.drawn, fan: s.fan, raw: s.raw, items: s.items, sets: s.sets, pair: s.pair,
    deltas: payments(s.fan, p, from, G.rules) });
}
function completeKong(G) { // adding a fourth tile to a pung on the table
  const { from: p, tile } = G.last;
  take(G.hands[p], [tile]);
  const m = G.melds[p].find(x => x.type === 'pung' && x.tiles[0] === tile);
  m.type = 'kong'; m.tiles = [tile, tile, tile, tile];
  afterKong(G, p);
}
function afterKong(G, p) {
  G.calls++; G.chain++; G.event = { p, type: 'kong' }; G.last = null; G.can = {}; G.claims = {}; G.turn = p;
  if (!draw(G, p, true)) return nobody(G);
  G.phase = 'discard'; G.tick++;
}

/** Plays action a for player p. Returns false, and changes nothing, if it isn't allowed. */
export function act(G, p, a) {
  if (G.phase === 'arrange' && a?.type === 'unready' && G.ready[p]) { G.ready[p] = false; return true; }
  const o = options(G, p);
  if (!o || !a) return false;
  if (G.phase === 'arrange') {
    if (a.type !== 'ready') return false;
    G.ready[p] = true;
    if ([0, 1, 2, 3].every(q => G.ready[q])) { G.phase = 'discard'; G.tick++; }
    return true;
  }
  if (G.phase === 'claim') {
    const ok = a.type === 'pass' || (a.type === 'win' && o.win != null) || (a.type === 'pung' && o.pung) || (a.type === 'kong' && o.kong) ||
      (a.type === 'chow' && o.chow?.some(r => r.join() === a.tiles?.join()));
    if (!ok) return false;
    G.claims[p] = a.type === 'chow' ? { type: 'chow', tiles: [...a.tiles] } : { type: a.type };
    settleClaims(G);
    return true;
  }
  if (a.type === 'win' && o.win != null) { win(G, p, null, null); return true; }
  if (a.type === 'discard' && G.hands[p].includes(a.tile)) {
    take(G.hands[p], [a.tile]);
    G.discards.push({ t: a.tile, p }); G.last = { tile: a.tile, from: p }; G.drawn = null; G.event = { p, type: 'discard' };
    openClaims(G, q => claimsFor(G, q, a.tile, p), () => drawForNext(G));
    return true;
  }
  if (a.type === 'kong' && o.kongs.includes(a.tile)) {
    if (count(G.hands[p], a.tile) === 4) {
      take(G.hands[p], Array(4).fill(a.tile));
      G.melds[p].push({ type: 'kong', tiles: Array(4).fill(a.tile), hidden: true });
      afterKong(G, p);
    } else {
      G.last = { tile: a.tile, from: p, robbing: true };
      openClaims(G, q => { const s = check(G, q, a.tile, true); return s.ok && s.enough ? { win: s.fan } : null; }, () => completeKong(G));
    }
    return true;
  }
  return false;
}

/** Tiles that would complete player p's hand, with the fan they'd give off a discard. */
export function waits(G, p) {
  if (!G.hands || G.hands[p].length % 3 !== 1 || G.phase === 'over' || G.phase === 'arrange') return [];
  const seen = [...G.hands.flatMap((h, i) => (i === p ? h : [])), ...G.melds.flat().filter(m => !m.hidden).flatMap(m => m.tiles),
    ...G.melds[p].filter(m => m.hidden).flatMap(m => m.tiles), ...G.discards.map(d => d.t)];
  const key = [p, G.hands[p], G.melds[p].map(m => m.type + m.tiles), G.flowers[p], G.dealer, G.round, !G.wall.length].join('/');
  if (waited.get(p)?.key !== key) waited.set(p, { key, out: ready(G, p) }); // your hand only changes on your own turn
  return waited.get(p).out.map(x => ({ ...x, left: 4 - count(seen, x.t) })).filter(x => x.left >= 0);
}
const waited = new Map();
function ready(G, p) {
  const own = [...G.hands[p], ...G.melds[p].flatMap(m => m.tiles)], kinds = new Set(G.hands[p].flatMap(t => (t[1] ? [-2, -1, 0, 1, 2].map(d => +t[0] + d + t[1]) : [t])));
  const orphans = !G.melds[p].length && G.hands[p].every(t => !t[1] || '19'.includes(t[0]));
  const was = G.last; G.last = null; // judge as an ordinary discard
  const out = PLAY_TILES.filter(t => (orphans || kinds.has(t)) && count(own, t) < 4).map(t => ({ t, s: check(G, p, t) })).filter(x => x.s.ok)
    .map(x => ({ t: x.t, fan: x.s.fan, enough: x.s.enough }));
  G.last = was;
  return out;
}

/** Only what player p is allowed to see. */
export function view(G, p) {
  const over = G.phase === 'over';
  return {
    seat: p, tick: G.tick, phase: G.phase, turn: G.turn, dealer: G.dealer, round: G.round, dice: G.dice, handNo: G.handNo, wall: G.wall.length, rules: G.rules,
    hand: G.hands[p], drawn: G.turn === p ? G.drawn : null, discards: [...G.discards], last: G.phase === 'claim' ? G.last : null, event: G.event,
    opt: options(G, p), waits: waits(G, p), result: G.result, history: [...G.history], length: G.length, stopped: !!G.stopped, final: over && G.length > 0 && G.history.length >= G.length,
    players: G.names.map((name, i) => ({ name, score: G.scores[i], count: G.hands[i].length, ready: !!G.ready[i], flowers: [...G.flowers[i]], hand: over ? sortTiles(G.hands[i]) : null,
      melds: G.melds[i].map(m => (m.hidden && i !== p && !over ? { type: 'kong', hidden: true, tiles: [] } : m)) })),
  };
}
