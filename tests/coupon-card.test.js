import {test} from 'node:test';
import assert from 'node:assert/strict';
import {PerspectiveCamera,Group,Vector3,SRGBColorSpace} from '../vendor/coupon-three-0.180.0.js';
import {revealedCardPose,CARD_WIDTH,CARD_HEIGHT,TICKET_WIDTH,TICKET_HEIGHT,TICKET_NAME_SIZE,TICKET_INK} from '../js/components/coupon-card.js';
import {createCouponModel} from '../js/components/coupon-model.js';
import {ticketTextLines} from '../js/components/coupon-paper.js';

test('공개된 카드는 화면 정면을 향해 커지고 모든 폭에서 장면 안에 들어온다',()=>{
 for(const viewport of [320,360,375,412,414,768,1024,1280,1440,1920]){
  const width=Math.min(viewport-48,680);
  const camera=new PerspectiveCamera(34,width/440,.1,60),gift=new Group();camera.position.set(.48,.32,1).normalize().multiplyScalar(Math.max(8.8,8.3/camera.aspect));camera.lookAt(0,-.08,0);camera.updateProjectionMatrix();gift.position.y=-.23;gift.rotation.set(.06,.1,0);
  const pose=revealedCardPose(camera,gift),card=new Group();gift.add(card);card.position.copy(pose.position);card.quaternion.copy(pose.quaternion);gift.updateMatrixWorld(true);
  const points=[[-1,-1],[-1,1],[1,-1],[1,1]].map(([x,y])=>card.localToWorld(new Vector3(x*CARD_WIDTH/2,y*CARD_HEIGHT/2,.035)).project(camera));
  assert(points.every(p=>Math.abs(p.x)<.91&&Math.abs(p.y)<.87));const w=(Math.max(...points.map(p=>p.x))-Math.min(...points.map(p=>p.x)))/2,h=(Math.max(...points.map(p=>p.y))-Math.min(...points.map(p=>p.y)))/2;assert(w>.85||h>.82);
  const normal=new Vector3(0,0,1).applyQuaternion(card.getWorldQuaternion(card.quaternion.clone())),towards=camera.getWorldDirection(new Vector3()).negate();assert(normal.dot(towards)>.9999);assert(w*width*TICKET_NAME_SIZE/TICKET_WIDTH>20);
 }
});
test('선물명 텍스처는 고해상도·진한 잉크·큰 활자를 사용한다',()=>{assert(TICKET_WIDTH>=1024&&TICKET_HEIGHT>=1280);assert.equal(TICKET_INK,'#23170c');assert(TICKET_NAME_SIZE/TICKET_WIDTH>=.1);});
test('큰 선물명은 단어를 우선해 나누고 긴 단어도 카드 폭과 줄 수를 지킨다',()=>{
 const ctx={measureText:text=>({width:Array.from(text).length*100})};
 assert.deepEqual(ticketTextLines(ctx,'우리 반 보드게임 쿠폰',1024,4),['우리 반 보드게임','쿠폰']);
 const long=ticketTextLines(ctx,'아주긴선물의이름'.repeat(20),1024,4);assert.equal(long.length,4);assert(long[3].endsWith('…'));assert(long.every(line=>ctx.measureText(line).width<=1024));
});
test('인쇄면은 sRGB·이방성 필터·자체 확산 보정으로 상자 그림자에 묻히지 않는다',()=>{
 const model=createCouponModel({ticket:{width:TICKET_WIDTH,height:TICKET_HEIGHT}});try{const face=model.card.getObjectByName('printed-gift-name'),m=face.material;assert.equal(m.map.colorSpace,SRGBColorSpace);assert.equal(m.map.anisotropy,8);assert.equal(m.emissiveMap,m.map);assert(m.emissiveIntensity>=.3);assert.equal(m.toneMapped,false);assert.equal(face.receiveShadow,false);}finally{model.dispose();}
});
