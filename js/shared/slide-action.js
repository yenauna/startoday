// Slide to Pay — 학생이 포인트를 쓰는 확정은 손잡이를 85% 넘게 밀어야 한다.
// 마우스·터치로 끌거나, 키보드로 초점을 두고 Space/Enter를 누르면 끝까지 밀린 뒤 실행된다.
// 끌다가 놓으면 스프링으로 탄성 있게 제자리로 돌아온다.
import {SPRING, prefersReducedMotion, spring} from './spring.js';

const THRESHOLD = 0.85;
const PAD = 4;
const jobs = new Map();
let seq = 0;
const reduce = () => prefersReducedMotion();
const esc = text => String(text).replace(/[&<>"']/g, ch => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[ch]));

export function slideAction(label, onConfirm, {done = '처리 중…', cls = '', attrs = '', description = '손잡이를 끝까지 밀면 확정됩니다.'} = {}) {
  const id = 'slide-action-' + (++seq);
  jobs.set(id, {onConfirm, done, label, description});
  return `<button type="button" class="slide-action${cls ? ' ' + cls : ''}" data-slide-action="${id}" aria-label="${esc(label)}" aria-description="${esc(description)}" ${attrs}><span class="slide-action-track"><span class="slide-action-fill" aria-hidden="true"></span><span class="slide-action-hint">${esc(label)}</span><span class="slide-action-thumb" aria-hidden="true">${arrow()}<span class="slide-action-check">${check()}</span></span></span></button>`;
}
function arrow() {
  return '<svg class="ui-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="M4 12h14m-5.5-5.5L19 12l-5.5 5.5"/></svg>';
}
function check() {
  return '<svg class="ui-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="m5 12.5 4.5 4.5L19 7"/></svg>';
}
const live = new WeakMap();

function geometry(button) {
  const thumb = button.querySelector('.slide-action-thumb');
  const size = thumb?.offsetWidth || 40;
  return {width: Math.max(0, button.clientWidth - PAD * 2), thumb: size};
}

function paint(button, progress) {
  const {width, thumb} = geometry(button);
  const travel = Math.max(0, width - thumb);
  const clamp = Math.max(0, Math.min(1, progress));
  // 안내 문구는 0~55%에서 8px 밀리며 사라지고, 채움은 손잡이 뒤를 따라온다.
  const fade = Math.max(0, Math.min(1, clamp / 0.55));
  button.style.setProperty('--slide-progress', String(clamp));
  button.style.setProperty('--slide-x', `${clamp * travel}px`);
  button.style.setProperty('--slide-fill', `${thumb + clamp * travel}px`);
  button.style.setProperty('--slide-hint-fade', String(fade));
  button.classList.toggle('is-ready', clamp >= THRESHOLD && button.dataset.sliding !== 'done');
}

function settle(button, to, done) {
  const from = live.get(button)?.value ?? 0;
  live.get(button)?.motion?.cancel?.();
  if (reduce()) {
    live.set(button, {value: to, motion: null});
    paint(button, to);
    if (done) done();
    return;
  }
  const motion = spring({
    from,
    to,
    ...SPRING.snap,
    maxMs: 900,
    onFrame: value => {
      live.set(button, {value, motion});
      paint(button, value);
    },
    onDone: () => {
      // 마지막 프레임은 다음 프레임을 예약하지 않는다. 예약해 두면 같은 완료 콜백이
      // 한 번 더 불려 결제·기부가 두 번 실행될 수 있다.
      live.set(button, {value: to, motion: null});
      paint(button, to);
      if (done) done();
    }
  });
  live.set(button, {value: from, motion});
}

function complete(button) {
  const job = jobs.get(button.dataset.slideAction);
  if (!job || button.dataset.sliding === 'done') return;
  button.dataset.sliding = 'done';
  button.classList.add('is-done');
  button.setAttribute('aria-busy', 'true');
  const hint = button.querySelector('.slide-action-hint');
  if (hint) hint.textContent = job.done;
  Promise.resolve().then(job.onConfirm).catch(error => console.error(error)).finally(() => {
    if (!button.isConnected) return;
    button.dataset.sliding = 'idle';
    button.classList.remove('is-done', 'is-ready');
    button.removeAttribute('aria-busy');
    if (hint) hint.textContent = job.label;
    settle(button, 0);
  });
}

function confirmNow(button) {
  if (reduce()) {
    paint(button, 1);
    complete(button);
    return;
  }
  settle(button, 1, () => complete(button));
}

document.addEventListener('pointerdown', event => {
  const button = event.target.closest?.('[data-slide-action]');
  if (!button || event.button !== 0 || !event.isPrimary) return;
  if (button.disabled || button.dataset.sliding === 'done') return;
  const {thumb} = geometry(button);
  const startX = event.clientX;
  const from = live.get(button)?.value ?? 0;
  live.get(button)?.motion?.cancel?.();
  button.classList.add('is-dragging');
  try { button.setPointerCapture(event.pointerId); } catch {}
  const move = moveEvent => {
    const travel = Math.max(1, button.clientWidth - PAD * 2 - thumb);
    const value = Math.max(0, Math.min(1, from + (moveEvent.clientX - startX) / travel));
    live.set(button, {value, motion: null});
    paint(button, value);
  };
  const up = () => {
    button.removeEventListener('pointermove', move);
    button.removeEventListener('pointerup', up);
    button.removeEventListener('pointercancel', up);
    button.classList.remove('is-dragging');
    const value = live.get(button)?.value ?? 0;
    if (value >= THRESHOLD) {
      globalThis.navigator?.vibrate?.(22);
      confirmNow(button);
    } else settle(button, 0);
  };
  button.addEventListener('pointermove', move);
  button.addEventListener('pointerup', up);
  button.addEventListener('pointercancel', up);
}, true);

document.addEventListener('keydown', event => {
  const button = event.target.closest?.('[data-slide-action]');
  if (!button || (event.key !== ' ' && event.key !== 'Enter') || event.repeat) return;
  if (button.disabled || button.dataset.sliding === 'done') return;
  event.preventDefault();
  button.classList.add('is-dragging');
  globalThis.navigator?.vibrate?.(22);
  confirmNow(button);
  button.addEventListener('transitionend', () => button.classList.remove('is-dragging'), {once: true});
  setTimeout(() => button.classList.remove('is-dragging'), 260);
}, true);
