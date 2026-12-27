// Real local screens, synthetic data only. The old ranking endpoint is a trap:
 // if accidentally requested, it returns an unapproved artist.
import {chromium,webkit} from 'playwright';
import assert from 'node:assert/strict';
import {mkdir} from 'node:fs/promises';
await mkdir('../hmo36-qa',{recursive:true});
const origin=process.env.HMO_TEST_URL||'http://127.0.0.1:3138';
assert.equal(new URL(origin).hostname,'127.0.0.1');
const expected=['Miley','waterproof goldstar','earfzilla','Tiffany Day','Pittkiid','ONDA ANDAR','campthehills','the sound chalk makes','ear','Feng','Аудиовирусы','Veronica Everheart','Платина','Jim Legxacy','Sir Soylok','cardinparis','Oxis','daine','Bassvictim','Chrome Is Everything','people.','if i was a pony','saesh','Babe Dylan','The Avalanches','Frost Children','underscores'];
const me={id:'qa-editorial',name:'Casey',handle:'qa_editorial',avatarUrl:null,stats:{ratings:7,avg:4.2,reviews:2},genres:[{g:'Rock',pct:100}],top4Albums:[],minutesToday:32,joinedAt:'2026-01-01',nowPlaying:null,friends:[],connections:{spotify:false,appleMusic:false},language:'en',region:'US',regionAuto:false,hasPassword:true,design:'cream-pop',mode:'dark',palette:'bloom',tickerEnabled:false,motionEnabled:false,timeFormat:'24',weekStart:'mon',ratingsVisible:true,publicReviews:true,shareLive:true,isOpenProfile:true,pinnedAlbums:null,tzOffset:0,discoverable:true,notifyReleasesMine:false,notifyReleasesPopular:false,playsCount:500};
const emptyFeed={hero:null,events:[],recentAlbumIds:[],disagreements:[],trending:[],friendRepeats:[]};
for(const [kind,opts] of [[chromium,{channel:'chrome'}],[webkit,{}]]){
 const b=await kind.launch(opts);
 try{
 for(const [width,height] of [[320,740],[390,844],[1280,900]]){
 const c=await b.newContext({viewport:{width,height},serviceWorkers:'block',reducedMotion:width===390?'no-preference':'reduce',locale:'en-US',hasTouch:width<600});
 const p=await c.newPage();const calls=[],errors=[];p.on('pageerror',e=>{errors.push(e.message);console.log('PAGE_ERROR',e.message)});
 await p.route('**/*',r=>new URL(r.request().url()).origin!==origin||r.request().resourceType()==='media'?r.abort():r.continue());
 await p.route('**/api/**',r=>{const u=new URL(r.request().url()),path=u.pathname;calls.push(path);let d;
 if(path==='/api/me')d={...me,motionEnabled:width===390};
 else if(path==='/api/rising')d={pinned:[],rising:[{name:'UNAPPROVED AUTO ARTIST',photo:null,fans:500,growth:91}]};
 else if(path==='/api/feed')d=emptyFeed;
 else if(path==='/api/friends/requests')d={incoming:[],outgoing:[]};
 else if(path==='/api/notifications')d={items:[],unread:0};
 else if(path==='/api/recap')d={topAlbum:null,topArtists:[],topAlbums:[],topSongs:[],topGenres:[],minutes:0,uniqueArtists:0,trackCount:0,newArtists:0,avgScore:0,awards:[],range:{start:'2026-12-14',end:'2026-12-20'},daily:[]};
 else if(['/api/loved','/api/later','/api/shelf'].includes(path))d={items:[],item:null,total:0,next:null};
 else if(path==='/api/reviews/recent')d={reviews:[],next:null};
 else if(path==='/api/spotify/covers')d={};
 else if(path==='/api/deezer/artist-photos')d={photos:Object.fromEntries(r.request().postDataJSON().items.map(item=>[item.id,width===390?'/icons/icon-192.png':null]))};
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
  const rail=section.locator('ol.hive36Grid');
  const rows=rail.locator('li');
  const names=()=>rows.locator('.hive36Name').allTextContents();
  assert.deepEqual(await names(),expected,'exact editorial order, no duplicates');
  await rail.scrollIntoViewIfNeeded();
  if(width===390){
    await rows.first().locator('.aav:not(.cover-fallback)').waitFor();
    await p.waitForTimeout(650);
    const sizes=await rows.locator('button').evaluateAll(nodes=>nodes.map(el=>el.getBoundingClientRect().width));
    assert.ok(sizes.every(size=>size>=44));
    if(kind===chromium)assert.ok(sizes[0]<sizes[4],'smaller edge avatars');
  }
  const geometry=await rail.evaluate(e=>({
    overflow:e.scrollWidth-e.clientWidth,
    page:document.documentElement.scrollWidth-innerWidth,
    cells:[...e.querySelectorAll('li')].map(li=>li.getBoundingClientRect().toJSON())
  }));
  const [a,b,d,f]=geometry.cells;
  assert.ok(geometry.page<=1 && geometry.overflow>0);
  assert.ok(Math.abs((a.x+f.x)/2-b.x)<1 && a.x===d.x && a.y<b.y && b.y<d.y);
  for(const [i,cell] of geometry.cells.entries()){
    assert.ok(cell.width>=44 && cell.height===cell.width);
    for(const other of geometry.cells.slice(i+1))assert.ok(Math.hypot(cell.x-other.x,cell.y-other.y)>=cell.width,'no overlap');
  }
  await section.screenshot({path:'../hmo36-qa/'+kind.name()+'-'+width+'-'+route+'.png'});
  if(kind===chromium && width===390){
    await rail.evaluate(el=>el.scrollIntoView({block:'center',behavior:'instant'}));
    const box=await rail.boundingBox();
    const client=await c.newCDPSession(p);
    const swipe=async direction=>{
      for(let i=0;i<=10;i++){
        const x=box.x+box.width*(.5+direction*(.28-.056*i));
        await client.send('Input.dispatchTouchEvent',{type:i?'touchMove':'touchStart',touchPoints:[{x,y:box.y+box.height/2}]});
        await p.waitForTimeout(24);
      }
      await p.waitForTimeout(150);
      await client.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
      await p.waitForTimeout(300);
      return rail.evaluate(el=>el.scrollLeft);
    };
    const left=await swipe(1);
    assert.ok(left>40 && await swipe(-1)<left,'native swipe both directions');
    await client.detach();
  }
  if(width>=900){
    const arrows=section.locator('.hive36Nav button');
    await arrows.last().click();
    assert.ok(await rail.evaluate(el=>el.scrollLeft>0));
    await arrows.first().click();
    assert.equal(await rail.evaluate(el=>el.scrollLeft),0);
  }
  await rail.evaluate(el=>el.scrollTo({left:el.scrollWidth,behavior:'instant'}));
  assert.ok(await rows.nth(25).evaluate(el=>el.getBoundingClientRect().right<=el.closest('ol').getBoundingClientRect().right+1));
  await rail.evaluate(el=>el.scrollTo({left:0,behavior:'instant'}));
  const namesAfter=await names();
  assert.equal(await section.getByText('UNAPPROVED AUTO ARTIST').count(),0);
  assert.equal(calls.filter(a=>a==='/api/rising').length,0,'no automatic ranking network request');
  console.log('PASS',kind.name(),width,route,namesAfter.length);
 };
 await check('home'); await p.locator('button[aria-label=search]:visible').first().click();await p.locator('.rd[data-view=discover]').waitFor();await check('discover');
 await p.locator('.shell59screen:not([hidden]) .hive36Grid button').last().click(); await p.locator('.rd[data-view=artist]').waitFor(); assert.equal(await p.evaluate(()=>history.state.artistId),'7HfUJxeVTgrvhk0eWHFzV7','exact editorial artist opens');

 assert.deepEqual(errors,[]);await c.close();
 }
 }finally{await b.close()}
}
