import {test} from 'node:test';
import assert from 'node:assert/strict';
import {STUDENT_SQUARE_TABS,TEACHER_SQUARE_TABS,squareTabs,revealSelectedSquareTab} from '../js/shared/student-tabs.js';
import {teacherRoute} from '../js/shared/teacher-navigation.js';
test('학생·교사는 같은 우리 반 탭을 쓰고 책방을 두 번째에 한 번만 표시한다',()=>{
 const expected=['학급회의','책방','우리 반 담벼락','학급 헌법','칭찬·신고','설문','노래 신청'];
 assert.deepEqual(STUDENT_SQUARE_TABS.map(t=>t.label),expected);assert.deepEqual(TEACHER_SQUARE_TABS,STUDENT_SQUARE_TABS);
 for(const teacher of [true,false])for(const enabled of [true,false]){const tabs=squareTabs(enabled,teacher);assert.equal(tabs[1].key,'books');assert.equal(tabs.filter(t=>t.key==='books').length,1);assert.equal(tabs.some(t=>t.key==='songs'),enabled);}
});
test('새 책방 주소와 기존 책방 관리 주소는 같은 교사 관리 화면으로 연결한다',()=>{
 for(const label of ['책방','책방 관리']){const route=teacherRoute('우리 반/'+label);assert.equal(route.tab,'우리 반');assert.equal(route.squareSection,'books');assert.equal(route.hash,'우리 반/책방');}
});
test('좁은 우리 반에서 선택한 탭만 필요한 만큼 스크롤해 보이게 한다',()=>{
 let box={left:230,right:310};const nav={scrollWidth:600,clientWidth:280,scrollLeft:0,querySelector:()=>({getBoundingClientRect:()=>box}),getBoundingClientRect:()=>({left:0,right:280})};
 revealSelectedSquareTab(nav);assert.equal(nav.scrollLeft,30);box={left:-15,right:45};revealSelectedSquareTab(nav);assert.equal(nav.scrollLeft,15);box={left:20,right:100};revealSelectedSquareTab(nav);assert.equal(nav.scrollLeft,15);
 nav.scrollWidth=200;revealSelectedSquareTab(nav);assert.equal(nav.scrollLeft,15);assert.doesNotThrow(()=>revealSelectedSquareTab(null));
});
