// Browser verification of the actual SSR recovery component and standalone
// service worker document. Every request is fulfilled locally; no accounts or audio.
import { chromium, webkit } from 'playwright';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { RecoveryScreen } from '../src/components/ui/Recovery.tsx';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const origin = 'https://recovery25.test';
const files = fs.readFileSync(path.join(root, 'src/app/layout.tsx'), 'utf8').matchAll(/import "@\/styles\/([^"]+)";/g);
const expandCss = file => fs.readFileSync(file, 'utf8').replace(/@import\s+["'](\.\/[^"']+)["'];/g, (_, relative) => expandCss(path.resolve(path.dirname(file), relative)));
const css = Array.from(files, match => expandCss(path.join(root, 'src/styles', match[1]))).join('\n');
const standalone = fs.readFileSync(path.join(root, 'public/offline.html'), 'utf8');
const shared = fs.readFileSync(path.join(root, 'src/styles/recovery25.css'), 'utf8');
assert.equal(standalone.match(/<style id="recovery25-shared">([\s\S]*?)<\/style>/)?.[1].trim(), shared.trim(), 'offline renderer uses exact shared style');
assert.deepEqual(Buffer.from(standalone.match(/data:image\/png;base64,([A-Za-z0-9+/=]+)/)?.[1] ?? '', 'base64'),fs.readFileSync(path.join(root,'public/brand/red-loop-192.png')),'offline embeds original mark');
const output = process.env.HMO_RECOVERY_SNAPSHOTS;
const variants = [
  { reason: 'offline', heading: "You're offline.", badge: 'No connection', art: 'SIGNAL LOST', action: true, home: true },
  { reason: 'waiting', heading: 'Taking a little longer.', badge: 'Still loading', art: 'ON STANDBY', action: true, home: false },
  { reason: 'error', heading: 'A skipped beat.', badge: 'Page unavailable', art: 'SKIPPED BEAT', action: true, home: true },
  { reason: 'missing', heading: 'Lost in the grooves.', badge: 'Page not found', art: 'OFF THE TRACK', action: false, home: true },
];
const sizes = [{ width: 320, height: 568 }, { width: 390, height: 844 }, { width: 1280, height: 850 }];
const failures = [];
const run = async (label, check) => { try { await check(); } catch (error) { failures.push(label + ': ' + error.message); } };
const save = async (page, name) => { if (output) { fs.mkdirSync(output, { recursive: true }); await page.screenshot({path: path.join(output, name + '.png'), fullPage:true}); } };
const fixture = html => '<!doctype html><html lang="en" data-design="cream-pop" data-mode="dark" data-palette="lime"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><style>body{margin:0}' + css + '</style></head><body>' + html + '</body></html>';
const controlsFit = async page => {
 const layout = await page.evaluate(() => ({
   width: document.documentElement.scrollWidth,
   viewport: document.documentElement.clientWidth,
   controls: [...document.querySelectorAll('main button, main a[href]')].map(e => {const r=e.getBoundingClientRect();return [r.width,r.height,r.left,r.right]})
 }));
 assert(layout.width <= layout.viewport + 1, 'no horizontal overflow: ' + JSON.stringify(layout));
 for (const [w,h,l,r] of layout.controls) {
   assert(w >= 44 && h >= 44, 'touch target too small: ' + [w,h]);
   assert(l >= -1 && r <= layout.viewport + 1, 'control off-screen');
 }
};
const routeAssets = (route, document, count) => {
 const url = new URL(route.request().url());
 if (url.origin !== origin) return route.abort();
 if (route.request().isNavigationRequest()) {
   count.n++;
   return route.fulfill({ contentType:'text/html; charset=utf-8', body: url.pathname === '/' ? '<!doctype html><title>Home fixture</title><h1>Home fixture</h1>' : document });
 }
 if (url.pathname === '/hmo-loop.png' || /^\/brand\/[a-z0-9.-]+\.png$/.test(url.pathname) || /^\/fonts\/[a-zA-Z0-9_.-]+\.(?:woff2?|ttf)$/.test(url.pathname)) {
   const file = path.join(root,'public',url.pathname);
   if (fs.existsSync(file)) return route.fulfill({path:file});
 }
 return route.abort();
};

