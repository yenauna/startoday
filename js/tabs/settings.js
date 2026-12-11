import {SETTINGS_CATEGORIES,settingsCategoryFor} from '../shared/settings-navigation.js';
import {screenAction} from '../shared/lazy-screens.js';
import {classScoreSettingsPanel} from '../components/class-score.js';
import {avatarStudioView} from '../components/avatar-studio.js';
import {makeArchiveEntry} from '../shared/year-archives.js';
import { subjectPaletteFields, bindSubjectPalette } from '../components/subject-colors.js';
import { render } from '../app.js';
import { closeModal, modal } from '../components/modal.js';
import * as C from '../core.js';
import { commit, db, settings, students, up } from '../shared/data.js';
import { state, store } from '../shared/state.js';
import { $, bindLater, btn, checkbox, empty, esc, hashPin, input, localTime, run, saveFile, select, textarea, toast } from '../shared/ui.js';
import { studentDetail, studentEditor } from './students.js';
import { schoolPickerFields, bindSchoolPicker } from '../components/school-picker.js';
import { pcPreviewActive, togglePcPreview } from '../components/viewport-preview.js';
import { koreanPasswordField, bindKoreanPasswordFields } from '../components/korean-password.js';
import { validateKoreanPassword } from '../shared/student-auth.js';
const settingsCategories = SETTINGS_CATEGORIES;
let settingsCategory = '반 정보';
export function settingsView() {
  startRosterSync();
  settingsCategory=settingsCategoryFor(state.settingsCategory||settingsCategory);
  const st = settings(),
    bytes = new Blob([JSON.stringify(db())]).size;
  const calendar = st.academicCalendar || {};
  return `<div class="toolbar"><div><h2>설정</h2><small>학급과 기록 방식을 선생님께 맞추세요 · 체크·고르기 항목은 바꾸는 즉시 저장되고, 입력 칸은 [설정 저장]으로 저장합니다.</small></div></div>${appAccountBar()}<div id="settings-layout" class="settings-layout"><nav class="settings-sidebar" aria-label="설정 카테고리">${settingsCategories.map(category => btn(esc(category), () => {
    settingsCategory = category;
    state.settingsCategory=category;
    history.replaceState(null,'','#'+encodeURIComponent('설정/'+category));
    applySettingsCategory();
  }, settingsCategory === category ? 'active' : '', `data-settings-tab="${esc(category)}" aria-pressed="${settingsCategory === category}"`)).join('')}</nav><div class="settings-content"><form id="settings-form" novalidate><section class="panel" data-settings-category="기본 정보"><h3>반 정보</h3><div class="formgrid">${input('학급 이름', 'className', st.className, 'text', 'required')}${input('학년도', 'academicYear', st.academicYear, 'number', 'min="2020" max="2100" required')}${schoolPickerFields(st.schoolName || '', st.schoolCode || '')}${input('학년', 'grade', st.grade || '', 'number', 'min="1" max="6" required')}${input('반', 'classGroup', st.classGroup || '', 'text', 'required maxlength="40"')}</div></section><section class="panel" data-settings-category="교실화면" hidden><h3>교실화면</h3><div class="formgrid">${select('교실화면에 보이는 이름 형식', 'nameDisplayMode', [['real', '번호와 이름'], ['number', '번호만'], ['masked', '이름 가림'], ['alias', '별명']], st.nameDisplayMode)}${checkbox('학생 별 개수 표시', 'classroomShowScores', !!st.classroomShowScores)}${input('화면 해제 비밀번호 · 변경할 때만 입력', 'classroomPin', '', 'password', 'minlength="4" autocomplete="new-password"')}</div></section><section class="panel" data-settings-category="학생 화면" hidden><h3>학생 화면</h3><div class="formgrid">${select('칭찬 편지함 노출 기간', 'studentPraisePeriod', [['all', '전체 다 보이기'], ['30d', '최근 한 달치만'], ['7d', '최근 일주일만'], ['month', '이번 달만'], ['recent3', '최근 3개만']], st.studentPraisePeriod || 'all')}${checkbox('우리 반 노래 신청 사용', 'songRequestsEnabled', C.isSongRequestsEnabled(st), 'settings-inline-check')}</div><p class="muted settings-hint">끄면 학생·교사의 우리 반에서 '노래 신청' 구역이 숨겨집니다. 이미 신청한 노래 기록은 지우지 않아 다시 켜면 그대로 보입니다.</p></section><section class="panel" data-settings-category="포인트 단위" hidden><h3>화폐 단위</h3>${input('화폐 단위', 'pointUnit', C.pointUnit(st), 'text', 'required maxlength="12" aria-describedby="point-unit-hint"')}<small id="point-unit-hint" class="muted">기본값은 포인트입니다. 금액 계산은 그대로 두고 교사·학생 화면의 단위만 바꿉니다.</small><small id="point-unit-error" class="field-error" role="alert" hidden></small></section><section class="panel" data-settings-category="보고서"><h3>보고서</h3><div class="formgrid">${input('보고서 제목', 'reportHeader', st.reportHeader)}${select('기본 출력 방식', 'reportPrintMode', [['color', '컬러'], ['mono', '흑백']], st.reportPrintMode || 'color')}</div></section><section class="panel" data-settings-category="학사일정" hidden><h3>학사일정</h3><div class="formgrid">${select('점심시간 위치', 'lunchAfterPeriod', [[3, '3교시 후'], [4, '4교시 후'], [5, '5교시 후']], C.lunchPosition(st))}${Array.from({
    length: 6
  }, (_, i) => input(`${i + 1}교시 시간`, 'period-' + i, st.periodTimes?.[i] || C.DEFAULT_PERIOD_TIMES[i])).join('')}${checkbox('시간표에 선생님 표시', 'showTeacher', st.timetableDisplay.showTeacher)}${checkbox('시간표에 장소 표시', 'showLocation', st.timetableDisplay.showLocation)}${[['term1Start', '1학기 개학일'], ['summerEnd', '여름방학식'], ['term2Start', '2학기 개학일'], ['winterEnd', '겨울방학식']].map(([key, label]) => input(label, key, calendar[key] || '', 'date')).join('')}<div class="span2">${checkbox('봄방학 사용', 'springBreak', !!calendar.springBreak)}</div><fieldset id="spring-dates" class="span2 formgrid" ${calendar.springBreak ? '' : 'disabled'}>${input('겨울방학 후 개학일', 'winterReturn', calendar.winterReturn || '', 'date')}${input('봄방학식 · 종업식/졸업식', 'springEnd', calendar.springEnd || '', 'date')}</fieldset><div class="span2"><label>자율휴업일 · 여러 날짜 선택 후 추가</label><div class="row"><span class="date-control"><span class="date-display" aria-hidden="true">${esc(C.formatDate('')) || '날짜 선택'}</span><input id="holiday-date" type="date" aria-label="자율휴업일 추가 날짜"></span>${btn('날짜 추가', () => {
    const field = $('#holiday-date'),
      date = field.value;
    if (!date) return;
    const holder = $('#holiday-dates');
    if (![...holder.querySelectorAll('input')].some(i => i.value === date)) holder.insertAdjacentHTML('beforeend', holidayChip(date));
    field.value = '';
  })}</div><div id="holiday-dates" class="chips">${(calendar.holidays || []).map(holidayChip).join('')}</div></div></div><p class="muted">개학식·방학식·종업식·자율휴업일은 일정 달력에 자동 반영됩니다.</p></section><div class="settings-save-bar"><button class="primary settings-save" type="submit">설정 저장</button></div></form><section class="panel" data-settings-category="데이터 백업" hidden><h3>백업과 복원</h3><p class="muted">${store.mode === 'cloud' ? '학생의 텍스트 자료는 클라우드 데이터베이스에 저장됩니다.' : '체험 모드 자료는 현재 브라우저에만 저장됩니다.'}</p><p>학급 데이터 약 <strong>${(bytes / 1024).toFixed(1)} KB</strong><br><small>텍스트 JSON 기준 추정치입니다. 실제 DB·백업·인증 저장량은 클라우드 관리 화면에서 확인하세요.</small></p><p class="muted">마지막 파일 백업: ${st.lastBackupAt ? esc(localTime(st.lastBackupAt)) : '없음'}</p><div class="row">${btn('전체 JSON 내려받기', downloadBackup, 'primary')}${btn('JSON 가져오기', () => $('#backup-input').click())}${btn('클라우드에 한 벌 더 저장', async () => {
    await store.cloudBackup();
    toast('클라우드 백업을 저장했습니다. 최근 2세대를 보관합니다.');
  })}${btn('클라우드 백업 복구', cloudRestore)}</div><input id="backup-input" type="file" accept="application/json,.json" hidden><div class="notice">사진·음성은 저장하지 않습니다. 백업 파일에는 학생 기록이 포함되므로 안전한 곳에 보관하세요.</div><h3 style="margin-top:22px">학년도 전환</h3><p class="muted">현재 학생을 새 고유 ID로 복제합니다. 지난 기록은 보존하고 새 학생에게는 연결하지 않습니다.</p><div class="row">${btn('다음 학년으로 이어 가기', rollover)}${btn('이전 학년도 열람',()=>screenAction('archives','yearArchivesDialog'),'year-archives-open')}</div><h3 style="margin-top:22px">테스트 · 자료 모두 지우기</h3><p class="muted">학생 명단과 학급 설정(이름·학교·학년·반·분야·과목·칭호), 선생님 로그인, 클라우드 백업은 그대로 두고 기록·과제·일정·출석·알림장·시장(은행·주식)·우리 반(칭찬요청·신고·노래 신청)·학급회의 자료만 모두 지웁니다. 테스트 기간에만 쓰는 기능입니다.</p><div class="row">${btn('자료 모두 지우기', clearAllDialog, 'danger')}</div></section><section class="panel" data-settings-category="학생 명단" hidden><div class="toolbar"><h3>학생 명단</h3><div class="row">${btn('초기화 비밀번호 설정', initialStudentPasswordDialog)}${btn('명단 붙여넣기', rosterPaste, 'primary')}${btn('+ 학생', () => studentEditor())}${btn('나간 학생 보기', removedStudents)}</div></div>${settings().defaultStudentPassword ? `<p class="muted">반 공통 초기 비밀번호를 설정했습니다. 새로 들어오거나 비밀번호를 초기화한 학생은 이 값으로 로그인해 자기 비밀번호를 정합니다.</p>` : `<p class="field-error" role="status">반 공통 초기 비밀번호가 아직 없습니다. 이 상태에서는 새로 들어오거나 비밀번호를 초기화한 학생이 로그인할 수 없습니다. [초기화 비밀번호 설정]에서 먼저 정해 주세요.</p>`}<div class="table-wrap"><table class="roster-table"><thead><tr><th>번호</th><th>이름</th><th>별명</th><th>성별</th><th></th></tr></thead><tbody>${students().map(s => `<tr data-roster-student="${esc(s.id)}"><td>${s.no}</td><td>${esc(C.studentLabel(s))}</td><td class="roster-nickname">${esc(s.nickname || s.alias || '')}</td><td>${esc(s.gender||'미지정')}</td><td><div class="row">${btn('수정', () => studentEditor(db().students.find(current => current.id === s.id) || s))}${btn('삭제', async () => {
    if (confirm(`${s.name} 학생을 명단에서 뺄까요? 기록과 과제 상태는 보존합니다.`)) await commit([up('students', {
      ...s,
      deletedAt: C.now(),
      seat: null
    })]);
  }, 'danger')}</div></td></tr>`).join('')}</tbody></table></div></section><section class="panel" data-settings-category="과목·전담" hidden><h3>과목 · 전담 설정</h3><p class="muted">'사용'을 체크하거나 풀면 바로 저장되어 시간표 과목 선택지에 반영됩니다.</p>${C.gradeSubjectCodes(st.grade).length ? `<div class="table-wrap"><table><thead><tr><th>사용</th><th>과목</th><th>구분</th><th>장소</th><th>담당 교사</th><th></th></tr></thead><tbody>${[...C.subjectCatalog(db()).regular, ...C.subjectCatalog(db()).special].map(subject => `<tr><td><input type="checkbox" data-subject-enabled="${esc(subject.code)}" aria-label="${esc(subject.code)} 사용" ${subject.enabled !== false ? 'checked' : ''}></td><td><span class="badge subject-color subject-badge" style="${C.subjectColorStyle(subject)}">${esc(subject.code)}</span></td><td>${subject.isSpecialist ? '전담' : '담임'}</td><td>${esc(subject.location || '')}</td><td>${esc(subject.teacherName || '')}</td><td>${btn('수정', () => subjectEditor(subject))}</td></tr>`).join('')}</tbody></table></div>` : '<p class="muted">설정-기본정보에서 학년을 설정하면 과목이 보입니다.</p>'}${btn('+ 과목 추가', () => subjectEditor())}</section>${bindLater('settings-form', 'submit', async e => {
    e.preventDefault();
    await saveSettingsForm(e.target);
  })}${bindLater('settings-form', 'change', e => {
    if (e.target.name === 'springBreak') $('#spring-dates').disabled = !e.target.checked;
    // 체크·고르기 항목은 과목 '사용' 체크와 같은 규칙으로 바꾸는 즉시 저장한다.
    if (e.target.matches('input[type=checkbox],select[name]')) queueSettingsAutoSave();
  })}${areasSettings()}${classScoreSettingsPanel()}${titleSettings()}${avatarStudioView()}${bindLater('backup-input', 'change', e => importBackup(e.target.files[0]))}</div></div>${bindSettingsCategory()}${bindSchoolSettings()}${bindLater('settings-form','input',e=>{if(e.target.name==='pointUnit'){e.target.setCustomValidity('');e.target.removeAttribute('aria-invalid');e.target.setAttribute('aria-describedby','point-unit-hint');const error=document.querySelector('#point-unit-error');if(error)error.hidden=true;}})}`;
}
// 화면·계정 동작(PC 화면 점검, 로그아웃)은 설정 탭 맨 위 한 줄에 모아 둔다.
// 모바일은 하단 탭 바, 넓은 화면은 설정 탭 어느 쪽에서도 같은 자리에서 찾을 수 있다.
function appAccountBar() {
  const active = pcPreviewActive();
  return `<div class="settings-app-bar" role="group" aria-label="화면·계정"><span class="settings-app-label">화면·계정</span><div class="row settings-app-actions">${btn('pc화면', () => {
    togglePcPreview();
    render();
  }, 'pc-viewport-toggle' + (active ? ' is-active' : ''), `aria-pressed="${active}" title="${active ? '모바일 화면으로 복귀' : 'PC 화면 점검'}"`)}${btn('로그아웃', async () => {
    await store.logout();
    state.selected = [];
    state.quickComposerOpen = false;
    render();
  })}</div></div>`;
}
export function rosterPaste() {
  modal('명단 붙여넣기', `${textarea('번호 이름 · 탭/쉼표/공백 구분 모두 인식', 'roster', '')}<p class="muted">예: 1 김민준<br>51 이서연<br>이름만 붙이면 다음 번호부터 제안합니다.</p>`, async f => {
    const rows = C.parseRoster(f.get('roster'), Math.max(0, ...students().map(s => s.no)) + 1);
    if (!rows.length) throw Error('명단을 붙여 넣으세요.');
    rosterPreview(rows);
  }, '등록 미리보기');
}
export function rosterPreview(rows) {
  modal('명단 확인 · 수정 후 한 번에 등록', `<p class="muted">동명이인도 고유 ID로 각각 등록합니다. 번호는 입력한 그대로 유지합니다.</p><div class="table-wrap"><table><thead><tr><th>번호</th><th>이름</th></tr></thead><tbody>${rows.map((s, i) => `<tr><td><input aria-label="${i + 1}행 번호" name="no-${i}" type="number" min="1" required value="${s.no}" style="width:75px"></td><td><input aria-label="${i + 1}행 이름" name="name-${i}" required value="${esc(s.name)}"></td></tr>`).join('')}</tbody></table></div>`, async f => {
    const next = rows.map((_, i) => ({
      id: C.uid(),
      no: Number(f.get('no-' + i)),
      name: f.get('name-' + i).trim(),
      group: '',
      academicYear: settings().academicYear,
      seat: null,
      createdAt: C.now()
    }));
    if (next.some(s => !s.name || !Number.isInteger(s.no) || s.no < 1)) throw Error('이름과 번호를 확인하세요.');
    const all = [...students(), ...next],
      seen = new Set(),
      duplicate = all.some(s => seen.has(s.no) ? true : (seen.add(s.no), false));
    if (duplicate && !confirm('중복 번호가 있습니다. 그대로 등록할까요?')) return;
    for (const s of next) {
      const old = db().students.find(x => x.deletedAt && x.no === s.no && x.name === s.name);
      if (old && confirm(`${s.no}. ${s.name}: 기존 학생의 기록과 다시 연결할까요?`)) {
        s.id = old.id;
        s.createdAt = old.createdAt;
        s.deletedAt = null;
      }
    }
    await commit(C.withAutoSeats(db(), next.map(s => up('students', s))));
    closeModal();
  }, '명단 등록');
}
export function removedStudents() {
  modal('나간 학생 · 기록은 보존됩니다.', db().students.filter(s => s.deletedAt).map(s => `<div class="row between record"><span>${esc(s.no)}. ${esc(s.name)} (${s.academicYear})</span><div class="row">${btn('기록 보기', () => studentDetail(s.id))}${btn('복귀', async () => {
    await commit([up('students', {
      ...s,
      deletedAt: null
    })]);
    removedStudents();
  })}</div></div>`).join('') || empty('나간 학생이 없습니다.'));
}
export function subjectEditor(s = null) {
  const row = s || {
    id: C.uid(),
    code: '',
    label: '',
    isProject: true,
    color: C.defaultSubjectColors('').background,
    colorSource: 'default',
    defaultColorValue: C.defaultSubjectColors('').background,
    isSpecialist: false,
    location: '',
    teacherName: '',
    defaultType: '일반',
    sortOrder: db().subject_rules.length,
    teacherHistory: []
  };
  const colors = C.subjectColors(row);
  let updateColorPairs;
  let colorMode = C.usesDefaultSubjectColors(row) ? 'default' : 'preserve';
  const resetColors = () => {
    const form = $('#modal-form'),
      defaults = C.defaultSubjectColors(form.elements.code.value.trim());
    form.elements.color.value = defaults.background;
    form.elements.accentColor.value = defaults.accent;
    colorMode = 'default';
    updateColorPairs?.();
  };
  modal(s ? '과목 설정' : '과목 추가', `<div class="formgrid">${input('과목명 · 코드', 'code', row.code, 'text', 'required')}${input('한 글자 축약명', 'label', row.label)}${input('과목 배경색', 'color', colors.background, 'color')}${input('과목 포인트색', 'accentColor', colors.accent, 'color')}${btn('기본 색상으로', resetColors)}${subjectPaletteFields()}${select('기본 구분', 'defaultType', ['일반', '외부', '강사', '다른장소'], row.defaultType)}${checkbox('전담 과목', 'isSpecialist', row.isSpecialist)}${input('장소', 'location', row.location)}${input('담당 교사명', 'teacherName', row.teacherName)}${input('담당 교사 변경 적용일', 'teacherFrom', state.date, 'date', 'required')}${input('정렬 순서', 'sortOrder', row.sortOrder, 'number')}</div><p class="muted">과목명 변경 시 기존 시간표도 함께 변경합니다. 담당 교사 변경은 적용일 이후에만 반영됩니다.</p>`, async f => {
    const code = f.get('code').trim();
    if ([...db().subject_rules, ...C.subjectCatalog(db()).regular, ...C.subjectCatalog(db()).special].some(x => x.id !== row.id && x.code === code)) throw Error('같은 과목명이 있습니다.');
    const teacher = f.get('teacherName'),
      history = [...(row.teacherHistory || [])];
    if (!history.length) history.push({
      from: '1900-01-01',
      name: row.teacherName || ''
    });
    if (teacher !== row.teacherName) history.push({
      from: f.get('teacherFrom'),
      name: teacher
    });
    const next = {
      ...row,
      code,
      label: f.get('label') || code[0],
      ...(colorMode === 'preserve' ? {} : colorMode === 'default' ? {
        color: C.defaultSubjectColors(code).background,
        accentColor: null,
        colorSource: 'default',
        defaultColorValue: C.defaultSubjectColors(code).background
      } : {
        color: f.get('color'),
        accentColor: f.get('accentColor'),
        colorSource: 'custom',
        defaultColorValue: null
      }),
      defaultType: f.get('defaultType'),
      isSpecialist: !!f.get('isSpecialist'),
      location: f.get('location'),
      teacherName: teacher,
      teacherHistory: history,
      sortOrder: Number(f.get('sortOrder'))
    };
    let ops = [up('subject_rules', next)];
    if (s && s.code !== code) {
      ops.push(...db().timetables.filter(t => t.subjectCode === s.code).map(t => up('timetables', {
        ...t,
        subjectCode: code
      })));
      const template = {
        ...settings().weeklyTemplate
      };
      for (const key in template) if (template[key] === s.code) template[key] = code;
      ops.push(up('settings', {
        ...settings(),
        weeklyTemplate: template
      }));
    }
    await commit(ops);
    closeModal();
  });
  const colorForm = $('#modal-form');
  updateColorPairs = bindSubjectPalette(colorForm, () => colorMode = 'custom');
  for (const key of ['color', 'accentColor']) colorForm.elements[key].oninput = () => {
    colorMode = 'custom';
  };
  colorForm.elements.code.addEventListener('input', () => {
    if (colorMode === 'default') resetColors();
  });
}
export function backupObject() {
  return {
    app: 'startoday',
    version: 1,
    exportedAt: C.now(),
    data: structuredClone(db())
  };
}
export async function downloadBackup() {
  saveFile(`startoday-backup-${C.today().replaceAll('-', '')}.json`, JSON.stringify(backupObject(), null, 2));
  await commit([up('settings', {
    ...settings(),
    lastBackupAt: C.now()
  })], '백업 파일 다운로드를 시작했습니다.');
}
export async function importBackup(file) {
  if (!file) return;
  if (file.size > 20 * 1024 * 1024) throw Error('백업 파일은 20MB 이하만 불러올 수 있습니다.');
  const imported = C.validateBackup(JSON.parse(await file.text()));
  restoreDialog(imported);
}
export function restoreDialog(imported) {
  modal('백업 복원', `<p>학생 ${imported.students.length}명 · 기록 ${imported.records.length}건</p>${select('복원 방식', 'mode', [['replace', '현재 자료를 파일 내용으로 대체 · 기본'], ['merge', '고유 ID로 합치기 · 같은 ID는 파일 내용 우선']], 'replace')}<div class="notice">복원 직전 자료는 자동으로 백업 파일을 내려받습니다. 같은 번호·이름이어도 ID가 다르면 별도 학생입니다.</div>`, async f => {
    if (!confirm('현재 자료를 백업한 뒤 복원할까요?')) return;
    saveFile(`startoday-before-restore-${Date.now()}.json`, JSON.stringify(backupObject(), null, 2));
    const replace = f.get('mode') === 'replace';
    let ops = [];
    for (const t of C.TABLES) {
      if (!replace && t === 'areas') {
        ops.push(...C.mergeAreaRows(db().areas, imported.areas).map(x => up(t, x)));
        continue;
      }
      if (replace) ops.push(...db()[t].map(x => ({
        table: t,
        id: x.id,
        remove: true
      })));
      ops.push(...imported[t].map(x => up(t, x)));
    }
    await commit(ops, '복원했습니다.');
    state.selected = [];
    closeModal();
    render();
  });
}
export async function cloudRestore() {
  if (store.mode !== 'cloud') throw Error('구글 로그인 후 사용할 수 있습니다.');
  const {
    data,
    error
  } = await store.client.from('startoday_backups').select('id,created_at,data').eq('class_id', store.classId).order('created_at', {
    ascending: false
  }).limit(2);
  if (error) throw error;
  modal('클라우드 백업 복구', data.map(b => `<div class="record row between"><span>${esc(localTime(b.created_at))}</span>${btn('이 백업 선택', () => restoreDialog(C.validateBackup({
    app: 'startoday',
    version: 1,
    data: b.data.data
  })))}</div>`).join('') || empty('아직 저장한 백업이 없습니다.'));
}
// 테스트용 전체 지우기: 두 단계(확인 문구 입력 → 실행)로 실수를 막는다. 되돌릴 수 없으므로 백업을 먼저 권한다.
export function clearAllDialog() {
  const summary = C.resetClassSummary(db());
  modal('자료 모두 지우기', `<div class="notice">되돌릴 수 없습니다. 필요하면 먼저 [전체 JSON 내려받기]로 백업하세요.</div><p>학급 설정과 학생 명단(비밀번호 포함)은 유지되고, 나머지 기록·과제·일정·출석·알림장·시장·은행·주식·우리 반·학급회의 자료만 모두 지워집니다.</p><p>지울 자료: 기록 ${summary.records}건 · 과제 ${summary.assignments}개 · 알림장 ${summary.notices}일치 · 출석 ${summary.attendance}건</p><p class="muted">남기는 것: 학생 ${summary.students}명 명단과 비밀번호, 학급 설정(학급 이름·학교·학년·반·분야·과목·칭호), 선생님 로그인, 클라우드 백업</p>${input('확인을 위해 ‘지우기’를 입력하세요', 'clearConfirm', '', 'text', 'required autocomplete="off" placeholder="지우기"')}`, async f => {
    if (String(f.get('clearConfirm') || '').trim() !== '지우기') throw Error('확인 문구로 ‘지우기’를 정확히 입력하세요.');
    await store.resetClass();
    state.selected = [];
    state.quickComposerOpen = false;
    closeModal();
    render();
    toast('학급 자료를 모두 지웠습니다. 학생 명단과 학급 설정은 그대로입니다.');
  }, '자료 모두 지우기', '', {hold: {label: '길게 눌러 지우기', done: '지우는 중…'}});
}
export function rollover() {
  modal('다음 학년으로 이어 가기', `${input('새 학년도', 'year', Number(settings().academicYear) + 1, 'number', 'required min="2020" max="2100"')}<p class="muted">현재 학생은 나간 학생으로 보관하고, 명단을 새로운 ID로 복제합니다. 현재 과제·매일 챙기기는 중단합니다. 지난 기록과 과제 상태는 보존합니다.</p>${students().map(s => `<div class="row" style="margin-bottom:8px"><span style="min-width:100px">${esc(s.name)}</span><input aria-label="${esc(s.name)} 새 번호" name="no-${s.id}" type="number" min="1" value="${s.no}" required style="width:90px"></div>`).join('')}`, async f => {
    if (!confirm('새 학년도 명단으로 전환할까요?')) return;
    saveFile(`startoday-before-year-${Date.now()}.json`, JSON.stringify(backupObject(), null, 2));
    const year = Number(f.get('year'));
    const previousYear=Number(settings().academicYear);
    if(!Number.isInteger(year)||year<=previousYear||year>2100)throw Error('현재보다 뒤의 학년도를 입력하세요.');
    const archive=makeArchiveEntry(db(),previousYear);
    const ops = [up('settings', {
      ...settings(),
      academicYear: year,
      academicArchives:{...settings().academicArchives,[previousYear]:archive}
    })];
    for (const s of students()) {
      ops.push(up('students', {
        ...s,
        deletedAt: C.now(),
        academicYear:Number(s.academicYear)||previousYear,
        seat: null
      }));
      ops.push(up('students', {
        ...s,
        id: C.uid(),
        no: Number(f.get('no-' + s.id)),
        academicYear: year,
        seat: null,
        createdAt: C.now(),
        studentCode: '',
        // 새 학년도 학생은 반 공통 초기 비밀번호로 시작해 첫 로그인에서 새 비밀번호를 정한다.
        passwordChanged: false,
        passwordResetRequired: false,
        passwordChangedAt: null,
        deletedAt: null
      }));
    }
    for (const a of db().assignments.filter(a => !a.deletedAt)) ops.push(up('assignments', {
      ...a,
      endDate: C.addDays(state.date, -1)
    }));
    for (const r of db().routines.filter(r => !r.deletedAt)) ops.push(up('routines', {
      ...r,
      deletedAt: C.now()
    }));
    await commit(C.withAutoSeats(db(), ops));
    state.selected=[];state.quickComposerOpen=false;state.checks.clear();state.recordFilters.student='';
    closeModal();render();
  });
}
function holidayChip(date) {
  return `<label class="holiday-chip"><input type="checkbox" name="holidays" value="${esc(date)}" checked>${esc(C.formatDate(date))}</label>`;
}
let areaDraftScope = '',
  areaDraft = null,
  areaDraftBase = '',
  draggedArea = null;
