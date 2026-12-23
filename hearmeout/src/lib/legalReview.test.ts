import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { createRequire } from 'node:module';

// Node SSR tests exercise content/controls; Next owns CSS-module processing.
const nodeRequire = createRequire(__filename);
const priorCss = nodeRequire.extensions['.css'];
nodeRequire.extensions['.css'] = mod => { mod.exports = {}; };
let ReviewGate: typeof import('../components/TrustCenter').ReviewGate;
try { ({ ReviewGate } = nodeRequire('../components/TrustCenter')); }
finally {
  if (priorCss) nodeRequire.extensions['.css'] = priorCss;
  else delete nodeRequire.extensions['.css'];
}
import { legalDocuments } from './legalDocuments';

test('draft review preserves privacy tools without offering invalid acceptance', () => {
  const markup = renderToStaticMarkup(createElement(ReviewGate,{beta:false}));
  assert.match(markup, /account access paused/i);
  assert.doesNotMatch(markup, /required confirmations|>continue</i);
  assert.match(markup, /download account data/);
  assert.match(markup, /request erasure/);
  assert.match(markup, /Type DELETE to confirm/);
  assert.match(markup, /<button[^>]*disabled[^>]*>permanently delete account<\/button>/);
});

test('deletion notice distinguishes self-service download and requests during review', () => {
  const copy = legalDocuments.deletion.sections.map(([, body]) => body).join(' ');
  assert.match(copy, /deletion without accepting updated terms/);
  assert.match(copy, /account download contains a selection of records/);
});

test('closed beta shows a distinct acknowledgement and preserves rights tools',()=>{
  const markup=renderToStaticMarkup(createElement(ReviewGate,{beta:true}));
  assert.match(markup,/welcome to the closed beta/i);
  assert.match(markup,/continue to hearmeout/i);
  assert.match(markup,/not consent for optional processing/i);
  assert.match(markup,/download account data/i);
  assert.doesNotMatch(markup,/I agree to the /i);
});