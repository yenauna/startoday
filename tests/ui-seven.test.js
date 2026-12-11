import {test} from 'node:test';
import assert from 'node:assert/strict';
import * as C from '../js/core.js';
import {SETTINGS_CATEGORIES,settingsCategoryFor} from '../js/shared/settings-navigation.js';
import {teacherRoute} from '../js/shared/teacher-navigation.js';
test('설정은 순서가 고정된 일곱 묶음이며 기존 카테고리 주소도 같은 묶음으로 이어진다',()=>{
 assert.deepEqual(SETTINGS_CATEGORIES,['반 정보','학생 명단','학사·과목','화면·경제 단위','기록·점수·칭호','아바타','데이터 백업']);
 for(const [old,next] of [['기본 정보','반 정보'],['학급 기본','반 정보'],['교실화면','화면·경제 단위'],['학사일정','학사·과목'],['과목·전담','학사·과목'],['분야 종류','기록·점수·칭호'],['학급 점수','기록·점수·칭호'],['칭호 관리','기록·점수·칭호']]){
  assert.equal(settingsCategoryFor(old),next);const route=teacherRoute('설정/'+old);assert.equal(route.settingsSection,next);assert.equal(route.hash,'설정/'+next);
 }
 assert.equal(teacherRoute('설정/모르는 값').hash,'설정');assert.equal(settingsCategoryFor(null),'반 정보');
});
test('화폐 단위는 기본값·검증·공개 설정 호환 경로를 공유하고 금액 계산을 바꾸지 않는다',()=>{
 assert.equal(C.pointUnit(), '포인트');
 for(const unit of ['콩','코인','달란트','P']){
  const d=C.initialDB();d.students=[{id:'s',no:1,name:'가온'}];d.settings[0]=C.withPointUnit(d.settings[0],unit);
  assert.equal(d.settings[0].randomCoupon.pointUnit,unit);assert.equal(C.pointUnit(d),unit);assert.equal(C.formatPoints(1200,d),'1,200'+unit);
  const student=C.studentEconomySnapshot(d,'s');assert.equal(C.pointUnit(student),unit);assert.equal(C.pointUnit({randomCoupon:student.randomCoupon}),unit);
  d.records=[{id:'r',kind:'칭찬',studentIds:['s'],areas:['학습'],date:C.today(),text:'학습 참여',createdAt:C.now()}];assert.equal(C.scores(d,'s','',C.today()).total,1);assert.equal(C.studentBalance(d,'s'),0);
  assert.equal(C.validateBackup({app:'startoday',version:1,data:d}).settings[0].pointUnit,unit);
 }
 for(const value of [null,123,[],{},'', ' '.repeat(4),'가'.repeat(13),'<script>','A&B','줄\n바꿈'])assert.throws(()=>C.validatePointUnit(value));
 assert.equal(C.pointUnit({pointUnit:'<b>'}),'포인트');assert.equal(C.pointUnit({randomCoupon:{pointUnit:'콩'}}),'콩');
});
