// Real user clicks and deliberately delayed synthetic data. Never touches
// an account, provider, or playable audio on the internet.
import {chromium,webkit} from 'playwright';
import assert from 'node:assert/strict';
const origin=process.env.HMO_TEST_URL||'http://127.0.0.1:3135';
assert.equal(new URL(origin).hostname,'127.0.0.1');
const strict=process.env.HMO_EXPECT_NEW==='1';
const me={id:'qa-motion-click',name:'Casey',handle:'qa_motion',avatarUrl:null,stats:{ratings:7,avg:4.2,reviews:2},genres:[{g:'Rock',pct:100}],top4Albums:[],minutesToday:32,joinedAt:'2026-01-01',nowPlaying:null,friends:[],connections:{spotify:false,appleMusic:false},language:'en',region:'US',regionAuto:false,hasPassword:true,design:'cream-pop',mode:'dark',palette:'bloom',tickerEnabled:false,motionEnabled:true,timeFormat:'24',weekStart:'mon',ratingsVisible:true,publicReviews:true,shareLive:true,isOpenProfile:true,pinnedAlbums:null,tzOffset:0,discoverable:true,notifyReleasesMine:false,notifyReleasesPopular:false,playsCount:500};
const artistId='a'.repeat(22), cover='/hmo-loop.png';
const concert={id:'qa-concert',name:'Synthetic Concert',date:'2027-01-15',endDate:null,time:null,kind:'concert',venue:'Test Hall',city:'Test City',country:'US',url:null,image:null,lineup:['Test Artist'],artist:'Test Artist',artistId,group:'yours',photo:cover};
const festival={...concert,id:'qa-festival',kind:'festival',name:'Synthetic Festival',lineup:['Test Artist','Other Artist']};
const recap={topAlbum:{albumId:'ok-computer',cover,plays:20},topAlbums:[{albumId:'ok-computer',title:'OK Computer',artist:'Radiohead',cover,plays:20}],topArtists:[{name:'Radiohead',id:artistId,cover,plays:10}],topSongs:[{title:'Synthetic Track',artist:'Test Artist',albumId:'ok-computer',cover,plays:20}],topGenres:[{genre:'rock',pct:100}],minutes:5200,uniqueArtists:12,trackCount:280,newArtists:6,avgScore:4.2,awards:[],range:{start:'2026-12-14',end:'2026-12-20'},daily:[2,12,30,7,30,2,8]};
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
function api(u){
 const p=u.pathname;
 if(p==='/api/me')return me;
 if(p==='/api/feed')return {hero:null,events:[],recentAlbumIds:['ok-computer'],disagreements:[],trending:[],friendRepeats:[]};
 if(p==='/api/recap')return recap;
 if(p==='/api/friends/requests')return {incoming:[],outgoing:[]};
 if(p==='/api/notifications')return {items:[],unread:0};
 if(['/api/loved','/api/later','/api/shelf'].includes(p))return {items:[],item:null,total:0,next:null};
 if(p==='/api/reviews/recent')return {reviews:[],next:null};
 if(p==='/api/spotify/covers')return {'ok-computer':cover};
 if(p==='/api/concerts')return u.searchParams.has('eventId')?{configured:true,event:festival}:{configured:true,items:u.searchParams.has('q')?[concert]:[concert,festival]};
 if(p.includes('/concerts')&&p.startsWith('/api/artist/'))return {configured:true,items:[concert,festival]};
 if(p==='/api/spotify/resolve-artist')return {id:artistId};
 if(p.startsWith('/api/spotify/artist/'))return {name:'Test Artist',photo:cover,genres:['rock'],releasedAlbums:[]};
 if(p.endsWith('/top-fan'))return {topFan:null,fans:[]};
 if(p.endsWith('/top-tracks'))return {tracks:[]};
 if(p.endsWith('/follow'))return {following:false};
 if(p==='/api/profile-soundtrack')return {track:null};
 if(p==='/api/ratings/mine')return [{albumId:'ok-computer',stars:4.2,createdAt:'2026-12-15',review:null,tags:[],isPrivate:false,previousStars:null}];
 if(p==='/api/album-swaps')return {swaps:[]};
 if(['/api/albums/summary','/api/groups','/api/rate-queue','/api/recommendations','/api/concert-attendance','/api/reminders'].includes(p))return [];
 if(p==='/api/spotify/albums')return {albums:{}};
 if(p.startsWith('/api/albums/'))return p.endsWith('/reviews')?{reviews:[],next:null}:[];
 if(p==='/api/social')return {items:{}};
 return undefined;
}
async function setup(p,safe=false){
 await p.route('**/*',r=>new URL(r.request().url()).origin!==origin||r.request().resourceType()==='media'?r.abort():r.continue());
 await p.route('**/api/**',async r=>{
  const u=new URL(r.request().url());
  if(u.pathname.includes('preview'))return r.fulfill({status:404,json:{}});
  const data=api(u,r.request().method());
  const delayed=u.searchParams.has('q')||u.searchParams.has('eventId')||u.pathname.startsWith('/api/spotify/artist/');
  if(delayed)await sleep(600);
  return r.fulfill(data===undefined?{status:404,json:{}}:{json:data}).catch(()=>{});
 });
 await p.addInitScript(()=>{try{localStorage.setItem('hmo.autoplay','off')}catch{};globalThis.hmoEvents=[];const record=(el,name)=>globalThis.hmoEvents.push({name,tag:el.tagName,cls:typeof el.className==='string'?el.className:'svg',text:(el.textContent||'').trim().slice(0,200),time:performance.now()});document.addEventListener('animationstart',e=>record(e.target,e.animationName),true);const animate=Element.prototype.animate;Element.prototype.animate=function(...args){const result=animate.apply(this,args);queueMicrotask(()=>record(this,result.id||'waapi'));return result}});
 if(safe)await emulateInset(p);
 await p.goto(origin,{waitUntil:'domcontentloaded'});
 await p.locator('.rd[data-view=catalog]').waitFor({timeout:30000});
 await p.locator('.gate14-overlay').waitFor({state:'hidden',timeout:30000});
}
const visible=p=>p.locator('.shell59screen:not([hidden])');
async function action(p,label,fn,ready,match){
 await p.evaluate(()=>{globalThis.hmoEvents=[]});
 await fn();if(ready)await ready();await p.waitForTimeout(330);
 const events=await p.evaluate(()=>hmoEvents); if(strict)assert.ok(!events.some(e=>e.name==='hmo28-card'&&e.cls.includes('sk27card')),'loading placeholder must not use a committed-card entrance'); const relevant=events.filter(match??(x=>['DIV','SECTION','ARTICLE','MAIN','HEADER','H1','H2','FORM'].includes(x.tag)));
 const row={label,motion:relevant.length>0,events:relevant.slice(0,4).map(x=>[x.name,x.cls,x.text.slice(0,55)])};
 console.log(JSON.stringify(row));
 return row.motion;
}
// Simulate the space occupied by the iOS status bar in both engines.
// Only replace the environment value in the local test CSS, not layout rules.
async function emulateInset(p){
 const inset=59;
 await p.route('**/*.css*', async r=>{
   if(new URL(r.request().url()).origin!==origin)return r.abort();
   const response=await r.fetch();
   await r.fulfill({response,body:(await response.text()).replace(/env\(safe-area-inset-top[^)]*\)/g,inset+'px')});
 });
}
async function safeNavigation(p){
 const inset=59;
 await setup(p,true);
 const home=()=>p.locator('.rd[data-view=catalog]').waitFor();
 const guard=async selector=>{
   const button=p.locator(selector+':visible').first();
   await button.waitFor();
   await p.waitForTimeout(380);
   const box=await button.boundingBox();
   assert(box && box.y>=inset && box.y+box.height<=p.viewportSize().height,selector+' '+JSON.stringify(box));
   const x=box.x+box.width/2,y=box.y+box.height/2;
   assert(await button.evaluate((el,{x,y})=>el.contains(document.elementFromPoint(x,y)),{x,y}),selector+' covered');
   console.log(selector,box.y);
   await p.touchscreen.tap(x,y);
 };
 for(const selector of ['.recapNav29 .back47','.recapNav29 .ib']){
   await p.locator('button.recap25:visible').first().tap();
   await visible(p).locator('.rcp13').waitFor();
   await p.waitForTimeout(450);
   if(selector.endsWith('.ib')){
     await p.evaluate(()=>window.scrollTo(0,document.documentElement.scrollHeight));
     assert(await p.evaluate(()=>window.scrollY>100));
   }
   await guard(selector);await home();
 }
 await p.locator('button.recap25:visible').first().tap();
 await visible(p).locator('.rcp13 button.ln .cov').first().tap();
 await p.locator('.album15-rate:visible').tap();
 await guard('.rating15back');
 await p.locator('.album15-artist .arl:visible').tap();
 await p.locator('.rd[data-view=artist]').waitFor();
 await guard('.mobtop .back47');
 await p.locator('.rd[data-view=rate]').waitFor();
 await guard('.mobtop .back47');
 await guard('.recapNav29 .back47');await home();
 await p.locator('.tb15 button:visible').first().tap();
 await p.locator('.rd[data-view=notifications]').waitFor();
 await guard('.mobtop .back47');await home();
 await p.locator('.home51tabs button').nth(2).tap();
 await p.getByRole('button',{name:/Synthetic Festival/}).first().tap();
 await p.locator('.rd[data-view=festival]').waitFor();
 await guard('header button');await home();
 await p.locator('.add65:visible').first().tap();
 await p.locator('dialog.create65').getByRole('button',{name:/add a concert/i}).tap();
 await p.locator('.rd[data-view=concertAdd]').waitFor();
 await guard('header button');await home();
}
async function check(p){
 await setup(p);const missing=[];
 async function run(label,fn,ready,match){
  const has=await action(p,label,fn,ready,match);
  if(!has)missing.push(label);
 }
 const home=()=>p.locator('.rd[data-view=catalog]').waitFor();
 const back=async()=>{await p.goBack();await p.waitForTimeout(150)};
 const route=name=>p.locator('.rd[data-view='+name+']').waitFor();
 const tabs=p.locator('.home51tabs button');
 await run('home concerts section',()=>tabs.nth(2).click(),()=>p.getByRole('button',{name:/Synthetic Festival/}).first().waitFor());
 await run('festival detail with delayed data',()=>p.getByRole('button',{name:/Synthetic Festival/}).first().click(),()=>p.getByRole('heading',{name:'Synthetic Festival'}).waitFor(),e=>e.text.includes('Synthetic Festival')&&e.tag!=='BUTTON');
 await back();await home();await p.waitForTimeout(400);await tabs.first().click();
 await p.waitForTimeout(400);
 await run('weekly recap card',()=>p.locator('button.recap25:visible').first().click(),()=>p.locator('.rd[data-view=recap] .rcp13').waitFor(),e=>e.cls.includes('rcp13')||e.cls.includes('rsh13')||e.text.includes('Synthetic Track'));
 await run('album from recap',()=>p.locator('.rd[data-view=recap] button.ln .cov').first().tap(),()=>p.locator('.album15-hero').waitFor());
 await run('rate full screen',()=>p.locator('.album15-rate').click(),()=>p.locator('.rating15body').waitFor(),e=>e.cls.includes('rating15body')||e.cls.includes('rating15page')&&e.text.includes('OK Computer'));
 const slider=p.locator('.rating15score [role=slider]');await slider.focus();const beforeScore=await slider.getAttribute('aria-valuenow');
 await p.keyboard.press('ArrowRight');assert.notEqual(await slider.getAttribute('aria-valuenow'),beforeScore,'actual slider updates via keyboard');
 await run('review text reveals audience',()=>p.locator('.rating15review textarea').fill('Synthetic review'),()=>p.locator('.rating15audience').waitFor(),e=>e.cls.includes('rating15audience'));
 await run('review tags disclosure',()=>p.locator('.rating15tags summary').click(),()=>p.locator('.rating15tags[open]').waitFor(),e=>e.cls.includes('tagrow'));
 await p.locator('.rating15review textarea').fill('');
 await p.waitForTimeout(330);const disclosure=p.locator('.rating25audience-shell');if(strict){assert.equal(await disclosure.getAttribute('aria-hidden'),'true');assert.equal(await disclosure.getAttribute('inert'),'');assert((await disclosure.evaluate(e=>e.getBoundingClientRect().height))<=1,'review options retract without leaving space');}
 await run('back from rating',()=>p.locator('.rating15back').click(),()=>p.locator('.album15-hero').waitFor());
 await run('artist page from actual artist link',()=>p.locator('.album15-artist .arl').click(),()=>route('artist')); if(!(await p.evaluate(()=>hmoEvents.some(e=>e.cls.includes('arl')&&/press|activation/i.test(e.name)))))missing.push('artist custom link press');
 await p.locator('.artist51tabs').waitFor();const aTabs=p.locator('.artist51tabs button');const numArtist=await aTabs.count();
 for(let i=0;i<numArtist;i++)await run('artist tab '+i,()=>aTabs.nth(i).click(),()=>p.locator('.motion25-artist-panel').waitFor(),e=>e.cls.includes('motion25-artist-panel')||e.name.includes('content-ready'));
 await back();await back();await back();await home();
 await run('notifications via bell',()=>p.locator('.tb15 button:visible').first().click(),()=>route('notifications'));await back();await home();
 await run('profile via dock',()=>p.locator('.tabbar button').nth(3).click(),()=>route('profile'));
 const profileTabs=visible(p).getByRole('tab');const numProfile=await profileTabs.count();
 for(let i=1;i<numProfile;i++)await run('profile tab '+i,()=>profileTabs.nth(i).click(),()=>visible(p).locator('[role=tabpanel]').waitFor());
 await profileTabs.first().click();
 await run('settings via gear',()=>p.locator('.tools65 button:visible').last().click(),()=>route('settings'));
 const settingsTabs=visible(p).getByRole('tab');const numSettings=await settingsTabs.count();
 for(let i=1;i<numSettings;i++)await run('settings tab '+i,()=>settingsTabs.nth(i).click(),()=>visible(p).locator('[role=tabpanel]').waitFor());
 await back();await back();await home();
 await p.locator('.add65:visible').first().click();
 await p.locator('dialog.create65').getByRole('button',{name:/add a concert/i}).click();await route('concertAdd');
 const q=visible(p).locator('input[type=search]');
 await run('concert delayed search results',()=>q.fill('Synthetic Concert'),()=>visible(p).getByRole('button',{name:/Synthetic Concert/}).waitFor(),e=>e.text.includes('Synthetic Concert')&&/hmo|reveal|enter|motion/i.test(e.name));
 await run('concert selected details',()=>visible(p).getByRole('button',{name:/Synthetic Concert/}).click(),()=>visible(p).getByRole('heading',{name:'Synthetic Concert'}).waitFor(),e=>e.text.includes('Synthetic Concert')&&e.tag!=='BUTTON');
 await visible(p).getByRole('button',{name:'back'}).click();await q.waitFor();
 await run('manual concert form',()=>visible(p).getByRole('button',{name:/add a past or unlisted show manually/}).click(),()=>visible(p).locator('form').waitFor(),e=>e.tag==='FORM'||e.tag!=='BUTTON'&&e.text.includes('add a past or unlisted show manually'));
 await visible(p).getByRole('button',{name:'back'}).click();await visible(p).getByRole('button',{name:'back'}).click();await home();
 await run('year review opening',()=>p.locator('a.annual49tile:visible').click(),()=>p.locator('.annual49button').first().waitFor());
 await run('year review start',()=>p.locator('.annual49button').first().click(),()=>p.locator('.annual49chapter').waitFor(),e=>e.cls.includes('annual49chapter')||e.name.includes('annual'));
 for(let i=0;i<3;i++){const first=await p.locator('.annual49chapter').getAttribute('data-chapter');
   await run('year review chapter next '+i,()=>p.locator('button.annual49button').last().click(),()=>p.waitForFunction(old=>document.querySelector('.annual49chapter')?.getAttribute('data-chapter')!==old,first),e=>e.cls.includes('annual49chapter')||e.name.includes('annual'));}
 const previous=await p.locator('.annual49chapter').getAttribute('data-chapter');
 await run('year review chapter back',()=>p.keyboard.press('ArrowLeft'),()=>p.waitForFunction(old=>document.querySelector('.annual49chapter')?.getAttribute('data-chapter')!==old,previous),e=>e.cls.includes('annual49chapter')||e.name.includes('annual'));
 console.log('MISSING '+JSON.stringify(missing));if(strict)assert.deepEqual(missing,[]);
}
for(const [type,opts] of [[chromium,{channel:'chrome'}],...(process.env.HMO_WEBKIT==='1'?[[webkit,{}]]:[])]){
 const browser=await type.launch(opts);try{
 const p=await browser.newPage({viewport:{width:390,height:844},serviceWorkers:'block',reducedMotion:'no-preference',hasTouch:true,locale:'en-US'});p.setDefaultTimeout(18000);
 const errors=[];p.on('pageerror',e=>{errors.push(e.message);console.log('PAGE_ERROR '+e.message)});
 if(process.env.HMO_SAFE_AREA==='1')await safeNavigation(p);else await check(p);if(strict)assert.deepEqual(errors,[]);
 }finally{await browser.close()}
}
