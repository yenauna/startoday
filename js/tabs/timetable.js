import {periodInfo,timeSlots,expandedScheduleDates,scheduleExpansionKey,expandSchedulePeriods,selectScheduleDay,swapSlots,bindTimetableDrag} from '../components/schedule-slots.js';
export {periodInfo,timeSlots,expandedScheduleDates,scheduleExpansionKey,expandSchedulePeriods,selectScheduleDay,swapSlots,bindTimetableDrag};
import { render, setScheduleManage } from '../app.js';
import {actionPopover} from '../components/action-popover.js';
import { closeModal, modal } from '../components/modal.js';
import * as C from '../core.js';
import { commit, db, settings, students, up } from '../shared/data.js';
import { state, store } from '../shared/state.js';
import { $, badge, btn, checkbox, esc, input, opts, run, select, textarea, toast, undoToast } from '../shared/ui.js';
import { assignmentActions, assignmentEditor, assignmentsView, completeAll, missionReviewDialog, scheduleAssignmentsCard } from './assignments.js';
import { routinesView, scheduleRoutinesCard } from './routines.js';
export function calendarDayDetails(date) {
  const events = C.calendarEvents(db()).filter(event => event.date === date);
  modal(C.formatDate(date) + ' · 시간표와 메모', timeSlots(date) + events.map(event => btn(esc(event.title) + (event.description ? `<small>${esc(event.description)}</small>` : ''), () => dayEditor(date, '일정', null, event), 'event')).join(''));
  bindTimetableDrag();
}
const SCHEDULE_FILTERS = [['time', '시간표'], ['events', '행사'], ['tasks', '과제'], ['routines', '매일 챙기기'], ['detail', '자세히']];
function eventPeriodLabel(period) {
  return period == null ? '' : period === 0 ? '아침' : period === 7 ? '점심' : period === 8 ? '방과후' : period + '교시';
}
function calendarEventPill(d, event) {
  return btn(esc(event.title) + (event.description ? `<small class="event-description">${esc(event.description)}</small>` : '') + (event.isDday ? ' ' + badge(C.dday(event.date)) : ''), () => {selectScheduleDay(d);dayEditor(d, '일정', null, event);}, 'event' + (event.isImportant !== false ? ' is-important' : ' is-ordinary'),db().events.some(e=>e.id===event.id)?`draggable="true" data-event-drag="${esc(event.id)}"`:'');
}
function calendarTaskPill(d, a) {
  const targets = students().filter(s => C.targeted(a, s.id) && !C.excluded(db(), s.id, d)),
    done = targets.filter(s => ['완료', '늦게완료', '면제'].includes(C.assignmentStatus(db(), a.id, d, s.id))).length;
  // 제출 과제(글·사진)는 진행도 대신 그 과제의 제출 내역·검토 창을 바로 연다.
  const mission = !a.isQuest && ['text', 'photo'].includes(a.submissionMode),
    pendingSubmissions = mission ? db().assignmentStates.filter(s => s.assignmentId === a.id && s.submissionStatus === 'submitted').length : 0;
  return `<div class="taskline">${btn(esc(a.title) + (mission ? ` <small>${pendingSubmissions ? '검토 ' + pendingSubmissions : '제출 과제'}</small>` : ` <small>${done}/${targets.length}</small>`), () => {
    state.date = d;
    state.calendarDate = d;
    render();
    if (mission) missionReviewDialog(a, d);else assignmentActions(a, d);
  }, 'task calendar-task' + (done < targets.length || pendingSubmissions ? ' has-incomplete' : ''))}</div>`;
}
function scheduleDayCell(d) {
  const filters = state.calendarFilters,
    events = C.calendarEvents(db()).filter(e => e.date === d && C.eventTimePeriod(e) == null),
    tasks = filters.tasks ? db().assignments.filter(a => !a.deletedAt && !a.isQuest && C.occurs(a, d)) : [],
    exempt = filters.routines ? db().routines.filter(r => !r.deletedAt && r.exceptions?.[d]?.exempt) : [];
  return `<div class="day schedule-day${d.slice(0, 7) !== state.calendarDate.slice(0, 7) ? ' faded' : ''}${d === C.today() ? ' today' : ''}${d === state.date ? ' selected-day' : ''}" data-schedule-date="${d}" data-drop="${d}">
    <div class="schedule-day-top">${btn(`<span>${Number(d.slice(-2))}${state.calendarMode === 'week' ? '일' : ''}</span>`, () => selectScheduleDay(d), 'day-head schedule-day-select', `aria-label="${esc(C.formatDate(d))} 선택" aria-pressed="${d === state.date}"`)}${btn('메모', () => {selectScheduleDay(d);calendarDayDetails(d);}, 'calendar-day-details', 'aria-label="메모 상세" title="메모 상세"')}${btn('＋', () => {selectScheduleDay(d);dayEditor(d);}, 'calendar-day-add', `aria-label="${esc(C.formatDate(d))} 일정 추가" title="일정 추가"`)}</div>
    ${filters.events ? events.map(e => calendarEventPill(d, e)).join('') : ''}
    ${filters.time ? timeSlots(d, true) : ''}
    ${tasks.map(a => calendarTaskPill(d, a)).join('')}
    ${exempt.length ? `<div class="routine-exempt-line">🚫 매일 챙기기 쉬는 날${exempt.length > 1 ? ` <small>${exempt.length}</small>` : ''}</div>` : ''}
  </div>`;
}
function scheduleEventRow(d, e) {
  const when = eventPeriodLabel(C.eventTimePeriod(e)) || '종일';
  return btn(`<span class="schedule-event-when">${when}</span><span class="schedule-event-body"><strong>${esc(e.title)}</strong>${e.description ? `<small>${esc(e.description)}</small>` : ''}</span>${e.isDday ? badge(C.dday(e.date)) : ''}`, () => {selectScheduleDay(d);dayEditor(d, '일정', null, e);}, 'schedule-event-row' + (e.isImportant !== false ? ' is-important' : ' is-ordinary'));
}
// 오른쪽 첫 카드: 선택 날짜의 행사와 교시별 시간표·메모.
function scheduleEventsCard() {
  const d = state.date,
    events = C.calendarEvents(db()).filter(e => e.date === d).sort((a, b) => (C.eventTimePeriod(a) ?? -1) - (C.eventTimePeriod(b) ?? -1));
  const visible=C.timetableVisiblePeriods(db(),d,expandedScheduleDates.has(scheduleExpansionKey(d)));
  const periods = visible.map(p => {
    const slot = db().timetables.find(t => t.date === d && t.period === p),
      info = periodInfo(slot),
      time = settings().periodTimes?.[p - 1] || C.DEFAULT_PERIOD_TIMES[p - 1],
      memo = slot?.publicMemo ?? slot?.memo ?? '',
      sameDayMemo = slot?.privateMemo || '',
      teacherMemo = slot?.teacherMemo || '';
    return `<div class="schedule-period${slot ? ' has-lesson' : ''}" data-drop="${d}:${p}" data-slot-card="${d}:${p}">${btn(`<span class="schedule-period-no">${p}</span>${slot?`<strong>${esc(slot.subjectCode)}</strong>`:'<span class="empty-lesson">+ 수업 등록</span>'}<small class="schedule-period-time">${esc(C.formatTimeRange(time))}</small>`, () => {
      if (state.dragSlot) {
        const from = state.dragSlot;
        if(from===`${d}:${p}`)return;
        state.dragSlot = null;
        swapSlots(from, `${d}:${p}`);
        return;
      }
      timetableEditor(d, p);
    }, 'schedule-period-main' + (slot ? '' : ' is-empty'), slot ? `style="${C.subjectColorStyle(info.rule || slot.subjectCode)}" draggable="true" data-drag="${d}:${p}"` : `aria-label="${p}교시 수업 등록"`)}${slot && (memo || sameDayMemo || teacherMemo) ? `<div class="schedule-period-memos">${memo ? `<span class="schedule-memo public" title="메모1 · 학생 공개">📢 ${esc(memo)}</span>` : ''}${sameDayMemo ? `<span class="schedule-memo same-day" title="메모2 · 당일 공개">🗒 ${esc(sameDayMemo)}</span>` : ''}${teacherMemo ? `<span class="schedule-memo teacher" title="메모3 · 교사 전용">🔒 ${esc(teacherMemo)}</span>` : ''}</div>` : ''}</div>`;
  }).join('');
  return `<section class="panel schedule-card schedule-card-events" aria-labelledby="schedule-events-title"><div class="schedule-card-head"><h3 id="schedule-events-title">일정 <small>${esc(C.formatDate(d))}</small></h3><div class="row schedule-card-actions">${btn('+ 일정', () => dayEditor(d), 'primary schedule-add')}</div></div>
    <div class="schedule-event-list">${events.map(e => scheduleEventRow(d, e)).join('') || '<p class="muted schedule-empty">등록된 일정이 없습니다.</p>'}</div>
    <h4 class="schedule-subhead">시간표</h4>
    <div class="schedule-periods">${periods}</div>${visible.length<6?btn('+ 교시 추가',event=>expandSchedulePeriods(d,event),'schedule-add-period'):''}
  </section>`;
}
function scheduleManagePanel() {
  const manage = state.scheduleManage;
  if (manage !== '과제' && manage !== '루틴') return '';
  return `<div class="schedule-manage" id="schedule-manage"><div class="schedule-manage-bar"><small>${esc(manage)} 전체 목록과 날짜별 관리 화면입니다. 닫으면 일정 화면으로 돌아갑니다.</small>${btn('닫기', () => setScheduleManage(''), 'schedule-manage-close')}</div>${manage === '과제' ? assignmentsView(true) : routinesView(true)}</div>`;
}
export function calendarView() {
  const first = state.calendarDate.slice(0, 7) + '-01',
    start = state.calendarMode === 'month' ? C.addDays(first, -((C.weekday(first) + 6) % 7)) : C.addDays(state.calendarDate, -((C.weekday(state.calendarDate) + 6) % 7)),
    days = C.weekdayCalendarDates(state.calendarDate,state.calendarMode);
  const heads = ['월', '화', '수', '목', '금'];
  const shiftMonth = amount => {
    const dt = new Date(first + 'T12:00Z');
    dt.setUTCMonth(dt.getUTCMonth() + amount);
    state.calendarDate = dt.toISOString().slice(0, 10);
    render();
  };
  return `<div class="toolbar schedule-toolbar"><div><h2>일정</h2><small>시간표·행사·과제·매일 챙기기를 한 화면에서 봅니다. 날짜를 누르면 오른쪽 카드가 그 날짜로 바뀝니다.</small></div><div class="row schedule-toolbar-nav">${btn('‹', () => {
    if (state.calendarMode === 'week') {
      state.calendarDate = C.addDays(state.calendarDate, -7);
      render();
    } else shiftMonth(-1);
  }, 'schedule-nav', 'aria-label="이전 기간"')}<strong class="schedule-period-title">${esc(state.calendarMode === 'month' ? state.calendarDate.slice(0, 7).replace('-', '.') : Number(start.slice(5,7))+'.'+Number(start.slice(8,10))+'~'+Number(C.addDays(start,4).slice(5,7))+'.'+Number(C.addDays(start,4).slice(8,10)))}</strong>${btn('›', () => {
    if (state.calendarMode === 'week') {
      state.calendarDate = C.addDays(state.calendarDate, 7);
      render();
    } else shiftMonth(1);
  }, 'schedule-nav', 'aria-label="다음 기간"')}${btn('오늘', () => {
    state.calendarDate = C.today();
    state.date = C.today();
    render();
  })}${btn(state.calendarMode === 'month' ? '주간 보기' : '월간 보기', () => {
    state.calendarMode = state.calendarMode === 'month' ? 'week' : 'month';
    render();
  })}${actionPopover('시간표 도구',[{label:'기본안 일괄 배포',action:bulkTimetable},{label:'시수 계산',action:hoursDialog}])}</div></div>
  <div class="row schedule-filters" role="group" aria-label="달력에 표시할 항목">${SCHEDULE_FILTERS.map(([key, label]) => btn(label, () => {
    state.calendarFilters[key] = !state.calendarFilters[key];
    render();
  }, 'schedule-filter' + (state.calendarFilters[key] ? ' is-on' : ''), `aria-pressed="${!!state.calendarFilters[key]}"`)).join('')}<small class="schedule-filter-hint">${state.calendarFilters.detail ? '수업을 드래그해 교체 · 터치는 길게 누른 후 대상 교시 선택' : '수업 칩을 끌어 교체 · 날짜를 눌러 오른쪽 카드에서 메모 확인'}</small></div>
  <p class="schedule-mobile-hint">달력은 옆으로 넘겨서 볼 수 있어요. 날짜를 누르면 아래 카드가 그 날짜로 바뀝니다.</p>
  <div class="schedule-unified${state.calendarMode === 'week' ? ' is-week' : ''}">
    <section class="panel schedule-calendar-panel" aria-label="통합 달력"><div class="table-wrap"><div class="calendar ${state.calendarMode === 'week' ? 'week' : ''}">${heads.map(h => `<div class="weekday">${h}</div>`).join('')}${days.map(scheduleDayCell).join('')}</div></div></section>
    <div class="schedule-side">${scheduleEventsCard()}${scheduleAssignmentsCard()}${scheduleRoutinesCard()}</div>
    ${scheduleManagePanel()}
  </div>`;
}
// 일정 등록 창에서 탭을 바꾸면 작성 중인 내용이 사라지므로, 고친 칸이 있으면 한 번 확인한다.
function hasEventDraft() {
  const form = $('#modal-form');
  if (!form) return false;
  return [...form.elements].some(field => {
    if (field.tagName === 'BUTTON' || field.type === 'hidden' || !field.name) return false;
    if (field.type === 'checkbox' || field.type === 'radio') return field.checked !== field.defaultChecked;
    if (field.tagName === 'SELECT') {
      const initial = field.querySelector('option[selected]') || field.options[0];
      return field.value !== (initial ? initial.value : '');
    }
    return 'defaultValue' in field ? field.value !== field.defaultValue : false;
  });
}
export function dayEditor(d, mode = '일정', period = 1, event = null) {
  if (event?.academic) {
    modal('학사일정', `<h3>${esc(event.title)}</h3><p>${esc(C.formatDate(event.date))}</p><p>${esc(event.description)}</p>${btn('학사일정 설정', () => {
      closeModal();
      state.tab = '설정';
      render();
    })}`);
    return;
  }
  if (mode === '과제') {
    closeModal();
    assignmentEditor(null, d);
    return;
  }
  if(mode==='수업'){modal(C.formatDate(d)+' · 수업 추가',`<p>수업을 추가할 교시를 선택하세요.</p><div class="row">${[1,2,3,4,5,6].map(p=>btn(p+'교시',()=>timetableEditor(d,p))).join('')}</div>`);return;}
  if (mode === '시간표') {
    timetableEditor(d, Number(period) || 1);
    return;
  }
  const r = event || {
    id: C.uid(),
    date: d,
    period: null,
    title: '',
    description: '',
    isDday: false,
    createdAt: C.now()
  };
  modal(C.formatDate(d) + ' · 일정 등록', `<div class="row event-entry-tabs" style="margin-bottom:18px">${['일정', '수업', '과제'].map(t => btn(t, () => {
    if (t !== mode && hasEventDraft() && !confirm('작성 중인 내용이 사라집니다. 다른 탭으로 이동할까요?')) return;
    dayEditor(d, t, period);
  }, mode === t ? 'primary' : '')).join('')}</div><div class="formgrid">${input('일정 이름', 'title', r.title, 'text', 'required')}${select('시간', 'period', [['', '종일'], [0, '아침'], ...[1, 2, 3, 4, 5, 6].map(p => [p, p + '교시']), [7, '점심'], [8, '방과후']], C.eventTimePeriod(r) ?? '')}<div class="span2">${textarea('설명', 'description', r.description)}</div>${checkbox('D-Day 표시', 'isDday', r.isDday)}${checkbox('중요 안내 (달력 알약 표시)', 'isImportant', r.isImportant !== false)}</div>`, async f => {
    const title = f.get('title').trim();
    if (!title) throw Error('일정 이름을 입력하세요.');
    await commit([up('events', {
      ...r,
      title,
      period: f.get('period') === '' ? null : Number(f.get('period')),
      timeOfDay: f.get('period') === '' ? 'all' : f.get('period') === '0' ? 'morning' : f.get('period') === '7' ? 'lunch' : f.get('period') === '8' ? 'after' : 'lesson',
      description: f.get('description'),
      isDday: !!f.get('isDday'),
      isImportant: !!f.get('isImportant')
    })]);
    closeModal();
  }, '저장', event ? btn('삭제', async () => {
    if (confirm('일정을 삭제할까요?')) {
      await commit([{
        table: 'events',
        id: r.id,
        remove: true
      }]);
      closeModal();
    }
  }, 'danger', 'aria-label="이 일정 삭제"') : '');
}
export function timetableEditor(d, p) {
  if (!Number.isInteger(p) || p < 1 || p > 6) throw Error('교시를 확인하세요.');
  const slot = db().timetables.find(t => t.date === d && t.period === p);
  const catalog = C.subjectCatalog(db());
  const regular = catalog.regular.filter(subject => subject.enabled !== false),
    special = catalog.special.filter(subject => subject.enabled !== false);
  const cleared = new Set();
  const memoField = (label, key, value) => `<label class="memo-field"><span>${label}${btn('✕ 내용 지우기', event => {
    event?.preventDefault();
    const field = $('#modal-form').elements[key];
    field.value = '';
    cleared.add(key);
    field.focus();
  }, 'memo-clear', `aria-label="${label} 내용 지우기"`)}</span><textarea name="${key}">${esc(value)}</textarea></label>`;
  const memoScope = () => `${store.mode}:${store.classId}:${state.viewMode}`;
  // 과목 선택도 메모와 같은 저장 버튼으로 저장한다. 버튼을 누르면 선택 상태만 바뀌고,
  // 아래 [저장]이 과목과 메모를 함께 저장한 뒤 창을 닫는다.
  let selectedSubject = slot?.subjectCode || '';
  const save = async (subjectCode, form) => {
    subjectCode = subjectCode || db().timetables.find(t => t.date === d && t.period === p)?.subjectCode || '';
    const old = db().timetables.find(t => t.date === d && t.period === p);
    const publicMemo = form.get('publicMemo') || '';
    const leadRaw = form.get('remindLeadMinutes');
    const leadMinutes = leadRaw === '' || leadRaw == null ? null : Math.max(1, Math.min(30, Number(leadRaw) || 0)) || null;
    const scope = memoScope(),
      fields = [...cleared].filter(key => !form.get(key) && (key === 'publicMemo' ? old?.publicMemo ?? old?.memo : old?.[key]));
    await commit([up('timetables', {
      ...old,
      id: old?.id || `${d}-${p}`,
      date: d,
      period: p,
      subjectCode,
      type: old?.type || '일반',
      memo: publicMemo,
      publicMemo,
      privateMemo: form.get('privateMemo') || '',
      teacherMemo: form.get('teacherMemo') || '',
      remindLeadMinutes: leadMinutes,
      remindMessage: (form.get('remindMessage') || '').trim(),
      updatedAt: C.now()
    })], '저장했습니다.');
    closeModal();
    if (fields.length && scope === memoScope()) undoToast('수업 메모를 지웠습니다.', async () => {
      const current = db().timetables.find(t => t.date === d && t.period === p);
      if (!current || current.id !== (old?.id || `${d}-${p}`) || current.subjectCode !== subjectCode || fields.some(key => current[key])) throw Error('메모가 변경되어 복구할 수 없습니다.');
      const next = {
        ...current,
        updatedAt: C.now()
      };
      for (const key of fields) {
        next[key] = key === 'publicMemo' ? old.publicMemo ?? old.memo ?? '' : old[key] || '';
        if (key === 'publicMemo') next.memo = next.publicMemo;
      }
      await commit([up('timetables', next)]);
    }, () => scope === memoScope());
  };
  const selectSubject = (code,event) => {
    selectedSubject = selectedSubject === code ? '' : code;
    const form = $('#modal-form');
    form?.querySelectorAll?.('.subject-choice').forEach(button => {
      const on = button.dataset.subjectCode === selectedSubject;
      button.classList.toggle('selected', on);
      button.setAttribute('aria-pressed', String(on));
    });
    $('#modal .subject-save-floating')?.remove?.();
    const anchor=event?.target?.closest?.('.subject-choice');if(!selectedSubject||!anchor||!form)return;
    const floating=document.createElement('button');floating.type='button';floating.className='primary subject-save-floating';floating.textContent='저장 및 닫기';floating.onclick=()=>{if(!form.querySelector('[type=submit]')?.disabled)form.requestSubmit();};anchor.after(floating);
  };
  const choices = subjects => subjects.map(subject => `<div class="subject-choice-cell">${btn(esc(subject.code), event => selectSubject(subject.code,event), 'subject-color subject-stripe subject-choice' + (subject.code === selectedSubject ? ' selected' : ''), `style="${C.subjectColorStyle(subject)}" data-subject-code="${esc(subject.code)}" aria-pressed="${subject.code === selectedSubject}"`)}</div>`).join('');
  modal(`${C.formatDate(d)} · ${p}교시 시간표`, `${C.gradeSubjectCodes(settings().grade).length ? `<div class="subject-grid">${choices(regular)}</div>` : '<p class="muted">설정-기본정보에서 학년을 설정하면 과목이 보입니다.</p>'}<details class="project-subjects" ${special.some(subject => subject.code === slot?.subjectCode) ? 'open' : ''}><summary>+ 특별·프로젝트 수업 ▾</summary><div class="subject-grid">${choices(special) || '<p class="muted">설정-과목·전담에서 특별 과목을 추가하세요.</p>'}</div></details><p class="muted">과목 옆 [저장 및 닫기]로 바로 저장하거나, 메모를 입력하고 아래 [저장]을 누르면 과목과 메모를 함께 저장하고 창을 닫습니다.</p><div class="formgrid"><label>수업 시작 미리 알림 (분)<input type="number" name="remindLeadMinutes" min="1" max="30" value="${slot?.remindLeadMinutes ?? ''}" placeholder="전담 5분 · 일반 1분"></label><label>알림 문구<input type="text" name="remindMessage" value="${esc(slot?.remindMessage || '')}" placeholder="전담 '줄 섭시다' · 일반 '자리에 앉읍시다'"></label></div><p class="muted">비워 두면 과목 구분에 맞는 기본값이 쓰입니다. 가까운 전담실은 3분처럼 교시마다 다르게 정할 수 있습니다. 수업 시작 1분 전부터 교실화면에 어두운 알림이 뜨고, 수업이 시작되면 사라집니다.</p>${memoField('메모1 : 학생 달력에도 기록되어 언제든 학생들이 볼 수 있음', 'publicMemo', slot?.publicMemo ?? slot?.memo ?? '')}${memoField("메모2 : 학생들은 당일 '오늘의 일정'과 교실화면에서만 볼 수 있음", 'privateMemo', slot?.privateMemo || '')}${memoField('메모3 : 교사만 볼 수 있음', 'teacherMemo', slot?.teacherMemo || '')}${slotEventEditorList(d,p)}`, f => save(selectedSubject, f), '저장', `${slot ? btn('이 교시 비우기', async () => {
    if (confirm('이 교시를 비울까요?')) {
      await commit([{
        table: 'timetables',
        id: slot.id,
        remove: true
      }]);
      closeModal();
    }
  }, 'danger') : ''}${btn('메모 지우기', () => {
    const form = $('#modal-form');
    for (const key of ['publicMemo', 'privateMemo', 'teacherMemo']) { form.elements[key].value = ''; cleared.add(key); }
    form.elements.publicMemo?.focus();
  }, 'danger')}`);
}
export function bulkTimetable() {
  const template = settings().weeklyTemplate || {};
  const subjects=[...C.subjectCatalog(db()).regular,...C.subjectCatalog(db()).special].filter(subject=>subject.enabled!==false);
  const days=['월','화','수','목','금'];
  const dialog=modal('주간 기본안 · 기간 일괄 배포', `<p class="muted">칸을 눌러 과목 카드를 고르세요. 저장 전까지 실제 시간표는 바뀌지 않습니다.</p><div class="bulk-template-grid"><table><thead><tr><th>교시</th>${days.map(x=>`<th>${x}</th>`).join('')}</tr></thead><tbody>${[1,2,3,4,5,6].map(p=>`<tr><th>${p}</th>${[1,2,3,4,5].map(w=>{const key=`${w}-${p}`,code=template[key]||'';return `<td><input type="hidden" name="slot-${key}" value="${esc(code)}">${btn(esc(subjects.find(r=>r.code===code)?.label||code||'비움'),()=>pick(key),'bulk-template-cell',`data-template-slot="${key}" aria-label="${days[w-1]}요일 ${p}교시: ${esc(code||'비움')}" aria-expanded="false"`)}</td>`;}).join('')}</tr>`).join('')}</tbody></table></div><section id="bulk-subject-picker" class="bulk-subject-picker" aria-label="기본안 과목 선택" hidden></section><div class="formgrid bulk-template-range">${input('배포 시작일','from',state.date,'date','required')}${input('배포 종료일','to',C.addDays(state.date,30),'date','required')}${checkbox('기존 시간표도 덮어쓰기','overwrite')}${checkbox('기본안만 저장 · 배포하지 않음','templateOnly')}</div>`, async f => {
    const tmpl = {};
    for (const [k, v] of f) if (k.startsWith('slot-')) tmpl[k.slice(5)] = v;
    const ops = [up('settings', {
      ...settings(),
      weeklyTemplate: tmpl
    })];
    if (!f.get('templateOnly')) {
      const range = C.dates(f.get('from'), f.get('to'));
      if (range.length > 370) throw Error('한 번에 1년 이내로 배포하세요.');
      for (const d of range) {
        const w = C.weekday(d);
        if (w < 1 || w > 5) continue;
        for (let p = 1; p <= 6; p++) {
          const code = tmpl[`${w}-${p}`],
            id = `${d}-${p}`,
            old = db().timetables.find(t => t.id === id);
          if (old && !f.get('overwrite')) continue;
          if (code) {
            const rule = db().subject_rules.find(s => s.code === code) || [...C.subjectCatalog(db()).regular, ...C.subjectCatalog(db()).special].find(s => s.code === code);
            ops.push(up('timetables', {
              id,
              date: d,
              period: p,
              subjectCode: code,
              type: rule?.defaultType || '일반',
              memo: '',
              locationOverride: null,
              teacherOverride: null,
              updatedAt: C.now()
            }));
          } else if (old && f.get('overwrite')) ops.push({
            table: 'timetables',
            id,
            remove: true
          });
        }
      }
      if (!confirm(`${ops.length - 1}개 수업 변경을 저장할까요?`)) return;
    }
    await commit(ops);
    closeModal();
  });
  dialog.classList.add('bulk-template-modal');
  let active='';
  const hidePicker=()=>{const picker=document.querySelector('#bulk-subject-picker');if(picker)picker.hidden=true;dialog.querySelector(`[data-template-slot="${active}"]`)?.setAttribute('aria-expanded','false');};
  const choose=code=>{const field=dialog.querySelector(`[name="slot-${active}"]`),cell=dialog.querySelector(`[data-template-slot="${active}"]`);if(!field||!cell)return;field.value=code;cell.textContent=subjects.find(r=>r.code===code)?.label||code||'비움';const [w,p]=active.split('-');cell.setAttribute('aria-label',`${days[Number(w)-1]}요일 ${p}교시: ${code||'비움'}`);hidePicker();cell.focus({preventScroll:true});};
  function pick(key){hidePicker();active=key;const picker=document.querySelector('#bulk-subject-picker'),current=dialog.querySelector(`[name="slot-${key}"]`).value;picker.innerHTML=`<div class="row between"><strong>${days[Number(key[0])-1]}요일 ${key.split('-')[1]}교시</strong>${btn('닫기',()=>{hidePicker();dialog.querySelector(`[data-template-slot="${active}"]`)?.focus();})}</div><div class="subject-grid">${subjects.map(subject=>btn(esc(subject.code),()=>choose(subject.code),'subject-color subject-stripe subject-choice'+(subject.code===current?' selected':''),`aria-pressed="${subject.code===current}" style="${C.subjectColorStyle(subject)}" data-template-subject="${esc(subject.code)}" title="${esc(subject.code)}"`)).join('')}${btn('비우기',()=>choose(''),'template-clear')}</div>`;picker.hidden=false;dialog.querySelector(`[data-template-slot="${key}"]`)?.setAttribute('aria-expanded','true');picker.querySelector('button')?.focus({preventScroll:true});picker.scrollIntoView({block:'nearest'});}
  const cancel=e=>{const picker=dialog.querySelector('#bulk-subject-picker');if(picker&&!picker.hidden){e.preventDefault();hidePicker();dialog.querySelector(`[data-template-slot="${active}"]`)?.focus({preventScroll:true});}};
  dialog.addEventListener('cancel',cancel);
  dialog.addEventListener('close',()=>{dialog.classList.remove('bulk-template-modal');dialog.removeEventListener('cancel',cancel);},{once:true});
}
export function hoursDialog(from, to) {
  if (typeof from !== 'string' || typeof to !== 'string') ({
    from,
    to
  } = C.hoursDefaultRange(settings(), C.today()));
  C.dates(from, to);
  const rows = db().subject_rules.map(subject => [subject.code, db().timetables.filter(slot => slot.date >= from && slot.date <= to && slot.subjectCode === subject.code).length]);
  modal('과목별 수업 시수', `<div class="hours-period row">${input('시작', 'from', from, 'date', 'required')}${input('종료', 'to', to, 'date', 'required')}${[1, 2].map(term => {
    const range = C.semesterRange(settings(), term);
    return btn(term + '학기', () => hoursDialog(range.from, range.to), '', range ? '' : 'disabled title="설정에서 학사일정을 먼저 등록하세요"');
  }).join('')}</div><p class="muted" style="margin:12px 0">저장된 실제 시간표의 과목 슬롯을 합산합니다. 교시 연계 행사는 수업 슬롯 자체를 바꾸지 않으므로, 수업을 대체한 경우 해당 슬롯도 변경해 주세요.</p><table class="hours-table"><thead><tr><th>과목</th><th>차시</th></tr></thead><tbody>${rows.map(([subject, count]) => `<tr><td>${esc(subject)}</td><td>${count}</td></tr>`).join('')}</tbody></table>`, f => hoursDialog(f.get('from'), f.get('to')), '다시 계산');
}

function slotEventEditorList(date, period) {
  const events = db().events.filter(event => event.date === date && C.eventTimePeriod(event) === period);
  return `<section class="slot-linked-events"><h3>이 교시의 일정</h3>${events.map(event => `<div class="slot-linked-event"><span>${esc(event.title)}</span>${btn('수정', () => dayEditor(date, '일정', null, event), '', `aria-label="${esc(event.title)} 수정"`)}${btn('삭제', async () => {
    if (!confirm('일정을 삭제할까요?')) return;
    await commit([{ table: 'events', id: event.id, remove: true }]);
    timetableEditor(date, period);
  }, 'danger', `aria-label="${esc(event.title)} 삭제"`)}</div>`).join('') || '<p class="muted">등록된 일정이 없습니다.</p>'}</section>`;
}
