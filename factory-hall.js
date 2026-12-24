// Original industrial interior. The central route is a visual guide only.
import {a1StaffCourse} from './factory-a1-course-door.js';
import {weldFront,weldDocks,weldBelt,weldClerestory,doorFinishes,exitLeafPocket} from './factory-buildings.js';
import * as T from './three.module.min.js';
import {casting,makeA2Forearm} from './factory-a2-workcell.js';

// Physical A2 identification plates, not camera-facing UI. Each plate uses a
// single printed face, shared across copies and released with the scene kit.
function weldingPlates(api,hall){
  const {shape,box,beam,cyl}=api,plane=new T.PlaneGeometry();
  const zinc='#89918d',lip='#5d6667',seal='#343a3b',ink='#202e32';
  function enamel(w,h,pixels,bg,print,backlit=false){
    const sheet=document.createElement('canvas');
    sheet.width=pixels;sheet.height=Math.round(pixels*h/w);
    const g=sheet.getContext('2d');
    // Draw in physical millimetres; Chinese and Latin type use their actual
    // ink bounds, not the browser's inconsistent system-font baselines.
    g.save();g.scale(sheet.width/(w*1000),sheet.height/(h*1000));
    const text=(s,x,y,size,color=ink,latin=false)=>{
      g.font=latin?`600 ${size}px "DIN Alternate","Arial Narrow",Arial,sans-serif`
        :`600 ${size}px SourceHanUI,"PingFang SC","Microsoft YaHei",sans-serif`;
      g.fillStyle=color;g.textAlign='center';g.textBaseline='alphabetic';
      const m=g.measureText(s);
      g.fillText(s,x,y+(m.actualBoundingBoxAscent-m.actualBoundingBoxDescent)*.5);
    };
    g.fillStyle=bg;g.fillRect(0,0,w*1000,h*1000);print(g,text);g.restore();
    // Edge dirt stays in the folded return. Use our own sequence so a sign
    // change never re-seeds the machinery or floor.
    const falloff=g.createLinearGradient(0,0,0,sheet.height);
    for(const [t,v] of [[0,'#13171057'],[.045,'#302d2210'],[.28,'#ffffef08'],
      [.82,'#33271303'],[1,'#40331b28']])falloff.addColorStop(t,v);
    g.fillStyle=falloff;g.fillRect(0,0,pixels,sheet.height);
    let seed=113;
    const sample=()=>((seed=Math.imul(1664525,seed)+1013904223>>>0)/4294967296);
    g.fillStyle='#4b3a261d';
    for(let i=0;i<pixels;i++){
      const y=sample()**3*sheet.height;
      g.fillRect(sample()*pixels,i%3?sheet.height-y:y,1+sample()*3,.5+sample());
    }
    const map=new T.CanvasTexture(sheet);
    map.colorSpace=T.SRGBColorSpace;map.anisotropy=4;
    const mat=new T.MeshStandardMaterial({map,roughness:.57,metalness:.08,
      ...(backlit?{emissive:0xffffff,emissiveMap:map,emissiveIntensity:.48}:{})});
    return (x,y,z,turn=0)=>shape(plane,x,y,z,w,h,1,mat,0,turn);
  }
  const exitFace=enamel(.62,.2,384,'#066747',(g,write)=>{
    const white='#e7f2de';
    for(const [i,s] of [...'安全出口'].entries())write(s,237+i*99,99,83,white);
    // A small door and running figure, printed into the lens, not an emoji.
    g.strokeStyle=g.fillStyle=white;g.lineJoin='round';g.lineWidth=8;
    g.beginPath();g.moveTo(88,164);g.lineTo(36,164);g.lineTo(36,35);
    g.lineTo(110,35);g.lineTo(110,52);g.stroke();
    g.beginPath();g.arc(105,63,11,0,2*Math.PI);g.fill();
    g.lineWidth=13;
    for(const path of [[[61,101],[78,79],[100,87],[123,101],[150,96]],
                       [[101,85],[88,115],[114,122],[132,162]],
                       [[88,115],[73,139],[48,137]]]){
      g.beginPath();for(const [x,y] of path)g.lineTo(x,y);g.stroke();
    }
  },true);
  function exit(x,y,wall,front){
    box(x,y,wall+front*.036,.645,.225,.077,lip);
    box(x,y+.116,wall+front*.042,.658,.012,.087,zinc);
    exitFace(x,y,wall+front*.078,front<0?Math.PI:0);
  }
  function wayfinding(bridgeZ,H){
    // One double-sided 2.20 m extrusion instead of two repeated 4.35 m
    // billboards. The wire anchors span between actual roof trusses.
    const x0=.84,y=5.68,z=-1.36,pitch=(hall.d-.84)/6;
    const legend=enamel(2.166,.461,1024,'#d5d3bf',(g,write)=>{
      g.fillStyle=hall.accent;g.fillRect(0,0,37,461);
      write(hall.code,339,230,278,ink,true);
      g.fillStyle='#505852';g.fillRect(604,75,6,311);
      [...hall.name].forEach((letter,i)=>write(letter,839+351*i,230,243));
    });
    box(0,y,z,2.2,.49,.064,lip);
    for(const s of [-1,1]){
      const x=x0*s;
      box(x,H-.18,-pitch/2,.054,.083,pitch+.07,lip);
      box(x,H-.244,z,.11,.05,.125,zinc);
      beam(x,H-.24,z,x,y+.24,z,.009,lip);
      cyl(x,y+.324,z,.017,.126,zinc);
      box(x,y+.263,z,.105,.045,.062,seal);
      box(0,y+s*.241,z,2.217,.016,.081,zinc);
      box(s*1.1,y,z,.021,.48,.079,zinc);
      legend(0,y,z+s*.035,s>0?0:Math.PI);
      for(const end of [-1,1])for(const row of [-1,1]){
        cyl(end*1.04,y+row*.187,z+s*.038,.011,.009,lip,Math.PI/2);
      }
    }
    // The secondary ID belongs on the shutter head, not mid-air.
    const head=-hall.d/2+.615;
    const station=enamel(.64,.33,256,'#434b4b',(_,write)=>write(hall.code,320,165,235,'#d4d0bd',true));
    box(-2.15,5.35,head+.009,.662,.353,.024,seal);
    station(-2.15,5.35,head+.024);
    // Preserve the existing five-tonne designation. Centre the plate in a
    // single web bay, where it can be bolted without covering stiffeners.
    const load=enamel(1.02,.409,512,'#d39b42',(g,write)=>{
      g.strokeStyle='#40311c';g.lineWidth=6;g.strokeRect(18,18,984,373);
      write('5 t',307,204,310,'#29261f',true);
      write(hall.code,768,204,167,'#342d1e',true);
    });
    box(1.44,H-1.08,bridgeZ+.99,1.045,.429,.024,'#805626');
    load(1.44,H-1.08,bridgeZ+1.005);
    for(const s of [-1,1])for(const t of [-1,1])
      cyl(1.44+s*.456,H-1.08+t*.144,bridgeZ+1.008,.014,.009,lip,Math.PI/2);
  }
  return {exit,wayfinding};
}

