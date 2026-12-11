import {switchField} from './switch.js';
import {state,store} from '../shared/state.js';
import * as C from '../core.js';
import {btn,esc,opts,toast,$} from '../shared/ui.js';
import {liquidCopy} from '../shared/liquid-copy.js';
import {modal,closeModal} from './modal.js';
import {icon} from './icons.js';
import {RESOURCE_IMAGE_ACCEPT,RESOURCE_FILE_ACCEPT,fileSizeLabel,uploadResourceAttachment,localResourceAttachment,removeResourceAttachments} from '../shared/resource-files.js';
import {resourceCopyLines} from '../shared/resource-import.js';
import {bulkView,resourceImportInput,resourceImportChange,resourceImportPaste,loadResourceFile} from './resource-bulk.js';
const states=new Map();
let activeContext=null;
const sameScope=(scope,data)=>scope+':'+(data.isTeacher?'teacher':data.studentId);
function model(scope,data){const key=sameScope(scope,data);if(!states.has(key))states.set(key,{section:'shared',boardId:null,search:'',paste:'',rows:[],title:'',batchId:C.uid(),error:''});return states.get(key);}
async function copy(text){try{await navigator.clipboard.writeText(text);}catch{const focused=document.activeElement,input=document.createElement('textarea');input.value=text;input.readOnly=true;input.style.cssText='position:fixed;opacity:0;pointer-events:none';document.body.append(input);input.select();try{if(!document.execCommand('copy'))throw Error('복사할 수 없습니다. 내용을 직접 선택해 복사해 주세요.');}finally{input.remove();focused?.focus({preventScroll:true});}}}
function linksMarkup(values){const links=values.flatMap(link=>{try{return C.resourceLinks([link]);}catch{return [];}});return links.length?`<ul class="resource-links">${links.map(link=>`<li><a href="${esc(link.url)}" target="_blank" rel="noopener noreferrer">${icon('link')}<span>${esc(link.label||link.url)}</span>${icon('external-link')}</a></li>`).join('')}</ul>`:'';}
function removeResource(data,row,act,personal){modal(personal?'개인 자료 삭제':'자료 삭제',`<p>‘${esc(row.title)}’${personal?' 배부 내역':' 글'}을 삭제할까요?</p>`,async()=>{await act(personal?'delivery_delete':'post_delete',{id:row.id,version:row.version});closeModal();},'삭제');}
// 사진·파일 붙이기: 목록은 편집 창 안에서만 다루고, 저장을 눌렀을 때 글과 함께 보낸다.
function attachmentChips(m){
 return m.attachments.length?`<ul class="resource-attachment-list">${m.attachments.map((item,index)=>`<li class="resource-attachment-chip" data-attachment="${esc(item.id)}"><span class="resource-attachment-kind" aria-hidden="true">${icon(item.kind==='image'?'image':'file')}</span><span class="resource-attachment-name">${esc(item.name)}</span><small>${esc(fileSizeLabel(item.size))}</small>${btn('✕',()=>{m.attachments.splice(index,1);drawAttachments(m);},'icon-button',`aria-label="${esc(item.name)} 빼기"`)}</li>`).join('')}</ul>`:'<p class="muted resource-attachment-empty">사진이나 파일을 아직 붙이지 않았습니다.</p>';
}
// 학생은 Supabase Auth로 로그인하지 않아 비공개 버킷에 올릴 수 없다(클라우드). 그래서 올리기 버튼은
// 선생님 화면과 체험·로컬 모드에만 보이고, 학생에게는 왜 없는지 한 줄로 알린다.
function drawAttachments(m){
 const box=$('#resource-attachments');if(!box)return;
 const upload=m.allowUpload!==false;
 box.innerHTML=`${attachmentChips(m)}${upload?`<div class="row resource-attachment-actions">${btn('사진 추가',()=>$('#resource-image-input').click(),'resource-attachment-pick')}${btn('파일 추가',()=>$('#resource-file-input').click(),'resource-attachment-pick')}<small class="muted">사진은 자동으로 줄여 올리고, 파일은 10MB까지 붙일 수 있어요.</small></div><input hidden type="file" id="resource-image-input" accept="${RESOURCE_IMAGE_ACCEPT}" multiple><input hidden type="file" id="resource-file-input" accept="${RESOURCE_FILE_ACCEPT}" multiple>`:'<small class="muted">글에 붙은 사진·파일은 볼 수만 있어요. 올리기는 선생님이 합니다.</small>'}<p class="resource-error" id="resource-attachment-error" role="status"></p>`;
 if(upload)bindAttachmentInputs(m);
}
let attachmentBusy=false;
function bindAttachmentInputs(m){
 for(const [selector,imageOnly] of [['#resource-image-input',true],['#resource-file-input',false]]){
  const field=$(selector);if(!field)continue;
  field.onchange=async()=>{
   const files=[...(field.files||[])];field.value='';
   const error=$('#resource-attachment-error');
   if(!files.length)return;
   if(attachmentBusy){if(error)error.textContent='사진·파일을 올리는 중입니다.';return;}
   attachmentBusy=true;
   try{
    for(const file of files){
     if(m.attachments.length>=6)throw Error('사진·파일은 6개까지 붙일 수 있습니다.');
     const image=/^image\//.test(file.type||'');
     if((imageOnly&&!image))throw Error('사진 파일만 고를 수 있습니다.');
     if(file.size>(image?C.RESOURCE_IMAGE_MAX:C.RESOURCE_ATTACHMENT_MAX))throw Error(`${esc(file.name)} 파일이 너무 큽니다.`);
     if(error)error.textContent='올리는 중… '+file.name;
     const cloud=store.mode==='cloud'&&store.client;
     const attachment=cloud?await uploadResourceAttachment(store.client,store.classId,m.postId,file,{imageOnly}):await localResourceAttachment(file);
     m.attachments.push(attachment);
     drawAttachments(m);
    }
    if($('#resource-attachment-error'))$('#resource-attachment-error').textContent='';
   }catch(err){if($('#resource-attachment-error'))$('#resource-attachment-error').textContent=err.message||'사진·파일을 올리지 못했습니다.';}
   finally{attachmentBusy=false;}
  };
 }
}
function editor(data,act,roster,row=null,personal=false,boardId=null){
 const m={title:row?.title||'',body:row?.body||'',links:structuredClone(row?.links||[]),attachments:structuredClone(row?.attachments||[]),pinned:!!row?.pinned,postId:row?.id||C.uid(),allowUpload:data.isTeacher||store.mode!=='cloud'};
 const drawLinks=()=>{const root=$('#resource-editor-links');if(!root)return;root.querySelectorAll('[data-action]').forEach(button=>{const action=button.dataset.action;state.actions.delete(action);});root.innerHTML=m.links.map((link,index)=>`<div class="resource-link-row"><label>링크 이름<input data-link-index="${index}" data-link-field="label" maxlength="100" value="${esc(link.label)}"></label><label>주소<input type="url" required data-link-index="${index}" data-link-field="url" maxlength="2048" value="${esc(link.url)}" autocapitalize="none" spellcheck="false"></label>${btn('×',()=>{m.links.splice(index,1);drawLinks();},'icon-button',`aria-label="${index+1}번째 링크 삭제"`)}</div>`).join('');};
 modal(personal?row?'개인 자료 수정':'개인 자료 배부':row?'자료 수정':'모두의 자료 올리기',`<div class="resource-editor">${personal?`<label>받을 학생<select id="resource-recipient" name="studentId" required ${row?'disabled':''}>${opts(roster.map(student=>[student.id,`${student.no}. ${student.name}`]),row?.studentId||roster[0]?.id)}</select></label>`:''}<label for="resource-title">제목<input id="resource-title" name="title" required maxlength="100" value="${esc(m.title)}"></label><label for="resource-body">내용<textarea id="resource-body" name="body" maxlength="20000" rows="6">${esc(m.body)}</textarea></label><div id="resource-editor-links"></div>${btn('링크 추가',()=>{if(m.links.length>=10)throw Error('링크는 10개까지 넣을 수 있습니다.');m.links.push({label:'',url:''});drawLinks();})}${personal?'':`<section class="resource-attachments-editor"><h3>사진·파일</h3><div id="resource-attachments"></div></section>`}${!personal&&data.isTeacher?switchField('상단 고정','pinned',m.pinned):''}<p id="resource-editor-error" class="resource-error" role="status"></p></div>`,async(form)=>{try{m.title=String(form.get('title'));m.body=String(form.get('body'));const content=C.resourceContent({...m,attachments:personal?[]:m.attachments});const postId=row?.id||m.postId;await act(personal?'delivery_save':'post_save',{...m,...content,pinned:form.has('pinned'),boardId:personal?undefined:(row?.boardId||boardId||undefined),id:postId,version:row?.version,...(personal?{studentId:row?.studentId||$('#resource-recipient').value}:{})});const removed=(row?.attachments||[]).filter(item=>!m.attachments.some(keep=>keep.id===item.id));if(removed.length&&store.mode==='cloud')await removeResourceAttachments(store.client,removed);closeModal();}catch(error){const box=$('#resource-editor-error');if(box)box.textContent=C.resourcesMessage(error);throw error;}},personal?'배부 저장':'글 저장');
 drawLinks();$('#resource-editor-links').oninput=event=>{const field=event.target;if(field.dataset.linkIndex)m.links[Number(field.dataset.linkIndex)][field.dataset.linkField]=field.value;};
 if(!personal)drawAttachments(m);
}
function copyableBody(row){
 return `<div class="resource-copy-lines">${resourceCopyLines(row.body).map(line=>`<div class="resource-copy-line"><p>${esc(line.text)}</p>${liquidCopy('복사',()=>copy(line.value),{icon:icon('copy'),cls:'resource-line-copy',attrs:`aria-label="${esc(row.title+' '+line.label+' 복사')}"`})}</div>`).join('')}</div>`;
}
function resourceImageDialog(item){
 modal(item.name||'사진',`<figure class="resource-image-view"><img src="${esc(item.url||'')}" alt="${esc(item.name)}">${item.path?`<figcaption><a href="${esc(item.url||'')}" target="_blank" rel="noopener noreferrer" download="${esc(item.name)}">원본 열기</a></figcaption>`:''}</figure>`);
}
function attachmentsMarkup(list=[]){
 const images=list.filter(item=>item.kind==='image'),files=list.filter(item=>item.kind!=='image');
 const imageGrid=images.length?`<div class="resource-image-grid">${images.map(item=>item.url?btn(`<img src="${esc(item.url)}" alt="${esc(item.name)}" loading="lazy" decoding="async">`,()=>resourceImageDialog(item),'resource-image','data-resource-image="'+esc(item.id)+'" aria-label="'+esc(item.name)+' 크게 보기"'):`<span class="resource-image is-missing">${esc(item.name)}<small>사진을 불러오지 못했어요</small></span>`).join('')}</div>`:'';
 const fileList=files.length?`<ul class="resource-files">${files.map(item=>`<li>${item.url?`<a href="${esc(item.url)}" target="_blank" rel="noopener noreferrer" download="${esc(item.name)}" data-resource-file="${esc(item.id)}">${icon('file')}<span>${esc(item.name)}</span><small>${esc(fileSizeLabel(item.size))}</small></a>`:`<span class="resource-file is-missing">${icon('file')}<span>${esc(item.name)}</span><small>다시 열 수 없어요</small></span>`}</li>`).join('')}</ul>`:'';
 return imageGrid||fileList?`<div class="resource-attachments">${imageGrid}${fileList}</div>`:'';
}
// 댓글: 쓴 사람과 선생님만 지울 수 있다. 남기는 즉시 서버(또는 체험 저장소)에 쌓인다.
function commentsMarkup(data,row,act){
 const comments=row.comments||[],viewer=data.studentId||'';
 return `<section class="resource-comments" data-resource-comments="${esc(row.id)}"><h4>댓글 <small>${comments.length}</small></h4><ul class="resource-comment-list">${comments.map(comment=>{
  const mine=data.isTeacher||(viewer&&comment.authorId===viewer);
  return `<li class="resource-comment" data-resource-comment="${esc(comment.id)}"><span class="resource-comment-who">${esc(comment.authorName)}</span><span class="resource-comment-text">${esc(comment.text)}</span>${mine?btn('✕',()=>deleteResourceComment(act,row.id,comment.id),'icon-button','aria-label="'+esc(comment.text.slice(0,20))+' 댓글 지우기"'):''}</li>`;
 }).join('')||'<li class="resource-comment-empty">아직 댓글이 없습니다.</li>'}</ul><form class="resource-comment-form" data-resource-comment-form="${esc(row.id)}"><input name="text" maxlength="500" required autocomplete="off" placeholder="댓글 남기기" aria-label="${esc(row.title)}에 댓글 남기기"><button type="submit">남기기</button></form></section>`;
}
async function deleteResourceComment(act,postId,commentId){
 if(!confirm('이 댓글을 지울까요?'))return;
 try{await act('comment_delete',{postId,commentId});renderCurrent();}catch(error){toast(C.resourcesMessage(error));}
}
function renderCurrent(){activeContext?.render?.();}
function resourceCard(data,row,act,roster,personal,query=''){
 const edit=personal?data.isTeacher:row.canEdit&&(data.isTeacher||data.allowStudentPosts),meta=personal?(data.isTeacher?row.studentName+' · ':'')+(row.readAt?'확인함':'아직 확인하지 않음'):row.authorName+(row.pinned?' · 상단 고정':'');
 return `<article class="resource-card" data-resource-id="${esc(row.id)}" data-resource-search="${esc([row.title,row.body,meta].join(' ').toLowerCase())}" ${query&&![row.title,row.body,meta].join(' ').toLowerCase().includes(query.trim().toLowerCase())?'hidden':''}><header><div><h3>${esc(row.title)}</h3><p class="muted">${esc(meta)} · ${esc(C.formatTimestamp(row.createdAt))}</p></div>${edit?`<div class="row">${btn(icon('edit'),()=>editor(data,act,roster,row,personal),'icon-button',`aria-label="${esc(row.title)} 수정"`)}${btn(icon('trash'),()=>removeResource(data,row,act,personal),'icon-button danger',`aria-label="${esc(row.title)} 삭제"`)}</div>`:''}</header>${personal?copyableBody(row):`<p class="resource-body">${esc(row.body)}</p>`}${personal?'':attachmentsMarkup(row.attachments||[])}${linksMarkup(row.links||[])}<footer class="row">${liquidCopy('복사',()=>copy(C.resourcePlainText(row)),{icon:icon('copy'),attrs:`aria-label="${esc(row.title)} 내용 복사"`})}${personal&&!data.isTeacher?(row.readAt?'<span class="resource-read">확인했어요</span>':btn('확인했어요',()=>act('read',{id:row.id,version:row.version}),'',`aria-label="${esc(row.title)} 확인했어요"`)):''}</footer>${personal?'':commentsMarkup(data,row,act)}</article>`;
}
// 보드 저장은 최신 schema.sql의 함수가 필요하다. 예전 DB에서는 권한 오류로 돌아오므로 안내를 바꾼다.
function boardsMessage(error) { return /RESOURCE_FORBIDDEN/.test(error?.message || '') ? '담벼락 보드를 쓰려면 Supabase에 최신 schema.sql을 반영해 주세요.' : C.resourcesMessage(error); }
const boardListOf = data => Array.isArray(data.boards) && data.boards.length ? data.boards : [{id:'main',name:'모두의 자료'}];
function boardPosts(data, boardId) { return data.posts.filter(post => post.boardId === boardId); }
// 보드(페이지)를 만들고 이름을 바꾸거나 지운다. 보드 목록은 한 번에 저장한다.
function boardDialog(data, act, render, board = null) {
  modal(board ? '보드 이름 바꾸기' : '새 보드 만들기', `<div class="resource-board-form"><label for="resource-board-name">보드 이름<input id="resource-board-name" name="name" required maxlength="40" value="${esc(board?.name || '')}" placeholder="예: 국어 자료, 수행평가 안내"></label><p class="muted">보드는 담벼락 안의 페이지입니다. 보드마다 글을 따로 모아 볼 수 있어요.</p><p id="resource-board-error" class="resource-error" role="status"></p></div>`, async form => {
    const name = String(form.get('name') || '').replace(/\s+/g, ' ').trim();
    if (!name) throw Error('보드 이름을 입력하세요.');
    const current = boardListOf(data).map(row => ({...row})),
      next = board ? current.map(row => row.id === board.id ? {...row, name} : row) : [...current, {id: 'board-' + C.uid().replace(/[^A-Za-z0-9_-]/g, ''), name}];
    try { await act('boards_save', {boards: next}); closeModal(); }
    catch (error) { const field = document.querySelector('#resource-board-error'); if (field) field.textContent = boardsMessage(error); throw error; }
  }, board ? '저장' : '만들기');
}
function removeBoard(data, act, board) {
  if (boardListOf(data).length <= 1) return toast('보드는 하나 이상 남겨 두어야 합니다.');
  const count = boardPosts(data, board.id).length;
  modal('보드 삭제', `<p>‘${esc(board.name)}’ 보드를 지울까요?</p>${count ? `<p class="muted">이 보드의 글 ${count}개는 첫 번째 보드로 옮겨집니다.</p>` : '<p class="muted">이 보드에는 글이 없습니다.</p>'}`, async () => {
    await act('boards_save', {boards: boardListOf(data).filter(row => row.id !== board.id)});
    closeModal();
  }, '삭제');
}
function boardCards(data, m, act, render) {
  const boards = boardListOf(data);
  return `<div class="resource-board-grid">${boards.map(board => {
    const count = boardPosts(data, board.id).length;
    return `<article class="resource-board-card" data-resource-board="${esc(board.id)}">${btn(`<span class="resource-board-icon" aria-hidden="true">${icon('book')}</span><strong>${esc(board.name)}</strong><small>글 ${count}개</small>`, () => { m.boardId = board.id; m.search = ''; render(); }, 'resource-board-open', `aria-label="${esc(board.name)} 보드 열기"`)}${data.isTeacher ? `<div class="row resource-board-tools">${btn(icon('edit'), () => boardDialog(data, act, render, board), 'icon-button', `aria-label="${esc(board.name)} 보드 이름 바꾸기"`)}${btn(icon('trash'), () => removeBoard(data, act, board), 'icon-button danger', `aria-label="${esc(board.name)} 보드 삭제"`)}</div>` : ''}</article>`;
  }).join('')}</div>${data.isTeacher ? btn('+ 새 보드', () => boardDialog(data, act, render), 'primary resource-board-add') : ''}`;
}
export function resourcesView(data,act,render,scope,roster=[]){
 if(!data)return `<section class="panel"><h2>우리 반 담벼락</h2><p>우리 반 담벼락을 불러오지 못했습니다.</p>${btn('다시 불러오기',()=>act('list'))}</section>`;
 const m=model(scope,data),personal=m.section==='personal',unread=data.deliveries.filter(row=>!row.readAt).length,boards=boardListOf(data);
 if(m.boardId&&!boards.some(board=>board.id===m.boardId))m.boardId=null;
 const board=m.boardId?boards.find(row=>row.id===m.boardId):null,
  canPost=data.isTeacher||data.allowStudentPosts,
  list=personal?data.deliveries:board?boardPosts(data,board.id):[];
 activeContext={key:sameScope(scope,data),m,data,act,render,roster};
 const sharedBody=board?`<div class="resource-board-head">${btn('← 모든 보드',()=>{m.boardId=null;m.search='';render();},'resource-board-back')}<div class="resource-board-title"><h3>${esc(board.name)}</h3><small>글 ${list.length}개</small></div>${data.isTeacher?`<div class="row resource-board-tools">${btn('이름 바꾸기',()=>boardDialog(data,act,render,board))}${btn('삭제',()=>removeBoard(data,act,board),'danger')}</div>`:''}</div>${data.isTeacher?switchField('학생도 올리기 허용','studentPosts',data.allowStudentPosts,'id="resource-student-posts"','resource-post-option'):''}<p class="muted">이 보드에 올린 글만 모아 봅니다. 복사하거나 링크를 열 수 있어요.</p><label class="resource-search-label" for="resource-search">이 보드에서 찾기<input type="search" id="resource-search" value="${esc(m.search)}" placeholder="제목·내용${data.isTeacher?'·학생':''}"></label><div class="resource-cards">${list.map(row=>resourceCard(data,row,act,roster,false,m.search)).join('')||'<p class="muted">이 보드에는 아직 글이 없습니다.</p>'}</div>`:`<p class="muted">보드를 골라 들어가면 그 보드의 글을 볼 수 있어요.${data.isTeacher?' 보드를 직접 만들고 이름을 바꿀 수 있습니다.':''}</p>${boardCards(data,m,act,render)}`;
 return `<section class="resources-page"><header class="toolbar"><h2>우리 반 담벼락</h2><div class="row">${btn('새로고침',()=>act('list'))}${personal?data.isTeacher?btn('개인 자료 배부',()=>editor(data,act,roster,null,true)):'' :board&&canPost?btn('자료 올리기',()=>editor(data,act,roster,null,false,board.id),'primary'):''}</div></header><div class="resource-sections row" role="group" aria-label="우리 반 담벼락 구역">${[['shared','모두의 자료'],['personal','나만의 자료']].map(([key,label])=>btn(esc(label)+(key==='personal'&&!data.isTeacher&&unread?` <span class="resource-unread">${unread}</span>`:''),()=>{m.section=key;m.search='';render();},'choice-chip',`aria-pressed="${m.section===key}" data-resource-section="${key}"`)).join('')}</div>${personal?`<p class="muted">${data.isTeacher?'학생별로 배부한 자료입니다. 수정하면 확인 표시가 지워집니다.':'나에게 배부된 자료만 보여요. 복사하거나 확인 표시를 남길 수 있어요.'}</p>${data.isTeacher?bulkView(m,act,roster,render):''}`:''}${personal?`<label class="resource-search-label" for="resource-search">자료 찾기<input type="search" id="resource-search" value="${esc(m.search)}" placeholder="제목·내용${data.isTeacher?'·학생':''}"></label><div class="resource-cards">${list.map(row=>resourceCard(data,row,act,roster,true,m.search)).join('')||'<p class="muted">아직 자료가 없습니다.</p>'}</div>`:sharedBody}</section>`;
}

