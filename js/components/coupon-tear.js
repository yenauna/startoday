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
 const along=77,across=69;
 const extentX=Math.hypot(ux*along,nx*across)+4,extentY=Math.hypot(uy*along,ny*across)+4;
 const cx=Math.max(extentX,Math.min(PAPER_WIDTH-extentX,from.x+ux*14)),cy=Math.max(extentY,Math.min(PAPER_HEIGHT-extentY,from.y+uy*14));
 const points=[];
 for(let i=0;i<68;i++){
  const a=i/68*Math.PI*2,rough=(.94+noise(from.x*.7+from.y*.23+i*3.1)*.1)*(1+.14*Math.sin(a*3+from.x*.03)+.07*Math.cos(a*5+from.y*.02));
  const x=Math.cos(a)*along*rough,y=Math.sin(a)*across*rough;
  points.push(paperPoint(cx+ux*x+nx*y,cy+uy*x+ny*y));
 }
 if(!inside(from,points)){let nearest=0;for(let i=1;i<points.length;i++)if(Math.hypot(points[i].x-from.x,points[i].y-from.y)<Math.hypot(points[nearest].x-from.x,points[nearest].y-from.y))nearest=i;points[nearest]=paperPoint(from.x,from.y);}
 return points;
}
export function createPeelGesture(start,pixelsPerUnit=1) {
 const origin=paperPoint(start.x,start.y);let polygon=null,distance=0,point={...origin};
 return {
  origin,
  get polygon(){return polygon;},get distance(){return distance;},get progress(){return Math.min(1,distance/110);},get canTear(){return !!polygon&&distance>=TEAR_DISTANCE;},
  move(to){
   point={x:Number.isFinite(to.x)?to.x:origin.x,y:Number.isFinite(to.y)?to.y:origin.y};
   distance=Math.hypot(point.x-origin.x,point.y-origin.y)*pixelsPerUnit;
   if(!polygon&&distance>=8)polygon=tearShape(origin,point);
   return {polygon,distance,progress:Math.min(1,distance/110),dx:point.x-origin.x,dy:point.y-origin.y};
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
