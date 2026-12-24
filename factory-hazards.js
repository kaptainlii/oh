// Qualitative scene annotations for the illustrative factory, not a site survey.
const health=(key,title,xyz,record,why,check)=>({key,title,xyz,record,why,check,type:'health'});
const machine=(key,title,xyz,why,check)=>({key,title,xyz,why,check,type:'machine'});
const rows={
 A1:[
  health('mill-noise','机床外壳',[4.08,2.19,6.52],'机械噪声','加工运转可能使操作员及附近人员接触噪声。','核对门封、隔声维护及岗位噪声监测记录。'),
  health('coolant','冷却液与机床门',[5.48,1.72,6.45],'切削液雾','切削过程可能产生液雾，开门和检修时注意暴露。','观察机顶收集器、软接与管道，核对机床密闭、设备维护及岗位检测记录。'),
  machine('mill-guard','加工区门与防护',[6.31,1.15,6.56],'开门或检修接近运动部件时有夹卷风险。','核对防护门、联锁及设备检修隔离记录；现场核验为准。')
 ],
 A2:[
  health('fume-hood','焊接集气罩',[4.91,4.67,6.61],'电焊烟尘','焊接产生的烟尘可能影响焊位和周边岗位。','检查罩口是否堵塞、管路是否完整，核对抽排维保和岗位监测记录。'),
  health('arc-screen','焊接遮光屏',[3.105,1.72,6.12],'电焊弧光','焊弧会影响焊工及附近视线范围内人员。','检查遮光屏是否完好、隔离是否有效、面罩是否符合现场要求。'),
  machine('roller-pinch','夹具与输送滚筒',[3.78,1.04,7.31],'移动夹具、工件和滚筒之间有夹挤点。','核对防护装置与停机隔离制度；不要代替现场风险评估。')
 ],
 A3:[
  health('spray-booth','喷涂室入口',[7.79,1.92,7.07],'二甲苯','含二甲苯涂料可能造成溶剂暴露，具体成分须核对现场用料。','核对在用材料安全数据表、通风和职业接触检测。'),
  health('spray-fan','送排风系统',[6.13,5.61,6.431],'喷涂噪声','风机与气流系统运行时可能有噪声暴露。','从地面辨识风机箱、软接与隔振座，核对隔声、维保和岗位噪声监测记录。'),
  machine('booth-crossing','喷涂室门前隔离桩',[3.624,.72,7.721],'门前转运与行人动线交叉时可能发生碰撞。','核对隔离桩、转运通道和门前视线是否被遮挡。')
 ],
 B1:[
  health('assembly-tool','装配工具工位',[5.119,1.802,6.675],'手传振动','手持动力工具是振动接触的示意来源之一。','检查工具维保、接触时间和岗位评估记录。'),
  machine('line-pinch','装配线滚筒',[3.78,1,7.65],'工件和滚筒之间有夹挤点。','核对防护和急停的现场检查记录。')
 ],
 B2:[
  health('fork-seat','叉车驾驶位 · 座椅',[4.873,1.34,4.76],'全身振动','示例司机岗位可能接触车辆和路面传递的全身振动。','核对座椅减振、行驶路面和作业记录。'),
  // Vehicle-work side of the aisle paint, not a wheel hub or a measurement location.
  health('fork-noise','叉车旁装卸作业区',[2.82,.77,6.08],'车辆噪声','车辆运行及装卸噪声可能影响司机与邻近岗位；图钉标示作业区域，不是噪声监测点。','在通道边辨认车行分界，核对车辆维护、作业时段和现有噪声监测记录。'),
  machine('traffic','货架端人车交汇',[3.62,.76,2.92],'人车交叉、视野受阻时可能发生碰撞。','现场核对动线分隔、让行标识和交叉口视野。')
 ]
};
for(const items of Object.values(rows))for(const item of items){
 Object.freeze(item.xyz);Object.freeze(item);
}
for(const items of Object.values(rows))Object.freeze(items);
const empty=Object.freeze([]);
export const hazardsInScene=code=>Object.hasOwn(rows,code)?rows[code]:empty;
// Shared by WebGL and text inspection. Never infer entries outside the current scope.
export function sceneHazardAssociation(point,hall,authorizedHazards,scope=''){
 const state=(status,note,canOpenLedger=false,record=null)=>({status,note,canOpenLedger,record});
 if(point?.type!=='health'||!point.record||!hall?.name)
  return state('equipment','设备安全示意，不关联职业危害档案或统计。');
 if(scope&&scope!==hall.name)
  return state('out-of-scope','当前查看范围不含此车间；此处仅显示模型示意。');
 if(!Array.isArray(authorizedHazards))
  return state('unavailable','危害台账暂不可用，不能判断是否有对应档案。');
 const visible=authorizedHazards.filter(row=>row?.department===hall.name);
 const matches=visible.filter(row=>row.name===point.record);
 if(!matches.length)
  return state('unmatched','当前可见台账没有与此点同名的记录，不代表现场没有危害。',visible.length>0);
 if(matches.length>1)
  return state('ambiguous','当前车间有多份同名档案。请到台账按岗位和记录编号核对；系统不会猜选。',true);
 const record=matches[0];
 if(!Number.isSafeInteger(record.id)||record.id<=0)
  return state('unverifiable','对应档案暂不能核对编号，未打开任何档案。');
 // Find the reviewed binding by point key, not by the caller's hall code.
 // A missing or inconsistent hall identity must not degrade it to a reference.
 const reviewed=reviewedByPoint.get(point.key);
 if(reviewed&&(hall.code!==reviewed.code||!hasReviewedIdentity(reviewed,record)))
  return state('point-unconfirmed','本车间有同名档案，但尚未核对为'+reviewed.modelId+'工位档案。请到台账按岗位和记录编号核对。',true);
 return state('linked','',false,record);
}
export function matchSceneHazard(point,hall,authorizedHazards){
 return sceneHazardAssociation(point,hall,authorizedHazards).record;
}
// Measures belong to the matched ledger row, not to the model annotation.
export function hazardMeasuresText(record){
 if(typeof record?.measures!=='string')return '当前视图不显示登记措施。';
 return record.measures.trim()?record.measures:'当前档案尚未登记措施。';
}
// Exact department AND job only. A model coordinate is never evidence of exposure or attendance.
export function sceneRosterScope(point,hall,authorizedHazards,employees){
 const hit=matchSceneHazard(point,hall,authorizedHazards);
 if(!hit)return null;
 if(typeof hit.job!=='string'||!hit.job.trim())return {status:'missing-job'};
 if(!Array.isArray(employees))return {status:'unavailable'};
 return {status:'ready',department:hall.name,job:hit.job,hazardId:hit.id,
   count:employees.filter(p=>p?.department===hall.name&&p.job===hit.job&&p.status==='active').length};
}
export function sceneRosterMarkup(scope,h,referenceId=''){
 if(!scope)return '';
 const rosterDescription=referenceId?' aria-describedby="'+h(referenceId)+'"':'';
 const rosterLabel=referenceId?'参考档案岗位在岗名单':'同岗位在岗名单';
 const content=scope.status==='missing-job'?'危害档案未注明岗位，无法核对在岗名单。':
  scope.status==='unavailable'?'员工档案暂不可用，未核算在岗名单。':
  '<span>档案岗位：'+h(scope.job)+'</span>'+
  (scope.count?'<button type="button" data-scene-roster'+rosterDescription+'>'+rosterLabel+' · '+scope.count+' 人 ↗</button>':
   '<span>该车间该岗位暂无在岗档案。</span>')+
  '<small>仅按车间和岗位档案匹配，不代表已接触该危害或身在工位。</small>';
 return '<div class="fx-scene-roster">'+content+'</div>';
}

