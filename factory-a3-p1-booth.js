// A3 P1 spray booth panel / door surround, original Blender geometry in metres.
// Existing spray-bay glazing, controls, ventilation and inspection markers are retained.
const data={"Sealed curb":["B+ABxAIQEPDwhAQACywsLCzU1NTUENQQEIAEAIADAALw8CyDAwADLPAQEIEeAAAQhAQAAyws8PCANgCEBACHSwCCBAAKEPDwgICAgOjo6OiABgCIBAAHKCgoKJCQkJCABgCIBAAH0NDQ0Dg4ODiABgCIBAAHeHh4eODg4OCABgCIBAAHICAgIIiIiIiABgCIBAAHyMjIyDAwMDCABgCIBAAHcHBwcNjY2NiABgCIBAADGBgYGICsAIAGAIgEAP/AALnAAAO9vUJChAQAC0NDQ0O8vLy8vby9vYAEAIADAAJCQkODAwADQ0K9vYEeAAC9hAQAA0NDQkKANgCEBACHSwCCBACCBQAEvc3Nzc2ABgCIBAAHzs7Ozt7e3t6ABgCIBACAAQAD7+/v74AGAIgEAIABAAP/////gAYAiAQABwAAAAAQEBAQgAYAiAQAgAEAAyEhISGABgCIBACAAQADMTExMYAGAIgEAAMyMjIygM4AgAYAiAQA/8AAucAACzwEBDxAQEBABDw8BIAMAIAEAAoAPDxABAQEQAQAPIAMAAQEQARABIEMAIANAIAiAAIEQECBLACAEgCBQAAABIE6AIAQAIEMAAIEQECALACAvAADRuLiRoQEAADigAEAA0ZG4kaAAQD/GAD/GADdGAAEAAYGAAaAAQABAACACQAAAIEEAIAGAIIUAIwMAAAAgSIAgA8Ahh4AhkAAhS0AhS8ABAADBQUDhAQAAAWAAQADAwMFA4ABAP8YAP8YAN0YAB8WFhYWUq6uUurq6upSUq6urq5SUlJSFlIWUuqurq7qroELAAFSroENAIAoAAKuruqBCAABUlKCOAACFhZSgDcABFLq6q6ugQwAAlIWFoAMAIAoAAmuUlKuenoODg4OggYAgAcAAHqAAQCACgD/GACgGAAF8vKGhoaGggYAgAcAAPKAAQCACgD/GACgGAAA1oABAAYpKdYpKSkpgAkAgAYAggEAgAwAhA4AgwwAhCgAhhcAhQgAjjoAglEAhBQA/wEAsQEAhcwA/wEAsAEAhEgFgAEACH9/f3+BgYGBt4cBAABJhwEAAKaLAQAAWosBAIhMAIQBAIBQAIBYAIsXAP8YAIoBAP8YAIkBAMQYAIABAIwYAIXXAYjjAQK3t7eA1AGAIACEzAGQEACE7AGADACAdACHVwCFaAD/GAD/GADiGACEHACEFACAAQCL1wGFDACAHACM3AGI5AGM2AOEUACAAQCQaAD/GAD/GADbGAAFAQH+AgEBlgYAlAEAmjYA/wYA/wYA/wYA/wYA3QYAAgAAAIFIEJUGAJQBAJo2AP8GAP8GAP8GAP8GAN0GAA==",5740,"5c6664",0.08,0.72],"Window and junction seals":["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",8932,"303b3a",0.04,0.75],"Folded galvanized returns":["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",12988,"9aa6a1",0.27,0.56],"Muted support structure":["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",12556,"687a76",0.09,0.65],"Contact edge wear":["W1cAkwBjZYqRbfGcl7AC8PU5RwRKTYKMWaOlytGt19wxQvAwNXmHRIqNwsyZ4+UKEe1xHBcwgnB1uceEvMDo5AQsMAhMdHhQlLzAmBxESCDU/ADYjJC4tERscEj5gAEACvr6+vr7+/v8/Pz9gAEAAP6AAQAF//8AAP8BgAEAAAKAAQAFAwMEBAMFgAEAAAaAAQAA/IQsAIMBAAYDAwMDAgIDgSsAgAEAAHGyAQATtMzUSCi8SECcMLy0EKQwKLRI1MyBEAACtLwwgBAAAAeyAQATFRYWFRYVFxcWFhcXFxYYGBUVFhaBEACAAwAlFhgY/BBYMHDooIwAwHSI0KjoXHC4kNBEWKB4uCxAiGCgFChwSIiBIwAJjKDowADQiHToqIEjAADnmwEACCgoKCkpKCgpKoEGAJEFAIEjAIEkAIEJAIEUAAArmwEAAADSAQAAgYABAAB/gAEAgQoAmgEAhigAi0YAxAEAhWUAiwEAhBgACQABAQABAf4C/AXYCQAB/gKAAQOjBgCCuQAC/wD/2QkAgg0AowYA",1081,"aeb8ac",0.13,0.7],"Coated light panels":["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",12820,"c0c5bd",0.05,0.63]};
const cache=new WeakMap();
function decode(T,name,[payload,size,color,metalness,roughness],m,side){
  const code=atob(payload),data=new Uint8Array(size),v=new DataView(data.buffer);
  let i=0,j=0;
  while(i<code.length){
    const b=code.charCodeAt(i++);
    if(b<128){
      for(let k=0;k<=b;k++)data[j++]=code.charCodeAt(i++);
    }else{
      const back=code.charCodeAt(i++)+256*code.charCodeAt(i++);
      for(let k=0;k<b-124;k++){data[j]=data[j-back];j++;}
    }
  }
  if(j!==size)throw new Error('Invalid P1 booth asset');
  const nv=v.getUint16(0,true),ni=v.getUint16(2,true);
  const p=new Float32Array(nv*3),n=new Float32Array(p.length),idx=new Uint16Array(ni);
  const read=(lane,k)=>(data[4+lane*nv+k]+data[4+(lane+1)*nv+k]*256<<16)>>16;
  for(let k=0;k<nv;k++){
    p.set([side*read(0,k)/4000,read(2,k)/4000,read(4,k)/4000],3*k);
    const x=v.getInt8(4+nv*6+k),y=v.getInt8(4+nv*7+k),z=v.getInt8(4+nv*8+k),d=Math.hypot(x,y,z)||1;
    n.set([side*x/d,y/d,z/d],3*k);
  }
  let last=0,at=4+nv*9;
  for(let k=0;k<ni;k++){last=(last+data[at+k]+256*data[at+ni+k])&65535;idx[k]=last;}
  if(side<0) for(let k=0;k<ni;k+=3){const j=idx[k];idx[k]=idx[k+1];idx[k+1]=j;}
  const g=new T.BufferGeometry();
  g.setAttribute('position',new T.BufferAttribute(p,3));
  g.setAttribute('normal',new T.BufferAttribute(n,3));
  g.setIndex(new T.BufferAttribute(idx,1));
  g.computeBoundingSphere();
  g.name='P1 Booth / '+name;
  return [g,m];
}
export function addP1BoothFit(T,instance,x,z,side,api){
  let kit=cache.get(instance);
  if(!kit){
    kit=Object.entries(data).map(([name,d])=>{
      const mat=new T.MeshStandardMaterial({color:'#'+d[2],metalness:d[3],roughness:d[4],envMapIntensity:.57});
      mat.name='P1 Booth / '+name;
      return [decode(T,name,d,mat,1)[0],decode(T,name,d,mat,-1)[0],mat];
    });
    cache.set(instance,kit);
  }
  let bay=null;
  const panel=kit.find(([g])=>g.name==='P1 Booth / Coated light panels');
  if(side>0&&api&&panel){
    bay=inspectPorts(T,api,x,z,panel[0],panel[2]);
  }
  for(const [positive,negative,mat] of kit)
    if(!bay||positive!==panel[0])instance(side>0?positive:negative,x,0,z,1,1,1,mat);
  return bay;
}

