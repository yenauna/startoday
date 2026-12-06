// 종이는 길이를 늘리지 않고 두 개의 접힘선에서만 굽힌다.
export const FOLD_BLEED=112;
const finite=(value,fallback=0)=>Number.isFinite(value)?value:fallback;
const clamp=(value,min,max)=>Math.max(min,Math.min(max,value));
export function createPaperMesh(polygon,origin) {
 if(!Array.isArray(polygon)||polygon.length<3||polygon.some(p=>!Number.isFinite(p.x)||!Number.isFinite(p.y)))return null;
 const xs=polygon.map(p=>p.x),ys=polygon.map(p=>p.y),x=Math.min(...xs),y=Math.min(...ys),w=Math.max(...xs)-x,h=Math.max(...ys)-y;
 if(w<1||h<1)return null;
 const cols=Math.ceil(w/22),rows=Math.ceil(h/22),points=[],triangles=[];
 for(let row=0;row<=rows;row++)for(let col=0;col<=cols;col++)points.push({x:x+w*col/cols,y:y+h*row/rows});
 for(let row=0;row<rows;row++)for(let col=0;col<cols;col++){const a=row*(cols+1)+col,b=a+1,c=a+cols+1,d=c+1;triangles.push([a,b,d],[a,d,c]);}
 return {polygon,origin:{x:finite(origin?.x,x+w/2),y:finite(origin?.y,y+h/2)},points,triangles,bounds:{x,y,w,h}};
}
export function foldPaper(mesh,pose={}) {
 const progress=Math.max(0,finite(pose.progress)),dx=finite(pose.dx),dy=finite(pose.dy),distance=Math.hypot(dx,dy),origin=mesh.origin;
 if(progress===0||distance<.01){const flat=p=>({...p,z:0,normal:1});return {vertices:mesh.points.map(flat),outline:mesh.polygon.map(flat),grip:flat(origin),material:mesh.points.map(p=>({...p,z:0}))};}
 const axis=pose.axis&&Math.hypot(pose.axis.x,pose.axis.y)>.01?pose.axis:{x:dx,y:dy},size=Math.hypot(axis.x,axis.y),ux=axis.x/size,uy=axis.y/size,nx=-uy,ny=ux;
 const along=mesh.points.map(p=>p.x*ux+p.y*uy),min=Math.min(...along),span=Math.max(1,Math.max(...along)-min),extra=Math.max(0,progress-1),bend=Math.min(span*.15,Math.min(6,span*.05)*(1+.8*Math.log1p(extra))),phase=progress<=1?progress:1+.1*(1-Math.exp(-extra)),crumple=clamp(finite(pose.crumple),0,1),first=phase*(2.4+crumple*.4),last=first-phase*(1.3+crumple*.5);
 const segments=[[span*.3-bend/2,0,0],[bend,0,first],[span*.4-bend,first,first],[bend,first,last],[span*.3-bend/2,last,last]];
 const curve=distance=>{
  let x=0,z=0,remaining=distance,angle=0;
  for(const [length,start,end] of segments){
   const take=Math.min(remaining,length),k=(end-start)/length;angle=start+k*take;
   if(Math.abs(k)<1e-8){x+=take*Math.cos(start);z+=take*Math.sin(start);}else{x+=(Math.sin(angle)-Math.sin(start))/k;z+=(Math.cos(start)-Math.cos(angle))/k;}
   remaining-=take;if(remaining<=0)break;
  }
  return {x,z,normal:Math.cos(angle)};
 };
 const local=p=>{const folded=curve(p.x*ux+p.y*uy-min),cross=p.x*nx+p.y*ny;return {x:ux*(min+folded.x)+nx*cross,y:uy*(min+folded.x)+ny*cross,z:folded.z,normal:folded.normal};};
 const held=local(origin),offset={x:origin.x+dx-held.x,y:origin.y+dy-held.y+held.z*.2},material=p=>{const v=local(p);return {...v,x:v.x+offset.x,y:v.y+offset.y};};
 const project=p=>{const v=material(p);return {x:v.x,y:v.y-v.z*.2,z:v.z,normal:v.normal};};
 return {vertices:mesh.points.map(project),outline:mesh.polygon.map(project),grip:project(origin),material:mesh.points.map(material)};
}
