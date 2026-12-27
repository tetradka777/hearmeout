// Real application, mock-only. No music, user records, or external traffic.
import {chromium,webkit} from 'playwright';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
const origin=process.env.HMO_TEST_URL||'http://127.0.0.1:3138';
assert.equal(new URL(origin).hostname,'127.0.0.1');
const img=await readFile(new URL('../public/hmo-loop.png',import.meta.url));
const me={id:'qa-motion30',name:'Casey',handle:'qa_motion30',avatarUrl:null,stats:{ratings:7,avg:4.2,reviews:2},genres:[{g:'Rock',pct:100}],top4Albums:[],minutesToday:32,joinedAt:'2026-01-01',nowPlaying:null,friends:[],connections:{spotify:false,appleMusic:false},language:'en',region:'US',regionAuto:false,hasPassword:true,design:'cream-pop',mode:'dark',palette:'bloom',tickerEnabled:false,motionEnabled:true,timeFormat:'24',weekStart:'mon',ratingsVisible:true,publicReviews:true,shareLive:true,isOpenProfile:true,pinnedAlbums:null,tzOffset:0,discoverable:true,notifyReleasesMine:false,notifyReleasesPopular:false,playsCount:500};
const art='/hmo30-art.png';
const recap={topAlbum:{albumId:'ok-computer',cover:art,plays:20},topAlbums:[{albumId:'ok-computer',title:'Demo Album',artist:'Demo Artist',cover:art,plays:20}],topArtists:[{name:'Demo Artist',id:'a'.repeat(22),cover:art,plays:10}],topSongs:[{title:'Synthetic Track',artist:'Demo Artist',albumId:'ok-computer',cover:art,plays:20}],topGenres:[{genre:'rock',pct:100}],minutes:5200,uniqueArtists:12,trackCount:280,newArtists:6,avgScore:4.2,awards:[],range:{start:'2026-12-14',end:'2026-12-20'},daily:[2,12,30,7,30,2,8]};
const cases=[{reducedMotion:'no-preference',off:false},{reducedMotion:'reduce',off:false},{reducedMotion:'no-preference',off:true}];
for(const [kind,opts] of [[chromium,{channel:'chrome'}],...(process.env.HMO_WEBKIT==='1'?[[webkit,{}]]:[])]){
 const browser=await kind.launch(opts);
 try{
 for(const flags of cases){
 const c=await browser.newContext({viewport:{width:390,height:844},serviceWorkers:'block',reducedMotion:flags.reducedMotion,locale:'en-US',hasTouch:true});
 const p=await c.newPage();const errors=[];p.on('pageerror',e=>errors.push(e.message));
 let unblock;const delayed=new Promise(r=>unblock=r);let requests=0;
 await p.route('**/*',r=>new URL(r.request().url()).origin!==origin||r.request().resourceType()==='media'?r.abort():r.continue());
 await p.route('**/hmo30-art.png*',async r=>{requests++;await delayed;try{await r.fulfill({contentType:'image/png',body:img})}catch{}});
 await p.route('**/api/**',r=>{const u=new URL(r.request().url()),path=u.pathname;
 let data;
 if(path==='/api/me')data={...me,motionEnabled:!flags.off};
 else if(path==='/api/recap')data=recap;
 else if(path==='/api/feed')data={hero:null,events:[],recentAlbumIds:[],disagreements:[],trending:[],friendRepeats:[]};
 else if(path==='/api/friends/requests')data={incoming:[],outgoing:[]};
 else if(path==='/api/notifications')data={items:[],unread:0};
 else if(['/api/loved','/api/later','/api/shelf'].includes(path))data={items:[],item:null,total:0,next:null};
 else if(path==='/api/reviews/recent')data={reviews:[],next:null};
 else if(path==='/api/spotify/covers')data={};
 else if(path==='/api/concerts')data={configured:true,items:[]};
 else if(path==='/api/profile-soundtrack')data={track:null};
 else if(path==='/api/album-swaps')data={swaps:[]};
 else if(['/api/ratings/mine','/api/albums/summary','/api/groups','/api/concert-attendance','/api/reminders','/api/recommendations'].includes(path))data=[];
 else if(path==='/api/rate-queue')data=[{albumId:'ok-computer',plays:20,minutes:120}];
 else if(path==='/api/social')data={items:{}};
 return r.fulfill(data===undefined?{status:404,json:{}}:{json:data});});
 await p.addInitScript(()=>{localStorage.setItem('hmo.autoplay','off');globalThis.hmo30={samples:[],fades:[]};
 const animate=Element.prototype.animate;Element.prototype.animate=function(...args){const result=animate.apply(this,args);queueMicrotask(()=>{if(result.id==='hmo30-art-ready')hmo30.fades.push({cls:this.className,children:this.childElementCount,hidden:!!this.closest('[hidden],[inert]'),at:performance.now()})});return result};
 let stop=false;function sample(){const gate=document.querySelector('.gate14-content');const shell=document.querySelector('.shell59screen:not([hidden])');const card=document.querySelector('button.recap25');if(gate&&shell){const inert=gate.hasAttribute('inert');for(const [key,el] of [['shell',shell],['recap',card]])if(el&&!hmo30.samples.some(s=>s.key===key&&s.inert===inert)){const s=getComputedStyle(el);hmo30.samples.push({key,inert,name:s.animationName,state:s.animationPlayState,at:performance.now()})} if(!inert&&card)stop=true;}if(!stop)requestAnimationFrame(sample)}requestAnimationFrame(sample);
 });
 await p.goto(origin,{waitUntil:'domcontentloaded',timeout:120000});
 await p.locator('.rd[data-view=catalog]').waitFor({timeout:30000});
 await p.locator('.gate14-overlay').waitFor({state:'hidden',timeout:30000});
 await p.locator('button.recap25').waitFor({timeout:10000});
 await p.waitForTimeout(600);
 const before=await p.evaluate(()=>hmo30.samples);
 console.log('GATE',kind.name(),JSON.stringify(flags),JSON.stringify(before));
 if(flags.reducedMotion==='no-preference'&&!flags.off){
  const gateStates=before.filter(s=>s.inert);
  assert.ok(gateStates.some(s=>s.key==='shell'&&s.state==='paused'),'initial route must not finish behind the launch overlay');
  const recapBefore=gateStates.find(s=>s.key==='recap');
  if(recapBefore)assert.equal(recapBefore.state,'paused','recap entrance waits until launch overlay clears');
 }else assert.ok(!before.filter(s=>!s.inert).some(s=>s.name!=='none'&&s.name.includes('hmo30')),'reduced or disabled motion');
 assert.ok(requests>0,'delayed art was requested');unblock();
 if(flags.reducedMotion==='no-preference'&&!flags.off){
  await p.waitForFunction(()=>hmo30.fades.some(f=>String(f.cls).includes('cov')),null,{timeout:5000});
  assert.equal(await p.locator('button.recap25 .cov').first().evaluate(e=>e.getAnimations().some(a=>a.id==='hmo30-art-ready')),true,'late artwork fades independently');
 }else {await p.waitForTimeout(600);assert.equal(await p.evaluate(()=>hmo30.fades.length),0,'never fade art when motion is disabled');}
 await p.waitForTimeout(450);
 const result=await p.locator('button.recap25 .cov').first().evaluate(e=>({opacity:getComputedStyle(e).opacity,image:getComputedStyle(e).backgroundImage}));
 assert.equal(result.opacity,'1');assert.ok(result.image.includes('hmo30-art.png'));
 assert.deepEqual(errors,[]);
 console.log('PASS',kind.name(),JSON.stringify(flags),JSON.stringify(await p.evaluate(()=>hmo30.fades)));
 await c.close();
 }
 }finally{await browser.close()}
}
