import {PAPER_WIDTH as W,PAPER_HEIGHT as H} from './coupon-tear.js';
import {TICKET_WIDTH,TICKET_HEIGHT,TICKET_NAME_SIZE,TICKET_CATEGORY_SIZE,TICKET_INK} from './coupon-card.js';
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

function makeCanvas(w,h) { const node=document.createElement('canvas');node.width=w;node.height=h;return node; }
export function ticketTextLines(ctx,text,width,max=6) {
 const result=[];let line='';
 for(const word of String(text||'').trim().split(/\s+/u)){
  const joined=line?line+' '+word:word;
  if(ctx.measureText(joined).width<=width){line=joined;continue;}
  if(line){result.push(line);line='';}
  for(const char of word){if(line&&ctx.measureText(line+char).width>width){result.push(line);line='';}line+=char;}
 }
 if(line)result.push(line);
 if(result.length<=max)return result;
 const clipped=result.slice(0,max);let last=Array.from(clipped[max-1]);
 while(last.length&&ctx.measureText(last.join('')+'…').width>width)last.pop();
 clipped[max-1]=last.join('')+'…';return clipped;
}
export function ticketTextLayout(ctx,transaction,font){
 let size=TICKET_NAME_SIZE,lines;
 do{ctx.font='900 '+size+'px '+font;lines=ticketTextLines(ctx,transaction.itemName,2160,4);
  if((lines.length-1)*size*1.18+size<=1360||size<=288)break;size-=8;
 }while(true);
 const name={lines,size,lineHeight:size*1.18,firstY:1800-(lines.length-1)*size*1.18/2};
 ctx.font='800 '+TICKET_CATEGORY_SIZE+'px '+font;lines=ticketTextLines(ctx,transaction.itemCategory||'기타',2080,2);
 return {name,category:{lines,size:TICKET_CATEGORY_SIZE,lineHeight:230,firstY:2740-(lines.length-1)*115}};
}
export function createCouponTextures(transaction) {
 const wrapping=makeCanvas(600,720),ink=wrapping.getContext('2d');if(!ink)return null;
 ink.scale(2,2);drawPaper(ink);
 const back=makeCanvas(600,720),backInk=back.getContext('2d');backInk.fillStyle='#fffdf6';backInk.fillRect(0,0,600,720);backInk.globalAlpha=.075;backInk.drawImage(wrapping,0,0);backInk.globalAlpha=1;
 const grain=makeCanvas(256,256),roughness=makeCanvas(256,256),g=grain.getContext('2d'),r=roughness.getContext('2d');g.fillStyle='#808080';g.fillRect(0,0,256,256);r.fillStyle='#eeeeee';r.fillRect(0,0,256,256);
 let seed=407;const random=()=>{seed=(seed*16807)%2147483647;return(seed-1)/2147483646;};
 for(let i=0;i<5200;i++){const x=random()*256,y=random()*256,light=Math.round(100+random()*65);g.strokeStyle=`rgb(${light},${light},${light})`;g.lineWidth=.45;g.beginPath();g.moveTo(x,y);g.lineTo(x+random()*3,y+random());g.stroke();r.fillStyle=i%3?'#e2e2e2':'#ffffff';r.fillRect(x,y,1,1);}
 const font=getComputedStyle(document.body).fontFamily,ticket=makeCanvas(TICKET_WIDTH,TICKET_HEIGHT),t=ticket.getContext('2d'),cx=TICKET_WIDTH/2;
 t.fillStyle='#fcf8ef';t.fillRect(0,0,TICKET_WIDTH,TICKET_HEIGHT);t.globalAlpha=.07;t.drawImage(grain,0,0,TICKET_WIDTH,TICKET_HEIGHT);t.globalAlpha=1;
 t.textAlign='center';t.textBaseline='middle';t.fillStyle='#604c35';t.font='700 88px '+font;t.fillText('오늘의 별 선물권',cx,320);
 t.strokeStyle='#b79a6652';t.lineWidth=3;t.beginPath();t.moveTo(480,424);t.lineTo(2080,424);t.stroke();
 const layout=ticketTextLayout(t,transaction,font);t.fillStyle=TICKET_INK;
 for(const [key,weight] of [['name',900],['category',800]]){const group=layout[key];t.font=weight+' '+group.size+'px '+font;group.lines.forEach((line,i)=>t.fillText(line,cx,group.firstY+i*group.lineHeight));}
 t.fillStyle='#695740';t.font='500 64px '+font;t.fillText('나에게 온 작은 선물',cx,3040);
 const tag=makeCanvas(256,144),tg=tag.getContext('2d');tg.fillStyle='#fffaf0';tg.fillRect(0,0,256,144);tg.fillStyle='#62533e';tg.textAlign='center';tg.font='600 23px '+font;tg.fillText('선물이 도착했어요',128,82);
 return {wrapping,back,grain,roughness,ticket,tag};
}
