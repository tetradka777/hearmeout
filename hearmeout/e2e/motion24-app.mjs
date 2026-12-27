// Exercises the real compiled app using synthetic intercepted API responses.
// Set HMO_TEST_URL to a loopback build with placeholder environment only.
import { chromium, webkit } from 'playwright';
import assert from 'node:assert/strict';
const origin=process.env.HMO_TEST_URL||'http://127.0.0.1:3134';
assert.equal(new URL(origin).hostname,'127.0.0.1','never run against production');
const me={
 id:'qa-motion',name:'Casey',handle:'qa_motion',avatarUrl:null,stats:{ratings:1,avg:4,reviews:0},
 genres:[{g:'Rock',pct:100}],top4Albums:[],minutesToday:0,joinedAt:'2026-01-01',nowPlaying:null,
 friends:[],connections:{spotify:false,appleMusic:false},language:'en',region:'US',regionAuto:false,
 hasPassword:true,design:'cream-pop',mode:'dark',palette:'bloom',tickerEnabled:false,motionEnabled:true,
 timeFormat:'24',weekStart:'mon',ratingsVisible:true,publicReviews:true,shareLive:true,isOpenProfile:true,
 pinnedAlbums:null,tzOffset:0,discoverable:true,notifyReleasesMine:false,notifyReleasesPopular:false
};
async function setup(page,{guest=false,reduced=false,off=false,delayed=false}={}){
 await page.route('**/*',r=>new URL(r.request().url()).origin!==origin?r.abort():r.continue());
 await page.route('**/api/**',async r=>{
   const p=new URL(r.request().url()).pathname;
   if(delayed && ['/api/groups','/api/charts/albums','/api/fanclubs'].includes(p)){
     await new Promise(resolve=>setTimeout(resolve,p==='/api/fanclubs'?2900:1050));
     if(p==='/api/fanclubs')return r.fulfill({json:{mine:['Aster','Iris'].map(name=>({name,id:name,members:2,photo:'/icons/icon-192.png'}))}});
   }
   if(p==='/api/me')return r.fulfill(guest?{status:401,json:{error:'not_registered'}}:{json:{...me,motionEnabled:!off}});
   if(p==='/api/groups')return r.fulfill({json:['Evenings','After hours'].map((name,i)=>({name,id:'team'+i,memberCount:1,members:[me],recent:[]}))});
   if(p==='/api/charts/albums')return r.fulfill({json:['First','Second','Third'].map(title=>({title,artist:'Sample',cover:'/icons/icon-192.png'}))});
   if(p==='/api/charts/more')return r.fulfill({json:{albums:[],next:null}});
   if(p==='/api/fanclubs')return r.fulfill({json:{mine:[],suggested:[],next:null}});
   if(p==='/api/feed')return r.fulfill({json:{hero:null,events:[],recentAlbumIds:[],disagreements:[],trending:[],friendRepeats:[]}});
   if(p==='/api/friends/requests')return r.fulfill({json:{incoming:[],outgoing:[]}});
   if(p==='/api/notifications')return r.fulfill({json:{items:[],unread:0}});
   if(p==='/api/loved'||p==='/api/later'||p==='/api/shelf')return r.fulfill({json:{items:[],item:null}});
   if(p==='/api/reviews/recent')return r.fulfill({json:{reviews:[],next:null}});
   if(p==='/api/spotify/covers')return r.fulfill({json:{}});
   if(p==='/api/concerts')return r.fulfill({json:{configured:true,items:[]}});
   if(p==='/api/profile-soundtrack')return r.fulfill({json:{track:null}});
   if(p==='/api/ratings/mine'||p==='/api/albums/summary'||p==='/api/rate-queue'||p==='/api/recommendations')return r.fulfill({json:[]});
   return r.fulfill({status:404,json:{}});
 });
 await page.addInitScript(()=>{globalThis.motionEvents=[];document.addEventListener('animationstart',e=>{globalThis.motionEvents.push({name:e.animationName,cls:e.target.className,at:performance.now()})},true);});
 if(reduced)await page.emulateMedia({reducedMotion:'reduce'});
 await page.goto(origin,{waitUntil:'domcontentloaded'});
 await page.locator('.rd').first().waitFor({timeout:30000});
 await page.locator('.gate14-overlay').waitFor({state:'hidden',timeout:30000});
}
const visibleScreen=p=>p.locator('.shell59screen:not([hidden])');
async function nav(page,name,extra={}){
 await page.evaluate(({name,extra})=>window.dispatchEvent(new PopStateEvent('popstate',{state:{...history.state,activeScreen:name,currentAlbumId:'ok-computer',artistId:'a'.repeat(22),artistName:'Artist',artistSource:'spotify',viewingUserId:'qa-friend',viewingGroupId:'qa-group',concertsName:'Artist',festivalId:'qa-festival',recapViewUserId:'me',swapFriendId:'qa-friend',...extra}})),{name,extra});
 await page.locator('.rd[data-view='+name+']').waitFor({timeout:10000});
}
async function routeToken(page){return visibleScreen(page).getAttribute('data-motion-route')}
async function currentName(page){return visibleScreen(page).evaluate(e=>getComputedStyle(e).animationName)}
const check=async (page)=>{
  await nav(page,'catalog');
  const first=await routeToken(page);assert.match(first,/^[ab]$/);
  for(const name of ['discover','catalog','groups','catalog'])await nav(page,name);
  await page.waitForTimeout(330);assert.equal(await visibleScreen(page).evaluate(e=>Number(getComputedStyle(e).opacity)),1,'rapid navigation settles completely');
  for(const name of ['discover','groups','profile','catalog','settings','history','artist','friend','stats','match','group','concerts','concertAdd','festival','notifications','editProfile','profileSettings','swap','recap','rate','albumRating','rate']) {
    await nav(page,name);
    assert.match(await currentName(page),/hmo24-page-[ab]/,name+' route transition');
    assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth-innerWidth),0,name+' horizontal overflow');
    await page.waitForTimeout(330);
    if(name==='groups'||name==='discover'){
      const selector=name==='groups'?'.group68':'.discovery69 .ab23';
      const card=visibleScreen(page).locator(selector).first();
      await card.waitFor({timeout:8000});
      assert.equal(await card.evaluate(e=>getComputedStyle(e).animationName),'hmo28-card',name+' card entrance');
      await page.waitForFunction(cls=>globalThis.motionEvents.some(e=>e.name==='hmo28-card'&&e.cls.includes(cls)),name==='groups'?'group68':'ab23',{timeout:3000});
      await page.waitForTimeout(360);
      assert.equal(await card.evaluate(e=>getComputedStyle(e).opacity),'1');
    }
    if(process.env.HMO_CAPTURE){
      await page.screenshot({path:process.env.HMO_CAPTURE+'/'+page.context().browser().browserType().name()+'-'+page.viewportSize().width+'-'+name+'.png'});
    }
    const controls=await page.locator('.rd button:not(:disabled):visible').evaluateAll(nodes=>nodes.map(e=>({label:e.getAttribute('aria-label')||e.textContent?.trim().slice(0,30),properties:getComputedStyle(e).transitionProperty})));
    assert.equal(controls.filter(b=>!b.properties.includes('scale')).length,0,name+' missing animated controls');
  }
  const route=await routeToken(page);await nav(page,'rate',{currentAlbumId:'abbey-road'});
  assert.notEqual(await routeToken(page),route,'same screen with new album replays transition');
  assert.match(await currentName(page),/hmo24-page-[ab]/);
  for(const name of ['profile','settings']) {
    await nav(page,name); await page.waitForTimeout(400);
    const panel=visibleScreen(page).locator('[role=tabpanel]').first();await panel.waitFor();
    const first=await panel.getAttribute('data-motion-panel');
    await visibleScreen(page).getByRole('tab').nth(1).click();
    assert.notEqual(await panel.getAttribute('data-motion-panel'),first,name+' tab transition replays');
    assert.match(await panel.evaluate(e=>getComputedStyle(e).animationName),/hmo24-panel-[ab]/);
  }
  await nav(page,'catalog');await page.waitForTimeout(300);
  const add=page.locator('.add65:visible').first();
  // Short keyboard activation still produces visible feedback, not just
  // a CSS :active state that may happen entirely between frames.
  await add.focus();
  await page.keyboard.press('Enter');
  assert.equal(await add.evaluate(e=>e.getAnimations().some(a=>a.id==='hmo24-activation')),true,'keyboard activation has release feedback');
  const dialog=page.locator('dialog.create65[open]');
  await dialog.waitFor();
  assert.match(await dialog.evaluate(e=>getComputedStyle(e).animationName),/hmo24-modal-in/);
  if(page.viewportSize().width<900){
    assert.match(await dialog.evaluate(e=>getComputedStyle(e).animationName),/hmo24-modal-in-sheet/);
    assert.equal(await dialog.evaluate(e=>Number(getComputedStyle(e).opacity)),1,'mobile bottom sheet stays solid while sliding');
  }
  await page.waitForTimeout(290);
  await page.keyboard.press('Escape');
  assert.equal(await dialog.getAttribute('data-motion-closing'),'','ESC preserves dialog during exit');
  assert.match(await dialog.evaluate(e=>getComputedStyle(e).animationName),/hmo24-modal-out/);
  if(page.viewportSize().width<900)assert.equal(await dialog.evaluate(e=>Number(getComputedStyle(e).opacity)),1,'closing sheet does not ghost its text');
  await page.keyboard.press('Escape');
  await dialog.waitFor({state:'hidden'});
  assert.equal(await add.evaluate(e=>document.activeElement===e),true,'native dialog restores opener focus');
  // Distinct modal implementations: the native sheet, album shelf, WAAPI
  // swipe sheet, group dialog and custom avatar viewer.
  await nav(page,'groups');
  await visibleScreen(page).locator('button[aria-haspopup=dialog]').first().click();
  const groupDialog=page.locator('dialog.dialog68[open]');
  await groupDialog.waitFor();assert.match(await groupDialog.evaluate(e=>getComputedStyle(e).animationName),/hmo24-modal-in/);
  await page.keyboard.press('Escape');await groupDialog.waitFor({state:'hidden'});
  await nav(page,'profile');
  await visibleScreen(page).locator('button.photo70').click();
  const avatar=page.locator('.avatar40dialog');
  await avatar.waitFor();assert.match(await avatar.evaluate(e=>getComputedStyle(e).animationName),/hmo24-modal-in/);
  await avatar.locator('button.avatar40close').click();assert.equal(await avatar.getAttribute('data-motion-closing'),'');await avatar.waitFor({state:'hidden'});
  await nav(page,'rate',{currentAlbumId:'ok-computer'});
  const shelf=visibleScreen(page).locator('button[class*=albumButton]').first();
  await shelf.click();const shelfDialog=page.locator('dialog[open]');
  await shelfDialog.waitFor();assert.match(await shelfDialog.evaluate(e=>getComputedStyle(e).animationName),/hmo24-modal-in/);
  await page.keyboard.press('Escape');await shelfDialog.waitFor({state:'hidden'});
  await page.locator('.album15-sharetop:visible,.album15-shareinline:visible').first().click();
  const share=page.locator('.modal.sha19');
  await share.waitFor();assert.match(await share.evaluate(e=>getComputedStyle(e).animationName),/hmo24-modal-in/);
  await share.locator('.hd button').click();await share.waitFor({state:'hidden'});
  await nav(page,'catalog');await page.waitForTimeout(330);
  const buttons=await page.locator('.rd button:not(:disabled):visible').evaluateAll(nodes=>nodes.map(e=>({label:e.getAttribute('aria-label')||e.textContent?.trim().slice(0,30),properties:getComputedStyle(e).transitionProperty})));
  const missing=buttons.filter(b=>!b.properties.includes('scale'));
  assert.equal(missing.length,0,'all visible enabled buttons use animated scale: '+JSON.stringify(missing));
  console.log('real app',await page.evaluate(()=>motionEvents.filter(e=>String(e.name).startsWith('hmo24')).length),'animationstarts',buttons.length,'buttons',page.viewportSize().width);
};
(async()=>{
 for(const [browserType,options] of [[chromium,{channel:'chrome'}],...(process.env.HMO_WEBKIT==='1'?[[webkit,{}]]:[])]){
  const browser=await browserType.launch(options);
  try{
   if(process.env.HMO_REVEAL){
    const {checkReveal}=await import('./visible35.mjs');
    await checkReveal(browser,setup,nav,process.env.HMO_REVEAL);
    continue;
   }
   for(const width of [390,1280]){
    const context=await browser.newContext({viewport:{width,height:width===390?844:900},serviceWorkers:'block',reducedMotion:'no-preference',hasTouch:width===390,locale:'en-US'});
    const page=await context.newPage();const errors=[];page.on('pageerror',e=>errors.push(e.message));
    await setup(page);await check(page);assert.deepEqual(errors,[]);await context.close();
   }
   for(const flags of [{reduced:true},{off:true}]){
    const c=await browser.newContext({viewport:{width:390,height:844},serviceWorkers:'block'});
    const page=await c.newPage();await setup(page,flags);await nav(page,'discover');
    assert.equal(await currentName(page),'none','reduced motion disables screen motion');
    const card=visibleScreen(page).locator('.discovery69 .ab23').first();
    await card.waitFor();
    assert.equal(await card.evaluate(e=>getComputedStyle(e).animationName),'none','no card animation when disabled');
    await nav(page,'catalog');await page.locator('.add65:visible').first().click();const modal=page.locator('dialog.create65[open]');await modal.waitFor();await page.keyboard.press('Escape');await modal.waitFor({state:'hidden'});
    console.log('real app accessibility',flags);await c.close();
   }
   const c=await browser.newContext({viewport:{width:390,height:844},serviceWorkers:'block'});
   const page=await c.newPage();await setup(page,{guest:true});const trigger=page.locator('.hero button').first();await trigger.click();const auth=page.locator('form[role=dialog]');await auth.waitFor();assert.match(await auth.evaluate(e=>getComputedStyle(e).animationName),/hmo24-modal-in/);await page.waitForTimeout(300);await auth.getByRole('button',{name:'close',exact:true}).click();
   assert.equal(await auth.getAttribute('data-motion-closing'),'');await auth.waitFor({state:'hidden'});assert.equal(await trigger.evaluate(e=>document.activeElement===e),true,'auth focus restoration');
   await c.close();
  }finally{await browser.close();}
 }
})().catch(e=>{console.error(e);process.exit(1)});
