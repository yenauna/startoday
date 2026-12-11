import assert from 'node:assert/strict';
import http from 'node:http';
import {readFileSync} from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {createRequire} from 'node:module';
import {auditControls} from './control-audit.js';
import {auditPorcelain} from './porcelain-audit.js';
const {chromium}=createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE||'playwright');
const root=path.resolve(fileURLToPath(new URL('..',import.meta.url)));
const server=http.createServer((req,res)=>{
 const pathname=new URL(req.url,'http://localhost').pathname;
 if(pathname==='/config.js'){res.setHeader('Content-Type','text/javascript');res.end('window.STARTODAY_CONFIG={};');return;}
 const file=path.resolve(root,'.'+(pathname==='/'?'/index.html':pathname));
 if(!file.startsWith(root+path.sep)){res.writeHead(403).end();return;}
 try{res.setHeader('Content-Type',file.endsWith('.js')?'text/javascript':file.endsWith('.css')?'text/css':file.endsWith('.json')?'application/json':file.endsWith('.svg')?'image/svg+xml':'text/html');res.end(readFileSync(file));}catch{res.writeHead(404).end();}
});
await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
let browser;
try{
 browser=await chromium.launch({executablePath:process.env.CHROMIUM_EXECUTABLE_PATH||'/usr/bin/chromium',headless:true,args:['--no-sandbox']});
 const page=await browser.newPage({viewport:{width:1280,height:900},reducedMotion:'reduce'}),errors=[];page.setDefaultTimeout(12000);page.on('pageerror',error=>errors.push(error.message));
 await page.route(url=>!['127.0.0.1','localhost'].includes(url.hostname),route=>route.abort());await page.goto(`http://127.0.0.1:${server.address().port}`);
 assert.equal(await page.locator('meta[name=theme-color]').getAttribute('content'),'#FBFAF8');
 const launch=await page.evaluate(async()=>{const manifest=await (await fetch('manifest.json')).json();return {theme:manifest.theme_color,background:manifest.background_color,body:getComputedStyle(document.body).backgroundColor,sky:getComputedStyle(document.querySelector('.sky-light')).backgroundColor};});
 assert.deepEqual(launch,{theme:'#FBFAF8',background:'#FBFAF8',body:'rgb(251, 250, 248)',sky:'rgb(251, 250, 248)'});
 await page.getByRole('button',{name:'가상 명단으로 먼저 살펴보기',exact:true}).click();
 await page.evaluate(async()=>{const C=await import('/js/core.js'),{store}=await import('/js/shared/state.js'),data=C.initialDB();data.students=['가온','나래','다온'].map((name,index)=>({id:'s'+(index+1),no:index+1,name}));data.records=[];data.assignments=[];data.routines=[];store.db=data;localStorage.setItem('startoday-demo-v1',JSON.stringify(data));await (await import('/js/app.js')).navigate('오늘');});
 const go=route=>page.evaluate(async route=>(await import('/js/app.js')).navigate(route),route);
 await page.getByRole('button',{name:'빠른 점검',exact:true}).click();assert.equal(await page.getByRole('heading',{name:'빠른 점검',exact:true}).count(),1);
 await page.getByRole('button',{name:'자세한 체크',exact:true}).click();const kind=page.locator('select[data-rule="0"]');
 assert.deepEqual(await kind.locator('option').evaluateAll(options=>options.map(option=>[option.value,option.textContent])),[['칭찬','칭찬'],['관찰','기록'],['지도','조언']]);
 await page.locator('[data-check-student="s1"]').click();await page.locator('textarea[data-rule="0"]').fill('차례를 지키는 연습이 필요함');await kind.selectOption('지도');await page.getByRole('button',{name:'한꺼번에 모두 남기기',exact:true}).click();
 assert.match(await page.locator('#modal tbody tr').first().innerText(),/조언/);assert(!(await page.locator('#modal tbody tr').first().innerText()).includes('지도'));
 await page.evaluate(async()=>(await import('/js/components/modal.js')).closeModal());await page.getByRole('button',{name:'끝내기',exact:true}).click();
 await page.evaluate(async()=>{(await import('/js/components/modal.js')).modal('표면 확인','<label>입력<input id="quality-field" value="읽을 내용"></label>',()=>{},'저장');});
 await page.locator('#modal .dialog-head button').focus();
 const themed=await page.evaluate(()=>{
  const root=document.documentElement,values={'--st-bg':'#F9F7F3','--st-text':'#302C28','--st-primary-bg':'#433930','--st-input-edge':'#ADA69E','--st-glass-input':'rgba(252,250,247,.92)','--st-glass-bar':'rgba(249,247,244,.78)','--st-overlay':'rgba(28,24,22,.04)'};
  for(const [key,value] of Object.entries(values))root.style.setProperty(key,value);
  const field=getComputedStyle(document.querySelector('#quality-field')),dialog=document.querySelector('#modal');
  const result={body:getComputedStyle(document.body).backgroundColor,sky:getComputedStyle(document.querySelector('.sky-light')).backgroundColor,ink:getComputedStyle(document.body).color,primary:getComputedStyle(dialog.querySelector('.dialog-foot button[type=submit]')).backgroundColor,field:field.backgroundColor,edge:field.borderTopColor,head:getComputedStyle(dialog.querySelector('.dialog-head')).backgroundColor,overlay:getComputedStyle(dialog,'::backdrop').backgroundColor};
  for(const key of Object.keys(values))root.style.removeProperty(key);return result;
 });
 assert.deepEqual(themed,{body:'rgb(249, 247, 243)',sky:'rgb(249, 247, 243)',ink:'rgb(48, 44, 40)',primary:'rgb(67, 57, 48)',field:'rgba(252, 250, 247, 0.92)',edge:'rgb(173, 166, 158)',head:'rgba(249, 247, 244, 0.78)',overlay:'rgba(28, 24, 22, 0.04)'});
 for(const width of [375,768,1280]){await page.setViewportSize({width,height:900});assert.deepEqual(await page.evaluate(auditControls),[]);assert.deepEqual(await page.evaluate(auditPorcelain),[]);assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth+1),false);}
 await page.evaluate(async()=>(await import('/js/components/modal.js')).closeModal());
 for(const route of ['오늘','기록·살피기','기록·살피기/학생 분석','준비하기','살림','우리 반/자료실','설정']){await go(route);assert.deepEqual(await page.evaluate(auditControls),[],route);assert.deepEqual(await page.evaluate(auditPorcelain),[],route);}
 await page.evaluate(async()=>(await import('/js/tabs/student-view.js')).previewStudent('s1'));
 for(const name of ['오늘','모으기','우리 반']){
  await page.getByRole('button',{name,exact:true}).click();
  assert.equal(await page.getByRole('button',{name:/^(빠른 기록|빠른 점검|인원 점검)$/}).count(),0,name);
  assert.equal(await page.locator('.check-mode,#detailed-check,.quick-composer-card').count(),0,name);
  for(const width of [375,412,768,1280]){await page.setViewportSize({width,height:900});assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth+1),false,name+' '+width);assert.deepEqual(await page.evaluate(auditControls),[]);assert.deepEqual(await page.evaluate(auditPorcelain),[]);}
 }
 await page.getByRole('button',{name:'교사 화면으로 돌아가기',exact:true}).click();await go('기록·살피기/통계');assert.equal(await page.evaluate(async()=>(await import('/js/shared/state.js')).state.recordsSection),'학생 분석');
 assert.deepEqual(errors,[]);console.log('PASS quality consistency: theme/meta/manifest, live shared color tokens in page/modal/backdrop, advice labels with stable storage values, teacher-only quick tools, legacy analysis route and porcelain controls across roles');
}finally{await browser?.close();await new Promise(resolve=>server.close(resolve));}
