import {test} from 'node:test';
import {heroProgressDots} from '../js/components/hero-progress.js';
import assert from 'node:assert/strict';
import {isReviewPending,matchesReviewSearch,nextReviewId,selectedReviewId} from '../js/shared/review-queue.js';

test('출석 인원만큼 도트를 그리고 완료 수와 접근성 설명을 일치시킨다',()=>{
 const html=heroProgressDots(2,5);
 assert.equal((html.match(/class="hero-progress-dot(?: is-complete)?"/g)||[]).length,5);
 assert.equal((html.match(/is-complete/g)||[]).length,2);
 assert.equal((html.match(/<svg class="hero-progress-dot/g)||[]).length,5);
 assert.equal((html.match(/<path /g)||[]).length,5);
 assert.match(html,/role="img" aria-label="완료 2 \/ 5명"/);
 assert.match(heroProgressDots(0,0),/완료 0 \/ 0명/);
 assert.equal((heroProgressDots(0,0).match(/class="hero-progress-dot"/g)||[]).length,0);
 assert.equal((heroProgressDots(9,3).match(/is-complete/g)||[]).length,3);
 assert.equal((heroProgressDots(-1,3).match(/is-complete/g)||[]).length,0);
});

test('현재 선택을 보존하고 필터에서 사라진 선택은 대기 항목으로 옮긴다',()=>{
 const rows=[{id:'done',status:'approved'},{id:'p1',status:'pending'},{id:'p2',status:'received'}];
 assert.equal(selectedReviewId(rows,'done'),'done');
 assert.equal(selectedReviewId(rows,'missing'),'p1');
 assert.equal(selectedReviewId(rows.slice(0,1),null),'done');
 assert.equal(selectedReviewId([],null),null);
 assert.equal(isReviewPending(rows[2]),true);
 assert.equal(isReviewPending(rows[0]),false);
});

test('처리한 항목 다음의 대기를 고르고 끝에서는 처음으로 순환한다',()=>{
 const rows=[{id:'p1',status:'pending'},{id:'done',status:'approved'},{id:'p2',status:'pending'},{id:'p3',status:'received'}];
 assert.equal(nextReviewId(rows,'p1'),'p2');
 assert.equal(nextReviewId(rows,'p2'),'p3');
 assert.equal(nextReviewId(rows,'p3'),'p1');
 assert.equal(nextReviewId([{id:'p1',status:'pending'}],'p1'),null);
 assert.equal(nextReviewId([{id:'done',status:'approved'}],'done'),null);
 assert.equal(nextReviewId([],'missing'),null);
});

test('여러 검색 단어를 학생·제목·내용에서 공백과 영문 대소문자 구분 없이 찾는다',()=>{
 assert(matchesReviewSearch('3. 가온 함께 읽는 BOOK','가온  book'));
 assert(matchesReviewSearch('김나래\n우리 책장','  김나래   책장  '));
 assert(matchesReviewSearch('ＢＯＯＫ','book'));
 assert(matchesReviewSearch('내용',''));
 assert.equal(matchesReviewSearch('1. 가온 과학','가온 소설'),false);
 assert.equal(matchesReviewSearch(null,'친구'),false);
});
