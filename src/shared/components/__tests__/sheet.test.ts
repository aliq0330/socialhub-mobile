import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

import { closesSheet } from '../sheetDrag.ts';

test('a sheet closes when it is pulled far enough or flicked down', () => {
  assert.equal(closesSheet(150, 0, 600), true);
  assert.equal(closesSheet(100, 0, 600), false);
  // a low sheet needs a shorter way
  assert.equal(closesSheet(80, 0, 200), true);
  assert.equal(closesSheet(30, 1200, 600), true);
});

test('a sheet stays open when it was not pulled or is on its way back up', () => {
  assert.equal(closesSheet(0, 2000, 600), false);
  assert.equal(closesSheet(-40, 2000, 600), false);
  assert.equal(closesSheet(300, -900, 600), false);
});

test('nothing pressable stands around the content of a sheet', () => {
  // On iOS a ScrollView does not scroll while a Pressable around it holds the touch (rows that are switched off, titles, gaps).
  const text = readFileSync('src/shared/components/Sheet.tsx', 'utf8');
  const sheet = text.slice(text.indexOf('function DrawnSheet'), text.indexOf('export interface MenuAction'));
  assert.equal(sheet.match(/<Pressable\b/g)?.length, 1);
  assert.match(sheet, /<Pressable style=\{StyleSheet\.absoluteFill\}[^\n]*\/>/);
});
