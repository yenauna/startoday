import {createRequire} from 'node:module';
import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
import * as C from '../js/core.js';
const require=createRequire(import.meta.url),{PGlite}=require(process.env.PGLITE_MODULE||'@electric-sql/pglite'),{pgcrypto}=require('@electric-sql/pglite/contrib/pgcrypto'),pg=new PGlite({extensions:{pgcrypto}});
try{
 await pg.exec(`create role anon;create role authenticated;create schema auth;create table auth.users(id uuid primary key);create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;grant usage on schema auth to authenticated;grant execute on function auth.uid() to authenticated;`);
 await pg.exec(readFileSync(new URL('../schema.sql',import.meta.url),'utf8'));
 const owner='00000000-0000-0000-0000-000000000001';await pg.query('insert into auth.users values($1)',[owner]);
 const as=async(teacher)=>{await pg.exec(teacher?'set role authenticated':'set role anon');await pg.query("select set_config('request.jwt.claim.sub',$1,false)",[teacher?owner:'']);};
 await as(true);const snap=async()=>(await pg.query('select public.startoday_snapshot() data')).rows[0].data;
 let snapshot=await snap();const cid=snapshot.class_id,d=C.initialDB();Object.assign(d.settings[0],{schoolName:'단위초등학교',schoolCode:'UNIT001',grade:5,classGroup:'1',defaultStudentPassword:'바람123'});d.students=[{id:'s',no:1,name:'가온',password:'우리반비밀7',passwordChanged:true}];d.records=[{id:'praise',studentIds:['s'],kind:'칭찬',areas:['학습'],date:C.today(),text:'학습 참여',createdAt:C.now()}];
 const commit=async ops=>{const s=await snap();await pg.query('select public.startoday_commit($1,$2,$3::jsonb)',[cid,s.revision,JSON.stringify(ops)]);};
 await commit(C.TABLES.flatMap(table=>d[table].map(data=>({table,id:data.id,data}))));
 for(const unit of ['콩','P']){
  await as(true);snapshot=await snap();const settings=C.withPointUnit(snapshot.data.settings[0],unit);await commit([{table:'settings',id:'main',data:settings}]);assert.equal((await snap()).data.settings[0].pointUnit,unit);
  await as(false);const student=(await pg.query("select public.startoday_student_login('UNIT001','5','1',1,'우리반비밀7','가온') data")).rows[0].data;assert.equal(student.economy.randomCoupon.pointUnit,unit);assert.equal(C.pointUnit(student.economy),unit);assert.equal(student.score.total,1);assert.equal(student.economy.balance,0);
 }
 console.log('PASS existing SQL unchanged: currency metadata roundtrip via teacher settings/student public price config; amounts and stars unchanged');
}catch(error){console.error(error.message);process.exitCode=1;}finally{await pg.close();}
