// 학생 로그인: 이름 필수 입력, '학교·학년·반·번호 기억하기' 저장/삭제, 이름·비밀번호 비저장.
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
 try{res.setHeader('Content-Type',file.endsWith('.js')?'text/javascript':file.endsWith('.css')?'text/css':file.endsWith('.png')?'image/png':file.endsWith('.webp')?'image/webp':file.endsWith('.svg')?'image/svg+xml':'text/html');res.end(readFileSync(file));}catch{res.writeHead(404).end();}
});
await new Promise(r=>server.listen(0,'127.0.0.1',r));
let browser;
const MEMORY_KEY='startoday-student-login';
try{
 browser=await chromium.launch({executablePath:process.env.CHROMIUM_EXECUTABLE_PATH||'/usr/bin/chromium',headless:true,args:['--no-sandbox']});
 const page=await browser.newPage({viewport:{width:1280,height:1000}}),errors=[],dialogs=[];
 page.on('pageerror',e=>errors.push(e.message));page.on('dialog',async d=>{dialogs.push(d.message());await d.dismiss();});
 await page.route('https://cdn.jsdelivr.net/**',r=>r.abort());
 await page.goto(`http://127.0.0.1:${server.address().port}`);
 await page.evaluate(async()=>{
  const {store}=await import('/js/shared/state.js'),C=await import('/js/core.js'),ui=await import('/js/tabs/student-view.js');
  let d=C.initialDB();Object.assign(d.settings[0],{schoolName:'기억초등학교',grade:5,classGroup:'1'});d.students=[{id:'remote',no:1,name:'가온'},{id:'peer',no:2,name:'나래'}];
  localStorage.clear();localStorage.removeItem('startoday-demo-v1');
  store.mode='none';store.db=null;store.signalChange=()=>{};
  window.loginRequests=[];
  store.client={rpc:async(method,args)=>{window.loginRequests.push({method,args});if(method!=='startoday_student_login')throw Error('Unexpected RPC '+method);if(args.p_password!=='나만암호7'||String(args.p_name||'').trim()!=='가온'||Number(args.p_no)!==1)return{data:null};return{data:{...ui.studentSnapshot(d,d.students[0]),mustChangePassword:false}};}};
  (await import('/js/app.js')).render();ui.studentLoginDialog();
 });
 const open=async()=>{await page.evaluate(async()=>{(await import('/js/tabs/student-view.js')).studentLoginDialog();});await page.locator('#modal [name=name]').waitFor();};
 const fill=async({name='가온',password='나만암호7',no='1'}={})=>{
  await page.locator('#modal [name=schoolName]').fill('기억초등학교');
  await page.locator('#modal [name=grade]').fill('5');
  await page.locator('#modal [name=classGroup]').fill('1');
  await page.locator('#modal [name=no]').fill(no);
  await page.locator('#modal [name=name]').fill(name);
  await page.locator('#modal [name=password]').fill(password);
 };
 const logout=async()=>{await page.locator('.student-logout').click();await page.waitForFunction(()=>!document.querySelector('.student-shell'));await page.evaluate(async()=>{(await import('/js/app.js')).render();});};
 const storage=async()=>page.evaluate(()=>Object.fromEntries(Object.entries(localStorage)));
 // 1) 첫 방문: 이름 칸이 비어 있고, 기억하기는 꺼져 있으며, 이름·비밀번호는 저장되지 않는다.
 assert.equal(await page.locator('#modal [name=name]').count(),1);
 assert.equal(await page.locator('#modal [name=name]').inputValue(),'');
 assert.equal(await page.locator('#modal [name=rememberLogin]').isChecked(),false);
 assert.match(await page.locator('#modal .student-login-remember').innerText(),/학교·학년·반·번호 기억하기/);
 assert.match(await page.locator('#modal .student-login-remember').innerText(),/이름과 비밀번호는 저장하지 않아요/);
 await fill();
 await page.locator('#modal button[type=submit]').click();
 await page.locator('.student-shell').waitFor();
 assert.equal((await storage())[MEMORY_KEY],undefined);
 assert(!JSON.stringify(await storage()).includes('가온'));
 assert(!JSON.stringify(await storage()).includes('나만암호7'));
 const first=await page.evaluate(()=>window.loginRequests[0].args);
 assert.equal(first.p_name,'가온');
 assert.equal(first.p_school,'기억초등학교');
 assert.equal(first.p_no,1);
 await logout();
 // 2) 이름이 틀리면 같은 번호라도 다른 친구 화면이 열리지 않는다.
 await open();
 await fill({name:'나래'});
 await page.locator('#modal button[type=submit]').click();
 await page.locator('#student-login-error:not([hidden])').waitFor();
 assert.match(await page.locator('#student-login-error').innerText(),/이름이나 비밀번호가 맞지/);
 assert.equal(await page.locator('.student-shell').count(),0);
 assert.equal(await page.locator('#modal [name=password]').getAttribute('aria-invalid'),'true');
 // 3) 기억하기를 체크하고 로그인하면 학교·학년·반·번호만 남는다.
 await page.locator('#modal [name=rememberLogin]').check();
 assert.equal(await page.locator('#modal [name=rememberLogin]').isChecked(),true);
 await fill();
 await page.locator('#modal button[type=submit]').click();
 await page.locator('.student-shell').waitFor();
 const saved=JSON.parse((await storage())[MEMORY_KEY]);
 assert.deepEqual(saved,{schoolName:'기억초등학교',schoolCode:'',grade:'5',classGroup:'1',no:'1'});
 assert.equal(Object.hasOwn(saved,'name'),false);
 assert.equal(Object.hasOwn(saved,'password'),false);
 assert(!JSON.stringify(await storage()).includes('가온'));
 assert(!JSON.stringify(await storage()).includes('나만암호7'));
 await logout();
 // 4) 다음에 열면 학교·학년·반·번호가 채워지고 체크도 켜져 있으며, 이름은 여전히 비어 있다.
 await open();
 assert.equal(await page.locator('#modal [name=schoolName]').inputValue(),'기억초등학교');
 assert.equal(await page.locator('#modal [name=grade]').inputValue(),'5');
 assert.equal(await page.locator('#modal [name=classGroup]').inputValue(),'1');
 assert.equal(await page.locator('#modal [name=no]').inputValue(),'1');
 assert.equal(await page.locator('#modal [name=name]').inputValue(),'');
 assert.equal(await page.locator('#modal [name=password]').inputValue(),'');
 assert.equal(await page.locator('#modal [name=rememberLogin]').isChecked(),true);
 await page.locator('#modal [name=name]').fill('가온');
 await page.locator('#modal [name=password]').fill('나만암호7');
 await page.locator('#modal button[type=submit]').click();
 await page.locator('.student-shell').waitFor();
 await logout();
 // 5) 체크를 풀고 로그인하면 저장된 학교·학년·반·번호가 지워진다.
 await open();
 assert.equal(await page.locator('#modal [name=rememberLogin]').isChecked(),true);
 await page.locator('#modal [name=rememberLogin]').uncheck();
 await page.locator('#modal [name=name]').fill('가온');
 await page.locator('#modal [name=password]').fill('나만암호7');
 await page.locator('#modal button[type=submit]').click();
 await page.locator('.student-shell').waitFor();
 assert.equal((await storage())[MEMORY_KEY],undefined);
 assert.equal((await storage())['startoday-recent-school'],undefined);
 await logout();
 await open();
 assert.equal(await page.locator('#modal [name=schoolName]').inputValue(),'');
 assert.equal(await page.locator('#modal [name=grade]').inputValue(),'');
 assert.equal(await page.locator('#modal [name=no]').inputValue(),'');
 assert.equal(await page.locator('#modal [name=rememberLogin]').isChecked(),false);
 // 6) 모바일 폭: 이름 칸과 기억하기 줄이 넘치지 않고, 체크 표시가 테마 색을 따른다.
 for(const width of [320,390,414,768]){
  await page.setViewportSize({width,height:900});
  await page.waitForTimeout(80);
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth+1),false,`overflow ${width}`);
  const box=await page.locator('#modal .student-login-remember').boundingBox(),field=await page.locator('#modal [name=name]').boundingBox();
  assert(box&&box.x>=0&&box.x+box.width<=width+1,`remember row inside ${width}`);
  assert(field&&field.x>=0&&field.x+field.width<=width+1,`name field inside ${width}`);
  assert(box.height>=44,`remember hit target ${width}`);
  assert.equal(await page.locator('#modal [name=rememberLogin]').evaluate(e=>getComputedStyle(e).appearance),'none');
 }
 await page.locator('#modal [name=rememberLogin]').check();
 await page.screenshot({path:'/tmp/student-login-name-remember-390.png',fullPage:false});
 assert.deepEqual(errors,[]);
 assert.deepEqual(dialogs,[]);
 console.log('PASS: 이름 필수·이름 불일치 차단·이름/비밀번호 비저장·기억하기 저장(학교·학년·반·번호)·해제 시 삭제·모바일 폭');
}finally{await browser?.close();await new Promise(r=>server.close(r));}
