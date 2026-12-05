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
 try{res.setHeader('Content-Type',file.endsWith('.js')?'text/javascript':file.endsWith('.css')?'text/css':file.endsWith('.png')?'image/png':file.endsWith('.svg')?'image/svg+xml':'text/html');res.end(readFileSync(file));}catch{res.writeHead(404).end();}
});
await new Promise(r=>server.listen(0,'127.0.0.1',r));
let browser;
try{
 browser=await chromium.launch({executablePath:process.env.CHROMIUM_EXECUTABLE_PATH||'/usr/bin/chromium',headless:true,args:['--no-sandbox']});const page=await browser.newPage({viewport:{width:375,height:900},hasTouch:true,reducedMotion:'reduce'}),errors=[];page.on('pageerror',e=>errors.push(e.message));page.setDefaultTimeout(15000);await page.goto(`http://127.0.0.1:${server.address().port}`);
 await page.evaluate(async()=>{
  const C=await import('/js/core.js'),{store}=await import('/js/shared/state.js'),view=await import('/js/tabs/student-view.js');let d=C.initialDB();d.students=[{id:'remote',no:1,name:'가온'}];Object.assign(d.settings[0],{schoolName:'가상쿠폰학교',grade:5,classGroup:'1',classConstitution:'제1편 원격 헌법\n서로 존중하는 반\n제2편 배움\n함께 배운다.',randomCoupon:{enabled:true,title:'반짝 원격 선물',price:7}});d.shop_items=[{id:C.uid(),name:'원격 쿠폰',category:'혜택',price:30,stock:2,randomCouponEligible:true}];d=C.applyOps(d,C.teacherBalanceAdjustOps(d,'remote',50));store.mode='none';store.db=null;store.signalChange=()=>{};localStorage.removeItem('startoday-demo-v1');window.couponRequests=[];let lostReply=true;
  store.client={rpc:async(method,args)=>{window.couponRequests.push({method,args});if(args.p_password!=='나만암호7')return {data:null};if(method==='startoday_student_login')return {data:{...view.studentSnapshot(d,d.students[0]),mustChangePassword:false}};if(method!=='startoday_shop_random')throw Error('Unexpected RPC '+method);d=C.applyOps(d,C.shopRandomCouponOps(d,'remote',args.p_request_id,()=>0));if(lostReply){lostReply=false;return {error:{message:'일시적 통신 오류'}};}return {data:{classId:'remote-class',revision:2,transactionId:args.p_request_id,snapshot:view.studentSnapshot(d,d.students[0])}};}};
  (await import('/js/app.js')).render();view.studentLoginDialog();
 });
 for(const [name,value] of [['schoolName','가상쿠폰학교'],['grade','5'],['classGroup','1'],['no','1'],['name','가온'],['password','나만암호7']])await page.locator(`#modal [name=${name}]`).fill(value);
 await page.locator('#modal button[type=submit]').click();await page.locator('.student-shell').waitFor();await page.getByRole('button',{name:'광장',exact:true}).click();await page.getByRole('button',{name:'학급 헌법',exact:true}).click();await page.getByRole('button',{name:'펼쳐 보기',exact:true}).click();assert((await page.locator('.constitution-book-page').innerText()).includes('원격 헌법'));assert((await page.locator('.constitution-book-page').innerText()).includes('서로 존중'));
 await page.getByRole('button',{name:'시장',exact:true}).click();await page.getByRole('button',{name:'상점',exact:true}).click();await page.getByRole('button',{name:'랜덤 쿠폰 구매하기',exact:true}).click();await page.locator('#modal [data-slide-action]').press('Enter');await page.waitForFunction(()=>document.querySelector('#toast')?.textContent.includes('통신 오류'));assert.equal(await page.locator('.coupon-parcel').count(),0);await page.locator('#modal [data-slide-action]').press('Enter');await page.locator('.coupon-parcel').waitFor();assert.equal(await page.evaluate(async()=>(await import('/js/shared/state.js')).state.studentSnapshot.economy.balance),43);
 const calls=await page.evaluate(()=>window.couponRequests.filter(r=>r.method==='startoday_shop_random'));assert.equal(calls.length,2);assert.equal(calls[0].args.p_request_id,calls[1].args.p_request_id);assert.equal(calls[1].args.p_item_id,undefined);assert.equal(calls[1].args.p_amount,undefined);assert.equal(calls[1].args.p_expected_price,7);
 // 실제 손가락 제스처: 조금 당겼다 취소하면 포장지는 제자리로 돌아오고, 끝까지 당겨야 찢긴다.
 const cdp=await page.context().newCDPSession(page),parcelBox=await page.locator('.coupon-parcel').boundingBox();
 await page.waitForFunction(()=>document.querySelector('.coupon-strip.is-ribbon')?.disabled===false);
 let ribbon=await page.locator('.coupon-strip.is-ribbon').boundingBox();
 await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:ribbon.x+ribbon.width-30,y:ribbon.y+ribbon.height/2}]});
 await cdp.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x:ribbon.x+ribbon.width+2,y:ribbon.y+ribbon.height/2}]});
 await cdp.send('Input.dispatchTouchEvent',{type:'touchCancel',touchPoints:[]});
 await page.waitForTimeout(560);assert.equal(await page.locator('.coupon-reveal.is-revealed').count(),0);assert.equal(await page.locator('.coupon-strip:not([hidden])').count(),5);
 assert.equal(await page.locator('.coupon-strip.is-ribbon').evaluate(e=>e.hidden),false,'취소한 손짓은 뜯지 않는다');
 await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:ribbon.x+ribbon.width-30,y:ribbon.y+ribbon.height/2}]});
 await cdp.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x:ribbon.x+ribbon.width+90,y:ribbon.y+ribbon.height/2}]});
 await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
 await page.waitForFunction(()=>document.querySelector('.coupon-strip.is-ribbon').hidden===true);
 for(let i=0;i<4;i++){await page.locator('.coupon-strip:not([hidden])').first().press('Enter');await page.waitForTimeout(520);}
 await page.locator('.coupon-reveal.is-revealed').waitFor();assert.equal(await page.locator('.coupon-prize h3').innerText(),'원격 쿠폰');assert.equal(parcelBox.width>0,true);assert.equal(await page.evaluate(async()=>(await import('/js/shared/state.js')).store.db),null);assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth+1),false);assert.deepEqual(errors,[]);
 console.log('PASS actual student login RPC path: cloud constitution, server-only random request, lost reply/same request retry without duplicate charge, real touch tear/cancel and private teacher DB absent');
}finally{await browser?.close();server.closeAllConnections();await new Promise(r=>server.close(r));}
