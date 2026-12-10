// 첫 시트의 저장된 셀 값만 읽는다. 수식·외부 링크·매크로는 실행하지 않는다.
import {unzipSync} from '../../vendor/resource-zip-0.8.2.js';
const LIMIT=8*1024*1024;
export function readResourceXlsx(bytes){try{return readSheet(bytes);}catch(error){if(/[가-힣]/u.test(error.message))throw error;throw Error('XLSX 파일을 읽지 못했습니다. CSV 파일이나 붙여넣기를 이용해 주세요.');}}
const elements=(node,name)=>[...(node?.getElementsByTagNameNS('*',name)||[])];
function readSheet(bytes){
 if(!(bytes instanceof Uint8Array)||bytes.length>5*1024*1024)throw Error('파일은 5MB 이내로 올려 주세요.');
 let count=0,total=0;const files=unzipSync(bytes,{filter:entry=>{if(++count>200||entry.originalSize>LIMIT||(total+=entry.originalSize)>LIMIT)throw Error('압축을 푼 파일이 너무 큽니다. 첫 시트의 내용만 줄여 주세요.');return /^(?:xl\/(?:sharedStrings\.xml|styles\.xml|workbook\.xml|_rels\/workbook\.xml\.rels|worksheets\/sheet[^/]*\.xml))$/.test(entry.name);}});
 const xml=name=>{const data=files[name];if(!data)return null;const text=new TextDecoder().decode(data);if(/<!DOCTYPE|<!ENTITY/iu.test(text))throw Error('읽을 수 없는 문서 형식입니다.');const doc=new DOMParser().parseFromString(text,'application/xml');if(doc.querySelector('parsererror'))throw Error('시트 내용을 읽을 수 없습니다.');return doc;};
 const workbook=xml('xl/workbook.xml'),first=elements(workbook,'sheet')[0],relId=first?.getAttribute('r:id'),rels=xml('xl/_rels/workbook.xml.rels');
 const relation=elements(rels,'Relationship').find(row=>row.getAttribute('Id')===relId);if(relation?.getAttribute('TargetMode')==='External')throw Error('외부 시트는 읽을 수 없습니다.');
 const target=relation?.getAttribute('Target')||'worksheets/sheet1.xml';if(!/^(?:\/xl\/)?(?:worksheets\/sheet[^/]*\.xml)$/u.test(target))throw Error('첫 시트를 찾을 수 없습니다.');
 const sheet=xml(target.startsWith('/xl/')?target.slice(1):'xl/'+target);if(!sheet)throw Error('첫 시트를 찾을 수 없습니다.');
 const strings=xml('xl/sharedStrings.xml'),shared=elements(strings,'si').map(node=>elements(node,'t').map(t=>t.textContent).join(''));
 const styles=xml('xl/styles.xml'),formats=new Map(elements(styles,'numFmt').map(row=>[row.getAttribute('numFmtId'),row.getAttribute('formatCode')])),cellFormats=elements(elements(styles,'cellXfs')[0],'xf').map(row=>formats.get(row.getAttribute('numFmtId'))||'');
 const rows=elements(sheet,'row');if(rows.length>501)throw Error('첫 시트는 500행 이내로 나누어 주세요.');
 return rows.map(row=>{const values=[];for(const cell of elements(row,'c')){const ref=cell.getAttribute('r')||'',letters=ref.match(/^[A-Z]+/u)?.[0];if(!letters)throw Error('셀 위치를 확인해 주세요.');let column=0;for(const char of letters)column=column*26+char.charCodeAt(0)-64;if(column>20)continue;const raw=elements(cell,'v')[0]?.textContent||'',type=cell.getAttribute('t'),text=type==='s'?shared[Number(raw)]??'':type==='inlineStr'?elements(cell,'t').map(t=>t.textContent).join(''):raw;if(text.length>20000)throw Error('셀 내용은 20000자 이내로 나누어 주세요.');const format=cellFormats[Number(cell.getAttribute('s'))];values[column-1]=!type&&/^0{2,20}$/u.test(format||'')&&/^\d+$/u.test(text)?text.padStart(format.length,'0'):text;}return Array.from({length:values.length},(_,i)=>values[i]??'');}).filter(row=>row.some(value=>value.trim()));
}
