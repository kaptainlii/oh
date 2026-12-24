/* Original low-poly coat worn only by the untracked registration visitor. Rest frames use original metre
   units; original pose, inspection record and pick anchors remain authoritative. */
import * as T from './three.module.min.js';
import {sleeveArchive as A} from './factory-visitor-garment-mesh.js';
function bytes(v){
 const binary=atob(v),out=new Uint8Array(binary.length);
 for(let i=0;i<out.length;i++)out[i]=binary.charCodeAt(i);
 return out;
}
export function addVisitorGarment(root){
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
  const geom=new T.BufferGeometry();
  geom.setAttribute('position',new T.BufferAttribute(p,3));
  geom.setAttribute('normal',new T.BufferAttribute(n,3));
  geom.setAttribute('color',new T.BufferAttribute(col,3));
  geom.setAttribute('skinIndex',new T.Uint8BufferAttribute(j,4));
  geom.setAttribute('skinWeight',new T.BufferAttribute(w,4));
  geom.setIndex(new T.Uint16BufferAttribute(indices,1));
  geom.addGroup(0,A.N0,0);if(indices.length>A.N0)geom.addGroup(A.N0,indices.length-A.N0,1);
  const material=[
    new T.MeshStandardMaterial({vertexColors:true,roughness:.82,metalness:.012,side:T.DoubleSide}),
    new T.MeshStandardMaterial({vertexColors:true,roughness:.57,metalness:.13,side:T.DoubleSide})
  ];
  const cloth=new T.SkinnedMesh(geom,material),bones=inverses.map((_,i)=>{
    const bone=new T.Bone();bone.name='tailoring-joint-'+i;bone.matrixAutoUpdate=false;return bone;
  });
  cloth.name='Registration charcoal windbreaker & twill';cloth.castShadow=cloth.receiveShadow=true;cloth.frustumCulled=false;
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
  return {pose,cloth};
 }catch(error){
  console.warn('Visitor garment unavailable; using standard garments.',error);
  return null;
 }
}
