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
export function createPaperRenderer(surface,flap) {
  const texture=canvas(),tx=texture.getContext('2d');
  if(!tx||!surface.getContext('2d')||!flap.getContext('2d'))return null;
  tx.scale(SCALE,SCALE);drawPaper(tx);
  const crease=tx.createLinearGradient(0,H*.47,0,H*.53);crease.addColorStop(0,'#755a3000');crease.addColorStop(.45,'#755a3010');crease.addColorStop(.54,'#ffffff55');crease.addColorStop(1,'#ffffff00');tx.fillStyle=crease;tx.fillRect(0,0,W,H);
  surface.width=flap.width=W*SCALE;surface.height=flap.height=H*SCALE;
  const ctx=surface.getContext('2d'),fx=flap.getContext('2d');
  function draw(cuts,preview=null) {
    ctx.setTransform(1,0,0,1,0,0);ctx.clearRect(0,0,surface.width,surface.height);ctx.drawImage(texture,0,0);ctx.scale(SCALE,SCALE);
    const holes=preview?[...cuts,preview]:cuts;
    ctx.lineJoin='round';ctx.strokeStyle='#fffdf7';ctx.lineWidth=3.5;
    for(const polygon of holes){paperPath(ctx,polygon);ctx.stroke();}
    ctx.globalCompositeOperation='destination-out';for(const polygon of holes){paperPath(ctx,polygon);ctx.fill();}ctx.globalCompositeOperation='source-over';
  }
  function material(target,polygon,cuts,backness) {
    target.setTransform(1,0,0,1,0,0);target.clearRect(0,0,W*SCALE,H*SCALE);target.drawImage(texture,0,0);target.scale(SCALE,SCALE);
    target.globalCompositeOperation='source-atop';target.globalAlpha=backness;
    const back=target.createLinearGradient(0,0,W,H);back.addColorStop(0,'#fffefa');back.addColorStop(.4,'#eee6da');back.addColorStop(.54,'#ffffff');back.addColorStop(1,'#e4d9ca');target.fillStyle=back;target.fillRect(0,0,W,H);
    target.globalAlpha=backness*.38;target.strokeStyle='#a39177';target.lineWidth=1;
    for(let i=0;i<7;i++){target.beginPath();target.moveTo(0,H*i/6);target.bezierCurveTo(W*.2,H*(i+.7)/6,W*.7,H*(i-.5)/6,W,H*(i+.1)/6);target.stroke();}
    const fold=target.createLinearGradient(0,0,W*.7,H*.45);fold.addColorStop(0,'#ffffff00');fold.addColorStop(.37,'#ffffff00');fold.addColorStop(.47,'#97857042');fold.addColorStop(.5,'#ffffffbf');fold.addColorStop(.56,'#ffffff00');fold.addColorStop(.8,'#8b79602b');fold.addColorStop(1,'#ffffff55');target.globalAlpha=backness;target.fillStyle=fold;target.fillRect(0,0,W,H);
    target.globalAlpha=1;target.fillStyle='#fff';target.globalCompositeOperation='destination-in';paperPath(target,polygon);target.fill();
    target.globalCompositeOperation='destination-out';for(const cut of cuts){paperPath(target,cut);target.fill();}target.globalCompositeOperation='source-over';
  }
  function lift(polygon,cuts,progress) {material(fx,polygon,cuts,Math.min(.9,progress*.95));}
  function scrap(polygon,cuts,backness=.55) {
    const full=canvas(),fc=full.getContext('2d');material(fc,polygon,cuts,backness);
    const xs=polygon.map(p=>p.x),ys=polygon.map(p=>p.y),x=Math.max(0,Math.min(...xs)-3),y=Math.max(0,Math.min(...ys)-3),w=Math.min(W,Math.max(...xs)+3)-x,h=Math.min(H,Math.max(...ys)+3)-y;
    const node=document.createElement('canvas');node.width=Math.ceil(w*SCALE);node.height=Math.ceil(h*SCALE);node.getContext('2d').drawImage(full,x*SCALE,y*SCALE,w*SCALE,h*SCALE,0,0,node.width,node.height);
    node.setAttribute('aria-hidden','true');node.className='coupon-scrap';return {node,bounds:{x,y,w,h}};
  }
  function remnants(cuts) {
    return [scrap([{x:0,y:0},{x:W*.48,y:0},{x:W*.57,y:H*.4},{x:W*.42,y:H},{x:0,y:H}],cuts,.35),scrap([{x:W*.48,y:0},{x:W,y:0},{x:W,y:H},{x:W*.42,y:H},{x:W*.57,y:H*.4}],cuts,.72)];
  }
  draw([]);return {draw,lift,scrap,remnants};
}
