// Music and effects are made here with Web Audio. Voices are short recordings (see voice/README.md).
import { CLIPS } from './voice/clips.js?v=myamaxar';
const read = (k, d) => { try { const v = localStorage.getItem('mjo:vol-' + k); return v == null ? d : JSON.parse(v); } catch { return d; } };
const old = k => { try { return localStorage.getItem('mjo:off-' + k) === '1' ? 0 : null; } catch { return null; } };
export const level = { music: read('music', old('music') ?? 45), fx: read('fx', old('fx') ?? 80), voice: read('voice', old('fx') ?? 90) }; // 0 to 100
export let tongue = read('tongue', 'en');
const loud = k => (level[k] / 100) ** 1.6; // ears hear loudness in steps, not evenly
let wanted = false, ac, fx, music, vox, duck, room, timer, nextAt = 0, step = 0, tune = null, playing = false;
const NOTES = [0, 2, 4, 7, 9]; // pentatonic scale
const pitch = n => 146.83 * 2 ** ((NOTES[((n % 5) + 5) % 5] + 12 * Math.floor(n / 5)) / 12);
const strings = new Map();

export function unlock() {
  try {
    if (!ac) {
      try { if (navigator.audioSession) navigator.audioSession.type = 'playback'; } catch { /* older iPad: the silent switch also mutes the game */ }
      ac = new (window.AudioContext || window.webkitAudioContext)();
      const out = ac.createDynamicsCompressor(); out.connect(ac.destination);
      fx = ac.createGain(); fx.gain.value = loud('fx'); fx.connect(out); vox = ac.createGain(); vox.gain.value = loud('voice') * 1.25; vox.connect(out);
      duck = ac.createGain(); duck.connect(out); music = ac.createGain(); music.gain.value = 0; music.connect(duck);
      room = ac.createConvolver(); const n = ac.sampleRate * 1.8, b = ac.createBuffer(2, n, ac.sampleRate);
      for (let c = 0; c < 2; c++) { const d = b.getChannelData(c); for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / n) ** 3.2; }
      room.buffer = b; const wet = ac.createGain(); wet.gain.value = .22; room.connect(wet).connect(music);
      load('fun'); load(tongue);
    }
    if (ac.state !== 'running' && !document.hidden) ac.resume();
  } catch { /* no sound on this device */ }
}

// ---------- Voices ----------
const packs = {}; // each pack is one file with many clips in it
function load(name) {
  return packs[name] ||= fetch(new URL(`voice/${name}.mp3?${CLIPS.made}`, import.meta.url)).then(r => { if (!r.ok) throw r; return r.arrayBuffer(); })
    .then(b => new Promise((ok, no) => { ac.decodeAudioData(b, ok, no); })).then(b => (packs[name].audio = b)).catch(() => { delete packs[name]; });
}
let caller = null;
function clip(pack, key, tries = 0) {
  if (!live() || !level.voice || !CLIPS[pack][key]) return false;
  const audio = packs[pack]?.audio; if (!audio) { load(pack); if (tries < 6) setTimeout(clip, 250, pack, key, tries + 1); return false; }
  const [start, len] = CLIPS[pack][key], t = ac.currentTime + .01, s = ac.createBufferSource(), g = ac.createGain(); s.buffer = audio; s.connect(g).connect(vox); s.start(t, start, len);
  if (pack !== 'fun') { if (caller) { caller.g.gain.setTargetAtTime(0, t, .02); caller.s.stop(t + .12); } caller = { s, g }; s.onended = () => { if (caller?.s === s) caller = null; }; } // one tile name at a time: the newest wins
  duck.gain.cancelScheduledValues(t); duck.gain.setTargetAtTime(.4, t, .04); duck.gain.setTargetAtTime(1, t + len, .25); // the music steps back while someone talks
  heard.push(pack + ':' + key); if (heard.length > 40) heard.shift(); return true;
}
export const heard = [];
const live = () => ac && ac.state === 'running';

