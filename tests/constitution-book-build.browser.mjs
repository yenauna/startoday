import assert from 'node:assert/strict';
import http from 'node:http';
import {readFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import {fileURLToPath} from 'node:url';
import path from 'node:path';

const {chromium}=createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE||'playwright');
const root=path.resolve(fileURLToPath(new URL('..',import.meta.url))),out=path.join(root,'dist');
const server=http.createServer((req,res)=>{
 const pathname=new URL(req.url,'http://localhost').pathname;
 if(pathname==='/config.js'){res.setHeader('Content-Type','text/javascript');res.end('window.STARTODAY_CONFIG={};');return;}
 if(pathname==='/standalone.html'){res.setHeader('Content-Type','text/html');res.end(readFileSync(path.join(root,'startoday-demo.html')));return;}
 const file=path.resolve(out,'.'+(pathname==='/'?'/index.html':pathname));if(!file.startsWith(out+path.sep)){res.writeHead(403).end();return;}
 try{res.setHeader('Content-Type',({'.js':'text/javascript','.css':'text/css','.woff2':'font/woff2','.jpg':'image/jpeg','.png':'image/png','.webp':'image/webp','.svg':'image/svg+xml','.json':'application/json'})[path.extname(file)]||'text/html');res.end(readFileSync(file));}catch{res.writeHead(404).end();}
});
await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
let browser;
try{
 browser=await chromium.launch({executablePath:process.env.CHROMIUM_EXECUTABLE_PATH||'/usr/bin/chromium',headless:true,args:['--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
 for(const [mode,width] of [['site',375],['standalone',1024]]){
  const page=await browser.newPage({viewport:{width,height:1000},reducedMotion:'reduce'}),errors=[],requests=[];page.setDefaultTimeout(90000);page.on('pageerror',error=>errors.push(error.message));page.on('request',request=>{if(request.url().includes('constitution-book-scene-'))requests.push(request.url());});
  await page.goto(`http://127.0.0.1:${server.address().port}${mode==='standalone'?'/standalone.html':''}`);await page.locator('.demo-login-entry').click();assert.equal(requests.length,0,'book engine is lazy');
  await page.locator('.student-detail-open').first().click();await page.getByRole('button',{name:'학생 화면으로 보기',exact:true}).click();await page.getByRole('button',{name:'우리 반',exact:true}).click();await page.getByRole('button',{name:'학급 헌법',exact:true}).click();
  await page.locator('.constitution-book[data-renderer=webgl]').waitFor();await page.waitForFunction(()=>Number(document.querySelector('.constitution-webgl')?.dataset.frames)>0);await page.getByRole('button',{name:'펼쳐 보기',exact:true}).click();await page.locator('.constitution-book.is-open[data-phase=idle]').waitFor();
  assert.equal(await page.locator('.constitution-book-page').count(),width>=900?2:1);assert.equal(await page.locator('.constitution-webgl').getAttribute('data-texture-width'),'1536');
  await page.locator('.constitution-spread').press('ArrowRight');await page.waitForFunction(index=>document.querySelector('.constitution-book').dataset.pageIndex===String(index),width>=900?2:1);await page.locator('.constitution-book[data-phase=idle]').waitFor();
  await page.locator('.constitution-reading>summary').click();assert((await page.locator('.constitution-reading-pages').innerText()).length>30);assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth+1),false);assert.equal(requests.length,mode==='site'?1:0);assert.deepEqual(errors,[]);
  await page.close();console.log(`PASS ${mode}: lazy real book, sharp print, ${width>=900?'two':'single'} pages, keyboard reading and no overflow`);
 }
}finally{await browser?.close();server.closeAllConnections();await new Promise(resolve=>server.close(resolve));}