async function verify(type, options) {
 const browser = await type.launch(options);
 try {
   for (const viewport of sizes) {
     for (const v of variants) {
       const page = await browser.newPage({ viewport, reducedMotion:'no-preference' });
       const count={n:0};
       const rendered = renderToStaticMarkup(React.createElement(RecoveryScreen,{reason:v.reason,retry:v.action ? ()=>{} : undefined,home:v.home}));
       await page.route('**/*',route=>routeAssets(route,fixture(rendered),count));
       await page.goto(origin+'/variant');
       await page.waitForTimeout(500);
       await save(page,type.name()+'-'+viewport.width+'-'+v.reason);
       await run(type.name()+' '+viewport.width+' '+v.reason,async()=>{
         assert.equal(await page.locator('main[data-recovery]').getAttribute('data-recovery'),v.reason);
         const art=page.locator('.recovery25-art');
         assert.equal(await art.count(),1,'designed branded visual');
         assert.equal(await art.getAttribute('aria-hidden'),'true','art is decorative');
         assert.equal(await art.getAttribute('data-record-state'),v.reason,'visual changes by state');
         assert.equal(await art.locator('.recovery25-art-title').textContent(),v.art);
         assert.equal(await page.locator('main h1').textContent(),v.heading);
         assert.equal(await page.locator('.recovery25-badge').textContent(),v.badge);
         assert.equal(await page.locator('[role=status]').count(),1,'one live message');
         assert.equal(await page.locator('main button').count(),v.action?1:0);
         assert.equal(await page.locator('main a[href="/"]').count(),v.home?1:0);
         await controlsFit(page);
         if (v.home && !v.action) { await page.locator('a[href="/"]').click(); assert.equal(await page.locator('h1').textContent(),'Home fixture'); }
       });
       await page.close();
     }
     const context=await browser.newContext({viewport,reducedMotion:'no-preference'});
     const page=await context.newPage(); const count={n:0};
     await page.route('**/*',route=>routeAssets(route,standalone,count));
     await page.goto(origin+'/saved-path?screen=rate');
     await page.waitForTimeout(500);
     await save(page,type.name()+'-'+viewport.width+'-standalone-error');
     await run(type.name()+' '+viewport.width+' standalone',async()=>{
       assert.equal(await page.locator('main').getAttribute('data-recovery'),'error','connected device does not imply page loaded');
       assert.equal(await page.locator('h1').textContent(),'A skipped beat.');
       await page.evaluate(()=>{Object.defineProperty(navigator,'onLine',{configurable:true,value:false});window.dispatchEvent(new Event('offline'))});
       await page.waitForTimeout(350);
       assert.equal(await page.locator('main').getAttribute('data-recovery'),'offline');
       assert.equal(await page.locator('h1').textContent(),"You're offline.");
       await save(page,type.name()+'-'+viewport.width+'-standalone-offline');
       await controlsFit(page);
       await page.evaluate(()=>{Object.defineProperty(navigator,'onLine',{configurable:true,value:true});window.dispatchEvent(new Event('online'))});
       assert.equal(await page.locator('main').getAttribute('data-recovery'),'error');
       assert.equal(await page.locator('h1').textContent(),'A skipped beat.');
       const retry=page.locator('#retry');
       const r=await retry.boundingBox();
       await page.mouse.move(r.x+r.width/2,r.y+r.height/2);
       await page.mouse.down(); await page.waitForTimeout(120);
       const scale=await retry.evaluate(e=>Number.parseFloat(getComputedStyle(e).scale));
       assert(scale > .9 && scale < .995,'retry press feedback: '+scale);
       await Promise.all([page.waitForNavigation(),page.mouse.up()]);
       assert.equal(page.url(),origin+'/saved-path?screen=rate','retry original URL');
       assert(count.n>=2,'retry reloads navigation');
       await page.waitForTimeout(600);
       assert.equal(await page.evaluate(()=>document.getAnimations().filter(a=>a.playState==='running').length),0,'no forever decoration');
       await page.emulateMedia({reducedMotion:'reduce'});
       assert.equal(await page.locator('.recovery25-record').evaluate(e=>getComputedStyle(e).animationName),'none');
       await page.emulateMedia({reducedMotion:'no-preference'});
       await page.locator('html').evaluate(e=>e.dataset.motion='off');
       assert.equal(await page.locator('.recovery25-record').evaluate(e=>getComputedStyle(e).animationName),'none');
     });
     await context.close();
   }
 } finally { await browser.close(); }
}

await verify(chromium, {channel:'chrome'});
if (process.env.HMO_WEBKIT==='1') await verify(webkit,{});
if (failures.length) {console.error(failures.join('\n'));process.exit(1);}
console.log('PASS recovery HMO-25 layouts, actions, distinct states, offline retry and motion');
