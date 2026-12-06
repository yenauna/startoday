import {untieRibbon,finishPaperWithKeyboard} from './coupon-unwrapping.js';
import assert from 'node:assert/strict';
import http from 'node:http';
import {readFileSync,mkdirSync} from 'node:fs';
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
 browser=await chromium.launch({executablePath:process.env.CHROMIUM_EXECUTABLE_PATH||'/usr/bin/chromium',headless:true,args:['--no-sandbox']});
 const page=await browser.newPage({viewport:{width:1440,height:1000},reducedMotion:'reduce'}),errors=[];page.setDefaultTimeout(20000);page.on('pageerror',e=>errors.push(e.message));
 await page.goto(url);await page.locator('.demo-login-entry').click();
 const capture=async name=>{if(!process.env.COUPON_SCREENSHOTS)return;mkdirSync(process.env.COUPON_SCREENSHOTS,{recursive:true});await page.screenshot({path:path.join(process.env.COUPON_SCREENSHOTS,name+'.png'),animations:'disabled'});};
 const open=async(name='우리 반 보드게임 쿠폰')=>page.evaluate(async name=>(await import('/js/components/random-coupon.js')).openRandomCouponParcel({itemName:name,itemCategory:'함께 누리는 혜택'}),name);
 for(const width of [1440,375]){
  await page.setViewportSize({width,height:1000});await page.emulateMedia({reducedMotion:'no-preference'});await open();
  await page.locator('.coupon-ribbon-knot').waitFor();assert.equal(await page.locator('.coupon-strip,.coupon-peel-meter,.coupon-grip,.coupon-reveal-actions button').count(),0);
  await capture(`wrapped-${width}`);
  let box=await page.locator('.coupon-tear-surface').boundingBox();
  await page.mouse.click(box.x+box.width*.2,box.y+box.height*.2);assert.equal(await page.locator('.coupon-reveal').getAttribute('data-unwrapping'),'ribbon');assert.equal(await page.locator('.coupon-reveal').getAttribute('data-torn-area'),'0');
  await page.getByRole('button',{name:'리본 풀기',exact:true}).click();await page.locator('.coupon-reveal[data-unwrapping=paper]').waitFor();
  await capture(`unbound-${width}`);box=await page.locator('.coupon-tear-surface').boundingBox();
  await page.mouse.click(box.x+box.width*.3,box.y+box.height*.3);assert.equal(await page.locator('.coupon-reveal').getAttribute('data-torn-area'),'0','종이 클릭은 찢기/공개가 아님');
  const x=box.x+box.width*.15,y=box.y+box.height*.3;
  await page.mouse.move(x,y);await page.mouse.down();await page.mouse.move(x+box.width*.53,y+box.height*.27,{steps:10});
  await page.waitForFunction(()=>Number(document.querySelector('.coupon-reveal').dataset.tornArea)>0);
  assert((await page.locator('.coupon-reveal').getAttribute('data-torn-area'))<.58);assert.equal(await page.locator('.coupon-paper-flap.is-lifted').count(),1);
  assert.equal(await page.locator('.coupon-prize').getAttribute('aria-hidden'),'true');
  await capture(`tearing-${width}`);await page.mouse.up();
  await capture(`partial-${width}`);
  const sample=await page.locator('.coupon-paper-surface').evaluate(c=>{const ctx=c.getContext('2d');return {hole:ctx.getImageData(c.width*.4,c.height*.43,1,1).data[3],intact:ctx.getImageData(c.width*.9,c.height*.9,1,1).data[3]};});assert.equal(sample.hole,0);assert.equal(sample.intact,255);
  await finishPaperWithKeyboard(page);assert.equal(await page.locator('.coupon-prize h3').innerText(),'우리 반 보드게임 쿠폰');assert.equal(await page.locator('.coupon-prize h3').evaluate(e=>e===document.activeElement),true);
  const amount=Number(await page.locator('.coupon-reveal').getAttribute('data-torn-area'));assert(amount>=.58&&amount<.64,'누적 면적 임계치 직후 공개');
  await capture(`revealed-${width}`);await page.keyboard.press('Escape');
 }
 await page.emulateMedia({reducedMotion:'reduce'});await open('<img src=x onerror=alert(1)> 아주 긴 이름의 선물 '.repeat(5));await finishPaperWithKeyboard(page);assert.equal(await page.locator('.coupon-prize img').count(),0);assert.equal(await page.locator('.coupon-remnant').first().evaluate(e=>getComputedStyle(e).display),'none');assert.equal(await page.locator('.coupon-prize').evaluate(e=>getComputedStyle(e).animationName),'none');
 for(const width of [320,360,375,412,414,768,1024,1280,1440,1920]){await page.setViewportSize({width,height:900});assert.equal(await page.locator('#modal').evaluate(e=>e.scrollWidth>e.clientWidth+1),false);assert.deepEqual(await page.evaluate(auditControls),[]);}
 await page.keyboard.press('Escape');await open('다시 연 선물');assert.equal(await page.locator('.coupon-reveal').getAttribute('data-unwrapping'),'ribbon');assert.equal(await page.locator('.coupon-reveal').getAttribute('data-torn-area'),'0');
 await page.evaluate(async()=>{const original=HTMLCanvasElement.prototype.getContext;try{HTMLCanvasElement.prototype.getContext=()=>null;(await import('/js/components/random-coupon.js')).openRandomCouponParcel({itemName:'캔버스 없는 환경',itemCategory:'혜택'});}finally{HTMLCanvasElement.prototype.getContext=original;}});assert.equal(await page.locator('.is-canvas-unavailable').count(),1);await finishPaperWithKeyboard(page);assert.equal(await page.locator('.coupon-prize h3').innerText(),'캔버스 없는 환경');await page.keyboard.press('Escape');await open('닫기 전 작업');await untieRibbon(page);const activeBox=await page.locator('.coupon-tear-surface').boundingBox();await page.mouse.move(activeBox.x+30,activeBox.y+30);await page.mouse.down();await page.mouse.move(activeBox.x+100,activeBox.y+80,{steps:5});
 // 열린 모달 교체/닫기 뒤 옛 개봉 작업이 새 모달에 영향을 주지 않는다.
 await page.evaluate(async()=>{(await import('/js/components/modal.js')).modal('다른 창','<p>안전한 새 내용</p>');});await page.mouse.up();assert.equal(await page.locator('.coupon-reveal').count(),0);assert.equal(await page.locator('#modal .dialog-body').innerText(),'안전한 새 내용');await page.keyboard.press('Escape');
 assert.deepEqual(errors,[]);console.log('PASS unbroken sheet/ribbon-first, no click reveal, irregular path holes/curl/canvas pixels, area threshold, keyboard, focus/reduced motion, escaped long names, lifecycle and ten widths');
}finally{await browser?.close();server.closeAllConnections();await new Promise(r=>server.close(r));}
