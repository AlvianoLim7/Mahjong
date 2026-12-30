import test from 'node:test';
import assert from 'node:assert/strict';
import * as E from '../play/engine.js';
import { decide, distance, advise } from '../play/bot.js';
import { scoreHand } from '../js/scoring.js';
const T = s => s.split(' ').filter(Boolean);
const FILL = T('1m 4m 7m 2s 5s 8s 3p 6p 9p E S W N');
const deal = G => { E.startHand(G); for (let p = 0; p < 4; p++) E.act(G, p, { type: 'ready' }); };
// A game with chosen hands. Player 0 is East and holds 14 tiles.
function table(hands, wall = T('1p 1p 1p 1p 2p 2p 2p 2p'), rules = {}) {
  const G = E.newGame(['A', 'B', 'C', 'D'], { minFan: 0, flowers: false, ...rules });
  deal(G); hands.forEach((h, i) => { if (h) G.hands[i] = T(h); }); G.wall = [...wall]; G.drawn = G.hands[0].at(-1);
  return G;
}
const total = G => G.wall.length + G.discards.length + G.hands.flat().length + G.melds.flat().flatMap(m => m.tiles).length + G.flowers.flat().length;

test('distance to a ready hand', () => {
  assert.equal(distance(T('1m 2m 3m 4s 5s 6s 2p 3p 4p 6p 7p 8p 9s 9s'), 0), -1);
  assert.equal(distance(T('1m 2m 3m 4s 5s 6s 2p 3p 4p 6p 7p 9s 9s'), 0), 0);
  assert.equal(distance(T('9s 9s 6p 7p'), 3), 0);
});
test('table sets cannot be regrouped', () => {
  const chow = n => ({ type: 'chow', tiles: [`${n}m`, `${n + 1}m`, `${n + 2}m`] }), h = T('1m 2m 3m 1m 2m 3m 1m 2m 3m 5p 5p 5p 8s 8s');
  assert.ok(scoreHand(h, {}, { flowers: false }).items.some(i => i.id === 'allPungs'));
  assert.ok(!scoreHand(h, { melds: [chow(1), chow(1), chow(1)] }, { flowers: false }).items.some(i => i.id === 'allPungs'));
});
test('pung beats chow, and only the next player may chow', () => {
  const G = table(['5p ' + FILL.join(' '), '3p 4p 1m 1m 1s 1s 9s 9s E E S S W', '5p 5p 1m 9m 1s 9s 7s E S W N R G', '6p 7p 1m 9m 1s 9s 7s E S W N R G']);
  assert.ok(E.act(G, 0, { type: 'discard', tile: '5p' }));
  assert.deepEqual(E.options(G, 1).chow, [['3p', '4p']]); assert.equal(E.options(G, 3), null);
  E.act(G, 1, { type: 'chow', tiles: ['3p', '4p'] }); assert.equal(G.phase, 'claim');
  E.act(G, 2, { type: 'pung' }); assert.equal(G.turn, 2); assert.equal(G.melds[2][0].type, 'pung');
  assert.equal(E.options(G, 2).win, undefined); assert.equal(E.act(G, 1, { type: 'discard', tile: '3p' }), false);
});
test('closest winner takes a double win', () => {
  const w = '1m 2m 3m 4m 5m 6m 7m 8m 9m 3p 4p 9s 9s';
  const G = table(['5p ' + FILL.join(' '), null, w, w]); G.hands[1] = T('1s 1s 2s 2s 8s 8s E E S S W W N');
  E.act(G, 0, { type: 'discard', tile: '5p' }); E.act(G, 3, { type: 'win' }); assert.equal(G.phase, 'claim');
  E.act(G, 2, { type: 'win' }); assert.equal(G.result.winner, 2); assert.equal(G.result.from, 0);
});
test('robbing a kong', () => {
  const G = table(['5p ' + FILL.slice(0, 10).join(' '), '1m 2m 3m 4m 5m 6m 7m 8m 9m 3p 4p 9s 9s']);
  G.hands[2] = T('1s 1s 2s 2s 8s 8s E E S S W W N'); G.hands[3] = [...G.hands[2]];
  G.melds[0] = [{ type: 'pung', tiles: T('5p 5p 5p') }];
  assert.ok(E.act(G, 0, { type: 'kong', tile: '5p' })); assert.equal(G.phase, 'claim');
  E.act(G, 1, { type: 'win' });
  assert.ok(G.result.items.some(i => i.id === 'robbing')); assert.equal(G.result.from, 0); assert.equal(G.hands[0].length, 10);
});
test('kong draws from the back and scores a replacement win', () => {
  const G = table(['2m 2m 2m 2m 4s 5s 6s 7s 8s 9s 3p 4p 9p 9p'], T('1p 1p 5p'));
  E.act(G, 0, { type: 'kong', tile: '2m' });
  assert.equal(G.drawn, '5p'); assert.ok(E.act(G, 0, { type: 'win' }));
  const got = G.result.items.map(i => i.id); assert.ok(got.includes('replacement') && got.includes('self') && got.includes('concealed'));
});
test('last tile and nobody wins', () => {
  const junk = T('1s 1s 2s 2s 8s 8s E E S S W W N');
  const G = table(['5p ' + FILL.join(' '), junk.join(' '), junk.join(' '), junk.join(' ')], []);
  E.act(G, 0, { type: 'discard', tile: '5p' }); assert.equal(G.result.type, 'draw');
});
test('a win below the minimum is refused', () => {
  const G = table(['1m 2m 3m 4s 5s 6s 2p 3p 4p 6p 6p 6p 9s 9s'], undefined, { minFan: 5 }); G.discards.push({ t: 'E', p: 3 });
  const o = E.options(G, 0); assert.equal(o.win, undefined); assert.equal(o.short, 2); assert.equal(E.act(G, 0, { type: 'win' }), false);
});
test('nobody sees another hand', () => {
  const G = table(['2m 2m 2m 2m 4s 5s 6s 7s 8s 9s 3p 4p 9p 9p']); E.act(G, 0, { type: 'kong', tile: '2m' });
  const v = E.view(G, 1);
  assert.ok(v.players.every(p => p.hand === null)); assert.equal(v.drawn, null); assert.deepEqual(v.players[0].melds[0].tiles, []);
  assert.equal(JSON.stringify(v).includes('"wall":['), false);
});
for (const minFan of [1, 3]) test(`computers play 250 hands, ${minFan} fan minimum`, () => {
  const G = E.newGame(['A', 'B', 'C', 'D'], { minFan }); let wins = 0, fans = 0; const t0 = Date.now(); let moves = 0;
  for (let i = 0; i < 250; i++) {
    deal(G); assert.equal(total(G), 144);
    for (let n = 0; G.phase !== 'over'; n++) {
      assert.ok(n < 900, 'stuck'); const tick = G.tick, p = [0, 1, 2, 3].find(q => E.options(G, q));
      assert.notEqual(p, undefined); if (i < 40) { const tip = advise(G, p); assert.ok(tip.goal && tip.text && !/undefined|NaN/.test(tip.text + tip.goal)); } assert.ok(E.act(G, p, decide(G, p)));  assert.ok(G.tick >= tick); moves++;
      assert.equal(total(G), 144);
    }
    if (G.result.type === 'win') { wins++; fans += G.result.fan; assert.ok(G.result.fan >= minFan); }
    assert.equal(G.scores.reduce((a, b) => a + b), 0);
  }
  console.log(`min ${minFan}: ${wins}/250 won, average ${(fans / wins).toFixed(1)} fan, ${((Date.now() - t0) / moves).toFixed(2)} ms a move`);
  assert.ok(wins > 100);
});

test('nobody plays until everyone is ready, and rounds are remembered', () => {
  const G = E.newGame(['A', 'B', 'C', 'D'], { minFan: 1 }); G.length = 2; E.startHand(G);
  assert.equal(G.phase, 'arrange'); assert.equal(E.act(G, 0, { type: 'discard', tile: G.hands[0][0] }), false);
  for (const p of [2, 0, 3]) E.act(G, p, { type: 'ready' }); assert.equal(G.phase, 'arrange'); assert.equal(E.options(G, 0), null);
  E.act(G, 1, { type: 'ready' }); assert.equal(G.phase, 'discard');
  for (let k = 0; k < 2; k++) { if (k) deal(G); while (G.phase !== 'over') { const p = [0, 1, 2, 3].find(q => E.options(G, q)); E.act(G, p, decide(G, p)); } assert.equal(E.view(G, 0).final, k === 1); }
  assert.equal(G.history.length, 2); assert.deepEqual([0, 1, 2, 3].map(i => G.history.reduce((n, h) => n + h.deltas[i], 0)), G.scores);
});
