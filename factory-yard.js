import {addB2YardGantry} from './factory-b2-yard-gantry.js';
import {addEastEnergyEave} from './factory-east-energy-eave.js';
import {addGateCanopy} from './factory-gate-canopy.js';
import {addGateReturns} from './factory-gate-return.js';
import {addDockTruck} from './factory-b2-truck.js';
import {addParkedHatch} from './factory-yard-hatch.js';
import * as T from './three.module.min.js';

// A continuous 12 m aggregate sample at all junctions. Interpolated periodic
// grids avoid the repeated translucent discs visible on a close approach.
function roadSurface(){
  let state=17321;
  const rand=()=>((state=Math.imul(state,1664525)+1013904223>>>0)/4294967296);
  const n=384,rgba=new Uint8ClampedArray(n*n*4),levels=new Float32Array(n*n);
  for(const [p,gain] of [[4,8],[16,6],[48,8],[128,10]]){
    const grid=Float32Array.from({length:p*p},()=>gain*(rand()-.5));
    for(let y=0;y<n;y++){
      const t=y*p/n,row=Math.floor(t),b=t-row,i=row*p,j=(row+1)%p*p;
      for(let x=0;x<n;x++){
        const v=x*p/n,u=Math.floor(v),a=v-u,w=(u+1)%p;
        levels[y*n+x]+=(1-b)*((1-a)*grid[i+u]+a*grid[i+w])+b*((1-a)*grid[j+u]+a*grid[j+w]);
      }
    }
  }
  for(let i=0;i<n*n;i++){
    const v=83+levels[i]+33*(rand()-.5)+(rand()<.045?27:0);
    rgba[i*4]=v;rgba[i*4+1]=v+2;rgba[i*4+2]=v+3;rgba[i*4+3]=255;
  }
  const map=new T.DataTexture(new Uint8Array(rgba.buffer),n,n);
  map.wrapS=map.wrapT=T.RepeatWrapping;map.colorSpace=T.SRGBColorSpace;
  map.minFilter=T.LinearMipmapLinearFilter;map.magFilter=T.LinearFilter;
  map.anisotropy=4;map.generateMipmaps=true;map.needsUpdate=true;
  const material=new T.MeshStandardMaterial({map,roughness:.918,metalness:0,envMapIntensity:.21});
  material.onBeforeCompile=shader=>{
    shader.vertexShader=shader.vertexShader.replace('#include <uv_vertex>',`
      #include <uv_vertex>
      #ifdef USE_INSTANCING
        vMapUv=(instanceMatrix*vec4(position,1.)).xz/12.;
      #endif`);
    // Road aggregate sample centres are 31 mm apart at the broad style.
    // Use a 9.8 mm graded finish on the central and south distributor
    // sections only. Paint, crossings, slab and lighting remain separate.
    shader.fragmentShader=shader.fragmentShader.replace('#include <map_fragment>',`
      #ifdef USE_MAP
        vec4 sampledDiffuseColor=texture2D(map,vMapUv);
        #if __VERSION__ >= 300
          vec2 metres=vMapUv*12.0;
          float central=(1.0-smoothstep(5.12,5.48,abs(metres.x)))*
            smoothstep(5.6,8.2,metres.y)*(1.0-smoothstep(34.5,37.0,metres.y));
          vec2 mineralUv=vMapUv*3.2+vec2(.071,.386);
          // Calculate gradients before the local branch so edge mip levels
          // remain valid. Keep the original sample on the legacy renderer.
          vec2 mineralDx=dFdx(mineralUv),mineralDy=dFdy(mineralUv);
          if(central>0.0){
            vec3 graded=textureGrad(map,mineralUv,mineralDx,mineralDy).rgb;
            vec3 binder=vec3(.086,.091,.094);
            vec3 finished=graded*.59+binder*.41;
            sampledDiffuseColor.rgb=mix(sampledDiffuseColor.rgb,finished,central);
          }else{
            // South public distributor, not the internal roads or footpaths.
            // World coordinates hold the mix steady as the player walks.
            float south=smoothstep(71.43,71.88,metres.y)*(1.0-smoothstep(84.38,84.58,metres.y));
            if(south>0.0){
              vec3 stone=textureGrad(map,mineralUv,mineralDx,mineralDy).rgb;
              vec3 wearingCourse=.71*stone+.29*vec3(.080,.084,.086);
              sampledDiffuseColor.rgb=mix(sampledDiffuseColor.rgb,wearingCourse,.91*south);
            }
          }
        #endif
        diffuseColor*=sampledDiffuseColor;
      #endif
    `);
  };
  material.customProgramCacheKey=()=>'yard-aggregate-central-and-south-v2';
  return material;
}

// Original tree positions at 28.5/-24,-32,-40. Within their existing
// A2/A3 median only, blend exposed soil, low rooted foliage and turf.
// Both of the legal walking lanes and the tree bodies stay in place.
const medianPlants=[
  [-.94,-19.95,.78,1.12],[.91,-20.49,.66,1.42],[-.39,-23.70,1.40,2.23],
  [.80,-26.89,.94,1.31],[-.66,-30.99,1.36,2.14],[.54,-35.47,1.51,2.31],
  [-.41,-39.48,1.43,2.19],[.73,-42.01,.91,1.21]
];
function medianSoil(x,z){
  const u=x-28.5,edge=Math.min(2.08-Math.abs(u),12.82-Math.abs(z+31));
  let coverage=0;
  for(const [X,Z,w,d] of medianPlants){
    const r=Math.hypot((u-X)/w,(z-Z)/d);
    const wobble=(Math.sin(5.7*u+z*.72)+Math.sin(4.75*z-2.8*u))*.077;
    coverage=Math.max(coverage,Math.max(0,Math.min(1,(1.26-r+wobble)*2.9)));
  }
  return coverage*Math.max(0,Math.min(1,(edge-.07)/.34));
}

// Original site-specific landscaping. Neutral texture grain, pigment and
// occlusion baked once onto a single mesh. No image cards or callbacks.
function buildVerge(api){
  const position=[],uv=[],colors=[],index=[],terrainKind=[];
  let state=74063;
  const rand=()=>((state=Math.imul(1664525,state)+1013904223>>>0)/4294967296);
  // Linear modulation at three scales. Hue and the much larger irrigation
  // patches come from the mesh, not from the repeating aggregate.
  const n=192,pixels=new Uint8ClampedArray(n*n*4);
  const layers=[3,12,48].map(p=>({p,c:Float32Array.from({length:p*p},()=>rand()-.5)}));
  for(let j=0;j<n;j++)for(let i=0;i<n;i++){
    let v=207+60*(rand()-.5);
    for(const {p,c} of layers){
      const x=i*p/n,y=j*p/n,a=x|0,b=y|0,u=x-a,t=y-b;
      const r=b*p,s=(b+1)%p*p,h=(a+1)%p;
      v+=42*((1-t)*((1-u)*c[r+a]+u*c[r+h])+t*((1-u)*c[s+a]+u*c[s+h]));
    }
    const k=(j*n+i)*4;
    pixels[k]=pixels[k+1]=pixels[k+2]=v;pixels[k+3]=255;
  }
  const map=new T.DataTexture(new Uint8Array(pixels.buffer),n,n);
  map.wrapS=map.wrapT=T.RepeatWrapping;map.generateMipmaps=true;
  map.minFilter=T.LinearMipmapLinearFilter;map.magFilter=T.LinearFilter;
  map.anisotropy=2;map.needsUpdate=true;
  const dry=new T.Color('#928451'),wet=new T.Color('#506443'),clay=new T.Color('#8b7355');
  const turf=new T.Color();
  function meadow(x,z){
    const a=x+.35*z+6*Math.sin(z*.17),b=z-.21*x+8*Math.sin(x*.06);
    // Wetter troughs and drier shoulders should still read from roof level,
    // rather than a single chartreuse lawn. Let the field flow across slabs
    // and into the narrow planted strips, without changing their grade.
    const heat=.35+.21*Math.sin(.093*a+.042*b)+.17*Math.sin(.157*b)
              +.13*Math.cos(.25*a-.21*b)+.16*(rand()-.5);
    return turf.copy(wet).lerp(dry,Math.min(1,Math.max(0,heat)));
  }
  function vertex(x,y,z,c,tile=8,kind=255){
    const i=position.length/3;
    position.push(x,y,z);colors.push(c.r,c.g,c.b);uv.push(x/tile,z/tile);terrainKind.push(kind);
    return i;
  }
  // A ring outside the slab, below even the tree contact shadows. The
  // coarser outskirts meet the horizon rather than a second green plane.
  function samples(r){
    const shoulder=r===95?[137,147]:[70.3,71.5,79.7,84.5];
    const side=[r+1.1,r+3,r+7,r+13,r+20,r+30,r+68,r+103,r+165,r+285,550,...shoulder].sort((a,b)=>a-b);
    const k=Math.ceil(2*r/7);
    return [...side.map(u=>-u).reverse(),...Array.from({length:k+1},(_,i)=>r*(2*i/k-1)),...side];
  }
  const xs=samples(95),zs=samples(62.5),cols=xs.length;
  for(let j=0;j<zs.length;j++)for(let i=0;i<cols;i++){
    const x=xs[i],z=zs[j],edge=Math.max(Math.abs(x)-95,Math.abs(z)-62.5);
    const c=meadow(x,z);
    // Local subgrade, contact darkening and dust on road shoulders.
    const gutter=Math.min(Math.max(Math.abs(Math.abs(x)-142)-4.5,Math.abs(z-30.7)-101.1),
      Math.max(Math.abs(x)-360,Math.abs(z-78)-6.5),Math.max(Math.abs(x)-146.5,Math.abs(z+75)-4.6));
    const margin=Math.max(0,Math.min(edge,gutter));
    c.lerp(clay,.63*Math.max(0,1-margin/2.3)).multiplyScalar(.68+.35*Math.min(1,margin/2.8));
    const q=vertex(x,-.186+Math.min(.07,Math.max(0,edge-100)*.00065),z,c);
    if(!i||!j)continue;
    if(xs[i-1]>=-95&&x<=95&&zs[j-1]>=-62.5&&z<=62.5)continue;
    index.push(q-cols-1,q-1,q-cols,q-cols,q-1,q);
  }
  function island(x,z,w,d,rooted=false){
    const turn=d>w,a=Math.max(w,d)*.5,b=Math.min(w,d)*.5,r=.64;
    // Opposite arcs share the same stations so the soil closes with a
    // triangle strip, never a fan of metre-long needle-shaped triangles.
    const half=[];
    for(let i=0;i<=4;i++){
      const t=i*Math.PI/8;half.push([a-r,Math.cos(t),Math.sin(t)]);
    }
    const segments=Math.ceil((a-r)*2/5.5);
    for(let i=1;i<segments;i++)half.push([(a-r)*(1-2*i/segments),0,1]);
    for(let i=4;i>=0;i--){
      const t=i*Math.PI/8;half.push([r-a,-Math.cos(t),Math.sin(t)]);
    }
    const outline=[...half,...half.slice().reverse().map(([u,v,t])=>[u,v,-t])];
    const count=outline.length;
    let prev;
    function ring(inset,y,paint,kind=paint?0:255){
      const next=position.length/3;
      for(let i=0;i<count;i++){
        const [center,cos,sin]=outline[i],u=center+(r-inset)*cos;
        const v=(i>=half.length?r-b:b-r)+(r-inset)*sin;
        const X=x+(turn?-v:u),Z=z+(turn?u:v);
        const c=paint?new T.Color(paint):meadow(X,Z);
        vertex(X,y,Z,c.multiplyScalar(.89+rand()*.18),5.4,kind);
        if(prev!==undefined){
          const j=(i+1)%count;
          index.push(prev+i,next+i,prev+j,prev+j,next+i,next+j);
        }
      }
      prev=next;
    }
    ring(0,-.008,'#625f53');ring(0,.111,'#a9a391');
    ring(.032,.145,'#cec8b8');ring(.159,.145,'#bcb7a6');
    ring(.171,.105,'#635846');ring(.252,.111,'#82734e',205);ring(.42,.132);
    if(rooted){
      // This is the same geometric surface and original edge at y=.132.
      // The existing ring keeps its positions and its original colours.
      // Only the interior gets enough vertices to read the root soil.
      const M=12,soilA=new T.Color('#626051'),soilB=new T.Color('#817760'),
        greenA=new T.Color('#697349'),greenB=new T.Color('#899163');
      const pigment=(x,z)=>{
        const grain=.52+.24*Math.sin(z*1.21+x*2.32)+.18*Math.cos(z*2.64-x*.84);
        const mulch=soilA.clone().lerp(soilB,grain);
        return greenA.clone().lerp(greenB,grain).lerp(mulch,medianSoil(x,z)*.87);
      };
      let last;
      for(let i=0;i<half.length-1;i++){
        const a=prev+i,b=prev+i+1,c=prev+count-i-1,d=prev+count-i-2;
        const N=Math.max(1,Math.ceil(Math.abs(position[b*3+2]-position[a*3+2])/.38));
        for(let n=i===0?0:1;n<=N;n++){
          const q=n/N,edgeV=n===0||n===N,u=q===0?a:b,v=q===0?c:d;
          const row=[];
          for(let j=0;j<=M;j++){
            if(edgeV&&(j===0||j===M)){row.push(j===0?u:v);continue;}
            const t=j/M;
            const lerp=(p,r,m)=>p+(r-p)*m;
            const px=lerp(lerp(position[a*3],position[b*3],q),lerp(position[c*3],position[d*3],q),t);
            const pz=lerp(position[a*3+2],position[b*3+2],q);
            const col=j===0||j===M?
              new T.Color().fromArray(colors,(j===0?a:c)*3).lerp(new T.Color().fromArray(colors,(j===0?b:d)*3),q):
              pigment(px,pz);
            row.push(vertex(px,.132,pz,col,5.4));
          }
          if(last)for(let j=0;j<M;j++)index.push(last[j],last[j+1],row[j],row[j],last[j+1],row[j+1]);
          last=row;
        }
      }
    }else for(let i=0;i<half.length-1;i++){
      const p=prev+i,q=prev+count-i-1;
      index.push(p,q,p+1,p+1,q,q-1);
    }
    api.shade(x,z,w+1.3,d+1,.32,.04);
  }
  function finish(){
    const g=new T.BufferGeometry();
    g.setAttribute('position',new T.Float32BufferAttribute(position,3));
    g.setAttribute('color',new T.Float32BufferAttribute(colors,3));
    g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
    g.setAttribute('vergeKind',new T.BufferAttribute(new Uint8Array(terrainKind),1,true));
    g.setIndex(index);g.computeVertexNormals();
    const m=new T.MeshStandardMaterial({vertexColors:true,map,roughness:.94,metalness:0,envMapIntensity:.26});
    m.name='Yard | verge and cast kerbs';
    m.onBeforeCompile=shader=>{
      shader.vertexShader=shader.vertexShader.replace('#include <common>',`#include <common>
        attribute float vergeKind;
        varying vec2 vVergeMetres;varying float vVergeKind;
      `).replace('#include <begin_vertex>',`#include <begin_vertex>
        vVergeMetres=position.xz;vVergeKind=vergeKind;
      `);
      shader.fragmentShader=shader.fragmentShader.replace('#include <common>',`#include <common>
        varying vec2 vVergeMetres;varying float vVergeKind;
      `).replace('#include <color_fragment>',`#include <color_fragment>
        // A continuous, non-tiled growth/silt field. Branch solely on the
        // surface mask; all exposed cast concrete has the original colour.
        vec2 g=vVergeMetres;
        float sampleWidth=length(fwidth(g));
        float earth=smoothstep(.39,.83,vVergeKind);
        if(earth>.001){
          vec2 v=vec2(g.x+.87*sin(g.y*.32),g.y+.71*sin(g.x*.36));
          float rain=.48+.24*sin(v.x*.59+v.y*.43)+.16*sin(v.y*.97-v.x*.40)+
            .12*sin(v.x*1.83+v.y*.59);
          float damp=smoothstep(.27,.72,rain);
          float erosion=smoothstep(.50,.89,sin(v.x*1.19-v.y*.84)*
            cos(v.y*.61+v.x*.45))*(1.-damp);
          vec3 growth=mix(vec3(1.064,1.02,.86),vec3(.726,.934,.766),damp);
          growth=mix(growth,vec3(.832,.754,.660),erosion*.68);
          // Fine diagonal stems/rust specks appear only at walking
          // distances. The shared aggregate atlas and wide terrain stay.
          float fine=1.-smoothstep(.13,.63,27.*sampleWidth);
          float stem=sin(g.x*26.2+g.y*20.1+1.48*sin(g.y*17.4))*
            sin(g.x*18.4-g.y*23.8+.92*sin(g.x*12.7));
          diffuseColor.rgb*=mix(vec3(1.),growth*(1.+.075*stem*fine),earth);
        }
      `);
    };
    m.customProgramCacheKey=()=>'yard-meadow-growth-not-curb-v1';
    api.shape(g,0,0,0,1,1,1,m);
  }
  return {island,finish};
}

