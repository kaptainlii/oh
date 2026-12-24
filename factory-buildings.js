import * as THREE from './three.module.min.js';
import {addB2Guard} from './factory-b2-guard.js';
import {addMillPortal,addMillFascia} from './factory-a1-entry.js';
import {addAssemblyFacade} from './factory-b1-entry.js';
import {addA201Curtain} from './factory-a2-01-curtain.js';
import {addW01ExteriorJoint,addW01Riser,addW01VisibleHood} from './factory-a2-workcell.js';
import {addWeldHeader} from './factory-a2-weld-header.js';
import {a1StaffCourse,addA1StaffPortalFrame,addA1StaffPortalGrade,addA1StaffCourseSteps} from './factory-a1-course-door.js';

/**
 * Five original factory shells. All dimensions are in metres, including the
 * depth of the loading bays. The caller batches like materials and owns GPU
 * resources. No employee data or company identifiers go onto textures.
 */
// A2 uses one structural grid and the same threshold in both scene origins.
// t=0 is the outside face of the cladding. Positive t points into the yard.
export const weldFront=Object.freeze({bays:5,doors:Object.freeze([1,3]),open:3,width:5.8,head:4.82,drop:.68});

/* Render-only pressed faces on the open A2–02 loading shutter.
 * The old slab, rib boxes, bottom seal and operating envelope stay in place.
 * Model metres, positive t toward the yard. No texture or lighting work. */
function addA202CurtainFinish(T, shape, x, z, { width, head, drop }) {
  const g = new T.BufferGeometry();
  const xyz = [], colours = [], ix = [];
  const ink = new T.Color();
  // Stop short of the existing dark ribs and bottom seal. The 16 mm shallow
  // relief occurs mid-panel, not at a seam or in the clear opening.
  const runs = [[.014, .158], [.186, .330], [.358, .502], [.530, drop - .075]];
  const face = (side, a, b, z0, z1, c0, c1) => {
    const j = xyz.length / 3;
    const half = (width - .152) / 2;
    xyz.push(-half, head - a, z0, half, head - a, z0,
             -half, head - b, z1, half, head - b, z1);
    for (const c of [c0, c0, c1, c1]) {
      ink.set(c);
      colours.push(ink.r, ink.g, ink.b);
    }
    if (side > 0) ix.push(j, j+2, j+1, j+1, j+2, j+3);
    else ix.push(j, j+1, j+2, j+1, j+3, j+2);
  };
  for (const side of [-1, 1]) {
    // These are the faces of the retained 143 mm visible backing box.
    const backing = -.134 + side * (.143 / 2);
    for (const [a, b] of runs) {
      const span = b - a;
      const ys = [0, .11, .326, .715, .91, 1].map(f => a + f * span);
      const depth = span < .10 ? .78 : 1; // shortened exposed bottom panel
      const relief = [.0025, .006, .0175, .016, .006, .0025].map(v => .0025 + depth * (v - .0025));
      const paint = ['#737d7f', '#7a8487', '#879194', '#828c90', '#778285', '#737d7f'];
      for (let i = 0; i < ys.length - 1; i++) {
        face(side, ys[i], ys[i+1], backing + side * relief[i],
             backing + side * relief[i+1], paint[i], paint[i+1]);
      }
    }
  }
  g.setAttribute('position', new T.Float32BufferAttribute(xyz, 3));
  g.setAttribute('color', new T.Float32BufferAttribute(colours, 3));
  g.setIndex(ix);
  g.computeVertexNormals();
  g.computeBoundingSphere();
  g.name = 'A2-02 curtain / pressed galvanized facing';
  // All active outdoor, indoor and A2 hand-off collision indices explicitly
  // skip this flag. Only the old authored opening supports and blocks travel.
  g.userData.doorFinishOnly = true;
  const satin = new T.MeshStandardMaterial({
    name: g.name, vertexColors: true, metalness: .32, roughness: .57,
    envMapIntensity: .63,
  });
  shape(g, x, 0, z, 1, 1, 1, satin);
}

// Visual facing for the existing A2–02 drain. Keep its original solid box
// as the footing substrate; the separate thin bars depict the covered drain
// without changing the walkable surface, modelling open holes or adding water.
function a2DrainFacing(api,x,z,width){
  const source=new THREE.BoxGeometry(),points=[],normals=[],inks=[],ix=[];
  const p=source.getAttribute('position'),n=source.getAttribute('normal');
  const matte=new THREE.Color(),row=width/6;
  function bar(x0,z0,w,d,ink){
    const j=points.length/3;
    matte.set(ink);
    for(let i=0;i<p.count;i++){
      points.push(x0+p.getX(i)*w,p.getY(i)*.003,z0+p.getZ(i)*d);
      normals.push(n.getX(i),n.getY(i),n.getZ(i));
      inks.push(matte.r,matte.g,matte.b);
    }
    for(const i of source.index.array)ix.push(j+i);
  }
  for(const side of [-1,1]){
    bar(0,side*.101,width-.034,.028,'#747b78');
    bar(side*(width/2-.025),0,.018,.221,'#67716e');
  }
  for(let i=0;i<6;i++){
    const mid=(i-2.5)*row;
    for(const edge of [-1,1])
      bar(mid+edge*(row/2-.032),0,.023,.176,'#606a68');
    for(let j=-6;j<=6;j++)
      bar(mid+j*(row-.14)/12,0,.030,.173,j%3?'#5e6765':'#68716d');
  }
  source.dispose();
  const g=new THREE.BufferGeometry();
  g.name='A2-02 / grounded sectional drain facing';
  g.userData.walkSupport=true;
  for(const [key,data] of [['position',points],['normal',normals],['color',inks]])
    g.setAttribute(key,new THREE.Float32BufferAttribute(data,3));
  g.setIndex(ix);
  // Full-opacity visual material: like other yard decals, the outdoor
  // walking index ignores it and still samples only the existing base.
  const m=new THREE.MeshStandardMaterial({vertexColors:true,roughness:.65,metalness:.39,envMapIntensity:.62,
    transparent:true,opacity:1,depthWrite:true});
  m.name=g.name;
  api.shape(g,x,.0386,z,1,1,1,m);
}

// Dry construction joint and wheel polish on the authored A2–02 apron.
// Both the yard and hall share these local metre coordinates. A thin
// multiplicative finish keeps existing concrete grain, light, and footing.
function a2ApronFinish(api,x,z){
  const g=new THREE.BufferGeometry(),v=[],ink=[],ix=[];
  function ribbon(points,widths,shades,across){
    const start=v.length/3,n=widths.length;
    for(const [u,t,strength] of points)for(let j=0;j<n;j++){
      v.push(u+(across?widths[j]:0),0,t+(across?0:widths[j]));
      const k=1-strength*(1-shades[j]);
      ink.push(k,k,k);
    }
    for(let i=1;i<points.length;i++)for(let j=1;j<n;j++){
      const a=start+(i-1)*n+j-1,b=a+1,c=a+n,d=c+1;
      if(across)ix.push(a,c,b,b,c,d);else ix.push(a,b,c,b,d,c);
    }
  }
  const edge=3.48;
  // One flush construction joint near the road interface. The shared
  // concrete texture already has its own scoring; do not overlay a grid.
  const t=7.84,cut=[-.031,-.014,-.005,.005,.014,.031],tone=[1,.92,.74,.72,.92,1];
  ribbon([[-edge,t,0],[-edge+.19,t,.83],[-.30,t-.006,1],
    [2.04,t+.005,.81],[edge-.18,t,.83],[edge,t,0]],cut,tone,false);
  for(const side of [-1,1]){
    // Align with the inner slab's ±.71 m wheel traces. Break at the
    // actual runoff grate; leave the steel and yellow guide lines alone.
    for(const [a,b] of [[1.06,2.42],[2.57,3.29],[3.75,5.42],[5.89,6.99]]){
      const d=b-a, drift=t=>side*.71+.034*Math.sin(.91*t+side*.6);
      ribbon([[drift(a),a,0],[drift(a+.19*d),a+.19*d,.78],
        [drift(a+.49*d),a+.49*d,.61],[drift(a+.75*d),a+.75*d,.91],[drift(b),b,0]],
        [-.164,-.106,-.052,.035,.096,.167],[1,.98,.84,.81,.95,1],true);
    }
  }
  g.setAttribute('position',new THREE.Float32BufferAttribute(v,3));
  g.setAttribute('color',new THREE.Float32BufferAttribute(ink,3));g.setIndex(ix);
  g.computeVertexNormals();g.computeBoundingBox();
  g.name='A2–02 apron / dry saw cuts and wheel polish';
  g.userData.doorFinishOnly=true;
  const finish=new THREE.MeshBasicMaterial({name:g.name,vertexColors:true,
    transparent:true,blending:THREE.MultiplyBlending,depthWrite:false,toneMapped:false,fog:false});
  api.shape(g,x,.0013,z,1,1,1,finish);
}

export function weldDocks(api,hall,local=false){
  const grid=weldFront,bay=hall.w/grid.bays,H=grid.head,W=grid.width,D=hall.d/2;
  const x=local?0:hall.x,z=(local?0:hall.z)+D;
  const {low,high}=weldBelt(hall);
  const iron='#414b50',steel='#818a8d',seal='#222728',yellow='#dc9a35',light='#dad8c9';
  const b=(u,y,t,...p)=>api.box(x+u,y,z+t,...p);
  const v=(u,y,t,...p)=>api.cyl(x+u,y,z+t,...p);
  const p=(u,y,t,U,Y,T,...rest)=>api.beam(x+u,y,z+t,x+U,Y,z+T,...rest);
  const s=(u,y,t,...rest)=>api.sign(x+u,y,z+t,...rest);
  const a=(u,t,w,d,opacity)=>api.shade(x+u,z+t,w,d,opacity,.022);
  for(const i of grid.doors){
    const u=(i+.5)*bay-hall.w/2,open=i===grid.open;
    const number='A2-0'+(grid.doors.indexOf(i)+1);
    // Unchanged shutter, with a true upper aperture instead of a sheet behind each pane.
    b(u,(low+H)/2,-.18,bay,low-H,.36,'wall');
    b(u,(hall.h+high)/2,-.18,bay,hall.h-high,.36,'wall');
    // Perimeter angle, compressible weather seal and recessed guide channel.
    for(const q of [-1,1]){
      const side=u+q*(bay+W)/4,j=u+q*W/2;
      b(side,H/2,-.18,(bay-W)/2,H,.36,'wall');
      b(side,.57,.06,(bay-W)/2,1.14,.16,'cement');
      b(side,1,-.383,(bay-W)/2,2,.062,'#425561');
      b(j+.068*q,H/2,-.105,.253,H,.632,iron);
      b(j-.062*q,H/2,.19,.093,H,.177,seal);
      b(j-.041*q,H/2,-.104,.09,H,.348,'metal');
      if(open){
        // Galvanised wear strips and recessed fasteners on the guide return.
        for(const t of [-.232,.013])b(j-.09*q,H/2,t,.011,H,.013,iron);
        for(const y of [.2,.76,1.32,1.88,2.44,3,3.56]){
          v(j-.088*q,y,-.107,.035,.009,iron,0,0,Math.PI/2,.035,20);
          v(j-.098*q,y,-.107,.023,.018,'metal',0,0,Math.PI/2,.023,6);
          v(j-.108*q,y,-.107,.011,.004,seal,0,0,Math.PI/2,.011,6);
        }
        for(const [t,y,len] of [[-.148,1.7,.47],[-.141,1.57,.238],[-.208,1.91,.173],[-.028,1.35,.22]])
          b(j-.087*q,y,t,.003,len,.002,steel);
      }
      b(j-.076*q,H/2,-.365,.071,H,.182,seal);
      b(j+.028*q,H/2,-.457,.291,H,.051,steel);
      b(j+.07*q,.58,.223,.218,1.16,.054,'#505555');
      for(const t of [.19,-.51]){
        for(let n=0;n<7;n++)v(j+.147*q,.237+n*.714,t,.021,.065,'metal',Math.PI/2,0,0,.021,6);
      }
      const bollard=j+q*.27;
      v(bollard,.68,1.07,.115,1.332,yellow,0,0,0,.115,24);
      for(const y of [.445,.905])v(bollard,y,1.07,.117,.247,seal,0,0,0,.117,24);
      v(bollard,1.36,1.07,.115,.038,'#d4a757',0,0,0,.089,24);
      b(bollard,.036,1.07,.38,.072,.38,iron);
      for(const r of [-.141,.141])for(const t of [-.141,.141])
        v(bollard+r,.086,1.07+t,.022,.032,'metal',0,0,0,.022,6);
      a(bollard,1.07,1.36,1.16,.84);
      a(j,-.21,1.15,1.56,.7);
      b(j+q*.52,3.51,.117,.203,.49,.211,seal);
      v(j+q*.52,3.52,.241,.072,.069,open?'#7bce94':'#ce6643',Math.PI/2);
    }
    // Sectional shutter slats and rolled housing, with motor and bearing plates.
    const curtain=open?grid.drop:H;
    b(u,H+.06,.046,W+.37,.265,.35,iron);
    // Same static closed opening in the interior and exterior coordinate
    // systems. Open A2–02 retains its original unobstructed lower envelope.
    if(!open&&number==='A2-01')addA201Curtain(THREE,api.shape,x+u,z);
    else{
      // The open A2-02 rubber seal already defines the 4.14 m opening.
      // Keep its underside out of the same depth plane as the steel backing.
      const clearSeal=open&&number==='A2-02'?.002:0;
      b(u,H-(curtain-clearSeal)/2,-.134,W-.12,curtain-clearSeal,.143,steel);
      for(let j=1;j<curtain/.172;j++){
        const y=H-.172*j;
        for(const t of [-.208,-.06])b(u,y,t,W-.13,.022,.024,iron);
      }
      if(open&&number==='A2-02')addA202CurtainFinish(THREE,api.shape,x+u,z,{width:W,head:H,drop:curtain});
    }
    b(u,H-curtain+.036,-.136,W-.146,.072,.198,seal);
    v(u,H+.09,-.737,.317,W+.23,'metal',0,0,Math.PI/2,.317,26);
    for(const q of [-1,1]){
      b(u+q*(W/2+.097),H+.057,-.704,.082,.75,.726,iron);
      for(const k of [.31,1.82])v(u+q*k,H+.09,-.737,.325,.051,steel,0,0,Math.PI/2,.325,26);
    }
    v(u+W/2+.469,H+.09,-.737,.203,.65,iron,0,0,Math.PI/2,.203,18);
    for(let k=0;k<6;k++)v(u+W/2+.301+k*.07,H+.09,-.737,.231,.018,steel,0,0,Math.PI/2,.231,18);
    const ctl=u+W/2+.59;
    p(ctl,1.71,-.45,ctl,H-.05,-.45,.026,seal);
    b(ctl,1.469,-.481,.283,.49,.19,'#afa995');
    for(let k=0;k<3;k++)v(ctl,1.34+.13*k,-.593,.048,.073,[seal,'#b8472e','#2e7e57'][k],Math.PI/2);
    // Insulated canopy. Cross brace, rain gutter, light bar and engraved bay plate.
    b(u,5.31,1.59,W+1.32,.183,3.39,iron);
    b(u,5.45,1.59,W+1.32,.12,3.39,'roof');
    if(open){
      // The A2–02 eave ends in a dry folded tray, not a painted solid
      // block. Retain the original face datum and front projection. The
      // tray returns under the existing roof sheet at t≈3.285; its outside
      // edge, slim coated underfold, and sealed bay joints are real faces.
      const tray=lip([
        [-.105,-.178],[-.105,.040],[-.087,.059],[.169,.059],[.18,.047],
        [.179,.031],[.160,.039],[-.069,.039],[-.087,.024],[-.087,-.156],
        [-.057,-.166],[.113,-.166],[.113,-.182],[-.071,-.182],
      ],'A2–02 canopy / folded eaves tray');
      const underfold=lip([
        [-.177,-.169],[-.177,.022],[-.153,.049],[-.088,.049],[-.088,.034],
        [-.147,.034],[-.161,.015],[-.161,-.169],
      ],'A2–02 canopy / folded coated under-edge');
      const span=W+1.32,bayPitch=span/3;
      for(let j=-1;j<=1;j++){
        const mid=u+j*bayPitch;
        api.shape(tray,x+mid,5.34,z+3.32,bayPitch-.012,1,1,'#858e8b');
        api.shape(underfold,x+mid,5.34,z+3.32,bayPitch-.012,1,1,hall.accent);
      }
      for(const t of [-.5,.5]){
        // Seal beneath each folded joint; this is not an open roof seam.
        const j=u+t*bayPitch;
        b(j,5.249,3.262,.082,.018,.223,'#525d5d');
        b(j,5.365,3.353,.050,.215,.018,'#6a7775');
      }
      for(const q of [-1,1]){
        b(u+q*(span/2-.008),5.350,3.254,.016,.328,.241,'#78827f');
        b(u+q*(span/2-.062),5.176,3.165,.122,.029,.207,iron);
      }
      // The side collector returns to the *existing* steel wall pipe on
      // the nearest grid column. Keep it along the side of the canopy,
      // above the open bay and outside the opening jamb. No liquid/safety
      // measurements or virtual building controls are implied.
      const take=u-span/2+.106,drop=u-bay/2+.37;
      b(take,5.221,3.194,.167,.113,.161,'#687371');
      const path=[
        [take,5.199,3.194],[take,5.088,3.194],[take,5.065,3.164],
        [take,4.998,.494],[take,4.980,.365],[take-.101,4.955,.279],
        [drop+.164,4.914,.220],[drop+.076,4.866,.2]
      ];
      for(let n=1;n<path.length;n++)p(...path[n-1],...path[n],.041,'metal');
      for(const t of [.612,1.548,2.619]){
        b(take,5.125,t,.105,.096,.052,'#525d5c');
        p(take,5.056,t,take,5.324,t,.016,steel);
      }
      v(drop,4.905,.2,.107,.116,'#657374',0,0,0,.107,16);
    }else b(u,5.34,3.32,W+1.32,.36,.12,hall.accent);
    for(const q of [-1,1]){
      const j=u+q*(W/2+.25);
      b(j,5.12,1.55,.14,.22,3,iron);
      p(j,4.02,.23,j,5.15,2.34,.064,iron);
      p(j,4.03,.17,j,4.03,.329,.098,'metal');
      b(u+q*1.77,5.191,1.63,.074,.12,3.151,steel);
    }
    b(u,5.144,1.52,1.96,.15,.31,seal);
    b(u,5.061,1.52,1.76,.042,.209,'lamp');
    for(const dx of [-.51,.51])b(u+dx,5.149,3.288,.051,.372,.054,iron);
    b(u,4.88,3.281,1.43,.348,.072,seal);
    s(u,4.88,3.337,1.332,.307,number,seal,light);
    s(u,5.79,-.389,1.654,.422,number+'   装卸口',iron,light,Math.PI);
    a(u,1.26,W+1.5,3.54,.48);
    // Flush floor transition with a steel nosing, paired guide marks and run-off drain.
    b(u,.004,-.054,W-.23,.019,.38,'metal');
    for(const q of [-1,1]){
      b(u+q*2.207,.012,2.947,.077,.013,5.03,'#d9ab5d');
      b(u+q*2.207,.012,-2.32,.077,.011,3.92,'#cfab61');
    }
    b(u,.025,3.53,W+.43,.026,.239,'grill',0,Math.PI,0);
    if(open)a2DrainFacing(api,x+u,z+3.53,W+.43);
    if(open&&number==='A2-02')a2ApronFinish(api,x+u,z);
    for(const t of [3.404,3.658])b(u,.013,t,W+.47,.022,.027,iron);
  }
}

import {addA3ServiceFascia} from './factory-a3-fascia.js';