// A plucked string, like a guzheng (Karplus-Strong).
function pluck(n, at, vol, to = music, wet = true) {
  if (!strings.has(n)) {
    const f = pitch(n), len = Math.floor(ac.sampleRate * 2.4), b = ac.createBuffer(1, len, ac.sampleRate), d = b.getChannelData(0), N = Math.round(ac.sampleRate / f);
    for (let i = 0; i < N; i++) d[i] = Math.random() * 2 - 1;
    for (let k = 0; k < 2; k++) for (let i = 1; i < N; i++) d[i] = (d[i] + d[i - 1]) / 2;
    for (let i = N; i < len; i++) d[i] = (d[i - N] + (d[i - N - 1] || 0)) * .4985;
    strings.set(n, b);
  }
  const s = ac.createBufferSource(), g = ac.createGain(); s.buffer = strings.get(n); g.gain.value = vol; s.connect(g); g.connect(to); if (wet) g.connect(room); s.start(at);
}
function flute(n, at, len, vol) {
  const o = ac.createOscillator(), v = ac.createOscillator(), vg = ac.createGain(), g = ac.createGain(); o.type = 'sine'; o.frequency.value = pitch(n); v.frequency.value = 5; vg.gain.value = 3; v.connect(vg).connect(o.frequency);
  g.gain.setValueAtTime(0, at); g.gain.linearRampToValueAtTime(vol, at + .12); g.gain.setValueAtTime(vol, at + len * .7); g.gain.linearRampToValueAtTime(0, at + len);
  o.connect(g); g.connect(music); g.connect(room); o.start(at); v.start(at); o.stop(at + len); v.stop(at + len);
}
// Makes up a calm 4-line tune (A A B A), then a new one.
function compose() {
  const phrase = from => { let n = from; return Array.from({ length: 16 }, (_, i) => { if (i % 4 && Math.random() < .42) return null; n += [-2, -1, -1, 1, 1, 2][Math.floor(Math.random() * 6)]; n = Math.max(4, Math.min(13, n)); return i === 14 || i === 15 ? null : n; }); };
  const a = phrase(8), b = phrase(10); a[12] = 5; b[12] = 7; return [a, a, b, a];
}
function schedule() {
  if (!live() || !playing) return;
  if (nextAt < ac.currentTime) nextAt = ac.currentTime + .1;
  const beat = .36;
  while (nextAt < ac.currentTime + .8) {
    if (step % 64 === 0) tune = compose();
    const bar = Math.floor(step / 16) % 4, i = step % 16, n = tune[bar][i], t = nextAt + Math.random() * .012;
    if (n != null) { pluck(n, t, .3 + Math.random() * .1); if (Math.random() < .12) pluck(n + 1, t + beat / 2, .18); }
    if (i % 8 === 0) { const low = [0, 3, 2, 0][bar] - (i ? 2 : 0); pluck(low, t, .34); pluck(low + 5, t + beat, .15); }
    if (bar === 2 && i % 8 === 0) flute([10, 8][i / 8], t, beat * 7, .035);
    step++; nextAt += beat;
  }
}
export function musicOn(want) {
  wanted = want; playing = want && level.music > 0; clearInterval(timer);
  if (!ac) return;
  music.gain.cancelScheduledValues(ac.currentTime); music.gain.setTargetAtTime(playing ? loud('music') * 1.15 : 0, ac.currentTime, .15);
  if (playing) timer = setInterval(schedule, 250);
}
document.addEventListener('visibilitychange', () => { if (ac) document.hidden ? ac.suspend() : ac.resume(); });

