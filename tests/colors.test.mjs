import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseColor, mix, wantsDarkText } from '../site/games/doubles/colors.js';

test('parses computed colours', () => {
  assert.deepEqual(parseColor('rgb(31, 138, 138)'), [31, 138, 138]);
  assert.deepEqual(parseColor('rgba(31, 138, 138, 0.5)'), [31, 138, 138]);
  assert.deepEqual(parseColor('#e6c14f'), [230, 193, 79]);
});

test('mixes from one colour to the other', () => {
  assert.equal(mix('#000000', '#ffffff', 0), 'rgb(0 0 0)');
  assert.equal(mix('#000000', '#ffffff', 1), 'rgb(255 255 255)');
  assert.equal(mix('rgb(0, 100, 200)', 'rgb(100, 0, 0)', 0.5), 'rgb(50 50 100)');
  assert.equal(mix('#000000', '#ffffff', 7), 'rgb(255 255 255)'); // clamped
});

test('dark text on light tile colours, light text on dark ones', () => {
  assert.equal(wantsDarkText('#e6c14f'), true); // 64, yellow
  assert.equal(wantsDarkText('#f4f1e8'), true); // beyond 2048
  assert.equal(wantsDarkText('#34415f'), false); // 2, slate
  assert.equal(wantsDarkText('#6d5cff'), false); // 2048, violet
});
