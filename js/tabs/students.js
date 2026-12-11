import {dateRangeField} from '../components/date-range.js';
import {icon} from '../components/icons.js';
import {liquidCopy} from '../shared/liquid-copy.js';
import { render, navigate } from '../app.js';
import {registerReloadGuard} from '../shared/pwa.js';
import { closeModal, modal } from '../components/modal.js';
import * as C from '../core.js';
import { commit, db, name, settings, students, up } from '../shared/data.js';
import { state, store } from '../shared/state.js';
import { $, badge, btn, checkbox, empty, esc, input, multiple, saveFile, toast, opts } from '../shared/ui.js';
import { recordImportDialog } from './import-records.js';
import { taskStateEditor } from './assignments.js';
import { recordCard, recordEditor } from './records.js';
import { pairRecordsBlock } from '../components/pair-records.js';
import { validateKoreanPassword } from '../shared/student-auth.js';
import { previewStudent } from './student-view.js';
let studentSort = 'number';
let studentRangeScope = '',
  studentRange = null,
  studentMonth = '';
// 기간 빠른 선택은 2단계다. 먼저 단위(달·주·일·학기)를 고르고, 그 아래에서
// 이번 달·지난 달처럼 그 단위의 빠른 기간을 고른다.
let studentPeriodUnit = 'month';
const STUDENT_PERIOD_UNITS = [['month', '달'], ['week', '주'], ['day', '일'], ['semester', '학기']];
function studentWeekRange(offset = 0) {
  const today = C.today(),
    monday = C.addDays(today, -((C.weekday(today) + 6) % 7) + offset * 7),
    friday = C.addDays(monday, 4);
  return offset === 0 ? {from: monday, to: today < friday ? today : friday} : {from: monday, to: friday};
}
function studentPeriodChoices() {
  const today = C.today();
  if (studentPeriodUnit === 'week') return [['이번 주', () => studentWeekRange(0)], ['지난 주', () => studentWeekRange(-1)]];
  if (studentPeriodUnit === 'day') return [['오늘', () => ({from: today, to: today})], ['어제', () => ({from: C.addDays(today, -1), to: C.addDays(today, -1)})]];
  if (studentPeriodUnit === 'semester') return [1, 2].filter(term => C.semesterRange(settings(), term)).map(term => [term + '학기', () => C.semesterRange(settings(), term)]);
  return [['이번 달', () => C.monthRange(today.slice(0, 7))], ['지난 달', () => {
    const d = new Date(today + 'T12:00Z');
    d.setUTCMonth(d.getUTCMonth() - 1, 1);
    return C.monthRange(d.toISOString().slice(0, 7));
  }]];
}
function studentPeriodControls() {
  const choices = studentPeriodChoices().map(([label, range]) => ({label, range: range()})).filter(choice => choice.range),
    active = choice => choice.range.from === studentRange.from && choice.range.to === studentRange.to;
  return `<div class="student-period-step"><div class="student-period-units choice-chips" role="group" aria-label="기간 단위">${STUDENT_PERIOD_UNITS.map(([key, label]) => btn(label, () => {
    studentPeriodUnit = key;
    render();
  }, 'choice-chip' + (studentPeriodUnit === key ? ' active' : ''), `aria-pressed="${studentPeriodUnit === key}" data-period-unit="${key}"`)).join('')}</div><div class="student-period-presets choice-chips" role="group" aria-label="기간 빠른 선택">${choices.map(choice => btn(choice.label, () => {
    setStudentRange(choice.range);
    studentMonth = choice.range.from.slice(0, 7) === choice.range.to.slice(0, 7) ? choice.range.from.slice(0, 7) : '';
    render();
  }, 'choice-chip' + (active(choice) ? ' active' : ''), `data-period-preset="${choice.label}"`)).join('')}</div></div>`;
}
function setStudentRange(range,month=''){
  studentRange={...range};studentMonth=month;
  if(analysisWorkspaceState?.scope===studentAnalysisScope())analysisWorkspaceState.period={...range};
}
function selectStudentMonth(month) {
  setStudentRange(C.monthRange(month),month);
}
function selectStudentSemester(term) {
  const range = C.semesterRange(settings(), term);
  if (!range) return;
  setStudentRange(range);
  render();
}
// 기록 탭의 '관계 통계': 마음 지도 최신 회차의 짝 카드에 그 두 학생이 함께 나온 기록을 바로 붙인다.
// 마음 지도 화면(우리 반 탭)과 달리 짝 하나를 카드 하나로 두고(갈등 → 일방적 호감 → 상호 친밀 순),
// 기록은 `pairRecordsBlock`이 같은 순수 함수로 골라 최근 3건과 전체 보기 모달까지 그림다.
// 설문·기록 모두 읽기만 하고 DB는 건드리지 않는다.
function relationStatistics() {
  const signals = C.surveyPairSignals(db());
  const panel = body => `<section class="panel relation-statistics" aria-label="관계 통계">${body}</section>`;
  if (!signals.survey) return panel('<h3>관계 통계 · 마음 지도</h3><p class="muted">아직 마음 지도 설문이 없습니다. 우리 반 탭에서 설문을 마치면 짝별 관계와 두 학생이 함께 나온 기록이 여기에 모입니다.</p>');
  const order = ['갈등·불편 주의', '일방적 호감', '상호 친밀'],
    rank = p => { const i = order.findIndex(type => p.types.includes(type)); return i < 0 ? order.length : i; },
    no = id => db().students.find(s => s.id === id)?.no ?? 0,
    pairs = signals.pairs.filter(p => p.types.length).sort((a, b) => rank(a) - rank(b) || no(a.a) - no(b.a) || no(a.b) - no(b.b));
  const card = p => {
    const signal = rank(p) === 0 ? 'is-warning' : rank(p) === 1 ? 'is-neutral' : 'is-positive';
    return `<article class="survey-analysis-card ${signal} relation-pair" data-pair="${esc(p.a)}:${esc(p.b)}"><strong>${esc(name(p.a))} ↔ ${esc(name(p.b))}</strong><p>${esc(p.types.join(' · '))} · 응답 위치 차이 ${p.distance.toFixed(1)}</p>${pairRecordsBlock(p.a, p.b, {
      database: db(),
      renderRecord: r => recordCard(r, false, true),
      empty: '<p class="muted pair-records-empty">함께 나온 기록 0건</p>'
    })}</article>`;
  };
  return panel(`<h3>관계 통계 · ${esc(signals.survey.title)}</h3><p class="muted relation-note">마음 지도 최신 회차 · 응답 ${signals.submitted.length}/${students().length}명. 짝 아래 기록은 회차·조회 기간과 상관없이 두 학생이 함께 나온 전체 기록입니다.</p>${pairs.length ? `<div class="survey-analysis-grid relation-grid">${pairs.map(card).join('')}</div>` : '<p class="muted">이번 회차에는 확인된 짝 신호가 없습니다.</p>'}`);
}
function syncStudentRange(){
  const scope=studentAnalysisScope(),today=C.today();
  if(scope!==studentRangeScope||!studentRange){
    studentRangeScope=scope;studentSort='number';
    const semester=[1,2].map(term=>C.semesterRange(settings(),term)).find(range=>range&&range.from<=today&&today<=range.to);
    if(semester){setStudentRange({from:semester.from,to:today});}else selectStudentMonth(today.slice(0,7));
  }
}
export function studentsView(){
  syncStudentRange();
  const ai=state.analysisSection==='ai';
  return `<section class="student-analysis-page"><header class="student-analysis-header"><h2 id="student-analysis-heading" tabindex="-1">학생 분석</h2><nav class="analysis-view-nav" aria-label="학생 분석 보기" data-nav-glass="analysis"><span class="nav-glass-pill" aria-hidden="true"><span class="nav-glass-pill-fill"></span></span>${[['observations','통계 · 관찰 키워드'],['ai','생기부 · AI 작업']].map(([key,label])=>btn(label,()=>navigate(key==='ai'?'기록/학생 분석/생기부':'기록/학생 분석'),'choice-chip'+((ai?'ai':'observations')===key?' active':''),`data-analysis-view="${key}" ${(ai?'ai':'observations')===key?'aria-current="page"':''}`)).join('')}</nav></header>${ai?analysisWorkbenchView():studentsStatisticsView()}</section>`;
}
function observationCompanions(word){
  return word.cooccurrences.map(other=>`${other.text}(${other.count})`).join(' · ')||'없음';
}
function observationKeyword(word,label){
  const companions=esc(observationCompanions(word));
  return `<details class="observation-keyword-context" data-observation-keyword="${esc(word.text)}"><summary aria-label="${esc(label+' '+word.text+' '+word.count+'건 맥락')}"><span class="observation-keyword choice-chip"><b>${esc(word.text)}</b> ${word.count}</span></summary><div class="analysis-context"><p><b>함께 나온 말</b> · ${companions}</p><p><b>분야</b> · ${word.areas.map(area=>esc(area.area)+'('+area.count+')').join(' · ')||'등록된 분야 없음'}</p><p class="muted">최근 원문 기록</p>${word.records.map(record=>`<p data-observation-record><time datetime="${esc(record.date)}">${esc(C.formatDate(record.date))}</time> · ${esc(record.text.replace(/\s+/gu,' ').trim())}</p>`).join('')}</div></details>`;
}
function observationContextOverview(summary){
  const entries=[['praise','칭찬'],['advice','조언'],['record','기록']].flatMap(([kind,label])=>summary.keywords[kind].map(word=>({word,label})));
  const areas=[...new Set(entries.flatMap(({word})=>word.areas.map(area=>area.area)))];
  const groups=areas.map(area=>({area,entries:entries.filter(({word})=>word.areas.some(row=>row.area===area))}));
  const unassigned=entries.filter(({word})=>!word.areas.length);
  if(unassigned.length)groups.push({area:'분야 미지정',entries:unassigned});
  return `<section class="observation-student observation-context-overview" aria-label="분야별 관찰 맥락"><h4>분야별 관찰 맥락</h4><p class="muted">분야 ↔ 핵심 키워드 ↔ 함께 나온 말 · 개인 기록에서 함께 나온 낱말입니다.</p>${groups.length?`<dl class="observation-completion">${groups.map(group=>`<div data-observation-area="${esc(group.area)}"><dt>${esc(group.area)}</dt><dd>${group.entries.map(({word,label})=>`<div><span class="observation-keyword">${esc(label)} · <b>${esc(word.text)}</b> ${word.count}</span> ↔ ${esc(observationCompanions(word))}</div>`).join('')}</dd></div>`).join('')}</dl>`:'<p class="muted">표시할 관찰 키워드가 없습니다.</p>'}</section>`;
}
function observationKeywordsView(range){
  const analysis=C.behaviorAnalysis(db(),range.from,range.to,{keywordContext:true}),rate=value=>value==null?'—':value+'%';
  const words=(summary,kind,label)=>summary.keywords[kind].length?summary.keywords[kind].map(word=>observationKeyword(word,label)).join(''):'<span class="muted">기록 없음</span>';
  return `<section class="panel observation-keywords"><header><h3>관찰 키워드 현황</h3><p class="muted">낱말을 누르면 함께 나온 말과 최근 원문이 펼쳐집니다. 숫자는 해당 낱말이 나온 개인 기록 수입니다. 단체 기록은 제외하며, 기록 빈도로 능력이나 성향을 판정하지 않습니다.</p></header><div class="observation-grid">${students().map(student=>{const summary=C.behaviorSummary(db(),student.id,range.from,range.to,analysis),gap=summary.recordGap;return `<article class="observation-student" data-observation-student="${esc(student.id)}"><header><h4>${btn(esc(name(student.id)),()=>studentDetail(student.id,range.from,range.to))}</h4>${btn('생기부 · AI 작업',()=>studentAnalysis([student.id],range.from,range.to),'',`aria-label="${esc(name(student.id))} 생기부 · AI 작업"`)}</header><div class="observation-kinds">${[['praise','칭찬'],['advice','조언'],['record','기록']].map(([kind,label])=>`<div class="observation-kind is-${kind}"><span>${label} ${summary[kind]}</span><div>${words(summary,kind,label)}</div></div>`).join('')}</div><dl class="observation-completion"><div><dt>과제</dt><dd>제때 ${rate(summary.assignments.onTimeRate)} · 지각 ${rate(summary.assignments.lateRate)}<small>${summary.assignments.onTime} / ${summary.assignments.late} / ${summary.assignments.missed}건 · 전체 ${summary.assignments.total}건</small></dd></div><div><dt>매일 챙기기</dt><dd>제때 ${rate(summary.routines.onTimeRate)} · 지각 ${rate(summary.routines.lateRate)}<small>${summary.routines.onTime} / ${summary.routines.late} / ${summary.routines.missed}건 · 전체 ${summary.routines.total}건</small></dd></div></dl><p class="observation-gap">${gap.days==null?'비교할 기록 기간이 없습니다.':gap.days===0?'오늘 개별 기록이 있습니다.':`최근 ${gap.days}일 기록 없음`}${!gap.hasIndividualRecord?' · 개인 기록 없음':''}<small>${esc(C.formatDate(gap.asOf))} 기준${gap.lastDate?' · 최근 기록 '+esc(C.formatDate(gap.lastDate)):''}</small></p></article>`;}).join('')||'<p class="muted">등록된 학생이 없습니다.</p>'}</div></section>`;
}

