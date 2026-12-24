/*
 * Outdoor first-person collision derived once from actual scene meshes.
 * Three Y-up metres, X/Z travel. This is simulation artwork, not site survey.
 * Independent of the existing orbit, HUD, room loader and navigation input.
 */
export const PARK_WALK=Object.freeze({
  minX:-94.78,maxX:94.78,minZ:-63.20,maxZ:87.83,
  radius:.275, eye:1.655, height:1.76, stepUp:.175, stepDown:.28,
  minFloor:-.43,maxFloor:.29,cell:3.7,
});
const EPS=.000001;
const clamp=(n,l,h)=>Math.max(l,Math.min(h,n));
const add=(m,k,t)=>{let list=m.get(k);if(!list)m.set(k,list=[]);list.push(t);};

function spatialIndex(b){
  const {minX,maxX,minZ,maxZ,cell}=b;
  const N=Math.ceil((maxX-minX)/cell)+2,nz=Math.ceil((maxZ-minZ)/cell)+2;
  const X=x=>clamp(Math.floor((x-minX)/cell)+1,0,N-1);
  const Z=z=>clamp(Math.floor((z-minZ)/cell)+1,0,nz-1);
  const key=(i,j)=>i+N*j;
  const support=new Map(), walls=new Map();
  const fill=(map,x1,z1,x2,z2,r)=>{
    const xa=X(x1),xb=X(x2),za=Z(z1),zb=Z(z2);
    for(let j=za;j<=zb;j++)for(let i=xa;i<=xb;i++)add(map,key(i,j),r);
  };
  const insert=r=>{
    const [x1,z1,x2,z2,y1,y2,up]=r;
    if(up&&y1<=b.maxFloor&&y2>=b.minFloor)
      fill(support,x1-EPS,z1-EPS,x2+EPS,z2+EPS,r);
    if(y2>b.minFloor+b.stepUp&&y1<b.maxFloor+b.height)
      fill(walls,x1-b.radius-EPS,z1-b.radius-EPS,x2+b.radius+EPS,z2+b.radius+EPS,r);
  };
  return {support,walls,keyAt:(x,z)=>key(X(x),Z(z)),insert};
}
function surfaceVisible(object){
  for(let p=object;p;p=p.parent)if(!p.visible||p.userData?.staffInteriorRenderOnly)return false;
  const id=`${object.name} ${object.geometry?.name}`;
  if(/\bsky\b|camphor shoots|foliage|shadow|weathering|haze|contact ao|crew tag/i.test(id))return false;
  const mats=Array.isArray(object.material)?object.material:[object.material];
  return mats.some(m=>m&&m.visible!==false&&!m.isShaderMaterial&&
    (!m.transparent || /glaz|\bglass\b|transparent pane/i.test(id+' '+m.name)));
}
function collect(T,scene,b,index,ignoreCollider){
  const w=new T.Matrix4(),local=new T.Matrix4(),bounds=new T.Box3();
  const A=new T.Vector3(),B=new T.Vector3(),C=new T.Vector3();
  let meshes=0,instances=0,tris=0;
  scene.updateMatrixWorld(true);
  scene.traverse(o=>{
    const g=o.geometry,P=g?.attributes.position;
    if(!o.isMesh||!P||g.userData?.doorFinishOnly===true||!surfaceVisible(o)||ignoreCollider?.(o)===true)return;
    g.computeBoundingBox();if(!g.boundingBox||g.boundingBox.isEmpty())return;
    const indexAttr=g.index;let counted=false;
    for(let i=0,n=o.isInstancedMesh?o.count:1;i<n;i++){
      if(o.isInstancedMesh){o.getMatrixAt(i,local);w.multiplyMatrices(o.matrixWorld,local);}
      else w.copy(o.matrixWorld);
      bounds.copy(g.boundingBox).applyMatrix4(w);
      if(bounds.max.x<b.minX||bounds.min.x>b.maxX||bounds.max.z<b.minZ||bounds.min.z>b.maxZ||
          bounds.max.y<b.minFloor||bounds.min.y>b.maxFloor+b.height)continue;
      const range=g.drawRange??{start:0,count:Infinity};
      const count=Math.min(indexAttr?.count??P.count,range.start+range.count);
      const next=j=>indexAttr?indexAttr.getX(j):j;
      let instanceCounted=false;
      for(let j=range.start;j+2<count;j+=3){
        A.fromBufferAttribute(P,next(j)).applyMatrix4(w);
        B.fromBufferAttribute(P,next(j+1)).applyMatrix4(w);
        C.fromBufferAttribute(P,next(j+2)).applyMatrix4(w);
        const y1=Math.min(A.y,B.y,C.y),y2=Math.max(A.y,B.y,C.y);
        if(y2<b.minFloor||y1>b.maxFloor+b.height)continue;
        const x1=Math.min(A.x,B.x,C.x),x2=Math.max(A.x,B.x,C.x);
        const z1=Math.min(A.z,B.z,C.z),z2=Math.max(A.z,B.z,C.z);
        if(x2<b.minX-b.radius||x1>b.maxX+b.radius||z2<b.minZ-b.radius||z1>b.maxZ+b.radius)continue;
        const ux=B.x-A.x,uy=B.y-A.y,uz=B.z-A.z,vx=C.x-A.x,vy=C.y-A.y,vz=C.z-A.z;
        const nx=uy*vz-uz*vy,ny=uz*vx-ux*vz,nz=ux*vy-uy*vx;
        const norm=Math.hypot(nx,ny,nz);
        if(norm<EPS)continue;
        // Down-facing undersides and fence/vehicle shells are not footing.
        // Keep this private triangle row numeric throughout. The bucket
        // predicate consumes the same truth value; the remaining 15 slots
        // are unmodified world-space numbers.
        const up=ny/norm>=.615?1:0;
        index.insert([x1,z1,x2,z2,y1,y2,up,A.x,A.y,A.z,B.x,B.y,B.z,C.x,C.y,C.z]);
        tris++;instanceCounted=counted=true;
      }
      if(instanceCounted)instances++;
    }
    if(counted)meshes++;
  });
  return {meshes,instances,triangles:tris};
}
function floorFrom(index,b,x,z){
  let best=-Infinity;
  for(const t of index.support.get(index.keyAt(x,z))??[]){
    if(x<t[0]-EPS||z<t[1]-EPS||x>t[2]+EPS||z>t[3]+EPS||t[5]<best)continue;
    const [,,,,,,,ax,ay,az,bx,by,bz,cx,cy,cz]=t;
    const ux=bx-ax,uz=bz-az,vx=cx-ax,vz=cz-az;
    const rx=x-ax,rz=z-az,det=ux*vz-uz*vx;
    if(Math.abs(det)<EPS)continue;
    const u=(rx*vz-rz*vx)/det,v=(ux*rz-uz*rx)/det;
    if(u<-EPS||v<-EPS||u+v>1+EPS)continue;
    const y=ay+u*(by-ay)+v*(cy-ay);
    if(y>=b.minFloor&&y<=b.maxFloor)best=Math.max(best,y);
  }
  return Number.isFinite(best)?best:null;
}
function clipY(poly,limit,sign){
  if(!poly.length)return poly;
  const out=[];
  for(let i=0;i<poly.length;i++){
    const a=poly[i],p=poly[(i+1)%poly.length];
    const da=(a[1]-limit)*sign,dp=(p[1]-limit)*sign;
    if(da>=0)out.push(a);
    if((da<0)!==(dp<0)){
      const t=da/(da-dp);out.push([a[0]+(p[0]-a[0])*t,limit,a[2]+(p[2]-a[2])*t]);
    }
  }
  return out;
}
function footprint(t,x,z,r,lo,hi){
  const clipped=clipY(clipY([t.slice(7,10),t.slice(10,13),t.slice(13,16)],lo,1),hi,-1);
  let area=0,neg=false,pos=false;
  for(let i=0;i<clipped.length;i++){
    const a=clipped[i],q=clipped[(i+1)%clipped.length];
    const dx=q[0]-a[0],dz=q[2]-a[2],px=x-a[0],pz=z-a[2];
    const d=dx*dx+dz*dz,s=d>EPS?clamp((px*dx+pz*dz)/d,0,1):0;
    const X=px-dx*s,Z=pz-dz*s;
    if(X*X+Z*Z<r*r-EPS)return true;
    const k=dx*pz-dz*px;
    neg||=k<-EPS;pos||=k>EPS;
    area+=a[0]*q[2]-a[2]*q[0];
  }
  return Math.abs(area)>EPS&&!(neg&&pos)&&clipped.length>2;
}

