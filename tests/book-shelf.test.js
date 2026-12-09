import {test} from 'node:test';
import assert from 'node:assert/strict';
import {bookShelfHash,bookSpineAppearance,bookSpineColor,bookShelfMode,bookColorContrast,normalizeBookPalette} from '../js/shared/book-shelf.js';
test('책등의 높이·두께·파스텔 색은 책 정보로 일정하게 정해지고 자연스럽게 달라진다',()=>{
 const books=Array.from({length:60},(_,i)=>({isbn:'978'+String(i).padStart(10,'0'),title:'이야기 '+i,authors:'김작가'}));
 const appearances=books.map(bookSpineAppearance);
 for(const style of appearances){assert(style.height>=128&&style.height<=148);assert(style.width>=34&&style.width<=48);for(const key of ['color','secondary','accent'])assert.match(style[key],/^#[\da-f]{6}$/);assert(bookColorContrast(style.color,style.ink)>=5.3);assert(new Set([style.color,style.secondary,style.accent]).size>=2);}
 assert(new Set(appearances.map(s=>s.height)).size>=15);assert(new Set(appearances.map(s=>s.width)).size>=10);assert(new Set(appearances.map(s=>s.color)).size>=5);
 assert.deepEqual(bookSpineAppearance(books[0]),bookSpineAppearance({...books[0],id:'다른 독서기록',reviewedAt:'2026-12-08'}));
 assert.equal(bookSpineColor(books[0]),appearances[0].color);assert.equal(bookShelfHash(books[0]),bookShelfHash({...books[0],title:'다른 판본 표기'}));
 assert.notEqual(bookShelfHash({title:'같은 제목',authors:'가온'}),bookShelfHash({title:'같은 제목',authors:'나래'}));
});
test('긴 제목은 두 세로줄을 확보하고 표지의 다색 배색에서도 잉크 대비를 지킨다',()=>{
 const book={title:'친구와 함께 아주 긴 이야기를 읽는 책 '.repeat(5),authors:'아주 긴 저자 이름 '.repeat(4)};
 for(const main of ['#080808','#ffffff','#777777','#014060','#aa3322','#768e20']){
  const style=bookSpineAppearance(book,[main,'#e5b772','#7a9fb1']);assert.equal(style.columns,2);assert.equal(style.width,48);assert(style.title.endsWith('…'));assert(style.author.endsWith('…'));assert(bookColorContrast(style.color,style.ink)>=5.3);
 }
 assert.equal(bookSpineAppearance(book,['#080808','#e5b772']).ink,'#ffffff');assert.equal(bookSpineAppearance(book,['#ffffff','#e5b772']).ink,'#1c252b');
 for(const value of [['red','blue'],['#123456'],['#123456','url(x)'],null])assert.equal(normalizeBookPalette(value),null);
 assert.deepEqual(normalizeBookPalette(['#ABCDEF','#123456']),['#abcdef','#123456']);
});
test('표지·책등 보기 설정은 두 가지 값만 허용한다',()=>{
 assert.equal(bookShelfMode('cover'),'cover');for(const value of ['spine',null,undefined,'<script>','other'])assert.equal(bookShelfMode(value),'spine');
});
