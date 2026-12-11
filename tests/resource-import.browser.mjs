import assert from 'node:assert/strict';
import http from 'node:http';
import {readFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import {fileURLToPath} from 'node:url';
import path from 'node:path';
import {zipSync,strToU8} from 'fflate';
import {makeHwpx,hwpxTable,hwpxSection,ballotRows} from './resource-import-fixtures.mjs';
import {auditControls} from './control-audit.js';
import {auditPorcelain} from './porcelain-audit.js';
const {chromium}=createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE||'playwright');
const root=path.resolve(fileURLToPath(new URL('..',import.meta.url)));
const server=http.createServer((req,res)=>{
 const pathname=new URL(req.url,'http://localhost').pathname;
 if(pathname==='/config.js'){res.setHeader('Content-Type','text/javascript');res.end('window.STARTODAY_CONFIG={};');return;}
 const file=path.resolve(root,'.'+(pathname==='/'?'/index.html':pathname));
 if(!file.startsWith(root+path.sep)){res.writeHead(403).end();return;}
 try{res.setHeader('Content-Type',file.endsWith('.js')?'text/javascript':file.endsWith('.css')?'text/css':file.endsWith('.svg')?'image/svg+xml':'text/html');res.end(readFileSync(file));}catch{res.writeHead(404).end();}
});
await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
let browser;
try{
 browser=await chromium.launch({executablePath:process.env.CHROMIUM_EXECUTABLE_PATH||'/usr/bin/chromium',headless:true,args:['--no-sandbox']});
 const context=await browser.newContext({viewport:{width:1280,height:900},reducedMotion:'reduce',permissions:['clipboard-read','clipboard-write']});
 const page=await context.newPage(),errors=[],untrustedRequests=[];page.setDefaultTimeout(12000);page.on('pageerror',error=>errors.push(error.message));page.on('request',request=>{if(request.url().includes('/clipboard-probe'))untrustedRequests.push(request.url());});
 await page.route(url=>!['127.0.0.1','localhost'].includes(url.hostname),route=>route.abort());
 await page.goto(`http://127.0.0.1:${server.address().port}`);await page.getByRole('button',{name:'가상 명단으로 먼저 살펴보기',exact:true}).click();
 await page.evaluate(async()=>{
  const C=await import('/js/core.js'),{store}=await import('/js/shared/state.js'),d=C.initialDB();
  d.students=['가온','나래','다온'].map((name,index)=>({id:'s'+(index+1),no:index+1,name}));d.records=[];d.attendance=[];
  store.db=d;localStorage.setItem('startoday-demo-v1',JSON.stringify(d));await (await import('/js/app.js')).navigate('우리 반/자료실');
 });
 const go=route=>page.evaluate(async route=>(await import('/js/app.js')).navigate(route),route);
 const send=async title=>{await page.locator('#resource-batch-title').fill(title);await page.getByRole('button',{name:'확인한 학생에게 모두 배부',exact:true}).click();};
 const rows=()=>page.locator('.resource-preview tbody tr');
 const openBulk=async()=>{if(await page.locator('.resource-bulk').getAttribute('open')===null)await page.locator('.resource-bulk summary').click();};
 const paste=async html=>{
  await page.locator('#resource-paste').focus();
  await page.evaluate(async html=>navigator.clipboard.write([new ClipboardItem({'text/html':new Blob([html],{type:'text/html'}),'text/plain':new Blob(['표의 일반 텍스트'],{type:'text/plain'})})]),html);
  await page.keyboard.press('Control+V');await rows().first().waitFor();
 };
 await page.getByRole('button',{name:'나만의 자료',exact:true}).click();await openBulk();
 const html='<table><tr><th rowspan="2">번호</th><th rowspan="2">이름</th><th colspan="3">투표</th></tr><tr><th>회장</th><th>부회장(남)</th><th>부회장(여)</th></tr>'+ballotRows.slice(1).map(row=>'<tr>'+row.map((value,i)=>`<td>${value}${i===0?'<img src="https://example.org/clipboard-probe" onerror="window.resourceUnsafe=true"><script>window.resourceUnsafe=true</script>':''}</td>`).join('')+'</tr>').join('')+'</table>';
 await paste(html);assert.equal(await rows().count(),3);assert.equal(await page.locator('.is-unmatched').count(),0);assert.equal(await page.locator('#resource-columns').inputValue(),'5');assert.match(await rows().first().innerText(),/회장: 0889085/);assert.equal(await page.evaluate(()=>window.resourceUnsafe),undefined);assert.deepEqual(untrustedRequests,[],'비활성 표에서 외부 이미지를 불러오지 않는다');assert.equal(await page.locator('.resources-page img').count(),0);
 await send('HTML 투표번호');await page.waitForFunction(async()=>(await import('/js/shared/state.js')).store.db.resource_deliveries.length===3);
 await openBulk();await page.locator('#resource-paste').fill('1\n889085\n383218\n933410\n2\n348836\n004567\n567890\n3\n774411\n553322\n886644');
 await page.getByRole('button',{name:'명단 맞춰 보기',exact:true}).click();assert.equal(await page.locator('#resource-columns').inputValue(),'4');await page.locator('#resource-item-labels').fill('회장, 부회장(남), 부회장(여)');assert.equal(await rows().count(),3);assert.match(await rows().nth(1).innerText(),/부회장\(남\): 004567/);
 await page.getByRole('button',{name:'한 줄당 칸 수 줄이기',exact:true}).click();assert.equal(await page.locator('#resource-columns').inputValue(),'3');assert(await page.locator('.is-unmatched').count()>0);
 await page.getByRole('button',{name:'한 줄당 칸 수 늘리기',exact:true}).click();assert.equal(await page.locator('.is-unmatched').count(),0);
 await send('복원한 투표번호');await page.waitForFunction(async()=>(await import('/js/shared/state.js')).store.db.resource_deliveries.length===6);
 await openBulk();const bytes=makeHwpx(ballotRows);
 await page.locator('#resource-file').setInputFiles({name:'투표번호.hwpx',mimeType:'application/zip',buffer:Buffer.from(bytes)});await rows().first().waitFor();assert.equal(await rows().count(),3);assert.match(await rows().first().innerText(),/부회장\(여\): 933410/);
 await page.locator('#resource-name-column').selectOption('no');assert.match(await rows().first().innerText(),/이름: 가온/);await page.locator('#resource-name-column').selectOption('yes');assert(!(await rows().first().innerText()).includes('이름: 가온'));
 for(const width of [320,360,375,412,414,768,1024,1280,1440,1920]){
  await page.setViewportSize({width,height:900});assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth+1),false,`표 가져오기 overflow ${width}`);assert.deepEqual(await page.evaluate(auditControls),[],`controls ${width}`);assert.deepEqual(await page.evaluate(auditPorcelain),[],`porcelain ${width}`);
  if([375,768,1280].includes(width))await page.screenshot({path:`/tmp/resource-import-teacher-${width}.png`,fullPage:true});
 }
 await send('HWPX 투표번호');await page.waitForFunction(async()=>(await import('/js/shared/state.js')).store.db.resource_deliveries.length===9);
 await openBulk();const multiple=zipSync({'Contents/section0.xml':strToU8(hwpxSection([hwpxTable([['1','첫 번째 표']]),hwpxTable([['2','두 번째 표']])]))});
 await page.locator('#resource-file').setInputFiles({name:'여러표.hwpx',mimeType:'application/zip',buffer:Buffer.from(multiple)});await page.locator('#resource-table-choice').waitFor();assert.equal(await rows().count(),1);assert.match(await rows().innerText(),/첫 번째 표/);await page.locator('#resource-table-choice').selectOption('1');assert.match(await rows().innerText(),/두 번째 표/);
 const malicious=zipSync({'Contents/section0.xml':strToU8('<!DOCTYPE sec [<!ENTITY x SYSTEM "https://example.org/clipboard-probe">]><sec/>')});
 await page.locator('#resource-file').setInputFiles({name:'문제문서.hwpx',mimeType:'application/zip',buffer:Buffer.from(malicious)});await page.waitForFunction(()=>document.querySelector('#resource-import-error').textContent.includes('문서 형식'));
 await page.locator('#resource-batch-title').fill('저장되면 안 됨');await page.getByRole('button',{name:'확인한 학생에게 모두 배부',exact:true}).click();assert.equal(await page.evaluate(async()=>(await import('/js/shared/state.js')).store.db.resource_deliveries.length),9);
 await page.locator('#resource-paste').fill('1\t00123\n2\t00987');await page.getByRole('button',{name:'명단 맞춰 보기',exact:true}).click();assert.equal(await page.locator('.is-unmatched').count(),0);
 // 파일을 읽는 사이 다른 내용을 입력한 경우 완료된 파일이 입력을 덮어쓰지 않는다.
 await page.evaluate(()=>{const original=File.prototype.arrayBuffer;File.prototype.arrayBuffer=async function(){await new Promise(resolve=>setTimeout(resolve,180));return original.call(this);};});
 await page.locator('#resource-file').setInputFiles({name:'늦은파일.hwpx',mimeType:'application/zip',buffer:Buffer.from(bytes)});await page.locator('#resource-paste').fill('1\t직접 고친 내용');await page.getByRole('button',{name:'명단 맞춰 보기',exact:true}).click();await page.waitForFunction(()=>document.querySelector('.resource-preview')?.textContent.includes('직접 고친 내용'));await page.waitForTimeout(220);assert.equal(await rows().count(),1);assert.match(await rows().innerText(),/직접 고친 내용/);
 await page.evaluate(async()=>(await import('/js/tabs/student-view.js')).previewStudent('s1'));await page.getByRole('button',{name:'우리 반',exact:true}).click();await page.locator('[data-square-tab=resources]').click();await page.getByRole('button',{name:/나만의 자료/}).click();
 assert.equal(await page.locator('.resource-card').count(),3);const text=await page.locator('.resources-page').innerText();assert(!text.includes('004567'));assert(!text.includes('886644'));
 await page.getByRole('button',{name:'HWPX 투표번호 회장 복사',exact:true}).focus();await page.keyboard.press('Enter');assert.equal(await page.evaluate(()=>navigator.clipboard.readText()),'0889085');
 await page.getByRole('button',{name:'HWPX 투표번호 부회장(남) 복사',exact:true}).click();assert.equal(await page.evaluate(()=>navigator.clipboard.readText()),'383218');
 await page.getByRole('button',{name:'HWPX 투표번호 내용 복사',exact:true}).click();assert.equal(await page.evaluate(()=>navigator.clipboard.readText()),'회장: 0889085\n부회장(남): 383218\n부회장(여): 933410');
 await page.getByRole('button',{name:'HWPX 투표번호 확인했어요',exact:true}).click();
 for(const width of [320,360,375,412,414,768,1024,1280,1440,1920]){await page.setViewportSize({width,height:900});assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth+1),false,`줄별 복사 overflow ${width}`);assert.deepEqual(await page.evaluate(auditControls),[]);if([375,1280].includes(width))await page.screenshot({path:`/tmp/resource-import-student-${width}.png`,fullPage:false});}
 await page.getByRole('button',{name:'교사 화면으로 돌아가기',exact:true}).click();await go('우리 반/자료실');
 assert.equal(await page.evaluate(async()=>(await import('/js/shared/state.js')).store.db.records.length),0);assert.deepEqual(errors,[]);assert.deepEqual(untrustedRequests,[]);
 console.log('PASS resource table imports: actual HTML clipboard paste, merged headers, no external DOM requests, broken multiline reconstruction, column controls, optional name/labels, HWPX tables/selection/DTD/stale file guards, atomic private distribution and per-line keyboard copy at 10 widths');
}finally{await browser?.close();await new Promise(resolve=>server.close(resolve));}
