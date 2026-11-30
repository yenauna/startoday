export function waitForRuntime(){
 if(window.supabase?.createClient)return Promise.resolve();
 return new Promise((resolve,reject)=>{
  let script=document.querySelector('script[data-runtime-sdk]');
  const finish=error=>{clearTimeout(timer);script?.removeEventListener('load',loaded);script?.removeEventListener('error',failed);document.removeEventListener('readystatechange',complete);error?reject(error):resolve();};
  const loaded=()=>window.supabase?.createClient?finish():failed();
  const failed=()=>finish(Error('연결 모듈을 불러오지 못했습니다. 네트워크를 확인하세요.'));
  const complete=()=>{if(document.readyState==='complete'&&!window.supabase?.createClient)failed();};
  const timer=setTimeout(failed,20000);
  if(!script){script=document.createElement('script');script.dataset.runtimeSdk='';script.defer=true;script.src=new URL('vendor/supabase-js-2.49.8.min.js',document.baseURI).href;script.integrity='sha384-l7yJnh/cWKcqeTC5adHUdc5b+J4Kb2QTGRSkCQehn1YT5xEFlrgwnXOYuvrtI1F6';script.crossOrigin='anonymous';script.addEventListener('load',loaded);script.addEventListener('error',failed);document.head.append(script);}
  else{script.addEventListener('load',loaded);script.addEventListener('error',failed);document.addEventListener('readystatechange',complete);complete();}
 });
}
