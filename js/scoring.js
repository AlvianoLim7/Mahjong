// Hong Kong mahjong scoring. No screens in here, only rules, so it can be tested alone.
// Tile codes: 1m-9m characters, 1s-9s bamboo, 1p-9p dots, E S W N winds,
// R G B red/green/white dragon, F1-F4 flowers, Q1-Q4 seasons.

export const WINDS = ['E', 'S', 'W', 'N'];
export const WIND_NAMES = ['East', 'South', 'West', 'North'];
export const DRAGONS = ['R', 'G', 'B'];
export const SUITS = { m: 'Characters', s: 'Bamboo', p: 'Dots' };
export const PLAY_TILES = [
  ...['m', 's', 'p'].flatMap(s => [1, 2, 3, 4, 5, 6, 7, 8, 9].map(n => n + s)), ...WINDS, ...DRAGONS];
export const BONUS_TILES = ['F1', 'F2', 'F3', 'F4', 'Q1', 'Q2', 'Q3', 'Q4'];
export const ALL_TILES = [...PLAY_TILES, ...BONUS_TILES];

export const DEFAULT_RULES = {
  minFan: 3, maxFan: 10, table: 'half', pay: 'discarder', sevenPairs: true, flowers: true, unit: 0, currency: 'Rp',
};

const HONORS = [...WINDS, ...DRAGONS];
export const isBonus = t => /^[FQ][1-4]$/.test(t);
const isHonor = t => HONORS.includes(t);
const isEnd = t => /^[19][msp]$/.test(t);
const suitOf = t => (isHonor(t) ? null : t[1]);
const sum = a => a.reduce((x, y) => x + y, 0);

export function tileName(t) {
  if (isBonus(t)) {
    const n = +t[1];
    return (t[0] === 'F' ? ['Plum', 'Orchid', 'Chrysanthemum', 'Bamboo flower'] : ['Spring', 'Summer', 'Autumn', 'Winter'])[n - 1];
  }
  if (WINDS.includes(t)) return WIND_NAMES[WINDS.indexOf(t)] + ' wind';
  if (DRAGONS.includes(t)) return ['Red dragon', 'Green dragon', 'White dragon'][DRAGONS.indexOf(t)];
  return `${t[0]} ${SUITS[t[1]].toLowerCase()}`;
}
export const sortTiles = a => [...a].sort((x, y) => ALL_TILES.indexOf(x) - ALL_TILES.indexOf(y));

function countTiles(tiles) {
  const c = Object.fromEntries(PLAY_TILES.map(t => [t, 0]));
  tiles.forEach(t => c[t]++);
  return c;
}

// Every way to split the tiles into 4 sets + 1 pair, using exactly `kongs` kongs.
function splits(tiles) {
  const kongs = tiles.length - 14;
  const c = countTiles(tiles), out = [];
  const walk = (sets, k) => {
    const t = PLAY_TILES.find(x => c[x]);
    if (!t) { if (sets.length === 4 && k === 0) out.push(sets); return; }
    if (sets.length === 4) return;
    if (k && c[t] === 4) { c[t] -= 4; walk([...sets, { type: 'kong', tiles: [t, t, t, t] }], k - 1); c[t] += 4; }
    if (c[t] >= 3) { c[t] -= 3; walk([...sets, { type: 'pung', tiles: [t, t, t] }], k); c[t] += 3; }
    if (!isHonor(t) && +t[0] <= 7) {
      const run = [0, 1, 2].map(i => +t[0] + i + t[1]);
      if (run.every(x => c[x])) {
        run.forEach(x => c[x]--); walk([...sets, { type: 'chow', tiles: run }], k); run.forEach(x => c[x]++);
      }
    }
  };
  for (const p of PLAY_TILES) if (c[p] >= 2) {
    const before = out.length;
    c[p] -= 2; walk([], kongs); c[p] += 2;
    for (let i = before; i < out.length; i++) out[i] = { sets: out[i], pair: p };
  }
  return out;
}

const isThirteenOrphans = (tiles, c) =>
  tiles.length === 14 && PLAY_TILES.every(t => (isHonor(t) || isEnd(t) ? c[t] >= 1 : c[t] === 0));
