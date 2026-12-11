import {test} from 'node:test';
import assert from 'node:assert/strict';
import {teacherPending,pendingBadge} from '../js/shared/teacher-pending.js';
test('대기 합계는 미처리 칭찬요청·미확인 신고·책방·제출 과제만 센다(노래 신청 제외)',()=>{
 const d={praiseCenter:{requests:[{id:'a',status:'pending'},{id:'b',status:'approved'},{id:'c',status:'rejected'}],reports:[{id:'r',status:'received'},{id:'s',status:'checked'}]},songRequests:[{id:'song',status:'pending'},{id:'done',status:'played'},{id:'no',status:'rejected'}]};
 const pending=teacherPending(d);
 assert.deepEqual({...pending,total:undefined},{praise:1,reports:1,books:0,missions:0,records:2,total:undefined});
 assert.equal('songs' in pending,false,'노래 신청은 대시보드 대기 알림에서 뺀다');
 assert.equal(pending.total,2,'노래 신청은 합계에도 넣지 않는다');
 d.praiseCenter.requests[0].status='approved';d.praiseCenter.reports[0].status='checked';d.songRequests[0].status='played';assert.equal(teacherPending(d).total,0);
});
test('대기 배지는 양의 정수만 표시하며 0건과 비정상 입력을 숨긴다',()=>{
 for(const count of [0,-1,undefined,NaN,Infinity,'2','<img>',1.5])assert.equal(pendingBadge(count),'');
 assert.match(pendingBadge(12),/class="teacher-pending-count" aria-hidden="true">12<\/span>/);
});
test('책방 대기와 칭찬·신고 합계는 같은 원본에서 계산한다',()=>{
 const d={settings:[{songRequestsEnabled:false}],students:[{id:'a'},{id:'b',deletedAt:'2026-12-01'}],praise_requests:[{status:'pending'}],student_reports:[{status:'received'}],song_requests:[{status:'pending'}],book_logs:[{studentId:'a',status:'pending'},{studentId:'a',status:'approved'},{studentId:'b',status:'pending'},{studentId:'a',status:'pending',deletedAt:'2026-12-01'}]};
 const pending=teacherPending(d);
 assert.deepEqual({praise:pending.praise,reports:pending.reports,books:pending.books,records:pending.records,total:pending.total},{praise:1,reports:1,books:1,records:2,total:3});
 assert.equal('songs' in pending,false);
});
test('초기 부분 자료와 구형 로컬 데이터에서도 안전하게 집계한다',()=>{
 assert.equal(teacherPending({}).total,0);
 assert.equal(teacherPending({praise_requests:[{status:'pending'}],student_reports:[{status:'received'}],song_requests:[{status:'pending'}]}).total,2);
});