// Shop identification, load and local equipment information have different
// scale, placement and typography. Not a replacement for exit or hazard signs.
const identificationCache=new WeakMap();
function identificationFace(api,w,h,texels,role,{code,title='',sub='',tone='#395055',paper='#dadbd0'}){
  let cache=identificationCache.get(api);
  if(!cache){cache=new Map();identificationCache.set(api,cache);}
  const key=[role,w,h,code,title,sub,tone,paper].join('|');
  let cover=cache.get(key);
  if(!cover){
    const canvas=document.createElement('canvas');
    canvas.width=texels;canvas.height=Math.round(texels*h/w);
    const g=canvas.getContext('2d'),W=w*1000,H=h*1000;
    g.save();g.scale(canvas.width/W,canvas.height/H);
    g.fillStyle=paper;g.fillRect(0,0,W,H);
    // Stamped edges only – no self-illumination, gradient glow or colour block.
    g.strokeStyle='#68716c83';g.lineWidth=role==='header'?3:1.35;
    g.strokeRect(.013*W,.045*H,.974*W,.91*H);
    const ink='#253432';
    function write(value,x,y,size,color=ink,family='zh',weight=600,align='left'){
      g.font=family==='lat'
        ?weight+' '+size+'px "DIN Alternate","Arial Narrow",Arial,sans-serif'
        :weight+' '+size+'px "PingFang SC","Microsoft YaHei","Noto Sans CJK SC",sans-serif';
      g.textAlign=align;g.textBaseline='middle';g.fillStyle=color;
      g.fillText(value,x,y);
    }
    if(role==='header'){
      g.fillStyle=tone;g.fillRect(37,61,11,H-122);
      write(code,143,H*.495,254,tone,'lat',700);
      g.fillStyle='#929b91';g.fillRect(660,99,3,H-198);
      write(title,744,H*.409,225,ink,'zh',600);
      write(sub,752,H*.775,67,'#45534e','lat',500);
    }else if(role==='wall'){
      write(code,W*.5,H*.405,148,tone,'lat',700,'center');
      g.fillStyle='#8e988f';g.fillRect(W*.24,H*.635,W*.52,1.7);
      write(title,W*.5,H*.78,43,ink,'zh',500,'center');
    }else if(role==='capacity'){
      write('5 t',W*.16,H*.536,208,'#392f23','lat',700);
      g.fillStyle='#7b623c';g.fillRect(W*.675,H*.185,2,H*.63);
      write(code,W*.72,H*.56,87,'#483928','lat',600);
    }else if(role==='equipment'){
      g.fillStyle=tone;g.fillRect(22,32,7,H-64);
      write(code,68,H*.53,101,tone,'lat',700);
      g.fillStyle='#889084';g.fillRect(W*.30,H*.24,2,H*.52);
      write(title,W*.37,H*.54,87,ink,'zh',600);
    }
    g.restore();
    const map=new T.CanvasTexture(canvas);map.colorSpace=T.SRGBColorSpace;map.anisotropy=4;
    const geometry=new T.PlaneGeometry();geometry.name='Painted identification · '+role+' '+code;
    const material=new T.MeshStandardMaterial({map,roughness:.68,metalness:.04,envMapIntensity:.47});
    material.name='Non-emitting engraved paint, '+role;
    cover={geometry,material};cache.set(key,cover);
  }
  return (x,y,z,turn=0)=>api.shape(cover.geometry,x,y,z,w,h,1,cover.material,0,turn);
}
const shopIdentity={
  A1:{sub:'MACHINING SHOP',short:'机加工',tone:'#30505a',paper:'#dce0d6'},
  A3:{sub:'PAINT SHOP',short:'涂装',tone:'#435950',paper:'#deded4'},
  B1:{sub:'ASSEMBLY SHOP',short:'装配',tone:'#304b50',paper:'#dce0d5'},
  B2:{sub:'WAREHOUSE / LOGISTICS',short:'仓储',tone:'#43504d',paper:'#dedbd0'},
};
function installShopIdentification(api,hall,bridgeZ,H){
  const {box:b,cyl:c,beam}=api, spec=shopIdentity[hall.code],w=2.37,h=.55,z=-1.36;
  const y=Math.min(5.82,H-2.18),bay=(hall.d-.84)/6,steel='#5a625f',edge='#77807a',dark='#394144';
  const shop=identificationFace(api,w,h,1350,'header',{...spec,code:hall.code,title:hall.name});
  b(0,y,z,w+.032,h+.029,.074,dark);
  for(const signSide of [-1,1]){
    shop(0,y,z+signSide*.039,signSide>0?0:Math.PI);
    for(const x of [-1,1])for(const dy of [-.21,.21])
      c(x*(w/2-.027),y+dy,z+signSide*.042,.009,.008,edge,Math.PI/2,0,0,.009,8);
  }
  // A pair of restrained supports tied to the existing two truss bays.
  for(const x of [-.920,.920]){
    b(x,H-.17,-bay/2,.064,.076,bay+.14,steel);
    b(x,H-.247,z,.095,.052,.11,edge);
    beam(x,H-.25,z,x,y+.309,z,.012,dark);
    b(x,y+.292,z,.103,.038,.085,steel);
  }
  // Small locator against the actual rear shutter header (not a 2nd banner).
  const face=-hall.d/2+.615;
  const wall=identificationFace(api,.643,.30,528,'wall',{...spec,code:hall.code,title:spec.short});
  b(-2.11,5.35,face+.019,.669,.315,.031,dark);
  wall(-2.11,5.35,face+.037);
  for(const dx of [-.304,.304])c(-2.11+dx,5.35,face+.040,.007,.009,edge,Math.PI/2,0,0,.007,8);
  // Existing "05 T" equivalent, confined to one band of the bridge web.
  const load=identificationFace(api,1.05,.365,672,'capacity',{code:hall.code,paper:'#d6a658'});
  const bx=1.44,by=H-1.08,bz=bridgeZ+1.02;
  b(bx,by,bz,1.074,.392,.026,'#72593d');
  load(bx,by,bz+.016);
  for(const dx of [-.504,.504])for(const dy of [-.15,.15])
    c(bx+dx,by+dy,bz+.019,.009,.008,'#6f5d49',Math.PI/2,0,0,.009,8);
}
// Retain the P1/P2/P3 labels and wording, now a single painted machine tag.
export function addA3ProcessTag(api,x,y,z,code,title){
  const {box:b,cyl:c}=api;
  const face=identificationFace(api,.965,.222,672,'equipment',{code,title,tone:'#40574e',paper:'#dadbd0'});
  b(x,y,z,.994,.248,.024,'#56605c');
  face(x,y,z+.014);
  for(const dx of [-.462,.462])c(x+dx,y,z+.016,.006,.007,'#697370',Math.PI/2,0,0,.006,8);
}

  // A1 and B1 keep a continuous service layer above the full-width bridge.
  // Their old generic 570 mm trunks and three lines intersected both yellow
  // girders. This depiction fixes the spatial layering, not a real plant
  // design or clearance certification. Nothing extends down to the aisle.
  function assemblyServices(api,signSide,H,d,steel,zinc){
    const {box:b,cyl:c,beam:l}=api;
    const D=d/2,pitch=(d-.84)/6,x=signSide*4.40,flat=H-.374,edge=D-.32;
    const clips='#788489',collar='#708086',fold='#929c9e';
    const stages=[-edge,-2*pitch,-pitch,0,pitch,2*pitch,edge];
    // Folded rectangular trunk: discrete sections and continuous end caps.
    // The route is continuous on both sides of the two bridge girders,
    // rather than cutting a hole around the displayed crane location.
    for(let j=0;j+1<stages.length;j++){
      const z=(stages[j]+stages[j+1])/2,span=stages[j+1]-stages[j]-.012;
      b(x,flat,z,1.072,.282,span,'metal');
      b(x+signSide*.513,flat-.097,z,.041,.027,span,fold);
    }
    for(let j=1;j<stages.length-1;j++){
      const z=stages[j];
      b(x,flat,z,1.118,.315,.058,collar);
      b(x,flat,z-.035,1.096,.302,.023,fold);
    }
    for(const direction of [-1,1]){
      b(x,flat,direction*(edge+.053),1.132,.315,.145,steel);
      b(x,flat,direction*(edge+.158),1.229,.365,.095,clips);
    }
    for(const z of [-9.82,-2.51,4.63,10.52]){
      const face=flat-.148;
      b(x+signSide*.116,face,z,.581,.051,.768,collar);
      b(x+signSide*.116,face-.027,z,.472,.019,.658,'grill');
      for(const j of [-1,1])b(x+signSide*.116+j*.249,face-.032,z,.025,.014,.694,fold);
    }
    // Three original service routes gathered onto a single narrow service
    // trapeze at the existing truss stations. Nothing borrows the crane rail.
    for(let j=0;j<3;j++){
      const u=signSide*(2.72+j*.305),y=H-.394-(j===2?.045:0),r=j===1?.076:.06;
      l(u,y,-edge,u,y,edge,r,j===1?'#9f563e':'metal');
      for(const z of [stages[1],stages[2],stages[3],stages[4],stages[5]])c(u,y,z,r+.025,.073,clips,Math.PI/2);
      for(const end of [-1,1])c(u,y,end*(edge+.034),r+.026,.119,steel,Math.PI/2);
    }
    for(const z of stages.slice(1,-1)){
      // Load through the roof lower chord; the sides of the duct and the
      // enclosed pipes keep their own visible support shoes.
      const chord=H-.135;
      b(signSide*3.927,H-.18,z,2.67,.072,.115,steel);
      for(const u of [signSide*2.69,x+signSide*.598]){
        b(u,chord+.010,z,.119,.029,.172,zinc);
        l(u,chord-.006,z,u,H-.514,z,.014,clips);
      }
      for(const a of [-1,1]){
        const u=x+a*.583;
        l(u,H-.178,z,u,flat-.170,z,.013,zinc);
        b(x+a*.51,flat-.158,z,.173,.049,.104,steel);
      }
      b(signSide*3.002,H-.508,z,.89,.051,.109,steel);
    }
  }

  // The A2 north infill sits against the original opaque rear wall only.
  // Folded modules locate to the existing column grid and shutter header.
  // This is an authored finish, not a new opening, egress or fire-rating.
  function a2NorthInfill(api,w,d){
    const z=-d/2+.119,X=w/2,vertices=[],colors=[],index=[];
    const c=new T.Color();
    function quad(A,B,C,D,tone,gain=1){
      const i=vertices.length/3;
      c.set(tone).multiplyScalar(gain);
      for(const v of [A,B,C,D]){
        vertices.push(...v);colors.push(c.r,c.g,c.b);
      }
      index.push(i,i+1,i+2,i,i+2,i+3);
    }
    function box(x0,x1,y0,y1,z0,z1,ink){
      quad([x0,y0,z1],[x1,y0,z1],[x1,y1,z1],[x0,y1,z1],ink);
      quad([x0,y1,z1],[x1,y1,z1],[x1,y1,z0],[x0,y1,z0],ink,.94);
      quad([x0,y0,z0],[x1,y0,z0],[x1,y0,z1],[x0,y0,z1],ink,.84);
      quad([x0,y0,z0],[x0,y0,z1],[x0,y1,z1],[x0,y1,z0],ink,.88);
      quad([x1,y0,z1],[x1,y0,z0],[x1,y1,z0],[x1,y1,z1],ink,.96);
    }
    function panel(left,right,low,high,tint,gain){
      // The rebates are modeled folds, not mapped stripes. Panel depth is
      // at most 35 mm and the shadows locate to the low-profile steel edge.
      const depth=[0,.006,.029,.035,.035,.025,.006,0];
      const a=[left,left+.014,left+.032,left+.046,right-.046,right-.031,right-.014,right];
      const tone=[.85,.93,.98,1,.95,.87,.82];
      for(let i=0;i<a.length-1;i++){
        const x=a[i],u=a[i+1],A=z+.006+depth[i],B=z+.006+depth[i+1];
        quad([x,low,A],[u,low,B],[u,high,B],[x,high,A],tint,gain*tone[i]);
      }
      quad([left,high,z+.006],[right,high,z+.006],[right,high,z+.037],[left,high,z+.037],tint,.82*gain);
    }
    // These cut lines correspond to the existing shut rolling leaf and
    // the separate green single-leaf mark. There is no new door graphic.
    const cuts=[[-X+.31,-5.48,2.23],[-5.48,-3.72,3.28],[-3.72,-2.73,2.23],
      [-2.73,2.73,5.67],[2.73,X-.31,2.23]];
    const bay=w/7,high=8.18;
    for(let j=0;j<7;j++){
      const lo=-X+j*bay+.149,hi=-X+(j+1)*bay-.148;
      for(const [a,b,start] of cuts){
        const x0=Math.max(a,lo),x1=Math.min(b,hi),span=x1-x0;
        if(span<.12)continue;
        const n=Math.max(1,Math.ceil(span/1.27));
        for(let k=0;k<n;k++){
          const l=x0+span*k/n+.005,r=x0+span*(k+1)/n-.005;
          const tint=['#c8cdcc','#ced2cf','#cbd0cf','#c6cecf'][(j*3+k*19)%4];
          panel(l,r,Math.max(start,4.124),high,tint,1);
          if(start<4.1){
            panel(l,r,start,4.087,['#d2d1c9','#cbceca','#ced0cb'][(j+k)%3],.94);
          }
        }
        if(start<4.09)box(x0+.007,x1-.007,4.094,4.124,z+.001,z+.049,'#9da6a6');
        box(x0+.005,x1-.005,high+.002,high+.061,z+.004,z+.049,'#9ca7aa');
      }
    }

    // Leave the original shutter leaf, gearbox and signs in place. A cap
    // folds over the existing head, with real returns and upper tie plates.
    const head=-d/2+.34,capFront=head+.275;
    box(-2.735,2.735,5.577,5.629,head-.241,capFront+.013,'#6c7a83');
    box(-2.719,2.719,5.560,5.591,capFront-.022,capFront+.018,'#a1afb2');
    for(const t of [-1,1]){
      const x=2.454*t;
      box(x-.191,x+.191,5.631,6.057,z+.012,z+.076,'#78858a');
      const u=x-t*.071;
      box(u-.072,u+.072,5.616,5.936,z+.072,head+.054,'#62737c');
      for(const y of [5.737,5.975]){
        box(x-.039,x+.039,y-.039,y+.039,z+.075,z+.103,'#525f65');
      }
      const h=2.65*t;
      box(h-.045,h+.045,5.287,5.576,head-.02,capFront+.005,'#54636b');
    }
    const g=new T.BufferGeometry();g.name='A2 envelope / north infill and shutter head';
    g.setAttribute('position',new T.Float32BufferAttribute(vertices,3));
    g.setAttribute('color',new T.Float32BufferAttribute(colors,3));
    g.setIndex(index);g.computeVertexNormals();
    const finish=new T.MeshStandardMaterial({vertexColors:true,roughness:.67,metalness:.055,envMapIntensity:.49});
    api.shape(g,0,0,0,1,1,1,finish);
  }

