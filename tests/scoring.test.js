import test from 'node:test';
import assert from 'node:assert/strict';
import { scoreHand, payments, nextDeal, settle, FAN, ALL_TILES } from '../js/scoring.js';
const T = s => s.split(' ');
const ids = r => r.items.map(i => i.id).sort();
const R13 = { maxFan: 13 };
// Flower F2 with seat East: no "no flowers" and no "own flower", so only the hand counts.
const fan = (s, ctx = {}, rules = {}) => scoreHand([...T(s), 'F2'], { seat: 0, round: 0, ...ctx }, { ...R13, ...rules });

test('basic hands', () => {
  assert.equal(fan('1m 2m 3m 4s 5s 6s 2p 3p 4p 6p 7p 8p 9s 9s').fan, 1);
  assert.equal(fan('2m 2m 2m 5s 5s 5s 7p 7p 7p N N N 8s 8s').fan, 3);
  assert.equal(fan('1m 2m 3m 5s 5s 5s 2p 3p 4p 6p 7p 8p 9s 9s').fan, 0);
  assert.equal(fan('1p 2p 3p 3p 4p 5p 6p 6p 6p 7p 8p 9p 9p 9p').fan, 7);
});
test('one suit with honors and double east', () => {
  const r = fan('1s 2s 3s 4s 5s 6s 7s 7s 7s E E E G G');
  assert.deepEqual(ids(r), ['mixedSuit', 'roundWind', 'seatWind']); assert.equal(r.fan, 5);
  assert.equal(fan('1s 2s 3s 4s 5s 6s 7s 7s 7s E E E G G', { seat: 2 }).fan, 4);
});
test('dragons', () => {
  assert.equal(fan('R R R G G G B B 2m 3m 4m 7p 7p 7p').fan, 5);
  assert.equal(fan('R R R G G G B B B 2m 3m 4m 7p 7p').fan, 8);
});
test('small winds with a suit is at least 9', () => {
  const r = fan('E E E S S S W W W N N 2m 3m 4m', { seat: 3, round: 3 });
  assert.equal(r.fan, 9);
});
test('mixed ones and nines is 4 with triplets', () =>
  assert.equal(fan('1m 1m 1m 9s 9s 9s 9p 9p 9p N N N R R').fan, 4));
