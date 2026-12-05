import * as C from '../core.js';
import {btn, esc} from '../shared/ui.js';
import {modal} from './modal.js';
import {icon} from './icons.js';
export function randomCouponCard(data, act) {
  const config = C.randomCouponConfig({randomCoupon: data.randomCoupon}), candidates = C.randomCouponCandidates(data.items);
  if (!config.enabled || !candidates.length) return '';
  return `<article class="economy-item village-product random-coupon-card">${icon('gift')}<h3>${esc(config.title)}</h3><p>선생님이 고른 ${candidates.length}가지 선물 중 하나가 들어 있어요.</p><strong>${config.price}포인트</strong>${btn(data.balance < config.price ? '잔액 부족' : '랜덤 쿠폰 구매하기', () => {
    const requestId = C.uid();
    modal(config.title, `<p>${config.price}포인트로 선물 하나를 구매해요.</p><p class="muted">현재 잔액 ${esc(data.balance)}포인트 · 구매한 선물은 내 보관함에 바로 들어가요.</p>`, async () => {
      const won = await act('random', requestId, config.title, config.price);
      if (!won) throw Error('구매 결과를 확인하지 못했습니다. 다시 시도하세요.');
      openRandomCouponParcel(won);
    }, '구매', '', {slide: {label: `${config.price}포인트로 구매하기`}});
  }, 'village-buy', data.balance < config.price ? 'disabled' : '')}</article>`;
}
// ---- 선물 포장지 손으로 뜯기 (peel / tear strips) ----
// 포장지는 다섯 조각(가운데 리본 띠 + 세로 종이 띠 네 개)으로 감싸여 있고, 각 조각의
// 손잡이 탭을 잡아당긴 방향으로 종이가 휘어 들리며 찢겨 나간다. 다섯 조각이 모두
// 떨어져야 아래에 깔린 선물 카드가 드러난다. 한 번 누르는 것만으로는 열리지 않는다.
const STRIP_TOTAL = 5;
const TEAR_AT = .34;       // 이 비율 이상 당기면 조각이 뜯긴다.
const reduceMotion = () => !!window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches;

const STRIPS = [
  {key: 'lane-a', label: '첫째 종이 조각 위로 잡아당겨 뜯기', axis: 'up'},
  {key: 'lane-b', label: '둘째 종이 조각 아래로 잡아당겨 뜯기', axis: 'down'},
  {key: 'lane-c', label: '셋째 종이 조각 위로 잡아당겨 뜯기', axis: 'up'},
  {key: 'lane-d', label: '넷째 종이 조각 아래로 잡아당겨 뜯기', axis: 'down'},
  {key: 'ribbon', label: '가운데 리본 포장지 오른쪽으로 잡아당겨 뜯기', axis: 'right'}
];
const stripHtml = ({key, label}) => `<button type="button" class="coupon-strip is-${key}" data-strip="${key}" aria-label="${label}"><span class="coupon-strip-sheet" aria-hidden="true"></span><span class="coupon-strip-lip" aria-hidden="true"></span>${key === 'ribbon' ? '<span class="coupon-ribbon-knot" aria-hidden="true"><i></i><i></i><b></b></span>' : ''}<span class="coupon-grip" aria-hidden="true"><i></i><b>당기기</b></span></button>`;

