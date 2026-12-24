// Verifies the two-phase account bootstrap on a loopback production build.
// All account records, requests and credentials are synthetic.
import {chromium,webkit} from 'playwright';
import assert from 'node:assert/strict';
const origin=process.env.HMO_TEST_URL||'http://127.0.0.1:3136';
assert.equal(new URL(origin).hostname,'127.0.0.1');
const full={id:'qa-bootstrap-owner',name:'Casey',handle:'qa_bootstrap',avatarUrl:null,stats:{ratings:7,avg:4.2,reviews:2},genres:[{g:'Rock',pct:100}],top4Albums:[],minutesToday:32,joinedAt:'2026-01-01',nowPlaying:null,friends:[],connections:{spotify:false,appleMusic:false},language:'en',region:'US',regionAuto:false,hasPassword:true,design:'cream-pop',mode:'dark',palette:'bloom',tickerEnabled:false,motionEnabled:true,timeFormat:'24',weekStart:'mon',ratingsVisible:true,publicReviews:true,shareLive:true,isOpenProfile:true,pinnedAlbums:null,tzOffset:0,discoverable:true,notifyReleasesMine:false,notifyReleasesPopular:false,playsCount:500,email:'qa@example.invalid'};
const partial={...full,stats:{ratings:0,avg:0,reviews:0},genres:[],minutesToday:0,email:null,profileDetailsStatus:'loading'};
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
async function exercise(browser, revoked){
 const p=await browser.newPage({viewport:{width:390,height:844},serviceWorkers:'block',reducedMotion:'no-preference',locale:'en-US'});
 let complete=false,boot=0,detail=0;const errors=[];
 p.on('pageerror',e=>errors.push(e.message));
 await p.route('**/*',r=>new URL(r.request().url()).origin!==origin||r.request().resourceType()==='media'?r.abort():r.continue());
 await p.route('**/api/**',async r=>{
  const u=new URL(r.request().url()),path=u.pathname;
  if(path==='/api/me'&&r.request().method()==='GET'){
   if(u.searchParams.get('bootstrap')==='1'){boot++;return r.fulfill({json:partial});}
   detail++;await sleep(2500);complete=true;return r.fulfill(revoked?{status:401,json:{error:'not_registered'}}:{json:full}).catch(()=>{});
  }
  if(path==='/api/me')return r.fulfill({json:{ok:true}});
  if(path==='/api/feed')return r.fulfill({json:{hero:null,events:[],recentAlbumIds:[],disagreements:[],trending:[],friendRepeats:[]}});
  if(path==='/api/friends/requests')return r.fulfill({json:{incoming:[],outgoing:[]}});
  if(path==='/api/notifications')return r.fulfill({json:{items:[],unread:0}});
  if(path==='/api/loved'||path==='/api/later'||path==='/api/shelf')return r.fulfill({json:{items:[],item:null,total:0}});
  if(path==='/api/spotify/covers')return r.fulfill({json:{}});
  if(path==='/api/reviews/recent')return r.fulfill({json:{reviews:[],next:null}});
  if(path==='/api/ratings/mine'||path==='/api/albums/summary'||path==='/api/groups'||path==='/api/rate-queue'||path==='/api/recommendations')return r.fulfill({json:[]});
  return r.fulfill({status:404,json:{}});
 });
 await p.addInitScript(()=>localStorage.setItem('hmo.autoplay','off'));
 await p.goto(origin,{waitUntil:'domcontentloaded'});
 await p.locator('.rd[data-view=catalog]').waitFor();await p.locator('.gate14-overlay').waitFor({state:'hidden'});
 assert.equal(boot,1);assert.equal(complete,false,'app is usable before full details return');
 if(revoked){
  await p.locator('.auth81 .hero').waitFor({timeout:15000});
  assert.equal(await p.locator('.rd[data-view]').count(),0,'revoked session closes account shell');
 }else{
  await p.locator('.tabbar button').nth(3).click();await p.locator('.rd[data-view=profile]').waitFor();
  await p.locator('.tools65 button:visible').last().click();await p.locator('.rd[data-view=settings]').waitFor();
  await p.locator('.shell59screen:not([hidden]) [role=tab]').nth(2).click();
  await p.getByText('qa@example.invalid',{exact:true}).waitFor({timeout:15000});
  assert.equal(complete,true,'deferred details merged into UI');
 }
 assert(detail>=1);assert.deepEqual(errors,[]);await p.close();
 console.log('PASS',revoked?'revoked deferred session':'deferred email merged');
}
for(const [type,opts] of [[chromium,{channel:'chrome'}],...(process.env.HMO_WEBKIT==='1'?[[webkit,{}]]:[])]){
 const browser=await type.launch(opts);try{await exercise(browser,false);await exercise(browser,true);}finally{await browser.close()}
}
