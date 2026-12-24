// Real compiled technical pages, no live data or external requests.
import {chromium,webkit} from 'playwright';
import assert from 'node:assert/strict';
const origin=process.env.HMO_TEST_URL||'http://127.0.0.1:3136';
assert.equal(new URL(origin).hostname,'127.0.0.1');
const wait=ms=>new Promise(r=>setTimeout(r,ms));
async function exercise(browser) {
 const context=await browser.newContext({viewport:{width:390,height:844},serviceWorkers:'block',reducedMotion:'no-preference',locale:'en-US'});
 const p=await context.newPage();await p.route('**/*',r=>new URL(r.request().url()).origin!==origin||r.request().resourceType()==='media'?r.abort():r.continue());
 const missing=await p.goto(origin+'/hmo25-nonexistent-test',{waitUntil:'domcontentloaded'});
 assert.equal(missing.status(),404);
 await p.getByRole('heading',{name:'Lost in the grooves.'}).waitFor();
 assert(await p.locator('.recovery25-record').isVisible());
 const offline=await p.goto(origin+'/offline.html',{waitUntil:'domcontentloaded'});assert.equal(offline.status(),200);
 assert(await p.locator('.recovery25-record').isVisible());
 await context.setOffline(true);await p.getByRole('heading',{name:"You're offline."}).waitFor();
 await context.setOffline(false);await p.getByRole('heading',{name:'A skipped beat.'}).waitFor();
 let error=false;
 await p.route('**/api/**',async r=>{
  const u=new URL(r.request().url());
  if(u.pathname==='/api/me'){await wait(error?130:5700);return r.fulfill({status:error?503:401,json:{error:error?'unavailable':'not_registered'}}).catch(()=>{});}
  return r.fulfill({status:404,json:{}});
 });
 await p.goto(origin,{waitUntil:'domcontentloaded'});
 await p.locator('.gate14-overlay[data-phase=mark] .launch14-mark').waitFor();
 const mark=await p.locator('.launch14-mark').boundingBox();
 assert(Math.abs(mark.x+mark.width/2-195)<2,'first red mark is centered');
 assert.equal(await p.locator('.launch14-word').evaluate(e=>getComputedStyle(e).opacity),'0');
 await p.getByRole('heading',{name:'Taking a little longer.'}).waitFor({timeout:15000});
 await p.locator('.gate14-overlay[data-phase=reveal]').waitFor({timeout:15000});
 await p.locator('.gate14-overlay').waitFor({state:'hidden',timeout:15000});
 assert(await p.locator('.auth81 .hero').isVisible());
 error=true;await p.reload({waitUntil:'domcontentloaded'});
 await p.getByRole('heading',{name:'A skipped beat.'}).waitFor({timeout:15000});
 assert(await p.locator('.recovery25-primary').isVisible());
 await context.close();console.log('PASS compiled 404, offline/online, centered mark, wait/reveal, auth error');
}
for(const [type,opts] of [[chromium,{channel:'chrome'}],...(process.env.HMO_WEBKIT==='1'?[[webkit,{}]]:[])]){
 const browser=await type.launch(opts);try{await exercise(browser);}finally{await browser.close()}
}
