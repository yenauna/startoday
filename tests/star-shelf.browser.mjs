import assert from 'node:assert/strict';
import http from 'node:http';
import {readFileSync,mkdirSync} from 'node:fs';
import {createRequire} from 'node:module';
import {fileURLToPath} from 'node:url';
import path from 'node:path';
import {auditControls} from './control-audit.js';
const {chromium}=createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE||'playwright');
const root=path.resolve(fileURLToPath(new URL('..',import.meta.url))),shots=process.env.PALETTE_SHOTS||'/tmp/startoday-star-shelf';mkdirSync(shots,{recursive:true});
const server=http.createServer((req,res)=>{
 const pathname=new URL(req.url,'http://localhost').pathname;
 if(pathname==='/config.js'){res.setHeader('Content-Type','text/javascript');res.end('window.STARTODAY_CONFIG={};');return;}
 const file=path.resolve(root,'.'+(pathname==='/'?'/index.html':pathname));if(!file.startsWith(root+path.sep)){res.writeHead(403).end();return;}
 try{res.setHeader('Content-Type',file.endsWith('.js')?'text/javascript':file.endsWith('.css')?'text/css':file.endsWith('.jpg')?'image/jpeg':file.endsWith('.svg')?'image/svg+xml':'text/html');res.end(readFileSync(file));}catch{res.writeHead(404).end();}
});await new Promise(r=>server.listen(0,'127.0.0.1',r));let browser;
try{
 browser=await chromium.launch({executablePath:process.env.CHROMIUM_EXECUTABLE_PATH||'/usr/bin/chromium',headless:true,args:['--no-sandbox']});
 const page=await browser.newPage({viewport:{width:1280,height:960},reducedMotion:'reduce'}),errors=[],coverRequests=[];page.setDefaultTimeout(10000);page.on('pageerror',e=>errors.push(e.message));
 await page.route('https://search1.kakaocdn.net/**',route=>{coverRequests.push(route.request().url());return route.fulfill({contentType:'image/svg+xml',body:'<svg xmlns="http://www.w3.org/2000/svg" width="120" height="180"><rect width="120" height="180" fill="#c9b691"/></svg>'});});
 await page.goto(`http://127.0.0.1:${server.address().port}`);await page.locator('.demo-login-entry').click();
 await page.evaluate(async()=>{
  const C=await import('/js/core.js'),{store,state}=await import('/js/shared/state.js');let d=C.initialDB();const date=C.today();d.students=[{id:'s1',no:1,name:'가온'},{id:'s2',no:2,name:'나래'},{id:'s3',no:3,name:'다온'},{id:'s4',no:4,name:'라온'}];
  for(let i=0;i<7;i++){const b={id:'shelf-'+i,title:['봄','함께 사는 우리','길고 긴 제목도 또렷하게 읽는 친구들의 이야기','색이 다른 책','조회에 실패한 책','직접 입력한 책','친구가 읽은 책'][i],authors:i===2?'여러 명의 저자가 함께 쓰고 엮은 책':'김작가',thumbnail:i===5?'':'https://search1.kakaocdn.net/'+(i===0||i===3?'dark':i===4?'failed':i===6?'friend':'light')+'.jpg',summary:'가'.repeat(85),reflection:'나'.repeat(130)};d=C.applyOps(d,C.bookSubmitOps(d,i===6?'s2':'s1',b));d=C.applyOps(d,C.bookReviewOps(d,'approve',{id:b.id,version:1}));}
  d.assignments=[{id:'task',date,title:'오늘 할 일',target:'all',repeat:{type:'none'}}];d.assignmentStates=[{id:C.stateId('task',date,'s1'),assignmentId:'task',date,studentId:'s1',status:'완료'}];d.attendance=[{studentId:'s4',date,excluded:true}];
  window.originalShelf=structuredClone(d);store.db=d;state.date=date;localStorage.setItem('startoday-demo-v1',JSON.stringify(d));(await import('/js/app.js')).render();
 });
 assert.equal(await page.locator('svg.hero-progress-dot').count(),3);assert.equal(await page.locator('.hero-progress-dot.is-complete').count(),1);assert.equal(await page.locator('.hero-progress').getAttribute('aria-label'),'완료 1 / 3명');
 const filled=await page.locator('.hero-progress-dot.is-complete').evaluate(e=>getComputedStyle(e).fill),empty=await page.locator('.hero-progress-dot:not(.is-complete)').first().evaluate(e=>getComputedStyle(e).fill);assert.notEqual(filled,empty);assert.equal(await page.locator('.hero-progress-dot path').count(),3);
 await page.evaluate(async()=>{
  const C=await import('/js/core.js'),{store}=await import('/js/shared/state.js'),date=C.today();store.db.students=Array.from({length:42},(_,i)=>({id:'many'+i,no:i+1,name:'학생'+i}));store.db.attendance=store.db.students.slice(35).map(s=>({studentId:s.id,date,excluded:true}));store.db.assignmentStates=store.db.students.slice(0,20).map(s=>({id:C.stateId('task',date,s.id),assignmentId:'task',date,studentId:s.id,status:'완료'}));(await import('/js/app.js')).render();
 });
 for(const width of [320,360,375,390,412,414,768,1024,1280,1440,1920]){
  await page.setViewportSize({width,height:960});assert.equal(await page.locator('svg.hero-progress-dot').count(),35);assert.equal(await page.locator('.hero-progress-dot.is-complete').count(),20);const box=await page.locator('.hero-progress-dots').boundingBox();assert(box.width<=208.1);assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth+1),false,'stars '+width);if([390,1280].includes(width))await page.locator('.dashboard-hero-bar').screenshot({path:path.join(shots,'stars-'+width+'.png')});
 }
 await page.evaluate(async()=>{const {store}=await import('/js/shared/state.js');store.db=structuredClone(window.originalShelf);localStorage.setItem('startoday-demo-v1',JSON.stringify(store.db));window.paletteCalls=[];store.client={functions:{invoke:async(name,{body})=>{window.paletteCalls.push(body);if(body.action==='palette')return {data:{palettes:body.thumbnails.map(thumbnail=>({thumbnail,palette:thumbnail.includes('failed')?[]:thumbnail.includes('dark')?['#102838','#d7b781','#729a91']:['#f5e8ca','#bd9b85','#849caa']}))}};return {data:{books:[{title:'검색으로 고른 책',authors:'검색 저자',thumbnail:'https://search1.kakaocdn.net/search.jpg',palette:['#3b524a','#d4bd98','#849caa']}],hasMore:false}};}}};await (await import('/js/tabs/student-view.js')).previewStudent('s1');});
 await page.locator('[data-book-open]').click();await page.waitForFunction(()=>document.querySelector('.book-spine[data-book-id="shelf-0"]')?.style.getPropertyValue('--book-spine-ink')==='#ffffff');
 assert.equal(await page.locator('.book-spine img,.book-spine-thumbnail').count(),0);assert.equal(coverRequests.length,0,'책등은 CDN 이미지를 직접 로드하지 않는다');
 const before=await page.evaluate(async()=>JSON.stringify((await import('/js/shared/state.js')).store.db));
 assert.equal(await page.evaluate(()=>window.paletteCalls.filter(c=>c.action==='palette').length),1);
 const checkShelf=async width=>{
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth+1),false,'shelf '+width);assert.equal(await page.locator('.book-shelf').evaluate(e=>e.scrollWidth>e.clientWidth+1),false);assert.deepEqual(await page.evaluate(auditControls),[]);
  const issues=await page.locator('.book-spine').evaluateAll(async elements=>{
   const {bookColorContrast}=await import('/js/shared/book-shelf.js'),toHex=value=>'#'+value.match(/[\d.]+/g).slice(0,3).map(v=>Math.round(Number(v)).toString(16).padStart(2,'0')).join('');
   return elements.flatMap(element=>{const problems=[],base=element.style.getPropertyValue('--book-spine-color');for(const field of element.querySelectorAll('.book-spine-title,.book-spine-author')){const c=getComputedStyle(field);if(bookColorContrast(base,toHex(c.color))<4.5)problems.push({type:'contrast',id:element.dataset.bookId});if(field.scrollWidth>field.clientWidth+1||field.scrollHeight>field.clientHeight+1)problems.push({type:'text-clipped',id:element.dataset.bookId,cls:field.className,w:field.clientWidth,sw:field.scrollWidth,h:field.clientHeight,sh:field.scrollHeight});}return problems;});
  });assert.deepEqual(issues,[],'readable text '+width);
 };
 for(const width of [320,360,375,390,412,414,768,1024,1280,1440,1920]){await page.setViewportSize({width,height:960});await page.locator('.student-books-card').scrollIntoViewIfNeeded();await checkShelf(width);if([390,1280].includes(width))await page.locator('.student-books-card').screenshot({path:path.join(shots,'spines-'+width+'.png')});}
 await page.locator('.book-spine').first().focus();await page.keyboard.press('Enter');await page.locator('.reading-book').waitFor();assert.equal(await page.locator('.book-metadata img').count(),1);await page.keyboard.press('Escape');
 await page.locator('[data-book-view=cover]').click();assert.equal(await page.locator('.book-cover-book').count(),6);assert(await page.locator('.book-cover-book img').count());for(const width of [320,390,768,1024,1280,1920]){await page.setViewportSize({width,height:960});assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth+1),false);}
 await page.locator('[data-book-view=spine]').click();await page.locator('.book-friends summary').click();await page.locator('[data-book-student=s2]').click();await page.waitForFunction(()=>document.querySelectorAll('.book-spine').length===1);assert.equal(await page.locator('.book-spine img').count(),0);await page.locator('.book-spine').click();assert((await page.locator('.book-metadata').innerText()).includes('친구가 읽은 책'));assert.equal(await page.locator('#modal [type=submit]').count(),0);await page.keyboard.press('Escape');
 await page.locator('[data-book-student=s1]').click();await page.locator('[data-book-register]').click();await page.locator('#book-query').fill('검색');await page.locator('#book-query').press('Enter');await page.locator('[data-book-result]').click();assert.equal(await page.evaluate(async()=>(await import('/js/shared/book-palettes.js')).bookPaletteCache.get('https://search1.kakaocdn.net/search.jpg')?.length),3);
 await page.evaluate(async()=>{const {store}=await import('/js/shared/state.js');window.originalBookAction=store.booksAction;store.booksAction=async(action,payload)=>{if(action==='submit'){window.bookSubmitPayload=payload;throw Error('제출 형식 확인');}return window.originalBookAction.call(store,action,payload);};});
 await page.locator('#book-summary').fill('가'.repeat(85));await page.locator('#book-reflection').fill('나'.repeat(130));await page.locator('#modal [type=submit]').click();await page.waitForFunction(()=>!!window.bookSubmitPayload);assert.equal(await page.evaluate(()=>Object.hasOwn(window.bookSubmitPayload,'palette')),false);
 await page.evaluate(async()=>{const{store}=await import('/js/shared/state.js');store.booksAction=window.originalBookAction;});await page.keyboard.press('Escape');
 assert.equal(await page.evaluate(async()=>JSON.stringify((await import('/js/shared/state.js')).store.db)),before,'배색은 책·보상·DB를 수정하지 않는다');
 const cached=await page.evaluate(()=>JSON.parse(localStorage.getItem('startoday-book-palettes-v1')));assert(cached.length>=4);assert(cached.every(row=>Object.keys(row).sort().join(',')==='at,palette,thumbnail'));
 await page.getByRole('button',{name:'교사 화면으로 돌아가기',exact:true}).click();await page.reload();if(await page.locator('.demo-login-entry').isVisible())await page.locator('.demo-login-entry').click();
 await page.evaluate(async()=>{const{store}=await import('/js/shared/state.js');window.cacheHits=[];store.client={functions:{invoke:async(_,{body})=>{window.cacheHits.push(body);return {data:{palettes:[]}};}}};await(await import('/js/tabs/student-view.js')).previewStudent('s1');});await page.locator('[data-book-open]').click();await page.locator('.book-spine[data-book-id="shelf-0"]').waitFor();assert.equal(await page.locator('.book-spine[data-book-id="shelf-0"]').evaluate(e=>e.style.getPropertyValue('--book-spine-ink')),'#ffffff');assert(await page.evaluate(()=>window.cacheHits.every(body=>body.thumbnails.every(url=>url.includes('failed')))));
 assert.deepEqual(errors,[]);console.log('PASS stars and shelves: 11 widths, 208px wrap, absent exclusion, no spine thumbnails/CDN canvas, 3-color server cache hydration, dark/light AA contrast, no text clipping, cover/viewer/friends, search palette cache, reload cache, unchanged DB/rewards');
}finally{await browser?.close();await new Promise(r=>server.close(r));}
