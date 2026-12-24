/* Shoulder camera is a read-only consumer of the authoritative walking pose.
 * It never places the player, changes a movement collider or grants access. */
import * as T from './three.module.min.js';
import {createWalkAvatar} from './factory-crew.js';

const {clamp,smoothstep}=T.MathUtils;
const PI2=Math.PI*2, ANG=(a,b)=>Math.atan2(Math.sin(a-b),Math.cos(a-b));
const LAND_SETTLE=.244, NEAR_RETURN_RATE=6; // metres/s; only after a near-eye clamp
const v=()=>new T.Vector3(), pad=.19, minimum=.73;
const EXCLUDE=/\bsky\b|sky[- ]?dome|foliage|camphor shoots|shadow|haze|contact ao|crew tag|billboard/i;
const GLAZING=/glaz|\bglass\b|\bpane\b/i;
const materials=o=>Array.isArray(o.material)?o.material:[o.material];
const visible=o=>{
  for(let p=o;p;p=p.parent)if(!p.visible)return false;
  return true;
};
function isSolid(o){
  if(!o.isMesh||o.isSkinnedMesh||!o.geometry?.attributes?.position||o.geometry.userData?.doorFinishOnly===true)return false;
  const name=String(o.name)+' '+String(o.geometry.name);
  if(EXCLUDE.test(name))return false;
  return materials(o).some(m=>solidMaterial(m,name,true));
}
function solidMaterial(m,name,boom=false){
  if(!m||m.visible===false||m.isShaderMaterial)return false;
  // Glazing is a real physical obstruction. A translucent decal/light is not.
  return !m.transparent||GLAZING.test(name+' '+m.name)||
    (boom&&m.userData?.walkBoomBarrier===true);
}
const solidHit=(hit,source,boom)=>{
  const mat=Array.isArray(source.material)?source.material[hit.face?.materialIndex??0]:source.material;
  return solidMaterial(mat,source.name+' '+source.geometry.name,boom);
};

// Only the two authored horizon meshes are registered. Their rectangular
// AABBs enclose the plant, even though the actual ridges leave its centre empty.
const terrainCores=new WeakMap(),identityWorld=new T.Matrix4();
export function registerWalkCameraTerrainCore(mesh){
  terrainCores.delete(mesh);
  const geometry=mesh.geometry,position=geometry.attributes.position,index=geometry.index;
  if(!position?.isBufferAttribute||position.itemSize!==3||position.normalized||
     !index?.isBufferAttribute||index.itemSize!==1||index.normalized||!index.count||index.count%3)return;
  const p=position.array,indices=index.array;
  const axisGap=(a,b,c)=>Math.max(0,Math.min(a,b,c),-Math.max(a,b,c));
  let half=Infinity;
  for(let j=0;j<index.count;j+=3){
    const a=indices[j]*3,b=indices[j+1]*3,c=indices[j+2]*3;
    const ax=p[a],bx=p[b],cx=p[c],az=p[a+2],bz=p[b+2],cz=p[c+2];
    if(!Number.isFinite(ax)||!Number.isFinite(bx)||!Number.isFinite(cx)||
       !Number.isFinite(az)||!Number.isFinite(bz)||!Number.isFinite(cz))return;
    const gap=Math.max(axisGap(ax,bx,cx),axisGap(az,bz,cz));
    if(gap<=1)return;
    half=Math.min(half,gap);
  }
  // An axis of every actual triangle AABB is outside this square. Leave one
  // metre of margin and keep all rays near the boundary on the original path.
  terrainCores.set(mesh,{geometry,position,index,p,indices,half:half-1,
    pv:position.version,iv:index.version,pc:position.count,ic:index.count});
}
function withinTerrainCore(source,box){
  const core=terrainCores.get(source);
  if(!core||source.isInstancedMesh||source.isSkinnedMesh||
     source.raycast!==T.Mesh.prototype.raycast||!source.matrixWorld.equals(identityWorld))return false;
  const g=source.geometry,p=g.attributes.position,i=g.index;
  if(g!==core.geometry||p!==core.position||i!==core.index||g.morphAttributes.position?.length||
     p.array!==core.p||i.array!==core.indices||p.version!==core.pv||i.version!==core.iv||
     p.count!==core.pc||i.count!==core.ic)return false;
  return Math.max(Math.abs(box.min.x),Math.abs(box.max.x),Math.abs(box.min.z),Math.abs(box.max.z))<core.half;
}

