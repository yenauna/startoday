import {createTearSheet,paperPoint,PAPER_WIDTH as W,PAPER_HEIGHT as H} from './coupon-tear.js';
import {createPaperRenderer} from './coupon-paper.js';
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
const ribbonKnot = `<svg viewBox="0 0 92 68" aria-hidden="true"><defs><linearGradient id="coupon-ribbon-satin" x2="0" y2="1"><stop stop-color="#8294ac"/><stop offset=".48" stop-color="#385777"/><stop offset="1" stop-color="#243e60"/></linearGradient></defs><g fill="url(#coupon-ribbon-satin)" stroke="#243e6038" stroke-width="1"><path d="M45 34C12 2 0 12 11 34c7 15 22 6 34 0Z"/><path d="M47 34C80 2 92 12 81 34c-7 15-22 6-34 0Z"/><path d="m38 35-15 26 14-3 5 7 8-28Z"/><path d="m50 36 12 29 5-8 15 2-23-26Z"/><rect x="37" y="25" width="18" height="18" rx="5"/></g><path d="M14 20q3-7 25 9M78 20q-3-7-25 9" fill="none" stroke="#b7c6d8" stroke-width="1.5" opacity=".7"/></svg>`;

export function openRandomCouponParcel(transaction) {
  const ticket = `<span class="coupon-ticket-symbol">${icon('sparkles')}</span><h3>${esc(transaction.itemName)}</h3><p>${esc(transaction.itemCategory || '기타')} · 내 보관함에 추가했어요.</p>`;
  const el = modal('선물이 도착했어요', `<div class="coupon-reveal" data-unwrapping="ribbon"><p class="coupon-wrap-hint" id="coupon-tear-hint">매듭을 톡 누르거나 당겨 리본을 풀어 주세요.</p><div class="coupon-presentation"><div class="coupon-parcel"><div class="coupon-prize" aria-hidden="true">${ticket}<span class="coupon-ticket-sparkles" aria-hidden="true">✦ · ✧</span></div><canvas class="coupon-paper-surface" aria-hidden="true"></canvas><div class="coupon-tear-surface" role="group" tabindex="-1" aria-label="선물 포장지" aria-describedby="coupon-tear-hint coupon-keyboard-help"><span class="coupon-tear-cursor" aria-hidden="true"></span></div><canvas class="coupon-paper-flap" aria-hidden="true"></canvas><canvas class="coupon-remnant is-left" aria-hidden="true"></canvas><canvas class="coupon-remnant is-right" aria-hidden="true"></canvas><div class="coupon-ribbon-wrap"><span class="coupon-cross-ribbon" aria-hidden="true"></span><span class="coupon-parcel-tag" aria-hidden="true">선물이 도착했어요</span><span class="coupon-ribbon-bow" aria-hidden="true">${ribbonKnot}</span><button type="button" class="coupon-ribbon-knot" aria-label="리본 풀기"></button></div></div></div><p class="coupon-keyboard-help" id="coupon-keyboard-help">키보드: 리본을 푼 뒤 포장지에서 화살표 키로 찢어 보세요.</p><p class="coupon-live" role="status" aria-live="polite"></p><div class="row coupon-reveal-actions"></div></div>`);
  const root=el.querySelector('.coupon-reveal'),parcel=root.querySelector('.coupon-parcel'),surface=root.querySelector('.coupon-tear-surface'),ribbon=root.querySelector('.coupon-ribbon-knot'),ribbonWrap=root.querySelector('.coupon-ribbon-wrap'),flap=root.querySelector('.coupon-paper-flap'),prize=root.querySelector('.coupon-prize'),hint=root.querySelector('.coupon-wrap-hint'),live=root.querySelector('.coupon-live');
  root.dataset.tornArea='0';
  const sheet=createTearSheet(),renderer=createPaperRenderer(root.querySelector('.coupon-paper-surface'),flap,[...root.querySelectorAll('.coupon-remnant')]);
  if(!renderer)root.classList.add('is-canvas-unavailable');
  let state='ribbon',pointer=null,frame=0,flapTimer=0,disposed=false,announced=0,keyboard=paperPoint(W/2,H/2);
  const reduce=()=>window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const cursor=()=>{surface.style.setProperty('--cursor-x',keyboard.x/W*100+'%');surface.style.setProperty('--cursor-y',keyboard.y/H*100+'%');};cursor();
  const paint=()=>{frame=0;if(!disposed)renderer?.draw(sheet.cuts);};
  const requestPaint=()=>{if(!frame)frame=requestAnimationFrame(paint);};
  function reveal() {
    if(state==='revealed'||disposed)return;
    if(frame){cancelAnimationFrame(frame);frame=0;}renderer?.draw(sheet.cuts);renderer?.scatter();
    state='revealed';pointer=null;root.dataset.unwrapping=state;root.classList.add('is-revealed');surface.tabIndex=-1;surface.style.pointerEvents='none';flap.classList.remove('is-lifted','is-releasing');
    prize.removeAttribute('aria-hidden');hint.textContent='반짝, 나에게 온 선물이에요!';
    root.querySelector('.coupon-reveal-actions').innerHTML='<p class="muted">내 보관함에서 언제든 확인하고 사용할 수 있어요.</p>';
    root.querySelector('.coupon-keyboard-help').hidden=true;live.textContent='선물은 '+transaction.itemName+'입니다.';
    const heading=prize.querySelector('h3');heading.tabIndex=-1;heading.focus({preventScroll:true});
  }
  function untie() {
    if(state!=='ribbon')return;
    state='paper';root.dataset.unwrapping=state;pointer=null;ribbon.disabled=true;ribbon.tabIndex=-1;ribbonWrap.setAttribute('aria-hidden','true');surface.tabIndex=0;
    hint.textContent='종이의 아무 곳이나 잡고, 원하는 방향으로 찢어 보세요.';live.textContent='리본을 풀었어요. 이제 포장지를 찢을 수 있어요.';surface.focus({preventScroll:true});
    // 그림을 그릴 수 없는 환경에서도 키보드 동작과 이미 지급된 선물은 이용할 수 있다.
    if(!renderer)root.classList.add('is-canvas-unavailable');
  }
  ribbon.onclick=untie;
  ribbon.onpointerdown=e=>{if(e.button!==0||!e.isPrimary||state!=='ribbon')return;pointer={mode:'ribbon',id:e.pointerId,x:e.clientX,y:e.clientY};ribbon.setPointerCapture(e.pointerId);};
  ribbon.onpointermove=e=>{if(pointer?.mode!=='ribbon'||pointer.id!==e.pointerId)return;const dy=e.clientY-pointer.y;ribbonWrap.style.setProperty('--ribbon-pull',Math.max(-8,Math.min(38,dy))+'px');};
  ribbon.onpointerup=e=>{if(pointer?.mode!=='ribbon'||pointer.id!==e.pointerId)return;const distance=Math.hypot(e.clientX-pointer.x,e.clientY-pointer.y);pointer=null;if(distance>14)untie();else ribbonWrap.style.removeProperty('--ribbon-pull');};
  const cancelRibbon=()=>{if(pointer?.mode==='ribbon'){pointer=null;ribbonWrap.style.removeProperty('--ribbon-pull');}};
  ribbon.onpointercancel=cancelRibbon;ribbon.onlostpointercapture=cancelRibbon;
  function tear(from,to,showFlap) {
    const result=sheet.tear(from,to);if(!result)return;
    root.dataset.tornArea=sheet.coverage.toFixed(4);requestPaint();
    if(showFlap&&!reduce()&&renderer){
      clearTimeout(flapTimer);renderer.fold(result.polygon);flap.classList.remove('is-releasing');flap.classList.add('is-lifted');
      const dx=to.x-from.x,dy=to.y-from.y;
      flap.style.transformOrigin=to.x/W*100+'% '+to.y/H*100+'%';
      flap.style.setProperty('--flap-x',Math.max(-28,Math.min(28,dx*.55))+'px');flap.style.setProperty('--flap-y',Math.max(-28,Math.min(28,dy*.55))+'px');
      flap.style.setProperty('--flap-rx',Math.max(-35,Math.min(35,-dy))+'deg');flap.style.setProperty('--flap-ry',Math.max(-35,Math.min(35,dx))+'deg');
    }
    const milestone=Math.floor(sheet.coverage*4);
    if(milestone>announced){announced=milestone;live.textContent=milestone<2?'종이가 조금씩 벗겨지고 있어요.':'선물이 보이기 시작했어요. 조금 더 찢어 보세요.';}
    if(sheet.complete)reveal();
  }
  const at=(e,rect)=>paperPoint((e.clientX-rect.left)/rect.width*W,(e.clientY-rect.top)/rect.height*H);
  surface.onpointerdown=e=>{
    if(state!=='paper'||pointer||e.button!==0||!e.isPrimary)return;
    const rect=surface.getBoundingClientRect(),point=at(e,rect);
    pointer={mode:'paper',id:e.pointerId,rect,start:point,last:point,started:false};surface.setPointerCapture(e.pointerId);surface.focus({preventScroll:true});e.preventDefault();
  };
  surface.onpointermove=e=>{
    if(pointer?.mode!=='paper'||pointer.id!==e.pointerId||state!=='paper')return;
    const samples=e.getCoalescedEvents?.()||[];
    for(const sample of samples.length?samples:[e]){
      if(!pointer)break;const point=at(sample,pointer.rect);
      if(!pointer.started&&Math.hypot(point.x-pointer.start.x,point.y-pointer.start.y)<8)continue;
      if(Math.hypot(point.x-pointer.last.x,point.y-pointer.last.y)<3)continue;
      pointer.started=true;const from=pointer.last;pointer.last=point;keyboard=point;cursor();tear(from,point,true);
    }
  };
  function release(e) {
    if(pointer?.mode!=='paper'||pointer.id!==e.pointerId)return;
    pointer=null;flap.classList.remove('is-lifted');
    if(!reduce()){flap.classList.add('is-releasing');clearTimeout(flapTimer);flapTimer=setTimeout(()=>flap.classList.remove('is-releasing'),300);}
  }
  surface.onpointerup=release;surface.onpointercancel=release;surface.onlostpointercapture=release;
  surface.onkeydown=e=>{
    if(state!=='paper'||e.altKey||e.ctrlKey||e.metaKey)return;
    const moves={ArrowLeft:[-34,0],ArrowRight:[34,0],ArrowUp:[0,-34],ArrowDown:[0,34]};
    if(e.key==='Home'){e.preventDefault();keyboard=paperPoint(W/2,H/2);cursor();return;}
    const delta=moves[e.key];if(!delta)return;e.preventDefault();const next=paperPoint(keyboard.x+delta[0],keyboard.y+delta[1]);tear(keyboard,next,false);keyboard=next;cursor();
  };
  const resize=()=>{pointer=null;flap.classList.remove('is-lifted','is-releasing');};
  const cleanup=()=>{if(disposed)return;disposed=true;pointer=null;cancelAnimationFrame(frame);clearTimeout(flapTimer);observer.disconnect();el.removeEventListener('close',cleanup);window.removeEventListener('resize',resize);};
  const observer=new MutationObserver(()=>{if(!root.isConnected)cleanup();});observer.observe(el,{childList:true});el.addEventListener('close',cleanup,{once:true});window.addEventListener('resize',resize);
  ribbon.focus({preventScroll:true});return el;
}
