import {createTearSheet,createPeelGesture,paperPoint,PAPER_WIDTH as W,PAPER_HEIGHT as H} from './coupon-tear.js';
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
const ribbonKnot = `<svg viewBox="0 0 92 68" aria-hidden="true"><defs><linearGradient id="coupon-ribbon-satin" x2="0" y2="1"><stop stop-color="#8294ac"/><stop offset=".48" stop-color="#385777"/><stop offset="1" stop-color="#243e60"/></linearGradient></defs><g fill="url(#coupon-ribbon-satin)" stroke="#243e6038" stroke-width="1"><path class="coupon-knot-loop is-left" d="M45 34C12 2 0 12 11 34c7 15 22 6 34 0Z"/><path class="coupon-knot-loop is-right" d="M47 34C80 2 92 12 81 34c-7 15-22 6-34 0Z"/><path class="coupon-knot-tail is-left" d="m38 35-15 26 14-3 5 7 8-28Z"/><path class="coupon-knot-tail is-right" d="m50 36 12 29 5-8 15 2-23-26Z"/><rect class="coupon-knot-center" x="37" y="25" width="18" height="18" rx="5"/></g><path d="M14 20q3-7 25 9M78 20q-3-7-25 9" fill="none" stroke="#b7c6d8" stroke-width="1.5" opacity=".7"/></svg>`;

