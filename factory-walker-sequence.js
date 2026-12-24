// Fixed programming for the anonymous aisle walker. No record writes, new
// route or dependency on frame rate. Coordinates/turns are identical to
// the original corridor; arrival, checkpoints and glances are time based.
const turn=1.45, oldWalk=14, strideRate=1.144*.975;
const pattern=Object.freeze([
  // speed envelope, wait, task, supporting side, yaw sign, pitch, glance area
  [14.0,4.2,'check-aisle-edge',  -1,-.18,.123,[.15,.37,.61]],
  [15.2,6.6,'yield-at-mark',      1, .21,.025,[.40,.60,.78]],
  [12.8,7.0,'confirm-clearance', -1,-.23,-.048,[.28,.47,.69]],
  [14.8,6.4,'wait-before-return', 1, .19,.096,[.48,.68,.87]]
]);
export const WALKER_SEQUENCE_SECONDS=Math.round(pattern.reduce((sum,[travel,wait])=>sum+travel+wait+turn,0)*100)/100;
const span=(x,a,b)=>{
  const u=Math.max(0,Math.min(1,(x-a)/(b-a)));
  return u*u*(3-2*u);
};
const settle=(t,a,b,c)=>span(t,a,b)*(1-span(t,b,c));
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
export function walkerSample(seconds,out={}){
  const time=Number.isFinite(seconds)?Math.max(0,seconds):0;
  // Stable assignment on the handful of event boundaries when a clock
  // comes around to the same decimal second with float roundoff.
  let t=(Math.round((time+5)*1e8)*1e-8+1e-10)%WALKER_SEQUENCE_SECONDS,i=0;
  for(;i<pattern.length-1;i++){
    const len=pattern[i][0]+pattern[i][1]+turn;
    if(t<len)break;
    t-=len;
  }
  const [travel,wait,task,side,yaw,pitch,glance]=pattern[i];
  const reverse=i%2===1;
  const w=Math.min(travel,t)*oldWalk/travel;
  const edge=Math.min(w,oldWalk-w);
  // Reparameterize time, not distance. The original stride phase is
  // calibrated against the same walked metres even on slightly longer legs.
  const distance=(edge<.5?edge*edge:edge-.25)*15/(oldWalk-.5);
  const pastMiddle=w>=oldWalk/2;
  const localDistance=pastMiddle?15-distance:distance;
  out.z=reverse?6-localDistance:-9+localDistance;
  out.direction=reverse?-1:1;
  out.pace=Math.min(1,edge/.5);
  out.phase=(localDistance/strideRate)%1;
  out.turn=-1;out.state='walk';out.event=i;out.elapsed=t;
  out.waitWeight=out.trunk=out.look=out.pitch=out.hip=out.rail=0;
  if(t<travel){
    const x=t/travel;
    const observe=settle(x,...glance);
    out.rail=side*observe;
    out.look=.061*out.rail;
    out.pitch=(i===2?-.038:.045)*observe;
    out.trunk=.010*out.rail;
  }else if(t<travel+wait){
    const x=(t-travel)/wait;
    const hold=span(x,0,.23)*(1-span(x,.64,1));
    const verify=settle(x,i===1?.20:.10,i===2?.50:.38,i===3?.86:.72);
    const doubleCheck=i===1?settle(x,.55,.73,.94):0;
    out.state=task;out.waitWeight=hold;out.hip=side*hold*.015;
    out.look=yaw*verify-side*.093*doubleCheck;
    out.pitch=pitch*verify+.041*doubleCheck;
    out.trunk=side*.039*hold;
  }else{
    out.turn=clamp((t-travel-wait)/turn,0,1);
    out.state='turn';
    // Small visible foot-position check as the body rotates broadside.
    out.pitch=.247*span(out.turn,.06,.34)*(1-span(out.turn,.66,.95));
  }
  out.yaw=Math.PI*((reverse?1:0)+(out.turn<0?0:span(out.turn,0,1)));
  return out;
}
