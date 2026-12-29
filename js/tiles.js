// Draws each tile as a small picture, with a plain number in the corner for people who can't read the characters.
import { tileName, isBonus, WINDS } from './scoring.js';
const RED = '#c0202c', BLUE = '#1c4c9c', GREEN = '#167a4c', INK = '#1b2430';
const zh = (ch, x, y, size, fill) => `<text x="${x}" y="${y}" font-size="${size}" fill="${fill}" text-anchor="middle" class="zh">${ch}</text>`;
const corner = (s, fill = INK) => `<text x="5" y="16" font-size="16" fill="${fill}" class="num">${s}</text>`;

const DOTS = {
  1: [[1, 1]], 2: [[1, 0], [1, 2]], 3: [[0, 0], [1, 1], [2, 2]], 4: [[0, 0], [2, 0], [0, 2], [2, 2]],
  5: [[0, 0], [2, 0], [1, 1], [0, 2], [2, 2]], 6: [[0, 0], [2, 0], [0, 1.15], [2, 1.15], [0, 2], [2, 2]],
  7: [[0, -.1], [1, .25], [2, .6], [0, 1.3], [2, 1.3], [0, 2.05], [2, 2.05]],
  8: [0, 1, 2, 3].flatMap(r => [[0, r * .68], [2, r * .68]]), 9: [0, 1, 2].flatMap(r => [0, 1, 2].map(c => [c, r])),
};
const STICKS = { 2: [1, 1], 3: [1, 2], 4: [2, 2], 5: [2, 1, 2], 6: [3, 3], 7: [1, 3, 3], 8: [4, 4], 9: [3, 3, 3] };

function art(t) {
  const n = +t[0];
  if (isBonus(t)) {
    const k = +t[1] - 1, f = t[0] === 'F';
    return corner(t[1], f ? RED : BLUE) + zh((f ? '梅蘭菊竹' : '春夏秋冬')[k], 31, 56, 34, f ? RED : BLUE) +
      `<text x="31" y="73" font-size="11" fill="${f ? RED : BLUE}" text-anchor="middle" class="num">${f ? 'flower' : 'season'}</text>`;
  }
  if (WINDS.includes(t)) return corner(t) + zh('東南西北'[WINDS.indexOf(t)], 30, 60, 42, INK);
  if (t === 'R') return zh('中', 30, 56, 46, RED);
  if (t === 'G') return zh('發', 30, 56, 46, GREEN);
  if (t === 'B') return `<rect x="12" y="14" width="36" height="52" rx="2" fill="none" stroke="${BLUE}" stroke-width="4"/><rect x="18" y="20" width="24" height="40" fill="none" stroke="${BLUE}" stroke-width="1.5"/>`;
  if (t[1] === 'm') return corner(n) + zh('一二三四五六七八九'[n - 1], 33, 40, 27, INK) + zh('萬', 33, 70, 28, RED);
  if (t[1] === 'p') {
    const r = n === 1 ? 18 : n < 7 ? 7.5 : 6.6;
    return corner(n) + DOTS[n].map(([x, y], i) => {
      const cx = 17 + x * 14.5, cy = (n === 1 ? 24 : 27) + y * 20.5, col = [BLUE, RED, GREEN][(n === 1 ? 1 : i) % 3];
      return `<circle cx="${cx}" cy="${cy}" r="${r}" fill="${col}"/><circle cx="${cx}" cy="${cy}" r="${r * .55}" fill="none" stroke="#fff" stroke-width="${n === 1 ? 3 : 1.4}"/>`;
    }).join('');
  }
  if (n === 1) return corner(1) + `<g fill="${GREEN}"><ellipse cx="31" cy="46" rx="12" ry="15" transform="rotate(25 31 46)"/><circle cx="40" cy="28" r="7"/><path d="M24 56 12 72l9-1 3 5 7-17z"/><path d="M46 26l8 3-8 3z" fill="${RED}"/><path d="M33 60v13m5-15v14" stroke="${RED}" stroke-width="2.5"/></g><circle cx="42" cy="27" r="1.8" fill="#fff"/><path d="M24 42q8 1 11 12" stroke="#fff" stroke-width="2" fill="none"/>`;
  const rows = STICKS[n], h = 54 / rows.length;
  return corner(n) + rows.map((k, r) => Array.from({ length: k }, (_, i) => {
    const x = 33 + (i - (k - 1) / 2) * (k === 4 ? 10.5 : 13), y = 21 + r * h, len = h - 4, red = n % 2 && i === (k - 1) / 2 && (r === (rows.length === 3 && n !== 7 ? 1 : 0));
    return `<g fill="${red ? RED : GREEN}"><rect x="${x - 3}" y="${y}" width="6" height="${len}" rx="3"/><rect x="${x - 4}" y="${y + len / 2 - 1.5}" width="8" height="3" rx="1.5"/></g>`;
  }).join('')).join('');
}
const cache = {};
export const face = t => (cache[t] ||= `<svg viewBox="0 0 60 80" aria-hidden="true">${art(t)}</svg>`);
export const tile = (t, cls = '') => `<span class="tile ${cls}" role="img" aria-label="${tileName(t)}">${face(t)}</span>`;
export const hand = (tiles, cls = '') => `<div class="hand ${cls}">${tiles.map(t => tile(t)).join('')}</div>`;
