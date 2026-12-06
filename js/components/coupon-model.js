import * as T from '../../vendor/coupon-three-0.180.0.js';
import {paperGeometry,paperRegions,splitRemnants,deformPaper,ribbonGeometry} from './coupon-geometry.js';
import {foldPaper} from './coupon-fold.js';
import {CARD_WIDTH,CARD_HEIGHT,createTicketTexture} from './coupon-card.js';

const frontZ=.14;
export function createCouponModel(sources={},{maxAnisotropy=8}={}) {
 const gift=new T.Group(),textures=[],geometries=new Set(),materials=new Set();gift.name='gift-box';
 const texture=(source,color=false,filter=4)=>{if(!source)return null;const tex=new T.CanvasTexture(source);if(color)tex.colorSpace=T.SRGBColorSpace;tex.anisotropy=Math.min(filter,maxAnisotropy);textures.push(tex);return tex;};
 const grain=texture(sources.grain),roughness=texture(sources.roughness),print=texture(sources.wrapping,true),backPrint=texture(sources.back,true);
 if(grain){grain.wrapS=grain.wrapT=T.RepeatWrapping;grain.repeat.set(3,4);}
 const material=(Class,options)=>{const m=new Class(options);materials.add(m);return m;};
 const paper=material(T.MeshStandardMaterial,{map:print,bumpMap:grain,bumpScale:.009,roughnessMap:roughness,roughness:.94,metalness:0,side:T.FrontSide});
 const paperBack=material(T.MeshStandardMaterial,{map:backPrint,bumpMap:grain,bumpScale:.009,roughness:.96,metalness:0,side:T.BackSide});
 const fiber=material(T.MeshStandardMaterial,{color:'#fffdf6',roughness:1,side:T.DoubleSide});
 const boxMat=material(T.MeshStandardMaterial,{color:'#e3d6bd',bumpMap:grain,bumpScale:.012,roughness:.9});
 const lining=material(T.MeshStandardMaterial,{color:'#f8f1e3',bumpMap:grain,bumpScale:.009,roughness:.95});
 const silk=material(T.MeshPhysicalMaterial,{color:'#355577',metalness:.16,roughness:.38,clearcoat:.28,clearcoatRoughness:.3,sheen:1,sheenColor:'#acbcd1',sheenRoughness:.55,anisotropy:.8,side:T.DoubleSide,transparent:true,forceSinglePass:true});
 const gold=material(T.MeshPhysicalMaterial,{color:'#c9ab73',metalness:.92,roughness:.24,clearcoat:.25});
 const mesh=(geometry,mat,parent=gift,name='')=>{geometries.add(geometry);const node=new T.Mesh(geometry,mat);node.name=name;node.castShadow=true;node.receiveShadow=true;parent.add(node);return node;};
 const block=(w,h,d,x,y,z,mat=boxMat,parent=gift,name='')=>{const node=mesh(new T.RoundedBoxGeometry(w,h,d,2,.025),mat,parent,name);node.position.set(x,y,z);return node;};
 block(3.14,3.74,.09,0,0,-.68,boxMat,gift,'box-base');
 block(2.96,3.56,.035,0,0,-.615,lining,gift,'box-lining');
 for(const x of [-1.52,1.52])block(.12,3.74,.78,x,0,-.29,boxMat,gift,'box-wall');
 for(const y of [-1.81,1.81])block(2.96,.12,.78,0,y,-.29,boxMat,gift,'box-wall');
 const sideWrapping=[];
 for(const [axis,side] of [['x',-1],['x',1],['y',-1],['y',1]]){
  const geometry=new T.PlaneGeometry(axis==='x'?.78:3.14,axis==='x'?3.74:.78,12,12),uv=geometry.attributes.uv;
  for(let i=0;i<uv.count;i++)uv.setXY(i,uv.getX(i)*(axis==='x'?.26:1),uv.getY(i)*(axis==='y'?.22:1));
  const part=new T.Group();part.name='side-wrapping';part.userData.geometry=geometry;
  mesh(geometry,paper,part,'wrapping-front');mesh(geometry,paperBack,part,'wrapping-back');
  if(axis==='x'){part.position.set(side*1.59,0,-.29);part.rotation.y=side*Math.PI/2;}else{part.position.set(0,side*1.88,-.29);part.rotation.x=-side*Math.PI/2;}
  gift.add(part);sideWrapping.push(part);
 }

 const card=new T.Group();card.name='cotton-gift-card';card.position.z=-.49;gift.add(card);
 const cotton=material(T.MeshStandardMaterial,{color:'#fcf9f2',bumpMap:grain,bumpScale:.006,roughnessMap:roughness,roughness:.88});
 block(CARD_WIDTH,CARD_HEIGHT,.065,0,0,0,cotton,card,'thick-cotton-stock');
 const ticketMap=createTicketTexture(sources.ticket,maxAnisotropy);if(ticketMap)textures.push(ticketMap);
 const face=mesh(new T.PlaneGeometry(2.64,3.22),material(T.MeshStandardMaterial,{map:ticketMap,emissiveMap:ticketMap,emissive:'#ffffff',emissiveIntensity:.3,toneMapped:false,roughness:.96}),card,'printed-gift-name');face.position.z=.034;face.receiveShadow=false;
 const stroke=(points,radius=.006,mat=gold,parent=card,name='gold-foil')=>mesh(new T.TubeGeometry(new T.CatmullRomCurve3(points.map(p=>new T.Vector3(...p))),Math.max(12,points.length*6),radius,5,false),mat,parent,name);
 const border=new T.Shape();border.moveTo(-1.2,-1.56);border.lineTo(1.2,-1.56);border.quadraticCurveTo(1.29,-1.56,1.29,-1.47);border.lineTo(1.29,1.47);border.quadraticCurveTo(1.29,1.56,1.2,1.56);border.lineTo(-1.2,1.56);border.quadraticCurveTo(-1.29,1.56,-1.29,1.47);border.lineTo(-1.29,-1.47);border.quadraticCurveTo(-1.29,-1.56,-1.2,-1.56);
 stroke(border.getSpacedPoints(96).map(p=>[p.x,p.y,.043]),.004,gold,card,'foil-card-border');
 // 금박은 표면에 인쇄한 이미지가 아니라 실제 두께와 금속 재질을 갖는다.
 for(const x of [-1,1])for(const y of [-1,1]){
  stroke([[x*1.07,y*1.5,.043],[x*1.24,y*1.5,.043],[x*1.24,y*1.33,.043]],.008);
  stroke([[x*1.1,y*1.41,.044],[x*1.16,y*1.41,.044],[x*1.16,y*1.35,.044]],.003);
 }
 const medallion=mesh(new T.CylinderGeometry(.255,.255,.014,48),gold,card,'embossed-medallion');medallion.rotation.x=Math.PI/2;medallion.position.set(0,.85,.052);
 const inset=mesh(new T.CylinderGeometry(.232,.232,.016,48),cotton,card,'medallion-inset');inset.rotation.x=Math.PI/2;inset.position.set(0,.85,.06);
 const ring=mesh(new T.TorusGeometry(.23,.005,5,64),gold,card,'foil-medallion-ring');ring.position.set(0,.85,.073);
 const star=new T.Shape();for(let i=0;i<10;i++){const angle=Math.PI/2+i*Math.PI/5,r=i%2?.07:.15,x=Math.cos(angle)*r,y=Math.sin(angle)*r;i?star.lineTo(x,y):star.moveTo(x,y);}star.closePath();
 const foilStar=mesh(new T.ExtrudeGeometry(star,{depth:.008,bevelEnabled:true,bevelThickness:.004,bevelSize:.005,bevelSegments:2,steps:1}),gold,card,'foil-star');foilStar.position.set(0,.85,.073);foilStar.rotation.z=-.12;
 const stampMat=material(T.MeshStandardMaterial,{color:'#b19662',metalness:.65,roughness:.46,transparent:true,opacity:.17,depthWrite:false});
 for(const radius of [.3,.265]){const stamp=mesh(new T.RingGeometry(radius-.004,radius,64),stampMat,card,'foil-stamp');stamp.position.set(.81,-1.08,.037);}

 const ribbons=new T.Group();ribbons.name='silk-ribbon';gift.add(ribbons);const strips=[];
 function strip(name,points,end,width,axis,closed=false,delay=0) {
  const geometry=ribbonGeometry(points,width,axis,closed),endGeometry=ribbonGeometry(end,width,axis,closed),node=mesh(geometry,silk.clone(),ribbons,name);materials.add(node.material);
  strips.push({node,start:geometry.attributes.position.array.slice(),end:endGeometry.attributes.position.array.slice(),delay});endGeometry.dispose();return node;
 }
 for(const side of [-1,1]){
  const horizontal=[[0,0,.185],[side*.75,0,.185],[side*1.51,0,.185],[side*1.61,0,.12],[side*1.61,0,-.66],[side*1.51,0,-.74],[0,0,-.74]];
  const loose=horizontal.map((p,i)=>[side*(.65+i*.58),-.08-Math.sin(i*.7)*.13,.6-Math.sin(i*.55)*.25]);
  strip('horizontal-ribbon-'+side,horizontal,loose,.245,new T.Vector3(0,1,0),false,.2);
  const vertical=horizontal.map(([x,y,z])=>[y,x*1.2,z+.012]),looseVertical=loose.map(([x,y,z])=>[y,x*1.2,z]);
  strip('vertical-ribbon-'+side,vertical,looseVertical,.23,new T.Vector3(1,0,0),false,.3);
 }
 const knot=new T.Group();knot.name='ribbon-knot';ribbons.add(knot);block(.34,.22,.2,0,.02,.38,silk,knot,'cinched-satin-knot');
 for(const side of [-1,1]){
  const loop=[[side*.05,.04,.37],[side*.37,.39,.57],[side*.77,.28,.51],[side*.54,-.04,.29],[side*.09,.01,.4]],end=loop.map(([x,y,z],i)=>[x+side*(i/4)*1.15,y+i*.16,z+(i/4)*.35]);
  strip('bow-loop-'+side,loop,end,.24,new T.Vector3(0,0,1),false,0);
  const tail=[[side*.07,-.02,.35],[side*.22,-.3,.35],[side*.4,-.62,.32],[side*.65,-.74,.23]];strip('ribbon-tail-'+side,tail,tail.map(([x,y,z])=>[x+side*1.4,y-.45,z+.3]),.25,new T.Vector3(0,0,1),false,.12);
 }
 const tag=block(.64,.35,.02,.75,-.53,.2,material(T.MeshStandardMaterial,{map:texture(sources.tag,true),roughness:.9}),ribbons,'paper-tag');tag.rotation.z=-.2;
 stroke([[.15,-.06,.38],[.5,-.24,.25],[.54,-.38,.22]],.006,material(T.MeshStandardMaterial,{color:'#927c52',roughness:1}),ribbons,'tag-thread');
 let paperPatch=null,previewPatch=null,lastCount=-1,lastPreview=null;const scraps=[];
 function patch(regions,subdivide=false){
  if(!regions.length)return null;
  const geometry=paperGeometry(regions,subdivide),group=new T.Group();geometries.add(geometry);group.name='paper-patch';group.position.z=frontZ;
  mesh(geometry,paper,group,'paper-front');mesh(geometry,paperBack,group,'paper-back');
  for(const polygon of regions)for(const contour of polygon){
   const lineGeometry=new T.BufferGeometry().setFromPoints(contour.map(([x,y])=>new T.Vector3((x-150)/100,(180-y)/100,.0015)));geometries.add(lineGeometry);
   const lineMat=material(T.LineBasicMaterial,{color:'#fffef8'}),edge=new T.LineLoop(lineGeometry,lineMat);group.add(edge);edge.userData.contour=contour;
  }
  group.userData.geometry=geometry;gift.add(group);return group;
 }
 function removePatch(node){if(!node)return;gift.remove(node);node.traverse(n=>{if(n.geometry&&geometries.delete(n.geometry))n.geometry.dispose();if(n.material?.isLineBasicMaterial&&materials.delete(n.material))n.material.dispose();});}
 function updatePaper(cuts,preview=null,pose=null,reduced=false){
  if(lastCount!==cuts.length||lastPreview!==preview){removePatch(paperPatch);paperPatch=patch(paperRegions(preview?[...cuts,preview]:cuts));lastCount=cuts.length;lastPreview=preview;}
  if(!preview){removePatch(previewPatch);previewPatch=null;return;}
  if(previewPatch?.userData.polygon!==preview){removePatch(previewPatch);previewPatch=patch(paperRegions(cuts,preview),true);if(previewPatch)previewPatch.userData.polygon=preview;}
  if(previewPatch&&pose){const geometry=previewPatch.userData.geometry;deformPaper(geometry,preview,{...pose,progress:reduced?0:pose.progress});
   previewPatch.children.filter(n=>n.isLineLoop).forEach(n=>{const pts=n.userData.contour.map(([x,y])=>({x,y})),folded=foldOutline(pts,preview,pose,reduced),a=n.geometry.attributes.position;folded.forEach((p,i)=>a.setXYZ(i,(p.x-150)/100,(180-p.y)/100,p.z/100+.002));a.needsUpdate=true;});
  }
 }
 function detach(cuts,polygon,pose){
  const part=patch(paperRegions(cuts,polygon),true);if(!part)return null;deformPaper(part.userData.geometry,polygon,pose);part.children.filter(n=>n.isLineLoop).forEach(n=>{n.visible=false;});scraps.push(part);return part;
 }
 function remaining(cuts){const parts=[];for(const [i,regions] of splitRemnants(cuts).entries()){const part=patch(regions,true);if(part){const polygon=regions[0][0].map(([x,y])=>({x,y}));deformPaper(part.userData.geometry,polygon,{origin:{x:i?240:60,y:180},progress:.82,dx:i?60:-60,dy:0});part.children.filter(n=>n.isLineLoop).forEach(n=>n.visible=false);scraps.push(part);parts.push(part);}}for(const part of sideWrapping){scraps.push(part);parts.push(part);}sideWrapping.length=0;removePatch(paperPatch);paperPatch=null;removePatch(previewPatch);previewPatch=null;return parts;}
 function ribbonProgress(progress){
  strips.forEach(({node,start,end,delay})=>{const p=T.MathUtils.clamp((progress-delay)/(1-delay),0,1),a=node.geometry.attributes.position;for(let i=0;i<a.array.length;i++)a.array[i]=start[i]+(end[i]-start[i])*p;a.needsUpdate=true;node.geometry.computeVertexNormals();node.material.opacity=1-Math.max(0,(p-.6)/.4);});
  knot.scale.setScalar(Math.max(.05,1-progress*1.4));knot.visible=progress<.72;tag.position.x=.75+Math.max(0,progress-.65)*1.4;tag.rotation.z=-.2-progress*.4;ribbons.visible=progress<1;
 }
 updatePaper([]);
 return {gift,card,ribbons,knot,paper,cardMaterial:gold,scraps,updatePaper,detach,remaining,ribbonProgress,
  get peelDepth(){const box=previewPatch?.userData.geometry.boundingBox;return box?box.max.z-box.min.z:0;},
  get peelArea(){return previewPatch?.userData.geometry.userData.paperArea||0;},
  dispose(){gift.traverse(n=>{if(n.geometry)geometries.add(n.geometry);});geometries.forEach(g=>g.dispose());materials.forEach(m=>m.dispose());textures.forEach(t=>t.dispose());scraps.forEach(n=>n.removeFromParent());gift.clear();}
 };
}

function foldOutline(points,polygon,pose,reduced){return foldPaper({points,polygon,origin:pose.origin},{...pose,progress:reduced?0:pose.progress}).material;}
