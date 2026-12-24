import {walkerSample} from './factory-walker-sequence.js';
import {addObserverWorkwear} from './factory-observer-twill.js';
import {addVisitorSneaker} from './factory-visitor-sneaker.js';
import {addVisitorGarment} from './factory-visitor-garment.js';
import {addDetailedInspectorPPE} from './factory-crew-head-detail.js';
import {addAuthoredUniform} from './factory-uniform-rig.js';
import {addTabletGloves,addRelaxedGlove} from './factory-crew-gloves.js';
import {addWorkshopBoot} from './factory-crew-boots.js';
import {addInspectorPPE} from './factory-crew-ppe.js';
/* Anonymous, metre-scale factory crew. Each rigid section is a batched
   vertex-colour mesh; the garment panels follow the cut of the cloth. */
import * as T from './three.module.min.js';

const TAU=Math.PI*2,{sin,cos,pow,abs}=Math;
const point=(x,y,z)=>new T.Vector3(x,y,z);
const fabric='#354b5b',seam='#1e2e3a',pocket='#3e5260',boot='#302e2b';
const silver='#bcc5c2',rubber='#222b2c',pale='#e0e9e6',glove='#5a625d';
const down=point(0,-1,0);
const {clamp,smoothstep}=T.MathUtils;
const curve=(v,e)=>Math.sign(v)*pow(abs(v),e);
const bump=v=>Math.exp(-v*v);

function pivot(parent,x=0,y=0,z=0){
  const group=new T.Group();
  group.position.set(x,y,z);
  parent.add(group);
  return group;
}

// Rows are [height, half-width, half-depth, forward, lateral]. The last
// argument can add correlated folds to a ring and shade its recesses.
function tailor(parent,material){
  const pos=[],rgb=[],indices=[],tint=new T.Color();
  function shell(color,count,n,sample){
    tint.set(color);
    const first=pos.length/3;
    for(let i=0;i<count;i++){
      for(let j=0;j<n;j++){
        const [x,y,z,shade=1]=sample(i,j*TAU/n);
        pos.push(x,y,z);
        rgb.push(tint.r*shade,tint.g*shade,tint.b*shade);
        if(!i)continue;
        const b=first+(i-1)*n+j,c=first+(i-1)*n+(j+1)%n;
        indices.push(b,c,b+n,c,c+n,b+n);
      }
    }
    const last=first+(count-1)*n;
    for(let j=1;j<n-1;j++)indices.push(first,first+j+1,first+j,last,last+j,last+j+1);
  }
  function piece(color,rows,n=16,shape=1,cut){
    shell(color,rows.length,n,(i,a)=>{
      const [y,w,d,z=0,x=0]=rows[i];
      const [offset,dy,shade]=cut?cut(a,y,i):[0,0,1];
      return [x+(w+offset)*curve(sin(a),shape),y+dy,z+(d+offset)*curve(cos(a),shape),shade];
    });
  }
  function oval(color,x,y,z,w,h,d,n=12){
    piece(color,[-.99,-.8,-.43,0,.43,.8,.99].map(v=>{
      const r=Math.sqrt(1-v*v);
      return [y+h*v,w*r,d*r,z,x];
    }),n);
  }
  function tab(color,x,y,z,w,h,d){
    const a=h*.5,bevel=Math.min(w,h,d)*.14;
    piece(color,[[y-a,w*.46,d*.46,z,x],[y-a+bevel,w*.5,d*.5,z,x],
      [y+a-bevel,w*.5,d*.5,z,x],[y+a,w*.46,d*.46,z,x]],12,.28);
  }
  // Tapered sweeps for cables, glove fingers, sewn welts and webbing.
  function sweep(color,nodes,n=7){
    const axis=point(),u=point(),v=point();
    const ref=point(0,1,0);
    const last=nodes.length-1;
    shell(color,nodes.length,n,(i,a)=>{
      const [x,y,z,r,d=r]=nodes[i];
      if(a===0){
        const lo=nodes[Math.max(0,i-1)],hi=nodes[Math.min(last,i+1)];
        axis.set(hi[0]-lo[0],hi[1]-lo[1],hi[2]-lo[2]).normalize();
        if(i===0)ref.set(0,abs(axis.y)>.94?0:1,abs(axis.y)>.94?1:0);
        u.crossVectors(axis,ref).normalize();
        v.crossVectors(u,axis).normalize();
        ref.copy(v);
      }
      const f=r*sin(a),g=d*cos(a);
      return [x+u.x*f+v.x*g,y+u.y*f+v.y*g,z+u.z*f+v.z*g];
    });
  }
  function done(){
    const geometry=new T.BufferGeometry();
    geometry.setAttribute('position',new T.Float32BufferAttribute(pos,3));
    geometry.setAttribute('color',new T.Float32BufferAttribute(rgb,3));
    geometry.setIndex(indices);geometry.computeVertexNormals();
    const mesh=new T.Mesh(geometry,material);
    mesh.castShadow=mesh.receiveShadow=true;
    parent.add(mesh);
    return mesh;
  }
  return {piece,oval,tab,sweep,done};
}

// Two 48 mm retroreflective bands, vertical braces and a sewn role patch.
// Paint once per garment, not once per frame. There is no employee identity.
function vestPrint(base,inspector,a1=false){
  if(typeof document==='undefined')return null;
  const c=document.createElement('canvas');
  c.width=1024;c.height=512;
  const g=c.getContext('2d');
  if(!g)return null;
  const body=a1?'#303b4b':base;
  g.fillStyle=body;g.fillRect(0,0,1024,512);
  if(a1){
    // The A1 observer keeps the original reflective pattern, but wears it
    // over a muted, double-stitched workwear yoke rather than a bright bib.
    // No certification class is implied by these schematic colors.
    g.fillStyle='#394859';g.fillRect(0,0,1024,112);
    g.fillStyle='#293442';g.fillRect(0,383,1024,129);
    g.strokeStyle='#515b67';g.lineWidth=2.1;g.setLineDash([3,2]);
    for(const y of [108,115,386,393]){
      g.beginPath();g.moveTo(0,y);g.bezierCurveTo(245,y-4,690,y+11,1024,y);g.stroke();
    }
    g.setLineDash([]);
    // Fluorescent cloth remains at the shoulders and under the reflectors,
    // leaving a legible navy garment rather than painting out its PPE.
    g.fillStyle='#9da754';
    for(const x of [102,378,566,842]){
      g.beginPath();g.moveTo(x,0);g.lineTo(x+80,0);
      g.lineTo(x+63,276);g.lineTo(x+10,276);g.closePath();g.fill();
    }
    for(const y of [244,338])g.fillRect(0,y,1024,54);
  }
  const seamColor=a1?'rgba(19,26,34,.74)':'rgba(27,40,37,.58)';
  const stitch=(x,y,w,h)=>{
    g.setLineDash([3,2]);g.strokeStyle='rgba(21,34,39,.48)';g.lineWidth=1.2;
    g.strokeRect(x+2,y+2,w-4,h-4);g.setLineDash([]);
  };
  function tape(x,y,w,h){
    g.fillStyle='rgba(38,47,45,.50)';g.fillRect(x-1,y-1,w+2,h+2);
    if(a1){
      // The same tape silhouette, printed as bonded glass-bead cloth with
      // a subdued matte carrier at the edges rather than a white decal.
      // This is finish only: no new stripe, brightness rating or PPE class.
      const along=w>=h;
      const cross=g.createLinearGradient(x,y,x+(along?0:w),y+(along?h:0));
      for(const [offset,tone] of [[0,'#82918f'],[.065,'#a0afac'],[.14,'#aebbb8'],[.45,'#b9c5c1'],
        [.72,'#b0bdb9'],[.9,'#a1afac'],[.96,'#8e9c9a'],[1,'#7f8d8b']])cross.addColorStop(offset,tone);
      g.fillStyle=cross;
    }else g.fillStyle=silver;
    g.fillRect(x,y,w,h);
    stitch(x,y,w,h);
  }
  for(const x of [118,394,582,858])tape(x,0,48,276);
  for(const y of [247,341])tape(-5,y,1034,48);
  // Reinforced armholes reveal the dark workshirt underneath.
  for(const x of [256,768]){
    g.beginPath();g.moveTo(x-95,0);
    g.bezierCurveTo(x-42,74,x-68,210,x,210);
    g.bezierCurveTo(x+68,210,x+42,74,x+95,0);
    g.fillStyle=fabric;g.fill();g.lineWidth=5;g.strokeStyle=seam;g.stroke();
    g.fillStyle=seamColor;g.fillRect(x-1,210,2,302);
  }
  for(const x of [0,1024]){
    g.fillStyle=seam;g.fillRect(x-7,0,14,512);
    g.fillStyle='#68716c';g.fillRect(x-2,0,4,512);
    for(let j=24;j<502;j+=4){g.fillStyle='#222d30';g.fillRect(x-2,j,4,1);}
  }
  g.fillStyle=seamColor;g.fillRect(0,499,1024,4);
  g.fillStyle=seam;g.fillRect(0,506,1024,6);
  for(const x of [31,850]){
    g.fillStyle='rgba(28,36,35,.18)';g.fillRect(x,403,142,84);
    g.fillStyle=body;g.fillRect(x+1,406,139,78);stitch(x,403,142,83);
    g.fillStyle=seamColor;g.fillRect(x,426,142,3);stitch(x,404,142,23);
    g.fillStyle='#455554';g.fillRect(x+59,419,26,9);
  }
  if(inspector){
    g.fillStyle=seam;g.fillRect(447,126,130,58);stitch(447,126,130,58);
    g.fillStyle='#ecf0e8';g.font='600 38px "PingFang SC","Microsoft YaHei",sans-serif';
    g.textAlign='center';g.textBaseline='middle';g.fillText('巡 检',512,157);
  }
  // A clear pass holder and snap follow the curved chest panel.
  g.fillStyle=seam;g.fillRect(891,134,78,98);
  g.fillStyle='#c5cbc4';g.fillRect(895,138,70,90);
  g.fillStyle='#3b606a';g.fillRect(897,140,66,16);
  g.fillStyle='#878f8e';g.fillRect(921,117,18,29);
  g.fillStyle='#32484a';g.fillRect(904,167,20,26);
  g.fillRect(930,170,28,3);g.fillRect(930,177,19,3);
  for(let j=0;j<19;j++)g.fillRect(903+3*j,209,1+(j*7%3),10);
  // Woven variation remains subtle in close-ups and mipmaps away at distance.
  const pixels=g.getImageData(0,0,1024,512),data=pixels.data;
  let seed=48875;
  for(let i=0;i<data.length;i+=4){
    seed=Math.imul(seed,1664525)+1013904223|0;
    const n=(seed>>>28)-7.5+(((i>>2)^(i>>12))&1?2:-2);
    data[i]+=n;data[i+1]+=n;data[i+2]+=n;
  }
  g.putImageData(pixels,0,0);
  const tex=new T.CanvasTexture(c);
  tex.colorSpace=T.SRGBColorSpace;tex.anisotropy=4;
  return tex;
}

function inspectorRadio(body,mat,name='A2 original belt radio'){
  const {tab,sweep,done}=tailor(body,mat),x=-.177;
  tab(rubber,x,.076,-.052,.043,.117,.075);
  tab('#444d4b',x,.137,-.052,.044,.016,.073);
  sweep(rubber,[[x,.138,-.078,.006],[x,.169,-.078,.005],[x+.01,.236,-.079,.0035]]);
  for(let j=0;j<4;j++)tab('#4c5550',x-.022,.12-j*.007,-.052,.003,.003,.044);
  const rig=done();rig.name=name;
}

function jacket(body,mat,vest,inspector,prints,shaped=false,tailoredA1=false){
  if(!shaped){
    const {piece,tab,sweep,done}=tailor(body,mat);
    // Overlap waistband and seat panels, rather than a sphere on the legs.
    piece(fabric,[[-.075,.057,.067,-.016],[-.055,.114,.098,-.019],
      [-.016,.165,.116,-.018],[.032,.175,.127,-.013],[.096,.163,.123,-.003]],28,.83);
    piece(seam,[[.043,.171,.134,-.005],[.078,.169,.124,-.004]],24,.85);
    tab('#59656a',0,.072,.131,.07,.035,.01);
    piece(fabric,[[.071,.164,.116],[.278,.154,.117],[.434,.185,.132],
      [.521,.184,.095],[.563,.117,.076],[.58,.074,.068]],24);
    // Skin lies within a stand collar. The nape is supported under the skull
    // even while the worker reads a tablet or checks the work cell.
    piece('#a46f50',[[.544,.064,.06,.008],[.614,.063,.067,.008],[.709,.058,.064,.018]],20);
    piece(seam,[[.524,.102,.089],[.576,.088,.086],[.609,.077,.078,.002]],26,.87,
      a=>[0,-.023*Math.max(0,cos(a)),.9+.09*cos(a)]);
    piece(pocket,[[.596,.079,.081,.002],[.607,.078,.08,.002]],26,.87,
      a=>[0,-.023*Math.max(0,cos(a)),.84]);
    for(const s of [-1,1]){
      const x=s*.177;
      // A single radio and short curved antenna, not matching toy holsters.
      if(inspector&&s===-1){
        tab(rubber,x,.076,-.052,.043,.117,.075);
        tab('#444d4b',x,.137,-.052,.044,.016,.073);
        sweep(rubber,[[x,.138,-.078,.006],[x,.169,-.078,.005],[x+.01,.236,-.079,.0035]]);
        for(let j=0;j<4;j++)tab('#4c5550',x-.022,.12-j*.007,-.052,.003,.003,.044);
      }

    }
    tab('#889598',.005,.455,.149,.011,.032,.007);
    done();
  }
  if(vest===null)return; // Registration visitor, not a work role.

  const rows=[
    [.067,.18,.144,-.002],[.076,.181,.143,-.002],[.089,.18,.142,-.003],
    [.103,.178,.14,-.001],[.121,.171,.134],[.14,.176,.14],[.156,.174,.136],
    [.173,.17,.131],[.19,.173,.137],[.207,.169,.131],[.224,.168,.133],
    [.244,.167,.132],[.272,.168,.134],[.306,.175,.141],[.332,.181,.146],
    [.36,.186,.149],[.394,.189,.152],[.425,.192,.151],[.462,.196,.142],
    [.485,.198,.134],[.504,.198,.117],[.522,.191,.103],[.536,.17,.093],
    [.551,.139,.083],[.564,.106,.075],[.569,.087,.069]
  ];
  const n=64,key=vest+':'+Number(inspector)+(tailoredA1?':a1':'');
  if(!prints.has(key))prints.set(key,vestPrint(vest,inspector,tailoredA1));
  const texture=prints.get(key);
  const coat=tailor(body,new T.MeshStandardMaterial({vertexColors:true,roughness:.87,map:texture}));
  // Slanting drape from the shoulder blades, compressed creases above the
  // belt, and occlusion where the drape folds under the arm and collar.
  coat.piece(texture?'#ffffff':vest,rows,n,.89,(a,y)=>{
    const gather=bump((y-.159)/.083),blade=bump((y-.414)/.104);
    const flank=sin(a),front=cos(a),line=sin(8*a+y*9)+.44*cos(13*a-y*13);
    const ruche=sin(y*115+flank*5+front*1.6);
    const drape=.0035*line+.0021*sin(5*a-y*24)+.0052*ruche*gather
      -.0045*blade*bump((abs(flank)-.57)/.13);
    const shift=.0038*flank+.0034*sin(3*a+.55)+.007*gather*sin(4*a+.97+y*5)
      -.015*smoothstep(y,.48,.57)*Math.max(0,front);
    const ao=.92+.06*line+.07*ruche*gather-.24*bump((y-.562)/.032)
      -.28*pow(abs(flank),10)*blade-.16*bump((y-.086)/.021);
    return [drape,shift,ao];
  });
  const mesh=coat.done();
  // Split the UV seam after smoothing normals so the vest does not acquire
  // a specular ridge where the texture wraps across the front fastening.
  const geometry=mesh.geometry;
  const uv=[];
  for(const [y] of rows)for(let j=0;j<n;j++)uv.push(j/n,(y-.067)/.502);
  const index=geometry.index.array,last=rows.length;
  const expanded={};
  for(const key of ['position','normal','color'])expanded[key]=Array.from(geometry.attributes[key].array);
  for(let i=0;i<last;i++){
    for(const values of Object.values(expanded)){
      const p=i*n*3;values.push(values[p],values[p+1],values[p+2]);
    }
    uv.push(1,(rows[i][0]-.067)/.502);
    if(!i)continue;
    const k=((i-1)*n+n-1)*6,lo=n*last+i-1;
    index[k+1]=lo;index[k+3]=lo;index[k+4]=lo+1;
  }
  for(const [key,values] of Object.entries(expanded))geometry.setAttribute(key,new T.Float32BufferAttribute(values,3));
  geometry.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
  mesh.name=tailoredA1?'A1 twill yoke with reflective edging':'Hi-vis shell';
}

