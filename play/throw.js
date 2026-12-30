// Throwing things. Everything moves with transforms only, so it stays smooth on tablets.
import { face } from '../js/tiles.js?v=myamaxar';
import * as sound from './sound.js?v=myamaxar';

const fx = document.getElementById('fx');
const pick = a => a[Math.floor(Math.random() * a.length)], rnd = (a, b) => a + Math.random() * (b - a), wait = ms => new Promise(r => setTimeout(r, ms));
const put = (html, cls, size) => { const s = document.createElement('span'); s.className = 'prop ' + cls; if (size) s.style.fontSize = size + 'px'; s.innerHTML = html; fx.append(s); return s; };
const at = (x, y, rot = 0, sx = 1, sy = sx) => `translate3d(${x}px,${y}px,0) translate(-50%,-50%) rotate(${rot}deg) scale(${sx},${sy})`;
const run = (el, frames, ms, more = {}) => new Promise(r => { const a = el.animate(frames, { duration: ms, fill: 'forwards', ...more }); a.onfinish = a.oncancel = r; });
const tileArt = w => `<span class="tile" style="--tw:${w}px">${face(pick(['1s', 'R', '5p', 'E', '8s', 'G', '3m', '7p']))}</span>`;
const blob = (c, light) => `<svg viewBox="0 0 100 110"><path fill="${c}" d="M50 8c9 0 10 9 18 10s15-6 20 2-5 13-4 21 13 9 11 18-13 6-17 13 1 14-5 17-9-3-12 1 2 17-4 17-4-13-9-15-10 6-17 2-3-13-9-17-15-1-16-10 9-9 9-17-9-14-3-21 13 0 20-3S41 8 50 8z"/><path fill="${light}" d="M34 28c6-6 14-7 20-5-7 1-13 4-17 10-2 4-7 0-3-5z" opacity=".8"/></svg>`;

