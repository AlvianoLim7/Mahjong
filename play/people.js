// Small cartoon portraits, drawn from shapes. Players pick one.
const SKIN = ['#f2c9a1', '#d99a6c', '#e8b48a', '#b9764b', '#f6d5b5', '#c98a5e', '#eebf95', '#a9683f'];
const HAIR = ['#1d1a1c', '#2b1b14', '#3a2317', '#15151a', '#5b3420', '#1d1a1c', '#7a7a80', '#20161a'];
const SHIRT = ['#b3303a', '#2f7f7a', '#e2a02c', '#3f5fb5', '#7a4aa8', '#3f8f4f', '#4b5563', '#d0607a'];
const BACK = ['#ffd9a0', '#a8dcd3', '#f7b7a3', '#c9d6ff', '#ffe08a', '#d6c4f2', '#bfe3b4', '#f9c5d5'];
const TOP = [
  h => `<path d="M17 28c-1-14 8-19 15-19s17 4 15 19c-2-6-5-9-8-10-6 3-14 3-19 1-2 3-3 5-3 9z" fill="${h}"/>`,
  h => `<path d="M14 44c-3-22 2-36 18-36s21 14 18 36c-3 2-6 1-7-1 2-9 1-18-2-23-6 3-13 3-18 0-3 6-4 14-2 23-1 2-4 3-7 1z" fill="${h}"/>`,
  h => `<g fill="${h}"><circle cx="20" cy="18" r="8"/><circle cx="30" cy="12" r="9"/><circle cx="42" cy="16" r="8"/><circle cx="15" cy="28" r="6"/><circle cx="49" cy="28" r="6"/></g>`,
  h => `<path d="M17 27c0-13 7-17 15-17s16 4 15 17c-4-7-9-9-15-9s-11 2-15 9z" fill="${h}"/><circle cx="32" cy="8" r="6" fill="${h}"/>`,
  h => `<path d="M16 30c-2-15 6-21 16-21 12 0 18 8 16 21l-3-8c-9 1-16-1-20-5-2 5-5 8-9 13z" fill="${h}"/>`,
  h => `<path d="M12 40C9 20 17 8 32 8s23 12 20 32l-6-2c1-8-1-14-5-19-8 5-16 5-20 4-3 4-4 9-3 15z" fill="${h}"/><path d="M12 38q-2 10 3 15M52 38q2 10-3 15" stroke="${h}" stroke-width="6" stroke-linecap="round" fill="none"/>`,
  h => `<path d="M17 26q0-6 4-9M47 26q0-6-4-9" stroke="${h}" stroke-width="5" stroke-linecap="round" fill="none"/><path d="M23 42q9-5 18 0-3 3-9 2-6 1-9-2z" fill="${h}"/>`,
  h => `<path d="M16 28c-2-13 6-20 16-20s18 7 16 20c-2-4-4-7-7-8H23c-3 1-5 4-7 8z" fill="${h}"/><path d="M14 20h36" stroke="#d0607a" stroke-width="4"/>`,
];
export const COUNT = 8;
export function portrait(n) {
  n = ((n % COUNT) + COUNT) % COUNT; const s = SKIN[n], glasses = n === 0 || n === 6;
  return `<svg viewBox="0 0 64 64" aria-hidden="true"><rect width="64" height="64" fill="${BACK[n]}"/>${n === 1 || n === 5 ? `<path d="M14 30q-3 22 2 26h32q5-4 2-26z" fill="${HAIR[n]}"/>` : ''}
    <path d="M8 66c1-13 11-17 24-17s23 4 24 17z" fill="${SHIRT[n]}"/><path d="M26 44h12v7q-6 6-12 0z" fill="${s}"/><path d="M26 47q6 5 12 0v3q-6 5-12 0z" fill="#0002"/>
    <ellipse cx="17.5" cy="32" rx="3" ry="4" fill="${s}"/><ellipse cx="46.5" cy="32" rx="3" ry="4" fill="${s}"/><path d="M18 27c0-11 6-15 14-15s14 4 14 15c0 13-6 20-14 20s-14-7-14-20z" fill="${s}"/>
    ${TOP[n](HAIR[n])}<g fill="#1d1a1c"><circle cx="26" cy="31" r="2.1"/><circle cx="38" cy="31" r="2.1"/></g><path d="M23 26q3-2 6 0M35 26q3-2 6 0" stroke="${HAIR[n]}" stroke-width="1.6" fill="none" stroke-linecap="round"/>
    <path d="M27 38.500q5 5 10 0z" fill="#fff" stroke="#8b3a2e" stroke-width="1.3" stroke-linejoin="round"/><circle cx="22.5" cy="36" r="2.3" fill="#e8705a44"/><circle cx="41.5" cy="36" r="2.3" fill="#e8705a44"/>
    ${glasses ? '<g fill="none" stroke="#2b2b31" stroke-width="1.5"><circle cx="26" cy="31" r="4.8"/><circle cx="38" cy="31" r="4.8"/><path d="M30.800 31h2.4"/></g>' : ''}</svg>`;
}
export const robot = c => `<svg viewBox="0 0 64 64" aria-hidden="true"><rect width="64" height="64" fill="${c}"/><path d="M32 12v8" stroke="#fff" stroke-width="4"/><circle cx="32" cy="10" r="4" fill="#ffcb3d"/><rect x="13" y="20" width="38" height="28" rx="9" fill="#f4f7fa"/><rect x="18" y="26" width="28" height="14" rx="7" fill="#1c2a35"/><circle cx="26" cy="33" r="3" fill="#6ff0c8"/><circle cx="38" cy="33" r="3" fill="#6ff0c8"/><path d="M16 64q2-12 16-12t16 12z" fill="#dfe6ec"/></svg>`;
