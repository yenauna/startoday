import {registerReloadGuard} from '../shared/pwa.js';
import {teacherPending} from '../shared/teacher-pending.js';
import {heroProgressDots} from '../components/hero-progress.js';
import {screenAction} from '../shared/lazy-screens.js';
import {quickInput} from '../components/header.js';
import {classScoreDashboard} from '../components/class-score.js';
import { createFormatCards } from '../components/format-cards.js';
import { render, navigate } from '../app.js';
import * as C from '../core.js';
import { commit, db, settings, students, up } from '../shared/data.js';
import { state, store } from '../shared/state.js';
import { $, badge, bindLater, btn, empty, esc, toast, input, select, textarea, multiple, run, registerUndo } from '../shared/ui.js';
import { modal, closeModal } from '../components/modal.js';
const taskQuickStatus=(...args)=>screenAction('assignments','taskQuickStatus',...args);
import {newRecord} from '../shared/record-draft.js';
const setRoutine=(...args)=>screenAction('routines','setRoutine',...args);
const studentDetail=(...args)=>screenAction('students','studentDetail',...args);
import {periodInfo,timeSlots} from '../components/schedule-slots.js';
const dayEditor=(...args)=>screenAction('schedule','dayEditor',...args);
export function weekSummary() {
  const start = C.addDays(state.date, -((C.weekday(state.date) + 6) % 7)),
    end = C.addDays(start, 4);
  return [...C.upcomingWeekEvents(db(), state.date).filter(e => !e.isDday).map(e => `${e.title}${e.description ? ' · ' + e.description : ''}`), ...db().timetables.filter(t => t.date > state.date && t.date <= end && periodInfo(t).type !== '일반').map(t => `${t.period}교시 ${t.subjectCode} ${periodInfo(t).type}`)].join(' · ') || '';
}
export function demoResetButton() {
  return store.mode === 'demo' ? btn('체험 자료 초기화', () => {
    if (!confirm('가상 체험 자료를 초기 상태로 리셋하시겠습니까?')) return;
    localStorage.removeItem('startoday-demo-v1');
    store.db = null;
    store.demo();
    state.selected = [];
    render();
  }, 'demo-reset') : '';
}
export function dashboard() {
  if (state.dashMode !== 'normal') return checkView();
  const list = C.orderedClassStudents(db(),students(),dashboardOrder(),state.date);
  const completed = list.filter(s => !isUnfinished(s.id, state.date) && !C.excluded(db(), s.id, state.date)).length;
  const absent=list.filter(s=>C.excluded(db(),s.id,state.date)).length;
  const heroControls=`<div class="constellation-date-controls"><span class="date-control"><span class="date-display" aria-hidden="true">${state.date===C.today()?'오늘':esc(C.formatDate(state.date))}</span><input aria-label="대시보드 날짜" type="date" value="${state.date}" id="dash-date"></span></div>`;
  const heroSummary=`<div class="constellation-summary" aria-label="오늘 학급 요약">${heroControls}<span>오늘 함께하는 학생 ${list.length-absent}명 (결석 ${absent}명)</span><span>오늘 남긴 기록 ${db().records.filter(r=>r.date===state.date).length}건</span></div>`;
  // 날짜·함께하는 학생·기록 수와 출석 학생의 완료 도트를 얇은 요약 바에 모은다.
  // 그래서 아래 알림장·일정과 학생 카드가 화면 위로 올라와 한눈에 들어온다.
  const heroBar=`<section class="constellation-hero dashboard-hero-bar" aria-label="오늘 학급 요약 바" data-progress-done="${completed}" data-progress-total="${list.length-absent}">${heroSummary}${heroProgressDots(completed,list.length-absent)}</section>`;
  const composer=quickInput();
  const pending=teacherPending(db());
  const alerts=pending.total?`<nav class="dashboard-pending" aria-label="처리 대기 알림"><strong>처리 대기 ${pending.total}건</strong>${[[pending.praise,'칭찬요청','광장/칭찬·신고'],[pending.reports,'신고','광장/칭찬·신고'],[pending.songs,'노래 신청','광장/노래 신청'],[pending.books,'책방 관리','광장/책방']].filter(([count])=>count).map(([count,label,route])=>btn(`${label} ${count}`,()=>navigate(route),'pending-review-chip')).join('')}</nav>`:'';
  return `${alerts}${classScoreDashboard()}<div class="dashboard-top-grid ${composer?'has-quick-composer':''}">${heroBar}${composer}${announcementEditor()}<section class="panel dashboard-schedule"><div class="row between"><div class="row dashboard-today-events"><strong>오늘 일정</strong>${C.calendarEvents(db()).filter(e => e.date === state.date && C.eventTimePeriod(e) == null).map(e => btn(esc(e.title) + (e.description ? `<small class="event-description">${esc(e.description)}</small>` : ''), () => dayEditor(state.date, '일정', null, e), 'event')).join('') || '<small class="muted today-events-empty">종일 일정이 없습니다.</small>'}${C.calendarEvents(db()).filter(e => e.isDday).sort((a, b) => a.date.localeCompare(b.date)).map(e => badge(e.title + ' ' + C.dday(e.date, state.date))).join('')}</div>${btn('+ 일정', () => dayEditor(state.date))}</div><div class="schedule registered-schedule" style="margin-top:12px">${timeSlots(state.date, false, false)}</div>${weekSummary() ? `<div class="ticker">${esc(weekSummary())}</div>` : ''}</section></div><div class="toolbar"><strong>우리 반 학생 <span class="muted">${list.length}명</span></strong><div class="row dashboard-student-controls">${btn(state.compact ? '자세히' : '간단히', () => {
    state.compact = !state.compact;
    render();
  })}${btn('체크', () => {
    state.dashMode = 'check';
    enterChecklist();
    render();
  })}${btn('출결', () => {
    state.dashMode = 'attendance';
    render();
  })}<label class="dashboard-order-control"><select aria-label="학생 보기 순서" id="dashboard-order">${[['number','번호순'],['stars','별 많은 순'],['attention','관심 필요'],['seats','자리대로']].map(([key,label])=>`<option value="${key}" ${dashboardOrder()===key?'selected':''}>${label}</option>`).join('')}</select></label></div></div><section class="${state.compact ? 'compact' : ''}">${dashboardStudents(list)}</section>${!list.length ? empty('아직 등록된 학생이 없습니다.', '설정에서 명단을 붙여 넣거나 학생을 추가하세요.') : ''}${bindLater('dashboard-order','change',e=>setDashboardOrder(e.target.value))}${bindLater('dash-date', 'change', e => {
    state.date = e.target.value || C.today();
    render();
  })}`;
}
export function isUnfinished(id, d) {
  if (C.excluded(db(), id, d)) return false;
  return C.dashboardPending(db(), id, d).length > 0 || C.pendingRoutines(db(), id, d).length > 0;
}
export function studentCard(s) {
  const missing = C.dashboardPending(db(), s.id, state.date),
    ex = C.excluded(db(), s.id, state.date),
    score = C.cumulativeScores(db(), s.id, state.date),
    routines = C.pendingRoutines(db(), s.id, state.date);
  const unfinished = isUnfinished(s.id,state.date);
  const id = String(++state.actionNo);
  state.actions.set(id, event => {
    if(event?.target?.closest?.('button,a,input,select,textarea'))return;
    state.selected = state.selected.includes(s.id) ? state.selected.filter(x => x !== s.id) : [...state.selected, s.id];
    render();
  });
  return `<article role="button" tabindex="0" data-student-id="${esc(s.id)}" aria-pressed="${state.selected.includes(s.id)}" aria-description="${ex?'제외':unfinished?'미완료 과제 또는 루틴이 있습니다.':'오늘 할 일을 모두 마쳤습니다.'}" data-action="${id}" class="student ${unfinished ? 'unfinished' : ''} ${missing.length ? 'has-pending' : ''} ${state.selected.includes(s.id) ? 'selected' : ''} ${ex ? 'excluded' : ''}"><div class="student-head"><strong>${esc(s.no+'. '+s.name)}</strong>${btn('⋯', () => studentDetail(s.id), 'student-detail-open', 'aria-label="' + esc(s.name) + ' 상세 보기"')}${ex ? badge('제외') : ''}<span class="score" aria-label="누적 별 ${score.total}개"><span class="score-star" aria-hidden="true">${C.scoreStar()}</span><strong class="score-total">${score.total}</strong></span></div><div class="pending-tasks">${missing.slice(0, 2).map(({
    assignment: a,
    date: d
  }) => btn(esc(a.title), () => taskQuickStatus(a, d, s.id), 'task ' + (d < state.date ? 'overdue' : ''))).join('')}${missing.length > 2 ? btn('+ ' + (missing.length - 2) + '개', () => studentDetail(s.id), 'task pending-more') : ''}</div>${routines.length ? `<div class="routine-indicator"><div class="routine-names">${routines.slice(0, 2).map(r => btn(esc(r.title), () => completeRoutineWithUndo(r, state.date, s), 'routine-task', `title="${esc(r.title)}"`)).join('')}${routines.length > 2 ? btn('+ ' + (routines.length - 2) + '개', () => routineChecklist(s, routines), 'routine-task routine-more', 'aria-label="남은 루틴 전체 보기"') : ''}</div></div>` : ''}</article>`;
}
const checkDrafts = new Map();
const recordKinds = [['칭찬', '칭찬', 'praise'], ['관찰', '기록', 'note'], ['지도', '조언', 'advice']];
export function recordButtons(save) {
  return recordKinds.map(([kind, label, cls]) => btn(label, () => save(kind), 'record-action record-' + cls)).join('');
}
export async function saveDirectRecords(kind, text, ids, areas = [], seed = {}) {
  if (!C.KINDS.includes(kind)) throw Error('기록 종류를 선택하세요.');
  if (!text.trim()) throw Error('사유 또는 내용을 입력하세요.');
  const recordDate = seed.date || state.date;
  if (!ids.length || ids.some(id => !students().some(s => s.id === id))) throw Error('학생을 선택하거나 번호를 확인하세요.');
  if (ids.some(id => C.excluded(db(), id, recordDate))) throw Error('출결 제외 학생은 기록 대상에서 해제하세요.');
  const incident=seed.incidentId?db().incidents.find(i=>i.id===seed.incidentId):null;
  if(seed.incidentId&&!incident)throw Error('연결할 사건을 다시 선택하세요.');
  const privacy = C.quickRecordOptions(kind, seed.printIncluded === false);
  const validAreas = areas.filter(a => C.areaNames(db()).includes(a));
  const recordOps=[...new Set(ids)].map(id => up('records', newRecord({
    ...seed,
    studentIds: [id],
    text: text.trim(),
    action: C.replaceStudentNumbers(seed.action || '', db()),
    ...privacy,
    areas: validAreas
  })));
  await commit([...recordOps,...(incident?[up('incidents',{...incident,studentIds:[...new Set([...(incident.studentIds||[]),...ids])],updatedAt:C.now()})]:[])]);
}
export function renderSelectionClear() {
  return state.selected.length ? btn('✕ ' + state.selected.length + '명 선택 취소', () => {
    state.selected = [];
    render();
  }, 'selection-clear') : '';
}
export function dashboardOrder() {
  try {
    return localStorage.getItem(`startoday-dashboard-order:${store.mode}:${store.classId}:${settings().academicYear}`) || 'number';
  } catch {
    return 'number';
  }
}
function setDashboardOrder(mode) {
  try {
    localStorage.setItem(`startoday-dashboard-order:${store.mode}:${store.classId}:${settings().academicYear}`, mode);
  } catch {}
  render();
}
function dashboardStudents(list) {
  if (dashboardOrder() !== 'seats') return `<div class="students">${list.map(studentCard).join('')}</div>`;
  const st = settings(),
    seated = list.filter(student => Number.isInteger(student.seat?.row) && Number.isInteger(student.seat?.col) && student.seat.row >= 0 && student.seat.col >= 0 && student.seat.row < 12 && student.seat.col < 12),
    placed = new Set();
  if (!seated.length) return `${list.length ? '<p class="muted">미배치 학생</p>' : ''}<div class="students">${list.map(studentCard).join('')}</div>`;
  const minRow = Math.min(...seated.map(student => student.seat.row)),
    maxRow = Math.max(...seated.map(student => student.seat.row)),
    minCol = Math.min(...seated.map(student => student.seat.col)),
    maxCol = Math.max(...seated.map(student => student.seat.col)),
    effectiveRows = maxRow - minRow + 1,
    effectiveCols = maxCol - minCol + 1;
  const rowOrder = Array.from({
    length: effectiveRows
  }, (_, index) => st.frontTop ? minRow + index : maxRow - index);
  const cells = rowOrder.flatMap(row => Array.from({
    length: effectiveCols
  }, (_, offset) => {
    const col = minCol + offset;
    const student = seated.find(s => s.seat?.row === row && s.seat?.col === col);
    if (student) placed.add(student.id);
    const gap = (st.seatLayout === 'pair' || st.seatLayout === 'group') && col % 2 === 1 && col < maxCol ? 22 : 0;
    return `<div class="dashboard-seat" data-seat-row="${row}" data-seat-col="${col}" style="margin-right:${gap}px;${st.seatLayout === 'group' && row % 2 === 1 && row !== rowOrder.at(-1) ? 'margin-bottom:24px;' : ''}">${student ? studentCard(student) : '<div class="empty-seat" aria-label="빈자리"></div>'}</div>`;
  })).join('');
  return `<div class="dashboard-seating">${st.frontTop ? '<div class="front">교실 앞</div>' : ''}<div class="students dashboard-seat-grid" style="--seat-cols:${effectiveCols};gap:${st.seatLayout === 'exam' ? 28 : 10}px">${cells}</div>${!st.frontTop ? '<div class="front">교실 앞</div>' : ''}</div>${list.some(s => !placed.has(s.id)) ? `<p class="muted">미배치 학생</p><div class="students">${list.filter(s => !placed.has(s.id)).map(studentCard).join('')}</div>` : ''}`;
}
export function routineChecklist(student, routines) {
  modal(student.no + '. ' + student.name + ' · 루틴', routines.map(r => btn('☐ ' + esc(r.title), async () => {
    await setRoutine(r, state.date, student.id, '완료');
    const pending = C.pendingRoutines(db(), student.id, state.date);
    if (pending.length) routineChecklist(student, pending);else closeModal();
  })).join(''));
}
const noticeDrafts = new Map();
const noticeSizes = {
    normal: 24,
    large: 36,
    huge: 52,
    '16': 64 / 3,
    '20': 80 / 3,
    '18': 24,
    '24': 32,
    '32': 128 / 3,
    '40': 160 / 3,
    '48': 64,
    '64': 256 / 3
  },
  noticeColors = {
    default: '#1E293B',
    red: '#B91C1C',
    blue: '#1D4ED8',
    yellow: '#FFE066',
    green: '#15803D',
    purple: '#7E22CE',
    orange: '#C2410C',
    ...Object.fromEntries(C.TEXT_COLOR_CARDS.map(c => [c.color, c.color])),
    gray: '#64748B'
  };
