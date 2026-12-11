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
 browser=await chromium.launch({executablePath:process.env.CHROMIUM_EXECUTABLE_PATH||process.env.CHROMIUM_PATH||'/usr/bin/chromium',headless:true,args:['--no-sandbox']});
 const page=await browser.newPage({viewport:{width:1280,height:900}}),errors=[];
 page.on('pageerror',e=>errors.push(e.message));
 page.on('console',m=>{if(m.type()==='error'&&!/Failed to load resource/.test(m.text()))errors.push('console: '+m.text());});
 page.setDefaultTimeout(10000);
 await page.goto(`http://127.0.0.1:${server.address().port}`);
 await page.getByRole('button',{name:'가상 명단으로 먼저 살펴보기',exact:true}).click();
 await page.locator('.constellation-date-controls .date-control').waitFor();
 const today=await page.evaluate(async()=>(await import('/js/core.js')).today());
 // 팝오버는 닫힘 애니메이션(0.1초) 뒤 사라지므로 없어질 때까지 기다린다.
 const closed=()=>page.waitForSelector('.date-popover',{state:'detached'});

 // 1) 날짜 칸은 이모지 대신 SVG 달력 아이콘을 쓰고, 누르면 네이티브 대신 앱의 유리 달력이 뜬다.
 const control=page.locator('.constellation-date-controls .date-control').first(),pop=page.locator('.date-popover');
 assert.equal(await control.locator('.date-icon svg').count(),1);
 assert.equal(await control.evaluate(el=>getComputedStyle(el,'::after').content),'none');
 assert.equal((await page.locator('#app').innerText()).includes('📅'),false);
 await control.click();
 await pop.waitFor();
 assert.equal(await pop.getAttribute('role'),'dialog');
 assert.equal(await pop.getAttribute('aria-label'),'날짜 선택 달력');
 assert.equal(await pop.locator('.date-day').count(),42);
 assert.equal(await pop.locator('.date-day.is-selected').getAttribute('data-pick-date'),today);
 assert.equal(await pop.locator('.date-day.is-today').getAttribute('data-pick-date'),today);
 assert((await pop.locator('.date-day.is-outside').count())>0);
 const [sun,sat,weekday]=await Promise.all([pop.locator('.date-pop-weekdays .is-sun'),pop.locator('.date-pop-weekdays .is-sat'),pop.locator('.date-pop-weekdays span').nth(1)].map(l=>l.evaluate(e=>getComputedStyle(e).color)));
 assert.notEqual(sun,sat);assert.notEqual(sun,weekday);assert.notEqual(sat,weekday);
 await control.click();
 await closed();
 assert.equal(await pop.count(),0,'같은 날짜 칸을 다시 누르면 달력이 닫힌다');

 // 2) 월 이동·연월 빠른 이동·날짜 선택이 input 값과 기존 change 핸들러로 이어진다.
 await control.click();
 await pop.waitFor();
 await pop.getByRole('button',{name:'다음 달',exact:true}).click();
 assert.match(await pop.locator('.date-pop-title').innerText(),/2027년 1월/);
 await pop.locator('.date-pop-title').click();
 assert.equal(await pop.locator('.date-month').count(),12);
 await pop.locator('.date-month').nth(2).click();
 assert.match(await pop.locator('.date-pop-title').innerText(),/2027년 3월/);
 await pop.locator('[data-pick-date="2027-03-11"]').click();
 assert.equal(await page.locator('#dash-date').inputValue(),'2027-03-11');
 assert.equal(await page.locator('.constellation-date-controls .date-display').innerText(),await page.evaluate(async()=>(await import('/js/core.js')).formatDate('2027-03-11')));
 await closed();
 assert.equal(await pop.count(),0);

 // 3) Esc는 달력만 닫고 앱 화면은 그대로 둔다.
 await control.click();
 await pop.waitFor();
 await page.keyboard.press('Escape');
 await closed();
 assert.equal(await pop.count(),0);
 assert.equal(await page.locator('#dash-date').evaluate(el=>document.activeElement===el),true);

 // 4) 모달 안 날짜 칸: 모달 위에 떠서 실제로 눌린다.
 await page.evaluate(async()=>{const {store}=await import('/js/shared/state.js');const s=store.db.students[0];(await import('/js/tabs/students.js')).studentDetail(s.id,'2026-11-01','2026-12-02');});
 await page.locator('#modal[open] #student-from').waitFor();
 await page.locator('#student-from').press('Enter');
 await pop.waitFor();
 const aboveModal=await page.evaluate(()=>{const day=document.querySelector('.date-popover .date-day');const r=day.getBoundingClientRect();return Boolean(document.elementFromPoint(r.left+r.width/2,r.top+r.height/2)?.closest('.date-popover'));});
 assert.equal(aboveModal,true,'열린 모달 위에서도 달력이 눌린다');
 await pop.locator('[data-pick-date="2026-11-05"]').click();
 assert.equal(await page.locator('#student-from').inputValue(),'2026-11-05');
 await closed();
 await page.keyboard.press('Escape');
 await page.waitForFunction(()=>!document.querySelector('#modal').open);

 // 5) 빠른 기록 날짜: 값이 바뀌면 표시 글자도 바뀐다.
 await page.evaluate(async()=>(await import('/js/app.js')).navigate('기록·살피기'));
 await page.locator('.quick-date').waitFor();
 assert.equal(await page.locator('.quick-date > svg.ui-icon').count(),1);
 const quickValue=await page.locator('#quick-date').inputValue(),quickTarget=quickValue.slice(0,7)+'-08';
 await page.locator('.quick-date').click();
 await pop.waitFor();
 await pop.locator(`[data-pick-date="${quickTarget}"]`).click();
 assert.equal(await page.locator('#quick-date').inputValue(),quickTarget);
 assert((await page.locator('.quick-date').innerText()).includes(await page.evaluate(async d=>(await import('/js/core.js')).formatDate(d),quickTarget)));

 // 6) 기간 조회 달력: 두 날짜를 고르면 숨은 input에 그대로 들어간다.
 await page.evaluate(async()=>{const {state}=await import('/js/shared/state.js');state.recordFilters={from:'2026-11-01',to:'2026-11-22',student:'',kind:'',area:'',q:''};(await import('/js/app.js')).navigate('기록·살피기');});
 await page.locator('#record-filter .date-range-trigger').click();
 await page.locator('[data-range-day="2026-11-12"]').waitFor();
 await page.locator('[data-range-day="2026-11-12"]').click();
 await page.locator('[data-range-day="2026-11-20"]').click();
 assert.equal(await page.locator('#record-filter [name=from]').inputValue(),'2026-11-12');
 assert.equal(await page.locator('#record-filter [name=to]').inputValue(),'2026-11-20');
 await closed();
 assert.equal(await page.locator('.date-range-popover').count(),0);

 // 7) 좁은 화면에서는 아래에서 올라오는 유리 팝업으로 화면 안에 머문다.
 await page.setViewportSize({width:390,height:844});
 await page.evaluate(async()=>(await import('/js/app.js')).navigate('오늘'));
 await page.locator('.constellation-date-controls .date-control').click();
 await pop.waitFor();
 assert.equal(await pop.evaluate(el=>el.classList.contains('date-sheet')),true);
 const box=await pop.boundingBox();
 assert(box.x>=8&&box.x+box.width<=382,`달력 가로 위치 ${JSON.stringify(box)}`);
 assert(box.y>=8&&box.y+box.height<=836,`달력 세로 위치 ${JSON.stringify(box)}`);
 assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth+1),false);
 await page.keyboard.press('Escape');
 assert.deepEqual(errors,[]);
 console.log('PASS: 커스텀 파스텔 유리 달력이 오늘·모달·빠른 기록·기간 조회에서 열리고 값·change 연동, 월/연월 이동, Esc/재클릭 닫기, 모달 위 상호작용, 390px 시트 배치, SVG 아이콘·이모지 제거를 확인');
}finally{await browser?.close();await new Promise(r=>server.close(r));}
