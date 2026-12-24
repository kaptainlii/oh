import * as T from './three.module.min.js';

/* A3's existing south-west pedestrian recess. Optional teaching model only.
   It does not confer plant access, establish an escape route or affect records. */
const spec=Object.freeze({id:'A3-staff-course',code:'A3',localX:-17.2,faceZ:14,
  opening:2.804,headY:3.115,hinge:.742,hingeDX:1.283,
  leafWidth:1.28,leafBottom:.232,leafTop:2.592,swingRadians:1.552,
  halfGrade:1.432,landing:.210,start:10.570,rise:13.210,end:14.445});
const D=spec,clamp=(n)=>Math.max(0,Math.min(1,n));
function support(x,z){
  if(!Number.isFinite(x)||!Number.isFinite(z)||Math.abs(x-D.localX)>D.halfGrade+.0001||z<D.start)return null;
  if(z<D.rise)return D.landing*clamp((z-D.start)/(D.rise-D.start));
  if(z<=15.995)return .210;
  if(z>=16.000&&z<=16.520)return .120;
  return null;
}
function door(T,hall,{world=false}={}){
  if(hall.code!=='A3'||hall.x!==57||hall.z!==-31||hall.w!==43||hall.d!==28)
    throw new Error('A3 personnel model requires the surveyed facade grid');
  const group=new T.Group(),box=new T.BoxGeometry(),leaves=[];
  group.name=D.id;
  group.position.set((world?hall.x:0)+D.localX,0,(world?hall.z:0)+D.faceZ);
  const m=(name,color,roughness,metalness=0,extra={})=>new T.MeshStandardMaterial({
    name:'A3 personnel door / '+name,color,roughness,metalness,envMapIntensity:.55,...extra});
  const stile=m('aged dark satin frame','#46504b',.52,.21),
    steel=m('brushed work handles','#929c95',.39,.61),
    kickoff=m('folded service green kick plate','#63766d',.57,.18),
    gasket=m('weather seal','#2d3531',.83),
    pane=m('unlit glazed leaf','#aec2b8',.24,0,
      {side:T.DoubleSide,opacity:.23,transparent:true,depthWrite:false});
  const W=D.leafWidth,H=D.leafTop-D.leafBottom,Y=(D.leafTop+D.leafBottom)*.5;
  for(const side of [-1,1]){
    const leaf=new T.Group();
    leaf.name=(side<0?'left':'right')+' A3 course personnel leaf';
    leaf.position.set(side*D.hingeDX,0,D.hinge);leaf.userData.modelDoor=true;
    group.add(leaf);leaves.push(leaf);
    const part=(u,y,z,w,h,d,mat)=>{
      const mesh=new T.Mesh(box,mat);mesh.position.set(-side*u,y,z);mesh.scale.set(w,h,d);
      mesh.castShadow=!mat.transparent;mesh.receiveShadow=true;mesh.name=mat.name;leaf.add(mesh);
    };
    for(const u of [.026,W-.026])part(u,Y,0,.052,H,.064,stile);
    part(W/2,D.leafBottom+.033,0,W,.066,.065,stile);
    part(W/2,D.leafTop-.032,0,W,.064,.064,stile);
    part(W/2,.474,0,W-.099,.416,.055,kickoff);
    part(W/2,.704,0,W-.092,.044,.068,gasket);
    part(W/2,1.085,0,W-.092,.066,.059,stile);
    part(W/2,1.632,0,W-.101,1.839,.018,pane);
    part(W/2,.478,.033,W-.133,.024,.015,steel);
    for(const z of [-.126,.132]){
      for(const y of [1.155,1.625])part(W-.112,y,z*.56,.097,.044,.134,stile);
      part(W-.056,1.39,z,.044,.551,.036,steel);
    }
    for(const y of [.410,1.225,2.355])part(.012,y,0,.054,.126,.074,steel);
  }
  let amount=0;
  function setOpenAmount(n){
    if(!Number.isFinite(n))return amount;
    amount=clamp(n);
    leaves[0].rotation.y=D.swingRadians*amount;leaves[1].rotation.y=-D.swingRadians*amount;
    group.updateMatrixWorld(true);return amount;
  }
  function leafFootprints(){
    group.updateMatrixWorld(true);
    return leaves.map((leaf,i)=>{
      const s=i===0?-1:1;
      return {source:D.id+'-'+(i===0?'L':'R'),low:D.leafBottom,high:D.leafTop,solid:true,
        hullXZ:[[s*.017,-.151],[-s*W,-.151],[-s*W,.155],[s*.017,.155]].map(([x,z])=>{
          const p=leaf.localToWorld(new T.Vector3(x,0,z));return [p.x,p.z];
        })};
    });
  }
  setOpenAmount(0);
  return {group,leafFootprints,setOpenAmount,get amount(){return amount;}};
}
function frame(api,hall){
  const x=hall.x+D.localX,z=hall.z+D.faceZ;
  const put=(a,y,t,w,h,l,m)=>api.box(x+a,y,z+t,w,h,l,m);
  for(const s of [-1,1]){
    put(s*1.35,1.655,.177,.097,2.887,1.218,'#46564e');
    put(s*1.338,1.435,.723,.106,2.447,.125,'#74827a');
    put(s*1.282,1.432,.728,.019,2.42,.046,'#28332d');
    put(s*1.435,1.591,-.369,.063,2.761,.068,'#74827a');
  }
  put(0,2.652,.614,2.8,.108,.226,'#46564e');
  put(0,2.899,.587,2.654,.386,.045,'#56695f');
  put(0,3.066,.182,2.803,.097,1.205,'#46564e');
  a3FrameReturns(api,x,z);
}

