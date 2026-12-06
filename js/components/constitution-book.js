import * as C from '../core.js';
import {esc} from '../shared/ui.js';
import {icon} from './icons.js';
import {layoutBookPages} from './constitution-book-layout.js';

function paginate(text){
 const context=document.createElement('canvas').getContext('2d'),font=getComputedStyle(document.body).fontFamily;
 return layoutBookPages(C.constitutionPages(text),(value,size,weight)=>{context.font=weight+' '+size+'px '+font;return context.measureText(value).width;});
}
function pageHTML(page,index){
 return `<article class="constitution-book-page" aria-label="${index+1}쪽 ${esc(page.title)}"><header>${page.part&&page.part!==page.title?`<small>${esc(page.part)}</small>`:''}<h3>${esc(page.title)}</h3></header><div class="constitution-paper-content">${page.blocks.map(block=>`<p class="constitution-${block.type}">${esc(block.text)}</p>`).join('')}</div><footer>${index+1}</footer></article>`;
}
export function studentBookView(text,_render,scope,readers){
 let reader=readers.get(scope);if(!reader||reader.text!==text){reader={text,index:0,open:false};readers.set(scope,reader);}
 const token=C.uid(),pages=paginate(text);
 queueMicrotask(()=>{const root=document.querySelector(`[data-book-instance="${token}"]`);if(root)mountBook(root,reader,pages);});
 return `<section class="panel constitution-book is-closed" data-book-instance="${token}" data-book-scope="${esc(scope)}" data-renderer="loading" aria-label="우리 반 법전"><div class="constitution-spread constitution-3d-stage" tabindex="0" role="region" aria-label="우리 반 헌법, 좌우 화살표 또는 드래그로 책장 넘기기"><div class="constitution-fallback-cover">${icon('book')}<strong>우리 반 헌법</strong><span>함께 읽고, 함께 지키는 약속</span></div><p class="constitution-loading" role="status">입체 법전을 준비하고 있어요.</p></div><nav class="constitution-book-nav" aria-label="법전 책장"><button type="button" class="primary" data-book-command="open">펼쳐 보기</button><div class="constitution-page-controls" hidden><button type="button" data-book-command="previous">이전 쪽</button><span role="status" aria-live="polite"></span><button type="button" data-book-command="next">다음 쪽</button></div><button type="button" data-book-command="close" hidden>표지로 닫기</button></nav><details class="constitution-reading" hidden><summary>글로 편하게 읽기</summary><div class="constitution-reading-pages"></div></details><p class="constitution-book-help">표지를 누르거나 펼쳐 보세요. 좌우로 끌거나 화살표 키로 읽을 수 있어요.</p></section>`;
}

