/* Authored A2 mesh worn by anonymous slot 0. Rest frames use original metre
   units; original pose, inspection record and pick anchors remain authoritative. */
import * as T from './three.module.min.js';
import {sleeveArchive as A} from './factory-uniform-mesh.js';
function bytes(v){
 const binary=atob(v),out=new Uint8Array(binary.length);
 for(let i=0;i<out.length;i++)out[i]=binary.charCodeAt(i);
 return out;
}
// Rear fluorescent shell only. The palette test excludes the original
// reflective tape and dark jacket; this adds no geometry or texture fetch.
function shadePlayerVest(positions,colors){
 const {smoothstep,clamp}=T.MathUtils;
 const soft=x=>Math.exp(-x*x);
 for(let i=0;i<positions.length;i+=3){
  if(Math.abs(colors[i]*255-75)>.01||Math.abs(colors[i+1]*255-101)>.01||Math.abs(colors[i+2]*255-12)>.01)continue;
  const x=positions[i],y=positions[i+1],z=positions[i+2];
  if(y<1||y>1.5||z>-.023)continue;
  const visible=1-smoothstep(z,-.083,-.023);
  const join=Math.abs(x+.005)-(.132-.018*Math.cos((y-1.08)*6));
  const lap=soft(join/.014);
  const crease=y-(1.094+.054*x+.36*x*x);
  const bend=(soft(crease/.027)-.56*soft((crease-.025)/.032))*
   (.32+.68*smoothstep(Math.abs(x),.026,.162));
  const yoke=y-(1.386+.065*x+.29*x*x);
  const panel=soft(yoke/.010)-.44*soft((yoke-.012)/.015);
  const irregular=.017*Math.sin(42*x+9*y)*Math.sin(37*y+6*x);
  const tint=1+visible*clamp(-.092*lap-.079*bend-.096*panel+irregular,-.17,.028);
  colors[i]*=tint;colors[i+1]*=tint;colors[i+2]*=tint;
 }
}
// Narrow the inflated mid-sleeve around the authored arm line, blending
// to the unmodified shoulder and glove. Retargeting and bone lengths stay
// unchanged; the A2 inspector still uses the unmodified authored archive.
function fitPlayerSleeves(p,n,j,w){
 const {clamp,smoothstep}=T.MathUtils;
 for(let i=0;i<p.length/3;i++){
  const k=i*3,x=p[k],y=p[k+1],z=p[k+2];
  if(y<=1.152||y>=1.405||Math.abs(x)<.121)continue;
  const arm=x<0?2:6,shoulder=A.rest[arm],elbow=A.rest[arm+1];
  let influence=0;
  for(let m=i*4;m<i*4+4;m++)if(j[m]===arm||j[m]===arm+1)influence+=w[m];
  const t=clamp((y-elbow[13])/(shoulder[13]-elbow[13]),0,1);
  const cx=elbow[12]+(shoulder[12]-elbow[12])*t,cz=elbow[14]+(shoulder[14]-elbow[14])*t;
  const dx=x-cx,dz=z-cz;
  const feed=smoothstep(influence,.37,.83)*smoothstep(Math.abs(x),.121,.178)*
    smoothstep(y,1.152,1.231)*(1-smoothstep(y,1.298,1.405))*
    (1-smoothstep(Math.abs(dz),.094,.169));
  const sx=1-.19*feed,sz=1-.105*feed;
  p[k]=x+dx*(sx-1);p[k+2]=z+dz*(sz-1);
  // Apply inverse local scale to preserve the authored seam/shading normals.
  const nx=n[k]/sx,ny=n[k+1],nz=n[k+2]/sz,len=Math.hypot(nx,ny,nz);
  if(feed&&len>.001){n[k]=nx/len;n[k+1]=ny/len;n[k+2]=nz/len;}
 }
}
export function addAuthoredUniform(root,{playerCollar=false}={}){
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
  // The checked A2 archive has independent chest-bound jacket collar and
  // neck islands. Only the playable rig needs a moving bridge to its head.
  let replaceCollar=playerCollar&&A.N===12107&&A.F===22636&&A.N0===63804;
  const first=3696*3,end=4488*3;
  if(replaceCollar){
    for(let i=0;i<indices.length&&replaceCollar;i++){
      const oldIsland=indices[i]>=1892&&indices[i]<=2375;
      if(oldIsland!==(i>=first&&i<end))replaceCollar=false;
    }
  }
  const trim=replaceCollar?end-first:0;
  const kept=replaceCollar?new Uint16Array(indices.length-trim):indices;
  if(replaceCollar){kept.set(indices.subarray(0,first));kept.set(indices.subarray(end),first);}
  if(playerCollar&&root.userData.walkAvatar===true&&A.N===12107&&A.F===22636){
    fitPlayerSleeves(p,n,j,w);
    shadePlayerVest(p,col);
  }
  const geom=new T.BufferGeometry();
  geom.setAttribute('position',new T.BufferAttribute(p,3));
  geom.setAttribute('normal',new T.BufferAttribute(n,3));
  geom.setAttribute('color',new T.BufferAttribute(col,3));
  geom.setAttribute('skinIndex',new T.Uint8BufferAttribute(j,4));
  geom.setAttribute('skinWeight',new T.BufferAttribute(w,4));
  geom.setIndex(new T.Uint16BufferAttribute(kept,1));
  const clothEnd=A.N0-trim;
  geom.addGroup(0,clothEnd,0);geom.addGroup(clothEnd,kept.length-clothEnd,1);
  const material=[
    new T.MeshStandardMaterial({vertexColors:true,roughness:.82,metalness:.012,side:T.DoubleSide}),
    new T.MeshStandardMaterial({vertexColors:true,roughness:.57,metalness:.13,side:T.DoubleSide})
  ];
  const cloth=new T.SkinnedMesh(geom,material),bones=inverses.map((_,i)=>{
    const bone=new T.Bone();bone.name='tailoring-joint-'+i;bone.matrixAutoUpdate=false;return bone;
  });
  cloth.name='A2-W01 authored workwear';cloth.castShadow=cloth.receiveShadow=true;cloth.frustumCulled=false;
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
  return {pose,cloth,replaceCollar};
 }catch(error){
  console.warn('A2 workwear unavailable; using standard garments.',error);
  return null;
 }
}
