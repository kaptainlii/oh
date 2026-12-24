/* Indoor collision for the schematic plant. The moving player's grounded
   upright capsule is conservatively enclosed by a cylinder between ankle
   and head height. Bake only the actual model slices intersecting that
   band. Keep a 2D spatial hash, then continuously sweep a horizontal disc
   against those slices: no high-speed endpoint-only test or global raycast. */
const FLOOR=.070,TOP=1.94,RADIUS=.28,CELL=1.18,SKIN=.0013,EPS=1e-8;
const makeCross=(a,b,c)=>(b[0]-a[0])*(c[1]-a[1])-(b[1]-a[1])*(c[0]-a[0]);
function hull(coords){
  if(coords.length<=1)return coords;
  if(coords.length===3){
    // An unclipped face already has at most three projected corners. Retain
    // the two original chain predicates and their opposite evaluation order.
    // Ambiguous near-coincident or non-finite cases use the general hull.
    let [a,b,c]=coords,t;
    const after=(u,v)=>u[0]>v[0]||u[0]===v[0]&&u[1]>v[1];
    if(after(a,b)){t=a;a=b;b=t;}
    if(after(b,c)){t=b;b=c;c=t;}
    if(after(a,b)){t=a;a=b;b=t;}
    if((b[0]-a[0]>1e-7||Math.abs(b[1]-a[1])>1e-7)&&
       (c[0]-b[0]>1e-7||Math.abs(c[1]-b[1])>1e-7)){
      const f=makeCross(a,b,c),r=makeCross(c,b,a);
      if(Number.isFinite(f)&&Number.isFinite(r)){
        if(f>1e-9&&r<=1e-9)return [a,b,c];
        if(r>1e-9&&f<=1e-9)return [a,c,b];
        if(f<=1e-9&&r<=1e-9)return [a,c];
      }
    }
  }
  const p=coords.slice().sort((a,b)=>a[0]-b[0]||a[1]-b[1]),u=[];
  for(const v of p)if(!u.length||Math.hypot(v[0]-u.at(-1)[0],v[1]-u.at(-1)[1])>1e-7)u.push(v);
  if(u.length<=2)return u;
  const l=[],r=[];
  for(const v of u){while(l.length>1&&makeCross(l.at(-2),l.at(-1),v)<=1e-9)l.pop();l.push(v);}
  for(let i=u.length-1;i>=0;i--){const v=u[i];while(r.length>1&&makeCross(r.at(-2),r.at(-1),v)<=1e-9)r.pop();r.push(v);}
  l.pop();r.pop();return l.concat(r);
}
function clipY(points,y,sign){
  const next=[];
  let last=points.at(-1),s0=sign*(last[1]-y);
  for(const v of points){
    const s1=sign*(v[1]-y);
    if((s1>=0)!==(s0>=0)){
      const t=s0/(s0-s1);next.push([last[0]+(v[0]-last[0])*t,y,last[2]+(v[2]-last[2])*t]);
    }
    if(s1>=0)next.push(v);
    last=v;s0=s1;
  }
  return next;
}
function flatten(a,b,c){
  let p=[a,b,c];
  if(Math.max(a[1],b[1],c[1])<FLOOR||Math.min(a[1],b[1],c[1])>TOP)return [];
  if(Math.min(a[1],b[1],c[1])<FLOOR)p=clipY(p,FLOOR,1);
  if(p.length&&Math.max(a[1],b[1],c[1])>TOP)p=clipY(p,TOP,-1);
  return p.map(v=>[v[0],v[2]]);
}
function describe(points,tag){
  const v=hull(points);if(!v.length)return null;
  const edges=[];
  let x0=Infinity,x1=-Infinity,z0=Infinity,z1=-Infinity;
  for(let i=0;i<v.length;i++){
    const [x,z]=v[i],b=v[(i+1)%v.length],dx=b[0]-x,dz=b[1]-z,len=Math.hypot(dx,dz);
    x0=Math.min(x0,x);x1=Math.max(x1,x);z0=Math.min(z0,z);z1=Math.max(z1,z);
    if(len>EPS)edges.push({x,z,len,tx:dx/len,tz:dz/len,nx:dz/len,nz:-dx/len});
  }
  return {v,edges,x0,x1,z0,z1,tag,seen:0};
}
const bin=(x,z)=>x*65536+z;
const diskBounds=(p,x,z,r)=>x>=p.x0-r&&x<=p.x1+r&&z>=p.z0-r&&z<=p.z1+r;
function covers(p,x,z,r){
  if(!diskBounds(p,x,z,r))return false;
  let inHull=p.v.length>2;
  for(const e of p.edges){
    const dx=x-e.x,dz=z-e.z,d=dx*e.nx+dz*e.nz,t=dx*e.tx+dz*e.tz;
    if(d>EPS)inHull=false;
    if(t>=0&&t<=e.len&&Math.abs(d)<r)return true;
  }
  return inHull||p.v.some(v=>(x-v[0])**2+(z-v[1])**2<r*r);
}
function circleHit(offer,x,z,dx,dz,A,cx,cz,r,source){
  const sx=x-cx,sz=z-cz,b=sx*dx+sz*dz,s=sx*sx+sz*sz;
  if(b>=0)return; // Moving away from an already overlapping actor is valid.
  const discriminant=b*b-A*(s-r*r);
  if(discriminant<=0)return;
  const time=(-b-Math.sqrt(discriminant))/A;
  if(time>1+EPS||time<-EPS&&s>=r*r)return;
  const t=Math.max(0,time),X=sx+t*dx,Z=sz+t*dz,len=Math.hypot(X,Z);
  if(len>EPS)offer(t,X/len,Z/len,source);
}
function sweepPoly(p,offer,x,z,dx,dz,A,r){
  for(const e of p.edges){
    const rate=dx*e.nx+dz*e.nz;if(rate>=-EPS)continue;
    const sx=x-e.x,sz=z-e.z,d=sx*e.nx+sz*e.nz,root=d<r&&d>r-1e-8?0:(r-d)/rate;
    if(root<-EPS||root>1+EPS)continue;
    const time=Math.max(0,root),t=(sx+time*dx)*e.tx+(sz+time*dz)*e.tz;
    if(t>=-EPS&&t<=e.len+EPS)offer(time,e.nx,e.nz,p.tag);
  }
  for(const [a,b] of p.v)circleHit(offer,x,z,dx,dz,A,a,b,r,p.tag);
}

