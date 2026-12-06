import {PAPER_WIDTH as W,PAPER_HEIGHT as H} from './coupon-tear.js';
const SCALE=2;
function canvas() { const node=document.createElement('canvas');node.width=W*SCALE;node.height=H*SCALE;return node; }
export function paperPath(ctx, points) {
  ctx.beginPath();points.forEach((p,i)=>i?ctx.lineTo(p.x,p.y):ctx.moveTo(p.x,p.y));ctx.closePath();
}
function drawPaper(ctx) {
  const base=ctx.createLinearGradient(0,0,W,H);base.addColorStop(0,'#fffaf0');base.addColorStop(.48,'#f7eedb');base.addColorStop(1,'#ede0c7');
  ctx.fillStyle=base;ctx.fillRect(0,0,W,H);
  for(let row=-1;row<6;row++)for(let col=-1;col<5;col++){
    ctx.save();ctx.translate(col*78+(row%2)*29+22,row*77+31);ctx.rotate((row+col)%2?.2:-.24);
    ctx.strokeStyle='#71956c';ctx.lineWidth=1.3;ctx.beginPath();ctx.moveTo(-8,12);ctx.quadraticCurveTo(-12,-10,3,-18);ctx.quadraticCurveTo(8,-3,17,13);ctx.stroke();
    ctx.fillStyle='#7d9a6d';ctx.beginPath();ctx.ellipse(10,-13,9,3,-.3,0,Math.PI*2);ctx.fill();
    for(const x of [-9,17]){const red=ctx.createRadialGradient(x-3,10,1,x,14,10);red.addColorStop(0,'#df7c6b');red.addColorStop(.42,'#c55b4f');red.addColorStop(1,'#a74e46');ctx.fillStyle=red;ctx.beginPath();ctx.ellipse(x,15,9,10,.2,0,Math.PI*2);ctx.fill();ctx.strokeStyle='#fbe8cc';ctx.lineWidth=1;ctx.beginPath();ctx.arc(x-1,13,6,3.5,4.7);ctx.stroke();}
    ctx.restore();
  }
  // 작은 종이 섬유는 한 번만 그린다. 매 프레임 질감을 생성하지 않는다.
  let seed=219;
  const random=()=>{seed=(seed*16807)%2147483647;return(seed-1)/2147483646;};
  for(let i=0;i<1700;i++){const x=random()*W,y=random()*H;ctx.strokeStyle=i%2?'#ffffff4a':'#8b76550d';ctx.lineWidth=.45;ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(x+random()*2.6,y+random()*1.2);ctx.stroke();}
  const crease=ctx.createLinearGradient(W*.45,0,W*.55,0);crease.addColorStop(0,'#755a3000');crease.addColorStop(.45,'#755a3012');crease.addColorStop(.52,'#ffffff52');crease.addColorStop(1,'#ffffff00');ctx.fillStyle=crease;ctx.fillRect(0,0,W,H);
}
export function createPaperRenderer(surface, flap, remnants) {
  const texture=canvas();const tx=texture.getContext('2d');
  if(!tx||!surface.getContext('2d')||!flap.getContext('2d'))return null;
  tx.scale(SCALE,SCALE);drawPaper(tx);
  const prepare=node=>{node.width=W*SCALE;node.height=H*SCALE;return node.getContext('2d');};
  const ctx=prepare(surface),fx=prepare(flap);
  function draw(cuts) {
    ctx.setTransform(1,0,0,1,0,0);ctx.clearRect(0,0,surface.width,surface.height);ctx.drawImage(texture,0,0);ctx.scale(SCALE,SCALE);
    ctx.lineJoin='round';ctx.strokeStyle='#fffdf7';ctx.lineWidth=3.5;
    for(const polygon of cuts){paperPath(ctx,polygon);ctx.stroke();}
    ctx.globalCompositeOperation='destination-out';
    for(const polygon of cuts){paperPath(ctx,polygon);ctx.fill();}
    ctx.globalCompositeOperation='source-over';
    // 모든 구멍을 낸 뒤 경계의 바깥쪽만 남겨 겹친 경로 안에 흰 줄이 생기지 않는다.
  }
  function fold(polygon) {
    fx.setTransform(SCALE,0,0,SCALE,0,0);fx.clearRect(0,0,W,H);
    fx.save();fx.shadowColor='#61462b48';fx.shadowBlur=9;fx.shadowOffsetY=7;paperPath(fx,polygon);
    const back=fx.createLinearGradient(0,0,W,H);back.addColorStop(0,'#fffefaef');back.addColorStop(.48,'#e9e0d2f2');back.addColorStop(.55,'#ffffffed');back.addColorStop(1,'#e0d4c2d9');fx.fillStyle=back;fx.fill();fx.restore();
    fx.save();paperPath(fx,polygon);fx.clip();fx.strokeStyle='#b6a58a40';fx.lineWidth=1;
    for(let i=0;i<5;i++){fx.beginPath();fx.moveTo(0,H*(i+.4)/5);fx.bezierCurveTo(W*.3,H*(i+.8)/5,W*.6,H*(i-.1)/5,W,H*(i+.5)/5);fx.stroke();}fx.restore();
    fx.strokeStyle='#fffffff2';fx.lineWidth=1.3;paperPath(fx,polygon);fx.stroke();
  }
  function scatter() {
    for(let i=0;i<remnants.length;i++){
      const node=remnants[i],target=prepare(node);target.drawImage(surface,0,0);target.globalCompositeOperation='destination-in';target.scale(SCALE,SCALE);
      paperPath(target,i===0?[{x:0,y:0},{x:W*.46,y:0},{x:W*.58,y:H*.35},{x:W*.4,y:H*.7},{x:W*.53,y:H},{x:0,y:H}]:[{x:W*.46,y:0},{x:W,y:0},{x:W,y:H},{x:W*.53,y:H},{x:W*.4,y:H*.7},{x:W*.58,y:H*.35}]);target.fill();
    }
  }
  draw([]);return {draw,fold,scatter};
}
