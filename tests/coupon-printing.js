import assert from 'node:assert/strict';

export async function assertTicketPrinting(page){
 const spec=await page.evaluate(async()=>{
  await document.fonts.ready;
  const C=await import('/js/components/coupon-card.js'),P=await import('/js/components/coupon-paper.js'),K=await import('/js/components/capsule-textures.js'),font=getComputedStyle(document.body).fontFamily;
  const transaction={itemName:'우리 반 보드게임 쿠폰',itemCategory:'함께 누리는 혜택'},ticket=P.createCouponTextures(transaction).ticket,ctx=ticket.getContext('2d'),layout=P.ticketTextLayout(ctx,transaction,font),pixels=ctx.getImageData(0,0,ticket.width,ticket.height).data;
  const ink=group=>{let count=0;const top=Math.floor(group.firstY-group.size),bottom=Math.ceil(group.firstY+(group.lines.length-1)*group.lineHeight+group.size);for(let y=top;y<bottom;y++)for(let x=0;x<ticket.width;x++){const i=(y*ticket.width+x)*4;if(pixels[i]===26&&pixels[i+1]===18&&pixels[i+2]===11)count++;}return count;};
  const capsule=K.createCapsuleTextures(transaction).ticket;
  const variants=['책갈피','우리 반 보드게임 쿠폰','아주 긴 선물 이름과 친구와 함께 누리는 혜택 '.repeat(10)].map(itemName=>{
   const {name,category}=P.ticketTextLayout(ctx,{itemName,itemCategory:'친구들과 함께 사용할 수 있는 특별하고 긴 선물 분류'},font);
   const fits=(group,width,weight)=>{ctx.font=weight+' '+group.size+'px '+font;return group.lines.every(line=>ctx.measureText(line).width<=width);};
   return {nameFits:fits(name,2160,900),categoryFits:fits(category,2080,800),nameBottom:name.firstY+(name.lines.length-1)*name.lineHeight+name.size/2,categoryTop:category.firstY-category.size/2,categoryBottom:category.firstY+(category.lines.length-1)*category.lineHeight+category.size/2};
  });
  return {width:ticket.width,height:ticket.height,capsuleWidth:capsule.width,capsuleHeight:capsule.height,nameInk:ink(layout.name),categoryInk:ink(layout.category),nameRatio:layout.name.size/C.TICKET_WIDTH,categoryRatio:C.TICKET_CATEGORY_SIZE/C.TICKET_WIDTH,variants};
 });
 assert.equal(spec.width,2560);assert.equal(spec.height,3200);assert.equal(spec.capsuleWidth,spec.width);assert.equal(spec.capsuleHeight,spec.height);assert(spec.nameInk>5000);assert(spec.categoryInk>5000);assert(spec.nameRatio>=.13);assert(spec.categoryRatio>=.075);
 for(const v of spec.variants){assert(v.nameFits&&v.categoryFits);assert(v.nameBottom<v.categoryTop);assert(v.categoryBottom<3000);}
 return spec;
}
