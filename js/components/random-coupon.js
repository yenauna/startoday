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
// ---- 선물 포장지 긁어서 뜯기 (canvas) ----
// 포장지는 canvas에 그리고, 문지른 자리만 destination-out으로 지운다.
// 전체 면적의 55%를 실제로 긁어야 아래 당첨 카드가 열린다(클릭 한 번으로는 열리지 않는다).
const REVEAL_RATIO = .55;
const reduceMotion = () => !!window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches;
const dpr = () => Math.min(3, window.devicePixelRatio || 1);

function paintParcel(canvas) {
  const ratio = dpr(), cssW = canvas.clientWidth || 300, cssH = canvas.clientHeight || 240;
  canvas.width = Math.max(1, Math.round(cssW * ratio));
  canvas.height = Math.max(1, Math.round(cssH * ratio));
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
  ctx.clearRect(0, 0, cssW, cssH);
  const base = ctx.createLinearGradient(0, 0, cssW, cssH);
  base.addColorStop(0, '#f7e9cd'); base.addColorStop(.45, '#eedbb7'); base.addColorStop(1, '#e2c79f');
  ctx.fillStyle = base; ctx.fillRect(0, 0, cssW, cssH);
  // 은은한 별·리본 패턴
  ctx.save(); ctx.strokeStyle = 'rgba(172,135,86,.30)'; ctx.fillStyle = 'rgba(172,135,86,.26)'; ctx.lineWidth = 1;
  const star = (x, y, r) => { ctx.beginPath(); for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4, rr = i % 2 ? r * .38 : r; ctx[i ? 'lineTo' : 'moveTo'](x + Math.cos(a) * rr, y + Math.sin(a) * rr); } ctx.closePath(); };
  for (let row = 0; row < 5; row++) for (let col = 0; col < 6; col++) {
    const x = 26 + col * (cssW - 40) / 5 + (row % 2) * 13, y = 26 + row * (cssH - 40) / 4;
    if (row % 2) { star(x, y, 5); ctx.stroke(); }
    else { ctx.beginPath(); ctx.moveTo(x - 7, y + 4); ctx.bezierCurveTo(x - 3, y - 6, x + 3, y + 8, x + 7, y - 3); ctx.stroke(); }
  }
  ctx.restore();
  // 리본 띠: 선물 포장지처럼 십자로 감싼다.
  ctx.save();
  ctx.fillStyle = 'rgba(222,166,148,.52)';
  ctx.fillRect(cssW / 2 - 17, 0, 34, cssH);
  ctx.fillStyle = 'rgba(208,148,130,.46)';
  ctx.fillRect(0, cssH / 2 - 17, cssW, 34);
  ctx.strokeStyle = 'rgba(255,247,235,.7)'; ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(cssW / 2 - 17, 0); ctx.lineTo(cssW / 2 - 17, cssH);
  ctx.moveTo(cssW / 2 + 17, 0); ctx.lineTo(cssW / 2 + 17, cssH);
  ctx.moveTo(0, cssH / 2 - 17); ctx.lineTo(cssW, cssH / 2 - 17);
  ctx.moveTo(0, cssH / 2 + 17); ctx.lineTo(cssW, cssH / 2 + 17);
  ctx.stroke();
  ctx.restore();
  // 십자 접힘선
  ctx.save();
  ctx.strokeStyle = 'rgba(148,112,64,.32)'; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(0, cssH / 2); ctx.lineTo(cssW, cssH / 2); ctx.moveTo(cssW / 2, 0); ctx.lineTo(cssW / 2, cssH); ctx.stroke();
  ctx.strokeStyle = 'rgba(255,250,236,.75)'; ctx.lineWidth = 1.5;
  ctx.beginPath(); ctx.moveTo(0, cssH / 2 + 2); ctx.lineTo(cssW, cssH / 2 + 2); ctx.moveTo(cssW / 2 + 2, 0); ctx.lineTo(cssW / 2 + 2, cssH); ctx.stroke();
  ctx.restore();
  // 봉인 스티커
  const cx = cssW / 2, cy = cssH / 2, r = 26;
  ctx.save();
  ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.fillStyle = '#f9eed7'; ctx.fill();
  ctx.strokeStyle = '#c6a772'; ctx.lineWidth = 1.5; ctx.stroke();
  ctx.beginPath(); ctx.arc(cx, cy, r - 5, 0, Math.PI * 2); ctx.strokeStyle = 'rgba(198,167,114,.55)'; ctx.stroke();
  star(cx, cy, 12); ctx.fillStyle = '#b58a45'; ctx.fill();
  ctx.restore();
  // 가장자리 결
  ctx.strokeStyle = 'rgba(255,250,236,.8)'; ctx.lineWidth = 3; ctx.strokeRect(1.5, 1.5, cssW - 3, cssH - 3);
  return ctx;
}

