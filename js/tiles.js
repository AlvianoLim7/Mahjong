// Draws each tile in the style of a traditional Hong Kong set. All artwork is made here from simple shapes.
import { tileName, isBonus, WINDS } from './scoring.js?v=myamaxar';
const RED = '#b4231f', BLUE = '#24408e', GREEN = '#1c6b3c', INK = '#15181c';
const ink = (ch, x, y, size, fill) => `<text x="${x}" y="${y}" font-size="${size}" fill="${fill}" text-anchor="middle" class="ink">${ch}</text>`;
const digit = (s, x, y, size, fill) => `<text x="${x}" y="${y}" font-size="${size}" fill="${fill}" class="num">${s}</text>`;
const R1 = n => Math.round(n * 100) / 100;

// Dots: rings inside rings.
const coin = (x, y, r, c) => `<circle cx="${x}" cy="${y}" r="${R1(r * .88)}" fill="none" stroke="${c}" stroke-width="${R1(r * .24)}"/><circle cx="${x}" cy="${y}" r="${R1(r * .5)}" fill="none" stroke="${c}" stroke-width="${R1(r * .17)}"/><circle cx="${x}" cy="${y}" r="${R1(r * .2)}" fill="${c}"/>`;
const bigCoin = () => {
  let s = `<circle cx="30" cy="40" r="21" fill="none" stroke="${GREEN}" stroke-width="2.4"/><circle cx="30" cy="40" r="11.5" fill="none" stroke="${GREEN}" stroke-width="2"/><circle cx="30" cy="40" r="5" fill="${RED}"/>`;
  for (let i = 0; i < 12; i++) { const a = i * Math.PI / 6; s += `<ellipse cx="${R1(30 + 16.3 * Math.cos(a))}" cy="${R1(40 + 16.3 * Math.sin(a))}" rx="2.9" ry="1.7" transform="rotate(${i * 30} ${R1(30 + 16.3 * Math.cos(a))} ${R1(40 + 16.3 * Math.sin(a))})" fill="${GREEN}"/>`; }
  return s;
};
const G = GREEN, B = BLUE, X = RED;
const DOTS = {
  2: [10, [30, 23, G], [30, 57, G]], 3: [9, [16, 19, G], [30, 40, X], [44, 61, B]], 4: [9.6, [18, 23, G], [42, 23, B], [18, 57, B], [42, 57, G]],
  5: [8.8, [16, 20, G], [44, 20, G], [30, 40, X], [16, 60, G], [44, 60, G]], 6: [8.6, [19, 18, G], [41, 18, G], [19, 44, X], [41, 44, X], [19, 63, X], [41, 63, X]],
  7: [7.6, [14, 13, G], [30, 21, G], [46, 29, G], [20, 48, X], [40, 48, X], [20, 65, X], [40, 65, X]],
  8: [7.8, ...[14, 31.4, 48.8, 66.2].flatMap(y => [[20, y, B], [40, y, B]])], 9: [7.8, ...[[18, G], [40, X], [62, B]].flatMap(([y, c]) => [[12.5, y, c], [30, y, c], [47.5, y, c]])],
};
// Bamboo: a hollow stick with a joint in the middle.
const stick = (x, y, h, c, turn = 0) => {
  const w = 3.3, k = h / 2;
  return `<g transform="translate(${x} ${y})${turn ? ` rotate(${turn})` : ''}"><path d="M${-w} ${-k + 2}q0-2 ${w}-2t${w} 2v${R1(k - 5)}q-1.6 3 0 6v${R1(k - 5)}q0 2-${w} 2t${-w}-2v${R1(-k + 5)}q1.6-3 0-6z" fill="none" stroke="${c}" stroke-width="2.3" stroke-linejoin="round"/><path d="M0 ${-k + 5.5}V-3.6M0 3.6V${k - 5.5}" stroke="${c}" stroke-width="1.3" stroke-linecap="round"/></g>`;
};
const col = (xs, y, h, c = G) => xs.map(x => stick(x, y, h, c)).join('');
const BAMBOO = {
  2: () => stick(30, 23, 27, G) + stick(30, 57, 27, G), 3: () => stick(30, 23, 27, G) + col([18, 42], 57, 27), 4: () => col([19, 41], 23, 27) + col([19, 41], 57, 27),
  5: () => col([13, 47], 23, 27) + stick(30, 40, 27, X) + col([13, 47], 57, 27), 6: () => col([14, 30, 46], 23, 27) + col([14, 30, 46], 57, 27),
  7: () => stick(30, 15, 19, X) + col([14, 30, 46], 39, 19) + col([14, 30, 46], 63, 19),
  8: () => col([10, 50], 22, 27) + stick(23, 21, 24, G, -38) + stick(37, 21, 24, G, 38) + col([10, 50], 58, 27) + stick(23, 59, 24, G, 38) + stick(37, 59, 24, G, -38),
  9: () => [16, 40, 64].map(y => stick(14, y, 20, G) + stick(30, y, 20, X) + stick(46, y, 20, G)).join(''),
};
const bird = () => `<g fill="none" stroke="${G}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
  <path d="M38 17c6 0 9 5 7 10-1 3-3 5-3 9 0 9-6 15-14 16-6 0-10-3-10-8 0-6 7-9 10-15 2-6 3-12 10-12z" fill="${G}22"/><path d="M46 21l7 2-7 3" fill="${X}" stroke="${X}"/><path d="M36 17c-2-4-1-7 2-9M39 16c0-3 2-6 5-6"/>
  <path d="M24 38c5-3 10-3 14 0M22 43c5-2 10-2 14 1"/><path d="M20 49c-4 6-7 13-9 21M24 52c-3 6-5 12-6 19M28 53c-1 6-2 11-2 17"/><path d="M14 58h34" stroke-width="2.6"/><path d="M34 51v7M38 49v9" stroke="${X}"/></g><circle cx="40" cy="22" r="1.9" fill="${INK}"/>`;