function studentsStatisticsView() {
  const today=C.today();
  const range = {
    ...studentRange
  };
  const summary = C.classStatisticsSummary(db(), today);
  const rows = students().map(student => {
    const score = C.studentScoreSummary(db(), student.id, today, range.from, range.to),
      pending = C.pending(db(), student.id, today).length + C.pendingRoutines(db(), student.id, today).length;
    return {
      student,
      score,
      attention: score.advice + pending
    };
  });
  rows.sort((a, b) => (studentSort === 'stars' ? b.score.total - a.score.total : studentSort === 'attention' ? b.attention - a.attention : 0) || a.student.no - b.student.no);
  const change = n => `<span class="score-change ${n > 0 ? 'positive' : n < 0 ? 'negative' : 'neutral'}">(${n > 0 ? '+' : ''}${n})</span>`;
  return `<div class="toolbar"><div><h3>건수 · 관계 통계</h3><small>누적 별 개수 · 선택 기간 변화 ${esc(C.formatDate(range.from))} ~ ${esc(C.formatDate(range.to))}</small></div><div class="row">${btn('CSV 가져오기', () => recordImportDialog())}${btn('학생 선택 / 전체 내보내기', () => reportDialog(null, range.from, range.to))}</div></div><div class="statistics-summary" aria-label="이번 달 학급 요약"><span class="badge tone-yellow">이번 달 별 ${summary.total}개</span><span class="badge tone-praise">칭찬 ${summary.praise} : 조언 ${summary.advice} · 칭찬 ${summary.praisePercent}%</span><span class="badge tone-mint">칭찬 영역 TOP 1 · ${summary.topArea ? esc(summary.topArea) + ' ' + summary.topCount + '건' : '아직 없음'}</span></div><div class="statistics-filters"><div class="statistics-sort row"><label class="sort-control">${icon('sort')}<select id="student-sort" aria-label="학생 정렬 기준">${opts([['number','번호순'],['stars','별 개수 많은 순'],['attention','관심 필요']],studentSort)}</select></label></div><div class="student-period-controls row"><input type="month" id="student-month" aria-label="학생 조회 월" value="${esc(studentMonth)}">${studentPeriodControls()}</div><div class="row student-custom-range">${dateRangeField(range.from,range.to,selected=>{setStudentRange(selected);render();},'학생 분석 조회 기간')}</div></div>${observationKeywordsView(range)}<details class="analysis-general-counts" open><summary>전체 별·건수·분야 통계 (단체 기록 포함)</summary><div class="table-wrap"><table class="student-score-table"><thead><tr><th>학생</th><th>전체</th><th>칭찬</th><th>조언</th><th>분야별</th></tr></thead><tbody>${rows.map(({
    student,
    score
  }) => {
    return `<tr><td>${btn(esc(name(student.id)), () => studentDetail(student.id, range.from, range.to))}</td><td>별 ${score.total}개${change(score.change)}</td><td>${score.praise}${change(score.praiseChange)}</td><td>${score.advice}${change(score.adviceChange)}</td><td><div class="statistics-area-badges">${C.areaNames(db(), true).filter(area => score.areas[area]).map(area => `<span class="badge statistics-area-badge ${score.areas[area] < 0 ? 'tone-advice' : 'tone-praise'}">${esc(area)} ${score.areas[area]}</span>`).join('')}</div></td></tr>`;
  }).join('')}</tbody></table></div></details>${relationStatistics()}${!students().length ? empty('등록된 학생이 없습니다.', '학생을 추가하거나 설정에서 명단을 붙여 넣으세요.') : ''}${bindStudentMonth()}`;
}
function bindStudentMonth() {
  setTimeout(() => {
    const sort=$('#student-sort');if(sort)sort.onchange=()=>{studentSort=sort.value;render();};
    const input = $('#student-month');
    if (input) input.onchange = () => {
      if (!input.value) return;
      selectStudentMonth(input.value);
      render();
    };
  }, 0);
  return '';
}
export function studentDetail(id, from = state.date.slice(0, 7) + '-01', to = state.date) {
  const s = db().students.find(s => s.id === id);
  if (!s) return;
  const score = C.scores(db(), id, from, to),
    records = db().records.filter(r => r.studentIds.includes(id) && r.date >= from && r.date <= to).sort((a, b) => b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt)),
    pending = C.pending(db(), id, state.date);
  modal(name(id), `<div class="student-kingdom-detail">${C.kingdomBadge(s, C.kingdomCounts(db(), s.id), C.kingdomConfig(db()))}<details><summary>👑 획득한 칭호 목록</summary>${C.kingdomSummary(C.kingdomCounts(db(), s.id), C.kingdomConfig(db()), s)}</details></div><div class="student-detail-content" data-student-id="${esc(id)}" data-from="${esc(from)}" data-to="${esc(to)}"><div class="student-detail-actions" role="group" aria-label="학생 관리">${btn('+ 기록', () => recordEditor({
    studentIds: [id],
    date: state.date
  }))}${btn('학생 종합 분석', () => studentAnalysis([id], from, to), 'consult-open')}${btn(icon('eye')+'<span>학생 화면으로 보기</span>', () => previewStudent(s.id))}${btn('보고서로 내보내기', () => reportDialog(id, from, to), 'primary')}<div class="student-range-presets" role="group" aria-label="조회 기간 선택">${btn('이번 주', () => studentDetail(id, C.addDays(state.date, -((C.weekday(state.date) + 6) % 7)), state.date))}${btn('이번 달', () => studentDetail(id, state.date.slice(0, 7) + '-01', state.date))}</div></div><div class="student-detail-range"><div class="student-range-dates"><span class="date-control"><span class="date-display" aria-hidden="true">${esc(C.formatDate(from)) || '날짜 선택'}</span><input aria-label="기록 조회 시작" type="date" id="student-from" value="${from}"></span><span>~</span><span class="date-control"><span class="date-display" aria-hidden="true">${esc(C.formatDate(to)) || '날짜 선택'}</span><input aria-label="기록 조회 종료" type="date" id="student-to" value="${to}"></span>${btn('조회', () => studentDetail(id, $('#student-from').value, $('#student-to').value))}</div></div><div class="panel" style="margin-top:14px"><h3>별 ${score.total}개 · 기간 요약</h3><div class="chips area-summary-chips" style="--chip-count:${Math.min(C.areaNames(db(), true).length, 6)}">${C.areaNames(db(), true).map(a => badge(a + ' ' + score.areas[a], a)).join('')}</div></div><h3>미완료 과제 ${pending.length}건</h3>${pending.map(({
    assignment: a,
    date: d
  }) => btn(esc(C.formatDate(d) + ' ' + a.title), () => taskStateEditor(a, d, id))).join('') || '<p class="muted">남은 과제가 없습니다.</p>'}<details style="margin-top:14px"><summary>과제 처리 이력</summary>${db().assignmentStates.filter(x => x.studentId === id && x.date >= from && x.date <= to).map(x => `<p>${esc(C.formatDate(x.date))} · ${esc(db().assignments.find(a => a.id === x.assignmentId)?.title || '(삭제된 과제)')} · ${esc(x.status)} ${esc(x.memo)}</p>`).join('') || '<p>처리 이력 없음</p>'}</details><details><summary>출결 제외 이력</summary><p>${db().attendance.filter(x => x.studentId === id && x.excluded).map(x => esc(C.formatDate(x.date))).sort().join(' · ') || '없음'}</p></details><h3 style="margin-top:20px">기록 ${records.length}건</h3>${records.length ? `<div class="record-search"><input type="search" id="student-record-search" placeholder="기록 내용에서 단어 찾기" aria-label="기록 내용에서 단어 찾기" autocomplete="off"><button type="button" id="student-record-search-clear" class="record-search-clear" aria-label="검색어 지우기" hidden>✕</button></div><p class="muted record-search-summary" id="student-record-search-summary" hidden></p>` : ''}<div id="student-record-list">${records.map(r => recordCard(r, true, true)).join('') || empty('조회 기간에 기록이 없습니다.')}${records.length ? '<p class="muted record-search-empty" id="student-record-search-empty" hidden>검색어와 맞는 기록이 없습니다.</p>' : ''}</div></div>`, null, '저장', '', {titleAction: btn('학생 수정', () => studentEditor(s), 'student-detail-edit')});
  bindStudentRecordSearch(records);
}
function bindStudentRecordSearch(records) {
  const field = $('#student-record-search');
  if (!field) return;
  const items = [...document.querySelectorAll('#student-record-list article.record')],
    haystack = new Map(records.map(r => [r.id, [r.text, r.action, C.recordLabel(r), ...C.recordAreas(r)].join(' ').toLowerCase()])),
    summary = $('#student-record-search-summary'),
    emptyMessage = $('#student-record-search-empty'),
    clear = $('#student-record-search-clear');
  const apply = () => {
    const query = field.value.trim().toLowerCase();
    let shown = 0;
    for (const item of items) {
      const match = !query || (haystack.get(item.dataset.recordId) || '').includes(query);
      item.hidden = !match;
      if (match) shown += 1;
    }
    if (clear) clear.hidden = !field.value;
    if (summary) {
      summary.hidden = !query;
      summary.textContent = query ? `기록 ${items.length}건 중 ${shown}건 표시` : '';
    }
    if (emptyMessage) emptyMessage.hidden = !query || shown > 0;
  };
  field.oninput = apply;
  field.onkeydown = event => {
    if (event.key !== 'Escape') return;
    field.value = '';
    apply();
  };
  if (clear) clear.onclick = () => {
    field.value = '';
    apply();
    field.focus();
  };
  apply();
}
export async function resetStudentPassword(id) {
  const student = db().students.find(row => row.id === id);
  if (!student) return;
  const password = String(settings().defaultStudentPassword || '');
  if (!password) throw Error('먼저 [초기화 비밀번호 설정]에서 반 공통 초기 비밀번호를 정해야 학생 비밀번호를 초기화할 수 있습니다.');
  validateKoreanPassword(password);
  if (!confirm(`${student.no}. ${student.name} 학생의 비밀번호를 반 공통 초기 비밀번호로 초기화할까요?`)) return;
  await commit([up('students', {
    ...student,
    password,
    passwordChanged: false,
    passwordResetRequired: true
  })], '비밀번호를 초기화했습니다. 학생은 다음 로그인 시 새 비밀번호를 설정합니다.');
}
export function studentEditor(s = null) {
  const row = s || {
    id: C.uid(),
    no: Math.max(0, ...students().map(s => s.no)) + 1,
    name: '',
    group: '',
    seat: null,
    academicYear: settings().academicYear,
    studentCode: '',
    createdAt: C.now()
  };
  modal(s ? '학생 수정' : '학생 추가', `<div class="formgrid">${input('번호', 'no', row.no, 'number', 'min="1" required')}${input('이름', 'name', row.name, 'text', 'required')}<label>성별<select name="gender">${opts([['','미지정'],['남','남'],['여','여']],row.gender||'')}</select></label>${input('별명', 'alias', row.nickname || row.alias || '')}</div>${s ? btn('비밀번호 초기화', () => resetStudentPassword(row.id), 'danger') : ''}<p class="muted">개별 설정 전에는 반 공통 초기 비밀번호가 적용됩니다. 학생은 첫 로그인 시 새 비밀번호를 설정합니다. 비밀번호는 암호화되어 저장되므로 선생님도 볼 수 없고, 초기화만 할 수 있습니다.</p>`, async f => {
    const next = {
      ...(db().students.find(current => current.id === row.id) || row),
      no: Number(f.get('no')),
      name: f.get('name').trim(),
      alias: f.get('alias'),
      gender: ['남','여'].includes(f.get('gender'))?f.get('gender'):'',
      ...(String(f.get('alias') || '') !== (row.nickname || row.alias || '') ? { nickname: /^[가-힣]{1,8}$/.test(String(f.get('alias') || '')) ? f.get('alias') : null } : {}),
      deletedAt: null
    };
    if (!next.name || !Number.isInteger(next.no) || next.no < 1) throw Error('번호와 이름을 확인하세요.');
    const duplicate = students().filter(x => x.id !== row.id && x.no === next.no);
    if (duplicate.length && !confirm('같은 번호 학생이 있습니다. 그대로 저장할까요?')) return;
    if (!s) {
      const removed = db().students.find(x => x.deletedAt && x.no === next.no && x.name === next.name);
      if (removed && confirm('같은 번호·이름의 나간 학생이 있습니다. 기존 기록과 다시 연결할까요?')) {
        next.id = removed.id;
        next.createdAt = removed.createdAt;
        next.seat = null;
      }
    }
    await commit(C.withAutoSeats(db(), [up('students', next)]));
    closeModal();
  });
}
export function reportDialog(id, from, to) {
  if (id) {
    C.dates(from, to);
    const student = db().students.find(row => row.id === id);
    if (!student) throw Error('학생을 찾지 못했습니다.');
    closeModal();
    showReports([{
      student,
      records: C.reportRecords(db(), id, from, to)
    }], from, to, settings().reportPrintMode || 'color', false);
    return;
  }
  const list = students(),
    selected = list.map(s => s.id);
  if (!list.length) throw Error('내보낼 학생이 없습니다.');
  modal('학생 보고서 내보내기', `<div class="formgrid">${input('시작일', 'from', from, 'date', 'required')}${input('종료일', 'to', to, 'date', 'required')}</div><div class="report-targets"><div class="row">${btn('전체 학생 선택', () => document.querySelectorAll('#modal-form [name=reportStudents]').forEach(el => el.checked = true))}${btn('선택 해제', () => document.querySelectorAll('#modal-form [name=reportStudents]').forEach(el => el.checked = false))}</div>${multiple(list.map(s => [s.id, s.no + '. ' + s.name]), 'reportStudents', selected)}</div>${checkbox('작성 및 수정일 포함', 'includeTimestamps')}<p class="muted">추가기록은 인쇄 포함으로 지정한 건만 출력합니다.</p>`, async f => {
    const from = f.get('from'),
      to = f.get('to');
    C.dates(from, to);
    const ids = new Set(f.getAll('reportStudents')),
      targets = list.filter(s => ids.has(s.id));
    if (!targets.length) throw Error('학생을 1명 이상 선택하세요.');
    const reports = targets.map(student => ({
      student,
      records: C.reportRecords(db(), student.id, from, to)
    }));
    closeModal();
    showReports(reports, from, to, settings().reportPrintMode || 'color', !!f.get('includeTimestamps'));
  }, '보고서 열기');
}
export function reportPreview(s, from, to) {
  showPrint(s, from, to, C.reportRecords(db(), s.id, from, to));
}
export function showPrint(s, from, to, records) {
  showReports([{
    student: s,
    records
  }], from, to, settings().reportPrintMode || 'color', false);
}
function reportPage(s, from, to, records, timestamps) {
  return `<section class="report-page"><p>오늘의 별 · ${esc(settings().className)}</p><h1>${esc(settings().reportHeader)}</h1><div class="report-student-meta"><strong>${esc(s.no)}. ${esc(s.name)}</strong><br><span class="muted">${esc(C.formatDate(from))} ~ ${esc(C.formatDate(to))}</span></div><h2>기간 요약</h2><p>칭찬 ${records.filter(r => r.kind === '칭찬').length}건 · 조언 ${records.filter(r => r.kind === '지도').length}건</p><table><thead><tr>${C.areaNames(db(), true).map(a => `<th>${esc(a)}</th>`).join('')}</tr></thead><tbody><tr>${C.areaNames(db(), true).map(a => `<td>${records.filter(r => (r.areas || []).includes(a)).reduce((n, r) => n + C.delta(r), 0)}</td>`).join('')}</tr></tbody></table><h2 style="margin-top:22px">학교생활 기록</h2>${records.map(r => `<article class="record ${r.kind === '칭찬' ? 'report-praise' : r.kind === '지도' ? 'report-advice' : ''} ${r.kind === '추가기록' && r.extraType === '사건' ? 'incident-record' : ''}"><strong>${esc(C.formatDate(r.date))}${C.recordPeriod(r.period) ? ' ' + esc(C.recordPeriod(r.period)) : ''} · ${esc(C.recordLabel(r))}</strong>${timestamps ? `<small class="report-timestamps">작성 ${esc(C.formatTimestamp(r.createdAt))}${r.updatedAt ? ' · 수정 ' + esc(C.formatTimestamp(r.updatedAt)) : ''}</small>` : ''}<div class="body">${esc(C.redact(r.text,db(),s.id))}</div>${r.action ? `<p class="body" style="margin-top:8px">지도 내용: ${esc(C.redact(r.action,db(),s.id))}</p>` : ''}${(r.areas || []).length ? `<div class="report-areas">${C.recordAreas(r).map(area => `<span class="report-area">${esc(area)}</span>`).join('')}</div>` : ''}</article>`).join('')}</section>`;
}
function showReports(reports, from, to, mode, timestamps = false) {
  const root = document.createElement('div');
  root.className = 'print-root report-' + (mode === 'mono' ? 'monochrome' : 'color');
  const changeMode = mode => {
    root.classList.toggle('report-monochrome', mode === 'mono');
    root.classList.toggle('report-color', mode === 'color');
    root.querySelectorAll('[data-report-color]').forEach(b => {
      const active = b.dataset.reportColor === mode;
      b.classList.toggle('primary', active);
      b.setAttribute('aria-pressed', String(active));
    });
  };
  root.innerHTML = `<div class="no-print row report-toolbar"><div class="report-color-buttons" role="group" aria-label="출력 색상">${btn('컬러', () => changeMode('color'), mode === 'color' ? 'primary' : '', 'data-report-color="color" aria-pressed="' + (mode === 'color') + '"')}${btn('흑백', () => changeMode('mono'), mode === 'mono' ? 'primary' : '', 'data-report-color="mono" aria-pressed="' + (mode === 'mono') + '"')}</div>${btn('인쇄 / PDF 저장', () => window.print(), 'primary')}${btn('보고서 닫기', () => {
    root.remove();
    document.body.classList.remove('report-open');
  })}<small>브라우저 인쇄 설정의 머리글·바닥글을 끄면 출력 시각과 주소가 빠집니다.</small></div>${reports.map(({
    student,
    records
  }) => reportPage(student, from, to, records, timestamps)).join('')}`;
  document.querySelector('.print-root')?.remove();
  document.body.append(root);
  document.body.classList.add('report-open');
  root.scrollIntoView();
}

