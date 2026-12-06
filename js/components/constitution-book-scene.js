import * as T from '../../vendor/coupon-three-0.180.0.js';
import {createBookModel} from './constitution-book-model.js';
import {bookPrintTexture,drawBookPage,createBookCloth,createBookFoilMask} from './constitution-book-textures.js';
import {bookPagePoint} from './constitution-book-geometry.js';
import {BOOK_PAGE_WIDTH as W,BOOK_TEXTURE_WIDTH,BOOK_TEXTURE_HEIGHT} from './constitution-book-layout.js';

export function createConstitutionBookScene(host,pages,{index=0,wide=false,open=false,reduced=false,onContextLost=()=>{}}={}){
 const canvas=document.createElement('canvas');canvas.className='constitution-webgl';canvas.setAttribute('aria-hidden','true');let context;
 try{context=canvas.getContext('webgl2',{alpha:true,antialias:true,powerPreference:'low-power'});}catch{return null;}if(!context)return null;
 let renderer,model,environment,cloth,foil;
 try{
  renderer=new T.WebGLRenderer({canvas,context,alpha:true,antialias:true,powerPreference:'low-power'});renderer.setPixelRatio(Math.min(devicePixelRatio||1,1.5));renderer.shadowMap.enabled=true;renderer.shadowMap.type=T.PCFSoftShadowMap;renderer.outputColorSpace=T.SRGBColorSpace;renderer.toneMapping=T.ACESFilmicToneMapping;renderer.toneMappingExposure=.95;renderer.setClearColor(0,0);
  cloth=new T.CanvasTexture(createBookCloth());cloth.wrapS=cloth.wrapT=T.RepeatWrapping;cloth.repeat.set(3,4);
  const font=getComputedStyle(document.body).fontFamily;foil=new T.CanvasTexture(createBookFoilMask(font));foil.minFilter=foil.magFilter=T.LinearFilter;foil.generateMipmaps=false;
  model=createBookModel({cloth,foil,total:pages.length,pageTexture:i=>bookPrintTexture(drawBookPage(pages[i],i,pages.length,font),renderer.capabilities.getMaxAnisotropy())});
  const pmrem=new T.PMREMGenerator(renderer),room=new T.RoomEnvironment();environment=pmrem.fromScene(room,.04);room.dispose();pmrem.dispose();
 }catch{model?.dispose();cloth?.dispose();foil?.dispose();environment?.dispose();renderer?.dispose();renderer?.forceContextLoss();return null;}
 const scene=new T.Scene(),camera=new T.PerspectiveCamera(34,1,.1,50),ray=new T.Raycaster();scene.environment=environment.texture;scene.environmentIntensity=.55;scene.add(model.book);
 scene.add(new T.HemisphereLight('#fffaf0','#aec7de',1.2));
 const key=new T.DirectionalLight('#fff9ed',2.5);key.position.set(-4,6,10);key.castShadow=true;key.shadow.mapSize.set(512,512);Object.assign(key.shadow.camera,{left:-7,right:7,top:6,bottom:-6,near:.1,far:30});key.shadow.normalBias=.012;scene.add(key);
 const fill=new T.DirectionalLight('#e2f1ff',1);fill.position.set(5,1,7);scene.add(fill);const rim=new T.DirectionalLight('#ffe8b8',1.4);rim.position.set(-2,-3,4);scene.add(rim);
 const floor=new T.Mesh(new T.PlaneGeometry(24,20),new T.ShadowMaterial({color:'#37516b',opacity:.17}));floor.position.z=-.5;floor.receiveShadow=true;scene.add(floor);host.prepend(canvas);
 let disposed=false,visible=true,frame=0,frames=0,last=0,animation=null,flipping=false,direction=1,progress=0,speed=0,grip=.5,cover=open?1:0,tiltX=0,tiltY=0,targetX=0,targetY=0;
 model.spread(index,wide);model.opening(cover);
 const rect=()=>host.getBoundingClientRect();
 function request(){if(!disposed&&!frame&&visible&&!document.hidden)frame=requestAnimationFrame(paint);}
 function cameraFit(){const width=wide?3.5+(6.65-3.5)*cover:3.5-.32*cover,cx=wide?1.56*(1-cover):1.56,d=Math.max(4.65/(2*Math.tan(Math.PI*34/360)*.92),width/(2*Math.tan(Math.PI*34/360)*camera.aspect*.94));camera.position.set(cx+d*.08,-d*(.4-.2*cover),d);camera.lookAt(cx,0,0);camera.updateProjectionMatrix();camera.updateMatrixWorld(true);}
 function resize(){if(disposed)return;const r=rect();if(!r.width||!r.height)return;renderer.setSize(r.width,r.height,false);camera.aspect=r.width/r.height;cameraFit();request();}
 function project(x,y,z=.14){const p=model.book.localToWorld(new T.Vector3(x,y,z)).project(camera),r=rect();return {x:(p.x+1)*r.width/2,y:(1-p.y)*r.height/2};}
 function paint(time){
  frame=0;if(disposed||!visible||document.hidden)return;const dt=Math.min(.25,(time-(last||time))/1000);last=time;let active=false,done=null;
  if(animation){animation.elapsed+=dt;const p=reduced?1:Math.min(1,animation.elapsed/animation.duration),e=1-(1-p)**3,value=animation.from+(animation.to-animation.from)*e;
   if(animation.type==='cover'){cover=value;model.opening(cover);}else progress=value;
   active=p<1;if(!active){done=animation.done;animation=null;}
  }
  if(reduced){targetX=targetY=tiltX=tiltY=0;}else{const blend=1-Math.exp(-dt/70*1000);tiltX+=(targetX-tiltX)*blend;tiltY+=(targetY-tiltY)*blend;active||=Math.abs(targetX-tiltX)+Math.abs(targetY-tiltY)>.0002;}
  model.book.rotation.set(tiltY,tiltX,0);if(flipping)model.curl(direction>0?progress:1-progress,speed,grip);
  cameraFit();model.book.updateMatrixWorld(true);
  try{renderer.render(scene,camera);}catch{onContextLost();return;}
  const right=project(.06+W*.66,0),left=project(-.06-W*.66,0),a=project(.06,0),b=project(W+.06,0),root=bookPagePoint(0,.5,direction>0?progress:1-progress,speed,grip),tip=bookPagePoint(1,.5,direction>0?progress:1-progress,speed,grip);
  Object.assign(canvas.dataset,{engine:'three.js r180',reducedMotion:String(reduced),frames:String(++frames),moving:String(active),open:String(cover),coverAngle:model.cover.rotation.y.toFixed(4),leafProgress:progress.toFixed(4),leafDepth:model.depth.toFixed(4),leafChord:Math.hypot(tip.x-root.x,tip.z-root.z).toFixed(4),flipping:String(flipping),wide:String(wide),pageWidth:Math.abs(b.x-a.x).toFixed(2),rightX:right.x.toFixed(2),rightY:right.y.toFixed(2),leftX:left.x.toFixed(2),leftY:left.y.toFixed(2),cachedPages:String(model.cachedPages),textureWidth:String(BOOK_TEXTURE_WIDTH),textureHeight:String(BOOK_TEXTURE_HEIGHT),anisotropy:String(renderer.capabilities.getMaxAnisotropy()),shadowType:String(renderer.shadowMap.type),drawCalls:String(renderer.info.render.calls),tilt:[tiltX,tiltY].map(v=>v.toFixed(4)).join(',')});
  done?.();if(active)request();
 }
 function animate(type,to,done){
  // 글 보기에서 책이 화면 밖에 있어도 다음 쪽을 바로 읽을 수 있다.
  if(!visible||document.hidden){animation=null;if(type==='cover'){cover=to;model.opening(cover);}else progress=to;done?.();request();return;}
  animation={type,from:type==='cover'?cover:progress,to,done,elapsed:0,duration:Math.max(.18,(type==='cover'?.78:.64)*Math.abs(to-(type==='cover'?cover:progress)))};request();
 }
 function lost(event){event.preventDefault();if(!disposed)onContextLost();}canvas.addEventListener('webglcontextlost',lost);
 const ro=new ResizeObserver(resize);ro.observe(host);const io=new IntersectionObserver(entries=>{visible=entries[0].isIntersecting;if(visible){last=0;request();}else{cancelAnimationFrame(frame);frame=0;}},{rootMargin:'100px'});io.observe(host);
 const visibility=()=>{if(document.hidden){cancelAnimationFrame(frame);frame=0;}else{last=0;request();}};document.addEventListener('visibilitychange',visibility);resize();
 return {canvas,
  view(next,dual,opened){index=next;wide=dual;cover=opened?1:0;animation=null;flipping=false;progress=0;model.spread(index,wide);model.opening(cover);request();},
  cover(p){cover=Math.max(0,Math.min(1,p));model.opening(cover);request();},animateCover(to,done){animate('cover',to,done);},
  beginFlip(step){if(flipping||animation)return false;direction=step;progress=0;flipping=true;speed=0;grip=.5;model.beginFlip(step);request();return true;},
  curl(p,velocity=0,y=.5){progress=Math.max(0,Math.min(1,p));speed=Math.min(2,Math.abs(velocity));grip=y;request();},
  animateFlip(to,done){animate('flip',to,done);},
  pick(clientX,clientY){const r=rect();ray.setFromCamera(new T.Vector2((clientX-r.left)/r.width*2-1,1-(clientY-r.top)/r.height*2),camera);model.book.updateMatrixWorld(true);const targets=cover<.1?[model.cover.getObjectByName('front-hardcover')]:[model.pageRight,...(wide?[model.pageLeft]:[])];const hit=ray.intersectObjects(targets,false)[0];return hit?{side:hit.object===model.pageLeft?-1:1,grip:hit.uv?.y??.5}:null;},
  tilt(x,y){if(reduced)return;const r=rect();targetX=((x-r.left)/r.width-.5)*.09;targetY=((y-r.top)/r.height-.5)*.055;request();},resetTilt(){targetX=targetY=0;request();},setReduced(value){reduced=value;request();},
  dispose(){if(disposed)return;disposed=true;cancelAnimationFrame(frame);animation=null;ro.disconnect();io.disconnect();document.removeEventListener('visibilitychange',visibility);canvas.removeEventListener('webglcontextlost',lost);model.dispose();cloth.dispose();foil.dispose();environment.dispose();floor.geometry.dispose();floor.material.dispose();key.shadow.dispose();scene.clear();renderer.dispose();renderer.forceContextLoss();canvas.remove();}
 };
}
