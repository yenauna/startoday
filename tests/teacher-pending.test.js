import {test} from 'node:test';
import assert from 'node:assert/strict';
import {teacherPending} from '../js/shared/teacher-pending.js';
test('대기 합계는 미처리 요청·미확인 신고·대기 노래만 포함한다',()=>{
 const d={praiseCenter:{requests:[{id:'a',status:'pending'},{id:'b',status:'approved'},{id:'c',status:'rejected'}],reports:[{id:'r',status:'received'},{id:'s',status:'checked'}]},songRequests:[{id:'song',status:'pending'},{id:'done',status:'played'},{id:'no',status:'rejected'}]};
 assert.deepEqual(teacherPending(d),{praise:1,reports:1,songs:1,books:0,records:2,total:3});
 d.praiseCenter.requests[0].status='approved';d.praiseCenter.reports[0].status='checked';d.songRequests[0].status='played';assert.equal(teacherPending(d).total,0);
});
test('초기 부분 자료와 구형 로컬 데이터에서도 안전하게 집계한다',()=>{
 assert.equal(teacherPending({}).total,0);
 assert.equal(teacherPending({praise_requests:[{status:'pending'}],student_reports:[{status:'received'}],song_requests:[{status:'pending'}]}).total,3);
});
