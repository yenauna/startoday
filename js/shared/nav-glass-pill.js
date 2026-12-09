// 주 메뉴의 선택 표시는 '물방울처럼 미끄러지는 유리 알약(gliding glass pill)' 하나다.
// render()가 #app.innerHTML을 통째로 다시 그리기 때문에 알약도 매번 새로 만들어지므로,
// 그리기 직전에 알약의 화면 위치를 captureNavGlassPills()로 붙잡아 두었다가
// 새 알약을 그 자리에 세우고 다음 프레임에 새 탭 위치로 옮긴다(FLIP).
// 탭을 두 번 빠르게 눌러 그리는 도중에 다시 그려도, 붙잡은 위치가 '지금 보이는 자리'라
// 알약이 처음 자리로 되돌아가지 않고 이어서 미끄러진다.
// 내비게이션 머리말의 data-nav-glass를 기준으로 같은 알약을 쓴다.
const NAVS = [
  {selector: '[data-nav-glass="header"]', key: 'header'},
  {selector: '[data-nav-glass="drawer"]', key: 'drawer'},
  {selector: '[data-nav-glass="mobile"]', key: 'mobile'},
  {selector: '[data-nav-glass="analysis"]', key: 'analysis'},
];
const GLIDE_MS = 460;
const timers = new Map();
let reduceMotion;
function prefersReducedMotion() {
  if (reduceMotion === undefined) reduceMotion = !!globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  return reduceMotion;
}
function visibleBox(nav, el) {
  const navRect = nav.getBoundingClientRect(), box = el.getBoundingClientRect();
  if (!box.width || !box.height) return null;
  return {
    x: box.left - navRect.left - nav.clientLeft,
    y: box.top - navRect.top - nav.clientTop,
    width: box.width,
    height: box.height,
  };
}
function same(a, b) {
  return !!a && !!b && Math.abs(a.x - b.x) < .5 && Math.abs(a.y - b.y) < .5 && Math.abs(a.width - b.width) < .5 && Math.abs(a.height - b.height) < .5;
}
function place(pill, rect) {
  pill.style.width = rect.width + 'px';
  pill.style.height = rect.height + 'px';
  pill.style.transform = `translate3d(${rect.x}px, ${rect.y}px, 0)`;
}
// 첫 자리는 늘어나지 않고 바로 앉힌다(0에서 커지는 전이가 보이지 않게).
function placeNow(pill, rect) {
  pill.style.transition = 'none';
  place(pill, rect);
  void pill.offsetWidth;
  pill.style.transition = '';
}
function pillOf(nav) {
  return nav.querySelector(':scope > .nav-glass-pill');
}
// 그리기 전 알약의 '지금 화면 위치'를 키별로 붙잡는다.
export function captureNavGlassPills() {
  const captured = new Map();
  for (const {selector, key} of NAVS) {
    const nav = document.querySelector(selector);
    if (!nav || !nav.getClientRects().length) continue;
    const pill = pillOf(nav);
    if (!pill || !pill.classList.contains('is-visible')) continue;
    const rect = visibleBox(nav, pill);
    if (rect) captured.set(key, rect);
  }
  return captured;
}
// 알약을 지금 선택된 탭 위에 놓는다. from에 이전 위치가 있으면 그 자리에서 미끄러져 온다.
export function syncNavGlassPills(from = null, {animate = true} = {}) {
  for (const {selector, key} of NAVS) {
    const nav = document.querySelector(selector);
    if (!nav) continue;
    const pill = pillOf(nav);
    if (!pill) continue;
    const active = nav.querySelector('[aria-current="page"]');
    const target = active && nav.getClientRects().length ? visibleBox(nav, active) : null;
    clearTimeout(timers.get(key));
    timers.delete(key);
    pill.classList.remove('is-gliding');
    if (!target) {
      pill.classList.remove('is-visible');
      continue;
    }
    const origin = from?.get(key) || null;
    if (animate && origin && !prefersReducedMotion() && !same(origin, target)) {
      placeNow(pill, origin);
      pill.classList.add('is-visible');
      requestAnimationFrame(() => {
        if (!pill.isConnected) return;
        pill.classList.add('is-gliding');
        place(pill, target);
        timers.set(key, setTimeout(() => {
          pill.classList.remove('is-gliding');
          timers.delete(key);
        }, GLIDE_MS + 60));
      });
    } else {
      placeNow(pill, target);
      pill.classList.add('is-visible');
    }
  }
}
// 창 크기·글꼴 로드로 메뉴 폭이 달라지면 미끄러짐 없이 새 위치에 맞춘다.
function settleNavGlassPills() {
  syncNavGlassPills(null, {animate: false});
}
let resizeFrame = 0;
if (typeof window !== 'undefined') {
  window.addEventListener('resize', () => {
    if (resizeFrame) return;
    resizeFrame = requestAnimationFrame(() => {
      resizeFrame = 0;
      settleNavGlassPills();
    });
  });
  globalThis.matchMedia?.('(prefers-reduced-motion: reduce)')?.addEventListener?.('change', event => {
    reduceMotion = event.matches;
    settleNavGlassPills();
  });
  document.fonts?.ready?.then(settleNavGlassPills).catch(() => {});
}