// Preserve the named export for clients mid-refresh with the previous factory module.
export const unmatchedHazardNote='当前授权台账未能唯一匹配此示意点。';

// Reviewed links for this illustrative curriculum. Exact identity and
// unique authorized record matching matter; a database ID alone is not a location.
const a2HoodModelId='W–01',b2SeatModelId='FL–02';
const reviewedLocations=Object.freeze([
 Object.freeze({id:2,code:'A1',dept:'机加工车间',job:'数控车工',key:'coolant',hazard:'切削液雾',modelId:'MC‑01',
   description:'A1 机加工车间 · MC‑01 机顶收集器。可在示意模型核对罩体、软接和管路位置，不是现场检测点。'}),
 Object.freeze({id:3,code:'A2',dept:'焊接车间',job:'焊接工',key:'fume-hood',hazard:'电焊烟尘',modelId:a2HoodModelId,
   description:'A2 焊接车间 · '+a2HoodModelId+' 集气罩。查看罩口和排风连接在示意模型中的位置，不是实测点。'}),
 Object.freeze({id:5,code:'A3',dept:'涂装车间',job:'喷涂工',key:'spray-booth',hazard:'二甲苯',modelId:'P1',
   description:'A3 涂装车间 · P1 喷涂室入口。在示意模型辨认喷涂室入口，现场仍需核对用料、通风和检测记录。'}),
 Object.freeze({id:7,code:'B1',dept:'装配车间',job:'装配工',key:'assembly-tool',hazard:'手传振动',modelId:'L01',
   description:'B1 装配车间 · L01 动力工具工位。在示意模型辨认悬挂工具，现场仍需核对接触时间、工具维保和岗位评估记录。'}),
 Object.freeze({id:8,code:'B2',dept:'仓储物流部',job:'叉车工',key:'fork-seat',hazard:'全身振动',modelId:b2SeatModelId,
   description:'B2 仓储物流部 · '+b2SeatModelId+' 叉车驾驶位。查看座椅的示意位置，不是振动实测点。'})
]);
const reviewedByPoint=new Map(reviewedLocations.map(location=>[location.key,location]));
const hasReviewedIdentity=(location,record)=>location.id===record.id&&
 location.dept===record.department&&location.job===record.job&&location.hazard===record.name;