function leafFootprint(leaf,x,z,r,lo,hi){
  const p=leaf?.hullXZ;
  // A provider is expected to scope entries to this encounter. A malformed
  // entry nearby fails closed rather than removing a displayed obstruction.
  if(!Array.isArray(p)||p.length<3||p.length>24||
      ![leaf.low,leaf.high].every(Number.isFinite)||leaf.low>leaf.high)return true;
  if(lo>=leaf.high||hi<=leaf.low)return false;
  let inside=false;
  for(let i=0;i<p.length;i++){
    const a=p[i],b=p[(i+1)%p.length];
    if(!Array.isArray(a)||!Array.isArray(b)||
      ![a[0],a[1],b[0],b[1]].every(Number.isFinite))return true;
    const dx=b[0]-a[0],dz=b[1]-a[1], px=x-a[0],pz=z-a[1];
    const d=dx*dx+dz*dz,s=d>EPS?clamp((px*dx+pz*dz)/d,0,1):0;
    const u=px-dx*s,v=pz-dz*s;
    if(u*u+v*v<r*r-EPS)return true;
    if((a[1]>z)!==(b[1]>z)&&x<a[0]+(z-a[1])*dx/dz)inside=!inside;
  }
  return inside;
}

// Extend sampling only on the existing cast apron from surroundings().
// A different scene or caller-specified X bounds never gains this domain.
function mainRaisedApron(T,scene){
  const instance=new T.Matrix4(),matrix=new T.Matrix4(),eq=(a,b)=>Math.abs(a-b)<.0001;
  let found=false;
  scene.updateMatrixWorld(true);
  scene.traverse(o=>{
    const g=o.geometry,q=g?.parameters;
    if(found||!o.isInstancedMesh||g?.type!=='BoxGeometry'||q?.width!==1||q?.height!==1||q?.depth!==1||!surfaceVisible(o))return;
    for(let i=0;i<o.count;i++){
      o.getMatrixAt(i,instance);matrix.multiplyMatrices(o.matrixWorld,instance);
      const v=matrix.elements;
      if(!eq(v[12],0)||!eq(v[13],-.19)||!eq(v[14],0)||!eq(v[0],190)||!eq(v[5],.38)||!eq(v[10],125))continue;
      if([1,2,4,6,8,9].some(j=>!eq(v[j],0)))continue;
      found=true;break;
    }
  });
  return found;
}

