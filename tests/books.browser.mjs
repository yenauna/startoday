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
 try{res.setHeader('Content-Type',file.endsWith('.js')?'text/javascript':file.endsWith('.css')?'text/css':file.endsWith('.png')?'image/png':file.endsWith('.jpg')?'image/jpeg':file.endsWith('.svg')?'image/svg+xml':'text/html');res.end(readFileSync(file));}catch{res.writeHead(404).end();}
});
await new Promise(r=>server.listen(0,'127.0.0.1',r));
const url=`http://127.0.0.1:${server.address().port}`;
let browser;
try{
 browser=await chromium.launch({executablePath:process.env.CHROMIUM_EXECUTABLE_PATH||'/usr/bin/chromium',headless:true,args:['--no-sandbox']});
 const page=await browser.newPage({viewport:{width:1280,height:1000},reducedMotion:'reduce'}),errors=[];page.on('pageerror',e=>errors.push(e.message));page.setDefaultTimeout(15000);
 await page.goto(url);await page.locator('.demo-login-entry').click();
 await page.evaluate(async()=>{
  const C=await import('/js/core.js'),{store,state}=await import('/js/shared/state.js');let d=C.initialDB();d.students=[{id:'s1',no:1,name:'가온'},{id:'s2',no:2,name:'나래'}];
  const book=(id,student='s1')=>({id,title:'함께 읽는 이야기 '+id,authors:'김작가',publisher:'별빛출판',summary:'어린 주인공이 친구와 함께 마을을 걸으며 서로 도와야 하는 까닭을 알아가는 이야기다. 잘못한 일은 솔직하게 말하고 용기를 내어 친구에게 먼저 손을 내밀었다.'.padEnd(85,' '),reflection:'친구에게 먼저 말을 걸기가 어려워도 마음을 솔직히 전하면 서로 이해할 수 있다는 생각이 들었다. 나도 친구가 어려워하는 모습을 보면 그냥 지나치지 않고 무엇을 도와줄 수 있는지 물어보고 싶다. 작은 행동도 상대에게 힘이 될 수 있음을 기억하겠다.'.slice(0,130)});
  for(let i=1;i<=14;i++){const b=book('seed'+i);d=C.applyOps(d,C.bookSubmitOps(d,'s1',b));d=C.applyOps(d,C.bookReviewOps(d,'approve',{id:b.id,version:1}));}
  for(const id of ['friend-approved','friend-private']){d=C.applyOps(d,C.bookSubmitOps(d,'s2',book(id)));if(id==='friend-approved')d=C.applyOps(d,C.bookReviewOps(d,'approve',{id,version:1}));}
  store.db=d;localStorage.setItem('startoday-demo-v1',JSON.stringify(d));state.tab='대시보드';state.date=C.today();(await import('/js/app.js')).render();
 });
 const preview=async id=>{await page.evaluate(async id=>(await import('/js/tabs/student-view.js')).previewStudent(id),id);await page.locator('[data-book-open]').click();await page.locator('.student-books-card').waitFor();};
 const teacher=async()=>{await page.getByRole('button',{name:'교사 화면으로 돌아가기',exact:true}).click();await page.evaluate(async()=>(await import('/js/app.js')).navigate('광장/책방 관리'));await page.locator('.books-teacher').waitFor();};
 const closed=()=>page.waitForFunction(()=>!document.querySelector('#modal').open);
 await preview('s1');
 assert.equal(await page.locator('.book-spine').count(),14);assert.equal(await page.locator('.book-spine small').first().evaluate(e=>getComputedStyle(e).writingMode),'vertical-rl');
 assert(await page.locator('.student-books-card').evaluate(e=>!!e.closest('.student-square[data-square-section=books]')));
 await page.locator('[data-book-register]').click();
 await page.locator('#book-query').fill('검색 실패');await page.locator('.book-search-controls button').click();await page.getByText('지금은 검색을 연결할 수 없어요.',{exact:false}).waitFor();
 await page.locator('#modal [name=title]').fill('친구와 읽은 아주 긴 책 제목을 적어도 안전하게 보이는 독서책');await page.locator('#modal [name=authors]').fill('김작가');
 await page.locator('#book-summary').fill('가'.repeat(79));await page.locator('#book-reflection').fill('나'.repeat(120));assert.equal(await page.locator('#modal [type=submit]').isDisabled(),true);
 await page.locator('#book-summary').fill('가'.repeat(79)+' ');assert.equal(await page.locator('#modal [type=submit]').isDisabled(),false);assert.equal(await page.locator('#book-summary-count').innerText(),'80 / 100자');
 await page.locator('#modal [type=submit]').click();await closed();assert.equal(await page.locator('.book-spine').count(),14);assert((await page.locator('.book-pending summary').innerText()).includes('대기 1권'));
 await teacher();await page.locator('[data-review-inbox=books] .review-inbox-row').filter({hasText:'친구와 읽은 아주 긴 책'}).click();let card=page.locator('.book-review-card').filter({hasText:'친구와 읽은 아주 긴 책'});await card.getByRole('button',{name:'승인',exact:true}).click();await card.waitFor({state:'detached'});
 assert.equal(await page.evaluate(async()=>(await import('/js/shared/state.js')).store.db.records.filter(r=>r.bookMilestone===15).length),1);
 const other=page.locator('.book-review-card').filter({hasText:'friend-private'});await other.getByRole('button',{name:'거절',exact:true}).click();await page.getByRole('button',{name:'만화책은 책장에 등록할 수 없어요.',exact:true}).click();await page.locator('#modal [type=submit]').click();await closed();
 await preview('s1');assert.equal(await page.locator('.book-spine').count(),15);await page.locator('.student-books-card').screenshot({path:'/workspace/work/bookshelf/shelf.png'});await page.getByRole('button',{name:'별빛 교실',exact:true}).click();await page.getByRole('button',{name:'칭호도감 열기',exact:true}).click();await page.locator('[data-equip-title="reading:1"]').click();await page.waitForFunction(()=>document.querySelector('[data-equip-title="reading:1"]')?.disabled);await page.keyboard.press('Escape');await closed();assert(await page.locator('.kingdom-badge[data-equipped-title="reading:1"]').count());await page.locator('[data-book-open]').click();
 await page.locator('.book-friends summary').click();await page.locator('[data-book-student="s2"]').click();await page.waitForFunction(()=>document.querySelectorAll('.book-spine').length===1);assert(!(await page.locator('.student-books-card').innerText()).includes('friend-private'));
 await page.locator('.book-spine').click();await page.locator('.reading-book').waitFor();assert((await page.locator('.book-writing').innerText()).includes('줄거리 요약'));assert.equal(await page.locator('#modal [type=submit]').count(),0);await page.keyboard.press('Escape');await closed();
 await page.locator('[data-book-student="s1"]').click();await page.locator('.book-spine').last().click();await page.locator('.reading-book').waitFor();
 const {auditControls}=await import('./control-audit.js');
 for(const width of [320,360,375,390,412,414,768,1024,1280,1440,1920]){
  await page.setViewportSize({width,height:1000});assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth+1),false,'viewer overflow '+width);assert.equal(await page.locator('.reading-book').evaluate(e=>e.scrollWidth>e.clientWidth+2),false,'book overflow '+width);assert.deepEqual(await page.evaluate(auditControls),[]);
  if(width===390||width===1280)await page.screenshot({path:`/workspace/work/bookshelf/reader-${width}.png`,animations:'disabled'});
 }
 await page.keyboard.press('Escape');await closed();
 // Search responses are untrusted metadata; the selected title and warning are rendered as text.
 await page.evaluate(async()=>{const{store}=await import('/js/shared/state.js');store.client={functions:{invoke:async()=>({data:{books:[{title:'만화 <이야기>',authors:'책작가',publisher:'책출판',contents:'만화 소개',thumbnail:'',isbn:'9781234567890',comicWarning:true}],hasMore:false}})}};});
 await page.locator('[data-book-register]').click();await page.locator('#book-query').fill('만화');await page.locator('#book-query').press('Enter');await page.locator('[data-book-result="0"]').click();assert.equal(await page.locator('#modal [name=title]').inputValue(),'만화 <이야기>');assert.equal(await page.locator('.book-comic-warning').isVisible(),true);assert.equal(await page.locator('#modal 이야기').count(),0);await page.keyboard.press('Escape');await closed();
 // Editor and teacher review grids remain usable across the complete viewport set.
 for(const width of [320,360,375,412,414,768,1024,1280,1440,1920]){
  await page.setViewportSize({width,height:1000});await page.locator('[data-book-register]').click();assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth+1),false,'form overflow '+width);const formOverflow=await page.locator('.book-registration').evaluate(e=>e.scrollWidth>e.clientWidth+1);if(formOverflow)console.log(await page.locator('.book-registration').evaluate(e=>[e,...e.querySelectorAll('*')].filter(n=>n.scrollWidth>n.clientWidth+1).map(n=>({tag:n.tagName,cls:n.className,width:n.clientWidth,scroll:n.scrollWidth,box:n.getBoundingClientRect().toJSON(),min:getComputedStyle(n).minWidth}))),width);assert.equal(formOverflow,false,'internal form overflow '+width);assert.deepEqual(await page.evaluate(auditControls),[]);await page.keyboard.press('Escape');await closed();
 }
 await teacher();await page.locator('[data-book-status="approved"]').click();
 for(const width of [320,360,375,412,414,768,1024,1280,1440,1920]){
  await page.setViewportSize({width,height:1000});assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth+1),false,'teacher overflow '+width);assert.deepEqual(await page.evaluate(auditControls),[]);if(width===390||width===1280)await page.screenshot({path:`/workspace/work/bookshelf/teacher-${width}.png`,animations:'disabled'});
 }
 assert.deepEqual(errors,[]);console.log('PASS books browser: search fallback/selection, counts, submission/review, title reward, private friend shelf, viewer, keyboard, 10 widths');
}finally{await browser?.close();await new Promise(r=>server.close(r));}
