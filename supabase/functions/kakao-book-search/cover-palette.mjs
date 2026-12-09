const MAX_BYTES=384*1024, MAX_PIXELS=1024*1024;
export function coverThumbnail(value) {
  try {
    if(typeof value!=='string'||value.length>2048)return '';
    const url=new URL(value);
    if(url.protocol!=='https:'||url.port||url.username||url.password||!/^(?:search[1-4]\.kakaocdn\.net|t1\.daumcdn\.net)$/.test(url.hostname))return '';
    url.hash='';return url.href;
  }catch{return '';}
}
// 디코더에 넘기기 전에 압축 파일 크기·픽셀 수와 PNG 압축 형식을 제한한다.
export function createCoverDecoder(decodeJpeg,decodePng) {
  return bytes=>{
    if(!(bytes instanceof Uint8Array)||bytes.length<24||bytes.length>MAX_BYTES)throw Error('IMAGE_INVALID');
    let image;
    if(bytes[0]===0xff&&bytes[1]===0xd8){
      image=decodeJpeg(bytes,{useTArray:true,formatAsRGBA:true,tolerantDecoding:false,maxResolutionInMP:1,maxMemoryUsageInMB:32});
    }else if([137,80,78,71,13,10,26,10].every((n,i)=>bytes[i]===n)){
      const view=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength),width=view.getUint32(16),height=view.getUint32(20);
      if(bytes.length<33||!width||!height||width*height>MAX_PIXELS||bytes[24]!==8||bytes[26]!==0||bytes[27]!==0||bytes[28]!==0)throw Error('IMAGE_INVALID');
      image=decodePng(bytes);
    }else throw Error('IMAGE_UNSUPPORTED');
    if(!image?.width||!image.height||image.width*image.height>MAX_PIXELS||image.data?.length!==image.width*image.height*4)throw Error('IMAGE_INVALID');
    return image;
  };
}
const hex=rgb=>'#'+rgb.map(v=>Math.round(v).toString(16).padStart(2,'0')).join('');
export function imagePalette({width,height,data}) {
  if(!width||!height||width*height>MAX_PIXELS||data?.length!==width*height*4)return [];
  const bins=new Map(),step=Math.max(1,Math.ceil(Math.sqrt(width*height/4096)));
  for(let y=0;y<height;y+=step)for(let x=0;x<width;x+=step){
    const i=(y*width+x)*4;if(data[i+3]<128)continue;
    const rgb=[data[i],data[i+1],data[i+2]],key=rgb.map(v=>v>>4).join(',');
    const bin=bins.get(key)||{count:0,rgb:[0,0,0]};bin.count++;rgb.forEach((v,j)=>bin.rgb[j]+=v);bins.set(key,bin);
  }
  const colors=[...bins.values()].map(b=>({count:b.count,rgb:b.rgb.map(v=>v/b.count)}));
  const colored=colors.filter(c=>Math.max(...c.rgb)-Math.min(...c.rgb)>24&&Math.max(...c.rgb)>30&&Math.min(...c.rgb)<235);
  const pool=(colored.reduce((sum,c)=>sum+c.count,0)>colors.reduce((sum,c)=>sum+c.count,0)*.15?colored:colors).sort((a,b)=>b.count-a.count||hex(a.rgb).localeCompare(hex(b.rgb)));
  const picked=[];
  for(const color of [...pool,...colors.sort((a,b)=>b.count-a.count)]){
    if(picked.every(rgb=>Math.hypot(...rgb.map((v,i)=>v-color.rgb[i]))>=48))picked.push(color.rgb);
    if(picked.length===3)break;
  }
  if(!picked.length)return [];
  if(picked.length<2)picked.push(picked[0].map(v=>v*.65+250*.35));
  if(picked.length<3)picked.push(picked[0].map(v=>v*.7+70*.3));
  return picked.map(hex);
}
async function imageBytes(response) {
  if(!response.ok||!/^image\/(?:jpeg|png)(?:;|$)/i.test(response.headers.get('Content-Type')||'')||Number(response.headers.get('Content-Length')||0)>MAX_BYTES){await response.body?.cancel();throw Error('IMAGE_INVALID');}
  const reader=response.body?.getReader();if(!reader)throw Error('IMAGE_INVALID');
  let size=0;const chunks=[];
  try{for(;;){const {done,value}=await reader.read();if(done)break;size+=value.length;if(size>MAX_BYTES){await reader.cancel();throw Error('IMAGE_LIMIT');}chunks.push(value);}}finally{reader.releaseLock();}
  const bytes=new Uint8Array(size);let offset=0;for(const chunk of chunks){bytes.set(chunk,offset);offset+=chunk.length;}return bytes;
}
export function createCoverPaletteReader({fetcher=fetch,decodeImage,now=Date.now}) {
  const cache=new Map();
  return async value=>{
    const url=coverThumbnail(value);if(!url||!decodeImage)return [];
    const existing=cache.get(url);if(existing&&existing.until>now())return existing.promise;
    if(cache.size>=256)cache.delete(cache.keys().next().value);
    const entry={until:now()+86400000,promise:null};
    entry.promise=(async()=>{
      try {
        const response=await fetcher(url,{redirect:'error',credentials:'omit',headers:{Accept:'image/jpeg, image/png'},signal:AbortSignal.timeout(2500)});
        const palette=imagePalette(await decodeImage(await imageBytes(response)));
        if(!palette.length)entry.until=now()+300000;
        return palette;
      }catch{entry.until=now()+300000;return [];}
    })();
    cache.set(url,entry);return entry.promise;
  };
}
export async function coverPalettes(thumbnails,readPalette) {
  const results=new Array(thumbnails.length);let cursor=0;
  await Promise.all(Array.from({length:Math.min(3,thumbnails.length)},async()=>{
    for(;;){const index=cursor++;if(index>=thumbnails.length)return;results[index]={thumbnail:thumbnails[index],palette:await readPalette(thumbnails[index])};}
  }));
  return results;
}
