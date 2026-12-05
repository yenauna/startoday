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
// ---- 학생 법전: 책등을 축으로 실제로 접히는 3D 책장 넘김 ----
const bookActions = new Map();
const spreadMedia = window.matchMedia('(min-width:900px)');
const reduceMotion = () => !!window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches;
spreadMedia.addEventListener('change', () => { const book = document.querySelector('[data-book-scope]'); if (book) bookActions.get(book.dataset.bookScope)?.resize(); });
let drag = null;
document.addEventListener('pointerdown', event => {
  const spread = event.target.closest?.('.constitution-spread');
  if (!spread || !event.isPrimary || (event.pointerType === 'mouse' && event.button !== 0)) return;
  drag = {id: event.pointerId, x: event.clientX, y: event.clientY, scope: spread.dataset.bookScope, started: false, dead: false, direction: 0, progress: 0, width: 300};
});
document.addEventListener('pointermove', event => {
  if (!drag || drag.id !== event.pointerId || drag.dead) return;
  const book = bookActions.get(drag.scope);
  if (!book) { drag = null; return; }
  const dx = event.clientX - drag.x, dy = event.clientY - drag.y;
  if (!drag.started) {
    if (Math.abs(dx) < 12 || Math.abs(dx) < Math.abs(dy) * 1.15) return;
    const direction = dx < 0 ? 1 : -1;
    if (!book.canTurn(direction) || !book.beginFlip(direction)) { drag.dead = true; return; }
    drag.started = true; drag.direction = direction;
    drag.width = book.flipWidth();
  }
  drag.progress = Math.min(1, Math.abs(dx) / Math.max(90, drag.width * .78));
  book.moveFlip(drag.progress);
});
document.addEventListener('pointerup', event => {
  if (!drag || drag.id !== event.pointerId) return;
  const {scope, started, direction, progress} = drag; drag = null;
  if (!started) return;
  const book = bookActions.get(scope);
  if (progress >= .36) book?.commitFlip(direction); else book?.cancelFlip();
});
document.addEventListener('pointercancel', () => {
  const {scope, started} = drag || {}; drag = null;
  if (started) bookActions.get(scope)?.cancelFlip();
});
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
  const pageHtml = (index, extraClass = '') => {
    const page = pages[index];
    if (!page) return `<article class="constitution-book-page is-blank${extraClass}" aria-hidden="true"></article>`;
    return `<article class="constitution-book-page${extraClass}" aria-label="${index + 1}쪽 ${esc(page.title)}"><header>${page.part && page.part !== page.title ? `<small>${esc(page.part)}</small>` : ''}<h3>${esc(page.title)}</h3></header><div class="constitution-paper-content">${paperBlocks(page.blocks)}</div><footer>${index + 1}</footer></article>`;
  };
  const canTurn = step => step > 0 ? reader.index + count < pages.length : reader.index > 0;
  let leaf = null, flipDirection = 0, flipping = false;
  const spreadEl = () => document.querySelector(`.constitution-spread[data-book-scope="${scope}"]`);
  const beginFlip = direction => {
    const spread = spreadEl();
    if (!spread) return false;
    const wide = count === 2;
    const under = wide
      ? (direction > 0 ? [reader.index, reader.index + 3] : [reader.index - 2, reader.index + 1])
      : [direction > 0 ? reader.index + 1 : reader.index];
    const front = wide ? (direction > 0 ? reader.index + 1 : reader.index) : (direction > 0 ? reader.index : reader.index - 1);
    const back = wide ? (direction > 0 ? reader.index + 2 : reader.index - 1) : (direction > 0 ? reader.index + 1 : reader.index);
    if (!pages[front] || !pages[back]) return false;
    flipDirection = direction; flipping = true;
    spread.classList.add('is-flipping');
    spread.innerHTML = under.map(index => pageHtml(index)).join('');
    leaf = document.createElement('div');
    leaf.className = `constitution-leaf ${direction > 0 ? 'is-forward' : 'is-backward'}`;
    leaf.setAttribute('aria-hidden', 'true');
    leaf.innerHTML = `<div class="constitution-leaf-face is-front">${pageHtml(front)}</div><div class="constitution-leaf-face is-back">${pageHtml(back)}</div>`;
    leaf.style.transform = `rotateY(${direction > 0 ? 0 : count === 2 ? 0 : -180}deg)`;
    spread.appendChild(leaf);
    return true;
  };
  const moveFlip = progress => {
    if (!leaf) return;
    const p = Math.max(0, Math.min(1, progress));
    const angle = flipDirection > 0 ? -180 * p : (count === 2 ? 180 * p : -180 * (1 - p));
    leaf.style.transform = `rotateY(${angle.toFixed(2)}deg)`;
    leaf.style.setProperty('--flip-shade', String(.08 + Math.sin(Math.PI * p) * .92));
  };
  const commitFlip = step => {
    leaf = null; flipping = false;
    reader.index = Math.max(0, Math.min(pages.length - 1, reader.index + step * count));
    reader.direction = ''; render(); focusBook();
  };
  const cancelFlip = () => { leaf = null; flipping = false; render(); focusBook(); };
  const turn = step => {
    if (!reader.open) { if (step > 0) open(); return; }
    if (flipping || !canTurn(step)) return;
    if (reduceMotion() || !beginFlip(step)) { commitFlip(step); return; }
    const started = performance.now(), duration = 480;
    const tick = now => {
      const t = Math.min(1, (now - started) / duration);
      moveFlip(t * t * (3 - 2 * t));
      if (t < 1) requestAnimationFrame(tick); else commitFlip(step);
    };
    requestAnimationFrame(tick);
  };
  bookActions.set(scope, {
    turn,
    canTurn,
    beginFlip,
    moveFlip,
    commitFlip: step => { if (flipping) commitFlip(step); },
    cancelFlip,
    flipWidth: () => { const spread = spreadEl(); return spread ? (count === 2 ? spread.clientWidth / 2 : spread.clientWidth) : 300; },
    resize: () => { const focused = document.activeElement?.closest?.('.constitution-book'); reader.direction = ''; render(); if (focused) focusBook(); }
  });
  const cover = btn(`<span class="constitution-cover-label">우리 반 법전</span><span class="constitution-cover-emblem">${icon('book')}</span><span class="constitution-cover-note">함께 읽고, 함께 지키는 약속</span>`, open, 'constitution-cover', 'aria-label="우리 반 법전 표지 펼치기"');
  const sheets = pages.slice(reader.index, reader.index + count).map((page, offset) => pageHtml(reader.index + offset)).join('');
  return `<section class="panel constitution-book ${reader.open ? 'is-open' : 'is-closed'}" data-book-scope="${esc(scope)}" aria-label="우리 반 법전">${reader.open ? `<div class="constitution-spread ${reader.direction}" data-book-scope="${esc(scope)}" role="region" tabindex="0" aria-label="법전 본문, 좌우 화살표 또는 스와이프로 책장 넘기기">${sheets}</div><nav class="constitution-book-nav" aria-label="법전 책장">${btn('이전 쪽', () => turn(-1), '', `data-book-direction="previous" ${reader.index === 0 ? 'disabled' : ''}`)}<span role="status" aria-live="polite">${reader.index + 1}${count === 2 && reader.index + 1 < pages.length ? '–' + Math.min(reader.index + 2, pages.length) : ''} / ${pages.length}쪽</span>${btn('다음 쪽', () => turn(1), '', `data-book-direction="next" ${reader.index + count >= pages.length ? 'disabled' : ''}`)}${btn('표지로 닫기', () => { reader.open = false; reader.direction = ''; render(); focusBook(); })}</nav><p class="constitution-book-help">좌우로 쓸어 넘기거나 화살표 키로 읽어 보세요. 끄는 만큼 종이가 따라 접혀요.</p>` : `<div class="constitution-cover-stage">${cover}</div><div class="row constitution-cover-actions">${btn('펼쳐 보기', open)}</div>`}</section>`;
}
