import * as C from '../core.js';
import {btn, esc} from '../shared/ui.js';
import {icon} from './icons.js';
import {calendarMarkup, clearClosingPopovers, monthOf, placeCalendarPopover, playPopoverEnter, playPopoverExit, popoverHost, shiftMonth, slideMonthGrid} from './date-picker.js';

let closeActive;

export function dismissDateRange() {
  closeActive?.(false);
}

export function normalizeDateRange(first, second = first) {
  return first <= second ? {from: first, to: second} : {from: second, to: first};
}

export function dateRangeField(from, to, onChange, label = '조회 기간', options = {}) {
  const text = from === to ? C.formatDate(from) : `${C.formatDate(from)} ~ ${C.formatDate(to)}`;
  return btn(`${icon('calendar')}<span>${esc(text || '날짜 선택')}</span>`, e => openDateRange(e?.target?.closest('button') || document.activeElement, from, to, onChange, options), 'date-range-trigger', `aria-label="${esc(label)}: ${esc(text)}" aria-haspopup="dialog"`);
}

export function openDateRange(anchor, from, to, onChange, {presets=[]}={}) {
  closeActive?.();
  clearClosingPopovers();
  let month = monthOf(from || C.today()), first = '', selection = {from, to}, changed = false, finished = false, jump = false, hover = '';
  const previous = document.activeElement, el = document.createElement('div'), events = new AbortController();
  el.className = 'date-popover date-range-popover';
  el.setAttribute('popover', 'manual');
  el.setAttribute('role', 'dialog');
  el.setAttribute('aria-label', '조회 기간 달력');
  popoverHost().append(el);

  // 닫을 때는 값부터 확정해 기존 동작(즉시 onChange)을 지키고, 유리 팝업만 0.1초 접힌다.
  const close = (apply = true) => {
    if (finished) return;
    finished = true;
    events.abort();
    closeActive = null;
    if (apply && changed) onChange(selection);
    playPopoverExit(el, () => {
      if (el.dataset.closedEarlier === '1') return;
      try { el.hidePopover?.(); } catch {}
      el.remove();
      if (previous?.isConnected) previous.focus({preventScroll: true});
    });
  };
  closeActive = close;

  const focusDay = date => el.querySelector(`[data-range-day="${date}"]`)?.focus({preventScroll: true});

  // 시작일을 고른 뒤 다른 날짜 위에 마우스를 올리면 그 사이를 미리 밴드로 보여 준다.
  const paintPreview = date => {
    const grid = el.querySelector('.date-pop-grid');
    if (!grid) return;
    grid.querySelectorAll('.date-day').forEach(cell => cell.classList.remove('is-preview', 'is-preview-edge'));
    if (!first || !date) return;
    const [start, end] = first <= date ? [first, date] : [date, first];
    grid.querySelectorAll('[data-range-day]').forEach(cell => {
      const day = cell.dataset.rangeDay;
      if (day >= start && day <= end) cell.classList.add('is-preview');
    });
    grid.querySelector(`[data-range-day="${date}"]`)?.classList.add('is-preview-edge');
  };

  const draw = ({direction = 0} = {}) => {
    const previousGrid = direction ? el.querySelector('.date-pop-grid') : null;
    el.innerHTML = `${calendarMarkup({
      month,
      range: selection,
      jump,
      kind: 'range',
      onMove: delta => { month = shiftMonth(month, delta); jump = false; draw({direction: delta > 0 ? 1 : -1}); },
      onPickMonth: next => { month = month.slice(0, 4) + '-' + String(next).padStart(2, '0'); jump = false; draw(); },
      onToggleJump: () => { jump = !jump; draw(); },
      onDay: date => {
        if (!first) {
          first = date;
          selection = {from: date, to: date};
          changed = true;
          draw();
          focusDay(date);
        } else {
          selection = normalizeDateRange(first, date);
          changed = true;
          close();
        }
      }
    })}<p class="range-hint muted">하루 선택 후 닫기 · 두 날짜 선택 시 기간 조회</p><div class="date-pop-foot range-footer">${btn('초기화', () => { first = ''; hover = ''; selection = {from, to}; changed = false; draw(); })}${btn('오늘', () => { selection = {from: C.today(), to: C.today()}; changed = true; close(); })}${presets.map(preset=>btn(esc(preset.label),()=>{selection=preset.range();changed=true;close();})).join('')}${btn('<span>닫기</span>', () => close(), '', 'aria-label="닫기"')}</div>`;
    placeCalendarPopover(el, anchor);
    const grid = el.querySelector('.date-pop-grid');
    if (grid && previousGrid && direction && !jump) slideMonthGrid(el, grid, previousGrid, direction);
    if (hover) paintPreview(hover);
    if (!jump) focusDay(first || from);
  };

  try { el.showPopover?.(); } catch {}
  draw();
  playPopoverEnter(el);

  el.addEventListener('pointerover', event => {
    if (!first) return;
    const cell = event.target.closest?.('[data-range-day]');
    if (!cell || cell.disabled) return;
    hover = cell.dataset.rangeDay;
    paintPreview(hover);
  }, {signal: events.signal});
  el.addEventListener('pointerleave', () => {
    hover = '';
    paintPreview('');
  }, {signal: events.signal});
  el.addEventListener('keydown', e => {
    if (e.key === 'Escape') {
      e.preventDefault();
      e.stopImmediatePropagation();
      close();
    }
    if (e.key === 'Tab') {
      const items = [...el.querySelectorAll('button:not(:disabled)')], start = items[0], last = items.at(-1);
      if (e.shiftKey && document.activeElement === start) {
        e.preventDefault();
        last?.focus();
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault();
        start?.focus();
      }
    }
  }, {signal: events.signal});
  document.addEventListener('pointerdown', e => {
    if (!el.contains(e.target) && !anchor?.contains(e.target)) close();
  }, {signal: events.signal, capture: true});
  window.addEventListener('resize', () => { if (!finished) placeCalendarPopover(el, anchor); }, {signal: events.signal});
}
