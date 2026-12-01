import * as C from '../core.js';
import {btn, esc} from '../shared/ui.js';
import {icon} from './icons.js';

// 맑은 파스텔 유리 달력: 브라우저 기본 날짜 선택기 대신 앱의 유리 질감으로 날짜를 고른다.
const WEEKDAYS = ['일', '월', '화', '수', '목', '금', '토'];
const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;
let active = null;

export const isDateValue = value => ISO_DATE.test(String(value || ''));

export function monthOf(value) {
  const month = String(value || '').slice(0, 7);
  return /^\d{4}-\d{2}$/.test(month) ? month : C.today().slice(0, 7);
}

export function shiftMonth(month, delta) {
  const [year, mon] = monthOf(month).split('-').map(Number);
  const moved = new Date(Date.UTC(year, mon - 1 + delta, 1));
  return moved.toISOString().slice(0, 7);
}

// 일요일 시작 6주(42칸) 격자. 앞뒤 달 날짜도 흐리게 채워 달력 높이가 흔들리지 않는다.
export function calendarDates(month) {
  const [year, mon] = monthOf(month).split('-').map(Number);
  const offset = new Date(Date.UTC(year, mon - 1, 1)).getUTCDay();
  const start = Date.UTC(year, mon - 1, 1 - offset);
  return Array.from({length: 42}, (_, i) => new Date(start + i * 86400000).toISOString().slice(0, 10));
}

export function calendarMarkup({month, selected = '', range = null, jump = false, min = '', max = '', today = C.today(), kind = 'single', onMove = () => {}, onPickMonth = () => {}, onToggleJump = () => {}, onDay = () => {}}) {
  const view = monthOf(month), [year, mon] = view.split('-').map(Number);
  const dayAttr = kind === 'range' ? 'data-range-day' : 'data-pick-date';
  const days = calendarDates(view).map(date => {
    const outside = date.slice(0, 7) !== view;
    const disabled = Boolean((min && date < min) || (max && date > max));
    const inRange = Boolean(range && range.from && range.to && date >= range.from && date <= range.to);
    const picked = range ? inRange : date === selected;
    const classes = ['date-day'];
    if (outside) classes.push('is-outside');
    if (picked) classes.push('is-selected');
    if (range && inRange) classes.push('is-range');
    if (range && date === range.from) classes.push('is-start');
    if (range && date === range.to) classes.push('is-end');
    if (date === today) classes.push('is-today');
    if (disabled) classes.push('is-disabled');
    const attrs = `${dayAttr}="${date}" aria-label="${esc(C.formatDate(date))}" aria-pressed="${picked}"${disabled ? ' disabled' : ''}`;
    return btn(String(Number(date.slice(8, 10))), () => onDay(date), classes.join(' '), attrs);
  }).join('');
  const head = `<div class="date-pop-head">${btn('‹', () => onMove(-1), '', 'aria-label="이전 달"')}${btn(`<strong>${year}년</strong> ${mon}월`, () => onToggleJump(), 'date-pop-title', `aria-expanded="${jump}" aria-label="${year}년 ${mon}월 연·월 빠른 이동"`)}${btn('›', () => onMove(1), '', 'aria-label="다음 달"')}</div>`;
  const jumpPanel = `<div class="date-pop-jump"><div class="date-pop-years">${btn('‹', () => onMove(-12), '', 'aria-label="이전 해"')}<strong>${year}년</strong>${btn('›', () => onMove(12), '', 'aria-label="다음 해"')}</div><div class="date-pop-months">${Array.from({length: 12}, (_, i) => btn(`${i + 1}월`, () => onPickMonth(i + 1), 'date-month' + (i + 1 === mon ? ' is-current' : ''), `aria-pressed="${i + 1 === mon}"`)).join('')}</div></div>`;
  const weekdays = `<div class="date-pop-weekdays" aria-hidden="true">${WEEKDAYS.map((day, i) => `<span class="${i === 0 ? 'is-sun' : i === 6 ? 'is-sat' : ''}">${day}</span>`).join('')}</div>`;
  return head + (jump ? jumpPanel : `${weekdays}<div class="date-pop-grid">${days}</div>`);
}

