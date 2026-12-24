/* Original workshop assets. All distances in metres, +Y up. Local X points
   outwards from the centre aisle on both sides. Mirror geometry, never glyphs.
   The host batches like primitives and owns all GPU resources. */
import {addClamp} from './factory-w01-clamp.js';
import {addMistCollector} from './factory-a1-lev.js';
import {addSprayFan} from './factory-a3-ef01.js';
import {addP1BoothFit} from './factory-a3-p1-booth.js';
import {addP2Cassettes} from './factory-a3-p2-cassettes.js';
import {addBenchBalancer} from './factory-b1-balancer.js';
import {addA1Plate} from './factory-a1-plate.js';
import {addMC02ClosedShell} from './factory-mc02-closed-enclosure.js';
import {addMC01Shell,addA1NearToolCart,addFirstA1WorkBed,addFirstA1PostMount,addFirstA1Spindle} from './factory-mc01-enclosure.js';
import {addWeldHeader} from './factory-a2-weld-header.js';
import {addW01Kit, addW01Riser, addW01HoodNameplate, nearShadePlate} from './factory-a2-workcell.js';
import {addL01Workbench} from './factory-b1-l01-workbench.js';
// Illustrative stock, not a loading plan or an inventory snapshot. The
// staffed aisle, marked transfer bays and first two rack bays are unchanged.
// From the access end, each character is one vertical level above its deck.
// Bulk cases, grouped cartons, half picks and low transit bins are purposely
// distributed by delivery batch, not a repeated colour or checkerboard test.
const warehouseStock=[
  [
    ['CPLP.','P.HLL','CFPL.'],
    ['LCPA.','PPL..','CH.F.','APPCL','HC.L.'],
    ['CPAH.','H.APL','LPCL.'],
    ['FPLLL','CLPH.','HLP..','P.PC.','CLAHL']
  ],
  [
    ['CL.H.','HPLH.','PA.F.'],
    ['PFHL.','HC.A.','LCPA.','CHP..','FPLL.'],
    ['HP.L.','LPCH.','PACHL'],
    ['L.CP.','CHPL.','AHFH.','PL.C.','FPAH.']
  ]
];
const stockPaper=['#a98b68','#bd9666','#8a7157','#c4aa86','#9c805c'];
const stockBase='#887059',stockDeck='#a58a6c',stockBin='#626963';
// Scene-only artwork for already modeled control faces. The renderer owns
// these per-scene geometry/material/texture resources. No equipment connection.
const hmiProfiles=Object.freeze({
 weld:['焊接单元','WELD CELL','工装示意','#749b9b'],
 coat:['涂装设备','COATING BOOTH','工位示意','#8f9d85'],
 line:['装配控制','ASSEMBLY LINE','工序示意','#829eac'],
 terminal:['工位终端','STATION DISPLAY','装配示意','#829eac']
});

function createControlScreenArt(T,shape){
 const face=new T.PlaneGeometry(1,1);
 face.name='Workshop HMI / optical face only';
 // Keep this thin visual face out of the original machine/guard collision.
 face.userData.walkSupport=true;
 const materials=new Map();
 function material(profile){
  if(materials.has(profile))return materials.get(profile);
  const [title,en,pane,accent]=hmiProfiles[profile];
  const canvas=document.createElement('canvas');canvas.width=512;canvas.height=256;
  const g=canvas.getContext('2d');
  if(!g){materials.set(profile,null);return null}
  const rect=(x,y,w,h,c)=>{g.fillStyle=c;g.fillRect(x,y,w,h)};
  const txt=(label,x,y,size,color,bold=false)=>{
   g.font=(bold?'600 ':'400 ')+size+'px "PingFang SC","Microsoft YaHei",system-ui,SourceHanUI,sans-serif';
   g.fillStyle=color;g.fillText(label,x,y);
  };
  rect(0,0,512,256,'#131d22');
  rect(3,3,506,250,'#263238');
  rect(7,7,498,242,'#192329');
  rect(7,7,498,49,'#26363c');
  if(profile==='coat'){
   // Reuse the same texture and physical face. Large legends survive more
   // zoom levels; front elevation is an unlinked cabinet illustration.
   rect(7,7,498,68,'#29353a');
   rect(23,22,4,36,accent);
   txt(title,38,58,45,'#e0e7e1',true);
   rect(335,22,148,35,'#354641');
   txt('离线示意',347,49,30,'#d4ddd3',true);
   rect(25,90,293,107,'#202c31');
   // Folded booth surround, two vision panels and lower louvres. None are
   // a widget, action target or indicator connected to process equipment.
   rect(55,103,221,72,'#617674');
   rect(63,110,205,60,'#33464b');
   rect(73,117,84,32,'#6e8888');
   rect(174,117,84,32,'#6e8888');
   rect(160,111,8,58,'#26373c');
   for(let i=0;i<3;i++)rect(81,154+4*i,169,1,'#82918a');
   rect(333,90,155,107,'#223038');
   rect(349,110,4,53,accent);
   rect(365,110,101,4,'#5f7376');
   rect(365,133,77,4,'#4c6266');
   rect(365,155,90,4,'#4c6266');
   rect(25,212,463,1,'#4e615d');
   txt('不控制设备',26,241,26,'#b8c7bd',true);
  }else{
  rect(20,20,3,22,accent);
  // The existing ARC face occupies only about 37 px at the standard
  // entrance viewpoint. Prioritize the static/unconnected cue instead of
  // brightening the screen or making its equipment label look live.
  const weldRead=profile==='weld';
  txt(title,31,weldRead?43:39,weldRead?34:22,'#e0e7e1',true);
  txt('模型示意',weldRead?322:399,weldRead?43:37,weldRead?39:17,'#c5d0c6',true);
  rect(19,68,290,134,'#222e33');
  rect(319,68,173,134,'#263139');
  txt(pane,32,94,16,'#a4b5b0');
  txt('离线展示',333,weldRead?102:94,weldRead?30:17,'#c2ceca',weldRead);
  // Muted schema graphic rather than false measurements or status lights.
  rect(38,118,228,61,'#1b272c');
  rect(50,135,69,26,'#40565b');
  rect(130,147,22,2,accent);
  rect(164,132,85,27,'#3b5056');
  rect(97,174,118,1,accent);
  for(const y of [120,143,166]){
   rect(334,y,96,2,'#4e6367');rect(440,y,22,2,'#5e7274');
  }
  rect(20,215,472,1,'#405358');
  txt(en,22,235,13,'#9caeab');
  txt('非实时 · 不控制设备',333,235,14,'#adbbb7');
  }
  const tex=new T.CanvasTexture(canvas);
  tex.colorSpace=T.SRGBColorSpace;tex.anisotropy=4;
  const m=new T.MeshStandardMaterial({color:0xffffff,map:tex,emissiveMap:tex,emissive:0xffffff,
   emissiveIntensity:.26,roughness:.41,metalness:0,envMapIntensity:.18,
   polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-1});
  m.name='Workshop HMI / '+profile+' / offline illustration';
  materials.set(profile,m);
  return m;
 }
 return (profile,x,y,z,w,h)=>{
  if(!Object.hasOwn(hmiProfiles,profile))return;
  const m=material(profile);
  if(m)shape(face,x,y,z,w,h,1,m);
 };
}

// The apron can see the same fixed ARC/01 face before crossing A2–02.
// Install its existing static artwork once, on the render-only yard cabinet.
export function addW01YardControlFace(T,cabinet){
  createControlScreenArt(T,(g,x,y,z,w,h,depth,m)=>{
    g.userData.doorFinishOnly=true;
    const face=new T.Mesh(g,m);
    face.name='A2 yard / W01 offline HMI';
    face.position.set(x,y,z);face.scale.set(w,h,depth);face.receiveShadow=true;
    cabinet.add(face);
  })('weld',6.619,1.547,8.058,.48,.31);
}

// The same stationary guards appear in all five rooms. Different optical
// responses for powder-coated steel and dry impact sleeves are independent
// of the warning geometry, floor bands and actual obstacle dimensions.
const guardPaintSide=128;
let guardPaintBytes;
function finishGuardPost(T){
  const n=guardPaintSide;
  if(!guardPaintBytes){
    guardPaintBytes=new Uint8Array(n*n*4);
    const hash=(x,y)=>{
      let k=Math.imul(x+540,0x85ebca6b)^Math.imul(y+899,0xc2b2ae35);
      k=Math.imul(k^(k>>>15),0x27d4eb2d);
      return ((k^(k>>>14))>>>0)/4294967296;
    };
    for(let y=0;y<n;y++)for(let x=0;x<n;x++){
      const t=2*Math.PI*(x+.5)/n,v=(y+.5)/n,at=(y*n+x)*4;
      const grain=hash(x,y)-.5;
      const streak=.60*Math.sin(t*5+1.07)+.23*Math.sin(t*9+v*3.18)+.17*Math.sin(t*17+1.87);
      const foot=Math.max(0,1-v/.34)**1.8;
      const residue=foot*(.53+.26*streak+.15*grain);
      const r=246-33*residue+6*grain+2*streak;
      guardPaintBytes[at]=Math.round(r);
      guardPaintBytes[at+1]=Math.round(r-2.2*residue);
      guardPaintBytes[at+2]=Math.round(r-4.9*residue);
      // Linear roughness in alpha; no transparent holes.
      guardPaintBytes[at+3]=Math.round(255*(.582+.187*residue+.033*streak+.013*grain));
    }
  }
  const map=new T.DataTexture(guardPaintBytes,n,n,T.RGBAFormat);
  map.name='Safety-post enamel / periodic vertical grain';
  map.wrapS=T.RepeatWrapping;map.colorSpace=T.SRGBColorSpace;
  map.generateMipmaps=true;map.minFilter=T.LinearMipmapLinearFilter;
  map.magFilter=T.LinearFilter;map.anisotropy=4;map.needsUpdate=true;
  const steel=new T.MeshStandardMaterial({name:'Safety post / yellow powder-coated steel',
    color:'#f6b92d',map,roughness:.61,metalness:0,envMapIntensity:.55});
  steel.customProgramCacheKey=()=> 'guard-post-satin-v1';
  steel.onBeforeCompile=shader=>{
    shader.fragmentShader=shader.fragmentShader
      .replace('#include <color_fragment>',`
        #include <color_fragment>
        float postRoughness=diffuseColor.a;
        diffuseColor.a=1.;
      `)
      .replace('#include <roughnessmap_fragment>',`
        #include <roughnessmap_fragment>
        roughnessFactor=postRoughness;
      `);
  };
  const sleeve=new T.MeshStandardMaterial({name:'Safety post / dry elastomer band',
    color:'#222a29',roughness:.84,metalness:0,envMapIntensity:.31});
  return {steel,sleeve};
}

// Folds and cleaning wear on the original switch-cabinet closures. This
// photo-like finish has no operating/emissive mode and no geometry offset.
const cabinetTexW=256,cabinetTexH=512;
let cabinetPaintPixels;
function demoCabinetFinish(T){
  if(!cabinetPaintPixels){
    const W=cabinetTexW,H=cabinetTexH,pixels=new Uint8Array(W*H*4);
    const channel=x=>Math.round(Math.min(255,x));
    let seed=81329;
    const noise=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296)-.5;
    for(let row=0;row<H;row++)for(let col=0;col<W;col++){
      const u=(col+.5)/W,v=(row+.5)/H,i=(row*W+col)*4;
      // Original door-leaf width × height in metres. Leave the edge adjacent
      // to the old metal carrier dark; the returned ridge is a thin fold.
      const edge=Math.min(Math.min(u,1-u)*.6025,Math.min(v,1-v)*1.96);
      const gasket=.92*Math.exp(-((edge-.003)**2)/.000027);
      const fold=.66*Math.exp(-((edge-.016)**2)/.000019);
      const track=.52*Math.sin(u*17.1+v*1.6)+.30*Math.sin(u*36.4-v*.42)+.18*Math.sin(u*60.6+.9);
      const mop=Math.max(0,1-v*5.7)**2.4,grain=noise();
      const wear=mop*(.61+.23*track)+.08*track;
      const tone=248-63*gasket+7*fold-16*wear+grain*5.8;
      pixels[i]=channel(tone);pixels[i+1]=channel(tone-.6-3.1*wear);
      pixels[i+2]=channel(tone-1.5-5.6*wear);
      pixels[i+3]=Math.round(255*(.61+.20*gasket+.095*wear-.051*fold+.021*grain));
    }
    cabinetPaintPixels=pixels;
  }
  const map=new T.DataTexture(cabinetPaintPixels,cabinetTexW,cabinetTexH,T.RGBAFormat);
  map.name='Training cabinet / painted folded leaf finish';
  map.colorSpace=T.SRGBColorSpace;map.generateMipmaps=true;
  map.minFilter=T.LinearMipmapLinearFilter;map.magFilter=T.LinearFilter;
  map.anisotropy=4;map.needsUpdate=true;
  const std=(name,color,roughness,metalness,envMapIntensity=.49)=>
    new T.MeshStandardMaterial({name:'Training cabinet / '+name,color,roughness,metalness,envMapIntensity});
  const casework=std('dull galvannealed housing','#acb4b1',.67,.17);
  const header=std('folded upper zinc return','#9aa39d',.52,.35);
  const latch=std('satin black cam latch','#3b4240',.47,.19);
  const panel=std('washed epoxy face','#e2e5dd',.62,.025);
  panel.map=map;
  panel.customProgramCacheKey=()=> 'training-cabinet-face-v1';
  panel.onBeforeCompile=shader=>{
    shader.vertexShader='varying float vCabinetFace;\n'+shader.vertexShader.replace('#include <begin_vertex>',`
      #include <begin_vertex>
      vCabinetFace=max(0.,normal.z);
    `);
    shader.fragmentShader='varying float vCabinetFace;\n'+shader.fragmentShader
      .replace('#include <map_fragment>',`
        vec3 paintedCabinet=diffuseColor.rgb;
        #include <map_fragment>
        diffuseColor.rgb=mix(paintedCabinet,diffuseColor.rgb,vCabinetFace);
        float cabinetRoughness=mix(.62,diffuseColor.a,vCabinetFace);
        diffuseColor.a=1.;
      `)
      .replace('#include <roughnessmap_fragment>',`
        #include <roughnessmap_fragment>
        roughnessFactor=cabinetRoughness;
      `);
  };
  const lenses=['#658a67','#be9143','#a3604f'].map((c,i)=>{
    const lens=std(['green lens','amber lens','red lens'][i],c,.31,0,.25);
    lens.customProgramCacheKey=()=> 'training-cabinet-unlit-lens-v1';
    lens.onBeforeCompile=shader=>{
      shader.vertexShader='varying vec2 vCabinetLensUV;varying float vCabinetLensCap;\n'+shader.vertexShader
        .replace('#include <begin_vertex>',`
          #include <begin_vertex>
          vCabinetLensUV=uv;
          vCabinetLensCap=abs(normal.y);
        `);
      shader.fragmentShader='varying vec2 vCabinetLensUV;varying float vCabinetLensCap;\n'+shader.fragmentShader
        .replace('#include <color_fragment>',`
          #include <color_fragment>
          float lensRadius=length(vCabinetLensUV-.5);
          float smokedRim=mix(.83,smoothstep(.318,.483,lensRadius),vCabinetLensCap);
          diffuseColor.rgb*=1.-.63*smokedRim;
        `)
        .replace('#include <roughnessmap_fragment>',`
          #include <roughnessmap_fragment>
          roughnessFactor+=.24*smokedRim;
        `);
    };
    return lens;
  });
  return {casework,header,latch,panel,lenses};
}

export function makeW01RollerDrive(T){
  // Original dock-facing roller bed: give its terminal roll a credible
  // load path to the two existing posts at z=7.34, with a suspended
  // reduction drive wholly inside the bed's existing solid footprint.
  // This is a static sealed enclosure with no controls/working claim.
  const p=[],n=[],rgb=[],idx=[],tint=new T.Color(),v=new T.Vector3();
  const box=new T.BoxGeometry(),roll=new T.CylinderGeometry(1,1,1,12).rotateZ(Math.PI/2);
  const draw=(geo,x,y,z,sx,sy,sz,color,rx=0)=>{
    const at=p.length/3,ps=geo.attributes.position,ns=geo.attributes.normal;
    const axis=new T.Vector3(1,0,0);
    tint.set(color);
    for(let i=0;i<ps.count;i++){
      v.set(ps.getX(i)*sx,ps.getY(i)*sy,ps.getZ(i)*sz).applyAxisAngle(axis,rx);
      p.push(x+v.x,y+v.y,z+v.z);
      v.set(ns.getX(i)/sx,ns.getY(i)/sy,ns.getZ(i)/sz).normalize().applyAxisAngle(axis,rx);
      n.push(v.x,v.y,v.z);rgb.push(tint.r,tint.g,tint.b);
    }
    if(geo.index)for(const j of geo.index.array)idx.push(at+j);
    else for(let i=0;i<ps.count;i++)idx.push(at+i);
  };
  const b=(x,y,z,w,h,d,m,r=0)=>draw(box,x,y,z,w,h,d,m,r);
  const axle=(x,y,z,w,r,m)=>draw(roll,x,y,z,w,r,r,m);
  const frame='#465158',joint='#343d40',cap='#858e8b',rib='#737d7b',motor='#535f63';
  // Crosshead bridges the original support legs, then flanged hanger
  // straps fold toward the formed bed beneath the center of the roll.
  b(4.37,.534,7.344,1.737,.103,.117,frame);
  for(const x of [3.564,5.176])b(x,.563,7.354,.124,.114,.172,joint);
  for(const x of [3.866,4.838]){
    b(x,.458,7.497,.076,.176,.077,frame);
    b(x,.407,7.558,.102,.044,.248,cap);
  }
  b(4.367,.392,7.589,1.071,.049,.262,frame);
  // Sealed cast gearbox, rear flange, ribbed cylinder, and vent cap.
  // The recessed fitting and straight strain relief stay in the bed.
  b(4.117,.483,7.619,.285,.19,.225,motor);
  b(4.028,.533,7.629,.103,.128,.183,frame);
  axle(4.262,.503,7.663,.039,.126,cap);
  axle(4.301,.503,7.663,.037,.122,joint);
  axle(4.511,.503,7.663,.407,.101,motor);
  axle(4.734,.503,7.663,.039,.112,rib);
  axle(4.765,.503,7.663,.050,.119,frame);
  axle(4.797,.503,7.663,.015,.094,joint);
  for(let j=0;j<10;j++){
    const a=(j+.5)*Math.PI/5;
    b(4.508,.503+.104*Math.cos(a),7.663+.104*Math.sin(a),.347,.026,.023,rib,a);
  }
  // One formed sealed return reaches the terminal-roll bearing line.
  // No loose chain, exposed teeth, spinning part, or added marking.
  const section=new T.Shape([[-.174,-.133],[.092,-.133],[.147,-.066],
    [.147,.093],[.069,.162],[-.044,.167],[-.166,.051]].map(([u,y])=>new T.Vector2(u,y)));
  const guard=new T.ExtrudeGeometry(section,{depth:.107,bevelEnabled:true,bevelSize:.008,
    bevelThickness:.008,bevelSegments:1,steps:1}).translate(0,0,-.0535).rotateY(-Math.PI/2);
  draw(guard,3.889,.582,7.679,1,1,1,frame);
  axle(3.811,.666,7.757,.044,.071,cap);
  axle(3.779,.666,7.757,.018,.052,joint);
  box.dispose();roll.dispose();guard.dispose();
  const g=new T.BufferGeometry();
  g.setAttribute('position',new T.Float32BufferAttribute(p,3));
  g.setAttribute('normal',new T.Float32BufferAttribute(n,3));
  g.setAttribute('color',new T.Float32BufferAttribute(rgb,3));
  g.setIndex(idx);
  g.name='A2 W01 / existing roller tail drive + crosshead';
  // Decoration contained inside the untouched physical conveyor bed.
  g.userData.walkSupport=true;
  const m=new T.MeshStandardMaterial({vertexColors:true,roughness:.58,metalness:.23,envMapIntensity:.72});
  m.name=g.name;
  return [g,m];
}

