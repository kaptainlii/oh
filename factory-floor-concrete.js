// Original interior slab finishes. Metres, no structural/surface safety rating.
// A2/B1 dry slab, A3 satin coat and B2 warehouse coat: visual only; no height, path, marks or lighting changes.
// Periodic texture samples are baked offline in each browser; scenery RNG is untouched.
const N=512, detailSide=256, detailMetres=2.48;
let cached, detail;
const tri=x=>{const t=Math.max(0,Math.min(1,x));return t*t*(3-2*t);};
function hash(a,b){
  let n=Math.imul(a+294,0x85ebca6b)^Math.imul(b+697,0xc2b2ae35);
  n=Math.imul(n^(n>>>15),0x27d4eb2d);
  return ((n^(n>>>14))>>>0)/4294967296;
}
// Each bake samples a fixed periodic field on pixel centres. Reuse its small
// lattice and axis weights within this bake only; the cached image is unchanged.
function pixelField(side,n,m=n){
  const stride=n+1,lattice=new Float64Array(stride*(m+1));
  for(let y=0;y<=m;y++)for(let x=0;x<=n;x++)lattice[y*stride+x]=hash(x%n,y%m);
  const ix=new Uint16Array(side),row=new Uint32Array(side),
    ax=new Float64Array(side),ay=new Float64Array(side);
  for(let i=0;i<side;i++){
    const t=(i+.5)/side,u=t*n,v=t*m,x=Math.floor(u),y=Math.floor(v);
    ix[i]=x;row[i]=y*stride;ax[i]=tri(u-x);ay[i]=tri(v-y);
  }
  return (x,y)=>{
    const a=ax[x],b=ay[y],l=row[y]+ix[x],h=l+stride;
    return (lattice[l]*(1-a)+lattice[l+1]*a)*(1-b)+(lattice[h]*(1-a)+lattice[h+1]*a)*b;
  };
}
export function concretePack(){
  if(cached)return {buf:cached,w:N,h:N};
  const data=new Uint8Array(N*N*4);
  const cloud=pixelField(N,5),grain19=pixelField(N,19),trowel=pixelField(N,44,71),coat=pixelField(N,26,7);
  for(let row=0;row<N;row++)for(let col=0;col<N;col++){
    // Three scales below contrast of signage. Neutral grey with tint variation,
    // not painted shadows or stains; alpha stores *linear roughness*, not opacity.
    const a=cloud(col,row)-.5,b=grain19(col,row)-.5,c=hash(col+63,row+148)-.5;
    const t=trowel(col,row)-.5,finish=coat(col,row)-.5;
    // Slow curing clouds, fine mineral grains and faint trowel variation
    // are independent scales. Tiny dark flecks represent pores, not decals.
    const pore=Math.max(0,-c-.36)**2*110;
    const grain=a*16.3+b*8.3+c*7.6+t*7.9+finish*4.4-pore,n=a*2.2+b*2.8;
    const r=.792+a*.131+b*.064+c*.052+t*.074+finish*.059;
    const i=(row*N+col)*4;
    data[i]=Math.round(126+grain+n*.41);
    data[i+1]=Math.round(131+grain+n*.74);
    data[i+2]=Math.round(126+grain-n*.47);
    data[i+3]=Math.round(r*255);
  }
  cached=data;return {buf:data,w:N,h:N};
}
// Relief is a separate linear map, not a conversion of dark albedo into
// holes. Different tile scale avoids locking its pattern to the curing clouds.
// Physical central differences make normals independent of texture size.
export function slabReliefMap(T,w,d){
  const n=detailSide;
  if(!detail){
    const height=new Float32Array(n*n),fine=pixelField(n,83,97),coarse=pixelField(n,31,35);
    for(let y=0;y<n;y++)for(let x=0;x<n;x++){
      const grit=fine(x,y),pore=Math.max(0,.21-grit);
      height[y*n+x]=.0025*coarse(x,y)+.0019*grit-
                    .006*pore*pore+.0004*hash(x+913,y+284);
    }
    detail=new Uint8Array(n*n*4);
    const slopeScale=.5*n/detailMetres,mask=n-1;
    for(let y=0;y<n;y++)for(let x=0;x<n;x++){
      const dy=(height[((y-1)&mask)*n+x]-height[((y+1)&mask)*n+x])*slopeScale;
      const dx=(height[y*n+((x-1)&mask)]-height[y*n+((x+1)&mask)])*slopeScale;
      const up=1/Math.hypot(dx,dy,1),i=(y*n+x)*4;
      detail[i]=Math.round(127.5*(1+dx*up));
      detail[i+1]=Math.round(127.5*(1+dy*up));
      detail[i+2]=Math.round(127.5*(1+up));detail[i+3]=255;
    }
  }
  const map=new T.DataTexture(detail,n,n,T.RGBAFormat);
  map.name='Industrial slab / linear mineral normals';
  map.wrapS=map.wrapT=T.RepeatWrapping;map.repeat.set(w/detailMetres,d/detailMetres);
  map.generateMipmaps=true;map.magFilter=T.LinearFilter;map.minFilter=T.LinearMipmapLinearFilter;
  map.anisotropy=8;map.needsUpdate=true;
  return map;
}

