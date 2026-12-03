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
 const page=await browser.newPage({viewport:{width:1280,height:900}}),errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto(`http://127.0.0.1:${server.address().port}`);await page.getByRole('button',{name:'가상 명단으로 먼저 살펴보기',exact:true}).click();
 await page.evaluate(async()=>{const {store}=await import('/js/shared/state.js'),C=await import('/js/core.js');const s=store.db.students[0],common={studentId:s.id,date:C.today(),createdAt:C.now()};store.db.praise_requests=[{...common,id:C.uid(),targetId:s.id,text:'친구를 도와줌',areas:['관계'],status:'pending'}];store.db.student_reports=[{...common,id:C.uid(),targetId:s.id,text:'확인이 필요해요',status:'received'}];store.db.song_requests=[{...common,id:C.uid(),trackId:'test-song',title:'테스트 노래',artist:'교실',status:'pending'}];localStorage.setItem('startoday-demo-v1',JSON.stringify(store.db));(await import('/js/app.js')).render();});
 const totalBadge=()=>page.locator('#header-menu [data-header-tab="광장"] .teacher-pending-count').innerText();
 assert.equal(await totalBadge(),'3');
 assert.equal(await page.locator('.dashboard-pending button').count(),3);
 // 좁은 화면은 하단 탭 바, 중간은 햄버거 드로어, 넓은 PC는 상단 인라인 메뉴의 기록 대기 배지가 화면 안에 있어야 한다.
 for(const width of[320,375,414,768,1024,1280,1440,1920]){await page.setViewportSize({width,height:900});assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth+1),false);const sel=width<=760?'.mobile-tabbar [data-mobile-tab="기록"] .teacher-pending-count':width<1100?'#navigation-toggle .teacher-pending-count':'#header-menu [data-header-tab="기록"] .teacher-pending-count';const r=await page.locator(sel).boundingBox();assert(r.x>=0&&r.y>=0&&r.x+r.width<=width);}
 await page.setViewportSize({width:375,height:900});
 // 좁은 화면은 하단 탭 바가 배지를 나눠 가진다: 기록 2건, 광장(전체) 3건.
 assert.equal(await page.locator('.mobile-tabbar [data-mobile-tab="기록"] .teacher-pending-count').innerText(),'2');
 assert.equal(await page.locator('.mobile-tabbar [data-mobile-tab="광장"] .teacher-pending-count').innerText(),'3');
 await page.setViewportSize({width:1280,height:900});
 assert.equal(await page.locator('#navigation-toggle').isVisible(),false);
 for(const [name,count]of[['기록','2'],['광장','3']])assert.equal(await page.locator('#header-menu').getByRole('button',{name,exact:true}).locator('.teacher-pending-count').innerText(),count);
 await page.setViewportSize({width:900,height:900});
 await page.locator('#navigation-toggle').click();
 assert.equal(await page.locator('.drawer-tabs button').count(),7);
 for(const [name,count]of[['기록','2'],['광장','3']])assert.equal(await page.locator('.drawer-tabs').getByRole('button',{name,exact:true}).locator('.teacher-pending-count').innerText(),count);
 await page.keyboard.press('Escape');await page.setViewportSize({width:1280,height:900});await page.locator('.dashboard-pending').getByRole('button',{name:'칭찬요청 1',exact:true}).click();
 await page.locator('.teacher-square[data-square-section=praise]').waitFor();await page.locator('.praise-request').getByRole('button',{name:'승인',exact:true}).click();
 await page.waitForFunction(()=>{const el=document.querySelector('.mobile-tabbar [data-mobile-tab="기록"] .teacher-pending-count')||document.querySelector('#navigation-toggle .teacher-pending-count');return el?.textContent==='2';});
 await page.locator('.praise-review-tabs').getByRole('button',{name:/신고/}).click();await page.locator('.report-review').getByRole('button',{name:'확인 완료',exact:true}).click();
 await page.waitForFunction(()=>{const el=document.querySelector('.mobile-tabbar [data-mobile-tab="기록"] .teacher-pending-count')||document.querySelector('#navigation-toggle .teacher-pending-count');return el?.textContent==='1';});
 await page.evaluate(async()=>{await(await import('/js/app.js')).navigate('대시보드');});
 await page.locator('.dashboard-pending').getByRole('button',{name:'노래 신청 1',exact:true}).click();await page.locator('.teacher-square[data-square-section=songs]').waitFor();
 await page.evaluate(async()=>{const{store}=await import('/js/shared/state.js');await store.songAction('played',{id:store.db.song_requests[0].id});(await import('/js/app.js')).render();});
 await page.waitForFunction(()=>{const el=document.querySelector('.mobile-tabbar [data-mobile-tab="기록"] .teacher-pending-count')||document.querySelector('#navigation-toggle .teacher-pending-count');return !el;});
 await page.evaluate(async()=>{await(await import('/js/app.js')).navigate('디자인');});assert.equal(await page.locator('.design-preview').count(),1);assert.equal(await page.locator('.dashboard-pending').count(),0);assert.equal(decodeURIComponent(new URL(page.url()).hash),'#디자인');
 // 원형 기호 버튼(햄버거)은 중간 너비에서 정사각·50%, 좁은 화면은 하단 탭 바, 넓은 PC는 상단 메뉴 탭이어야 한다.
 for(const width of[320,375,414,768,1024,1280,1440,1920]){await page.setViewportSize({width,height:900});assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth+1),false);const sel=width<=760?'.mobile-tabbar [data-mobile-tab="기록"]':width<1100?'#navigation-toggle':'#header-menu [data-header-tab="기록"]';const shape=await page.locator(sel).evaluate(e=>{const r=e.getBoundingClientRect();return{w:r.width,h:r.height,r:getComputedStyle(e).borderRadius};});if(width<=760){assert(shape.w>20&&shape.h>=44);}else if(width<1100){assert(Math.abs(shape.w-shape.h)<1);assert.equal(shape.r,'50%');}else{assert(shape.w>20&&shape.h>=34);assert.equal(shape.r,'10px');}}
 await page.evaluate(async()=>{const {modal}=await import('/js/components/modal.js');modal('버튼 규격 확인','<button id="raw-close" aria-label="창 닫기">×</button><button id="raw-arrow" title="다음 항목">›</button><button id="raw-text">일반 작업</button>');});
 await page.waitForFunction(()=>document.querySelector('#raw-arrow').classList.contains('ui-icon-button'));
 assert.equal(await page.locator('#raw-arrow').getAttribute('aria-label'),'다음 항목');assert.equal(await page.locator('#raw-close').getAttribute('aria-label'),'창 닫기');
 for(const id of ['#raw-close','#raw-arrow','#modal .dialog-head button']){const r=await page.locator(id).evaluate(e=>({radius:getComputedStyle(e).borderRadius,w:e.getBoundingClientRect().width,h:e.getBoundingClientRect().height}));assert.equal(r.radius,'50%');assert.equal(r.w,r.h);}
 assert.equal(await page.locator('#raw-text').evaluate(e=>getComputedStyle(e).borderRadius),'10px');
 await page.keyboard.press('Escape');assert.deepEqual(errors,[]);console.log('PASS pending badges: counts, review navigation, approval/check/song updates, zero hiding, seven menus, design tab, eight widths, circular dynamic controls');
}finally{await browser?.close();await new Promise(r=>server.close(r));}