export function openRandomCouponParcel(transaction) {
  const ticket = `<span class="coupon-ticket-symbol">${icon('sparkles')}</span><span class="coupon-ticket-caption">나에게 온 작은 선물</span><h3>${esc(transaction.itemName)}</h3><p>${esc(transaction.itemCategory || '기타')} · 내 보관함에 추가했어요.</p>`;
  const el = modal('선물이 도착했어요', `<div class="coupon-reveal"><p class="coupon-wrap-hint" id="coupon-peel-hint">포장지 조각을 손가락으로 잡아당겨 뜯어 보세요. 다섯 조각을 모두 뜯으면 선물이 나타나요.</p><div class="coupon-presentation"><div class="coupon-prize" role="status" aria-live="polite" aria-hidden="true">${ticket}<span class="coupon-ticket-sparkles" aria-hidden="true">✦ · ✧</span></div><div class="coupon-parcel" role="group" aria-label="선물 포장지" aria-describedby="coupon-peel-hint">${STRIPS.map(stripHtml).join('')}</div><span class="coupon-paper-scraps" aria-hidden="true"><i></i><i></i><i></i><i></i><i></i><i></i></span></div><p class="coupon-peel-meter" aria-hidden="true">${'<i></i>'.repeat(STRIP_TOTAL)}</p><p class="coupon-live" role="status" aria-live="polite"></p><div class="row coupon-reveal-actions"></div></div>`);
  const root = el.querySelector('.coupon-reveal'), parcel = root.querySelector('.coupon-parcel'), actions = root.querySelector('.coupon-reveal-actions');
  const hint = root.querySelector('.coupon-wrap-hint'), live = root.querySelector('.coupon-live'), prize = root.querySelector('.coupon-prize');
  const meter = [...root.querySelectorAll('.coupon-peel-meter i')];
  const strips = [...root.querySelectorAll('.coupon-strip')];
  const tornKeys = [], sizes = new WeakMap();
  let torn = 0, opened = false;
  const still = reduceMotion();
  // 리본을 먼저 풀어야 종이 조각이 자유로워진다.
  for (const strip of strips) if (!strip.classList.contains('is-ribbon')) strip.disabled = true;
  const sizeOf = strip => {
    let size = sizes.get(strip);
    if (!size) {
      const ribbon = strip.classList.contains('is-ribbon');
      size = {span: (ribbon ? strip.offsetWidth : strip.offsetHeight) || (ribbon ? 300 : 250), angle: ribbon ? 76 : 74};
      sizes.set(strip, size);
    }
    return size;
  };
  // 종이가 들리면 화면에 비치는 길이가 줄어든다. 그만큼 손 쪽으로 당겨 줘서
  // 손가락과 종이 끝이 따로 놀지 않게 한다.
  const pullOf = (strip, peel) => {
    const {span, angle} = sizeOf(strip);
    const rad = Math.min(peel, 1.3) * angle * Math.PI / 180;
    return Math.min(64, span * (1 - Math.cos(rad)) * .52);
  };
  const setPull = (strip, ratio) => {
    const peel = Math.max(0, Math.min(1, ratio));
    strip.style.setProperty('--peel', peel.toFixed(3));
    strip.style.setProperty('--pull', pullOf(strip, peel).toFixed(2));
  };
  const announce = text => { live.textContent = text; };
  const updateMeter = () => meter.forEach((cell, i) => cell.classList.toggle('is-torn', i < torn));
  const focusable = () => strips.find(strip => !strip.hidden && !strip.disabled) || null;
  const reveal = () => {
    if (opened) return;
    opened = true;
    root.classList.add('is-revealed');
    prize.hidden = false;
    prize.removeAttribute('aria-hidden');
    hint.textContent = '반짝, 나에게 온 선물이에요!';
    actions.innerHTML = '<p class="muted">내 보관함에서 언제든 확인하고 사용할 수 있어요.</p>';
    announce('포장지를 모두 뜯었어요. 선물은 ' + transaction.itemName + '입니다.');
    const heading = root.querySelector('.coupon-prize h3');
    heading.tabIndex = -1;
    heading.focus({preventScroll: true});
  };
  const finishTear = (strip, keyboard) => {
    if (strip.hidden) return;
    strip.hidden = true;
    strip.disabled = true;
    if (strip.dataset.strip !== 'ribbon') tornKeys.push(strip.dataset.strip);
    parcel.dataset.torn = tornKeys.join(' ');
    torn = Math.min(STRIP_TOTAL, torn + 1);
    updateMeter();
    if (strip.classList.contains('is-ribbon')) {
      for (const lane of strips) if (!lane.classList.contains('is-ribbon') && !lane.hidden) lane.disabled = false;
      announce('리본을 뜯었어요. 이제 종이 조각 ' + (STRIP_TOTAL - torn) + '개를 뜯어 보세요.');
    } else announce('포장지 한 조각을 뜯었어요. ' + (STRIP_TOTAL - torn) + '조각 남았어요.');
    if (torn >= STRIP_TOTAL) { reveal(); return; }
    // 키보드로 뜯었을 때만 다음 조각으로 포커스를 옮긴다.
    if (keyboard) focusable()?.focus({preventScroll: true});
  };
  const tear = (strip, keyboard = false) => {
    if (opened || strip.hidden || strip.classList.contains('is-torn')) return;
    strip.classList.add('is-torn');
    strip.classList.remove('is-dragging');
    strip.style.setProperty('--peel', '1.3');
    strip.style.setProperty('--pull', pullOf(strip, 1.3).toFixed(2));
    if (still) finishTear(strip, keyboard); else setTimeout(() => finishTear(strip, keyboard), 430);
  };
  const springBack = strip => {
    strip.classList.remove('is-dragging');
    setPull(strip, 0);
  };
  const tug = strip => {
    strip.classList.remove('is-dragging');
    setPull(strip, .32);
    if (still) { setPull(strip, 0); return; }
    setTimeout(() => setPull(strip, 0), 140);
    hint.textContent = '손잡이를 잡고 끝까지 잡아당겨야 종이가 뜯겨요.';
  };
  for (const strip of strips) {
    const axis = STRIPS.find(item => item.key === strip.dataset.strip)?.axis || 'up';
    const dx = axis === 'right' ? 1 : 0, dy = axis === 'right' ? 0 : axis === 'up' ? -1 : 1;
    let start = null, pointerId = null, moved = false;
    const travel = () => {
      const {span} = sizeOf(strip);
      return axis === 'right' ? Math.max(64, Math.min(150, span * .42)) : Math.max(52, Math.min(132, span * .34));
    };
    const ratioOf = event => Math.max(0, (event.clientX - start.x) * dx + (event.clientY - start.y) * dy) / travel();
    strip.addEventListener('pointerdown', event => {
      if (strip.disabled || opened || (event.pointerType === 'mouse' && event.button !== 0)) return;
      start = {x: event.clientX, y: event.clientY};
      pointerId = event.pointerId;
      moved = false;
      strip.classList.add('is-dragging');
      try { strip.setPointerCapture(event.pointerId); } catch {}
      // 마우스·터치로 잡았을 때는 포커스 테두리를 남기지 않는다(키보드 포커스는 그대로).
      event.preventDefault();
    });
    strip.addEventListener('pointermove', event => {
      if (!start || event.pointerId !== pointerId) return;
      if (Math.abs(event.clientX - start.x) + Math.abs(event.clientY - start.y) > 5) moved = true;
      setPull(strip, ratioOf(event));
    });
    const settle = event => {
      if (!start || (event && event.pointerId !== pointerId)) return;
      const ratio = event ? ratioOf(event) : 0;
      start = null; pointerId = null;
      if (ratio >= TEAR_AT) tear(strip); else if (!moved) tug(strip); else springBack(strip);
    };
    strip.addEventListener('pointerup', settle);
    strip.addEventListener('pointercancel', () => { if (start) { start = null; pointerId = null; springBack(strip); } });
    strip.addEventListener('lostpointercapture', () => { if (start) { start = null; pointerId = null; springBack(strip); } });
    strip.addEventListener('keydown', event => {
      if (event.key !== 'Enter' && event.key !== ' ') return;
      event.preventDefault();
      tear(strip, true);
    });
    // 보조기기(스크린리더)가 만드는 click은 detail이 0이다. 그때는 바로 뜯는다.
    strip.addEventListener('click', event => { if (event.detail === 0) tear(strip, true); });
  }
  focusable()?.focus({preventScroll: true});
  return el;
}
