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
 browser=await chromium.launch({executablePath:process.env.CHROMIUM_EXECUTABLE_PATH||'/usr/bin/chromium',headless:true,args:['--no-sandbox']});
 const page=await browser.newPage({viewport:{width:1280,height:900},reducedMotion:'no-preference'}),errors=[];
 page.on('pageerror',e=>errors.push(e.message));page.setDefaultTimeout(10000);
 await page.goto(`http://127.0.0.1:${server.address().port}`);await page.getByRole('button',{name:'가상 명단으로 먼저 살펴보기',exact:true}).click();
 await page.evaluate(async()=>{const C=await import('/js/core.js'),{store,state}=await import('/js/shared/state.js'),date=C.today(),d=C.initialDB();d.settings[0].grade=5;d.settings[0].className='5학년 6반 우리별반';d.students=Array.from({length:12},(_,i)=>({id:'s'+i,no:i+1,name:['가온','나래','다온','라온','하늘','별','바다','솔','온','이든','마루','빛나'][i]}));d.records=Array.from({length:3},(_,i)=>({id:'p'+i,date,kind:'칭찬',areas:['학습'],studentIds:['s0']}));d.assignments=[{id:'t',date,title:'국어 받아쓰기',target:'all',repeat:{type:'none'}}];d.assignmentStates=d.students.map((s,i)=>({id:C.stateId('t',date,s.id),assignmentId:'t',studentId:s.id,date,status:i<8?'완료':'진행중'}));store.db=d;state.date=date;localStorage.setItem('startoday-demo-v1',JSON.stringify(d));(await import('/js/app.js')).navigate('대시보드');});

 // ── 1) PC 상단바: 학급명과 주 메뉴 사이 22px 여백, 한 줄 유지 ──
 for(const width of [1100,1101,1199,1280,1440,1920]){
  await page.setViewportSize({width,height:900});await page.waitForTimeout(120);
  const head=await page.evaluate(()=>{
   const brand=document.querySelector('.brand-home').getBoundingClientRect();
   const menu=document.querySelector('#header-menu').getBoundingClientRect();
   const items=[...document.querySelectorAll('#header-menu .header-menu-tab')].map(e=>e.getBoundingClientRect());
   const actions=[...document.querySelectorAll('.teacher-header-actions>button')].map(e=>e.getBoundingClientRect());
   return {gap:menu.x-brand.right,menu:{x:menu.x,right:menu.right,top:menu.top,bottom:menu.bottom},items:items.map(r=>({top:r.top,bottom:r.bottom,height:r.height})),actionLeft:actions[0].x,headerH:document.querySelector('header.top').getBoundingClientRect().height,overflow:document.documentElement.scrollWidth>innerWidth+1};
  });
  assert(head.gap>=18&&head.gap<=28,`header gap ${width}: ${head.gap}`);
  assert.equal(head.overflow,false,`no horizontal overflow ${width}`);
  assert.equal(Math.round(head.headerH),46,`single header row ${width}`);
  assert.equal(new Set(head.items.map(i=>Math.round(i.top))).size,1,`menu on one row ${width}`);
  assert(head.items.every(i=>i.height<=40),`compact menu row ${width}`);
  assert(head.menu.right<head.actionLeft-8,`menu clear of actions ${width}`);
 }

 // ── 2) 교사 대시보드 히어로: 한 줄 요약 바 ──
 await page.setViewportSize({width:1280,height:900});await page.waitForTimeout(120);
 const bar=page.locator('.constellation-hero.dashboard-hero-bar');
 assert.equal(await bar.count(),1);
 assert.equal(await bar.locator('.constellation-map,.constellation-sky,.hero-grain').count(),0,'no constellation art in the slim bar');
 assert.equal(await bar.locator('h2').count(),0,'no display heading');
 const summary=(await bar.locator('.constellation-summary').innerText()).replace(/\s+/g,' ');
 assert.match(summary,/오늘 함께하는 학생 12명 \(결석 0명\)/);
 assert.match(summary,/오늘 남긴 기록 3건/);
 assert.equal(await bar.getAttribute('data-progress-done'),'8');
 assert.equal(await bar.getAttribute('data-progress-total'),'12');
 const geometry=await page.evaluate(()=>{
  const grid=document.querySelector('.dashboard-top-grid').getBoundingClientRect();
  const hero=document.querySelector('.dashboard-hero-bar').getBoundingClientRect();
  const notice=document.querySelector('.notice-panel').getBoundingClientRect();
  const schedule=document.querySelector('.dashboard-schedule').getBoundingClientRect();
  const students=document.querySelector('.students').getBoundingClientRect();
  return {grid:{w:grid.width,y:grid.y},hero:{x:hero.x,y:hero.y,w:hero.width,h:hero.height},notice:{x:notice.x,y:notice.y},schedule:{x:schedule.x,y:schedule.y},studentsY:students.y};
 });
 assert(geometry.hero.h<=90,`slim hero height ${geometry.hero.h}`);
 assert(Math.abs(geometry.hero.w-geometry.grid.w)<3,'hero spans the whole top row');
 assert(Math.abs(geometry.notice.y-geometry.schedule.y)<2,'notice and schedule share the next row');
 assert(geometry.notice.x<geometry.schedule.x);
 assert(geometry.schedule.y>=geometry.hero.y+geometry.hero.h);
 assert(geometry.studentsY<geometry.schedule.y+240,'student cards climb up under the schedule');
 assert.equal(await page.locator('#dash-date').count(),1,'date picker kept');
 await page.locator('.dashboard-top-grid').screenshot({path:'/tmp/hero-slim-1280.png'});

 // ── 3) 완료 학생 카드 A+B: 골드 테두리 + 별 후광·반짝이, 미완료는 핑크 유지 ──
 const done=page.locator('.student[data-student-id="s0"]'),pending=page.locator('.student[data-student-id="s9"]');
 const doneStyle=await done.evaluate(e=>{const s=getComputedStyle(e),star=e.querySelector('.score-star'),aura=getComputedStyle(star,'::before'),spark=getComputedStyle(star,'::after'),extra=getComputedStyle(e.querySelector('.score'),'::before'),icon=star.querySelector('.gold-star-icon');return{border:s.borderColor,shadow:s.boxShadow,image:s.backgroundImage,starFilter:getComputedStyle(star).filter,auraBg:aura.backgroundImage,auraAnim:aura.animationName,sparkClip:spark.clipPath,sparkAnim:spark.animationName,extraClip:extra.clipPath,extraAnim:extra.animationName,iconZ:getComputedStyle(icon).zIndex};});
 assert.equal(doneStyle.border,'rgba(246, 195, 68, 0.5)');
 assert.match(doneStyle.shadow,/rgba\(245, 158, 11, 0\.22\)/);
 assert.match(doneStyle.image,/^linear-gradient/,'completed cards keep the clear white glass');
 assert.equal(doneStyle.image.includes('radial-gradient'),false,'no fill change on the card itself');
 assert.match(doneStyle.starFilter,/drop-shadow/);
 assert.match(doneStyle.auraBg,/radial-gradient/);
 assert.equal(doneStyle.auraAnim,'student-star-aura-breathe');
 assert.match(doneStyle.sparkClip,/polygon/);
 assert.equal(doneStyle.sparkAnim,'student-star-sparkle');
 assert.equal(doneStyle.extraAnim,'student-star-sparkle');
 assert.equal(doneStyle.iconZ,'1','logo star stays above its halo');
 const pendingStyle=await pending.evaluate(e=>({border:getComputedStyle(e).borderColor,image:getComputedStyle(e).backgroundImage,aura:getComputedStyle(e.querySelector('.score-star'),'::before').backgroundImage}));
 assert.match(pendingStyle.image,/^linear-gradient\(150deg, rgba\(255, 224, 238/,'unfinished cards stay clear baby pink');
 assert.notEqual(pendingStyle.border,'rgba(246, 195, 68, 0.5)');
 assert.equal(pendingStyle.aura,'none','no star halo on unfinished cards');
 await done.screenshot({path:'/tmp/card-complete-ab.png'});
 // 선택 표시는 선택 테두리·아웃라인이 이긴다.
 await done.click({position:{x:8,y:8}});
 const selected=await done.evaluate(e=>({border:getComputedStyle(e).borderColor,outline:getComputedStyle(e).outlineWidth}));
 assert.equal(selected.outline,'2px');
 assert.notEqual(selected.border,'rgba(246, 195, 68, 0.5)','selection border wins over the completion gold');
 await page.locator('#quick-cancel').click();
 // 움직임 줄이기에서는 숨쉬기·반짝이가 멈춘다.
 await page.emulateMedia({reducedMotion:'reduce'});await page.waitForTimeout(80);
 const still=await done.evaluate(e=>{const star=e.querySelector('.score-star');return{aura:getComputedStyle(star,'::before').animationName,spark:getComputedStyle(star,'::after').animationName,extra:getComputedStyle(e.querySelector('.score'),'::before').animationName,opacity:getComputedStyle(star,'::before').opacity};});
 assert.equal(still.aura,'none');assert.equal(still.spark,'none');assert.equal(still.extra,'none');assert.equal(still.opacity,'1');
 await page.emulateMedia({reducedMotion:'no-preference'});

 // ── 4) 학생 화면 100%: 프로필 별도 골드 빛을 켠다 ──
 await page.evaluate(async()=>{const C=await import('/js/core.js'),{store}=await import('/js/shared/state.js'),date=C.today();store.db.assignments=[{id:'y',date,title:'끝낸 과제',target:'all',repeat:{type:'none'}}];store.db.assignmentStates=[{id:C.stateId('y',date,'s0'),assignmentId:'y',studentId:'s0',date,status:'완료'}];store.db.routines=[];store.db.routineStates=[];(await import('/js/app.js')).render();});
 await page.evaluate(async()=>(await import('/js/tabs/student-view.js')).previewStudent('s0'));
 await page.locator('.student-profile-header.is-all-complete').waitFor();
 const profile=await page.locator('.student-profile-header .student-profile-star').evaluate(e=>{const s=getComputedStyle(e),aura=getComputedStyle(e,'::before'),spark=getComputedStyle(e,'::after');return{filter:s.filter,aura:aura.backgroundImage,auraAnim:aura.animationName,sparkClip:spark.clipPath,sparkAnim:spark.animationName,scoreColor:getComputedStyle(e.parentElement.querySelector('strong')).color};});
 assert.match(profile.filter,/drop-shadow/);
 assert.match(profile.aura,/radial-gradient/);
 assert.equal(profile.auraAnim,'student-star-aura-breathe');
 assert.match(profile.sparkClip,/polygon/);
 assert.equal(profile.sparkAnim,'student-star-sparkle');
 assert.equal(profile.scoreColor,'rgb(255, 233, 165)');
 await page.locator('.student-profile-card').screenshot({path:'/tmp/student-profile-complete.png'});
 await page.emulateMedia({reducedMotion:'reduce'});await page.waitForTimeout(80);
 const profileStill=await page.locator('.student-profile-header .student-profile-star').evaluate(e=>({aura:getComputedStyle(e,'::before').animationName,spark:getComputedStyle(e,'::after').animationName}));
 assert.equal(profileStill.aura,'none');assert.equal(profileStill.spark,'none');
 await page.emulateMedia({reducedMotion:'no-preference'});
 // 100%가 아니면 프로필 별은 그대로다.
 await page.evaluate(async()=>{const {store}=await import('/js/shared/state.js'),C=await import('/js/core.js');const date=C.today();store.db.assignments=[{id:'x',date,title:'남은 과제',target:'all',repeat:{type:'none'}}];(await import('/js/app.js')).render();});
 const plain=await page.locator('.student-profile-header .student-profile-star').evaluate(e=>getComputedStyle(e,'::before').backgroundImage);
 assert.equal(plain,'none');
 for(const width of [320,768,1024,1280]){await page.setViewportSize({width,height:width===768?1024:900});await page.waitForTimeout(120);assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth+1),false,`no overflow ${width}`);}
 assert.deepEqual(errors,[]);
 console.log('PASS: PC 상단바 22px 여백·한 줄(1100~1920), 한 줄 히어로 바(별자리 그림 없음·일정/카드 상승), 완료 카드 A+B 골드 테두리·별 후광·4각 반짝이와 미완료 핑크 유지, 선택 테두리 우선, 학생 100% 프로필 별 점등과 움직임 줄이기 정지');
}finally{await browser?.close();await new Promise(r=>server.close(r));}
