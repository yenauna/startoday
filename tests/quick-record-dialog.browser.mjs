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
 try{res.setHeader('Content-Type',file.endsWith('.js')?'text/javascript':file.endsWith('.css')?'text/css':file.endsWith('.webp')?'image/webp':file.endsWith('.jpg')?'image/jpeg':file.endsWith('.png')?'image/png':file.endsWith('.svg')?'image/svg+xml':file.endsWith('.woff2')?'font/woff2':'text/html');res.end(readFileSync(file));}catch{res.writeHead(404).end();}
});
await new Promise(r=>server.listen(0,'127.0.0.1',r));
let browser;
try{
 browser=await chromium.launch({executablePath:process.env.CHROMIUM_EXECUTABLE_PATH||'/usr/bin/chromium',headless:true,args:['--no-sandbox']});
 const page=await browser.newPage({viewport:{width:1280,height:900},reducedMotion:'reduce'}),errors=[];
 page.on('pageerror',e=>errors.push(e.message));page.setDefaultTimeout(10000);
 await page.goto(`http://127.0.0.1:${server.address().port}`);
 await page.getByRole('button',{name:'가상 명단으로 먼저 살펴보기',exact:true}).click();
 await page.evaluate(async()=>{const C=await import('/js/core.js'),{store,state}=await import('/js/shared/state.js'),d=C.initialDB();d.students=Array.from({length:5},(_,i)=>({id:'s'+i,no:i+1,name:['가온','나래','다온','라온','마루'][i],gender:'여'}));d.settings[0].areas=['학습','관계','생활'];store.db=d;state.date=C.today();localStorage.setItem('startoday-demo-v1',JSON.stringify(d));(await import('/js/app.js')).navigate('대시보드');});
 const nav=async tab=>page.evaluate(async tab=>(await import('/js/app.js')).navigate(tab),tab);
 const heroBox=()=>page.locator('.constellation-hero').first().evaluate(e=>{const r=e.getBoundingClientRect();return{y:r.y,h:r.height};});
 const closeDialog=async()=>{await page.locator('#quick-modal .dialog-head button').click();assert.equal(await page.locator('#quick-modal[open]').count(),0);};

 // 1. 대시보드: 본문에는 입력창이 없고, 상단 기록 버튼은 화면 위 팝업을 띄운다.
 const heroBefore=await heroBox();
 assert.equal(await page.locator('#app #quick-form').count(),0);
 assert.equal(await page.locator('.dashboard-top-grid .quick-composer-card').count(),0);
 await page.locator('.header-record-toggle').click();
 assert.equal(await page.locator('#quick-modal[open]').count(),1);
 assert.equal(await page.evaluate(()=>document.querySelector('#quick-modal').matches(':modal')),true);
 assert.equal(await page.locator('#app #quick-form').count(),0);
 assert.equal(await page.locator('.dashboard-top-grid .quick-composer-card').count(),0);
 const heroAfter=await heroBox();
 assert.equal(heroAfter.y,heroBefore.y,'팝업을 열어도 히어로가 밀리지 않는다');
 const dialogBox=await page.locator('#quick-modal').evaluate(e=>{const r=e.getBoundingClientRect();return{x:r.x,y:r.y,w:r.width,h:r.height};});
 // A안(2026-12-09): 빠른 기록도 데스크톱에서는 #modal과 같이 화면 가운데에 뜬다(560px 이하만 위쪽 고정).
 assert(Math.abs((dialogBox.y+dialogBox.h/2)-450)<70,`팝업은 화면 가운데에 뜬다(${dialogBox.y}, ${dialogBox.h})`);
 assert(dialogBox.y>=0&&dialogBox.y+dialogBox.h<=901,'팝업이 화면 안에 들어온다');
 assert(dialogBox.x>=0&&dialogBox.x+dialogBox.w<=1280+1,'팝업이 화면 밖으로 나가지 않는다');
 assert.equal(await page.evaluate(()=>document.activeElement?.id),'quick-text','열면 내용 칸에 커서가 간다');

 // 2. 팝업 안에서 모든 칸이 그대로 동작한다: 학생·분야·옵션·내용 → 저장.
 await page.locator('#quick-modal #quick-student-query').fill('2');
 await page.locator('#quick-modal #quick-student-query').press('Enter');
 assert.deepEqual(await page.locator('#quick-modal [data-selected-id]').evaluateAll(es=>es.map(e=>e.dataset.selectedId)),['s1']);
 await page.locator('#quick-modal .area-chip').filter({hasText:'관계'}).click();
 assert.equal(await page.locator('#quick-modal .area-chip[aria-pressed=true]').count(),1);
 await page.locator('#quick-modal .quick-options-toggle').click();
 await page.locator('#quick-modal #quick-private').check();
 await page.locator('#quick-modal #quick-text').fill('쉬는 시간에 친구를 도와줌');
 await page.screenshot({path:'/tmp/quick-record-dialog-1280.png'});
 assert.deepEqual(await page.locator('#quick-modal .record-action').allTextContents(),['칭찬','기록','조언']);
 await page.locator('#quick-modal .record-action').first().click();
 await page.waitForFunction(()=>!document.querySelector('#quick-modal[open]'));
 const saved=await page.evaluate(async()=>{const {store}=await import('/js/shared/state.js');const r=store.db.records.at(-1);return{kind:r.kind,text:r.text,areas:r.areas,printIncluded:r.printIncluded,studentIds:r.studentIds,n:store.db.records.length};});
 assert.deepEqual(saved,{kind:'칭찬',text:'쉬는 시간에 친구를 도와줌',areas:['관계'],printIncluded:false,studentIds:['s1'],n:1});
 assert.equal(await page.locator('#app #quick-form').count(),0,'저장 뒤에는 본문에 입력창이 남지 않는다');

 // 3. 시간·교시 선택은 다른 팝업(#modal)으로 떠도 기록창을 지우지 않는다.
 await page.locator('.header-record-toggle').click();
 await page.locator('#quick-modal .quick-period-toggle').click();
 await page.waitForFunction(()=>document.querySelector('#modal[open]'));
 assert.equal(await page.locator('#quick-modal[open]').count(),1);
 await page.locator('#modal .period-card').filter({hasText:'3교시'}).click();
 await page.waitForFunction(()=>!document.querySelector('#modal[open]'));
 assert.equal(await page.locator('#quick-modal #quick-form').count(),1);
 assert.match(await page.locator('#quick-modal #quick-period').innerText(),/3교시/);

 // 4. Esc는 저장 없이 닫고, 본문에 인라인 입력창을 남기지 않는다.
 await page.keyboard.press('Escape');
 await page.waitForFunction(()=>!document.querySelector('#quick-modal[open]'));
 assert.equal(await page.locator('#app #quick-form').count(),0);
 assert.equal(await page.evaluate(async()=>(await import('/js/shared/state.js')).state.selected.length),0);

 // 5. 기록 탭 '전체 기록'은 기존처럼 본문 입력창을 쓰고, 사건 구역에서는 팝업으로 뜬다.
 await nav('기록');
 assert.equal(await page.locator('#main #quick-form').count(),1);
 assert.equal(await page.locator('#quick-modal[open]').count(),0);
 await nav('기록/사건');
 assert.equal(await page.locator('#app #quick-form').count(),0);
 await page.locator('.header-record-toggle').click();
 assert.equal(await page.locator('#quick-modal[open]').count(),1);
 await page.keyboard.press('Escape');
 await page.waitForFunction(()=>!document.querySelector('#quick-modal[open]'));

 // 6. 여덟 폭에서 팝업이 화면을 넘지 않고 페이지에도 가로 스크롤이 생기지 않는다.
 await nav('대시보드');
 for(const width of [320,375,414,768,1024,1280,1440,1920]){
  await page.setViewportSize({width,height:width===768?1024:900});
  await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
  await page.locator('.header-record-toggle').click();
  await page.waitForFunction(()=>document.querySelector('#quick-modal[open]'));
  const box=await page.locator('#quick-modal').evaluate(e=>{const r=e.getBoundingClientRect();return{x:r.x,y:r.y,right:r.right,bottom:r.bottom,w:r.width,h:r.height,scroll:e.scrollWidth,client:e.clientWidth};});
  assert(box.x>=0&&box.right<=width+1,`팝업 좌우 (${width})`);
  assert(box.y>=0&&box.bottom<=((width===768?1024:900)+1),`팝업 상하 (${width})`);
  assert.equal(box.scroll>box.client+1,false,`팝업 내부 가로 넘침 (${width})`);
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth+1),false,`페이지 가로 넘침 (${width})`);
  assert(await page.locator('#quick-modal .record-action').first().isVisible(),`기록 종류 버튼 (${width})`);
  if([320,390,1280].includes(width))await page.locator('#quick-modal').screenshot({path:`/tmp/quick-record-dialog-${width}.png`});
  await closeDialog();
 }
 assert.deepEqual(errors,[]);
 console.log('PASS: 상단 기록 버튼이 본문을 밀지 않고 화면 위 팝업으로 뜨고, 팝업 안의 학생·분야·옵션·교시·저장이 그대로 동작하며 기록 탭 본문 입력창과 여덟 폭 배치도 유지된다');
}finally{await browser?.close();await new Promise(r=>server.close(r));}