// The herbaceous layer is lower than a boot and inside the existing
// tree basin; it is foliage, not a new solid footpath or barrier. Keep
// the two side corridors, original trees and paving outside it unchanged.
function medianUnderstorey(api){
  const P=[],C=[],I=[],U=[];
  let state=0x721a;
  const rand=()=>((state=Math.imul(1664525,state)+1013904223>>>0)/4294967296);
  const dark=new T.Color('#515f42'),green=new T.Color('#74815b'),
    trim=new T.Color('#818d65'),dry=new T.Color('#888565'),c=new T.Color();
  function oneLeaf(x,z,a,h,reach,w,edge){
    const dx=Math.cos(a),dz=Math.sin(a),tx=-dz,tz=dx,base=P.length/3;
    // Two curved cross sections with a central rib and two real tips.
    // Eight faces retain the native shape without a dense long-leaf grid.
    P.push(x,.132,z);C.push(dark.r*.68,dark.g*.72,dark.b*.68);U.push(128,0);
    for(const [q,w0,m] of [[.315,.85,.48],[.67,1,.77]]){
      const r=reach*(.44*q+.56*q*q),y=.132+h*(1.81*q-.90*q*q),width=w*w0;
      c.copy(dark).lerp(edge?dry:(q>.5?trim:green),m);
      P.push(x+r*dx+tx*width,y,z+r*dz+tz*width,
        x+r*dx,y+.23*width,z+r*dz,
        x+r*dx-tx*width,y,z+r*dz-tz*width);
      C.push(c.r*.84,c.g*.89,c.b*.87,c.r,c.g,c.b,c.r*.93,c.g*.94,c.b*.90);
      const v=Math.round(255*q);U.push(0,v,128,v,255,v);
    }
    const k=base+1,t=base+7;
    P.push(x+dx*reach,.132+.78*h,z+dz*reach);
    C.push(c.r*.80,c.g*.81,c.b*.83);
    U.push(128,255);
    I.push(base,k,k+1,base,k+1,k+2);
    for(let v=0;v<2;v++)I.push(k+v,k+3+v,k+v+1,k+v+1,k+3+v,k+4+v);
    I.push(k+3,t,k+4,k+4,t,k+5);
  }
  // Lower continuous drifts around the actual tree bases, not a grid of
  // identical free-standing tufts. Coalesce the blades on a few crowns.
  for(const [px,pz,rx,rz] of medianPlants){
    const area=Math.PI*rx*rz,crowns=Math.round(7+area*3.25);
    for(let i=0;i<crowns;i++){
      const r=Math.sqrt((i+.3)/crowns),angle=i*2.39996+pz*.24;
      const run=.76+.24*Math.sin(i*5.11+pz*3.33)**2;
      const x=28.5+px+rx*r*Math.cos(angle)*run+(rand()-.5)*.17;
      const z=pz+rz*r*Math.sin(angle)+(rand()-.5)*.19;
      if(Math.abs(x-28.5)>1.65||z>-18.86||z<-43.21||medianSoil(x,z)<.38||
         [-24,-32,-40].some(t=>Math.hypot(x-28.5,z-t)<.36))continue;
      const scale=.82+rand()*.36;
      const phase=6.28*rand(),count=4+Math.floor(rand()*3);
      for(let j=0;j<count;j++){
        const a=phase+j*2.39996+.36*(rand()-.5),shift=.055*rand();
        oneLeaf(x+shift*Math.cos(a),z+shift*Math.sin(a),a,
          .071+.066*rand()*scale,.154+.145*rand()*scale,
          (.023+.030*rand())*scale,j>1&&rand()<.06);
      }
    }
  }
  const g=new T.BufferGeometry();
  g.name='A2-A3 median | low rooted foliage';
  g.setAttribute('position',new T.Float32BufferAttribute(P,3));g.setAttribute('color',new T.Float32BufferAttribute(C,3));
  g.setAttribute('uv',new T.BufferAttribute(new Uint8Array(U),2,true));
  g.setIndex(I);g.computeVertexNormals();
  const mat=new T.MeshStandardMaterial({side:T.DoubleSide,vertexColors:true,metalness:0,roughness:.92,envMapIntensity:.28});
  // Blade-local pinch ribs and cross veins. Fade fine lines before they
  // reach subpixel size. The leaf bases, taper, opacity and batch stay put.
  mat.onBeforeCompile=shader=>{
    shader.vertexShader=shader.vertexShader.replace('#include <common>',`#include <common>
      varying vec2 vMedianBlade;
    `).replace('#include <begin_vertex>',`#include <begin_vertex>
      vMedianBlade=uv;
    `);
    shader.fragmentShader=shader.fragmentShader.replace('#include <common>',`#include <common>
      varying vec2 vMedianBlade;
    `).replace('#include <color_fragment>',`#include <color_fragment>
      float across=abs(vMedianBlade.x-.5),along=vMedianBlade.y;
      float leafFine=1.-smoothstep(.062,.21,length(fwidth(vMedianBlade)));
      float embodied=smoothstep(.007,.17,along)*(1.-smoothstep(.76,1.,along));
      float rib=(1.-smoothstep(.027,.067,across))*embodied;
      float lanes=abs(fract(along*5.05-across*1.82)-.5);
      float crossvein=(1.-smoothstep(.025,.10,lanes))*embodied*
        smoothstep(.046,.14,across)*(1.-smoothstep(.34,.495,across));
      float curling=smoothstep(.34,.50,across)*smoothstep(.17,.59,along);
      vec3 leafSide=gl_FrontFacing?vec3(.87,.967,.83):vec3(.96,.982,.928);
      diffuseColor.rgb*=leafSide*(1.-.06*curling);
      diffuseColor.rgb+=leafFine*(.033*rib+.019*crossvein)*vec3(.64,.73,.42);
      diffuseColor.rgb+=.013*curling*vec3(.73,.47,.18);
    `).replace('#include <roughnessmap_fragment>',`#include <roughnessmap_fragment>
      roughnessFactor=gl_FrontFacing?(.80+.075*curling):.94;
    `);
  };
  mat.customProgramCacheKey=()=>'yard-median-vascular-leaf-v1';
  api.shape(g,0,0,0,1,1,1,mat);
}

// Interior campus verge, between the live avenue and B2's west wall. The
// original curb and walk stay clear. Close-form groundcover leaves, not
// texture cards or site evidence; the existing lawn remains the substrate.
function b2WestGroundcover(api){
  const p=[],c=[],faces=[];
  const base=new T.Color('#4e6443'),shade=new T.Color('#617956'),
    light=new T.Color('#859269'),dry=new T.Color('#a3a078'),color=new T.Color();
  let seed=0x8357;
  const rand=()=>((seed=Math.imul(1664525,seed)+1013904223>>>0)/4294967296);
  function leaf(x,z,angle,up,bend,w,amber){
    const sx=Math.cos(angle),sz=Math.sin(angle),rx=-sz,rz=sx;
    const start=p.length/3;
    // A central ridge and a tapered leaf profile along an actual curving
    // blade, with two lit sides. Completely opaque, not a planar turf card.
    for(let j=0;j<4;j++){
      const t=j*.28,r=bend*(.32*t+.68*t*t),h=.129+up*(1.65*t-.78*t*t);
      const wide=w*[.20,.83,1,.60][j];
      color.copy(base).lerp(amber?dry:(j%2===0?shade:light),.21+j*.23);
      p.push(x+sx*r+rx*wide,h,z+sz*r+rz*wide,
             x+sx*r,h+wide*.24,z+sz*r,
             x+sx*r-rx*wide,h,z+sz*r-rz*wide);
      c.push(color.r*.85,color.g*.89,color.b*.85,color.r,color.g,color.b,color.r*.94,color.g*.95,color.b*.90);
      if(j){
        const i=start+(j-1)*3;
        for(let k=0;k<2;k++)faces.push(i+k,i+3+k,i+k+1,i+k+1,i+3+k,i+4+k);
      }
    }
    const i=start+9,t=start+12;
    p.push(x+sx*bend,.129+up*.855,z+sz*bend);
    color.copy(amber?dry:light).multiplyScalar(.82);
    c.push(color.r,color.g,color.b);
    faces.push(i,t,i+1,i+1,t,i+2);
  }
  // Three connected planting drifts with staggered crown centres. The
  // untouched short turf margin and breaks remain visible as lawn rather
  // than an unbroken hedge. All crowns use one original drawn mesh batch.
  for(const [z0,z1,pitch,scale] of [[9.52,14.92,.336,1.04],[16.48,23.14,.325,1.12],[24.45,32.13,.353,1.05]]){
    const len=z1-z0;
    for(let j=0,z=z0;z<z1;j++,z+=pitch){
      const curve=8.54+.19*Math.sin(z*.71)+.062*Math.cos(z*1.35);
      const t=(z-z0)/len;
      const bound=.68+.32*Math.sin(Math.PI*t)**.7;
      for(let k=0;k<2;k++){
        if(k===1&&(j%3===0||j<1||z1-z<.8))continue;
        const X=curve+(k===0?-.26:.28)+.17*(rand()-.5);
        const Z=z+(k===0?0:.48*pitch)+(rand()-.5)*.12;
        const size=scale*bound*(.84+rand()*.36);
        const phase=rand()*6.283,n=7+Math.floor(rand()*3);
        for(let l=0;l<n;l++){
          const angle=phase+l*2.39996+.50*(rand()-.5),young=l<2;
          const up=(young?.462:.350)*(.72+rand()*.45)*size;
          const bend=(young?.239:.389)*(.68+rand()*.57)*size;
          const spread=(.033+rand()*.073)*size,pos=phase+l*2.11;
          leaf(X+spread*Math.cos(pos),Z+spread*Math.sin(pos),angle,up,bend,
            (.027+.017*rand())*size,rand()<.10);
        }
      }
    }
  }
  const g=new T.BufferGeometry();
  g.name='B2 west | inner court foliage';
  g.setAttribute('position',new T.Float32BufferAttribute(p,3));
  g.setAttribute('color',new T.Float32BufferAttribute(c,3));
  g.setIndex(faces);g.computeVertexNormals();
  const m=new T.MeshStandardMaterial({side:T.DoubleSide,vertexColors:true,metalness:0,roughness:.92,envMapIntensity:.28});
  api.shape(g,0,0,0,1,1,1,m);
}

// One world-space wear layer for the whole site. Unlike a tiling texture,
// tyre paths can bend into the actual gate and bays. Only the pigment is
// stored here: asphalt, slabs and paint still receive the scene lighting.
function yardWeathering(api,halls){
  const canvas=document.createElement('canvas');
  const px=8,W=192,D=152,top=-64;
  canvas.width=W*px;canvas.height=D*px;
  const g=canvas.getContext('2d');
  g.setTransform(px,0,0,px,W*px/2,-top*px);
  let value=293;
  const noise=()=>((value=Math.imul(value,1664525)+1013904223>>>0)/4294967296);
  function band(x,z,width,length,opacity,angle=0){
    g.save();g.translate(x,z);g.rotate(angle);
    const ink=g.createLinearGradient(-width/2,0,width/2,0);
    ink.addColorStop(0,'#28231e00');ink.addColorStop(.47,'#28231e');ink.addColorStop(1,'#28231e00');
    g.globalAlpha=opacity;g.fillStyle=ink;
    g.fillRect(-width/2,-length/2,width,length);g.restore();
  }
  function scuff(x,z,w,d,alpha,a=0){
    g.save();g.translate(x,z);g.rotate(a);g.scale(w/2,d/2);
    const ink=g.createRadialGradient(0,0,.13,0,0,1);
    ink.addColorStop(0,'#201d1a');ink.addColorStop(1,'#342c2100');
    g.globalAlpha=alpha;g.fillStyle=ink;g.fillRect(-1,-1,2,2);g.restore();
  }
  const east=Math.PI/2;
  function run(x,z,length,width,turn=0){
    const c=Math.cos(turn),s=Math.sin(turn);
    for(const side of [-1,1]){
      const offset=side*(width/2-.08);
      band(x+c*offset,z+s*offset,.94,length,.42,turn);
      for(const track of [-.84,.84]){
        const u=side*width/4+track;
        band(x+c*u,z+s*u,1.73,length,.205,turn);
        for(let n=0;n<Math.floor(length/5);n++){
          const v=length*(noise()-.5),du=u+.32*(noise()-.5);
          scuff(x+c*du-s*v,z+s*du+c*v,.24+noise()*.75,2+noise()*9,.16,turn+.022*(noise()-.5));
        }
      }
    }
  }
  for(const [z,w] of [[-52,8],[-4.5,9],[48,9]])run(0,z,158,w,east);
  for(const x of [-84,84])run(x,-2.25,91.5,8);
  run(0,21.75,43.5,11);run(0,62,19,15);
  // Arcs swept by trucks as they turn across the gate; no pavement wear
  // on the planted islands or inside the buildings.
  g.lineCap='round';
  for(const s of [-1,1])for(const track of [-.9,.9]){
    for(let j=0;j<6;j++){
      const drift=(noise()-.5)*.51;
      g.strokeStyle='#181e2112';g.lineWidth=.37+noise()*.52;
      g.beginPath();g.moveTo(s*(3.73+track+drift),69.8);
      g.bezierCurveTo(s*(3.74+track+drift),52,s*4.52,48+track+drift,s*18,48+track);
      g.stroke();
    }
  }
  for(const h of halls){
    const {x,z,w,d,code}=h,bays=code==='B1'?6:code==='B2'?7:5;
    const front=z+d/2;
    for(const side of [-1,1]){
      band(x+side*w/2,z,3,d+1,.66);
      band(x,z+side*d/2,3,w+1,.59,east);
    }
    for(let i=0;i<=bays;i++){
      const u=x-w/2+i*w/bays;
      if(i===bays||i%3===0){
        // Splash-back at plinths and the actual projected downpipe outlets.
        scuff(u+(i===bays?-.37:.37),front+.63,1.28,2.3,.47);
      }
    }
    const slots=code==='B2'?[1,2,3,4,5,6]:code==='B1'?[2,4]:[1,3];
    for(const slot of slots){
      const u=x+w*((slot+.5)/bays-.5),duty=code==='B2'?10:6;
      scuff(u,front+1.4,6.5,5.2,.33);
      for(const side of [-1,1]){
        scuff(u+side,front+duty/2,1.28,duty*1.38,.3);
        for(let j=0;j<7;j++)scuff(u+side+(noise()-.5)*.81,front+noise()*duty,
          .18+.35*noise(),1+noise()*4,.19,(noise()-.5)*.15);
      }
    }
  }
  for(const s of [-1,1]){
    const count=s>0?16:14;
    for(let i=0;i<count;i++){
      const x=s*(27+(i+.5)*2.88);
      for(const side of [-1,1])scuff(x+side*.84,55.3,.79,4.2,.13+noise()*.2);
      scuff(x,54.2+noise()*2.8,.76,1.05,.1+noise()*.32);
    }
  }
  // Mineral tide marks and repairs confined to concrete, beneath the
  // existing routes and away from the asphalt. Match the actual saw cuts.
  const savedNoise=value;
  for(const side of [-1,1]){
    for(const [z,depth] of [[-12.92,7.65],[38.36,9.72]]){
      for(let j=0;j<12;j++){
        const x=side*(8.2+6*j);
        band(x,z,.31+noise()*.24,depth,.12+noise()*.22);
        for(let k=0;k<4;k++)scuff(x+(noise()-.5)*.34,z+(noise()-.5)*depth*.84,
          .24+noise()*.95,.19+noise()*.72,.08+noise()*.21);
        if(j===11)continue;
        const u=x+side*3;
        g.save();g.globalAlpha=.026+noise()*.068;
        g.fillStyle=noise()<.52?'#493924':'#f5f1e5';
        g.fillRect(u-2.98,z-depth/2,5.96,depth);g.restore();
        scuff(u,z+(noise()-.5)*depth*.48,2+noise()*3.8,1+noise()*2.5,.21,noise()-.5);
      }
    }
    for(const [x,z,w,d] of [[8.6,20.8,3.5,28],[28.5,-31,5,26.5],[91.1,0,4.5,116]]){
      for(const q of [-1,1]){
        band(side*x+q*w*.5,z,.84,d-.44,.49);
        band(side*x,z+q*d*.5,.72,w-.44,.43,east);
      }
    }
    for(const x of [31.7,64.25])for(const z of [-9,43.5])scuff(side*x,z,1.96,1.1,.58);
  }
  value=savedNoise;
  // Break the soft strokes up with a small seeded mask, not a full-size
  // getImageData pass. The atlas is baked once, never on animation frames.
  const mask=document.createElement('canvas');mask.width=mask.height=128;
  const m=mask.getContext('2d'),data=m.createImageData(128,128);
  for(let i=3;i<data.data.length;i+=4)data.data[i]=95+noise()*160;
  m.putImageData(data,0,0);g.resetTransform();g.globalCompositeOperation='destination-in';
  g.fillStyle=g.createPattern(mask,'repeat');g.fillRect(0,0,canvas.width,canvas.height);
  // The yard overlay is also replayed through occupied door previews.
  // Keep exterior pigment byte-for-byte; never paint it over room floors.
  g.globalCompositeOperation='source-over';
  g.setTransform(px,0,0,px,W*px/2,-top*px);
  for(const {x,z,w,d} of halls)g.clearRect(x-w/2,z-d/2,w,d);
  g.resetTransform();
  const map=new T.CanvasTexture(canvas);map.colorSpace=T.SRGBColorSpace;map.anisotropy=4;
  const material=new T.MeshBasicMaterial({map,transparent:true,depthWrite:false,polygonOffset:true,
    polygonOffsetFactor:-.2,polygonOffsetUnits:-1});
  api.shape(new T.PlaneGeometry(),0,.018,top+D/2,W,D,1,material,-east);
}

// Teaching model: two landings connect three existing zebras beside the
// central carriageway. The short return ends at the *existing* east-west
// road stripe. There is intentionally no new crossing or traffic signal.
export function junctionFootLinks(api){
  const datum=.0115, level=.076, deep=0;
  const curb='#a0a69d', dark='#6b7470', grip='#a7a496';
  // The two ramp profiles touch the asphalt top without lying in the lane
  // or raising the existing painted bars. Ramp, landing and return share edges.
  const bySkin=new Map();
  for(const side of [-1,1]){
    // Set per-corner height; independent paving castings, not decals.
    function segment(x0,x1,z0,z1,h,skin){
      const q=[[x0,z0],[x1,z0],[x1,z1],[x0,z1]];
      const xyz=[],uv=[];
      for(const low of [true,false]){
        for(const [x,z] of q){
          xyz.push(side*x,low?deep:h(x,z),z);
          // The kit already divides walk UV by 7.6 m. Align the only in-field tile lap to the existing saw cut.
          uv.push(skin==='walk'?x+2.9414:x/4,skin==='walk'?z+.095:z/4);
        }
      }
      const index=[0,1,2,0,2,3,7,6,5,7,5,4,0,4,5,0,5,1,1,5,6,1,6,2,2,6,7,2,7,3,3,7,4,3,4,0];
      // X reflection changes handedness. Keep real front faces on both sides.
      if(side<0)for(let i=0;i<index.length;i+=3)[index[i+1],index[i+2]]=[index[i+2],index[i+1]];
      if(!bySkin.has(skin))bySkin.set(skin,{p:[],uv:[],f:[]});
      const group=bySkin.get(skin),offset=group.p.length/3;
      group.p.push(...xyz);group.uv.push(...uv);group.f.push(...index.map(i=>i+offset));
    }
    const fromA=(x)=>datum+(level-datum)*(x-5.50)/.79;
    const fromB=(_x,z)=>datum+(level-datum)*(z-.00)/.81;
    const flat=()=>level;
    // Vehicle surface closes at x=5.5 or z=0, respectively.
    segment(5.50,6.29,1.19,3.61,fromA,'walk');
    segment(6.29,9.62,1.19,3.61,flat,'walk');
    segment(9.62,11.98,.81,3.61,flat,'walk');
    segment(9.62,11.98,0,.81,fromB,'walk');
    // Keep lateral curb casts and grooves out of the clear walking area.
    for(const z of [1.19,3.61]){
      const a=z<2?z-.13:z,b=a+.13;
      segment(5.51,6.29,a,b,x=>fromA(x)+.012,curb);
      const end=z<2?9.62:11.98;
      const n=Math.ceil((end-6.29)/.68);
      for(let i=0;i<n;i++){
        const lo=6.29+i*(end-6.29)/n;
        const hi=6.29+(i+1)*(end-6.29)/n;
        segment(lo+.003,hi-.003,a,b,()=>level+.031,curb);
      }
    }
    for(const [x0,x1,z1] of [[9.49,9.62,1.19],[11.98,12.11,3.61]]){
      segment(x0,x1,.011,.81,(x,z)=>fromB(x,z)+.012,curb);
      segment(x0,x1,.817,z1,()=>level+.031,curb);
    }
    // Small matte inlays mark where the grade changes. They are not lights,
    // nor accessibility certification; they align with the walking width.
    for(let i=0;i<3;i++){
      const xA=5.78+i*.076,zB=.28+i*.078;
      // Bind to the cast wedge slopes: no floating pieces.
      segment(xA,xA+.045,1.38,3.42,x=>fromA(x)+.002,grip);
      segment(9.82,11.78,zB,zB+.043,(x,z)=>fromB(x,z)+.002,grip);
    }
    for(const x of [7.19,8.46,10.66]){
      // A shallow saw cut distinguishes the slabs at walking scale.
      segment(x,x+.012,1.31,3.49,()=>level+.0007,dark);
    }
  }
  for(const [skin,{p,uv,f}] of bySkin){
    const geom=new T.BufferGeometry();
    geom.setAttribute('position',new T.Float32BufferAttribute(p,3));
    geom.setAttribute('uv',new T.Float32BufferAttribute(uv,2));geom.setIndex(f);
    const faces=geom.toNonIndexed();geom.dispose();
    faces.computeVertexNormals();faces.name='Court link / '+skin;
    api.shape(faces,0,0,0,1,1,1,skin);
  }
}