// A1-only static shop display. The bridge still occupies its original span
// and parking station. The outer end trucks sit on the two actual runways;
// the under-running trolley uses the two lower flanges. No moving controls,
// load path calculation, gear specification or operational claim.
function a1StandingBridge(api,hall,H,z){
  const {box:b,cyl:c,beam:l}=api;
  const span=hall.w*.97,run=hall.w/2-.62,t=-6,half=Math.PI/2;
  const web='#b4813f',webWarm='#c18c42',rolled='#875b30',
    folded='#a77436',plate='#626963',shaft='#363f3d',shine='#96988a',tread='#414845';
  const railTop=H-1.515,flangeTop=H-1.478;

  for(const d of [-.76,.76]){
    const q=z+d;
    // One closed web joins the distinct upper/lower rolled flanges. End
    // truck connections are separate from the stationary building rails.
    b(0,H-1.072,q,span,.757,.385,web);
    b(0,H-.657,q,span,.09,.489,webWarm);
    b(0,H-.713,q,span,.036,.416,rolled);
    b(0,H-1.524,q,span,.092,.579,folded);
    b(0,H-1.571,q,span,.040,.528,rolled);
    b(0,H-1.491,q,span,.026,.504,shine);
    for(let i=-8;i<=8;i++){
      const x=i*2.34+.44;
      for(const u of [-1,1]){
        b(x,H-1.081,q+u*.205,.077,.724,.075,folded);
        // Stiffener web ties into the dark lower flange instead of reading
        // as a colored stripe drawn all the way through the girder.
        b(x,H-1.421,q+u*.226,.128,.043,.120,rolled);
      }
    }
    for(const x of [-13.44,12.61])for(const u of [-1,1]){
      b(x,H-1.065,q+u*.218,.284,.557,.036,folded);
      for(const a of [-.090,.090])for(const k of [-.177,0,.177])
        c(x+a,H-1.065+k,q+u*.242,.014,.013,rolled,half,0,0,.014,8);
    }
  }

  // Behind the existing painted capacity plate, not a new marking.
  for(const x of [1.044,1.836])b(x,H-1.08,z+.984,.087,.288,.068,rolled);
  for(const sign of [-1,1]){
    const x=sign*run;
    // Wheels' lowest points rest on the existing .075 m rail. End plates
    // catch both girder webs within the original wall bay.
    b(x,H-1.210,z,.498,.306,2.731,rolled);
    b(x,H-1.039,z,.565,.055,2.77,folded);
    for(const d of [-.76,.76]){
      b(x-sign*.280,H-1.004,z+d,.574,.688,.464,folded);
      b(x,H-1.391,z+d,.490,.061,.517,plate);
      c(x,railTop+.174,z+d,.174,.175,tread,0,0,half,.174,16);
      c(x-sign*.085,railTop+.174,z+d,.121,.072,plate,0,0,half,.121,16);
      c(x-sign*.152,railTop+.174,z+d,.058,.103,shine,0,0,half,.058,12);
    }
    for(const d of [-1.38,1.38]){
      b(x,H-1.216,z+d,.522,.225,.118,rolled);
      b(x,H-1.213,z+d*1.057,.275,.121,.077,shaft);
    }
  }

  // Four small independent runners bear on the inside lower flange
  // skirts. The lower cross cradle leaves an actual gap around its casing.
  for(const along of [-1,1]){
    const u=t+along*.812;
    b(u,H-1.706,z,.208,.209,1.671,folded);
    for(const d of [-1,1]){
      const q=z+d*.557;
      c(u,flangeTop+.092,q,.092,.097,tread,half,0,0,.092,14);
      c(u,flangeTop+.092,q-d*.059,.056,.042,plate,half,0,0,.056,12);
      b(u,H-1.610,q-d*.105,.186,.294,.092,folded);
      b(u,H-1.734,q-d*.165,.192,.063,.122,plate);
    }
  }
  for(const d of [-.402,.402]){
    b(t,H-1.800,z+d,1.805,.164,.121,rolled);
    b(t,H-1.714,z+d,1.815,.052,.165,folded);
  }
  b(t,H-1.947,z,.931,.129,.716,plate);
  c(t+.21,H-2.066,z,.238,.681,shaft,0,0,half,.238,20);
  c(t-.164,H-2.066,z,.246,.071,plate,0,0,half,.246,20);
  c(t+.598,H-2.066,z,.201,.087,plate,0,0,half,.201,16);
  for(const m of [-.205,-.11,-.015,.08,.175,.27]){
    c(t+m,H-2.066,z,.253,.023,plate,0,0,half,.253,16);
  }
  b(t-.514,H-2.049,z,.286,.339,.443,folded);
  b(t-.527,H-1.861,z,.308,.045,.469,webWarm);
  for(const q of [-.099,.099]){
    l(t-.328,H-2.101,z+q,t-.328,H-3.202,z+q,.012,shaft);
    l(t+.301,H-2.124,z+q,t+.301,H-3.202,z+q,.012,shaft);
  }
  // Keep the original lower block's height and occupied marker, without
  // adding a payload or any represented operation.
  for(const d of [-.174,.174])b(t,H-3.382,z+d,1.106,.452,.128,folded);
  b(t,H-3.109,z,.750,.136,.450,plate);
  b(t,H-3.552,z,.904,.079,.429,rolled);
  for(let i=-2;i<=2;i++)b(t+i*.176,H-3.380,z+.243,.079,.427,.019,shaft,0,0,.40);
}

// A2 only. The stationary bridge occupies both existing beam rows. Keep it
// and the longitudinal services as complete solids, but route the illustrated
// service envelopes above the crossing and below the unchanged roof chord.
// This is scene geometry only, not a real pipe, duct or crane specification.
function a2CeilingServiceCrossover(api,H,D,bridgeZ,steel){
  const {box:b,cyl:c,beam:l,shape}=api;
  const straight=H-1.37,line=H-1.4;
  // [z relative to bridge, rise, wide, tall]. The broader upper section is
  // a folded shape with tapered entry then exit; it is not a floating decal.
  const rail=[[-3.43,0,.8,.57],[-3.18,.06,.842,.544],[-1.96,.915,1.43,.31],
    [-1.65,.98,1.47,.29],[1.78,.98,1.47,.29],[2.03,.915,1.43,.31],
    [3.26,.06,.842,.544],[3.51,0,.8,.57]].map(([z,r,w,h])=>[z+bridgeZ,r,w,h]);
  const [near]=rail[0], [far]=rail[rail.length-1];
  const section=z=>{
    if(z<=near||z>=far)return [0,.8,.57,0,0];
    const i=rail.findIndex(row=>z<=row[0]),[a,r0,w0,h0]=rail[i-1],[b,r1,w1,h1]=rail[i];
    const f=(z-a)/(b-a);
    return [r0+f*(r1-r0),w0+f*(w1-w0),h0+f*(h1-h0),Math.atan2(r1-r0,b-a),
      Math.atan2(r1-r0+(h0-h1)/2,b-a)];
  };
  const pt=rail.map(([z,r,w,h])=>[
    [-w/2,straight+r-h/2,z],[w/2,straight+r-h/2,z],
    [w/2,straight+r+h/2,z],[-w/2,straight+r+h/2,z]
  ]);
  const vertices=[],uvs=[];
  const tri=(a,b,c,axis)=>{
    for(const q of [a,b,c]){vertices.push(...q);uvs.push(axis===1?q[1]:q[0],axis===2?q[1]:q[2]);}
  };
  for(let j=0;j<pt.length-1;j++)for(let k=0;k<4;k++){
    const n=(k+1)%4,axis=k%2;
    tri(pt[j][k],pt[j][n],pt[j+1][n],axis);
    tri(pt[j][k],pt[j+1][n],pt[j+1][k],axis);
  }
  const a=pt[0],f=pt[pt.length-1];
  tri(a[0],a[2],a[1],2);tri(a[0],a[3],a[2],2);
  tri(f[0],f[1],f[2],2);tri(f[0],f[2],f[3],2);
  const folded=new T.BufferGeometry();
  folded.name='A2 folded ceiling bypass';
  folded.setAttribute('position',new T.Float32BufferAttribute(vertices,3));
  folded.setAttribute('uv',new T.Float32BufferAttribute(uvs,2));folded.computeVertexNormals();
  return side=>{
    const x=side*4.32;
    // Original straight ends meet the custom profile at exactly the same
    // cross section. All unchanged pipe colours and fixture z positions.
    b(x,straight,(near-D)/2,.8,.57,near+D,'metal');
    shape(folded,x,0,0,1,1,1,'metal');
    b(x,straight,(far+D)/2,.8,.57,D-far,'metal');
    for(let z=-11;z<=11;z+=2.2){
      const [y,w,h,,floorAngle]=section(z);
      b(x,straight+y,z,w+.06,h+.06,.056,steel);
      b(x,straight+y-h/2-.015,z,.57,.056,.95,'grill',-floorAngle);
    }
    // The existing thin screen/hood hanger rods pass at local x ±3.459.
    // Only over the raised segment jog all three pipes together inboard;
    // maintain their original separation and connect to the old ends.
    const drift=z=>.09*Math.max(0,Math.min(1,(z-near)/.25,(far-z)/.25));
    for(let j=0;j<3;j++){
      const X=side*(2.8+.29*j),t=j===1?'#b44935':'metal';
      const path=[[-D,0],...rail,[D,0]];
      for(let k=1;k<path.length;k++){
        const [z,r]=path[k-1],[Z,R]=path[k];
        l(X-side*drift(z),line+r,z,X-side*drift(Z),line+R,Z,.08,t);
      }
      for(let z=-10;z<=10;z+=4){
        const [r,,,a]=section(z);
        c(X-side*drift(z),line+r,z,.103,.105,steel,Math.PI/2-a);
      }
    }
  };
}