// 클립보드 API가 막힌 환경(권한·비보안 화면·구형 브라우저)에서도 복사되도록 옛 방식을 남겨 둔다.
function fallbackCopy(text) {
  const field=document.createElement('textarea'),previous=document.activeElement;
  field.value=text;field.readOnly=true;field.style.cssText='position:fixed;top:0;left:0;opacity:0';
  (document.querySelector('dialog[open] .dialog-body')||document.body).append(field);
  try{field.select();return !!document.execCommand('copy');}
  catch{return false;}
  finally{field.remove();previous?.focus?.({preventScroll:true});}
}
async function copyBehavior(text) {
  text=C.maskContactNumbers(text);
  if(!text.trim()){toast('복사할 내용이 없습니다.');throw Error('복사할 내용이 없습니다.');}
  try {
    if(navigator.clipboard?.writeText)await navigator.clipboard.writeText(text);
    else if(!fallbackCopy(text))throw Error('copy');
  } catch {
    // 브라우저가 클립보드 쓰기를 거부해도 옛 방식으로 한 번 더 시도하고, 그것도 안 되면 알린다.
    if(!fallbackCopy(text)){toast('복사하지 못했습니다. 문장을 선택해 직접 복사해 주세요.');throw Error('복사하지 못했습니다.');}
  }
  toast('복사했습니다.');
  return true;
}
// Drafts stay on this device, keyed by class and student id.
const BEHAVIOR_DRAFT_KEY = 'startoday-behavior-drafts-v1';
function behaviorDraftScope() {
  return `${store.mode || 'local'}:${store.classId || 'default'}`;
}
function readBehaviorDrafts() {
  try {
    const saved = JSON.parse(localStorage.getItem(BEHAVIOR_DRAFT_KEY) || '{}'),
      rows = saved && typeof saved === 'object' ? saved[behaviorDraftScope()] : null;
    return rows && typeof rows === 'object' ? rows : {};
  } catch {
    return {};
  }
}
function writeBehaviorDrafts(rows) {
  try {
    const saved = JSON.parse(localStorage.getItem(BEHAVIOR_DRAFT_KEY) || '{}'),
      next = saved && typeof saved === 'object' ? saved : {};
    next[behaviorDraftScope()] = rows;
    localStorage.setItem(BEHAVIOR_DRAFT_KEY, JSON.stringify(next));
    return true;
  } catch {
    return false;
  }
}
function savedBehaviorDraft(id) {
  const row = readBehaviorDrafts()[id];
  return row && typeof row.text === 'string' ? row : null;
}
function saveBehaviorDraft(id, text) {
  const rows = readBehaviorDrafts(),
    value = String(text ?? '');
  if (!value.trim()) {
    delete rows[id];
    return writeBehaviorDrafts(rows);
  }
  rows[id] = {text: value, updatedAt: new Date().toISOString()};
  return writeBehaviorDrafts(rows);
}
function clearBehaviorDraft(id) {
  const rows = readBehaviorDrafts();
  delete rows[id];
  return writeBehaviorDrafts(rows);
}
let analysisWorkspaceState=null,analysisPasteTimer=null;
function studentAnalysisScope(){return `${store.mode}:${store.classId}:${db()?.settings?.[0]?.academicYear||''}:${store.archiveYear||''}`;}
function analysisWorkspace(){
  const scope=studentAnalysisScope();
  if(!analysisWorkspaceState||analysisWorkspaceState.scope!==scope){
    clearTimeout(analysisPasteTimer);
    analysisWorkspaceState={scope,period:{...studentRange},selectedIds:students().map(s=>s.id),pastedText:'',parsed:{partA:'',students:[],items:[]},checked:new Set(),targetLength:500,error:''};
  }
  analysisWorkspaceState.selectedIds=analysisWorkspaceState.selectedIds.filter(id=>students().some(s=>s.id===id));
  return analysisWorkspaceState;
}
registerReloadGuard(()=>!!analysisWorkspaceState&&analysisWorkspaceState.scope===studentAnalysisScope()&&!!analysisWorkspaceState.pastedText.trim());
export function studentAnalysis(ids=null,from=studentRange?.from||state.date.slice(0,7)+'-01',to=studentRange?.to||state.date){
  syncStudentRange();C.dates(from,to);
  setStudentRange({from,to});
  const model=analysisWorkspace();model.selectedIds=ids?students().filter(s=>ids.includes(s.id)).map(s=>s.id):students().map(s=>s.id);
  closeModal();
  return navigate('기록·살피기/학생 분석/생기부').then(()=>{const heading=$('#student-analysis-heading');heading?.focus({preventScroll:true});heading?.scrollIntoView({block:'start'});});
}
export function behaviorConverter(...args){return studentAnalysis(...args);}
export function consultationSheet(id,from,to){return studentAnalysis([id],from,to);}
function analysisSelectedStudents(model){return students().filter(s=>model.selectedIds.includes(s.id));}
function analysisSavedStatus(id){const saved=savedBehaviorDraft(id);return saved?`저장된 초안 · ${C.formatTime(saved.updatedAt)}`:'고치면 이 기기에 자동 저장됩니다';}
function analysisDraftField(id){return [...document.querySelectorAll('[data-behavior-draft]')].find(field=>field.dataset.behaviorDraft===id);}
function analysisSaveDraft(id){const field=analysisDraftField(id);if(!field)return;const ok=saveBehaviorDraft(id,field.value),status=field.closest('.behavior-result')?.querySelector('[data-behavior-status]');if(status){status.textContent=analysisSavedStatus(id);status.classList.toggle('is-saved',!!savedBehaviorDraft(id));}if(!ok)toast('자동 저장 공간을 쓸 수 없습니다. 초안을 복사해 두세요.');}
function analysisRegenerate(id){
  const model=analysisWorkspace();if(savedBehaviorDraft(id)&&!confirm(`${name(id)}의 저장된 초안을 현재 기록으로 바꿀까요?`))return;
  const field=analysisDraftField(id);if(field){field.value=C.behaviorDraft(C.behaviorSummary(db(),id,model.period.from,model.period.to));analysisSaveDraft(id);toast('초안을 새로 만들었습니다.');}
}
function analysisForget(id){
  if(!savedBehaviorDraft(id))return toast('저장된 초안이 없습니다.');
  if(!confirm(`${name(id)}의 저장된 초안을 지울까요?`))return;
  clearBehaviorDraft(id);const field=analysisDraftField(id);if(field)field.value='';const status=field?.closest('.behavior-result')?.querySelector('[data-behavior-status]');if(status){status.classList.remove('is-saved');status.textContent=analysisSavedStatus(id);}toast('저장된 초안을 지웠습니다.');
}
function analysisDraftRows(){
  const model=analysisWorkspace();if(!model.selectedIds.length)throw Error('학생을 선택하세요.');
  const analysis=C.behaviorAnalysis(db(),model.period.from,model.period.to);
  return analysisSelectedStudents(model).map(s=>({student:s,text:C.maskContactNumbers(analysisDraftField(s.id)?.value??savedBehaviorDraft(s.id)?.text??''),count:C.behaviorSummary(db(),s.id,model.period.from,model.period.to,analysis).records.length}));
}
function analysisDraftText(){return analysisDraftRows().map(({student,text})=>`${name(student.id)}\n${text}`).join('\n\n');}
function analysisDownloadDrafts(kind){
  const model=analysisWorkspace(),rows=analysisDraftRows(),stamp=C.today().replaceAll('-',''),range=`${C.formatDate(model.period.from)} ~ ${C.formatDate(model.period.to)}`;
  if(kind==='csv'){
    const quote=value=>{const text=String(value??''),safe=/^[=+\-@\t\r\n]|^\s+[=+\-@]/u.test(text)?"'"+text:text;return '"'+safe.replace(/"/g,'""')+'"';};
    saveFile(`행발_초안_${stamp}.csv`,'\uFEFF'+['번호,학생,기간,개인 기록 수,초안',...rows.map(({student,text,count})=>[student.no,C.studentLabel(student),range,count,text].map(quote).join(','))].join('\r\n'),'text/csv;charset=utf-8');
  }else saveFile(`행발_초안_${stamp}.txt`,rows.map(({student,text})=>`${name(student.id)}\n${text}`).join('\n\n'),'text/plain;charset=utf-8');
  toast('초안 파일로 내려받았습니다.');
}
function analysisResultCards(model){
  const list=analysisSelectedStudents(model);if(!list.length)return empty('분석할 학생을 선택하세요.','위의 학생 선택에서 개별 학생이나 전체 학생을 고르세요.');
  const analysis=C.behaviorAnalysis(db(),model.period.from,model.period.to,{keywordContext:true});
  return `<p class="analysis-result-count muted">${esc(C.formatDate(model.period.from))} ~ ${esc(C.formatDate(model.period.to))} · ${list.length}명</p><div class="analysis-result-grid">${list.map(student=>{
    const summary=C.behaviorSummary(db(),student.id,model.period.from,model.period.to,analysis),saved=savedBehaviorDraft(student.id),draft=saved?.text??C.behaviorDraft(summary),label=name(student.id),fieldId='analysis-draft-'+student.id;
    return `<article class="behavior-result" data-behavior-id="${esc(student.id)}"><header><h3>${esc(label)}</h3><p class="muted analysis-counts">개인 칭찬 ${summary.praise} · 조언 ${summary.advice} · 기록 ${summary.record} · 단체 기록 ${summary.groupRecords.length}건 별도</p><p class="analysis-completion-line">과제 제때 ${summary.assignments.onTime}/${summary.assignments.total} · 지각 ${summary.assignments.late} / 매일 챙기기 제때 ${summary.routines.onTime}/${summary.routines.total} · 지각 ${summary.routines.late}</p></header>${observationContextOverview(summary)}<div class="analysis-report-actions">${btn('인쇄 / PDF 저장',()=>printStudentAnalysis(student.id,model.period.from,model.period.to),'',`aria-label="${esc(label)} 인쇄 / PDF 저장"`)}<details class="analysis-report-preview"><summary>한 장 리포트 보기</summary>${consultationPage(C.consultationSummary(db(),student.id,model.period.from,model.period.to,analysis))}</details></div><label for="${esc(fieldId)}">행발 초안</label><textarea id="${esc(fieldId)}" data-behavior-draft="${esc(student.id)}" aria-label="${esc(label)} 행발 초안">${esc(draft)}</textarea><div class="row behavior-draft-meta"><span class="behavior-draft-status ${saved?'is-saved':''}" data-behavior-status="${esc(student.id)}">${esc(analysisSavedStatus(student.id))}</span>${btn('초안 새로 생성',()=>analysisRegenerate(student.id),'',`aria-label="${esc(label)} 초안 새로 생성"`)}${btn('저장된 초안 지우기',()=>analysisForget(student.id),'danger',`aria-label="${esc(label)} 저장된 초안 지우기"`)}</div><div class="row">${liquidCopy('초안 복사',()=>copyBehavior(analysisDraftField(student.id)?.value||''),{icon:icon('copy'),attrs:`aria-label="${esc(label)} 초안 복사"`})}</div><details><summary>개인 분석 근거 · 단체 기록 분리</summary><p>${summary.areas.map(area=>esc(`${area.area}: 칭찬 ${area.praise} / 조언 ${area.advice} / 기록 ${area.record}`)).join(' · ')}</p>${summary.records.map(record=>`<p>${esc(C.formatDate(record.date))} · ${esc(record.kind)} · ${esc(record.text)}${record.action?' / 추가내용: '+esc(record.action):''}</p>`).join('')||'<p>기간 내 개인 기록이 없습니다.</p>'}<details class="analysis-group-records"><summary>단체 기록 ${summary.groupRecords.length}건 (개인 집계 제외)</summary>${summary.groupRecords.map(record=>`<p>${esc(C.formatDate(record.date))} · ${esc(record.kind)} · ${esc(record.text)}${record.action?' / 추가내용: '+esc(record.action):''}${record.attendanceExcluded?' · 출결 제외일':''}</p>`).join('')||'<p>단체 기록이 없습니다.</p>'}</details>${analysisContextEvidence(summary)}</details></article>`;
  }).join('')}</div>`;
}
function analysisMaterialMarkup(model){
  const selected=analysisSelectedStudents(model),byCode=new Map(students().map(student=>[C.behaviorStudentCode(student),student]));
  const selectedCodes=new Set(selected.map(C.behaviorStudentCode)),items=model.parsed.items.filter(item=>selectedCodes.has(item.alias));
  const unknown=model.parsed.students.filter(alias=>!byCode.has(alias));
  return `${unknown.length?`<p class="analysis-inline-error" role="status">명단에서 찾을 수 없는 가명 ${esc(unknown.join(', '))}은 내보내지 않습니다.</p>`:''}${items.length?`<p class="muted analysis-part-a-state">${model.parsed.partA?'파트 A를 함께 감지했습니다.':'파트 A가 없으면 앞선 AI 대화의 기준으로 대조하도록 안내합니다.'}</p>${selected.filter(student=>items.some(item=>item.alias===C.behaviorStudentCode(student))).map(student=>{const alias=C.behaviorStudentCode(student);return `<details class="analysis-material-student" open><summary>${esc(alias)} · ${esc(name(student.id))}</summary><div class="analysis-material-categories">${C.BEHAVIOR_MATERIAL_CATEGORIES.map(category=>{const rows=items.filter(item=>item.alias===alias&&item.category===category);return `<fieldset><legend>${esc(category)}</legend>${rows.map(item=>`<label class="analysis-material-item" for="material-${esc(item.id)}"><input type="checkbox" id="material-${esc(item.id)}" data-material-id="${esc(item.id)}" ${model.checked.has(item.id)?'checked':''}><span>${esc(item.text)}</span></label>`).join('')||'<p class="muted">항목 없음</p>'}</fieldset>`;}).join('')}</div></details>`;}).join('')}`:`<p class="muted">${model.pastedText?'학생01 형식의 학생 제목, [카테고리], - 개별 항목을 확인하세요. 선택 학생의 항목만 표시합니다.':'AI 1차 결과를 붙여 넣으면 각 불릿을 따로 선택할 수 있습니다.'}</p>`}`;
}
function analysisUpdateAvailability(){
  const model=analysisWorkspace(),codes=new Set(analysisSelectedStudents(model).map(C.behaviorStudentCode)),items=model.parsed.items.filter(item=>codes.has(item.alias)),count=items.filter(item=>model.checked.has(item.id)).length;
  for(const button of document.querySelectorAll('[data-analysis-export]'))button.disabled=!model.selectedIds.length;
  const second=$('[data-second-stage-copy]');if(second)second.disabled=!count;
  const status=$('#analysis-material-count');if(status)status.textContent=`선택 ${count} / ${items.length}개 항목`;
  const selected=$('#analysis-selected-count');if(selected)selected.textContent=model.selectedIds.length+'명';
}
function analysisReplace(id,html){const root=document.getElementById(id);if(!root)return;root.querySelectorAll('[data-action]').forEach(button=>state.actions.delete(button.dataset.action));root.innerHTML=html;}
function refreshAnalysisResults(){const model=analysisWorkspace();analysisReplace('behavior-results',analysisResultCards(model));analysisReplace('analysis-material-list',analysisMaterialMarkup(model));analysisUpdateAvailability();}
function analysisSelectAll(selected){const model=analysisWorkspace();model.selectedIds=selected?students().map(s=>s.id):[];document.querySelectorAll('[name=behaviorStudents]').forEach(input=>input.checked=selected);refreshAnalysisResults();}
function analysisMaterialSelectAll(selected){const model=analysisWorkspace(),codes=new Set(analysisSelectedStudents(model).map(C.behaviorStudentCode));for(const item of model.parsed.items)if(codes.has(item.alias)){if(selected)model.checked.add(item.id);else model.checked.delete(item.id);}for(const input of document.querySelectorAll('[data-material-id]'))input.checked=model.checked.has(input.dataset.materialId);analysisUpdateAvailability();}
function analysisParsePaste(){
  const model=analysisWorkspace(),oldItems=new Map(model.parsed.items.map(item=>[item.id,item]));
  try{const parsed=C.parseBehaviorMaterials(model.pastedText),checked=new Set();for(const item of parsed.items)if(oldItems.get(item.id)?.text===item.text?model.checked.has(item.id):item.defaultSelected)checked.add(item.id);model.parsed=parsed;model.checked=checked;model.error='';}
  catch(error){model.parsed={partA:'',students:[],items:[]};model.checked=new Set();model.error=error.message;}
  analysisReplace('analysis-material-list',analysisMaterialMarkup(model));const error=$('#analysis-ai-error');if(error)error.textContent=model.error;$('#analysis-ai-paste')?.setAttribute('aria-invalid',String(!!model.error));analysisUpdateAvailability();
}
function bindAnalysisWorkbench(){
  const root=$('#student-analysis-workbench');if(!root)return;
  root.oninput=event=>{
    if(event.target.matches('[data-behavior-draft]'))analysisSaveDraft(event.target.dataset.behaviorDraft);
    if(event.target.id==='analysis-ai-paste'){analysisWorkspace().pastedText=event.target.value;clearTimeout(analysisPasteTimer);if(!event.isComposing)analysisPasteTimer=setTimeout(analysisParsePaste,160);}
    if(event.target.id==='analysis-target-length')analysisWorkspace().targetLength=Number(event.target.value);
  };
  root.oncompositionend=event=>{if(event.target.id==='analysis-ai-paste'){analysisWorkspace().pastedText=event.target.value;clearTimeout(analysisPasteTimer);analysisParsePaste();}};
  root.onchange=event=>{
    if(event.target.name==='behaviorStudents'){const model=analysisWorkspace();model.selectedIds=[...root.querySelectorAll('[name=behaviorStudents]:checked')].map(input=>input.value);refreshAnalysisResults();}
    if(event.target.matches('[data-material-id]')){const model=analysisWorkspace();if(event.target.checked)model.checked.add(event.target.dataset.materialId);else model.checked.delete(event.target.dataset.materialId);analysisUpdateAvailability();}
  };
}
function analysisWorkbenchView(){
  const model=analysisWorkspace(),list=students(),disabled=model.selectedIds.length?'':'disabled',exportAttrs=`data-analysis-export ${disabled}`;
  setTimeout(bindAnalysisWorkbench,0);
  const copySecond=async()=>{
    clearTimeout(analysisPasteTimer);if($('#analysis-ai-paste')?.value!==model.pastedText)model.pastedText=$('#analysis-ai-paste')?.value||'';analysisParsePaste();
    try{const prompt=C.behaviorSecondStagePrompt(db(),{studentIds:model.selectedIds,...model.period,parsed:model.parsed,selectedIds:[...model.checked],targetLength:model.targetLength});await copyBehavior(prompt);}
    catch(error){model.error=error.message;const field=$('#analysis-ai-error');if(field)field.textContent=error.message;throw error;}
  };
  return `<div id="student-analysis-workbench" class="behavior-converter student-analysis"><div class="analysis-workbench-controls"><div class="analysis-workbench-period">${dateRangeField(model.period.from,model.period.to,range=>{setStudentRange(range);render();},'분석 기간')}</div><details class="analysis-picker"><summary>학생 선택 <span id="analysis-selected-count">${model.selectedIds.length}명</span></summary><div class="row analysis-select-actions">${btn('전체 선택',()=>analysisSelectAll(true))}${btn('선택 해제',()=>analysisSelectAll(false))}</div><div class="behavior-students">${list.map(student=>`<label for="behavior-student-${esc(student.id)}"><input type="checkbox" id="behavior-student-${esc(student.id)}" name="behaviorStudents" value="${esc(student.id)}" ${model.selectedIds.includes(student.id)?'checked':''}>${esc(name(student.id))}</label>`).join('')}</div></details><details class="analysis-help"><summary>자료·비식별 안내</summary><p>개인 기록 집계에서 단체 기록을 분리합니다. AI용 자료에는 선택 학생과 학급 비교 자료를 학생01 형식으로 비식별해 함께 담습니다. 사건·출결·최신 마음지도와 명시된 수치도 포함합니다. 자동 초안은 기록에 근거한 참고 문장이며 교사가 검토합니다.</p></details></div><div class="analysis-export"><div class="row behavior-toolbar">${liquidCopy('전체 초안 복사',()=>copyBehavior(analysisDraftText()),{icon:icon('copy'),attrs:exportAttrs})}${liquidCopy('AI용 프롬프트 복사',()=>copyBehavior(C.behaviorPrompt(db(),model.selectedIds,model.period.from,model.period.to)),{icon:icon('copy'),attrs:exportAttrs})}${btn('AI용 기록 CSV 내려받기',()=>{saveFile(`행발_AI분석용_기록_${C.today().replaceAll('-','')}.csv`,C.behaviorAnalysisCSV(db(),model.selectedIds,model.period.from,model.period.to),'text/csv;charset=utf-8');toast('비식별 AI 분석용 CSV를 내려받았습니다.');},'',exportAttrs)}${btn('CSV로 내려받기',()=>analysisDownloadDrafts('csv'),'',exportAttrs)}${btn('텍스트로 내려받기',()=>analysisDownloadDrafts('txt'),'',exportAttrs)}</div><p class="muted analysis-export-note">AI용 자료는 반 전체 비교 근거를 비식별로 포함하며, 선택 학생만 파트 B 대상으로 지정합니다. 초안 CSV/TXT는 실명입니다.</p></div><details class="analysis-ai-workflow" ${model.pastedText?'open':''}><summary>AI 분석 결과 선택 → 2단계 프롬프트 만들기</summary><label for="analysis-ai-paste">AI 1차 분석 결과 붙여넣기</label><p class="muted" id="analysis-ai-hint">파트 B를 붙여 넣으세요. 파트 A도 함께 넣을 수 있습니다. 굳이 찾은 칭찬은 기본 해제되며 개별 줄마다 선택합니다.</p><textarea id="analysis-ai-paste" rows="6" maxlength="200000" aria-describedby="analysis-ai-hint analysis-ai-error" placeholder="### 학생01&#10;[진짜 칭찬]&#10;- 첫 번째 근거&#10;- 두 번째 근거">${esc(model.pastedText)}</textarea><p id="analysis-ai-error" class="analysis-inline-error" role="status">${esc(model.error)}</p><div class="analysis-material-toolbar"><div class="row">${btn('전체 항목 선택',()=>analysisMaterialSelectAll(true))}${btn('전체 항목 해제',()=>analysisMaterialSelectAll(false))}${btn('붙여넣기 지우기',()=>{clearTimeout(analysisPasteTimer);model.pastedText='';$('#analysis-ai-paste').value='';analysisParsePaste();})}<span id="analysis-material-count" class="muted" role="status"></span></div><label for="analysis-target-length">학생당 목표 글자 수<input id="analysis-target-length" type="number" min="100" max="2000" step="50" value="${model.targetLength}"></label>${liquidCopy('선택 항목으로 2단계 문장 작성·검증 프롬프트 복사',copySecond,{icon:icon('copy'),attrs:'data-second-stage-copy'+(model.parsed.items.some(item=>model.checked.has(item.id)&&new Set(list.filter(s=>model.selectedIds.includes(s.id)).map(C.behaviorStudentCode)).has(item.alias))?'':' disabled')})}</div><div id="analysis-material-list" class="analysis-material-list">${analysisMaterialMarkup(model)}</div></details><div id="behavior-results">${analysisResultCards(model)}</div></div>`;
}

function analysisContextEvidence(summary){return `<section class="analysis-context"><h4>출결 ${summary.attendance.length}건</h4>${summary.attendance.map(a=>`<p>${esc(C.formatDate(a.date))} · ${esc(a.status)} · ${esc(a.memo)}</p>`).join('')||'<p>출결 기록 없음</p>'}<h4>사건 ${summary.incidents.length}건</h4>${summary.incidents.map(i=>`<p>${esc(C.formatDate(i.date))} · ${esc(i.title)} · ${esc(i.status)}<br>${esc(i.description)}${i.guidance?'<br>추가내용: '+esc(i.guidance):''}</p>${i.records.map(r=>`<p>${esc(r.text)}${r.action?' / 추가내용: '+esc(r.action):''}</p>`).join('')}`).join('')||'<p>관련 사건 없음</p>'}<h4>최신 마음지도</h4>${consultMindBlock(summary.mind)}</section>`;}

// 상담 직전 1분 브리핑: 기간을 바꿔 가며 학업·생활·교우관계·기타를 한 장으로 본다.
// 화면은 .consult-page 한 장이며 그대로 인쇄·PDF 저장할 수 있다.
function consultPeriodPreset(from, to) {
  return C.CONSULTATION_PERIODS.find(period => {
    const range = C.consultationPeriodRange(db(), period.id, to);
    return range.from === from && range.to === to;
  })?.id || '';
}
function consultKindClass(kind) {
  return kind === '칭찬' ? 'is-praise' : kind === '지도' ? 'is-advice' : kind === '추가기록' ? 'is-extra' : 'is-record';
}
function consultAreaChips(group) {
  if (!group.areas.length) return '';
  return `<div class="consult-areas">${group.areas.map(area => `<span class="consult-area"><b>${esc(area.name)}</b>${area.praise ? `<span class="consult-area-praise">칭찬 ${area.praise}</span>` : ''}${area.advice ? `<span class="consult-area-advice">조언 ${area.advice}</span>` : ''}</span>`).join('')}</div>`;
}
function consultRecordItem(record) {
  return `<li class="consult-record ${consultKindClass(record.kind)}"><div class="consult-record-meta"><time datetime="${esc(record.date)}">${esc(C.formatDate(record.date))}</time><span class="consult-kind">${esc(record.label)}</span>${record.isClassBulk?'<span class="consult-kind">학급 일괄</span>':''}${record.areas.map(area => `<span class="consult-record-area">${esc(area)}</span>`).join('')}</div>${record.text ? `<p class="consult-record-text">${esc(record.text)}</p>` : ''}${record.action ? `<p class="consult-action">지도 · ${esc(record.action)}</p>` : ''}</li>`;
}
function consultRecordBlock(group, emptyText) {
  if (!group.latest.length) return `<p class="consult-empty">${esc(emptyText)}</p>`;
  const shown = new Set(group.latest.map(r => r.id)),
    extra = group.advice.filter(r => !shown.has(r.id));
  return `<ul class="consult-records">${group.latest.map(consultRecordItem).join('')}</ul>${extra.length ? `<div class="consult-advice-extra"><h4>지도 기록</h4><ul class="consult-records">${extra.map(consultRecordItem).join('')}</ul></div>` : ''}`;
}
function consultRate(label, task, unit = '회') {
  const rate = task.rate == null ? null : task.rate,
    incomplete = Math.max(0, task.total - task.done);
  return `<div class="consult-rate"><div class="consult-rate-head"><span>${esc(label)}</span><strong>${rate == null ? '기록 없음' : rate + '%'}</strong></div><div class="consult-rate-bar" aria-hidden="true"><span style="width:${rate == null ? 0 : Math.max(0, Math.min(100, rate))}%"></span></div><small>${task.total ? `${task.done}/${task.total}${unit} 완료 · 미완료 ${incomplete}${unit}` : '이 기간에 해당 항목이 없습니다.'}</small></div>`;
}
function consultAcademicCard(group, summary) {
  return `<article class="consult-card" data-consult-group="academic"><header class="consult-card-head"><h2><span aria-hidden="true">${group.icon}</span> ${esc(group.title)}</h2><small>${esc(group.hint)}</small></header>${consultAreaChips(group)}<div class="consult-rates">${consultRate('과제 이행률', summary.tasks.assignments)}${consultRate('매일 챙기기 이행률', summary.tasks.routines)}</div><h3 class="consult-subhead">최근 기록 <small>전체 ${group.counts.total}건</small></h3>${consultRecordBlock(group, '기간에 학습·과제 기록이 없습니다.')}</article>`;
}
function consultLifeCard(group, summary) {
  const attendance = summary.attendance.length ? `<div class="consult-attendance"><h3 class="consult-subhead">출결 기록 <small>${summary.attendance.length}건</small></h3><p>${summary.attendance.map(a => `<span class="consult-date-chip">${esc(C.formatDate(a.date))} · ${esc(a.status)}${a.memo ? ' · ' + esc(a.memo) : ''}</span>`).join(' ')}</p></div>` : '';
  return `<article class="consult-card" data-consult-group="life"><header class="consult-card-head"><h2><span aria-hidden="true">${group.icon}</span> ${esc(group.title)}</h2><small>${esc(group.hint)}</small></header>${consultAreaChips(group)}${attendance}<h3 class="consult-subhead">최근 기록 <small>전체 ${group.counts.total}건</small></h3>${consultRecordBlock(group, '기간에 생활·도전·알바 기록이 없습니다.')}</article>`;
}
function consultMindBlock(mind) {
  if (!mind) return '<p class="consult-empty">아직 마음 지도 기록이 없습니다.</p>';
  const round = mind.survey.status === 'open' ? '진행 중' : '마감',
    list = (items, note = true) => items.length ? items.map(item => `<li><span>${esc(item.label)}</span>${note && item.note ? `<small>${esc(item.note)}</small>` : !note && item.direction ? `<small>${esc(item.direction)}</small>` : ''}</li>`).join('') : '<li class="consult-muted">없음</li>';
  const signals = [];
  if (mind.attention) signals.push(`관심 필요 신호 · 받은 긍정 선택 ${mind.attention.positive}/${mind.attention.received} · 멀리 배치 ${mind.attention.distant}/${mind.attention.total}`);
  for (const item of mind.oneWay) signals.push(`${item.label} · ${item.direction}`);
  const reasons = mind.reasons.length ? `<div class="consult-reasons"><h4>사유</h4><ul>${mind.reasons.slice(0, 4).map(entry => `<li><span>${esc(entry.target)} · ${esc(entry.direction)}</span><small>${esc([...entry.tags,entry.reason].filter(Boolean).join(' · '))}</small></li>`).join('')}</ul></div>` : '';
  return `<div class="consult-mind"><div class="consult-mind-head"><strong>${esc(mind.survey.title)}</strong><span class="consult-tag">${round}</span><span class="consult-tag">${mind.submitted ? '응답 완료' : '미응답'}</span><span class="consult-tag">받은 응답 ${mind.counts.received}명 · 긍정 ${mind.counts.positive} · 불편 ${mind.counts.uncomfortable}</span></div><div class="consult-mind-grid"><div><h4>친한 친구</h4><ul>${list(mind.close)}</ul></div><div><h4>불편한 친구</h4><ul>${list(mind.uneasy)}</ul></div><div><h4>관심 신호</h4><ul>${signals.length ? signals.map(s => `<li><span>${esc(s)}</span></li>`).join('') : '<li class="consult-muted">없음</li>'}</ul></div></div>${reasons}</div>`;
}
function consultSocialCard(group, summary) {
  return `<article class="consult-card" data-consult-group="social"><header class="consult-card-head"><h2><span aria-hidden="true">${group.icon}</span> ${esc(group.title)}</h2><small>${esc(group.hint)}</small></header>${consultAreaChips(group)}${consultMindBlock(summary.mind)}<h3 class="consult-subhead">관계 기록 <small>전체 ${group.counts.total}건</small></h3>${consultRecordBlock(group, '기간에 관계 기록이 없습니다.')}</article>`;
}
function consultOtherCard(group, summary) {
  const unmatched = group.areas.length ? `<div class="consult-areas">${group.areas.map(area => `<span class="consult-area"><b>${esc(area.name)}</b><span>${area.total}건</span></span>`).join('')}</div>` : '';
  const items = group.records.slice().reverse().slice(0, 6);
  return `<article class="consult-card" data-consult-group="other"><header class="consult-card-head"><h2><span aria-hidden="true">${group.icon}</span> ${esc(group.title)}</h2><small>${esc(group.hint)}</small></header>${unmatched}<h3 class="consult-subhead">추가기록·지도 <small>전체 ${group.counts.total}건</small></h3>${items.length ? `<ul class="consult-records">${items.map(consultRecordItem).join('')}</ul>` : '<p class="consult-empty">기간에 추가기록이나 지도 내용이 없습니다.</p>'}<h3 class="consult-subhead">관련 사건 <small>${summary.incidents.length}건</small></h3>${summary.incidents.slice(-3).map(i=>`<p class="consult-incident"><b>${esc(i.title)}</b> · ${esc(i.status)}<br>${esc(i.guidance||i.description)}${i.records.filter(r=>r.action).map(r=>'<br>'+esc(r.action)).join('')}</p>`).join('')||'<p class="consult-empty">관련 사건 없음</p>'}</article>`;
}
function consultationPage(summary) {
  const groups = Object.fromEntries(summary.groups.map(group => [group.id, group]));
  const periodLabel = C.formatDate(summary.from) + ' ~ ' + C.formatDate(summary.to);
  return `<section class="consult-page" aria-label="${esc(name(summary.student.id))} 학생 종합 분석 · 한 장 리포트"><header class="consult-head"><div><p class="consult-kicker">학생 종합 분석 · 한 장 리포트</p><h1>${esc(summary.student.no)}. ${esc(summary.student.name)}</h1><p class="consult-period">${esc(periodLabel)} · ${esc(settings().className || '학급')}</p></div><div class="consult-totals"><span><strong>전체 별 ${summary.score.total}</strong><small>칭찬 ${summary.records.filter(r => r.kind === '칭찬').length} · 조언 ${summary.records.filter(r => r.kind === '지도').length}</small></span><span><strong>기록 ${summary.records.length}</strong><small>개인 집계 · 단체 ${summary.groupRecords.length}건 별도</small></span></div></header><div class="consult-grid">${consultAcademicCard(groups.academic, summary)}${consultLifeCard(groups.life, summary)}${consultSocialCard(groups.social, summary)}${consultOtherCard(groups.other, summary)}</div><footer class="consult-foot"><span>${settings().schoolName ? esc(settings().schoolName) + ' · ' : ''}${esc(settings().className || '')}</span><span>${esc(C.formatDate(C.today()))} 작성 · 기록을 그대로 모은 참고 자료입니다.</span></footer></section>`;
}
function printStudentAnalysis(id, from, to) {
  closeModal();
  let currentRange={from,to};
  const student = db().students.find(s => s.id === id);
  if (!student) return toast('학생을 찾지 못했습니다.');
  C.dates(from, to);
  const root = document.createElement('div');
  root.className = 'print-root consult-root';
  document.querySelector('.print-root')?.remove();
  document.body.append(root);
  document.body.classList.add('report-open');
  const close = () => {
    document.removeEventListener('keydown',escapeReport);
    root.remove();
    document.body.classList.remove('report-open');
    setStudentRange(currentRange);
    render();
    analysisDraftField(id)?.focus({preventScroll:true});
  };
  const escapeReport=e=>{if(e.key==='Escape'){e.preventDefault();e.stopImmediatePropagation();close();}};
  document.addEventListener('keydown',escapeReport);
  const pick = range => {
    currentRange=range;
    const summary = C.consultationSummary(db(), id, range.from, range.to);
    root.innerHTML = `<div class="no-print consult-toolbar"><div class="consult-toolbar-info"><p class="consult-kicker">학생 종합 분석 · 한 장 리포트</p><strong>${esc(name(id))}</strong><small>${esc(C.formatDate(range.from))} ~ ${esc(C.formatDate(range.to))}</small></div><div class="consult-range-switch row" role="group" aria-label="요약 기간">${C.CONSULTATION_PERIODS.map(period => btn(period.label, () => pick(C.consultationPeriodRange(db(), period.id, C.today())), consultPeriodPreset(range.from, range.to) === period.id ? 'primary' : '', `aria-pressed="${consultPeriodPreset(range.from, range.to) === period.id}"`)).join('')}${dateRangeField(range.from, range.to, selected => pick(selected), '직접 날짜 선택')}</div><div class="row consult-toolbar-actions">${btn('인쇄 / PDF 저장', () => window.print(), 'primary')}${btn('학생 상세로', () => { close(); studentDetail(id, range.from, range.to); })}${btn('닫기', close)}</div></div><div class="consult-sheet">${consultationPage(summary)}</div>`;
  };
  pick({from, to});
}