// Authored static instances use affine transforms. For each output axis,
// evaluate the same Three.js multiply/add order at its extremal corners.
// Keep degenerate zeros and unusual transforms on Three's eight-corner path.
function staticInstanceBounds(out,box,matrix){
  const e=matrix.elements;
  if(e[3]!==0||e[7]!==0||e[11]!==0||e[15]!==1||box.isEmpty())return out.copy(box).applyMatrix4(matrix);
  const lo=box.min,hi=box.max;
  for(let i=0;i<3;i++){
    const a=e[i],b=e[i+4],c=e[i+8],d=e[i+12];
    const min=a*(a<0?hi.x:lo.x)+b*(b<0?hi.y:lo.y)+c*(c<0?hi.z:lo.z)+d;
    const max=a*(a<0?lo.x:hi.x)+b*(b<0?lo.y:hi.y)+c*(c<0?lo.z:hi.z)+d;
    if(min===0||max===0||!Number.isFinite(min+max))return out.copy(box).applyMatrix4(matrix);
    out.min.setComponent(i,min);out.max.setComponent(i,max);
  }
  return out;
}

function clearance(){
  const centerRay=new T.Raycaster(),candidateBox=new T.Box3(),activeBox=new T.Box3();
  const matrix=new T.Matrix4(),direction=v(),from=v(),to=v(),hitPoint=v(),hits=[];
  // A transient mesh uses the exact authored triangles of one selected instance,
  // without iterating all trees, bolts or facade panels for each cast.
  const proxy=new T.Mesh();
  const candidates=[];
  let owner=null,lastChildCount=-1,index=[];
  // While the camera studies the same spot, keep identical static broad-phase
  // hits. Live visibility/material tests and the exact raycasts still run.
  const previousSweep=new T.Box3(),staticHits=new Map();
  let trafficRoot=null,trafficCount=0;
  function addSolid(o){
    if(!isSolid(o))return;
    for(let p=o;p;p=p.parent)if(p.userData.walkAvatar===true)return;
    const g=o.geometry;
    if(!g.boundingBox)g.computeBoundingBox();
    if(g.boundingBox.isEmpty())return;
    if(o.isInstancedMesh&&!o.boundingBox)o.computeBoundingBox();
    index.push(o);
  }
  function bind(scene){
    if(owner===scene&&lastChildCount===scene.children.length){
      if(!trafficRoot||trafficCount===trafficRoot.children.length)return;
      // The district fleet appends its real model once, then pools by visibility.
      // New vehicles join the boom even though the scene root never changed.
      if(trafficCount<trafficRoot.children.length){
        for(;trafficCount<trafficRoot.children.length;trafficCount++)
          trafficRoot.children[trafficCount].traverse(addSolid);
        return;
      }
    }
    owner=scene;lastChildCount=scene.children.length;
    previousSweep.makeEmpty();staticHits.clear();
    index=[];trafficRoot=null;
    scene.traverse(o=>{
      if(o.parent===scene&&o.userData.districtTrafficDynamic===true)trafficRoot=o;
      addSolid(o);
    });
    trafficCount=trafficRoot?.children.length??0;
  }
  function query(scene,a,b,width,ignore){
    bind(scene);
    activeBox.makeEmpty().expandByPoint(a).expandByPoint(b).expandByScalar(width);
    const sameSweep=activeBox.equals(previousSweep);
    if(!sameSweep){previousSweep.copy(activeBox);if(staticHits.size)staticHits.clear();}
    candidates.length=0;
    for(const source of index){
      if(!visible(source)||withinTerrainCore(source,activeBox))continue;
      if(ignore){
        let p=source;for(;p&&p!==ignore;p=p.parent){}
        if(p)continue;
      }
      const g=source.geometry,im=source.isInstancedMesh;
      // Animated cloth/rig meshes invalidate their Three.js bounds after
      // reshaping. The stable source index is not a stable box cache.
      const geometryChanged=!g.boundingBox;
      if(geometryChanged)g.computeBoundingBox();
      if(im&&(geometryChanged||!source.boundingBox))source.computeBoundingBox();
      candidateBox.copy(im?source.boundingBox:g.boundingBox).applyMatrix4(source.matrixWorld);
      if(!activeBox.intersectsBox(candidateBox))continue;
      if(!im){candidates.push({source,bounds:candidateBox.clone(),transform:null});continue;}
      // Don't allocate cache entries during a walk/turn or the first sweep.
      const authored=source.userData.walkCameraStaticInstances===true;
      const reusable=sameSweep&&authored&&source.count>=128;
      const saved=reusable?staticHits.get(source):null;
      if(saved&&saved.geometry===g&&saved.localBox.equals(g.boundingBox)&&saved.instances===source.instanceMatrix
         &&saved.version===source.instanceMatrix.version&&saved.count===source.count&&saved.world.equals(source.matrixWorld)){
        for(const hit of saved.hits)candidates.push(hit);
        continue;
      }
      const first=candidates.length;
      for(let i=0;i<source.count;i++){
        source.getMatrixAt(i,matrix);matrix.premultiply(source.matrixWorld);
        if(authored)staticInstanceBounds(candidateBox,g.boundingBox,matrix);
        else candidateBox.copy(g.boundingBox).applyMatrix4(matrix);
        if(activeBox.intersectsBox(candidateBox))
          candidates.push({source,bounds:candidateBox.clone(),transform:matrix.clone()});
      }
      if(reusable)staticHits.set(source,{geometry:g,localBox:g.boundingBox.clone(),instances:source.instanceMatrix,
        version:source.instanceMatrix.version,count:source.count,world:source.matrixWorld.clone(),hits:candidates.slice(first)});
    }
  }
  function cast(a,b,blockedAt=Infinity,boom=false){
    const len=a.distanceTo(b);
    if(len<1e-5)return blockedAt;
    direction.subVectors(b,a).divideScalar(len);
    for(let reverse=0;reverse<=1;reverse++){
      if(reverse)direction.negate();
      centerRay.set(reverse?b:a,direction);centerRay.near=.003;
      for(const {source,bounds,transform} of candidates){
        if(centerRay.ray.intersectBox(bounds,hitPoint)===null)continue;
        const reach=hitPoint.distanceTo(reverse?b:a);
        const originInBox=bounds.containsPoint(reverse?b:a);
        if(!originInBox&&reach>(reverse?len:Math.min(len,blockedAt)))continue;
        centerRay.far=reverse?len:Math.min(len,blockedAt);
        let obj=source;
        if(transform){
          obj=proxy;proxy.geometry=source.geometry;proxy.material=source.material;
          proxy.matrixWorld.copy(transform);
        }
        hits.length=0;obj.raycast(centerRay,hits);
        for(const hit of hits){
          if(solidHit(hit,source,boom))blockedAt=Math.min(blockedAt,reverse?len-hit.distance:hit.distance);
        }
      }
    }
    return blockedAt;
  }
  const offsets=[[0,0],[-1,0],[1,0],[0,-1],[0,1],[-.707,-.707],[-.707,.707],[.707,-.707],[.707,.707]];
  return {
    boom(scene,a,b,right){
      query(scene,a,b,pad);
      let first=Infinity;
      // Nine finite sweeps cover the near frustum and camera sides. Reverse
      // casts protect single-sided authored planes from either direction.
      for(const [x,y] of offsets){
        from.copy(a).addScaledVector(right,x*pad);from.y+=y*pad;
        to.copy(b).addScaledVector(right,x*pad);to.y+=y*pad;
        first=cast(from,to,first,true);
        if(first<=.06)break;
      }
      return Math.min(a.distanceTo(b),Math.max(0,first-pad));
    },
    canSee(scene,a,b,ignore){
      query(scene,a,b,0,ignore);
      return cast(a,b)>=a.distanceTo(b)-.06;
    },
    clear(){owner=trafficRoot=null;trafficCount=0;index=[];candidates.length=0;previousSweep.makeEmpty();staticHits.clear();}
  };
}

