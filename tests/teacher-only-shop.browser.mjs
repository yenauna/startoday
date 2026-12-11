import assert from 'node:assert/strict';
import http from 'node:http';
import {readFileSync, mkdirSync} from 'node:fs';
import {createRequire} from 'node:module';
import {fileURLToPath} from 'node:url';
import path from 'node:path';
import {teacherNavigate} from './teacher-navigation.js';
import {auditControls} from './control-audit.js';

const {chromium}=createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE||'playwright');
const root=path.resolve(fileURLToPath(new URL('..',import.meta.url)));
const widths=[320,360,375,412,414,768,1024,1280,1440,1920];
const shots=process.env.TEACHER_ONLY_SHOTS;
if(shots)mkdirSync(shots,{recursive:true});
const server=http.createServer((request,response)=>{
 const pathname=new URL(request.url,'http://localhost').pathname;
 if(pathname==='/config.js'){response.setHeader('Content-Type','text/javascript');response.end('window.STARTODAY_CONFIG={};');return;}
 const file=path.resolve(root,'.'+(pathname==='/'?'/index.html':pathname));
 if(!file.startsWith(root+path.sep)){response.writeHead(403).end();return;}
 try{response.setHeader('Content-Type',file.endsWith('.js')?'text/javascript':file.endsWith('.css')?'text/css':file.endsWith('.svg')?'image/svg+xml':file.endsWith('.jpg')?'image/jpeg':'text/html');response.end(readFileSync(file));}catch{response.writeHead(404).end();}
});
await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
let browser;
try{
 browser=await chromium.launch({executablePath:process.env.CHROMIUM_EXECUTABLE_PATH||'/usr/bin/chromium',headless:true,args:['--no-sandbox']});
 const page=await browser.newPage({viewport:{width:1280,height:1000},reducedMotion:'reduce'}),errors=[];
 page.setDefaultTimeout(20000);page.on('pageerror',error=>errors.push(error.message));page.on('dialog',dialog=>dialog.accept());
 const url=`http://127.0.0.1:${server.address().port}`;
 async function responsive(label,check=async()=>{}){
  for(const width of widths){
   await page.setViewportSize({width,height:1000});
   await check();
   const layout=await page.evaluate(()=>{
    const dialog=document.querySelector('#modal[open]');
    return {page:document.documentElement.scrollWidth>innerWidth+1,dialog:dialog?dialog.scrollWidth>dialog.clientWidth+1:false};
   });
   assert.deepEqual(layout,{page:false,dialog:false},`${label} ${width}px overflow`);
   assert.deepEqual(await page.evaluate(auditControls),[],`${label} ${width}px controls`);
   if(shots&&[375,768,1440].includes(width))await page.screenshot({path:path.join(shots,`${label}-${width}.png`),fullPage:true});
  }
 }
 await page.goto(url);
 await page.locator('.demo-login-entry').click();await page.locator('.student-detail-open').first().waitFor();
 await page.evaluate(async()=>{
  const C=await import('/js/core.js'),{store,state}=await import('/js/shared/state.js');let d=C.initialDB();
  d.students=[{id:'s0',no:1,name:'가온',password:'학생암호7',passwordChanged:true},{id:'s1',no:2,name:'나래',password:'다른암호7',passwordChanged:true}];
  Object.assign(d.settings[0],{schoolName:'가상물품학교',grade:5,classGroup:'1',randomCoupon:{enabled:true,title:'별빛 선물',price:2}});
  d.shop_items=[{id:C.uid(),name:'일반 판매 쿠폰',category:'일반 쿠폰',price:5,stock:null,randomCouponEligible:false}];
  d=C.applyOps(d,C.teacherBalanceAdjustOps(d,'s0',50));store.db=d;localStorage.setItem('startoday-demo-v1',JSON.stringify(d));state.selected=[];
  (await import('/js/app.js')).render();
 });
 await teacherNavigate(page,'살림');await page.getByRole('button',{name:'상점 관리',exact:true}).click();
 await page.getByRole('button',{name:'물품 등록',exact:true}).click();
 await page.locator('#modal [name=name]').fill('응급처치권');await page.locator('#modal [name=category]').fill('전용 쿠폰');await page.locator('#modal [name=price]').fill('0');
 const privateField=page.locator('#modal [name=teacherOnly]'),groupField=page.locator('#modal [name=isGroupBuy]'),randomField=page.locator('#modal [name=randomCouponEligible]');
 await randomField.check();await groupField.check();assert.equal(await randomField.isChecked(),false);assert.equal(await randomField.isDisabled(),true);
 await privateField.check();assert.equal(await groupField.isChecked(),false);assert.equal(await groupField.isDisabled(),true);assert.equal(await randomField.isDisabled(),true);assert.equal(await page.locator('#modal [name=price]').getAttribute('min'),'0');
 await privateField.uncheck();assert.equal(await groupField.isDisabled(),false);assert.equal(await randomField.isDisabled(),false);
 await randomField.check();await privateField.focus();await page.keyboard.press('Space');assert.equal(await privateField.isChecked(),true);assert.equal(await randomField.isChecked(),false);
 await page.locator('#modal [name=stock]').fill('2');
 await responsive('teacher-item-form',async()=>{assert.equal(await privateField.isChecked(),true);assert.equal(await randomField.isDisabled(),true);});
 await page.locator('#modal button[type=submit]').click();await page.locator('#modal').waitFor({state:'hidden'});
 const itemId=await page.evaluate(async()=>{const {store}=await import('/js/shared/state.js');const item=store.db.shop_items.find(i=>i.name==='응급처치권');if(!item?.teacherOnly||item.randomCouponEligible||item.isGroupBuy||item.price!==0||item.stock!==2)throw Error('지급 전용 저장 계약');return item.id;});
 const card=page.locator('.economy-item').filter({has:page.getByRole('heading',{name:'응급처치권',exact:true})});
 assert.equal(await card.locator('.badge').filter({hasText:'지급 전용'}).count(),1);assert.equal(await card.locator('[data-random-candidate]').isDisabled(),true);assert.equal(await page.locator('.random-coupon-odds').count(),0);
 await card.getByRole('button',{name:'수정',exact:true}).click();assert.equal(await privateField.isChecked(),true);assert.equal(await groupField.isDisabled(),true);
 await page.locator('#modal [name=description]').fill('선생님이 직접 지급하는 쿠폰');await page.locator('#modal button[type=submit]').click();await page.locator('#modal').waitFor({state:'hidden'});
 await page.getByRole('button',{name:'자산 관리',exact:true}).click();await page.locator('[data-economy-student="s0"]').getByRole('button',{name:'물건',exact:true}).click();
 assert.equal(await page.locator('#modal .economy-managed-item').filter({hasText:'응급처치권'}).locator('.badge').innerText(),'지급 전용');
 await responsive('teacher-gift-manager');
 await page.getByRole('button',{name:'응급처치권 선물',exact:true}).click();
 await page.waitForFunction(async id=>(await import('/js/shared/state.js')).store.db.economy_tx.some(t=>t.type==='선물'&&t.itemId===id),itemId);
 const giftId=await page.evaluate(async id=>{const C=await import('/js/core.js'),{store}=await import('/js/shared/state.js');if(C.studentBalance(store.db,'s0')!==50||store.db.shop_items.find(i=>i.id===id).stock!==1)throw Error('선물 잔액·재고');return store.db.economy_tx.find(t=>t.itemId===id).id;},itemId);
 await page.evaluate(async()=>(await import('/js/tabs/student-view.js')).previewStudent('s0'));await page.locator('.student-shell').waitFor();
 await page.getByRole('button',{name:'모으기',exact:true}).click();await page.getByRole('button',{name:'상점',exact:true}).click();
 async function hiddenInShop(){
  assert.equal(await page.locator('.economy-item').filter({hasText:'응급처치권'}).count(),0);
  assert.equal(await page.getByRole('button',{name:'전용 쿠폰',exact:true}).count(),0);
  assert.equal(await page.getByRole('button',{name:'랜덤 쿠폰 구매하기',exact:true}).count(),0);
 }
 await responsive('preview-shop',hiddenInShop);
 await page.getByRole('button',{name:'내 자산',exact:true}).click();
 assert.equal(await page.locator('.economy-item').filter({hasText:'응급처치권'}).count(),1);assert((await page.locator('.economy-item').innerText()).includes('전용 쿠폰'));
 await responsive('preview-holdings');await page.getByRole('button',{name:'사용하기',exact:true}).click();
 await page.waitForFunction(async id=>(await import('/js/shared/state.js')).store.db.economy_tx.find(t=>t.id===id)?.status==='사용완료',giftId);
 const fixture=await page.evaluate(async()=>structuredClone((await import('/js/shared/state.js')).store.db));
 assert.equal(await page.getByRole('button',{name:'사용하기',exact:true}).count(),0);

 // 별도 학생 세션은 전체 교사 DB 없이 학생 응답과 거래 RPC만 사용한다.
 const remote=await browser.newPage({viewport:{width:375,height:1000},reducedMotion:'reduce'});remote.setDefaultTimeout(20000);remote.on('pageerror',error=>errors.push(error.message));remote.on('dialog',dialog=>dialog.accept());
 await remote.goto(url);await remote.locator('.demo-login-entry').waitFor();
 await remote.evaluate(async fixture=>{
  const C=await import('/js/core.js'),{store}=await import('/js/shared/state.js'),view=await import('/js/tabs/student-view.js');let d=C.applyOps(fixture,C.teacherGiftOps(fixture,'s0',fixture.shop_items.find(i=>i.teacherOnly).id));
  const snapshot=()=>({...view.studentSnapshot(d,d.students[0]),mustChangePassword:false});store.mode='none';store.db=null;store.signalChange=()=>{};
  store.client={rpc:async(method,args)=>{
   if(args.p_password!=='학생암호7')return {data:null};
   if(method==='startoday_student_login')return {data:snapshot()};
   if(method!=='startoday_shop_use')throw Error('예상하지 못한 거래 요청');
   d=C.applyOps(d,C.shopUseOps(d,'s0',args.p_tx_id));return {data:{classId:'student-class',revision:2,snapshot:snapshot()}};
  }};
  window.privateItem=d.shop_items.find(i=>i.teacherOnly);view.studentLoginDialog();
 },fixture);
 for(const [name,value] of [['schoolName','가상물품학교'],['grade','5'],['classGroup','1'],['no','1'],['name','가온'],['password','학생암호7']])await remote.locator(`#modal [name=${name}]`).fill(value);
 await remote.locator('#modal button[type=submit]').click();await remote.locator('.student-shell').waitFor();
 assert.equal(await remote.evaluate(async()=>(await import('/js/shared/state.js')).store.db),null);
 await remote.getByRole('button',{name:'모으기',exact:true}).click();await remote.getByRole('button',{name:'상점',exact:true}).click();
 assert.equal(await remote.locator('.economy-item').filter({hasText:'응급처치권'}).count(),0);
 await remote.evaluate(async()=>{const {state}=await import('/js/shared/state.js');state.studentSnapshot.economy.items.push({...window.privateItem,stock:2,randomCouponEligible:true});(await import('/js/app.js')).render();});
 assert.equal(await remote.locator('.economy-item').filter({hasText:'응급처치권'}).count(),0);assert.equal(await remote.getByRole('button',{name:'전용 쿠폰',exact:true}).count(),0);assert.equal(await remote.getByRole('button',{name:'랜덤 쿠폰 구매하기',exact:true}).count(),0);
 await remote.getByRole('button',{name:'내 자산',exact:true}).click();const holding=remote.locator('.economy-item').filter({hasText:'응급처치권'});assert.equal(await holding.count(),1);assert((await holding.innerText()).includes('전용 쿠폰'));
 await holding.getByRole('button',{name:'사용하기',exact:true}).click();await remote.waitForFunction(async()=>(await import('/js/shared/state.js')).state.studentSnapshot.economy.transactions.filter(t=>t.itemName==='응급처치권'&&t.status==='보유').length===0);
 assert.equal(await remote.evaluate(async()=>(await import('/js/shared/state.js')).state.studentSnapshot.economy.balance),50);assert.equal(await remote.evaluate(async()=>(await import('/js/shared/state.js')).store.db),null);
 assert.deepEqual(errors,[]);
 console.log('PASS 지급 전용: 폼·키보드·상호 배타 선택·저장·수정·교사 선물, 학생 미리보기와 독립 학생 로그인·보관함 사용, 10개 폭/컨트롤 규격');
}finally{await browser?.close();server.closeAllConnections();await new Promise(resolve=>server.close(resolve));}