// Flowers and seasons.
const bloom = (x, y, n, r, pr, c, core = c) => Array.from({ length: n }, (_, i) => { const a = i * 2 * Math.PI / n - Math.PI / 2; return `<ellipse cx="${R1(x + r * Math.cos(a))}" cy="${R1(y + r * Math.sin(a))}" rx="${pr}" ry="${R1(pr * .72)}" transform="rotate(${R1(a * 180 / Math.PI)} ${R1(x + r * Math.cos(a))} ${R1(y + r * Math.sin(a))})" fill="${c}22" stroke="${c}" stroke-width="1.4"/>`; }).join('') + `<circle cx="${x}" cy="${y}" r="2" fill="${core}"/>`;
const leaf = (x, y, turn, c, l = 13) => `<path d="M0 0q${l / 2}-5 ${l} 0q${-l / 2} 5 ${-l} 0z" transform="translate(${x} ${y}) rotate(${turn})" fill="${c}"/>`;
const line = (d, c, w = 1.9) => `<path d="${d}" fill="none" stroke="${c}" stroke-width="${w}" stroke-linecap="round"/>`;
const PLANTS = {
  F1: c => line('M14 72q8-14 18-20t14-22', c, 2.4) + line('M32 52q-8-4-14-12', c) + bloom(46, 29, 5, 5, 4, c) + bloom(17, 39, 5, 5, 4, c) + bloom(35, 53, 5, 5, 4, c),
  F2: c => line('M30 72q-2-22-18-32M30 72q0-26 4-40M30 72q4-20 18-28M30 72q-8-12-20-14', c, 2.4) + bloom(36, 32, 5, 5.5, 4.6, c),
  F3: c => line('M30 72V48', c, 2.4) + leaf(30, 66, 200, c) + leaf(30, 60, -25, c) + bloom(30, 38, 12, 11, 4.6, c) + bloom(30, 38, 8, 5.5, 3, c),
  F4: c => line('M24 72V26M37 72V34', c, 3.4) + line('M20 44h8M20 58h8M33 50h8M33 62h8', '#fff', 1.6) + leaf(25, 34, -150, c) + leaf(25, 40, -205, c) + leaf(38, 40, -30, c) + leaf(38, 47, 20, c) + leaf(25, 28, -60, c, 11),
  Q1: c => line('M30 72V46', c, 2.4) + leaf(30, 66, 205, c, 15) + leaf(30, 62, -30, c, 15) + `<path d="M18 30q0 18 12 18t12-18q-6 2-7 7-1-8-5-12-4 4-5 12-1-5-7-7z" fill="${c}22" stroke="${c}" stroke-width="2" stroke-linejoin="round"/>`,
  Q2: c => line('M8 66q22 8 44 0', c, 2.2) + line('M12 71q18 5 36 0', c, 1.4) + `<path d="M30 28q8 10 0 26-8-16 0-26z" fill="${c}22" stroke="${c}" stroke-width="1.8"/><path d="M18 34q10 6 12 20-14-4-12-20zM42 34q-10 6-12 20 14-4 12-20zM8 46q12 0 22 10-16 4-22-10zM52 46q-12 0-22 10 16 4 22-10z" fill="${c}22" stroke="${c}" stroke-width="1.8" stroke-linejoin="round"/>`,
  Q3: c => line('M22 72q4-16 14-26', c, 2.4) + `<path d="M36 24l4 8 9-3-3 9 7 5-9 3 1 9-9-5-9 5 1-9-9-3 7-5-3-9 9 3z" fill="${c}22" stroke="${c}" stroke-width="2" stroke-linejoin="round"/>` + line('M36 32v20M27 44l9-3 9 3', c, 1.3),
  Q4: c => line('M10 70q16-6 40-34', c, 2.8) + bloom(44, 33, 6, 5.5, 3.6, c) + bloom(28, 50, 6, 5.5, 3.6, c) + line('M20 34v12M14.8 37l10.4 6M25.2 37l-10.4 6M14 64v8', c, 1.6),
};