export function makeOutdoorWalk(T,scene,opts={}){
  if(!T?.Box3||!scene?.traverse)throw new TypeError('A complete outdoor Three scene is required');
  // Optional simulations: mark the exact animated visual leaves and replace
  // only their static buckets by local, current or swept metre-space hulls.
  // Unnamed static walls, windows and all normal scenery stay the same.
  const {ignoreCollider,dynamicLeaves,...metric}=opts;
  if(ignoreCollider&&typeof dynamicLeaves!=='function')
    throw new TypeError('A dynamic leaf provider is required when excluding animated meshes');
  const b={...PARK_WALK,...metric};
  const sideApron=!Object.hasOwn(metric,'minX')&&!Object.hasOwn(metric,'maxX')&&mainRaisedApron(T,scene);
  const explicitStep=Object.hasOwn(metric,'stepUp');
  // The modeled campus's low concrete steps are 18–18.6 cm. Give the
  // walking feet enough clearance to traverse their real supporting faces.
  // Dynamic barriers keep their previous capsule, as do custom walk fields.
  if(sideApron&&!explicitStep)b.stepUp=.22;
  const dynamicStep=explicitStep?b.stepUp:PARK_WALK.stepUp;
  const area=sideApron?{...b,minX:-95-2*b.radius,maxX:95+2*b.radius}:b;
  const index=spatialIndex(area),stats=collect(T,scene,area,index,ignoreCollider);
  // Keep both Z bounds. The original side-apron skirt reaches just past
  // the cast edge, so its actual lip can still reject an overlapping body.
  // The south approach continues on real terrain inside the same 190 m
  // campus width. Reserve a full radius at that edge (including by the
  // terminal railing); do not carry the wider apron skirt past z=62.5.
  const inBounds=(x,z)=>z>=b.minZ+b.radius&&z<=b.maxZ-b.radius&&
    ((x>=b.minX+b.radius&&x<=b.maxX-b.radius)||
     (sideApron&&((Math.abs(z)<=62.5&&Math.abs(x)<=95+b.radius-.004)||
                 (z>62.5&&Math.abs(x)<=95-b.radius))));
  const ground=(x,z)=>inBounds(x,z)?floorFrom(index,b,x,z):null;
  function pose(x,z){
    if(!Number.isFinite(x)||!Number.isFinite(z))return null;
    const y=ground(x,z);if(y===null)return null;
    const lo=y+b.stepUp+EPS,hi=y+b.height;
    for(const t of index.walls.get(index.keyAt(x,z))??[]){
      if(t[4]>=hi||t[5]<=lo||x<t[0]-b.radius||z<t[1]-b.radius||x>t[2]+b.radius||z>t[3]+b.radius)continue;
      if(footprint(t,x,z,b.radius,lo,hi))return null;
    }
    if(dynamicLeaves){
      let active;
      try{active=dynamicLeaves(x,z,b.radius);}catch{return null;}
      if(active!=null){
        if(!Array.isArray(active))return null;
        for(const leaf of active)if(leafFootprint(leaf,x,z,b.radius,y+dynamicStep+EPS,hi))return null;
      }
    }
    return {x,z,floor:y,eye:y+b.eye};
  }
  function find(x,z,max=.9){
    const a=pose(x,z);if(a)return a;
    for(let r=.24;r<=max+EPS;r+=.24)for(let i=0;i<12;i++){
      const t=i*Math.PI/6;const a=pose(x+r*Math.cos(t),z+r*Math.sin(t));if(a)return a;
    }
    return null;
  }
  return Object.freeze({bounds:Object.freeze(b),stats:Object.freeze(stats),pose,ground,find});
}
function continuous(cur,dx,dz,walk){
  const next=walk.pose(cur.x+dx,cur.z+dz);
  if(!next)return null;
  const y=next.floor-cur.floor;
  if(y>walk.bounds.stepUp+EPS||y<-walk.bounds.stepDown-EPS)return null;
  return next;
}
export function moveOutdoor(walk,cur,dx,dz){
  if(!walk||!cur||![cur.x,cur.z,cur.floor,dx,dz].every(Number.isFinite))
    return {pose:cur,moved:false,blocked:true};
  // Exact travel is deterministic in .08 m substeps; clamp surprise input or
  // a resumed frame. Slide remainder along whichever wall tangent is free.
  const D=Math.hypot(dx,dz),s=D>2.4?2.4/D:1,N=Math.max(1,Math.ceil(D*s/.078));
  let p=walk.pose(cur.x,cur.z),blocked=false;
  if(!p)return {pose:cur,moved:false,blocked:true};
  const u=dx*s/N,v=dz*s/N;
  for(let i=0;i<N;i++){
    const direct=continuous(p,u,v,walk);
    if(direct){p=direct;continue;}
    blocked=true;
    if(Math.abs(u)>=Math.abs(v)){
      p=continuous(p,u,0,walk)??p;p=continuous(p,0,v,walk)??p;
    }else{
      p=continuous(p,0,v,walk)??p;p=continuous(p,u,0,walk)??p;
    }
  }
  return {pose:p,moved:Math.hypot(p.x-cur.x,p.z-cur.z)>EPS,blocked};
}
export const outdoorDoorApproach=(hall)=>{
  const count=hall.code==='B1'?6:hall.code==='B2'?7:5;
  return {x:hall.x-hall.w/2+hall.w/(2*count),z:hall.z+hall.d/2+3.65,yaw:0,
          code:hall.code,kind:'door-approach-only'};
};
export const outdoorStart=Object.freeze({x:-13.025,z:66.62,yaw:0});
