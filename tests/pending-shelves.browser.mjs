import assert from 'node:assert/strict';
import http from 'node:http';
import {readFileSync,mkdirSync} from 'node:fs';
import {createRequire} from 'node:module';
import {fileURLToPath} from 'node:url';
import path from 'node:path';
import {auditControls} from './control-audit.js';
const {chromium}=createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE||'playwright');
const root=path.resolve(fileURLToPath(new URL('..',import.meta.url))),shots=process.env.SHELF_SHOTS;
if(shots)mkdirSync(shots,{recursive:true});
const server=http.createServer((req,res)=>{
 const pathname=new URL(req.url,'http://localhost').pathname;
 if(pathname==='/config.js'){res.setHeader('Content-Type','text/javascript');res.end('window.STARTODAY_CONFIG={};');return;}
 const file=path.resolve(root,'.'+(pathname==='/'?'/index.html':pathname));
 if(!file.startsWith(root+path.sep)){res.writeHead(403).end();return;}
 try{res.setHeader('Content-Type',file.endsWith('.js')?'text/javascript':file.endsWith('.css')?'text/css':file.endsWith('.jpg')?'image/jpeg':file.endsWith('.svg')?'image/svg+xml':'text/html');res.end(readFileSync(file));}catch{res.writeHead(404).end();}
});
await new Promise(r=>server.listen(0,'127.0.0.1',r));let browser;
try{
 browser=await chromium.launch({executablePath:process.env.CHROMIUM_EXECUTABLE_PATH||'/usr/bin/chromium',headless:true,args:['--no-sandbox']});
 const page=await browser.newPage({viewport:{width:1280,height:1000},reducedMotion:'reduce'}),errors=[];
 page.on('pageerror',error=>errors.push(error.message));page.setDefaultTimeout(15000);
 await page.route('https://search1.kakaocdn.net/**',route=>route.request().url().includes('missing')?route.fulfill({status:404,body:''}):route.fulfill({contentType:'image/svg+xml',body:'<svg xmlns="http://www.w3.org/2000/svg" width="120" height="180"><rect width="120" height="180" fill="#d9e6e1"/><rect x="10" y="10" width="100" height="160" fill="none" stroke="#8fa89d"/><circle cx="60" cy="64" r="21" fill="#f3dfaa"/><text x="60" y="117" text-anchor="middle" fill="#344c4c" font-size="15">OUR STORY</text></svg>'}));
 await page.goto(`http://127.0.0.1:${server.address().port}`);await page.locator('.demo-login-entry').click();
 await page.evaluate(async()=>{
  const C=await import('/js/core.js'),{store,state}=await import('/js/shared/state.js');let d=C.initialDB();d.students=[{id:'s1',no:1,name:'가온'},{id:'s2',no:2,name:'나래'}];Object.assign(d.settings[0],{schoolName:'책장초등학교',grade:5,classGroup:'1'});
  const book=i=>({id:'book-'+i,title:i===7?'친구와 함께 아주 긴 이야기를 읽고 내 생각을 나누는 책 '.repeat(3):'서로를 알아가는 이야기 '+i,authors:'김작가',isbn:'978'+String(i).padStart(10,'0'),publisher:'별빛 출판',thumbnail:i===1?'https://search1.kakaocdn.net/missing.jpg':i%3===0?'https://search1.kakaocdn.net/cover-'+i+'.jpg':'',summary:'가'.repeat(85),reflection:'나'.repeat(130)});
  for(let i=0;i<9;i++){const b=book(i),sid=i===8?'s2':'s1';d=C.applyOps(d,C.bookSubmitOps(d,sid,b));d=C.applyOps(d,C.bookReviewOps(d,'approve',{id:b.id,version:1}));}
  for(const [i,sid] of [[9,'s1'],[10,'s2']])d=C.applyOps(d,C.bookSubmitOps(d,sid,book(i)));
  const common={studentId:'s2',targetId:'s1',date:C.today(),createdAt:C.now()};d.praise_requests=[{...common,id:C.uid(),text:'친구를 도와줌',areas:['관계'],status:'pending'}];d.student_reports=[{...common,id:C.uid(),text:'확인할 내용',status:'received'}];d.song_requests=[{...common,id:C.uid(),trackId:'song',title:'우리 교실',artist:'우리 반',status:'pending'}];
  store.db=d;localStorage.setItem('startoday-demo-v1',JSON.stringify(d));state.selected=[];state.date=C.today();(await import('/js/app.js')).navigate('오늘');
 });
 const nav=async route=>{await page.evaluate(async route=>(await import('/js/app.js')).navigate(route),route);await page.locator('.deferred-screen').waitFor({state:'detached'});};
 const closed=()=>page.waitForFunction(()=>!document.querySelector('#modal').open);
 const badge=selector=>page.locator(selector+' .teacher-pending-count');
 const checkPage=async label=>{assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth+1),false,label);assert.deepEqual(await page.evaluate(auditControls),[],label);};
 const shot=async name=>{if(shots)await page.screenshot({path:path.join(shots,name+'.png'),animations:'disabled'});};
 assert((await page.locator('.dashboard-pending').innerText()).includes('처리 대기 5건'));await page.getByRole('button',{name:'책방 관리 2',exact:true}).click();await page.locator('.teacher-square[data-square-section=books]').waitFor();
 for(const width of [320,360,375,390,412,414,768,1024,1280,1440,1920]){
  await page.setViewportSize({width,height:1000});await nav('우리 반/책방 관리');
  for(const [key,count] of [['praise','2'],['songs','1'],['books','2']])assert.equal(await badge(`[data-square-tab="${key}"]`).innerText(),count);
  const inside=await page.locator('[data-square-tab=books]').evaluate(e=>{const r=e.getBoundingClientRect(),n=e.parentElement.getBoundingClientRect();return r.left>=n.left-1&&r.right<=n.right+1&&e.scrollWidth<=e.clientWidth+1;});assert(inside,'active badge tab visible '+width);
  await checkPage('square '+width);if([390,1280].includes(width))await shot('pending-'+width);
 }
 await nav('기록/통계');assert.equal(await page.getByRole('navigation',{name:'기록 구역',exact:true}).getByRole('button',{name:'전체 기록',exact:true}).locator('.teacher-pending-count').innerText(),'2');
 await page.getByRole('navigation',{name:'기록 구역',exact:true}).getByRole('button',{name:'전체 기록',exact:true}).click();await page.locator('.praise-review-open').click();
 assert.equal(await badge('#modal .praise-review-tabs button[aria-label="칭찬요청"]').innerText(),'1');assert.equal(await badge('#modal .praise-review-tabs button[aria-label="신고"]').innerText(),'1');
 await page.locator('#modal .praise-request').getByRole('button',{name:'승인',exact:true}).click();await page.waitForFunction(()=>document.querySelector('#header-menu [data-header-tab="기록·살피기"] .teacher-pending-count')?.textContent==='1');assert.equal(await badge('#modal .praise-review-tabs button[aria-label="칭찬요청"]').count(),0);
 await page.locator('#modal .praise-review-tabs').getByRole('button',{name:'신고',exact:true}).click();await page.locator('#modal .report-review').getByRole('button',{name:'확인 완료',exact:true}).click();await page.waitForFunction(()=>!document.querySelector('#header-menu [data-header-tab="기록·살피기"] .teacher-pending-count'));await page.keyboard.press('Escape');await closed();assert.equal(await badge('.praise-review-open').count(),0);
 await nav('우리 반/책방 관리');assert.equal(await badge('[data-square-tab=praise]').count(),0);
 await page.locator('[data-review-inbox=books] .review-inbox-row').filter({hasText:'이야기 9'}).click();
 await page.locator('.book-review-card').filter({hasText:'이야기 9'}).getByRole('button',{name:'승인',exact:true}).click();await page.waitForFunction(()=>document.querySelector('[data-square-tab=books] .teacher-pending-count')?.textContent==='1');
 await page.locator('.book-review-card').filter({hasText:'이야기 10'}).getByRole('button',{name:'거절',exact:true}).click();await page.getByRole('button',{name:'만화책은 책장에 등록할 수 없어요.',exact:true}).click();await page.locator('#modal [type=submit]').click();await closed();assert.equal(await badge('[data-square-tab=books]').count(),0);
 await page.evaluate(async()=>{const{store}=await import('/js/shared/state.js');await store.songAction('played',{id:store.db.song_requests[0].id});(await import('/js/app.js')).render();});await nav('오늘');assert.equal(await page.locator('.dashboard-pending').count(),0);
 await page.evaluate(async()=>(await import('/js/tabs/student-view.js')).previewStudent('s1'));await page.locator('[data-book-open]').click();await page.locator('.student-books-card').scrollIntoViewIfNeeded();
 const before=await page.evaluate(async()=>JSON.stringify((await import('/js/shared/state.js')).store.db));
 assert.equal(await page.locator('.book-spine').count(),9);const sizes=await page.locator('.book-spine').evaluateAll(els=>els.map(e=>{const r=e.getBoundingClientRect();return {w:r.width,h:r.height};}));for(const r of sizes){assert(r.w>=34&&r.w<=48);assert(r.h>=128&&r.h<=148);}assert(new Set(sizes.map(r=>r.h)).size>=4);assert.equal(await page.locator('.book-spine img,.book-spine-thumbnail').count(),0);
 for(const mode of ['spine','cover']){
  await page.locator(`[data-book-view="${mode}"]`).focus();await page.keyboard.press('Enter');assert.equal(await page.locator(`[data-book-view="${mode}"]`).getAttribute('aria-pressed'),'true');assert.equal(await page.locator(`[data-book-view="${mode}"]`).evaluate(e=>e===document.activeElement),true);
  for(const width of [320,360,375,390,412,414,768,1024,1280,1440,1920]){
   await page.setViewportSize({width,height:1000});await page.locator('.student-books-card').scrollIntoViewIfNeeded();await checkPage(mode+' '+width);assert.equal(await page.locator('.book-shelf').evaluate(e=>e.scrollWidth>e.clientWidth+1),false,mode+' shelf overflow '+width);
   if([390,1280].includes(width))await shot('shelf-'+mode+'-'+width);
  }
 }
 await page.locator('.book-cover-book[data-book-id="book-1"]').scrollIntoViewIfNeeded();await page.waitForFunction(()=>!document.querySelector('.book-cover-book[data-book-id="book-1"] img'));assert(await page.locator('.book-cover-book[data-book-id="book-1"] .book-cover-print').isVisible());assert(await page.locator('.book-cover-book[data-book-id="book-0"] img').evaluate(e=>e.complete&&e.naturalWidth>0));
 await page.locator('.book-cover-book').first().focus();await page.keyboard.press('Enter');await page.locator('.reading-book').waitFor();assert.equal(await page.locator('#modal [type=submit]').count(),0);await page.keyboard.press('Escape');await closed();
 await page.locator('.book-friends summary').click();await page.locator('[data-book-student=s2]').click();await page.waitForFunction(()=>document.querySelectorAll('.book-cover-book').length===1);assert(!(await page.locator('.book-shelf').innerText()).includes('이야기 10'));await page.locator('.book-cover-book').click();await page.locator('.reading-book').waitFor();assert.equal(await page.locator('.book-writing p').first().innerText(),'가'.repeat(85));await page.keyboard.press('Escape');await closed();
 await page.locator('[data-book-student=s1]').click();await page.waitForFunction(()=>document.querySelectorAll('.book-cover-book').length===9);await page.evaluate(async()=>(await import('/js/app.js')).render());assert.equal(await page.locator('[data-book-view=cover]').getAttribute('aria-pressed'),'true');assert.equal(await page.evaluate(async()=>JSON.stringify((await import('/js/shared/state.js')).store.db)),before,'shelf presentation must not write records or rewards');
 await page.getByRole('button',{name:'교사 화면으로 돌아가기',exact:true}).click();await page.evaluate(async()=>(await import('/js/tabs/student-view.js')).previewStudent('s1'));await page.locator('[data-book-open]').click();assert.equal(await page.locator('[data-book-view=cover]').getAttribute('aria-pressed'),'true');
 assert.deepEqual(errors,[]);console.log('PASS nested pending counts/zero hiding/modal refresh/book routing, varied textured spines, real covers/image fallback, saved view mode, keyboard/read-only friends, unchanged data, 10 widths +390');
}finally{await browser?.close();await new Promise(r=>server.close(r));}