// A2 model: separate insulated upper beam, deep roof visor, and dry glazing.
// Design geometry only; no lighting, thermal, structural or egress claim.
export const weldBelt=hall=>({low:hall.h*.602,high:hall.h*.823});
function lip(profile,name){
  // Closed folded profile along X. Pinch points at window jambs are not decals.
  if(THREE.ShapeUtils.isClockWise(profile.map(([y,t])=>new THREE.Vector2(y,t))))profile=profile.slice().reverse();
  const n=profile.length,p=[];
  for(const x of [-.5,.5])for(const [y,t] of profile)p.push(x,y,t);
  const a=[],cap=THREE.ShapeUtils.triangulateShape(profile.map(([y,t])=>new THREE.Vector2(y,t)),[]);
  for(const [i,j,k] of cap)a.push(i,k,j,i+n,j+n,k+n);
  for(let i=0;i<n;i++){
    const j=(i+1)%n;
    a.push(i,j,i+n,j,j+n,i+n);
  }
  const geom=new THREE.BufferGeometry();
  geom.setAttribute('position',new THREE.Float32BufferAttribute(p,3));
  geom.setIndex(a);
  // Split normal directions across folds. Radius comes from the profile itself.
  const faces=geom.toNonIndexed();geom.dispose();
  faces.computeVertexNormals();faces.name=name;
  return faces;
}
export function weldClerestory(api,hall,local=false){
  const X=local?0:hall.x,Z=(local?0:hall.z)+hall.d/2;
  const {w:baysWidth,h}=hall, bay=baysWidth/weldFront.bays;
  const {low,high}=weldBelt(hall),opening=high-low;
  const B=(x,y,t,...args)=>api.box(X+x,y,Z+t,...args);
  const zinc=new THREE.MeshStandardMaterial({color:'#a7aba6',metalness:.69,roughness:.365});
  const warm=new THREE.MeshStandardMaterial({color:'#a3a9a8',metalness:.62,roughness:.39});
  const bead=new THREE.MeshStandardMaterial({color:'#414e51',metalness:.48,roughness:.48});
  const neutral=new THREE.MeshStandardMaterial({color:'#78878b',metalness:.18,roughness:.41,
    transparent:true,opacity:.71,depthWrite:false,envMapIntensity:.79,side:THREE.DoubleSide});
  zinc.name='A2 upper fascia / satin zinc';warm.name='A2 upper fascia / folded seam';
  bead.name='A2 upper fascia / T bracket';neutral.name='A2 / laminated diffuse clerestory';
  const brow=lip([
    [-.018,-.20],[-.018,.584],[.030,.690],[.073,.726],
    [.166,.726],[.229,.679],[.299,.520],[.454,-.20]
  ],'A2 / folded visor');
  const sill=lip([
    [-.244,-.275],[-.225,.220],[-.193,.289],[-.062,.289],
    [-.009,.250],[.063,-.060],[.063,-.275]
  ],'A2 / pressed rain sill');
  const rib=lip([
    [-.500,-.006],[-.500,.034],[-.496,.053],[-.480,.065],[.480,.065],
    [.496,.053],[.500,.034],[.500,-.006]
  ],'A2 / cladding standing seam');
  const face=new THREE.PlaneGeometry();
  face.name='A2 / laminated diffuse clerestory';
  // The first bay remains opaque for the separate personnel entrance and its
  // attached identification: no new pane painted over a sign or escape door.
  for(let i=0;i<weldFront.bays;i++){
    const u=(i+.5)*bay-baysWidth/2,edge=.38,glassWidth=bay-2*edge;
    if(i){
      // Shadowed upper spandrel, broken by narrow expansion joints at each bay.
      const lowCap=high+.34,topCap=h-.744;
      B(u,(lowCap+topCap)/2,.015,bay-.037,topCap-lowCap,.043,i%2?'#4b5b60':'#526067');
    }
    api.shape(brow,X+u,high+.107,Z,bay-.024,1,1,i%2?warm:zinc);
    // Suspended lateral trims fold back into the upper beam, not the glass.
    B(u,high+.080,-.067,bay-.026,.163,.171,bead);
    if(!i)continue;
    api.shape(sill,X+u,low+.027,Z,bay-.026,1,1,warm);
    B(u,high-.056,-.138,glassWidth+.026,.128,.306,bead);
    B(u,low+.047,-.156,glassWidth+.04,.081,.264,bead);
    for(const j of [-1,1]){
      const t=u+j*(bay*.5-edge*.5);
      // Insulated end return closes the opaque jamb gap between panel bays.
      B(t,low+opening*.5,-.18,edge+.002,opening+.012,.36,'wall');
      B(u+j*glassWidth*.5,low+opening*.5,-.124,.09,opening-.08,.268,bead);
    }
    const n=5,pitch=glassWidth/n;
    for(let j=0;j<n;j++){
      const t=u+pitch*(j+.5-n/2);
      // One pane per bay segment, physical glazing only, not emissive strips.
      api.shape(face,X+t,low+opening*.5,Z-.150,pitch-.048,opening-.157,1,neutral);
      if(j)B(t-pitch*.5,low+opening*.5,-.096,.071,opening-.109,.251,bead);
    }
    // Keep the folding rain baffle above all dock-canopy trims (top is 5.52 m).
    const bodyTop=low-.192,bodyBottom=Math.max(5.72,h*.474);
    const bodyH=bodyTop-bodyBottom;
    if(bodyH>.24){
      B(u,bodyBottom+bodyH*.5,.005,bay-.29,bodyH,.015,i%2?'#89928f':'#838f8f');
      for(let j=1;j<=14;j++){
        const p=u+((j-7.5)/14)*(bay-.30);
        api.shape(rib,X+p,bodyBottom+bodyH*.5,Z,bodyH-.034,.035,1,j%6===0?bead:warm,0,0,Math.PI/2);
      }
    }
  }
}

// One material variant for B2's original main cap. The kit asks for the
// original roof material first so its cached texture, fold normals, metre UVs
// and procedural scenery sequence are shared even in clipped window previews.
export function finishB2Roof(base){
  const finish=base.clone();
  finish.name='B2 main cap / weathered painted sheet steel';
  finish.customProgramCacheKey=()=> 'b2-main-cap-weathered-v1';
  finish.onBeforeCompile=(shader,renderer)=>{
    base.onBeforeCompile(shader,renderer);
    const varying='varying float vB2CapTop;\n';
    shader.vertexShader=varying+shader.vertexShader.replace('#include <begin_vertex>',`
      #include <begin_vertex>
      vB2CapTop=step(.9,normal.y);
    `);
    shader.fragmentShader=varying+shader.fragmentShader
      .replace('#include <color_fragment>',`
        #include <color_fragment>
        // Original sheet UV uses 6 m tiles; +V points north. 3 m transverse
        // printed laps and .375 m standing seams remain aligned to that kit.
        vec2 b2Sheet=vMapUv*6.;
        float b2CoatTone=.50*sin(dot(b2Sheet,vec2(.215,.113))+1.13)
                        +.32*sin(dot(b2Sheet,vec2(-.536,.168))+.69)
                        +.18*sin(dot(b2Sheet,vec2(1.384,-.122))+.94);
        float b2LotTone=.5+.5*sin(b2Sheet.x*2.61+.4*sin(b2Sheet.y*.36));
        float b2LapRange=mod(b2Sheet.y,3.);
        float b2DryWash=(1.-smoothstep(.023,.52,b2LapRange))*
                        clamp(.40+.33*sin(b2Sheet.x*1.58+b2Sheet.y*.84)+.23*sin(b2Sheet.x*4.77),0.,1.);
        vec3 b2Patina=diffuseColor.rgb*vec3(1.007,1.,.976)*
                     (.922+.117*b2CoatTone+.045*b2LotTone-.106*b2DryWash);
        diffuseColor.rgb=mix(diffuseColor.rgb,b2Patina,vB2CapTop);
      `)
      .replace('#include <roughnessmap_fragment>',`
        #include <roughnessmap_fragment>
        float b2FinishRoughness=clamp(.628+.066*b2CoatTone+.091*b2DryWash-.032*b2LotTone,.52,.79);
        roughnessFactor=mix(roughnessFactor,b2FinishRoughness,vB2CapTop);
      `);
  };
  return finish;
}

// Render-only continuation high behind the real A2-02 opening. These few
// fixed shapes match the hall silhouettes; the full room, workpieces and
// live lighting still start only after the physical seam.
function weldUpperAperture(api,hall){
  const {x,z,w,d,h}=hall,H=h-1;
  const g=new THREE.BoxGeometry();
  g.name='A2 aperture / high static optics only';
  g.userData.doorFinishOnly=true;
  const unlit=color=>new THREE.MeshBasicMaterial({color});
  const structure=unlit('#48565e'),bridge=unlit('#85602d'),diffuser=unlit('#d9ddd9');
  const b=(u,y,v,W,U,D,m)=>api.shape(g,x+u,y,z+v,W,U,D,m);
  // The two original crane bridge girders at the indoor A2 centreline.
  for(const v of [-5.16,-3.64]){
    b(0,H-1.08,v,w*.97,.85,.44,bridge);
    b(0,H-1.58,v,w*.97,.085,.54,structure);
  }
  // Two original farther chords and the few fixture silhouettes in the
  // useful aperture cone; no SpotLight, shadow source or reflected floor.
  for(const i of [1,2]){
    const v=(i/6-.5)*(d-.84);
    b(0,H-.06,v,w,.16,.22,structure);
    for(const j of [-1,0,1]){
      const u=j*w/5.4;
      b(u,H-1.35,v,2.87,.16,.42,structure);
      for(const off of [-.096,.096])b(u,H-1.45,v+off,2.8,.056,.135,diffuser);
    }
  }
}

// B2 loading elevation only: nine broad pressed folds per opaque bay.
// Same dark steel material and solid backing; no painted stripes or added lamp.
function b2SouthSkin(){
  const front=[[-.5,.043]], pitch=1/9, back=-.043;
  for(let i=0;i<9;i++){
    const x=(i+.5)*pitch-.5;
    front.push([x-.102*pitch,.043],[x-.061*pitch,.085],
      [x+.061*pitch,.085],[x+.102*pitch,.043]);
  }
  front.push([.5,.043]);
  const xyz=[], at=([x,z],y)=>[x,y,z];
  const tri=(a,b,c)=>xyz.push(...a,...b,...c);
  const quad=(a,b,c,d)=>{tri(a,b,c);tri(a,c,d);};
  const outline=[[-.5,back],...front,[.5,back]];
  for(let i=1;i<outline.length;i++){
    const a=outline[i-1],b=outline[i]; // +Z front and closed side returns.
    quad(at(a,-.5),at(b,-.5),at(b,.5),at(a,.5));
    tri([0,.5,back],at(a,.5),at(b,.5));
    tri([0,-.5,back],at(b,-.5),at(a,-.5));
  }
  quad([.5,-.5,back],[-.5,-.5,back],[-.5,.5,back],[.5,.5,back]);
  const g=new THREE.BufferGeometry();
  g.name='B2 south / pressed cladding and sill returns';
  g.userData.doorFinishOnly=true;
  g.setAttribute('position',new THREE.Float32BufferAttribute(xyz,3));
  g.computeVertexNormals();
  return g;
}

// The first A3 frontage drain is close to the pedestrian approach. Keep
// the original hopper, supports' positions and physical obstruction;
// show a pressed continuous outlet rather than two closed intersecting pipes.
function a3EntryRainwater(api,x,z,h){
  const p=[],n=[],rgb=[],indices=[],ink=new THREE.Color();
  const N=12, phase=Math.PI/6;
  function ring(y,t,r,a,b,tint,inward=false){
    const base=p.length/3;
    ink.set(tint);
    for(let i=0;i<N;i++){
      const q=i*phase, u=Math.sin(q),v=Math.cos(q);
      p.push(r*u,y+r*v*b,t-r*v*a);
      const k=inward?-1:1; n.push(k*u,k*v*b,-k*v*a);
      rgb.push(ink.r,ink.g,ink.b);
    }
    return base;
  }
  function link(a,b,flip=false){
    for(let i=0;i<N;i++){
      const j=(i+1)%N;
      if(flip)indices.push(a+i,b+j,b+i,a+i,a+j,b+j);
      else indices.push(a+i,b+i,b+j,a+i,b+j,a+j);
    }
  }
  const pipe=[ [h-.511,.2,.091,'#7f9397'],[.400,.2,.091,'#697d83'],
    [.297,.2,.089,'#6e8185'],[.252,.206,.086,'#78888b'],
    [.215,.223,.084,'#7d8b8e'],[.186,.255,.084,'#78888b'],
    [.154375,.42,.085,'#6c7c7e'],[.1234375,.51,.087,'#7c8a8b']];
  let last;
  for(let i=0;i<pipe.length;i++){
    const [y,t,r,ink]=pipe[i],a=pipe[Math.max(0,i-1)],b=pipe[Math.min(pipe.length-1,i+1)];
    const dy=b[0]-a[0],dz=b[1]-a[1],d=Math.hypot(dy,dz);
    const s=ring(y,t,r,dy/d,dz/d,ink);
    if(i)link(last,s);last=s;
  }
  // A turned lip and a recessed blind dark return, not a second open shaft.
  const d=Math.hypot(.11,.32),a=-.11/d,b=.32/d;
  const tip=ring(.12,.52,.082,a,b,'#a3acab');
  const bore=ring(.12,.52,.067,a,b,'#4a5759',true);
  link(last,tip);link(tip,bore);
  const back=ring(.12-.046*a,.52-.046*b,.065,a,b,'#283338',true);
  link(bore,back);
  const j=p.length/3;p.push(0,.12-.046*a,.52-.046*b);
  n.push(0,a,b);ink.set('#283338');rgb.push(ink.r,ink.g,ink.b);
  for(let i=0;i<N;i++)indices.push(back+i,j,back+(i+1)%N);
  const source=new THREE.BoxGeometry();
  const earn=(y,t,w,height,depth,tint)=>{
    const idx=p.length/3,ps=source.attributes.position,ns=source.attributes.normal;
    ink.set(tint);
    for(let i=0;i<ps.count;i++){
      p.push(ps.getX(i)*w,y+ps.getY(i)*height,t+ps.getZ(i)*depth);
      n.push(ns.getX(i),ns.getY(i),ns.getZ(i));
      rgb.push(ink.r,ink.g,ink.b);
    }
    for(const i of source.index.array)indices.push(idx+i);
  };
  for(const y of [1.25,h*.55,h-1.15]){
    // Brake-formed saddle seated into the original wall and clamp.
    earn(y,.033,.176,.169,.067,'#586769');
    earn(y,.079,.062,.068,.103,'#616d6d');
    const l=ring(y+.052,.2,.105,-1,0,'#869091');
    const c=ring(y+.033,.2,.113,-1,0,'#758384');
    const d=ring(y-.042,.2,.113,-1,0,'#677577');
    const e=ring(y-.052,.2,.104,-1,0,'#899392');
    link(l,c);link(c,d);link(d,e);
  }
  source.dispose();
  const geom=new THREE.BufferGeometry();
  geom.name='A3 course entry / west rainwater outlet';
  geom.userData.doorFinishOnly=true;
  for(const [key,attr] of [['position',p],['normal',n],['color',rgb]])
    geom.setAttribute(key,new THREE.Float32BufferAttribute(attr,3));
  geom.setIndex(indices);
  // The old opaque proxies are still the exact cast-shadow and obstruction
  // meshes. New visible pressed finish adds neither maps nor a shadow pass.
  const surface=new THREE.MeshStandardMaterial({vertexColors:true,roughness:.59,metalness:.49,
    envMapIntensity:.59,transparent:true,opacity:1,depthWrite:true});
  api.shape(geom,x,0,z,1,1,1,surface);
  return new THREE.MeshStandardMaterial({colorWrite:false,depthWrite:false});
}
// Purely static structural model: each existing stair tube
// keeps its exact walk and shadow volume. The visible section
// is an I-stringer with two welded flanges; no change to tread, rail or route.
function a2StairStringer(run,rise){
  const section=[[-.052,-.069],[.052,-.069],[.052,-.054],[.014,-.054],
    [.014,.054],[.052,.054],[.052,.069],[-.052,.069],
    [-.052,.054],[-.014,.054],[-.014,-.054],[-.052,-.054]];
  const finish=['#424f54','#5c6b70','#6f7e80','#4b6067','#7f8b8c','#52666b',
    '#8e9a99','#52666b','#748486','#43575e','#697b81','#728083'];
  const pos=[],rgb=[],idx=[],ink=new THREE.Color(),h=Math.hypot(run,rise);
  const c=run/h,s=rise/h;
  function put(k,along){
    const [t,y]=section[k];
    pos.push(run*along-s*y,rise*along+c*y,t);
    rgb.push(ink.r,ink.g,ink.b);
  }
  for(let i=0;i<section.length;i++){
    const j=(i+1)%section.length,a=pos.length/3;
    ink.set(finish[i]);put(i,0);put(i,1);put(j,1);put(j,0);
    idx.push(a,a+1,a+2,a,a+2,a+3);
  }
  const faces=THREE.ShapeUtils.triangulateShape(section.map(([t,y])=>new THREE.Vector2(t,y)),[]);
  for(const side of [0,1]){
    const a=pos.length/3;ink.set(side?'#53676b':'#869190');
    for(let j=0;j<section.length;j++)put(j,side);
    for(const [i,j,k] of faces)idx.push(a+i,a+(side?k:j),a+(side?j:k));
  }
  const g=new THREE.BufferGeometry();
  g.name='A2 east service stair / rolled stringer finish';
  g.userData.doorFinishOnly=true;
  g.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));
  g.setAttribute('color',new THREE.Float32BufferAttribute(rgb,3));
  g.setIndex(idx);g.computeVertexNormals();
  const skin=new THREE.MeshStandardMaterial({vertexColors:true,metalness:.39,roughness:.61,
    envMapIntensity:.62,transparent:true,opacity:1,depthWrite:true});
  const retained=new THREE.MeshStandardMaterial({colorWrite:false,depthWrite:false});
  return {g,skin,retained};
}

// One fixed dock canopy: fitted soffit cassettes and folded edge only.
// Same roof and occupied volume; no door, drainage or load simulation.
function b2OpenDockSoffit(api,x,z,width){
  const pos=[],norm=[],rgb=[],idx=[],ink=new THREE.Color();
  function append(g,tint,x=0,y=0,z=0){
    const a=pos.length/3,p=g.attributes.position,n=g.attributes.normal;
    for(let i=0;i<p.count;i++){
      pos.push(p.getX(i)+x,p.getY(i)+y,p.getZ(i)+z);
      norm.push(n.getX(i),n.getY(i),n.getZ(i));
      ink.set(typeof tint==='function'?tint(n.getY(i),n.getZ(i)):tint);
      rgb.push(ink.r,ink.g,ink.b);
    }
    if(g.index)for(const k of g.index.array)idx.push(a+k);
    else for(let i=0;i<p.count;i++)idx.push(a+i);
    g.dispose();
  }
  const box=(x,y,z,w,h,d,ink)=>append(new THREE.BoxGeometry(w,h,d),ink,x,y,z);
  // Set the new underside back from the original flat lower skin. The
  // longitudinal closures reach the rolled edge without projecting below it.
  box(0,5.328,1.59,width-.002,.141,3.386,'#4c616a');
  const span=width-.122,step=span/8;
  for(let i=0;i<8;i++){
    const u=(i-3.5)*step;
    box(u,5.251,1.565,step-.023,.031,3.262,i%2?'#77868a':'#7e8d8e');
  }
  for(let i=0;i<=8;i++){
    const u=(i-4)*step;
    box(u,5.241,1.566,i===0||i===8?.087:.037,.040,3.284,'#536771');
  }
  const face=new THREE.Shape();
  const contour=[[3.263,5.162],[3.349,5.162],[3.378,5.188],[3.378,5.222],
    [3.357,5.244],[3.357,5.435],[3.378,5.458],[3.378,5.494],[3.348,5.519],[3.263,5.519]];
  contour.forEach(([t,y],i)=>i?face.lineTo(-t,y):face.moveTo(-t,y));face.closePath();
  const eave=new THREE.ExtrudeGeometry(face,{depth:width-.002,bevelEnabled:false,steps:1,curveSegments:1});
  eave.rotateY(Math.PI/2);eave.translate(-(width-.002)/2,0,0);
  append(eave,(y,z)=>y<-.42?'#685648':y>.42?'#ae947b':z>.5?'#8d6b51':'#5d544a');
  // Existing ID plate still projects in front of its own quiet backing.
  box(0,5.35,3.366,1.111,.337,.027,'#765a46');
  const g=new THREE.BufferGeometry();
  g.name='B2 open dock 03 / fitted soffit and edge folds';
  g.userData.doorFinishOnly=true;
  for(const [name,data] of [['position',pos],['normal',norm],['color',rgb]])
    g.setAttribute(name,new THREE.Float32BufferAttribute(data,3));
  g.setIndex(idx);
  const skin=new THREE.MeshStandardMaterial({vertexColors:true,roughness:.64,metalness:.26,
    envMapIntensity:.50,transparent:true,opacity:1,depthWrite:true});
  api.shape(g,x,0,z,1,1,1,skin);
  // Opaque logical proxies retain the exact former shadow and solid.
  return new THREE.MeshStandardMaterial({colorWrite:false,depthWrite:false});
}

