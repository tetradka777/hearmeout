import test from 'node:test';
import assert from 'node:assert/strict';
import { foldMusicQuery, rankMusicMatch, suggestMusicNames, fuzzyLibraryQuery, createMusicRanker, alternativeMusicQueries } from './forgivingSearch';

test('normalizes accents, separators, punctuation and mixed whitespace', () => {
  assert.equal(foldMusicQuery('  BÉYONCÉ  '), 'beyonce');
  assert.equal(foldMusicQuery('Tyler, the Creator'), 'tyler the creator');
  assert.equal(foldMusicQuery('AC/DC'), 'ac dc');
});
test('exact then prefix then substring before bounded typo matches', () => {
  assert.ok(rankMusicMatch('radiohead','Radiohead') < rankMusicMatch('radiohead','Radiohead Live'));
  assert.ok(rankMusicMatch('radiohead','Radiohead Live') < rankMusicMatch('radiohead','Best of Radiohead'));
  assert.ok(rankMusicMatch('radiohed','Radiohead') < Infinity);
  assert.ok(rankMusicMatch('radiaohead','Radiohead') < Infinity);
  assert.ok(rankMusicMatch('flwoer boy','Flower Boy') < Infinity);
  assert.equal(rankMusicMatch('xy','ABBA'), Infinity);
  assert.equal(rankMusicMatch('an unrelated string','Radiohead'), Infinity);
});
test('suggestions contain actual distinct credible catalog names and no exact matches', () => {
  assert.deepEqual(suggestMusicNames('radiohed',['Radiohead','RADIOHEAD','The Beatles','ABBA']), ['Radiohead']);
  assert.deepEqual(suggestMusicNames('random nonsense',['Radiohead','The Beatles']), []);
  assert.deepEqual(suggestMusicNames('Radiohead',['Radiohead','Radiohed']), ['Radiohed']);
});
test('external fuzzy syntax is bounded and not generated for short or operator queries', () => {
  assert.equal(fuzzyLibraryQuery('radiohed'), 'radiohed~1');
  assert.equal(fuzzyLibraryQuery('flwoer boy'), 'flwoer~1 AND boy');
  assert.equal(fuzzyLibraryQuery('ab'), null);
  assert.equal(fuzzyLibraryQuery('a b c d e f g h'), null);
  assert.equal(fuzzyLibraryQuery('foo:*'), null);
});

test('query-scoped ranker matches uncached results and never leaks ranking to another query', () => {
  const names = ['Radiohead','Radiohead','RADIOHEAD','The Beatles','ABBA','Radiohead Live','x',''];
  const a = createMusicRanker('radiohed'); const b = createMusicRanker('abb');
  for (const n of names) { assert.equal(a(n), rankMusicMatch('radiohed', n)); assert.equal(b(n), rankMusicMatch('abb', n)); }
  assert.notEqual(a('Radiohead'), b('Radiohead'));
});
test('no-result fallback offers only query-derived shorter terms, never invented music names', () => {
  assert.deepEqual(alternativeMusicQueries('radiohed live at reading'), ['radiohed live','radiohed']);
  assert.deepEqual(alternativeMusicQueries('nonsense'), []);
  assert.deepEqual(alternativeMusicQueries('!!!'), []);
});