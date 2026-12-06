import * as C from '../core.js';
import {btn, esc} from '../shared/ui.js';
import {icon} from './icons.js';
import {SPRING, prefersReducedMotion, spring} from '../shared/spring.js';

// 맑은 파스텔 유리 달력: 브라우저 기본 날짜 선택기 대신 앱의 유리 질감으로 날짜를 고른다.
const WEEKDAYS = ['일', '월', '화', '수', '목', '금', '토'];
const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;
const PILL_CLOSE_DELAY = 160;
let active = null;
let pillMotion = [];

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
  // 단일 선택은 격자 위에 선택 알약을 따로 두어, 날짜를 고를 때 그 알약만 스프링을 타고 미끄러지게 한다.
  const pill = kind === 'range' ? '' : '<span class="date-pill" aria-hidden="true"></span>';
  const body = `<div class="date-pop-slide"><div class="date-pop-grid">${days}${pill}</div></div>`;
  return head + (jump ? jumpPanel : weekdays + body);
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
// transformOrigin은 트리거 쪽 모서리에 두어 열리고 닫힐 때 그 모서리에서 자라나고 줄어들게 한다.
export function placeCalendarPopover(el, anchor) {
  if (!el) return;
  if (isSheet()) {
    el.classList.add('date-sheet');
    el.style.left = '';
    el.style.top = '';
    el.style.width = '';
    el.style.transformOrigin = 'bottom center';
    return;
  }
  el.classList.remove('date-sheet');
  const rect = anchor?.getBoundingClientRect?.() || {left: 12, right: 12, top: 12, bottom: 60};
  const width = Math.min(340, Math.max(272, window.innerWidth - 16));
  el.style.width = width + 'px';
  const height = el.offsetHeight || 384;
  const left = Math.max(8, Math.min(rect.left, window.innerWidth - width - 8));
  let top = rect.bottom + 8;
  const flipped = top + height > window.innerHeight - 8;
  if (flipped) top = rect.top - height - 8;
  top = Math.max(8, Math.min(top, Math.max(8, window.innerHeight - height - 8)));
  el.style.left = left + 'px';
  el.style.top = top + 'px';
  const originX = Math.abs(left - rect.left) < 8 ? 'left' : Math.abs(left + width - (rect.right || rect.left)) < 8 ? 'right' : 'center';
  el.style.transformOrigin = `${flipped ? 'bottom' : 'top'} ${originX}`;
}

export function stopPillMotion() {
  pillMotion.forEach(motion => motion?.cancel?.());
  pillMotion = [];
}

// 팝오버 열림(스프링 520/38/0.7)과 닫힘(0.1초 스케일 0.97)을 공통으로 다룬다.
export function playPopoverEnter(el) {
  if (!el) return;
  if (prefersReducedMotion()) {
    el.style.opacity = '1';
    el.style.setProperty('--pop-scale', '1');
    return;
  }
  el.style.opacity = '0';
  el.style.setProperty('--pop-scale', '0.96');
  spring({
    from: 0,
    to: 1,
    ...SPRING.popover,
    onFrame: value => {
      const progress = Math.max(0, Math.min(1.02, value));
      el.style.opacity = String(Math.max(0, Math.min(1, value)));
      el.style.setProperty('--pop-scale', (0.96 + 0.04 * progress).toFixed(4));
    },
    onDone: () => {
      el.style.opacity = '1';
      el.style.setProperty('--pop-scale', '1');
    }
  });
}

// 닫히는 중인 팝업은 새 팝업을 열 때 바로 걷어 낸다. 겹쳐 있는 동안 같은 날짜 칸이
// 두 개로 보이거나 두 팝업이 동시에 눌리는 일을 막는다.
export function clearClosingPopovers() {
  document.querySelectorAll('.date-popover.is-closing').forEach(el => {
    el.dataset.closedEarlier = '1';
    el.remove();
  });
}

export function playPopoverExit(el, done) {
  if (!el) {
    done?.();
    return;
  }
  if (prefersReducedMotion()) {
    done?.();
    return;
  }
  el.classList.add('is-closing');
  el.style.transition = 'opacity .1s ease, transform .1s ease';
  el.style.opacity = '0';
  el.style.setProperty('--pop-scale', '0.97');
  setTimeout(() => done?.(), 110);
}

