import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createCouponModel} from '../js/components/coupon-model.js';
import {paperRegions,paperGeometry,deformPaper,splitRemnants,anchorPaperInWorld} from '../js/components/coupon-geometry.js';
import {Scene,Vector3} from '../vendor/coupon-three-0.180.0.js';
import {tearShape} from '../js/components/coupon-tear.js';

const area=geometry=>{const p=geometry.attributes.position,index=geometry.index;let sum=0;for(let i=0;i<(index?.count||p.count);i+=3){const ids=[0,1,2].map(j=>index?index.getX(i+j):i+j);const [a,b,c]=ids.map(j=>[p.getX(j),p.getY(j)]);sum+=Math.abs((b[0]-a[0])*(c[1]-a[1])-(b[1]-a[1])*(c[0]-a[0]))/2;}return sum;};
test('상자 내부 깊이·카드 두께·새틴 리본·금박은 실제 3차원 PBR 메시다',()=>{
 const source={width:32,height:32},model=createCouponModel({grain:source,roughness:source,wrapping:source,back:source,ticket:source,tag:source});try{
  const walls=[],skins=[];model.gift.traverse(n=>{if(n.name==='box-wall')walls.push(n);if(n.name==='side-wrapping')skins.push(n);});assert.equal(walls.length,4);assert.equal(skins.length,4);
  walls.forEach(n=>{n.geometry.computeBoundingBox();assert(n.geometry.boundingBox.max.z-n.geometry.boundingBox.min.z>.7);assert(n.castShadow&&n.receiveShadow);});
  const stock=model.card.getObjectByName('thick-cotton-stock');stock.geometry.computeBoundingBox();assert(stock.geometry.boundingBox.max.z-stock.geometry.boundingBox.min.z>.06);
  assert(model.card.position.z<-.4);assert(model.cardMaterial.isMeshPhysicalMaterial);assert(model.cardMaterial.metalness>.8);
  assert(model.paper.map.isCanvasTexture&&model.paper.bumpMap.isCanvasTexture&&model.paper.roughnessMap.isCanvasTexture);assert(model.paper.roughness>.9&&model.paper.bumpScale>0);
  const loop=model.ribbons.getObjectByName('bow-loop-1'),p=loop.geometry.attributes.position,z=[];for(let i=0;i<p.count;i++)z.push(p.getZ(i));assert(Math.max(...z)-Math.min(...z)>.2);assert(loop.material.sheen>0&&loop.material.clearcoat>0);
 }finally{model.dispose();}
});
test('종이 구멍은 겹치는 조각을 합집합으로 잘라낸 실제 메시이고 경계값은 유한하다',()=>{
 const first=tearShape({x:70,y:100},{x:140,y:90}),second=tearShape({x:110,y:110},{x:185,y:90}),flat=paperGeometry(paperRegions()),one=paperGeometry(paperRegions([first])),both=paperGeometry(paperRegions([first,second]));
 try{assert(Math.abs(area(flat)-10.8)<.00001);assert(area(one)<area(flat));assert(area(both)<area(one));assert(area(both)>0);for(const g of [flat,one,both])assert([...g.attributes.position.array].every(Number.isFinite));
  const remnants=splitRemnants([first,second]).map(r=>paperGeometry(r));assert(Math.abs(remnants.reduce((n,g)=>n+area(g),0)-area(both))<.00001);remnants.forEach(g=>g.dispose());
 }finally{flat.dispose();one.dispose();both.dispose();}
});
test('드래그하면 종이 정점과 법선이 실제 깊이 방향으로 휘고 재질 길이를 늘리지 않는다',()=>{
 const origin={x:100,y:120},polygon=tearShape(origin,{x:170,y:120}),g=paperGeometry(paperRegions([],polygon),true),before=g.attributes.position.array.slice();
 try{deformPaper(g,polygon,{origin,progress:.95,dx:90,dy:-12});const p=g.attributes.position,n=g.attributes.normal,z=[];for(let i=0;i<p.count;i++){z.push(p.getZ(i));assert(Number.isFinite(n.getX(i)));}
  assert(Math.max(...z)-Math.min(...z)>.3);assert([...n.array].some(v=>v<-.1));
  for(let i=0;i<p.count;i+=3)for(const [a,b] of [[i,i+1],[i+1,i+2],[i+2,i]]){const length=Math.hypot(before[a*3]-before[b*3],before[a*3+1]-before[b*3+1]);assert(Math.hypot(p.getX(a)-p.getX(b),p.getY(a)-p.getY(b),p.getZ(a)-p.getZ(b))<=length+.002);}
 }finally{g.dispose();}
});
test('리본은 각 띠와 고리가 풀리며 이동하고 종이를 찢기 전 상자를 변경하지 않는다',()=>{
 const model=createCouponModel();try{const node=model.ribbons.getObjectByName('horizontal-ribbon-1'),before=node.geometry.attributes.position.array.slice(),stock=model.card.position.clone();model.ribbonProgress(.5);assert.notDeepEqual(node.geometry.attributes.position.array,before);assert.deepEqual(model.card.position,stock);assert(model.ribbons.visible);model.ribbonProgress(1);assert.equal(model.ribbons.visible,false);}finally{model.dispose();}
});
test('모션 축소·정지·원점 복귀에서도 종이의 모든 법선은 유한한 단위 벡터다',()=>{
 const origin={x:100,y:120},polygon=tearShape(origin,{x:170,y:120}),g=paperGeometry(paperRegions([],polygon),true);
 try{for(const pose of [{origin,progress:0,dx:80,dy:0},{origin,progress:.8,dx:0,dy:0}]){deformPaper(g,polygon,pose);const normal=g.attributes.normal;for(let i=0;i<normal.count;i++){const length=Math.hypot(normal.getX(i),normal.getY(i),normal.getZ(i));assert(Number.isFinite(length));assert(Math.abs(length-1)<.00001);}}}finally{g.dispose();}
});
test('종이 미리보기는 취소 가능하며 남는 조각도 3차원 메시로 보존된다',()=>{
 const model=createCouponModel(),origin={x:60,y:80},polygon=tearShape(origin,{x:130,y:80}),pose={origin,progress:.8,dx:80,dy:0};try{
  model.updatePaper([],polygon,pose);model.updatePaper([]);assert.equal(model.scraps.length,0);
  const part=model.detach([],polygon,pose);assert(part.children.some(c=>c.isMesh));assert.equal(model.scraps.length,1);model.updatePaper([polygon]);model.remaining([polygon]);assert.equal(model.scraps.length,7);
 }finally{model.dispose();}
});
test('떨어진 종이는 월드 좌표를 보존하고 상자를 기울여도 바닥에서 움직이지 않으며 해제 시 제거된다',()=>{
 const model=createCouponModel(),scene=new Scene(),origin={x:60,y:80},polygon=tearShape(origin,{x:130,y:80}),part=model.detach([],polygon,{origin,progress:.8,dx:80,dy:0});scene.add(model.gift);model.gift.position.set(.1,-.23,.2);model.gift.rotation.set(.09,.14,0);scene.updateMatrixWorld(true);
 const face=part.children.find(c=>c.isMesh),point=new Vector3().fromBufferAttribute(face.geometry.attributes.position,0),before=face.localToWorld(point.clone());
 try{anchorPaperInWorld(part,scene);scene.updateMatrixWorld(true);const after=face.localToWorld(point.clone());assert(after.distanceTo(before)<.000001);assert.equal(part.parent,scene);model.gift.rotation.set(-.07,-.13,0);scene.updateMatrixWorld(true);assert(face.localToWorld(point.clone()).distanceTo(after)<.000001);}finally{model.dispose();}assert.equal(part.parent,null);
});
