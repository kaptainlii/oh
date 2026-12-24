/*
 * Single authored junction: the shared modeled A2–02 opening.
 * No actor/permission/geometry mutation, and no unverified doorway list.
 * Call only after normal movement accepted by the active collision model.
 * World and A2 local spaces are both Three Y-up in metres.
 */
export const A2_DOOR=Object.freeze({
  code:'A2', id:'A2-02',
  originX:0, originZ:-31,
  worldX:8.8, worldZ:-17,
  localX:8.8, localZ:14,
  // This deliberately favors the verified clear center of the 5.8 m modeled
  // opening; it is not the real-world limit of an industrial doorway.
  centerHalf:2.54,
  maxMove:.29, floorDelta:.032, eyeOffset:1.655, near:.06, defaultFov:61,
});
const finite=n=>typeof n==='number'&&Number.isFinite(n);
const isA2=h=>h?.code==='A2'&&Math.abs(h.x-A2_DOOR.originX)<1e-8&&
  Math.abs(h.z-A2_DOOR.originZ)<1e-8&&Math.abs(h.d*.5-A2_DOOR.localZ)<1e-8;
const toWorld=(v,side,h)=>{
  if(!Array.isArray(v)||v.length!==6||!v.every(finite))return null;
  return side==='inside'?[v[0]+h.x,v[1],v[2]+h.z,...v.slice(3)]:v.slice();
};
function inBand(x){return Math.abs(x-A2_DOOR.worldX)<=A2_DOOR.centerHalf;}
export function a2PlaneIntent(from,next,current,hall){
  if(!isA2(hall)||!['outside','inside'].includes(current))return false;
  const a=toWorld(from,current,hall),b=toWorld(next,current,hall),z=A2_DOOR.worldZ;
  if(!a||!b||(current==='outside'?(a[2]<z||b[2]>=z):(a[2]>=z||b[2]<z)))return false;
  const u=(z-a[2])/(b[2]-a[2]);
  return Math.abs(a[0]+u*(b[0]-a[0])-A2_DOOR.worldX)<=2.90;
}
export function detectA2Crossing(from,next,current,hall){
  if(!isA2(hall)||!['outside','inside'].includes(current))return null;
  const a=toWorld(from,current,hall), b=toWorld(next,current,hall),door=A2_DOOR;
  if(!a||!b||Math.hypot(b[0]-a[0],b[2]-a[2])>door.maxMove||
      !inBand(b[0])||Math.abs(b[1]-door.eyeOffset)>.27)return null;
  const enter=current==='outside';
  if(enter?(a[2]<door.worldZ||b[2]>=door.worldZ):(a[2]>=door.worldZ||b[2]<door.worldZ))return null;
  const mix=(door.worldZ-a[2])/(b[2]-a[2]),x=a[0]+mix*(b[0]-a[0]);
  if(!inBand(x))return null;
  const dest=enter?'inside':'outside';
  return Object.freeze({
    type:'physical-door-seam',code:'A2',id:door.id,
    source:current,destination:dest,localEntry:[b[0]-hall.x,b[1],b[2]-hall.z,...b.slice(3)],
    worldEntry:b,atWall:[x,door.worldZ],previousWorld:a,
  });
}
/**
 * probe(x,z) must answer from the exact destination scene with its actual
 * collision field and floor. It may return null or {x,z,floor}, never choose
 * another coordinate or let a state cut fall back to a teleported preset.
 */
export function confirmA2Arrival(request,hall,probe){
  if(!request||request.type!=='physical-door-seam'||request.id!==A2_DOOR.id||request.code!==hall?.code||
     !isA2(hall)||typeof probe!=='function'||
     !['inside','outside'].includes(request.destination)||request.source===request.destination)return null;
  const d=request.destination==='inside'?request.localEntry:request.worldEntry;
  if(!Array.isArray(d)||d.length!==6||!d.every(finite))return null;
  const w=toWorld(d,request.destination,hall);
  const F=A2_DOOR;
  if(!inBand(w[0])||Math.abs(w[2]-F.worldZ)>F.maxMove||
     (request.destination==='inside'?w[2]>=F.worldZ:w[2]<F.worldZ))return null;
  const actual=probe(d[0],d[2]);
  if(!actual||![actual.x,actual.z,actual.floor].every(finite)||
    Math.hypot(actual.x-d[0],actual.z-d[2])>1e-5||
    Math.abs(actual.floor-(d[1]-F.eyeOffset))>F.floorDelta)return null;
  return [d[0],actual.floor+F.eyeOffset,d[2],d[3],d[4],d[5]];
}
