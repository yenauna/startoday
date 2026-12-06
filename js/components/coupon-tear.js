// 찢김 경로와 면적은 화면 크기와 무관한 종이 좌표로 보관한다.
export const PAPER_WIDTH = 300;
export const PAPER_HEIGHT = 360;
export const REVEAL_AREA = .58;
const CELL = 4;
const clamp = (value, max) => Math.max(0, Math.min(max, value));
export function paperPoint(x, y) { return {x:clamp(Number.isFinite(x)?x:0,PAPER_WIDTH),y:clamp(Number.isFinite(y)?y:0,PAPER_HEIGHT)}; }
const noise = n => { const value=Math.sin(n*127.1+311.7)*43758.5453; return value-Math.floor(value); };
function inside(point, polygon) {
  let result=false;
  for(let i=0,j=polygon.length-1;i<polygon.length;j=i++){
    const a=polygon[i],b=polygon[j];
    if((a.y>point.y)!==(b.y>point.y)&&point.x<(b.x-a.x)*(point.y-a.y)/(b.y-a.y)+a.x)result=!result;
  }
  return result;
}
export function tearShape(from, to) {
  const dx=to.x-from.x,dy=to.y-from.y,length=Math.hypot(dx,dy);
  if(length<2)return [];
  const ux=dx/length,uy=dy/length,nx=-uy,ny=ux,steps=Math.max(2,Math.ceil(length/5)),left=[],right=[];
  for(let i=0;i<=steps;i++){
    const t=i/steps,x=from.x+dx*t,y=from.y+dy*t;
    const width=19+Math.min(12,length*.09)+noise(x*.19+y*.31)*6;
    // 세밀한 섬유 가장자리를 양쪽에 서로 다르게 만든다.
    left.push({x:x+nx*width-ux*(i===0?10:0),y:y+ny*width-uy*(i===0?10:0)});
    const other=width*(.72+noise(x+y+4)*.28);
    right.push({x:x-nx*other+ux*(i===steps?8:0),y:y-ny*other+uy*(i===steps?8:0)});
  }
  return [...left,...right.reverse()];
}
export function createTearSheet() {
  const columns=PAPER_WIDTH/CELL,rows=PAPER_HEIGHT/CELL,covered=new Uint8Array(columns*rows),cuts=[];
  let count=0;
  return {
    cuts,
    get coverage(){return count/covered.length;},
    get complete(){return count/covered.length>=REVEAL_AREA;},
    tear(from,to){
      const polygon=tearShape(paperPoint(from.x,from.y),paperPoint(to.x,to.y));
      if(!polygon.length)return null;
      const xs=polygon.map(p=>p.x),ys=polygon.map(p=>p.y);
      const minX=Math.max(0,Math.floor(Math.min(...xs)/CELL)),maxX=Math.min(columns-1,Math.floor(Math.max(...xs)/CELL));
      const minY=Math.max(0,Math.floor(Math.min(...ys)/CELL)),maxY=Math.min(rows-1,Math.floor(Math.max(...ys)/CELL));
      let added=0;
      for(let y=minY;y<=maxY;y++)for(let x=minX;x<=maxX;x++){
        const index=y*columns+x;
        if(!covered[index]&&inside({x:(x+.5)*CELL,y:(y+.5)*CELL},polygon)){covered[index]=1;count++;added++;}
      }
      if(added)cuts.push(polygon);
      return {polygon,added,coverage:count/covered.length};
    }
  };
}
