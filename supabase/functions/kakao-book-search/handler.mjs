const headersFor = origin => ({'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store','Vary':'Origin',...(origin ? {'Access-Control-Allow-Origin':origin,'Access-Control-Allow-Headers':'authorization, x-client-info, apikey, content-type','Access-Control-Allow-Methods':'POST, OPTIONS'} : {})});
const reply = (status, body, headers) => new Response(JSON.stringify(body), {status,headers});
const thumbnail = coverThumbnail;
async function readBody(request) {
  const reader=request.body?.getReader();if(!reader)throw Error('INPUT');let size=0;const chunks=[];
  try{for(;;){const {done,value}=await reader.read();if(done)break;size+=value.byteLength;if(size>8192){await reader.cancel();throw Error('INPUT');}chunks.push(value);}}finally{reader.releaseLock();}
  const bytes=new Uint8Array(size);let offset=0;for(const part of chunks){bytes.set(part,offset);offset+=part.length;}return JSON.parse(new TextDecoder().decode(bytes));
}
export function createBookSearchHandler({apiKey, databaseUrl, anonKey, allowedOrigins='https://yenauna.github.io', fetcher=fetch,decodeImage}) {
  const origins=new Set(allowedOrigins.split(',').map(v=>v.trim()).filter(Boolean));
  const readPalette=createCoverPaletteReader({fetcher,decodeImage});
  return async request => {
    const origin=request.headers.get('Origin'), headers=headersFor(origin&&origins.has(origin)?origin:null);
    if(origin&&!origins.has(origin))return reply(403,{error:'ORIGIN_FORBIDDEN'},headers);
    if(request.method==='OPTIONS')return new Response(null,{status:204,headers});
    if(request.method!=='POST')return reply(405,{error:'METHOD_NOT_ALLOWED'},headers);
    if(!request.headers.get('Content-Type')?.includes('application/json'))return reply(400,{error:'INVALID_INPUT'},headers);
    let body;try{body=await readBody(request);}catch{return reply(400,{error:'INVALID_INPUT'},headers);}
    const paletteOnly=body?.action==='palette';
    const thumbnails=paletteOnly?(Array.isArray(body.thumbnails)?body.thumbnails:[body.thumbnail]):[];
    const query=typeof body?.query==='string'?body.query.trim():'',page=body?.page??1;
    if(paletteOnly?(!thumbnails.length||thumbnails.length>6||thumbnails.some(url=>!thumbnail(url))):(!query||Array.from(query).length>100||!Number.isInteger(page)||page<1||page>20))return reply(400,{error:'INVALID_INPUT'},headers);
    if(!databaseUrl||!anonKey||!paletteOnly&&!apiKey)return reply(503,{error:'SEARCH_NOT_CONFIGURED'},headers);
    // Student credentials are sent only in the request body, never URLs or logs.
    const identity=body.identity||{},access={p_class_id:body.classId||null};
    for(const key of ['p_school','p_grade','p_class','p_no','p_password','p_name'])access[key]=identity[key]??null;
    try {
      const authorization=request.headers.get('Authorization')||`Bearer ${anonKey}`;
      const auth=await fetcher(`${databaseUrl.replace(/\/$/,'')}/rest/v1/rpc/startoday_book_search_access`,{method:'POST',headers:{'Content-Type':'application/json','apikey':anonKey,'Authorization':authorization},body:JSON.stringify(access),signal:AbortSignal.timeout(5000)});
      if(!auth.ok)return reply(401,{error:'AUTH_REQUIRED'},headers);
      const permission=await auth.json();
      if(permission?.allowed!==true)return reply(permission?.reason==='RATE_LIMIT'?429:401,{error:permission?.reason==='RATE_LIMIT'?'RATE_LIMIT':'AUTH_REQUIRED'},headers);
      if(paletteOnly)return reply(200,{palettes:await coverPalettes([...new Set(thumbnails.map(thumbnail))],readPalette)},headers);
      const url=new URL('https://dapi.kakao.com/v3/search/book');url.search=new URLSearchParams({query,page:String(page),size:'12',sort:'accuracy'}).toString();
      const upstream=await fetcher(url,{headers:{Authorization:`KakaoAK ${apiKey}`},signal:AbortSignal.timeout(5000)});
      if(!upstream.ok)return reply(503,{error:'SEARCH_UNAVAILABLE'},headers);
      const data=await upstream.json();
      const books=(Array.isArray(data.documents)?data.documents:[]).slice(0,12).map(b=>{
        const text=(v,n)=>String(v??'').slice(0,n),title=text(b.title,200),contents=text(b.contents,4000);
        return {title,authors:(Array.isArray(b.authors)?b.authors:[]).map(v=>text(v,100)).join(', ').slice(0,300),publisher:text(b.publisher,200),thumbnail:thumbnail(b.thumbnail),contents,isbn:text(b.isbn,100),comicWarning:/만화|코믹|웹툰|코믹스/u.test(`${title} ${contents}`)};
      });
      const palettes=await coverPalettes([...new Set(books.map(b=>b.thumbnail).filter(Boolean))],readPalette);
      return reply(200,{books:books.map(b=>({...b,palette:palettes.find(p=>p.thumbnail===b.thumbnail)?.palette||[]})),page,hasMore:data.meta?.is_end===false&&page<20},headers);
    } catch {return reply(503,{error:'SEARCH_UNAVAILABLE'},headers);}
  };
}
import {coverThumbnail,createCoverPaletteReader,coverPalettes} from './cover-palette.mjs';
