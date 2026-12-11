import assert from 'node:assert/strict';
import http from 'node:http';
import {readFileSync,mkdirSync} from 'node:fs';
import {createRequire} from 'node:module';
import {fileURLToPath} from 'node:url';
import path from 'node:path';
import {auditControls} from './control-audit.js';
const {chromium}=createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE||'playwright');
const root=path.resolve(fileURLToPath(new URL('..',import.meta.url))),shots=process.env.BOOK_SQUARE_SHOTS;
if(shots)mkdirSync(shots,{recursive:true});
const server=http.createServer((req,res)=>{
 const pathname=new URL(req.url,'http://localhost').pathname;
 if(pathname==='/config.js'){res.setHeader('Content-Type','text/javascript');res.end('window.STARTODAY_CONFIG={};');return;}
 const file=path.resolve(root,'.'+(pathname==='/'?'/index.html':pathname));
 if(!file.startsWith(root+path.sep)){res.writeHead(403).end();return;}
 try{res.setHeader('Content-Type',file.endsWith('.js')?'text/javascript':file.endsWith('.css')?'text/css':file.endsWith('.jpg')?'image/jpeg':file.endsWith('.svg')?'image/svg+xml':'text/html');res.end(readFileSync(file));}catch{res.writeHead(404).end();}
});await new Promise(r=>server.listen(0,'127.0.0.1',r));let browser;
try{
 browser=await chromium.launch({executablePath:process.env.CHROMIUM_EXECUTABLE_PATH||'/usr/bin/chromium',headless:true,args:['--no-sandbox']});
 const page=await browser.newPage({viewport:{width:1280,height:1000},reducedMotion:'reduce'}),errors=[];page.on('pageerror',e=>errors.push(e.message));page.setDefaultTimeout(15000);
 await page.goto(`http://127.0.0.1:${server.address().port}`);await page.locator('.demo-login-entry').click();
 await page.evaluate(async()=>{
  const C=await import('/js/core.js'),{store,state}=await import('/js/shared/state.js');let d=C.initialDB();d.students=[{id:'s1',no:1,name:'가온'},{id:'s2',no:2,name:'나래'}];Object.assign(d.settings[0],{schoolName:'책방초등학교',grade:5,classGroup:'1'});
  for(const [id,sid,approved] of [['one','s1',true],['two','s1',true],['friend','s2',true],['private','s1',false]]){
   const book={id,title:'함께 읽는 이야기 '+id,authors:'김작가',summary:'가'.repeat(85),reflection:'나'.repeat(130)};d=C.applyOps(d,C.bookSubmitOps(d,sid,book));if(approved)d=C.applyOps(d,C.bookReviewOps(d,'approve',{id,version:1}));
  }
  store.db=d;localStorage.setItem('startoday-demo-v1',JSON.stringify(d));state.date=C.today();(await import('/js/app.js')).navigate('우리 반/책방 관리');
 });
 const closed=()=>page.waitForFunction(()=>!document.querySelector('#modal').open);
 const widths=[320,360,375,390,412,414,768,1024,1280,1440,1920];
 const check=async label=>{assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth+1),false,label);assert.deepEqual(await page.evaluate(auditControls),[],label);};
 assert.equal(decodeURIComponent(new URL(page.url()).hash),'#우리 반/책방');assert.deepEqual((await page.locator('.teacher-square [data-square-tab]').first().getAttribute('data-square-tab')),'meetings');
 assert.deepEqual((await page.locator('.teacher-square [data-square-tab]').allTextContents()).slice(0,3).map(s=>s.replace(/\s*1$/,'')),['학급회의','책방','우리 반 담벼락']);assert.equal(await page.locator('.books-teacher h2').innerText(),'책방 관리');assert.equal(await page.locator('[data-square-tab=books] .teacher-pending-count').innerText(),'1');
 await page.evaluate(async()=>(await import('/js/tabs/student-view.js')).previewStudent('s1'));
 for(const width of widths){
  await page.setViewportSize({width,height:1000});assert.equal(await page.locator('.student-home-village .student-books-card').count(),0);assert.equal(await page.locator('.student-books-shortcut').count(),1);assert((await page.locator('.book-shortcut-summary').innerText()).includes('승인 2권'));
  const layout=await page.locator('.student-books-shortcut').evaluate(e=>{const a=e.querySelector('.book-shortcut-summary').getBoundingClientRect(),b=e.querySelector('.book-shortcut-actions').getBoundingClientRect();return {height:e.getBoundingClientRect().height,aligned:Math.abs(a.y+a.height/2-b.y-b.height/2)<2,after:!!(document.querySelector('.student-profile-card').compareDocumentPosition(e)&Node.DOCUMENT_POSITION_FOLLOWING),before:!!(e.compareDocumentPosition(document.querySelector('.student-calendar-card'))&Node.DOCUMENT_POSITION_FOLLOWING)};});assert(layout.aligned&&layout.height<=60,`${width}px thin one-line shortcut: ${JSON.stringify(layout)}`);assert(layout.after&&layout.before);if(width===320){for(const n of [0,15,150]){await page.locator('.book-shortcut-summary>span strong').evaluate((e,n)=>e.textContent=n,n);const r=await page.locator('.student-books-shortcut').evaluate(e=>e.getBoundingClientRect().height);assert(r<=60,`320px ${n} approved books must stay in one line: ${r}`);}await page.locator('.book-shortcut-summary>span strong').evaluate(e=>e.textContent='2');}await check('home '+width);
  if(shots&&[390,1280].includes(width)){await page.locator('.student-books-shortcut').scrollIntoViewIfNeeded();await page.screenshot({path:path.join(shots,'home-'+width+'.png'),animations:'disabled'});}
 }
 await page.locator('[data-book-home-register]').click();await page.locator('.book-registration').waitFor();assert.equal(await page.locator('.student-home-village').count(),1);await page.locator('#modal [name=title]').fill('홈에서 바로 등록한 책');await page.locator('#modal [name=authors]').fill('우리 작가');await page.locator('#book-summary').fill('가'.repeat(85));await page.locator('#book-reflection').fill('나'.repeat(130));await page.locator('#modal [type=submit]').click();await closed();assert.equal(await page.locator('.student-books-card').count(),0);assert((await page.locator('.book-shortcut-summary').innerText()).includes('승인 2권'));
 await page.locator('[data-book-open]').focus();await page.keyboard.press('Enter');await page.locator('.student-square[data-square-section=books]').waitFor();assert.equal(await page.locator('.student-books-card').count(),1);assert.equal(await page.locator('.student-books-shortcut').count(),0);assert.equal(await page.locator('.student-square [data-square-tab=books]').evaluate(e=>e===document.activeElement),true);assert.deepEqual((await page.locator('.student-square [data-square-tab]').allTextContents()).slice(0,3),['학급회의','책방','우리 반 담벼락']);assert.equal(await page.locator('.book-spine').count(),2);assert((await page.locator('.book-pending summary').innerText()).includes('대기 2권'));
 for(const width of widths){await page.setViewportSize({width,height:1000});await check('square '+width);const visible=await page.locator('.student-square [data-square-tab=books]').evaluate(e=>{const a=e.getBoundingClientRect(),b=e.parentElement.getBoundingClientRect();return a.left>=b.left-1&&a.right<=b.right+1;});assert(visible);if(shots&&[390,1280].includes(width))await page.screenshot({path:path.join(shots,'square-'+width+'.png'),animations:'disabled'});}
 await page.locator('[data-book-view=cover]').click();await page.locator('.book-cover-book').first().click();await page.locator('.reading-book').waitFor();await page.keyboard.press('Escape');await closed();await page.locator('.book-friends summary').click();await page.locator('[data-book-student=s2]').click();await page.waitForFunction(()=>document.querySelectorAll('.book-cover-book').length===1);
 await page.getByRole('button',{name:'오늘',exact:true}).click();assert((await page.locator('.book-shortcut-summary').innerText()).includes('승인 2권'));await page.locator('[data-book-open]').click();assert.equal(await page.locator('[data-book-student=s1]').getAttribute('aria-pressed'),'true');assert.equal(await page.locator('.book-cover-book').count(),2);
 await page.evaluate(async()=>{const{state,store}=await import('/js/shared/state.js'),view=await import('/js/tabs/student-view.js'),data=view.studentSnapshot(store.db,store.db.students[0]);state.studentSnapshot=data;state.studentUser=data.student;state.impersonatingStudentId=null;store.db=null;store.mode='cloud';(await import('/js/app.js')).render();});assert((await page.locator('.book-shortcut-summary').innerText()).includes('승인 2권'));await page.locator('[data-book-open]').click();assert.equal(await page.locator('.student-square[data-square-section=books]').count(),1);assert.equal(await page.locator('.book-spine,.book-cover-book').count(),2);
 assert.deepEqual(errors,[]);console.log('PASS shared square order/teacher legacy route, home one-line shortcut/own count/direct submission, complete student shelf/friends/viewer/preferences, cloud projection, keyboard, 10 widths +390');
}finally{await browser?.close();await new Promise(r=>server.close(r));}