const isSevenPairs = (tiles, c) => tiles.length === 14 && Object.values(c).every(n => n % 2 === 0);
function isNineGates(tiles, c) {
  const s = suitOf(tiles[0]);
  return tiles.length === 14 && s && tiles.every(t => suitOf(t) === s) &&
    [3, 1, 1, 1, 1, 1, 1, 1, 3].every((n, i) => c[i + 1 + s] >= n);
}

// Sets already laid on the table can't be regrouped, so a split must contain each of them.
function keepsMelds(sets, melds) {
  const left = sets.map(s => s.type + s.tiles.join());
  return melds.every(m => { const i = left.indexOf(m.type + m.tiles.join()); if (i < 0) return false; left.splice(i, 1); return true; });
}

/** ctx: { seat 0-3, round 0-3, self, concealed, pairWait, special: [], melds: [] (sets on the table), quick (skip hints) } */
export function scoreHand(allTiles, ctx = {}, rulesIn = {}) {
  const rules = { ...DEFAULT_RULES, ...rulesIn };
  const special = new Set(ctx.special || []);
  const bonus = allTiles.filter(isBonus), tiles = sortTiles(allTiles.filter(t => !isBonus(t)));
  const fail = (code, message, extra = {}) => ({ ok: false, code, message, ...extra });

  if (allTiles.some(t => !ALL_TILES.includes(t))) return fail('bad', 'One tile is not recognised.');
  const c = countTiles(tiles);
  const five = PLAY_TILES.find(t => c[t] > 4);
  if (five) return fail('five', `There are ${c[five]} of ${tileName(five)}. A set only has 4, so at least one is wrong.`);
  const twice = bonus.find((t, i) => bonus.indexOf(t) !== i);
  if (twice) return fail('twice', `${tileName(twice)} is in there twice. Each flower exists once.`);
  if (tiles.length < 14) {
    const n = 14 - tiles.length;
    return fail('few', tiles.length ? `${n} more tile${n > 1 ? 's' : ''} needed. A winning hand has 14, not counting flowers.` : 'Add the winning hand to see its points.');
  }
  if (tiles.length > 18) return fail('many', `${tiles.length} tiles is too many. The most a hand can have is 18, with four kongs.`);

  const options = [];
  const allHonor = tiles.every(isHonor);
  const suits = new Set(tiles.map(suitOf).filter(Boolean)), hasHonor = tiles.some(isHonor);
  let asksPairWait = false;

  // Points that depend on how the hand was won, and on flowers.
  const extras = strict => {
    const x = [];
    if (special.has('doubleKong')) x.push(['doubleKong', 8]);
    else if (special.has('replacement')) x.push(['replacement', 1]);
    if (ctx.self) x.push(['self', 1]);
    if (ctx.concealed && !strict) x.push(['concealed', 1]);
    if (special.has('robbing')) x.push(['robbing', 1]);
    if (special.has('last')) x.push(['last', 1]);
    if (rules.flowers) {
      if (!bonus.length) x.push(['noFlowers', 1]);
      for (const [letter, own, all] of [['F', 'ownFlower', 'allFlowers'], ['Q', 'ownSeason', 'allSeasons']]) {
        const set = bonus.filter(t => t[0] === letter);
        if (set.length === 4) x.push([all, 2]);
        else if (set.includes(letter + ((ctx.seat || 0) + 1))) x.push([own, 1]);
      }
    }
    return x;
  };
  const suitItems = () => (suits.size !== 1 ? [] : hasHonor ? [['mixedSuit', 3]] : [['oneSuit', 7]]);
  const add = (items, limits, sets, pair, strict = false) => {
    if (special.has('heavenly')) limits.push(['heavenly', 13]);
    if (special.has('earthly')) limits.push(['earthly', 13]);
    if (allHonor) limits.push(['allHonors', 10]);
    const normal = [...items, ...extras(strict)];
    const limit = limits.sort((a, b) => b[1] - a[1])[0];
    const total = sum(normal.map(i => i[1]));
    const useLimit = limit && limit[1] >= total;
    options.push({ raw: useLimit ? limit[1] : total, items: useLimit ? [limit] : normal, limit: !!useLimit, sets, pair });
  };

  if (isThirteenOrphans(tiles, c)) add([], [['thirteenOrphans', 13]], null, null, true);
  const melds = ctx.melds || [];
  if (rules.sevenPairs && !melds.length && isSevenPairs(tiles, c)) add([['sevenPairs', 4], ...suitItems()], [], null, null, true);

  for (const { sets, pair } of splits(tiles)) {
    if (!keepsMelds(sets, melds)) continue;
    const items = [], limits = [];
    const big = sets.filter(s => s.type !== 'chow').map(s => s.tiles[0]);
    const all3 = big.length === 4;
    const ends = tiles.every(isEnd), endsHonors = tiles.every(t => isEnd(t) || isHonor(t));
    if (!big.length) items.push(['allChows', 1]);
    if (all3) items.push(['allPungs', 3]);
    if (all3 && endsHonors && hasHonor && !allHonor) items.push(['mixedEnds', 1]);
    items.push(...suitItems());
    const dr = big.filter(t => DRAGONS.includes(t)), wi = big.filter(t => WINDS.includes(t));
    if (dr.length === 3) items.push(['bigDragons', 5]);
    if (dr.length === 2 && DRAGONS.includes(pair)) items.push(['smallDragons', 3]);
    if (wi.length === 3 && WINDS.includes(pair)) items.push(['smallWinds', 6]);
    dr.forEach(t => items.push([{ R: 'redDragon', G: 'greenDragon', B: 'whiteDragon' }[t], 1]));
    if (wi.includes(WINDS[ctx.seat || 0])) items.push(['seatWind', 1]);
    if (wi.includes(WINDS[ctx.round || 0])) items.push(['roundWind', 1]);

    if (wi.length === 4) limits.push(['bigWinds', 13]);
    if (sets.every(s => s.type === 'kong')) limits.push(['allKongs', 13]);
    if (all3 && ends) limits.push(['allEnds', 10]);
    if (ctx.concealed && isNineGates(tiles, c)) limits.push(['nineGates', 10]);
    if (all3 && ctx.concealed) {
      if (ctx.self || ctx.pairWait) limits.push(['hiddenPungs', 10]);
      else asksPairWait = true;
    }
    add(items, limits, sets, pair);
  }

  if (!options.length) {
    const pairs = isSevenPairs(tiles, c);
    return fail('nowin', pairs ? 'This is Seven Pairs, which is switched off in your house rules.' : 'These tiles do not make 4 sets and a pair, so this is not a win.',
      { suspects: pairs || ctx.quick ? [] : suspects(tiles, rules) });
  }
  const best = options.sort((a, b) => b.raw - a.raw)[0];
  const fan = Math.min(best.raw, rules.maxFan);
  return { ok: true, ...best, fan, capped: best.raw > fan, enough: fan >= rules.minFan, asksPairWait,
    items: best.items.map(([id, f]) => ({ id, fan: f })) };
}

