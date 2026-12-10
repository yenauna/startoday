import {switchField} from './switch.js';
import {state} from '../shared/state.js';
import * as C from '../core.js';
import {btn,esc,opts,toast,$} from '../shared/ui.js';
import {liquidCopy} from '../shared/liquid-copy.js';
import {modal,closeModal} from './modal.js';
import {icon} from './icons.js';
import {parseResourceText,matchResourceRows} from '../shared/resource-import.js';
const states=new Map();
let activeContext=null;
const sameScope=(scope,data)=>scope+':'+(data.isTeacher?'teacher':data.studentId);
function model(scope,data){const key=sameScope(scope,data);if(!states.has(key))states.set(key,{section:'shared',search:'',paste:'',rows:[],title:'',batchId:C.uid(),error:''});return states.get(key);}
async function copy(text){try{await navigator.clipboard.writeText(text);}catch{const input=document.createElement('textarea');input.value=text;input.readOnly=true;input.style.cssText='position:fixed;opacity:0;pointer-events:none';document.body.append(input);input.select();const ok=document.execCommand('copy');input.remove();if(!ok)throw Error('복사할 수 없습니다. 내용을 직접 선택해 복사해 주세요.');}}
function linksMarkup(values){const links=values.flatMap(link=>{try{return C.resourceLinks([link]);}catch{return [];}});return links.length?`<ul class="resource-links">${links.map(link=>`<li><a href="${esc(link.url)}" target="_blank" rel="noopener noreferrer">${icon('link')}<span>${esc(link.label||link.url)}</span>${icon('external-link')}</a></li>`).join('')}</ul>`:'';}
function removeResource(data,row,act,personal){modal(personal?'개인 자료 삭제':'자료 삭제',`<p>‘${esc(row.title)}’${personal?' 배부 내역':' 글'}을 삭제할까요?</p>`,async()=>{await act(personal?'delivery_delete':'post_delete',{id:row.id,version:row.version});closeModal();},'삭제');}
function editor(data,act,roster,row=null,personal=false){
 const m={title:row?.title||'',body:row?.body||'',links:structuredClone(row?.links||[]),pinned:!!row?.pinned};
 const drawLinks=()=>{const root=$('#resource-editor-links');if(!root)return;root.querySelectorAll('[data-action]').forEach(button=>{const action=button.dataset.action;state.actions.delete(action);});root.innerHTML=m.links.map((link,index)=>`<div class="resource-link-row"><label>링크 이름<input data-link-index="${index}" data-link-field="label" maxlength="100" value="${esc(link.label)}"></label><label>주소<input type="url" required data-link-index="${index}" data-link-field="url" maxlength="2048" value="${esc(link.url)}" autocapitalize="none" spellcheck="false"></label>${btn('×',()=>{m.links.splice(index,1);drawLinks();},'icon-button',`aria-label="${index+1}번째 링크 삭제"`)}</div>`).join('');};
 modal(personal?row?'개인 자료 수정':'개인 자료 배부':row?'자료 수정':'모두의 자료 올리기',`<div class="resource-editor">${personal?`<label>받을 학생<select id="resource-recipient" name="studentId" required ${row?'disabled':''}>${opts(roster.map(student=>[student.id,`${student.no}. ${student.name}`]),row?.studentId||roster[0]?.id)}</select></label>`:''}<label for="resource-title">제목<input id="resource-title" name="title" required maxlength="100" value="${esc(m.title)}"></label><label for="resource-body">내용<textarea id="resource-body" name="body" maxlength="20000" rows="6">${esc(m.body)}</textarea></label><div id="resource-editor-links"></div>${btn('링크 추가',()=>{if(m.links.length>=10)throw Error('링크는 10개까지 넣을 수 있습니다.');m.links.push({label:'',url:''});drawLinks();})}${!personal&&data.isTeacher?switchField('상단 고정','pinned',m.pinned):''}<p id="resource-editor-error" class="resource-error" role="status"></p></div>`,async(form)=>{try{m.title=String(form.get('title'));m.body=String(form.get('body'));const content=C.resourceContent(m);await act(personal?'delivery_save':'post_save',{...m,...content,pinned:form.has('pinned'),id:row?.id||C.uid(),version:row?.version,...(personal?{studentId:row?.studentId||$('#resource-recipient').value}:{})});closeModal();}catch(error){$('#resource-editor-error').textContent=C.resourcesMessage(error);throw error;}},personal?'배부 저장':'글 저장');
 drawLinks();$('#resource-editor-links').oninput=event=>{const field=event.target;if(field.dataset.linkIndex)m.links[Number(field.dataset.linkIndex)][field.dataset.linkField]=field.value;};
}
function resourceCard(data,row,act,roster,personal,query=''){
 const edit=personal?data.isTeacher:row.canEdit&&(data.isTeacher||data.allowStudentPosts),meta=personal?(data.isTeacher?row.studentName+' · ':'')+(row.readAt?'확인함':'아직 확인하지 않음'):row.authorName+(row.pinned?' · 상단 고정':'');
 return `<article class="resource-card" data-resource-id="${esc(row.id)}" data-resource-search="${esc([row.title,row.body,meta].join(' ').toLowerCase())}" ${query&&![row.title,row.body,meta].join(' ').toLowerCase().includes(query.trim().toLowerCase())?'hidden':''}><header><div><h3>${esc(row.title)}</h3><p class="muted">${esc(meta)} · ${esc(C.formatTimestamp(row.createdAt))}</p></div>${edit?`<div class="row">${btn(icon('edit'),()=>editor(data,act,roster,row,personal),'icon-button',`aria-label="${esc(row.title)} 수정"`)}${btn(icon('trash'),()=>removeResource(data,row,act,personal),'icon-button danger',`aria-label="${esc(row.title)} 삭제"`)}</div>`:''}</header><p class="resource-body">${esc(row.body)}</p>${linksMarkup(row.links||[])}<footer class="row">${liquidCopy('복사',()=>copy(C.resourcePlainText(row)),{icon:icon('copy'),attrs:`aria-label="${esc(row.title)} 내용 복사"`})}${personal&&!data.isTeacher?(row.readAt?'<span class="resource-read">확인했어요</span>':btn('확인했어요',()=>act('read',{id:row.id,version:row.version}),'',`aria-label="${esc(row.title)} 확인했어요"`)):''}</footer></article>`;
}
function previewMarkup(m){return m.rows.length?`<p role="status">맞춘 학생 ${m.rows.filter(row=>!row.error).length}명 · 확인할 행 ${m.rows.filter(row=>row.error).length}개</p><div class="table-wrap"><table class="resource-preview"><thead><tr><th>입력한 학생</th><th>명단 확인</th><th>배부할 내용</th></tr></thead><tbody>${m.rows.map(row=>`<tr class="${row.error?'is-unmatched':''}"><td>${esc(row.target||'(비어 있음)')}</td><td>${esc(row.error||row.studentName)}</td><td>${esc(row.body)}</td></tr>`).join('')}</tbody></table></div>`:'<p class="muted">내용을 붙여 넣거나 파일을 고른 뒤 명단을 확인해 주세요.</p>';}
function bulkView(m,act,roster,render){
 return `<details class="resource-bulk" ${m.paste||m.rows.length?'open':''}><summary>학생별 자료 한꺼번에 배부</summary><p class="muted" id="resource-import-hint">번호 또는 이름, 탭, 내용 순서로 붙여 넣으세요. 첫 줄 제목은 있어도 됩니다. 동명이인은 번호로 구분하고, 첫 시트의 500행까지 읽습니다.</p><label for="resource-batch-title">배부 제목<input id="resource-batch-title" maxlength="100" value="${esc(m.title)}" placeholder="예: 인증번호 안내"></label><label for="resource-paste">학생별 내용<textarea id="resource-paste" rows="5" maxlength="2000000" aria-describedby="resource-import-hint" placeholder="1&#9;받을 내용&#10;2&#9;받을 내용">${esc(m.paste)}</textarea></label><div class="row">${btn('명단 맞춰 보기',()=>{m.paste=$('#resource-paste').value;m.rows=matchResourceRows(parseResourceText(m.paste),roster);m.batchId=C.uid();m.error='';render();})}${btn('CSV/XLSX 파일 고르기',()=>$('#resource-file').click())}<input hidden type="file" id="resource-file" accept=".csv,.xlsx"><span class="muted">5MB 이내 · 첫 시트</span></div><p class="resource-error" role="status">${esc(m.error)}</p><div id="resource-import-preview">${previewMarkup(m)}</div>${btn('확인한 학생에게 모두 배부',async()=>{m.title=$('#resource-batch-title').value;if(!m.rows.length||m.rows.some(row=>row.error))throw Error('명단이 맞지 않거나 중복된 행을 먼저 고쳐 주세요.');C.resourceContent({title:m.title,body:m.rows[0].body,links:[]});await act('distribute',{batchId:m.batchId,title:m.title,rows:m.rows.map(row=>({studentId:row.studentId,body:row.body}))});m.rows=[];m.paste='';m.title='';m.batchId=C.uid();render();toast('학생별 자료를 배부했습니다.');},'primary')}</details>`;
}
export function resourcesView(data,act,render,scope,roster=[]){
 if(!data)return `<section class="panel"><h2>자료실</h2><p>자료실을 불러오지 못했습니다.</p>${btn('다시 불러오기',()=>act('list'))}</section>`;
 const m=model(scope,data),personal=m.section==='personal',unread=data.deliveries.filter(row=>!row.readAt).length;
 activeContext={key:sameScope(scope,data),m,data,act,render,roster};
 const list=personal?data.deliveries:data.posts;
 return `<section class="resources-page"><header class="toolbar"><h2>자료실</h2><div class="row">${btn('새로고침',()=>act('list'))}${personal?data.isTeacher?btn('개인 자료 배부',()=>editor(data,act,roster,null,true)):'' :data.isTeacher||data.allowStudentPosts?btn('자료 올리기',()=>editor(data,act,roster),'primary'):''}</div></header><div class="resource-sections row" role="group" aria-label="자료실 구역">${[['shared','모두의 자료'],['personal','나만의 자료']].map(([key,label])=>btn(esc(label)+(key==='personal'&&!data.isTeacher&&unread?` <span class="resource-unread">${unread}</span>`:''),()=>{m.section=key;m.search='';render();},'choice-chip',`aria-pressed="${m.section===key}" data-resource-section="${key}"`)).join('')}</div>${data.isTeacher?switchField('학생도 올리기 허용','studentPosts',data.allowStudentPosts,'id="resource-student-posts"','resource-post-option'):''}${personal?`<p class="muted">${data.isTeacher?'학생별로 배부한 자료입니다. 수정하면 확인 표시가 지워집니다.':'나에게 배부된 자료만 보여요. 복사하거나 확인 표시를 남길 수 있어요.'}</p>${data.isTeacher?bulkView(m,act,roster,render):''}`:''}<label class="resource-search-label" for="resource-search">자료 찾기<input type="search" id="resource-search" value="${esc(m.search)}" placeholder="제목·내용${data.isTeacher?'·학생':''}"></label><div class="resource-cards">${list.map(row=>resourceCard(data,row,act,roster,personal,m.search)).join('')||'<p class="muted">아직 자료가 없습니다.</p>'}</div></section>`;
}

