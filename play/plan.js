// "Hand ideas": which winning hands your tiles could become, what fits and what is missing.
import { PLAY_TILES, WINDS, DRAGONS, SUITS, sortTiles, tableValue } from '../js/scoring.js?v=myajdxl7';
const memo = new Map();
// Every useful way to split one suit. Keeps, for each number of finished sets, the split with the most half-finished sets.
function suit(c, name, runs, pungs) {
  const key = name + c.join('') + runs + pungs; if (memo.has(key)) return memo.get(key);
  const best = {}, h = [...c], tile = i => (name ? i + 1 + name : [...WINDS, ...DRAGONS][i]);
  const walk = (i, m, t, pr, g) => {
    while (i < h.length && !h[i]) i++;
    if (i >= h.length) { const k = `${pr}${m}`; if (m < 5 && (!best[k] || t > best[k].t)) best[k] = { pr, m, t, g }; return; }
    const use = (idx, kind, need, dm, dt, dp) => { idx.forEach(k => h[k]--); walk(i, m + dm, t + dt, pr + dp, [...g, { kind, tiles: idx.map(tile), need: need.map(tile) }]); idx.forEach(k => h[k]++); };
    if (pungs && h[i] >= 3) use([i, i, i], 'set', [], 1, 0, 0);
    if (runs && h[i + 1] && h[i + 2]) use([i, i + 1, i + 2], 'set', [], 1, 0, 0);
    if (h[i] >= 2) { if (!pr) use([i, i], 'pair', [], 0, 0, 1); if (pungs) use([i, i], 'part', [i], 0, 1, 0); }
    if (runs && h[i + 1]) use([i, i + 1], 'part', [i - 1, i + 2].filter(x => x >= 0 && x < 9), 0, 1, 0);
    if (runs && h[i + 2]) use([i, i + 2], 'part', [i + 1], 0, 1, 0);
    const keep = h[i]; h[i] = 0; walk(i + 1, m, t, pr, g); h[i] = keep;
  };
  walk(0, 0, 0, 0, []);
  const out = Object.values(best); if (memo.size > 3000) memo.clear(); memo.set(key, out); return out;
}
function split(tiles, k, { runs = true, pungs = true, ok = () => true }, left) {
  const use = tiles.filter(ok), c = Object.fromEntries(PLAY_TILES.map(t => [t, 0])); use.forEach(t => c[t]++);
  let states = [{ pr: 0, m: 0, t: 0, g: [] }];
  for (const [n, r] of [['m', runs], ['s', runs], ['p', runs], ['', false]]) {
    const parts = suit(n ? [1, 2, 3, 4, 5, 6, 7, 8, 9].map(i => c[i + n]) : [...WINDS, ...DRAGONS].map(t => c[t]), n, r, pungs), next = {};
    for (const a of states) for (const b of parts) { const pr = a.pr + b.pr, m = a.m + b.m, t = a.t + b.t; if (pr > 1 || m + k > 4) continue; const key = `${pr}${m}`; if (!next[key] || t > next[key].t) next[key] = { pr, m, t, g: [...a.g, ...b.g] }; }
    states = Object.values(next);
  }
  const far = s => 8 - 2 * (s.m + k) - Math.min(s.t, 4 - k - s.m) - s.pr;
  const s = states.sort((a, b) => far(a) - far(b) || b.m - a.m)[0], room = 4 - k - s.m;
  const parts = s.g.filter(g => g.kind === 'part').sort((a, b) => live(b, left) - live(a, left)), groups = [...s.g.filter(g => g.kind !== 'part'), ...parts.slice(0, room)];
  const rest = [...tiles]; groups.forEach(g => g.tiles.forEach(t => rest.splice(rest.indexOf(t), 1)));
  if (!s.pr) { const t = rest.filter(ok).sort((a, b) => left(b) - left(a))[0]; if (t) { rest.splice(rest.indexOf(t), 1); groups.push({ kind: 'single', tiles: [t], need: [t] }); } }
  return { away: far(s) + 1, groups, open: room - Math.min(room, parts.length), rest: sortTiles(rest) };
}
const live = (g, left) => g.need.reduce((n, t) => n + left(t), 0);

