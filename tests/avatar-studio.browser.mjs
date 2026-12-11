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
 try{res.setHeader('Content-Type',file.endsWith('.js')?'text/javascript':file.endsWith('.css')?'text/css':file.endsWith('.webp')?'image/webp':file.endsWith('.png')?'image/png':file.endsWith('.jpg')?'image/jpeg':file.endsWith('.svg')?'image/svg+xml':'text/html');res.end(readFileSync(file));}catch{res.writeHead(404).end();}
});
await new Promise(r=>server.listen(0,'127.0.0.1',r));
let browser;
try{
 browser=await chromium.launch({executablePath:process.env.CHROMIUM_EXECUTABLE_PATH||'/usr/bin/chromium',headless:true,args:['--no-sandbox']});
 const page=await browser.newPage({viewport:{width:1280,height:900}}),errors=[];page.on('pageerror',e=>errors.push(e.message));await page.route('https://cdn.jsdelivr.net/**',r=>r.abort());
 await page.goto(`http://127.0.0.1:${server.address().port}`);await page.getByRole('button',{name:'가상 명단으로 먼저 살펴보기',exact:true}).click();
 const seed=await page.evaluate(async()=>{const {store}=await import('/js/shared/state.js'),C=await import('/js/core.js');const s=store.db.students[0];await store.commit(C.teacherBalanceAdjustOps(store.db,s.id,100,'아바타 검증'));await (await import('/js/app.js')).navigate('설정');return {id:s.id,no:s.no,name:s.name};});
 // 학생 화면: 프로필 카드에 기본 별 마스코트와 옷장 진입점이 보인다.
 await page.evaluate(async id=>(await import('/js/tabs/student-view.js')).previewStudent(id),seed.id);
 await page.locator('.student-profile-card').waitFor();
 assert.equal(await page.locator('.student-profile-card .student-character-scene,.student-avatar-stage,.student-profile-image,.student-wardrobe-open').count(),4);
 assert.ok((await page.locator('.student-profile-card').innerText()).includes(`${seed.no}번 ${seed.name}`));
 assert.equal(await page.locator('.student-profile-card img').count(),1);
 // 상점에도 아바타 옷이 섞이지 않는다(shop_items만 판다).
 await page.getByRole('button',{name:'모으기',exact:true}).click();await page.getByRole('button',{name:'상점',exact:true}).click();
 assert.equal(await page.locator('.avatar-item,[data-avatar-id]').count(),0);
 await page.getByRole('button',{name:'교사 화면으로 돌아가기',exact:true}).click();
 // 교사 설정 > 아바타: 캐릭터·옷장·옷 가게를 여기서도 확인·꾸민다.
 await page.evaluate(async()=>(await import('/js/app.js')).navigate('설정'));
 await page.locator('[data-settings-tab="캐릭터"]').click();
 const studio=page.locator('.avatar-studio');
 assert.equal(await studio.locator('.student-character-scene').count(),1);
 assert.equal(await studio.locator('.avatar-studio-picker button').count()>=1,true);
 assert.equal(await studio.getByRole('button',{name:'내 옷장',exact:true}).count(),1);
 await studio.getByRole('button',{name:'옷 가게',exact:true}).click();
 await studio.getByRole('button',{name:'머리',exact:true}).click();
 const hair=studio.locator('[data-avatar-id=hair_1]');await hair.getByRole('button',{name:'구매',exact:true}).click();
 const dialog=page.locator('#modal');await dialog.waitFor();
 assert.match(await dialog.innerText(),/10포인트/);
 const slider=dialog.locator('[data-slide-action]');
 await slider.focus();await page.keyboard.press('Enter');
 await page.waitForFunction(()=>document.querySelector('[data-avatar-id=hair_1] button')?.textContent==='장착');
 await studio.locator('[data-avatar-id=hair_1]').getByRole('button',{name:'장착',exact:true}).click();
 await page.locator('.avatar-studio .student-character-scene [data-avatar-item=hair_1]').waitFor();
 const balance=await page.evaluate(async id=>{const {store}=await import('/js/shared/state.js');return (await import('/js/core.js')).studentBalance(store.db,id);},seed.id);
 assert.equal(balance,90);
 // 학생 화면으로 다시 가면 장착한 머리 레이어가 별 마스코트 위에 보인다.
 await page.evaluate(async id=>(await import('/js/tabs/student-view.js')).previewStudent(id),seed.id);
 await page.locator('.student-profile-card').waitFor();
 assert.equal(await page.locator('.student-character-scene,.student-avatar-stage').count(),2);
 assert.equal(await page.locator('.student-profile-card [data-avatar-item=hair_1]').count(),1);
 for(const width of [360,390,768,1280]){await page.setViewportSize({width,height:1000});assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth+1),false);}
 assert.deepEqual(errors,[]);console.log('PASS: student screen shows mascot and wardrobe entry, shop keeps class goods only, settings avatar studio owns the character/closet, buy via slide confirm spends once and equips, no overflow');
}finally{await browser?.close();await new Promise(r=>server.close(r));}
