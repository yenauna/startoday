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
 browser=await chromium.launch({executablePath:process.env.CHROMIUM_EXECUTABLE_PATH||'/usr/bin/chromium',headless:true,args:['--no-sandbox']});const page=await browser.newPage({viewport:{width:1280,height:900},reducedMotion:'reduce'}),errors=[];page.on('pageerror',e=>errors.push(e.message));page.setDefaultTimeout(10000);await page.route('https://cdn.jsdelivr.net/**',r=>r.abort());await page.goto(`http://127.0.0.1:${server.address().port}`);await page.getByRole('button',{name:'가상 명단으로 먼저 살펴보기',exact:true}).click();
 await page.evaluate(async()=>{const C=await import('/js/core.js'),{store}=await import('/js/shared/state.js'),d=C.initialDB();d.students=['김가온','이나래','박다온','최라온'].map((name,i)=>({id:'behavior-student-'+i,no:i+1,name,nickname:i===0?'별고래':''}));d.settings[0].schoolName='별빛초등학교';d.records=[...d.students.map((s,i)=>({id:'bulk'+i,studentIds:[s.id],date:'2026-03-02',kind:'칭찬',areas:['학습'],text:'일괄 원문 제외',createdAt:C.now()})),{id:'one',studentIds:[d.students[0].id],date:'2026-03-02',kind:'칭찬',areas:['관계'],text:'김가온이 2번 이나래와 정리함',action:'별빛초등학교 별고래 010-1234-5678',createdAt:C.now()},{id:'two',studentIds:[d.students[0].id],date:'2026-03-03',kind:'관찰',areas:['학습'],text:'=1+1, "개별 기록"',createdAt:C.now()}];d.assignments=[];d.routines=[];store.db=d;localStorage.setItem('startoday-demo-v1',JSON.stringify(d));Object.defineProperty(navigator,'clipboard',{configurable:true,value:{writeText:async text=>window.behaviorCopied=text}});window.originalBehaviorRecords=JSON.stringify(d.records);(await import('/js/app.js')).navigate('통계');});

 await page.evaluate(async()=>(await import('/js/tabs/students.js')).studentAnalysis(null,'2026-03-02','2026-03-03'));
 assert.equal(await page.locator('#modal[open]').count(),0);assert.equal(await page.locator('.behavior-result').count(),4);
 assert.match(await page.locator('.behavior-result').first().innerText(),/개인 칭찬 1.*단체 기록 1건 별도/);
 assert(!(await page.locator('.observation-keywords').allTextContents()).join('').includes('일괄 원문 제외'));
 await page.locator('.behavior-toolbar').getByRole('button',{name:'AI용 프롬프트 복사',exact:true}).click();const prompt=await page.evaluate(()=>window.behaviorCopied);
 assert(prompt.includes('[파트 A]'));assert(prompt.includes('[파트 B]'));const data=JSON.parse(prompt.split('\n[비식별 원자료 JSON]\n')[1]);
 assert.equal(data.students.length,4);assert.equal(data.students[0].classDistribution.kinds.praise.mean,.25);assert.equal(data.students[0].relative.kinds.praise.onlyStudent,true);assert(!prompt.includes('김가온'));assert.equal(data.students[0].groupRecords[0].text,'일괄 원문 제외');
 const pending=page.waitForEvent('download');await page.getByRole('button',{name:'AI용 기록 CSV 내려받기',exact:true}).click();const download=await pending;
 assert.match(download.suggestedFilename(),/^행발_AI분석용_기록_\d{8}\.csv$/);const bytes=readFileSync(await download.path()),csv=bytes.toString('utf8');assert.equal(bytes.subarray(0,3).toString('hex'),'efbbbf');
 for(const secret of ['김가온','이나래','별고래','별빛초등학교','010-1234-5678'])assert(!csv.includes(secret),secret);
 for(const evidence of ['학생01','반 내 상대 위치',"'=1+1",'단체 기록','일괄 원문 제외'])assert(csv.includes(evidence),evidence);
 await page.locator('[data-behavior-draft="behavior-student-0"]').fill('교사가 검토한 초안');await page.locator('[data-analysis-view="observations"]').click();await page.locator('[data-analysis-view="ai"]').click();
 assert.equal(await page.locator('[data-behavior-draft="behavior-student-0"]').inputValue(),'교사가 검토한 초안');
 const legacy=page.waitForEvent('download');await page.getByRole('button',{name:'CSV로 내려받기',exact:true}).click();assert.match((await legacy).suggestedFilename(),/^행발_초안_/);
 for(const width of [320,375,414,768,1024,1280,1440,1920]){await page.setViewportSize({width,height:900});assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth+1),false,`workspace overflow ${width}`);const button=await page.getByRole('button',{name:'AI용 기록 CSV 내려받기',exact:true}).boundingBox();assert(button.width<width);}
 assert.equal(await page.evaluate(async()=>JSON.stringify((await import('/js/shared/state.js')).store.db.records)===window.originalBehaviorRecords),true);assert.deepEqual(errors,[]);
 console.log('PASS: individual counts exclude bulk, anonymous class-relative two-part prompt, group evidence retained in BOM/formula-safe CSV, draft persistence, unchanged source records, eight widths');
}finally{await browser?.close();await new Promise(r=>server.close(r));}
