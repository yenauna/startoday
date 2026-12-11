import {switchField} from './switch.js';
import * as C from '../core.js';
import { render, navigate } from '../app.js';
import {store} from '../shared/state.js';
import {btn, esc, run} from '../shared/ui.js';
import {modal, closeModal} from './modal.js';
import {teacherPending,pendingBadge} from '../shared/teacher-pending.js';
import {reviewInbox,refreshReviewInbox} from './review-inbox.js';
import {matchesReviewSearch,nextReviewId,selectedReviewId} from '../shared/review-queue.js';

// ── 학생: 우리 반 > 칭찬·신고 ─────────────────────────────────────────────
let praiseScope = '',
  praiseMode = 'praise',
  praiseDraft = {
    target: '',
    areas: [],
    text: ''
  };
export function praiseStudentMode() {
  return `${praiseMode}:${praiseScope}`;
}
function praisedName(board, id) {
  if (!id) return '선택 안 함';
  const mate = board.classmates.find(student => student.id === id);
  return mate ? `${mate.no}. ${mate.name}` : '전출 학생';
}
function praiseTargetOptions(board) {
  return board.classmates.map(student => `<option value="${esc(student.id)}" ${praiseDraft.target === student.id ? 'selected' : ''}>${esc(student.no)}. ${esc(student.name)}${student.self ? ' (나)' : ''}</option>`).join('');
}
function reportTargetOptions(board) {
  return `<option value="" ${praiseDraft.target ? '' : 'selected'}>선택 안 함</option>${board.classmates.map(student => `<option value="${esc(student.id)}" ${praiseDraft.target === student.id ? 'selected' : ''}>${esc(student.no)}. ${esc(student.name)}${student.self ? ' (나)' : ''}</option>`).join('')}`;
}
// 학생 칭찬요청은 분야를 고르지 않는다. 알바 활동으로 한 일만 체크 한 번으로 표시하고,
// 나머지는 선생님이 승인할 때 분야를 정한다(체크하면 areas ['알바'], 아니면 빈 배열).
const PRAISE_JOB_AREA = '알바';
function praiseJobChip() {
  return `<div class="choice-chips student-praise-areas" role="group" aria-label="분야">${switchField('알바 활동이라면 체크해 주세요','praiseAreas',praiseDraft.areas.includes(PRAISE_JOB_AREA),`value="${esc(PRAISE_JOB_AREA)}"`,'student-praise-job')}</div>`;
}
export function studentPraiseView(board, student, act, rerender) {
  if (!board) return '<section class="student-card"><h2>칭찬·신고</h2><p class="muted">정보를 불러오지 못했어요. 새로고침한 뒤 선생님께 알려 주세요.</p></section>';
  const scope = `${student.id}:${board.date}`;
  if (scope !== praiseScope) {
    praiseScope = scope;
    praiseDraft = {
      target: student.id,
      areas: [],
      text: ''
    };
    praiseMode = 'praise';
  }
  const modeButton = (key, label) => btn(label, () => {
    praiseMode = key;
    praiseDraft.target = key === 'praise' ? student.id : '';
    praiseDraft.text = '';
    praiseDraft.areas = [];
    rerender();
  }, praiseMode === key ? 'active' : '', `aria-pressed="${praiseMode === key}" data-praise-mode="${key}"`);
  const submit = async kind => {
    const field = document.querySelector('[data-praise-text]'),
      target = document.querySelector('[data-praise-target]');
    const text = field ? field.value : praiseDraft.text,
      targetId = target ? target.value : praiseDraft.target;
    const areas = [...document.querySelectorAll('[name=praiseAreas]:checked')].map(input => input.value);
    await act(kind, {
      targetId: kind === 'praise' ? targetId : targetId || null,
      areas,
      text
    });
    praiseDraft = {
      target: kind === 'praise' ? student.id : '',
      areas: [],
      text: ''
    };
    rerender();
  };
  const praiseForm = board.canSend ? `<div class="student-praise-form"><p class="student-praise-notice">${esc(C.PRAISE_NOTICE)}</p><label>대상 학생<select data-praise-target>${praiseTargetOptions(board)}</select></label><div class="student-praise-field"><span class="student-praise-label">분야</span>${praiseJobChip()}</div><label>내용<textarea data-praise-text maxlength="${C.PRAISE_TEXT_LIMIT}" placeholder="예: 체육 시간에 넘어진 친구를 도와주었어요.">${esc(praiseDraft.text)}</textarea></label><div class="row">${btn('칭찬요청 보내기', () => run(() => submit('praise')), 'primary student-praise-submit')}</div></div>` : '<p class="student-praise-notice is-locked">오늘은 이미 칭찬요청을 보냈어요. 내일 다시 보낼 수 있어요.</p>';
  const reportForm = `<div class="student-praise-form"><p class="student-praise-notice">${esc(C.REPORT_NOTICE)}</p><label>대상 학생 (선택)<select data-praise-target>${reportTargetOptions(board)}</select></label><label>내용<textarea data-praise-text maxlength="${C.PRAISE_TEXT_LIMIT}" placeholder="예: 쉬는 시간에 친구가 놀림을 받아 속상해 보여요.">${esc(praiseDraft.text)}</textarea></label><div class="row">${btn('신고 보내기', () => run(() => submit('report')), 'primary student-praise-submit')}</div></div>`;
  const requestCards = board.requests.map(row => `<article class="student-praise-entry" data-praise-request="${esc(row.id)}"><div class="student-praise-entry-head"><strong>${esc(praisedName(board, row.targetId))}</strong><span class="badge">${esc(C.PRAISE_STATUS[row.status] || row.status)}</span><small>${esc(C.formatDate(row.date))}</small></div><div class="record-content-line">${row.areas.map(area => `<span class="badge">${esc(area)}</span>`).join('')}<span class="body">${esc(row.text)}</span></div></article>`).join('') || '<p class="student-empty">보낸 칭찬요청이 아직 없어요.</p>';
  const reportCards = board.reports.map(row => `<article class="student-praise-entry" data-student-report="${esc(row.id)}"><div class="student-praise-entry-head"><strong>${esc(praisedName(board, row.targetId))}</strong><span class="badge">${esc(C.REPORT_STATUS[row.status] || row.status)}</span><small>${esc(C.formatDate(row.date))}</small></div><p class="student-praise-body">${esc(row.text)}</p></article>`).join('') || '<p class="student-empty">보낸 신고가 아직 없어요.</p>';
  return `<section class="student-card student-praise-square"><div class="student-praise-switch" role="group" aria-label="칭찬·신고 종류">${modeButton('praise', '칭찬요청')}${modeButton('report', '신고')}</div>${praiseMode === 'praise' ? praiseForm : reportForm}<h3 class="student-section-heading">${praiseMode === 'praise' ? '내가 보낸 칭찬요청' : '내가 보낸 신고'}</h3><div class="student-praise-history">${praiseMode === 'praise' ? requestCards : reportCards}</div></section>`;
}
// 입력 중인 글은 다시 그려도 남도록 초안에 옮겨 둔다.
export function bindPraiseDraft() {
  const field = document.querySelector('[data-praise-text]'),
    target = document.querySelector('[data-praise-target]');
  if (field) field.oninput = () => {
    praiseDraft.text = field.value;
  };
  if (target) {
    praiseDraft.target = target.value;
    target.onchange = () => {
      praiseDraft.target = target.value;
    };
  }
  document.querySelectorAll('[name=praiseAreas]').forEach(input => {
    input.onchange = () => {
      praiseDraft.areas = [...document.querySelectorAll('[name=praiseAreas]:checked')].map(el => el.value);
    };
  });
}