// Same closed solid for the player's collision baker; only visible trim
// at two existing centre windows. No shader hook, map, light or motion.
function inspectPorts(T,api,X,Z,oldPanel,coating){
  const two=[-.689,.689].map(x=>[X+x-.426,X+x+.426,1.541,2.837]);
  const inner=coating.clone();
  inner.polygonOffset=true;inner.polygonOffsetFactor=-1;inner.polygonOffsetUnits=-1;
  function square(x0,x1,y0,y1,z,mat){
    if(x1-x0>.001&&y1-y0>.001)
      api.shape(front,(x0+x1)*.5,(y0+y1)*.5,z,x1-x0,y1-y0,1,mat);
  }
  const fits=([x0,x1,y0,y1],holes)=>holes.every(([a,b,c,d],i)=>
    x0-.001<=a&&a<b&&b<=x1+.001&&y0-.001<=c&&c<d&&d<=y1+.001&&
    (!i||holes[i-1][1]<=a));
  function face([x0,x1,y0,y1],z,mat,holes){
    let u=x0;
    for(const [a,b,c,d] of holes){
      square(u,a,y0,y1,z,mat);square(a,b,y0,c,z,mat);
      square(a,b,d,y1,z,mat);u=b;
    }
    square(u,x1,y0,y1,z,mat);
  }
  function visibleFaces(geometry,move){
    // Preserve every original triangle (including the closed surfaces).
    // The route/collision baker reads the original index range in full;
    // WebGL paints only the retained contiguous range plus the visible
    // rectangular external facings below. No invisible wall was added.
    const before=[],omit=[];
    for(let i=0;i<geometry.index.count;i+=3){
      const tri=[0,1,2].map(k=>geometry.index.getX(i+k));
      (move(tri)?omit:before).push(...tri);
    }
    return {draw:before,total:before.concat(omit),count:omit.length};
  }
  const p=oldPanel.attributes.position,n=oldPanel.attributes.normal,groups=new Map();
  const visible=visibleFaces(oldPanel,fs=>{
    if(fs.some(i=>n.getZ(i)<.998||Math.abs(p.getZ(i)-2.809)>.001))return false;
    const s=Math.sign(p.getX(fs[0]));
    if(!s||fs.some(i=>s*p.getX(i)<.032||s*p.getX(i)>1.35||p.getY(i)<.523||p.getY(i)>3.68))return false;
    const xs=fs.map(i=>p.getX(i)),ys=fs.map(i=>p.getY(i)),d=groups.get(s)??[Infinity,-Infinity,Infinity,-Infinity];
    groups.set(s,[Math.min(d[0],...xs),Math.max(d[1],...xs),Math.min(d[2],...ys),Math.max(d[3],...ys)]);
    return true;
  });
  if(visible.count!==12||groups.size!==2){inner.dispose();return null;}
  const spans=[-1,1].map(s=>{const [a,b,c,d]=groups.get(s);return [X+a,X+b,c,d];});
  if(!spans.every((r,i)=>fits(r,[two[i]]))){inner.dispose();return null;}
  const front=new T.PlaneGeometry();
  // Cosmetic offset facings deliberately replace the visible solid skin.
  // Their unchanged original surface is still the collision source.
  front.name='A3 P1 / solid reveal facing';
  const g=oldPanel.clone();
  g.setIndex(new T.Uint16BufferAttribute(visible.total,1));
  g.setDrawRange(0,visible.draw.length);
  api.shape(g,X,0,Z,1,1,1,coating);
  for(let i=0;i<spans.length;i++)face(spans[i],Z+2.809,inner,[two[i]]);
  const mats=new Map();
  function boxFace(x,y,z,w,h,d,key){
    const span=[x-w*.5,x+w*.5,y-h*.5,y+h*.5];
    if(!fits(span,two))return api.box(x,y,z,w,h,d,key);
    const solid=new T.BoxGeometry(),a=solid.attributes.normal;
    const faces=visibleFaces(solid,fs=>fs.every(i=>a.getZ(i)>.998));
    solid.setIndex(new T.Uint16BufferAttribute(faces.total,1));solid.setDrawRange(0,faces.draw.length);
    api.shape(solid,x,y,z,w,h,d,key);
    let m=mats.get(key);
    if(!m){
      const c=key==='glass'?0x43606e:key;
      m=new T.MeshStandardMaterial({color:c,roughness:.61,envMapIntensity:.53,
        polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-1});
      mats.set(key,m);
    }
    face(span,z+d*.5,m,two);
  }
  const glaze=new T.MeshStandardMaterial({color:0x79a5ae,opacity:.14,transparent:true,
    roughness:.39,depthWrite:false,envMapIntensity:.65});
  const part=formedPanel(T);
  const steel='#546064',lite='#aeb7ab';
  const getBox=(x,y,z,...rest)=>api.box(X+x,y,Z+z,...rest);
  const railZ=1.17;
  getBox(0,2.963,railZ,2.95,.093,.186,steel);
  getBox(0,3.02,railZ,2.95,.034,.218,lite);
  // Give the existing opaque back wall a physically coincident visible
  // inside finish. From the closed frame the ray never sees a different
  // booth through the sum of its backfaces. This facing owns no collider.
  const rear=new T.MeshStandardMaterial({color:0x58656a,roughness:.86,envMapIntensity:.48,
    polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-1});
  square(X-4.239,X+4.239,1.364,3.19,Z-2.606,rear);
  // Match the inside of the original opaque sidewalls. The transparent door
  // only reveals this booth, not adjacent equipment through culled backfaces.
  for(const s of [-1,1])
    api.shape(front,X+s*4.239,2.277,Z+.002,5.216,1.826,1,rear,0,-s*Math.PI/2);
  getBox(0,2.564,-2.34,3.69,1.20,.084,steel);
  for(let i=-2;i<=2;i++)getBox(i*.71,2.54,-2.29,.635,1.048,.06,'grill');
  getBox(0,2.040,-2.23,3.58,.050,.098,lite);
  for(const [x,tilt,mat] of [[-.61,.345,'#c0754d'],[.84,-.47,'#9baca4']]){
    getBox(x,2.767,railZ,1.27,.052,.111,lite,0,tilt);
    for(const j of [-1,1]){
      const u=x+j*.59*Math.cos(tilt),v=railZ-j*.59*Math.sin(tilt);
      getBox(u,2.674,v,.043,.167,.062,steel,0,tilt);
    }
    const finish=new T.MeshStandardMaterial({color:mat,roughness:.57,metalness:.09,envMapIntensity:.63});
    for(const G of part)api.shape(G,X+x,1.988,Z+railZ,1,1,1,finish,0,tilt);
  }
  return {glaze,boxFace};
}


