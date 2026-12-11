import assert from 'node:assert/strict';
import http from 'node:http';
import {readFileSync,mkdirSync} from 'node:fs';
import {createRequire} from 'node:module';
import {fileURLToPath} from 'node:url';
import path from 'node:path';
import {auditControls} from './control-audit.js';
const {chromium}=createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE||'playwright');
const root=path.resolve(fileURLToPath(new URL('..',import.meta.url)));
const artifacts=process.env.REVIEW_INBOX_ARTIFACTS||'/tmp/startoday-teacher-inbox';mkdirSync(artifacts,{recursive:true});
const server=http.createServer((req,res)=>{
 const pathname=new URL(req.url,'http://localhost').pathname;
 if(pathname==='/config.js'){res.setHeader('Content-Type','text/javascript');res.end('window.STARTODAY_CONFIG={};');return;}
 const file=path.resolve(root,'.'+(pathname==='/'?'/index.html':pathname));
 if(!file.startsWith(root+path.sep)){res.writeHead(403).end();return;}
 try{res.setHeader('Content-Type',file.endsWith('.js')?'text/javascript':file.endsWith('.css')?'text/css':file.endsWith('.svg')?'image/svg+xml':file.endsWith('.jpg')?'image/jpeg':'text/html');res.end(readFileSync(file));}catch{res.writeHead(404).end();}
});
await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
let browser;
try{
 browser=await chromium.launch({executablePath:process.env.CHROMIUM_EXECUTABLE_PATH||'/usr/bin/chromium',headless:true,args:['--no-sandbox']});
 const page=await browser.newPage({viewport:{width:1280,height:960},reducedMotion:'reduce'}),errors=[];
 page.on('pageerror',error=>errors.push(error.message));page.setDefaultTimeout(10000);
 await page.route('https://search1.kakaocdn.net/**',route=>route.fulfill({contentType:'image/svg+xml',body:'<svg xmlns="http://www.w3.org/2000/svg" width="80" height="120"><rect width="80" height="120" fill="#DDE8F4"/></svg>'}));
 await page.goto(`http://127.0.0.1:${server.address().port}`);await page.locator('.demo-login-entry').click();
 await page.evaluate(async()=>{
  const C=await import('/js/core.js'),{store,state}=await import('/js/shared/state.js');let d=C.initialDB();const date=C.today(),stamp=C.now();
  d.students=['가온','나래','다온','라온'].map((name,i)=>({id:'s'+(i+1),no:i+1,name}));
  d.assignments=[{id:'task',date,title:'오늘 과제',target:'all',repeat:{type:'none'}}];d.routines=[{id:'routine',title:'루틴',target:'all'}];
  d.assignmentStates=[{id:C.stateId('task',date,'s1'),assignmentId:'task',date,studentId:'s1',status:'완료'}];d.routineStates=[{id:C.stateId('routine',date,'s1'),routineId:'routine',date,studentId:'s1',status:'완료'}];d.attendance=[{id:'absent',studentId:'s4',date,excluded:true}];
  for(let i=1;i<=5;i++){
   d=C.applyOps(d,C.bookSubmitOps(d,'s'+(i<=3?i:1),{id:'book'+i,title:i===2?'긴 책 제목 '+('서로 돕는 이야기 '.repeat(12)):'책 이야기 '+i,authors:'김작가',publisher:'별빛 출판',thumbnail:'https://search1.kakaocdn.net/cover.svg',summary:'줄거리 요약입니다. '.repeat(10).slice(0,90),reflection:'느낀점입니다. '.repeat(20).slice(0,130)}));
   if(i===4)d=C.applyOps(d,C.bookReviewOps(d,'approve',{id:'book'+i,version:1}));
   if(i===5)d=C.applyOps(d,C.bookReviewOps(d,'reject',{id:'book'+i,version:1,reason:'책 정보를 확인해 주세요.'}));
  }
  d.book_logs.find(row=>row.id==='book2').comicWarning=true;
  d.praise_requests=[1,2,3].map(i=>({id:C.uid(),studentId:'s'+i,targetId:'s'+i,date,createdAt:stamp,text:'친구를 도와준 칭찬 '+i,areas:['관계'],status:'pending'}));
  d.student_reports=[1,2,3].map(i=>({id:C.uid(),studentId:'s'+i,targetId:'s'+i,date,createdAt:stamp,text:'함께 살펴볼 신고 '+i,status:'received'}));
  d.song_requests=[1,2,3].map(i=>({id:C.uid(),studentId:'s'+i,date,trackId:String(i),createdAt:new Date(Date.parse(stamp)+i*1000).toISOString(),title:'함께 듣는 노래 '+i,artist:'우리 교실',albumImage:'https://search1.kakaocdn.net/album.svg',reason:i===2?'친구와 함께 듣고 싶어요.':'',status:'pending'}));
  window.inboxFixture=structuredClone(d);store.db=d;localStorage.setItem('startoday-demo-v1',JSON.stringify(d));state.date=date;(await import('/js/app.js')).render();
 });
 const nav=async route=>{await page.evaluate(async route=>(await import('/js/app.js')).navigate(route),route);};
 const reset=async()=>{await page.evaluate(async()=>{const {store}=await import('/js/shared/state.js');store.db=structuredClone(window.inboxFixture);localStorage.setItem('startoday-demo-v1',JSON.stringify(store.db));(await import('/js/app.js')).render();});};
 const selected=key=>page.locator(`[data-review-inbox="${key}"] .review-inbox-detail.is-selected`);
 const waitNext=async(key,id)=>{await page.waitForFunction(({key,id})=>document.querySelector(`[data-review-inbox="${key}"] .review-inbox-detail.is-selected`)?.dataset.reviewDetail===id,{key,id});};
 assert.equal(await page.locator('.hero-progress-dot').count(),3);assert.equal(await page.locator('.hero-progress-dot.is-complete').count(),1);
 assert.equal(await page.locator('.hero-progress').getAttribute('aria-label'),'완료 1 / 3명');
 await page.evaluate(async()=>{const C=await import('/js/core.js'),{store}=await import('/js/shared/state.js'),date=C.today();store.db.assignmentStates.push({id:C.stateId('task',date,'s2'),assignmentId:'task',date,studentId:'s2',status:'완료'});store.db.routineStates.push({id:C.stateId('routine',date,'s2'),routineId:'routine',date,studentId:'s2',status:'완료'});(await import('/js/app.js')).render();});
 assert.equal(await page.locator('.hero-progress').getAttribute('aria-label'),'완료 2 / 3명');
 await page.evaluate(async()=>{const C=await import('/js/core.js'),{store}=await import('/js/shared/state.js');store.db.attendance=store.db.students.map(s=>({studentId:s.id,date:C.today(),excluded:true}));(await import('/js/app.js')).render();});
 assert.equal(await page.locator('.hero-progress-dot').count(),0);assert.equal(await page.locator('.hero-progress').getAttribute('aria-label'),'완료 0 / 0명');await reset();
 // 경계 폭에서도 같은 카드 DOM이 목록·상세와 세로 목록 사이에서 전환된다.
 const routes=[['books','우리 반/책방'],['songs','우리 반/노래 신청'],['praise','우리 반/칭찬·신고']];
 for(const width of (process.env.REVIEW_FAST?[1280]:[320,360,375,390,412,414,768,959,960,1024,1280,1440,1920])){
  await page.setViewportSize({width,height:960});await nav('오늘');
  assert.equal(await page.locator('.hero-progress-dot').count(),3);assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth+1),false,'dashboard '+width);
  if([390,1280].includes(width))await page.screenshot({path:path.join(artifacts,`dashboard-${width}.png`),fullPage:true,animations:'disabled'});
  for(const [key,route]of routes){
   await nav(route);await page.locator(`[data-review-inbox="${key}"]`).waitFor();
   assert.equal(await page.locator('.review-inbox-row:visible').count(),width>=960?3:0,`${key} list ${width}`);
   assert.equal(await page.locator('.review-inbox-detail:visible').count(),width>=960?1:3,`${key} detail ${width}`);
   if(width>=960){const left=await page.locator('.review-inbox-sidebar').boundingBox(),right=await selected(key).boundingBox();assert(right.x>=left.x+left.width,`${key} split ${width}`);}
   assert.equal(await page.locator('#modal[open]').count(),0);
   assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth+1),false,`${key} page ${width}`);
   assert.deepEqual(await page.evaluate(auditControls),[],`${key} controls ${width}`);
   assert.equal(await page.locator('.review-inbox').evaluate(el=>el.scrollWidth>el.clientWidth+1),false,`${key} inbox ${width}`);
   if([390,1024,1280].includes(width))await page.screenshot({path:path.join(artifacts,`${key}-${width}.png`),fullPage:true,animations:'disabled'});
  }
 }
 await page.setViewportSize({width:1280,height:960});await nav('우리 반/책방');
 // 요청 선택은 모달을 열지 않으며 키보드로도 상세를 전환할 수 있다.
 const second=page.locator('[data-review-inbox=books] .review-inbox-row').nth(1);await second.focus();await page.keyboard.press('Enter');
 assert.equal(await selected('books').getAttribute('data-review-detail'),'book2');assert.equal(await second.getAttribute('aria-pressed'),'true');assert.equal(await page.locator('#modal[open]').count(),0);
 assert.equal(await selected('books').locator('.book-comic-warning').isVisible(),true);assert.equal(await selected('books').locator('img').isVisible(),true);
 await page.locator('[data-review-select=book1]').click();
 await page.evaluate(async()=>{const {store}=await import('/js/shared/state.js');window.realBookAction=store.booksAction;store.booksAction=async()=>{throw Error('저장 연결을 확인해 주세요.');};});
 await selected('books').getByRole('button',{name:'승인',exact:true}).click();await page.waitForFunction(()=>document.querySelector('#toast').textContent==='저장 연결을 확인해 주세요.');assert.equal(await selected('books').getAttribute('data-review-detail'),'book1');
 await page.evaluate(async()=>{const {store}=await import('/js/shared/state.js');store.booksAction=window.realBookAction;delete window.realBookAction;});
 await selected('books').getByRole('button',{name:'승인',exact:true}).click();await waitNext('books','book2');
 assert.equal(await page.evaluate(()=>document.activeElement?.dataset.reviewSelect),'book2');
 await selected('books').getByRole('button',{name:'거절',exact:true}).click();await page.getByRole('button',{name:'만화책은 책장에 등록할 수 없어요.',exact:true}).click();await page.locator('#modal [type=submit]').click();await page.waitForFunction(()=>!document.querySelector('#modal').open);await waitNext('books','book3');
 await selected('books').getByRole('button',{name:'승인',exact:true}).click();await page.waitForFunction(()=>!document.querySelector('[data-review-inbox=books] [data-review-detail]'));
 await page.locator('[data-book-status=approved]').click();assert.equal(await page.locator('[data-review-inbox=books] .review-inbox-row').count(),3);
 await page.locator('#review-search-books').fill('다온');assert.equal(await page.locator('[data-review-inbox=books] .review-inbox-row').count(),1);assert.equal(await selected('books').getAttribute('data-review-detail'),'book3');assert.equal(await page.locator('#review-search-books').evaluate(el=>el===document.activeElement),true);
 await page.locator('#review-search-books').fill('없는 내용');assert.equal(await page.locator('[data-review-inbox=books] .review-inbox-detail').count(),0);await page.locator('#review-search-books').fill('');await page.locator('[data-book-status=pending]').click();
 // 칭찬 편집은 목록 전환과 검색 뒤에도 유지하며 처리 후 다음 대기로 이동한다.
 await nav('우리 반/칭찬·신고');const ids=await page.locator('[data-review-inbox=praise] .review-inbox-row').evaluateAll(rows=>rows.map(row=>row.dataset.reviewSelect));
 await selected('praise').locator('textarea').fill('수정한 첫 칭찬 문장');await page.locator(`[data-review-select="${ids[1]}"]`).click();await selected('praise').locator('textarea').fill('수정한 다음 칭찬 문장');await page.locator(`[data-review-select="${ids[0]}"]`).click();assert.equal(await selected('praise').locator('textarea').inputValue(),'수정한 첫 칭찬 문장');
 await page.locator('#review-search-praise').fill('친구');assert.equal(await selected('praise').locator('textarea').inputValue(),'수정한 첫 칭찬 문장');await page.locator('#review-search-praise').fill('');
 await selected('praise').getByRole('button',{name:'승인',exact:true}).click();await waitNext('praise',ids[1]);assert.equal(await selected('praise').locator('textarea').inputValue(),'수정한 다음 칭찬 문장');
 assert(await page.evaluate(()=>{const {records}=JSON.parse(localStorage.getItem('startoday-demo-v1'));return records.some(row=>row.text==='수정한 첫 칭찬 문장');}));
 await selected('praise').getByRole('button',{name:'반려',exact:true}).click();await waitNext('praise',ids[2]);await selected('praise').getByRole('button',{name:'승인',exact:true}).click();await page.waitForFunction(()=>!document.querySelector('[data-review-inbox=praise] [data-review-detail]'));
 await page.locator('.praise-review-tabs').getByRole('button',{name:'신고',exact:true}).click();const reports=await page.locator('[data-review-inbox=praise] .review-inbox-row').evaluateAll(rows=>rows.map(row=>row.dataset.reviewSelect));assert.equal(reports.length,3);await selected('praise').getByRole('button',{name:'확인 완료',exact:true}).click();await waitNext('praise',reports[1]);
 await selected('praise').getByRole('button',{name:'기록으로 남기기',exact:true}).click();await page.locator('#modal [type=submit]').click();await page.waitForFunction(()=>!document.querySelector('#modal').open);await waitNext('praise',reports[2]);
 // 노래 상태, 검색, 지난 신청, 다음 대기 선택을 같은 처리함에서 확인한다.
 await nav('우리 반/노래 신청');const songs=await page.locator('[data-review-inbox=songs] .review-inbox-row').evaluateAll(rows=>rows.map(row=>row.dataset.reviewSelect));
 await selected('songs').getByRole('button',{name:'재생 완료',exact:true}).click();await waitNext('songs',songs[1]);assert.match(await selected('songs').locator('.song-teacher-story').innerText(),/친구와 함께/);await selected('songs').getByRole('button',{name:'거절',exact:true}).click();await waitNext('songs',songs[2]);
 await page.locator('[data-review-filter=played]').click();assert.equal(await selected('songs').getAttribute('data-review-detail'),songs[0]);await selected('songs').getByRole('button',{name:'대기로',exact:true}).click();await page.waitForFunction(()=>!document.querySelector('[data-review-inbox=songs] [data-review-detail]'));
 await page.locator('[data-review-filter=pending]').click();await page.locator('#review-search-songs').fill('가온');assert.equal(await page.locator('[data-review-inbox=songs] .review-inbox-row').count(),1);await page.locator('#review-search-songs').fill('');
 await page.getByRole('button',{name:'지난 신청까지 보기',exact:true}).click();assert.equal(await page.getByRole('button',{name:'오늘만 보기',exact:true}).isVisible(),true);
 // 인라인 카드와 모달에 같은 요청이 있어도 모달에서 다듬은 문장·분야만 승인한다.
 await reset();await nav('우리 반/칭찬·신고');await page.locator('.praise-review-tabs').getByRole('button',{name:'칭찬요청',exact:true}).click();
 await page.getByRole('button',{name:'처리 창으로 열기',exact:true}).click();await page.locator('#modal [data-praise-text-input]').first().fill('처리 창에서 다듬은 문장');
 await page.locator('#modal .praise-request').first().getByRole('button',{name:'승인',exact:true}).click();await page.waitForFunction(()=>JSON.parse(localStorage.getItem('startoday-demo-v1')).records.some(row=>row.text==='처리 창에서 다듬은 문장'));await page.keyboard.press('Escape');
 // 한글 조합 중에는 검색창을 교체하지 않고 조합이 끝나면 바로 검색한다.
 await nav('우리 반/책방');await page.locator('[data-book-status=pending]').click();
 await page.locator('#review-search-books').evaluate(input=>{input.focus();input.value='나래';input.dispatchEvent(new InputEvent('input',{bubbles:true,isComposing:true}));});
 assert.equal(await page.locator('[data-review-inbox=books] .review-inbox-row').count(),3);
 await page.locator('#review-search-books').dispatchEvent('compositionend');assert.equal(await page.locator('[data-review-inbox=books] .review-inbox-row').count(),1);await page.locator('#review-search-books').fill('');
 // 승인하지 않는 우리 반 구역과 학생 화면에는 처리함을 만들지 않는다.
 for(const route of ['우리 반/학급회의','우리 반/설문','우리 반/학급 헌법']){await nav(route);assert.equal(await page.locator('.review-inbox').count(),0);}
 await page.evaluate(async()=>(await import('/js/tabs/student-view.js')).previewStudent('s1'));assert.equal(await page.locator('.review-inbox').count(),0);assert.equal(await page.locator('.hero-progress').count(),0);
 assert.deepEqual(errors,[]);console.log('PASS teacher review inbox: absent-safe dots, 13 widths/boundaries, keyboard selection, full details, search/status filters, edit preservation, approve/reject/check/record/play, automatic next, unchanged other areas');
}finally{await browser?.close();await new Promise(resolve=>server.close(resolve));}
