import * as C from '../core.js';
export function academicYearOf(date){const text=String(date||'');if(!/^\d{4}-\d{2}-\d{2}$/.test(text))return null;const year=Number(text.slice(0,4)),month=Number(text.slice(5,7));return month>=1&&month<=12?year-(month<3?1:0):null;}
export function archiveRange(year){return{from:`${year}-03-01`,to:C.addDays(`${year+1}-03-01`,-1)};}
function legacyYears(database,student){
 const year=Number(student.academicYear),current=Number(database.settings[0].academicYear);
 if(Number.isInteger(year)&&year<current&&year>=2000)return[year];
 return[...new Set((database.records||[]).filter(r=>r.studentIds?.includes(student.id)).map(r=>academicYearOf(r.date)).filter(y=>y>=2000&&y<current))];
}
export function archivedYears(database){
 const current=Number(database.settings[0].academicYear),metadata=database.settings[0].academicArchives||{};
 return[...new Set([...Object.keys(metadata).map(Number),...database.students.filter(s=>s.deletedAt).flatMap(s=>legacyYears(database,s))])].filter(y=>Number.isInteger(y)&&y>=2000&&y<current).sort((a,b)=>b-a);
}
export function makeArchiveEntry(database,year=Number(database.settings[0].academicYear)){
 const students=C.activeStudents(database).map(({id,no,name,nickname,gender})=>({id,no,name,nickname:nickname||'',gender:gender||'',academicYear:year}));
 return{year,...archiveRange(year),className:database.settings[0].className,createdAt:C.now(),studentIds:students.map(s=>s.id),students,assignmentIds:database.assignments.filter(a=>!a.deletedAt).map(a=>a.id),routineIds:database.routines.filter(r=>!r.deletedAt).map(r=>r.id),eventIds:database.events.map(r=>r.id),timetableIds:database.timetables.map(r=>r.id)};
}
export function academicArchive(database,year){
 if(!archivedYears(database).includes(Number(year)))throw Error('보관된 학년도를 선택하세요.');
 const meta=database.settings[0].academicArchives?.[String(year)]||{},range=archiveRange(Number(year)),within=row=>row.date>=range.from&&row.date<=range.to;
 const members=Array.isArray(meta.students)?meta.students:database.students.filter(s=>s.deletedAt&&legacyYears(database,s).includes(Number(year)));
 const students=members.filter(s=>s&&typeof s.id==='string'&&typeof s.name==='string').map(({id,no,name,gender,nickname})=>({id,no,name,gender,nickname})).sort((a,b)=>a.no-b.no||a.name.localeCompare(b.name)),ids=new Set(students.map(s=>s.id));
 const records=database.records.filter(r=>within(r)&&r.studentIds?.some(id=>ids.has(id)));
 const attendance=database.attendance.filter(r=>within(r)&&ids.has(r.studentId));
 const assignmentStates=database.assignmentStates.filter(r=>within(r)&&ids.has(r.studentId)),routineStates=database.routineStates.filter(r=>within(r)&&ids.has(r.studentId));
 const recordIds=new Set(records.map(r=>r.id)),incidentIds=new Set(records.map(r=>r.incidentId).filter(Boolean));
 const incidents=database.incidents.filter(r=>(within(r)&&r.studentIds?.some(id=>ids.has(id)))||incidentIds.has(r.id)||r.linkedIds?.some(id=>recordIds.has(id)));
 return{year:Number(year),className:meta.className||database.settings[0].className,...range,students,records,attendance,assignmentStates,routineStates,incidents,events:database.events.filter(r=>within(r)&&(!meta.eventIds||meta.eventIds.includes(r.id))),timetables:database.timetables.filter(r=>within(r)&&(!meta.timetableIds||meta.timetableIds.includes(r.id))),assignments:database.assignments.filter(a=>(meta.assignmentIds||assignmentStates.map(s=>s.assignmentId)).includes(a.id)),routines:database.routines.filter(r=>(meta.routineIds||routineStates.map(s=>s.routineId)).includes(r.id))};
}