// New pressed liners only on the original deep jamb solids and fixed
// transom. They do not touch the animated leaves or represent an extra door.
function a3FrameReturns(api,x,z){
  const pos=[],rgb=[],ids=[],color=new T.Color();
  function quad(a,b,c,d,tint,reverse=false){
    const i=pos.length/3;pos.push(...a,...b,...c,...d);
    color.set(tint);
    for(let j=0;j<4;j++)rgb.push(color.r,color.g,color.b);
    if(reverse)ids.push(i,i+2,i+1,i,i+3,i+2);
    else ids.push(i,i+1,i+2,i,i+2,i+3);
  }
  // Inward projection no greater than 6 mm, and always behind the leaf
  // hardware. Four shallow sheet returns give the .99 m inner depth a seam.
  const jamb=[
    [-.351,.002,'#8d9894'],[-.308,.006,'#a4ada7'],
    [-.263,.004,'#6e7e79'],[.026,.004,'#8b9791'],
    [.062,.006,'#919e98'],[.407,.005,'#87948e'],
    [.445,.002,'#647470'],[.481,.003,'#899792'],
    [.627,.005,'#a1ada6'],[.663,.002,'#76847e']
  ];
  for(const s of [-1,1])for(let j=1;j<jamb.length;j++){
    const [a,u,tint]=jamb[j-1],[b,v]=jamb[j];
    const P=(y,d,t)=>[s*(1.3015-d),y,t];
    quad(P(.267,u,a),P(2.604,u,a),P(2.604,v,b),P(.267,v,b),tint,s===1);
  }
  // Both faces of the fixed infill: recess a muted enamel panel in a thin
  // folded perimeter. No luminous decal or open glazing added above the leaf.
  for(const [face,t] of [[1,.612],[-1,.562]]){
    const Q=(a,y,d)=>[a,y,t+face*d];
    for(const [a,b] of [[-1.268,-.007],[.007,1.268]]){
      const y0=2.733,y1=3.005,edge=.024;
      const o=[Q(a,y0,0),Q(b,y0,0),Q(b,y1,0),Q(a,y1,0)];
      const k=[Q(a+edge,y0+edge,.009),Q(b-edge,y0+edge,.009),
        Q(b-edge,y1-edge,.009),Q(a+edge,y1-edge,.009)];
      const p=[Q(a+edge+.009,y0+edge+.009,.003),Q(b-edge-.009,y0+edge+.009,.003),
        Q(b-edge-.009,y1-edge-.009,.003),Q(a+edge+.009,y1-edge-.009,.003)];
      for(let j=0;j<4;j++){
        const l=(j+1)%4;
        quad(o[j],o[l],k[l],k[j],j===2?'#a5b1ad':'#778984',face<0);
        quad(k[j],k[l],p[l],p[j],'#526763',face<0);
      }
      quad(...p,face>0?'#758b8b':'#697e79',face<0);
    }
  }
  const skin=new T.BufferGeometry();
  skin.name='A3 course entry / folded jamb and fixed transom facings';
  skin.userData.doorFinishOnly=true;
  skin.userData.a3FrameLinerOnly=true;
  skin.setAttribute('position',new T.Float32BufferAttribute(pos,3));
  skin.setAttribute('color',new T.Float32BufferAttribute(rgb,3));
  skin.setIndex(ids);skin.computeVertexNormals();
  const steel=new T.MeshStandardMaterial({vertexColors:true,roughness:.63,metalness:.22,envMapIntensity:.51});
  api.shape(skin,x,0,z,1,1,1,steel);
}
function grade(T,api,hall){
  const x=hall.x+D.localX,z=hall.z,span=D.halfGrade;
  const v=[[D.start,0],[D.rise,D.landing],[D.end,D.landing]]
    .flatMap(([t,y])=>[x-span,y,z+t,x+span,y,z+t]);
  const deck=new T.BufferGeometry();
  deck.name='A3 course entry / true continuous inner ramp';
  deck.userData.walkSupport=true;
  deck.setAttribute('position',new T.Float32BufferAttribute(v,3));
  deck.setAttribute('uv',new T.Float32BufferAttribute([0,0,1.7,0,0,1.6,1.7,1.6,0,2.35,1.7,2.35],2));
  deck.setIndex([0,2,1,2,3,1,2,4,3,4,5,3]);deck.computeVertexNormals();
  api.shape(deck,0,0,0,1,1,1,'cement');
  // Keep the *same* sloped riser and world UVs. On its shallow toe only,
  // a lateral ankle-high step can join the same already-connected aisle.
  // Split along one station, with interpolated original UVs and no raised
  // surface, protective post, outer landing or clearance removed.
  const vertices=[...v,...v.map((p,i)=>i%3===1?-.017:p)];
  const uv=[0,0,0,0,1.6,.13,1.6,.13,2.35,.13,2.35,.13,0,0,0,0,1.6,0,1.6,0,2.35,0,2.35,0];
  const faces=[0,6,2,2,6,8,1,3,7,3,9,7,2,8,4,4,8,10,3,5,9,5,11,9];
  const toeHeight=.104;
  const cut=z+D.start+(D.rise-D.start)*toeHeight/D.landing;
  const vertex=i=>[...vertices.slice(3*i,3*i+3),...uv.slice(2*i,2*i+2)];
  function half(low){
    const p=[],uv0=[],inside=a=>low?a[2]<=cut:a[2]>=cut;
    for(let i=0;i<faces.length;i+=3){
      const tri=faces.slice(i,i+3).map(vertex),poly=[];
      let a=tri[2];
      for(const b of tri){
        if(inside(a)!==inside(b)){
          const u=(cut-a[2])/(b[2]-a[2]);
          poly.push(a.map((v,j)=>v+(b[j]-v)*u));
        }
        if(inside(b))poly.push(b);
        a=b;
      }
      for(let k=1;k+1<poly.length;k++)for(const f of [poly[0],poly[k],poly[k+1]]){
        p.push(...f.slice(0,3));uv0.push(...f.slice(3));
      }
    }
    const g=new T.BufferGeometry();
    g.name='A3 course entry / '+(low?'shallow approach riser':'solid ramp side risers');
    if(low)g.userData.walkSupport=true;
    g.setAttribute('position',new T.Float32BufferAttribute(p,3));
    g.setAttribute('uv',new T.Float32BufferAttribute(uv0,2));g.computeVertexNormals();
    api.shape(g,0,0,0,1,1,1,'cement');
  }
  half(true);half(false);
}
function steps(T,api,hall){
  // The existing A3 two slabs are kept verbatim. Only the course approach
  // registers their top surface as footing, not as a static capsule wall.
  for(const [name,y,t,w,l] of [['landing',.210,1.22,3.95,1.55],['step',.120,2.26,4.17,.52]]){
    const mesh=new T.BoxGeometry();
    mesh.name='A3 course entry / original '+name;
    mesh.userData.walkSupport=true;
    api.shape(mesh,hall.x+D.localX,y*.5,hall.z+D.faceZ+t,w,y,l,'cement');
  }
}
export const a3TeachingPortal=Object.freeze({spec,support,door,frame,grade,steps});
