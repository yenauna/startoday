import * as C from '../core.js';
import {render} from '../app.js';
import {store,state} from '../shared/state.js';
import {modal,closeModal} from './modal.js';
import {btn,dateField,esc,textarea,toast} from '../shared/ui.js';
import {icon} from './icons.js';

const scopeKey=()=>[store.mode,store.classId,store.user?.id||''].join(':');
const savedVersion=(database,date)=>{
 const n=(database.notices||[]).find(n=>n.date===date);if(!n)return 'null';
 const items=list=>(list||[]).map(i=>[i.key,i.sourceId,i.kind,i.date,i.text,!!i.includeMissing]);
 return JSON.stringify([n.updatedAt,n.deletedAt??null,n.lifeText,n.extraMemo,items(n.todayItems),items(n.futureItems)]);
};

export function openNoticeBoard(database,date=C.today(),draft=null,{onSave}={}){
 const scope=scopeKey(),usesStore=database===store.db,session=C.uid();
 const source=()=>usesStore&&scope===scopeKey()?store.db:database;
 const canEdit=()=>usesStore&&scope===scopeKey()&&['local','demo','cloud'].includes(store.mode)&&!state.studentUser&&!state.impersonatingStudentId&&state.viewMode!=='student'&&!store.archiveYear&&!store.partial;
 let notice=structuredClone(draft||C.noticeDraft(source(),date)),version=savedVersion(source(),date),editing=null,saving=false;
 const dialog=document.querySelector('#modal');
 const active=()=>dialog.open&&!!dialog.querySelector(`[data-notice-board-session="${session}"]`);
 const mark=()=>{dialog.classList.add('notice-board-modal');dialog.classList.toggle('notice-board-editing',!!editing);document.body.classList.add('notice-board-open');};
 const show=()=>{
  editing=null;
  modal('알림장 크게 보기',`<div class="notice-board-text" data-notice-board-session="${session}">${esc(C.noticeText(source(),notice))}</div>`,null,'저장','',{footer:canEdit()?btn('수정',()=>{if(!canEdit())return;editing=structuredClone(notice);version=savedVersion(source(),date);edit();},'notice-board-edit','aria-label="알림장 수정"'):''});
  mark();dialog.querySelector('.notice-board-edit')?.focus();
 };
 const itemFields=field=>editing[field].map((item,index)=>`<div class="notice-board-item-row"><div class="notice-board-item-fields">${field==='futureItems'?`<label>날짜${dateField(item.date,`data-board-date="${index}" min="${C.addDays(date, 1)}" aria-label="날짜" required`)}</label>`:''}<label><span class="sr-only">${field==='futureItems'?'미래 일정':'오늘'} 항목 ${index+1}</span><input type="text" data-board-item="${field}" data-index="${index}" value="${esc(item.text)}" maxlength="5000" required></label>${item.kind==='task'?`<label class="inline notice-missing-toggle"><input type="checkbox" data-board-missing="${field}" data-index="${index}" ${item.includeMissing?'checked':''}>미제출자 함께 적기</label>`:''}</div><div class="notice-board-item-actions">${field==='todayItems'?btn(icon('up'),()=>move(index,-1),'icon-button',`aria-label="오늘 ${index+1}번째 항목 위로" ${index===0?'disabled':''}`)+btn(icon('down'),()=>move(index,1),'icon-button',`aria-label="오늘 ${index+1}번째 항목 아래로" ${index===editing.todayItems.length-1?'disabled':''}`):''}${btn('삭제',()=>{editing[field].splice(index,1);edit();},'danger',`aria-label="${field==='futureItems'?'미래 일정':'오늘'} ${index+1}번째 항목 삭제"`)}</div></div>`).join('')||'<p class="muted">선택된 항목이 없습니다.</p>';
 const move=(index,delta)=>{const items=editing.todayItems;[items[index],items[index+delta]]=[items[index+delta],items[index]];edit();};
 const add=field=>{
  const id=C.uid();editing[field].push({key:'manual:'+id,sourceId:id,kind:'event',date:field==='todayItems'?date:C.addDays(date,1),text:''});edit();
  dialog.querySelector(`[data-board-item="${field}"][data-index="${editing[field].length-1}"]`)?.focus();
 };
 const edit=()=>{
  if(!canEdit()){show();return;}
  modal('알림장 수정',`<p class="notice-board-date">${esc(C.formatDate(date))}</p><p id="notice-board-error" role="alert" hidden></p><fieldset class="notice-board-fields" data-notice-board-session="${session}">${textarea('생활 문구','lifeText',editing.lifeText)}${['todayItems','futureItems'].map(field=>`<section class="notice-board-item-section"><div class="notice-section-head"><h3>${field==='todayItems'?'오늘':'미래 일정'}</h3>${btn('항목 추가',()=>add(field),'',`aria-label="${field==='todayItems'?'오늘':'미래 일정'} 항목 추가"`)}</div><div>${itemFields(field)}</div></section>`).join('')}${textarea('추가 전달사항','extraMemo',editing.extraMemo)}</fieldset>`,async(_data,form)=>{
   if(saving)return;saving=true;const fields=form.querySelector('fieldset'),error=form.querySelector('#notice-board-error'),pending=structuredClone(editing),cancel=form.querySelector('.dialog-foot button[type=button]');fields.disabled=true;if(cancel)cancel.disabled=true;
   try{
    let saved;
    await store.commit(current=>{
     if(!canEdit())throw Error('화면이 변경되었습니다. 알림장을 다시 열어 주세요.');
     if(savedVersion(current,date)!==version)throw Error('다른 창에서 이 알림장을 변경했습니다. 입력한 내용을 확인한 뒤 최신 알림장을 다시 열어 주세요.');
     const ops=C.noticeSaveOps(current,pending);saved=ops[0].data;return ops;
    });
    if(scope!==scopeKey())return;
    notice=structuredClone(saved);version=savedVersion(source(),date);onSave?.(structuredClone(saved));render();
    if(active())show();toast('알림장을 저장했습니다.');
   }catch(err){if(error.isConnected){error.hidden=false;error.textContent=err.message;}throw err;}
   finally{saving=false;if(fields.isConnected)fields.disabled=false;if(cancel?.isConnected)cancel.disabled=false;}
  },'저장','',{onCancel:()=>{if(!saving){const latest=savedVersion(source(),date);if(latest!==version){notice=C.noticeDraft(source(),date);version=latest;}show();}}});
  const form=dialog.querySelector('form');
  form.oninput=event=>{
   const el=event.target;if(['lifeText','extraMemo'].includes(el.name))editing[el.name]=el.value;
   if(el.dataset.boardItem)editing[el.dataset.boardItem][Number(el.dataset.index)].text=el.value;
   if(el.dataset.boardDate!==undefined)editing.futureItems[Number(el.dataset.boardDate)].date=el.value;
  };
  form.onchange=event=>{const el=event.target;if(el.dataset.boardMissing)editing[el.dataset.boardMissing][Number(el.dataset.index)].includeMissing=el.checked;};
  mark();form.querySelector('textarea')?.focus();
 };
 const sync=()=>{if(!active()||editing||scope!==scopeKey())return;const latest=savedVersion(source(),date);if(latest!==version){notice=C.noticeDraft(source(),date);version=latest;}if(dialog.querySelector('.notice-board-text')?.textContent!==C.noticeText(source(),notice))show();};
 const auth=()=>{if(scope!==scopeKey()&&active())closeModal();};
 const cleanup=()=>{
  observer.disconnect();window.removeEventListener('startoday-sync',sync);window.removeEventListener('startoday-auth',auth);dialog.removeEventListener('close',cleanup);
  if(!dialog.querySelector('[data-notice-board-session]')||!dialog.open){dialog.classList.remove('notice-board-modal','notice-board-editing');document.body.classList.remove('notice-board-open');}
 };
 const observer=new MutationObserver(()=>{if(!active())cleanup();});
 show();observer.observe(dialog,{childList:true});dialog.addEventListener('close',cleanup);window.addEventListener('startoday-sync',sync);window.addEventListener('startoday-auth',auth);
 return dialog;
}
