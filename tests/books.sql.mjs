import {createRequire} from 'node:module';
import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
import * as C from '../js/core.js';
const require=createRequire(import.meta.url),{PGlite}=require(process.env.PGLITE_MODULE||'@electric-sql/pglite'),{pgcrypto}=require('@electric-sql/pglite/contrib/pgcrypto'),pg=new PGlite({extensions:{pgcrypto}});
try{
 await pg.exec(`create role anon;create role authenticated;create schema auth;create table auth.users(id uuid primary key);create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;grant usage on schema auth to authenticated;grant execute on function auth.uid() to authenticated;`);
 const schema=readFileSync(new URL('../schema.sql',import.meta.url),'utf8');await pg.exec(schema);await pg.exec(schema);
 const owner='00000000-0000-0000-0000-000000000001',other='00000000-0000-0000-0000-000000000002';
 await pg.query('insert into auth.users(id) values($1),($2)',[owner,other]);
 const as=async(role,id='')=>{await pg.exec('set role '+role);await pg.query("select set_config('request.jwt.claim.sub',$1,false)",[id]);};
 const snap=async()=>(await pg.query('select public.startoday_snapshot() data')).rows[0].data;
 await as('authenticated',owner);let view=await snap();const cid=view.class_id,d=C.initialDB();
 d.students=[{id:'s1',no:1,name:'가온'},{id:'s2',no:2,name:'나래'}];Object.assign(d.settings[0],{schoolName:'가상독서학교',schoolCode:'BOOKS001',grade:5,classGroup:'1',defaultStudentPassword:'바람123',titleGoal:3,customTitles:{'reading:1':'책 친구'}});
 const commit=async ops=>{const v=await snap();await pg.query('select public.startoday_commit($1,$2,$3::jsonb)',[cid,v.revision,JSON.stringify(ops)]);};
 await commit(C.TABLES.flatMap(t=>d[t].map(data=>({table:t,id:data.id,data}))));
 const teacher=async(action,p={},sid=null)=>(await pg.query('select public.startoday_teacher_books($1,$2,$3::jsonb,$4) data',[cid,action,JSON.stringify(p),sid])).rows[0].data;
 const student=async(no,action,p={},password='별빛독서'+no,name=no===1?'가온':'나래')=>(await pg.query("select public.startoday_student_books('BOOKS001','5','1',$1,$2,$3,$4::jsonb,$5) data",[no,password,action,JSON.stringify(p),name])).rows[0].data;
 const book=(id,extra={})=>({id,title:'독서책 '+id,authors:'김작가',publisher:'책출판',thumbnail:'',isbn:'',contents:'생활 이야기',summary:'가'.repeat(79)+' ',reflection:'나'.repeat(119)+' ',...extra});
 await as('anon');assert.equal(await student(1,'list',{},'바람123'),null);
 for(const no of [1,2])await pg.query("select public.startoday_student_change_password('BOOKS001','5','1',$1,'바람123',$2,$3)",[no,'별빛독서'+no,no===1?'가온':'나래']);
 assert.equal(await student(1,'list',{},'틀린암호1'),null);assert.equal(await student(1,'list',{},'별빛독서1','다른이름'),null);
 await assert.rejects(student(1,'approve',{id:'x',version:1}),/BOOK_FORBIDDEN/);
 await assert.rejects(pg.query('select * from public.startoday_book_logs'),/permission denied/);
 await assert.rejects(pg.query('select public.startoday_books_payload($1,$2)',[cid,'s1']),/permission denied/);
 await assert.rejects(pg.query('select public.startoday_books_mutate($1,$2,true,$3,$4)',[cid,'s1','approve',{}]),/permission denied/);
 for(const [key,n] of [['summary',79],['summary',101],['reflection',119],['reflection',141]])await assert.rejects(student(1,'submit',book('bad',{[key]:'가'.repeat(n)})),/BOOK_TEXT_LENGTH/);
 await student(1,'submit',book('b1',{status:'approved',studentId:'s2',comicWarning:false,contents:'만화책 소개'}));
 assert.equal((await student(1,'list')).books.mine[0].status,'pending');assert.equal((await student(1,'list')).books.mine[0].comicWarning,true);
 await student(2,'submit',book('isbn-example',{isbn:'1234567890 9781234567890'}));
 await assert.rejects(student(2,'submit',book('same-isbn',{title:'표기가 다른 제목',isbn:'9781234567890'})),/BOOK_DUPLICATE/);
 const unicode=await student(2,'submit',book('unicode-example',{summary:'😀'.repeat(80),reflection:'가'.repeat(119)+'\r\n'}));assert.equal(Array.from(unicode.books.mine.find(b=>b.id==='unicode-example').reflection).length,120);
 assert.equal((await student(2,'list',{targetId:'s1'})).books.shelf.books.length,0);
 assert.deepEqual((await student(2,'list')).books.mine.map(b=>b.id).sort(),['isbn-example','unicode-example']);
 await student(1,'submit',book('b1',{contents:'만화책 소개'}));
 await assert.rejects(student(1,'submit',book('duplicate',{title:'독서책 b1'})),/BOOK_DUPLICATE/);
 await as('authenticated',other);const otherView=await snap();await assert.rejects(teacher('approve',{id:'b1',version:1}),/BOOK_FORBIDDEN/);
 assert.equal((await pg.query('select count(*) from public.startoday_book_logs')).rows[0].count,0);
 await as('authenticated',owner);await assert.rejects(teacher('approve',{id:'b1',version:0}),/BOOK_CONFLICT/);
 view=await teacher('approve',{id:'b1',version:1});assert.equal(view.data.records.length,0);assert.equal(view.data.economy_tx.length,0);
 await teacher('approve',{id:'b1',version:1});
 await as('anon');let friend=(await student(2,'list',{targetId:'s1'})).books;
 assert.equal(friend.shelf.books.length,1);assert.equal(friend.shelf.books[0].title,'독서책 b1');assert(!('reviewReason' in friend.shelf.books[0]));assert(!('studentId' in friend.shelf.books[0]));
 await assert.rejects(student(1,'list',{targetId:otherView.class_id}),/BOOK_NOT_FOUND/);
 await student(1,'submit',book('reject'));
 await as('authenticated',owner);await assert.rejects(teacher('reject',{id:'reject',version:1,reason:''}),/BOOK_REJECTION_REASON/);await teacher('reject',{id:'reject',version:1,reason:'만화책은 제외해 주세요.'});
 await as('anon');assert.equal((await student(1,'list')).books.mine.find(b=>b.id==='reject').reviewReason,'만화책은 제외해 주세요.');assert(!JSON.stringify((await student(2,'list',{targetId:'s1'})).books).includes('만화책은 제외'));
 await as('authenticated',owner);
 // Seed pending submissions through the teacher commit contract, then exercise the authoritative review path.
 const pending=Array.from({length:45},(_,i)=>{const b=book('b'+(i+2));return C.bookSubmitOps({...d,book_logs:[]},'s1',b)[0];});await commit(pending);
 for(let i=2;i<=46;i++){
  view=await teacher('approve',{id:'b'+i,version:1});
  assert.equal(view.data.records.length,Math.min(3,Math.floor(i/15)));assert.equal(view.data.book_awards.length,Math.min(3,Math.floor(i/15)));
 }
 assert.deepEqual(view.data.records.map(r=>r.text),[15,30,45].map(n=>`책 읽고 간단한 독서기록문 남기기 ${n}권 달성`));
 assert(view.data.records.every(r=>r.kind==='칭찬'&&r.autoRef===null&&r.printIncluded===true));assert.equal(C.salaryPreview(view.data,view.data.settings[0]).rows.find(r=>r.studentId==='s1').praise,3);
 await as('anon');const personal=(await student(1,'list')).books;assert.equal(personal.shelf.books.length,46);
 const payload=(await pg.query("select public.startoday_student_login('BOOKS001','5','1',1,'별빛독서1','가온') data")).rows[0].data;
 assert.equal(payload.titleCounts.reading,46);assert.equal(payload.score.total,3);assert.equal(payload.titleConfig.customTitles['reading:1'],'책 친구');
 const equipped=(await pg.query("select public.startoday_student_title_set('BOOKS001','5','1',1,'별빛독서1','reading:3') data")).rows[0].data;assert(equipped);
 // A private award row survives deletion/editing of the generated record and prevents a second reward.
 await as('authenticated',owner);await commit(view.data.records.map(r=>({table:'records',id:r.id,remove:true})));await teacher('submit',book('b47'),'s1');view=await teacher('approve',{id:'b47',version:1});assert.equal(view.data.records.length,0);assert.equal(view.data.book_awards.length,3);
 const quota=async()=>(await pg.query('select public.startoday_book_search_access($1) data',[cid])).rows[0].data;
 for(let i=0;i<30;i++)assert.equal((await quota()).allowed,true);assert.equal((await quota()).allowed,false);
 await as('anon');const access=(await pg.query("select public.startoday_book_search_access(null,'BOOKS001','5','1',1,'별빛독서1','가온') data")).rows[0].data;assert.equal(access.allowed,true);
 for(let i=0;i<10;i++){const denied=(await pg.query("select public.startoday_book_search_access(null,'BOOKS001','5','1',1,'틀린암호1','가온') data")).rows[0].data;assert.equal(denied.allowed,false);}
 assert.equal(await student(1,'list'),null,'검색 인증 실패도 기존 로그인 시도 제한에 남아야 한다');
 console.log('PASS books SQL: migration rerun, auth/RLS, private shelves, validation, idempotency, 15/30/45 praise + salary, titles, search quota');
}catch(error){console.error(error.message);process.exitCode=1;}finally{await pg.close();}
