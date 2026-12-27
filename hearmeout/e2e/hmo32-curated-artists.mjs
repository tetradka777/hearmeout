// Real local screens, synthetic data only. The old ranking endpoint is a trap:
 // if accidentally requested, it returns an unapproved artist.
import {chromium,webkit} from 'playwright';
import assert from 'node:assert/strict';
const origin=process.env.HMO_TEST_URL||'http://127.0.0.1:3138';
assert.equal(new URL(origin).hostname,'127.0.0.1');
const expected=['Miley','waterproof goldstar','earfzilla','Tiffany Day','Pittkiid','ONDA ANDAR','campthehills','the sound chalk makes','ear','Feng','Аудиовирусы','Veronica Everheart','Платина','Jim Legxacy'];
const me={id:'qa-editorial',name:'Casey',handle:'qa_editorial',avatarUrl:null,stats:{ratings:7,avg:4.2,reviews:2},genres:[{g:'Rock',pct:100}],top4Albums:[],minutesToday:32,joinedAt:'2026-01-01',nowPlaying:null,friends:[],connections:{spotify:false,appleMusic:false},language:'en',region:'US',regionAuto:false,hasPassword:true,design:'cream-pop',mode:'dark',palette:'bloom',tickerEnabled:false,motionEnabled:false,timeFormat:'24',weekStart:'mon',ratingsVisible:true,publicReviews:true,shareLive:true,isOpenProfile:true,pinnedAlbums:null,tzOffset:0,discoverable:true,notifyReleasesMine:false,notifyReleasesPopular:false,playsCount:500};
const emptyFeed={hero:null,events:[],recentAlbumIds:[],disagreements:[],trending:[],friendRepeats:[]};
for(const [kind,opts] of [[chromium,{channel:'chrome'}],[webkit,{}]]){
 const b=await kind.launch(opts);
 try{
 const c=await b.newContext({viewport:{width:390,height:844},serviceWorkers:'block',reducedMotion:'reduce',locale:'en-US',hasTouch:true});
 const p=await c.newPage();const calls=[],errors=[];p.on('pageerror',e=>errors.push(e.message));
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
 else if(path==='/api/concerts')d={configured:true,items:[]};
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
  const names=await section.locator('button.dcn:not([aria-hidden=true]) > span:last-of-type').allTextContents();
  assert.equal(names.length,expected.length);
  assert.deepEqual([...names].sort(),[...expected].sort());
  assert.equal((await section.locator('button.dcn[aria-hidden=true]').count()),expected.length);
  assert.equal(await section.getByText('UNAPPROVED AUTO ARTIST').count(),0);
  assert.equal(calls.filter(a=>a==='/api/rising').length,0,'no automatic ranking network request');
  console.log('PASS',kind.name(),route,names.length);
 };
 await p.locator('.tabbar button').nth(2).click();await p.locator('.rd[data-view=discover]').waitFor();await check('discover');
 await p.locator('.tabbar button').first().click();await p.locator('.rd[data-view=catalog]').waitFor();await check('home');
 assert.deepEqual(errors,[]);await c.close();
 }finally{await b.close()}
}
