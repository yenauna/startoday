import {finishPaperWithKeyboard,tearWithPointer} from './coupon-unwrapping.js';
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
 await page.addInitScript(()=>{const original=HTMLCanvasElement.prototype.getContext;HTMLCanvasElement.prototype.getContext=function(type,...args){return type.startsWith('webgl')?null:original.call(this,type,...args);};});
 await page.goto(url);await page.locator('.demo-login-entry').click();
 const open=async(name,category='함께 누리는 혜택')=>page.evaluate(async({name,category})=>(await import('/js/components/random-coupon.js')).openRandomCouponParcel({itemName:name,itemCategory:category}),{name,category});
 const capture=async name=>{if(!process.env.COUPON_SCREENSHOTS)return;mkdirSync(process.env.COUPON_SCREENSHOTS,{recursive:true});await page.screenshot({path:path.join(process.env.COUPON_SCREENSHOTS,name+'.png'),animations:'disabled'});};
 const short='우리 반 보드게임 쿠폰',long='친구와 함께 도서관에서 오래오래 읽고 싶은 특별한 책을 고르는 아주 긴 선물 이름 '.repeat(7).trim();
 for(const width of [320,360,375,412,414,768,1024,1280,1440,1920]){
  await page.setViewportSize({width,height:width===768?1024:width===1024?768:900});
  for(const name of [short,long]){
   await open(name);await finishPaperWithKeyboard(page);assert.equal(await page.locator('.coupon-reveal').getAttribute('data-renderer'),'fallback');
   assert.equal(await page.locator('.coupon-prize h3').innerText(),name);assert.equal(await page.locator('.coupon-prize h3').evaluate(e=>e===document.activeElement),true);
   const result=await page.locator('.coupon-prize').evaluate(card=>{
    const title=card.querySelector('h3'),header=card.querySelector('.coupon-ticket-heading'),medal=card.querySelector('.coupon-ticket-symbol'),footer=card.querySelector('.coupon-ticket-footer'),r=card.getBoundingClientRect(),t=title.getBoundingClientRect(),m=medal.getBoundingClientRect(),f=footer.getBoundingClientRect(),h=header.getBoundingClientRect();
    const problems=[];if(card.scrollWidth>card.clientWidth+1||title.scrollWidth>title.clientWidth+1)problems.push('horizontal text overflow');
    if(t.height<20||t.top<m.bottom-1||t.bottom>f.top+1||h.top<r.top||f.bottom>r.bottom+1||t.left<r.left||t.right>r.right+1)problems.push('title or ornament collision');
    const css=getComputedStyle(card),seal=getComputedStyle(card.querySelector('.coupon-ticket-seal')),titleCSS=getComputedStyle(title),categoryCSS=getComputedStyle(card.querySelector('.coupon-ticket-category'));
    if(parseFloat(titleCSS.fontSize)<18||parseFloat(categoryCSS.fontSize)<15||categoryCSS.color!=='rgb(26, 18, 11)')problems.push('gift name/category too small or low contrast');
    if(!css.backgroundImage.includes('data:image/svg+xml'))problems.push('cotton texture missing');
    if(Number(seal.opacity)>.1||seal.pointerEvents!=='none')problems.push('watermark too strong or interactive');
    if(card.querySelectorAll('.coupon-ticket-corner').length!==4)problems.push('corners missing');
    return {problems,scrollHeight:title.scrollHeight,clientHeight:title.clientHeight,overflow:getComputedStyle(title).overflowY,shadow:css.boxShadow};
   });
   assert.deepEqual(result.problems,[],width+'px '+(name===short?'short':'long'));assert(result.shadow.includes('inset'));
   if(name===long){assert(result.scrollHeight>result.clientHeight);assert.equal(result.overflow,'auto');await page.keyboard.press('End');await page.waitForFunction(()=>document.querySelector('.coupon-ticket-name').scrollTop>0);}
   else{assert(result.scrollHeight<=result.clientHeight+1,'ordinary name fits '+width);if([320,375,768,1440].includes(width))await capture('ticket-'+width);}
   assert.equal(await page.locator('#modal').evaluate(e=>e.scrollWidth>e.clientWidth+1),false);assert.deepEqual(await page.evaluate(auditControls),[]);
   await page.keyboard.press('Escape');
  }
 }
 await page.setViewportSize({width:1440,height:1000});await page.emulateMedia({reducedMotion:'no-preference'});await open(short);await finishPaperWithKeyboard(page);
 const foil=await page.locator('.coupon-prize').evaluate(e=>{const c=getComputedStyle(e,'::after');return {name:c.animationName,count:c.animationIterationCount};});assert.equal(foil.name,'coupon-ticket-foil-sweep');assert.equal(foil.count,'1');
 await page.locator('.coupon-prize').evaluate(async e=>{await Promise.all(e.getAnimations({subtree:true}).map(a=>a.finished));});assert.equal(await page.locator('.coupon-prize').evaluate(e=>getComputedStyle(e,'::after').opacity),'0','gold highlight ends after one pass');
 await page.emulateMedia({reducedMotion:'reduce'});assert.equal(await page.locator('.coupon-prize').evaluate(e=>getComputedStyle(e,'::after').animationName),'none');await page.keyboard.press('Escape');
 await open('<img src=x onerror=alert(1)> & "선물"');await finishPaperWithKeyboard(page);assert.equal(await page.locator('.coupon-prize img').count(),0);assert.equal(await page.locator('.coupon-ticket-name').innerText(),'<img src=x onerror=alert(1)> & "선물"');await page.keyboard.press('Escape');
 await page.setViewportSize({width:375,height:900});await page.evaluate(async()=>(await import('/js/components/random-coupon.js')).openRandomCouponReveal({itemName:'캡슐의 선명한 기본 카드',itemCategory:'친구와 함께 누리는 아주 특별한 혜택'},'capsule'));await page.locator('.capsule-reveal[data-renderer=fallback]').waitFor();assert.equal(await page.locator('.coupon-ticket-name').innerText(),'캡슐의 선명한 기본 카드');assert(parseFloat(await page.locator('.coupon-ticket-category').evaluate(e=>getComputedStyle(e).fontSize))>=15);assert.equal(await page.locator('#modal').evaluate(e=>e.scrollWidth>e.clientWidth+1),false);await page.keyboard.press('Escape');
 for(const width of [1440,375]){await page.setViewportSize({width,height:900});await open(short);await tearWithPointer(page,{touch:width===375});assert.equal(await page.locator('.coupon-ticket-name').innerText(),short);await capture(width===1440?'gift-ticket-desktop':'gift-ticket-mobile');await page.keyboard.press('Escape');}
 assert.deepEqual(errors,[]);
 console.log('PASS WebGL-unavailable card: cotton stock/ornaments, full escaped names, keyboard-readable long names, one-off foil/reduced motion, controls and ten widths');
}finally{await browser?.close();server.closeAllConnections();await new Promise(r=>server.close(r));}
