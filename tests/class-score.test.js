import {test} from 'node:test';
import assert from 'node:assert/strict';
import * as C from '../js/core.js';
import {refreshClassScoreWeek} from '../js/shared/class-score-sync.js';
const monday='2026-12-07',friday='2026-12-11',nextMonday='2026-12-14';
function fixture(){
 let d=C.initialDB();d.students=[{id:'s',no:1,name:'가온'}];d.records=[{id:C.uid(),studentIds:['s'],date:monday,kind:'칭찬',areas:['학습'],text:'개인 기록',createdAt:'2026-12-07T00:00:00Z'}];
 return C.applyOps(d,C.classScoreSettingsOps(d,{enabled:true,startScore:17,bands:C.DEFAULT_CLASS_SCORE_BANDS.map((band,i)=>({...band,rule:`규칙 ${i+1}`}))},monday));
}
const score=d=>d.settings[0].classScore;
const save=(d,c)=>C.applyOps(d,[{table:'settings',id:'main',data:{...d.settings[0],classScore:c}}]);
test('학급 점수 기본값은 끔/17점/빈 문구의 6개 초안이며 개인 별·포인트와 분리된다',()=>{
 const defaults=C.classScoreConfig({},monday);assert.equal(defaults.enabled,false);assert.equal(defaults.startScore,17);assert.deepEqual(defaults.bands.map(b=>[b.min,b.max]),[[21,21],[20,20],[15,19],[10,14],[5,9],[0,4]]);assert(defaults.bands.every(b=>b.rule===''));assert.equal(C.classScoreStudentSnapshot({},monday),null);
 let d=fixture(),before=structuredClone(d);d=C.applyOps(d,C.classScoreAdjustOps(d,1,'',monday,'2026-12-07T02:00:00Z'));assert.equal(score(d).current.score,18);assert.deepEqual(d.students,before.students);assert.deepEqual(d.records,before.records);assert.deepEqual(d.economy_tx,before.economy_tx);assert.deepEqual(C.scores(d,'s','',friday),C.scores(before,'s','',friday));assert.equal(C.studentBalance(d,'s'),C.studentBalance(before,'s'));assert.equal(before.settings[0].classScore.current.score,17);
});
test('요일·연도 경계는 한국 날짜의 월요일을 기준으로 계산한다',()=>{
 for(const date of [monday,friday,'2026-12-12','2026-12-13'])assert.equal(C.classScoreWeekStart(date),monday);assert.equal(C.classScoreWeekStart('2027-01-01'),'2026-12-28');assert.equal(C.classScoreWeekStart(nextMonday),nextMonday);
 for(const date of ['2026-02-30','no-date',null])assert.throws(()=>C.classScoreWeekStart(date),/날짜/);
});
test('빈 문구·실수·잘못된 타입·겹침·중간 빈틈은 저장과 백업에서 거부한다',()=>{
 const d=fixture(),valid=score(d),cases=[null,{}, {...valid,enabled:'true'},{...valid,startScore:17.5},{...valid,current:{...valid.current,weekStart:'2026-12-08'}},{...valid,bands:[]},{...valid,bands:valid.bands.map((b,i)=>i===0?{...b,rule:'  '}:b)},{...valid,bands:valid.bands.map((b,i)=>i===0?{...b,rule:'가'.repeat(81)}:b)},{...valid,bands:valid.bands.map((b,i)=>i===0?{...b,min:20}:b)},{...valid,bands:valid.bands.map((b,i)=>i===0?{...b,min:22,max:22}:b)},{...valid,bands:valid.bands.map((b,i)=>i===0?{...b,min:22,max:21}:b)},{...valid,bands:valid.bands.map((b,i)=>i===0?{...b,min:'21'}:b)},{...valid,applied:{weekStart:monday,bandIndex:6,fromScore:17}},{...valid,pending:{weekStart:nextMonday,bandIndex:1.5,fromScore:20}},{...valid,history:[{weekStart:monday,finalScore:17},{weekStart:monday,finalScore:18}]},{...valid,current:{...valid.current,log:[{at:'2026-02-30T10:00:00Z',delta:1,memo:''}]}}];
 for(const invalid of cases){assert.throws(()=>save(d,invalid));const backup=structuredClone(d);backup.settings[0].classScore=invalid;assert.throws(()=>C.validateBackup({app:'startoday',version:1,data:backup}));}
 assert.deepEqual(C.validateBackup({app:'startoday',version:1,data:d}).settings[0].classScore,valid);
});
test('구간의 저장 순서는 유지하고 빈틈 없는 임의 순서·음수 구간도 허용한다',()=>{
 const d=fixture(),config=score(d);config.bands=[{min:0,max:4,rule:'기본'},{min:-10,max:-1,rule:'연습'},{min:5,max:30,rule:'선택'}];assert.deepEqual(C.validateClassScore(config).bands,config.bands);assert.equal(C.classScoreBand(config,0).rule,'기본');assert.equal(C.classScoreBand(config,-2).rule,'연습');assert.equal(C.classScoreBand(config,31),null);
});
test('구간 밖의 점수도 누적하며 적용 규칙과 확정 대상을 혼동하지 않는다',()=>{
 let d=fixture();score(d).current.score=21;d=C.applyOps(d,C.classScoreAdjustOps(d,1,'계속 기록',friday));assert.equal(score(d).current.score,22);assert.equal(score(d).applied,null);assert.equal(C.classScoreBand(score(d)),null);assert.throws(()=>C.classScoreConfirmOps(d,friday),/구간/);
});
test('누적 점수 변경은 적용/예약 규칙을 바꾸지 않고 최근 50건만 남긴다',()=>{
 let d=fixture();score(d).applied={weekStart:monday,bandIndex:3,fromScore:14};const applied=structuredClone(score(d).applied);
 for(let i=0;i<60;i++)d=C.applyOps(d,C.classScoreAdjustOps(d,i%2?-1:1,i===59?'  정리 활동  ':'',monday,`2026-12-07T02:00:${String(i).padStart(2,'0')}Z`));
 assert.equal(score(d).current.score,17);assert.equal(score(d).current.log.length,50);assert.equal(score(d).current.log.at(-1).memo,'정리 활동');assert.deepEqual(score(d).applied,applied);assert.equal(score(d).pending,null);
 for(const date of ['2026-12-12','2026-12-13'])assert.throws(()=>C.classScoreAdjustOps(d,1,'',date),/월요일부터 금요일/);assert.throws(()=>C.classScoreAdjustOps(d,2,'',monday),/1점/);assert.throws(()=>C.classScoreAdjustOps(d,1,'가'.repeat(201),monday),/200자/);
});
test('금요일 확정은 다음 주 예약만 만들고 그날과 주말에는 기존 적용 규칙을 유지한다',()=>{
 let d=fixture();score(d).applied={weekStart:monday,bandIndex:3,fromScore:14};const old=structuredClone(score(d).applied);d=C.applyOps(d,C.classScoreConfirmOps(d,friday));
 assert.deepEqual(score(d).applied,old);assert.deepEqual(score(d).pending,{weekStart:nextMonday,bandIndex:2,fromScore:17});assert.deepEqual(score(d).history,[{weekStart:monday,finalScore:17}]);
 for(const date of [friday,'2026-12-12','2026-12-13'])assert.deepEqual(C.classScoreForDate(d.settings[0],date).applied,old);
 d=C.applyOps(d,C.classScoreAdjustOps(d,1,'추가 기록',friday));assert.equal(score(d).pending.fromScore,17);d=C.applyOps(d,C.classScoreConfirmOps(d,friday));assert.equal(score(d).pending.fromScore,18);assert.equal(score(d).history.length,1);assert.deepEqual(score(d).applied,old);
 assert.throws(()=>C.classScoreConfirmOps(d,monday),/금요일/);score(d).current.score=22;assert.throws(()=>C.classScoreConfirmOps(d,friday),/맞는 구간/);
});
test('월요일은 누적 점수를 초기화하고 직접 예약한 규칙만 적용하며 반복 실행은 무변경이다',()=>{
 let d=fixture();d=C.applyOps(d,C.classScoreAdjustOps(d,1,'',friday));d=C.applyOps(d,C.classScoreConfirmOps(d,friday));const pending=structuredClone(score(d).pending);
 assert.equal(C.classScoreForDate(d.settings[0],nextMonday).current.score,17);assert.equal(score(d).current.score,18);
 d=C.applyOps(d,C.classScoreRolloverOps(d,nextMonday));assert.deepEqual(score(d).current,{weekStart:nextMonday,score:17,log:[]});assert.deepEqual(score(d).applied,pending);assert.equal(score(d).pending,null);assert.deepEqual(score(d).history,[{weekStart:monday,finalScore:18}]);assert.deepEqual(C.classScoreRolloverOps(d,nextMonday),[]);assert.deepEqual(C.classScoreRolloverOps(d,monday),[]);
 const old=structuredClone(score(d).applied);d=C.applyOps(d,C.classScoreRolloverOps(d,'2026-12-21'));assert.deepEqual(score(d).applied,old);
 const noConfirmation=fixture();score(noConfirmation).current.score=21;const fresh=C.applyOps(noConfirmation,C.classScoreRolloverOps(noConfirmation,nextMonday));assert.equal(score(fresh).applied,null);assert.equal(score(fresh).pending,null);
});
test('오래 접속하지 않아도 예약만 승계하며 이력은 최근 60건으로 제한한다',()=>{
 let d=fixture();d=C.applyOps(d,C.classScoreConfirmOps(d,friday));const pending=structuredClone(score(d).pending);d=C.applyOps(d,C.classScoreRolloverOps(d,'2027-01-04'));assert.deepEqual(score(d).applied,pending);assert.equal(score(d).current.weekStart,'2027-01-04');
 d=fixture();for(let i=1;i<=70;i++)d=C.applyOps(d,C.classScoreRolloverOps(d,C.addDays(monday,7*i)));assert.equal(score(d).history.length,60);assert.equal(new Set(score(d).history.map(row=>row.weekStart)).size,60);
});
test('설정 저장은 진행 점수/적용·예약을 보존하고 시작 점수 변경은 다음 주부터 사용한다',()=>{
 let d=fixture();d=C.applyOps(d,C.classScoreConfirmOps(d,friday));const prior=structuredClone(score(d));d=C.applyOps(d,C.classScoreSettingsOps(d,{enabled:true,startScore:12,bands:score(d).bands},friday));assert.deepEqual(score(d).current,prior.current);assert.deepEqual(score(d).applied,prior.applied);assert.deepEqual(score(d).pending,prior.pending);assert.equal(C.classScoreForDate(d.settings[0],nextMonday).current.score,12);
 d=C.applyOps(d,C.classScoreSettingsOps(d,{enabled:false,startScore:12,bands:score(d).bands},friday));assert.deepEqual(C.classScoreRolloverOps(d,nextMonday),[]);assert.equal(C.classScoreStudentSnapshot(d.settings[0],nextMonday),null);
});
test('구간 삭제·순서 변경은 확정 당시 점수로 연결을 유지하며 과거 주에는 새 점수를 쓰지 않는다',()=>{
 let d=fixture();score(d).applied={weekStart:monday,bandIndex:3,fromScore:14};d=C.applyOps(d,C.classScoreConfirmOps(d,friday));const bands=score(d).bands.slice(1).reverse();d=C.applyOps(d,C.classScoreSettingsOps(d,{enabled:true,startScore:17,bands},friday));assert.equal(score(d).bands[score(d).applied.bandIndex].rule,'규칙 4');assert.equal(score(d).bands[score(d).pending.bandIndex].rule,'규칙 3');assert.equal(score(d).applied.fromScore,14);assert.equal(score(d).pending.fromScore,17);
 d=C.applyOps(d,C.classScoreRolloverOps(d,nextMonday));assert.throws(()=>C.classScoreAdjustOps(d,1,'',friday),/이전 날짜/);assert.throws(()=>C.classScoreConfirmOps(d,friday),/이전 날짜/);
});
test('학생 읽기 응답은 공개 점수와 현재 적용 규칙만 담고 메모·이력·다음 주 예약은 내리지 않는다',()=>{
 let d=fixture();d=C.applyOps(d,C.classScoreAdjustOps(d,1,'교사만 보는 사유',friday));d=C.applyOps(d,C.classScoreConfirmOps(d,friday));let publicData=C.classScoreStudentSnapshot(d.settings[0],friday);assert.equal(publicData.current.score,18);assert.equal(publicData.applied,null);assert(!JSON.stringify(publicData).includes('교사만'));assert.equal(publicData.pending,undefined);assert.equal(publicData.history,undefined);assert.equal(publicData.current.log,undefined);
 publicData=C.classScoreStudentSnapshot(d.settings[0],nextMonday);assert.equal(publicData.current.score,17);assert.deepEqual(publicData.applied,score(d).pending);
});
test('자동 주간 갱신은 교사의 완전한 현재 학년도에서만 쓰고 모달/학생/보관 연도는 건드리지 않는다',async()=>{
 const make=()=>({db:fixture(),mode:'demo',classId:'demo',busy:false,commit:async function(factory){this.busy=true;try{this.db=C.applyOps(this.db,factory(this.db));}finally{this.busy=false;}}});
 for(const [storePatch,state] of [[{partial:true},{}],[{archiveYear:2025},{}],[{busy:true},{}],[{mode:'none'},{}],[{syncLoading:true},{}],[{}, {studentUser:{id:'s'}}],[{}, {impersonatingStudentId:'s'}],[{}, {viewMode:'student'}]]){
  const store=Object.assign(make(),storePatch),before=structuredClone(store.db);assert.equal(await refreshClassScoreWeek(store,state,{date:nextMonday}),false);assert.deepEqual(store.db,before);
 }
 const store=make();assert.equal(await refreshClassScoreWeek(store,{}, {date:nextMonday,canApply:()=>false}),false);assert.equal(await refreshClassScoreWeek(store,{}, {date:nextMonday}),true);assert.equal(score(store.db).current.weekStart,nextMonday);assert.equal(await refreshClassScoreWeek(store,{}, {date:nextMonday}),false);
 const racing=make(),studentState={};racing.commit=async factory=>{studentState.studentUser={id:'s'};racing.db=C.applyOps(racing.db,factory(racing.db));};await refreshClassScoreWeek(racing,studentState,{date:nextMonday});assert.equal(score(racing.db).current.weekStart,monday);
});