// If a photo was misread by one tile, find which tiles could be the wrong one.
function suspects(tiles, rules) {
  const found = [];
  for (const t of new Set(tiles)) {
    const rest = [...tiles]; rest.splice(rest.indexOf(t), 1);
    const c = countTiles(rest);
    const near = PLAY_TILES.filter(x => x !== t && c[x] < 4 && suitOf(x) === suitOf(t));
    if (near.some(x => {
      const h = [...rest, x], hc = countTiles(h);
      return splits(h).length || isThirteenOrphans(h, hc) || (rules.sevenPairs && isSevenPairs(h, hc));
    })) found.push(t);
  }
  return found.length <= 4 ? found : [];
}

const HALF = [1, 2, 4, 8, 16, 24, 32, 48, 64, 96, 128, 192, 256, 384];
/** Table value for a fan count: what the winner gets from a discard win. */
export const tableValue = (fan, table) => (table === 'full' ? 2 ** fan : HALF[fan]);

/** Points won or lost by each of the 4 players. Always adds up to zero. */
export function payments(fan, winner, from, rulesIn = {}) {
  const rules = { ...DEFAULT_RULES, ...rulesIn };
  const v = tableValue(Math.min(fan, rules.maxFan), rules.table);
  const d = [0, 1, 2, 3].map(i => {
    if (i === winner) return 0;
    if (from == null) return -v / 2;
    if (rules.pay === 'discarder') return i === from ? -v : 0;
    return i === from ? -v / 2 : -v / 4;
  });
  d[winner] = -sum(d);
  return d;
}

