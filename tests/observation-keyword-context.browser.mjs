import assert from 'node:assert/strict';
import http from 'node:http';
import {mkdirSync,readFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import {fileURLToPath} from 'node:url';
import path from 'node:path';

const {chromium}=createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE||'playwright');
const root=path.resolve(fileURLToPath(new URL('..',import.meta.url)));
const artifacts='/tmp/startoday-observation-keywords-browser';
mkdirSync(artifacts,{recursive:true});
const server=http.createServer((request,response)=>{
  const pathname=new URL(request.url,'http://localhost').pathname;
  if(pathname==='/config.js'){
    response.setHeader('Content-Type','text/javascript');
    response.end('window.STARTODAY_CONFIG={};');
    return;
  }
  const file=path.resolve(root,'.'+(pathname==='/'?'/index.html':pathname));
  if(!file.startsWith(root+path.sep)){response.writeHead(403).end();return;}
  try{
    response.setHeader('Content-Type',file.endsWith('.js')?'text/javascript':file.endsWith('.css')?'text/css':file.endsWith('.svg')?'image/svg+xml':'text/html');
    response.end(readFileSync(file));
  }catch{response.writeHead(404).end();}
});
await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
let browser;
try{
  browser=await chromium.launch({executablePath:process.env.CHROMIUM_EXECUTABLE_PATH||'/usr/bin/chromium',headless:true,args:['--no-sandbox']});
  const page=await browser.newPage({viewport:{width:1280,height:1000},reducedMotion:'reduce'}),errors=[];
  page.on('pageerror',error=>errors.push(error.message));
  page.setDefaultTimeout(10000);
  await page.route(url=>!['127.0.0.1','localhost'].includes(url.hostname),route=>route.abort());
  await page.goto(`http://127.0.0.1:${server.address().port}`);
  await page.getByRole('button',{name:'가상 명단으로 먼저 살펴보기',exact:true}).click();
  await page.evaluate(async()=>{
    const C=await import('/js/core.js'),{store,state}=await import('/js/shared/state.js'),database=C.initialDB(),day=C.today();
    database.students=['김가온','이나래','박다온','최라온','정마루','한나무'].map((name,i)=>({id:'keyword-browser-'+i,no:i+1,name}));
    database.records=[];
    const add=(id,text,offset,kind='칭찬',areas=['관계'],fields={})=>database.records.push({id,studentIds:[database.students[0].id],date:C.addDays(day,offset),kind,areas,text,createdAt:C.addDays(day,offset)+'T01:00:00Z',...fields});
    add('old','배려 모둠 양보 오래된 원문',-2);
    add('middle','배려 모둠 양보 경청 경청',-1,'칭찬',['관계','생활']);
    add('new','배려 경청 "최신 원문" <img src=x onerror="window.keywordInjected=true">',0);
    add('advice','준비 과제 약속',0,'지도',['생활']);
    add('record','수학 연습 정리',0,'관찰',['학습']);
    add('bulk','배려 단체전용 모둠',0,'칭찬',['도전'],{studentIds:database.students.slice(0,3).map(student=>student.id)});
    add('excluded','배려 결석전용',-3);
    add('unassigned','실천',0,'칭찬',[],{studentIds:[database.students[2].id]});
    database.attendance=[{studentId:database.students[0].id,date:C.addDays(day,-3),excluded:true}];
    database.assignments=[];database.routines=[];
    store.db=database;state.date=day;
    localStorage.setItem('startoday-demo-v1',JSON.stringify(database));
    window.keywordPeriod={from:C.addDays(day,-3),to:day};
    window.keywordSource=JSON.stringify(database.records);
    window.keywordOriginalPrompt=C.behaviorPrompt(database,[database.students[0].id],window.keywordPeriod.from,day);
    await (await import('/js/tabs/students.js')).studentAnalysis([database.students[0].id],window.keywordPeriod.from,day);
  });
  await page.locator('[data-analysis-view="observations"]').click();
  const student=page.locator('[data-observation-student="keyword-browser-0"]');
  const keyword=student.locator('[data-observation-keyword="배려"]');
  assert.equal(await keyword.count(),1);
  assert.equal(await keyword.getAttribute('open'),null);
  assert.equal(await keyword.locator('summary').innerText(),'배려 3');
  await keyword.locator('summary').click();
  assert.notEqual(await keyword.getAttribute('open'),null);
  assert.match(await keyword.innerText(),/함께 나온 말.*경청\(2\).*모둠\(2\).*양보\(2\)/s);
  assert.match(await keyword.innerText(),/분야.*관계\(3\).*생활\(1\)/s);
  assert.equal(await keyword.locator('[data-observation-record]').count(),2);
  assert.match(await keyword.locator('[data-observation-record]').first().innerText(),/최신 원문/);
  assert(!(await keyword.innerText()).includes('오래된 원문'));
  assert(!(await student.innerText()).includes('단체전용'));
  assert(!(await student.innerText()).includes('결석전용'));
  assert.equal(await keyword.locator('img').count(),0);
  assert.equal(await page.evaluate(()=>window.keywordInjected),undefined);
  await keyword.locator('summary').focus();
  await page.keyboard.press('Enter');
  assert.equal(await keyword.getAttribute('open'),null);
  await page.keyboard.press('Space');
  assert.notEqual(await keyword.getAttribute('open'),null);
  assert(await keyword.locator('summary').evaluate(element=>element===document.activeElement));
  const other=student.locator('[data-observation-keyword="모둠"]');
  await other.locator('summary').click();
  assert.notEqual(await keyword.getAttribute('open'),null);
  assert.notEqual(await other.getAttribute('open'),null);

  const widths=[320,360,375,412,414,768,1024,1280,1440,1920];
  async function checkWidths(label){
    for(const width of widths){
      await page.setViewportSize({width,height:1000});
      assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth+1),false,`${label} overflow ${width}`);
      const offscreen=await page.locator('.observation-keyword-context[open],.observation-context-overview').evaluateAll(elements=>elements.filter(element=>{
        const bounds=element.getBoundingClientRect();
        return bounds.left<0||bounds.right>innerWidth+1||element.scrollWidth>element.clientWidth+1;
      }).map(element=>element.dataset.observationKeyword));
      assert.deepEqual(offscreen,[],`${label} context overflow ${width}`);
      const controls=await page.evaluate(async()=>(await import('/tests/control-audit.js')).auditControls());
      assert.deepEqual(controls,[],`${label} controls ${width}`);
      if([375,1280].includes(width)){
        await page.locator(label==='observations'?'[data-observation-student="keyword-browser-0"]':'.observation-context-overview').scrollIntoViewIfNeeded();
        await page.screenshot({path:`${artifacts}/${label}-${width}.png`});
      }
    }
  }
  await checkWidths('observations');
  await page.locator('[data-analysis-view="ai"]').click();
  const overview=page.locator('.behavior-result .observation-context-overview');
  assert.equal(await overview.count(),1);
  assert.match(await overview.locator('[data-observation-area="관계"]').innerText(),/배려.*↔.*경청\(2\)/s);
  assert(await overview.evaluate(element=>!!(element.compareDocumentPosition(element.closest('.behavior-result').querySelector('textarea'))&Node.DOCUMENT_POSITION_FOLLOWING)));
  assert.equal(await overview.locator('[data-observation-area="관계"] dd>div').count(),4);
  await checkWidths('individual');
  // In-view disclosures reset when leaving the screen, without writing any state.
  await page.locator('[data-analysis-view="observations"]').click();
  assert.equal(await keyword.getAttribute('open'),null);
  await page.evaluate(async()=>{
    const {from,to}=window.keywordPeriod;
    await (await import('/js/tabs/students.js')).studentAnalysis(['keyword-browser-2'],from,to);
  });
  assert.match(await overview.innerText(),/분야 미지정.*실천.*없음/s);
  await page.evaluate(async()=>{
    const {from,to}=window.keywordPeriod;
    await (await import('/js/tabs/students.js')).studentAnalysis(['keyword-browser-1'],from,to);
  });
  assert.match(await overview.innerText(),/표시할 관찰 키워드가 없습니다/);
  await page.evaluate(async()=>(await import('/js/tabs/student-view.js')).previewStudent('keyword-browser-0'));
  await page.locator('.student-shell').waitFor();
  assert.equal(await page.locator('.observation-keyword-context,.observation-context-overview').count(),0);
  assert(await page.evaluate(async()=>{
    const {store}=await import('/js/shared/state.js'),C=await import('/js/core.js'),{from,to}=window.keywordPeriod;
    return JSON.stringify(store.db.records)===window.keywordSource&&C.behaviorPrompt(store.db,['keyword-browser-0'],from,to)===window.keywordOriginalPrompt;
  }));
  assert.deepEqual(errors,[]);
  console.log(`PASS: keyword context, latest original excerpts, keyboard toggles, area groups, excluded/group isolation, teacher-only display, unchanged records/AI exports; ${widths.length} widths × 2 views; screenshots: ${artifacts}`);
}finally{
  await browser?.close();
  await new Promise(resolve=>server.close(resolve));
}
