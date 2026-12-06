import {PAPER_WIDTH as W,PAPER_HEIGHT as H} from './coupon-tear.js';
import {FOLD_BLEED as PAD,createPaperMesh,foldPaper} from './coupon-fold.js';
const SCALE=2;
function canvas(w=W,h=H) { const node=document.createElement('canvas');node.width=Math.ceil(w*SCALE);node.height=Math.ceil(h*SCALE);return node; }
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
export function createPaperRenderer(surface,flap,sides={}) {
  const texture=canvas(),tx=texture.getContext('2d');
  if(!tx||!surface.getContext('2d')||!flap.getContext('2d'))return null;
  tx.scale(SCALE,SCALE);drawPaper(tx);
  const crease=tx.createLinearGradient(0,H*.47,0,H*.53);crease.addColorStop(0,'#755a3000');crease.addColorStop(.45,'#755a3010');crease.addColorStop(.54,'#ffffff55');crease.addColorStop(1,'#ffffff00');tx.fillStyle=crease;tx.fillRect(0,0,W,H);
  for(const [face,side] of Object.entries(sides)){
    if(!side)continue;const scale=surface.clientWidth/W||1,w=face==='top'?W:Math.min(W,Math.ceil(side.clientWidth/scale||28)),h=face==='top'?Math.min(H,Math.ceil(side.clientHeight/scale||20)):H;side.width=w*SCALE;side.height=h*SCALE;
    side.getContext('2d')?.drawImage(texture,(face==='top'?0:W-w)*SCALE,0,w*SCALE,h*SCALE,0,0,w*SCALE,h*SCALE);
  }
  surface.width=W*SCALE;surface.height=H*SCALE;flap.width=(W+PAD*2)*SCALE;flap.height=(H+PAD*2)*SCALE;
  Object.assign(flap.style,{left:-PAD/W*100+'%',top:-PAD/H*100+'%',width:(W+PAD*2)/W*100+'%',height:(H+PAD*2)/H*100+'%'});
  const ctx=surface.getContext('2d'),fx=flap.getContext('2d');
  let cached=null;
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
    target.globalCompositeOperation='source-atop';target.strokeStyle='#fffdf7';target.lineWidth=1.8;paperPath(target,polygon);target.stroke();
    target.globalCompositeOperation='destination-out';for(const cut of cuts){paperPath(target,cut);target.fill();}target.globalCompositeOperation='source-over';
  }
  function prepare(polygon,cuts,origin) {
    if(cached?.polygon===polygon&&cached.count===cuts.length&&cached.mesh.origin.x===origin.x&&cached.mesh.origin.y===origin.y)return cached;
    const front=canvas(),back=canvas(),mesh=createPaperMesh(polygon,origin);material(front.getContext('2d'),polygon,cuts,0);material(back.getContext('2d'),polygon,cuts,.88);
    cached={polygon,count:cuts.length,mesh,front,back};return cached;
  }
  function triangle(target,source,uv,points,shade) {
    const [a,b,c]=uv,[p,q,r]=points,den=a.x*(b.y-c.y)+b.x*(c.y-a.y)+c.x*(a.y-b.y);
    const cx=(p.x+q.x+r.x)/3,cy=(p.y+q.y+r.y)/3;
    target.save();target.beginPath();
    for(let i=0;i<3;i++){const v=points[i],length=Math.max(1,Math.hypot(v.x-cx,v.y-cy)),x=v.x+(v.x-cx)/length*.3,y=v.y+(v.y-cy)/length*.3;i?target.lineTo(x,y):target.moveTo(x,y);}target.closePath();target.clip();
    const matrix=key=>[
      (p[key]*(b.y-c.y)+q[key]*(c.y-a.y)+r[key]*(a.y-b.y))/den,
      (p[key]*(c.x-b.x)+q[key]*(a.x-c.x)+r[key]*(b.x-a.x))/den,
      (p[key]*(b.x*c.y-c.x*b.y)+q[key]*(c.x*a.y-a.x*c.y)+r[key]*(a.x*b.y-b.x*a.y))/den
    ];
    const x=matrix('x'),y=matrix('y');target.transform(x[0],y[0],x[1],y[1],x[2],y[2]);target.drawImage(source,0,0,W,H);
    target.globalCompositeOperation='source-atop';target.fillStyle='rgba(70,52,31,'+shade+')';target.fillRect(0,0,W,H);target.restore();
  }
  function renderFold(target,polygon,cuts,pose) {
    const origin=pose.origin||{x:W/2,y:H/2},{mesh,front,back}=prepare(polygon,cuts,origin),fold=foldPaper(mesh,pose);
    target.setTransform(1,0,0,1,0,0);target.clearRect(0,0,(W+PAD*2)*SCALE,(H+PAD*2)*SCALE);target.scale(SCALE,SCALE);target.translate(PAD,PAD);
    const faces=mesh.triangles.map(indices=>{
      const points=indices.map(i=>fold.vertices[i]),normal=points.reduce((n,p)=>n+p.normal,0)/3,depth=points.reduce((n,p)=>n+p.z,0)/3;
      return {indices,points,normal,depth};
    }).sort((a,b)=>a.depth-b.depth);
    let backFaces=0;
    for(const face of faces){const backSide=face.normal<0;if(backSide)backFaces++;triangle(target,backSide?back:front,face.indices.map(i=>mesh.points[i]),face.points,.025+(1-Math.abs(face.normal))*.14);}
    return {...fold,backFaces,frontFaces:faces.length-backFaces};
  }
  function lift(polygon,cuts,pose) {
    const fold=renderFold(fx,polygon,cuts,pose);flap.dataset.foldBackFaces=String(fold.backFaces);flap.dataset.foldFrontFaces=String(fold.frontFaces);
  }
  function scrap(polygon,cuts,pose) {
    const full=canvas(W+PAD*2,H+PAD*2),fold=renderFold(full.getContext('2d'),polygon,cuts,pose);
    const xs=fold.outline.map(p=>p.x),ys=fold.outline.map(p=>p.y),x=Math.max(-PAD,Math.min(...xs)-4),y=Math.max(-PAD,Math.min(...ys)-4),w=Math.min(W+PAD,Math.max(...xs)+4)-x,h=Math.min(H+PAD,Math.max(...ys)+4)-y;
    const node=canvas(w,h);node.getContext('2d').drawImage(full,(x+PAD)*SCALE,(y+PAD)*SCALE,w*SCALE,h*SCALE,0,0,node.width,node.height);
    node.setAttribute('aria-hidden','true');node.dataset.curled='true';node.className='coupon-scrap';return {node,bounds:{x,y,w,h}};
  }
  function remnants(cuts) {
    return [scrap([{x:0,y:0},{x:W*.48,y:0},{x:W*.57,y:H*.4},{x:W*.42,y:H},{x:0,y:H}],cuts,{origin:{x:W*.24,y:H/2},dx:-60,dy:0,progress:.76}),scrap([{x:W*.48,y:0},{x:W,y:0},{x:W,y:H},{x:W*.42,y:H},{x:W*.57,y:H*.4}],cuts,{origin:{x:W*.76,y:H/2},dx:60,dy:0,progress:.83})];
  }
  draw([]);return {draw,lift,scrap,remnants};
}
