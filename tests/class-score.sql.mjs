import {createRequire} from 'node:module';
import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
import * as C from '../js/core.js';
const require=createRequire(import.meta.url),{PGlite}=require(process.env.PGLITE_MODULE||'@electric-sql/pglite'),{pgcrypto}=require('@electric-sql/pglite/contrib/pgcrypto');
const pg=new PGlite({extensions:{pgcrypto}}),monday='2026-12-07',friday='2026-12-11',next='2026-12-14';
try{
 await pg.exec(`create role anon;create role authenticated;create schema auth;create table auth.users(id uuid primary key);create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;grant usage on schema auth to authenticated;grant execute on function auth.uid() to authenticated;`);
 const schema=readFileSync(new URL('../schema.sql',import.meta.url),'utf8');await pg.exec(schema);await pg.exec(schema);
 const owner=C.uid(),other=C.uid();await pg.query('insert into auth.users values($1),($2)',[owner,other]);
 const as=async(role,id='')=>{await pg.exec(`set role ${role}`);await pg.query("select set_config('request.jwt.claim.sub',$1,false)",[id]);};
 await as('authenticated',owner);const snapshot=async()=>(await pg.query('select public.startoday_snapshot() as data')).rows[0].data;let snap=await snapshot();const cid=snap.class_id;
 let d=C.initialDB();Object.assign(d.settings[0],{schoolCode:'CLASSSCORE001',schoolName:'학급점수학교',grade:5,classGroup:'1'});d.students=[{id:'s',no:1,name:'가온',password:'학생암호7',passwordChanged:true}];d.records=[{id:'personal',studentIds:['s'],date:monday,kind:'칭찬',areas:['학습'],text:'개인 기록',createdAt:'2026-12-07T00:00:00Z'}];
 d=C.applyOps(d,C.classScoreSettingsOps(d,{enabled:true,startScore:17,bands:C.DEFAULT_CLASS_SCORE_BANDS.map((b,i)=>({...b,rule:`규칙 ${i+1}`}))},monday));d.settings[0].classScore.applied={weekStart:monday,bandIndex:3,fromScore:14};
 const commit=async ops=>{snap=await snapshot();await pg.query('select public.startoday_commit($1,$2,$3::jsonb)',[cid,snap.revision,JSON.stringify(ops)]);};
 await commit(C.TABLES.flatMap(t=>d[t].map(data=>({table:t,id:data.id,data}))));
 const config=structuredClone(d.settings[0].classScore),invalid=[null,{}, {...config,enabled:'true'},{...config,startScore:17.1},{...config,startScore:'17'},{...config,bands:[]},{...config,bands:{}},{...config,bands:config.bands.map((b,i)=>i===0?{...b,rule:''}:b)},{...config,bands:config.bands.map((b,i)=>i===0?{...b,rule:'가'.repeat(81)}:b)},{...config,bands:config.bands.map((b,i)=>i===0?{...b,min:20}:b)},{...config,bands:config.bands.map((b,i)=>i===0?{...b,min:22,max:22}:b)},{...config,bands:config.bands.map((b,i)=>i===0?{...b,min:22}:b)},{...config,current:{...config.current,score:1.5}},{...config,current:{...config.current,weekStart:'2026-12-08'}},{...config,current:{...config.current,log:Array.from({length:51},()=>({at:C.now(),delta:1,memo:''}))}},{...config,current:{...config.current,log:[{at:'not-a-time',delta:1,memo:''}]}},{...config,current:{...config.current,log:[{at:C.now(),delta:0,memo:''}]}},{...config,current:{...config.current,log:[{at:C.now(),delta:1,memo:2}]}},{...config,applied:{weekStart:monday,bandIndex:8,fromScore:17}},{...config,pending:{weekStart:'2026-12-15',bandIndex:2,fromScore:17}},{...config,history:[{weekStart:monday,finalScore:17},{weekStart:monday,finalScore:18}]},{...config,history:Array.from({length:61},(_,i)=>({weekStart:C.addDays(monday,-7*i),finalScore:17}))}];
 const before=await snapshot();for(const classScore of invalid)await assert.rejects(commit([{table:'settings',id:'main',data:{...d.settings[0],classScore}}]),/INVALID_CLASS_SCORE/);assert.equal((await snapshot()).revision,before.revision);
 await assert.rejects(commit([{table:'settings',id:'main',data:{...d.settings[0],className:'롤백 확인'}},{table:'settings',id:'main',data:{...d.settings[0],classScore:invalid[2]}}]),/INVALID_CLASS_SCORE/);assert.equal((await snapshot()).data.settings[0].className,d.settings[0].className);
 d=C.applyOps(d,C.classScoreAdjustOps(d,1,'교사만 보는 사유',friday,'2026-12-11T06:00:00Z'));await commit([{table:'settings',id:'main',data:d.settings[0]}]);
 d=C.applyOps(d,C.classScoreConfirmOps(d,friday));await commit([{table:'settings',id:'main',data:d.settings[0]}]);assert.deepEqual((await snapshot()).data.settings[0].classScore.applied,config.applied);
 const pending=structuredClone(d.settings[0].classScore.pending);
 await pg.exec('reset role');
 for(const date of [friday,'2026-12-12','2026-12-13',next,'2026-12-21']){
  const payload=(await pg.query('select public.startoday_class_score_payload($1::jsonb,$2::date) as data',[JSON.stringify(d.settings[0]),date])).rows[0].data;
  assert.deepEqual(payload,C.classScoreStudentSnapshot(d.settings[0],date));assert(!JSON.stringify(payload).includes('교사만 보는 사유'));assert.equal(payload.current.log,undefined);assert.equal(payload.pending,undefined);assert.equal(payload.history,undefined);
 }
 await as('anon');const login=(await pg.query("select public.startoday_student_login('CLASSSCORE001','5','1',1,'학생암호7','가온') as data")).rows[0].data;assert.deepEqual(login.classScore,C.classScoreStudentSnapshot(d.settings[0]));assert(!JSON.stringify(login.classScore).includes('교사만 보는 사유'));
 await assert.rejects(pg.query('select public.startoday_commit($1,$2,$3::jsonb)',[cid,0,'[]']),/permission denied|AUTH_REQUIRED/);await assert.rejects(pg.query("update public.startoday_settings set data='{}'::jsonb where class_id=$1",[cid]),/permission denied/);await assert.rejects(pg.query('select public.startoday_class_score_payload($1::jsonb,$2::date)',[JSON.stringify(d.settings[0]),next]),/permission denied/);
 await as('authenticated',other);await assert.rejects(pg.query('select public.startoday_commit($1,$2,$3::jsonb)',[cid,0,'[]']),/FORBIDDEN/);
 await as('authenticated',owner);d=C.applyOps(d,C.classScoreRolloverOps(d,next));await commit([{table:'settings',id:'main',data:d.settings[0]}]);const rolled=(await snapshot()).data;assert.deepEqual(rolled.settings[0].classScore.applied,pending);assert.equal(rolled.settings[0].classScore.pending,null);assert.deepEqual(rolled.settings[0].classScore.current,{weekStart:next,score:17,log:[]});assert.equal(rolled.records.length,1);assert.equal(rolled.economy_tx.length,0);assert.equal(C.scores(rolled,'s','',next).total,1);
 const boot=(await pg.query('select public.startoday_boot_snapshot() as data')).rows[0].data;assert.deepEqual(boot.data.settings[0].classScore,rolled.settings[0].classScore);
 await pg.exec('reset role');await pg.exec(schema);await as('authenticated',owner);assert.deepEqual((await snapshot()).data.settings[0].classScore,rolled.settings[0].classScore);
 console.log('PASS 학급 점수 SQL: 형태/구간/보존 개수 검증·원자적 롤백·교사 격리·학생 읽기 전용/메모 비노출·금요일 예약/월요일 적용·개인 점수 불변·스키마 재실행');
}finally{await pg.close();}