// Model-only pedestrian connection; no new gate, signs, actors or transport rules.
// Lower end terminates at the original south footway; upper end meets the
// existing registration terrace. Neither the surface nor its subbase touches
// the lateral throat returns or the public vehicle apron.
// Original granular edge treatment, with one small packed directional
// material sample. Real terrain grade / support belongs to the old mesh.
const registrationTileSize=256;
function bakeRegistrationTile(){
  const N=registrationTileSize,rgba=new Uint8Array(N*N*4),cs=23,clamp=v=>Math.max(0,Math.min(1,v));
  const mod=(v,n)=>(v%n+n)%n;
  const hash=(x,y,k)=>{
    let z=(Math.imul(x+13,1274126177)^Math.imul(y-9,2246822519)^k)>>>0;
    z=Math.imul(z^(z>>>16),668265263)>>>0;return ((z^(z>>>13))>>>0)/4294967295;
  };
  const smooth=v=>v*v*(3-2*v);
  function soft(u,v,n,ny,k){
    const x=u*n,y=v*ny,a=Math.floor(x),b=Math.floor(y),U=smooth(x-a),V=smooth(y-b);
    // u and v come from the atlas pixel grid [0,1); only the next
    // cell can wrap, at the last column or row.
    const nextA=a+1===n?0:a+1,nextB=b+1===ny?0:b+1;
    const A=hash(a,b,k),B=hash(nextA,b,k),C=hash(a,nextB,k),D=hash(nextA,nextB,k);
    return (A*(1-U)+B*U)*(1-V)+(C*(1-U)+D*U)*V;
  }
  // Each neighbouring stone uses the same offsets and orientation for
  // every pixel. Evaluate those lattice constants once for this bake.
  const stride=cs+2,stones=new Float64Array(stride*stride*6);
  for(let y=-1,j=0;y<=cs;y++)for(let x=-1;x<=cs;x++){
    const ix=mod(x,cs),iz=mod(y,cs),spin=hash(ix,iz,287)*6.2831853;
    stones[j++]=.64*hash(ix,iz,73);stones[j++]=.64*hash(ix,iz,199);
    stones[j++]=Math.cos(spin);stones[j++]=Math.sin(spin);
    stones[j++]=.12+.37*hash(ix,iz,743);stones[j++]=hash(ix,iz,1251);
  }
  for(let j=0,i=0;j<N;j++)for(let x=0;x<N;x++){
    const u=x/N,v=j/N,U=u*cs,V=v*cs,a=Math.floor(U),b=Math.floor(V);
    let angular=0,height=.22,grain=0;
    for(let m=-1;m<=1;m++)for(let n=-1;n<=1;n++){
      const X=a+m,Y=b+n,k=((Y+1)*stride+X+1)*6;
      const dx=U-X-.18-stones[k],dy=V-Y-.18-stones[k+1],co=stones[k+2],si=stones[k+3];
      const I=dx*co+dy*si,J=dy*co-dx*si;
      const lower=.68*Math.max(Math.abs(I),Math.abs(J)*1.53),size=stones[k+4];
      // The omitted round distance is nonnegative. If even this upper
      // weight cannot win, there is no contribution to the baked pixel.
      const upper=1.3-lower/size;
      if(size>0&&Number.isFinite(upper)&&upper!==0&&upper<angular)continue;
      const dist=lower+.32*Math.hypot(I,J*1.48);
      const w=clamp(1.3-dist/size);
      if(w>angular){angular=w;grain=stones[k+5];height=.22+.57*smooth(w);}
    }
    const fines=soft(u,v,116,133,2371),coarse=soft(u,v,6,8,3431);
    const sward=.50*soft(u,v,27,46,4391)+.31*soft(u,v,77,124,6407)+.19*fines;
    const mineral=clamp(.39+.21*coarse+.12*fines+angular*(.24+.31*(grain-.46)));
    rgba[i++]=Math.round(255*mineral);
    rgba[i++]=Math.round(255*clamp(height+.15*fines));
    rgba[i++]=Math.round(255*sward);
    rgba[i++]=Math.round(255*coarse);
  }
  return rgba;
}
function registrationGranularFinishes(ordinary,source){
  // Only the full yard owns one source tile. Every material retains its own
  // pixel buffer and disposable GPU texture; window previews keep no source.
  const rgba=source?(source.registrationTile??=bakeRegistrationTile()).slice():bakeRegistrationTile();
  const atlas=new T.DataTexture(rgba,registrationTileSize,registrationTileSize,T.RGBAFormat);
  atlas.name='Visitor edge layered aggregate, loam and low grass';
  atlas.wrapS=atlas.wrapT=T.RepeatWrapping;
  atlas.minFilter=T.LinearMipmapLinearFilter;atlas.magFilter=T.LinearFilter;
  atlas.anisotropy=2;atlas.generateMipmaps=true;atlas.needsUpdate=true;
  const m=new T.MeshStandardMaterial({vertexColors:true,map:ordinary,roughness:.96,metalness:0,envMapIntensity:.22});
  m.customProgramCacheKey=()=>'registration-apron-edge-3';
  m.onBeforeCompile=shader=>{
    shader.uniforms.registrationFinishes={value:atlas};
    shader.vertexShader=shader.vertexShader.replace('#include <common>',
      '#include <common>\nattribute vec4 shoulderMaterialMix;varying vec4 registrationMix;')
      .replace('#include <begin_vertex>','#include <begin_vertex>\nregistrationMix=shoulderMaterialMix;');
    shader.fragmentShader=shader.fragmentShader.replace('#include <common>',
      '#include <common>\nuniform sampler2D registrationFinishes;varying vec4 registrationMix;')
      .replace('#include <color_fragment>',`
        // The raised apron ends at z=62.5. Finish the shoulders up to that
        // same edge, not to the rounded grade transition below the surface.
        // Linear tint compensates for the shared slab grain map.
        vec3 apron=diffuseColor.rgb*vec3(.558,.557,.527);
        #include <color_fragment>
        float setback=vMapUv.y*1.12-62.5;
        float aaw=max(.009,fwidth(setback)*.65);
        float concrete=1.-smoothstep(-aaw,aaw,setback);
        float laneContact=registrationMix.x,grass=registrationMix.y;
        vec4 g=texture2D(registrationFinishes,vMapUv*vec2(1.1,.94));
        // Rough compacted granules fade into the lower loam and existing
        // grass rather than becoming a single white road-marking stripe.
        vec3 contact=mix(vec3(.68,.64,.56),vec3(1.29,1.20,1.05),smoothstep(.37,.81,g.r));
        vec3 loam=mix(vec3(.76,.66,.53),vec3(1.05,.93,.76),g.a);
        vec3 meadow=mix(vec3(.67,.75,.57),vec3(1.12,1.21,.99),smoothstep(.18,.85,g.b));
        vec3 layered=mix(mix(loam,contact,laneContact),meadow,grass);
        diffuseColor.rgb*=mix(vec3(1.),layered,registrationMix.w);
        // Fines collect at the existing slab lip and casting joint.
        float lip=1.-smoothstep(.0,.13,registrationMix.z);
        float seam=1.-smoothstep(.0,.047+aaw,abs(setback));
        diffuseColor.rgb=mix(diffuseColor.rgb,apron,concrete)
          *(1.-.33*lip-.37*seam*.047/(.047+aaw));
      `).replace('#include <normal_fragment_maps>',`#include <normal_fragment_maps>
        float closeEnough=1.-smoothstep(5.,14.,length(vViewPosition));
        // Differentiate the grains before masking the joint: the apron
        // transition already uses screen derivatives for anti-aliasing.
        float relief=registrationMix.w*closeEnough*mix((g.g-.4)*.0032,(g.b-.5)*.0026,grass);
        vec2 dr=vec2(dFdx(relief),dFdy(relief))*(1.-concrete);
        vec3 X=dFdx(-vViewPosition),Y=dFdy(-vViewPosition);
        vec3 a=cross(Y,normal),b=cross(normal,X);
        float D=dot(X,a)*faceDirection;
        if(closeEnough>0.&&abs(D)>1e-7){
          vec3 d=sign(D)*(dr.x*a+dr.y*b);
          normal=normalize(abs(D)*normal-d);
        }
      `);
  };
  m.addEventListener('dispose',()=>atlas.dispose());
  return m;
}

function visitorFootway(api,source){
  const axis=-13.025;
  const z0=61.264,z1=69.628;
  // y = shoulder-top. Slight crown tapers out before both existing landings.
  const grade=[
    [z0,.1812,1.191,0],[61.48,.1812,1.19,0],[62.19,.1775,1.13,.0028],
    [62.64,.17,1.116,.0058],[64.23,.127,1.116,.0063],[66.02,.081,1.116,.0063],
    [67.82,.035,1.116,.0060],[68.68,.016,1.13,.0028],
    [69.20,.0149,1.201,0],[z1,.0149,1.229,0]
  ];
  const joints=[62.74,64.52,66.26,68.04];
  const profile=z=>{
    let i=1;while(i<grade.length-1&&z>grade[i][0])i++;
    const a=grade[i-1],b=grade[i],u=(z-a[0])/(b[0]-a[0]);
    return a.map((x,j)=>x+(b[j]-x)*u);
  };
  const steps=[...grade.map(row=>row[0]),...joints.flatMap(z=>[z-.0027,z+.0027])].sort((a,b)=>a-b);
  const rng=(x,z)=>{let q=(Math.imul(Math.round(x*8192),237618413)^Math.imul(Math.round(z*8192),190115983) ^ 41093201)>>>0;
    q=Math.imul(q^(q>>>16),2246822507)>>>0;return ((q^(q>>>13))>>>0)/4294967296;};
  const n=128,pixels=new Uint8Array(n*n*4);
  for(let j=0;j<n;j++)for(let i=0;i<n;i++){
    // Transverse broom marks and stone pores; no diagonal sine bands.
    const sweep=rng(-1,j/8192),fleck=rng(i/8192,j/8192);
    const v=220+19*(sweep-.5)+48*(fleck-.5)-(fleck>.955?58:0),u=(j*n+i)*4;
    pixels[u]=pixels[u+1]=pixels[u+2]=Math.round(v);pixels[u+3]=255;
  }
  // Small linear-grey aggregate; world-plan UVs keep water joints and slab
  // grain separate. It is material grain, not a projected photo or signal.
  const map=new T.DataTexture(pixels,n,n);
  map.wrapS=map.wrapT=T.RepeatWrapping;map.minFilter=T.LinearMipmapLinearFilter;
  map.magFilter=T.LinearFilter;map.anisotropy=4;map.generateMipmaps=true;map.needsUpdate=true;
  const bins=[[],[],[]],color=new T.Color();
  const surf='#b6b2a9', joint='#787568', edge='#999489', underground='#80796d';
  const vert=(x,y,z,col,mod)=>[x,y,z,col,mod];
  const triangle=(group,a,b,c)=>{bins[group].push(a,b,c);};
  const quad=(group,a,b,c,d)=>{triangle(group,a,b,c);triangle(group,a,c,d);};
  const row=(z,shade)=>{
    const [,y,w,crown]=profile(z);
    return [-w,-w+.024,-w*.64,0,w*.64,w-.024,w].map((u,i)=>
      vert(axis+u,y+(1-Math.abs(u)/w)*crown-(i===0||i===6?.003:0),z,shade,
        (i===0||i===6?.64:i===1||i===5?.89:1)*(.96+.08*rng(axis+u,z))));
  };
  for(let j=1;j<steps.length;j++){
    const z=steps[j-1],end=steps[j],inJoint=joints.some(k=>Math.abs((z+end)/2-k)<.0028);
    const a=row(z,inJoint?joint:surf),b=row(end,inJoint?joint:surf);
    for(let i=1;i<a.length;i++)quad(0,a[i-1],b[i-1],b[i],a[i]);
    for(const k of [0,6]){
      const A=a[k].slice(),B=b[k].slice();A[3]=B[3]=edge;
      const a0=vert(A[0],-.198,z,underground,1),b0=vert(B[0],-.198,end,underground,1);
      if(k===0)quad(1,A,a0,b0,B);else quad(1,A,B,b0,a0);
    }
  }
  for(const z of [z0,z1]){
    const r=row(z,edge),a=r[0],b=r.at(-1),a0=vert(a[0],-.198,z,underground,1),b0=vert(b[0],-.198,z,underground,1);
    if(z===z0)quad(2,b,b0,a0,a);else quad(2,a,a0,b0,b);
  }
  bins.forEach((data,i)=>{
    const p=[],c=[],u=[];
    for(const [x,y,z,ink,mul] of data){
      p.push(x,y,z);u.push(x/1.12,z/1.12);color.set(ink).multiplyScalar(mul);
      c.push(color.r,color.g,color.b);
    }
    const g=new T.BufferGeometry();
    g.setAttribute('position',new T.Float32BufferAttribute(p,3));
    g.setAttribute('color',new T.Float32BufferAttribute(c,3));
    g.setAttribute('uv',new T.Float32BufferAttribute(u,2));
    g.computeVertexNormals();
    g.name='Visitor approach / '+['broomed slab','finished side forms','buried slab closures'][i];
    const m=new T.MeshStandardMaterial({vertexColors:true,map,roughness:i===0?.95:.91,metalness:0,envMapIntensity:.23});
    m.name=g.name;
    api.shape(g,0,0,0,1,1,1,m);
  });
  // Soil and compacted fines meet the existing poured slab without increasing
  // its width. Earth disappears into old grade at both ends. Not a path or curb.
  const verge=[],pigment=[],tex=[],mix=[],f=[];
  function blend(a,b,t){
    const u=Math.max(0,Math.min(1,(t-a)/(b-a)));return u*u*(3-2*u);
  }
  const stretch=49,rows=[0,.08,.2,.34,.52,.72,.88,1],nw=rows.length;
  const soilShade=new T.Color('#8c805f'),sward=new T.Color('#777d54'),
    fineStone=new T.Color('#9e9885'),outerTurf=new T.Color('#776f4b'),brush=new T.Color();
  for(const s of [-1,1]){
    const zer=verge.length/3;
    for(let j=0;j<stretch;j++){
      const z=61.319+(69.577-61.319)*j/(stretch-1);
      const [,y,w]=profile(z);
      const taper=blend(61.31,62.10,z)*(1-blend(68.89,69.59,z));
      const width=Math.max(.012,taper*((s<0?1.172:.813)+.079*Math.sin((z-61.31)*1.63+s)+.036*Math.cos(z*3.14+s)));
      const slab=1-blend(62.43,63.16,z);
      const native=-.184+.186*slab, crest=Math.max(native+.003,y-.022);
      for(let i=0;i<nw;i++){
        const u=rows[i],x=axis+s*(w+.0015+u*width),
          v=blend(.05,1,u),form=taper*(1-v);
        const zwiggle=(i===0||i===nw-1||j===0||j===stretch-1?0:.027*Math.sin(j*.48+i));
        const h=native+(crest-native)*form+.008*form*v*Math.sin(z*4.2+s);
        verge.push(x,h,z+zwiggle);tex.push(x/1.12,(z+zwiggle)/1.12);
        // Fade the outer grass tips toward the drier surrounding lawn.
        const rim=blend(.69,1,u);
        brush.copy(fineStone).lerp(soilShade,blend(.035,.46,u))
          .lerp(sward,blend(.26,1,u)).lerp(outerTurf,rim)
          .multiplyScalar(1-.14*rim*(1-blend(62.5,63.55,z)))
          .multiplyScalar(.94+.09*rng(x,z)+.024*Math.cos((z+u*2)*6.25));
        pigment.push(brush.r,brush.g,brush.b);
        mix.push((1-blend(.09,.63,u))*taper,blend(.30,.92,u)*taper,u,taper*(1-blend(.62,1,u)));

        if(i&&j){
          const k=zer+j*nw+i;
          if(s>0)f.push(k-nw-1,k-1,k-nw,k-nw,k-1,k);
          else f.push(k-nw-1,k-nw,k-1,k-nw,k,k-1);
        }
      }
    }
    // Tie the visible shoulder to the actual slab outline. Both lips are
    // piecewise linear but were sampled on different z stations; a constant
    // offset alone leaves gaps or overlaps at their width changes. Fill the
    // open intervals at shoulder height, below the slab's original lip.
    const mouth=[];
    for(let j=0;j<stretch;j++){
      const i=zer+j*nw;
      mouth.push({i,x:Math.fround(verge[i*3]),y:Math.fround(verge[i*3+1]),z:Math.fround(verge[i*3+2])});
    }
    const zA=mouth[0].z,zB=mouth.at(-1).z;
    const cuts=[...new Set(mouth.map(a=>a.z).concat(steps.map(z=>Math.fround(z)).filter(z=>z>zA&&z<zB)))].sort((a,b)=>a-b);
    // A very small overlap at both lips covers float32 rounding, not a
    // navigation tolerance. The cast side wall and its visible step remain.
    const bond=.00008;
    const sample=z=>{
      let j=1;while(j<mouth.length-1&&z>mouth[j].z)j++;
      const a=mouth[j-1],b=mouth[j],t=(z-a.z)/(b.z-a.z);
      const lerp=(l,r)=>l+(r-l)*t;
      const slab=axis+s*profile(z)[2],shoulder=lerp(a.x,b.x);
      const ink=[0,1,2].map(k=>lerp(pigment[3*a.i+k],pigment[3*b.i+k]));
      const finish=[0,1,2,3].map(k=>lerp(mix[4*a.i+k],mix[4*b.i+k]));
      return {z,y:lerp(a.y,b.y),slab,shoulder,ink,finish,width:s*(shoulder-slab)};
    };
    const stitch=(q,x)=>{
      verge.push(x,q.y,q.z);pigment.push(...q.ink);tex.push(x/1.12,q.z/1.12);mix.push(...q.finish);
    };
    for(let j=1;j<cuts.length;j++){
      let a=sample(cuts[j-1]),b=sample(cuts[j]);
      if(Math.max(a.width,b.width)<=0)continue; // An original overlap is already continuous.
      if(a.width<0||b.width<0){
        const cross=sample(a.z+(b.z-a.z)*a.width/(a.width-b.width));
        if(a.width<0)a=cross;else b=cross;
      }
      const k=verge.length/3;
      stitch(a,a.slab-s*bond);stitch(a,a.shoulder+s*bond);
      stitch(b,b.slab-s*bond);stitch(b,b.shoulder+s*bond);
      if(s>0)f.push(k,k+2,k+1,k+1,k+2,k+3);else f.push(k,k+1,k+2,k+2,k+1,k+3);
    }
  }
  const bank=new T.BufferGeometry();
  for(const [key,values,n] of [['position',verge,3],['color',pigment,3],['uv',tex,2],['shoulderMaterialMix',mix,4]])
    bank.setAttribute(key,new T.Float32BufferAttribute(values,n));
  bank.setIndex(f);bank.computeVertexNormals();bank.computeBoundingSphere();
  bank.name='Registration landscape / feathered slab shoulders';
  const bankMaterial=registrationGranularFinishes(map,source);
  bankMaterial.name=bank.name;
  api.shape(bank,0,0,0,1,1,1,bankMaterial);
}

