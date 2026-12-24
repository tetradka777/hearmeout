// Local synthetic DOM. No accounts, music, or network access.
import { chromium, webkit } from 'playwright';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const imports = fs.readFileSync(path.join(root,'src/app/layout.tsx'),'utf8').matchAll(/import "@\/styles\/([^"]+)";/g);
const css = Array.from(imports, m => fs.readFileSync(path.join(root,'src/styles',m[1]),'utf8')).join('\n');
const html = `<!doctype html><html data-design="cream-pop" data-mode="dark" data-palette="lime"><head><style>${css}</style></head><body>
<div class="rd"><main><div class="shell59screen" data-motion-route="a"><h1 class="big">Title</h1><button id="press">Standard</button><button id="disabled" disabled>Disabled</button><a id="link" href="#test">Link</a><button id="tile" class="tile">Card</button><button id="toggle" role="switch" aria-checked="false" class="sw" aria-label="Toggle"><i></i></button><div id="anchor" style="position:fixed;top:15px;left:15px">fixed</div></div></main></div>
<button id="public">Public button</button></body></html>`;
async function run(browserType, options) {
  const b = await browserType.launch(options);
  try {
    for(const viewport of [{width:390,height:844},{width:1280,height:850}]) {
      const page = await b.newPage({viewport,reducedMotion:'no-preference'});
      await page.route('**/*',r=>r.abort());
      await page.setContent(html);
      const screen=page.locator('.shell59screen');
      let name=await screen.evaluate(e=>getComputedStyle(e).animationName);
      assert.match(name,/hmo24-page-a/,'all route entries animate with visible motion');
      assert.equal(await page.locator('#anchor').evaluate(e=>e.getBoundingClientRect().top),15,'fixed child stays positioned');
      await page.waitForTimeout(330);
      assert.equal(await screen.evaluate(e=>Number(getComputedStyle(e).opacity)),1);
      await screen.evaluate(e=>e.dataset.motionRoute='b');
      assert.match(await screen.evaluate(e=>getComputedStyle(e).animationName),/hmo24-page-b/,'same mounted screen replays on another album/route');
      for(const id of ['press','tile','public']) {
        const c=page.locator('#'+id); await c.scrollIntoViewIfNeeded();
        const p=await c.boundingBox(); await page.mouse.move(p.x+p.width/2,p.y+p.height/2);
        await page.mouse.down(); await page.waitForTimeout(120);
        const scale=await c.evaluate(e=>Number.parseFloat(getComputedStyle(e).scale));
        await page.mouse.up();
        assert(scale>0.88&&scale<0.995,id+' should compress on press: '+scale);
        await page.waitForTimeout(220);
        assert.equal(await c.evaluate(e=>getComputedStyle(e).scale),'none',id+' restores scale without a permanent containing block');
      }
      await page.locator('.rd').evaluate(e=>e.insertAdjacentHTML('beforeend','<div class="modalbg" id="custom"><div class="modal" role="dialog" aria-modal="true">Dialog</div></div><dialog id="native"><button>Close</button></dialog>'));
      const modal=page.locator('#custom .modal');
      assert.match(await modal.evaluate(e=>getComputedStyle(e).animationName),/hmo24-modal-in/);
      await modal.evaluate(e=>e.dataset.motionClosing='');
      assert.match(await modal.evaluate(e=>getComputedStyle(e).animationName),/hmo24-modal-out/);
      await page.locator('#custom').evaluate(e=>e.remove());
      await page.locator('#native').evaluate(e=>e.showModal());
      assert.match(await page.locator('#native').evaluate(e=>getComputedStyle(e).animationName),/hmo24-modal-in/);
      await page.locator('#native').evaluate(e=>e.dataset.motionClosing='');
      assert.match(await page.locator('#native').evaluate(e=>getComputedStyle(e).animationName),/hmo24-modal-out/);
      await page.locator('#native').evaluate(e=>e.close());
      await page.emulateMedia({reducedMotion:'reduce'});
      assert.equal(await screen.evaluate(e=>getComputedStyle(e).animationName),'none');
      await page.emulateMedia({reducedMotion:'no-preference'});
      await page.locator('html').evaluate(e=>e.dataset.motion='off');
      assert.equal(await screen.evaluate(e=>getComputedStyle(e).animationName),'none');
      await page.close();
      const offline=await b.newPage({viewport,reducedMotion:'no-preference'});
      await offline.route('**/*',r=>r.abort());
      await offline.setContent(fs.readFileSync(path.join(root,'public/offline.html'),'utf8'));
      assert.match(await offline.locator('.inner').evaluate(e=>getComputedStyle(e).animationName),/hmo24-offline-in/);
      const retry=offline.locator('#retry');const bounds=await retry.boundingBox();
      await offline.mouse.move(bounds.x+bounds.width/2,bounds.y+bounds.height/2);await offline.mouse.down();await offline.waitForTimeout(100);
      assert(Number.parseFloat(await retry.evaluate(e=>getComputedStyle(e).scale))<.99,'offline retry has press feedback');
      await offline.mouse.move(1,1);await offline.mouse.up();
      await offline.emulateMedia({reducedMotion:'reduce'});assert.equal(await offline.locator('.inner').evaluate(e=>getComputedStyle(e).animationName),'none');
      await offline.close();
      console.log('PASS',browserType.name(),viewport.width);
    }
  } finally {await b.close();}
}
(async()=>{await run(chromium,{channel:'chrome'}); if(process.env.HMO_WEBKIT==='1')await run(webkit,{});})().catch(e=>{console.error(e);process.exit(1)});
