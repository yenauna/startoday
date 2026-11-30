import {uid} from '../core.js';
export function favoriteUrl(value){
 const text=String(value||'').trim();
 if(!text||text.length>2048)throw Error('웹사이트 주소를 입력하세요.');
 let url;try{url=new URL(/^[a-z][a-z0-9+.-]*:/i.test(text)?text:'https://'+text);}catch{throw Error('올바른 웹사이트 주소를 입력하세요.');}
 if(!['http:','https:'].includes(url.protocol)||url.username||url.password)throw Error('로그인 정보가 없는 http 또는 https 주소만 사용할 수 있습니다.');
 return url.href;
}
export function teacherFavorites(database){
 const rows=database?.settings?.[0]?.teacherFavorites;
 return(Array.isArray(rows)?rows:[]).flatMap(row=>{try{if(!row||typeof row.id!=='string'||!String(row.name||'').trim())return[];return[{id:row.id,name:String(row.name).slice(0,80),url:favoriteUrl(row.url)}];}catch{return[];}});
}
export function favoriteOps(database,action,payload){
 const settings=database.settings[0],rows=teacherFavorites(database),id=String(payload.id||'');
 if(action==='delete'){if(!rows.some(row=>row.id===id))throw Error('즐겨찾기를 찾지 못했습니다.');return[{table:'settings',id:settings.id,data:{...settings,teacherFavorites:rows.filter(row=>row.id!==id)}}];}
 if(action!=='save')throw Error('즐겨찾기 작업을 확인하세요.');
 const name=String(payload.name||'').trim();if(!name||name.length>80)throw Error('이름은 1~80자로 입력하세요.');
 const row={id:id||uid(),name,url:favoriteUrl(payload.url)};
 if(id&&!rows.some(old=>old.id===id))throw Error('즐겨찾기가 변경되었습니다. 다시 열어 주세요.');
 if(!id&&rows.length>=100)throw Error('즐겨찾기는 100개까지 저장할 수 있습니다.');
 return[{table:'settings',id:settings.id,data:{...settings,teacherFavorites:id?rows.map(old=>old.id===id?row:old):[...rows,row]}}];
}
