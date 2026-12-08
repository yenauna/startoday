import {render} from '../app.js';
import * as C from '../core.js';
import {commit,db,settings} from '../shared/data.js';
import {state,store} from '../shared/state.js';
import {btn,esc,run,toast} from '../shared/ui.js';
import {screenAction} from '../shared/lazy-screens.js';
const timetableEditor=(...args)=>screenAction('schedule','timetableEditor',...args);
const dayEditor=(...args)=>screenAction('schedule','dayEditor',...args);
let scheduleDragEvent=null;
export async function swapSlots(from,to){const ops=C.timetableMoveOps(db(),from,to);if(ops.length)await commit(ops,'시간표를 교체했습니다.');}
export function periodInfo(slot) {
  const catalog = C.subjectCatalog(db());
  const rule = db().subject_rules.find(x => x.code === slot?.subjectCode) || [...catalog.regular, ...catalog.special].find(x => x.code === slot?.subjectCode);
  let teacher = rule?.teacherName || '';
  if (rule?.teacherHistory?.length) {
    const versions = rule.teacherHistory.filter(h => h.from <= slot.date).sort((a, b) => b.from.localeCompare(a.from));
    teacher = versions[0]?.name || '';
  }
  return {
    rule,
    teacher: slot?.teacherOverride || teacher,
    location: slot?.locationOverride || rule?.location || '',
    type: slot?.type || rule?.defaultType || '일반'
  };
}
export const expandedScheduleDates=new Set();
let scheduleTab=null;
export function syncScheduleExpansionTab(tab){if(scheduleTab==='대시보드'&&tab!=='대시보드')expandedScheduleDates.clear();scheduleTab=tab;}
export const scheduleExpansionKey=date=>[store.mode,store.classId,store.user?.id||'',date].join(':');
export function expandSchedulePeriods(date,event){expandedScheduleDates.add(scheduleExpansionKey(date));if(event?.target?.closest('#modal'))screenAction('schedule','calendarDayDetails',date);else render();}
export function timeSlots(d, calendar = false, registeredOnly = false, audience = 'teacher') {
  // 좁은 달력 칸에서는 수업이 있는 교시만 한 줄로 보여 준다. '자세히'를 켜면 교시별 전체 줄이 나온다.
  const compact = calendar && !state.calendarFilters.detail;
  const visible=calendar||registeredOnly||audience!=='teacher'?[1,2,3,4,5,6]:C.timetableVisiblePeriods(db(),d,expandedScheduleDates.has(scheduleExpansionKey(d)));
  const lessonSlots = Array.from({
    length: 6
  }, (_, i) => {
    const p = i + 1,
      slot = db().timetables.find(t => t.date === d && t.period === p),
      info = periodInfo(slot),
      events = C.calendarEvents(db()).filter(e => e.date === d && e.period === p);
    if(!calendar&&!registeredOnly&&audience==='teacher'&&!visible.includes(p))return '';
    if (registeredOnly && !slot && !events.length) return '';
    // 달력 칸에는 실제 수업만 그린다. 빈 교시는 오른쪽 시간표 카드에서 채운다.
    if (calendar && !slot && !events.length) return '';
    const memo = slot?.publicMemo ?? slot?.memo ?? '';
    const privateMemo = audience === 'teacher' ? slot?.privateMemo || '' : C.sameDayMemo(slot, d);
    const teacherMemo = audience === 'teacher' ? slot?.teacherMemo || '' : '';
    const subject = slot ? calendar && !state.calendarFilters.detail ? info.rule?.label || slot.subjectCode[0] : slot.subjectCode : '';
    const time = settings().periodTimes?.[i] || C.DEFAULT_PERIOD_TIMES[i];
    const periodRow = compact ? `<span class="slot-period-row"><span class="slot-time">${p}</span></span>` : `<div class="slot-period-row"><span class="slot-time">${p}교시</span><small class="slot-clock">${esc(C.formatTimeRange(time))}</small></div>`;
    const memoIndicator = calendar && (memo || privateMemo || teacherMemo || events.length) ? '<sup class="slot-memo-indicator" aria-label="메모 있음">*</sup>' : '';
    const subjectTitle = subject ? `<strong class="subject-title">${esc(subject)}${memoIndicator}</strong>` : !calendar&&audience==='teacher'?'<span class="subject-title empty-lesson">+ 수업 등록</span>':'';
    const memoHtml = `${memo ? `<span class="slot-public-memo">${audience === 'teacher' ? '📢 ' : ''}${esc(memo)}</span>` : ''}${privateMemo ? `<span class="slot-same-day-memo">${esc(privateMemo)}</span>` : ''}${teacherMemo ? `<span class="slot-teacher-memo">🔒 ${esc(teacherMemo)}</span>` : ''}`;
    if (audience === 'classroom') return `<div class="slot${slot ? ' subject-color subject-stripe' : ''}" ${slot ? `style="${C.subjectColorStyle(info.rule || slot.subjectCode)}"` : ''}>${periodRow}<div class="slot-subject-row">${subjectTitle}<div class="slot-memos">${memoHtml}${events.map(event=>`<span class="slot-public-memo">${esc(event.title)}${event.description ? ' '+esc(event.description) : ''}</span>`).join('')}</div></div></div>`;
    const main = btn((calendar ? periodRow : '') + subjectTitle, () => {
      if (state.dragSlot) { const from=state.dragSlot;if(from===`${d}:${p}`)return;state.dragSlot=null;return swapSlots(from, `${d}:${p}`); }
      selectScheduleDay(d);timetableEditor(d,p);
    },'slot-main',slot?`draggable="true" data-drag="${d}:${p}"`:`aria-label="${p}교시 수업 등록"`);
    const eventLinks = events.map(event => event.id && db().events.some(row=>row.id===event.id) ? btn(esc(event.title)+(event.description ? `<small>${esc(event.description)}</small>` : ''),()=>{selectScheduleDay(d);dayEditor(d,'일정',null,event);},'slot-event-link timeline-event'+(event.isImportant!==false?' is-important':' is-ordinary'),`draggable="true" data-event-drag="${esc(event.id)}"`) : `<span class="slot-event-label">${esc(event.title)}</span>`).join('');
    return `<div class="slot${calendar ? ' calendar-lesson' : ''}${compact ? ' calendar-lesson-chip' : ''}${slot ? ' subject-color subject-stripe' : ''}" ${slot ? `style="${C.subjectColorStyle(info.rule || slot.subjectCode)}"` : ''} title="${esc(slot?.subjectCode || '')}" data-slot-card="${d}:${p}" data-drop="${d}:${p}">${calendar ? '' : periodRow}<div class="slot-subject-row">${main}<div class="slot-memos">${memoHtml}${eventLinks}</div></div></div>`;
  });
  return C.dayTimeline(db(), d).map(part => part.type === 'lesson' ? lessonSlots[part.period - 1] : part.events.length && (!calendar || state.calendarFilters.events) ? `<div class="timeline-slot timeline-${part.period}" data-timeline-period="${part.period}"><strong>${{
    0: '아침',
    7: '점심',
    8: '방과후'
  }[part.period]}</strong>${part.events.map(event => audience === 'classroom' ? `<div class="timeline-event">${esc(event.title)}${event.description ? `<small>${esc(event.description)}</small>` : ''}</div>` : btn(esc(event.title) + (event.description ? `<small>${esc(event.description)}</small>` : ''), () => {selectScheduleDay(d);dayEditor(d, '일정', null, event);}, 'timeline-event' + (event.isImportant !== false ? ' is-important' : ' is-ordinary'),db().events.some(e=>e.id===event.id)?`draggable="true" data-event-drag="${esc(event.id)}"`:'')).join('')}</div>` : '').join('')+(!calendar&&!registeredOnly&&audience==='teacher'&&visible.length<6?btn('+ 교시 추가',event=>expandSchedulePeriods(d,event),'schedule-add-period'):'');
}
export function selectScheduleDay(d) {
  state.date = d;
  state.calendarDate = d;
  render();
}
export function bindTimetableDrag(){
 document.querySelectorAll('[data-slot-card]').forEach(el=>{el.onclick=e=>{if(!e.target.closest('button,a,input,textarea,select,label')){e.stopPropagation();el.querySelector('.slot-main,.schedule-period-main')?.click();}};});
 document.querySelectorAll('[data-schedule-date]').forEach(el=>{el.onclick=e=>{if(!e.target.closest('button,a,input,textarea,select'))selectScheduleDay(el.dataset.scheduleDate);};});
 document.querySelectorAll('[data-drop]').forEach(el=>{
  el.ondragover=e=>{e.preventDefault();e.stopPropagation();if(e.dataTransfer)e.dataTransfer.dropEffect='move';};
  el.ondrop=e=>{e.preventDefault();e.stopPropagation();const target=el.dataset.drop,date=target.split(':')[0],source=e.dataTransfer?.getData('application/x-startoday-lesson')||state.dragSlot,eventId=e.dataTransfer?.getData('application/x-startoday-event')||scheduleDragEvent;state.dragSlot=null;scheduleDragEvent=null;
   if(eventId)run(async()=>{const ops=C.scheduleEventMoveOps(db(),eventId,date);if(ops.length)await commit(ops);selectScheduleDay(date);});
   else if(source)run(async()=>{await swapSlots(source,target.includes(':')?target:date+':'+source.split(':')[1]);selectScheduleDay(date);});
  };
 });
 document.querySelectorAll('[data-drag],[data-event-drag]').forEach(el=>{
  el.ondragstart=e=>{e.stopPropagation();const eventId=el.dataset.eventDrag;state.dragSlot=eventId?null:el.dataset.drag;scheduleDragEvent=eventId||null;e.dataTransfer.effectAllowed='move';e.dataTransfer.setData(eventId?'application/x-startoday-event':'application/x-startoday-lesson',eventId||state.dragSlot);e.dataTransfer.setData('text/plain',eventId||state.dragSlot);};
  el.ondragend=()=>{state.dragSlot=null;scheduleDragEvent=null;};
  el.onpointerdown=e=>{if(e.pointerType==='touch'&&el.dataset.drag){e.stopPropagation();el._touchTimer=setTimeout(()=>{state.dragSlot=el.dataset.drag;toast('이동할 교시를 누르세요.');},550);}};
  el.onpointerup=()=>clearTimeout(el._touchTimer);el.onpointercancel=()=>clearTimeout(el._touchTimer);
 });
}
