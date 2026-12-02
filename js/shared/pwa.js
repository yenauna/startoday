let pendingPwaInstall=null,configured=false,refreshing=false,hadController=false,pendingUpdate=false,retryTimer=null;
const reloadGuards=new Set(),editedFields=new WeakSet(),initialValues=new WeakMap();
export function registerReloadGuard(guard){reloadGuards.add(guard);return()=>reloadGuards.delete(guard);}
function filterField(field){
 return !!field.closest?.('#record-filter,.statistics-filters,.student-period-controls,.student-custom-range,.archive-filters,.notice-phrase-filters,.survey-rounds,.calendar-toolbar,.notice-date-row,.notice-calendar-panel')||field.id==='dash-date'||['date','month','search'].includes(field.type)&&!field.closest?.('form');
}
function managed(field){return !!field.closest?.('[data-pwa-managed]');}
function currentValue(field){return ['checkbox','radio'].includes(field.type)?field.checked:field.isContentEditable?field.innerHTML:field.value;}
function defaultValue(field){
 if(['checkbox','radio'].includes(field.type))return field.defaultChecked;
 if(field.tagName==='SELECT')return [...field.options].find(option=>option.defaultSelected)?.value??field.options[0]?.value??'';
 return field.defaultValue??'';
}
function trackField(event){
 const field=event.target?.closest?.('input,textarea,select,[contenteditable=true]');
 if(!field||filterField(field)||managed(field))return;
 if(!initialValues.has(field))initialValues.set(field,event.type==='focusin'?currentValue(field):field.isContentEditable?null:defaultValue(field));
 if(event.type!=='focusin')editedFields.add(field);
}
export function safeToReload(){
 if(document.querySelector('dialog[open]'))return false;
 for(const guard of reloadGuards){try{if(guard())return false;}catch{return false;}}
 for(const field of document.querySelectorAll('input:not([type=hidden]),textarea,select,[contenteditable=true]')){
  if(field.offsetParent===null||field.closest('[hidden]')||filterField(field)||managed(field))continue;
  const original=initialValues.has(field)?initialValues.get(field):defaultValue(field);
  if((editedFields.has(field)||!field.isContentEditable)&&currentValue(field)!==original)return false;
 }
 return true;
}
function clearRetry(){if(retryTimer!==null){clearTimeout(retryTimer);retryTimer=null;}}
function tryReload(){
 if(!pendingUpdate||refreshing)return;
 if(document.visibilityState!=='hidden'){clearRetry();return;}
 if(safeToReload()){
  clearRetry();refreshing=true;
  try{location.reload();pendingUpdate=false;}catch{refreshing=false;}
 }
 if(pendingUpdate&&!refreshing&&retryTimer===null)retryTimer=setTimeout(()=>{retryTimer=null;tryReload();},1000);
}
export function setupPwa(){
 if(configured)return;configured=true;
 window.addEventListener('beforeinstallprompt',event=>{event.preventDefault();pendingPwaInstall=event;});
 if(!('serviceWorker' in navigator)||!(location.protocol==='https:'||['localhost','127.0.0.1'].includes(location.hostname)))return;
 hadController=Boolean(navigator.serviceWorker.controller);
 // Keep update requests pending until editing/saving ends; only reload a hidden page.
 navigator.serviceWorker.addEventListener('controllerchange',()=>{
  if(!hadController){hadController=true;return;}
  if(refreshing)return;pendingUpdate=true;tryReload();
 });
 for(const type of ['focusin','input','change'])document.addEventListener(type,event=>{trackField(event);if(type!=='focusin')setTimeout(tryReload,0);},true);
 document.addEventListener('visibilitychange',tryReload);
 document.addEventListener('close',()=>setTimeout(tryReload,0),true);
 window.addEventListener('pageshow',tryReload);window.addEventListener('startoday-sync',tryReload);
 navigator.serviceWorker.register(new URL('sw.js',document.baseURI)).then(registration=>{if(hadController)registration.update().catch(()=>{});}).catch(()=>{});
}
export async function requestPwaInstall(){
 if(!pendingPwaInstall)return false;const event=pendingPwaInstall;pendingPwaInstall=null;await event.prompt();await event.userChoice;return true;
}
