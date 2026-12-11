import assert from 'node:assert/strict';
import http from 'node:http';
import {readFileSync} from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {createRequire} from 'node:module';
import * as C from '../js/core.js';
import {makeHwpx,ballotRows} from './resource-import-fixtures.mjs';
import {auditControls} from './control-audit.js';
const {chromium}=createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE||'playwright');
const root=fileURLToPath(new URL('../dist',import.meta.url));
const server=http.createServer((req,res)=>{
 const name=new URL(req.url,'http://localhost').pathname;
 if(name==='/config.js'){res.setHeader('Content-Type','text/javascript');res.end('window.STARTODAY_CONFIG={};');return;}
 const file=path.resolve(root,'.'+(name==='/'?'/index.html':name));
 if(!file.startsWith(root+path.sep)){res.writeHead(403).end();return;}
 try{res.setHeader('Content-Type',file.endsWith('.js')?'text/javascript':file.endsWith('.css')?'text/css':file.endsWith('.svg')?'image/svg+xml':'text/html');res.end(readFileSync(file));}catch{res.writeHead(404).end();}
});
await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
let browser;
try{
 browser=await chromium.launch({executablePath:process.env.CHROMIUM_EXECUTABLE_PATH||'/usr/bin/chromium',headless:true,args:['--no-sandbox']});
 const context=await browser.newContext({viewport:{width:1280,height:900},reducedMotion:'reduce',permissions:['clipboard-read','clipboard-write']}),page=await context.newPage(),errors=[],failed=[];
 page.setDefaultTimeout(15000);page.on('pageerror',error=>errors.push(error.message));page.on('response',response=>{if(response.status()>=400)failed.push(response.url());});
 await page.route(url=>!['127.0.0.1','localhost'].includes(url.hostname),route=>route.abort());
 const fixture=C.initialDB();fixture.students=['가온','나래','다온'].map((name,index)=>({id:'s'+(index+1),no:index+1,name}));fixture.records=[];fixture.assignments=[];fixture.routines=[];
 await page.addInitScript(data=>localStorage.setItem('startoday-demo-v1',JSON.stringify(data)),fixture);
 await page.goto(`http://127.0.0.1:${server.address().port}`);await page.getByRole('button',{name:'가상 명단으로 먼저 살펴보기',exact:true}).click();
 await page.getByRole('button',{name:'빠른 점검',exact:true}).click();await page.getByRole('button',{name:'자세한 체크',exact:true}).click();await page.locator('[data-check-student]').first().click();assert.match(await page.locator('[data-check-student]').first().innerText(),/잘함/);await page.getByRole('button',{name:'끝내기',exact:true}).click();
 await page.locator('#header-menu [data-header-tab="우리 반"]').click();await page.locator('[data-square-tab=resources]').click();await page.getByRole('button',{name:'나만의 자료',exact:true}).click();await page.locator('.resource-bulk summary').click();
 await page.locator('#resource-file').setInputFiles({name:'배포 확인.hwpx',mimeType:'application/zip',buffer:Buffer.from(makeHwpx(ballotRows))});
 await page.locator('.resource-preview tbody tr').first().waitFor();assert.equal(await page.locator('.resource-preview tbody tr').count(),3);assert.match(await page.locator('.resource-preview').innerText(),/부회장\(남\): 004567/);
 await page.locator('#resource-batch-title').fill('배포 확인');await page.getByRole('button',{name:'확인한 학생에게 모두 배부',exact:true}).click();
 await page.waitForFunction(()=>JSON.parse(localStorage.getItem('startoday-demo-v1')).resource_deliveries.length===3);
 await page.locator('.resource-card').first().getByRole('button',{name:'배포 확인 회장 복사',exact:true}).click();assert.equal(await page.evaluate(()=>navigator.clipboard.readText()),'0889085');
 await page.setViewportSize({width:375,height:900});assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth+1),false);assert.deepEqual(await page.evaluate(auditControls),[]);
 assert.deepEqual(errors,[]);assert.deepEqual(failed,[]);assert.equal(await page.evaluate(()=>JSON.parse(localStorage.getItem('startoday-demo-v1')).records.length),0);
 console.log('PASS built site: advanced checklist, resources navigation, lazy HWPX/ZIP chunks, labeled private distribution, per-line copy and mobile controls without source-module requests');
}finally{await browser?.close();await new Promise(resolve=>server.close(resolve));}