// Original stamped side panel. The arch, top ears, fixture holes and
// pressed beads are geometry, with an exposed return even at grazing angles.
function formedPanel(T){
  const p=new T.Shape();
  p.moveTo(-.953,.028);
  p.lineTo(-.91,.443);p.lineTo(-.732,.513);
  p.lineTo(-.717,.672);p.lineTo(-.585,.672);
  p.lineTo(-.558,.602);p.lineTo(.556,.602);
  p.lineTo(.579,.672);p.lineTo(.701,.672);
  p.lineTo(.74,.589);p.lineTo(.959,.532);
  p.lineTo(.962,.101);p.lineTo(.903,.022);p.lineTo(.412,.022);
  p.bezierCurveTo(.36,.604,-.575,.604,-.643,.022);
  p.lineTo(-.886,.022);p.closePath();
  for(const [x,y,r] of [[-.778,.171,.047],[.805,.158,.058],[.803,.48,.026],[-.781,.427,.026]]){
    const circle=new T.Path();
    circle.absarc(x,y,r,0,2*Math.PI,false);
    p.holes.push(circle);
  }
  const slot=new T.Path();
  slot.moveTo(.451,.485);slot.lineTo(.682,.485);slot.lineTo(.682,.165);
  slot.lineTo(.491,.165);slot.lineTo(.393,.364);slot.closePath();
  p.holes.push(slot);
  const g=new T.ExtrudeGeometry(p,{depth:.031,curveSegments:8,bevelSegments:1,bevelThickness:.013,bevelSize:.012});
  g.translate(0,0,-.019);
  g.name='A3 P1 / formed return';
  const edge=new T.Shape();
  edge.moveTo(-.683,.052);
  edge.bezierCurveTo(-.602,.668,.391,.668,.454,.052);
  edge.lineTo(.432,.052);
  edge.bezierCurveTo(.367,.635,-.58,.635,-.657,.052);
  edge.closePath();
  const shoulder=new T.Shape();
  shoulder.moveTo(-.623,.549);shoulder.lineTo(-.543,.569);
  shoulder.lineTo(.662,.569);shoulder.lineTo(.738,.544);
  shoulder.lineTo(.668,.532);shoulder.lineTo(-.54,.532);shoulder.closePath();
  const ribs=[edge,shoulder];
  for(const [x,y,r] of [[-.778,.171,.047],[.805,.158,.058]]){
    const ring=new T.Shape(),inner=new T.Path();
    ring.absarc(x,y,r+.035,0,Math.PI*2,true);
    inner.absarc(x,y,r+.017,0,Math.PI*2,false);
    ring.holes.push(inner);ribs.push(ring);
  }
  for(const [x,y,h,dx] of [[-.867,.25,.169,.016],[-.79,.295,.075,.009],[.785,.29,.097,.013],[.9,.226,.22,0]]){
    const rib=new T.Shape();
    rib.moveTo(x,y);rib.lineTo(x+dx-.013,y+h-.01);rib.lineTo(x+dx+.003,y+h);
    rib.lineTo(x+dx+.018,y+h-.01);rib.lineTo(x+.022,y);rib.closePath();
    ribs.push(rib);
  }
  const raised=new T.ExtrudeGeometry(ribs,{depth:.024,curveSegments:7,bevelSegments:1,bevelSize:.005,bevelThickness:.007});
  raised.translate(0,0,.025);
  raised.name='A3 P1 / arch bead and rolled collars';
  return [g,raised];
}
