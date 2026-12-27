import test from 'node:test'; import assert from 'node:assert/strict';
import { calc, instant, parseTimer, parseColor } from '../src/main/instant.js';
const now = new Date(2026, 11, 26, 12);
test('sums', () => { for (const [q, v] of [['2+3*4', 14], ['(2+3)*4', 20], ['20% of 350', 70], ['200+10%', 220], ['200 - 25%', 150], ['2^10', 1024], ['1,200/4', 300], ['-5+2', -3], ['12 x 3', 36], ['sqrt(81)', 9], ['10%3', 1], ['2^3^2', 512]]) assert.equal(calc(q), v, q); });
test('not sums', () => { for (const q of ['alert(1)', '2+', '(1', 'constructor(1)', '1/0', 'hello']) assert.equal(calc(q), null, q); });
test('instant', () => {
  const a = (q) => instant(q, now)?.answer;
  assert.equal(a('10 km to miles'), '6.2137 miles'); assert.equal(a('100 f to c'), '37.78 °C'); assert.equal(a('5 feet in cm'), '152.4 cm');
  assert.equal(a('days until 1 january'), '6 days'); assert.equal(a('#fc3'), '#FFCC33'); assert.equal(a('12/4'), '3'); assert.equal(a('15*3'), '45'); assert.equal(a('20% of 350'), '70');
  assert.ok(a('time in tokyo')); assert.ok(a('time in Cairo')); assert.equal(a('5 kg to km'), undefined);
  for (const q of ['hello', 'open x', '2026', 'make it 50% smaller', 'fix-this', 'x', 'resize 800x600 please']) assert.equal(a(q), undefined, q);
});
test('timers', () => { assert.deepEqual(parseTimer('timer 10 min tea'), { seconds: 600, label: 'tea' }); assert.deepEqual(parseTimer('remind me in 1h 30m to call mum'), { seconds: 5400, label: 'call mum' }); assert.deepEqual(parseTimer('timer 5'), { seconds: 300, label: '' }); assert.equal(parseTimer('timer'), null); });
test('colours', () => { assert.equal(parseColor('rgb(255, 0, 0)').hex, '#FF0000'); assert.equal(parseColor('123456'), null); });
