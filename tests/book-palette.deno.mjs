import jpeg from 'npm:jpeg-js@0.4.4';
// @ts-types="npm:@types/pngjs@6.0.5"
import png from 'npm:pngjs@7.0.0';
import {Buffer} from 'node:buffer';
import {createCoverDecoder,imagePalette} from '../supabase/functions/kakao-book-search/cover-palette.mjs';

Deno.test('Edge 런타임에서 JPEG·PNG의 실제 3색 표지를 디코딩한다',()=>{
  const width=48,height=48,data=Buffer.alloc(width*height*4);
  for(let y=0;y<height;y++)for(let x=0;x<width;x++){
    const i=(y*width+x)*4;data.set([[194,68,58],[62,134,99],[59,92,153]][Math.floor(x/16)],i);data[i+3]=255;
  }
  const decode=createCoverDecoder(jpeg.decode,bytes=>png.PNG.sync.read(Buffer.from(bytes)));
  for(const bytes of [jpeg.encode({width,height,data},95).data,png.PNG.sync.write({width,height,data})]){
    const palette=imagePalette(decode(bytes));
    if(palette.length!==3||new Set(palette).size!==3)throw Error('표지 팔레트 추출 실패');
  }
});
