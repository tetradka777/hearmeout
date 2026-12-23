import test from 'node:test';
import assert from 'node:assert/strict';
import { parseContactAction, parseContactReply, newContactReceipt, contactReceiptHash, isContactOperator, contactOpen } from './publicContact';
const operator='11111111-1111-4111-8111-111111111111';
test('public contact accepts only allowlisted category and bounded text, never an owner override',()=>{
  assert.deepEqual(parseContactAction({action:'submit',kind:'privacy',message:'  Please help with my data.  '}),{action:'submit',kind:'privacy',message:'Please help with my data.'});
  for(const payload of [{action:'submit',kind:'other',message:'hello there'}, {action:'submit',kind:'help',message:'a'.repeat(2001)}, {action:'submit',kind:'help',message:'too short'}, {action:'submit',kind:'help',message:'valid message',owner:operator},null,[]]) assert.equal(parseContactAction(payload),null);
});
test('receipts are independent high-entropy values, valid Bearer format and hash only',()=>{
  const a=newContactReceipt(),b=newContactReceipt();
  assert.notEqual(a,b); assert.match(a,/^[A-Za-z0-9_-]{43}$/);
  assert.deepEqual(parseContactAction({action:'check',receipt:a}),{action:'check',receipt:a});
  assert.equal(parseContactAction({action:'check',receipt:'short'}),null);
  assert.match(contactReceiptHash(a),/^[a-f0-9]{64}$/);assert.notEqual(contactReceiptHash(a),a);
});
test('only the configured single operator can read or respond, recent-auth required in route',()=>{
  assert.equal(isContactOperator(operator,operator),true);assert.equal(isContactOperator(operator,''),false);
  assert.equal(isContactOperator(operator,operator+',22222222-2222-4222-8222-222222222222'),false);assert.equal(isContactOperator('demo',operator),false);
  assert.equal(contactOpen('yes',operator),true);assert.equal(contactOpen('',operator),false);assert.equal(contactOpen('yes',''),false);
  assert.deepEqual(parseContactReply({id:operator,reply:'Thanks for contacting us.',closed:true}),{id:operator,reply:'Thanks for contacting us.',closed:true});
  assert.equal(parseContactReply({id:operator,reply:'',closed:false}),null);
  assert.equal(parseContactReply({id:'invalid',reply:'Thanks.',closed:true}),null);
});