// One outward bellows pocket on the existing thigh joint. Small enclosed
// seams add real silhouette where a painted rectangle would disappear.
function a1CargoFold(thigh,mat,s){
  const m=tailor(thigh,mat);
  const cut=(color,rows,n,k,fold)=>m.piece(color,rows.map(([y,w,d,z,x])=>[y,w,d,z,s*x]),n,k,fold);
  const seam=(color,points)=>m.sweep(color,points.map(([x,y,z,r])=>[s*x,y,z,r]));
  cut('#304254',[[-.290,.003,.038,-.008,.074],[-.279,.009,.049,-.010,.080],
    [-.252,.016,.054,-.012,.082],[-.197,.016,.057,-.011,.085],
    [-.170,.013,.055,-.012,.087]],16,.54,
    (a,y)=>[.0014*sin(a*5-y*33)*bump((y+.239)/.061),.0025*cos(a)*sin(55*y),.92+.047*cos(a*3)]);
  cut('#35485b',[[-.210,.004,.046,-.007,.099],[-.201,.009,.061,-.010,.092],
    [-.184,.012,.062,-.011,.091],[-.166,.009,.061,-.012,.088],
    [-.158,.004,.059,-.012,.086]],16,.56);
  seam('#1e303d',[[.095,-.211,-.049,.0017],[.105,-.205,-.029,.0019],
    [.106,-.205,.012,.0018],[.100,-.204,.040,.0015]]);
  seam('#82909b',[[.099,-.275,-.047,.0011],[.099,-.261,-.059,.0011],
    [.102,-.238,-.063,.0012],[.103,-.220,-.062,.0012],[.103,-.209,-.061,.0011]]);
  seam('#526275',[[.100,-.273,.015,.0011],[.102,-.259,.036,.0012],
    [.104,-.238,.044,.0011],[.104,-.211,.044,.0012]]);
  const mesh=m.done();mesh.name='A1 sewn twill bellows pocket';
}

// Sewn stand collar anchored to the existing work jacket. The rear is lower
// than the helmet's mounting hardware; a front opening follows the zip.
// The short continuous skin bridge flexes between chest and actual head.
// It is intentionally absent from collision/people records and other crew.
// Indexed dynamic cloth uses packed, unnormalized Float32 attributes.
// Accumulate and normalize in the same order as Three r160, but write
// directly to those existing buffers on each animated pose.
function updateClothNormals(g){
  const position=g.attributes.position,normal=g.attributes.normal,index=g.index;
  if(!position?.isBufferAttribute||!normal?.isBufferAttribute||!index?.isBufferAttribute||
     position.itemSize!==3||normal.itemSize!==3||index.itemSize!==1||
     position.normalized||normal.normalized||index.normalized||
     !(position.array instanceof Float32Array)||!(normal.array instanceof Float32Array)||
     !(index.array instanceof Uint16Array||index.array instanceof Uint32Array)||
     position.count!==normal.count||index.count%3){
    g.computeVertexNormals();return;
  }
  const p=position.array,n=normal.array,i=index.array;
  n.fill(0);
  for(let k=0;k<i.length;k+=3){
    const a=i[k]*3,b=i[k+1]*3,c=i[k+2]*3;
    const ux=p[c]-p[b],uy=p[c+1]-p[b+1],uz=p[c+2]-p[b+2];
    const vx=p[a]-p[b],vy=p[a+1]-p[b+1],vz=p[a+2]-p[b+2];
    const x=uy*vz-uz*vy,y=uz*vx-ux*vz,z=ux*vy-uy*vx;
    // Read the three accumulated values before writes, as Three does even
    // when an authored triangle happens to repeat a vertex index.
    const ax=n[a]+x,ay=n[a+1]+y,az=n[a+2]+z;
    const bx=n[b]+x,by=n[b+1]+y,bz=n[b+2]+z;
    const cx=n[c]+x,cy=n[c+1]+y,cz=n[c+2]+z;
    n[a]=ax;n[a+1]=ay;n[a+2]=az;
    n[b]=bx;n[b+1]=by;n[b+2]=bz;
    n[c]=cx;n[c+1]=cy;n[c+2]=cz;
  }
  for(let k=0;k<n.length;k+=3){
    const x=n[k],y=n[k+1],z=n[k+2],inverse=1/(Math.sqrt(x*x+y*y+z*z)||1);
    n[k]=x*inverse;n[k+1]=y*inverse;n[k+2]=z*inverse;
  }
  normal.needsUpdate=true;
}
function playerNeckWear(chest,head,material){
  const n=38,outer=[],edge=[];
  const opening=.29,azimuth=TAU-opening*2;
  const collarRows=[
    [.537,.078,.072,.023],[.548,.073,.064,.023],[.571,.068,.060,.023],
    [.585,.061,.057,.022],[.588,.059,.055,.022],[.584,.056,.052,.022],
    [.551,.058,.051,.021],[.537,.073,.062,.023]
  ];
  const col=new T.Color('#23343d');
  const paints=[],indices=[];
  for(let i=0;i<collarRows.length;i++){
    const [y,w,d,z]=collarRows[i];
    for(let j=0;j<=n;j++){
      const a=opening+azimuth*j/n,s=sin(a),c=cos(a);
      const back=Math.max(0,-c),front=Math.max(0,c);
      const fabricRise=.003*sin(3*a+.48)+.0015*sin(7*a-1.92);
      const taper=(i>1?.018:.007)*front-(i>1?.006:0)*back;
      const p=point((w+fabricRise)*s,y-taper+.002*s,z+(d+fabricRise)*c);
      outer.push(...p.toArray());
      const shade=(i===4?.96:i===5?.86:i===6?.68:.92)*(.94+.052*sin(a*5+i*.62));
      paints.push(col.r*shade,col.g*shade,col.b*shade);
      if(i===3)edge.push([p.x*(1+.023),p.y-.0015,p.z+.0011*c,.00175]);
      if(j){
        const prev=((i+collarRows.length-1)%collarRows.length)*(n+1)+j;
        const here=i*(n+1)+j;
        indices.push(prev-1,prev,here-1,prev,here,here-1);
      }
    }
  }
  // Close the two angular ends of the folded fabric. No skin-colored filler
  // can be seen through the notch as the player looks to either shoulder.
  for(let i=1;i<collarRows.length-1;i++){
    indices.push(0,(i+1)*(n+1),i*(n+1),n,i*(n+1)+n,(i+1)*(n+1)+n);
  }
  function shell(name,xyz,col,ix,parent){
    const g=new T.BufferGeometry();
    g.setAttribute('position',new T.Float32BufferAttribute(xyz,3));
    g.setAttribute('color',new T.Float32BufferAttribute(col,3));
    g.setIndex(ix);g.computeVertexNormals();
    const mesh=new T.Mesh(g,material);mesh.name=name;mesh.receiveShadow=true;
    parent.add(mesh);return mesh;
  }
  shell('Anonymous player folded collar',outer,paints,indices,chest);
  const hem=tailor(chest,material);
  hem.sweep('#4a5355',edge,5);hem.done().name='Anonymous collar corded seam';
  const ring=26;
  const neckBands=[
    [.000,.054,.047],[.19,.052,.047],[.38,.048,.043],[.58,.044,.039],
    [.76,.044,.041],[.90,.048,.045],[1,.048,.046]];
  const skin=new T.Color('#b98260'),skinColors=[],xyz=[],skinIndices=[];
  for(let i=0;i<neckBands.length;i++)for(let j=0;j<ring;j++){
    const a=j*TAU/ring;
    const shade=.80+.12*Math.max(0,cos(a))+.030*sin(a*4+.3)*Math.sin(Math.PI*i/6);
    skinColors.push(skin.r*shade,skin.g*shade,skin.b*shade);
    // Initialise the surface before the first dynamic pose arrives.
    xyz.push(.047*sin(a),.544+.093*neckBands[i][0],.013+.042*cos(a));
    if(i){
      const b=(i-1)*ring+j,c=(i-1)*ring+(j+1)%ring;
      skinIndices.push(b,c,b+ring,c,c+ring,b+ring);
    }
  }
  const end=(neckBands.length-1)*ring;
  for(let j=1;j<ring-1;j++)skinIndices.push(0,j+1,j,end,end+j,end+j+1);
  const neck=shell('Anonymous full neck into existing head',xyz,skinColors,skinIndices,chest);
  neck.frustumCulled=false;
  const attr=neck.geometry.attributes.position,origin=point(0,.540,.014),at=point(),top=point(),vertex=point();
  const q=new T.Quaternion(),last=new T.Quaternion();
  attr.setUsage(T.DynamicDrawUsage);neck.geometry.attributes.normal.setUsage(T.DynamicDrawUsage);
  let first=true;
  function pose(){
    if(!first&&last.equals(head.quaternion))return;
    last.copy(head.quaternion);first=false;
    // The upper ring penetrates the model's neck seat (not the mask). Root
    // world position, original head anchor, outline and eye are untouched.
    top.set(0,.020,-.014).applyQuaternion(last).add(head.position);
    for(let i=0;i<neckBands.length;i++){
      const [t,w,d]=neckBands[i];
      at.copy(origin).lerp(top,t);
      q.identity().slerp(last,smoothstep(t,.12,.97));
      for(let j=0;j<ring;j++){
        const a=j*TAU/ring;
        const sine=sin(a),cosine=cos(a);
        const tendon=.0016*Math.sin(Math.PI*t)*bump((abs(sine)-.70)/.20)*Math.max(0,cosine);
        vertex.set(sine*(w+tendon),0,cosine*(d+tendon))
          .applyQuaternion(q).add(at);
        attr.setXYZ(i*ring+j,vertex.x,vertex.y,vertex.z);
      }
    }
    attr.needsUpdate=true;updateClothNormals(neck.geometry);
  }
  pose();
  return pose;
}

function protection(head,mat,hat,ear){
  if(addInspectorPPE(head,hat,ear))return;
  const {piece,oval,tab,sweep,done}=tailor(head,mat);
  // Local origin near the base of the skull, not at the tip of the chin.
  piece('#b58160',[[-.033,.038,.052,.047],[-.016,.059,.072,.03],[.019,.073,.088,.016],
    [.058,.078,.099,.007],[.097,.081,.104],[.141,.079,.103,-.006],[.185,.058,.077,-.004]],28);
  piece('#302c28',[[-.018,.047,.034,-.047],[-.003,.061,.047,-.049],[.034,.075,.065,-.041],
    [.051,.079,.072,-.039],
    [.1,.083,.085,-.028],[.147,.08,.088,-.019]],24,1,(a,y)=>[
      .0011*sin(9*a+34*y),.003*sin(4*a),.82+.13*sin(13*a-.3)]);
  // Close-fitting particulate mask and nose bridge.
  piece('#c6cfcc',[[-.039,.03,.028,.073],[-.02,.055,.036,.084],[.011,.071,.041,.091],
    [.037,.064,.041,.095],[.053,.047,.035,.092],[.071,.02,.021,.092]],24,.93);
  sweep('#9aadaa',[[0,-.034,.107,.0016],[0,-.021,.12,.0016],[0,.011,.133,.0016],
    [0,.037,.137,.0016],[0,.053,.127,.0016],[0,.062,.12,.0016]]);
  tab('#27343a',0,.094,.114,.025,.012,.009);
  for(const s of [-1,1]){
    sweep('#9aadaa',[[0,.047,.132,.002],[s*.028,.041,.129,.002],[s*.055,.026,.119,.002],
      [s*.071,.009,.093,.002]]);
    sweep('#aeb5ab',[[s*.055,.03,.094,.005],[s*.078,.039,.045,.005],[s*.083,.057,-.01,.005]]);
    // Temple arms and a continuous wraparound visor under the brim.
    sweep(rubber,[[s*.025,.098,.111,.005],[s*.055,.096,.096,.005],[s*.076,.09,.063,.005],
      [s*.083,.084,.027,.005],[s*.084,.078,-.033,.004]]);
    sweep('#37515a',[[0,.084,.11,.007,.021],[s*.024,.082,.108,.009,.025],
      [s*.048,.082,.099,.009,.026],[s*.071,.082,.079,.008,.023],[s*.078,.085,.063,.004,.017]],12);
    sweep('#2f393d',[[s*.008,.095,.115,.003],[s*.025,.104,.113,.003],
      [s*.047,.102,.105,.003],[s*.073,.097,.084,.003]]);
    // Earmuffs: cushion, dark sealing lip, shell, articulated wire cradle.
    oval(rubber,s*.083,.06,-.013,.019,.056,.042,16);
    oval('#303536',s*.094,.06,-.013,.02,.053,.041,16);
    oval(ear,s*.101,.06,-.013,.018,.047,.037,16);
    for(const j of [-1,1]){
      sweep('#80878b',[[s*.113,.155,-.011,.0021],[s*.121,.122,-.012+j*.009,.0021],
        [s*.12,.095,-.012+j*.025,.0021],[s*.117,.061,-.012+j*.031,.0021]]);
      oval(rubber,s*.112,.062,-.012+j*.029,.006,.008,.008,8);
    }
    tab(rubber,s*.113,.136,-.012,.012,.038,.027);
    // A separate chin strap follows the jaw instead of a head-sized black box.
    sweep('#343a3a',[[s*.079,.048,.017,.006],[s*.074,-.001,.033,.006],
      [s*.049,-.034,.065,.006],[s*.014,-.039,.069,.004]]);
  }
  piece(rubber,[[.091,.094,.114,-.012],[.12,.101,.119,-.008]],28,1,
    a=>[0,Math.min(0,cos(a))*.021,1]);
  tab('#414847',0,.079,-.124,.062,.028,.016);
  oval('#202928',0,.079,-.132,.018,.016,.007);
  // Rolled edge, slight rake at the bill, raised ribs and rear adjustment.
  const brim=a=>-.014*Math.max(0,cos(a))**3;
  piece(hat,[[.117,.112,.144,.015],[.121,.114,.147,.015],[.125,.114,.147,.015],
    [.129,.108,.139,.011],[.134,.103,.123,.003],[.152,.102,.122],
    [.175,.098,.115],[.197,.087,.104],[.217,.068,.083],[.228,.046,.063],[.233,.018,.026]],36,1,
    (a,y)=>[0,brim(a)*(1-smoothstep(y,.12,.15)),.89+.1*smoothstep(y,.124,.142)]);
  for(const s of [-1,1]){
    sweep(hat,[[s*.03,.166,-.106,.006],[s*.029,.198,-.089,.007],
      [s*.026,.225,-.048,.009],[s*.025,.233,.004,.009],[s*.027,.224,.049,.009],
      [s*.028,.206,.08,.008],[s*.032,.171,.105,.004]],10);
    for(let k=0;k<3;k++)tab('#5d6565',s*(.098-k*.001),.17,-.02+.016*k,.003,.004,.01);
    tab('#a6b4b8',s*.102,.145,.028,.004,.011,.04);
  }
  done();
}

