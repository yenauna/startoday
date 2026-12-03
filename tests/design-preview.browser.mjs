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
 try{res.setHeader('Content-Type',file.endsWith('.js')?'text/javascript':file.endsWith('.css')?'text/css':file.endsWith('.png')?'image/png':file.endsWith('.jpg')?'image/jpeg':file.endsWith('.webp')?'image/webp':file.endsWith('.svg')?'image/svg+xml':'text/html');res.end(readFileSync(file));}catch{res.writeHead(404).end();}
});
await new Promise(r=>server.listen(0,'127.0.0.1',r));
const base=`http://127.0.0.1:${server.address().port}`;
let browser;
try{
 browser=await chromium.launch({executablePath:process.env.CHROMIUM_EXECUTABLE_PATH||'/usr/bin/chromium',headless:true,args:['--no-sandbox']});
 const page=await browser.newPage({viewport:{width:1280,height:900}}),errors=[];
 page.on('pageerror',e=>errors.push(e.message));page.setDefaultTimeout(10000);
 await page.route(url=>!['127.0.0.1','localhost'].includes(url.hostname),r=>r.abort());
 await page.goto(base);await page.getByRole('button',{name:'가상 명단으로 먼저 살펴보기',exact:true}).click();
 await page.locator('.student[data-student-id]').first().waitFor();
 const before=await page.evaluate(()=>localStorage.getItem('startoday-demo-v1')?.length||0);

 // 넓은 PC 상단 인라인 메뉴에서 바로 연다.
 assert.equal(await page.locator('#header-menu [data-header-tab="디자인"]').isVisible(),true);
 await page.locator('#header-menu [data-header-tab="디자인"]').click();
 await page.locator('.design-preview').waitFor();
 assert.equal(decodeURIComponent(await page.evaluate(()=>location.hash)),'#디자인');
 assert.equal(await page.locator('#header-menu .header-menu-tab.active').getAttribute('data-header-tab'),'디자인');
 assert.equal(await page.locator('.design-preview').getAttribute('data-design-theme'),'clear');

 // 1안: 움직임 없는 맑은 하늘. 분홍·보라 빛무리 없이 흰·하늘색만.
 assert.equal(await page.locator('.design-sky[data-theme="clear"]').count(),1);
 assert.equal(await page.locator('.design-sky .design-glow').count(),0);
 assert.equal(await page.locator('.design-sky .design-star').count(),0);
 assert.equal(await page.locator('.design-sky').evaluate(e=>getComputedStyle(e).backgroundColor),'rgb(244, 248, 255)');
 assert.equal(await page.locator('.design-sky').evaluate(e=>getComputedStyle(e).animationName),'none');

 // 실제 대시보드 카드 class로 완료 3장·미완료 3장을 세운다.
 assert.equal(await page.locator('.design-card-grid .student[data-student-id]').count(),6);
 assert.equal(await page.locator('.design-card-grid .student:not(.unfinished)').count(),3);
 assert.equal(await page.locator('.design-card-grid .student.unfinished').count(),3);
 // 완료 카드는 금빛 테두리 + 별 뒤 후광(별빛 A+B), 미완료는 흰 테두리 핑크 유리.
 const done=await page.locator('.design-card-grid .student:not(.unfinished)').first().evaluate(e=>({border:getComputedStyle(e).borderColor,shadow:getComputedStyle(e).boxShadow,star:getComputedStyle(e.querySelector('.score-star'),'::before').backgroundImage,sparkle:getComputedStyle(e.querySelector('.score-star'),'::after').content}));
 assert.match(done.border,/246, 195, 68/);
 assert.match(done.shadow,/245, 158, 11|246, 195, 68/);
 assert.match(done.star,/gradient/);
 assert.notEqual(done.sparkle,'none');
 const pending=await page.locator('.design-card-grid .student.unfinished').first().evaluate(e=>({bg:getComputedStyle(e).backgroundImage,border:getComputedStyle(e).borderColor}));
 assert.match(pending.bg,/255, 224, 238|255, 196, 218|255, 184, 210/);
 assert.match(pending.border,/255, 255, 255/);

 // 카드를 눌러도 기록·저장이 바뀌지 않는다(모달·기록 없음).
 await page.locator('.design-card-grid .student').first().click();
 assert.equal(await page.locator('#modal').evaluate(e=>e.open),false);
 assert.equal(await page.evaluate(()=>localStorage.getItem('startoday-demo-v1')?.length||0),before);
 assert.equal(await page.locator('.design-card-grid .student').first().getAttribute('data-action'),null);

 // 2안: 로고 톤 밤하늘 + 잔별 반짝임.
 await page.locator('.dp-chip[data-design-theme="night"]').click();
 await page.waitForTimeout(150);
 assert.equal(await page.locator('.design-preview').getAttribute('data-design-theme'),'night');
 assert.equal(await page.locator('.dp-chip[data-design-theme="night"]').getAttribute('aria-pressed'),'true');
 assert.equal(await page.locator('.dp-chip[data-design-theme="clear"]').getAttribute('aria-pressed'),'false');
 assert.equal(await page.locator('.design-sky').evaluate(e=>getComputedStyle(e).backgroundColor),'rgb(21, 38, 66)');
 assert.equal(await page.locator('.design-sky .design-star').count(),38);
 const star=await page.locator('.design-sky .design-star').first().evaluate(e=>({name:getComputedStyle(e).animationName,duration:getComputedStyle(e).animationDuration,color:getComputedStyle(e).backgroundColor}));
 assert.equal(star.name,'design-twinkle');
 assert.equal(star.duration,'6s');
 // 밤하늘에서도 완료 카드는 밝은 유리, 미완료는 분홍 유리로 읽힌다.
 const nightDone=await page.locator('.design-card-grid .student:not(.unfinished)').first().evaluate(e=>getComputedStyle(e).backgroundImage);
 assert.match(nightDone,/255, 255, 255/);
 const nightText=await page.locator('.design-card-grid .student:not(.unfinished) .student-head strong').first().evaluate(e=>getComputedStyle(e).color);
 assert.equal(nightText,'rgb(28, 43, 66)');
 assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth+1),false);

 // 3안: 현재 빛무리 구조를 파란 계열로, 19~28초에 걸쳐 천천히 흐른다.
 await page.locator('.dp-chip[data-design-theme="blue"]').click();
 await page.waitForTimeout(150);
 assert.equal(await page.locator('.design-preview').getAttribute('data-design-theme'),'blue');
 assert.equal(await page.locator('.design-sky .design-glow').count(),9);
 const glow=await page.locator('.design-sky .design-glow.g1').evaluate(e=>({name:getComputedStyle(e).animationName,duration:parseFloat(getComputedStyle(e).animationDuration)}));
 assert.equal(glow.name,'design-drift-a');
 assert(glow.duration>=19,`slow drift ${glow.duration}s`);
 assert.equal(await page.locator('.design-sky').evaluate(e=>getComputedStyle(e).backgroundColor),'rgb(236, 244, 253)');

 // 탭을 나갔다 돌아와도 고른 시안이 남는다.
 await page.locator('#header-menu [data-header-tab="대시보드"]').click();
 await page.locator('.student[data-student-id]').first().waitFor();
 assert.equal(await page.locator('.design-sky').count(),0);
 await page.locator('#header-menu [data-header-tab="디자인"]').click();
 await page.locator('.design-preview').waitFor();
 assert.equal(await page.locator('.design-preview').getAttribute('data-design-theme'),'blue');

 // 8개 폭: 가로 넘침 없이 3단계 메뉴 어디서든 디자인 탭이 열린다.
 for(const width of [320,375,414,768,1024,1280,1440,1920]){
  await page.setViewportSize({width,height:900});await page.waitForTimeout(120);
  await page.evaluate(()=>scrollTo(0,0));
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth+1),false,`no overflow ${width}`);
  if(width<=760){
   assert.equal(await page.locator('.mobile-tabbar [data-mobile-tab="디자인"]').isVisible(),true,`mobile tab ${width}`);
   await page.locator('.mobile-tabbar [data-mobile-tab="디자인"]').click();
  }else if(width<1100){
   await page.locator('#navigation-toggle').click();
   assert.equal(await page.locator('#navigation-drawer [aria-label="디자인"]').count(),1,`drawer tab ${width}`);
   await page.locator('#navigation-drawer [aria-label="디자인"]').click();
  }else{
   assert.equal(await page.locator('#header-menu [data-header-tab="디자인"]').isVisible(),true,`inline tab ${width}`);
   await page.locator('#header-menu [data-header-tab="디자인"]').click();
  }
  await page.locator('.design-preview').waitFor();
  assert.equal(await page.locator('.design-preview').getAttribute('data-design-theme'),'blue',`kept theme ${width}`);
  const cols=await page.locator('.design-card-grid').evaluate(e=>getComputedStyle(e).gridTemplateColumns.split(' ').length);
  assert(cols>=1&&cols<=3,`card columns ${width}: ${cols}`);
 }
 // 모바일에서도 별 점수·할 일이 숨겨지지 않는다(카드 대비를 그대로 비교).
 await page.setViewportSize({width:390,height:900});await page.waitForTimeout(120);
 assert.notEqual(await page.locator('.design-card-grid .student .score').first().evaluate(e=>getComputedStyle(e).display),'none');
 assert.equal(await page.locator('.design-card-grid .student.unfinished .task').first().isVisible(),true);

 // 동작 줄이기: 세 시안 모두 애니메이션 없이 같은 배경을 보여 준다.
 const calm=await browser.newPage({viewport:{width:1280,height:900},reducedMotion:'reduce'});
 calm.on('pageerror',e=>errors.push(e.message));
 await calm.route(url=>!['127.0.0.1','localhost'].includes(url.hostname),r=>r.abort());
 await calm.goto(base);await calm.getByRole('button',{name:'가상 명단으로 먼저 살펴보기',exact:true}).click();
 await calm.locator('.student[data-student-id]').first().waitFor();
 await calm.evaluate(()=>{location.hash='#디자인';});await calm.locator('.design-preview').waitFor();
 await calm.locator('.dp-chip[data-design-theme="blue"]').click();await calm.waitForTimeout(120);
 assert.equal(await calm.locator('.design-sky .design-glow.g1').evaluate(e=>getComputedStyle(e).animationName),'none');
 await calm.locator('.dp-chip[data-design-theme="night"]').click();await calm.waitForTimeout(120);
 assert.equal(await calm.locator('.design-sky .design-star').first().evaluate(e=>getComputedStyle(e).animationName),'none');
 await calm.close();
 assert.deepEqual(errors,[]);
 console.log('PASS 임시 디자인 탭: 1안 고정 맑은 하늘·2안 밤하늘 잔별·3안 느린 파란 빛무리, 완료 금빛 별빛·미완료 분홍 유리 카드 6장, 320~1920 3단계 메뉴 진입·가로 넘침 없음, 동작 줄이기 정지, 기록·저장 무변경');
}finally{await browser?.close();await new Promise(r=>server.close(r));}
