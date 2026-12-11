import assert from 'node:assert/strict';
import http from 'node:http';
import {readFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import {fileURLToPath} from 'node:url';
import path from 'node:path';
import * as C from '../js/core.js';
import {finishPaperWithKeyboard} from './coupon-unwrapping.js';
import {finishCapsuleWithKeyboard} from './capsule-opening.js';

const {chromium}=createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE||'playwright');
const root=path.resolve(fileURLToPath(new URL('..',import.meta.url))),out=path.join(root,'dist');
const server=http.createServer((req,res)=>{
 const pathname=new URL(req.url,'http://localhost').pathname;
 if(pathname==='/config.js'){res.setHeader('Content-Type','text/javascript');res.end('window.STARTODAY_CONFIG={};');return;}
 if(pathname==='/standalone.html'){res.setHeader('Content-Type','text/html');res.end(readFileSync(path.join(root,'startoday-demo.html')));return;}
 const file=path.resolve(out,'.'+(pathname==='/'?'/index.html':pathname));if(!file.startsWith(out+path.sep)){res.writeHead(403).end();return;}
 try{res.setHeader('Content-Type',({'.js':'text/javascript','.css':'text/css','.woff2':'font/woff2','.png':'image/png','.jpg':'image/jpeg','.webp':'image/webp','.svg':'image/svg+xml','.json':'application/json'})[path.extname(file)]||'text/html');res.end(readFileSync(file));}catch{res.writeHead(404).end();}
});
await new Promise(r=>server.listen(0,'127.0.0.1',r));
let browser;
try{
 browser=await chromium.launch({executablePath:process.env.CHROMIUM_EXECUTABLE_PATH||'/usr/bin/chromium',headless:true,args:['--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
 let fixture=C.demoDB();fixture.economy_tx=[];fixture.shop_items=[{id:C.uid(),name:'배포본 선물권',category:'혜택',price:21,stock:3,randomCouponEligible:true}];fixture.settings[0].randomCoupon={enabled:true,title:'배포본 랜덤 선물',price:7};const studentId=fixture.students[0].id;fixture=C.applyOps(fixture,C.teacherBalanceAdjustOps(fixture,studentId,50));
 for(const [mode,url,width,openingMode] of [['site',`http://127.0.0.1:${server.address().port}`,1440,'box'],['standalone',`http://127.0.0.1:${server.address().port}/standalone.html`,375,'box'],['site',`http://127.0.0.1:${server.address().port}`,375,'capsule'],['standalone',`http://127.0.0.1:${server.address().port}/standalone.html`,768,'capsule']]){
  const page=await browser.newPage({viewport:{width,height:1000},reducedMotion:'reduce'}),errors=[],engineRequests=[];page.setDefaultTimeout(60000);page.on('pageerror',e=>errors.push(e.message));page.on('request',r=>{if(/(?:coupon|capsule)-scene-/.test(r.url()))engineRequests.push(r.url());});
  await page.addInitScript(data=>localStorage.setItem('startoday-demo-v1',JSON.stringify(data)),{...fixture,settings:[{...fixture.settings[0],randomCoupon:{...fixture.settings[0].randomCoupon,openingMode}}]});
  await page.goto(url);await page.locator('.demo-login-entry').click();await page.locator('.student-detail-open').first().click();await page.getByRole('button',{name:'학생 화면으로 보기',exact:true}).click();await page.locator('.student-shell').waitFor();await page.getByRole('button',{name:'모으기',exact:true}).click();await page.getByRole('button',{name:'상점',exact:true}).click();assert.equal(engineRequests.length,0,'no 3D request before purchasing');
  await page.getByRole('button',{name:'랜덤 쿠폰 구매하기',exact:true}).click();await page.locator('#modal [data-slide-action]').press('Enter');if(openingMode==='capsule'){await page.locator('.capsule-reveal[data-renderer=webgl]').waitFor();await finishCapsuleWithKeyboard(page);}else{await page.locator('.coupon-reveal[data-renderer=webgl]').waitFor();await page.waitForFunction(()=>Number(document.querySelector('.coupon-webgl')?.dataset.frames)>0);await finishPaperWithKeyboard(page);}assert.equal(await page.locator('.coupon-prize h3').innerText(),'배포본 선물권');
  const saved=await page.evaluate(()=>JSON.parse(localStorage.getItem('startoday-demo-v1')));assert.equal(C.studentBalance(saved,studentId),43);assert.equal(saved.economy_tx.filter(t=>t.type==='구매').length,1);assert.equal(saved.shop_items[0].stock,2);assert.equal(await page.locator('#modal').evaluate(e=>e.scrollWidth>e.clientWidth+1),false);assert.equal(engineRequests.length,mode==='site'?1:0);
  assert.deepEqual(errors,[]);await page.close();console.log('PASS bundled '+mode+'/'+openingMode+': real purchase, one charge/stock decrement, WebGL card, keyboard reveal and lazy engine');
 }
}finally{await browser?.close();server.closeAllConnections();await new Promise(r=>server.close(r));}