/** Ideas for the player who owns this view, best first. */
export function ideas(v) {
  const me = v.players[v.seat], tiles = v.hand, melds = me.melds, k = melds.length, all = [...tiles, ...melds.flatMap(m => m.tiles)], n = t => all.filter(x => x === t).length;
  const seen = [...all, ...v.discards.map(d => d.t), ...v.players.flatMap((p, i) => (i === v.seat ? [] : p.melds.flatMap(m => m.tiles)))], left = t => Math.max(0, 4 - seen.filter(x => x === t).length);
  const seat = WINDS[(v.seat - v.dealer + 4) % 4], special = [...DRAGONS, ...new Set([seat, WINDS[v.round]])], worth = t => (t === seat && t === WINDS[v.round] ? 2 : 1);
  const flower = v.rules.flowers ? (me.flowers.length ? me.flowers.filter(f => +f[1] === (v.seat - v.dealer + 4) % 4 + 1).length : 1) : 0;
  const sets = special.reduce((s, t) => s + (n(t) >= 3 ? worth(t) : 0), 0), out = [];
  const add = (id, name, how, fan, s) => { const total = Math.min(v.rules.maxFan, fan + flower); out.push({ id, name, how, fan: total, points: tableValue(total, v.rules.table), enough: total >= v.rules.minFan, ...s }); };
  const noChow = melds.every(m => m.type !== 'chow'), suits = [...new Set(melds.map(m => m.tiles[0]).filter(t => t[1]).map(t => t[1]))];
  add('any', 'Quickest win', 'Any 4 sets and a pair.', sets, split(tiles, k, {}, left));
  if (melds.every(m => m.type === 'chow')) add('allChows', 'All runs', 'Four runs like 3-4-5, plus a pair.', 1, split(tiles, k, { pungs: false }, left));
  if (noChow) add('allPungs', 'All triplets', 'Four sets of the same tile, plus a pair.', 3 + sets, split(tiles, k, { runs: false }, left));
  if (suits.length < 2) {
    const pick = f => (suits.length ? suits : ['m', 's', 'p']).map(s => ({ s, r: split(tiles, k, { ok: f(s) }, left) })).sort((a, b) => a.r.away - b.r.away)[0];
    const mix = pick(s => t => t[1] === s || t.length === 1), pure = pick(s => t => t[1] === s);
    add('mixedSuit', `${SUITS[mix.s]} with honors`, `Only ${SUITS[mix.s].toLowerCase()}, winds and dragons.`, 3 + sets, mix.r);
    if (melds.every(m => m.tiles[0][1])) add('oneSuit', `Pure ${SUITS[pure.s].toLowerCase()}`, `Every tile is ${SUITS[pure.s].toLowerCase()}. No winds or dragons.`, 7, pure.r);
  }
  if (!k) {
    const kinds = [...new Set(tiles)], pairs = kinds.filter(t => n(t) >= 2), singles = kinds.filter(t => n(t) === 1 || n(t) === 3).filter(t => !pairs.includes(t)).sort((a, b) => left(b) - left(a)).slice(0, 7 - pairs.length);
    const g = [...pairs.slice(0, 7).map(t => ({ kind: 'pair', tiles: [t, t], need: [] })), ...singles.map(t => ({ kind: 'single', tiles: [t], need: [t] }))], rest = [...tiles]; g.forEach(x => x.tiles.forEach(t => rest.splice(rest.indexOf(t), 1)));
    add('sevenPairs', 'Seven pairs', 'Seven different pairs. Never call Pong or Chow.', 4, { away: 7 - Math.min(7, pairs.length), groups: g, open: 7 - g.length, rest: sortTiles(rest), pairs: true });
    const ends = PLAY_TILES.filter(t => t.length === 1 || '19'.includes(t[0])), have = ends.filter(t => n(t)), twin = have.find(t => n(t) > 1);
    if (have.length >= 8) { const keep = [...have, ...(twin ? [twin] : [])], r2 = [...tiles]; keep.forEach(t => r2.splice(r2.indexOf(t), 1)); add('thirteenOrphans', 'Thirteen orphans', 'One of every 1, 9, wind and dragon, plus one double.', 13, { away: 14 - keep.length, groups: [{ kind: 'pair', tiles: sortTiles(keep), need: [] }, { kind: 'missing', tiles: [], need: ends.filter(t => !n(t)) }], open: 0, rest: sortTiles(r2) }); }
  }
  const extra = special.filter(t => n(t) === 2).map(t => ({ t, fan: worth(t), left: left(t) }));
  const score = x => x.away - .2 * Math.min(x.fan, 8) + (x.enough ? 0 : 3);
  out.sort((a, b) => score(a) - score(b));
  return { list: out.filter((x, i) => i < 2 || x.away <= 6).slice(0, 6), extra, left };
}
