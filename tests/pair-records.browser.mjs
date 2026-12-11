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
 await page.route('https://cdn.jsdelivr.net/**',r=>r.abort());
 await page.goto(`http://127.0.0.1:${server.address().port}`);
 await page.getByRole('button',{name:'가상 명단으로 먼저 살펴보기',exact:true}).click();
 await page.evaluate(async()=>{
  const C=await import('/js/core.js'),{store}=await import('/js/shared/state.js');let d=C.initialDB();
  d.students=Array.from({length:8},(_,i)=>({id:'s'+i,no:i+1,name:['김가온','이나래','박다온','최라온','한마루','윤하늘','서별','문여름'][i]}));
  d.records=[
   {id:'p1',date:'2026-11-24',kind:'관찰',areas:['관계'],studentIds:['s0','s1'],text:'모둠 활동에서 함께 발표 자료를 완성함',createdAt:'2026-11-24T03:00:00Z'},
   {id:'p2',date:'2026-11-23',kind:'지도',areas:['관계'],studentIds:['s1','s0'],text:'쉬는 시간 장난이 과해 서로 사과하고 화해함',action:'다음 날 상태 확인',createdAt:'2026-11-23T03:00:00Z'},
   {id:'p3',date:'2026-11-22',kind:'칭찬',areas:['관계'],studentIds:['s0','s1'],text:'체육 시간에 먼저 같은 팀을 하자고 말함',createdAt:'2026-11-22T03:00:00Z'},
   {id:'p4',date:'2026-11-21',kind:'관찰',areas:['학습'],studentIds:['s0','s1'],text:'수학 짝 활동에서 풀이를 번갈아 설명함',createdAt:'2026-11-21T03:00:00Z'},
   {id:'p5',date:'2026-11-20',kind:'관찰',areas:['관계'],studentIds:['s0','s1'],text:'도서실에서 함께 읽을 책을 고름',createdAt:'2026-11-20T03:00:00Z'},
   {id:'q1',date:'2026-11-22',kind:'관찰',areas:['관계'],studentIds:['s2','s3'],text:'다툰 뒤 교실에서 이야기를 나눔',createdAt:'2026-11-22T01:00:00Z'},
   {id:'bulk',date:'2026-11-19',kind:'관찰',areas:['생활'],studentIds:d.students.map(s=>s.id),text:'반 전체 안내 문구',createdAt:'2026-11-19T01:00:00Z'},
   {id:'single',date:'2026-11-18',kind:'칭찬',areas:['학습'],studentIds:['s0'],text:'혼자 준비물을 챙김',createdAt:'2026-11-18T01:00:00Z'}
  ];
  d=C.applyOps(d,C.surveyStartOps(d,'관계 통계 테스트'));
  const sid=d.surveys[0].id;
  const point=(x,y)=>({x,y,reason:'',tags:[]});
  const spot=(from,to)=>from==='s0'&&to==='s1'?point(90,80):from==='s1'&&to==='s0'?point(85,75):from==='s2'&&to==='s3'?point(30,20):from==='s3'&&to==='s2'?point(25,25):from==='s4'&&to==='s5'?point(30,20):from==='s5'&&to==='s4'?point(25,25):point(60,60);
  d.survey_responses=d.students.map(s=>({id:'resp-'+s.id,surveyId:sid,studentId:s.id,placements:d.students.filter(t=>t.id!==s.id).map(t=>({targetId:t.id,...spot(s.id,t.id)}))}));
  store.db=d;localStorage.setItem('startoday-demo-v1',JSON.stringify(d));window.originalRecords=JSON.stringify(d.records);
  (await import('/js/app.js')).navigate('통계');
 });
 const panel=page.locator('.relation-statistics');
 await panel.waitFor();
 assert.match(await panel.innerText(),/관계 통계 · 관계 통계 테스트/);
 assert.match(await panel.innerText(),/응답 8\/8명/);
 assert.match(await panel.innerText(),/회차·조회 기간과 상관없이/);
 assert.equal(await panel.locator('.relation-pair').count(),3);
 // 갈등 → 일방적 호감 → 상호 친밀 순서라 첫 카드는 갈등 짝이다.
 assert.match(await panel.locator('.relation-pair').first().innerText(),/3\. 박다온 ↔ 4\. 최라온/);
 assert.match(await panel.locator('.relation-pair').first().innerText(),/갈등·불편 주의/);
 // 함께 나온 기록: 최근 3건만, 반 전체 일괄 기록과 한 학생 기록은 빠진다.
 const pair=panel.locator('.relation-pair[data-pair="s0:s1"]');
 assert.match(await pair.innerText(),/함께 나온 기록 5건/);
 assert.equal(await pair.locator('.pair-records-item').count(),3);
 assert.match(await pair.innerText(),/26\.11\.24/);
 assert(!(await panel.innerText()).includes('반 전체 안내 문구'));
 assert(!(await panel.innerText()).includes('혼자 준비물을 챙김'));
 // 기록이 없는 짝은 한 줄 안내만.
 assert.match(await panel.locator('.relation-pair[data-pair="s4:s5"]').innerText(),/함께 나온 기록 0건/);
 // 전체 보기 모달: 두 학생의 기록 전체를 기존 기록 카드로 보여 준다.
 await pair.getByRole('button',{name:'기록 전체 보기'}).click();
 const dialog=page.locator('#modal[open]');
 await dialog.waitFor();
 assert.match(await dialog.innerText(),/1\. 김가온 ↔ 2\. 이나래 함께 나온 기록/);
 assert.match(await dialog.innerText(),/5건 · 최근 순/);
 assert.equal(await dialog.locator('article.detail-record').count(),5);
 assert.match(await dialog.innerText(),/도서실에서 함께 읽을 책을 고름/);
 assert(!(await dialog.innerText()).includes('반 전체 안내 문구'));
 await page.evaluate(()=>document.querySelector('#modal').close());
 // 8개 폭에서 구역·카드가 화면을 넘지 않고 카드가 너무 좁아지지 않는다.
 for(const width of [320,375,414,768,1024,1280,1440,1920]){
  await page.setViewportSize({width,height:900});
  const flow=await page.evaluate(()=>({page:document.documentElement.scrollWidth-screen.width,panel:document.querySelector('.relation-statistics').scrollWidth-document.querySelector('.relation-statistics').clientWidth,cards:[...document.querySelectorAll('.relation-pair')].map(c=>({left:c.getBoundingClientRect().left,right:c.getBoundingClientRect().right,width:c.getBoundingClientRect().width}))}));
  assert(flow.page<=1,`page overflow ${width}: ${flow.page}`);
  assert(flow.panel<=1,`panel overflow ${width}: ${flow.panel}`);
  for(const card of flow.cards){assert(card.left>=-1&&card.right<=width+1,`card offscreen ${width}`);assert(card.width>=200,`narrow card ${width}: ${card.width}`);}
 }
 // 우리 반 탭 마음 지도는 그대로: 관계 카드 아래에 기록 목록이 붙지 않는다.
 assert.equal(await page.evaluate(()=>document.querySelectorAll('.survey-teacher .pair-records').length),0);
 assert.equal(await page.evaluate(async()=>JSON.stringify((await import('/js/shared/state.js')).store.db.records)===window.originalRecords),true);
 assert.deepEqual(errors,[]);
 console.log('PASS: 기록 통계 관계 구역 · 짝 카드별 함께 나온 기록 3건·전체 보기 모달·일괄 기록 제외·0건 안내·8개 폭·원본 불변');
}finally{await browser?.close();await new Promise(r=>server.close(r));}
