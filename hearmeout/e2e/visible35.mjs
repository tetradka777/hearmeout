import assert from 'node:assert/strict';
export async function checkReveal(browser,setup,nav,dir){
 const engine=browser.browserType().name();
 const viewport={width:390,height:844};
 const c=await browser.newContext({viewport,serviceWorkers:'block',hasTouch:true,recordVideo:{dir,size:viewport}});
 const p=await c.newPage();
 p.setDefaultTimeout(9000);
 const shot=name=>p.screenshot({path:dir+'/'+engine+'-'+name+'.png'});
 try{
  await setup(p,{delayed:true});
  for(const [screen,holder,card] of [['discover','.sr14','.discovery69 .ab23'],['groups','.list68','.group68'],['clubs','.fg14','.fg14 .ac23']]){
   if(screen!=='clubs')await nav(p,screen);
   const wait=p.locator('.shell59screen:not([hidden]) '+holder+'.wait35 > i').first();
   await wait.waitFor({state:'attached'});
   const before=await wait.evaluate(el=>({width:el.offsetWidth,height:el.offsetHeight,visible:!!el.getClientRects().length}));
   await shot(screen+'-waiting');
   const items=p.locator('.shell59screen:not([hidden]) '+card);
   await items.first().waitFor();
   await items.first().evaluate(el=>el.scrollIntoView({block:'nearest',behavior:'instant'}));
   await p.waitForFunction(sel=>document.querySelector('.shell59screen:not([hidden]) '+sel)?.dataset.entry35==='0',card);
   const frames=await items.evaluateAll(els=>els.map(el=>[el.dataset.entry35,getComputedStyle(el).animationDelay,el.offsetWidth,el.offsetHeight]));
   console.log(engine,screen,before,frames);
   assert.ok(before.visible);
   assert.ok(Math.abs(before.width-frames[0][2])<=1 && Math.abs(before.height-frames[0][3])<=1);
   assert.equal(frames[1][1],'0.038s');
   assert.equal(frames[1][0],'1');
   await shot(screen+'-enter');
   await p.waitForTimeout(475);
   assert.equal(await items.first().evaluate(el=>getComputedStyle(el).opacity),'1');
   if(screen==='discover'){
    const last=items.last();
    assert.equal(frames.at(-1)[0],'pending');
    await last.evaluate(el=>el.scrollIntoView({block:'nearest',inline:'end',behavior:'instant'}));
    await p.waitForFunction(()=>document.querySelector('.discovery69 .ab23:last-child')?.dataset.entry35==='0');
    await items.first().evaluate(el=>el.scrollIntoView({block:'nearest',inline:'start',behavior:'instant'}));
    assert.equal(await items.first().evaluate(el=>el.getAnimations().filter(a=>a.animationName==='hmo28-card').length),0);
   }
  }
  await shot('ready');
 }finally{
  await c.close();
  await p.video().saveAs(dir+'/'+engine+'.webm');
  await p.video().delete();
 }
}
