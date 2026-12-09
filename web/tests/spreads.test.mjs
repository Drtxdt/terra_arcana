import test from 'node:test';
import assert from 'node:assert/strict';
import {spreads, selectionLayout, exhibitionLayout} from '../public/sandbox/src/spreads.js';

test('the fan keeps its print size while the shelf follows the draw', () => {
  for (const width of [288, 345, 360, 714, 1180, 1360]) {
    for (const {positions} of Object.values(spreads)) {
      const count = positions.length;
      for (let drawn = 0; drawn < count; drawn++) {
        const {deck, anchors} = selectionLayout(count, drawn, width, 390);
        assert.ok(deck.w >= (width < 640 ? 110 : 150));
        assert.ok(anchors[drawn].visible);
        assert.ok(anchors.slice(drawn + 1).every(p => !p.visible));
        for (const p of anchors.filter(p => p.visible)) {
          assert.ok(p.x - p.w / 2 >= 0 && p.x + p.w / 2 <= width);
          assert.ok(p.y + p.h / 2 + 24 < deck.y - deck.h / 2 - 12);
        }
      }
    }
  }
});

test('the complete spread can outgrow the viewport; each card and caption fits its canvas', () => {
  for (const config of Object.values(spreads)) {
    assert.equal(new Set(config.positions.map(p => p.id)).size, config.positions.length);
    for (const width of [288, 345, 360, 714, 1180, 1360]) {
      const frame = exhibitionLayout(config, width, 410);
      for (const p of frame.anchors) {
        assert.ok(p.w >= (width < 640 ? 140 : 150));
        assert.ok(p.x - p.w / 2 >= 0 && p.x + p.w / 2 <= frame.width);
        assert.ok(p.y - p.h / 2 >= 0 && p.y + p.h / 2 + 24 <= frame.height);
      }
    }
  }
});