// Compression at a bend forms diagonal ridges, not concentric rings.
// The seam side and twist phase are mirrored but the wrinkles are not.
function folds(s,axis,spread,width){
  return (a,y)=>{
    const crease=bump((y-axis)/spread);
    const rib=sin(7*a+y*11+s*.38)+.48*cos(11*a-y*13);
    const fold=sin(121*y+3.8*sin(s*a+y*3)+s*.8);
    const shade=.93+.063*rib+.105*fold*crease-.17*bump((abs(a-Math.PI)-1.57)/.11);
    return [width*(rib*.55+fold*crease),.007*crease*sin(s*a+31*y)+.002*sin(3*a+y*5),shade];
  };
}
function trousers(thigh,shin,shoe,mat,s,authored=false,visitor=false){
  let m;
  if(!authored){
  m=tailor(thigh,mat);
  m.piece(fabric,[[-.466,.052,.064],[-.448,.067,.076],[-.424,.072,.079,.006],
    [-.395,.068,.074],[-.38,.073,.076],[-.36,.071,.077],[-.338,.074,.08],
    [-.307,.072,.081],[-.272,.075,.088],[-.198,.079,.094],[-.132,.086,.102,-.005],
    [-.076,.087,.115,-.015],[-.017,.087,.121,-.016],[.022,.079,.114,-.013]],
    20,.9,folds(s,-.365,.067,.0033));
  // Bellows cargo pocket follows the taper of the thigh.
  m.piece(pocket,[[-.276,.009,.057,-.012,s*.078],[-.268,.013,.067,-.011,s*.079],
    [-.225,.014,.066,-.011,s*.081],[-.186,.01,.068,-.011,s*.081],
    [-.146,.012,.065,-.012,s*.084]],12,.48);
  m.piece(fabric,[[-.185,.007,.069,-.012,s*.092],[-.17,.008,.071,-.012,s*.091],
    [-.143,.007,.068,-.012,s*.085]],12,.38);
  m.sweep(seam,[[s*.093,-.263,-.013,.0017],[s*.097,-.219,-.011,.0017],[s*.092,-.185,-.012,.0017]]);
  m.done();
  m=tailor(shin,mat);
  m.piece(fabric,[[-.361,.068,.069],[-.348,.065,.07],[-.334,.07,.072],[-.314,.06,.067],
    [-.301,.065,.073],[-.28,.061,.067],[-.259,.063,.07],[-.224,.064,.074,-.005],
    [-.184,.069,.079,-.012],[-.131,.073,.082,-.013],[-.092,.07,.079,-.01],
    [-.061,.068,.075,-.005],[-.029,.067,.073],[.001,.069,.073],[.025,.066,.071],[.049,.058,.063]],
    18,.92,folds(s,-.319,.063,.003));
  m.piece(silver,[[-.276,.066,.072],[-.258,.067,.074],[-.241,.067,.076,-.004]],18,.92,
    (a,y)=>[.001*sin(7*a),.004*sin(a*s+.4),.91+.06*cos(5*a)]);
  m.done();
  }
  if(visitor&&addVisitorSneaker(shoe,mat,s))return;
  if(addWorkshopBoot(shoe,mat,s))return;
  m=tailor(shoe,mat);
  m.piece('#191f22',[[-.09,.059,.131,.045],[-.085,.064,.141,.047],[-.07,.065,.146,.05],
    [-.064,.065,.145,.05]],20,.53);
  m.piece('#424342',[[-.067,.066,.145,.05],[-.055,.064,.144,.049]],20,.57);
  m.piece(boot,[[-.055,.063,.144,.049],[-.034,.063,.141,.048],[-.011,.061,.134,.045],
    [.004,.055,.109,.026],[.034,.055,.075],[.077,.059,.073],[.102,.059,.068]],18,.79);
  m.piece('#25282a',[[-.057,.063,.046,.15],[-.034,.061,.045,.149],[-.01,.054,.035,.145],
    [.001,.041,.026,.142]],16,.65);
  for(let j=0;j<4;j++){
    const y=.002+j*.012,z=.136-j*.016;
    m.sweep('#59594f',[[-.034,y-.004,z-.008,.003],[0,y+.003,z+.002,.003],[.034,y+.006,z-.009,.003]]);
  }
  m.done();
}
// A stable material detail on the two existing close-view inspector sleeves.
// The outside lap seam and low-contrast weave follow the sleeve, not world
// coordinates; the original mesh, workwear strip, cuff and joints own their
// previous geometry. One mipmapped texture is shared by both sleeves.
function inspectorSleeveFinish(){
  const w=256,h=256,texels=new Uint8Array(w*h*4);
  for(let y=0;y<h;y++)for(let x=0;x<w;x++){
    const u=x/(w-1),v=y/(h-1);
    const seamFade=smoothstep(v,.095,.225)*(1-smoothstep(v,.946,.99));
    const lap=.25*bump((u-.951+.009*sin(v*12))/.016)*seamFade;
    const stitch=.083*bump((u-.924+.009*sin(v*12))/.011)*seamFade*(.54+.46*sin(v*310));
    const crease=v-.619+.068*(1-u)+.024*sin(u*5);
    const elbow=(.123*bump(crease/.023)+.064*bump((crease+.053)/.034))*(.34+.66*u);
    const yarn=.012*sin((x-y)*TAU/4)+.008*cos((x+2*y)*TAU/5);
    const value=Math.round(255*clamp(.992+stitch-lap-elbow+yarn,0,1));
    const p=4*(y*w+x);texels[p]=texels[p+1]=texels[p+2]=value;texels[p+3]=255;
  }
  const map=new T.DataTexture(texels,w,h);
  map.magFilter=T.LinearFilter;map.minFilter=T.LinearMipmapLinearFilter;
  map.generateMipmaps=true;map.needsUpdate=true;
  return new T.MeshStandardMaterial({name:'Matte workwear • lap seam',vertexColors:true,roughness:.97,map});
}

// A single bent cloth shell from shoulder to cuff. Elbow space blends along
// a quadratic centreline; rigid sections crossing at the elbow leave jagged
// triangle edges at the joint, particularly visible in the A2 side view.
function sleeve(upper,fore,mat,s,inspector,fitted=false,finish=null){
  const m=tailor(upper.parent,finish??mat);
  // Signed distances measured down the arm, from the shoulder joint.
  const profile=fitted?[
    // Slim twill at the wrist and a continuous rounded elbow; the actual
    // same arm joints and glove are retained underneath. Metres.
    [.545,.0345,.0385],[.535,.036,.0398],[.521,.0376,.0422],[.508,.038,.0430],
    [.493,.0390,.0438],[.476,.0392,.045],[.458,.0403,.0476],[.431,.0432,.0494],
    [.402,.0453,.0505],[.377,.047,.0524],[.353,.0480,.0531],[.336,.0485,.0530],
    [.322,.0481,.054],[.309,.0498,.0546],[.293,.0486,.0542],[.281,.0500,.0553],
    [.263,.0506,.0547],[.244,.052,.0556],[.222,.0525,.0569],[.193,.0534,.0577],
    [.166,.0540,.0599],[.130,.0546,.0614],[.104,.0553,.0632],[.081,.057,.0661,0,-s*.003],
    [.059,.0580,.0698,-.001,-s*.004],[.040,.061,.0715,-.003,-s*.008],
    [.019,.0619,.0737,-.004,-s*.014],[-.004,.0592,.0755,-.003,-s*.021],
    [-.019,.054,.071,-.002,-s*.031],[-.031,.047,.061,-.002,-s*.045],
    [-.041,.038,.052,-.001,-s*.055],[-.049,.029,.036,0,-s*.065],[-.053,.015,.025,0,-s*.074]
  ]:[
    [.535,.043,.043],[.522,.046,.046],[.509,.048,.048],[.496,.045,.047],
    [.478,.048,.05],[.458,.047,.049],[.43,.049,.055],[.401,.053,.059],
    [.38,.055,.06],[.364,.055,.062],[.347,.057,.062],[.332,.059,.064],
    [.316,.059,.064],[.301,.06,.065],[.284,.058,.063],[.268,.06,.064],
    [.254,.058,.064],[.243,.059,.066],[.217,.059,.067],[.181,.061,.068],
    [.151,.064,.069],[.124,.064,.071],[.098,.063,.074],[.083,.065,.073],
    [.062,.067,.078,0,-s*.004],[.041,.07,.081,0,-s*.006],
    [.019,.069,.087,0,-s*.009],[-.003,.068,.089,0,-s*.014],
    [-.019,.061,.087,0,-s*.023],[-.032,.052,.079,0,-s*.032],
    [-.043,.038,.069,0,-s*.048],[-.051,.026,.049,0,-s*.063],
    [-.056,.013,.023,0,-s*.073]
  ];
  const n=fitted?22:24;
  m.piece(fabric,profile.map(([d,...rest])=>[-d,...rest]),n,.965,(a,y)=>{
    const d=-y;
    if(fitted){
      const az=s*sin(a),front=cos(a);
      const cuffFold=sin(121*d+3.4*az)*bump((d-.502)/.050);
      const armhole=bump((d-.066+.035*az)/.021)*(.24+.76*Math.max(0,-az));
      const stitch=bump((az-.992)/.035)*smoothstep(d,.091,.18);
      const supporting=.0011*sin(a*7+d*23)+.0007*sin(11*a-18*d);
      const pull=-.0039*Math.max(0,az)*bump((d-.071)/.078)+.0033*armhole;
      const delta=.0021*cuffFold+pull+.0018*stitch+supporting;
      const vertical=.0031*armhole*front+.0028*cuffFold*az-.0090*Math.max(0,az)*bump((d+.015)/.057);
      const tint=.94-.054*armhole-.080*stitch+.042*cuffFold+.032*sin(5*a+d*17);
      return [delta,vertical,tint];
    }
    const bend=bump((d-.293)/.063),cuff=bump((d-.481)/.057);
    const roll=sin(143*d+3*sin(a+s*.37)+.53*cos(3*a+5*d));
    const line=sin(7*a+9*d+s*.3)+.58*sin(11*a-10*d);
    const seamLine=bump((a-(s>0?1.57:4.71))/.08);
    const shoulder=bump((d-.081)/.042);
    const distance=(.0041*bend+.0026*cuff+.0026*shoulder)*roll+.0017*line+.0011*seamLine;
    const shift=(.012*bend+.006*cuff+.004*shoulder)*sin(a*s+8*d)+.002*sin(3*a);
    const patch=smoothstep(-cos(a),.26,.62)*bump((d-.302)/.084);
    const ao=.93+.064*line+.08*roll-.24*patch-.11*seamLine-.16*bump((d-.533)/.012);
    return [distance,shift,ao];
  });
  const mesh=m.done(),g=mesh.geometry,attr=g.attributes.position;
  mesh.name='tailored-sleeve'+s;
  if(finish){
    const uv=new Float32Array(profile.length*n*2);
    for(let i=0;i<profile.length;i++)for(let j=0;j<n;j++){
      const k=2*(i*n+j);
      // A folded projection avoids a UV wrap seam across the closed ring.
      uv[k]=.5+.5*s*sin(j*TAU/n);
      uv[k+1]=clamp((profile[i][0]+.056)/.601,0,1);
    }
    g.setAttribute('uv',new T.BufferAttribute(uv,2));
  }
  const cut=attr.array.slice();
  // Across a bent elbow, store three oblique fabric inflections. The inside
  // stays active only when the forearm bends; this is not ringed padding.
  const fold=fitted?new Float32Array(profile.length*n):null;
  const rr=fitted?Array.from({length:n},(_,j)=>[sin(j*TAU/n),cos(j*TAU/n)]):null;
  if(fold)for(let i=0;i<profile.length;i++)for(let j=0;j<n;j++){
    const d=profile[i][0],[ac,bc]=rr[j];
    const centre=d-.304-.024*s*ac;
    const inside=Math.max(0,bc)**1.7;
    fold[i*n+j]=inside*(.0052*bump((centre-.017)/.013)-.0044*bump((centre-.002)/.012)+.0057*bump((centre+.019)/.013));
  }
  g.boundingSphere=new T.Sphere(point(s*.19,.24,.125),.56);
  attr.setUsage(T.DynamicDrawUsage);
  g.attributes.normal.setUsage(T.DynamicDrawUsage);
  const q=new T.Quaternion(),turn=new T.Quaternion(),lastArm=new T.Quaternion(),lastFore=new T.Quaternion();
  const origin=point(),elbowAxis=point(),v=point();
  let first=true;
  const bendSleeve=()=>{
    if(!first&&lastArm.equals(upper.quaternion)&&lastFore.equals(fore.quaternion))return;
    lastArm.copy(upper.quaternion);lastFore.copy(fore.quaternion);first=false;
    elbowAxis.copy(down).applyQuaternion(fore.quaternion);
    const compression=fold?smoothstep(1+elbowAxis.y,.024,.28):0;
    for(let i=0;i<profile.length;i++){
      const d=profile[i][0],radius=.141,offset=d-armLength;
      const u=clamp((offset+radius)/(2*radius),0,1);
      const travel=offset>radius?offset:radius*u*u;
      q.identity().slerp(upper.quaternion,smoothstep(d,fitted?-.008:-.019,fitted?.127:.119));
      origin.set(0,travel-d,0).addScaledVector(elbowAxis,travel).applyQuaternion(q).add(upper.position);
      q.multiply(turn.identity().slerp(fore.quaternion,u));
      for(let j=0;j<n;j++){
        const k=(i*n+j)*3;
        if(fold){
          const [ac,bc]=rr[j],rise=compression*fold[i*n+j];
          v.set(cut[k]+ac*rise,cut[k+1]+d,cut[k+2]+bc*rise);
        }else v.set(cut[k],cut[k+1]+d,cut[k+2]);
        v.applyQuaternion(q).add(origin);
        v.toArray(attr.array,k);
      }
    }
    attr.needsUpdate=true;
    updateClothNormals(g);g.boundingBox=null;
  };

  const cuff=tailor(fore,mat);
  if(fitted){
    // Skinny turned cuff overlaps sleeve and leaves the original glove seal.
    cuff.piece(seam,[[-.267,.034,.037],[-.260,.0364,.040],[-.243,.0374,.0410],[-.230,.0395,.0433]],18,.95);
    cuff.piece('#4b5351',[[-.278,.0335,.036],[-.268,.035,.037],[-.253,.0358,.039]],16);
  }else{
    cuff.piece(seam,[[-.263,.038,.04],[-.251,.042,.045],[-.24,.046,.047],
      [-.229,.048,.051]],18,.94);
    cuff.piece('#4b5351',[[-.278,.034,.036],[-.253,.04,.041]],16);
  }
  if(!inspector&&!addRelaxedGlove(fore,mat,s)){
    cuff.oval(glove,0,-.299,.002,.029,.058,.041);
    cuff.sweep(glove,[[s*.002,-.288,.025,.018],[-s*.015,-.314,.042,.015],[-s*.023,-.345,.041,.01]]);
    for(let j=0;j<4;j++){
      const z=.034-.019*j,l=.389-.008*abs(j-1)-.007*(j===3);
      cuff.sweep(glove,[[0,-.322,z,.012],[0,-.35,z,.011],[-s*.009,-l+.009,z-.004,.01],[-s*.016,-l,z-.008,.007]]);
    }
  }
  cuff.done();
  return bendSleeve;
}

