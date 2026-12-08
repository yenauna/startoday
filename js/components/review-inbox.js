import {btn, esc, run} from '../shared/ui.js';

const searchHandlers = new Map();
for (const type of ['input','compositionend']) document.addEventListener(type,event=>{
  const key=event.target.dataset?.reviewQuery;
  if(key&&!event.isComposing)run(()=>searchHandlers.get(key)?.(event.target.value));
});

// 한 DOM을 반응형으로 배치한다. 좁은 화면에서는 기존의 전체 카드 목록을 유지한다.
export function reviewInbox({key, label, filters, query, searchLabel, rows, selectedId, onSelect, onSearch, rowInfo, detail, emptyText}) {
  const searchId = `review-search-${key}`;
  searchHandlers.set(key,onSearch);
  const root = () => document.querySelector(`[data-review-inbox="${key}"]`);
  const select = id => {
    onSelect(id);
    root()?.querySelectorAll('[data-review-select], [data-review-detail]').forEach(element => {
      const selected = (element.dataset.reviewSelect ?? element.dataset.reviewDetail) === id;
      element.classList.toggle('is-selected', selected);
      if (element.hasAttribute('data-review-select')) element.setAttribute('aria-pressed', String(selected));
    });
    const announcement = root()?.querySelector('[data-review-announcement]');
    if (announcement) announcement.textContent = `${rowInfo(rows.find(row => row.id === id)).title} 선택`;
  };
  return `<div class="review-inbox" data-review-inbox="${key}">
    <aside class="review-inbox-sidebar" aria-label="${esc(label)} 목록과 필터">
      <div class="review-inbox-filters">${filters}</div>
      <label class="review-inbox-search"><span class="sr-only">${esc(searchLabel)}</span><input id="${searchId}" data-review-query="${key}" type="search" placeholder="${esc(searchLabel)}" value="${esc(query)}"></label>
      <p class="review-inbox-count">${rows.length}건</p>
      <div class="review-inbox-list" role="group" aria-label="${esc(label)} 요청 목록">${rows.map(row => {
        const info = rowInfo(row);
        return btn(`<span class="review-inbox-row-head"><strong>${esc(info.student)}</strong><span class="badge">${esc(info.status)}</span></span><span class="review-inbox-row-title">${esc(info.title)}</span><span class="review-inbox-row-meta">${esc(info.meta)}</span>`, () => select(row.id), `review-inbox-row${row.id === selectedId ? ' is-selected' : ''}`, `data-review-select="${esc(row.id)}" aria-pressed="${row.id === selectedId}" aria-controls="review-detail-${key}-${esc(row.id)}"`);
      }).join('')}</div>
    </aside>
    <div class="review-inbox-details" role="region" aria-label="${esc(label)} 상세">${rows.map(row => `<div id="review-detail-${key}-${esc(row.id)}" class="review-inbox-detail${row.id === selectedId ? ' is-selected' : ''}" data-review-detail="${esc(row.id)}">${detail(row)}</div>`).join('') || `<p class="empty">${esc(emptyText)}</p>`}</div>
    <span class="sr-only" role="status" data-review-announcement></span>
  </div>`;
}

// 필터·검색·처리 후 다시 그려도 목록 스크롤과 키보드 포커스를 잃지 않는다.
export function refreshReviewInbox(key, render, focusNext = false) {
  const selector = `[data-review-inbox="${key}"]`;
  const before = document.querySelector(selector), active = document.activeElement;
  const scrollTop = before?.querySelector('.review-inbox-list')?.scrollTop ?? 0;
  const input = before?.contains(active) && active.id ? {id: active.id, start: active.selectionStart, end: active.selectionEnd} : null;
  const filter = before?.contains(active) ? active.dataset.reviewFilter : null;
  render();
  const after = document.querySelector(selector);
  if (!after) return;
  const list = after.querySelector('.review-inbox-list');
  if (list) list.scrollTop = scrollTop;
  const next = after.querySelector('.review-inbox-row.is-selected');
  const target = focusNext
    ? (next?.getClientRects().length ? next : after.querySelector('.review-inbox-detail.is-selected button') || after.querySelector('[data-review-filter][aria-pressed="true"]'))
    : input ? document.getElementById(input.id) : filter ? after.querySelector(`[data-review-filter="${CSS.escape(filter)}"]`) : null;
  if (focusNext && document.querySelector('dialog[open]')) {
    requestAnimationFrame(() => { if (!document.querySelector('dialog[open]')) target?.focus({preventScroll: true}); });
  } else target?.focus({preventScroll: true});
  if (input && target?.setSelectionRange && input.start != null) target.setSelectionRange(input.start, input.end);
  if (focusNext && next?.getClientRects().length) {
    if (next.offsetTop < list.scrollTop) list.scrollTop = next.offsetTop;
    else if (next.offsetTop + next.offsetHeight > list.scrollTop + list.clientHeight) list.scrollTop = next.offsetTop + next.offsetHeight - list.clientHeight;
  }
}