export function buildMachines(api, hall, {doorPreview=false,staffWindowRight=null}={}) {
  const pi = Math.PI, half = pi / 2;
  const rubber = '#202930', graphite = '#374652', teal = '#176273', ink = '#20333e';
  const ivory = '#e1e5df', satin = '#b8c4c6', iron = '#64757b', night = '#172129';
  const amber = '#f8b718', orange = '#fb6814', blue = '#246394', green = '#2fc88f';
  const red = '#d43c2e', safety = '#f4c836', wood = '#a3794f', zinc = '#8c9c9f';
  const pack = ['#bd9266','#d1aa7f','#b6906a','#d7b181','#c79b6b'];
  const solid = {
    A1: machineShop, A2: welding, A3: paint, B1: assembly, B2: warehouse
  }[hall.code];
  if (!solid) return;
  let side,mc02FrontGlass,nearB1Bank,hmiArt,stagingKraft,a1SleeveKits;
  let repeatArcScreen,p1Glassgrain,p1Returns,repeatB1Drive,repeatTerminalMount,rollerTube,a1LowDuct,l01Trays,l02Trays,a3AisleElbowGeometry;
  function hmiFace(profile,x,y,z,w,h){
    hmiArt??=createControlScreenArt(T,api.shape);
    hmiArt(profile,x,y,z,w,h);
  }
  const b = (x,y,z,w,h,d,m,rx=0,ry=0,rz=0) =>
    api.box(x*side,y,z,w,h,d,m,rx,ry*side,rz*side);
  const c = (x,y,z,r,h,m,rx=0,ry=0,rz=0,rt=r,f=14) =>
    api.cyl(x*side,y,z,r,h,m,rx,ry*side,rz*side,rt,f);
  const pipe = (x,y,z,X,Y,Z,r,m) => api.beam(x*side,y,z,X*side,Y,Z,r,m);
  const label = (x,y,z,w,h,s,bg=ink,fg='#ffffff',ry=0) =>
    api.sign(x*side,y,z,w,h,s,bg,fg,ry*side);
  // The marking is an industrial enamel face, not freestanding UI text.
  // Local U lies in the plaque plane; N lifts the artwork off the metal.
  function plaque(x,y,z,w,h,head,body,{bg='#d2d3c9',fg='#273033',band='#364b53',ry=0,paintFace=null}={}){
    const uX=Math.cos(ry),uZ=-Math.sin(ry),nX=Math.sin(ry),nZ=Math.cos(ry);
    const pos=(u,n)=>[x+u*uX+n*nX,z+u*uZ+n*nZ];
    const face=(u,v,n,W,H,D,m)=>{const [X,Z]=pos(u,n);b(X,y+v,Z,W,H,D,m,0,ry);};
    const mark=(u,v,W,H,t,c,k)=>{const [X,Z]=pos(u,.022);label(X,y+v,Z,W,H,t,c,k,ry);};
    face(0,0,0,w,h,.022,'#606562');
    face(0,0,.014,w-.014,h-.014,.007,bg);
    face(0,h*.374,.019,w-.017,h*.169,.002,band);
    if(paintFace)paintFace(x,y,z);
    else{
      mark(0,.053*h,w*.72,h*.34,head,bg,fg);
      if(body)mark(0,-.27*h,w*.70,h*.16,body,bg,fg);
    }
    for(const U of [-w*.44,w*.44])for(const V of [-h*.32,h*.32]){
      const [X,Z]=pos(U,.024);
      c(X,y+V,Z,Math.min(.0065,h*.029),.006,'#757975',half,ry,0,Math.min(.0065,h*.029),6);
    }
  }
  const ao = (x,z,w,d,a=.65,y=.021) => api.shade(x*side,z,w,d,a,y);
  const tube = (r,m,...path) => {
    for (let i=1;i<path.length;i++) pipe(...path[i-1],...path[i],r,m);
  };
  // Smooth cable sweeps, including a little overlap between tube segments.
  function cable(a,u,v,d,r,m,n=8) {
    let from=a;
    for(let i=1;i<=n;i++){
      const t=i/n,q=1-t;
      const to=a.map((x,k)=>q*q*q*x+3*q*q*t*u[k]+3*q*t*t*v[k]+t*t*t*d[k]);
      pipe(...from,...to,r,m);
      from=to;
    }
  }
  function span(x,y,X,Y,z,width,depth,mat) {
    b((x+X)/2,(y+Y)/2,z,Math.hypot(X-x,Y-y),width,depth,mat,0,0,Math.atan2(Y-y,X-x));
  }
  function beacon(x,y,z,on=0) {
    c(x,y+.13,z,.022,.26,graphite);
    for(const [i,color] of [green,amber,red].entries()){
      c(x,y+.29+i*.072,z,.046,.068,i===on?['cyan','amber',red][i]:color);
      c(x,y+.326+i*.072,z,.048,.008,rubber);
    }
  }
  let fittedPostBase,postFinish;
  function mountPostBase(x,z){
    // One repeatable visual assembly atop the existing floor plate. It
    // adds no solid footprint: original base, post and warning bands stay.
    // Finishes distinguish the darker bead from captured steel anchors.
    if(!fittedPostBase){
      const p=[],n=[],colors=[],indices=[];
      const part=(g,x,y,z,tint)=>{
        const at=p.length/3,pos=g.attributes.position,normal=g.attributes.normal,rgb=new T.Color(tint);
        for(let i=0;i<pos.count;i++){
          p.push(pos.getX(i)+x,pos.getY(i)+y,pos.getZ(i)+z);
          n.push(normal.getX(i),normal.getY(i),normal.getZ(i));
          colors.push(rgb.r,rgb.g,rgb.b);
        }
        for(const i of g.index.array)indices.push(at+i);
      };
      const ring=new T.TorusGeometry(.096,.007,4,20).rotateX(-half);
      const washer=new T.CylinderGeometry(.023,.023,.004,10);
      const hex=new T.CylinderGeometry(.014,.017,.014,6);
      part(ring,0,.066,0,'#4f5142');
      for(const u of [-.113,.113])for(const v of [-.113,.113]){
        part(washer,u,.069,v,'#626e6b');
        part(hex,u,.078,v,'#939e97');
      }
      ring.dispose();washer.dispose();hex.dispose();
      const geometry=new T.BufferGeometry();
      for(const [name,data] of [['position',p],['normal',n],['color',colors]])
        geometry.setAttribute(name,new T.Float32BufferAttribute(data,3));
      geometry.setIndex(indices);geometry.userData.walkSupport=true;
      geometry.name='Machinery guards / base anchors';
      const material=new T.MeshStandardMaterial({vertexColors:true,metalness:.42,roughness:.56,envMapIntensity:.62});
      fittedPostBase={geometry,material};
    }
    api.shape(fittedPostBase.geometry,x*side,0,z,1,1,1,fittedPostBase.material);
  }
  function guard(x,z,h=.94,a1First=false) {
    ao(x,z,.67,.65);
    if(a1First)addFirstA1PostMount(T,api.shape,x,z);
    else{
      b(x,.033,z,.32,.065,.32,graphite);
      mountPostBase(x,z);
    }
    postFinish??=finishGuardPost(T);
    c(x,h/2,z,.097,h,postFinish.steel);
    for(const f of [.27,.61,.88]) c(x,h*f,z,.099,h*.115,postFinish.sleeve);
    c(x,h+.014,z,.097,.033,safety,0,0,0,.075);
  }
  function boundary(x,z,w,d) {
    const mark=hall.code==='A1'?api.a1FloorMark:hall.code==='B2'?api.b2FloorMark:null;
    const line=(X,Y,Z,W,H,D,r=0)=>{
      if(mark)mark(X*side,Z,W,D,amber,r*side);
      else b(X,Y,Z,W,H,D,amber,0,r);
    };
    for(const s of [-1,1]){
      line(x+s*w/2,.012,z,.066,.014,d);
      line(x,.012,z+s*d/2,w,.014,.066);
    }
    for(const s of [-1,1]){
      for(let j=0;j<7;j++)line(x+s*(w/2-.15-.21*j),.018,z+d/2-.14,.116,.012,.28,.53);
    }
  }
  let cabinet;
  function powerBox(x,z,w=1.25,h=2.12){
    const {casework,header,panel,latch,lenses}=cabinet??=demoCabinetFinish(T);
    ao(x,z,w+1,1.6);
    b(x,.08,z,w-.08,.16,.65,graphite);
    b(x,h/2+.13,z,w,h-.1,.7,casework);
    b(x,h+.09,z,w+.04,.09,.74,header);
    for(const s of [-1,1]){
      const X=x+s*w*.245;
      b(X,h/2+.12,z+.357,w*.482,h-.16,.025,panel);
      b(x+s*.059,h*.51,z+.395,.038,.26,.06,latch);
      b(X,.42,z+.38,w*.34,.24,.024,'grill');
    }
    b(x-w*.24,h-.18,z+.381,.26,.14,.02,ink);
    for(let i=0;i<3;i++)c(x-w*.24-.078+.078*i,h-.18,z+.4,.023,.027,lenses[i],half);
    b(x+w*.22,h-.36,z+.38,.17,.17,.016,safety,0,0,pi/4);
    b(x+w*.22,h-.36,z+.396,.02,.109,.02,rubber,0,0,.24);
  }
  // A1 only. Drawn as a physical panel; no click targets, device IDs,
  // live polling, measured values or command/operation mappings.
  var cncHardware;
  function a1CncHardware(){
    if(cncHardware)return cncHardware;
    const U=(name,c,r,m,em=.66)=>{const q=new T.MeshStandardMaterial({color:c,roughness:r,metalness:m,envMapIntensity:em});q.name=name;return q;};
    const shell=U('A1 CNC / Matte metal housing',0x323a3d,.59,.24);
    const face=U('A1 CNC / Satin recessed bezel',0x4e5858,.57,.18);
    const joint=U('A1 CNC / Screen compression gasket',0x262e30,.67,.03);
    const key=U('A1 CNC / Non-slip key cap',0x566367,.71,.02);
    const num=U('A1 CNC / Numeric key cap',0x73827f,.68,.02);
    const zincR=U('A1 CNC / Folded tool ledge',0x858e88,.53,.22);
    const insert=U('A1 CNC / Ledge insert',0x535e5c,.72,.10);
    const unlit=U('A1 CNC / Static unlit lens',0x4c6764,.37,.10);
    const stopRed=U('A1 CNC / Stationary red molded cap',0xad403a,.46,.02);
    const caution=U('A1 CNC / Stationary recessed collar',0xb99b49,.53,.08);
    function plate(name,w,h,r,d){
      const S=new T.Shape();
      const pts=outline(w,h,r);
      S.moveTo(...pts[0]);for(const p of pts.slice(1))S.lineTo(...p);S.closePath();
      const g=new T.ExtrudeGeometry(S,{depth:d,curveSegments:1,steps:1,bevelEnabled:false});g.translate(0,0,-d/2);g.name='A1 CNC / '+name;
      return g;
    }
    function outline(w,h,r){
      const corners=[[1,1,0],[-1,1,Math.PI/2],[-1,-1,Math.PI],[1,-1,3*Math.PI/2]];
      return corners.flatMap(([sx,sy,a])=>[0,1,2,3].map(j=>{
        const ang=a+Math.PI*j/6;return [sx*(w/2-r)+r*Math.cos(ang),sy*(h/2-r)+r*Math.sin(ang)];
      }));
    }
    function frame(name,w,h,r,d,hole){
      const path=(Shape,points)=>{const s=new Shape();s.moveTo(...points[0]);for(const p of points.slice(1))s.lineTo(...p);s.closePath();return s;};
      const S=path(T.Shape,outline(w,h,r));
      if(hole){
        const [x,y,hw,hh,hr]=hole;
        S.holes.push(path(T.Path,outline(hw,hh,hr).reverse().map(([a,b])=>[a+x,b+y])));
      }
      const g=new T.ExtrudeGeometry(S,{depth:d,steps:1,curveSegments:1,bevelEnabled:false});g.translate(0,0,-d/2);g.name='A1 CNC / '+name;return g;
    }
    const back=plate('Rounded rear case',.600,.810,.019,.215);
    const bezel=frame('Rolled face with true separate display recess',.554,.765,.021,.030,[-.066,.159,.403,.279,.011]);
    const gasket=frame('Deep matte inner display seating',.400,.276,.011,.015,[0,0,.373,.253,.009]);
    // A cropped-corner taper represented with two octagonal profiles,
    // instead of two fully tessellated meshes for every tiny button.
    const keyRing=(w,h,r)=>[[-w/2+r,-h/2],[w/2-r,-h/2],[w/2,-h/2+r],[w/2,h/2-r],
       [w/2-r,h/2],[-w/2+r,h/2],[-w/2,h/2-r],[-w/2,-h/2+r]];
    const kv=[],ki=[];
    for(const [w,h,r,z] of [[.041,.035,.005,-.008],[.036,.030,.004,.010]])for(const [x,y] of keyRing(w,h,r))kv.push(x,y,z);
    for(let i=1;i<7;i++)ki.push(0,i+1,i,8,i+8,i+9);
    for(let i=0;i<8;i++){const j=(i+1)%8;ki.push(i,j,j+8,i,j+8,i+8);}
    const kg=new T.BufferGeometry();kg.setAttribute('position',new T.Float32BufferAttribute(kv,3));kg.setIndex(ki);
    const caps=kg.toNonIndexed();caps.computeVertexNormals();caps.name='A1 CNC / Molded physical button';kg.dispose();
    const lightFace=new T.PlaneGeometry(1,1);lightFace.name='A1 CNC / Printed glass and legends';
    const rows=[
      ['POS','VIEW','AXIS','7','8','9','↑'],
      ['INFO','PAGE','BACK','4','5','6','←'],
      ['SET','MODE','HOME','1','2','3','→'],
      ['DISP','HELP','MENU','0','·','ENTER','↓']
    ];
    const cols=[-.221,-.166,-.111,.014,.069,.124,.194],ys=[-.020,-.066,-.112,-.158];
    const soft=['01','02','03','04'],sy=[.259,.207,.155,.103];
    const off='#f1f3ea';
    function makeTexture(w,h,pict){
      const canvas=document.createElement('canvas');canvas.width=w;canvas.height=h;
      const k=canvas.getContext('2d');pict(k,canvas);
      const t=new T.CanvasTexture(canvas);t.colorSpace=T.SRGBColorSpace;t.anisotropy=4;return t;
    }
    const screenMap=makeTexture(864,592,(k)=>{
      const fill=(x,y,w,h,c)=>{k.fillStyle=c;k.fillRect(x,y,w,h);};
      const line=(x,y,toX,toY,c,w=1)=>{k.lineWidth=w;k.strokeStyle=c;k.beginPath();k.moveTo(x,y);k.lineTo(toX,toY);k.stroke();};
      const txt=(s,x,y,size,color='#d4e1df',weight=500)=>{k.font=(weight>=600?'bold ':'')+size+'px SourceHanUI, Inter, sans-serif';k.fillStyle=color;k.fillText(s,x,y);};
      fill(0,0,864,592,'#192126');fill(0,0,864,64,'#2a393d');
      txt('CNC  /  坐标预览',34,42,29,'#ecf3ec',650);
      fill(647,13,184,37,'#344847');txt('教学示意',672,41,26,'#ecf0df',620);
      fill(27,86,450,380,'#202a2f');fill(494,86,344,380,'#202a2f');
      txt('相对坐标 / AXES',54,134,26,'#b8c9c3',570);
      txt('设备未联机',610,136,24,'#e7e6cf',560);
      for(const [i,axis] of ['X','Y','Z'].entries()){
        const y=207+72*i;line(47,y+16,450,y+16,'#354348',1.5);
        txt(axis,61,y,40,'#e7ece6',610);txt('—',275,y,39,'#bcc8bd',600);txt('mm',377,y,24,'#96aba5');
      }
      const ox=658,oy=330;
      line(553,387,771,387,'#394748',2);line(570,196,570,386,'#394748',2);
      line(ox,oy,746,oy+15,'#a8a07a',5);
      line(ox,oy,608,oy+24,'#608277',5);
      line(ox,oy,ox+7,237,'#73969a',5);
      txt('X',749,oy+22,22,'#a8a07a');txt('Y',582,oy+33,22,'#93aa9a');txt('Z',ox+12,235,22,'#9bc1c1');
      txt('坐标示意',613,417,21,'#9caeab');
      fill(27,483,811,1,'#43504c');txt('只读演示    ·    不发送设备指令',48,521,26,'#b7c8bf',530);
      fill(0,550,864,42,'#263236');txt('OFFLINE     /     INSTRUCTIONAL DISPLAY',32,578,19,'#b9cbbe',600);
    });
    const screen=new T.MeshStandardMaterial({color:0xffffff,map:screenMap,emissiveMap:screenMap,
      emissive:0xffffff,emissiveIntensity:.43,roughness:.37,metalness:0,envMapIntensity:.15,polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-1});
    screen.name='A1 CNC / Recessed coated display';
    function stencilMap(onButtons){
      return makeTexture(1152,1152,(k)=>{
        const X=x=>(x+.276)/.552*1152,Y=y=>(.365-y)/.730*1152;
        k.textAlign='center';k.textBaseline='middle';
        const put=(s,x,y,sz,color=off)=>{k.font='bold '+sz+'px SourceHanUI, Inter, sans-serif';k.fillStyle=color;k.fillText(s,X(x),Y(y));};
        if(onButtons){
          for(let j=0;j<ys.length;j++)for(let h=0;h<cols.length;h++)put(rows[j][h],cols[h],ys[j],rows[j][h].length>2?18:25);
          for(let j=0;j<soft.length;j++)put(soft[j],.220,sy[j],20,'#e4eae3');
        }else{
          put('数控终端 · 示意',-.030,.333,31);
          put('MACHINE VIEW',-.033,.308,16,'#aebbbb');
          put('VIEW',-.171,-.224,18,'#b4c0bf');put('STOP',.175,-.327,22,'#e2d8c3');
          put('NOT CONNECTED',-.022,-.354,19,'#c5ccc5');
        }
      });
    }
    function stencil(map,name){
      const m=new T.MeshBasicMaterial({map,transparent:true,depthWrite:false,
        polygonOffset:true,polygonOffsetFactor:-2,polygonOffsetUnits:-2});m.name=name;return m;
    }
    const legends=stencil(stencilMap(true),'A1 CNC / Physical key legends');
    const caseLetters=stencil(stencilMap(false),'A1 CNC / Printed case directions');
    cncHardware={shell,face,joint,key,num,zincR,insert,unlit,stopRed,caution,back,bezel,gasket,caps,lightFace,rows,cols,ys,sy,screen,legends,caseLetters};
    return cncHardware;
  }
  function a1CncConsole(x,y,z,detailed){
    const K=a1CncHardware();
    const shape=(g,dx,dy,dz,w,h,d,m)=>api.shape(g,x*side+dx,y+dy,z+dz,w,h,d,m);
    shape(K.back,0,0,0,1,1,1,K.shell);
    shape(K.bezel,0,0,.110,1,1,1,K.face);
    shape(K.gasket,-.066,.159,.110,1,1,1,K.joint);
    shape(K.lightFace,-.066,.159,.117,.375,.255,1,K.screen);
    if(detailed){
      for(const uy of K.ys)for(const [i,ux] of K.cols.entries()){
        shape(K.caps,ux,uy,.131,1,1,1,i>=3?K.num:K.key);
      }
      for(const uy of K.sy){
        shape(K.caps,.220,uy,.131,.94,.86,1,K.key);
      }
      // Legended decal sits on the cap face where keys exist; alpha padding
      // leaves actual bezel/light surfaces untouched and ignores collisions.
      shape(K.lightFace,0,0,.142,.552,.730,1,K.legends);
      shape(K.lightFace,0,0,.126,.552,.730,1,K.caseLetters);
      for(const u of [-1,1])for(const v of [-1,1])
        c(x+side*u*.250,y+v*.346,z+.126,.007,.007,K.zincR,half,0,0,.007,10);
    }else{
      b(x-.072,y-.074,z+.132,.451,.15,.023,K.key);
    }
    c(x-side*.171,y-.270,z+.133,.044,.017,K.joint,half,0,0,.047,24);
    c(x-side*.171,y-.270,z+.149,.034,.021,K.key,half,0,0,.032,32);
    c(x-side*.171,y-.270,z+.164,.025,.014,K.zincR,half,0,0,.022,32);
    for(const u of [-.038,.044]){
      c(x+side*u,y-.262,z+.130,.024,.014,K.joint,half,0,0,.025,20);
      c(x+side*u,y-.262,z+.144,.018,.017,K.unlit,half,0,0,.017,24);
    }
    // Molded segmented knob profile seated in a distinct safety collar,
    // not a high-contrast glowing mesh. Static art, no click action.
    c(x+side*.175,y-.248,z+.139,.053,.021,K.caution,half,0,0,.056,32);
    c(x+side*.175,y-.248,z+.154,.036,.019,K.shell,half,0,0,.039,28);
    c(x+side*.175,y-.248,z+.174,.030,.031,K.stopRed,half,0,0,.028,32);
    c(x+side*.175,y-.248,z+.196,.039,.025,K.stopRed,half,0,0,.036,40);
    c(x+side*.175,y-.248,z+.209,.036,.010,K.stopRed,half,0,0,.032,40);
    // Real return flange and tucked mounts on the same old tray rectangle.
    b(x+.020,y-.527,z+.132,.683,.038,.210,K.zincR);
    b(x+.020,y-.507,z+.225,.652,.032,.022,K.zincR);
    b(x+.020,y-.505,z+.130,.636,.008,.169,K.insert);
    for(const u of [-.206,.226]){
      b(x+u,y-.457,z+.044,.106,.133,.038,K.shell);
      b(x+u,y-.489,z+.096,.106,.025,.110,K.zincR);
    }
  }

  function consoleBox(x,y,z,id,detailed=true,existingKitCase=false){
    if(!existingKitCase){
      b(x,y,z,.6,.81,.215,rubber);
      b(x,y,z+.11,.554,.765,.03,graphite);
    }
    b(x,y+.108,z+.129,.48,.31,.018,'glass');
    b(x,y+.212,z+.14,.425,.024,.008,'cyan');
    for(let j=0;j<5;j++){
      b(x-.135+j*.007,y+.156-j*.037,z+.14,.126+j*.014,.009,.009,satin);
      b(x+.111,y+.156-j*.037,z+.142,.066+(j%3)*.04,.012,.007,j===2?green:blue);
    }
    // Existing case, glazing volume and physical buttons stay in place.
    // Replace only the visible display face for the three known HMI types.
    const profile={A2:'weld',A3:'coat',B1:'line'}[hall.code];
    if(profile)hmiFace(profile,x*side,y+.108,z+.147,.48,.31);
    for(let i=0;i<6;i++) b(x-.18+i*.072,y-.092,z+.145,.052,.033,.035,ivory);
    c(x+.175,y-.248,z+.15,.074,.025,safety,half);
    c(x+.175,y-.248,z+.18,.047,.065,red,half);
    for(let j=0;j<3;j++) c(x-.18+j*.091,y-.232,z+.158,.031,.049,[green,amber,night][j],half);
    if(detailed){
      label(x,y+.33,z+.129,.421,.067,id);
      for(const s of [-1,1]){
        b(x+s*.272,y,z+.162,.024,.68,.05,iron);
        for(const t of [-1,1])c(x+s*.274,y+t*.3,z+.19,.009,.015,satin,half);
      }
    }
  }
  function pallet(x,y,z,w=1.28,d=1.07,baseDrop=0) {
    for(let j=-1;j<=1;j++){
      b(x+j*(w/2-.088),y+.017-baseDrop/2,z,.148,.034+baseDrop,d,wood);
      for(let i=-1;i<=1;i++)b(x+j*(w/2-.088),y+.08,z+i*(d/2-.09),.135,.093,.149,wood);
    }
    for(let j=-2;j<=2;j++) b(x,y+.138,z+j*d*.197,w,.03,d*.167,'#c2996b');
  }
  function crate(x,y,z,w,h,d,mat,band=true,fitted=null){
    if(fitted)api.shape(fitted.core,x*side,y+h/2,z,w,h,d,fitted.face(mat));
    else b(x,y+h/2,z,w,h,d,mat);
    if(band){
      b(x,y+h/2,z,w+.005,h+.004,.068,fitted?(mat===teal?'#7e8d85':'#b0926c'):'#e0bf95');
      b(x,y+h*.74,z+d/2+.003,w*.27,h*.17,.006,fitted?'#c7bcaa':'#f3ebdb');
      b(x,y+h*.74,z+d/2+.007,w*.174,h*.095,.004,fitted?'#b5ab9d':graphite);
    }
  }
  function bin(x,y,z,w,d,height,mat,hull){
    b(x,y+height*.47,z,w*.96,height*.94,d*.96,hull??mat);
    b(x,y+height*.92,z,w,height*.16,d,hull??mat);
    b(x,y+height+.001,z,w-.06,.006,d-.06,hull??rubber);
    b(x,y+.56*height,z+d*.484,w*.28,.054,.006,hull??satin);
    for (const s of [-1,1]) b(x+s*w*.476,y+.56*height,z,.012,.066,d*.26,hull??rubber);
  }

  // L01 front worktable only. The original six conservative boxes per tray
  // still serve the walk/headroom/camera queries. The drawn shape is a low
  // pickup lip with an actual cavity, not black ink across a solid top.
  function l01PickupTrays(repeat=false){
    const pos=[],rgb=[],ix=[],color=new T.Color();
    function face(a,b,c,d,tone,k){
      const i=pos.length/3;pos.push(...a,...b,...c,...d);
      color.set(tone).multiplyScalar(k);
      for(let j=0;j<4;j++)rgb.push(color.r,color.g,color.b);
      ix.push(i,i+1,i+2,i,i+2,i+3);
    }
    const tones=repeat?[teal,blue,red,amber]:['#566866','#59666e','#78655a','#958263'];
    for(let i=0;i<tones.length;i++){
      const x=-.64+i*.413,tone=tones[i];
      // Clockwise corners seen from above; the last edge is the aisle entry.
      const ring=(w,zRear,zFront,rear,front)=>[
        [x-w/2,front,zFront],[x-w/2,rear,zRear],
        [x+w/2,rear,zRear],[x+w/2,front,zFront]
      ];
      const base=ring(.339,-.198,.195,-.008,-.008),floor=ring(.320,-.184,.176,.018,.018);
      const top=ring(.385,-.225,.225,.197,.077);
      const inner=ring(.359,-.210,.207,.187,.069);
      for(let j=0;j<4;j++){
        const k=(j+1)%4;
        face(base[j],top[j],top[k],base[k],tone,1);
        face(top[j],inner[j],inner[k],top[k],tone,1.13);
        face(inner[j],floor[j],floor[k],inner[k],tone,.70);
      }
      face(floor[3],floor[2],floor[1],floor[0],tone,.62);
      face(base[0],base[1],base[2],base[3],tone,.76);
    }
    const geometry=new T.BufferGeometry();
    geometry.name=repeat?'B1 L02 / molded trays with open pickup lips':'B1 L01 / molded trays with open pickup lips';
    if(repeat)geometry.userData.a3FootingFacing=true; // the unchanged old solids still cast the shadow
    geometry.userData.walkSupport=true;
    geometry.userData.doorFinishOnly=true;
    geometry.setAttribute('position',new T.Float32BufferAttribute(pos,3));
    geometry.setAttribute('color',new T.Float32BufferAttribute(rgb,3));
    geometry.setIndex(ix);
    geometry.computeVertexNormals();
    const molded=new T.MeshStandardMaterial({vertexColors:true,roughness:.73,metalness:0,envMapIntensity:.38});
    const hull=repeat?new T.MeshStandardMaterial({colorWrite:false,depthWrite:false}):
      new T.MeshBasicMaterial({colorWrite:false,depthWrite:false});
    return {geometry,molded,hull};
  }
  // A1 parked carts fit between the existing machine bases. Hide only
  // the old protruding grips; keep their exact pre-existing movement hull.
  var a1TrolleyHandleKit;
  function a1TrolleyHandle(x,z){
    if(!a1TrolleyHandleKit){
      const steel=new T.MeshStandardMaterial({color:'#82918f',roughness:.57,metalness:.48,envMapIntensity:.57,transparent:true});
      const grip=new T.MeshStandardMaterial({color:'#293535',roughness:.71,metalness:.02,transparent:true});
      // Keep the old solids in both walk and camera/headroom queries.
      // The grip is opaque-looking art but flagged to stay out of those queries.
      const hull=new T.MeshBasicMaterial({colorWrite:false,depthWrite:false});
      const pipeFit=hand=>{
        const ends=[
          [.488,.810,-.280],[.531,.890,-.280],[.571,.997,-.280],
          [.582,1.021,-.241],[.582,1.021,.241],
          [.571,.997,.280],[.531,.890,.280],[.488,.810,.280]
        ].map(([u,y,v])=>new T.Vector3(u*hand,y,v));
        const g=new T.TubeGeometry(new T.CatmullRomCurve3(ends,false,'centripetal'),36,.0195,12,false);
        g.name='A1 trolley / formed return handle';g.userData.walkSupport=true;return g;
      };
      const sleeve=new T.CylinderGeometry(.023,.023,.397,16).rotateX(half);
      sleeve.name='A1 trolley / graphite grip';sleeve.userData.walkSupport=true;
      a1TrolleyHandleKit={east:pipeFit(1),west:pipeFit(-1),sleeve,steel,grip,hull};
    }
    const K=a1TrolleyHandleKit;
    for(const s of [-1,1])pipe(x+.488,.810,z+s*.280,x+.719,1.021,z+s*.280,.022,K.hull);
    pipe(x+.719,1.021,z-.321,x+.719,1.021,z+.321,.025,K.hull);
    api.shape(side>0?K.east:K.west,x*side,0,z,1,1,1,K.steel);
    api.shape(K.sleeve,(x+.582)*side,1.021,z,1,1,1,K.grip);
  }
  // East P1's original parked tool cart, visual metal trays only. The
  // wheel/axle/post/handle and two stored items retain their original solids.
  function a3PressedCartTray(){
    const p=[],rgb=[],idx=[],ink=new T.Color();
    function face(a,b,c,d,color,flip=false){
      const j=p.length/3;ink.set(color);
      for(const v of d?[a,b,c,d]:[a,b,c]){
        p.push(...v);rgb.push(ink.r,ink.g,ink.b);
      }
      if(flip){idx.push(j,j+2,j+1);if(d)idx.push(j,j+3,j+2);}
      else{idx.push(j,j+1,j+2);if(d)idx.push(j,j+2,j+3);}
    }
    const corners=(w,d,y)=>[[-w,y,-d],[w,y,-d],[w,y,d],[-w,y,d]];
    const bottom=corners(.547,.325,-.031),out=corners(.559,.337,.016);
    const hem=corners(.553,.330,.031),inside=corners(.526,.307,.007);
    face(...bottom,'#354f56');
    face(...inside,'#67818a',true);
    for(let i=0;i<4;i++){
      const j=(i+1)%4;
      face(bottom[i],out[i],out[j],bottom[j],'#536e77');
      face(out[i],hem[i],hem[j],out[j],'#879b9c');
      face(hem[i],inside[i],inside[j],hem[j],'#789398');
    }
    // The higher visible front lip uses the original upper color-bar
    // envelope. Two shallow inner ribs maintain the old bin seat plane.
    const zprofile=[[.319,.019],[.319,.045],[.324,.063],[.337,.063],[.342,.045],[.342,.019]];
    const A=(i,x)=>[x,zprofile[i][1],zprofile[i][0]];
    for(let i=0;i<zprofile.length;i++){
      const j=(i+1)%zprofile.length;
      face(A(i,-.554),A(j,-.554),A(j,.554),A(i,.554),
        ['#506a75','#607f87','#9bacae','#7e999e','#536b73','#49616a'][i]);
    }
    for(let i=1;i<zprofile.length-1;i++){
      face(A(0,-.554),A(i,-.554),A(i+1,-.554),null,'#809499',true);
      face(A(0,.554),A(i,.554),A(i+1,.554),null,'#809499');
    }
    for(const x of [-.342,.342]){
      const D=[[-.018,.007],[-.011,.031],[.011,.031],[.018,.007]];
      for(let i=0;i<D.length-1;i++){
        const a=D[i],b=D[i+1];
        face([x+a[0],a[1],-.247],[x+a[0],a[1],.247],
          [x+b[0],b[1],.247],[x+b[0],b[1],-.247],i===1?'#829797':'#71888b');
      }
      for(const side of [-1,1]){
        const f=i=>[x+D[i][0],D[i][1],side*.247];
        face(f(0),f(1),f(2),f(3),'#829797',side>0);
      }
    }
    const geometry=new T.BufferGeometry();
    geometry.name='A3 P1 parked cart / formed tool trays';
    geometry.userData.doorFinishOnly=true;
    geometry.setAttribute('position',new T.Float32BufferAttribute(p,3));
    geometry.setAttribute('color',new T.Float32BufferAttribute(rgb,3));
    geometry.setIndex(idx);geometry.computeVertexNormals();
    const molded=new T.MeshStandardMaterial({vertexColors:true,roughness:.59,metalness:.32,
      envMapIntensity:.59,transparent:true,opacity:1,depthWrite:true});
    const hull=new T.MeshStandardMaterial({colorWrite:false,depthWrite:false});
    return {geometry,molded,hull};
  }

  function cart(x,z,parts=true,a1=false,formed=false){
    const tray=formed?a3PressedCartTray():null;
    ao(x,z,1.9,1.25);
    for(const s of [-1,1])for(const t of [-1,1]){
      c(x+s*.485,.088,z+t*.281,.087,.066,rubber,half);
      c(x+s*.485,.088,z+t*.281,.047,.081,zinc,half);
      b(x+s*.485,.519,z+t*.281,.051,.82,.051,iron);
    }
    for(const y of [.18,.52,.866]){
      b(x,y,z,1.12,.065,.677,tray?.hull??teal);
      b(x,y+.037,z+.331,1.12,.056,.025,tray?.hull??blue);
      if(tray)api.shape(tray.geometry,x*side,y,z,1,1,1,tray.molded);
    }
    if(a1)a1TrolleyHandle(x,z);
    else{
      for(const s of [-1,1])pipe(x+.488,.81,z+s*.28,x+.719,1.021,z+s*.28,.022,zinc);
      pipe(x+.719,1.021,z-.321,x+.719,1.021,z+.321,.025,graphite);
    }
    bin(x,.222,z,.88,.47,.234,blue);
    if(parts) for(let j=-2;j<=2;j++){
      c(x+.192*j,.964,z,.086,.123,'metal');
      c(x+.192*j,1.041,z,.052,.054,graphite);
    } else bin(x,.906,z,.88,.47,.256,amber);
  }
  // Keep the original roller pipe and supports. A worn contact band is
  // smoother than the dry shoulder near each bearing. Work in actual
  // metres so .059 m-radius rollers of different spans age at the same scale.
  function conveyorTubeFinish(){
    const tube=new T.MeshStandardMaterial({name:'Roller bed / satin steel tube with wear band',
      color:'#99a4a1',roughness:.51,metalness:.76,envMapIntensity:.80});
    tube.customProgramCacheKey=()=> 'indoor-conveyor-satin-axial-v1';
    tube.onBeforeCompile=shader=>{
      const vary='varying vec2 vRollerAxial;\n';
      shader.vertexShader=vary+shader.vertexShader.replace('#include <begin_vertex>',`
        #include <begin_vertex>
        float rollerSpan=1.461;
        #ifdef USE_INSTANCING
          rollerSpan=length(instanceMatrix[1].xyz);
        #endif
        vRollerAxial=vec2(position.y,rollerSpan);
      `);
      shader.fragmentShader=vary+shader.fragmentShader.replace('#include <color_fragment>',`
        #include <color_fragment>
        float rollerAxis=abs(vRollerAxial.x)*vRollerAxial.y;
        float rollerTip=max(0.,.5*vRollerAxial.y-rollerAxis);
        float rollerAA=clamp(fwidth(rollerTip)*.65,.002,.026);
        float rollerShoulder=1.-smoothstep(.025-rollerAA,.082+rollerAA,rollerTip);
        float rollerContact=1.-smoothstep(.25,.43,rollerAxis);
        diffuseColor.rgb*=1.+.052*rollerContact-.173*rollerShoulder;
      `).replace('#include <roughnessmap_fragment>',`
        #include <roughnessmap_fragment>
        roughnessFactor=clamp(roughnessFactor-.126*rollerContact+.179*rollerShoulder,.35,.71);
      `);
    };
    return tube;
  }
  // Roller conveyor. Its return side and legs remain visible at eye level.
  function conveyor(x,start,end,w,y,rollers=true){
    const length=end-start,mid=(start+end)*.5;
    ao(x,mid,w+1.35,length+2,.48);
    b(x,y-.112,mid,w,.18,length,graphite);
    b(x,y-.018,mid,w-.083,.046,length,rubber);
    if(rollers){
      const tube=rollerTube??=conveyorTubeFinish();
      for(let z=start+.09;z<end;z+=.17)c(x,y,z,.059,w-.063,tube,0,0,half,.059,8);
    }
    for(const s of [-1,1]){
      const X=x+s*w*.5;
      b(X,y-.012,mid,.092,.196,length,zinc);
      b(X,y+.15,mid,.037,.037,length,amber);
      for(let z=start+.3;z<=end;z+=1.7){
        b(X,y*.47,z,.082,y*.94,.096,graphite);
        b(X,.034,z,.197,.065,.23,iron);
        if(hall.code==='A2'){ao(X,z,.48,.55,.88,.018);ao(X,z,.89,.94,.4,.014);}
        b(X,y+.022,z,.039,.266,.043,iron);
        b(X,y-.059,z,.106,.041,.063,satin);
      }
    }
  }
  let screenPedestalKit,a2RepeatHangerHardware;
  for(side of [1,-1])solid();
  nearB1Bank?.finish();

  // Industrial robot in a static work pose. Separate yaw bearing, geared
  // pivots, counterweight, wrist, tip, fasteners and articulated dress pack.
  function robot(x,z,i,coating=orange){
    const alt=(i+(side<0?1:0))%3;
    const sx=x-.12, sy=1.06;
    const ex=x+[.53,.11,.85][alt], ey=[3.37,3.61,3.12][alt];
    const wx=x-[1.49,1.78,1.29][alt], wy=[2.49,2.27,2.03][alt];
    const ax=x-2.02, ay=[1.88,1.66,1.65][alt];
    if(api.arm) api.arm(x,z,i,coating,side);
    else rigidArm();

    function rigidArm(){
    const pivot=(X,Y,R,D,trim)=>{
      c(X,Y,z,R,D,coating,half,0,0,R,24);
      c(X,Y,z,R*.79,D+.056,rubber,half,0,0,R*.79,24);
      c(X,Y,z,R*.67,D+.079,trim,half,0,0,R*.67,24);
      c(X,Y,z,R*.38,D+.095,coating,half);
      for(let j=0;j<8;j++){
        const a=j*pi/4;
        c(X+R*.529*Math.cos(a),Y+R*.529*Math.sin(a),z+D*.5+.049,
          R*.054,.021,satin,half,0,0,R*.054,6);
      }
    };
    ao(x,z,2.92,2.73,.86);
    b(x,.064,z,1.41,.128,1.354,graphite);
    b(x,.15,z,1.18,.072,1.137,coating);
    for(const a of [-1,1])for(const f of [-1,1])c(x+a*.526,.206,z+f*.497,.04,.066,'metal',0,0,0,.04,6);
    c(x,.26,z,.551,.18,coating,0,0,0,.433,24);
    c(x,.37,z,.47,.066,rubber,0,0,0,.47,24);
    c(x,.45,z,.461,.086,coating,0,0,0,.449,24);
    c(x,.538,z,.413,.09,'metal');
    c(x,.611,z,.456,.085,coating);
    b(x+.023,.795,z,.736,.498,.602,coating);
    b(x+.457,.89,z,.32,.555,.474,coating);
    b(x+.64,.867,z,.059,.373,.385,graphite);
    span(sx,sy,ex,ey,z,.466,.44,coating);
    span(sx+.07,sy+.36,ex-.013,ey-.303,z+.223,.256,.025,'#d9510e');
    span(sx+.083,sy+.53,ex-.02,ey-.453,z+.247,.088,.025,coating);
    pivot(sx,sy,.435,.692,iron);
    // Counterbalance ram and retaining bracket on the outer link.
    const mx=sx+(ex-sx)*.52+.348,my=sy+(ey-sy)*.52;
    pipe(sx+.659,sy-.011,z,mx,my,z,.099,graphite);
    pipe(mx,my,z,ex+.164,ey-.428,z,.064,'metal');
    span(ex+.164,ey-.428,ex-.02,ey-.2,z,.158,.371,coating);
    span(ex+.55,ey+(ey-wy)*.233,wx,wy,z,.388,.393,coating);
    span(ex+.548,ey+(ey-wy)*.233,ex+.738,ey+(ey-wy)*.315,z,.31,.322,graphite);
    span(ex-.21,ey-.081,wx+.14,wy+.05,z+.192,.119,.031,'#f69845');
    pivot(ex,ey,.389,.564,graphite);
    pivot(wx,wy,.277,.469,graphite);
    pipe(wx,wy,z,ax,ay,z,.182,coating);
    pipe(wx+(ax-wx)*.6,wy+(ay-wy)*.6,z,ax+.045,ay+.037,z,.19,rubber);
    pivot(ax,ay,.193,.328,iron);
    }
    pipe(ax,ay,z,ax-.163,ay-.255,z,.096,graphite);
    if(x<10 && i<2){
      // A pivot and two sheets whose joint is followed by the animated torch.
      c(ax-.163,ay-.255,z,.078,.129,graphite,0,0,half);
      c(ax-.163,ay-.255,z,.051,.139,'metal',0,0,half);
      if(side<0||i!==0)for(const t of [-1,1]) b(ax-.067+t*.102,1.217,z,.198,.08,.814,'metal');
      if(side<0||i!==0)b(ax-.067,1.252,z,.009,.014,.812,iron);
    }else{
      pipe(ax-.163,ay-.255,z,ax-.088,1.332,z,.046,'metal');
      pipe(ax-.088,1.332,z,ax-.067,1.216,z,.032,'#bd8444');
    }
    if(api.arm)return;
    if(i===0){
      label(x+.006,.823,z+.362,.29,.08,'AXIS 06',ink);
      label(ex-.549,ey-.207,z+.226,.31,.086,'R–06',rubber);
    }
    for(const dz of [-.078,.038]){
      const Z=z+dz;
      cable([x+.532,.881,Z],[x+1.8,1.65,Z],[ex+1.163,ey+.75,Z],[ex,ey+.42,Z],.045,rubber);
      cable([ex,ey+.42,Z],[ex-.93,ey+.531,Z],[wx+.563,wy+.28,Z],[wx,wy+.292,Z],.045,rubber);
      cable([wx,wy+.292,Z],[wx-.668,wy+.317,Z],[ax-.647,ay+.48,Z],[ax-.124,ay-.153,Z],.032,graphite);
    }
    for(let k=0;k<3;k++)b(x+.64+k*.089,.036,z,.06,.064,2.57,rubber);
    cable([x+.641,.04,z+.326],[x+.954,.127,z+.99],[x+1.281,.819,z+.591],[x+.59,.881,z+.18],.055,rubber);
  }

  // W-01. The pallet rests on the roller crowns at 883 mm. Four toggle
  // shoes clamp two independent coupons to the same 1.209 m datum face.
  function weldingPallet(x,z){
    const seam=x+.103;
    const steel=new T.MeshStandardMaterial({color:0xaaa8a0,metalness:.83,roughness:.36,envMapIntensity:1.12});
    const worn=new T.MeshStandardMaterial({color:0x665e54,metalness:.69,roughness:.51});
    const enamel=new T.MeshStandardMaterial({color:0x36586a,roughness:.46,metalness:.19});
    // Isolated linear roughness texture for machining streaks. The albedo
    // stays independent of the direction and brightness of the reflection.
    const panel=document.createElement('canvas');
    panel.width=256;panel.height=128;
    const ctx=panel.getContext('2d');
    for(let k=0;k<128;k++){
      const glint=Math.round(177+32*Math.sin(k*1.9)+19*Math.sin(k*.26));
      ctx.fillStyle='rgb('+[glint,glint,glint].join(',')+')';
      ctx.fillRect(0,k,256,1);
    }
    const brushed=new T.CanvasTexture(panel);
    brushed.anisotropy=4;
    const coupon=steel.clone();
    coupon.roughness=.61;coupon.roughnessMap=brushed;
    const blackened='#272b2b';
    // One shared softened solid. Reproject the corners onto an inset box
    // with a small roundover so the edges catch a continuous strip of light.
    const solid=new T.BoxGeometry(1,1,1,5,5,5);
    const {position,normal,uv}=solid.attributes;
    const q=new T.Vector3(),rim=new T.Vector3();
    for(let j=0;j<position.count;j++){
      q.fromBufferAttribute(position,j);
      for(const axis of ['x','y','z']){
        const a=Math.abs(q[axis]);
        q[axis]=Math.sign(q[axis])*(a>.4?.5:a>.2?.478:a);
      }
      rim.copy(q).clampScalar(-.478,.478);
      q.sub(rim).normalize();
      normal.setXYZ(j,q.x,q.y,q.z);
      rim.addScaledVector(q,.022);
      position.setXYZ(j,rim.x,rim.y,rim.z);
      const project=n=>n<.3?n*.11:n>.7?1-(1-n)*.11:n;
      uv.setXY(j,project(uv.getX(j)),project(uv.getY(j)));
    }
    const block=(X,Y,Z,w,h,d,mat)=>api.shape(solid,X,Y,Z,w,h,d,mat);
    function bolt(X,Y,Z,r=.016){
      c(X,Y+.003,Z,r*1.37,.006,worn);
      c(X,Y+.011,Z,r,.014,steel,0,0,0,r,6);
      c(X,Y+.0182,Z,.48*r,.001,blackened,0,0,0,.48*r,6);
    }
    block(x,.924,z,1.52,.082,2.31,blackened);
    block(x,.977,z,1.48,.024,2.25,worn);
    for(const t of [-1,1]){
      const edge=x+.693*t;
      block(edge,1.022,z,.089,.066,2.18,enamel);
      for(const j of [-1,-.5,0,.5,1])bolt(edge,1.055,z+j);
      block(x,1.027,z+.776*t,1.23,.076,.112,steel);
      block(x,1.039,z+.952*t,1.23,.1,.133,enamel);
      for(const j of [-.62,-.43,-.24,0,.24,.43,.62])
        c(x+t*.573,.989,z+j,.018,.002,blackened);
    }
    block(seam,1.065,z,1.04,.152,.95,enamel);
    ao(seam,z,1.66,1.48,.66,.991);
    for(const s of [-1,1]){
      const X=seam+.134*s;
      block(X,1.175,z,.229,.068,.796,worn);
      block(X,1.233,z,.264,.048,.828,coupon);
      // Parallel scuffs are confined to the slide and the jaw contact areas.
      for(let j=0;j<6;j++){
        const u=.043+j*.026;
        b(seam+u*s,1.2572,z+.018*Math.sin(j*1.7),.0018,.0005,.68-.12*Math.cos(j),worn);
      }
      for(const t of [-1,1]){
        const Z=z+.295*t,shoe=seam+.162*s;
        // Use the fitted teaching-scene C250 profile on all four positions.
        // Mirror the complete profile to point inward without a reflected
        // triangle winding. Preserve the existing 1.141 m seat and exact
        // 1.258 m shoe contact, tucked inward over each existing coupon.
        const scale=(1.258-1.141)/.225,yaw=s>0?pi:0;
        const X=shoe+s*(.25*scale+.020);
        addClamp(T,api.shape,X,1.141,Z,yaw,scale);
        ao(X,Z,.25,.21,.65,1.142);
        b(shoe+s*.020,1.2575,Z,.044,.001,.071,worn);
      }
      // Overlap colours sit just below the bead. The base plate still
      // controls the actual contact height used by the kinematics below.
      b(seam+.012*s,1.2574,z,.017,.0008,.465,'#78604a');
      b(seam+.006*s,1.2579,z,.009,.0009,.45,'#55494c');
    }
    b(seam,1.252,z,.005,.012,.823,blackened);
    for(let j=-25;j<=25;j++)
      c(seam,1.254,z+j*.008,.008,.011,j%3?steel:worn,half+.21,0,0,.006,10);
  }

  function chassis(x,z,y,seatBelt=false) {
    // Let the six outboard fixtures seat into their existing flat conveyor deck.
    // Keep top, plan, material and the near roller-bed fixtures unchanged.
    const drop=seatBelt ? .065 : 0;
    b(x,y-drop/2,z,1.52,.112+drop,2.32,graphite);
    for(const t of [-1,1]){
      b(x+t*.566,y+.105,z,.189,.124,2.234,'metal');
      b(x+t*.646,y+.234,z,.075,.182,2.074,zinc);
    }
    for(const j of [-.855,0,.855]){
      b(x,y+.14,z+j,1.217,.114,.209,satin);
      for(const t of [-1,1]){
        b(x+t*.648,y+.205,z+j,.157,.192,.126,blue);
        c(x+t*.638,y+.308,z+j,.051,.046,rubber,0,0,0,.045,6);
        b(x+t*.536,y+.333,z+j,.215,.042,.08,amber);
      }
    }
    for(let j=-2;j<=2;j++)b(x,y+.199,z+.326*j,.64,.055,.107,iron);
  }
  function w01BoundaryNotice(x,y,z){
    // A single print surface over the unchanged plate carcass and fixings.
    // Rear saddles contact the existing wire levels, behind the exact same
    // original solid envelope. They are render-only, not interactive parts.
    const saddle=new T.BoxGeometry(1,1,1);
    saddle.name='W01 notice rear mount (visual)';
    saddle.userData.walkSupport=true;
    const saddleMetal=new T.MeshStandardMaterial({color:'#676258',roughness:.64,metalness:.25});
    for(const yy of [1.228,1.351])for(const dx of [-.178,.178]){
      api.shape(saddle,x+dx,yy,7.750,.038,.025,.044,saddleMetal);
    }
    const sheet=document.createElement('canvas');sheet.width=576;sheet.height=205;
    const g=sheet.getContext('2d');if(!g)return;
    g.scale(576/496,205/172);
    g.fillStyle='#dabd70';g.fillRect(0,0,496,172);
    g.fillStyle='#292719';g.fillRect(16,13,464,44);
    function text(content,x,cy,size,fg){
      g.font='650 '+size+'px SourceHanUI,"PingFang SC","Microsoft YaHei",sans-serif';
      g.textAlign='center';g.textBaseline='alphabetic';g.fillStyle=fg;
      const bb=g.measureText(content);g.fillText(content,x,cy+(bb.actualBoundingBoxAscent-bb.actualBoundingBoxDescent)*.5);
    }
    text('机器人工作区',248,34,32,'#f4e8bc');
    text('作业时请勿进入',248,111,57,'#252418');
    g.strokeStyle='#6a5a3788';g.lineWidth=1.1;g.strokeRect(12,11,472,149);
    const geom=new T.PlaneGeometry();geom.name='A2 W01 actual boundary notice';
    const map=new T.CanvasTexture(sheet);map.colorSpace=T.SRGBColorSpace;map.anisotropy=4;
    const mat=new T.MeshStandardMaterial({map,roughness:.72,metalness:.04,envMapIntensity:.38,
      polygonOffset:true,polygonOffsetFactor:-2,polygonOffsetUnits:-1});
    mat.name='W01 barrier notice, matte factory print';
    api.shape(geom,x,y,z+.0225,.496,.172,1,mat);
  }
  function a2ScreenPedestal(){
    // Fixed lower screens W02-W06, not a material or optical change to the
    // glazing. Skin, return flange and column shoes follow the authoring
    // of the previous stop volumes and their existing fasteners.
    const mat=new T.MeshStandardMaterial({vertexColors:true,roughness:.63,
      metalness:.20,envMapIntensity:.59});
    const steel=['#536163','#566364','#4e5e61','#536164','#546265'];
    const front='#3c4a4c',dark='#303d41',sole='#39494d',rim='#748180';
    const ink=new T.Color();
    function make(kind){
      const pos=[],rgb=[],ids=[];
      const rect=(x,y0,y1,z0,z1)=>[[x,y0,z0],[x,y0,z1],[x,y1,z1],[x,y1,z0]];
      function face(pts,paint,flip=false){
        const i=pos.length/3;ink.set(paint);
        for(const q of pts){pos.push(...q);rgb.push(ink.r,ink.g,ink.b);}
        if(flip)ids.push(i,i+3,i+2,i,i+2,i+1);
        else ids.push(i,i+1,i+2,i,i+2,i+3);
      }
      // The cassette leaves regular 10–20mm reveals between the actual
      // 4.33m span's backing bays. The optical sheet and its mount stay hit
      // at their predecessors' positions. Nothing opens or swings here.
      function stamped(side,back,out,low,high,a,b,fy,fz,pal){
        const m=rect(side*back,low,high,a,b),
          n=rect(side*out,low+fy,high-fy,a+fz,b-fz);
        for(let i=0;i<4;i++){
          const j=(i+1)%4;face([m[i],m[j],n[j],n[i]],pal[(i+1)%pal.length],side>0);
        }
        face(n,pal[0],side>0);
      }
      function backbone(r,y0,y1,z0,z1,pal){
        const a=rect(-r,y0,y1,z0,z1),b=rect(r,y0,y1,z0,z1);
        face(a,pal[0]);face(b,pal[0],true);
        face([a[0],b[0],b[1],a[1]],pal[1]);
        face([a[2],b[2],b[3],a[3]],pal[2]);
        face([a[3],b[3],b[0],a[0]],pal[0]);
        face([a[1],b[1],b[2],a[2]],pal[0]);
      }
      if(kind==='kick'){
        backbone(.092,-.5,.5,-.5,.5,[dark,front,sole]);
        for(const side of [-1,1]){
          // Shadow line and returned mounting rail follow the original
          // nominal .045 m section, without moving its assembly outward.
          stamped(side,.095,.498,-.45,-.26,-.5,.5,.051,.004,[front,dark,rim,dark]);
          stamped(side,.092,.497,.363,.5,-.5,.5,.031,.004,[sole,front,rim,sole]);
          const edges=[-.5,-1.347/4.33,-.449/4.33,.449/4.33,1.347/4.33,.5];
          for(let i=0;i<5;i++){
            const a=edges[i]+.016/4.33,b=edges[i+1]-.016/4.33;
            // The middle section remains proud at the exact old attachment
            // face, under the retained manufacturer-neutral plaque and rivets.
            stamped(side,.096,.494,-.257,.361,a,b,.032,.006/4.33,
                [steel[i],front,'#718182',dark]);
          }
        }
      }else{
        // Replace the plain dark block with a closed, faceted shoe.
        // Top platform still meets the existing extrusion and bolt seats.
        backbone(.45,-.5,-.19,-.5,.5,[front,sole,rim]);
        backbone(.318,-.193,.5,-.411,.411,[steel[0],front,rim]);
        for(const side of [-1,1]){
          stamped(side,.314,.5,-.256,.5,-.439,.439,.099,.034,
            [steel[1],dark,rim,sole]);
          stamped(side,.451,.5,-.5,-.242,-.5,.5,.046,.014,
            [front,sole,'#697778',dark]);
        }
      }
      const g=new T.BoxGeometry();
      g.clearGroups();g.setIndex(ids);g.deleteAttribute('uv');
      g.setAttribute('position',new T.Float32BufferAttribute(pos,3));
      g.setAttribute('color',new T.Float32BufferAttribute(rgb,3));
      g.deleteAttribute('normal');g.computeVertexNormals();
      // Preserve the exact simulation collision classifier and full
      // original defensive world bounds, independently of the face recess.
      g.boundingBox=new T.Box3(new T.Vector3(-.5,-.5,-.5),new T.Vector3(.5,.5,.5));
      g.computeBoundingSphere();g.userData.screenPedestalShell=true;return g;
    }
    return {kick:make('kick'),foot:make('foot'),mat};
  }
  function repeatWeldScreen(){
    if(!repeatArcScreen){
      // Keep the same visible tint, opacity and depth behavior as the old
      // repeat sheet. Reuse W-01's measured-size edge treatment so the
      // 4.33-by-1.91 m duplicate reads as the same dielectric, not shiny steel.
      const {roughnessMap}=nearShadePlate(T,api.shape);
      repeatArcScreen=new T.MeshStandardMaterial({color:'#65321a',opacity:.24,
        roughness:.24*255/112,roughnessMap,metalness:.065,
        transparent:true,depthWrite:false,envMapIntensity:1.04});
      // Do not give this formerly unnamed material a camera-ray role.
      repeatArcScreen.userData.finish='Weld screen / repeat dielectric';
    }
    return repeatArcScreen;
  }
  function a2SeatRepeatHoods(rearStation){
    // Show the same carrier-to-upper-chord detail already used at W–01.
    // The existing canopy and its four hanger rods do not move.
    if(!a2RepeatHangerHardware){
      a2RepeatHangerHardware=new T.BoxGeometry();
      a2RepeatHangerHardware.name='A2 existing canopy rods / upper-chord seats';
      a2RepeatHangerHardware.userData.doorFinishOnly=true;
    }
    const pitch=(hall.d-.84)/6,tip=hall.h-.76;
    const low=tip+.025,high=hall.h-.165;
    function seat(first,last,chords){
      const rear=Math.min(chords[0]-.065,first-1.10),front=Math.max(chords.at(-1)+.065,last+1.10);
      for(const x of [4.91-1.451,4.91+1.451]){
        api.shape(a2RepeatHangerHardware,x*side,tip+.012,(rear+front)/2,.10,.06,front-rear,graphite);
        for(const q of chords)
          api.shape(a2RepeatHangerHardware,x*side,(low+high)/2,q,.058,high-low,.060,graphite);
      }
    }
    // The adjacent stations share their middle roof chord and a single seat.
    seat(-8.13,rearStation,[-2*pitch,-pitch,0]);
    if(side<0)seat(5.28,5.28,[pitch,2*pitch]);
  }
  function welding(){
    boundary(11.63,-1.986,17.25,20.22);
    conveyor(4.37,-11.66,7.89,1.74,.824);
    if(side===1){
      const [g,m]=makeW01RollerDrive(T);
      api.shape(g,0,0,0,1,1,1,m);
    }
    const rear=side===1?-1.05:-1.4;
    if(!doorPreview)a2SeatRepeatHoods(rear);
    if(side===1)addW01Kit(T,api.shape,0,0,0);
    for(const [i,z] of [5.28,rear,-8.13].entries()){
      const x=6.56;
      const near=side===1&&i===0;
      if(near)weldingPallet(4.37,z);
      else chassis(4.37,z,.95);
      robot(x,z,i);
      // Slotted extractor canopy and articulated ducts to the shared main.
      if(!near){
        b(4.91,4.84,z,3.22,.362,2.63,teal);
        b(4.91,4.638,z,3.3,.084,2.73,satin);
        b(4.91,4.586,z,2.89,.023,2.49,'grill');
      }
      for(const s of [-1,1]){
        b(4.91+s*1.525,4.586,z,.06,.023,2.41,'lamp');
        pipe(4.91+s*1.451,4.99,z-1.015,4.91+s*1.451,hall.h-.76,z-1.015,.022,graphite);
        pipe(4.91+s*1.451,4.99,z+1.015,4.91+s*1.451,hall.h-.76,z+1.015,.022,graphite);
      }
      plaque(4.91,4.819,z+1.319,.92,.188,'W–0'+(i+1+(side<0?3:0)),'焊接工位',{band:'#31565b',
        paintFace:near?(...p)=>addW01HoodNameplate(T,api.shape,...p):null});
      if(near){
        addW01Riser(api.cyl,api.beam,0,z);
        // Seat the existing hanger tips on two carriers tied to the real
        // roof upper chords. Keep all four rods and the glazing untouched.
        const tip=hall.h-.76,pitch=(hall.d-.84)/6;
        const start=z-1.10,end=2*pitch+.065;
        const low=tip+.025,high=hall.h-.165;
        for(const X of [4.91-1.451,4.91+1.451]){
          b(X,tip+.012,(start+end)/2,.10,.06,end-start,graphite);
          for(const Z of [pitch,2*pitch])b(X,(low+high)/2,Z,.058,high-low,.060,graphite);
        }
      }else{
        c(4.98,5.24,z,.906,.46,zinc,0,0,0,.329,16);
        tube(.328,'metal',[4.98,5.455,z],[4.98,5.94,z],[5.418,6.388,z],[5.92,6.502,z],[9.92,6.502,z]);
        for(const X of [6.056,6.914,8.66,9.654])c(X,6.502,z,.344,.058,graphite,0,0,half);
      }
      for(const X of [3.147,9.85]){
        b(X,1.102,z-2.34,.064,2.204,.064,amber);
        b(X,.089,z-2.34,.199,.177,.225,graphite);
      }
      b(6.492,2.122,z-2.34,6.72,.072,.082,amber);
      b(6.492,1.2,z-2.34,6.602,1.766,.033,'shield');
      b(6.492,.32,z-2.34,6.645,.042,.043,graphite);
      powerBox(8.912,z-.65);
      beacon(9.391,2.27,z-.65,i%2);
      // Smoked inspection panel along the aisle, with a bolted kick plate and gasket.
      const span=4.33;
      if(near) b(3.116,1.65,z,.018,1.91,span,nearShadePlate(T,api.shape));
      else{
        screenPedestalKit??=a2ScreenPedestal();
        const fit=(geo,y,Z,w,h,d)=>api.shape(geo,3.116*side,y,Z,w,h,d,screenPedestalKit.mat);
        for(const offset of [-span/2,span/2]){
          b(3.116,1.328,z+offset,.066,2.656,.071,'#c89134');
          fit(screenPedestalKit.foot,.056,z+offset,.216,.112,.212);
          for(const k of [-1,1])c(3.04,.121,z+offset+.069*k,.018,.021,zinc,0,0,0,.018,6);
        }
        fit(screenPedestalKit.kick,.402,z,.045,.571,span);
        b(3.116,1.65,z,.018,1.91,span,repeatWeldScreen());
        for(const y of [.695,2.61]){
          b(3.116,y,z,.068,.044,span,rubber);
          b(3.116,y+(y>1?.037:-.037),z,.076,.036,span,'#cd9236');
        }
        for(let j=-2;j<=2;j++)for(const y of [.256,.591])
          c(3.087,y,z+j*.898,.017,.023,zinc,0,0,half,.017,6);
      }
      plaque(3.092,.44,z+.92,.33,.119,'焊接防护屏','',{band:'#806329',bg:'#cfbb85',fg:'#272a26',ry:-half});
      // Mesh guard at the outboard edge.
      for (const t of [-1,1])b(9.917,t*.834+1.04,z,.057,.055,5.89,amber);
      for(let t=-12;t<=12;t++)b(9.917,1.047,z+t*.226,.014,1.65,.014,rubber);
      for(let t=-4;t<=4;t++)b(9.917,t*.188+1.04,z,.014,.014,5.8,rubber);
      for(const t of [-1,0,1])b(9.917,1.024,z+t*2.89,.078,2.048,.078,amber);
      // Outboard robot and fixture line visible through the partitions.
      robot(16.24,z,2-i,i===1?safety:orange);
      chassis(14.115,z,.95,!doorPreview);
      powerBox(18.453,z);
      if(i!==1)cart(12.016,z+1.16);
    }
    conveyor(14.115,-11.66,7.89,1.76,.826,false);
    addWeldHeader(T,api.shape,9.935*side,6.502);
    const trayEnds=[-12.1695,6.5495];
    for(let z=-11;z<7.4;z+=2.34){
      pipe(9.935,6.896,z,9.935,hall.h-.848,z,.033,graphite);
      for(let k=0;k<3;k++)b(10.66+k*.093,5.839,z,.053,.055,2.339,[blue,red,amber][k]);
    }
    // The three original service channels are separate from the extraction
    // header. Give their own diagrammatic supports a load path to the real
    // truss lower chord, and close both original cut ends without inventing
    // a connection to a live device. All additions stay above the workcell.
    const hang=new T.BoxGeometry(1,1,1);
    hang.name='A2 / existing service channels, static carriage';
    hang.userData.walkSupport=true;
    const set=(X,Y,Z,W,H,D,M)=>api.shape(hang,X*side,Y,Z,W,H,D,M);
    const chord=hall.h-1.14,pitch=(hall.d-.84)/6;
    const plated='#778185',clip='#505d62',seat='#697578';
    for(const tranche of [-2,-1,0,1]){
      const z=tranche*pitch;
      set(10.753,5.785,z,.563,.064,.101,seat);
      for(const x of [10.525,10.981]){
        const bottom=5.805,top=chord-.025;
        set(x,(bottom+top)/2,z,.026,top-bottom,.028,clip);
        set(x,chord+.004,z,.126,.036,.161,plated);
        set(x,chord-.035,z,.060,.065,.071,clip);
        set(x,5.823,z,.081,.076,.087,plated);
      }
      for(const x of [10.66,10.753,10.846])
        set(x,5.844,z,.065,.072,.066,clip);
    }
    for(const z of trayEnds){
      set(10.753,5.839,z,.310,.114,.091,clip);
      set(10.753,5.839,z+(z>0?.052:-.052),.298,.104,.015,plated);
    }
    if(side!==1){
      for(const x of [6.04,8.091,10.14])b(x,.899,7.732,.075,1.798,.079,amber);
      for(const y of [.16,1.753])b(8.091,y,7.732,4.099,.065,.075,amber);
    }
    for(let x=6.178;x<10.14;x+=.133)b(x,.946,7.732,.012,1.559,.012,rubber);
    for(let y=.244;y<1.735;y+=.123)b(8.091,y,7.732,4.01,.012,.012,rubber);
    plaque(7.477,1.313,7.780,.512,.184,'机器人工作区','作业时请勿进入',{band:'#8a6727',bg:'#dbc278',fg:'#282a24',paintFace:side===1?w01BoundaryNotice:null});
    if(side!==1)b(6.619,.861,7.851,.158,1.686,.162,graphite);
    consoleBox(6.619,1.439,7.911,'ARC / '+(side>0?'01':'04'),true,side===1);
    cart(11.562,7.062);
    for(const x of [3.283,5.543,10.223,13.072,15.113]){
      guard(x,7.878);ao(x,7.878,.59,.61,.92,.028);
      for(const t of [-1,1])for(const u of [-1,1])c(x+.089*t,.069,7.878+u*.089,.019,.028,iron,0,0,0,.019,6);
    }
    ao(6.619,7.851,.66,.57,.82,.023);
    for(const x of [6.04,8.091,10.14])ao(x,7.732,.37,.39,.87,.017);
    for(const dz of [-1,1]){
      // Short wheel scuffs end at the dock handling line.
      for(let n=0;n<8;n++){
        const z=8.48+n*.54,x=8.8+.712*dz+.065*Math.sin(n*.74);
        ao(x,z,.19,.44,.096+.038*Math.sin(n*1.24),.012);
      }
    }
  }

  // Machining centres, complete with movable doors, a spindle and T-slot bed.
  var clearMachiningInspection;
  function openEnclosurePane(){
    // Static occupied barrier with actual optical material. The aperture
    // is cut in the solid housing, not painted onto the pane.
    return clearMachiningInspection??=new T.MeshStandardMaterial({
      name:'MC01 physical guarding pane',color:0x91b0af,roughness:.23,metalness:0,envMapIntensity:.86,
      transparent:true,opacity:.20,depthWrite:false
    });
  }
  function closedMC02FrontGlass(){
    // Only the nearest MC-02's closed teaching panes. The tint and the
    // physical screen stay; this does not model an optical or safety rating.
    if(!mc02FrontGlass)mc02FrontGlass=new T.MeshStandardMaterial({
      color:'#698188',metalness:.015,roughness:.185,
      transparent:true,opacity:.54,depthWrite:false,
      envMapIntensity:.67
    });
    return mc02FrontGlass;
  }
  // The nearest MC-01's fixed lower service grille. The original grille
  // block stays as the conservative occluder and exact opaque caster.
  // This closed shell has no new duct, control, airflow or powered state.
  function firstMillServiceLouvre(x,z){
    const xyz=[],rgb=[],idx=[],ink=new T.Color();
    function face(a,b,c,d,tone,reverse=false){
      const j=xyz.length/3;
      xyz.push(...a,...b,...c);
      if(d)xyz.push(...d);
      ink.set(tone);
      for(let k=0;k<(d?4:3);k++)rgb.push(ink.r,ink.g,ink.b);
      if(reverse)idx.push(j,j+2,j+1);
      else idx.push(j,j+1,j+2);
      if(d)idx.push(j,j+(reverse?3:2),j+(reverse?2:3));
    }
    const rect=(w,h,d)=>[[-w,-h,d],[w,-h,d],[w,h,d],[-w,h,d]];
    const rim=rect(.534,.126,-.0155),lip=rect(.510,.108,.0305);
    const throat=rect(.491,.088,-.009);
    for(let i=0;i<4;i++){
      const k=(i+1)%4;
      face(rim[i],rim[k],lip[k],lip[i],i===0?'#859087':'#a6afa6');
      face(lip[i],lip[k],throat[k],throat[i],'#53605c');
    }
    face(...throat,'#313c3b');
    // A real low central web and five shallow folded blades in each bank.
    const bar=rect(.015,.096,.0285);face(...bar,'#7b8680');
    for(const [a,b] of [[-.484,-.024],[.024,.484]])for(let i=0;i<5;i++){
      const y=(i-2)*.034;
      const profile=[[-.010,-.006],[.011,-.006],[.013,.004],[.002,.0305],[-.007,.0305]];
      const E=(x,i)=>[x,y+profile[i][0],profile[i][1]];
      for(let k=0;k<profile.length;k++){
        const h=(k+1)%profile.length;
        face(E(a,h),E(b,h),E(b,k),E(a,k),
          ['#424e4b','#65746d','#9aa9a0','#75857d','#53645e'][k]);
      }
      for(let k=1;k<profile.length-1;k++){
        face(E(a,0),E(a,k),E(a,k+1),null,'#718178',true);
        face(E(b,0),E(b,k),E(b,k+1),null,'#718178');
      }
    }
    const g=new T.BufferGeometry();
    g.name='A1 MC-01 / rolled grille with fitted louvres';
    g.userData.doorFinishOnly=true;
    g.setAttribute('position',new T.Float32BufferAttribute(xyz,3));
    g.setAttribute('color',new T.Float32BufferAttribute(rgb,3));
    g.setIndex(idx);g.computeVertexNormals();
    // Draw an opaque-looking finish but keep the original shadow caster;
    // the new material writes depth and owns no independent shadow pass.
    const surface=new T.MeshStandardMaterial({vertexColors:true,roughness:.64,metalness:.29,
       envMapIntensity:.56,transparent:true,opacity:1,depthWrite:true});
    api.shape(g,x,.904,z+.018,1,1,1,surface);
  }

  function mill(x,z,index,modelPlate){
    const front=z+1.322, colour=index%3===0?teal:blue;
    const X=x-.448, open=index%2===0;
    ao(x,z,6.696,4.924,.91);
    const authored=index===0,closed02=index===1;
    if(authored){
      // Static sheet metal only. Reuse the same fixture, panes, handles,
      // controls, spindle and occupational-health coordinates below.
      addMC01Shell(T,api.shape,x*side,z,side);
    }else if(closed02){
      addMC02ClosedShell(T,api.shape,x*side,z,side);
    }else{
      b(x,.135,z,4.14,.27,2.56,graphite);
      b(x,.471,z,4.38,.51,2.671,ink);
      b(x,1.611,z-.364,4.366,2.16,1.877,ivory);
      b(x-1.884,1.591,z+.919,.556,2.027,.811,ivory);
      b(x+1.411,1.591,z+.919,1.495,2.027,.811,ivory);
      b(x,2.531,front-.343,4.36,.347,.73,ivory);
      b(x,2.626,front+.03,4.373,.161,.049,colour);
      b(x,.654,front+.024,4.338,.093,.051,colour);
      b(x-2.193,1.627,z,.024,1.837,2.168,satin);
    }
    b(x,1.444,z+.607,2.817,1.604,.086,'grill');
    b(X,.766,front-.13,2.31,.108,.188,night);
    if(authored){
      for(const y of [1.071,2.161])b(x-2.212,y,z,.018,.052,1.344,rubber);
      for(const u of [-.632,.632])b(x-2.212,1.616,z+u,.018,1.038,.080,rubber);
      b(x-2.225,1.616,z,.013,.985,1.181,openEnclosurePane());
    }else{
      b(x-2.212,1.616,z,.018,1.142,1.344,rubber);
      b(x-2.225,1.616,z,.013,.985,1.181,'glass');
    }
    if(!authored&&!closed02)b(x-2.237,2.504,z,.024,.147,2.628,colour);
    // Preserve this grille's original hard envelope and opaque shadow.
    // Only the nearest MC-01 receives a geometrical service louvre.
    if(authored&&side===1){
      const caster=new T.MeshStandardMaterial({colorWrite:false,depthWrite:false});
      b(x+1.359,.904,front+.018,1.071,.253,.063,caster);
      firstMillServiceLouvre(x+1.359,front);
    }else b(x+1.359,.904,front+.018,1.071,.253,.063,'grill');
    b(x+1.368,2.152,front+.027,1.058,.11,.033,rubber);
    addA1Plate(T,api.shape,(x-2.205)*side,2.315,z,modelPlate,-half*side);
    if(authored&&side===1)addFirstA1WorkBed(T,api.shape,X,1.193,z+.971);
    else b(X,1.193,z+.971,1.974,.155,.719,'metal');
    b(X,.929,z+.886,1.812,.42,.714,iron);
    if(!authored||side!==1)for(let j=-2;j<=2;j++) b(X,1.275,z+.944+j*.132,1.824,.013,.038,graphite);
    const nearSpindle=authored&&side===1;
    if(nearSpindle)addFirstA1Spindle(T,api.shape,X,z+.94);
    else{
      b(X,1.319,z+.933,.746,.085,.563,blue);
      c(X,1.488,z+.94,.228,.264,'metal',0,0,0,.228,24);
      c(X,1.625,z+.94,.128,.021,night);
      b(X,2.159,z+.898,.754,.553,.576,colour);
      c(X,1.837,z+.94,.193,.163,graphite,0,0,0,.252);
      c(X,1.729,z+.94,.105,.092,'metal');
      c(X,1.664,z+.94,.042,.066,rubber);
    }
    for(const t of [-1,1]){
      if(!nearSpindle)tube(.028,blue,[X+t*.255,2.083,z+1.167],[X+t*.304,1.812,z+1.199],[X+t*.182,1.704,z+1.137]);
      b(X+t*.81,2.315,z+.941,.184,.037,.559,'lamp');
    }
    // Exposed guide rail in the centre, pair of sliding windows on either side.
    b(X,2.365,front+.043,2.567,.059,.117,'metal');
    for(const t of [-1,1]){
      const D=X+t*(open?.996:.561);
      if(!authored&&!closed02){
        b(D,1.046,front+.062,1.091,.669,.09,ivory);
        b(D,2.244,front+.062,1.091,.167,.09,ivory);
        b(D,1.757,front+.069,1.091,.867,.095,graphite);
      }
      const onlyNearestClosed02=closed02&&side===1&&Math.abs(z-5.196)<1e-5;
      b(D,1.757,front+.124,.926,.729,.019,authored?openEnclosurePane():onlyNearestClosed02?closedMC02FrontGlass():'glass');
      b(D-t*.495,1.511,front+.151,.068,1.629,.066,satin);
      b(D-t*.397,1.49,front+.261,.045,.518,.054,graphite);
      for(const dy of [-1,1]) b(D-t*.397,1.49+.233*dy,front+.213,.045,.05,.119,graphite);
    }
    b(x+1.33,1.61,front+.084,.669,1.01,.154,colour);
    // The entire A1 row family shares the same recessed display and keys.
    // Reuse one material/texture kit across the 24 machines on both aisles.
    a1CncConsole(x+1.319,1.631,front+.253,true);
    beacon(x+1.816,2.72,z+1.012,index%2);
    b(x+.475,2.903,z-.213,1.507,.423,1.373,iron);
    b(x+.475,2.965,z+.48,1.342,.218,.04,'grill');
    if(index===0){
      // A1: the front aisle pair shares real Blender geometry. Keep the existing header.
      addMistCollector(T,api.shape,(x-.97)*side,2.691,z-.395);
    }else{
      c(x-.97,3.028,z-.395,.331,.731,teal);
      c(x-.97,3.42,z-.395,.338,.061,satin);
      tube(.173,'metal',[x-.97,3.398,z-.395],[x-.97,4.24,z-.395],[x-.97,4.726,z-.863],[x-.97,4.726,z-1.788]);
      for(let j=0;j<3;j++) c(x-.97,3.63+.179*j,z-.395,.189,.038,graphite);
    }
    cable([x+1.783,2.643,z-.573],[x+2.156,3.642,z-.567],[x+1.867,3.313,z-1.519],[x+1.753,2.688,z-.994],.032,rubber);
  }
  // One finish across the two original low ducts and their formed endcaps.
  // Read the room-metre instance transform so the lathed cap and the longer
  // tube have the same scale and no UV restart at their join.
  function a1GalvanisedDuct(){
    const zinc=new T.MeshStandardMaterial({name:'A1 LEV / satin galvanised sheet',
      color:'#a1aaa6',roughness:.56,metalness:.70,envMapIntensity:.79});
    zinc.customProgramCacheKey=()=> 'a1-low-lev-sheet-satin-v1';
    zinc.onBeforeCompile=shader=>{
      const varying='varying vec3 vA1ZincM;\n';
      shader.vertexShader=varying+shader.vertexShader.replace('#include <begin_vertex>',`
        #include <begin_vertex>
        vec4 zincM=vec4(transformed,1.);
        #ifdef USE_INSTANCING
          zincM=instanceMatrix*zincM;
        #endif
        vA1ZincM=zincM.xyz;
      `);
      shader.fragmentShader=varying+shader.fragmentShader.replace('#include <color_fragment>',`
        #include <color_fragment>
        // Very low-contrast coat variation, without adding a printed seam
        // or painting over the original collars. The fine pattern fades
        // naturally below a pixel rather than sparkling at the entrance.
        float zincCoil=.48*sin(dot(vA1ZincM,vec3(.817,2.172,-.621))+.27)
                      +.33*sin(dot(vA1ZincM,vec3(2.34,3.73,1.572))+.85)
                      +.19*sin(dot(vA1ZincM,vec3(6.85,-2.67,3.91))+.19);
        float zincPixel=length(fwidth(vA1ZincM))*57.;
        float zincGrain=(1.-smoothstep(.39,1.19,zincPixel))*
          sin(dot(vA1ZincM,vec3(32.7,42.9,-28.1)))*
          cos(dot(vA1ZincM,vec3(-54.6,36.2,29.4)));
        diffuseColor.rgb*=.986+.054*zincCoil+.019*zincGrain;
      `).replace('#include <roughnessmap_fragment>',`
        #include <roughnessmap_fragment>
        roughnessFactor=clamp(roughnessFactor+.057*zincCoil+.021*zincGrain,.48,.66);
      `);
    };
    return zinc;
  }
  // The two aisle-near A1 branches retain their authored intakes and
  // alignment. Make the existing trunk visibly capped and supported by the
  // lower truss chords, not a set of rods ending in the gaps. This shows
  // component relationships only: no certified layout or airflow data.
  function a1NearTrunk(z,cap){
    const y=4.726,chord=(hall.d-.84)/6,lower=hall.h-1-.14;
    const zinc=a1LowDuct??=a1GalvanisedDuct();
    c((3.625+19.547)/2,y,z,.255,19.547-3.625,zinc,0,0,half,.255,24);
    api.shape(cap,3.641,y,z,1,1,1,zinc);
    c(3.548,y,z,.263,.016,graphite,0,0,half,.263,24);
    for(const X of [4.02,7.54,11.06,14.58,18.1])
      c(X,y,z,.271,.064,iron,0,0,half,.271,18);
    // Keep three hangers in the unoccupied intervals between the existing
    // branches and lamp bars. Cross-ties straddle two actual truss chords.
    const a=Math.floor(z/chord)*chord,bayMid=a+chord*.5;
    const rail='#697779',end='#788383',shoe='#4f6062';
    for(const x of [5.74,11.27,17.84]){
      b(x,lower-.056,bayMid,.099,.095,chord+.18,rail);
      for(const endZ of [a,a+chord]){
        b(x,lower-.009,endZ,.218,.035,.259,end);
        for(const j of [-1,1])b(x+j*.068,lower-.064,endZ,.027,.043,.088,shoe);
      }
      // The lower strap touches its own duct ring; the small two-sided
      // saddle is carried by a central web, not by the rounded pipe skin.
      c(x,y,z,.285,.079,shoe,0,0,half,.285,18);
      b(x,y+.279,z,.106,.041,.181,rail);
      b(x,y+.328,z,.089,.089,.108,end);
      pipe(x,y+.366,z,x,lower-.098,z,.021,rail);
    }
  }

  function a1StagedSleeves(){
    // Two anonymous sets of static sleeves, not actual inventory, stock
    // sequencing or a measured manufacturing claim. Retain the standing
    // contact of each sleeve on its wood deck and the original solid solver hulls.
    const cuts=14,colour=new T.Color();
    function turned(profile){
      const pos=[],norm=[],rgb=[],idx=[];
      for(let i=0;i<profile.length;i++){
        const a=profile[i],b=profile[(i+1)%profile.length];
        const [R,Y]=a,[r,y]=b;
        const dR=r-R,dY=y-Y,length=Math.hypot(dR,dY),base=pos.length/3;
        for(const [rad,cy,paint,rib=0] of [a,b]){
          colour.set(paint);
          for(let k=0;k<=cuts;k++){
            const f=k/cuts*2*Math.PI,u=Math.sin(f),v=Math.cos(f);
            // The four cast webs rise within the old circular silhouette.
            // Full adjacent R=1 rings keep the conservative envelope.
            const ribWeight=Math.pow(Math.max(0,Math.cos(4*f)),3);
            const actual=rad+rib*ribWeight;
            pos.push(actual*u,cy,actual*v);
            // Use a true turned section normal, with separate rings on the
            // shoulders. No plastic smoothed edge or image-painted hole.
            norm.push(dY*u/length,-dR/length,dY*v/length);
            rgb.push(colour.r,colour.g,colour.b);
          }
        }
        for(let k=0;k<cuts;k++){
          const j=base+k,n=j+cuts+1;
          idx.push(j,j+1,n,j+1,n+1,n);
        }
      }
      // At least one full R=1 ring has the stock 14 angular coordinates;
      // retain the CylinderGeometry classifier so its previous convex
      // gameplay envelope still occludes and blocks exactly as before.
      const g=new T.CylinderGeometry(1,1,1,cuts);
      g.clearGroups();g.setIndex(idx);g.deleteAttribute('uv');
      g.setAttribute('position',new T.Float32BufferAttribute(pos,3));
      g.setAttribute('normal',new T.Float32BufferAttribute(norm,3));
      g.setAttribute('color',new T.Float32BufferAttribute(rgb,3));
      g.computeBoundingBox();g.computeBoundingSphere();g.userData.a1StockSleeve=true;
      return g;
    }
    const rough=new T.MeshStandardMaterial({vertexColors:true,roughness:.69,
      metalness:.48,envMapIntensity:.59});
    const faced=new T.MeshStandardMaterial({vertexColors:true,roughness:.41,
      metalness:.63,envMapIntensity:.62});
    const a=turned([
      [.94,-.5,'#747f7c'],[1,-.462,'#87908b'],[1,-.398,'#76837e'],
      [.825,-.335,'#64736e',.16],[.816,.276,'#708079',.158],[1,.318,'#82918b'],
      [1,.384,'#88978e'],[.928,.476,'#a3ada3'],[.816,.5,'#afb7ac'],
      [.624,.5,'#a8b3ad'],[.532,.468,'#7a8783'],[.529,.310,'#536263'],
      [.534,-.399,'#4d5e61'],[.593,-.5,'#6b7b78']
    ]);
    const b=turned([
      [.945,-.5,'#98a6a5'],[1,-.466,'#b1bdba'],[1,-.347,'#8f9e9c'],
      [.912,-.309,'#849695'],[.733,-.239,'#8f9c9a'],[.733,.072,'#9fa9a5'],
      [.79,.105,'#b9c2bb'],[.879,.16,'#aab9b3'],[.879,.279,'#94a5a5'],
      [.727,.314,'#a8b7b3'],[.724,.441,'#a9b8b5'],[.662,.5,'#bdc6bc'],
      [.576,.5,'#b2bfba'],[.503,.461,'#839090'],[.503,.326,'#58656a'],
      [.512,-.366,'#4d5a5d'],[.567,-.5,'#707d7a']
    ]);
    const cap=(color)=>turned([
      [.95,-.5,color],[1,-.29,color],[1,.19,color],[.957,.5,color],
      [.77,.5,'#919f9b'],[.748,.118,'#596360'],[.772,-.5,'#697474']
    ]);
    return [{body:a,ring:cap('#959f98'),mat:rough},{body:b,ring:cap('#b3bfba'),mat:faced}];
  }

  function machineShop(){
    const stepped=[ [.254,-.069],[.268,-.041],[.283,-.017],
      [.283,.044],[.277,.069],[.256,.081],[.255,.113],
      [.239,.145],[.213,.170],[.170,.185],[.097,.194],[0,.197] ];
    const nearCap=side===1?new T.LatheGeometry(stepped.map(([r,a])=>new T.Vector2(r,a)),24).rotateZ(half):null;
    for(const [i,z] of [5.196,-.052,-5.176,-10.251].entries()){
      boundary(11.56,z+.23,16.894,4.383);
      for(let k=0;k<3;k++){
        const x=5.927+5.699*k;
        // Only the modeled badge identifies a unique slot. Keep the old
        // index for the visible body, doors and manufacturing props.
        const modelPlate=(side>0?0:12)+i*3+k+1;
        mill(x,z,i+k,modelPlate);
        if(i===0&&k===0&&side===1){
          ao(x+2.825,z+.535,1.9,1.25);
          const tx=x+2.825,tz=z+.535;
          // Exact original visible load-bearing frame, wheel cores, shelves
          // and handle. New real pressed tray/cargo components are inboard.
          for(const u of [-1,1])for(const v of [-1,1]){
            c(tx+u*.485,.088,tz+v*.281,.087,.066,rubber,half);
            c(tx+u*.485,.088,tz+v*.281,.047,.081,zinc,half);
            b(tx+u*.485,.519,tz+v*.281,.051,.82,.051,'#45565a');
          }
          for(const y of [.18,.52,.866]){
            b(tx,y,tz,1.12,.065,.677,'#435862');
            b(tx,y+.037,tz+.331,1.12,.056,.025,'#758483');
          }
          a1TrolleyHandle(tx,tz);
          addA1NearToolCart(T,api.shape,tx,tz);
        }else if(k<2)cart(x+2.825,z+.535,k===0,true);
      }
      if(nearCap&&i<2)a1NearTrunk(z-1.791,nearCap);
      else{
        pipe(3.625,4.726,z-1.791,19.547,4.726,z-1.791,.255,'metal');
        // Seat the original rods in the interior roof panel. Its roofline
        // differs from the yard shell, so keep the door preview unchanged.
        const ceilingSeat=doorPreview?hall.h-.553:hall.h+.181;
        for(let X=4.02;X<19.4;X+=3.52){
          c(X,4.726,z-1.791,.274,.075,iron,0,0,half);
          pipe(X,4.926,z-1.791,X,ceilingSeat,z-1.791,.027,iron);
        }
      }
    }
    for(const x of [3.48,8.562,13.934,19.512])guard(x,7.592,.81,x===3.48&&side===1);
    const stock=a1SleeveKits??=a1StagedSleeves();
    for(const [index,x] of [11.055,16.032].entries()){
      pallet(x,.023,7.448,1.28,1.07,.023);
      for(let i=-1;i<=1;i++)for(let j=-1;j<=1;j++){
        const X=(x+i*.363)*side,Z=7.448+j*.31;
        // The western staging bay groups a faced sample row separately
        // from its cast blanks. Model props, not actual stock or workflow.
        // Both turned profiles retain the old 14-point outer solver hull
        // at the original positions, diameter and vertical envelope.
        const {body,ring,mat}=stock[side<0&&index===0&&j===1?1:index];
        api.shape(body,X,.364,Z,.139,.408,.139,mat);
        api.shape(ring,X,.57,Z,.088,.016,.088,mat);
      }
    }
  }

  function firstPaintStationPlate(x,y,front){
    // The back aligns with the existing graphite door lintel. All hardware
    // stays within the old plate's occupied high mounting envelope.
    const zn=front+.046, w=1.272,h=.242;
    b(x,y,zn,w,h,.015,'#5b6662');
    // Return-fold shelves are part of the 1.272m body, not an extra box stand.
    for(const dy of [-.114,.114])b(x,y+dy,zn+.006,w,.008,.018,'#8a948d');
    for(const dx of [-.631,.631])b(x+dx,y,zn+.005,.008,.232,.017,'#77827a');
    const sheet=document.createElement('canvas');sheet.width=768;sheet.height=143;
    const g=sheet.getContext('2d');if(!g)return;
    g.scale(768/1246,143/232);
    g.fillStyle='#e1e2d7';g.fillRect(0,0,1246,232);
    g.fillStyle='#344746';g.fillRect(20,20,291,192);
    g.fillStyle='#7a88806f';g.fillRect(347,23,2,186);
    g.fillStyle='#55655b69';g.fillRect(374,205,813,2);
    function print(value,x,y,size,color,fonts){
      g.fillStyle=color;g.font='650 '+size+'px '+fonts;
      g.textAlign='left';g.textBaseline='alphabetic';
      const m=g.measureText(value);
      g.fillText(value,x,y+(m.actualBoundingBoxAscent-m.actualBoundingBoxDescent)*.5);
    }
    print('P1',75,116,139,'#f3f4eb','Inter,"DIN Alternate",Arial,sans-serif');
    print('喷涂室',399,116,150,'#22312e','SourceHanUI,"PingFang SC","Microsoft YaHei",sans-serif');
    const geometry=new T.PlaneGeometry();geometry.name='A3 P1 local enamel identification';
    const map=new T.CanvasTexture(sheet);map.colorSpace=T.SRGBColorSpace;map.anisotropy=4;
    const finish=new T.MeshStandardMaterial({map,roughness:.69,metalness:.03,envMapIntensity:.46});
    finish.name='A3 P1 matte printed ink, non-emitting';
    api.shape(geometry,x,y,zn+.016,1.246,.232,1,finish);
    // Tiny countersunk heads; the entire assembly sits against the door
    // frame and looks bolted even at oblique light, without chrome glare.
    for(const dx of [-.608,.608])for(const dy of [-.102,.102]){
      c(x+dx,y+dy,zn+.018,.0068,.0055,'#6f7870',half,0,0,.0068,8);
      b(x+dx,y+dy,zn+.021,.007,.0014,.001,'#46514b',0,0,dx>0?.69:-.49);
    }
  }
  // A3 east overhead line, at the end already serving the three modeled
  // enclosures. Its continuation meets the original rooftop box through an
  // opaque roof bay clear of the skylight. Geometry only, no process claim.
  function a3HeaderReturn(){
    const neckX=14.26,neckZ=8.13,headerX=16.61,y=6.822;
    const path=[
      [headerX,y,7.025,.686],
      [headerX,y,7.370,.654],
      [16.541,6.831,7.660,.603],
      [16.340,6.874,7.908,.550],
      [16.026,6.968,8.047,.504],
      [15.602,7.136,8.100,.469],
      [15.187,7.335,neckZ,.431],
      [14.816,7.619,neckZ,.396],
      [14.514,7.975,neckZ,.361],
      [14.334,8.369,neckZ,.338],
      [14.270,8.840,neckZ,.324],
      [neckX,9.355,neckZ,.322],
      [neckX,11.188,neckZ,.322]
    ];
    const n=20,v=[],colors=[],idx=[],frames=[];
    const point=q=>new T.Vector3(q[0],q[1],q[2]);
    const tint=new T.Color('#909b99'),fold=new T.Color('#87918f'),local=new T.Color();
    const guiding=new T.Vector3(1,0,0);
    let previous=null;
    for(let i=0;i<path.length;i++){
      const datum=path[i],P=point(datum),r=datum[3];
      const D=point(path[Math.min(path.length-1,i+1)]).sub(point(path[Math.max(0,i-1)])).normalize();
      const a=(previous?.clone()??guiding.clone()).addScaledVector(D,-(previous??guiding).dot(D)).normalize();
      const q=D.clone().cross(a).normalize();previous=a;
      frames.push({P,a,q,D,r});
      for(let j=0;j<n;j++){
        const w=j*Math.PI*2/n,fx=Math.cos(w),fz=Math.sin(w);
        const X=P.clone().addScaledVector(a,r*fx).addScaledVector(q,r*fz);
        v.push(X.x,X.y,X.z);
        local.copy(j===0||j===n-1?fold:tint).multiplyScalar(.98+(i%3)*.017);
        colors.push(local.r,local.g,local.b);
        if(i){
          const m=(i-1)*n+j,k=(i-1)*n+(j+1)%n;
          idx.push(m,k,k+n,m,k+n,m+n);
        }
      }
    }
    // Two genuine overlapping circular bands, with shallow axial thickness
    // and a raised outside lip, not a graphic ring on an unconnected pipe.
    function collar(P,D,a,q,r,w){
      const start=v.length/3;
      const ink=new T.Color('#758581');
      const ring=[[r-.010,-w*.6],[r+.024,-w*.6],[r+.036,-w*.38],
        [r+.036,w*.38],[r+.024,w*.6],[r-.010,w*.6]];
      for(let i=0;i<ring.length;i++){
        const [x,k]=ring[i];
        for(let j=0;j<n;j++){
          const w=j*Math.PI*2/n,V=P.clone().addScaledVector(D,k).addScaledVector(a,x*Math.cos(w)).addScaledVector(q,x*Math.sin(w));
          v.push(V.x,V.y,V.z);colors.push(ink.r,ink.g,ink.b);
          const f=start+i*n, g=start+((i+1)%ring.length)*n, l=(j+1)%n;
          idx.push(f+j,f+l,g+l,f+j,g+l,g+j);
        }
      }
    }
    for(const k of [2,9]){
      const f=frames[k];collar(f.P,f.D,f.a,f.q,f.r,.093);
    }
    const g=new T.BufferGeometry();
    g.name='A3 header / jointed riser and band collars';
    g.setAttribute('position',new T.Float32BufferAttribute(v,3));
    g.setAttribute('color',new T.Float32BufferAttribute(colors,3));
    g.setIndex(idx);g.computeVertexNormals();
    const skin=new T.MeshStandardMaterial({vertexColors:true,metalness:.33,roughness:.65,envMapIntensity:.51});
    api.shape(g,0,0,0,1,1,1,skin);

    // Sleeve seats against the actual underside (h+0.175). Continue through
    // the registered roof position using the existing outside model only.
    b(neckX,hall.h+.162,neckZ,.77,.028,.77,'#6f7b78');
    c(neckX,hall.h+.102,neckZ,.360,.109,'#7d8985',0,0,0,.346,16);
    for(const t of [-1,1])for(const z of [-.293,.293])
      c(neckX+.291*t,hall.h+.138,neckZ+z,.024,.025,'#62716b',0,0,0,.024,8);

    // High saddles anchored to the original transverse lower chords. The
    // vertical pair stays outside the duct, keeping the model opening clear.
    const spacing=(hall.d-.84)/6,bottom=hall.h-1.14;
    for(const cell of [-2,0,1]){
      const Z=cell*spacing;
      c(headerX,y,Z,.721,.077,'#7c8987',Math.PI/2,0,0,.721,18);
      b(headerX,y-.701,Z,1.68,.098,.118,'#687778');
      for(const t of [-1,1]){
        const X=headerX+t*.767;
        b(X,bottom+.016,Z,.126,.044,.146,'#69787b');
        pipe(X,y-.687,Z,X,bottom-.002,Z,.023,'#6e7b79');
        c(X,y-.723,Z,.044,.061,'#5c6a68',0,0,0,.044,8);
      }
    }
  }

  function dryerSection(){
    // P3 is a closed stationary enclosure. Crisp folded cassettes and
    // installation skids stay inside the modeled original solid volumes.
    // They do not represent a working door or measured plant construction.
    const paint=['#a9ada3','#a1a69b','#a9ada4','#a6aaa1'];
    const lip='#8d958a',steel='#525e5e',coal='#263238',rim='#3b494c';
    const m=new T.MeshStandardMaterial({vertexColors:true,roughness:.69,
      metalness:.16,envMapIntensity:.56});
    function make(kind,W,H,D){
      const pos=[],rgb=[],ids=[],ink=new T.Color();
      const p=(x,y,z)=>[x,y,z];
      function face(a,b,c,d,color){
        const i=pos.length/3;pos.push(...a,...b,...c,...d);ink.set(color);
        for(let k=0;k<4;k++)rgb.push(ink.r,ink.g,ink.b);
        ids.push(i,i+1,i+2,i,i+2,i+3);
      }
      const layer=(x,y0,y1,z0,z1)=>[p(x,y0,z0),p(x,y0,z1),p(x,y1,z1),p(x,y1,z0)];
      function formed(xBack,xFront,y0,y1,z0,z1,edgeY,edgeZ,plate,fold){
        const a=layer(xBack,y0,y1,z0,z1);
        const b=layer(xFront,y0+edgeY,y1-edgeY,z0+edgeZ,z1-edgeZ);
        for(let i=0;i<4;i++){
          const j=(i+1)%4;face(a[i],a[j],b[j],b[i],fold[i%fold.length]);
        }
        face(...b,plate);
      }
      function box(x0,x1,y0,y1,z0,z1,color){
        const a=layer(x0,y0,y1,z0,z1),b=layer(x1,y0,y1,z0,z1);
        face(...a,color);face(b[3],b[2],b[1],b[0],color);
        face(a[0],b[0],b[1],a[1],color);face(a[2],b[2],b[3],a[3],color);
        face(a[3],b[3],b[0],a[0],color);face(a[1],b[1],b[2],a[2],color);
      }
      const base=-.5+(kind==='plinth'?.074:.044)/W;
      if(kind==='plinth'){
        box(base,.5,-.5,.5,-.5,.5,'#354348');
        // Base frame has a continuous welded sill, a lower inset return,
        // and bearing shoes supporting it, without a new opening or level.
        formed(base,-.5+.006/W,-.024,.5,-.5,.5,.044,.003,rim,[coal,'#485858',steel,rim]);
        formed(base,-.499,-.5,-.318,-.5,.5,.025,.003,coal,[rim,steel,lip,rim]);
        for(const [z,w] of [[-.432,.045],[-.218,.067],[0,.061],[.214,.063],[.435,.052]])
          formed(base,-.5,-.485,.10,z-w,z+w,.058,.004,'#536162',[coal,steel,'#69756f',steel]);
      }else if(kind==='brace'){
        box(-.035,.5,-.5,.5,-.5,.5,rim);
        formed(-.035,-.5,-.5,.5,-.435,.435,.026,.067,steel,[coal,rim,lip,rim]);
      }else{
        box(base,.5,-.5,.5,-.5,.5,kind==='face'?'#999d95':'#a1a69d');
        // Upper seams follow the retained five vertical centres (1.01m
        // station spacing); lower pieces span paired uprights instead.
        const edges=kind==='face'?
          [-.5,-2.02/D,-1.01/D,0,1.01/D,2.02/D,.5]:[-.5,-1.47/D,.19/D,1.63/D,.5];
        for(let i=0;i<edges.length-1;i++){
          const L=edges[i]+.015/D,R=edges[i+1]-.015/D;
          const y0=-.47,y1=.468,coat=paint[(i+(kind==='face'?1:0))%paint.length];
          formed(base,-.5+.004/W,y0,y1,L,R,.028/H,.026/D,coat,
            ['#767f76',lip,'#bec0b5','#8c9387']);
          if(kind==='face'){
            // The bottom of the main cassettes is actually double-folded.
            // Its shoulder sits in the same envelope as the panel face.
            formed(-.5+.016/W,-.5,-.39,-.303,L+.013/D,R-.013/D,
              .016/H,.022/D,'#939a8e',['#7d887e',lip,'#a3aa9a',lip]);
          }else if(i===0||i===2){
            // A closed, shallow flush pull pocket in the service skirt.
            // Not a painted button or an active process control.
            const a=R-.237/D,b=R-.099/D;
            formed(-.5+.007/W,-.5,-.038,.082,a,b,.018/H,.016/D,
              '#62716c',[rim,steel,'#9aa599',steel]);
          }
        }
      }
      const g=new T.BoxGeometry();
      g.clearGroups();g.setIndex(ids);g.deleteAttribute('uv');
      g.setAttribute('position',new T.Float32BufferAttribute(pos,3));
      g.setAttribute('color',new T.Float32BufferAttribute(rgb,3));
      g.deleteAttribute('normal');g.computeVertexNormals();
      // Same BoxGeometry classifier, same conservative unit hull and exact
      // instance transforms. Every rendered vertex fits inside that hull.
      g.boundingBox=new T.Box3(new T.Vector3(-.5,-.5,-.5),new T.Vector3(.5,.5,.5));
      g.computeBoundingSphere();g.userData.p3ClosedAssembly=true;
      return g;
    }
    const meshes={plinth:make('plinth',8.618,.44,5.379),skirt:make('skirt',8.479,1.087,5.301),
      door:make('face',8.493,1.828,5.22),brace:make('brace',.122,1.918,.136)};
    const draw=(key,X,Y,Z,W,H,D)=>api.shape(meshes[key],X,Y,Z,W,H,D,m);
    return {skin:draw,brace:(...args)=>draw('brace',...args)};
  }

  // Two existing west-side cylindrical teaching props. Keep the exact
  // floor supports, lower solid cylinders, process routing and activity.
  function a3WestRecoveryShells(){
    const SEG=24,tint=new T.Color();
    function turned(profile,weld=false){
      // CylinderGeometry is kept for the original capsule compiler. Its
      // body has the exact full radius throughout the player-height band.
      const g=new T.CylinderGeometry(1,1,1,SEG,profile.length-1),p=g.attributes.position,n=g.attributes.normal;
      const rows=(SEG+1)*profile.length,c=new Float32Array(p.count*3);
      for(let k=0;k<p.count;k++){
        const y=p.getY(k),j=k<rows?Math.floor(k/(SEG+1)):y>0?0:profile.length-1;
        const [h,r,col]=profile[j],x=p.getX(k),z=p.getZ(k);
        p.setXYZ(k,x*r,h,z*r);tint.setHex(col);
        if(weld&&k<rows){
          // Slight uneven dulling on the actual sheet. The standing seam
          // remains a tiny material variation, not a bright warning stripe.
          const u=k%(SEG+1),a=2*Math.PI*u/SEG;
          const lean=.023*Math.cos(2*a+.21)+.017*Math.sin(3*a-.85)+.027*Math.exp(-Math.pow((j-8)/3.6,2));
          tint.multiplyScalar(1-lean-(u===18?.041:0));
        }
        tint.toArray(c,k*3);
        if(k<rows){
          const prev=profile[Math.max(0,j-1)],next=profile[Math.min(profile.length-1,j+1)];
          const slope=(next[1]-prev[1])/(next[0]-prev[0]),m=Math.hypot(1,slope);
          n.setXYZ(k,x/m,-slope/m,z/m);
        }
      }
      g.setAttribute('color',new T.Float32BufferAttribute(c,3));g.computeBoundingBox();g.computeBoundingSphere();
      g.userData.a3WestFittedShell=true;
      return g;
    }
    const shell=turned([
      [.5,1,0xa5aca6],[.479,1,0x929b95],[.469,.986,0x6a7971],[.441,.983,0x8c9791],
      [.306,.986,0x929d98],[.293,.992,0xa6aea6],[.283,.995,0x858e87],[.272,.985,0x738079],
      [.246,.986,0x8c9994],[.076,.995,0x9ba7a1],[.065,1,0xa9b0a8],[.054,.997,0x7f8a83],
      [.043,.992,0x788680],[.018,.993,0x9aa59e],[-.143,.992,0x9da7a2],[-.170,.994,0x919c96],
      // All rings from this joint to the old bottom preserve R=1 exactly.
      [-.183,1,0x929e99],[-.276,1,0x9ea8a3],[-.349,1,0x9aa5a0],[-.426,1,0x838e88],
      [-.465,1,0x727e77],[-.486,1,0x68746e],[-.5,1,0x78827c]
    ],true);
    const head=turned([
      [.50,.53,0x98a39c],[.34,.53,0x888f85],[.27,.62,0x67776f],[.18,.752,0xa2aaa2],
      [-.05,.877,0x949f99],[-.27,.956,0xa5aca3],[-.39,.984,0xb0b5aa],
      [-.47,1,0x929b94],[-.50,1,0x84938c]
    ]);
    const dark=new T.MeshStandardMaterial({color:'#e3e9e9',vertexColors:true,roughness:.50,metalness:.26,envMapIntensity:.76});
    const satinFinish=new T.MeshStandardMaterial({color:'#fbfcfb',vertexColors:true,roughness:.44,metalness:.36,envMapIntensity:.83});
    const serviceCover=()=>{
      const P=[],N=[],C=[],I=[],o=new T.Vector3(),norm=new T.Vector3(),rot=new T.Quaternion();
      const block=new T.BoxGeometry(),circle=new T.CylinderGeometry(1,1,1,24);
      function append(g,x,y,z,W,H,D,c,rx=0,ry=0){
        const p=g.attributes.position,n=g.attributes.normal,at=P.length/3;
        tint.setHex(c);rot.setFromEuler(new T.Euler(rx,ry,0));
        for(let i=0;i<p.count;i++){
          o.set(p.getX(i)*W,p.getY(i)*H,p.getZ(i)*D).applyQuaternion(rot);
          P.push(o.x+x,o.y+y,o.z+z);
          norm.set(n.getX(i)/W,n.getY(i)/H,n.getZ(i)/D).applyQuaternion(rot).normalize();
          N.push(norm.x,norm.y,norm.z);C.push(tint.r,tint.g,tint.b);
        }
        for(let i=0;i<g.index.count;i++)I.push(at+g.index.getX(i));
      }
      const disc=(r,z,t,c)=>append(circle,0,0,z,r,t,r,c,Math.PI/2);
      disc(.367,1.066,.148,0x77817c);
      disc(.327,1.142,.020,0x434c48);
      disc(.301,1.151,.034,0x909893);
      disc(.254,1.167,.027,0xa1a9a2);
      for(const y of [-.148,.148])
        append(block,-.263,y,1.146,.137,.073,.034,0x717c76);
      append(circle,-.307,0,1.159,.027,.344,.027,0x9ba39a);
      append(block,.222,0,1.147,.116,.113,.046,0x6d7671);
      append(block,.225,0,1.168,.095,.047,.020,0x919b94);
      // The lip of the actual curved shell is returned over the vertical
      // jacket join. The surrounding wall stays the original cylinder.
      const angle=.68,normalX=Math.sin(angle),normalZ=Math.cos(angle);
      const plate=(U,Y,d,W,H,D,m)=>append(block,
        normalX*d+normalZ*U,Y-2.448,normalZ*d-normalX*U,W,H,D,m,0,angle);
      for(const [Y,H] of [[3.217,.648],[4.138,1.071]]){
        plate(0,Y,1.093,.216,H,.027,0x9fa9a5);
        plate(-.104,Y,1.109,.028,H-.012,.025,0x74837d);
        plate(.102,Y,1.104,.021,H-.011,.022,0xb1b9b4);
      }
      for(const Y of [2.922,3.529,3.627,4.652])
        plate(-.004,Y,1.114,.212,.034,.029,0x8a9994);
      // The annular seam is carried by the original tapered shoulder and
      // locates the connector that was already directly above it.
      append(circle,0,5.169-2.448,0,.643,.068,.643,0x778580);
      append(circle,0,5.21-2.448,0,.571,.043,.571,0x9ba8a2);
      for(let j=0;j<8;j++){
        const a=j*Math.PI/4;
        append(circle,.603*Math.sin(a),5.214-2.448,.603*Math.cos(a),.026,.029,.026,0x9ba8a2);
      }
      circle.dispose();block.dispose();
      const g=new T.BufferGeometry();
      g.setAttribute('position',new T.Float32BufferAttribute(P,3));g.setAttribute('normal',new T.Float32BufferAttribute(N,3));
      g.setAttribute('color',new T.Float32BufferAttribute(C,3));g.setIndex(I);g.computeBoundingBox();
      g.name='A3 west / closed service housing cover';return g;
    };
    const cover=serviceCover();
    return (x,z,j)=>{
      api.shape(shell,x,2.726,z,1.106,4.254,1.106,j?satinFinish:dark);
      api.shape(head,x,5.023,z,1.106,.386,1.106,satinFinish);
      api.shape(cover,x,2.448,z,1,1,1,satinFinish);
    };
  }

  function p1GlassMicrofinish(){
    if(p1Glassgrain)return p1Glassgrain;
    const size=128,pixels=new Uint8Array(size*size*4);
    for(let y=0;y<size;y++)for(let x=0;x<size;x++){
      const u=(x+.5)/size,v=(y+.5)/size,i=(x+y*size)*4;
      const edge=Math.min(.931*Math.min(u,1-u),1.436*Math.min(v,1-v));
      const haze=Math.exp(-edge/.040);
      const wash=Math.sin(u*10.2+v*7.7)*Math.sin(v*16.9-u*2.1);
      const fine=Math.sin((x+2*y)*2.12)*Math.sin((3*x-y)*1.67);
      const value=Math.round(Math.min(255,205+11*wash+3*fine+34*haze));
      pixels.set([value,value,value,255],i);
    }
    p1Glassgrain=new T.DataTexture(pixels,size,size,T.RGBAFormat);
    p1Glassgrain.name='A3 P1 / broad clear glass with frosted gasket edge';
    p1Glassgrain.generateMipmaps=true;p1Glassgrain.minFilter=T.LinearMipmapLinearFilter;
    p1Glassgrain.magFilter=T.LinearFilter;p1Glassgrain.anisotropy=4;
    p1Glassgrain.needsUpdate=true;
    return p1Glassgrain;
  }

  function a3P1InspectionGlass(){
    // Closed, dark laminated glazing. Keep the metal-side silhouette and
    // collision volumes as authored; these flank panes are not sight ports.
    const size=96,pixels=new Uint8Array(size*size*4);
    for(let y=0;y<size;y++)for(let x=0;x<size;x++){
      const u=x/(size-1),v=y/(size-1),i=(x+y*size)*4;
      const wash=Math.sin(u*10.2+v*7.7)*Math.sin(v*16.9-u*2.1);
      const fine=Math.sin((x+2*y)*2.12)*Math.sin((3*x-y)*1.67);
      const lower=Math.max(0,1-v*4)**2;
      const value=Math.round(205+14*wash+4*fine+12*lower);
      pixels.set([value,value,value,255],i);
    }
    const roughnessMap=new T.DataTexture(pixels,size,size,T.RGBAFormat);
    roughnessMap.name='A3 P1 / soft cleaning grain';roughnessMap.generateMipmaps=true;
    roughnessMap.minFilter=T.LinearMipmapLinearFilter;
    roughnessMap.magFilter=T.LinearFilter;roughnessMap.needsUpdate=true;
    const finish=new T.MeshPhysicalMaterial({color:'#344951',roughness:.48,metalness:.02,
      roughnessMap,envMapIntensity:1.03,clearcoat:.35,clearcoatRoughness:.26});
    finish.name='A3 P1 / opaque laminated inspection glazing';
    return finish;
  }

  // East P1 only: a closed sheet-metal plenum under the existing EF-01.
  // The original four block envelopes still own walk/camera collision.
  // No motor control, live air reading, opening, or additional lamp.
  function p1PressedPlenum(){
    const shells=[
      [3.114,4.2445,2.6565,'#b3bcb6'],
      [3.546,4.2445,2.6565,'#a9b4ae'],
      [3.589,4.227,2.639,'#7f8d87'],
      [3.620,4.211,2.625,'#8b9892'],
      [3.701,4.174,2.565,'#9aa7a1'],
      [3.727,4.174,2.565,'#b9c2bc'],
      [3.753,4.196,2.5935,'#b1bcb7'],
      [4.091,4.196,2.5935,'#aebbb5'],
      [4.143,3.834,2.3415,'#a1afa9'],
      [4.245,3.834,2.3415,'#bbc4be'],
      [4.537,3.4515,2.068,'#aab7b0'],
      [4.756,3.4515,2.068,'#bfc8c1'],
    ];
    const xyz=[],rgb=[],idx=[],pigment=new T.Color();
    const oct=([y,w,d])=>{
      const c=.046;
      return [[-w+c,y,d],[w-c,y,d],[w,y,d-c],[w,y,-d+c],
        [w-c,y,-d],[-w+c,y,-d],[-w,y,-d+c],[-w,y,d-c]];
    };
    const loops=shells.map(oct);
    function face(a,b,c,d,tint,gain=1){
      const i=xyz.length/3;
      xyz.push(...a,...b,...c);
      if(d)xyz.push(...d);
      pigment.set(tint).multiplyScalar(gain);
      for(let k=0;k<(d?4:3);k++)rgb.push(pigment.r,pigment.g,pigment.b);
      idx.push(i,i+1,i+2);
      if(d)idx.push(i,i+2,i+3);
    }
    for(let j=1;j<loops.length;j++)for(let i=0;i<8;i++){
      const k=(i+1)%8;
      face(loops[j-1][i],loops[j-1][k],loops[j][k],loops[j][i],shells[j-1][3],i%2?1.036:1);
    }
    const top=loops.at(-1),base=loops[0];
    for(let i=0;i<8;i++){
      const k=(i+1)%8;
      face([0,4.756,0],top[i],top[k],null,'#bfc8c1');
      face([0,3.114,0],base[k],base[i],null,'#9da9a3');
    }
    const shape=new T.BufferGeometry();
    shape.name='A3 P1 / formed plenum and unchanged fan seat';
    shape.userData.doorFinishOnly=true;
    shape.setAttribute('position',new T.Float32BufferAttribute(xyz,3));
    shape.setAttribute('color',new T.Float32BufferAttribute(rgb,3));
    shape.setIndex(idx);shape.computeVertexNormals();
    const paint=new T.MeshStandardMaterial({vertexColors:true,roughness:.63,metalness:.16,envMapIntensity:.47});
    const collider=new T.MeshBasicMaterial({colorWrite:false,depthWrite:false});
    return {shape,paint,collider};
  }

  // Only the first east staging pallet. These are closed teaching props:
  // rolled seams and plugs, with no label, contents or powered interaction.
  function a3ClosedStagingDrum(){
    const section=[
      [0,.165,'#29465a'],[.259,.165,'#29465a'],[.271,.177,'#435f6c'],
      [.263,.199,'#28557a'],[.274,.223,'#416886'],
      [.263,.239,'#285477'],[.263,.829,'#32658a'],[.274,.846,'#51778c'],
      [.263,.863,'#2c5572'],[.263,1.108,'#34668c'],[.269,1.125,'#77929c'],
      [.271,1.140,'#8299a0'],[.259,1.147,'#869a9f'],[.246,1.127,'#426474'],
      [0,1.127,'#426474']
    ];
    const lip=new T.LatheGeometry(section.map(([r,y])=>new T.Vector2(r,y)),16);
    const xyz=[],nor=[],rgb=[],idx=[],tint=new T.Color();
    const append=(g,tone,x=0,y=0,z=0)=>{
      const at=xyz.length/3, p=g.attributes.position,n=g.attributes.normal;
      for(let i=0;i<p.count;i++){
        xyz.push(x+p.getX(i),y+p.getY(i),z+p.getZ(i));
        nor.push(n.getX(i),n.getY(i),n.getZ(i));
        tint.set(typeof tone==='function'?tone(i):tone);
        rgb.push(tint.r,tint.g,tint.b);
      }
      for(let i=0;i<g.index.count;i+=3){
        const a=g.index.getX(i),b=g.index.getX(i+1),c=g.index.getX(i+2);
        const vertex=k=>p.getX(k)+','+p.getY(k)+','+p.getZ(k);
        if(vertex(a)!==vertex(b)&&vertex(a)!==vertex(c)&&vertex(b)!==vertex(c))
          idx.push(at+a,at+b,at+c);
      }
      g.dispose();
    };
    append(lip,i=>section[i%section.length][2]);
    for(const [x,z,r] of [[-.118,.071,.035],[.122,-.081,.022]]){
      append(new T.CylinderGeometry(r,r,.006,8),'#344d58',x,1.130,z);
      append(new T.CylinderGeometry(r*.59,r*.67,.009,6),'#889799',x,1.137,z);
    }
    const g=new T.BufferGeometry();
    g.name='A3 / closed staging drum rolled seams';
    g.userData.doorFinishOnly=true;
    for(const [name,values] of [['position',xyz],['normal',nor],['color',rgb]])
      g.setAttribute(name,new T.Float32BufferAttribute(values,3));
    g.setIndex(idx);
    // The old opaque cylinders retain the exact walk/boom and shadow
    // envelopes. The visible skin writes depth but does not cast again.
    const paint=new T.MeshStandardMaterial({vertexColors:true,roughness:.58,metalness:.29,
      envMapIntensity:.62,transparent:true,opacity:1,depthWrite:true});
    const solid=new T.MeshStandardMaterial({colorWrite:false,depthWrite:false});
    return {g,paint,solid};
  }
  function a3AisleElbow(x,z){
    // Close the seams in the old faceted duct without changing the branch
    // axis, radius, finish or its overlap at the two existing sockets.
    if(!a3AisleElbowGeometry){
      const path=[[0,5.773],[0,6.219],[.439,6.677],[1.099,6.822],[1.224,6.822]]
        .map(([u,y])=>new T.Vector3(u,y,0));
      const N=8,stride=N+1,r=.469,xyz=[],uv=[],index=[];
      const tangent=(a,b)=>path[b].clone().sub(path[a]).normalize();
      let length=0;
      for(let i=0;i<path.length;i++){
        const left=tangent(Math.max(0,i-1),i||1),right=tangent(Math.min(i,path.length-2),Math.min(i+1,path.length-1));
        const axis=left.clone().add(right).normalize(),miter=1/axis.dot(left);
        const P=path[i];if(i)length+=P.distanceTo(path[i-1]);
        for(let j=0;j<=N;j++){
          const a=j*2*pi/N,u=r*Math.cos(a)*miter;
          xyz.push(P.x+u*axis.y,P.y-u*axis.x,r*Math.sin(a));
          uv.push(r*a,length);
          if(i&&j<N){
            const q=(i-1)*stride+j;
            index.push(q,q+stride,q+stride+1,q,q+stride+1,q+1);
          }
        }
      }
      for(const i of [0,path.length-1]){
        const c=xyz.length/3,s=i*stride;
        xyz.push(...path[i].toArray());uv.push(0,i?length:0);
        for(let j=0;j<N;j++){
          const q=(s+j)*3,n=c+1+j,next=c+1+(j+1)%N;
          xyz.push(xyz[q],xyz[q+1],xyz[q+2]);uv.push(r*Math.cos(j*2*pi/N),r*Math.sin(j*2*pi/N));
          if(i)index.push(c,next,n);else index.push(c,n,next);
        }
      }
      const g=new T.BufferGeometry();g.name='A3 aisle / continuous faceted duct elbow';
      g.setAttribute('position',new T.Float32BufferAttribute(xyz,3));
      g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
      g.setIndex(index);g.computeVertexNormals();
      const normals=g.attributes.normal,first=new T.Vector3(),last=new T.Vector3();
      for(let i=0;i<path.length;i++){
        const a=i*stride,b=a+N;
        first.fromBufferAttribute(normals,a).add(last.fromBufferAttribute(normals,b)).normalize();
        normals.setXYZ(a,first.x,first.y,first.z);normals.setXYZ(b,first.x,first.y,first.z);
      }
      a3AisleElbowGeometry=g;
    }
    api.shape(a3AisleElbowGeometry,x*side,0,z,1,1,1,'metal',0,side<0?pi:0);
  }

  var a3ConsoleBridge;
  function paint(){
    // Enclosed spray booths. Faceted plenums, sectional viewing windows,
    // duct collars, overhead carriers and an independent recovery module.
    boundary(11.619,-1.964,17.014,20.064);
    const westRecovery=side<0?a3WestRecoveryShells():null;
    const nearP1Glass=side===1?a3P1InspectionGlass():null;
    for(const [i,Z] of [4.334,-2.043,-8.435].entries()){
      const X=7.792, f=Z+2.68, hue=[teal,blue,teal][i];
      const authored=i===0,leveling=i===1;
      const sealedGlass=authored&&nearP1Glass?nearP1Glass:'glass';
      // The existing P3 dryer reads as a continuous sheet enclosure from
      // the walk side. Interpret its existing solid inserts as folded
      // metal rather than oversizing the fictional fixtures or glazing.
      const dryShell=i===2&&side===1;
      const drySheet='#acaea4',dryFold='#788178',dryJoin='#929a90';
      ao(X,Z,11.136,8.567,.79);
      let booth;
      const dryer=dryShell?dryerSection():null;
      if(authored){
        booth=addP1BoothFit(T,api.shape,X*side,Z,side,api);
        // The actual clear pane is still visible through at the same
        // opacity. Only the width of its grazing highlight changes.
        if(booth?.glaze){
          booth.glaze.roughnessMap=p1GlassMicrofinish();
          booth.glaze.roughness=.39*255/205;
        }
        p1Returns??=new T.MeshStandardMaterial({name:'A3 P1 / satin upper window return',
          color:'#7d8b8a',roughness:.56,metalness:.18,envMapIntensity:.47});
      }else if(leveling)addP2Cassettes(T,api.shape,X*side,Z,side);
      else if(dryer)dryer.skin('plinth',X,.22,Z,8.618,.44,5.379);
      else b(X,.22,Z,8.618,.44,5.379,graphite);
      if(dryer){
        dryer.skin('skirt',X,.949,Z,8.479,1.087,5.301);
        dryer.skin('door',X,2.277,Z,8.493,1.828,5.22);
      }else{
        b(X,.949,Z,8.479,1.087,5.301,ivory);
        // West P3 repeats the closed dryer, not the P1/P2 viewing wall.
        // Use the existing folded enclosure's matte finish only on its main
        // side casing. The distinct front viewing inserts remain as authored.
        const westDry=side<0&&i===2&&!doorPreview?
          new T.MeshStandardMaterial({name:'A3 west P3 / dry enclosure coating',
            color:'#a9ada3',roughness:.69,metalness:.16,envMapIntensity:.56}):'glass';
        (booth?.boxFace??b)(X,2.277,Z,8.493,1.828,5.22,westDry);
      }
      const pressed=authored&&side===1?p1PressedPlenum():null;
      if(pressed)api.shape(pressed.shape,X,0,Z,1,1,1,pressed.paint);
      const upper=(y,w,h,d,m)=>{
        b(X,y,Z,w,h,d,m);
        // Note the actual opaque P2 boxes, for the EF-01 label only.
        if(leveling&&(m==='wall'||m===satin))api.a3FanP2Cover?.(X*side,y,Z,w,h,d);
      };
      upper(3.39,8.489,.552,5.313,pressed?.collider??'wall');
      if(!authored&&!leveling)b(X,3.669,Z,8.739,.196,5.451,dryShell?dryFold:hue);
      upper(3.935,8.392,.416,5.187,pressed?.collider??satin);
      upper(4.299,7.668,.476,4.683,pressed?.collider??'wall');
      upper(4.617,6.903,.278,4.136,pressed?.collider??satin);
      (booth?.boxFace??b)(X,2.376,f-.049,2.941,3.711,.193,graphite);
      for(const t of [-1,1]){
        const xx=X+t*.689;
        if(!authored){
          b(xx,2.103,f+.063,1.337,3.177,.132,ivory);
          b(xx,2.189,f+.132,1.044,1.562,.024,ink);
        }
        b(xx,2.189,f+.157,.931,1.436,.035,booth?.glaze??'glass');
        b(xx,2.821,f+.181,.743,.027,.01,authored?p1Returns:dryShell?dryFold:'lamp');
        b(xx-t*.51,1.556,f+.227,.039,.362,.073,iron);
        for(const y of [1.039,2.581])b(xx+t*.646,y,f+.131,.055,.189,.077,zinc);
        for(const j of [-.56,.56]){
          const x=X+2.814*t+j;
          if(!authored){
            b(x,2.235,f-.046,1.017,1.702,.11,ivory);
            b(x,2.228,f+.021,.905,1.477,.063,dryShell?dryJoin:ink);
          }
          b(x,2.228,f+.059,.796,1.353,.037,dryShell?drySheet:sealedGlass);
          b(x,2.843,f+.081,.715,.022,.017,dryShell?dryFold:authored?p1Returns:'lamp');
        }
        b(X+3.504*t,.845,f,.981,.456,.095,'grill');
        if(!authored&&!leveling){
          b(X+4.163*t,2.068,f,.151,3.453,.165,dryShell?dryFold:hue);
          b(X+4.163*t,2.058,Z-2.544,.165,3.427,.158,dryShell?dryFold:hue);
        }
      }
      if(!authored&&!leveling){
        for(let j=-2;j<=2;j++){
          if(dryer)dryer.brace(X-4.261,2.246,Z+j*1.01,.122,1.918,.136);
          else b(X-4.261,2.246,Z+j*1.01,.122,1.918,.136,ivory);
        }
        for(const y of [1.454,3.086])b(X-4.273,y,Z,.128,.126,5.217,dryShell?dryFold:hue);
      }
      if(side===1&&i===0)firstPaintStationPlate(X,3.964,f);
      else if(i===0){
        // Only the east P1 door is the linked occupational-health prop.
        // Reuse the same western plate, with no duplicate model ID.
        const paper='#d2d3c9',ink='#273033';
        plaque(X,3.964,f+.038,1.28,.25,null,null,{band:hue,paintFace:(u,y,z)=>{
          label(u,y+.015,z+.022,.96,.111,'西侧示意',paper,ink);
          label(u,y-.070,z+.022,.89,.050,'喷涂室',paper,ink);
        }});
      }else plaque(X,3.964,f+.038,1.28,.25,['P1','P2','P3'][i],['喷涂室','流平室','干燥室'][i],{band:hue});
      consoleBox(X-1.796,1.414,f+.192,'PT / 0'+(i+1));
      // Seat the original cases on the opaque lower skirts. Reuse the
      // existing P3 support profile, behind the controls and below the glass.
      if(!a3ConsoleBridge){
        a3ConsoleBridge=new T.BoxGeometry();
        a3ConsoleBridge.name='A3 P3 / recessed console support';
        a3ConsoleBridge.userData.doorFinishOnly=true;
        a3ConsoleBridge.userData.a3FootingFacing=true;
      }
      api.shape(a3ConsoleBridge,(X-1.796)*side,1.267,f+.0275,.462,.391,.122,'#435053');
      // Seat the existing tower on the ordinary housing. Keep the east P1 fit.
      beacon(X-3.916,side===1&&i===0?3.799:4.139,f-.375);
      for(const x of [X-1.616,X+1.616]){
        if(i===0&&side===1&&x<X){
          // EF-01 uses the roof plenum as its base and a separate draw-off
          // into the existing trunk; never overlap the neighbouring stub.
          const z=Z+1.376;
          const {outlet}=addSprayFan(T,api.shape,x,4.755,z);
          pipe(outlet[0]-.006,outlet[1],z,16.34,6.822,z,.472,'metal');
          for(const p of [8.87,12.17,14.87]){
            c(p,6.822,z,.493,.067,zinc,0,0,half,.493,16);
            pipe(p,7.301,z,p,hall.h-.55,z,.021,iron);
          }
          continue;
        }
        c(x,4.94,Z,.876,.556,iron,0,0,0,.472,18);
        c(x,5.508,Z,.471,.59,'metal');
        for(const y of [5.23,5.731])c(x,y,Z,.503,.079,graphite);
        if(x<X&&!doorPreview)a3AisleElbow(x,Z);
        else tube(.469,'metal',[x,5.773,Z],[x,6.219,Z],[x+.439,6.677,Z],[x+1.099,6.822,Z]);
        pipe(x+1.099,6.822,Z,x<X?X+1.616:16.61,6.822,Z,.472,'metal');
      }
      for(const [j,k] of [red,amber,blue].entries()){
        const x=11.166+.182*j;
        tube(.053,k,[x,.293,f+.072],[x,4.186,f+.072],[x,4.422,f-.231],[x,4.422,Z-.312]);
        // Seat the display pipe in its opaque skirt without changing its collider.
        if(doorPreview)b(x,.285,f+.044,.124,.078,.162,'#435053');
        else api.shape(a3ConsoleBridge,x*side,.285,f+.044,.124,.078,.162,'#435053');
        for(const y of [.88,1.512,3.638])c(x,y,f+.072,.066,.068,'metal');
      }
      for(let j=0;j<2;j++){
        const x=15.358+2.502*j;
        const tint=[zinc,satin][j];
        ao(x,Z,3.412,3.48);
        for(const t of [-1,1])b(x+t*.642,.453,Z,.148,.906,.743,iron);
        if(i===0&&westRecovery){
          westRecovery(x*side,Z,j);
          c(x,5.326,Z,.534,.305,graphite);
          c(x,.732,Z,1.139,.083,teal,0,0,0,1.139,24);
        }else{
          c(x,2.726,Z,1.106,4.254,tint,0,0,0,1.106,24);
          c(x,5.023,Z,1.106,.386,'metal',0,0,0,.588,24);
          c(x,5.326,Z,.534,.305,graphite);
          for(let y=.732;y<5;y+=1.291)c(x,y,Z,1.139,.083,teal,0,0,0,1.139,24);
          c(x,2.448,Z+1.066,.368,.154,iron,half);
          c(x,2.448,Z+1.157,.278,.047,satin,half);
        }
        // Keep the original extraction-branch endpoint; drop the separate
        // recovery run below the longitudinal trunk.
        const recoveryY=5.896;
        tube(.17,blue,[x,5.42,Z],[x,5.638,Z],[x-.255,recoveryY,Z]);
        // The farther leg already spans the near one at the same radius.
        if(j===1)tube(.17,blue,[x-.255,recoveryY,Z],[14.67,recoveryY,Z],[14,6.236,Z]);
      }
      powerBox(19.26,Z+1.19);
      cart(13.514,Z+1.574,false,false,side===1&&i===0);
    }
    pipe(16.61,6.822,-11.629,16.61,6.822,7.034,.68,iron);
    if(side===1)a3HeaderReturn();
    for(const x of [3.624,6.082,9.517,11.981])guard(x,7.721);
    const drum=side===1?a3ClosedStagingDrum():null;
    for(const x of [14.633,16.119,17.655]){
      pallet(x,.012,7.18);
      const fitted=x===14.633?drum:null;
      for(const j of [-1,1]){
        const u=x+j*.31;
        c(u,.66,7.18,.277,.978,fitted?.solid??blue,0,0,0,.277,20);
        for(const y of [.223,.846,1.126])c(u,y,7.18,.285,.041,fitted?.solid??satin);
        if(fitted)api.shape(fitted.g,u,0,7.18,1,1,1,fitted.paint,0,j<0?0:pi/4);
      }
    }
  }

  // Assembly benches hung below a common supply frame. Suspended balancers
  // use a flexible hose. Finished castings move down the central rollers.
  function observedL01Tool(x,y,z){
    // One original stationary tool body: top fitting, motor shell, recessed
    // gripping sleeve, clutch shoulder. This is not a functioning control.
    // The radius is never greater than the old .066m flat cylinder; a full
    // ring of original vertices lies inside the grounded capsule slice.
    const profile=[
      [1,.48,'#677575'],[.976,.57,'#889694'],[.934,.59,'#889694'],
      [.922,.72,'#646e6c'],[.903,.78,'#777f7c'],[.836,.86,'#7f8984'],
      [.821,.88,'#a3aba1'],[.777,.89,'#8b9690'],[.771,.89,'#3b4d4b'],
      [.739,.93,'#526762'],[.703,1,'#486560'],[.664,1,'#425652'],
      [.659,.979,'#252e2d'],[.620,.969,'#303b38'],[.542,.969,'#384842'],
      [.448,.969,'#384842'],[.364,.976,'#283634'],[.331,.993,'#313c39'],
      [.315,1,'#465552'],[.304,1,'#82918a'],[.254,1,'#7f8e85'],
      [.239,.96,'#515e58'],[.181,.90,'#5e6963'],[.117,.80,'#77847e'],
      [.064,.72,'#7c8780'],[.022,.68,'#9da69c'],[0,.60,'#69756e']
    ];
    const faceted=14,stride=faceted+1,torso=profile.length*stride;
    const g=new T.CylinderGeometry(1,1,1,faceted,profile.length-1);
    // Keep its existing CylinderGeometry collision type and unnamed tag.
    g.userData.b1L01SuspendedBody=true;
    const pos=g.attributes.position, colors=new Float32Array(pos.count*3),ink=new T.Color();
    for(let i=0;i<pos.count;i++){
      const row=i<torso?Math.floor(i/stride):pos.getY(i)>0?0:profile.length-1;
      const [h,r,tone]=profile[row];
      pos.setXYZ(i,pos.getX(i)*r,h-.5,pos.getZ(i)*r);
      ink.set(tone);
      if(row>=12&&row<=16&&i<torso){
        // Alternating shallow shoulder catches break the molded sleeve's
        // symmetry without painting a button or a misleading gauge.
        const u=i%stride;
        if(u%2)ink.multiplyScalar(.86);
      }
      ink.toArray(colors,i*3);
    }
    g.setAttribute('color',new T.BufferAttribute(colors,3));
    g.computeVertexNormals();g.computeBoundingSphere();
    const material=new T.MeshStandardMaterial({vertexColors:true,roughness:.58,metalness:.19,envMapIntensity:.64});
    api.shape(g,x,y,z,.066,.331,.066,material);
  }
  function l01TransferFixture(){
    // Original stationary carrier and casting in the assembly-line scene.
    // The two bearing heights and exact outer dimensions are inherited from
    // the old boxes. No fastening, lifting, inspection or load rating claim.
    function folded(parts){
      const g=new T.BoxGeometry(),xyz=[],normal=[],rgb=[],ids=[],color=new T.Color();
      const p=g.attributes.position,n=g.attributes.normal;
      for(const [x,y,z,w,h,d,tone] of parts){
        const first=xyz.length/3;color.set(tone);
        for(let i=0;i<p.count;i++){
          xyz.push(x+w*p.getX(i),y+h*p.getY(i),z+d*p.getZ(i));
          normal.push(n.getX(i),n.getY(i),n.getZ(i));
          rgb.push(color.r,color.g,color.b);
        }
        for(const j of g.index.array)ids.push(j+first);
      }
      g.clearGroups();g.deleteAttribute('uv');
      g.setAttribute('position',new T.Float32BufferAttribute(xyz,3));
      g.setAttribute('normal',new T.Float32BufferAttribute(normal,3));
      g.setAttribute('color',new T.Float32BufferAttribute(rgb,3));
      g.setIndex(ids);g.name='BoxGeometry';
      return g;
    }
    const carrier=folded([
      // Folded perimeter side rails around the inset horizontal landing.
      [0,.224,0,.965,.247,.943,'#676c61'],
      [0,.415,0,1,.17,1,'#7e8277'],
      [-.457,-.19,0,.086,.62,1,'#666c64'],
      [.457,-.19,0,.086,.62,1,'#666c64'],
      [0,-.151,-.461,1,.311,.078,'#575e58'],
      [0,-.151,.461,1,.311,.078,'#575e58'],
      [0,-.338,-.414,.92,.324,.016,'#444c49'],
      [0,-.338,.414,.92,.324,.016,'#444c49'],
      [0,-.449,0,1,.102,1,'#74786c'],
      [0,.034,-.483,.95,.059,.034,'#96978b'],
      [0,.034,.483,.95,.059,.034,'#96978b']
    ]);
    const seat=folded([
      // Bottom seating foot, a shallow inboard web, and machined upper lands.
      [0,-.414,0,1,.172,1,'#92958a'],
      [0,-.233,0,.93,.190,.924,'#636b63'],
      [-.318,.036,0,.266,.348,.82,'#777d72'],
      [.318,.036,0,.266,.348,.82,'#777d72'],
      [-.393,.342,0,.214,.316,.965,'#a2a397'],
      [.393,.342,0,.214,.316,.965,'#a2a397'],
      [0,.199,0,.527,.302,.799,'#7e8578'],
      [0,.337,0,.514,.09,.948,'#838b80']
    ]);
    const metalBody=new T.MeshStandardMaterial({vertexColors:true,roughness:.57,metalness:.34,envMapIntensity:.59});
    const casting=new T.MeshStandardMaterial({color:'#646f68',roughness:.72,metalness:.28,envMapIntensity:.63});
    const fins=new T.MeshStandardMaterial({color:'#778078',roughness:.57,metalness:.41,envMapIntensity:.56});
    const housing=new T.MeshStandardMaterial({color:'#969d93',roughness:.51,metalness:.28,envMapIntensity:.61});
    const turned=new T.MeshStandardMaterial({color:'#aaa99d',roughness:.41,metalness:.42,envMapIntensity:.72});
    const rubberSeal=new T.MeshStandardMaterial({color:'#323d3a',roughness:.79,metalness:.06,envMapIntensity:.48});
    const shaft=new T.MeshStandardMaterial({color:'#87928b',roughness:.43,metalness:.40,envMapIntensity:.61});
    const bore=new T.MeshStandardMaterial({color:'#384441',roughness:.73,metalness:.32,envMapIntensity:.42});
    // Discrete recessed screws share one batch and seat on the outer flange
    // without going beyond the existing bolt-plane envelope.
    const seats=new T.CylinderGeometry(1,1,1,8);seats.userData.walkSupport=true;
    const screw=new T.CylinderGeometry(1,1,1,6);screw.userData.walkSupport=true;
    return {carrier,seat,metalBody,casting,fins,ends:[housing,turned,rubberSeal,shaft,bore],seats,screw,rubberSeal,turned};
  }
  function l01Superstructure(){
    // Original layout and front/back envelope. One fitted workbench, not
    // a plant-wide reskin: folded steel, a covered punched backboard, seeded
    // neutral finishes, and real hollow hook-on parts pockets. Backed punch
    // marks do not imply an opening through the existing solid assembly.
    const paint=document.createElement('canvas');paint.width=768;paint.height=512;
    const ctx=paint.getContext('2d');
    ctx.fillStyle='#737c76';ctx.fillRect(0,0,768,512);
    ctx.fillStyle='#939b91';ctx.fillRect(0,0,734,512);
    ctx.fillStyle='#7a847c';ctx.fillRect(10,12,710,488);
    for(const [u,w] of [[19,348],[376,334]]){
      ctx.fillStyle='#8a948a';ctx.fillRect(u,25,w,462);
      for(let row=0;row<18;row++)for(let column=0;column<13;column++){
        const x=u+18+column*25+(row%2===1?3:0),y=38+row*25;
        ctx.fillStyle='#535e57';ctx.fillRect(x,y,5,5);
        ctx.fillStyle='#a3aa9f';ctx.fillRect(x,y+5,5,1);
      }
    }
    // The tray edge hangs on a continuous formed metal lip, not floating
    // on top of the perforation grid; apparent bars remain inside the skin.
    for(const y of [148,182]){
      ctx.fillStyle='#748077';ctx.fillRect(10,y,711,14);
      ctx.fillStyle='#adb7ab';ctx.fillRect(10,y,711,2);
      ctx.fillStyle='#59645e';ctx.fillRect(10,y+13,711,2);
    }
    for(const [x,y] of [[14,19],[717,19],[14,492],[717,492],[370,18],[370,494]]){
      ctx.beginPath();ctx.fillStyle='#6a756d';ctx.arc(x,y,4,0,2*pi);ctx.fill();
      ctx.fillStyle='#b9c0b4';ctx.fillRect(x-2,y-1,4,1);
    }
    const map=new T.CanvasTexture(paint);map.colorSpace=T.SRGBColorSpace;map.anisotropy=2;
    const face=new T.BoxGeometry(),uv=face.attributes.uv,pos=face.attributes.position;
    const normal=face.attributes.normal;
    // Keep original BoxGeometry envelope and back face untouched spatially;
    // sides sample only the painted return instead of stretching the holes.
    for(let i=0;i<uv.count;i++)if(normal.getZ(i)>.5)uv.setX(i,uv.getX(i)*.951);
    else uv.setXY(i,.982,((pos.getY(i)+.5)*.94+.03));
    uv.needsUpdate=true;face.name='BoxGeometry';
    const rear=new T.MeshStandardMaterial({map,roughness:.67,metalness:.17,envMapIntensity:.55});
    const rail=new T.MeshStandardMaterial({color:'#6b7976',roughness:.59,metalness:.28,envMapIntensity:.68});
    const g=new T.BoxGeometry(),verts=[],normals=[],colors=[],indices=[],color=new T.Color();
    function fold(x,y,z,w,h,d,tone){
      const s=g.attributes.position,n=g.attributes.normal,start=verts.length/3;
      color.set(tone);
      for(let i=0;i<s.count;i++){
        verts.push(x+w*s.getX(i),y+h*s.getY(i),z+d*s.getZ(i));
        normals.push(n.getX(i),n.getY(i),n.getZ(i));colors.push(color.r,color.g,color.b);
      }
      for(let i=0;i<g.index.count;i++)indices.push(start+g.index.getX(i));
    }
    fold(0,0,-.454,1,1,.092,'#686f67');
    fold(0,-.453,0,1,.094,1,'#555f59');
    for(const s of [-1,1]){
      fold(s*.464,.001,-.013,.072,.998,.974,'#717c73');
      fold(s*.441,.471,-.016,.118,.058,.968,'#7a8278');
    }
    fold(0,-.326,.462,.862,.328,.076,'#67776e');
    fold(0,-.169,.453,.864,.027,.094,'#899487');
    g.clearGroups();g.deleteAttribute('uv');
    g.setAttribute('position',new T.Float32BufferAttribute(verts,3));
    g.setAttribute('normal',new T.Float32BufferAttribute(normals,3));
    g.setAttribute('color',new T.Float32BufferAttribute(colors,3));
    g.setIndex(indices);g.name='BoxGeometry';
    const pocket=new T.MeshStandardMaterial({vertexColors:true,roughness:.64,metalness:.19,envMapIntensity:.5});
    return {face,rear,rail,g,pocket};
  }
  // Two adjacent L04 teaching props on the existing rollers. Both retain
  // the original caster footprints, colour-coded line identification,
  // working marks and safe passage. Shapes distinguish visible fitting
  // states, not an asserted operation, rating or work instruction.
  function l04CarrierPair(){
    const tint=new T.Color(),point=new T.Vector3(),normal=new T.Vector3();
    const unit=new T.BoxGeometry(),stub=new T.CylinderGeometry(1,1,1,10).rotateX(half);
    const jacket=new T.CylinderGeometry(1,1,1,14).rotateX(half);
    const geometry=(parts,useBox=false)=>{
      const xyz=[],n=[],colors=[],index=[],axis=new T.Vector3(0,0,1);
      for(const [source,x,y,z,w,h,d,color,bend=0] of parts){
        const p=source.attributes.position,v=source.attributes.normal,base=xyz.length/3;
        tint.set(color);
        for(let i=0;i<p.count;i++){
          point.set(p.getX(i)*w,p.getY(i)*h,p.getZ(i)*d).applyAxisAngle(axis,bend);
          normal.set(v.getX(i)/w,v.getY(i)/h,v.getZ(i)/d).normalize().applyAxisAngle(axis,bend);
          xyz.push(x+point.x,y+point.y,z+point.z);n.push(normal.x,normal.y,normal.z);
          colors.push(tint.r,tint.g,tint.b);
        }
        for(const j of source.index.array)index.push(base+j);
      }
      const g=useBox?new T.BoxGeometry():new T.BufferGeometry();
      if(useBox){g.clearGroups();g.deleteAttribute('uv');g.name='BoxGeometry';
        // Exact old conservative holder envelope, despite the inset faces.
        g.boundingBox=new T.Box3(new T.Vector3(-.5,-.5,-.5),new T.Vector3(.5,.5,.5));
      }
      else{
        // Supplemental cast fins, bosses and armoured straps are entirely
        // inside the existing low carrier footprint. No separate blockers.
        g.name='B1 L04 / cast shell ribs and fitting details';g.userData.walkSupport=true;
      }
      g.setAttribute('position',new T.Float32BufferAttribute(xyz,3));
      g.setAttribute('normal',new T.Float32BufferAttribute(n,3));
      g.setAttribute('color',new T.Float32BufferAttribute(colors,3));g.setIndex(index);
      return g;
    };
    const F=(...q)=>[unit,...q];
    const shell=new T.MeshStandardMaterial({vertexColors:true,roughness:.62,metalness:.26,envMapIntensity:.55});
    const kits=[];
    for(const finished of [false,true]){
      const foot=finished?'#5c7068':'#68736e',body=finished?'#778a81':'#9a9d90';
      const carrier=geometry([
        F(0,-.443,0,1,.114,1,body),
        F(0,.428,0,.980,.144,1,body),
        F(-.439,.033,0,.122,.755,.998,foot),
        F(.439,.033,0,.122,.755,.998,foot),
        F(0,-.125,-.448,.744,.390,.104,'#3f4b49'),
        F(0,-.125,.448,.744,.390,.104,'#3f4b49'),
        F(0,.167,-.435,.744,.227,.064,foot),
        F(0,.167,.435,.744,.227,.064,foot),
        F(0,-.393,-.204,.781,.163,.095,'#535d56'),
        F(0,-.393,.204,.781,.163,.095,'#535d56')
      ],true);
      const parts=[
        F(0,-.406,0,1,.188,1,body),F(0,-.226,0,.91,.245,.89,foot),
        F(0,-.044,0,.477,.192,.904,'#636e68')
      ];
      for(const t of [-1,1]){
        parts.push(F(t*.385,.174,0,.228,.651,.943,body),
                   F(t*.363,.019,0,.285,.308,.844,foot),
                   F(t*.422,.277,0,.125,.44,.847,'#84918b'));
      }
      const seat=geometry(parts,true),detail=[];
      // A closed cast jacket covers most of the old transverse silhouette.
      // Keep two actual shoulders at the jacket ends, not a grid texture.
      // Axial fins are cast into this shape, entirely on the original carrier.
      detail.push([jacket,0,1.282,0,.337,.337,finished?.800:.841,
        finished?'#626e67':'#7a8178']);
      for(const z of [-.411,.412])
        detail.push([jacket,0,1.282,z,.345,.345,.041,finished?'#6e7d72':'#8b9487']);
      const rows=finished?10:6;
      for(let j=0;j<rows;j++){
        const a=.12+j*(Math.PI-.24)/(rows-1),r=.340;
        const wide=finished?.023:.038,long=finished?.724:.681-.029*(j%2);
        detail.push(F(r*Math.cos(a),1.282+r*Math.sin(a),-.012,wide,.044,long,
          finished?'#748777':'#969f92',a-half));
      }
      for(const t of [-1,1]){
        detail.push(F(.238*t,1.341,0,.147,.075,.746,foot,t*.33),
          F(.203*t,1.137,0,.144,.158,.610,foot,-t*.38));
      }
      // Raised pads on the original end face surround the central collar.
      // All of these lie inside x +/- .56 and the old axial carrier.
      const count=finished?8:6;
      for(let j=0;j<count;j++){
        const a=(j+.38)*pi*2/count,r=finished?.272:.276,x=r*Math.cos(a),Y=1.282+r*Math.sin(a);
        detail.push([stub,x,Y,.547,.043,.043,.032,foot],
          [stub,x,Y,.565,.024,.024,.018,finished?'#9fa59d':'#59665f']);
      }
      if(finished){
        // One low shell seam and compact protective blank on the set case.
        detail.push(F(.014,1.572,-.104,.181,.084,.348,'#71847b'),
          F(.014,1.617,-.104,.190,.019,.357,'#84968b'));
      }else{
        // The prepared carrier presents a twin saddle before the end cap.
        detail.push(F(0,1.59,-.26,.113,.045,.097,'#59655f'),
          F(0,1.59,.233,.113,.045,.097,'#59655f'));
      }
      kits.push({carrier,seat,detail:geometry(detail),
        casting:finished?'#5b6a64':'#6c736b',fins:finished?'#616e67':'#798077',
        ends:finished?['#88968c','#aab1a7','#424e4b','#929e96','#323e38']:
          ['#979f91','#858e7d','#303e38','#8a9183','#43514a']});
    }
    unit.dispose();stub.dispose();jacket.dispose();
    return {kits,shell};
  }

  function b1SuspendedTerminalBank(){
    // Teaching-scene terminal casings and their attachment to the existing
    // 2.9725 m lower cross-member. Static screens, no live process readings.
    // Everything below is above the current standing collision head band.
    const box=new T.BoxGeometry(),steel=new T.Color();
    const structural=[],faces=[];
    const body=new T.MeshStandardMaterial({vertexColors:true,roughness:.58,metalness:.23,envMapIntensity:.52});
    const screen=new T.MeshStandardMaterial({vertexColors:true,roughness:.38,metalness:.14,envMapIntensity:.53});
    const attach='#5f6969',rail='#636b69',wall='#384241',joint='#222e31';
    function geometry(spec,name){
      const pts=[],nor=[],rgb=[],ids=[],pp=box.attributes.position,nn=box.attributes.normal;
      for(const [x,y,z,w,h,d,m,a=0] of spec){
        const k=pts.length/3,C=Math.cos(a),S=Math.sin(a);steel.set(m);
        for(let i=0;i<pp.count;i++){
          const u=pp.getX(i)*w,v=pp.getY(i)*h,nu=nn.getX(i),nv=nn.getY(i);
          pts.push(x+u*C-v*S,y+u*S+v*C,z+pp.getZ(i)*d);
          nor.push(nu*C-nv*S,nu*S+nv*C,nn.getZ(i));
          rgb.push(steel.r,steel.g,steel.b);
        }
        for(let i=0;i<box.index.count;i++)ids.push(k+box.index.getX(i));
      }
      const g=new T.BufferGeometry();g.name='B1 suspension / '+name;
      g.setIndex(ids);
      for(const [a,vals] of [['position',pts],['normal',nor],['color',rgb]])
        g.setAttribute(a,new T.Float32BufferAttribute(vals,3));
      return g;
    }
    function terminal(kind,side,X,Y,Z){
      const sz=kind===1?.88:1.00;
      const E=[];
      const S=(x,y,z,w,h,d,c,a=0)=>E.push([x*side,y,z,w,h,d,c,a*side]);
      // Rear pressed case, folded return, surrounding flange and seal.
      S(0,0,-.018,1.142,.589,.071,wall);
      S(0,0,.016,1.110,.567,.061,'#576261');
      S(0,.007,.047,1.067,.526,.025,'#354548');
      S(0,.008,.059,.999*sz,.469,.010,joint);
      // A pair of upper jamb folds and a narrow lower cover continue around.
      for(const d of [-1,1]){
        S(d*.543,.001,.047,.048,.533,.032,'#61696a');
        S(d*.388,-.005,-.063,.152,.368,.028,'#454f4f');
        for(const y of [-.236,.233])S(d*.494,y,.065,.024,.023,.009,attach);
      }
      S(0,-.249,.057,1.037,.051,.032,'#596364');
      S(0,-.246,.075,.602,.020,.007,rail);
      const clampX=kind===1?.310:.346;
      // Two stiff posts and a real horizontal spreader/returned arms; the
      // touch-up stops exactly inside the original cross-beam cross section.
      for(const d of [-1,1]){
        S(d*clampX,.522,-.062,.068,.411,.066,rail);
        S(d*clampX,.724,-.070,.141,.026,.094,attach);
        S(d*clampX,.711,-.072,.119,.029,.084,'#484d4b');
        S(d*clampX,.326,-.057,.084,.071,.139,attach);
        S(d*clampX,.242,-.055,.086,.185,.073,rail);
        S(d*clampX,.207,-.080,.108,.062,.032,'#77807d');
      }
      S(0,.463,-.078,clampX*2+.052,.048,.053,'#4d5b5a');
      // Protected rear connector and folded raceway: end is hidden in
      // the original upper bar, and no new wire crosses the operator's path.
      const gland=kind===1?-.224:.224;
      S(gland,-.148,-.073,.209,.155,.044,'#626967');
      S(gland,.007,-.093,.043,.265,.036,'#2a3335');
      S(gland,.225,-.093,.047,.175,.035,'#2a3335');
      S(gland,.440,-.093,.047,.294,.033,'#2a3335');
      S(gland,.663,-.093,.044,.149,.034,'#2a3335');
      for(const y of [.055,.312,.583])S(gland,y,-.102,.068,.025,.024,'#596360');
      S(gland,-.056,-.100,.074,.046,.038,'#333d3c');
      // Different inert pane layouts contain no dates, measured values,
      // process steps, success lights, labels or controls. Mesh art only.
      const P=[];
      const F=(x,y,w,h,c)=>P.push([x*side,y,.070,w,h,.005,c]);
      P.push([0,.013,.066,.956*sz,.420,.009,
        kind===1?'#283d40':kind===2?'#26383f':'#273b42']);
      if(kind===1){
        F(-.183,.101,.333,.183,'#364c4d');
        F(.225,.015,.218,.240,'#34434a');
        for(const y of [-.078,-.126,.108]) F(.215,y,.141,.008,'#697b79');
        F(-.193,-.070,.295,.008,'#667976');
        F(-.209,-.132,.260,.009,'#526967');
      }else{
        F(.002,.171,.839,.027,'#465c5f');
        F(-.037,.016,.593,.161,kind===2?'#314a50':'#32474e');
        F(.357,.013,.145,.172,'#374a50');
        for(const y of [-.030,-.050,.053]) F(.356,y,.091,.007,'#647a7a');
        F(-.145,-.113,.378,.008,'#657774');
        F(-.200,-.147,.261,.008,'#516564');
        F(-.237,.028,.168,.008,'#6b7f7c');
        F(-.177,-.028,.291,.008,'#566e6d');
      }
      const place=([x,y,z,...box])=>[X+x,Y+y,Z+z,...box];
      structural.push(...E.map(place));faces.push(...P.map(place));
      hmiFace('terminal',X,Y+.013,Z+.0755,.956*sz,.420);
    }
    return {terminal,finish:()=>{
      api.shape(geometry(structural,'folded racks'),0,0,0,1,1,1,body);
      api.shape(geometry(faces,'idle panes'),0,0,0,1,1,1,screen);
      box.dispose();
    }};
  }

  function l01RollerCaution(x,y,z){
    // A short teaching label for the existing B1 line-pinch annotation.
    // It is ink on the fixed terminal beam; not a measurement, compliance
    // mark, added procedure, or collision part. No label elsewhere changes.
    if(typeof document==='undefined')return;
    const sheet=document.createElement('canvas');sheet.width=384;sheet.height=112;
    const g=sheet.getContext('2d');if(!g)return;
    g.fillStyle='#45433a';g.fillRect(0,0,384,112);
    g.fillStyle='#d5b774';g.fillRect(3,3,378,106);
    g.strokeStyle='#66542b';g.lineWidth=1.4;g.strokeRect(12,11,360,90);
    g.fillStyle='#27261e';g.font='650 70px SourceHanUI,"PingFang SC","Microsoft YaHei",sans-serif';
    g.textAlign='center';g.textBaseline='alphabetic';
    const text='当心夹挤',metrics=g.measureText(text);
    g.fillText(text,192,56+(metrics.actualBoundingBoxAscent-metrics.actualBoundingBoxDescent)*.5);
    // The small dull dots are printed fixing heads, not separate meshes.
    g.fillStyle='#806c3f';
    for(const u of [19,365]){g.beginPath();g.arc(u,56,2,0,2*pi);g.fill();}
    const map=new T.CanvasTexture(sheet);map.colorSpace=T.SRGBColorSpace;map.anisotropy=4;
    const face=new T.PlaneGeometry();face.name='B1 L01 fixed roller beam teaching label';
    face.userData.walkSupport=true;
    const finish=new T.MeshStandardMaterial({map,roughness:.74,metalness:.022,envMapIntensity:.40});
    finish.name='B1 L01 roller caution • matte printed face';
    api.shape(face,x,y,z,.392,.121,1,finish);
  }

  var legacyB1Foot;
  function legacyB1BenchPad(x,z){
    if(!legacyB1Foot){
      // Fill the measured 23 mm gap below the existing square tube. Same
      // horizontal envelope, with a small chamfer and 1 mm of sleeve overlap.
      const a=.0335,b=.0295,section=new T.Shape();
      const corners=[[-b,-a],[b,-a],[a,-b],[a,b],[b,a],[-b,a],[-a,b],[-a,-b]];
      corners.forEach(([X,Y],i)=>i?section.lineTo(X,Y):section.moveTo(X,Y));section.closePath();
      legacyB1Foot=new T.ExtrudeGeometry(section,{depth:.024,steps:1,bevelEnabled:false});
      legacyB1Foot.rotateX(-half);
      legacyB1Foot.name='B1 legacy workbench / supported floor pad';
      legacyB1Foot.userData.walkSupport=true;
    }
    // Render-only near the original floor. The authored L01 frame and pads
    // and all pre-existing support and collision geometry stay unchanged.
    api.shape(legacyB1Foot,x*side,0,z,1,1,1,rubber);
  }
  // Fallback drive units use the original cylinders and seating. Share
  // one material per manufacturing finish rather than texturing individual
  // stations. The specifically authored L01 and L04 units remain untouched.
  function b1RepeatDriveFinish(){
    const m=(name,color,roughness,metalness,envMapIntensity)=>new T.MeshStandardMaterial({
      name:'B1 repeat assembly / '+name,color,roughness,metalness,envMapIntensity
    });
    const casting=m('sand-cast housing','#64706b',.74,.23,.52);
    const fins=m('satin cooling ribs','#87918b',.57,.38,.56);
    const collar=m('cast bearing collar','#929d94',.59,.31,.53);
    const turned=m('turned steel lands','#a5ada6',.38,.63,.67);
    const seal=m('dry elastomer seal','#27312f',.86,0,.29);
    const bore=m('recessed uncoated bore','#36403c',.70,.28,.42);
    return {casting,fins,ends:[collar,turned,seal,turned,bore]};
  }
  // One stationary L01 casting only. Cast fins run along the existing
  // bore axis, seat in its barrel, and never extend past the old ring crest.
  function l01AxialFins(x,z,finish){
    const xyz=[],rgb=[],ids=[],tone=new T.Color();
    function face(a,b,c,d,color){
      const i=xyz.length/3;xyz.push(...a,...b,...c);
      if(d)xyz.push(...d);
      tone.set(color);
      for(let k=0;k<(d?4:3);k++)rgb.push(tone.r,tone.g,tone.b);
      ids.push(i,i+1,i+2);if(d)ids.push(i,i+2,i+3);
    }
    const bands=[[-.405,.314],[-.352,.3319],[.337,.3319],[.405,.314]];
    for(let j=0;j<12;j++){
      const a=(j-5.5)*pi/8,Nx=Math.sin(a),Ny=Math.cos(a);
      const section=([z,tip])=>[
        [-.016,.290],[.016,.290],[.010,tip],[-.010,tip]
      ].map(([w,r])=>[Nx*r+Ny*w,Ny*r-Nx*w,z]);
      const loops=bands.map(section);
      for(let i=1;i<loops.length;i++)for(let k=0;k<4;k++){
        const j=(k+1)%4;
        face(loops[i-1][k],loops[i-1][j],loops[i][j],loops[i][k],
          ['#545f58','#68766e','#849087','#66736b'][k]);
      }
      const a0=loops[0],a1=loops.at(-1);
      face(a0[3],a0[2],a0[1],a0[0],'#68776e');
      face(a1[0],a1[1],a1[2],a1[3],'#7e8b83');
    }
    const g=new T.BufferGeometry();
    g.name='B1 L01 / axial cast cooling fins';
    g.userData.doorFinishOnly=true;
    g.setAttribute('position',new T.Float32BufferAttribute(xyz,3));
    g.setAttribute('color',new T.Float32BufferAttribute(rgb,3));
    g.setIndex(ids);g.computeVertexNormals();
    finish.color.set(0xffffff);finish.vertexColors=true;
    finish.roughness=.68;finish.metalness=.30;
    api.shape(g,x,1.282,z,1,1,1,finish);
  }

  // The other B1 lines retain their original screens. Two slim rear straps
  // meet the existing cross rail, rather than leaving the housing floating.
  function b1RepeatTerminalMount(x,z){
    if(!repeatTerminalMount){
      const g=new T.BoxGeometry();
      g.name='B1 / existing terminal rear mounting straps';
      g.userData.doorFinishOnly=true;
      const m=new T.MeshStandardMaterial({color:'#586363',roughness:.59,metalness:.18,
        envMapIntensity:.51,transparent:true,opacity:1,depthWrite:true});
      repeatTerminalMount={g,m};
    }
    // 2.525–2.997 m: the lower and upper ends overlap the existing
    // enclosure rear and the bottom cross member, respectively.
    const {g,m}=repeatTerminalMount;
    for(const sideOffset of [-.332,.332])
      api.shape(g,x+sideOffset,2.761,z-.049,.064,.472,.044,m);
  }

  function assembly() {
    nearB1Bank??=b1SuspendedTerminalBank();
    const l04=side<0?l04CarrierPair():null;
    for(let k=0;k<3;k++){
      const X=4.539+k*7.6;
      boundary(X+1.797,-1.707,6.177,19.042);
      conveyor(X,-10.673,7.717,1.524,.803,true);
      if(k===0&&side===1)l01RollerCaution(X,.803-.112,7.719);
      for(const t of [-1,1]){
        b(X+t*1.033,3.065,-1.438,.114,.149,18.274,blue);
        b(X+t*1.033,2.996,-1.438,.143,.048,18.274,amber);
      }
      for(let i=0;i<6;i++){
        const Z=6.311-i*3.042;
        const tint=[blue,teal,graphite][(i+k)%3];
        for(const t of [-1,1]){
          b(X+t*1.033,1.489,Z-1.299,.094,2.978,.094,iron);
          b(X+t*1.033,.065,Z-1.299,.271,.13,.267,graphite);
          b(X+t*1.033,1.703,Z-1.299,.121,.224,.118,amber);
          b(X+t*.974,2.695,Z,.187,.095,2.284,satin);
          b(X+t*.974,2.643,Z,.148,.029,2.193,'lamp');
          for(const s of [-1,1])pipe(X+t*.974,2.714,Z+s*.778,X+t*1.02,3.011,Z+s*.778,.022,zinc);
        }
        b(X,3.025,Z-1.299,2.231,.105,.115,iron);
        b(X,3.013,Z+.364,2.071,.106,.099,iron);
        if(k===0){
          nearB1Bank.terminal(i%3,side,X*side,2.251,Z-1.211);
        }else{
          b(X,2.251,Z-1.211,1.142,.589,.107,graphite);
          b(X,2.251,Z-1.144,1.039,.481,.04,'glass');
          for(let j=0;j<3;j++)b(X-.189+j*.11,2.401-j*.123,Z-1.118,.525-j*.082,.031,.013,j===0?'cyan':satin);
          hmiFace('terminal',X*side,2.251,Z-1.109,1.039,.481);
          b1RepeatTerminalMount(X*side,Z-1.211);
        }
        const bx=X+.58,bz=Z+.364;
        const authored=side===1&&k===0&&i===0;
        let cableTop=2.733;
        if(authored){
          // L01 aisle-side station: replace the generic balancer in place.
          // Keep the existing suspended tool, hose and inspection point.
          cableTop=addBenchBalancer(T,api.shape,bx,2.960,bz);
        }else{
          c(bx,2.833,bz,.18,.131,amber,half);
          c(bx,2.833,bz,.092,.154,rubber,half);
        }
        pipe(bx,cableTop,bz,bx,1.948,bz,authored ? .0114 : .012,rubber);
        if(authored)observedL01Tool(X+.58,1.802,Z+.364);
        else c(X+.58,1.802,Z+.364,.066,.331,teal);
        c(X+.58,1.549,Z+.364,.027,.187,'metal');
        cable([X+.78,2.943,Z+.42],[X+1.314,1.843,Z+.562],[X+.877,1.589,Z+.752],[X+.58,1.81,Z+.364],.018,rubber);
        // Cast housings with stepped bearing seats and cooling fins.
        const transfer=authored?l01TransferFixture():null;
        const staging=l04&&k===0&&i<2?l04.kits[i]:null;
        if(transfer){
          api.shape(transfer.carrier,X,.936,Z,1.121,.143,1.524,transfer.metalBody);
          api.shape(transfer.seat,X,1.056,Z,.773,.137,1.158,transfer.metalBody);
        }else if(staging){
          api.shape(staging.carrier,X*side,.936,Z,1.121,.143,1.524,l04.shell);
          api.shape(staging.seat,X*side,1.056,Z,.773,.137,1.158,l04.shell);
          api.shape(staging.detail,X*side,0,Z,1,1,1,l04.shell);
        }else{
          b(X,.936,Z,1.121,.143,1.524,tint);
          b(X,1.056,Z,.773,.137,1.158,zinc);
        }
        const drive=transfer??staging??(repeatB1Drive??=b1RepeatDriveFinish());
        c(X,1.282,Z,.304,.932,drive.casting,half);
        // Keep all seven old solid rings in their original camera/headroom
        // envelopes, without writing their color/depth or casting shadows.
        const ringHull=transfer?new T.MeshBasicMaterial({colorWrite:false,depthWrite:false}):null;
        for(let j=-3;j<=3;j++)c(X,1.282,Z+j*.13,.341,.042,ringHull??drive.fins,half);
        if(transfer)l01AxialFins(X,Z,drive.fins);
        const ringFinish=drive.ends;
        for(const [j,r] of [.308,.263,.181,.12,.066].entries())c(X,1.282,Z+.494+j*.046,r,.096,ringFinish[j],half);
        if(transfer)for(let i=0;i<8;i++){
          const a=(i+.5)*pi/4,u=X+.281*Math.cos(a),v=1.282+.281*Math.sin(a);
          api.shape(transfer.seats,u,v,Z+.542,.016,.006,.016,transfer.rubberSeal,half);
          api.shape(transfer.screw,u,v,Z+.545,.010,.006,.010,transfer.turned,half);
        }
        const wx=X+2.599;
        ao(wx,Z,3.384,2.996,.53);
        if(authored)addL01Workbench(T,api.shape,wx,Z);
        else{
          for(const s of [-1,1])for(const t of [-1,1]){
            const lx=wx+s*.814,lz=Z+t*.599;
            b(lx,.527,lz,.067,1.008,.067,iron);
            legacyB1BenchPad(lx,lz);
          }
          b(wx,1.011,Z,1.834,.092,1.385,wood);
        }
        const fitted=authored?l01Superstructure():null;
        if(fitted)api.shape(fitted.face,wx,1.601,Z-.659,1.834,1.127,.099,fitted.rear);
        else b(wx,1.601,Z-.659,1.834,1.127,.099,'grill');
        b(wx,2.139,Z-.501,1.931,.134,.524,fitted?fitted.rail:blue);
        b(wx,2.062,Z-.426,1.774,.036,.221,'lamp');
        const frontL02=side===1&&k===1&&i===0;
        const trays=authored?(l01Trays??=l01PickupTrays()):frontL02?(l02Trays??=l01PickupTrays(true)):null;
        if(trays)api.shape(trays.geometry,wx,1.064,Z-.277,1,1,1,trays.molded);
        for(let j=0;j<4;j++){
          bin(wx-.64+j*.413,1.064,Z-.277,.385,.451,.199,(fitted?
            ['#566866','#59666e','#78655a','#958263']:[teal,blue,red,amber])[j],trays?.hull);
          if(fitted)api.shape(fitted.g,wx-.642+j*.417,1.787,Z-.59,.24,.242,.106,fitted.pocket);
          else b(wx-.642+j*.417,1.787,Z-.59,.24,.242,.106,[satin,blue,teal,graphite][j]);
        }
        if(i===0){
          b(X,2.943,Z+.495,1.576,.413,.166,blue);
          plaque(X,2.943,Z+.58,.82,.197,'L0'+(1+k+(side<0?3:0)),'总装线',{band:'#3f5966'});
          consoleBox(X+.998,1.542,Z+.849,'LINE  CONTROL');
          beacon(X+.998,1.929,Z+.86);
          b(X+.998,.786,Z+.843,.105,1.55,.116,iron);
        }
        if(i%2===0){
          // The L01 cart parks beside the bench behind the hatched floor
          // edge, leaving the middle of the worktop approachable.
          if(authored)cart(wx+1.50,Z+.719,false);
          else cart(wx,Z+1.069,false);
        }
      }
      guard(X-.999,7.595);
      guard(X+1.173,7.595);
      powerBox(X+4.678,5.24);
      if(side<0&&k===2&&api.withB1DoorRearCabinet)
        api.withB1DoorRearCabinet(()=>powerBox(X+4.678,-7.64));
      else powerBox(X+4.678,-7.64);
    }
  }

  function firstB2RimSurface(){
    // Pressed dish around the already modeled inboard/outboard hub. Keep
    // both outer 14-sided polar rings, axial depth and centre bit-exact to
    // the prior CylinderGeometry collision. Do not create a new wheel.
    const segments=14;
    const seq=[
      [ .0,-.50,'#606b6d'],[.59,-.50,'#647073'],[.739,-.50,'#657276'],
      [.766,-.494,'#728082'],[.785,-.458,'#677578'],[.814,-.385,'#647376'],
      [.863,-.337,'#68777b'],[.919,-.393,'#859492'],[.956,-.466,'#9aa5a0'],
      [.978,-.492,'#899691'],[.99,-.5,'#7a8784'],[1,-.5,'#6a7674'],
      [1,.5,'#6a7674'],[.99,.5,'#7a8784'],[.978,.492,'#899691'],
      [.956,.466,'#9aa5a0'],[.919,.393,'#859492'],[.863,.337,'#68777b'],
      [.814,.385,'#647376'],[.785,.458,'#677578'],[.766,.494,'#728082'],
      [.739,.50,'#657276'],[.59,.50,'#647073'],[.0,.50,'#606b6d']
    ];
    const out=[],rgb=[],face=[],color=new T.Color();
    for(const [rad,ac,col] of seq){
      color.set(col);
      for(let j=0;j<=segments;j++){
        const a=j/segments*pi*2;
        out.push(rad*Math.sin(a),ac,rad*Math.cos(a));
        rgb.push(color.r,color.g,color.b);
      }
    }
    for(let k=0;k<seq.length-1;k++)for(let j=0;j<segments;j++){
      const q=k*(segments+1)+j, n=q+segments+1;
      face.push(q,q+1,n,q+1,n+1,n);
    }
    const g=new T.CylinderGeometry(1,1,1,segments);
    // Constructor groups describe its stock triangles, not this dish.
    g.clearGroups();g.setIndex(face);
    g.setAttribute('position',new T.Float32BufferAttribute(out,3));
    g.deleteAttribute('uv');g.deleteAttribute('normal');
    g.setAttribute('color',new T.Float32BufferAttribute(rgb,3));
    g.computeVertexNormals();g.computeBoundingSphere();
    g.userData.b2FirstPressedRim=true;
    const m=new T.MeshStandardMaterial({vertexColors:true,roughness:.49,metalness:.42,envMapIntensity:.61});
    // The visible washer bridges the existing cap/bolt gap, inside the
    // established wheel and fastener volume.
    const pad=new T.CylinderGeometry(1,1,1,10);
    pad.userData.walkSupport=true;
    pad.userData.b2RimSeats=true;
    const zInc=new T.MeshStandardMaterial({color:'#687573',roughness:.58,metalness:.37,envMapIntensity:.48});
    return [g,m,pad,zInc];
  }
  // Static forged forks. The same steel finish extends across the original
  // shaft and separately modelled pitched tip: the fork shape and toe angle
  // are not supplied or reinterpreted by the shader.
  function b2ForgedForkFinish(){
    const fork=new T.MeshStandardMaterial({name:'FL–02 / satin forged forks',
      color:'#6f7b7a',roughness:.63,metalness:.51,envMapIntensity:.63});
    fork.customProgramCacheKey=()=> 'fl02-forged-fork-load-polish-v1';
    fork.onBeforeCompile=shader=>{
      const varying='varying vec4 vForkWear;\n';
      shader.vertexShader=varying+shader.vertexShader.replace('#include <begin_vertex>',`
        #include <begin_vertex>
        vec4 forkP=vec4(transformed,1.);
        #ifdef USE_INSTANCING
          forkP=instanceMatrix*forkP;
        #endif
        vForkWear=vec4(position.x,normal.y,forkP.z,forkP.x);
      `);
      shader.fragmentShader=varying+shader.fragmentShader.replace('#include <color_fragment>',`
        #include <color_fragment>
        // Abrasion only on the upward load surface, not the sides or tip
        // face. The track runs into the existing shoe in the same room frame.
        float forkFacing=smoothstep(.33,.84,vForkWear.y);
        float forkLateral=abs(vForkWear.x+.017*sin(vForkWear.z*7.16+vForkWear.w*2.13));
        float forkTrack=1.-smoothstep(.214,.408,forkLateral);
        float forkContact=forkFacing*forkTrack*smoothstep(6.53,6.99,vForkWear.z);
        diffuseColor.rgb*=1.+.153*forkContact;
      `).replace('#include <roughnessmap_fragment>',`
        #include <roughnessmap_fragment>
        roughnessFactor-=.158*forkContact;
      `);
    };
    return fork;
  }
  function b2FirstCarriage(){
    // Preserve the two upright/straight fork collider templates at their exact
    // instance transforms. The forged silhouettes keep unit BoxGeometry
    // extents so the indoor solver still bakes the same oriented box.
    function profile(outline,depth=1){
      const path=new T.Shape(outline.map(([z,y])=>new T.Vector2(z,y)));
      return new T.ExtrudeGeometry(path,{depth,steps:1,bevelEnabled:false})
        .translate(0,0,-depth/2).rotateY(-Math.PI/2);
    }
    function forged(outline){
      const raw=profile(outline),box=new T.BoxGeometry();
      box.setAttribute('position',raw.attributes.position);
      box.setAttribute('normal',raw.attributes.normal);
      box.setAttribute('uv',raw.attributes.uv);box.setIndex(null);box.clearGroups();
      // The authored section still touches every unit face; the original
      // closed shape is kept as a conservative player boundary.
      box.boundingBox=new T.Box3(new T.Vector3(-.5,-.5,-.5),new T.Vector3(.5,.5,.5));
      raw.dispose();return box;
    }
    const shank=forged([[-.5,-.5],[.5,-.5],[.5,-.358],
      [.356,-.259],[.302,.349],[.5,.407],[.5,.5],[-.5,.5]]);
    const tine=forged([[-.5,-.5],[.5,-.5],[.5,.136],[.206,.185],[-.206,.5],[-.5,.5]]);
    const xy=[],normal=[],rgb=[],ids=[],color=new T.Color();
    function fit(g,x,y,z,sx,sy,sz,tone){
      const {position:p,normal:n}=g.attributes,offset=xy.length/3;
      color.set(tone);
      for(let k=0;k<p.count;k++){
        xy.push(x+sx*p.getX(k),y+sy*p.getY(k),z+sz*p.getZ(k));
        const a=n.getX(k)/sx,b=n.getY(k)/sy,c=n.getZ(k)/sz,l=Math.hypot(a,b,c)||1;
        normal.push(a/l,b/l,c/l);rgb.push(color.r,color.g,color.b);
      }
      if(g.index)for(const k of g.index.array)ids.push(k+offset);
      else for(let k=0;k<p.count;k++)ids.push(k+offset);
    }
    const block=new T.BoxGeometry(),roller=new T.CylinderGeometry(1,1,1,12).rotateZ(Math.PI/2);
    // Two closed upper hooks meet the existing load-backrest rail. The
    // lower keepers and thrust washers give it weight without showing
    // a functioning latch, chain or an unlocked load.
    const hook=profile([[-.114,.107],[.002,.107],[.050,.076],[.052,-.105],
      [.023,-.123],[-.003,-.119],[-.003,.064],[-.114,.064]],.147);
    for(const s of [-1,1]){
      const x=s*.366;
      fit(hook,x,1.202,1.351,1,1,1,'#485557');
      fit(block,x,.335,1.317,.158,.128,.139,'#454d4f');
      fit(block,x,.286,1.307,.164,.038,.131,'#747e7a');
      for(const y of [.428,1.061]){
        fit(roller,s*.487,y,1.243,.046,.072,.072,'#4f5a5b');
        fit(roller,s*.515,y,1.243,.019,.053,.053,'#737e79');
      }
      fit(block,s*.367,1.079,1.407,.096,.145,.017,'#697474');
    }
    fit(block,0,.651,1.293,.769,.102,.058,'#4b5759');
    fit(block,0,.694,1.317,.764,.023,.022,'#6a7472');
    block.dispose();roller.dispose();hook.dispose();
    const g=new T.BufferGeometry();
    g.setAttribute('position',new T.Float32BufferAttribute(xy,3));
    g.setAttribute('normal',new T.Float32BufferAttribute(normal,3));
    g.setAttribute('color',new T.Float32BufferAttribute(rgb,3));
    g.setIndex(ids);
    g.name='FL–02 / Static forged load carriage';
    // All anchors stay with the old mast or forks. Render-only covers do
    // not enlarge the walkway collision or the existing inspection mask.
    g.userData.walkSupport=true;
    const m=new T.MeshStandardMaterial({vertexColors:true,roughness:.58,metalness:.32,envMapIntensity:.65});
    return {shank,tine,hardware:g,m,blade:b2ForgedForkFinish()};
  }
  function b2CounterweightBody(tint){
    // FL–02 has a cast rear weight and a pressed service lid rather than
    // uninterrupted boxes. New surface contours fit the original solid
    // walk envelopes, including the pocket around the existing rear tire.
    // No controls, powertrain parameters or changed wheel/seat hard points.
    const sides=[-.5,-.485,-.468,-.445,-.404,-.36,-.315,-.295,-.270,-.239,
      -.192,-.158,-.10,-.049,.002,.036,.069,.105,.135,.157,.197,.252,.281,
      .300,.335,.391,.418,.459,.484,.5];
    const levels=[0,.025,.069,.127,.25,.335,.365,.404,.5,.6,.661,.679,.73,.781,
      .823,.873,.921,.967,1];
    const coat=new T.Color(tint),cast=coat.clone().multiplyScalar(.73);
    const lip=coat.clone().multiplyScalar(.91),steel=new T.Color('#26343b');
    const skirt=new T.Color('#505d60'),soft=new T.Color('#82847a');
    const m=new T.MeshStandardMaterial({vertexColors:true,roughness:.61,
      metalness:.19,envMapIntensity:.57});
    // Smooth wavelength-independent transitions follow the authored junctions.
    const ease=(lo,hi,value)=>{const t=Math.max(0,Math.min(1,(value-lo)/(hi-lo)));
      return t*t*(3-2*t);};
    const band=(lo,a,b,hi,q)=>ease(lo,a,q)*(1-ease(b,hi,q));
    function shape(mode){
      const pos=[],ink=[],idx=[],inkAt=new T.Color();
      function section(u,v,sign){
        const nose=1-ease(-.50,mode===1?-.116:-.415,u);
        const front=ease(.416,.5,u);
        const corners=1-ease(0,.127,v)+ease(.873,1,v);
        let y0=-.5;
        if(mode===0){
          const tire=(u*1.661+.263)/.389;
          const base=.366+.389*Math.sqrt(Math.max(0,1-tire*tire));
          // Clear wheel/rubber shadow at the occupied pocket, not an opening
          // for the viewer. Chassis still spans below the service compartment.
          y0=Math.max(y0,(base-.732)/.638);
        }
        const bodySeam=mode===0?band(.655,.675,.682,.710,v)*band(-.416,-.34,.281,.299,u):0;
        const endSeam=mode===0?band(.254,.267,.279,.300,u)*band(.35,.47,.68,.73,v):0;
        const sidePanel=mode===0?band(-.412,-.326,.244,.287,u)*band(.365,.42,.653,.725,v):0;
        const rearVent=mode===1?band(.343,.383,.564,.599,v)*band(-.5,-.5+1e-5,-.278,-.21,u):0;
        const inset=(mode===1?.077:.031)*nose+(mode===3?.061:.025)*front+
          (mode===2?.051:.024)*corners+.018*bodySeam+.014*endSeam+.009*sidePanel+
          .019*rearVent;
        const x=sign*(.5-inset);
        // The seam follows the hinge rail at constant height. Only the
        // lower pressed flare is carried with the wheel-arch profile.
        const y=mode!==0?y0+v*(.5-y0):v<=.679?
          y0+(v/.679)*(.25-y0):.25+((v-.679)/.321)*.25;
        inkAt.copy(mode===0?coat:mode===1?cast:mode===2?skirt:steel);
        if(mode===0){
          inkAt.lerp(cast,Math.max(nose*.33,(1-ease(.16,.36,v))*.63));
          inkAt.lerp(lip,sidePanel*.78);
          inkAt.lerp(steel,Math.max(bodySeam*.91,endSeam*.81));
          inkAt.lerp(soft,corners*.10);
        }else if(mode===1){
          inkAt.lerp(lip,ease(.38,.86,v)*.59);
          inkAt.lerp(steel,(1-ease(.096,.276,v))*.49+rearVent*.31);
        }else inkAt.lerp(soft,corners*(mode===2?.18:.12));
        return [x,y,u,inkAt.r,inkAt.g,inkAt.b];
      }
      const plans=mode===0?sides:[-.5,-.486,-.459,-.410,-.34,-.23,0,.27,.416,.46,.483,.5],
        rows=mode===0?levels:[0,.033,.089,.145,.28,.405,.582,.701,.848,.927,.967,1],
        quad=(a,b,c,d)=>idx.push(a,b,c,a,c,d),
        vert=p=>{const n=pos.length/3;pos.push(...p.slice(0,3));ink.push(...p.slice(3));return n;};
      const stride=rows.length,N=plans.length;
      for(const sign of [-1,1]){
        const offset=pos.length/3;
        for(const u of plans)for(const v of rows)vert(section(u,v,sign));
        for(let i=0;i<N-1;i++)for(let j=0;j<stride-1;j++){
          const a=offset+i*stride+j,b=a+1,c=b+stride,d=c-1;
          if(sign>0)quad(a,b,c,d);else quad(a,d,c,b);
        }
      }
      // Top/lower rolled returns and the front/rear cast faces stay solid.
      // Give each return its own normal so the turn is continuous only on
      // the radius, not across the break between the cast and painted lid.
      function end(first,one,along,flip){
        const A=pos.length/3;
        for(const x of along)for(const sign of [-1,1])vert(first(x,one,sign));
        for(let n=0;n<along.length-1;n++){
          const a=A+2*n;
          if(flip)quad(a,a+2,a+3,a+1);else quad(a,a+1,a+3,a+2);
        }
      }
      end(section,0,plans,false);end(section,1,plans,true);
      const fixed=(v,u,sign)=>section(u,v,sign);
      end(fixed,-.5,rows,true);end(fixed,.5,rows,false);
      const g=new T.BoxGeometry();
      g.clearGroups();g.setIndex(idx);g.deleteAttribute('uv');
      g.setAttribute('position',new T.Float32BufferAttribute(pos,3));
      g.setAttribute('color',new T.Float32BufferAttribute(ink,3));
      g.deleteAttribute('normal');g.computeVertexNormals();
      // Same BoxGeometry classification and exact unit box for the original
      // collision/support solver. Every authored vertex lies inside it.
      g.boundingBox=new T.Box3(new T.Vector3(-.5,-.5,-.5),new T.Vector3(.5,.5,.5));
      g.computeBoundingSphere();
      g.userData.b2OriginalCover=mode;
      return g;
    }
    return {g:[0,1,2,3].map(shape),m};
  }
  // A stationary training vehicle's upper assembly only. Rendered as a
  // fitted steel frame, no lift inputs, guarding claim or measured rating.
  function b2FirstOperatorTop(){
    const pos=[],rgb=[],tri=[],paint=new T.Color();
    function solid(profile,a,b,axis,tones){
      const start=pos.length/3,n=profile.length;
      const V=(u,y,z)=>axis==='z'?[u,y,z]:[z,y,u];
      for(const z of [a,b])for(const [i,[u,y]] of profile.entries()){
        pos.push(...V(u,y,z));paint.set(tones[i%tones.length]);
        rgb.push(paint.r,paint.g,paint.b);
      }
      const flip=axis==='x';
      function face(u,v,w){if(flip)tri.push(u,w,v);else tri.push(u,v,w);}
      for(let i=0;i<n;i++){
        const a=start+i,b=start+(i+1)%n;
        face(a,b,b+n);face(a,b+n,a+n);
      }
      for(let i=1;i<n-1;i++){
        face(start,start+i+1,start+i);face(start+n,start+n+i,start+n+i+1);
      }
    }
    const Z=(prof,back,front,tone)=>solid(prof,back,front,'z',tone);
    const X=(prof,left,right,tone)=>solid(prof,left,right,'x',tone);
    const body='#525c58',zinc='#727b72',lower='#394445',lip='#606d68',edge='#87938b';
    for(const side of [-1,1]){
      const x=side*.626,w=.068, top=2.4875, b=2.367;
      // Bent closed roof section with continuous softened shoulders; outer
      // envelope aligns with the original two side rails.
      Z([
        [x-w,b+.011],[x-w+.015,b],[x+w-.012,b],[x+w,b+.013],
        [x+w,top-.018],[x+w-.018,top],[x-w+.017,top],[x-w,top-.017]
      ],-1.105,.777,[lower,lower,body,lip,body,zinc,zinc,lip]);
      // Four gusset plates where the existing upright meets the inside of
      // the frame. Leave the original posts below and above the plate intact.
      for(const z of [-.968,.622]) {
        const back=z<0, f=back?1:-1;
        // Wrapped junction runs from the upright into the tubular side
        // member, with two wider, tapered cheek plates instead of stickers.
        const points=[[z-f*.043,2.443],[z+f*.267,2.443],[z+f*.253,2.358],
          [z+f*.101,2.267],[z+f*.053,2.139],[z-f*.040,2.139]];
        if(back)points.reverse();
        for(const face of [-1,1]){
          const a=x+face*.038,b=x+face*.066;
          X(points,Math.min(a,b),Math.max(a,b),[lower,body,lip,zinc,body,lip]);
          const u=x+face*.070;
          for(const [V,Y] of [[z-f*.007,2.173],[z+f*.209,2.397]]){
            X([[V-.022,Y-.016],[V+.013,Y-.016],[V+.025,Y-.005],
              [V+.015,Y+.017],[V-.024,Y+.017]],u-.006,u+.006,[edge,zinc,lip,edge,zinc]);
          }
        }
      }
      // Upper lamp cradle: existing lens/front box stays wholly visible.
      const capLeft=x-.093,capRight=x+.093;
      X([[.639,2.278],[.740,2.278],[.765,2.347],[.757,2.392],
        [.688,2.443],[.605,2.443],[.609,2.368]],capLeft,capRight,
        [lower,body,lip,body,zinc,zinc,lower]);
      for(const f of [-1,1]){
        const u=x+f*.114;
        Z([[u-.020,2.297],[u+.020,2.297],[u+.020,2.370],[u-.020,2.370]],.693,.796,
          [lower,body,lip,zinc]);
      }
    }
    // Seven short formed cross members; apertures between are retained as
    // geometry, not a dark canopy image or an extra window.
    for(let i=-3;i<=3;i++){
      const z=-.159+.259*i, d=.054,top=2.456,bottom=2.374;
      X([
        [z-d,bottom+.010],[z-d+.013,bottom],[z+d-.014,bottom],
        [z+d,bottom+.011],[z+d,top-.019],[z+d-.017,top],
        [z-d+.012,top],[z-d,top-.012]
      ],-.6285,.6285,[lower,body,lower,body,lip,zinc,lip,lip]);
    }
    // Longitudinal braces remain inside the grid. The separate piece
    // visibly meets each shallow transverse top member.
    for(const u of [-.246,.246]){
      Z([[u-.030,2.360],[u+.030,2.360],[u+.031,2.399],[u-.031,2.399]],
        -.967,.656,[lower,body,lip,body]);
    }
    // Front/rear curved perimeter caps actually touch both side rails, and
    // tuck behind the existing label, lights and light lens.
    for(const z of [-1.058,.723]){
      X([[z-.047,2.375],[z+.031,2.375],[z+.049,2.389],[z+.049,2.455],
        [z+.027,2.484],[z-.024,2.484],[z-.047,2.467]],
        -.640,.640,[lower,lower,body,lip,zinc,edge,lip]);
    }
    // Set the original amber casing down on a small side rail extension.
    // Its actual location, glow and behavior aren't changed.
    X([[-.902,2.46],[-.733,2.46],[-.733,2.492],[-.902,2.492]],-.615,-.418,
      [lower,body,lip,edge]);
    const g=new T.BufferGeometry();
    g.name='FL02 / fitted upper canopy frame';
    g.setAttribute('position',new T.Float32BufferAttribute(pos,3));
    g.setAttribute('color',new T.Float32BufferAttribute(rgb,3));g.setIndex(tri);
    g.computeVertexNormals();g.computeBoundingBox();
    return [g,new T.MeshStandardMaterial({vertexColors:true,metalness:.34,roughness:.62,envMapIntensity:.60})];
  }
  function fl02PlateMount(x,z){
    // Seat the single existing FL–02 print on the upper mast crossbar.
    // The narrower backing only removes blank margin; the ID stays the same.
    const unit=new T.BoxGeometry(),p=unit.attributes.position,ink=new T.Color();
    const vertices=[],colours=[],indices=[];
    function part(X,Y,Z,w,h,d,frontW,frontH,tint){
      const j=vertices.length/3;
      ink.set(tint);
      for(let i=0;i<p.count;i++){
        const face=p.getZ(i)>0;
        vertices.push(X+p.getX(i)*(face?frontW:w),
                      Y+p.getY(i)*(face?frontH:h),Z+p.getZ(i)*d);
        colours.push(ink.r,ink.g,ink.b);
      }
      for(const k of unit.index.array)indices.push(j+k);
    }
    part(0,2.454,.831,.448,.158,.022,.432,.143,'#52615f');
    for(const side of [-1,1])part(side*.146,2.448,.782,.058,.047,.100,.058,.047,'#5a6967');
    unit.dispose();
    const mount=new T.BufferGeometry();
    mount.name='FL–02 / upper mast identification mount';
    mount.userData.doorFinishOnly=true;
    mount.setAttribute('position',new T.Float32BufferAttribute(vertices,3));
    mount.setAttribute('color',new T.Float32BufferAttribute(colours,3));
    mount.setIndex(indices);mount.computeVertexNormals();mount.computeBoundingBox();
    // Full opacity with depth writes. Keep the small return out of the
    // shadow pass; the original canopy already supplies the local shadow.
    const coat=new T.MeshStandardMaterial({name:mount.name,vertexColors:true,metalness:.22,
      roughness:.64,envMapIntensity:.55,transparent:true,opacity:1,depthWrite:true});
    api.shape(mount,x,0.603,z+.436,1,1,1,coat);
  }
  function forklift(x,z,tint,plate,pressedRims=false){
    ao(x,z-.126,3.053,5.04,.93);
    // Rear counterweight, engine cover, operator's seat and steering column.
    b(x,.472,z-.235,1.482,.334,2.517,graphite);
    const hood=pressedRims?b2CounterweightBody(tint):null;
    if(hood){
      // The four new surfaces keep these original instance transforms;
      // complete lower spine, fender, grille, light, seat and mast stay put.
      api.shape(hood.g[0],x*side,.732,z-.726,1.565,.638,1.661,hood.m);
      api.shape(hood.g[1],x*side,.73,z-1.59,1.487,.593,.288,hood.m);
      api.shape(hood.g[2],x*side,.395,z-1.742,1.448,.137,.139,hood.m);
      api.shape(hood.g[3],x*side,1.064,z-.811,1.399,.149,1.646,hood.m);
    }else{
      b(x,.732,z-.726,1.565,.638,1.661,tint);
      b(x,.73,z-1.59,1.487,.593,.288,tint);
      b(x,.395,z-1.742,1.448,.137,.139,graphite);
      b(x,1.064,z-.811,1.399,.149,1.646,rubber);
    }
    b(x,1.213,z-.395,.649,.149,.633,rubber);
    b(x,1.521,z-.726,.666,.584,.152,rubber,-.13);
    pipe(x,.635,z+.496,x,1.38,z+.252,.048,graphite);
    c(x,1.387,z+.243,.227,.047,rubber,-.315);
    c(x,1.418,z+.231,.074,.068,iron,-.315);
    b(x,.634,z+.656,1.544,.254,.714,tint);
    const wheelDetail=pressedRims?firstB2RimSurface():null;
    const carriage=pressedRims?b2FirstCarriage():null;
    if(carriage)api.shape(carriage.hardware,x,0,z,1,1,1,carriage.m);
    const operatorTop=pressedRims?b2FirstOperatorTop():null;
    if(operatorTop)api.shape(operatorTop[0],x,0,z,1,1,1,operatorTop[1]);

    for(const t of [-1,1]){
      const X=x+t*.626;
      for(const f of [-.989,.851]){
        const r=f<0?.366:.431;
        c(x+t*.666,r,z+f,r,.304,rubber,0,0,half,r,22);
        if(wheelDetail){
          // Local rubber contact beneath each existing tire, not a new pad.
          // Keep the broad body shade; reuse its original transparent batch.
          ao(x+t*.666,z+f,.62,f<0?.42:.48,.93,.012);
          const [g,m]=wheelDetail;
          api.shape(g,x+t*.666,r,z+f,r*.64,.341,r*.64,m,0,0,half);
        }else c(x+t*.666,r,z+f,r*.64,.341,'metal',0,0,half);
        c(x+t*.666,r,z+f,r*.384,.365,iron,0,0,half);
        for(let i=0;i<6;i++){
          const yy=r+r*.427*Math.cos(i*pi/3),zz=z+f+r*.427*Math.sin(i*pi/3);
          if(wheelDetail)api.shape(wheelDetail[2],x+t*.8395,yy,zz,.026,.009,.026,wheelDetail[3],0,0,half);
          c(x+t*.856,yy,zz,.023,.034,satin,0,0,half,.023,6);
        }
      }
      b(X,.962,z+.689,.326,.086,.954,tint);
      b(X,1.798,z-.968,.082,1.454,.082,graphite);
      b(X,1.73,z+.666,.086,1.593,.084,graphite,-.071);
      if(!operatorTop)b(X,2.427,z-.165,.136,.121,1.886,rubber);
      b(X,2.309,z+.703,.208,.165,.168,iron);
      b(X,2.312,z+.795,.149,.106,.034,'lamp');
      b(X,.993,z-1.75,.153,.119,.048,red);
      // Telescopic mast rails and load backrest.
      b(x+t*.557,1.642,z+1.147,.137,2.979,.22,graphite);
      b(x+t*.472,1.609,z+1.182,.071,2.98,.096,'metal');
      c(x+t*.301,1.588,z+1.067,.075,2.703,iron);
      c(x+t*.301,2.493,z+1.067,.044,1.104,'metal');
      if(carriage){
        api.shape(carriage.shank,x+t*.366,.637,z+1.358,.126,1.04,.093,graphite);
        api.shape(carriage.tine,x+t*.366,.147,z+1.977,.145,.068,1.317,carriage.blade);
      }else{
        b(x+t*.366,.637,z+1.358,.126,1.04,.093,graphite);
        b(x+t*.366,.147,z+1.977,.145,.068,1.317,iron);
      }
      // The little pitched wear shoe is not an axis-aligned solver box;
      // keep its original visible AND physical solid exactly unchanged.
      b(x+t*.366,.14,z+2.683,.145,.044,.121,carriage?.blade??'metal',.084);
    }
    for(const y of [.339,1.274,3.057])b(x,y,z+1.211,1.142,.109,.131,rubber);
    for(let i=-3;i<=3;i++) b(x+.143*i,.811,z+1.245,.021,.896,.042,iron);
    if(!operatorTop)for(let i=-3;i<=3;i++)b(x,2.416,z-.159+.259*i,1.257,.081,.108,graphite);
    c(x-.492,2.562,z-.816,.076,.139,'amber');
    b(x,.73,z-1.737,.786,.236,.028,'grill');
    if(operatorTop&&plate==='FL–02'){
      const plateX=x-.29;
      fl02PlateMount(plateX*side,z);
      label(plateX,3.057,z+1.282,.423,.134,plate,tint,night);
    }else label(x,2.454,z+.846,.643,.134,plate,tint,night);
  }
  function rackStock(x,ground,Z,pitch,family,seed,tier){
    if(!family||family==='.')return;
    const yaw=(seed%7)-3;
    const tone=(step=0)=>stockPaper[(seed+step)%stockPaper.length];
    const cap=tier===4?.48:tier===3?.79:1.07;
    // Zero overlap at the base: the rack's iron deck top is the skid bottom.
    // Base channels are shallow recesses between forms, not a painted shadow.
    const skid=(u,v,w,d)=>{
      for(const a of [-.36,.36])b(u+w*a,ground+.025,v,w*.19,.050,d,stockBase);
      b(u,ground+.062,v,w,.024,d,stockDeck);
      return ground+.074;
    };
    const load=(u,v,w,d,h,n)=>b(u,n+h/2,v,w,h,d,tone(seed%3));
    if(family==='C'||family==='F'){
      const w=family==='C'?1.78:1.72,d=pitch-(family==='C'?.92:.65),Y=skid(x,Z-.083,w,d);
      const h=Math.min(cap,.48+(seed%4)*.105);
      load(x,Z-.083,w-.105,d-.092,h,Y);
      if(family==='C'){
        for(const r of [-1,1])b(x+r*w*.24,Y+h+.011,Z-.083,.052,.022,d-.074,stockBase);
        b(x-.107*h,Y+h*.60,Z+d/2-.126,w*.23,h*.125,.006,'#c3b7a1');
      }else{
        b(x,Y+h*.63,Z-.083,w-.068,.078,d+.014,stockBin);
      }
      return;
    }
    if(family==='P'||family==='A'){
      const w=.842,d=pitch-.88;
      for(const s of [-1,1]){
        const u=x+s*.49,v=Z+s*.122,y=skid(u,v,w,d-s*.085);
        const h=Math.min(cap,.47+(s<0?.19:0)+(seed%4)*.084);
        const split=family==='P'?.48:.65;
        // Two actual packages, each seated on the same supported skid.
        const dd=d-s*.085-.09,off=-dd/2;
        const h1=h*(s<0?.99:.72),h2=h*(s<0?.66:.94);
        b(u-.028,y+h1/2,v+off+dd*split/2,w-.076,h1,dd*split-.031,tone(s+1));
        b(u+.014,y+h2/2,v+off+dd*(split+(1-split)/2),w-.12,h2,dd*(1-split)-.031,tone(s+2));
      }
      return;
    }
    const sideHint=seed%3===0?-1:1;
    const w=family==='H'?.876:1.23,d=pitch-(family==='H'?1.31:1.04);
    const u=x+sideHint*(family==='H'?.486:.301),v=Z+.086+(yaw*.017);
    const Y=skid(u,v,w,d),h=Math.min(cap, family==='H'?.67+(seed%3)*.083:.31+(seed%6)*.039);
    if(family==='H'){
      const profile=h*.47;
      b(u,Y+profile/2,v,w-.055,profile,d-.07,tone(0));
      b(u+sideHint*.069,Y+profile+(h-profile)/2,v-.053,w-.192,h-profile,d-.231,tone(2));
    }else{
      // A closed, low reusable tote. No open or over-height stacks on the rack.
      b(u,Y+(h-.038)/2,v,w-.094,h-.038,d-.086,stockBin);
      b(u,Y+h-.018,v,w-.057,.040,d-.053,'#797e74');
    }
  }
  function b2FirstRackSteel(){
    // First stationary rack only. Actual deck still meets the tops of the
    // existing beams and skids. The folded pieces stay inside the old box
    // extents, including the lower toe-zone collider; dimensions and counts
    // are not an assertion about a real storage load or a specific rack.
    const make=(set)=>{
      const g=new T.BoxGeometry(),v=[],n=[],rgb=[],ids=[],col=new T.Color();
      for(const [x,y,z,w,h,d,ink] of set){
        const p=g.attributes.position,a=g.attributes.normal,b=v.length/3;
        col.set(ink);
        for(let i=0;i<p.count;i++){
          v.push(x+w*p.getX(i),y+h*p.getY(i),z+d*p.getZ(i));
          n.push(a.getX(i),a.getY(i),a.getZ(i));rgb.push(col.r,col.g,col.b);
        }
        for(let i=0;i<g.index.count;i++)ids.push(b+g.index.getX(i));
      }
      g.clearGroups();g.deleteAttribute('uv');
      g.setAttribute('position',new T.Float32BufferAttribute(v,3));
      g.setAttribute('normal',new T.Float32BufferAttribute(n,3));
      g.setAttribute('color',new T.Float32BufferAttribute(rgb,3));
      g.setIndex(ids);g.name='BoxGeometry';
      return g;
    };
    // Deck skin at the unchanged bearing height, four shallow hat channels
    // beneath it, transverse folded returns at each end. No new walkway.
    const deckBoxes=[[0,.35,0,1,.30,1,'#87938b']];
    for(const a of [-.372,-.127,.129,.371]){
      deckBoxes.push([a,-.311,0,.084,.378,1,'#6f7d76']);
      deckBoxes.push([a-.061,-.188,0,.038,.165,1,'#909a92']);
      deckBoxes.push([a+.061,-.188,0,.038,.165,1,'#858f87']);
      deckBoxes.push([a,-.06,0,.155,.12,1,'#7d8981']);
    }
    for(const a of [-.491,.491])deckBoxes.push([0,-.181,a,1,.638,.018,'#818c82']);
    const deck=make(deckBoxes),fabric=new T.MeshStandardMaterial({
      vertexColors:true,metalness:.39,roughness:.62,envMapIntensity:.63
    });
    // Satin formed faces on the original beam geometry; no altered spans.
    const beam=make([
      [0,.0,0,.76,.76,1,'#a65332'],
      [0,.44,0,1,.12,1,'#b46843'],[0,-.44,0,1,.12,1,'#874527'],
      [.452,.024,0,.096,.796,1,'#9d5438'],[-.452,.024,0,.096,.796,1,'#9d5438']
    ]);
    // Small blocked punched slots in the surface. The actual metal remains
    // closed for movement and sight; no brands or inferred markings.
    const holes=document.createElement('canvas');holes.width=96;holes.height=1152;
    const pen=holes.getContext('2d');
    pen.fillStyle='#375365';pen.fillRect(0,0,96,1152);
    const roll=pen.createLinearGradient(0,0,96,0);
    for(const [i,c] of [[0,'#273e4c'],[.09,'#4e6670'],[.2,'#3a5564'],[.78,'#3b5563'],[.91,'#50656d'],[1,'#2d4653']])roll.addColorStop(i,c);
    pen.fillStyle=roll;pen.fillRect(0,0,96,1152);
    for(let y=7;y<1148;y+=11)for(const x of [38,58]){
      pen.fillStyle='#273941';pen.fillRect(x-3,y,6,4);
      pen.fillStyle='#5a6d74';pen.fillRect(x-2,y+4,4,1);
    }
    const holesMap=new T.CanvasTexture(holes);holesMap.colorSpace=T.SRGBColorSpace;holesMap.anisotropy=2;
    const postMat=new T.MeshStandardMaterial({map:holesMap,metalness:.21,roughness:.57,envMapIntensity:.66});
    const post=new T.BoxGeometry();
    // Thin original 1px box apparent seam vs the low-frequency flat old face.
    // Stock remains precisely in its authored x/y/z. A shared matte map adds
    // a fine paper tooth (no readable supplier, contents, label or damage).
    const paper=document.createElement('canvas');paper.width=paper.height=128;
    const fibre=paper.getContext('2d');fibre.fillStyle='#eee8dd';fibre.fillRect(0,0,128,128);
    let seed=270;
    const rnd=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
    for(let i=0;i<1500;i++){
      fibre.fillStyle=i%3===0?'#fff8dd15':'#635f5610';
      fibre.fillRect(rnd()*128,rnd()*128,1+rnd()*4,.5+rnd()*.8);
    }
    const seam=fibre.createLinearGradient(0,0,128,0);
    for(const [t,c] of [[0,'#544b3c36'],[.024,'#40372a00'],[.975,'#423e3400'],[1,'#302a232b']])seam.addColorStop(t,c);
    fibre.fillStyle=seam;fibre.fillRect(0,0,128,128);
    const paperMap=new T.CanvasTexture(paper);paperMap.colorSpace=T.SRGBColorSpace;
    const core=new T.BoxGeometry(),skins=new Map();
    const face=(ink)=>{
      if(!skins.has(ink)){
        const color=new T.Color(ink).lerp(new T.Color(ink===teal?'#66726c':'#aa8966'),.33);
        skins.set(ink,new T.MeshStandardMaterial({
          color,map:paperMap,roughness:.83,metalness:0,envMapIntensity:.49
        }));
      }
      return skins.get(ink);
    };
    return {deck,beam,post,fabric,postMat,core,face};
  }
  // A paired storage group in the near R–02 rack. The two middle
  // tiers keep the same shelf spans and occupied pallet locations, but the
  // parcels read as supported multi-piece loads and closed reusable cases.
  // These are original teaching props, not stock records, test loads or
  // packing instructions. No label is meant to be interpreted as data.
  function b2NearPackedBays(){
    const cube=new T.BoxGeometry(),color=new T.Color();
    const batch=()=>({xyz:[],norm:[],rgb:[],index:[]});
    const skin=batch(),skid=batch();
    // Palette is local and muted; paper and board use a single existing-
    // class vertex-color material, with no new shader or texture input.
    const cloth=new T.MeshStandardMaterial({vertexColors:true,roughness:.87,metalness:0,envMapIntensity:.42});
    function plinth(data,x,y,z,w,h,d,ink){
      const i=data.xyz.length/3,p=cube.attributes.position,n=cube.attributes.normal;
      color.set(ink);
      for(let j=0;j<p.count;j++){
        data.xyz.push(x+p.getX(j)*w,y+p.getY(j)*h,z+p.getZ(j)*d);
        data.norm.push(n.getX(j),n.getY(j),n.getZ(j));data.rgb.push(color.r,color.g,color.b);
      }
      for(let j=0;j<cube.index.count;j++)data.index.push(i+cube.index.getX(j));
    }
    const add=(...a)=>plinth(skin,...a);
    // Actual timber slabs and three longer runners. Type and unit extents
    // stay BoxGeometry so the old deck's conservative collision is exact.
    const wood=['#94744d','#9f8056','#896c48','#a6875d','#90734d','#9d825c','#987a54'];
    for(const x of [-.379,0,.379])plinth(skid,x,-.234,0,.148,.532,1,'#826743');
    for(let j=0;j<7;j++)plinth(skid,0,.272,(j-3)*.143,1,.456,.135,wood[j]);
    for(const x of [-.395,.395])for(const z of [-.475,.475])plinth(skid,x,.058,z,.123,.196,.046,'#77634a');
    function mesh(data,g,name){
      g.clearGroups();g.deleteAttribute('uv');g.name=name;
      g.setAttribute('position',new T.Float32BufferAttribute(data.xyz,3));
      g.setAttribute('normal',new T.Float32BufferAttribute(data.norm,3));
      g.setAttribute('color',new T.Float32BufferAttribute(data.rgb,3));
      g.setIndex(data.index);return g;
    }
    const deck=mesh(skid,new T.BoxGeometry(),'BoxGeometry');
    // The original plank ended at ±.5 in all axes; separated boards reach
    // the same footprint (with the outermost runners at the z end).
    deck.boundingBox=new T.Box3(new T.Vector3(-.5,-.5,-.5),new T.Vector3(.5,.5,.5));
    function parcel(x,y,z,w,h,d,ink,tote,press){
      const at=skin.xyz.length/3,pad=.013+.002*press,n=8;
      function ring(yy,dx,dz,tint){
        const a=w/2-dx,b=d/2-dz,q=Math.min(pad,a*.28,b*.28);
        color.set(ink).multiplyScalar(tint);
        for(const [u,v] of [[-a+q,b],[a-q,b],[a,b-q],[a,-b+q],[a-q,-b],[-a+q,-b],[-a,-b+q],[-a,b-q]]){
          skin.xyz.push(x+u,yy,z+v);skin.norm.push(0,0,0);skin.rgb.push(color.r,color.g,color.b);
        }
      }
      ring(y,.007,.008,.80);ring(y+.013,.001,.001,.94);
      ring(y+h-.027,0,0,.992);ring(y+h-.009,.002,.004,1.002);
      ring(y+h,.010,.010,1.015);
      for(let j=0;j<4;j++)for(let i=0;i<n;i++){
        const a=at+j*n+i,b=at+j*n+(i+1)%n;
        skin.index.push(a,b,b+n,a,b+n,a+n);
      }
      for(let i=1;i<n-1;i++)skin.index.push(at,at+i+1,at+i,at+4*n,at+4*n+i,at+4*n+i+1);
      if(tote){
        for(const f of [-1,1]){
          add(x+f*(w/2-.009),y+h-.049,z,.022,.053,d-.053,'#596e6a');
          add(x,y+h-.049,z+f*(d/2-.009),w-.033,.053,.021,'#596e6a');
          for(const Z of [-.30,.30])add(x+f*(w/2-.006),y+h*.42,z+Z*d,.019,h*.49,.031,'#435b59');
        }
        add(x-w*.5+.004,y+h*.69,z,.007,.095,d*.31,'#46625d');
        return;
      }
      // A real joining fold and tape, paired with the end-facing strip.
      const tape=press===2?'#91765b':'#b89b72',mx=x+w*(press===1?.076:-.041);
      add(mx,y+h+.0009,z,.051,.0018,d-.022,tape);
      for(const f of [-1,1]){
        add(mx,y+h-.051,z+f*(d/2-.002),.055,.097,.006,tape);
        // Return seam and stock sheet are deliberately not machine labels.
        add(x+f*(w/2-.0007),y+h-.043,z,.0021,.006,d-.044,'#9b835e');
      }
      if(press!==0){
        const sign=.125*d*(press===1?-1:1);
        add(x-w*.5+.0005,y+h*.59,z+sign,.004,.088,.119,'#d4c4a4');
        add(x-w*.5-.0019,y+h*.582,z+sign,.0018,.029,.086,'#b3a689');
      }
    }
    function build(x,y,z,pitch,seed,j,k){
      api.shape(deck,x,y+.148,z,2.061,.095,pitch-.294,cloth);
      // Feet meet the old deck flange and upper boards contact the lowest
      // cases. Two thin bearing slips stay in the existing rack volume;
      // neither is a new solid at the visitor interface.
      for(const a of [-.379,0,.379])add(x+2.061*a,y+.0978,z,.305,.0056,pitch-.312,'#7b643e');
      const floor=y+.1955;
      if(k===1&&j===1){
        // This long original edge restraint dipped into the player contact
        // band. Keep that exact solid; the cartons above are visual-only.
        const tall=(seed-3)%4*.132+.79;
        b(x-.513-.496,y+.682,z,.018,tall*.98,.063,ink);
      }
      for(const s of [-1,1])for(const f of [-1,1]){
        const X=x+s*.513,Z=z+f*.554,H=(seed+3*s)%4*.132+.79;
        const tint=seed%7===0?'#3e5453':pack[(seed+s)%5];
        const tone=new T.Color(tint).lerp(new T.Color('#ad9772'),.18).getHexString();
        const paper='#'+tone;
        if(seed%7===0){
          const h1=H*.56,h2=H-h1-.014;
          parcel(X,floor,Z,.950,h1,1.043,tint,true,0);
          parcel(X+s*.022,floor+h1+.001,Z-.021,.868,h2,.932,tint,true,0);
        }else if(j===1&&k===1&&s<0){
          // Low paired cases on the same visible support: not a new pallet
          // location or aisle clearance.
          const a=.986/4;
          parcel(X-a,floor,Z,.475,H*.84,1.049,paper,false,1);
          parcel(X+a,floor,Z,.475,H*.73,1.049,paper,false,2);
        }else if(s<0||(k===1&&f<0)){
          const h1=H*(j===1?.57:.61),h2=H-h1-.016;
          parcel(X,floor,Z,.967,h1,1.060,paper,false,j===1?1:0);
          parcel(X+s*.018,floor+h1+.0006,Z-f*.027,.856,h2,.924,paper,false,2);
        }else{
          parcel(X,floor,Z,.967,H-.019,1.058,paper,false,k===1?2:1);
        }
      }
    }
    return {build,finish(){
      cube.dispose();
      if(!skin.xyz.length)return;
      const g=mesh(skin,new T.BufferGeometry(),'R–02 original tier loads and bearing slips');
      g.computeVertexNormals();g.userData.walkSupport=true;
      api.shape(g,0,0,0,1,1,1,cloth);
    }};
  }
  // Existing ground-level transfer props only; neither a packing diagram
  // nor a simulated inventory. All racks, skid anchors and lane marks keep
  // their established positions. One shared original paper/tape atlas.
  function b2StagingKraft(){
    const art=document.createElement('canvas');art.width=256;art.height=128;
    const ctx=art.getContext('2d');
    const ink=(x,y,w,h,c)=>{ctx.fillStyle=c;ctx.fillRect(x,y,w,h);};
    ink(0,0,256,128,'#f3eadb');
    let state=871;
    const rnd=()=>((state=(Math.imul(1664525,state)+1013904223)>>>0)/4294967296);
    for(let i=0;i<1640;i++){
      ink(rnd()*256,rnd()*128,1.2+rnd()*3,.5+rnd(),i%3?'#695c451b':'#fffaf521');
    }
    const side=ctx.createLinearGradient(0,0,0,128);
    for(const [v,c] of [[0,'#6a533944'],[.055,'#5d4d3221'],[.115,'#83664308'],[.795,'#44352100'],[1,'#52442e35']])side.addColorStop(v,c);
    ctx.fillStyle=side;ctx.fillRect(0,0,128,128);
    for(const x of [0,128]){
      ink(x,0,2,128,'#78694f31');ink(x+126,0,2,128,'#78694f34');
      ink(x+8,118,112,1,'#544a2e22');
    }
    // Upper face: closed meeting flaps and a single length of matte tape.
    // The side patch is intentionally blank, with no supplier or stock ID.
    ink(185,4,13,121,'#987b533e');ink(191,5,1,118,'#67503166');
    ink(198,5,1,118,'#fff6e645');
    ink(56,1,15,16,'#92755431');ink(55,1,1,15,'#fff8e950');
    ink(89,35,17,11,'#fffdf171');ink(91,43,12,1,'#685a3a21');
    const map=new T.CanvasTexture(art);map.colorSpace=T.SRGBColorSpace;map.anisotropy=4;
    const box=new T.BoxGeometry(),uv=box.attributes.uv;
    box.name='B2 staged cartons / illustrative kraft';
    for(let i=0;i<uv.count;i++){
      const top=Math.floor(i/4)===2;
      uv.setXY(i,(top?.507:.007)+.485*uv.getX(i),.012+.976*uv.getY(i));
    }
    uv.needsUpdate=true;
    const tones=['#c09670','#b5926a','#d0ad82','#af8967'].map(color=>
      new T.MeshStandardMaterial({name:box.name,color,map,roughness:.867,metalness:0,envMapIntensity:.46}));
    return {box,tones};
  }
  function b2StagedLoads(x,z,lane){
    const {box,tones}=stagingKraft??=b2StagingKraft();
    // Match the legacy lower projection exactly. The second tier stays
    // within that occupied footprint; its asymmetry is not a new obstacle.
    const floor=.014+.138+.015,base=.449;
    const carton=(dx,dz,y,w,h,d,tone)=>
      api.shape(box,(x+dx)*side,y+h/2,z+dz,w,h,d,tones[tone%tones.length]);
    const profile=(lane+(side<0?2:0))%4;
    carton(-.289,0,floor,.554,base,.970,profile);
    carton(.289,0,floor,.554,base,.970,profile+1);
    const upper=[
      [[-.287,-.024,.508,.378,.896],[.289,.061,.499,.154,.742]],
      [[.285,-.038,.479,.284,.824]],
      [[-.285,-.179,.481,.295,.496],[-.284,.209,.487,.208,.269],[.288,.022,.489,.269,.855]],
      [[-.294,.014,.479,.186,.812],[.308,-.058,.443,.403,.803]]
    ][profile];
    upper.forEach(([dx,dz,w,h,d],i)=>carton(dx,dz,floor+base,w,h,d,profile+i+2));
  }
  function warehouse(){
    // Only B2's west personnel-window preview ends at -14.90 m;
    // the nearest east-rack or forklift part is beyond +2.31 m.
    const skipEast=doorPreview&&side>0&&staffWindowRight===-14.90;
    const uprights='#225089', crossbar='#e66c24';
    for(let i=0;i<4;i++){
      const x=4.729+5.563*i;
      const fitted=!skipEast&&side===1&&i===0?b2FirstRackSteel():null;
      const nearPacked=!skipEast&&side===1&&i===1?b2NearPackedBays():null;
      const end=i%2===0?2.66:7.598;
      const start=-11.21, bays=i%2===0?5:7, pitch=(end-start)/bays;
      boundary(x,(start+end)/2,2.97,end-start+.49);
      ao(x,(start+end)/2,4.833,end-start+2,.72);
      if(!skipEast)for(let k=0;k<=bays;k++){
        const z=end-pitch*k;
        for(const t of [-1,1]){
          const X=x+t*1.126;
          if(fitted)api.shape(fitted.post,X,3.695,z,.118,7.39,.118,fitted.postMat);
          else b(X,3.695,z,.118,7.39,.118,uprights);
          b(X,.301,z,.23,.601,.237,amber);
          b(X,.103,z,.264,.042,.265,rubber);
          b(X,.458,z,.239,.066,.246,rubber);
          if(k<bays)for(let j=0;j<=4;j++){
            const y=.207+j*1.606;
            if(fitted)api.shape(fitted.beam,X,y,z-pitch/2,.094,.151,pitch,fitted.fabric);
            else b(X,y,z-pitch/2,.094,.151,pitch,crossbar);
            b(X-t*.041,y+.069,z-pitch/2,.164,.029,pitch,satin);
          }
        }
        for(let j=0;j<=4;j++){
          const y=.207+j*1.606, t=j%2===0?-1:1;
          b(x,y,z,2.227,.074,.083,uprights);
          if(j<4)pipe(x+t*1.105,y,z,x-t*1.105,y+1.572,z,.034,iron);
          if(k===bays)continue;
          const Z=z-pitch/2;
          if(fitted)api.shape(fitted.deck,x,y+.068,Z,2.176,.054,pitch-.087,fitted.fabric);
          else b(x,y+.068,Z,2.176,.054,pitch-.087,iron);
          const seed=19*i+23*j+37*k+(side<0?11:3);
          if(k>=2){
            const family=warehouseStock[side<0?1:0][i][k-2][j];
            rackStock(x,y+.095,Z,pitch,family,seed,j);
            continue;
          }
          if(seed%13<2)continue;
          if(nearPacked&&j>=1&&j<=2){
            nearPacked.build(x,y,Z,pitch,seed,j,k);continue;
          }
          b(x,y+.148,Z,2.061,.095,pitch-.294,wood);
          for(const s of [-1,1]){
            const X=x+s*.513;
            const H=(seed+3*s)%4*.132+.79;
            const colour=seed%7===0?teal:pack[(seed+s)%5];
            // The B2 central service duct crosses the first rack at this tier.
            // Only its aisle-side cases in the first two bays use low profiles.
            // Skid, footprint, colors, rear cases and lower tiers are unchanged.
            const caseH=i===0&&j===4&&s<0?Math.min(H,k===0?.382:.351):H;
            for(const t of [-1,1])crate(X,y+.206,Z+t*.554,.986,caseH,1.077,colour,j<3,fitted);
            if(j<3 && s<0)b(X-.496,y+.682,Z,.018,H*.98,.063,ink);
          }
        }
      }
      nearPacked?.finish();
      b(x,6.915,end+.057,2.31,.551,.089,uprights);
      plaque(x,6.915,end+.108,.79,.27,'R–0'+(i+1+(side<0?4:0)),'货架区',{band:'#485c62'});
      b(x,1.599,end+.051,2.29,.221,.067,uprights);
      label(x,1.599,end+.092,.862,.189,'托盘存储区',amber,ink);
      for(const s of [-1,1])guard(x+s*1.277,end+.289,.725);
    }
    if(skipEast){
      // The original labels/guards above and this shared carton palette
      // keep the retained west material creation order. No east frame,
      // stock, forklift or staging geometry is needed for the crop.
      stagingKraft??=b2StagingKraft();
      return;
    }
    // Only the near-east sample corresponds to the teaching seat marker.
    // The other paint labels describe model location, not another asset ID.
    forklift(4.873,5.15,side>0?amber:orange,side>0?'FL–02':'西侧示意',side===1);
    if(side===1)forklift(15.951,5.018,amber,'远侧示意');
    for(const [lane,X] of [8.011,13.142,18.84,23.391].entries()){
      pallet(X,.014,6.688,1.28,1.07,.014);
      b2StagedLoads(X,6.688,lane);
    }
    if(side<0)for(let j=0;j<3;j++){
      // Seat just the bottom runners on the slab; keep their tops and the stack.
      const y=.025+.157*j,drop=j===0?.025:0;
      pallet(15.823,y,6.772,1.28,1.07,drop);
      pallet(15.823,y,5.33,1.28,1.07,drop);
    }
  }
}