/** Who is dealer and which round it is, after the hands so far. */
export function nextDeal(hands) {
  const h = hands[hands.length - 1];
  if (!h) return { dealer: 0, round: 0 };
  const { dealer, round } = h;
  if (h.type !== 'win' || h.winner === dealer) return { dealer, round };
  return { dealer: (dealer + 1) % 4, round: dealer === 3 ? (round + 1) % 4 : round };
}

/** Fewest payments that settle everybody. */
export function settle(totals) {
  const owe = [], get = [];
  totals.forEach((v, i) => { if (v < 0) owe.push({ i, v: -v }); if (v > 0) get.push({ i, v }); });
  owe.sort((a, b) => b.v - a.v); get.sort((a, b) => b.v - a.v);
  const out = [];
  while (owe.length && get.length) {
    const v = Math.min(owe[0].v, get[0].v);
    out.push({ from: owe[0].i, to: get[0].i, v });
    if (!(owe[0].v -= v)) owe.shift();
    if (!(get[0].v -= v)) get.shift();
  }
  return out;
}

// Names and plain explanations, used on the result and in the guide.
const T = s => s.split(' ');
export const FAN = {
  allChows: { n: 'All runs', zh: '平糊', f: 1, w: 'Every set is a run, like 3-4-5.', ex: T('1m 2m 3m 4s 5s 6s 2p 3p 4p 6p 7p 8p 9s 9s') },
  allPungs: { n: 'All triplets', zh: '對對糊', f: 3, w: 'Every set is three or four of the same tile.', ex: T('2m 2m 2m 5s 5s 5s 7p 7p 7p N N N 8s 8s') },
  mixedSuit: { n: 'One suit with honors', zh: '混一色', f: 3, w: 'Only one suit, plus winds or dragons.', ex: T('1s 2s 3s 4s 5s 6s 7s 7s 7s E E E G G') },
  oneSuit: { n: 'Pure one suit', zh: '清一色', f: 7, w: 'Every tile is from the same suit.', ex: T('1p 2p 3p 3p 4p 5p 6p 6p 6p 7p 8p 9p 9p 9p') },
  sevenPairs: { n: 'Seven pairs', zh: '七對子', f: 4, w: 'Seven pairs instead of 4 sets and a pair.', ex: T('1m 1m 4m 4m 2s 2s 8s 8s 3p 3p E E R R') },
  redDragon: { n: 'Red dragon set', zh: '紅中', f: 1, w: 'Three or four red dragons.', ex: T('R R R') },
  greenDragon: { n: 'Green dragon set', zh: '發財', f: 1, w: 'Three or four green dragons.', ex: T('G G G') },
  whiteDragon: { n: 'White dragon set', zh: '白板', f: 1, w: 'Three or four white dragons.', ex: T('B B B') },
  seatWind: { n: 'Your seat wind', zh: '門風', f: 1, w: 'Three or four of the wind you are sitting at.', ex: T('S S S') },
  roundWind: { n: 'Table wind', zh: '圈風', f: 1, w: 'Three or four of the table wind. It starts as East and changes after everyone has been dealer.', ex: T('E E E') },
  mixedEnds: { n: 'Ones, nines and honors', zh: '花么九', f: 1, w: 'Triplets of only 1s, 9s, winds and dragons. All triplets adds 3 more.', ex: T('1m 1m 1m 9s 9s 9s 9p 9p 9p N N N R R') },
  smallDragons: { n: 'Small three dragons', zh: '小三元', f: 3, w: 'Two dragon sets and a pair of the third. With the two sets, 5 in total.', ex: T('R R R G G G B B 2m 3m 4m 7p 7p 7p') },
  bigDragons: { n: 'Big three dragons', zh: '大三元', f: 5, w: 'Sets of all three dragons. With the three sets, 8 in total.', ex: T('R R R G G G B B B 2m 3m 4m 7p 7p') },
  smallWinds: { n: 'Small four winds', zh: '小四喜', f: 6, w: 'Three wind sets and a pair of the fourth.', ex: T('E E E S S S W W W N N 2m 3m 4m') },
  self: { n: 'Drew it yourself', zh: '自摸', f: 1, w: 'The winning tile came from the wall, not from a discard.' },
  concealed: { n: 'Hidden hand', zh: '門前清', f: 1, w: 'The winner never took a discard to make an open set.' },
  noFlowers: { n: 'No flowers', zh: '無花', f: 1, w: 'The winner has no flower or season tiles.' },
  ownFlower: { n: 'Own flower', zh: '正花', f: 1, w: 'The flower number matches the seat: East 1, South 2, West 3, North 4.', ex: T('F1') },
  ownSeason: { n: 'Own season', zh: '正花', f: 1, w: 'The season number matches the seat: East 1, South 2, West 3, North 4.', ex: T('Q1') },
  allFlowers: { n: 'All four flowers', zh: '一台花', f: 2, w: 'Holding the full set of four flowers.', ex: T('F1 F2 F3 F4') },
  allSeasons: { n: 'All four seasons', zh: '一台花', f: 2, w: 'Holding the full set of four seasons.', ex: T('Q1 Q2 Q3 Q4') },
  last: { n: 'Last tile', zh: '海底撈月', f: 1, w: 'Won on the last wall tile or the last discard.' },
  replacement: { n: 'Replacement tile', zh: '槓上開花', f: 1, w: 'Won on the extra tile drawn after a kong or a flower.' },
  robbing: { n: 'Robbing a kong', zh: '搶槓', f: 1, w: 'Won with the tile someone was adding to make a kong.' },
  doubleKong: { n: 'Kong after kong', zh: '槓上槓', f: 8, w: 'Won on the replacement tile of a kong that was itself made with a replacement tile.' },
  allHonors: { n: 'All honors', zh: '字一色', f: 10, limit: 1, w: 'Only winds and dragons.', ex: T('E E E S S S N N N R R R G G') },
  hiddenPungs: { n: 'Four hidden triplets', zh: '四暗刻', f: 10, limit: 1, w: 'Four triplets, none taken from a discard.', ex: T('2m 2m 2m 5s 5s 5s 7p 7p 7p 9p 9p 9p 8s 8s') },
  allEnds: { n: 'All ones and nines', zh: '清么九', f: 10, limit: 1, w: 'Triplets of only 1s and 9s.', ex: T('1m 1m 1m 9m 9m 9m 1s 1s 1s 9p 9p 9p 1p 1p') },
  nineGates: { n: 'Nine gates', zh: '九子連環', f: 10, limit: 1, w: 'Hidden 1112345678999 in one suit, plus any tile of it.', ex: T('1s 1s 1s 2s 3s 4s 5s 5s 6s 7s 8s 9s 9s 9s') },
  bigWinds: { n: 'Big four winds', zh: '大四喜', f: 13, limit: 1, w: 'Sets of all four winds.', ex: T('E E E S S S W W W N N N 5p 5p') },
  allKongs: { n: 'Four kongs', zh: '十八羅漢', f: 13, limit: 1, w: 'Four kongs and a pair.', ex: T('2m 2m 2m 2m 5s 5s 5s 5s 7p 7p 7p 7p N N N N 8s 8s') },
  thirteenOrphans: { n: 'Thirteen orphans', zh: '十三么', f: 13, limit: 1, w: 'One of every 1, 9, wind and dragon, plus a double.', ex: T('1m 9m 1s 9s 1p 9p E S W N R G B B') },
  heavenly: { n: 'Heavenly hand', zh: '天糊', f: 13, limit: 1, w: 'The dealer wins with the starting tiles.' },
  earthly: { n: 'Earthly hand', zh: '地糊', f: 13, limit: 1, w: 'Won on the dealer\'s first discard.' },
};