// End of the connected support interval along this segment, not merely a
// destination test. Adjacent/overlapping floor regions cannot create jumps.
function supportTrace(rects,x,z,dx,dz){
  const spans=[];
  for(const [a,b,c,d] of rects){
    let lo=0,hi=1,nx=0,nz=0;
    if(Math.abs(dx)<EPS){if(x<a-EPS||x>b+EPS)continue;}
    else{
      const q=(a-x)/dx,t=(b-x)/dx,far=Math.max(q,t);
      lo=Math.max(lo,Math.min(q,t));
      if(far<hi){hi=far;nx=dx>0?-1:1;}
    }
    if(Math.abs(dz)<EPS){if(z<c-EPS||z>d+EPS)continue;}
    else{
      const q=(c-z)/dz,t=(d-z)/dz,far=Math.max(q,t);
      lo=Math.max(lo,Math.min(q,t));
      if(far<hi){hi=far;nx=0;nz=dz>0?-1:1;}
    }
    if(lo<=hi+EPS)spans.push({lo,hi,nx,nz});
  }
  spans.sort((a,b)=>a.lo-b.lo);
  let end=null;
  for(const span of spans){
    if(span.lo>(end?.hi??0)+EPS)break;
    // A zero-length span at the starting edge still has an exit normal.
    // Keep it so diagonal input can slide along the edge, not freeze there.
    if(!end||span.hi>end.hi)end=span;
  }
  return {t:Math.max(0,Math.min(1,end?.hi??0)),nx:end?.nx??0,nz:end?.nz??0,source:'edge-of-modelled-floor'};
}