// Their two low risers (18.6 cm and 18 cm) are taller than the outdoor
// step allowance. Cast visible returns across both, instead of widening
// collision or filling the sealed registration booth / driver lanes.
function registrationApronReturns(api){
  const pos=[],uv=[],lip=.1805;
  const wedge=(x,z,dx,dz,run,half,flare,foot,outerApron=false)=>{
    const point=(depth,offset,y)=>[x+dx*depth+dz*offset,y,z+dz*depth-dx*offset];
    const row=(d,y,e)=>[point(d,-half-flare,e),point(d,-half,y),point(d,half,y),point(d,half+flare,e)];
    const slope=d=>lip+(foot-lip)*(d-.006)/(run-.006);
    const rows=[row(-.024,lip,lip),row(.006,lip,outerApron?0:foot)];
    if(outerApron){
      // Only the feathered shoulders follow the two original risers. The
      // core keeps one grade all the way from the low ground to the terrace.
      for(const [d,y] of [[1.184,0],[1.214,foot]])rows.push(row(d,slope(d),y));
    }
    rows.push(row(run,foot,foot));
    for(let k=1;k<rows.length;k++){
      const a=rows[k-1],b=rows[k];
      for(let i=0;i<3;i++)for(const [u,y,v] of [a[i],b[i+1],a[i+1],a[i],b[i],b[i+1]]){
        pos.push(u,y,v);uv.push(u*.65,v*.65);
      }
    }
  };
  // Near the ends of the frontage, outside the original central ramp.
  // The full grade starts on the same lower model terrain as its shoulders.
  wedge(-15.86,61.30,0,1,2.62,.62,.18,-.186,true);
  // The east centre line must also clear the canopy column at its lip.
  wedge(-10.37,61.30,0,1,2.62,.62,.18,-.186,true);
  // Side return stays on the registration side of the driver-lane posts.
  wedge(-7.95,60.15,1,0,.89,.46,.135,.0115);
  const geom=new T.BufferGeometry();
  geom.setAttribute('position',new T.Float32BufferAttribute(pos,3));
  geom.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
  geom.computeVertexNormals();geom.name='Registration approach / cast concrete returns';
  api.shape(geom,0,0,0,1,1,1,'cement');
}

// Already-existing registration kiosk only. Its opaque mock shell used to
// fill the whole cell; the exterior registration view now has real depth.
// No working access controls, cameras, display content or visitor records.
function registrationWindowRoom(api){
  const {box:b,cyl:c,beam:l}=api;
  const center=-12,zC=57.2,w=6.6,d=4.1,end=59.25,back=55.15;
  const sz='#62706d', bottom='#a0a6a0', lintel='#778580', finish='#b0b3a8';
  const graphite='#263135', casing='#536368', gasket='#313d3c', counters='#aaa38d';
  const depthSkin=new T.PlaneGeometry();depthSkin.name='Registration booth / daylight panes';
  // Keep a clear counter sightline straight on. At a slant use the same
  // existing Three dielectric Fresnel and day/blue-hour environment, with
  // a broader reflected sheen instead of an extra texture, shader or light.
  const glaze=new T.MeshStandardMaterial({name:'Registration booth / noninteractive glass',
    transparent:true,opacity:.16,depthWrite:false,roughness:.24,metalness:0,
    color:'#9aadb0',envMapIntensity:1.68});
  const pane=(x,y,z,a,h,ry=0)=>api.shape(depthSkin,x,y,z,a,h,1,glaze,0,ry);
  // Solid lower band and actual room boundaries on the opposite two sides.
  // The transparent face is only the existing front and driveway-side upper.
  // Thin recessed foundation lands below the existing platform top. Its
  // outer face cannot share a coplanar plane with the engaged solid apron.
  b(center,.253,zC,w-.044,.153,d-.045,bottom);
  // Solid cast plinth under the frontage, not sheet cladding painted grey.
  b(center,.8025,end-.074,w,.960,.148,'cement');
  b(center,.815,back+.074,w,.986,.148,'wall');
  // The west wall and lintel retain their original shared plane. Where
  // they overlap, let the existing lintel win the forward depth test.
  const westWall=new T.MeshStandardMaterial({color:finish,roughness:.56,metalness:0,
    envMapIntensity:.54,polygonOffset:true,polygonOffsetFactor:0,polygonOffsetUnits:16});
  b(-15.30+.074,1.6395,zC,.148,2.639,d-.25,westWall);
  b(-8.7-.074,.7915,zC,.148,.937,d-.25,'cement');
  // Keep the three original solids fixed. This panel's back face shares
  // the plinth and lintel planes; give those bands deterministic precedence.
  const rearInset=new T.MeshStandardMaterial({color:'#a8b1ab',roughness:.56,metalness:0,
    envMapIntensity:.54,polygonOffset:true,polygonOffsetFactor:0,polygonOffsetUnits:4});
  b(center,1.99,back+.077,w-2*.151,1.67,.154,rearInset);
  b(center,2.828,zC,w,.2584,d,lintel);
  b(center,.327,zC,w-.305,.018,d-.305,'#949c96');
  b(center,2.69,zC,w-.31,.042,d-.34,'#d3d3c6');

  const topY=2.711,lowY=1.135,faceZ=end+.015;
  const nodes=[-15.272,-13.646,-12.00,-10.356,-8.726];
  const paired=(a,b)=>Array.from({length:a.length-1},(_,i)=>b(a[i],a[i+1],i));
  // Real perimeter profiles with front/back seals. Avoid leaving the opaque
  // fore-and-aft crossing blocks behind a sheet erroneously named glass.
  for(const y of [lowY,topY]){
    b(center,y,faceZ,w+.048,.070,.152,sz);
    b(center,y+.020,faceZ+.080,w+.033,.022,.018,'metal');
    b(-8.695,y,zC,.151,.070,d+.051,sz);
    b(-8.626,y+.020,zC,.018,.022,d+.033,'metal');
  }
  for(const x of nodes){
    b(x,1.924,faceZ,.069,1.624,.154,sz);
    b(x,1.924,faceZ+.080,.036,1.561,.017,'#8c9793');
    for(const s of [-1,1])b(x+s*.032,1.928,faceZ+.091,.009,1.535,.009,gasket);
  }
  paired(nodes,(a,b)=>pane((a+b)/2,(lowY+topY)/2,faceZ+.019,b-a-.068,topY-lowY-.069));
  const railsZ=[55.181,56.497,57.865,59.22];
  for(const z of railsZ){
    b(-8.695,1.924,z,.151,1.624,.069,sz);
    b(-8.627,1.924,z,.017,1.556,.035,'#8c9793');
  }
  paired(railsZ,(a,b)=>pane(-8.671,(lowY+topY)/2,(a+b)/2,b-a-.068,topY-lowY-.069,Math.PI/2));
  // Sliding panel reveal in the registration bay, rendered closed.
  for(const y of [1.291,1.848])b(-11.116,y,faceZ+.025,1.303,.039,.079,casing);
  for(const x of [-11.768,-10.464])b(x,1.57,faceZ+.041,.039,.56,.074,sz);
  b(-10.532,1.572,faceZ+.094,.054,.147,.032,graphite);
  b(-10.532,1.590,faceZ+.113,.023,.086,.018,'metal');

  // Reception counter and an inner work surface, neither accessible or linked.
  b(-10.981,.723,58.64,2.596,.801,.543,'#707d7c');
  b(-10.981,.401,58.912,2.544,.129,.059,graphite);
  for(const x of [-12.25,-9.72])b(x,.724,58.643,.079,.861,.569,casing);
  b(-10.981,1.274,58.64,2.713,.092,.719,counters);
  b(-10.981,1.271,59.005,2.701,.045,.031,'#95927f');
  b(-9.974,1.148,57.941,.820,.072,1.209,counters);
  b(-9.67,.733,57.447,.118,.760,.640,casing);
  b(-12.14,.927,56.14,2.223,.107,.498,'#a09c89');
  b(-12.14,.626,56.14,2.117,.580,.451,'#8b9690');
  for(const x of [-13.16,-12.51,-11.86,-11.21]){
    b(x,1.029,55.38,.043,1.16,.052,'#87918b');
    b(x,.694,56.376,.347,.048,.026,'#4f5e5e');
  }
  b(-11.08,1.324,58.425,.334,.015,.229,graphite);
  b(-11.08,1.448,58.413,.066,.240,.057,'#5f6765');
  b(-11.08,1.599,58.40,.553,.330,.046,graphite,-.109,0,.025);
  b(-11.08,1.595,58.425,.497,.282,.018,'#495455',-.109,0,.025);
  b(-11.08,1.598,58.371,.532,.306,.010,'#1e292a',-.109,0,.025);
  // Unlabeled, unlit contents only; screen faces inward, no business data.
  b(-11.065,1.337,58.222,.402,.018,.137,'#394544',-.035);
  b(-10.89,1.326,58.755,.271,.012,.181,'#bcbcaf',0,-.09);
  b(-10.865,1.333,58.742,.255,.006,.167,'#d4d3c9',0,-.15);
  b(-10.64,1.337,58.686,.017,.010,.118,'#4f5858',0,.48);
  const chairX=-11.58,chairZ=57.55;
  c(chairX,.56975,chairZ,.042,.4105,'#576566'); // seat the stand into the underside, not through the cushion
  for(let i=0;i<5;i++){
    const q=i*Math.PI*.4,x=chairX+Math.cos(q)*.272,z=chairZ+Math.sin(q)*.272;
    l(chairX,.376,chairZ,x,.361,z,.025,graphite);
    c(x,.35,z,.05,.040,graphite,Math.PI/2);
  }
  b(chairX,.798,chairZ,.489,.076,.468,'#465550');
  b(chairX,1.055,chairZ-.191,.469,.493,.077,'#53635e',-.127);
  for(const s of [-1,1]){
    b(chairX+s*.212,.873,chairZ+.014,.041,.149,.065,graphite);
    b(chairX+s*.242,.960,chairZ+.014,.070,.038,.276,graphite);
  }
  // Real cabinet and fluorescent diffuser under an existing unused canopy;
  // no emissive patch on the glass and no new light or screen behavior.
  b(-13.89,1.949,55.42,.88,1.011,.351,'#858e85');
  b(-13.89,1.951,55.601,.843,.977,.036,'#a4ada0');
  b(-13.59,1.953,55.632,.075,.214,.034,'#606b69');
  for(const x of [-13.58,-10.66]){
    b(x,2.634,57.10,1.384,.068,.175,sz);
    b(x,2.592,57.10,1.337,.028,.131,'#e0ded0');
  }
}

// Surface refit for the existing 6.6 x 4.1 m registration cell. The original
// booth, all seven panes, occupied door, footings and roof remain untouched.
// Each thin envelope skin is over its matching *solid* substrate; it cannot
// be a new floor or walk obstacle. No repeated roof brand or live fixtures.
function registrationEnvelope(api){
  const P=new T.Color(),groups={
    metal:{xyz:[],rgb:[],uv:[],index:[]},
    stone:{xyz:[],rgb:[],uv:[],index:[]},
    joint:{xyz:[],rgb:[],uv:[],index:[]},
  };
  const front=(u,y,o)=>[u,y,60.070+o],foot=(u,y,o)=>[u,y,59.250+o];
  const west=(u,y,o)=>[-15.780-o,y,u],east=(u,y,o)=>[-8.220+o,y,-u];
  const leftStone=(u,y,o)=>[-15.300-o,y,u],reveal=(u,y,o)=>[u,y,59.342+o];
  function face(target,surface,corners,pigment){
    const q=groups[target],i=q.xyz.length/3;P.set(pigment);
    for(const [u,v,z] of corners){
      q.xyz.push(...surface(u,v,z));q.rgb.push(P.r,P.g,P.b);q.uv.push(u*.86,v*.86);
    }
    q.index.push(i,i+1,i+2,i,i+2,i+3);
  }
  function panel(target,surface,u0,u1,v0,v1,l,h,trim,pigment,bevel){
    const a=[[u0,v0,l],[u1,v0,l],[u1,v1,l],[u0,v1,l]],
      b=[[u0+trim,v0+trim,h],[u1-trim,v0+trim,h],
         [u1-trim,v1-trim,h],[u0+trim,v1-trim,h]];
    for(let i=0;i<4;i++){
      const j=(i+1)%4;face(target,surface,[a[i],a[j],b[j],b[i]],bevel);
    }
    face(target,surface,b,pigment);
  }
  function plane(target,surface,a,b,c,d,z,col){
    face(target,surface,[[a,c,z],[b,c,z],[b,d,z],[a,d,z]],col);
  }
  const tones=['#a6ada5','#adb3aa','#a9b0a6','#a1aaa0','#b2b5a9','#a7afa7','#acb2a8'];
  // Pressed metal cassette panels on the front and both old solid rim ends.
  // Their outer skin is 8.5 mm forward of the latter, still behind the sign.
  for(const [project,lo,hi,n] of [[front,-15.767,-8.233,10],
      [west,54.685,60.055,7],[east,-60.055,-54.685,7]]){
    const w=(hi-lo)/n;
    for(let i=0;i<n;i++){
      const a=lo+i*w;
      panel('metal',project,a+.0049,a+w-.0049,3.101,3.417,.002,.0085,.017,
        tones[i%tones.length],'#7c8a81');
    }
    plane('joint',project,lo+.005,hi-.005,3.073,3.096,.003,'#394844');
  }
  // Keyed lower wall panels, with recessed vertical rebates visible under
  // the actual aluminium sill. They attach to a real concrete pedestal,
  // leaving the top of the original substrate and threshold intact.
  const bays=[-15.283,-13.645,-12.002,-10.358,-8.717],stones=['#818d85','#859187','#88938a','#7d8980'];
  plane('joint',foot,-15.295,-8.706,.336,.392,.002,'#303a39');
  for(let j=0;j<4;j++){
    panel('stone',foot,bays[j]+.011,bays[j+1]-.011,.392,1.064,.001,.008,.024,
      stones[j],'#859087');
  }
  for(let j=0;j<3;j++){
    const v0=55.282+(59.071-55.282)*j/3,v1=55.282+(59.071-55.282)*(j+1)/3;
    panel('stone',leftStone,v0+.012,v1-.012,.402,1.061,.001,.008,.022,stones[j],'#859087');
  }
  // Deep-toned interior faces within the actual perimeter extrusions.
  // None of the seven glass cells is filled, shifted or narrowed.
  const fits=[-15.272,-13.646,-12.000,-10.356,-8.726];
  for(let i=0;i<fits.length;i++){
    const a=fits[i],width=i===0||i===fits.length-1?.033:.026;
    panel('joint',reveal,a-width,a+width,1.127,2.709,.001,.004,.008,'#354744','#697870');
  }
  for(const y of [1.135,2.711]){
    panel('joint',reveal,-15.272,-8.725,y-.019,y+.019,.001,.006,.008,'#53645c','#919b91');
  }
  // Small genuine steel-above-stone contact lines sit on an existing
  // concrete face; sill details are inside the original shelf projection.
  for(const x of [-15.272,-8.726]){
    const a=Math.max(-15.292,x-.038),b=Math.min(-8.706,x+.038);
    panel('joint',foot,a,b,.350,1.066,.006,.010,.010,'#4c615a','#829088');
  }

  // Skin the closed visitor door at its three existing face depths. These
  // use the same two cladding batches as the fascia and window reveals.
  const door=(u,y,o)=>[u-14.37,y,59.628+o],lite=(u,y,o)=>[u-14.37,y,59.657+o];
  const pull=(u,y,o)=>[u-13.976,y,59.732+o];
  const trim='#80918b',seal='#344644',alloy='#bdc5bb';
  for(const s of [-1,1]){
    const mid=s*.522;
    panel('metal',door,mid-.027,mid+.027,.288,2.65,.001,.008,.006,trim,seal);
    panel('joint',lite,s*.474-.016,s*.474+.016,.888,2.533,.001,.007,.005,seal,trim);
  }
  for(const y of [.905,2.515])
    panel('joint',lite,-.458,.458,y-.017,y+.017,.001,.007,.004,seal,trim);
  panel('metal',door,-.491,.491,2.541,2.65,.001,.007,.007,trim,seal);
  panel('metal',door,-.491,.491,.294,.879,.001,.005,.012,'#627371',seal);
  panel('metal',door,-.47,.47,.311,.532,.005,.007,.004,alloy,'#859291');
  for(const x of [-.442,.442])for(const y of [.334,.505])
    panel('joint',door,x-.008,x+.008,y-.008,y+.008,.007,.009,.003,seal,trim);

  // Partly lowered pleated blind on the upper pane. Each fold catches
  // light on its own normal, with tape either side and a crimped bottom rail.
  for(let i=0;i<14;i++){
    const y=2.453-i*.046;
    face('metal',lite,[[-.442,y-.043,.002],[.442,y-.043,.002],[.442,y-.013,.007],[-.442,y-.013,.007]],'#94a19b');
    face('metal',lite,[[-.442,y-.013,.007],[.442,y-.013,.007],[.442,y,.002],[-.442,y,.002]],'#bfc3ae');
  }
  for(const x of [-.333,.333])plane('joint',lite,x-.009,x+.009,1.81,2.454,.0085,'#8a8d7e');
  for(const y of [1.795,2.474])
    panel('metal',lite,-.45,.45,y-.021,y+.021,.001,.0095,.006,alloy,seal);
  // Two plain satin bands across the remaining tinted glass.
  plane('joint',lite,-.457,.457,1.489,1.582,.0015,'#98acac');
  plane('joint',lite,-.457,.457,1.454,1.471,.0015,'#849b9e');
  for(const y of [1.047,1.379]){
    panel('joint',lite,.35,.438,y-.046,y+.046,.001,.005,.008,seal,trim);
    panel('metal',lite,.355,.433,y-.041,y+.041,.005,.009,.006,alloy,trim);
    panel('metal',pull,-.022,.022,y-.024,y+.024,.001,.005,.004,alloy,trim);
  }
  panel('metal',pull,-.021,.021,1.075,1.351,.001,.005,.005,'#9aa599',trim);

  const N=128,pit=new Uint8Array(N*N*4),smooth=new Uint8Array(N*N*4);
  let k=25191;
  const rn=()=>((k=Math.imul(k,1664525)+1013904223>>>0)/4294967296);
  const brush=Array.from({length:N},()=>rn());
  for(let y=0,i=0;y<N;y++)for(let x=0;x<N;x++,i+=4){
    const value=rn(),c=Math.round(177+61*value-31*Math.pow(rn(),11));
    const h=Math.round(186+23*brush[y]+11*value);
    pit.set([c,c,c,255],i);smooth.set([h,h,h,255],i);
  }
  function makeMap(bytes,name){
    const tex=new T.DataTexture(bytes,N,N,T.RGBAFormat);
    tex.name=name;tex.wrapS=tex.wrapT=T.RepeatWrapping;
    tex.minFilter=T.LinearMipmapLinearFilter;tex.magFilter=T.LinearFilter;
    tex.generateMipmaps=true;tex.needsUpdate=true;return tex;
  }
  const metalMap=makeMap(smooth,'Registration local pressed finish');
  const stoneMap=makeMap(pit,'Registration local stone micro-pores');
  const mats={
    metal:new T.MeshStandardMaterial({vertexColors:true,color:0xffffff,roughness:.52,metalness:.34,
      roughnessMap:metalMap,bumpMap:metalMap,bumpScale:.0008,envMapIntensity:.62}),
    stone:new T.MeshStandardMaterial({vertexColors:true,color:0xffffff,roughness:.92,metalness:0,
      map:stoneMap,bumpMap:stoneMap,bumpScale:.0042,envMapIntensity:.38}),
    joint:new T.MeshStandardMaterial({vertexColors:true,color:0xffffff,roughness:.58,metalness:.22,
      envMapIntensity:.53}),
  };
  for(const [id,{xyz,rgb,uv,index}] of Object.entries(groups)){
    const g=new T.BufferGeometry();
    // "weathering" is the renderer's existing no-collider designation for
    // sub-centimetre surface treatments, not for doors or support volumes.
    g.name='Registration architectural cladding weathering / '+id;
    g.userData.registrationPickOccluder=true;
    g.setAttribute('position',new T.Float32BufferAttribute(xyz,3));
    g.setAttribute('color',new T.Float32BufferAttribute(rgb,3));
    g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));g.setIndex(index);
    g.computeVertexNormals();g.computeBoundingSphere();
    mats[id].name=g.name;
    api.shape(g,0,0,0,1,1,1,mats[id]);
  }
}

