import {untieRibbon,finishPaperWithKeyboard,tearWithPointer} from './coupon-unwrapping.js';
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
  for(const face of ['.coupon-box-top','.coupon-box-right']){const f=await page.locator(face).boundingBox();assert(f.width>12&&f.height>10,'두께가 있는 포장 면');assert.equal(await page.locator(face+' canvas').evaluate(c=>c.getContext('2d').getImageData(c.width/2,c.height/2,1,1).data[3]),255);}
  assert.equal(await page.locator('.coupon-strip,.coupon-peel-meter,.coupon-grip,.coupon-reveal-actions button').count(),0);await capture(`wrapped-${width}`);
  await page.getByRole('button',{name:'리본 풀기',exact:true}).click();await page.locator('.coupon-reveal[data-unwrapping=untying]').waitFor();
  const staged=await page.evaluate(()=>({wrap:getComputedStyle(document.querySelector('.coupon-ribbon-wrap')).animationName,loop:getComputedStyle(document.querySelector('.coupon-knot-loop')).animationName,left:getComputedStyle(document.querySelector('.coupon-ribbon-arm.is-left')).animationDelay,top:getComputedStyle(document.querySelector('.coupon-ribbon-arm.is-top')).animationDelay,tag:getComputedStyle(document.querySelector('.coupon-parcel-tag')).animationDelay}));assert.equal(staged.wrap,'none');assert.equal(staged.loop,'coupon-loop-left');assert.equal(staged.left,'0.1s');assert.equal(staged.top,'0.15s');assert.equal(staged.tag,'0.28s');
  await page.locator('.coupon-reveal[data-unwrapping=paper]').waitFor();await capture(`unbound-${width}`);
  let box=await page.locator('.coupon-tear-surface').boundingBox(),x=box.x+box.width*.14,y=box.y+box.height*.14;
  await page.mouse.click(x,y);assert.equal(await page.locator('.coupon-reveal').getAttribute('data-torn-area'),'0');
  await page.mouse.move(x,y);await page.mouse.down();await page.mouse.move(x+20,y+10,{steps:6});await page.locator('.coupon-paper-flap.is-lifted').waitFor();
  assert.equal(await page.locator('.coupon-reveal').getAttribute('data-torn-area'),'0');assert.equal(await page.locator('.coupon-scrap').count(),0);
  const previewArea=await page.locator('.coupon-paper-surface').evaluate(c=>{const data=c.getContext('2d').getImageData(0,0,c.width,c.height).data;let clear=0,total=0;for(let i=3;i<data.length;i+=64){total++;if(data[i]===0)clear++;}return clear/total;});assert(previewArea>.1&&previewArea<.22,'미리 젖히는 것은 큰 조각 하나');
  await capture(`peel-short-${width}`);await page.mouse.up();assert.equal(await page.locator('.coupon-reveal').getAttribute('data-peel-progress'),'0','짧은 당김은 탄성 왕복 없이 바로 취소');assert.equal(await page.locator('.coupon-reveal').getAttribute('data-torn-area'),'0');assert.equal(await page.locator('.coupon-scrap').count(),0);
  assert.equal(await page.locator('.coupon-paper-surface').evaluate(c=>c.getContext('2d').getImageData(c.width*.2,c.height*.2,1,1).data[3]),255,'짧은 드래그는 종이가 다시 붙음');
  box=await page.locator('.coupon-tear-surface').boundingBox();x=box.x+box.width*.14;y=box.y+box.height*.14;await page.mouse.move(x,y);await page.mouse.down();await page.mouse.move(x-65,y-45,{steps:12});
  await page.waitForFunction(()=>Number(document.querySelector('.coupon-paper-flap').dataset.foldBackFaces)>0&&Number(document.querySelector('.coupon-paper-flap').dataset.foldFrontFaces)>0);
  assert.equal(await page.locator('.coupon-paper-flap').evaluate(e=>getComputedStyle(e).transform),'none','Canvas 내부에서 종이가 휘며 전체 평면 CSS 회전으로 대체하지 않음');
  assert.equal(await page.locator('.coupon-reveal').getAttribute('data-torn-area'),'0','놓기 전에는 실제 면적이 늘지 않음');await capture(`peel-large-${width}`);await page.mouse.up();
  assert.equal(await page.locator('.coupon-reveal').getAttribute('data-pieces'),'1');assert.equal(await page.locator('.coupon-scrap').count(),1);assert(Number(await page.locator('.coupon-reveal').getAttribute('data-torn-area'))>.13);
  const physical=await page.evaluate(()=>{const c=document.querySelector('.coupon-scrap'),p=document.querySelector('.coupon-parcel');return {scale:parseFloat(c.style.width)/c.width*2,expected:p.getBoundingClientRect().width/300,keyframes:c.getAnimations().flatMap(a=>a.effect.getKeyframes().map(f=>f.transform))};});assert(Math.abs(physical.scale-physical.expected)<.01,'조각은 원래 종이 크기를 유지');assert(physical.keyframes.every(t=>!/scale|skew/.test(t)),'떨어질 때 종이를 축소·늘리거나 비틀지 않음');
  const paperAlpha=await page.locator('.coupon-scrap').first().evaluate(c=>{const d=c.getContext('2d').getImageData(0,0,c.width,c.height).data;let opaque=0,painted=0;for(let i=3;i<d.length;i+=4){if(d[i]>0)painted++;if(d[i]>240)opaque++;}return opaque/painted;});assert(paperAlpha>.7,'접힌 조각의 종이 자체를 투명하게 지우지 않음');assert.equal(await page.locator('.coupon-scrap[data-curled=true]').count(),1);await capture(`detached-${width}`);
  await tearWithPointer(page);const pieces=Number(await page.locator('.coupon-reveal').getAttribute('data-pieces'));assert(pieces>=4&&pieces<=6);assert(Number(await page.locator('.coupon-reveal').getAttribute('data-torn-area'))>=.58);assert.equal(await page.locator('.coupon-scrap').count(),pieces+2);assert.equal(await page.locator('.coupon-scrap.is-remnant').count(),2);assert.equal(await page.locator('.coupon-prize h3').evaluate(e=>e===document.activeElement),true);assert.equal(await page.locator('.coupon-box-right').evaluate(e=>getComputedStyle(e).display==='none'),false);assert.equal(await page.locator('.coupon-box-right canvas').evaluate(e=>getComputedStyle(e).visibility),'hidden');
  await page.waitForFunction(()=>[...document.querySelectorAll('.coupon-scrap')].every(e=>e.getAnimations().length===0));assert.equal(await page.locator('.coupon-scrap').first().evaluate(e=>getComputedStyle(e).opacity),'1','떨어진 조각이 사라지지 않고 남음');await capture(`revealed-${width}`);await page.keyboard.press('Escape');
 }
 await page.emulateMedia({reducedMotion:'reduce'});await open('<img src=x onerror=alert(1)> 아주 긴 이름의 선물 '.repeat(5));await finishPaperWithKeyboard(page);assert.equal(await page.locator('.coupon-prize img').count(),0);assert.equal(await page.locator('.coupon-prize').evaluate(e=>getComputedStyle(e).animationName),'none');assert.equal(await page.locator('.coupon-scrap').first().evaluate(e=>e.getAnimations().length),0);
 for(const width of [320,360,375,412,414,768,1024,1280,1440,1920]){await page.setViewportSize({width,height:900});assert.equal(await page.locator('#modal').evaluate(e=>e.scrollWidth>e.clientWidth+1),false);assert.deepEqual(await page.evaluate(auditControls),[]);}
 await page.keyboard.press('Escape');await open('키보드 취소');await untieRibbon(page);await page.locator('.coupon-tear-surface').focus();await page.keyboard.press('Enter');await page.keyboard.press('ArrowRight');await page.keyboard.press('Escape');assert.equal(await page.locator('#modal[open]').count(),1);assert.equal(await page.locator('.coupon-reveal').getAttribute('data-torn-area'),'0');await page.keyboard.press('Escape');
 await page.emulateMedia({reducedMotion:'no-preference'});await open('터치 취소');await untieRibbon(page);const cdp=await page.context().newCDPSession(page),r=await page.locator('.coupon-tear-surface').boundingBox();const start={x:r.x+r.width*.3,y:r.y+r.height*.3};await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[start]});await cdp.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x:start.x+65,y:start.y+15}]});await cdp.send('Input.dispatchTouchEvent',{type:'touchCancel',touchPoints:[]});await page.waitForFunction(()=>document.querySelector('.coupon-reveal').dataset.peelProgress==='0');assert.equal(await page.locator('.coupon-reveal').getAttribute('data-torn-area'),'0');await page.keyboard.press('Escape');
 await page.emulateMedia({reducedMotion:'reduce'});await page.evaluate(async()=>{const original=HTMLCanvasElement.prototype.getContext;try{HTMLCanvasElement.prototype.getContext=()=>null;(await import('/js/components/random-coupon.js')).openRandomCouponParcel({itemName:'캔버스 없는 환경',itemCategory:'혜택'});}finally{HTMLCanvasElement.prototype.getContext=original;}});assert.equal(await page.locator('.is-canvas-unavailable').count(),1);await finishPaperWithKeyboard(page);assert.equal(await page.locator('.coupon-prize h3').innerText(),'캔버스 없는 환경');await page.keyboard.press('Escape');
 await open('닫기 전 작업');await untieRibbon(page);const activeBox=await page.locator('.coupon-tear-surface').boundingBox();await page.mouse.move(activeBox.x+30,activeBox.y+30);await page.mouse.down();await page.mouse.move(activeBox.x+100,activeBox.y+80,{steps:5});await page.evaluate(async()=>{(await import('/js/components/modal.js')).modal('다른 창','<p>안전한 새 내용</p>');});await page.mouse.up();assert.equal(await page.locator('.coupon-reveal').count(),0);assert.equal(await page.locator('#modal .dialog-body').innerText(),'안전한 새 내용');await page.keyboard.press('Escape');
 assert.deepEqual(errors,[]);console.log('PASS staged ribbon loops/arms/tag, large-piece live peel, short/cancel return, release-only area, inextensible creased paper, rigid box faces/ribbon returns, full-size scraps without recoil, 4–6 tears, keyboard/reduced motion, lifecycle and ten widths');
}finally{await browser?.close();server.closeAllConnections();await new Promise(r=>server.close(r));}
