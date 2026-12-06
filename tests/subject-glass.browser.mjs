import assert from 'node:assert/strict';
import http from 'node:http';
import {readFileSync,mkdirSync,writeFileSync} from 'node:fs';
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
 try{res.setHeader('Content-Type',({'.js':'text/javascript','.css':'text/css','.woff2':'font/woff2','.svg':'image/svg+xml','.jpg':'image/jpeg','.png':'image/png'})[path.extname(file)]||'text/html');res.end(readFileSync(file));}catch{res.writeHead(404).end();}
});
await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
const shots=process.env.SUBJECT_SHOTS;if(shots)mkdirSync(shots,{recursive:true});
const reference=new Map(),results=[];

// 실제 CSS 색을 해석해 유리 뒤 하늘까지 합성한 본문 대비를 확인한다.
function readSubjects(selector){
 const context=document.createElement('canvas').getContext('2d');context.canvas.width=context.canvas.height=1;
 const pixel=color=>{context.clearRect(0,0,1,1);context.fillStyle=color;context.fillRect(0,0,1,1);return [...context.getImageData(0,0,1,1).data];};
 const luminance=rgb=>rgb.slice(0,3).map(v=>{v/=255;return v<=.04045?v/12.92:((v+.055)/1.055)**2.4;}).reduce((sum,v,i)=>sum+v*[.2126,.7152,.0722][i],0);
 return [...document.querySelectorAll(selector)].map(element=>{
  const style=getComputedStyle(element),title=element.matches('.subject-choice')?element:element.querySelector('.subject-title,strong'),ink=pixel(getComputedStyle(title).color),colors=style.backgroundImage.match(/color\([^)]*\)|rgba?\([^)]*\)/g)||[],stops=colors.map(pixel);
  const ratios=stops.flatMap(stop=>[[255,255,255],[210,232,255],[224,240,255]].map(behind=>{const alpha=stop[3]/255,background=behind.map((v,i)=>stop[i]*alpha+v*(1-alpha)),a=luminance(background),b=luminance(ink);return (Math.max(a,b)+.05)/(Math.min(a,b)+.05);}));
  return {subject:element.title||title.textContent.trim(),key:[style.getPropertyValue('--subject-bg'),style.getPropertyValue('--subject-accent')].join(':').toLowerCase(),background:style.backgroundImage,stops,border:pixel(style.borderTopColor),borderWidth:style.borderTopWidth,blur:style.backdropFilter||style.webkitBackdropFilter,shadow:style.boxShadow,sheen:getComputedStyle(element,'::before').backgroundImage,contrast:Math.min(...ratios)};
 });
}
function checkSubjects(rows,label,min=1){
 assert(rows.length>=min,label+': registered lessons');
 for(const row of rows){
  assert.equal(row.stops.length,3,label+' '+row.subject+': glass gradient');
  for(const stop of row.stops)assert(stop[3]/255>=.435&&stop[3]/255<=.545,label+' '+row.subject+': see-through glass');
  assert(Math.max(...row.stops[0].slice(0,3))-Math.min(...row.stops[0].slice(0,3))>=8,label+' '+row.subject+': subject tint');
  assert.equal(row.borderWidth,'1px');assert(row.border[3]/255>.8&&row.border[3]/255<.9);assert(row.blur.includes('blur(22px)'));assert(row.shadow.includes('inset'));assert(row.sheen.includes('linear-gradient'));
  assert(row.contrast>=4.5,label+' '+row.subject+': text contrast '+row.contrast);
  if(reference.has(row.key))assert.equal(row.background,reference.get(row.key),label+' '+row.subject+': same palette across screens');else reference.set(row.key,row.background);
 }
 results.push({label,count:rows.length,minContrast:Math.min(...rows.map(row=>row.contrast))});
}