export function matchRecordSceneLocation(record,data,scope='',deployment=''){
 if(deployment||data?.user?.enterprise||data?.capabilities?.factory!==true||
    !['admin','viewer'].includes(data?.user?.role)||!record)return null;
 const location=reviewedLocations.find(a=>hasReviewedIdentity(a,record));
 if(!location||(data.user.department&&data.user.department!==location.dept)||
    (scope&&scope!==location.dept))return null;
 const point=hazardsInScene(location.code).find(p=>p.key===location.key);
 return matchSceneHazard(point,{code:location.code,name:location.dept},data.hazards)===record?location:null;
}

// The index remains available when a projected pin is behind the camera.
// Neither this layer nor the renderer fetches or retains a second ledger.
const kind=p=>p.type==='health'?'职业健康':'设备安全';
const number=i=>String(i+1).padStart(2,'0');
const title=p=>p.record||p.title;
// Each local route follows the same frozen order as the numbered pins.
// Walking is voluntary: no timer, completion flag, or ledger write.
const questions=new Map([
 ['fume-hood','烟尘能否从罩口排走？'],
 ['arc-screen','邻近岗位是否会直视焊弧？'],
 ['roller-pinch','哪些位置有夹挤风险？']
]);
// Static identifiers name the authored model, not the record or its validity.
export function modelIdentifierFor(code,point){
 const reviewed=reviewedByPoint.get(point?.key);
 return reviewed&&reviewed.code===code?reviewed.modelId:'';
}
// All other teaching points may show a unique same-name ledger reference,
// never a reviewed workpoint binding. Both WebGL and text use this label.
export const sameNameSceneReference=(code,point,association)=>
 point?.type==='health'&&!reviewedByPoint.has(point.key)&&hazardsInScene(code).includes(point)&&
 association?.status==='linked'&&association.record?
 '同车间同名参考，未核对到此工位。':'';