export function makeCapsuleField(support,{radius=RADIUS,cell=CELL}={}){
  const bins=new Map();
  let stamp=0,polygons=0,dynamics=null,jobs=0;
  const fieldBounds=[Math.min(...support.map(r=>r[0])),Math.max(...support.map(r=>r[1])),
    Math.min(...support.map(r=>r[2])),Math.max(...support.map(r=>r[3]))];
  function add(points,source){
    const p=describe(points,source);if(!p)return;
    if(p.x1+radius<fieldBounds[0]||p.x0-radius>fieldBounds[1]||p.z1+radius<fieldBounds[2]||p.z0-radius>fieldBounds[3])return;
    for(let x=Math.floor((p.x0-radius)/cell);x<=Math.floor((p.x1+radius)/cell);x++)
      for(let z=Math.floor((p.z0-radius)/cell);z<=Math.floor((p.z1+radius)/cell);z++){
        const id=bin(x,z);let bucket=bins.get(id);if(!bucket)bins.set(id,bucket=[]);
        bucket.push(p);
      }
    polygons++;
  }
  function free(x,z,actors=null){
    if(!Number.isFinite(x)||!Number.isFinite(z)||!support.some(([a,b,c,d])=>a-EPS<=x&&x<=b+EPS&&c-EPS<=z&&z<=d+EPS))return false;
    if((bins.get(bin(Math.floor(x/cell),Math.floor(z/cell)))||[]).some(p=>covers(p,x,z,radius-1e-9)))return false;
    return !actors?.some(a=>{
      if((a.low??0)>=TOP||(a.high??Infinity)<=FLOOR)return false;
      if(a.hullXZ?.length){const part=describe(a.hullXZ,a.source);return !!part&&covers(part,x,z,radius-1e-9);}
      return Number.isFinite(a.r)&&a.r>0&&Math.hypot(x-a.x,z-a.z)<radius+a.r-1e-9;
    });
  }
  function trace(x,z,dx,dz,actors){
    const A=dx*dx+dz*dz;
    if(A<EPS*EPS)return {t:1,nx:0,nz:0,source:null};
    if(![x,z,dx,dz].every(Number.isFinite))return {t:0,nx:0,nz:0,source:'invalid-input'};
    let hit=supportTrace(support,x,z,dx,dz);
    const offer=(t,nx,nz,source)=>{if(t<hit.t-EPS)hit={t,nx,nz,source};};
    if(hit.t<=EPS&&!hit.nx&&!hit.nz)return hit;
    const endX=x+dx*hit.t,endZ=z+dz*hit.t,xx=Math.max(x,endX),xz=Math.min(x,endX),
      zz=Math.max(z,endZ),zZ=Math.min(z,endZ),turn=++stamp;
    for(let i=Math.floor(xz/cell);i<=Math.floor(xx/cell);i++)for(let j=Math.floor(zZ/cell);j<=Math.floor(zz/cell);j++){
      const items=bins.get(bin(i,j));if(!items)continue;
      for(const p of items){
        if(p.seen===turn)continue;p.seen=turn;
        if(p.x1+radius<xz||p.x0-radius>xx||p.z1+radius<zZ||p.z0-radius>zz)continue;
        jobs++;sweepPoly(p,offer,x,z,dx,dz,A,radius);
      }
    }
    for(const v of actors||[]){
      if((v.low??0)>=TOP||(v.high??Infinity)<=FLOOR)continue;
      if(v.hullXZ?.length){
        const p=describe(v.hullXZ,v.source||'moving-physical-part');
        if(p&&p.x1+radius>=xz&&p.x0-radius<=xx&&p.z1+radius>=zZ&&p.z0-radius<=zz)
          sweepPoly(p,offer,x,z,dx,dz,A,radius);
      }else if(Number.isFinite(v.x)&&Number.isFinite(v.z)&&Number.isFinite(v.r)&&v.r>0)
        circleHit(offer,x,z,dx,dz,A,v.x,v.z,radius+v.r,v.source||'anonymous-moving-person');
    }
    return hit;
  }
  function move(x,z,dx,dz,{slide=true,actors=dynamics?.()}={}){
    if(!Number.isFinite(x)||!Number.isFinite(z)||!Number.isFinite(dx)||!Number.isFinite(dz))
      return {x,z,blocked:true,source:'invalid-input'};
    if(!free(x,z))return {x,z,blocked:true,source:'invalid-static-start'};
    let blocked=false,source=null;
    for(let n=0;n<(slide?4:1);n++){
      const len=Math.hypot(dx,dz);if(len<EPS)break;
      const hit=trace(x,z,dx,dz,actors);
      if(hit.t>=1-EPS){x+=dx;z+=dz;break;}
      blocked=true;source=hit.source;
      const t=Math.max(0,hit.t-SKIN/len);
      x+=t*dx;z+=t*dz;
      if(!slide||!hit.nx&&!hit.nz)break;
      dx*=1-t;dz*=1-t;
      const into=Math.min(0,dx*hit.nx+dz*hit.nz);
      if(into>=-EPS)break;
      dx-=into*hit.nx;dz-=into*hit.nz;
    }
    return {x,z,blocked,source};
  }
  function closest(x,z,dist=2){
    if(free(x,z))return {x,z};
    for(let r=.09;r<=dist+EPS;r+=.09){
      const n=Math.max(8,Math.ceil(Math.PI*2*r/.085));
      for(let i=0;i<n;i++){
        const a=Math.PI*2*i/n,u=x+r*Math.cos(a),v=z+r*Math.sin(a);
        if(free(u,v))return {x:u,z:v};
      }
    }
    return null;
  }
  return {add,free,move,trace,closest,setDynamic(provider){dynamics=typeof provider==='function'?provider:null;},
    get stats(){return {polygons,buckets:bins.size,testedCandidates:jobs};}};
}

