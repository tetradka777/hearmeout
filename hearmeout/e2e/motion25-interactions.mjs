// Actual browser interaction against production motion helpers; no network or audio.
import {chromium,webkit} from 'playwright';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import ts from 'typescript';
const text=fs.readFileSync(path.resolve('src/lib/interactionMotion.ts'),'utf8');
const script=ts.transpileModule(text,{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.ESNext}}).outputText.replace(/^export /gm,'')+'\nwindow.installPressFeedback=installPressFeedback;window.observeMotionContent=observeMotionContent;';
const fixture=`<!doctype html><html><head><style>body{margin:0}button,label{display:inline-flex;align-items:center;height:48px;width:120px;}#target{background:#eee}#fixed{position:fixed;top:15px;left:200px}#panel{min-height:180px;background:#aaf}.sk13{height:80px}@keyframes own-entry{from{opacity:.2}to{opacity:1}}.own-entry{animation:own-entry 300ms linear}input{width:26px;height:26px}</style></head><body><button id="target">Tap</button><button id="disabled" disabled>No</button><label id="checkLabel"><input id="check" type="checkbox"/>Switch</label><div id="stage"><div class="sk13">Loading</div></div><div id="fixed">Fixed</div></body></html>`;
for(const [kind,opts] of [[chromium,{channel:'chrome'}],...(process.env.HMO_WEBKIT==='1'?[[webkit,{}]]:[])]) {
 const b=await kind.launch(opts);
 try{
  for(const viewport of [{width:390,height:844},{width:1280,height:850}]){
   const p=await b.newPage({viewport,reducedMotion:'no-preference',hasTouch:viewport.width<400});
   await p.route('**/*',r=>r.abort());
   await p.setContent(fixture);
   await p.addScriptTag({content:script});
   await p.evaluate(()=>{const allowed=()=>document.documentElement.dataset.motion!=='off'&&!matchMedia('(prefers-reduced-motion: reduce)').matches;window.cleanups=[installPressFeedback(document,allowed),observeMotionContent(document.querySelector('#stage'),allowed)]});
   const target=p.locator('#target'), pos=await target.boundingBox();
   await p.mouse.move(pos.x+20,pos.y+20); await p.mouse.down();await p.waitForTimeout(70);
   assert(await target.evaluate(e=>e.getAnimations().some(a=>a.id==='hmo25-press')),'real pointer down compresses before click');
   await p.mouse.up();assert(await target.evaluate(e=>e.getAnimations().some(a=>a.id==='hmo24-activation')),'release animates');
   await p.waitForTimeout(250);
   assert.equal(await target.evaluate(e=>getComputedStyle(e).scale),'none','no permanent compositing transform');
   await p.locator('#checkLabel').click();
   assert(await p.locator('#check').isChecked(),'native checkbox not intercepted');
   assert(await p.locator('#checkLabel').evaluate(e=>e.getAnimations().some(a=>a.id==='hmo24-activation')),'label/switch visibly activates');
   await p.waitForTimeout(550); // prior route/fallback motion has already settled
   await p.locator('#stage').evaluate(e=>{e.innerHTML='<section id="panel" data-motion-reveal>Loaded late</section>'});
   await p.waitForFunction(()=>document.querySelector('#panel')?.getAnimations().some(a=>a.id==='hmo25-content-ready'));
   assert(await p.locator('#panel').evaluate(e=>Number(getComputedStyle(e).opacity)<.99),'loaded content visibly enters after skeleton');
   assert.equal(await p.locator('#fixed').evaluate(e=>e.getBoundingClientRect().top),15);
   await p.waitForTimeout(430);assert.equal(await p.locator('#panel').evaluate(e=>getComputedStyle(e).opacity),'1');
   await p.locator('#stage').evaluate(e=>{e.innerHTML='<div class="sk13">Waiting again</div>'});
   await p.waitForTimeout(20);
   await p.locator('#stage').evaluate(e=>{e.innerHTML='<section id="own" class="own-entry">Content already has an entrance</section>'});
   await p.waitForTimeout(60);
   assert(await p.locator('#own').evaluate(e=>e.getAnimations().some(a=>a.animationName==='own-entry')),'own CSS entrance visible');
   assert.equal(await p.locator('#own').evaluate(e=>e.getAnimations().some(a=>a.id==='hmo25-content-ready')),false,'do not stack a second fade onto an already-animated panel');
   await p.waitForTimeout(350);assert.equal(await p.locator('#own').evaluate(e=>getComputedStyle(e).opacity),'1');
   await p.locator('#stage').evaluate(e=>{
     e.innerHTML='<header>Already visible</header><div class="sk27">Waiting</div>';
   });
   await p.waitForTimeout(35);
   await p.locator('#stage').evaluate(e=>{
     e.lastElementChild.remove();
     e.insertAdjacentHTML('beforeend','<section id="late">New</section>');
   });
   await p.waitForFunction(()=>document.querySelector('#late')?.getAnimations().some(a=>a.id==='hmo25-content-ready'));
   assert.equal(await p.locator('#stage header').evaluate(e=>e.getAnimations().length),0,'never fade existing siblings');
   await p.locator('html').evaluate(e=>e.dataset.motion='off');
   await p.locator('#stage').evaluate(e=>{e.innerHTML='<div class="sk13">Waiting</div>';});
   await p.waitForTimeout(20);
   await p.locator('#stage').evaluate(e=>{e.innerHTML='<section id="new" data-motion-reveal>Ready</section>'});
   await p.waitForTimeout(100);assert.equal(await p.locator('#new').evaluate(e=>e.getAnimations().length),0);
   await p.evaluate(()=>window.cleanups.forEach(fn=>fn()));
   await p.close();console.log('PASS',kind.name(),viewport.width);
  }
 }finally{await b.close()}
}