export function openRandomCouponParcel(transaction) {
 const ticket=`<span class="coupon-ticket-symbol">${icon('sparkles')}</span><h3>${esc(transaction.itemName)}</h3><p>${esc(transaction.itemCategory||'기타')} · 내 보관함에 추가했어요.</p>`;
 const arms=['left','right','top','bottom'].map(side=>`<i class="coupon-ribbon-arm is-${side}"></i>`).join('');
 const el=modal('선물이 도착했어요',`<div class="coupon-reveal" data-unwrapping="ribbon" data-torn-area="0" data-pieces="0"><p class="coupon-wrap-hint" id="coupon-tear-hint">매듭을 톡 누르거나 당겨 리본을 풀어 주세요.</p><div class="coupon-presentation"><div class="coupon-parcel"><div class="coupon-prize" aria-hidden="true">${ticket}<span class="coupon-ticket-sparkles" aria-hidden="true">✦ · ✧</span></div><canvas class="coupon-paper-surface" aria-hidden="true"></canvas><div class="coupon-tear-surface" role="group" tabindex="-1" aria-label="선물 포장지" aria-describedby="coupon-tear-hint coupon-keyboard-help"><span class="coupon-tear-cursor" aria-hidden="true"></span></div><canvas class="coupon-paper-flap" aria-hidden="true"></canvas><div class="coupon-ribbon-wrap"><span class="coupon-cross-ribbon" aria-hidden="true">${arms}</span><span class="coupon-parcel-tag" aria-hidden="true">선물이 도착했어요</span><span class="coupon-ribbon-bow" aria-hidden="true">${ribbonKnot}</span><button type="button" class="coupon-ribbon-knot" aria-label="리본 풀기"></button></div></div><div class="coupon-scattered-paper" aria-hidden="true"></div></div><p class="coupon-keyboard-help" id="coupon-keyboard-help">방향키: 위치 이동 · Enter/Space: 잡기/놓기<br>잡은 뒤 방향키로 젖히기 · Esc: 조각 돌려놓기</p><p class="coupon-live" role="status" aria-live="polite"></p><div class="row coupon-reveal-actions"></div></div>`);
 const root=el.querySelector('.coupon-reveal'),stage=root.querySelector('.coupon-presentation'),parcel=root.querySelector('.coupon-parcel'),surface=root.querySelector('.coupon-tear-surface'),ribbon=root.querySelector('.coupon-ribbon-knot'),ribbonWrap=root.querySelector('.coupon-ribbon-wrap'),flap=root.querySelector('.coupon-paper-flap'),prize=root.querySelector('.coupon-prize'),hint=root.querySelector('.coupon-wrap-hint'),live=root.querySelector('.coupon-live'),scraps=root.querySelector('.coupon-scattered-paper');
 const sheet=createTearSheet(),renderer=createPaperRenderer(root.querySelector('.coupon-paper-surface'),flap),motion=window.matchMedia('(prefers-reduced-motion: reduce)');
 if(!renderer)root.classList.add('is-canvas-unavailable');
 let state='ribbon',pointer=null,grip=null,preview=null,frame=0,returnTimer=0,ribbonTimer=0,disposed=false,returning=false,keyboard=paperPoint(W/2,H/2);
 const cursor=()=>{const point=paperPoint(keyboard.x,keyboard.y);surface.style.setProperty('--cursor-x',point.x/W*100+'%');surface.style.setProperty('--cursor-y',point.y/H*100+'%');};cursor();
 function paint(){
  frame=0;if(disposed)return;
  const shown=preview&&!motion.matches?preview:null;renderer?.draw(sheet.cuts,shown?.polygon);
  if(shown?.polygon){renderer?.lift(shown.polygon,sheet.cuts,shown.progress);flap.classList.add('is-lifted');
   const length=Math.max(1,Math.hypot(shown.dx,shown.dy)),scale=surface.getBoundingClientRect().width/W;
   flap.style.transformOrigin=paperPoint(grip.origin.x-shown.dx/length*45,grip.origin.y-shown.dy/length*45).x/W*100+'% '+paperPoint(grip.origin.x-shown.dx/length*45,grip.origin.y-shown.dy/length*45).y/H*100+'%';
   flap.style.setProperty('--flap-x',shown.dx*scale*.48+'px');flap.style.setProperty('--flap-y',shown.dy*scale*.48+'px');flap.style.setProperty('--flap-rx',-shown.dy/length*shown.progress*58+'deg');flap.style.setProperty('--flap-ry',shown.dx/length*shown.progress*58+'deg');
  }
 }
 const requestPaint=()=>{if(!frame)frame=requestAnimationFrame(paint);};
 function clearPreview(){clearTimeout(returnTimer);returning=false;preview=null;grip=null;if(frame){cancelAnimationFrame(frame);frame=0;}root.classList.remove('is-peeling','is-peel-returning');root.dataset.peelProgress='0';flap.classList.remove('is-lifted');flap.style.transition='';renderer?.draw(sheet.cuts);}
 function cancelPeel(immediate=false){
  pointer=null;if(!grip&&!returning)return;
  if(immediate||motion.matches||!preview?.polygon){clearPreview();return;}
  if(frame){cancelAnimationFrame(frame);frame=0;}returning=true;root.classList.add('is-peel-returning');flap.style.transition='transform 220ms cubic-bezier(.2,1.2,.4,1)';flap.style.setProperty('--flap-x','0px');flap.style.setProperty('--flap-y','0px');flap.style.setProperty('--flap-rx','0deg');flap.style.setProperty('--flap-ry','0deg');renderer?.lift(grip.polygon,sheet.cuts,0);returnTimer=setTimeout(clearPreview,230);
 }
 function scatter(part,remnant=false){
  if(!part)return;
  const {node,bounds}=part,index=scraps.children.length,scene=stage.getBoundingClientRect(),paper=parcel.getBoundingClientRect();
  const side=index%3,width=Math.min(88,side===2?scene.width*.25:Math.max(40,(scene.width-paper.width)/2+4)),height=Math.min(100,width*bounds.h/bounds.w);
  let x=side===0?0:side===1?scene.width-width:scene.width*(.18+(index%2)*.4),y=side===2?scene.height-height:scene.height*(.12+Math.floor(index/3)*.22);
  x=Math.max(0,Math.min(scene.width-width,x));y=Math.max(0,Math.min(scene.height-height,y));
  const angle=side===0?-22-index*3:side===1?19+index*3:-12+index*5,skew=index%2?-13:11;
  node.classList.toggle('is-remnant',remnant);node.style.width=width+'px';node.style.height=height+'px';
  const end=`translate(${x}px,${y}px) rotate(${angle}deg) skewX(${skew}deg) scale(.88)`;node.style.transform=end;scraps.append(node);
  if(!motion.matches&&node.animate){const startX=paper.x-scene.x+(bounds.x+bounds.w/2)/W*paper.width-width/2,startY=paper.y-scene.y+(bounds.y+bounds.h/2)/H*paper.height-height/2;node.animate([{transform:`translate(${startX}px,${startY}px) scale(${bounds.w/W*paper.width/width}) rotate(0deg)`},{transform:end}],{duration:430,easing:'cubic-bezier(.16,1,.3,1)'});}
 }
 function reveal(){
  if(state==='revealed'||disposed)return;
  clearPreview();for(const part of renderer?.remnants(sheet.cuts)||[])scatter(part,true);
  state='revealed';pointer=null;root.dataset.unwrapping=state;root.classList.add('is-revealed');surface.tabIndex=-1;surface.style.pointerEvents='none';prize.removeAttribute('aria-hidden');hint.textContent='반짝, 나에게 온 선물이에요!';root.querySelector('.coupon-reveal-actions').innerHTML='<p class="muted">내 보관함에서 언제든 확인하고 사용할 수 있어요.</p>';root.querySelector('.coupon-keyboard-help').hidden=true;live.textContent='선물은 '+transaction.itemName+'입니다.';const heading=prize.querySelector('h3');heading.tabIndex=-1;heading.focus({preventScroll:true});
 }
 function finishPeel(){
  if(!grip?.canTear){cancelPeel();return;}
  const piece=grip.polygon,prior=[...sheet.cuts],result=sheet.commit(piece);clearPreview();pointer=null;
  if(!result?.added)return;
  scatter(renderer?.scrap(piece,prior,sheet.cuts.length%2?.62:.28));root.dataset.tornArea=sheet.coverage.toFixed(4);root.dataset.pieces=String(sheet.cuts.length);live.textContent='큰 종이 조각을 뜯었어요. 남아 있는 종이를 잡아 보세요.';if(sheet.complete)reveal();
 }
 function updateGrip(point){if(!grip)return;preview=grip.move(point);root.dataset.peelProgress=preview.progress.toFixed(3);if(preview.polygon){root.classList.add('is-peeling');requestPaint();}if(grip.distance>=150)finishPeel();}
 function beginGrip(point){if(returning||state!=='paper'||!sheet.hasPaper(point))return false;clearPreview();const rect=surface.getBoundingClientRect();grip=createPeelGesture(point,rect.width/W);return true;}
 function paperReady(){if(disposed)return;clearTimeout(ribbonTimer);state='paper';root.dataset.unwrapping=state;surface.removeAttribute('aria-busy');surface.tabIndex=0;hint.textContent='종이를 잡아 크게 젖혀 보세요. 충분히 당긴 뒤 놓으면 한 조각이 뜯겨요.';live.textContent='리본을 풀었어요. 이제 큰 종이 조각을 뜯을 수 있어요.';surface.focus({preventScroll:true});}
 function untie(){if(state!=='ribbon')return;state='untying';root.dataset.unwrapping=state;pointer=null;ribbon.disabled=true;ribbon.tabIndex=-1;ribbonWrap.setAttribute('aria-hidden','true');surface.setAttribute('aria-busy','true');surface.focus({preventScroll:true});if(motion.matches)paperReady();else ribbonTimer=setTimeout(paperReady,400);}
 ribbon.onclick=untie;
 ribbon.onpointerdown=e=>{if(e.button!==0||!e.isPrimary||state!=='ribbon')return;pointer={mode:'ribbon',id:e.pointerId,x:e.clientX,y:e.clientY};ribbon.setPointerCapture(e.pointerId);};
 ribbon.onpointermove=e=>{if(pointer?.mode!=='ribbon'||pointer.id!==e.pointerId)return;ribbonWrap.style.setProperty('--knot-tug-x',Math.max(-8,Math.min(8,(e.clientX-pointer.x)*.18))+'px');ribbonWrap.style.setProperty('--knot-tug-y',Math.max(-8,Math.min(8,(e.clientY-pointer.y)*.18))+'px');};
 ribbon.onpointerup=e=>{if(pointer?.mode!=='ribbon'||pointer.id!==e.pointerId)return;const distance=Math.hypot(e.clientX-pointer.x,e.clientY-pointer.y);pointer=null;if(distance>14)untie();else{ribbonWrap.style.removeProperty('--knot-tug-x');ribbonWrap.style.removeProperty('--knot-tug-y');}};
 const cancelRibbon=()=>{if(pointer?.mode==='ribbon'){pointer=null;ribbonWrap.style.removeProperty('--knot-tug-x');ribbonWrap.style.removeProperty('--knot-tug-y');}};ribbon.onpointercancel=cancelRibbon;ribbon.onlostpointercapture=cancelRibbon;
 const at=(e,rect)=>({x:(e.clientX-rect.left)/rect.width*W,y:(e.clientY-rect.top)/rect.height*H});
 surface.onpointerdown=e=>{if(state!=='paper'||pointer||returning||e.button!==0||!e.isPrimary)return;const rect=surface.getBoundingClientRect(),point=paperPoint(at(e,rect).x,at(e,rect).y);surface.focus({preventScroll:true});if(!beginGrip(point))return;pointer={mode:'paper',id:e.pointerId,rect};keyboard=point;cursor();surface.setPointerCapture(e.pointerId);e.preventDefault();};
 surface.onpointermove=e=>{if(pointer?.mode!=='paper'||pointer.id!==e.pointerId||state!=='paper')return;updateGrip(at(e,pointer.rect));};
 const release=e=>{if(pointer?.mode!=='paper'||pointer.id!==e.pointerId)return;pointer=null;if(e.type==='pointerup')finishPeel();else cancelPeel();};surface.onpointerup=release;surface.onpointercancel=release;surface.onlostpointercapture=release;
 surface.onkeydown=e=>{
  if(state!=='paper'||e.altKey||e.ctrlKey||e.metaKey)return;
  if(e.key==='Escape'&&grip){e.preventDefault();e.stopPropagation();cancelPeel();return;}
  if(e.key==='Home'){e.preventDefault();cancelPeel(true);keyboard=paperPoint(W/2,H/2);cursor();return;}
  if(e.key==='Enter'||e.key===' '){e.preventDefault();if(e.repeat)return;if(grip)finishPeel();else beginGrip(keyboard);return;}
  const delta={ArrowLeft:[-34,0],ArrowRight:[34,0],ArrowUp:[0,-34],ArrowDown:[0,34]}[e.key];if(!delta)return;e.preventDefault();if(returning)return;
  keyboard=grip?{x:Math.max(-W,Math.min(W*2,keyboard.x+delta[0])),y:Math.max(-H,Math.min(H*2,keyboard.y+delta[1]))}:paperPoint(keyboard.x+delta[0],keyboard.y+delta[1]);cursor();if(grip)updateGrip(keyboard);
 };
 const resize=()=>{cancelRibbon();cancelPeel(true);},motionChanged=()=>{cancelPeel(true);if(state==='untying'&&motion.matches)paperReady();};
 function closed(){if(!el.open||!root.isConnected)cleanup();}
 const cleanup=()=>{if(disposed)return;disposed=true;pointer=null;cancelAnimationFrame(frame);clearTimeout(returnTimer);clearTimeout(ribbonTimer);for(const node of scraps.children)for(const animation of node.getAnimations())animation.cancel();observer.disconnect();el.removeEventListener('close',closed);window.removeEventListener('resize',resize);window.removeEventListener('blur',resize);motion.removeEventListener('change',motionChanged);};
 const observer=new MutationObserver(()=>{if(!root.isConnected)cleanup();});observer.observe(el,{childList:true});el.addEventListener('close',closed);window.addEventListener('resize',resize);window.addEventListener('blur',resize);motion.addEventListener('change',motionChanged);ribbon.focus({preventScroll:true});return el;
}
