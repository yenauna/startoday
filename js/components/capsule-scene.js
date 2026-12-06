import * as T from '../../vendor/coupon-three-0.180.0.js';
import {createCapsuleWorld,stepCapsules,CAPSULE_POCKET_POSITION} from './capsule-physics.js';
import {createCapsuleModel} from './capsule-model.js';
import {createCapsuleTextures} from './capsule-textures.js';
import {revealedCardPose} from './coupon-card.js';

export function createCapsuleScene(host,transaction,{reduced=false,onStage=()=>{},onReady=()=>{},onReveal=()=>{},onContextLost=()=>{},onProject=()=>{}}={}){
 const canvas=document.createElement('canvas');canvas.className='capsule-webgl';canvas.setAttribute('aria-hidden','true');let context;
 try{context=canvas.getContext('webgl2',{alpha:true,antialias:true,powerPreference:'low-power'});}catch{return null;}if(!context)return null;
 let renderer,model,environment;
 try{
  renderer=new T.WebGLRenderer({canvas,context,alpha:true,antialias:true,powerPreference:'low-power'});renderer.setPixelRatio(Math.min(window.devicePixelRatio||1,1.5));renderer.shadowMap.enabled=true;renderer.shadowMap.type=T.PCFSoftShadowMap;renderer.outputColorSpace=T.SRGBColorSpace;renderer.toneMapping=T.ACESFilmicToneMapping;renderer.toneMappingExposure=.95;renderer.setClearColor(0,0);
  const textures=createCapsuleTextures(transaction);if(!textures)throw Error('capsule-texture-unavailable');model=createCapsuleModel(textures,renderer.capabilities.getMaxAnisotropy());
  const pmrem=new T.PMREMGenerator(renderer),room=new T.RoomEnvironment();environment=pmrem.fromScene(room,.04);room.dispose();pmrem.dispose();
 }catch{model?.dispose();environment?.dispose();renderer?.dispose();renderer?.forceContextLoss();return null;}
 const scene=new T.Scene(),camera=new T.PerspectiveCamera(35,1,.1,60),world=createCapsuleWorld();scene.environment=environment.texture;scene.environmentIntensity=.55;scene.add(model.machine);
 scene.add(new T.HemisphereLight('#fffdf6','#a9c3d9',.9));
 const key=new T.DirectionalLight('#fff9ed',2.1);key.position.set(-4,6,7);key.castShadow=true;key.shadow.mapSize.set(512,512);Object.assign(key.shadow.camera,{left:-5,right:5,top:5,bottom:-5,near:.1,far:24});key.shadow.normalBias=.015;scene.add(key);
 const fill=new T.DirectionalLight('#dfeeff',.9);fill.position.set(4,2,5);scene.add(fill);const rim=new T.DirectionalLight('#ffefd4',1.4);rim.position.set(-1,4,-3);scene.add(rim);
 const floor=new T.Mesh(new T.PlaneGeometry(24,24),new T.ShadowMaterial({color:'#3d5671',opacity:.15}));floor.rotation.x=-Math.PI/2;floor.position.y=-2.76;floor.receiveShadow=true;scene.add(floor);
 host.prepend(canvas);model.updateCapsules(world);
 let disposed=false,visible=true,frame=0,frames=0,last=0,phase='idle',start=null,dialStart=0;
 const rect=()=>host.getBoundingClientRect();
 function request(){if(!disposed&&!frame&&visible&&!document.hidden)frame=requestAnimationFrame(paint);}
 function setPhase(next){phase=next;start=null;onStage(next);}
 // 느린 첫 그림자 프레임 때문에 중간 개봉 연출이 통째로 건너뛰지 않게 한다.
 function progress(duration,dt){start=start===null?0:start+Math.min(250,dt*1000);return reduced?1:Math.min(1,start/duration);}
 function resize(){if(disposed)return;const r=rect();if(!r.width||!r.height)return;renderer.setSize(r.width,r.height,false);camera.aspect=r.width/r.height;const d=Math.max(9.8,6.4/camera.aspect);camera.position.set(.14,.06,1).normalize().multiplyScalar(d);camera.lookAt(0,.02,0);camera.updateProjectionMatrix();request();}
 function project(point){const r=rect(),p=model.machine.localToWorld(point.clone()).project(camera);return {x:(p.x+1)*r.width/2,y:(1-p.y)*r.height/2};}
 function projectCircle(center,radius){const c=project(center),x=project(center.clone().add(new T.Vector3(radius,0,0))),y=project(center.clone().add(new T.Vector3(0,radius,0)));return {...c,size:Math.max(Math.abs(x.x-c.x),Math.abs(y.y-c.y))*2};}
 function paint(time){
  frame=0;if(disposed||!visible||document.hidden)return;const dt=Math.min(.25,(time-(last||time))/1000);last=time;let active=false,afterRender=null;
  if(phase==='turning'){
   const p=progress(1400,dt);model.dial.rotation.z=dialStart-(1-(1-p)**2)*Math.PI*3;stepCapsules(world,reduced ? .12 : dt,1);model.updateCapsules(world);active=true;
   if(p>=1){const chosen=world.balls.findIndex(b=>b.style===1);if(chosen>=0)world.balls.splice(chosen,1);model.updateCapsules(world);setPhase('dropping');model.drop(0);}
  }else if(phase==='dropping'){
   const p=progress(700,dt);stepCapsules(world,reduced ? .12 : dt,0);model.updateCapsules(world);model.drop(p);active=true;
   if(p>=1){setPhase('capsule');active=false;afterRender=onReady;}
  }else if(phase==='opening'){
   const p=progress(1450,dt);model.open(p);const q=Math.max(0,(p-.22)/.78),ease=1-(1-q)**3,target=revealedCardPose(camera,model.machine);
   model.card.visible=q>0;model.card.position.lerpVectors(new T.Vector3(CAPSULE_POCKET_POSITION.x,CAPSULE_POCKET_POSITION.y,CAPSULE_POCKET_POSITION.z),target.position,ease);model.card.quaternion.copy(target.quaternion);model.card.scale.setScalar(.06+.94*ease);active=true;
   if(p>=1){setPhase('revealed');active=false;afterRender=onReveal;}
  }else if(phase==='revealed'){const target=revealedCardPose(camera,model.machine);model.card.position.copy(target.position);model.card.quaternion.copy(target.quaternion);model.card.scale.setScalar(1);}
  model.machine.updateMatrixWorld(true);
  try{renderer.render(scene,camera);}catch{onContextLost();return;}
  const cardPoints=model.card.visible?[[-1,-1],[-1,1],[1,-1],[1,1]].map(([x,y])=>model.card.localToWorld(new T.Vector3(x*1.38,y*1.67,.035)).project(camera)):[];
  const cardWidth=cardPoints.length?(Math.max(...cardPoints.map(p=>p.x))-Math.min(...cardPoints.map(p=>p.x)))/2:0,cardHeight=cardPoints.length?(Math.max(...cardPoints.map(p=>p.y))-Math.min(...cardPoints.map(p=>p.y)))/2:0;
  Object.assign(canvas.dataset,{frames:String(++frames),phase,moving:String(active),dialAngle:model.dial.rotation.z.toFixed(4),collisions:String(world.collisions),capsuleCount:String(world.balls.length),capsuleMotion:world.balls.slice(0,3).map(b=>[b.x,b.y,b.z].map(v=>v.toFixed(3)).join(',')).join(';'),dropY:model.capsule.position.y.toFixed(3),shellGap:(model.top.position.y-model.bottom.position.y).toFixed(3),starVisible:String(model.star.visible),particlesVisible:String(model.dust.visible),cardWidth:cardWidth.toFixed(4),cardHeight:cardHeight.toFixed(4),drawCalls:String(renderer.info.render.calls)});
  const dial=projectCircle(new T.Vector3(0,-.88,1.03),.43),capsule=projectCircle(model.capsule.position.clone(),.32);onProject({dial,capsule});afterRender?.();if(active)request();
 }
 function lost(event){event.preventDefault();if(!disposed)onContextLost();}canvas.addEventListener('webglcontextlost',lost);
 const ro=new ResizeObserver(resize);ro.observe(host);const io=new IntersectionObserver(entries=>{visible=entries[0].isIntersecting;if(visible){last=0;request();}else{cancelAnimationFrame(frame);frame=0;}});io.observe(host);
 const visibility=()=>{if(document.hidden){cancelAnimationFrame(frame);frame=0;}else{last=0;request();}};document.addEventListener('visibilitychange',visibility);resize();
 return {canvas,
  previewTurn(angle){if(phase!=='idle')return;model.dial.rotation.z=-angle;request();},
  turn(){if(phase!=='idle')return false;dialStart=model.dial.rotation.z;setPhase('turning');request();return true;},
  open(){if(phase!=='capsule')return false;setPhase('opening');request();return true;},
  setReduced(value){reduced=value;request();},
  dispose(){if(disposed)return;disposed=true;cancelAnimationFrame(frame);ro.disconnect();io.disconnect();document.removeEventListener('visibilitychange',visibility);canvas.removeEventListener('webglcontextlost',lost);model.dispose();environment.dispose();floor.geometry.dispose();floor.material.dispose();key.shadow.dispose();scene.clear();renderer.dispose();renderer.forceContextLoss();canvas.remove();}
 };
}
