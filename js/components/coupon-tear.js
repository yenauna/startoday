// 한 번 잡으면 큰 종이 조각 하나만 선택한다. 이동 경로를 붓처럼 누적하지 않는다.
export const PAPER_WIDTH = 300;
export const PAPER_HEIGHT = 360;
export const REVEAL_AREA = .58;
export const TEAR_DISTANCE = 50;
const CELL = 4;
const clamp = (value,max) => Math.max(0,Math.min(max,value));
export function paperPoint(x,y) { return {x:clamp(Number.isFinite(x)?x:0,PAPER_WIDTH),y:clamp(Number.isFinite(y)?y:0,PAPER_HEIGHT)}; }
const noise=n=>{const value=Math.sin(n*127.1+311.7)*43758.5453;return value-Math.floor(value);};
function inside(point,polygon) {
 let result=false;
 for(let i=0,j=polygon.length-1;i<polygon.length;j=i++){
  const a=polygon[i],b=polygon[j];
  if((a.y>point.y)!==(b.y>point.y)&&point.x<(b.x-a.x)*(point.y-a.y)/(b.y-a.y)+a.x)result=!result;
 }
 return result;
}
export function tearShape(from,to) {
 const dx=to.x-from.x,dy=to.y-from.y,length=Math.hypot(dx,dy);
 if(length<8)return [];
 const ux=dx/length,uy=dy/length,nx=-uy,ny=ux;
 const outline=[[-76,-61],[-28,-72],[11,-51],[42,-75],[78,-48],[70,-4],[87,24],[48,67],[8,54],[-26,77],[-71,49],[-61,3]];
 const rotated=outline.map(([x,y])=>({x:ux*x+nx*y,y:uy*x+ny*y})),xs=rotated.map(p=>p.x),ys=rotated.map(p=>p.y);
 const cx=Math.max(-Math.min(...xs),Math.min(PAPER_WIDTH-Math.max(...xs),from.x+ux*8)),cy=Math.max(-Math.min(...ys),Math.min(PAPER_HEIGHT-Math.max(...ys),from.y+uy*8)),points=[];
 for(let i=0;i<outline.length;i++){
  const a=outline[i],b=outline[(i+1)%outline.length],count=Math.ceil(Math.hypot(b[0]-a[0],b[1]-a[1])/5),ex=b[0]-a[0],ey=b[1]-a[1],edge=Math.hypot(ex,ey);
  for(let j=0;j<count;j++){
   const t=j/count,fiber=j?(noise(from.x*.7+from.y*.23+i*31+j*3.1)-.5)*6:0,x=a[0]+ex*t-ey/edge*fiber,y=a[1]+ey*t+ex/edge*fiber;
   points.push(paperPoint(cx+ux*x+nx*y,cy+uy*x+ny*y));
  }
 }
 if(!inside(from,points)){let nearest=0;for(let i=1;i<points.length;i++)if(Math.hypot(points[i].x-from.x,points[i].y-from.y)<Math.hypot(points[nearest].x-from.x,points[nearest].y-from.y))nearest=i;points[nearest]=paperPoint(from.x,from.y);}
 return points;
}
function growTearShape(base,origin,axis,extra) {
 const along=1+extra*.65,across=1+extra*.35,nx=-axis.y,ny=axis.x;
 let points=base.map(p=>{const x=p.x-origin.x,y=p.y-origin.y,u=(x*axis.x+y*axis.y)*along,v=(x*nx+y*ny)*across;return {x:origin.x+axis.x*u+nx*v,y:origin.y+axis.y*u+ny*v};});
 // 늘어나는 것은 잘라낼 영역이다. 인쇄 무늬와 종이 재질 좌표는 늘리지 않는다.
 for(const [key,edge,sign] of [['x',0,1],['x',PAPER_WIDTH,-1],['y',0,1],['y',PAPER_HEIGHT,-1]]){
  const next=[];let previous=points.at(-1);if(!previous)break;
  for(const point of points){const a=(previous[key]-edge)*sign>=0,b=(point[key]-edge)*sign>=0;
   if(a!==b){const t=(edge-previous[key])/(point[key]-previous[key]);next.push({x:previous.x+(point.x-previous.x)*t,y:previous.y+(point.y-previous.y)*t});}
   if(b)next.push(point);previous=point;
  }points=next;
 }
 return points.filter((p,i)=>!i||Math.hypot(p.x-points[i-1].x,p.y-points[i-1].y)>.000001).map(p=>paperPoint(p.x,p.y));
}
export function createPeelGesture(start,pixelsPerUnit=1) {
 const origin=paperPoint(start.x,start.y),scale=Number.isFinite(pixelsPerUnit)&&pixelsPerUnit>0?pixelsPerUnit:1;let polygon=null,base=null,axis=null,distance=0,expanded=0,point={...origin};
 return {
  origin,
  get polygon(){return polygon;},get distance(){return distance;},get progress(){return distance/110;},get canTear(){return !!polygon&&distance>=TEAR_DISTANCE;},
  move(to){
   point={x:Number.isFinite(to.x)?to.x:origin.x,y:Number.isFinite(to.y)?to.y:origin.y};
   distance=Math.hypot(point.x-origin.x,point.y-origin.y)*scale;
   if(!base&&distance>=8){base=polygon=tearShape(origin,point);const length=Math.hypot(point.x-origin.x,point.y-origin.y);axis={x:(point.x-origin.x)/length,y:(point.y-origin.y)/length};}
   const growth=Math.floor(Math.max(0,distance/110-1)*16)/16;
   if(base&&growth>expanded){polygon=growTearShape(base,origin,axis,growth);expanded=growth;}
   return {polygon,axis,distance,progress:distance/110,dx:point.x-origin.x,dy:point.y-origin.y};
  }
 };
}
export function createTearSheet() {
 const columns=PAPER_WIDTH/CELL,rows=PAPER_HEIGHT/CELL,covered=new Uint8Array(columns*rows),cuts=[];let count=0;
 return {
  cuts,get coverage(){return count/covered.length;},get complete(){return count/covered.length>=REVEAL_AREA;},
  hasPaper(point){const p=paperPoint(point.x,point.y);return !covered[Math.min(rows-1,Math.floor(p.y/CELL))*columns+Math.min(columns-1,Math.floor(p.x/CELL))];},
  commit(polygon){
   if(!Array.isArray(polygon)||polygon.length<3||polygon.some(p=>!Number.isFinite(p.x)||!Number.isFinite(p.y)))return null;
   let added=0;
   for(let y=0;y<rows;y++)for(let x=0;x<columns;x++){
    const index=y*columns+x;
    if(!covered[index]&&inside({x:(x+.5)*CELL,y:(y+.5)*CELL},polygon)){covered[index]=1;count++;added++;}
   }
   if(added)cuts.push(polygon);
   return {polygon,added,coverage:count/covered.length};
  }
 };
}
