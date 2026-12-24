/* Observer-specific garments beneath unmodified safety vest; same metre
   bind frames and the existing procedural skeleton remain authoritative. */
import * as T from './three.module.min.js';
import {sleeveArchive as A} from './factory-observer-twill-mesh.js';
function bytes(v){
 const ascii=atob(v),out=new Uint8Array(ascii.length);
 for(let i=0;i<ascii.length;i++)out[i]=ascii.charCodeAt(i);
 return out;
}
// R6 B1 workwear is not a rigid double shell. Taper the lower back of the
// original continuous cloth at the pelvis-to-thigh branch, with the two
// upper thighs taking load gradually rather than on the same vertex row.
// Only the existing L01 avatar opts in, and only this known archive cut.
function shapeL01(p,j,w,base){
 if(A.N!==3083||A.F!==5568||A.N0!==16704||base[744*3+1]<1.02||base[744*3+1]>1.04||
    base[996*3+1]<.77||base[996*3+1]>.78)return false;
 const ss=T.MathUtils.smoothstep;
 for(let i=744;i<2075;i++){
  const k=i*3,h=i*4,[x,y,z]=[base[k],base[k+1],base[k+2]];
  const half=ss(Math.abs(x),.014,.128);
  const area=ss(y,.679,.789)*(1-ss(y,.864,.971)),back=ss(-z,.036,.116),front=ss(z,.037,.095);
  // Preserve the waist seam, cuff rings and pockets apart from this fitted
  // continuous field; there are no detached bands in the transition.
  p[k]=x*(1-.068*area*(.43+.57*back));
  p[k+1]=y+area*.0038*back*(1-half);
  p[k+2]=z+area*(.0185*back-.0019*front);
  // Woven cuff follows the old reflective strip's existing inner radius.
  const tapeBed=ss(y,.189,.229)*(1-ss(y,.260,.296));
  if(tapeBed){
   const shinCenter=x<0?-.091:.091;
   p[k]=shinCenter+(x-shinCenter)*(1+.041*tapeBed);
   p[k+2]=z*(1+.031*tapeBed);
  }
  let hasLower=false,hip=0,leg=0;
  for(let m=0;m<4;m++){
   const b=j[h+m],amount=w[h+m];
   if(b===1)hip+=amount;
   else if(b===(x<0?4:8))leg+=amount;
   else if(amount>0)hasLower=true;
  }
  // The existing paired hip weights are unchanged below the visible seat
  // and above the hip flexion zone. Avoid summing across two limbs.
  if(hasLower||Math.abs(hip+leg-1)>1e-5||y<.706||y>.958)continue;
  const bell=ss(y,.706,.752)*(1-ss(y,.871,.958));
  const target=half*(1-ss(y,.717,.910));
  const t=leg+(.82*bell)*(target-leg);
  j[h]=1;j[h+1]=x<0?4:8;j[h+2]=j[h+3]=0;
  w[h]=1-t;w[h+1]=t;w[h+2]=w[h+3]=0;
 }
 return true;
}
// The left B1 line uses the original top, knee protection, cuffs and
// reflectors. Reprofile only the seat/thigh of its existing metre-scale
// fabric mesh: a less spherical rear, with a seam-side diagonal drape.
function shapeLeftLine(p,base){
 if(A.N!==3083||A.F!==5568||A.N0!==16704||base[744*3+1]<1.02||base[744*3+1]>1.04||
    base[996*3+1]<.77||base[996*3+1]>.78)return false;
 const ss=T.MathUtils.smoothstep;
 for(let i=744;i<2075;i++){
  const k=i*3,x=base[k],y=base[k+1],z=base[k+2];
  const hips=ss(y,.713,.830)*(1-ss(y,.919,.981)),rear=ss(-z,.026,.121);
  const out=ss(Math.abs(x),.033,.132);
  p[k]=x*(1-.069*hips*(.47+.53*rear)*out);
  p[k+2]=z+.0235*rear*hips;
  if(y>=.425&&y<=.757){
   const side=x<0?-1:1,heel=ss(y,.428,.526)*(1-ss(y,.629,.743));
   const along=y+.22*side*x+.23*z;
   const crease=(m,w)=>Math.exp(-Math.pow((along-m)/w,2));
   const drape=(side<0?-.0052:.0045)*crease(.517,.031)+.0068*crease(.597,.047)-.0029*crease(.646,.029);
   p[k+2]+=rear*heel*drape;
  }
 }
 return true;
}
function normalFrom(g,p){
 const q=new T.BufferGeometry();
 q.setIndex(g.index);q.setAttribute('position',new T.BufferAttribute(p,3));q.computeVertexNormals();
 return q.attributes.normal.array;
}
export function addObserverWorkwear(root,{l01Fit=false,leftLineCut=false}={}){
 try{
  if(!root||!Number.isSafeInteger(A.N)||A.N<100||A.N>48000||A.rest.length!==10||A.F>40000)return null;
  const raw=bytes(A.mesh),fraw=bytes(A.faces),v=new DataView(raw.buffer),f=new DataView(fraw.buffer);
  if(raw.length!==A.N*20||fraw.length!==A.F*6||A.N0%3||A.N0>A.F*3)return null;
  const p=new Float32Array(A.N*3),n=new Float32Array(A.N*3),col=new Float32Array(A.N*3);
  const j=new Uint8Array(A.N*4),w=new Float32Array(A.N*4),indices=new Uint16Array(A.F*3);
  for(let i=0;i<A.N;i++){
   let b=i*20;
   for(let k=0;k<3;k++){p[i*3+k]=v.getInt16(b+k*2,true)/4096;n[i*3+k]=v.getInt8(b+6+k)/127;col[i*3+k]=raw[b+9+k]/255;}
   let sum=0;
   for(let k=0;k<4;k++){
    const bone=raw[b+12+k],m=raw[b+16+k];if(bone>=A.rest.length)return null;
    j[i*4+k]=bone;w[i*4+k]=m/255;sum+=m;
   }
   if(sum!==255)return null;
  }
  for(let i=0;i<indices.length;i++){indices[i]=f.getUint16(i*2,true);if(indices[i]>=A.N)return null;}
  const inverses=A.rest.map(x=>new T.Matrix4().fromArray(x));
  if(inverses.some(m=>!m.elements.every(Number.isFinite)||Math.abs(m.determinant()-1)>.02))return null;
  const base=l01Fit||leftLineCut?p.slice():null;
  const tailored=l01Fit&&shapeL01(p,j,w,base);
  const leftLine=leftLineCut&&!tailored&&shapeLeftLine(p,base);
  const geom=new T.BufferGeometry();
  geom.setAttribute('position',new T.BufferAttribute(p,3));
  geom.setAttribute('normal',new T.BufferAttribute(n,3));
  geom.setAttribute('color',new T.BufferAttribute(col,3));
  geom.setAttribute('skinIndex',new T.Uint8BufferAttribute(j,4));
  geom.setAttribute('skinWeight',new T.BufferAttribute(w,4));
  if(tailored){
   // The B1 inspector retains his own authored pair of reflective shin
   // bands. Exclude the alternate band faces, not the surrounding cloth.
   const isBand=i=>(i>=2435&&i<2531)||(i>=2891&&i<2987);
   const keep=[];
   for(let i=0;i<indices.length;i+=3){
    const a=indices[i],b=indices[i+1],c=indices[i+2];
    if(isBand(a)&&isBand(b)&&isBand(c))continue;
    keep.push(a,b,c);
   }
   geom.setIndex(new T.Uint16BufferAttribute(keep,1));
  }else geom.setIndex(new T.Uint16BufferAttribute(indices,1));
  if(tailored||leftLine){
   const n0=normalFrom(geom,base),n1=normalFrom(geom,p),q=new T.Vector3();
   // Retain the original sculpted normals outside the reshaped seat and add
   // only the measured local directional change where the dye mesh bent.
   for(let i=744;i<2075;i++){
    const k=i*3;
    if(p[k]===base[k]&&p[k+1]===base[k+1]&&p[k+2]===base[k+2])continue;
    q.set(n[k]+n1[k]-n0[k],n[k+1]+n1[k+1]-n0[k+1],n[k+2]+n1[k+2]-n0[k+2]).normalize();
    q.toArray(n,k);
   }
  }
  const count=geom.index.count;
  geom.addGroup(0,Math.min(A.N0,count),0);if(count>A.N0)geom.addGroup(A.N0,count-A.N0,1);
  const material=[
    new T.MeshStandardMaterial({vertexColors:true,roughness:.82,metalness:.012,side:T.DoubleSide}),
    new T.MeshStandardMaterial({vertexColors:true,roughness:.57,metalness:.13,side:T.DoubleSide})
  ];
  const cloth=new T.SkinnedMesh(geom,material),bones=inverses.map((_,i)=>{
    const bone=new T.Bone();bone.name='tailoring-joint-'+i;bone.matrixAutoUpdate=false;return bone;
  });
  cloth.name='Observer continuous woven cut';cloth.castShadow=cloth.receiveShadow=true;cloth.frustumCulled=false;
  const skeleton=new T.Skeleton(bones,inverses.map(m=>m.clone().invert()));
  root.add(cloth,...bones);
  cloth.bind(skeleton,new T.Matrix4());
  geom.addEventListener('dispose',()=>skeleton.dispose());
  const groups=[];
  function pose(chest,hips,sides){
   // Each entry follows a true articulated group, in root coordinates.
   if(!groups.length){
    groups.push(chest,hips);
    for(const s of sides)groups.push(s.upper,s.fore,s.thigh,s.shin);
   }
   for(let i=0;i<groups.length;i++){
    const b=bones[i];b.matrix.identity();
    for(let g=groups[i];g&&g!==root;g=g.parent){g.updateMatrix();b.matrix.premultiply(g.matrix);}
    b.matrixWorldNeedsUpdate=true;
   }
  }
  return {pose,cloth,l01FitApplied:!!tailored,leftLineCutApplied:!!leftLine};
 }catch(error){
  console.warn('Observer continuous woven cut unavailable; using standard garments.',error);
  return null;
 }
}