// 월을 넘길 때: 이전 격자는 방향 반대로 빠지고 새 격자는 방향에서 들어와 가운데에 선다(±24px).
// 제목(YYYY년 M월)도 같은 방향에서 따라 들어온다. 단일·기간 달력이 같이 쓴다.
export function slideMonthGrid(container, grid, previous, direction) {
  if (!container || !grid) return;
  const slide = grid.parentElement;
  if (!slide || !previous || prefersReducedMotion() || !direction) {
    grid.style.transform = 'none';
    grid.style.opacity = '1';
    return;
  }
  previous.classList.add('is-exiting');
  previous.setAttribute('aria-hidden', 'true');
  previous.querySelectorAll('button').forEach(button => {
    button.tabIndex = -1;
    button.disabled = true;
  });
  slide.append(previous);
  const place = (node, x, opacity) => {
    node.style.transform = `translate3d(${x}px,0,0)`;
    node.style.opacity = String(opacity);
  };
  place(previous, 0, 1);
  place(grid, direction * 24, 0);
  const title = container.querySelector('.date-pop-title');
  if (title) {
    title.style.opacity = '0';
    title.style.transform = `translateX(${direction * 24}px)`;
  }
  spring({
    from: 0,
    to: 1,
    ...SPRING.pill,
    onFrame: progress => {
      place(previous, -direction * 24 * progress, 1 - progress);
      place(grid, direction * 24 * (1 - progress), progress);
      if (title) {
        title.style.opacity = String(progress);
        title.style.transform = `translateX(${direction * 24 * (1 - progress)}px)`;
      }
    },
    onDone: () => {
      previous.remove();
      grid.style.transform = 'none';
      grid.style.opacity = '1';
      if (title) {
        title.style.opacity = '';
        title.style.transform = '';
      }
    }
  });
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

// 날짜를 고른 뒤 알약이 앉는 160ms 동안은 화면이 다시 그려져도 닫지 않는다.
// (값 변경이 곧바로 재렌더를 부르므로, 그때 닫아 버리면 착지 순간이 사라진다.)
export function dismissDatePicker() {
  if (active?.isSettling?.()) return;
  active?.close(false);
}

export function openDatePicker(input) {
  if (!input) return;
  if (active?.input === input && active.isOpen()) {
    active.close(false);
    return;
  }
  active?.close(false);
  clearClosingPopovers();
  const anchor = input.closest('.date-control') || input;
  const min = input.getAttribute('min') || '';
  const max = input.getAttribute('max') || '';
  const today = C.today();
  let value = isDateValue(input.value) ? input.value : '';
  let month = monthOf(value || ((min && today < min) ? min : today));
  let jump = false;
  let focusDate = value || ((min && today < min) ? min : today);
  let closeTimer = 0;
  let settling = false;

  const el = document.createElement('div'), events = new AbortController();
  el.className = 'date-popover date-picker';
  el.setAttribute('popover', 'manual');
  el.setAttribute('role', 'dialog');
  el.setAttribute('aria-label', '날짜 선택 달력');
  popoverHost().append(el);

  const reduced = () => prefersReducedMotion();

  // 알약은 고른 날짜 칸을 그대로 덮는 장식이다. 날짜 칸 글자는 그 위(z-index)에 남는다.
  const placePill = (grid, date, from = null) => {
    const pill = grid?.querySelector('.date-pill');
    if (!pill) return;
    const cell = grid.querySelector(`[data-pick-date="${date}"]`);
    if (!cell) {
      pill.hidden = true;
      return;
    }
    pill.hidden = false;
    const target = {x: cell.offsetLeft, y: cell.offsetTop, w: cell.offsetWidth, h: cell.offsetHeight};
    pill.style.width = target.w + 'px';
    pill.style.height = target.h + 'px';
    const move = (x, y) => { pill.style.transform = `translate3d(${x}px,${y}px,0)`; };
    stopPillMotion();
    if (!from || reduced()) {
      move(target.x, target.y);
      return;
    }
    let x = from.x, y = from.y;
    move(x, y);
    pill.classList.add('is-moving');
    const settle = () => {
      move(target.x, target.y);
      pill.classList.remove('is-moving');
    };
    pillMotion = [
      spring({from: from.x, to: target.x, ...SPRING.pill, onFrame: next => { x = next; move(x, y); }, onDone: settle}),
      spring({from: from.y, to: target.y, ...SPRING.pill, onFrame: next => { y = next; move(x, y); }})
    ];
  };

  let open = true;
  const api = {
    input,
    openedAt: Date.now(),
    isOpen: () => open,
    isSettling: () => settling,
    close: (focus = true) => {
      if (!open) return;
      open = false;
      settling = false;
      clearTimeout(closeTimer);
      stopPillMotion();
      events.abort();
      if (active === api) active = null;
      playPopoverExit(el, () => {
        if (el.dataset.closedEarlier === '1') return;
        try { el.hidePopover?.(); } catch {}
        el.remove();
        if (!focus) return;
        // 재렌더로 입력칸이 새로 만들어졌으면 같은 id의 새 입력칸으로 초점을 돌린다.
        const target = input.isConnected ? input : document.getElementById(input.id);
        target?.focus({preventScroll: true});
      });
    }
  };

  const notify = () => {
    input.dispatchEvent(new Event('input', {bubbles: true}));
    input.dispatchEvent(new Event('change', {bubbles: true}));
  };

  // 날짜를 고르면 알약이 날짜 칸으로 미끄러져 앉는 순간을 160ms 보여 준 뒤 닫고 트리거로 초점을 돌린다.
  const pick = date => {
    if (!isDateValue(date)) return;
    const grid = el.querySelector('.date-pop-grid');
    const oldCell = grid?.querySelector('.date-day.is-selected');
    const from = oldCell ? {x: oldCell.offsetLeft, y: oldCell.offsetTop} : null;
    input.value = date;
    focusDate = date;
    api.openedAt = Date.now() - 1000;
    if (date.slice(0, 7) === month && grid) {
      grid.querySelectorAll('.date-day.is-selected').forEach(cell => {
        cell.classList.remove('is-selected');
        cell.setAttribute('aria-pressed', 'false');
      });
      const cell = grid.querySelector(`[data-pick-date="${date}"]`);
      cell?.classList.add('is-selected');
      cell?.setAttribute('aria-pressed', 'true');
      value = date;
      placePill(grid, date, from);
    } else {
      const direction = date.slice(0, 7) > month ? 1 : -1;
      month = date.slice(0, 7);
      value = date;
      draw({direction});
    }
    settling = true;
    notify();
    clearTimeout(closeTimer);
    closeTimer = setTimeout(() => api.close(true), PILL_CLOSE_DELAY);
  };

  const focusDay = date => {
    focusDate = date;
    const target = el.querySelector(`[data-pick-date="${date}"]`) || el.querySelector('.date-day:not(:disabled):not(.is-outside)');
    target?.focus({preventScroll: true});
  };

  const draw = ({direction = 0} = {}) => {
    const previous = direction ? el.querySelector('.date-pop-grid') : null;
    const todayDisabled = Boolean((min && today < min) || (max && today > max));
    el.innerHTML = `${calendarMarkup({
      month,
      selected: value,
      jump,
      min,
      max,
      today,
      kind: 'single',
      onMove: delta => { month = shiftMonth(month, delta); jump = false; draw({direction: delta > 0 ? 1 : -1}); },
      onPickMonth: next => { month = month.slice(0, 4) + '-' + String(next).padStart(2, '0'); jump = false; draw(); },
      onToggleJump: () => { jump = !jump; draw(); },
      onDay: date => pick(date)
    })}<div class="date-pop-foot">${btn('오늘', () => pick(today), '', `aria-label="오늘"${todayDisabled ? ' disabled' : ''}`)}${btn('<span>닫기</span>', () => api.close(true), '', 'aria-label="닫기"')}</div>`;
    api.place();
    const grid = el.querySelector('.date-pop-grid');
    if (!jump && grid) {
      placePill(grid, value);
      if (previous) slideMonthGrid(el, grid, previous, direction);
    }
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
    const direction = next.slice(0, 7) === month ? 0 : next > focusDate ? 1 : -1;
    month = next.slice(0, 7);
    focusDate = next;
    draw({direction});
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
  playPopoverEnter(el);
}
