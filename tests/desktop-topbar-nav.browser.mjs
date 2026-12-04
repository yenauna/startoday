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
 const page=await browser.newPage({viewport:{width:1280,height:900},reducedMotion:'reduce'}),errors=[];
 page.on('pageerror',e=>errors.push(e.message));page.setDefaultTimeout(10000);
 await page.route(url=>!['127.0.0.1','localhost'].includes(url.hostname),r=>r.abort());
 await page.goto(`http://127.0.0.1:${server.address().port}`);await page.getByRole('button',{name:'가상 명단으로 먼저 살펴보기',exact:true}).click();
 await page.locator('.student[data-student-id]').first().waitFor();
 // 처리 대기 배지: 기록 2건, 광장(전체) 3건.
 await page.evaluate(async()=>{const {store}=await import('/js/shared/state.js'),C=await import('/js/core.js');const s=store.db.students[0],common={studentId:s.id,date:C.today(),createdAt:C.now()};store.db.praise_requests=[{...common,id:C.uid(),targetId:s.id,text:'친구를 도와줌',areas:['관계'],status:'pending'}];store.db.student_reports=[{...common,id:C.uid(),targetId:s.id,text:'확인이 필요해요',status:'received'}];store.db.song_requests=[{...common,id:C.uid(),trackId:'test-song',title:'테스트 노래',artist:'교실',status:'pending'}];localStorage.setItem('startoday-demo-v1',JSON.stringify(store.db));(await import('/js/app.js')).render();});
 const state=()=>page.evaluate(()=>({
  toggle:!!document.querySelector('#navigation-toggle')?.getClientRects().length,
  menu:!!document.querySelector('#header-menu')?.getClientRects().length,
  tabbar:!!document.querySelector('.mobile-tabbar')?.getClientRects().length,
  drawerOpen:document.querySelector('#navigation-drawer')?.open,
  headerHeight:Math.round(document.querySelector('header.top').getBoundingClientRect().height),
  overflow:document.documentElement.scrollWidth>innerWidth+1,
 }));

 // ── 1단계: 넓은 PC(1100~1920)는 학급명 옆 인라인 메뉴 6개, 햄버거·드로어·탭바는 없다. ──
 for(const width of [1920,1440,1280,1200,1100]){
  await page.setViewportSize({width,height:900});await page.evaluate(()=>scrollTo(0,0));await page.waitForTimeout(80);
  const s=await state();
  assert.equal(s.menu,true,`inline menu visible ${width}`);
  assert.equal(s.toggle,false,`hamburger hidden ${width}`);
  assert.equal(s.tabbar,false,`tabbar hidden ${width}`);
  assert.equal(s.drawerOpen,false,`drawer closed ${width}`);
  assert.equal(s.overflow,false,`no horizontal overflow ${width}`);
  assert.equal(s.headerHeight,46,`header height ${width}`);
  const layout=await page.evaluate(()=>{
   const brand=document.querySelector('.brand-home').getBoundingClientRect();
   const menu=document.querySelector('#header-menu').getBoundingClientRect();
   const items=[...document.querySelectorAll('#header-menu .header-menu-tab')].map(e=>({text:e.querySelector('span')?.textContent||'',...(()=>{const r=e.getBoundingClientRect();return{x:r.x,right:r.right,top:r.top,bottom:r.bottom,width:r.width};})()}));
   const actions=[...document.querySelectorAll('.teacher-header-actions>button')].map(e=>{const r=e.getBoundingClientRect();return{x:r.x,right:r.right,top:r.top,bottom:r.bottom};});
   const header=document.querySelector('header.top').getBoundingClientRect();
   return {brand:{right:brand.right},menu:{x:menu.x,right:menu.right,top:menu.top,bottom:menu.bottom},items,actions,header:{x:header.x,right:header.right}};
  });
  assert.deepEqual(layout.items.map(i=>i.text),['대시보드','기록','일정','경제','광장','설정','디자인'],`menu labels ${width}`);
  assert.equal(layout.items.length,7);
  // 학급명 바로 옆에서 시작하고, 7개(임시 디자인 탭 포함)가 한 줄(같은 top/bottom)로 놓인다.
  // 학급명 덩어리와 주 메뉴는 2026-12-02부터 gap 8px + margin 14px = 22px 벌려 둔다.
  assert(layout.menu.x-layout.brand.right>=18&&layout.menu.x-layout.brand.right<=28,`menu spaced from brand ${width}`);
  assert.equal(new Set(layout.items.map(i=>i.top)).size,1,`single row ${width}`);
  assert.equal(new Set(layout.items.map(i=>i.bottom)).size,1,`single row ${width}`);
  assert(layout.items.every(i=>i.bottom-i.top<=40),`compact row ${width}`);
  // 오른쪽 액션 4개와 겹치지 않고, 모두 화면 안에 있다.
  assert(layout.menu.right<layout.actions[0].x-8,`menu clear of actions ${width}`);
  for(const box of [...layout.items,...layout.actions])assert.equal(box.right<=width+1,true,`inside viewport ${width}`),assert.equal(box.x>=0,true,`inside viewport ${width}`);
  // 액션 버튼 4개도 한 줄.
  assert.equal(new Set(layout.actions.map(a=>a.top)).size,1,`actions single row ${width}`);
 }
 // 배지와 활성 표시는 인라인 메뉴에도 그대로 있다.
 assert.equal(await page.locator('#header-menu [data-header-tab="기록"] .teacher-pending-count').innerText(),'2');
 assert.equal(await page.locator('#header-menu [data-header-tab="광장"] .teacher-pending-count').innerText(),'3');
 assert.equal(await page.locator('#header-menu .header-menu-tab.active').getAttribute('aria-current'),'page');
 assert.equal(await page.locator('#header-menu .header-menu-tab.active').innerText(),'대시보드');
 // 클릭하면 그 탭으로 이동하고 활성 표시가 따라간다.
 await page.locator('#header-menu [data-header-tab="일정"]').click();await page.locator('.calendar').waitFor();
 assert.equal(await page.locator('#header-menu .header-menu-tab.active').innerText(),'일정');
 assert.equal(await page.locator('#header-menu [data-header-tab="일정"]').getAttribute('aria-current'),'page');
 await page.locator('#header-menu [data-header-tab="경제"]').click();await page.locator('.economy-assets').waitFor();
 assert.equal(await page.locator('#header-menu .header-menu-tab.active').innerText(),'경제');
 await page.screenshot({path:'/workspace/work/desktop-topbar-nav-1280.png',clip:{x:0,y:0,width:1280,height:60}});

 // ── 2단계: 중간 너비(761~1099)는 햄버거 드로어, 인라인 메뉴는 숨긴다. ──
 for(const width of [1099,1024,900,768]){
  await page.setViewportSize({width,height:900});await page.waitForTimeout(80);
  const s=await state();
  assert.equal(s.toggle,true,`hamburger visible ${width}`);
  assert.equal(s.menu,false,`inline menu hidden ${width}`);
  assert.equal(s.tabbar,false,`tabbar hidden ${width}`);
  assert.equal(s.overflow,false,`no overflow ${width}`);
  assert.equal(s.headerHeight,46,`header height ${width}`);
  await page.locator('#navigation-toggle').click();
  assert.equal(await page.locator('#navigation-drawer').evaluate(e=>e.open),true,`drawer opens ${width}`);
  assert.equal(await page.locator('.drawer-tabs button').count(),7);
  assert.equal(await page.locator('.drawer-tabs [aria-current="page"]').innerText(),'경제');
  if(width===1099||width===768)await page.screenshot({path:`/workspace/work/desktop-topbar-nav-drawer-${width}.png`});
  await page.keyboard.press('Escape');
  assert.equal(await page.locator('#navigation-drawer').evaluate(e=>e.open),false);
  await page.waitForFunction(()=>document.querySelector('#navigation-toggle').getAttribute('aria-expanded')==='false');
 }
 await page.locator('#navigation-toggle').click();await page.locator('#navigation-drawer').getByRole('button',{name:'기록',exact:true}).click();
 await page.locator('.teacher-section-tabs').waitFor();assert.equal(await page.evaluate(async()=>(await import('/js/shared/state.js')).state.tab),'기록');

 // ── 3단계: 모바일(760 이하)은 하단 탭 바만, 상단 메뉴·햄버거는 숨긴다. ──
 for(const width of [760,414,390]){
  await page.setViewportSize({width,height:900});await page.waitForTimeout(80);
  const s=await state();
  assert.equal(s.tabbar,true,`tabbar visible ${width}`);
  assert.equal(s.toggle,false,`hamburger hidden ${width}`);
  assert.equal(s.menu,false,`inline menu hidden ${width}`);
  assert.equal(s.overflow,false,`no overflow ${width}`);
  assert.equal(await page.locator('.mobile-tabbar button').count(),7);
  await page.locator('.mobile-tabbar [data-mobile-tab="설정"]').click();await page.locator('.settings-app-bar').waitFor();
  assert.equal(await page.locator('.mobile-tabbar [data-mobile-tab="설정"]').getAttribute('aria-current'),'page');
  await page.locator('.mobile-tabbar [data-mobile-tab="대시보드"]').click();await page.locator('.student[data-student-id]').first().waitFor();
  if(width===390)await page.screenshot({path:'/workspace/work/desktop-topbar-nav-390.png'});
 }
 // 경계: 1100은 인라인, 1099는 드로어, 761은 드로어, 760은 탭 바.
 for(const [width,expect] of [[1100,'inline'],[1099,'drawer'],[761,'drawer'],[760,'mobile']]){
  await page.setViewportSize({width,height:900});await page.waitForTimeout(80);
  const mode=await page.evaluate(()=>matchMedia('(max-width:760px)').matches?'mobile':matchMedia('(min-width:1100px)').matches?'inline':'drawer');
  assert.equal(mode,expect,`breakpoint ${width}`);
 }
 assert.deepEqual(errors,[]);
 console.log('PASS 3단계 반응형 메뉴: 1100~1920 상단 인라인 6메뉴·배지·활성·클릭 이동·한 줄 정렬, 761~1099 드로어, 760 이하 하단 탭 바, 경계 1100/1099/761/760');
}finally{await browser?.close();await new Promise(r=>server.close(r));}