function captureAreas() {
  for (const row of areaDraft || []) {
    const field = $('#area-' + row.id);
    if (field) row.name = field.value;
  }
}
export function areasSettings() {
  const scope = `${store.mode}:${store.classId}:${settings().academicYear}`;
  const source = JSON.stringify(C.areaRows(db(), true));
  if (areaDraftScope !== scope || !areaDraft || source !== areaDraftBase && JSON.stringify(areaDraft) === areaDraftBase) {
    areaDraftScope = scope;
    areaDraft = JSON.parse(source);
    areaDraftBase = source;
  }
  return `<section class="panel" data-settings-category="분야 종류" hidden><h3>분야 종류</h3><div class="row title-goal-settings"><label>칭호 단계별 기준 횟수 <input id="title-goal" type="number" min="3" max="9999" step="1" value="${settings().titleGoal || 15}"></label>${btn('칭호 목표 저장', async () => {
    const goal = Number($('#title-goal').value);
    C.titleThresholds({
      goal
    });
    captureAreas();
    await commit([up('settings', {
      ...settings(),
      titleGoal: goal
    })]);
  })}<small>기본 15회: 1단계 15회 · 2단계 30회 · 3단계 45회. 기준을 바꾸면 각 단계가 배수로 적용됩니다.</small></div><p class="muted">카드를 끌어서 순서를 바꾸세요. 변경한 이름과 순서는 아래 버튼으로 한 번에 저장합니다. 삭제한 영역의 지난 기록은 보존됩니다.</p><div class="area-cards">${areaDraft.map((a, i) => `<div class="area-card" draggable="true" data-area-id="${esc(a.id)}"><span class="area-drag-handle" draggable="true" title="끌어서 순서 변경" aria-hidden="true">⠿</span><input id="area-${esc(a.id)}" aria-label="분야 이름 ${esc(a.name)}" value="${esc(a.name)}" ${a.deletedAt ? 'disabled' : ''}>${a.deletedAt ? '<small>삭제됨</small>' : ''}${btn('↑', () => moveArea(a.id, -1), '', `aria-label="${esc(a.name)} 위로" ${i === 0 ? 'disabled' : ''}`)}${btn('↓', () => moveArea(a.id, 1), '', `aria-label="${esc(a.name)} 아래로" ${i === areaDraft.length - 1 ? 'disabled' : ''}`)}${btn(a.deletedAt ? '복원' : '삭제', () => {
    captureAreas();
    a.deletedAt = a.deletedAt ? null : C.now();
    render();
  })}</div>`).join('')}</div><div class="row"><input id="new-area" aria-label="새 분야 이름" placeholder="새 분야 이름">${btn('영역 추가', () => {
    captureAreas();
    const name = $('#new-area').value.trim();
    if (!name) throw Error('이름을 입력하세요.');
    areaDraft.push({
      id: C.uid(),
      name,
      deletedAt: null
    });
    render();
  })}${btn('분야 순서/이름 저장', async () => {
    captureAreas();
    if (JSON.stringify(C.areaRows(db(), true)) !== areaDraftBase) throw Error('분야 목록이 다른 곳에서 변경되었습니다. 변경 취소 후 다시 확인하세요.');
    const old = C.areaRows(db(), true).find(a => a.name === state.recordFilters.area);
    const ops = C.areaBatchOps(db(), areaDraft);
    await commit(ops);
    if (old) state.recordFilters.area = areaDraft.find(a => a.id === old.id).name;
    areaDraft = structuredClone(C.areaRows(db(), true));
    areaDraftBase = JSON.stringify(areaDraft);
    render();
  }, 'primary')}${btn('변경 취소', () => {
    areaDraft = null;
    render();
  })}</div></section>`;
}
export function moveArea(id, direction) {
  captureAreas();
  const i = areaDraft.findIndex(a => a.id === id),
    j = i + direction;
  if (i < 0 || j < 0 || j >= areaDraft.length) return;
  [areaDraft[i], areaDraft[j]] = [areaDraft[j], areaDraft[i]];
  render();
}
document.addEventListener('input', e => {
  if (e.target.closest?.('.area-card')) captureAreas();
});
document.addEventListener('dragstart', e => {
  const card = e.target.closest?.('[data-area-id]');
  if (!card) return;
  captureAreas();
  draggedArea = card.dataset.areaId;
  e.dataTransfer.setData('text/plain', draggedArea);
  e.dataTransfer.effectAllowed = 'move';
});
document.addEventListener('dragover', e => {
  if (draggedArea && e.target.closest?.('[data-area-id]')) e.preventDefault();
});
document.addEventListener('drop', e => {
  const card = e.target.closest?.('[data-area-id]');
  if (!card || !draggedArea) return;
  e.preventDefault();
  captureAreas();
  const from = areaDraft.findIndex(a => a.id === draggedArea),
    to = areaDraft.findIndex(a => a.id === card.dataset.areaId);
  if (from >= 0 && to >= 0) {
    areaDraft.splice(to, 0, areaDraft.splice(from, 1)[0]);
    render();
  }
  draggedArea = null;
});
document.addEventListener('dragend', () => draggedArea = null);
// 설정 저장은 [설정 저장] 버튼과 체크·고르기 항목의 즉시 저장이 같은 함수를 쓴다.
async function saveSettingsForm(form) {
  const invalid = form.querySelector(':invalid');
  if (invalid) {
    settingsCategory = settingsCategoryFor(invalid.closest('[data-settings-category]')?.dataset.settingsCategory || settingsCategory);
    state.settingsCategory=settingsCategory;
    applySettingsCategory();
    form.reportValidity();
    return false;
  }
  const st = settings(),
    calendar = st.academicCalendar || {},
    f = new FormData(form),
    pin = f.get('classroomPin'),
    schoolName = String(f.get('schoolName') || '').trim(),
    classGroup = String(f.get('classGroup') || '').trim();
  if (!schoolName || !classGroup) throw Error('학교명과 반을 입력하세요.');
  const next = {
    ...st,
    className: String(f.get('className') || '').trim() || `${f.get('grade')}학년 ${classGroup}반`,
    academicYear: Number(f.get('academicYear')),
    schoolName,
    schoolCode: f.get('schoolCode') || '',
    grade: Number(f.get('grade')),
    classGroup,
    // 저장된 초기 비밀번호가 있을 때만 함께 보냅니다. 없으면 비워 두어 아무도 기본값으로 들어올 수 없게 합니다.
    ...(st.defaultStudentPassword ? {
      defaultStudentPassword: st.defaultStudentPassword
    } : {}),
    nameDisplayMode: f.get('nameDisplayMode'),
    classroomShowScores: !!f.get('classroomShowScores'),
    reportPrintMode: f.get('reportPrintMode'),
    studentPraisePeriod: f.get('studentPraisePeriod') || 'all',
    songRequestsEnabled: !!f.get('songRequestsEnabled'),
    academicCalendar: {
      ...calendar,
      ...Object.fromEntries(['term1Start', 'summerEnd', 'term2Start', 'winterEnd'].map(key => [key, f.get(key) || ''])),
      springBreak: !!f.get('springBreak'),
      winterReturn: f.get('winterReturn') ?? calendar.winterReturn ?? '',
      springEnd: f.get('springEnd') ?? calendar.springEnd ?? '',
      holidays: [...new Set(f.getAll('holidays'))].sort()
    },
    lunchAfterPeriod: C.lunchPosition({
      lunchAfterPeriod: f.get('lunchAfterPeriod')
    }),
    reportHeader: f.get('reportHeader'),
    periodTimes: Array.from({
      length: 6
    }, (_, i) => f.get('period-' + i)),
    timetableDisplay: {
      ...st.timetableDisplay,
      showTeacher: !!f.get('showTeacher'),
      showLocation: !!f.get('showLocation')
    }
  };
  if (pin) next.classroomPinHash = await hashPin(pin);
  const unitField=form.elements.pointUnit;
  let saved;try{saved=C.withPointUnit(next,f.get('pointUnit')??C.pointUnit(st));}
  catch(error){settingsCategory='화면·경제 단위';state.settingsCategory=settingsCategory;applySettingsCategory();unitField?.setCustomValidity(error.message);unitField?.setAttribute('aria-invalid','true');unitField?.setAttribute('aria-describedby','point-unit-hint point-unit-error');const unitError=form.querySelector('#point-unit-error');if(unitError){unitError.textContent=error.message;unitError.hidden=false;}unitField?.reportValidity();unitField?.focus();return false;}
  await commit([up('settings', saved)]);
  return true;
}
let settingsAutoSaveTimer;
function queueSettingsAutoSave() {
  clearTimeout(settingsAutoSaveTimer);
  settingsAutoSaveTimer = setTimeout(() => run(async () => {
    const form = $('#settings-form');
    if (!form || form.hidden || !form.isConnected) return;
    await saveSettingsForm(form);
  }), 120);
}
function bindSettingsCategory() {
  setTimeout(applySettingsCategory, 0);
  return '';
}
function applySettingsCategory() {
  const layout = $('#settings-layout');
  if (!layout) return;
  settingsCategory=settingsCategoryFor(settingsCategory);state.settingsCategory=settingsCategory;
  layout.querySelectorAll('[data-settings-category]').forEach(panel => panel.hidden = settingsCategoryFor(panel.dataset.settingsCategory) !== settingsCategory);
  layout.querySelectorAll('[data-settings-tab]').forEach(button => {
    const active = button.dataset.settingsTab === settingsCategory;
    button.classList.toggle('active', active);
    button.setAttribute('aria-pressed', String(active));
  });
  const form = $('#settings-form');
  if (form) form.hidden = ![...form.querySelectorAll('[data-settings-category]')].some(panel=>!panel.hidden);
}
function bindSchoolSettings() {
  setTimeout(() => {
    const form = document.querySelector('#settings-form');
    bindSchoolPicker(form);
    bindKoreanPasswordFields(form);
  }, 0);
  return '';
}
export function initialStudentPasswordDialog() {
  const current = settings().defaultStudentPassword || '';
  modal('초기화 비밀번호 설정', `${koreanPasswordField('반 공통 초기 비밀번호', 'defaultStudentPassword', current, 'required minlength="5" autocomplete="new-password" placeholder="예: 우리반별빛7"')}<p class="muted">완성된 한글을 포함해 5자 이상, 한글과 숫자만 사용하세요. 학생이 변경한 개인 비밀번호는 유지됩니다. 비워 두면 새로 들어온 학생과 비밀번호를 초기화한 학생은 로그인할 수 없습니다.</p>${!current ? '<p class="field-error" role="status">아직 반 공통 초기 비밀번호가 없습니다. 새 학생·초기화한 학생이 로그인하려면 지금 정해 주세요.</p>' : current === '바람123' ? '<p class="field-error" role="status">예전 기본값(바람123)을 그대로 쓰고 있습니다. 반 아이들이 아는 값이라 이대로면 다른 학생 계정으로도 들어갈 수 있으니 새 값으로 바꾸는 것을 권합니다.</p>' : ''}`, async f => {
    const password = f.get('defaultStudentPassword');
    validateKoreanPassword(password);
    await commit([up('settings', {
      ...settings(),
      defaultStudentPassword: password
    })]);
    closeModal();
  });
  bindKoreanPasswordFields($('#modal-form'));
}
document.addEventListener('change', event => {
  const field = event.target.closest?.('[data-subject-enabled]');
  if (!field) return;
  const catalog = C.subjectCatalog(db()),
    subject = [...catalog.regular, ...catalog.special].find(row => row.code === field.dataset.subjectEnabled);
  if (!subject) return;
  run(async () => {
    try {
      await commit([up('subject_rules', {
        ...subject,
        enabled: field.checked
      })], '');
    } catch (error) {
      if (field.isConnected) field.checked = subject.enabled !== false;
      throw error;
    }
  });
});

