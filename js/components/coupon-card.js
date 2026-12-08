import * as T from '../../vendor/coupon-three-0.180.0.js';

export const CARD_WIDTH=2.76,CARD_HEIGHT=3.34;
export const TICKET_WIDTH=2560,TICKET_HEIGHT=3200,TICKET_NAME_SIZE=352,TICKET_CATEGORY_SIZE=280,TICKET_INK='#1a120b';

export function createTicketTexture(source,maxAnisotropy=8){
 if(!source)return null;
 const texture=new T.CanvasTexture(source);texture.colorSpace=T.SRGBColorSpace;
 // 3D 카드가 화면에서 작게 줄어들 때 글씨가 뭉개지지 않게 밉맵과 삼선형 필터를 쓴다.
 texture.generateMipmaps=true;texture.minFilter=T.LinearMipmapLinearFilter;texture.magFilter=T.LinearFilter;
 texture.anisotropy=Number.isFinite(maxAnisotropy)?Math.max(1,maxAnisotropy):1;
 return texture;
}

// 상자는 기존 각도에 두고 공개된 카드만 카메라 정면으로 가져온다.
export function revealedCardPose(camera,parent,tiltX=0,tiltY=0) {
 const halfFov=Math.tan(camera.getEffectiveFOV()*Math.PI/360),distance=Math.max(CARD_HEIGHT/(2*halfFov*.9),CARD_WIDTH/(2*halfFov*camera.aspect*.92));
 const worldPosition=camera.getWorldPosition(new T.Vector3()).addScaledVector(camera.getWorldDirection(new T.Vector3()),distance);
 const worldQuaternion=camera.getWorldQuaternion(new T.Quaternion()).multiply(new T.Quaternion().setFromAxisAngle(new T.Vector3(1,0,0),tiltY*.45)).multiply(new T.Quaternion().setFromAxisAngle(new T.Vector3(0,1,0),tiltX*.45));
 const position=parent.worldToLocal(worldPosition.clone()),quaternion=parent.getWorldQuaternion(new T.Quaternion()).invert().multiply(worldQuaternion);
 return {position,quaternion,distance};
}