// The existing A2 observer's screen is a physical modelled prop. Give it
// one useful, legible local station mark, with no live measurements, names,
// actions, completion colours, or imitation of the real records UI.
function w01TabletFace(pad){
  const canvas=document.createElement('canvas');
  canvas.width=384;canvas.height=246;
  const g=canvas.getContext('2d');
  if(!g)return false;
  g.fillStyle='#16282d';g.fillRect(0,0,384,246);
  g.fillStyle='#34464b';g.fillRect(12,14,360,33);
  g.fillStyle='#bcc4c1';g.font='600 20px system-ui,"PingFang SC",sans-serif';
  g.textBaseline='middle';g.fillText('工位示意',26,30);
  g.fillStyle='#95a79f';g.fillRect(14,184,356,2);
  g.fillStyle='#e0e7df';g.font='700 106px system-ui,sans-serif';g.fillText('W–01',21,123);
  g.fillStyle='#cbd4ce';g.font='600 29px "PingFang SC","Microsoft YaHei",sans-serif';g.fillText('焊接单元',24,214);
  const map=new T.CanvasTexture(canvas);
  map.colorSpace=T.SRGBColorSpace;map.anisotropy=4;
  const face=new T.Mesh(new T.PlaneGeometry(.208,.132),
    new T.MeshStandardMaterial({name:'W-01 offline station screen',map,emissiveMap:map,
      emissive:0xffffff,emissiveIntensity:.15,roughness:.66,metalness:0}));
  face.name='W-01 offline station card';face.position.z=-.0169;face.rotation.y=Math.PI;
  pad.add(face);return true;
}
function device(pad,mat,stationCard=false){
  const {tab,oval,sweep,done}=tailor(pad,mat);
  tab(rubber,0,0,0,.244,.171,.022);
  tab('#3f4a4e',0,0,-.011,.229,.156,.005);
  if(!stationCard||!w01TabletFace(pad)){
    tab('#9fb7bd',0,0,-.014,.209,.134,.002);
    tab('#2a505b',0,.053,-.016,.207,.024,.001);
    for(let k=0;k<4;k++){
      tab('#44626c',-.021,.024-k*.023,-.016,.128-.01*(k%2),.005,.001);
      tab('#356f66',.072,.024-k*.023,-.016,.029,.011,.001);
    }
  }
  tab('#3e4a4d',0,0,.011,.158,.103,.009);
  const grip=addTabletGloves(pad,mat);
  if(grip){done();return grip;}
  for(const s of [-1,1]){
    const x=s*.139;
    // Gloves are in tablet coordinates, so the palm and curled fingers stay
    // in contact throughout the wrist tilt. The elbow is solved to the grip.
    sweep(glove,[[s*.154,-.075,.018,.031,.029],[x,-.049,.01,.028,.026],
      [s*.131,-.012,.008,.024,.024],[s*.127,.019,.011,.016,.017]],12);
    for(let j=0;j<4;j++){
      const y=.019-.018*j,tip=.058+abs(1-j)*.008+.008*(j===3);
      sweep(j<2?glove:'#46504e',[[s*.137,y,.007,.011],[s*.125,y,.022,.011],
        [s*.102,y-.002,.028,.011],[s*(tip+.009),y+.002,.024,.01],[s*tip,y+.002,.022,.007]],8);
    }
    oval('#4c5751',s*.136,-.049,-.005,.019,.031,.024);
    if(s===1)sweep(glove,[[x,-.047,-.009,.016],[s*.12,-.028,-.028,.015],
      [s*.1,-.015,-.03,.013],[s*.096,-.011,-.028,.008]],10);
  }
  done();
  const thumb=pivot(pad,-.139,-.047,-.012);
  const hand=tailor(thumb,mat);
  hand.sweep(glove,[[0,0,0,.016],[.017,.017,-.017,.015],[.035,.029,-.019,.013],
    [.051,.034,-.016,.012],[.056,.036,-.015,.008]],10);
  hand.done();
  return thumb;
}

function shadowMaterial(){
  const size=48,bytes=new Uint8Array(size*size*4);
  for(let i=0;i<size*size;i++){
    const x=((i%size)+.5)*2/size-1,z=(Math.floor(i/size)+.5)*2/size-1;
    bytes[i*4+3]=Math.round(155*pow(Math.max(0,1-x*x-z*z),2));
  }
  const tex=new T.DataTexture(bytes,size,size);
  tex.magFilter=T.LinearFilter;tex.needsUpdate=true;
  return new T.MeshBasicMaterial({map:tex,transparent:true,depthWrite:false});
}

const armLength=.302,foreLength=.258,thighLength=.425,shinLength=.431;
// Local foot pose during the existing stationary turnaround. Alternate
// short steps; the other foot keeps its world position *and yaw*. Inbound
// and outbound rest stance match the old walk exactly. No camera timing.
function turnPlacement(raw,s,pose,total=Math.PI,stanceHalf=.103){
  const segment=Math.min(3,Math.floor(raw*4)),time=clamp(raw*4-segment,0,1);
  const initial=s===1?0:1,active=segment>=initial&&((segment-initial)&1)===0;
  const last=s===1?.29:.61;
  let angle=segment<initial?0:segment<initial+2?last:1;
  if(active)angle=segment===initial?last*smoothstep(time,0,1):last+(1-last)*smoothstep(time,0,1);
  const yaw=total*(angle-smoothstep(raw,0,1)),x=s*stanceHalf,z=s*.087;
  pose.x=x*cos(yaw)+z*sin(yaw);pose.z=z*cos(yaw)-x*sin(yaw);
  pose.yaw=yaw+s*.156;
  pose.lift=active?.034*pow(sin(Math.PI*time),1.55):0;
  pose.shift=.20*pow(sin(Math.PI*time),2);
  pose.active=active;
}

// Fixed W-01 inspector: range and foot contacts stay the same. These are
// invented workplace *poses*, not records, emergency instructions or taps
// on the application's real UI. The tablet and both grips use the old IK.
// Semantic key poses: lift, eyes-to-tablet, screen frame, weight, wrist tilt,
// thumb press. No RNG, accumulating timer, or trigger based on FPS.
const workPose={
  stand:[.10,0,.40,0,0,0],
  observe:[.17,0,.34,-.38,-.18,0],
  frame:[.25,0,.86,.43,.34,0],
  prepare:[.38,.32,.58,.20,.23,0],
  read:[.93,1,.46,-.22,-.16,0],
  review:[.76,1,.46,.19,.28,0],
  note:[1,1,.46,-.09,-.24,.77],
  verify:[.87,.96,.45,.28,.02,0],
  lower:[.45,.52,.50,.12,.16,0],
  wait:[.12,0,.52,.44,-.31,0],
  settle:[.21,0,.31,-.26,.12,0],
};
const workScores=[
 [[0,'stand'],[2.2,'observe'],[7.8,'observe'],[10.6,'frame'],[13,'frame'],
  [15,'prepare'],[18.2,'read'],[23.1,'read'],[25.4,'verify'],
  [26.42,'note'],[27.31,'verify'],[31.2,'review'],[34.7,'lower'],
  [38,'wait'],[48.6,'wait'],[51.9,'frame'],[54.7,'observe'],
  [57.9,'prepare'],[61.6,'review'],[65.3,'verify'],[68.7,'lower'],
  [72.6,'settle'],[75.9,'observe'],[78,'stand']],
 [[0,'stand'],[2.9,'settle'],[5.4,'prepare'],[8.8,'review'],[11.7,'read'],
  [15.4,'verify'],[17.07,'note'],[18.31,'review'],[22.6,'lower'],[26.5,'frame'],
  [31.2,'frame'],[34.1,'wait'],[42.5,'observe'],[46.6,'observe'],
  [50.2,'prepare'],[53.8,'read'],[58.8,'review'],[62,'lower'],[65.8,'settle'],
  [70.8,'wait'],[75.7,'observe'],[78,'stand']],
 [[0,'stand'],[3.2,'frame'],[9.3,'observe'],[15.7,'observe'],
  [18.6,'prepare'],[22.4,'read'],[26.7,'review'],[30.2,'verify'],
  [31.88,'note'],[32.7,'review'],[37,'lower'],[40.8,'settle'],[48.3,'wait'],
  [50.8,'frame'],[57.7,'wait'],[62.1,'prepare'],[66.4,'review'],
  [69.6,'lower'],[74.2,'observe'],[78,'stand']],
];
// Explicit continuity across work cycles; a stable slight time shift keeps a
// new inspection from reusing exactly the same timing on a later visit.
export function sampleInspectorArc(seconds, out={}){
  const s=Number.isFinite(seconds)?Math.max(0,seconds):0;
  const cycle=Math.floor(s/78),raw=s%78;
  const k=(cycle%3+Math.floor(cycle/3)%3)%3;
  const curve=workScores[k],seed=(Math.imul((cycle+1)|0,0x165667b1)>>>8)>>>0;
  const t=raw+(seed/0xffffff-.5)*2.2*sin(Math.PI*raw/78)**2;
  let i=1;
  while(i<curve.length-1&&t>curve[i][0])i++;
  const [a,ak]=curve[i-1],[b,bk]=curve[i],lo=workPose[ak],hi=workPose[bk],w=smoothstep(t,a,b);
  const lerp=j=>lo[j]+(hi[j]-lo[j])*w;
  out.lift=lerp(0);out.read=lerp(1);out.frame=lerp(2);
  out.weight=lerp(3);out.tilt=lerp(4);out.press=lerp(5);
  out.phase=w<.5?ak:bk;
  return out;
}

// B1's aisle inspector watches the modeled L01 guard and the suspended
// tool in turn, then lowers/raises the existing tablet while staying put.
// The movement is illustrative, not a real checklist, click or assessment.
const assemblyCues={
  settle:[0,.28,.45,0],guard:[0,.94,.04,0],tool:[0,.02,.96,0],
  read:[.91,.32,.07,0],note:[1,.32,.06,1]
};
// [tablet read, guard, tool, incidental thumb flex], smoothly scored in
// seconds. Alternate order of the second scan and reading hold.
const l01Scores=[
  [[0,'settle'],[3.8,'guard'],[8.9,'guard'],[13.9,'tool'],[20.7,'tool'],
   [23.8,'read'],[28.0,'read'],[29.0,'note'],[31.0,'read'],[34.7,'read'],
   [39.5,'settle'],[44.0,'guard'],[48.4,'guard'],[54.4,'tool'],[59.0,'tool'],[66,'settle']],
  [[0,'settle'],[4.7,'tool'],[11.4,'tool'],[16.2,'guard'],[21.9,'guard'],
   [26.3,'read'],[31.4,'read'],[32.2,'note'],[34.3,'read'],[37.1,'read'],
   [42.8,'tool'],[47.5,'tool'],[51.8,'guard'],[57.6,'guard'],[66,'settle']]
];
export function sampleAssemblyInspection(seconds,out={}){
  const t=Number.isFinite(seconds)?Math.max(0,seconds):0,n=Math.floor(t/66),u=t-66*n,points=l01Scores[n%2];
  let i=1;while(i<points.length-1&&u>points[i][0])i++;
  const [a,aKey]=points[i-1],[b,bKey]=points[i],mix=smoothstep(u,a,b),p=assemblyCues[aKey],q=assemblyCues[bKey];
  const lerp=j=>p[j]+(q[j]-p[j])*mix;
  out.read=lerp(0);out.guard=lerp(1);out.tool=lerp(2);out.press=lerp(3);
  out.toolGaze=out.tool/(out.guard+out.tool);
  if((aKey==='guard'&&bKey==='tool')||(aKey==='tool'&&bKey==='guard')){
    // A brief head-led refocus between the existing two equipment points.
    // The original body and tablet timings continue behind this cue.
    const start=a+.22*(b-a),finish=Math.min(b,start+1.18);
    const gaze=smoothstep(u,start,finish);
    out.toolGaze=blend(p[2]/(p[1]+p[2]),q[2]/(q[1]+q[2]),gaze);
  }
  out.phase=mix<.5?aKey:bKey;return out;
}
// B2: an existing observer compares the actual rack sign and its guard
// from the same aisle footprint, then raises a visual-only tablet. This
// animation is not a control or checklist, and opens no staff record.
const stockPoses=Object.freeze({
  rest:[.08,0,0,0,0],label:[.14,0,.99,0,0],guard:[.27,0,0,.99,0],
  reach:[.61,.15,.43,0,0],read:[1,.99,0,0,0],check:[.95,1,0,0,.96],
  recheck:[.87,.63,.48,0,0],lower:[.38,.28,.33,0,0],
});
const stockLoop=49.6;
const stockTimes=[
  [[0,'rest'],[2.4,'label'],[7.9,'label'],[10.95,'guard'],[15.0,'guard'],
   [17.95,'reach'],[20.8,'read'],[23.8,'read'],[24.58,'check'],[25.78,'read'],
   [29.1,'recheck'],[31.0,'read'],[34.7,'lower'],[37.0,'rest'],[43.5,'rest'],
   [46.2,'label'],[49.6,'rest']],
  [[0,'rest'],[3.7,'guard'],[7.2,'guard'],[11.1,'label'],[16.1,'label'],
   [20.1,'reach'],[22.7,'read'],[27.0,'read'],[27.86,'check'],[29.24,'read'],
   [32.5,'lower'],[37.6,'rest'],[42.8,'label'],[46.7,'lower'],[49.6,'rest']],
  // Pause at the guard, then double-check the rack sign before opening
  // the already-held tablet; no new arm target or task.
  [[0,'rest'],[4.4,'label'],[8.5,'label'],[11.8,'guard'],[16.9,'guard'],
   [20.5,'label'],[23.1,'label'],[25.7,'reach'],[29.7,'read'],[32.8,'read'],
   [33.54,'check'],[34.87,'read'],[38.0,'recheck'],[40.9,'lower'],
   [44.3,'rest'],[49.6,'rest']]
];
export function sampleWarehouseCheck(seconds,out={}){
  const s=Number.isFinite(seconds)?Math.max(0,seconds):0,n=Math.floor(s/stockLoop),t=s-n*stockLoop;
  const rows=stockTimes[n%stockTimes.length];
  let i=1;
  while(i<rows.length-1&&t>rows[i][0])i++;
  const [a,an]=rows[i-1],[b,bn]=rows[i],f=smoothstep(t,a,b),l=stockPoses[an],h=stockPoses[bn];
  const value=j=>l[j]+(h[j]-l[j])*f;
  out.lift=value(0);out.read=value(1);out.label=value(2);out.guard=value(3);out.touch=value(4);
  return out;
}
// A3 may look at the existing closed booth from the aisle, never reach
// across the guards or start an actual task. One local visual I/O prop.
const paintObserverBeats=[
  [[0,0,0,0,0,0],[3.1,1,0,0,0,0],[8.4,1,0,0,0,0],[11.7,0,1,0,0,0],
   [14.5,0,1,0,0,0],[17.7,0,0,1,1,0],[21.4,0,0,1,1,0],[22.3,0,0,1,1,.84],
   [23.4,0,0,1,1,0],[26.8,0,0,1,1,0],[29.7,1,0,.34,0,0],[34.4,.71,0,0,0,0],[39.4,0,0,0,0,0]],
  [[0,0,0,0,0,0],[4.6,0,1,0,0,0],[8.2,0,1,0,0,0],[11.9,1,0,0,0,0],
   [16.6,1,0,0,0,0],[20.0,0,0,1,1,0],[24.5,0,0,1,1,0],[25.4,0,0,1,1,.76],
   [26.8,0,0,1,1,0],[30.7,0,.63,.64,0,0],[34.3,0,1,0,0,0],[39.4,0,0,0,0,0]],
  // A longer frame-to-latch glance, followed by one shorter tablet read.
  [[0,0,0,0,0,0],[3.9,1,0,0,0,0],[10.7,1,0,0,0,0],[14.4,.38,.62,0,0,0],
   [18.7,0,1,0,0,0],[22.1,0,.42,.51,0,0],[25.4,0,0,1,1,0],
   [26.93,0,0,1,1,.72],[28.08,0,0,1,1,0],[30.84,.25,.50,.52,.24,0],
   [34.1,.88,0,0,0,0],[39.4,0,0,0,0,0]]
];
function samplePaintObserver(seconds,out){
  const k=Math.floor(seconds/39.4),t=seconds-k*39.4,rows=paintObserverBeats[k%paintObserverBeats.length];
  let i=1;while(i<rows.length-1&&t>rows[i][0])i++;
  const a=rows[i-1],b=rows[i],w=smoothstep(t,a[0],b[0]);
  out.upper=blend(a[1],b[1],w);out.lower=blend(a[2],b[2],w);
  out.lift=blend(a[3],b[3],w);out.read=blend(a[4],b[4],w);out.press=blend(a[5],b[5],w);
}
// Quiet waiting at a modeled window: no software action, worker or record.
export function sampleRegistration(seconds,out={}){
  const s=Number.isFinite(seconds)?Math.max(0,seconds):0,c=Math.floor(s/48),t=s-48*c;
  const offer=(a,b,k,d)=>smoothstep(t,a,b)*(1-smoothstep(t,k,d));
  out.lookAlong=offer(5.8,7.9,10.1,13.5);
  const late=c%2===1?2.4:0;
  out.fold=offer(13.4+late,16.8+late,21.7+late,26.3+late);
  out.settle=offer(27.9,31.6,36.9,43.2);
  return out;
}
// MC–01 is a rendered training machine: the right-side screen says
// “设备未联机”. This observer can check it visually and revisit a personal
// checklist; the animation never touches a control or reports a fault.
const mc01=Object.freeze({
  waiting:Object.freeze([6.03,9.42]), observation:Object.freeze([7.18,8.34]),
  display:point(7.180,1.790,6.888), handle:point(6.079,1.515,6.787)
});
const a1Cycle=34.4,mc01Travel=Math.hypot(mc01.observation[0]-mc01.waiting[0],mc01.observation[1]-mc01.waiting[1]);
// Fixed stance anchors expressed in metres along the already validated
// flat approach. Each row is [walk-distance fraction on/off, target ankle
// station, swing lift]. The opposite foot supports the body in between.
const mc01Steps=[
  [[.028,.186,.315,.066],[.380,.573,.947,.071],[.767,.938,mc01Travel-.087,.047]],
  [[.188,.376,.648,.073],[.575,.763,1.259,.065],[.940,1,mc01Travel+.087,.035]]
];
function mc01FootSample(side,progress,hold,out){
  const rows=mc01Steps[side<0?0:1];let from=side*.087,at=from,lift=0,pitch=0;
  for(const [a,b,end,h] of rows){
    if(progress<=a)break;
    if(progress<b){
      const u=clamp((progress-a)/(b-a),0,1);
      // f, f′, f″ are continuous at plant/pickup. No authored swing is
      // driven by frame count or by the player bumping into this actor.
      const f=u*u*u*(10+u*(-15+6*u)),arc=sin(Math.PI*u)**2;
      at=from+(end-from)*f;
      lift=h*arc*(1-hold);
      pitch=.30*sin(TAU*u)*arc*(1-hold);
      break;
    }
    from=at=end;
  }
  out.forward=at-progress*mc01Travel;out.lift=lift;out.pitch=pitch;
}

