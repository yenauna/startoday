import {test} from 'node:test';
import assert from 'node:assert/strict';
import {bookShelfHash,bookSpineAppearance,bookSpineColor,bookShelfMode} from '../js/shared/book-shelf.js';
test('책등의 높이·두께·파스텔 색은 책 정보로 일정하게 정해지고 자연스럽게 달라진다',()=>{
 const books=Array.from({length:60},(_,i)=>({isbn:'978'+String(i).padStart(10,'0'),title:'친구와 읽는 이야기 '+i,authors:'김작가'}));
 const appearances=books.map(bookSpineAppearance);
 for(const style of appearances){assert(style.height>=128&&style.height<=148);assert(style.width>=34&&style.width<=46);assert.match(style.color,/^#[\da-f]{6}$/);}
 assert(new Set(appearances.map(s=>s.height)).size>=15);assert(new Set(appearances.map(s=>s.width)).size>=10);assert(new Set(appearances.map(s=>s.color)).size>=5);
 assert.deepEqual(bookSpineAppearance(books[0]),bookSpineAppearance({...books[0],id:'다른 독서기록',reviewedAt:'2026-12-08'}));
 assert.equal(bookSpineColor(books[0]),appearances[0].color);assert.equal(bookShelfHash(books[0]),bookShelfHash({...books[0],title:'다른 판본 표기'}));
 assert.notEqual(bookShelfHash({title:'같은 제목',authors:'가온'}),bookShelfHash({title:'같은 제목',authors:'나래'}));
});
test('표지·책등 보기 설정은 두 가지 값만 허용한다',()=>{
 assert.equal(bookShelfMode('cover'),'cover');for(const value of ['spine',null,undefined,'<script>','other'])assert.equal(bookShelfMode(value),'spine');
});
