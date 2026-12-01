import * as C from '../core.js';
import {btn,esc} from '../shared/ui.js';
import {icon} from './icons.js';
import {calendarMarkup,monthOf,placeCalendarPopover,popoverHost,shiftMonth} from './date-picker.js';
let closeActive;
export function dismissDateRange(){closeActive?.(false);}
export function normalizeDateRange(first,second=first){return first<=second?{from:first,to:second}:{from:second,to:first};}
export function dateRangeField(from,to,onChange,label='조회 기간'){
 const text=from===to?C.formatDate(from):`${C.formatDate(from)} ~ ${C.formatDate(to)}`;
 return btn(`${icon('calendar')}<span>${esc(text||'날짜 선택')}</span>`,e=>openDateRange(e?.target?.closest('button')||document.activeElement,from,to,onChange),'date-range-trigger',`aria-label="${esc(label)}: ${esc(text)}" aria-haspopup="dialog"`);
}
export function openDateRange(anchor,from,to,onChange){
 closeActive?.();
 let month=monthOf(from||C.today()),first='',selection={from,to},changed=false,finished=false,jump=false;
 const previous=document.activeElement,el=document.createElement('div'),events=new AbortController();
 el.className='date-popover date-range-popover';el.setAttribute('popover','manual');el.setAttribute('role','dialog');el.setAttribute('aria-label','조회 기간 달력');popoverHost().append(el);
 const close=(apply=true)=>{if(finished)return;finished=true;events.abort();try{el.hidePopover?.();}catch{}el.remove();closeActive=null;previous?.isConnected&&previous.focus({preventScroll:true});if(apply&&changed)onChange(selection);};
 closeActive=close;
 const focusDay=date=>el.querySelector(`[data-range-day="${date}"]`)?.focus({preventScroll:true});
 const draw=()=>{
  el.innerHTML=`${calendarMarkup({month,range:selection,jump,kind:'range',onMove:delta=>{month=shiftMonth(month,delta);draw();},onPickMonth:next=>{month=month.slice(0,4)+'-'+String(next).padStart(2,'0');jump=false;draw();},onToggleJump:()=>{jump=!jump;draw();},onDay:date=>{if(!first){first=date;selection={from:date,to:date};changed=true;draw();focusDay(date);}else{selection=normalizeDateRange(first,date);changed=true;close();}}})}<p class="range-hint muted">하루 선택 후 닫기 · 두 날짜 선택 시 기간 조회</p><div class="date-pop-foot range-footer">${btn('초기화',()=>{first='';selection={from,to};changed=false;draw();})}${btn('오늘',()=>{selection={from:C.today(),to:C.today()};changed=true;close();})}${btn('<span>닫기</span>',()=>close(),'', 'aria-label="닫기"')}</div>`;
  placeCalendarPopover(el,anchor);
  if(!jump)focusDay(first||from);
 };
 try{el.showPopover?.();}catch{}
 draw();
 el.addEventListener('keydown',e=>{if(e.key==='Escape'){e.preventDefault();e.stopImmediatePropagation();close();}if(e.key==='Tab'){const items=[...el.querySelectorAll('button:not(:disabled)')],start=items[0],last=items.at(-1);if(e.shiftKey&&document.activeElement===start){e.preventDefault();last?.focus();}else if(!e.shiftKey&&document.activeElement===last){e.preventDefault();start?.focus();}}},{signal:events.signal});
 document.addEventListener('pointerdown',e=>{if(!el.contains(e.target)&&!anchor?.contains(e.target))close();},{signal:events.signal,capture:true});
 window.addEventListener('resize',()=>{if(!finished)placeCalendarPopover(el,anchor);},{signal:events.signal});
}
