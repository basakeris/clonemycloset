import test from 'node:test';
import assert from 'node:assert/strict';
import { compareVisualFeatures, describePixels, matchGroup, rankClosetItems, validateImageFile } from '../js/find-it.mjs';

const feature = (colors, ratio = 1) => ({ colors, ratio });
const red = feature([1, 0, 0], 1);
const nearRed = feature([0.85, 0.15, 0], 1.05);
const blue = feature([0, 0, 1], 1);

test('transparent pixels and a flat white border do not distort garment color', () => {
  const pixels = new Uint8ClampedArray(5 * 5 * 4).fill(255);
  for (let y = 1; y < 4; y++) for (let x = 1; x < 4; x++) {
    pixels.set([20, 20, 20, 255], (y * 5 + x) * 4);
  }
  const result = describePixels(pixels, 5, 5);
  assert.equal(result.kind, 'neutral');
  assert.equal(result.colors[12], 1);
  const transparent = new Uint8ClampedArray(16);
  assert.equal(describePixels(transparent, 2, 2), null);
});

test('neutral garments are distinguished from colored garments', () => {
  const black = describePixels(new Uint8ClampedArray([0, 0, 0, 255]), 1, 1);
  const red = describePixels(new Uint8ClampedArray([255, 0, 0, 255]), 1, 1);
  assert.equal(black.kind, 'neutral');
  assert.equal(red.kind, 'color');
  assert.equal(compareVisualFeatures(black, red), 0);
});

test('single garment ranks visually similar closet items ahead of different colors', () => {
  const results = rankClosetItems(red, [
    { id: 'blue-top', category: 'top' }, { id: 'red-top', category: 'top' }
  ], (item) => item.id === 'red-top' ? nearRed : blue, 'top');
  assert.equal(results[0].item.id, 'red-top');
});

test('full outfit query can search all clothing categories and excludes unowned items', () => {
  const closet = [{ id: 'owned-top', category: 'top' }, { id: 'owned-shoe', category: 'shoe' }];
  const results = rankClosetItems(red, closet, (item) => item.category === 'top' ? red : nearRed);
  assert.equal(results.length, 2);
});

test('empty closet returns no matches', () => {
  assert.deepEqual(rankClosetItems(red, [], () => null), []);
});

test('similar but non-identical images have a graded match, not a claimed accuracy percentage', () => {
  const score = compareVisualFeatures(red, nearRed);
  assert.ok(score > 0.72 && score < 1);
  assert.equal(matchGroup(score), 'strong');
});

test('unrelated images fall into no-match group', () => {
  assert.equal(matchGroup(compareVisualFeatures(red, blue)), 'none');
});

test('a selected category limits the result set to that closet category', () => {
  const results = rankClosetItems(red, [
    { id: 'top', category: 'top' }, { id: 'shoe', category: 'shoe' }
  ], () => red, 'top');
  assert.deepEqual(results.map(({ item }) => item.id), ['top']);
});

test('unsupported and oversized image uploads return clear errors', () => {
  assert.match(validateImageFile({ type: 'text/plain', size: 12 }), /görsel dosyası/);
  assert.match(validateImageFile({ type: 'image/png', size: 16 * 1024 * 1024 }), /15 MB/);
  assert.equal(validateImageFile({ type: 'image/jpeg', size: 1024 }), '');
});
