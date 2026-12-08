import * as T from '../../vendor/coupon-three-0.180.0.js';
import {createCapsuleWorld,stepCapsules,CAPSULE_POCKET_POSITION} from './capsule-physics.js';
import {createCapsuleModel} from './capsule-model.js';
import {createCapsuleTextures} from './capsule-textures.js';
import {revealedCardPose} from './coupon-card.js';

const TURN_TOTAL=1400,DROP_TOTAL=700,OPEN_TOTAL=1560;
const OPEN_HOLD=130;                 // 히트스톱: 웅크렸다 터지기까지의 정지 시간
const SHAKE_SECONDS=.24,PUNCH_SECONDS=.15;
const DIAL_SPRING={stiffness:260,damping:12};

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
 // 터지는 지점의 번쩍임·충격파는 3D 위에 얹는 DOM 한 겹으로 그린다(CSS 애니메이션).
 const impact=document.createElement('span');impact.className='capsule-impact';impact.hidden=true;impact.setAttribute('aria-hidden','true');impact.innerHTML='<i class="capsule-flash"></i><i class="capsule-shockwave"></i>';host.append(impact);
 host.prepend(canvas);model.updateCapsules(world);
 let disposed=false,visible=true,frame=0,frames=0,last=0,phase='idle',start=null,dialStart=0,settle=null,impacted=false,braced=false,impactTimer=0,impacts=0;
 const effect={punch:1,shake:1},baseCamera=new T.Vector3();
 const rect=()=>host.getBoundingClientRect();
 function request(){if(!disposed&&!frame&&visible&&!document.hidden)frame=requestAnimationFrame(paint);}
 function setPhase(next){phase=next;start=null;onStage(next);}
 // 느린 첫 그림자 프레임 때문에 중간 개봉 연출이 통째로 건너뛰지 않게 한다.
 function progress(duration,dt){start=start===null?0:start+Math.min(250,dt*1000);return reduced?1:Math.min(1,start/duration);}
 function resize(){if(disposed)return;const r=rect();if(!r.width||!r.height)return;renderer.setSize(r.width,r.height,false);camera.aspect=r.width/r.height;const d=Math.max(9.8,6.4/camera.aspect);camera.position.set(.14,.06,1).normalize().multiplyScalar(d);baseCamera.copy(camera.position);camera.lookAt(0,.02,0);camera.updateProjectionMatrix();request();}
 function project(point){const r=rect(),p=model.machine.localToWorld(point.clone()).project(camera);return {x:(p.x+1)*r.width/2,y:(1-p.y)*r.height/2};}
 function projectCircle(center,radius){const c=project(center),x=project(center.clone().add(new T.Vector3(radius,0,0))),y=project(center.clone().add(new T.Vector3(0,radius,0)));return {...c,size:Math.max(Math.abs(x.x-c.x),Math.abs(y.y-c.y))*2};}
 function hit(){
  const point=projectCircle(model.capsule.position.clone(),.32);
  impact.hidden=false;impact.style.left=point.x+'px';impact.style.top=point.y+'px';
  impact.classList.remove('is-hit');void impact.offsetWidth;impact.classList.add('is-hit');
  clearTimeout(impactTimer);impactTimer=setTimeout(()=>{impact.classList.remove('is-hit');impact.hidden=true;},640);
  effect.punch=0;effect.shake=0;canvas.dataset.impact=String(++impacts);
 }
 function paint(time){
  frame=0;if(disposed||!visible||document.hidden)return;const dt=Math.min(.25,(time-(last||time))/1000);last=time;let active=false,afterRender=null;braced=false;
  if(settle){
   // 손을 떼면 다이얼이 스프링 탄성으로 제자리까지 튕겨 돌아간다.
   let remaining=Math.max(1/240,dt);
   while(remaining>0){const step=Math.min(remaining,1/120);settle.velocity+=(-DIAL_SPRING.stiffness*settle.angle-DIAL_SPRING.damping*settle.velocity)*step;settle.angle+=settle.velocity*step;remaining-=step;}
   model.dial.rotation.z=settle.angle;settle.since+=dt;
   if((Math.abs(settle.angle)<.003&&Math.abs(settle.velocity)<.06)||settle.since>1.2){model.dial.rotation.z=0;settle=null;}
   active=true;
  }
  if(phase==='turning'){
   const p=progress(TURN_TOTAL,dt);model.dial.rotation.z=dialStart-(1-(1-p)**2)*Math.PI*3;stepCapsules(world,reduced ? .12 : dt,1);model.updateCapsules(world);active=true;
   if(p>=1){const chosen=world.balls.findIndex(b=>b.style===1);if(chosen>=0)world.balls.splice(chosen,1);model.updateCapsules(world);setPhase('dropping');model.drop(0);}
  }else if(phase==='dropping'){
   const p=progress(DROP_TOTAL,dt);stepCapsules(world,reduced ? .12 : dt,0);model.updateCapsules(world);model.drop(p);active=true;
   if(p>=1){setPhase('capsule');active=false;afterRender=onReady;}
  }else if(phase==='opening'){
   const p=progress(OPEN_TOTAL,dt),elapsed=p*OPEN_TOTAL,holding=!reduced&&elapsed<OPEN_HOLD;
   if(holding){
    // 웅크리며 잠깐 멈췄다가 팡 터진다.
    braced=true;model.brace(elapsed/OPEN_HOLD);active=true;
   }else{
    if(!impacted){impacted=true;if(!reduced)hit();}
    const q=Math.max(0,Math.min(1,(elapsed-OPEN_HOLD)/(OPEN_TOTAL-OPEN_HOLD)));
    model.open(q);
    const ease=1-(1-q)**3,pop=Math.sin(Math.min(1,q/.6)*Math.PI),target=revealedCardPose(camera,model.machine);
    model.card.visible=q>0;model.card.position.lerpVectors(new T.Vector3(CAPSULE_POCKET_POSITION.x,CAPSULE_POCKET_POSITION.y,CAPSULE_POCKET_POSITION.z),target.position,ease);model.card.quaternion.copy(target.quaternion);
    const scale=.06+.94*ease;model.card.scale.set(scale*(1+.12*pop),scale*(1-.07*pop),scale);
    active=true;
    if(p>=1){setPhase('revealed');model.card.scale.setScalar(1);active=false;afterRender=onReveal;}
   }
  }else if(phase==='revealed'){const target=revealedCardPose(camera,model.machine);model.card.position.copy(target.position);model.card.quaternion.copy(target.quaternion);model.card.scale.setScalar(1);}
  model.machine.updateMatrixWorld(true);
  // 줌 펀치 + 화면 흔들림: 카메라만 잠깐 움직이고 기준 자리로 곧 돌아온다.
  camera.position.copy(baseCamera);
  if(effect.punch<1||effect.shake<1){
   if(effect.punch<1)effect.punch=Math.min(1,effect.punch+dt/PUNCH_SECONDS);
   if(effect.shake<1)effect.shake=Math.min(1,effect.shake+dt/SHAKE_SECONDS);
   const punch=effect.punch>=1?0:Math.sin(effect.punch*Math.PI);
   camera.position.multiplyScalar(1-.055*punch);
   if(effect.shake<1){const damping=1-effect.shake,amplitude=.06*damping*damping;camera.position.x+=Math.sin(effect.shake*Math.PI*9)*amplitude;camera.position.y+=Math.cos(effect.shake*Math.PI*7)*amplitude*.8;}
   camera.lookAt(0,.02,0);
   if(effect.punch<1||effect.shake<1)active=true;
  }
  try{renderer.render(scene,camera);}catch{onContextLost();return;}
  const cardPoints=model.card.visible||phase==='revealed'?[[-1,-1],[-1,1],[1,-1],[1,1]].map(([x,y])=>model.card.localToWorld(new T.Vector3(x*1.38,y*1.67,.035)).project(camera)):[];
  const cardWidth=cardPoints.length?(Math.max(...cardPoints.map(p=>p.x))-Math.min(...cardPoints.map(p=>p.x)))/2:0,cardHeight=cardPoints.length?(Math.max(...cardPoints.map(p=>p.y))-Math.min(...cardPoints.map(p=>p.y)))/2:0;
  const card=cardPoints.length?(()=>{const r=rect(),xs=cardPoints.map(p=>p.x),ys=cardPoints.map(p=>p.y);return {x:(Math.min(...xs)+1)*r.width/2,y:(1-Math.max(...ys))*r.height/2,w:cardWidth*r.width,h:cardHeight*r.height};})():null;
  Object.assign(canvas.dataset,{frames:String(++frames),phase,moving:String(active),brace:braced?'1':'0',impact:String(impacts),dialAngle:model.dial.rotation.z.toFixed(4),collisions:String(world.collisions),capsuleCount:String(world.balls.length),capsuleMotion:world.balls.slice(0,3).map(b=>[b.x,b.y,b.z].map(v=>v.toFixed(3)).join(',')).join(';'),dropY:model.capsule.position.y.toFixed(3),shellGap:(model.top.position.y-model.bottom.position.y).toFixed(3),starVisible:String(model.star.visible),particlesVisible:String(model.dust.visible),cardWidth:cardWidth.toFixed(4),cardHeight:cardHeight.toFixed(4),drawCalls:String(renderer.info.render.calls)});
  const dial=projectCircle(new T.Vector3(0,-.88,1.03),.43),capsule=projectCircle(model.capsule.position.clone(),.32);onProject({dial,capsule,card});afterRender?.();if(active)request();
 }
 function lost(event){event.preventDefault();if(!disposed)onContextLost();}canvas.addEventListener('webglcontextlost',lost);
 const ro=new ResizeObserver(resize);ro.observe(host);const io=new IntersectionObserver(entries=>{visible=entries[0].isIntersecting;if(visible){last=0;request();}else{cancelAnimationFrame(frame);frame=0;}});io.observe(host);
 const visibility=()=>{if(document.hidden){cancelAnimationFrame(frame);frame=0;}else{last=0;request();}};document.addEventListener('visibilitychange',visibility);resize();
 return {canvas,
  previewTurn(angle){if(phase!=='idle')return;settle=null;model.dial.rotation.z=-angle;request();},
  settleDial(){if(phase!=='idle')return false;if(reduced){settle=null;model.dial.rotation.z=0;request();return true;}if(!settle)settle={angle:model.dial.rotation.z,velocity:0,since:0};request();return true;},
  resetDial(){if(phase!=='idle')return false;settle=null;model.dial.rotation.z=0;request();return true;},
  turn(){if(phase!=='idle')return false;settle=null;dialStart=model.dial.rotation.z;setPhase('turning');request();return true;},
  open(){if(phase!=='capsule')return false;setPhase('opening');request();return true;},
  hideCard(){if(phase!=='revealed')return false;model.card.visible=false;request();return true;},
  setReduced(value){reduced=value;request();},
  dispose(){if(disposed)return;disposed=true;cancelAnimationFrame(frame);clearTimeout(impactTimer);ro.disconnect();io.disconnect();document.removeEventListener('visibilitychange',visibility);canvas.removeEventListener('webglcontextlost',lost);impact.remove();model.dispose();environment.dispose();floor.geometry.dispose();floor.material.dispose();key.shadow.dispose();scene.clear();renderer.dispose();renderer.forceContextLoss();canvas.remove();}
 };
}
