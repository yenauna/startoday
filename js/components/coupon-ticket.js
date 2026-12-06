import {esc} from '../core.js';
import {icon} from './icons.js';

const corner='<svg viewBox="0 0 16 16" aria-hidden="true" focusable="false"><path d="M15 1H1v14M5 5h5" fill="none" stroke="currentColor" stroke-width=".65"/><path d="m10 8 .6 1.5L12 10l-1.4.6L10 12l-.5-1.4L8 10l1.5-.5Z" fill="currentColor"/></svg>';

export function couponPrizeTicket(transaction) {
 const corners=['nw','ne','se','sw'].map(position=>'<i class="coupon-ticket-corner is-'+position+'">'+corner+'</i>').join('');
 return '<span class="coupon-ticket-corners" aria-hidden="true">'+corners+'</span>'+
  '<span class="coupon-ticket-seal" aria-hidden="true">'+icon('sparkles')+'</span>'+
  '<div class="coupon-ticket-content">'+
   '<div class="coupon-ticket-heading"><p class="coupon-ticket-label">오늘의 별 선물권</p><span class="coupon-ticket-rule" aria-hidden="true"></span></div>'+
   '<div class="coupon-ticket-main"><span class="coupon-ticket-symbol" aria-hidden="true">'+icon('sparkles')+'</span><h3 class="coupon-ticket-name">'+esc(transaction.itemName)+'</h3></div>'+
   '<div class="coupon-ticket-footer"><p class="coupon-ticket-category">'+esc(transaction.itemCategory||'기타')+'</p><p class="coupon-ticket-note">내 보관함에 추가했어요.</p></div>'+
  '</div>';
}
