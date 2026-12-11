import {academicArchive,archivedYears} from '../shared/year-archives.js';
import * as C from '../core.js';
import {store} from '../shared/state.js';
import {render} from '../app.js';
import {modal,closeModal} from '../components/modal.js';
import {$,btn,esc,opts,bindLater} from '../shared/ui.js';
export function yearArchivesDialog(chosen){
 if(store.partial||store.busy||store.syncLoading||store.fullLoad)throw Error('자료 준비·저장이 끝난 뒤 다시 열어 주세요.');
 const years=archivedYears(store.db);if(!years.length){modal('이전 학년도 열람','<p>보관된 이전 학년도가 없습니다.</p>');return;}
 let year=years.includes(Number(chosen))?Number(chosen):years[0],query='',student='',section='records',page=0;
 const dialog=document.querySelector('#modal');
 const scope=store.mode+':'+store.classId+':'+(store.user?.id||'');
 const auth=()=>{if(scope!==store.mode+':'+store.classId+':'+(store.user?.id||''))closeModal();};
 const end=()=>{store.archiveYear=null;window.removeEventListener('startoday-auth',auth);render();};
 window.addEventListener('startoday-auth',auth);
 dialog.addEventListener('close',end,{once:true});
 const draw=()=>{
  const data=academicArchive(store.db,year);store.archiveYear=year;
  const label=id=>{const s=data.students.find(row=>row.id===id);return s?`${s.no}. ${s.name}`:'보관 학생';};
  const result=()=>{
   const q=query.trim().toLocaleLowerCase(),match=text=>!q||String(text).toLocaleLowerCase().includes(q),hasStudent=r=>!student||r.studentId===student||r.studentIds?.includes(student);
   const roster=data.students.filter(s=>(!student||s.id===student)&&match(`${s.no} ${s.name} ${s.gender||''}`));
   let rows;
   if(section==='records')rows=data.records.filter(r=>hasStudent(r)&&match(`${r.text||''} ${r.action||''} ${r.counseling?.notes||''} ${r.studentIds.map(label).join(' ')} ${C.recordLabel(r)}`)).sort((a,b)=>b.date.localeCompare(a.date)).map(r=>`<article class="archive-entry"><header><strong>${esc(r.studentIds.map(label).join(', '))}</strong><small>${esc(C.formatDate(r.date))} · ${esc(C.recordLabel(r))}</small></header><p>${esc(r.text||'')}</p>${r.action?`<p class="muted">추가내용: ${esc(r.action)}</p>`:''}${r.counseling?.notes?`<p class="muted">상담: ${esc(r.counseling.notes)}</p>`:''}</article>`);
   else if(section==='attendance')rows=[...data.attendance.map(r=>({...r,title:label(r.studentId),detail:r.status||r.type||(r.excluded?'출결 제외':'출석')})),...data.assignmentStates.map(r=>({...r,title:label(r.studentId)+' · '+(data.assignments.find(a=>a.id===r.assignmentId)?.title||'과제'),detail:r.status})),...data.routineStates.map(r=>({...r,title:label(r.studentId)+' · '+(data.routines.find(a=>a.id===r.routineId)?.title||'매일 챙기기'),detail:r.status}))].filter(r=>hasStudent(r)&&match(`${r.title} ${r.detail} ${r.memo||''}`)).sort((a,b)=>b.date.localeCompare(a.date)).map(r=>`<article class="archive-entry"><strong>${esc(r.title)}</strong><small>${esc(C.formatDate(r.date))} · ${esc(r.detail||'')}</small>${r.memo?`<p>${esc(r.memo)}</p>`:''}</article>`);
   else rows=[...data.events.map(r=>({...r,heading:r.title,detail:r.description})),...data.timetables.map(r=>({...r,heading:`${r.period}교시 ${r.subjectCode}`,detail:[r.publicMemo??r.memo,r.privateMemo,r.teacherMemo].filter(Boolean).join(' · ')})),...data.incidents.filter(hasStudent).map(r=>({...r,heading:r.title,detail:[r.status,r.text,r.action,r.description].filter(Boolean).join(' · ')}))].filter(r=>match(`${r.heading} ${r.detail||''}`)).sort((a,b)=>b.date.localeCompare(a.date)).map(r=>`<article class="archive-entry"><strong>${esc(r.heading||'')}</strong><small>${esc(C.formatDate(r.date))}</small><p>${esc(r.detail||'')}</p></article>`);
   const total=rows.length,pages=Math.max(1,Math.ceil(total/50));page=Math.min(page,pages-1);
   return `<details class="archive-roster" open><summary>학생 명단 ${roster.length}명</summary><div>${roster.map(s=>`<span>${esc(s.no)}. ${esc(s.name)}</span>`).join('')||'<small>검색된 학생이 없습니다.</small>'}</div></details><p class="muted">검색 결과 ${total}건</p>${rows.slice(page*50,(page+1)*50).join('')||'<p class="muted">이 조건에 맞는 보관 자료가 없습니다.</p>'}${pages>1?`<nav class="archive-pages row" aria-label="보관 자료 페이지"><button type="button" data-archive-page="-1" ${page===0?'disabled':''}>이전</button><span>${page+1} / ${pages}</span><button type="button" data-archive-page="1" ${page>=pages-1?'disabled':''}>다음</button></nav>`:''}`;
  };
  modal('이전 학년도 열람',`<div class="archive-notice" role="status"><strong>${year}학년도 · 읽기 전용</strong><span>${esc(data.className)} · 수정·삭제할 수 없습니다.</span>${btn('현재 학년도로 돌아가기',closeModal,'archive-return')}</div><div class="archive-filters"><select id="archive-year" aria-label="보관 학년도">${opts(years.map(y=>[y,`${y}학년도`]),year)}</select><select id="archive-student" aria-label="보관 학생">${opts([['','전체 학생'],...data.students.map(s=>[s.id,`${s.no}. ${s.name}`])],student)}</select><select id="archive-section" aria-label="보관 자료 종류">${opts([['records','기록'],['attendance','과제·매일 챙기기·출결'],['events','일정·사건']],section)}</select><input id="archive-query" aria-label="보관 자료 검색" placeholder="학생 이름·내용 검색" value="${esc(query)}"></div><div id="archive-results">${result()}</div>${bindLater('archive-results','click',e=>{const step=e.target.closest('[data-archive-page]');if(step){page=Math.max(0,page+Number(step.dataset.archivePage));$('#archive-results').innerHTML=result();}})}${bindLater('archive-year','change',e=>{year=Number(e.target.value);student='';page=0;draw();})}${bindLater('archive-student','change',e=>{student=e.target.value;page=0;$('#archive-results').innerHTML=result();})}${bindLater('archive-section','change',e=>{section=e.target.value;page=0;$('#archive-results').innerHTML=result();})}${bindLater('archive-query','input',e=>{query=e.target.value;page=0;$('#archive-results').innerHTML=result();})}`);
 };
 draw();
}