// Visible sheet-metal section of the two existing A3 front risers.
// Original body, clamps, bottom seat and upper routing stay unchanged.
function a3GalvanisedRiser(api,h){
  const map=api.materialMap?.('metal');
  if(!map||!api.shape)return null;
  const outline=[[-.415,.509],[.415,.509],[.470,.528],[.521,.487],[.521,-.471],
    [.482,-.528],[-.482,-.528],[-.521,-.471],[-.521,.487],[-.470,.528]];
  const guide=[3.121,3.307,5.122,6.937,8.752,10.567,h+.495];
  const colors=['#c1c9c4','#cad4ce','#aab8b7','#bdcac5',
    '#b9c4c0','#c4cbc5','#b5c1bd','#a8b6b5','#aebbb9','#c2cbc7'];
  const pos=[],rgb=[],uv=[],ix=[],ink=new THREE.Color();
  function emit(vertices,tone,side=false){
    const at=pos.length/3;
    ink.set(tone);
    for(const [x,y,z] of vertices){
      pos.push(x,y,z);rgb.push(ink.r,ink.g,ink.b);
      uv.push((side?z:x)/3+.4,y/3);
    }
    ix.push(at,at+1,at+2);
    if(vertices.length===4)ix.push(at,at+2,at+3);
  }
  const point=(i,y)=>[outline[i][0],y,outline[i][1]];
  for(let row=0;row<guide.length-1;row++){
    const lo=guide[row],hi=guide[row+1];
    for(let i=0;i<outline.length;i++){
      const j=(i+1)%outline.length,a=point(i,lo),b=point(j,lo),c=point(j,hi),d=point(i,hi);
      if(i===0&&row>0&&row<5){
        // A shallow real cross-break between the old external straps,
        // not a painted cross or a representation of an airflow rating.
        const mid=[0,(hi+lo)/2,.5275];
        emit([a,b,mid],'#bac6c0');emit([b,c,mid],'#cbd3cb');
        emit([c,d,mid],'#c5cec8');emit([d,a,mid],'#c0cbc5');
      }else emit([a,b,c,d],colors[i],[3,7].includes(i));
    }
  }
  const g=new THREE.BufferGeometry();
  g.name='A3 facade / formed galvanised riser surfaces';
  g.userData.doorFinishOnly=true;
  for(const [name,attr,size] of [['position',pos,3],['color',rgb,3],['uv',uv,2]])
    g.setAttribute(name,new THREE.Float32BufferAttribute(attr,size));
  g.setIndex(ix);g.computeVertexNormals();
  // The original sealed bodies, floor/roof transitions and straps still
  // own silhouettes in walk and shadow passes. No new texture allocation.
  const paint=new THREE.MeshStandardMaterial({map,vertexColors:true,roughness:.52,metalness:.43,
    envMapIntensity:.67,transparent:true,opacity:1,depthWrite:true});
  return {g,paint,hull:new THREE.MeshStandardMaterial({colorWrite:false,depthWrite:false})};
}

// B1's courtyard-facing lower wall is a precast skirt under the original
// light sheet cladding. Register the panel joints to the existing wall grid;
// the old wall itself retains all collision, aperture and shadow geometry.
function b1NorthPrecast(api,x,z,L,bays){
  const map=api.materialMap?.('cement');
  if(!map||!api.shape)return;
  const pitch=L/(bays*2),p=[],uv=[],c=[],ix=[];
  function face(points,ink){
    const n=p.length/3;
    // Seat the two scores per shared cement tile in the actual panel reveals.
    for(const [u,y,t] of points){p.push(u,y,t);uv.push(u/(2*pitch)+.001,y/9);c.push(ink,ink*.991,ink*.975);}
    ix.push(n,n+1,n+2,n,n+2,n+3);
  }
  function strip(a,b,lo,hi,depthA,depthB,ink){
    face([[a,lo,depthA],[b,lo,depthA],[b,hi,depthB],[a,hi,depthB]],ink);
  }
  const lo=1.247,hi=3.282,left=-L/2+.094,right=L/2-.094;
  strip(left,right,lo,hi,.005,.005,.58); // sealed reveal, not a gap in the wall
  const tones=[.971,.927,.952,.936,.983,.955,.947];
  for(let i=0;i<bays*2;i++){
    const a=Math.max(left,-L/2+i*pitch+.013),b=Math.min(right,-L/2+(i+1)*pitch-.013);
    const outer=[[a,lo,.006],[b,lo,.006],[b,hi,.006],[a,hi,.006]];
    const inner=[[a+.019,lo+.019,.042],[b-.019,lo+.019,.042],
      [b-.019,hi-.019,.042],[a+.019,hi-.019,.042]];
    for(let j=0;j<4;j++){
      const k=(j+1)%4;face([outer[j],outer[k],inner[k],inner[j]],j===2?.79:.67);
    }
    face(inner,tones[i%tones.length]);
  }
  // Fold the horizontal head back to the old sheet wall. Never protrude
  // past the original columns or cross the existing sill / window band.
  strip(left,right,3.255,3.275,.045,.064,.70);
  strip(left,right,3.275,3.311,.064,.064,.77);
  strip(left,right,3.311,3.337,.064,.004,.88);
  const g=new THREE.BufferGeometry();
  for(const [key,data,size] of [['position',p,3],['uv',uv,2],['color',c,3]])
    g.setAttribute(key,new THREE.Float32BufferAttribute(data,size));
  g.setIndex(ix);g.computeVertexNormals();
  g.name='B1 north / precast skirt and folded head';
  g.userData.doorFinishOnly=true;
  const m=new THREE.MeshStandardMaterial({name:g.name,map,vertexColors:true,roughness:.86,
    envMapIntensity:.43,transparent:true,opacity:1,depthWrite:true});
  api.shape(g,x,0,z,1,1,1,m,0,Math.PI);
}

// Light folded ceiling skin for the sealed A2 front personnel canopy.
// Keep its orange front, original top, diagonal ties, door and solid soffit
// body; the panel returns sit entirely behind the original low front lip.
function a2EntranceSoffit(api,x,z,width){
  const p=[],c=[],ix=[],tone=new THREE.Color();
  function face(a,b,c0,d,ink){
    const j=p.length/3;tone.set(ink);
    for(const v of [a,b,c0,d]){p.push(...v);c.push(tone.r,tone.g,tone.b);}
    ix.push(j,j+1,j+2,j,j+2,j+3);
  }
  const W=width-.572,back=.337,front=2.698;
  const line=(a,b,t0,t1,y0,y1,ink)=>face([a,y0,t0],[b,y1,t0],[b,y1,t1],[a,y0,t1],ink);
  const pitch=W/12,inks=['#566669','#566568','#566769','#546467','#58686a','#556568'];
  line(-W/2,W/2,back,front,3.306,3.306,'#39494d');
  for(let i=0;i<12;i++){
    const a=-W/2+i*pitch+.010,b=a+pitch-.020;
    const cut=[[a,3.303],[a+.018,3.289],[a+.037,3.292],[b-.037,3.292],
               [b-.018,3.289],[b,3.303]];
    const paint=['#6c7778','#59696b',inks[i%inks.length],'#4f5d60','#47575b'];
    for(let k=1;k<cut.length;k++){
      const [u,y]=cut[k-1],[v,Y]=cut[k];
      line(u,v,back+.034,front-.043,y,Y,paint[k-1]);
    }
  }
  line(-W/2,W/2,back,back+.051,3.297,3.297,'#4c5d60');
  line(-W/2,W/2,front-.068,front,3.294,3.294,'#59696b');
  const g=new THREE.BufferGeometry();
  g.name='A2 personnel entrance / folded soffit beneath original awning';
  g.userData.doorFinishOnly=true;
  g.setAttribute('position',new THREE.Float32BufferAttribute(p,3));
  g.setAttribute('color',new THREE.Float32BufferAttribute(c,3));
  g.setIndex(ix);g.computeVertexNormals();
  const m=new THREE.MeshStandardMaterial({name:g.name,vertexColors:true,roughness:.66,
    metalness:.16,envMapIntensity:.44,transparent:true,opacity:1,depthWrite:true});
  api.shape(g,x,0,z,1,1,1,m);
}

// Fold the immense opaque rear service stripe into four replaceable skins.
// Leave the two old vent grilles, horizontal pipes and supporting solid box
// in their established layer. No hole, moving cover or simulated airflow.
function a3RearServiceSkin(api,h){
  const p=[],ink=[],ix=[],tone=new THREE.Color();
  function face(corners,color){
    const n=p.length/3;tone.set(color);
    for(const v of corners){p.push(...v);ink.push(tone.r,tone.g,tone.b);}
    ix.push(n,n+1,n+2,n,n+2,n+3);
  }
  const courses=[[1.284,3.630,'#4c6362'],[3.662,5.394,'#526865'],
    [5.429,7.618,'#506665'],[7.654,h-.843,'#4e6262']];
  for(const [low,high,color] of courses){
    const outline=[[-1.413,low,.096],[1.413,low,.096],[1.413,high,.096],[-1.413,high,.096]];
    const inset=[[-1.346,low+.035,.127],[1.346,low+.035,.127],
      [1.346,high-.035,.127],[-1.346,high-.035,.127]];
    const wrap=['#425654','#435958','#607271','#5c6d6b'];
    for(let i=0;i<4;i++){const j=(i+1)%4;face([outline[i],outline[j],inset[j],inset[i]],wrap[i]);}
    face(inset,color);
  }
  const g=new THREE.BufferGeometry();
  g.setAttribute('position',new THREE.Float32BufferAttribute(p,3));
  g.setAttribute('color',new THREE.Float32BufferAttribute(ink,3));
  g.setIndex(ix);g.computeVertexNormals();
  g.name='A3 north / formed opaque service bay skins';
  g.userData.doorFinishOnly=true;
  const m=new THREE.MeshStandardMaterial({name:g.name,vertexColors:true,roughness:.71,
    metalness:.13,envMapIntensity:.46,transparent:true,opacity:1,depthWrite:true});
  return {g,m};
}

// The outlet looks into the existing drain channel, not through the wall.
// Retain the original solid for collision/caster, and fit a blind 45 mm lip
// inside the unchanged eight-sided exterior silhouette.
function frontRainTip(){
  const N=8,L=Math.hypot(.11,.32), r=.64,k=.5-.045/L;
  const stock=new THREE.CylinderGeometry(1,1,1,N),pos=[...stock.attributes.position.array],norm=[...stock.attributes.normal.array];
  const steel=new THREE.Color('#81939b'),rgb=Array.from({length:pos.length/3},()=>steel.toArray()).flat();
  const mid=stock.groups[1],ix=Array.from(stock.index.array).filter((_,i)=>i<mid.start||i>=mid.start+mid.count);
  function ring(y,R,axis,tint){
    const at=pos.length/3,c=new THREE.Color(tint);
    for(let i=0;i<N;i++){
      const a=i*Math.PI*2/N,x=Math.sin(a),z=Math.cos(a);
      pos.push(x*R,y,z*R);norm.push(axis?0:-x,axis?1:0,axis?0:-z);rgb.push(c.r,c.g,c.b);
    }
    return at;
  }
  const o=ring(.5,1,true,'#81939b'),edge=ring(.5,r,true,'#81939b');
  const inner=ring(.5,r,false,'#526165'),lower=ring(k,r,false,'#2c393c'),end=ring(k,r,true,'#2c393c');
  const face=pos.length/3,c=new THREE.Color('#2c393c');
  pos.push(0,k,0);norm.push(0,1,0);rgb.push(c.r,c.g,c.b);
  for(let i=0;i<N;i++){
    const j=(i+1)%N;
    ix.push(o+i,o+j,edge+j,o+i,edge+j,edge+i);
    ix.push(inner+i,inner+j,lower+j,inner+i,lower+j,lower+i);
    ix.push(end+i,end+j,face);
  }
  stock.dispose();
  const g=new THREE.BufferGeometry();
  g.name='Campus / blind rain outlet lips';g.userData.doorFinishOnly=true;
  for(const [name,a] of [['position',pos],['normal',norm],['color',rgb]])g.setAttribute(name,new THREE.Float32BufferAttribute(a,3));
  g.setIndex(ix);
  const m=new THREE.MeshStandardMaterial({vertexColors:true,roughness:.56,
    metalness:0,envMapIntensity:.54,transparent:true,opacity:1,depthWrite:true});
  const proxy=new THREE.MeshStandardMaterial({colorWrite:false,depthWrite:false});
  return {g,m,proxy,L,tilt:Math.atan2(.32,-.11)};
}

