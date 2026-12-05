import * as C from '../core.js';
import {btn, esc} from '../shared/ui.js';
import {modal} from './modal.js';
import {icon} from './icons.js';
export function randomCouponCard(data, act) {
  const config = C.randomCouponConfig({randomCoupon: data.randomCoupon}), candidates = C.randomCouponCandidates(data.items);
  if (!config.enabled || !candidates.length) return '';
  return `<article class="economy-item village-product random-coupon-card">${icon('gift')}<h3>${esc(config.title)}</h3><p>선생님이 고른 ${candidates.length}가지 선물 중 하나가 들어 있어요.</p><strong>${config.price}포인트</strong>${btn(data.balance < config.price ? '잔액 부족' : '랜덤 쿠폰 뽑기', () => {
    const requestId = C.uid();
    modal(config.title, `<p>${config.price}포인트로 선물 하나를 뽑아요.</p><p class="muted">현재 잔액 ${esc(data.balance)}포인트 · 구매한 선물은 내 보관함에 바로 들어가요.</p>`, async () => {
      const won = await act('random', requestId, config.title, config.price);
      if (!won) throw Error('구매 결과를 확인하지 못했습니다. 다시 시도하세요.');
      openRandomCouponParcel(won);
    }, '뽑기', '', {slide: {label: `${config.price}포인트로 뽑기`}});
  }, 'village-buy', data.balance < config.price ? 'disabled' : '')}</article>`;
}
export function openRandomCouponParcel(transaction) {
  const ticket = `<span class="coupon-ticket-symbol">${icon('sparkles')}</span><span class="coupon-ticket-caption">나에게 온 작은 선물</span><h3>${esc(transaction.itemName)}</h3><p>${esc(transaction.itemCategory || '기타')} · 내 보관함에 추가했어요.</p>`;
  const el = modal('선물이 도착했어요', `<div class="coupon-reveal"><p class="coupon-wrap-hint">소포를 누르거나 포장지를 옆으로 끌어 뜯어 보세요.</p><div class="coupon-presentation"><div class="coupon-preview" aria-hidden="true">${ticket}</div><div class="coupon-parcel" aria-hidden="true"><div class="coupon-wrap-half is-left"></div><div class="coupon-wrap-half is-right"></div><span class="coupon-crease"></span><span class="coupon-seal">${icon('gold-star')}</span><span class="coupon-parcel-tag">선물이 도착했어요</span></div><div class="coupon-prize" hidden role="status" aria-live="polite">${ticket}<span class="coupon-ticket-sparkles" aria-hidden="true">✦ · ✧</span></div></div><div class="row coupon-reveal-actions"></div></div>`);
  const root = el.querySelector('.coupon-reveal'), parcel = root.querySelector('.coupon-parcel'), actions = root.querySelector('.coupon-reveal-actions');
  let opened = false, pointer = null, suppressClick = false;
  const reveal = () => {
    if (opened) return;
    opened = true; root.style.setProperty('--tear-start', pointer?.progress || 0); root.classList.add('is-revealed'); root.querySelector('.coupon-prize').hidden = false;
    root.querySelector('.coupon-wrap-hint').textContent = '반짝, 나에게 온 선물이에요!';
    actions.innerHTML = '<p class="muted">내 보관함에서 언제든 확인하고 사용할 수 있어요.</p>';
    const heading = root.querySelector('.coupon-prize h3');
    heading.tabIndex = -1; heading.focus({preventScroll: true});
  };
  actions.innerHTML = btn('포장지 뜯기', reveal, 'primary');
  actions.querySelector('button').focus({preventScroll: true});
  parcel.onclick = () => { if (!suppressClick) reveal(); suppressClick = false; };
  parcel.onpointerdown = event => {
    if (opened || event.button !== 0 || !event.isPrimary) return;
    suppressClick = false; pointer = {id: event.pointerId, x: event.clientX, y: event.clientY, progress: 0};
    parcel.setPointerCapture(event.pointerId);
  };
  parcel.onpointermove = event => {
    if (!pointer || pointer.id !== event.pointerId) return;
    pointer.progress = Math.min(1, Math.hypot(event.clientX - pointer.x, event.clientY - pointer.y) / Math.max(64, parcel.clientWidth * .28));
    root.style.setProperty('--tear-progress', window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : pointer.progress);
  };
  const finish = event => {
    if (!pointer || event.pointerId !== pointer.id) return;
    const complete = event.type === 'pointerup' && pointer.progress >= 1;
    suppressClick = event.type !== 'pointerup' || pointer.progress > .04;
    if (complete) reveal();
    pointer = null; root.style.setProperty('--tear-progress', '0');
  };
  parcel.onpointerup = finish; parcel.onpointercancel = finish; parcel.onlostpointercapture = finish;
}
