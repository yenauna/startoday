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
 browser=await chromium.launch({executablePath:process.env.CHROMIUM_EXECUTABLE_PATH||'/usr/bin/chromium',headless:true,args:['--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
 const page=await browser.newPage({viewport:{width:1440,height:1000},reducedMotion:'reduce'}),errors=[],shaderErrors=[];page.setDefaultTimeout(60000);page.on('pageerror',e=>errors.push(e.message));page.on('console',msg=>{if(/shader error|VALIDATE_STATUS|GL_INVALID|SHADER_INFO_LOG/i.test(msg.text()))shaderErrors.push(msg.text());});
 const engineRequests=[];page.on('request',request=>{if(request.url().includes('coupon-three-'))engineRequests.push(request.url());});
 await page.goto(url);await page.locator('.demo-login-entry').click();assert.equal(engineRequests.length,0,'the 3D engine is not loaded for the dashboard');
 const capture=async name=>{if(!process.env.COUPON_SCREENSHOTS)return;mkdirSync(process.env.COUPON_SCREENSHOTS,{recursive:true});await page.screenshot({path:path.join(process.env.COUPON_SCREENSHOTS,name+'.png'),animations:'disabled'});};
 const open=async(name='우리 반 보드게임 쿠폰')=>page.evaluate(async name=>(await import('/js/components/random-coupon.js')).openRandomCouponParcel({itemName:name,itemCategory:'함께 누리는 혜택'}),name);

 const ready=async()=>{await page.waitForFunction(()=>document.querySelector('.coupon-reveal')?.dataset.renderer!=='loading');assert.equal(await page.locator('.coupon-reveal').getAttribute('data-renderer'),'webgl');await page.waitForFunction(()=>Number(document.querySelector('.coupon-webgl')?.dataset.frames)>0);};
 for(const width of [1440,375]){
  await page.setViewportSize({width,height:1000});await page.emulateMedia({reducedMotion:'no-preference'});await open();await ready();console.log('WebGL ready',width);
  assert.equal(await page.locator('.coupon-box-top,.coupon-box-right,.coupon-strip,.coupon-peel-meter,.coupon-paper-surface,.coupon-paper-flap').count(),0);
  assert.equal(await page.locator('.coupon-webgl').evaluate(c=>c.getContext('webgl2') instanceof WebGL2RenderingContext),true);
  assert.equal(await page.locator('.coupon-webgl').getAttribute('data-shadow-type'),'2','actual PCFSoftShadowMap is enabled');
  assert(Number(await page.locator('.coupon-webgl').getAttribute('data-triangles'))>3000);await capture(`wrapped-${width}`);
  const beforeUntie=Number(await page.locator('.coupon-webgl').getAttribute('data-frames'));
  await page.evaluate(()=>{window.couponTransitionStates=[];window.couponStateObserver=new MutationObserver(records=>records.forEach(r=>window.couponTransitionStates.push(r.oldValue,r.target.dataset.unwrapping)));window.couponStateObserver.observe(document.querySelector('.coupon-reveal'),{attributes:true,attributeFilter:['data-unwrapping'],attributeOldValue:true});});
  await page.getByRole('button',{name:'리본 풀기',exact:true}).click();await page.locator('.coupon-reveal[data-unwrapping=paper]').waitFor();assert((await page.evaluate(()=>{window.couponStateObserver.disconnect();return window.couponTransitionStates;})).includes('untying'));assert(Number(await page.locator('.coupon-webgl').getAttribute('data-frames'))>beforeUntie+1);await capture(`unbound-${width}`);console.log('Ribbon unbound',width);
  let box=await page.locator('.coupon-tear-surface').boundingBox(),x=box.x+box.width*.18,y=box.y+box.height*.2;
  await page.mouse.click(x,y);assert.equal(await page.locator('.coupon-reveal').getAttribute('data-torn-area'),'0');
  await page.mouse.move(x,y);await page.mouse.down();await page.mouse.move(x+20,y+8,{steps:5});await page.locator('.coupon-reveal.is-peeling').waitFor();
  assert.equal(await page.locator('.coupon-reveal').getAttribute('data-torn-area'),'0');await page.waitForFunction(()=>Number(document.querySelector('.coupon-webgl').dataset.peelDepth)>0);await page.mouse.up();
  assert.equal(await page.locator('.coupon-reveal').getAttribute('data-peel-progress'),'0');assert.equal(await page.locator('.coupon-reveal').getAttribute('data-torn-area'),'0');
  box=await page.locator('.coupon-tear-surface').boundingBox();x=box.x+box.width*.18;y=box.y+box.height*.2;
  await page.mouse.move(x,y);await page.mouse.down();await page.mouse.move(x-65,y-45,{steps:10});await page.waitForFunction(()=>Number(document.querySelector('.coupon-webgl').dataset.peelDepth)>.2);await capture(`peel-${width}`);await page.mouse.up();
  assert.equal(await page.locator('.coupon-reveal').getAttribute('data-pieces'),'1');await page.waitForFunction(()=>Number(document.querySelector('.coupon-webgl').dataset.scraps)===1);
  await capture(`detached-${width}`);console.log('Piece detached',width);await tearWithPointer(page);const pieces=Number(await page.locator('.coupon-reveal').getAttribute('data-pieces'));assert(pieces>=4&&pieces<=7);assert(Number(await page.locator('.coupon-reveal').getAttribute('data-torn-area'))>=.58);
  assert.equal(await page.locator('.coupon-prize h3').evaluate(e=>e===document.activeElement),true);await page.waitForFunction(()=>Number(document.querySelector('.coupon-webgl').dataset.cardDepth)>.89&&document.querySelector('.coupon-webgl').dataset.moving==='false');
  assert(Number(await page.locator('.coupon-webgl').getAttribute('data-scraps'))>pieces);await capture(`revealed-${width}`);console.log('Card revealed',width);
  const priorTilt=await page.locator('.coupon-webgl').getAttribute('data-tilt'),r=await page.locator('.coupon-parcel').boundingBox();await page.mouse.move(r.x+r.width*.88,r.y+r.height*.35);await page.waitForFunction(old=>document.querySelector('.coupon-webgl').dataset.tilt!==old,priorTilt);await page.mouse.move(r.x-2,r.y-2);await page.waitForFunction(()=>document.querySelector('.coupon-webgl').dataset.moving==='false');
  const frames=await page.locator('.coupon-webgl').getAttribute('data-frames');await page.waitForTimeout(180);assert.equal(await page.locator('.coupon-webgl').getAttribute('data-frames'),frames,'idle scene does not render a perpetual loop');assert.deepEqual(await page.evaluate(auditControls),[]);await page.keyboard.press('Escape');
 }
 await page.emulateMedia({reducedMotion:'reduce'});await open('모션 축소 선물');await ready();await finishPaperWithKeyboard(page);await page.waitForFunction(()=>Number(document.querySelector('.coupon-webgl').dataset.cardDepth)>.89);assert.equal(await page.locator('.coupon-webgl').getAttribute('data-tilt'),'0.0000,0.0000');assert.equal(await page.locator('.coupon-webgl').getAttribute('data-moving'),'false');await page.keyboard.press('Escape');
 await open('키보드 취소');await ready();await untieRibbon(page);await page.locator('.coupon-tear-surface').focus();await page.keyboard.press('Enter');await page.keyboard.press('ArrowRight');await page.keyboard.press('Escape');assert.equal(await page.locator('#modal[open]').count(),1);assert.equal(await page.locator('.coupon-reveal').getAttribute('data-torn-area'),'0');await page.keyboard.press('Escape');
 for(const width of [320,360,375,412,414,768,1024,1280,1440,1920]){
  await page.setViewportSize({width,height:width===768?1024:900});await open();await ready();console.log('WebGL ready',width);await finishPaperWithKeyboard(page);assert.equal(await page.locator('.coupon-prize h3').innerText(),'우리 반 보드게임 쿠폰');assert.equal(await page.locator('#modal').evaluate(e=>e.scrollWidth>e.clientWidth+1),false);assert.deepEqual(await page.evaluate(auditControls),[]);await page.keyboard.press('Escape');
 }
 await open('닫기 전 작업');await ready();await untieRibbon(page);await page.locator('.coupon-tear-surface').focus();await page.keyboard.press('Enter');await page.keyboard.press('ArrowRight');await page.evaluate(async()=>{(await import('/js/components/modal.js')).modal('다른 창','<p>안전한 새 내용</p>');});assert.equal(await page.locator('.coupon-webgl').count(),0);await page.keyboard.press('Escape');
 await open('컨텍스트 복구');await ready();await page.locator('.coupon-webgl').evaluate(c=>c.getContext('webgl2').getExtension('WEBGL_lose_context').loseContext());await page.locator('.coupon-reveal[data-renderer=fallback]').waitFor();assert.equal(await page.locator('.coupon-prize h3').innerText(),'컨텍스트 복구');assert.equal(await page.locator('.coupon-webgl').count(),0);await page.keyboard.press('Escape');
 await page.evaluate(()=>{window.originalContext=HTMLCanvasElement.prototype.getContext;HTMLCanvasElement.prototype.getContext=function(type,...args){return type.startsWith('webgl')?null:window.originalContext.call(this,type,...args);};});await open('<img src=x onerror=alert(1)> WebGL 없는 선물');await page.locator('.coupon-reveal[data-renderer=fallback]').waitFor();assert.equal(await page.locator('.coupon-prize img').count(),0);assert.equal(await page.locator('.coupon-prize h3').innerText(),'<img src=x onerror=alert(1)> WebGL 없는 선물');assert.equal(await page.locator('.coupon-prize h3').evaluate(e=>e===document.activeElement),true);await page.evaluate(()=>HTMLCanvasElement.prototype.getContext=window.originalContext);await page.keyboard.press('Escape');
 await open('<img src=x onerror=alert(1)> '+('친구와 함께 사용하는 아주 긴 선물 이름 '.repeat(12)).trim());await ready();await finishPaperWithKeyboard(page);assert.equal(await page.locator('.coupon-prize img').count(),0);assert((await page.locator('.coupon-ticket-name').innerText()).endsWith('아주 긴 선물 이름'));assert.equal(await page.locator('#modal').evaluate(e=>e.scrollWidth>e.clientWidth+1),false);await page.keyboard.press('Escape');
 assert.equal(engineRequests.length,1,'reopening the parcel reuses the loaded engine module');
 const failed=await browser.newPage({viewport:{width:375,height:900}});failed.setDefaultTimeout(20000);failed.on('pageerror',e=>errors.push(e.message));await failed.route('**/vendor/coupon-three-*',route=>route.abort());await failed.goto(url);await failed.locator('.demo-login-entry').click();await failed.evaluate(async()=>(await import('/js/components/random-coupon.js')).openRandomCouponParcel({itemName:'엔진을 불러오지 못한 선물',itemCategory:'혜택'}));await failed.locator('.coupon-reveal[data-renderer=fallback]').waitFor();assert.equal(await failed.locator('.coupon-prize h3').innerText(),'엔진을 불러오지 못한 선물');await failed.close();
 const closed=await browser.newPage({viewport:{width:375,height:900}});closed.setDefaultTimeout(20000);closed.on('pageerror',e=>errors.push(e.message));await closed.route('**/vendor/coupon-three-*',async route=>{await new Promise(r=>setTimeout(r,200));await route.continue();});await closed.goto(url);await closed.locator('.demo-login-entry').click();await closed.evaluate(async()=>{(await import('/js/components/random-coupon.js')).openRandomCouponParcel({itemName:'로드 중 닫은 선물'});(await import('/js/components/modal.js')).modal('새 창','<p>다른 작업</p>');});await closed.waitForTimeout(500);assert.equal(await closed.locator('.coupon-webgl').count(),0);assert.equal(await closed.locator('#modal .dialog-body').innerText(),'다른 작업');await closed.close();
 assert.deepEqual(errors,[]);assert.deepEqual(shaderErrors,[]);console.log('PASS real WebGL2/PBR/PCF soft shadows, ribbon mesh unbinding, ray-picked 3D bending/holes/scraps, raised card/tilt, demand rendering, keyboard/reduced motion, context/import failure, escaped long names, async disposal and ten widths');
}finally{await browser?.close();server.closeAllConnections();await new Promise(r=>server.close(r));}