export function openRandomCouponParcel(transaction) {
  const ticket = `<span class="coupon-ticket-symbol">${icon('sparkles')}</span><span class="coupon-ticket-caption">나에게 온 작은 선물</span><h3>${esc(transaction.itemName)}</h3><p>${esc(transaction.itemCategory || '기타')} · 내 보관함에 추가했어요.</p>`;
  const el = modal('선물이 도착했어요', `<div class="coupon-reveal"><p class="coupon-wrap-hint">포장지 위를 손가락으로 문질러 긁어 보세요. 절반 넘게 긁으면 선물이 나타나요.</p><div class="coupon-presentation"><div class="coupon-prize" role="status" aria-live="polite" aria-hidden="true">${ticket}<span class="coupon-ticket-sparkles" aria-hidden="true">✦ · ✧</span></div><div class="coupon-parcel"><canvas class="coupon-canvas" aria-hidden="true"></canvas><span class="coupon-paper-scraps" aria-hidden="true"><i></i><i></i><i></i><i></i><i></i><i></i></span></div><p class="coupon-scratch-meter" aria-hidden="true"><i></i></p></div><div class="row coupon-reveal-actions"></div></div>`);
  const root = el.querySelector('.coupon-reveal'), parcel = root.querySelector('.coupon-parcel'), actions = root.querySelector('.coupon-reveal-actions');
  const canvas = root.querySelector('.coupon-canvas'), meter = root.querySelector('.coupon-scratch-meter i');
  let ctx = paintParcel(canvas), opened = false, scratching = false, last = null, measured = 0;
  const sampler = document.createElement('canvas');
  const measure = () => {
    if (!sampler.getContext) return 0;
    const w = 64, h = 48;
    sampler.width = w; sampler.height = h;
    const s = sampler.getContext('2d', {willReadFrequently: true});
    s.clearRect(0, 0, w, h); s.drawImage(canvas, 0, 0, w, h);
    const data = s.getImageData(0, 0, w, h).data;
    let cleared = 0;
    for (let i = 3; i < data.length; i += 4) if (data[i] < 120) cleared++;
    return cleared / (w * h);
  };
  const tickMeter = ratio => {
    meter.style.width = Math.min(100, ratio / REVEAL_RATIO * 100).toFixed(1) + '%';
    root.style.setProperty('--scratch', ratio.toFixed(3));
  };
  const reveal = () => {
    if (opened) return;
    opened = true; scratching = false;
    root.classList.add('is-revealed');
    const prize = root.querySelector('.coupon-prize');
    prize.hidden = false; prize.removeAttribute('aria-hidden');
    root.querySelector('.coupon-wrap-hint').textContent = '반짝, 나에게 온 선물이에요!';
    actions.innerHTML = '<p class="muted">내 보관함에서 언제든 확인하고 사용할 수 있어요.</p>';
    const heading = root.querySelector('.coupon-prize h3');
    heading.tabIndex = -1; heading.focus({preventScroll: true});
  };
  const check = () => {
    const ratio = measure();
    tickMeter(ratio);
    if (ratio >= REVEAL_RATIO) reveal();
  };
  // 거친 찢긴 종이 테두리 브러시: 가장자리가 들쭉날쭉한 덩어리로 지운다.
  const stamp = (x, y, radius) => {
    if (!ctx) return;
    ctx.save();
    ctx.globalCompositeOperation = 'destination-out';
    ctx.beginPath();
    const points = 10;
    for (let i = 0; i <= points; i++) {
      const a = i / points * Math.PI * 2, rr = radius * (.62 + Math.random() * .52);
      const px = x + Math.cos(a) * rr, py = y + Math.sin(a) * rr;
      if (i) ctx.lineTo(px, py); else ctx.moveTo(px, py);
    }
    ctx.closePath(); ctx.fill();
    ctx.restore();
  };
  const scratchTo = (x, y, radius = 15) => {
    if (!last) { last = {x, y}; stamp(x, y, radius); return; }
    const dx = x - last.x, dy = y - last.y, distance = Math.hypot(dx, dy), steps = Math.max(1, Math.ceil(distance / 5));
    for (let i = 1; i <= steps; i++) stamp(last.x + dx * i / steps, last.y + dy * i / steps, radius);
    last = {x, y};
  };
  actions.innerHTML = btn('포장지 뜯기', reveal, 'primary');
  actions.querySelector('button').focus({preventScroll: true});
  const position = event => { const box = canvas.getBoundingClientRect(); return {x: event.clientX - box.left, y: event.clientY - box.top}; };
  canvas.addEventListener('pointerdown', event => {
    if (opened || !event.isPrimary || (event.pointerType === 'mouse' && event.button !== 0)) return;
    scratching = true; last = null;
    try { canvas.setPointerCapture(event.pointerId); } catch {}
    const {x, y} = position(event); scratchTo(x, y);
    tickMeter(measure());
  });
  canvas.addEventListener('pointermove', event => {
    if (!scratching || opened || !event.isPrimary) return;
    const {x, y} = position(event);
    scratchTo(x, y);
    const now = performance.now();
    if (now - measured > 120) { measured = now; check(); }
  });
  const end = () => {
    if (!scratching) return;
    scratching = false; last = null;
    if (!opened) check();
  };
  canvas.addEventListener('pointerup', end);
  canvas.addEventListener('pointercancel', end);
  canvas.addEventListener('lostpointercapture', end);
  return el;
}
