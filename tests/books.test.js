import {test} from 'node:test';
import assert from 'node:assert/strict';
import * as C from '../js/core.js';
import {teacherPending} from '../js/shared/teacher-pending.js';
import {teacherRoute} from '../js/shared/teacher-navigation.js';
import {squareTabs} from '../js/shared/student-tabs.js';
const fixture=()=>{const d=C.initialDB();d.students=[{id:'s1',no:1,name:'가온'},{id:'s2',no:2,name:'나래'},{id:'left',no:3,name:'전출',deletedAt:C.now()}];return d;};
const book=(id='book1',extra={})=>({id,title:'마음이 자라는 책 '+id,authors:'김작가',publisher:'책출판',isbn:'',thumbnail:'',contents:'함께 사는 이야기',summary:'가'.repeat(79)+' ',reflection:'나'.repeat(119)+' ',...extra});
const submit=(d,b=book(),sid='s1')=>C.applyOps(d,C.bookSubmitOps(d,sid,b));
const approve=(d,id)=>C.applyOps(d,C.bookReviewOps(d,'approve',{id,version:d.book_logs.find(b=>b.id===id).version}));
test('책 등록은 공백·줄바꿈·유니코드 글자 수를 포함한 범위를 양쪽에서 검사한다',()=>{
 assert.equal(C.bookTextLength('가 나\r\n😀'),5);
 for(const [key,min,max] of [['summary',80,100],['reflection',120,140]])for(const n of [min-1,max+1])assert.throws(()=>C.normalizeBook(book('x',{[key]:'가'.repeat(n)})),/공백 포함/);
 for(const [summary,reflection] of [[80,120],[100,140]])assert.doesNotThrow(()=>C.normalizeBook(book('x',{summary:' '.repeat(summary-1)+'가',reflection:'😀'.repeat(reflection)})));
 assert.throws(()=>C.normalizeBook(book('x',{summary:' '.repeat(80)})));
 assert.throws(()=>C.normalizeBook(book('x',{authors:''})));
});
test('한 권 승인은 별·잔액·칭찬을 늘리지 않고 대기 후 승인된 책장만 채운다',()=>{
 let d=submit(fixture());assert.equal(d.book_logs[0].status,'pending');assert.equal(C.bookProjection(d,'s1').shelf.books.length,0);
 d=approve(d,'book1');assert.equal(C.approvedBookCount(d,'s1'),1);assert.equal(d.records.length,0);assert.equal(d.economy_tx.length,0);assert.equal(C.scores(d,'s1','',C.today()).total,0);assert.equal(C.studentBalance(d,'s1'),0);assert.equal(C.bookProjection(d,'s1').shelf.books.length,1);
});
test('거절은 사유가 필요하고 다시 제출할 수 있지만 승인·대기는 중복 책을 막는다',()=>{
 let d=submit(fixture(),book('a',{isbn:'1234567890 9781234567890'}));
 assert.throws(()=>C.bookSubmitOps(d,'s1',book('b',{isbn:'9781234567890'})),/이미 제출/);
 assert.throws(()=>C.bookReviewOps(d,'reject',{id:'a',version:1,reason:''}),/사유/);
 d=C.applyOps(d,C.bookReviewOps(d,'reject',{id:'a',version:1,reason:'책 정보를 확인해 주세요.'}));
 assert.equal(C.bookProjection(d,'s2','s1').shelf.books.length,0);
 assert(!JSON.stringify(C.bookProjection(d,'s2')).includes('책 정보를 확인'));
 assert.doesNotThrow(()=>C.bookSubmitOps(d,'s1',book('b',{isbn:'9781234567890'})));
 assert.throws(()=>C.bookSubmitOps(d,'left',book()),/학생/);
});
test('친구 책장은 승인 책만, 다른 학생의 대기·거절·검토 사유와 내부 원장은 비공개다',()=>{
 let d=submit(fixture(),book('approved'));d=approve(d,'approved');d=submit(d,book('private-pending'));d=submit(d,book('private-rejected'));
 d=C.applyOps(d,C.bookReviewOps(d,'reject',{id:'private-rejected',version:1,reason:'비공개사유'}));
 const p=C.bookProjection(d,'s2','s1');assert.equal(p.mine.length,0);assert.equal(p.roster.length,2);assert.deepEqual(p.shelf.books.map(b=>b.id),['approved']);assert(!JSON.stringify(p).includes('private'));assert(!JSON.stringify(p).includes('비공개사유'));assert(!('studentId' in p.shelf.books[0]));assert.throws(()=>C.bookProjection(d,'s1','another-class'));
});
test('동일 제출·승인 재시도는 멱등하고 버전 충돌·학생 승인 우회는 거절한다',()=>{
 let d=submit(fixture());assert.deepEqual(C.bookSubmitOps(d,'s1',book()),[]);assert.throws(()=>C.bookSubmitOps(d,'s2',book()));assert.throws(()=>C.bookReviewOps(d,'approve',{id:'book1',version:0}),/변경/);assert.throws(()=>C.booksOps(d,'s1','approve',{id:'book1',version:1}),/교사/);
 d=approve(d,'book1');assert.deepEqual(C.bookReviewOps(d,'approve',{id:'book1',version:1}),[]);assert.throws(()=>C.bookReviewOps(d,'reject',{id:'book1',version:1,reason:'뒤늦은 요청'}),/이미 처리/);
});
test('15·30·45권만 일반 칭찬 +1과 월급 집계에 포함하며 재승인·원문 삭제에도 보상 중복이 없다',()=>{
 let d=fixture();
 for(let i=1;i<=46;i++){
  d=approve(submit(d,book('b'+i)),'b'+i);
  const count=Math.min(3,Math.floor(i/15));assert.equal(d.records.length,count);assert.equal(C.scores(d,'s1','',C.today()).total,count);assert.equal(d.book_awards.length,count);assert.equal(C.kingdomCounts(d,'s1').reading,i);
 }
 assert.deepEqual(d.records.map(r=>r.text),[15,30,45].map(n=>`책 읽고 간단한 독서기록문 남기기 ${n}권 달성`));
 assert(d.records.every(r=>r.kind==='칭찬'&&r.autoRef===null&&r.printIncluded===true));
 const salary=C.salaryPreview(d,d.settings[0]).rows.find(r=>r.studentId==='s1');assert.equal(salary.praise,3);
 assert.deepEqual(C.bookReviewOps(d,'approve',{id:'b45',version:1}),[]);
 d.records=[];d=approve(submit(d,book('b47')),'b47');assert.equal(d.records.length,0);assert.equal(d.book_awards.length,3);
});
test('독서 칭호는 별 분야 목표와 별개로 15·30·45권, 이름·아이콘 수정과 장착이 가능하다',()=>{
 let d=fixture();d.settings[0].titleGoal=3;
 for(let i=1;i<=15;i++)d=approve(submit(d,book('b'+i)),'b'+i);
 const cat=C.kingdomCatalog(C.kingdomCounts(d,'s1'),C.kingdomConfig(d)).find(x=>x.id==='reading');assert.deepEqual(cat.thresholds,[15,30,45]);assert.equal(cat.stage,1);
 d=C.applyOps(d,C.customTitleOps(d,{'reading:1':'책 친구'},{'reading:1':'book'}));d=C.applyOps(d,C.studentTitleOps(d,'s1','reading:1'));assert.match(C.kingdomBadge(d.students[0],C.kingdomCounts(d,'s1'),C.kingdomConfig(d)),/책 친구/);assert.throws(()=>C.studentTitleOps(d,'s1','reading:2'));
});
test('만화 경고는 제목·소개에서 계산하며 외부 이미지 주소는 허용한 HTTPS 표지만 사용한다',()=>{
 for(const word of ['만화','코믹','웹툰','코믹스'])assert.equal(C.normalizeBook(book('x',{contents:word})).comicWarning,true);
 assert.equal(C.normalizeBook(book('x',{comicWarning:true})).comicWarning,false);
 for(const url of ['javascript:alert(1)','http://search1.kakaocdn.net/a','https://evil.test/a','https://search1.kakaocdn.net@evil.test/a'])assert.equal(C.bookThumbnail(url),'');
 assert.equal(C.bookThumbnail('https://search1.kakaocdn.net/a'),'https://search1.kakaocdn.net/a');
});
test('백업·복구·자료 초기화는 책·달성 원장을 함께 다루며 교사 전용 구역과 대기 알림이 연결된다',()=>{
 let d=submit(fixture());const restored=C.validateBackup({app:'startoday',version:1,data:structuredClone(d)});assert.equal(restored.book_logs.length,1);assert.equal(teacherPending(d).books,1);assert.equal(teacherRoute('광장/책방 관리').squareSection,'books');assert(squareTabs(true,true).some(t=>t.key==='books'));assert(!squareTabs(true).some(t=>t.key==='books'));
 const cleared=C.applyOps(d,C.resetClassOps(d));assert.equal(cleared.book_logs.length,0);assert.equal(cleared.book_awards.length,0);
});

test('전출한 학생의 대기는 현재 학급의 교사 처리 알림에 남지 않는다',()=>{const d=fixture();d.book_logs=[{id:'past',studentId:'left',status:'pending'},{id:'current',studentId:'s1',status:'pending'}];assert.equal(teacherPending(d).books,1);});