let hiss; // one shared second of noise. Making new noise for every knock made slower tablets stutter.
function noise(at, len, freq, q, vol, decay = 14) {
  if (!hiss) { hiss = ac.createBuffer(1, ac.sampleRate, ac.sampleRate); const d = hiss.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; }
  const s = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain(); s.buffer = hiss; f.type = 'bandpass'; f.frequency.value = freq; f.Q.value = q;
  g.gain.setValueAtTime(vol, at); g.gain.setTargetAtTime(0, at, len / decay); s.connect(f).connect(g).connect(fx); s.start(at, Math.random() * (1 - len), len);
}
function tone(at, from, to, len, vol, type = 'sine') {
  const o = ac.createOscillator(), g = ac.createGain(); o.type = type; o.frequency.setValueAtTime(from, at); o.frequency.exponentialRampToValueAtTime(to, at + len * .6);
  g.gain.setValueAtTime(.0001, at); g.gain.exponentialRampToValueAtTime(vol, at + .008); g.gain.exponentialRampToValueAtTime(.0001, at + len); o.connect(g).connect(fx); o.start(at); o.stop(at + len);
}
const knock = (at, vol = 1) => { noise(at, .06, 2300 + Math.random() * 500, 3, .9 * vol); noise(at, .05, 5200, 2, .35 * vol); noise(at, .07, 700, 1.5, .5 * vol); };
const drum = (at, vol = .9) => { tone(at, 170, 62, .34, vol); noise(at, .05, 900, 1, .4 * vol); };
const gong = (at, vol = .3) => [1, 1.48, 2.05, 2.67, 3.4, 4.3].forEach((k, i) => tone(at, 118 * k * 1.01, 118 * k, 2.6 - i * .3, vol / (i + 1)));
export const TONGUES = { id: 'Indonesia', en: 'English', zh: 'Mandarin' };
export const sayTile = t => clip(tongue, t);
export const sayClip = key => clip('fun', key);
const FX = {
  tile: t => knock(t, .9), pick: t => noise(t, .03, 3800, 3, .25), draw: t => knock(t, .35),
  deal: t => { for (let i = 0; i < 26; i++) knock(t + i * .045 + Math.random() * .03, .22 + Math.random() * .22); },
  turn: t => { tone(t, 880, 880, .25, .12, 'triangle'); tone(t + .1, 1318, 1318, .4, .12, 'triangle'); },
  go: t => { drum(t); drum(t + .18, .6); drum(t + .32); gong(t + .32, .16); },
  pung: t => { drum(t); [0, .07, .14].forEach(d => knock(t + d, 1)); pluck(10, t + .05, .5, fx, false); pluck(12, t + .1, .5, fx, false); clip(tongue, 'pung'); },
  chow: t => { [0, .08, .16].forEach((d, i) => { knock(t + d, .8); pluck(8 + i * 2, t + d, .55, fx, false); }); clip(tongue, 'chow'); },
  kong: t => { drum(t); drum(t + .12); [0, .06, .12, .18].forEach(d => knock(t + d, 1)); gong(t + .1, .3); clip(tongue, 'kong'); },
  win: t => { gong(t, .3); drum(t); [5, 7, 9, 10, 12, 14, 15, 17, 20].forEach((n, i) => pluck(n, t + .1 + i * .085, .6, fx, false)); [0, .25, .5, .62, .75].forEach(d => drum(t + .9 + d, .7)); clip(tongue, 'win'); },
  lose: t => [10, 9, 7, 5].forEach((n, i) => pluck(n, t + i * .22, .45, fx, false)),
  tick: t => noise(t, .03, 1500, 6, .5),
  dice: t => { [0, .06, .13, .17, .26, .31, .42, .5, .63, .8, .98, 1.12].forEach((d, i) => { noise(t + d, .035, 3300 + Math.random() * 1500, 5, .8 - i * .045); tone(t + d, 420, 190, .05, .16); }); },
  hand4: t => { for (let i = 0; i < 4; i++) knock(t + i * .022, .3); },
  // Reactions
  lama: t => { for (let i = 0; i < 4; i++) { tone(t + i * .22, i % 2 ? 900 : 1250, i % 2 ? 850 : 1200, .07, .4, 'square'); } },
  laugh: t => [0, .14, .28, .42, .58].forEach((d, i) => { tone(t + d, 520 - i * 45, 330 - i * 30, .12, .32, 'sawtooth'); noise(t + d, .06, 1700, 2, .3); }),
  mad: t => { tone(t, 95, 60, .6, .55, 'sawtooth'); tone(t + .03, 142, 88, .5, .3, 'square'); noise(t + .15, .55, 5200, 1, .5, 5); },
  cry: t => [0, .32, .64].forEach(d => tone(t + d, 760, 420, .3, .28, 'triangle')), cool: t => [0, .1, .2].forEach((d, i) => pluck(5 + i * 5, t + d, .5, fx, false)),
  yawn: t => { tone(t, 260, 430, .5, .25, 'triangle'); tone(t + .4, 430, 150, .7, .25, 'triangle'); }, shock: t => { tone(t, 300, 1400, .28, .3, 'sawtooth'); drum(t + .3, .8); },
  think: t => [0, .25].forEach((d, i) => tone(t + d, 620 + i * 210, 640 + i * 210, .16, .22, 'triangle')), love: t => [0, .1, .2, .3].forEach((d, i) => tone(t + d, 700 + i * 180, 720 + i * 180, .3, .16)),
  pop: t => { tone(t, 380, 880, .1, .3); }, whoosh: t => noise(t, .35, 1100, .7, .5, 4),
  hitPoke: t => { [0, .13].forEach(d => tone(t + d, 240, 620, .13, .5, 'triangle')); }, hitPoop: t => { tone(t, 150, 60, .35, .55, 'sawtooth'); noise(t + .05, .3, 380, .9, 1, 6); },
  fall: t => tone(t, 1500, 260, .5, .22), peck: t => { noise(t, .03, 2600, 4, .9); tone(t, 900, 500, .05, .2); },
  bonk: t => { tone(t, 330, 70, .4, .9); knock(t, 1.4); tone(t + .02, 1180, 1120, .5, .16, 'triangle'); drum(t, .9); },
  hitTile: t => { knock(t, 1.2); knock(t + .05, 1); tone(t, 1500, 700, .12, .25); }, hitTomato: t => { noise(t, .22, 520, .8, 1.3, 9); tone(t, 190, 70, .18, .5); },
  hitSandal: t => { noise(t, .09, 1500, .9, 1.6, 10); drum(t, .6); tone(t + .1, 900, 300, .25, .18, 'square'); }, hitWater: t => { noise(t, .5, 1900, .6, .8, 5); [0, .1, .2].forEach(d => tone(t + .12 + d, 500 + d * 900, 1100 + d * 900, .08, .2)); },
  hitRose: t => [0, .09, .18, .27].forEach((d, i) => pluck(10 + i * 2, t + d, .5, fx, false)), hitChicken: t => [0, .13, .26, .36].forEach((d, i) => tone(t + d, i === 3 ? 700 : 520, i === 3 ? 1150 : 640, i === 3 ? .34 : .09, .3, 'sawtooth')),
};
export const play = name => { if (live() && level.fx) FX[name]?.(ac.currentTime + .01); };
export function setLevel(k, v) {
  level[k] = v; try { localStorage.setItem('mjo:vol-' + k, v); } catch { /* not saved */ }
  if (ac && k === 'fx') fx.gain.setTargetAtTime(loud('fx'), ac.currentTime, .03); if (ac && k === 'voice') vox.gain.setTargetAtTime(loud('voice') * 1.25, ac.currentTime, .03); if (k === 'music') { unlock(); musicOn(wanted); }
}
export function setTongue(v) { tongue = v; if (ac) load(v); try { localStorage.setItem('mjo:vol-tongue', JSON.stringify(v)); } catch { /* not saved */ } }
