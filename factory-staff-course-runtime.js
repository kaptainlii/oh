// Optional R3 lesson; loaded only from the dedicated authorized scene.
import {a1StaffDoorState,a1CourseSupport} from './factory-a1-course-door.js';
import {b1StaffDoorState,b1CourseSupport,addB1CourseStaticFacade} from './factory-b1-course-entry.js';
import {makeStaffCourseSession,staffCourseDoor,makeStaffPhysicalFirstHit} from './factory-staff-course-session.js';
import {mountStaffCoursePrompt} from './factory-staff-course-prompt.js';

export {mountStaffCoursePrompt};
const eyeOffset=1.655;
const valid=q=>q?.d&&q.handle;
const asInside=realm=>realm==='hall';
const hinge=d=>d.wallZ+d.hingeT;
const empty=[];
const aimDirection=(a,p)=>[Math.sin(a)*Math.cos(p),Math.sin(p),-Math.cos(a)*Math.cos(p)];
function hideForPick(o){
 // Visual facings overlay the original solid doorway, which owns picking.
 if(o.geometry?.userData?.a3FrameLinerOnly===true||o.geometry?.userData?.staffCladdingOnly===true)return true;
 // Engine contact sprites and planar texture overlays only. Do not remove
 // clear glazed surfaces/doors from the ray. Room paint is not an obstacle
 // to prompts because this ray approaches at eye height.
 return o.material?.isMeshBasicMaterial&&o.material.transparent&&
   (o.geometry?.type==='PlaneGeometry'||o.material.depthWrite===false);
}
export function createStaffRuntime(T,halls,{allowed,schedule,b2Model=null,a3Model=null}={}){
 // Optional hall assets are injected by the permission-checked course view.
 const enabled=code=>allowed?.(code)===true&&(code!=='B2'||b2Model?.spec?.code==='B2')&&
   (code!=='A3'||a3Model?.spec?.code==='A3');
 const styleFor=code=>({A1:a1CourseSupport,B1:b1CourseSupport,B2:b2Model?.support,A3:a3Model?.support})[code];
 const doorFor=code=>({A1:a1StaffDoorState,B1:b1StaffDoorState,B2:b2Model?.door,A3:a3Model?.door})[code];
 const session=makeStaffCourseSession({allowed:enabled,draw:schedule});
 let bindings=[];
 const trimmed=new WeakMap();
 function configure(hall){
  if(hall){
   const spec=staffCourseDoor(hall),on=!!spec&&enabled(hall.code);
   return on?({A1:{a1TeachingPortal:true},B1:{b1TeachingPortal:true},B2:{b2TeachingPortal:b2Model},A3:{a3TeachingPortal:a3Model}})[hall.code]:{};
  }
  return {a1TeachingPortal:enabled('A1'),
    b1TeachingFacade:enabled('B1')?addB1CourseStaticFacade:null,b2TeachingPortal:enabled('B2')?b2Model:null,
    a3TeachingPortal:enabled('A3')?a3Model:null};
 }
 function nearFacade(buildHalls,api,hall){
  const d=staffCourseDoor(hall);if(!d||!enabled(hall.code))return false;
  const u=d.localX,z=d.wallZ,side=d.code==='A1',b2=d.code==='B2',a3=d.code==='A3';
  // Exact originals from the same builder, in hall-local space, scoped to
  // apron, physical entrance and its human-scale protective canopy. The
  // authored B1 static file has no door leaves, which are added separately.
  const retainedSkin=side?'#304352':a3?'#40504a':b2?'#443f39':null;
  let staffFacing=null;
  const subset={...api,
    shade:()=>{},
    shape(g,x,y,z0,...args){
      if(g?.name?.startsWith('B1_Course_Fixed_')){
        // The old B1 facade batches the full 55m side. Replay only original
        // triangles intersecting the same staff vestibule, not its distant
        // loading and clerestory modules; positions and normals stay exact.
        if(!trimmed.has(g)){
          const i=g.index,p=g.attributes.position,res=[];
          for(let k=0;k<i.count;k+=3){
            const a=i.getX(k),b=i.getX(k+1),c=i.getX(k+2);
            const lo=Math.min(p.getX(a),p.getX(b),p.getX(c)),hi=Math.max(p.getX(a),p.getX(b),p.getX(c));
            if(lo<=u+4.1&&hi>=u-4.1)res.push(a,b,c);
          }
          const near=g.clone();near.setIndex(res);trimmed.set(g,near);
        }
        const near=trimmed.get(g);
        if(near.index.count)api.shape(near,x,y,z0,...args);
        return;
      }
      if(g?.userData?.walkSupport||g?.name?.startsWith('A1 course entry / ')||
         g?.name?.startsWith('A1 portal / ')||g?.name?.startsWith('B1 / Course entry vestibule / ')||
         (b2&&g?.name?.startsWith('B2 course entry / '))||
         (a3&&g?.name?.startsWith('A3 course entry / ')))
        api.shape(g,x,y,z0,...args);
    },
    box(x,y,q,w,h,l,...args){
      // The three full-height exterior cladding pieces beside/above the
      // verified A1/A3/B2 aperture also remain in view from the shoulder crossing.
      // Replay authored instances only; the underlying wall still owns picks
      // and physical collision, just like the other A3 frame facings.
      if(retainedSkin&&args[0]===retainedSkin&&Math.abs(q-z-.225)<1e-7&&l===.53&&
         Math.abs(x-u)+w/2<4&&h>5.80&&w<3&&y>0){
        if(!staffFacing){
          staffFacing=new T.BoxGeometry();staffFacing.name=hall.code+' course entry / retained exterior cladding';
          staffFacing.userData.doorFinishOnly=true;
          if(a3)staffFacing.userData.a3FrameLinerOnly=true;else staffFacing.userData.staffCladdingOnly=true;
        }
        api.shape(staffFacing,x,y,q,w,h,l,...args);return;
      }
      if(Math.abs(x-u)>4.45||q<z-1.05||q>z+3.10||w>8.01||h>5.80||l>6.0||y>4.75||y<-.01)return;
      // The original y=.14 exterior plinth is not an indoor floor. Keep
      // exact step blocks and material jambs, not the surrounding wall base.
      if(y===.07&&h===.14&&w>4.6)return;
      api.box(x,y,q,w,h,l,...args);
    },
    cyl(x,y,q,r,h,...args){
      if(Math.abs(x-u)<4.15&&q>=z-.72&&q<=z+3.10&&r<.25&&y<4.0)api.cyl(x,y,q,r,h,...args);
    },
    beam(x,y,q,X,Y,Z,...args){
      if(Math.max(Math.abs(x-u),Math.abs(X-u))<4.55&&Math.min(q,Z)>z-1.05&&Math.max(q,Z)<z+3.10&&y<5&&Y<5)
        api.beam(x,y,q,X,Y,Z,...args);
    },
    sign(x,y,q,w,h,...args){
      if(Math.abs(x-u)<3.74&&q>z-.70&&q<z+1.10&&y>1.31&&y<3.21)api.sign(x,y,q,w,h,...args);
    },
  };
  buildHalls(subset,[{...hall,x:0,z:0}],side?{a1TeachingPortal:true}:b2?{b2TeachingPortal:b2Model}:a3?{a3TeachingPortal:a3Model}:{b1TeachingFacade:addB1CourseStaticFacade});
  // Minor exterior continuation on the same layout as buildYard, below the
  // identical stage apron shell. Interior original A1/B1 room remains y=0.
  if(b2){
    // B2's authored ramp meets the authentic yard build at t=2.50. This
    // zero-height underlay stops at the same physical/visual composition seam;
    // do not double-paint the existing B2 pedestrian stripe or bollards.
    api.box(u,-.105,z+1.25,9.8,.210,2.50,'cement');
    return true;
  }
  api.box(u,-.105,z+1.75,9.8,.210,3.50,'cement');
  if(a3)return true; // A3 keeps the two original step slabs, no duplicate A1/B1 bollards.
  api.box(u,.026,z+2.90,1.65,.012,.80,'walk');
  for(const s of [-1,1]){
    const x=u+s*1.12;
    api.cyl(x,.486,z+2.79,.084,.972,'#d7a33c');
    api.cyl(x,.066,z+2.79,.142,.132,'#485961');
    for(const y of [.49,.78])api.cyl(x,y,z+2.79,.088,.085,'#20272e');
  }
  return true;
 }
 function buildBindings(scene,hall){
  const entries=[];
  for(const h of hall?[hall]:halls){
   const d=staffCourseDoor(h);if(!d||!enabled(d.code))continue;
   const space=hall?'hall':'yard',door=doorFor(h.code)(T,h,{world:!hall});
   door.group.traverse(o=>{if(o.isMesh)o.userData.ohAnimatedDoor=true;});
   scene.add(door.group);scene.updateMatrixWorld(true);
   const handle=session.bind(h,space,door);if(!handle){scene.remove(door.group);throw Error('Invalid course door pose '+d.code);}
   const pos=[d.localX+(hall?0:h.x),hinge(d)+(hall?0:h.z)];
   // Prefilter exact nearby opaque components by real transformed bounds,
   // then ray the first physical hit. Arbitrary loading bay meshes never
   // become an action target even if within sight.
   const meshes=[],halfBox=new T.Box3(new T.Vector3(pos[0]-2.7,.67,pos[1]-2.8),new T.Vector3(pos[0]+2.7,2.53,pos[1]+2.41));
   const b=new T.Box3();
   scene.traverse(o=>{
     if(!o.isMesh||o.name==='outer-sky-dome'||hideForPick(o)||!o.geometry?.attributes?.position||
      (o.material?.transparent&&o.geometry.type==='PlaneGeometry'&&o.material.depthWrite===false))return;
     if(b.setFromObject(o).intersectsBox(halfBox))meshes.push(o);
   });
   const pick=makeStaffPhysicalFirstHit(T,()=>meshes,{ignore:hideForPick,localBox:halfBox});
   entries.push({d,handle,door,hall:h,realm:space,pos,pick});
  }
  return entries;
 }
 function assign(next){bindings=next??[];}
 function forget(entries){for(const a of entries??[])session.unbind(a.handle);}
 function active(hall,ground,view){
  if(!ground&&!hall||!view)return null;
  const zone=hall?'hall':'yard';
  let a=null,min=3.75;
  for(const b of bindings){
   if(b.realm!==zone||hall&&b.d.code!==hall.code)continue;
   const dist=Math.hypot(b.pos[0]-view[0],b.pos[1]-view[2]);
   if(dist<min){min=dist;a=b;}
  }
  return a;
 }
 function context(handle,view,crew){
  const a=bindings.find(e=>e.handle===handle);if(!a||!view)return null;
  const floor=view[1]-eyeOffset;
  return {eye:view.slice(0,3),forward:aimDirection(view[3],view[4]),firstHit:a.pick,
    playerBody:{x:view[0],z:view[2],r:.28,low:floor+.07,high:floor+1.94},
    queryNearbyBodies:()=>crew?.()??empty};
 }
 function update(view,crew,now,reduceMotion){
  let moving=false;
  // Once accepted, a door keeps its normal swept-body checks even if the
  // walker leaves the prompt's interaction range in this same scene.
  for(const entry of bindings){
   const current=session.snapshot(entry.d.code);
   if(!current||!['opening','closing'].includes(current.phase))continue;
   const c=context(entry.handle,view,crew);if(!c)continue;
   session.advance(entry.handle,now,{...c,reduceMotion});
   moving=true;
  }
  return moving;
 }
 function extraSupport(hall){
  const d=staffCourseDoor(hall);if(!d||!enabled(d.code))return empty;
  return [[d.localX-.69,d.localX+.69,d.wallZ-.80,d.wallZ+1.25]];
 }
 function floor(hall,x,z){
  const d=staffCourseDoor(hall);
  return d&&enabled(d.code)?(styleFor(d.code)(x,z)??0):0;
 }
 function dynamics(add=empty){return [...add,...bindings.flatMap(a=>session.dynamic(a.handle)??empty)];}
 function yardBuildOptions(entries=bindings){
  return {ignoreCollider:o=>o.userData?.ohAnimatedDoor===true,dynamicLeaves:(x,z)=>entries.flatMap(item=>
    Math.abs(item.pos[0]-x)<2.6&&Math.abs(item.pos[1]-z)<2.9?session.dynamic(item.handle)??empty:empty)};
 }
 function sweepBusy(entry,before,after){
  if(!valid(entry)||!before||!after)return false;
  const st=session.snapshot(entry.d.code);
  if(st?.phase!=='opening'&&st?.phase!=='closing')return false;
  const x=entry.pos[0],z=entry.pos[1],spanV=[z-1.42,z+.20],spanH=[x-1.48,x+1.48];
  const toRect=p=>Math.hypot(p[0]-Math.min(spanH[1],Math.max(spanH[0],p[0])), p[2]-Math.min(spanV[1],Math.max(spanV[0],p[2])));
  const a=toRect(before),b=toRect(after);
  // During authored hinge sweeps keep moving viewers out of the swept body
  // envelope. An actor already inside may retreat, never be teleported.
  return b<=.316&&b<a-1e-6;
 }
 function seam(entry,before,after){
  if(!valid(entry))return null;
  return session.crossing(entry.handle,{before,after,sceneSide:entry.realm,movementAccepted:true});
 }
 function arrival(request,beforePose,priorProbe,nextProbe,entries){
  const a=entries.find(e=>e.d.id===request.id);if(!a)return null;
  return session.arrival(request,a.handle,{probeSource:priorProbe,probeDestination:nextProbe,eyeOffset});
 }
 function physicalAlive(hall,view,code){return bindings.some(b=>b.d.code===code)&&!!(hall||view);}
 return {session,configure,nearFacade,buildBindings,assign,forget,active,context,update,
  extraSupport,floor,dynamics,yardBuildOptions,sweepBusy,seam,arrival,physicalAlive,get bindings(){return bindings;},dispose(){session.dispose();bindings=[];}};
}
