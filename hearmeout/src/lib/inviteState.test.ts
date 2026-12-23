import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadInviteViewer, sendInviteRequest } from './inviteState';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import InviteClient from '../app/invite/[id]/InviteClient';

const userId = '12345678-1234-1234-1234-123456789012';
const json = (body: unknown, status = 200) => Response.json(body, { status });

test('anonymous invite boot stops after session 401, not unnecessary profile or friends requests', async () => {
  const calls: string[] = [];
  const result = await loadInviteViewer(async input => { calls.push(String(input)); return json({}, 401); }, userId);
  assert.deepEqual(result, { state: 'anonymous' });
  assert.deepEqual(calls, ['/api/me']);
});
test('a rejected or failed session is not mistaken for an anonymous visitor', async () => {
  await assert.rejects(loadInviteViewer(async () => { throw new Error('offline'); }, userId));
  await assert.rejects(loadInviteViewer(async () => json({}, 503), userId));
});
test('authenticated viewer loads friend state and profile, preserving pending requests', async () => {
  const result = await loadInviteViewer(async input => {
    if (input === '/api/me') return json({ id:'viewer', friends:[], language:'fr' });
    if (input === '/api/friends/requests') return json({ outgoing:[{ user:{ id:userId } }], incoming:[] });
    return json({ id:userId, name:'Test name', handle:'@test', avatarUrl:null });
  }, userId);
  assert.equal(result.state, 'authenticated');
  if(result.state === 'authenticated') {
    assert.equal(result.relation, 'out');
    assert.equal(result.language, 'fr');
  }
});
test('sending failure resolves to recoverable error; successful request preserves pending status', async () => {
  assert.equal(await sendInviteRequest(async () => { throw new Error('offline'); }, userId), 'error');
  assert.equal(await sendInviteRequest(async () => json({error:'already_friends'}, 409), userId), 'friend');
  assert.equal(await sendInviteRequest(async () => json({status:'pending'}), userId), 'out');
  assert.equal(await sendInviteRequest(async () => json({error:'failed'}, 500), userId), 'error');
});

test('actual invitation SSR has a main landmark, visible loading state and the real code-based URL', () => {
  const markup = renderToStaticMarkup(createElement(InviteClient, { id:'abc123', initialInviter:{ id:userId, name:'Test Listener', handle:'@unrelated_handle', avatarUrl:null }, initialLanguage:'en', host:'example.test' }));
  assert.match(markup, /<main[^>]*lang="en"/);
  assert.match(markup, /example\.test\/invite\/abc123/);
  assert.match(markup, /role="status"/);
  assert.doesNotMatch(markup, /tabindex=|invite\/unrelated_handle/i);
});