export function buildHalls(api,halls,{a1TeachingPortal=false,b1TeachingFacade=null,b2TeachingPortal=null,a3TeachingPortal=null,frontRainTips=false}={}){
  const {box,cyl,beam,sign,shade}=api;
  const trim='#e0e5e3', dark='#304352', steel='#81939b', slate='#546771';
  const rubber='#222d34', amber='#f4b746', chalk='#eef0eb', iron='#445761';
  const geometry={
    // These A1/B1 loading bays meet solid inner façades, not a connected scene.
    A1:{bays:5,doors:[1,3],open:-1},
    A2:weldFront,
    A3:{bays:5,doors:[1,3],open:-1},
    B1:{bays:6,doors:[2,4],open:-1},
    B2:{bays:7,doors:[1,2,3,4,5,6],open:3}
  };

  let rainTip;
  for(const hall of halls){
    const {x,z,w,d,h,code,name,accent}=hall;
    const logistics=code==='B2', paint=code==='A3', welding=code==='A2';
    const assembly=code==='B1', machining=code==='A1';
    const hasA1Course=machining&&a1TeachingPortal===true;
    const hasB1Course=assembly&&typeof b1TeachingFacade==='function';
    const hasB2Course=logistics&&b2TeachingPortal?.spec?.code==='B2';
    const hasA3Course=paint&&a3TeachingPortal?.spec?.code==='A3';
    const staffCut=hasA1Course?a1StaffCourse:hasB2Course?b2TeachingPortal.spec:hasA3Course?a3TeachingPortal.spec:null;
    const fascia=({A1:'#496878',A3:'#587475',B1:'#596f7f',B2:'#92623d'})[code]||accent;
    const spec=geometry[code]||geometry.A1;
    let b2SouthPanel,a3NorthPanels;
    const roofTop=h+.12;
    const B=(u,y,v,...args)=>box(x+u,y,z+v,...args);
    const C=(u,y,v,...args)=>cyl(x+u,y,z+v,...args);
    const P=(u,a,v,U,b,V,...args)=>beam(x+u,a,z+v,x+U,b,z+V,...args);
    const shadow=(u,v,W,D,a=.7,level=roofTop+.025)=>shade(x+u,z+v,W,D,a,level);

    // Four local frames. Positive depth projects out of the cladding.
    function elevation(turn){
      const angle=turn*Math.PI/2, s=Math.round(Math.sin(angle)),c=Math.round(Math.cos(angle));
      const length=s?d:w, base=(s?w:d)/2;
      const X=(u,t)=>x+c*u+s*(base+t),Z=(u,t)=>z-s*u+c*(base+t);
      const panel=(u,y,t,W,H,D,m)=>box(X(u,t),y,Z(u,t),W,H,D,m,0,angle);
      const pipe=(u,y,t,U,Y,T,r,m)=>beam(X(u,t),y,Z(u,t),X(U,T),Y,Z(U,T),r,m);
      const post=(u,y,t,r,H,m)=>cyl(X(u,t),y,Z(u,t),r,H,m);
      const badge=(u,y,t,W,H,label,bg,fg=chalk)=>sign(X(u,t),y,Z(u,t),W,H,label,bg,fg,angle);
      const finish=(u,y,t,W,H,D,m)=>doorFinishes(api).panel(X(u,t),y,Z(u,t),W,H,D,m,angle);
      const fixing=(u,y,t,r,D)=>doorFinishes(api).fixing(X(u,t),y,Z(u,t),r,D,angle);
      return {length,panel,pipe,post,badge,finish,fixing};
    }

    // The yard slab already reaches y=0. No 140 mm step at the A2 sill.
    if(hasB2Course){
      const {localX,halfGrade}=b2TeachingPortal.spec, W=w/2+.225;
      const z0=-d/2-.225,z1=d/2+.225,notch=d/2-1.055;
      const cut=(a,b,u,v)=>B((a+b)/2,.07,(u+v)/2,b-a,.14,v-u,'cement');
      // The same B2 base except a narrow joint below the actual portal.
      // No doorway is made at any warehouse loading bay.
      if(api.shape){
        // Preserve the old broad footing as the exact walk/shadow proxy.
        // Expose the existing y=0 yard cement only inside the B2 sightline; the rest
        // of the existing patterned concrete stays exactly where it was.
        const base=new THREE.BoxGeometry(),p=base.attributes.position,n=base.attributes.normal,uv=base.attributes.uv;
        const xyz=Array.from(p.array),normals=Array.from(n.array),uvs=Array.from(uv.array),idx=[];
        for(let i=0;i<base.index.count;i+=3){
          const a=base.index.getX(i),b=base.index.getX(i+1),c=base.index.getX(i+2);
          if(n.getY(a)<.5&&n.getZ(a)<.5)idx.push(a,b,c);
        }
        const openL=(-w/2+.36)/(2*W),openR=-14.90/(2*W),openBack=(-3.45-(z0+notch)/2)/(notch-z0);
        const face=(pos,normal,tex)=>{
          const k=xyz.length/3;
          for(const [u,v] of pos){xyz.push(...normal.map((n,j)=>n ? .5 : j===0 ? u : v));normals.push(...normal);uvs.push(...tex(u,v));}
          idx.push(k,k+1,k+2,k,k+2,k+3);
        };
        const top=(a,b,c,d)=>face([[a,c],[a,d],[b,d],[b,c]],[0,1,0],(u,v)=>[u+.5,.5-v]);
        top(-.5,openL,-.5,.5);top(openR,.5,-.5,.5);
        top(openL,openR,-.5,openBack);
        const front=(a,b)=>face([[a,-.5],[b,-.5],[b,.5],[a,.5]],[0,0,1],(u,v)=>[u+.5,v+.5]);
        front(-.5,openL);front(openR,.5);
        base.clearGroups();base.setIndex(idx);
        for(const [key,val,dim] of [['position',xyz,3],['normal',normals,3],['uv',uvs,2]])
          base.setAttribute(key,new THREE.Float32BufferAttribute(val,dim));
        base.name='B2 approach / existing footing visible perimeter';
        base.userData.doorFinishOnly=true;
        base.userData.a3FootingFacing=true;
        B(0,.07,(z0+notch)/2,2*W,.14,notch-z0,new THREE.MeshStandardMaterial({colorWrite:false,depthWrite:false}));
        api.shape(base,x,.07,z+(z0+notch)/2,2*W,.14,notch-z0,'cement');
      }else cut(-W,W,z0,notch);
      cut(-W,localX-halfGrade-.034,notch,z1);cut(localX+halfGrade+.034,W,notch,z1);
      b2TeachingPortal.grade(THREE,api,hall);
    }else if(hasA3Course){
      const {localX,halfGrade}=a3TeachingPortal.spec, W=w/2+.225;
      const z0=-d/2-.225,z1=d/2+.225,notch=d/2-1.055;
      const cut=(a,b,u,v)=>B((a+b)/2,.07,(u+v)/2,b-a,.14,v-u,'cement');
      // Leave the original exterior footing everywhere except the exact
      // A3 course opening's slab joint. Interior floor unaffected.
      if(api.shape){
        // Preserve the old broad footing as the exact walk/shadow proxy.
        // Only the true A3 door preview's floor slice is exposed; the rest
        // of the existing patterned concrete stays exactly where it was.
        const base=new THREE.BoxGeometry(),p=base.attributes.position,n=base.attributes.normal,uv=base.attributes.uv;
        const xyz=Array.from(p.array),normals=Array.from(n.array),uvs=Array.from(uv.array),idx=[];
        for(let i=0;i<base.index.count;i+=3){
          const a=base.index.getX(i),b=base.index.getX(i+1),c=base.index.getX(i+2);
          if(n.getY(a)<.5&&n.getZ(a)<.5)idx.push(a,b,c);
        }
        const openL=(-w/2+.36)/(2*W),openR=-7.3/(2*W),openBack=(-3.75-(z0+notch)/2)/(notch-z0);
        const face=(pos,normal,tex)=>{
          const k=xyz.length/3;
          for(const [u,v] of pos){xyz.push(...normal.map((n,j)=>n ? .5 : j===0 ? u : v));normals.push(...normal);uvs.push(...tex(u,v));}
          idx.push(k,k+1,k+2,k,k+2,k+3);
        };
        const top=(a,b,c,d)=>face([[a,c],[a,d],[b,d],[b,c]],[0,1,0],(u,v)=>[u+.5,.5-v]);
        top(-.5,openL,-.5,.5);top(openR,.5,-.5,.5);
        top(openL,openR,-.5,openBack);
        const front=(a,b)=>face([[a,-.5],[b,-.5],[b,.5],[a,.5]],[0,0,1],(u,v)=>[u+.5,v+.5]);
        front(-.5,openL);front(openR,.5);
        base.clearGroups();base.setIndex(idx);
        for(const [key,val,dim] of [['position',xyz,3],['normal',normals,3],['uv',uvs,2]])
          base.setAttribute(key,new THREE.Float32BufferAttribute(val,dim));
        base.name='A3 approach / existing footing visible perimeter';
        base.userData.doorFinishOnly=true;
        base.userData.a3FootingFacing=true;
        B(0,.07,(z0+notch)/2,2*W,.14,notch-z0,new THREE.MeshStandardMaterial({colorWrite:false,depthWrite:false}));
        api.shape(base,x,.07,z+(z0+notch)/2,2*W,.14,notch-z0,'cement');
      }else cut(-W,W,z0,notch);
      cut(-W,localX-halfGrade-.034,notch,z1);cut(localX+halfGrade+.034,W,notch,z1);
      a3TeachingPortal.grade(THREE,api,hall);
    }else if(hasA1Course||hasB1Course){
      const r=hasA1Course?a1StaffCourse:{localX:-55*5/12,rampWidth:2.648};
      const x0=r.localX-r.rampWidth/2-.045,x1=r.localX+r.rampWidth/2+.045;
      const Z0=-d/2-.225,Z1=d/2+.225,X0=-w/2-.225,X1=w/2+.225;
      const link=(l,u,a,b)=>B((l+u)/2,.07,(a+b)/2,u-l,.14,b-a,'cement');
      // Retain the original surround and its toe, not the solid core of the
      // exterior-only display box; that core would hide the room's y=0 floor.
      link(X0,X1,Z0,-d/2);
      link(X0,-w/2,-d/2,d/2);link(w/2,X1,-d/2,d/2);
      link(X0,x0,d/2,Z1);link(x1,X1,d/2,Z1);
      if(hasA1Course)addA1StaffPortalGrade(THREE,api,hall);
    }else if(!welding)B(0,.07,0,w+.45,.14,d+.45,'cement');
    shadow(0,0,w+5,d+5,welding?.42:.84,.028);
    if(welding){
      weldDocks(api,hall);
      weldClerestory(api,hall);
      weldUpperAperture(api,hall);
      // The apron camera can see through A2-02. Match the first guard and
      // extractor run to the hall. Fine moving parts load on entering the bay.
      const w01Wire=api.shape?new THREE.BoxGeometry():null;
      const w01WireProxy=w01Wire?new THREE.MeshStandardMaterial({colorWrite:false,depthWrite:false}):null;
      const w01WirePaint=w01Wire?new THREE.MeshStandardMaterial({color:'#202930',
        roughness:.81,metalness:0,envMapIntensity:.43,transparent:true,opacity:1,depthWrite:true}):null;
      if(w01Wire){
        w01Wire.name='A2 preview / W01 matched wire mesh';
        w01Wire.userData.doorFinishOnly=true;
      }
      for(const side of [-1,1]){
        const X=side*8.09;
        B(X,.014,7.95,4.02,.019,.105,amber);
        for(const y of [.16,1.753])B(X,y,7.732,4.099,.065,.075,amber);
        for(const dx of [-2.05,0,2.05])B(X+dx,.899,7.732,.075,1.798,.079,amber);
        const wire=side===1&&w01Wire?w01WireProxy:rubber;
        for(let j=-9;j<=9;j++)B(X+j*.21,.946,7.732,.019,1.559,.012,wire);
        for(let j=-5;j<=5;j++)B(X,.946+j*.129,7.732,4.01,.014,.013,wire);
        if(side===1&&w01Wire){
          // Keep the previous support and shadow proxies. Match only the
          // visible W01 pitch inside the open A2-02 preview.
          const wireFace=(u,y,W,H)=>api.shape(w01Wire,x+u,y,z+7.732,W,H,.012,w01WirePaint);
          for(let u=6.178;u<10.14;u+=.133)wireFace(u,.946,.012,1.559);
          for(let y=.244;y<1.735;y+=.123)wireFace(8.091,y,4.01,.012);
        }
        B(side*6.619,.861,7.851,.159,1.686,.162,iron);
        B(side*6.619,1.439,7.911,.445,.51,.177,dark);
        B(side*6.619,1.503,8.004,.322,.224,.016,'glass');
        B(side*8.912,1.13,4.63,1.08,2.26,.72,side===1?'#bfc6c0':steel);
        B(side*8.912,2.01,5.012,.61,.12,.054,rubber);
        for(const j of [-1,0,1])C(side*(8.912+.109*j),2.012,5.05,.027,.036,[amber,'#589f77','#b45336'][j+1],Math.PI/2);
        for(const dx of [5.543,10.223,13.072,15.113]){
          B(side*dx,.044,7.878,.315,.088,.318,iron);
          C(side*dx,.503,7.878,.105,1,amber);
          for(const y of [.388,.811])C(side*dx,y,7.878,.109,.179,rubber);
          shadow(side*dx,7.878,1.03,.77,.81,.034);
        }
        for(const v of [5.28,-1.05,-8.13]){
          if(side===1&&v===5.28&&api.shape){
            addW01VisibleHood(THREE,api.shape,x,z);
            addW01Riser(cyl,beam,x,z+v);
          }else{
            B(side*4.91,4.84,v,3.22,.362,2.63,'#176273');
            B(side*4.91,4.609,v,3.22,.072,2.63,'grill');
            P(side*4.91,4.91,v,side*4.91,6.502,v,.33,steel);
            P(side*4.91,6.502,v,side*9.935,6.502,v,.33,steel);
          }
          B(side*6.56,.301,v,1.23,.6,1.12,iron);
          P(side*6.56,.56,v,side*7.11,3.39,v,.279,trim);
          if(side===1&&v===5.28&&api.shape)addW01ExteriorJoint(THREE,api.shape,x,z+v);
          else{
            P(side*7.11,3.39,v,side*5.04,2.52,v,.195,trim);
            C(side*7.11,3.39,v,.329,.625,steel,Math.PI/2);
            C(side*7.11,3.39,v+.324,.296,.086,trim,Math.PI/2);
            C(side*7.11,3.39,v+.363,.198,.026,steel,Math.PI/2);
            C(side*7.11,3.39,v+.387,.155,.037,trim,Math.PI/2);
            B(side*7.338,3.14,v+.424,.44,.191,.19,steel);
            for(let k=-2;k<=2;k++)B(side*7.351,3.14+.027*k,v+.534,.295,.012,.021,iron);
          }
          P(side*7.18,.5,v+.143,side*7.62,2.91,v+.143,.058,rubber);
          if(!(side===1&&v===5.28&&api.shape))
            for(const [x0,y0,x1,y1] of [[7.62,2.91,7.46,3.681],[7.46,3.681,7.054,3.839],[7.054,3.839,6.463,3.437]])
              P(side*x0,y0,v+.143,side*x1,y1,v+.143,.058,rubber);
          B(side*4.37,.79,v,1.732,.36,3.4,steel);
          B(side*6.49,1.19,v-2.34,6.6,1.77,.033,'shield');
          // Far line beyond the service lane. Keep the strip behind the
          // gate open. The last pair of columns frame the high windows.
          B(side*14.11,.858,v,1.751,.174,6.29,steel);
          B(side*14.11,1.01,v,1.77,.137,3,slate);
          for(const dx of [-.67,.67])for(const dz of [-1.23,1.23])
            B(side*(14.11+dx),.408,v+dz,.108,.816,.099,iron);
          P(side*16.24,.09,v,side*16.24,.87,v,.438,steel);
          P(side*17.06,.41,v,side*16.82,3.11,v,.094,iron);
          P(side*14.622,2.306,v,side*14.05,1.226,v,.114,iron);
          const coat=v<0&&v>-2?'#995734':trim;
          P(side*16.24,.71,v,side*16.7,3.404,v,.289,coat);
          P(side*16.7,3.404,v,side*14.622,2.306,v,.233,coat);
          for(const [a,y,r] of [[16.7,3.404,.337],[14.622,2.306,.241],[14.28,1.657,.157]]){
            C(side*a,y,v,r,r*2,coat,Math.PI/2);
            C(side*a,y,v+r,r*.89,.068,steel,Math.PI/2);
            C(side*a,y,v+r+.046,r*.73,.043,coat,Math.PI/2);
            C(side*a,y,v+r+.089,r*.59,.047,iron,Math.PI/2);
          }
          for(const [x0,y0,x1,y1] of [[17.21,2.24,17.127,3.54],[17.127,3.54,16.662,3.928],[16.662,3.928,15.942,3.497],[15.942,3.497,14.55,2.673],[14.55,2.673,14.091,1.872]]){
            P(side*x0,y0,v+.154,side*x1,y1,v+.154,.064,rubber);
          }
          B(side*14.15,1.135,v,1.16,.157,1.66,iron);
          B(side*14.15,1.225,v,.72,.036,.97,'metal');
          for(const t of [-1,1]){
            B(side*(14.15+t*.438),1.247,v+.523,.23,.107,.166,amber);
            B(side*14.11,.638,v+t*1.441,1.68,.146,.121,slate);
          }
          B(side*14.044,.911,v+3.105,1.757,.142,.093,iron);
          shadow(side*14.11,v+1.04,2.96,5.418,.79,.029);
          B(side*15.52,1.18,v-2.34,6.1,1.78,.029,'shield');
          for(const dx of [12.49,18.55])B(side*dx,1.068,v-2.34,.068,2.136,.068,amber);
          B(side*15.52,2.105,v-2.34,6.12,.069,.064,amber);
          B(side*18.453,1.1,v-.65,1.19,2.2,.866,steel);
          shadow(side*15.44,v,6.05,4.94,.74,.026);
        }
        B(side*11.58,1.04,-13.52,20.24,2.08,.072,dark);
        B(side*21.585,1.04,0,.076,2.08,27.45,dark);
        B(side*21.4,9.23,0,.074,1.906,27.31,'glass');
        for(const y of [3.25,3.72,4.2]){
          P(side*21.36,y,-13.45,side*21.36,y,13.45,.09,y<4?steel:'#a54636');
          P(side*21.36,y+3.05,-13.45,0,y+3.05,-13.45,.09,y<4?steel:'#a54636');
        }
        for(const v of [-13.37,-8.07,-2.69,2.69,8.07,13.37]){
          B(side*21.33,5.46,v,.429,10.92,.24,slate);
          B(side*21.33,.8,v,.47,1.6,.47,amber);
        }
        B(side*13.2,5.44,-13.49,.418,10.88,.307,iron);
        B(side*13.2,.744,-13.49,.46,1.488,.46,amber);
        B(side*13.2,8.94,0,.254,.61,27.74,iron);
        B(side*14.17,9.13,-13.64,14.24,1.904,.107,'glass');
        for(let j=-2;j<=2;j++)B(side*(14.17+2.88*j),9.13,-13.561,.092,1.91,.1,iron);
        if(side===1&&api.shape)addWeldHeader(THREE,api.shape,x+9.935,6.502,z);
        else P(side*9.935,6.502,-11.87,side*9.935,6.502,7.416,.497,iron);
        shadow(X,5,6.3,4.59,.72,.022);
      }
    }
    B(0,h-.07,0,w+.62,.38,d+.62,logistics?'b2-roof-cap':'roof');
    B(0,h-.32,0,w+.84,.13,d+.84,iron);
    // Roof return, insulation lip, lower shadow gap and concrete expansion joints.
    for(const side of [0,1,-1,2]){
      const face=elevation(side);
      const {length:L,panel:F,post:V,pipe:T}=face;
      const count=side===0?spec.bays:Math.round(L/7.6), bay=L/count;
      F(0,h-.15,.2,L+.78,.48,.28,dark);
      F(0,h+.15,.19,L+.93,.14,.37,trim);
      F(0,h-.52,.135,L+.36,.23,.15,welding?'#46575d':fascia);
      if(welding&&(side===-1||side===1)){
        // Return the cool roof frame onto the service sides without adding
        // glazing behind opaque panels or touching the external stair rails.
        const {high}=weldBelt(hall);
        const upper=h-.744,lower=high+.42;
        F(0,(upper+lower)/2,.013,L-.48,upper-lower,.039,'#526067');
        F(0,high+.253,.08,L-.48,.333,.2,'#6b7979');
        F(0,high+.11,.109,L-.45,.079,.24,'#a8adab');
      }
      F(0,h-.7,.14,L+.28,.09,.12,slate);
      if(side){
        F(0,h/2,-.18,L,h,.36,'wall');
        F(0,.58,.03,L,1.16,.19,'cement');
        if(assembly&&side===2)b1NorthPrecast(api,x,z-d/2,L,count);
        F(0,1.18,.055,L,.13,.22,steel);
        if(!welding){
          // An inset joint in the plinth, with a folded drip above the seam.
          F(0,.235,.13,L,.19,.026,'#85837b');
          F(0,1.107,.131,L,.045,.03,iron);
          for(let j=0;j<count;j++)F((j+.5)*bay-L/2,.68,.132,.033,.79,.021,'#686a63');
        }
      }
      for(let i=0;i<=count;i++){
        const u=i*bay-L/2;
        F(u,(h-.64)/2,.055,welding?.21:.116,h-.64,.24,welding?steel:'#a4aaab');
        F(u,.53,.07,.34,1.06,.28,slate);
        if(i===0||i===count||i%3===0){
          const p=u+(i===count?-.37:.37);
          const drain=paint&&side===0&&i===0&&api.shape
            ?a3EntryRainwater(api,x+p,z+d/2,h):null;
          V(p,h/2-.2,.2,.096,h-.56,drain??'metal');
          if(!welding){
            F(p,h-.61,.269,.417,.439,.49,slate);
            F(p,h-.45,.274,.468,.075,.512,'metal');
          }
          for(const y of [1.25,h*.55,h-1.15])V(p,y,.2,.114,.12,drain??dark);
          const adapted=frontRainTips&&side===0&&(machining||assembly||logistics)&&api.shape;
          if(adapted){
            rainTip??=frontRainTip();
            const {g,m,proxy,L,tilt}=rainTip;
            T(p,.23,.2,p,.12,.52,.098,proxy);
            api.shape(g,x+p,.175,z+d/2+.36,.098,L,.098,m,tilt);
          }else T(p,.23,.2,p,.12,.52,.098,drain??steel);
        }
      }
      for(let i=0;i<count;i++){
        const u=(i+.5)*bay-L/2;
        if(!side){
          if(spec.doors.includes(i)){
            if(!welding)loading(face,u,bay,i);
          }
          else if(assembly&&i===0){
            // Real personnel recess: side walls and a small upper spandrel
            // close only the outer skin; nothing fills behind the windows.
            const opening=7.26, head=5.34;
            for(const k of [-1,1]){
              const mid=u+k*(bay+opening)/4;
              F(mid,h/2,-.18,(bay-opening)/2,h,.36,'wall');
              F(mid,.57,.06,(bay-opening)/2,1.14,.16,'cement');
            }
            F(u,(head+h)/2,-.18,opening,h-head,.36,'wall');
            // No second entrance, staff gate or unsafe bump-out into the road.
            face.badge(u-2.02,7.044,.394,1.17,.765,code,'#303e3b',chalk);
            face.badge(u+.72,7.042,.394,3.92,.641,name,'#303e3b',chalk);
            face.badge(u,3.041,-.272,1.15,.427,code+' 入口','#267865');
            shadow(u,d/2+1.12,bay+.02,4.29,.55,.029);
          }
          else{
            if(welding&&i){
              const {low,high}=weldBelt(hall);
              F(u,low/2,-.18,bay,low,.36,'wall');
              F(u,(h+high)/2,-.18,bay,h-high,.36,'wall');
            }else if(staffCut&&i===0){
              const {opening,headY}=staffCut;
              for(const side of [-1,1]){
                const a=u+side*(bay+opening)/4;
                F(a,h/2,-.18,(bay-opening)/2,h,.36,'wall');
                F(a,.57,.06,(bay-opening)/2,1.14,.16,'cement');
              }
              F(u,(h+headY)/2,-.18,opening,h-headY,.36,'wall');
            }else{
              F(u,h/2,-.18,bay,h,.36,'wall');
              F(u,.57,.06,bay,1.14,.16,'cement');
            }
            if(welding&&i)F(u,.57,.06,bay,1.14,.16,'cement');
            if(i===0)entrance(face,u,bay);
            else if(i===count-1)service(face,u,bay);
            else if(paint)filterRisers(face,u);
            else if(assembly)assemblyGlass(face,u,bay);
            else windows(face,u,3,bay-1.4,1.85,5);
          }
        }
        if(side===0&&i===0)continue;
        if(!welding){
          industrialBay(face,u,bay,i,side);
          continue;
        }
        if(!side)continue; // Exact same raised front ribbon is used inside.
        const bottom=h*.59;
        const winH=Math.min(1.95,h-.99-bottom);
        windows(face,u,bottom+winH/2,bay-.74,winH,Math.round(bay/1.65));
        if(side!==0){
          if(i%3!==1)windows(face,u,3.2,bay-1.3,1.6,4);
          else grille(face,u,3.4,Math.min(3.9,bay-1.5),1.36);
        }
      }
      if(logistics&&side===-1)b2WestSkin(F,
        (g,u,y,t,W,H,D,m)=>api.shape(g,x-w/2-t,y,z+u,W,H,D,m,0,-Math.PI/2),L);
      if(side===1){
        ladder(face,-L/2+1.26);
        if(welding)stairs(face);
      }
      if(welding?(side===-1||side===2):(side===2&&(machining||paint))){
        const run=L*.82;
        for(let j=0;j<2;j++){
          const y=4.62+j*.35;
          T(-run/2,y,.43,run/2,y,.43,.1,j===0?'metal':slate);
          if(welding)T(run/2,y,.43,run/2,y-.35,.43,.105,iron);
          else for(const s of [-1,1])T(s*run/2,y,.43,s*run/2,y,0,.102,'metal');
          // Seat the original north welding-shop brackets in the cladding.
          const seat=side===2&&(welding||paint)?-.012:.06;
          for(let k=0;k<=6;k++){
            // The centre west bracket already meets the raised pilaster.
            const wallSeat=welding&&side===-1&&k!==3?-.012:seat;
            T(run*(k/6-.5),y,.43,run*(k/6-.5),y,wallSeat,.05,iron);
          }
        }
        if(machining&&side===2)fitMillNorthServiceRail(api,face,hall,run);
      }
    }

    if(paint)addA3ServiceFascia(THREE,api.shape,x,h,z+d/2);
    if(paint)a3EastApronEave(api,hall);
    if(hasB1Course)b1TeachingFacade(THREE,api,hall);
    else if(assembly)addAssemblyFacade(THREE,api.shape,x,z+d/2);

    // Different processes need different envelopes. Keep bay centres, apron
    // clearances and all door positions independent of the cladding layout.
    function industrialBay(face,u,bay,i,side){
      const {panel:F}=face, width=bay-.18;
      if(machining){
        // Flush steel spandrels between the mill's high north-light windows.
        F(u,h-2.43,.038,width,3.33,.066,side?'#435462':'#a1acaf');
        F(u,h-4.138,.105,width,.09,.24,iron);
        F(u,h-4.22,.08,width,.055,.171,'#868e90');
        windows(face,u,h-2.65,bay-1.32,1.84,4);
        if(!side)addMillFascia(face,h,u,bay);
        if(side&&i%3===1)grille(face,u,2.65,3.45,1.61);
        else if(side&&i%3===2)windows(face,u,3.06,bay-2.01,1.42,3);
      }else if(paint){
        // Mostly opaque panels; impinge neither on the two doors nor on the
        // paired risers rising from the centre service bay to the roof.
        if(!side&&i===2)return;
        if(!side&&(i===1||i===3)){
          F(u,5.41,.019,width,.037,.048,'#727b78');
          return; // Preserve lower flashing; the upper band has its own geometry.
        }
        for(const y of [5.41,7.24,9.07])F(u,y,.019,width,.037,.048,'#727b78');
        if(side&&i%3===0){
          F(u,h/2+.243,.051,2.92,h-2.008,.084,'#48605f');
          if(side===2&&api.shape){
            a3NorthPanels??=a3RearServiceSkin(api,h);
            api.shape(a3NorthPanels.g,x-u,0,z-d/2,1,1,1,a3NorthPanels.m,0,Math.PI);
          }
          grille(face,u,2.68,2.34,1.51);
          if(side===-1&&i===3)fitA3WestServiceFront(api,x-w/2,z+u,h);
          else grille(face,u,h-2.3,2.34,1.87);
        }else windows(face,u,h-2.82,bay-1.47,1.18,4);
      }else if(assembly){
        if(side&&side!==2)assemblyGlass(face,u,bay);
        windows(face,u,6.93,bay-1.01,1.51,4);
        // A single authored eave covers the south elevation; don't repeat
        // the old bay-sized hoods or cover the existing clerestory glass.
        if(side&&side!==2){
          F(u,7.88,.602,width,.121,1.26,slate);
          F(u,7.86,1.221,width,.193,.091,trim);
          for(const s of [-1,1])F(u+s*bay*.36,7.749,.561,.081,.15,1.122,iron);
        }
      }else if(logistics){
        if(side===-1){
          // Keep original low service covering for physical overlap/footprint.
          F(u,1.74,.03,width,.92,.042,'#a3a298');
          return;
        }
        // Solid upper warehouse, staggered relief louvres, lower service skin.
        const tint=i%3===0?'#424c51':'#4c565a';
        if(!side){
          b2SouthPanel??=b2SouthSkin();
          api.shape(b2SouthPanel,x+u,7.504,z+d/2+.052,width,3.35,1,tint);
        }else F(u,7.504,.052,width,3.35,.086,tint);
        F(u,5.8,.11,width,.111,.268,'#292e30');
        // Reuse both original flashings; the returns reach the deepest fold.
        for(const y of [6.98,8.11]){
          if(!side)F(u,y,.139,width,.044,.089,'#323a40');
          else F(u,y,.099,width,.044,.025,'#323a40');
        }
        if(i%3===1)grille(face,u,7.62,3.34,1.32);
        if(side){
          F(u,3.5,.03,width,4.44,.042,'#a3a298');
          for(const y of [2.76,4.24])F(u,y,.062,width,.036,.033,'#676967');
        }
      }
    }
    function assemblyGlass(face,u,bay){
      face.panel(u,3.36,.043,bay-.178,4.23,.08,'#404e52');
      windows(face,u,3.153,bay-1.01,2.96,4);
      face.panel(u,4.879,.319,bay-.79,.134,.692,'metal');
    }
    function riserMount({panel:F,pipe:P,post:V},u){
      // Illustrative steel bases under the two existing outdoor filter feet.
      // Keep the historic wall ties, door routes and outdoor grille in place.
      const structure='#52605d',faces='#75827c',edge='#3f4e49',bright='#a4a9a0';
      const z=.738;
      // Abut the original building's concrete toe, further back than the
      // most forward edge of the existing riser clamps.
      F(u,.064,.733,2.938,.128,1.014,'cement');
      F(u,.146,.736,2.879,.043,.980,'#a5a69a');
      F(u,.110,1.248,2.853,.045,.011,'#93988d');
      for(const side of [-1,1]){
        const a=u+side*.782;
        const inside=a-side*.394,outside=a+side*.399;
        // Original box underside = 2.067 m. The thin caps are graphic
        // connection faces, not a real isolation-performance specification.
        F(a,1.98325,z,1.024,.113,.915,structure);
        F(a,2.053,z,.973,.030,.852,'#303633');
        F(a,1.934,1.139,1.047,.067,.098,faces);
        F(a,.434,.966,.950,.097,.105,edge);
        F(a,.449,.456,.95,.11,.103,structure);
        for(const c of [inside,outside]){
          F(c,.193,.413,.184,.064,.215,edge);
          F(c,.193,1.066,.184,.064,.215,edge);
          F(c,1.090,.414,.106,1.75,.112,structure);
          F(c,1.075,1.066,.113,1.742,.128,faces);
          F(c,1.073,1.136,.041,1.713,.03,edge);
          F(c,1.864,1.063,.178,.144,.173,structure);
          F(c,1.858,.423,.181,.144,.171,edge);
          for(const shift of [-.055,.055]){
            V(c+shift,.236,.444,.019,.021,bright);
            V(c+shift,.236,1.093,.019,.021,bright);
          }
          P(c,.480,.451,c,1.827,1.043,.035,structure);
        }
        P(inside,.521,1.059,outside,1.812,1.059,.037,edge);
        for(const c of [inside,outside]){
          F(c,1.914,.99,.149,.088,.244,faces);
          F(c,1.920,.474,.148,.081,.245,faces);
        }
      }
    }

    function filterRisers(face,u){
      const {panel:F}=face;
      riserMount(face,u);
      F(u,h/2+.25,.052,4.04,h-1.99,.087,'#435653');
      const riser=a3GalvanisedRiser(api,h);
      for(const s of [-1,1]){
        const a=u+s*.782;
        F(a,2.645,.614,1.12,1.156,1.326,slate);
        F(a,2.702,1.314,.932,.875,.103,'grill');
        F(a,(h+3.616)/2,.72,1.047,h-2.626,1.061,riser?.hull??'metal');
        if(riser)api.shape(riser.g,x+a,0,z+d/2+.72,1,1,1,riser.paint);
        for(const y of [3.307,5.122,6.937,8.752,10.567]){
          F(a,y,.72,1.174,.083,1.158,iron);
          F(a,y-.081,.721,1.113,.072,1.118,steel);
        }
        F(a,h+.716,-.25,1.076,.918,3.14,'metal');
        F(a,h+.337,-1.42,1.296,.463,1.106,slate);
        for(const t of [-.913,.287])F(a,h+.716,t,1.16,1.034,.088,iron);
        shadow(a,d/2-1.09,2.76,3.75,.69);
      }
      for(const y of [3.021,6.662,10.312]){
        F(u,y,1.396,3.397,.098,.108,slate);
        for(const s of [-1,1])F(u+s*1.568,y,.715,.091,.098,1.429,slate);
      }
    }

    function windows({panel:F},u,y,W,H,n){
      F(u,y,.086,W,H,.16,dark);
      F(u,y,.18,W-.19,H-.18,.052,'glass');
      F(u,y-H/2,.2,W+.13,.105,.34,trim);
      F(u,y+H/2,.2,W+.13,.09,.32,slate);
      F(u,y+H*.135,.224,W,.057,.06,steel);
      for(let j=1;j<n;j++)F(u+W*(j/n-.5),y,.23,.065,H,.075,steel);
    }
    function grille({panel:F},u,y,W,H){
      F(u,y,.09,W+.18,H+.16,.2,slate);
      F(u,y,.204,W,H,.06,'grill');
      for(let j=-2;j<=2;j++)F(u,y+j*H*.18,.26,W,.048,.11,steel);
    }
    function entrance(face,u,bay){
      const {panel:F,badge:S,pipe:T}=face;
      const H=h-.46,W=bay-.89;
      const finish=paint?'#40504a':logistics?'#443f39':dark;
      if(staffCut){
        const {opening,headY}=staffCut;
        for(const side of [-1,1])F(u+side*(W+opening)/4,H/2,.225,(W-opening)/2,H,.53,finish);
        F(u,(H+headY)/2,.225,opening,H-headY,.53,finish);
      }else F(u,H/2,.225,W,H,.53,finish);
      F(u-W/2+.23,H/2,.52,welding?.46:.166,H,.12,fascia);
      F(u,h-.75,.54,W,welding?.35:.155,.24,fascia);
      const idSize=Math.min(2.35,W*.3);
      if(!welding){
        // Cassette returns and a lifted plate. Keep the lettering on backing,
        // not floating above the surface like a second UI label.
        for(const y of [1.1,2.38,3.66,h*.69-1.19,h*.69+1.19]){
          if(staffCut&&y<staffCut.headY){
            const {opening}=staffCut;
            for(const side of [-1,1])F(u+side*(W+opening-.042)/4,y,.498,(W-opening-.042)/2,.032,.028,'#1e2829');
          }else F(u,y,.498,W-.042,.032,.028,'#1e2829');
        }
        F(u,h*.69-.063,.542,W-.67,1.845,.116,'#192527');
        for(const s of [-1,1]){
          F(u+s*1.51,1.52,.644,.111,2.971,.327,steel);
          if(!machining)F(u+s*(W/2-.46),3.286,1.576,.096,.142,2.342,iron);
        }
      }
      F(u,h*.69,.53,W-.55,welding?2.52:1.792,welding?.13:.182,finish);
      S(u-W*.27,h*.69,.64,welding?idSize:1.63,welding?2.02:1.42,code,fascia);
      S(u+W*.15,h*.69,.65,W*.535,welding?1.08:.914,name,finish);
      if(machining){
        // Replace, rather than hide, the original stock hood. Face 0 starts at the front cladding.
        addMillPortal(THREE,api,x+u,3.39,z+d/2,W,0);
      }else if(logistics){
        addB2PedestrianCanopy(api,x+u,z+d/2,W);
      }else{
        F(u,3.42,1.52,W-.48,.22,2.45,iron);
        F(u,3.53,1.52,W-.54,.12,2.43,steel);
        F(u,3.4,2.79,W-.39,.23,.18,fascia);
        if(welding&&api.shape)a2EntranceSoffit(api,x+u,z+d/2,W);
      }
      if(hasA1Course)addA1StaffPortalFrame(api,hall);
      else if(hasA3Course){
        a3TeachingPortal.frame(api,hall);
        // Continue the two existing rods on their own axes into the .49 m face.
        const seat=.467,head=4.82+(.58-seat)*(4.82-3.53)/(2.53-.58);
        for(const s of [-1,1])T(u+s*(W/2-.65),head,seat,u+s*(W/2-.65),3.53,2.53,.035,'metal');
      }else if(hasB2Course){
        b2TeachingPortal.frame(api,hall);
        for(const s of [-1,1])T(u+s*(W/2-.65),4.82,.58,u+s*(W/2-.65),3.53,2.53,.035,'metal');
      }else{
        const {vision,metal,kick,seal}=doorFinishes(api),{finish:G}=face;
        F(u,1.56,.52,2.8,3.12,.24,rubber);
        for(const s of [-1,1]){
          const v=u+s*.64;
          F(v,1.53,.675,1.17,2.78,.064,vision);
          F(u+s*.14,1.32,.76,.04,.64,.07,metal);
          F(v,1.56,.73,1.17,.1,.038,metal);
          // Raised stile edges catch light, the central joint remains between
          // the actual paired leaves. No change to the solid façade.
          for(const q of [-1,1])G(v+q*.572,1.53,.711,.029,2.785,.018,metal);
          G(v,.316,.713,1.122,.277,.023,kick);
          G(v,2.909,.710,1.161,.041,.026,metal);
          G(v,.17,.711,1.161,.03,.02,seal);
          if(!machining){
            // Continue the A2 rods on the existing axes into the wall face.
            const seat=welding?.467:.58;
            const head=4.82+(.58-seat)*(4.82-3.53)/(2.53-.58);
            T(u+s*(W/2-.65),head,seat,u+s*(W/2-.65),3.53,2.53,.035,'metal');
          }
        }
        G(u,.161,.686,2.57,.026,.094,kick);
      }
      if(hasA1Course)addA1StaffCourseSteps(THREE,api,hall);
      else if(hasA3Course)a3TeachingPortal.steps(THREE,api,hall);
      else if(!hasB2Course){
        F(u,.105,1.22,3.95,.21,1.55,'cement');
        F(u,.06,2.26,4.17,.12,.52,'cement');
      }
      S(u+2.12,1.72,.62,.83,.66,'入口','#267865');
      shadow(u,d/2+1.4,W+1,4.2,.69,.029);
    }
    function service(face,u,bay){
      const {panel:F,badge:S,finish:G,fixing:K}=face;
      const {personnel,greenFrame,vision,kick,metal,seal}=doorFinishes(api);
      const v=u-bay*.27;
      F(v,1.45,.12,1.66,2.9,.24,greenFrame);
      F(v,1.43,.28,1.4,2.67,.13,personnel);
      F(v,1.94,.36,.62,.51,.09,vision);
      F(v,1.08,.42,1.26,.075,.11,greenFrame);
      for(const q of [-1,1]){
        G(v+q*.726,1.45,.295,.027,2.73,.06,seal);
        G(v+q*.325,1.94,.366,.035,.556,.074,metal);
        G(v,1.94+q*.263,.366,.626,.031,.074,metal);
        K(v+q*.604,.239,.370,.011,.011);
        K(v+q*.604,.476,.370,.011,.011);
      }
      for(const y of [.443,1.454,2.486])G(v-.696,y,.363,.062,.10,.042,metal);
      G(v,.346,.354,1.272,.253,.022,kick);
      // Outside has a narrow lock plate and a short lever; the wider rear
      // carrier remains in place as the leaf's pressed reinforcing rib.
      G(v+.510,1.159,.360,.089,.211,.034,greenFrame);
      G(v+.505,1.136,.397,.039,.038,.072,metal);
      G(v+.433,1.136,.431,.169,.022,.027,metal);
      K(v+.513,1.094,.386,.010,.009);
      K(v+.513,1.235,.386,.010,.009);
      G(v,.112,.33,1.39,.028,.07,seal);
      G(v,2.777,.318,1.500,.031,.050,greenFrame);
      F(v,3.18,.54,2.08,.14,1.15,dark);
      S(v,2.72,.39,1.14,.31,'安全出口','#198164');
      grille(face,u+bay*.15,3.68,bay*.4,1.35);
      if(!welding){
        F(u+bay*.06+.705,.138,.552,2.914,.284,1.368,'cement');
        shadow(u+bay*.06+.705,d/2+.748,4.785,2.49,.77,.032);
      }
      const mount=welding&&weldServiceCase(trim);
      for(let i=0;i<2;i++){
        const a=u+bay*.06+i*1.41;
        if(mount)api.shape(mount.geometry,x+a,0,z+d/2,1,1,1,mount.material);
        else F(a,1.23,.52,1.25,1.9,1.08,trim);
        F(a,1.49,1.08,1.02,1.03,.08,'grill');
        F(a,.69,1.07,.58,.08,.04,slate);
        if(!welding){
          F(a,2.199,.52,1.291,.061,1.141,'metal');
          F(a,.396,1.061,1.201,.138,.094,iron);
          F(a+.487,.72,1.087,.048,.207,.089,iron);
        }
      }
      if(assembly){
        // Two fixed covers previously terminated against blank cladding.
        // Join their original top flanges to the same wall-side service
        // trunk. The louvre remains open and physically separate above it.
        // No flow, purpose rating, or real service/escape permission implied.
        const f=u+bay*.06, reach=u+bay*.15;
        const seam='#555f60', cap='#9fa8a3', collar='#707c7c';
        const profile=new THREE.Shape();
        const vertices=[[.295,2.231],[.795,2.231],[.795,2.475],[.721,2.598],
          [.55,2.694],[.059,2.694],[.059,2.443],[.416,2.443],[.499,2.386],[.499,2.285]];
        vertices.forEach(([t,y],i)=>i?profile.lineTo(-t,y):profile.moveTo(-t,y));
        profile.closePath();
        const elbow=new THREE.ExtrudeGeometry(profile,{depth:.504,bevelEnabled:false,curveSegments:1,steps:1});
        elbow.rotateY(Math.PI/2);elbow.translate(-.252,0,0);
        elbow.name='B1 service apron / formed elbow, above eye clearance';
        const front=z+d/2;
        for(const a of [f,f+1.41]){
          F(a,2.282,.55,.716,.109,.595,collar);
          F(a,2.333,.55,.626,.025,.531,cap);
          api.shape(elbow,x+a,0,front,1,1,1,'metal');
          F(a,2.525,.412,.604,.274,.041,collar);
          F(a,2.616,.516,.581,.057,.067,cap);
          F(a,2.672,.210,.582,.059,.078,seam);
        }
        // The dark folded tray sits against the opaque wall and does not
        // occlude the existing unrelated louvre at y=3.005 m and above.
        const center=f+.705;
        F(center,2.70,.109,3.18,.300,.263,seam);
        F(center,2.836,.145,3.24,.060,.342,cap);
        F(center,2.765,.259,3.20,.117,.074,'metal');
        for(const a of [center-1.385,center+1.385]){
          F(a,2.574,.043,.163,.422,.154,collar);
          F(a,2.60,.229,.077,.271,.11,seam);
        }
        // A single folded ledge over the pre-existing external grille
        // provides an assembly edge from the pedestrian approach.
        const width=bay*.4;
        F(reach,4.46,.176,width+.42,.113,.447,iron);
        F(reach,4.406,.369,width+.41,.072,.074,steel);
        F(reach,2.962,.225,width+.26,.062,.343,iron);
        for(const s of [-1,1])F(reach+s*(width/2+.065),3.684,.235,.080,1.458,.198,cap);
      }
      barrier(face,u+bay*.15,1.59,3.25);
    }
    function barrier({pipe:T,post:V},u,t,W){
      for(const a of [u-W/2,u+W/2]){
        V(a,.5,t,.085,1,amber);
        V(a,.25,t,.089,.19,rubber);
        V(a,.72,t,.089,.19,rubber);
      }
      for(const y of [.58,.98])T(u-W/2,y,t,u+W/2,y,t,.065,amber);
    }
    function loading(face,u,bay,i){
      const {panel:F,pipe:T,post:V,badge:S,finish:G,fixing:K}=face;
      const finish=doorFinishes(api);
      const W=Math.min(bay*.7,logistics?4.55:5.8),H=logistics?4.56:4.82;
      const open=i===spec.open;
      const slot=spec.doors.indexOf(i)+1;
      const dock02=logistics&&slot===2&&!open?b2Dock02(api,x+u,z+d/2):null;
      F(u,(h+H)/2,-.18,bay,h-H,.36,'wall');
      for(const s of [-1,1]){
        const mid=u+s*(bay+W)/4;
        F(mid,H/2,-.18,(bay-W)/2,H,.36,'wall');
        F(mid,.57,.06,(bay-W)/2,1.14,.16,'cement');
        F(u+s*(W/2+.07),H/2,.12,.27,H,.35,iron);
        F(u+s*(W/2-.045),H/2,.275,.13,H,.15,rubber);
        const post=u+s*(W/2+.27);
        if(code==='B2'&&i===4){
          // Grade-entry collision-guard visual. Same pair of centres as the
          // original posts; no floor pit, moving bridge or traffic controller.
          addB2Guard(THREE,api.shape,x+post,0,z+d/2+1.07);
          shadow(post,d/2+1.07,.57,.55,.55,.025);
        }else{
          V(post,.67,1.07,.132,1.32,amber);
          for(const y of [.32,.86])V(post,y,1.07,.138,.26,rubber);
          V(post,.135,1.07,.22,.27,iron);
        }
        F(u+s*(W/2+.52),4.04,.22,.205,.59,.21,dark);
        F(u+s*(W/2+.52),4.12,.34,.115,.17,.06,open?'#6ecb94':'#d86a46');
      }
      F(u,H+.06,.1,W+.52,.37,.39,iron);
      if(!dock02){
        // The light is caught by a small returned lip, not by an oversized
        // stripe. Fasteners are on the outboard guide, never across the cut.
        for(const s of [-1,1]){
          const j=u+s*(W/2+.123);
          G(j,H/2,.296,.055,H-.10,.027,finish.metal);
          G(j-s*.055,H/2,.302,.017,H-.07,.017,finish.seal);
          for(const y of [.44,1.31,2.18,3.08,H-.52])K(j,y,.315,.015,.014);
        }
        G(u,H+.181,.302,W+.47,.033,.043,finish.metal);
      }
      if(logistics){
        // Compressible dock surround, inset from the bollards. Leave a 3.42 m
        // clear throat with a 4.14 m head above the van approach.
        const seal='#29292a',flap=dock02?.flap??'#38393a';
        if(!dock02)F(u,4.514,.602,4.564,.748,.894,seal);
        F(u,4.925,.602,4.681,.093,.965,'metal');
        for(const s of [-1,1]){
          F(u+s*2.114,2.245,.609,.327,3.79,.846,seal);
          F(u+s*1.996,2.289,1.061,.572,3.811,.095,flap);
          F(u+s*2.131,2.114,1.119,.059,2.224,.033,dock02?'#61635b':'#dec785');
          F(u+s*2.057,.537,1.079,.385,.497,.206,seal);
        }
      }
      if(open){
        F(u,2.46,-5.5,W+.16,4.92,.28,'#18242c');
        for(const s of [-1,1])F(u+s*W/2,2.46,-2.75,.14,4.92,5.56,slate);
        F(u,H,-2.8,W,.13,5.55,iron);
        F(u,H-.12,-2.72,W*.55,.12,.21,'#faf1c7');
        for(let j=0;j<3;j++){
          const a=u-W/2+.94,v=-1.54-j*1.18;
          F(a,.27,v,1.6,.22,1.02,'#9b7651');
          F(a,1.03,v,1.52,1.31,1.01,j===1?'#866951':'#ba9066');
          for(const dx of [-.49,.49])F(a+dx,1.05,v+.52,.055,1.33,.038,iron);
        }
        F(u,H-.34,-.11,W,.68,.2,finish.warehouse);
        for(const y of [H-.53,H-.32,H-.12])G(u,y,-.008,W-.12,.018,.019,finish.shade);
        G(u,H-.644,-.002,W-.099,.057,.059,finish.seal);
      }else{
        const leaf=dock02?.sheet??(logistics?finish.warehouse:finish.sectional);
        F(u,H/2,-.09,W,H,.17,leaf);
        for(let j=1;j<11;j++){
          const y=H*j/11;
          F(u,y,.025,W,.045,.06,dock02?(j===6?'#385b61':'#82867e'):leaf);
          if(!dock02)G(u,y-.019,.058,W-.126,.013,.012,finish.shade);
        }
        for(let j=-1;j<=1;j++){
          const v=u+j*1.13;
          F(v,2.41,.053,.94,.44,.08,iron);
          F(v,2.41,.11,.83,.325,.065,dock02?.window??finish.vision);
          if(!dock02){
            for(const q of [-1,1]){
              G(v+q*.433,2.41,.112,.041,.399,.076,finish.metal);
              G(v,2.41+q*.178,.116,.834,.029,.064,finish.seal);
            }
          }
        }
        F(u,.22,.11,W,.23,.23,dock02?rubber:finish.seal);
        if(!dock02)G(u,.321,.222,W-.14,.032,.022,finish.metal);
      }
      const span=logistics?bay:W+1.32;
      const soffit=logistics&&open&&slot===3&&api.shape?b2OpenDockSoffit(api,x+u,z+d/2,span):null;
      F(u,5.31,1.59,span,.18,3.39,soffit??slate);
      F(u,5.45,1.59,span,.12,3.39,'roof');
      F(u,5.34,3.32,span,.36,.12,soffit??fascia);
      for(const s of [-1,1]){
        const a=u+s*(W/2+.25);
        F(a,5.12,1.55,.14,.22,3,iron);
        T(a,4.2,.23,a,5.15,2.34,.07,iron);
      }
      S(u,5.35,3.405,1.06,.33,code+'-0'+slot,dark,chalk);
      shadow(u,d/2+1.2,W+2,3.6,.62,.036);
    }
    function ladder({pipe:T,post:V,panel:F},u){
      for(const s of [-1,1]){
        V(u+s*.35,h/2+.82,.61,.052,h+.84,amber);
        for(let y=1;y<h;y+=2.55){
          // Seat the two exposed A1 east ladder ties in the plain cladding.
          const seat=machining&&y===3.55?-.012:.08;
          T(u+s*.35,y,seat,u+s*.35,y,.61,.044,slate);
        }
      }
      for(let y=.58;y<=h+.94;y+=.34)F(u,y,.61,.72,.043,.071,steel);
      if(assembly)fitB1EastLadderTop(api,x+w/2,z-u,h);
      else{
        for(const s of [-1,1]){
          V(u+s*.42,h/2+1.71,1.17,.03,h-1.25,slate);
          for(let y=2.46;y<h+1.1;y+=1.32){
            T(u+s*.36,y,.61,u+s*.42,y,1.17,.036,amber);
            if(s===1)T(u-.42,y,1.17,u+.42,y,1.17,.036,amber);
          }
        }
      }
    }

    // Three flights with two intermediate landings. The outer stringer sits
    // inside the 1.5 m service strip, clear of the road and downpipes.
    function stairs({length:L,panel:F,pipe:T}){
      const flights=3,steps=21,run=(L-8)/flights,rise=(h+.21)/flights;
      const stringer=api.shape?a2StairStringer(run,rise):null;
      const start=-L/2+2.74;
      for(let i=0;i<flights;i++){
        const u=start+i*(run+1.35),y=.023+i*rise;
        for(let j=1;j<=steps;j++){
          F(u+(j-.5)*run/steps,y+j*rise/steps,.89,run/steps+.02,.086,1.06,steel);
        }
        for(const t of [.4,1.38]){
          T(u,y,t,u+run,y+rise,t,.097,stringer?.retained??iron);
          if(stringer)api.shape(stringer.g,x+w/2+t,y,z-u,1,1,1,stringer.skin,0,Math.PI/2);
          for(const a of [.56,1.05]){
            T(u,y+a,t,u+run,y+rise+a,t,.035,amber);
            T(u+run,y+rise+a,t,u+run+1.35,y+rise+a,t,.035,amber);
          }
          for(let j=0;j<=5;j++){
            const a=u+j*run/5,b=y+j*rise/5;
            T(a,b,t,a,b+1.05,t,.031,amber);
          }
          for(let j=0;j<2;j++){
            const k=u+run+.16+j;
            T(k,0,t,k,y+rise,t,.072,iron);
          }
        }
        F(u+run+.68,y+rise-.084,.89,1.36,.17,1.11,steel);
        F(u+run+.68,y+rise-.37,.89,1.22,.12,1.11,iron);
      }
      F(start+3*(run+1.35)-.6,h+.202,.14,1.4,.14,.63,steel);
    }

    // Roof equipment is supported above the roof membrane. Keep contact
    // shadows on top of it, so tall equipment remains readable from above.
    const R=(u,v,y,...args)=>B(u,roofTop+y,v,...args);
    const Q=(u,v,y,...args)=>C(u,roofTop+y,v,...args);
    for(let u=-w/2+1.2;u<w/2;u+=2.4)R(u,0,.024,.064,.055,d-.25,steel);
    for(const v of [-1,1])R(0,v*(d/2-.31),.084,w-.7,.18,.15,steel);

    function solarArray(u,v,W,D,cols,rows){
      const tilt=.165, pitchX=W/cols,pitchZ=D/rows;
      shadow(u,v,W+2.3,D+1.8,.72);
      for(let j=0;j<rows;j++){
        const Z=v+(j+.5-rows/2)*pitchZ;
        const length=pitchZ-.42;
        for(const s of [-1,1]){
          const off=s*length*.33;
          // On A1 and B1, seat the racking faces against the tilted frame underside.
          // The small visual lap avoids a floating support line.
          const railY=machining||assembly
            ?.55-off*Math.tan(tilt)-(.0265+.0525-.003)/Math.cos(tilt)
            :(.56-off*Math.sin(tilt))-.16;
          if(machining||assembly)R(u,Z+off,railY,W-.26,.105,.15,steel,tilt);
          else R(u,Z+off,railY,W-.26,.105,.15,steel);
          for(let k=0;k<=cols;k+=2)R(u+(k/cols-.5)*(W-.37),Z+off,railY/2,.1,railY,.14,slate);
        }
        for(let k=0;k<cols;k++){
          const X=u+(k+.5-cols/2)*pitchX;
          // Separate adjoining A1 frames; each absorber is inset 26 mm.
          // Keep the same cells, row layout, high monitor and roof shadow.
          R(X,Z,.56,pitchX-(machining?.124:.05),.09,length,'solar',tilt);
          R(X,Z,.55,pitchX+(machining?-.072:.014),.053,length+.064,trim,tilt);
          R(X,Z,.617,machining?.055:.03,.028,length,steel,tilt);
        }
      }
    }
    function unit(u,v,n=2){
      const depth=2.58,W=n*2.23+.64;
      shadow(u,v,W+2.72,depth+2.15,.83);
      R(u,v,.27,W+.17,.53,depth+.11,'cement');
      R(u,v,1.08,W,1.26,depth,'wall');
      R(u,v,1.72,W+.22,.14,depth+.2,trim);
      for(const side of [-1,1]){
        R(u,v+side*(depth/2+.04),1.14,W-.21,.88,.13,'grill');
        for(let i=1;i<n;i++)R(u+(i-n/2)*2.23,v+side*(depth/2+.12),1.12,.088,1.03,.1,steel);
      }
      for(let i=0;i<n;i++){
        const X=u+(i+.5-n/2)*2.23;
        Q(X,v,1.86,.98,.22,'metal',0,0,0,.98,22);
        Q(X,v,1.993,.86,.07,rubber,0,0,0,.86,22);
        for(let j=0;j<4;j++)R(X,v,2.045,1.56,.031,.13,slate,0,j*Math.PI/4);
        Q(X,v,2.091,.19,.083,steel);
      }
    }
    function monitor(u,v,W,D,H){
      shadow(u,v,W+2,D+2,.62);
      R(u,v,H/2,W,H,D,steel);
      for(const s of [-1,1]){
        const edge=v+s*(D/2+.052);
        R(u,edge,H*.57,W-.23,H*.58,.16,'glass');
        const div=Math.max(3,Math.round(W/2.22));
        for(let i=1;i<div;i++)R(u+(i/div-.5)*W,edge+s*.103,H*.57,.081,H*.67,.082,trim);
        R(u,edge,H*.21,W+.16,.11,.39,trim);
        R(u,v+s*D/4,H+.16,W+.51,.19,D*.57,'roof',s*.137);
      }
      R(u,v,H+.33,W+.63,.15,.25,slate);
    }
    function exhaust(u,v,height,r){
      shadow(u,v,4.2,4.2,.84);
      Q(u,v,.45,r*1.67,.88,'cement',0,0,0,r*1.67,20);
      Q(u,v,1.2,r*1.36,.83,'metal',0,0,0,r,18);
      Q(u,v,(height+1.5)/2,r,height-1.5,trim,0,0,0,r,18);
      for(const level of [1.68,height*.56,height-.11])Q(u,v,level,r+.075,.15,slate,0,0,0,r+.075,18);
      Q(u,v,height-.71,r+.022,.71,accent,0,0,0,r+.022,18);
      Q(u,v,height+.009,r*.85,.028,rubber,0,0,0,r*.85,18);
      for(const side of [-1,1])P(u,roofTop+height*.55,v,u+side*1.46,roofTop+.15,v,.055,iron);
    }
    function trunk(u,v,W,D,y=.99){
      shadow(u,v,W+1.28,D+1.28,.44);
      R(u,v,y,W,.98,D,'metal');
      const along=W>D, count=Math.round(Math.max(W,D)/2.2);
      for(let i=0;i<count;i++){
        const t=(i+.5)/count-.5, X=u+(along?W*t:0), Z=v+(along?0:D*t);
        R(X,Z,y,along?.08:W+.08,1.08,along?D+.08:.08,slate);
        R(X,Z,.24,along?.15:W+.18,.5,along?D+.18:.15,iron);
      }
    }
    if(code==='A1'){
      monitor(0,-1,w-6,3.45,1.88);
      solarArray(0,7.08,w-5,8.63,12,3);
      for(const u of [-13,0,13])unit(u,-8.5,3);
      trunk(0,-5.61,31,.82);
      for(const u of [-13,0,13])trunk(u,-7.18,.82,2.35);
    }else if(welding){
      for(const u of [-14,0,14]){
        unit(u,-8.5,3);
        trunk(u,1.25,1.52,16);
        exhaust(u+3.24,8.51,6.6,.72);
        trunk(u+1.73,8.51,2.51,1.52);
        for(const side of [-1,1]){
          const X=u+side*3.46;
          for(const v of [-3.4,2.72]){
            shadow(X,v,4.6,4.6);
            Q(X,v,.56,1.47,1.05,steel);
            Q(X,v,1.42,1.31,.91,'grill');
            Q(X,v,2.08,1.63,.54,trim,0,0,0,1.03,18);
            Q(X,v,2.39,.94,.095,'metal');
            trunk(u+side*1.73,v,2.3,.87);
          }
        }
      }
    }else if(paint){
      // Paired filtration banks, top service manifold and a maintenance deck.
      for(const v of [-5.4,1.5,8.4]){
        monitor(-10.25,v,15.7,3.25,1.36);
        unit(5,v,3);
        trunk(11.3,v,6.12,1.44);
      }
      trunk(14.94,1.5,1.77,16.7);
      // This short collar shares the registered joint under the opaque roof
      // bay at the east branch. Reuse the original roof box and sheet heights.
      R(14.26,8.13,.038,.77,.082,.77,'#6f7b78');
      Q(14.26,8.13,.279,.326,.512,'metal',0,0,0,.326,16);
      Q(14.26,8.13,.062,.360,.091,'#7d8985',0,0,0,.346,16);
      for(const v of [-5.4,1.5,8.4]){
        P(14.94,roofTop+1.08,v,17.14,roofTop+1.08,v,.48,'metal');
        exhaust(17.14,v,7.57,.89);
      }
      for(const a of [-1,1]){
        P(-17,roofTop+1.01,-10.55+a*.34,17,roofTop+1.01,-10.55+a*.34,.205,'metal');
        P(17,roofTop+1.01,-10.55+a*.34,17,roofTop+.07,-10.55+a*.34,.205,steel);
      }
      for(let u=-17;u<18;u+=3.4)R(u,-10.55,.39,.25,.78,1.66,iron);
      R(12.82,1.5,1.63,1.46,.14,18.9,'grill');
      for(const u of [12.15,13.49]){
        P(u,roofTop+2.72,-7.95,u,roofTop+2.72,10.95,.048,amber);
        for(let i=0;i<=7;i++)R(u,-7.95+2.7*i,1.38,.071,2.76,.071,iron);
      }
    }else if(code==='B1'){
      for(const u of [-18,-6,6,18]){
        solarArray(u,0,8.63,20.72,4,7);
        const a=u+5.14;
        shadow(a,0,3.2,21,.52);
        R(a,0,.47,1.43,.94,19.2,slate);
        R(a,0,.98,1.46,.14,19.27,'glass');
        for(let k=-4;k<=4;k++)R(a,k*2.3,1.085,1.49,.12,.081,trim);
      }
      for(const u of [-18,0,18])R(u,-11.38,.27,8,.48,.6,iron);
    }else{
      for(const v of [-7.8,0,7.8]){
        monitor(-3.7,v,w-14,2.48,1.1);
        unit(w/2-5.65,v);
      }
      trunk(w/2-2.13,0,1.04,18.5);
      for(const v of [-7.8,0,7.8])trunk(w/2-3.2,v,1.78,1.04);
    }
  }
}

