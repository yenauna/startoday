import {render} from '../app.js';
import {btn,esc} from './ui.js';
const loaders={favorites:()=>import('../components/favorites.js'),archives:()=>import('../tabs/year-archives.js'),
 records:()=>import('../tabs/records.js'),students:()=>import('../tabs/students.js'),incidents:()=>import('../tabs/incidents.js'),
 schedule:()=>import('../tabs/timetable.js'),assignments:()=>import('../tabs/assignments.js'),routines:()=>import('../tabs/routines.js'),
 praise:()=>import('../components/praise-view.js'),
 economy:()=>import('../tabs/economy.js'),square:()=>import('../tabs/square.js'),tools:()=>import('../tabs/tools.js'),seats:()=>import('../tabs/seats.js'),
 notices:()=>import('../tabs/notices.js'),settings:()=>import('../tabs/settings.js'),surveys:()=>import('../tabs/surveys.js'),
 classroom:()=>import('../tabs/classroom.js'),student:()=>import('../tabs/student-view.js')
};
const modules=new Map(),pending=new Map(),failures=new Map(),watching=new Set();
export const loadedScreen=key=>modules.get(key);
export function loadScreen(key){
 if(modules.has(key))return Promise.resolve(modules.get(key));
 if(!loaders[key])return Promise.reject(Error('화면을 확인하세요.'));
 if(!pending.has(key))pending.set(key,loaders[key]().then(module=>{modules.set(key,module);failures.delete(key);return module;}).catch(error=>{failures.set(key,error);throw error;}).finally(()=>pending.delete(key)));
 return pending.get(key);
}
export const screenAction=(key,method,...args)=>loadScreen(key).then(module=>module[method](...args));
export function lazyView(key,method){
 const module=loadedScreen(key);if(module)return module[method]();
 if(!failures.has(key)&&!watching.has(key)){watching.add(key);loadScreen(key).catch(()=>{}).finally(()=>{watching.delete(key);render();});}
 const error=failures.get(key);
 return `<section class="panel deferred-screen" role="status" aria-live="polite"><p>${error?'화면을 불러오지 못했습니다. 연결을 확인하고 다시 시도하세요.':'화면을 불러오고 있습니다…'}</p>${error?btn('다시 시도',()=>{failures.delete(key);render();}):''}</section>`;
}
