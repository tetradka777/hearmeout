// Mock-only browser verification. Blocks all non-local requests and real writes.
import {chromium} from 'playwright';
import assert from 'node:assert/strict';
import {mkdir} from 'node:fs/promises';
const origin=process.env.HMO_TEST_URL||'http://127.0.0.1:3137';
assert.equal(new URL(origin).hostname,'127.0.0.1');
const me={id:'qa-hmo27',name:'Casey',handle:'qa_hmo27',avatarUrl:null,stats:{ratings:7,avg:4.2,reviews:2},genres:[{g:'Rock',pct:100}],top4Albums:[],minutesToday:32,joinedAt:'2026-01-01',nowPlaying:null,friends:[],connections:{spotify:false,appleMusic:false},language:'en',region:'US',regionAuto:false,hasPassword:true,design:'cream-pop',mode:'dark',palette:'bloom',tickerEnabled:false,motionEnabled:true,timeFormat:'24',weekStart:'mon',ratingsVisible:true,publicReviews:true,shareLive:true,isOpenProfile:true,pinnedAlbums:null,tzOffset:0,discoverable:true,notifyReleasesMine:false,notifyReleasesPopular:false,playsCount:500};
const queue=['ok-computer','abbey-road','thriller','dark-side','rumours','blonde','graduation','currents'].map((albumId,i)=>({albumId,plays:32-i*2,minutes:120-i*7}));
const cover='/hmo-loop.png';
const recap={topAlbum:{albumId:'abbey-road',cover:'/icons/icon-192.png',plays:52},topAlbums:[{albumId:'abbey-road',title:'Abbey Road',artist:'The Beatles',cover:'/icons/icon-192.png',plays:52}],topArtists:[{name:'Radiohead',id:'a'.repeat(22),cover,plays:10}],topSongs:[{title:'Synthetic Track',artist:'Radiohead',albumId:'ok-computer',cover,plays:20}],topGenres:[{genre:'rock',pct:100}],minutes:5200,uniqueArtists:12,trackCount:280,newArtists:6,avgScore:4.2,awards:[],range:{start:'2026-12-14',end:'2026-12-20'},daily:[2,12,30,7,30,2,8]};
const event=(albumId,i)=>({type:'first_play',user:{id:'qa-friend',name:'Demo friend',avatarUrl:null},albumId,trackTitle:'Synthetic track '+i,artist:'Demo artist',cover,at:new Date().toISOString()});
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const b=await chromium.launch({channel:'chrome'});
await mkdir('hmo27-qa',{recursive:true});
try {
 for(const [w,h] of [[320,740],[390,844],[1280,900]]){
  const c=await b.newContext({viewport:{width:w,height:h},serviceWorkers:'block',reducedMotion:'reduce',locale:'en-US',hasTouch:w<600});const p=await c.newPage();
  const calls=[],errors=[],rated=[];let reject=true;
  p.on('pageerror',e=>errors.push(e.message));
  await p.route('**/*',r=>new URL(r.request().url()).origin===origin&&r.request().resourceType()!=='media'?r.continue():r.abort());
  await p.route('**/api/**',async r=>{
    const u=new URL(r.request().url()),path=u.pathname;calls.push({path,method:r.request().method(),at:Date.now()});let json,delay=50,status=200;
    if(path==='/api/me'){json=me;delay=u.searchParams.has('bootstrap')?150:1200}
    else if(path==='/api/ratings' && r.request().method()==='POST'){
      const d=r.request().postDataJSON();if(reject){reject=false;status=503;json={error:'simulated'};}else {rated.push({albumId:d.albumId,stars:d.stars,review:null,tags:[],createdAt:new Date().toISOString(),isPrivate:false,previousStars:null});json={ok:true};}
    }
    else if(path==='/api/ratings/mine'){json=rated;delay=100}
    else if(path==='/api/rate-queue'){json=queue;delay=900}
    else if(path==='/api/recap'){json=recap;delay=700}
    else if(path==='/api/feed'){json={hero:null,events:[event('ok-computer',1),event('abbey-road',2)],recentAlbumIds:[],disagreements:[],trending:[],friendRepeats:[]};delay=1600}
    else if(path==='/api/friends/requests')json={incoming:[],outgoing:[]};
    else if(path==='/api/notifications')json={items:[],unread:0};
    else if(['/api/loved','/api/later','/api/shelf'].includes(path))json={items:[],item:null,total:0,next:null};
    else if(path==='/api/reviews/recent')json={reviews:[],next:null};
    else if(path==='/api/spotify/covers')json=Object.fromEntries(queue.map(q=>[q.albumId,cover]));
    else if(path==='/api/spotify/albums')json={albums:{}};
    else if(path==='/api/concerts')json={configured:true,items:[]};
    else if(path==='/api/profile-soundtrack')json={track:null};
    else if(path==='/api/album-swaps')json={swaps:[]};
    else if(['/api/albums/summary','/api/groups','/api/recommendations','/api/concert-attendance','/api/reminders'].includes(path))json=[];
    else if(path==='/api/social')json={items:{}};
    else {status=404;json={};}
    await sleep(delay);try{await r.fulfill({status,json})}catch{}
  });
  await p.addInitScript(()=>{localStorage.setItem('hmo.autoplay','off')});
  const started=Date.now();await p.goto(origin,{waitUntil:'domcontentloaded',timeout:120000});
  await p.locator('.rd[data-view=catalog]').waitFor({timeout:120000});
  await p.locator('.gate14-overlay').waitFor({state:'hidden',timeout:120000});
  const usable=Date.now()-started;
  const before=calls.filter(x=>x.at-started<=usable).map(x=>x.path);
  const placeholder=p.locator('.feed61 .sk27card').first();let skeleton; const boxes=()=>p.evaluate(()=>Object.fromEntries([".home48highlights",".home29bento .recap25",".rq27teaser",".feed61"].map(sel=>{const el=document.querySelector(sel);const b=el?.getBoundingClientRect();return [sel,b?{y:b.y,h:b.height}:null]})));const initialBoxes=await boxes();
  if(await placeholder.count()){skeleton=await placeholder.boundingBox();}
  const card=p.locator('.feed61 .feed61card:not(.sk27card)').first();
  await card.waitFor({timeout:20000});const actual=await card.boundingBox();
  if(skeleton&&actual){assert.ok(Math.abs(skeleton.width-actual.width)<2,'feed width');assert.ok(Math.abs(skeleton.height-actual.height)<2,'feed height');assert.ok(Math.abs(skeleton.y-actual.y)<12,'feed placement');console.log('FEED_BOUNDS',w,JSON.stringify({skeleton,actual,initialBoxes,finalBoxes:await boxes()}));}
  await p.locator('button.rq27teaser').waitFor({timeout:20000}); await p.locator('button.rq27teaser').click();
  const dialog=p.locator('.rq27[role=dialog]');await dialog.waitFor();
  await dialog.locator('[data-queue-id=thriller]').click();
  const slider=dialog.getByRole('slider');await slider.focus();await p.keyboard.press('End');await p.keyboard.press('ArrowLeft');
  assert.equal(await slider.getAttribute('aria-valuenow'),'4.9');
  await dialog.getByRole('button',{name:'save & next'}).click();await dialog.getByRole('alert').waitFor({timeout:20000});
  assert.equal(await dialog.locator('[data-queue-id=thriller]').getAttribute('aria-expanded'),'true');
  await dialog.getByRole('button',{name:'save & next'}).click();
  await dialog.locator('[data-queue-id=thriller]').waitFor({state:'detached',timeout:20000});
  assert.equal(rated[0].albumId,'thriller');assert.equal(rated[0].stars,4.9);
  assert.equal(await dialog.locator('[data-queue-id=dark-side]').getAttribute('aria-expanded'),'true');
  // Skip advances, but never sends a rating. More reveals the remaining list.
  await dialog.getByRole('button',{name:'skip',exact:true}).click();
  await dialog.locator('[data-queue-id=dark-side]').waitFor({state:'detached'});
  assert.equal(rated.length,1);
  if(await dialog.locator('.rq27more').count())await dialog.locator('.rq27more').click();
  const overflow=await dialog.evaluate(e=>e.scrollWidth-e.clientWidth);
  assert.ok(overflow<=2,'queue horizontal overflow');
    await p.waitForTimeout(500);
  console.log('QUEUE_LAYOUT', w, JSON.stringify(await dialog.locator('.rq27item.is-selected').evaluate(el=>[el,el.querySelector('.rq27row'),el.querySelector('.rq27meta'),el.querySelector('.cov'),el.querySelector('.rq27editor'),el.querySelector('.rq27controls')].map(e=>{const s=getComputedStyle(e),b=e.getBoundingClientRect();return {class:e.className,display:s.display,columns:s.gridTemplateColumns,flexShrink:s.flexShrink,overflow:s.overflow,client:e.clientHeight,scroll:e.scrollHeight,box:{x:b.x,y:b.y,w:b.width,h:b.height}}}))));
    const activeGeometry=await dialog.locator('.rq27item.is-selected').evaluate(el=>({clipped:el.scrollHeight>el.clientHeight+1,layout:getComputedStyle(el.querySelector('.rq27row')).display,metaX:el.querySelector('.rq27meta').getBoundingClientRect().x,coverRight:el.querySelector('.cov').getBoundingClientRect().right}));
  assert.equal(activeGeometry.clipped,false,'selected row must not clip controls');assert.equal(activeGeometry.layout,'grid');assert.ok(activeGeometry.metaX>=activeGeometry.coverRight,'album details beside the cover');
  await p.screenshot({path:'hmo27-qa/queue-'+w+'.png'});
  await dialog.getByRole('button',{name:'done',exact:true}).click();
  await p.locator('button.recap25:visible').first().click();
  await p.locator('.rd[data-view=recap] .rcp13').waitFor({timeout:30000});
  await p.locator('.recap27backdrop .recap27art').waitFor();
  await p.waitForFunction(()=>document.querySelector('.recap27backdrop .recap27art')?.getAttribute('style')?.includes('/hmo-loop.png'),null,{timeout:20000});
  assert.ok(!(await p.locator('.recap27backdrop .recap27art').getAttribute('style')).includes('icon-192'));
  assert.ok(!(await p.locator('.rsh13:visible').getAttribute('style')||'').includes('--rc1'));
  await p.screenshot({path:'hmo27-qa/recap-'+w+'.png'});
  assert.deepEqual(errors,[]);
  console.log('PASS',JSON.stringify({w,h,usable,requestsBeforeUsable:before,ratings:rated,overflow}));
  await c.close();
 }
} finally {await b.close()}
