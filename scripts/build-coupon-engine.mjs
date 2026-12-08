import {build} from 'esbuild';
import {readFile,writeFile} from 'node:fs/promises';

// 배포본과 원본 정적 페이지가 같은 고정 버전 엔진을 사용한다.
const result=await build({stdin:{contents:`
export {WebGLRenderer,PerspectiveCamera,Scene,Group,Object3D,Mesh,InstancedMesh,BoxGeometry,SphereGeometry,PlaneGeometry,RingGeometry,CylinderGeometry,TorusGeometry,TubeGeometry,Shape,ShapeGeometry,ExtrudeGeometry,Vector2,Vector3,Quaternion,BufferGeometry,Float32BufferAttribute,CatmullRomCurve3,Color,CanvasTexture,RepeatWrapping,LinearFilter,LinearMipmapLinearFilter,FrontSide,BackSide,DoubleSide,MeshBasicMaterial,MeshStandardMaterial,MeshPhysicalMaterial,LineBasicMaterial,LineLoop,HemisphereLight,DirectionalLight,PMREMGenerator,ShadowMaterial,ACESFilmicToneMapping,SRGBColorSpace,PCFSoftShadowMap,Raycaster,Plane,MathUtils} from 'three';
export {RoundedBoxGeometry} from 'three/addons/geometries/RoundedBoxGeometry.js';
export {TessellateModifier} from 'three/addons/modifiers/TessellateModifier.js';
export {RoomEnvironment} from 'three/addons/environments/RoomEnvironment.js';
import clipping from 'polygon-clipping';
export const paperDifference=clipping.difference,paperIntersection=clipping.intersection;
`,resolveDir:process.cwd(),sourcefile:'coupon-engine-entry.js'},bundle:true,format:'esm',minify:true,target:'es2022',write:false,legalComments:'inline',logLevel:'warning'});
await writeFile('vendor/coupon-three-0.180.0.js',result.outputFiles[0].text.replace(/[ \t]+$/gm,''));
const splay=await readFile('node_modules/splaytree/Readme.md','utf8');
await writeFile('vendor/coupon-three-LICENSE.txt',[
 await readFile('node_modules/three/LICENSE','utf8'),
 await readFile('node_modules/polygon-clipping/LICENSE.md','utf8'),
 await readFile('node_modules/robust-predicates/LICENSE','utf8'),
 splay.slice(splay.indexOf('## License'))
].join('\n\n'));
console.log('Coupon 3D engine bundled locally.');
