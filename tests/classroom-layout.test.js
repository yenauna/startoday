import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const classroomJs=readFileSync(new URL('../js/tabs/classroom.js',import.meta.url),'utf8');
const commonCss=readFileSync(new URL('../css/common.css',import.meta.url),'utf8');
const classroomCss=readFileSync(new URL('../css/classroom.css',import.meta.url),'utf8');
test('교실화면은 왼쪽 유동 구역(공지 위·학생 카드 아래) + 오른쪽 고정 칸(점수 위·시간표 아래) 2열 배치이다',()=>{
 assert(classroomJs.includes('class="classroom-body"'),'classroom body exists');
 assert(classroomJs.includes('class="classroom-main"'),'classroom main column exists');
 assert(classroomJs.includes('class="classroom-side"'),'classroom side column exists');
 const template=classroomJs.slice(classroomJs.indexOf("$('#app').innerHTML"));
 const main=template.indexOf('class="classroom-main"'),sideRef=template.indexOf('${side}'),announcement=template.indexOf('announcementView()'),students=template.indexOf('classroom-students');
 assert(main>0&&sideRef>main,'side column comes after main column in the rendered markup');
 assert(announcement>main&&announcement<students,'announcement sits above the student cards in the left column');
 assert(classroomJs.indexOf('classScoreClassroomCard(classScore)')>classroomJs.indexOf('class="classroom-side"'),'score card lives in the side column');
 assert(/\.classroom-body \{[^}]*grid-template-columns:minmax\(0,1fr\) clamp\(200px,22vw,240px\)/.test(classroomCss),'body is a two-column grid with a fixed right column');
 assert(/\.classroom-side \{[^}]*grid-column:2/.test(classroomCss),'side column is pinned to the second column so the score card can never migrate left');
 assert(!classroomJs.includes('classroom-score-layout')&&!commonCss.includes('classroom-score-layout')&&!classroomCss.includes('classroom-score-layout'),'old score-row layout is gone');
});
test('시간표는 세로 나열이고 과목 글씨가 크다',()=>{
 assert(/#app \.lockscreen \.classroom-schedule \.registered-schedule \{[^}]*display:flex; flex-direction:column/.test(classroomCss),'timetable is a vertical list');
 assert(!/\.lockscreen \.classroom-schedule \.registered-schedule \{[^}]*auto-fit/.test(classroomCss),'one slot no longer stretches the full width (no auto-fit)');
 assert(/\.lockscreen \.classroom-schedule \.slot \.subject-title \{[^}]*font-size:20px/.test(classroomCss),'subject text is large');
 assert(/\.lockscreen \.classroom-schedule \.slot \{[^}]*display:flex; align-items:center/.test(classroomCss),'each period is one row: period label + subject');
});
test('시간표가 없어도 오른쪽 칸을 숨기지 않고 빈 상태를 한 줄로 보여 준다',()=>{
 assert(classroomJs.includes('오늘 시간표가 아직 없습니다'),'empty timetable shows a one-line empty state');
 assert(!classroomCss.includes(':has(.registered-schedule:empty)'),'empty timetable no longer hides the section');
 assert(classroomCss.includes('.classroom-schedule-empty'),'empty-state style exists');
});
test('공지는 상한까지만 늘어나고 넘치면 안에서 스크롤되어 학생 카드를 밀지 않는다',()=>{
 assert(/\.lockscreen \.class-announcement \{[^}]*max-height:32vh; overflow-y:auto/.test(classroomCss),'announcement is capped and scrolls inside');
 assert(!/\.lockscreen \.class-announcement \{[^}]*max-height:none/.test(classroomCss),'announcement cap is not disabled anywhere');
});
test('점수 카드는 고정 높이이고 규칙이 많아도 안에서 스크롤된다',()=>{
 const card=classroomCss.match(/#app \.classroom-side \.class-score-classroom \{[^}]*height:(\d+)px/);
 assert(card,'score card has a fixed height');
 assert(Number(card[1])<=240,`score card height ${card[1]}px`);
 assert(/\.class-score-rules \{[^}]*overflow-y:auto/.test(commonCss),'rules scroll inside the card');
});
test('좁은 화면에서는 공지, 점수·시간표, 학생 카드 순으로 쌓인다',()=>{
 const narrow=classroomCss.slice(classroomCss.indexOf('@media(max-width:640px)'));
 assert(narrow.includes('.classroom-main,.classroom-side { display:contents; }'),'columns flatten so children can be reordered');
 assert(/\.lockscreen \.class-announcement \{ order:1; \}/.test(narrow),'announcement first on narrow screens');
 assert(/#app \.classroom-side \.class-score-classroom \{ order:2;/.test(narrow),'score card second on narrow screens');
 assert(/\.lockscreen \.classroom-side \.classroom-schedule \{ order:3; \}/.test(narrow),'timetable third on narrow screens');
 assert(/\.lockscreen \.students\.classroom-students \{ order:5; \}/.test(narrow),'student cards last on narrow screens');
});