const associationHints=Object.freeze({
 linked:'可查档案',ambiguous:'同名待核对',unmatched:'未匹配',unavailable:'台账不可用',
 'out-of-scope':'仅示意',unverifiable:'编号待核对','point-unconfirmed':'工位待核对',equipment:'设备示意'
});
export function hazardIndex(code,associationFor=null){
 const points=hazardsInScene(code);
 const intro=code==='B1'?'现场巡查要点 · 原地查看':'现场巡查示意 · 依次看 '+points.length+' 处';
 const start=points.length<2?'':'<button type="button" data-walk-start="'+points[0].key+'">'+
  intro+' <span aria-hidden="true">→</span></button>';
 return points.map((p,i)=>{
  // Before selecting a point, distinguish this area from the driver's seat.
  // Archive naming, pin labels and physical point visibility stay independent.
  const b2WorkArea=code==='B2'&&p.key==='fork-noise';
  const tag=modelIdentifierFor(code,p);
  // The linked right-hand inspector names the extent, unlike a measurement pin.
  const areaNote=b2WorkArea&&associationFor?'区域示意 · 非测点':'';
  const association=associationFor?.(p),status=association?.status;
  const hint=sameNameSceneReference(code,p,association)?'同名参考':(Object.hasOwn(associationHints,status)?associationHints[status]:'');
  const accessible=b2WorkArea||tag||hint?' aria-label="'+number(i)+' '+kind(p)+'：'+
   (b2WorkArea?'车辆噪声 · 装卸作业区示意':title(p))+
   (tag?'，模型标识 '+tag:'')+(areaNote?'，非测点':'')+(hint?'，'+hint:'')+'"':'';
  const badge=hint?'<small class="fx-point-association" data-point-association="'+status+'">'+hint+'</small>':
   '<small>'+kind(p)+'</small>';
  // The welding lesson starts by identifying the physical hood or screen.
  // Keep its ledger term first, with the matching equipment name beneath it.
  const part=code==='A2'&&p.type==='health'&&p.record?'<br><small>'+p.title+(tag?' · 模型标识：'+tag:'')+'</small>':
   areaNote?'<br><small data-b2-area-note>'+areaNote+'</small>':
   tag?'<br><small>模型标识：'+tag+'</small>':'';
  return '<button type="button" data-inspect="'+p.key+'" data-topic="'+p.type+'"'+accessible+'>'+
   '<b>'+number(i)+'</b><span>'+(b2WorkArea?'车辆噪声 · 装卸区':title(p))+part+'</span>'+badge+'</button>';
 }).join('')+start;
}
export function makeHazardOverlay({stage,dock,escapeName:h,openRecord,openRegister,associationFor,postRoster,openPostRoster,readB2ZoneProjection,beforeShow,onPointChange,onPanelChange,lookAt,b1InspectionContext,a1LevInspectionContext}){
 const overlay=document.createElement('section');
 overlay.className='fx-hazard-layer';overlay.setAttribute('aria-label','工位巡查示意');
 overlay.innerHTML='<div class="fx-hazard-markers">'+
  '<svg class="fx-hazard-zone-guide" aria-hidden="true" focusable="false" style="display:none" data-b2-zone-guide>'+
  '<line class="zone-under"></line><line class="zone-line"></line><ellipse rx="5" ry="2.7"></ellipse></svg></div>'+
  '<div class="fx-hazard-controls">'+
  '<button type="button" class="fx-hazard-toggle" aria-pressed="false" title="在设备上标出巡查点">'+
  '<svg width="16" height="16" aria-hidden="true" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.6"><circle cx="10" cy="10" r="7"/><circle cx="10" cy="10" r="2.4"/><path d="M10 0v5m0 10v5M0 10h5m10 0h5"/></svg>巡查点</button>'+
  '<button type="button" class="fx-hazard-index" aria-label="巡查点清单" title="查看全部巡查点" aria-expanded="false">'+
  '<svg width="16" height="16" aria-hidden="true" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6"><path d="m3 6 5 5 5-5"/></svg></button></div>'+
  '<div class="fx-hazard-list" role="group" aria-label="全部巡查点" hidden></div>'+
  '<div class="fx-hazard-card" role="region" aria-label="巡查说明" hidden></div>';
 stage.append(overlay);
 const [marks,controls,list,card]=overlay.children;
 if(dock)dock.append(card);
 const docked=()=>!!dock&&card.parentElement===dock;
 function visibleOnPage(el){
  const {left,width,top,bottom,height}=el.getBoundingClientRect();
  const inset=Math.min(3,height/2);
  return !!width&&!!height&&[top+inset,bottom-inset].every(y=>el.contains(document.elementFromPoint(left+width/2,y)));
 }
 function revealControl(el){
  if(visibleOnPage(el))return;
  el.scrollIntoView({block:'nearest',inline:'nearest'});
  if(!visibleOnPage(el))el.scrollIntoView({block:'center',inline:'nearest'});
 }
 function focusAction(el){
  if(!el)return;
  el.focus({preventScroll:true});
  if(docked())revealControl(el);
 }
 function setImmersive(wide){
  const target=wide||!dock?overlay:dock;
  if(card.parentElement!==target)target.append(card);
  const reading=card.querySelector('.fx-hazard-reading');
  if(!reading)return;
  if(docked()){
   for(const attr of ['role','aria-labelledby','tabindex'])reading.removeAttribute(attr);
  }else{
   reading.setAttribute('role','region');reading.setAttribute('aria-labelledby','fx-hazard-card-title');reading.tabIndex=0;
  }
 }
 const [toggle,index]=controls.children;
 const zoneGuide=marks.querySelector('[data-b2-zone-guide]');
 let hall=null,read=()=>[],active=false,selected=null,source=null,last=[];
 const nodes=new Map();
 let pointerCaption=null;
 function pointCaptionFromPointer(pin){
  if(pointerCaption===pin)return;
  pointerCaption?.removeAttribute('data-caption-pointer');
  pointerCaption=pin;
  pointerCaption?.setAttribute('data-caption-pointer','');
 }
 // A2's notice follows deliberate input without moving focus or a model pin.
 // Projecting a new position under a still pointer is not a new mouse action.
 marks.addEventListener('pointermove',event=>{
  if(hall?.code!=='A2'||!event.isTrusted||event.pointerType!=='mouse'||document.pointerLockElement||
     (!event.movementX&&!event.movementY))return;
  const pin=event.target.closest('.fx-hazard-marker');
  if(pin&&!pin.hidden&&marks.contains(pin))pointCaptionFromPointer(pin);
 });
 marks.addEventListener('pointerout',event=>{
  if(!pointerCaption||event.pointerType!=='mouse')return;
  if(pointerCaption.contains(event.target)&&!pointerCaption.contains(event.relatedTarget))
   pointCaptionFromPointer(null);
 });
 marks.addEventListener('focusin',event=>{
  if(event.target.matches('.fx-hazard-marker:focus-visible'))pointCaptionFromPointer(null);
 });
 let panelOpen=false;
 function notifyPanel(){
  const next=!card.hidden||!list.hidden;
  if(next===panelOpen)return;
  panelOpen=next;onPanelChange?.(next);
 }
 const closeIndex=()=>{list.hidden=true;index.setAttribute('aria-expanded','false');};
 function restoreB2Zone(previous){
  if(!active||hall?.code!=='B2'||!previous||previous.key==='fork-noise')return;
  const zone=readB2ZoneProjection?.();
  if(zone)last=last.map(p=>p.key===zone.key?zone:p);
 }
 function close(returnFocus=false){
  const target=!list.hidden?index:source,previous=selected;
  closeIndex();selected=null;card.hidden=true;card.replaceChildren();onPointChange?.(null);
  if(active&&hall){restoreB2Zone(previous);project(hall.code,last);}
  if(returnFocus){
   const el=target?.isConnected&&target.getClientRects().length?target:toggle;
   // Closing an in-flow reader can expose a trigger above or below the canvas.
   // Restore focus and reveal it even when it is the shortcut or a scene marker.
   if(docked())focusAction(el);
   else el.focus({preventScroll:true});
  }
  source=null;notifyPanel();
 }
 function enable(value){
  active=value;
  toggle.setAttribute('aria-pressed',String(value));marks.hidden=!value;
  if(!value){pointCaptionFromPointer(null);close();}
  else if(hall)project(hall.code,last);
  if(hall?.code==='B2')stage.dispatchEvent(new Event('factory-b2-inspection-visibility'));
 }
 function configure(next,authorized){
  enable(false);hall=next;read=typeof authorized==='function'?authorized:()=>authorized||[];
  last=[];nodes.clear();marks.replaceChildren(zoneGuide);list.replaceChildren();
  zoneGuide.style.display='none';
  overlay.hidden=!hall;if(!hall)return;
  list.innerHTML=hazardIndex(hall.code);
  hazardsInScene(hall.code).forEach((p,i)=>{
   const b=document.createElement('button');b.type='button';b.className='fx-hazard-marker';b.hidden=true;
   b.dataset.point=p.key;b.dataset.topic=p.type;b.textContent=number(i);
   const area=hall.code==='B2'&&p.key==='fork-noise';
   const name=area?'装卸作业区示意':p.title;
   const spoken=area?p.record+' · '+name:name+(p.record?' · '+p.record:'');
   const a2HoodMarker=hall.code==='A2'&&p.key==='fume-hood';
   const modelId=(a2HoodMarker||hall.code==='A1'&&p.key==='coolant')?modelIdentifierFor(hall.code,p):'';
   b.setAttribute('aria-label',number(i)+' '+kind(p)+'：'+spoken+(modelId?'，模型标识 '+modelId:''));
   const caption=document.createElement('span'),physical=document.createElement('strong'),detail=document.createElement('small');
   caption.className='fx-marker-caption';caption.setAttribute('aria-hidden','true');
   physical.textContent=name+(modelId?' · '+(a2HoodMarker?'模型 ':'')+modelId:'');detail.textContent=p.record?'职业健康 · '+p.record:'设备安全示意';
   caption.append(physical,detail);b.append(caption);
   nodes.set(p.key,b);marks.append(b);
  });
 }
 function project(code,points=[]){
  if(!hall||code!==hall.code)return;
  last=points;if(!active)return;
  const w=stage.clientWidth,d=stage.clientHeight,used=[];
  let zoneLine=null,hiddenFocus=null;
  for(const p of points){
   const b=nodes.get(p.key);if(!b)continue;
   const x=(1+p.x)*w/2,y=(1-p.y)*d/2;
   // Do not shift a pin onto a different machine to avoid collisions.
   const visible=!!p.on&&(!selected||selected.key===p.key)&&
    x>20&&x<w-20&&y>68&&y<d-72&&!(x<155&&y<124)&&
    !(x>w-74&&(y<228||y>d-166))&&used.every(q=>Math.hypot(q.x-x,q.y-y)>37);
   if(b.hidden===visible){
    if(!visible&&document.activeElement===b)hiddenFocus=b;
    b.hidden=!visible;
   }
   if(!visible)continue;
   used.push({x,y,b});
   if(code==='B2'&&p.key==='fork-noise'&&p.zone?.on){
    const fx=(1+p.zone.x)*w/2,fy=(1-p.zone.y)*d/2;
    const dx=fx-x,dy=fy-y,len=Math.hypot(dx,dy);
    if(len>20&&fx>16&&fx<w-16&&fy>67&&fy<d-67){
     zoneLine=[x+dx*(!selected?16:17)/len,y+dy*(!selected?16:17)/len,fx,fy];
    }
   }
   const left=x.toFixed(1)+'px',top=y.toFixed(1)+'px';
   if(b.style.left!==left)b.style.left=left;
   if(b.style.top!==top)b.style.top=top;
  }
  // A resize can hide a focused pin behind the controls. Keep the real
  // projection hidden, but let keyboard users continue via the point list.
  if(hiddenFocus&&(document.activeElement===hiddenFocus||document.activeElement===document.body)&&
     stage.isConnected&&!stage.dataset.error&&!stage.hasAttribute('aria-busy')&&
     !document.hidden&&!document.querySelector('dialog[open]')&&!index.disabled&&
     index.getClientRects().length&&getComputedStyle(index).visibility==='visible'){
   index.focus({preventScroll:true});
  }
  // Position the small focus/hover label without moving a physical pin,
  // covering another visible pin, or taking its pointer events.
  const aw=164,ah=43,gap=23;
  const controls=[[0,0,158,110],[w-74,0,w,228],[w-74,d-166,w,d]];
  const intersects=(l,t,r,d0,box)=>l<box[2]&&r>box[0]&&t<box[3]&&d0>box[1];
  for(const dot of used){
   const {x,y,b}=dot,center=Math.max(8,Math.min(w-aw-8,x-aw/2));
   const choices=[[center,y-gap-ah],[x+gap,y-ah/2],[x-gap-aw,y-ah/2],[center,y+gap]];
   const place=choices.find(([l,t])=>l>=8&&l+aw<=w-8&&t>=8&&t+ah<=d-68&&
     !controls.some(box=>intersects(l,t,l+aw,t+ah,box))&&
     !used.some(q=>intersects(l,t,l+aw,t+ah,[q.x-18,q.y-18,q.x+18,q.y+18])));
   if(!place){
    if(b.dataset.captionPlaced!=='false'){
     b.dataset.captionPlaced='false';
     // Tight/small views keep the native fallback rather than covering a pin.
     b.title=b.getAttribute('aria-label');
    }
    continue;
   }
   if(b.dataset.captionPlaced!=='true'){
    b.dataset.captionPlaced='true';
    b.removeAttribute('title');
   }
   for(const [key,val] of [['--marker-caption-x',place[0]-x],['--marker-caption-y',place[1]-y]]){
    const next=val.toFixed(1)+'px';
    if(b.style.getPropertyValue(key)!==next)b.style.setProperty(key,next);
   }
  }
  if(zoneLine){
   const [a,b,x,y]=zoneLine.map(v=>String(Math.round(v*10)/10));
   const [back,ink,dot]=zoneGuide.children;
   const set=(node,key,v)=>{if(node.getAttribute(key)!==v)node.setAttribute(key,v);};
   for(const n of [back,ink]){set(n,'x1',a);set(n,'y1',b);set(n,'x2',x);set(n,'y2',y);}
   set(dot,'cx',x);set(dot,'cy',y);
  }
  zoneGuide.style.display=zoneLine?'block':'none';
 }
 function present(point,trigger=toggle,guided=false,takeFocus=true){
  if(!hall||!hazardsInScene(hall.code).includes(point)||stage.dataset.error||stage.hasAttribute('aria-busy'))return;
  beforeShow?.();closeIndex();
  const fromIndex=list.contains(trigger),previous=selected;
  source=fromIndex?index:trigger;selected=point;
  if(point.key==='fork-noise')restoreB2Zone(previous);
  enable(true);onPointChange?.(point);
  const b1=hall.code==='B1',a1Lev=hall.code==='A1'&&point.key==='coolant';
  const a2Roller=hall.code==='A2'&&point.key==='roller-pinch';
  // Reading either workshop point list is not a request to move the player.
  const a2StationaryRead=hall.code==='A2'&&point.type==='health'&&!guided&&
    (fromIndex||trigger?.matches?.('.fx-info .fx-inspection [data-inspect]')===true);
  const postPin=nodes.get(point.key);
  const visibleA3PostRead=hall.code==='A3'&&point.key==='booth-crossing'&&!guided&&
   (fromIndex||trigger?.matches?.('.fx-info .fx-inspection [data-inspect]')===true)&&
   postPin?.hidden===false&&visibleOnPage(postPin);
  const guideTurn=!b1&&!a1Lev&&!a2StationaryRead&&(a2Roller||!marks.contains(trigger))?
   lookAt?.(point.key,hall.code,guided===true,visibleA3PostRead):null;
  const a2Orient=a2StationaryRead?'<div class="fx-hazard-a2-view">'+
   '<p id="fx-a2-view-note" role="status">原地阅读，切换视角会移位。</p>'+
   '<button type="button" data-a2-observe aria-describedby="fx-a2-view-note">切到点位观察视角</button></div>':'';
  const association=associationFor?.(point)||sceneHazardAssociation(point,hall,read());
  const hit=association.record,roster=hit&&postRoster?.(point);
  const route=hazardsInScene(hall.code),step=route.indexOf(point),walking=!b1&&guided===true&&route.length>1;
  const context=b1?(b1InspectionContext?.(point.key)??{state:'unavailable',nearEntry:false}):null;
  const copy=loc=>{
   switch(loc.state){
    case 'ready':return '说明在原地打开。需要时可只转视角，不会移步。';
    case 'turned':return '视角已转向该处，站位不变。';
    case 'blocked':return '说明在原地打开。当前视线被挡，请沿通道换个观察角度。';
    default:return loc.nearEntry?
     '说明在原地打开。过门先直行到前横通道，再向右沿通道去首条装配线。':
     '说明在原地打开。沿通道走近该处，再从通道一侧观察。';
   }
  };
  const orient=context?'<div class="fx-hazard-b1-context" data-b1-inspection-context>'+
   '<p data-b1-inspection-note role="status">'+h(copy(context))+'</p>'+
   (context.state==='ready'?'<button type="button" data-b1-orient>原地朝向该点</button>':'')+'</div>':'';
  const lev=a1Lev?a1LevInspectionContext?.(point):null;
  const levNote=state=>state==='ready'?'从这里能看到机顶收集器。可原地转视角，不会移步。':
    state==='turned'?'已转向 MC‑01 的机顶收集器，站位不变。':
    state==='unavailable'?'站稳并切回第一人称后，可重新打开此说明。':
    state==='blocked'?'当前被设备挡住。沿中央人行通道换个角度再看。':
    '沿中央人行通道走到 MC‑01 侧面，再打开此说明看机顶收集器。';
  const levOrient=lev?'<div class="fx-hazard-a1-lev"><p data-a1-lev-note role="status">'+h(levNote(lev))+'</p>'+
    (lev==='ready'?'<button type="button" data-a1-lev-orient>原地看机顶收集器</button>':'')+'</div>':'';
  const prompt=walking?questions.get(point.key)||'巡查要点':'巡查要点';
  const nav=walking?'<div class="fx-walk" role="group" aria-label="现场巡查示意">'+
   '<button type="button" class="fx-walk-prev" '+(step?'aria-label="上一处：'+h(route[step-1].title)+'"':'disabled')+'>上一处</button>'+
   '<span>'+(step+1)+' / '+route.length+'</span>'+
   (route[step+1]?'<button type="button" class="fx-walk-next" aria-label="下一处：'+h(route[step+1].title)+'">下一处</button>':
    '<button type="button" class="fx-walk-next">退出导览</button>')+'</div>':'';
  const modelId=modelIdentifierFor(hall?.code,point);
  const modelHint=modelId?' · <span id="fx-hazard-model-id" data-scene-model-id>模型标识：'+h(modelId)+'</span>':'';
  const reference=sameNameSceneReference(hall.code,point,association);
  const referenceId=reference?'fx-hazard-reference-note':'';
  const referenceDescription=referenceId?' aria-describedby="'+referenceId+'"':'';
  const openArchive='<button type="button" class="fx-hazard-record"'+referenceDescription+'>'+
   (reference?'查看同名参考档案':'查看关联危害档案')+' ↗</button>'+
   (reference?'<p id="'+referenceId+'">'+h(reference)+'</p>':'');
  const rosterMarkup=sceneRosterMarkup(roster,h,referenceId);
  const modelLimit=point.type==='health'?'<small>仅供辨识，不代表实测结果或风险分级。</small>':'';
  const showRecordsFirst=b1&&point.key==='assembly-tool'&&!!hit;
  const showArchiveFirst=showRecordsFirst||!!hit&&hall.code==='A2'&&point.key==='fume-hood';
  const measuresMarkup=hit?'<details class="fx-hazard-measures"><summary'+referenceDescription+'>'+
   (reference?'参考档案登记措施':'台账登记措施')+'</summary><p>'+h(hazardMeasuresText(hit))+'</p></details>':'';
  card.dataset.topic=point.type;
  card.innerHTML='<div class="fx-hazard-heading">'+
   '<button type="button" class="fx-hazard-close" aria-label="关闭巡查说明">×</button>'+
   '<span class="fx-hazard-kind">'+kind(point)+' · 场景示意'+modelHint+(reference?' · 同名参考':'')+'</span>'+
   '<h3 id="fx-hazard-card-title" tabindex="-1"'+(modelId?' aria-describedby="fx-hazard-model-id"':'')+'>'+h(point.title)+'</h3></div>'+
   '<div class="fx-hazard-reading"'+(docked()?'':' role="region" aria-labelledby="fx-hazard-card-title" tabindex="0"')+'>'+
   nav+(showRecordsFirst?'':orient)+levOrient+(showArchiveFirst?'':a2Orient)+
   (a2Roller?'<p data-machine-local-reading>说明在原地打开，关闭后可沿原路继续。</p>':'')+
   '<p>'+(point.record?'<strong>'+h(point.record)+' · </strong>':'')+h(point.why)+'</p>'+
   (showArchiveFirst?openArchive+a2Orient:'')+
   (showRecordsFirst?measuresMarkup+rosterMarkup+modelLimit+orient:'')+
   '<dl><dt>'+h(prompt)+'</dt><dd>'+h(point.check)+'</dd></dl>'+
   (showRecordsFirst?'':measuresMarkup)+
   (showRecordsFirst?'':(hit?(showArchiveFirst?'':openArchive):
    '<p data-hazard-association="'+association.status+'">'+h(association.note)+'</p>'+
     (association.canOpenLedger?'<button type="button" class="fx-hazard-register">查看本车间危害台账 ↗</button>':''))+
    rosterMarkup+modelLimit)+'</div>';
  if(walking){
   card.querySelector('h3').setAttribute('aria-label','现场巡查示意，第'+(step+1)+'处，共'+route.length+'处：'+point.title);
   function move(button,adjacent){
    if(!active||!hall||selected!==point||!stage.isConnected||!card.contains(button)||
       stage.dataset.error||stage.hasAttribute('aria-busy'))return;
    if(adjacent)present(adjacent,source,true);
    else{if(typeof guideTurn==='function')guideTurn();close(true);}
   }
   const prev=card.querySelector('.fx-walk-prev'),next=card.querySelector('.fx-walk-next');
   if(step)prev.onclick=()=>move(prev,route[step-1]);
   next.onclick=()=>move(next,route[step+1]);
  }
  card.hidden=false;card.querySelector('.fx-hazard-reading').scrollTop=0;notifyPanel();
  if(takeFocus){
   const title=card.querySelector('h3');
   title.focus({preventScroll:true});
   // The page scrolls once for the card; its reading body never scrolls by itself.
   const firstAction=card.querySelector('.fx-hazard-record,.fx-hazard-register');
   if(docked()&&(!visibleOnPage(title)||firstAction&&!visibleOnPage(firstAction)))
    card.scrollIntoView({block:'start',inline:'nearest'});
  }
  card.querySelector('.fx-hazard-close').onclick=()=>close(true);
  let explicitObservation=null;
  const a2Observe=card.querySelector('[data-a2-observe]');
  if(a2Observe)a2Observe.onclick=()=>{
   if(!active||hall?.code!=='A2'||selected!==point||!stage.isConnected||!card.contains(a2Observe)||
      stage.dataset.error||stage.hasAttribute('aria-busy')||a2Observe.getAttribute('aria-disabled')==='true')return;
   const note=card.querySelector('#fx-a2-view-note');
   const observed=lookAt?.(point.key,hall.code,point.key==='fume-hood'?'w01-observe':false);
   if(observed===true||typeof observed==='function'){
    if(typeof observed==='function')explicitObservation=observed;
    a2Observe.setAttribute('aria-disabled','true');
    note.textContent='已选择点位观察视角。';
   }else note.textContent='暂时无法切换视角，仍可阅读说明。';
  };
  const b1Turn=card.querySelector('[data-b1-orient]');
  if(b1Turn)b1Turn.onclick=()=>{
   if(!active||hall?.code!=='B1'||selected!==point||!stage.isConnected||!card.contains(b1Turn)||
      b1Turn.getAttribute('aria-disabled')==='true')return;
   const current=b1InspectionContext?.(point.key,true)??{state:'unavailable',nearEntry:false};
   explicitObservation=current.observation??null;
   const note=card.querySelector('[data-b1-inspection-note]');
   if(note)note.textContent=copy(current);
   if(current.state!=='turned')b1Turn.setAttribute('aria-disabled','true');
  };
  const levTurn=card.querySelector('[data-a1-lev-orient]');
  if(levTurn)levTurn.onclick=e=>{
   if(!e.isTrusted||!active||hall?.code!=='A1'||selected!==point||!stage.isConnected||
      !card.contains(levTurn)||levTurn.getAttribute('aria-disabled')==='true')return;
   const now=a1LevInspectionContext?.(point,true);
   if(!now){close(true);return;}
   const note=card.querySelector('[data-a1-lev-note]');
   if(note)note.textContent=levNote(now);
   levTurn.setAttribute('aria-disabled','true');
  };
  const post=card.querySelector('[data-scene-roster]');
  if(post)post.onclick=event=>{
   if(!hall||selected!==point||!stage.isConnected||!card.contains(post)||
      matchSceneHazard(point,hall,read())!==hit||
      !openPostRoster?.(point,post,walking,source)){
     event.stopPropagation();close(true);
   }
  };
  const record=card.querySelector('.fx-hazard-record');
  if(record)record.onclick=e=>{
   // Use the existing authorized record viewer; never fall back to a partial name match.
   if(!card.contains(record)||!stage.isConnected){e.stopPropagation();return;}
   if(!hall||selected!==point||matchSceneHazard(point,hall,read())!==hit){
    e.stopPropagation();close(true);return;
   }
   openRecord?.(hit.id,record,point,walking,source,explicitObservation?.());
  };
  const register=card.querySelector('.fx-hazard-register');
  if(register)register.onclick=event=>{
   if(!hall||selected!==point||!card.contains(register)||!stage.isConnected||
      !openRegister?.(point,register,walking,source)){
     event.stopPropagation();close(true);
   }
  };
 }
 toggle.addEventListener('click',()=>{
  if(!hall)return;
  if(!active)beforeShow?.();
  enable(!active);
 });
 index.addEventListener('click',()=>{
  if(!list.hidden){closeIndex();notifyPanel();return;}
  beforeShow?.();close();enable(true);list.hidden=false;index.setAttribute('aria-expanded','true');notifyPanel();
 });
 marks.addEventListener('click',e=>{
  const b=e.target.closest('[data-point]');
  if(!active||!hall||!b)return;
  present(hazardsInScene(hall.code).find(p=>p.key===b.dataset.point),b);
 });
 configure(null);
 return {configure,project,present,close,setImmersive,focusAction,hide:()=>enable(false),
  get showPoints(){return active;},get selectedPoint(){return selected;},
  get hasPanel(){return !card.hidden||!list.hidden;}
 };
}
