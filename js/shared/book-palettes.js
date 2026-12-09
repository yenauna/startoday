import {normalizeBookPalette} from './book-shelf.js';

const KEY='startoday-book-palettes-v1',TTL=30*86400000,FAIL_TTL=30*60000,MAX=200;
export function paletteThumbnail(value) {
  try {const url=new URL(value);if(typeof value!=='string'||value.length>2048||url.protocol!=='https:'||url.port||url.username||url.password||!/^(?:search[1-4]\.kakaocdn\.net|t1\.daumcdn\.net)$/.test(url.hostname))return '';url.hash='';return url.href;}catch{return '';}
}
export function createBookPaletteCache({storage,now=Date.now}={}) {
  const cache=new Map(),pending=new Map();
  try {
    const text=storage?.getItem(KEY);if(text?.length<500000){const rows=JSON.parse(text);if(Array.isArray(rows))for(const row of rows.slice(-MAX))if(paletteThumbnail(row?.thumbnail)&&normalizeBookPalette(row.palette)&&Number.isFinite(row.at)&&row.at<=now()&&now()-row.at<TTL)cache.set(paletteThumbnail(row.thumbnail),{palette:normalizeBookPalette(row.palette),at:row.at});}
  }catch{}
  const get=thumbnail=>{const row=cache.get(paletteThumbnail(thumbnail));return row&&now()-row.at<(row.palette?TTL:FAIL_TTL)?row.palette:null;};
  const persist=()=>{try{storage?.setItem(KEY,JSON.stringify([...cache].filter(([,row])=>row.palette).slice(-MAX).map(([thumbnail,row])=>({thumbnail,...row}))));}catch{}};
  const put=rows=>{
    for(const row of rows||[]){const url=paletteThumbnail(row?.thumbnail),palette=normalizeBookPalette(row?.palette);if(!url||!palette)continue;cache.delete(url);cache.set(url,{palette,at:now()});}
    while(cache.size>MAX)cache.delete(cache.keys().next().value);persist();
  };
  const load=async(books,loader,onPalette=()=>{})=>{
    const urls=[...new Set(books.map(book=>paletteThumbnail(book.thumbnail)).filter(Boolean))];
    const missing=urls.filter(url=>{const row=cache.get(url);return !row||now()-row.at>=(row.palette?TTL:FAIL_TTL);});
    for(let i=0;i<missing.length;){
      const batch=[];let bytes=0;
      while(i<missing.length&&batch.length<6&&bytes+missing[i].length<=6000){bytes+=missing[i].length;batch.push(missing[i++]);}
      const fresh=batch.filter(url=>!pending.has(url));
      if(fresh.length){
        const job=Promise.resolve().then(async()=>{
          try {
            const data=await loader(fresh),rows=(data?.palettes||[]).filter(row=>fresh.includes(paletteThumbnail(row?.thumbnail)));
            put(rows);
          }catch{}
          finally{for(const url of fresh){if(!get(url))cache.set(url,{palette:null,at:now()});pending.delete(url);}while(cache.size>MAX)cache.delete(cache.keys().next().value);}
        });
        fresh.forEach(url=>pending.set(url,job));
      }
      await Promise.all([...new Set(batch.map(url=>pending.get(url)).filter(Boolean))]);
      if(batch.some(url=>get(url)))onPalette();
    }
  };
  return {get,put,load};
}
let storage;
try {storage=globalThis.localStorage;}catch{}
export const bookPaletteCache=createBookPaletteCache({storage});