// The painted splash zone still uses the original wall boxes. Paint, dried
// wash residue and the grey floor contact are calculated in room metres, so
// one wide bay and a narrow pilaster retain the same physical wear scale.
function splashCoat(tint){
  const coat=new T.MeshStandardMaterial({name:'Hall / washable steel-blue lower wall',
    color:tint,roughness:.63,metalness:0,envMapIntensity:.48});
  coat.userData.hallSplash=true;
  coat.customProgramCacheKey=()=> 'industrial-splash-coat-v1';
  coat.onBeforeCompile=shader=>{
    shader.vertexShader='varying vec3 vSplashP;\n'+shader.vertexShader.replace('#include <begin_vertex>',`
      #include <begin_vertex>
      vec4 splashP=vec4(transformed,1.);
      #ifdef USE_INSTANCING
        splashP=instanceMatrix*splashP;
      #endif
      vSplashP=splashP.xyz;
    `);
    shader.fragmentShader='varying vec3 vSplashP;\n'+shader.fragmentShader
      .replace('#include <color_fragment>',`
        #include <color_fragment>
        float splashU=dot(vSplashP.xz,vec2(.87,-.92));
        float splashCloud=.54*sin(splashU*.63)+.30*sin(splashU*2.35+.7*sin(splashU*1.15))
                         +.16*sin(splashU*8.19);
        float splashLine=.18+.047*splashCloud;
        float floorResidue=(1.-smoothstep(.021,splashLine,vSplashP.y))*(.63+.22*splashCloud);
        float floorContact=1.-smoothstep(.004,.035,vSplashP.y);
        float washPass=.5+.5*sin(splashU*5.41+.84*sin(splashU*.97));
        float washWear=washPass*(1.-smoothstep(.15,1.23,vSplashP.y))*.48;
        diffuseColor.rgb=mix(diffuseColor.rgb*(1.+.042*splashCloud),vec3(.12,.111,.098),.23*floorResidue);
        diffuseColor.rgb*=1.-.16*floorContact;
      `)
      .replace('#include <roughnessmap_fragment>',`
        #include <roughnessmap_fragment>
        roughnessFactor=clamp(roughnessFactor+.20*floorResidue+.07*washWear+.031*splashCloud,.55,.82);
      `);
  };
  return coat;
}

// B1 side clerestories are frosted daylight panes, not electric fixtures.
// Use only the hue and relative brightness of the active exterior/room haze:
// the existing time-of-day controller updates that colour in both scenes.
// The original opaque basic material class and box transforms keep the same
// shadow/collision behavior. No change to room illumination or roof panes.
function assemblySideGlazing(){
  const day=new T.Color('#c4d1d3'),warm=new T.Color('#d8c3ae'),blue=new T.Color('#526878');
  const pane=new T.MeshBasicMaterial({name:'B1 side clerestory / diffuse glazing',
    color:day,toneMapped:false});
  let lastR=NaN,lastG=NaN,lastB=NaN;
  pane.onBeforeRender=(_renderer,scene)=>{
    const sky=scene.fog?.color;
    if(!sky){
      if(!Number.isNaN(lastR))pane.color.copy(day);
      lastR=lastG=lastB=NaN;
      return;
    }
    const r=sky.r,g=sky.g,b=sky.b;
    if(r===lastR&&g===lastG&&b===lastB)return;
    lastR=r;lastG=g;lastB=b;
    const l=.2126*r+.7152*g+.0722*b;
    const light=T.MathUtils.clamp((l-.20)/.43,0,1);
    const warmth=T.MathUtils.clamp((r-b)*1.10,0,.68);
    pane.color.copy(day).lerp(warm,warmth).lerp(blue,1-light);
  };
  return pane;
}

