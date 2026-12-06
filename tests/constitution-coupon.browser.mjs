import {untieRibbon,finishPaperWithKeyboard} from './coupon-unwrapping.js';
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
 const page=await browser.newPage({viewport:{width:1440,height:1000},reducedMotion:'reduce'}),errors=[];page.setDefaultTimeout(90000);page.on('pageerror',e=>errors.push(e.message));
 await page.goto(url);await page.locator('.quiet-starlight').waitFor();assert.equal(await page.locator('.quiet-starlight i').count(),4);
 assert.equal(await page.locator('.quiet-starlight i').first().evaluate(e=>getComputedStyle(e).animationName),'none');
 await page.locator('.demo-login-entry').click();
 await page.evaluate(async()=>{const C=await import('/js/core.js'),{store,state}=await import('/js/shared/state.js');let d=C.initialDB();d.students=[{id:'s',no:1,name:'가온'},{id:'s2',no:2,name:'나래'}];d.records=[];d.assignments=[];d.routines=[{id:'r',title:'정리하기',target:'all'}];d.settings[0].randomCoupon={enabled:true,title:'반짝 선물',price:7};d.shop_items=[{id:C.uid(),name:'별 스티커',category:'물품',price:10,stock:3,randomCouponEligible:true},{id:C.uid(),name:'자리 쿠폰',category:'쿠폰',price:30,stock:3,randomCouponEligible:true}];d=C.applyOps(d,C.teacherBalanceAdjustOps(d,'s',100));store.db=d;localStorage.setItem('startoday-demo-v1',JSON.stringify(d));state.date=C.today();window.couponFirst=d.shop_items[0].id;window.Math.random=()=>.1;await(await import('/js/app.js')).navigate('광장/학급 헌법');});
 await page.locator('.constitution-teacher').waitFor();assert.equal(await page.locator('.constitution-part').count(),3);
 await page.locator('.constitution-teacher').getByRole('button',{name:'수정',exact:true}).click();await page.getByLabel('학급 헌법 본문',{exact:true}).fill('제1편 서로 존중\n친구의 말을 끝까지 듣는다.\n제2편 함께 실천\n8:55에 준비한다.\n제3편 다시 해보기\n조언을 듣고 다시 해본다.');await page.locator('.constitution-teacher').getByRole('button',{name:'저장',exact:true}).click();await page.locator('.constitution-edit-field').waitFor({state:'detached'});assert((await page.locator('.constitution-prose').first().innerText()).includes('끝까지'));
 await page.evaluate(async()=>await(await import('/js/app.js')).navigate('경제'));await page.getByRole('button',{name:'상점 관리',exact:true}).click();await page.locator('.random-coupon-settings').waitFor();assert.deepEqual(await page.locator('.random-coupon-odds tbody tr td:last-child').allTextContents(),['75%','25%']);
 await page.locator('#random-coupon-settings [name=title]').fill('저장 전 제목');await page.locator('[data-random-candidate]').first().uncheck();await page.waitForFunction(()=>document.querySelectorAll('.random-coupon-odds tbody tr').length===1);assert.equal(await page.locator('.random-coupon-odds tbody td:last-child').innerText(),'100%');assert.equal(await page.locator('#random-coupon-settings [name=title]').inputValue(),'저장 전 제목');await page.locator('[data-random-candidate]').first().check();await page.waitForFunction(()=>document.querySelectorAll('.random-coupon-odds tbody tr').length===2);
 await page.locator('#random-coupon-settings [name=title]').fill('우리 반 작은 선물');await page.locator('.random-coupon-settings').getByRole('button',{name:'설정 저장',exact:true}).click();await page.waitForFunction(async()=>(await import('/js/shared/state.js')).store.db.settings[0].randomCoupon.title==='우리 반 작은 선물');
 const overflow=async label=>assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth+1),false,label);
 for(const width of [320,375,414,768,1024,1280,1440,1920]){await page.setViewportSize({width,height:1000});await overflow('teacher shop '+width);assert.equal(await page.locator('.random-coupon-settings').evaluate(e=>e.scrollWidth>e.clientWidth+1),false);assert.deepEqual(await page.evaluate(auditControls),[], 'teacher controls '+width);}
 await page.evaluate(async()=>await(await import('/js/tabs/student-view.js')).previewStudent('s'));await page.locator('.student-shell').waitFor();await page.getByRole('button',{name:'광장',exact:true}).click();await page.getByRole('button',{name:'학급 헌법',exact:true}).click();await page.locator('.constitution-spread').scrollIntoViewIfNeeded();await page.locator('.constitution-book[data-renderer=webgl]').waitFor();await page.waitForFunction(()=>Number(document.querySelector('.constitution-webgl')?.dataset.frames)>0);
 await page.getByRole('button',{name:'펼쳐 보기',exact:true}).click();await page.locator('.constitution-book.is-open[data-phase=idle]').waitFor();assert((await page.locator('.constitution-reading-pages').textContent()).includes('끝까지'));await page.getByRole('button',{name:'다음 쪽',exact:true}).click();await page.waitForFunction(()=>document.querySelector('.constitution-book').dataset.pageIndex==='2');await page.locator('.constitution-book[data-phase=idle]').waitFor();assert((await page.locator('.constitution-reading-pages').textContent()).includes('다시 해본다'));await page.getByRole('button',{name:'이전 쪽',exact:true}).click();await page.waitForFunction(()=>document.querySelector('.constitution-book').dataset.pageIndex==='0');await page.locator('.constitution-book[data-phase=idle]').waitFor();
 // 실제 3D 종이가 끄는 동안 휘고 놓을 때만 쪽 번호가 바뀐다.
 await page.emulateMedia({reducedMotion:'no-preference'});await page.waitForFunction(()=>document.querySelector('.constitution-webgl').dataset.reducedMotion==='false'&&document.querySelector('.constitution-webgl').dataset.flipping==='false');
 const c=await page.locator('.constitution-webgl').boundingBox(),d=await page.locator('.constitution-webgl').evaluate(e=>({...e.dataset})),x=c.x+Number(d.rightX),y=c.y+Number(d.rightY);await page.mouse.move(x,y);await page.mouse.down();await page.mouse.move(x-Number(d.pageWidth)*.48,y+4);
 await page.waitForFunction(()=>Number(document.querySelector('.constitution-webgl').dataset.leafChord)<2.95);assert.equal(await page.locator('.constitution-book').getAttribute('data-page-index'),'0');assert(Number(await page.locator('.constitution-webgl').getAttribute('data-leaf-depth'))>.5);assert.equal(await page.locator('.constitution-leaf').count(),0);
 await page.mouse.up();await page.waitForFunction(()=>document.querySelector('.constitution-book').dataset.pageIndex==='2');await page.locator('.constitution-book[data-phase=idle]').waitFor();assert((await page.locator('.constitution-reading-pages').textContent()).includes('다시 해본다'));await page.emulateMedia({reducedMotion:'reduce'});
 for(const width of [320,375,414,768,1024,1280,1440,1920]){await page.setViewportSize({width,height:1000});await overflow('student constitution '+width);assert.equal(await page.locator('.constitution-book').evaluate(e=>e.scrollWidth>e.clientWidth+1),false);}
 await page.getByRole('button',{name:'시장',exact:true}).click();await page.getByRole('button',{name:'상점',exact:true}).click();await page.locator('.random-coupon-card').waitFor();
 // 카드·모달·슬라이드 문구는 '구매'로 통일한다(뽑기 아님).
 assert.equal(await page.getByRole('button',{name:'랜덤 쿠폰 뽑기',exact:true}).count(),0);
 await page.getByRole('button',{name:'랜덤 쿠폰 구매하기',exact:true}).click();
 assert((await page.locator('#modal .dialog-body').innerText()).includes('7포인트로 선물 하나를 구매해요'));
 assert.equal((await page.locator('#modal [data-slide-action]').innerText()).trim(),'7포인트로 구매하기');
 await page.locator('#modal [data-slide-action]').press('Enter');await page.locator('.coupon-parcel').waitFor();
 assert.equal(await page.getByRole('button',{name:'리본 풀기',exact:true}).evaluate(e=>e===document.activeElement),true);
 assert.equal(await page.locator('.coupon-strip,.coupon-peel-meter').count(),0);
 assert.equal(await page.evaluate(async()=>(await import('/js/core.js')).studentBalance((await import('/js/shared/state.js')).store.db,'s')),93);assert.equal(await page.evaluate(async()=>(await import('/js/shared/state.js')).store.db.shop_items[0].stock),2);
 for(const width of [320,375,414,768,1024,1280,1440,1920]){await page.setViewportSize({width,height:1000});assert.equal(await page.locator('#modal').evaluate(e=>e.scrollWidth>e.clientWidth+1),false,'parcel '+width);}
 await page.setViewportSize({width:1440,height:1000});
 let box=await page.locator('.coupon-parcel').boundingBox();await page.mouse.click(box.x+20,box.y+20);assert.equal(await page.locator('.coupon-reveal').getAttribute('data-torn-area'),'0');
 assert.equal(await page.locator('.coupon-prize').getAttribute('aria-hidden'),'true');await untieRibbon(page);await page.mouse.click(box.x+20,box.y+20);assert.equal(await page.locator('.coupon-reveal').getAttribute('data-torn-area'),'0');
 await finishPaperWithKeyboard(page);assert.equal(await page.locator('.coupon-prize h3').innerText(),'별 스티커');assert.equal(await page.locator('.coupon-prize h3').evaluate(e=>e===document.activeElement),true);assert.equal(await page.locator('.coupon-prize').evaluate(e=>getComputedStyle(e).animationName),'none');
 await page.locator('#modal .dialog-head').getByRole('button',{name:'닫기',exact:true}).click();
 // 보관함: 랜덤 쿠폰 선물은 환불 버튼 대신 '환불 불가'로 표시하고, 백엔드도 거부한다.
 await page.getByRole('button',{name:'내 자산',exact:true}).click();
 assert.equal(await page.locator('.village-holding').count(),1);assert.equal(await page.locator('.village-refund-locked').count(),1);assert.equal(await page.locator('.village-refund').count(),0);
 assert.match(await page.evaluate(async()=>{const C=await import('/js/core.js'),{store}=await import('/js/shared/state.js');const tx=store.db.economy_tx.find(t=>t.studentId==='s'&&t.randomCoupon);try{C.shopRefundOps(store.db,'s',tx.id,true);return 'REFUNDED';}catch(error){return error.message;}}),/랜덤 쿠폰으로 받은 선물은 환불할 수 없습니다/);
 await page.getByRole('button',{name:'상점',exact:true}).click();await page.getByRole('button',{name:'랜덤 쿠폰 구매하기',exact:true}).click();await page.locator('#modal [data-slide-action]').press('Enter');await page.locator('.coupon-parcel').waitFor();await page.emulateMedia({reducedMotion:'no-preference'});
 await page.locator('.coupon-reveal[data-unwrapping=ribbon]').waitFor();box=await page.locator('.coupon-ribbon-knot').boundingBox();await page.mouse.move(box.x+box.width/2,box.y+box.height/2);await page.mouse.down();await page.mouse.move(box.x+box.width/2+20,box.y+box.height/2+50,{steps:8});await page.mouse.up();await page.locator('.coupon-reveal[data-unwrapping=paper]').waitFor();
 await page.keyboard.press('Escape');await page.emulateMedia({reducedMotion:'reduce'});
 await page.getByRole('button',{name:'별빛 교실',exact:true}).click();assert.equal(await page.locator('.meteor-shower').count(),0);await page.locator('[data-routine-id=r]').click();await page.locator('.student-profile-header.is-all-complete .meteor-shower').waitFor();assert.equal(await page.locator('.meteor-shower i').count(),3);assert.equal(await page.locator('.meteor-shower i').first().evaluate(e=>getComputedStyle(e).animationName),'none');
 await page.getByRole('button',{name:'교사 화면으로 돌아가기',exact:true}).click();await page.evaluate(async()=>{const C=await import('/js/core.js'),{store}=await import('/js/shared/state.js');store.db=C.applyOps(store.db,C.studentRoutineOps(store.db,'s2','r',true));(await import('/js/tabs/classroom.js')).classroom();});await page.locator('.lockscreen.is-all-complete .meteor-shower').waitFor();assert.equal(await page.locator('.lockscreen .meteor-shower i').count(),3);await page.emulateMedia({reducedMotion:'no-preference'});await page.evaluate(async()=>(await import('/js/tabs/classroom.js')).classroom());assert.equal(await page.locator('.meteor-shower i').first().evaluate(e=>getComputedStyle(e).animationName),'st-meteor-pass');assert.equal(await page.locator('.sky-light').evaluate(e=>getComputedStyle(e).animationName),'none');await page.locator('#lock-exit').dblclick();
 await page.evaluate(async()=>await(await import('/js/app.js')).navigate('광장/학급 헌법'));await page.locator('.constitution-teacher').getByRole('button',{name:'기본 초안으로 초기화',exact:true}).click();await page.emulateMedia({reducedMotion:'reduce'});await page.locator('#modal [data-hold-confirm]').focus();await page.keyboard.down('Enter');try{await page.locator('#modal').waitFor({state:'hidden'});}finally{await page.keyboard.up('Enter');}assert.equal(await page.evaluate(async()=>{const C=await import('/js/core.js'),{store}=await import('/js/shared/state.js');return store.db.settings[0].classConstitution===C.DEFAULT_CLASS_CONSTITUTION;}),true);
 assert.deepEqual(errors,[]);console.log('PASS teacher constitution save/student booklet, inverse odds/candidate selection, token forms, local purchase/ledger/stock, click/drag/keyboard parcel reveal, completion meteors/reduced motion and eight widths');
}finally{await browser?.close();server.closeAllConnections();await new Promise(r=>server.close(r));}
