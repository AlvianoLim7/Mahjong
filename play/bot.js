// Computer player. It only looks at its own hand and what is on the table.
import { options, seatWind } from './engine.js?v=myamaxar';
import { WINDS, DRAGONS, SUITS, tileName } from '../js/scoring.js?v=myamaxar';

const memo = new Map();
// For one suit: the most half-finished sets possible for each number of finished sets, with and without a pair.
function block(c, runs) {
  const key = c.join('') + (runs ? 'r' : 'h');
  if (memo.has(key)) return memo.get(key);
  const best = [Array(5).fill(-1), Array(5).fill(-1)], h = [...c];
  const walk = (i, m, t, pr) => {
    while (i < h.length && !h[i]) i++;
    if (i >= h.length) { if (m < 5 && t > best[pr][m]) best[pr][m] = t; return; }
    const use = (idx, next) => { idx.forEach(k => h[k]--); next(); idx.forEach(k => h[k]++); };
    if (h[i] >= 3) use([i, i, i], () => walk(i, m + 1, t, pr));
    if (runs && h[i + 1] && h[i + 2]) use([i, i + 1, i + 2], () => walk(i, m + 1, t, pr));
    if (h[i] >= 2) { if (!pr) use([i, i], () => walk(i, m, t, 1)); use([i, i], () => walk(i, m, t + 1, pr)); }
    if (runs && h[i + 1]) use([i, i + 1], () => walk(i, m, t + 1, pr));
    if (runs && h[i + 2]) use([i, i + 2], () => walk(i, m, t + 1, pr));
    const keep = h[i]; h[i] = 0; walk(i + 1, m, t, pr); h[i] = keep;
  };
  walk(0, 0, 0, 0);
  if (memo.size > 40000) memo.clear();
  memo.set(key, best);
  return best;
}
/** How many tiles away from ready: 0 = ready, -1 = complete. */
const far = new Map();
export function distance(tiles, melds, runs = true) {
  const c = [[0, 0, 0, 0, 0, 0, 0, 0, 0], [0, 0, 0, 0, 0, 0, 0, 0, 0], [0, 0, 0, 0, 0, 0, 0, 0, 0], [0, 0, 0, 0, 0, 0, 0]];
  for (const t of tiles) { if (t.length === 1) c[3]['ESWNRGB'.indexOf(t)]++; else c['msp'.indexOf(t[1])][t[0] - 1]++; }
  const key = c.map(x => x.join('')).join('|') + melds + runs; if (far.has(key)) return far.get(key); // the same hands come up again and again
  const blocks = c.map((x, i) => block(x, runs && i < 3));
  let state = [[0, -1, -1, -1, -1], [-1, -1, -1, -1, -1]];
  for (const b of blocks) {
    const next = [Array(5).fill(-1), Array(5).fill(-1)];
    for (let p = 0; p < 2; p++) for (let m = 0; m < 5; m++) if (state[p][m] >= 0)
      for (let q = 0; p + q < 2; q++) for (let n = 0; m + n < 5; n++) if (b[q][n] >= 0)
        next[p + q][m + n] = Math.max(next[p + q][m + n], state[p][m] + b[q][n]);
    state = next;
  }
  let best = 8;
  for (let p = 0; p < 2; p++) for (let m = 0; m + melds <= 4; m++) if (state[p][m] >= 0)
    best = Math.min(best, 8 - 2 * (m + melds) - Math.min(state[p][m], 4 - melds - m) - p);
  if (far.size > 20000) far.clear();
  far.set(key, best);
  return best;
}

// Judge a hand by the cheapest way to finish it that is also worth enough fan. Lower is better.
function plans(G, p, hand, melds, wide = false) {
  const need = G.rules.minFan, all = [...hand, ...melds.flatMap(m => m.tiles)];
  const n = t => all.filter(x => x === t).length;
  let bonus = 0;
  for (const t of [...DRAGONS, WINDS[seatWind(G, p)], WINDS[G.round]]) bonus += n(t) >= 3 ? 1 : n(t) === 2 ? .5 : 0;
  if (G.rules.flowers) { if (!G.flowers[p].length) bonus++; else bonus += G.flowers[p].filter(f => +f[1] === seatWind(G, p) + 1).length; }
  if (melds.every(m => m.hidden)) bonus += .6;
  const out = [], plan = (name, d, fan) => out.push({ name, d, c: d + 1.3 * Math.max(0, need - fan - bonus) });
  const noPungs = !melds.some(m => m.type !== 'chow'), k = melds.length;
  plan('any', distance(hand, k), noPungs ? .5 : 0);
  if (need > 1 || wide) {
    if (!melds.some(m => m.type === 'chow')) plan('pungs', distance(hand, k, false), 3);
    for (const s of 'msp') if (melds.every(m => m.tiles[0][1] === s || m.tiles[0].length === 1))
      plan(s, distance(hand.filter(t => t[1] === s || t.length === 1), k), 3);
    if (!k) { const pairs = new Set(hand.filter(t => n(t) >= 2)).size; plan('pairs', 6 - pairs + Math.max(0, 7 - new Set(hand).size), 3.4); }
  }
  return out.sort((x, y) => x.c - y.c);
}
const cost = (G, p, hand, melds) => plans(G, p, hand, melds)[0].c;
const without = (hand, tiles) => { const h = [...hand]; tiles.forEach(t => h.splice(h.indexOf(t), 1)); return h; };
// How well a tile fits with the others, to choose between equal discards.
const fit = (hand, t) => hand.reduce((s, x) => s + (x === t ? 3 : x[1] && x[1] === t[1] ? Math.max(0, 3 - Math.abs(x[0] - t[0])) : 0), 0) + (t.length === 1 ? 0 : 1 - Math.abs(t[0] - 5) / 5);

