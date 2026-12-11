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
try {
 browser=await chromium.launch({executablePath:process.env.CHROMIUM_EXECUTABLE_PATH||'/usr/bin/chromium',headless:true,args:['--no-sandbox']});
 const page=await browser.newPage({viewport:{width:1440,height:1000},reducedMotion:'reduce',acceptDownloads:true}),errors=[];
 page.on('pageerror',error=>errors.push(error.message));page.setDefaultTimeout(10000);
 await page.route(url=>!['127.0.0.1','localhost'].includes(url.hostname),route=>route.abort());
 await page.goto(`http://127.0.0.1:${server.address().port}`);
 await page.getByRole('button',{name:'가상 명단으로 먼저 살펴보기',exact:true}).click();
 await page.evaluate(async()=>{
  const C=await import('/js/core.js'),{store,state}=await import('/js/shared/state.js'),d=C.initialDB(),day=C.today();
  d.students=Array.from({length:8},(_,i)=>({id:'analysis-browser-'+i,no:i+1,name:['김가온','이나래','박다온','최라온','정마루','한나무','오하늘','이바다'][i],nickname:['별고래','반짝별'][i]||''}));
  Object.assign(d.settings[0],{nameDisplayMode:'alias',schoolName:'우리별초등학교',teacherName:'김선생'});
  d.records=[{id:'record-one',studentIds:[d.students[0].id],date:day,kind:'칭찬',areas:['알바'],text:'김가온이 이나래와 정리함 연락처 +82 10-1234-5678',action:'반짝별과 상담함 82 10 2345 6789',incidentId:'incident-one',createdAt:C.now()},
   {id:'group-one',studentIds:d.students.slice(0,4).map(s=>s.id),date:day,kind:'칭찬',areas:['생활'],text:'학급 청소에 모두 참여함',createdAt:C.now()}];
  d.incidents=[{id:'incident-one',studentIds:[d.students[0].id],date:day,title:'김가온과 이나래의 사건',status:'종결',description:'서로 대화함',action:'반짝별과 지도함'}];
  d.attendance=[{id:'attendance-one',studentId:d.students[0].id,date:day,excluded:false,status:'지각',memo:'별고래 확인'}];
  d.surveys=[{id:'survey-one',title:'우리반 마음',status:'closed',createdAt:C.now()}];
  d.survey_responses=[{id:'response-one',surveyId:'survey-one',studentId:d.students[0].id,placements:[{targetId:d.students[1].id,x:90,y:90,reason:'반짝별과 말이 잘 통함',tags:['같이 놀면 재밌다']}]},
   {id:'response-two',surveyId:'survey-one',studentId:d.students[1].id,placements:[{targetId:d.students[0].id,x:90,y:90,reason:'별고래가 도와줌',tags:[]}]}];
  d.assignments=[];d.routines=[];store.db=d;localStorage.setItem('startoday-demo-v1',JSON.stringify(d));localStorage.removeItem('startoday-behavior-drafts-v1');state.date=day;
  window.originalAnalysisRecords=JSON.stringify(d.records);Object.defineProperty(navigator,'clipboard',{configurable:true,value:{writeText:async value=>window.analysisClipboard=value}});window.print=()=>window.analysisPrintCalled=true;
  await (await import('/js/app.js')).navigate('오늘');
 });
 const go=route=>page.evaluate(async route=>(await import('/js/app.js')).navigate(route),route);
 const assertPage=async()=>{assert.equal(await page.locator('#modal[open]').count(),0);await page.locator('#student-analysis-workbench').waitFor();};
 assert.equal(await page.locator('[data-student-id="analysis-browser-0"] .student-head>strong').innerText(),'1. 김가온');
 assert.equal(await page.evaluate(async()=>(await import('/js/tabs/classroom.js')).displayName((await import('/js/shared/state.js')).store.db.students[0])),'별고래');
 await page.evaluate(async()=>(await import('/js/tabs/students.js')).studentDetail('analysis-browser-0'));
 await page.getByRole('button',{name:'학생 종합 분석',exact:true}).click();await assertPage();
 assert.equal(decodeURIComponent(new URL(page.url()).hash),'#기록·살피기/학생 분석/생기부');
 assert.equal(await page.locator('.behavior-result').count(),1);assert.equal(await page.locator('[name=behaviorStudents]:checked').getAttribute('value'),'analysis-browser-0');
 assert.equal(await page.getByRole('button',{name:'개별 AI용 프롬프트 복사'}).count(),0);
 assert.equal(await page.locator('.analysis-picker').getAttribute('open'),null);assert.equal(await page.locator('.analysis-help').getAttribute('open'),null);
 assert.match(await page.locator('.analysis-counts').innerText(),/개인 칭찬 1.*단체 기록 1건 별도/);
 await page.locator('[data-behavior-draft]').fill('연락처 +82 10-3456-7890');await page.getByRole('button',{name:'1. 김가온 초안 복사',exact:true}).click();
 assert.equal(await page.evaluate(()=>window.analysisClipboard),'연락처 [연락처]');
 await page.locator('[data-analysis-view="observations"]').click();assert.equal(await page.locator('.observation-student').count(),8);
 const observation=page.locator('[data-observation-student="analysis-browser-0"]');assert.match(await observation.innerText(),/칭찬 1/);assert(!(await observation.innerText()).includes('청소'));assert.equal(await observation.locator('.observation-kind.is-record').evaluate(element=>getComputedStyle(element).boxShadow),'none');
 assert.match(await page.locator('[data-observation-student="analysis-browser-1"] .observation-gap').innerText(),/최근 \d+일 기록 없음/);
 await page.locator('[data-analysis-view="ai"]').click();await assertPage();assert.equal(await page.locator('[data-behavior-draft]').inputValue(),'연락처 +82 10-3456-7890');
 // Native range picker applies immediately without adding a separate generate step.
 await page.getByRole('button',{name:/^분석 기간:/}).click();await page.getByRole('dialog',{name:'조회 기간 달력'}).getByRole('button',{name:'오늘',exact:true}).click();
 assert.equal(await page.locator('.behavior-result').count(),1);
 await page.locator('.analysis-report-preview summary').click();const report=await page.locator('.consult-page').innerText();for(const evidence of ['관련 사건','종결','같이 놀면 재밌다'])assert(report.includes(evidence),evidence);
 await page.locator('.analysis-report-preview summary').click();await page.getByRole('button',{name:'1. 김가온 인쇄 / PDF 저장',exact:true}).click();
 await page.locator('.consult-root').getByRole('button',{name:'인쇄 / PDF 저장',exact:true}).click();assert(await page.evaluate(()=>window.analysisPrintCalled));await page.keyboard.press('Escape');await assertPage();
 // Legacy aliases open observations; navigating back to AI retains the single-student workspace.
 for(const route of ['통계','학생','기록/통계']){await go(route);assert.equal(await page.locator('[data-analysis-view="observations"]').getAttribute('aria-current'),'page');assert.equal(await page.locator('#quick-form').count(),0);}
 await page.locator('[data-analysis-view="ai"]').click();await page.locator('.analysis-picker summary').click();await page.getByRole('button',{name:'선택 해제',exact:true}).click();
 assert.equal(await page.locator('.behavior-result').count(),0);assert(await page.getByRole('button',{name:'AI용 프롬프트 복사',exact:true}).isDisabled());
 await page.locator('[name=behaviorStudents][value="analysis-browser-1"]').check();await page.locator('[name=behaviorStudents][value="analysis-browser-0"]').check();assert.equal(await page.locator('.behavior-result').count(),2);
 await page.getByRole('button',{name:'AI용 프롬프트 복사',exact:true}).click();const prompt=await page.evaluate(()=>window.analysisClipboard);
 for(const secret of ['김가온','이나래','별고래','반짝별','analysis-browser-','1234-5678','2345 6789','우리별초등학교','김선생'])assert(!prompt.includes(secret),secret);
 const marker='\n[비식별 원자료 JSON]\n',data=JSON.parse(prompt.split(marker)[1]);assert.deepEqual(data.selectedStudents,['학생01','학생02']);assert.equal(data.students.length,8);
 assert.equal(data.students[0].groupRecords.length,1);for(const evidence of ['종결','지각','같이 놀면 재밌다','학급 청소에 모두 참여함'])assert(prompt.includes(evidence),evidence);
 const csvPending=page.waitForEvent('download');await page.getByRole('button',{name:'AI용 기록 CSV 내려받기',exact:true}).click();const csvDownload=await csvPending,bytes=readFileSync(await csvDownload.path()),csv=bytes.toString();
 assert.equal(bytes.subarray(0,3).toString('hex'),'efbbbf');for(const evidence of ['단체 기록','학급 비교','선택 학생','최신 마음지도','[연락처]'])assert(csv.includes(evidence),evidence);assert(!/김가온|이나래|1234-5678|2345 6789/.test(csv));
 const draftPending=page.waitForEvent('download');await page.getByRole('button',{name:'CSV로 내려받기',exact:true}).click();assert(readFileSync(await (await draftPending).path(),'utf8').includes('[연락처]'));
 // Each bullet stays independently selectable, including identical material in different categories.
 const pasted=`[파트 A] 학급 전체 역량별 관찰 분포\n정리와 협력: 학생01이 이나래와 협력함\n[파트 B] 학생별 생기부 재료 분류\n### 학생01\n[진짜 칭찬]\n- 첫 번째 개인 근거 김가온\n- 두 번째 개인 근거\n[굳이 찾은 칭찬]\n- 작은 근거\n- [단체 칭찬 참고] 단체 근거\n[냉정한 조언]\n- 준비 미흡\n[약간 조언]\n- 제출 확인\n[특징 및 관계]\n- 이나래와 관계를 점검함\n### 학생02\n[진짜 칭찬]\n- 반복된 개별 관찰\n[굳이 찾은 칭찬]\n- 약한 근거\n### 학생99\n[진짜 칭찬]\n- 명단 밖 자료`;
 await page.locator('.analysis-ai-workflow summary').click();await page.locator('#analysis-ai-paste').fill(pasted);await page.waitForFunction(()=>document.querySelectorAll('[data-material-id]').length===9);
 assert.equal(await page.locator('[data-material-id]:checked').count(),6);assert.match(await page.locator('#analysis-material-list').innerText(),/명단에서 찾을 수 없는 가명 학생99/);
 const first=page.locator('[data-material-id="학생01:0:0"]'),second=page.locator('[data-material-id="학생01:0:1"]');await first.uncheck();assert(await second.isChecked());
 await page.locator('#analysis-target-length').fill('650');await page.locator('[data-second-stage-copy]').click();const stage2=await page.evaluate(()=>window.analysisClipboard);
 assert(stage2.includes('650'));assert(stage2.includes('파트 A'));assert(!stage2.includes('김가온'));assert(!stage2.includes('이나래'));assert(!stage2.includes('명단 밖 자료'));
 const stage2Data=JSON.parse(stage2.split(marker)[1]),chosenPraise=stage2Data.selectedMaterials.filter(item=>item.대상==='학생01'&&item.category==='진짜 칭찬');assert.equal(chosenPraise.length,1);assert.equal(chosenPraise[0].text,'두 번째 개인 근거');assert(!stage2Data.selectedMaterials.some(item=>item.text==='작은 근거'));
 await page.getByRole('button',{name:'전체 항목 해제',exact:true}).click();assert.equal(await page.locator('[data-material-id]:checked').count(),0);assert(await page.locator('[data-second-stage-copy]').isDisabled());
 await page.getByRole('button',{name:'전체 항목 선택',exact:true}).click();assert.equal(await page.locator('[data-material-id]:checked').count(),9);
 await first.focus();await page.keyboard.press('Space');assert.equal(await first.isChecked(),false);
 const labeled=await page.locator('[data-material-id]').evaluateAll(inputs=>inputs.every(input=>input.labels.length===1));assert(labeled);
 // The same two selected students survive a report roundtrip and view navigation.
 await page.getByRole('button',{name:'1. 김가온 인쇄 / PDF 저장',exact:true}).click();await page.keyboard.press('Escape');await assertPage();assert.equal(await page.locator('.behavior-result').count(),2);
 for(const width of [320,360,375,412,414,768,1024,1280,1440,1920]){
  await page.setViewportSize({width,height:width===768?1024:900});await page.evaluate(()=>scrollTo(0,0));
  for(const section of ['ai','observations']){
   await page.locator(`[data-analysis-view="${section}"]`).click();await page.evaluate(()=>scrollTo(0,0));
   assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth+1),false,`${section} overflow ${width}`);
   const pill=await page.locator('[data-nav-glass=analysis]').evaluate(nav=>{const active=nav.querySelector('[aria-current=page]').getBoundingClientRect(),pill=nav.querySelector('.nav-glass-pill.is-visible').getBoundingClientRect();return Math.abs(active.x-pill.x)+Math.abs(active.width-pill.width);});assert(pill<1,`analysis navigation indicator ${width}`);
   const buttons=await page.locator('.analysis-view-nav button,.behavior-toolbar>button').evaluateAll(items=>items.filter(e=>e.getBoundingClientRect().width>0).map(e=>{const r=e.getBoundingClientRect();return{x:r.x,y:r.y,right:r.right,bottom:r.bottom,width:r.width};}));
   for(let i=0;i<buttons.length;i++){assert(buttons[i].x>=0&&buttons[i].right<=width+1,`button bounds ${section}/${width}`);for(let j=i+1;j<buttons.length;j++)assert(!(Math.min(buttons[i].right,buttons[j].right)-Math.max(buttons[i].x,buttons[j].x)>1&&Math.min(buttons[i].bottom,buttons[j].bottom)-Math.max(buttons[i].y,buttons[j].y)>1),`button overlap ${section}/${width}`);}
   if(width>=1280&&section==='ai')assert((await page.locator('.student-analysis-page').boundingBox()).width>1000,'main-page analysis should use the available width');
   if([375,768,1440].includes(width))await page.screenshot({path:`/tmp/startoday-analysis-${section}-${width}.png`,fullPage:false});
  }
 }
 await page.locator('[data-analysis-view="ai"]').click();await page.getByRole('button',{name:'붙여넣기 지우기',exact:true}).click();assert.equal(await page.locator('[data-material-id]').count(),0);
 assert.equal(await page.evaluate(async()=>JSON.stringify((await import('/js/shared/state.js')).store.db.records)===window.originalAnalysisRecords),true);
 assert.deepEqual(errors,[]);console.log('PASS student analysis workspace: legacy routing, page-based individual/batch selection, observations, reports/print, anonymized group exports, per-bullet AI choices, second-stage copy, keyboard and 10 widths');
}finally{await browser?.close();await new Promise(resolve=>server.close(resolve));}
