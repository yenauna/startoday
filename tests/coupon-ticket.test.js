import {test} from 'node:test';
import assert from 'node:assert/strict';
import {esc} from '../js/core.js';
import {couponPrizeTicket} from '../js/components/coupon-ticket.js';

test('선물권의 실제 이름·분류는 이스케이프하고 거래 데이터는 수정하지 않는다',()=>{
 const transaction=Object.freeze({itemName:'<img src=x onerror=alert(1)> & "선물"',itemCategory:'<script>분류</script>'});
 const html=couponPrizeTicket(transaction);
 assert(html.includes('<h3 class="coupon-ticket-name">'+esc(transaction.itemName)+'</h3>'));
 assert(html.includes(esc(transaction.itemCategory)));assert(!html.includes('<img'));assert(!html.includes('<script>'));
 assert(html.includes('오늘의 별 선물권'));assert(html.includes('내 보관함에 추가했어요.'));
 assert(!/<(?:button|input|form|a)\b/.test(html),'카드에는 결제나 개봉 조작을 추가하지 않음');
});
test('긴 선물 이름은 생략 없이 보존하고 빈 분류는 기존 기타 표기를 쓴다',()=>{
 const name='친구와 함께 사용하는 아주 특별한 도서관 이용 선물권 '.repeat(12),html=couponPrizeTicket({itemName:name,itemCategory:''});
 assert.equal(html.match(/<h3 class="coupon-ticket-name">([\s\S]*?)<\/h3>/)[1],esc(name));
 assert(html.includes('<p class="coupon-ticket-category">기타</p>'));
 assert.equal((html.match(/class="coupon-ticket-corner is-/g)||[]).length,4);
 assert(html.includes('class="coupon-ticket-seal" aria-hidden="true"'));
});
