export const BOOK_PAGE_WIDTH=3,BOOK_PAGE_HEIGHT=4;
export const BOOK_TEXTURE_WIDTH=1536,BOOK_TEXTURE_HEIGHT=2048,BOOK_BODY_SIZE=108,BOOK_LINE_HEIGHT=150;
export const BOOK_INK='#1a1915',BOOK_PAPER='#fcf9f2';

export function wrapBookLines(text,measure,width=1260){
 const chars=Array.from(String(text)),lines=[];let start=0;
 while(start<chars.length){
  let end=start+1;
  while(end<chars.length&&measure(chars.slice(start,end+1).join(''))<=width)end++;
  if(end<chars.length){let space=-1;for(let i=start+Math.floor((end-start)*.4);i<end;i++)if(/\s/u.test(chars[i]))space=i;if(space>=start)end=space+1;}
  lines.push(chars.slice(start,end).join(''));start=end;
 }
 return lines;
}

// 표시용 쪽만 더 나눈다. 교사 원문과 저장 데이터는 바꾸지 않는다.
export function layoutBookPages(source,measure){
 const pages=[];
 for(const section of source){
  const firstPage=pages.length;
  let page=null,y=550,lastBlock=-1;
  const fresh=()=>{page={part:section.part,title:section.title,blocks:[],lines:[],records:[]};pages.push(page);y=550;lastBlock=-1;};fresh();
  for(const [blockIndex,block] of section.blocks.entries()){
   if(page.lines.length)y+=36;
   const indent=block.type==='clause'?64:0,lines=wrapBookLines(block.text,t=>measure(t,BOOK_BODY_SIZE,550),1260-indent);
   for(const [lineIndex,raw] of lines.entries()){
    if(y>1800)fresh();
    if(lastBlock!==blockIndex){page.blocks.push({type:lineIndex? 'paragraph':block.type,text:''});lastBlock=blockIndex;}
    page.blocks.at(-1).text+=raw;
    page.records.push({raw,type:block.type,blockIndex,lineIndex});page.lines.push({text:raw.trim(),x:138+indent,y,type:block.type,first:lineIndex===0});y+=BOOK_LINE_HEIGHT;
   }
  }
  if(pages.length-firstPage>1&&page.lines.length===1){
   const previous=pages.at(-2);page.records.unshift(...previous.records.splice(-2));
   for(const target of [previous,page]){target.lines=[];target.blocks=[];let y=550,last=-1;for(const record of target.records){if(last!==record.blockIndex){if(target.lines.length)y+=36;target.blocks.push({type:record.lineIndex?'paragraph':record.type,text:''});last=record.blockIndex;}target.blocks.at(-1).text+=record.raw;target.lines.push({text:record.raw.trim(),x:138+(record.type==='clause'?64:0),y,type:record.type,first:record.lineIndex===0});y+=BOOK_LINE_HEIGHT;}}
  }
 }
 return pages.map(({records,...page})=>({...page,body:page.blocks.map(block=>block.text).join('\n')}));
}