const signedYaw=(a,b)=>Math.atan2(sin(a-b),cos(a-b));
const lookAt=(u,v)=>Math.atan2(v[0]-u[0],v[1]-u[1]);
const walkTo=lookAt(mc01.waiting,mc01.observation);
const walkFrom=lookAt(mc01.observation,mc01.waiting);
const lookScreen=Math.atan2(mc01.display.x-mc01.observation[0],mc01.display.z-mc01.observation[1]);
const blend=(a,b,u)=>a+(b-a)*u;
const a1Cues=[
  // [seconds, display fraction, tablet lift, gaze to tablet, thumb flex]
  [0,1,0,0,0],[4.7,1,0,0,0],[5.85,1,.07,0,0],[6.5,0,.08,0,0],
  [8.1,0,.10,0,0],[8.85,1,.14,0,0],[10.95,1,.18,0,0],[12.15,1,1,1,0],
  [13.38,1,1,1,0],[13.77,1,1,1,.82],[14.14,1,1,1,0],[15.8,1,.89,1,0],
  [16.46,1,.74,0,0],[17.84,1,.58,0,0],[19.3,1,.08,0,0],
  [24.2,1,.03,0,0],[26.9,1,.39,.68,0],[28.8,1,.39,.68,0],[31.7,1,0,0,0],[34.4,1,0,0,0]
];
function sampleMC01(seconds,out){
  const t=seconds%a1Cycle, start=mc01.waiting, end=mc01.observation;
  const leg=(on,off,a,b,yaw)=>{
    const w=clamp((t-on)/(off-on),0,1),u=smoothstep(w,0,1);
    out.x=blend(a[0],b[0],u);out.z=blend(a[1],b[1],u);out.yaw=yaw;
    out.phase=(u*2)%1;out.pace=.82*4*w*(1-w);out.footProgress=u;
  };
  const at=(p,yaw)=>{out.x=p[0];out.z=p[1];out.yaw=yaw;out.phase=out.pace=0;out.footProgress=null;};
  const pivot=(p,from,to,on,off)=>{
    at(p,from);const u=clamp((t-on)/(off-on),0,1);
    out.turn=u;out.turnAngle=signedYaw(to,from);out.yaw+=out.turnAngle*smoothstep(u,0,1);
  };
  out.turn=-1;out.turnAngle=0;
  if(t<2.6)at(start,walkTo);
  else if(t<4.7)leg(2.6,4.7,start,end,walkTo);
  else if(t<5.92)pivot(end,walkTo,lookScreen,4.7,5.92);
  else if(t<19.3)at(end,lookScreen);
  else if(t<20.83)pivot(end,lookScreen,walkFrom,19.3,20.83);
  else if(t<22.93)leg(20.83,22.93,end,start,walkFrom);
  else if(t<24.41)pivot(start,walkFrom,walkTo,22.93,24.41);
  else at(start,walkTo);
  out.forward=1;
  if(t>=4.7&&t<19.3)out.forward=1-smoothstep(t,4.75,6.11)+smoothstep(t,18.15,19.3);
  // Ease the existing head aim across departure and the final turn.
  // The walking, turn windows, foot contacts and tablet cues stay fixed.
  else if(t<=2.6||t>=24.75)out.forward=.57;
  else if(t<2.92)out.forward=.57+.43*smoothstep(t,2.6,2.92);
  else if(t>=24.41)out.forward=1-.43*smoothstep(t,24.41,24.75);
  let i=1;while(t>a1Cues[i][0])i++;
  const a=a1Cues[i-1],b=a1Cues[i],w=smoothstep(t,a[0],b[0]);
  out.display=blend(a[1],b[1],w);
  out.lift=blend(a[2],b[2],w);
  out.read=blend(a[3],b[3],w);
  out.press=blend(a[4],b[4],w);
  return out;
}
function makeMC01Inspection(walk){
  if(!walk?.free||!walk.trace)return null;
  const [a,b]=[mc01.waiting,mc01.observation];
  if(!walk.free(...a,[])||!walk.free(...b,[])
    ||walk.trace(...a,b[0]-a[0],b[1]-a[1],[]).t<.999999
    ||walk.trace(...b,a[0]-b[0],a[1]-b[1],[]).t<.999999)return null;
  let elapsed=0,previous=0,quietFeet=0;
  let current=sampleMC01(0,{}),next={};
  const visitorCapsule={x:0,z:0,r:.35,low:0,high:1.95};
  const visitors=[visitorCapsule];
  return function tick(seconds,eye){
    if(seconds+1e-7<previous){elapsed=0;previous=seconds;quietFeet=0;sampleMC01(0,current);}
    const dt=clamp(seconds-previous,0,.102);previous=seconds;
    sampleMC01(elapsed+dt,next);
    const dx=next.x-current.x,dz=next.z-current.z;
    if(Math.hypot(dx,dz)>.001&&eye&&Number.isFinite(eye[0])&&Number.isFinite(eye[2])){
      visitorCapsule.x=eye[0];visitorCapsule.z=eye[2];
      // Do not enter an occupied aisle and don't advance the score while
      // blocked. The runtime is still local art; it never sees a user ID.
      if(walk.trace(current.x,current.z,dx,dz,visitors).t<.999999){
        current.pace=0;
        quietFeet=Math.min(1,quietFeet+dt/.16);current.gaitHold=smoothstep(quietFeet,0,1);
        return current;
      }
    }
    quietFeet=Math.max(0,quietFeet-dt/.24);next.gaitHold=smoothstep(quietFeet,0,1);
    elapsed+=dt;[current,next]=[next,current];
    return current;
  };
}