// A curved flight that squashes a little with speed and spins naturally.
function fly(el, a, b, { ms = 520, up = 120, spin = 540, from = .7, to = 1, delay = 0 } = {}) {
  const peak = Math.max(40, Math.min(a.y, b.y) - up), cy = 2 * peak - (a.y + b.y) / 2;
  const f = Array.from({ length: 17 }, (_, i) => { const t = i / 16, big = 1 + Math.sin(t * Math.PI) * .55; return { transform: at(a.x + (b.x - a.x) * t, (1 - t) ** 2 * a.y + 2 * t * (1 - t) * cy + t * t * b.y, spin * t, (from + (to - from) * t) * big) }; });
  return run(el, f, ms, { delay, fill: 'both' });
}
function burst(b, icons, n = 9, far = 80) {
  for (let i = 0; i < n; i++) {
    const p = put(icons[i % icons.length], '', rnd(17, 28)), an = -Math.PI * rnd(.02, .98), d = rnd(far * .5, far), x = b.x + Math.cos(an) * d, y = b.y + Math.sin(an) * d;
    run(p, [{ transform: at(b.x, b.y, 0, .4), easing: 'cubic-bezier(.1,.7,.4,1)' }, { transform: at(x, y, rnd(-200, 200), 1), offset: .45, easing: 'cubic-bezier(.5,0,.9,.6)' }, { transform: at(x + Math.cos(an) * 25, y + 130, rnd(-500, 500), .8), opacity: 0 }], rnd(700, 1000)).then(() => p.remove());
  }
}
function ring(b, word) { // the comic "BONK!" and a shock wave
  const r = put('', 'wave'); run(r, [{ transform: at(b.x, b.y, 0, .2), opacity: 1 }, { transform: at(b.x, b.y, 0, 1.5), opacity: 0 }], 380, { easing: 'ease-out' }).then(() => r.remove());
  if (!word) return; const w = put(word, 'bonk'), y = b.y + (b.y > innerHeight * .5 ? -76 : 74), x = Math.max(80, Math.min(innerWidth - 80, b.x)), tilt = rnd(-12, 12);
  run(w, [{ transform: at(x, y, tilt * 2, .2) }, { transform: at(x, y, tilt, 1.25), offset: .14 }, { transform: at(x, y, tilt, 1), offset: .24 }, { transform: at(x, y, tilt, 1), offset: .8 }, { transform: at(x, y - 14, tilt, .8), opacity: 0 }], 1100).then(() => w.remove());
}
const jolt = (f, x = 10) => f?.animate([{ translate: '0' }, { translate: `${x}px -3px` }, { translate: `${-x * .7}px 2px` }, { translate: `${x * .4}px 0` }, { translate: '0' }], { duration: 260, easing: 'ease-out' });
const squash = f => f?.animate([{ transform: 'scale(1)' }, { transform: 'scale(1.35,.42) translateY(30%)', offset: .12 }, { transform: 'scale(1.3,.5) translateY(26%)', offset: .4 }, { transform: 'scale(.86,1.18)', offset: .6 }, { transform: 'scale(1.06,.95)', offset: .8 }, { transform: 'scale(1)' }], { duration: 720 });
async function stick(el, x, y, { rot = 0, k = 1, hold = 1900, slide = 0 } = {}) { // stays on the face for a while, then goes
  await run(el, [{ transform: at(x, y, rot, k * 1.5, k * .6) }, { transform: at(x, y, rot, k) }], 150, { easing: 'cubic-bezier(.2,1.8,.5,1)' });
  await run(el, [{ transform: at(x, y, rot, k) }, { transform: at(x, y + slide, rot, k, k * (slide ? 1.25 : 1)) }], hold, { easing: 'ease-in' });
  await run(el, [{ transform: at(x, y + slide, rot, k), opacity: 1 }, { transform: at(x + 30, y + slide + 90, rot + 70, k * .8), opacity: 0 }], 330, { easing: 'ease-in' }); el.remove();
}
function dizzy(b, ms = 1900) { // stars going round the head
  for (let i = 0; i < 3; i++) {
    const s = put('⭐', '', 19), f = Array.from({ length: 25 }, (_, j) => { const a = i * 2.09 + j / 24 * Math.PI * 5; return { transform: at(b.x + Math.cos(a) * b.r * 1.15, b.y - b.r * .95 + Math.sin(a) * 8, 0, 1 + Math.sin(a) * .28) }; });
    run(s, f, ms).then(() => s.remove());
  }
}
const cry = k => sound.sayClip(k);

