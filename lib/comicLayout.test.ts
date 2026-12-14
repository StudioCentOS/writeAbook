import test from 'node:test';
import assert from 'node:assert/strict';
import {
  COMIC_MIN_BALLOON_HEIGHT,
  COMIC_MIN_BALLOON_WIDTH,
  clampRect,
  containsPoint,
  defaultBalloonRect,
  getImageAspectRatio,
  getRectCenter,
  moveRect,
  pointerToNormalized,
  rectFromCenter,
  rectToPercentStyle,
  resizeRect,
  snapToGrid,
} from './comicLayout';

test('clampRect keeps the rectangle inside the page', () => {
  assert.deepEqual(clampRect({ x: -0.2, y: 1.2, width: 0.4, height: 0.2 }), {
    x: 0,
    y: 0.8,
    width: 0.4,
    height: 0.2,
  });
  assert.deepEqual(clampRect({ x: 0.9, y: 0.9, width: 0.5, height: 0.5 }), {
    x: 0.5,
    y: 0.5,
    width: 0.5,
    height: 0.5,
  });
});

test('clampRect enforces the minimum size and rejects invalid numbers', () => {
  const rect = clampRect({ x: Number.NaN, y: Number.POSITIVE_INFINITY, width: 0.001, height: 0.001 });
  assert.equal(rect.x, 0);
  assert.equal(rect.y, 0);
  assert.equal(rect.width, COMIC_MIN_BALLOON_WIDTH);
  assert.equal(rect.height, COMIC_MIN_BALLOON_HEIGHT);
});

test('moveRect keeps the size and clamps the position', () => {
  const moved = moveRect({ x: 0.1, y: 0.1, width: 0.2, height: 0.1 }, 0.15, -0.5);
  assert.deepEqual(moved, { x: 0.25, y: 0, width: 0.2, height: 0.1 });
  assert.deepEqual(moveRect(moved, -5, -5), { x: 0, y: 0, width: 0.2, height: 0.1 });
});

test('resizeRect grows inside the page bounds', () => {
  assert.deepEqual(resizeRect({ x: 0.5, y: 0.5, width: 0.2, height: 0.1 }, 0.5, 0.5), {
    x: 0.5,
    y: 0.5,
    width: 0.5,
    height: 0.5,
  });
  assert.deepEqual(resizeRect({ x: 0.5, y: 0.5, width: 0.2, height: 0.1 }, -1, -1), {
    x: 0.5,
    y: 0.5,
    width: COMIC_MIN_BALLOON_WIDTH,
    height: COMIC_MIN_BALLOON_HEIGHT,
  });
});

test('rectFromCenter centers the rectangle and clamps it', () => {
  assert.deepEqual(rectFromCenter(0.5, 0.5, 0.2, 0.1), {
    x: 0.4,
    y: 0.45,
    width: 0.2,
    height: 0.1,
  });
  const edge = rectFromCenter(0, 1, 0.2, 0.1);
  assert.deepEqual(edge, { x: 0, y: 0.9, width: 0.2, height: 0.1 });
});

test('containsPoint checks the hit only inside the rectangle', () => {
  const rect = { x: 0.2, y: 0.2, width: 0.4, height: 0.2 };
  assert.equal(containsPoint(rect, { x: 0.4, y: 0.3 }), true);
  assert.equal(containsPoint(rect, { x: 0.1, y: 0.3 }), false);
  assert.equal(containsPoint(rect, { x: 0.4, y: 0.41 }), false);
  assert.equal(containsPoint(rect, getRectCenter(rect)), true);
});

test('rectToPercentStyle writes readable CSS percentages', () => {
  assert.deepEqual(rectToPercentStyle({ x: 0.25, y: 0.5, width: 0.1, height: 0.2 }), {
    left: '25.000%',
    top: '50.000%',
    width: '10.000%',
    height: '20.000%',
  });
  const clamped = rectToPercentStyle({ x: -1, y: 2, width: 0.5, height: 0.5 });
  assert.deepEqual(clamped, {
    left: '0.000%',
    top: '50.000%',
    width: '50.000%',
    height: '50.000%',
  });
});

test('getImageAspectRatio falls back for missing dimensions', () => {
  assert.equal(getImageAspectRatio(1838, 2775).toFixed(4), (1838 / 2775).toFixed(4));
  assert.equal(getImageAspectRatio(0, 0), 1838 / 2775);
  assert.equal(getImageAspectRatio(0, 0, 2), 2);
});

test('pointerToNormalized converts client coordinates into the page space', () => {
  const bounds = { left: 100, top: 50, width: 200, height: 400 };
  assert.deepEqual(pointerToNormalized(200, 250, bounds), { x: 0.5, y: 0.5 });
  assert.deepEqual(pointerToNormalized(50, 0, bounds), { x: 0, y: 0 });
  assert.deepEqual(pointerToNormalized(500, 900, bounds), { x: 1, y: 1 });
  assert.deepEqual(pointerToNormalized(200, 250, { left: 0, top: 0, width: 0, height: 0 }), {
    x: 0.5,
    y: 0.5,
  });
});

test('snapToGrid rounds to the step and stays inside the page', () => {
  assert.equal(snapToGrid(0.26, 0.05), 0.25);
  assert.equal(snapToGrid(0.99, 0.05), 1);
  assert.equal(snapToGrid(-0.2, 0.05), 0);
  assert.equal(snapToGrid(0.3, 0), 0.3);
});

test('defaultBalloonRect distributes balloons down the page', () => {
  const first = defaultBalloonRect(0, 2);
  const second = defaultBalloonRect(1, 2);
  assert.ok(first.y < second.y);
  assert.equal(first.x + first.width / 2, 0.5);
  assert.equal(second.x + second.width / 2, 0.5);
  const overflow = defaultBalloonRect(10, 3);
  assert.ok(overflow.y + overflow.height <= 0.8800001);
});
