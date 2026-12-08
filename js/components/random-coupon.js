import {createTearSheet,createPeelGesture,paperPoint,PAPER_WIDTH as W,PAPER_HEIGHT as H} from './coupon-tear.js';
import * as C from '../core.js';
import {btn, esc} from '../shared/ui.js';
import {modal} from './modal.js';
import {icon} from './icons.js';
import {couponPrizeTicket} from './coupon-ticket.js';
import {openCapsuleCoupon} from './capsule-coupon.js';
export function randomCouponCard(data, act) {
  const config = C.randomCouponConfig({randomCoupon: data.randomCoupon}), candidates = C.randomCouponCandidates(data.items);
  if (!config.enabled || !candidates.length) return '';
  return `<article class="economy-item village-product random-coupon-card">${icon('gift')}<h3>${esc(config.title)}</h3><p>선생님이 고른 ${candidates.length}가지 선물 중 하나가 들어 있어요.</p><strong>${esc(C.formatPoints(config.price,data))}</strong>${btn(data.balance < config.price ? '잔액 부족' : '랜덤 쿠폰 구매하기', () => {
    const requestId = C.uid();
    modal(config.title, `<p>${esc(C.formatPoints(config.price,data))}로 선물 하나를 구매해요.</p><p class="muted">현재 잔액 ${esc(C.formatPoints(esc(data.balance),data))} · 구매한 선물은 내 보관함에 바로 들어가요.</p>`, async () => {
      const won = await act('random', requestId, config.title, config.price);
      if (!won) throw Error('구매 결과를 확인하지 못했습니다. 다시 시도하세요.');
      openRandomCouponReveal(won,config.openingMode);
    }, '구매', '', {slide: {label: `${esc(C.formatPoints(config.price,data))}로 구매하기`}});
  }, 'village-buy', data.balance < config.price ? 'disabled' : '')}</article>`;
}
export function openRandomCouponReveal(transaction,openingMode='box') {
 return openingMode==='capsule'?openCapsuleCoupon(transaction):openRandomCouponParcel(transaction);
}
export function openRandomCouponParcel(transaction) {
 const ticket=couponPrizeTicket(transaction);
 const el=modal('선물이 도착했어요',`<div class="coupon-reveal" data-unwrapping="loading" data-renderer="loading" data-torn-area="0" data-pieces="0" aria-busy="true"><p class="coupon-wrap-hint" id="coupon-tear-hint">선물 포장을 준비하고 있어요.</p><div class="coupon-presentation"><div class="coupon-parcel"><div class="coupon-tear-surface" role="group" tabindex="-1" aria-label="선물 포장지" aria-describedby="coupon-tear-hint coupon-keyboard-help"><span class="coupon-tear-cursor" aria-hidden="true"></span></div><button type="button" class="coupon-ribbon-knot ui-icon-button" aria-label="리본 풀기" title="리본 풀기" disabled></button></div></div><div class="coupon-prize" hidden aria-hidden="true">${ticket}</div><p class="coupon-keyboard-help" id="coupon-keyboard-help">방향키: 위치 이동 · Enter/Space: 잡기/놓기<br>잡은 뒤 방향키로 젖히기 · Esc: 조각 돌려놓기</p><p class="coupon-live" role="status" aria-live="polite"></p><div class="row coupon-reveal-actions"></div></div>`);
 const root=el.querySelector('.coupon-reveal'),host=root.querySelector('.coupon-parcel'),surface=root.querySelector('.coupon-tear-surface'),ribbon=root.querySelector('.coupon-ribbon-knot'),prize=root.querySelector('.coupon-prize'),hint=root.querySelector('.coupon-wrap-hint'),live=root.querySelector('.coupon-live'),help=root.querySelector('.coupon-keyboard-help');
 const sheet=createTearSheet(),motion=window.matchMedia('(prefers-reduced-motion: reduce)');
 let state='loading',scene=null,pointer=null,grip=null,preview=null,frame=0,disposed=false,keyboard=paperPoint(W/2,H/2);
 const loadingTimer=setTimeout(()=>{if(state==='loading')fallback();},10000);
 function projected({knot,project,projectCard}) {
  const locate=state==='revealed'?projectCard:project,corners=[[0,0],[W,0],[0,H],[W,H]].map(([x,y])=>locate(x,y)),xs=corners.map(p=>p.x),ys=corners.map(p=>p.y),left=Math.min(...xs),top=Math.min(...ys),width=Math.max(...xs)-left,height=Math.max(...ys)-top;
  Object.assign(surface.style,{left:left+'px',top:top+'px',width:width+'px',height:height+'px'});
  const p=locate(keyboard.x,keyboard.y);surface.style.setProperty('--cursor-x',(p.x-left)/width*100+'%');surface.style.setProperty('--cursor-y',(p.y-top)/height*100+'%');
  ribbon.style.left=knot.x+'px';ribbon.style.top=knot.y+'px';
 }
 function requestPaint(){if(!frame)frame=requestAnimationFrame(()=>{frame=0;if(!disposed&&scene)scene.update(sheet.cuts,preview?.polygon,preview?{...preview,origin:grip.origin}:null);});}
 function clearPreview(){preview=null;grip=null;if(frame){cancelAnimationFrame(frame);frame=0;}root.classList.remove('is-peeling');root.dataset.peelProgress='0';scene?.update(sheet.cuts);}
 function cancelPeel(){pointer=null;clearPreview();}
 function showPrize(){
  state='revealed';pointer=null;root.dataset.unwrapping=state;root.classList.add('is-revealed');root.removeAttribute('aria-busy');prize.hidden=false;prize.removeAttribute('aria-hidden');ribbon.hidden=true;
  hint.textContent='반짝, 나에게 온 선물이에요!';live.textContent='선물은 '+transaction.itemName+'입니다.';
  root.querySelector('.coupon-reveal-actions').innerHTML='<p class="muted">내 보관함에서 언제든 확인하고 사용할 수 있어요.</p>';
  const heading=prize.querySelector('h3');heading.tabIndex=-1;heading.focus({preventScroll:true});
 }
 function fallback(){
  if(disposed||!root.isConnected)return;clearTimeout(loadingTimer);scene?.dispose();scene=null;root.dataset.renderer='fallback';root.classList.remove('is-webgl');root.classList.add('is-webgl-fallback');host.hidden=true;help.hidden=true;cancelPeel();showPrize();
 }
 function reveal(){if(state==='revealed'||disposed)return;clearPreview();scene?.reveal(sheet.cuts);showPrize();surface.tabIndex=0;surface.setAttribute('aria-label','선물 카드 기울여 보기');help.textContent='마우스·손가락을 움직이거나 방향키로 카드의 빛을 확인해 보세요.';help.hidden=motion.matches;}
 function finishPeel(){
  if(!grip?.canTear){cancelPeel();return;}
  const polygon=grip.polygon,pose={...preview,origin:grip.origin},prior=[...sheet.cuts],result=sheet.commit(polygon);clearPreview();pointer=null;
  if(!result?.added)return;scene?.detach(prior,polygon,pose,sheet.cuts.length-1);root.dataset.tornArea=sheet.coverage.toFixed(4);root.dataset.pieces=String(sheet.cuts.length);live.textContent='큰 종이 조각을 뜯었어요. 남아 있는 종이를 잡아 보세요.';if(sheet.complete)reveal();
 }
 function updateGrip(point){if(!grip)return;preview=grip.move(point);root.dataset.peelProgress=preview.progress.toFixed(3);if(preview.polygon){root.classList.add('is-peeling');requestPaint();}}
 function beginGrip(point){if(state!=='paper'||!sheet.hasPaper(point))return false;clearPreview();grip=createPeelGesture(point,scene.pixelsPerUnit());return true;}
 function paperReady(){if(disposed||state!=='untying')return;state='paper';root.dataset.unwrapping=state;ribbon.hidden=true;surface.removeAttribute('aria-busy');surface.tabIndex=0;hint.textContent='종이를 잡아 크게 젖혀 보세요. 충분히 당긴 뒤 놓으면 한 조각이 뜯겨요.';live.textContent='리본을 풀었어요. 이제 큰 종이 조각을 뜯을 수 있어요.';surface.focus({preventScroll:true});}
 function untie(){if(state!=='ribbon')return;state='untying';root.dataset.unwrapping=state;pointer=null;ribbon.disabled=true;ribbon.tabIndex=-1;surface.setAttribute('aria-busy','true');surface.focus({preventScroll:true});scene.untie(paperReady);}
 ribbon.onclick=untie;
 ribbon.onpointerdown=e=>{if(e.button!==0||!e.isPrimary||state!=='ribbon')return;pointer={mode:'ribbon',id:e.pointerId,x:e.clientX,y:e.clientY};ribbon.setPointerCapture(e.pointerId);};
 ribbon.onpointerup=e=>{if(pointer?.mode==='ribbon'&&pointer.id===e.pointerId){const distance=Math.hypot(e.clientX-pointer.x,e.clientY-pointer.y);pointer=null;if(distance>14)untie();}};
 ribbon.onpointercancel=ribbon.onlostpointercapture=()=>{if(pointer?.mode==='ribbon')pointer=null;};
 host.onpointermove=e=>{if(!pointer)scene?.tilt(e.clientX,e.clientY);};host.onpointerleave=()=>{if(!pointer)scene?.resetTilt();};
 surface.onpointerdown=e=>{
  if(!scene||pointer||e.button!==0||!e.isPrimary)return;
  if(state==='revealed'){pointer={mode:'tilt',id:e.pointerId};surface.setPointerCapture(e.pointerId);e.preventDefault();return;}
  if(state!=='paper')return;const point=scene.pick(e.clientX,e.clientY);surface.focus({preventScroll:true});if(!point||!beginGrip(point))return;
  pointer={mode:'paper',id:e.pointerId};keyboard=paperPoint(point.x,point.y);surface.setPointerCapture(e.pointerId);e.preventDefault();
 };
 surface.onpointermove=e=>{if(pointer?.id!==e.pointerId)return;if(pointer.mode==='tilt'){scene?.tilt(e.clientX,e.clientY);return;}if(pointer.mode==='paper'&&state==='paper'){const point=scene.pick(e.clientX,e.clientY,{outside:true});if(point)updateGrip(point);}};
 const release=e=>{if(pointer?.id!==e.pointerId)return;const mode=pointer.mode;pointer=null;if(mode==='paper'){if(e.type==='pointerup')finishPeel();else cancelPeel();}else scene?.resetTilt();};surface.onpointerup=release;surface.onpointercancel=release;surface.onlostpointercapture=release;
 surface.onkeydown=e=>{
  if(!scene||e.altKey||e.ctrlKey||e.metaKey)return;
  if(state==='revealed'){const d={ArrowLeft:[.2,.5],ArrowRight:[.8,.5],ArrowUp:[.5,.2],ArrowDown:[.5,.8]}[e.key];if(d){e.preventDefault();const r=host.getBoundingClientRect();scene.tilt(r.left+r.width*d[0],r.top+r.height*d[1]);}return;}
  if(state!=='paper')return;
  if(e.key==='Escape'&&grip){e.preventDefault();e.stopPropagation();cancelPeel();return;}
  if(e.key==='Home'){e.preventDefault();cancelPeel();keyboard=paperPoint(W/2,H/2);scene.update(sheet.cuts);return;}
  if(e.key==='Enter'||e.key===' '){e.preventDefault();if(e.repeat)return;if(grip)finishPeel();else beginGrip(keyboard);return;}
  const delta={ArrowLeft:[-34,0],ArrowRight:[34,0],ArrowUp:[0,-34],ArrowDown:[0,34]}[e.key];if(!delta)return;e.preventDefault();
  keyboard=grip?{x:keyboard.x+delta[0],y:keyboard.y+delta[1]}:paperPoint(keyboard.x+delta[0],keyboard.y+delta[1]);if(grip)updateGrip(keyboard);else scene.update(sheet.cuts);
 };
 const resize=()=>{pointer=null;cancelPeel();},motionChanged=()=>{cancelPeel();scene?.setReduced(motion.matches);if(state==='revealed')help.hidden=motion.matches;};
 function closed(){if(!el.open||!root.isConnected)cleanup();}
 function cleanup(){if(disposed)return;disposed=true;pointer=null;cancelAnimationFrame(frame);clearTimeout(loadingTimer);scene?.dispose();scene=null;observer.disconnect();el.removeEventListener('close',closed);window.removeEventListener('resize',resize);window.removeEventListener('blur',resize);motion.removeEventListener('change',motionChanged);}
 const observer=new MutationObserver(()=>{if(!root.isConnected)cleanup();});observer.observe(el,{childList:true});el.addEventListener('close',closed);window.addEventListener('resize',resize);window.addEventListener('blur',resize);motion.addEventListener('change',motionChanged);
 import('./coupon-scene.js').then(({createCouponScene})=>{
  if(disposed||!root.isConnected||state!=='loading')return;
  scene=createCouponScene(host,transaction,{reduced:motion.matches,onContextLost:fallback,onProject:projected});clearTimeout(loadingTimer);if(!scene){fallback();return;}
  root.dataset.renderer='webgl';root.classList.add('is-webgl');root.removeAttribute('aria-busy');state='ribbon';root.dataset.unwrapping=state;hint.textContent='매듭을 톡 누르거나 당겨 리본을 풀어 주세요.';ribbon.disabled=false;ribbon.focus({preventScroll:true});
 }).catch(()=>fallback());
 return el;
}