// 다시 그린 직후의 첫 입력도 놓치지 않도록 위임한다.
document.addEventListener('input',event=>{
 const field=event.target,context=activeContext;if(!context||!field.closest?.('.resources-page'))return;const {m}=context;
 if(field.id==='resource-paste'){m.paste=field.value;m.rows=[];m.importToken=(m.importToken||0)+1;$('#resource-import-preview').innerHTML=previewMarkup(m);}
 if(field.id==='resource-batch-title')m.title=field.value;
 if(field.id==='resource-search'){m.search=field.value;for(const card of document.querySelectorAll('[data-resource-search]'))card.hidden=!card.dataset.resourceSearch.includes(m.search.trim().toLowerCase());}
});
document.addEventListener('change',event=>{
 const field=event.target,context=activeContext;if(!context||!field.closest?.('.resources-page'))return;
 if(field.id==='resource-student-posts')context.act('options',{allowStudentPosts:field.checked}).catch(error=>{if(field.isConnected)field.checked=context.data.allowStudentPosts;toast(C.resourcesMessage(error));});
 if(field.id==='resource-file')loadResourceFile(field,context);
});
async function loadResourceFile(field,context){
 const chosen=field.files[0];if(!chosen)return;const {m,roster,render}=context,token=m.importToken=(m.importToken||0)+1;
 try{
  if(chosen.size>5*1024*1024)throw Error('파일은 5MB 이내로 올려 주세요.');let rows;
  if(/\.xlsx$/iu.test(chosen.name)){const {readResourceXlsx}=await import('../shared/resource-sheet.js');rows=readResourceXlsx(new Uint8Array(await chosen.arrayBuffer()));}
  else if(/\.csv$/iu.test(chosen.name)){const bytes=await chosen.arrayBuffer();let text;try{text=new TextDecoder('utf-8',{fatal:true}).decode(bytes);}catch{text=new TextDecoder('euc-kr').decode(bytes);}rows=parseResourceText(text);}
  else throw Error('CSV 또는 XLSX 파일을 골라 주세요.');
  if(!document.querySelector('.resources-page')||activeContext?.key!==context.key||m.importToken!==token)return;
  m.rows=matchResourceRows(rows,roster);m.paste=rows.map(row=>row.map(cell=>'"'+cell.replaceAll('"','""')+'"').join('\t')).join('\n');m.error='';m.batchId=C.uid();render();
 }catch(error){if(activeContext?.key===context.key&&m.importToken===token){m.error=error.message;m.rows=[];render();}}
}
