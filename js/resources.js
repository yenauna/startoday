const activeStudents=database=>(database.students||[]).filter(student=>!student.deletedAt).sort((a,b)=>a.no-b.no);
export const RESOURCE_TABLES=['resource_posts','resource_deliveries','resource_options'];
export function resourceLinks(value=[]){
 if(!Array.isArray(value)||value.length>10)throw Error('링크는 10개까지 넣을 수 있습니다.');
 return value.map(link=>{if(!link||typeof link.url!=='string'||typeof link.label!=='string')throw Error('링크 이름과 주소를 확인해 주세요.');let url;try{url=new URL(link.url.trim());}catch{throw Error('http 또는 https로 시작하는 링크를 넣어 주세요.');}if(!['http:','https:'].includes(url.protocol)||url.username||url.password||url.href.length>2048||/[\u0000-\u0020\u007f]/u.test(link.url.trim())||link.label.length>100)throw Error('링크 이름과 주소를 확인해 주세요.');return {label:link.label.trim(),url:url.href};});
}
export function resourceContent(input){
 if(!input||typeof input.title!=='string'||typeof input.body!=='string')throw Error('제목과 내용을 확인해 주세요.');
 const title=input.title.trim(),body=input.body.replace(/\r\n?/g,'\n'),links=resourceLinks(input.links??[]);
 if(!title||title.length>100||body.length>20000||!body.trim()&&!links.length)throw Error('제목은 1~100자, 내용은 20000자 이내로 적거나 링크를 넣어 주세요.');
 return {title,body,links};
}
const active=(database,id)=>activeStudents(database).find(s=>s.id===id);
const validId=id=>typeof id==='string'&&/^[A-Za-z0-9_:-]{1,100}$/.test(id);
export function resourceProjection(database,studentId=null,teacher=false){
 if(!teacher&&!active(database,studentId))throw Error('다시 로그인해 주세요.');
 const author=id=>{const student=database.students.find(s=>s.id===id);return student?`${student.no}. ${student.name}`:'선생님';};
 const common=p=>({id:p.id,title:p.title,body:p.body,links:p.links,createdAt:p.createdAt,updatedAt:p.updatedAt,version:p.version});
 const posts=(database.resource_posts||[]).filter(p=>!p.deletedAt).map(p=>({...common(p),pinned:p.pinned,authorId:p.authorId,authorName:author(p.authorId),canEdit:teacher||p.authorId===studentId})).sort((a,b)=>Number(b.pinned)-Number(a.pinned)||Date.parse(b.createdAt)-Date.parse(a.createdAt)||a.id.localeCompare(b.id));
 const deliveries=(database.resource_deliveries||[]).filter(p=>!p.deletedAt&&(teacher||p.studentId===studentId)).map(p=>({...common(p),studentId:p.studentId,readAt:p.readAt,batchId:p.batchId,...(teacher?{studentName:author(p.studentId)}:{})})).sort((a,b)=>Date.parse(b.createdAt)-Date.parse(a.createdAt)||a.id.localeCompare(b.id));
 return {isTeacher:teacher,studentId,allowStudentPosts:(database.resource_options||[]).find(o=>o.id==='main')?.allowStudentPosts===true,posts,deliveries};
}
export function resourceOps(database,studentId,action,payload={},teacher=false){
 const actor=teacher?null:active(database,studentId);if(!teacher&&!actor)throw Error('다시 로그인해 주세요.');
 if(action==='list')return [];
 const at=new Date().toISOString(),up=(table,data)=>({table,id:data.id,data}),remove=(table,id)=>({table,id,remove:true});
 if(action==='options'){if(!teacher||typeof payload.allowStudentPosts!=='boolean')throw Error('선생님만 우리 반 담벼락 설정을 바꿀 수 있습니다.');return [up('resource_options',{id:'main',allowStudentPosts:payload.allowStudentPosts,updatedAt:at})];}
 if(['post_save','post_delete'].includes(action)){
  if(!validId(payload.id))throw Error('글 정보를 확인해 주세요.');
  const old=(database.resource_posts||[]).find(row=>row.id===payload.id);
  if(!teacher&&(!resourceProjection(database,studentId).allowStudentPosts||old&&old.authorId!==studentId))throw Error('이 글을 바꿀 권한이 없습니다.');
  if(!old&&payload.version!==undefined||old&&payload.version!==old.version)throw Error('글이 바뀌었습니다. 새로고침한 뒤 다시 확인해 주세요.');
  if(action==='post_delete'){if(!old)throw Error('글을 찾을 수 없습니다.');return [remove('resource_posts',old.id)];}
  const content=resourceContent(payload);if(payload.pinned!==undefined&&typeof payload.pinned!=='boolean')throw Error('상단 고정 설정을 확인해 주세요.');
  return [up('resource_posts',{id:payload.id,...content,pinned:teacher?payload.pinned===true:old?.pinned||false,authorId:old?old.authorId:teacher?null:studentId,createdAt:old?.createdAt||at,updatedAt:at,version:(old?.version||0)+1})];
 }
 if(action==='read'){
  const old=(database.resource_deliveries||[]).find(row=>row.id===payload.id&&row.studentId===studentId);if(!old||!actor||payload.version!==old.version)throw Error('자료가 바뀌었습니다. 새로 확인해 주세요.');return old.readAt?[]:[up('resource_deliveries',{...old,readAt:at})];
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
 for(const table of RESOURCE_TABLES.slice(0,2))for(const row of database[table]||[]){resourceContent(row);if(!validId(row.id)||!Number.isSafeInteger(row.version)||row.version<1||typeof row.createdAt!=='string'||typeof row.updatedAt!=='string'||!Number.isFinite(Date.parse(row.createdAt))||!Number.isFinite(Date.parse(row.updatedAt)))throw Error('우리 반 담벼락 형식 오류');if(table==='resource_posts'&&(typeof row.pinned!=='boolean'||row.authorId!==null&&!database.students.some(s=>s.id===row.authorId)))throw Error('우리 반 담벼락 작성자 오류');if(table==='resource_deliveries'&&(!database.students.some(s=>s.id===row.studentId)||row.readAt!==null&&typeof row.readAt!=='string'))throw Error('개인 자료 대상 오류');}
}
export const resourcePlainText=row=>[row.body,...(row.links||[]).map(link=>(link.label?link.label+'\n':'')+link.url)].filter(Boolean).join('\n');
export function resourcesMessage(error){const text=error?.message||String(error);return /(?:function|could not find).*resources/iu.test(text)?'우리 반 담벼락 저장 기능이 아직 준비되지 않았습니다. 관리자에게 알려 주세요.':/RESOURCE_AUTH/.test(text)?'다시 로그인해 주세요.':/RESOURCE_FORBIDDEN/.test(text)?'이 작업을 할 권한이 없습니다.':/RESOURCE_CONFLICT/.test(text)?'자료가 바뀌었습니다. 새로고침한 뒤 다시 확인해 주세요.':/RESOURCE_NOT_FOUND/.test(text)?'자료를 찾을 수 없습니다.':/RESOURCE_INVALID/.test(text)?'제목·내용·링크와 받을 학생을 확인해 주세요.':text;}
