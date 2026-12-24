/* Optional first-person course controls. Never replaces the scene's original
   horizontal collision, real ground sampling or portal permission. +Y metres. */
const DOWN=new Set(['ControlLeft','ControlRight','KeyC']);
const FAST=new Set(['ShiftLeft','ShiftRight']);
const MOVE=new Set(['KeyW','KeyA','KeyS','KeyD','ArrowUp','ArrowLeft','ArrowDown','ArrowRight']);
const JUMP='Space', EPS=1e-7;
const editable=e=>e.target?.isContentEditable===true||!!e.target?.closest?.('input,textarea,select,[contenteditable]:not([contenteditable=false]),[role=textbox]');
export const PLAYER=Object.freeze({radius:.28,standTop:1.94,crouchTop:1.34,standEye:1.655,crouchEye:1.145,
  crouchRate:4.3,riseRate:3.4,gravity:13.0,jump:3.68,maxFrame:.083,simStep:1/120,
  groundSpeeds:Object.freeze({hall:[3.6,5.10,1.55],yard:[2.5,4.05,1.38]})});
export function createPCInput(){
 const held=new Set();let jump=false;
 function keydown(e,{active=false}={}){
  if(!active||!e||e.isComposing||e.metaKey||e.altKey||e.defaultPrevented||editable(e))return false;
  const k=e.code,ctl=k==='ControlLeft'||k==='ControlRight';
  if(e.ctrlKey&&!ctl)return false; // Keep Ctrl+W/tab/browser shortcuts. C+W crouch-walks.
  if(!DOWN.has(k)&&!FAST.has(k)&&!MOVE.has(k)&&k!==JUMP)return false;
  const fresh=!held.has(k)&&!e.repeat;
  if(k===JUMP&&fresh)jump=true;
  if(!e.repeat||held.has(k))held.add(k); // Focus re-entry must not inherit a repeating key.
  return true;
 }
 function release(e){held.delete(e.code);}
 function reset(keepHeldC=false){
  const crouching=keepHeldC===true&&held.has('KeyC');
  held.clear();jump=false;
  if(crouching)held.add('KeyC');
 }
 function snapshot(space){
  const w=(a,b)=>Number(held.has(a)||held.has(b));
  let f=w('KeyW','ArrowUp')-w('KeyS','ArrowDown'),s=w('KeyD','ArrowRight')-w('KeyA','ArrowLeft');
  const n=Math.max(1,Math.hypot(f,s));f/=n;s/=n;
  const crouch=[...DOWN].some(k=>held.has(k)),sprint=!crouch&&f>0&&[...FAST].some(k=>held.has(k));
  const speed=(PLAYER.groundSpeeds[space]??PLAYER.groundSpeeds.hall)[crouch?2:sprint?1:0];
  return {f,s,crouch,sprint,speed,jump};
 }
 return {keydown,release,reset,snapshot,owns:code=>held.has(code),takeJump(){const q=jump;jump=false;return q;},get held(){return held.size>0;},
  get onlyKeyC(){return held.size===1&&held.has('KeyC');}};
}
const validPoint=o=>o&&Number.isFinite(o.x)&&Number.isFinite(o.z)&&Number.isFinite(o.floor);
export function createPCBody(){
 let top=PLAYER.standTop,feet=null,velocity=0,air=false,floor=null,lockedLow=false;
 const cameraDelta=()=>((feet??0)-(floor??0))+(top-PLAYER.standTop)*
   (PLAYER.standEye-PLAYER.crouchEye)/(PLAYER.standTop-PLAYER.crouchTop);
 function reset(c=null){top=PLAYER.standTop;feet=floor=validPoint(c)?c.floor:null;velocity=0;air=false;lockedLow=false;}
 function standReady(){return !air&&top>=PLAYER.standTop-EPS&&!lockedLow;}
 function safe(clear,p,low,high,r=PLAYER.radius){
  // A missing/failed ceiling query cannot authorize elevation.
  return Number.isFinite(low)&&Number.isFinite(high)&&high>=low&&typeof clear==='function'&&clear(p.x,p.z,low,high,r)===true;
 }
 function commit(p){
  if(!validPoint(p))return false;
  floor=p.floor;if(!air||feet===null)feet=floor;
  return true;
 }
 function advance(seconds,p,{crouch=false,wantJump=false,clear}={}){
  if(!validPoint(p)||!Number.isFinite(seconds)||seconds<0)return false;
  if(feet===null)commit(p);
  // Ground height changes only from a verified underlying route probe.
  floor=p.floor;
  if(!air)feet=floor;
  if(wantJump&&!air&&!crouch&&standReady()&&safe(clear,p,feet+top,feet+top+.045)){
    air=true;velocity=PLAYER.jump;
  }
  let left=Math.min(seconds,PLAYER.maxFrame),changed=false;
  while(left>EPS){
   const dt=Math.min(left,PLAYER.simStep);left-=dt;
   if(crouch&&!air){
    const next=Math.max(PLAYER.crouchTop,top-PLAYER.crouchRate*dt);
    changed||=next!==top;top=next;lockedLow=false;
   }else if(top<PLAYER.standTop-EPS&&!air){
    const next=Math.min(PLAYER.standTop,top+PLAYER.riseRate*dt);
    if(safe(clear,p,feet+top,feet+next+.003)){changed||=next!==top;top=next;lockedLow=false;}
    else lockedLow=true; // Never stand through the ceiling; hold the last legal head height.
   }
   if(air){
    const travel=velocity*dt-.5*PLAYER.gravity*dt*dt;
    let next=feet+travel;velocity-=PLAYER.gravity*dt;
    if(travel>0&&!safe(clear,p,feet+top,next+top+.003)){
     // Brake ascent; keep the last legal head position.
     next=feet;velocity=Math.min(0,velocity);
    }
    if(next<=floor+EPS&&velocity<=0){
     next=floor;velocity=0;air=false;
    }
    changed||=Math.abs(next-feet)>EPS;feet=next;
   }
  }
  return changed;
 }
 function canFollow(from,to,{clear,groundAt}={}){
  if(!validPoint(from)||!validPoint(to))return false;
  // Standing and crouching use exactly the original horizontal capsule. Shorter
  // posture does NOT grant passage under guard rails, under machines or through doors.
  if(!air)return true;
  if(typeof groundAt!=='function'||feet===null)return false;
  const length=Math.hypot(to.x-from.x,to.z-from.z),n=Math.max(1,Math.ceil(length/.036));
  // Inflate just by half the sample interval to conservatively cover the
  // continuous swept footprint even between samples. Ground solver remains authoritative.
  const radius=PLAYER.radius+length/(2*n);
  for(let j=1;j<=n;j++){
   const p={x:from.x+(to.x-from.x)*j/n,z:from.z+(to.z-from.z)*j/n};
   const y=groundAt(p.x,p.z);
   if(!Number.isFinite(y)||y>feet+EPS||!safe(clear,p,y+PLAYER.standTop-.002,feet+top+.004,radius)){
     return false;
   }
  }
  return true;
 }
 return {advance,canFollow,commit,reset,standReady,get active(){return air||top<PLAYER.standTop-EPS;},
  get animated(){return air||top<PLAYER.standTop-EPS&&!lockedLow;},
  get atCrouchRest(){return !air&&top<=PLAYER.crouchTop+EPS;},get viewDelta(){return cameraDelta();},get state(){
    return Object.freeze({top,feet,floor,velocity,air,lockedLow,eyeDelta:cameraDelta(),canPortal:standReady()});}};
}
function splitY(a,y,sign){
 const out=[];
 if(!a.length)return out;
 for(let i=0;i<a.length;i++){
  const u=a[i],v=a[(i+1)%a.length],h=(u[1]-y)*sign,k=(v[1]-y)*sign;
  if(h>=0)out.push(u);
  if((h>=0)!==(k>=0)){
    const t=h/(h-k);
    out.push([u[0]+(v[0]-u[0])*t,y,u[2]+(v[2]-u[2])*t]);
  }
 }
 return out;
}
function overlaps(poly,x,z,R){
 if(!poly.length)return false;
 let positive=false,negative=false,area=0;
 for(let i=0;i<poly.length;i++){
  const u=poly[i],v=poly[(i+1)%poly.length],dx=v[0]-u[0],dz=v[2]-u[2],px=x-u[0],pz=z-u[2];
  const norm=dx*dx+dz*dz,t=norm>EPS?Math.max(0,Math.min(1,(px*dx+pz*dz)/norm)):0;
  if((px-t*dx)**2+(pz-t*dz)**2<R*R+EPS)return true;
  const cross=dx*pz-dz*px;positive||=cross>EPS;negative||=cross<-EPS;area+=u[0]*v[2]-v[0]*u[2];
 }
 return (!positive||!negative)&&Math.abs(area)>EPS;
}
const safeMesh=o=>{
 // The same painter-only door skins are excluded by both horizontal
 // collision fields; otherwise their trim becomes a false jump ceiling.
 if(!o?.isMesh||!o.visible||o.userData?.ohAnimatedDoor||o.geometry?.userData?.doorFinishOnly===true||!o.geometry?.attributes?.position||
   /sky|foliage|camphor shoots|contact ao|shadow|weathering|haze|crew tag/i.test(o.name+' '+o.geometry.name))return false;
 const mats=Array.isArray(o.material)?o.material:[o.material];
 return mats.some(m=>m&&m.visible!==false&&!m.isShaderMaterial&&
  (!m.transparent||/glaz|glass|pane|shield/i.test(o.name+' '+o.geometry.name+' '+m.name)));
};
export function buildHeadroom(T,root,{allow=safeMesh,minY=.80,maxY=2.85,cell=1.25,dynamics=()=>[],skipRoots=[],region=null}={}){
 if(!root?.traverse||!T?.Box3)throw new TypeError('actual Three.js scene required');
 const excluded=new Set(skipRoots);
 const bins=new Map(),B=new T.Box3(),I=new T.Matrix4(),W=new T.Matrix4(),V=new T.Vector3();
 const key=(i,j)=>i+':'+j, idx=x=>Math.floor(x/cell);
 const inside=(x0,x1,z0,z1)=>!region||x1>=region[0]&&x0<=region[1]&&z1>=region[2]&&z0<=region[3];
 const range=(x0,x1,z0,z1)=>region?[Math.max(x0,region[0]),Math.min(x1,region[1]),
   Math.max(z0,region[2]),Math.min(z1,region[3])]:[x0,x1,z0,z1];
 let statics=0,queries=0;
 const put=(corners)=>{
  const [a,b,c]=corners;
  const x0=Math.min(a[0],b[0],c[0]),x1=Math.max(a[0],b[0],c[0]),z0=Math.min(a[2],b[2],c[2]),z1=Math.max(a[2],b[2],c[2]);
  const y0=Math.min(a[1],b[1],c[1]),y1=Math.max(a[1],b[1],c[1]);
  if(y1<minY||y0>maxY||!inside(x0,x1,z0,z1))return;
  const q={corners,x0,x1,z0,z1,y0,y1};statics++;
  const [xl,xh,zl,zh]=range(x0,x1,z0,z1);
  for(let i=idx(xl);i<=idx(xh);i++)for(let j=idx(zl);j<=idx(zh);j++){
   const k=key(i,j),list=bins.get(k);if(list)list.push(q);else bins.set(k,[q]);
  }
 };
 root.updateMatrixWorld(true);
 root.traverse(o=>{
  if(!allow(o))return;
  for(let q=o;q;q=q.parent)if(!q.visible||excluded.has(q)||q.userData?.walkAvatar===true||/^staff-(outdoor|interior)-render-only:/.test(q.name))return;
  const g=o.geometry,P=g.attributes.position;
  g.boundingBox??=new T.Box3().setFromBufferAttribute(P);
  const boxOK=box=>box.max.y>=minY&&box.min.y<=maxY&&inside(box.min.x,box.max.x,box.min.z,box.max.z);
  if(o.isInstancedMesh&&region){
   if(!o.boundingBox)o.computeBoundingBox();
   if(!o.boundingBox||!boxOK(B.copy(o.boundingBox).applyMatrix4(o.matrixWorld)))return;
  }
  const start=g.drawRange?.start??0,limit=Math.min(g.index?.count??P.count,start+(g.drawRange?.count??Infinity));
  for(let k=0,n=o.isInstancedMesh?o.count:1;k<n;k++){
   W.copy(o.matrixWorld);if(o.isInstancedMesh){o.getMatrixAt(k,I);W.multiply(I);}
   B.copy(g.boundingBox).applyMatrix4(W);if(!boxOK(B))continue;
   const p=j=>V.fromBufferAttribute(P,g.index?g.index.getX(j):j).applyMatrix4(W).toArray();
   for(let j=start;j+2<limit;j+=3)put([p(j),p(j+1),p(j+2)]);
  }
 });
 function clear(x,z,lo,hi,r=PLAYER.radius){
  queries++;
  if(![x,z,lo,hi,r].every(Number.isFinite)||lo<minY-EPS||hi>maxY+EPS||hi<lo||r<=0||r>.55||
    (region&&(x-r<region[0]||x+r>region[1]||z-r<region[2]||z+r>region[3])))return false;
  const seen=new Set();
  for(let i=idx(x-r);i<=idx(x+r);i++)for(let j=idx(z-r);j<=idx(z+r);j++)for(const q of bins.get(key(i,j))??[]){
   if(seen.has(q))continue;seen.add(q);
   if(q.y1<lo-EPS||q.y0>hi+EPS||q.x1<x-r||q.x0>x+r||q.z1<z-r||q.z0>z+r)continue;
   if(overlaps(splitY(splitY(q.corners,lo,1),hi,-1),x,z,r))return false;
  }
  let list;
  try{list=dynamics(x,z,r);}catch{return false;}
  if(!Array.isArray(list))return false;
  for(const a of list){
   if(!Number.isFinite(a.low)||!Number.isFinite(a.high))return false;
   if(a.low>hi+EPS||a.high<lo-EPS)continue;
   if(a.hullXZ?.length>=3){
     if(a.hullXZ.some(q=>!Array.isArray(q)||q.length!==2||!q.every(Number.isFinite)))return false;
     if(overlaps(a.hullXZ.map(([u,v])=>[u,lo,v]),x,z,r))return false;
   }else if([a.x,a.z,a.r].every(Number.isFinite)){
     if(Math.hypot(a.x-x,a.z-z)<r+a.r)return false;
   }else return false;
  }
  return true;
 }
 return {clear,get stats(){return {triangles:statics,bins:bins.size,queries};}};
}


