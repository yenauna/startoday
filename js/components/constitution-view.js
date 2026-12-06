import {studentBookView} from './constitution-book.js';
import {store} from '../shared/state.js';
import * as C from '../core.js';
import {btn, esc, toast} from '../shared/ui.js';
import {modal, closeModal} from './modal.js';
import {icon} from './icons.js';
import {registerReloadGuard} from '../shared/pwa.js';
const drafts = new Map(), readers = new Map();
let activeScope = '';
registerReloadGuard(() => activeScope===`${store.mode}:${store.classId}:${store.db?.settings?.[0]?.academicYear}` && (!!drafts.get(activeScope)?.dirty || !!drafts.get(activeScope)?.busy));
document.addEventListener('input', event => {
  const field = event.target.closest?.('[data-constitution-editor]');
  if (!field) return;
  const draft = drafts.get(field.dataset.constitutionEditor);
  if (draft) { draft.text = field.value; draft.dirty = true; }
});
function constitutionBody(body) { return `<div class="constitution-prose">${esc(body)}</div>`; }
export function teacherConstitutionView(settings, save, render, scope) {
  activeScope = scope;
  let draft = drafts.get(scope);
  if (!draft) { draft = {text: C.classConstitution(settings), editing: false, dirty: false, busy: false, error: ''}; drafts.set(scope, draft); }
  if (!draft.editing && !draft.busy) draft.text = C.classConstitution(settings);
  const persist = async text => {
    if (draft.busy) return;
    const next = C.validateClassConstitution(text);
    draft.busy = true; draft.error = ''; render();
    try { await save(next); draft.text = next; draft.editing = false; draft.dirty = false; toast('학급 헌법을 저장했습니다.'); }
    catch (error) { draft.error = error.message || '저장하지 못했습니다. 다시 시도하세요.'; }
    finally { draft.busy = false; render(); }
  };
  const reset = () => modal('학급 헌법 초기화', '<p>교사가 수정한 본문을 기본 초안으로 되돌릴까요?</p>', async () => { await persist(C.DEFAULT_CLASS_CONSTITUTION); if (!draft.error) closeModal(); }, '초기화', '', {hold: {label: '길게 눌러 초기화'}});
  return `<section class="panel constitution-teacher"><div class="toolbar"><h2>${icon('book')} 학급 헌법</h2><div class="row">${draft.editing ? btn('저장', () => persist(draft.text), 'primary', draft.busy ? 'disabled' : '') + btn('취소', () => { draft.editing = false; draft.dirty = false; draft.text = C.classConstitution(settings); render(); }, '', draft.busy ? 'disabled' : '') : btn('수정', () => { draft.editing = true; render(); })}${btn('기본 초안으로 초기화', reset, '', draft.busy ? 'disabled' : '')}</div></div><p class="muted">우리 반이 함께 정한 약속을 학생 광장의 법전에서 읽을 수 있어요.</p>${draft.error ? `<p class="field-error" role="alert">${esc(draft.error)}</p>` : ''}${draft.editing ? `<label class="constitution-edit-field">헌법 본문<textarea data-pwa-managed data-constitution-editor="${esc(scope)}" aria-label="학급 헌법 본문" maxlength="30000" rows="20" ${draft.busy ? 'disabled' : ''}>${esc(draft.text)}</textarea></label>` : C.constitutionSections(draft.text).map(page => `<article class="constitution-part"><h3>${esc(page.title)}</h3>${constitutionBody(page.body)}</article>`).join('')}</section>`;
}

export function studentConstitutionView(text,render,scope){
 return studentBookView(text,render,scope,readers);
}