// 열린 모달이 있으면 그 안에 붙인다. 모달 밖(body)에 붙인 달력은 화면에는 보여도
// 모달이 문서를 불활성으로 잡고 있어 누를 수 없다.
export function popoverHost() {
  return [...document.querySelectorAll('dialog[open]')].at(-1) || document.body;
}

function isSheet() {
  return Boolean(window.matchMedia?.('(max-width:640px)').matches);
}

// 데스크톱은 입력칸 옆 팝오버(화면 밖으로 넘치지 않게 밀어 넣기), 좁은 화면은 아래쪽 유리 팝업.
export function placeCalendarPopover(el, anchor) {
  if (!el) return;
  if (isSheet()) {
    el.classList.add('date-sheet');
    el.style.left = '';
    el.style.top = '';
    el.style.width = '';
    return;
  }
  el.classList.remove('date-sheet');
  const rect = anchor?.getBoundingClientRect?.() || {left: 12, right: 12, top: 12, bottom: 60};
  const width = Math.min(340, Math.max(272, window.innerWidth - 16));
  el.style.width = width + 'px';
  const height = el.offsetHeight || 384;
  const left = Math.max(8, Math.min(rect.left, window.innerWidth - width - 8));
  let top = rect.bottom + 8;
  if (top + height > window.innerHeight - 8) top = rect.top - height - 8;
  top = Math.max(8, Math.min(top, Math.max(8, window.innerHeight - height - 8)));
  el.style.left = left + 'px';
  el.style.top = top + 'px';
}

function enhanceDateFields(root) {
  if (!root || root.nodeType !== 1) return;
  const controls = [];
  if (root.matches?.('.date-control')) controls.push(root);
  root.querySelectorAll?.('.date-control').forEach(control => controls.push(control));
  for (const control of controls) {
    if (control.dataset.dateIcon) continue;
    const input = control.querySelector('input[type=date]');
    if (!input) continue;
    control.dataset.dateIcon = '1';
    const holder = document.createElement('span');
    holder.className = 'date-icon';
    holder.setAttribute('aria-hidden', 'true');
    holder.innerHTML = icon('calendar');
    control.append(holder);
  }
}

function dateInputOf(target) {
  const input = target?.closest?.('input[type=date]');
  return input && !input.disabled && !input.readOnly ? input : null;
}

function onDatePointer(event) {
  const input = dateInputOf(event.target);
  if (!input) return;
  event.preventDefault();
  if (active?.input === input) return;
  openDatePicker(input);
}

function onDateClick(event) {
  const input = dateInputOf(event.target);
  if (!input) return;
  event.preventDefault();
  if (active?.input === input) {
    if (Date.now() - (active.openedAt || 0) > 180) active.close(false);
    return;
  }
  openDatePicker(input);
}

function onDateKey(event) {
  if (!['Enter', ' ', 'ArrowDown'].includes(event.key)) return;
  const input = dateInputOf(event.target);
  if (!input) return;
  event.preventDefault();
  openDatePicker(input);
}

export function installDatePickers() {
  enhanceDateFields(document.body);
  const observer = new MutationObserver(records => {
    for (const record of records) {
      if (record.type !== 'childList') continue;
      for (const node of record.addedNodes) if (node.nodeType === 1) enhanceDateFields(node);
    }
  });
  observer.observe(document.body, {childList: true, subtree: true});
  document.addEventListener('pointerdown', onDatePointer, true);
  document.addEventListener('click', onDateClick, true);
  document.addEventListener('keydown', onDateKey, true);
  return observer;
}

export function dismissDatePicker() {
  active?.close(false);
}