function mountBook(root,reader,initialPages){
 const host=root.querySelector('.constitution-3d-stage'),fallbackCover=root.querySelector('.constitution-fallback-cover'),loading=root.querySelector('.constitution-loading'),reading=root.querySelector('.constitution-reading'),paper=root.querySelector('.constitution-reading-pages'),nav=root.querySelector('.constitution-book-nav'),status=nav.querySelector('[role=status]'),motion=matchMedia('(prefers-reduced-motion: reduce)'),spread=matchMedia('(min-width:900px)');
 let pages=initialPages,scene=null,disposed=false,busy=false,drag=null,wide=spread.matches,phase='idle';
 reader.index=Math.min(reader.index,pages.length-1);if(wide)reader.index=Math.floor(reader.index/2)*2;
 const count=()=>wide?2:1,canTurn=step=>reader.open&&(step>0?reader.index+count()<pages.length:reader.index>0);
 const button=name=>nav.querySelector(`[data-book-command=${name}]`);
 const focus=()=>{if(!disposed)(reader.open&&root.dataset.renderer!=='fallback'?host:reader.open?reading.querySelector('summary'):button('open')).focus({preventScroll:true});};
 function draw(){
  root.classList.toggle('is-open',reader.open);root.classList.toggle('is-closed',!reader.open);root.dataset.phase=phase;root.dataset.pageIndex=String(reader.index);root.dataset.pageCount=String(pages.length);root.dataset.pagesVisible=String(count());
  const fallback=root.dataset.renderer==='fallback';host.hidden=fallback&&reader.open;fallbackCover.hidden=root.dataset.renderer==='webgl'||reader.open;reading.hidden=!reader.open;if(fallback)reading.open=reader.open;
  button('open').hidden=reader.open;button('open').disabled=busy;button('close').hidden=!reader.open;button('close').disabled=busy;nav.querySelector('.constitution-page-controls').hidden=!reader.open;
  button('previous').disabled=busy||!canTurn(-1);button('next').disabled=busy||!canTurn(1);
  status.textContent=`${reader.index+1}${wide&&reader.index+1<pages.length?'–'+Math.min(reader.index+2,pages.length):''} / ${pages.length}쪽`;
  paper.innerHTML=reader.open?pages.slice(reader.index,reader.index+count()).map((page,i)=>pageHTML(page,reader.index+i)).join(''):'';
 }
 function settled(){busy=false;phase='idle';scene?.view(reader.index,wide,reader.open);draw();focus();}
 function opening(to){if(busy)return;busy=true;phase=to?'opening':'closing';draw();const done=()=>{if(disposed)return;reader.open=to;settled();};if(scene)scene.animateCover(to?1:0,done);else done();}
 function finishFlip(step,commit=true){if(disposed)return;if(commit)reader.index=Math.max(0,Math.min(pages.length-1,reader.index+step*count()));settled();}
 function turn(step){
  if(busy)return;if(!reader.open){if(step>0)opening(true);return;}if(!canTurn(step))return;
  busy=true;phase='turning';draw();if(scene){scene.beginFlip(step);scene.animateFlip(1,()=>finishFlip(step));}else finishFlip(step);
 }
 function fallback(){if(disposed||!root.isConnected)return;scene?.dispose();scene=null;busy=false;drag=null;phase='idle';root.dataset.renderer='fallback';loading.hidden=true;draw();}
 root.addEventListener('click',event=>{const command=event.target.closest('[data-book-command]')?.dataset.bookCommand;if(command==='open')opening(true);else if(command==='close')opening(false);else if(command==='previous')turn(-1);else if(command==='next')turn(1);});
 root.addEventListener('keydown',event=>{
  if(event.altKey||event.ctrlKey||event.metaKey||event.target.matches('input,textarea,select'))return;
  if(['ArrowLeft','ArrowRight'].includes(event.key)){event.preventDefault();turn(event.key==='ArrowRight'?1:-1);}
  else if(event.target===host&&!reader.open&&['Enter',' '].includes(event.key)){event.preventDefault();opening(true);}
  else if(event.key==='Escape'&&drag){event.preventDefault();cancel();}
 });
 function cancel(){if(!drag)return;const was=drag;drag=null;scene?.resetTilt();if(was.started){if(scene){if(was.cover)scene.animateCover(0,settled);else scene.animateFlip(0,()=>finishFlip(was.direction,false));}else settled();}}
 host.addEventListener('pointerdown',event=>{
  if(busy||!event.isPrimary||event.button!==0)return;const hit=scene?scene.pick(event.clientX,event.clientY):{side:1,grip:.5};if(!hit)return;
  drag={id:event.pointerId,x:event.clientX,y:event.clientY,lastX:event.clientX,time:event.timeStamp,velocity:0,started:false,direction:0,progress:0,cover:!reader.open,hit};
  host.setPointerCapture(event.pointerId);
 });
 host.addEventListener('pointermove',event=>{
  scene?.tilt(event.clientX,event.clientY);if(!drag||drag.id!==event.pointerId)return;
  const dx=event.clientX-drag.x,dy=event.clientY-drag.y;
  if(!drag.started){
   if(Math.abs(dx)<12||Math.abs(dx)<Math.abs(dy)*1.2)return;
   const direction=dx<0?1:-1;if(drag.cover&&direction<0)return;
   if(!drag.cover&&(!canTurn(direction)||(wide&&drag.hit.side!==direction)))return;
   drag.started=true;drag.direction=direction;busy=true;phase='dragging';if(!drag.cover)scene?.beginFlip(direction);host.setPointerCapture(event.pointerId);root.dataset.phase=phase;
  }
  event.preventDefault();const dt=Math.max(1,event.timeStamp-drag.time);drag.velocity=.6*drag.velocity+.4*Math.abs(event.clientX-drag.lastX)/dt;drag.lastX=event.clientX;drag.time=event.timeStamp;
  const width=scene?Number(scene.canvas.dataset.pageWidth)||host.clientWidth:host.clientWidth/(wide?2:1);drag.progress=Math.max(0,Math.min(1,dx* -drag.direction/Math.max(90,width*.85)));
  if(!motion.matches){if(drag.cover)scene?.cover(drag.progress);else scene?.curl(drag.progress,drag.velocity,drag.hit.grip);}
 });
 host.addEventListener('pointerup',event=>{
  if(drag?.id!==event.pointerId)return;const current=drag;drag=null;if(event.pointerType!=='mouse')scene?.resetTilt();
  if(!current.started){if(current.cover)opening(true);return;}
  const commit=current.progress>=.34||(current.progress>.12&&current.velocity>1.1);phase='turning';root.dataset.phase=phase;
  if(current.cover){const done=()=>{reader.open=commit;settled();};if(scene)scene.animateCover(commit?1:0,done);else done();}
  else if(scene)scene.animateFlip(commit?1:0,()=>finishFlip(current.direction,commit));else finishFlip(current.direction,commit);
 });
 host.addEventListener('pointercancel',cancel);host.addEventListener('lostpointercapture',cancel);host.addEventListener('pointerleave',()=>{if(!drag)scene?.resetTilt();});
 function resized(){drag=null;busy=false;phase='idle';wide=spread.matches;if(wide)reader.index=Math.floor(reader.index/2)*2;scene?.view(reader.index,wide,reader.open);draw();}
 function motionChanged(){if(drag)cancel();scene?.setReduced(motion.matches);}
 spread.addEventListener('change',resized);motion.addEventListener('change',motionChanged);
 const observer=new MutationObserver(()=>{if(!root.isConnected)cleanup();});observer.observe(document.body,{childList:true,subtree:true});
 const timeout=setTimeout(()=>{if(root.dataset.renderer==='loading')fallback();},15000);
 function cleanup(){if(disposed)return;disposed=true;drag=null;clearTimeout(timeout);observer.disconnect();spread.removeEventListener('change',resized);motion.removeEventListener('change',motionChanged);scene?.dispose();scene=null;}
 draw();
 Promise.all([import('./constitution-book-scene.js'),document.fonts.ready]).then(([{createConstitutionBookScene}])=>{
  if(disposed||!root.isConnected||root.dataset.renderer!=='loading')return;pages=paginate(reader.text);reader.index=Math.min(reader.index,pages.length-1);if(wide)reader.index=Math.floor(reader.index/2)*2;
  scene=createConstitutionBookScene(host,pages,{index:reader.index,wide,open:reader.open,reduced:motion.matches,onContextLost:fallback});clearTimeout(timeout);
  if(!scene){fallback();return;}root.dataset.renderer='webgl';loading.hidden=true;draw();
 }).catch(fallback);
}
