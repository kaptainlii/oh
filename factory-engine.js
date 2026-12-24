import * as T from './three.module.min.js';
import {PLAYER,createPCInput,createPCBody,createHeadroomGrid} from './factory-pc-locomotion.mjs';
import {A2_DOOR,a2PlaneIntent,detectA2Crossing,confirmA2Arrival} from './factory-a2-portal.js';
import {makeOutdoorWalk,moveOutdoor,outdoorStart} from './factory-outdoor-walk.js';
import {makeIndoorWalk} from './factory-indoor-collision.js';
import {snapshotCrewCapsules} from './factory-crowd-motion.js';
import {addDryConcreteSlab,slabReliefMap} from './factory-floor-concrete.js';
import {createWalkCamera,registerWalkCameraTerrainCore} from './factory-walk-camera.js';
import {bindB1TeachingCupboard,makeB1TeachingCupboard} from './factory-b1-l01-ppe-cupboard.js';

  // Dimensions are in metres. Surfaces use world scale UVs so seams and fasteners
  // retain their size when a wall panel or a slab is resized.
  const vec=(x=0,y=0,z=0)=>new T.Vector3(x,y,z);
  function random(seed=9137){
    const next=()=>{seed=(Math.imul(1664525,seed)+1013904223)>>>0;return seed/4294967296;};
    // Affine LCG composition modulo 2^32. Keep authored procedural positions
    // exactly the same when reusing a tile instead of repainting its pixels.
    next.state=()=>seed;
    next.skip=n=>{
      let scale=1664525,offset=1013904223;
      for(;n>0;n=Math.floor(n/2)){
        if(n&1)seed=(Math.imul(scale,seed)+offset)>>>0;
        offset=(Math.imul(scale,offset)+offset)>>>0;
        scale=Math.imul(scale,scale)>>>0;
      }
    };
    // Start from the same opaque bytes provided by the current Canvas.
    next.fillOpaqueNoise=(data,[red,green,blue],amount)=>{
      let s=seed;
      for(let i=0;i<data.length;i+=4){
        const a=(Math.imul(1664525,s)+1013904223)>>>0;
        s=(Math.imul(1664525,a)+1013904223)>>>0;
        // Adding two uint32s is exact in a double, and dividing by 2^32
        // preserves the same binary sum as the original two RNG returns.
        const v=((a+s)/4294967296-1)*amount;
        data[i]=red+v;data[i+1]=green+v;data[i+2]=blue+v;data[i+3]=255;
      }
      seed=s;
    };
    return next;
  }
  const textureSide=512, flecks=1300, seams=120, blades=18000;
  const maxYardTileSources=11; // at most 11 MiB of 512² RGBA source pixels
  function surface(kind,rnd,reuse=false){
    const ground=['asphalt','cement','grass','floor','walk'].includes(kind);
    const scored=['floor','cement','walk'].includes(kind);
    if(reuse){
      // Two random values per noise pixel; the same counts govern both paths.
      rnd.skip(textureSide**2*2+(ground?flecks*4:0)+(scored?seams*3:0)+(kind==='grass'?blades*3:0));
      return null;
    }
    const c=document.createElement('canvas'), n=c.width=c.height=textureSide, ctx=c.getContext('2d');
    const base={cement:'#bdbbb5',grass:'#87925b',asphalt:'#53565a',wall:'#e2e4e2',roof:'#bfc9cf',
      metal:'#a7b1b6',solar:'#192a3f',grill:'#48535b',glass:'#355366',floor:'#85999a',walk:'#307e79'}[kind]||'#ffffff';
    const amount=kind==='grass'?50:ground?23:kind==='powder'?25:7;
    ctx.fillStyle=base;
    let im=null;
    if(typeof ctx.createImageData==='function'){
      // Verify the actual Canvas's opaque base and storage representation.
      // Uniform integer-aligned colour needs just one pixel of readback.
      ctx.fillRect(0,0,1,1);
      const probe=ctx.getImageData(0,0,1,1),sample=probe.data;
      if(sample instanceof Uint8ClampedArray&&sample[3]===255){
        let blank;
        try{blank=ctx.createImageData(n,n);}catch{/* preserve the old painter */}
        if(blank?.data instanceof Uint8ClampedArray&&blank.data.length===n*n*4&&
           blank.colorSpace===probe.colorSpace&&blank.pixelFormat===probe.pixelFormat){
          im=blank;rnd.fillOpaqueNoise(im.data,sample,amount);
        }
      }
    }
    if(!im){
      // The small probe has not consumed any random numbers. Remove it
      // before running the original full paint, including nonopaque fills.
      ctx.clearRect(0,0,1,1);ctx.fillRect(0,0,n,n);
      im=ctx.getImageData(0,0,n,n);
      for(let i=0;i<im.data.length;i+=4){
        const v=(rnd()+rnd()-1)*amount;
        for(let k=0;k<3;k++)im.data[i+k]+=v;
      }
    }
    ctx.putImageData(im,0,0);
    function stripes(gap,size,color,vertical=true){
      ctx.fillStyle=color;
      for(let i=0;i<n;i+=gap)vertical?ctx.fillRect(i,0,size,n):ctx.fillRect(0,i,n,size);
    }
    if(kind==='wall'||kind==='roof'){
      // Dirt gathers below the laps. The highlights belong to the folded
      // profile, not the paint: in the evening they should swap sides.
      stripes(32,1,'#24303921');stripes(256,1,'#42474c4a',false);
      for(let x=0;x<n;x+=32)for(let y=0;y<n;y+=128){
        ctx.fillStyle='#343d47a0';ctx.fillRect(x+6,y+4,2,2);
      }
    }else if(kind==='grill'){
      stripes(12,6,'#161f24d9',false);stripes(12,2,'#c9ced1ba',false);stripes(128,5,'#52585b');
    }else if(kind==='solar'){
      stripes(32,1,'#839bb1');stripes(32,1,'#839bb1',false);
      stripes(256,4,'#bac4cc');stripes(512,4,'#bac4cc',false);
    }else if(ground){
      for(let i=0;i<flecks;i++){
        ctx.fillStyle=rnd()>.48?'rgba(60,51,32,.028)':'rgba(255,255,255,.035)';
        ctx.beginPath();ctx.arc(rnd()*n,rnd()*n,rnd()**3*28,0,Math.PI*2);ctx.fill();
      }
      if(scored){
        stripes(256,1.3,'#11273066');stripes(256,1.3,'#11273066',false);
        for(let i=0;i<seams;i++){
          ctx.fillStyle='#16272519';ctx.fillRect(rnd()*n,rnd()*n,rnd()*19,.55);
        }
      }
      if(kind==='grass')for(let i=0;i<blades;i++){
        ctx.fillStyle=rnd()>.5?'#abc87c59':'#3e51314d';ctx.fillRect(rnd()*n,rnd()*n,1,4);
      }
    }
    return c;
  }
  const makeMap=canvas=>{
    const t=new T.CanvasTexture(canvas);t.wrapS=t.wrapT=T.RepeatWrapping;
    t.colorSpace=T.SRGBColorSpace;t.anisotropy=4;return t;
  };
  // One roll-formed sheet pitch. A raised seam with two rounded shoulders
  // and two shallow stiffening beads. Linear tangent normals, not sRGB.
  // The short mip chain flattens the folds when seen from across the yard.
  function panelNormals(){
    const n=128,bytes=new Uint8Array(4*n);
    for(let i=0;i<n;i++){
      const u=(i+.5)/n;
      const shoulder=(a,b)=>u>a&&u<b?Math.sin(Math.PI*(u-a)/(b-a)):0;
      const slope=.98*(shoulder(.01,.077)-shoulder(.125,.192))+
        .23*(shoulder(.414,.456)-shoulder(.456,.498)+shoulder(.708,.75)-shoulder(.75,.792));
      const nz=1/Math.hypot(1,slope);
      bytes.set([Math.round(127.5*(1-slope*nz)),128,Math.round(127.5*(1+nz)),255],i*4);
    }
    const t=new T.DataTexture(bytes,n,1,T.RGBAFormat);
    t.wrapS=t.wrapT=T.RepeatWrapping;t.generateMipmaps=true;
    t.minFilter=T.LinearMipmapLinearFilter;t.magFilter=T.LinearFilter;
    t.needsUpdate=true;return t;
  }
  function stamp(text,bg,fg,w,h){
    const canvas=document.createElement('canvas'), ctx=canvas.getContext('2d');
    canvas.width=Math.min(1024,Math.max(128,Math.ceil(156*w/h)));canvas.height=Math.ceil(canvas.width*h/w);
    ctx.fillStyle=bg;ctx.fillRect(0,0,canvas.width,canvas.height);
    const px=canvas.height*.69;
    ctx.fillStyle=fg;ctx.textAlign='center';ctx.textBaseline='middle';
    ctx.font=`700 ${px}px Inter,SourceHanUI,"PingFang SC",sans-serif`;
    ctx.fillText(text,canvas.width/2,canvas.height*.525,canvas.width*.91);
    return makeMap(canvas);
  }
  function shadowMap(){
    const c=document.createElement('canvas'),g=c.getContext('2d');c.width=c.height=128;
    const img=g.createImageData(128,128);
    for(let y=0;y<128;y++)for(let x=0;x<128;x++){
      const v=(Math.abs(x-63.5)/64)**4+(Math.abs(y-63.5)/64)**4;
      img.data[4*(y*128+x)+3]=Math.round(243*Math.max(0,1-Math.sqrt(v))**2);
    }
    g.putImageData(img,0,0);return makeMap(c);
  }
  function kit(scene,indoor,repaint,accept=null,windowReuse=null,paintSources=null,tileSources=null){
    const rnd=random(),materials=new Map(),batch=new Map(),geometries=new Map(),matrix=new T.Matrix4();
    const rotation=new T.Quaternion(),axis=vec(0,1,0),position=vec(),scale=vec(),euler=new T.Euler();
    const geom=(key,create)=>{if(!geometries.has(key))geometries.set(key,create());return geometries.get(key);};
    const boxGeo=geom('box',()=>new T.BoxGeometry());
    const plane=geom('plane',()=>new T.PlaneGeometry());
    const solids=new Set(['lamp','cyan','amber','b2-daylight-glazing','b1-roof-daylight-glazing','a1-daylight-glazing']);
    const shadow=shadowMap();
    let sheetNormals,visualTag='';
    function markedVisual(tag,build){
      const previous=visualTag;visualTag=tag;
      try{build();}finally{visualTag=previous;}
    }
    // Roughness, metalness, reflection gain. Keep tinted glazing opaque to
    // approximate dark interiors. Only exposed steel is a conductor.
    const response={
      metal:[.37,.82,indoor?1.04:.89], glass:[.145,0,1.55], solar:[.245,0,1.12],
      color:[.56,0,.54], wall:[.51,0,.49], roof:[.46,0,.52], grill:[.63,.32,.67]
    };
    function material(key){
      if(materials.has(key))return materials.get(key);
      if(key==='b2-roof-cap'){
        // Inherit the same metre-scaled base tile and normal texture. The
        // isolated finish adds neither a random stream nor a second tile.
        const m=finishB2Roof(material('roof'));materials.set(key,m);return m;
      }
      let m;
      if(key.startsWith('ao:')){
        m=new T.MeshBasicMaterial({color:0x14202a,map:shadow,transparent:true,opacity:Number(key.slice(3)),depthWrite:false});
      }else if(key==='shield'){
        m=new T.MeshStandardMaterial({color:0x9b4722,opacity:.49,roughness:.36,metalness:.06,
          transparent:true,depthWrite:false,envMapIntensity:1.1});
        // This rigid welding guard already stops the walker. Preserve its
        // tint and let the shoulder camera stop on it too.
        if(indoor)m.userData.walkBoomBarrier=true;
      }else if(key==='arc-pane'){
        m=new T.MeshStandardMaterial({color:0x65321a,opacity:.24,roughness:.2,metalness:.21,
          transparent:true,depthWrite:false,envMapIntensity:1.45});
      }else if(solids.has(key)){
        const color={lamp:'#fffef3',cyan:'#6df9ff',amber:'#ffcc53','b2-daylight-glazing':'#fffef3','b1-roof-daylight-glazing':'#fffef3','a1-daylight-glazing':'#fffef3'}[key];
        m=new T.MeshBasicMaterial({color,toneMapped:false});
        if(key==='b2-daylight-glazing')m.name='B2 diffuse skylight / optical only';
        if(key==='b1-roof-daylight-glazing')m.name='B1 roof skylight / optical only';
        if(key==='a1-daylight-glazing')m.name='A1 daylight glazing / optical only';
      }else{
        const [roughness,metalness,envMapIntensity]=response[key]||[.81,0,indoor?.53:.43];
        m=new T.MeshStandardMaterial({roughness,metalness,envMapIntensity});
        if(key==='wall'||key==='roof'){
          sheetNormals??=windowReuse?.materialMap(key,true)??panelNormals();
          m.normalMap=sheetNormals;
        }
        const tile=({cement:9,grass:5,asphalt:6,wall:5.6,roof:6,solar:4,grill:2.8,glass:4,metal:3,floor:7.6,walk:7.6})[key];
        if(tile){
          const shared=windowReuse?.materialMap(key);
          // Reuse only the same authored tile at the same random state. Each
          // yard scene still owns a new Texture; its disposal cannot release
          // another scene's upload. Keep the procedural sequence unchanged.
          const sourceKey=!shared&&tileSources?key+':'+rnd.state():null;
          const cached=sourceKey===null?null:tileSources.get(sourceKey);
          const painted=surface(key,rnd,!!(shared||cached));
          if(sourceKey!==null&&!cached&&tileSources.size<maxYardTileSources)tileSources.set(sourceKey,painted);
          m.map=shared??makeMap(cached??painted);
          // Scale by the length of each instance basis vector. Retain the
          // face orientation supplied by BoxGeometry for vertical sheet ribs.
          m.onBeforeCompile=shader=>{
            shader.vertexShader=shader.vertexShader.replace('#include <uv_vertex>',`
              #include <uv_vertex>
              #ifdef USE_INSTANCING
                vec3 dims=vec3(length(instanceMatrix[0].xyz),length(instanceMatrix[1].xyz),length(instanceMatrix[2].xyz));
                vec2 uvSize=abs(normal.x)>.8?dims.zy:(abs(normal.y)>.8?dims.xz:dims.xy);
                vMapUv=uv*uvSize/${tile.toFixed(2)};
                #ifdef USE_NORMALMAP
                  // Same scale on both axes preserves the derivative-based TBN.
                  vNormalMapUv=vMapUv*16.;
                #endif
              #endif`);
          };
          m.customProgramCacheKey=()=>key;
        }
      }
      materials.set(key,m);return m;
    }
    function add(g,mat,pos,q,s,atlasSlot){
      matrix.compose(pos,q,s);
      if(accept&&!accept(g,matrix,mat))return;
      const plain=typeof mat==='string'&&mat.startsWith('#');
      const m=typeof mat==='object'?mat:material(plain?'color':mat);
      const id=g.id+':'+m.id+':'+visualTag+(atlasSlot===undefined?'':':atlas');
      if(!batch.has(id))batch.set(id,{g,m,matrices:[],colors:[],visualTag});
      const group=batch.get(id);
      group.matrices.push(matrix.clone());
      if(atlasSlot!==undefined)(group.atlasSlots??=[]).push(atlasSlot);
      if(plain)group.colors.push(new T.Color(mat));
    }
    function instance(g,x,y,z,w,h,d,mat,rx=0,ry=0,rz=0,atlasSlot){
      add(g,mat,position.set(x,y,z),rotation.setFromEuler(euler.set(rx,ry,rz)),scale.set(w,h,d),atlasSlot);
    }
    const cylinder=(n=12,k=1)=>geom(`c${n}:${k}`,()=>new T.CylinderGeometry(k,1,1,n));
    const box=(...v)=>instance(boxGeo,...v);
    const cyl=(x,y,z,r,h,mat,rx=0,ry=0,rz=0,top=r,n=12)=>instance(cylinder(n,Math.round(top/r*100)/100),x,y,z,r,h,r,mat,rx,ry,rz);
    function beam(x,y,z,X,Y,Z,r,mat){
      const direction=vec(X-x,Y-y,Z-z),length=direction.length();
      if(!length)return;
      add(cylinder(8),mat,position.set((X+x)/2,(Y+y)/2,(Z+z)/2),rotation.setFromUnitVectors(axis,direction.normalize()),scale.set(r,length,r));
    }
    function shade(x,z,w,d,opacity=.6,y=.05,limitZ=null){
      let surface=plane;
      if(limitZ!==null&&z+d*.5>limitZ){
        // Preserve the old projected texels: -Y of the unrotated plane
        // is +Z on the floor. Crop the mesh and UV at the same ordinate.
        const edge=(z-limitZ)/d;
        if(edge>=.5)return;
        surface=geom('ao-floor-limit:'+edge,()=>{
          const g=plane.clone(),p=g.attributes.position,uv=g.attributes.uv;
          g.name='B1 interior contact shade, clipped at front wall';
          g.userData.doorFinishOnly=true;
          for(let i=0;i<p.count;i++)if(p.getY(i)<edge){
            p.setY(i,edge);uv.setY(i,edge+.5);
          }
          g.computeBoundingBox();g.computeBoundingSphere();
          return g;
        });
      }
      instance(surface,x,y,z,w,d,1,'ao:'+Math.round(opacity*12)/12,-Math.PI/2);
    }
    function sign(x,y,z,w,h,text,bg='#11334c',fg='#ffffff',ry=0){
      const k='type'+JSON.stringify([text,bg,fg,w,h]);
      if(!materials.has(k))materials.set(k,new T.MeshStandardMaterial({map:stamp(text,bg,fg,w,h),roughness:.56,polygonOffset:true,polygonOffsetFactor:-2,polygonOffsetUnits:-1}));
      instance(plane,x,y,z,w,h,1,materials.get(k),0,ry);
    }
    const floorInks=new Map();
    function b2SlabInk(x,z,w,d,ink,yaw=0){
      // Print on the dry slab plane, not as a raised curb. This bias is
      // render-only; the shared plane neither casts shadows nor collides.
      if(!floorInks.has(ink)){
        const m=new T.MeshStandardMaterial({name:'B2 slab ink / '+ink,color:ink,roughness:.84,metalness:0,
          envMapIntensity:.46,polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-2});
        m.onBeforeCompile=shader=>{
          shader.vertexShader='varying vec2 inkPos;\n'+shader.vertexShader.replace('#include <begin_vertex>',`
            #include <begin_vertex>
            inkPos=(modelMatrix*instanceMatrix*vec4(position,1.)).xz;`);
          shader.fragmentShader='varying vec2 inkPos;\n'+shader.fragmentShader.replace('#include <color_fragment>',`
            #include <color_fragment>
            vec2 dotPos=floor(inkPos*137.);
            float pigment=fract(sin(dot(dotPos,vec2(17.19,63.17)))*4227.343);
            // Tiny mottling in the pigment, never a missing section or
            // faded warning. Attenuate it where reduced to subpixels.
            float fine=1.-smoothstep(.28,.96,length(fwidth(inkPos))*137.);
            diffuseColor.rgb*=.99-.036*pigment*fine-.033*smoothstep(.5,.91,sin(inkPos.x*2.81+inkPos.y*3.09));
          `);
        };
        m.customProgramCacheKey=()=>'B2-grade-marking-ink-v1';
        floorInks.set(ink,m);
      }
      instance(plane,x,0,z,w,d,1,floorInks.get(ink),-Math.PI/2,0,yaw);
    }
    function tree(x,z,s=1,windowLod=false,nearCrown=false){
      // Keep the shared garden random sequence so car placements and hills
      // do not shift with a foliage asset swap.
      for(let k=0;k<46;k++)rnd();
      const ground=(Math.abs(x)<=95&&Math.abs(z)<=62.5)?0:-.2;
      const distant=windowLod||Math.abs(x)>90&&Math.abs(z)>70||Math.abs(x)>118||Math.abs(z)>108;
      shade(x,z,4.5*s,3.9*s,.53,ground+.025);
      addCamphor(T,instance,x,z,s,distant,0,ground,repaint,distant&&!nearCrown);
    }
    function finish(){
      for(const {g,m,matrices,colors,visualTag,atlasSlots} of batch.values()){
        // Accepted positions and their texture slots stay in lockstep after
        // window-preview clipping. Never modify the shared source geometry.
        const geometry=atlasSlots?g.clone():g;
        if(atlasSlots)geometry.setAttribute('instanceAtlasSlot',new T.InstancedBufferAttribute(new Float32Array(atlasSlots),1));
        const mesh=new T.InstancedMesh(geometry,m,matrices.length);
        matrices.forEach((v,i)=>{mesh.setMatrixAt(i,v);if(colors[i])mesh.setColorAt(i,colors[i]);});
        // The authored instance transforms are fixed after finish; animated
        // actors, doors and weld sparks are built outside this kit.
        mesh.userData.walkCameraStaticInstances=true;
        mesh.castShadow=!m.transparent&&!m.isMeshBasicMaterial&&g!==plane&&g.userData.a3FootingFacing!==true;
        mesh.receiveShadow=!m.isMeshBasicMaterial;
        // The authored dock trucks are static, with no shader displacement.
        // Let camera AND shadow frusta reject this unchanged opaque batch.
        const b2DockTruck=!indoor&&g.name.startsWith('B2-Dock / ');
        // The fixed, undisplaced W01 clamps use the same bounds in camera and shadow passes.
        mesh.frustumCulled=b2DockTruck||indoor&&g.name.startsWith('W01-C250 / ');
        if(visualTag)mesh.userData.windowLegacy=visualTag;
        if(g.userData.registrationPickOccluder)(scene.userData.registrationPickShells??=[]).push(mesh);
        if(b2DockTruck)(scene.userData.b2DockPickShells??=[]).push(mesh);
        scene.add(mesh);
      }
      batch.clear();
    }
    function paint(color){
      // The A2 arms use four stable powder finishes. Keep their authored CPU
      // pixels in this engine only; all textures are owned by each new scene.
      const key=paintSources?color+':'+rnd.state():null;
      let source=paintSources?.get(key);
      if(source)rnd.skip(source.randomCalls);
      else{
        const c=surface('powder',rnd),ctx=c.getContext('2d');
        const dust=560,patinaSpots=65,detailSide=128;
        for(let j=0;j<dust;j++){
          ctx.fillStyle=j<420?'#332e241b':'#69615510';
          ctx.fillRect(rnd()*512,rnd()*512,rnd()**4*9+.34,rnd()*1.53);
        }
        for(let k=0;k<patinaSpots;k++){
          const x=rnd()*512,y=rnd()*512,r=4+rnd()**3*61;
          const patina=ctx.createRadialGradient(x,y,0,x,y,r);
          patina.addColorStop(0,'#63513a18');patina.addColorStop(1,'#63513a00');
          ctx.fillStyle=patina;ctx.fillRect(x-r,y-r,2*r,2*r);
        }
        const sample=new Uint8Array(detailSide**2),grain=new Uint8Array(sample.length*4);
        for(let j=0;j<sample.length;j++){
          sample[j]=Math.floor(127+(rnd()-.5)*26);
          grain.set([255,Math.floor(173+rnd()*43+10*Math.sin(j%128*.19)),255,255],j*4);
        }
        source={c,sample,grain,detailSide,randomCalls:2*textureSide**2+4*dust+3*patinaSpots+2*sample.length};
        if(paintSources&&paintSources.size<4)paintSources.set(key,source);
      }
      const {c,sample,grain,detailSide}=source;
      const tex=makeMap(c);
      // The lacquer colour never doubles as a height map. Both physical maps use linear data.
      function linearMap(data,format){
        const t=new T.DataTexture(data,detailSide,detailSide,format);t.wrapS=t.wrapT=T.RepeatWrapping;
        t.generateMipmaps=true;t.minFilter=T.LinearMipmapLinearFilter;t.magFilter=T.LinearFilter;t.needsUpdate=true;return t;
      }
      return new T.MeshStandardMaterial({color,map:tex,bumpMap:linearMap(sample,T.RedFormat),bumpScale:.002,
        roughnessMap:linearMap(grain,T.RGBAFormat),roughness:.45,metalness:.16,envMapIntensity:1.13});
    }
    const materialMap=(key,norm=false)=>materials.get(key)?.[norm?'normalMap':'map']??null;
    return {box,cyl,beam,sign,shade,tree,finish,rnd,shape:instance,paint,markedVisual,materialMap,b2SlabInk};
  }


  // A small sky dome with a solar disc, horizon haze and cloud bands.
  function sky(scene,radius=670){
    const uniforms={sun:{value:vec()},zenith:{value:new T.Color()},horizon:{value:new T.Color()},nocturne:{value:0}};
    const dome=new T.Mesh(new T.SphereGeometry(radius,48,24),new T.ShaderMaterial({
      side:T.BackSide,depthWrite:false,uniforms,
      vertexShader:`varying vec3 dir;
        void main(){dir=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
      fragmentShader:`varying vec3 dir; uniform vec3 sun,zenith,horizon; uniform float nocturne;
        float hash(vec2 p){return fract(sin(dot(p,vec2(113.2,63.8)))*48193.123);}
        float n(vec2 p){vec2 u=fract(p),b=floor(p); u=u*u*(3.-2.*u);
          return mix(mix(hash(b),hash(b+vec2(1,0)),u.x),mix(hash(b+vec2(0,1)),hash(b+1.),u.x),u.y);}
        void main(){
          vec3 d=normalize(dir);float y=max(.0,d.y); float ss=max(dot(d,sun),0.);
          vec3 c=mix(horizon,zenith,pow(y,.54));vec2 p=d.xz/max(.07,y)*1.7;
          float noise=.55*n(p)+.27*n(p*2.2)+.13*n(p*4.6)+.05*n(p*9.);
          c=mix(c,mix(vec3(1.,.96,.89),vec3(.017,.023,.042),nocturne),smoothstep(.53,.85,noise)*smoothstep(.0,.22,y)*.67);
          c+=vec3(1.,.73,.43)*(.38*pow(ss,19.)+1.6*pow(ss,380.)+4.*pow(ss,6100.))*(1.-nocturne);
          gl_FragColor=vec4(c,1.);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`
    }));
    dome.renderOrder=-1;dome.name='outer-sky-dome';scene.add(dome);
    return uniforms;
  }
  function surroundings(api,scene,includeHorizon=true){
    const {box,tree,rnd}=api;
    box(0,-.19,0,190,.38,125,'cement');
    box(0,-.51,0,1100,.62,1100,'grass');
    for(const s of [-1,1]){
      for(let z=-55;z<=55;z+=10)tree(s*91.1,z,.81+rnd()*.38);
      for(let x=-82;x<=82;x+=9)if(Math.abs(x)>18){
        // Keep the broadleaf in the planting strip, out of the gate sign plinth.
        const shift=s===1&&x===-19;
        tree(shift?-23.6:x,shift?54.35:s*59.6,.75+rnd()*.4);
      }
      for(const z of [-40,-32,-24])tree(s*28.5,z,.71);
    }
    for(const x of [-62,-48,-32,-18,18,33,48,60])tree(x,3,.73);
    for(let i=0;i<110;i++){
      const a=i*2.4;
      const x=Math.sin(a)*(101+rnd()*34),z=Math.cos(a)*(97+rnd()*23);
      if((Math.abs(x)>96||Math.abs(z)>85)&&Math.abs(z-78)>10){
        const scale=.92+rnd()*.93;
        const reserved=Math.abs(z+75)<7||(Math.abs(z+138)<23&&Math.abs(x)<109)||(Math.abs(Math.abs(x)-56)<7&&z< -73);
        if(!reserved)tree(x,z,scale);else for(let k=0;k<46;k++)rnd();
      }
    }
    // Two continuous low ridge layers beyond the industrial buildings,
    // rather than overlapping ellipsoids that can engulf distant roofs.
    if(!includeHorizon)return;
    for(let i=0;i<72;i++)rnd();
    const createRidge=(radius,width,height,seed,color)=>{
      const steps=144,rings=9,g=new T.BufferGeometry(),points=[],faces=[];
      for(let j=0;j<=rings;j++){
        const q=j/rings;
        for(let i=0;i<=steps;i++){
          const a=i*2*Math.PI/steps;
          const crown=.34+.21*Math.sin(3*a+seed)+.21*Math.sin(5*a-.7*seed)
                       +.14*Math.sin(7*a+.5*seed)+.10*Math.sin(13*a+2*seed);
          const slope=Math.sin(Math.PI*q)**1.48;
          const r=radius+(q-.5)*width+(5+10*q)*Math.sin(4*a+seed)+8*Math.cos(2*a-seed);
          const y=-2+slope*(height*(.32+Math.max(0,crown))+3*Math.sin(a*23+seed));
          points.push(Math.sin(a)*r,y,Math.cos(a)*r);
          if(i>0&&j>0){
            const d=j*(steps+1)+i,a0=d-(steps+1)-1;
            faces.push(a0,d,a0+1,a0,d-1,d);
          }
        }
      }
      g.setAttribute('position',new T.Float32BufferAttribute(points,3));g.setIndex(faces);
      g.computeVertexNormals();
      const hill=new T.Mesh(g,new T.MeshLambertMaterial({color,side:T.DoubleSide}));
      registerWalkCameraTerrainCore(hill);
      hill.receiveShadow=false;scene.add(hill);
    };
    createRidge(398,138,57,.7,0x61766b);
    createRidge(546,164,78,2.1,0x798a7d);
  }
  // Only the opted-in room's backward window. It uses the same actual campus
  // builders and labelling/UV coordinate frame, not a distant lobby picture.
  // It is composed after static collision and cue binding, as a separate
  // render-only group. Neither occupancy nor any doorway is derived from it.
  function staffExteriorView(scene,hall,halls,notify,windowReuse=null,finishSource=null){
    const a2=hall.code==='A2';
    // Beyond A2's retained eight-metre apron only. The actual west B1/east B2
    // shells, foreground lanes and gate axis are visible through the open leaf.
    const area=a2?[-29,42,hall.z+hall.d/2+8,64]:
      hall.code==='A1'?[-109,-30,hall.z+hall.d/2+3.50,64]:
      hall.code==='B1'?[-111,-16,hall.z+hall.d/2+3.50,114]:
      hall.code==='B2'?[-22,57,hall.z+hall.d/2+2.50,84]:
      hall.code==='A3'?[18,70,hall.z+hall.d/2+3.50,62]:null;
    if(!area)return;
    const a1WalkCentre=hall.code==='A1'?hall.x-hall.w/2+hall.w/10:null;
    const a3WalkCentre=hall.code==='A3'?hall.x-hall.w/2+hall.w/10:null;
    const b2WalkCentre=hall.code==='B2'?hall.x-hall.w*3/7:null;
    const [left,right,near,far]=area,
      part=new T.Group(),api=kit(part,false,notify,null,windowReuse),min=new T.Vector3(),max=new T.Vector3(),
      bounds=new T.Box3(),xf=new T.Matrix4(),q=new T.Quaternion(),e=new T.Euler();
    part.name='staff-outdoor-render-only:'+hall.code;
    part.userData.staffOutdoorRenderOnly=true;
    // Keep authored world coordinates inside instanceMatrix: the yard shaders
    // use world-metre UVs. Only the completed group moves to the hall origin.
    part.position.set(-hall.x,0,-hall.z);
    // Render a bounded subset of the actual far world with its original
    // angular projection; never change hallway camera far or collision.
    const farPart=a2?new T.Group():null;
    const farKit=farPart?kit(farPart,false,notify):null;
    const farCity=(x,z)=>a2&&x>=-76&&x<=124&&z>=188&&z<=316;
    const visible=(x0,x1,z0,z1)=>x1>=left&&x0<=right&&z1>=near&&z0<=far;
    const overlaps=(x,z,rx,rz)=>visible(x-rx,x+rx,z-rz,z+rz);
    const flat=(x,z,w,d,start=near)=>{
      const a=Math.max(left,x-w/2),b=Math.min(right,x+w/2),c=Math.max(start,z-d/2),d1=Math.min(far,z+d/2);
      return a<b&&c<d1?[(a+b)/2,(c+d1)/2,b-a,d1-c]:null;
    };
    // A3's two existing approach bollards sit before the general yard crop.
    const a3WayPost=(x,z)=>a3WalkCentre!==null&&
      Math.abs(Math.abs(x-a3WalkCentre)-1.12)<1e-8&&Math.abs(z-(near-.71))<1e-8;
    const b1Front=hall.code==='B1'?hall.z+hall.d/2:null,b1ApronShadow='B1 apron / sunset receiver';
    const b1WalkCentre=hall.x-hall.w*5/12;
    function b1WalkJoin(x,y,z,w,h,d,m){
      if(b1Front===null)return false;
      const t=z-b1Front,at=(a,b)=>Math.abs(a-b)<1e-8;
      const lo=Math.max(left,x-w/2),hi=Math.min(right,x+w/2);
      const box=(a,b,c,e)=>{if(a<b&&c<e)api.markedVisual(b1ApronShadow,()=>api.box((a+b)/2,y,(c+e)/2,b-a,h,e-c,m));};
      if(m==='walk'&&y===.026&&h===.012&&w>50&&at(t,3.75)&&at(d,1.4)){
        // Keep the actual transverse path. The fixed local prefix already
        // supplies its centre to t=3.30; trim that overlap from the copy.
        const join=b1Front+3.30,head=z-d/2,tail=Math.min(far,z+d/2);
        box(lo,hi,join,tail);
        box(lo,Math.min(hi,b1WalkCentre-.825),head,join);
        box(Math.max(lo,b1WalkCentre+.825),hi,head,join);
        return true;
      }
      if(d===.08&&y===.033&&h===.009&&(w>50&&at(t,3)||
          w===1.65&&at(x,b1WalkCentre)&&(at(t,2.45)||at(t,3.10)))){
        // These are the three already authored transverse edge marks.
        box(lo,hi,z-d/2,Math.min(far,z+d/2));
        return true;
      }
      return false;
    }
    const keep={
      ...api,
      box(x,y,z,w,h,d,m,rx=0,ry=0,rz=0){
        if(farCity(x,z)){farKit.box(x,y,z,w,h,d,m,rx,ry,rz);return;}
        if(Math.abs(rx)+Math.abs(ry)+Math.abs(rz)<1e-8){
          if(b1WalkJoin(x,y,z,w,h,d,m))return;
          // Crop actual rectangular soil, crosswalk or road sections even
          // when their authoring pivot is on the far side of the park.
          if(y+h/2<=.18&&h<=.65){
            // Match the original A1 pedestrian link at the local seam.
            // Its in-room surface ends at t=3.30, and the original two
            // yard edge lines begin at t=2.50. Clip their existing copies
            // separately; never extend the preview's ground or other rooms.
            let start=near;
            if(a1WalkCentre!==null&&z-d/2<near&&z+d/2>near){
              const dx=Math.abs(x-a1WalkCentre);
              if(m==='walk'&&w===1.65&&dx<1e-8)start=near-.20;
              else if(w===.08&&y===.033&&h===.009&&Math.abs(dx-(1.65/2+.05))<1e-8)start=near-1;
            }
            if(a3WalkCentre!==null&&z-d/2<near&&z+d/2>near){
              const dx=Math.abs(x-a3WalkCentre);
              if((m==='walk'&&w===1.65&&dx<1e-8)||
                 (w===.08&&y===.033&&h===.009&&Math.abs(dx-(1.65/2+.05))<1e-8))start=near-1;
            }
            // This original transverse paint edge is immediately before
            // the B2 crop. Keep it at the same height as in the full yard.
            if(b2WalkCentre!==null&&m==='#c8c4ae'&&w===1.65&&d===.08&&y===.033&&h===.009&&
               Math.abs(x-b2WalkCentre)<1e-8&&Math.abs(z-(near-.05))<1e-8)start=z-d/2;
            const p=flat(x,z,w,d,start);
            const campusSlab=x===0&&z===0&&y===-.19&&w===190&&h===.38&&d===125&&m==='cement';
            if(p){
              const base=()=>api.box(p[0],y,p[1],p[2],h,p[3],m);
              if(b1Front!==null&&campusSlab)api.markedVisual(b1ApronShadow,base);
              else if(a3WalkCentre!==null&&campusSlab){
                // A3 shows the exact same ground across its door. Keep the
                // uncut slab's metre-grid origin on just this cropped top.
                const slab=new T.BoxGeometry(),uv=slab.attributes.uv,n=slab.attributes.normal;
                slab.name='A3 staff view / original campus slab UV';
                const u=(p[0]-p[2]/2-(x-w/2))/p[2],v=(z+d/2-(p[1]+p[3]/2))/p[3];
                for(let j=0;j<uv.count;j++)if(n.getY(j)>.5)uv.setXY(j,uv.getX(j)+u,uv.getY(j)+v);
                api.shape(slab,p[0],y,p[1],p[2],h,p[3],m);
              }else base();
            }
            if(p&&a3WalkCentre!==null&&campusSlab){
              // Continue the original slab beside the true A3 door's
              // 9.8 m underlay. Only the near surface, not the surroundings.
              const apronSide=new T.PlaneGeometry();
              apronSide.name='A3 door / original apron side continuation';
              apronSide.userData.doorFinishOnly=true;
              apronSide.userData.a3FootingFacing=true;
              for(const [a,b] of [[a3WalkCentre-7.6,a3WalkCentre-4.9],[a3WalkCentre+4.9,a3WalkCentre+7.6]])
                api.shape(apronSide,(a+b)/2,y+h/2,near-1.75,b-a,3.50,1,m,-Math.PI/2);
            }
          }else if(overlaps(x,z,w/2,d/2))api.box(x,y,z,w,h,d,m);
          return;
        }
        const r=Math.hypot(w,h,d)/2;
        if(overlaps(x,z,r,r))api.box(x,y,z,w,h,d,m,rx,ry,rz);
      },
      cyl(x,y,z,r,h,m,rx=0,ry=0,rz=0,top=r,n=12){
        if(farCity(x,z)){farKit.cyl(x,y,z,r,h,m,rx,ry,rz,top,n);return;}
        const span=Math.max(r,top)+(Math.abs(rx)+Math.abs(rz)>1e-6?h/2:0);
        const a3Post=a3WayPost(x,z)&&((r===.084&&h===.972&&y===.486)||
          (r===.142&&h===.132&&y===.066)||(r===.088&&h===.085&&(y===.49||y===.78)));
        if(a3Post||overlaps(x,z,span,span))api.cyl(x,y,z,r,h,m,rx,ry,rz,top,n);
      },
      beam(x,y,z,X,Y,Z,r,m){
        if(visible(Math.min(x,X)-r,Math.max(x,X)+r,Math.min(z,Z)-r,Math.max(z,Z)+r))
          api.beam(x,y,z,X,Y,Z,r,m);
      },
      sign(x,y,z,w,h,text,bg,fg,ry=0){
        // Distant lettering outside this inspection window contributes no new
        // legible information but would allocate per-sign unique canvas maps.
        if(a2&&(z>28||w<1.8))return;
        if(overlaps(x,z,w/2,w/2))api.sign(x,y,z,w,h,text,bg,fg,ry);
      },
      shade(x,z,w,d,o,y){
        const start=a3WayPost(x,z)&&w===.73&&d===.65&&y===.041?z-d/2:near;
        const p=flat(x,z,w,d,start);
        if(p)api.shade(p[0],p[1],p[2],p[3],o,y);
      },
      tree(x,z,s=1){
        if(overlaps(x,z,3.90*s,3.90*s))api.tree(x,z,s,a2,a2&&x===18&&z===3);
        else for(let n=0;n<46;n++)api.rnd();
      },
      shape(geo,x,y,z,w,h,d,m,rx=0,ry=0,rz=0){
        if(!geo.boundingBox)geo.computeBoundingBox();
        q.setFromEuler(e.set(rx,ry,rz));xf.compose(min.set(x,y,z),q,max.set(w,h,d));
        bounds.copy(geo.boundingBox).applyMatrix4(xf);
        if(!visible(bounds.min.x,bounds.max.x,bounds.min.z,bounds.max.z))return;
        const P=geo.attributes.position;
        // The one massive authored verge aggregate combines plant beds from
        // the entire campus. Retain just original triangles in this window;
        // no UV, normals, material or positions are invented or rewritten.
        if(P&&geo.index&&P.count>2400&&(bounds.max.x-bounds.min.x>52||bounds.max.z-bounds.min.z>48)){
          const pos=Array.from({length:P.count},(_,i)=>new T.Vector3().fromBufferAttribute(P,i).applyMatrix4(xf));
          const use=[],I=geo.index;
          for(let j=0;j<I.count;j+=3){
            const a=I.getX(j),b=I.getX(j+1),c=I.getX(j+2),A=pos[a],B=pos[b],C=pos[c];
            if(visible(Math.min(A.x,B.x,C.x),Math.max(A.x,B.x,C.x),Math.min(A.z,B.z,C.z),Math.max(A.z,B.z,C.z)))
              use.push(a,b,c);
          }
          if(!use.length)return;
          const sliced=new T.BufferGeometry();sliced.name=geo.name;
          for(const [key,value] of Object.entries(geo.attributes))sliced.setAttribute(key,value);
          sliced.setIndex(use);
          api.shape(sliced,x,y,z,w,h,d,m,rx,ry,rz);
        }else api.shape(geo,x,y,z,w,h,d,m,rx,ry,rz);
      }
    };
    const neighbors=halls.filter(h=>h!==hall&&overlaps(h.x,h.z,h.w*.5+2.5,h.d*.5+3.5));
    surroundings(keep,part,false);buildHalls(keep,neighbors);buildYard(keep,halls,hall.code==='A3'?visible:null,finishSource?.registrationTile?finishSource:null);
    api.finish();
    if(a2){
      // The old low-detail apron vista remains available on an incomplete
      // build. Never substitute an empty yard or change walking support.
      if(neighbors.length!==2||part.children.length<8||!part.children.every(o=>o.isMesh)){
        return null;
      }
      for(const node of part.children)node.frustumCulled=true;
    }
    // Same campus day/sunset sky shader, kept on the near side of the indoor
    // camera far clip and behind all opaque building/yard geometry.
    sky(part,75);
    const shell=part.getObjectByName('outer-sky-dome');shell.name='staff-door-sky';
    if(farKit){
      farKit.finish();
      farPart.name='A2 door / bounded actual south skyline';
      const finishes=new Set();
      const atmosphere={colour:{value:new T.Color(0xc9dfec)},density:{value:.00148},keyGain:{value:3.46/7.65}};
      part.userData.farA2Backdrop=farPart;
      part.userData.farA2Atmosphere=atmosphere;
      for(const mesh of farPart.children){
        mesh.frustumCulled=false;
        finishes.add(mesh.material);
      }
      for(const mat of finishes){
        const inherited=mat.onBeforeCompile,cache=mat.customProgramCacheKey();
        mat.onBeforeCompile=function(shader,renderer){
          inherited.call(this,shader,renderer);
          shader.uniforms.farA2Fog=atmosphere.colour;
          shader.uniforms.farA2Density=atmosphere.density;
          shader.uniforms.farA2Direct=atmosphere.keyGain;
          shader.fragmentShader=shader.fragmentShader.replace('#include <common>',`#include <common>
            uniform vec3 farA2Fog;uniform float farA2Density;uniform float farA2Direct;
          `).replace('#include <lights_fragment_end>',`#include <lights_fragment_end>
            reflectedLight.directDiffuse*=farA2Direct;
            reflectedLight.directSpecular*=farA2Direct;
          `).replace('#include <fog_fragment>',`
            #ifdef USE_FOG
              float h=farA2Density*vFogDepth;
              gl_FragColor.rgb=mix(gl_FragColor.rgb,farA2Fog,1.-exp(-h*h));
            #endif
          `);
          shader.vertexShader=shader.vertexShader.replace('#include <project_vertex>',`#include <project_vertex>
            float farA2Depth=-mvPosition.z;
            if(farA2Depth>82.0){
              float keptDepth=82.0+3.75*(1.0-exp(-(farA2Depth-82.0)/90.0));
              vec4 capped=projectionMatrix*vec4(0.,0.,-keptDepth,1.);
              gl_Position.z=gl_Position.w*capped.z/capped.w;
            }
          `);
        };
        mat.customProgramCacheKey=()=>cache+'|a2-door-actual-south-backdrop-sky';
      }
      shell.material.depthWrite=false;
      part.add(farPart);
    }
    // Retain no preview shadow casters. Only B1's original apron, path
    // and its edge markings can receive the hall's existing sunset shadow.
    const apron=[];
    part.traverse(o=>{if(o.isMesh){
      o.castShadow=false;o.receiveShadow=false;
      if(o.userData.windowLegacy===b1ApronShadow)apron.push(o);
    }});
    if(apron.length)scene.userData.b1ApronShadowReceivers=apron;
    scene.add(part);
    if(farPart){
      farPart.updateWorldMatrix(true,true);
      farPart.userData.sightBounds=new T.Box3().setFromObject(farPart);
    }
    return part;
  }
  function a2BackdropInView(clip,box){
    // The backdrop shader compresses only depth beyond 82m. Preserve the
    // lens's real left/right/top/bottom and near planes, not its 86m far plane.
    for(let i=0;i<6;i++){
      if(i===4)continue;
      const p=clip.planes[i],n=p.normal,lo=box.min,hi=box.max;
      if(n.x*(n.x>0?hi.x:lo.x)+n.y*(n.y>0?hi.y:lo.y)+n.z*(n.z>0?hi.z:lo.z)+p.constant<0)return false;
    }
    return true;
  }

  // Local coordinates for verified real doorway-to-room views only.
  const STAFF_INTERIOR_WINDOW={
    // West pocket: original first CNC row, columns, guardposts and floor
    // viewed through the actual A1 personnel entrance. Not the whole hall.
    A1:{left:-21.63,right:-8.05,rear:-3.85,front:13.66,bottom:-.033,head:9.60},
    // West assembly aisle: retain the authored cabinet, trolley, conveyor
    // start, building frame and floor within the personnel door sightline.
    B1:{left:-27.62,right:-12.85,rear:-4.35,front:12.36,bottom:-.032,head:8.61,
      shellRear:-13.18,shellHead:9.12,concrete:true,westLiner:true},
    B2:{left:-25.76,right:-14.90,rear:-3.45,front:12.83,bottom:-.032,head:8.72,westLiner:true},
    // True A3 front-west foot aisle and first process equipment behind the actual door.
    A3:{left:-21.63,right:-7.3,rear:-3.75,front:13.68,bottom:-.032,head:8.78,concrete:true}
  };
  function a1PreviewNightBounce(part,room,crop){
    // Sample the existing A1 room reflection environment, never the night
    // sky for objects behind its real roof. All these receivers are private
    // to the optional render-only preview; keep the same Three programs.
    let indoorProbe=null,last=null;
    const receivers=new Map();
    part.traverse(o=>{
      const source=o.material;
      if(!o.isMesh||!source?.isMeshStandardMaterial||source.transparent)return;
      let record=receivers.get(source);
      if(!record){
        const mat=source.clone();
        mat.customProgramCacheKey=source.customProgramCacheKey;
        mat.onBeforeCompile=source.onBeforeCompile;
        record={mat,day:source.envMap,gain:source.envMapIntensity};
        receivers.set(source,record);
      }
      o.material=record.mat;
    });
    // A tiny static irradiance tile uses the original forward west strip's
    // coordinates and source cone, for the existing ground patch only.
    // It has no engine light, mutable shadow, collision or extra render pass.
    const x0=Math.max(-room.w/2,crop.left),x1=Math.min(room.w/2,crop.right);
    const z0=Math.max(-room.d/2,crop.rear),z1=Math.min(room.d/2,crop.front);
    const cx=(x0+x1)*.5,cz=(z0+z1)*.5,N=48,pixels=new Uint8Array(N*N*4);
    const fixture=new T.Vector3(-2*room.w/5.4,room.h-1-1.45-.033,2*(room.d-.84)/6);
    const axis=new T.Vector3(-16.77,1.40,6.31).sub(fixture).normalize(),ray=new T.Vector3();
    const ease=(a,b,u)=>{const t=clamp((u-a)/(b-a),0,1);return t*t*(3-2*t);};
    for(let k=0;k<N;k++)for(let i=0;i<N;i++){
      const x=x0+(x1-x0)*(i+.5)/N,z=z1-(z1-z0)*(k+.5)/N;
      ray.set(x-fixture.x,-fixture.y,z-fixture.z);
      const d2=ray.lengthSq();ray.normalize();
      const e=ease(.69,.92,ray.dot(axis))*(1-ease(65,115,d2))*(-ray.y)*Math.min(.76,45/d2);
      const ix=(k*N+i)*4;
      pixels[ix]=Math.round(255*e*.94);pixels[ix+1]=Math.round(255*e*.98);
      pixels[ix+2]=Math.round(255*e);pixels[ix+3]=255;
    }
    const irradiance=new T.DataTexture(pixels,N,N);irradiance.channel=1;
    irradiance.minFilter=irradiance.magFilter=T.LinearFilter;irradiance.needsUpdate=true;
    const map=makeMap(surface('floor',random(19)));map.repeat.set(room.w/7.6,room.d/7.6);
    const geom=new T.PlaneGeometry(x1-x0,z1-z0),p=geom.attributes.position,uv=geom.attributes.uv;
    geom.setAttribute('uv1',uv.clone());
    for(let i=0;i<p.count;i++)uv.setXY(i,(p.getX(i)+cx)/room.w+.5,(p.getY(i)-cz)/room.d+.5);
    // Keep the same A1 finish in daylight; only its blue-hour fill is switched.
    geom.userData.doorFinishOnly=true;
    const slab=new T.Mesh(geom,new T.MeshStandardMaterial({map,lightMap:irradiance,lightMapIntensity:0,roughness:.72,metalness:.046}));
    slab.name='A1 preview / authored slab and static fixture pool';
    slab.position.set(cx,.003,cz);slab.rotation.x=-Math.PI/2;slab.receiveShadow=true;part.add(slab);
    return enabled=>{
      if(enabled===last)return;last=enabled;
      if(enabled&&!indoorProbe){
        indoorProbe=environment(true);
        // The optional map may be unbound again when leaving in day mode.
        part.parent?.userData.artEnvironments?.push(indoorProbe);
      }
      slab.material.lightMapIntensity=enabled?3.0:0;
      for(const {mat,day,gain} of receivers.values()){
        mat.envMap=enabled?indoorProbe:day;
        mat.envMapIntensity=enabled?gain*1.15:gain;
      }
    };
  }
  function staffInteriorView(scene,entry,options,notify){
    const room=entry.hall,crop=STAFF_INTERIOR_WINDOW[entry.d.code];
    const part=new T.Group(),bounds=new T.Box3();
    part.name='staff-interior-render-only:'+room.code;
    part.userData.staffInteriorRenderOnly=true;
    part.position.set(room.x,0,room.z);
    let shell=true,westLiner=null,b1Head=null,b1HeadMesh=null,keepB1RearCabinet=false;
    const accept=(g,matrix,material)=>{
      if(g===b1HeadMesh||keepB1RearCabinet&&g.type!=='PlaneGeometry')return true;
      if(!g.boundingBox)g.computeBoundingBox();
      bounds.copy(g.boundingBox).applyMatrix4(matrix);
      if(shell&&room.code==='B1'&&options.b1TeachingPortal===true&&g.type==='BoxGeometry'&&material==='wall'&&
        Math.abs(bounds.min.x-(entry.d.localX-1.242))<.0005&&
        Math.abs(bounds.max.x-(entry.d.localX+1.242))<.0005&&
        Math.abs(bounds.min.z-(entry.d.wallZ-.12))<.0005&&
        Math.abs(bounds.max.z-(entry.d.wallZ+.12))<.0005&&
        Math.abs(bounds.min.y-2.641)<.0005&&Math.abs(bounds.max.y-room.h)<.0005){
        // Keep only the actual B1 transom backing otherwise omitted by the crop.
        b1Head=bounds.clone();
        return false;
      }
      const dadoPaint=typeof material==='string'?material.startsWith('#'):material?.userData?.hallSplash===true;
      if(shell&&crop.westLiner&&g.type==='BoxGeometry'&&dadoPaint&&
        Math.abs(bounds.max.x-(-room.w/2+.33))<.0005&&Math.abs(bounds.min.x-(-room.w/2+.11))<.0005&&
        Math.abs(bounds.min.y)<.0005&&Math.abs(bounds.max.y-2)<.0005&&bounds.max.z-bounds.min.z>room.d-.01){
        // Read the paint and exact extent from the authored west dado box;
        // fail closed if the real room no longer has the same component.
        westLiner={material,y0:bounds.min.y,y1:bounds.max.y,z0:bounds.min.z,z1:bounds.max.z};
      }
      return bounds.max.x>=crop.left&&bounds.min.x<=crop.right&&
        bounds.max.z>=(shell?crop.shellRear??crop.rear:crop.rear)&&bounds.min.z<=crop.front&&
        bounds.max.y>=crop.bottom&&bounds.min.y<=(shell?crop.shellHead??crop.head:crop.head);
    };
    const api=kit(part,true,notify,accept);
    if(room.code==='B1'&&options.b1TeachingPortal===true){
      // Admit the one real rear cabinet seen through the personnel glazing,
      // without extending the crop to its aisle, equipment or wall.
      // Its floor-contact decal stays subject to the existing crop.
      api.withB1DoorRearCabinet=build=>{
        keepB1RearCabinet=true;
        try{build();}finally{keepB1RearCabinet=false;}
      };
    }
    // This is the very same static room builder and its original materials.
    // No employees, live data, captions linked to records, cloned leaves,
    // fake stop-wall, second lighting rig or camera are created.
    interior(api,room,room.code==='B1'||room.code==='B2'?{...options,staffWindowRight:crop.right}:options);
    shell=false;
    if(b1Head){
      const head=b1HeadMesh=new T.BoxGeometry(),p=b1Head.getCenter(vec()),s=b1Head.getSize(vec());
      head.name='B1 original inner transom backing';
      head.userData.doorFinishOnly=true;
      api.shape(head,p.x,p.y,p.z,s.x,s.y,s.z,'wall');
    }
    if(westLiner){
      const {material,y0,y1,z0,z1}=westLiner;
      const rear=Math.max(z0,crop.shellRear??crop.rear),front=Math.min(z1,crop.front);
      // The unchanged .36 m west cladding masks the room's inner dado
      // in B1 and B2. Match its inward face without moving the collider.
      const backing=-room.w*.5+.36;
      const face=new T.PlaneGeometry();face.name=room.code+' west shell inward finish';
      if(room.code==='B2')face.userData.doorFinishOnly=true;
      api.shape(face,backing+.0015,(y0+y1)/2,(rear+front)/2,front-rear,y1-y0,1,material,0,Math.PI/2);
    }
    buildMachines(api,room,{doorPreview:true,staffWindowRight:room.code==='B2'?crop.right:null});
    api.finish();
    if(crop.concrete){
      // Reuse the room's authored dry concrete material and global hall UVs.
      // Clip the same plane to the sightline; a 3 mm render-only offset
      // prevents overdraw against the already physical outdoor ground.
      addDryConcreteSlab(T,part,room);
      const slab=part.getObjectByName('dry-concrete-slab'),g=slab.geometry;
      const p=g.attributes.position,uv=g.attributes.uv;
      for(let i=0;i<p.count;i++){
        const x=clamp(p.getX(i),crop.left,crop.right);
        const y=clamp(p.getY(i),-crop.front,-crop.rear);
        p.setXY(i,x,y);
        uv.setXY(i,x/room.w+.5,y/room.d+.5);
      }
      p.needsUpdate=uv.needsUpdate=true;g.computeBoundingSphere();slab.position.y=.003;
    }
    if(room.code==='A1'){
      const bounce=a1PreviewNightBounce(part,room,crop),glazing=diffuseGlazingCycle(part,room.code);
      part.userData.showBlueHourPool=blue=>{bounce(blue);glazing(blue);};
    }else if(room.code==='B1'||room.code==='B2'||room.code==='A3')part.userData.showBlueHourPool=diffuseGlazingCycle(part,room.code);
    part.traverse(o=>{if(o.isMesh){o.castShadow=false;o.frustumCulled=true;}});
    scene.add(part);
    return part;
  }

  // A ceiling/light-strip environment for steel, glass and varnished bodywork.
  function environment(indoor,night=false){
    const c=document.createElement('canvas');c.width=512;c.height=256;
    const g=c.getContext('2d'),gradient=g.createLinearGradient(0,0,0,256);
    for(const [y,col] of (indoor?[[0,'#c6d3df'],[.35,'#aabec9'],[.48,'#5c6a70'],[.53,'#333f45'],[1,'#728688']]:
      night?[[0,'#172537'],[.46,'#546474'],[.51,'#2a343c'],[1,'#25282b']]:[[0,'#448bce'],[.46,'#f6f3ea'],[.51,'#52655e'],[1,'#978776']]))gradient.addColorStop(y,col);
    g.fillStyle=gradient;g.fillRect(0,0,512,256);
    if(indoor)for(let i=0;i<16;i++){
      g.fillStyle='#fffffa';g.fillRect(i*32,31,4,61);g.fillRect(i*32+4,98,22,9);
      g.fillStyle='#273743';g.fillRect(i*32,95,3,37);
    }
    const tex=makeMap(c);tex.mapping=T.EquirectangularReflectionMapping;return tex;
  }
  // One basin of light from a real, closed warehouse bay's underside.
  // The product is an illustrative optical scene, not a lux/egress report.
  // Fail closed if a future facade no longer physically supports the casing.
  function dockTaskLight(scene,warehouse){
    if(!warehouse||warehouse.code!=='B2')return null;
    const x=warehouse.x-warehouse.w/7,z=warehouse.z+warehouse.d/2+2.04;
    const p=new T.Raycaster(vec(x,4.98,z),vec(0,1,0),0,.32);
    scene.updateMatrixWorld(true);
    const solids=scene.children.filter(o=>o.isMesh&&o.visible&&!o.material?.isShaderMaterial&&
      !o.material?.isMeshBasicMaterial&&!o.material?.transparent);
    const surface=p.intersectObjects(solids,false)[0];
    if(!surface||Math.abs(surface.point.y-5.22)>.015)return null;
    const underside=surface.point.y;
    const casing=new T.Mesh(new T.BoxGeometry(.76,.128,.244),new T.MeshStandardMaterial({
      color:0x353937,metalness:.34,roughness:.68}));
    casing.name='B2-02 canopy | shielded warehouse task-light housing';
    casing.position.set(x,underside-.064,z);
    const diffuser=new T.Mesh(new T.BoxGeometry(.619,.018,.156),new T.MeshStandardMaterial({
      color:0xb0aea5,emissive:0xffe5ca,emissiveIntensity:0,roughness:.63}));
    diffuser.name='B2-02 canopy | recessed optical diffuser';
    diffuser.position.set(x,underside-.132,z-.009);
    // Short range and downward cutoff avoid the street, parked cars and
    // upper sill. The intended beam is on the vacant bay, not through a truck.
    const lamp=new T.SpotLight(0xffe3c4,0,7.3,.53,.79,2);
    lamp.name='B2-02 canopy | illustrative apron task light';
    lamp.position.set(x,underside-.154,z-.009);
    lamp.target.position.set(x,.18,z+.06);
    lamp.visible=false;
    scene.add(casing,diffuser,lamp,lamp.target);
    return {lamp,lens:diffuser.material};
  }

  // One existing pole head lights the first internal crossing after the gate.
  // Reuse its exact outward box face; no new lamp geometry, painted pool,
  // fixture request, or pedestrian/collision state. This is scene illumination.
  function entryCrossingOptic(scene){
    const local=new T.Matrix4(),world=new T.Matrix4();
    const near=(a,b)=>Math.abs(a-b)<.006;
    for(const fixture of scene.children){
      if(!fixture.isInstancedMesh||fixture.geometry?.type!=='BoxGeometry'||
          !fixture.material?.isMeshBasicMaterial||fixture.material.color.getHex()!==0xfffef3)continue;
      fixture.updateWorldMatrix(true,false);
      for(let i=0;i<fixture.count;i++){
        fixture.getMatrixAt(i,local);world.multiplyMatrices(fixture.matrixWorld,local);
        const e=world.elements;
        if(!near(e[12],6.91)||!near(e[13],7.921)||!near(e[14],38)||
          !near(e[0],.69)||!near(e[5],.034)||!near(e[10],.285)||
          [1,2,4,6,8,9].some(k=>Math.abs(e[k])>.002))continue;
        const light=new T.SpotLight(0xf1e9dd,0,14.0,.49,.76,2);
        light.name='Existing outer gate pole · internal zebra crossing';
        light.position.set(e[12],e[13]-e[5]*.5-.016,e[14]);
        light.target.position.set(2.47,.028,41.09);
        light.visible=false;
        scene.add(light,light.target);
        // A moved/replaced asset does not silently spawn an airborne light.
        return light;
      }
    }
    return null;
  }

  // The A2 yard can already see the room through the open A2-02 mouth.
  // Match these same authored fixture positions in both scene coordinate spaces.
  const a2FixtureLayout=hall=>{
    const bay=(hall.d-.84)/6,underside=hall.h-1-1.45-.030;
    return [
      ['rear aisle',0,-bay,38,185,.54],
      ['front aisle',0,bay,28,190,.48],
      ['loading bay',hall.w/5.4,2*bay,48,258,.54],
    ].map(([name,x,z,day,blue,angle])=>({name,x,y:underside,z,day,blue,angle}));
  };

  function diffuseGlazingCycle(scene,code){
    // Daylight glazing is not an electric strip. Match the in-hall view
    // and trimmed doorway preview without changing either lighting rig.
    const name=code==='A1'||code==='A2'?code+' daylight glazing / optical only':code==='A3'?'A3 side clerestory / optical only':code==='B1'?'B1 roof skylight / optical only':'B2 diffuse skylight / optical only';
    const blueHour=code==='B2'?0x68859b:0xa9b8c6;
    const panes=new Set(scene.children.filter(node=>
      node.isMesh&&node.material?.name===name).map(node=>node.material));
    let lastBlue;
    return blue=>{
      if(lastBlue===blue)return;
      lastBlue=blue;
      for(const pane of panes)pane.color.set(blue?blueHour:0xfffef3);
    };
  }

  function lighting(scene,hall,halls){
    const inside=!!hall,welding=hall?.code==='A2',machining=hall?.code==='A1';
    const fill=new T.HemisphereLight(0xdfefff,0xb8ae9c,1.8);
    const sun=new T.DirectionalLight(0xffefd6,2.56);
    const back=new T.DirectionalLight(0xccdeff,.62);
    scene.add(fill,sun,sun.target,back);back.position.set(-2,5,-6);
    sun.castShadow=true;
    const span=inside?34:121;
    Object.assign(sun.shadow.camera,{left:-span,right:span,top:span,bottom:-span,near:.2,far:inside?144:500});
    sun.shadow.camera.updateProjectionMatrix();sun.shadow.mapSize.set(2048,2048);sun.shadow.normalBias=inside?.018:.07;
    sun.shadow.bias=inside?-.000075:-.00011;
    const sk=inside?scene.getObjectByName('staff-door-sky')?.material.uniforms:sky(scene);
    const ceiling=[],gate=[];
    const dockLight=!inside?dockTaskLight(scene,halls.find(item=>item.code==='B2')):null;
    const crossing=!inside?entryCrossingOptic(scene):null;
    const a2Preview=!inside?halls.find(item=>item.code==='A2'):null;
    if(a2Preview){
      // Only the visible blue-hour room preview needs a matching near-fixture
      // source. Do not dim the yard or change the real room's lighting.
      scene.userData.a2BluePreviewPools=a2FixtureLayout(a2Preview).filter(fi=>fi.name!=='rear aisle').map(fi=>{
        const lamp=new T.SpotLight(0xfff2e0,0,24,fi.angle,.59,2);
        lamp.name='A2 existing ceiling strip · door preview · '+fi.name;
        lamp.visible=false;
        lamp.position.set(a2Preview.x+fi.x,fi.y,a2Preview.z+fi.z);
        lamp.target.position.set(lamp.position.x,0,lamp.position.z);
        scene.add(lamp,lamp.target);
        return {lamp,power:fi.blue};
      });
    }
    if(!inside){
      // Concealed canopy pool, registration task fill and a separate roadside
      // canopy fixture. These act on real meshes, never paint light onto the ground.
      // Mounts are higher than the pedestrian survey volume and never support it.
      const trim=new T.MeshStandardMaterial({color:0x33383b,metalness:.38,roughness:.73});
      const diffuser=new T.MeshStandardMaterial({color:0xb7b3a8,emissive:0xffedd3,emissiveIntensity:0,roughness:.68});
      const smallPlate=new T.BoxGeometry(.195,.044,.152);
      for(const [x,y,z,tx,ty,tz,tint,power,distance,angle] of [
        [-12.07,2.955,59.56,-12.77,.12,61.12,0xffc894,105,8.9,.70],
        [-8.84,2.955,59.56,-9.23,.53,60.40,0xffdfb7,48,5.8,.51],
        [-11.92,2.655,57.54,-11.77,1.15,58.28,0xffeacb,85,3.77,.93],
        [-3.42,5.535,60.43,-3.95,.05,64.73,0xe6edff,334,14,.59],
      ]){
        const light=new T.SpotLight(tint,0,distance,angle,.72,2);light.visible=false;
        light.position.set(x,y-.065,z);light.target.position.set(tx,ty,tz);
        const plate=new T.Mesh(smallPlate,diffuser);plate.position.set(x,y-.023,z);
        // The roadside optic is already set into the original canopy lens.
        const recess=x===-3.42&&scene.children.some(o=>o.geometry?.name==='Gate01 roof / Lens');
        if(recess){
          light.position.set(-3.734,5.488,60.707);
          plate.position.set(-3.734,5.512,60.707);plate.scale.y=.014/.044;
          scene.add(light,light.target,plate);gate.push({light,power:308});
        }else{
          const casing=new T.Mesh(new T.BoxGeometry(.249,.054,.205),trim);casing.position.set(x,y+.015,z);
          scene.add(light,light.target,plate,casing);gate.push({light,power});
        }
      }
      scene.userData.gateDiffuser=diffuser;
    }
    if(inside){
      if(welding){
        // Localized pools beneath three existing paired LED strips.
        // Match the mounting grid in factory-hall.js (not the daylight skylights);
        // the effective origin sits just below each pair of diffusers. These
        // are scene lights, not an engineering illumination simulation.
        for(const fi of a2FixtureLayout(hall)){
          const lamp=new T.SpotLight(0xfff2e0,fi.day,24,fi.angle,.59,2);
          lamp.name='A2 ceiling strip · '+fi.name;
          lamp.position.set(fi.x,fi.y,fi.z);
          lamp.target.position.set(fi.x,0,fi.z);
          scene.add(lamp,lamp.target);
          ceiling.push({lamp,dayPower:fi.day,duskPower:fi.blue});
        }
        // Local light at W-01 and its rear neighbour, below the extraction canopies.
        for(const [z,power] of [[5.28,22],[-1.05,8]]){
          const work=new T.SpotLight(0xffeed7,power*1.45,5.7,1.095,.61,2);
          // Approximate W-01's aisle-facing strip just below the actual hood.
          if(z>0){
            work.position.set(3.385,4.55,z+.78);work.target.position.set(5.18,1.22,z);
          }else{
            work.position.set(4.96,4.49,z-.52);work.target.position.set(5.12,1.1,z);
          }
          scene.add(work,work.target);
        }
      }else if(hall.code==='B2'){
        // Warehouse LED strips use the same roof grid as the A2 panels.
        // Keep the service and vehicle areas unchanged; these fixtures are
        // visual-only and target floor on the pedestrian side.
        const bay=(hall.d-.84)/6,underside=hall.h-1-1.45-.030;
        for(const [name,z,tx,dz,dayPower,duskPower] of [
          ['rear aisle',-bay,-.27,-.21,31,132],
          ['front aisle',bay,.63,.46,41,185],
        ]){
          const lamp=new T.SpotLight(0xffead3,dayPower,22,.51,.68,2);
          lamp.name='B2 ceiling strip · '+name;
          lamp.position.set(0,underside,z);
          lamp.target.position.set(tx,0,z+dz);
          scene.add(lamp,lamp.target);
          ceiling.push({lamp,dayPower,duskPower});
        }
      }else{
        // Legacy fill stays unchanged in the other halls.
        for(const z of [-7,6]){
          const lamp=new T.PointLight(0xffeedb,31,22,2);
          lamp.position.set(0,5.9,z);scene.add(lamp);
        }
      }
      if(machining){
        // Mount under the front MC01 housing, aimed toward the observer's
        // tablet/upper body and steel panel screw ledge, not into the aisle.
        // New visible assembly is well above the walk volume.
        const caseMat=new T.MeshStandardMaterial({color:0x343a3f,metalness:.45,roughness:.64});
        const glassMat=new T.MeshStandardMaterial({color:0xbcb6aa,emissive:0xffe6ca,emissiveIntensity:.72,roughness:.58});
        const attach=(g,m,x,y,z)=>{
          const obj=new T.Mesh(g,m);obj.position.set(x,y,z);scene.add(obj);return obj;
        };
        attach(new T.BoxGeometry(.322,.045,.361),caseMat,7.340,2.557,6.684);
        attach(new T.BoxGeometry(.274,.067,.105),caseMat,7.340,2.518,6.854);
        attach(new T.BoxGeometry(.230,.005,.066),glassMat,7.340,2.483,6.864);
        const work=new T.SpotLight(0xffe3c0,15,4.1,.82,.84,2);
        work.position.set(7.340,2.473,6.882);
        work.target.position.set(7.23,1.237,7.32);
        scene.add(work,work.target);
        ceiling.push({lamp:work,dayPower:17,duskPower:31});
        // Existing real inner diffuser: same idle machine state, constrained
        // light cone on the manufactured fixture and non-moving spindle.
        const inspectionFill=new T.SpotLight(0xffedd9,5.4,1.73,.67,.81,2);
        inspectionFill.position.set(4.669,2.289,6.137);
        inspectionFill.target.position.set(5.375,1.431,6.071);
        scene.add(inspectionFill,inspectionFill.target);
        ceiling.push({lamp:inspectionFill,dayPower:5.4,duskPower:9.1});
      }
      if(hall.code==='B1'){
        // L01 existing aisle-side bench luminaire y=2.643, x=4.539-.974,
        // z=6.311 (factory-machines). No light or material gets removed.
        const work=new T.SpotLight(0xfff5e5,6,4.2,.82,.64,2);
        work.name='B1 L01 fitted task light';
        work.position.set(3.565,2.625,6.311);
        work.target.position.set(2.59,1.16,5.64);
        scene.add(work,work.target);
        ceiling.push({lamp:work,dayPower:6,duskPower:11});
      }
    }
    const dayEnv=environment(inside),glazing=hall?.code==='A1'||hall?.code==='A2'||hall?.code==='B1'||hall?.code==='B2'||hall?.code==='A3'?diffuseGlazingCycle(scene,hall.code):null;
    let nightEnv=null;
    scene.environment=dayEnv;
    scene.userData.artEnvironments=[dayEnv];
    return period=>{
      const night=period==='blue-hour',am=period==='dawn',pm=period==='sunset',day=!am&&!pm&&!night;
      for(const o of scene.userData.b1ApronShadowReceivers??[])o.receiveShadow=pm;
      glazing?.(night);
      if(night&&!inside&&!nightEnv){nightEnv=environment(false,true);scene.userData.artEnvironments.push(nightEnv);}
      scene.environment=night&&!inside?nightEnv:dayEnv;
      for(const {light,power} of gate){light.visible=night;light.intensity=night?power:0;}
      if(crossing){crossing.visible=night;crossing.intensity=night?185:0;}
      if(scene.userData.gateDiffuser)scene.userData.gateDiffuser.emissiveIntensity=night?1.25:0;
      if(dockLight){
        dockLight.lamp.visible=night;dockLight.lamp.intensity=night?78:0;
        dockLight.lens.emissiveIntensity=night?1.42:0;
      }
      // All doorways face +Z, so a time change uses the same sun in both scenes.
      const vecSun=vec(am?-1:pm?1:-.168,am?.39:pm?.355:1.12,am?.26:pm?-.21:.24).normalize();
      sun.position.copy(vecSun).multiplyScalar(inside?66:212);
      sun.color.set(am?0xffdeb2:pm?0xffb475:0xfff1db);
      sun.intensity=night?(inside?1.8:.31):inside?(day?7.65:am?8.8:13):(day?3.46:am?3.98:4.82);
      fill.color.set(night?0x8eafd3:pm?0xb9d4fc:am?0xd9eaff:0xdfedff);fill.intensity=night?(inside?.62:.38):inside?(day?.58:pm?.46:.59):day?1.04:.7;
      if(welding){
        fill.intensity*=.395;fill.groundColor.set(0xa58f73);
      }else if(hall?.code==='B2'&&night){
        fill.intensity*=.58;
      }
      for(const {lamp,dayPower,duskPower} of ceiling){
        lamp.intensity=night||pm?duskPower:am?(dayPower+duskPower)*.33:dayPower;
      }
      back.intensity=night?(inside?.17:.075):welding?.06:inside?.17:day?.25:.12;
      // Keep a visible layer of haze beyond the site, but separate the far
      // daylight roofs and low ridge from the bright horizon. Night, dawn,
      // sunset and indoor optical matching keep their original densities.
      scene.fog=inside?new T.FogExp2(night?0x405568:pm?0xfbd0b5:0xc9dfeb,.009):new T.FogExp2(night?0x5f7289:pm?0xffd4ae:am?0xf9ece0:0xc9dfec,night?.00215:day?.00148:.00255);
      if(inside)scene.background=scene.fog.color;
      if(welding)scene.fog.density=.0048;
      const backdrop=scene.userData.a2YardContinuation?.userData.farA2Atmosphere;
      if(backdrop){
        backdrop.colour.value.set(night?0x5f7289:pm?0xffd4ae:am?0xf9ece0:0xc9dfec);
        backdrop.density.value=night?.00215:day?.00148:.00255;
        backdrop.keyGain.value=(night?.31:day?3.46:am?3.98:4.82)/(night?1.8:day?7.65:am?8.8:13);
      }
      if(sk){
        sk.sun.value.copy(vecSun);sk.nocturne.value=night?1:0;sk.zenith.value.set(night?'#273955':pm?'#606e98':am?'#628bbc':'#458acd');
        if(inside)sk.horizon.value.set(night?0x5f7289:pm?0xffd4ae:am?0xf9ece0:0xc9dfec);
        else sk.horizon.value.copy(scene.fog.color);
      }
    };
  }
  // Mirror the scene into a low-resolution, mipmapped buffer. The rough
  // epoxy floor samples a blurred level, with a stronger grazing reflection.
  // Four unchanged architectural pigments. Store mask coverage by channel,
  // without premultiplied colour halos, texture assets or overlapping faces.
  const A1_PAINT_PIGMENTS=['#f8b718','#edb441','#e3e3d4','#e9eadf'];
  function a1FloorMask(hall,marks){
    const width=2048,height=1344,c=document.createElement('canvas');
    c.width=width;c.height=height;
    const ctx=c.getContext('2d'),rgba=new Uint8Array(width*height*4);
    for(let channel=0;channel<A1_PAINT_PIGMENTS.length;channel++){
      ctx.setTransform(1,0,0,1,0,0);ctx.clearRect(0,0,width,height);
      const scaleX=width/hall.w,scaleZ=height/hall.d;
      ctx.setTransform(scaleX,0,0,scaleZ,width/2,height/2);
      ctx.fillStyle='#ffffff';
      let minX=Infinity,minZ=Infinity,maxX=-Infinity,maxZ=-Infinity,hasInk=false;
      for(const [x,z,w,d,color,yaw] of marks){
        if(color!==A1_PAINT_PIGMENTS[channel])continue;
        ctx.save();ctx.translate(x,z);ctx.rotate(-yaw);ctx.fillRect(-w/2,-d/2,w,d);ctx.restore();
        hasInk=true;
        const cos=Math.abs(Math.cos(yaw)),sin=Math.abs(Math.sin(yaw));
        const rx=(Math.abs(w)*cos+Math.abs(d)*sin)*.5,rz=(Math.abs(w)*sin+Math.abs(d)*cos)*.5;
        minX=Math.min(minX,x-rx);maxX=Math.max(maxX,x+rx);
        minZ=Math.min(minZ,z-rz);maxZ=Math.max(maxZ,z+rz);
      }
      if(!hasInk)continue;
      // Read back only the drawn mark bounds, padded by two pixels for
      // antialiasing. The untouched bytes of this channel are already zero.
      const bounded=[minX,minZ,maxX,maxZ,scaleX,scaleZ].every(Number.isFinite)&&scaleX>0&&scaleZ>0;
      const left=bounded?Math.max(0,Math.floor(minX*scaleX+width/2)-2):0;
      const right=bounded?Math.min(width,Math.ceil(maxX*scaleX+width/2)+2):width;
      const top=bounded?Math.max(0,Math.floor(minZ*scaleZ+height/2)-2):0;
      const bottom=bounded?Math.min(height,Math.ceil(maxZ*scaleZ+height/2)+2):height;
      const readWidth=right-left,readHeight=bottom-top;
      if(readWidth<=0||readHeight<=0)continue;
      const pixels=ctx.getImageData(left,top,readWidth,readHeight).data;
      // Actual slab UV v=0 corresponds with world +Z. Explicit row order
      // keeps the paint matching original signed shape transforms.
      for(let r=0;r<readHeight;r++){
        const from=r*readWidth*4+3,to=((height-1-top-r)*width+left)*4+channel;
        for(let i=0;i<readWidth;i++)rgba[to+i*4]=pixels[from+i*4];
      }
    }
    const t=new T.DataTexture(rgba,width,height);
    t.generateMipmaps=true;t.minFilter=T.LinearMipmapLinearFilter;
    t.magFilter=T.LinearFilter;t.anisotropy=4;t.needsUpdate=true;return t;
  }
  function polishedFloor(scene,hall,a1Marks=null){
    if(hall.code==='A2'||hall.code==='B1'||hall.code==='A3'||hall.code==='B2')return addDryConcreteSlab(T,scene,hall);
    const target=new T.WebGLRenderTarget(512,256,{generateMipmaps:true,minFilter:T.LinearMipmapLinearFilter});
    const resolution=new T.Vector2(),reflected=new T.PerspectiveCamera();
    const map=makeMap(surface('floor',random(19)));
    map.repeat.set(hall.w/7.6,hall.d/7.6);
    const mat=new T.MeshStandardMaterial({map,roughness:.72,metalness:.046});
    if(hall.code==='A1'){
      mat.normalMap=slabReliefMap(T,hall.w,hall.d);
      mat.normalScale.set(.32,.32);
    }
    const ink=hall.code==='A1'&&a1Marks?.length?a1FloorMask(hall,a1Marks):null;
    // A direct texture property is released by the existing scene disposal.
    if(ink)mat.a1FloorInkTexture=ink;
    const pigments=A1_PAINT_PIGMENTS.map(hex=>new T.Color(hex).toArray().map(v=>v.toFixed(6)).join(','));
    const reflectionWeight={value:1};
    let reflectionRestAt=null,reflectionWasMoving=false;
    mat.onBeforeCompile=shader=>{
      shader.uniforms.mirrorMap={value:target.texture};shader.uniforms.reflectionWeight=reflectionWeight;
      shader.uniforms.viewport={value:resolution};
      if(ink)shader.uniforms.a1FloorInk={value:ink};
      shader.fragmentShader='uniform sampler2D mirrorMap; uniform vec2 viewport; uniform float reflectionWeight;\n'+
        (ink?'uniform sampler2D a1FloorInk;\n':'')+shader.fragmentShader
        .replace('#include <color_fragment>',`#include <color_fragment>
          float lane=1.-smoothstep(1.99,2.,abs((vMapUv.x-${(hall.w/15.2).toFixed(5)})*7.6));
          vec2 m=(vMapUv-vec2(${(hall.w/15.2).toFixed(5)},${(hall.d/15.2).toFixed(5)}))*7.6;
          float traffic=abs(abs(m.x+.046*sin(m.y*.54))-.86);
          float dockRun=abs(abs(m.x-8.8+.08*sin(m.y*.85))-.7);
          float rubber=(1.-smoothstep(.045,.21,traffic))+(1.-smoothstep(.04,.17,dockRun))*
                      (1.-smoothstep(-12.7,-7.,m.y))*${hall.code==='A2'?'1.':'0.'};
          float abrasion=clamp(rubber*(.76+.18*sin(m.y*4.8))+.19*lane,0.,1.);
          diffuseColor.rgb*=mix(vec3(.93,.92,.91),vec3(.33,.58,.52),lane)*(1.-.17*rubber);
          float inkCoverage=0.;
          ${ink?`vec4 s=texture2D(a1FloorInk,vMapUv*vec2(${(7.6/hall.w).toFixed(8)},${(7.6/hall.d).toFixed(8)}));
            inkCoverage=clamp(dot(s,vec4(1.)),0.,1.);
            vec3 pigment=(s.r*vec3(${pigments[0]})+s.g*vec3(${pigments[1]})+s.b*vec3(${pigments[2]})+s.a*vec3(${pigments[3]}));
            // Retain small real floor grain without making white read as green.
            float grain=clamp(dot(diffuseColor.rgb,vec3(.2126,.7152,.0722)),.17,.63);
            diffuseColor.rgb=diffuseColor.rgb*(1.-inkCoverage)+pigment*(.91+.16*grain);
          `:''}`)
        .replace('#include <roughnessmap_fragment>',`#include <roughnessmap_fragment>
          roughnessFactor=mix(mix(.76,.315,abrasion),.86,inkCoverage);`)
        .replace('#include <opaque_fragment>',`vec2 p=gl_FragCoord.xy/viewport;
          vec3 refl=texture2D(mirrorMap,vec2(p.x,1.-p.y),2.3).rgb;
          float fres=pow(1.-clamp(dot(normal,normalize(vViewPosition)),0.,1.),3.);
          outgoingLight=mix(outgoingLight,refl,reflectionWeight*(.02+(.09+.16*fres)*abrasion)*(1.-.69*inkCoverage));
          #include <opaque_fragment>`);
    };
    const floor=new T.Mesh(new T.PlaneGeometry(hall.w,hall.d),mat);
    floor.rotation.x=-Math.PI/2;floor.receiveShadow=true;scene.add(floor);
    if(ink)floor.userData.a1FloorMarks=a1Marks.map(mark=>mark.slice());
    mat.customProgramCacheKey=()=>ink?'a1-actual-floor-marks-v3':'existing-polished-room';
    return {target,moving(active,time,canEase){
      if(active){
        // A reflected image belongs to the old camera. Never show it while moving.
        reflectionWasMoving=true;reflectionRestAt=null;reflectionWeight.value=0;return;
      }
      if(!canEase||!Number.isFinite(time)){
        reflectionWasMoving=false;reflectionRestAt=null;reflectionWeight.value=1;return;
      }
      // Recover only on the A1 frames already painted by its normal cadence.
      // The existing settle frame still refreshes the mirror before rendering.
      if(reflectionWasMoving){reflectionWasMoving=false;reflectionRestAt=time;}
      const settled=reflectionRestAt===null?1:T.MathUtils.clamp((time-reflectionRestAt)/180,0,1);
      reflectionWeight.value=settled*settled*(3-2*settled);
      if(settled===1)reflectionRestAt=null;
    },reflect(renderer,camera){
      renderer.getDrawingBufferSize(resolution);
      const w=512,h=Math.max(120,Math.round(w/camera.aspect));
      target.setSize(w,h);
      reflected.copy(camera);reflected.position.y=-camera.position.y;
      const v=camera.getWorldDirection(vec());v.y*=-1;
      reflected.lookAt(v.add(reflected.position));
      floor.visible=false;
      renderer.setRenderTarget(target);renderer.render(scene,reflected);renderer.setRenderTarget(null);
      floor.visible=true;
    }};
  }
  function sceneResources(scene){
    const resources=new Set([scene.environment,...(scene.userData.artEnvironments??[])]);
    scene.traverse(n=>{
      resources.add(n.geometry);
      if(n.material)for(const mat of [n.material].flat()){
        resources.add(mat);
        for(const prop of Object.values(mat))if(prop?.isTexture)resources.add(prop);
      }
      if(n.shadow)resources.add(n.shadow);
      if(n.isInstancedMesh)resources.add(n);
    });
    return resources;
  }
  function dispose(scene,retained=null){
    // The doorway preview and the destination can reference the exact same
    // authored geometry, surface or texture. Keep resources still owned by
    // the live scene, including its clipped or temporarily hidden meshes.
    const live=retained?sceneResources(retained):null;
    for(const resource of sceneResources(scene))if(!live?.has(resource))resource?.dispose?.();
  }

import {buildYard} from './factory-yard.js';
import {buildHalls,finishB2Roof,weldFront} from './factory-buildings.js';
import {makeW01YardControlCase} from './factory-a2-workcell.js';
import {buildMachines,addWeld,makeW01RollerDrive,addW01YardControlFace} from './factory-machines.js';
import {interior,armModels} from './factory-hall.js';
import {addCrew} from './factory-crew.js';
import {hazardsInScene} from './factory-hazards.js';
import {addCamphor} from './factory-camphor.js';

  const a2YardCaseMouth=new T.Box3(
    vec(A2_DOOR.worldX-weldFront.width*.5,0,A2_DOOR.worldZ),
    vec(A2_DOOR.worldX+weldFront.width*.5,weldFront.head-weldFront.drop,A2_DOOR.worldZ));
  function caseProjection(eye,bounds,frame,contained=false){
    const d=eye.z-frame.min.z;
    if(d<=0)return !contained&&d>=-.08&&eye.x>=frame.min.x&&eye.x<=frame.max.x&&eye.y>=frame.min.y&&eye.y<=frame.max.y;
    const a=d/(eye.z-bounds.min.z),b=d/(eye.z-bounds.max.z);
    const loX=bounds.min.x-eye.x,hiX=bounds.max.x-eye.x;
    const loY=bounds.min.y-eye.y,hiY=bounds.max.y-eye.y;
    const x0=eye.x+Math.min(loX*a,loX*b),x1=eye.x+Math.max(hiX*a,hiX*b);
    const y0=eye.y+Math.min(loY*a,loY*b),y1=eye.y+Math.max(hiY*a,hiY*b);
    return contained?x0>=frame.min.x&&x1<=frame.max.x&&y0>=frame.min.y&&y1<=frame.max.y:
      x0<=frame.max.x&&x1>=frame.min.x&&y0<=frame.max.y&&y1>=frame.min.y;
  }
  function a2YardCaseThroughOpening(eye,bounds,closedFronts){
    if(!caseProjection(eye,bounds,a2YardCaseMouth))return false;
    // A cone fully inside a B1/B2 front crosses that shop's opaque side
    // or rear shell on its way to A2. Do not draw a case hidden behind it.
    for(const front of closedFronts)if(caseProjection(eye,bounds,front,true))return false;
    return true;
  }
  const clamp=T.MathUtils.clamp;
  const ROOM_FOV_MIN=32,ROOM_FOV_MAX=89;
  const legalRoomFov=fov=>Number.isFinite(fov)&&fov>=ROOM_FOV_MIN&&fov<=ROOM_FOV_MAX;
  // The wider room range can cross a real doorway. Keep the optical exception
  // and its measured aspect only on exact immutable ground bookmarks.
  const carriedGroundBookmarks=new WeakMap(),carriedGroundPitches=new WeakSet();
  const views={
    aisle:[.18,1.66,5.20,0,.042],
    robot:[.18,1.66,11.16,.442,.041],
    detail:[1.35,1.54,7.47,1.06,.01],
    arm:[1.9,1.77,6.64,1.186,.097],
    dock:[6.89,1.55,14.91,-.21,.07],
    line:[.18,1.66,1.65,1.02,.055]
  };
  // A2, hall-local metres. The non-aisle additions are measured against the
  // model with a .28 m horizontal clearance up to 1.94 m. Front cross-aisle
  // joins the real open A2-02 door to its rendered apron; the closed doors
  // and the yellow guards are not part of this union. This is only a model.
  const A2_WALK=[
    [-1.92,1.92,-12.50,12.50],        // the existing longitudinal aisle
    [-10.60,11.10,9.16,12.75],        // front cross-aisle, inside shell
    [6.30,11.10,8.68,12.70],          // east bay, before the guard fence
    [6.64,10.65,12.35,15.75],         // measured open doorway, x≈8.8
    [6.24,11.24,14.61,16.95],         // concrete apron, connected to the door
  ];
  // B1's buildings show a staff entrance outside, but its interior doors
  // are closed. This walk stays inside and ahead of the equipment markings.
  const WALK_GRIDS={
    A1:[
      [-1.92,1.92,-12.50,12.50],    // original marked main aisle
      [-20.28,20.28,8.65,12.64],    // front view of MC-01, not the machine rows
    ],
    A2:A2_WALK,
    A3:[
      [-1.92,1.92,-12.50,12.50],    // marked longitudinal aisle
      [-20.28,20.28,8.49,12.64],    // full front observation strip; P1 barrier outside
    ],
    B1:[
      [-1.92,1.92,-11.50,11.50],    // marked central aisle
      [-26.52,26.52,8.34,11.54],    // front cross-aisle
    ],
  };
  function walkReach(cells,x,z,dx,dz){
    // Clip the whole segment against the union. A free endpoint on the other
    // side of an occupied gap cannot make that gap walkable.
    const spans=[],e=1e-9;
    for(const [x0,x1,z0,z1] of cells){
      let a=0,b=1;
      if(Math.abs(dx)<e){if(x<x0-e||x>x1+e)continue;}
      else{
        const l=(x0-x)/dx,r=(x1-x)/dx;
        a=Math.max(a,Math.min(l,r));b=Math.min(b,Math.max(l,r));
      }
      if(Math.abs(dz)<e){if(z<z0-e||z>z1+e)continue;}
      else{
        const l=(z0-z)/dz,r=(z1-z)/dz;
        a=Math.max(a,Math.min(l,r));b=Math.min(b,Math.max(l,r));
      }
      if(a<=b+e)spans.push([a,b]);
    }
    spans.sort((a,b)=>a[0]-b[0]);
    let end=0;
    for(const [a,b] of spans){if(a>end+e)break;end=Math.max(end,b);}
    return Math.min(1,end);
  }
  function moveInAisles(cells,p,dx,dz,slide){
    const x=p[0],z=p[2],u=walkReach(cells,x,z,dx,dz);
    p[0]+=u*dx;p[2]+=u*dz;
    if(slide&&u<1){
      const rx=(1-u)*dx,rz=(1-u)*dz;
      const tx=walkReach(cells,p[0],p[2],rx,0)*rx;
      const tz=walkReach(cells,p[0],p[2],0,rz)*rz;
      // One surface slide per input frame, not a two-leg corner shortcut.
      if(Math.abs(tx)>Math.abs(tz))p[0]+=tx;else p[2]+=tz;
    }
    return Math.hypot(p[0]-x,p[2]-z)>1e-7;
  }

  const turnKeys=new Set(['KeyQ','KeyE']);
  const walkKeys=new Set(['KeyW','KeyA','KeyS','KeyD','ArrowUp','ArrowDown','ArrowLeft','ArrowRight']);
  const headings=['朝车间内','朝右侧','朝入口侧','朝左侧'];
  const modelGroundHeadings=['北','东北','东','东南','南','西南','西','西北'];
  const shortAngle=(a,b)=>Math.atan2(Math.sin(a-b),Math.cos(a-b));
  function aisleHeading(hall,x,z,yaw,model){
    const cardinals=[0,Math.PI/2,Math.PI,-Math.PI/2],reach=6,cells=WALK_GRIDS[hall.code];
    const ends=cardinals.map((angle,i)=>{
      let free=0;
      if(model)free=reach*model.trace(x,z,Math.sin(angle)*reach,-Math.cos(angle)*reach).t;
      else if(cells)free=reach*walkReach(cells,x,z,Math.sin(angle)*reach,-Math.cos(angle)*reach);
      else if(i===0)free=z+hall.d/2-1.5;
      else if(i===2)free=hall.d/2-1.5-z;
      return {angle,free,turn:Math.abs(shortAngle(angle,yaw))};
    });
    const hasAxis=i=>Math.max(ends[i].free,ends[i+2].free)>=3||ends[i].free+ends[i+2].free>=4.5;
    // At a real intersection keep the nearest usable bearing. Do not point
    // directly into a nearby wall just because it is closest to current yaw.
    const clear=ends.filter((v,i)=>v.free>=.8&&hasAxis(i%2)).sort((a,b)=>a.turn-b.turn||b.free-a.free);
    return (clear[0]||ends.sort((a,b)=>b.free-a.free||a.turn-b.turn)[0]).angle;
  }

  function createEngine(canvas,halls,events){
    const a2PaintSources=new Map(),yardTileSources=new Map(),yardFinishSource={registrationTile:null};
    const renderer=new T.WebGLRenderer({canvas,antialias:true,powerPreference:'high-performance',alpha:false});
    // Three r160 can open WebGL 1, but the hall shaders use WebGL 2 features.
    // Release the unsupported renderer before it can report a broken frame as ready.
    if(!renderer.capabilities.isWebGL2){
      renderer.dispose();renderer.forceContextLoss();
      throw new Error('厂区模型需要 WebGL 2');
    }
    renderer.outputColorSpace=T.SRGBColorSpace;
    renderer.shadowMap.enabled=true;renderer.shadowMap.type=T.PCFSoftShadowMap;
    renderer.shadowMap.autoUpdate=false;
    renderer.toneMapping=T.ACESFilmicToneMapping;renderer.toneMappingExposure=1.01;
    const camera=new T.PerspectiveCamera(42,1,.52,860);
    const walkCamera=createWalkCamera();
    let thirdPerson=false;
    const walkCameraAvailable=()=>!!(hall||outdoorPose);
    function toggleWalkCamera(){
      if(!walkCameraAvailable()||canvas.dataset.ready==='loading')return false;
      unpaintedTap=null;thirdPerson=!thirdPerson;
      events.walkCameraChanged?.(thirdPerson);
      schedule();return true;
    }
    const moveKeys=new Set(),pointers=new Map(),ray=new T.Raycaster();
    let fallbackTravelStart=null,fallbackTurnStart=null;
    function addFallbackKey(code){
      // After a stationary view has slept, charge only time this direction
      // was actually held. Q/E keep their immediate tap and time the held turn separately.
      if(walkKeys.has(code)&&!moveKeys.has(code)&&![...moveKeys].some(held=>walkKeys.has(held)))fallbackTravelStart=performance.now();
      if(turnKeys.has(code)&&!moveKeys.has('KeyQ')&&!moveKeys.has('KeyE'))fallbackTurnStart=performance.now();
      moveKeys.add(code);
    }
    // Optional desktop feature only. The ordinary viewer and touch paths use
    // their original camera, key handling and portal permission.
    const pc=events.pcMovement===true?{input:createPCInput(),body:createPCBody(),headroom:new WeakMap(),inputStart:null}:null;
    const pcUsable=()=>Boolean(pc&&(hall?indoorWalk:outdoorPose&&outdoorNav));
    let pcFloorFrame=null;
    function pcIndoorSupport(x,z){
      const frame=pcFloorFrame;
      if(!frame||frame.scene!==scene)return a2Floor(x,z);
      const prior=frame.points.find(q=>q.x===x&&q.z===z);
      if(prior)return prior.floor;
      const floor=a2Floor(x,z);
      frame.points.push({x,z,floor});
      return floor;
    }
    const sameStaffFoot=(x,z)=>{
      const a=staffEntry();
      return a&&Math.abs(x-a.pos[0])<1.6&&Math.abs(z-a.pos[1])<4.3;
    };
    const onA3Grade=()=>hall?.code==='A3'&&staff?.physicalAlive(hall,view,'A3')===true;
    // The existing grade is also a read-only visual input to each boot.
    const renderStaffFooting=(x,z)=>staff?.floor(hall,x,z)??0;
    const a2ThresholdFoot=(x,z)=>Math.abs(x-A2_DOOR.localX)<A2_DOOR.centerHalf+.29&&
      Math.abs(z-A2_DOOR.localZ)<.84;
    function pcFloor(x,z){
      if(!hall)return outdoorNav?.ground(x,z)??null;
      // The A1 ramp starts before its 3.75 m door-interaction range.
      // Use its verified support for crouch/jump and the shoulder avatar
      // just as ordinary walking already does; no change to door reach.
      const onA1Ramp=hall.code==='A1'&&(staff?.floor(hall,x,z)??0)>0;
      if(onA1Ramp||(onA3Grade()&&staff.floor(hall,x,z)>0)||sameStaffFoot(x,z)||hall.code==='A2'&&a2ThresholdFoot(x,z))return pcIndoorSupport(x,z);
      // The published hall floors are flat outside the actual measured portals.
      return 0;
    }
    function pcClear(x,z,low,high,r){
      if(!pcUsable())return false;
      if(!pc.headroom.has(scene)){
        try{
          const skipRoots=sceneCrew.map(a=>a.root);
          const traffic=roadTraffic();
          const movingFleet=traffic?.group&&typeof traffic.driver?.headroomHulls==='function'?traffic:null;
          if(movingFleet)skipRoots.push(movingFleet.group); // Never bake passing cars into static ceiling tiles.
          const people=()=>staff?staff.dynamics(staffCrew()):staffCrew();
          const index=createHeadroomGrid(T,scene,{skipRoots,dynamics:movingFleet?
            (x,z)=>people().concat(movingFleet.driver.headroomHulls(x,z)):people});
          pc.headroom.set(scene,index);
        }catch{return false;}
      }
      return pc.headroom.get(scene).clear(x,z,low,high,r);
    }
    function pcAdvance(dt,keys){
      if(!pc||!view||!pcUsable())return false;
      const jump=pc.input.takeJump(),b=pc.body;
      if(!jump&&!keys.crouch&&!b.active)return false;
      // The ordinary A2 threshold is static. With only C held at exact
      // crouch height, no movement, door transaction or support can change.
      if(!jump&&hall?.code==='A2'&&!staff&&!events.roadTrafficFactory&&!to&&!seamBusy&&
         !moveKeys.size&&pc.input.onlyKeyC&&a2ThresholdFoot(view[0],view[2])&&b.atCrouchRest){
        const {top,feet,floor,lockedLow}=b.state;
        if(top===PLAYER.crouchTop&&!lockedLow&&Number.isFinite(floor)&&feet===floor)return false;
      }
      const p={x:view[0],z:view[2],floor:pcFloor(view[0],view[2])};
      if(!b.advance(dt,p,{crouch:keys.crouch,wantJump:jump,clear:pcClear}))return false;
      dirty=true;walked();
      if(b.standReady())syncPortalPostureHint(null);
      return true;
    }
    function pcAllowSegment(x,z,floor=null){
      if(!pcUsable()||!pc.body.state.air)return true;
      const a={x:view[0],z:view[2],floor:pcFloor(view[0],view[2])},
        b={x,z,floor:floor??pcFloor(x,z)};
      return pc.body.canFollow(a,b,{clear:pcClear,groundAt:pcFloor});
    }
    function pcMoved(x,z,actual=null){
      if(pcUsable())pc.body.commit({x,z,floor:actual??pcFloor(x,z)});
    }
    const supportsGroundedStep=code=>code==='A1'||code==='A3'||code==='B1';
    let staffFootedTween=null,buttonStep=null;
    function applyRoomMotionView(next,staffGroundStep=false){
      const previous=view;view=next;
      const code=hall?.code;
      // This particular grounded toolbar step keeps the existing surveyed
      // ramp under a standing person. Presets retain their authored eye.
      if(staffGroundStep&&previous&&supportsGroundedStep(code)&&staff?.physicalAlive(hall,next,code)&&pcAtPortalReady()){
        const floor=staff.floor(hall,next[0],next[2]);
        view[1]=floor+PLAYER.standEye;pcMoved(next[0],next[2]);return;
      }
      if(!previous||!supportsGroundedStep(code)||!pcUsable()||!pc.body.standReady()||
         (previous[0]===next[0]&&previous[2]===next[2])||!staff?.physicalAlive(hall,next,code))return;
      // Same-scene presets already checked the horizontal movement. Follow
      // the real authorized grade instead of carrying the old feet onto
      // flat ground. This does not change the selected camera or the path.
      if(staff.floor(hall,previous[0],previous[2])>0||staff.floor(hall,next[0],next[2])>0)
        pcMoved(next[0],next[2]);
    }
    function pcAtPortalReady(){return !pcUsable()||pc.body.standReady();}
    function pcCameraY(y){
      if(!pcUsable()||!pc.body.active)return y;
      const body=pc.body.state;
      if(!Number.isFinite(body.floor))return y;
      const stand=body.floor+PLAYER.standEye,eye=stand+pc.body.viewDelta;
      if(hall?.code!=='A2'){
        // On a level workshop floor the standing inspection lens can sit a
        // few centimetres above the avatar eye. Carry that lens through the
        // jump, or the first and last frames move against the actual feet.
        if(hall&&body.floor===0&&y>stand&&y<=1.70){
          if(body.air)return y+body.feet;
          // A standing inspection lens must also ease into the same low eye on C.
          const standing=clamp((body.top-PLAYER.crouchTop)/(PLAYER.standTop-PLAYER.crouchTop),0,1);
          return eye+(y-stand)*standing;
        }
        return eye;
      }
      // A2's measured photo viewpoints can be lower or higher than the
      // canonical physical eye. Keep their offset at takeoff/standing and
      // fade it into the same normal crouch eye near the floor.
      const standing=clamp((body.top-PLAYER.crouchTop)/(PLAYER.standTop-PLAYER.crouchTop),0,1);
      return eye+(y-stand)*standing;
    }
    const motionQuery='(prefers-reduced-motion: reduce)',motion=matchMedia(motionQuery);
    const film=optics(renderer);
    // Only an explicitly authorized, mounted course view supplies a runtime.
    // The regular plant/A2 never enables the A1/B1 props by accident.
    const staff=events.staffRuntimeFactory?.(T,halls,{allowed:code=>events.courseAllowed?.(code)===true,schedule})??null;
    let staffCrew=()=>[];
    // Explicit optional road driver; plain app carries zero model requests or timers.
    const trafficByScene=new WeakMap(),lastTrafficFrame=new WeakMap();
    const roadTraffic=()=>!hall&&scene?trafficByScene.get(scene):null;
    const gateAttention=new WeakMap();
    const grounds=()=>{
      const base=staff?.yardBuildOptions()??{};
      const build=()=>makeOutdoorWalk(T,scene,roadTraffic()?.walkOptions(base)??base);
      const attention=gateAttention.get(scene);
      return attention?attention.restForCollision(build):build();
    };
    function updateRoadTraffic(traffic,time){
      const lastFrame=lastTrafficFrame.get(traffic)??time;
      if(!lastTrafficFrame.has(traffic)){lastTrafficFrame.set(traffic,time);return false;}
      if(time-lastFrame<38)return false;
      lastTrafficFrame.set(traffic,time);
      const people=outdoorPose?[{x:outdoorPose.x,z:outdoorPose.z,r:.275,
        low:outdoorPose.floor+.075,high:outdoorPose.floor+1.76}]:[];
      return traffic.step(Math.min(.083,(time-lastFrame)/1000),people);
    }
    const staffEntry=()=>staff?.active(hall,outdoorPose,view)??null;
    const ppeCabinets=new WeakMap();
    let lastPpeState=null;
    function ppeCabinet(fresh=false,moving=false){
      if(!alive||!visible||!scene||hall?.code!=='B1'||canvas.dataset.ready!=='B1'||
        to||seamBusy||document.hidden||events.ppeCupboardAllowed?.('B1')!==true)return null;
      const current=ppeCabinets.get(scene);
      if(!current||!view)return null;
      // Reuse the walking eye height on the same approved ray. A crouched
      // visitor cannot aim from standing height, nor from the shoulder boom.
      const height=pcCameraY(view[1]),eyeView=height===view[1]?view:[view[0],height,...view.slice(2)];
      return current.eligible(eyeView,performance.now(),fresh,moving)?current:null;
    }
    function publishPpeCabinet(moving=false){
      const state=ppeCabinet(false,moving)?.state??null;
      if(state!==lastPpeState){lastPpeState=state;events.ppeCupboardState?.(state);}
    }
    const roomWindows=new WeakMap();
    // A physically open A3 door can outlive a visit to another hall. When
    // its new yard scene is viewed from the front, restore the existing
    // bounded interior, without making the door itself an interaction target.
    const a3OpenAim=vec(),a3OpenScreen=vec();
    function restoreOpenA3Sight(){
      if(hall||!staff||!outdoorPose||!view||roomWindows.get(scene)?.has('A3')||
        events.courseAllowed?.('A3')!==true)return;
      const b=staff.bindings.find(e=>e.realm==='yard'&&e.d.code==='A3');
      if(!b)return;
      const dx=camera.position.x-b.pos[0],dz=camera.position.z-b.pos[1];
      if(dz<=0||dx*dx+dz*dz>20*20||staff.session.snapshot('A3')?.phase!=='open'||
        (scene.userData.a3OpenSightRetry??0)>performance.now())return;
      for(const side of [0,-.50,.50]){
        a3OpenAim.set(b.pos[0]+side,1.65,b.pos[1]+.045);
        a3OpenScreen.copy(a3OpenAim).project(camera);
        if(a3OpenScreen.z < -1||a3OpenScreen.z>1||Math.abs(a3OpenScreen.x)>1||Math.abs(a3OpenScreen.y)>1)continue;
        // Query only a visible aperture; retry a blocked sightline at most
        // four times per second, on existing draw events (never on a timer).
        if(walkCamera.canSeeFrom(scene,camera.position,a3OpenAim)){
          drawStaffInterior(b);return;
        }
        scene.userData.a3OpenSightRetry=performance.now()+250;
      }
    }
    function drawStaffInterior(entry){
      if(hall||!staff)return;
      let windows=roomWindows.get(scene);
      // The B1 and B2 personnel doors are clear, unlike the opaque loading
      // bays. Show their original interior when approaching from the front.
      // This render-only preview does not extend the door's action range.
      const paneSight=outdoorPose&&view?staff.bindings.find(b=>b.realm==='yard'&&
        (b.d.code==='B1'||b.d.code==='B2')&&events.courseAllowed?.(b.d.code)===true&&
        view[2]>=b.pos[1]-.06&&Math.hypot(view[0]-b.pos[0],view[2]-b.pos[1])<=5.5):null;
      const a=(entry?.realm==='yard'&&STAFF_INTERIOR_WINDOW[entry.d.code]?entry:null)||paneSight;
      const show=code=>events.courseAllowed?.(code)===true&&(
        (staff.session.snapshot(code)?.amount??0)>.008||
        paneSight?.d.code===code||
        // The real A3 panes are glazed. Keep the true room visible after
        // the first close-up approach, even while both leaves are closed.
        (code==='A3'&&(a?.d.code==='A3'||!!windows?.get('A3'))));
      if(windows)for(const [code,group] of windows){
        if(group){
          const v=show(code),pane=scene.userData.residentStaffGlass?.get(code);
          // A closed glass door does not turn opaque at the nearby load radius.
          // Reuse only this yard's already-authorized room; don't build anything
          // farther away, alter the staff prompt or share a room across scenes.
          if(pane)pane.check=!v&&!!outdoorPose&&events.courseAllowed?.(code)===true;
          if(!pane?.check&&v!==group.visible){group.visible=v;dirty=true;}
          group.userData.showBlueHourPool?.(period==='blue-hour');
        }
      }
      if(!a||!show(a.d.code)||windows?.has(a.d.code))return;
      const current=scene;
      if(!windows){windows=new Map();roomWindows.set(current,windows);}
      // Record first attempt. In particular a visual failure must not make
      // the authorized physical door or the rest of the renderer fail.
      windows.set(a.d.code,null);
      try{
        const room=staffInteriorView(current,a,staff.configure(a.hall),()=>{
          if(current===scene&&alive)schedule();
        });
        room.userData.showBlueHourPool?.(period==='blue-hour');
        if(a.d.code==='A1'||a.d.code==='B1'||a.d.code==='B2'){
          // Bounds of each existing closed glazed leaf pair at its own hinge
          // plane. A1's .22-opacity panes occupy y=.693..2.517, unlike B2's.
          const [x,z]=a.pos,a1=a.d.code==='A1',b2=a.d.code==='B2',
            half=a1?1.2385:b2?1.234:1.25,
            low=a1?.693:b2?.183:a.d.low,high=a1?2.517:b2?2.757:a.d.high;
          (current.userData.residentStaffGlass??=new Map()).set(a.d.code,{room,z,check:false,
            bounds:new T.Box3(vec(x-half,low,z-.04),vec(x+half,high,z+.04))});
        }
        windows.set(a.d.code,room);dirty=true;
      }catch(err){console.warn('课程门外视局部室内未加载。',err);}
    }
    let scene,hall,walkGrid,indoorWalk,light,reflections,crew,sun,skyDome,view,from,to,start,duration,animID,period='day',paused=motion.matches;
    let opticalInputPending=false,lastWheelZoom=-Infinity,lastPointerOptic=-Infinity;
    function notePointerOptic(){lastPointerOptic=performance.now();opticalInputPending=true;}
    let dirty=true,visible=true,alive=true,last=0,clock=0,lastActor=0,renderCount=0,slow=false,settling=false;
    let manuallyPaused=false;
    let actorSlots=[], sceneCrew=[], mappedCrew=false, manuallyWalked=false, headingText, groundHeading;
    let pendingAngle=null,selectedAngle=null,angleIssue=false;
    // Transient pose for same-entrance return; never persisted.
    let outsideReturn=null;
    const projected=vec(), anchorWorld=vec(), headRay=new T.Raycaster();
    const targets=halls.map(h=>({h,b:new T.Box3(vec(h.x-h.w/2,0,h.z-h.d/2),vec(h.x+h.w/2,h.h+1,h.z+h.d/2))}));
    const listeners=new AbortController(),on=(el,type,fn,opts={})=>el.addEventListener(type,fn,{...opts,signal:listeners.signal});
    let outdoorNav=null,outdoorPose=null,storedGround=null,savedOrbit=null,staffSky=null;
    // Use the physical A2–02 mouth, not a camera-angle guess or a new trigger.
    const a2OutsideClip=new T.Frustum(),a2OutsideVP=new T.Matrix4(),
      a2OutsideDoor=new T.Box3(vec(5.80,0,13.82),vec(11.80,4.86,14.22));
    let seamBusy=false,seamBird=null,seamDenied=null,activeCrewCount=null,portalFirstFrame=false;
    const portalDirections=new Set();
    const seamRay=new T.Raycaster(),seamM=new T.Matrix4(),seamN=new T.Matrix4(),seamNormal=vec();
    const outside=(aspect=camera.aspect)=>[0,5,0,aspect<1?.22:.34,.63,Math.max(178,192/aspect)];
    const defaultYardShot=(shot,aspect)=>shot[0]===0&&shot[1]===5&&shot[2]===0&&
      (shot[3]===.22||shot[3]===.34)&&shot[4]===.63&&shot[5]===outside(aspect)[5];
    const sameOrbitAspect=aspect=>Number.isFinite(aspect)&&aspect>0&&Math.abs(camera.aspect/aspect-1)<.05;
    let yardFocus=null;
    const yardView=item=>{
      const yaw=.32,pitch=.41,sin=Math.sin(yaw),cos=Math.cos(yaw);
      // Fit the original main roof corners (including its .31 m overhang).
      // Forward depth reduces the width available at each individual corner.
      const halfW=item.w/2+.31,halfD=item.d/2+.31;
      const halfSlope=.98*Math.tan(T.MathUtils.degToRad(22))*camera.aspect;
      let range=Math.max(64,47/camera.aspect);
      for(const x of [-halfW,halfW])for(const z of [-halfD,halfD]){
        const toward=(x*sin+z*cos)*Math.cos(pitch)+(item.h+.12-4)*Math.sin(pitch);
        range=Math.max(range,toward+Math.abs(x*cos-z*sin)/halfSlope);
      }
      return [item.x,4,item.z,yaw,pitch,range];
    };
    let bufferWidth=0,bufferHeight=0,bufferDpr=0,displayDpr=0;
    const currentDpr=()=>window.devicePixelRatio||1;
    const a3WideDetail=(aspect=1)=>[6.55,1.68,12.58,.085,aspect<.75?.25:.185,68];
    function resize(){
      const width=canvas.clientWidth,height=canvas.clientHeight;
      if(!width||!height)return;
      const aspect=width/height;
      displayDpr=currentDpr();
      const dpr=Math.min(displayDpr,2,Math.sqrt(3100000/(width*height)));
      if(width===bufferWidth&&height===bufferHeight&&dpr===bufferDpr)return;
      // Three's setPixelRatio first resizes the OLD canvas at the new DPR.
      // Update all three together so dragging between displays never needs
      // a transient oversized buffer or rewrites the user's orbit on DPR alone.
      renderer.setDrawingBufferSize(width,height,dpr);
      bufferWidth=width;bufferHeight=height;bufferDpr=dpr;
      const previousAspect=camera.aspect,aspectChanged=previousAspect!==aspect;
      camera.aspect=aspect;
      if(aspectChanged&&!hall&&!outdoorPose&&view){
        const target=to||view,room=halls.find(item=>target[0]===item.x&&target[1]===4&&target[2]===item.z);
        if(room&&room===yardFocus)target[5]=yardView(room)[5];
        // Refit only the original whole-campus shot. A separately requested
        // zoom is not a default view just because its orbit radius is large.
        else if(!room&&defaultYardShot(target,previousAspect))target[5]=outside()[5];
      }else if(aspectChanged&&hall?.code==='A1'&&canvas.dataset.ready==='A1'&&
        selectedAngle==='detail'&&!to&&!thirdPerson&&!pc?.body.active&&angleAt(framing('detail',previousAspect))){
        // Match the existing A1 close view in the new aspect, without moving the visitor.
        const next=framing('detail');view[4]=next[4];view[5]=next[5];
      }else if((aspect<1)!==(previousAspect<1)&&hall?.code==='A2'&&canvas.dataset.ready==='A2'&&
        (selectedAngle==='arm'||selectedAngle==='dock')&&!to&&!thirdPerson&&!pc?.body.active&&angleAt(framing(selectedAngle,previousAspect))){
        // Both bookmarks have two authored lenses. Resize optics, not the standing point.
        view[5]=framing(selectedAngle)[5];
      }else if((aspect<.75)!==(previousAspect<.75)&&hall?.code==='A3'&&canvas.dataset.ready==='A3'&&
        selectedAngle==='detail'&&!to&&!thirdPerson&&!pc?.body.active&&!pc?.input.held&&!moveKeys.size&&!pointers.size){
        // Keep the existing wide stance. Nudge only its optics so the
        // physically visible EF-01 pin clears the compact corner controls.
        const prior=a3WideDetail(previousAspect);
        if(view.every((n,i)=>Math.abs(n-prior[i])<=1e-12))view[4]=a3WideDetail(aspect)[4];
      }else if(aspectChanged&&hall?.code==='B2'&&canvas.dataset.ready==='B2'&&
        selectedAngle==='detail'&&!to&&!thirdPerson&&!pc?.body.active&&!pc?.input.held&&!moveKeys.size&&!pointers.size){
        const prior=framing('detail',previousAspect);
        // Only round-off from the authored shot, not a saved custom pose.
        if(view.every((n,i)=>i===5?n===prior[i]:Math.abs(n-prior[i])<=1e-12))view[5]=framing('detail')[5];
      }
      schedule();
    }
    function schedule(){
      dirty=true;
      if(!animID&&visible&&alive)animID=requestAnimationFrame(draw);
    }
    function framing(key,aspect=camera.aspect){
      if(hall?.code==='A2'&&key==='detail'){
        // On desktop, frame W01's hood, barrier and fixture from the marked aisle.
        if(camera.aspect>=1)return [1.24,1.73,10.35,.60,.222,64];
        // Keep the portrait standing point and bearing. Tilt up and widen the
        // view so the hood identifier and the lower workpoint fit together.
        return [...views.detail.slice(0,4),.24,88];
      }
      if(hall?.code==='A1'&&key==='detail'){
        // A reachable observation spot in front of the marked machines.
        return [5.17,1.70,11.39,.085,aspect<1?.18:.126,aspect<.62?72:aspect<1?68:56];
      }
      if(hall?.code==='A3'&&key==='detail'){
        // Step back within the same front observation strip. Keep the entire
        // EF-01 housing in frame while lifting the control face above the
        // bottom controls and opening a view of the door-front floor marking.
        return camera.aspect<1?[6.94,1.68,11.38,.049,.391,66]:a3WideDetail();
      }
      if(hall?.code==='B2'&&key==='detail'){
        // Legible from the original marked pedestrian lane. Show the
        // forklift and rack-end crossings without relocating the visitor
        // into the vehicle side of the floor stripe.
        // Keep the existing aim and stance; give the raised mast ID room in narrow viewports.
        const compactDetail=10*T.MathUtils.smoothstep(aspect,.39,.45)*(1-T.MathUtils.smoothstep(aspect,.46,.56));
        return [1.45,1.68,9.78,.504,-.112,aspect<.62?57+compactDetail:50];
      }
      if(hall?.code==='B1'&&key==='detail'){
        // Step back within the front aisle: keep the suspended L01 tool
        // clear of the foreground housing, with the workbench and observer in frame.
        if(camera.aspect<1)return [5.04,1.66,8.77,.047,-.038,66];
        const fov=Math.max(55,T.MathUtils.radToDeg(2*Math.atan(.695/camera.aspect)));
        return [4.34,1.69,9.87,.104,-.098,fov];
      }
      const pose=[...(views[key]||views.robot)];
      if(key==='robot'&&camera.aspect<1)pose[3]=.33;
      pose[5]=key==='dock'?(aspect<1?58:42):key==='arm'?(aspect<1?62:47):camera.aspect<1?77:61;
      return pose;
    }
    function clearAngle(){
      if(!pendingAngle&&!selectedAngle&&!angleIssue)return;
      pendingAngle=null;selectedAngle=null;angleIssue=false;
      events.angleState?.(hall?.code,null,'idle');
    }
    function angleAt(target){
      return view&&Math.hypot(view[0]-target[0],view[1]-target[1],view[2]-target[2])<=.025&&
        Math.abs(shortAngle(view[3],target[3]))<=.009&&Math.abs(view[4]-target[4])<=.009&&Math.abs(view[5]-target[5])<=.25;
    }
    function finishAngle(key,target){
      pendingAngle=null;
      selectedAngle=angleAt(target)?key:null;angleIssue=!selectedAngle;
      events.angleState?.(hall?.code,selectedAngle,angleIssue?'blocked-during':'selected',key);
    }
    function positionalPostureBlock(dest){
      if(!pc?.body.active||!view||Math.hypot(view[0]-dest[0],view[2]-dest[2])<=1e-6)return null;
      return pc.body.state.air?'blocked-air':'blocked-low';
    }
    function a2DockRoute(key,dest,actors){
      if(hall?.code!=='A2'||!indoorWalk)return null;
      const dock=framing('dock'),entering=key==='dock';
      if(!entering&&Math.hypot(view[0]-dock[0],view[2]-dock[2])>.36)return null;
      // These are two surveyed points in the actual clear apron/aisle, not
      // a widened collider. Try the nearer turn first, then the aisle dogleg.
      const apron=[6.49,13.21],aisle=[.96,9.65];
      const choices=[[apron],entering?[aisle,apron]:[apron,aisle]];
      for(const bends of choices){
        const points=[...bends,[dest[0],dest[2]]],distances=[];
        let x=view[0],z=view[2],length=0,open=true;
        for(const [X,Z] of points){
          if(!indoorWalk.free(X,Z,actors)||indoorWalk.move(x,z,X-x,Z-z,{slide:false,actors}).blocked){open=false;break;}
          const d=Math.hypot(X-x,Z-z);distances.push(d);length+=d;x=X;z=Z;
        }
        if(!open||length<=1e-6)continue;
        const duration=clamp(length*150,820,1850),turn=shortAngle(dest[3],view[3]);
        let progress=0;
        return points.map(([X,Z],i)=>{
          const d=distances[i];progress+=d/length;
          const p=clamp(progress,0,1),pose=i===points.length-1?dest.slice():
            [X,view[1]+(dest[1]-view[1])*p,Z,view[3]+turn*p,
              view[4]+(dest[4]-view[4])*p,view[5]+(dest[5]-view[5])*p];
          return {pose,ms:Math.max(200,duration*d/length)};
        });
      }
      return null;
    }
    function viewPreset(key){
      if(!hall||!view||(!Object.hasOwn(views,key)&&key!=='back'))return;
      const inMotion=Boolean(pendingAngle||to);to=null;
      let dest,legs=null;
      if(key==='back'){
        // Use the door that is actually built on this scene layer. Courses
        // can expose a different personnel doorway; without one, aim at the
        // existing marked front door, never at the nonexistent far-side cut.
        const portal=staff?.bindings.find(e=>e.realm==='hall'&&e.d.code===hall.code);
        const [x,z]=hall.code==='A2'?[A2_DOOR.localX,A2_DOOR.localZ]:portal?.pos??[-4.6,hall.d*.5-.46];
        dest=view.slice();
        const distance=Math.hypot(x-view[0],z-view[2]);
        dest[3]=distance>.12?Math.atan2(x-view[0],view[2]-z):Math.PI;
        dest[4]=0;
      }else{
        dest=framing(key);
        const [x,,z]=view,[X,,Z]=dest;
        // Do not silently pre-shorten a named location. A blocked route
        // keeps the current view rather than falsely labeling a halfway shot.
        const actorParts=staff?staff.dynamics(staffCrew()):staffCrew();
        const blocked=indoorWalk?
          (!indoorWalk.free(X,Z,actorParts)||indoorWalk.move(x,z,X-x,Z-z,{slide:false,actors:actorParts}).blocked):
          (walkGrid&&walkReach(walkGrid,x,z,X-x,Z-z)<1-1e-8);
        if(blocked&&!(legs=a2DockRoute(key,dest,actorParts))){
          // A rejected move does not invalidate an exact, stationary preset.
          // Dynamic look-back, in-motion and manually adjusted views are not named places.
          const held=!inMotion&&Object.hasOwn(views,selectedAngle)&&angleAt(framing(selectedAngle))?selectedAngle:null;
          if(!held)clearAngle();
          angleIssue=true;events.angleState?.(hall.code,held,'blocked-start',key);return;
        }
      }
      clearAngle();
      const postureBlock=positionalPostureBlock(dest);
      if(postureBlock){angleIssue=true;events.angleState?.(hall.code,null,postureBlock);return;}
      if(legs){
        if(motion.matches){
          // This same-view cut is allowed only after a2DockRoute verified
          // every leg against the current solids and people in this frame.
          go(dest,true);finishAngle(key,dest);return;
        }
        const first=legs.shift();
        tween(first.pose,first.ms,performance.now());
        pendingAngle={key,pose:dest.slice(),legs};schedule();return;
      }
      go(dest);
      if(to)pendingAngle={key,pose:dest.slice()};
      else finishAngle(key,dest);
    }
    function tween(values,ms,time){
      from=view.slice();to=[...values];start=time;duration=ms;
      from[3]=to[3]-shortAngle(to[3],from[3]);
    }
    function go(values,instant=false,ms=570,staffGroundStep=false){
      if(!instant&&positionalPostureBlock(values))return false;
      // A heading-only R alignment is still available when crouched, but no airborne preset moves the body.
      clearAngle();
      // An in-room camera preset walks its view only as far as the
      // hardware allows. Initial entry and a separately validated record
      // return set a legal view directly, with no simulated wall crossing.
      const fixedPosition=!instant&&view&&view.slice(0,3).every((n,i)=>n===values[i]);
      if(indoorWalk&&!fixedPosition){
        if(!instant&&view&&indoorWalk.free(view[0],view[2])){
          const step=indoorWalk.move(view[0],view[2],values[0]-view[0],values[2]-view[2],{slide:false});
          if(step.blocked)values=[step.x,values[1],step.z,...values.slice(3)];
        }else if(!indoorWalk.free(values[0],values[2])){
          const legal=indoorWalk.closest(values[0],values[2],1.5);
          if(!legal)throw new Error('No collision-free viewpoint for this hall preset');
          values=[legal.x,values[1],legal.z,...values.slice(3)];
        }
      }
      const blocked=!indoorWalk&&walkGrid&&view&&
        walkReach(walkGrid,view[0],view[2],values[0]-view[0],values[2]-view[2])<1-1e-8;
      if(!view||motion.matches||instant||blocked){
        if(instant)view=[...values];else applyRoomMotionView([...values],staffGroundStep);
        to=null;
      }else{
        tween(values,ms,performance.now());staffFootedTween=staffGroundStep?to:null;
      }
      schedule();
    }
    // Deliberately separate outside ground controls from the existing orbit.
    function beginGroundView(pose,yaw,pitch,fov){
      groundStoppedSince=0;groundStoppedNotice=false;
      const shot=!to&&!dirty&&!settling&&canvas.dataset.ready==='outside'&&halls.includes(yardFocus)?yardView(yardFocus):null;
      const exactYard=shot&&view.every((n,i)=>Math.abs(n-shot[i])<=1e-12)?scene.uuid:null;
      clearHeldInput();pointers.clear();savedOrbit={view:view.slice(),near:camera.near,fov:camera.fov,aspect:camera.aspect,exactYard};
      outdoorPose=pose;pc?.body.reset(pose);camera.near=.06;
      go([pose.x,pose.eye,pose.z,yaw,pitch,fov],true);
      canvas.setAttribute('aria-label','厂区地面巡查，W A S D 或方向键步行，拖动转向，Esc 返回鸟瞰');
      schedule();
    }
    function setOutdoorWalk(wanted,returnHall=null){
      if(hall||!view||!scene)return false;
      if(wanted){
        if(outdoorPose)return true;
        outdoorNav??=grounds();
        const op=storedGround&&outdoorNav.pose(storedGround.pose.x,storedGround.pose.z);
        const pose=op??outdoorNav.find(outdoorStart.x,outdoorStart.z,.96);
        if(!pose)return false;
        // This is a return to the same checked ground view. Restore its
        // requested lens only when it still fits the same canvas proportions.
        const lens=op&&sameOrbitAspect(storedGround.aspect)?storedGround.fov:null;
        const fov=legalRoomFov(lens)?lens:camera.aspect<1?65:61;
        beginGroundView(pose,op?storedGround.yaw:outdoorStart.yaw,op?storedGround.pitch:0,fov);
        return true;
      }else{
        if(!outdoorPose)return false;
        storedGround={pose:outdoorPose,yaw:view[3],pitch:view[4],fov:view[5],aspect:camera.aspect};
        clearHeldInput();pointers.clear();outdoorPose=null;pc?.body.reset();
        // A desktop distance can crop buildings in a narrow canvas after
        // ground mode. Keep a custom sweep exactly when its framing still fits.
        resize();
        const original=savedOrbit&&sameOrbitAspect(savedOrbit.aspect)?savedOrbit:null;
        camera.near=original?.near??.58;camera.fov=original?.fov??44;
        // Reframe only an unchanged, explicitly named orbit; keep manual and overview returns.
        const named=original?.aspect===camera.aspect&&yardFocus&&yardFocus!==returnHall&&halls.includes(returnHall)
          ?yardView(yardFocus):null;
        // Rotating the display changes the roof framing, not a verified selection.
        // Recompute only a completed authored orbit in this same yard; never guess a manual sweep.
        const refit=savedOrbit?.aspect!==camera.aspect&&savedOrbit?.exactYard===scene.uuid&&
          yardFocus&&yardFocus!==returnHall&&halls.includes(returnHall);
        const newFocus=refit||named&&original.view.every((n,i)=>Math.abs(n-named[i])<=1e-12);
        if(newFocus)yardFocus=returnHall;
        go(newFocus?yardView(returnHall):(original?.view??outside()),true);savedOrbit=null;
        canvas.setAttribute('aria-label','厂区鸟瞰，拖动旋转，滚轮缩放，点选厂房');
      }
      groundStoppedSince=0;groundStoppedNotice=false;
      schedule();return true;
    }
    const p1ShellRay=new T.Raycaster(),p1ShellDirection=vec(),p1ShellHits=[];
    function p1BehindP2(point){
      const shells=scene.userData.a3P2PinShells;
      if(!shells?.length)return false;
      const d=p1ShellDirection.copy(point).sub(camera.position).length();
      // The P1 entrance pin must not appear on the separate opaque P2 shell.
      if(d<=camera.near+2)return false;
      p1ShellRay.set(camera.position,p1ShellDirection.multiplyScalar(1/d));
      p1ShellRay.near=camera.near;p1ShellRay.far=d-2;
      for(const shell of shells){
        const m=shell.material;
        if(!shell.visible||!m?.isMeshStandardMaterial||!m.visible||m.transparent||m.opacity!==1||
           !m.depthWrite||!m.colorWrite||m.alphaMap||m.alphaTest||m.alphaHash)continue;
        p1ShellHits.length=0;
        if(p1ShellRay.intersectObject(shell,false,p1ShellHits).length){p1ShellHits.length=0;return true;}
      }
      return false;
    }
    const a3FanRay=new T.Ray(),a3FanDirection=vec(),a3FanHit=vec();
    function a3FanBehindP2(point){
      const covers=scene.userData.a3FanP2Covers;
      if(!covers?.length)return false;
      const distance=a3FanDirection.copy(point).sub(camera.position).length();
      if(distance<=camera.near+2)return false;
      a3FanRay.set(camera.position,a3FanDirection.multiplyScalar(1/distance));
      for(const bounds of covers){
        const hit=a3FanRay.intersectBox(bounds,a3FanHit);
        if(hit){
          const d=hit.distanceToSquared(camera.position);
          if(d>=camera.near**2&&d<=(distance-2)**2)return true;
        }
      }
      return false;
    }
    // The source names a work area, not a contact surface or a sampling
    // location. Ground the annotation in the same XZ on the vehicle side of
    // the existing paint. No extra world geometry or walk state is added.
    const b2ZoneRay=new T.Raycaster(),b2ZoneDirection=vec(),b2ZonePin=vec(),b2ZoneFloor=vec();
    const b2BoxHit=vec(),b2LocalMatrix=new T.Matrix4();
    let b2StaticInstances=new Set(),b2OccluderIndex=null;
    function traceB2Zone(point,place){
      b2ZonePin.set(point.xyz[0],.36,point.xyz[2]);
      // Keep the drawing badge low; at normal eye height the old .77m
      // graphic overlapped the tire silhouette even from the hallway.
      const label=place(b2ZonePin,point.key);
      if(!events.wantsB2ZoneProjection?.()||!label.on)return {...label,on:false};
      // The real slab is y=0 here. Lift slightly over any floor artwork;
      // this visual reference is not a sample position or marked boundary.
      b2ZoneFloor.set(b2ZonePin.x,.014,b2ZonePin.z);
      const ground=place(b2ZoneFloor,point.key);
      if(!ground.on||camera.position.distanceToSquared(b2ZoneFloor)>100)return {...label,on:false};
      // No ray through a rack, bodywork or opaque partition. Existing
      // transparent contact shading/air effects do not create obstacles.
      const visibleSurface=m=>!!m&&m.visible!==false&&!m.isShaderMaterial&&(!m.transparent||m.opacity>=.78);
      const blockers=[];
      scene.updateMatrixWorld(true);
      if(!b2OccluderIndex){
        b2OccluderIndex=[];
        // API batched static objects are registered before staff/moving props.
        // Index only geometry around the drawing's maximum viewing distance.
        const region=new T.Box3().setFromCenterAndSize(b2ZoneFloor,vec(21,21,21));
        for(const o of b2StaticInstances){
          if(o.geometry.userData?.walkSupport===true||o.geometry.userData?.doorFinishOnly===true||!visibleSurface(o.material))continue;
          if(!o.geometry.boundingBox)o.geometry.computeBoundingBox();
          for(let i=0;i<o.count;i++){
            o.getMatrixAt(i,b2LocalMatrix);b2LocalMatrix.premultiply(o.matrixWorld);
            const box=o.geometry.boundingBox.clone().applyMatrix4(b2LocalMatrix);
            if(!box.intersectsBox(region))continue;
            const proxy=new T.Mesh(o.geometry,o.material);
            proxy.matrixWorld.copy(b2LocalMatrix);
            // Unattached CPU ray proxy: no renderer or resource ownership.
            b2OccluderIndex.push({o,box,proxy});
          }
        }
      }
      scene.traverseVisible(o=>{
        if(!o.isMesh||!o.geometry?.attributes?.position||o.geometry.userData?.walkSupport===true||o.geometry.userData?.doorFinishOnly===true||b2StaticInstances.has(o))return;
        for(let n=o;n;n=n.parent)if(n.userData.walkAvatar===true||n.userData.staffInteriorRenderOnly===true)return;
        if((Array.isArray(o.material)?o.material:[o.material]).some(visibleSurface))blockers.push(o);
      });
      function clear(target){
        const d=b2ZoneDirection.copy(target).sub(camera.position).length();
        if(d<.16)return false;
        b2ZoneRay.set(camera.position,b2ZoneDirection.multiplyScalar(1/d));
        b2ZoneRay.near=camera.near;
        b2ZoneRay.far=d-.035;
        for(const {o,box,proxy} of b2OccluderIndex){
          const broad=o.visible&&b2ZoneRay.ray.intersectBox(box,b2BoxHit);
          if(broad&&(box.containsPoint(camera.position)||camera.position.distanceToSquared(broad)<=b2ZoneRay.far**2)&&
             b2ZoneRay.intersectObject(proxy,false).length)return false;
        }
        return !b2ZoneRay.intersectObjects(blockers,false).some(hit=>visibleSurface(Array.isArray(hit.object.material)?
          hit.object.material[hit.face?.materialIndex??0]:hit.object.material));
      }
      if(!clear(b2ZoneFloor)||!clear(b2ZonePin))return {...label,on:false};
      return {...label,zone:ground};
    }
    function placeInspectionPoint(v,key){
      const q=projected.copy(v).project(camera);
      return {key,x:q.x,y:q.y,on:q.z>=-1&&q.z<=1&&Math.abs(q.x)<.97&&Math.abs(q.y)<.93};
    }
    function applyView(dt){
      const [x,y,z,a,p,r]=view;
      if(hall){
        groundHeading=null;
        camera.fov=r;
        camera.position.set(x,pcCameraY(y),z);
        camera.rotation.set(p,-a,0,'YXZ');
        const ordinal=(Math.round(a/(Math.PI/2))%4+4)%4;
        const next=headings[ordinal];
        if(next!==headingText){headingText=next;events.heading?.(hall.code,next);}
      }else if(outdoorPose){
        camera.fov=r;camera.position.set(x,pcCameraY(y),z);camera.rotation.set(p,-a,0,'YXZ');
        if(skyDome)skyDome.position.copy(camera.position);
        // Ground wayfinding only: the model uses -Z as north, not the phone
        // compass or a surveyed site. Only notify when the visible sector changes.
        const sector=(Math.round(a/(Math.PI/4))%8+8)%8;
        if(sector!==groundHeading){groundHeading=sector;events.groundHeading?.(modelGroundHeadings[sector]);}
      }else{
        groundHeading=null;
        camera.position.set(x+Math.sin(a)*r*Math.cos(p),y+Math.sin(p)*r,z+Math.cos(a)*r*Math.cos(p));
        camera.lookAt(x,y,z);
        if(skyDome)skyDome.position.copy(camera.position);
      }
      if(thirdPerson&&walkCameraAvailable()){
        const atA2Sill=hall?.code==='A2'&&z>=A2_DOOR.localZ-.244&&z<=A2_DOOR.localZ+.136&&
          Math.abs(x-A2_DOOR.localX)<A2_DOOR.centerHalf+.25;
        const sill=atA2Sill?.0135:0;
        const body=pcUsable()?pc.body.state:null;
        const authoredFloor=outdoorPose?.floor??Math.max(sill,staff?.floor(hall,x,z)??0);
        const feet=body?.feet??authoredFloor,floor=body?.floor??authoredFloor;
        const crouch=body?clamp((PLAYER.standTop-body.top)/(PLAYER.standTop-PLAYER.crouchTop),0,1):0;
        const space=hall?'hall':'yard',keys=body?pc.input.snapshot(space):null,sprint=!!keys?.sprint;
        const [walkSpeed,runSpeed]=PLAYER.groundSpeeds[space];
        const shown=walkCamera.apply(scene,camera,view,{feet,floor,crouch,air:body?.air??false,vertical:body?.velocity??0,sprint,walkSpeed,runSpeed,forwardStride:keys?.f===1,
          blueHour:period==='blue-hour',dt,reduced:motion.matches,
          // Plant each boot on its surveyed entrance slope, without changing body support.
          renderFooting:(onA3Grade()||((hall?.code==='A1'||hall?.code==='B1')&&authoredFloor>0))?renderStaffFooting:null,
          plantStops:!!hall&&Math.abs(authoredFloor)<.003&&Math.abs(floor)<.003,
          renderYardGround:outdoorPose&&!hall?outdoorNav?.ground:null});
        canvas.dataset.walkCamera=shown?'third-person':walkCamera.nearTransition?'near-transition':'close';
        if(outdoorPose&&skyDome)skyDome.position.copy(camera.position);
        // The direction-only room sky uses world coordinates. Centre it on
        // the final shoulder camera, already adjusted for local obstacles.
        else if(hall&&staffSky)staffSky.position.set(camera.position.x+hall.x,camera.position.y,camera.position.z+hall.z);
      }else{
        if(hall&&staffSky)staffSky.position.set(x+hall.x,camera.position.y,z+hall.z);
        walkCamera.inactive();
        canvas.dataset.walkCamera=walkCameraAvailable()?'first-person':'orbit';
      }
      camera.updateProjectionMatrix();camera.updateMatrixWorld();
      const glass=scene.userData.residentStaffGlass;
      if(glass){
        let ready=false;
        for(const pane of glass.values()){
          if(!pane.check)continue;
          // Use the final first/shoulder lens once for both independently
          // loaded panes; actual opaque yard geometry still masks each.
          if(!ready){
            a2OutsideVP.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse);
            a2OutsideClip.setFromProjectionMatrix(a2OutsideVP);ready=true;
          }
          pane.room.visible=camera.position.z>=pane.z&&a2OutsideClip.intersectsBox(pane.bounds);
        }
      }
      const yardWorkcell=scene.userData.a2YardWorkcell;
      if(yardWorkcell){
        let ready=false;
        for(const {mesh,bounds} of yardWorkcell.parts){
          mesh.visible=false;
          if(!a2YardCaseThroughOpening(camera.position,bounds,yardWorkcell.closedFronts))continue;
          if(!ready){
            a2OutsideVP.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse);
            a2OutsideClip.setFromProjectionMatrix(a2OutsideVP);ready=true;
          }
          // The mouth itself may already be inside the camera's near cut.
          mesh.visible=a2OutsideClip.intersectsBox(bounds);
        }
        const cabinet=yardWorkcell.parts[0].mesh;
        if(cabinet.visible&&!yardWorkcell.hmiPrepared){
          yardWorkcell.hmiPrepared=true;addW01YardControlFace(T,cabinet);
        }
      }
      const nearA2Preview=scene.userData.a2BluePreviewPools;
      if(nearA2Preview){
        const distance=outdoorPose&&period==='blue-hour'
          ?Math.hypot(camera.position.x-A2_DOOR.worldX,camera.position.z-A2_DOOR.worldZ):Infinity;
        const gain=1-T.MathUtils.smoothstep(distance,4,10);
        for(const {lamp,power} of nearA2Preview){
          // Keep this blue-hour light group in one shader variant. Once the
          // unchanged falloff is zero, the preview casts no light in the yard.
          lamp.visible=period==='blue-hour';lamp.intensity=gain*power;
        }
      }
      const a2Aperture=scene.userData.a2YardContinuation;
      if(a2Aperture){
        a2OutsideVP.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse);
        a2OutsideClip.setFromProjectionMatrix(a2OutsideVP);
        a2Aperture.visible=a2OutsideClip.intersectsBox(a2OutsideDoor);
        const skyline=a2Aperture.userData.farA2Backdrop;
        if(skyline)skyline.visible=a2Aperture.visible&&a2BackdropInView(a2OutsideClip,skyline.userData.sightBounds);
      }
      if(!hall){
        const points=halls.map(item=>vec(item.x,item.h+2.7,item.z).project(camera));
        events.project(points);
      }else if(events.projectInside){
        const place=placeInspectionPoint;
        events.projectInside(hall.code,{
          hazards:hazardsInScene(hall.code).map(p=>{
            if(hall.code==='B2'&&p.key==='fork-noise')return traceB2Zone(p,place);
            const v=vec(...p.xyz),label=place(v,p.key);
            if(hall.code==='A3'&&p.key==='spray-booth'&&label.on&&p1BehindP2(v))label.on=false;
            if(hall.code==='A3'&&p.key==='spray-fan'&&label.on&&a3FanBehindP2(v))label.on=false;
            return label;
          }),
          crew:mappedCrew?actorSlots.map((p,i)=>place(p.anchor.getWorldPosition(anchorWorld),i)):[]
        });
      }
    }
    function walked(){
      if(!manuallyWalked){manuallyWalked=true;events.manualWalk?.();}
    }
    function rotateBy(radians){
      if((!hall&&!outdoorPose)||!view||!radians)return;
      clearAngle();to=null;view[3]=shortAngle(view[3]+radians,0);walked();schedule();
    }
    let heldCRecenter=null;
    function align(keepHeldC=false){
      if(!hall||!view)return false;
      // The in-canvas R shortcut only reorients the view. A currently
      // held C must stay held; toolbar, navigation and cancellation clear it.
      clearHeldInput(keepHeldC);
      const pose=view.slice();
      pose[3]=aisleHeading(hall,pose[0],pose[2],pose[3],indoorWalk);pose[4]=.05;
      walked();go(pose,false,220);
      heldCRecenter=keepHeldC===true&&pc?.input.held?to:null;
      return true;
    }
    function a2Floor(x,z){
      // Only the real upward-facing solid mesh at a step-height is footing.
      seamRay.set(vec(x,.36,z),vec(0,-1,0));seamRay.near=0;seamRay.far=.53;
      scene.updateMatrixWorld(true);
      const solids=scene.children.filter(o=>o.isMesh&&o.visible&&o.material&&!Array.isArray(o.material)&&
        o.geometry?.userData?.doorFinishOnly!==true&&
        !o.material.transparent&&!o.material.isMeshBasicMaterial&&!o.material.isShaderMaterial);
      for(const hit of seamRay.intersectObjects(solids,false)){
        const o=hit.object;
        if(!hit.face)continue;
        seamM.copy(o.matrixWorld);
        if(hit.instanceId!==undefined&&o.isInstancedMesh){o.getMatrixAt(hit.instanceId,seamN);seamM.multiply(seamN);}
        if(seamNormal.copy(hit.face.normal).transformDirection(seamM).y>=.61)return hit.point.y;
      }
      return null;
    }
    function loadVisibleScene(next,which='robot',options={}){
      portalDirections.clear();
      pc?.input.reset();pc?.body.reset();
      seamBird=null;seamDenied=null;heldStaff=null;portalFirstFrame=false;
      return load(next,which,{crewCount:options.crewCount??null,crewCapacity:options.crewCapacity??null});
    }
    function carryThroughPortal(previous,next,side){
      if(seamBusy||!events.allowA2Portal)return false;
      const a2=halls.find(p=>p.code===A2_DOOR.code);if(!a2)return false;
      const plane=side==='inside'?A2_DOOR.localZ:A2_DOOR.worldZ;
      if(seamDenied===side&&Math.abs(previous[2]-plane)>.43){
        seamDenied=null;events.a2PortalFeedbackCleared?.();
      }
      const request=detectA2Crossing(previous,next,side,a2);
      if(!request){
        if(!a2PlaneIntent(previous,next,side,a2))return false;
        if(seamDenied!==side)events.a2PortalBlocked?.('靠 A2-02 通口中间接续，未检查过的边缘不会切场。');
        seamDenied=side;return true;
      }
      if(seamDenied===side)return true;
      if(!pcAtPortalReady()){
        postureSeamAttempt=pc?.body.state.air?'air':'low';
        return true;
      }
      const authorization=events.allowA2Portal(request);
      if(!authorization){
        seamDenied=side;
        events.a2PortalBlocked?.('此入口当前不能接续到另一侧，可原路返回。');
        return true;
      }
      const crossed=()=>events.didCrossA2Portal?.(request,a2);
      const failed=()=>{seamDenied=side;events.a2PortalBlocked?.();};
      return commitPortal(request,side==='outside'?a2:null,authorization,side==='outside',crossed,failed);
    }
    function commitPortal(request,nextHall,authorization,arriving,done,failed,priorProbe=null){
      portalDirections.clear();
      const keepOrbit=savedOrbit??seamBird,oldStaff=staff?.bindings,oldStaffCrew=staffCrew,oldStaffSky=staffSky;
      const old=[scene,hall,walkGrid,indoorWalk,light,reflections,crew,sun,skyDome,
        view,from,to,start,duration,clock,manuallyWalked,headingText,sceneCrew,actorSlots,
        mappedCrew,outsideReturn,outdoorNav,outdoorPose,storedGround,savedOrbit,seamBird,activeCrewCount];
      const clips=[camera.near,camera.far,camera.fov],activeHeld=Array.from(moveKeys),heldPointers=[...pointers];
      const restore=()=>{
        if(staff&&staff.bindings!==oldStaff){staff.forget(staff.bindings);staff.assign(oldStaff);}
        staffCrew=oldStaffCrew;staffSky=oldStaffSky;
        if(scene&&scene!==old[0])dispose(scene,old[0]);
        if(reflections&&reflections!==old[5])reflections.target.dispose();
        [scene,hall,walkGrid,indoorWalk,light,reflections,crew,sun,skyDome,
         view,from,to,start,duration,clock,manuallyWalked,headingText,sceneCrew,actorSlots,
         mappedCrew,outsideReturn,outdoorNav,outdoorPose,storedGround,savedOrbit,seamBird,activeCrewCount]=old;
        [camera.near,camera.far,camera.fov]=clips;
        activeHeld.forEach(k=>moveKeys.add(k));heldPointers.forEach(([k,v])=>pointers.set(k,v));
        schedule();
      };
      seamBusy=true;
      let committed=false;
      try{
        if(arriving)seamBird=keepOrbit;
        const accepted=load(nextHall,'robot',{crewCount:nextHall?authorization.crewCount:null,
          transfer:request,orbitForWalk:seamBird,priorProbe});
        if(!accepted){
          restore();failed();return true;
        }
        committed=true;seamDenied=null;
        if(thirdPerson&&!motion.matches&&!document.hidden&&request.type==='physical-door-seam')walkCamera.carryRecovery(old[0],scene);
        // A3's open personnel door preserves only a visible, continuous forward stride.
        if(thirdPerson&&!motion.matches&&!document.hidden&&request.kind==='staff-door-seam'&&request.code==='A3'&&
           pc?.input.snapshot(arriving?'hall':'yard').f===1)walkCamera.carryStride(old[0],scene,view[3]);
        // A verified A2 return to the yard starts a new stop notice visit.
        if(!arriving&&request.type==='physical-door-seam'){
          groundStoppedSince=0;groundStoppedNotice=false;
        }
        // The first destination frame keeps the verified eye and foot plane.
        pcMoved(view[0],view[2],outdoorPose?.floor??null);
        if(staff&&oldStaff!==staff.bindings)staff.forget(oldStaff);
        if(old[0]){dispose(old[0],scene);old[5]?.target.dispose();}
        // The same focused canvas receives keyup after the atomic transition.
        activeHeld.forEach(k=>moveKeys.add(k));
        // The same canvas still owns an established primary-button look drag.
        // A tap, pinch or cancelled capture must never become a destination pick.
        for(const [id,p] of heldPointers){
          if(!canvas.hasPointerCapture?.(id))continue;
          if(heldPointers.length===1&&p.type==='mouse'&&p.travel>=6&&
             !lockedLook()&&document.activeElement===canvas&&!document.hidden)
            pointers.set(id,{...p,orbitTarget:undefined,tapTurn:null,portalDrag:true});
          else canvas.releasePointerCapture?.(id);
        }
        portalFirstFrame=true;
        done();
        return true;
      }catch(error){
        if(!committed){restore();failed();}
        console.warn('模型门口切换未完成',error);
        return true;
      }finally{seamBusy=false;}
    }
    function staffIndoorProbe(x,z){
      if(!staff||!hall||!indoorWalk?.free(x,z,staff.dynamics(staffCrew())))return null;
      const floor=a2Floor(x,z);
      return floor===null?null:{x,z,floor};
    }
    let heldStaff=null;
    function carryStaff(entry,previous,next){
      if(!entry||seamBusy||!events.allowStaffPortal)return false;
      const heldHere=heldStaff?.code===entry.d.code;
      if(staff.sweepBusy(entry,previous,next))return true;
      const request=staff.seam(entry,previous,next);
      if(!request){
        if(heldHere){
          // The existing move was accepted and no new seam was attempted.
          const before=Math.hypot(previous[0]-entry.pos[0],previous[2]-entry.pos[1]);
          const after=Math.hypot(next[0]-entry.pos[0],next[2]-entry.pos[1]);
          if(after>.72&&after>before+1e-6){heldStaff=null;events.staffPortalFeedbackCleared?.();}
        }
        return false;
      }
      if(heldHere&&Math.hypot(previous[0]-entry.pos[0],previous[2]-entry.pos[1])>.72)heldStaff=null;
      if(!pcAtPortalReady()){
        // Only an open, centred crossing is waiting for the walking posture.
        if(request.kind==='staff-door-seam')postureSeamAttempt=pc?.body.state.air?'air':'low';
        return true;
      }
      const notify=reason=>{
        const copy={'door-not-fully-open':'等门扇完全打开再通过。','use-verified-staff-throat':'请从这个人员入口中央通过。',
          'scope-denied':'当前权限不能接续到另一侧，可原路返回。',
          'actual-floor-unverified':'这里的模型地面暂未核实，请退一步。',
          'destination-unavailable':'对面的模型地面暂不能站立，请后退再尝试。'};
        if(heldStaff?.code!==entry.d.code||heldStaff.reason!==reason){
          heldStaff={code:entry.d.code,reason};
          events.staffPortalBlocked?.(copy[reason],reason);
        }
      };
      if(request.kind==='hold'){notify(request.reason);return true;}
      const authorization=events.allowStaffPortal(request);
      if(!authorization){notify('scope-denied');return true;}
      // Freeze the source floor observation before building the destination;
      // a failed transaction cannot accidentally probe through the other scene.
      const [x,,z]=previous,probe=entry.realm==='yard'?outdoorNav?.pose(x,z):staffIndoorProbe(x,z);
      if(!probe){notify('actual-floor-unverified');return true;}
      const priorProbe=(X,Z)=>Math.hypot(x-X,z-Z)<1e-6?probe:null;
      const arrived=()=>{
        heldStaff=null;
        events.didCrossStaffPortal?.(request,entry.hall);
      };
      return commitPortal(request,request.destination==='hall'?entry.hall:null,authorization,
        entry.realm==='yard',arrived,()=>notify('destination-unavailable'),priorProbe);
    }
    // Quiet, truthful feedback when real ground collision rejects a
    // continuous walking input. No route change, timer loop or hidden-wall
    // inference. Brief pauses, tiny steps and cancelled inputs stay quiet.
    // A quick, solitary walking key can be released before the next animation
    // frame ever samples it. Apply only that recorded hold, through normal
    // swept movement. A processed frame, another key, a lost view or focus
    // cancels this receipt; continuous movement still belongs to the frame loop.
    let unpaintedTap=null;
    function tapInputLive(){
      return alive&&visible&&!document.hidden&&document.hasFocus?.()!==false&&canvas.isConnected&&document.activeElement===canvas&&
        !seamBusy&&!portalFirstFrame&&(hall?indoorWalk:outdoorPose)&&canvas.dataset.ready===(hall?.code??'outside')&&
        inputAvailable()&&!document.querySelector?.('dialog[open]')&&pcAtPortalReady()&&!pointers.size;
    }
    function armTap(e){
      if(e.target!==canvas||e.repeat||!walkKeys.has(e.code)||e.isComposing||e.ctrlKey||e.metaKey||e.shiftKey||e.altKey||!tapInputLive())return;
      unpaintedTap={code:e.code,scene,pose:view.slice(0,5),now:performance.now(),stamp:e.isTrusted?e.timeStamp:null};
    }
    function finishTap(e,tap){
      if(!tap||e.target!==canvas||tap.code!==e.code||tap.scene!==scene||e.defaultPrevented||e.isComposing||e.ctrlKey||e.metaKey||
         e.shiftKey||e.altKey||!tapInputLive()||!tap.pose.every((n,i)=>n===view[i]))return;
      const now=performance.now(),elapsed=now-tap.now;
      if(e.isTrusted&&(!Number.isFinite(e.timeStamp)||e.timeStamp<now-166||e.timeStamp>now+1))return;
      const ms=e.isTrusted&&Number.isFinite(tap.stamp)&&Number.isFinite(e.timeStamp)?e.timeStamp-tap.stamp:elapsed;
      if(!(ms>0&&ms<=83&&elapsed>=0&&elapsed<=166))return;
      const d=ms*.001*PLAYER.groundSpeeds[hall?'hall':'yard'][0],c=e.code;
      const f=c==='KeyW'||c==='ArrowUp'?1:c==='KeyS'||c==='ArrowDown'?-1:0;
      const r=c==='KeyD'||c==='ArrowRight'?1:c==='KeyA'||c==='ArrowLeft'?-1:0;
      step(f*d,r*d,true);schedule();
    }
    let groundStoppedSince=0,groundStoppedLast=0,groundStoppedNotice=false;
    function noteGroundTravel(blocked,distance,stepButton=false,awayFromStaffDoors=false){
      if(roadTraffic()||!outdoorPose)return;
      // The same fixed yard shell still blocks the course viewer. Keep
      // door, permission and transition feedback exclusive to their own paths.
      if(staff&&blocked&&(!awayFromStaffDoors||heldStaff||seamDenied||seamBusy||portalFirstFrame)){
        groundStoppedSince=0;return;
      }
      if(!blocked){
        groundStoppedSince=0;
        if(groundStoppedNotice){groundStoppedNotice=false;events.groundStopped?.(false);}
        return;
      }
      if(distance<.006||document.hidden||!pcAtPortalReady())return;
      const now=performance.now();
      if(!groundStoppedSince||now-groundStoppedLast>140)groundStoppedSince=now;
      groundStoppedLast=now;
      if(!groundStoppedNotice&&(stepButton||now-groundStoppedSince>=320)){
        groundStoppedNotice=true;events.groundStopped?.(true);
      }
    }
    let indoorStoppedSince=0,indoorStoppedLast=0,indoorNotice=null;
    function noteIndoorTravel(reason,stepButton=false){
      if(!reason){
        indoorStoppedSince=indoorStoppedLast=0;
        if(indoorNotice){indoorNotice=null;events.indoorStopped?.(null);}
        return;
      }
      if(document.hidden||!pcAtPortalReady()){noteIndoorTravel(null);return;}
      const now=performance.now();
      if(!indoorStoppedSince||now-indoorStoppedLast>140)indoorStoppedSince=now;
      indoorStoppedLast=now;
      if(!indoorNotice&&(stepButton||now-indoorStoppedSince>=320)){
        indoorNotice=reason;events.indoorStopped?.(reason);
      }
    }
    function step(forward,strafe,fromHeldKey=false,firstStaffTap=false){
      postureSeamAttempt=null;
      const still=moveStep(forward,strafe,fromHeldKey,firstStaffTap);
      syncPortalPostureHint(postureSeamAttempt);
      return still===true;
    }
    function moveStep(forward,strafe,fromHeldKey,firstStaffTap){
      const a=view[3];
      let dx=Math.sin(a)*forward+Math.cos(a)*strafe,dz=-Math.cos(a)*forward+Math.sin(a)*strafe;
      const staffHere=staffEntry();
      const seamNear=(hall?.code==='A2'&&Math.abs(view[2]-A2_DOOR.localZ)<2.7)||
        (outdoorPose&&Math.abs(view[2]-A2_DOOR.worldZ)<2.7);
      // Outside, parallel or outward travel cannot enter A2. Keep the actual
      // distance even on a slow keyboard frame; moveOutdoor still sweeps it.
      const staysOut=outdoorPose&&dz>=-1e-9&&
        view[2]>=A2_DOOR.worldZ&&view[2]+dz>=A2_DOOR.worldZ;
      // An indoor keyboard step moving away or sideways cannot reach the
      // transfer plane even if a real blocker redirects the full step.
      const staysIn=seamNear&&fromHeldKey&&hall?.code==='A2'&&dz<=1e-9&&
        view[2]+Math.hypot(dx,dz)<A2_DOOR.localZ;
      if(seamNear&&!staysOut&&!staysIn&&Math.abs(view[0]-A2_DOOR.worldX)<3.2){
        // Limit a single real step below the seam probe budget even on the
        // permitted 83ms frame cap or two simultaneous travel keys.
        const distance=Math.hypot(dx,dz),limit=.224;
        if(distance>limit){dx*=limit/distance;dz*=limit/distance;}
      }
      if(staffHere){
        // Includes 83ms frames and simultaneous forward/strafe, independent
        // from the observed A2 motion. Token acceptance never widens steps.
        const len=Math.hypot(dx,dz),limit=.223;
        // Deep inside, a real key moving away or parallel cannot reach even
        // the 1.42m inner leaf sweep plus body clearance, including a slide.
        const beyondSweep=fromHeldKey&&staffHere.realm==='hall'&&dz<=1e-9&&
          staffHere.pos[1]-view[2]>2+len;
        if(len>limit&&!beyondSweep){dx*=limit/len;dz*=limit/len;}
      }
      if(outdoorPose){
        const result=moveOutdoor(outdoorNav,outdoorPose,dx,dz);
        if(result.moved){
          const p=result.pose,next=[p.x,p.eye,p.z,...view.slice(3)];
          if(!pcAllowSegment(p.x,p.z,p.floor))return;
          if(carryThroughPortal(view.slice(),next,'outside')||carryStaff(staffHere,view.slice(),next))return;
          outdoorPose=p;view[0]=p.x;view[1]=p.eye;view[2]=p.z;pcMoved(p.x,p.z,p.floor);
          noteGroundTravel(false,0);
        }else if(!seamNear||Math.abs(view[0]-A2_DOOR.worldX)>=3.2||
                 (dz>=0&&seamDenied!=='outside')){
          // Along/across the mouth without approaching the entrance, an
          // actual stop can use the normal ground feedback, not a door warning.
          const away=!staffHere&&(!seamNear||Math.abs(view[0]-A2_DOOR.worldX)>=3.2);
          noteGroundTravel(true,Math.hypot(dx,dz),!fromHeldKey,away);
        }
        dirty=true;return;
      }
      if(hall){
        if(indoorWalk){
          let stillEye=false;
          const moved=indoorWalk.move(view[0],view[2],dx,dz);
          const travel=Math.hypot(moved.x-view[0],moved.z-view[2]);
          const atA2Portal=hall.code==='A2'&&Math.abs(view[2]-A2_DOOR.localZ)<2.7&&
                           Math.abs(view[0]-A2_DOOR.localX)<3.2;
          if(fromHeldKey&&!staffHere&&!atA2Portal){
            if(moved.blocked&&travel<.0001&&Math.hypot(dx,dz)>=.006&&
               !['invalid-input','invalid-static-start'].includes(moved.source)){
              noteIndoorTravel(moved.source==='edge-of-modelled-floor'?'edge':'obstacle');
              // Only the settled first-person eye at a confirmed fixed obstruction.
              // The walking sweep, live people, doors and feedback keep running.
              if(indoorNotice&&travel===0&&!thirdPerson&&!to&&!pc?.body.active&&
                 !pointers.size&&!opticalInputPending&&!moveKeys.has('KeyQ')&&!moveKeys.has('KeyE')){
                const fixed=indoorWalk.move(view[0],view[2],dx,dz,{actors:[]});
                stillEye=fixed.blocked&&fixed.source===moved.source&&fixed.x===view[0]&&fixed.z===view[2];
              }
            }else noteIndoorTravel(null);
          }else if(firstStaffTap&&staffHere&&moved.blocked&&travel<1e-7&&
                   heldStaff?.code!==staffHere.d.code&&pcAtPortalReady()&&
                   !['invalid-input','invalid-static-start'].includes(moved.source)){
            // Only a wholly rejected indoor button tap. Confirm a fixed obstacle
            // without actors: moving doors/people and denied crossings have their own cues.
            const fixed=indoorWalk.move(view[0],view[2],dx,dz,{actors:[]});
            if(fixed.blocked&&fixed.source===moved.source&&Math.hypot(fixed.x-view[0],fixed.z-view[2])<1e-7)
              noteIndoorTravel(moved.source==='edge-of-modelled-floor'?'edge':'obstacle',true);
            else noteIndoorTravel(null);
          }else noteIndoorTravel(null);
          if(travel>1e-7){
            if(!pcAllowSegment(moved.x,moved.z))return;
            let eye=view[1];
            // The A1 ramp toe extends beyond the door's interaction range.
            // Check both ends so stepping off its real slope also settles
            // the eye to the flat slab; this never changes portal reach.
            const onA1Ramp=hall.code==='A1'&&staff&&
              (staff.floor(hall,view[0],view[2])>0||staff.floor(hall,moved.x,moved.z)>0);
            if(staffHere||onA3Grade()||onA1Ramp){
              const ground=staff.floor(hall,moved.x,moved.z),nextEye=ground+1.655;
              eye=view[1]+clamp(nextEye-view[1],-.075,.075);
              if(staffHere&&carryStaff(staffHere,view.slice(),[moved.x,eye,moved.z,...view.slice(3)]))return;
            }
            if(hall.code==='A2'&&Math.abs(moved.z-A2_DOOR.localZ)<2.5&&
              Math.abs(moved.x-A2_DOOR.localX)<A2_DOOR.centerHalf+.25){
              // This shared plate in weldDocks is 19 mm deep and has its
              // centre at y=.004; the calibrated local span is D-.244 to
              // D+.136. Reconcile eye height smoothly without scanning the
              // complete scene on every frame. Exact target is probed at cut.
              const sill=moved.z>=A2_DOOR.localZ-.244&&moved.z<=A2_DOOR.localZ+.136?.0135:0;
              const d=sill+A2_DOOR.eyeOffset-eye;
              eye+=clamp(d,-.019,.019);
              if(carryThroughPortal(view.slice(),[moved.x,eye,moved.z,...view.slice(3)],'inside'))return;
            }
            view[0]=moved.x;view[1]=eye;view[2]=moved.z;pcMoved(moved.x,moved.z);walked();
          }
          if(!stillEye)dirty=true;
          return stillEye;
        }
        if(walkGrid){
          if(moveInAisles(walkGrid,view,dx,dz,true))walked();
          dirty=true;return;
        }
        const z=clamp(view[2]+dz,-hall.d/2+1.5,hall.d/2-1.5);
        view[2]=z;view[0]=clamp(view[0]+dx,-1.92,1.92);
      }else{
        view[0]=clamp(view[0]+dx*9,-75,75);view[2]=clamp(view[2]+dz*9,-48,50);
      }
      dirty=true;
    }
    // Scope this to a fresh engine's first bird's-eye frame. The r160
    // compileAsync promise has no cancellation, so this mount owns its poll.
    let firstFrameAttempt=events.yardWarmup===true,yardCompile=null,rendererLossReported=false;
    function reportRendererLoss(){
      if(!alive||rendererLossReported)return;
      rendererLossReported=true;
      cancelYardCompile();visible=false;clearHeldInput();events.lost();
    }
    function cancelYardCompile(){
      const previous=yardCompile;
      if(!previous)return;
      yardCompile=null;
      clearTimeout(previous.timer);
      previous.programs.length=0;
    }
    function warmFirstYard(){
      if(hall||outdoorPose||!film||staff||events.roadTrafficFactory||document.hidden||
        T.REVISION!=='160'||typeof renderer.compile!=='function'||
        !renderer.extensions.has('KHR_parallel_shader_compile'))return false;
      const gl=renderer.getContext();
      if(gl.isContextLost()||!Array.isArray(renderer.info.programs))return false;
      const deadline=performance.now()+240;
      const previous=new Set(renderer.info.programs);
      try{film.preparePrograms(scene,camera);}
      catch(error){console.warn('厂区模型未能预编译，将继续按原方式绘制。',error);return false;}
      const programs=renderer.info.programs.filter(p=>!previous.has(p));
      if(!programs.length||programs.some(p=>typeof p.isReady!=='function')||gl.isContextLost()||
        performance.now()>=deadline)return false;
      const ticket={programs,timer:0};
      yardCompile=ticket;
      function poll(){
        if(yardCompile!==ticket)return;
        if(!alive||!canvas.isConnected||document.hidden||gl.isContextLost()){
          cancelYardCompile();return;
        }
        if(performance.now()<deadline){
          try{
            ticket.programs=ticket.programs.filter(program=>!program.isReady());
            if(ticket.programs.length){ticket.timer=setTimeout(poll,10);return;}
          }catch(error){console.warn('厂区模型预编译未能完成，将继续按原方式绘制。',error);}
        }
        cancelYardCompile();
        schedule(); // The ordinary draw owns the genuine ready signal.
      }
      ticket.timer=setTimeout(poll,10);
      return true;
    }
    function draw(time){
      animID=0;
      if(!alive||!visible||!scene||yardCompile)return;
      // A physical scale change may arrive just before the observer event.
      if(currentDpr()!==displayDpr)resize();
      if(firstFrameAttempt){
        firstFrameAttempt=false;
        if(warmFirstYard())return;
      }
      const dt=Math.min(.083,(time-last)/1000||0);last=time;
      const frameScene=scene,landing=portalFirstFrame;
      portalFirstFrame=false;
      if(!landing&&to){
        const t=clamp((time-start)/duration,0,1),lead=buttonStep?.to===to?buttonStep.lead:0;
        const f=t*t*(3-2*t)+lead*t*(1-t)*(1-t);
        // Settle the explicit campus reset exactly so later aspect changes
        // can identify that shot without treating any manual zoom as equal.
        const next=t===1&&!hall&&!outdoorPose&&defaultYardShot(to,camera.aspect)?to.slice():
          from.map((n,i)=>n+(to[i]-n)*f);
        let stopped=false;
        if(indoorWalk&&Math.hypot(next[0]-view[0],next[2]-view[2])>1e-7){
          // A walking person can enter the eased path after the preset or
          // touch step starts; stop that step instead of crossing the model.
          const moved=indoorWalk.move(view[0],view[2],next[0]-view[0],next[2]-view[2],{slide:false});
          next[0]=moved.x;next[2]=moved.z;stopped=moved.blocked;
        }
        applyRoomMotionView(next,to===staffFootedTween);dirty=true;
        if(stopped||t>=1){
          to=null;
          if(!stopped&&pendingAngle?.legs?.length){
            const leg=pendingAngle.legs.shift();
            tween(leg.pose,leg.ms,time);
          }else if(pendingAngle)finishAngle(pendingAngle.key,pendingAngle.pose);
        }
      }
      unpaintedTap=null;
      let pcTravel=false,stillIndoorEye=false;
      // Paint the exact verified arrival first. Held input remains owned by
      // the same canvas and resumes on the following animation frame.
      if(!landing&&pcUsable()){
        const keys=pc.input.snapshot(hall?'hall':'yard');
        const pcDT=pc.inputStart===null?dt:Math.max(0,Math.min(dt,(time-pc.inputStart)/1000));
        pc.inputStart=null;
        // A2 vertical and swept-body checks ask for identical downward
        // rays before any dynamic scene update. Reuse only exact same-frame
        // support points. Portal verification still probes the scene itself.
        const airborneTravel=hall?.code==='A2'&&(keys.f||keys.s)&&
          (keys.jump||(pc.body.active&&pc.body.state.air));
        if(airborneTravel)pcFloorFrame={scene,points:[]};
        try{
          const postureChanged=pcAdvance(pcDT,keys);
          // A held C at the fully lowered posture is still an active input,
          // but the static view can settle instead of repainting as motion.
          pcTravel=!!(keys.f||keys.s||pc.body.animated&&
            (postureChanged||!keys.crouch||!pc.body.atCrouchRest));
          if(keys.f||keys.s)stillIndoorEye=step(keys.f*pcDT*keys.speed,keys.s*pcDT*keys.speed,true)&&!postureChanged;
        }finally{pcFloorFrame=null;}
      }
      // A committed seam already scheduled the next frame. Let the veil
      // paint before the new world's cold WebGL submission.
      if(scene!==frameScene){schedule();return;}
      if(!landing&&moveKeys.size){
        const travelDT=fallbackTravelStart===null?dt:Math.max(0,Math.min(dt,(time-fallbackTravelStart)/1000));
        const turnDT=fallbackTurnStart===null?dt:Math.max(0,Math.min(dt,(time-fallbackTurnStart)/1000));
        fallbackTravelStart=fallbackTurnStart=null;
        const k=(a,b)=>Number(moveKeys.has(a)||moveKeys.has(b));
        if(hall||outdoorPose)rotateBy((Number(moveKeys.has('KeyE'))-Number(moveKeys.has('KeyQ')))*turnDT*1.58);
        const f=k('KeyW','ArrowUp')-k('KeyS','ArrowDown'),s=k('KeyD','ArrowRight')-k('KeyA','ArrowLeft');
        if(f||s){
          const speed=(outdoorPose?2.5:3.6)/Math.max(1,Math.hypot(f,s));
          stillIndoorEye=step(f*travelDT*speed,s*travelDT*speed,true);
        }
      }
      if(scene!==frameScene){schedule();return;}
      const active=staffEntry();
      const staffAnimating=!document.hidden&&!!(hall||outdoorPose)&&staff?.update(view,staffCrew,time,motion.matches);
      if(staffAnimating){renderer.shadowMap.needsUpdate=true;dirty=true;}
      if(!document.hidden)drawStaffInterior(active);
      const traffic=roadTraffic(),drive=!!(traffic?.active()&&!paused&&!document.hidden&&!motion.matches);
      traffic?.setLighting?.(period);
      if(drive&&updateRoadTraffic(traffic,time))dirty=true;
      // Stop carrying the last swept interval after the preview stops.
      // Deleting the drive timestamp gates this to one settle per pause.
      else if(traffic&&!drive&&lastTrafficFrame.delete(traffic))traffic.settleFootprints?.();
      // Once per legitimate near-window approach, not a continuous street
      // animation. Orbit, reduced motion and indoor shots remain unchanged.
      const gateLook=gateAttention.get(scene)?.update(time,outdoorPose?.x??0,outdoorPose?.z??0,
        !hall&&!!outdoorPose&&!motion.matches&&!paused&&!document.hidden);
      if(gateLook?.changed)dirty=true;
      const moving=!!(moveKeys.size||pointers.size||to||pcTravel);
      // Effective relative turns and wheel bursts affect only the next drawing.
      // Holding pointer lock or resting at a zoom limit is not motion.
      const opticalInput=opticalInputPending;opticalInputPending=false;
      // A held contact is not a moving camera. Bridge ordinary 30Hz input
      // on a 60Hz display, then restore the stationary floor even before release.
      const heldOptic=pointers.size>0&&time-lastPointerOptic<=100;
      const opticsMoving=!!((!stillIndoorEye||staffAnimating||ppeCabinets.get(scene)?.swinging)&&(moveKeys.size||pcTravel)||to||heldOptic||opticalInput);
      const animate=!!(hall&&crew&&!paused&&!document.hidden);
      if(animate){
        clock+=dt;
        if(time-lastActor>=(slow?41:16)){
          crew(clock,view);lastActor=time;
          // Retain the original warm-up/cadence probe, then skip no-op ambient paints.
          if(renderCount<6||sceneCrew.length||hall.code==='A2'||reflections||staff||thirdPerson||moving)dirty=true;
        }
      }
      const cupboard=ppeCabinets.get(scene);
      if(!document.hidden&&cupboard?.step(dt)){renderer.shadowMap.needsUpdate=true;dirty=true;}
      const sceneDirty=dirty||settling||walkCamera.animating;
      if(sceneDirty||film?.fading){
        const t=performance.now();
        // Keep motion timing, but do not submit the first frame of a scene the UI is replacing.
        const superseded=renderCount===0&&events.sceneLoadQueued?.();
        if(superseded){
          applyView(dt);settling=moving;
        }else if(!sceneDirty&&!opticsMoving){
          // The settled camera and every scene/light dirty source above are
          // unchanged. Only contactBlend advances; reuse that exact frame.
          film.composite(false,time,motion.matches);
        }else{
          applyView(dt);
          if(!document.hidden)restoreOpenA3Sight();
          const paintScene=scene,firstPaint=renderCount===0;
          try{
            reflections?.moving(opticsMoving,time,animate&&!motion.matches);
            if(reflections&&!opticsMoving&&(renderCount%8===0||!animate||renderer.shadowMap.needsUpdate||settling))reflections.reflect(renderer,camera);
            settling=opticsMoving;
            const a2Window=scene.userData.a2YardContinuation?.visible===true;
            const staffBlue=film&&period==='blue-hour'&&staffSky&&hall&&active?.d.code===hall.code&&
              (hall.code==='B1'||hall.code==='A1')&&staff.session.snapshot(hall.code)?.phase==='open'?active.d:null;
            if(film){
              // Keep the existing B2 daylight shafts proportional to the
              // authored blue-hour sun, not to daytime exposure.
              const shaftEnergy=hall?.code==='B2'&&period==='blue-hour'?sun.intensity/7.65:1;
              film.draw(scene,camera,hall,sun,opticsMoving,time,motion.matches,!!staffSky&&(!scene.userData.a2YardContinuation||a2Window),
                a2Window?period:null,staffBlue,shaftEnergy);
            }
            else renderer.render(scene,camera);
          }catch(error){
            if(!firstPaint)throw error;
            if(!alive||scene!==paintScene||rendererLossReported)return;
            // Synchronous assembly is already complete. A failed first
            // submission would never signal ready or release the busy UI.
            console.warn('三维首帧未能绘制，将使用原有文字回退。',error);
            reportRendererLoss();return;
          }
        }
        if(!superseded){
          renderCount++;
          if(renderCount===1){
            canvas.dataset.ready=hall?.code||'outside';events.ready?.();
            if(landing&&scene===frameScene)adoptPortalDirections();
          }
          if(sceneDirty||moving){publishPpeCabinet(moving);events.staffCourseDraw?.();}
          if(renderCount===6&&time>0&&performance.now()-t>125&&animate)slow=true;
        }
        dirty=false;
      }
      if(!animID&&(moveKeys.size||pc?.input.held||pc?.body.animated||to||animate||staffAnimating||drive||opticalInput||heldOptic||gateLook?.active||walkCamera.animating||cupboard?.swinging||film?.fading))animID=requestAnimationFrame(draw);
    }
    function load(next,which='robot',{crewCount=null,crewCapacity=null,transfer=null,orbitForWalk=null,priorProbe=null}={}){
      unpaintedTap=null;opticalInputPending=false;lastPointerOptic=lastWheelZoom=-Infinity;cancelYardCompile();
      activeCrewCount=crewCount;
      outdoorNav=null;outdoorPose=null;storedGround=null;savedOrbit=null;
      if(!transfer&&!hall&&next&&renderCount>0&&view)outsideReturn={code:next.code,pose:view.slice(),aspect:camera.aspect};
      const exterior=!next&&hall&&outsideReturn?.code===hall.code&&
        sameOrbitAspect(outsideReturn.aspect)?outsideReturn.pose:null;
      if(!transfer&&!next)outsideReturn=null;
      if(scene&&!transfer){staff?.forget(staff.bindings);staff?.assign([]);dispose(scene);reflections?.target.dispose();}
      noteIndoorTravel(null);pointers.clear();moveKeys.clear();fallbackTravelStart=fallbackTurnStart=null;hall=next;walkGrid=WALK_GRIDS[hall?.code];scene=new T.Scene();clock=0;manuallyWalked=false;headingText=null;
      const kitScene=scene;
      staffSky=null;
      const api=kit(scene,!!hall,()=>{if(scene===kitScene&&alive){renderer.shadowMap.needsUpdate=true;schedule();}},
        null,null,hall?.code==='A2'?a2PaintSources:null,hall?null:yardTileSources);
      if(hall?.code==='A2')api.arm=armModels(api);
      if(hall?.code==='A3'){
        const covers=scene.userData.a3FanP2Covers=[];
        api.a3FanP2Cover=(x,y,z,w,h,d)=>covers.push(new T.Box3(
          vec(x-w/2,y-h/2,z-d/2),vec(x+w/2,y+h/2,z+d/2)));
      }
      const a1Marks=hall?.code==='A1'?[]:null;
      if(a1Marks)api.a1FloorMark=(x,z,w,d,color,yaw=0)=>a1Marks.push([x,z,w,d,color,yaw]);
      if(hall?.code==='B2')api.b2FloorMark=api.b2SlabInk;
      if(hall){
        interior(api,hall,staff?.configure(hall));buildMachines(api,hall);
        staff?.nearFacade(buildHalls,api,hall);
        reflections=polishedFloor(scene,hall,a1Marks);
        camera.near=.06;camera.far=86;camera.fov=camera.aspect<1?77:61;
      }else{
        surroundings(api,scene);buildHalls(api,halls,{...staff?.configure(null),frontRainTips:true});buildYard(api,halls,null,yardFinishSource);
        const a2=halls.find(room=>room.code==='A2');
        if(a2){
          const parts=[makeW01YardControlCase(T,a2)];
          // The optical face sits 3.5 cm in front of the existing cabinet body.
          parts[0].bounds.max.z=Math.max(parts[0].bounds.max.z,a2.z+8.058);
          const [g,m]=makeW01RollerDrive(T);
          // Match this static tail drive through A2–02, never add it to yard physics.
          g.userData.doorFinishOnly=true;g.computeBoundingBox();
          const mesh=new T.InstancedMesh(g,m,1);
          mesh.name='A2 yard / W01 roller drive';
          mesh.position.set(a2.x,0,a2.z);
          mesh.visible=false;mesh.receiveShadow=true;
          parts.push({mesh,bounds:g.boundingBox.clone().translate(mesh.position)});
          const closedFronts=halls.filter(room=>room.code==='B1'||room.code==='B2').map(room=>{
            const z=room.z+room.d*.5;
            return new T.Box3(vec(room.x-room.w*.5+.13,.035,z),vec(room.x+room.w*.5-.13,room.h-.18,z));
          });
          scene.userData.a2YardWorkcell={parts,closedFronts};
          for(const {mesh} of parts)scene.add(mesh);
        }
        if(events.roadTrafficFactory){
          try{
            const district=events.roadTrafficFactory(T,scene);
            if(district?.active())trafficByScene.set(scene,district);
          }catch(err){console.warn('仅省略室外交通演示。',err);}
        }
        reflections=null;camera.near=.58;camera.far=930;camera.fov=44;
      }
      api.finish();
      if(hall?.code==='A3')scene.userData.a3P2PinShells=scene.children.filter(o=>
        o.isMesh&&o.geometry?.name==='P2 Cassettes / Continuous cold-formed tunnel skin');
      b2StaticInstances=new Set(hall?.code==='B2'?scene.children.filter(o=>o.isInstancedMesh):[]);
      b2OccluderIndex=null;
      indoorWalk=hall?makeIndoorWalk(T,scene.children,hall,{additionalSupport:staff?.extraSupport(hall)??[]}):null;
      // Real animated hinge groups remain separate from the static indoor
      // bake. The yard builder knows to ignore those meshes and query their
      // actual dynamic envelopes instead.
      staff?.assign(staff.buildBindings(scene,hall));
      if(hall?.code==='B1'&&events.ppeCupboardMount?.('B1')===true){
        // The gliding leaf and entire cupboard are underneath the existing
        // bench collision footprint in all positions. No new walk mesh.
        const cupboard=makeB1TeachingCupboard(T);
        scene.add(cupboard.root);
        ppeCabinets.set(scene,bindB1TeachingCupboard(T,cupboard,scene));
      }

      mappedCrew=!!hall&&Number.isInteger(crewCount)&&crewCount>=0;
      // A2 and B1 reuse their authored positions across the roster groups.
      // Returning to a short group keeps that capacity, but never exposes
      // unused rigs or their pick/collision slots.
      const localGroups=mappedCrew&&(hall.code==='A2'||hall.code==='B1');
      const capacity=mappedCrew?Math.min(6,Math.max(crewCount,localGroups&&Number.isSafeInteger(crewCapacity)?crewCapacity:0)):null;
      const persons=addCrew(scene,hall,capacity,{indoorWalk}),weld=addWeld(scene,hall);
      sceneCrew=Array.isArray(persons?.anchors)?persons.anchors:[];
      actorSlots=mappedCrew?sceneCrew.slice(0,crewCount):[];
      if(localGroups)sceneCrew.forEach(({root},i)=>{root.visible=i<crewCount;});
      crew=(t,eye)=>{persons?.(t,eye);weld?.(t);};crew(0);
      if(!hall&&persons?.visitorAttention)gateAttention.set(scene,persons.visitorAttention);
      staffCrew=snapshotCrewCapsules(T,sceneCrew);
      indoorWalk?.setDynamic(staff?()=>staff.dynamics(staffCrew()):staffCrew);
      if(hall&&(hall.code==='A2'&&film||staff?.bindings.some(entry=>entry.d.code===hall.code))){
        if(hall.code==='A2'){
          const base=scene.children.filter(o=>o.userData.windowLegacy==='A2-beyond-apron');
          if(base.length)try{
            const part=staffExteriorView(scene,hall,halls,()=>{if(scene===kitScene&&alive)schedule();},api,yardFinishSource);
            if(part){
              scene.userData.a2YardContinuation=part;
              for(const model of base)model.visible=false;
            }
          }catch(error){console.warn('A2 装卸口外景未构建，保留原远景。',error);}
        }else staffExteriorView(scene,hall,halls,()=>{if(scene===kitScene&&alive)schedule();},null,yardFinishSource);
        staffSky=scene.getObjectByName('staff-door-sky');
      }
      light=lighting(scene,hall,halls);light(period);sun=scene.children.find(n=>n.isDirectionalLight&&n.castShadow);
      skyDome=hall?null:scene.getObjectByName('outer-sky-dome');
      renderer.shadowMap.needsUpdate=true;
      let legal=null;
      if(transfer?.kind==='staff-door-seam'){
        if(!staff||(hall?.code===transfer.code)!==(transfer.destination==='hall'))return false;
        if(!hall)outdoorNav=grounds();
        const landed=staff.arrival(transfer,transfer.from,priorProbe,(x,z)=>
          hall?staffIndoorProbe(x,z):outdoorNav.pose(x,z),staff.bindings);
        if(!landed)return false;
        legal=landed.pose.slice();
      }else if(transfer){
        const a2=halls.find(h=>h.code===A2_DOOR.code);
        if(!a2||(hall?.code==='A2')!==(transfer.destination==='inside'))return false;
        if(!hall)outdoorNav=grounds();
        legal=confirmA2Arrival(transfer,a2,(x,z)=>{
          if(!hall)return outdoorNav.pose(x,z);
          if(!indoorWalk?.free(x,z))return null;
          const floor=a2Floor(x,z);return floor===null?null:{x,z,floor};
        });
        if(!legal)return false;
      }
      if(legal&&!hall){
        outdoorNav??=grounds();outdoorPose=outdoorNav.pose(legal[0],legal[2]);
        if(!outdoorPose)return false;
        savedOrbit=orbitForWalk??{view:outside(),near:.58,fov:44,aspect:camera.aspect};
        camera.near=A2_DOOR.near;
      }
      if(legal&&hall&&!indoorWalk?.free(legal[0],legal[2]))return false;
      // Reset the optical history only for a verified commit, not a rejected
      // candidate that needs to repaint the original scene.
      // A transactional portal has its own verified arrival pose, not a
      // button viewpoint. On normal startup select only if the exact shot
      // survived the legal-footing adjustment.
      const initial=legal??(hall?framing(which):(exterior||outside()));
      pendingAngle=null;selectedAngle=null;angleIssue=false;
      go(initial,true);
      if(hall&&!legal&&angleAt(initial))selectedAngle=which;
      film?.reset();
      renderCount=0;
      canvas.dataset.ready='loading';
      if(indoorWalk)canvas.dataset.walkCollision='model';else delete canvas.dataset.walkCollision;
      canvas.setAttribute('aria-label',hall?`${hall.name}内景，方向键步行，Q E 转向，R 原地对齐通道`:outdoorPose?'厂区地面巡查，W A S D 或方向键步行，拖动转向，Esc 返回鸟瞰':'厂区鸟瞰，拖动旋转，滚轮缩放，点选厂房');
      return true;
    }
    function zoom(factor,wheel=false,pinch=false){
      if(!view)return;
      // A verified doorway may carry a room lens beyond the ground zoom limits.
      // Do not snap that lens in the opposite direction of the requested zoom.
      if(outdoorPose&&(view[5]<45&&factor<=1||view[5]>72&&factor>=1))return;
      const current=view[5];
      // A physically carried lens can be outside the yard's ordinary bounds.
      const lens=outdoorPose?clamp(current*factor,Math.min(45,current),Math.max(72,current)):
        hall?clamp(current*factor,ROOM_FOV_MIN,ROOM_FOV_MAX):clamp(current*factor,40,Math.max(245,215/camera.aspect));
      if(pinch&&lens!==current)notePointerOptic();
      if(wheel){
        // A focused wheel event still belongs to the canvas at the limit, but
        // an inertial tail cannot dirty an unchanged, settled view.
        const clearsBookmark=pendingAngle||selectedAngle||angleIssue||(!hall&&!outdoorPose&&yardFocus);
        if(!clearsBookmark&&!to&&!portalFirstFrame&&renderCount>0&&
           canvas.dataset.ready===(hall?.code||'outside')&&lens===current)return;
        // Only the polished slab has an extra scene submission to defer.
        if(reflections&&lens!==current){
          const now=performance.now();
          if(now-lastWheelZoom<=100)opticalInputPending=true;
          lastWheelZoom=now;
        }
      }
      clearAngle();to=null;
      if(hall)camera.fov=lens;
      else if(!outdoorPose)yardFocus=null;
      view[5]=lens;
      schedule();
    }
    const registrationPickRay=new T.Raycaster(),registrationPickDirection=vec();
    function groundShellBlocks(point,code){
      const shells=scene.userData.registrationPickShells;
      const dock=code==='B2'?scene.userData.b2DockPickShells:null;
      const visitor=scene.children.find(o=>o.name==='registration-visitor'&&o.visible);
      if(!shells?.length&&!dock?.length&&!visitor)return false;
      // The normal box still chooses the hall. A nearer opaque booth or a
      // fixed B2 loading truck is not a click on the building behind it.
      registrationPickRay.ray.copy(ray.ray);
      const cameraCos=-registrationPickDirection.copy(ray.ray.direction).transformDirection(camera.matrixWorldInverse).z;
      if(!(cameraCos>0))return false;
      registrationPickRay.near=camera.near/cameraCos;
      registrationPickRay.far=Math.min(camera.far/cameraCos,point.distanceTo(camera.position)-.04);
      if(registrationPickRay.far<=registrationPickRay.near)return false;
      const opaque=shell=>{
        const m=shell.material;
        return shell.visible&&m?.isMeshStandardMaterial&&m.visible&&!m.transparent&&m.opacity===1&&
          m.depthWrite&&m.colorWrite&&!m.alphaMap&&!m.alphaTest&&!m.alphaHash;
      };
      return shells?.length>0&&registrationPickRay.intersectObjects(shells.filter(opaque),false).length>0||
        dock?.length>0&&registrationPickRay.intersectObjects(dock.filter(opaque),false).length>0||
        // The real registration visitor also stands in the default ground view.
        // The 3m sphere only skips distant rays; never block a gap in the silhouette.
        visitor&&registrationPickRay.ray.distanceSqToPoint(registrationPickDirection.setFromMatrixPosition(visitor.matrixWorld))<9&&
          renderedActorBlocksPick(visitor,registrationPickRay,registrationPickRay.far);
    }
    function pick(x,y,excludeOwnAvatar=false){
      const rect=canvas.getBoundingClientRect();
      ray.setFromCamera(new T.Vector2((x-rect.left)*2/rect.width-1,1-(y-rect.top)*2/rect.height),camera);
      const hit=targets.map(({h,b})=>({h,pt:ray.ray.intersectBox(b,vec())})).filter(hit=>hit.pt)
        .sort((a,b)=>a.pt.distanceTo(camera.position)-b.pt.distanceTo(camera.position))[0];
      if(!hit)return undefined;
      if(outdoorPose&&(groundShellBlocks(hit.pt,hit.h.code)||
         excludeOwnAvatar&&ownAvatarBlocksPick(ray,hit.pt.distanceTo(camera.position))))return undefined;
      return hit.h;
    }
    function ownAvatarBlocksPick(pickRay=headRay,limit=Infinity){
      // Match the last painted view, not a requested mode switch still
      // waiting for its first paint. A visible visitor cannot be clicked through.
      if(canvas.dataset.walkCamera!=='third-person')return false;
      const avatar=scene.children.find(o=>o.visible&&o.userData.walkAvatar===true);
      return avatar?renderedActorBlocksPick(avatar,pickRay,limit):false;
    }
    function renderedActorBlocksPick(avatar,pickRay,limit){
      const point=vec(),previousFar=pickRay.far;
      pickRay.far=Math.min(previousFar,limit);
      try{return pickRay.intersectObject(avatar,true).some(hit=>{
        if(hit.distance>=limit)return false;
        const o=hit.object,m=Array.isArray(o.material)?o.material[hit.face?.materialIndex??0]:o.material;
        if(!o.isMesh||!m||m.visible===false||m.transparent||m.opacity!==1||m.alphaTest||m.alphaHash||m.alphaMap||
           m.depthWrite===false||m.colorWrite===false||m.isShaderMaterial)return false;
        for(let n=o;n&&n!==avatar;n=n.parent)if(!n.visible)return false;
        const z=-point.copy(hit.point).applyMatrix4(camera.matrixWorldInverse).z;
        return z>=camera.near&&z<=camera.far;
      });}finally{pickRay.far=previousFar;}
    }
    function crewAt(x,y){
      if(!mappedCrew||!actorSlots.length)return -1;
      const r=canvas.getBoundingClientRect();
      if(!r.width||!r.height)return -1;
      headRay.setFromCamera(new T.Vector2((x-r.left)*2/r.width-1,1-(y-r.top)*2/r.height),camera);
      // Match only actual intersected character meshes, never a whole floor region.
      // Reject characters behind opaque scene geometry along the same click ray.
      let hit=null,slot=-1;
      actorSlots.forEach(({root},i)=>{
        const intersections=headRay.intersectObject(root,true);
        const near=intersections.find(q=>q.object.material?.transparent!==true);
        if(near&&(!hit||near.distance<hit.distance)){hit=near;slot=i;}
      });
      if(!hit)return -1;
      const statics=scene.children.filter(n=>n.geometry?.userData?.doorFinishOnly!==true&&(n.isInstancedMesh||n.isMesh&&!n.material?.transparent));
      const prevFar=headRay.far;headRay.far=Math.max(0,hit.distance-.035);
      const occluded=headRay.intersectObjects(statics,false).some(q=>q.object.material?.transparent!==true)||
        ownAvatarBlocksPick();
      headRay.far=prevFar;
      if(occluded)return -1;
      // A rendered shoulder angle cannot select a worker the player sees
      // only by peeking around a solid obstacle. Do not move the eye.
      const painted=canvas.dataset.walkCamera;
      return (painted==='third-person'||painted==='near-transition'||painted==='close')&&
        !walkCamera.canSee(scene,hit.point,actorSlots[slot].root)?-1:slot;
    }
    const distance=()=>{const [a,b]=pointers.values();return b?Math.hypot(a.x-b.x,a.y-b.y):0;};
    const forgetPointer=e=>{pointers.delete(e.pointerId);if(settling)schedule();};
    let postureSeamAttempt=null,portalPostureHint=null;
    function syncPortalPostureHint(reason){
      if(reason===portalPostureHint)return;
      portalPostureHint=reason;
      events.portalPostureHint?.(reason);
    }
    function clearPointerInput(){
      unpaintedTap=null;
      if(!pointers.size)return;
      const heldPointers=[...pointers.keys()];pointers.clear();
      // Forgetting a drag is not enough: return native pointer ownership, too.
      for(const id of heldPointers)if(canvas.hasPointerCapture?.(id))canvas.releasePointerCapture?.(id);
    }
    function clearHeldInput(keepHeldC=false){
      walkCamera.forgetRecovery();
      unpaintedTap=null;heldCRecenter=null;lastPointerOptic=lastWheelZoom=-Infinity;
      const changed=moveKeys.size||pointers.size||pc?.input.held||pc?.body.active||portalDirections.size;
      portalDirections.clear();
      if(pc){pc.input.reset(keepHeldC);if(!pc.input.held)pc.inputStart=null;}
      moveKeys.clear();fallbackTravelStart=fallbackTurnStart=null;clearPointerInput();noteIndoorTravel(null);syncPortalPostureHint(null);
      if(changed||settling)schedule();
    }
    const lockedLook=()=>document.pointerLockElement===canvas;
    const inputAvailable=()=>events.acceptsSceneInput?.()!==false;
    function adoptPortalDirections(){
      if(!portalDirections.size)return;
      const pending=[...portalDirections];
      portalDirections.clear();
      if(document.hidden||!canvas.isConnected||!inputAvailable())return;
      // These keys belong to the committed destination, not to the old
      // scene. Its first verified pose has already been painted above.
      if(pcUsable()){
        const idle=!pc.input.held&&!pc.body.animated;
        for(const code of pending)pc.input.keydown({code},{active:true});
        if(idle)pc.inputStart=performance.now();
      }else for(const code of pending)addFallbackKey(code);
    }
    // A room can deliver a steeper legal view through a real doorway.
    // Preserve horizontal aim and allow only gradual return to normal yard limits.
    const groundLookPitch=next=>clamp(next,Math.min(-.80,view[4]),Math.max(.83,view[4]));
    on(canvas,'mousemove',e=>{
      if(!lockedLook()||!events.acceptsMouseLook?.()||(!hall&&!outdoorPose)||!view)return;
      // A platform focus/cursor warp can yield a large first delta. Bound it
      // to the same rates as dragging without adding look inertia.
      const dx=Number.isFinite(e.movementX)?clamp(e.movementX,-135,135):0;
      const dy=Number.isFinite(e.movementY)?clamp(e.movementY,-135,135):0;
      if(!dx&&!dy)return;
      clearAngle();to=null;
      const oldPitch=view[4];
      view[3]=shortAngle(view[3]+dx*(outdoorPose?.0046:.005),0);
      view[4]=outdoorPose?groundLookPitch(view[4]-dy*.0045):clamp(view[4]-dy*.004,-1.12,1.21);
      if(dx||view[4]!==oldPitch)opticalInputPending=true;
      if(hall)walked();
      schedule();
    });
    const sameTapShot=t=>hall&&view&&!to&&selectedAngle===t.angle&&view[3]===t.yaw&&view[4]===t.pitch;
    function commitTapTurn(p){
      const t=p.tapTurn;p.tapTurn=null;
      if(!t||!p.travel||!sameTapShot(t))return;
      if(view[3]!==t.turnedYaw||view[4]!==t.turnedPitch)notePointerOptic();
      clearAngle();view[3]=t.turnedYaw;view[4]=t.turnedPitch;schedule();
    }
    on(canvas,'pointerdown',e=>{
      unpaintedTap=null;
      if(!inputAvailable()||lockedLook()||e.button!==0)return;
      // A finger and a separate mouse or pen do not form a pinch.
      const first=pointers.values().next().value;
      if(first&&first.type!==e.pointerType)return;
      if(!first)lastPointerOptic=-Infinity;
      canvas.focus({preventScroll:true});canvas.setPointerCapture(e.pointerId);
      // A roof under a still finger may change while the bird's-eye camera eases.
      const orbitTarget=e.pointerType==='touch'&&e.isPrimary&&!first&&!hall&&!outdoorPose&&to?
        pick(e.clientX,e.clientY)??null:undefined;
      // A light single touch on an established indoor shot is still a tap.
      // Keep its provisional turn separate until the existing drag threshold.
      const tapTurn=e.pointerType==='touch'&&e.isPrimary&&!first&&hall&&view&&selectedAngle&&!to?
        {angle:selectedAngle,yaw:view[3],pitch:view[4],turnedYaw:view[3],turnedPitch:view[4]}:null;
      if(first?.tapTurn)commitTapTurn(first); // A second finger keeps the original pinch start.
      const orbitTurn=orbitTarget===undefined?null:{dx:0,dy:0};
      pointers.set(e.pointerId,{x:e.clientX,y:e.clientY,travel:0,type:e.pointerType,orbitTarget,orbitTurn,tapTurn});
      if(pointers.size>1)for(const p of pointers.values()){p.travel=9;p.sharedGesture=true;p.pinchMate=null;}
    });
    on(canvas,'pointermove',e=>{
      if(lockedLook())return;
      const p=pointers.get(e.pointerId);
      if(p?.portalDrag&&!canvas.hasPointerCapture?.(e.pointerId)){forgetPointer(e);return;}
      if(!inputAvailable()||(portalFirstFrame&&p?.portalDrag)){
        if(p?.pinchMate){p.pinchMate.pinchMate=null;p.pinchMate=null;}
        // Read only the anchor while the physical destination's first paint is pending.
        // Busy-period motion is not accumulated into the first live camera input.
        if(p?.portalDrag){
          if(portalFirstFrame&&events.acceptsSceneInput?.(true)!==false&&(e.buttons&1)){
            p.x=e.clientX;p.y=e.clientY;
          }else{
            forgetPointer(e);
            if(canvas.hasPointerCapture?.(e.pointerId))canvas.releasePointerCapture?.(e.pointerId);
          }
        }
        return;
      }
      if(p?.portalDrag)delete p.portalDrag;
      if(!p)return;
      // A release beyond the canvas can leave a final mouse event without
      // pointerup; hovering with no primary button is never a drag.
      if(e.pointerType==='mouse'&&typeof e.buttons==='number'&&!(e.buttons&1)){forgetPointer(e);return;}
      const span=distance(),dx=e.clientX-p.x,dy=e.clientY-p.y;
      p.x=e.clientX;p.y=e.clientY;p.travel+=Math.abs(dx)+Math.abs(dy);
      if(span){
        const scale=span/Math.max(distance(),2);
        if(scale!==1){
          zoom(scale,false,true);
          if(pointers.size===2&&p.type==='touch'){
            const [a,b]=pointers.values();a.pinchMate=b;b.pinchMate=a;
          }
        }
        return;
      }
      turnPointer(p,dx,dy,e.pointerType);
    });
    function turnPointer(p,dx,dy,type){
      if(!dx&&!dy)return;
      if(p.orbitTurn){
        // A tap during a named yard flight must not abandon its destination.
        // Only a real single-finger orbit takes over the painted view.
        if(!p.sharedGesture){
          dx+=p.orbitTurn.dx;dy+=p.orbitTurn.dy;
          if(p.travel<6){p.orbitTurn.dx=dx;p.orbitTurn.dy=dy;return;}
        }
        p.orbitTurn=null;
      }
      const tap=p.tapTurn;
      if(tap){
        if(sameTapShot(tap)){
          // Integrate the same deltas and pitch clamp in their original order.
          tap.turnedYaw+=dx*.005*-1;
          tap.turnedPitch=clamp(tap.turnedPitch-dy*.004*-1,-1.12,1.21);
          if(p.travel>=6)commitTapTurn(p);
          return;
        }
        p.tapTurn=null;
      }
      const beforeYaw=view[3],beforePitch=view[4];
      if(!hall&&!outdoorPose)yardFocus=null;
      clearAngle();to=null;
      if(outdoorPose){
        const sign=type==='mouse'?1:-1;
        view[3]=shortAngle(view[3]+dx*.0046*sign,0);
        view[4]=groundLookPitch(view[4]-dy*.0045*sign);
      }else{
        // First-person desktop mouse look and Q/E agree on direction.
        // The park orbit and touch still grab the picture instead.
        const mouseLook=!!hall&&type==='mouse',sign=mouseLook?1:-1;
        view[3]+=dx*.005*sign;
        view[4]=clamp(view[4]-dy*.004*sign,hall?-1.12:.18,hall?1.21:1.51);
        if(mouseLook&&p.travel>=6)walked();
      }
      if(view[3]!==beforeYaw||view[4]!==beforePitch)notePointerOptic();
      schedule();
    }
    on(canvas,'pointerup',e=>{
      if(lockedLook())return;
      const p=pointers.get(e.pointerId),mate=p?.pinchMate;
      if(p?.type==='touch'&&e.pointerType==='touch'&&mate&&pointers.size===2&&
        mate.pinchMate===p&&!to&&!portalFirstFrame&&!document.hidden&&canvas.isConnected&&
        document.activeElement===canvas&&canvas.hasPointerCapture?.(e.pointerId)&&inputAvailable()){
        // The final sample of an established two-finger zoom can arrive on release.
        const before=Math.hypot(p.x-mate.x,p.y-mate.y),after=Math.hypot(e.clientX-mate.x,e.clientY-mate.y);
        const scale=before/Math.max(after,2);
        if(Number.isFinite(scale)&&scale>0&&scale!==1)zoom(scale,false,true);
      }
      pointers.delete(e.pointerId);
      // The release can carry a final move that was not delivered separately.
      const releaseTravel=p?Math.abs(e.clientX-p.x)+Math.abs(e.clientY-p.y):0;
      const totalTravel=(p?.travel??0)+releaseTravel;
      if(p?.type==='touch'&&e.pointerType==='touch'&&e.isPrimary&&!p.sharedGesture&&
        p.travel>0&&releaseTravel>0&&totalTravel>=6&&((hall||outdoorPose)&&!to||p.orbitTurn&&!hall&&!outdoorPose)&&
        !portalFirstFrame&&!p.portalDrag&&!document.hidden&&document.activeElement===canvas&&
        canvas.hasPointerCapture?.(e.pointerId)&&inputAvailable()&&(!p.tapTurn||sameTapShot(p.tapTurn))){
        // A sampled, single-finger drag can end between move events.
        // Integrate only its unreported tail, using the same turn and pitch limits.
        p.travel=totalTravel;turnPointer(p,e.clientX-p.x,e.clientY-p.y,e.pointerType);
      }else if(p?.tapTurn&&totalTravel>=6&&inputAvailable())commitTapTurn(p);
      if(inputAvailable()&&p&&totalTravel<6){
        if(!hall){
          const h=pick(e.clientX,e.clientY,p.type==='mouse'||p.type==='touch'&&e.pointerType==='touch');
          if(h&&(p.orbitTarget===undefined||h===p.orbitTarget))events.pick(h);
        }
        else if(events.pickCrew){const slot=crewAt(e.clientX,e.clientY);if(slot>=0)events.pickCrew(slot,hall.code);}
      }
    });
    // Some touch/platform gestures cancel here before lostpointercapture.
    on(canvas,'pointercancel',forgetPointer);
    on(canvas,'lostpointercapture',forgetPointer);
    on(canvas,'wheel',e=>{
      if(!inputAvailable()||document.activeElement!==canvas||e.ctrlKey||e.metaKey||e.altKey)return;
      const mode=e.deltaMode,dy=e.deltaY;
      // Horizontal scrolling is not a zoom or a reason to clear a named view.
      if(!dy)return;
      // Use a small CSS line and the measured canvas height for non-pixel wheels.
      const pixels=dy*(mode===1?16:mode===2?Math.max(1,bufferHeight):1);
      e.preventDefault();zoom(Math.exp(clamp(pixels*.0014,-.28,.28)),true);
    },{passive:false});
    on(canvas,'keydown',e=>{
      if(unpaintedTap&&unpaintedTap.code!==e.code)unpaintedTap=null;
      if(!inputAvailable()){
        // Only a direction freshly pressed during a verified doorway
        // handoff can wait for its first destination frame.
        if(portalFirstFrame&&walkKeys.has(e.code)&&!e.repeat&&!e.isComposing&&
           !e.ctrlKey&&!e.metaKey&&!e.altKey&&!e.defaultPrevented&&events.acceptsSceneInput?.(true)===true){
          portalDirections.add(e.code);e.preventDefault();e.stopPropagation();
        }
        return;
      }
      const actionOK=pcUsable()&&!document.querySelector?.('dialog[open]');
      const idlePC=actionOK&&!pc.input.held&&!pc.body.animated;
      if(pc?.input.keydown(e,{active:actionOK})){
        // A toolbar click may return focus while an old key is still repeating.
        // Consume it just as before, but only a key owned by this focus can steer.
        if(e.repeat&&!pc.input.owns(e.code)){e.preventDefault();e.stopPropagation();return;}
        if(idlePC){pc.inputStart=performance.now();if(!moveKeys.size)armTap(e);}
        e.preventDefault();e.stopPropagation();
        // Shift arms sprint but does not move the viewer. C auto-repeat is
        // likewise not a new crouch or a request to interrupt this R turn.
        if(e.code!=='ShiftLeft'&&e.code!=='ShiftRight'&&
           !(e.repeat&&e.code==='KeyC'&&to&&to===heldCRecenter)){clearAngle();to=null;}
        schedule();return;
      }
      if(pcUsable()&&walkKeys.has(e.code))return; // Leave input and browser shortcut events alone.
      if(e.isComposing||e.metaKey||e.ctrlKey||e.altKey||!view)return;
      if(e.code==='KeyV'&&walkCameraAvailable()){
        e.preventDefault();e.stopPropagation();
        if(!e.repeat&&!document.querySelector('dialog[open]'))toggleWalkCamera();
        return;
      }
      const walking=!!(hall||outdoorPose);
      const turning=walking&&turnKeys.has(e.code),straight=hall&&e.code==='KeyR';
      if(!turning&&!straight&&(!walking||!walkKeys.has(e.code)))return;
      if(e.repeat&&!moveKeys.has(e.code)&&!straight)return;
      if(!moveKeys.size&&!pc?.input.held&&!e.defaultPrevented)armTap(e);
      e.preventDefault();e.stopPropagation();
      if(straight){if(!e.repeat)align(actionOK);return;}
      if(turning&&!e.repeat&&!moveKeys.has(e.code))rotateBy((e.code==='KeyQ'?-1:1)*.095);
      clearAngle();to=null;addFallbackKey(e.code);schedule();
    });
    on(canvas,'keyup',e=>{
      if(e.code==='KeyC')heldCRecenter=null;
      portalDirections.delete(e.code);
      if(walkKeys.has(e.code))walkCamera.forgetStride();
      const tap=unpaintedTap;unpaintedTap=null;
      pc?.input.release(e);moveKeys.delete(e.code);
      finishTap(e,tap);
      if(walkKeys.has(e.code)){
        noteIndoorTravel(null);
        if(portalPostureHint){
          const remaining=pc?.input.snapshot(hall?'hall':'yard');
          if(!remaining?.f&&!remaining?.s)syncPortalPostureHint(null);
        }
      }
      if(settling||pcUsable())schedule();
    });
    on(canvas,'blur',clearHeldInput);
    if(typeof window?.addEventListener==='function')on(window,'blur',pc?clearHeldInput:()=>{unpaintedTap=null;});
    on(document,'visibilitychange',()=>{clearHeldInput();if(document.hidden)cancelYardCompile();else schedule();});
    if(events.yardWarmup===true){
      let resumeYardPaint=false;
      on(window,'pagehide',()=>{resumeYardPaint=!!yardCompile;cancelYardCompile();});
      on(window,'pageshow',e=>{if(e.persisted&&resumeYardPaint){resumeYardPaint=false;schedule();}});
    }
    // System motion settings can change while the same scene is open. A
    // user's explicit pause survives leaving reduced motion. Explicit Play
    // still works under the current setting, just as it did on first entry.
    // Use a dedicated observer, not the query read by the render loop.
    // This keeps frame reads separate from browser change delivery.
    on(matchMedia(motionQuery),'change',change=>{
      paused=change.matches||manuallyPaused;
      if(change.matches&&to){
        // Retain the last checked view, not the unvisited destination.
        to=null;clearAngle();
      }
      slow=false;schedule();events.animationPreferenceChanged?.();
    });
    on(canvas,'webglcontextlost',e=>{e.preventDefault();reportRendererLoss();});
    // Optional A1 card look, not a preset. The target is a surveyed point on
    // the original positive-X AL-82 housing, distinct from the coolant door pin.
    const a1LevTarget=vec(4.68,3.31,4.81),a1LevRay=new T.Raycaster(),a1LevEye=vec(),a1LevDirection=vec();
    const a1LevMatrix=new T.Matrix4(),a1LevInstance=new T.Matrix4(),a1LevOrigin=vec();
    function inspectA1LevFromHere(turn=false){
      if(!alive||!view||!scene||hall?.code!=='A1'||canvas.dataset.ready!=='A1'||seamBusy||
         document.hidden||thirdPerson||to||!indoorWalk||!pcAtPortalReady())return 'unavailable';
      const [x,y,z]=view;
      // Restrict this view to the original central pedestrian aisle, not
      // the opaque frontal views or a workcell, even if the upper pipe is visible.
      if(x<.65||x>2.05||z<2.75||z>6.62)return 'far';
      if(!indoorWalk.free(x,z))return 'unavailable';
      const floor=a2Floor(x,z);
      if(floor===null||Math.abs(floor)>.028||Math.abs(y-floor-1.655)>.045||
         Math.abs(pcCameraY(y)-y)>.025)return 'unavailable';
      a1LevEye.set(x,y,z);
      a1LevDirection.copy(a1LevTarget).sub(a1LevEye);
      const range=a1LevDirection.length();
      a1LevRay.set(a1LevEye,a1LevDirection.divideScalar(range));
      a1LevRay.near=.05;a1LevRay.far=range+.08;
      const occluders=[],solid=m=>!!m&&m.visible!==false&&!m.isShaderMaterial&&
        (!m.transparent||/(glass|pane|glaz)/i.test(m.name||''));
      scene.traverseVisible(o=>{
        if(!o.isMesh||!o.geometry?.attributes?.position||o.geometry.userData?.doorFinishOnly===true||
           !(Array.isArray(o.material)?o.material:[o.material]).some(solid))return;
        for(let n=o;n;n=n.parent)if(n.userData.walkAvatar||n.userData.staffInteriorRenderOnly||n.userData.staffOutdoorRenderOnly)return;
        occluders.push(o);
      });
      scene.updateMatrixWorld(true);
      const first=a1LevRay.intersectObjects(occluders,false).find(h=>
        solid(Array.isArray(h.object.material)?h.object.material[h.face?.materialIndex??0]:h.object.material));
      if(first?.object.geometry.name!=='A1-AL82 / Slate')return 'blocked';
      const o=first.object;
      a1LevMatrix.copy(o.matrixWorld);
      if(o.isInstancedMesh&&first.instanceId!==undefined){o.getMatrixAt(first.instanceId,a1LevInstance);a1LevMatrix.multiply(a1LevInstance);}
      a1LevOrigin.setFromMatrixPosition(a1LevMatrix);
      // The floor contains a mirrored unit as well. The geometry name
      // alone cannot prove this is the original MC-01 part.
      if(a1LevOrigin.distanceToSquared(vec(4.957,2.691,4.801))>.000009)return 'blocked';
      if(!turn)return 'ready';
      clearHeldInput();
      const aim=view.slice(),dx=a1LevTarget.x-x,dz=a1LevTarget.z-z;
      aim[3]=Math.atan2(dx,-dz);
      aim[4]=Math.atan2(a1LevTarget.y-y,Math.hypot(dx,dz));
      go(aim,false,240); // XYZ and FOV remain byte-for-byte unchanged.
      return 'turned';
    }
    const b1InspectionRay=new T.Raycaster(),b1InspectionEye=vec(),b1InspectionDirection=vec();
    function inspectB1FromHere(key,turn=false,trackObservation=false){
      if(!alive||!view||!scene||hall?.code!=='B1'||canvas.dataset.ready!=='B1'||seamBusy||document.hidden)return 'unavailable';
      const point=hazardsInScene('B1').find(p=>p.key===key);
      if(!point)return 'unavailable';
      const [x,y,z]=point.xyz,[eyeX,eyeY,eyeZ]=view;
      const dx=x-eyeX,dz=z-eyeZ,planar=Math.hypot(dx,dz);
      b1InspectionEye.set(eyeX,eyeY,eyeZ);
      b1InspectionDirection.set(dx,y-eyeY,dz);
      const distance=b1InspectionDirection.length();
      // Reading is allowed from any part of the hall. A viewpoint action
      // is useful only if this real body is near the component.
      if(planar<.28||distance>3.35)return 'far';
      b1InspectionRay.set(b1InspectionEye,b1InspectionDirection.divideScalar(distance));
      b1InspectionRay.near=.05;b1InspectionRay.far=Math.max(.05,distance-.32);
      const blockers=[];
      const solid=m=>!!m&&m.visible!==false&&!m?.isShaderMaterial&&
        (!m?.transparent||/(glass|glaz|pane)/i.test(m?.name||''));
      scene.traverseVisible(o=>{
        if(!o.isMesh||!o.geometry?.attributes?.position||(o.geometry.userData?.walkSupport===true||o.geometry.userData?.doorFinishOnly===true))return;
        if(!(Array.isArray(o.material)?o.material:[o.material]).some(solid))return;
        for(let n=o;n;n=n.parent)if(n.userData.walkAvatar===true||n.userData.staffInteriorRenderOnly===true)return;
        blockers.push(o);
      });
      scene.updateMatrixWorld(true);
      if(b1InspectionRay.intersectObjects(blockers,false).some(hit=>solid(Array.isArray(hit.object.material)?
          hit.object.material[hit.face?.materialIndex??0]:hit.object.material)))return 'blocked';
      if(!turn)return 'ready';
      // An explicit orientation changes yaw and pitch only. Neither the
      // physical eye, walk collision, preset position nor FOV is moved.
      clearHeldInput();
      clearAngle();
      const shot=view.slice();
      shot[3]=Math.atan2(dx,-dz);
      shot[4]=clamp(Math.atan2(y-eyeY,planar),-1.12,1.21);
      go(shot);
      if(trackObservation&&key==='assembly-tool'&&!thirdPerson){
        const expected=(to||view).slice(),source=scene;
        // Only the fully painted, unchanged deliberate L01 orientation.
        return ()=>alive&&scene===source&&!to&&!dirty&&!settling&&!thirdPerson&&canvas.dataset.ready==='B1'&&
          view.every((n,i)=>Math.abs(n-expected[i])<=1e-12)?view.slice():null;
      }
      return 'turned';
    }
    const ro=new ResizeObserver(resize);
    try{ro.observe(canvas,{box:'device-pixel-content-box'});}
    catch{ro.observe(canvas);}
    // Resolution may change while CSS dimensions stay put (for example
    // Retina → external monitor). Re-arm against the current scale each time.
    let resolutionQuery=null,dprTimer=0;
    function resolutionChanged(){
      resolutionQuery?.removeEventListener('change',resolutionChanged);
      resolutionQuery=matchMedia(`(resolution: ${currentDpr()}dppx)`);
      resolutionQuery.addEventListener('change',resolutionChanged);
      resize();
    }
    function watchDisplay(){
      clearTimeout(dprTimer);dprTimer=0;
      if(!alive||!visible||document.hidden||!canvas.isConnected)return;
      if(currentDpr()!==displayDpr)resolutionChanged();
      // Some display/zoom changes update the resolution query without an event.
      // This checks one number once a second only while the model is in view.
      dprTimer=setTimeout(watchDisplay,1000);
    }
    on(window,'resize',resize);on(document,'visibilitychange',watchDisplay);resolutionChanged();
    const io=new IntersectionObserver(([entry])=>{
      visible=entry.isIntersecting;if(!visible)unpaintedTap=null;watchDisplay();if(visible)schedule();
    });
    io.observe(canvas);
    function captureLedgerGround(){
      if(hall||!outdoorPose||!view||seamBusy||staff||roadTraffic()||!pcAtPortalReady())return null;
      const {x,z,floor}=outdoorPose;
      // Room mouse-look may have passed due south before walking into the yard.
      // Store the same direction in the ground bookmark's ordinary range.
      const yaw=Math.abs(view[3])>Math.PI?shortAngle(view[3],0):view[3];
      const bookmark={x,z,floor,yaw,pitch:view[4],fov:view[5],thirdPerson};
      // The physical room exit can legitimately carry a steeper look.
      // Only this exact snapshot may resume it; copied coordinates cannot.
      const p=bookmark.pitch;
      if((p<-.80||p>.83)&&p>=-1.12&&p<=1.21)carriedGroundPitches.add(Object.freeze(bookmark));
      if(legalRoomFov(bookmark.fov)&&(bookmark.fov<45||bookmark.fov>72))
        carriedGroundBookmarks.set(Object.freeze(bookmark),camera.aspect);
      return bookmark;
    }
    function restoreLedgerGround(bookmark){
      if(!bookmark||hall||outdoorPose||!view||!scene||seamBusy||staff||roadTraffic())return false;
      const {x,z,floor,yaw,pitch,fov}=bookmark,carriedAspect=carriedGroundBookmarks.get(bookmark);
      if(![x,z,floor,yaw,pitch,fov].every(Number.isFinite)||Math.abs(yaw)>Math.PI+.001||
        ((pitch<-.80||pitch>.83)&&!carriedGroundPitches.has(bookmark))||((fov<45||fov>72)&&!Number.isFinite(carriedAspect)))return false;
      // The fresh scene must still offer the same floor and real body clearance.
      // Do not use the nearest-walkable search to approximate an old stance.
      let pose;
      try{outdoorNav??=grounds();pose=outdoorNav.pose(x,z);}
      catch(error){console.warn('原地面站位暂不可用',error);return false;}
      if(!pose||Math.abs(pose.floor-floor)>.012)return false;
      // Use only this checked pose. The normal entrance helper may choose
      // a different nearest spawn; a record return must never do so.
      const lens=carriedAspect!==undefined&&!sameOrbitAspect(carriedAspect)?(camera.aspect<1?65:61):fov;
      beginGroundView(pose,yaw,pitch,lens);
      if((bookmark.thirdPerson===true)!==thirdPerson)toggleWalkCamera();
      return true;
    }
    return {load:loadVisibleScene,zoom,refreshInspection:schedule,align,clearInputs:clearHeldInput,clearPointerInput,setOutdoorWalk,captureLedgerGround,restoreLedgerGround,get outdoorWalking(){return !!outdoorPose;},
      // Read-only UI locality: the existing approach slab ends at z=69.628
      // and the usable right-hand bypass begins by x=-12.20. Do not infer
      // access, force a camera turn or share the player's position with UI.
      get atRegistrationApproach(){
        return !!outdoorPose&&outdoorPose.x>=-14.17&&outdoorPose.x<=-12.26&&
          outdoorPose.z>=61.01&&outdoorPose.z<=69.62;
      },
      // Repaint only the B2 annotation against the last painted camera, not the scene.
      readB2ZoneProjection(){
        if(!alive||!scene||hall?.code!=='B2'||canvas.dataset.ready!=='B2')return null;
        const point=hazardsInScene('B2').find(p=>p.key==='fork-noise');
        return point?traceB2Zone(point,placeInspectionPoint):null;
      },
      toggleWalkCamera,get thirdPerson(){return thirdPerson;},
      get ppeCupboard(){return ppeCabinet()?.state??null;},
      operatePpeCupboard(){
        const current=ppeCabinet(true);
        if(!current?.toggle(motion.matches))return false;
        renderer.shadowMap.needsUpdate=true;
        publishPpeCabinet();schedule();return true;
      },
      get selectedAngle(){return selectedAngle;},
      get staffSession(){return staff?.session??null;},
      get locomotion(){return pcUsable()?pc.body.state:null;},
      getStaffHandle(){return pcAtPortalReady()?staffEntry()?.handle??null:null;},
      getStaffContext(handle){return pcAtPortalReady()?(staff?.context(handle,view,staffCrew)??null):null;},
      get currentPeriod(){return period;},
      period(key){period=key;light(period);renderer.shadowMap.needsUpdate=true;schedule();},
      freeze(value){manuallyPaused=paused=value;slow=false;schedule();},
      get paused(){return paused;},
      get manuallyPaused(){return manuallyPaused;},
      // Transient viewpoint for an authorized in-app record round trip.
      // Not serialized, never read from records or route parameters.
      captureEye(code){return hall?.code===code&&view?view.slice():null;},
      restoreEye(code,pose,expectedAngle=null){
        if(!hall||hall.code!==code||!Array.isArray(pose)||pose.length!==6||!pose.every(Number.isFinite))return false;
        const [x,y,z,a,p,r]=pose;
        const restoredOnStaffGrade=staff?.physicalAlive(hall,pose,code)&&staff.floor(hall,x,z)>.003;
        const onPath=indoorWalk?indoorWalk.free(x,z,staff?staff.dynamics(staffCrew()):null):walkGrid?walkReach(walkGrid,x,z,0,0)===1:
          Math.abs(x)<=1.92&&Math.abs(z)<=hall.d/2-1.5;
        if(!onPath||y<1.3||y>1.95||p<-1.12||p>1.21||r<30||r>89)return false;
        // Even a verified aisle can be temporarily occupied by an animated
        // worker at the new mount's clock. Prefer its original fallback
        // view over restoring the camera inside a person or above no slab.
        if(sceneCrew.some(({root})=>root.visible&&Math.hypot(root.position.x-x,root.position.z-z)<.72))return false;
        // A roster rebuild can verify the floor before its first renderer submission.
        if(renderCount===0)scene.updateMatrixWorld(true);
        let floor=false;
        if(restoredOnStaffGrade){
          const real=a2Floor(x,z);
          // Same-authorized-record recovery may be on a course ramp, but not
          // inside a closing leaf or at arbitrary self-authored coordinates.
          floor=real!==null&&Math.abs(real-staff.floor(hall,x,z))<.022&&Math.abs(y-real-1.655)<.15;
        }else{
          ray.set(vec(x,.2,z),vec(0,-1,0));ray.far=.33;
          floor=ray.intersectObjects(scene.children.filter(n=>n.isMesh&&n.geometry?.userData?.doorFinishOnly!==true),false)
            .some(hit=>hit.point.y>=-.08&&hit.point.y<=.06);
          ray.far=Infinity;
        }
        if(!floor)return false;
        clearHeldInput();go([x,y,z,shortAngle(a,0),p,r],true);
        // A task can keep the named indication only for the verified
        // settled pose, never for a free walk or a turn towards an exit.
        if(expectedAngle&&Object.hasOwn(views,expectedAngle)&&angleAt(framing(expectedAngle)))
          finishAngle(expectedAngle,framing(expectedAngle));
        return true;
      },
      focus(item){if(!hall&&!outdoorPose){yardFocus=item;go(yardView(item));}},
      namedYardAspect(item){
        if(hall||outdoorPose||to||dirty||settling||!view||canvas.dataset.ready!=='outside'||yardFocus!==item)return null;
        const named=yardView(item);
        return view.every((n,i)=>Math.abs(n-named[i])<=1e-12)?camera.aspect:null;
      },
      focusLoadingYard(item,expectedAspect=null){
        if(alive&&scene&&!hall&&!outdoorPose&&renderCount===0&&canvas.dataset.ready==='loading'&&halls.includes(item)&&
           (expectedAspect===null||expectedAspect===camera.aspect)){
          yardFocus=item;go(yardView(item),true);
        }
      },
      inspectB1FromHere,inspectA1LevFromHere,
      focusHazard(key,code,trackGuide=false){
        if(hall?.code!==code||!view)return false;
        if(code==='A2'&&key==='roller-pinch'){
          // Read this nearby equipment note without returning to the entry
          // preset, including quick navigation from another guided point.
          if(to){clearAngle();to=null;schedule();}
          return false;
        }
        const point=hazardsInScene(code).find(p=>p.key===key);
        if(!point)return false;
        const [x,y,z]=point.xyz;
        const localView=code==='A1'&&view[0]>=4.38&&view[0]<=6.36&&view[2]>=9.55&&view[2]<=12.28;
        // At MC-01 stay at the user's existing floor position, rather
        // than returning them to the entrance merely to look at a point.
        const shot=code==='A1'?(localView?view.slice():framing('detail')):framing('robot');
        if(indoorWalk){
          const step=indoorWalk.move(view[0],view[2],shot[0]-view[0],shot[2]-view[2],{slide:false});
          shot[0]=step.x;shot[2]=step.z;
        }
        const dx=x-shot[0],dz=z-shot[2],d=Math.hypot(dx,dz);
        if(d<.3)return false;
        shot[3]=Math.atan2(dx,-dz);
        shot[4]=Math.atan2(y-shot[1],d)-.13;
        if(go(shot)===false)return false;
        if(trackGuide==='w01-observe'&&code==='A2'&&key==='fume-hood'){
          // Preserve only the accepted observation after its exact view has been drawn.
          const expected=(to||view).slice();
          return ()=>!to&&!dirty&&!settling&&!thirdPerson&&canvas.dataset.ready===code&&
            view.every((n,i)=>Math.abs(n-expected[i])<=1e-12)?view.slice():null;
        }
        // Only the active turn requested by this guide card may be stopped.
        if(trackGuide&&to){
          const turn=to;
          return ()=>{if(to===turn){to=null;schedule();}};
        }
        return true;
      },
      setLocalCrewGroup(code,count){
        if(!alive||!mappedCrew||(code!=='A2'&&code!=='B1')||hall?.code!==code||canvas.dataset.ready!==code||!view||
           !Number.isSafeInteger(count)||count<1||count>sceneCrew.length)return false;
        if(count===actorSlots.length)return true;
        // Only newly revealed rigs can create a new obstruction. Use the
        // same conservative proximity check as an existing record return;
        // leave the previous group and player pose untouched if too close.
        if(sceneCrew.slice(actorSlots.length,count).some(({root})=>
          Math.hypot(root.position.x-view[0],root.position.z-view[2])<.72))return false;
        sceneCrew.forEach(({root},i)=>{root.visible=i<count;});
        actorSlots=sceneCrew.slice(0,count);
        activeCrewCount=count;
        // Existing dynamic capsules ignore invisible roots; shadow and click
        // eligibility now agree with the currently displayed model group.
        renderer.shadowMap.needsUpdate=true;schedule();
        return true;
      },
      focusCrew(slot,code){
        if(hall?.code!==code||!view||!actorSlots[slot])return false;
        const target=actorSlots[slot].root.localToWorld(anchorWorld.set(0,1.25,0));
        const dx=target.x-view[0],dz=target.z-view[2],dy=target.y-view[1];
        const distance=Math.hypot(dx,dz);
        if(distance<.18)return false;
        const shot=view.slice();
        shot[3]=Math.atan2(dx,-dz);shot[4]=Math.atan2(dy,distance);go(shot);
        return true;
      },
      preset(key){
        manuallyWalked=false;
        if(outdoorPose){
          // The toolbar resets the view, not the player's accepted footing.
          go([outdoorPose.x,outdoorPose.eye,outdoorPose.z,outdoorStart.yaw,0,camera.aspect<1?65:61],true);
        }else if(hall)viewPreset(key);else{yardFocus=null;go(outside());}
      },
      walk(n,onPostureStop){
        // Retarget from the painted position, never queue steps. Only the same
        // still-running arrow may retain its forward speed on the next sweep.
        let speed=0;
        if(to&&buttonStep?.to===to&&buttonStep.dir===Math.sign(n)&&performance.now()-last<=83){
          const u=clamp((last-start)/duration,0,1);
          speed=Math.hypot(to[0]-from[0],to[2]-from[2])/duration*(1-u)*(6*u+buttonStep.lead*(1-3*u));
        }
        if(Number.isFinite(n)&&n){clearAngle();to=null;}
        if(Number.isFinite(n)&&staffEntry()){
          // The optional room's step buttons use the same door transaction as
          // WASD. A view tween never slips through a moving course entrance.
          const initial=hall,startedOutside=!!outdoorPose,dir=Math.sign(n);
          for(let i=0;dir&&i<4;i++){
            const oldX=view[0],oldZ=view[2];
            step(dir*.183,0,false,i===0);
            if(initial!==hall||startedOutside!==!!outdoorPose||
               Math.hypot(view[0]-oldX,view[2]-oldZ)<1e-7)break;
          }
          schedule();return;
        }
        if(outdoorPose&&Number.isFinite(n)){step(Math.sign(n)*.68,0);schedule();return;}
        if(!hall||!view||!Number.isFinite(n))return;
        const dest=view.slice();
        if(indoorWalk){
          const a=view[3],distance=1.7*Math.sign(n),dx=Math.sin(a)*distance,dz=-Math.cos(a)*distance;
          if(hall.code==='A2'){
            const target=[view[0]+dx,view[1],view[2]+dz,...view.slice(3)];
            if(a2PlaneIntent(view,target,'inside',hall)){
              // An indoor view tween cannot change scene or verify the far
              // footing. Only a step aimed through this existing opening
              // uses the same small, guarded body moves as the walking keys.
              if(!events.allowA2Portal)return false;
              if(!pcAtPortalReady()){
                syncPortalPostureHint(pc?.body.state.air?'air':'low');return;
              }
              const source=hall,sourceEye=view[1],floor=a2Floor(view[0],view[2]);
              // A named photographic view can be lower than a standing
              // visitor (notably the dock shot). Begin the physical step at
              // the measured source eye; keep the same destination probe
              // and tolerance rather than accepting an ungrounded arrival.
              if(Number.isFinite(floor)&&Math.abs(sourceEye-floor-A2_DOOR.eyeOffset)>A2_DOOR.floorDelta)
                view[1]=floor+A2_DOOR.eyeOffset;
              let movedAny=false;
              for(let i=0;i<8;i++){
                const x=view[0],z=view[2];
                step(distance/8,0); // .2125 m is below the shared .224 m cap.
                if(hall!==source)break; // Never spend the rest in the next scene.
                if(Math.hypot(view[0]-x,view[2]-z)<1e-7)break;
                movedAny=true;
              }
              if(hall===source&&!movedAny)view[1]=sourceEye;
              schedule();
              if(hall===source&&!movedAny&&seamDenied!=='inside'&&!postureSeamAttempt)return false;
              return;
            }
          }
          const moved=indoorWalk.move(view[0],view[2],dx,dz,{slide:false});
          if(Math.hypot(moved.x-view[0],moved.z-view[2])>1e-7){
            dest[0]=moved.x;dest[2]=moved.z;walked();
            const posture=positionalPostureBlock(dest);
            if(posture){
              if(typeof onPostureStop==='function')onPostureStop(posture);
              return false;
            }
            const buttonFloor=supportsGroundedStep(hall.code)&&staff?.physicalAlive(hall,view,hall.code)?
              staff.floor(hall,view[0],view[2]):null;
            const staffGroundStep=buttonFloor!==null&&pcAtPortalReady()&&Math.abs(view[1]-buttonFloor-PLAYER.standEye)<.035&&
              (buttonFloor>0||staff.floor(hall,dest[0],dest[2])>0);
            const result=go(dest,false,570,staffGroundStep);
            if(to){
              const length=Math.hypot(to[0]-from[0],to[2]-from[2]);
              // Both endpoint slopes stay within the original one-step peak.
              buttonStep={to,dir:Math.sign(n),lead:length>1e-7?clamp(speed*duration/length,0,1.5):0};
            }
            return result;
          }
          return false; // Step button only: the existing sweep kept the player at the original position.
        }
        if(walkGrid){
          // The touch arrows follow the user's current bearing rather than
          // the hall's fixed Z axis. Check the whole path before easing.
          const a=view[3],amount=1.7*Math.sign(n);
          if(moveInAisles(walkGrid,dest,Math.sin(a)*amount,-Math.cos(a)*amount,false)){
            walked();go(dest);
          }
          return;
        }
        const a=view[3],amount=1.7*Math.sign(n);
        dest[0]=clamp(dest[0]+Math.sin(a)*amount,-1.92,1.92);
        dest[2]=clamp(dest[2]-Math.cos(a)*amount,-hall.d/2+1.5,hall.d/2-1.5);
        if(Math.hypot(dest[0]-view[0],dest[2]-view[2])>1e-7){walked();go(dest);}
      },
      destroy(){portalDirections.clear();cancelYardCompile();walkCamera.inactive();staff?.dispose();alive=false;listeners.abort();ro.disconnect();io.disconnect();cancelAnimationFrame(animID);
        clearTimeout(dprTimer);resolutionQuery?.removeEventListener('change',resolutionChanged);
        if(scene)dispose(scene);a2PaintSources.clear();yardTileSources.clear();yardFinishSource.registrationTile=null;reflections?.target.dispose();film?.destroy();renderer.dispose();renderer.forceContextLoss();}
    };
  }

