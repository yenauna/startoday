import {modal} from './modal.js';
import {couponPrizeTicket} from './coupon-ticket.js';

export function openCapsuleCoupon(transaction){
 const el=modal('별빛 캡슐 뽑기',`<div class="capsule-reveal" data-stage="loading" data-renderer="loading"><p class="capsule-hint" id="capsule-hint">캡슐 뽑기를 준비하고 있어요.</p><div class="capsule-stage" aria-busy="true"><button type="button" class="capsule-dial ui-icon-button" aria-label="다이얼 돌리기" aria-describedby="capsule-hint" title="다이얼 돌리기" disabled></button><button type="button" class="capsule-open ui-icon-button" aria-label="캡슐 열기" aria-describedby="capsule-hint" title="캡슐 열기" hidden></button></div><div class="coupon-prize capsule-prize" hidden>${couponPrizeTicket(transaction)}</div><p class="capsule-help">다이얼을 누르거나 돌려 보세요. 키보드는 Enter 또는 Space로 조작해요.</p><p class="capsule-live" role="status" aria-live="polite"></p></div>`);
 const root=el.querySelector('.capsule-reveal'),host=root.querySelector('.capsule-stage'),dial=root.querySelector('.capsule-dial'),open=root.querySelector('.capsule-open'),hint=root.querySelector('.capsule-hint'),prize=root.querySelector('.capsule-prize'),help=root.querySelector('.capsule-help'),live=root.querySelector('.capsule-live'),motion=window.matchMedia('(prefers-reduced-motion: reduce)');
 let scene=null,disposed=false,state='loading',drag=null;
 const timer=setTimeout(()=>{if(state==='loading')fallback();},10000);
 function showPrize(){if(disposed)return;state='revealed';root.dataset.stage=state;host.removeAttribute('aria-busy');dial.hidden=open.hidden=true;prize.hidden=false;hint.textContent='반짝, 나에게 온 선물이에요!';help.textContent='선물은 내 보관함에서 언제든 확인하고 사용할 수 있어요.';live.textContent=transaction.itemName+' 선물을 받았어요.';const heading=prize.querySelector('h3');heading.tabIndex=-1;heading.focus({preventScroll:true});}
 function fallback(){if(disposed||!root.isConnected)return;clearTimeout(timer);scene?.dispose();scene=null;root.dataset.renderer='fallback';host.hidden=true;root.classList.remove('is-webgl');showPrize();}
 function phase(next){if(disposed)return;state=next;root.dataset.stage=next;if(next==='dropping')hint.textContent='캡슐 하나가 내려오고 있어요.';}
 function ready(){if(disposed)return;state='capsule';root.dataset.stage=state;dial.hidden=true;open.hidden=false;host.removeAttribute('aria-busy');hint.textContent='아래 포켓의 캡슐을 톡 눌러 열어 보세요.';help.textContent='키보드는 Enter 또는 Space로 캡슐을 열 수 있어요.';live.textContent='캡슐이 나왔어요.';open.focus({preventScroll:true});}
 function turn(){if(state!=='idle'||!scene)return;dial.disabled=true;host.setAttribute('aria-busy','true');hint.textContent='빙글빙글, 어떤 선물이 나올까요?';scene.turn();}
 dial.onclick=turn;open.onclick=()=>{if(state!=='capsule'||!scene)return;open.disabled=true;host.setAttribute('aria-busy','true');hint.textContent='별빛과 함께 선물을 열어요.';scene.open();};
 dial.onpointerdown=event=>{if(event.button!==0||!event.isPrimary||state!=='idle')return;const r=dial.getBoundingClientRect();drag={id:event.pointerId,x:event.clientX,y:event.clientY,cx:r.x+r.width/2,cy:r.y+r.height/2,angle:0,last:Math.atan2(event.clientY-r.y-r.height/2,event.clientX-r.x-r.width/2)};dial.setPointerCapture(event.pointerId);};
 dial.onpointermove=event=>{if(drag?.id!==event.pointerId||state!=='idle')return;const angle=Math.atan2(event.clientY-drag.cy,event.clientX-drag.cx);let delta=angle-drag.last;while(delta>Math.PI)delta-=Math.PI*2;while(delta<-Math.PI)delta+=Math.PI*2;drag.angle+=delta;drag.last=angle;scene?.previewTurn(drag.angle);};
 dial.onpointerup=event=>{if(drag?.id!==event.pointerId)return;const moved=Math.hypot(event.clientX-drag.x,event.clientY-drag.y)>12||Math.abs(drag.angle)>.18;drag=null;if(moved)turn();};
 dial.onpointercancel=dial.onlostpointercapture=()=>{if(drag){drag=null;scene?.previewTurn(0);}};
 const changed=()=>{drag=null;scene?.setReduced(motion.matches);};motion.addEventListener('change',changed);
 function close(){if(!el.open||!root.isConnected)cleanup();}
 function cleanup(){if(disposed)return;disposed=true;drag=null;clearTimeout(timer);scene?.dispose();scene=null;observer.disconnect();el.removeEventListener('close',close);motion.removeEventListener('change',changed);}
 const observer=new MutationObserver(close);observer.observe(el,{childList:true});el.addEventListener('close',close);
 import('./capsule-scene.js').then(({createCapsuleScene})=>{
  if(disposed||!root.isConnected||state!=='loading')return;
  scene=createCapsuleScene(host,transaction,{reduced:motion.matches,onContextLost:fallback,onStage:phase,onReady:ready,onReveal:showPrize,onProject:({dial:d,capsule:c})=>{for(const [button,p] of [[dial,d],[open,c]]){button.style.left=p.x+'px';button.style.top=p.y+'px';button.style.setProperty('--capsule-hit-size',Math.max(36,p.size)+'px');}}});clearTimeout(timer);if(!scene){fallback();return;}
  state='idle';root.dataset.stage=state;root.dataset.renderer='webgl';root.classList.add('is-webgl');host.removeAttribute('aria-busy');hint.textContent='다이얼을 돌려 오늘의 선물을 만나 보세요.';dial.disabled=false;dial.focus({preventScroll:true});
 }).catch(fallback);
 return el;
}
