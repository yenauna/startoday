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
 try{res.setHeader('Content-Type',file.endsWith('.js')?'text/javascript':file.endsWith('.css')?'text/css':file.endsWith('.png')?'image/png':file.endsWith('.jpg')?'image/jpeg':file.endsWith('.svg')?'image/svg+xml':file.endsWith('.woff2')?'font/woff2':'text/html');res.end(readFileSync(file));}catch{res.writeHead(404).end();}
});
await new Promise(r=>server.listen(0,'127.0.0.1',r));
const url=`http://127.0.0.1:${server.address().port}`;
let browser;
const translate = value => {
  const match = /translate3d\(([-\d.]+)px,\s*([-\d.]+)px/.exec(value || '');
  return match ? {x: Number(match[1]), y: Number(match[2])} : null;
};
try{
 browser=await chromium.launch({executablePath:process.env.CHROMIUM_EXECUTABLE_PATH||process.env.CHROMIUM_PATH||'/usr/bin/chromium',headless:true,args:['--no-sandbox']});
 const page=await browser.newPage({viewport:{width:1280,height:900}}),errors=[];
 page.on('pageerror',e=>errors.push(e.message));
 page.on('console',m=>{if(m.type()==='error'&&!/Failed to load resource/.test(m.text()))errors.push('console: '+m.text());});
 page.on('dialog',dialog=>dialog.accept());
 page.setDefaultTimeout(12000);
 await page.goto(url);
 await page.getByRole('button',{name:'가상 명단으로 먼저 살펴보기',exact:true}).click();
 await page.locator('.constellation-date-controls .date-control').waitFor();

 // 준비: 학생에게 포인트를 넣고 오늘 체크할 루틴 두 개를 만든다.
 await page.evaluate(async()=>{
  const {store,state}=await import('/js/shared/state.js'),C=await import('/js/core.js');
  const student=store.db.students[0],date=C.today();
  store.db.economy_tx=[...(store.db.economy_tx||[]),{id:'tx-interaction',studentId:student.id,amount:500,reason:'지급',memo:'인터랙션 테스트',date,createdAt:C.now(),by:{no:0,name:'테스트'}}];
  store.db.routines=[{id:'rt-interaction-1',title:'아침 8시 전에 등교하기',startDate:date,endDate:'',repeat:{type:'daily'},target:'all'},{id:'rt-interaction-2',title:'책상 정리하기',startDate:date,endDate:'',repeat:{type:'daily'},target:'all'}];
  store.db.shop_items=[{id:'item-interaction',name:'인터랙션 쿠폰',category:'쿠폰',price:10,stock:3,description:'테스트'}];
  store.db=C.normalizeDB(store.db);
  localStorage.setItem('startoday-demo-v1',JSON.stringify(store.db));
  window.interactionStudent=student.id;
  state.date=date;
  (await import('/js/app.js')).render();
 });

 // 1) 달력: 선택 알약이 이전 날짜 칸에서 새 날짜 칸으로 스프링을 타고 미끄러진다.
 const today=await page.evaluate(async()=>(await import('/js/core.js')).today());
 const control=page.locator('.constellation-date-controls .date-control').first(),pop=page.locator('.date-popover');
 const closed=()=>page.waitForSelector('.date-popover',{state:'detached'});
 await control.click();
 await pop.waitFor();
 await page.waitForTimeout(320);
 const origin=await pop.evaluate(el=>el.style.transformOrigin);
 assert.match(origin,/^(top|bottom) (left|right|center)$|^(left|right|center) (top|bottom)$/,`트리거 모서리 기준 transformOrigin: ${origin}`);
 assert.equal(await pop.locator('.date-pill').count(),1,'날짜 선택 알약이 있다');
 const day18=await page.evaluate(async()=>{const t=(await import('/js/core.js')).today();return t.slice(0,7)+'-'+(t.slice(-2)==='18'?'19':'18');});
 const springFrames=await page.evaluate(async target=>{
  const pill=document.querySelector('.date-pill');
  const cell=document.querySelector(`[data-pick-date="${target}"]`);
  const to={x:cell.offsetLeft,y:cell.offsetTop};
  const before=pill.style.transform;
  cell.click();
  const selected=document.querySelector('.date-day.is-selected')?.dataset.pickDate;
  const input=document.querySelector('#dash-date').value;
  const immediate=pill.style.transform;
  await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));
  const during=pill.style.transform;
  await new Promise(r=>setTimeout(r,110));
  const later=document.querySelector('.date-pill')?.style.transform||pill.style.transform;
  return {before,immediate,during,later,to,selected,input};
 },day18);
 assert.equal(springFrames.selected,day18);
 assert.equal(springFrames.input,day18,'값은 누르는 즉시 input에 들어간다');
 const from=translate(springFrames.before),during=translate(springFrames.during),later=translate(springFrames.later);
 assert(from&&during&&later,JSON.stringify(springFrames));
 const distance=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
 assert(distance(from,springFrames.to)>10,'처음 알약은 다른 날짜 칸에 있다');
 assert(distance(during,springFrames.to)<distance(from,springFrames.to),`첫 프레임부터 새 칸 쪽으로 움직인다 ${JSON.stringify({from,during,to:springFrames.to})}`);
 assert(distance(later,springFrames.to)<=distance(during,springFrames.to),`스프링이 계속 새 칸으로 간다 ${JSON.stringify({during,later})}`);
 // 알약이 앉는 160ms 동안은 팝오버가 열려 있고, 그 뒤 닫히며 초점이 입력칸으로 돌아온다.
 assert.equal(await pop.count(),1,'착지 순간까지 달력이 열려 있다');
 await closed();
 assert.equal(await page.locator('#dash-date').evaluate(el=>document.activeElement===el),true,'닫힌 뒤 초점이 날짜 입력칸으로 돌아온다');
 // 다시 열면 고른 날짜 칸에 알약이 정확히 앉아 있다.
 await control.click();
 await pop.waitFor();
 await page.waitForTimeout(320);
 const landed=await page.evaluate(target=>{
  const pill=document.querySelector('.date-pill'),cell=document.querySelector(`[data-pick-date="${target}"]`);
  return {transform:pill.style.transform,w:pill.style.width,to:{x:cell.offsetLeft,y:cell.offsetTop,w:cell.offsetWidth},selected:document.querySelector('.date-day.is-selected')?.dataset.pickDate};
 },day18);
 const land=translate(landed.transform);
 assert.equal(landed.selected,day18);
 assert(Math.abs(land.x-landed.to.x)<1.5&&Math.abs(land.y-landed.to.y)<1.5,`알약이 고른 날짜 칸에 앉는다 ${JSON.stringify({land,to:landed.to})}`);
 assert.equal(parseFloat(landed.w),landed.to.w,'알약 너비가 날짜 칸과 같다');
 await page.keyboard.press('Escape');
 await closed();

 // 2) 월 이동은 방향대로 슬라이드한다(이전 격자는 반대로, 새 격자는 진행 방향에서).
 await control.click();
 await pop.waitFor();
 await page.waitForTimeout(320);
 const slide=await page.evaluate(async()=>{
  document.querySelector('.date-pop-head button[aria-label="다음 달"]').click();
  await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));
  const grids=[...document.querySelectorAll('.date-pop-slide .date-pop-grid')];
  const title=document.querySelector('.date-pop-title');
  const state={count:grids.length,transforms:grids.map(g=>({exiting:g.classList.contains('is-exiting'),value:g.style.transform})),title:{transform:title.style.transform,text:title.innerText}};
  await new Promise(r=>setTimeout(r,1300));
  state.after=document.querySelectorAll('.date-pop-slide .date-pop-grid').length;
  return state;
 });
 assert.equal(slide.count,2,'월 전환 중에는 이전 격자와 새 격자가 함께 있다');
 const exiting=translate(slide.transforms.find(t=>t.exiting)?.value),entering=translate(slide.transforms.find(t=>!t.exiting)?.value);
 assert(exiting&&entering,JSON.stringify(slide.transforms));
 assert(exiting.x<0&&entering.x>0,`이전 격자는 반대로, 새 격자는 방향에서 들어온다 ${JSON.stringify(slide.transforms)}`);
 assert.match(slide.title.transform,/translateX\((?!0px)/);
 assert.match(slide.title.text,/년 \d+월/);
 assert.equal(slide.after,1,'전환이 끝나면 격자는 하나만 남는다');
 await pop.getByRole('button',{name:'닫기'}).click();
 await closed();

 // 3) 기간 달력: 시작일만 고른 뒤 다른 날짜에 마우스를 올리면 그 사이가 미리 밴드로 보인다.
 await page.evaluate(async()=>{const {state}=await import('/js/shared/state.js');state.recordFilters={from:'2026-11-01',to:'2026-11-22',student:'',kind:'',area:'',q:''};(await import('/js/app.js')).navigate('기록·살피기');});
 await page.locator('#record-filter .date-range-trigger').click();
 await page.locator('[data-range-day="2026-11-12"]').click();
 const hoverTarget=page.locator('[data-range-day="2026-11-18"]');
 const box=await hoverTarget.boundingBox();
 await page.mouse.move(box.x+box.width/2,box.y+box.height/2);
 await page.waitForTimeout(60);
 assert.equal(await page.locator('.date-day.is-preview').count(),7,'12~18일 7칸이 밴드로 보인다');
 assert.equal(await page.locator('[data-range-day="2026-11-18"].is-preview-edge').count(),1,'호버한 날짜가 밴드 끝이다');
 assert.equal(await page.locator('[data-range-day="2026-11-11"].is-preview').count(),0,'밴드 밖은 칠하지 않는다');
 await hoverTarget.click();
 assert.equal(await page.locator('#record-filter [name=from]').inputValue(),'2026-11-12');
 assert.equal(await page.locator('#record-filter [name=to]').inputValue(),'2026-11-18');
 await closed();

 // 4) 밀어서 구매: 48px 트랙·40px 둥근 손잡이, 55%까지 안내 문구가 접히고, 85% 미만은 되돌아온다.
 await page.evaluate(async()=>{const {state}=await import('/js/shared/state.js');state.impersonatingStudentId=window.interactionStudent;state.studentUser=null;state.viewMode='student';state.impersonatingStudentId=window.interactionStudent;(await import('/js/app.js')).render();});
 await page.waitForTimeout(300);
 await page.getByRole('button',{name:'모으기',exact:true}).first().click();
 await page.getByRole('button',{name:'상점',exact:true}).first().click();
 await page.locator('.individual-shop-card').first().getByRole('button',{name:'구매하기'}).click();
 const slideButton=page.locator('#modal [data-slide-action]');
 await slideButton.waitFor();
 assert.equal(await slideButton.getAttribute('aria-label'),'10포인트로 구매하기');
 const track=await slideButton.evaluate(el=>({h:Math.round(el.getBoundingClientRect().height),padding:getComputedStyle(el).padding}));
 assert.equal(track.h,48,`트랙 높이 ${JSON.stringify(track)}`);
 assert.equal(track.padding,'4px');
 const thumb=await slideButton.locator('.slide-action-thumb').evaluate(el=>{const r=el.getBoundingClientRect(),s=getComputedStyle(el);return{w:Math.round(r.width),h:Math.round(r.height),radius:s.borderRadius};});
 assert.deepEqual(thumb,{w:40,h:40,radius:'50%'},'둥근 핸들 40×40');
 const hintBox=slideButton.locator('.slide-action-hint');
 assert.equal(await hintBox.evaluate(el=>Number(getComputedStyle(el).opacity)),1,'처음에는 안내 문구가 보인다');
 const slider=await slideButton.boundingBox();
 await page.mouse.move(slider.x+12,slider.y+slider.height/2);
 await page.mouse.down();
 await page.mouse.move(slider.x+slider.width*0.4,slider.y+slider.height/2,{steps:6});
 const dragState=await slideButton.evaluate(el=>({progress:Number(el.style.getPropertyValue('--slide-progress')),fade:Number(el.style.getPropertyValue('--slide-hint-fade')),x:el.style.getPropertyValue('--slide-x'),fill:el.style.getPropertyValue('--slide-fill'),hint:Number(getComputedStyle(el.querySelector('.slide-action-hint')).opacity)}));
 assert(dragState.progress>0.2&&dragState.progress<0.85,`끄는 동안 진행률 ${JSON.stringify(dragState)}`);
 assert(dragState.fade>0,'안내 문구가 접히기 시작한다');
 assert(dragState.hint<1,`안내 문구 opacity가 줄어든다 ${dragState.hint}`);
 assert(parseFloat(dragState.x)>0&&parseFloat(dragState.fill)>40,'채움이 손잡이를 따라온다');
 await page.mouse.up();
 await page.waitForTimeout(800);
 const returned=await slideButton.evaluate(el=>({progress:Number(el.style.getPropertyValue('--slide-progress')),x:parseFloat(el.style.getPropertyValue('--slide-x'))}));
 assert(returned.progress<0.02&&Math.abs(returned.x)<1,`85% 미만은 제자리로 돌아온다 ${JSON.stringify(returned)}`);
 assert.equal(await page.locator('#modal').evaluate(el=>el.open),true,'확정되지 않아 창이 남아 있다');
 assert.equal(await page.evaluate(async()=>(await import('/js/shared/state.js')).store.db.shop_items.find(i=>i.id==='item-interaction').stock),3);

 // 85% 이상 끌고 놓으면 햅틱과 함께 한 번만 확정된다.
 await page.evaluate(()=>{window.vibrations=[];Object.defineProperty(navigator,'vibrate',{configurable:true,value:ms=>{window.vibrations.push(ms);return true;}});});
 await page.mouse.move(slider.x+12,slider.y+slider.height/2);
 await page.mouse.down();
 await page.mouse.move(slider.x+slider.width-6,slider.y+slider.height/2,{steps:10});
 await page.mouse.up();
 await page.locator('#modal').waitFor({state:'hidden'});
 assert.deepEqual(await page.evaluate(()=>window.vibrations),[22],'확정 순간 22ms 햅틱');
 const bought=await page.evaluate(async()=>{const {store}=await import('/js/shared/state.js'),C=await import('/js/core.js');return{stock:store.db.shop_items.find(i=>i.id==='item-interaction').stock,balance:C.studentBalance(store.db,window.interactionStudent)};});
 assert.equal(bought.stock,2,'구매가 한 번만 실행된다');
 assert.equal(bought.balance,490,'포인트도 한 번만 빠진다');

 // 5) 완료 버튼: 누른 자리에 중력 파티클이 터지고 잠시 뒤 캔버스가 비워진다.
 await page.getByRole('button',{name:'오늘',exact:true}).first().click().catch(()=>{});
 await page.waitForTimeout(300);
 const routine=page.locator('.student-routine-toggle.is-pending').first();
 await routine.scrollIntoViewIfNeeded();
 await page.waitForTimeout(200);
 const routineBox=await routine.boundingBox();
 await page.mouse.click(routineBox.x+routineBox.width/2,routineBox.y+routineBox.height/2);
 const burst=await page.evaluate(async()=>{
  const read=()=>{const c=document.querySelector('.burst-canvas');if(!c)return null;const data=c.getContext('2d').getImageData(0,0,c.width,c.height).data;let opaque=0;for(let i=3;i<data.length;i+=4)if(data[i]>0)opaque++;return{opaque,w:c.width,h:c.height};};
  await new Promise(r=>setTimeout(r,120));
  const during=read();
  const complete=Boolean(document.querySelector('.student-routine-toggle.is-complete'));
  const deadline=Date.now()+10000;
  let after=read();
  while(after&&after.opaque>0&&Date.now()<deadline){await new Promise(r=>setTimeout(r,250));after=read();}
  return{during,after,complete};
 });
 assert(burst.during&&burst.during.opaque>120,`누른 자리에 입자가 그려진다 ${JSON.stringify(burst.during)}`);
 assert.equal(burst.complete,true,'루틴은 완료로 바뀐다');
 assert.equal(burst.after?.opaque??0,0,'입자가 사라지면 캔버스를 비운다');

 // 6) 모션 줄이기에서는 파티클을 그리지 않는다.
 await page.emulateMedia({reducedMotion:'reduce'});
 const rest=page.locator('.student-routine-toggle.is-pending').first();
 await rest.scrollIntoViewIfNeeded();
 const restBox=await rest.boundingBox();
 await page.mouse.click(restBox.x+restBox.width/2,restBox.y+restBox.height/2);
 const reduced=await page.evaluate(async()=>{
  await new Promise(r=>setTimeout(r,120));
  const c=document.querySelector('.burst-canvas');
  if(!c)return 0;
  const data=c.getContext('2d').getImageData(0,0,c.width,c.height).data;
  let opaque=0;for(let i=3;i<data.length;i+=4)if(data[i]>0)opaque++;
  return opaque;
 });
 assert.equal(reduced,0,'모션 줄이기에서는 파티클이 없다');
 await page.emulateMedia({reducedMotion:'no-preference'});

 assert.deepEqual(errors,[]);
 console.log('PASS: 달력 알약 스프링·월 방향 슬라이드·기간 호버 프리뷰·팝오버 160ms 착지·구매 슬라이드 85% 확정·완료 파티클을 확인');
}finally{await browser?.close();await new Promise(r=>server.close(r));}