function noticeKey() {
  return `${store.mode}:${store.classId}:${settings().academicYear}`;
}
registerReloadGuard(()=>!!store.db&&!!(noticeDrafts.get(noticeKey())?.dirty||noticeDrafts.get(noticeKey())?.saving));
function noticeMarkup(note) {
  return C.normalizeAnnouncement(note).runs.map(r => `<span data-note-size="${r.size}" data-note-color="${r.color}" style="font-size:${noticeSizes[r.size]}px;color:${noticeColors[r.color]};${r.color === 'yellow' ? 'background:#0F172A;' : ''}">${esc(r.text)}</span>`).join('');
}
export function announcementView() {
  const n = C.normalizeAnnouncement(settings().announcement);
  return n.text ? `<section class="class-announcement" aria-label="알림 내용">${noticeMarkup(n)}</section>` : '';
}
function noticeDraft() {
  const key = noticeKey();
  let draft = noticeDrafts.get(key);
  if (!draft) {
    let cached;
    try {
      cached = JSON.parse(sessionStorage.getItem('startoday-notice:' + key));
    } catch {}
    draft = {
      key,
      note: C.normalizeAnnouncement(cached || settings().announcement),
      version: 0,
      dirty: !!cached,
      saving: false,
      selection: null,
      timer: null,
      error: false
    };
    noticeDrafts.set(key, draft);
  } else if (!draft.dirty && !draft.saving) draft.note = C.normalizeAnnouncement(settings().announcement);
  return draft;
}
export function announcementEditor() {
  const draft = noticeDraft();
  if (draft.dirty) queueNotice(draft);
  setTimeout(() => {
    const holder = $('#notice-format-cards');
    if (!holder) return;
    holder.replaceChildren(createFormatCards({
      beforeOpen: () => rememberNoticeSelection(draft),
      onSize: size => applyNoticeCard(draft, {
        size
      }),
      onColor: color => applyNoticeCard(draft, {
        color
      })
    }));
  }, 0);
  return `<section class="panel notice-panel"><div id="notice-toolbar" class="row compact-notice-toolbar" role="toolbar" aria-label="알림 서식"><span id="notice-format-cards"></span><small id="notice-status" role="status">${draft.error ? '저장 실패 · 입력하면 다시 시도합니다.' : draft.dirty ? '자동 저장 대기 중' : '자동 저장됨'}</small></div><div id="notice-editor" data-pwa-managed contenteditable="true" role="textbox" aria-label="알림 내용" aria-multiline="true" spellcheck="false">${noticeMarkup(draft.note)}</div></section>`;
}
// Delegate editor events once, so repeated renders cannot duplicate input handlers.
for (const type of ['input', 'mouseup', 'keyup', 'pointerdown', 'paste', 'drop']) {
  document.addEventListener(type, e => {
    const editor = e.target.closest?.('#notice-editor'),
      toolbar = e.target.closest?.('#notice-toolbar');
    if (!editor && !toolbar) return;
    const draft = noticeDraft();
    if (type === 'input' && editor) noticeChanged(draft);
    if (['mouseup', 'keyup'].includes(type) && editor || type === 'pointerdown' && toolbar) rememberNoticeSelection(draft);
    if (type === 'paste' && editor) {
      e.preventDefault();
      insertNoticeText(e.clipboardData.getData('text/plain'), draft);
    }
    if (type === 'drop' && editor) e.preventDefault();
  });
}
function readNotice(editor) {
  const runs = [];
  function walk(node, style = {
    size: 'normal',
    color: 'default'
  }) {
    if (node.nodeType === 3) {
      runs.push({
        ...style,
        text: node.nodeValue
      });
      return;
    }
    if (node.nodeType !== 1 || ['SCRIPT', 'STYLE', 'IMG'].includes(node.tagName)) return;
    const next = {
      size: Object.hasOwn(noticeSizes, node.dataset.noteSize) ? node.dataset.noteSize : style.size,
      color: Object.hasOwn(noticeColors, node.dataset.noteColor) ? node.dataset.noteColor : style.color
    };
    if (node.tagName === 'BR') {
      const block = node.parentElement.closest('div,p');
      if (block && !block.textContent && block.querySelectorAll('br').length === 1 || !node.nextSibling && node.previousSibling?.nodeName === 'BR') return;
      runs.push({
        ...next,
        text: '\n'
      });
      return;
    }
    if (['DIV', 'P'].includes(node.tagName) && node !== editor && node.previousSibling) runs.push({
      ...next,
      text: '\n'
    });
    for (const child of node.childNodes) walk(child, next);
  }
  for (const child of editor.childNodes) walk(child);
  if (editor.innerHTML === '<br>') return C.normalizeAnnouncement({});
  return C.normalizeAnnouncement({
    runs
  });
}
function rememberNoticeSelection(draft) {
  const editor = $('#notice-editor'),
    selection = window.getSelection();
  if (!editor || !selection?.rangeCount) return;
  const range = selection.getRangeAt(0);
  if (!editor.contains(range.commonAncestorContainer)) return;
  const prefix = range.cloneRange();
  prefix.selectNodeContents(editor);
  prefix.setEnd(range.startContainer, range.startOffset);
  draft.selection = {
    start: prefix.toString().length,
    end: prefix.toString().length + range.toString().length
  };
}
function restoreNoticeSelection(saved) {
  const editor = $('#notice-editor');
  const walker = document.createTreeWalker(editor, NodeFilter.SHOW_TEXT),
    nodes = [];
  while (walker.nextNode()) nodes.push(walker.currentNode);
  if (!nodes.length) return;
  function point(offset) {
    for (const node of nodes) {
      if (offset <= node.length) return [node, offset];
      offset -= node.length;
    }
    const last = nodes.at(-1);
    return [last, last.length];
  }
  const range = document.createRange();
  range.setStart(...point(saved.start));
  range.setEnd(...point(saved.end));
  const selection = window.getSelection();
  selection.removeAllRanges();
  selection.addRange(range);
}
function insertNoticeText(text, draft) {
  const editor = $('#notice-editor'),
    selection = window.getSelection();
  editor.focus();
  if (document.execCommand('insertText', false, text)) {
    rememberNoticeSelection(draft);
    return;
  }
  if (!selection?.rangeCount) return;
  const range = selection.getRangeAt(0);
  if (!editor.contains(range.commonAncestorContainer)) return;
  range.deleteContents();
  const node = document.createTextNode(text);
  range.insertNode(node);
  range.setStartAfter(node);
  range.collapse(true);
  selection.removeAllRanges();
  selection.addRange(range);
  noticeChanged(draft);
  rememberNoticeSelection(draft);
}
function noticeChanged(draft) {
  if (draft.key !== noticeKey()) return;
  draft.note = readNotice($('#notice-editor'));
  draft.version++;
  draft.dirty = true;
  draft.error = false;
  try {
    sessionStorage.setItem('startoday-notice:' + draft.key, JSON.stringify(draft.note));
  } catch {}
  queueNotice(draft);
  noticeStatus(draft, '자동 저장 대기 중');
}
function noticeStatus(draft, text) {
  if (!store.db || draft.key !== noticeKey()) return;
  const status = $('#notice-status');
  if (status) status.textContent = text;
}
function queueNotice(draft, delay = 500) {
  clearTimeout(draft.timer);
  draft.timer = setTimeout(() => flushNotice(draft), delay);
}
async function flushNotice(draft) {
  if (!draft.dirty || !store.db || draft.key !== noticeKey()) return;
  if (store.busy || draft.saving) {
    queueNotice(draft, 100);
    return;
  }
  const version = draft.version,
    note = structuredClone(draft.note);
  draft.saving = true;
  noticeStatus(draft, '자동 저장 중…');
  try {
    await store.commit([up('settings', {
      ...settings(),
      announcement: note
    })]);
    if (draft.version === version) {
      draft.dirty = false;
      draft.error = false;
      try {
        sessionStorage.removeItem('startoday-notice:' + draft.key);
      } catch {}
      noticeStatus(draft, '자동 저장됨');
    } else queueNotice(draft);
  } catch (e) {
    draft.error = true;
    noticeStatus(draft, '저장 실패 · ' + e.message);
  } finally {
    draft.saving = false;
  }
}
window.addEventListener('online', () => {
  for (const draft of noticeDrafts.values()) if (draft.dirty) queueNotice(draft);
});
function checkKey() {
  return `startoday-checklist-v1:${store.mode}:${store.classId}:${settings().academicYear}:${state.date}`;
}
function rememberChecks() {
  checkDrafts.set(checkKey(), [...state.checks]);
}
export function enterChecklist() {
  const key = checkKey();
  let ids = checkDrafts.get(key);
  if (!ids) {
    try {
      const saved = JSON.parse(localStorage.getItem(key));
      if (Array.isArray(saved)) ids = saved;
    } catch {}
  }
  state.checks = new Set(ids || students().filter(s => !C.excluded(db(), s.id, state.date)).map(s => s.id));
}
export function checkView() {
  const attendance = state.dashMode === 'attendance',
    all = students(),
    list = attendance ? all : all.filter(s => !C.excluded(db(), s.id, state.date)),
    ex = all.filter(s => C.excluded(db(), s.id, state.date)),
    checkedList = list.filter(s => state.checks.has(s.id)),
    missing = list.filter(s => !state.checks.has(s.id));
  return `<div class="toolbar"><h2>${attendance ? '출결 · 제외 표시' : '빠른 인원 점검'}</h2><div class="row">${!attendance ? btn('전원 체크', () => {
    state.checks = new Set(list.map(s => s.id));
    rememberChecks();
    render();
  }) + btn('전원 해제', () => {
    state.checks.clear();
    rememberChecks();
    render();
  }) + btn('저장', () => {
    localStorage.setItem(checkKey(), JSON.stringify([...state.checks]));
    rememberChecks();
    toast('체크 상태를 이 기기에 저장했습니다.');
  }, 'primary') + btn('초기화', () => {
    localStorage.removeItem(checkKey());
    checkDrafts.delete(checkKey());
    state.checks = new Set(list.map(s => s.id));
    rememberChecks();
    render();
  }) : ''}${btn('끝내기', () => {
    if (!attendance) rememberChecks();
    state.dashMode = 'normal';
    render();
  }, 'primary')}</div></div><div class="panel"><p>${attendance ? '날짜별 제외 표시와 사유를 보존합니다. 카드를 다시 누르면 제외를 취소합니다.' : '저장하면 창을 닫아도 유지됩니다. 예약된 결석 학생은 점검 대상에서 자동으로 빠집니다.'}</p><strong>${attendance ? `총 ${all.length}명 중 ${all.length - ex.length}명 · 제외: ${esc(ex.map(s => s.name).join(', ') || '없음')}` : `대상 ${list.length}명 · 체크 ${checkedList.length}명 · 제외 ${ex.length}명 · 미체크: ${esc(missing.map(s => s.name).join(', ') || '없음')}`}</strong></div><div class="check-mode students">${list.map(s => {
    const checked = attendance ? C.excluded(db(), s.id, state.date) : state.checks.has(s.id);
    const old = db().attendance.find(a => a.studentId === s.id && a.date === state.date);
    return btn(`${checked ? '✓ ' : ''}${esc(s.no)}. ${esc(s.name)}${attendance && old?.memo ? '<small>' + esc(old.memo) + '</small>' : ''}`, async () => {
      if (attendance) {
        const id = C.stateId('attendance', state.date, s.id);
        await commit([up('attendance', {
          ...old,
          id,
          studentId: s.id,
          date: state.date,
          excluded: !checked
        })], '');
      } else {
        checked ? state.checks.delete(s.id) : state.checks.add(s.id);
        rememberChecks();
        render();
      }
    }, 'student ' + (attendance ? checked ? 'excluded' : '' : checked ? 'checked' : ''));
  }).join('')}</div>${attendance ? reservationForm() : `<div class="panel" style="margin-top:16px"><label>점검 장소<input id="check-place" placeholder="예: 도서관"></label>${btn('미체크 명단을 관찰 기록으로 남기기', async () => {
    if (!missing.length) return toast('미체크 학생이 없습니다.');
    const place = $('#check-place').value || '인원 점검';
    await commit(missing.map(s => up('records', newRecord({
      studentIds: [s.id],
      date: state.date,
      kind: '관찰',
      text: place + ' 인원 점검에서 미체크',
      areas: []
    }))));
    state.dashMode = 'normal';
    render();
  })}</div>`}`;
}
export function reservationForm() {
  const future = db().attendance.filter(a => a.excluded && a.date >= C.today() && students().some(s => s.id === a.studentId)).sort((a, b) => a.date.localeCompare(b.date));
  return `<section class="panel" style="margin-top:16px"><h3>사전 결석 예약</h3><form id="absence-form"><div class="row">${input('시작일', 'from', state.date < C.today() ? C.today() : state.date, 'date', `required min="${C.today()}"`)}${input('종료일 · 단일일은 비워 두세요', 'to', '', 'date', `min="${C.today()}"`)}${input('사유 메모', 'memo', '', 'text', 'required placeholder="체험학습"')}</div><p>예약할 학생</p>${multiple(students().map(s => [s.id, s.no + '. ' + s.name]), 'studentIds', state.selected)}<button type="submit" class="primary" style="margin-top:12px">제외 예약 저장</button></form>${bindLater('absence-form', 'submit', async e => {
    e.preventDefault();
    const f = new FormData(e.target),
      from = f.get('from'),
      to = f.get('to') || from;
    if (from < C.today()) throw Error('오늘 이후 날짜를 선택하세요.');
    await commit(C.attendanceOps(db(), f.getAll('studentIds'), from, to, f.get('memo')));
  })}<h3 style="margin-top:16px">예정된 제외 · ${future.length}건</h3>${future.map(a => `<div class="row"><span>${esc(C.formatDate(a.date))} · ${esc(students().find(s => s.id === a.studentId)?.name)} · ${esc(a.memo || '')}</span>${btn('예약 취소', () => commit([up('attendance', {
    ...a,
    excluded: false
  })]))}</div>`).join('')}</section>`;
}
// Follow midnight only while viewing the current day; preserve deliberately selected dates.
let observedDay = C.today();
setInterval(() => {
  const today = C.today();
  if (today === observedDay) return;
  const followToday = state.date === observedDay;
  observedDay = today;
  if (!followToday || !store.db) return;
  state.date = today;
  if (state.dashMode === 'check') enterChecklist();
  if (!state.locked) render();
}, 60000);
let routineUndo = null;
function closeRoutineUndo() {
  if (routineUndo) {
    clearInterval(routineUndo.timer);
    routineUndo.unregister?.();
    routineUndo.root.remove();
    routineUndo = null;
  }
}
function routineUndoScope() {
  return `${store.mode}:${store.classId}:${db()?.settings?.[0]?.academicYear}:${state.viewMode}`;
}
async function completeRoutineWithUndo(r, date, student) {
  const scope = routineUndoScope();
  await setRoutine(r, date, student.id, '완료');
  if (scope !== routineUndoScope() || state.locked) return;
  closeRoutineUndo();
  const saved = db().routineStates.find(x => x.id === C.stateId(r.id, date, student.id));
  const root = document.createElement('div');
  root.className = 'routine-undo';
  root.setAttribute('role', 'status');
  const text = document.createElement('span');
  text.textContent = `${student.name} ${r.title} 완료됨`;
  const button = document.createElement('button');
  button.type = 'button';
  root.append(text, button);
  document.body.append(root);
  const undo = {
    root,
    scope,
    expires: performance.now() + 5000,
    timer: null
  };
  routineUndo = undo;
  const tick = () => {
    if (routineUndo !== undo) return;
    const remaining = Math.ceil((undo.expires - performance.now()) / 1000);
    if (remaining <= 0 || scope !== routineUndoScope() || state.locked) return closeRoutineUndo();
    button.textContent = `↩ 실행취소 (${remaining}초)`;
  };
  button.onclick = () => run(async () => {
    if (routineUndo !== undo || performance.now() >= undo.expires || scope !== routineUndoScope()) return closeRoutineUndo();
    const current = db().routineStates.find(x => x.id === saved?.id);
    if (current?.status !== '완료' || current.updatedAt !== saved.updatedAt) {
      closeRoutineUndo();
      return;
    }
    button.disabled = true;
    try {
      await setRoutine(r, date, student.id, '진행중');
      if (routineUndo === undo) closeRoutineUndo();
    } finally {
      button.disabled = false;
    }
  });
  undo.unregister = registerUndo(button, () => performance.now() < undo.expires && scope === routineUndoScope());
  tick();
  undo.timer = setInterval(tick, 100);
}
function applyNoticeCard(draft, style) {
  const field = $('#notice-editor');
  if (!field) return;
  draft.note = readNotice(field);
  const range = draft.selection || {
    start: 0,
    end: draft.note.text.length
  };
  draft.note = C.formatAnnouncement(draft.note, range.start, range.end, style);
  field.innerHTML = noticeMarkup(draft.note);
  restoreNoticeSelection(range);
  noticeChanged(draft);
}
