import test from 'node:test';
import assert from 'node:assert/strict';
import { parseYearDesign, yearPosterFilename, normalizeYearPosterText } from './yearDesign';

test('valid design selectors work and invalid inputs fall back to thermal', () => {
  assert.equal(parseYearDesign('retro'), 'retro');
  assert.equal(parseYearDesign('thermal'), 'thermal');
  assert.equal(parseYearDesign(undefined), 'thermal');
  assert.equal(parseYearDesign('Retro'), 'thermal');
  assert.equal(parseYearDesign(['retro']), 'thermal');
});
test('poster uses design-specific filename and normalized caption', () => {
  assert.equal(yearPosterFilename(2026, 'retro', 'minutes'), 'hearmeout-2026-retro-minutes.png');
  assert.equal(yearPosterFilename(2026, 'thermal', 'summary'), 'hearmeout-2026-thermal-summary.png');
  assert.equal(normalizeYearPosterText('  A\nlong  title  '), 'A long title');
});