let small = false; // small numbers in the corner, for people still learning the characters
export const showNumbers = on => { small = !!on; };
function art(t) {
  const n = +t[0];
  if (isBonus(t)) { const f = t[0] === 'F', c = f ? RED : GREEN; return `<g transform="translate(6 8) scale(.86)">${PLANTS[t](c)}</g>` + digit(t[1], 4, 17, 17, c) + ink((f ? '梅蘭菊竹' : '春夏秋冬')[+t[1] - 1], 49, 17, 15, c); }
  if (WINDS.includes(t)) return ink('東南西北'[WINDS.indexOf(t)], 30, 57, 46, INK);
  if (t === 'R') return ink('中', 30, 58, 50, RED);
  if (t === 'G') return ink('發', 30, 57, 46, GREEN);
  if (t === 'B') return `<path d="M15 10h30q0 6 6 6v48q-6 0-6 6H15q0-6-6-6V16q6 0 6-6z" fill="none" stroke="${BLUE}" stroke-width="3.6" stroke-linejoin="round"/><path d="M19.5 17h21q0 4 4 4v38q-4 0-4 4h-21q0-4-4-4V21q4 0 4-4z" fill="none" stroke="${BLUE}" stroke-width="1.5"/>`;
  if (t[1] === 'm') return ink('一二三四伍六七八九'[n - 1], 30, 35, 31, INK) + ink('萬', 30, 71, 34, RED);
  if (t[1] === 'p') return n === 1 ? bigCoin() : DOTS[n].slice(1).map(([x, y, c]) => coin(x, y, DOTS[n][0], c)).join('');
  return n === 1 ? bird() : BAMBOO[n]();
}
const cache = {};
/** The picture on a tile. Pass numbers = false for the plain picture. */
export const face = (t, numbers = small) => (cache[t + !!numbers] ||= `<svg viewBox="0 0 60 80" aria-hidden="true">${numbers && !isBonus(t) && !'RGB'.includes(t) ? `<g transform="translate(9 10) scale(.84)">${art(t)}</g>${digit(t[0], 4, 16, 17, INK)}` : art(t)}</svg>`);
export const tile = (t, cls = '') => `<span class="tile ${cls}" role="img" aria-label="${tileName(t)}">${face(t)}</span>`;
export const hand = (tiles, cls = '') => `<div class="hand ${cls}">${tiles.map(t => tile(t)).join('')}</div>`;
