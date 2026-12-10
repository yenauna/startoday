import {render} from '../app.js';
import * as C from '../core.js';
import {db,commit,up} from '../shared/data.js';
import {btn,esc,input,checkbox,empty} from '../shared/ui.js';
import {modal,closeModal} from '../components/modal.js';
import {incidentDetail} from './records.js';
// 사건 카드에는 함께 묶인 기록의 학생·건수·최근 날짜를 요약해, 열어 보지 않아도 상태를 알 수 있게 한다.
function incidentLinkedRecords(incident) {
  return (db().records || []).filter(r => r.incidentId === incident.id && !r.deletedAt)
    .sort((a, b) => String(b.date).localeCompare(String(a.date)) || String(b.createdAt || '').localeCompare(String(a.createdAt || '')));
}
function incidentCardSummary(incident) {
  const records = incidentLinkedRecords(incident),
    names = [...new Set([...records.flatMap(r => r.studentIds || []), ...(incident.studentIds || [])])]
      .map(id => db().students.find(s => s.id === id && !s.deletedAt)?.name)
      .filter(Boolean),
    latest = records[0]?.date || null;
  return `<p class="incident-meta">${esc(incident.status || '진행중')} · 연결 기록 <strong>${records.length}</strong>건${latest ? ` · 최근 ${esc(C.formatDate(latest))}` : ''}</p><p class="incident-students">${names.length ? esc(names.join(' · ')) : '연결된 학생 없음'}</p>`;
}
export function incidentsView(){return `<div class="toolbar"><h2>사건</h2>${btn('사건 등록',()=>incidentTitleEditor())}</div><div class="incident-grid">${db().incidents.map(i=>`<article class="panel" data-incident-id="${esc(i.id)}"><div class="row between"><h3>${esc(i.title)}</h3>${btn('수정',()=>incidentTitleEditor(i))}</div>${incidentCardSummary(i)}<div class="row">${btn('기록 묶기',()=>incidentRecordsDialog(i))}${btn('타임라인',()=>incidentDetail(i.id))}</div></article>`).join('')||empty('아직 등록된 사건이 없습니다.','제목을 등록하고 기존 기록을 묶어 보세요.')}</div>`;}
function incidentTitleEditor(i=null){modal(i?'사건 제목 수정':'사건 등록',input('사건 제목','title',i?.title||'','text','required maxlength="120"'),async f=>{const title=f.get('title').trim();if(!title)throw Error('제목을 입력하세요.');await commit([up('incidents',{...(i||{id:C.uid(),date:C.today(),studentIds:[],status:'진행중',linkedIds:[],createdAt:C.now()}),title,updatedAt:C.now()})]);closeModal();render();});}
function incidentRecordsDialog(incident){
  // 묶을 기록은 최근 날짜부터 보여 주고, 이미 다른 사건에 묶인 기록도 함께 표시한다.
  const rows = (db().records || []).filter(r => !r.deletedAt)
    .sort((a, b) => String(b.date).localeCompare(String(a.date)) || String(b.createdAt || '').localeCompare(String(a.createdAt || '')));
  modal('기록 묶기 · '+incident.title,`<p>선택한 기록을 이 사건에 연결합니다. 선택을 해제하면 이 사건과의 연결만 해제됩니다.</p><div class="incident-record-picker">${rows.map(r=>`<label><input type="checkbox" name="recordIds" value="${esc(r.id)}" ${r.incidentId===incident.id?'checked':''}><span>${esc(C.formatDate(r.date))} · ${esc(r.studentIds.map(id=>db().students.find(s=>s.id===id)?.name||'나간 학생').join(', '))} · ${esc(r.text)}${r.incidentId&&r.incidentId!==incident.id?' (다른 사건에서 이동)':''}</span></label>`).join('')||'<p>등록된 기록이 없습니다.</p>'}</div>`,async f=>{const ids=new Set(f.getAll('recordIds')),records=db().records.filter(r=>ids.has(r.id)||r.incidentId===incident.id);await commit([...records.map(r=>up('records',{...r,incidentId:ids.has(r.id)?incident.id:null,updatedAt:C.now()})),up('incidents',{...incident,studentIds:[...new Set(db().records.filter(r=>ids.has(r.id)).flatMap(r=>r.studentIds))],updatedAt:C.now()})]);closeModal();render();});}
