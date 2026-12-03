// 테스트용 '자료 모두 지우기' — 실제 PostgreSQL(pglite)에서 startoday_reset_class를 검증한다.
import {createRequire} from 'node:module';
import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
import * as C from '../js/core.js';
const require=createRequire(import.meta.url),{PGlite}=require(process.env.PGLITE_MODULE||'@electric-sql/pglite'),{pgcrypto}=require('@electric-sql/pglite/contrib/pgcrypto'),pg=new PGlite({extensions:{pgcrypto}});
try{
 await pg.exec(`create role anon;create role authenticated;create schema auth;create table auth.users(id uuid primary key);create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;grant usage on schema auth to authenticated;grant execute on function auth.uid() to authenticated;`);
 const schema=readFileSync(new URL('../schema.sql',import.meta.url),'utf8');await pg.exec(schema);await pg.exec(schema);
 const owner='00000000-0000-0000-0000-000000000101',other='00000000-0000-0000-0000-000000000102';
 await pg.query('insert into auth.users(id) values($1),($2)',[owner,other]);
 const as=async(role,id='')=>{await pg.exec(`set role ${role}`);await pg.query("select set_config('request.jwt.claim.sub',$1,false)",[id]);};
 await as('authenticated',owner);
 const snapshot=async()=>(await pg.query('select public.startoday_snapshot() as data')).rows[0].data;
 let snap=await snapshot();const cid=snap.class_id,now=new Date().toISOString();
 // 22개 기본 표를 채운다.
 const d=C.initialDB();
 d.students=[{id:'s1',no:1,name:'가상학생'},{id:'s2',no:2,name:'다른학생'}];
 d.records=[{id:'r1',date:'2026-12-01',kind:'칭찬',studentIds:['s1'],text:'기록',areas:['생활']}];
 d.assignments=[{id:'a1',title:'과제',date:'2026-12-01',repeat:{type:'none'},target:'all',statArea:'과제'}];
 d.assignmentStates=[{id:'a1:2026-12-01:s1',assignmentId:'a1',date:'2026-12-01',studentId:'s1',status:'완료',stamps:1}];
 d.routines=[{id:'rou1',title:'루틴',target:'all',sortOrder:0}];
 d.routineStates=[{id:'rou1:2026-12-01:s1',routineId:'rou1',date:'2026-12-01',studentId:'s1',status:'완료'}];
 d.attendance=[{id:'at1',date:'2026-12-01',studentId:'s1',excluded:true}];
 d.events=[{id:'ev1',date:'2026-12-01',title:'행사'}];
 d.incidents=[{id:'in1',title:'사건',date:'2026-12-01',studentIds:['s1']}];
 d.timetables=[{id:'tt1',date:'2026-12-01',period:1,subjectCode:'수학'}];
 d.surveys=[{id:'sv1',title:'설문',status:'closed'}];
 d.survey_responses=[{id:'sr1',surveyId:'sv1',studentId:'s1',placements:[],submittedAt:now}];
 d.notices=[{id:'notice:2026-12-01',date:'2026-12-01',lifeText:'알림',extraMemo:'',renderedText:'알림',updatedAt:now,todayItems:[],futureItems:[]}];
 d.job_posts=[{id:'jp1',title:'알바',date:'2026-12-01',pay:1,status:'open'}];
 d.job_applications=[{id:'ja1',postId:'jp1',studentId:'s1',status:'pending'}];
 d.shop_items=[{id:'11111111-1111-4111-8111-111111111111',name:'상품',price:1,stock:1}];
 d.economy_tx=[{id:'22222222-2222-4222-8222-222222222222',studentId:'s1',type:'지급',amount:10,createdAt:now}];
 await pg.query('select public.startoday_commit($1,$2,$3::jsonb)',[cid,snap.revision,JSON.stringify(C.TABLES.flatMap(t=>d[t].map(data=>({table:t,id:data.id,data}))))]);
 await pg.query('select public.startoday_backup($1)',[cid]);
 const kept=async()=>Object.fromEntries(await Promise.all(['settings','areas','subject_rules'].map(async t=>[t,(await pg.query(`select count(*)::int as n from public."startoday_${t}" where class_id=$1`,[cid])).rows[0].n])));
 const before=await kept();
 assert.equal(before.settings,1);assert.equal(before.areas,6);assert(before.subject_rules>0);
 // 자식 표(학생 참조)와 별도 RPC 표를 직접 채운다. superuser라 RLS를 지나간다.
 await pg.exec('reset role');
 const q=(sql,...args)=>pg.query(sql,args);
 await q(`insert into public.startoday_bank_deposits(id,class_id,owner_id,student_id,principal,weeks,rate_percent,interest,paid_interest,matures_at,status) values('33333333-3333-4333-8333-333333333333',$1,$2,'s1',10,2,0,0,0,now()+interval '14 day','active')`,cid,owner);
 await q(`insert into public.startoday_stock_holdings(class_id,owner_id,student_id,symbol,shares,avg_price_krw,total_buy_points) values($1,$2,'s1','AAPL',1,1,1)`,cid,owner);
 await q(`insert into public.startoday_stock_orders(id,class_id,owner_id,student_id,symbol,side,price_krw,shares,amount_points,krw_per_point,settle_at,status) values('44444444-4444-4444-8444-444444444444',$1,$2,'s1','AAPL','buy',100,1,100,100,now(),'pending')`,cid,owner);
 await q(`insert into public.startoday_meeting_officers(class_id,owner_id,chair_ids,vice_chair_ids) values($1,$2,'["s1"]'::jsonb,'[]'::jsonb)`,cid,owner);
 await q(`insert into public.startoday_meeting_topics(id,class_id,owner_id,proposer_id,title,kind,options,max_choices,status) values('55555555-5555-4555-8555-555555555555',$1,$2,'s1','안건','yesno','["찬성","반대"]'::jsonb,1,'closed')`,cid,owner);
 await q(`insert into public.startoday_meeting_ballots(topic_id,student_id,class_id,owner_id,choices) values('55555555-5555-4555-8555-555555555555','s1',$1,$2,'["찬성"]'::jsonb)`,cid,owner);
 await q(`insert into public.startoday_meeting_minutes(id,class_id,owner_id,data) values('66666666-6666-4666-8666-666666666666',$1,$2,'{}'::jsonb)`,cid,owner);
 await q(`insert into public.startoday_praise_requests(id,class_id,owner_id,student_id,target_id,request_date,areas,body,status) values('77777777-7777-4777-8777-777777777777',$1,$2,'s1','s2','2026-12-01','[]'::jsonb,'칭찬','pending')`,cid,owner);
 await q(`insert into public.startoday_student_reports(id,class_id,owner_id,student_id,target_id,report_date,body,status) values('88888888-8888-4888-8888-888888888888',$1,$2,'s1',null,'2026-12-01','신고','received')`,cid,owner);
 await q(`insert into public.startoday_song_requests(id,class_id,owner_id,student_id,request_date,track_id,title,artist,song_key,status) values('99999999-9999-4999-8999-999999999999',$1,$2,'s1','2026-12-01','1','노래','가수','key-1','pending')`,cid,owner);
 await q(`insert into public.startoday_student_secrets(class_id,student_id,password_hash) values($1,'s1','$2a$10$hash')`,cid);
 await q(`insert into public.startoday_student_login_attempts(class_id,student_id,failures) values($1,'s1',3)`,cid);
 await q(`insert into public.startoday_stock_quotes(id,class_id,symbol,name,price_krw,source) values($1::text||':TSLA',$1::uuid,'TSLA','테슬라',100,'manual')`,cid);
 await q(`insert into public.startoday_stock_quotes(id,class_id,symbol,name,price_krw,source) values('market:GOOG',null,'GOOG','구글',200,'market')`);
 await as('authenticated',owner);
 snap=await snapshot();
 assert.equal(snap.data.bank_deposits.length,1);assert.equal(snap.data.meeting.topics.length,1);assert.equal(snap.data.praiseCenter.requests.length,1);assert.equal(snap.data.songRequests.length,1);
 // 권한·충돌 검사
 await as('authenticated',other);
 await assert.rejects(pg.query('select public.startoday_reset_class($1,$2)',[cid,snap.revision]),/FORBIDDEN/);
 await as('anon');
 await assert.rejects(pg.query('select public.startoday_reset_class($1,$2)',[cid,snap.revision]),/permission denied/);
 await as('authenticated',owner);
 await assert.rejects(pg.query('select public.startoday_reset_class($1,$2)',[cid,Number(snap.revision)+7]),/REVISION_CONFLICT/);
 const rev=Number((await pg.query('select public.startoday_reset_class($1,$2) as rev',[cid,snap.revision])).rows[0].rev);
 assert.equal(rev,Number(snap.revision)+1);
 // 남는 것: 학급 설정·분야·과목·교사 계정·클라우드 백업·시장 공용 시세
 assert.deepEqual(await kept(),before);
 // 별도 RPC 표는 교사 권한으로 직접 읽을 수 없으므로 superuser로 확인한다.
 await pg.exec('reset role');
 for(const t of ['records','assignments','assignmentStates','routines','routineStates','attendance','events','incidents','timetables','surveys','survey_responses','notices','job_posts','job_applications','shop_items','economy_tx','group_buy_contribs','quests']){
  assert.equal((await pg.query(`select count(*)::int as n from public."startoday_${t}" where class_id=$1`,[cid])).rows[0].n,0,`${t}가 비워지지 않음`);
 }
 for(const t of ['bank_deposits','stock_holdings','stock_orders','meeting_officers','meeting_topics','meeting_ballots','meeting_minutes','praise_requests','student_reports','song_requests']){
  assert.equal((await pg.query(`select count(*)::int as n from public."startoday_${t}" where class_id=$1`,[cid])).rows[0].n,0,`${t}가 비워지지 않음`);
 }
 assert.equal((await pg.query('select count(*)::int as n from public.startoday_stock_quotes where class_id=$1',[cid])).rows[0].n,0);
 // 학생 명단과 비밀번호 해시·로그인 실패 기록은 그대로 남는다.
 assert.equal((await pg.query('select count(*)::int as n from public.startoday_students where class_id=$1',[cid])).rows[0].n,2);
 assert.deepEqual((await pg.query('select data->>\'name\' as name from public.startoday_students where class_id=$1 order by data->>\'no\'',[cid])).rows.map(r=>r.name),['가상학생','다른학생']);
 assert.equal((await pg.query('select count(*)::int as n from public.startoday_student_secrets where class_id=$1',[cid])).rows[0].n,1);
 assert.equal((await pg.query('select failures from public.startoday_student_login_attempts where class_id=$1 and student_id=\'s1\'',[cid])).rows[0].failures,3);
 assert.equal((await pg.query("select count(*)::int as n from public.startoday_stock_quotes where id='market:GOOG'")).rows[0].n,1);
 assert.equal((await pg.query('select count(*)::int as n from public.startoday_backups where class_id=$1',[cid])).rows[0].n,1);
 assert.equal(Number((await pg.query('select revision from public.startoday_classes where id=$1',[cid])).rows[0].revision),rev);
 await as('authenticated',owner);
 // 지운 뒤에도 스냅샷·저장이 정상 동작한다.
 snap=await snapshot();assert.equal(Number(snap.revision),rev);assert.equal(snap.data.students.length,2);assert.equal(snap.data.settings.length,1);assert.equal(snap.data.areas.length,6);assert.equal(snap.data.bank_deposits.length,0);assert.equal(snap.data.songRequests.length,0);
 await pg.query('select public.startoday_commit($1,$2,$3::jsonb)',[cid,rev,JSON.stringify([{table:'students',id:'s9',data:{id:'s9',no:3,name:'새학생'}}])]);
 assert.equal((await snapshot()).data.students.length,3);
 console.log('PASS: 자료 모두 지우기 — 기록 표 전부 비움·학생 명단/비밀번호·설정/과목/분야·백업·공용 시세 유지·권한/충돌 검사·이후 저장 정상');
}finally{await pg.close();}
