// Liquid Copy — 복사 버튼 하나가 물방울처럼 번지며 '복사됨'으로 부드럽게 바뀐다.
// 복사 동작은 버튼마다 등록해 두고, 문서 하나의 위임 리스너가 처리한다(다시 그려도 살아 있다).
const jobs = new Map();
let seq = 0;
const reduce = () => !!window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches;
const esc = text => String(text).replace(/[&<>"']/g, ch => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[ch]));

/** 복사 버튼 마크업. copy()는 Promise를 돌려주면 그 뒤에 '복사됨'으로 바뀐다. */
export function liquidCopy(label, copy, {done = '복사됨', cls = '', attrs = '', icon = '', title = '', failed = '복사하지 못했습니다.'} = {}) {
  const id = 'liquid-copy-' + (++seq);
  jobs.set(id, {copy, done, label, failed});
  return `<button type="button" class="liquid-copy${cls ? ' ' + cls : ''}" data-liquid-copy="${id}"${title ? ` title="${esc(title)}"` : ''} ${attrs}><span class="liquid-copy-fill" aria-hidden="true"></span>${icon}<span class="liquid-copy-text"><span class="liquid-copy-label">${label}</span><span class="liquid-copy-done" aria-hidden="true">${done}</span></span></button>`;
}
function spill(button, event) {
  const fill = button.querySelector('.liquid-copy-fill');
  if (!fill) return;
  const box = button.getBoundingClientRect();
  if (!box.width || !box.height) return;
  const x = (event?.clientX ?? box.left + box.width / 2) - box.left;
  const y = (event?.clientY ?? box.top + box.height / 2) - box.top;
  const radius = Math.hypot(Math.max(x, box.width - x), Math.max(y, box.height - y));
  fill.style.setProperty('--lc-x', `${x}px`);
  fill.style.setProperty('--lc-y', `${y}px`);
  fill.style.setProperty('--lc-r', `${radius}px`);
}
async function copyOnce(button) {
  const job = jobs.get(button.dataset.liquidCopy);
  if (!job || button.dataset.copying === 'true') return;
  button.dataset.copying = 'true';
  spill(button);
  button.classList.add('is-spilling');
  try {
    await job.copy();
    button.classList.add('is-done');
    button.setAttribute('aria-live', 'polite');
    clearTimeout(Number(button.dataset.resetTimer) || 0);
    button.dataset.resetTimer = String(setTimeout(() => {
      button.classList.remove('is-done');
      button.removeAttribute('aria-live');
    }, 1600));
  } catch (error) {
    button.classList.add('is-failed');
    button.querySelector('.liquid-copy-done').textContent = job.failed;
    setTimeout(() => {
      button.classList.remove('is-failed');
      button.querySelector('.liquid-copy-done').textContent = job.done;
    }, 1800);
    throw error;
  } finally {
    button.dataset.copying = 'false';
    setTimeout(() => button.classList.remove('is-spilling'), reduce() ? 0 : 620);
  }
}
document.addEventListener('pointerdown', event => {
  const button = event.target.closest?.('[data-liquid-copy]');
  if (button && !reduce()) spill(button, event);
}, true);
document.addEventListener('click', event => {
  const button = event.target.closest?.('[data-liquid-copy]');
  if (!button) return;
  event.preventDefault();
  copyOnce(button).catch(() => {});
});
