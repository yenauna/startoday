import * as T from '../../vendor/coupon-three-0.180.0.js';
import {BOOK_PAGE_WIDTH as W,BOOK_PAGE_HEIGHT as H,BOOK_PAPER} from './constitution-book-layout.js';
import {createBookLeaf,createBookRestPage,deformBookLeaf,createBookLeafEdge,updateBookLeafEdge} from './constitution-book-geometry.js';

export function createBookModel({cloth=null,foil=null,pageTexture=()=>null,total=1}={}){
 const book=new T.Group();book.name='hardbound-class-constitution';
 const geometries=new Set(),materials=new Set(),cache=new Map();
 const geo=g=>{geometries.add(g);return g;},mat=(Type,options)=>{const m=new Type(options);materials.add(m);return m;};
 const mesh=(g,m,parent=book,name='')=>{const n=new T.Mesh(geo(g),m);n.name=name;n.castShadow=n.receiveShadow=true;parent.add(n);return n;};
 const clothMat=mat(T.MeshPhysicalMaterial,{color:'#18354a',roughness:.86,bumpMap:cloth,bumpScale:.008,sheen:.18,sheenColor:'#a4c1cf',sheenRoughness:.8});
 const spineMat=mat(T.MeshStandardMaterial,{color:'#1c354b',roughness:.9,bumpMap:cloth,bumpScale:.008});
 const paper=mat(T.MeshStandardMaterial,{color:BOOK_PAPER,roughness:.96});
 const gold=mat(T.MeshPhysicalMaterial,{color:'#ddc188',metalness:.84,roughness:.27,clearcoat:.25,emissive:'#71552a',emissiveIntensity:.12});
 const blank=mat(T.MeshBasicMaterial,{color:BOOK_PAPER,toneMapped:false});
 const box=(w,h,d,x,y,z,m=clothMat,parent=book,name='')=>{const n=mesh(new T.RoundedBoxGeometry(w,h,d,2,Math.min(.055,d*.3)),m,parent,name);n.position.set(x,y,z);return n;};
 box(W+.26,H+.26,.15,W/2+.06,0,-.24,clothMat,book,'back-hardcover');
 box(.29,H+.23,.3,0,0,-.25,spineMat,book,'cloth-bound-spine');
 const cover=new T.Group();cover.name='hinged-front-hardcover';book.add(cover);
 box(W+.26,H+.26,.15,W/2+.06,0,.24,clothMat,cover,'front-hardcover');
 const liner=mesh(new T.PlaneGeometry(W+.13,H+.13),paper,cover,'inside-cover-lining');liner.rotation.y=Math.PI;liner.position.set(W/2+.06,0,.163);liner.receiveShadow=true;
 for(const x of [.24,W-.12])box(.012,H-.22,.013,x,0,.324,gold,cover,'gold-cover-border');
 for(const y of [-H/2+.11,H/2-.11])box(W-.36,.012,.013,W/2+.06,y,.324,gold,cover,'gold-cover-border');
 const title=mesh(new T.PlaneGeometry(W-.2,H-.2),mat(T.MeshPhysicalMaterial,{color:'#e3cd9e',metalness:.8,roughness:.23,alphaMap:foil,transparent:true,depthWrite:false,emissive:'#a58a4e',emissiveIntensity:.17}),cover,'gold-foil-constitution-title');title.position.set(W/2+.06,0,.323);title.receiveShadow=false;
 title.castShadow=false;if(!foil)title.visible=false;
 const ring=mesh(new T.TorusGeometry(.285,.014,8,48),gold,cover,'gold-star-seal');ring.position.set(W/2+.06,-.48,.335);
 const shape=new T.Shape();for(let i=0;i<10;i++){const a=Math.PI/2+i*Math.PI/5,r=i%2?.105:.235;i?shape.lineTo(Math.cos(a)*r,Math.sin(a)*r):shape.moveTo(Math.cos(a)*r,Math.sin(a)*r);}shape.closePath();
 const seal=mesh(new T.ExtrudeGeometry(shape,{depth:.014,bevelEnabled:true,bevelThickness:.006,bevelSize:.008,bevelSegments:2,steps:1}),gold,cover,'embossed-star');seal.position.set(W/2+.06,-.48,.337);seal.rotation.z=-.1;
 const left=new T.Group(),right=new T.Group();left.name='left-paper-block';right.name='right-paper-block';book.add(left,right);
 const layerGeo=geo(new T.BoxGeometry(W+.025,H+.035,.009)),layerMat=mat(T.MeshStandardMaterial,{color:'#f9f3e8',roughness:.96}),layerBatches=[];
 for(const [side,parent] of [[-1,left],[1,right]]){
  const layers=new T.InstancedMesh(layerGeo,layerMat,20),temp=new T.Object3D();layers.name='individual-paper-layers';layers.castShadow=layers.receiveShadow=true;parent.add(layers);layerBatches.push(layers);
  for(let i=0;i<20;i++){temp.position.set(side*(W/2+.06),0,-.17+i*.014);temp.updateMatrix();layers.setMatrixAt(i,temp.matrix);layers.setColorAt(i,new T.Color(i%3?'#f8f3e8':'#ded3bf'));}layers.instanceMatrix.needsUpdate=true;
 }
 const pageLeft=mesh(createBookRestPage(-1),blank,left,'printed-left-page');pageLeft.position.x=-.06;
 const pageRight=mesh(createBookRestPage(1),blank,right,'printed-right-page');pageRight.position.x=.06;
 pageLeft.receiveShadow=pageRight.receiveShadow=false;
 const gutterGeo=geo(new T.PlaneGeometry(.26,H,20,8)),gp=gutterGeo.attributes.position;
 for(let i=0;i<gp.count;i++){const x=gp.getX(i);gp.setZ(i,.13-.22*(1-Math.abs(x)/.13)**2);}gutterGeo.computeVertexNormals();
 const gutter=mesh(gutterGeo,paper,book,'concave-binding-gutter');
 const ribbonGeo=geo(new T.PlaneGeometry(.14,H+.44,4,32)),rp=ribbonGeo.attributes.position;
 for(let i=0;i<rp.count;i++){const y=rp.getY(i)-.14,x=rp.getX(i);rp.setXYZ(i,x+.19+Math.sin(y*1.5)*.015,y,-.015+Math.sin(y*.9)*.005);if(y<-2.26)rp.setY(i,y+(.07-Math.abs(x))*.8);}ribbonGeo.computeVertexNormals();
 const ribbon=mesh(ribbonGeo,mat(T.MeshPhysicalMaterial,{color:'#698aab',roughness:.47,sheen:.8,sheenColor:'#d8e5f1',side:T.DoubleSide}),book,'silk-bookmark-ribbon');
 const leaf=new T.Group();leaf.name='turning-paper-leaf';leaf.visible=false;book.add(leaf);
 const leafGeo=geo(createBookLeaf()),backGeo=geo(leafGeo.clone());backGeo.setAttribute('position',leafGeo.attributes.position);backGeo.setAttribute('normal',leafGeo.attributes.normal);
 const buv=backGeo.attributes.uv;for(let i=0;i<buv.count;i++)buv.setX(i,1-buv.getX(i));
 const leafFront=mesh(leafGeo,blank,leaf,'paper-leaf-front'),leafBack=mesh(backGeo,blank,leaf,'paper-leaf-back');leafFront.receiveShadow=leafBack.receiveShadow=false;
 leafBack.frustumCulled=false;
 const edgeGeo=geo(createBookLeafEdge(leafGeo));mesh(edgeGeo,paper,leaf,'real-paper-thickness');
 let index=0,wide=false,open=0,depth=.14,held=new Set();
 function printed(page,back=false){
  if(page<0||page>=total)return blank;
  let entry=cache.get(page);if(entry){cache.delete(page);cache.set(page,entry);}else{
   const map=pageTexture(page),front=new T.MeshBasicMaterial({map,color:map?'#ffffff':BOOK_PAPER,toneMapped:false,side:T.FrontSide}),reverse=front.clone();reverse.side=T.BackSide;entry={map,front,back:reverse};cache.set(page,entry);
  }
  return back?entry.back:entry.front;
 }
 function prune(){for(const [key,value] of cache){if(cache.size<=6)break;if(held.has(key))continue;value.map?.dispose();value.front.dispose();value.back.dispose();cache.delete(key);}}
 function spread(next,dual){index=next;wide=dual;held=new Set(dual?[next,next+1]:[next]);pageLeft.material=printed(next);pageRight.material=printed(dual?next+1:next);leaf.visible=false;prune();}
 function opening(p){open=Math.max(0,Math.min(1,p));cover.rotation.y=-Math.PI*open;left.visible=wide&&open>.55;pageRight.visible=open>.12;gutter.visible=open>.25;ribbon.visible=open>.25;}
 function beginFlip(direction){
  const front=wide?(direction>0?index+1:index-1):(direction>0?index:index-1),back=wide?(direction>0?index+2:index):(direction>0?index+1:index);
  const underLeft=direction>0?index:index-2,underRight=wide?(direction>0?index+3:index+1):(direction>0?index+1:index);
  held=new Set([front,back,underLeft,underRight]);pageLeft.material=printed(underLeft);pageRight.material=printed(underRight);leafFront.material=printed(front);leafBack.material=printed(back,true);leaf.visible=true;prune();return curl(direction>0?0:1);
 }
 function curl(p,speed=0,grip=.5){depth=deformBookLeaf(leafGeo,p,speed,grip);updateBookLeafEdge(edgeGeo,leafGeo);return depth;}
 spread(0,false);opening(0);
 return {book,cover,left,right,pageLeft,pageRight,leaf,leafFront,leafBack,leafGeo,edgeGeo,gutter,ribbon,layerBatches,spread,opening,beginFlip,curl,get depth(){return depth;},get cachedPages(){return cache.size;},get openness(){return open;},
  dispose(){cache.forEach(v=>{v.map?.dispose();v.front.dispose();v.back.dispose();});cache.clear();geometries.forEach(g=>g.dispose());materials.forEach(m=>m.dispose());layerBatches.forEach(m=>m.dispose());book.clear();}
 };
}
