import * as T from '../../vendor/coupon-three-0.180.0.js';
import {createCouponModel} from './coupon-model.js';
import {createCouponTextures} from './coupon-paper.js';
import {anchorPaperInWorld} from './coupon-geometry.js';
import {revealedCardPose,CARD_WIDTH,CARD_HEIGHT} from './coupon-card.js';

export function createCouponScene(host,transaction,{reduced=false,onContextLost=()=>{},onProject=()=>{}}={}) {
 const canvas=document.createElement('canvas');canvas.className='coupon-webgl';canvas.setAttribute('aria-hidden','true');
 let context;
 try{context=canvas.getContext('webgl2',{alpha:true,antialias:true,powerPreference:'low-power'});}catch{return null;}
 if(!context)return null;
 let renderer,model,environment;
 try{
  renderer=new T.WebGLRenderer({canvas,context,antialias:true,alpha:true,powerPreference:'low-power'});
  renderer.setPixelRatio(Math.min(window.devicePixelRatio||1,1.5));renderer.shadowMap.enabled=true;renderer.shadowMap.type=T.PCFSoftShadowMap;
  canvas.dataset.shadowType=String(renderer.shadowMap.type);
  renderer.outputColorSpace=T.SRGBColorSpace;renderer.toneMapping=T.ACESFilmicToneMapping;renderer.toneMappingExposure=.85;renderer.setClearColor(0x000000,0);
  const textures=createCouponTextures(transaction);if(!textures)throw Error('paper-texture-unavailable');model=createCouponModel(textures,{maxAnisotropy:renderer.capabilities.getMaxAnisotropy()});
  const pmrem=new T.PMREMGenerator(renderer),room=new T.RoomEnvironment();environment=pmrem.fromScene(room,.04);room.dispose();pmrem.dispose();
 }catch{model?.dispose();environment?.dispose();renderer?.dispose();renderer?.forceContextLoss();return null;}
 const scene=new T.Scene();scene.environment=environment.texture;scene.environmentIntensity=.45;scene.add(model.gift);model.gift.position.y=-.23;
 const camera=new T.PerspectiveCamera(34,1,.1,60),ray=new T.Raycaster(),plane=new T.Plane();
 scene.add(new T.HemisphereLight('#fffaf0','#a7b1c5',.8));
 const key=new T.DirectionalLight('#fff6e7',2.2);key.position.set(-3.5,6,7);key.castShadow=true;key.shadow.mapSize.set(512,512);Object.assign(key.shadow.camera,{left:-6,right:6,top:6,bottom:-6,near:.1,far:25});key.shadow.normalBias=.012;key.shadow.bias=-.00015;scene.add(key);
 const fill=new T.DirectionalLight('#dce9ff',.55);fill.position.set(4,1.5,5);scene.add(fill);
 const rim=new T.DirectionalLight('#fff3d9',1.3);rim.position.set(1,4,-4);scene.add(rim);
 const floor=new T.Mesh(new T.PlaneGeometry(30,30),new T.ShadowMaterial({color:'#453b38',opacity:.14}));floor.rotation.x=-Math.PI/2;floor.position.y=-2.12;floor.receiveShadow=true;scene.add(floor);
 host.prepend(canvas);
 let disposed=false,frame=0,visible=true,moving=[],ribbon=null,arrival=null,frames=0,lastTime=0,tiltX=0,tiltY=0,targetX=0,targetY=0,raised=false;
 const point=new T.Vector3(),normal=new T.Vector3(),world=new T.Vector3(),direction=new T.Vector3();
 const currentRect=()=>host.getBoundingClientRect();
 function project(x,y,z=.14){const rect=currentRect(),p=model.gift.localToWorld(new T.Vector3((x-150)/100,(180-y)/100,z));p.project(camera);return {x:(p.x+1)*rect.width/2,y:(1-p.y)*rect.height/2};}
 function projectCard(x,y){const rect=currentRect(),p=model.card.localToWorld(new T.Vector3((x/300-.5)*CARD_WIDTH,(.5-y/360)*CARD_HEIGHT,.04));p.project(camera);return {x:(p.x+1)*rect.width/2,y:(1-p.y)*rect.height/2};}
 function resize(){if(disposed)return;const rect=currentRect();if(!rect.width||!rect.height)return;renderer.setSize(rect.width,rect.height,false);camera.aspect=rect.width/rect.height;const distance=Math.max(8.8,8.3/camera.aspect);direction.set(.48,.32,1).normalize().multiplyScalar(distance);camera.position.copy(direction);camera.lookAt(0,-.08,0);camera.updateProjectionMatrix();request();}
 function request(){if(!frame&&!disposed&&visible&&!document.hidden)frame=requestAnimationFrame(paint);}
 function paint(time){
  frame=0;if(disposed||!visible||document.hidden)return;const dt=Math.min(40,time-(lastTime||time));lastTime=time;let active=false;
  if(reduced){tiltX=tiltY=targetX=targetY=0;}else{const blend=1-Math.exp(-dt/70);tiltX+=(targetX-tiltX)*blend;tiltY+=(targetY-tiltY)*blend;if(Math.abs(targetX-tiltX)+Math.abs(targetY-tiltY)>.0003)active=true;}
  model.gift.rotation.set(tiltY,tiltX,0);model.gift.updateMatrixWorld(true);
  if(ribbon){ribbon.start??=time;const p=reduced?1:Math.min(1,(time-ribbon.start)/620);model.ribbonProgress(p);if(p>=1){const done=ribbon.done;ribbon=null;done?.();}else active=true;}
  if(raised){const target=revealedCardPose(camera,model.gift,tiltX,tiltY);if(arrival){arrival.start??=time;const p=reduced?1:Math.min(1,(time-arrival.start)/700),ease=1-Math.pow(1-p,3);model.card.position.lerpVectors(arrival.position,target.position,ease);model.card.quaternion.slerpQuaternions(arrival.quaternion,target.quaternion,ease);if(p>=1)arrival=null;else active=true;}else{model.card.position.copy(target.position);model.card.quaternion.copy(target.quaternion);}}
  moving=moving.filter(part=>{const p=reduced?1:Math.min(1,(time-part.start)/440),ease=1-Math.pow(1-p,3);part.node.position.lerpVectors(part.from,part.to,ease);part.node.position.y+=Math.sin(p*Math.PI)*.35;part.node.quaternion.slerpQuaternions(part.q0,part.q1,ease);return p<1;});if(moving.length)active=true;
  model.gift.updateMatrixWorld(true);try{renderer.render(scene,camera);}catch{onContextLost();return;}canvas.dataset.frames=String(++frames);canvas.dataset.triangles=String(renderer.info.render.triangles);canvas.dataset.drawCalls=String(renderer.info.render.calls);canvas.dataset.moving=String(active);canvas.dataset.scraps=String(model.scraps.length);canvas.dataset.peelDepth=model.peelDepth.toFixed(4);canvas.dataset.peelArea=model.peelArea.toFixed(4);canvas.dataset.cardDepth=model.card.position.z.toFixed(4);canvas.dataset.tilt=[tiltX,tiltY].map(n=>n.toFixed(4)).join(',');
  const knot=project(150,180,.48);onProject({knot,project,projectCard});if(active)request();
 }
 function pick(clientX,clientY,{outside=false}={}){
  const r=currentRect();ray.setFromCamera(new T.Vector2((clientX-r.left)/r.width*2-1,-(clientY-r.top)/r.height*2+1),camera);
  normal.set(0,0,1).applyQuaternion(model.gift.quaternion);world.set(0,0,.14);model.gift.localToWorld(world);plane.setFromNormalAndCoplanarPoint(normal,world);
  if(!ray.ray.intersectPlane(plane,point))return null;model.gift.worldToLocal(point);const x=point.x*100+150,y=180-point.y*100;
  return outside||(x>=0&&x<=300&&y>=0&&y<=360)?{x,y}:null;
 }
 function tilt(clientX,clientY){if(reduced)return;const r=currentRect();targetX=T.MathUtils.clamp((clientX-r.left)/r.width-.5,-.5,.5)*.22;targetY=T.MathUtils.clamp((clientY-r.top)/r.height-.5,-.5,.5)*.12;request();}
 function scatter(node,index){
  if(!node)return;const {geometry,center}=anchorPaperInWorld(node,scene);
  const side=index%2?-1:1,to=new T.Vector3(side*(1.8+(index%3)*.23),-2.06,.35+(index%3)*.44),q1=new T.Quaternion().setFromAxisAngle(new T.Vector3(1,0,0),-1.5);q1.multiply(new T.Quaternion().setFromAxisAngle(new T.Vector3(0,0,1),side*(.12+index*.14)));
  let minY=Infinity;for(let i=0;i<geometry.attributes.position.count;i++){const v=new T.Vector3().fromBufferAttribute(geometry.attributes.position,i).sub(center).applyQuaternion(q1);minY=Math.min(minY,v.y);}to.y=-2.1-minY;
  if(reduced){node.position.copy(to);node.quaternion.copy(q1);}else moving.push({node,from:node.position.clone(),to,q0:node.quaternion.clone(),q1,start:performance.now()});request();
 }
 function lost(event){event.preventDefault();if(!disposed)onContextLost();}
 canvas.addEventListener('webglcontextlost',lost);
 const ro=new ResizeObserver(resize);ro.observe(host);
 const io=new IntersectionObserver(entries=>{visible=entries[0].isIntersecting;if(visible){lastTime=0;request();}else{cancelAnimationFrame(frame);frame=0;}},{rootMargin:'40px'});io.observe(host);
 const visibility=()=>{if(document.hidden){cancelAnimationFrame(frame);frame=0;}else{lastTime=0;request();}};document.addEventListener('visibilitychange',visibility);
 resize();
 return {
  canvas,pick,project,tilt,resetTilt(){targetX=targetY=0;request();},
  pixelsPerUnit(){const a=project(0,180),b=project(300,180);return Math.hypot(a.x-b.x,a.y-b.y)/300;},
  untie(done){ribbon={start:null,done};request();},
  update(cuts,preview=null,pose=null){model.updatePaper(cuts,preview,pose,reduced);request();},
  detach(cuts,polygon,pose,index){scatter(model.detach(cuts,polygon,pose),index);},
  reveal(cuts){model.remaining(cuts).forEach((node,i)=>scatter(node,model.scraps.length+i));raised=true;arrival={start:null,position:model.card.position.clone(),quaternion:model.card.quaternion.clone()};request();},
  setReduced(value){reduced=value;if(value){targetX=targetY=0;}request();},
  dispose(){if(disposed)return;disposed=true;cancelAnimationFrame(frame);ribbon=null;arrival=null;moving=[];ro.disconnect();io.disconnect();document.removeEventListener('visibilitychange',visibility);canvas.removeEventListener('webglcontextlost',lost);model.dispose();environment.dispose();floor.geometry.dispose();floor.material.dispose();key.shadow.dispose();scene.clear();renderer.dispose();renderer.forceContextLoss();canvas.remove();}
 };
}