// The original two strips and opaque carrier remain the same dimensions.
// Only the visual lens/casing change; the separately positioned hall lights
// and their power, colour and aim are untouched.
function ceilingFixture(){
  const vertex=shader=>{
    shader.vertexShader='varying vec2 vFixtureUV;varying float vFixtureBroad;\n'+shader.vertexShader
      .replace('#include <begin_vertex>',`
        #include <begin_vertex>
        vFixtureUV=uv;
        vFixtureBroad=abs(normal.y);
      `);
  };
  const vary='varying vec2 vFixtureUV;varying float vFixtureBroad;\n';
  const housing=new T.MeshStandardMaterial({name:'Ceiling strip / non-emitting folded housing',
    color:'#576166',roughness:.62,metalness:.19,envMapIntensity:.50});
  housing.customProgramCacheKey=()=> 'ceiling-strip-fold-v1';
  housing.onBeforeCompile=shader=>{
    vertex(shader);
    shader.fragmentShader=vary+shader.fragmentShader.replace('#include <color_fragment>',`
      #include <color_fragment>
      // Width .42 m and length 2.87 m on the original carrier.
      vec2 foldedEdge=min(vFixtureUV,1.-vFixtureUV)*vec2(2.87,.42);
      float returnDist=min(foldedEdge.x,foldedEdge.y);
      float rim=(1.-smoothstep(.005,.028,returnDist))*vFixtureBroad;
      float turn=(smoothstep(.005,.014,returnDist)-smoothstep(.018,.032,returnDist))*vFixtureBroad;
      diffuseColor.rgb*=1.+.24*turn-.15*rim;
    `).replace('#include <roughnessmap_fragment>',`
      #include <roughnessmap_fragment>
      roughnessFactor+=.045*rim-.082*turn;
    `);
  };
  // The previous fixtures already had a bright MeshBasic face. Retain that
  // exact model (no added emissive intensity, geometry or actual lights).
  const lens=new T.MeshBasicMaterial({name:'Ceiling strip / opal prismatic diffuser',
    color:'#fffef3',toneMapped:false});
  lens.customProgramCacheKey=()=> 'ceiling-strip-opal-v1';
  lens.onBeforeCompile=shader=>{
    vertex(shader);
    shader.fragmentShader=vary+shader.fragmentShader.replace('#include <color_fragment>',`
      #include <color_fragment>
      float fuseEnd=min(vFixtureUV.x,1.-vFixtureUV.x)*2.8;
      float cap=smoothstep(.003,.038,fuseEnd);
      float across=abs(2.*vFixtureUV.y-1.);
      float prismaticFade=1.-smoothstep(.18,.60,fwidth(vFixtureUV.y)*26.);
      float ribs=.5+.5*cos(6.2831853*26.*vFixtureUV.y);
      float face=1.-.11*smoothstep(.61,.988,across)-.022*ribs*prismaticFade;
      diffuseColor.rgb*=mix(.90,face,vFixtureBroad)*mix(.68,1.,cap);
    `);
  };
  return {housing,lens};
}

  // Fixed B1 teaching silhouette: the original ropes end at their lower
  // block. Show the seated swivel and single forged hook, without a load,
  // motor state, movement, new warning label or operating control.
  function b1DisplayHook(api,x,y,z){
    const xyz=[],normal=[],colors=[],indices=[],tint=new T.Color();
    function merge(g,ink,x=0,y=0,z=0){
      const base=xyz.length/3,p=g.attributes.position,n=g.attributes.normal;
      tint.set(ink);
      for(let i=0;i<p.count;i++){
        xyz.push(p.getX(i)+x,p.getY(i)+y,p.getZ(i)+z);
        normal.push(n.getX(i),n.getY(i),n.getZ(i));
        colors.push(tint.r,tint.g,tint.b);
      }
      if(g.index)for(const q of g.index.array)indices.push(q+base);
      else for(let i=0;i<p.count;i++)indices.push(base+i);
      g.dispose();
    }
    const path=new T.Shape();
    path.moveTo(-.069,-.106);
    path.bezierCurveTo(-.082,-.226,-.275,-.350,-.231,-.519);
    path.bezierCurveTo(-.203,-.651,-.060,-.705,.093,-.668);
    path.bezierCurveTo(.255,-.633,.356,-.510,.345,-.379);
    path.bezierCurveTo(.343,-.313,.303,-.269,.247,-.267);
    path.bezierCurveTo(.252,-.331,.238,-.412,.171,-.468);
    path.bezierCurveTo(.089,-.524,-.022,-.521,-.063,-.458);
    path.bezierCurveTo(-.087,-.409,-.052,-.347,-.016,-.309);
    path.bezierCurveTo(.042,-.259,.066,-.217,.069,-.106);
    path.closePath();
    const forging=new T.ExtrudeGeometry(path,{depth:.088,bevelEnabled:true,
      bevelThickness:.024,bevelSize:.021,bevelSegments:1,curveSegments:5,steps:1}).translate(0,0,-.044);
    merge(forging,'#9a6332');
    const collar=(r,b,h,cy,c)=>merge(new T.CylinderGeometry(r,b,h,12),c,0,cy);
    // Closely seated swivel stack. Enter the original box by 25 mm, with
    // no exposed spacer or fictional load between swivel and bottom plate.
    collar(.146,.141,.057,-.003,'#59605b');
    collar(.113,.104,.076,-.058,'#747975');
    collar(.081,.072,.069,-.112,'#525a57');
    const a=new T.Vector3(.041,-.233,0),b=new T.Vector3(.287,-.316,0),delta=b.clone().sub(a);
    const gate=new T.BoxGeometry(delta.length(),.034,.071);
    gate.rotateZ(Math.atan2(delta.y,delta.x));gate.translate(...a.clone().lerp(b,.5).toArray());
    merge(gate,'#8b9590');
    merge(new T.CylinderGeometry(.034,.034,.105,8).rotateX(Math.PI/2),'#5d6760',.050,-.236);
    const g=new T.BufferGeometry();
    g.name='B1 bridge / static forged-hook exhibit';
    g.userData.doorFinishOnly=true;
    for(const [name,v] of [['position',xyz],['normal',normal],['color',colors]])
      g.setAttribute(name,new T.Float32BufferAttribute(v,3));
    g.setIndex(indices);
    // Opaque appearance and depth, but leave the old authored shadow
    // pass as it was. All additions sit above the original walk volume.
    const m=new T.MeshStandardMaterial({vertexColors:true,roughness:.54,metalness:.36,
      envMapIntensity:.59,transparent:true,opacity:1,depthWrite:true});
    api.shape(g,x,y,z,1,1,1,m,0,.35);
  }

  // Just the front east A2 aisle column. The four original warning
  // stripes stay at their actual heights; show a continuous folded jacket
  // rather than stacked black protrusions. No impact rating or switch.
  function a2ColumnFootJacket(api,x,z,yellow,black){
    const side=[[-.185,-.229],[-.107,-.229],[-.073,-.218],[.073,-.218],
      [.107,-.229],[.185,-.229],[.229,-.185],[.229,-.109],[.211,-.075],
      [.211,.075],[.229,.109],[.229,.185],[.185,.229],[.107,.229],
      [.073,.218],[-.073,.218],[-.107,.229],[-.185,.229],[-.229,.185],
      [-.229,.109],[-.211,.075],[-.211,-.075],[-.229,-.109],[-.229,-.185]];
    const breaks=[.002,.12,.28,.52,.68,.92,1.08,1.32,1.48,1.538];
    const p=[],rgb=[],idx=[],ink=new T.Color();
    function point(k,y){
      p.push(side[k][0],y,side[k][1]);rgb.push(ink.r,ink.g,ink.b);
    }
    for(let row=0;row<breaks.length-1;row++){
      const low=breaks[row],high=breaks[row+1];
      for(let j=0;j<side.length;j++){
        const k=(j+1)%side.length,a=p.length/3;
        const finish=j%6===5?.77:j%6===1||j%6===3?.87:j%6===2?.92:1;
        ink.set(row%2?black:yellow).multiplyScalar(finish);
        point(j,low);point(j,high);point(k,high);point(k,low);
        idx.push(a,a+1,a+2,a,a+2,a+3);
      }
    }
    const cap=T.ShapeUtils.triangulateShape(side.map(([u,v])=>new T.Vector2(u,v)),[]);
    for(const high of [false,true]){
      const a=p.length/3;ink.set(high?'#967735':'#9a702c');
      for(let i=0;i<side.length;i++)point(i,high?breaks.at(-1):breaks[0]);
      for(const [i,j,k] of cap)idx.push(a+i,a+(high?k:j),a+(high?j:k));
    }
    const g=new T.BufferGeometry();
    g.name='A2 front east column / folded fixed foot jacket';
    g.userData.doorFinishOnly=true;
    g.setAttribute('position',new T.Float32BufferAttribute(p,3));
    g.setAttribute('color',new T.Float32BufferAttribute(rgb,3));
    g.setIndex(idx);g.computeVertexNormals();
    const paint=new T.MeshStandardMaterial({vertexColors:true,roughness:.58,metalness:.28,
      envMapIntensity:.55,transparent:true,opacity:1,depthWrite:true});
    api.shape(g,x,0,z,1,1,1,paint);
    return new T.MeshStandardMaterial({colorWrite:false,depthWrite:false});
  }

  // Interior grid, roof trusses, runway, suspended services and wayfinding.
  // Hall-local Y is up. Leave a clear pedestrian aisle down the centre.
  function interior(api,hall,{a1TeachingPortal=false,b1TeachingPortal=false,b2TeachingPortal=null,a3TeachingPortal=null,staffWindowRight=null}={}){
    const {box:b,cyl:c,beam:l,sign,shade}=api;
    const {w,d,h,code,accent,name}=hall;
    const X=w/2,D=d/2,H=h-1;
    const daylightGlazing=code==='A1'?'a1-daylight-glazing':code==='B2'?'b2-daylight-glazing':code==='B1'?'b1-roof-daylight-glazing':code==='A2'?
      new T.MeshBasicMaterial({name:'A2 daylight glazing / optical only',color:0xfffef3,toneMapped:false}):'lamp';
    const sideGlazing=code==='B1'?assemblySideGlazing():code==='A3'?
      new T.MeshBasicMaterial({name:'A3 side clerestory / optical only',color:0xfffef3,toneMapped:false}):daylightGlazing;
    const plates=code==='A2'?weldingPlates(api,hall):null;
    const shopSigns=Object.hasOwn(shopIdentity,code);
    const steel='#4b555e',zinc='#89969e',white='#e1e5e0',tint='#385065',ochre='#e39821',black='#27323a';
    const plinth=splashCoat(tint),loadingPlinth=code==='A2'?splashCoat('#425561'):null;
    const overhead=ceilingFixture();
    const gantryCentre=-4.4;
    const a2Crossover=code==='A2'&&D>8?a2CeilingServiceCrossover(api,H,D,gantryCentre,steel):null;
    const ink=code==='A1'?api.a1FloorMark:code==='B2'?api.b2FloorMark:null;
    const floor=(x,z,sx,sz,m)=>ink?ink(x,z,sx,sz,m):b(x,.005,z,sx,.007,sz,m);
    for(const signSide of [-1,1]){
      const x=signSide*(X-.22),z=signSide*D;
      // Split the cladding at window sills so the light also enters the shadow pass.
      const sill=H-2.8;
      b(x,sill/2,0,.19,sill,d,'wall');
      b(x,H+.22,0,.19,1.56,d,'wall');
      b(x,1,0,.22,2,d,plinth);
      const loading=code==='A2'&&signSide===1;
      if(loading){
        weldDocks(api,hall,true);
        weldClerestory(api,hall,true);
        const {low,high}=weldBelt(hall);
        const bay=w/weldFront.bays;
        // The front is five bays across in the park and from inside the shop.
        for(let i=0;i<weldFront.bays;i++){
          const mid=-X+bay*(i+.5);
          if(!weldFront.doors.includes(i)){
            if(i){
              b(mid,low/2,z-.18,bay,low,.36,'wall');
              b(mid,(h+high)/2,z-.18,bay,h-high,.36,'wall');
            }else b(mid,h/2,z-.18,bay,h,.36,'wall');
            b(mid,1,z-.383,bay,2,.062,loadingPlinth);
          }
          const col=mid-bay/2;
          b(col,h/2,z-.45,.21,h,.24,steel);
          b(col,h/2,z-.61,.325,h,.081,tint);
          b(col,.27,z-.485,.379,.54,.396,'cement');
          // The shared fold, sill and daylight panes match the external scene.
        }
        // Personnel doors use the entrance and service-bay centres of the yard.
        const doors=doorFinishes(api);
        for(const door of [-2*bay,1.73*bay]){
          const double=door<0,width=double?2.8:1.66;
          b(door,1.45,z-.446,width,2.9,.12,doors.greenFrame);
          b(door,1.395,z-.522,width-.19,2.79,.081,doors.personnel);
          b(door,1.96,z-.574,width-.38,.71,.044,doors.vision);
          b(door,1.12,z-.628,width-.34,.077,.085,doors.greenFrame);
          const G=(x,y,t,W,H,D,m)=>doors.panel(x,y,z-t,W,H,D,m);
          const K=(x,y,t,r=.010)=>doors.fixing(x,y,z-t,r,.010,Math.PI);
          const leaf=width-.19,win=width-.38;
          for(const side of [-1,1]){
            G(door+side*(leaf/2+.011),1.41,.562,.030,2.736,.026,doors.seal);
            G(door+side*(win/2+.011),1.96,.595,.028,.739,.025,doors.greenFrame);
            G(door,1.96+side*.362,.597,win+.029,.027,.024,doors.greenFrame);
          }
          if(double)G(door,1.41,.598,.035,2.70,.034,doors.greenFrame);
          const units=double?[-leaf/4,leaf/4]:[0],panelWidth=leaf/units.length;
          for(const offset of units){
            const x=door+offset;
            G(x,.205,.569,panelWidth-.118,.232,.024,doors.kick);
            const hingex=x+(double&&offset>0?1:-1)*(panelWidth/2-.028);
            for(const y of [.364,1.406,2.480]){
              G(hingex,y,.57,.061,.101,.023,doors.greenFrame);
              doors.hingeBarrel(hingex,y,z-.582,.014,.085);
            }
            for(const side of [-1,1]){
              const q=x+side*(panelWidth/2-.137);
              G(q,1.118,.683,.086,.094,.041,doors.greenFrame);
              K(q,1.137,.712);
              K(x+side*(panelWidth/2-.090),.289,.586);
            }
            G(x,1.118,.711,panelWidth-.203,.036,.036,doors.metal);
          }
          G(door,2.767,.573,width-.185,.067,.059,doors.greenFrame);
          plates.exit(door,3.13,z-.36,-1);
        }
        b(0,2.99,z-.41,bay-1.4,1.85,.08,'glass');
        for(let k=-2;k<=2;k++)b(k*(bay-1.4)/5,2.99,z-.47,.065,1.85,.071,steel);
        // Continuation of the yard coordinates. A2 is centred on world z=-31.
        b(0,-.104,D+4,w+12,.208,8,'cement');
        const midRoad=()=>b(0,-.105,D+12.5,76,.224,9,'asphalt');
        if(api.markedVisual)api.markedVisual('A2-beyond-apron',midRoad);else midRoad();
        for(const t of [-.76,.76])b(14,.026,20.68+t,11,.012,.095,white);
        b(14,.024,20.68,11,.014,1.35,'#578c82');
        // Tag only the original decorative middle/far exterior. Its source
        // still participates in the usual scene kit and exact collision bake.
        const legacyFar=()=>{
          for(let i=0;i<11;i++)b(10.8,.028,26.5+.68*(i-5),2.42,.014,.37,white);
          b(0,-.136,41,80,.262,20,'cement');
          b(8.6,.075,51.8,3.5,.15,28,'grass');
          for(const t of [41,51])api.tree(8.6,t,.8);
          // Only the nearby elevations behind the open door are needed here.
          for(const [cx,width,height] of [[-40,55,9],[38,51,10]]){
            b(cx,height/2,38,width,height,.38,'wall');
            b(cx,1.14,37.78,width,2.28,.124,tint);
            b(cx,height-2.9,37.78,width,1.681,.096,'glass');
            b(cx,height-.42,37.65,width,.243,.406,steel);
            for(let j=0;j<=7;j++)b(cx+width*(j/7-.5),height/2,37.53,.204,height,.246,zinc);
          }
        };
        if(api.markedVisual)api.markedVisual('A2-beyond-apron',legacyFar);else legacyFar();
      }
      if(!loading){
        const course=(code==='A1'&&a1TeachingPortal===true)?a1StaffCourse:
          code==='B1'&&b1TeachingPortal===true?{localX:-55*5/12,opening:2.484,headY:2.641}:
          code==='B2'&&b2TeachingPortal?.spec?.code==='B2'?b2TeachingPortal.spec:
          code==='A3'&&a3TeachingPortal?.spec?.code==='A3'?a3TeachingPortal.spec:null;
        if(course&&signSide===1){
          const {localX,opening,headY}=course;
          const left=localX-opening/2,right=localX+opening/2;
          for(const [a,k] of [[-X,left],[right,X]]){
            b((a+k)/2,h/2,z,k-a,h,.24,'wall');
            b((a+k)/2,1,z,k-a,2,.28,plinth);
            b((a+k)/2,2.15,z-signSide*.15,k-a,.12,.05,accent);
          }
          b(localX,(h+headY)/2,z,opening,h-headY,.24,'wall');
          if(code==='B1'){
            // Paint only the two exposed reveals in front of the coplanar structure.
            // The original dado and wall remain the physical and shadow surfaces.
            const reveal=new T.PlaneGeometry(),coat=splashCoat(tint);
            reveal.name='B1 staff jamb / painted reveal';
            reveal.userData.doorFinishOnly=true;
            reveal.userData.staffCladdingOnly=true;
            reveal.userData.a3FootingFacing=true;
            coat.polygonOffset=true;coat.polygonOffsetUnits=-6;
            api.shape(reveal,left,1,z,.28,2,1,coat,0,Math.PI/2);
            api.shape(reveal,right,1,z,.28,2,1,coat,0,-Math.PI/2);
          }
        }else{
          b(0,h/2,z,w,h,.24,'wall');
          b(0,1,z,w,2,.28,plinth);
          b(0,2.15,z-signSide*.15,w,.12,.05,accent);
        }
        b(0,h-.2,z,w,.26,.46,steel);
        for(let i=0;i<7;i++){
          const xx=-X+(i+.5)*w/7;
          b(xx,H-1.5,z-signSide*.16,w/7-.23,2.02,.09,'glass');
          for(let j=-2;j<=2;j++)b(xx+j*w/35,H-1.5,z-signSide*.23,.069,1.86,.095,steel);
          for(let j=-1;j<2;j++)b(xx,H-1.5+j*.91,z-signSide*.24,w/7,.07,.115,steel);
          b(xx-w/14,h/2,z-signSide*.23,.22,h,.22,steel);
        }
      }
      for(let j=0;j<5;j++){
        const zz=-D+(j+.5)*d/5;
        b(x-signSide*.18,H-1.68,zz,.09,2.34,d/5-.36,sideGlazing);
        if(((code==='A1'||code==='B1')&&j<4)||((code==='B2'||code==='A3')&&j===3)){
          // Close the partition between existing diffuse panes. Leave
          // the daylight openings, sills, frames and glazing as authored.
          const bottom=sill-.015,top=H-.56+.015;
          // Recess the A1 and A3 closures so the existing sheet laps do not share a depth plane.
          b(x+((code==='A1'||code==='A3')?signSide*.006:0),(bottom+top)/2,zz+d/10,.19,top-bottom,.424,'wall');
        }
        for(let k=-2;k<=2;k++)b(x-signSide*.24,H-1.68,zz+k*d/25,.14,2.25,.065,steel);
        for(let k=-1;k<=1;k++)b(x-signSide*.22,H-1.68+1.07*k,zz,.18,.076,d/5,steel);
      }
      for(const y of [3.25,3.72,4.2]){
        const col=y<4?'metal':'#a54636';
        const rise=code==='A2'?3.05:0;
        const lineZ=z-signSide*.45;
        if(code==='B2'&&!Number.isFinite(staffWindowRight)){
          // Retain the three wall services. The portal jogs over the closed
          // shutter casing instead of running through the leaf. Display only.
          const row=y===3.25?0:y===3.72?1:2;
          const lifted=5.765+row*.26,inside=2.96+row*.29,outside=inside+1.28;
          const dy=lifted-y,dx=outside-inside,lap=.059/Math.hypot(dx,dy);
          for(const s of [-1,1]){
            l(s*X,y,lineZ,s*(outside-.049),y,lineZ,.09,col);
            l(s*(outside+dx*lap),y-dy*lap,lineZ,s*(inside-dx*lap),lifted+dy*lap,lineZ,.09,col);
            b(s*2.86,lifted,lineZ+signSide*.163,.122,.082,.400,steel);
            if(row===0)b(s*2.86,6.0,z-signSide*.129,.181,.665,.075,steel);
          }
          l(-inside-.049,lifted,lineZ,inside+.049,lifted,lineZ,.09,col);
        }else l(-X,y+rise,lineZ,X,y+rise,lineZ,.09,col);
        if(rise)for(const edge of [-1,1]){
          l(edge*(X-.43),y,z-signSide*.45,edge*(X-.43),y+rise,z-signSide*.45,.09,col);
        }
        l(x-signSide*.43,y,-D,x-signSide*.43,y,D,.09,col);
      }
      // The central shutter/exit block has no shape at x <= -6. Only the
      // existing west B1/B2 doorway preview can discard all of it up front.
      const westOnly=(code==='B1'||code==='B2')&&Number.isFinite(staffWindowRight)&&staffWindowRight<-6;
      // Recessed rolling shutter, exit door and illuminated direction sign.
      if(!loading&&!westOnly){
        const front=z-signSide*.34,finish=doorFinishes(api);
        const G=(x,y,t,W,H,D,m)=>finish.panel(x,y,front-signSide*t,W,H,D,m);
        b(0,2.6,front,5.2,5.2,.22,steel);
        b(0,2.55,front-signSide*.12,4.8,5,.08,finish.lining);
        b(0,5.35,front,5.4,.52,.55,zinc);
        // Existing closed leaf, but with separate sectional joins, an actual
        // bottom rubber sweep and a folded header seam facing into the hall.
        for(let k=1;k<13;k++)G(0,.05+k*5/13,.163,4.77,.016,.012,finish.shade);
        G(0,.111,.159,4.78,.106,.048,finish.seal);
        G(0,5.20,.279,5.35,.047,.031,finish.metal);
        // The large former box remains the closed door's original collider.
        // The painted leaf is nested inside a distinctly darker jamb. Shade
        // the reveal with a rubber stop, not a full bright outline.
        const doorX=-4.6;
        const K=(x,y,t,r=.009)=>finish.fixing(x,y,front-signSide*t,r,.010,signSide>0?Math.PI:0);
        b(doorX,1.36,front,1.55,2.72,.22,finish.greenFrame);
        // Keep the old shallow obstruction but cover its former wide pane
        // with a folded inner skin. The new smaller vision pocket has an
        // actual geometric lip and a recessed, opaque smoked insert.
        b(doorX,1.8,front-signSide*.14,1.08,.54,.04,finish.greenFrame);
        const {width:opening,sill,head}=exitLeafPocket;
        finish.exitFacing(doorX,front-signSide*.174,signSide>0?Math.PI:0);
        G(doorX,(head+sill)/2,.166,opening-.027,head-sill-.027,.020,finish.vision);
        for(const q of [-1,1]){
          G(doorX+q*(opening/2-.009),(head+sill)/2,.178,.018,head-sill,.014,finish.seal);
          G(doorX,(head+sill)/2+q*((head-sill)/2-.008),.178,opening-.037,.015,.014,finish.seal);
          // Side returns extend back to the original wall surface, rather
          // than floating out on a thin silver frame. No new wall opening.
          G(doorX+q*.757,1.362,-.041,.066,2.712,.414,finish.greenFrame);
          G(doorX+q*.744,1.360,.176,.064,2.711,.040,finish.greenFrame);
          G(doorX+q*.711,1.349,.181,.015,2.616,.023,finish.seal);
          for(const y of [.153,.372])K(doorX+q*.611,y,.204);
          const end=doorX+q*.553;
          G(end,1.030,.203,.101,.133,.042,finish.greenFrame);
          G(end,1.030,.230,.073,.087,.033,finish.metal);
          K(end,1.064,.252);
          K(end,.996,.252);
        }
        G(doorX,.262,.194,1.272,.246,.017,finish.kick);
        G(doorX,.047,.171,1.385,.028,.035,finish.seal);
        G(doorX,2.683,-.038,1.537,.073,.429,finish.greenFrame);
        G(doorX,2.676,.174,1.535,.073,.043,finish.greenFrame);
        G(doorX,2.630,.181,1.409,.018,.022,finish.seal);
        G(doorX,1.030,.260,1.169,.037,.034,finish.metal);
        for(const y of [.332,1.405,2.396]){
          G(doorX-.672,y,.189,.083,.106,.025,finish.greenFrame);
          finish.hingeBarrel(doorX-.704,y,front-signSide*.198,.014,.102);
        }
        // Fixed hydraulic closer and its short articulated arm under the head.
        G(doorX+.356,2.501,.224,.303,.093,.089,finish.greenFrame);
        G(doorX+.322,2.553,.232,.218,.022,.037,finish.metal);
        G(doorX+.212,2.585,.218,.053,.047,.051,finish.greenFrame);
        G(doorX+.207,2.627,.192,.060,.038,.068,finish.metal);
        if(plates)plates.exit(-4.6,2.95,z-signSide*.12,-signSide);
        else{
          // Carry the original sign on the existing glazed door jamb head.
          G(doorX,2.99,.16,1.302,.342,.014,finish.greenFrame);
          for(const q of [-1,1])G(doorX+q*.48,2.771,.15,.045,.118,.035,finish.greenFrame);
          sign(doorX,2.99,front-signSide*.17,1.3,.34,'安全出口','#008766','#fff',signSide>0?Math.PI:0);
        }
        for(let j=-1;j<=1;j+=2){
          b(j*2.53,2.58,front-signSide*.17,.18,5.12,.19,black);
          for(let k=0;k<7;k++)b(j*2.53,.35*k+.3,front-signSide*.27,.19,.17,.04,ochre);
        }
      }
      if(code==='A2'&&signSide===-1)a2NorthInfill(api,w,d);
      // Built-up gantry girders and crane rails.
      const inner=code==='A2'?X*.6:X*.48;
      for(const a of [signSide*(X-.62),signSide*inner]){
        b(a,H-2,0,.21,.74,d,tint);
        for(const q of [-.36,.36])b(a,H-2+q,0,.49,.075,d,steel);
        b(a,H-1.56,0,.075,.09,d,'metal');
        for(let j=0;j<6;j++){
          const v=(j/5-.5)*(d-1.1);
          if(Math.abs(a)===inner&&j!==0&&j!==5)continue;
          b(a,(H-1.84)*.5,v,.15,H-1.84,.38,steel);
          for(const off of [-.19,.19])b(a,(H-1.84)*.5,v+off,.41,H-1.84,.05,tint);
          const jacket=code==='A2'&&a===inner&&j===5&&api.shape
            ?a2ColumnFootJacket(api,a,v,ochre,black):null;
          b(a,.77,v,.46,1.54,.46,jacket??ochre);
          for(let n=0;n<4;n++)b(a,.2+n*.4,v,.468,.16,.468,jacket??black);
        }
      }
      if(code==='B1'||code==='A1')assemblyServices(api,signSide,H,d,steel,zinc);
      else if(a2Crossover)a2Crossover(signSide);
      else {
      // B2 services clear the parked crane and meet the existing roof chords.
      // Same two duct runs, six lines, finishes and instance counts.
      const aboveCrane=code==='B2',roofPitch=(d-.84)/6;
      const pipeY=aboveCrane?H-.221:H-1.4;
      const pipeJoins=aboveCrane?[-2*roofPitch,-roofPitch,0,roofPitch,2*roofPitch,10]:[-10,-6,-2,2,6,10];
      for(let j=0;j<3;j++){
        const a=signSide*(2.8+.29*j);
        l(a,pipeY,-D,a,pipeY,D,.08,j===1?'#b44935':'metal');
        for(const z of pipeJoins)c(a,pipeY,z,.103,.105,steel,Math.PI/2);
      }
      const ductVane=code==='A3'?new T.PlaneGeometry():null;
      const vaneFace=ductVane?new T.MeshStandardMaterial({color:'#67756f',roughness:.64,metalness:.28,envMapIntensity:.48}):null;
      if(code==='A3'){
        const carcass=new T.BoxGeometry();
        const galv=new T.MeshStandardMaterial({color:'#939b94',roughness:.66,metalness:.29,envMapIntensity:.55});
        api.shape(carcass,signSide*4.32,H-1.37,0,.8,.57,d,galv);
      }else b(signSide*4.32,aboveCrane?H-.285:H-1.37,0,.8,aboveCrane?.262:.57,d,'metal');
      for(let z=-11;z<=11;z+=2.2){
        const station=Math.round(z/2.2);
        const collarZ=aboveCrane&&station%2===0&&Math.abs(station)<=4
          ?station*.5*roofPitch:z;
        b(signSide*4.32,aboveCrane?H-.285:H-1.37,collarZ,.86,aboveCrane?.318:.63,.056,code==='A3'?'#828b83':steel);
        if(code!=='A3')b(signSide*4.32,aboveCrane?H-.429:H-1.67,z,.57,.056,.95,'grill');
        else{
          // An original folded rim and inset vanes, fixed in the existing
          // grille aperture. No animated airflow or performance metadata.
          const x=signSide*4.32,grate=H-1.67,dark='#3a4644',edge='#78837d';
          b(x,grate,z,.57,.036,.95,dark);
          for(const a of [-1,1]){
            b(x+a*.266,grate-.019,z,.038,.019,.95,edge);
            b(x,grate-.019,z+a*.457,.49,.019,.036,edge);
          }
          for(let j=-6;j<=6;j++)
            api.shape(ductVane,x,grate-.026,z+j*.067,.49,.030,1,vaneFace,Math.PI/2+.15);
        }
      }
      if(code==='A3'){
        // Drawing-only side suspension, not a certified support layout.
        // Reference the same roof lower chord and z rhythm authored below.
        const ductX=signSide*4.32,cut=(d-.84)/6;
        const beamBottom=H-.14,ductBase=H-1.655;
        const dull='#8c9692',join='#65736e',seam='#7e8a84';
        for(let k=-2;k<=2;k++){
          const z=k*cut;
          for(const t of [-1,1]){
            const rodX=ductX+t*.505;
            // Angle clips catch the lower flange. Shoes touch only along the
            // 0.8m duct edges; the existing 0.57m central grille stays open.
            b(rodX,beamBottom+.013,z,.116,.033,.163,join);
            c(rodX,beamBottom-.031,z,.027,.061,dull,0,0,0,.027,8);
            l(rodX,beamBottom-.052,z,rodX,ductBase-.099,z,.015,dull);
            b(ductX+t*.438,ductBase-.048,z,.181,.073,.103,join);
            b(ductX+t*.409,ductBase+.042,z,.026,.143,.105,seam);
            b(ductX+t*.437,ductBase-.011,z,.112,.023,.098,dull);
            c(rodX,ductBase-.103,z,.028,.041,join,0,0,0,.028,8);
            c(rodX,ductBase-.121,z,.033,.011,dull,0,0,0,.033,8);
          }
        }
      }
      }
      floor(signSide*2.13,0,.115,d-.84,'#edb441');
      floor(signSide*2.35,0,.05,d-.84,'#e3e3d4');
      for(let z=-10;z<=10;z+=2.4)floor(signSide*1.93,z,.06,.92,'#e3e3d4');
    }
    // Twin triangulated steel channels, diagonal rods, longitudinal purlins.
    for(let i=0;i<=6;i++){
      const z=(i/6-.5)*(d-.84);
      for(const y of [h-.11,H-.06])b(0,y,z,w,.16,.22,steel);
      for(let j=0;j<28;j++){
        const x=-X+j*w/28;
        l(x,h-(j%2?1.05:.14),z,x+w/28,h-(j%2?.14:1.05),z,.065,tint);
        if(j%2===0)b(x,h-.56,z,.083,.97,.105,zinc);
      }
      if(i<6){
        const face=z+(d-.84)/12;
        const openings=[-X*.73,-X*.25,X*.25,X*.73];
        let prev=-X;
        for(const edge of [...openings.map(x=>x-1),X]){
          b((prev+edge)/2,h+.25,face,edge-prev,.15,(d-.84)/6,'roof');prev=edge+2;
        }
        for(const x of [-X*.73,-X*.25,X*.25,X*.73]){
          // The paint shop's optical roof panels follow its existing side
          // daylight cycle, not the separately modeled artificial fixtures.
          b(x,h+.105,face,1.96,.09,(d-.84)/6-.12,code==='A3'?sideGlazing:daylightGlazing);
          for(const q of [-.94,0,.94])b(x+q,h+.01,face,.057,.065,(d-.84)/6,zinc);
        }
      }
      for(let j=-2;j<=2;j++){
        const x=j*w/5.4;
        for(const sign of [-1,1])l(x+sign*1.05,H,z,x+sign*1.05,H-1.41,z,.018,steel);
        b(x,H-1.35,z,2.87,.16,.42,overhead.housing);
        for(const off of [-.096,.096])b(x,H-1.45,z+off,2.8,.056,.135,overhead.lens);
      }
    }
    for(let j=-8;j<=8;j++)b(j*w/17,h+.08,0,.077,.14,d,zinc);
    // Bridge crane with end trucks, trolley, lifting block and hand rail.
    const bridgeZ=gantryCentre,span=w*.97;
    if(code==='A1')a1StandingBridge(api,hall,H,bridgeZ);
    else{
    for(const dz of [-.76,.76]){
      b(0,H-1.08,bridgeZ+dz,span,.85,.44,ochre);
      b(0,H-1.58,bridgeZ+dz,span,.085,.54,'#ad6222');
      for(let x=-X+1;x<X;x+=1.36)b(x,H-1.08,bridgeZ+dz,.052,.87,.47,'#b4721b');
    }
    // Keep the fixed B2 display assembly between racks, on the same bridge.
    const trol=code==='B2'?-6.60:-6;
    b(trol,H-1.6,bridgeZ,2.6,.82,2.32,ochre);
    for(let k=-2;k<=2;k++){
      const z=bridgeZ+k*.095;
      l(trol-.45,H-2,z,trol-.45,H-3.36,z,.017,black);
      l(trol+.45,H-2,z,trol+.45,H-3.36,z,.017,black);
    }
    b(trol,H-3.4,bridgeZ,1.25,.54,.52,ochre);
    for(let k=-2;k<=2;k++)b(trol+k*.21,H-3.4,bridgeZ,.098,.57,.54,black,0,0,.38);
    if(code==='B1'&&api.shape)b1DisplayHook(api,trol,H-3.67,bridgeZ);
    }
    if(plates)plates.wayfinding(bridgeZ,H);
    else if(shopSigns)installShopIdentification(api,hall,bridgeZ,H);
    else sign(1,H-1.08,bridgeZ+1.003,3.86,.64,'05 T    ·    '+code,'#e8a52e','#242623');
    // Suspended aisle identifiers, safety lines and central pedestrian arrows.
    if(!plates&&!shopSigns)for(const z of [-1.36,-10.3]){
      const sy=Math.min(z>-5?6.13:5.65,H-2.55);
      for(const x of [-1.38,1.38])l(x,H-.09,z,x,sy,z,.02,zinc);
      b(0,sy,z,4.35,1.06,.12,black);
      sign(-1.65,sy,z+.07,1,.95,code,accent,'#fff');
      sign(.52,sy,z+.07,3.22,.95,name,'#183342','#f7fbff');
    }
    for(let z=-8;z<=10;z+=6){
      floor(0,z,.105,.87,'#e9eadf');
      for(const s of [-1,1]){
        if(ink)ink(s*.159,z-.31,.099,.493,'#e9eadf',s*.81);
        else b(s*.159,.007,z-.31,.099,.008,.493,'#e9eadf',0,s*.81);
      }
    }
    for(const z of [-D+1,D-1])shade(0,z,w*1.4,4,.55,.023,code==='B1'&&z>0?D:null);
  }

