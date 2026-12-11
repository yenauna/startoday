import {meteorShower} from '../components/starlight.js';
import {classScoreClassroomCard} from '../components/class-score.js';
import {openNoticeBoard} from '../components/notice-board.js';
import {dashboardOrder} from './dashboard.js';
import { render } from '../app.js';
import { closeModal } from '../components/modal.js';
import * as C from '../core.js';
import { db, settings, students } from '../shared/data.js';
import { lockClassroom, releaseClassroomLock } from '../shared/classroom-lock.js';
import { state } from '../shared/state.js';
import { $, badge, esc, hashPin, run, toast } from '../shared/ui.js';
import { announcementView } from './dashboard.js';
import { openToolsOverlay, syncToolsVisibility } from './tools.js';
import { timeSlots } from './timetable.js';
export function displayName(s) { return C.screenStudentName(s,settings().nameDisplayMode); }
const dismissedCountdowns = new Set();
let previousCompletion = {scope:'',pending:new Map()};
export function classroom() {
  document.title = '교실화면 · 오늘의 별';
  lockClassroom();
  classroomResizeObserver?.disconnect();
  document.querySelector('.print-root')?.remove();
  document.body.classList.remove('report-open');
  closeModal();
  if ($('#toast')) $('#toast').style.display = 'none';
  state.selected = [];
  state.actions?.clear();
  state.locked = true;
  syncToolsVisibility();
  const d = C.today();
  const active = students().filter(s=>!C.excluded(db(),s.id,d));
  const hasWork = db().routines.some(r=>!r.deletedAt) || db().assignments.some(a=>!a.deletedAt&&!a.isQuest&&C.occurs(a,d));
  const routineTotal = active.length,
    routineDone = hasWork && db().routines.some(r=>!r.deletedAt) ? active.filter(s=>!C.pendingRoutines(db(),s.id,d).length).length : null;
  const pendingNow = new Map(active.map(s=>[s.id,!!(C.dashboardPending(db(),s.id,d).length||C.pendingRoutines(db(),s.id,d).length)]));
  const completionScope = state.viewMode+':'+d+':'+settings().academicYear+':'+(db().students[0]?.id||'');
  const completionMoment = previousCompletion.scope===completionScope && [...pendingNow].some(([id,pending])=>previousCompletion.pending.get(id)===true&&!pending);
  previousCompletion = {scope:completionScope,pending:pendingNow};
  const allDone = hasWork && active.length>0 && active.every(s=>!C.dashboardPending(db(),s.id,d).length&&!C.pendingRoutines(db(),s.id,d).length);
  const classScore=C.classScoreForDate(settings(),d);
  // 오른쪽 고정 칸(학급 점수 위·시간표 세로 아래) + 왼쪽 유동 구역(공지 위·학생 카드 아래).
  // 시간표가 없어도 오른쪽 칸은 그대로 두고 한 줄 빈 상태를 보여 준다. 숨기면 점수 카드가 넓은 칸으로 이사 간다.
  const slotHtml=timeSlots(d, false, true, 'classroom');
  const schedule=`<section class="panel classroom-schedule" aria-label="오늘 시간표"><div class="row">${C.calendarEvents(db()).filter(e => e.date === d && C.eventTimePeriod(e) == null || e.isDday && e.date !== d).map(e => `<div class="classroom-event">${badge(e.title + (e.isDday ? ' ' + C.dday(e.date, d) : ''))}${e.description ? `<small class="event-description">${esc(e.description)}</small>` : ''}</div>`).join('')}</div>${slotHtml?`<div class="schedule registered-schedule">${slotHtml}</div>`:`<p class="classroom-schedule-empty">오늘 시간표가 아직 없습니다</p>`}</section>`;
  const side=`<aside class="classroom-side">${classScore.enabled?classScoreClassroomCard(classScore):''}${schedule}</aside>`;
  $('#app').innerHTML = `<div class="lockscreen ${allDone ? 'is-all-complete' : ''}">${allDone || completionMoment ? meteorShower() : ''}<div class="classroom-top"><div class="classroom-heading"><div class="classroom-brand"><h1>오늘의 별</h1><small>${esc(settings().className)}</small></div><div class="classroom-datetime"><time>${esc(C.formatDate(d))}</time><div id="class-clock" class="clock"></div></div><div class="classroom-controls"><button type="button" id="class-tools" class="class-tools" aria-label="수업도구"><span>수업 도구</span></button><button type="button" id="class-notices" class="class-notices" aria-label="알림장 크게 보기"><span>알림장</span></button><button type="button" class="lock-exit" id="lock-exit" aria-label="교사 화면 잠금 해제" title="더블클릭 또는 두 번 탭하여 해제"><span aria-hidden="true">🔓</span><span class="lock-hint">더블 클릭</span></button></div></div><div class="classroom-body"><div class="classroom-main">${announcementView()}${routineDone===null?'':`<p class="classroom-routine-summary" role="status">오늘 챙기기 ${routineDone}/${routineTotal}명</p>`}<div class="students classroom-students">${C.orderedClassStudents(db(),active,dashboardOrder(),d).map(student => classroomStudent(student, d)).join('')}</div></div>${side}</div></div>`;
  $('#class-tools').onclick = openToolsOverlay;
  $('#class-notices').onclick = ()=>openNoticeBoard(db());
  fitClassroom();
  classroomResizeObserver = new ResizeObserver(() => requestAnimationFrame(fitClassroom));
  classroomResizeObserver.observe(document.querySelector('.classroom-top'));
  classroomResizeObserver.observe(document.querySelector('.lockscreen'));
  document.fonts?.ready.then(() => {
    if (state.locked) fitClassroom();
  });
  const tick = () => {
    if (C.today() !== d) {
      classroom();
      return;
    }
    if ($('#class-clock')) $('#class-clock').textContent = C.formatTime(new Date(), true);
    updateClassroomCountdown();
  };
  tick();
  clearInterval(state.clockTimer);
  state.clockTimer = setInterval(tick, 1000);
  let touchInteraction = false, lastTouch = 0, unlocking = false;
  const exit = $('#lock-exit');
  const unlock = async () => {
    if (unlocking || !state.locked) return;
    unlocking = true;
    try {
      if (settings().classroomPinHash) {
        const pin = prompt('교실화면 해제 비밀번호');
        if (pin === null || (await hashPin(pin)) !== settings().classroomPinHash) {
          toast('비밀번호를 확인하세요.');
          return;
        }
      }
      // 비밀번호를 통과한 뒤에만 저장된 잠금을 풀어, 새로고침으로는 빠져나가지 못하게 한다.
      releaseClassroomLock();
      clearInterval(state.clockTimer);
      if (touchInteraction) {
        // Swallow the synthetic click after a touch release so it cannot hit the
        // newly revealed top-right logout button underneath the unlock icon.
        const swallow = event => {
          event.preventDefault();
          event.stopImmediatePropagation();
        };
        document.addEventListener('click', swallow, true);
        setTimeout(() => document.removeEventListener('click', swallow, true), 500);
      }
      classroomResizeObserver?.disconnect();
      state.locked = false;
      render();
    } finally { unlocking = false; }
  };
  exit.onpointerdown = e => {
    touchInteraction = e.pointerType === 'touch';
    if (touchInteraction) e.preventDefault();
  };
  exit.onpointerup = e => {
    if (e.pointerType !== 'touch') return;
    e.preventDefault();
    const now = Date.now();
    if (lastTouch && now - lastTouch < 350) {
      lastTouch = 0;
      run(unlock);
    } else lastTouch = now;
  };
  exit.onpointercancel = () => { lastTouch = 0; };
  exit.ondblclick = e => { e.preventDefault(); run(unlock); };
}
function updateClassroomCountdown() {
  const next = C.classroomCountdown(db(), settings());
  let overlay = document.querySelector('.fullscreen-countdown-overlay');
  if (!next || dismissedCountdowns.has(next.key)) {
    overlay?.remove();
    return;
  }
  if (!overlay) {
    overlay = document.createElement('div');
    overlay.className = 'fullscreen-countdown-overlay';
    overlay.setAttribute('role', 'alertdialog');
    overlay.setAttribute('aria-label', '수업 시작 알림');
    document.querySelector('.lockscreen')?.append(overlay);
  }
  overlay.dataset.key = next.key;
  const clock = C.formatTime(new Date());
  const remaining = next.remaining >= 60 ? `${Math.floor(next.remaining / 60)}분 ${next.remaining % 60}초 남음` : `${next.remaining}초 남음`;
  // 윗줄: 과목 + 남은 분(시계에 맞춰 5분 전 → 4분 전으로 실시간 갱신), 가운데: 알림 문구 크게.
  // 잠긴 교실화면에서는 아무 곳이나 눌러 닫히지 않고, 오른쪽 위 X 버튼으로만 닫힌다.
  overlay.innerHTML = `<button type="button" class="countdown-close" aria-label="알림 닫기">✕</button><time class="countdown-clock">${esc(clock)}</time><div class="countdown-top">${esc(next.subject)} ${next.minutesLeft}분 전</div><strong class="countdown-message">${esc(next.message)}</strong><div class="countdown-lesson">[${next.period}교시] ${esc(next.subject)}${next.location ? ' (' + esc(next.location) + ')' : ''}</div>${next.memo ? `<p class="countdown-memo">${esc(next.memo)}</p>` : ''}<small>${esc(remaining)}</small>`;
  overlay.querySelector('.countdown-close').onclick = event => {
    event.stopPropagation();
    dismissedCountdowns.add(overlay.dataset.key);
    overlay.remove();
  };
}
function classroomStudent(student, date) {
  // 교실화면 카드는 2줄만 쓴다. 윗줄은 이름(+칭호이 있으면 이름 옆 작은 배지)+별,
  // 아랫줄은 남은 과제 알약이다. 매일 챙기기는 카드마다 적지 않고 위 요약 한 줄로만 본다.
  // 결석(출결 제외) 학생 카드는 아예 그리지 않는다.
  const tasks = C.dashboardPending(db(), student.id, date),
    pending = tasks.length > 0,
    badge = C.kingdomBadge(student,C.kingdomCounts(db(),student.id,date),C.kingdomConfig(db()));
  return `<article data-student-id="${esc(student.id)}" class="student classroom-student ${pending ? 'unfinished has-pending' : ''}" aria-label="${esc(displayName(student))}" aria-description="${pending?'미완료 과제가 있습니다.':'오늘 할 일을 모두 마쳤습니다.'}"><div class="classroom-student-top"><div class="student-head"><strong class="classroom-student-name">${settings().nameDisplayMode === 'real' ? `<span class="classroom-label-number">${esc(student.no)}.</span> <span class="classroom-label-name">${esc(student.name)}</span>` : esc(displayName(student))}</strong>${badge?`<span class="classroom-kingdom">${badge}</span>`:''}</div>${settings().classroomShowScores ? `<div class="score classroom-score"><span class="score-star" aria-hidden="true">${C.scoreStar()}</span><strong class="score-total">${C.cumulativeScores(db(), student.id, date).total}</strong></div>` : ''}</div><div class="pending-tasks">${tasks.map(({
    assignment: a,
    date: d
  }) => `<span class="task ${d < date ? 'overdue' : ''}" title="${esc(a.title)}">${esc(a.title)}</span>`).join('')}</div></article>`;
}
let classroomResizeObserver = null;
function fitClassroom() {
  const grid = document.querySelector('.classroom-students');
  if (!state.locked || !grid) return;
  const count = grid.children.length,
    mobile = window.matchMedia('(max-width:768px)').matches,
    portrait = mobile && window.matchMedia('(orientation:portrait)').matches,
    lowHeight = window.matchMedia('(max-height:480px)').matches,
    readable = portrait || lowHeight;
  grid.classList.toggle('classroom-readable', readable);
  let columns = portrait ? Math.max(1,Math.min(3,Math.floor((grid.clientWidth+5)/115))) : lowHeight ? Math.max(1, Math.min(count || 1, Math.floor((grid.clientWidth + 5) / 135))) : mobile ? 5 : 1;
  if (!mobile && !lowHeight) {
    let best = Infinity;
    const neededHeight = Math.min(220, Math.max(100, ...[...grid.children].map(card => {
      const c = getComputedStyle(card);
      return parseFloat(c.paddingTop) + parseFloat(c.paddingBottom) + [...card.children].reduce((height, child) => {
        const style = getComputedStyle(child);
        return height + child.scrollHeight + (parseFloat(style.marginTop) || 0) + (parseFloat(style.marginBottom) || 0);
      }, 0);
    })));
    for (let cols = 1; cols <= Math.max(count, 1); cols++) {
      const rows = Math.ceil(Math.max(count, 1) / cols),
        width = (grid.clientWidth - 8 * (cols - 1)) / cols,
        height = (grid.clientHeight - 8 * (rows - 1)) / rows;
      if (width < 105 && cols > 1) continue;
      const penalty = Math.abs(Math.log(Math.max(width, 1) / Math.max(height, 1) / 1.5)) + (cols * rows - count) / Math.max(count, 1) * .3 + Math.max(0, (neededHeight - height) / neededHeight) * 5;
      if (penalty < best) {
        best = penalty;
        columns = cols;
      }
    }
  }
  const rows = Math.max(1, Math.ceil(count / columns));
  grid.style.setProperty('--classroom-cols', columns);
  grid.style.setProperty('--classroom-rows', rows);
  grid.classList.toggle('classroom-dense', grid.clientHeight / rows < 160);
  if (readable) {
    // Measure natural content after setting the columns, so long pills wrap
    // instead of inheriting the previous orientation's narrow dimensions.
    const heights = Array.from({
      length: rows
    }, () => 0);
    [...grid.children].forEach((card, index) => {
      const style = getComputedStyle(card);
      const height = parseFloat(style.paddingTop) + parseFloat(style.paddingBottom) + [...card.children].reduce((total, child) => {
        const childStyle = getComputedStyle(child);
        return total + child.scrollHeight + (parseFloat(childStyle.marginTop) || 0) + (parseFloat(childStyle.marginBottom) || 0);
      }, 0) + Math.max(0, card.children.length - 1) * (parseFloat(style.rowGap) || 0) + 2;
      const row = Math.floor(index / columns);
      heights[row] = Math.max(heights[row], Math.ceil(height));
    });
    const gap = parseFloat(getComputedStyle(grid).rowGap) || 0;
    const extra = Math.max(0, (grid.clientHeight - gap * (rows - 1) - heights.reduce((a, b) => a + b, 0)) / rows);
    grid.style.setProperty('--classroom-row-sizes', heights.map(height => height + extra + 'px').join(' '));
  } else grid.style.removeProperty('--classroom-row-sizes');
}
window.addEventListener('resize', () => {
  if (state.locked) requestAnimationFrame(fitClassroom);
});