let browser;
try{
 browser=await chromium.launch({executablePath:process.env.CHROMIUM_EXECUTABLE_PATH||'/usr/bin/chromium',headless:true,args:['--no-sandbox']});
 const page=await browser.newPage({viewport:{width:1440,height:1000},reducedMotion:'reduce'}),errors=[];page.setDefaultTimeout(20000);page.on('pageerror',error=>errors.push(error.message));
 await page.goto(`http://127.0.0.1:${server.address().port}`);await page.locator('.demo-login-entry').click();await page.locator('.student-detail-open').first().waitFor();
 const fixture=await page.evaluate(async()=>{
  const C=await import('/js/core.js'),{store,state}=await import('/js/shared/state.js'),d=C.initialDB(),today=C.today(),monday=C.addDays(today,-((C.weekday(today)+6)%7)),tuesday=C.addDays(monday,1),codes=['국어','수학','과학','음악','체육','사회','영어','미술','실과','도덕','창체'];
  Object.assign(d.settings[0],{grade:6,className:'과목별 파스텔 유리',classroomShowScores:true});d.students=Array.from({length:20},(_,i)=>({id:'s'+i,no:i+1,name:'학생'+(i+1)}));d.records=[];d.timetables=codes.map((subjectCode,i)=>({id:'lesson'+i,date:i<5?monday:tuesday,period:i<5?[1,2,3,4,6][i]:i-4,subjectCode,publicMemo:'교과서와 필기도구를 준비해요.'}));
  if(![monday,tuesday].includes(today))d.timetables.push(...codes.slice(0,5).map((subjectCode,i)=>({id:'today'+i,date:today,period:[1,2,3,4,6][i],subjectCode,publicMemo:'오늘 함께 배울 내용'})));
  d.assignments=[{id:'pending',date:today,title:'오늘 준비물 챙기기',target:'all',repeat:{type:'none'}},{id:'done',date:today,title:'완료한 독서 기록',target:'all',repeat:{type:'none'}},{id:'overdue',date:C.addDays(today,-1),title:'지난 날짜의 연습 과제',target:'all',repeat:{type:'none'}}];d.assignmentStates=[{id:C.stateId('done',today,'s0'),assignmentId:'done',studentId:'s0',date:today,status:'완료'}];d.routines=[{id:'routine',title:'자리 정리하기',target:'all'}];d.events=[{id:'event',date:monday,title:'학급 안내',isImportant:true},{id:'today-event',date:today,timeOfDay:'morning',title:'아침 안내'}];
  store.db=d;localStorage.setItem('startoday-demo-v1',JSON.stringify(d));state.date=monday;state.calendarDate=monday;state.calendarMode='month';Object.assign(state.calendarFilters,{time:true,events:true,tasks:true,routines:true,detail:false});await(await import('/js/app.js')).navigate('일정');return {monday,today};
 });
 const capture=async(name,selector)=>{if(shots){await page.evaluate(()=>document.fonts.ready);await page.locator(selector).first().screenshot({path:path.join(shots,name+'.png'),animations:'disabled'});}};
 const noOverflow=async label=>{assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth+1),false,label);assert.deepEqual(await page.evaluate(auditControls),[],label+' control shapes');};
 for(const width of [320,360,375,412,414,768,1024,1280,1440,1920]){
  await page.setViewportSize({width,height:width===768?1024:width===1024?768:1000});await page.locator('.schedule-period.has-lesson').first().waitFor();
  const rows=await page.evaluate(readSubjects,'.schedule-calendar-panel .calendar-lesson-chip.subject-color');checkSubjects(rows,'calendar '+width,11);assert.equal(new Set(rows.map(row=>row.key)).size,11);
  checkSubjects(await page.evaluate(readSubjects,'.schedule-period.has-lesson>.schedule-period-main'),'schedule detail '+width,5);await noOverflow('schedule '+width);
  const events=await page.locator('.schedule-event-row,.schedule-calendar-panel .event').evaluateAll(elements=>elements.map(element=>getComputedStyle(element).getPropertyValue('--subject-glass-tint').trim()));assert(events.length>0);assert(events.every(tint=>tint===''),'events keep their neutral styling');
  const empty=await page.locator('.schedule-period-main.is-empty').first().evaluate(element=>{const s=getComputedStyle(element);return {image:s.backgroundImage,color:s.backgroundColor,border:s.borderTopStyle};});assert.equal(empty.image,'none');assert.equal(empty.border,'dashed');
  if([375,768,1440].includes(width)){await capture('schedule-'+width,'.schedule-unified');await capture('detail-'+width,'.schedule-card-events');}
 }
 await page.setViewportSize({width:1440,height:1000});await page.evaluate(async()=>{const {state}=await import('/js/shared/state.js');state.calendarFilters.detail=true;(await import('/js/app.js')).render();});
 checkSubjects(await page.evaluate(readSubjects,'.schedule-calendar-panel .slot.calendar-lesson.subject-color'),'expanded calendar',11);await capture('expanded-calendar-1440','.schedule-calendar-panel');
 await page.getByRole('button',{name:'주간 보기',exact:true}).click();checkSubjects(await page.evaluate(readSubjects,'.schedule-calendar-panel .slot.calendar-lesson.subject-color'),'week calendar',11);
 await page.evaluate(async date=>(await import('/js/tabs/timetable.js')).calendarDayDetails(date),fixture.monday);checkSubjects(await page.evaluate(readSubjects,'#modal .slot.subject-color'),'day details modal',5);await page.keyboard.press('Escape');
 await page.locator('.schedule-period-main:not(.is-empty)').first().click();checkSubjects(await page.evaluate(readSubjects,'#modal .subject-choice'),'subject picker',11);await page.keyboard.press('Escape');
 await page.evaluate(async()=>await(await import('/js/app.js')).navigate('대시보드'));checkSubjects(await page.evaluate(readSubjects,'.registered-schedule .slot.subject-color'),'dashboard',5);await capture('dashboard-1440','.registered-schedule');
 await page.getByRole('button',{name:'교실화면',exact:true}).click();await page.locator('.lockscreen').waitFor();
 for(const width of [375,768,1440]){await page.setViewportSize({width,height:1000});checkSubjects(await page.evaluate(readSubjects,'.lockscreen .slot.subject-color'),'classroom '+width,5);await noOverflow('classroom '+width);await capture('classroom-'+width,'.classroom-schedule');}
 await page.locator('#lock-exit').dblclick();await page.locator('.lockscreen').waitFor({state:'detached'});
 await page.evaluate(async()=>(await import('/js/tabs/student-view.js')).previewStudent('s0'));await page.locator('.student-timetable-card').waitFor();
 for(const width of [320,360,375,412,414,768,1024,1280,1440,1920]){
  await page.setViewportSize({width,height:width===768?1024:width===1024?768:1000});checkSubjects(await page.evaluate(readSubjects,'.student-timetable-card .subject-color'),'student '+width,5);await noOverflow('student '+width);
  const states=await page.evaluate(()=>{
   const normalize=background=>{const probe=document.createElement('span');document.body.append(probe);probe.style.background=background;const s=getComputedStyle(probe),result={image:s.backgroundImage,color:s.backgroundColor};probe.remove();return result;};
   const rootStyle=getComputedStyle(document.documentElement),complete=normalize(rootStyle.getPropertyValue('--student-complete-glass')),pending=normalize(rootStyle.getPropertyValue('--student-pending-glass'));
   return [...document.querySelectorAll('.student-tasks-card .student-task')].map(element=>{const s=getComputedStyle(element);return {kind:element.classList.contains('is-overdue')?'overdue':element.classList.contains('is-complete')?'complete':'pending',image:s.backgroundImage,color:s.backgroundColor,expected:element.classList.contains('is-complete')?complete:pending};});
  });
  assert(states.some(s=>s.kind==='complete'));assert(states.some(s=>s.kind==='pending'));
  for(const state of states)if(state.kind==='overdue')assert.equal(state.color,'rgba(255, 144, 166, 0.52)');else{assert.equal(state.image,state.expected.image);assert.equal(state.color,state.expected.color);}
  if([375,768,1440].includes(width)){await capture('student-'+width,'.student-timetable-card');await capture('task-states-'+width,'.student-tasks-card');}
 }
 await page.emulateMedia({forcedColors:'active'});assert.equal(await page.locator('.student-timetable-card .subject-title').first().isVisible(),true);assert.equal(await page.locator('.student-timetable-card .subject-color').first().evaluate(e=>getComputedStyle(e).borderTopStyle),'solid');assert.deepEqual(errors,[]);
 if(shots)writeFileSync(path.join(shots,'checks.json'),JSON.stringify(results,null,2));
 console.log('PASS subject palette in compact/expanded/week calendars, detail/modals, dashboard/classroom/student; 44–54% glass, 1px tint borders, >=4.5 text contrast, preserved task states and ten widths');
}finally{await browser?.close();server.closeAllConnections();await new Promise(resolve=>server.close(resolve));}