let rosterSyncTimer;
function startRosterSync() {
  if (rosterSyncTimer) return;
  rosterSyncTimer = setInterval(() => {
    if (store.mode === 'cloud' && store.user?.id && !document.hidden && document.querySelector('[data-settings-category="학생 명단"]:not([hidden])')) store.queueSync();
  }, 3000);
}
export function refreshRosterNicknames() {
  const panel = document.querySelector('[data-settings-category="학생 명단"]:not([hidden])');
  if (!panel) return false;
  const rows = [...panel.querySelectorAll('[data-roster-student]')], list = students();
  if (rows.map(row => row.dataset.rosterStudent).join('|') !== list.map(student => student.id).join('|')) return false;
  rows.forEach((row, index) => {
    row.cells[0].textContent = list[index].no;
    row.cells[1].textContent = C.studentLabel(list[index]);
    row.querySelector('.roster-nickname').textContent = list[index].nickname || list[index].alias || '';
  });
  return true;
}

function updateTitlePreview(field){
 const row=field.closest('.title-name-field'),input=row?.querySelector('[data-title-id]'),preview=row?.querySelector('.kingdom-badge-name');
 if(preview&&input)preview.textContent=input.value.trim()||C.titleDefinitions().find(t=>t.id===input.dataset.titleId)?.name||'';
 const choice=row?.querySelector('[data-title-icon]'),badge=row?.querySelector('.kingdom-badge');
 if(choice&&badge){const holder=document.createElement('span');holder.innerHTML=C.customTitleIcon(input.dataset.titleId,{customTitleIcons:{[input.dataset.titleId]:choice.value}});badge.querySelector('svg')?.replaceWith(holder.firstElementChild);}
}
function titleSettings(){
 const config=C.kingdomConfig(db()),definitions=C.titleDefinitions(),counts=Object.fromEntries(C.titleDomains().map(d=>[d.id,d.id==='reading'?45:C.titleThresholds(config)[2]]));
 const field=t=>`<div class="title-name-field"><label><span class="title-stage-label">${t.stage?t.stage+'단계':'기본 칭호'}</span><span class="title-preview" aria-hidden="true">${C.kingdomBadge({equippedTitle:t.stage?t.id:null},counts,config)}</span><input data-title-id="${t.id}" aria-label="${esc(t.id)} 칭호 이름" maxlength="40" value="${esc(config.customTitles[t.id]||t.name)}"></label><details class="title-icon-picker"><summary aria-label="${esc(t.id)} 앞 아이콘 선택">${C.customTitleIcon(t.id,config)}<span>앞 아이콘</span></summary><div class="title-icon-grid" role="group" aria-label="${esc(t.id)} 아이콘 목록">${C.TITLE_ICONS.map(([key,label])=>btn(C.customTitleIcon(t.id,{customTitleIcons:{[t.id]:key}})+`<span>${esc(label)}</span>`,e=>{const row=e.target.closest('.title-name-field'),choice=row.querySelector('[data-title-icon]');choice.value=key;updateTitlePreview(choice);row.querySelectorAll('[data-icon-choice]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.iconChoice===key)));row.querySelector('summary svg').replaceWith(row.querySelector('.title-preview svg').cloneNode(true));row.querySelector('details').open=false;row.querySelector('summary').focus();},'title-icon-option',`data-icon-choice="${key}" aria-label="${esc(t.id)} ${esc(label)} 아이콘" aria-pressed="${(config.customTitleIcons[t.id]||C.defaultTitleIcon(t.id))===key}"`)).join('')}</div></details><input type="hidden" data-title-icon="${t.id}" value="${config.customTitleIcons[t.id]||C.defaultTitleIcon(t.id)}">${btn('기본 이름',()=>{const input=document.querySelector(`[data-title-id="${t.id}"]`);input.value=t.name;updateTitlePreview(input);},'title-name-reset',`aria-label="${esc(t.id)} 기본 이름으로 복원"`)}</div>`;
 const row=(domain,label)=>`<section class="title-domain-row" data-title-domain-row="${domain}"><h4>${esc(label)}</h4><div class="title-domain-grid">${definitions.filter(t=>t.domain===domain).map(field).join('')}</div></section>`;
 return `<section id="title-management-panel" class="panel" data-settings-category="칭호 관리" hidden><h3>칭호 관리</h3><p class="muted">이름과 앞 아이콘을 고르면 배지 미리보기에 바로 반영됩니다. 단계 기준과 학생의 장착 정보는 유지됩니다. 이름은 1~40자입니다.</p>${C.titleDomains().map(d=>row(d.id,config.labels[d.id])).join('')}<div class="row settings-save-bar title-save-bar">${btn('칭호 설정 저장',async()=>{const values=Object.fromEntries([...document.querySelectorAll('[data-title-id]')].map(e=>[e.dataset.titleId,e.value]));const icons=Object.fromEntries([...document.querySelectorAll('[data-title-icon]')].map(e=>[e.dataset.titleIcon,e.value]));await commit(current=>C.customTitleOps(current,values,icons));toast('칭호 설정을 저장했습니다.');render();})}${btn('기본값 복원',async()=>{if(!confirm('모든 칭호 이름과 아이콘을 기본값으로 복원할까요?'))return;await commit(current=>C.customTitleOps(current,{},{}));toast('기본 칭호 이름과 아이콘을 복원했습니다.');render();})}</div></section>${bindLater('title-management-panel','input',e=>{if(e.target.matches('[data-title-id],[data-title-icon]'))updateTitlePreview(e.target);})}${bindLater('title-management-panel','change',e=>{if(e.target.matches('[data-title-icon]'))updateTitlePreview(e.target);})}`;
}
