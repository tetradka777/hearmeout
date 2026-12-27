// Real local screens, synthetic data only. The old ranking endpoint is a trap:
 // if accidentally requested, it returns an unapproved artist.
import {chromium,webkit} from 'playwright';
import assert from 'node:assert/strict';
import {mkdir} from 'node:fs/promises';
await mkdir('hmo33-qa',{recursive:true});
const origin=process.env.HMO_TEST_URL||'http://127.0.0.1:3138';
assert.equal(new URL(origin).hostname,'127.0.0.1');
const expected=['Miley','waterproof goldstar','earfzilla','Tiffany Day','Pittkiid','ONDA ANDAR','campthehills','the sound chalk makes','ear','Feng','Аудиовирусы','Veronica Everheart','Платина','Jim Legxacy','Sir Soylok','cardinparis','Oxis','daine','Bassvictim','Chrome Is Everything','people.','if i was a pony','saesh','Babe Dylan','The Avalanches','Frost Children','underscores'];
const me={id:'qa-editorial',name:'Casey',handle:'qa_editorial',avatarUrl:null,stats:{ratings:7,avg:4.2,reviews:2},genres:[{g:'Rock',pct:100}],top4Albums:[],minutesToday:32,joinedAt:'2026-01-01',nowPlaying:null,friends:[],connections:{spotify:false,appleMusic:false},language:'en',region:'US',regionAuto:false,hasPassword:true,design:'cream-pop',mode:'dark',palette:'bloom',tickerEnabled:false,motionEnabled:false,timeFormat:'24',weekStart:'mon',ratingsVisible:true,publicReviews:true,shareLive:true,isOpenProfile:true,pinnedAlbums:null,tzOffset:0,discoverable:true,notifyReleasesMine:false,notifyReleasesPopular:false,playsCount:500};
const emptyFeed={hero:null,events:[],recentAlbumIds:[],disagreements:[],trending:[],friendRepeats:[]};
for(const [kind,opts] of [[chromium,{channel:'chrome'}],[webkit,{}]]){
 const b=await kind.launch(opts);
 try{
 for(const [width,height] of [[320,740],[390,844],[1280,900]]){
 const c=await b.newContext({viewport:{width,height},serviceWorkers:'block',reducedMotion:'reduce',locale:'en-US',hasTouch:width<600});
 const p=await c.newPage();const calls=[],errors=[];p.on('pageerror',e=>{errors.push(e.message);console.log('PAGE_ERROR',e.message)});
 await p.route('**/*',r=>new URL(r.request().url()).origin!==origin||r.request().resourceType()==='media'?r.abort():r.continue());
 await p.route('**/api/**',r=>{const u=new URL(r.request().url()),path=u.pathname;calls.push(path);let d;
 if(path==='/api/me')d=me;
 else if(path==='/api/rising')d={pinned:[],rising:[{name:'UNAPPROVED AUTO ARTIST',photo:null,fans:500,growth:91}]};
 else if(path==='/api/feed')d=emptyFeed;
 else if(path==='/api/friends/requests')d={incoming:[],outgoing:[]};
 else if(path==='/api/notifications')d={items:[],unread:0};
 else if(path==='/api/recap')d={topAlbum:null,topArtists:[],topAlbums:[],topSongs:[],topGenres:[],minutes:0,uniqueArtists:0,trackCount:0,newArtists:0,avgScore:0,awards:[],range:{start:'2026-12-14',end:'2026-12-20'},daily:[]};
 else if(['/api/loved','/api/later','/api/shelf'].includes(path))d={items:[],item:null,total:0,next:null};
 else if(path==='/api/reviews/recent')d={reviews:[],next:null};
 else if(path==='/api/spotify/covers'||path==='/api/deezer/artist-photos')d={};
 else if(path==='/api/charts/albums')d=[];
 else if(path==='/api/charts/more')d={albums:[],next:null};
 else if(path==='/api/fanclubs')d={mine:[],suggested:[],next:null};
 else if(path==='/api/concerts'||path.startsWith('/api/artist/')&&path.endsWith('/concerts'))d={configured:true,items:[]};
 else if(path.startsWith('/api/spotify/artist/'))d={name:'underscores',photo:null,genres:['rock'],releasedAlbums:[]};
 else if(path.endsWith('/top-fan'))d={topFan:null,fans:[]};
 else if(path.endsWith('/top-tracks'))d={tracks:[]};
 else if(path.endsWith('/follow'))d={following:false};
 else if(path.endsWith('/reviews'))d={reviews:[],next:null};
 else if(path==='/api/profile-soundtrack')d={track:null};
 else if(path==='/api/album-swaps')d={swaps:[]};
 else if(path==='/api/match/discover')d={people:[]};
 else if(['/api/ratings/mine','/api/albums/summary','/api/groups','/api/rate-queue','/api/recommendations','/api/concert-attendance','/api/reminders'].includes(path))d=[];
 return r.fulfill(d===undefined?{status:404,json:{}}:{json:d});});
 await p.addInitScript(()=>localStorage.setItem('hmo.autoplay','off'));
 await p.goto(origin,{waitUntil:'domcontentloaded',timeout:120000});
 await p.locator('.rd[data-view=catalog]').waitFor({timeout:30000});await p.locator('.gate14-overlay').waitFor({state:'hidden',timeout:30000});
 const check=async route=>{
  const section=p.locator('.shell59screen:not([hidden]) section[aria-label="lesser-known artists"]');
  for(let i=0;i<15 && !(await section.count());i++){await p.evaluate(()=>window.scrollTo(0,document.documentElement.scrollHeight));await p.waitForTimeout(120);}
  await section.waitFor({timeout:10000});
  assert.equal(await section.locator('.dc22,.dct').count(),0,'no moving or repeated artist strips');
  const rows=section.locator('ol.editorial33List > li');
  const names=()=>rows.locator('.editorial33Name').allTextContents();
  assert.deepEqual(await names(),expected.slice(0,6));
  if(route==='discover')await section.screenshot({path:'hmo33-qa/'+kind.name()+'-'+width+'.png'});
  const toggle=section.getByRole('button',{name:'show all 27'});
  assert.equal(await toggle.getAttribute('aria-expanded'),'false');
  await toggle.click();assert.deepEqual(await names(),expected,'editorial order and every unique artist');
  assert.deepEqual(await rows.locator('.editorial33Place').allTextContents(),expected.map((_,i)=>String(i+1)));
  const geometry=await section.evaluate(e=>({overflow:e.scrollWidth-e.clientWidth,rows:[...e.querySelectorAll('li')].map(li=>{const b=li.querySelector('button').getBoundingClientRect();return b.height})}));
  assert.ok(geometry.overflow<=1,'no overflow');assert.ok(geometry.rows.every(h=>h>=44),'full-row touch targets');
  await section.getByRole('button',{name:'show less'}).click();assert.deepEqual(await names(),expected.slice(0,6));
  const namesAfter=await names();
  assert.equal(await section.getByText('UNAPPROVED AUTO ARTIST').count(),0);
  assert.equal(calls.filter(a=>a==='/api/rising').length,0,'no automatic ranking network request');
  console.log('PASS',kind.name(),width,route,namesAfter.length);
 };
 await check('home'); await p.locator('button[aria-label=search]:visible').first().click();await p.locator('.rd[data-view=discover]').waitFor();await check('discover');
 await p.locator('.shell59screen:not([hidden]) .editorial33More').click(); await p.locator('.shell59screen:not([hidden]) .editorial33Row').last().click(); await p.locator('.rd[data-view=artist]').waitFor(); assert.equal(await p.evaluate(()=>history.state.artistId),'7HfUJxeVTgrvhk0eWHFzV7','exact editorial artist opens');

 assert.deepEqual(errors,[]);await c.close();
 }
 }finally{await b.close()}
}
