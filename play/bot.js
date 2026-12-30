// Computer player. It only looks at its own hand and what is on the table.
import { options, seatWind } from './engine.js';
import { PLAY_TILES, WINDS, DRAGONS } from '../js/scoring.js';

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
export function distance(tiles, melds, runs = true) {
  const c = Object.fromEntries(PLAY_TILES.map(t => [t, 0])); tiles.forEach(t => c[t]++);
  const blocks = ['m', 's', 'p'].map(s => block([1, 2, 3, 4, 5, 6, 7, 8, 9].map(n => c[n + s]), runs));
  blocks.push(block([...WINDS, ...DRAGONS].map(t => c[t]), false));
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
  return best;
}

// Judge a hand by the cheapest way to finish it that is also worth enough fan. Lower is better.
function cost(G, p, hand, melds) {
  const need = G.rules.minFan, all = [...hand, ...melds.flatMap(m => m.tiles)];
  const n = t => all.filter(x => x === t).length;
  let bonus = 0;
  for (const t of [...DRAGONS, WINDS[seatWind(G, p)], WINDS[G.round]]) bonus += n(t) >= 3 ? 1 : n(t) === 2 ? .5 : 0;
  if (G.rules.flowers) { if (!G.flowers[p].length) bonus++; else bonus += G.flowers[p].filter(f => +f[1] === seatWind(G, p) + 1).length; }
  if (melds.every(m => m.hidden)) bonus += .6;
  const plan = (d, fan) => d + 1.3 * Math.max(0, need - fan - bonus);
  const noPungs = !melds.some(m => m.type !== 'chow'), k = melds.length;
  const out = [plan(distance(hand, k), noPungs ? .5 : 0)];
  if (need > 1) {
    if (!melds.some(m => m.type === 'chow')) out.push(plan(distance(hand, k, false), 3));
    for (const s of 'msp') if (melds.every(m => m.tiles[0][1] === s || m.tiles[0].length === 1))
      out.push(plan(distance(hand.filter(t => t[1] === s || t.length === 1), k), 3));
  }
  return Math.min(...out);
}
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
