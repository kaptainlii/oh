/* A1/A3/B1/B2 personnel teaching doors only. State belongs to the current authorized lesson
   session, not to the renderer, database, real site access or physical safety. */
const table={
 A1:{code:'A1',id:'A1-staff-course',origin:[-57,-31],grid:[43,28],localX:-17.2,wallZ:14,hingeT:.742,sill:.210,low:.232,high:2.592},
 A3:{code:'A3',id:'A3-staff-course',origin:[57,-31],grid:[43,28],localX:-17.2,wallZ:14,hingeT:.742,sill:.210,low:.232,high:2.592},
 B1:{code:'B1',id:'B1-staff-course',origin:[-40,20],grid:[55,26],localX:-55*5/12,wallZ:13,hingeT:-.393,sill:.145,low:.135,high:2.695},
 B2:{code:'B2',id:'B2-staff-course',origin:[38,20],grid:[51,26],localX:-51*3/7,wallZ:13,hingeT:.742,sill:.032,low:.046,high:2.806},
};
for(const item of Object.values(table)){
 Object.freeze(item.origin);Object.freeze(item.grid);Object.freeze(item);
}
export const STAFF_COURSE_DOORS=Object.freeze(table);
export const staffActionKey='KeyF';
const staffKeyName='F',maxStep=.29,half=.64,reach=1.46,innerReach=1.90,eps=1e-5,duration=760;
const sideOK=x=>x==='yard'||x==='hall';
const finite=x=>typeof x==='number'&&Number.isFinite(x);
const valid=(p,n)=>Array.isArray(p)&&p.length===n&&p.every(finite);
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const smooth=a=>a*a*(3-2*a);
function safeCall(fn,...args){try{return fn?.(...args)??null;}catch{return null;}}
export function staffCourseDoor(hall){
 const spec=typeof hall?.code==='string'&&Object.hasOwn(table,hall.code)?table[hall.code]:null;
 if(!spec||hall.x!==spec.origin[0]||hall.z!==spec.origin[1]||hall.w!==spec.grid[0]||hall.d!==spec.grid[1])return null;
 return spec;
}
function panePlane(d){return d.origin[1]+d.wallZ+d.hingeT;}
function xp(d){return d.origin[0]+d.localX;}
export function staffCourseSpace(spec,p,from,to){
 if(!spec||table[spec.code]!==spec||!sideOK(from)||!sideOK(to)||!valid(p,6))return null;
 const q=p.slice(),v=from===to?0:from==='hall'?1:-1;
 q[0]+=v*spec.origin[0];q[2]+=v*spec.origin[1];return q;
}
function body(raw){
 if(!raw||![raw.x,raw.z,raw.r,raw.low,raw.high].every(finite)||raw.r<=0||raw.r>2||raw.high<=raw.low)return null;
 return raw;
}
function sideOf(d,z){return z>=panePlane(d)?'yard':'hall';}
function sweptAreaHit(d,b){
 if(b.high<d.low||b.low>d.high)return false;
 // Deliberately conservative envelope over the whole 0..89 degree hinge
 // motion, including handle projection. Never close through the avatar or
 // moving, anonymous scene workers; their IDs are irrelevant.
 const X=xp(d),Z=panePlane(d),x=clamp(b.x,X-1.48,X+1.48),z=clamp(b.z,Z-1.42,Z+.20);
 return (b.x-x)**2+(b.z-z)**2<=(b.r+.025)**2;
}
function visible(d,eye,forward,hit){
 if(!valid(eye,3)||!valid(forward,3)||!hit||hit.id!==d.id||!valid(hit.point,3))return null;
 const len=Math.hypot(...forward);if(len<.98||len>1.02)return null;
 const [x,y,z]=hit.point,dx=x-eye[0],dy=y-eye[1],dz=z-eye[2],dist=Math.hypot(dx,dy,dz);
 const X=xp(d),Z=panePlane(d),side=sideOf(d,eye[2]);
 // On the inward swing side stand behind the whole leaf/body sweep. That
 // clearance legitimately puts the visible hinge and painted leaf ~1.73 m
 // away. Do not force people to stand inside a moving leaf to operate it.
 if(dist<.14||dist>(side==='hall'?innerReach:reach)||dist>0&&
    (dx*forward[0]+dy*forward[1]+dz*forward[2])/dist<.985)return null;
 if(Math.abs(eye[0]-X)>1.44||Math.abs(x-X)>1.50||eye[1]<1.02||eye[1]>2.46||y<.78||y>2.41)return null;
 // The user outside really is near the door, not the outer canopy. From
 // inside, the open leaf is deeper; evaluate range to the actual first hit.
 if(side==='yard'&&(eye[2]-Z>1.42||z>Z+.35)||side==='hall'&&(Z-eye[2]>2.30||z<Z-1.42))return null;
 return {side,dist};
}
export function makeStaffCourseSession({allowed,draw}={}){
 const byCode=new Map(),pending=new WeakSet();
 let active=true,token=0;
 function capable(code){return active&&safeCall(allowed,code)===true;}
 function slot(d){
  if(!byCode.has(d.code))byCode.set(d.code,{id:d.id,phase:'closed',amount:0,start:0,t:0,last:null,target:0,serial:0,reps:new Set()});
  return byCode.get(d.code);
 }
 function snapshot(code){const q=byCode.get(code);if(!q||!capable(code))return null;return Object.freeze({id:q.id,phase:q.phase,amount:q.amount,serial:q.serial});}
 function validHandle(handle){
  if(!handle||!handle.d||!handle.entry||!capable(handle.d.code))return false;
  return slot(handle.d).reps.has(handle)&&!handle.entry.broken;
 }
 function sync(q){
  for(const h of q.reps){
   try{h.entry.door.setOpenAmount(q.amount);h.entry.broken=false;}
   catch{h.entry.broken=true;}
  }
  safeCall(draw,q.id);
 }
 function bind(hall,space,door){
  const d=staffCourseDoor(hall);
  if(!d||!capable(d.code)||!sideOK(space)||typeof door?.setOpenAmount!=='function'||typeof door?.leafFootprints!=='function')return null;
  const q=slot(d);
  let leaves;try{door.setOpenAmount(q.amount);leaves=door.leafFootprints();}catch{return null;}
  if(!Array.isArray(leaves)||leaves.length!==2||!leaves.every(o=>typeof o?.source==='string'&&o.source.startsWith(d.id)&&
   finite(o.low)&&finite(o.high)&&Array.isArray(o.hullXZ)&&o.hullXZ.length>=3&&o.hullXZ.every(p=>valid(p,2))))return null;
  // Refuse accidental world/local mismatch rather than prompt in the wrong bay.
  const w=leaves.flatMap(o=>o.hullXZ).map(([x,z])=>space==='hall'?[x+d.origin[0],z+d.origin[1]]:[x,z]);
  if(w.some(([x,z])=>Math.abs(x-xp(d))>1.53||z<panePlane(d)-1.45||z>panePlane(d)+.24))return null;
  const h=Object.freeze({d,space,entry:{door,broken:false}});
  q.reps.add(h);return h;
 }
 function unbind(handle){if(!handle?.d)return false;return byCode.get(handle.d.code)?.reps.delete(handle)===true;}
 function cue(handle,{eye,forward,firstHit}={}){
  if(!validHandle(handle))return null;
  const {d,space}=handle,offset=space==='hall'?d.origin:[0,0],worldEye=valid(eye,3)?[eye[0]+offset[0],eye[1],eye[2]+offset[1]]:null;
  const limit=worldEye&&sideOf(d,worldEye[2])==='hall'?innerReach:reach;
  if(!valid(eye,3)||!valid(forward,3))return null;
  let found=safeCall(firstHit,eye,forward,limit);
  // The exact centre of two closed glass leaves is a physical expansion
  // seam. A few degrees of natural aim forgiveness avoid a dead focus pixel.
  // NEVER search around a real centre-ray occluder, even a clear glass pane.
  if(!found){
    let nearest=Infinity;
    for(const a of [-.037,.037,-.062,.062]){
      const [x,y,z]=forward,c=Math.cos(a),s=Math.sin(a);
      const hit=safeCall(firstHit,eye,[x*c+z*s,y,z*c-x*s],limit);
      if(hit?.id!==d.id||!valid(hit.point,3))continue;
      const distance=Math.hypot(hit.point[0]-eye[0],hit.point[1]-eye[1],hit.point[2]-eye[2]);
      if(distance<nearest){nearest=distance;found=hit;}
    }
  }
  if(!found?.point||!valid(found.point,3))return null;
  const point=[found.point[0]+offset[0],found.point[1],found.point[2]+offset[1]],look=visible(d,worldEye,forward,{...found,point});
  if(!look)return null;
  const q=slot(d),busy=q.phase==='opening'||q.phase==='closing';
  const action=busy?'wait':q.phase==='open'?'close':'open';
  return Object.freeze({id:d.id,code:d.code,action,key:staffKeyName,side:look.side,phase:q.phase,
   label:busy?(actionLabel(q.phase)):q.phase==='open'?'关示意门':'开示意门',
   distance:look.dist});
 }
 // Visual orientation only, for the reviewed B2 exterior view. The
 // original ray/operation and physical crossing checks remain independent.
 function openApproach(handle,{eye,forward,firstHit}={}){
  if(!validHandle(handle)||handle.space!=='yard'||handle.d.code!=='B2'||
     !valid(eye,3)||!valid(forward,3)||typeof firstHit!=='function')return false;
  const d=handle.d,q=slot(d),gap=eye[2]-panePlane(d),len=Math.hypot(...forward),center=xp(d);
  if(q.phase!=='open'||q.amount!==1||gap<.20||gap>1.18||Math.abs(eye[0]-center)>.46||
     eye[1]<1.24||eye[1]>2.20||len<.98||len>1.02||forward[2]>-.86)return false;
  const along=gap/-forward[2],y=eye[1]+along*forward[1];
  if(Math.abs(eye[0]+along*forward[0]-center)>.34||y<1.02||y>2.23)return false;
  try{return firstHit(eye,forward,along+.024)===null;}
  catch{return false;}
 }
 function actionLabel(phase){return phase==='opening'?'正在开门':'正在关门';}
 function bodies(handle,provider,mover){
   const supplied=safeCall(provider);
   if(!Array.isArray(supplied))return null;
   const offset=handle.space==='hall'?handle.d.origin:[0,0],out=[];
   for(const q of [mover,...supplied]){
     const v=body(q);if(!v)return null;
     out.push({...v,x:v.x+offset[0],z:v.z+offset[1]});
   }
   return out;
 }
 function request(handle,look,context={}){
  if(!validHandle(handle))return null;
  // Recompute first hit on the exact event frame, not a one-frame-old cue.
  const real=cue(handle,context);
  if(!look||!real||real.id!==look.id||real.action!==look.action||real.action==='wait')return null;
  const people=bodies(handle,context.queryNearbyBodies,context.playerBody);
  if(!people)return {code:real.code,ok:false,reason:'现场模型暂不可核对'};
  if(people.some(b=>sweptAreaHit(handle.d,b)))return {code:real.code,ok:false,reason:'门扇转动范围内有人，请退一步'};
  const q=slot(handle.d);
  q.start=q.amount;q.t=0;q.last=null;q.target=real.action==='open'?1:0;q.phase=q.target?'opening':'closing';q.serial++;
  sync(q);return Object.freeze({code:real.code,ok:true,phase:q.phase});
 }
 function advance(handle,now,context={}){
  if(!validHandle(handle)||!finite(now))return null;
  const q=slot(handle.d);
  if(!['opening','closing'].includes(q.phase))return snapshot(handle.d.code);
  if(q.last!==null&&now<q.last)return snapshot(handle.d.code);
  const delta=q.last===null?0:Math.min(68,now-q.last);q.last=now;
  const nearby=bodies(handle,context.queryNearbyBodies,context.playerBody);
  if(!nearby||nearby.some(b=>sweptAreaHit(handle.d,b)))return snapshot(handle.d.code);
  // A delayed drawing frame cannot sweep a closed panel across an occupied
  // doorway before the next body query. Reduced motion can settle in one safe
  // unoccupied update; there is no mandatory animation shot.
  q.t=Math.min(duration,context.reduceMotion===true?duration:q.t+delta);
  q.amount=q.start+(q.target-q.start)*smooth(q.t/duration);
  if(q.t>=duration){q.amount=q.target;q.phase=q.target?'open':'closed';q.serial++;}
  sync(q);
  return snapshot(handle.d.code);
 }
 function dynamic(handle){
  if(!validHandle(handle))return null;
  return safeCall(()=>handle.entry.door.leafFootprints());
 }
 function crossing(handle,{before,after,sceneSide,movementAccepted=false}={}){
  if(!validHandle(handle)||!sideOK(sceneSide)||handle.space!==sceneSide||movementAccepted!==true||
   !valid(before,6)||!valid(after,6))return null;
  const d=handle.d,line=panePlane(d),b=staffCourseSpace(d,before,sceneSide,'yard'),a=staffCourseSpace(d,after,sceneSide,'yard');
  const Z=a[2]-b[2];
  if(!Z||Math.hypot(a[0]-b[0],Z)>maxStep+.000001||
   Math.abs(b[0]-xp(d))>1.47||Math.abs(a[0]-xp(d))>1.47||
   sideOf(d,b[2])!==sceneSide||sideOf(d,a[2])===sceneSide)return null;
  const q=slot(d),mid=b[0]+(a[0]-b[0])*(line-b[2])/Z;
  const refused=reason=>Object.freeze({id:d.id,kind:'hold',reason,keep:Object.freeze(before.slice())});
  if(q.phase!=='open'||q.amount!==1)return refused('door-not-fully-open');
  if(Math.max(Math.abs(mid-xp(d)),Math.abs(b[0]-xp(d)),Math.abs(a[0]-xp(d)))>half)return refused('use-verified-staff-throat');
  const next=sceneSide==='yard'?'hall':'yard',dest=staffCourseSpace(d,a,'yard',next);
  const k=Object.freeze({kind:'staff-door-seam',id:d.id,code:d.code,source:sceneSide,destination:next,
   serial:q.serial,quest:++token,from:Object.freeze(before.slice()),worldNext:Object.freeze(a),sceneNext:Object.freeze(dest),
   // The control applies only if both renderers agree on the same prior eye.
   atWall:Object.freeze([mid,line])});
  pending.add(k);return k;
 }
 function arrival(k,nextHandle,{probeSource,probeDestination,eyeOffset=1.655}={}){
  if(!k||!pending.has(k)||!validHandle(nextHandle)||nextHandle.d.id!==k.id||nextHandle.space!==k.destination||
   !finite(eyeOffset)||eyeOffset<1.18||eyeOffset>2.22)return null;
  pending.delete(k);
  const q=slot(nextHandle.d),d=nextHandle.d;
  if(q.phase!=='open'||q.amount!==1||q.serial!==k.serial)return null;
  const a=safeCall(probeSource,k.from[0],k.from[2]),p=k.sceneNext,b=safeCall(probeDestination,p[0],p[2]);
  if(!a||!b||![a.x,a.z,a.floor,b.x,b.z,b.floor].every(finite)||
   Math.hypot(a.x-k.from[0],a.z-k.from[2])>eps||Math.hypot(b.x-p[0],b.z-p[2])>eps||
   Math.abs(a.floor-d.sill)>.008||Math.abs(b.floor-d.sill)>.008||Math.abs(a.floor-b.floor)>.005||
   Math.abs(p[1]-eyeOffset-b.floor)>.007||Math.abs(k.from[1]-eyeOffset-a.floor)>.007)return null;
  return Object.freeze({code:d.code,id:d.id,side:k.destination,pose:Object.freeze(p.slice()),worldPose:Object.freeze(k.worldNext.slice())});
 }
 return {bind,unbind,cue,openApproach,request,advance,dynamic,snapshot,crossing,arrival,
   dispose(){active=false;for(const q of byCode.values())q.reps.clear();byCode.clear();}};
}

