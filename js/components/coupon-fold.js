// 작은 격자에 곡률을 주고 원근 투영한다. 포장지 한 장을 평면 회전시키지 않는다.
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
 const progress=clamp(finite(pose.progress),0,1),dx=clamp(finite(pose.dx),-500,500),dy=clamp(finite(pose.dy),-500,500),distance=Math.hypot(dx,dy),origin=mesh.origin;
 if(progress===0||distance<.01){const flat=p=>({...p,z:0,normal:1});return {vertices:mesh.points.map(flat),outline:mesh.polygon.map(flat),grip:flat(origin)};}
 const ux=dx/distance,uy=dy/distance,nx=-uy,ny=ux,along=mesh.polygon.map(p=>p.x*ux+p.y*uy),min=Math.min(...along),span=Math.max(...along)-min,held=clamp(origin.x*ux+origin.y*uy-min,1,span),crossOrigin=origin.x*nx+origin.y*ny;
 const crumple=clamp(finite(pose.crumple),0,1),angle=progress*(3.6+crumple*.65),radius=span/angle;
 const heldCurve=Math.sin(held/radius)*radius,target={x:origin.x+dx,y:origin.y+dy},error={x:target.x-ux*(min+heldCurve)-nx*crossOrigin,y:target.y-uy*(min+heldCurve)-ny*crossOrigin};
 const project=p=>{
  const s=clamp(p.x*ux+p.y*uy-min,0,span),v=p.x*nx+p.y*ny-crossOrigin,t=s/span,theta=s/radius,weight=Math.sin(Math.min(1,s/held)*Math.PI/2);
  const ripple=Math.sin(s*.08+v*.055)*Math.sin(Math.PI*t)*progress*(4+crumple*9);
  const curved=Math.sin(theta)*radius,z=Math.max(0,(1-Math.cos(theta))*radius+ripple),cross=v*(1-.06*progress*t);
  const x=ux*(min+curved)+nx*(crossOrigin+cross)+error.x*weight,y=uy*(min+curved)+ny*(crossOrigin+cross)+error.y*weight,depth=650/(650-Math.min(400,z));
  return {x:target.x+(x-target.x)*depth,y:target.y+(y-target.y)*depth,z,normal:Math.cos(theta)};
 };
 return {vertices:mesh.points.map(project),outline:mesh.polygon.map(project),grip:project(origin)};
}