// The two A2 service cases share one closed skin. Unlike a floor plinth,
// the folded wall receivers leave the apron visible under the front edge.
// Keep the original plan and avoid internal faces across the walking mesh.
function weldServiceCase(trim){
  const pos=[],pigment=[],tone=new THREE.Color();
  const put=(v)=>{pos.push(...v);pigment.push(tone.r,tone.g,tone.b);};
  function face(a,b,c,d,color){
    tone.set(color);
    for(const v of [a,b,c,a,c,d])put(v);
  }
  const l=-.625,r=.625,back=-.02,front=1.06,bottom=.28,sill=.392,top=2.18;
  const tray='#657578',receiver='#7d8a8b',hem='#46575a';
  for(const [y,Y,c] of [[bottom,sill,tray],[sill,top,trim]]){
    face([l,y,back],[l,Y,back],[r,Y,back],[r,y,back],receiver);
    face([l,y,front],[r,y,front],[r,Y,front],[l,Y,front],c);
  }
  // The rear returns meet the wall coping at t=.14. The white side sheets
  // stop outboard rather than disappearing into the exposed concrete.
  for(const [t,T,c] of [[back,.21,receiver],[.21,.233,hem],[.233,front,trim]]){
    face([l,bottom,t],[r,bottom,t],[r,bottom,T],[l,bottom,T],tray);
    face([l,top,t],[l,top,T],[r,top,T],[r,top,t],c);
    for(const [y,Y,m] of [[bottom,sill,tray],[sill,top,c]]){
      face([r,y,t],[r,Y,t],[r,Y,T],[r,y,T],m);
      face([l,y,t],[l,y,T],[l,Y,T],[l,Y,t],m);
    }
  }
  const web=lip([[.062,.137],[.062,.221],[.165,.864],[.177,.968],
    [.201,1.011],[.308,1.011],[.308,.137]],'A2 / cheek');
  const p=web.attributes.position;
  tone.set('#819091');
  for(const s of [-1,1])for(let i=0;i<p.count;i++)
    put([s*.535+.131*p.getX(i),p.getY(i),p.getZ(i)]);
  web.dispose();
  const geometry=new THREE.BufferGeometry();
  geometry.name='A2 / wall hung service case';
  geometry.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));
  geometry.setAttribute('color',new THREE.Float32BufferAttribute(pigment,3));
  geometry.computeVertexNormals();
  return {geometry,material:new THREE.MeshStandardMaterial({
    vertexColors:true,roughness:.81,metalness:0,envMapIntensity:.43})};
}

