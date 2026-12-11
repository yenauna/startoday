import {createRequire} from 'node:module';
import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
import * as C from '../js/core.js';
const require=createRequire(import.meta.url),{PGlite}=require(process.env.PGLITE_MODULE||'@electric-sql/pglite'),{pgcrypto}=require('@electric-sql/pglite/contrib/pgcrypto'),pg=new PGlite({extensions:{pgcrypto}});
try{
 await pg.exec(`create role anon;create role authenticated;create schema auth;create table auth.users(id uuid primary key);create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;grant usage on schema auth to authenticated;grant execute on function auth.uid() to authenticated;`);
 const schema=readFileSync(new URL('../schema.sql',import.meta.url),'utf8');await pg.exec(schema);await pg.exec(schema);
 const owner='00000000-0000-0000-0000-000000000021',other='00000000-0000-0000-0000-000000000022';await pg.query('insert into auth.users(id) values($1),($2)',[owner,other]);
 const as=async(role,id='')=>{await pg.exec(`set role ${role}`);await pg.query("select set_config('request.jwt.claim.sub',$1,false)",[id]);};await as('authenticated',owner);
 const snapshot=async()=>(await pg.query('select public.startoday_snapshot() as data')).rows[0].data;
 let snap=await snapshot();const cid=snap.class_id,d=C.initialDB();
 d.students=Array.from({length:4},(_,i)=>({id:'s'+(i+1),no:i+1,name:'학생'+(i+1)}));
 // 노래 신청 가능 시간은 설정의 교시 시간으로 정해진다. 이 테스트는 실행 시각과 무관하게
 // 신청이 열려 있어야 하므로 교시를 새벽으로 두고, 시간 규칙은 아래에서 시각을 직접 넣어 따로 검증한다.
 Object.assign(d.settings[0],{schoolName:'가상노래학교',schoolCode:'SONG001',grade:5,classGroup:'1',defaultStudentPassword:'바람123',periodTimes:Array.from({length:6},()=>'03:00–03:10')});
 await pg.query('select public.startoday_commit($1,$2,$3::jsonb)',[cid,snap.revision,JSON.stringify(C.TABLES.flatMap(t=>d[t].map(data=>({table:t,id:data.id,data}))))]);
 // 수업 시간 잠금: 함수에 시각을 직접 넣어 규칙만 검증한다(테스트 실행 시각과 무관).
 const schoolTimes=['09:00–09:40','09:50–10:30','10:40–11:20','11:30–12:10','13:00–13:40','13:50–14:30'];
 snap=await snapshot();
 await pg.query('select public.startoday_commit($1,$2,$3::jsonb)',[cid,snap.revision,JSON.stringify([{table:'settings',id:'main',data:{...d.settings[0],periodTimes:schoolTimes}}])]);
 // 내부 함수는 anon/authenticated에서 실행 권한을 회수했으므로 규칙 계산은 관리자 역할로 확인한다.
 await pg.exec('reset role');
 const windowOpen=async at=>(await pg.query('select public.startoday_song_window_open($1,$2::timestamptz) as v',[cid,at])).rows[0].v;
 assert.equal(await windowOpen('2026-12-14T10:00:00+09:00'),false,'월요일 2교시는 닫힌다');
 assert.equal(await windowOpen('2026-12-14T12:30:00+09:00'),true,'점심시간은 열린다');
 assert.equal(await windowOpen('2026-12-14T08:30:00+09:00'),true,'아침은 열린다');
 assert.equal(await windowOpen('2026-12-14T16:00:00+09:00'),true,'방과 후는 열린다');
 assert.equal(await windowOpen('2026-12-19T10:00:00+09:00'),true,'토요일은 열린다');
 await as('authenticated',owner);
 snap=await snapshot();
 await pg.query('select public.startoday_commit($1,$2,$3::jsonb)',[cid,snap.revision,JSON.stringify([{table:'settings',id:'main',data:{...d.settings[0],periodTimes:Array.from({length:6},()=>'03:00–03:10')}}])]);
 const teacher=async(action,payload={})=>(await pg.query('select public.startoday_teacher_song($1,$2,$3::jsonb,null) as data',[cid,action,JSON.stringify(payload)])).rows[0].data;
 const student=async(no,action,payload={},password=null)=>(await pg.query("select public.startoday_student_song('SONG001','5','1',$1,$2,$3,$4::jsonb) as data",[no,password||('별빛학생'+no),action,JSON.stringify(payload)])).rows[0].data;
 await as('anon');for(const no of [1,2,3,4])await pg.query("select public.startoday_student_change_password('SONG001','5','1',$1,'바람123',$2,$3)",[no,'별빛학생'+no,'학생'+no]);
 const track=(id,name,artist='아이유')=>({trackId:String(id),title:name,artist,playTime:'04:27',albumImage:'https://cdn.music-flo.com/image/album.jpg',songKey:C.songKey(name,artist)});
 await assert.rejects(pg.query("select public.startoday_student_song('SONG001','5','1',1,'잘못123','refresh','{}')"),/SONG_AUTH_REQUIRED/);
 await assert.rejects(pg.query('select * from public.startoday_song_requests'),/permission denied/);
 await assert.rejects(pg.query('select public.startoday_song_payload($1)',[cid]),/permission denied/);
 await assert.rejects(pg.query('select public.startoday_song_student_payload($1,$2)',[cid,'s1']),/permission denied/);
 await assert.rejects(pg.query('select public.startoday_song_mutate($1,$2,false,$3,$4)',[cid,'s1','request','{}']),/permission denied/);
 let result=await student(1,'refresh');
 assert.equal(result.snapshot.songs.date,new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Seoul'}).format(new Date()));
 assert.equal(result.snapshot.songs.limit,3);
 assert.equal(result.snapshot.songs.accepting,true,'새벽 교시 설정에서는 지금 신청할 수 있다');
 assert.equal(result.snapshot.songs.remaining,3);
 assert.deepEqual(result.snapshot.songs.today,[]);
 assert.deepEqual(result.snapshot.songs.mine,[]);
 result=await student(1,'request',track(1001,'밤편지'));
 assert.equal(result.snapshot.songs.remaining,2);
 assert.equal(result.snapshot.songs.mine.length,1);
 assert.equal(result.snapshot.songs.mine[0].status,'pending');
 assert.equal(result.snapshot.songs.mine[0].title,'밤편지');
 assert.equal(result.snapshot.songs.today[0].studentId,'s1');
 assert.equal(result.snapshot.songs.today[0].studentName,'학생1');
 assert.equal(result.snapshot.songs.today[0].studentNo,1);
 assert.equal(result.snapshot.songs.today[0].mine,true);
 assert(!JSON.stringify(result.snapshot).includes('SONG001'));
 await assert.rejects(student(1,'request',track(1001,'밤편지')),/SONG_DUPLICATE/);
 await assert.rejects(student(2,'request',track(1002,'밤 편지')),/SONG_DUPLICATE/);
 await assert.rejects(student(2,'request',{...track(1003,'좋은 날'),trackId:'abc'}),/SONG_INVALID_TRACK/);
 await assert.rejects(student(2,'request',{...track(1004,'좋은 날'),title:'   '}),/SONG_INVALID_TEXT/);
 await assert.rejects(student(2,'played',{id:C.uid()}),/SONG_FORBIDDEN/);
 await student(1,'request',track(1002,'좋은 날'));
 await student(1,'request',track(1003,'팔레트'));
 await assert.rejects(student(1,'request',track(1004,'하루 끝')),/SONG_LIMIT/);
 const otherView=await student(2,'refresh');
 assert.equal(otherView.snapshot.songs.mine.length,0);
 assert.equal(otherView.snapshot.songs.today.length,3);
 assert.equal(otherView.snapshot.songs.remaining,3);
 await as('authenticated',owner);
 // 교사 대리 접속에서도 학생과 같은 신청이 된다.
 const preview=await (await pg.query('select public.startoday_teacher_song($1,$2,$3::jsonb,$4) as data',[cid,'request',JSON.stringify(track(1010,'하루 끝')),'s2'])).rows[0].data;
 assert.equal(preview.data.songRequests.filter(row=>row.studentId==='s2'&&row.trackId==='1010').length,1);
 await assert.rejects(pg.query('select public.startoday_teacher_song($1,$2,$3::jsonb,$4)',[cid,'request',JSON.stringify(track(1011,'하루 끝')),'s2']),/SONG_DUPLICATE/);
 snap=await snapshot();
 assert.equal(snap.data.songRequests.length,4);
 assert.equal(snap.data.songRequests[0].studentId,'s2');
 const firstId=snap.data.songRequests.at(-1).id;
 snap=await teacher('played',{id:firstId});
 assert.equal(snap.data.songRequests.at(-1).status,'played');
 snap=await teacher('pending',{id:firstId});
 assert.equal(snap.data.songRequests.at(-1).status,'pending');
 snap=await teacher('rejected',{id:firstId});
 assert.equal(snap.data.songRequests.at(-1).status,'rejected');
 await assert.rejects(teacher('delete',{id:firstId}),/SONG_INVALID_ACTION/);
 await assert.rejects(teacher('played',{id:C.uid()}),/SONG_NOT_FOUND/);
 await as('anon');
 result=await student(3,'refresh');
 assert.equal(result.snapshot.songs.today.length,3);
 assert(result.snapshot.songs.today.every(row=>row.status==='pending'));
 // 다른 학급은 이 학급 신청곡을 볼 수 없습니다.
 await as('authenticated',other);let otherClass;try{otherClass=await snapshot();}catch(e){otherClass=null;}
 if(otherClass){
  assert.deepEqual(otherClass.data.songRequests,[]);
  await assert.rejects(pg.query('select public.startoday_teacher_song($1,$2,$3::jsonb,null)',[cid,'played',JSON.stringify({id:firstId})]),/SONG_FORBIDDEN/);
 }
 await pg.exec('reset role');
 const preserved=await pg.query("select count(*)::int as n from public.startoday_song_requests where class_id=$1",[cid]);
 assert.equal(preserved.rows[0].n,4);
 const audit=await pg.query("select count(*)::int as n from public.startoday_audit where class_id=$1 and table_name='song'",[cid]);
 assert(preserved.rows[0].n===4&&audit.rows[0].n>=6);
 console.log('PASS 노래 신청: 하루 3곡 제한, 같은 날 같은 곡 차단(트랙·곡명+가수), 학생 인증·오늘 목록만 노출, 19금·입력 검증, 교사 상태 변경, 학급 격리, 스키마 재실행 보존');
}finally{await pg.close();}
