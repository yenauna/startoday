import assert from 'node:assert/strict';
import http from 'node:http';
import {readFileSync,mkdirSync} from 'node:fs';
import {createRequire} from 'node:module';
import {fileURLToPath} from 'node:url';
import path from 'node:path';
import {teacherNavigate} from './teacher-navigation.js';
import {auditControls} from './control-audit.js';
const {chromium}=createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE||'playwright'),root=path.resolve(fileURLToPath(new URL('..',import.meta.url)));
const widths=[320,360,375,412,414,768,1024,1280,1440,1920],shots=process.env.CLASS_SCORE_SHOTS;if(shots)mkdirSync(shots,{recursive:true});
const server=http.createServer((req,res)=>{
 const pathname=new URL(req.url,'http://localhost').pathname;if(pathname==='/config.js'){res.setHeader('Content-Type','text/javascript');res.end('window.STARTODAY_CONFIG={};');return;}
 const file=path.resolve(root,'.'+(pathname==='/'?'/index.html':pathname));if(!file.startsWith(root+path.sep)){res.writeHead(403).end();return;}
 try{res.setHeader('Content-Type',file.endsWith('.js')?'text/javascript':file.endsWith('.css')?'text/css':file.endsWith('.svg')?'image/svg+xml':file.endsWith('.jpg')?'image/jpeg':'text/html');res.end(readFileSync(file));}catch{res.writeHead(404).end();}
});await new Promise(r=>server.listen(0,'127.0.0.1',r));let browser;
try{
 browser=await chromium.launch({executablePath:process.env.CHROMIUM_EXECUTABLE_PATH||'/usr/bin/chromium',headless:true,args:['--no-sandbox']});const page=await browser.newPage({viewport:{width:1280,height:1000},reducedMotion:'reduce'}),errors=[];page.setDefaultTimeout(20000);page.on('pageerror',e=>errors.push(e.message));
 await page.clock.install({time:new Date('2026-12-11T05:00:00Z')});await page.goto(`http://127.0.0.1:${server.address().port}`);await page.locator('.demo-login-entry').click();await page.locator('.student-detail-open').first().waitFor();
 await page.evaluate(async()=>{
  const C=await import('/js/core.js'),{store,state}=await import('/js/shared/state.js'),d=C.initialDB(),date=C.today();d.students=Array.from({length:19},(_,i)=>({id:'s'+i,no:i+1,name:['가온','나래','다온','라온'][i%4]+(i+1)}));Object.assign(d.settings[0],{schoolName:'가상학급학교',grade:5,classGroup:'1',className:'함께하는 반'});
  d.records=[{id:'personal',studentIds:['s0'],date,kind:'칭찬',areas:['학습'],text:'개인 기록',createdAt:C.now()}];d.timetables=['국어','수학','사회','과학','영어','체육'].map((subjectCode,i)=>({id:date+':'+(i+1),date,period:i+1,subjectCode,type:'일반',publicMemo:'공개 메모'}));d.routines=[{id:'routine',title:'함께 정리하기',target:'all'}];store.db=d;localStorage.setItem('startoday-demo-v1',JSON.stringify(d));state.selected=[];state.date=date;(await import('/js/app.js')).render();
 });assert.equal(await page.locator('.class-score-dashboard').count(),0);
 const config=()=>page.evaluate(async()=>(await import('/js/shared/state.js')).store.db.settings[0].classScore);
 const fill=(name,value)=>page.locator(`#class-score-form [name="${name}"]`).fill(String(value));
 const submit=()=>page.locator('#class-score-form button[type=submit]').click();
 const rules=['자유 활동 15분','자유 활동 10분','선택 놀이 5분','기본 약속 지키기','함께 준비하기','다시 연습하기'];
 await teacherNavigate(page,'설정');await page.locator('[data-settings-tab="학급 점수"]').click();await page.locator('#class-score-form').waitFor();assert.equal(await page.locator('.class-score-band-row').count(),6);assert.equal(await page.locator('#class-score-startScore').inputValue(),'17');assert.equal(await page.locator('#class-score-form [aria-invalid=true]').count(),0);
 await page.locator('#class-score-form [name=enabled]').check();assert.equal(await config(),undefined);for(let i=0;i<6;i++)await fill(`bands.${i}.rule`,rules[i]);
 await fill('bands.0.min',20);await submit();assert.equal(await config(),undefined);assert((await page.locator('#class-score-form .field-error').allTextContents()).join(' ').includes('겹칩니다'));assert.equal(await page.locator('#class-score-form [aria-invalid=true]').evaluate(e=>e===document.activeElement),true);
 await fill('bands.0.min',22);await fill('bands.0.max',22);await submit();assert((await page.locator('#class-score-bands-0-min-error').innerText()).includes('빈 점수'));await fill('bands.0.min',21);await fill('bands.0.max',21);
 await fill('bands.0.rule',' ');await submit();assert.equal(await page.locator('#class-score-bands-0-rule').getAttribute('aria-invalid'),'true');await fill('bands.0.rule',rules[0]);assert.equal(await page.locator('#class-score-bands-0-rule').getAttribute('aria-invalid'),'false');
 await fill('startScore',17.5);await submit();assert.equal(await page.locator('#class-score-startScore').getAttribute('aria-invalid'),'true');await fill('startScore',17);
 await page.getByRole('button',{name:'구간 6 삭제',exact:true}).click();assert.equal(await page.locator('.class-score-band-row').count(),5);await page.getByRole('button',{name:'구간 추가',exact:true}).click();assert.equal(await page.locator('.class-score-band-row').count(),6);assert.equal(await page.locator('[name="bands.0.rule"]').inputValue(),rules[0]);await fill('bands.5.min',0);await fill('bands.5.max',4);await fill('bands.5.rule',rules[5]);
 async function responsive(label){
  for(const width of widths){await page.setViewportSize({width,height:1000});await page.evaluate(()=>document.fonts.ready);assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth+1),false,`${label} ${width}px page overflow`);assert.deepEqual(await page.evaluate(auditControls),[],`${label} ${width}px controls`);
   const overflow=await page.locator('.class-score-dashboard,.class-score-settings:not([hidden]),.classroom-score-layout,.class-score-rules,.class-score-classroom').evaluateAll(elements=>elements.filter(e=>e.scrollWidth>e.clientWidth+2).map(e=>e.className));assert.deepEqual(overflow,[],`${label} ${width}px overflow`);
   if(label==='classroom')assert(await page.locator('.class-score-rules').evaluate(e=>getComputedStyle(e).gridTemplateRows.split(' ').length<=2));
   if(shots&&[375,768,1440].includes(width))await page.screenshot({path:path.join(shots,`${label}-${width}.png`),fullPage:true});
  }
 }
 await responsive('settings');await submit();await page.waitForFunction(async()=>(await import('/js/shared/state.js')).store.db.settings[0].classScore?.enabled===true);assert.equal((await config()).current.score,17);
 await teacherNavigate(page,'대시보드');assert.equal(await page.locator('.class-score-dashboard output').innerText(),'17');assert((await page.locator('.class-score-applied').innerText()).includes('아직 확정'));
 await page.locator('#class-score-memo').fill('함께 정리');await page.getByRole('button',{name:'학급 점수 1점 올리기',exact:true}).press('Enter');await page.waitForFunction(async()=>(await import('/js/shared/state.js')).store.db.settings[0].classScore.current.score===18);assert.equal((await config()).current.log[0].memo,'함께 정리');
 await page.getByRole('button',{name:'학급 점수 1점 내리기',exact:true}).click();await page.waitForFunction(async()=>(await import('/js/shared/state.js')).store.db.settings[0].classScore.current.score===17);assert.equal((await config()).current.log.at(-1).memo,'');
 await page.evaluate(async()=>{const {store}=await import('/js/shared/state.js');await store.commit(d=>[{table:'settings',id:'main',data:{...d.settings[0],classScore:{...d.settings[0].classScore,applied:{weekStart:'2026-12-07',bandIndex:3,fromScore:14}}}}]);(await import('/js/app.js')).render();});
 await page.getByRole('button',{name:'이번 주 규칙 확정',exact:true}).click();await page.waitForFunction(async()=>(await import('/js/shared/state.js')).store.db.settings[0].classScore.pending?.fromScore===17);assert.equal((await config()).applied.bandIndex,3);assert((await page.locator('.class-score-pending').innerText()).includes(rules[2]));assert((await page.locator('.class-score-applied').innerText()).includes(rules[3]));
 await page.getByRole('button',{name:'학급 점수 1점 올리기',exact:true}).click();await page.waitForFunction(async()=>(await import('/js/shared/state.js')).store.db.settings[0].classScore.current.score===18);assert.equal((await config()).pending.fromScore,17);await responsive('dashboard');
 await page.locator('.teacher-header-actions').getByRole('button',{name:'교실화면',exact:true}).click();await page.locator('.class-score-classroom').waitFor();assert.equal(await page.locator('.class-score-classroom output').innerText(),'18');assert.equal(await page.locator('.class-score-rule[aria-current=true]').innerText(),`10~14점\n${rules[3]}`);assert.equal(await page.locator('.class-score-rule.is-applied').evaluate(e=>getComputedStyle(e).borderTopWidth),'2px');
 await responsive('classroom');
 await page.setViewportSize({width:375,height:1000});const schedule=page.locator('.classroom-score-layout>.classroom-schedule');
 if(await schedule.evaluate(e=>e.scrollHeight>e.clientHeight+2)){await schedule.hover();await page.mouse.wheel(0,300);await page.waitForFunction(()=>document.querySelector('.classroom-score-layout>.classroom-schedule').scrollTop>0);assert.equal(await schedule.evaluate(e=>getComputedStyle(e).pointerEvents),'auto');await schedule.evaluate(e=>e.scrollTop=0);}
 for(const width of [375,768,1280]){
  await page.setViewportSize({width,height:1000});await page.evaluate(async()=>{const {store}=await import('/js/shared/state.js');store.db.settings[0].announcement={text:''};(await import('/js/tabs/classroom.js')).classroom();});const before=await page.locator('.class-score-classroom').boundingBox();
  await page.evaluate(async()=>{const {store}=await import('/js/shared/state.js');store.db.settings[0].announcement={text:'우리 반 공지사항\n두 번째 줄 안내\n세 번째 줄 안내'};(await import('/js/tabs/classroom.js')).classroom();});const after=await page.locator('.class-score-classroom').boundingBox();assert(Math.abs(before.y-after.y)<1);assert(Math.abs(before.height-after.height)<1);
  await page.locator('#class-notices').click();await page.locator('#modal[open]').waitFor();const modalBox=await page.locator('.class-score-classroom').boundingBox();assert(Math.abs(modalBox.y-after.y)<1);assert(Math.abs(modalBox.height-after.height)<1);await page.keyboard.press('Escape');
 }
 await page.clock.setFixedTime(new Date('2026-12-14T00:00:00Z'));await page.clock.runFor(31000);await page.waitForFunction(async()=>(await import('/js/shared/state.js')).store.db.settings[0].classScore.current.weekStart==='2026-12-14');assert.equal((await config()).current.score,17);assert.equal((await config()).pending,null);assert.deepEqual((await config()).applied,{weekStart:'2026-12-14',bandIndex:2,fromScore:17});assert.equal((await config()).history[0].finalScore,18);assert((await page.locator('.class-score-rule.is-applied').innerText()).includes(rules[2]));
 await page.locator('#lock-exit').dblclick();await page.locator('.teacher-header-actions').waitFor();await teacherNavigate(page,'대시보드');assert.equal(await page.getByRole('button',{name:'이번 주 규칙 확정',exact:true}).isDisabled(),true);
 const personal=await page.evaluate(async()=>{const C=await import('/js/core.js'),{store}=await import('/js/shared/state.js');return {records:store.db.records.length,stars:C.scores(store.db,'s0','','2026-12-14').total,balance:C.studentBalance(store.db,'s0')};});assert.deepEqual(personal,{records:1,stars:1,balance:0});
 await teacherNavigate(page,'설정');await page.locator('[data-settings-tab="학급 점수"]').click();await page.locator('#class-score-form [name=enabled]').uncheck();await submit();await page.waitForFunction(async()=>(await import('/js/shared/state.js')).store.db.settings[0].classScore.enabled===false);await teacherNavigate(page,'대시보드');assert.equal(await page.locator('.class-score-dashboard').count(),0);await page.locator('.teacher-header-actions').getByRole('button',{name:'교실화면',exact:true}).click();assert.equal(await page.locator('.class-score-classroom,.class-score-rules,.classroom-score-layout').count(),0);
 assert.deepEqual(errors,[]);console.log('PASS 학급 점수: 구간 필드 오류/편집·추가·삭제/명시적 저장, ±1·사유·개인 별 불변, 금요일 예약·월요일 적용, 교실 점수 위치 고정·규칙 강조·끄기, 10개 폭');
}finally{await browser?.close();server.closeAllConnections();await new Promise(r=>server.close(r));}
