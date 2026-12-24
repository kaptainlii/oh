/*
 * B2 course model only. Same original southwest staff threshold, same bronze
 * overhead strip and leaf proportions. No access-control/emergency certification.
 */
import {STAFF_COURSE_DOORS} from './factory-staff-course-session.js';
export const b2StaffCourse=Object.freeze({
  ...STAFF_COURSE_DOORS.B2,
  opening:2.812,headY:3.106,hingeDX:1.276,leafWidth:1.274,halfGrade:1.419,
  section:Object.freeze([[11.98,0,1.345],[12.63,.032,1.419],[15.32,.032,1.419],[15.50,.032,.825]].map(Object.freeze))
});
const D=b2StaffCourse,clamp=(n)=>Math.min(1,Math.max(0,n));
function section(z){
  const a=D.section;if(!Number.isFinite(z)||z<a[0][0]||z>a.at(-1)[0])return null;
  let i=0;while(i<a.length-2&&z>a[i+1][0])i++;
  const [q,y,w]=a[i],[r,Y,W]=a[i+1],t=clamp((z-q)/(r-q));
  return [y+(Y-y)*t,w+(W-w)*t];
}
export function b2CourseSupport(x,z){
  const b=section(z);
  return b&&Math.abs(x-D.localX)<=b[1]+.00001?b[0]:null;
}
function mat(T,name,color,roughness,metalness=0,other={}){
  return new T.MeshStandardMaterial({name,color,roughness,metalness,envMapIntensity:.53,...other});
}
export function b2StaffDoorState(T,hall,{world=false}={}){
  if(hall.code!==D.code||hall.x!==D.origin[0]||hall.z!==D.origin[1]||hall.w!==D.grid[0]||hall.d!==D.grid[1])
    throw Error('B2 personnel geometry needs original static hall origin and bay grid');
  const group=new T.Group(),g=new T.BoxGeometry(),leaves=[];
  group.name=D.id;group.position.set((world?hall.x:0)+D.localX,0,(world?hall.z:0)+D.wallZ+D.hingeT);
  const frame=mat(T,'B2 personnel / charcoal powder-coated frame','#383b36',.50,.13);
  const rubber=mat(T,'B2 personnel / braided meeting seal','#2e322f',.77,0);
  const bronze=mat(T,'B2 personnel / warm dark guard rail','#848379',.38,.46);
  const steel=mat(T,'B2 personnel / brushed pull','#9e9e93',.33,.61);
  const glass=mat(T,'B2 personnel / smoke-blue clear laminated glass','#78918f',.23,0,
    {opacity:.275,transparent:true,depthWrite:false,side:T.DoubleSide});
  const W=D.leafWidth,H=D.high-D.low,bodyY=(D.high+D.low)/2;
  for(const s of [-1,1]){
    const hinge=new T.Group();hinge.name=s<0?'B2 staff glass leaf L':'B2 staff glass leaf R';
    hinge.position.x=s*D.hingeDX;group.add(hinge);leaves.push(hinge);
    const b=(u,y,t,w,h,d,m)=>{
      const o=new T.Mesh(g,m);o.position.set(-s*u,y,t);o.scale.set(w,h,d);
      o.name=m.name;o.castShadow=!m.transparent;o.receiveShadow=true;hinge.add(o);
    };
    for(const u of [.027,W-.027])b(u,bodyY,0,.054,H,.061,frame);
    b(W/2,D.low+.058,0,W,.116,.061,frame);
    b(W/2,D.high-.031,0,W,.062,.061,frame);
    b(W/2,1.47,0,W-.084,2.574,.024,glass);
    b(W/2,1.545,.023,W-.095,.073,.036,bronze);
    b(W/2,1.545,-.023,W-.095,.073,.036,bronze);
    // Real thin meeting stile over the centre joint. Closed alpha glass is
    // never navigable; the backed twin rails and staggered seal also block
    // the exact central sightline in the closed-pose geometry check.
    if(s<0)b(W+.006,bodyY,.018,.032,H-.018,.061,rubber);
    for(const t of [-.112,.112]){
      b(W-.125,1.348,t,.041,.637,.040,steel);
      for(const y of [1.073,1.625])b(W-.125,y,t*.62,.044,.047,.101,steel);
    }
    for(const y of [.286,1.551,2.505])b(.001,y,0,.077,.108,.070,bronze);
  }
  let amount=0;
  function setOpenAmount(q){
    if(!Number.isFinite(q))return amount;
    amount=clamp(q);
    leaves[0].rotation.y=1.552*amount;leaves[1].rotation.y=-1.552*amount;
    group.updateMatrixWorld(true);return amount;
  }
  function leafFootprints(){
    group.updateMatrixWorld(true);
    return leaves.map((h,i)=>{
      const side=i===0?-1:1;
      return {source:D.id+(i===0?'-L':'-R'),low:D.low,high:D.high,solid:true,
        hullXZ:[[side*.041,-.143],[-side*(W+.025),-.143],[-side*(W+.025),.143],[side*.041,.143]].map(([a,t])=>{
          const p=h.localToWorld(new T.Vector3(a,0,t));return [p.x,p.z];
        })};
    });
  }
  setOpenAmount(0);return {group,setOpenAmount,leafFootprints,get amount(){return amount;}};
}
export function addB2CourseStaffFrame(api,hall){
  const x=hall.x+D.localX,z=hall.z+D.wallZ;
  const graphite='#42443e',seal='#272c29',bronze='#79796e';
  const b=(u,y,t,w,h,d,m)=>api.box(x+u,y,z+t,w,h,d,m);
  for(const s of [-1,1]){
    // Return the original glazed staff-cassette finish into the wall cut;
    // no new entrance tower, canopy, reader or bright lighting.
    b(s*1.370,1.549,.199,.111,3.032,1.175,graphite);
    b(s*1.348,1.458,.740,.117,2.849,.144,bronze);
    b(s*1.276,1.431,.742,.025,2.805,.080,seal);
  }
  b(0,2.843,.711,2.812,.079,.219,bronze);
  b(0,2.969,.652,2.671,.176,.067,'#575952');
  b(0,3.077,.220,2.812,.056,1.182,graphite);
}
function grade(T,hall,wall,side){
  const positions=[],f=[],uv=[];
  const rootX=hall.x+D.localX;
  const rows=D.section.map(([z,y,w])=>[rootX-w,y,hall.z+z,rootX+w,y,hall.z+z]);
  for(const row of rows)positions.push(...row);
  if(side)for(const [x,y,z,X,Y,Z] of rows)positions.push(x,-.023,z,X,-.023,Z);
  for(let i=0;i<rows.length-1;i++){
    const a=2*i,b=a+2,N=rows.length*2;
    if(!side)f.push(a,b,a+1,b,b+1,a+1);
    else f.push(a,a+N,b,b,a+N,b+N,a+1,b+1,a+N+1,b+1,b+N+1,a+N+1);
  }
  for(let i=0;i<positions.length;i+=3)uv.push((positions[i]-rootX)*.62,(positions[i+2]-wall)*.49);
  const g=new T.BufferGeometry();
  g.setAttribute('position',new T.Float32BufferAttribute(positions,3));g.setIndex(f);
  g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));g.computeVertexNormals();
  g.name='B2 course entry / '+(side?'physical cheek return':'supported landing grade');
  if(!side)g.userData.walkSupport=true;
  return g;
}
export function addB2CourseGrade(T,api,hall){
  const z=hall.z+D.wallZ;
  api.shape(grade(T,hall,z,false),0,0,0,1,1,1,'cement');
  api.shape(grade(T,hall,z,true),0,0,0,1,1,1,'cement');
}

// The ordinary builders consume this capability only after the caller has
// authorized B2 and dynamically loaded its otherwise unused model asset.
export const b2TeachingPortal=Object.freeze({spec:b2StaffCourse,frame:addB2CourseStaffFrame,
  grade:addB2CourseGrade,door:b2StaffDoorState,support:b2CourseSupport});