// The distant offices need a legible middle scale at the south boundary, not
// another skyline. One original offsite service building behind the existing
// tree line. No door, road, data, interaction or active site footprint here.
function southDistrictFabric(api){
  const p=[],rgb=[],index=[];
  const color=new T.Color();
  function quad(a,b,c,d,tone){
    const i=p.length/3;
    p.push(...a,...b,...c,...d);color.set(tone);
    for(let j=0;j<4;j++)rgb.push(color.r,color.g,color.b);
    index.push(i,i+1,i+2,i,i+2,i+3);
  }
  function solid(x0,x1,z0,z1,y0,y1,c){
    const col=typeof c==='string'?[c,c,c,c,c]:c;
    const a=[x0,y0,z0],b=[x1,y0,z0],c1=[x1,y0,z1],d=[x0,y0,z1];
    const A=[x0,y1,z0],B=[x1,y1,z0],C=[x1,y1,z1],D=[x0,y1,z1];
    quad(a,A,B,b,col[0]);quad(b,B,C,c1,col[1]);
    quad(c1,C,D,d,col[2]);quad(d,D,A,a,col[3]);quad(A,D,C,B,col[4]);
  }
  function roof(x0,x1,z0,z1,zR,edge,ridge,tone){
    const y=edge+.095,r=ridge+.095;
    quad([x0,y,z0],[x0,r,zR],[x1,r,zR],[x1,y,z0],tone);
    quad([x0,r,zR],[x0,y,z1],[x1,y,z1],[x1,r,zR],'#778281');
    for(const [x,rev] of [[x0,false],[x1,true]]){
      const a=[x,edge,z0],b=[x,edge,z1],c=[x,r,zR],i=p.length/3;
      p.push(...a,...b,...c);color.set('#8b9085');
      for(let j=0;j<3;j++)rgb.push(color.r,color.g,color.b);
      index.push(i,i+(rev?2:1),i+(rev?1:2));
    }
  }
  // A compact apron well outside the public fence (87.39 m) sits directly
  // on the modeled −.186 m district subgrade, rather than hovering above it.
  solid(-48.2,35.9,124,163.8,-.261,-.041,['#6b7167','#6c7166','#646d65','#6e746a','#8e9182']);
  solid(-43.1,14.5,131.5,161.6,-.052,.66,
    ['#8f9185','#7e857c','#7d827a','#858c80','#949587']);
  solid(-42.7,14.1,131.85,161.16,.62,6.62,
    ['#a6a99b','#a4aa9f','#90998d','#a1a597','#898e82']);
  roof(-43.05,14.44,131.35,161.73,142.6,6.61,7.66,'#8b9993');
  solid(-43.08,14.44,131.36,131.7,6.53,6.71,'#42575a');
  solid(-43.08,14.44,161.44,161.73,6.53,6.71,'#596967');
  // Mixed timber-free mill profile: a shaded clerestory set behind a
  // horizontal fascia and projecting steel posts; single color buffer.
  solid(-40.62,12.3,131.677,131.85,4.57,5.47,'#405a5f');
  solid(-40.62,12.3,131.633,131.68,4.49,4.59,'#657672');
  solid(-40.62,12.3,131.675,131.89,5.46,5.57,'#707d75');
  for(let i=0;i<12;i++){
    const x=-40.62+i*4.771;
    solid(x-.08,x+.08,131.58,131.77,4.55,5.5,'#84928c');
  }
  // The public side presents an occupied-scale daylight wall, not a fake
  // road terminating at loading doors in grass. Service doors are south,
  // recessed behind the south foot of the same closed structure.
  solid(-38.1,-9.15,131.75,131.91,.62,3.60,'#879085');
  const winLow=1.74,winHigh=3.48;
  for(let i=0;i<6;i++){
    const x=-37.67+i*4.65;
    solid(x,x+4.13,131.706,131.805,winLow,winHigh,'#647774');
    for(let j=0;j<4;j++){
      const u=x+.12+j*.987;
      solid(u,u+.935,131.66,131.706,winLow+.09,winHigh-.11,
        ['#667e7f','#5e7376','#607d7b','#587576'][(i+j*3)%4]);
    }
  }
  solid(-38.15,-9.06,131.54,131.83,1.674,1.783,'#7b8c87');
  solid(-38.154,-9.06,131.43,131.91,3.49,3.62,'#667c77');
  solid(-42.75,-38.43,131.59,131.91,.61,6.51,'#939789');
  solid(-8.83,-5.82,131.57,131.91,.61,6.51,'#88988f');
  for(const x of [-35.2,-27.8,-20.4,-12.4]){
    solid(x-2.18,x+2.18,161.15,161.35,.24,3.93,'#596766');
    solid(x-1.99,x+1.99,161.34,161.42,.27,3.68,'#827f71');
    for(const y of [1.18,2.14,3.10])solid(x-1.96,x+1.96,161.42,161.46,y,y+.04,'#656f69');
  }
  solid(-39.2,-8.71,161.15,163.17,3.95,4.25,'#697973');
  solid(-39.22,-8.69,163.08,163.19,3.93,4.27,'#4d615f');
  for(const x of [-39.01,-30.73,-23.33,-15.56,-8.9])
    solid(x-.095,x+.095,162.91,163.14,.02,4.13,'#536562');
  solid(14.15,33.17,136.32,153.65,-.045,.58,'#878a80');
  solid(14.25,32.93,136.55,153.37,.56,4.43,
    ['#93998c','#9aa398','#869387','#a4a595','#7f8c82']);
  solid(13.98,33.22,136.10,153.68,4.32,4.61,'#526663');
  solid(13.99,33.23,136.11,153.69,4.60,4.7,'#879289');
  solid(16.3,29.84,136.44,136.58,1.64,3.39,'#485f62');
  solid(16.30,29.84,136.396,136.45,1.58,1.67,'#798882');
  for(const x of [16.34,20.23,25.76,29.8])
    solid(x-.08,x+.08,136.36,136.5,1.62,3.44,'#687b77');
  solid(23.52,25.48,136.41,136.57,.59,3.39,'#536563');
  const g=new T.BufferGeometry();
  g.name='South district / original service plinth and building';
  g.setAttribute('position',new T.Float32BufferAttribute(p,3));
  g.setAttribute('color',new T.Float32BufferAttribute(rgb,3));
  g.setIndex(index);g.computeVertexNormals();g.computeBoundingBox();g.computeBoundingSphere();
  const m=new T.MeshStandardMaterial({vertexColors:true,roughness:.81,envMapIntensity:.43});
  m.name='South district mineral cladding';
  api.shape(g,0,0,0,1,1,1,m);
}

/** Pressed skins on the three fixed south-row box ends, and ground contact
 * at the five fixed lower boxes. Existing shells and lock gear stay rigid. */
function fixedContainerEnds(api,ends,seats){
  const p=[],ink=[],ix=[],tint=new T.Color();
  // Profiles die into the original flat perimeter band top and bottom.
  const press=[[.065,.030,.91],[.119,.054,1.02],[.187,.054,1.01],
    [.231,.031,.82],[.344,.031,.85],[.392,.061,1.04],[.534,.061,1.035],
    [.577,.031,.84],[.682,.031,.85],[.730,.061,1.043],[.865,.061,1.035],
    [.911,.031,.83],[1.001,.031,.85],[1.050,.052,1.01],[1.114,.042,.94]];
  for(const [x,y,z,color] of ends){
    tint.set(color);
    for(const side of [-1,1]){
      for(let i=1;i<press.length;i++){
        const left=press[i-1],right=press[i];
        function point([u,t,k],dy,edge){
          p.push(x+side*u,y+dy,z+(edge?.029:t));
          const gain=edge?1:k;
          ink.push(tint.r*gain,tint.g*gain,tint.b*gain);
        }
        const yStops=[[-1.132,true],[-1.067,false],[1.067,false],[1.132,true]];
        for(let j=1;j<yStops.length;j++){
          const a=p.length/3,lo=yStops[j-1],hi=yStops[j];
          point(left,...lo);point(right,...lo);point(right,...hi);point(left,...hi);
          if(side===1)ix.push(a,a+1,a+2,a,a+2,a+3);
          else ix.push(a,a+2,a+1,a,a+3,a+2);
        }
      }
    }
  }
  // Keep the original transparent-sort centre. The enlarged bound still
  // encloses the new feet; only the four vertical faces of each foot draw.
  const centre=new T.Box3().setFromArray(Float32Array.from(p)).getCenter(new T.Vector3());
  const outline=[[-.041,-.038],[-.041,.038],[.041,.038],[.041,-.038]];
  tint.set('#646860');
  for(const [x,z] of seats)for(let j=0;j<4;j++){
    const [u,v]=outline[j],[U,V]=outline[(j+1)%4],a=p.length/3;
    p.push(x+u,0,z+v,x+U,0,z+V,x+U,.056,z+V,x+u,.056,z+v);
    for(let k=0;k<4;k++)ink.push(tint.r,tint.g,tint.b);
    ix.push(a,a+1,a+2,a,a+2,a+3);
  }
  const geo=new T.BufferGeometry();
  const position=new T.Float32BufferAttribute(p,3);
  geo.setAttribute('position',position);
  geo.setAttribute('color',new T.Float32BufferAttribute(ink,3));
  geo.setIndex(ix);geo.computeVertexNormals();
  let radiusSq=0;
  const point=new T.Vector3();
  for(let i=0;i<position.count;i++)radiusSq=Math.max(radiusSq,centre.distanceToSquared(point.fromBufferAttribute(position,i)));
  geo.boundingSphere=new T.Sphere(centre,Math.sqrt(radiusSq));
  geo.name='B2 yard south row / closed pressed container ends';
  geo.userData.doorFinishOnly=true;
  const paint=new T.MeshStandardMaterial({name:geo.name,vertexColors:true,roughness:.68,
    metalness:.19,envMapIntensity:.45,transparent:true,opacity:1,depthWrite:true});
  api.shape(geo,0,0,0,1,1,1,paint);
}

/**
 * Original industrial estate, in metres. The street grid, dock spacing and
 * service aprons are fixed to the model, independent of private business data.
 * Local vehicle axes are +Z forward, +X across, +Y up.
 */
// One camphor shifted to the parking end of the raised forecourt. Its
// top surface is +.18 m, not the low verge shared by the other trunks.
// Model the flush metal face and its weathered soil, not a second support.
function parkingTreeGrate(api){
  const p=[],colors=[],c=new T.Color(),N=32;
  const face=(a,b,d,tone,gain=1)=>{
    p.push(...a,...b,...d);
    c.set(tone).multiplyScalar(gain);
    for(let n=0;n<3;n++)colors.push(c.r,c.g,c.b);
  };
  const quad=(a,b,c,d,m,v=1)=>{face(a,b,c,m,v);face(a,c,d,m,v);};
  const point=(i,r,y,square=false)=>{
    const a=(i%N)*Math.PI*2/N,u=Math.cos(a),v=Math.sin(a);
    const scale=square?r/Math.max(Math.abs(u),Math.abs(v)):r;
    return [u*scale,y,v*scale];
  };
  // The 428 mm opening clears the authored root flare (under 173 mm
  // radius at this level). Rim and bars share their outer landing.
  const ash='#626560',wear='#818179',iron='#474a46',gap='#252622';
  const along=([a,b],t)=>a.map((v,j)=>v+(b[j]-v)*t);
  const loam=j=>point(j%N,.168+.013*Math.sin(5.6*(j%N)),.184+.0016*Math.sin(3.63*(j%N)));
  const splitRim=(u,v,i)=>{
    // Narrow split across the opposed half castings.
    if(i%16===0){
      const a=along(u,.09),b=along(v,.09);
      quad(u[0],a,b,v[0],gap);quad(a,u[1],v[1],b,ash);
    }else quad(u[0],u[1],v[1],v[0],ash);
  };
  for(let i=0;i<N;i++){
    const row=(r,y,sq=false)=>[point(i,r,y,sq),point(i+1,r,y,sq)];
    const band=([a,b],[d,c],m,v)=>quad(a,b,c,d,m,v);
    const root=row(.124,.182),earth=row(.214,.182),lip=row(.219,.189),
      collar=row(.241,.189),inside=row(.246,.183),outside=row(.345,.183,true),
      frame=row(.351,.189,true),edge=row(.38,.189,true),seal=row(.387,.182,true);
    face([0,.182,0],root[1],root[0],'#251f18');
    const mulch=[loam(i),loam(i+1)];
    band(root,mulch,'#524336',.93+.16*Math.cos(i*4.2));
    band(mulch,earth,'#67503a',.96+.15*Math.sin(i*1.8));
    band(earth,lip,iron);splitRim(lip,collar,i);band(collar,inside,wear);
    band(inside,outside,gap);band(outside,frame,iron);splitRim(frame,edge,i);
    band(edge,seal,wear);band(seal,row(.397,.1815,true),'#383530');
    // Slotted, cast webs bridge the inner ring and the square perimeter.
    // Recess and two real return faces, no projected grate illustration.
    const a=along(collar,.14),b=along(collar,.86),d=along(frame,.14),e=along(frame,.86);
    quad(along(inside,.09),a,d,along(outside,.09),iron);
    quad(a,b,e,d,ash,.94+.08*Math.sin(2.33*i));
    quad(b,along(inside,.91),along(outside,.91),e,wear);
  }
  const g=new T.BufferGeometry();
  g.name='Parking camphor | grate face and surface weathering';
  g.setAttribute('position',new T.Float32BufferAttribute(p,3));
  g.setAttribute('color',new T.Float32BufferAttribute(colors,3));g.computeVertexNormals();
  api.shape(g,-23.6,0,54.35,1,1,1,new T.MeshStandardMaterial({
    vertexColors:true,roughness:.76,metalness:.27,envMapIntensity:.48,
    polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-1
  }));
}

