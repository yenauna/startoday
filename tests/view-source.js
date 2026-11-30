import {readFileSync} from 'node:fs';
export function viewSource(name){
 const source=readFileSync(new URL('../js/tabs/'+name+'.js',import.meta.url),'utf8');
 const helper=name==='records'?'shared/record-draft':name==='timetable'?'components/schedule-slots':null;
 const prefix=helper?readFileSync(new URL('../js/'+helper+'.js',import.meta.url),'utf8').replace(/^const (?:timetableEditor|dayEditor)=.*\n/gm,''):'';
 return (prefix+'\n'+source).replace(/^import .*;\n/gm,'').replace(/^export \{.*?\};\n/gm,'').replace(/^export /gm,'');
}