export function openDatePicker(input) {
  if (!input) return;
  if (active?.input === input && active.isOpen()) {
    active.close(false);
    return;
  }
  active?.close(false);
  const anchor = input.closest('.date-control') || input;
  const min = input.getAttribute('min') || '';
  const max = input.getAttribute('max') || '';
  const today = C.today();
  let value = isDateValue(input.value) ? input.value : '';
  let month = monthOf(value || ((min && today < min) ? min : today));
  let jump = false;
  let focusDate = value || ((min && today < min) ? min : today);

  const el = document.createElement('div'), events = new AbortController();
  el.className = 'date-popover date-picker';
  el.setAttribute('popover', 'manual');
  el.setAttribute('role', 'dialog');
  el.setAttribute('aria-label', '날짜 선택 달력');
  popoverHost().append(el);

  let open = true;
  const api = {
    input,
    openedAt: Date.now(),
    isOpen: () => open,
    close: (focus = true) => {
      if (!open) return;
      open = false;
      events.abort();
      try { el.hidePopover?.(); } catch {}
      el.remove();
      if (active === api) active = null;
      if (focus && input.isConnected) input.focus({preventScroll: true});
    }
  };

  const pick = date => {
    if (!isDateValue(date)) return;
    input.value = date;
    api.close(false);
    if (input.isConnected) input.focus({preventScroll: true});
    input.dispatchEvent(new Event('input', {bubbles: true}));
    input.dispatchEvent(new Event('change', {bubbles: true}));
  };

  const focusDay = date => {
    focusDate = date;
    const target = el.querySelector(`[data-pick-date="${date}"]`) || el.querySelector('.date-day:not(:disabled):not(.is-outside)');
    target?.focus({preventScroll: true});
  };

  const draw = () => {
    const todayDisabled = Boolean((min && today < min) || (max && today > max));
    el.innerHTML = `${calendarMarkup({
      month,
      selected: value,
      jump,
      min,
      max,
      today,
      kind: 'single',
      onMove: delta => { month = shiftMonth(month, delta); draw(); },
      onPickMonth: next => { month = month.slice(0, 4) + '-' + String(next).padStart(2, '0'); jump = false; draw(); },
      onToggleJump: () => { jump = !jump; draw(); },
      onDay: date => {
        if (date.slice(0, 7) !== month) month = date.slice(0, 7);
        focusDate = date;
        pick(date);
      }
    })}<div class="date-pop-foot">${btn('오늘', () => pick(today), '', `aria-label="오늘"${todayDisabled ? ' disabled' : ''}`)}${btn('<span>닫기</span>', () => api.close(true), '', 'aria-label="닫기"')}</div>`;
    api.place();
    if (!jump) focusDay(focusDate);
  };

  api.place = () => placeCalendarPopover(el, anchor);

  el.addEventListener('click', event => {
    if (event.target === el) api.close(false);
  });
  el.addEventListener('keydown', event => {
    if (event.key === 'Escape') {
      event.preventDefault();
      event.stopImmediatePropagation();
      api.close(true);
      return;
    }
    if (event.key === 'Tab') {
      const items = [...el.querySelectorAll('button:not(:disabled)')], first = items[0], last = items.at(-1);
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last?.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first?.focus();
      }
      return;
    }
    const step = {ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7}[event.key];
    if (step === undefined || jump) return;
    event.preventDefault();
    const next = C.addDays(focusDate, step);
    month = next.slice(0, 7);
    focusDate = next;
    draw();
  });

  document.addEventListener('pointerdown', event => {
    if (!el.contains(event.target) && !anchor.contains(event.target)) api.close(false);
  }, {signal: events.signal, capture: true});
  window.addEventListener('resize', () => { if (open) api.place(); }, {signal: events.signal});

  let pendingFrame = 0;
  window.addEventListener('scroll', () => {
    if (!open || pendingFrame) return;
    pendingFrame = requestAnimationFrame(() => { pendingFrame = 0; if (open) api.place(); });
  }, {signal: events.signal, capture: true, passive: true});

  active = api;
  try { el.showPopover?.(); } catch {}
  draw();
}
