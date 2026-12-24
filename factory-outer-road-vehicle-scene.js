/*
 * Optional exterior traffic rendering adapter. The caller owns lifecycle and
 * explicitly supplies real model assets. This module has no fallback car
 * visuals, brand marks, pedestrian data, or its own animation timer.
 */
import {makeOuterRoadTraffic,roadVehicleSpec} from './factory-outer-road-traffic.js';
function under(object,root){
  for(let p=object;p;p=p.parent)if(p===root)return true;
  return false;
}
function cleanExtent(T,asset){
  const b=new T.Box3(),tmp=new T.Box3(),m=new T.Matrix4(),inst=new T.Matrix4();
  let usable=true;
  asset.updateMatrixWorld(true);
  asset.traverseVisible(o=>{
    if(!o.isMesh||!o.geometry?.attributes.position)return;
    if(o.isSkinnedMesh){usable=false;return;}
    if(o.material?.isShaderMaterial||
       (o.material?.isMeshBasicMaterial&&o.material.transparent&&o.geometry.type==='PlaneGeometry'))return;
    if(!o.geometry.boundingBox)o.geometry.computeBoundingBox();
    if(o.isInstancedMesh)for(let i=0;i<o.count;i++){
      o.getMatrixAt(i,inst);m.multiplyMatrices(o.matrixWorld,inst);
      b.union(tmp.copy(o.geometry.boundingBox).applyMatrix4(m));
    }else b.union(tmp.copy(o.geometry.boundingBox).applyMatrix4(o.matrixWorld));
  });
  return usable&&!b.isEmpty()?b:null;
}
export function mountOuterRoadVehicles(T,scene,catalog=[]){
  const root=new T.Group();root.name='scenic district traffic';
  root.userData.districtTrafficDynamic=true;
  const assets=new Map();
  for(const item of Array.isArray(catalog)?catalog:[]){
    if(!item?.asset?.isObject3D||assets.has(item.id))continue;
    // A new wrapper allows mirror or unequal front/rear overhang. Source
    // model is never reparented or its coordinate frame edited in place.
    const centred=new T.Group(),copy=item.asset.clone(true);
    centred.add(copy);
    const b=cleanExtent(T,centred);if(!b)continue;
    const size=b.getSize(new T.Vector3()),mid=b.getCenter(new T.Vector3());
    const spec=roadVehicleSpec({id:item.id,length:size.z,width:size.x,height:size.y});
    if(!spec)continue;
    copy.position.add(new T.Vector3(-mid.x,-b.min.y,-mid.z));
    centred.name='district-vehicle:' + item.id;
    assets.set(item.id,{centred,spec,pool:[]});
  }
  const driver=makeOuterRoadTraffic({models:[...assets.values()].map(q=>q.spec)}),running=new Map();
  if(assets.size)scene.add(root);
  function sync(){
    const poses=driver.visible(),needed=new Set(poses.map(q=>q.id));
    for(const [id,x] of running)if(!needed.has(id)){
      x.node.visible=false;assets.get(x.model).pool.push(x);running.delete(id);
    }
    for(const p of poses){
      let x=running.get(p.id);
      if(!x){
        const family=assets.get(p.model);
        x=family.pool.pop();
        if(!x){
          const node=family.centred.clone(true),wheels=[];
          node.traverse(o=>{
            if(o.isMesh){
              // Keep the existing vehicle material/geometry. A model-provided
              // stationary contact shade works without reshadowing the campus.
              o.castShadow=false;
            }
            const r=o.userData?.roadWheelRadius;
            if(Number.isFinite(r)&&r>.15&&r<.53)wheels.push([o,r]);
          });
          x={node,wheels,model:p.model,x:p.x};root.add(node);
        }
        x.x=p.x;x.node.visible=true;
        running.set(p.id,x);
      }
      const distance=Math.abs(p.x-x.x);
      for(const [o,r] of x.wheels)o.rotateX(distance/r);
      x.x=p.x;
      x.node.position.set(p.x,p.y,p.z);
      x.node.rotation.y=p.yaw;
    }
  }
  // Physical footprints are live even if the owner prefers a frozen view.
  // There is no timer here; never integrate when the host tab is hidden.
  function step(dt,bodies){
    if(!assets.size)return false;
    const clock=driver.simulatedSeconds;driver.step(dt,bodies);
    if(clock===driver.simulatedSeconds)return false;
    sync();return true;
  }
  function walkOptions(existing={}){
    if(!assets.size)return existing;
    return {...existing,ignoreCollider:o=>under(o,root)||existing.ignoreCollider?.(o)===true,
      dynamicLeaves(x,z,r){
        const extra=existing.dynamicLeaves?existing.dynamicLeaves(x,z,r):[];
        if(!Array.isArray(extra))return extra; // outdoor collision fails closed on invalid providers
        return extra.concat(driver.hulls(x,z));
      }
    };
  }
  sync();
  return Object.freeze({group:root,driver,step,walkOptions,settleFootprints:driver.settleFootprints,specs:Object.freeze([...assets.values()].map(o=>o.spec)),
    active:()=>assets.size>0});
}
