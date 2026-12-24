/* Only explicit test hosts import this original art catalog. */
import {makeFastbackRoadCoupe} from './factory-traffic-fastback.js';
import {makeFastbackRoadCoupeFar} from './factory-traffic-fastback-distance.js';
import {makeElectricRoadCrossover} from './factory-traffic-crossover.js';
import {makeElectricRoadCrossoverFar} from './factory-traffic-crossover-distance.js';
import {makeThreeBoxRoadSedan} from './factory-traffic-three-box.js';
import {makeThreeBoxRoadSedanFar} from './factory-traffic-three-box-distance.js';
import {mountOuterRoadVehicles} from './factory-outer-road-vehicle-scene.js';
import {makeLowElectricRoadSaloon} from './factory-traffic-low-electric.js';
import {makeLowElectricRoadSaloonFar} from './factory-traffic-low-electric-distance.js';
import {makeExecutiveRoadSaloon} from './factory-traffic-executive.js';
import {makeExecutiveRoadSaloonFar} from './factory-traffic-executive-distance.js';

/*
 * Original lenses already have separate authentic material pigments.
 * Only their optical core/guide geometries get a dark-condition emissive
 * coefficient. Front/back roles come from a bounded model-space signature,
 * not from which way the camera currently looks.
 */
const spectrum={
  'original-fastback':[['f0f0dd'],['c14d42']],
  'original-crossover':[['a6b3b1'],['9d302c']],
  'original-three-box':[['a6b3b1'],['c14d42']],
  'original-low-electric':[['a6b3b1'],['c14d42']],
  'original-executive':[['a6b3b1'],['c14d42']]
};
const masks=new WeakMap();
function signature(T,geo,id){
  let data=masks.get(geo);if(data)return data;
  const straight=hex=>new T.Color('#'+hex);
  const [front,tail]=spectrum[id].map(a=>a.map(straight));
  const {color,position}=geo.attributes;
  const value=new Float32Array(position.count);
  let f=0,r=0;
  const match=(at,choices)=>choices.some(c=>Math.abs(color.getX(at)-c.r)<.0001&&Math.abs(color.getY(at)-c.g)<.0001&&Math.abs(color.getZ(at)-c.b)<.0001);
  for(let i=0;i<position.count;i++){
    const z=position.getZ(i);
    if(z>1.19&&match(i,front)){value[i]=1;f++;}
    else if(z< -1.48&&match(i,tail)){value[i]=2;r++;}
  }
  geo.setAttribute('ohDistrictOptic',new T.BufferAttribute(value,1));
  data={front:f,rear:r,vertices:position.count};
  masks.set(geo,data);return data;
}
function shade(T,mesh,state,type){
  const orig=mesh.material;
  let m=state.painted.get(orig);
  if(!m){
    m=orig.clone();
    m.name=type==='lens'?'District / sealed optical guides':'District / subdued laminated windscreen';
    m.customProgramCacheKey=()=>type==='lens'?'original-district-optic-r1':'original-district-glass-r1';
    m.onBeforeCompile=program=>{
      if(type==='lens'){
        program.uniforms.ohRoadEmission=state.lamps;
        program.vertexShader=program.vertexShader.replace('#include <common>',
          '#include <common>\nattribute float ohDistrictOptic;\nvarying float vDistrictOptic;').replace(
          '#include <begin_vertex>','#include <begin_vertex>\nvDistrictOptic=ohDistrictOptic;');
        program.fragmentShader=program.fragmentShader.replace('#include <common>',
          '#include <common>\nvarying float vDistrictOptic;\nuniform float ohRoadEmission;')
         .replace('#include <emissivemap_fragment>',`#include <emissivemap_fragment>
           float shapedFront=step(.51,vDistrictOptic)*(1.0-step(1.51,vDistrictOptic));
           float shapedRear=step(1.51,vDistrictOptic);
           totalEmissiveRadiance+=ohRoadEmission*(shapedFront*vec3(.97,.92,.78)+shapedRear*vec3(.61,.055,.026));
         `);
      }else{
        program.uniforms.ohRoadGlassTone=state.glass;
        program.fragmentShader=program.fragmentShader.replace('#include <common>',
          '#include <common>\nuniform float ohRoadGlassTone;')
         .replace('#include <color_fragment>',`#include <color_fragment>
           // Opaque glazing remains intentionally private/no invented cabin.
           diffuseColor.rgb*=mix(vec3(1.),vec3(1.30,1.29,1.24),ohRoadGlassTone);
         `);
      }
    };
    state.painted.set(orig,m);
  }
  mesh.material=m;
}
export function createDistrictTraffic(T,scene){
  const state={lamps:{value:0},glass:{value:0},painted:new WeakMap(),sources:[]};
  const catalogue=makeVisualRoadFleet(T);
  for(const {id,asset} of catalogue){
    // Traversal includes the inactive distance model; only material/color
    // attributes are added, so collision and draw group count stay unchanged.
    asset.traverse(mesh=>{
      if(!mesh.isMesh)return;
      const description=mesh.geometry.name;
      if(description.endsWith(' / Lens')){
        const masks=signature(T,mesh.geometry,id);
        state.sources.push({id,which:mesh.parent.name,front:masks.front,rear:masks.rear,vertices:masks.vertices});
        shade(T,mesh,state,'lens');
      }else if(description.endsWith(' / Glass'))shade(T,mesh,state,'glass');
    });
  }
  const fixed=mountOuterRoadVehicles(T,scene,catalogue);
  return Object.freeze({...fixed,
    setLighting(period,options=null){
      const blue=period==='blue-hour';
      state.glass.value=blue?1:0;
      state.lamps.value=blue&&options?.mutedLens!==true?1:0;
    },
    opticsProof(){
      return {lamps:state.lamps.value,glass:state.glass.value,sources:state.sources.slice(),
        realtimeLights:0,newDraws:0,vehicleShadows:false};
    },
  });
}

export function makeVisualRoadFleet(T){
  const make=(id,hi,far,color)=>{
    const root=new T.Group(),lod=new T.LOD(),close=hi(T,color),distant=far(T,color);
    const contact=close.getObjectByName('Grounded tyre and undertray contact / no collider');
    if(contact){contact.removeFromParent();root.add(contact);}
    close.name='Road mesh near / '+id;distant.name='Road mesh distance / '+id;
    lod.name='Road LOD / '+id;lod.addLevel(close,0);lod.addLevel(distant,24,.13);
    // Collision/clearance on mounting measures true near geometry only.
    distant.visible=false;root.add(lod);
    return {id,asset:root};
  };
  return [make('original-fastback',makeFastbackRoadCoupe,makeFastbackRoadCoupeFar,0x526e78),
    make('original-crossover',makeElectricRoadCrossover,makeElectricRoadCrossoverFar,0xb6b8ad),
    make('original-executive',makeExecutiveRoadSaloon,makeExecutiveRoadSaloonFar,0x777c70),
    make('original-low-electric',makeLowElectricRoadSaloon,makeLowElectricRoadSaloonFar,0x974c3f),
    make('original-three-box',makeThreeBoxRoadSedan,makeThreeBoxRoadSedanFar,0x586878)];
}
