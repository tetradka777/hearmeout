// Local-only browser benchmark. Fixed synthetic response latencies
// isolate application scheduling and rendering from live user data.
import {chromium} from 'playwright';
import assert from 'node:assert/strict';
const origin=process.env.HMO_TEST_URL || 'http://127.0.0.1:3135';
assert.equal(new URL(origin).hostname,'127.0.0.1');
const fullDelay=Number(process.env.HMO_FULL_DELAY||3000);
const fastDelay=Number(process.env.HMO_FAST_DELAY||400);
const runs=Number(process.env.HMO_RUNS||3);
const me={
 id:'qa-speed',name:'Casey',handle:'qa_speed',avatarUrl:null,stats:{ratings:7,avg:4.2,reviews:2},
 genres:[{g:'Rock',pct:100}],top4Albums:[],minutesToday:32,joinedAt:'2026-01-01',nowPlaying:null,
 friends:[],connections:{spotify:false,appleMusic:false},language:'en',region:'US',regionAuto:false,
 hasPassword:true,design:'cream-pop',mode:'dark',palette:'bloom',tickerEnabled:false,motionEnabled:true,
 timeFormat:'24',weekStart:'mon',ratingsVisible:true,publicReviews:true,shareLive:true,isOpenProfile:true,
 pinnedAlbums:null,tzOffset:0,discoverable:true,notifyReleasesMine:false,notifyReleasesPopular:false,playsCount:500
};
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
function api(p){
 if(p==='/api/feed')return {hero:null,events:[],recentAlbumIds:[],disagreements:[],trending:[],friendRepeats:[]};
 if(p==='/api/friends/requests')return {incoming:[],outgoing:[]};
 if(p==='/api/notifications')return {items:[],unread:0};
 if(['/api/loved','/api/later','/api/shelf'].includes(p))return {items:[],item:null};
 if(p==='/api/reviews/recent')return {reviews:[],next:null};
 if(p==='/api/spotify/covers')return {};
 if(p==='/api/concerts')return {configured:true,items:[]};
 if(p==='/api/profile-soundtrack')return {track:null};
 if(['/api/ratings/mine','/api/albums/summary','/api/groups','/api/rate-queue','/api/recommendations'].includes(p))return [];
 return undefined;
}
const browser=await chromium.launch({channel:'chrome'});
const results=[];
try{
 for(let i=0;i<runs;i++){
  const ctx=await browser.newContext({viewport:{width:390,height:844},serviceWorkers:'block',reducedMotion:'no-preference',hasTouch:true,locale:'en-US'});
  const p=await ctx.newPage();const calls=[];const errors=[];
  p.on('pageerror',e=>errors.push(e.message));
  await p.route('**/*',r=>new URL(r.request().url()).origin!==origin?r.abort():r.continue());
  await p.route('**/api/**',async r=>{
    const u=new URL(r.request().url()),path=u.pathname;
    const start=Date.now(); let delay=120; let json;
    if(path==='/api/me' && u.searchParams.get('bootstrap')==='1'){
      json={...me,stats:{ratings:0,avg:0,reviews:0},genres:[],top4Albums:[],minutesToday:0,nowPlaying:null,profileDetailsStatus:'loading',email:null};delay=fastDelay;
    }else if(path==='/api/me'){json=me;delay=fullDelay;}
    else if(path==='/api/me/bootstrap'||path==='/api/bootstrap'){json={...me,profileDetailsStatus:'loading'};delay=fastDelay;}
    else json=api(path);
    const call={path,search:u.search,method:r.request().method(),start,delay};calls.push(call);
    await sleep(delay);
    try{await r.fulfill(json===undefined?{status:404,json:{}}:{json})}catch{}
    call.end=Date.now();
  });
  await p.addInitScript(()=>{globalThis.hmoBench={loads:[],longTasks:[]};try{new PerformanceObserver(l=>{for(const t of l.getEntries())globalThis.hmoBench.longTasks.push(t.duration)}).observe({type:'longtask',buffered:true})}catch{};const seen=new Set();const observer=new MutationObserver(()=>{for(const [name,sel] of [['mark','.launch14-mark'],['shell','.rd[data-view]'],['interactive','.gate14-content:not([inert]) .rd[data-view]']])if(!seen.has(name)&&document.querySelector(sel)){seen.add(name);globalThis.hmoBench.loads.push({name,ms:performance.now()})}});observer.observe(document,{subtree:true,childList:true,attributes:true,attributeFilter:['inert','data-view','class']})});
  const started=Date.now();
  await p.goto(origin,{waitUntil:'domcontentloaded'});
  await p.locator('.rd[data-view=catalog]').waitFor({timeout:30000});
  await p.locator('.gate14-overlay').waitFor({state:'hidden',timeout:30000});
  const usable=Date.now()-started;
  const before=await p.evaluate(()=>({...hmoBench,timeOrigin:performance.timeOrigin}));
  const search=p.locator('.tabbar button').nth(2);
  const clickAt=Date.now();await search.click();await p.locator('.rd[data-view=discover]').waitFor({timeout:10000});
  const clickToRoute=Date.now()-clickAt;
  await p.locator('.rd[data-view=discover] input[type=search]').first().waitFor({timeout:10000});
  const clickToContent=Date.now()-clickAt;
  const row={run:i+1,usable,clickToRoute,clickToContent,requestsBeforeUsable:calls.filter(x=>x.start-started<=usable).map(x=>x.method+' '+x.path+x.search),requestsBeforeInteractive:calls.filter(x=>x.start<=before.timeOrigin+(before.loads.find(e=>e.name==='interactive')?.ms??usable)).map(x=>x.method+' '+x.path+x.search),fullDelay,fastDelay,loads:before.loads,longTasks:before.longTasks,errors};
  assert.deepEqual(errors,[]);results.push(row);console.log(JSON.stringify(row));
  await ctx.close();
 }
 const ordered=results.map(x=>x.usable).sort((a,b)=>a-b);
 console.log('MEDIAN_INTERACTIVE_MS='+ordered[Math.floor(ordered.length/2)]);
}finally{await browser.close()}
