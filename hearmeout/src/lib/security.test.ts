import { test } from 'node:test';
import { strict as assert } from 'node:assert';
import sharp from 'sharp';
import { safeImage } from './safeImage';
import { budget, sameOriginWrite } from './guard';
import { confirmed, required, approved } from './legalPolicy';
import { isStrongEnoughPassword } from './authValidation';

test('require each explicit decision and keep drafts closed', () => {
  const full = Object.fromEntries(required.map(k=>[k,true]));
  assert.ok(confirmed(full));
  assert.equal(approved(),false);
  for (const k of required) for(const v of [null,undefined,1,'true',false]) {
    assert.equal(confirmed({...full,[k]:v}),false);
  }
  assert.equal(confirmed(Object.create(full)), false);
});
test('same origin only and sensitive routes cost more',()=>{
  const host='https://example.test';
  assert.ok(sameOriginWrite(host,'same-origin',host));
  assert.ok(!sameOriginWrite(null,null,host));
  assert.ok(!sameOriginWrite(host,'cross-site',host));
  assert.ok(!sameOriginWrite('https://other.test','same-site',host));
  assert.ok(budget('/api/auth/signup','POST')<budget('/api/me','GET'));
});
test('reject short, repeated and overlong passwords',()=>{
  for (const pw of ['12345678','password123456789','x'.repeat(16),'t r'.repeat(50)]) assert.ok(!isStrongEnoughPassword(pw));
  assert.ok(isStrongEnoughPassword('Four words that I remember'));
});
test('decode, strip EXIF, limit size and reject mislabeled uploads',async()=>{
  const png = await sharp({create:{width:24,height:24,channels:3,background:'red'}}).withMetadata().png().toBuffer();
  const url = 'data:image/png;base64,'+png.toString('base64');
  const output = await safeImage(url,200);
  assert.ok(output?.startsWith('data:image/webp;base64,'));
  const info=await sharp(Buffer.from(output!.split(',')[1],'base64')).metadata();
  assert.equal(info.exif,undefined);
  for(const input of [url.replace('png','jpeg'),'data:image/png;base64,PHN2Zy8+','https://example.test/image']) assert.equal(await safeImage(input,200),undefined);
  assert.equal(await safeImage(url,0),undefined);
});

test('optional art persistence defaults off and stops on withdrawal or GPC', async t=>{
  const {chooseArt,artStorage}=await import('./artStorage');
  const map=new Map<string,string>();
  const ls={get length(){return map.size},key:(i:number)=>[...map.keys()][i],
    setItem:(k:string,v:string)=>map.set(k,v),getItem:(k:string)=>map.get(k), removeItem:(k:string)=>map.delete(k)};
  Object.defineProperty(globalThis,'localStorage',{configurable:true,value:ls});
  t.after(()=>{Reflect.deleteProperty(globalThis,'localStorage');Reflect.deleteProperty(navigator,'globalPrivacyControl')});
  t.mock.method(globalThis,'fetch',async()=>Response.json({ok:true}));
  assert.equal(artStorage(),null);
  await chooseArt('decline');
  assert.equal(artStorage(),null);
  assert.ok(await chooseArt('accept'));
  artStorage()?.setItem('hmo-img-colors-v3','sample');
  assert.equal(map.size,2);
  assert.ok(await chooseArt('withdraw'));
  assert.equal(map.size,0);
  assert.equal(artStorage(),null);
  Object.defineProperty(navigator,'globalPrivacyControl',{configurable:true,value:true});
  assert.equal(await chooseArt('accept'),false);
  assert.equal(map.size,0);
});
