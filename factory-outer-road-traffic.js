/* Scenic road simulation, not guidance or control for a real vehicle or site.
 * Coordinates measured against the existing outside east-west distributor.
 * Never route through the interior campus or its painted crossings.
 */
export const ROAD_TRAFFIC=Object.freeze({
  xmin:-132,xmax:132,y:.0115,walkLimitX:94.78,maxSize:Object.freeze([5.40,2.48,2.10]),
  minGap:5.50,tau:1.42,maxDelta:.083,
  lanes:Object.freeze([
    Object.freeze({code:'west',heading:-1,z:76.290,left:74.750,right:77.830,speed:9.40,
      headways:Object.freeze([6.6,9.2,5.8,14.2,8.3]),phase:3.1}),
    Object.freeze({code:'east',heading:1,z:79.710,left:78.170,right:81.250,speed:10.00,
      headways:Object.freeze([10.1,6.0,12.6,8.9,7.4]),phase:7.7}),
  ])
});
const L=ROAD_TRAFFIC.xmax-ROAD_TRAFFIC.xmin;
const finite=x=>typeof x==='number'&&Number.isFinite(x);
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
const stepMax=.024,brake=3.65,accel=1.42,minBody=.66,buffer=.075,hullPadding=.013;
const independentPatience=[-.35,.27,.08,-.24,.43,-.08,.19];
const mod=(x,n)=>((x%n)+n)%n;
const world=(lane,u)=>lane.heading>0?ROAD_TRAFFIC.xmin+u:ROAD_TRAFFIC.xmax-u;
const progress=(lane,x)=>lane.heading>0?x-ROAD_TRAFFIC.xmin:ROAD_TRAFFIC.xmax-x;

export function roadVehicleSpec(v){
  const d=v&&[v.length,v.width,v.height];
  if(!v||typeof v.id!=='string'||!v.id||v.id.length>56||d.length!==3||
    !d.every((x,i)=>finite(x)&&x>[2.3,1.3,1.03][i]&&x<=ROAD_TRAFFIC.maxSize[i]))return null;
  // The renderer supplies the measured, centered AABB of the specific
  // model including mirrors. No ghost traffic for a missing asset.
  return Object.freeze({id:v.id,length:v.length,width:v.width,height:v.height});
}
function body(raw){
  if(!raw||!finite(raw.x)||!finite(raw.z)||!finite(raw.r)||!(raw.r>0&&raw.r<=1.25))return null;
  if(finite(raw.low)&&raw.low>ROAD_TRAFFIC.y+2.03||finite(raw.high)&&raw.high<ROAD_TRAFFIC.y+.07)return null;
  return raw;
}

