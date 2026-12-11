const activeStudents=database=>(database.students||[]).filter(student=>!student.deletedAt).sort((a,b)=>a.no-b.no);
export const RESOURCE_TABLES=['resource_posts','resource_deliveries','resource_options'];
export function resourceLinks(value=[]){
 if(!Array.isArray(value)||value.length>10)throw Error('링크는 10개까지 넣을 수 있습니다.');
 return value.map(link=>{if(!link||typeof link.url!=='string'||typeof link.label!=='string')throw Error('링크 이름과 주소를 확인해 주세요.');let url;try{url=new URL(link.url.trim());}catch{throw Error('http 또는 https로 시작하는 링크를 넣어 주세요.');}if(!['http:','https:'].includes(url.protocol)||url.username||url.password||url.href.length>2048||/[\u0000-\u0020\u007f]/u.test(link.url.trim())||link.label.length>100)throw Error('링크 이름과 주소를 확인해 주세요.');return {label:link.label.trim(),url:url.href};});
}
// 사진·파일 첨부: Supabase Storage 비공개 버킷에 올린 객체의 경로와 표시 정보만 글에 담는다.
// 파일 이름·형식·크기는 서버(schema.sql)에서도 같은 한도로 다시 검사한다.
export const RESOURCE_ATTACHMENT_LIMIT=6;
export const RESOURCE_ATTACHMENT_MAX=10*1024*1024;
export const RESOURCE_IMAGE_MAX=8*1024*1024;
const ATTACHMENT_PATH=/^[A-Za-z0-9-]{8,64}\/[A-Za-z0-9_:-]{1,100}\/[A-Za-z0-9_.-]{1,140}$/;
export function resourceAttachments(value=[]){
 if(!Array.isArray(value)||value.length>RESOURCE_ATTACHMENT_LIMIT)throw Error(`사진·파일은 ${RESOURCE_ATTACHMENT_LIMIT}개까지 붙일 수 있습니다.`);
 return value.map(item=>{
  if(!item||typeof item!=='object')throw Error('사진·파일 정보를 확인해 주세요.');
  const kind=item.kind==='file'?'file':'image';
  const name=String(item.name??'').replace(/[\u0000-\u001f\u007f]/g,'').trim().slice(0,120);
  const size=Number(item.size);
  const type=String(item.type??'').slice(0,100);
  const path=String(item.path??'').trim();
  const url=String(item.url??'').trim();
  const expiresAt=Number(item.expiresAt)||0;
  const id=typeof item.id==='string'&&/^[A-Za-z0-9_:-]{1,64}$/.test(item.id)?item.id:'';
  if(!name||!id)throw Error('사진·파일 정보를 확인해 주세요.');
  if(!Number.isSafeInteger(size)||size<0||size>(kind==='image'?RESOURCE_IMAGE_MAX:RESOURCE_ATTACHMENT_MAX))throw Error('사진·파일 크기가 너무 큽니다.');
  if(!path&&!url)throw Error('사진·파일을 다시 올려 주세요.');
  if(path&&!ATTACHMENT_PATH.test(path))throw Error('사진·파일 경로를 확인해 주세요.');
  // 클라우드에는 Storage 서명 URL(https)을, 체험·로컬 모드에는 줄인 사진의 data URL만 담는다.
  if(url&&!(/^https:\/\//.test(url)||!path&&/^data:image\//.test(url)))throw Error('사진·파일 주소를 확인해 주세요.');
  return {id,kind,name,size,type:type||'application/octet-stream',...(path?{path}:{}),...(url?{url}:{}),...(expiresAt?{expiresAt}:{})};
 });
}
// 댓글은 글 안에 순서대로 쌓는다(최대 200개). 작성자 이름은 화면에서 명단으로 붙인다.
export const RESOURCE_COMMENT_LIMIT=200;
export const RESOURCE_COMMENT_TEXT=500;
export function resourceComments(value=[]){
 if(!Array.isArray(value))return [];
 return value.filter(item=>item&&typeof item==='object'&&typeof item.id==='string'&&typeof item.authorId==='string'&&typeof item.text==='string').map(item=>({id:item.id,authorId:item.authorId,text:item.text.slice(0,RESOURCE_COMMENT_TEXT),createdAt:String(item.createdAt||'')})).slice(-RESOURCE_COMMENT_LIMIT);
}
export function resourceCommentText(value){
 const text=String(value??'').replace(/\r\n?/g,'\n').trim();
 if(!text)throw Error('댓글 내용을 입력하세요.');
 if(text.length>RESOURCE_COMMENT_TEXT)throw Error(`댓글은 ${RESOURCE_COMMENT_TEXT}자 이내로 입력하세요.`);
 return text;
}
export function resourceContent(input){
 if(!input||typeof input.title!=='string'||typeof input.body!=='string')throw Error('제목과 내용을 확인해 주세요.');
 const title=input.title.trim(),body=input.body.replace(/\r\n?/g,'\n'),links=resourceLinks(input.links??[]);
 const attachments=resourceAttachments(input.attachments??[]);
 if(!title||title.length>100||body.length>20000||!body.trim()&&!links.length&&!attachments.length)throw Error('제목은 1~100자, 내용은 20000자 이내로 적거나 링크·사진·파일을 넣어 주세요.');
 return {title,body,links,attachments};
}
const active=(database,id)=>activeStudents(database).find(s=>s.id===id);
const validId=id=>typeof id==='string'&&/^[A-Za-z0-9_:-]{1,100}$/.test(id);
// 담벼락은 여러 개의 보드(페이지)로 나누고, 각 보드 안에 글을 올린다.
// 보드 목록은 resource_options 'main' 행의 boards에 담아 표·함수 구조를 바꾸지 않고 확장한다.
export const DEFAULT_RESOURCE_BOARD={id:'main',name:'모두의 자료'};
const boardName=value=>String(value??'').replace(/\s+/g,' ').trim().slice(0,40);
export function resourceBoards(database){
 const row=(database.resource_options||[]).find(option=>option.id==='main');
 const boards=Array.isArray(row?.boards)?row.boards.filter(board=>board&&validId(board.id)&&boardName(board.name)).map(board=>({id:board.id,name:boardName(board.name)})):[];
 const unique=[];for(const board of boards)if(!unique.some(existing=>existing.id===board.id))unique.push(board);
 return unique.length?unique.slice(0,20):[{...DEFAULT_RESOURCE_BOARD}];
}
export function resourceBoardId(database,value){
 const boards=resourceBoards(database);
 return boards.some(board=>board.id===value)?value:boards[0].id;
}
export function validateResourceBoards(value){
 if(!Array.isArray(value)||!value.length||value.length>20)throw Error('보드는 1개 이상 20개까지 만들 수 있습니다.');
 const boards=value.map(board=>{if(!board||typeof board!=='object'||!validId(board.id))throw Error('보드 정보를 확인해 주세요.');const name=boardName(board.name);if(!name)throw Error('보드 이름을 입력하세요.');return {id:board.id,name};});
 if(new Set(boards.map(board=>board.id)).size!==boards.length)throw Error('보드 번호가 겹칩니다.');
 if(new Set(boards.map(board=>board.name)).size!==boards.length)throw Error('같은 이름의 보드가 있습니다.');
 return boards;
}
export function resourceProjection(database,studentId=null,teacher=false){
 if(!teacher&&!active(database,studentId))throw Error('다시 로그인해 주세요.');
 const author=id=>{const student=database.students.find(s=>s.id===id);return student?`${student.no}. ${student.name}`:'선생님';};
 const boards=resourceBoards(database);
 const personName=id=>{const student=database.students.find(row=>row.id===id);return student?`${student.no}. ${student.name}`:'선생님';};
 const common=p=>({id:p.id,title:p.title,body:p.body,links:p.links,attachments:p.attachments||[],comments:resourceComments(p.comments).map(c=>({...c,authorName:personName(c.authorId)})),createdAt:p.createdAt,updatedAt:p.updatedAt,version:p.version});
 const posts=(database.resource_posts||[]).filter(p=>!p.deletedAt).map(p=>({...common(p),boardId:boards.some(board=>board.id===p.boardId)?p.boardId:boards[0].id,pinned:p.pinned,authorId:p.authorId,authorName:author(p.authorId),canEdit:teacher||p.authorId===studentId})).sort((a,b)=>Number(b.pinned)-Number(a.pinned)||Date.parse(b.createdAt)-Date.parse(a.createdAt)||a.id.localeCompare(b.id));
 const deliveries=(database.resource_deliveries||[]).filter(p=>!p.deletedAt&&(teacher||p.studentId===studentId)).map(p=>({...common(p),studentId:p.studentId,readAt:p.readAt,batchId:p.batchId,...(teacher?{studentName:author(p.studentId)}:{})})).sort((a,b)=>Date.parse(b.createdAt)-Date.parse(a.createdAt)||a.id.localeCompare(b.id));
 return {isTeacher:teacher,studentId,boards,allowStudentPosts:(database.resource_options||[]).find(o=>o.id==='main')?.allowStudentPosts===true,posts,deliveries};
}
export function resourceOps(database,studentId,action,payload={},teacher=false){
 const actor=teacher?null:active(database,studentId);if(!teacher&&!actor)throw Error('다시 로그인해 주세요.');
 if(action==='list')return [];
 const at=new Date().toISOString(),up=(table,data)=>({table,id:data.id,data}),remove=(table,id)=>({table,id,remove:true});
 if(action==='options'){if(!teacher||typeof payload.allowStudentPosts!=='boolean')throw Error('선생님만 우리 반 담벼락 설정을 바꿀 수 있습니다.');return [up('resource_options',{id:'main',allowStudentPosts:payload.allowStudentPosts,boards:resourceBoards(database),updatedAt:at})];}
 if(action==='boards_save'){
  if(!teacher)throw Error('선생님만 보드를 만들거나 바꿀 수 있습니다.');
  const boards=validateResourceBoards(payload.boards),options=(database.resource_options||[]).find(row=>row.id==='main');
  const ops=[up('resource_options',{id:'main',allowStudentPosts:options?.allowStudentPosts===true,boards,updatedAt:at})];
  // 없어진 보드의 글은 남은 첫 보드로 옮겨 고아 글이 생기지 않게 한다.
  for(const post of database.resource_posts||[]){if(post.deletedAt||boards.some(board=>board.id===post.boardId))continue;ops.push(up('resource_posts',{...post,boardId:boards[0].id,updatedAt:at,version:(post.version||0)+1}));}
  return ops;
 }
 if(['post_save','post_delete'].includes(action)){
  if(!validId(payload.id))throw Error('글 정보를 확인해 주세요.');
  const old=(database.resource_posts||[]).find(row=>row.id===payload.id);
  if(!teacher&&(!resourceProjection(database,studentId).allowStudentPosts||old&&old.authorId!==studentId))throw Error('이 글을 바꿀 권한이 없습니다.');
  if(!old&&payload.version!==undefined||old&&payload.version!==old.version)throw Error('글이 바뀌었습니다. 새로고침한 뒤 다시 확인해 주세요.');
  if(action==='post_delete'){if(!old)throw Error('글을 찾을 수 없습니다.');return [remove('resource_posts',old.id)];}
  const content=resourceContent(payload);if(payload.pinned!==undefined&&typeof payload.pinned!=='boolean')throw Error('상단 고정 설정을 확인해 주세요.');
  if(payload.boardId!==undefined&&payload.boardId!==null&&!resourceBoards(database).some(board=>board.id===payload.boardId))throw Error('보드를 확인해 주세요.');
  return [up('resource_posts',{id:payload.id,...content,boardId:resourceBoardId(database,payload.boardId??old?.boardId),pinned:teacher?payload.pinned===true:old?.pinned||false,authorId:old?old.authorId:teacher?null:studentId,comments:resourceComments(old?.comments),createdAt:old?.createdAt||at,updatedAt:at,version:(old?.version||0)+1})];
 }
 if(action==='read'){
  const old=(database.resource_deliveries||[]).find(row=>row.id===payload.id&&row.studentId===studentId);if(!old||!actor||payload.version!==old.version)throw Error('자료가 바뀌었습니다. 새로 확인해 주세요.');return old.readAt?[]:[up('resource_deliveries',{...old,readAt:at})];
 }
 // 댓글: 같은 반 학생과 선생님이 달 수 있고, 지우기는 쓴 사람과 선생님만 한다.
 if(['comment_add','comment_delete'].includes(action)){
  if(!validId(payload.postId))throw Error('글 정보를 확인해 주세요.');
  const post=(database.resource_posts||[]).find(row=>row.id===payload.postId&&!row.deletedAt);
  if(!post)throw Error('글을 찾을 수 없습니다.');
  const comments=resourceComments(post.comments);
  if(action==='comment_add'){
   if(comments.length>=RESOURCE_COMMENT_LIMIT)throw Error('댓글이 가득 찼습니다. 오래된 댓글을 지운 뒤 다시 써 주세요.');
   const text=resourceCommentText(payload.text);
   const id=validId(payload.id)?payload.id:'c-'+at.replace(/\D/g,'').slice(4,18)+Math.random().toString(36).slice(2,6);
   const authorId=teacher?null:studentId;
   if(!teacher&&!actor)throw Error('다시 로그인해 주세요.');
   return [up('resource_posts',{...post,comments:[...comments,{id,authorId:authorId||'',text,createdAt:at}],updatedAt:at})];
  }
  const kept=comments.filter(comment=>comment.id===payload.commentId)[0];
  if(!kept)throw Error('댓글을 찾을 수 없습니다.');
  if(!teacher&&kept.authorId!==studentId)throw Error('이 댓글을 지울 권한이 없습니다.');
  return [up('resource_posts',{...post,comments:comments.filter(comment=>comment.id!==payload.commentId),updatedAt:at})];
 }
 if(!teacher)throw Error('선생님만 개인 자료를 배부하거나 바꿀 수 있습니다.');
 if(action==='delivery_delete'){const old=(database.resource_deliveries||[]).find(row=>row.id===payload.id);if(!old||payload.version!==old.version)throw Error('자료가 바뀌었습니다. 새로 확인해 주세요.');return [remove('resource_deliveries',old.id)];}
 if(action==='delivery_save'){
  if(!validId(payload.id)||!active(database,payload.studentId))throw Error('받을 학생을 확인해 주세요.');const old=(database.resource_deliveries||[]).find(row=>row.id===payload.id);if(!old&&payload.version!==undefined||old&&(payload.version!==old.version||payload.studentId!==old.studentId))throw Error('자료가 바뀌었습니다. 새로 확인해 주세요.');return [up('resource_deliveries',{id:payload.id,studentId:payload.studentId,...resourceContent(payload),batchId:old?.batchId||null,readAt:null,createdAt:old?.createdAt||at,updatedAt:at,version:(old?.version||0)+1})];
 }
 if(action==='distribute'){
  if(!validId(payload.batchId)||payload.batchId.length>90||!Array.isArray(payload.rows)||!payload.rows.length||payload.rows.length>500||new Set(payload.rows.map(row=>row.studentId)).size!==payload.rows.length)throw Error('받을 학생과 중복 행을 확인해 주세요.');
  const rows=payload.rows.map((row,index)=>{if(!active(database,row.studentId))throw Error('받을 학생을 확인해 주세요.');return {id:payload.batchId+':'+index,studentId:row.studentId,...resourceContent({title:payload.title,body:row.body,links:[]}),batchId:payload.batchId,readAt:null,createdAt:at,updatedAt:at,version:1};});
  if(rows.some(row=>!validId(row.id)))throw Error('배부 정보를 확인해 주세요.');
  const existing=(database.resource_deliveries||[]).filter(row=>row.batchId===payload.batchId);if(existing.length){if(rows.length===existing.length&&rows.every(row=>existing.some(old=>old.id===row.id&&old.studentId===row.studentId&&old.body===row.body&&old.title===row.title)))return [];throw Error('이미 사용한 배부 번호입니다.');}
  return rows.map(row=>up('resource_deliveries',row));
 }
 throw Error('처리 방법을 확인해 주세요.');
}
export function validateResources(database){
 for(const row of database.resource_options||[])if(row.id!=='main'||typeof row.allowStudentPosts!=='boolean')throw Error('우리 반 담벼락 설정 형식 오류');
 if((database.resource_options||[]).some(row=>row.boards!==undefined))validateResourceBoards((database.resource_options||[]).find(row=>row.id==='main').boards);
 const boards=resourceBoards(database);
 for(const table of RESOURCE_TABLES.slice(0,2))for(const row of database[table]||[]){resourceContent(row);if(table==='resource_posts'&&row.comments!==undefined&&(!Array.isArray(row.comments)||row.comments.length>RESOURCE_COMMENT_LIMIT||row.comments.some(comment=>!comment||typeof comment.id!=='string'||typeof comment.authorId!=='string'||typeof comment.text!=='string'||comment.text.length>RESOURCE_COMMENT_TEXT)))throw Error('우리 반 담벼락 댓글 형식 오류');if(!validId(row.id)||!Number.isSafeInteger(row.version)||row.version<1||typeof row.createdAt!=='string'||typeof row.updatedAt!=='string'||!Number.isFinite(Date.parse(row.createdAt))||!Number.isFinite(Date.parse(row.updatedAt)))throw Error('우리 반 담벼락 형식 오류');if(table==='resource_posts'&&(typeof row.pinned!=='boolean'||row.authorId!==null&&!database.students.some(s=>s.id===row.authorId)||row.boardId!==undefined&&row.boardId!==null&&(typeof row.boardId!=='string'||!boards.some(board=>board.id===row.boardId))))throw Error('우리 반 담벼락 작성자 오류');if(table==='resource_deliveries'&&(!database.students.some(s=>s.id===row.studentId)||row.readAt!==null&&typeof row.readAt!=='string'))throw Error('개인 자료 대상 오류');}
}
export const resourcePlainText=row=>[row.body,...(row.links||[]).map(link=>(link.label?link.label+'\n':'')+link.url)].filter(Boolean).join('\n');
export function resourcesMessage(error){const text=error?.message||String(error);return /(?:function|could not find).*resources/iu.test(text)?'우리 반 담벼락 저장 기능이 아직 준비되지 않았습니다. 관리자에게 알려 주세요.':/RESOURCE_AUTH/.test(text)?'다시 로그인해 주세요.':/RESOURCE_FORBIDDEN/.test(text)?'이 작업을 할 권한이 없습니다.':/RESOURCE_CONFLICT/.test(text)?'자료가 바뀌었습니다. 새로고침한 뒤 다시 확인해 주세요.':/RESOURCE_NOT_FOUND/.test(text)?'자료를 찾을 수 없습니다.':/RESOURCE_INVALID/.test(text)?'제목·내용·링크와 받을 학생을 확인해 주세요.':text;}