// A1 north only: pair of existing external runs, mounted on real modeled
// standoffs. Keep both pipes, endpoints, walls and original apertures intact.
// Graphics construction only: no process identity, pressure, load or rating.
function fitMillNorthServiceRail(api,face,hall,run){
  const {x,z,d}=hall, Z=z-d/2, {panel:F}=face;
  const pad='#515d62',front='#758183',galv='#899497',shade='#46535a';
  // Bent web beneath each guide; the upper edge lands under the split collar.
  // Cross section is in Y and outward T, so the world rotation at the north
  // face is shared with the original wall, and the gusset is not a decal.
  const web=lip([[-.231,.059],[.016,.059],[.016,.541],[-.037,.541],
    [-.084,.373],[-.231,.127]],'A1 north / paired service rail bracket');
  for(let k=0;k<=6;k++){
    const u=run*(k/6-.5);
    F(u,4.74,.065,.248,.934,.117,pad);
    for(const y of [4.62,4.97]){
      api.shape(web,x-u,y-.132,Z,.177,1,1,front,0,Math.PI);
      F(u,y-.110,.305,.256,.046,.436,front);
      F(u,y-.120,.525,.258,.072,.037,shade);
      api.cyl(x-u,y,Z-.43,.111,.125,galv,0,0,Math.PI/2,.111,12);
    }
  }
  // Two restrained sleeves set away from the existing rainwater downpipes,
  // and square-backed returns around already visible wall-entry stubs.
  for(const q of [-.347,.330])for(const y of [4.62,4.97]){
    api.cyl(x-q*run,y,Z-.43,.118,.246,front,0,0,Math.PI/2,.118,12);
    for(const u of [q*run-.139,q*run+.139])
      api.cyl(x-u,y,Z-.43,.123,.026,galv,0,0,Math.PI/2,.123,12);
  }
  for(const side of [-1,1])for(const y of [4.62,4.97]){
    const u=side*run/2;
    F(u,y,.050,.276,.279,.084,shade);
    api.cyl(x-u,y,Z-.113,.125,.098,galv,Math.PI/2,0,0,.125,12);
  }
}

