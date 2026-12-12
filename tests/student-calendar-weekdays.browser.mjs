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
 for(const width of [412,1280]){
  const page=await browser.newPage({viewport:{width,height:900},isMobile:width<=1024,hasTouch:width<=1024,reducedMotion:'reduce'}),errors=[];page.on('pageerror',e=>errors.push(e.message));page.setDefaultTimeout(8000);
  await page.goto(`http://127.0.0.1:${server.address().port}`);
  await page.getByRole('button',{name:'가상 명단으로 먼저 살펴보기',exact:true}).click();
  await page.evaluate(async()=>{const C=await import('/js/core.js'),{store,state}=await import('/js/shared/state.js');const d=C.initialDB(),date=C.today();
   d.students=[{id:'s',no:1,name:'가온'}];
   d.assignments=[
    {id:'today',date,title:'오늘 과제',target:'all',repeat:{type:'none'}},
    {id:'soon',date:C.addDays(date,1),title:'내일까지 받아쓰기 연습',target:'all',repeat:{type:'none'}},
    {id:'later',date:C.addDays(date,3),title:'과학 관찰 기록 정리',target:'all',repeat:{type:'none'}},
    {id:'done',date:C.addDays(date,2),title:'이미 끝낸 과제',target:'all',repeat:{type:'none'}}];
   d.assignmentStates=[{id:'done:'+C.addDays(date,2)+':s',studentId:'s',assignmentId:'done',date:C.addDays(date,2),status:'완료'}];
   d.routines=[{id:'r',title:'책상 정리',target:'all'}];
   store.db=d;localStorage.setItem('startoday-demo-v1',JSON.stringify(d));state.selected=[];state.date=date;
   (await import('/js/tabs/student-view.js')).previewStudent('s');});
  await page.waitForTimeout(200);
  await page.getByRole('button',{name:'할 일',exact:true}).click();
  const weekdays=await page.locator('.student-calendar-grid .weekday').allInnerTexts();
  assert.deepEqual(weekdays,['월','화','수','목','금'],'요일 머리글은 월~금');
  const dates=await page.locator('.student-calendar-day').evaluateAll(cells=>cells.map(cell=>cell.dataset.calendarDate));
  assert.equal(dates.length%5,0,'월간 달력은 5칸씩 떨어진다');
  assert.ok(dates.length>=25&&dates.length<=30,'월간 칸 수 '+dates.length);
  assert.equal(dates.every(date=>{const day=new Date(date+'T12:00:00Z').getUTCDay();return day>=1&&day<=5;}),true,'토·일 칸이 없어야 한다');
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth+1),false,'가로 넘침 없음');
  // 주간 보기는 항상 월요일에서 시작해 금요일까지 5칸이다.
  await page.getByRole('button',{name:'주간',exact:true}).click();
  await page.waitForTimeout(150);
  const week=await page.locator('.student-calendar-day').evaluateAll(cells=>cells.map(cell=>cell.dataset.calendarDate));
  assert.equal(week.length,5);
  assert.equal(new Date(week[0]+'T12:00:00Z').getUTCDay(),1,'주간 시작은 월요일');
  assert.equal(new Date(week[4]+'T12:00:00Z').getUTCDay(),5,'주간 끝은 금요일');
  await page.getByRole('button',{name:'월간',exact:true}).click();
  await page.waitForTimeout(150);
  // 다가오는 과제: 오늘·완료·장기과제를 빼고 7일 안의 미완료 과제만 날짜 순으로 보여 준다.
  // 달력은 할 일 탭에, 다가오는 과제는 오늘 탭의 별도 카드에 있다.
  await page.locator('.student-calendar-card').screenshot({path:`/tmp/student-calendar-weekdays-${width}.png`});
  await page.locator('.student-home-topbar .economy-subtabs').getByRole('button',{name:'오늘',exact:true}).click();
  const upcoming=page.locator('.student-upcoming-item');
  assert.equal(await upcoming.count(),2);
  const texts=await upcoming.allInnerTexts();
  assert.ok(texts[0].includes('내일 · D-1')&&texts[0].includes('내일까지 받아쓰기 연습'),texts[0]);
  assert.ok(texts[1].includes('D-3')&&texts[1].includes('과학 관찰 기록 정리'),texts[1]);
  assert.equal((await page.locator('.student-upcoming-heading').innerText()).includes('7일 이내'),true);
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth+1),false);
  await page.locator('.student-upcoming-card').screenshot({path:`/tmp/student-upcoming-${width}.png`});
  assert.deepEqual(errors,[]);
  await page.close();
 }
 console.log('PASS: 학생 달력 월~금 5칸(월간·주간), 가로 넘침 없음, 다가오는 과제 D-1·D-3 표시');
}finally{await browser?.close();await new Promise(r=>server.close(r));}
