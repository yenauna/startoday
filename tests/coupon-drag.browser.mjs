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
 browser=await chromium.launch({executablePath:process.env.CHROMIUM_EXECUTABLE_PATH||'/usr/bin/chromium',headless:true,args:['--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
 const page=await browser.newPage({viewport:{width:1440,height:1000},reducedMotion:'reduce'}),errors=[],shaderErrors=[];page.setDefaultTimeout(60000);page.on('pageerror',e=>errors.push(e.message));page.on('console',msg=>{if(/shader error|VALIDATE_STATUS|GL_INVALID|SHADER_INFO_LOG/i.test(msg.text()))shaderErrors.push(msg.text());});
 const engineRequests=[];page.on('request',request=>{if(request.url().includes('coupon-three-'))engineRequests.push(request.url());});
 await page.goto(url);await page.locator('.demo-login-entry').click();assert.equal(engineRequests.length,0,'the 3D engine is not loaded for the dashboard');
 const capture=async name=>{if(!process.env.COUPON_SCREENSHOTS)return;mkdirSync(process.env.COUPON_SCREENSHOTS,{recursive:true});await page.screenshot({path:path.join(process.env.COUPON_SCREENSHOTS,name+'.png'),animations:'disabled'});};
 const open=async(name='우리 반 보드게임 쿠폰')=>page.evaluate(async name=>(await import('/js/components/random-coupon.js')).openRandomCouponParcel({itemName:name,itemCategory:'함께 누리는 혜택'}),name);

 const ready=async()=>{await page.waitForFunction(()=>document.querySelector('.coupon-reveal')?.dataset.renderer!=='loading');assert.equal(await page.locator('.coupon-reveal').getAttribute('data-renderer'),'webgl');await page.waitForFunction(()=>Number(document.querySelector('.coupon-webgl')?.dataset.frames)>0);};

 for(const [width,touch] of [[1440,false],[375,true]]){
  await page.setViewportSize({width,height:1000});await page.emulateMedia({reducedMotion:'no-preference'});await open();await ready();await untieRibbon(page);
  const surface=page.locator('.coupon-tear-surface'),box=await surface.boundingBox(),x=box.x+box.width*.5,y=box.y+box.height*.45,cdp=touch?await page.context().newCDPSession(page):null;
  await surface.evaluate(e=>e.addEventListener('pointerdown',event=>window.couponPointer=event.pointerId,{once:true}));
  if(touch)await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x,y}]});else{await page.mouse.move(x,y);await page.mouse.down();}
  let previousArea=0,previousProgress=0;
  for(const delta of [170,280,420]){
   if(touch){for(let i=1;i<=6;i++){const from=delta===170?0:delta===280?170:280;await cdp.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x,y:y+from+(delta-from)*i/6}]});}}else await page.mouse.move(x,y+delta,{steps:8});
   await page.waitForFunction(prior=>Number(document.querySelector('.coupon-webgl').dataset.peelArea)>prior+.01,previousArea);
   const progress=Number(await page.locator('.coupon-reveal').getAttribute('data-peel-progress')),area=Number(await page.locator('.coupon-webgl').getAttribute('data-peel-area'));
   assert(progress>previousProgress&&progress>1);assert(area>previousArea);assert.equal(await page.locator('.coupon-reveal').getAttribute('data-pieces'),'0');assert.equal(await page.locator('.coupon-reveal').getAttribute('data-torn-area'),'0');assert.equal(await surface.evaluate(e=>e.hasPointerCapture(window.couponPointer)),true);previousArea=area;previousProgress=progress;
  }
  assert(previousArea>=.58);await capture('long-pull-'+width);
  if(touch)await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});else await page.mouse.up();
  await page.locator('.coupon-reveal.is-revealed').waitFor();assert.equal(await page.locator('.coupon-reveal').getAttribute('data-pieces'),'1');await page.waitForFunction(()=>Number(document.querySelector('.coupon-webgl').dataset.cardDepth)>.89&&document.querySelector('.coupon-webgl').dataset.moving==='false');await capture('readable-card-'+width);
  const title=await page.locator('.coupon-prize h3').innerText();assert.equal(title,'우리 반 보드게임 쿠폰');console.log('PASS continuous '+(touch?'touch':'mouse')+' drag beyond 420px, growing area and release-only reveal',width);
  if(width===1440)await page.keyboard.press('Escape');
 }
 await page.emulateMedia({reducedMotion:'reduce'});
 const spec=await page.evaluate(async()=>{const C=await import('/js/components/coupon-card.js');const {createCouponTextures}=await import('/js/components/coupon-paper.js');const t=createCouponTextures({itemName:'보드게임 쿠폰',itemCategory:'혜택'}).ticket,d=t.getContext('2d').getImageData(0,0,t.width,t.height).data;let ink=0;for(let i=0;i<d.length;i+=4)if(d[i]===35&&d[i+1]===23&&d[i+2]===12)ink++;return {width:t.width,height:t.height,ink,font:C.TICKET_NAME_SIZE,stock:C.CARD_WIDTH,textureWidth:C.TICKET_WIDTH};});assert(spec.width>=1024&&spec.height>=1280);assert(spec.ink>1000);
 for(const width of [320,360,375,412,414,768,1024,1280,1440,1920]){
  const frames=await page.locator('.coupon-webgl').getAttribute('data-frames');await page.setViewportSize({width,height:width===768?1024:width===1024?768:900});await page.waitForFunction(old=>document.querySelector('.coupon-webgl').dataset.frames!==old,frames);
  const card=await page.locator('.coupon-tear-surface').boundingBox(),canvas=await page.locator('.coupon-parcel').boundingBox();assert(card.width>canvas.width*.85||card.height>canvas.height*.81);assert(Math.abs(card.width/card.height-spec.stock/3.34)<.025);assert(card.x>=canvas.x-1&&card.x+card.width<=canvas.x+canvas.width+1);assert(card.y>=canvas.y-1&&card.y+card.height<=canvas.y+canvas.height+1);assert(card.width*(2.64/spec.stock)*spec.font/spec.textureWidth>=20);assert.equal(await page.locator('#modal').evaluate(e=>e.scrollWidth>e.clientWidth+1),false);assert.deepEqual(await page.evaluate(auditControls),[]);
 }
 await page.keyboard.press('Escape');await page.setViewportSize({width:375,height:1000});await page.emulateMedia({reducedMotion:'no-preference'});await open('긴 터치 취소');await ready();await untieRibbon(page);
 const box=await page.locator('.coupon-tear-surface').boundingBox(),x=box.x+box.width*.5,y=box.y+box.height*.45,cdp=await page.context().newCDPSession(page);await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x,y}]});await cdp.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x,y:y+420}]});await page.waitForFunction(()=>Number(document.querySelector('.coupon-webgl').dataset.peelArea)>=.58);await cdp.send('Input.dispatchTouchEvent',{type:'touchCancel',touchPoints:[]});assert.equal(await page.locator('.coupon-reveal').getAttribute('data-pieces'),'0');assert.equal(await page.locator('.coupon-reveal').getAttribute('data-torn-area'),'0');assert.equal(await page.locator('.coupon-reveal.is-peeling').count(),0);
 await page.emulateMedia({reducedMotion:'reduce'});await page.locator('.coupon-tear-surface').focus();await page.keyboard.press('Home');await page.keyboard.press('Enter');for(let i=0;i<24;i++)await page.keyboard.press('ArrowDown');assert(Number(await page.locator('.coupon-reveal').getAttribute('data-peel-progress'))>3);assert.equal(await page.locator('.coupon-reveal').getAttribute('data-pieces'),'0');await page.keyboard.press('Escape');assert.equal(await page.locator('#modal[open]').count(),1);assert.equal(await page.locator('.coupon-reveal').getAttribute('data-torn-area'),'0');await finishPaperWithKeyboard(page);assert.equal(await page.locator('.coupon-prize h3').innerText(),'긴 터치 취소');assert.deepEqual(errors,[]);assert.deepEqual(shaderErrors,[]);
 console.log('PASS sharp high-resolution ink, large frontal card in ten widths, long touch/keyboard cancellation, reduced motion and shader validity');
}finally{await browser?.close();server.closeAllConnections();await new Promise(r=>server.close(r));}