// ── 교사: 기록 탭 > 칭찬요청 · 신고, 우리 반 > 칭찬·신고 ─────────────────
// 두 자리에서 같은 카드와 같은 처리를 쓰고, 다시 그리는 방법만 다르다.
let reviewTab = 'praise',
  reviewOpenRecord = null,
  reviewBusy = false,
  reviewInline = false;
let reviewStatus = 'pending', reviewQuery = '', reviewSelected = null, reviewScope = '';
const reviewDrafts = new Map();
function rememberReviewDrafts() {
  document.querySelectorAll('.praise-teacher-pane [data-praise-text-input]').forEach(field => {
    const id=field.dataset.praiseTextInput;
    reviewDrafts.set(id,{text:field.value,areas:[...document.querySelectorAll(`[name="praise-area-${id}"]:checked`)].map(input=>input.value)});
  });
}
function inlineReviewRows() {
  const board=C.praiseTeacherBoard(store.db);
  return (reviewTab==='praise'?board.requests:board.reports)
    .filter(row=>reviewStatus==='all'||row.status===(reviewTab==='report'&&reviewStatus==='pending'?'received':reviewStatus))
    .filter(row=>matchesReviewSearch(`${teacherStudentLine(row.studentId)} ${row.targetId?teacherStudentLine(row.targetId):''} ${row.text} ${(row.areas||[]).join(' ')}`,reviewQuery));
}
function refreshInlineReview(focusNext=false) {
  rememberReviewDrafts();
  refreshReviewInbox('praise',render,focusNext);
}
export function praiseToolbarButton(recordOpener = null) {
  const count = teacherPending(store.db).records;
  return btn(`<span>칭찬요청 · 신고</span>${pendingBadge(count)}`, () => openPraiseReview('praise', recordOpener), 'praise-review-open', `aria-label="칭찬요청과 신고 처리" ${count?`aria-description="처리 대기 ${count}건"`:''}`);
}
async function reviewAct(action, payload) {
  if (reviewBusy) throw Error('처리 중입니다. 잠시 후 다시 시도해 주세요.');
  reviewBusy = true;
  if(reviewInline)rememberReviewDrafts();
  const next=reviewInline?nextReviewId(inlineReviewRows(),payload.id):null;
  try {
    await store.praiseAction(action, payload);
    const inline=reviewInline;
    reviewDrafts.delete(payload.id);
    if(inline){reviewSelected=next;refreshReviewInbox('praise',render,true);}else render();
    if(!inline)praiseReviewModal(reviewTab);
  } catch (error) {
    throw Error(C.praiseMessage(error));
  } finally {
    reviewBusy = false;
  }
}
function teacherStudentLine(id) {
  const student = store.db?.students.find(row => row.id === id);
  return student ? `${student.deletedAt ? '(나간 학생) ' : ''}${student.no}. ${student.name}` : '알 수 없는 학생';
}
function praiseCards(drafts = null) {
  const studentLine = teacherStudentLine;
  const fields=()=>document.querySelector(drafts?'.praise-teacher-pane':'#modal');
  const areaChips = row => `<div class="choice-chips record-area-chips" role="group" aria-label="분야">${C.areaNames(store.db, true).map(area => `<label class="choice-chip"><input type="checkbox" name="praise-area-${esc(row.id)}" value="${esc(area)}" ${(drafts?.get(row.id)?.areas??row.areas).includes(area) ? 'checked' : ''}><span>${esc(area)}</span></label>`).join('')}</div>`;
  const requestCard = row => row.status === 'pending' ? `<article class="panel praise-request" data-praise-review="${esc(row.id)}"><div class="praise-review-head"><div><strong>${esc(studentLine(row.targetId))}</strong><div class="muted">신청 ${esc(studentLine(row.studentId))} · ${esc(C.formatDate(row.date))}</div></div><span class="badge">대기 중</span></div><p class="praise-review-label">분야</p>${areaChips(row)}<label>칭찬 문장<textarea data-praise-text-input="${esc(row.id)}" maxlength="${C.PRAISE_TEXT_LIMIT}">${esc(drafts?.get(row.id)?.text??row.text)}</textarea></label><div class="row">${btn('승인', () => run(() => reviewAct('approve', {
    id: row.id,
    text: fields()?.querySelector(`[data-praise-text-input="${row.id}"]`)?.value || row.text,
    areas: [...(fields()?.querySelectorAll(`[name="praise-area-${row.id}"]:checked`)||[])].map(input => input.value)
  })), 'primary')}${btn('반려', () => run(() => reviewAct('reject', {
    id: row.id
  })))}</div></article>` : `<article class="panel praise-request is-done"><div class="praise-review-head"><div><strong>${esc(studentLine(row.targetId))}</strong><div class="muted">신청 ${esc(studentLine(row.studentId))} · ${esc(C.formatDate(row.date))}</div></div><span class="badge">${esc(C.PRAISE_STATUS[row.status] || row.status)}</span></div><div class="record-content-line">${row.areas.map(area => `<span class="badge">${esc(area)}</span>`).join('')}<span class="body">${esc(row.text)}</span></div></article>`;
  const reportCard = row => row.status === 'received' ? `<article class="panel report-review" data-report-review="${esc(row.id)}"><div class="praise-review-head"><div><strong>대상 ${esc(row.targetId ? studentLine(row.targetId) : '선택 안 함')}</strong><div class="muted">신고 ${esc(studentLine(row.studentId))} · ${esc(C.formatDate(row.date))}</div></div><span class="badge">접수됨</span></div><p class="report-review-body">${esc(row.text)}</p><div class="row">${btn('확인 완료', () => run(() => reviewAct('report_check', {
    id: row.id
  })))}${btn('기록으로 남기기', () => run(async () => {
    if (!reviewOpenRecord) throw Error('기록 창을 열 수 없습니다.');
    closeModal();
    await reviewOpenRecord({
      studentIds: row.targetId ? [row.targetId] : [],
      kind: '지도',
      date: C.today(),
      areas: [],
      text: row.text,
      printIncluded: true
    }, false, async () => {
      await store.praiseAction('report_check', {
        id: row.id
      });
      if (reviewInline) {reviewSelected=nextReviewId(inlineReviewRows(),row.id);refreshInlineReview(true);}else praiseReviewModal('report');
    });
  }), 'primary')}</div></article>` : `<article class="panel report-review is-done"><div class="praise-review-head"><div><strong>대상 ${esc(row.targetId ? studentLine(row.targetId) : '선택 안 함')}</strong><div class="muted">신고 ${esc(studentLine(row.studentId))} · ${esc(C.formatDate(row.date))}</div></div><span class="badge">확인 완료</span></div><p class="report-review-body">${esc(row.text)}</p></article>`;
  return {
    requestCard,
    reportCard
  };
}
function praiseReviewBody() {
  const board = C.praiseTeacherBoard(store.db);
  const {
    requestCard,
    reportCard
  } = praiseCards();
  return {
    board,
    html: `<p class="muted">${reviewTab === 'praise' ? '학생이 보낸 칭찬요청의 문장과 분야를 다듬어 승인하면 대상 학생의 칭찬 기록과 편지함에 바로 들어갑니다.' : '신고 내용은 선생님만 확인할 수 있습니다. 확인 완료로 표시하거나 기록으로 남겨 주세요.'}</p><div class="praise-review-list">${reviewTab === 'praise' ? board.requests.map(requestCard).join('') || '<p class="muted">대기 중인 칭찬요청이 없습니다.</p>' : board.reports.map(reportCard).join('') || '<p class="muted">접수된 신고가 없습니다.</p>'}</div>`
  };
}
function praiseReviewTabs(onPick) {
  const board = C.praiseTeacherBoard(store.db);
  const tabs = [['praise','칭찬요청',board.pendingPraise], ['report','신고',board.openReports]];
  return `<nav class="economy-subtabs praise-review-tabs" aria-label="처리 종류">${tabs.map(([key,label,count]) => btn(`<span>${label}</span>${pendingBadge(count)}`, () => {
    reviewTab = key;
    onPick();
  }, reviewTab === key ? 'active' : '', `data-review-filter="kind-${key}" aria-label="${label}" ${count?`aria-description="처리 대기 ${count}건"`:''} aria-pressed="${reviewTab === key}"`)).join('')}</nav>`;
}
export function openPraiseReview(tab = 'praise', recordOpener = null) {
  if (recordOpener) reviewOpenRecord = recordOpener;
  reviewTab = tab;
  praiseReviewModal(tab);
}
export function praiseReviewModal(tab = reviewTab) {
  reviewInline = false;
  reviewTab = tab;
  modal('칭찬요청 · 신고', praiseReviewTabs(() => praiseReviewModal(reviewTab)) + praiseReviewBody().html);
}
// 우리 반에서는 처리하지 않고 목록만 본다. 처리는 '기록·살피기/칭찬·신고'에서 한다.
export function teacherPraiseSummary() {
  const board = C.praiseTeacherBoard(store.db);
  const rows = [...board.requests, ...board.reports].sort((a, b) => String(b.date).localeCompare(String(a.date))).slice(0, 20);
  return `<section class="panel praise-teacher-pane"><div class="toolbar"><div><h2>칭찬·신고</h2><small>학생이 보낸 칭찬요청 ${board.pendingPraise}건 대기 · 신고 ${board.openReports}건 미확인입니다. 처리는 기록·살피기에서 합니다.</small></div>${btn('기록·살피기에서 처리하기', () => navigate('기록·살피기/칭찬·신고'), 'primary')}</div><div class="praise-review-list">${rows.map(row => {
    const isPraise = board.requests.some(r => r.id === row.id);
    return `<article class="panel ${isPraise ? 'praise-request' : 'report-review'} is-done"><div class="praise-review-head"><div><strong>${esc(teacherStudentLine(row.targetId))}</strong><div class="muted">${isPraise ? '칭찬요청' : '신고'} · 신청 ${esc(teacherStudentLine(row.studentId))} · ${esc(C.formatDate(row.date))}</div></div><span class="badge">${esc((isPraise ? C.PRAISE_STATUS : C.REPORT_STATUS)[row.status] || row.status)}</span></div><p class="report-review-body">${esc(row.text)}</p></article>`;
  }).join('') || '<p class="muted">보낸 칭찬요청·신고가 없습니다.</p>'}</div></section>`;
}
// 기록·살피기 '칭찬·신고' 구역에서 그리는 처리 창. 기록 열기는 records.js에서 가져온다.
export function praiseReviewSection() {
  return teacherPraisePane(async (...args) => (await import('../tabs/records.js')).recordEditor(...args));
}
// 우리 반 안에서는 창을 띄우지 않고 같은 카드·같은 동작을 그 자리에 그린다.
export function teacherPraisePane(recordOpener = null) {
  if (recordOpener) reviewOpenRecord = recordOpener;
  reviewInline = true;
  const scope=`${store.mode}:${store.classId}:${store.db?.settings?.[0]?.academicYear}`;
  if(reviewScope!==scope){reviewScope=scope;reviewTab='praise';reviewStatus='pending';reviewQuery='';reviewSelected=null;reviewDrafts.clear();}
  const rows=inlineReviewRows();
  reviewSelected=selectedReviewId(rows,reviewSelected);
  const statusOptions=reviewTab==='praise'?[['pending','승인 대기'],['approved','승인'],['rejected','반려'],['all','전체']]:[['pending','미확인'],['checked','확인 완료'],['all','전체']];
  const filters=praiseReviewTabs(()=>{reviewStatus='pending';reviewSelected=null;refreshInlineReview();})+`<div class="row" role="group" aria-label="처리 상태">${statusOptions.map(([key,label])=>btn(label,()=>{reviewStatus=key;refreshInlineReview();},'schedule-filter '+(key===reviewStatus?'is-on':'is-off'),`data-review-filter="${key}" aria-pressed="${key===reviewStatus}"`)).join('')}</div>`;
  const {requestCard,reportCard}=praiseCards(reviewDrafts);
  return `<section class="panel praise-teacher-pane" data-praise-pane="${esc(reviewTab)}"><div class="toolbar"><div><h2>칭찬·신고</h2><small>${reviewTab==='praise'?'문장과 분야를 다듬어 승인하면 칭찬 기록과 편지함에 바로 들어갑니다.':'신고 내용은 선생님만 확인할 수 있습니다.'}</small></div>${btn('처리 창으로 열기', () => openPraiseReview(reviewTab, reviewOpenRecord))}</div>${reviewInbox({
    key:'praise',label:reviewTab==='praise'?'칭찬요청':'신고',filters,query:reviewQuery,searchLabel:'학생·내용 검색',rows,selectedId:reviewSelected,
    onSelect:id=>{reviewSelected=id;},onSearch:value=>{reviewQuery=value;refreshInlineReview();},
    rowInfo:row=>({student:teacherStudentLine(row.studentId),title:row.text,status:(reviewTab==='praise'?C.PRAISE_STATUS:C.REPORT_STATUS)[row.status],meta:`${row.targetId?'대상 '+teacherStudentLine(row.targetId)+' · ':''}${C.formatDate(row.date)}`}),
    detail:reviewTab==='praise'?requestCard:reportCard,emptyText:'이 상태의 요청이 없습니다.'
  })}</section>`;
}
