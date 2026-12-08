import {test} from 'node:test';
import assert from 'node:assert/strict';
import {PerspectiveCamera,Group,Vector3,SRGBColorSpace,LinearFilter,LinearMipmapLinearFilter} from '../vendor/coupon-three-0.180.0.js';
import {revealedCardPose,CARD_WIDTH,CARD_HEIGHT,TICKET_WIDTH,TICKET_HEIGHT,TICKET_NAME_SIZE,TICKET_CATEGORY_SIZE,TICKET_INK,createTicketTexture} from '../js/components/coupon-card.js';
import {createCouponModel} from '../js/components/coupon-model.js';
import {ticketTextLines,ticketTextLayout} from '../js/components/coupon-paper.js';

test('공개된 카드는 화면 정면을 향해 커지고 모든 폭에서 장면 안에 들어온다',()=>{
 for(const viewport of [320,360,375,412,414,768,1024,1280,1440,1920]){
  const width=Math.min(viewport-48,680);
  const camera=new PerspectiveCamera(34,width/440,.1,60),gift=new Group();camera.position.set(.48,.32,1).normalize().multiplyScalar(Math.max(8.8,8.3/camera.aspect));camera.lookAt(0,-.08,0);camera.updateProjectionMatrix();gift.position.y=-.23;gift.rotation.set(.06,.1,0);
  const pose=revealedCardPose(camera,gift),card=new Group();gift.add(card);card.position.copy(pose.position);card.quaternion.copy(pose.quaternion);gift.updateMatrixWorld(true);
  const points=[[-1,-1],[-1,1],[1,-1],[1,1]].map(([x,y])=>card.localToWorld(new Vector3(x*CARD_WIDTH/2,y*CARD_HEIGHT/2,.035)).project(camera));
  assert(points.every(p=>Math.abs(p.x)<.95&&Math.abs(p.y)<.93));const w=(Math.max(...points.map(p=>p.x))-Math.min(...points.map(p=>p.x)))/2,h=(Math.max(...points.map(p=>p.y))-Math.min(...points.map(p=>p.y)))/2;assert(w>.91||h>.89);
  const normal=new Vector3(0,0,1).applyQuaternion(card.getWorldQuaternion(card.quaternion.clone())),towards=camera.getWorldDirection(new Vector3()).negate();assert(normal.dot(towards)>.9999);assert(w*width*TICKET_NAME_SIZE/TICKET_WIDTH>28);assert(w*width*TICKET_CATEGORY_SIZE/TICKET_WIDTH>16);
 }
});
test('인쇄 해상도는 가로·세로 두 배이며 상품명과 분류 모두 진하고 큰 활자를 사용한다',()=>{assert(TICKET_WIDTH>=2560&&TICKET_HEIGHT>=3200);assert.equal(TICKET_INK,'#1a120b');assert(TICKET_NAME_SIZE/TICKET_WIDTH>=.13);assert(TICKET_CATEGORY_SIZE/TICKET_WIDTH>=.075);});
test('인쇄 텍스처는 밉맵과 삼선형 축소 필터, 기기가 지원하는 최대 이방성 필터로 글씨를 지킨다',()=>{
 for(const max of [1,4,8,16,32]){const map=createTicketTexture({width:TICKET_WIDTH,height:TICKET_HEIGHT},max);try{assert.equal(map.colorSpace,SRGBColorSpace);assert.equal(map.minFilter,LinearMipmapLinearFilter);assert.equal(map.magFilter,LinearFilter);assert.equal(map.generateMipmaps,true);assert.equal(map.anisotropy,max);}finally{map.dispose();}}
 assert.equal(createTicketTexture(null),null);
});
test('큰 선물명은 단어를 우선해 나누고 긴 단어도 카드 폭과 줄 수를 지킨다',()=>{
 const ctx={measureText:text=>({width:Array.from(text).length*100})};
 assert.deepEqual(ticketTextLines(ctx,'우리 반 보드게임 쿠폰',1024,4),['우리 반 보드게임','쿠폰']);
 const long=ticketTextLines(ctx,'아주긴선물의이름'.repeat(20),1024,4);assert.equal(long.length,4);assert(long[3].endsWith('…'));assert(long.every(line=>ctx.measureText(line).width<=1024));
});
test('짧거나 긴 상품명·두 줄 분류가 메달과 서로 겹치지 않고 카드 안에서 줄바꿈한다',()=>{
 const ctx={font:'',measureText(text){const size=Number(this.font.match(/(\d+)px/)[1]);return {width:Array.from(text).reduce((w,c)=>w+size*(/\s/u.test(c)?.3:1),0)};}};
 for(const itemName of ['책갈피','우리 반 보드게임 쿠폰','아주긴선물의이름'.repeat(20)])for(const itemCategory of ['혜택','친구와 함께 누리는 아주 긴 선물 분류']){
  const layout=ticketTextLayout(ctx,{itemName,itemCategory},'sans-serif'),{name,category}=layout;
  assert(name.lines.length<=4&&category.lines.length<=2);assert(name.firstY-name.size/2>1000);assert(name.firstY+(name.lines.length-1)*name.lineHeight+name.size/2<category.firstY-category.size/2);assert(category.firstY+(category.lines.length-1)*category.lineHeight+category.size/2<3000);
  for(const [group,width] of [[name,2160],[category,2080]]){ctx.font='900 '+group.size+'px sans-serif';assert(group.lines.every(line=>ctx.measureText(line).width<=width));}
 }
});
test('인쇄면은 sRGB·이방성 필터·자체 확산 보정으로 상자 그림자에 묻히지 않는다',()=>{
 const source={width:TICKET_WIDTH,height:TICKET_HEIGHT},model=createCouponModel({ticket:source,grain:source},{maxAnisotropy:16});try{const face=model.card.getObjectByName('printed-gift-name'),m=face.material;assert.equal(m.map.colorSpace,SRGBColorSpace);assert.equal(m.map.anisotropy,16);assert.equal(m.map.minFilter,LinearMipmapLinearFilter);assert.equal(m.map.magFilter,LinearFilter);assert.equal(m.map.generateMipmaps,true);assert.equal(m.bumpMap,null);assert(model.card.getObjectByName('thick-cotton-stock').material.bumpMap);assert.equal(m.emissiveMap,m.map);assert(m.emissiveIntensity>=.3);assert.equal(m.toneMapped,false);assert.equal(face.receiveShadow,false);}finally{model.dispose();}
});