// One existing B2 rigid-bodied truck, not the container semitrailers or
// traffic fleet. The original box, trim hulls and chassis remain physical.
function rigidTruckBodyFinish(api,x,z){
  const pos=[],rgb=[],ids=[],paint=new T.Color(),unit=new T.BoxGeometry();
  const U=unit.attributes.position;
  function quad(a,b,c,d,tone,rev=false){
    const i=pos.length/3;pos.push(...a,...b,...c,...d);
    paint.set(tone);
    for(let n=0;n<4;n++)rgb.push(paint.r,paint.g,paint.b);
    if(rev)ids.push(i,i+2,i+1,i,i+3,i+2);
    else ids.push(i,i+1,i+2,i,i+2,i+3);
  }
  function bar(u,y,v,w,h,l,tone){
    const at=pos.length/3;
    for(let i=0;i<U.count;i++)pos.push(u+U.getX(i)*w,y+U.getY(i)*h,v+U.getZ(i)*l);
    paint.set(tone);
    for(let i=0;i<U.count;i++)rgb.push(paint.r,paint.g,paint.b);
    for(const k of unit.index.array)ids.push(at+k);
  }
  // Bonded panel with shallow perimeter returns. Carry a low, folded
  // rubbed sill strip where loading would touch, not a racing stripe.
  for(const side of [-1,1]){
    const P=(y,t,d)=>[side*d,y,t];
    const o=[P(1.094,.059,1.235),P(3.880,.059,1.235),
      P(3.880,6.14,1.235),P(1.094,6.14,1.235)];
    const k=[P(1.155,.105,1.2445),P(3.827,.105,1.2445),
      P(3.827,6.088,1.2445),P(1.155,6.088,1.2445)];
    for(let i=0;i<4;i++){
      const j=(i+1)%4;quad(o[i],o[j],k[j],k[i],i===1?'#b4beb9':'#899490',side<0);
    }
    quad(...k,side>0?'#d0d5cf':'#ccd3cc',side<0);
    bar(side*1.243,1.171,3.10,.024,.112,6.012,'#85918d');
    bar(side*1.245,1.229,3.10,.018,.023,6.015,'#9ba9a3');
    bar(side*1.238,3.802,3.10,.023,.044,6.006,'#aab6b0');
  }
  // Service rear: closed sandwich doors, folded corner posts, seals and
  // locking gear. No hinge animation or extra dock/vehicle interaction.
  for(const side of [-1,1]){
    const a=side<0?-1.14:.014,b=side<0?-.014:1.14;
    const R=(u,y,t)=>[u,y,t],h0=1.128,h1=3.823,r=.032;
    const O=[R(a,h0,.045),R(b,h0,.045),R(b,h1,.045),R(a,h1,.045)];
    const I=[R(a+r,h0+r,.026),R(b-r,h0+r,.026),R(b-r,h1-r,.026),R(a+r,h1-r,.026)];
    for(let i=0;i<4;i++){
      const j=(i+1)%4;quad(O[i],O[j],I[j],I[i],i===2?'#a8b3ac':'#687570',true);
    }
    quad(...I,side<0?'#cdd4cc':'#d0d6ce',true);
    bar(side*1.165,2.452,.042,.059,2.808,.048,'#86948f');
    for(const y of [1.394,2.44,3.56])bar(side*1.028,y,.018,.245,.069,.042,'#7b8a84');
    bar(side*.293,2.477,.008,.042,2.488,.042,'#778681');
    for(const y of [1.485,3.472])bar(side*.293,y,.008,.128,.065,.052,'#929e97');
    bar(side*.407,1.482,-.008,.244,.045,.041,'#59706d');
  }
  bar(0,2.479,.036,.023,2.679,.023,'#3c4945');
  for(const y of [1.086,3.867])bar(0,y,.039,2.404,.080,.056,'#87948c');
  unit.dispose();
  const skin=new T.BufferGeometry();
  skin.name='B2 fixed box truck / pressed sides and closed cargo doors';
  skin.userData.doorFinishOnly=true;
  skin.setAttribute('position',new T.Float32BufferAttribute(pos,3));
  skin.setAttribute('color',new T.Float32BufferAttribute(rgb,3));
  skin.setIndex(ids);skin.computeVertexNormals();
  const material=new T.MeshStandardMaterial({vertexColors:true,roughness:.67,metalness:.18,envMapIntensity:.53});
  api.shape(skin,x,0,z,1,1,1,material);
}

// Main entrance divider: one contiguous visible concrete edge. The old
// rectangle and both cast ends keep their exact collision and shadow job.
function gateDividerFinish(api){
  const map=api.materialMap?.('cement');
  if(!map||!api.shape)return null;
  const p=[],rgb=[],uv=[],ix=[],ink=new T.Color(),offset=4.7;
  function ring(rad,middle,y,centerY,color,top=false){
    const row=[];
    // Match the old 20-sided end's sampling and retain the amber/black
    // side markers' flat datum right through the middle of the divider.
    for(let k=0;k<=10;k++){
      const a=Math.PI*k/10;row.push([rad*Math.cos(a),y,offset+rad*Math.sin(a)]);
    }
    for(const z of [offset-.025,0,-offset+.025])row.push([-middle,centerY,z]);
    for(let k=10;k<=20;k++){
      const a=Math.PI*k/10;row.push([rad*Math.cos(a),y,-offset+rad*Math.sin(a)]);
    }
    for(const z of [-offset+.025,0,offset-.025])row.push([middle,centerY,z]);
    const first=p.length/3;ink.set(color);
    let travelled=0,last;
    for(const [x,h,z] of top?row:[...row,row[0]]){
      p.push(x,h,z);rgb.push(ink.r,ink.g,ink.b);
      // The same metre-scale source: plan coordinates on top, perimeter
      // distance and real vertical height on the curved concrete sides.
      if(last)travelled+=Math.hypot(x-last[0],z-last[1]);
      uv.push(top?x/9+.11:travelled/9+.11,top?z/9+.21:h/9+.21);
      last=[x,z];
    }
    return [first,row.length];
  }
  const profiles=[
    [.692,.698,.002,.002,'#bbc1ba'],[.692,.698,.041,.041,'#c6cbc3'],
    [.692,.698,.173,.181,'#d4d8ce'],[.680,.697,.193,.194,'#e9e9de'],
    [.658,.696,.2065,.2085,'#f6f4e9']
  ];
  let prev;
  for(const profile of profiles){
    const [a,n]=ring(...profile);
    if(prev!==undefined)for(let i=0;i<n;i++){
      const j=i+1;ix.push(prev+i,a+i,a+j,prev+i,a+j,prev+j);
    }
    prev=a;
  }
  // Duplicate the rim vertices at the UV seam, without adding faces.
  const [plan]=ring(...profiles.at(-1),true);
  const [r,n]=ring(.641,.675,.2065,.2085,'#e8e9df',true);
  for(let i=0;i<n;i++){
    const j=(i+1)%n;ix.push(plan+i,r+i,r+j,plan+i,r+j,plan+j);
  }
  const mid=p.length/3;p.push(0,.2085,0);rgb.push(ink.r,ink.g,ink.b);uv.push(.11,.21);
  for(let i=0;i<n;i++)ix.push(r+i,mid,r+(i+1)%n);
  const g=new T.BufferGeometry();
  g.name='Gate01 pedestrian view / cast traffic island skin';
  g.userData.doorFinishOnly=true;
  g.setAttribute('position',new T.Float32BufferAttribute(p,3));
  g.setAttribute('color',new T.Float32BufferAttribute(rgb,3));
  g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
  g.setIndex(ix);g.computeVertexNormals();
  const m=new T.MeshStandardMaterial({map,vertexColors:true,roughness:.77,metalness:.01,
    envMapIntensity:.43,transparent:true,opacity:1,depthWrite:true});
  api.shape(g,0,0,59.3,1,1,1,m);
  return new T.MeshStandardMaterial({colorWrite:false,depthWrite:false});
}

