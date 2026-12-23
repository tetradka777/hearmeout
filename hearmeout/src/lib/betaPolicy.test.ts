import test from 'node:test';
import assert from 'node:assert/strict';
import * as beta from './betaPolicy';
import { approved } from './legalPolicy';

test('closed beta stays separate from approval of public legal documents', () => {
  assert.equal(beta.closedBetaEnabled,true);
  assert.equal(approved(),false);
  assert.equal(beta.betaRequestAllowed('/api/auth/signup','POST'),false);
  assert.equal(beta.betaRequestAllowed('/api/auth/spotify','GET'),false);
  assert.equal(beta.betaRequestAllowed('/api/auth/spotify','DELETE'),true);
  assert.equal(beta.betaRequestAllowed('/api/auth/callback/spotify','GET'),false);
  assert.equal(beta.betaRequestAllowed('/api/spotify/import','POST'),true);
});

test('only an existing authenticated account with current explicit beta notice acknowledgement is accepted',()=>{
  const receipt={purpose:'privacy',decision:'acknowledged',revision:beta.betaRevision,edition:beta.betaEdition};
  assert.equal(beta.betaAccountAccepted(null,[receipt],true),false);
  assert.equal(beta.betaAccountAccepted('linked-auth-id',[],true),false);
  assert.equal(beta.betaAccountAccepted('linked-auth-id',[{...receipt,revision:'old'}],true),false);
  assert.equal(beta.betaAccountAccepted('linked-auth-id',[{...receipt,decision:'accepted'}],true),false);
  assert.equal(beta.betaAccountAccepted('linked-auth-id',[receipt],true),true);
  assert.equal(beta.betaAccountAccepted('linked-auth-id',[receipt],false),false);
  assert.equal(beta.betaMemberPresent({user_id:'existing'},'existing'),true);
  assert.equal(beta.betaMemberPresent([{user_id:'other'}],'existing'),false);
  assert.equal(beta.betaMemberPresent(null,'existing'),false);
  assert.equal(beta.betaChoiceConfirmed({purpose:'closed_beta',edition:beta.betaEdition,acknowledged:true}),true);
  assert.equal(beta.betaChoiceConfirmed({purpose:'closed_beta',edition:beta.betaEdition,acknowledged:'true'}),false);
});
