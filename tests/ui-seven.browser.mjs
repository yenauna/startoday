import assert from 'node:assert/strict';
import http from 'node:http';
import {readFileSync,mkdirSync} from 'node:fs';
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
 try{res.setHeader('Content-Type',file.endsWith('.js')?'text/javascript':file.endsWith('.css')?'text/css':file.endsWith('.png')?'image/png':file.endsWith('.jpg')?'image/jpeg':file.endsWith('.svg')?'image/svg+xml':'text/html');res.end(readFileSync(file));}catch{res.writeHead(404).end();}
});
await new Promise(r=>server.listen(0,'127.0.0.1',r));
const url=`http://127.0.0.1:${server.address().port}`,shots=process.env.UI_SEVEN_SHOTS;
if(shots)mkdirSync(shots,{recursive:true});
let browser;
try{
 browser=await chromium.launch({executablePath:process.env.CHROMIUM_EXECUTABLE_PATH||'/usr/bin/chromium',headless:true,args:['--no-sandbox']});
 const page=await browser.newPage({viewport:{width:1280,height:1000},reducedMotion:'reduce'}),errors=[];page.on('pageerror',e=>errors.push(e.message));page.setDefaultTimeout(12000);
 await page.goto(url);await page.locator('.demo-login-entry').click();
 await page.evaluate(async()=>{const C=await import('/js/core.js'),{store,state}=await import('/js/shared/state.js');let d=C.initialDB();Object.assign(d.settings[0],{schoolName:'통합초등학교',schoolCode:'UI001',grade:5,classGroup:'1',className:'우리 반'});d.students=[{id:'s1',no:1,name:'가온'},{id:'s2',no:2,name:'나래'}];d.timetables=[{id:'today-1',date:C.today(),period:1,subjectCode:'국어'}];d.shop_items=[{id:C.uid(),name:'연필 쿠폰',category:'학용품',price:30,stock:20,randomCouponEligible:true},{id:C.uid(),name:'학급 보드게임',category:'공동',price:100,isGroupBuy:true,groupGoal:100,groupCollected:0,isFunded:false,isUsed:false,stock:null}];d=C.applyOps(d,C.teacherBalanceAdjustOps(d,'s1',100));d=C.applyOps(d,C.classScoreSettingsOps(d,{enabled:true,startScore:17,bands:C.classScoreConfig(d.settings[0]).bands.map((b,i)=>({...b,rule:'교실 약속 '+(i+1)}))}));store.db=d;localStorage.setItem('startoday-demo-v1',JSON.stringify(d));state.date=C.today();(await import('/js/app.js')).render();});
 const nav=async label=>{await page.evaluate(async label=>(await import('/js/app.js')).navigate(label),label);await page.waitForFunction(()=>!document.querySelector('.deferred-screen'));};
 const closed=()=>page.waitForFunction(()=>!document.querySelector('#modal').open);
 const close=async()=>{await page.evaluate(async()=>(await import('/js/components/modal.js')).closeModal());await closed();};
 assert.equal(await page.locator('.header-record-toggle').innerText(),'빠른 기록');
 const compactHeight=await page.locator('.class-score-dashboard').evaluate(e=>e.getBoundingClientRect().height);assert(compactHeight<175,'compact score '+compactHeight);assert.equal(await page.locator('.sky-light').evaluate(e=>getComputedStyle(e).backgroundColor),'rgb(251, 250, 248)');if(shots)await page.screenshot({path:path.join(shots,'dashboard-1280.png'),animations:'disabled'});
 await page.locator('[aria-label="학급 점수 1점 올리기"]').click();await page.waitForFunction(()=>document.querySelector('.class-score-dashboard output')?.textContent==='18');
 await page.locator('.class-score-log summary').click();assert((await page.locator('.class-score-log').innerText()).includes('+1'));await page.locator('.class-score-log summary').click();
 await page.locator('.dashboard-schedule').getByRole('button',{name:'+ 교시 추가',exact:true}).click();assert.equal(await page.evaluate(async()=>(await import('/js/components/schedule-slots.js')).expandedScheduleDates.size),1);
 await nav('경제');await nav('대시보드');assert.equal(await page.evaluate(async()=>(await import('/js/components/schedule-slots.js')).expandedScheduleDates.size),0);assert.equal(await page.locator('.dashboard-schedule .slot.empty-slot').count(),0);
 await nav('설정');assert.deepEqual(await page.locator('[data-settings-tab]').allTextContents(),['학급 기본','학생 명단','학사·과목','화면·경제 단위','기록·점수·칭호','아바타','데이터 백업']);
 const groups={'학급 기본':['기본 정보','보고서'],'학생 명단':['학생 명단'],'학사·과목':['학사일정','과목·전담'],'화면·경제 단위':['교실화면','포인트 단위','학생 화면'],'기록·점수·칭호':['분야 종류','학급 점수','칭호 관리'],'아바타':['아바타'],'데이터 백업':['데이터 백업']};
 for(const [category,panels] of Object.entries(groups)){await page.locator(`[data-settings-tab="${category}"]`).click();const actual=await page.locator('[data-settings-category]:not([hidden])').evaluateAll(els=>els.map(e=>e.dataset.settingsCategory));assert.deepEqual(actual.sort(),[...panels].sort(),category);}
 for(const [old,expected] of [['칭호 관리','기록·점수·칭호'],['과목·전담','학사·과목'],['교실화면','화면·경제 단위']]){await nav('설정/'+old);await page.waitForFunction(expected=>document.querySelector(`[data-settings-tab="${expected}"]`)?.getAttribute('aria-pressed')==='true',expected);}
 await page.locator('[name=pointUnit]').fill('<b>');await page.locator('#settings-form [type=submit]').click();assert.equal(await page.locator('#point-unit-error').isVisible(),true);
 await page.locator('[name=pointUnit]').fill('콩');await page.locator('#settings-form [type=submit]').click();await page.waitForFunction(async()=>(await import('/js/shared/state.js')).store.db.settings[0].pointUnit==='콩');assert.equal(await page.evaluate(async()=>(await import('/js/shared/state.js')).store.db.settings[0].randomCoupon.pointUnit),'콩');
 await nav('경제');await page.getByRole('button',{name:'자산 관리',exact:true}).click();assert(!(await page.locator('.economy-assets').innerText()).includes('★'));assert((await page.locator('.economy-assets').innerText()).includes('100콩'));
 await page.getByRole('button',{name:'⊞ 카드형',exact:true}).click();assert((await page.locator('.economy-student-card').first().innerText()).includes('100콩'));await page.locator('.economy-student-card').first().getByRole('button',{name:'돈',exact:true}).click();assert.equal(await page.locator('.economy-current-balance').innerText(),'현재 잔액: 100콩');await close();
 await page.evaluate(async()=>{const C=await import('/js/core.js');(await import('/js/tabs/timetable.js')).timetableEditor(C.today(),2);});
 const select=async code=>{await page.locator(`[data-subject-code="${code}"]`).click();const gap=await page.locator('.subject-save-floating').evaluate(e=>{const a=e.previousElementSibling.getBoundingClientRect(),r=e.getBoundingClientRect();return {gap:r.top-a.bottom,same:e.parentElement===e.previousElementSibling.parentElement,position:getComputedStyle(e).position};});assert(gap.same);assert.equal(gap.position,'static');assert(gap.gap>=0&&gap.gap<17,JSON.stringify(gap));};
 await select('수학');await page.locator('#modal .dialog-body').evaluate(e=>e.scrollBy(0,75));await page.locator('#modal').evaluate(e=>e.style.transform='translate(9px, 5px)');await select('국어');assert.equal(await page.locator('.subject-save-floating').count(),1);await page.locator('.subject-save-floating').click();await closed();assert.equal(await page.evaluate(async()=>{const{store}=await import('/js/shared/state.js'),C=await import('/js/core.js');return store.db.timetables.find(t=>t.date===C.today()&&t.period===2).subjectCode;}),'국어');await page.locator('#modal').evaluate(e=>e.style.transform='');
 await page.evaluate(async()=>(await import('/js/tabs/classroom.js')).classroom());assert.equal(await page.locator('.class-score-classroom .class-score-rule').count(),6);assert.equal(await page.locator('.classroom-score-layout + .class-score-rules').count(),0);
 const rulesInside=await page.locator('.class-score-classroom').evaluate(e=>{const r=e.getBoundingClientRect();return [...e.querySelectorAll('.class-score-rule')].every(x=>{const a=x.getBoundingClientRect();return a.left>=r.left&&a.right<=r.right+1;});});assert(rulesInside);assert.equal(await page.locator('.class-score-rules').evaluate(e=>e.scrollHeight>e.clientHeight+2),false,'six standard rules fit inside the score card');if(shots)await page.screenshot({path:path.join(shots,'classroom-1280.png'),animations:'disabled'});
 // Return through the existing lock flow, preserving the classroom's access boundary.
 await page.evaluate(async()=>{const{state}=await import('/js/shared/state.js');state.locked=false;(await import('/js/app.js')).render();});
 const {auditControls}=await import('./control-audit.js');
 for(const width of [320,360,375,390,412,414,768,1024,1280,1440,1920]){
  await page.setViewportSize({width,height:1000});await nav('대시보드');assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth+1),false,'dashboard '+width);assert.deepEqual(await page.evaluate(auditControls),[]);
  await nav('설정/화면·경제 단위');assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth+1),false,'settings '+width);assert.deepEqual(await page.evaluate(auditControls),[]);
  if(shots&&(width===390||width===1280))await page.screenshot({path:path.join(shots,`settings-${width}.png`),animations:'disabled'});
 }
 await page.setViewportSize({width:1280,height:1000});await page.evaluate(async()=>(await import('/js/tabs/student-view.js')).previewStudent('s1'));await page.getByRole('button',{name:'시장',exact:true}).click();assert((await page.locator('.village-wallet').innerText()).includes('100콩'));await page.getByRole('button',{name:'상점',exact:true}).click();assert((await page.locator('.individual-shop-card').innerText()).includes('30콩'));
 await page.evaluate(async()=>{const{state,store}=await import('/js/shared/state.js');const student=store.db.students.find(s=>s.id==='s1'),view=await import('/js/tabs/student-view.js');state.studentSnapshot=view.studentSnapshot(store.db,student);delete state.studentSnapshot.economy.pointUnit;state.studentUser=state.studentSnapshot.student;state.impersonatingStudentId=null;store.db=null;store.mode='cloud';(await import('/js/app.js')).render();});await page.getByRole('button',{name:'시장',exact:true}).click();assert((await page.locator('.village-wallet').innerText()).includes('100콩'));
 assert.deepEqual(errors,[]);console.log('PASS 7 settings groups/legacy routes, compact score/rules, collapsed empty periods, inline save, custom units teacher/student/cloud projection, porcelain-white background, 10 widths');
}finally{await browser?.close();await new Promise(r=>server.close(r));}