// No special handling for E/Q/Enter, focus loss or repeated input. The owner
// calls this only for the playable course view and gives a real camera context.
export function handleStaffCourseKey(event,shown,session,handle,currentContext){
 if(event?.code!==staffActionKey||event.repeat||event.altKey||event.ctrlKey||event.metaKey||
  event.shiftKey||event.defaultPrevented||!shown||shown.action==='wait')return null;
 if(event.target?.isContentEditable||event.target?.closest?.('input, textarea, select, [contenteditable]:not([contenteditable=false])'))
  return null;
 const actual=safeCall(currentContext);
 if(!actual)return null;
 const answer=session.request(handle,shown,actual);
 if(answer)event.preventDefault?.();
 return answer;
}

const ids=new Set(Object.values(table).map(d=>d.id));
export function staffDoorHitId(object){
 // Only an actual assembled, registered portal or explicitly marked metal
 // frame is targetable. Building pins and translucent floor decals cannot
 // impersonate a physical leaf merely by having a suggested destination.
 for(let o=object;o;o=o.parent){
   if(o.isGroup&&ids.has(o.name))return o.name;
   if(ids.has(o.geometry?.userData?.staffDoorCueId))return o.geometry.userData.staffDoorCueId;
 }
 return null;
}
export function makeStaffPhysicalFirstHit(T,nearbyMeshes,{ignore,localBox}={}){
 const ray=new T.Raycaster(),a=new T.Vector3(),dir=new T.Vector3(),end=new T.Vector3();
 const cache=new WeakMap(),originals=new WeakMap();
 const region=localBox?.isBox3?localBox.clone():null;
 const padded=region?.clone().expandByScalar(.001);
 const box=new T.Box3(),local=new T.Matrix4(),world=new T.Matrix4();
 function forLocalRay(source){
   const g=source.geometry,instances=source.instanceMatrix,pos=g.attributes.position,idx=g.index;
   if(!source.isInstancedMesh||source.raycast!==T.InstancedMesh.prototype.raycast||
      source.userData.walkCameraStaticInstances!==true||source.count<16||
      !g.boundingBox||!pos.isBufferAttribute||g.morphAttributes.position?.length||source.morphTexture)return source;
   const prior=cache.get(source);
   if(prior&&prior.g===g&&prior.pos===pos&&prior.p===pos.array&&prior.pv===pos.version&&
      prior.idx===idx&&prior.i===idx?.array&&prior.iv===idx?.version&&prior.instances===instances&&
      prior.m===instances.array&&prior.version===instances.version&&prior.count===source.count&&
      prior.world.equals(source.matrixWorld)&&prior.bounds.equals(g.boundingBox)){
     if(prior.result&&prior.result!==source){
       prior.result.material=source.material;
       prior.result.layers.mask=source.layers.mask;
       if(!source.boundingSphere)source.computeBoundingSphere();
       prior.result.boundingSphere=source.boundingSphere;
     }
     return prior.result;
   }
   // Only the finite ray whose entire segment fits this box may use the
   // subset. A triangle outside the padded region cannot be its first hit.
   const selected=[];
   for(let i=0;i<source.count;i++){
     source.getMatrixAt(i,local);world.multiplyMatrices(source.matrixWorld,local);
     box.copy(g.boundingBox).applyMatrix4(world);
     if(!Number.isFinite(box.min.x+box.min.y+box.min.z+box.max.x+box.max.y+box.max.z))return source;
     if(padded.intersectsBox(box))selected.push(i);
   }
   let result=selected.length?source:null;
   if(selected.length&&selected.length<source.count){
     // Retain Three's exact triangles, instance order and hit sorting.
     // No scene attachment, renderer resource or physical collider.
     result=new T.InstancedMesh(g,source.material,selected.length);
     selected.forEach((i,j)=>{source.getMatrixAt(i,local);result.setMatrixAt(j,local);});
     result.matrixWorld.copy(source.matrixWorld);
     if(!source.boundingSphere)source.computeBoundingSphere();
     result.boundingSphere=source.boundingSphere;
     result.layers.mask=source.layers.mask;
     originals.set(result,source);
   }
   cache.set(source,{g,pos,p:pos.array,pv:pos.version,idx,i:idx?.array,iv:idx?.version,instances,m:instances.array,
     version:instances.version,count:source.count,
     world:source.matrixWorld.clone(),bounds:g.boundingBox.clone(),result});
   return result;
 }
 return (eye,forward,maxDistance=reach)=>{
   if(!valid(eye,3)||!valid(forward,3)||!finite(maxDistance))return null;
   const actors=safeCall(nearbyMeshes);
   if(!Array.isArray(actors))return null;
   a.set(...eye);dir.set(...forward).normalize();ray.set(a,dir);ray.near=.035;ray.far=clamp(maxDistance,.14,innerReach);
   const meshes=actors.filter(o=>o?.visible&&o.isMesh&&!o.isSprite&&o.name!=='outer-sky-dome'&&
     !o.userData?.staffCueIgnore&&!ignore?.(o));
   // Candidate acceleration is caller-owned; local spatial bins avoid a full
   // scene traversal per animation frame. This function ignores only known
   // non-solid visual effects, never glazing or verified dynamic hulls.
   const candidates=region?.containsPoint(a)&&region.containsPoint(ray.ray.at(ray.far,end))
     ?meshes.map(forLocalRay).filter(Boolean):meshes;
   const all=ray.intersectObjects(candidates,false);
   for(const h of all){
     const source=originals.get(h.object)??h.object;
     if(!source.visible)continue;
     let hidden=false;
     for(let n=source.parent;n;n=n.parent)if(!n.visible){hidden=true;break;}
     if(hidden)continue;
     return {id:staffDoorHitId(source),point:h.point.toArray()};
   }
   return null;
 };
}
