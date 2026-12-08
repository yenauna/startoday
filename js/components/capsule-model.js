import * as T from '../../vendor/coupon-three-0.180.0.js';
import {CAPSULE_RADIUS as R,CAPSULE_POCKET_POSITION,capsuleDropPose,capsuleShellPose} from './capsule-physics.js';
import {CARD_WIDTH,CARD_HEIGHT,createTicketTexture} from './coupon-card.js';

export function createCapsuleModel(sources={},maxAnisotropy=8){
 const machine=new T.Group(),geometries=new Set(),materials=new Set(),textures=new Set();machine.name='pastel-capsule-machine';
 const mat=(Type,settings)=>{const m=new Type(settings);materials.add(m);return m;};
 const geometry=g=>{geometries.add(g);return g;};
 const mesh=(g,m,parent=machine,name='')=>{geometry(g);const n=new T.Mesh(g,m);n.name=name;n.castShadow=n.receiveShadow=true;parent.add(n);return n;};
 const tex=(source,color=true)=>{if(!source)return null;const t=new T.CanvasTexture(source);if(color)t.colorSpace=T.SRGBColorSpace;t.anisotropy=Math.min(8,maxAnisotropy);textures.add(t);return t;};
 const porcelain=mat(T.MeshPhysicalMaterial,{color:'#b9d4ed',roughness:.31,clearcoat:.65,clearcoatRoughness:.2});
 const white=mat(T.MeshStandardMaterial,{color:'#f0f6fd',roughness:.44});
 const ink=mat(T.MeshStandardMaterial,{color:'#284860',roughness:.55});
 const gold=mat(T.MeshPhysicalMaterial,{color:'#d4b77c',metalness:.82,roughness:.25,clearcoat:.35});
 const box=(w,h,d,x,y,z,m=porcelain,parent=machine,name='')=>{const n=mesh(new T.RoundedBoxGeometry(w,h,d,3,.1),m,parent,name);n.position.set(x,y,z);return n;};
 box(3.08,2.3,1,0,-1.37,-.27,porcelain,machine,'porcelain-body');
 const front=new T.Shape();front.moveTo(-1.42,-2.52);front.lineTo(1.42,-2.52);front.quadraticCurveTo(1.54,-2.52,1.54,-2.4);front.lineTo(1.54,-.34);front.quadraticCurveTo(1.54,-.22,1.42,-.22);front.lineTo(-1.42,-.22);front.quadraticCurveTo(-1.54,-.22,-1.54,-.34);front.lineTo(-1.54,-2.4);front.quadraticCurveTo(-1.54,-2.52,-1.42,-2.52);
 const mouth=new T.Shape();mouth.absarc(0,-1.98,.54,0,Math.PI*2,true);front.holes.push(mouth);const frontPanel=mesh(new T.ExtrudeGeometry(front,{depth:.55,bevelEnabled:true,bevelThickness:.025,bevelSize:.025,bevelSegments:3,steps:1}),porcelain,machine,'hollow-front-panel');frontPanel.position.z=.23;
 box(3.24,.18,1.7,0,-2.56,0,white,machine,'machine-base');
 box(3.2,.16,1.68,0,-.22,0,white,machine,'showcase-base');
 for(const x of [-1.05,1.05])for(const z of [-.5,.5])box(.38,.12,.38,x,-2.69,z,ink,machine,'rubber-foot');
 const collar=mesh(new T.CylinderGeometry(1.18,1.43,.22,48),white,machine,'showcase-collar');collar.position.y=-.1;
 const glass=mat(T.MeshPhysicalMaterial,{color:'#edf8ff',roughness:.06,metalness:0,transmission:.88,thickness:.055,ior:1.43,clearcoat:1,transparent:true,opacity:.72,depthWrite:false});
 const globe=mesh(new T.SphereGeometry(1.58,48,32),glass,machine,'clear-glass-showcase');globe.position.y=1.14;globe.castShadow=false;globe.receiveShadow=false;globe.renderOrder=5;
 const cap=mesh(new T.SphereGeometry(1.595,40,12,0,Math.PI*2,0,.21),white,machine,'showcase-cap');cap.position.y=1.14;
 const finial=mesh(new T.SphereGeometry(.12,20,12),gold,machine,'gold-finial');finial.position.y=2.79;
 const plaque=box(1.5,.25,.035,0,-.39,.8,white,machine,'name-plaque');
 if(sources.label){plaque.material=mat(T.MeshStandardMaterial,{map:tex(sources.label),roughness:.75,toneMapped:false});}
 const dial=new T.Group();dial.name='turning-dial';dial.position.set(0,-.88,.86);machine.add(dial);
 const dialPlate=mesh(new T.CylinderGeometry(.43,.43,.12,48),gold,dial,'metal-dial');dialPlate.rotation.x=Math.PI/2;
 const dialFace=mesh(new T.CylinderGeometry(.365,.365,.14,48),white,dial,'dial-face');dialFace.rotation.x=Math.PI/2;dialFace.position.z=.04;
 box(.58,.13,.14,0,0,.17,porcelain,dial,'dial-handle');
 for(let i=0;i<16;i++){const a=i*Math.PI/8,n=box(.035,.065,.09,Math.sin(a)*.413,Math.cos(a)*.413,.01,gold,dial,'dial-ridge');n.rotation.z=-a;}
 const bowl=mesh(new T.SphereGeometry(.55,32,20,0,Math.PI*2,0,Math.PI/2),mat(T.MeshStandardMaterial,{color:'#385267',roughness:.8,side:T.BackSide}),machine,'capsule-pocket');bowl.rotation.x=-Math.PI/2;bowl.position.set(0,-1.98,.82);bowl.castShadow=false;
 const pocketRim=mesh(new T.TorusGeometry(.62,.055,12,48),white,machine,'pocket-rim');pocketRim.position.set(0,-1.98,.84);
 box(1.45,.14,.55,0,-2.5,1.02,white,machine,'capsule-tray');

 const upperGeometry=geometry(new T.SphereGeometry(R,24,12,0,Math.PI*2,0,Math.PI/2));
 const lowerGeometry=geometry(new T.SphereGeometry(R,24,12,0,Math.PI*2,Math.PI/2,Math.PI/2));
 const seamGeometry=geometry(new T.TorusGeometry(R,.009,5,28));seamGeometry.rotateX(Math.PI/2);
 const styles=[['#cbbce9','#cbbce9'],['#ffd6ae','#b7d9f2'],['#b7dfd0','#9cc9de'],['#efbfd0','#ffe2ac']];
 const capsuleMaterials=styles.map(([top,bottom],i)=>[top,bottom].map(color=>mat(T.MeshPhysicalMaterial,{color,map:tex(sources.patterns?.[i]),roughness:.34,clearcoat:.62,clearcoatRoughness:.2,metalness:0,transmission:0,opacity:1,transparent:false})));
 const seamMat=mat(T.MeshStandardMaterial,{color:'#f9fcff',roughness:.5});
 const batches=styles.map((_,i)=>[upperGeometry,lowerGeometry,seamGeometry].map((g,j)=>{const n=new T.InstancedMesh(g,j<2?capsuleMaterials[i][j]:seamMat,14);n.name='opaque-capsules-'+i+'-'+j;n.castShadow=n.receiveShadow=true;machine.add(n);return n;}));
 const temp=new T.Object3D();
 function updateCapsules(world){const counts=[0,0,0,0];world.balls.forEach(b=>{temp.position.set(b.x,b.y+1.14,b.z);temp.rotation.set(b.rx,b.ry,b.rz);temp.scale.setScalar(1);temp.updateMatrix();const idx=counts[b.style]++;batches[b.style].forEach(n=>n.setMatrixAt(idx,temp.matrix));});batches.forEach((list,i)=>list.forEach(n=>{n.count=counts[i];n.instanceMatrix.needsUpdate=true;n.computeBoundingSphere();}));}
 const capsule=new T.Group();capsule.name='dispensed-capsule';capsule.visible=false;machine.add(capsule);
 const top=new T.Group(),bottom=new T.Group();top.name='capsule-upper';bottom.name='capsule-lower';capsule.add(top,bottom);
 mesh(upperGeometry,capsuleMaterials[1][0],top,'capsule-top-shell');mesh(lowerGeometry,capsuleMaterials[1][1],bottom,'capsule-bottom-shell');mesh(seamGeometry,seamMat,bottom,'capsule-seam');
 function drop(p){const pose=capsuleDropPose(p);capsule.visible=true;capsule.position.set(pose.x,pose.y,pose.z);capsule.rotation.set(pose.rx,0,pose.rz);}
 function starGeometry(size=.3){const shape=new T.Shape();for(let i=0;i<10;i++){const a=Math.PI/2+i*Math.PI/5,r=i%2?size*.47:size,x=Math.cos(a)*r,y=Math.sin(a)*r;i?shape.lineTo(x,y):shape.moveTo(x,y);}shape.closePath();return geometry(new T.ExtrudeGeometry(shape,{depth:size*.12,bevelEnabled:true,bevelThickness:size*.07,bevelSize:size*.06,bevelSegments:2,steps:1}));}
 const starMat=mat(T.MeshStandardMaterial,{color:'#f6cc65',metalness:.5,roughness:.27,emissive:'#e8b749',emissiveIntensity:.5});
 const star=mesh(starGeometry(.45),starMat,machine,'rising-gold-star');star.visible=false;
 const dust=new T.InstancedMesh(starGeometry(.085),starMat,32);dust.name='gold-starlight-particles';dust.visible=false;machine.add(dust);
 const card=new T.Group();card.name='capsule-gift-card';card.visible=false;machine.add(card);
 const grain=tex(sources.grain,false),ticketMap=createTicketTexture(sources.ticket,maxAnisotropy),cotton=mat(T.MeshStandardMaterial,{color:'#fcf9f2',roughness:.9,bumpMap:grain,bumpScale:.004});if(ticketMap)textures.add(ticketMap);
 box(CARD_WIDTH,CARD_HEIGHT,.065,0,0,0,cotton,card,'cotton-gift-stock');
 const print=mesh(new T.PlaneGeometry(2.64,3.22),mat(T.MeshStandardMaterial,{map:ticketMap,emissiveMap:ticketMap,emissive:'#ffffff',emissiveIntensity:.3,toneMapped:false,roughness:.96}),card,'printed-gift-name');print.position.z=.034;print.receiveShadow=false;
 const frame=new T.Shape();frame.moveTo(-1.26,-1.55);frame.lineTo(1.26,-1.55);frame.lineTo(1.26,1.55);frame.lineTo(-1.26,1.55);frame.closePath();
 const inset=new T.Shape();inset.moveTo(-1.248,-1.538);inset.lineTo(-1.248,1.538);inset.lineTo(1.248,1.538);inset.lineTo(1.248,-1.538);inset.closePath();frame.holes.push(inset);
 const border=mesh(new T.ShapeGeometry(frame),gold,card,'gift-foil-border');border.position.z=.044;border.receiveShadow=false;
 const medallion=mesh(new T.TorusGeometry(.24,.012,8,40),gold,card,'gift-medallion');medallion.position.set(0,.85,.05);
 const foilStar=mesh(starGeometry(.16),gold,card,'gift-foil-star');foilStar.position.set(0,.85,.055);
 // 히트스톱: 열리기 직전 캡슐이 살짝 웅크리며 미세하게 떨린다.
 function brace(k){
  const t=Math.max(0,Math.min(1,Number.isFinite(k)?k:0)),crouch=Math.sin(t*Math.PI*.5);
  capsule.visible=true;capsule.scale.set(1+crouch*.06,1-crouch*.11,1+crouch*.06);
  capsule.position.set(Math.sin(t*40)*.014*crouch,CAPSULE_POCKET_POSITION.y-crouch*.02,CAPSULE_POCKET_POSITION.z);
  capsule.rotation.set(0,0,Math.sin(t*33)*.02*crouch);
  for(const node of [top,bottom]){node.position.set(0,0,0);node.rotation.set(0,0,0);node.scale.set(1,1,1);}
  star.visible=false;dust.visible=false;
 }
 function open(p){
  capsule.rotation.set(0,0,0);capsule.scale.set(1,1,1);capsule.position.set(CAPSULE_POCKET_POSITION.x,CAPSULE_POCKET_POSITION.y,CAPSULE_POCKET_POSITION.z);
  const pose=capsuleShellPose(p),stretch=Math.sin(Math.min(1,p/.5)*Math.PI);
  for(const [node,key] of [[top,'top'],[bottom,'bottom']]){const q=pose[key];node.position.set(q.x,q.y,q.z);node.rotation.z=q.rotation;node.scale.set(1-.16*stretch,1+.3*stretch,1-.16*stretch);}
  star.visible=p<.85;star.position.set(0,-1.64+pose.star*2.25,1.6);star.rotation.y=p*Math.PI*2;star.scale.setScalar(Math.max(.001,Math.sin(Math.min(1,p/.85)*Math.PI)));
  dust.visible=p>.06&&p<1;
  // 별가루는 빠른 초기 속도로 사방에 펑 터졌다가 중력으로 떨어진다.
  const t=Math.max(0,(p-.06)/.94),speed=Math.sqrt(t);
  for(let i=0;i<32;i++){
   const a=i*2.39996,r=speed*(.55+(i%5)*.2)*2.2;
   temp.position.set(Math.cos(a)*r,-1.62+(1.5+(i%4)*.42)*speed*1.05-2.9*t*t,1.4+Math.sin(a)*r*.5);
   temp.rotation.set(a,t*4,a+t);temp.scale.setScalar(Math.max(.001,(1-t)*(i%3*.3+.85)));temp.updateMatrix();dust.setMatrixAt(i,temp.matrix);
  }
  dust.instanceMatrix.needsUpdate=true;dust.computeBoundingSphere();
 }
 return {machine,dial,globe,batches,capsule,top,bottom,card,star,dust,updateCapsules,drop,brace,open,
  dispose(){geometries.forEach(g=>g.dispose());materials.forEach(m=>m.dispose());textures.forEach(t=>t.dispose());batches.flat().forEach(n=>n.dispose());dust.dispose();machine.clear();}
 };
}