// One existing B1 east-side ladder. Upper maintenance scenery only:
// retain the modeled rungs, wall anchors, ladder start and walking layer.
// No rooftop input, route, sign, compliance or installation claim.
function fitB1EastLadderTop(api,x,z,h){
  const T=THREE,g=new T.BufferGeometry();
  const source=new T.BoxGeometry(),position=[],color=[],index=[];
  const base=source.attributes.position,ink=new T.Color(),scale=new T.Vector3();
  const M=new T.Matrix4(),rot=new T.Quaternion(),v=new T.Vector3();
  const a=new T.Vector3(),b=new T.Vector3(),axis=new T.Vector3(0,1,0),center=new T.Vector3();
  function addBox(u,y,t,W,H,D,material,q){
    ink.set(material);scale.set(W,H,D);center.set(u,y,t);
    M.compose(center,q,scale);const k=position.length/3;
    for(let i=0;i<base.count;i++){v.fromBufferAttribute(base,i).applyMatrix4(M);position.push(v.x,v.y,v.z);color.push(ink.r,ink.g,ink.b);}
    for(let i=0;i<source.index.count;i++)index.push(k+source.index.getX(i));
  }
  const identity=new T.Quaternion();
  const F=(u,y,t,W,H,D,m)=>addBox(u,y,t,W,H,D,m,identity);
  function P(u,y,t,U,Y,C,w,d,m){
    a.set(u,y,t);b.set(U,Y,C);v.subVectors(b,a);
    const length=v.length();rot.setFromUnitVectors(axis,v.divideScalar(length));
    addBox((u+U)/2,(y+Y)/2,(t+C)/2,w,length,d,m,rot);
  }
  const back='#50595b',edge='#747c79',brace='#626b69',face='#676f6b',worn='#85867a';
  // Formed open-side hoops. Four continuous surfaces plus two actual ends;
  // the open roof side is shaped, not a dark rectangle painted over air.
  for(let y=2.46;y<h+1.10;y+=1.32){
    const row=[];
    for(let j=0;j<=12;j++){
      const t=-Math.PI/2+Math.PI*j/12;
      const X=.45*Math.sin(t),Z=.69+.50*Math.cos(t);
      const k=position.length/3;
      for(const [er,dy] of [[1,-1],[1,1],[-1,1],[-1,-1]]){
        position.push(X+er*.014*Math.sin(t),y+dy*.035,Z+er*.014*Math.cos(t));
        ink.set(er>0?(dy>0?edge:brace):back);color.push(ink.r,ink.g,ink.b);
      }
      if(j===0)index.push(k,k+1,k+2,k,k+2,k+3);
      else{
        const l=row.at(-1);
        for(let i=0;i<4;i++){const n=(i+1)%4;index.push(l+i,k+i,k+n,l+i,k+n,l+n);}
      }
      if(j===12)index.push(k,k+2,k+1,k,k+3,k+2);
      row.push(k);
    }
    for(const side of [-1,1]){
      const U=side*.426;
      F(U,y,.624,.060,.076,.145,brace);
      F(U,y,.598,.069,.077,.035,worn);
      const lo=side*.332;
      F(lo,y,1.03,.048,.102,.034,edge);
    }
  }
  // Four clear, narrow upright flats link the hoops from just above the
  // original cage start. Rails terminate under the top transition.
  for(const u of [-.333,-.166,.166,.333]){
    const t=.69+.50*Math.sqrt(1-(u/.45)**2);
    F(u,(2.46+h+.14)/2,t,.036,h+.14-2.46,.046,back);
  }
  // Galvanized receiver deck on the existing eave line. The support web
  // reaches back to the existing building, not down into the walkway.
  F(0,h+.25,.167,1.18,.061,.756,face);
  F(0,h+.27,.548,1.20,.091,.054,edge);
  F(0,h+.266,-.217,1.19,.069,.041,brace);
  for(const side of [-1,1]){
    // Receivers join the old wall standoffs to the opaque backing strips
    // rather than leaving their ends on an exposed glass pane.
    const rail=side*.35;
    F(rail,5.62,.180,.116,6.354,.135,brace);
    for(const y of [6.1,h-.35]){
      F(rail,y,.112,.181,.233,.075,edge);
      F(rail,y,.242,.084,.151,.062,back);
    }
    const U=side*.497;
    F(U,h-.303,.119,.268,.616,.111,back);
    P(U,h-.51,.104,U,h+.204,.535,.105,.092,brace);
    F(U,h+.196,.315,.127,.082,.721,back);
    F(side*.593,h+.429,.194,.057,.313,.840,brace);
    P(side*.543,h+.264,.509,side*.543,h+1.19,.509,.051,.045,brace);
    P(side*.543,h+.269,-.169,side*.543,h+1.181,-.169,.048,.045,brace);
    P(side*.543,h+1.164,.466,side*.543,h+1.164,-.221,.052,.053,edge);
    F(side*.492,h+.288,.233,.086,.034,.803,worn);
  }
  for(let i=0;i<9;i++)F((i-4)*.106,h+.287,.163,.023,.029,.680,i%4===0?edge:brace);
  g.name='B1 east / fitted upper ladder and landing';
  g.setAttribute('position',new T.Float32BufferAttribute(position,3));
  g.setAttribute('color',new T.Float32BufferAttribute(color,3));g.setIndex(index);
  g.computeVertexNormals();g.computeBoundingBox();
  api.shape(g,x,0,z,1,1,1,new T.MeshStandardMaterial({
    vertexColors:true,roughness:.64,metalness:.33,envMapIntensity:.57
  }),0,Math.PI/2);
  source.dispose();
}

// Single existing A3 west spandrel at the south corner. The closed
// painted shell, lower grille, apron and corner doors are untouched.
// Architectural casing only, no physical ventilation/measurements claim.
function fitA3WestServiceFront(api,x,z,h){
  const T=THREE,unit=new T.BoxGeometry(), g=new T.BufferGeometry();
  const P=unit.attributes.position,N=unit.attributes.normal;
  const pos=[],norm=[],col=[],idx=[],C=new T.Color();
  function fold(u,y,t,W,H,D,tone,angle=0){
    const k=pos.length/3,c=Math.cos(angle),s=Math.sin(angle);C.set(tone);
    for(let i=0;i<P.count;i++){
      const v=P.getY(i)*H,w=P.getZ(i)*D,ny=N.getY(i),nz=N.getZ(i);
      pos.push(u+W*P.getX(i),y+c*v-s*w,t+s*v+c*w);
      norm.push(N.getX(i),c*ny-s*nz,s*ny+c*nz);
      col.push(C.r,C.g,C.b);
    }
    for(let i=0;i<unit.index.count;i++)idx.push(k+unit.index.getX(i));
  }
  const R=h-2.3;
  const main='#66736e',reveal='#3b4b47',face='#596b62',trim='#819087',steel='#707f77';
  // The inner opening has a real dark reveal with an opaque backing; no
  // new penetration or clear view through the existing wall.
  fold(0,R,.118,2.45,1.861,.067,reveal);
  for(const side of [-1,1]){
    const U=side*1.307;
    fold(U,6.43,.108,.154,8.036,.039,reveal);
    fold(U,6.43,.167,.112,8.036,.114,main);
    fold(U+side*.048,6.43,.157,.026,8.02,.102,trim);
    // Deep return that carries the top louver cassette rather than painting a
    // floating panel. The long fold continues to the visible cover center.
    fold(side*1.178,R,.235,.169,1.894,.243,main);
    fold(side*1.113,R,.318,.037,1.878,.114,steel);
    fold(side*1.133,5.322,.139,.102,3.04,.108,main);
    fold(side*1.206,3.714,.15,.095,.25,.139,steel);
  }
  fold(0,R+.971,.245,2.674,.137,.302,main);
  fold(0,R+1.052,.203,2.705,.042,.241,trim,-.11);
  fold(0,R-.977,.256,2.609,.111,.277,main);
  fold(0,R-.994,.376,2.598,.048,.063,trim);
  fold(0,5.327,.106,2.293,3.015,.046,face);
  fold(0,6.847,.164,2.475,.059,.173,trim);
  fold(0,3.792,.148,2.488,.067,.144,main);
  for(const u of [-.729,.729])fold(u,5.329,.144,.033,2.96,.062,'#667870');
  for(let i=0;i<13;i++){
    const y=R+.767-i*.128;
    fold(0,y,.245,2.197,.047,.188,i%4===0?steel:main,-.235);
    fold(0,y-.020,.328,2.163,.037,.042,trim,-.12);
  }
  // Vertical packers tie the blade ends to the channel; shadows are from
  // the ordinary scene lighting, not mapped bars or fake glowing strips.
  for(const u of [-1.006,1.006])fold(u,R,.196,.055,1.670,.079,steel);
  g.name='A3 west / formed service louvre and receiver';
  g.setAttribute('position',new T.Float32BufferAttribute(pos,3));
  g.setAttribute('normal',new T.Float32BufferAttribute(norm,3));
  g.setAttribute('color',new T.Float32BufferAttribute(col,3));
  g.setIndex(idx);g.computeBoundingBox();
  api.shape(g,x,0,z,1,1,1,new T.MeshStandardMaterial({
    vertexColors:true,roughness:.66,metalness:.27,envMapIntensity:.56
  }),0,-Math.PI/2);
  unit.dispose();
}

// One sheltered maintenance-side wall layer, outboard of the closed A3
// east skin only. Unrelated to the working entrance or ventilation grilles.
function a3EastApronEave(api,hall){
  const xyz=[],rgb=[],index=[],tone=new THREE.Color();
  const A=-8.70,B=6.63,drain=.032;
  const grade=u=>drain*(B-u)/(B-A);
  function face(a,b,c,d,color){
    const i=xyz.length/3;xyz.push(...a,...b,...c,...d);tone.set(color);
    for(let j=0;j<4;j++)rgb.push(tone.r,tone.g,tone.b);
    index.push(i,i+1,i+2,i,i+2,i+3);
  }
  // Sections are (projection, height), going around CCW in this order.
  function extrusion(a,b,points,colors,falls=true){
    const go=(u,[t,y])=>[u,y+(falls?grade(u):0),t];
    for(let j=0;j<points.length;j++){
      const p=points[j],n=points[(j+1)%points.length];
      face(go(a,p),go(b,p),go(b,n),go(a,n),colors[j%colors.length]);
    }
    tone.set(colors[0]);
    for(const [u,reverse] of [[a,false],[b,true]]){
      const i=xyz.length/3;
      for(const p of points){xyz.push(...go(u,p));rgb.push(tone.r,tone.g,tone.b);}
      for(let j=1;j<points.length-1;j++)index.push(i,reverse?i+j+1:i+j,reverse?i+j:i+j+1);
    }
  }
  // 1.10 m deep standing seam eave, with return joints and its own drop.
  // The end gutter aligns to the pre-existing A3 rain line, not a new
  // penetration. The sheet stays below the clerestory and all vent heads.
  extrusion(A,B,[[.041,4.825],[1.073,4.675],[1.086,4.742],[.041,4.907]],
    ['#425454','#354a4c','#84918e','#8b9691']);
  extrusion(A,B,[[-.021,4.849],[.082,4.848],[.082,4.959],[-.021,4.981]],
    ['#3b4b4b','#465b5b','#798883','#51645f']);
  extrusion(A,B,[[1.023,4.607],[1.153,4.607],[1.191,4.653],[1.157,4.785],[1.080,4.789],[1.027,4.729]],
    ['#455959','#4c6160','#647975','#a0aaa4','#768682','#536560']);
  // Distinct standing seams but no repeating high-contrast striping.
  for(let i=1;i<15;i++){
    const u=A+(B-A)*i/15;
    extrusion(u-.011,u+.011,[[.093,4.876],[1.057,4.725],[1.059,4.753],[.092,4.905]],
      ['#60736e','#697b75','#91a09a','#7f9088']);
  }
  // Boxed cantilever shoes contact the facade; open triangular steel webs
  // form true visible depth. The lower point stays >3.85 m from the pavement.
  const supports=[-7.0,-3.56,0,3.51,6.23];
  for(const u of supports){
    extrusion(u-.100,u+.100,[[-.014,3.958],[.078,3.958],[.078,4.837],[-.014,4.846]],
      ['#465653','#4c5d5b','#6e7d75']);
    extrusion(u-.064,u+.064,[[.067,4.705],[1.078,4.575],[1.078,4.658],[.067,4.800]],
      ['#3d5354','#4d615d','#627670']);
    extrusion(u-.055,u+.055,[[.074,3.999],[1.055,4.585],[1.055,4.655],[.076,4.111]],
      ['#3a5353','#4e6260','#667975']);
  }
  // Tight folded rain return over the old downward pipe (u=7.37 at L=28).
  const legacyPipe=hall.d*.25+.37;
  const link=(u,y,t,U,Y,T,r,mat)=>{
    api.beam(hall.x+hall.w/2+t,y,hall.z-u,hall.x+hall.w/2+T,Y,hall.z-U,r,mat);
  };
  link(B-.014,4.646,1.106,legacyPipe,4.589,.31,.058,'#5f7371');
  link(legacyPipe,4.589,.31,legacyPipe,4.48,.20,.058,'#566d68');
  const g=new THREE.BufferGeometry();
  g.name='A3 east / folded service apron eave';
  g.setAttribute('position',new THREE.Float32BufferAttribute(xyz,3));
  g.setAttribute('color',new THREE.Float32BufferAttribute(rgb,3));
  g.setIndex(index);g.computeVertexNormals();g.computeBoundingBox();
  const m=new THREE.MeshStandardMaterial({vertexColors:true,color:0xffffff,roughness:.62,metalness:.21,envMapIntensity:.54});
  m.name=g.name;
  api.shape(g,hall.x+hall.w/2,0,hall.z,1,1,1,m,0,Math.PI*.5);
}


// B2 personnel entrance (not its nearby loading dock). Replace the
// three original slab shapes by one folded steel assembly. The positions
// of wall skin, hanger rods, door, steps, path and sign remain the originals.
function addB2PedestrianCanopy(api,x,z,width){
  const xyz=[],rgb=[],indices=[],color=new THREE.Color();
  const end=(width-.39)/2,skin=end-.052;
  const faces={
    deck:'#707c7f',seam:'#828a85',edge:'#3c4c50',
    frame:'#414e52',bright:'#8d9590',soffit:'#727e7e',
    bronze:'#805643',fold:'#9b7358',inside:'#51483f',
    draw:'#5e6867',contact:'#424e50'
  };
  function emit(corners,tone,reverse=false){
    const i=xyz.length/3;color.set(tone);
    for(const a of corners){xyz.push(...a);rgb.push(color.r,color.g,color.b);}
    if(corners.length===3)indices.push(i,reverse?i+2:i+1,reverse?i+1:i+2);
    else if(reverse)indices.push(i,i+3,i+2,i,i+2,i+1);
    else indices.push(i,i+1,i+2,i,i+2,i+3);
  }
  // Profile points are [projected depth, height], counter-clockwise.
  function strip(a,b,p,tints){
    const go=(u,[v,y])=>[u,y,v];
    const q=p.map(([v,y])=>new THREE.Vector2(v,y)),N=q.length;
    for(let i=0;i<N;i++){
      const j=(i+1)%N;
      emit([go(a,p[i]),go(b,p[i]),go(b,p[j]),go(a,p[j])],tints[i%tints.length]);
    }
    for(const ix of THREE.ShapeUtils.triangulateShape(q,[])){
      emit(ix.map(j=>go(a,p[j])),tints[0],false);
      emit(ix.map(j=>go(b,p[j])),tints[0],true);
    }
  }
  const edge=faces.edge, frame=faces.frame, contact=faces.contact;
  // A shed pitch within the original hood projection. Downturned edge,
  // folded flashing against the existing facade, not a fake floating plate.
  strip(-skin,skin,[[.375,3.486],[2.737,3.433],[2.733,3.487],[.375,3.592]],
    [edge,frame,faces.deck,faces.seam]);
  strip(-skin,skin,[[.482,3.486],[.565,3.479],[.570,3.625],[.480,3.642]],
    [frame,faces.deck,faces.bright,edge]);
  // A closed front channel with a dark reveal and a crease in the original
  // warm finish. Its deepest point is no further than the former 2.88m lip.
  strip(-end,end,[[2.646,3.315],[2.845,3.291],[2.879,3.316],[2.879,3.438],
    [2.853,3.480],[2.756,3.489],[2.689,3.448]],
    [faces.inside,faces.draw,faces.bronze,faces.fold,faces.deck,contact,edge]);
  // Dark galvanized closed returns. They touch both the flashing and the
  // front channel, while the center field stays thinner than the rails.
  const rails=[-skin+.041,skin-.041];
  for(const u of rails)strip(u-.042,u+.042,[[.434,3.313],[2.735,3.308],[2.729,3.428],[.436,3.488]],
      [edge,faces.inside,frame,faces.deck]);
  strip(-skin,skin,[[.487,3.283],[.661,3.283],[.674,3.486],[.487,3.498]],
    [frame,edge,faces.draw,contact]);
  strip(-skin+.087,skin-.087,[[2.460,3.294],[2.741,3.290],[2.742,3.414],[2.457,3.425]],
    [edge,contact,frame,faces.draw]);
  // Eight actual broad soffit cassettes (the normal pedestrian sees these,
  // not just a roof render). The open seams are dark recesses against the
  // actual overhead deck, no texture or artificial lamps.
  const widthUsable=2*(skin-.108),start=-widthUsable/2;
  for(let i=0;i<8;i++){
    const a=start+widthUsable*i/8+.012,b=start+widthUsable*(i+1)/8-.012;
    const color=i===0||i===7?'#677777':faces.soffit;
    strip(a,b,[[.646,3.354],[2.5,3.328],[2.528,3.388],[.652,3.425]],
      [color,faces.draw,faces.seam,contact]);
  }
  const rod=width/2-.65;
  for(const q of [-1,1]){
    // Hanger terminations follow the prior steel ties at [4.82,.58] and
    // [3.53,2.53]. The covers make their contact readable, not merely add dots.
    const u=q*rod,a=u-.119,b=u+.119;
    strip(a,b,[[.477,4.672],[.632,4.693],[.656,4.992],[.477,5.012]],
      [contact,faces.draw,frame,contact]);
    strip(a,b,[[.537,4.761],[.713,4.766],[.748,4.828],[.690,4.887],[.547,4.885]],
      [edge,faces.bright,faces.draw,frame,contact]);
    strip(a,b,[[2.395,3.442],[2.602,3.432],[2.591,3.575],[2.407,3.586]],
      [edge,contact,faces.draw,frame]);
    strip(a-.12,b+.12,[[2.331,3.322],[2.649,3.305],[2.633,3.391],[2.352,3.415]],
      [edge,faces.inside,frame,faces.draw]);
  }
  const g=new THREE.BufferGeometry();
  // The existing near-facade renderer retains this documented B2 prefix.
  g.name='B2 course entry / folded steel personnel canopy';
  g.setAttribute('position',new THREE.Float32BufferAttribute(xyz,3));
  g.setAttribute('color',new THREE.Float32BufferAttribute(rgb,3));
  g.setIndex(indices);g.computeVertexNormals();g.computeBoundingBox();
  const m=new THREE.MeshStandardMaterial({vertexColors:true,roughness:.65,metalness:.20,envMapIntensity:.46});
  m.name=g.name;
  api.shape(g,x,0,z,1,1,1,m);
}

