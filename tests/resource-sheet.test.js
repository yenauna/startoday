import {test} from 'node:test';
import assert from 'node:assert/strict';
import {zipSync,strToU8} from 'fflate';
import {readResourceXlsx} from '../js/shared/resource-sheet.js';
test('시트 파일은 입력 크기·압축 해제 크기·항목 수를 XML 해석 전에 제한한다',()=>{
 assert.throws(()=>readResourceXlsx(new Uint8Array(5*1024*1024+1)),/5MB/);
 assert.throws(()=>readResourceXlsx(new Uint8Array([1,2,3])),/읽지 못/);
 const bomb=zipSync({'xl/sharedStrings.xml':new Uint8Array(8*1024*1024+1)});assert.throws(()=>readResourceXlsx(bomb),/너무 큽/);
 const many=zipSync(Object.fromEntries(Array.from({length:201},(_,index)=>['unused/'+index,strToU8('내용')])));assert.throws(()=>readResourceXlsx(many),/너무 큽/);
});
