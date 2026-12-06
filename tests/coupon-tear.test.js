import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createTearSheet,createPeelGesture,tearShape,paperPoint,REVEAL_AREA,TEAR_DISTANCE} from '../js/components/coupon-tear.js';
test('클릭·정지·짧은 젖힘은 찢어진 면적을 늘리지 않는다',()=>{
 const sheet=createTearSheet(),g=createPeelGesture({x:150,y:180});g.move({x:150,y:180});assert.equal(g.polygon,null);g.move({x:190,y:180});assert(g.polygon);assert.equal(g.canTear,false);assert.equal(sheet.coverage,0);assert.equal(sheet.cuts.length,0);
});
test('기본 조각은 얇은 경로가 아닌 큰 다각형이며 방향별 윤곽이 안정적이다',()=>{
 const from={x:150,y:180},short=tearShape(from,{x:180,y:180}),long=tearShape(from,{x:450,y:180});assert.deepEqual(short,long);
 for(const to of [{x:280,y:60},{x:40,y:300},{x:10,y:10},{x:280,y:340}]){const poly=tearShape(from,to),xs=poly.map(p=>p.x),ys=poly.map(p=>p.y);assert(Math.max(...xs)-Math.min(...xs)>130);assert(Math.max(...ys)-Math.min(...ys)>130);assert(poly.length>50);}
});
test('150px를 넘어도 진행률과 찢김 영역이 계속 커지고 놓기 전 면적은 커밋하지 않는다',()=>{
 for(const origin of [{x:150,y:180},{x:0,y:0},{x:300,y:360},{x:45,y:50}])for(const [dx,dy] of [[1,0],[-1,0],[0,1],[0,-1],[.6,.8]]){
  const g=createPeelGesture(origin),sheet=createTearSheet();let previous=0;
  for(const distance of [80,180,300,450]){const result=g.move({x:origin.x+dx*distance,y:origin.y+dy*distance}),sample=createTearSheet();sample.commit(result.polygon);assert(sample.coverage>previous);previous=sample.coverage;assert.equal(sheet.coverage,0);assert.equal(sheet.cuts.length,0);assert.equal(result.progress,distance/110);assert(result.polygon.every(p=>p.x>=0&&p.x<=300&&p.y>=0&&p.y<=360));}
  assert(g.progress>4);sheet.commit(g.polygon);assert(sheet.coverage>.58);
 }
});
test('길게 젖힌 영역은 뒤로 움직여도 여러 경로 조각으로 누적되거나 축소되지 않는다',()=>{
 const g=createPeelGesture({x:150,y:180});g.move({x:450,y:180});const large=g.polygon;g.move({x:180,y:180});assert.equal(g.polygon,large);assert.equal(g.canTear,false);
});
test('한 드래그는 구부러진 경로를 따라 여러 조각을 지우지 않고 최초 한 조각을 잡는다',()=>{
 const g=createPeelGesture({x:100,y:100}),first=g.move({x:125,y:105}),axis=first.axis;const piece=g.polygon;for(const p of [{x:180,y:100},{x:120,y:200},{x:100,y:90}])assert.equal(g.move(p).axis,axis,'접힘 방향은 종이에 고정');assert.equal(g.polygon,piece);assert.equal(g.canTear,false);
});
test('50px 기준은 CSS 배율을 반영하며 손을 놓기 전에는 커밋하지 않는다',()=>{
 assert.equal(TEAR_DISTANCE,50);const g=createPeelGesture({x:100,y:100},.5),sheet=createTearSheet();g.move({x:199,y:100});assert.equal(g.canTear,false);g.move({x:200,y:100});assert.equal(g.canTear,true);assert.equal(sheet.coverage,0);sheet.commit(g.polygon);assert(sheet.coverage>.13&&sheet.coverage<.2);
});
test('서로 다른 큰 조각 4~6개로 58% 이상 공개하며 면적은 합집합이다',()=>{
 const sheet=createTearSheet();assert.equal(REVEAL_AREA,.58);let count=0;
 for(const [x,y,dx,dy] of [[45,50,-100,-50],[255,50,100,-50],[45,310,-100,50],[255,310,100,50],[150,180,80,0],[150,100,0,-100]]){sheet.commit(tearShape({x,y},{x:x+dx,y:y+dy}));count++;if(sheet.complete)break;}
 assert(count>=4&&count<=6);assert(sheet.coverage>=.58&&sheet.coverage<=1);
});
test('이미 뜯은 조각은 다시 집계하지 않고 빈 구멍은 잡을 수 없다',()=>{
 const sheet=createTearSheet(),piece=tearShape({x:150,y:180},{x:250,y:180});sheet.commit(piece);const value=sheet.coverage;for(let i=0;i<100;i++)sheet.commit(piece);assert.equal(sheet.coverage,value);assert.equal(sheet.cuts.length,1);assert.equal(sheet.hasPaper({x:150,y:180}),false);assert.equal(sheet.hasPaper({x:10,y:10}),true);
});
test('좌표·잘못된 조각 검증과 움직임 없는 입력 방어',()=>{
 assert.deepEqual(paperPoint(-100,500),{x:0,y:360});assert.deepEqual(paperPoint(NaN,Infinity),{x:0,y:0});const sheet=createTearSheet();assert.equal(sheet.commit(null),null);assert.equal(sheet.commit([{x:NaN,y:2},{x:0,y:0},{x:2,y:2}]),null);assert.equal(tearShape({x:0,y:0},{x:0,y:0}).length,0);
});