// West B2 corridor: build the opaque visual skin separately from the
// existing continuous wall. Nothing here opens a physical passage.
function b2WestSkin(F,shape,L){
  // Folded steel, a closed returned section extruded along the panel's height.
  // Simulated profiles: no claim about this example's real fire or weather rating.
  const outline=[[-.5,.04],[-.5,.114],[-.465,.114],[-.378,.236],
    [.337,.236],[.43,.155],[.5,.155],[.5,.04],[.382,.04],
    [.297,.195],[-.342,.195],[-.43,.079]];
  const n=outline.length, points=[], ix=[];
  for(const y of [-.5,.5])for(const [u,t] of outline)points.push(u,y,t);
  const pairs=outline.map(([u,t])=>new THREE.Vector2(u,t));
  const area=THREE.ShapeUtils.area(pairs);
  for(const [a,b,c] of THREE.ShapeUtils.triangulateShape(pairs,[])){
    ix.push(a,b,c,a+n,c+n,b+n); // x-z counterclockwise maps to -Y.
  }
  for(let j=0;j<n;j++){
    const k=(j+1)%n;
    if(area<0)ix.push(j,k,j+n,k,k+n,j+n);
    else ix.push(j,j+n,k,k,j+n,k+n);
  }
  const indexed=new THREE.BufferGeometry();
  indexed.setAttribute('position',new THREE.Float32BufferAttribute(points,3));indexed.setIndex(ix);
  const fold=indexed.toNonIndexed();indexed.dispose();fold.computeVertexNormals();
  fold.name='B2 west / insulated return cassette';

  const edge='#50595b', bed='#4b5456', zinc='#9da5a1';
  const lower='#a4a39a', recess='#353f41', slat='#6d7776';
  // Wall plinth up to 2.20 m is verbatim from the former drawing; this new
  // concrete return begins above the collision field's 2.05 m upper bound.
  F(0,3.26,.083,L-.27,2.12,.12,lower);
  F(0,4.37,.17,L-.34,.095,.34,edge);
  F(0,4.46,.124,L-.32,.104,.243,zinc);
  F(0,6.825,.05,L-.21,4.63,.10,bed);
  F(0,9.174,.162,L-.23,.164,.292,edge);
  F(0,9.259,.176,L-.25,.050,.328,zinc);

  const cap=4.52,head=9.092;
  const color=['#909b99','#8a9694','#929c99','#8c9795','#909a98','#879391'];
  const runs=[[-L/2+.13,-2.26],[2.26,L/2-.13]];
  for(let block=0;block<runs.length;block++){
    const [from,to]=runs[block],k=Math.round((to-from)/1.03),p=(to-from)/k;
    for(let j=0;j<k;j++){
      const u=from+p*(j+.5);
      shape(fold,u,(cap+head)*.5,0,p-.024,head-cap,.9,color[(j+block*2)%color.length]);
    }
  }
  // Consolidate the existing west side louver centred over this service bay.
  // Its blades are physical, but the grille has the original opaque backing.
  const low=5.90,high=7.94;
  for(const [a,b] of [[cap,low],[high,head]])for(const u of [-1.10,0,1.10])
    shape(fold,u,(a+b)*.5,0,1.076,b-a,.60,'#808d8c');
  for(const x of [-2.05,2.05]){
    F(x,(cap+head)*.5,.135,.26,head-cap,.205,edge);
    F(x,(cap+head)*.5,.237,.085,head-cap,.051,zinc);
  }
  F(0,(low+high)*.5,.122,3.89,high-low,.117,recess);
  for(const x of [-1.86,1.86])F(x,(low+high)*.5,.255,.179,high-low,.274,edge);
  F(0,high-.038,.252,3.879,.113,.292,edge);
  F(0,low+.035,.282,3.879,.125,.352,zinc);
  for(const x of [-.595,.595])F(x,(low+high)*.5,.231,.082,high-low-.142,.148,edge);
  const louver=lip([[-.051,.323],[-.025,.263],[.033,.088],[.063,.088],
    [.016,.212],[-.004,.285],[-.024,.323]],'B2 west / weather louver blade');
  for(let j=0;j<11;j++)shape(louver,0,low+.159+j*.174,0,3.53,1,1,slat);

  // This shadow joint marks precast panel lifts, not decorative racing stripes.
  for(const x of [-8.58,-4.29,4.29,8.58])F(x,3.23,.145,.031,1.98,.025,edge);
}

// B2-02 faces the first unobstructed lane. Preserve every part in the walk
// and headroom volumes, changing only their surface finishes. The folded
// shelter head stays above the original 4.14 m opening.
function b2Dock02(api,x,z){
  const box=(u,y,t,...p)=>api.box(x+u,y,z+t,...p);
  const coat=(name,W,H,draw,roughness,metalness)=>{
    const layer=()=>{
      const canvas=document.createElement('canvas');
      canvas.width=W;canvas.height=H;return canvas.getContext('2d');
    };
    const color=layer(),height=layer(),rough=layer();
    function fill(ctx,c,...rect){ctx.fillStyle=c;ctx.fillRect(...rect);}
    fill(height,'#888',0,0,W,H);fill(rough,'#eee',0,0,W,H);
    draw(color,height,rough,fill);
    const map=new THREE.CanvasTexture(color.canvas);
    map.colorSpace=THREE.SRGBColorSpace;
    return new THREE.MeshStandardMaterial({name,map,roughness,metalness,envMapIntensity:.69,
      bumpMap:new THREE.CanvasTexture(height.canvas),bumpScale:.018,
      roughnessMap:new THREE.CanvasTexture(rough.canvas)});
  };
  const sheet=coat('B2-02 / pressed enamel',768,770,(c,h,r,fill)=>{
    // Eleven courses with a single glazed belt. Dark return near the guides
    // and a rubbed strip along the first steel section above the bottom seal.
    fill(c,'#c5bfae',0,0,768,770);
    fill(c,'#385b61',0,280,768,140);
    for(let i=0;i<11;i++){
      const y=i*70;
      if(i===4||i===5)continue;
      fill(c,'#1b1b1b44',0,y,768,8);
      fill(c,'#fffce82c',0,y+65,768,4);
      for(const p of [19,48]){
        fill(c,'#2527283d',0,y+p,768,2);
        fill(c,'#fffbe193',0,y+p+2,768,1.5);
        fill(h,'#252525',0,y+p,768,2.5);
      }
      for(const q of [108,349,590]){
        fill(h,'#777',q,y+23,178,22);
        fill(r,'#ccc',q,y+23,178,22);
      }
    }
    const edge=c.createLinearGradient(0,0,768,0);
    for(const [p,a] of [[0,.7],[.14,.16],[.22,0],[.78,0],[.86,.16],[1,.7]])edge.addColorStop(p,'rgba(39,31,22,'+a+')');
    fill(c,edge,0,0,768,770);
    for(let i=0;i<195;i++){
      const u=120+i*139%537,y=635+(i*29%59)+Math.sin(i)*4;
      fill(c,i%3?'#76573e28':'#eee9de55',u,y,2+i%13,1);
      fill(r,'#888',u,y,3+i%13,1.5);
    }
  },.53,.14);
  sheet.map.anisotropy=4;
  const flap=coat('B2-02 / rubber curtain',160,1024,(c,h,r,fill)=>{
    fill(c,'#424846',0,0,160,1024);
    for(const side of [0,1]){
      const edge=side?146:0;
      fill(c,'#272c2b',edge,0,14,1024);
      fill(h,'#bbb',edge,0,14,1024);
      fill(c,'#ac9f80',edge+7,0,1.6,1024);
    }
    fill(c,'#cc9441',61,242,38,613);
    fill(r,'#999',61,242,38,613);
    for(let i=0;i<4;i++)fill(c,'#454847',61,268+43*i,38,14);
    for(let j=0;j<7;j++){
      fill(c,'#131a1c99',4,126+128*j,152,5);
      fill(h,'#333',4,126+128*j,152,5);
      fill(c,'#b9b8ac59',5,131+128*j,150,2);
    }
    // Restrained vertical polishing where a box body rubs against the seal.
    for(let i=0;i<95;i++){
      const u=17+(i*43%129),y=330+((i*17)%444);
      fill(c,i%2?'#c0c0b73b':'#15151844',u,y,1.5,13+i%35);
      fill(r,'#555',u,y,2,17+i%41);
    }
  },.84,0);
  const pane=coat('B2-02 / shaded glazing',288,112,(c,h,r,fill)=>{
    const tint=c.createLinearGradient(0,0,0,112);
    for(const [p,color] of [[0,'#41545b'],[.13,'#69818a'],[.85,'#536871'],[1,'#414e58']])tint.addColorStop(p,color);
    fill(c,tint,0,0,288,112);
    for(const [a,b,w,d] of [[0,0,288,7],[0,105,288,7],[0,0,7,112],[281,0,7,112]]){
      fill(c,'#242923',a,b,w,d);
      fill(h,'#aaa',a,b,w,d);
      fill(r,'#fff',a,b,w,d);
    }
    fill(c,'#83908c',8,102,272,2);
    fill(r,'#555',10,10,268,92);
    for(let i=0;i<60;i++)fill(c,'#95887938',9+i*17%269,99-i%4,2+i%3,1);
  },.56,0);
  // Fabric returns are tucked under a continuous pressed cap. The central
  // flap sags between fixings and the overlap at each corner steps forward.
  const cap=lip([[-.08,.17],[-.08,1.112],[-.185,1.139],[-.187,1.181],
    [-.069,1.185],[.016,1.087],[.031,.17]],'B2-02 / folded rain return');
  api.shape(cap,x,4.87,z,4.682,1,1,'#9b9a8e');
  box(0,4.675,.587,4.55,.295,.85,'#242b2d');
  for(const s of [-1,1])box(s*2.116,4.368,.613,.329,.456,.859,'#353a39');
  box(0,4.703,1.178,4.6,.105,.054,'#576261');
  for(let i=-9;i<=9;i++)api.cyl(x+i*.246,4.701,z+1.216,.021,.027,'metal',Math.PI/2,0,0,.021,6);
  const p=[],colors=[],index=[];
  const ribs=[[-2.282,-1.92],[-1.93,-1.61],[-1.62,-1.32],[-1.33,1.33],
    [1.32,1.62],[1.61,1.93],[1.92,2.282]];
  for(const [lo,hi] of ribs){
    const count=Math.ceil((hi-lo)*29),pitch=count+1;
    const outer=lo>0||hi<0,side=outer?Math.round((Math.abs((lo+hi)/2)-1.47)/.32):0;
    const tint=new THREE.Color(outer?'#434748':'#394246');
    for(const v of [0,.045,.06,.08,.18,.36,.59,.81,1]){
      for(let i=0;i<=count;i++){
        const f=i/count,u=lo+f*(hi-lo),arch=Math.sin(f*Math.PI);
        const y=4.744-(1-v)*(outer?.49+arch*.04:.533+.061*arch);
        const fold=Math.cos(17*u)*.015+Math.sin(7*u)*.021;
        const t=1.138+(1-v)*(outer?.028+side*.028+arch*.048:.025*arch+fold);
        p.push(u,y,t);
        const k=v===.06?.23:v===.08?1.5:i===0||i===count?.46:1;
        colors.push(k*tint.r,k*tint.g,k*tint.b);
        if(i&&v){
          const n=p.length/3-1;index.push(n-pitch-1,n-pitch,n,n-pitch-1,n,n-1);
        }
      }
    }
  }
  const fabric=new THREE.BufferGeometry();
  fabric.setAttribute('position',new THREE.Float32BufferAttribute(p,3));
  fabric.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));
  fabric.setIndex(index);fabric.computeVertexNormals();fabric.name='B2-02 / layered head curtain';
  api.shape(fabric,x,0,z,1,1,1,new THREE.MeshStandardMaterial({
    vertexColors:true,side:THREE.DoubleSide,roughness:.71,envMapIntensity:.55
  }));
  box(0,4.502,1.211,.828,.439,.052,'#8e784c');
  api.sign(x,4.502,z+1.24,.803,.414,'02','#d2a04f','#242927');
  return {sheet,flap,window:pane};
}

/* On the original metre-scale door carriers: folded trim, fasteners and
   finishes only. The collision hulls and the door states stay in their owners. */

export const exitLeafPocket=Object.freeze({width:.62,sill:1.605,head:2.045});
const sets=new WeakMap();
const finishMix=(a,b,t)=>a+(b-a)*t;
function texture(bytes,w,h,format,colorSpace){
  const map=new THREE.DataTexture(bytes,w,h,format);
  if(colorSpace)map.colorSpace=colorSpace;
  map.generateMipmaps=true;map.minFilter=THREE.LinearMipmapLinearFilter;
  map.magFilter=THREE.LinearFilter;map.needsUpdate=true;
  return map;
}

// Not a repeated dirt image: gradual rain tracks near joints, wear strongest
// near the bottom edge, and faint rolled metal grain. Fixed seed, offline.
function skin(name,tint,{metalness=.28,roughness=.56,belt=false,glass=false,brush=false,enamel=false,courses=belt?11:13}={}){
  const w=128,h=256,rgba=new Uint8Array(w*h*4),relief=glass?null:new Uint8Array(w*h);
  const sheen=enamel||brush?new Uint8Array(w*h*2):null;
  const inSrgb=new THREE.Color(tint).getRGB(new THREE.Color(),THREE.SRGBColorSpace);
  const srgbBytes=[inSrgb.r,inSrgb.g,inSrgb.b].map(n=>n*255);
  let seed=314159;
  const random=()=>((seed=Math.imul(seed,1664525)+1013904223|0)>>>0)/4294967296;
  const column=Array.from({length:17},random),grain=Array.from({length:h},random);
  // Coordinates, fibre tracks and wear envelopes are constant down a column
  // or across a row. Keep one RNG draw per actual texel, in its original order.
  const columns=Array.from({length:w},(_,x)=>{
    const u=(x+.5)/w,col=u*15,index=Math.floor(col),a=col-index;
    const track=finishMix(column[index],column[index+1],a*a*(3-2*a));
    const border=Math.min(u,1-u),edge=1-Math.min(1,border*20);
    return {u,track,border,edge,touchU:enamel?Math.sin(u*Math.PI)**1.5:0};
  });
  for(let y=0;y<h;y++){
    const v=(y+.5)/h,foot=(1-v)**6,course=(v*courses)%1;
    const touchY=enamel?Math.exp(-((v-.383)**2)/.0032):0;
    for(let x=0;x<w;x++){
      const {u,track,border,edge,touchU}=columns[x],k=y*w+x;
      const grit=random()-.5,touch=touchY*touchU;
      let delta;
      if(glass){
        // Opaque smoked vision panels on already-solid model leaves, not holes.
        // Detailed recessed-looking gasket and sill silhouette on the face.
        const rim=Math.min(border*1.6,v,1-v);
        delta=rim<.065?-.33:rim<.092?-.11:
          .035+v*.17+Math.sin(u*7.8+v*2.3)*.027+(track-.5)*.031-.085*(1-v)**4;
      }else{
        delta=(track-.52)*(enamel?.033:.075+.054*foot)+grit*(brush?.018:.04)
          -(enamel?.048:.14)*foot-(enamel?.024:.057)*edge+.016*touch
          +(grain[y]-.5)*(brush?.091:.025);
        if(belt)delta+=(v>.48&&v<.63?-.04:0)+(course<.15?-.034:course>.86?.043:0);
      }
      for(let j=0;j<3;j++)rgba[4*k+j]=Math.min(255,Math.max(0,srgbBytes[j]*(1+delta)+(glass?1.5:0)));
      rgba[4*k+3]=255;
      if(relief)relief[k]=Math.round(128+grit*(brush?6:10)+(grain[y]-.5)*(brush?13:8)+8*(track-.5));
      if(sheen){
        // Three.js samples G as linear roughness. Dirtier lower coating is
        // duller; no standalone colour brightening to fake a reflection.
        const r=enamel?.931+.022*grit+.052*foot-.111*touch+.031*(track-.5):
          .935+.057*(grain[y]-.5)+.018*grit+.032*edge;
        sheen[2*k]=255;sheen[2*k+1]=Math.round(Math.min(1,r)*255);
      }
    }
  }
  return new THREE.MeshStandardMaterial({name,color:0xffffff,metalness,roughness,envMapIntensity:glass?.92:.66,
    map:texture(rgba,w,h,THREE.RGBAFormat,THREE.SRGBColorSpace),
    ...(relief?{bumpMap:texture(relief,w,h,THREE.RedFormat),bumpScale:enamel?.00058:brush?.001:.0024}:{}),
    ...(sheen?{roughnessMap:texture(sheen,w,h,THREE.RGFormat)}:{})});
}

export function doorFinishes(api){
  if(sets.has(api))return sets.get(api);
  const std=(name,color,roughness,metalness)=>new THREE.MeshStandardMaterial({name,color,roughness,metalness,envMapIntensity:.62});
  // Only these new finishes may be visual-only. Shared wall and leaf boxes
  // continue to be collected by all original movement and visibility checks.
  const geometry=(g,name)=>{g.name='Factory door finish / '+name;g.userData.doorFinishOnly=true;return g;};
  const bar=geometry(new THREE.BoxGeometry(),'folded accessories');
  const bolt=geometry(new THREE.CylinderGeometry(1,1,1,6),'hex fasteners');
  const metal=std('Factory door / folded zinc return','#899396',.46,.46);
  const shade=std('Factory door / painted join','#545d60',.68,.22);
  const seal=std('Factory door / dry rubber gasket','#303636',.89,.03);
  const panel=(x,y,z,w,h,d,m,angle=0)=>api.shape(bar,x,y,z,w,h,d,m,0,angle);
  const fixing=(x,y,z,r,d,angle=0)=>api.shape(bolt,x,y,z,r,d,r,metal,Math.PI/2,0,-angle);
  const lazy=(o,key,make)=>Object.defineProperty(o,key,{get(){
    const value=make();Object.defineProperty(o,key,{value});return value;
  },configurable:true});
  const hinge=geometry(new THREE.CylinderGeometry(1,1,1,12),'steel hinge knuckles');
  const hingeBarrel=(x,y,z,r,h)=>api.shape(hinge,x,y,z,r,h,r,metal);
  const greenFrame=std('Factory door / deep green powder-coated jamb','#324d3e',.59,.17);
  let greenLeaf;
  function exitFacing(x,z,angle){
    if(!greenLeaf){
      const half=.704,base=.059,upper=2.625,{width,sill,head}=exitLeafPocket;
      function ring(path,left,right,bottom,top){
        path.moveTo(left,bottom);path.lineTo(right,bottom);path.lineTo(right,top);
        path.lineTo(left,top);path.closePath();return path;
      }
      const boundary=ring(new THREE.Shape(),-half,half,base,upper);
      boundary.holes.push(ring(new THREE.Path(),-width/2,width/2,sill,head));
      greenLeaf=geometry(new THREE.ExtrudeGeometry(boundary,{curveSegments:1,steps:1,bevelEnabled:false,depth:.027}),
        'continuous enamel skin with vision opening');
      greenLeaf.translate(0,0,-.0135);
      // One continuous enamel UV field across the four sides of the cutout.
      const uv=greenLeaf.attributes.uv,pos=greenLeaf.attributes.position;
      for(let i=0;i<uv.count;i++)uv.setXY(i,.5+pos.getX(i)/(half*2),(pos.getY(i)-base)/(upper-base));
    }
    api.shape(greenLeaf,x,0,z,1,1,1,kit.personnel,0,angle);
  }
  const kit={metal,shade,seal,panel,fixing,hingeBarrel,greenFrame,exitFacing};
  function continuousRoll(name,tint,leafHeight){
    const m=skin(name,tint,{belt:true});
    // A raised 45 mm joint continues the full leaf's finish, not another
    // eleven painted courses squeezed into that joint. Keep the existing
    // mesh, material textures and side/upper-face mapping.
    m.onBeforeCompile=shader=>{
      shader.vertexShader=shader.vertexShader.replace('#include <uv_vertex>',`
        #include <uv_vertex>
        #if defined(USE_INSTANCING) && defined(USE_MAP) && defined(USE_BUMPMAP)
          if(abs(instanceMatrix[1].y-.045)<.00001 && abs(normal.z)>.95){
            float rollV=(instanceMatrix[3].y+instanceMatrix[1].y*position.y)/${leafHeight.toFixed(2)};
            vMapUv.y=rollV;
            vBumpMapUv.y=rollV;
          }
        #endif
      `);
    };
    m.customProgramCacheKey=()=>`closed-dock-roll-uv-${leafHeight}`;
    return m;
  }
  lazy(kit,'sectional',()=>continuousRoll('Factory door / rolled blue-grey steel','#89949a',4.82));
  lazy(kit,'warehouse',()=>continuousRoll('Factory door / rolled warm-grey steel','#9c9b90',4.56));
  lazy(kit,'lining',()=>skin('Factory door / galvanized back sheet','#89929a',{belt:true,roughness:.49,metalness:.32,courses:13}));
  lazy(kit,'personnel',()=>skin('Factory door / low-sheen green enamel leaf','#49765b',{roughness:.63,metalness:.12,enamel:true}));
  lazy(kit,'kick',()=>skin('Factory door / satin kick plate','#929c9e',{brush:true,roughness:.46,metalness:.46}));
  lazy(kit,'vision',()=>skin('Factory door / smoked vision pane','#4c6065',{glass:true,roughness:.32,metalness:0}));
  sets.set(api,kit);return kit;
}
