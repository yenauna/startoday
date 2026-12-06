import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createPaperMesh,foldPaper} from '../js/components/coupon-fold.js';
import {tearShape} from '../js/components/coupon-tear.js';
const origin={x:150,y:180},polygon=tearShape(origin,{x:240,y:180});
test('0% 젖힘은 원래 종이 좌표를 보존하고 깊이·접힘이 없다',()=>{
 const mesh=createPaperMesh(polygon,origin),fold=foldPaper(mesh,{progress:0,dx:0,dy:0});
 assert.deepEqual(fold.vertices,mesh.points.map(p=>({...p,z:0,normal:1})));assert(fold.vertices.every(p=>p.z===0));
});
test('조각의 각 부분이 서로 다른 곡률로 휘고 앞면과 뒷면이 동시에 생긴다',()=>{
 const mesh=createPaperMesh(polygon,origin),fold=foldPaper(mesh,{progress:.9,dx:90,dy:0});
 assert(fold.vertices.some(p=>p.normal<0));assert(fold.vertices.some(p=>p.normal>.8));assert(Math.max(...fold.vertices.map(p=>p.z))>40);
 const row=fold.vertices.slice(0,Math.ceil(mesh.bounds.w/22)+1);assert(new Set(row.map(p=>p.z.toFixed(2))).size>4,'한 장을 같은 각도로 회전시킨 평면이 아님');
});
test('어느 방향으로 당겨도 잡은 위치는 손가락을 따라가고 좌표는 유한하다',()=>{
 for(const [dx,dy] of [[80,0],[-80,0],[0,80],[0,-80],[70,60],[-70,60],[-70,-60],[70,-60]]){
  const mesh=createPaperMesh(tearShape(origin,{x:origin.x+dx,y:origin.y+dy}),origin),f=foldPaper(mesh,{progress:.8,dx,dy});
  assert(Math.abs(f.grip.x-origin.x-dx)<1e-6);assert(Math.abs(f.grip.y-origin.y-dy)<1e-6);
  assert(f.vertices.every(p=>[p.x,p.y,p.z,p.normal].every(Number.isFinite)));
 }
});
test('접힘을 되돌리면 원래 평면으로 돌아오며 정적 구김은 재현 가능하다',()=>{
 const mesh=createPaperMesh(polygon,origin),pose={progress:.78,dx:80,dy:30,crumple:.55},fold=foldPaper(mesh,pose);
 assert.deepEqual(fold,foldPaper(mesh,pose));assert.notDeepEqual(fold.vertices,foldPaper(mesh,{...pose,crumple:0}).vertices);
 assert.deepEqual(foldPaper(mesh,{progress:0}).vertices,mesh.points.map(p=>({...p,z:0,normal:1})));assert.equal(mesh.polygon,polygon);
});
test('모서리와 잘못된 젖힘 값은 발산하지 않고 잘못된 조각은 거부한다',()=>{
 assert.equal(createPaperMesh([],origin),null);assert.equal(createPaperMesh([{x:0,y:0},{x:NaN,y:2},{x:4,y:5}],origin),null);
 for(const origin of [{x:0,y:0},{x:300,y:360}]){const mesh=createPaperMesh(tearShape(origin,{x:150,y:180}),origin);for(const pose of [{progress:1,dx:500,dy:-500},{progress:NaN,dx:Infinity,dy:0}])assert(foldPaper(mesh,pose).vertices.every(p=>[p.x,p.y,p.z].every(Number.isFinite)));}
});
