import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createTearSheet,tearShape,paperPoint,REVEAL_AREA} from '../js/components/coupon-tear.js';
test('한 번 누름과 움직임 없는 입력은 면적을 늘리지 않음',()=>{
 const sheet=createTearSheet();assert.equal(sheet.coverage,0);assert.equal(sheet.complete,false);assert.equal(sheet.tear({x:10,y:20},{x:10,y:20}),null);assert.equal(sheet.coverage,0);assert.equal(sheet.cuts.length,0);
});
test('어느 방향의 실제 경로만 찢으며 가장자리는 불규칙하고 겹친 면적은 중복하지 않음',()=>{
 for(const to of [{x:280,y:60},{x:40,y:300},{x:10,y:10},{x:280,y:340}]){
  const sheet=createTearSheet(),from={x:150,y:180};const first=sheet.tear(from,to);assert(first.added>0);assert(first.coverage>0&&first.coverage<REVEAL_AREA);assert(first.polygon.length>8);
  assert(new Set(first.polygon.map(p=>p.x.toFixed(2))).size>5);
  const coverage=sheet.coverage,count=sheet.cuts.length;sheet.tear(from,to);assert.equal(sheet.coverage,coverage);assert.equal(sheet.cuts.length,count);
 }
});
test('여러 경로의 합집합 면적이 58% 이상일 때만 공개, 누적 면적은 100% 이하',()=>{
 const sheet=createTearSheet();assert.equal(REVEAL_AREA,.58);
 for(const y of [30,100,170,240,310]){
  const before=sheet.coverage;sheet.tear({x:0,y},{x:300,y});assert(sheet.coverage>=before);assert.equal(sheet.complete,sheet.coverage>=.58);
 }
 assert(sheet.complete);assert(sheet.coverage<=1);
});
test('이미 빈 곳을 반복해서 찢어도 공개 임계치를 우회하지 않음',()=>{
 const sheet=createTearSheet();for(let i=0;i<100;i++)sheet.tear({x:20,y:20},{x:280,y:20});assert(sheet.coverage<.2);assert.equal(sheet.complete,false);assert.equal(sheet.cuts.length,1);
});
test('좌표는 종이 안에 제한하고 모서리 밖의 넓이는 계산하지 않음',()=>{
 assert.deepEqual(paperPoint(-100,500),{x:0,y:360});assert.deepEqual(paperPoint(NaN,Infinity),{x:0,y:0});const sheet=createTearSheet();sheet.tear({x:-1000,y:-1000},{x:2000,y:2000});assert(sheet.coverage>0&&sheet.coverage<.4);assert.equal(tearShape({x:0,y:0},{x:0,y:0}).length,0);
});
