// 표현용 구체 시뮬레이션이다. 당첨 상품과 거래는 이미 서버에서 결정되어 있다.
export const CAPSULE_RADIUS=.275,SHOWCASE_CENTER_RADIUS=1.28;
export const CAPSULE_POCKET_POSITION=Object.freeze({x:0,y:-2.1,z:1.05});
const bound=(n,a,b)=>Math.max(a,Math.min(b,n));
export function createCapsuleWorld(){
 const balls=[];
 for(const x of [-.84,-.28,.28,.84])for(const y of [-.84,-.28,.28,.84])for(const z of [-.84,-.28,.28,.84])if(Math.hypot(x,y,z)<SHOWCASE_CENTER_RADIUS){
  const i=balls.length;balls.push({x,y,z,vx:0,vy:0,vz:0,rx:i*.71,ry:i*1.13,rz:i*.43,style:i%4});
 }
 const world={balls,time:0,collisions:0};for(let i=0;i<90;i++)stepCapsules(world,1/120);return world;
}
export function stepCapsules(world,seconds,motor=0){
 let remaining=bound(Number.isFinite(seconds)?seconds:0,0,.12);
 while(remaining>0){
  const dt=Math.min(remaining,1/120);remaining-=dt;world.time+=dt;
  for(const [i,b] of world.balls.entries()){
   const force=bound(Number.isFinite(motor)?motor:0,0,1),pulse=Math.sin(world.time*9+i*1.7);
   b.vx+=(-b.z*14*force+Math.cos(i*2.1+world.time*7)*force*2)*dt;
   b.vz+=(b.x*14*force+Math.sin(i+world.time*6)*force*2)*dt;
   b.vy+=(-4.8+force*(7.4+pulse*6))*dt;
   const damping=Math.exp(-dt*(force ? .9 : 2));b.vx*=damping;b.vy*=damping;b.vz*=damping;
   b.x+=b.vx*dt;b.y+=b.vy*dt;b.z+=b.vz*dt;
   b.rx+=b.vz*dt*2;b.ry+=(b.vx+force*2)*dt;b.rz+=(b.vy+force)*dt;
  }
  for(let pass=0;pass<5;pass++){
   for(let i=0;i<world.balls.length;i++)for(let j=i+1;j<world.balls.length;j++){
    const a=world.balls[i],b=world.balls[j],dx=b.x-a.x,dy=b.y-a.y,dz=b.z-a.z,d=Math.hypot(dx,dy,dz),diameter=CAPSULE_RADIUS*2;
    if(d>=diameter)continue;const n=d>1e-7?{x:dx/d,y:dy/d,z:dz/d}:{x:1,y:0,z:0},overlap=(diameter-d)/2;
    a.x-=n.x*overlap;a.y-=n.y*overlap;a.z-=n.z*overlap;b.x+=n.x*overlap;b.y+=n.y*overlap;b.z+=n.z*overlap;
    const speed=(b.vx-a.vx)*n.x+(b.vy-a.vy)*n.y+(b.vz-a.vz)*n.z;
    if(speed<0){const impulse=-speed*.68;a.vx-=n.x*impulse;a.vy-=n.y*impulse;a.vz-=n.z*impulse;b.vx+=n.x*impulse;b.vy+=n.y*impulse;b.vz+=n.z*impulse;world.collisions++;}
   }
   for(const b of world.balls){const d=Math.hypot(b.x,b.y,b.z);if(d>SHOWCASE_CENTER_RADIUS){const x=b.x/d,y=b.y/d,z=b.z/d;b.x=x*SHOWCASE_CENTER_RADIUS;b.y=y*SHOWCASE_CENTER_RADIUS;b.z=z*SHOWCASE_CENTER_RADIUS;const speed=b.vx*x+b.vy*y+b.vz*z;if(speed>0){b.vx-=speed*1.45*x;b.vy-=speed*1.45*y;b.vz-=speed*1.45*z;}}}
  }
 }
 return world;
}
export function capsuleDropPose(progress){
 const p=bound(progress,0,1);return {x:Math.sin(p*Math.PI*2)*.2*(1-p),y:-1.15+(CAPSULE_POCKET_POSITION.y+1.15)*p-Math.sin(p*Math.PI*3)**2*.16*(1-p),z:.1+(CAPSULE_POCKET_POSITION.z-.1)*p,rx:p*Math.PI*3,rz:-.4*Math.sin(p*Math.PI)};
}
export function capsuleShellPose(progress){
 const p=bound(progress,0,1),ease=1-(1-p)**3;return {top:{x:-.52*ease,y:.72*ease,z:0,rotation:-.68*ease},bottom:{x:.45*ease,y:-.24*ease,z:0,rotation:.5*ease},star:Math.sin(Math.min(1,p*2)*Math.PI/2)};
}
