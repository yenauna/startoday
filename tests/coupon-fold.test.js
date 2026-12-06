import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createPaperMesh,foldPaper} from '../js/components/coupon-fold.js';
import {tearShape} from '../js/components/coupon-tear.js';
const origin={x:150,y:180},polygon=tearShape(origin,{x:240,y:180});
test('0% 젖힘은 원래 종이 좌표를 보존하고 깊이·접힘이 없다',()=>{
 const mesh=createPaperMesh(polygon,origin),fold=foldPaper(mesh,{progress:0,dx:0,dy:0});
 assert.deepEqual(fold.vertices,mesh.points.map(p=>({...p,z:0,normal:1})));assert(fold.vertices.every(p=>p.z===0));
});
test('종이는 접힘선 사이 평평한 면을 유지하고 앞면과 뒷면이 동시에 생긴다',()=>{
 const mesh=createPaperMesh(polygon,origin),fold=foldPaper(mesh,{progress:.9,dx:90,dy:0});
 assert(fold.vertices.some(p=>p.normal<0));assert(fold.vertices.some(p=>p.normal>.8));assert(Math.max(...fold.vertices.map(p=>p.z))>40);
 assert(new Set(fold.vertices.map(p=>p.normal.toFixed(2))).size>=3,'고정된 접힘선 양쪽 면과 접힘 부분이 존재');
});
test('당기는 거리와 방향이 바뀌어도 종이의 재질 길이를 늘리지 않는다',()=>{
 const mesh=createPaperMesh(polygon,origin),axis={x:1,y:0};
 for(const [progress,dx,dy] of [[.15,18,0],[.6,70,20],[1,130,-30]]){
  const fold=foldPaper(mesh,{progress,dx,dy,axis});
  for(const tri of mesh.triangles)for(let i=0;i<3;i++){
   const a=tri[i],b=tri[(i+1)%3],p=mesh.points[a],q=mesh.points[b],m=fold.material[a],n=fold.material[b];
   assert(Math.hypot(m.x-n.x,m.y-n.y,m.z-n.z)<=Math.hypot(p.x-q.x,p.y-q.y)+1e-6,'접힘은 가능하지만 종이를 잡아 늘리지 않음');
  }
 }
});
test('같은 접힘에서 손가락 이동은 조각 전체의 이동이며 국소 늘어남이 아니다',()=>{
 const mesh=createPaperMesh(polygon,origin),pose={progress:.7,axis:{x:1,y:0}},a=foldPaper(mesh,{...pose,dx:60,dy:10}),b=foldPaper(mesh,{...pose,dx:100,dy:-20});
 for(let i=0;i<a.material.length;i++){assert(Math.abs(b.material[i].x-a.material[i].x-40)<1e-6);assert(Math.abs(b.material[i].y-a.material[i].y+30)<1e-6);assert.equal(b.material[i].z,a.material[i].z);}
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
test('100%를 넘는 젖힘과 500을 넘는 이동도 접힘이 계속 변하며 손가락을 따라간다',()=>{
 const mesh=createPaperMesh(polygon,origin),atOne=foldPaper(mesh,{progress:1,dx:1200,dy:700}),atThree=foldPaper(mesh,{progress:3,dx:1200,dy:700});
 assert.notDeepEqual(atOne.material,atThree.material);assert(Math.abs(atThree.grip.x-origin.x-1200)<1e-6);assert(Math.abs(atThree.grip.y-origin.y-700)<1e-6);
 for(const tri of mesh.triangles)for(let i=0;i<3;i++){const a=tri[i],b=tri[(i+1)%3],p=mesh.points[a],q=mesh.points[b],m=atThree.material[a],n=atThree.material[b];assert(Math.hypot(m.x-n.x,m.y-n.y,m.z-n.z)<=Math.hypot(p.x-q.x,p.y-q.y)+1e-6);}
});