export function createWalkCamera(){
  const eye=v(),forward=v(),boomForward=v(),right=v(),desired=v(),target=v(),offset=v();
  const blockers=clearance(),actors=new WeakMap();
  let frameScene=null,actor=null,distance=0,relaxing=false,shrinking=false;
  let blockedNear=false,clearFor=0,reveal=1,nearTransition=false;
  let nearReturn=false,returnLimited=false,lastArm=0;
  function resetNear(){
    blockedNear=nearTransition=nearReturn=returnLimited=false;
    clearFor=lastArm=0;reveal=1;
  }
  let havePose=false,lastX=0,lastZ=0,lastFeet=0,phase=0,pace=0,heading=0,time=0,headingSettling=false;
  let run=0,wasAir=false,liftAge=1,landAge=1,lastVertical=0,impact=0,airLead=1,stationaryLift=false;
  // This state belongs only to the anonymous visible rig. World X/Z boot
  // targets never feed backwards into the eye, controls or collision.
  const lowBoots=[-1,1].map(side=>({side,centre:v(),x:0,z:0,yaw:0,pitch:0,lift:0}));
  const ahead=v(),heel=v();
  const uprightBoots=lowBoots.map(f=>({...f,centre:v()})),uprightPlant=[null,null];
  let uprightMoving=false,uprightHeld=false,uprightWait=0,uprightAge=0,uprightResume=0,uprightView=0;
  let freeStep=null,freeLift=0,freeRelease=0,freeReleaseAge=0,freeSide=0;
  let crossingFoot=false,crossAge=0;
  function resetUpright(){
    uprightMoving=uprightHeld=false;uprightWait=uprightAge=uprightResume=0;
    freeStep=null;freeLift=freeRelease=freeReleaseAge=freeSide=0;crossingFoot=false;crossAge=0;
  }
  let lowMoving=false,lowHeld=false,lowAge=0,lowResume=0,lowView=0,lowHeading=0;
  let lowShoes=[];
  function resetLow(){
    lowMoving=lowHeld=false;lowAge=lowResume=0;
  }
  function catchLow(feet,yaw){
    for(let i=0;i<2;i++){
      const boot=lowShoes[i],f=lowBoots[i];
      boot.localToWorld(f.centre.set(0,-.09,.054));
      boot.localToWorld(ahead.set(0,-.09,.162));
      boot.localToWorld(heel.set(0,-.09,-.062));
      ahead.sub(f.centre);
      f.startYaw=Math.atan2(ahead.x,ahead.z);
      f.startPitch=-Math.atan2(ahead.y,Math.hypot(ahead.x,ahead.z));
      f.startLift=clamp(Math.min(f.centre.y,f.centre.y+ahead.y,heel.y)-feet-.003,0,.14);
    }
    lowHeld=true;lowAge=lowResume=0;lowView=yaw;lowHeading=heading;
  }
  function catchUpright(feet,yaw,levelGround=null){
    let lowest=.027,which=-1;
    for(let i=0;i<2;i++){
      const boot=lowShoes[i],f=uprightBoots[i];
      boot.localToWorld(f.centre.set(0,-.09,.054));
      boot.localToWorld(ahead.set(0,-.09,.162));
      boot.localToWorld(heel.set(0,-.09,-.062));
      const gap=Math.min(f.centre.y,ahead.y,heel.y)-feet-.003;
      f.floorGap=gap;
      if(gap>lowest||gap<-.022)continue;
      if(levelGround){
        // Query only the actual support sole near a stop. Exclude curbs,
        // stairs, holes and grades; leave all authoritative movement intact.
        const a=levelGround(f.centre.x,f.centre.z),b=levelGround(ahead.x,ahead.z),c=levelGround(heel.x,heel.z);
        if(![a,b,c].every(h=>Number.isFinite(h)&&Math.abs(feet-h)<.012))continue;
      }
      const span=Math.hypot(f.centre.x-lastX,f.centre.z-lastZ);
      if(span>.56)continue; // Let a far-reaching stride recover on its own.
      lowest=gap;which=i;
      ahead.sub(f.centre);
      f.startYaw=Math.atan2(ahead.x,ahead.z);
      f.startPitch=-Math.atan2(ahead.y,Math.hypot(ahead.x,ahead.z));
      f.startLift=clamp(gap,0,.027);
    }
    if(which<0)return;
    uprightPlant[0]=uprightPlant[1]=null;
    uprightPlant[which]=uprightBoots[which];
    freeStep=null;
    if(levelGround){
      // Restrict the low free-boot correction to a verified flat yard stop;
      // an already swinging foot and every unverified surface stay unchanged.
      const f=uprightBoots[1-which],sn=Math.sin(heading),cs=Math.cos(heading);
      const dx=f.centre.x-lastX,dz=f.centre.z-lastZ;
      const old=sn*dx+cs*dz,side=cs*dx-sn*dz,neutral=f.side*.087+.054*Math.cos(.156);
      if(f.floorGap>=-.014&&f.floorGap<=.012&&Math.abs(old-neutral)>.09){
        const from=Math.min(old,neutral)-.119,to=Math.max(old,neutral)+.119;
        const sections=Math.ceil((to-from)/.035);
        let flat=true;
        for(let i=0;i<=sections&&flat;i++){
          const d=from+(to-from)*i/sections;
          for(const lateral of [-.058,0,.058]){
            const h=levelGround(lastX+cs*(side+lateral)+sn*d,lastZ-sn*(side+lateral)+cs*d);
            if(!Number.isFinite(h)||Math.abs(feet-h)>.0025){flat=false;break;}
          }
        }
        if(flat)freeStep=f;
      }
    }
    // A stationary torso turns back toward the walking eye. Keep its old
    // footprint unless that final heading would put the support shoe across
    // the pelvis. Only that shoe needs a short lifted step back to its side.
    const shoe=uprightBoots[which],rest=Math.PI-yaw;
    const lateral=(shoe.centre.x-lastX)*Math.cos(rest)-(shoe.centre.z-lastZ)*Math.sin(rest);
    crossingFoot=!levelGround&&Math.abs(ANG(rest,heading))>.55&&shoe.side*lateral<-.025;
    crossAge=0;
    uprightHeld=true;uprightWait=uprightAge=uprightResume=0;uprightView=yaw;
  }
  // A successful A2 threshold swaps coordinate systems, not the chosen camera.
  // Continue only an ordinary visible avatar and an already-recovering arm; never carry
  // blocker geometry, near-eye state, foot position or the original scene.
  let strideScene=null,walkingStride=false;
  function carryStride(from,to,yaw){
    strideScene=frameScene===from&&walkingStride&&actor?.root.visible&&!nearReturn&&
      Math.abs(ANG(Math.PI-yaw,heading))<.13?to:null;
  }
  let recoveryScene=null,recoveryLength=null,portalHeading=0;
  function carryRecovery(from,to){
    recoveryScene=frameScene===from&&havePose&&actor?.root.visible&&!nearReturn?to:null;
    if(recoveryScene){
      recoveryLength=relaxing&&lastArm===distance?distance:null;
      // A2 and the yard share world axes. Keep only the drawn body heading,
      // never the last coordinates, gait phase, foot targets or collision state.
      portalHeading=heading;
    }
  }
  const forgetStride=()=>{strideScene=null;walkingStride=false;};
  const forgetRecovery=()=>{recoveryScene=null;forgetStride();};
  function inactive(){
    forgetRecovery();
    if(!frameScene)return;
    if(actor)actor.root.visible=false;
    actor=null;frameScene=null;havePose=relaxing=shrinking=headingSettling=false;resetLow();resetNear();resetUpright();
    blockers.clear();
  }
  function apply(scene,camera,pose,{feet,floor=feet,crouch=0,air=false,vertical=0,sprint=false,forwardStride=false,walkSpeed=2.5,runSpeed=4.05,
      blueHour=false,dt=0,reduced=false,renderFooting=null,plantStops=false,renderYardGround=null}){
    const [x,,z,yaw,pitch]=pose;
    const carried=frameScene!==scene&&recoveryScene===scene;
    const prior=carried?recoveryLength:null,priorHeading=carried?portalHeading:null;
    // The verified landing still owns its real feet and camera. Only the
    // visual cycle survives for the first paint of an unchanged forward walk.
    let carry=frameScene!==scene&&strideScene===scene&&forwardStride&&!reduced&&!air&&crouch===0;
    recoveryScene=strideScene=null;
    if(frameScene!==scene){
      if(actor)actor.root.visible=false;
      frameScene=scene;actor=actors.get(scene)??createWalkAvatar(scene);actors.set(scene,actor);
      lowShoes=lowBoots.map(f=>actor.root.getObjectByName('boot'+f.side));resetLow();resetNear();resetUpright();
      havePose=relaxing=shrinking=false;if(!carry)phase=pace=run=0;
      wasAir=false;liftAge=landAge=1;lastVertical=impact=0;airLead=1;stationaryLift=false;
    }
    // Copy the actual eye after the normal camera sets stance/jump. F actions
    // continue reading the authoritative view and do not use this boom.
    eye.copy(camera.position);
    const planar=clamp(pitch,-.43,.59);
    right.set(Math.cos(yaw),0,Math.sin(yaw));
    forward.set(Math.sin(yaw)*Math.cos(pitch),Math.sin(pitch),-Math.cos(yaw)*Math.cos(pitch));
    boomForward.set(Math.sin(yaw)*Math.cos(planar),Math.sin(planar),-Math.cos(yaw)*Math.cos(planar));
    const arm=camera.aspect<1?3.15:3.45;
    desired.copy(eye).addScaledVector(boomForward,-arm).addScaledVector(right,camera.aspect<1?.56:.78);
    desired.y+=.58+.15*crouch;
    scene.updateMatrixWorld(true);
    const allowed=blockers.boom(scene,eye,desired,right);
    if(prior!==null)distance=prior;
    if((!havePose&&prior===null)||reduced||allowed<distance)distance=allowed;
    else distance+=(allowed-distance)*(1-Math.exp(-Math.min(dt,.083)*12));
    relaxing=!reduced&&allowed-distance>.015;
    if(!relaxing)distance=allowed;
    shrinking=allowed<eye.distanceTo(desired)-.06;
    // Only remap the already-cleared segment towards the eye. A new hard
    // obstruction still wins this frame, even during the shoulder reveal.
    const clipDt=Math.min(dt,.083);
    if(reduced)resetNear();
    else if(allowed<minimum){blockedNear=nearReturn=true;clearFor=reveal=0;}
    else if(blockedNear){
      clearFor=distance>=.82?clearFor+clipDt:0;
      if(clearFor>=.049)blockedNear=false;
    }
    if(!blockedNear)reveal=Math.min(1,reveal+clipDt/.092);
    const nominalArm=reduced?(distance>=minimum?distance:0):blockedNear?0:
      distance*smoothstep(distance,.78,1.46)*smoothstep(reveal,0,1);
    // No easing through an obstruction: nominal clearance can always pull
    // the camera in this frame. Only limit outward distance after eye fallback.
    const safeArm=nearReturn?Math.min(nominalArm,lastArm+NEAR_RETURN_RATE*clipDt):nominalArm;
    returnLimited=nearReturn&&safeArm<nominalArm;
    if(nearReturn&&!blockedNear&&reveal===1&&!relaxing&&!returnLimited)nearReturn=false;
    lastArm=safeArm;
    const showModel=safeArm>=minimum;
    if(carry&&!showModel){carry=false;phase=pace=run=0;}
    nearTransition=safeArm>.004&&!showModel;
    const traveled=havePose?Math.hypot(x-lastX,z-lastZ):0;
    const stride=traveled>.0015&&traveled<1.1?traveled:0;
    const speed=dt>.001?stride/dt:0, tick=clamp(dt,0,.083);
    if(!havePose||!actor.root.visible||distance<minimum||traveled>1.1||air||reduced)resetLow();
    else if(tick>.001){
      if(stride){
        lowMoving=crouch>.83;
        if(lowHeld)lowResume+=stride;
      }else if(lowMoving&&crouch>.83){
        // Last rendered ankles are real world positions. One loaded boot
        // stays put while the other comes down, not two feet sliding home.
        catchLow(lastFeet,yaw);lowMoving=false;
      }
    }
    // Visual-only stop on flat workshop ground. Hold one actual support
    // shoe, not two sliding feet or an airborne running stride. Let the
    // other leg continue easing to its resting stance.
    const flatStop=(plantStops||typeof renderYardGround==='function')&&havePose&&actor.root.visible&&showModel&&!air&&!reduced&&
      crouch<.075&&Math.abs(feet-floor)<.012&&Math.abs(feet-lastFeet)<.008&&traveled<=1.1;
    if(!flatStop)resetUpright();
    else if(tick>.001){
      if(stride){
        uprightMoving=true;uprightWait=0;
        if(uprightHeld)uprightResume+=stride;
      }else{
        if(uprightMoving){uprightMoving=false;uprightHeld=false;uprightWait=.154;}
        if(uprightWait>0){
          uprightWait=Math.max(0,uprightWait-tick);
          catchUpright(lastFeet,yaw,plantStops?null:renderYardGround);
        }
      }
    }
    // Release during a real turn early enough to move the leg clear of
    // the other boot; a small shoulder look can still hold the support.
    const uprightTurn=uprightHeld?Math.abs(ANG(yaw,uprightView)):0;
    const replant=uprightHeld&&crossingFoot;
    if(replant)crossAge+=tick;
    if(replant&&crossAge>=.255){
      crossingFoot=false;
      // The new sole has landed. Hold that actually painted footprint during
      // the last degrees of torso rotation, not the old crossed footprint.
      const i=uprightPlant[0]?0:1,f=uprightPlant[i],shoe=lowShoes[i];
      if(stride||uprightResume||uprightTurn>.12||!f)uprightHeld=false;
      else{
        shoe.localToWorld(f.centre.set(0,-.09,.054));
        shoe.localToWorld(ahead.set(0,-.09,.162));shoe.localToWorld(heel.set(0,-.09,-.062));
        const gap=Math.min(f.centre.y,ahead.y,heel.y)-feet-.003;
        if(!Number.isFinite(gap)||gap<-.012||gap>.010)uprightHeld=false;
        else{
          ahead.sub(f.centre);f.startYaw=Math.atan2(ahead.x,ahead.z);
          f.startPitch=-Math.atan2(ahead.y,Math.hypot(ahead.x,ahead.z));
          f.startLift=Math.max(0,gap);uprightAge=0;
        }
      }
    }
    const pivotWeight=replant&&crossingFoot?1-smoothstep(crossAge,.04,.255):1;
    if(uprightHeld&&(uprightResume>=.19||uprightTurn>=.46))uprightHeld=false;
    const uprightPin=uprightHeld?(1-smoothstep(uprightResume,0,.19))*
      (1-smoothstep(uprightTurn,.12,.46))*pivotWeight:0;
    const turn=lowHeld?Math.abs(ANG(yaw,lowView)):0;
    if(lowHeld&&(lowResume>=.16||turn>=.96))lowHeld=false;
    const pin=lowHeld?(1-smoothstep(lowResume,0,.16))*
      (1-smoothstep(turn,.62,.96)):0;
    if(!havePose||traveled>1.1){
      const rest=Math.PI-yaw;
      heading=!havePose&&showModel&&priorHeading!==null&&Math.abs(ANG(rest,priorHeading))>.012?priorHeading:rest;
    }
    else{
      const direction=stride?Math.atan2(x-lastX,z-lastZ):Math.PI-yaw;
      // If reversing, release the old footprint before the pelvis passes
      // across it; the new direction still comes only from real travel.
      const crossing=stride&&pin>0&&Math.abs(ANG(direction,lowHeading))>Math.PI/3;
      const turnRate=stride?18:11;
      const next=crossing?heading:heading+ANG(direction,heading)*(reduced?1:1-Math.exp(-dt*turnRate));
      // Stop travelling without swivelling the whole body towards the
      // camera. Head/torso can read the observer's smaller look changes.
      heading=stride?next:next+ANG(lowHeading,next)*pin;
    }
    // A quick mouse/touch release can leave the only paint before the
    // damped visible torso has turned. Finish the existing in-place turn,
    // but do not chase a different facing while the low stance is pinned.
    headingSettling=showModel&&!stride&&!pin&&!reduced&&Math.abs(ANG(Math.PI-yaw,heading))>.012;
    lowAge=Math.min(.155,lowAge+tick);
    if(pin){
      const c=Math.cos(heading),s=Math.sin(heading),settle=1-smoothstep(lowAge,0,.155);
      for(const f of lowBoots){
        const dx=f.centre.x-x,dz=f.centre.z-z;
        f.x=c*dx-s*dz;f.z=s*dx+c*dz;
        f.yaw=ANG(f.startYaw,heading);f.pitch=f.startPitch*settle;f.lift=f.startLift*settle;
      }
    }
    if(uprightPin){
      const c=Math.cos(heading),s=Math.sin(heading);
      uprightAge=Math.min(.155,uprightAge+tick);
      const settle=1-smoothstep(uprightAge,0,.155);
      for(const f of uprightPlant)if(f){
        const dx=f.centre.x-x,dz=f.centre.z-z;
        f.x=c*dx-s*dz;f.z=s*dx+c*dz;
        f.yaw=ANG(f.startYaw,heading);f.pitch=f.startPitch*settle;f.lift=f.startLift*settle+
          (replant?.074*Math.sin(Math.PI*smoothstep(crossAge,.018,.245)):0);
      }
    }
    // Sprint is selected by intent, but gait needs real displacement. A
    // held Shift against the wall cannot drive the avatar in place.
    const runGoal=sprint&&!air&&!reduced&&crouch<.1?
      smoothstep(speed,walkSpeed*1.035,runSpeed*.92):0;
    if(!carry)run+=(runGoal-run)*(reduced?1:1-Math.exp(-tick*(runGoal>run?13:18)));
    if(run<.008)run=0;
    const runCycle=clamp(.55*runSpeed,2.10,2.62),walkCycle=1.20-.54*crouch;
    const cycleDistance=walkCycle+(runCycle-walkCycle)*run;
    if(!air&&!reduced)phase=(phase+stride/cycleDistance)%1;
    const height=Math.max(0,feet-floor);
    const resetFlight=!havePose||traveled>1.1;
    if(!reduced&&!resetFlight){
      if(air&&!wasAir){
        liftAge=0;landAge=1;impact=0;
        stationaryLift=speed<.12; // Accepted root travel; do not infer it from held keys.
        airLead=(phase%1)<.5?1:-1; // One foot leads; do not swap while airborne.
      }
      if(!air&&wasAir){
        landAge=0;
        impact=.55+.45*smoothstep(-lastVertical,1.05,3.30);
      }
    }else{liftAge=landAge=1;impact=0;}
    wasAir=air;lastVertical=vertical;
    liftAge=Math.min(1,liftAge+tick);landAge=Math.min(1,landAge+tick);
    // Height-gated pose blends back to planted soles before the capsule
    // makes contact, even on a short jump that grazes a low ceiling.
    const flight=air?(reduced?1:smoothstep(height,0,.19)):0;
    const reach=air&&!reduced?flight*smoothstep(-vertical,.18,2.9):0;
    const tuck=air&&!reduced?flight*smoothstep(liftAge,.055,.19)*(1-.82*smoothstep(-vertical,.40,2.7)):0;
    const gather=air&&!reduced?flight*(1-smoothstep(liftAge,.022,.156)):0;
    const catchWeight=air?0:impact*smoothstep(landAge,0,.056)*(1-smoothstep(landAge,.056,LAND_SETTLE));
    const goal=(air||reduced)?0:clamp(speed/(2.09-1.03*crouch),0,1);
    if(!carry)pace+=(goal-pace)*(reduced?1:1-Math.exp(-tick*20));
    if(pace<.01)pace=0;
    time+=reduced?0:dt;
    walkingStride=forwardStride&&showModel&&!reduced&&!air&&crouch===0&&stride>.008&&pace>.30&&
      !pin&&!uprightPin&&!nearReturn&&landAge>=LAND_SETTLE&&Math.abs(ANG(Math.PI-yaw,heading))<.13;
    lastX=x;lastZ=z;lastFeet=feet;havePose=true;
    actor.root.position.set(x,feet+.003,z);
    actor.root.rotation.y=heading%PI2;
    actor.root.visible=showModel;
    if(actor.root.visible){
      const chooseStep=freeStep&&uprightPin>.97&&!stride&&uprightAge<.155;
      let stopSwing=null;
      if(chooseStep){
        freeSide=freeStep.side;
        freeLift=.039*smoothstep(uprightAge,0,.026)*(1-smoothstep(uprightAge,.085,.155));
        freeRelease=freeReleaseAge=0;
        stopSwing={side:freeSide,z:Math.sin(heading)*(freeStep.centre.x-x)+Math.cos(heading)*(freeStep.centre.z-z),
          hold:.31*(1-smoothstep(uprightAge,.017,.126)),lift:freeLift};
      }else{
        // Accepted movement is immediate. Only finish lowering the shoe as its
        // swing resumes; never carry the stationary horizontal target forward.
        if(freeLift){freeRelease=freeLift;freeReleaseAge=0;freeLift=0;}
        if(freeRelease&&!air&&!reduced){
          const lift=freeRelease*(1-smoothstep(freeReleaseAge,0,.080));
          if(lift>.00005)stopSwing={side:freeSide,z:0,hold:0,lift};
          else freeRelease=0;
          freeReleaseAge+=tick;
        }
      }
      actor.pose(time,phase,pace,-1,null,{crouch,air,blueHour,run:run*(1-flight),runCycle,gather,catchWeight,stopSwing,
        flight,tuck,reach,airLead,stationaryLift,lift:height,look:ANG(Math.PI-yaw,heading),pitch,
        lowBoots:pin?lowBoots:uprightPin?uprightPlant:null,lowWeight:pin||uprightPin,renderFooting,floor});
    }
    if(safeArm>.004){
      camera.position.copy(eye).addScaledVector(offset.subVectors(desired,eye).normalize(),safeArm);
      // Compose with the walking eye's forward look, not a separately
      // orbiting yaw. F/pointer actions still read the original eye.
      target.copy(eye).addScaledVector(forward,7.5);
      // Give the third-person silhouette space below its boots. Keep the
      // authored look direction on steep tilts or when the boom is short.
      // This is a view offset only: camera clearance and F use the old eye.
      if(showModel)target.y-=.51*smoothstep(safeArm,2.30,3.08)*
        (1-smoothstep(Math.abs(pitch),.12,.40));
      camera.lookAt(target);
    }
    return actor.root.visible;
  }
  return {
    apply,inactive,carryStride,forgetStride,carryRecovery,forgetRecovery,canSee:(scene,point,ignore)=>blockers.canSee(scene,eye,point,ignore),
    canSeeFrom(scene,from,point){
      try{return blockers.canSee(scene,from,point,null);}
      finally{if(!frameScene)blockers.clear();} // A first-person sight check owns no scene.
    },
    get animating(){return !!actor&&(relaxing||returnLimited||headingSettling||pace>0||run>0||freeRelease>0||landAge<LAND_SETTLE||lowHeld&&lowAge<.155||
      (blockedNear?distance>=.82:reveal<1)||uprightHeld&&(uprightAge<.155||crossingFoot&&crossAge<.255));},
    get nearTransition(){return nearTransition;},
    get clearance(){return distance;},
    get shortened(){return shrinking;}
  };
}