export {interior};

  function armModels(api){
    const lower=casting(T,[[-.13,.08,.12],[-.098,.235,.227],[-.043,.345,.265],[.04,.375,.27],[.12,.315,.246],
      [.21,.235,.202,.026],[.33,.195,.164,.05],[.7,.183,.158,.049],[.81,.19,.16,.046],[.89,.232,.18,.031],
      [.98,.273,.21],[1.03,.265,.21],[1.092,.135,.147],[1.106,.071,.08]]);
    const fore=makeA2Forearm(T);
    const wrist=casting(T,[[-.2,.076,.098],[-.09,.17,.173],[.05,.172,.172],[.18,.15,.145],
      [.26,.123,.121],[.64,.113,.119],[.82,.141,.134],[1,.132,.12],[1.1,.065,.065]]);
    const {shape,box,cyl,beam,shade,sign}=api;
    const H=Math.PI/2,steel='#797b7a',dark='#292b2c',rubber='#14171a',brass='#987238',plate='#a79e88';
    const enamel=api.paint('#d2cec0'),pale=api.paint('#c4c5bb'),joint=api.paint('#777774');
    const metal=new T.MeshStandardMaterial({color:'#a8a298',metalness:.8,roughness:.31});
    const conduit=new T.MeshStandardMaterial({color:'#18191a',metalness:.11,roughness:.51});
    const lacquer=api.paint('#ad6837');
    const castPaint=new Map([enamel,pale,lacquer].map(m=>{
      const body=m.clone();body.vertexColors=true;
      return [m,body];
    }));
    const sleeve=new T.MeshStandardMaterial({color:'#272723',roughness:.46,metalness:.17});
    return (x,z,i,coating,side)=>{
      const alt=(i+(side<0?1:0))%3,near=x<10,detailed=near&&i<=1;
      const paint=near?i===1?pale:enamel: i===1?lacquer:pale;
      const sx=x-.12,sy=1.06,ex=x+[.55,.08,.77][alt],ey=[3.39,3.6,3.19][alt];
      const wx=x-[1.52,1.75,1.36][alt],wy=[2.52,2.42,2.19][alt];
      const ax=x-2.02,ay=[1.88,1.66,1.65][alt];
      const link=(g,a,b,u,v,d,m)=>{
        const dx=(u-a)*side,dy=v-b;
        shape(g,side*a,b,z+d,Math.hypot(dx,dy),1,1,castPaint.get(m)||m,0,0,Math.atan2(dy,dx));
      };
      const B=(a,b,u,w,h,d,m,rz=0)=>box(a*side,b,z+u,w,h,d,m,0,0,rz*side);
      const C=(a,b,u,r,l,m,rt=r,n=28)=>cyl(a*side,b,z+u,r,l,m,H,0,0,rt,n);
      const P=(a,b,u,X,Y,Z,r,m)=>beam(a*side,b,z+u,X*side,Y,z+Z,r,m);
      const S=(a,b,u,w,h,t,bg,fg)=>sign(a*side,b,z+u,w,h,t,bg,fg);
      function cable(points,r,mat=conduit){
        const path=new T.CatmullRomCurve3(points.map(([a,b,d])=>new T.Vector3(a*side,b,z+d)));
        const geom=new T.TubeGeometry(path,detailed?36:17,r,detailed?9:6,false);
        shape(geom,0,0,0,1,1,1,mat);
        if(detailed&&i===0&&r>.03){
          // Ribbed outer jacket, batched with the other cylindrical parts.
          const n=Math.ceil(path.getLength()/.022);
          for(let j=1;j<n;j++){
            const a=path.getPointAt((j-.25)/n),b=path.getPointAt((j+.25)/n);
            beam(a.x,a.y,a.z,b.x,b.y,b.z,r*1.071,sleeve);
          }
        }
        if(detailed&&r>.03)for(const p of [.09,.28,.52,.79,.92]){
          const a=path.getPointAt(p-.009),b=path.getPointAt(p+.009);
          beam(a.x,a.y,a.z,b.x,b.y,b.z,r*1.19,metal);
        }
      }
      function housing(a,b,r,d,type){
        const ax=type===0?.88:type===1?.75:.56;
        C(a,b,0,r,d,paint,r*.975,36);
        C(a,b,d*.5,r*.942,.032,joint);
        C(a,b,d*.5+.025,r*.903,.047,paint);
        C(a,b,d*.5+.061,r*.76,.037,paint,r*.892);
        C(a,b,-d*.5-.017,r*.94,.078,metal);
        C(a,b,-d*.5-.103,r*.78,.125,paint);
        const face=d*.5+.095;
        if(type<2){
          C(a,b,face,r*ax,.052,paint,r*.61);
          C(a,b,face+.04,r*.54,.04,paint);
          C(a,b,face+.064,r*.5,.006,pale);
          C(a+r*.31,b+.015,face+.069,r*.066,.008,steel,r*.066,6);
        }else{
          C(a,b,face,r*.6,.054,metal,r*.68);
          C(a,b,face+.026,r*.54,.013,dark);
          C(a,b,face+.04,r*.45,.022,paint);
        }
        if(!detailed)return;
        for(let j=0;j<10;j++){
          const angle=j*Math.PI/5,x0=a+r*.826*Math.cos(angle),y0=b+r*.826*Math.sin(angle);
          C(x0,y0,d*.5+.055,r*.062,.034,steel,r*.062,6);
          C(x0,y0,d*.5+.074,r*.029,.004,dark,r*.029,6);
        }
      }
      shade(side*x,z,3.5,3.08,.85,.024);
      B(x,.065,0,1.47,.13,1.29,dark);
      B(x,.157,0,1.32,.075,1.16,pale);
      for(const [y,r,h,top,m] of [[.24,.619,.114,.563,paint],[.351,.547,.137,.389,paint],[.447,.36,.072,.36,joint],
        [.495,.418,.048,.42,metal],[.546,.441,.071,.434,paint],[.644,.438,.137,.398,paint],[.795,.305,.256,.282,paint]]){
        cyl(side*x,y,z,r,h,m,0,0,0,top,36);
      }
      for(let j=0;j<10;j++){
        const a=j*Math.PI/5;
        cyl(side*(x+.529*Math.sin(a)),.272,z+.529*Math.cos(a),.032,.112,metal,0,0,0,.032,6);
        box(side*(x+.449*Math.sin(a)),.343,z+.449*Math.cos(a),.061,.131,.19,paint,0,a*side);
      }
      link(lower,sx,sy,ex,ey,-.073,paint);
      link(fore,ex,ey,wx,wy,.08,paint);
      link(wrist,wx,wy,ax,ay,.018,paint);
      housing(sx,sy,.386,.69,0);housing(ex,ey,.313,.52,1);
      housing(wx,wy,.188,.343,2);housing(ax,ay,.142,.26,2);
      // Drive covers with cooling ribs, oil fittings and service plates.
      for(const [a,b,y] of [[ex+.186,ey-.19,.42],[sx+.18,sy-.095,.515]]){
        B(a,b,y,.431,.234,.147,paint);
        B(a+.225,b,y,.043,.238,.15,metal);
        B(a+.274,b,y,.082,.201,.131,dark);
        for(let n=-3;n<=3;n++)B(a+.017,b+.026*n,y+.081,.332,.012,.027,joint);
        S(a-.113,b,y+.103,.112,.095,'⚠','#e9b727','#151819');
      }
      // Counterbalance cylinder is offset from the main upper-arm casting.
      const bx=sx+.62,by=sy-.08,tx=ex+.18,ty=ey-.44;
      P(bx,by,-.12,tx,ty,-.12,.072,metal);
      P(bx,by,-.12,bx+(tx-bx)*.61,by+(ty-by)*.61,-.12,.13,dark);
      C(bx,by,-.141,.156,.29,paint);
      B(sx+.34,sy-.16,-.124,.57,.146,.309,paint,.23);
      for(const f of [.32,.51,.69]){
        const a=sx+(ex-sx)*f-.035,b=sy+(ey-sy)*f;
        C(a,b,.099,.064,.028,joint);
        C(a,b,.114,.048,.01,dark);
        if(detailed)for(const sign of [-1,1])C(a+.125*sign,b,.083,.017,.029,metal,.016,6);
      }
      S(sx+(ex-sx)*.76-.05,sy+(ey-sy)*.76,.131,.218,.109,'R  21 / '+(i+1),'#373e3c','#ece9db');
      S(ex-.22,ey-.01,.356,.15,.116,'⚠','#efbe38','#2b2722');
      B(x+.61,.416,-.289,.385,.515,.44,pale);
      B(x+.61,.416,-.057,.334,.395,.023,steel);
      for(let j=0;j<3;j++)C(x+.51+j*.105,.51,-.037,.034,.065,brass);
      const path=[[x+.632,.56,-.19],[x+.92,.95,-.16],[x+.97,1.46,-.133],[ex+.36,ey-.63,-.19],
        [ex+.38,ey-.15,-.207],[ex+.37,ey+.31,-.123],[ex+.08,ey+.43,.062],[ex-.35,ey+.33,.247]];
      cable(path,.053);
      cable([[ex-.35,ey+.345,.244],[ex-.61,ey+.271,.343],[ex-.96,ey+.097,.342],
        [wx+.22,wy+.285,.24],[wx-.07,wy+.246,.175],[wx-.33,wy+.076,.147],[ax-.14,ay+.17,.166],[ax-.16,ay-.11,.103]],.054);
      if(detailed){
        for(let j=0;j<3;j++){
          const q=.048*j;
          cable([[ex+.47,ey-.169,.419-q],[ex+.584,ey-.365,.416-q],[ex+.36,ey-.535,.425-q],[ex-.046,ey-.58,.41-q],
            [ex-.444,ey-.513,.401-q],[ex-.508,ey+.149,.322-q],[ex-.394,ey+.273,.244-q]],.018,j===1?'#413d37':dark);
          cable([[x+.51+.105*j,.521,-.014],[x+.571+.11*j,.577,.27],[sx+.382+.085*j,sy-.3,.491],[sx+.47,sy-.099,.5-q]],.02);
          C(ex+.297+j*.073,ey-.496,.43,.031,.087,brass,.031,6);
        }
        const px=sx+(ex-sx)*.56-.15,py=sy+(ey-sy)*.56;
        B(px,py,-.074,.046,.305,.238,steel,-.26);
        B(px-.018,py,-.074,.034,.285,.214,dark,-.26);
        for(let j=0;j<5;j++)B(px-.044+.009*j,py-.096+j*.033,-.076,.014,.009,.158-j*.013,plate,-.26);
        for(const dz of [-.16,.016])C(px+.051,py+.18,dz,.029,.028,joint,.026,6);
        for(let j=0;j<6;j++)B(ex-.47,ey+.182+j*.016,.276,.095,.008,.116,rubber);
        for(let j=0;j<2;j++){
          P(ax-.102+.044*j,ay-.04,.111,ax-.102+.044*j,ay-.132,.068,.018,metal);
          S(wx+.27+.137*j,wy+.196,.228,.117,.066,'A'+(4+j),'#dca332','#201c18');
        }
      }
    };
  }

export {armModels};
