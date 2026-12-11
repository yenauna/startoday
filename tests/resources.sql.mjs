import {createRequire} from 'node:module';
import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
import * as C from '../js/core.js';
const require=createRequire(import.meta.url),{PGlite}=require(process.env.PGLITE_MODULE||'@electric-sql/pglite'),{pgcrypto}=require('@electric-sql/pglite/contrib/pgcrypto'),pg=new PGlite({extensions:{pgcrypto}});
try{
 await pg.exec(`create role anon;create role authenticated;create schema auth;create table auth.users(id uuid primary key);create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;grant usage on schema auth to authenticated;grant execute on function auth.uid() to authenticated;`);
 const schema=readFileSync(new URL('../schema.sql',import.meta.url),'utf8');await pg.exec(schema);await pg.exec(schema);
 const owner='00000000-0000-0000-0000-000000000001',other='00000000-0000-0000-0000-000000000002';await pg.query('insert into auth.users(id) values($1),($2)',[owner,other]);
 const as=async(role,id='')=>{await pg.exec('set role '+role);await pg.query("select set_config('request.jwt.claim.sub',$1,false)",[id]);};
 const snap=async()=>(await pg.query('select public.startoday_snapshot() data')).rows[0].data;
 await as('authenticated',owner);let view=await snap();const cid=view.class_id,d=C.initialDB();d.students=[{id:'s1',no:1,name:'가온'},{id:'s2',no:2,name:'나래'}];Object.assign(d.settings[0],{schoolCode:'RESOURCE01',schoolName:'가상학교',grade:5,classGroup:'1',defaultStudentPassword:'바람123'});
 const commit=async ops=>{const current=await snap();return pg.query('select public.startoday_commit($1,$2,$3::jsonb)',[cid,current.revision,JSON.stringify(ops)]);};
 await commit(C.TABLES.flatMap(table=>d[table].map(data=>({table,id:data.id,data}))));
 const definerPaths=(await pg.query(`select p.proname,p.proconfig from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='public' and p.proname ~ '^startoday_' and p.prosecdef`)).rows;
 // 기존 공통 저장/조회 함수는 public 고정 + 모든 저장 표의 명시적 스키마 참조를 사용한다.
 assert(definerPaths.length>0);for(const row of definerPaths)assert(row.proconfig?.some(config=>/^search_path=public(?:,pg_temp)?$/.test(config.replaceAll(' ',''))),row.proname+' fixed SECURITY DEFINER path');
 const functionAccess=(await pg.query(`select p.proname,p.prosecdef,p.proconfig,
   has_function_privilege('anon',p.oid,'EXECUTE') as anon,
   has_function_privilege('authenticated',p.oid,'EXECUTE') as authenticated
  from pg_proc p join pg_namespace n on n.oid=p.pronamespace
  where n.nspname='public' and p.proname in ('startoday_resource_content','startoday_resource_validate_row','startoday_resources_payload','startoday_resources_mutate','startoday_teacher_resources','startoday_student_resources','startoday_student_payload','startoday_student_authenticate')`)).rows;
 assert.equal(functionAccess.length,8);
 for(const row of functionAccess){
  if(row.prosecdef)assert(row.proconfig.some(config=>config.replaceAll(' ','')==='search_path=public,pg_temp'),row.proname+' fixed search_path');
  assert.equal(row.anon,row.proname==='startoday_student_resources',row.proname+' anonymous execution');
  assert.equal(row.authenticated,['startoday_teacher_resources','startoday_student_resources'].includes(row.proname),row.proname+' authenticated execution');
 }
 const tables=(await pg.query(`select relname,relrowsecurity,
  has_table_privilege('anon',oid,'SELECT,INSERT,UPDATE,DELETE,TRUNCATE,REFERENCES,TRIGGER') as anon,
  has_table_privilege('authenticated',oid,'SELECT,INSERT,UPDATE,DELETE,TRUNCATE,REFERENCES,TRIGGER') as authenticated
  from pg_class where relnamespace='public'::regnamespace and relname in ('startoday_resource_posts','startoday_resource_deliveries','startoday_resource_options')`)).rows;
 assert.equal(tables.length,3);for(const row of tables){assert(row.relrowsecurity);assert.equal(row.anon,false);assert.equal(row.authenticated,false);}
 const teacher=async(action,payload={},sid=null)=>(await pg.query('select public.startoday_teacher_resources($1,$2,$3::jsonb,$4) data',[cid,action,JSON.stringify(payload),sid])).rows[0].data;
 const student=async(no,action,payload={},password='별빛자료'+no,name=no===1?'가온':'나래')=>(await pg.query("select public.startoday_student_resources('RESOURCE01','5','1',$1,$2,$3,$4::jsonb,$5) data",[no,password,action,JSON.stringify(payload),name])).rows[0].data;
 const post=(id,extra={})=>({id,title:'수업 자료',body:'내용',links:[],...extra});
 for(const table of C.RESOURCE_TABLES)await assert.rejects(pg.query('select * from public.startoday_'+table),/permission denied/);
 await assert.rejects(pg.query('select public.startoday_resources_payload($1,$2,false)',[cid,'s1']),/permission denied/);
 await assert.rejects(pg.query('select public.startoday_student_payload($1,$2)',[cid,'s1']),/permission denied/);
 await teacher('post_save',post('teacher-post',{pinned:true,links:[{label:'수업 링크',url:'https://example.org/lesson'}]}));
 await as('anon');assert.equal(await student(1,'list',{},'바람123'),null);
 for(const no of [1,2])await pg.query("select public.startoday_student_change_password('RESOURCE01','5','1',$1,'바람123',$2,$3)",[no,'별빛자료'+no,no===1?'가온':'나래']);
 assert.equal(await student(1,'list',{},'틀린암호1'),null);assert.equal(await student(1,'list',{},'별빛자료1','다른이름'),null);
 await assert.rejects(student(1,'list',{},'별빛자료1',''),/RESOURCE_AUTH_REQUIRED/);
 await assert.rejects(teacher('list'),/permission denied/);
 await assert.rejects(pg.query('select public.startoday_student_payload($1,$2)',[cid,'s1']),/permission denied/);
 for(const table of C.RESOURCE_TABLES)await assert.rejects(pg.query('select * from public.startoday_'+table),/permission denied/);
 await assert.rejects(pg.query('select public.startoday_resources_payload($1,$2,true)',[cid,'s1']),/permission denied/);await assert.rejects(pg.query('select public.startoday_resources_mutate($1,$2,true,$3,$4::jsonb)',[cid,'s1','options','{}']),/permission denied/);
 await assert.rejects(student(1,'post_save',post('student-post')),/RESOURCE_FORBIDDEN/);await assert.rejects(student(1,'options',{allowStudentPosts:true}),/RESOURCE_FORBIDDEN/);
 for(const action of ['delivery_save','delivery_delete','distribute','boards_save'])await assert.rejects(student(1,action,{...post('private-forged'),studentId:'s2',teacher:true,classId:cid}),/RESOURCE_FORBIDDEN/);
 await as('authenticated',owner);await teacher('options',{allowStudentPosts:true});
 // 담벼락 보드: 만들기·이름 바꾸기·글 넣기·없어진 보드 글 옮기기·학생 차단.
 const boards=[{id:'main',name:'모두의 자료'},{id:'board-korean',name:'국어 자료'}];
 view=await teacher('boards_save',{boards});assert.deepEqual(view.resourcesPreview.boards.map(b=>b.name),['모두의 자료','국어 자료']);
 await assert.rejects(teacher('boards_save',{boards:[]}),/RESOURCE_INVALID_BOARD/);
 await assert.rejects(teacher('boards_save',{boards:[{id:'main',name:'같은 이름'},{id:'board-b',name:'같은 이름'}]}),/RESOURCE_INVALID_BOARD/);
 await assert.rejects(teacher('post_save',post('no-board',{boardId:'missing-board'})),/RESOURCE_INVALID_BOARD/);
 await teacher('post_save',post('board-post',{boardId:'board-korean'}));
 view=await teacher('list');assert.equal(view.resourcesPreview.posts.find(p=>p.id==='board-post').boardId,'board-korean');
 view=await teacher('boards_save',{boards:[{id:'main',name:'모두의 자료'}]});
 const moved=(await snap()).data.resource_posts.find(p=>p.id==='board-post');assert.equal(moved.boardId,'main','없어진 보드의 글은 첫 보드로 이동');
 await teacher('boards_save',{boards});
 const batch={batchId:'private-batch',title:'인증번호 안내',rows:[{studentId:'s1',body:'회장: 00123\n부회장(남): 00383218\n부회장(여): 00933410'},{studentId:'s2',body:'나래 비밀 99887'}]};view=await teacher('distribute',batch);assert.equal(view.data.resource_deliveries.length,2);assert.equal(view.data.resource_deliveries.find(row=>row.studentId==='s1').body,batch.rows[0].body);assert.equal(view.data.records.length,0);const revision=view.revision;view=await teacher('distribute',batch);assert.equal(view.revision,revision,'재시도는 중복 배부나 revision 증가 없음');
 await assert.rejects(teacher('distribute',{...batch,batchId:'bad-batch',rows:[batch.rows[0],{studentId:'outside',body:'유효하지 않음'}]}),/RESOURCE_INVALID_RECIPIENT/);assert.equal((await snap()).data.resource_deliveries.length,2);
 await assert.rejects(teacher('distribute',{...batch,batchId:'duplicate',rows:[batch.rows[0],batch.rows[0]]}),/RESOURCE_INVALID_RECIPIENT/);
 await assert.rejects(teacher('post_save',post('bad-link',{links:[{label:'문제',url:'javascript:alert(1)'}]})),/RESOURCE_INVALID_LINK/);
 await assert.rejects(commit([{table:'resource_options',id:'main',data:{id:'main',allowStudentPosts:'true'}}]),/RESOURCE_INVALID_OPTIONS/);
 await as('anon');let one=await student(1,'list',{studentId:'s2'});assert.equal(one.resources.deliveries.length,1);assert.equal(one.resources.deliveries[0].body,batch.rows[0].body);assert(one.resources.deliveries[0].body.includes('00123'));assert(!JSON.stringify(one).includes('99887'));assert.equal(one.resources.posts[0].canEdit,false);assert(!('data' in one));assert.deepEqual(one.resources.boards.map(b=>b.name),['모두의 자료','국어 자료']);assert(one.resources.posts.every(p=>boards.some(b=>b.id===p.boardId)));
 const login=(await pg.query("select public.startoday_student_login('RESOURCE01','5','1',1,'별빛자료1','가온') data")).rows[0].data;assert(login.resources.deliveries[0].body.includes('00123'));assert(!JSON.stringify(login).includes('99887'));
 await assert.rejects(student(1,'read',{id:'private-batch:1',version:1,studentId:'s2'}),/RESOURCE_FORBIDDEN/);await assert.rejects(student(1,'delivery_save',post('steal',{studentId:'s2'})),/RESOURCE_FORBIDDEN/);
 one=await student(1,'post_save',post('student-post',{pinned:true,authorId:'s2'}));assert.equal(one.resources.posts.find(p=>p.id==='student-post').authorId,'s1');assert.equal(one.resources.posts.find(p=>p.id==='student-post').pinned,false);assert.equal(one.resources.posts[0].id,'teacher-post');
 await assert.rejects(student(2,'post_save',post('student-post',{version:1})),/RESOURCE_FORBIDDEN/);await assert.rejects(student(2,'post_delete',{id:'student-post',version:1}),/RESOURCE_FORBIDDEN/);await assert.rejects(student(1,'post_save',post('student-post',{version:0})),/RESOURCE_CONFLICT/);
 one=await student(1,'read',{id:'private-batch:0',version:1});assert(one.resources.deliveries[0].readAt);const readRevision=one.revision;assert.equal((await student(1,'read',{id:'private-batch:0',version:1})).revision,readRevision);
 await as('authenticated',owner);view=await teacher('delivery_save',post('private-batch:0',{studentId:'s1',version:1,body:'새 비밀 00456'}));assert.equal(view.data.resource_deliveries.find(r=>r.studentId==='s1').readAt,null);
 await as('anon');await assert.rejects(student(1,'read',{id:'private-batch:0',version:1}),/RESOURCE_CONFLICT/);assert(!(await student(1,'list')).resources.deliveries[0].readAt);
 await as('authenticated',other);const otherView=await snap(),otherCid=otherView.class_id,otherData=C.initialDB();
 otherData.students=[{id:'s1',no:1,name:'다른가온'},{id:'foreign-only',no:2,name:'다른나래'}];Object.assign(otherData.settings[0],{schoolCode:'RESOURCE02',schoolName:'다른학교',grade:5,classGroup:'1',defaultStudentPassword:'바람123'});
 await pg.query('select public.startoday_commit($1,$2,$3::jsonb)',[otherCid,otherView.revision,JSON.stringify(C.TABLES.flatMap(table=>otherData[table].map(data=>({table,id:data.id,data}))))]);
 await pg.query('select public.startoday_teacher_resources($1,$2,$3::jsonb)',[otherCid,'delivery_save',JSON.stringify(post('private-batch:0',{studentId:'s1',body:'OTHER_CLASS_PRIVATE_SENTINEL'}))]);
 await assert.rejects(teacher('list'),/RESOURCE_FORBIDDEN/);await assert.rejects(teacher('delivery_delete',{id:'private-batch:0',version:2}),/RESOURCE_FORBIDDEN/);
 await as('authenticated',owner);await assert.rejects(pg.query('select public.startoday_teacher_resources($1,$2)',[otherCid,'list']),/RESOURCE_FORBIDDEN/);
 await assert.rejects(teacher('delivery_save',post('foreign-recipient',{studentId:'foreign-only'})),/RESOURCE_INVALID_RECIPIENT/);
 const preview=(await teacher('list',{},'s1')).resourcesPreview;assert.equal(preview.isTeacher,false);assert.equal(preview.deliveries.length,1);assert.equal(preview.deliveries[0].body,'새 비밀 00456');
 await as('anon');one=await student(1,'list',{classId:otherCid,studentId:'s1',teacher:true,isTeacher:true});assert.equal(one.resources.isTeacher,false);assert.equal(one.resources.deliveries[0].body,'새 비밀 00456');assert(!JSON.stringify(one).includes('OTHER_CLASS_PRIVATE_SENTINEL'));
  // 사진·파일 첨부와 댓글: 서버가 첨부 검증·보존과 댓글 권한을 다시 확인한다.
 const att=[{id:'f1',kind:'image',name:'칠판.jpg',size:1024,type:'image/jpeg',path:cid+'/teacher-post/f1.jpg',url:'https://example.supabase.co/storage/v1/object/sign/startoday-resources/a.jpg?token=t'}];
 await as('authenticated',owner);view=await teacher('post_save',post('teacher-post',{version:1,body:'내용',attachments:att}));
 assert.equal(view.resourcesPreview.posts.find(p=>p.id==='teacher-post').attachments[0].name,'칠판.jpg');
 await assert.rejects(teacher('post_save',post('too-many',{attachments:Array.from({length:7},(_,i)=>({...att[0],id:'f'+i}))})),/RESOURCE_INVALID_CONTENT/);
 await assert.rejects(teacher('post_save',post('bad-path',{attachments:[{...att[0],path:'../escape/f1.jpg'}]})),/RESOURCE_INVALID_ATTACHMENT/);
 await assert.rejects(teacher('post_save',post('bad-url',{attachments:[{...att[0],url:'javascript:alert(1)'}]})),/RESOURCE_INVALID_ATTACHMENT/);
 await assert.rejects(teacher('post_save',post('bad-size',{attachments:[{...att[0],size:9*1024*1024*2}]})),/RESOURCE_INVALID_ATTACHMENT/);
 view=await teacher('comment_add',{postId:'teacher-post',text:'선생님 댓글'});assert.equal(view.resourcesPreview.posts.find(p=>p.id==='teacher-post').comments.length,1);
 await as('anon');one=await student(1,'comment_add',{postId:'teacher-post',text:'가온 댓글'});const posted=one.resources.posts.find(p=>p.id==='teacher-post');
 assert.equal(posted.comments.length,2);assert.equal(posted.comments[1].authorName,'1. 가온');assert.equal(posted.attachments[0].path,att[0].path);
 await assert.rejects(student(1,'comment_add',{postId:'teacher-post',text:'   '}),/RESOURCE_INVALID_COMMENT/);
 await assert.rejects(student(1,'comment_add',{postId:'teacher-post',text:'가'.repeat(501)}),/RESOURCE_INVALID_COMMENT/);
 await assert.rejects(student(2,'comment_delete',{postId:'teacher-post',commentId:posted.comments[1].id}),/RESOURCE_FORBIDDEN/);
 one=await student(1,'comment_delete',{postId:'teacher-post',commentId:posted.comments[1].id});assert.equal(one.resources.posts.find(p=>p.id==='teacher-post').comments.length,1);
 await as('authenticated',owner);view=await teacher('comment_delete',{postId:'teacher-post',commentId:view.resourcesPreview.posts.find(p=>p.id==='teacher-post').comments[0].id});
 assert.equal(view.resourcesPreview.posts.find(p=>p.id==='teacher-post').comments.length,0);
 view=await teacher('post_save',post('teacher-post',{version:2,body:'고친 내용',attachments:att}));assert.equal(view.resourcesPreview.posts.find(p=>p.id==='teacher-post').attachments.length,1,'첨부는 수정해도 유지');
 await assert.rejects(teacher('post_save',post('teacher-post',{version:1,body:'옛 조건'})),/RESOURCE_CONFLICT/);
 view=await teacher('list');const fixed=view.resourcesPreview.posts.find(p=>p.id==='teacher-post');
 await teacher('post_save',post('teacher-post',{version:fixed.version,body:'고친 내용',attachments:att}));
  await as('authenticated',owner);view=await teacher('post_delete',{id:'student-post',version:1});assert.equal(view.data.resource_posts.length,2);view=await teacher('delivery_delete',{id:'private-batch:0',version:2});
 await as('anon');assert.equal((await student(1,'list')).resources.deliveries.length,0);assert((await student(2,'list')).resources.deliveries[0].body.includes('99887'));
 await as('authenticated',owner);view=await snap();await commit([{table:'students',id:'s2',data:{...view.data.students.find(s=>s.id==='s2'),deletedAt:C.now()}}]);
 await as('anon');assert.equal(await student(2,'list'),null);
 await as('authenticated',owner);view=await snap();await pg.query('select public.startoday_backup($1)',[cid]);const backup=(await pg.query('select data from public.startoday_backups where class_id=$1 order by created_at desc limit 1',[cid])).rows[0].data;assert(backup.data.resource_deliveries.length);await pg.query('select public.startoday_reset_class($1,$2)',[cid,view.revision]);view=await snap();for(const table of C.RESOURCE_TABLES)assert.equal(view.data[table].length,0);
 console.log('PASS resources SQL: replay, SECURITY DEFINER search_path/execute ACLs, RLS/table revokes, owner/name/PIN auth, preview/forged role isolation, same-ID cross-class privacy, foreign/departed student rejection, atomic/idempotent distribution, conflicts and backup/reset');
}catch(error){console.error(error.stack);process.exitCode=1;}finally{await pg.close();}
