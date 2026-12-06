import * as T from '../../vendor/coupon-three-0.180.0.js';
import {BOOK_PAGE_WIDTH as W,BOOK_PAGE_HEIGHT as H} from './constitution-book-layout.js';
const clamp=(n,a,b)=>Math.max(a,Math.min(b,Number.isFinite(n)?n:a));

// 각 행의 길이를 유지하며 끝으로 갈수록 곡률이 달라지는 종이 단면을 적분한다.
export function bookPagePoint(u,v,progress,speed=0,grip=.5){
 const p=clamp(progress,0,1),s=clamp(u,0,1)*W,bend=Math.sin(Math.PI*p)*(.85+clamp(Math.abs(speed),0,2)*.18),base=Math.PI*p-bend+Math.sin(Math.PI*p)*(v-clamp(grip,0,1))*.18,k=2*bend/W;
 const x=k>1e-6?(Math.sin(base+k*s)-Math.sin(base))/k:Math.cos(base)*s;
 const z=k>1e-6?(Math.cos(base)-Math.cos(base+k*s))/k:Math.sin(base)*s;
 return {x,y:(v-.5)*H,z:z+.14-.11*Math.exp(-u*16)+Math.sin(Math.PI*p)*.018};
}
export function createBookLeaf(){
 const geometry=new T.PlaneGeometry(W,H,56,24);deformBookLeaf(geometry,0);return geometry;
}
export function deformBookLeaf(geometry,progress,speed=0,grip=.5){
 const position=geometry.attributes.position,uv=geometry.attributes.uv;let depth=0;
 for(let i=0;i<position.count;i++){const p=bookPagePoint(uv.getX(i),uv.getY(i),progress,speed,grip);position.setXYZ(i,p.x,p.y,p.z);depth=Math.max(depth,p.z);}
 position.needsUpdate=true;geometry.computeVertexNormals();geometry.computeBoundingSphere();return depth;
}
export function createBookRestPage(side){
 const geometry=new T.PlaneGeometry(W,H,56,16),uv=geometry.attributes.uv,p=geometry.attributes.position;
 for(let i=0;i<p.count;i++){const point=bookPagePoint(side>0?uv.getX(i):1-uv.getX(i),uv.getY(i),side>0?0:1);p.setXYZ(i,point.x,point.y,point.z);}
 geometry.computeVertexNormals();return geometry;
}
export function createBookLeafEdge(leaf){
 const {widthSegments:w,heightSegments:h}=leaf.parameters,contour=[];
 for(let x=0;x<=w;x++)contour.push(x);
 for(let y=1;y<=h;y++)contour.push(y*(w+1)+w);
 for(let x=w-1;x>=0;x--)contour.push(h*(w+1)+x);
 for(let y=h-1;y>0;y--)contour.push(y*(w+1));
 const edge=new T.BufferGeometry(),indices=[];
 edge.setAttribute('position',new T.Float32BufferAttribute(new Float32Array(contour.length*6),3));
 for(let i=0;i<contour.length;i++){const a=i*2,b=((i+1)%contour.length)*2;indices.push(a,b,a+1,a+1,b,b+1);}edge.setIndex(indices);edge.userData.contour=contour;updateBookLeafEdge(edge,leaf);return edge;
}
export function updateBookLeafEdge(edge,leaf){
 const position=edge.attributes.position,p=leaf.attributes.position,n=leaf.attributes.normal;
 edge.userData.contour.forEach((index,i)=>{for(let j=0;j<2;j++){const sign=j?-.004:.004;position.setXYZ(i*2+j,p.getX(index)+n.getX(index)*sign,p.getY(index)+n.getY(index)*sign,p.getZ(index)+n.getZ(index)*sign);}});
 position.needsUpdate=true;edge.computeVertexNormals();edge.computeBoundingSphere();
}