export const concreteShader={
  preamble:`uniform vec2 concreteExtent;
uniform float concreteDock;
uniform float satinCoat;
// Low-amplitude, non-tiled curing variation. Spread the wavelengths and
// axis signs so the blended field has no moire against the saw cuts.
float concreteField(vec2 p){
 return .47*sin(dot(p,vec2(.109,.157))+1.12)
       +.33*sin(dot(p,vec2(-.241,.083))-.45)
       +.20*sin(dot(p,vec2(.42,.367))+.73);
}
float concreteCut(float x,float pitch,float halfWidth){
 float p=abs(mod(x+.5*pitch,pitch)-.5*pitch);
 float a=max(.0008,min(.21*pitch,.62*fwidth(x)));
 return (1.-smoothstep(max(0.,halfWidth-a),halfWidth+a,p))*min(1.,halfWidth/a);
}
`,
  colour:`vec2 slab=(vMapUv-concreteExtent/15.2)*7.6;
  float paintLane=1.-smoothstep(1.99,2.,abs(slab.x));
  float l0=concreteCut(slab.x+concreteExtent.x*.5+.731,5.5,.0044);
  float l1=concreteCut(slab.y+concreteExtent.y*.5+.302,5.6,.0044);
  float concreteJoint=max(l0,l1)*(1.-paintLane*.63);
  float parkStroke=(1.-smoothstep(.03,.118,abs(abs(slab.x-8.8+.035*sin(slab.y*.92))-.71)));
  float endMask=(1.-smoothstep(-12.8,-7.9,slab.y))*smoothstep(-14.02,-13.44,slab.y);
  float rubberTrace=concreteDock*parkStroke*endMask*(.61+.26*sin(slab.y*2.27+.6));
  // Narrow, discontinuous traces only at the original A2 door drive line.
  // The reserved central pedestrian strip keeps its existing width and is not a tyre lane.
  float cure=concreteField(slab);
  vec3 mineral=diffuseColor.rgb*(1.+.088*cure);
  // A3 is a clean coating bay: the walkway paint is muted, does not turn
  // into a mirror, and wear follows the two foot traffic lines rather than
  // stamping tyre designs down every personnel lane.
  float gauge=abs(abs(slab.x+.071*sin(slab.y*.49))-.79);
  float footWear=(1.-smoothstep(.025,.18,gauge))*paintLane*
                 (.33+.11*sin(slab.y*1.15+.65)+.15*sin(slab.y*.31));
  vec3 walkway=mineral*mix(vec3(.390,.738,.652),vec3(.58,.715,.675),satinCoat);
  float jointContrast=mix(.31,.185,satinCoat);
  diffuseColor.rgb=mix(mineral,walkway,paintLane)*(1.-jointContrast*concreteJoint-.057*rubberTrace)*
                   (1.+satinCoat*(footWear*.11+.021*sin(slab.x*2.36+slab.y*.46)));
  float concreteAlpha=diffuseColor.a;
  diffuseColor.a=1.;
`,
  rough:`float oldCoat=concreteAlpha;
roughnessFactor=clamp(oldCoat+.024*cure+.028*rubberTrace+.044*concreteJoint-.025*paintLane-
                        satinCoat*(.085+.13*footWear),.59,.93);
`
};
const warehouseCoat={
  colour:`vec2 slab=(vMapUv-concreteExtent/15.2)*7.6;
  float paintLane=1.-smoothstep(1.99,2.,abs(slab.x));
  float cross=concreteCut(slab.y+concreteExtent.y*.5+.41,6.25,.0039);
  float lengthwise=concreteCut(slab.x+concreteExtent.x*.5+.57,6.0,.0039);
  float expansion=max(cross,lengthwise)*(1.-paintLane*.66);
  // Fine drift on the kerb side of the lane markings, not tire ruts,
  // painted stripes, puddles or changes to the walkable surface.
  float shoulder=abs(slab.x)-2.65+.088*sin(slab.y*.77+slab.x*1.28);
  float band=1.-smoothstep(.035,.31,abs(shoulder));
  float deposition=clamp(.47+.29*sin(slab.y*1.31+slab.x*2.7)+
                         .16*sin(slab.y*3.67+slab.x*.79)+.08*sin(slab.y*8.69),0.,1.);
  float dust=band*deposition*(1.-paintLane);
  float wheel=1.-smoothstep(.065,.36,abs(abs(slab.x+.084*sin(slab.y*.54))-3.24));
  float burnish=wheel*(.46+.19*sin(slab.y*1.81+slab.x*.86))*(1.-paintLane);
  float fade=clamp(dust*.26,0.,.25);
  float cure=concreteField(slab);
  vec3 neutral=diffuseColor.rgb*vec3(1.15,1.143,1.03)*(1.+.072*cure);
  vec3 walkway=diffuseColor.rgb*vec3(.495,.793,.696);
  vec3 tint=mix(neutral,walkway,paintLane);
  diffuseColor.rgb=mix(tint,vec3(.258,.237,.196),fade)*
    (1.-expansion*.19-burnish*.08);
  float concreteAlpha=diffuseColor.a;
  diffuseColor.a=1.;
`,
  rough:`roughnessFactor=clamp(.70+(concreteAlpha-.79)*.60+.024*cure+expansion*.044+dust*.124-
                         burnish*.105-paintLane*.041,.59,.91);`
};
export function addDryConcreteSlab(T,scene,hall){
  const warehouse=hall.code==='B2';
  const finish=warehouse?warehouseCoat:concreteShader;
  const {buf,w,h}=concretePack();
  const map=new T.DataTexture(buf,w,h);
  map.wrapS=map.wrapT=T.RepeatWrapping;map.colorSpace=T.SRGBColorSpace;
  map.generateMipmaps=true;map.magFilter=T.LinearFilter;map.minFilter=T.LinearMipmapLinearFilter;
  map.anisotropy=8;map.repeat.set(hall.w/7.6,hall.d/7.6);map.needsUpdate=true;
  const strength=warehouse?.54:hall.code==='A3'?.40:.86;
  const normalMap=slabReliefMap(T,hall.w,hall.d);
  const mat=new T.MeshStandardMaterial({map,normalMap,normalScale:new T.Vector2(strength,strength),
    roughness:.79,metalness:0,envMapIntensity:warehouse?.42:.56});
  mat.name=(warehouse?'Dry warehouse coating / ':hall.code==='A3'?'Satin coated slab / ':'Dry concrete slab / ')+hall.code;
  const ext={value:new T.Vector2(hall.w,hall.d)},dock={value:hall.code==='A2'?1:0};
  mat.onBeforeCompile=shader=>{
    shader.uniforms.concreteExtent=ext;shader.uniforms.concreteDock=dock;
    shader.uniforms.satinCoat={value:hall.code==='A3'?1:0};
    shader.fragmentShader=concreteShader.preamble+shader.fragmentShader
      .replace('#include <color_fragment>','#include <color_fragment>\n'+finish.colour)
      .replace('#include <roughnessmap_fragment>','#include <roughnessmap_fragment>\n'+finish.rough);
  };
  mat.customProgramCacheKey=()=>warehouse?'b2-satin-warehouse-slab-v2':'calibrated-industrial-slab-v4';
  const slab=new T.Mesh(new T.PlaneGeometry(hall.w,hall.d),mat);
  slab.name='dry-concrete-slab';slab.rotation.x=-Math.PI/2;slab.receiveShadow=true;scene.add(slab);
  // Dry dielectric uses existing environment and direct light, not a planar overlay.
  // Engine already handles the null reflection branch and disposes the mesh/texture.
  return null;
}