/* A deterministic, non-strobing demonstration. Coordinates match the two
   sheet edges and gimbal on the first pair of stations in factory-machines. */
import * as T from './three.module.min.js';

const v=(x,y,z)=>new T.Vector3(x,y,z);
const Y=v(0,1,0);
const tau=2*Math.PI;
const wrap=x=>x-Math.floor(x);
const smooth=(t,a,b)=>T.MathUtils.smoothstep(t,a,b);

// Generated locally, including on offline machines. No external textures.
function radial(smoke){
  const canvas=document.createElement('canvas');
  canvas.width=canvas.height=128;
  const ctx=canvas.getContext('2d');
  const g=ctx.createRadialGradient(64,64,0,64,64,64);
  for(const [d,a] of (smoke?[[0,.86],[.31,.56],[.68,.15],[1,0]]:
    [[0,1],[.057,.99],[.121,.8],[.231,.44],[.457,.14],[.729,.031],[1,0]])){
    g.addColorStop(d,'rgba(255,255,255,'+a+')');
  }
  ctx.fillStyle=g;
  ctx.fillRect(0,0,128,128);
  return new T.CanvasTexture(canvas);
}

export function addWeld(scene,hall){
  if(hall?.code!=='A2')return ()=>{};
  const glow=radial(false), haze=radial(true);
  const unit=new T.CylinderGeometry(1,1,1,16);
  const shaft=new T.MeshStandardMaterial({color:0xa1b0bc,metalness:.66,roughness:.29});
  const nozzle=new T.MeshStandardMaterial({color:0xbc783e,metalness:.59,roughness:.31});
  const insulator=new T.MeshStandardMaterial({color:0x28333b,roughness:.61});
  const dirt=new T.MeshBasicMaterial({color:0xffe3a2,toneMapped:false});
  const direction=v();
  function rod(mat,r){
    const mesh=new T.Mesh(unit,mat);
    scene.add(mesh);
    return (a,b,visible=true)=>{
      mesh.visible=visible;
      if(!visible)return;
      direction.subVectors(b,a);
      mesh.scale.set(r,direction.length(),r);
      mesh.quaternion.setFromUnitVectors(Y,direction.normalize());
      mesh.position.lerpVectors(a,b,.5);
    };
  }
  function sprite(color,smoke=false){
    const s=new T.Sprite(new T.SpriteMaterial({color,map:smoke?haze:glow,
      blending:smoke?T.NormalBlending:T.AdditiveBlending,depthWrite:false,
      transparent:true,toneMapped:false}));
    s.renderOrder=smoke?1:2;
    scene.add(s);
    return s;
  }
  let seed=814305;
  const rand=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
  const sparks=[];
  const stations=[];
  for(const side of [1,-1])for(let i=0;i<2;i++){
    const z=i===0?5.28:side===1?-1.05:-1.4;
    const phase=(side<0?.172:0)+i*.311;
    const hinge=v(side*4.377,[1.88,1.66,1.65][i+(side<0?1:0)]-.255,z);
    const tip=v(side*4.473,1.26,z);
    const travel=hinge.y>1.5?.106:.052;
    const arc=rod(dirt,.008), barrel=rod(shaft,.04), collar=rod(insulator,.046), head=rod(nozzle,.028);
    const bloom=sprite(0x299aff), core=sprite(0xf3feff), fringe=sprite(0x559bff);
    const mist=Array.from({length:i===0?9:5},()=>sprite(0xd5ecf8,true));
    const light=i===0?new T.PointLight(0x72c7ff,0,1.74,2):null;
    if(light)scene.add(light);
    const runT=6.2+i*.38+(side<0?.18:0);
    // Solve the elbow as the intersection of two fixed-radius spheres.
    // The wrist is fixed in this shot. The collar follows the joint without
    // stretching the neck or lifting the nozzle off the travelling seam.
    const long=hinge.y>1.5;
    const upper=long?.221:.096,lower=long?.167:.082;
    const joint=v(),axis=v(),bend=v(),ring=v(),edge=v();
    const progress=t=>wrap(Math.max(0,t/runT-phase));
    const energy=t=>{
      const p=progress(t);
      return smooth(p,.18,.207)*(1-smooth(p,.54,.569));
    };
    const positionAt=t=>{
      const p=progress(t);
      return z+travel*(2*(smooth(p,.191,.556)-smooth(p,.683,.937))-1);
    };
    const cell={tip,positionAt,energyAt:energy};
    stations.push(t=>{
      const p=progress(t);
      const lift=1-smooth(p,.048,.17)+smooth(p,.579,.674);
      tip.z=positionAt(t);
      const power=energy(t);
      edge.copy(tip);
      edge.y+=.016+(long?.058:.019)*lift;
      axis.subVectors(hinge,edge);
      const dist=axis.length(),along=(dist*dist+lower*lower-upper*upper)/(2*dist);
      axis.divideScalar(dist);
      bend.set(side*axis.y,-side*axis.x,0).normalize();
      joint.copy(edge).addScaledVector(axis,along)
        .addScaledVector(bend,Math.sqrt(Math.max(0,lower*lower-along*along)));
      ring.lerpVectors(joint,hinge,.168);
      arc(tip,edge,power>0);
      head(edge,joint);collar(joint,ring);barrel(ring,hinge);
      for (const s of [bloom,core,fringe])s.position.copy(tip).y+=.019;
      bloom.scale.setScalar(.49*power+.192);
      bloom.material.opacity=.88*power;
      core.scale.setScalar(.139+.069*power);
      core.material.opacity=.93*power;
      fringe.scale.set(.62,.043,1);
      fringe.material.opacity=.6*power;
      if(light){
        light.position.copy(tip).addScaledVector(Y,.142);
        light.intensity=power*1.95;
      }
      for(const [j,s] of mist.entries()){
        const age=wrap(t/2.23+j/mist.length+phase),birth=t-age*2.23;
        const emitted=birth>=0?energy(birth):0;
        s.visible=emitted>0;
        if(!s.visible)continue;
        const swirl=t*1.07+j*2.31;
        s.position.set(tip.x+age*(.16*Math.sin(swirl)*(1-age)+.41*side),
          tip.y+.081+age*3.18,positionAt(birth)+.128*age*Math.cos(swirl));
        s.scale.set(.15+age*.45,.212+age*.51,1);
        s.material.rotation=.482*Math.sin(swirl);
        s.material.opacity=.118*Math.sin(age*Math.PI)*emitted*(1-age*.54);
      }
    });
    for(let j=0;j<(i===0?37:19);j++){
      const a=rand()*tau,h=.64+rand()*1.77,vertical=.98+rand()*2.22;
      sparks.push({cell,x:h*Math.cos(a),y:vertical,z:h*Math.sin(a),
        start:rand(),period:.384+rand()*.49,life:Math.min(2*vertical/9.81,.221+rand()*.299),
        diameter:.0022+rand()*.0026,streak:.013+rand()*.029});
    }
  }
  // One draw call for all incandescent particles. Each starts at the
  // historical tip position and follows gravity until it cools or lands.
  const tails=new T.InstancedMesh(new T.CylinderGeometry(1,.14,1,5),
    new T.MeshBasicMaterial({toneMapped:false,transparent:true,depthWrite:false,blending:T.AdditiveBlending}),
    sparks.length);
  tails.instanceMatrix.setUsage(T.DynamicDrawUsage);
  tails.setColorAt(0,new T.Color(0));
  tails.frustumCulled=false;
  tails.renderOrder=3;
  scene.add(tails);
  const tmp=new T.Object3D(),color=new T.Color();
  function tick(seconds){
    for(const station of stations)station(seconds);
    let count=0;
    for(const s of sparks){
      const age=wrap(seconds/s.period+s.start)*s.period;
      if(age>=s.life)continue;
      // A spark can only be born while its source arc was active. Keep
      // already emitted embers on their original cooling paths.
      const birth=seconds-age;
      const emitted=s.cell.energyAt(birth);
      if(emitted<=0)continue;
      const u=age/s.life, len=Math.min(age,s.streak);
      const mid=age-len/2;
      const intensity=emitted*(1-smooth(u,.4,1));
      const r=s.diameter*(1-.63*u)*emitted;
      if(intensity<.12)continue;
      direction.set(s.x,s.y-9.81*mid,s.z);
      tmp.scale.set(r,direction.length()*len,r);
      tmp.quaternion.setFromUnitVectors(Y,direction.normalize());
      tmp.position.set(s.cell.tip.x+s.x*mid,s.cell.tip.y+.012+s.y*mid-4.905*mid*mid,
        s.cell.positionAt(birth)+s.z*mid);
      tmp.updateMatrix();
      tails.setMatrixAt(count,tmp.matrix);
      tails.setColorAt(count,color.setRGB(intensity,.55*intensity*(1-.81*u),.067*intensity*(1-u)));
      count++;
    }
    tails.count=count;
    tails.instanceMatrix.needsUpdate=true;
    if(tails.instanceColor)tails.instanceColor.needsUpdate=true;
  }
  tick(0);
  return tick;
}
