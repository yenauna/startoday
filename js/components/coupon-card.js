import * as T from '../../vendor/coupon-three-0.180.0.js';

export const CARD_WIDTH=2.76,CARD_HEIGHT=3.34;
export const TICKET_WIDTH=1280,TICKET_HEIGHT=1600,TICKET_NAME_SIZE=128,TICKET_INK='#23170c';

// 상자는 기존 각도에 두고 공개된 카드만 카메라 정면으로 가져온다.
export function revealedCardPose(camera,parent,tiltX=0,tiltY=0) {
 const halfFov=Math.tan(camera.getEffectiveFOV()*Math.PI/360),distance=Math.max(CARD_HEIGHT/(2*halfFov*.84),CARD_WIDTH/(2*halfFov*camera.aspect*.88));
 const worldPosition=camera.getWorldPosition(new T.Vector3()).addScaledVector(camera.getWorldDirection(new T.Vector3()),distance);
 const worldQuaternion=camera.getWorldQuaternion(new T.Quaternion()).multiply(new T.Quaternion().setFromAxisAngle(new T.Vector3(1,0,0),tiltY*.45)).multiply(new T.Quaternion().setFromAxisAngle(new T.Vector3(0,1,0),tiltX*.45));
 const position=parent.worldToLocal(worldPosition.clone()),quaternion=parent.getWorldQuaternion(new T.Quaternion()).invert().multiply(worldQuaternion);
 return {position,quaternion,distance};
}
