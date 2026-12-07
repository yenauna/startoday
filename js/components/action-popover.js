import {btn,esc} from '../shared/ui.js';
import {state} from '../shared/state.js';
import {icon} from './icons.js';

const nativePopover=()=>typeof HTMLElement.prototype.showPopover==='function';
const isOpen=panel=>nativePopover()?panel.matches(':popover-open'):!panel.hidden;
const invoker=panel=>document.getElementById(panel.dataset.actionInvoker);
function hide(panel,restore=false){
 if(!panel||!isOpen(panel))return;
 const trigger=invoker(panel);if(restore)trigger?.focus({preventScroll:true});
 if(nativePopover())panel.hidePopover();else{panel.hidden=true;trigger?.setAttribute('aria-expanded','false');}
}
function place(panel){
 if(nativePopover()&&CSS.supports('position-area: block-end'))return;
 const trigger=invoker(panel),a=trigger.getBoundingClientRect(),p=panel.getBoundingClientRect();
 panel.style.left=Math.max(8,Math.min(a.right-p.width,innerWidth-p.width-8))+'px';
 panel.style.top=Math.max(8,a.bottom+p.height+8<=innerHeight?a.bottom+8:a.top-p.height-8)+'px';
}
function show(panel){
 if(isOpen(panel))return;
 if(nativePopover())panel.showPopover();else{document.querySelectorAll('.action-popover').forEach(other=>hide(other));panel.hidden=false;invoker(panel)?.setAttribute('aria-expanded','true');place(panel);}
}
export function actionPopover(label,items,{text='⋯',cls='',disabled=false}={}){
 const id='action-popover-'+(++state.actionNo),trigger=id+'-trigger',native=nativePopover();
 const contents=items.filter(Boolean).map(item=>btn(`${item.icon?icon(item.icon):''}<span>${esc(item.label)}</span>`,event=>{hide(document.getElementById(id),true);return item.action(event);},'action-popover-item '+(item.cls||''),item.disabled?'disabled':'')).join('');
 return `<span class="action-popover-control">${btn(text==='⋯'?icon('more'):`<span>${esc(text)}</span>${icon('chevron-down')}`,()=>{},'action-popover-trigger '+(text==='⋯'?'icon-button ':'')+cls,`id="${trigger}" popovertarget="${id}" aria-label="${esc(label)}" title="${esc(label)}" aria-expanded="false" aria-controls="${id}" style="anchor-name:--${id}" ${disabled?'disabled':''}`)}<div id="${id}" class="action-popover ${native?'':'is-fallback'}" popover="auto" role="group" aria-label="${esc(label)}" data-action-invoker="${trigger}" style="position-anchor:--${id}" ${native?'':'hidden'}>${contents}</div></span>`;
}
document.addEventListener('toggle',event=>{
 const panel=event.target;if(!panel.matches?.('.action-popover'))return;
 invoker(panel)?.setAttribute('aria-expanded',String(event.newState==='open'));if(event.newState==='open')place(panel);
},true);
document.addEventListener('click',event=>{
 const trigger=event.target.closest?.('.action-popover-trigger');if(!trigger||trigger.disabled)return;
 const panel=document.getElementById(trigger.getAttribute('aria-controls'));
 if(!nativePopover()){event.preventDefault();isOpen(panel)?hide(panel):show(panel);}
 if(event.detail===0)requestAnimationFrame(()=>{if(isOpen(panel))panel.querySelector('button:not(:disabled)')?.focus();});
},true);
document.addEventListener('keydown',event=>{
 const trigger=event.target.closest?.('.action-popover-trigger'),panel=trigger?document.getElementById(trigger.getAttribute('aria-controls')):event.target.closest?.('.action-popover');
 if(!panel)return;
 if(event.key==='Escape'&&isOpen(panel)){event.preventDefault();hide(panel,true);return;}
 if(!['ArrowDown','ArrowUp','Home','End'].includes(event.key))return;
 if(trigger&&!['ArrowDown','ArrowUp'].includes(event.key))return;
 event.preventDefault();show(panel);
 const items=[...panel.querySelectorAll('button:not(:disabled)')],index=items.indexOf(document.activeElement),next=event.key==='Home'?0:event.key==='End'||trigger&&event.key==='ArrowUp'?items.length-1:trigger?0:(index+(event.key==='ArrowUp'?-1:1)+items.length)%items.length;
 items[next]?.focus({preventScroll:true});
});
document.addEventListener('focusin',event=>document.querySelectorAll('.action-popover').forEach(panel=>{if(isOpen(panel)&&!panel.contains(event.target)&&invoker(panel)!==event.target)hide(panel);}));
document.addEventListener('pointerdown',event=>{if(nativePopover())return;document.querySelectorAll('.action-popover').forEach(panel=>{if(!panel.contains(event.target)&&!invoker(panel)?.contains(event.target))hide(panel);});});