// 다시 그린 직후의 첫 입력도 놓치지 않도록 위임한다.
document.addEventListener('input',event=>{
 const field=event.target,context=activeContext;if(!context||!field.closest?.('.resources-page'))return;const {m}=context;
 resourceImportInput(field,context);
 if(field.id==='resource-batch-title')m.title=field.value;
 if(field.id==='resource-search'){m.search=field.value;for(const card of document.querySelectorAll('[data-resource-search]'))card.hidden=!card.dataset.resourceSearch.includes(m.search.trim().toLowerCase());}
});
document.addEventListener('change',event=>{
 const field=event.target,context=activeContext;if(!context||!field.closest?.('.resources-page'))return;
 if(field.id==='resource-student-posts')context.act('options',{allowStudentPosts:field.checked}).catch(error=>{if(field.isConnected)field.checked=context.data.allowStudentPosts;toast(C.resourcesMessage(error));});
 resourceImportChange(field,context);
 if(field.id==='resource-file')loadResourceFile(field,context,()=>activeContext?.key===context.key&&!!document.querySelector('.resources-page'));
});
document.addEventListener('paste',event=>{const context=activeContext;if(context&&event.target.closest?.('.resources-page'))resourceImportPaste(event,context);});
// 댓글 남기기: 카드를 다시 그려도 동작이 살아 있도록 문서에 한 번만 붙인다.
document.addEventListener('submit',event=>{
 const form=event.target.closest?.('[data-resource-comment-form]');
 if(!form)return;
 event.preventDefault();
 const context=activeContext;
 if(!context)return;
 const input=form.querySelector('input[name=text]');
 const text=String(input?.value||'').trim();
 if(!text||text.length>500)return;
 input.disabled=true;
 Promise.resolve(context.act('comment_add',{postId:form.dataset.resourceCommentForm,id:C.uid(),text}))
  .catch(error=>{if(input.isConnected)input.disabled=false;toast(C.resourcesMessage(error));});
});