test('seven pairs', () => {
  const h = '1m 1m 4m 4m 2s 2s 8s 8s 3p 3p E E R R';
  assert.equal(fan(h, { concealed: true }).fan, 4);
  assert.equal(fan('1m 1m 2m 2m 4m 4m 5m 5m 7m 7m 8m 8m 9m 9m').fan, 11);
  assert.equal(fan(h, {}, { sevenPairs: false }).ok, false);
});
test('best reading is chosen', () => { // 111222333 as triplets beats runs
  const h = '1m 1m 1m 2m 2m 2m 3m 3m 3m 5p 5p 5p 8s 8s';
  assert.equal(fan(h).fan, 3);
  assert.equal(fan(h, { self: true, concealed: true }).fan, 10);
});
test('limit hands', () => {
  for (const [id, n, ctx] of [['allHonors', 10], ['allEnds', 10], ['nineGates', 10, { concealed: true }], ['bigWinds', 13],
    ['allKongs', 13], ['thirteenOrphans', 13], ['hiddenPungs', 10, { concealed: true, self: true }]]) {
    const r = fan(FAN[id].ex.join(' '), ctx); assert.equal(r.fan, n, id); assert.deepEqual(ids(r), [id]);
  }
  const g = '1s 1s 1s 2s 3s 4s 5s 5s 6s 7s 8s 9s 9s 9s';
  assert.equal(fan(g).fan, 7);
});
test('hidden triplets on a discard asks which tile won', () => {
  const h = FAN.hiddenPungs.ex.join(' ');
  assert.equal(fan(h, { concealed: true }).asksPairWait, true);
  assert.equal(fan(h, { concealed: true }).fan, 4);
  assert.equal(fan(h, { concealed: true, pairWait: true }).fan, 10);
});
test('kongs', () => {
  assert.equal(fan('2m 2m 2m 2m 5s 5s 5s 7p 7p 7p N N N 8s 8s').fan, 3);
  assert.equal(fan('R R R R 1m 2m 3m 4s 5s 6s 7p 8p 9p 2p 2p').fan, 1);
  assert.equal(fan('1m 1m 1m 1m 2m 3m 4s 5s 6s 7p 8p 9p 2p 2p').fan, 0); // four 1s used as set + run, no kong
});
test('flowers', () => {
  const h = T('1m 2m 3m 4s 5s 6s 2p 3p 4p 6p 7p 8p 9s 9s');
  const f = (b, seat = 0, rules = {}) => scoreHand([...h, ...b], { seat, round: 0 }, rules).fan;
  assert.equal(f([]), 2); assert.equal(f(['F1']), 2); assert.equal(f(['F1'], 1), 1);
  assert.equal(f(['F1', 'Q1']), 3); assert.equal(f(['F1', 'F2', 'F3', 'F4']), 3);
  assert.equal(f([], 0, { flowers: false }), 1);
});
test('cap and minimum', () => {
  const r = fan('1m 1m 2m 2m 4m 4m 5m 5m 7m 7m 8m 8m 9m 9m', {}, { maxFan: 10 });
  assert.equal(r.fan, 10); assert.equal(r.capped, true);
  assert.equal(fan('1m 2m 3m 4s 5s 6s 2p 3p 4p 6p 7p 8p 9s 9s').enough, false);
});
test('win conditions', () => {
  const h = '1m 2m 3m 4s 5s 6s 2p 3p 4p 6p 7p 8p 9s 9s';
  assert.equal(fan(h, { self: true, concealed: true, special: ['last'] }).fan, 4);
  assert.equal(fan(h, { self: true, special: ['replacement'] }).fan, 3);
  assert.equal(fan(h, { self: true, special: ['doubleKong'] }).fan, 10);
  assert.equal(fan(h, { self: true, special: ['heavenly'] }).fan, 13);
});
test('mistakes are explained', () => {
  assert.equal(scoreHand(T('1m 2m')).code, 'few');
  assert.equal(scoreHand(T('1m 1m 1m 1m 1m')).code, 'five');
  assert.equal(scoreHand(T('F1 F1')).code, 'twice');
  const r = fan('1m 2m 3m 4s 5s 6s 2p 3p 4p 6p 7p 9p E E');
  assert.equal(r.code, 'nowin'); assert.ok(r.suspects.length);
});
test('payments', () => {
  assert.deepEqual(payments(3, 0, 1), [8, -8, 0, 0]);
  assert.deepEqual(payments(3, 0, null), [12, -4, -4, -4]);
  assert.deepEqual(payments(3, 0, 1, { pay: 'shared' }), [8, -4, -2, -2]);
  assert.deepEqual(payments(10, 2, null, { table: 'full' }), [-512, -512, 1536, -512]);
  for (let f = 0; f <= 13; f++) for (const pay of ['discarder', 'shared']) for (const table of ['half', 'full'])
    for (const from of [null, 1]) assert.equal(payments(f, 0, from, { pay, table, maxFan: 13 }).reduce((a, b) => a + b), 0);
});
test('dealer moves on', () => {
  const w = (dealer, winner, round = 0) => ({ type: 'win', dealer, winner, round });
  assert.deepEqual(nextDeal([]), { dealer: 0, round: 0 });
  assert.deepEqual(nextDeal([w(0, 0)]), { dealer: 0, round: 0 });
  assert.deepEqual(nextDeal([w(3, 1)]), { dealer: 0, round: 1 });
  assert.deepEqual(nextDeal([{ type: 'draw', dealer: 2, round: 0 }]), { dealer: 2, round: 0 });
});
test('settling up', () => {
  const totals = [30, -10, -25, 5], left = [...totals];
  settle(totals).forEach(p => { left[p.from] += p.v; left[p.to] -= p.v; });
  assert.deepEqual(left, [0, 0, 0, 0]);
});
test('every guide example is a real tile list and scores its own rule', () => {
  for (const [id, d] of Object.entries(FAN)) {
    if (!d.ex) continue;
    assert.ok(d.ex.every(t => ALL_TILES.includes(t)), id);
    if (d.ex.length < 14) continue;
    const r = scoreHand([...d.ex, 'F2'], { seat: 0, round: 0, concealed: ['nineGates', 'hiddenPungs'].includes(id), self: id === 'hiddenPungs' }, R13);
    assert.ok(r.ok && ids(r).includes(id), id);
  }
});
