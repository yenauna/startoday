import {tearWithPointer,finishPaperWithKeyboard} from './coupon-unwrapping.js';
import assert from 'node:assert/strict';
import http from 'node:http';
import {readFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import {fileURLToPath} from 'node:url';
import path from 'node:path';
import {auditControls} from './control-audit.js';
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
 browser=await chromium.launch({executablePath:process.env.CHROMIUM_EXECUTABLE_PATH||'/usr/bin/chromium',headless:true,args:['--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
 const page=await browser.newPage({viewport:{width:1440,height:1000},reducedMotion:'reduce'}),errors=[];page.setDefaultTimeout(20000);page.on('pageerror',e=>errors.push(e.message));
 await page.goto(url);await page.locator('.demo-login-entry').click();
 await page.evaluate(async()=>{const C=await import('/js/core.js'),{store}=await import('/js/shared/state.js');window.paperStudent=store.db.students[0].id;delete store.db.settings[0].classConstitution;await(await import('/js/tabs/student-view.js')).previewStudent(window.paperStudent);});
 await page.getByRole('button',{name:'광장',exact:true}).click();await page.getByRole('button',{name:'학급 헌법',exact:true}).click();
 assert.equal(await page.locator('.constitution-cover').count(),1);assert.equal(await page.locator('.constitution-book-page').count(),0);
 await page.getByRole('button',{name:'우리 반 법전 표지 펼치기',exact:true}).press('Enter');assert.equal(await page.locator('.constitution-book-page').count(),2);assert.equal(await page.locator('.constitution-spread').evaluate(e=>e===document.activeElement),true);
 await page.locator('.constitution-spread').press('ArrowRight');assert((await page.locator('.constitution-book-nav [role=status]').innerText()).startsWith('3–4'));
 await page.locator('.constitution-spread').press('ArrowLeft');assert((await page.locator('.constitution-book-nav [role=status]').innerText()).startsWith('1–2'));
 for(const width of [320,360,375,412,414,768,1024,1280,1440,1920]){await page.setViewportSize({width,height:1000});await page.waitForFunction(n=>document.querySelectorAll('.constitution-book-page').length===n,width>=900?2:1);assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth+1),false);assert.deepEqual(await page.evaluate(auditControls),[]);assert.equal(await page.locator('.constitution-book-page').first().evaluate(e=>getComputedStyle(e).animationName),'none');}
 await page.setViewportSize({width:375,height:1000});await page.waitForFunction(()=>document.querySelectorAll('.constitution-book-page').length===1);
 await page.locator('.constitution-spread').scrollIntoViewIfNeeded();
 const cdp=await page.context().newCDPSession(page);let box=await page.locator('.constitution-spread').boundingBox(),x=box.x+box.width*.75,y=box.y+120;
 await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x,y}]});await cdp.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x:x-120,y:y+4}]});await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});await page.waitForFunction(()=>document.querySelector('.constitution-book-nav [role=status]').textContent.startsWith('2 /'));
 await page.getByRole('button',{name:'표지로 닫기',exact:true}).click();assert.equal(await page.locator('.constitution-cover').evaluate(e=>e===document.activeElement),true);await page.emulateMedia({reducedMotion:'no-preference'});await page.getByRole('button',{name:'펼쳐 보기',exact:true}).click();assert.equal(await page.locator('.constitution-spread').evaluate(e=>getComputedStyle(e).animationName),'constitution-cover-open');
 await page.evaluate(async()=>{(await import('/js/components/random-coupon.js')).openRandomCouponParcel({itemName:'나만의 작은 선물',itemCategory:'혜택'});});await page.locator('.coupon-parcel').waitFor();
 await tearWithPointer(page);assert.equal(await page.locator('.coupon-prize h3').evaluate(e=>e===document.activeElement),true);await page.waitForFunction(()=>Number(document.querySelector('.coupon-webgl')?.dataset.cardDepth)>.89);
 await page.keyboard.press('Escape');await page.emulateMedia({reducedMotion:'reduce'});await page.evaluate(async()=>{(await import('/js/components/random-coupon.js')).openRandomCouponParcel({itemName:'정적인 선물',itemCategory:'물품'});});await finishPaperWithKeyboard(page);assert.equal(await page.locator('.coupon-prize').evaluate(e=>getComputedStyle(e).animationName),'none');
 for(const width of [320,360,375,412,414,768,1024,1280,1440,1920]){await page.setViewportSize({width,height:1000});assert.equal(await page.locator('#modal').evaluate(e=>e.scrollWidth>e.clientWidth+1),false);assert.deepEqual(await page.evaluate(auditControls),[]);}
 assert.deepEqual(errors,[]);console.log('PASS paper cover/open/close, semantic pages, desktop spread, keyboard/touch turns, parcel partial pull/tear, keyboard reveal/focus/reduced motion and ten widths');
}finally{await browser?.close();server.closeAllConnections();await new Promise(r=>server.close(r));}
