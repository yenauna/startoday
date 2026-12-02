import assert from 'node:assert/strict';
import http from 'node:http';
import {readFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import {fileURLToPath} from 'node:url';
import path from 'node:path';
const {chromium}=createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE||'playwright');
const root=path.resolve(fileURLToPath(new URL('..',import.meta.url)));
const server=http.createServer((req,res)=>{
 const pathname=new URL(req.url,'http://localhost').pathname;
 if(pathname==='/config.js'){res.setHeader('Content-Type','text/javascript');res.end('window.STARTODAY_CONFIG={};');return;}
 const file=path.resolve(root,'.'+(pathname==='/'?'/index.html':pathname));
 if(!file.startsWith(root+path.sep)){res.writeHead(403).end();return;}
 try{res.setHeader('Content-Type',file.endsWith('.js')?'text/javascript':file.endsWith('.css')?'text/css':file.endsWith('.png')?'image/png':file.endsWith('.jpg')?'image/jpeg':file.endsWith('.svg')?'image/svg+xml':'text/html');res.end(readFileSync(file));}catch{res.writeHead(404).end();}
});
await new Promise(r=>server.listen(0,'127.0.0.1',r));
const url=`http://127.0.0.1:${server.address().port}`;
let browser;
try{
 browser=await chromium.launch({executablePath:process.env.CHROMIUM_EXECUTABLE_PATH||'/usr/bin/chromium',headless:true,args:['--no-sandbox']});
 const context=await browser.newContext();context.setDefaultTimeout(12000);
 const open=async()=>{const page=await context.newPage();await page.goto(url);await page.locator('.demo-login-entry').click();await page.locator('.student[data-student-id]').first().waitFor();await page.waitForFunction(()=>!!navigator.serviceWorker.controller);await page.reload();await page.locator('.demo-login-entry').click();await page.locator('.student[data-student-id]').first().waitFor();return page;};
 const update=page=>page.evaluate(()=>{Object.defineProperty(document,'visibilityState',{configurable:true,get:()=> 'hidden'});navigator.serviceWorker.dispatchEvent(new Event('controllerchange'));});
 console.log('PWA filters');const first=await open();assert(await first.evaluate(async()=>(await import('/js/shared/pwa.js')).safeToReload()));
 const firstReload=first.waitForNavigation({waitUntil:'domcontentloaded'});await update(first);await firstReload;await first.waitForLoadState('domcontentloaded');await first.close();
 console.log('PWA modal');const modalPage=await open();await modalPage.evaluate(async()=>(await import('/js/components/modal.js')).modal('갱신 보호','<p>모달이 닫힌 뒤 갱신합니다.</p>'));
 let reloads=0;modalPage.on('request',r=>{if(r.isNavigationRequest()&&r.frame()===modalPage.mainFrame())reloads++;});await update(modalPage);await modalPage.waitForTimeout(1200);assert.equal(reloads,0);
 const modalReload=modalPage.waitForNavigation({waitUntil:'domcontentloaded'});await modalPage.evaluate(()=>document.querySelector('#modal').close());await modalReload;await modalPage.waitForLoadState('domcontentloaded');assert.equal(reloads,1);await modalPage.close();
 console.log('PWA retained draft');const draft=await open();await draft.locator('.header-record-toggle').click();await draft.locator('#quick-text').fill('저장 전 기록은 보호합니다');
 await draft.keyboard.press('Escape');assert.equal(await draft.evaluate(async()=>(await import('/js/shared/pwa.js')).safeToReload()),false);
 let draftReloads=0;draft.on('request',r=>{if(r.isNavigationRequest()&&r.frame()===draft.mainFrame())draftReloads++;});await update(draft);await draft.waitForTimeout(1200);assert.equal(draftReloads,0);
 await draft.evaluate(()=>Object.defineProperty(document,'visibilityState',{configurable:true,get:()=> 'visible'}));await draft.locator('.header-record-toggle').click();assert.equal(await draft.locator('#quick-text').inputValue(),'저장 전 기록은 보호합니다');await draft.locator('#quick-cancel').click();assert(await draft.evaluate(async()=>(await import('/js/shared/pwa.js')).safeToReload()));await draft.waitForTimeout(1100);assert.equal(draftReloads,0);
 const draftReload=draft.waitForNavigation({waitUntil:'domcontentloaded'});await draft.evaluate(()=>{Object.defineProperty(document,'visibilityState',{configurable:true,get:()=> 'hidden'});document.dispatchEvent(new Event('visibilitychange'));});await draftReload;assert.equal(draftReloads,1);
 console.log('PASS PWA: dashboard filters allow update, open modal and retained draft defer safely, pending update retries after close/cancel and visibility transition');
 await draft.waitForLoadState('domcontentloaded');
}finally{server.closeAllConnections();await browser?.close();await new Promise(r=>server.close(r));}
