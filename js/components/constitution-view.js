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
const bookActions = new Map();
const spreadMedia = window.matchMedia('(min-width:900px)');
spreadMedia.addEventListener('change', () => { const book = document.querySelector('[data-book-scope]'); if (book) bookActions.get(book.dataset.bookScope)?.resize(); });
let swipe = null;
document.addEventListener('pointerdown', e => {
  const spread = e.target.closest?.('.constitution-spread');
  if (!spread || e.pointerType === 'mouse' || !e.isPrimary) return;
  swipe = {id: e.pointerId, x: e.clientX, y: e.clientY, scope: spread.dataset.bookScope};
});
document.addEventListener('pointerup', e => {
  if (!swipe || swipe.id !== e.pointerId) return;
  const {x, y, scope} = swipe; swipe = null;
  const dx = e.clientX - x, dy = e.clientY - y;
  if (Math.abs(dx) > 55 && Math.abs(dx) > Math.abs(dy) * 1.4) bookActions.get(scope)?.turn(dx < 0 ? 1 : -1);
});
document.addEventListener('pointercancel', () => { swipe = null; });
document.addEventListener('keydown', e => {
  const book = e.target.closest?.('.constitution-book');
  if (!book || !['ArrowLeft', 'ArrowRight'].includes(e.key) || e.altKey || e.ctrlKey || e.metaKey) return;
  if (e.target.matches('input,textarea,select')) return;
  e.preventDefault(); bookActions.get(book.dataset.bookScope)?.turn(e.key === 'ArrowRight' ? 1 : -1);
});
function paperBlocks(blocks) {
  return blocks.map(block => {
    const match = block.text.match(/^(제\s*\d+\s*조|[①-⑳])\s*(.*)$/s);
    return `<p class="constitution-${block.type}">${match ? `<span class="constitution-article-mark">${esc(match[1])}</span><span>${esc(match[2])}</span>` : esc(block.text)}</p>`;
  }).join('');
}
export function studentConstitutionView(text, render, scope) {
  const pages = C.constitutionPages(text);
  let reader = readers.get(scope);
  if (!reader || reader.text !== text) { reader = {text, index: 0, open: false, direction: ''}; readers.set(scope, reader); }
  reader.index = Math.min(reader.index, pages.length - 1);
  const count = spreadMedia.matches ? 2 : 1;
  const focusBook = () => document.querySelector('.constitution-spread,.constitution-cover')?.focus({preventScroll: true});
  const open = () => { reader.open = true; reader.direction = 'is-opening'; render(); focusBook(); };
  const turn = step => {
    if (!reader.open) { if (step > 0) open(); return; }
    if (step > 0 && reader.index + count >= pages.length) return;
    const next = Math.max(0, Math.min(pages.length - 1, reader.index + step * count));
    if (next === reader.index) return;
    reader.index = next; reader.direction = step > 0 ? 'is-forward' : 'is-back'; render(); focusBook();
  };
  bookActions.set(scope, {turn, resize: () => { const focused = document.activeElement?.closest?.('.constitution-book'); reader.direction = ''; render(); if (focused) focusBook(); }});
  const cover = btn(`<span class="constitution-cover-label">우리 반 법전</span><span class="constitution-cover-emblem">${icon('book')}</span><span class="constitution-cover-note">함께 읽고, 함께 지키는 약속</span>`, open, 'constitution-cover', 'aria-label="우리 반 법전 표지 펼치기"');
  const sheets = pages.slice(reader.index, reader.index + count).map((page, offset) => `<article class="constitution-book-page" aria-label="${reader.index + offset + 1}쪽 ${esc(page.title)}"><header>${page.part && page.part !== page.title ? `<small>${esc(page.part)}</small>` : ''}<h3>${esc(page.title)}</h3></header><div class="constitution-paper-content">${paperBlocks(page.blocks)}</div><footer>${reader.index + offset + 1}</footer></article>`).join('');
  return `<section class="panel constitution-book ${reader.open ? 'is-open' : 'is-closed'}" data-book-scope="${esc(scope)}" aria-label="우리 반 법전">${reader.open ? `<div class="constitution-spread ${reader.direction}" data-book-scope="${esc(scope)}" role="region" tabindex="0" aria-label="법전 본문, 좌우 화살표 또는 스와이프로 책장 넘기기">${sheets}</div><nav class="constitution-book-nav" aria-label="법전 책장">${btn('이전 쪽', () => turn(-1), '', `data-book-direction="previous" ${reader.index === 0 ? 'disabled' : ''}`)}<span role="status" aria-live="polite">${reader.index + 1}${count === 2 && reader.index + 1 < pages.length ? '–' + Math.min(reader.index + 2, pages.length) : ''} / ${pages.length}쪽</span>${btn('다음 쪽', () => turn(1), '', `data-book-direction="next" ${reader.index + count >= pages.length ? 'disabled' : ''}`)}${btn('표지로 닫기', () => { reader.open = false; reader.direction = ''; render(); focusBook(); })}</nav><p class="constitution-book-help">좌우로 쓸어 넘기거나 화살표 키로 읽어 보세요.</p>` : `<div class="constitution-cover-stage">${cover}</div><div class="row constitution-cover-actions">${btn('펼쳐 보기', open)}</div>`}</section>`;
}
