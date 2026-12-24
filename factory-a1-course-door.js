/* Original A1 entrance assembly, model-only. A viewer must explicitly enable
   the teaching portal; neither renderer nor these dimensions affect access. */
export const a1StaffCourse=Object.freeze({
 id:'A1-staff-course', code:'A1', localX:-17.2, faceZ:14,
 opening:2.804, headY:3.115, hinge:.742, hingeDX:1.283,
 leafWidth:1.280, leafBottom:.232, leafTop:2.592,
 rampWidth:2.864, rampStartZ:10.570, rampRiseZ:13.210,
 plateauEndZ:14.445, landingY:.210, swingRadians:1.552,
 section:Object.freeze([[10.570,0],[13.210,.210],[14.445,.210]].map(Object.freeze))
});
const D=a1StaffCourse,clip=x=>Math.min(1,Math.max(0,x));
export function a1CourseSupport(x,z){
  if(!Number.isFinite(x)||!Number.isFinite(z)||Math.abs(x-D.localX)>D.rampWidth/2+.0001)return null;
  if(z<D.rampStartZ||z>16.92)return null;
  if(z<D.rampRiseZ)return D.landingY*clip((z-D.rampStartZ)/(D.rampRiseZ-D.rampStartZ));
  if(z<=15.995)return .210;
  if(z<=16.520)return .120;
  // Only the aligned existing centre strip is walkable here; the wider
  // apron support needs independent outdoor-grade work.
  return Math.abs(x-D.localX)<=.824&&z>=16.500?.032:null;
}
export function a1StaffDoorState(T,hall,{world=false}={}){
  if(hall.code!=='A1'||Math.abs(hall.d/2-D.faceZ)>.001||Math.abs(hall.w*.4+D.localX)>.001)
    throw new Error('A1 staff entrance course geometry requires the measured A1 original grid');
  const group=new T.Group(),g=new T.BoxGeometry(1,1,1),leaves=[];
  group.name=D.id;
  group.position.set((world?hall.x:0)+D.localX,0,(world?hall.z:0)+D.faceZ);
  const std=(name,color,roughness,metalness=0,props={})=>{
    const p=new T.MeshStandardMaterial({name,color,roughness,metalness,envMapIntensity:.55,...props});p.name=name;return p;
  };
  const graphite=std('A1 personnel door / powder coated graphite','#404846',.49,.18),
    stainless=std('A1 personnel door / brushed stainless','#86918d',.37,.63),
    leaf=std('A1 personnel door / folded door skin','#7b8780',.53,.16),
    elastomer=std('A1 personnel door / gasket','#333a35',.75),
    glass=std('A1 personnel door / non-emissive laminated pane','#a1b5af',.26,0,
      {opacity:.22,transparent:true,depthWrite:false,side:T.DoubleSide});
  const bottom=D.leafBottom,top=D.leafTop,H=top-bottom;
  for(const s of [-1,1]){
    const hinge=new T.Group();
    hinge.name=(s<0?'left':'right')+' A1 course personnel leaf';
    hinge.position.set(s*D.hingeDX,0,D.hinge);
    hinge.userData.modelDoor=true;
    group.add(hinge);leaves.push(hinge);
    const add=(u,y,z,w,h,d,material)=>{
      const part=new T.Mesh(g,material);
      part.position.set(-s*u,y,z);part.scale.set(w,h,d);
      part.castShadow=!material.transparent;part.receiveShadow=true;
      part.name=material.name;hinge.add(part);return part;
    };
    const W=D.leafWidth;
    for(const u of [.024,W-.024])add(u,(bottom+top)/2,0,.048,H,.062,graphite);
    add(W/2,bottom+.031,0,W,.062,.062,graphite);
    add(W/2,top-.03,0,W,.06,.062,graphite);
    add(W/2,.469,0,W-.095,.399,.053,leaf);
    add(W/2,.684,0,W-.085,.045,.067,elastomer);
    add(W/2,1.076,0,W-.088,.055,.066,graphite);
    add(W/2,1.605,0,W-.089,1.824,.018,glass);
    add(W/2,.560,.029,W-.112,.014,.020,stainless);
    for(const y of [1.125,1.63]){
      add(W-.123,y,.076,.114,.041,.110,graphite);
      add(W-.104,y,-.065,.113,.04,.104,graphite);
    }
    for(const z of [-.128,.134])add(W-.059,1.373,z,.045,.544,.039,stainless);
    for(const y of [.441,1.203,2.316])add(.009,y,0,.048,.118,.074,stainless);
  }
  let amount=0;
  function setOpenAmount(value){
    if(!Number.isFinite(value))return amount;
    amount=clip(value);
    leaves[0].rotation.y= D.swingRadians*amount;
    leaves[1].rotation.y=-D.swingRadians*amount;
    group.updateMatrixWorld(true);
    return amount;
  }
  function leafFootprints(){
    group.updateMatrixWorld(true);
    // Four corners at floor projection of the conservative finite-thickness
    // envelope of each *transformed* visible leaf including handles.
    return leaves.map((hinge,i)=>{
      const side=i===0?-1:1,W=D.leafWidth;
      const source=D.id+'-'+(i===0?'L':'R');
      return {source,low:bottom,high:top,solid:true,
         hullXZ:[[side*.017,-.151],[-side*W,-.151],[-side*W,.155],[side*.017,.155]].map(([x,z])=>{
           const p=hinge.localToWorld(new T.Vector3(x,0,z));return [p.x,p.z];
         })};
    });
  }
  setOpenAmount(0);
  return {group,leafFootprints,setOpenAmount,get amount(){return amount;}};
}
export function addA1StaffPortalFrame(api,hall){
  const X=hall.x+D.localX,Z=hall.z+D.faceZ;
  const b=(u,y,t,w,h,d,m)=>api.box(X+u,y,Z+t,w,h,d,m);
  const side='#465453',jamb='#7b8681',seal='#262e2b';
  const post=1.340,half=D.opening*.5;
  for(const s of [-1,1]){
    b(s*post,1.653,.180,.111,2.887,1.262,side);
    b(s*(post-.010),1.432,.724,.109,2.445,.123,jamb);
    b(s*1.273,1.432,.722,.026,2.449,.051,seal);
    b(s*(half+.036),1.598,-.405,.073,2.775,.072,jamb);
  }
  b(0,2.647,.609,2.798,.105,.243,side);
  b(0,2.629,.758,2.622,.042,.037,jamb);
  b(0,2.892,.577,2.651,.398,.045,'#5b6964'); // Undivided fixed transom, not a third leaf.
  b(0,3.071,.162,2.805,.094,1.251,side);
}
function makeRamp(T,hall,faces,name){
  const rootX=hall.x+D.localX,w=D.rampWidth/2;
  const points=D.section.map(([z,y])=>[rootX-w,y,hall.z+z,rootX+w,y,hall.z+z]);
  const g=new T.BufferGeometry(),v=[];
  for(const [x,y,z,U,Y,Z] of points)v.push(x,y,z,U,Y,Z);
  if(faces==='side')for(const [x,y,z,U,Y,Z] of points)v.push(x,-.015,z,U,-.015,Z);
  const index=[];
  for(let i=0;i<2;i++){
    const a=2*i,b=a+2;
    if(faces==='deck')index.push(a,b,a+1,b,b+1,a+1);
    else index.push(a,a+6,b,b,a+6,b+6,a+1,b+1,a+7,b+1,b+7,a+7);
  }
  g.name=name;
  g.setAttribute('position',new T.Float32BufferAttribute(v,3));g.setIndex(index);
  const uv=[];
  for(let i=0;i<v.length;i+=3)uv.push((v[i]-rootX)*.6,(v[i+2]-hall.z-D.rampStartZ)*.65);
  g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));g.computeVertexNormals();
  return g;
}
export function addA1StaffPortalGrade(T,api,hall){
  const g=makeRamp(T,hall,'deck','A1 course entry / supported ramp deck');
  g.userData.walkSupport=true;
  api.shape(g,0,0,0,1,1,1,'cement');
  api.shape(makeRamp(T,hall,'side','A1 course entry / ramp upstands'),0,0,0,1,1,1,'cement');
}

// Exact retained approach platform and both real risers. The short course
// entry shaft has an independently validated support/height profile, so a
// capsule may step onto this specific pair; side/control hardware stays solid.
export function addA1StaffCourseSteps(T,api,hall){
  for(const [n,h,z,w,d] of [['landing',.210,1.220,3.950,1.550],['step',.120,2.257,4.170,.526]]){
    const g=new T.BoxGeometry();
    g.name='A1 course entry / existing '+n+' (support)';
    g.userData.walkSupport=true;
    api.shape(g,hall.x+D.localX,h/2,hall.z+D.faceZ+z,w,h,d,'cement');
  }
}