const ACTS = {
  async tile(a, b, f) { // a whole volley, then one giant tile from the sky
    sound.play('whoosh');
    await Promise.all(Array.from({ length: 7 }, async (_, i) => {
      const p = put(tileArt(30), ''), end = { x: b.x + rnd(-13, 13), y: b.y + rnd(-13, 13) }; await fly(p, a, end, { ms: 400, up: rnd(50, 170), spin: rnd(360, 900) * pick([-1, 1]), delay: i * 85 });
      sound.play('hitTile'); jolt(f, i % 2 ? 8 : -8); const an = -Math.PI * rnd(.1, .9);
      run(p, [{ transform: at(end.x, end.y, 0, 1) }, { transform: at(end.x + Math.cos(an) * 95, end.y + Math.sin(an) * 65, rnd(-400, 400), .9), offset: .45 }, { transform: at(end.x + Math.cos(an) * 130, end.y + 150, rnd(-900, 900), .7), opacity: 0 }], 620).then(() => p.remove());
    }));
    const giant = put(tileArt(Math.max(62, b.r * 2.1)), ''), top = b.y - b.r * .75, shade = put('', 'shade'); shade.style.width = shade.style.height = b.r * 3 + 'px';
    run(shade, [{ transform: at(b.x, b.y, 0, .2), opacity: 0 }, { transform: at(b.x, b.y, 0, 1), opacity: .75 }], 430).then(() => shade.remove()); sound.play('fall');
    await run(giant, [{ transform: at(b.x, -90, -14, 1.5) }, { transform: at(b.x, top, 0, 1.05) }], 430, { easing: 'cubic-bezier(.6,0,1,.7)' });
    sound.play('bonk'); squash(f); ring(b, 'BONK!'); burst(b, ['💥', '✨', '💫'], 8, 95); setTimeout(cry, 170, 'benjol'); dizzy(b, 2300); await stick(giant, b.x, top, { rot: 5, hold: 1500 });
  },
  async tomato(a, b, f) {
    const p = put('🍅', '', 54); sound.play('whoosh'); await fly(p, a, b, { spin: 620, to: 1.25 }); p.remove(); sound.play('hitTomato'); jolt(f, 13); ring(b, 'SPLAT!'); burst(b, ['🔴', '🍅', '🔴'], 9);
    setTimeout(cry, 200, 'jijik'); const s = put(blob('#d6281f', '#ff9a86'), 'splat'); s.style.width = b.r * 2.5 + 'px'; await stick(s, b.x, b.y, { rot: rnd(-20, 20), slide: 16 });
  },
  async sandal(a, b, f) { // hits, then flies back like a boomerang
    const p = put('🩴', '', 58); sound.play('whoosh'); await fly(p, a, b, { ms: 470, spin: 1260, up: 70 }); sound.play('hitSandal'); jolt(f, 20); ring(b, 'PLAK!'); burst(b, ['💫', '✨'], 6); setTimeout(cry, 140, 'aduh');
    const m = put('🩴', 'print', b.r * 1.35); stick(m, b.x, b.y, { rot: 24 }); await wait(60); sound.play('whoosh'); await fly(p, b, a, { ms: 560, spin: -1440, up: 170, from: 1, to: .7 }); p.remove(); sound.play('pick');
  },
  async water(a, b, f) {
    const p = put('🪣', '', 60), up = { x: b.x + b.r * .5, y: Math.max(46, b.y - b.r * 2.1) }; sound.play('whoosh'); await fly(p, a, up, { spin: 360, up: 60, ms: 520 });
    await run(p, [{ transform: at(up.x, up.y, 0) }, { transform: at(up.x, up.y, -125) }], 230, { easing: 'ease-in' }); sound.play('hitWater');
    for (let i = 0; i < 16; i++) { const d = put('💧', '', rnd(20, 34)), x = b.x + rnd(-b.r, b.r); run(d, [{ transform: at(up.x - 16, up.y + 8, 0, .5) }, { transform: at(x, b.y, 0, 1.1), offset: .5 }, { transform: at(x + rnd(-45, 45), b.y + 90, 0, .5), opacity: 0 }], 620, { delay: i * 26, fill: 'both', easing: 'ease-in' }).then(() => d.remove()); }
    await wait(330); jolt(f, 12); ring(b, 'BYUR!'); setTimeout(cry, 160, 'basah'); await wait(500); await run(p, [{ transform: at(up.x, up.y, -125), opacity: 1 }, { transform: at(up.x + 60, up.y - 40, -200, .7), opacity: 0 }], 260); p.remove();
  },
  async rose(a, b, f) {
    const p = put('🌹', '', 54); sound.play('whoosh'); await fly(p, a, b, { ms: 640, spin: 360, up: 150 }); sound.play('hitRose'); f?.animate([{ transform: 'scale(1)' }, { transform: 'scale(1.3)' }, { transform: 'scale(1)' }], { duration: 500 }); setTimeout(cry, 180, 'cie');
    for (let i = 0; i < 10; i++) { const h = put(pick(['❤️', '🌹', '💕', '🌸']), '', rnd(20, 34)), x = b.x + rnd(-60, 60); run(h, [{ transform: at(b.x, b.y, 0, .2), opacity: 1 }, { transform: at(x, b.y - 60, rnd(-20, 20), 1.1), opacity: 1, offset: .5 }, { transform: at(x + rnd(-20, 20), b.y - 130, 0, .8), opacity: 0 }], 1300, { delay: i * 70, fill: 'both', easing: 'ease-out' }).then(() => h.remove()); }
    await stick(p, b.x + b.r * .7, b.y + b.r * .45, { rot: -20, k: .8, hold: 1500 });
  },
  async chicken(a, b, f) { // lands on the head and pecks
    const p = put('🐔', '', 56), y = b.y - b.r * 1.05; sound.play('hitChicken'); await fly(p, a, { x: b.x, y }, { ms: 760, spin: 0, up: 130 });
    for (let i = 0; i < 4; i++) { await run(p, [{ transform: at(b.x, y) }, { transform: at(b.x + 4, y + b.r * .45, 38) }, { transform: at(b.x, y) }], 190); sound.play('peck'); jolt(f, 5); if (!i) setTimeout(cry, 80, 'ampun'); burst(b, ['🪶'], 2, 60); }
    const egg = put('🥚', '', 28); sound.play('pop'); run(egg, [{ transform: at(b.x, y + 14, 0, .2) }, { transform: at(b.x, b.y, 0, 1), offset: .3 }, { transform: at(b.x + 34, b.y + 90, 300, 1), opacity: 0 }], 1100).then(() => egg.remove());
    sound.play('hitChicken'); await run(p, [{ transform: at(b.x, y), opacity: 1 }, { transform: at(b.x + 130, y - 150, 12, .8), opacity: 0 }], 520, { easing: 'ease-in' }); p.remove();
  },
  async poop(a, b, f) {
    const p = put('💩', '', 58), y = b.y - b.r * .85; sound.play('whoosh'); await fly(p, a, { x: b.x, y }, { spin: 720 }); sound.play('hitPoop'); squash(f); ring(b, 'PLOK!'); burst(b, ['🟤', '💨'], 7, 65); setTimeout(cry, 220, 'bau');
    for (let i = 0; i < 2; i++) { const z = put('🪰', '', 20), s = i * 3; run(z, Array.from({ length: 25 }, (_, j) => ({ transform: at(b.x + Math.cos(s + j * .8) * b.r * 1.2, y - 6 + Math.sin(s + j * 1.3) * b.r * .6, j * 20) })), 2200).then(() => z.remove()); }
    await stick(p, b.x, y, { hold: 1900 });
  },
  async poke(a, b, f) {
    const right = a.x > b.x, p = put(right ? '👈' : '👉', '', 50), away = b.x + (right ? 1 : -1) * b.r * 1.9, near = b.x + (right ? 1 : -1) * b.r * .95; await fly(p, a, { x: away, y: b.y }, { ms: 380, spin: 0, up: 30 });
    for (let i = 0; i < 3; i++) { await run(p, [{ transform: at(away, b.y) }, { transform: at(near, b.y, 0, 1.15) }], 90, { easing: 'ease-in' }); sound.play('hitPoke'); jolt(f, right ? -12 : 12); if (i === 1) cry('apasih'); await run(p, [{ transform: at(near, b.y, 0, 1.15) }, { transform: at(away, b.y) }], 130); }
    await run(p, [{ opacity: 1, transform: at(away, b.y) }, { opacity: 0, transform: at(away, b.y, 0, .6) }], 200); p.remove();
  },
};
const LAND = { tile: 'bonk', chicken: 'hitChicken', poke: 'hitPoke' }, SAID = { tile: 'benjol', tomato: 'jijik', sandal: 'aduh', water: 'basah', rose: 'cie', chicken: 'ampun', poop: 'bau', poke: 'apasih' };
const spot = r => ({ x: r.left + r.width / 2, y: r.top + r.height / 2, r: r.width / 2 });
/** Throws e from one face to another. With calm set, it only shows the result. */
export function hurl(e, from, to, icon, calm) {
  const a = spot(from.getBoundingClientRect()), b = spot(to.getBoundingClientRect()); if (!a.r || !b.r) return;
  if (calm) { const p = put(e === 'tile' ? tileArt(40) : icon, '', 48); p.style.transform = at(b.x, b.y); sound.play(LAND[e] || 'hit' + e[0].toUpperCase() + e.slice(1)); cry(SAID[e]); setTimeout(() => p.remove(), 1600); return; }
  ACTS[e](a, b, to).catch(() => {});
}