export function buildYard(api,halls,previewBounds=null,finishSource=null){
  const {box,cyl,beam,sign,shade}=api;
  const PI=Math.PI, tau=PI*2, half=PI/2;
  const cream='#eaeae1', white='#f4f3ec', paint='#c8c4ae', gold='#d7a33c';
  const black='#20272e', rubber='#1c2227', iron='#485961', steel='#768992';
  const zinc='#a5b1b6', dark='#253844', red='#bf4534', orange='#e18c36', blue='#345975';
  // Stable variation when a scene is re-opened. No request-dependent random seed.
  let seed=51715;
  const rnd=()=>((seed=Math.imul(1664525,seed)+1013904223>>>0)/4294967296);
  const pick=a=>a[Math.floor(rnd()*a.length)];
  // Leave the old height/probe surface unaltered, but use a true ink face
  // for road and apron graphics. The original boxes sat 9.5 mm above
  // asphalt (21 mm above concrete) and cast conspicuous thick edge shadows.
  const inkSupport=new T.MeshBasicMaterial({colorWrite:false,depthWrite:false});
  const inkFace=new T.PlaneGeometry();
  inkFace.name='Yard • pavement ink';
  inkFace.userData.doorFinishOnly=true; // render decoration, never a second floor
  const map=(()=>{
    const n=128,rgba=new Uint8Array(n*n*4),grid=new Float32Array(16*16);let key=0x619a;
    const next=()=>((key=Math.imul(key,1664525)+1013904223>>>0)/4294967296);
    for(let i=0;i<grid.length;i++)grid[i]=next();
    const smooth=t=>t*t*(3-2*t),lerp=(a,b,t)=>a+(b-a)*t;
    for(let z=0;z<n;z++)for(let x=0;x<n;x++){
      const u=x/8,v=z/8,i=u|0,j=v|0,p=smooth(u-i),q=smooth(v-j);
      const a=j*16,b=((j+1)%16)*16,k=(i+1)%16;
      const patches=lerp(lerp(grid[a+i],grid[a+k],p),lerp(grid[b+i],grid[b+k],p),q);
      // Expose a few aggregate pinholes in wheel track zones, without
      // interrupting a stripe or turning markings into diagonal noise.
      const g=next(),worn=g<.19*patches&&next()<.49;
      const v8=Math.round(242+9*(g-.5)-13*patches-(worn?29:0));
      const index=(z*n+x)*4;
      rgba[index]=rgba[index+1]=rgba[index+2]=v8;
      rgba[index+3]=worn?225:255;
    }
    const tex=new T.DataTexture(rgba,n,n);
    tex.wrapS=tex.wrapT=T.RepeatWrapping;tex.colorSpace=T.SRGBColorSpace;
    tex.minFilter=T.LinearMipmapLinearFilter;tex.magFilter=T.LinearFilter;
    tex.anisotropy=4;tex.generateMipmaps=true;tex.needsUpdate=true;
    return tex;
  })();
  const inks=new Map();
  function inkMaterial(c){
    if(!inks.has(c)){
      const m=new T.MeshStandardMaterial({color:c,map,roughness:.90,metalness:0,
        envMapIntensity:.42,transparent:true,depthWrite:true,
        polygonOffset:true,polygonOffsetFactor:-.15,polygonOffsetUnits:-1});
      m.onBeforeCompile=shader=>{
        shader.vertexShader=shader.vertexShader.replace('#include <uv_vertex>',`
          #include <uv_vertex>
          #ifdef USE_INSTANCING
            vMapUv=(instanceMatrix*vec4(position,1.)).xz/1.46;
          #endif
        `);
      };
      m.customProgramCacheKey=()=>'yard-grade-ink-v1';
      inks.set(c,m);
    }
    return inks.get(c);
  }
  function foot(x,z,w,d,c,a=0,datum=0){
    // Ink on the authored 11.5 mm asphalt grade must not lift a pedestrian above its visible face.
    const flush=datum===.0115&&(typeof c==='string'||c===inkSupport);
    box(x,flush?datum+.0006:.028,z,w,flush?.0012:.014,d,typeof c==='string'?inkSupport:c,0,a);
    if(typeof c!=='string')return;
    api.shape(inkFace,x,datum+.0012,z,w,d,1,inkMaterial(c),-half,0,a);
  }
  const asphalt=roadSurface();
  const road=(x,z,w,d)=>box(x,-.025,z,w,.073,d,asphalt);
  const strip=(x,z,w,d,h,m)=>box(x,h/2,z,w,h,d,m);
  function frame(x,z,a=0){
    const s=Math.sin(a), c=Math.cos(a), X=(u,v)=>x+c*u+s*v, Z=(u,v)=>z-s*u+c*v;
    const B=(u,y,v,w,h,d,m,rz=0)=>box(X(u,v),y,Z(u,v),w,h,d,m,0,a,rz);
    const V=(u,y,v,r,h,m)=>cyl(X(u,v),y,Z(u,v),r,h,m);
    const P=(u,y,v,U,Y,W,r,m)=>beam(X(u,v),y,Z(u,v),X(U,W),Y,Z(U,W),r,m);
    const F=(u,v,w,d,m,turn=0,datum=.0115)=>foot(X(u,v),Z(u,v),w,d,m,a+turn,datum);
    const S=(u,y,v,w,h,t,bg,fg=white)=>sign(X(u,v),y,Z(u,v),w,h,t,bg,fg,a);
    return {B,V,P,F,S};
  }

  // Three horizontal streets, two side returns and the gate avenue.
  road(0,-52,176,8);
  road(0,-4.5,176,9);
  road(0,48,176,9);
  for(const k of [-84,84]){
    road(k,-28.5,8,39);
    road(k,21.75,8,43.5);
  }
  road(0,21.75,11,43.5);
  road(0,62,15,19);
  road(0,78,720,13);
  yardWeathering(api,halls);
  // The yard slab finishes 20 cm above the outer grass. Continue its
  // subgrade under the road and close the gap below the entrance throat.
  box(0,-.136,78,720,.244,13.46,'#797973');
  box(0,-.139,67,15.56,.25,9,'cement');
  for(const side of [-1,1]){
    box(side*184,.044,71.37,350,.255,.26,'cement');
    box(side*184,-.101,70.41,350,.23,1.66,'cement');
  }
  // Set the curved fillet to the original lane asphalt, exactly flush at
  // both joins. The curbs and the graded shoulders are Blender parts.
  addGateReturns(T,api.shape,asphalt);
  // Catch basins sit in the gutter, outside the white lane stripe.
  function inlet(x,z,angle){
    const {B}=frame(x,z,angle);
    B(0,.017,0,.51,.026,.89,'#5c625f');
    B(0,.03,0,.42,.014,.78,'#292d2b');
    for(let i=-3;i<=3;i++)B(0,.039,i*.102,.42,.014,.035,'#666864');
  }
  for(const side of [-1,1]){
    for(const x of [31.7,64.25]){
      inlet(x*side,-9,half);inlet(x*side,43.5,half);
    }
    for(const z of [-36,17.8])inlet(88*side,z,0);
    inlet(5.51*side,34.4,0);
    for(const [x,z] of [[side*84,-16.3],[side*47,48.21],[side*26,-4.98]]){
      cyl(x,.019,z,.435,.024,'#383f42',0,0,0,.435,16);
      cyl(x,.031,z,.385,.011,'#545552',0,0,0,.385,16);
      for(const dx of [-.21,.21])box(x+dx,.038,z,.039,.008,.108,black);
    }
  }
  // Paint on the carriageway is cut at junctions and crossing points.
  function lane(x,z,a,length,width,divided=false){
    const {F:ordinaryMark,B}=frame(x,z,a);
    // Only the divided public road uses these flush edge/median/dash
    // supports; intersecting yard streets and their markings are unchanged.
    const c=Math.cos(a),sn=Math.sin(a);
    const F=divided?(u,v,w,d,color)=>{
      B(u,.0121,v,w,.0012,d,inkSupport);
      api.shape(inkFace,x+c*u+sn*v,.0127,z-sn*u+c*v,w,d,1,inkMaterial(color),-half,0,a);
    }:ordinaryMark;
    for(const side of [-1,1]){
      F(side*(width/2-.32),0,.12,length,paint);
      if(divided)F(.17*side,0,.11,length,gold);
    }
    const segments=Math.max(1,Math.floor(length/6));
    for(let i=0;i<segments;i++){
      const offset=(i+.5)*length/segments-length*.5;
      if(!divided)F(0,offset,.135,3.1,gold);
      else for(const s of [-1,1])F(s*width/4,offset,.12,3.15,cream);
    }
  }
  // A tapered neck joins the original .22 m stem and head.
  // Retain the old footprint limits without painting overlapping faces.
  const arrowSide=[[.11,-1.63],[.11,.58],[.20573424,.74],
    [.58615156,.15935953],
    [.78272028,.28814515],[.14047250,1.26842401],[.14272028,1.27185485],
    [.13484376,1.27701530],[.05384844,1.40064047]];
  const arrowOutline=[...arrowSide,[0,1.36536067],
    ...arrowSide.slice().reverse().map(([x,z])=>[-x,z])];
  const arrowInk=new T.ShapeGeometry(new T.Shape(
    arrowOutline.map(([x,z])=>new T.Vector2(x,-z))));
  arrowInk.name='Yard • pavement arrow ink';
  arrowInk.userData.doorFinishOnly=true;
  function arrow(x,z,a){
    const {F}=frame(x,z,a);
    F(0,-.48,.22,2.3,inkSupport);
    for(const side of [-1,1])F(side*.32,.78,.235,1.33,inkSupport,-side*.58);
    api.shape(arrowInk,x,.0127,z,1,1,1,inkMaterial(paint),-half,0,a);
  }
  // Keep each zebra stripe's original footprint, but seat the invisible
  // walking support flush with its visible paint and the asphalt below.
  const crossingSupport=new T.MeshBasicMaterial({colorWrite:false,depthWrite:false});
  const crossingFace=new T.PlaneGeometry();
  const crossingPaint=(()=>{
    const n=128,pixels=new Uint8Array(n*n*4);let key=18614;
    const grain=()=>((key=Math.imul(key,1664525)+1013904223>>>0)/4294967296);
    for(let i=0;i<n*n;i++){
      const v=248+8*(grain()-.5)-(grain()<.026?29:0);
      pixels[i*4]=pixels[i*4+1]=pixels[i*4+2]=Math.round(v);pixels[i*4+3]=255;
    }
    const map=new T.DataTexture(pixels,n,n);
    map.wrapS=map.wrapT=T.RepeatWrapping;map.colorSpace=T.SRGBColorSpace;
    map.minFilter=T.LinearMipmapLinearFilter;map.magFilter=T.LinearFilter;
    map.anisotropy=4;map.generateMipmaps=true;map.needsUpdate=true;
    // The visible face neither casts a raised edge shadow nor enters the
    // outdoor support bake. Ordinary sun and blue-hour fill still shade it.
    const mat=new T.MeshStandardMaterial({map,color:cream,roughness:.88,metalness:0,
      envMapIntensity:.43,transparent:true,opacity:1,depthWrite:true,
      polygonOffset:true,polygonOffsetFactor:-.15,polygonOffsetUnits:-1});
    mat.onBeforeCompile=shader=>{
      shader.vertexShader=shader.vertexShader.replace('#include <uv_vertex>',`
        #include <uv_vertex>
        #ifdef USE_INSTANCING
          vMapUv=(instanceMatrix*vec4(position,1.)).xz/.82;
        #endif`);
    };
    mat.customProgramCacheKey=()=>'yard-existing-crossing-ink-v1';
    return mat;
  })();
  function cross(x,z,a,w){
    const {B}=frame(x,z,a),c=Math.cos(a),s=Math.sin(a);
    const n=Math.floor(w/.7);
    for(let i=0;i<n;i++){
      const u=(i-(n-1)/2)*.7;
      B(u,.0121,0,.37,.0012,2.42,crossingSupport);
      // The existing asphalt top is .0115 m; the ink stays above it by
      // 1.2 mm, with no footprint, orientation or visibility-range change.
      api.shape(crossingFace,x+c*u,.0127,z-s*u,.37,2.42,1,crossingPaint,-half,0,a);
    }
  }
  lane(0,-52,half,159.5,8);
  for(const s of [-1,1]){
    for(const [z,w] of [[-4.5,9],[48,9]]){
      lane(s*47,z,half,65.7,w);
      cross(s*10.8,z,half,w-1);
      for(const k of [-1,1])arrow(s*21,z+2*k,k*half);
    }
    lane(s*84,-28.5,0,38.9,8);
    lane(s*84,21,0,41.8,8);
    arrow(s*84-2,8,0);
    arrow(s*84+2,33,PI);
    lane(s*184,78,half,351,13,true);
  }
  // The far curb has no branch across the gate opening. Leave the north and median breaks.
  api.shape(inkFace,0,.0127,84.18,.12,17,1,inkMaterial(paint),-half,0,half);
  lane(0,21.65,0,33.2,11);
  cross(0,2.4,0,10.5);
  cross(0,41,0,10.5);
  // Complete the existing crossing geometry behind the intersection.
  // Scenario only: this is not a certified pedestrian/egress route.
  junctionFootLinks(api);
  arrow(2.6,12,PI);
  arrow(-2.6,31,0);
  for(const s of [-1,1]){
    foot(s*7.15,61.5,.15,17.8,cream,0,.0115);
    foot(s*3.65,s<0?60.55:65,5.6,.25,paint,0,.0115);
  }
  // Keep the joints below the paint. Break the foot route before the
  // occupied loading bays rather than leading staff through parked trucks.
  function walkway(x,z,w,d){
    box(x,.026,z,w,.012,d,'walk');
    const edging=(u,v,a,b)=>box(u,.033,v,a,.009,b,paint);
    for(const s of [-1,1]){
      if(w>d)edging(x,z+s*(d/2+.05),w,.08);
      else edging(x+s*(w/2+.05),z,.08,d);
    }
  }
  for(const k of [-1,1]){
    for(let i=0;i<12;i++){
      const x=k*(8.2+i*6);
      box(x,.006,-12.92,.032,.009,7.65,'#858681');
      box(x,.006,38.36,.032,.009,9.72,'#858681');
    }
    walkway(k*42.8,-10.32,66.8,1.35);
    walkway(k*10.8,-9.32,1.55,.63);
    walkway(k*10.8,40.47,1.55,6.06);
  }
  walkway(-36.895,36.75,53.77,1.4);
  walkway(13.53,36.75,7.01,1.4);
  // Short spur by the existing inspection point.
  walkway(-15.5,34.78,1.62,2.49);
  const {island,finish:finishVerge}=buildVerge(api);
  for(const k of [-1,1]){
    island(k*91.1,0,4.5,116);
    if(k<0)island(-57.71,59.85,61.23,2.53); // clear of the gatehouse plinth
    else island(52.55,59.85,71.55,2.53);
    island(k*52.55,-59.6,71.55,3.65);
    island(k*28.5,-31,5,26.5,k===1);
    island(k*8.6,20.8,3.5,28);
    for(const x of [19,33,48,61])island(x*k,3,7.5,2.86);
  }
  island(0,-59.6,31.7,3.65);
  finishVerge();
  // Render-only prefilter. These independent detail meshes have their own
  // RNG; their padded bounds include the blade tips, not just the roots.
  if(!previewBounds||previewBounds(25,32,-45,-17))medianUnderstorey(api);
  if(!previewBounds||previewBounds(6,11,8,34))b2WestGroundcover(api);
  // Short paths connect each staff entrance with its closest crossing.
  for(const {x,z,w,d,code} of halls){
    const bays=code==='B1'?6:code==='B2'?7:5;
    const u=x-w/2+w/(2*bays),v=z+d/2;
    const target=code[0]==='A'?-11.0:36.05;
    walkway(u,(target+v+2.5)/2,1.65,target-v-2.5);
    for(const side of [-1,1]){
      const px=u+side*1.12;
      cyl(px,.486,v+2.79,.084,.972,gold);
      cyl(px,.066,v+2.79,.142,.132,iron);
      for(const y of [.49,.78])cyl(px,y,v+2.79,.088,.085,black);
      shade(px,v+2.79,.73,.65,.67,.041);
    }
    // Short precast splash channels terminate each downpipe.
    for(let i=0;i<=bays;i++)if(i%3===0||i===bays){
      const q=x-w/2+i*w/bays+(i===bays?-.37:.37);
      box(q,.028,v+.69,.46,.055,.88,'#97978f');
      for(const side of [-1,1])box(q+side*.207,.082,v+.69,.047,.071,.88,'cement');
      box(q,.061,v+1.03,.36,.019,.17,'grill');
    }
  }

  // Independent posts, tubular rails and a low precast footing.
  function fence(x,z,angle,length){
    const {B,V}=frame(x,z,angle);
    const count=Math.round(length/3.75), step=length/count;
    B(0,.18,0,length,.36,.3,'cement');
    for(const y of [.55,1.06,1.82])B(0,y,0,length,.055,.06,iron);
    for(let i=0;i<=count;i++){
      const q=i*step-length*.5;
      B(q,1,0,.14,2,.14,dark);
      if(i%4===0){
        B(q,1,0,.37,2,.42,'cement');
        B(q,2.03,0,.46,.082,.5,zinc);
      }
      if(i<count)for(let n=1;n<5;n++)V(q+n*step/5,1.08,0,.021,1.48,steel);
    }
  }
  for(const side of [-1,1]){
    fence(93.75*side,0,half,123.2);
    fence(60.25*side,61.6,0,67);
  }
  fence(0,-61.6,0,187.4);
  function lamp(x,z,s,rot=0,roof=null,baseY=0){
    const {B,P,V}=frame(x,z,rot);
    if(roof===null){
      B(0,.23+baseY*.5,0,.47,.46-baseY,.47,'cement');
      V(0,.6,0,.16,.54,iron);
      cyl(x,4,z,.095,7.03,steel,0,0,0,.056,8);
    }else{
      // This frontage light overlaps the sealed visitors booth in plan.
      // Terminate the shaft at its actual roof (not inside the window room).
      // Roof curb, flashing and braced saddle sit above any walk surface.
      const curbTop=roof+.17,braceTop=roof+.87,poleEnd=7.515;
      const tubeFoot=.095-(roof-.485)*(.095-.056)/7.03;
      B(0,roof+.009,0,.85,.026,.69,'#707d7b');
      B(0,roof+.087,0,.73,.147,.58,'#48575a');
      B(0,curbTop-.011,0,.79,.038,.63,'#778584');
      V(0,curbTop+.067,0,.143,.145,iron);
      V(0,braceTop,0,.105,.082,'#637174');
      cyl(x,(roof+poleEnd)/2,z,tubeFoot,poleEnd-roof,steel,0,0,0,.056,8);
      for(const v of [-1,1]){
        B(0,curbTop+.026,v*.249,.186,.039,.095,'#5f6d6d');
        P(0,curbTop+.042,v*.247,0,braceTop,0,.034,iron);
        for(const u of [-1,1])V(u*.056,curbTop+.059,v*.249,.017,.020,'#9ca4a0');
      }
    }
    P(0,7.36,0,.5*s,7.84,0,.057,iron);
    P(.5*s,7.84,0,1.52*s,8,0,.05,iron);
    B(1.74*s,8,0,.8,.13,.35,dark);
    B(1.74*s,7.921,0,.69,.034,.285,'lamp');
    if(roof===null)shade(x,z,.98,.98,.48,.04);
  }
  for(const s of [-1,1]){
    for(const z of [-47,-23,2,29,48])lamp(s*88.6,z,-s);
    for(const x of [14,39,67]){
      lamp(s*x,-57.3,-1,half);
      lamp(s*x,58.95,1,half,s<0&&x===14?3.581:null);
      lamp(s*x,.72,1,half);
    }
    lamp(s*8.65,38,-s);
  }
  // Main gate. The inbound lane is open, the outgoing barrier is down.
  // Architecture only; the booths, access lanes and gate states stay below.
  addGateCanopy(T,api.shape);
  for(const side of [-1,1])shade(side*9.765,60.65,1.30,1.12,.59,.024);
  const divide=gateDividerFinish(api);
  strip(0,59.3,1.4,9.4,.21,divide??'cement');
  for(const z of [54.6,64])cyl(0,.104,z,.694,.206,divide??'cement',0,0,0,.694,20);
  strip(-17.1,57.6,18.3,7.4,.18,'cement');
  // Include the full slab and feathered shoulders. The physical yard always
  // builds both; an exterior preview need not generate unseen surface maps.
  if(!previewBounds||previewBounds(-17,-9,60,71))visitorFootway(api,finishSource);
  registrationApronReturns(api);
  const ivory='#d5d3bf',ink='#202e32',coping='#596462';
  registrationWindowRoom(api);
  box(-12,1.097,59.383,6.9,.061,.37,'metal');
  box(-12,3.014,57.37,7.43,.114,5.35,ink);
  box(-12,3.246,57.37,7.56,.362,5.4,coping);
  box(-12,3.472,57.37,7.62,.094,5.47,ivory);
  box(-12,3.52,57.37,6.93,.122,4.68,'roof');
  // Recessed door, sash frames and the small condenser above the canopy.
  box(-14.37,1.464,59.412,1.28,2.57,.334,iron);
  box(-14.37,1.469,59.596,1.11,2.39,.064,ink);
  box(-14.37,1.71,59.637,.985,1.652,.04,'glass');
  box(-13.976,1.213,59.693,.046,.413,.078,'metal');
  box(-14.37,.13,59.82,1.52,.224,.77,'cement');
  box(-10.1,3.914,56.51,1.406,.664,.613,'wall');
  box(-10.1,3.928,56.824,1.242,.525,.034,'grill');
  for(const s of [-1,1])box(-10.1+s*.51,3.601,56.51,.084,.132,.82,iron);
  sign(-11.25,3.254,60.085,2.35,.273,'来访登记   VISITORS',coping,white);
  registrationEnvelope(api);
  shade(-12,57.2,8.4,5.8,.68,.192);
  // A coping, recessed plinth and open metal fins carry the site name.
  // Separate the small visitor plaque from the gate number and lane signs.
  box(-21,.873,59.8,11.45,1.39,.53,'cement');
  box(-21,1.606,59.8,11.56,.081,.65,coping);
  box(-21,.91,60.11,5.41,.72,.12,ink);
  sign(-21,.91,60.18,5.05,.55,'职业健康管理示范厂区',ink,ivory);
  box(17.22,.181,61.48,19,.362,.79,ink);
  box(14.24,1.185,61.48,12.97,1.75,.57,'cement');
  box(14.24,2.097,61.48,13.063,.09,.72,coping);
  box(23.698,2.033,61.48,6.04,.108,.39,ink);
  for(let j=0;j<27;j++)box(20.79+.224*j,1.14,61.48,.104,1.732,.36,coping,0,.36);
  box(14.246,1.254,61.8,12.002,1.245,.124,ivory);
  box(9.11,1.254,61.878,1.72,1.239,.071,ink);
  sign(9.11,1.253,61.925,1.246,1.13,'01',ink,ivory);
  sign(15.09,1.271,61.871,8.36,.969,'精 密 制 造 产 业 园',ivory,ink);
  shade(17.22,61.48,23.5,2.85,.74,.029);
  // Same fixed gate positions, access states and lower silhouettes. Only
  // non-structural thin surface covers are excluded from collision, using
  // the existing exterior cladding designation; all old solid bodies stay.
  const gateFinish=new T.BoxGeometry();
  gateFinish.name='Gate lane equipment surface weathering';
  const trim=(x,y,z,w,h,t,m,turn=0)=>api.shape(gateFinish,x,y,z,w,h,t,m,0,0,turn);
  for(const s of [-1,1]){
    const z=s<0?62.35:56.6,x=s*.43;
    box(x,.753,z,.419,1.175,.41,'#a8854b');
    box(x,.267,z,.459,.142,.448,iron);
    box(x,1.32,z,.431,.349,.429,'#51626a');
    box(x,.785,z+.209,.323,.634,.022,'#bfa26a');
    box(x,1.336,z+.223,.214,.073,.018,ink);
    box(x,1.336,z+.236,.138,.04,.014,s<0?'#ab402c':'#54946f');
    cyl(s*.654,1.35,z,.13,.06,steel,0,0,half,.13,16);
    // An existing closed access face recessed within the main enclosure.
    // The flat seams, shaft cover and mounting hardware are not controls.
    for(const f of [-1,1]){
      const zFace=z+f*(f>0?.221:.2062);
      const inset=f>0?.301:.328;
      for(const dx of [-1,1]){
        trim(x+dx*inset*.5,.785,zFace,.008,.618,.0026,'#6b5c42');
        trim(x+dx*.16,.349,z+f*.211,.043,.030,.021,'#65757a');
      }
      trim(x,.479,zFace,inset,.009,.0026,'#6b5c42');
      trim(x,1.091,zFace,inset,.008,.0026,'#76684b');
      trim(x-.098,.827,zFace,.028,.071,.003,'#465358');
      trim(x-.098,.848,zFace+f*.003,.011,.018,.0022,'#232e33');
      trim(x,1.451,z+f*.215,.386,.013,.003,'#768380');
    }
    // These are the original twelve collision elements and original fixed
    // raised/lowered angles, not a new actuator or behavioral gate rule.
    const alpha=s<0?0:1.22,armTilt=s*alpha;
    for(let i=0;i<12;i++){
      const p=(i+.5)*.49,ax=s*(.64+p*Math.cos(alpha)),ay=1.35+p*Math.sin(alpha);
      box(ax,ay,z,.49,.15,.12,'#e4e0d4',0,0,armTilt);
      // Painted panels on both faces, each inside the existing 490 mm
      // section. A fine off-white edge reads as an extruded member rather
      // than changing the size, silhouette or red/white traffic meaning.
      for(const f of [-1,1]){
        const zz=z+f*.0608;
        trim(ax,ay,zz,.479,.111,.0016,i%2?'#b44738':'#eeebe2',armTilt);
        const lower=-.067;
        trim(ax-lower*Math.sin(armTilt),ay+lower*Math.cos(armTilt),zz,
          .486,.010,.0015,'#b4b6ac',armTilt);
      }
    }
    // Physically thin signed plate. The two retainer bars land on the
    // actual old post; its entire ground-reaching clearance is unchanged.
    const sx=s*7.75,sy=3.416;
    cyl(sx,1.906,62,.065,3.812,steel);
    cyl(sx,.265,62,.144,.53,iron);
    for(const y of [sy-.153,sy+.153]){
      cyl(sx,y,62,.075,.047,'#82908e',0,0,0,.075,12);
      box(sx,y,62.061,.689,.047,.057,'#697976');
      for(const dx of [-.299,.299])box(sx+dx,y,62.034,.024,.024,.011,'#a8b1ab');
    }
    box(sx,sy,62.086,1.148,.563,.022,'#9da9a3');
    box(sx,sy,62.101,1.110,.525,.008,'#28534d');
    sign(sx,sy,62.106,.977,.435,s<0?'出口':'入口','#28534d',white);
    for(const dx of [-.559,.559])box(sx+dx,sy,62.086,.009,.542,.025,'#788783');
    for(let i=0;i<4;i++){
      const p=54.2+i*2.7;
      cyl(s*6.85,.42,p,.086,.84,orange);
      cyl(s*6.85,.61,p,.09,.12,cream);
    }
  }
  cyl(0,1.657,57,.064,3.05,steel);
  // A shallow face plate sits on two rear clips tied to the existing post.
  for(const y of [2.879,3.147])box(0,y,57.087,.54,.044,.073,'#697976');
  cyl(0,3.013,57.119,.456,.022,'#a93e2d',half,0,0,.456,32);
  cyl(0,3.013,57.126,.362,.023,white,half,0,0,.362,32);
  sign(0,3.013,57.143,.482,.485,'10',white,ink);
  for(const s of [-1,1]){
    for(let j=0;j<13;j++)box(s*.703,.124,54.965+.723*j,.018,.17,.72,j%2?ink:'#c9983c');
    shade(s*.34,59.3,1.95,13.7,.42,.034);
  }

  const tyre=(x,y,z,r,w,side,hub)=>{
    cyl(x,y,z,r,w,rubber,0,0,half,r,14);
    cyl(x+side*w*.51,y,z,r*.647,.028,iron,0,0,half);
    cyl(x+side*(w*.51+.016),y,z,r*.552,.02,hub,0,0,half);
    cyl(x+side*(w*.51+.024),y,z,r*.281,.034,iron,0,0,half);
    if(r>.4){
      for(let n=0;n<8;n++){
        const angle=PI*n/4;
        cyl(x+side*(w*.51+.025),y+.205*Math.sin(angle),z+.205*Math.cos(angle),.036,.013,rubber,0,0,half,.036,8);
      }
      cyl(x+side*(w*.51+.042),y,z,.097,.028,steel,0,0,half);
    }
  };
  // Coachwork follows horizontal sections instead of stacked cubes. These
  // five reusable meshes are instanced, like the existing steelwork.
  function loft(sections){
    const pos=[],idx=[],uv=[],n=12;
    for(const [y,w,rear,front,r] of sections){
      const ring=[[r-w,front],[w-r,front],[w-r*.28,front-r*.28],[w,front-r],
        [w,rear+r],[w-r*.28,rear+r*.28],[w-r,rear],[r-w,rear],
        [r*.28-w,rear+r*.28],[-w,rear+r],[-w,front-r],[r*.28-w,front-r*.28]];
      for(const [x,z] of ring){pos.push(x,y,z);uv.push(x*.5+.5,(z+2.3)/4.6);}
    }
    const top=n*(sections.length-1);
    for(let offset=0;offset<top;offset+=n)for(let i=0;i<n;i++){
      const a=offset+i,b=offset+(i+1)%n;
      idx.push(a,b,b+n,a,b+n,a+n);
    }
    for(let i=1;i<n-1;i++)idx.push(0,i+1,i,top,top+i,top+i+1);
    const g=new T.BufferGeometry();
    g.setAttribute('position',new T.Float32BufferAttribute(pos,3));
    g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
    g.setIndex(idx);g.computeVertexNormals();return g;
  }
  const body=loft([[.296,.762,-2.03,2.03,.23],[.357,.85,-2.145,2.148,.23],
    [.475,.905,-2.183,2.181,.25],[.722,.923,-2.176,2.142,.269],
    [.824,.918,-2.128,2.059,.3],[.916,.883,-2.04,1.855,.324],
    [.98,.84,-1.81,1.17,.311]]);
  const glazing=[false,true].map(suv=>loft([[.922,.855,suv?-2.012:-1.773,1.187,.248],
    [1.018,.819,suv?-1.961:-1.659,1.105,.201],
    [suv?1.526:1.361,.71,suv?-1.724:-1.185,.526,.188],
    [suv?1.58:1.418,.681,suv?-1.664:-1.105,.465,.198]]));
  const roofs=[false,true].map(suv=>{
    const h=suv?1.58:1.418,r=suv?-1.715:-1.144;
    return loft([[h-.047,.71,r,.54,.185],[h+.012,.704,r+.039,.507,.198],
      [h+.062,.637,r+.142,.405,.211],[h+.101,.444,r+.335,.251,.185]]);
  });
  const smokedGlass=new T.MeshStandardMaterial({color:'#314753',metalness:.36,roughness:.27,envMapIntensity:.58});
  function car(x,z,color,direction=1,suv=false){
    const u=direction, angle=u===1?0:PI, model=Number(suv), top=suv?1.563:1.39;
    const B=(dx,y,dz,w,h,d,m,rx=0)=>box(x+dx,y,z+u*dz,w,h,d,m,rx*u);
    const panel=(geo,mat)=>api.shape(geo,x,.004,z,1,1,1,mat,0,angle);
    shade(x,z,2.91,5.76,.87,.04);
    // Original compact-class variant only. Keep the existing wheel AO,
    // stall positions, palette, bumper-stops and all SUV instances.
    if(!suv){
      addParkedHatch(T,api.shape,x,z,angle,color);
      for(const s of [-1,1])for(const v of [-1.33,1.33])
        shade(x+s*.865,z+v,.644,1.03,.82,.039);
      return;
    }
    B(0,.324,0,1.663,.197,3.91,black);
    panel(body,color);panel(glazing[model],smokedGlass);panel(roofs[model],color);
    for(const side of [-1,1]){
      const pillar=(a,b,c,d,e,f,r,material)=>beam(x+side*a,b,z+u*c,x+side*d,e,z+u*f,r,material);
      for(const v of [-1.33,1.33]){
        tyre(x+side*.865,.323,z+v,.32,.204,side,zinc);
        shade(x+side*.865,z+v,.644,1.03,.82,.039);
      }
      pillar(.837,.967,.992,.694,top,.373,.042,color);
      pillar(.861,.962,-.18,.704,top,-.25,.043,black);
      pillar(.812,.976,suv?-1.855:-1.588,.673,top,suv?-1.557:-.994,.071,color);
      B(side*.943,1.062,.757,.206,.102,.168,color);
      B(side*.605,.741,2.124,.445,.144,.095,iron);
      B(side*.607,.762,2.175,.378,.072,.026,'#d9dcce');
      B(side*.639,.771,-2.145,.418,.139,.078,'#7e2924');
      B(side*.612,.792,-2.19,.335,.034,.02,'#cb5946');
      B(side*.489,.735,-2.19,.103,.034,.02,'#c5b3a3');
      B(side*.893,.381,0,.046,.074,1.96,iron);
      B(side*.909,.818,-.052,.028,.034,.166,zinc);
      if(suv)B(side*.532,1.647,-.578,.046,.068,1.849,iron);
    }
    B(0,.686,2.166,.738,.21,.048,'grill');
    B(0,.434,2.168,1.13,.093,.045,rubber);
    B(0,.593,2.198,.413,.129,.021,'#2c425a');
    B(0,.573,-2.186,.477,.171,.028,'#2a343c');
    B(0,.573,-2.206,.414,.127,.017,blue);
    B(0,.706,-2.184,.712,.027,.028,zinc);
    B(0,.402,-2.145,1.341,.068,.035,iron);
  }
  parkingTreeGrate(api);
  // Parking bay paint sits 1.2 mm above its level apron. Keep its
  // original footprint but make the support agree with the visible ink.
  const parkingStripe=(x,z,w,d)=>{
    box(x,.0006,z,w,.0012,d,inkSupport);
    api.shape(inkFace,x,.0012,z,w,d,1,inkMaterial(paint),-half,0,0);
  };
  const parkingColors=[white,steel,'#8b9aa6','#e7e6df','#3a424b','#2f5369','#a94439'];
  for(const side of [-1,1]){
    const n=side===1?16:14, pitch=2.88;
    for(let i=0;i<=n;i++){
      const x=side*(27+i*pitch);
      parkingStripe(x,55.59,.1,5.42);
      if(i===n)break;
      const q=x+side*pitch/2;
      parkingStripe(q,58.26,pitch-.12,.085);
      for(const s of [-1,1]){
        box(q+.75*s,.072,57.55,.54,.144,.188,rubber);
        box(q+.75*s,.143,57.545,.173,.012,.166,'#c7a45d');
      }
      const vacant=side<0?[1,5,9,12,13]:[2,3,7,11,14];
      if(!vacant.includes(i))car(q+Math.sin(i*3.47+side)*.094,55.65+rnd()*.27,pick(parkingColors),rnd()>.65?1:-1,rnd()>.64);
    }
  }

  // Static east parking weather shade. Independent of the passenger-car
  // model variant; no lanes, plantings, routes, or operational controls.
  addEastEnergyEave(T,api.shape);

  // ISO-style corrugated containers and unbranded rigid delivery trucks.
  const cargoColors=['#a94f39','#32717a','#b8573a','#526c80','#d2c9b5','#30556b'];
  function container(x,z,length,bottom,color,contactShade=true){
    const y=bottom+1.29, front=z+length/2;
    box(x,y,z,2.4,2.54,length-.04,color);
    for(const side of [-1,1]){
      const dx=x+side*1.21;
      for(let i=0;i<length/.385-1;i++)box(dx,y,z-length/2+.35+i*.385,.056,2.35,.122,color);
      for(const s of [-1,1]){
        box(dx,y+s*1.238,z,.09,.102,length,color);
        box(dx,y,z+s*(length/2-.042),.095,2.58,.09,color);
      }
      box(x+side*.59,y,front,1.104,2.35,.055,color);
      for(const offset of [.29,.94])box(x+side*offset,y,front+.051,.039,2.4,.046,zinc);
      box(x+side*.635,y-.23,front+.08,.68,.042,.056,zinc);
    }
    for(let i=.25;i<length;i+=.425)box(x,y+1.282,z-length/2+i,2.21,.036,.175,color);
    if(contactShade)shade(x,z,3.2,length+.78,.58,bottom+.022);
  }
  const stationaryEndSkins=[],groundSeats=[];
  for(const [x,z,count] of [[68.1,14.5,2],[70.95,14.5,1],[73.8,14.5,2],[68.1,28.7,1],[70.95,28.7,2]]){
    for(let i=0;i<count;i++){
      const bottom=.055+2.59*i,color=pick(cargoColors);
      container(x,z,12.05,bottom,color);
      if(z===28.7)stationaryEndSkins.push([x,bottom+1.29,z+12.05/2,color]);
    }
    for(const s of [-1,1])for(const f of [-1,1])
      groundSeats.push([x+s*1.21,z+f*(12.05/2-.042)]);
  }
  fixedContainerEnds(api,stationaryEndSkins,groundSeats);
  // Original static illustrative transfer gear sits over the existing
  // B2 east crates. Parked with no load, no operations/route data added.
  addB2YardGantry(T,api.shape);
  function truck(x,z,tone,cargo){
    const B=(u,y,v,w,h,d,m)=>box(x+u,y,z+v,w,h,d,m);
    shade(x,z+4.26,3.9,10.5,.88,.042);
    if(cargo)container(x,z+3.05,6.06,1.056,cargo,false);
    else{
      B(0,2.45,3.1,2.43,2.83,6.1,cream);
      B(0,3.91,3.1,2.53,.134,6.16,zinc);
      // Keep the former stripe boxes in every original physical query.
      // Only the old display pigments are hidden behind the fitted body.
      const stripeHull=new T.MeshBasicMaterial({colorWrite:false,depthWrite:false});
      for(const side of [-1,1]){
        for(let t=.33;t<6;t+=1.04)B(side*1.227,2.43,t,.041,2.73,.045,zinc);
        B(side*1.23,1.27,3.1,.044,.17,6,stripeHull);
        B(side*1.235,2.787,3.1,.044,.45,6,stripeHull);
      }
      rigidTruckBodyFinish(api,x,z);
    }
    addDockTruck(T,api.shape,x,0,z,tone);
  }
  const warehouse=halls.find(h=>h.code==='B2');
  if(warehouse){
    for(let i=1;i<=6;i++){
      const x=warehouse.x+warehouse.w*(i-3)/7, z=warehouse.z+warehouse.d/2;
      for(const s of [-1,1]){
        // Bay guides are flat ink on this concrete apron; the wheel stop below is solid.
        box(x+s*1.85,.0006,z+6.13,.119,.0012,7.89,inkSupport,0,0);
        api.shape(inkFace,x+s*1.85,.0012,z+6.13,.119,7.89,1,inkMaterial(gold),-half,0,0);
        box(x+s*1.55,.13,z+1.15,.28,.26,.63,black);
      }
      if(i===1)truck(x,z+.97,white,'#456879');
      if(i===3)truck(x,z+1.17,'#ac4136',null);
      if(i===5)truck(x,z+.68,'#e1b042','#8f4d3c');
    }
  }

  // The actual south carriageway runs to z=84.5. A former training
  // rectangle ended on its last lane; give it a real curb sidewalk and
  // termination. All new pieces are after the road, never in a car lane.
  // Local virtual scene units only; no assertion about an as-built site.
  box(0,-.054,85.991,190,.295,2.960,'cement');
  box(0,.008,84.535,190,.196,.112,'cement');
  box(0,-.048,87.463,190,.305,.143,'cement');
  const railingFinish='#586463',railFoot='#384544';
  for(let i=0;i<40;i++){
    const x=-94.4+i*4.84;
    // Feet really seat on the far edge beam; backlighting keeps the end
    // readable without emissive screen graphics.
    box(x,.130,87.392,.203,.054,.224,railFoot);
    box(x,.904,87.392,.093,1.536,.105,railingFinish);
  }
  for(const y of [.343,.729,1.102])box(0,y,87.392,189,.049,.096,railingFinish);
  // The terminal rail is at eye level when the user actually reaches it.
  // A low guard alone leaves the contact out of the first person's view.
  box(0,1.654,87.392,189,.053,.099,'#778582');
  for(const x of [-80,-56,-30,-5,21,47,72]){
    box(x,.745,87.339,.06,.09,.011,'#b1aa87');
  }

  // Lower the distributor outside the north fence onto the district grade.
  // Distant factories sit on service pads and connect to it instead of
  // floating over a field. This is kept independent of the pickable halls.
  const street=(x,z,w,d)=>box(x,-.11,z,w,.22,d,asphalt);
  street(0,-75,293,9.2);
  for(const s of [-1,1]){
    const x=s*56;
    street(s*142,3.65,9,148.1);
    street(x,-99.15,9,39.1);
    box(x,-.119,-139,55,.224,41,'cement');
    box(x+39,-.121,-139,24,.218,19,'cement');
    box(s*166,-.114,18,39,.219,55,'cement');
    box(s*147+11,-.114,151,81,.219,49,'cement');
    box(s*206,-.114,-169,54,.219,41,'cement');
    street(s*142,108.15,9,47.3);
    box(s*146.64,.007,2.53,.27,.213,145.6,'#88938b');
    for(let j=0;j<21;j++)foot(s*142,-68.5+6.84*j,.124,2.9,paint);
    for(const edge of [-1,1]){
      const z=-75+edge*4.72;
      box(s*24.85,.014,z,49.7,.211,.27,'#93968e');
      box(s*102,.014,z,78.6,.211,.27,'#93968e');
    }
    for(let j=0;j<20;j++){
      const u=s*(3.42+j*6.86);
      if(Math.abs(Math.abs(u)-56)>6.5)foot(u,-75,3.2,.133,paint);
    }
    for(let j=0;j<13;j++)foot(s*(7.15+j*10.95),-71.02,9.72,.107,'#afa998');
    // The district verge is below the campus plinth; retain the original base top.
    for(let j=0;j<4;j++)lamp(s*(21+32*j),-69.39,1,half,null,-.195);
  }
  southDistrictFabric(api);

  // A genuine base course keeps distant buildings attached to the terrain.
  // Silhouettes and roof structures remain distinct through distance haze.
  function tower(x,z,w,h,d,face){
    const coating=pick(['#829399','#91a2a8','#a4afb0','#b9b9b0','#bdc4c3']);
    const pane=pick(['#597584','#6a8491','#718a9a','#8698a0']);
    box(x,1.03,z,w+2.3,2.5,d+2.3,'#687579');
    box(x,h/2,z,w,h,d,coating);
    const tiers=Math.max(3,Math.floor(h/4.2)), pitch=h/tiers;
    if(face===0){
      for(let i=1;i<tiers;i++)box(x,pitch*(i+.24),z,w+.26,pitch*.53,d+.26,pane);
      for(const s of [-1,1]){
        box(x+s*w*.39,h*.5,z,1.15,h+.7,d+.48,coating);
        box(x,h*.5,z+s*d*.32,w+.42,h+.4,.87,coating);
      }
    }else{
      box(x,h*.497,z,w+.1,h*.93,d+.1,pane);
      for(let u=-2;u<=2;u++)box(x+w*u*.212,h*.5,z,.62,h+.3,d+.31,coating);
      for(const s of [-1,1])box(x,h*.5,z+s*d*.457,w+.36,h+.5,1.67,coating);
      for(let i=2;i<tiers;i+=4)box(x,pitch*i,z,w+.41,.51,d+.44,coating);
    }
    box(x,h-.16,z,w+.48,.81,d+.48,coating);
    box(x-w*.1,h+1.45,z,w*.58,2.9,d*.54,steel);
    if(h>66){
      box(x-w*.1,h+3.74,z,w*.32,1.75,d*.39,zinc);
      cyl(x-w*.15,h+7,z,.138,10,steel);
    }
  }
  for(const [x,z,count,scale] of [[-50,-236,5,.72],[122,-278,7,1],[245,-86,3,.9],[-255,162,4,.93],[21,263,6,.82]]){
    for(let k=0;k<count;k++){
      const u=k-(count-1)*.5;
      const H=(32+46*(1-Math.abs(u)/count)+rnd()*30)*scale;
      tower(x+u*32+5*rnd(),z+36*(k%2),14+9*rnd(),H,15+10*rnd(),k%2);
      if(k%2===0)tower(x+u*32+8,z+(z>0?-59:61),19+7*rnd(),17+rnd()*23,19+rnd()*9,1);
    }
  }
  function plant(x,z,turn,hasSilos){
    const {B,V}=frame(x,z,turn);
    const color=pick(['#93a5aa','#beada0','#b1b4b3','#b5bebf']);
    const tall=x<0&&z<0;
    const height=tall?15.6:z>100?10.35:12;
    B(0,height/2,0,48,height,33,color);
    B(0,.91,0,48.48,1.87,33.55,'#738184');
    B(0,height+.1,0,48.6,.68,33.52,steel);
    B(0,height-3.8,0,48.2,1.75,33.16,'#536e7b');
    for(let i=0;i<7;i++){
      B(i*7.45-22.35,height/2,0,.58,height,33.32,cream);
      if(!tall||i<3)B(i*6.52-19.6,height+.92,0,1.62,.97,20.2,'#9aaab3');
    }
    if(tall){
      B(9,height+1.64,-2,23,2.83,12.5,'#8e9a9c');
      B(9,height+2.11,4.28,22.43,1.03,.18,'#3f545f');
      B(9,height+3.07,-2,23.36,.37,12.91,steel);
    }
    if(z===-139){
      // Recessed dock rails and a continuous loading canopy, facing the lane.
      for(let i=-2;i<=2;i++){
        const x=i*7.45+3.69;
        B(x,2.79,16.84,4.95,5.56,.27,'#394c56');
        B(x,2.735,17.007,4.54,5.18,.15,i===1?'#273034':'#788486');
      }
      B(3.68,6.06,17.94,36.25,.37,3.69,iron);
      B(3.68,6.091,19.81,36.29,.35,.15,'#976e52');
      for(const side of [-1,1])B(side*18,.65,19.74,7.91,1.31,1.53,iron);
    }
    if(hasSilos){
      for(let i=0;i<3;i++){
        const u=29+i*9;
        V(u,9,0,4.14,18,zinc);
        V(u,16.85,0,4.19,.6,'#a76453');
        V(u,18.19,0,4.23,.47,cream);
        V(u,18.92,0,1,1.09,iron);
      }
      const stack=34+rnd()*18;
      V(-21,stack*.5,10,1.17,stack,zinc);
      for(let i=0;i<3;i++)V(-21,stack-1.45-4.2*i,10,1.23,2.37,'#b35546');
    }
  }
  for(const k of [-1,1]){
    plant(k*56,-139,0,true);plant(k*166,18,half*k,false);
    plant(k*147,151,0,true);plant(k*206,-169,0,false);
  }
  function crane(x,z,turn){
    const {B,P}=frame(x,z,turn);
    const structure='#be673e', trim='#df8747';
    for(const s of [-1,1]){
      B(s*5.4,1,0,2,2,22,iron);
      for(const v of [-1,1]){
        P(s*5.4,1,v*9,s*4.9,28,v*4,.72,structure);
        P(s*5.4,2,v*9,s*4.9,20,-v*4.7,.29,trim);
      }
      P(s*4.9,28,3,s*3.6,45,3,.56,structure);
      P(s*3.6,45,3,s*4.9,28,-4,.44,structure);
      P(s*3.6,45,3,s*4.9,28,33,.128,iron);
      P(s*3.6,45,3,s*4.9,28,18,.132,iron);
      P(s*3.6,45,3,s*4.9,28,-16,.125,iron);
      for(const y of [26.3,28.78])B(s*4.91,y,8,.59,.57,56,structure);
      for(let i=0;i<20;i++)P(s*4.91,26.3,i*2.8-20,s*4.91,28.78,i*2.8-17.2,.13,trim);
      for(let i=0;i<2;i++)P(s*1.4,26.5,14+i*4,s*1.4,12,14+i*4,.06,iron);
    }
    B(0,27.1,8,10.1,.63,56,structure);
    B(0,30.1,-14,8.95,4.24,8.95,cream);
    B(0,26,16,5.7,1.77,7.7,iron);
    B(0,11.93,16,3.6,.7,5.7,trim);
    B(0,44.8,3,7.9,.56,.75,structure);
    B(0,23.9,4,3.4,3.48,4.2,cream);
    B(0,23.85,4,3.5,1.84,4.26,blue);
  }
  for(let i=0;i<3;i++)crane(-180-i*32,-126+19*i,-2.47);
  function turbine(x,z,theta,phase){
    const {B,P}=frame(x,z,theta);
    const h=56;
    cyl(x,h/2,z,2.26,h,cream,0,0,0,.94,14);
    B(0,h,0,3.33,3.24,6.8,cream);
    P(0,h,2,0,h,4.33,1.42,zinc);
    for(let k=0;k<3;k++){
      const a=phase+k*tau/3,c=Math.cos(a),s=Math.sin(a);
      // Thin tapered blades, sweeping backwards from the root.
      const at=(r,t)=>[c*r-s*t,h+s*r+c*t,4.12];
      P(...at(.6,0),...at(4,.25),.64,white);
      for(const [r,t,R,T,radius] of [[4,.25,12,.18,.88],[12,.18,21,-.44,.59],[21,-.44,29,-1.28,.35]]){
        P(...at(r,t),...at(R,T),radius,cream);
      }
    }
  }
  // The first tower used to stand on the external carriageway (z=71.5..84.5).
  // The relocated base meets actual grass grade (-.20m); the other towers stay put.
  box(198,-.10,118,6.30,.20,6.30,'cement');
  turbine(198,118,-1.72,.47);
  for(let i=1;i<3;i++)turbine(220+i*39,75+i*58,-1.72,.47+i*2.76);
}