function person(parent,slot,code,clothes,gear,shadows,prints,player=false){
  const visitor=code==='VISITOR';
  const inspector=!visitor&&(slot===0||slot===4),observing=!visitor&&slot>=2&&!inspector;
  const checkShield=code==='A2'&&slot===0,checkAssembly=code==='B1'&&slot===0;
  const checkStock=code==='B2'&&slot===0;
  const checkPaint=code==='A3'&&slot===0;
  const checkWeldPane=code==='A2'&&slot===2;
  const root=pivot(parent),hips=pivot(root),chest=pivot(hips),head=pivot(chest,0,.627,.023);
  const id=player?'anonymous-walk-avatar':visitor?'registration-visitor':slot===0?'inspector':slot===1?'walker':'station-'+(slot-1);
  if(player)root.userData.walkAvatar=true;
  root.name=id;
  const anchor=pivot(head,0,.309,0);
  anchor.name=id+'-anchor';
  const vest=inspector?(code==='B2'?'#df7626':'#bfd445'):slot===2||slot===5?'#c5ce56':'#e96a29';
  const helmet=['#e9ebe6','#efb032','#e4a72d','#e2e6df','#e6e9e6','#eeac32'][slot];
  const uniform=visitor?addVisitorGarment(root):player||code==='A2'&&slot===0?addAuthoredUniform(root,{playerCollar:player}):null;
  const neckWear=player&&uniform?.replaceCollar?playerNeckWear(chest,head,clothes):null;
  // The A1 aisle inspector uses the original fitted woven workwear
  // pattern; required PPE and tablet handling are still the same role.
  const fittedInspector=code==='A1'&&slot===0;
  // Only the existing L01 floor observer uses the familiar continuous
  // trousers and fitted sleeves. Keep his own high-visibility vest, radio,
  // PPE, cuffs, real grips and all existing placement/authorization.
  const fittedAssembly=checkAssembly;
  const leftLineObserver=code==='B1'&&slot===2;
  const shaped=(observing||fittedInspector||fittedAssembly)
    ?addObserverWorkwear(root,{l01Fit:fittedAssembly,leftLineCut:leftLineObserver}):null;
  const plantedLeftLine=leftLineObserver&&shaped?.leftLineCutApplied;
  if(uniform&&inspector)inspectorRadio(chest,clothes);
  else if(!uniform)jacket(chest,clothes,visitor?null:vest,inspector,prints,!!shaped,fittedInspector&&!!shaped);
  if((fittedInspector||fittedAssembly)&&shaped)inspectorRadio(chest,clothes,fittedInspector?'A1 original belt radio':'B1 original belt radio');
  if(!(code==='A2'&&slot===0&&addDetailedInspectorPPE(head,helmet,'#ad4125')))
    protection(head,gear,helmet,code==='A2'?'#ad4125':'#bc8426');
  const pad=inspector?pivot(chest):null;
  if(fittedInspector&&pad)pad.name='mc01-inspection-tablet';
  if(checkStock&&pad)pad.name='b2-stock-inspection-tablet';
  const thumb=pad?device(pad,gear,checkShield):null;
  function shadow(w,d,material=shadows){
    const plane=new T.Mesh(new T.PlaneGeometry(w,d),material);
    plane.rotation.x=-Math.PI/2;plane.position.y=.014;
    root.add(plane);
    return plane;
  }
  const supportShade=shadow(.96,1.06,player?shadows.clone():shadows);
  if(player)supportShade.name='walk-avatar-floor-shadow';
  const sleeveFinish=(fittedInspector||checkPaint)&&!uniform?inspectorSleeveFinish():null;
  const sides=[-1,1].map(s=>{
    const upper=pivot(chest,s*.196,.504,.007),fore=pivot(upper,0,-armLength,0);
    const thigh=pivot(hips,s*.091,0,0),shin=pivot(thigh,0,-thighLength,0),shoe=pivot(shin,0,-shinLength,0);
    const drape=uniform?null:sleeve(upper,fore,clothes,s,inspector,observing||!!((fittedInspector||fittedAssembly)&&shaped),sleeveFinish);
    if((player||visitor)&&uniform)addRelaxedGlove(fore,clothes,s);
    trousers(thigh,shin,shoe,clothes,s,!!(uniform||shaped),visitor);
    if(fittedAssembly&&shaped?.l01FitApplied){
      // Precisely the original B1 reflective strip. The replacement workwear
      // owns only the woven layers, not this PPE presentation.
      const tape=tailor(shin,clothes);
      tape.piece(silver,[[-.276,.066,.072],[-.258,.067,.074],[-.241,.067,.076,-.004]],18,.92,
        (a,y)=>[.001*sin(7*a),.004*sin(a*s+.4),.91+.06*cos(a)]);
      tape.done().name='L01 original reflective strip'+s;
    }
    if(fittedInspector&&shaped&&s===-1)a1CargoFold(thigh,clothes,s);
    upper.name='sleeve'+s;fore.name='cuff'+s;shoe.name='boot'+s;
    return {s,upper,fore,thigh,shin,shoe,drape,contact:shadow(.31,.51)};
  });
  // Shared per-actor scratch vectors, no per-frame allocation. Project the
  // elbow pole onto the wrist plane to fix both bone lengths at all times.
  const wrist=point(),axis=point(),bend=point(),joint=point(),inverse=new T.Quaternion();
  const sole=point(),up=point(0,1,0),target=new T.Quaternion();
  const lowEuler=player?new T.Euler():null,lowSole=player?point():null;
  const rampTilt=player?new T.Euler():null,rampQ=player?new T.Quaternion():null;
  const placement=[{},{}];
  const mcFeet=fittedInspector?[{},{}]:null,feetEuler=fittedInspector?new T.Euler():null;
  const visitorBeat=visitor?{}:null,standingFoot=visitor?point():null;
  // Existing window centre, not a person behind the glass.
  const registry=visitor?point(-11.116,1.57,59.29):null;
  const visitorAim=visitor?point():null,visitorEye=visitor?point():null;
  const inspection=point(),bodyInv=new T.Quaternion();
  const cncScreen=fittedInspector?point():null,cncEyeOffset=fittedInspector?point():null,cncAim=fittedInspector?point():null;
  const heldGaze=checkShield?point():null,targetGaze=checkShield?point():null,eyeOffset=checkShield?point():null;
  const heroBeat=checkShield?{}:null,assemblyBeat=checkAssembly?{}:null,stockBeat=checkStock?{}:null;
  // Literal existing rack geometry: near R–01 storage plate and left rack
  // foot guard, both in the inspector's hall. Never target the forklift.
  const stockSign=checkStock?point(4.729,1.599,2.752):null,
    stockGuard=checkStock?point(3.433,.599,3.042):null,
    stockRest=checkStock?point(2.98,1.415,4.62):null;
  const stockAim=checkStock?point():null,stockScreen=checkStock?point():null,stockEye=checkStock?point():null;
  const paintBeat=checkPaint?{}:null;
  // Existing closed aisle-side casing, not the front window on the far
  // face or an imagined control: look along the folded panel and low sill.
  const paintUpper=checkPaint?point(3.550,1.993,5.712):null;
  const paintLower=checkPaint?point(3.550,.861,4.386):null;
  const paintNeutral=checkPaint?point(3.206,1.602,5.186):null;
  const paintAttention=checkPaint?point():null,paintScreen=checkPaint?point():null,paintEye=checkPaint?point():null;

  // Near west cell's real smoked shield: aisle side of the jamb at z=3.115
  // and the lower gasket at y=.695. The worker observes from their own
  // footprint. No look at the arc itself, touch, simulated control or PPE change.
  const weldJamb=checkWeldPane?point(-3.077,1.45,3.115):null,
    weldGasket=checkWeldPane?point(-3.072,.704,3.78):null;
  const weldAim=checkWeldPane?point():null,weldEye=checkWeldPane?point():null,
    weldRest=checkWeldPane?new T.Quaternion():null,weldPose=checkWeldPane?new T.Euler():null;
  // Existing L01 aisle-side guard cap and the current assembly tool marker.
  // Resolve the eye in the present chest pose; keep tools and PPE untouched.
  const guardEye=checkAssembly?point(3.54,.80,7.595):null,toolEye=checkAssembly?point(5.119,1.802,6.675):null;
  const caseAim=checkAssembly?point():null,screenAim=checkAssembly?point():null,eyeStem=checkAssembly?point():null;
  // Neutral flat plant computed from the exact existing rest pose.
  const neutralPlant=sides.map(({s})=>{
    const y=.927-.09,roll=Math.atan2(s*.012,y),z=s*.087,below=Math.hypot(y,s*.012);
    const r=Math.min(thighLength+shinLength,Math.hypot(z,below));
    const knee=Math.acos(clamp((r**2-thighLength**2-shinLength**2)/(2*thighLength*shinLength),-1,1));
    const hip=Math.atan2(-z,below)-Math.atan2(shinLength*sin(knee),thighLength+shinLength*cos(knee));
    const q=(a,b,c,o)=>new T.Quaternion().setFromEuler(new T.Euler(a,b,c,o));
    return q(hip,0,roll,'ZXY').multiply(q(knee,0,0)).multiply(q(-hip-knee,s*.156,-roll,'XZY'));
  });

  const heroPlant=checkShield?sides.map(({s})=>{
    const drop=.932-.09,z=s*.087,lateral=s*.037-.013,roll=Math.atan2(lateral,drop),below=Math.hypot(drop,lateral);
    const r=Math.min(thighLength+shinLength,Math.hypot(z,below));
    const knee=Math.acos(clamp((r*r-thighLength**2-shinLength**2)/(2*thighLength*shinLength),-1,1));
    const hip=Math.atan2(-z,below)-Math.atan2(shinLength*sin(knee),thighLength+shinLength*cos(knee));
    const q=(a,b,c,o)=>new T.Quaternion().setFromEuler(new T.Euler(a,b,c,o));
    return q(hip,0,roll,'ZXY').multiply(q(knee,0,0)).multiply(q(-hip-knee,s*.156,-roll,'XZY'));
  }):null;
  function holdPad(s,upper,fore){
    wrist.set(s*.154,-.075,.018).applyQuaternion(pad.quaternion).add(pad.position).sub(upper.position);
    const r=wrist.length(),along=(r*r+armLength**2-foreLength**2)/(2*r);
    axis.copy(wrist).multiplyScalar(1/r);
    bend.set(s*.59,-1,-.67);
    bend.addScaledVector(axis,-bend.dot(axis)).normalize();
    joint.copy(axis).multiplyScalar(along).addScaledVector(bend,Math.sqrt(Math.max(0,armLength**2-along*along)));
    wrist.sub(joint);
    upper.quaternion.setFromUnitVectors(down,joint.normalize());
    inverse.copy(upper.quaternion).invert();
    fore.quaternion.setFromUnitVectors(down,wrist.applyQuaternion(inverse).normalize());
  }
  function pose(time,phase,pace,turnPhase=-1,walkerBeat=null,playerPose=null,cnc=null){
    const cycle=phase*TAU,breath=sin(time*1.71),glance=sin(time*.93);
    if(heroBeat)sampleInspectorArc(time,heroBeat);
    if(assemblyBeat)sampleAssemblyInspection(time,assemblyBeat);
    if(stockBeat)sampleWarehouseCheck(time,stockBeat);
    if(paintBeat)samplePaintObserver(time,paintBeat);
    if(visitorBeat)sampleRegistration(time,visitorBeat);
    // Observe the cell, read the tablet, tap once and bring attention back.
    // Pause is deterministic even with reduced motion or a frozen clock.
    const t=(time+4.71)%11.8;
    const window=(start,end,ramp)=>smoothstep(t,start,start+ramp)*(1-smoothstep(t,end-ramp,end));
    const read=assemblyBeat?assemblyBeat.read:inspector?window(3.42,8.85,.96):0;
    const scan=assemblyBeat?0:inspector?window(.41,3.04,.96)-.76*window(9.21,11.32,.77):0;
    const stationTime=observing?((time+67.2-stationBias[slot])%67.2):0;
    // Sparse different windows: inspecting the wedge of aisle/cell from
    // the same marked spot, not pantomiming machine controls in the air.
    const check=observing?stationEnvelope(stationTime,stationCue[slot]):0;
    const watch=observing?stationEnvelope(stationTime,stationReview[slot]):0;
    const rest=inspector?sin(time*.55)*.004:observing?stationSide[slot]*(.0047*watch-.0081*check):0;
    const crouch=playerPose?.crouch??0,air=!!playerPose?.air;
    const run=playerPose?.run??0,runCycle=playerPose?.runCycle??2.2275;
    const gather=playerPose?.gather??0,catchWeight=playerPose?.catchWeight??0;
    const flight=playerPose?.flight??Number(air),tuck=playerPose?.tuck??0,reach=playerPose?.reach??0;
    const crouchSit=playerPose?.crouch??0;
    const walkY=(inspector?.932:.927)-pace*(.041+.021*cos(2*(cycle-.31)))-.43*crouch-.043*flight;
    // One vertical load pulse over each alternating support, flatter over
    // contact and recovering after toe-off. No change to the player capsule.
    const runY=.851-.024*cos(2*cycle-.72);
    let y=blend(walkY,runY,run)-.032*gather-.024*tuck-.090*catchWeight;
    const mcWalk=cnc&&Number.isFinite(cnc.footProgress)?mcFeet:null;
    if(mcWalk){
      const p=cnc.footProgress,hold=cnc.gaitHold??0;
      for(let k=0;k<2;k++){
        const side=k*2-1,f=mcWalk[k];mc01FootSample(side,p,hold,f);
        if(f.lift>.025)continue;
        // The pelvis lowers if the unscaled skeletal chain couldn't reach
        // both fixed points. No leg stretching or change to world capsule.
        const leg=thighLength+shinLength-.006;
        y=Math.min(y,.09+Math.sqrt(Math.max(.56,leg*leg-f.forward*f.forward-.0025))+f.lift);
      }
    }
    hips.position.set(inspector?.013+rest:rest+blend(.023*sin(cycle)*pace,.019*sin(cycle-.36),run),y,-.105*crouchSit+.020*reach);
    if(playerPose?.lowBoots){
      // Standing up from a staggered stopped stance follows the same feet.
      // The visible pelvis flexes to stay in the actual leg's reach; this
      // vertical adjustment never affects the standing capsule or the eye.
      const leg=thighLength+shinLength-.003;
      for(let k=0;k<2;k++){
        const f=playerPose.lowBoots[k],w=playerPose.lowWeight;
        if(!f)continue;
        target.setFromEuler(lowEuler.set(f.pitch,f.yaw,0,'YXZ'));
        lowSole.set(0,-.09,.054).applyQuaternion(target);
        const dx=f.x-lowSole.x-hips.position.x-sides[k].thigh.position.x,dz=f.z-lowSole.z;
        const upper=-lowSole.y+f.lift+Math.sqrt(Math.max(.16,leg*leg-dx*dx-dz*dz));
        y=blend(y,Math.min(y,upper),w);
      }
      hips.position.y=y;
    }
    if(heroBeat)hips.position.x=.013+.016*heroBeat.weight+.0012*breath;
    if(plantedLeftLine){
      // Front leg carries the torso between looks. Both original ankle
      // targets (and sole orientations) remain in the same aisle footprint.
      // Respect the far leg's maximum extension; no knee snap or scaling.
      const oldX=hips.position.x,oldY=y;
      hips.position.x=.023-.019*watch-.014*check;
      hips.position.z=.040-.018*check+.008*watch;
      const offsets=s=>Math.hypot(s*.012-hips.position.x,s*.087-hips.position.z);
      const reach=thighLength+shinLength-.0037;
      const room=Math.max(offsets(-1),offsets(1));
      y=Math.min(.941-.005*check,.09+Math.sqrt(reach*reach-room*room));
      hips.position.y=y;
      // Keep the same upper-body gaze and arm solution; the woven waist
      // follows both bone groups and absorbs the small rise and weight shift.
      chest.position.set(oldX-hips.position.x,oldY-y,-hips.position.z);
    }
    if(visitorBeat){
      const {fold,settle}=visitorBeat;
      // Release the right knee; both ankles remain pinned to the apron.
      hips.position.set(-.035+.013*settle,.933-.003*fold,-.024+.006*fold);
      hips.rotation.set(0,-.028+.008*settle,-.057+.022*settle,'YXZ');
    }
    const turning=turnPhase>=0,waiting=!!walkerBeat?.waitWeight;
    if(waiting)hips.position.x+=walkerBeat.hip;
    if(turning){
      turnPlacement(turnPhase,-1,placement[0],cnc?.turnAngle,cnc?.footProgress===null?.128:undefined);
      turnPlacement(turnPhase,1,placement[1],cnc?.turnAngle,cnc?.footProgress===null?.128:undefined);
      const planted=placement[0].active?placement[1]:placement[0];
      // Carry a small fraction of the beltline towards the supporting boot.
      hips.position.x+=planted.shift*planted.x;
      hips.position.z+=planted.shift*planted.z*.85;
    }

    chest.rotation.set(.022+pace*.044+.005*breath+.056*read,
      inspector?.041*scan-.025*read-(checkShield?.126*(1-read):0):observing?.106*watch-.053:.077*cos(cycle)*pace+.018*glance,
      inspector?-.015+rest:.026*sin(cycle)*pace);
    head.rotation.set(.029+.367*read+.009*breath+.019*scan,
      inspector?.241*scan+.036*glance+.029*read:observing?.293*watch-.131+.033*check:.088*glance-.058*cos(cycle)*pace,
      inspector?.017*read-.009*scan:.017*sin(time*.87));
    if(visitorBeat){
      const {lookAlong,fold,settle}=visitorBeat;
      chest.rotation.set(.019+.025*fold+.0035*breath,.043-.050*lookAlong,.069-.028*settle,'YXZ');
      visitorAim.copy(registry);visitorAim.x-=.78*lookAlong;visitorAim.y+=.14*lookAlong;
      visitorAim.sub(root.position).applyQuaternion(bodyInv.copy(root.quaternion).invert())
        .sub(hips.position).applyQuaternion(bodyInv.copy(hips.quaternion).invert())
        .sub(chest.position).applyQuaternion(bodyInv.copy(chest.quaternion).invert());
      visitorEye.set(0,.081,.100);
      for(let k=0;k<2;k++){
        visitorAim.sub(head.position).sub(visitorEye);
        head.rotation.set(clamp(Math.atan2(-visitorAim.y,Math.hypot(visitorAim.x,visitorAim.z))+.075*fold,-.29,.42),
          clamp(Math.atan2(visitorAim.x,visitorAim.z),-.54,.53),-.033+.015*settle,'YXZ');
        visitorAim.add(head.position).add(visitorEye);
        visitorEye.set(0,.081,.100).applyQuaternion(head.quaternion);
      }
    }
    if(playerPose){
      // Keep full-size PPE and boots; lower the pelvis and flex the legs.
      const rest=clamp((1-pace)*1.15,0,1),look=clamp(playerPose.look??0,-.58,.58);
      const breathing=.0026*sin(time*1.48+.7)*rest;
      // Rest asymmetrically, and follow the visitor's actual turn with
      // the helmet before the shoulders; no imitated inspection routine.
      chest.rotation.x+=.295*crouch+.025*flight+breathing+.155*run+.073*gather+.036*tuck+.041*reach+.115*catchWeight;
      chest.rotation.y+=look*.17+.066*run*cos(cycle+.21);
      chest.rotation.z+=.032*rest-.027*look-.026*run*sin(cycle-.3);
      head.rotation.x-=.19*crouch+.53*(playerPose.pitch??0)+.046*run+.048*catchWeight;
      head.rotation.y+=look*.72;
      head.rotation.z-=.031*rest;
      const lift=clamp(playerPose.lift??0,0,.7);
      // Small sole contacts break off at takeoff. The broad, low-frequency
      // contact shade remains on real ground, not on the rising body. The
      // existing texture is shared; only opacity, spread and height change.
      supportShade.position.y=.014-lift;
      supportShade.scale.set(1+.93*lift+.07*crouch,1+.71*lift+.044*crouch,1);
      supportShade.material.opacity=(playerPose.blueHour?.71:.92)*Math.exp(-3.1*lift);
      for(const part of root.children)if(part.material===shadows)part.visible=!air;
    }
    let armLag=0;
    if(walkerBeat){
      // A2: the helmet leads the pivot, then the shoulders catch up.
      // Keep the gaze low at the guard. The belt and planted boots retain
      // the original four steps. All envelopes ease to zero at both ends.
      if(code==='A2'&&turning){
        const t=turnPhase;
        const lead=smoothstep(t,0,.24)*(1-smoothstep(t,.29,.82));
        const follow=smoothstep(t,.09,.38)*(1-smoothstep(t,.42,.91));
        head.rotation.y+=.43*lead;
        head.rotation.x+=.085*lead;
        chest.rotation.y+=.15*follow;
        chest.rotation.z-=.025*follow;
        armLag=.182*follow-.092*smoothstep(t,.53,.77)*(1-smoothstep(t,.77,1));
      }
      // Changes in focus are a small follow-through, not a hinged sweep.
      // A2 dampens side glances beside the screens; turns look at the aisle.
      const swing=code==='A2'?.59:1;
      chest.rotation.y+=swing*walkerBeat.trunk;
      chest.rotation.z-=walkerBeat.hip*.98;
      head.rotation.y+=swing*walkerBeat.look;
      head.rotation.x+=walkerBeat.pitch;
    }
    if(observing){
      // Anticipate the hand change with the shoulder girdle. Movements are
      // smaller than the safety guard clearance, and neither foot is moved.
      const breathe=sin(time*(slot===2?1.32:slot===3?1.47:1.64)+slot*.61);
      chest.rotation.x+=.046*check-.005*breath+.0038*breathe;
      chest.rotation.z+=stationSide[slot]*.032*check;
      head.rotation.x+=.162*check-.039*watch-.009*breath+.0066*breathe;
      head.rotation.z=stationSide[slot]*(.009*watch-.015*check)+.0038*breathe;
      if(checkWeldPane){
        const attention=Math.max(watch,check);
        if(attention>0){
          // The torso follows only a few degrees; the protected head does
          // the actual reading, with an unchanged beltline and both boots.
          chest.rotation.x+=.066*check-.024*watch;
          chest.rotation.y=blend(chest.rotation.y,-.086*watch+.091*check,attention);
          inspection.copy(weldJamb).lerp(weldGasket,check/(watch+check))
            .sub(root.position).applyQuaternion(bodyInv.copy(root.quaternion).invert()).divide(root.scale)
            .sub(hips.position).applyQuaternion(bodyInv.copy(chest.quaternion).invert());
          const aimBase=weldRest.copy(head.quaternion);
          weldEye.set(0,.081,.100);
          for(let i=0;i<2;i++){
            weldAim.copy(inspection).sub(head.position).sub(weldEye);
            weldPose.set(clamp(Math.atan2(-weldAim.y,Math.hypot(weldAim.x,weldAim.z)),-.24,.68),
              clamp(Math.atan2(weldAim.x,weldAim.z),-.46,.52),-.012*check,'YXZ');
            target.setFromEuler(weldPose);
            weldEye.set(0,.081,.100).applyQuaternion(target);
          }
          head.quaternion.copy(aimBase).slerp(target,attention);
        }
      }
    }
    if(pad){
      pad.position.set(-.012-.009*read,.287+.006*breath+(.043+(checkShield?.072:0))*read,.361+(.009+(checkShield?.063:0))*read);
      pad.rotation.set(.805+.094*read+.016*breath,-.022-.026*read,.032-.021*read);
      thumb.rotation.set(-.32+.356*window(5.28,5.81,.23),0,.092*window(4.81,6.17,.55));
      if(cnc){
        const {display,lift,read,press,forward}=cnc;
        const weight=.007*sin(time*.87)*(1-pace);
        chest.rotation.set(.013+.040*lift+.016*read+.020*pace+.0035*breath,
          -.078*(1-display)*(1-forward)+.013*read+.014*sin(cycle)*pace,-.025+weight+.018*sin(cycle)*pace,'YXZ');
        pad.position.set(-.022+.014*lift+.009*sin(cycle)*pace,.213+.155*lift+.006*breath,
          .303+.066*lift-.01*sin(cycle)*pace);
        pad.rotation.set(.69+.181*lift+.009*breath,-.022-.035*read,.045-.019*lift+.018*cos(cycle)*pace,'YXZ');
        thumb.rotation.set(-.275+.319*press,0,.055*press,'YXZ');
        // Solve from real model targets and the current tablet transform.
        // A translated world point is converted into articulated chest coordinates.
        inspection.copy(mc01.handle).lerp(mc01.display,display)
          .sub(root.position).applyQuaternion(bodyInv.copy(root.quaternion).invert())
          .sub(hips.position).applyQuaternion(bodyInv.copy(chest.quaternion).invert());
        inspection.x*=1-forward;inspection.z=blend(inspection.z,3.2,forward);
        inspection.y=blend(inspection.y,.67,forward);
        // Reuse existing A1 fitted rig vectors only when this pose is active.
        cncScreen.set(0,.026,-.015).applyQuaternion(pad.quaternion).add(pad.position);
        cncEyeOffset.set(0,.081,.101);
        for(let k=0;k<2;k++){
          cncAim.copy(inspection).lerp(cncScreen,read).sub(head.position).sub(cncEyeOffset);
          head.rotation.set(clamp(Math.atan2(-cncAim.y,Math.hypot(cncAim.x,cncAim.z)),-.34,.80),
            clamp(Math.atan2(cncAim.x,cncAim.z),-.82,.82),-.020*read-.008*(1-display),'YXZ');
          cncEyeOffset.set(0,.081,.101).applyQuaternion(head.quaternion);
        }
      }
      if(assemblyBeat){
        const {guard,tool,press}=assemblyBeat;
        // Hold the display against the torso when observing from the aisle.
        // No gestures through the guard and no animation of real equipment.
        chest.rotation.set(.019+.035*read+.006*guard+.0035*breath,
          -.273*guard-.093*tool-.014*read,-.013+.010*guard);
        pad.position.set(-.020+.008*guard-.010*read,.231+.126*read+.0045*breath,.294+.086*read);
        pad.rotation.set(.728+.143*read+.009*breath,-.041-.031*read,.018-.009*read);
        thumb.rotation.set(-.32+.328*press,0,.075*press);
        inspection.copy(guardEye).lerp(toolEye,assemblyBeat.toolGaze)
          .sub(root.position).applyQuaternion(bodyInv.copy(root.quaternion).invert())
          .sub(hips.position).applyQuaternion(bodyInv.copy(chest.quaternion).invert());
        screenAim.set(0,.022,-.0155).applyQuaternion(pad.quaternion).add(pad.position);
        // Twice resolve the fixed anatomical eye offset after head pitch/yaw,
        // so close reading doesn't drift into looking at the thumb or wall.
        eyeStem.set(0,.081,.099);
        for(let k=0;k<2;k++){
          caseAim.copy(inspection).lerp(screenAim,smoothstep(read,.16,.88)).sub(head.position).sub(eyeStem);
          head.rotation.set(clamp(Math.atan2(-caseAim.y,Math.hypot(caseAim.x,caseAim.z)),-.24,.89),
            clamp(Math.atan2(caseAim.x,caseAim.z),-.99,.44),-.013*read+.007*guard,'YXZ');
          eyeStem.set(0,.081,.099).applyQuaternion(head.quaternion);
        }
      }
      if(paintBeat){
        const {upper,lower,lift,read,press}=paintBeat;
        // Relax both shoulders and keep the display at the waist between
        // checks. Raise it toward the head, not by forcing a neck fold.
        chest.rotation.set(.016+.025*lift+.029*lower+.0037*breath,
          .034*upper+.068*lower-.035*read,-.026+.033*lift+.011*upper,'YXZ');
        // Bring the tablet toward the visual line only while reading, so
        // the helmet needn't pin at its downward limit for the whole hold.
        const readingLift=lift*read;
        pad.position.set(-.042+.015*lift+.006*upper,.184+.232*lift+.072*readingLift+.0035*breath,
          .259+.075*lift+.014*readingLift+.004*lower);
        pad.rotation.set(.571+.311*lift+.023*lower,-.068-.030*lower+.029*read,
          -.089+.101*lift+.012*upper,'YXZ');
        thumb.rotation.set(-.311+.275*press,.013*lift,.074*press,'YXZ');
        const weight=upper+lower;
        inspection.copy(paintNeutral).multiplyScalar(1-weight)
          .addScaledVector(paintUpper,upper).addScaledVector(paintLower,lower)
          .sub(root.position).applyQuaternion(bodyInv.copy(root.quaternion).invert())
          .sub(hips.position).applyQuaternion(bodyInv.copy(chest.quaternion).invert());
        paintScreen.set(0,0,-.015).applyQuaternion(pad.quaternion).add(pad.position);
        paintEye.set(0,.081,.101);
        for(let i=0;i<2;i++){
          paintAttention.copy(inspection).lerp(paintScreen,read).sub(head.position).sub(paintEye);
          head.rotation.set(clamp(Math.atan2(-paintAttention.y,Math.hypot(paintAttention.x,paintAttention.z)),-.34,.73),
            clamp(Math.atan2(paintAttention.x,paintAttention.z),-.77,.74),-.029*read+.017*upper,'YXZ');
          paintEye.set(0,.081,.101).applyQuaternion(head.quaternion);
        }
      }
      if(stockBeat){
        const {lift,read,label,guard,touch}=stockBeat;
        const wait=1-Math.max(label,guard,read),lean=.008*sin(time*.71);
        chest.rotation.set(.005+.104*guard+.034*read+.012*label+lean,
          .035+.192*label+.244*guard-.070*read,-.019+.022*guard-.022*wait,'YXZ');
        pad.position.set(-.061+.023*lift+.008*label+.0025*breath,.169+.215*lift+.003*breath,
          .259+.084*lift+.005*label);
        pad.rotation.set(.614+.199*lift+.022*guard,-.066+.072*label-.058*read,-.064+.083*lift+.019*guard,'YXZ');
        // A grip shifts briefly on the local visual model, not the forklift
        // or any application control. Existing two-bone IK solves both hands.
        thumb.rotation.set(-.31+.322*touch,.016*lift,.091*touch,'YXZ');
        const n=Math.max(label+guard,1e-7);
        inspection.copy(stockSign).lerp(stockGuard,guard/n).lerp(stockRest,1-Math.min(1,n))
          .sub(root.position).applyQuaternion(bodyInv.copy(root.quaternion).invert())
          .sub(hips.position).applyQuaternion(bodyInv.copy(chest.quaternion).invert());
        stockScreen.set(0,.026,-.015).applyQuaternion(pad.quaternion).add(pad.position);
        stockEye.set(0,.081,.101);
        for(let j=0;j<2;j++){
          stockAim.copy(inspection).lerp(stockScreen,read).sub(head.position).sub(stockEye);
          head.rotation.set(clamp(Math.atan2(-stockAim.y,Math.hypot(stockAim.x,stockAim.z)),-.31,.82),
            clamp(Math.atan2(stockAim.x,stockAim.z),-.65,.93),-.014*read+.024*guard,'YXZ');
          stockEye.set(0,.081,.101).applyQuaternion(head.quaternion);
        }
      }
      if(heroBeat){
        const {lift,read,frame,weight,tilt,press}=heroBeat;
        chest.rotation.set(.022+.0035*breath+.052*lift,
          -.124*(1-read)-.023*read+.026*(frame-.42)+.018*weight,
          -.012-.027*weight);
        pad.position.set(-.012-.009*lift+.014*weight,.287+.111*lift+.0035*breath,
          .362+.072*lift+.006*tilt);
        pad.rotation.set(.806+.084*lift+.018*tilt+.008*breath,
          -.025-.018*lift+.032*tilt,.031-.020*lift-.026*weight);
        thumb.rotation.set(-.32+.353*press,0,.087*press);
        // Look at the *near* frame of the smoked shield from the aisle,
        // never seek the arc. Record/review targets are on the tablet.
        inspection.set(3.106,1.708+.040*frame,5.61+.45*frame+.009*glance).sub(root.position)
          .applyQuaternion(bodyInv.copy(root.quaternion).invert()).sub(hips.position)
          .applyQuaternion(bodyInv.copy(chest.quaternion).invert());
        heldGaze.set(-.012*tilt,.020,-.016).applyQuaternion(pad.quaternion).add(pad.position);
        targetGaze.copy(inspection).lerp(heldGaze,read);
        const roll=.012*weight-.015*read+.008*tilt;
        // Resolve the eye's offset from the neck twice without moving the
        // fixed head anchor. The close reading target stays on the display.
        eyeOffset.set(0,.081,.101);
        for(let k=0;k<2;k++){
          targetGaze.copy(inspection).lerp(heldGaze,read).sub(head.position).sub(eyeOffset);
          head.rotation.set(clamp(Math.atan2(-targetGaze.y,Math.hypot(targetGaze.x,targetGaze.z)),-.19,.79),
            clamp(Math.atan2(targetGaze.x,targetGaze.z),-.68,.28),roll,'YXZ');
          eyeOffset.set(0,.081,.101).applyQuaternion(head.quaternion);
        }
      }
    }
    // walkerSample runs from z=-9 to +6 and back. Convert its floor
    // distances to unscaled actor metres; never change the path or clock.
    const stride=1.144;
    const along=code==='A2'&&walkerBeat?.state==='walk'
      ?(walkerBeat.direction>0?walkerBeat.z+9:6-walkerBeat.z)/root.scale.z:null;
    const remaining=along===null?Infinity:15/root.scale.z-along;
    const startStep=along!==null&&along<.5*stride,stopStep=remaining<.42*stride;
    for(const {s,upper,fore,thigh,shin,shoe,drape,contact} of sides){
      const p=(phase+(s<0?.5:0))%1;
      const u=Math.max(0,(p-.6)/.4),lift=sin(Math.PI*u);
      // Stance lasts 60% of the cycle. Slope-matched toe-off and heel-strike
      // keep planted boots still in world space during straight travel.
      const f=p<.6?.3-p:-.3-.4*u+u*u*(3-2*u);
      const planted=turning?placement[s>0?1:0]:null;
      let z=planted?planted.z-hips.position.z:pace*f*stride*(1-.43*crouch)+(1-pace)*s*.087;
      let pitch=pace*(.46*sin(TAU*u)*lift-.145*pow(Math.max(0,cos(p*TAU)),10));
      let footLift=pace*.096*lift*lift;
      let toeYaw=s*(.083+.073*(1-pace));
      if(startStep||stopStep){
        // Blend two fixed floor contacts during swing only, not the
        // stride length at every frame. The short right step is over
        // before the left toe lifts (reverse the order when stopping).
        const short=s>0;
        const swing=short?clamp((pace-.03)/.50,0,1):startStep?u:clamp((.85-p)/.28,0,1);
        const mix=short?T.MathUtils.smootherstep(swing,0,1):smoothstep(swing,0,1);
        const standing=(startStep?-along:remaining)+s*.087;
        const walking=startStep&&!short ? .8*stride-along : (.3-p)*stride;
        z=blend(standing,walking,mix);
        toeYaw=s*(.156-.073*mix);
        if(startStep&&!short)footLift=.080*pace*lift*lift; // retain heel strike
        else{
          const arc=sin(Math.PI*swing)**2;
          footLift=(short?.035:.073)*arc;
          if(startStep||!short||swing<1)pitch=(short?.105:.30)*sin(TAU*swing)*arc*(startStep?1:-1);
        }
      }
      if(run>0){
        // +Z is actor forward. Consume the actual metres travelled while
        // this foot bears weight, leave on its toe, then swing it through.
        const duty=Math.min(.326,.724/runCycle);
        const u=clamp((p-duty)/(1-duty),0,1),t=p/duty;
        const start=.47*duty,span=1-duty;
        const runFoot=p<duty?start-p:start-duty-span*u+u*u*(3-2*u);
        z=blend(z,runCycle*runFoot,run);
        const toe=-.17*(1-smoothstep(t,0,.20))+.62*smoothstep(t,.53,1);
        const recovery=.62*(1-smoothstep(u,.05,.48))-.17*smoothstep(u,.67,1);
        pitch=blend(pitch,p<duty?toe:recovery,run);
        const arc=sin(Math.PI*u);
        footLift=blend(footLift,(.208+.085*(1-u))*arc*arc,run);
      }
      if(playerPose){
        const leading=s===playerPose.airLead, lead=leading?1:-1;
        // Only quiet hops need a narrower mid-air silhouette; original
        // travelling steps and pre-contact reach keep their exact targets.
        const tight=playerPose.stationaryLift?smoothstep(tuck,.52,.88):0;
        z+=s*.084*flight+lead*(.128-.032*tight)*tuck+.078*reach;
        pitch+=.17*flight+(leading?-.08:.22)*tuck-.27*reach;
        footLift+=(leading?.105:.165)*tuck+.019*gather;
        const stop=playerPose.stopSwing;
        if(stop?.side===s){
          z=blend(z,stop.z-.054*Math.cos(toeYaw),stop.hold);
          footLift+=stop.lift;
        }
        // Sitting back is a pelvis motion; standing footprints stay put.
        z-=hips.position.z;
      }
      const a1Foot=mcWalk?.[s>0?1:0];
      if(a1Foot){z=a1Foot.forward;pitch=a1Foot.pitch;footLift=a1Foot.lift;}
      if(plantedLeftLine)z-=hips.position.z;
      let drop=y-.09-(planted?planted.lift:footLift+(pitch>0?.18:.087)*abs(sin(pitch)));
      let lateral=(planted?planted.x-s*.091:inspector?s*.037:s*.012)-hips.position.x;
      const low=playerPose?.lowBoots?.[s>0?1:0],lock=playerPose?.lowWeight??0;
      const footing=playerPose?.renderFooting;
      let graded=false;
      if(footing&&!low&&!air&&crouch<.06){
        // Measure the actual sheet under this boot, not under the player's
        // eye or pelvis. Off the teaching ramp the ordinary rig is exact.
        const heading=root.rotation.y,cs=cos(heading),sn=sin(heading);
        const left=thigh.position.x+hips.position.x+lateral,fore=hips.position.z+z;
        const x=root.position.x+cs*left+sn*fore,X=root.position.z-sn*left+cs*fore;
        const toeOut=s*(.083+.073*(1-pace)),a=heading+toeOut,u=sin(a),v=cos(a);
        const ht=footing(x+.172*u,X+.172*v),hh=footing(x-.084*u,X-.084*v),
          hl=footing(x-.053*v+.048*u,X+.053*u+.048*v),
          hr=footing(x+.053*v+.048*u,X-.053*u+.048*v);
        const roof=Math.max(ht,hh,hl,hr),floor=playerPose.floor;
        if(Math.max(roof-Math.min(ht,hh,hl,hr),abs(roof-floor))>.0025){
          graded=true;
          const support=1-smoothstep(footLift,.013,.11);
          const toeSlope=clamp(Math.atan2(ht-hh,.256),-.13,.13);
          const rollSlope=clamp(Math.atan2(hr-hl,.106),-.13,.13);
          const corrected=pitch-toeSlope*support,bank=rollSlope*support;
          rampQ.setFromEuler(rampTilt.set(corrected,toeOut,bank,'YXZ'));
          // Evaluate the four edge heights at the chosen roll/pitch, keeping
          // the real swing, scene height and player pose independently intact.
          const spread=Math.max(ht-floor+.172*sin(corrected),hh-floor-.084*sin(corrected),
            hl-floor+.048*sin(corrected)+.053*sin(bank),hr-floor+.048*sin(corrected)-.053*sin(bank));
          const oldLift=(pitch>0?.18:.087)*abs(sin(pitch));
          const delta=clamp(spread-oldLift,-.037,.044);
          drop-=delta;
        }
      }
      if(low){
        // IK targets the rendered shoe centre, not the capsule or camera.
        // Flatten around the captured sole; a hanging boot only comes down.
        target.setFromEuler(lowEuler.set(low.pitch,low.yaw,0,'YXZ'));
        lowSole.set(0,-.09,.054).applyQuaternion(target);
        const strike=(low.pitch>0?.108:.116)*abs(sin(low.pitch));
        z=blend(z,low.z-lowSole.z-hips.position.z,lock);
        lateral=blend(lateral,low.x-lowSole.x-thigh.position.x-hips.position.x,lock);
        drop=blend(drop,y+lowSole.y-low.lift-strike,lock);
      }
      if(visitorBeat){
        standingFoot.set(s<0?-.098:.114,.09,s<0?-.067:.071)
          .sub(hips.position).applyQuaternion(bodyInv.copy(hips.quaternion).invert()).sub(thigh.position);
        z=standingFoot.z;drop=-standingFoot.y;lateral=standingFoot.x;
      }
      const below=Math.hypot(drop,lateral);
      const distance=Math.min(thighLength+shinLength,Math.hypot(z,below));
      const knee=Math.acos(clamp((distance**2-thighLength**2-shinLength**2)/(2*thighLength*shinLength),-1,1));
      const hip=Math.atan2(-z,below)-Math.atan2(shinLength*sin(knee),thighLength+shinLength*cos(knee));
      const roll=Math.atan2(lateral,drop);
      thigh.rotation.set(hip,0,roll,'ZXY');shin.rotation.x=knee;
      if(visitorBeat){
        target.setFromAxisAngle(up,s<0?-.077:.194);
        shoe.quaternion.copy(hips.quaternion).multiply(thigh.quaternion).multiply(shin.quaternion).invert().multiply(target);
      }else if(waiting||heroPlant||plantedLeftLine){
        shoe.quaternion.copy(thigh.quaternion).multiply(shin.quaternion).invert().multiply((heroPlant||neutralPlant)[s>0?1:0]);
      }else if(planted){
        target.setFromAxisAngle(up,planted.yaw);
        shoe.quaternion.copy(thigh.quaternion).multiply(shin.quaternion).invert().multiply(target);
      }else if(a1Foot){
        target.setFromEuler(feetEuler.set(pitch,s*.156,0,'YXZ'));
        shoe.quaternion.copy(thigh.quaternion).multiply(shin.quaternion).invert().multiply(target);
      }else{
        if(graded)shoe.quaternion.copy(rampQ)
          .premultiply(inverse.copy(thigh.quaternion).multiply(shin.quaternion).invert());
        else shoe.rotation.set(pitch-hip-knee,toeYaw,-roll,'XZY');
        if(low){
          target.setFromEuler(lowEuler.set(low.pitch,low.yaw,0,'YXZ'));
          target.premultiply(inverse.copy(thigh.quaternion).multiply(shin.quaternion).invert());
          shoe.quaternion.slerp(target,lock);
        }
      }
      // Project the sole in its actual pose, rather than leaving its shadow
      // at the unrotated ankle when the foot yaws or the weight shifts.
      sole.set(0,-.09,.054).applyQuaternion(shoe.quaternion).add(shoe.position)
          .applyQuaternion(shin.quaternion).add(shin.position)
          .applyQuaternion(thigh.quaternion).add(thigh.position);
      if(visitorBeat)sole.applyQuaternion(hips.quaternion);
      sole.add(hips.position);
      contact.position.set(sole.x,.012,sole.z);
      const normalContact=(startStep||stopStep)?1-.45*Math.sqrt(footLift/.096):
        a1Foot?1-.62*clamp(footLift/.077,0,1):run>0?1-.76*clamp(footLift/.24,0,1):
        1-(planted?.42*planted.lift/.034:.45*lift*pace);
      contact.scale.setScalar(low?blend(normalContact,1-.57*clamp(low.lift/.105,0,1),lock):normalContact);
      if(visitorBeat){
        // Relax one elbow more than the other, never reach for glass.
        const {fold,settle}=visitorBeat;
        upper.rotation.set(s<0?.072:-.102-.061*fold,s<0?.033:-.042-.034*fold,
          s*(s<0?.094:.135-.022*fold));
        fore.rotation.set(s<0?-.162-.055*settle:-.300-.303*fold,s<0?-.027:.039+.080*fold,
          -s*(s<0?.049:.065+.061*fold));
      }else if(inspector)holdPad(s,upper,fore);
      else if(observing){
        // Wrists remain in the worker's own torso space. Solve both actual
        // upper/fore lengths using the already validated two-bone method.
        // Different resting elbows and times make neighboring staff independent.
        const main=stationSide[slot]===s;
        // This A2 position is a visual check, not an in-air manual operation:
        // both work gloves stay clear of the guard and never mimic pressing.
        const gesture=checkWeldPane?.11:1;
        const action=check*gesture*(main?1:slot===2?.64:slot===3?.15:.81);
        const inner=main?(slot===2?.056:slot===3?.102:.127):(slot===5?.159:.177);
        const tx=s*(main?.208:.217)*(1-action)+s*inner*action;
        const ty=(main?.022:.006)+action*(slot===5?.100:slot===3?.129:.154);
        const tz=(main?.088:.054)+action*(slot===3?.134:slot===5?.116:.180);
        wrist.set(tx,ty,tz).sub(upper.position);
        const reach=wrist.length(),along=(reach*reach+armLength**2-foreLength**2)/(2*reach);
        axis.copy(wrist).multiplyScalar(1/reach);
        bend.set(s*(.51+.13*action),-1,-.73-.27*action);
        bend.addScaledVector(axis,-bend.dot(axis)).normalize();
        joint.copy(axis).multiplyScalar(along).addScaledVector(bend,Math.sqrt(Math.max(0,armLength**2-along*along)));
        wrist.sub(joint);
        upper.quaternion.setFromUnitVectors(down,joint.normalize());
        inverse.copy(upper.quaternion).invert();
        fore.quaternion.setFromUnitVectors(down,wrist.applyQuaternion(inverse).normalize());
      }else{
        const rest=playerPose?1-pace:0;
        const drive=cos((p-.035)*TAU);
        const shoulder=.071+.286*pace*cos((p-.046)*TAU)-.095*flight-.18*tuck-.16*reach-.135*crouchSit-(s<0?.071:0)*rest;
        const elbow=-.243-.14*pace*(1-cos(p*TAU))-.22*tuck+.10*reach-.17*crouchSit+(s<0?-.113:.038)*rest;
        upper.rotation.set(blend(shoulder,.078+.643*drive,run)-.13*gather+.055*catchWeight,
          rest*(s<0?.026:-.018),s*blend(.109+(s<0?.021:-.010)*rest,.168+.042*drive,run));
        fore.rotation.set(blend(elbow,-.96+.22*drive,run)-.20*gather-.116*catchWeight,
          s*rest*.034,-s*blend(.092,.132,run));
        if(armLag){
          // Let the outside glove trail its shoulder, then settle forward.
          upper.rotation.x-=s*armLag;
          fore.rotation.x-=s*armLag*.46;
          upper.rotation.z+=s*.29*abs(armLag);
        }
      }
      drape?.();
    }
    uniform?.pose(chest,hips,sides);
    neckWear?.();
    shaped?.pose(chest,hips,sides);
  }
  return {root,pose,ref:Object.freeze({id,root,anchor}),...(visitor?{
    head,hips,chest,outerArm:sides[0].upper,outerCuff:sides[0].fore,
    syncCloth:()=>uniform?.pose(chest,hips,sides)
  }:{})};
}

