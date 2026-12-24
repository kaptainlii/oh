/*
 * Local first-person occupancy for modeled crew only. The player receives
 * steering constraints, never a force; the authored crew paths and physics
 * remain unchanged. Coordinates are metres in the scene's Y-up frame.
 */
const EPS=1e-8, CONTACT=.0012;
export const WALKING_BODY=Object.freeze({radius:.265,eye:1.68,top:1.78,bottom:.12});
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
const number=Number.isFinite;
function interval(o,low,high){
  return (!number(o.low)||o.low<high)&&(!number(o.high)||o.high>low);
}
// Allocated once per scene; take snapshots once at the current pose time.
// Do not include transparent effects, screen gestures, static carts or doors.
export function snapshotCrewCapsules(T,actors){
  const specs=actors.filter(a=>a?.root?.isObject3D||a?.isObject3D).map(a=>({
    root:a.root||a,p:new T.Vector3(),scale:new T.Vector3(),source:a.id||a.name||'crew',
  }));
  const active=[], existing=specs.map(s=>({x:0,z:0,r:0,low:0,high:0,source:s.source}));
  return ()=>{
    active.length=0;
    for(let i=0;i<specs.length;i++){
      const {root,p,scale}=specs[i];
      if(!root.visible)continue;
      root.getWorldPosition(p);root.getWorldScale(scale);
      if(![p.x,p.y,p.z,scale.x,scale.y,scale.z].every(number))continue;
      // Fit core torso/hip envelope of the actual model. Carried tablets and
      // momentary elbows aren't invisible solid walls.
      const actor=existing[i];
      actor.x=p.x;actor.z=p.z;
      actor.r=clamp(.27*Math.max(Math.abs(scale.x),Math.abs(scale.z)),.225,.325);
      actor.low=p.y+.065;actor.high=p.y+1.79*Math.abs(scale.y);
      active.push(actor);
    }
    return active;
  };
}
function circleHit(x,z,dx,dz,o,r){
  const X=x-o.x,Z=z-o.z,radius=o.r+r;
  const A=dx*dx+dz*dz,B=X*dx+Z*dz,C=X*X+Z*Z-radius*radius;
  if(A<EPS)return null;
  if(C<=EPS){
    // The actor can move over a stopped player. Let that player escape
    // naturally instead of teleporting them or ratcheting them into a wall.
    if(B>=-EPS||X*X+Z*Z<EPS)return null;
    const length=Math.hypot(X,Z);
    return {t:0,nx:X/length,nz:Z/length,source:o.source};
  }
  if(B>=0)return null;
  const D=B*B-A*C;
  if(D<=EPS)return null;
  const t=(-B-Math.sqrt(D))/A;
  if(t<0||t>=1)return null;
  const nx=X+dx*t,nz=Z+dz*t,len=Math.hypot(nx,nz);
  return len<EPS?null:{t,nx:nx/len,nz:nz/len,source:o.source};
}
function earliest(x,z,dx,dz,circles,r,low,high){
  let out=null;
  for(const o of circles){
    if(!number(o.x)||!number(o.z)||!number(o.r)||o.r<=0||!interval(o,low,high))continue;
    const h=circleHit(x,z,dx,dz,o,r);
    if(h&&(!out||h.t<out.t))out=h;
  }
  return out;
}
export function clipCrowdMotion(x,z,dx,dz,circles,{floor=0,radius=WALKING_BODY.radius,slide=true}={}){
  const length=Math.hypot(dx,dz);
  if(![x,z,dx,dz,length].every(number)||length<EPS)return {x,z,dx:0,dz:0,hit:null};
  const low=floor+WALKING_BODY.bottom,high=floor+WALKING_BODY.top;
  const hit=earliest(x,z,dx,dz,circles,radius,low,high);
  if(!hit)return {x:x+dx,z:z+dz,dx,dz,hit:null};
  const to=Math.max(0,hit.t-CONTACT/length);
  const firstX=dx*to,firstZ=dz*to;
  if(!slide)return {x:x+firstX,z:z+firstZ,dx:firstX,dz:firstZ,hit:hit.source};
  const restX=dx*(1-to),restZ=dz*(1-to);
  const into=Math.min(0,restX*hit.nx+restZ*hit.nz);
  let nextX=restX-into*hit.nx,nextZ=restZ-into*hit.nz;
  // Verify the tiny tangent segment against every other actor; no force
  // and no sideways wiggle near a second touching person or a fence.
  const sl=earliest(x+firstX,z+firstZ,nextX,nextZ,circles,radius,low,high);
  if(sl){
    const u=Math.max(0,sl.t-CONTACT/Math.max(CONTACT,Math.hypot(nextX,nextZ)));
    nextX*=u;nextZ*=u;
  }
  return {x:x+firstX+nextX,z:z+firstZ+nextZ,dx:firstX+nextX,dz:firstZ+nextZ,hit:hit.source};
}
