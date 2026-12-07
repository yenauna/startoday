import {createRequire} from 'node:module';
import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
import * as C from '../js/core.js';
const require=createRequire(import.meta.url),{PGlite}=require(process.env.PGLITE_MODULE||'@electric-sql/pglite'),{pgcrypto}=require('@electric-sql/pglite/contrib/pgcrypto');
const pg=new PGlite({extensions:{pgcrypto}});
try{
 await pg.exec(`create role anon;create role authenticated;create schema auth;create table auth.users(id uuid primary key);create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;grant usage on schema auth to authenticated;grant execute on function auth.uid() to authenticated;`);
 const schema=readFileSync(new URL('../schema.sql',import.meta.url),'utf8');await pg.exec(schema);await pg.exec(schema);
 const owner=C.uid(),other=C.uid(),hidden='10000000-0000-4000-8000-000000000001',first='10000000-0000-4000-8000-000000000002',second='10000000-0000-4000-8000-000000000003';await pg.query('insert into auth.users(id) values($1),($2)',[owner,other]);
 const as=async(role,id='')=>{await pg.exec(`set role ${role}`);await pg.query("select set_config('request.jwt.claim.sub',$1,false)",[id]);};
 await as('authenticated',owner);const snapshot=async()=>(await pg.query('select public.startoday_snapshot() as data')).rows[0].data;let snap=await snapshot();const cid=snap.class_id,d=C.initialDB();
 Object.assign(d.settings[0],{schoolCode:'TEACHERONLY001',schoolName:'물품확인학교',grade:5,classGroup:'1',defaultStudentPassword:'시작123',randomCoupon:{enabled:true,title:'랜덤 쿠폰',price:2}});
 d.students=[{id:'s',no:1,name:'가온',password:'학생암호7',passwordChanged:true},{id:'peer',no:2,name:'나래',password:'다른암호7',passwordChanged:true}];d.records=[];d.shop_items=[{id:hidden,name:'응급처치권',category:'지급 전용 분류',price:0,stock:2,teacherOnly:true,randomCouponEligible:true},{id:first,name:'일반 쿠폰',category:'쿠폰',price:1,stock:null,randomCouponEligible:false},{id:second,name:'다른 쿠폰',category:'쿠폰',price:3,stock:null,teacherOnly:false,randomCouponEligible:false}];
 const commit=async ops=>{snap=await snapshot();await pg.query('select public.startoday_commit($1,$2,$3::jsonb)',[cid,snap.revision,JSON.stringify(ops)]);};
 const edit=async(id,patch)=>{const item=(await snapshot()).data.shop_items.find(i=>i.id===id);await commit([{table:'shop_items',id,data:{...item,...patch}}]);};
 const ownerAct=async(action,target=null,amount=0)=>(await pg.query("select public.startoday_economy_action($1,'s',$2,$3,$4) as data",[cid,action,target,amount])).rows[0].data;
 const login=async(no=1)=>(await pg.query("select public.startoday_student_login('TEACHERONLY001','5','1',$1,$2,$3) as data",[no,no===1?'학생암호7':'다른암호7',no===1?'가온':'나래'])).rows[0].data;
 const studentAct=async(action,target,no=1)=>(await pg.query(`select public.startoday_shop_${action}('TEACHERONLY001','5','1',$1,$2,$3) as data`,[no,no===1?'학생암호7':'다른암호7',target])).rows[0].data;
 const random=async(id=C.uid())=>(await pg.query("select public.startoday_shop_random('TEACHERONLY001','5','1',1,'학생암호7',$1,2) as data",[id])).rows[0].data;
 await commit(C.TABLES.flatMap(table=>d[table].map(data=>({table,id:data.id,data}))));await ownerAct('adjust',null,100);
 for(const teacherOnly of [null,'true','false',0,1,{},[]])await assert.rejects(edit(hidden,{teacherOnly}),/INVALID_TEACHER_ONLY/);
 await assert.rejects(edit(hidden,{isGroupBuy:true,price:10,groupGoal:10,stock:null}),/INVALID_GROUP_BUY/);
 const before=await snapshot();
 await as('anon');let payload=await login();assert.deepEqual(new Set(payload.economy.items.map(i=>i.id)),new Set([first,second]));assert(!JSON.stringify(payload).includes('응급처치권'));assert(!JSON.stringify(payload).includes('지급 전용 분류'));
 await assert.rejects(studentAct('buy',hidden),/ITEM_UNAVAILABLE/);await assert.rejects(random(),/RANDOM_COUPON_UNAVAILABLE/);await assert.rejects(pg.query('select * from public.startoday_shop_items'),/permission denied/);
 await as('authenticated',owner);snap=await snapshot();assert.equal(snap.revision,before.revision);assert.deepEqual(snap.data.economy_tx,before.data.economy_tx);assert.equal(snap.data.shop_items.find(i=>i.id===hidden).stock,2);
 await as('authenticated',other);await assert.rejects(ownerAct('gift',hidden),/FORBIDDEN/);
 await as('authenticated',owner);const gift=await ownerAct('gift',hidden),giftId=gift.transactionId;assert(giftId);assert.equal(gift.data.shop_items.find(i=>i.id===hidden).stock,1);assert.equal(C.studentBalance(gift.data,'s'),100);assert.equal(gift.data.shop_items.find(i=>i.id===hidden).teacherOnly,true);
 await as('anon');payload=await login();assert(!payload.economy.items.some(i=>i.id===hidden));const holding=payload.economy.transactions.find(t=>t.id===giftId);assert.equal(holding.type,'선물');assert.equal(holding.amount,0);assert.equal(holding.itemName,'응급처치권');assert.equal(holding.itemCategory,'지급 전용 분류');assert.equal((await login(2)).economy.transactions.length,0);
 await assert.rejects(studentAct('use',giftId,2),/INVALID_HOLDING/);await assert.rejects(studentAct('refund',giftId),/INVALID_HOLDING/);payload=(await studentAct('use',giftId)).snapshot;assert.equal(payload.economy.balance,100);assert.equal(payload.economy.transactions.find(t=>t.id===giftId).status,'사용완료');assert.equal(payload.economy.transactions.find(t=>t.type==='사용').itemName,'응급처치권');await assert.rejects(studentAct('use',giftId),/INVALID_HOLDING/);

 // 숨긴 0원 후보를 합계와 추첨 반복 양쪽에서 제외하는지 결정적 난수로 검사한다.
 await as('authenticated',owner);await edit(first,{randomCouponEligible:true});await edit(second,{randomCouponEligible:true});let seed,roll;
 for(const value of [.1,.2,.3,.4,.5,.6,.7,.8,.9]){await pg.query('select setseed($1)',[value]);const valueRoll=Number((await pg.query('select random() as value')).rows[0].value);if(valueRoll>.5&&valueRoll<.7){seed=value;roll=valueRoll;break;}}
 assert(seed!==undefined);assert(roll<.75);await pg.query('select setseed($1)',[seed]);await as('anon');const draw=await random(),drawTx=draw.snapshot.economy.transactions.find(t=>t.id===draw.transactionId);assert.equal(drawTx.itemId,first);assert.equal(drawTx.amount,-2);assert.equal(draw.snapshot.economy.balance,98);
 await as('authenticated',owner);assert.equal((await snapshot()).data.shop_items.find(i=>i.id===hidden).stock,1);
 await edit(hidden,{teacherOnly:false,randomCouponEligible:false});await as('anon');payload=(await studentAct('buy',hidden)).snapshot;assert(payload.economy.items.some(i=>i.id===hidden));const purchase=payload.economy.transactions.find(t=>t.type==='구매'&&t.itemId===hidden);assert.equal(purchase.amount,0);
 await as('authenticated',owner);await edit(hidden,{teacherOnly:true});await as('anon');await assert.rejects(studentAct('buy',hidden),/ITEM_UNAVAILABLE/);payload=(await studentAct('use',purchase.id)).snapshot;assert.equal(payload.economy.transactions.find(t=>t.id===purchase.id).status,'사용완료');assert.equal(payload.economy.balance,98);

 // 저장 우회로 만들어진 예전 혼합 데이터도 공동구매로 결제할 수 없다.
 await as('authenticated',owner);const clean=(await snapshot()).data.shop_items.find(i=>i.id===hidden);await pg.exec('reset role');await pg.query('update public.startoday_shop_items set data=$1::jsonb where class_id=$2 and id=$3',[JSON.stringify({...clean,isGroupBuy:true,price:10,stock:null,groupGoal:10,groupCollected:0,isFunded:false,isUsed:false}),cid,hidden]);await as('authenticated',owner);await assert.rejects(ownerAct('fund',hidden,1),/INVALID_GROUP_BUY/);
 await pg.exec('reset role');await pg.query('update public.startoday_shop_items set data=$1::jsonb where class_id=$2 and id=$3',[JSON.stringify(clean),cid,hidden]);await pg.exec(schema);await as('authenticated',owner);assert.equal((await snapshot()).data.shop_items.find(i=>i.id===hidden).teacherOnly,true);
 console.log('PASS 지급 전용 SQL: 선택 불리언 검증/재실행, 학생 목록·직접 구매·랜덤 제외, 교사 선물·보관함 이름/분류·사용, 원자적 차단·권한·공동구매 우회 방지');
}finally{await pg.close();}
