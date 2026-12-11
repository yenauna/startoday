import assert from 'node:assert/strict';
import http from 'node:http';
import {readFileSync,mkdirSync} from 'node:fs';
import {createRequire} from 'node:module';
import {fileURLToPath} from 'node:url';
import path from 'node:path';
import {auditControls} from './control-audit.js';
import {auditPorcelain} from './porcelain-audit.js';
const {chromium}=createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE||'playwright');
const root=path.resolve(fileURLToPath(new URL('..',import.meta.url)));
const server=http.createServer((req,res)=>{
 const pathname=new URL(req.url,'http://localhost').pathname;
 if(pathname==='/config.js'){res.setHeader('Content-Type','text/javascript');res.end('window.STARTODAY_CONFIG={};');return;}
 const file=path.resolve(root,'.'+(pathname==='/'?'/index.html':pathname));
 if(!file.startsWith(root+path.sep)){res.writeHead(403).end();return;}
 try{res.setHeader('Content-Type',file.endsWith('.js')?'text/javascript':file.endsWith('.css')?'text/css':file.endsWith('.svg')?'image/svg+xml':file.endsWith('.jpg')?'image/jpeg':'text/html');res.end(readFileSync(file));}catch{res.writeHead(404).end();}
});
await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
let browser;
try{
 browser=await chromium.launch({executablePath:process.env.CHROMIUM_EXECUTABLE_PATH||'/usr/bin/chromium',headless:true,args:['--no-sandbox']});
 const errors=[];
 for(const width of [375,412,768,1440]){
  const page=await browser.newPage({viewport:{width,height:960},reducedMotion:'reduce'});page.setDefaultTimeout(10000);page.on('pageerror',error=>errors.push(error.message));
  const verify=async name=>{
   assert.deepEqual(await page.evaluate(auditPorcelain),[],name+' colors '+width);
   assert.deepEqual(await page.evaluate(auditControls),[],name+' controls '+width);
   assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth+1),false,name+' overflow '+width);
   const metrics=await page.locator('dialog[open]').evaluate(e=>{const s=getComputedStyle(e,'::backdrop'),h=e.querySelector('.dialog-head'),title=h.querySelector('h2,h3,strong'),t=getComputedStyle(title);return {backdrop:s.backgroundColor,blur:s.backdropFilter,head:h.getBoundingClientRect().height,font:t.fontSize,weight:t.fontWeight,buttons:[...e.querySelectorAll('.dialog-foot button:not(.slide-action):not(.ui-icon-button)')].map(b=>b.getBoundingClientRect().height)};});
   assert.match(metrics.backdrop,/0\.06\)/);assert.equal(metrics.blur,'blur(3px)');assert.equal(metrics.head,width<=560?50:52);assert.equal(metrics.font,width<=560?'17px':'18px');assert.equal(metrics.weight,'700');assert(metrics.buttons.every(height=>height===40));
   if(process.env.PORCELAIN_SHOTS){mkdirSync(process.env.PORCELAIN_SHOTS,{recursive:true});await page.screenshot({path:path.join(process.env.PORCELAIN_SHOTS,`${width}-${name}.png`)});}
  };
  await page.goto(`http://127.0.0.1:${server.address().port}`);await page.locator('.demo-login-entry').click();
  await page.evaluate(async()=>{const C=await import('/js/core.js'),{store}=await import('/js/shared/state.js');store.db.shop_items=[{id:'audit-item',name:'친구와 함께하는 보드게임 시간',category:'함께 누리는 혜택',price:10,stock:5}];store.db=C.applyOps(store.db,C.teacherBalanceAdjustOps(store.db,store.db.students[0].id,100));localStorage.setItem('startoday-demo-v1',JSON.stringify(store.db));(await import('/js/app.js')).render();});
  await page.locator('.teacher-header-actions').getByRole('button',{name:'빠른 기록',exact:true}).click();await page.locator('#quick-modal[open]').waitFor();await verify('quick-record');
  const praise=await page.locator('#quick-modal .record-praise').evaluate(e=>getComputedStyle(e).backgroundColor),advice=await page.locator('#quick-modal .record-advice').evaluate(e=>getComputedStyle(e).backgroundColor);assert.notEqual(praise,advice,'칭찬·조언 의미색은 유지한다');await page.keyboard.press('Escape');
  await page.evaluate(async()=>(await import('/js/app.js')).navigate('살림'));await page.locator('.economy-salary-open').click();await verify('salary');await page.keyboard.press('Escape');
  await page.evaluate(async()=>{const {store}=await import('/js/shared/state.js');await(await import('/js/tabs/student-view.js')).previewStudent(store.db.students[0].id);});await page.getByRole('button',{name:'모으기',exact:true}).click();await page.getByRole('button',{name:'상점',exact:true}).click();await page.getByRole('button',{name:'구매하기',exact:true}).click();await page.locator('#modal[open] [data-slide-action]').waitFor();await verify('purchase');
  const fill=await page.locator('.slide-action-fill').evaluate(e=>getComputedStyle(e).backgroundImage);for(const color of fill.matchAll(/rgba?\(([^)]+)\)/g)){const [r,g,b]=color[1].split(',').map(Number);assert(r+3>=b&&g+3>=b,'지급 확인 트랙은 공통 웜 뉴트럴 색상');}
  const before=await page.evaluate(async()=>JSON.stringify((await import('/js/shared/state.js')).store.db.economy_tx));const slider=await page.locator('[data-slide-action]').boundingBox();await page.mouse.move(slider.x+20,slider.y+slider.height/2);await page.mouse.down();await page.mouse.move(slider.x+slider.width*.5,slider.y+slider.height/2,{steps:6});await verify('purchase-progress');await page.mouse.up();assert.equal(await page.evaluate(async()=>JSON.stringify((await import('/js/shared/state.js')).store.db.economy_tx)),before,'짧은 끌기는 결제하지 않는다');await page.keyboard.press('Escape');
  await page.close();
 }
 assert.deepEqual(errors,[]);console.log('PASS porcelain quick/salary/payment modals: 375/412/768/1440, warm controls, semantic record colors, shared head/backdrop/footer, partial drag without payment, no overflow or page errors');
}finally{await browser?.close();server.closeAllConnections();await new Promise(resolve=>server.close(resolve));}
