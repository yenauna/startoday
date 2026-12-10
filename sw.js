const CACHE_VERSION='startoday-static-v3';
const STATIC_PATHS=new Set(["vendor/pretendard-1.3.9-dynamic-subset.css", "vendor/supabase-js-2.49.8.min.js", "assets/logo-icon.jpg", "assets/character-default.webp", "assets/avatar/mascot_star.webp", "assets/avatar/mascot_bunny.webp", "assets/avatar/mascot_bear.webp", "assets/avatar/mascot_chick.webp", "assets/avatar/mascot_penguin.webp", "assets/avatar/mascot_lion.webp", "assets/avatar/mascot_elephant.webp", "assets/avatar/mascot_shiba.webp", "assets/avatar/mascot_poodle.webp", "assets/avatar/mascot_husky.webp", "assets/avatar/mascot_crocodile.webp", "assets/avatar/mascot_hedgehog.webp", "assets/bg-pastel-nebula.webp", "css/common.css", "css/dashboard.css", "css/classroom.css", "css/nebula.css", "css/print.css", "vendor/fonts/PretendardVariable.subset.83.woff2", "vendor/fonts/PretendardVariable.subset.7.woff2", "vendor/fonts/PretendardVariable.subset.44.woff2", "vendor/fonts/PretendardVariable.subset.41.woff2", "vendor/fonts/PretendardVariable.subset.37.woff2", "vendor/fonts/PretendardVariable.subset.29.woff2", "vendor/fonts/PretendardVariable.subset.89.woff2", "vendor/fonts/PretendardVariable.subset.33.woff2", "vendor/fonts/PretendardVariable.subset.69.woff2", "vendor/fonts/PretendardVariable.subset.87.woff2", "vendor/fonts/PretendardVariable.subset.86.woff2", "vendor/fonts/PretendardVariable.subset.78.woff2", "vendor/fonts/PretendardVariable.subset.40.woff2", "vendor/fonts/PretendardVariable.subset.80.woff2", "vendor/fonts/PretendardVariable.subset.36.woff2", "vendor/fonts/PretendardVariable.subset.66.woff2", "vendor/fonts/PretendardVariable.subset.34.woff2", "vendor/fonts/PretendardVariable.subset.35.woff2", "vendor/fonts/PretendardVariable.subset.14.woff2", "vendor/fonts/PretendardVariable.subset.79.woff2", "vendor/fonts/PretendardVariable.subset.50.woff2", "vendor/fonts/PretendardVariable.subset.5.woff2", "vendor/fonts/PretendardVariable.subset.55.woff2", "vendor/fonts/PretendardVariable.subset.8.woff2", "vendor/fonts/PretendardVariable.subset.43.woff2", "vendor/fonts/PretendardVariable.subset.13.woff2", "vendor/fonts/PretendardVariable.subset.57.woff2", "vendor/fonts/PretendardVariable.subset.17.woff2", "vendor/fonts/PretendardVariable.subset.90.woff2", "vendor/fonts/PretendardVariable.subset.49.woff2", "vendor/fonts/PretendardVariable.subset.25.woff2", "vendor/fonts/PretendardVariable.subset.10.woff2", "vendor/fonts/PretendardVariable.subset.74.woff2", "vendor/fonts/PretendardVariable.subset.20.woff2", "vendor/fonts/PretendardVariable.subset.26.woff2", "vendor/fonts/PretendardVariable.subset.24.woff2", "vendor/fonts/PretendardVariable.subset.9.woff2", "vendor/fonts/PretendardVariable.subset.75.woff2", "vendor/fonts/PretendardVariable.subset.28.woff2", "vendor/fonts/PretendardVariable.subset.58.woff2", "vendor/fonts/PretendardVariable.subset.2.woff2", "vendor/fonts/PretendardVariable.subset.22.woff2", "vendor/fonts/PretendardVariable.subset.70.woff2", "vendor/fonts/PretendardVariable.subset.39.woff2", "vendor/fonts/PretendardVariable.subset.1.woff2", "vendor/fonts/PretendardVariable.subset.88.woff2", "vendor/fonts/PretendardVariable.subset.68.woff2", "vendor/fonts/PretendardVariable.subset.72.woff2", "vendor/fonts/PretendardVariable.subset.31.woff2", "vendor/fonts/PretendardVariable.subset.0.woff2", "vendor/fonts/PretendardVariable.subset.63.woff2", "vendor/fonts/PretendardVariable.subset.15.woff2", "vendor/fonts/PretendardVariable.subset.38.woff2", "vendor/fonts/PretendardVariable.subset.53.woff2", "vendor/fonts/PretendardVariable.subset.27.woff2", "vendor/fonts/PretendardVariable.subset.56.woff2", "vendor/fonts/PretendardVariable.subset.47.woff2", "vendor/fonts/PretendardVariable.subset.45.woff2", "vendor/fonts/PretendardVariable.subset.77.woff2", "vendor/fonts/PretendardVariable.subset.21.woff2", "vendor/fonts/PretendardVariable.subset.30.woff2", "vendor/fonts/PretendardVariable.subset.60.woff2", "vendor/fonts/PretendardVariable.subset.59.woff2", "vendor/fonts/PretendardVariable.subset.3.woff2", "vendor/fonts/PretendardVariable.subset.54.woff2", "vendor/fonts/PretendardVariable.subset.73.woff2", "vendor/fonts/PretendardVariable.subset.46.woff2", "vendor/fonts/PretendardVariable.subset.71.woff2", "vendor/fonts/PretendardVariable.subset.4.woff2", "vendor/fonts/PretendardVariable.subset.82.woff2", "vendor/fonts/PretendardVariable.subset.11.woff2", "vendor/fonts/PretendardVariable.subset.52.woff2", "vendor/fonts/PretendardVariable.subset.62.woff2", "vendor/fonts/PretendardVariable.subset.32.woff2", "vendor/fonts/PretendardVariable.subset.91.woff2", "vendor/fonts/PretendardVariable.subset.18.woff2", "vendor/fonts/PretendardVariable.subset.65.woff2", "vendor/fonts/PretendardVariable.subset.19.woff2", "vendor/fonts/PretendardVariable.subset.48.woff2", "vendor/fonts/PretendardVariable.subset.23.woff2", "vendor/fonts/PretendardVariable.subset.76.woff2", "vendor/fonts/PretendardVariable.subset.51.woff2", "vendor/fonts/PretendardVariable.subset.42.woff2", "vendor/fonts/PretendardVariable.subset.12.woff2", "vendor/fonts/PretendardVariable.subset.6.woff2", "vendor/fonts/PretendardVariable.subset.81.woff2", "vendor/fonts/PretendardVariable.subset.64.woff2", "vendor/fonts/PretendardVariable.subset.85.woff2", "vendor/fonts/PretendardVariable.subset.84.woff2", "vendor/fonts/PretendardVariable.subset.67.woff2", "vendor/fonts/PretendardVariable.subset.61.woff2", "vendor/fonts/PretendardVariable.subset.16.woff2"]);
// 해시·버전이 붙은 파일은 내용이 바뀌면 이름도 바뀌므로 캐시를 먼저 쓴다. 그 밖의 CSS·JS·이미지는 배포 직후 옛 파일이 남지 않도록 네트워크를 먼저 읽는다.
const IMMUTABLE_PREFIXES=['static/','vendor/'];
const scope=new URL(self.registration.scope);
const CACHE_NAME=CACHE_VERSION+':'+scope.pathname;
function staticPath(request){
 if(request.method!=='GET'||request.destination==='document'||request.headers?.has('authorization'))return null;
 const url=new URL(request.url);if(url.origin!==scope.origin||url.search||!url.pathname.startsWith(scope.pathname))return null;
 const path=url.pathname.slice(scope.pathname.length);
 return STATIC_PATHS.has(path)?path:null;
}
function cacheFirst(path){return IMMUTABLE_PREFIXES.some(prefix=>path.startsWith(prefix));}
function storable(response){return response.ok&&response.status===200&&response.type==='basic'&&!response.redirected&&/javascript|text\/css|font\/|application\/font|image\//i.test(response.headers.get('content-type')||'')&&!/no-store|private/i.test(response.headers.get('cache-control')||'');}
async function store(cache,request,response){if(storable(response))await cache.put(request,response.clone()).catch(()=>{});}
self.addEventListener('install',()=>self.skipWaiting());
self.addEventListener('activate',event=>event.waitUntil((async()=>{try{for(const key of await caches.keys())if(key.startsWith('startoday-static-')&&key.endsWith(':'+scope.pathname)&&key!==CACHE_NAME)await caches.delete(key);}catch{}await self.clients.claim();})()));
self.addEventListener('fetch',event=>{
 const path=staticPath(event.request);
 if(!path)return;
 event.respondWith((async()=>{
  let cache;try{cache=await caches.open(CACHE_NAME);}catch{return fetch(event.request);}
  if(cacheFirst(path)){
   const cached=await cache.match(event.request).catch(()=>null);
   const update=fetch(event.request).then(response=>store(cache,event.request,response).then(()=>response));
   if(cached){event.waitUntil(update.catch(()=>{}));return cached;}
   return update;
  }
  try{
   const response=await fetch(event.request);
   if(storable(response))await store(cache,event.request,response);
   else if(!response.ok){const cached=await cache.match(event.request).catch(()=>null);if(cached)return cached;}
   return response;
  }catch(error){
   const cached=await cache.match(event.request).catch(()=>null);
   if(cached)return cached;
   throw error;
  }
 })());
});
