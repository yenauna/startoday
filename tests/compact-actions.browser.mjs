import assert from 'node:assert/strict';
import http from 'node:http';
import {readFileSync,mkdirSync} from 'node:fs';
import {teacherNavigate} from './teacher-navigation.js';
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
const url=`http://127.0.0.1:${server.address().port}`;
let browser;
const shots=process.env.ACTION_SHOTS||'';if(shots)mkdirSync(shots,{recursive:true});
try{
 browser=await chromium.launch({executablePath:process.env.CHROMIUM_EXECUTABLE_PATH||'/usr/bin/chromium',headless:true,args:['--no-sandbox']});
 for(const width of [390,1280]){
  const page=await browser.newPage({viewport:{width,height:900},reducedMotion:'reduce'}),errors=[];
  page.setDefaultTimeout(9000);page.on('pageerror',e=>errors.push(e.message));page.on('dialog',d=>d.accept());
  await page.goto(url);await page.getByRole('button',{name:'가상 명단으로 먼저 살펴보기',exact:true}).click();await page.locator('.student-detail-open').first().waitFor();
  await page.evaluate(async()=>{
   const C=await import('/js/core.js'),{store,state}=await import('/js/shared/state.js'),d=C.initialDB(),date=C.today();
   Object.assign(d.settings[0],{grade:5,classGroup:'1',className:'함께 배우는 반',academicCalendar:{}});
   d.students=[{id:'a',no:1,name:'김가온'},{id:'b',no:2,name:'이나래'},{id:'c',no:3,name:'박다온'}];
   d.records=[{id:'ra',date,kind:'칭찬',studentIds:['a'],areas:['학습'],text:'책 읽기를 즐김',createdAt:C.now()},{id:'rb',date,kind:'관찰',studentIds:['b'],areas:['관계'],text:'친구와 이야기함',createdAt:C.now()}];
   d.routines=[{id:'routine',title:'책상 정리',target:'all',sortOrder:0}];
   d.assignments=[{id:'assignment',title:'읽기 과제',date,target:'all',repeat:{type:'none'}}];
   d.job_posts=[{...C.jobDefault(),id:'post',title:'도서 정리',description:'책을 정리합니다.',method:'선착순',status:'open',version:1}];d.job_applications=[];
   store.db=d;state.date=state.calendarDate=date;state.selected=[];localStorage.setItem('startoday-demo-v1',JSON.stringify(d));(await import('/js/app.js')).navigate('준비하기');
  });
  const nav=tab=>teacherNavigate(page,tab),close=async()=>{if(await page.locator('#modal[open]').count())await page.locator('#modal .dialog-head').getByRole('button',{name:'닫기',exact:true}).click();},dbValue=key=>page.evaluate(async key=>{const {store}=await import('/js/shared/state.js');return store.db[key];},key);
  const shot=async name=>{await page.evaluate(()=>document.fonts.ready);assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth+1),false,`${width} ${name} overflow`);if(shots)await page.screenshot({path:`${shots}/${width}-${name}.png`});};
  // Main schedule actions fit a single row; secondary actions are keyboard reachable and dismissible.
  await page.locator('.schedule-toolbar-nav').waitFor();
  assert.equal(await page.getByRole('button',{name:'주말 일정 정리',exact:true}).isVisible(),false);
  const toolbar=await page.locator('.schedule-toolbar-nav').evaluate(e=>[...e.children].map(c=>({top:c.getBoundingClientRect().top,bottom:c.getBoundingClientRect().bottom})));
  assert(Math.max(...toolbar.map(r=>r.top))<Math.min(...toolbar.map(r=>r.bottom)),`${width} schedule toolbar wraps`);
  let tools=page.getByRole('button',{name:'시간표 도구',exact:true});await tools.focus();await page.keyboard.press('ArrowDown');
  await page.waitForFunction(()=>document.querySelector('.schedule-toolbar-nav .action-popover-trigger')?.getAttribute('aria-expanded')==='true');assert.equal(await page.evaluate(()=>document.activeElement.textContent.trim()),'주말 일정 정리');
  await page.keyboard.press('ArrowDown');await page.keyboard.press('Enter');await page.getByRole('heading',{name:'주간 기본안 · 기간 일괄 배포',exact:true}).waitFor();await close();
  await tools.click();await page.keyboard.press('Escape');await page.waitForFunction(()=>document.querySelector('.schedule-toolbar-nav .action-popover-trigger')?.getAttribute('aria-expanded')==='false');assert.equal(await tools.evaluate(e=>document.activeElement===e),true);
  await tools.click();await page.locator('.schedule-toolbar h2').click();await page.waitForFunction(()=>document.querySelector('.schedule-toolbar-nav .action-popover-trigger')?.getAttribute('aria-expanded')==='false');
  await tools.click();await shot('schedule-tools');await page.getByRole('button',{name:'시수 계산',exact:true}).click();await page.getByRole('heading',{name:'과목별 수업 시수',exact:true}).waitFor();await close();
  await page.getByRole('button',{name:'주간 보기',exact:true}).click();await shot('schedule-week');await page.getByRole('button',{name:'월간 보기',exact:true}).click();
  assert(await page.getByRole('button',{name:'과제 전체',exact:true}).isVisible());assert(await page.getByRole('button',{name:'루틴 전체',exact:true}).isVisible());
  await page.getByRole('button',{name:'루틴 전체',exact:true}).click();
  assert.equal(await page.locator('.routine-table tbody tr').first().locator('button:visible').count(),2);
  await page.locator('.routine-table').getByRole('button',{name:'책상 정리 일괄 상태',exact:true}).click();await page.getByRole('button',{name:'전체 완료',exact:true}).click();
  await page.waitForFunction(async()=>(await import('/js/shared/state.js')).store.db.routineStates.length===3);
  assert((await dbValue('routineStates')).every(r=>r.status==='완료'));
  await page.getByRole('button',{name:'책상 정리 관리',exact:true}).click();await page.getByRole('button',{name:'수정',exact:true}).click();await page.getByRole('heading',{name:'루틴 수정',exact:true}).waitFor();await close();await shot('routine-actions');
  // Sticky saves stay in view beside each active category, including a long title panel.
  await nav('설정');
  for(const [tab,category] of [['학급 기본','기본 정보'],['학사·과목','학사일정'],['기록·점수·칭호','칭호 관리']]){
   await page.locator(`[data-settings-tab="${tab}"]`).click();
   await page.locator(`[data-settings-category="${category}"]`).first().scrollIntoViewIfNeeded();
   const save=page.getByRole('button',{name:category==='칭호 관리'?'칭호 설정 저장':'설정 저장',exact:true});
   const r=await save.boundingBox();assert(r&&r.y>0&&r.y+r.height<900,`${width} ${category} save not nearby: ${JSON.stringify(r)}`);
   assert(r.width<200,`${width} save stretched`);await shot('settings-'+category);
  }
  await page.locator('[data-title-id]').first().fill('함께 배우는 별');await page.getByRole('button',{name:'칭호 설정 저장',exact:true}).click();await page.waitForFunction(async()=>Object.values((await import('/js/shared/state.js')).store.db.settings[0].customTitles||{}).includes('함께 배우는 별'));
  await page.locator('[data-settings-tab="학급 기본"]').click();await page.locator('[name=className]').fill('즐거운 교실');await page.getByRole('button',{name:'설정 저장',exact:true}).click();await page.waitForFunction(async()=>(await import('/js/shared/state.js')).store.db.settings[0].className==='즐거운 교실');
  // 교사 우리 반은 대기 배지를 가리지 않는 한 줄 스크롤 탭이다.
  await nav('우리 반');await shot('square');if(width===390){const rows=await page.locator('.square-subtabs>button').evaluateAll(es=>{const rows={};for(const e of es){const y=Math.round(e.getBoundingClientRect().y);rows[y]=(rows[y]||0)+1;}return Object.values(rows);});assert.deepEqual(rows,[7]);assert.equal(await page.locator('.teacher-square>.square-subtabs').evaluate(e=>getComputedStyle(e).overflowX),'auto');}
  // Filters update without replacing the search field, including IME completion.
  await nav('기록·살피기');assert.equal(await page.locator('#record-filter button[type=submit]').count(),0);
  const search=page.locator('#record-filter [name=q]');await search.fill('책');assert.equal(await page.locator('#record-results .record').count(),1);assert.equal(await search.evaluate(e=>e===document.activeElement),true);
  await search.fill('');await page.locator('#record-filter [name=student]').selectOption('b');assert.equal(await page.locator('#record-results .record').count(),1);assert.match(await page.locator('#record-results').innerText(),/친구와 이야기함/);
  await page.locator('#record-filter [name=student]').selectOption('');await page.locator('#record-filter [name=kind]').selectOption('칭찬');assert.equal(await page.locator('#record-results .record').count(),1);
  await page.locator('#record-filter [name=kind]').selectOption('');await page.locator('#record-filter [name=area]').selectOption('관계');assert.equal(await page.locator('#record-results .record').count(),1);await page.locator('#record-filter [name=area]').selectOption('');
  await search.evaluate(e=>{e.value='없는 검색';e.dispatchEvent(new InputEvent('input',{bubbles:true,isComposing:true}));});assert.equal(await page.locator('#record-results .record').count(),2);await search.dispatchEvent('compositionend');assert.equal(await page.locator('#record-results .record').count(),0);await search.fill('');
  await page.locator('#record-filter .date-range-trigger').click();await page.getByRole('dialog',{name:'조회 기간 달력',exact:true}).getByRole('button',{name:'이번 달',exact:true}).click();assert.equal(await page.locator('#record-results .record').count(),2);await shot('records');
  // Memo is revealed with extra options, not a separate toolbar row.
  assert.equal(await page.locator('#quick-form .quick-memo-open').isVisible(),false);await page.locator('.quick-options-toggle').click();await page.locator('.quick-extra-options .quick-memo-open').click();await page.getByRole('heading',{name:'메모',exact:true}).waitFor();await close();
  // Only registered semesters are offered; monthly presets preserve existing range behavior.
  await nav('통계');await page.getByRole('button',{name:'기간 빠른 선택',exact:true}).click();assert.equal(await page.getByRole('button',{name:'1학기',exact:true}).count(),0);await page.getByRole('button',{name:'지난 달',exact:true}).click();assert(await page.locator('#student-month').inputValue());
  await page.evaluate(async()=>{const {store}=await import('/js/shared/state.js');store.db.settings[0].academicCalendar={term1Start:'2026-03-02',summerEnd:'2026-07-20'};(await import('/js/app.js')).render();});
  await page.getByRole('button',{name:'기간 빠른 선택',exact:true}).click();await page.getByRole('button',{name:'1학기',exact:true}).click();assert.equal(await page.locator('#student-month').inputValue(),'');await shot('statistics');
  // Salary action is outside the view switch; changing layout never pays students.
  await nav('살림');assert.equal(await page.locator('.economy-assets-view-row .economy-salary-open').count(),0);const ledger=await dbValue('economy_tx');
  await page.getByRole('button',{name:'☰ 엑셀 목록형',exact:true}).click();await page.locator('.economy-assets-table').waitFor();assert.deepEqual(await dbValue('economy_tx'),ledger);await shot('assets');
  await page.getByRole('button',{name:'알바',exact:true}).click();assert.equal(await page.locator('.job-card button:visible').count(),2);
  await page.getByRole('button',{name:'도서 정리 공고 관리',exact:true}).click();await page.getByRole('button',{name:'수정',exact:true}).click();await page.getByRole('heading',{name:'공고 수정',exact:true}).waitFor();await close();
  await page.getByRole('button',{name:'도서 정리 공고 관리',exact:true}).click();await shot('job-actions');await page.getByRole('button',{name:'모집 마감',exact:true}).click();await page.locator('#modal button[type=submit]').click();await page.waitForFunction(async()=>(await import('/js/shared/state.js')).store.db.job_posts[0].status==='closed');
  // Tool grid and fixed circular controls; hiding preserves the canvas.
  await nav('수업도구');await page.locator('.tools-top-bar').waitFor();assert.equal(await page.locator('.tools-toolbar .tools-add').count(),7);
  assert.equal(await page.locator('.tools-toolbar').evaluate(e=>getComputedStyle(e).gridTemplateColumns.split(' ').length),4);assert.equal(await page.locator('.tools-top-bar .tool-controls button').count(),4);await shot('tools');
  const before=await page.locator('.tools-canvas').boundingBox();await page.getByRole('button',{name:'도구 숨기기',exact:true}).click();assert.equal(await page.locator('.tools-top-bar').isVisible(),false);assert.deepEqual(await page.locator('.tools-canvas').boundingBox(),before);await page.getByRole('button',{name:'도구 보이기',exact:true}).click();
  await page.locator('.tools-toolbar').getByRole('button',{name:'타이머',exact:true}).click();assert.equal(await page.locator('[data-tool-type=timer]').count(),1);await page.locator('[data-tool-type=timer] .tools-window-close').click();assert.equal(await page.locator('[data-tool-type=timer]').count(),0);
  await page.evaluate(async()=>(await import('/js/tabs/tools.js')).openToolsOverlay());assert.equal(await page.locator('.tools-overlay .tools-toolbar').evaluate(e=>getComputedStyle(e).gridTemplateColumns.split(' ').length),4);await shot('tools-overlay');await page.locator('.tools-overlay-close').click();
  await nav('자리');await page.locator('.seat-lock').click();await page.getByRole('button',{name:'책상 배치',exact:true}).click();assert.equal(await page.locator('.seat-brush-segment input[type=radio]').count(),5);
  await page.getByRole('radio',{name:'빈칸',exact:true}).check();await page.locator('[data-row="0"][data-col="0"]').click();await page.locator('[data-row="0"][data-col="0"].seat-aisle').waitFor();
  const front=page.getByRole('switch',{name:'교실 앞 아래로',exact:true});await front.check();await page.waitForFunction(async()=>(await import('/js/shared/state.js')).store.db.settings[0].frontTop===false);assert(await front.isChecked());await shot('seat-brush');
  await nav('알림장');assert.match(await page.locator('.notice-calendar-head').innerText(),/담을 일정 날짜/);assert(await page.getByLabel('알림장 날짜',{exact:true}).count());await shot('notices');
  assert.deepEqual(errors,[],`${width} runtime errors`);await page.close();console.log(`PASS ${width}px: compact actions, popovers, sticky saves, filters, periods, tools, seats, jobs and notices`);
 }
}finally{await browser?.close();await new Promise(r=>server.close(r));}