// Only secondary, non-tablet staff. Intervals compensate for the existing
// per-station time origin. They do NOT change occupancy, hazard records,
// or authorize access to machinery. Figures are relative seconds by cycle.
const stationBias=[0,0,2.7,6.3,0,4.24];
const stationSide=[0,0,1,-1,0,1];
const stationCue=[null,null,[7.2,8.42,10.28,11.72],[28.5,29.64,31.07,32.63],null,[50.4,51.19,52.52,54.43]];
const stationReview=[null,null,[2.2,3.62,5.17,6.8],[20.5,22.23,25.03,27.1],null,[44.4,46.22,47.6,49.85]];
function stationEnvelope(t,[on,up,hold,off]){
  return smoothstep(t,on,up)*(1-smoothstep(t,hold,off));
}

// Anonymous slots only. The caller binds its already-authorized roster by
// index; no records, network requests or person-identifying attributes here.
// Positions in the marked aisle leave the moving lane and station views free.
const stations=[
  // x, z, yaw, height factor, breadth factor, animation offset
  [-1.52,3.86,-1.81,.934,.969,2.7],
  [1.53,-2.91,1.14,1.013,1.038,6.3],
  [-1.48,-6.81,-1.26,.964,.938,7.42],
  [1.53,-8.58,1.86,.991,1.012,4.24]
];
// This local-player visual is not part of the employee crew, selectable
// anchors, or any collision provider. All workwear is the existing PPE rig.
export function createWalkAvatar(scene){
  const cloth=new T.MeshStandardMaterial({vertexColors:true,roughness:.87,metalness:.012});
  const gear=new T.MeshStandardMaterial({vertexColors:true,roughness:.48,metalness:.048});
  const {root,pose}=person(scene,1,'PLAYER',cloth,gear,shadowMaterial(),new Map(),true);
  root.visible=false;
  root.traverse(part=>{if(part.isMesh)part.castShadow=false;});
  return {root,pose};
}
// Anonymous visitor only. Look at the existing lower frame and window
// mullion while waiting. A held gaze does not continually bob the body:
// the jacket follows and eases back later, with a small elbow release.
// No hands on the window, no software/record/door activity, both feet stay.
const windowLookPoints=[[-11.116,1.291,59.290],[-12.000,1.597,59.342]];
// [seconds, gaze index, chest lean, elbow release]. All approaches end in
// the original stance, but not with the same order or cadence.
const windowScores=[
  [[0,0,0,0],[.32,0,0,0],[1.19,1,.12,.03],[2.12,1,.71,.48],
   [2.93,1,.61,.59],[4.31,2,.20,.69],[5.04,2,-.39,.48],
   [5.92,2,-.31,.18],[6.97,0,-.14,.09],[7.62,0,0,0]],
  [[0,0,0,0],[.81,0,0,0],[1.89,2,-.13,0],[3.48,2,-.47,.29],
   [4.65,0,-.13,.50],[5.23,0,0,.58],[6.46,1,.44,.24],
   [7.17,1,.54,.22],[8.58,0,0,0]],
  [[0,0,0,0],[.46,0,0,0],[1.45,1,.19,.07],[2.71,1,.67,.32],
   [3.65,0,.15,.42],[4.47,0,-.11,.31],[5.35,2,-.37,.25],
   [6.67,2,-.29,.15],[7.89,0,0,0]],
];
function visitorAttention(visitor){
  const {root,head,hips,chest,outerArm,outerCuff,syncCloth}=visitor;
  const joints=[head,chest,outerArm,outerCuff];
  const rest=joints.map(j=>j.quaternion.clone()),backup=rest.map(q=>q.clone());
  const desired=rest.map(q=>q.clone()),offset=new T.Quaternion(),inv=new T.Quaternion();
  const eye=point(),relative=point(),aim=point(),turn=new T.Euler(),other=new T.Quaternion();
  function gaze(i,out){
    if(i===0)return out.copy(rest[0]);
    relative.set(...windowLookPoints[i-1]).sub(root.position)
      .applyQuaternion(inv.copy(root.quaternion).invert())
      .sub(hips.position).applyQuaternion(inv.copy(hips.quaternion).invert())
      .sub(chest.position).applyQuaternion(inv.copy(desired[1]).invert());
    eye.set(0,.081,.10);
    for(let k=0;k<2;k++){
      aim.copy(relative).sub(head.position).sub(eye);
      turn.set(clamp(Math.atan2(-aim.y,Math.hypot(aim.x,aim.z))-.008,-.29,.42),
        clamp(Math.atan2(aim.x,aim.z),-.59,.59),-.033,'YXZ');
      out.setFromEuler(turn);eye.set(0,.081,.10).applyQuaternion(out);
    }
    return out;
  }
  function incline(q,restPose,pitch,turning,roll){return q.copy(restPose)
    .multiply(offset.setFromEuler(turn.set(pitch,turning,roll,'YXZ')));}
  let start=-Infinity,armed=true,cool=-Infinity,next=0,score=windowScores[0];
  function apply(t,weight=1){
    const neutral=weight<=0||t<=0||t>=score.at(-1)[0];
    if(neutral){
      for(let j=0;j<joints.length;j++)desired[j].copy(rest[j]);
    }else{
      let i=1;while(i<score.length-1&&t>score[i][0])i++;
      const a=score[i-1],b=score[i],f=smoothstep(t,a[0],b[0]);
      const lean=blend(a[2],b[2],f)*weight,arm=blend(a[3],b[3],f)*weight;
      incline(desired[1],rest[1],.080*lean,-.112*lean,-.048*lean);
      incline(desired[2],rest[2],.115*arm,-.036*arm,-.048*arm);
      incline(desired[3],rest[3],-.161*arm,.028*arm,-.014*arm);
      gaze(a[1],desired[0]).slerp(gaze(b[1],other),f).slerp(rest[0],1-weight);
    }
    if(joints.every((j,i)=>neutral?desired[i].equals(j.quaternion):desired[i].angleTo(j.quaternion)<.00025))return false;
    for(let i=0;i<joints.length;i++)joints[i].quaternion.copy(desired[i]);
    syncCloth();return true;
  }
  return {
    update(time,x,z,enabled){
      if(!enabled){
        // Pause/reduced-motion/leave ground view restores the static pose.
        // After cancellation merely changing the lighting is not a new visit.
        start=-Infinity;
        return {changed:apply(0),active:false};
      }
      const radius=Math.hypot(x-root.position.x,z-root.position.z);
      if(radius>4.75)armed=true;
      if(armed&&time>=cool&&radius<3.55){
        armed=false;start=time;cool=time+58000;
        score=windowScores[next];next=(next+1)%windowScores.length;
      }
      const t=(time-start)/1000,active=Number.isFinite(start)&&t<score.at(-1)[0];
      // The existing baked collision rig agrees with the static stance at
      // body-to-body distance. Ease the visual offset away outside it.
      const changed=apply(active?t:0,smoothstep(radius,1.28,1.68));
      if(!active)start=-Infinity;
      return {changed,active};
    },
    restForCollision(fn){
      // Any newly baked exterior index sees precisely the original stance,
      // including the clothed silhouette, regardless of a glance in progress.
      joints.forEach((j,i)=>{backup[i].copy(j.quaternion);j.quaternion.copy(rest[i]);});
      syncCloth();root.updateMatrixWorld(true);
      try{return fn();}finally{
        joints.forEach((j,i)=>j.quaternion.copy(backup[i]));
        syncCloth();root.updateMatrixWorld(true);
      }
    }
  };
}
export function addCrew(scene,hall,count=null,{indoorWalk=null}={}){
  const cap=hall?2+stations.length:1;
  const size=count==null?(hall?2:1):Number.isFinite(count)?clamp(Math.trunc(count),0,cap):0;
  const prints=new Map();
  const cloth=new T.MeshStandardMaterial({vertexColors:true,roughness:.87,metalness:.012});
  const gear=new T.MeshStandardMaterial({vertexColors:true,roughness:.48,metalness:.048});
  const shadows=shadowMaterial(),code=hall?.code;
  const actors=Array.from({length:size},(_,slot)=>person(scene,slot,code,cloth,gear,shadows,prints));
  const [inspector,walker]=actors;
  const mc01Tick=inspector&&code==='A1'?makeMC01Inspection(indoorWalk):null;
  if(mc01Tick)inspector.root.traverse(part=>{if(part.isMesh)part.castShadow=false;});
  // Anonymous visitor outside the access lanes, without a staff/health anchor.
  const visitor=!hall&&size>0?person(scene,2,'VISITOR',cloth,gear,shadows,prints):null;
  if(visitor){visitor.root.position.set(-13.02,.182,60.58);visitor.root.rotation.y=2.07;}
  if(inspector&&hall){
    // B2's anonymous aisle observer stays on the marked pedestrian side.
    // This is a model placement only; keep the vehicle and painted boundary unchanged.
    inspector.root.position.set(code==='B2'?1.30:2.43,.008,5.37);
    inspector.root.rotation.y=Math.PI*.546;
  }else if(inspector){
    inspector.root.position.set(-15.5,.037,34.43);
    inspector.root.rotation.y=-.81;
  }
  for(let i=2;i<size;i++){
    const [x,z,angle,h,w]=stations[i-2];
    actors[i].root.position.set(x,.008,z);actors[i].root.rotation.y=angle;
    actors[i].root.scale.set(w,h,w);
  }
  if(walker){
    walker.root.scale.setScalar(.975);
    // Sun depth is cached by the viewer. Use moving contact shadows instead
    // of baking a second silhouette at the worker's starting position.
    walker.root.traverse(part=>{if(part.isMesh)part.castShadow=false;});
  }
  const walkerBeat={};
  const tick=(seconds,eye=null)=>{
    const t=Number.isFinite(seconds)?Math.max(0,seconds):0;
    if(mc01Tick){
      const cue=mc01Tick(t,eye);
      inspector.root.position.set(cue.x,.008,cue.z);
      inspector.root.rotation.y=cue.yaw;
      inspector.pose(t,cue.phase,cue.pace,cue.turn,null,null,cue);
    }else inspector?.pose(t,0,0);
    visitor?.pose(0,0,0);
    for(let i=2;i<size;i++)actors[i].pose(t+stations[i-2][5],0,0);
    if(!walker)return;
    walkerSample(t,walkerBeat);
    walker.root.position.set(code==='A2'?.58:size>2?-.48:-1.08,.0018,walkerBeat.z);
    walker.root.rotation.y=walkerBeat.yaw;
    walker.pose(t,walkerBeat.phase,walkerBeat.pace,walkerBeat.turn,walkerBeat);
  };
  Object.defineProperty(tick,'anchors',{value:Object.freeze(actors.map(actor=>actor.ref))});
  if(visitor)Object.defineProperty(tick,'visitAt',{value:t=>visitor.pose(t,0,0)});
  tick(0);
  if(visitor)Object.defineProperty(tick,'visitorAttention',{value:visitorAttention(visitor)});
  return tick;
}