// Small lazily indexed tiles retain exact triangles near the player only.
// Crossing a cache boundary is harmless: the build region overlaps a full
// player radius on every edge and a painter-only group never joins the index.
export function createHeadroomGrid(T,root,{tile=5,maxTiles=9,...opts}={}){
 const tiles=new Map(),pad=.57;
 let builds=0,lastMS=0;
 function at(x,z){
  const a=Math.floor(x/tile),b=Math.floor(z/tile),key=a+':'+b;
  let cached=tiles.get(key);
  if(!cached){
   const t0=performance.now();
   cached=buildHeadroom(T,root,{...opts,region:[a*tile-pad,(a+1)*tile+pad,b*tile-pad,(b+1)*tile+pad]});
   builds++;lastMS=performance.now()-t0;
  }
  tiles.delete(key);tiles.set(key,cached);
  if(tiles.size>maxTiles)tiles.delete(tiles.keys().next().value);
  return cached;
 }
 return {clear(x,z,lo,hi,r){
    if(!Number.isFinite(x)||!Number.isFinite(z))return false;
    return at(x,z).clear(x,z,lo,hi,r);
  },warm(x,z){if(Number.isFinite(x)&&Number.isFinite(z))at(x,z);},get stats(){
    const list=[...tiles.values()];
    return {builds,lastMS,tiles:list.length,triangles:list.reduce((n,v)=>n+v.stats.triangles,0),
       bins:list.reduce((n,v)=>n+v.stats.bins,0),queries:list.reduce((n,v)=>n+v.stats.queries,0)};
  }};
}
