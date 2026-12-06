import * as T from '../../vendor/coupon-three-0.180.0.js';
import {PAPER_WIDTH as W,PAPER_HEIGHT as H} from './coupon-tear.js';
import {foldPaper} from './coupon-fold.js';

const ring=points=>{const r=points.map(p=>[p.x,p.y]);return [...r,r[0]];};
const whole=[[[0,0],[W,0],[W,H],[0,H],[0,0]]];
export function paperRegions(cuts=[],selection=null) {
 const region=selection?[ring(selection)]:whole;
 return cuts.length?T.paperDifference(region,...cuts.map(p=>[ring(p)])):[region];
}
export function splitRemnants(cuts) {
 const remaining=paperRegions(cuts);
 return [T.paperIntersection(remaining,[[[0,0],[W/2,0],[W/2,H],[0,H],[0,0]]]),T.paperIntersection(remaining,[[[W/2,0],[W,0],[W,H],[W/2,H],[W/2,0]]])];
}
export function paperGeometry(regions,subdivide=false) {
 const shapes=regions.map(poly=>{
  const shape=new T.Shape(poly[0].map(([x,y])=>new T.Vector2((x-W/2)/100,(H/2-y)/100)));
  for(const hole of poly.slice(1)){const path=new T.Shape(hole.map(([x,y])=>new T.Vector2((x-W/2)/100,(H/2-y)/100)));shape.holes.push(path);}
  return shape;
 });
 let geometry=new T.ShapeGeometry(shapes);
 if(subdivide&&geometry.attributes.position.count){const next=new T.TessellateModifier(.16,6).modify(geometry);geometry.dispose();geometry=next;}
 const positions=geometry.attributes.position,uv=geometry.attributes.uv;
 const points=[];
 for(let i=0;i<positions.count;i++){const x=positions.getX(i)*100+W/2,y=H/2-positions.getY(i)*100;points.push({x,y});uv.setXY(i,x/W,1-y/H);}
 const ringArea=ring=>Math.abs(ring.reduce((sum,p,i)=>{const next=ring[(i+1)%ring.length];return sum+p[0]*next[1]-next[0]*p[1];},0))/2;
 geometry.userData.paperArea=regions.reduce((sum,poly)=>sum+ringArea(poly[0])-poly.slice(1).reduce((n,hole)=>n+ringArea(hole),0),0)/(W*H);
 geometry.userData.paperPoints=points;geometry.computeBoundingSphere();return geometry;
}
export function deformPaper(geometry,polygon,pose) {
 const fold=foldPaper({points:geometry.userData.paperPoints,polygon,origin:pose.origin},pose),positions=geometry.attributes.position;
 const normals=geometry.attributes.normal,axis=pose.axis||{x:pose.dx||1,y:pose.dy||0},length=Math.hypot(axis.x,axis.y)||1;
 fold.material.forEach((p,i)=>{positions.setXYZ(i,(p.x-W/2)/100,(H/2-p.y)/100,p.z/100);const cos=Number.isFinite(p.normal)?p.normal:1,sin=Math.sqrt(Math.max(0,1-cos*cos));normals.setXYZ(i,-axis.x/length*sin,axis.y/length*sin,cos);});
 positions.needsUpdate=true;normals.needsUpdate=true;geometry.computeBoundingSphere();geometry.computeBoundingBox();return fold;
}
export function ribbonGeometry(points,width,across=new T.Vector3(0,1,0),closed=false) {
 const curve=new T.CatmullRomCurve3(points.map(p=>new T.Vector3(...p)),closed,'centripetal'),positions=[],uv=[],indices=[],length=closed?120:72,steps=6;
 for(let i=0;i<=length;i++){
  const t=i/length,p=curve.getPointAt(t),tangent=curve.getTangentAt(t),axis=across.z===1?new T.Vector3(-tangent.y,tangent.x,0).normalize():across.clone().addScaledVector(tangent,-across.dot(tangent)).normalize();
  const normal=new T.Vector3().crossVectors(tangent,axis).normalize();
  for(let j=0;j<=steps;j++){const v=j/steps,pleat=Math.sin(v*Math.PI*4)*.012*Math.sin(t*Math.PI),q=p.clone().addScaledVector(axis,(v-.5)*width).addScaledVector(normal,pleat);positions.push(q.x,q.y,q.z);uv.push(t*6,v);}
 }
 for(let i=0;i<length;i++)for(let j=0;j<steps;j++){const a=i*(steps+1)+j,b=a+steps+1;indices.push(a,b,a+1,a+1,b,b+1);}
 const geometry=new T.BufferGeometry();geometry.setAttribute('position',new T.Float32BufferAttribute(positions,3));geometry.setAttribute('uv',new T.Float32BufferAttribute(uv,2));geometry.setIndex(indices);geometry.computeVertexNormals();return geometry;
}
export function anchorPaperInWorld(node,scene) {
 const geometry=node.userData.geometry;geometry.computeBoundingBox();const center=geometry.boundingBox.getCenter(new T.Vector3());
 node.children.forEach(child=>child.position.sub(center));
 node.position.add(center.clone().multiply(node.scale).applyQuaternion(node.quaternion));node.updateWorldMatrix(true,true);scene.attach(node);
 return {geometry,center};
}
