import {switchField} from './switch.js';
import {state} from '../shared/state.js';
import * as C from '../core.js';
import {btn,esc,opts,toast,$} from '../shared/ui.js';
import {liquidCopy} from '../shared/liquid-copy.js';
import {modal,closeModal} from './modal.js';
import {icon} from './icons.js';
import {resourceCopyLines} from '../shared/resource-import.js';
import {bulkView,resourceImportInput,resourceImportChange,resourceImportPaste,loadResourceFile} from './resource-bulk.js';
const states=new Map();
let activeContext=null;
const sameScope=(scope,data)=>scope+':'+(data.isTeacher?'teacher':data.studentId);
function model(scope,data){const key=sameScope(scope,data);if(!states.has(key))states.set(key,{section:'shared',boardId:null,search:'',paste:'',rows:[],title:'',batchId:C.uid(),error:''});return states.get(key);}
async function copy(text){try{await navigator.clipboard.writeText(text);}catch{const focused=document.activeElement,input=document.createElement('textarea');input.value=text;input.readOnly=true;input.style.cssText='position:fixed;opacity:0;pointer-events:none';document.body.append(input);input.select();try{if(!document.execCommand('copy'))throw Error('복사할 수 없습니다. 내용을 직접 선택해 복사해 주세요.');}finally{input.remove();focused?.focus({preventScroll:true});}}}
function linksMarkup(values){const links=values.flatMap(link=>{try{return C.resourceLinks([link]);}catch{return [];}});return links.length?`<ul class="resource-links">${links.map(link=>`<li><a href="${esc(link.url)}" target="_blank" rel="noopener noreferrer">${icon('link')}<span>${esc(link.label||link.url)}</span>${icon('external-link')}</a></li>`).join('')}</ul>`:'';}
function removeResource(data,row,act,personal){modal(personal?'개인 자료 삭제':'자료 삭제',`<p>‘${esc(row.title)}’${personal?' 배부 내역':' 글'}을 삭제할까요?</p>`,async()=>{await act(personal?'delivery_delete':'post_delete',{id:row.id,version:row.version});closeModal();},'삭제');}
function editor(data,act,roster,row=null,personal=false,boardId=null){
 const m={title:row?.title||'',body:row?.body||'',links:structuredClone(row?.links||[]),pinned:!!row?.pinned};
 const drawLinks=()=>{const root=$('#resource-editor-links');if(!root)return;root.querySelectorAll('[data-action]').forEach(button=>{const action=button.dataset.action;state.actions.delete(action);});root.innerHTML=m.links.map((link,index)=>`<div class="resource-link-row"><label>링크 이름<input data-link-index="${index}" data-link-field="label" maxlength="100" value="${esc(link.label)}"></label><label>주소<input type="url" required data-link-index="${index}" data-link-field="url" maxlength="2048" value="${esc(link.url)}" autocapitalize="none" spellcheck="false"></label>${btn('×',()=>{m.links.splice(index,1);drawLinks();},'icon-button',`aria-label="${index+1}번째 링크 삭제"`)}</div>`).join('');};
 modal(personal?row?'개인 자료 수정':'개인 자료 배부':row?'자료 수정':'모두의 자료 올리기',`<div class="resource-editor">${personal?`<label>받을 학생<select id="resource-recipient" name="studentId" required ${row?'disabled':''}>${opts(roster.map(student=>[student.id,`${student.no}. ${student.name}`]),row?.studentId||roster[0]?.id)}</select></label>`:''}<label for="resource-title">제목<input id="resource-title" name="title" required maxlength="100" value="${esc(m.title)}"></label><label for="resource-body">내용<textarea id="resource-body" name="body" maxlength="20000" rows="6">${esc(m.body)}</textarea></label><div id="resource-editor-links"></div>${btn('링크 추가',()=>{if(m.links.length>=10)throw Error('링크는 10개까지 넣을 수 있습니다.');m.links.push({label:'',url:''});drawLinks();})}${!personal&&data.isTeacher?switchField('상단 고정','pinned',m.pinned):''}<p id="resource-editor-error" class="resource-error" role="status"></p></div>`,async(form)=>{try{m.title=String(form.get('title'));m.body=String(form.get('body'));const content=C.resourceContent(m);await act(personal?'delivery_save':'post_save',{...m,...content,pinned:form.has('pinned'),boardId:personal?undefined:(row?.boardId||boardId||undefined),id:row?.id||C.uid(),version:row?.version,...(personal?{studentId:row?.studentId||$('#resource-recipient').value}:{})});closeModal();}catch(error){$('#resource-editor-error').textContent=C.resourcesMessage(error);throw error;}},personal?'배부 저장':'글 저장');
 drawLinks();$('#resource-editor-links').oninput=event=>{const field=event.target;if(field.dataset.linkIndex)m.links[Number(field.dataset.linkIndex)][field.dataset.linkField]=field.value;};
}
function copyableBody(row){
 return `<div class="resource-copy-lines">${resourceCopyLines(row.body).map(line=>`<div class="resource-copy-line"><p>${esc(line.text)}</p>${liquidCopy('복사',()=>copy(line.value),{icon:icon('copy'),cls:'resource-line-copy',attrs:`aria-label="${esc(row.title+' '+line.label+' 복사')}"`})}</div>`).join('')}</div>`;
}
function resourceCard(data,row,act,roster,personal,query=''){
 const edit=personal?data.isTeacher:row.canEdit&&(data.isTeacher||data.allowStudentPosts),meta=personal?(data.isTeacher?row.studentName+' · ':'')+(row.readAt?'확인함':'아직 확인하지 않음'):row.authorName+(row.pinned?' · 상단 고정':'');
 return `<article class="resource-card" data-resource-id="${esc(row.id)}" data-resource-search="${esc([row.title,row.body,meta].join(' ').toLowerCase())}" ${query&&![row.title,row.body,meta].join(' ').toLowerCase().includes(query.trim().toLowerCase())?'hidden':''}><header><div><h3>${esc(row.title)}</h3><p class="muted">${esc(meta)} · ${esc(C.formatTimestamp(row.createdAt))}</p></div>${edit?`<div class="row">${btn(icon('edit'),()=>editor(data,act,roster,row,personal),'icon-button',`aria-label="${esc(row.title)} 수정"`)}${btn(icon('trash'),()=>removeResource(data,row,act,personal),'icon-button danger',`aria-label="${esc(row.title)} 삭제"`)}</div>`:''}</header>${personal?copyableBody(row):`<p class="resource-body">${esc(row.body)}</p>`}${linksMarkup(row.links||[])}<footer class="row">${liquidCopy('복사',()=>copy(C.resourcePlainText(row)),{icon:icon('copy'),attrs:`aria-label="${esc(row.title)} 내용 복사"`})}${personal&&!data.isTeacher?(row.readAt?'<span class="resource-read">확인했어요</span>':btn('확인했어요',()=>act('read',{id:row.id,version:row.version}),'',`aria-label="${esc(row.title)} 확인했어요"`)):''}</footer></article>`;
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
