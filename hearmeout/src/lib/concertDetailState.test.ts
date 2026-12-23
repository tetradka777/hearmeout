import test from 'node:test';
import assert from 'node:assert/strict';
import { concertDetailState } from './concertDetailState';

test('unconfigured or failed listings never masquerade as an empty concert schedule', () => {
  assert.equal(concertDetailState(null, true, 0), 'failed');
  assert.equal(concertDetailState(null, false, 0), 'loading');
  assert.equal(concertDetailState({configured:false}, false, 0), 'unavailable');
  assert.equal(concertDetailState({configured:true}, false, 0), 'empty');
  assert.equal(concertDetailState({configured:true}, false, 2), 'shows');
});
