// Public RPC integration against the actual PostgreSQL engine, including replay and tenant isolation.
import {createRequire} from 'node:module';
import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
import * as C from '../js/core.js';
const require=createRequire(import.meta.url),{PGlite}=require(process.env.PGLITE_MODULE||'@electric-sql/pglite'),{pgcrypto}=require('@electric-sql/pglite/contrib/pgcrypto');
const pg=new PGlite({extensions:{pgcrypto}});
try{
 await pg.exec(`create role anon;create role authenticated;create role service_role bypassrls;create schema auth;create table auth.users(id uuid primary key);create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;grant usage on schema auth to authenticated;grant execute on function auth.uid() to authenticated;`);
 const schema=readFileSync(new URL('../schema.sql',import.meta.url),'utf8');await pg.exec(schema);await pg.exec(schema);
 const owner='00000000-0000-0000-0000-000000000001',other='00000000-0000-0000-0000-000000000002';await pg.query('insert into auth.users(id) values($1),($2)',[owner,other]);
 const as=async(role,id='')=>{await pg.exec(`set role ${role}`);await pg.query("select set_config('request.jwt.claim.sub',$1,false)",[id]);};
 await as('authenticated',owner);const snapshot=async()=>(await pg.query('select public.startoday_snapshot() as data')).rows[0].data;let snap=await snapshot();const cid=snap.class_id,d=C.initialDB();

 Object.assign(d.settings[0],{schoolName:'가상법전학교',schoolCode:'COUPON001',grade:5,classGroup:'1',defaultStudentPassword:'바람123',classConstitution:'제1편 우리 반 헌법\n모두에게 같은 권리가 있다.',randomCoupon:{enabled:true,title:'반짝 선물',price:7,openingMode:'capsule'},teacherName:'TEACHER_PRIVATE'});
 d.students=[{id:'s',no:1,name:'가온'},{id:'s2',no:2,name:'나래'}];d.records=[];
 const first=C.uid(),second=C.uid(),sold=C.uid(),unselected=C.uid(),group=C.uid();
 d.shop_items=[{id:first,name:'작은 선물',category:'쿠폰',price:10,stock:1,randomCouponEligible:true},{id:second,name:'큰 선물',category:'혜택',price:30,stock:null,randomCouponEligible:true},{id:sold,name:'품절',price:0,stock:0,randomCouponEligible:true},{id:unselected,name:'미선택',price:0,stock:null,randomCouponEligible:false},{id:group,name:'공동구매',price:100,stock:null,isGroupBuy:true,groupGoal:100,groupCollected:0,isFunded:false,isUsed:false,randomCouponEligible:true}];
 const commit=async ops=>{snap=await snapshot();await pg.query('select public.startoday_commit($1,$2,$3::jsonb)',[cid,snap.revision,JSON.stringify(ops)]);};
 await commit(C.TABLES.flatMap(t=>d[t].map(data=>({table:t,id:data.id,data}))));
 await pg.query("select public.startoday_economy_action($1,'s','adjust',null,100,'체험 지급')",[cid]);
 const setConfig=async patch=>{snap=await snapshot();await commit([{table:'settings',id:'main',data:{...snap.data.settings[0],...patch}}]);};
 for(const patch of [{classConstitution:''},{classConstitution:5},{randomCoupon:{enabled:true,title:'선물',price:1.2}},{randomCoupon:{enabled:'true',title:'선물',price:1}}])await assert.rejects(setConfig(patch),/INVALID_/);
 await as('anon');await assert.rejects(pg.query('select * from public.startoday_settings'),/permission denied/);await assert.rejects(pg.query('select public.startoday_random_coupon_mutate($1,$2,$3)',[cid,'s',C.uid()]),/permission denied/);
 await pg.query("select public.startoday_student_change_password('COUPON001','5','1',1,'바람123','별빛123','가온')");
 const student=async id=>(await pg.query("select public.startoday_shop_random('COUPON001','5','1',1,'별빛123',$1) as data",[id])).rows[0].data;
 const login=async()=>(await pg.query("select public.startoday_student_login('COUPON001','5','1',1,'별빛123','가온') as data")).rows[0].data;
 let payload=await login();assert.equal(payload.classConstitution,d.settings[0].classConstitution);assert(!JSON.stringify(payload).includes('TEACHER_PRIVATE'));assert.equal(payload.economy.randomCoupon.price,7);assert.equal(payload.economy.randomCoupon.openingMode,'capsule');
 await assert.rejects(pg.query("select public.startoday_shop_random('COUPON001','5','1',1,'잘못123',$1)",[C.uid()]),/AUTH_REQUIRED/);
 await as('authenticated',other);await snapshot();await assert.rejects(pg.query("select public.startoday_economy_action($1,'s','random',$2)",[cid,C.uid()]),/FORBIDDEN/);
 await as('authenticated',owner);
 // A seeded server stream proves the same 3:1 inverse weights without relying on a random pass/fail sample.
 await pg.exec("select setseed(.25)");const roll=Number((await pg.query('select random() as value')).rows[0].value);await pg.exec("select setseed(.25)");
 const ordered=[{id:first,p:.75},{id:second,p:.25}].sort((a,b)=>a.id.localeCompare(b.id));const expected=roll<ordered[0].p?ordered[0].id:ordered[1].id;
 await as('anon');const request=C.uid();let result=await student(request),tx=result.snapshot.economy.transactions.find(t=>t.id===request);assert.equal(tx.itemId,expected);assert.equal(tx.randomCoupon,true);assert.equal(tx.amount,-7);assert.equal(result.snapshot.economy.balance,93);assert.equal(tx.status,'보유');assert.equal(result.transactionId,request);
 result=await student(request);assert.equal(result.snapshot.economy.balance,93);assert.equal(result.snapshot.economy.transactions.filter(t=>t.id===request).length,1);
 // 랜덤 쿠폰으로 받은 선물은 학생·교사 모두 환불할 수 없다.
 await assert.rejects(pg.query("select public.startoday_shop_refund('COUPON001','5','1',1,'별빛123',$1)",[request]),/RANDOM_COUPON_NO_REFUND/);assert.equal((await login()).economy.balance,93);
 await as('authenticated',owner);snap=await snapshot();const previous=snap.data.economy_tx.length;
 await assert.rejects(pg.query("select public.startoday_economy_action($1,'s','random',$2,0)",[cid,C.uid()]),/REQUEST_CONFLICT/);
 const ownerResult=(await pg.query("select public.startoday_economy_action($1,'s','random',$2,7,'확인한 가격') as data",[cid,C.uid()])).rows[0].data;assert.equal(ownerResult.data.economy_tx.length,previous+1);assert.equal(C.studentBalance(ownerResult.data,'s'),86);
 await assert.rejects(pg.query("select public.startoday_economy_action($1,'s2','random',$2,7)",[cid,request]),/REQUEST_CONFLICT/);assert.equal(C.studentBalance((await snapshot()).data,'s'),86);
 // Remove every other candidate: exactly one final copy can be purchased, including concurrent requests.
 snap=await snapshot();await commit(snap.data.shop_items.map(item=>({table:'shop_items',id:item.id,data:{...item,isGroupBuy:false,randomCouponEligible:item.id===first,stock:item.id===first?1:item.stock}})));
 await as('anon');const parallel=await Promise.allSettled([student(C.uid()),student(C.uid())]);assert.equal(parallel.filter(r=>r.status==='fulfilled').length,1);assert.match(parallel.find(r=>r.status==='rejected').reason.message,/RANDOM_COUPON_UNAVAILABLE/);payload=await login();assert.equal(payload.economy.balance,79);assert.equal(payload.economy.items.find(i=>i.id===first).stock,0);
 await as('authenticated',owner);await setConfig({randomCoupon:{enabled:false,title:'닫힘',price:7}});await as('anon');await assert.rejects(student(C.uid()),/RANDOM_COUPON_UNAVAILABLE/);
 await as('authenticated',owner);await setConfig({randomCoupon:{enabled:true,title:'큰 가격',price:1000}});await as('anon');await assert.rejects(student(C.uid()),/INSUFFICIENT_BALANCE/);
 await as('authenticated',owner);snap=await snapshot();await commit([{table:'shop_items',id:first,data:{...snap.data.shop_items.find(i=>i.id===first),stock:1,price:0,randomCouponEligible:true}}]);await setConfig({randomCoupon:{enabled:true,title:'무료',price:0}});
 await as('anon');result=await student(C.uid());assert.equal(result.snapshot.economy.balance,79);assert.equal(result.snapshot.economy.transactions.at(-1).amount,0);
 await as('authenticated',owner);await setConfig({randomCoupon:{enabled:true,title:'선물 상자',price:0,openingMode:'box'}});assert.equal((await snapshot()).data.settings[0].randomCoupon.openingMode,'box');await as('anon');assert.equal((await login()).economy.randomCoupon.openingMode,'box');
 await as('authenticated',owner);await setConfig({classConstitution:'제1편 바뀐 약속\n학생에게 즉시 공개'});await as('anon');assert.equal((await login()).classConstitution,'제1편 바뀐 약속\n학생에게 즉시 공개');
 console.log('PASS 헌법 공개 본문 동기화·설정 검증·교사 격리, 랜덤 쿠폰 역수 확률·서버 가격·원장/재고 원자성·재시도·랜덤 쿠폰 환불 거절·품절 경합·무료/잔액/권한');
}finally{await pg.close();}