export function makeOuterRoadTraffic({models=[]}={}){
  const good=Array.isArray(models)?models.map(roadVehicleSpec).filter(Boolean):[];
  const fleet=[...new Map(good.map(m=>[m.id,m])).values()];
  const lanes=ROAD_TRAFFIC.lanes.map((cfg,i)=>({cfg,vehicles:[],spawn:cfg.phase,index:i*2,
    schedule:i*2,number:i}));
  let clock=0,serial=0;
  const count=lane=>lane.vehicles.length;
  function build(lane,u,k){
    const model=fleet[mod(k,fleet.length)];
    return {uid:'district-'+lane.cfg.code+'-'+(++serial),model,u,was:u,
      speed:lane.cfg.speed+independentPatience[mod(k,independentPatience.length)],
      freeSpeed:lane.cfg.speed+independentPatience[mod(k,independentPatience.length)]};
  }
  if(fleet.length)for(const lane of lanes){
    // Unequal launch spacing and two independent phase schedules. No
    // symmetric mirrored apparent traffic or grid of synchronized loops.
    const marks=lane.number?[34,76,137,217]:[18,85,131,184,239];
    for(const [i,u] of marks.entries())lane.vehicles.push(build(lane,u,i+lane.index));
    lane.index+=marks.length;
  }
  function advanceLane(lane,h,bodies){
    const cfg=lane.cfg;
    // Resolve from the downstream car to the upstream one exactly once.
    const vehicles=lane.vehicles.sort((a,b)=>b.u-a.u);
    let lead=null;
    for(const v of vehicles){
      const half=v.model.length*.5,margin=v.model.width*.5;
      let stop=Infinity,desired=v.freeSpeed;
      if(lead){
        const free=lead.u-(lead.model.length*.5)-v.u-half;
        const hold=ROAD_TRAFFIC.minGap+v.speed*ROAD_TRAFFIC.tau;
        // Desired time headway is separate from the geometric hard gap.
        desired=Math.min(desired,Math.max(0,lead.speed+(free-hold)*.53),
          Math.sqrt(2*brake*Math.max(0,free-ROAD_TRAFFIC.minGap))+lead.speed);
        stop=Math.min(stop,lead.u-lead.model.length*.5-half-ROAD_TRAFFIC.minGap);
      }
      for(const p of bodies){
        const sideGap=Math.abs(p.z-cfg.z)-margin-p.r;
        if(sideGap>.16)continue;
        const at=progress(cfg,p.x);
        if(at<v.u-half-p.r-buffer)continue;
        // Let an already-abreast car clear only when its padded collision
        // hull also leaves the pedestrian's current stance free. Using a
        // smaller visual-side margin here can surround a legal stance with
        // the next swept hull, leaving the pedestrian unable to step away.
        if(sideGap>hullPadding&&at<=v.u+half+p.r+.04)continue;
        const end=at-p.r-half-minBody;
        desired=Math.min(desired,Math.sqrt(2*brake*Math.max(0,end-v.u)));
        stop=Math.min(stop,end);
      }
      const nextV=clamp(desired,Math.max(0,v.speed-brake*h),v.speed+accel*h);
      const step=(nextV+v.speed)*.5*h;
      // In a discontinuous input frame the hard distance still has priority.
      // Never teleport a car backwards or force the observer out of its pose.
      const dx=Math.min(step,Math.max(0,stop-v.u));
      v.u+=dx;
      v.speed=dx<step-1e-7?Math.min(nextV,dx/h):nextV;
      lead=v;
    }
    // The last render-ready sample keeps all vehicle feet on real road.
    lane.vehicles=vehicles.filter(v=>v.u+v.model.length*.5<=L+1e-8);
    if(!fleet.length||clock<lane.spawn)return;
    const model=fleet[mod(lane.index,fleet.length)];
    const u0=model.length*.5+.08;
    const okayGap=lane.vehicles.every(v=>v.u-v.model.length*.5-u0-model.length*.5>
      ROAD_TRAFFIC.minGap+(cfg.speed+.45)*ROAD_TRAFFIC.tau);
    const occupied=bodies.some(p=>
      Math.abs(p.z-cfg.z)<p.r+model.width/2+.16&&
      Math.abs(progress(cfg,p.x)-u0)<p.r+model.length/2+minBody);
    if(okayGap&&!occupied&&count(lane)<9){
      lane.vehicles.push(build(lane,u0,lane.index++));
      lane.spawn+=cfg.headways[mod(lane.schedule++,cfg.headways.length)];
      if(lane.spawn<clock+.8)lane.spawn=clock+.8;
    }else lane.spawn=clock+.22;
  }
  function step(dt,people=[]){
    if(!finite(dt)||dt<=0||!fleet.length)return;
    const t=Math.min(dt,ROAD_TRAFFIC.maxDelta),ns=Math.ceil(t/stepMax),h=t/ns;
    const bodies=Array.isArray(people)?people.map(body).filter(Boolean):[];
    for(const lane of lanes)for(const v of lane.vehicles)v.was=v.u;
    for(let i=0;i<ns;i++){
      clock+=h;
      for(const lane of lanes)advanceLane(lane,h,bodies);
    }
  }
  function visible(){
    return lanes.flatMap(q=>q.vehicles.map(v=>{const lane=q.cfg;
      return {id:v.uid,model:v.model.id,x:world(lane,v.u),y:ROAD_TRAFFIC.y,z:lane.z,yaw:lane.heading*Math.PI/2,sign:lane.heading,
       length:v.model.length,width:v.model.width,height:v.model.height,speed:v.speed,lane:lane.code};
    }));
  }
  function hulls(x,z,currentSkin=false){
    // A rectangular world footprint, swept over the whole last integration
    // window. A paused scene still has physical extents at the current pose.
    const out=[];
    for(const lane of lanes){
      const cz=lane.cfg.z;
      if(finite(z)&&Math.abs(z-cz)>2.4)continue;
      for(const v of lane.vehicles){
        // The standing head uses the physical car *now*, not the expanded
        // horizontal sweep left by its last driving step.
        const pad=currentSkin?0:hullPadding,w=v.model.width/2+pad,d=v.model.length/2+pad;
        const q=world(lane.cfg,v.u),p=currentSkin?q:world(lane.cfg,v.was);
        const lo=Math.min(q,p)-d,hi=Math.max(q,p)+d;
        if(finite(x)&&(x<lo-1.3||x>hi+1.3))continue;
        out.push({source:'district-traffic:'+v.uid,low:ROAD_TRAFFIC.y+.045,high:ROAD_TRAFFIC.y+v.model.height,
         hullXZ:[[lo,cz-w],[hi,cz-w],[hi,cz+w],[lo,cz+w]]});
      }
    }
    return out;
  }
  function settleFootprints(){
    // Paused vehicles keep their physical footprint at the rendered pose.
    for(const lane of lanes)for(const v of lane.vehicles)v.was=v.u;
  }
  return Object.freeze({step,visible,hulls,headroomHulls:(x,z)=>hulls(x,z,true),settleFootprints,get simulatedSeconds(){return clock;}});
}
