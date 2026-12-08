import {modal} from './modal.js';
import {couponPrizeTicket} from './coupon-ticket.js';
import {dialVisualAngle,dialTurned,DIAL_MAX_RADIANS} from './capsule-dial.js';

const TAP_SLOP=8; // 이보다 적게 움직이면 '누른 것'으로 보고 그대로 뽑는다.
const IDLE_HINT='다이얼을 크게 돌려 오늘의 선물을 만나 보세요.';
const ARMED_HINT='거의 다 왔어요. 손을 떼면 캡슐이 나와요!';

export function openCapsuleCoupon(transaction){
 const el=modal('별빛 캡슐 뽑기',`<div class="capsule-reveal" data-stage="loading" data-renderer="loading" data-armed="false"><p class="capsule-hint" id="capsule-hint">캡슐 뽑기를 준비하고 있어요.</p><div class="capsule-stage" aria-busy="true"><button type="button" class="capsule-dial ui-icon-button" aria-label="다이얼 돌리기" aria-describedby="capsule-hint" title="다이얼 돌리기" disabled></button><button type="button" class="capsule-open ui-icon-button" aria-label="캡슐 열기" aria-describedby="capsule-hint" title="캡슐 열기" hidden></button></div><div class="coupon-prize capsule-prize" hidden>${couponPrizeTicket(transaction)}</div><p class="capsule-help">다이얼을 크게 돌리거나 눌러 보세요. 키보드는 Enter 또는 Space로 조작해요.</p><p class="capsule-live" role="status" aria-live="polite"></p></div>`);
 const root=el.querySelector('.capsule-reveal'),host=root.querySelector('.capsule-stage'),dial=root.querySelector('.capsule-dial'),open=root.querySelector('.capsule-open'),hint=root.querySelector('.capsule-hint'),prize=root.querySelector('.capsule-prize'),help=root.querySelector('.capsule-help'),live=root.querySelector('.capsule-live'),motion=window.matchMedia('(prefers-reduced-motion: reduce)');
 let scene=null,disposed=false,state='loading',drag=null,suppressClick=false,suppressTimer=0,dialTimer=0,crisp=false,cardRect=null;
 const timer=setTimeout(()=>{if(state==='loading')fallback();},10000);
 function armed(value){root.dataset.armed=String(value);if(state==='idle')hint.textContent=value?ARMED_HINT:IDLE_HINT;}
 // 3D 카드가 카메라 앞에 자리 잡으면 같은 자리에 선명한 DOM 선물권을 겹쳐 크로스페이드한다.
 function placeTicket(card){
  if(!crisp||!card)return;
  const stage=host.getBoundingClientRect(),box=root.getBoundingClientRect();
  if(!stage.width||!box.width)return;
  prize.style.left=(stage.left-box.left+card.x)+'px';prize.style.top=(stage.top-box.top+card.y)+'px';
  prize.style.width=Math.max(160,card.w)+'px';prize.style.height=Math.max(200,card.h)+'px';
 }
 function showPrize(){if(disposed)return;state='revealed';root.dataset.stage=state;armed(false);host.removeAttribute('aria-busy');dial.hidden=open.hidden=true;prize.hidden=false;hint.textContent='반짝, 나에게 온 선물이에요!';help.textContent='선물은 내 보관함에서 언제든 확인하고 사용할 수 있어요.';live.textContent=transaction.itemName+' 선물을 받았어요.';if(scene&&cardRect){crisp=true;root.classList.add('is-crisp');placeTicket(cardRect);scene.hideCard();}const heading=prize.querySelector('h3');heading.tabIndex=-1;heading.focus({preventScroll:true});}
 function fallback(){if(disposed||!root.isConnected)return;clearTimeout(timer);scene?.dispose();scene=null;root.dataset.renderer='fallback';host.hidden=true;root.classList.remove('is-webgl');showPrize();}
 function phase(next){if(disposed)return;state=next;root.dataset.stage=next;if(next==='dropping')hint.textContent='캡슐 하나가 내려오고 있어요.';}
 function ready(){if(disposed)return;state='capsule';root.dataset.stage=state;dial.hidden=true;open.hidden=false;host.removeAttribute('aria-busy');hint.textContent='아래 포켓의 캡슐을 톡 눌러 열어 보세요.';help.textContent='키보드는 Enter 또는 Space로 캡슐을 열 수 있어요.';live.textContent='캡슐이 나왔어요.';open.focus({preventScroll:true});}
 function turn(){if(state!=='idle'||!scene)return;dial.disabled=true;host.setAttribute('aria-busy','true');hint.textContent='빙글빙글, 어떤 선물이 나올까요?';scene.turn();}
 // 돌리다 만 다이얼은 스프링으로 제자리까지 튕겨 돌아간다.
 function releaseDrag(){const pending=drag;drag=null;armed(false);if(!pending)return;if(dialTurned(pending.raw)){turn();return;}scene?.settleDial();clearTimeout(dialTimer);dialTimer=setTimeout(()=>{if(state==='idle'&&!drag)scene?.resetDial();},700);if(pending.moved){suppressClick=true;clearTimeout(suppressTimer);suppressTimer=setTimeout(()=>{suppressClick=false;},350);live.textContent='다이얼이 제자리로 돌아갔어요.';}}
 dial.onclick=()=>{if(suppressClick){suppressClick=false;return;}turn();};
 open.onclick=()=>{if(state!=='capsule'||!scene)return;open.disabled=true;host.setAttribute('aria-busy','true');hint.textContent='별빛과 함께 선물을 열어요.';scene.open();};
 dial.onpointerdown=event=>{
  if(event.button!==0||!event.isPrimary||state!=='idle')return;
  suppressClick=false;const r=dial.getBoundingClientRect();
  drag={id:event.pointerId,x:event.clientX,y:event.clientY,cx:r.x+r.width/2,cy:r.y+r.height/2,raw:0,moved:false,armed:false,last:Math.atan2(event.clientY-r.y-r.height/2,event.clientX-r.x-r.width/2)};
  armed(false);dial.setPointerCapture(event.pointerId);
 };
 dial.onpointermove=event=>{
  if(drag?.id!==event.pointerId||state!=='idle')return;
  const angle=Math.atan2(event.clientY-drag.cy,event.clientX-drag.cx);let delta=angle-drag.last;while(delta>Math.PI)delta-=Math.PI*2;while(delta<-Math.PI)delta+=Math.PI*2;
  drag.last=angle;drag.raw=Math.max(-DIAL_MAX_RADIANS,Math.min(DIAL_MAX_RADIANS,drag.raw+delta));
  if(Math.hypot(event.clientX-drag.x,event.clientY-drag.y)>TAP_SLOP)drag.moved=true;
  scene?.previewTurn(dialVisualAngle(drag.raw));
  const isArmed=dialTurned(drag.raw);if(isArmed!==drag.armed){drag.armed=isArmed;armed(isArmed);}
 };
 dial.onpointerup=event=>{if(drag?.id!==event.pointerId)return;releaseDrag();};
 dial.onpointercancel=dial.onlostpointercapture=()=>releaseDrag();
 // 손가락이 버튼 밖에서 떨어지거나 캡처가 풀려도 놓친 것으로 처리되지 않게 창에서도 받는다.
 const globalRelease=event=>{if(drag&&drag.id===event.pointerId)releaseDrag();};
 window.addEventListener('pointerup',globalRelease,true);window.addEventListener('pointercancel',globalRelease,true);
 const changed=()=>{drag=null;armed(false);scene?.resetDial();scene?.setReduced(motion.matches);};motion.addEventListener('change',changed);
 function close(){if(!el.open||!root.isConnected)cleanup();}
 function cleanup(){if(disposed)return;disposed=true;drag=null;clearTimeout(timer);clearTimeout(suppressTimer);clearTimeout(dialTimer);scene?.dispose();scene=null;observer.disconnect();el.removeEventListener('close',close);motion.removeEventListener('change',changed);window.removeEventListener('pointerup',globalRelease,true);window.removeEventListener('pointercancel',globalRelease,true);}
 const observer=new MutationObserver(close);observer.observe(el,{childList:true});el.addEventListener('close',close);
 import('./capsule-scene.js').then(({createCapsuleScene})=>{
  if(disposed||!root.isConnected||state!=='loading')return;
  scene=createCapsuleScene(host,transaction,{reduced:motion.matches,onContextLost:fallback,onStage:phase,onReady:ready,onReveal:showPrize,onProject:({dial:d,capsule:c,card})=>{cardRect=card||cardRect;for(const [button,p] of [[dial,d],[open,c]]){button.style.left=p.x+'px';button.style.top=p.y+'px';button.style.setProperty('--capsule-hit-size',Math.max(36,p.size)+'px');}placeTicket(cardRect);}});clearTimeout(timer);if(!scene){fallback();return;}
  state='idle';root.dataset.stage=state;root.dataset.renderer='webgl';root.classList.add('is-webgl');host.removeAttribute('aria-busy');hint.textContent=IDLE_HINT;dial.disabled=false;dial.focus({preventScroll:true});
 }).catch(fallback);
 return el;
}
