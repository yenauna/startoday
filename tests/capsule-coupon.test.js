import {test} from 'node:test';
import assert from 'node:assert/strict';
import * as C from '../js/core.js';
import {createCapsuleWorld,stepCapsules,CAPSULE_RADIUS,SHOWCASE_CENTER_RADIUS,capsuleDropPose,capsuleShellPose} from '../js/components/capsule-physics.js';
import {createCapsuleModel} from '../js/components/capsule-model.js';
import {SRGBColorSpace,LinearFilter,LinearMipmapLinearFilter} from '../vendor/coupon-three-0.180.0.js';
import {TICKET_WIDTH,TICKET_HEIGHT} from '../js/components/coupon-card.js';

const config={enabled:true,title:'오늘의 선물',price:7};
function fixture(mode='box'){
 let d=C.initialDB();d.students=[{id:'s',name:'가온',no:1}];d.settings[0].randomCoupon={...config,openingMode:mode};d.shop_items=[{id:C.uid(),name:'책갈피',category:'물품',price:10,stock:3,randomCouponEligible:true}];return C.applyOps(d,C.teacherBalanceAdjustOps(d,'s',100));
}
test('개봉 연출은 예전 설정에서 선물 상자이며 두 모드만 검증·저장한다',()=>{
 assert.equal(C.randomCouponConfig({}).openingMode,'box');assert.equal(C.randomCouponConfig({randomCoupon:config}).openingMode,'box');assert.equal(C.validateRandomCouponConfig(config).openingMode,'box');
 for(const mode of ['box','capsule']){const d=fixture(),next=C.applyOps(d,[{table:'settings',id:'main',data:{...d.settings[0],randomCoupon:{...config,openingMode:mode}}}]);assert.equal(C.randomCouponConfig(next.settings[0]).openingMode,mode);assert.equal(C.studentEconomySnapshot(next,'s').randomCoupon.openingMode,mode);assert.equal(d.settings[0].randomCoupon.openingMode,'box');}
 for(const openingMode of ['',null,3,{},'unknown'])assert.throws(()=>C.validateRandomCouponConfig({...config,openingMode}),/개봉 연출/);
 assert.equal(C.randomCouponConfig({randomCoupon:{...config,openingMode:'unknown'}}).openingMode,'box');
});
test('연출 선택은 당첨·차감·재고·재시도 및 환불 불가에 영향을 주지 않는다',()=>{
 for(const mode of ['box','capsule']){const d=fixture(mode),id=C.uid(),next=C.applyOps(d,C.shopRandomCouponOps(d,'s',id,()=>0,7));assert.equal(C.studentBalance(next,'s'),93);assert.equal(next.shop_items[0].stock,2);assert.equal(next.economy_tx.at(-1).itemId,d.shop_items[0].id);assert.equal(next.economy_tx.at(-1).randomCoupon,true);assert.deepEqual(C.shopRandomCouponOps(next,'s',id,()=>{throw Error('must not redraw');}),[]);assert.throws(()=>C.shopRefundOps(next,'s',id,true),/랜덤 쿠폰으로 받은 선물은 환불할 수 없습니다/);}
});
test('쇼케이스는 56개 구체를 담고 모터·중력·벽·구체 충돌이 실제 위치를 바꾼다',()=>{
 const world=createCapsuleWorld(),initial=world.balls.map(b=>({...b})),prior=world.collisions;assert.equal(world.balls.length,56);
 for(let n=0;n<180;n++)stepCapsules(world,1/120,1);
 assert(world.collisions>prior);assert(world.balls.some((b,i)=>Math.hypot(b.x-initial[i].x,b.y-initial[i].y,b.z-initial[i].z)>.2));
 for(const b of world.balls){assert(Object.values(b).every(Number.isFinite));assert(Math.hypot(b.x,b.y,b.z)<=SHOWCASE_CENTER_RADIUS+1e-8);}
 for(let i=0;i<world.balls.length;i++)for(let j=i+1;j<world.balls.length;j++){const a=world.balls[i],b=world.balls[j];assert(Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z)>CAPSULE_RADIUS*2-.02);}
});
test('시뮬레이션은 결정적이며 잘못된 프레임 시간은 위치를 손상시키지 않는다',()=>{
 const a=createCapsuleWorld(),b=createCapsuleWorld();for(let i=0;i<30;i++){stepCapsules(a,.02,1);stepCapsules(b,.02,1);}assert.deepEqual(a,b);
 const before=JSON.stringify(a);for(const dt of [NaN,Infinity,-1,0])stepCapsules(a,dt);assert.equal(JSON.stringify(a),before);stepCapsules(a,100,NaN);assert(a.balls.every(b=>[b.x,b.y,b.z,b.vx,b.vy,b.vz].every(Number.isFinite)));
});
test('배출 경로는 앞쪽 포켓에 도착하고 캡슐은 위아래 셸로 열린다',()=>{
 assert.deepEqual(capsuleDropPose(-1),capsuleDropPose(0));assert.deepEqual(capsuleDropPose(2),capsuleDropPose(1));const a=capsuleDropPose(0),b=capsuleDropPose(.5),c=capsuleDropPose(1);assert(b.y<a.y&&c.y<b.y);assert(c.z>1);assert.equal(c.y,-2.1);assert(c.rx>Math.PI*2);
 const closed=capsuleShellPose(0),open=capsuleShellPose(1);assert.equal(closed.top.y,0);assert(open.top.y-open.bottom.y>.9);assert(open.top.rotation<0&&open.bottom.rotation>0);assert.equal(open.star,1);
});
test('머신은 투명 물리 유리·불투명 무늬 캡슐·입체 다이얼·둥근 포켓을 가진다',()=>{
 const m=createCapsuleModel();try{assert(m.globe.material.isMeshPhysicalMaterial);assert(m.globe.material.transmission>.8);assert(m.machine.getObjectByName('porcelain-body'));assert(m.machine.getObjectByName('dial-handle'));assert(m.machine.getObjectByName('capsule-pocket'));assert(m.machine.getObjectByName('pocket-rim'));
  m.updateCapsules(createCapsuleWorld());for(const list of m.batches){for(const n of list){assert(n.isInstancedMesh);assert.equal(n.count,14);assert.equal(n.material.opacity,1);assert.equal(n.material.transparent,false);assert.equal(n.material.transmission||0,0);}}
 }finally{m.dispose();}
});
test('실제 캡슐 인스턴스 행렬·회전·셸과 별 입자가 단계에 따라 변한다',()=>{
 const m=createCapsuleModel(),w=createCapsuleWorld();try{m.updateCapsules(w);const before=Array.from(m.batches[0][0].instanceMatrix.array);for(let i=0;i<30;i++)stepCapsules(w,.02,1);m.updateCapsules(w);assert.notDeepEqual(Array.from(m.batches[0][0].instanceMatrix.array),before);m.drop(1);assert(m.capsule.visible);assert.equal(m.capsule.position.y,-2.1);m.open(.5);assert(m.star.visible);assert(m.dust.visible);assert(m.top.position.y>m.bottom.position.y);m.open(1);assert.equal(m.star.visible,false);assert.equal(m.dust.visible,false);}finally{m.dispose();}
});
test('히트스톱은 캡슐을 웅크리게 하고 껍질과 카드는 늘었다 착 돌아온다',()=>{
 const m=createCapsuleModel();try{
  m.drop(1);m.brace(0);assert.equal(m.capsule.scale.y,1);
  m.brace(1);assert(m.capsule.scale.y<.92,`crouch ${m.capsule.scale.y}`);assert(m.capsule.scale.x>1);assert(Math.abs(m.capsule.position.x)>0);assert.equal(m.capsule.position.z,1.05);assert.equal(m.star.visible,false);
  m.brace(.4);assert(m.capsule.scale.y<1&&m.capsule.scale.y>m.capsule.scale.y+.0-.001);
  m.open(0);assert.equal(m.top.scale.y,1);assert.equal(m.top.scale.x,1);assert.equal(m.capsule.scale.y,1);assert.equal(m.capsule.position.x,0);assert.equal(m.capsule.position.z,1.05);
  m.open(.2);assert(m.top.scale.y>1.2&&m.bottom.scale.y>1.2,'늘어난 껍질');assert(m.top.scale.x<.9,'가는 껍질');
  m.open(.5);assert(m.dust.visible);
  m.open(1);assert.equal(m.top.scale.y,1);assert.equal(m.top.scale.x,1);assert.equal(m.bottom.scale.y,1);assert.equal(m.star.visible,false);
 }finally{m.dispose();}
});
test('카드 인쇄면은 선명한 공통 텍스처·조명 보정을 쓰고 자원을 해제한다',()=>{
 const source={width:TICKET_WIDTH,height:TICKET_HEIGHT},m=createCapsuleModel({ticket:source,grain:source},16);let disposed=0;const material=m.globe.material;material.addEventListener('dispose',()=>disposed++);const print=m.card.getObjectByName('printed-gift-name');assert.equal(print.material.map.colorSpace,SRGBColorSpace);assert.equal(print.material.map.anisotropy,16);assert.equal(print.material.map.minFilter,LinearMipmapLinearFilter);assert.equal(print.material.map.magFilter,LinearFilter);assert.equal(print.material.map.generateMipmaps,true);assert.equal(print.material.bumpMap,null);assert(m.card.getObjectByName('cotton-gift-stock').material.bumpMap);assert.equal(print.material.toneMapped,false);assert.equal(print.receiveShadow,false);assert(print.material.emissiveIntensity>=.3);m.dispose();assert.equal(disposed,1);assert.equal(m.machine.children.length,0);
});
