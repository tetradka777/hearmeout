// Real local screens, synthetic data only. The old ranking endpoint is a trap:
 // if accidentally requested, it returns an unapproved artist.
import {chromium,webkit} from 'playwright';
import assert from 'node:assert/strict';
import {mkdir} from 'node:fs/promises';
await mkdir('../hmo39-qa',{recursive:true});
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
 const photo=width===390?'/qa-art.svg':null;
 await p.route(origin+'/qa-art.svg',r=>r.fulfill({contentType:'image/svg+xml',body:'<svg xmlns="http://www.w3.org/2000/svg" width="400" height="400"><rect width="400" height="400" fill="#2646c0"/><rect x="85" width="65" height="400" fill="#ef6040"/><rect x="260" width="75" height="400" fill="#4edab5"/><path d="M0 400L400 0" stroke="white" stroke-width="14"/></svg>'}));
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
 else if(path==='/api/deezer/artist-photos')d={photos:Object.fromEntries(r.request().postDataJSON().items.map(item=>[item.id,photo]))};
 else if(path==='/api/charts/albums')d=[{title:'Sample album',artist:'Test',cover:photo}];
 else if(path==='/api/charts/more')d={albums:[],next:null};
 else if(path==='/api/fanclubs')d={mine:[],suggested:[{id:'sample',name:'Sample club',photo,members:2}],next:null};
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
  const section=p.locator('.shell59screen:not([hidden]) section.editorial37');
  for(let i=0;i<15 && !(await section.count());i++){await p.evaluate(()=>window.scrollTo(0,document.documentElement.scrollHeight));await p.waitForTimeout(120);}
  await section.waitFor({timeout:10000});
  assert.equal(await section.locator('.dc22,.dct').count(),0,'no moving or repeated artist strips');
  const rail=section.locator('.hrow.sr14');
  const rows=rail.locator('.ac23');
  const names=()=>rows.locator('.at b').allTextContents();
  assert.deepEqual(await names(),expected,'exact editorial order, no duplicates');
  await rail.scrollIntoViewIfNeeded();
  if(width===390){
    await rows.first().locator('.aav:not(.cover-fallback)').waitFor();
    await p.waitForTimeout(650);
    const sizes=await rows.locator('button').evaluateAll(nodes=>nodes.map(el=>el.getBoundingClientRect().width));
    assert.ok(sizes.every(size=>size>=44));
  }
  const geometry=await rail.evaluate(e=>({
    overflow:e.scrollWidth-e.clientWidth,
    page:document.documentElement.scrollWidth-innerWidth,
    cells:[...e.querySelectorAll('.ac23')].map(li=>li.getBoundingClientRect().toJSON())
  }));
  assert.ok(geometry.page<=1 && geometry.overflow>0);
  const first=geometry.cells[0];
  const club=p.locator('.shell59screen:not([hidden]) .ac23').filter({hasText:'Sample club'}).first();
  await club.waitFor();
  if(width===390 && route==='discover'){
    const album=p.locator('.shell59screen:not([hidden]) .ab23').filter({hasText:'Sample album'}).first();
    for(const [label,card] of [['album',album],['club',club],['artist',rows.first()]]){
      await card.scrollIntoViewIfNeeded();
      await card.locator(':is(.cov,.aav):not(.cover-fallback)').first().waitFor();
      await p.waitForTimeout(600);
      const frame=await card.evaluate(el=>{
        const art=el.querySelector('.cov,.aav');
        const layers=[el,...el.querySelectorAll('*')].flatMap(node=>[null,'::before','::after'].map(pseudo=>getComputedStyle(node,pseudo).backgroundImage));
        const footer=el.matches('.ac23')?el.querySelector('.at'):el;
        const css=getComputedStyle(footer,'::after');
        return {images:layers.filter(layer=>layer.includes('url(')).length,
          bottom:Math.abs(art.getBoundingClientRect().bottom-el.getBoundingClientRect().bottom),
          filter:css.backdropFilter||css.webkitBackdropFilter};
      });
      assert.equal(frame.images,1,label+' has a single artwork layer');
      assert.ok(frame.bottom<1,label+' artwork extends to the bottom');
      assert.match(frame.filter,/blur/);
      await card.screenshot({path:'../hmo39-qa/'+kind.name()+'-'+label+'.png'});
    }
  }
  const shape=card=>card.evaluate(el=>[el.offsetWidth,el.offsetHeight,el.querySelector('.apw').offsetHeight,getComputedStyle(el).borderRadius]);
  assert.deepEqual(await shape(rows.first()),await shape(club),'same frame, portrait and corners as fan clubs');
  geometry.cells.forEach((card,i)=>{
    assert.ok(Math.abs(card.y-first.y)<1 && card.width===first.width && card.height===first.height,'one row of equal cards');
    if(i)assert.ok(card.x>=geometry.cells[i-1].right,'no overlap');
  });
  await section.screenshot({path:'../hmo39-qa/'+kind.name()+'-'+width+'-'+route+'.png'});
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

  await rail.evaluate(el=>el.scrollTo({left:el.scrollWidth,behavior:'instant'}));
  assert.ok(await rows.last().evaluate(el=>el.getBoundingClientRect().right<=el.closest('.sr14').getBoundingClientRect().right+1));
  await rail.evaluate(el=>el.scrollTo({left:0,behavior:'instant'}));
  const namesAfter=await names();
  assert.equal(await section.getByText('UNAPPROVED AUTO ARTIST').count(),0);
  assert.equal(calls.filter(a=>a==='/api/rising').length,0,'no automatic ranking network request');
  console.log('PASS',kind.name(),width,route,namesAfter.length);
 };
 await check('home'); await p.locator('button[aria-label=search]:visible').first().click();await p.locator('.rd[data-view=discover]').waitFor();await check('discover');
 await p.locator('.shell59screen:not([hidden]) .editorial37 button').last().click(); await p.locator('.rd[data-view=artist]').waitFor(); assert.equal(await p.evaluate(()=>history.state.artistId),'7HfUJxeVTgrvhk0eWHFzV7','exact editorial artist opens');

 assert.deepEqual(errors,[]);await c.close();
 }
 }finally{await b.close()}
}
