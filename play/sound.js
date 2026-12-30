// All music and sounds are made here with Web Audio. No recordings are used.
const pref = { get: k => { try { return localStorage.getItem('mjo:off-' + k) !== '1'; } catch { return true; } }, set: (k, on) => { try { localStorage.setItem('mjo:off-' + k, on ? '' : '1'); } catch { /* not saved */ } } };
export const on = { music: pref.get('music'), fx: pref.get('fx') };
let ac, fx, music, room, timer, nextAt = 0, step = 0, tune = null, playing = false;
const NOTES = [0, 2, 4, 7, 9]; // pentatonic scale
const pitch = n => 146.83 * 2 ** ((NOTES[((n % 5) + 5) % 5] + 12 * Math.floor(n / 5)) / 12);
const strings = new Map();

export function unlock() {
  try {
    if (!ac) {
      ac = new (window.AudioContext || window.webkitAudioContext)();
      const out = ac.createDynamicsCompressor(); out.connect(ac.destination);
      fx = ac.createGain(); fx.gain.value = .9; fx.connect(out); music = ac.createGain(); music.gain.value = 0; music.connect(out);
      room = ac.createConvolver(); const n = ac.sampleRate * 1.8, b = ac.createBuffer(2, n, ac.sampleRate);
      for (let c = 0; c < 2; c++) { const d = b.getChannelData(c); for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / n) ** 3.2; }
      room.buffer = b; const wet = ac.createGain(); wet.gain.value = .22; room.connect(wet).connect(music);
    }
    if (ac.state === 'suspended' && !document.hidden) ac.resume();
  } catch { /* no sound on this device */ }
}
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
  playing = want && on.music; clearInterval(timer);
  if (!ac) return;
  music.gain.cancelScheduledValues(ac.currentTime); music.gain.setTargetAtTime(playing ? .5 : 0, ac.currentTime, .4);
  if (playing) timer = setInterval(schedule, 250);
}
document.addEventListener('visibilitychange', () => { if (ac) document.hidden ? ac.suspend() : ac.resume(); });

function noise(at, len, freq, q, vol, decay = 14) {
  const n = Math.floor(ac.sampleRate * len), b = ac.createBuffer(1, n, ac.sampleRate), d = b.getChannelData(0); for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * Math.exp(-i / n * decay);
  const s = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain(); s.buffer = b; f.type = 'bandpass'; f.frequency.value = freq; f.Q.value = q; g.gain.value = vol; s.connect(f).connect(g).connect(fx); s.start(at);
}
function tone(at, from, to, len, vol, type = 'sine') {
  const o = ac.createOscillator(), g = ac.createGain(); o.type = type; o.frequency.setValueAtTime(from, at); o.frequency.exponentialRampToValueAtTime(to, at + len * .6);
  g.gain.setValueAtTime(.0001, at); g.gain.exponentialRampToValueAtTime(vol, at + .008); g.gain.exponentialRampToValueAtTime(.0001, at + len); o.connect(g).connect(fx); o.start(at); o.stop(at + len);
}
const knock = (at, vol = 1) => { noise(at, .06, 2300 + Math.random() * 500, 3, .9 * vol); noise(at, .05, 5200, 2, .35 * vol); noise(at, .07, 700, 1.5, .5 * vol); };
const drum = (at, vol = .9) => { tone(at, 170, 62, .34, vol); noise(at, .05, 900, 1, .4 * vol); };
const gong = (at, vol = .3) => [1, 1.48, 2.05, 2.67, 3.4, 4.3].forEach((k, i) => tone(at, 118 * k * 1.01, 118 * k, 2.6 - i * .3, vol / (i + 1)));
function say(text, plain) {
  try {
    const all = speechSynthesis.getVoices(), v = all.find(x => /^(zh[-_]HK|yue)/i.test(x.lang)) || all.find(x => /^zh/i.test(x.lang)), u = new SpeechSynthesisUtterance(v ? text : plain);
    if (v) { u.voice = v; u.lang = v.lang; } else u.lang = 'en-US'; u.rate = 1.15; u.pitch = 1.1; u.volume = 1; speechSynthesis.cancel(); speechSynthesis.speak(u);
  } catch { /* no voice on this device */ }
}
const FX = {
  tile: t => knock(t, .9), pick: t => noise(t, .03, 3800, 3, .25), draw: t => knock(t, .35),
  deal: t => { for (let i = 0; i < 26; i++) knock(t + i * .045 + Math.random() * .03, .22 + Math.random() * .22); },
  turn: t => { tone(t, 880, 880, .25, .12, 'triangle'); tone(t + .1, 1318, 1318, .4, .12, 'triangle'); },
  go: t => { drum(t); drum(t + .18, .6); drum(t + .32); gong(t + .32, .16); },
  pung: t => { drum(t); [0, .07, .14].forEach(d => knock(t + d, 1)); pluck(10, t + .05, .5, fx, false); pluck(12, t + .1, .5, fx, false); say('碰', 'Pong!'); },
  chow: t => { [0, .08, .16].forEach((d, i) => { knock(t + d, .8); pluck(8 + i * 2, t + d, .55, fx, false); }); say('上', 'Chow!'); },
  kong: t => { drum(t); drum(t + .12); [0, .06, .12, .18].forEach(d => knock(t + d, 1)); gong(t + .1, .3); say('槓', 'Kong!'); },
  win: t => { gong(t, .3); drum(t); [5, 7, 9, 10, 12, 14, 15, 17, 20].forEach((n, i) => pluck(n, t + .1 + i * .085, .6, fx, false)); [0, .25, .5, .62, .75].forEach(d => drum(t + .9 + d, .7)); say('食糊', 'Mahjong!'); },
  lose: t => [10, 9, 7, 5].forEach((n, i) => pluck(n, t + i * .22, .45, fx, false)),
  tick: t => noise(t, .03, 1500, 6, .5),
};
export const play = name => { if (live() && on.fx) FX[name]?.(ac.currentTime + .01); };
export function toggle(which) { on[which] = !on[which]; pref.set(which, on[which]); if (which === 'music') { unlock(); musicOn(on.music); } return on[which]; }
try { speechSynthesis.getVoices(); } catch { /* fine */ }