function ground(hall){
  const X=hall.w/2-RADIUS,Z=hall.d/2-RADIUS;
  if(hall.code==='A2')return [[-X,X,-Z,hall.d/2+.20],[6.24,11.24,hall.d/2-.31,16.95]];
  return [[-X,X,-Z,Z]];
}
export function makeIndoorWalk(T,objects,hall,{additionalSupport=[]}={}){
  const field=makeCapsuleField(ground(hall).concat(additionalSupport));
  const world=new T.Matrix4(),instance=new T.Matrix4();
  const cache=new WeakMap();
  let meshes=0,instances=0,triangles=0;
  for(const node of objects){
    const g=node.geometry,m=node.material;
    if(!node.isMesh||!node.visible||!g?.attributes?.position||g.userData?.walkSupport===true||g.userData?.doorFinishOnly===true||
       // Printed sign planes with offsets and synthetic contact shadows are not solids.
       m?.polygonOffset&&g.type==='PlaneGeometry')continue;
    if(m?.transparent&&m.type==='MeshBasicMaterial'&&g.type==='PlaneGeometry')continue;
    if(!g.boundingBox)g.computeBoundingBox();
    const {min,max}=g.boundingBox;
    const cx=(min.x+max.x)*.5,cy=(min.y+max.y)*.5,cz=(min.z+max.z)*.5,
      rx=(max.x-min.x)*.5,ry=(max.y-min.y)*.5,rz=(max.z-min.z)*.5;
    const tag=g.name||m?.name||g.type||'solid';
    const convex=g.type==='BoxGeometry'||g.type==='CylinderGeometry'||g.type==='SphereGeometry'||g.type==='ConeGeometry';
    const attrs=g.attributes.position;
    node.updateWorldMatrix(true,false);meshes++;
    for(let k=0;k<(node.isInstancedMesh?node.count:1);k++){
      if(node.isInstancedMesh){node.getMatrixAt(k,instance);world.multiplyMatrices(node.matrixWorld,instance);}
      else world.copy(node.matrixWorld);
      const e=world.elements,X=e[0]*cx+e[4]*cy+e[8]*cz+e[12],Y=e[1]*cx+e[5]*cy+e[9]*cz+e[13],
        Z=e[2]*cx+e[6]*cy+e[10]*cz+e[14],
        A=Math.abs(e[0])*rx+Math.abs(e[4])*ry+Math.abs(e[8])*rz,
        B=Math.abs(e[1])*rx+Math.abs(e[5])*ry+Math.abs(e[9])*rz,
        C=Math.abs(e[2])*rx+Math.abs(e[6])*ry+Math.abs(e[10])*rz;
      if(Y+B<FLOOR||Y-B>TOP||Math.abs(X)-A>hall.w/2+1||Z+C<-hall.d/2-1||
        Z-C>(hall.code==='A2'?18.2:hall.d/2+1))continue;
      instances++;
      const tight=(A+C)*2<.42;
      // This path also keeps the actual orientation of a box turned about Y.
      if(g.type==='BoxGeometry'&&Math.abs(e[1])+Math.abs(e[4])+Math.abs(e[6])+Math.abs(e[9])<1e-7){
        const vertices=[];
        for(const a of [-rx,rx])for(const b of [-rz,rz])
          vertices.push([X+e[0]*a+e[8]*b,Z+e[2]*a+e[10]*b]);
        field.add(vertices,tag);continue;
      }
      if(!cache.has(g)){
        const positions=Array.from({length:attrs.count},(_,i)=>[attrs.getX(i),attrs.getY(i),attrs.getZ(i)]);
        const idx=g.index?Array.from({length:g.index.count},(_,i)=>g.index.getX(i)):positions.map((_,i)=>i);
        cache.set(g,{positions,idx});
      }
      const {positions,idx}=cache.get(g);
      const verts=positions.map(([a,b,c])=>[
        e[0]*a+e[4]*b+e[8]*c+e[12],e[1]*a+e[5]*b+e[9]*c+e[13],e[2]*a+e[6]*b+e[10]*c+e[14]
      ]);
      const gather=[];
      // Uncut convex slices only need each referenced vertex once. Keep the
      // first triangle order for identical points and use the original
      // clipping path whenever even one vertex is outside the band.
      if((convex||tight)&&idx.length%3===0&&verts.every(v=>
        v[1]>=FLOOR&&v[1]<=TOP&&Number.isFinite(v[0])&&Number.isFinite(v[2]))){
        const used=new Uint8Array(verts.length);
        for(const k of idx){
          if(used[k])continue;
          used[k]=1;
          const v=verts[k];
          gather.push([v[0],v[2]]);
        }
        triangles+=idx.length/3;
        if(gather.length)field.add(gather,tag);
        continue;
      }
      for(let i=0;i<idx.length;i+=3){
        const poly=flatten(verts[idx[i]],verts[idx[i+1]],verts[idx[i+2]]);
        if(!poly.length)continue;triangles++;
        if(convex||tight)gather.push(...poly);
        else field.add(poly,tag);
      }
      if(gather.length)field.add(gather,tag);
    }
  }
  Object.defineProperty(field,'compiled',{value:{meshes,instances,triangles,polygons:field.stats.polygons,buckets:field.stats.buckets}});
  return field;
}
