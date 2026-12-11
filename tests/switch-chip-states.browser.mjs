import assert from 'node:assert/strict';
import http from 'node:http';
import {readFileSync,mkdirSync} from 'node:fs';
import {contrast,rgba,composite} from './color-contrast.js';
import {teacherNavigate} from './teacher-navigation.js';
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
const shots=process.env.SWITCH_SHOTS||'';if(shots)mkdirSync(shots,{recursive:true});
try{
 browser=await chromium.launch({executablePath:process.env.CHROMIUM_EXECUTABLE_PATH||'/usr/bin/chromium',headless:true,args:['--no-sandbox']});
 for(const width of [390,1280]){
  const page=await browser.newPage({viewport:{width,height:1000},hasTouch:width===390,reducedMotion:width===390?'reduce':'no-preference'}),errors=[];
  page.setDefaultTimeout(12000);page.on('pageerror',e=>errors.push(e.message));page.on('dialog',d=>d.accept());
  await page.goto(url);await page.getByRole('button',{name:'가상 명단으로 먼저 살펴보기',exact:true}).click();await page.locator('.student-detail-open').first().waitFor();
  const ids=await page.evaluate(async()=>{
   const C=await import('/js/core.js'),{store,state}=await import('/js/shared/state.js');let d=C.initialDB(),date=C.today();
   d.students=[{id:C.uid(),no:1,name:'김가온'},{id:C.uid(),no:2,name:'이나래'}];d.settings[0].grade=5;
   d=C.applyOps(d,C.classScoreSettingsOps(d,{enabled:false,startScore:17,bands:[{min:0,max:4},{min:5,max:9},{min:10,max:14},{min:15,max:19},{min:20,max:20},{min:21,max:21}].map((b,i)=>({...b,rule:'우리 반 규칙 '+i}))}));
   d.settings[0].randomCoupon={enabled:false,title:'랜덤 쿠폰',price:5,openingMode:'box'};
   d.shop_items=[{id:C.uid(),name:'일반 쿠폰',category:'혜택',price:10,stock:10,teacherOnly:false,randomCouponEligible:false},{id:C.uid(),name:'지급 전용 쿠폰',category:'혜택',price:0,stock:null,teacherOnly:true,randomCouponEligible:false}];
   d.timetables=[{id:C.uid(),date,period:1,subjectCode:'국어',publicMemo:'읽기 준비'}];d.events=[{id:C.uid(),date,title:'학급 모임'}];d.assignments=[{id:C.uid(),date,title:'읽기 과제',target:'all',repeat:{type:'none'}}];d.routines=[{id:C.uid(),title:'책상 정리',target:'all'}];d.records=[];
   store.db=d;state.date=state.calendarDate=date;state.selected=[];localStorage.setItem('startoday-demo-v1',JSON.stringify(d));(await import('/js/app.js')).navigate('설정');return{student:d.students[0].id,item:d.shop_items[0].id};
  });
  const close=async()=>{if(await page.locator('#modal[open]').count())await page.locator('#modal .dialog-head').getByRole('button',{name:'닫기',exact:true}).click();},nav=tab=>teacherNavigate(page,tab);
  const shot=async name=>{await page.evaluate(()=>document.fonts.ready);assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth+1),false,`${name} ${width} overflow`);if(shots)await page.screenshot({path:`${shots}/${width}-${name}.png`});};
  const switchStyle=locator=>locator.evaluate(e=>{const track=e.nextElementSibling,s=getComputedStyle(track),t=getComputedStyle(track,'::before'),r=track.getBoundingClientRect(),label=e.closest('label');return{checked:e.checked,role:e.getAttribute('role'),text:label.textContent.trim(),w:r.width,h:r.height,bg:s.backgroundColor,border:s.borderColor,thumb:t.backgroundColor,offset:t.marginInlineStart,target:label.getBoundingClientRect().height,animation:t.animationName};});
  async function switchPair(locator,name,after=async()=>{}){
   const off=await switchStyle(locator);assert.equal(off.checked,false);assert.equal(off.role,'switch');assert.equal(off.w,34);assert.equal(off.h,20);assert(off.target>=36);assert.equal(off.offset,'0px');
   await locator.focus();await locator.press('Space');await after();const on=await switchStyle(locator);
   assert.equal(on.checked,true);assert.equal(on.text,off.text);assert.equal(on.offset,'14px');assert.notEqual(on.bg,off.bg);assert.notEqual(on.border,off.border);assert.notEqual(on.thumb,off.thumb);assert.equal(on.w,off.w);assert.equal(on.h,off.h);
   assert(contrast(rgba(off.thumb),rgba(off.bg))>=3,name+' off knob contrast');assert(contrast(rgba(on.thumb),rgba(on.bg))>=3,name+' on knob contrast');
   assert.equal(await locator.evaluate(e=>getComputedStyle(e.nextElementSibling).outlineStyle),'solid',name+' keyboard focus');
   await shot(name);return on;
  }
  const chipStyle=locator=>locator.evaluate(e=>{const s=getComputedStyle(e),r=e.getBoundingClientRect();return{w:r.width,h:r.height,text:e.textContent.trim(),bg:s.backgroundColor,ink:s.color,border:s.borderColor,borderWidth:s.borderTopWidth};});
  function assertChipPair(off,on,name){
   assert.equal(on.text,off.text,name+' label stable');assert.equal(on.w,off.w,name+' width stable');assert.equal(on.h,off.h,name+' height stable');assert.notEqual(on.bg,off.bg,name+' fill');assert.notEqual(on.ink,off.ink,name+' ink');assert.equal(on.borderWidth,'2px');assert.notEqual(on.border,off.border,name+' edge');
   const fill=composite(rgba(on.bg));assert(contrast(rgba(on.ink),fill)>=4.5,name+' text contrast');assert(contrast(rgba(on.border),fill)>=3,name+' boundary contrast');
  }
  await page.locator('[data-settings-tab="기록·점수·칭호"]').click();const score=page.getByRole('switch',{name:'학급 점수 사용',exact:true});
  await switchPair(score,'class-score-switch');assert.equal(await page.evaluate(async()=>(await import('/js/shared/state.js')).store.db.settings[0].classScore.enabled),false,'explicit save stays required');
  await page.getByRole('button',{name:'학급 점수 저장',exact:true}).click();await page.waitForFunction(async()=>(await import('/js/shared/state.js')).store.db.settings[0].classScore.enabled);
  await nav('살림');await page.getByRole('button',{name:'상점 관리',exact:true}).click();
  await switchPair(page.getByRole('switch',{name:'랜덤 쿠폰 활성화',exact:true}),'coupon-enabled');await page.locator('.random-coupon-settings').getByRole('button',{name:'설정 저장',exact:true}).click();await page.waitForFunction(async()=>(await import('/js/shared/state.js')).store.db.settings[0].randomCoupon.enabled);
  const modes=page.locator('.random-coupon-mode'),capsule=modes.locator('label').filter({hasText:'캡슐 뽑기'}),capsuleOff=await chipStyle(capsule);await capsule.click();assertChipPair(capsuleOff,await chipStyle(capsule),'opening mode');await shot('opening-mode');
  const candidate=page.locator(`[data-random-candidate="${ids.item}"]`);
  await switchPair(candidate,'item-candidate',()=>page.waitForFunction(async id=>(await import('/js/shared/state.js')).store.db.shop_items.find(i=>i.id===id).randomCouponEligible===true,ids.item));
  const restricted=page.locator('.economy-item').filter({has:page.getByRole('heading',{name:'지급 전용 쿠폰',exact:true})}).getByRole('switch',{name:'랜덤 쿠폰 후보에 포함',exact:true});assert(await restricted.isDisabled());assert.equal(await restricted.isChecked(),false);
  // Three modal switches preserve mutual exclusion and the submitted payload.
  await page.getByRole('button',{name:'물품 등록',exact:true}).click();const modal=page.locator('#modal');assert.equal(await modal.getByRole('switch').count(),3);
  const random=modal.getByRole('switch',{name:'랜덤 쿠폰 후보에 포함',exact:true});await switchPair(random,'modal-random');
  const teacherOnly=modal.getByRole('switch',{name:'교사 지급 전용 (학생 상점 비공개)',exact:true});await switchPair(teacherOnly,'modal-teacher-only');assert(await random.isDisabled());assert.equal(await random.isChecked(),false);assert(await modal.getByRole('switch',{name:'공동구매 물품',exact:true}).isDisabled());
  await modal.locator('[name=name]').fill('새 지급 전용');await modal.locator('[type=submit]').click();await page.waitForFunction(async()=>(await import('/js/shared/state.js')).store.db.shop_items.some(i=>i.name==='새 지급 전용'&&i.teacherOnly===true&&!i.isGroupBuy&&!i.randomCouponEligible&&i.price===0));
  await page.getByRole('button',{name:'물품 등록',exact:true}).click();await switchPair(modal.getByRole('switch',{name:'공동구매 물품',exact:true}),'modal-group-buy');assert(await modal.getByRole('switch',{name:'랜덤 쿠폰 후보에 포함',exact:true}).isDisabled());await close();
  await page.getByRole('button',{name:'자산 관리',exact:true}).click();await page.locator('.economy-salary-open').click();
  const month=page.locator('.salary-dialog label.choice-chip').filter({hasText:/^한달$/});if(await month.locator('input').isChecked())await page.getByRole('radio',{name:'2주',exact:true}).check();const monthBefore=await chipStyle(month);await month.click();assertChipPair(monthBefore,await chipStyle(month),'salary period');await shot('salary-period');await close();
  // Every schedule filter keeps its own label, width and height in either state.
  await nav('준비하기');
  for(const key of ['시간표','행사','과제','루틴','자세히']){
   let filter=page.locator('.schedule-filter').filter({hasText:new RegExp('^'+key+'$')});assert.equal(await filter.count(),1,key+' no check prefix');
   if(await filter.getAttribute('aria-pressed')==='true')await filter.click();const off=await chipStyle(filter);await filter.click();const on=await chipStyle(filter);assertChipPair(off,on,'filter '+key);assert.equal(await filter.getAttribute('aria-pressed'),'true');
  }await shot('schedule-filters');
  // Inline quick composer and modal choices share the same state palette.
  await nav('기록·살피기');const area=page.locator('#quick-form .area-chip').filter({hasText:/^학습$/}),areaOff=await chipStyle(area);await area.click();assertChipPair(areaOff,await chipStyle(area),'quick area');await shot('quick-area');
  await page.evaluate(async()=>(await import('/js/tabs/records.js')).recordEditor({}));const student=page.locator('.student-choice-chip').first().locator('span'),studentOff=await chipStyle(student);await student.click();assertChipPair(studentOff,await chipStyle(student),'record student');const areaChoice=page.locator('#modal .record-area-chips .choice-chip').filter({hasText:/^학습$/}),choiceOff=await chipStyle(areaChoice);await areaChoice.click();assertChipPair(choiceOff,await chipStyle(areaChoice),'record area');await shot('record-choices');await close();
  await nav('자리');await switchPair(page.getByRole('switch',{name:'교실 앞 아래로',exact:true}),'seat-front',()=>page.waitForFunction(async()=>(await import('/js/shared/state.js')).store.db.settings[0].frontTop===false));
  await page.locator('.seat-lock').click();await page.getByRole('button',{name:'책상 배치',exact:true}).click();const brush=page.locator('.seat-brush-segment label').filter({hasText:/^빈칸$/}),brushOff=await chipStyle(brush);await brush.click();assertChipPair(brushOff,await chipStyle(brush),'seat brush');await shot('seat-brush');
  await nav('수업도구');await page.locator('.tools-toolbar').getByRole('button',{name:'소리신호등',exact:true}).click();const mode=page.locator('[data-sound-version=speak]'),modeOff=await chipStyle(mode);await mode.click();assertChipPair(modeOff,await chipStyle(mode),'sound mode');await shot('sound-mode');
  await page.evaluate(async id=>(await import('/js/tabs/student-view.js')).previewStudent(id),ids.student);await page.getByRole('button',{name:'우리 반',exact:true}).click();await page.locator('.square-subtabs').getByRole('button',{name:'칭찬·신고',exact:true}).click();
  await switchPair(page.getByRole('switch',{name:'알바 활동이라면 체크해 주세요',exact:true}),'student-praise');await page.locator('[data-praise-text]').fill('도서 정리 알바를 마침');await page.getByRole('button',{name:'칭찬요청 보내기',exact:true}).click();await page.waitForFunction(async()=>(await import('/js/shared/state.js')).store.db.praise_requests.length===1);assert.deepEqual(await page.evaluate(async()=>(await import('/js/shared/state.js')).store.db.praise_requests[0].areas),['알바']);
  assert.deepEqual(errors,[],width+' runtime errors');await page.close();console.log(`PASS ${width}px: all switch states/payloads, chip contrast, keyboard focus, fixed filter geometry, ${width===390?'reduced':'normal'} motion`);
 }
}finally{await browser?.close();await new Promise(r=>server.close(r));}
