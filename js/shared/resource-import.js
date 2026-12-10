import {parseCSV} from './csv.js';
export function parseResourceText(text){if(String(text).length>2000000)throw Error('붙여넣기는 200만 자 이내로 나누어 주세요.');return parseCSV(text,String(text).includes('\t')?'\t':',',true);}
export function matchResourceRows(rows,roster){
 if(!Array.isArray(rows)||rows.length>501)throw Error('한 번에 500행까지 배부할 수 있습니다.');
 const header=rows[0]||[],hasHeader=/^(번호|이름|학생|성명|학번)$/u.test(String(header[0]).trim())&&/^(이름|성명|내용|자료|인증번호|코드)$/u.test(String(header[1]).trim()),threeColumns=hasHeader&&header.length>=3&&/^(이름|성명)$/u.test(String(header[1]).trim());
 let data=hasHeader?rows.slice(1):rows;if(data.length>500)throw Error('한 번에 500행까지 배부할 수 있습니다.');
 const seen=new Set();return data.map((row,index)=>{const target=String(row[0]??'').trim(),three=threeColumns,content=String(three?row.slice(2).join('\t'):row.slice(1).join('\t')).replace(/\r\n?/g,'\n');let candidates=[];
  const both=target.match(/^(\d+)\s*[.·번]\s*(\S.*)$/u),number=target.match(/^(\d+)\s*번?$/u);
  if(both)candidates=roster.filter(s=>s.no===Number(both[1])&&s.name===both[2].trim()&&(!three||s.name===String(row[1]).trim()));else if(number)candidates=roster.filter(s=>s.no===Number(number[1])&&(!three||s.name===String(row[1]).trim()));else candidates=roster.filter(s=>s.name===target);
  let error=!target?'학생 표시 없음':candidates.length>1?'동명이인 · 번호로 구분':!candidates.length?'명단과 맞지 않음':seen.has(candidates[0].id)?'같은 학생 중복':!content.trim()?'내용 없음':content.length>20000?'내용 20000자 초과':'';const student=error?null:candidates[0];if(student)seen.add(student.id);return {line:index+1,target,body:content,studentId:student?.id||null,studentName:student?`${student.no}. ${student.name}`:'',error};});
}