function bestDiscard(G, p, hand, melds) {
  let best;
  for (const t of new Set(hand)) {
    const rest = without(hand, [t]), seen = G.discards.filter(d => d.t === t).length;
    const c = cost(G, p, rest, melds) + fit(rest, t) * .02 - seen * .03;
    if (!best || c < best.c) best = { t, c };
  }
  return best;
}
export function decide(G, p) {
  const o = options(G, p), hand = G.hands[p], melds = G.melds[p];
  if (!o) return null;
  if (o.ready) return { type: 'ready' };
  if (o.win != null) return { type: 'win' };
  if (o.discard) {
    for (const t of o.kongs) {
      const four = hand.filter(x => x === t).length === 4;
      const after = four ? [...melds, { type: 'kong', hidden: true, tiles: [t, t, t, t] }] : melds;
      if (cost(G, p, without(hand, four ? [t, t, t, t] : [t]), after) <= bestDiscard(G, p, hand, melds).c + .1) return { type: 'kong', tile: t };
    }
    return { type: 'discard', tile: bestDiscard(G, p, hand, melds).t };
  }
  const now = cost(G, p, hand, melds), t = G.last.tile, tries = [];
  const consider = (a, used, type) => tries.push({ a, c: bestDiscard(G, p, without(hand, used), [...melds, { type, tiles: [...used, t] }]).c });
  if (o.pung) consider({ type: 'pung' }, [t, t], 'pung');
  for (const r of o.chow || []) consider({ type: 'chow', tiles: r }, r, 'chow');
  tries.sort((a, b) => a.c - b.c);
  if (tries[0] && tries[0].c < now - .4) return o.kong && tries[0].a.type === 'pung' ? { type: 'kong' } : tries[0].a;
  return { type: 'pass' };
}

// ---------- Advice for people ----------
const GOAL = { any: '4 sets (runs like 3-4-5, or triplets) and a pair', pungs: 'All triplets (3 fan): collect sets of the same tile', pairs: 'Seven pairs (4 fan): collect pairs, and don\'t call Pong or Chow' };
const goalText = name => GOAL[name] || `One suit (3 to 7 fan): keep ${SUITS[name].toLowerCase()}, winds and dragons`;
const away = d => (d <= 0 ? 'After this you need just 1 more tile.' : `After this you are ${d + 1} tiles from winning.`);
/** A suggestion for player p, using only what that player can see. */
export function advise(G, p) {
  const o = options(G, p), hand = G.hands[p], melds = G.melds[p];
  if (G.phase === 'over') return null;
  const best = plans(G, p, hand, melds, true)[0], goal = goalText(best.name);
  if (!o || o.ready) return { goal };
  const a = decide(G, p), name = t => tileName(t).toLowerCase();
  if (a.type === 'win') return { goal, a, text: 'You can win now. Take it!' };
  if (a.type === 'discard') {
    const t = a.tile, rest = without(hand, [t]), next = plans(G, p, rest, melds)[0];
    const alone = !rest.some(x => x === t || (x[1] && x[1] === t[1] && Math.abs(x[0] - t[0]) <= 2));
    const why = next.name.length === 1 && t[1] && t[1] !== next.name ? `You are collecting ${SUITS[next.name].toLowerCase()}, and this is not one.`
      : next.name === 'pairs' ? 'It has no partner.' : alone ? 'It does not fit with any of your other tiles.' : 'Your other tiles work better together without it.';
    return { goal: goalText(next.name), a, text: `Discard ${name(t)}. ${why} ${away(next.d)}` };
  }
  if (G.phase === 'claim') {
    const t = name(G.last.tile);
    if (a.type === 'pass') return { goal, a, text: `Skip it. Taking ${t} would not bring you closer to a winning hand.` };
    return { goal, a, text: `${{ pung: 'Pong', kong: 'Kong', chow: 'Chow' }[a.type]}! The ${t} finishes a set and brings you closer.` };
  }
  return { goal, a, text: `Kong ${name(a.tile)}. You get a free extra tile.` };
}
