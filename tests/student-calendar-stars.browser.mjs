import assert from 'node:assert/strict';
import http from 'node:http';
import {readFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import {fileURLToPath} from 'node:url';
import path from 'node:path';
import {LOGO_STAR_PATH} from '../js/components/icons.js';

const {chromium}=createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE||'playwright');
const root=path.resolve(fileURLToPath(new URL('..',import.meta.url)));
const server=http.createServer((request,response)=>{
  const pathname=new URL(request.url,'http://localhost').pathname;
  if(pathname==='/config.js'){
    response.setHeader('Content-Type','text/javascript');response.end('window.STARTODAY_CONFIG={};');return;
  }
  const file=path.resolve(root,'.'+(pathname==='/'?'/index.html':pathname));
  if(!file.startsWith(root+path.sep)){response.writeHead(403).end();return;}
  try{
    response.setHeader('Content-Type',file.endsWith('.js')?'text/javascript':file.endsWith('.css')?'text/css':file.endsWith('.svg')?'image/svg+xml':'text/html');
    response.end(readFileSync(file));
  }catch{response.writeHead(404).end();}
});
await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
const widths=[320,360,375,412,414,768,1024,1280,1440,1920];
let browser;
try{
  browser=await chromium.launch({executablePath:process.env.CHROMIUM_EXECUTABLE_PATH||'/usr/bin/chromium',headless:true,args:['--no-sandbox']});
  for(const width of widths){
    const page=await browser.newPage({viewport:{width,height:1000},isMobile:width<=1024,hasTouch:width<=1024,reducedMotion:'reduce'}),errors=[];
    page.on('pageerror',error=>errors.push(error.message));page.setDefaultTimeout(10000);
    await page.route(url=>!['127.0.0.1','localhost'].includes(url.hostname),route=>route.abort());
    await page.clock.setFixedTime(new Date('2026-12-09T03:00:00Z'));
    await page.goto(`http://127.0.0.1:${server.address().port}`);
    await page.getByRole('button',{name:'가상 명단으로 먼저 살펴보기',exact:true}).click();
    await page.evaluate(async()=>{
      const C=await import('/js/core.js'),{store,state}=await import('/js/shared/state.js'),database=C.initialDB();
      database.students=[{id:'calendar-reader',no:1,name:'가온'}];
      database.assignments=[];database.assignmentStates=[];
      const cases=[
        ['2026-12-07',['완료','면제']],
        ['2026-12-08',['늦게완료','면제']],
        ['2026-12-09',['완료','면제']],
        ['2026-12-10',['완료','늦게완료']],
        ['2026-12-11',['완료','늦게완료','진행중']],
        ['2026-12-14',[]],
        ['2026-12-15',['면제']],
        ['2026-12-16',[null]],
        ['2026-12-17',['늦게완료',null]]
      ];
      for(const [date,statuses] of cases)for(const [index,status] of statuses.entries()){
        const id=date+'-task-'+index;
        database.assignments.push({id,date,title:date+' 과제 '+(index+1),target:'all',repeat:{type:'none'},memo:'과제 공개 안내'});
        if(status)database.assignmentStates.push({id:C.stateId(id,date,'calendar-reader'),assignmentId:id,studentId:'calendar-reader',date,status});
      }
      database.assignments.push({id:'quest',date:'2026-12-14',title:'도전은 달력에서 제외',isQuest:true,target:'all',repeat:{type:'none'}});
      database.events=cases.map(([date])=>({id:'event-'+date,date,title:date+' 일정',description:'행사 안내',isImportant:false}));
      database.timetables=cases.flatMap(([date])=>[
        {id:'lesson-'+date,date,period:1,subjectCode:'국어',publicMemo:date+' 공개 수업 메모'},
        {id:'private-'+date,date,period:2,subjectCode:'수학',publicMemo:'',privateMemo:'달력에 나오지 않는 비공개 메모'}
      ]);
      database.routines=[{id:'routine',title:'매일 챙기기는 별 판정에서 제외',target:'all'}];
      database.routineStates=[{id:C.stateId('routine','2026-12-14','calendar-reader'),routineId:'routine',studentId:'calendar-reader',date:'2026-12-14',status:'완료'}];
      store.db=database;state.date=C.today();state.selected=[];
      localStorage.setItem('startoday-demo-v1',JSON.stringify(database));
      window.calendarSource=JSON.stringify([database.assignments,database.assignmentStates,database.events,database.timetables,database.records]);
      await (await import('/js/tabs/student-view.js')).previewStudent('calendar-reader');
    });
    await page.getByRole('button',{name:'할 일',exact:true}).click();
    await page.locator('.student-calendar-grid.month').waitFor();
    const cell=date=>page.locator(`.student-calendar-day[data-calendar-date="${date}"]`);
    const expected=[
      {date:'2026-12-07',complete:true,late:false,pills:0,tasks:2},
      {date:'2026-12-08',complete:true,late:true,pills:0,tasks:2},
      {date:'2026-12-09',complete:true,late:false,pills:2,tasks:2},
      {date:'2026-12-10',complete:true,late:true,pills:2,tasks:2},
      {date:'2026-12-11',complete:false,late:false,pills:5,tasks:3}
    ];
    for(const mode of ['month','week']){
      if(mode==='week'){
        await cell('2026-12-09').click();
        await page.getByRole('button',{name:'주간',exact:true}).click();
        await page.locator('.student-calendar-grid.week').waitFor();
        assert.equal(await page.locator('.student-calendar-day').count(),5);
      }
      const cases=mode==='month'?[...expected,
        {date:'2026-12-14',complete:false,late:false,pills:2,tasks:0},
        {date:'2026-12-15',complete:true,late:false,pills:2,tasks:1},
        {date:'2026-12-16',complete:false,late:false,pills:3,tasks:1},
        {date:'2026-12-17',complete:false,late:false,pills:4,tasks:2}
      ]:expected;
      for(const row of cases){
        const day=cell(row.date),star=day.locator('.student-calendar-completion');
        assert.equal(await star.count(),Number(row.complete),`${width} ${mode} ${row.date} star`);
        assert.equal(await day.locator('.student-calendar-pill').count(),row.pills,`${row.date} pills`);
        assert.equal(await day.locator('.student-calendar-completion-label').count(),Number(row.late));
        if(row.complete){
          assert.equal(await star.locator('path').getAttribute('d'),LOGO_STAR_PATH);
          assert.equal(await star.locator('svg').getAttribute('aria-hidden'),'true');
          assert.match(await day.getAttribute('aria-label'),row.late?/늦었지만 끝냄!/:/과제 모두 완료/);
          assert.equal(await star.locator('path').evaluate(element=>getComputedStyle(element).fill),row.late?'rgb(248, 229, 171)':'rgb(246, 195, 68)');
          assert.equal(await star.evaluate(element=>getComputedStyle(element).animationName),'none');
        }
        if(row.pills===2){
          const pills=await day.locator('.student-calendar-pill').allTextContents();
          assert(pills.includes(row.date+' 일정'));assert(pills.includes('1교시 국어'));
        }
        await day.click();
        const detail=page.locator('.student-calendar-detail');
        assert.equal(await detail.locator('.student-task').count(),row.tasks+2);
        const text=await detail.innerText();
        for(const title of [row.date+' 일정',row.date+' 공개 수업 메모'])assert(text.includes(title),title);
        for(let index=1;index<=row.tasks;index++)assert(text.includes(row.date+' 과제 '+index));
        assert(!text.includes('도전은 달력에서 제외'));assert(!text.includes('비공개 메모'));
      }
      await page.evaluate(()=>document.fonts.ready);
      assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth+1),false,`${width} ${mode} page overflow`);
      const overflowing=await page.locator('.student-calendar-day,.student-calendar-completion-label').evaluateAll(elements=>elements.filter(element=>element.scrollWidth>element.clientWidth+1).length);
      assert.equal(overflowing,0,`${width} ${mode} cell/label overflow`);
      const controls=await page.evaluate(async()=>(await import('/tests/control-audit.js')).auditControls());
      assert.deepEqual(controls,[],`${width} ${mode} controls`);
      if([375,1280].includes(width))await page.locator('.student-calendar-card').screenshot({path:`/tmp/student-calendar-stars-${mode}-${width}.png`});
    }
    await cell('2026-12-07').focus();await page.keyboard.press('Enter');
    assert.match(await page.locator('.student-calendar-detail').innerText(),/2026-12-07 과제/);
    await cell('2026-12-07').focus();await page.keyboard.press('Space');
    assert.match(await page.locator('.student-calendar-detail').innerText(),/날짜를 선택하면/);
    assert(await page.evaluate(async()=>{
      const {store}=await import('/js/shared/state.js'),database=store.db;
      return JSON.stringify([database.assignments,database.assignmentStates,database.events,database.timetables,database.records])===window.calendarSource;
    }));
    assert.deepEqual(errors,[]);
    console.log(`${width}px: monthly/weekly completion stars, late label, full details and controls passed`);
    await page.close();
  }
  console.log('PASS: student calendar completion logo stars · 10 widths × monthly/weekly · task-only status rules, past/today/future pills, keyboard, reduced motion, unchanged source data');
}finally{await browser?.close();await new Promise(resolve=>server.close(resolve));}