export {createEngine};

  function opticsSamples(renderer){
    const gl=renderer.getContext();
    // MAX_SAMPLES is a global ceiling, not a promise for this half-float
    // colour + unsigned-int depth pair. Equal counts keep both attachments complete.
    const color=gl.getInternalformatParameter(gl.RENDERBUFFER,gl.RGBA16F,gl.SAMPLES);
    const depth=gl.getInternalformatParameter(gl.RENDERBUFFER,gl.DEPTH_COMPONENT24,gl.SAMPLES);
    let best=0;
    for(const n of color??[])if(n>1&&n<=4&&n<=renderer.capabilities.maxSamples&&depth?.includes(n))best=Math.max(best,n);
    return best;
  }
  // A single full-frame resolve. Orient occlusion samples using the local
  // depth gradient. Light shafts end at the first opaque surface.
  function optics(renderer){
    if(!renderer.capabilities.isWebGL2||!renderer.extensions.has('EXT_color_buffer_float'))return null;
    const samples=opticsSamples(renderer);
    // If there's no shared MSAA count, keep single-sample optics rather
    // than losing the indoor/outdoor lighting correction at open entries.
    const buffer=new T.WebGLRenderTarget(1,1,{type:T.HalfFloatType,samples});
    buffer.depthTexture=new T.DepthTexture(1,1,T.UnsignedIntType);
    const size=new T.Vector2(),stage=new T.Scene(),eye=new T.OrthographicCamera(-1,1,1,-1,0,2);
    const uniforms={contactBlend:{value:0},courseView:{value:0},a2Outdoor:{value:new T.Vector2()},staffBluePortal:{value:new T.Vector2()},staffBlueMouth:{value:new T.Vector4()},staffBlueTop:{value:new T.Vector4()},staffBlueWall:{value:1},rgb:{value:buffer.texture},depth:{value:buffer.depthTexture},aoDepth:{value:buffer.depthTexture},pixels:{value:size},lens:{value:new T.Vector4()},
      pose:{value:new T.Matrix4()},room:{value:vec()},daylight:{value:vec()},tint:{value:vec()},shaftRunway:{value:0}};
    const finish=new T.ShaderMaterial({uniforms,depthTest:false,depthWrite:false,
      vertexShader:`varying vec2 coord;void main(){coord=uv;gl_Position=vec4(position.xy,0.,1.);}`,
      fragmentShader:`varying vec2 coord;
        uniform float contactBlend,courseView,staffBlueWall;uniform vec2 a2Outdoor,staffBluePortal;uniform vec4 staffBlueMouth,staffBlueTop;uniform sampler2D rgb,depth;uniform highp sampler2D aoDepth;uniform vec2 pixels; uniform vec4 lens;uniform mat4 pose;
        uniform vec3 room,daylight,tint;uniform float shaftRunway;
        float rangeFor(float z){
          return lens.z*lens.w/max(.00001,lens.w-z*(lens.w-lens.z));
        }
        vec3 eyeAt(vec2 uv,float depthValue){return vec3((2.*uv-1.)*lens.xy,-1.)*rangeFor(depthValue);}
        vec3 view(vec2 uv){return eyeAt(uv,texture2D(aoDepth,uv).x);}
        vec3 highlight(vec2 uv){return max(texture2D(rgb,uv).rgb-vec3(.88),vec3(0.));}
        float ambient(vec3 v,vec2 uv,bool clearSky){
          vec3 norm=normalize(cross(dFdx(v),dFdy(v)));
          if(clearSky)return 1.;
          float rad=room.y>0.?.39:2.65;
          vec2 scale=1./(lens.xy*2.*max(.5,-v.z));
          // Reuse alternating taps from the original footprint. During a
          // short fade both estimates share one depth-fetch loop.
          bool fast=contactBlend>=1.;
          bool blend=contactBlend>0.&&!fast;
          float occl=0.,subset=0.;
          vec2 dir=vec2(.5,.866);
          for(int j=0;j<16;j++){
            float k=(float(j)+1.)/16.;
            dir=mat2(-.737,-.675,.675,-.737)*dir;
            bool odd=(j%2)==1;
            if(fast&&!odd)continue;
            vec3 q=view(uv+dir*scale*rad*(.037+.95*k*k))-v;
            float dist=length(q);
            float contribution=max(0.,dot(norm,q)/max(.001,dist)-.115)*(1.-smoothstep(.01,rad*1.5,dist));
            occl+=contribution;
            if(blend&&odd)subset+=contribution;
          }
          if(fast)return mix(1.,clamp(1.-occl*.33,.41,1.),.50);
          float full=clamp(1.-occl*.165,.41,1.);
          if(!blend)return full;
          float light=mix(1.,clamp(1.-subset*.33,.41,1.),.50);
          return mix(full,light,contactBlend);
        }
        float shaft(vec3 pos,vec3 start,float runway){
          vec3 ray=pos-start;
          float lengthV=length(ray);
          float sum=0.;
          for(int j=0;j<14;j++){
            vec3 q=start+ray*((float(j)+.5)/14.);
            if(daylight.y>.66){
              vec2 hit=q.xz+daylight.xz*(room.y-q.y)/daylight.y;
              float pitch=.48*room.x;
              float k=abs(mod(hit.x,pitch)-pitch*.5);
              sum+=1.-smoothstep(.55,1.23,k);
            }else{
              float t=(sign(daylight.x)*room.x-q.x)/daylight.x;
              vec2 hit=q.yz+daylight.yz*t;
              float band=abs(hit.x-(room.y-2.73));
              float pane=smoothstep(.08,.47,abs(fract(hit.y/2.8)-.5));
              if(runway>0.&&t>runway){
                // Only the directional component is stopped by A3's outer runway web.
                vec2 webHit=hit-daylight.yz*runway;
                float web=1.-smoothstep(.340,.369,abs(webHit.x-(room.y-3.)));
                pane*=1.-web*step(abs(webHit.y),room.z-.05);
              }
              sum+=(1.-smoothstep(.6,1.4,band))*(.35+.65*pane)*step(abs(hit.y),room.z);
            }
          }
          return min(.125,sum*lengthV*(daylight.y>.66?.00038:.00079));
        }
        void main(){
          vec2 uv=coord;
          float currentDepth=texture2D(depth,uv).x;
          vec3 v=eyeAt(uv,currentDepth);
          float edge=abs(dFdx(currentDepth))+abs(dFdy(currentDepth));
          vec3 rgb0=texture2D(rgb,uv).rgb;
          // Flat, cleared outdoor depth is the sky; it has no contacts.
          // Keep edge quads in the original pass, even on the sky side,
          // so silhouettes and resolved multisample edges stay unchanged.
          vec3 aoV=eyeAt(uv,texture2D(aoDepth,uv).x);
          float occ=ambient(aoV,uv,room.y<=0.&&currentDepth>=1.&&edge==0.);
          vec3 color=rgb0*mix(vec3(.99),vec3(occ*.93,occ*.97,occ),.94);
          vec3 glow=vec3(0.);
          vec2 dir=vec2(1.,0.);
          for(int i=0;i<9;i++){
            dir=mat2(-.737,-.675,.675,-.737)*dir;
            glow+=min(vec3(3.),highlight(uv+dir*(2.+float(i)*1.1)/pixels));
          }
          // Keep nearby fixtures luminous without veiling labels and thin edges.
          color+=glow*.0155;
          if(room.y>0.){
            vec3 world=(pose*vec4(v,1.)).xyz;
            vec3 start=pose[3].xyz,shaftEnd=world,wallNormal=vec3(0.);
            if(staffBlueWall>1.)wallNormal=cross(dFdx(world),dFdy(world));
            float indoors=1.;
            if(courseView>.5&&world.z>room.z&&world.z>start.z){
              // Do not keep integrating an indoor roof-light pattern along
              // the outdoor part of a ray through the real personnel entry.
              shaftEnd=mix(start,world,clamp((room.z-start.z)/(world.z-start.z),0.,1.));
              indoors=0.;
            }
            float rays=shaft(shaftEnd,start,shaftRunway*indoors*(1.-step(1.,currentDepth)));
            color*=mix(vec3(1.),mix(vec3(.88,.935,1.),vec3(1.035,1.,.975),
              smoothstep(.028,.46,dot(color,vec3(.23,.67,.10)))),indoors);
            color+=rays*tint*vec3(1.,.94,.84);
            // Match the already authored outdoor exposure beyond the open A2
            // aperture. No new light affects nearby machinery, sill or sky.
            if(a2Outdoor.x>0.&&indoors==0.&&-v.z<.984*lens.w){
              vec3 n=cross(dFdx(world),dFdy(world));
              float ground=smoothstep(.38,.78,abs(n.y)/max(1e-10,length(n)));
              float beyond=smoothstep(.10,.70,world.z-room.z);
              color*=mix(1.,mix(a2Outdoor.x,a2Outdoor.y,ground),beyond);
            }
            // The course already draws the same yard. Apply blue-hour
            // exposure only to depth-bearing rays through its open mouth;
            // fixed transoms, the left/right glazing and the sky are excluded.
            if(staffBluePortal.y>0.&&indoors==0.&&-v.z<.984*lens.w&&start.z<staffBluePortal.y-.025){
              float z=staffBluePortal.y, depth=world.z-z;
              vec3 hit=mix(start,world,(z-start.z)/(world.z-start.z));
              float x=abs(hit.x-staffBluePortal.x);
              float mouth=(1.-smoothstep(staffBlueMouth.x,staffBlueMouth.y,x))*
                smoothstep(staffBlueMouth.z,staffBlueMouth.w,hit.y)*(1.-smoothstep(staffBlueTop.x,staffBlueTop.y,hit.y));
              float nearView=1.-smoothstep(2.10,3.15,length(start.xz-staffBluePortal));
              float yard=smoothstep(.06,.68,depth)*(1.-smoothstep(29.,42.,depth));
              float gain=mix(staffBlueTop.z,staffBlueTop.w,smoothstep(.035,.35,dot(color,vec3(.2126,.7152,.0722))));
              // A1's broad light wall retains the existing blue sky bounce
              // better than the adjacent upward-facing asphalt and concrete.
              if(staffBlueWall>1.){
                float up=abs(wallNormal.y)/max(1e-9,length(wallNormal));
                gain*=mix(staffBlueWall,1.,smoothstep(.34,.82,up));
              }
              color*=mix(1.,gain,mouth*nearView*yard);
            }
            color+=vec3(.001,.004,.008)*exp(-color*5.);
          }
          float l=dot(color,vec3(.2126,.7152,.0722));
          color=mix(vec3(l),color,room.y>0.?.89:.95);
          // Preserve separation on the outside lanes and near-screen equipment.
          color*=1.-.16*dot(uv-.5,uv-.5);
          gl_FragColor=vec4(color,1.);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`});
    const screen=new T.Mesh(new T.PlaneGeometry(2,2),finish);stage.add(screen);
    let contact=0,goal=0,previous=null;
    function motionContact(moving,time,reduced){
      const target=moving?1:0;
      // Avoid a large first step after a paused or background tab. Reduced
      // motion still draws useful contact but requests no extra fade frames.
      const dt=goal!==target||previous===null?0:Math.min(44,Math.max(0,time-previous));
      goal=target;previous=time;
      if(reduced)contact=goal;
      else{
        const step=dt/(goal?92:144),distance=goal-contact;
        contact=Math.abs(distance)<=step+1e-6?goal:contact+Math.sign(distance)*step;
      }
      uniforms.contactBlend.value=contact;
    }
    function composite(moving,time,reduced){
      motionContact(moving,time,reduced);
      renderer.render(stage,eye);
    }
    return {
      get fading(){return Math.abs(contact-goal)>1e-6;},
      composite,
      reset(){contact=goal=0;previous=null;uniforms.contactBlend.value=0;},
      draw(scene,camera,hall,sun,moving,time,reduced,courseView=false,a2Period=null,staffBlue=null,shaftEnergy=1){
        uniforms.courseView.value=courseView?1:0;
        const a1=staffBlue?.code==='A1';
        uniforms.staffBlueWall.value=a1?2.30:1;
        uniforms.staffBluePortal.value.set(staffBlue?.localX??0,staffBlue?staffBlue.wallZ+(a1?staffBlue.hingeT:0):0);
        if(staffBlue){
          // A1's fixed transom is above the actual 2.592 m swinging leaves.
          // A narrower centre excludes their open side glass near the hinges.
          if(a1){uniforms.staffBlueMouth.value.set(1.11,1.18,.210,.246);uniforms.staffBlueTop.value.set(2.53,2.585,.145,.18);}
          else{uniforms.staffBlueMouth.value.set(1.20,1.242,.145,.175);uniforms.staffBlueTop.value.set(2.60,2.641,.16,.24);}
        }
        const night=a2Period==='blue-hour',day=a2Period==='day';
        uniforms.a2Outdoor.value.set(night?.26:day?1.75:0,night?.17:day?.59:0);
        renderer.getDrawingBufferSize(size);buffer.setSize(size.x,size.y);
        const m=camera.projectionMatrix.elements;
        uniforms.lens.value.set(1/m[0],1/m[5],camera.near,camera.far);
        uniforms.room.value.set(hall?.w/2||0,hall?.h||0,hall?.d/2||0);
        uniforms.pose.value.copy(camera.matrixWorld);
        const direction=uniforms.daylight.value.copy(sun.position).normalize();
        uniforms.shaftRunway.value=hall?.code==='A3'&&direction.y<=.66?.62/Math.abs(direction.x):0;
        uniforms.tint.value.set(sun.color.r,sun.color.g,sun.color.b).multiplyScalar(shaftEnergy);
        renderer.setRenderTarget(buffer);renderer.render(scene,camera);renderer.setRenderTarget(null);
        composite(moving,time,reduced);
      },
      preparePrograms(scene,camera){
        const previous=renderer.getRenderTarget();
        try{
          renderer.getDrawingBufferSize(size);buffer.setSize(size.x,size.y);
          renderer.setRenderTarget(buffer);
          renderer.compile(scene,camera);
          renderer.setRenderTarget(null);
          renderer.compile(stage,eye);
        }finally{renderer.setRenderTarget(previous);}
      },
      destroy(){buffer.dispose();screen.geometry.dispose();finish.dispose();}
    };
  }

