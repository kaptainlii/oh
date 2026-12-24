import * as hazardModel from './factory-hazards.js';
const {makeHazardOverlay,hazardsInScene,hazardIndex,matchSceneHazard,sceneRosterScope,sceneRosterMarkup,
  sceneHazardAssociation,modelIdentifierFor,hazardMeasuresText,sameNameSceneReference,matchRecordSceneLocation}=hazardModel;
const inspectionReturn=new WeakMap(),textRetry=new WeakMap();
// The current renderer (Three r160) requires WebGL 2. Use its actual canvas
// and exactly its creation attributes so a successful check is reused, not
// a second GPU context. A repeated null is the browser's negative result;
// a thrown/indeterminate probe leaves the renderer's usual attempt in charge.
function probeFactoryWebGL2(canvas){
  const options={alpha:true,depth:true,stencil:true,antialias:true,premultipliedAlpha:true,
    preserveDrawingBuffer:false,powerPreference:'high-performance',failIfMajorPerformanceCaveat:false};
  try{
    const gl=canvas.getContext('webgl2',options);
    if(gl!==null)return gl;
    const retry=canvas.getContext('webgl2',options);
    return retry===null?false:retry;
  }catch{return undefined;}
}

// The scene is a fixed illustrative model. All department values come from the
// current authorized bootstrap, never from an independently fetched data set.
const halls=[
  ['A1','机加工车间',-57,-31,43,28,10,'#136889'],
  ['A2','焊接车间',0,-31,44,28,12,'#b7501d'],
  ['A3','涂装车间',57,-31,43,28,11,'#28736e'],
  ['B1','装配车间',-40,20,55,26,9,'#396587'],
  ['B2','仓储物流部',38,20,51,26,10,'#9a651b']
].map(([code,name,x,z,w,d,h,accent])=>({code,name,x,z,w,d,h,accent}));
const symbols={
  close:'<path d="m6 6 12 12M6 18 18 6"/>',
  focus:'<circle cx="12" cy="12" r="7"/><circle cx="12" cy="12" r="2"/><path d="M12 2v3m0 14v3M2 12h3m14 0h3"/>',
  enter:'<path d="M3 21h17M6 21V4l11-2v19M12 12h1m4-6h3v15"/>',
  expand:'<path d="M8 4H4v4m12-4h4v4M4 16v4h4m8 0h4v-4"/>',
  reset:'<path d="M3 11a9 9 0 1 1 3 8m-3-8 5-1m-5 1V6"/>',
  labels:'<path d="M20 10c0 6-8 12-8 12S4 16 4 10a8 8 0 1 1 16 0Z"/><circle cx="12" cy="10" r="2.5"/>',
  down:'<path d="M4 12h16"/>', up:'<path d="M4 12h16m-8-8v16"/>',
  left:'<path d="m14 6-6 6 6 6"/>',right:'<path d="m10 6 6 6-6 6"/>'
};
const svg=name=>'<svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" stroke="currentColor" fill="none" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">'+symbols[name]+'</svg>';

  // Only layout the five existing exterior navigation buttons. Coordinates are
  // in CSS pixels, not world space; the same named buttons also remain in the
  // hallway list when the image cannot place a pin without covering another one.
  const pinSteps=[[0,0],[0,-24],[-26,0],[26,0],[-29,-24],[29,-24],[0,-43],[-46,0],[46,0],[-25,-44],[25,-44],[-48,-26],[48,-26],[0,-58],[-46,-46],[46,-46],[-62,-16],[62,-16],[-56,-47],[56,-47],[0,-71],[-24,-67],[24,-67]];
  function separateCampusPins(raw,width,height,old=new Map()){
    const placed=new Map(),boxes=[],pad=4;
    const available=box=>box.l>=pad&&box.r<=width-pad&&box.t>=pad&&box.b<=height-pad;
    const hits=(box,gap)=>boxes.some(other=>box.l<other.r+gap&&box.r>other.l-gap&&box.t<other.b+gap&&box.b>other.t-gap);
    for(const p of [...raw].sort((a,b)=>b.priority-a.priority)){
      const originX=Math.max(p.w/2+pad,Math.min(width-p.w/2-pad,p.x));
      const originY=Math.max(p.h+pad,Math.min(height-pad,p.y));
      const pBox=(dx,dy)=>{
        const x=Math.round(2*(originX+dx))/2,y=Math.round(2*(originY+dy))/2;
        return {x,y,dx,dy,l:x-p.w/2,r:x+p.w/2,t:y-p.h,b:y};
      };
      const prior=old.get(p.id);
      // A nearby pin does not snap home immediately at the smallest possible
      // gap; a modest extra gap makes returning to the anchor stable on drags.
      const sticky=prior&&(prior.dx||prior.dy)&&hits(pBox(0,0),10);
      const candidates=sticky?[[prior.dx,prior.dy],...pinSteps]:pinSteps;
      const fit=candidates.map(([dx,dy])=>pBox(dx,dy)).find(q=>available(q)&&!hits(q,4));
      if(!fit&&!p.priority)continue;
      const q=fit||pBox(0,0); // Retain a selected/focused target on tiny canvases.
      boxes.push(q);placed.set(p.id,{...q,originX,originY});
    }
    return placed;
  }

  const views=[['robot','入口'],['dock','装卸口'],['detail','工位近景'],['arm','机械臂'],['aisle','中央通道'],['line','生产线'],['back','原地回望']];
  // These fixed room models include offline equipment-screen geometry; B2 has none.
  const offlineScreenHalls=new Set(['A1','A2','A3','B1']);
  const periods=[['dawn','晨光'],['day','日间'],['sunset','夕照'],['blue-hour','蓝调']];
  const directions={A1:'机床区',A2:'焊接单元',A3:'喷涂线',B1:'装配线',B2:'货架区'};
  const lineLabel={A1:'机床列',A2:'焊接线',A3:'涂装线',B1:'装配线',B2:'货架区'};
  const orbitHelp=(illustration=false)=>'拖动旋转 · 聚焦画布后滚轮缩放 · 双指缩放 · Enter '+
    (illustration?'进入示意车间':'进入所选车间');
  const indoorHelp=(locked=false)=>(locked?'移动鼠标转向':'拖动转向')+
    ' · 聚焦画面：Q/E 转向，WASD/方向键步行 · 非现场通行指引';
  const iconButton=(key,label,symbol=key,pressed=null)=>`<button type="button" data-scene="${key}" aria-label="${label}" title="${label}"${pressed===null?'':` aria-pressed="${pressed}"`}>${svg(symbol)}</button>`;
  const tabs=(list,key)=>list.map(([code,text])=>`<button type="button" data-${key}="${code}">${text}</button>`).join('');
  // Transient navigation only: a new login/route gets a different state object.
  const rosterReturn=new WeakMap();
  const crewLimit=6; // Match the renderer's simultaneous character budget.
  const badge=slot=>String(slot+1).padStart(2,'0');
  function demoAccess(data){
    return data.capabilities?.factory===true&&!data.user.enterprise&&
      ['admin','viewer'].includes(data.user.role)&&!document.documentElement.dataset.deployment;
  }
  function authorized(data,scope,hall,today){
    // A fixed building type never implies there is a department with that name.
    const name=hall.name;
    if(scope&&name!==scope)return null;
    const employees=data.employees.filter(p=>p.department===name);
    const hazardsAvailable=Array.isArray(data.hazards);
    const hazards=hazardsAvailable?data.hazards.filter(r=>r.department===name):[];
    if(!employees.length&&!hazards.length)return null;
    const snapshot=window.OHMonitoringLedger?.buildSnapshot(data,{department:name,today});
    const pending=snapshot?.status==='ready'?data.actions.filter(row=>window.OHMonitoringLedger.hasRecord(snapshot,'actions','pending',row.id))
      .sort((a,b)=>(a.due_date||'9999').localeCompare(b.due_date||'9999')||a.id-b.id):null;
    const active=employees.filter(p=>p.status==='active');
    const jobs=[...new Set([...active,...hazards].map(p=>p.job))];
    // The 3D renderer receives a count, never names, employee keys or exams.
    // Local imports without an explicit DEMO code get an anonymous ordinal.
    const roster=demoAccess(data)?active.filter(p=>Number.isSafeInteger(p.id)&&p.id>0)
      .sort((a,b)=>a.id-b.id).map((p,slot)=>({
        id:p.id,name:/^DEMO-?\d+$/i.test(p.code)&&p.name?p.name:'员工 '+badge(slot),job:p.job
      })):null;
    const checkRows=snapshot?.status==='ready'?snapshot.panels?.checks?.rows:null;
    const overdue=checkRows?.find(r=>r.bucket==='overdue'),soon=checkRows?.find(r=>r.bucket==='soon');
    const checks=Number.isSafeInteger(overdue?.count)&&overdue.count>=0&&
      Number.isSafeInteger(soon?.count)&&soon.count>=0&&typeof snapshot.through==='string'?
      {overdue:overdue.count,soon:soon.count,through:snapshot.through}:null;
    return {pending,hazards,hazardsAvailable,jobs,active:active.length,roster,checks};
  }
  function mountFactory(host,{data,state,h,icon,today,getToday=()=>today,open,modelRecord=null,modelSelect=false,rememberTask,taskResume=null,groundResume=null,namedYardResume=null,textResume=null,indoorResume=null,checkResume=null,postResume=null,hazardListResume=null,factoryTextAfterScope=false,factoryTextDirect=false,setInspectionMode=()=>{}}){
    if(!document.querySelector('link[href="./factory.css"]')){
      const sheet=document.createElement('link');sheet.rel='stylesheet';sheet.href='./factory.css';document.head.append(sheet);
    }
    const scope=data.user.department||state.department;
    const noScopeModel=!!scope&&!halls.some(room=>room.name===scope)&&
      (data.user.department===scope||Array.isArray(data.employees)&&data.employees.some(person=>person.department===scope)||
       Array.isArray(data.hazards)&&data.hazards.some(record=>record?.department===scope));
    // Optional lesson, never the default workplace/record view. Existing
    // scope and demo role remain the sole gate; the query cannot grant one.
    const staffOptIn=new URLSearchParams(location.search).get('staff-course')==='1'&&demoAccess(data);
    let staffPrompt=null,staffStyle=null;
    const rows=halls.map(item=>authorized(data,scope,item,today));
    const entryKey=Object.freeze({
      A2:['焊接车间','正面右边的 A2-02 敞开卷帘。左边关闭的那扇不能过。'],
      A1:['机加工车间','正面左侧雨棚下，写着「入口」的玻璃人员门。'],
      A3:['涂装车间','南侧外墙左端，雨棚下写着「入口」的人员门。装卸卷帘和另侧安全出口不从这里通过。'],
      B1:['装配车间','停车带对面，装卸卷帘左边写着「入口」的玻璃人员门。'],
      B2:['仓储物流部','西南侧人行带尽头写着「入口」的玻璃人员门，不走装卸卷帘。']
    });
    // A2's public model entrance can be open even when there are no
    // corresponding business records. Optional staff doors keep their own gate.
    const guideRows=halls.filter((item,i)=>Object.hasOwn(entryKey,item.code)&&(!scope||scope===item.name)&&
      (item.code==='A2'||rows[i]));
    const registrationGuideText='来访登记：面向登记亭，遇人先退半步，再从右侧绕到窗口。';
    const groundGuideMarkup=`<details class="fx-ground-guide" hidden>
      <summary data-ground-guide-title>模型路线</summary>
      <ul data-ground-door-list>${guideRows.map(({code})=>`<li data-ground-help="${code}"><strong>${code} ${entryKey[code][0]}</strong><span>${entryKey[code][1]}</span></li>`).join('')}</ul>
      <p data-ground-staff-key hidden>人员门：瞄准门扇按 F，等完全打开再走。</p>
      <p data-ground-route-note></p>
      <p data-ground-inspect-next hidden>进门后，在右栏打开「工位巡查」。</p>
      <p data-guide-registration>${registrationGuideText}</p>
    </details>`;
    const retry=textRetry.get(state);
    // A retry belongs to the explicitly selected public model, not another room in the same scope.
    const retryRoom=retry?.reading?.scope===(scope||'')&&retry.reading.code===state.hallCode&&
      halls.find(room=>room.code===retry.reading.code);
    let selected=retryRoom||halls.find(r=>r.name===scope)||halls.find(r=>r.code===state.hallCode)||halls[1];
    let inside=!!state.indoor,showLabels=true,engine=null,alive=true,period=state.hallLight||'day',preset=views.some(([k])=>k!=='back'&&k===state.hallView&&(!['arm','dock'].includes(k)||selected.code==='A2'))?state.hallView:'robot';
    const sceneLoadingText=()=>inside?'正在载入'+directions[selected.code]+'…':'正在构建厂区模型…';
    const local=q=>host.querySelector(q);
    const mark=(name,val)=>{
      const controls=host.querySelectorAll(`[data-${name}]`);
      controls.forEach(b=>b.setAttribute('aria-pressed',b.getAttribute('data-'+name)===val));
      if(name!=='angle')return;
      const angle=local('.fx-locate-angle'),picked=[...controls].find(b=>b.dataset.angle===val);
      const label=picked&&val!=='back'?picked.textContent.trim():'自由视角';
      if(angle&&angle.textContent!==label)angle.textContent=label;
    };
    // The header returns to the verified source, not the currently shown room.
    const originRecord=modelRecord&&Array.isArray(data.hazards)?data.hazards.find(row=>row?.id===modelRecord.id):null;
    const verifiedOrigin=originRecord&&matchRecordSceneLocation(originRecord,data,scope,document.documentElement.dataset.deployment||'')===modelRecord;
    const originName=verifiedOrigin?h('返回来源档案：'+modelRecord.code+' '+originRecord.name):'';
    host.innerHTML=`<header class="fx-head"><div><h1>三维厂区</h1><span><i>精密制造产业园 · </i>示意模型<small class="fx-screen-note" role="status"></small></span></div>
      ${modelRecord?'<button type="button" data-a="factory-record-back" class="btn"'+
       (originName?' title="'+originName+'" aria-label="'+originName+'"':'')+'>'+svg('left')+
       (originName?'返回来源档案':'返回危害档案')+'</button>':''}
      <button type="button" class="fx-workpoint-shortcut" data-scene="read-w01" hidden>
        查看 <b>W–01</b> 焊接集气罩
      </button>
      <div class="fx-mode-tools">
        <button type="button" class="fx-text-switch" data-scene="read-inspection-text" aria-controls="fx-inspection-text" hidden>文字巡查</button>
        <div class="fx-period" role="group" aria-label="模拟日照">${tabs(periods,'period')}</div>
      </div></header>
      <div class="fx-layout"><div class="fx-stage" aria-busy="true">
        <canvas tabindex="0" role="group" aria-label="三维厂区鸟瞰" aria-describedby="fx-navigation-help"></canvas>
        <div class="fx-loading">
          <span role="status">${sceneLoadingText()}</span>
          <button type="button" data-scene="text-inspection" aria-controls="fx-inspection-text">改用文字巡查</button>
        </div>
        <div class="fx-mouse-look" hidden>
        <button type="button" data-scene="mouse-look" aria-pressed="false" aria-describedby="fx-mouse-feedback">鼠标视角</button>
        <small id="fx-mouse-feedback" role="status"></small></div>
        <span class="fx-aim" aria-hidden="true" hidden></span><div class="fx-tags">${halls.map(({code,name})=>`<button type="button" data-pin="${code}" aria-label="${code} ${name}" title="${code} ${name}"><b>${code}</b><span>${name}</span></button>`).join('')}</div>
        <button type="button" class="fx-ground-toggle" data-scene="ground" aria-pressed="false" disabled>地面巡查</button>
        <span class="fx-ground-heading" title="示意模型的方向，不是现场导航" hidden>模型朝向 <strong></strong></span>
        <div class="fx-tools">${iconButton('expand','沉浸显示','expand',false)}${iconButton('reset','重置视角')}${iconButton('labels','切换厂房标注')}<button type="button" data-scene="perspective" class="fx-perspective" aria-keyshortcuts="V" aria-label="第三人称" aria-describedby="fx-perspective-note" title="切换第一／第三人称（V）" aria-pressed="false" hidden><span>第三人称</span><small class="fx-camera-protect" aria-hidden="true">镜头避障</small></button><span id="fx-perspective-note" hidden>镜头贴近模型时会临时收回，离开后自动恢复。</span>${iconButton('up','放大')}${iconButton('down','缩小')}</div>
        <div class="fx-locate"><button type="button" data-scene="outside" aria-label="返回厂区鸟瞰">${svg('left')}返回<i>鸟瞰</i></button><div class="fx-locate-context"><b class="fx-locate-code" aria-hidden="true"></b><span></span><small class="fx-locate-angle" title="当前三维观察视角">自由视角</small></div></div>
        <div class="fx-access" role="group" aria-label="切换和进入车间">${iconButton('previous','上一车间','left')}<span aria-live="polite"></span>${iconButton('next','下一车间','right')}</div>
        <div class="fx-views" role="group" aria-label="车间视角">${tabs(views,'angle')}</div>
        <div class="fx-step">${iconButton('forward','沿通道向前','left')}${iconButton('backward','沿通道向后','right')}</div>
        <div class="fx-crew-card" aria-live="polite" hidden></div>
        <section class="fx-failure" id="fx-inspection-text" aria-labelledby="fx-inspection-text-title" hidden>
          <div class="fx-text-bar"><div class="fx-text-context">
            <span role="status">三维画面不可用，已切换为文字巡查。</span>
            <p id="fx-inspection-text-note">巡查示意不代表实测结果。设备安全提示不计入职业危害统计。</p>
          </div><button type="button" data-a="refresh">重试三维</button></div>
          <h2 id="fx-inspection-text-title" tabindex="-1" aria-describedby="fx-inspection-text-note"></h2><div class="fx-text-points"></div>
        </section>
      </div>
      <aside class="fx-inspector"><div class="fx-hazard-dock"></div><div class="fx-picker" role="group" aria-label="选择车间">${halls.map(({name,code},i)=>`<button type="button" data-hall="${code}"><b>${code}</b><span>${name}</span>${rows[i]?.pending?.length?`<em>${rows[i].pending.length} 待办</em>`:''}${svg('right')}</button>`).join('')}</div>
        ${groundGuideMarkup}<section class="fx-info" aria-live="polite"></section></aside></div>
      <footer class="fx-foot"><span id="fx-navigation-help" role="status"></span><small class="fx-visitor-route" hidden>${registrationGuideText}</small><button type="button" data-scene="align" class="fx-align" title="原地对齐通道（R）" aria-label="原地对齐通道" hidden>对齐通道<small aria-hidden="true"></small></button><button type="button" class="fx-align" data-scene="ppe-cupboard" aria-describedby="fx-ppe-sim" hidden><span>打开样品柜</span><small id="fx-ppe-sim">教学示意</small></button><button type="button" data-scene="pause" hidden></button></footer>`;
    const canvas=local('canvas'),stage=local('.fx-stage'),info=local('.fx-info');
    // The visible heading follows the active reader. The application
    // separately verifies ownership before updating the browser tab title.
    function syncInspectionMode(mode){
      if(!alive||!host.isConnected)return;
      const heading=local('.fx-head h1'),label=mode==='text'?'文字巡查':'三维厂区';
      if(heading&&heading.textContent!==label)heading.textContent=label;
      setInspectionMode(mode);
    }
    const w01Shortcut=local('[data-scene=read-w01]');
    function canReadW01(){
      return alive&&host.isConnected&&!modelRecord&&selected.code==='A2'&&!!rows[halls.indexOf(selected)]&&
        data.capabilities?.factory===true&&(!scope||scope===selected.name)&&
        (!!stage.dataset.error||inside&&!stage.hasAttribute('aria-busy')&&canvas.dataset.ready==='A2');
    }
    function syncW01Shortcut(){
      w01Shortcut.hidden=!canReadW01();
    }
    const cameraTools=stage.querySelectorAll('.fx-tools :is([data-scene=reset],[data-scene=up],[data-scene=down])');
    const cameraToolsReady=()=>!!engine&&!stage.dataset.error&&!stage.hasAttribute('aria-busy');
    function syncCameraTools(){
      cameraTools.forEach(button=>{button.disabled=!cameraToolsReady();});
    }
    function setSceneBusy(busy){
      if(busy)stage.setAttribute('aria-busy','true');else stage.removeAttribute('aria-busy');
      syncCameraTools();
      syncW01Shortcut();
    }
    syncCameraTools();
    const screenNote=local('.fx-screen-note');
    function syncScreenNote(){
      const visible=inside&&!stage.dataset.error&&canvas.dataset.ready===selected.code&&offlineScreenHalls.has(selected.code);
      const next=visible?' · 设备屏仅为离线示意':'';
      if(screenNote.textContent!==next)screenNote.textContent=next;
    }
    const loading=local('.fx-loading'),loadingText=loading.querySelector('[role=status]');
    const loadingHelp=local('[data-scene=text-inspection]'),textSwitch=local('[data-scene=read-inspection-text]');
    // Offer text reading from the first loading frame.  A scene load may
    // take the whole frame to assemble; do not wait on a timer tied to it.
    function stopLoadingHelp(){loadingHelp.hidden=true;}
    function showLoadingHelp(){
      loadingHelp.hidden=!(alive&&host.isConnected&&!stage.dataset.error&&stage.hasAttribute('aria-busy'));
    }
    const picker=local('.fx-picker'),access=local('.fx-access'),pause=local('[data-scene=pause]');
    const pauseFoot=pause.parentElement,pauseHead=local('.fx-mode-tools');
    const compactPause=matchMedia('(min-width:761px) and (max-width:820px), (min-width:821px) and (max-width:1000px) and (max-height:700px)');
    const textHeading=local('#fx-inspection-text-title');
    let textRoomOrigin=null;
    const crewCard=local('.fx-crew-card'),align=local('[data-scene=align]');
    const groundToggle=local('[data-scene=ground]'),groundGuide=local('.fx-ground-guide'),visitorRoute=local('.fx-visitor-route');
    const groundStaffKey=groundGuide.querySelector('[data-ground-staff-key]');
    const groundHeading=local('.fx-ground-heading');
    const mouseGroup=local('.fx-mouse-look'),mouseButton=local('[data-scene=mouse-look]'),mouseFeedback=local('#fx-mouse-feedback');
    const aimDot=local('.fx-aim');
    const fineMouse=matchMedia('(any-hover:hover) and (any-pointer:fine)');
    let mousePhase='off',mouseNote='',mouseTimer=0,mouseRequest=0,recentUnlock=0,escapeHeld=false;
    let groundPending=false,groundFrame=0,groundReturnHall=null;
    let guideDoorAvailable=code=>code==='A2';
    const groundActive=()=>engine?.outdoorWalking===true;
    const pcKeys=' · Shift＋W 向前跑 / 空格小跳 / 按住 C 蹲下';
    const pcHint=()=>engine?.locomotion?pcKeys:'';
    const touchWalk='拖动画面转向 · 点 ↑/↓ 前后走';
    const touchIndoor=touchWalk+' · 非现场通行指引';
    const idleIndoorHelp=new Set([touchIndoor,indoorHelp(),indoorHelp(true),indoorHelp()+pcKeys,indoorHelp(true)+pcKeys]);
    const indoorUsage=(locked=mousePhase==='on')=>fineMouse.matches?indoorHelp(locked)+pcHint():touchIndoor;
    function syncStaffDoorKey(){
      const next=fineMouse.matches?'人员门：瞄准门扇按 F，等完全打开再走。':
        '人员门：对准门扇后点画面里的开门按钮，等完全打开再走。';
      if(groundStaffKey.textContent!==next)groundStaffKey.textContent=next;
    }
    function syncIndoorHelp(){
      if(!inside||stage.dataset.error||stage.hasAttribute('aria-busy'))return;
      const help=local('.fx-foot > span');
      // Only switch the previous default. Door, blocked-route and restore
      // feedback still describe the last real outcome, not the pointer mode.
      const next=indoorUsage();
      if(help.textContent!==next&&idleIndoorHelp.has(help.textContent))help.textContent=next;
    }
    const stepHelp='这一步没走动。可先在原地转向。';
    const stepPostureHelp={
      'blocked-low':'刚才还没站稳。结束蹲姿并站稳后，再点前进或后退。',
      'blocked-air':'刚才还未落地。落地站稳后，再点前进或后退。'
    };
    const dockApronHelp='装卸口观察位：先走回门内，再从 A2-02 卷帘中央走到室外；也可返回鸟瞰。';
    function clearStepHelp(){
      const note=local('.fx-foot > span');
      if(note.textContent===stepHelp||Object.values(stepPostureHelp).includes(note.textContent))note.textContent=indoorUsage();
    }
    const indoorStoppedCopy={
      edge:'已到模型可走范围的边缘。可以转身，沿原路返回。',
      obstacle:'当前方向走不通。试着转向，沿车间通道绕行。'
    };
    let indoorStopMessage='';
    const groundStoppedCopy='这几步没能前进。试着转向，沿原通道绕行。';
    let shownGroundHelp='',a2PortalFeedback='',staffPortalFeedback='',portalPostureCopy='';
    function syncGroundHelp(initial=false){
      if(inside||!groundActive()||stage.dataset.error)return;
      const help=local('.fx-foot > span');
      if(!initial&&help.textContent!==shownGroundHelp)return; // Keep a genuine doorway message.
      const turning=mousePhase==='on'?'移动鼠标或 Q/E 转向':'Q/E 或拖动转向';
      const exit=mousePhase==='on'?'':mousePhase==='pending'?' · Esc 取消启用':' · Esc 返回鸟瞰';
      const next=fineMouse.matches?'地面巡查 · W A S D／方向键步行，'+turning+pcHint()+exit:
        '地面巡查 · '+touchWalk+' · 点「返回鸟瞰」退出';
      if(help.textContent!==next)help.textContent=next;
      shownGroundHelp=next;
    }
    function syncPortalPostureHint(reason){
      if(!alive||stage.dataset.error||stage.hasAttribute('aria-busy'))return;
      const help=local('.fx-foot > span'),previous=portalPostureCopy;
      const owns=!!previous&&help.textContent===previous;
      portalPostureCopy='';
      if(!reason){
        if(owns){
          if(inside)help.textContent=indoorUsage();
          else syncGroundHelp(true);
        }
        return;
      }
      const ordinary=inside?indoorUsage():shownGroundHelp;
      if(!acceptsSceneInput()||(!inside&&!groundActive())||
         (!owns&&(!ordinary||help.textContent!==ordinary)))return;
      portalPostureCopy=reason==='air'?'先落地，再通过。':'先站直，再通过。';
      if(help.textContent!==portalPostureCopy)help.textContent=portalPostureCopy;
    }
    function acceptsSceneInput(verifiedPortalDirection=false){
      return alive&&host.isConnected&&!stage.dataset.error&&(verifiedPortalDirection||!stage.hasAttribute('aria-busy'))&&!document.hidden&&
        !document.querySelector('dialog[open]')&&!inspection.hasPanel;
    }
    function canMouseLook(){
      return fineMouse.matches&&!!engine&&(inside||groundActive())&&acceptsSceneInput();
    }
    function syncAim(){
      // The shoulder camera and the walking eye are different origins. Only
      // the locked eye view gets a center marker aligned with the aim ray.
      aimDot.hidden=mousePhase!=='on'||document.pointerLockElement!==canvas||
        engine?.thirdPerson===true||!canMouseLook();
    }
    function syncMouseButton(){
      syncAim();
      const ready=canMouseLook(),active=mousePhase==='on';
      mouseGroup.hidden=!ready&&mousePhase==='off';
      mouseButton.disabled=!ready||mousePhase==='pending';
      mouseButton.setAttribute('aria-pressed',String(active));
      mouseButton.title=active?'退出鼠标视角（Esc）':'点击启用，不按住鼠标就能转头';
      mouseButton.textContent=active?'退出鼠标视角':'鼠标视角 · 点击启用';
      const message=active?(groundActive()?'已锁定 · Esc 先释放；再按 Esc 返回鸟瞰':'已锁定 · Esc 释放'):
        mousePhase==='pending'?'正在启用…':mouseNote;
      if(mouseFeedback.textContent!==message)mouseFeedback.textContent=message;
      syncIndoorHelp();syncGroundHelp();
      syncPpeCupboard(engine?.ppeCupboard);
    }
    function releaseMouseLook(note=''){
      // Keyboard walking and pointer drags also exist without pointer lock.
      engine?.clearInputs();
      if(mousePhase==='off'&&document.pointerLockElement!==canvas)return;
      mouseRequest++;clearTimeout(mouseTimer);mouseTimer=0;
      mouseNote=note;mousePhase='off';
      if(document.pointerLockElement===canvas)document.exitPointerLock?.();
      syncMouseButton();
    }
    function enterMouseLook(){
      if(mousePhase==='on'){releaseMouseLook();return;}
      if(mousePhase==='pending'||!canMouseLook())return;
      mouseNote='';recentUnlock=0;
      const fallback='无法启用，仍可按住拖动。';
      if(typeof canvas.requestPointerLock!=='function'||document.pointerLockElement){
        mouseNote=fallback;syncMouseButton();return;
      }
      // Begin with no stale input from before this explicit request.
      engine?.clearInputs();
      canvas.focus({preventScroll:true});
      mousePhase='pending';syncMouseButton();
      const request=++mouseRequest;
      const failed=()=>{if(request===mouseRequest&&mousePhase==='pending')releaseMouseLook(fallback);};
      mouseTimer=setTimeout(failed,1800);
      try{canvas.requestPointerLock()?.catch?.(failed);}
      catch{failed();}
    }
    const ppeButton=local('[data-scene=ppe-cupboard]');
    // A real personnel-door transfer prepares the destination scene before
    // the UI commits inside/selected. Authorize this illustrative prop by
    // that destination's scoped row; require the fully committed UI to use it.
    const ppeMount=code=>code==='B1'&&alive&&host.isConnected&&demoAccess(data)&&
      !!rows[halls.findIndex(hall=>hall.code===code)];
    const ppeContext=code=>ppeMount(code)&&inside&&selected.code===code&&
      !stage.dataset.error&&!stage.hasAttribute('aria-busy')&&
      !groundPending&&canvas.dataset.ready===code&&
      !document.querySelector('dialog[open]')&&!inspection.hasPanel&&mousePhase!=='on';
    const ppeAllowed=code=>!document.hidden&&ppeContext(code);
    function syncPpeCupboard(state){
      // A hidden tab cannot operate the cupboard, but need not displace its keyboard focus.
      if(document.hidden&&document.activeElement===ppeButton&&!ppeButton.hidden&&ppeContext('B1'))return;
      const available=!!state&&ppeAllowed('B1');
      if(!available&&document.activeElement===ppeButton&&!stage.dataset.error&&
        !document.querySelector('dialog[open]')&&!inspection.hasPanel)canvas.focus({preventScroll:true});
      if(ppeButton.hidden===available)ppeButton.hidden=!available;
      if(!available)return;
      const text=({closed:'打开样品柜',open:'关闭样品柜',opening:'正在打开样品柜',closing:'正在关闭样品柜'})[state];
      const busy=state==='opening'||state==='closing';
      if(ppeButton.firstElementChild.textContent!==text)ppeButton.firstElementChild.textContent=text;
      ppeButton.setAttribute('aria-disabled',String(busy));
    }
    const perspective=local('[data-scene=perspective]');
    function syncWalkCamera(){
      perspective.hidden=!(inside||groundActive())||!!stage.dataset.error;
      perspective.disabled=!engine||groundPending||stage.hasAttribute('aria-busy');
      perspective.setAttribute('aria-pressed',String(engine?.thirdPerson===true));
      syncAim();
    }
    function syncVisitorRoute(){
      const visible=!inside&&!stage.dataset.error&&!stage.hasAttribute('aria-busy')&&engine?.atRegistrationApproach===true;
      if(visible===visitorRoute.hidden)visitorRoute.hidden=!visible;
    }
    function placeLedgerOrigin(){
      const note=info.querySelector('#fx-ledger-origin'),first=info.querySelector(':scope > .fx-ledger-hazard');
      const facts=info.querySelector(':scope > .fx-facts');
      if(!note||!facts?.querySelector('[data-jump=hazards]'))return;
      // Keep the same description with its count in the overview only,
      // including a readable ledger that currently contains zero rows.
      if(!inside&&!stage.dataset.error&&stage.dataset.ground==='orbit'){
        if(facts.nextElementSibling!==note)facts.after(note);
      }else{
        const anchor=first||info.querySelector(':scope > .fx-subhead');
        if(anchor&&anchor.previousElementSibling!==note)anchor.before(note);
      }
    }
    function syncOutdoorGround(keepGroundStopped=false){
      stage.dataset.light=period;
      syncWalkCamera();
      syncPpeCupboard(engine?.ppeCupboard);
      const enabled=groundActive();
      stage.dataset.ground=enabled?'walk':'orbit';
      placeLedgerOrigin();
      const viewName=inside?selected.name+'三维巡查':enabled?'三维厂区地面巡查':'三维厂区鸟瞰';
      if(canvas.getAttribute('aria-label')!==viewName)canvas.setAttribute('aria-label',viewName);
      groundHeading.hidden=!enabled||inside||!!stage.dataset.error||!groundHeading.querySelector('strong').textContent;
      syncVisitorRoute();
      if(groundGuide){
        const visible=enabled&&!inside&&!stage.dataset.error;
        groundGuide.hidden=!visible;
        if(visible){
          // Report the selected hall's model route, not another hall that
          // happens to have an authorized ledger in the same view.
          const {code,name}=selected,restricted=!!scope&&scope!==name;
          const canWalkIn=!restricted&&guideRows.some(row=>row.code===code)&&guideDoorAvailable(code);
          groundGuide.querySelector('[data-ground-guide-title]').textContent=restricted?code+' 不在当前查看范围':
            canWalkIn?(code==='A2'?'A2 模型路线：从 A2-02 步入':code+' 模型路线：从人员门进入'):
            code+' 不支持从地面直接进入';
          for(const item of groundGuide.querySelectorAll('[data-ground-help]'))
            item.hidden=!canWalkIn||item.dataset.groundHelp!==code;
          groundGuide.querySelector('[data-ground-door-list]').hidden=!canWalkIn;
          groundStaffKey.hidden=!canWalkIn||code==='A2';syncStaffDoorKey();
          groundGuide.querySelector('[data-ground-inspect-next]').hidden=!canWalkIn;
          groundGuide.querySelector('[data-ground-route-note]').textContent=restricted?
            '仅可查看厂房模型示意；当前范围不开放这个车间的地面入口或业务档案。':
            canWalkIn?'这是模型可走路线。不代表现场可以通行，也不代表存在对应档案。':
            '这是模型路线限制。可先返回鸟瞰，再进入所选车间的示意模型。';
        }
      }
      groundToggle.hidden=inside||!!stage.dataset.error;
      groundToggle.disabled=groundPending||!engine||stage.hasAttribute('aria-busy');
      groundToggle.setAttribute('aria-pressed',String(enabled));
      groundToggle.textContent=groundPending?'正在准备…':enabled?'返回鸟瞰':'地面巡查';
      const entry=local('[data-scene=enter]');if(entry)entry.hidden=enabled;
      if(!inside&&!stage.dataset.error){
        if(enabled){
          if(!keepGroundStopped||local('.fx-foot > span').textContent!==groundStoppedCopy)syncGroundHelp(true);
        }else{
          const help=local('#fx-navigation-help');
          const next=stage.hasAttribute('aria-busy')?
            '画面就绪后可进入'+(noScopeModel?'示意':'')+'车间。':orbitHelp(noScopeModel);
          if(help.textContent!==next)help.textContent=next;
        }
      }
      syncMouseButton();
    }
    function toggleOutdoorGround(){
      if(inside||!engine||stage.dataset.error||stage.hasAttribute('aria-busy')||groundPending)return;
      if(groundActive()){
        const target=groundReturnHall===selected?groundReturnHall:null;groundReturnHall=null;
        releaseMouseLook();engine.setOutdoorWalk(false,target);syncOutdoorGround();groundToggle.focus({preventScroll:true});return;
      }
      groundPending=true;syncOutdoorGround();
      groundFrame=requestAnimationFrame(()=>{
        groundFrame=requestAnimationFrame(()=>{
          groundFrame=0;groundPending=false;
          if(!alive||!host.isConnected)return;
          if(!engine||inside||stage.dataset.error||stage.hasAttribute('aria-busy')||document.hidden){
            syncOutdoorGround();return;
          }
          let entered=false;
          try{entered=engine.setOutdoorWalk(true);}
          catch(error){console.warn('地面巡查暂不可用',error);}
          syncOutdoorGround();
          if(entered)canvas.focus({preventScroll:true});
          else{local('.fx-foot span').textContent='地面巡查暂不可用，可以继续使用厂区鸟瞰。';groundToggle.focus({preventScroll:true});}
        });
      });
    }
    function cancelGroundPrepare(){
      if(groundFrame)cancelAnimationFrame(groundFrame);
      groundFrame=0;groundPending=false;
    }
    function interruptGroundPrepare(){
      if(!groundPending)return;
      cancelGroundPrepare();
      syncOutdoorGround();
    }
    const crewList=()=>rows[halls.indexOf(selected)]?.roster;
    let crewOffset=0,focusOnReady=null,crewOrigin=null,taskEyeReturn=null;
    let returningEye=false,inspectionEye=null,inspectionThirdPerson=false,inspectionAngle=null,roomRevision=0;
    textRetry.delete(state);
    // An explicit text choice belongs to this one return from the room's task.
    if(!textResume&&taskResume?.inside===inside&&taskResume.code===selected.code&&taskResume.text?.chosen===true&&rows[halls.indexOf(selected)])
      textResume={code:selected.code,...taskResume.text};
    let retryReading=retry?.reading??textResume??null,retryPoint=retry?.point??null;
    // An explicit A2 bookmark can outlive a failed initial mesh load. Keep
    // its requested angle only when text still shows the original landing
    // note; do not resurrect it after switching or closing text points.
    const retryBookmark=retry&&!retry.anchor?.eye&&inside&&selected.code==='A2'&&
      ['arm','dock'].includes(preset)&&location.hash==='#factory/A2/'+preset?preset:null;
    const landingPoint=retryBookmark&&hazardsInScene(selected.code)[0];
    const keepRetryBookmark=retryBookmark&&rows[halls.indexOf(selected)]&&(!scope||scope===selected.name)&&
      retry.reading?.code===selected.code&&retry.reading.open.size===1&&retry.reading.open.has(landingPoint?.key)&&
      (!retry.anchor||(retry.anchor.key===landingPoint?.key&&
        matchSceneHazard(landingPoint,selected,currentHazards(true))?.id===retry.anchor.id));
    if(retryBookmark&&!keepRetryBookmark)state.hallView=preset='robot';
    let fallbackPoint=null,fallbackReadingPoint=null,fallbackPublicEye=null;
    let returnPoint=inspectionReturn.get(state)??retry?.anchor,recordPoint=modelSelect&&!returnPoint?modelRecord:null;
    let chosenTextThisMount=false;
    inspectionReturn.delete(state);
    function currentHazards(allowTextBeforeMount=false){
      if(!alive||!host.isConnected||(!inside&&!stage.dataset.error&&!allowTextBeforeMount)||!rows[halls.indexOf(selected)]||!data.capabilities?.factory||
        (data.user.department||state.department||selected.name)!==selected.name)return [];
      return Array.isArray(data.hazards)?data.hazards.filter(row=>row.department===selected.name):[];
    }
    function readingLedgerSource(point=null){
      // The normal ledger owns scope, navigation and records. Only restore
      // this room's public reading state after an explicit visit to its ledger.
      if(!alive||!host.isConnected||!stage.dataset.error||!rows[halls.indexOf(selected)])return null;
      const open=new Set([...local('.fx-text-points').querySelectorAll('details[open]')].map(item=>item.dataset.textPoint));
      return {code:selected.code,inside,view:preset,period,text:{open,point,scroll:stage.scrollTop,chosen:chosenTextThisMount}};
    }
    function associationFor(point){
      return sceneHazardAssociation(point,selected,Array.isArray(data.hazards)?currentHazards():null,
        data.user.department||state.department||'');
    }
    function routeUnlinkedHazard(point,button,walking=false,trigger){
      const textMode=!!stage.dataset.error;
      if(!alive||!host.isConnected||!host.contains(button)||!hazardsInScene(selected.code).includes(point)||
         (textMode?!button.closest('.fx-text-points'):!inside||stage.hasAttribute('aria-busy')||
          canvas.dataset.ready!==selected.code||!button.closest('.fx-hazard-card'))||
         !associationFor(point).canOpenLedger)return false;
      const source=textMode?readingLedgerSource(point.key):{code:selected.code,inside,view:preset,period,
        eye:engine?.captureEye(selected.code)??null,angle:engine?.selectedAngle??null,thirdPerson:engine?.thirdPerson===true};
      if(!source)return false;
      const workroom=!textMode&&selected.code==='B2'&&point.key==='fork-noise'&&!!trigger&&
        trigger===local('.fx-info .fx-inspection[open] [data-inspect="fork-noise"]');
      open(selected.name,'hazards',null,{...source,hazardList:{point:point.key,walking,priorScope:scope||'',workroom}});
      return true;
    }
    function restoreUnlinkedReturn(){
      const anchor=hazardListResume;hazardListResume=null;
      if(!anchor||!alive||!host.isConnected||anchor.code!==selected.code||!inside||
         stage.dataset.error||stage.hasAttribute('aria-busy')||canvas.dataset.ready!==selected.code)return;
      if(document.activeElement!==host&&document.activeElement!==document.body&&document.activeElement!==canvas)return;
      const point=hazardsInScene(selected.code).find(p=>p.key===anchor.point);
      if(!point)return;
      const workroom=anchor.workroom&&selected.code==='B2'&&point.key==='fork-noise'&&associationFor(point).canOpenLedger?
        local('.fx-info .fx-inspection [data-inspect="fork-noise"]'):null;
      if(workroom)workroom.closest('details').open=true;
      returningEye=true;
      try{inspect(point.key,workroom||local('.fx-hazard-index'),anchor.walking);}
      finally{returningEye=false;}
      inspection.focusAction(local('.fx-hazard-card .fx-hazard-register'));
    }
    function postRoster(point){
      return sceneRosterScope(point,selected,currentHazards(),data.employees);
    }
    function routePostRoster(point,button,walking=false,trigger){
      const fallback=!!stage.dataset.error;
      if(!alive||!host.isConnected||!host.contains(button)||!hazardsInScene(selected.code).includes(point)||
         (fallback?!button.closest('.fx-text-points'):!inside||stage.hasAttribute('aria-busy')||
          canvas.dataset.ready!==selected.code||!button.closest('.fx-hazard-card')))return false;
      const scopeForPost=postRoster(point);
      if(scopeForPost?.status!=='ready'||!scopeForPost.count)return false;
      const origin=fallback?readingLedgerSource(point.key):{code:selected.code,inside,view:preset,period,
        eye:engine?.captureEye(selected.code)??null,angle:engine?.selectedAngle??null,thirdPerson:engine?.thirdPerson===true};
      const workroom=!fallback&&!!trigger&&
        trigger===local(`.fx-info .fx-inspection[open] [data-inspect="${point.key}"]`);
      open(scopeForPost.department,'employees',{status:'active',job:scopeForPost.job},
        {...origin,post:{point:point.key,hazardId:scopeForPost.hazardId,job:scopeForPost.job,
          walking,priorScope:scope||'',workroom,manuallyPaused:!fallback&&engine?.manuallyPaused===true}});
      return true;
    }
    function restorePostReturn(textMode=false){
      const anchor=postResume;postResume=null;
      if(!anchor||!alive||!host.isConnected||anchor.code!==selected.code||
         textMode!==!!stage.dataset.error||(!textMode&&(!inside||stage.hasAttribute('aria-busy')||
          canvas.dataset.ready!==selected.code)))return;
      if(document.activeElement!==host&&document.activeElement!==document.body&&document.activeElement!==canvas)return;
      const point=hazardsInScene(selected.code).find(p=>p.key===anchor.point);
      const scoped=postRoster(point);
      if(scoped?.status!=='ready'||scoped.hazardId!==anchor.hazardId||scoped.job!==anchor.job){
        local('.fx-foot span').textContent='记录关联已变化，未恢复工位名单入口。';return;
      }
      if(textMode){
        const item=[...local('.fx-text-points').children].find(el=>el.dataset.textPoint===anchor.point);
        if(!item)return;
        item.open=true;
        (item.querySelector('[data-scene-roster]')||item.querySelector('summary'))?.focus({preventScroll:true});
      }else{
        // Restore only the explicit pause from this exact roster detour.
        if(anchor.manuallyPaused===true&&!pauseChangedThisMount&&anchor.priorScope===(scope||'')){
          engine.freeze(true);syncPause();
        }
        // The checked camera was restored just before this callback. Opening the card must not turn it again.
        const workroom=anchor.workroom?local(`.fx-info .fx-inspection [data-inspect="${point.key}"]`):null;
        if(workroom)workroom.closest('details').open=true;
        returningEye=true;
        try{inspect(point.key,workroom||local('.fx-hazard-index'),anchor.walking);}
        finally{returningEye=false;}
        const button=local('.fx-hazard-card [data-scene-roster]');
        inspection.focusAction(button);
        // Keep the restored control and its focus ring inside this card on compact screens.
        const reading=button?.closest('.fx-hazard-reading');
        if(reading&&reading.scrollHeight>reading.clientHeight){
          const action=button.getBoundingClientRect();
          const focusMargin=6; // 3px outline + 2px offset, plus rounding.
          const top=reading.getBoundingClientRect().top+reading.clientTop+focusMargin;
          const bottom=top+reading.clientHeight-2*focusMargin;
          if(action.top<top)reading.scrollTop-=Math.ceil(top-action.top);
          else if(action.bottom>bottom)reading.scrollTop+=Math.ceil(action.bottom-bottom);
        }
      }
    }
    function routeHazard(id,button,point,walking=false,trigger,observedEye=null){
      // Back from an explicit record visit restores the original drawer
      // instead of pushing the same record onto a new navigation trail.
      if(modelRecord?.code===selected.code&&modelRecord?.key===point.key&&modelRecord.id===id){
        button.dataset.a='factory-record-back';return;
      }
      // Delegate to the normal viewer; never load another copy of the ledger.
      Object.assign(button.dataset,{a:'record',kind:'hazards',id:String(id)});
      const manuallyPaused=!stage.dataset.error&&engine?.manuallyPaused===true;
      const origin=trigger?.dataset.point===point.key?'marker':
        trigger===w01Shortcut?'w01':
        trigger?.dataset.inspect===point.key&&trigger.closest('.fx-info')?'workroom':
        trigger?.dataset.walkStart&&trigger.closest('.fx-info')?'walk':'index';
      const fromText=!!stage.dataset.error&&!!button.closest('.fx-text-points');
      const chosenText=chosenTextThisMount&&fromText;
      const reading=fromText&&typeof WeakRef==='function'?readingLedgerSource(point.key)?.text:null;
      // Bind UI state to this one existing record trip and snapshot by identity;
      // do not retain another copy of the data or turn this into a preference.
      const textRead=reading?.open.has(point.key)?
        {open:reading.open,scroll:reading.scroll,scope:scope||'',owner:new WeakRef(data)}:null;
      chosenTextThisMount=false;
      // Keep the old pre-card eye, but honor a later perspective choice made
      // while this same authorized card and its renderer are still active.
      const liveCard=!stage.dataset.error&&inside&&engine&&!stage.hasAttribute('aria-busy')&&
        canvas.dataset.ready===selected.code&&inspection.selectedPoint===point&&button.closest('.fx-hazard-card');
      // Keep a named orientation only if restoreEye still verifies the saved pose.
      const namedDetail=liveCard&&((selected.code==='B1'&&point.key==='assembly-tool')||
        (selected.code==='A1'&&point.key==='coolant'))&&
        inspectionAngle==='detail'&&engine.selectedAngle==='detail'&&!inspectionThirdPerson&&!engine.thirdPerson;
      const exactW01Arm=liveCard&&selected.code==='A2'&&point.key==='fume-hood'&&id===3&&
        trigger===w01Shortcut&&inspectionAngle==='arm'&&engine.selectedAngle==='arm'&&!inspectionThirdPerson&&!engine.thirdPerson;
      const angle=!stage.dataset.error&&((selected.code==='A2'&&inspectionAngle==='dock')||exactW01Arm||
        (selected.code==='B2'&&inspectionAngle==='detail')||namedDetail)?inspectionAngle:null;
      const thirdPerson=liveCard?engine.thirdPerson===true:inspectionThirdPerson;
      const reviewedObservation=(selected.code==='A2'&&point.key==='fume-hood')||
        (selected.code==='B1'&&point.key==='assembly-tool'&&id===7&&demoAccess(data));
      const observation=liveCard&&reviewedObservation&&observedEye&&typeof WeakRef==='function'
        ?{eye:observedEye,scope:scope||'',owner:new WeakRef(data)}:null;
      inspectionReturn.set(state,{code:selected.code,key:point.key,id,walking,eye:inspectionEye,angle,thirdPerson,origin,chosenText,manuallyPaused,textRead,observation});
    }
    function authorizedReturnPoint(anchor){
      if(!inside||anchor.code!==selected.code)return null;
      const point=hazardsInScene(anchor.code).find(p=>p.key===anchor.key);
      return matchSceneHazard(point,selected,currentHazards())?.id===anchor.id?point:null;
    }
    const inspection=makeHazardOverlay({
      stage,dock:local('.fx-hazard-dock'),escapeName:h,onPanelChange(){
        // Match the control to the input gate even when a paused scene does not draw.
        if(engine)syncMouseButton();
      },onPointChange(point){
        // One reading selection for the model and companion list. Focus can move to the card without losing context.
        for(const row of info.querySelectorAll('.fx-inspection [data-inspect]')){
          if(point?.key===row.dataset.inspect)row.setAttribute('aria-current','true');
          else row.removeAttribute('aria-current');
        }
      },beforeShow(){
        releaseMouseLook();clearCrew();inspectionEye=engine?.captureEye(selected.code)||null;
        inspectionThirdPerson=engine?.thirdPerson===true;
        inspectionAngle=engine?.selectedAngle??null;
      },
      lookAt(key,code,trackGuide=false,visibleA3PostRead=false){
        // The post is already on screen at the selected A3 close view; reading it is not a new walk.
        if(visibleA3PostRead&&inspectionAngle==='detail'&&!inspectionThirdPerson&&engine?.selectedAngle==='detail')return null;
        const moved=!returningEye&&engine?.focusHazard?.(key,code,trackGuide);
        if(moved)mark('angle',null);
        return moved;
      },
      a1LevInspectionContext(point,turn=false){
        if(!alive||!inside||selected.code!=='A1'||!host.isConnected||!demoAccess(data)||
           stage.dataset.error||stage.hasAttribute('aria-busy')||canvas.dataset.ready!=='A1')return null;
        const row=matchSceneHazard(point,selected,currentHazards());
        if(point.key!=='coolant'||row?.id!==2||row.job!=='数控车工')return null;
        const result=engine?.inspectA1LevFromHere?.(turn)??'unavailable';
        if(result==='turned')mark('angle',null);
        return result;
      },
      b1InspectionContext(key,turn=false){
        if(!alive||!inside||selected.code!=='B1'||!host.isConnected||
           stage.dataset.error||stage.hasAttribute('aria-busy')||canvas.dataset.ready!=='B1')
          return {state:'unavailable',nearEntry:false};
        const eye=engine?.captureEye?.('B1');
        const nearEntry=!!eye&&eye[0]<-20.1&&eye[2]>8.7;
        const result=engine?.inspectB1FromHere?.(key,turn,turn&&demoAccess(data))??'unavailable';
        const observation=typeof result==='function'?result:null;
        if(observation||result==='turned')mark('angle',null);
        return {state:observation?'turned':result,nearEntry,observation};
      },
      openRecord:routeHazard,postRoster,openPostRoster:routePostRoster,
      readB2ZoneProjection:()=>inside&&selected.code==='B2'?engine?.readB2ZoneProjection?.():null,
      associationFor,openRegister:routeUnlinkedHazard
    });
    function inspect(key,trigger,walking=false,takeFocus=true){
      if(!inside||stage.dataset.error||stage.hasAttribute('aria-busy')||canvas.dataset.ready!==selected.code)return;
      const point=hazardsInScene(selected.code).find(p=>p.key===key);
      if(!point)return;
      inspection.present(point,trigger,walking,takeFocus);
    }
    function projectInside(code,{hazards}){
      if(inside&&alive&&!stage.dataset.error&&code===selected.code)inspection.project(code,hazards);
    }
    function rosterMarkup(list){
      if(!list?.length)return '';
      return `<details class="fx-roster"><summary>在岗花名册<span>查看档案</span></summary>
        <p class="fx-crew-range" role="status" hidden></p>
        <ol aria-label="${selected.name}在岗花名册">${list.map((p,i)=>`
          <li data-crew-slot="${i}">
            <button type="button" class="fx-person" data-a="record" data-kind="employees" data-id="${p.id}"
              aria-label="打开${h(p.name)}的员工档案，${h(p.job)}，序号 ${badge(i)}">
              <span class="fx-badge">${badge(i)}</span><span>${h(p.name)}<small>${h(p.job)}</small></span>${svg('right')}
            </button>
            <button type="button" data-crew-focus="${i}" title="查看模拟人物" aria-label="查看${h(p.name)}的模拟人物" hidden>${svg('focus')}</button>
          </li>`).join('')}</ol>
        <p>人物与位置仅作演示，不代表实时出勤。</p></details>`;
    }
    let crewKeyboardSource=null;
    function usableCrewButton(button){
      return button?.isConnected&&!button.hidden&&!button.disabled&&
        button.closest('.fx-roster')?.open&&button.getClientRects().length>0;
    }
    function clearCrew(){
      crewKeyboardSource=null;
      crewCard.hidden=true;crewCard.replaceChildren();
      local('[data-crew-slot][aria-current]')?.removeAttribute('aria-current');
    }
    function dismissCrew(){
      const source=crewKeyboardSource,fromCard=crewCard.contains(document.activeElement);
      clearCrew();
      if(source&&!fromCard)return; // Keep focus the user already moved elsewhere.
      if(source&&usableCrewButton(source.button)&&currentPerson(source.slot)?.id===source.id){
        source.button.focus();return;
      }
      canvas.focus({preventScroll:true});
    }
    function currentPerson(slot){
      if(!alive||!host.isConnected||!demoAccess(data)||!Number.isSafeInteger(slot)||
        (data.user.department||state.department||selected.name)!==selected.name)return null;
      const p=crewList()?.[slot];
      return p&&data.employees.some(e=>e.id===p.id&&e.department===selected.name&&e.status==='active')?p:null;
    }
    function pickCrew(index,hallCode){
      if(!inside||hallCode!==selected.code||stage.dataset.error||stage.hasAttribute('aria-busy')||
        canvas.dataset.ready!==hallCode||!Number.isInteger(index)||index<0||index>=crewLimit)return;
      const slot=crewOffset+index;
      const p=currentPerson(slot);
      if(!p)return;
      inspection.hide();clearCrew();
      const target=local(`[data-crew-slot="${slot}"]`);
      target?.setAttribute('aria-current','true');
      crewCard.innerHTML=`<span class="fx-badge">${badge(slot)}</span>
        <div><div class="fx-crew-identity"><span class="fx-crew-simulation">模拟人物</span><strong>${h(p.name)}</strong></div><small>${h(p.job)}</small></div>
        <button type="button" data-a="record" data-kind="employees" data-id="${p.id}" data-crew-index="${slot}">查看档案 ${svg('right')}</button>
        ${iconButton('crew-close','关闭人物信息','close')}`;
      crewCard.hidden=false;
    }
    function syncCrew(){
      const enabled=inside&&typeof engine?.focusCrew==='function'&&!stage.dataset.error&&!stage.hasAttribute('aria-busy');
      info.querySelectorAll('[data-crew-focus]').forEach(b=>b.hidden=!enabled);
      const note=local('.fx-crew-range'),count=crewList()?.length;
      if(!note)return;
      note.hidden=!enabled||count<=crewLimit;
      if(!note.hidden)note.textContent=`画面显示 ${crewOffset+1}–${Math.min(crewOffset+crewLimit,count)} 号。点定位可切换人物。`;
    }
    function focusPerson(slot,moveFocus=true,keyboardButton=null){
      if(!inside||stage.hasAttribute('aria-busy')||stage.dataset.error||!engine?.focusCrew)return;
      const person=currentPerson(slot);if(!person)return;
      const group=Math.floor(slot/crewLimit)*crewLimit;
      if(group!==crewOffset){
        if(selected.code==='A2'||selected.code==='B1'){
          const count=Math.min(crewLimit,crewList().length-group);
          if(!engine.setLocalCrewGroup(selected.code,count)){
            const note=local('.fx-crew-range');
            note.hidden=false;
            note.textContent='此处暂不能切换画面人物，沿通道挪一步可重试，也可从名单打开档案。';
            return;
          }
          crewOffset=group;clearCrew();
        }else{
          const eye=selected.code==='B2'&&!staffOptIn&&!trafficOptIn&&engine.locomotion?.canPortal!==false
            ?engine.captureEye(selected.code):null;
          crewOffset=group;focusOnReady={slot,id:person.id,code:selected.code,group,focus:document.activeElement,keyboardButton,eye};clearCrew();load();return;
        }
      }
      if(engine.focusCrew(slot-crewOffset,selected.code)===false){
        clearCrew();
        const note=local('.fx-crew-range');
        note.hidden=false;note.textContent='此视角暂时无法定位，点击名单仍可打开档案。';
        return;
      }
      syncCrew();pickCrew(slot-crewOffset,selected.code);
      if(moveFocus){
        const archive=usableCrewButton(keyboardButton)&&crewCard.querySelector('[data-a=record]');
        if(archive&&archive.dataset.id===String(person.id)){
          crewKeyboardSource={button:keyboardButton,slot,id:person.id};
          archive.focus();return;
        }
        canvas.focus({preventScroll:true});
        if(matchMedia('(max-width:820px)').matches)stage.scrollIntoView({block:'nearest'});
      }
    }
    let frame=0,waitingYardEntry=false;
    // Reuse the same frozen points and the same scoped record match, even if
    // the renderer never started. This is a reading view, not a completed check.
    function textInspection(moveFocus=false,degradedTrip=null){
      const panel=local('.fx-failure'),title=panel.querySelector('h2'),list=panel.querySelector('.fx-text-points');
      const hall=selected,anchor=returnPoint??recordPoint??fallbackPoint;
      const saved=returnPoint?.textRead;
      const fromRecord=!retry&&!retryReading&&saved?.owner.deref()===data&&saved.scope===(scope||'')&&
        returnPoint.code===hall.code&&hazardsInScene(hall.code).some(point=>point.key===returnPoint.key&&
          associationFor(point).record?.id===returnPoint.id)?saved:null;
      const reading=retryReading?.code===hall.code?retryReading.open:fromRecord?.open??null;
      const tripPoint=degradedTrip?.code===hall.code?degradedTrip.point:null;
      // Even when the record disappeared, its qualitative point can still be read.
      const lostPoint=fallbackReadingPoint?.code===hall.code?fallbackReadingPoint.key:
        tripPoint??(anchor?.code===hall.code?anchor.key:null);
      retryReading=null;returnPoint=recordPoint=fallbackReadingPoint=fallbackPoint=null;
      panel.hidden=false;list.replaceChildren();stage.scrollTop=0;
      title.textContent=hall.code+' · '+hall.name+(noScopeModel?' / 示意巡查':' / 工位巡查');
      local('.fx-foot span').textContent='切换车间后，展开工位查看巡查要点。';
      const entry=local('[data-scene=enter]');if(entry)entry.disabled=entry.hidden=true;
      let resume=null;
      hazardsInScene(hall.code).forEach((point,i)=>{
        const association=associationFor(point),match=association.record,id=match?.id;
        const modelId=modelIdentifierFor?.(hall.code,point);
        const name=modelId?'<span>'+h(point.title)+'<br><small data-text-model-id>模型标识：'+h(modelId)+'</small></span>':h(point.title);
        const item=document.createElement('details');
        item.innerHTML='<summary><b>'+badge(i)+'</b>'+name+
          '<small>'+(point.type==='health'?h(point.record):'设备安全')+'</small></summary>'+
          '<p>'+h(point.why)+'</p><p><strong>核查</strong>　'+h(point.check)+'</p>';
        item.dataset.textPoint=point.key;
        item.open=reading?reading.has(point.key):lostPoint?point.key===lostPoint:i===0;
        list.append(item);
        const resumeTrip=moveFocus&&item.open&&lostPoint===point.key&&tripPoint===point.key;
        if(moveFocus&&lostPoint===point.key&&item.open)resume=item.firstElementChild;
        if(!match){
          const note=document.createElement('p');
          note.dataset.hazardAssociation=association.status;
          note.textContent=association.note;item.append(note);
          if(association.canOpenLedger){
            const button=document.createElement('button');
            button.type='button';button.dataset.textLedger='';button.textContent='查看本车间危害台账';item.append(button);
            if(resumeTrip&&degradedTrip.kind==='ledger')resume=button;
            button.onclick=event=>{
              if(hall!==selected||!stage.dataset.error||!list.contains(button)||!routeUnlinkedHazard(point,button)){
                event.stopPropagation();button.disabled=true;button.textContent='关联已变化，请重新载入';
              }
            };
          }
          return;
        }
        const reference=typeof sameNameSceneReference==='function'?sameNameSceneReference(hall.code,point,association):'';
        const referenceId=reference?'fx-text-archive-reference-'+point.key:'';
        if(hazardMeasuresText){
          const measures=document.createElement('p');
          measures.dataset.textMeasures='';
          const label=document.createElement('strong');label.textContent=reference?'参考档案登记措施':'台账登记措施';
          measures.append(label,'　'+hazardMeasuresText(match));item.append(measures);
        }
        const button=document.createElement('button');
        button.type='button';button.textContent='查看'+point.record+'档案';
        item.append(button);
        if(reference){
          const note=document.createElement('p');
          note.id=referenceId;note.textContent=reference;
          button.setAttribute('aria-describedby',referenceId);
          item.append(note);
        }
        if(hall.code==='A3'&&i>0){
          const summary=item.firstElementChild;
          summary.addEventListener('click',event=>{
            if(!event.isTrusted||event.defaultPrevented||item.open)return;
            requestAnimationFrame(()=>{
              if(!alive||hall!==selected||!stage.dataset.error||!item.open||!list.contains(item)||
                 stage.scrollHeight<=stage.clientHeight)return;
              // Reveal only the hidden part of this action, retaining the
              // heading and its focus instead of scrolling the entire page.
              const top=stage.getBoundingClientRect().top+stage.clientTop;
              const shift=Math.ceil(button.getBoundingClientRect().bottom-(top+stage.clientHeight-6));
              if(shift>0&&summary.getBoundingClientRect().top-shift>=top+6)stage.scrollTop+=shift;
            });
          });
        }
        const scoped=postRoster(point);
        item.insertAdjacentHTML('beforeend',sceneRosterMarkup(scoped,h,referenceId));
        const post=item.querySelector('[data-scene-roster]');
        if(post&&resumeTrip&&degradedTrip.kind==='post'&&
           scoped.hazardId===degradedTrip.hazardId&&scoped.job===degradedTrip.job)resume=post;
        if(post)post.onclick=event=>{
          if(hall!==selected||!list.contains(post)||matchSceneHazard(point,hall,currentHazards())!==match||
             !routePostRoster(point,post)){
            event.stopPropagation();post.disabled=true;post.textContent='关联已变化，请重新载入';
          }
        };
        button.onclick=event=>{
          if(hall!==selected||!list.contains(button)||!stage.dataset.error||
             match.id!==id||matchSceneHazard(point,hall,currentHazards())!==match){
            event.stopPropagation();
            delete button.dataset.a;delete button.dataset.id;delete button.dataset.kind;
            button.disabled=true;button.textContent='关联已变化，请重新载入';return;
          }
          routeHazard(id,button,point);
        };
        if(anchor?.code===hall.code&&anchor.key===point.key&&anchor.id===id&&(!reading||item.open)){
          if(!reading){list.firstElementChild.open=false;item.open=true;}
          // Explicit retries may keep the current point, but never replay
          // a past record trip's open set or reading offset.
          fallbackPoint=anchor.textRead?{...anchor,textRead:null}:anchor;
          if(!anchor.fromLiveLoss||moveFocus)resume=anchor.fromLiveLoss?item.firstElementChild:button;
        }
      });
      if(fromRecord&&resume){
        stage.scrollTop=fromRecord.scroll;
        resume.focus({preventScroll:true});
        const action=resume.getBoundingClientRect(),clip=stage.getBoundingClientRect();
        const top=clip.top+stage.clientTop+6,bottom=top+stage.clientHeight-12;
        if(stage.scrollHeight>stage.clientHeight){
          if(action.top<top)stage.scrollTop-=Math.ceil(top-action.top);
          else if(action.bottom>bottom)stage.scrollTop+=Math.ceil(action.bottom-bottom);
        }
        const visible=resume.getBoundingClientRect();
        if(visible.top<0||visible.bottom>innerHeight)resume.scrollIntoView({block:'nearest',inline:'nearest'});
      }else if(resume||moveFocus)(resume||(reading&&list.querySelector('details[open] > summary'))||title).focus();
    }
    let loadingYardFocus=null,pendingContext=null;
    // Before createEngine returns, this mount owns the probed context. Release
    // it if the user switches to text, leaves the page or initialization fails.
    function releasePendingContext(){
      const context=pendingContext;pendingContext=null;
      try{context?.getExtension('WEBGL_lose_context')?.loseContext();}
      catch(error){console.warn('三维预检资源未完全释放',error);}
    }
    const failure=(chosen=false,rememberChoice=false)=>{
      if(!alive||!host.isConnected||stage.dataset.error)return;
      loadingYardFocus=null;
      const active=document.activeElement;
      // If WebGL stopped during an in-app ledger return, resume the same
      // illustrative section without treating its previous linkage as current.
      let degradedTrip=null;
      if(!textResume){
        if(postResume?.code===selected.code){
          const {code,point,hazardId,job}=postResume;
          degradedTrip={code,point,kind:'post',hazardId,job};
        }else if(hazardListResume?.code===selected.code){
          const {code,point}=hazardListResume;
          degradedTrip={code,point,kind:'ledger'};
        }
        postResume=hazardListResume=null;
      }
      const returningPoint=returnPoint?.code===selected.code||recordPoint?.code===selected.code;
      const atLanding=active===host||active===document.body||active?.id==='main';
      // A direct entry focuses the host before the engine settles. Hand that
      // focus to the text view on a cold failure, but leave an exact ledger
      // return to its own focus restoration below.
      const focusedLanding=active===host&&!textResume;
      // The point card may be docked beside the stage, not inside it.
      const refocus=focusedLanding||stage.contains(active)||
        active?.closest?.('.fx-period,.fx-inspection,.fx-hazard-card,.fx-ground-guide,[data-scene],[data-crew-focus]')||
        ((retry||degradedTrip||returningPoint)&&atLanding);
      // Capture the still-open card before clearing canvas controls. Current scope must still match.
      const point=inspection.selectedPoint,match=matchSceneHazard(point,selected,currentHazards());
      if(hazardsInScene(selected.code).includes(point))fallbackReadingPoint={code:selected.code,key:point.key};
      // A deliberate W01 reading switch can keep a public view without choosing a record.
      if(chosen===true&&rememberChoice===true&&inside&&!modelRecord&&selected.code==='A2'&&point?.key==='fume-hood'&&
         canvas.dataset.ready==='A2'&&!stage.hasAttribute('aria-busy')&&!staffOptIn&&
         inspectionAngle===null&&!inspectionThirdPerson&&Array.isArray(inspectionEye)&&inspectionEye.length===6&&
         inspectionEye.every(Number.isFinite)&&associationFor(point).status==='ambiguous')
        fallbackPublicEye={code:selected.code,key:point.key,scope:scope||'',revision:roomRevision,eye:inspectionEye.slice()};
      if(match)fallbackPoint={code:selected.code,key:point.key,id:match.id,eye:inspectionEye,
        thirdPerson:inspectionThirdPerson,origin:'index',fromLiveLoss:true};
      if(host.classList.contains('fx-wide'))expand(!!refocus);
      stage.dataset.error='true';setSceneBusy(false);canvas.dataset.ready='error';cancelGroundPrepare();releaseMouseLook();
      // A failed build or lost context can leave a half-loaded walking scene.
      // Stop it before synchronizing controls; the text reader owns the view now.
      cancelAnimationFrame(frame);frame=0;
      staffPrompt?.remove();staffPrompt=null;
      const previous=engine;engine=null;
      try{previous?.destroy();}
      catch(error){console.warn('三维资源未完全释放',error);}
      releasePendingContext();
      syncOutdoorGround();
      syncScreenNote();
      inspection.configure(null);local('.fx-inspection')?.remove();clearCrew();syncCrew();
      stopLoadingHelp();loading.hidden=true;local('.fx-mode-tools').hidden=true;pause.hidden=align.hidden=visitorRoute.hidden=groundHeading.hidden=true;
      if(chosen===true){
        chosenTextThisMount=rememberChoice;
        local('.fx-text-bar span').textContent='当前为文字巡查，无需三维画面。';
        local('.fx-text-bar button').textContent='打开三维';
      }
      textInspection(!!refocus,degradedTrip);
      syncInspectionMode('text');
      const trip=crewOrigin;crewOrigin=null;
      if(trip?.fromCard&&active===trip.focusFallback&&trip.row.isConnected&&currentPerson(trip.slot)?.id===trip.id){
        trip.list.open=true;trip.listBox.scrollTop=trip.scrollTop;
        trip.row.focus({preventScroll:true});trip.row.scrollIntoView({block:'nearest'});
      }
    };
    function readOverviewText(){
      failure(true,true);
      if(stage.dataset.error)host.dataset.manualOverviewText='';
    }
    // Move the strip, never the document, when a projected marker is selected.
    function revealSelection(){
      if(!alive||!picker.clientWidth||picker.scrollWidth<=picker.clientWidth)return;
      const target=picker.querySelector('[aria-pressed=true]');
      if(!target)return;
      const bounds=picker.getBoundingClientRect(),rect=target.getBoundingClientRect();
      if(rect.left<bounds.left)picker.scrollLeft+=rect.left-bounds.left-2;
      else if(rect.right>bounds.right)picker.scrollLeft+=rect.right-bounds.right+2;
    }
    const sizeObserver=new ResizeObserver(revealSelection);
    sizeObserver.observe(picker);
    function placeEntry(){
      const button=local('[data-scene=enter]');
      if(!button)return;
      const wide=host.classList.contains('fx-wide');
      const slot=wide?access:local('.fx-entry-slot');
      if(button.parentElement!==slot)slot.append(button);
      button.disabled=!engine||!!stage.dataset.error||stage.hasAttribute('aria-busy');
      // The selected hall is already named next to the action, whether in
      // the side heading or the expanded canvas toolbar. Keep the visible
      // verb compact and include the destination for nonvisual navigation.
      const entryLabel=noScopeModel?'进入示意车间':'进入车间';
      const content=svg('enter')+entryLabel;
      if(button.innerHTML!==content)button.innerHTML=content;
      button.setAttribute('aria-label',entryLabel+'：'+selected.name);
      if(noScopeModel)button.setAttribute('aria-describedby','fx-scope-no-model');
    }
    function placePause(){
      if(!alive||!host.isConnected)return;
      const compact=compactPause.matches&&!host.classList.contains('fx-wide')&&!pause.hidden&&
        !stage.hasAttribute('aria-busy')&&canvas.dataset.ready===selected.code;
      const slot=compact?pauseHead:pauseFoot;
      if(pause.parentElement===slot)return;
      // Move the existing control so its visible placement and Tab order agree.
      const restoreFocus=document.activeElement===pause;
      slot.append(pause);
      if(restoreFocus&&!pause.hidden)pause.focus();
    }
    function syncPause(){
      pause.hidden=!inside||!!stage.dataset.error;
      pause.disabled=!engine||!!stage.dataset.error;
      align.hidden=pause.hidden||stage.hasAttribute('aria-busy')||canvas.dataset.ready!==selected.code;
      const label=engine?.paused?'播放动画':'暂停动画';
      if(pause.textContent!==label)pause.textContent=label;
      placePause();
    }
    function syncFactoryLink(){
      // This is a bookmark for the public scene, not a new back-stack entry
      // or a saved camera/user preference. Leave record-to-scene trips alone.
      if(!alive||!host.isConnected||modelRecord||
        !/^#factory(?:\/(?:A[123]|B[12])(?:\/(?:arm|dock))?)?$/.test(location.hash))return;
      const room=inside&&rows[halls.indexOf(selected)]?selected.code:null;
      const detail=room==='A2'&&['arm','dock'].includes(preset)?'/'+preset:'';
      const hash=room?'#factory/'+room+detail:'#factory';
      if(location.hash===hash)return;
      try{history.replaceState(history.state,'',hash);}
      catch{/* A browser may limit rapid URL updates. Scene controls still work. */}
    }
    const a2WayBack=()=>inside&&selected.code==='A2'&&(!scope||scope===selected.name)&&!!rows[halls.indexOf(selected)];
    function checkHandoff(row){
      if(modelRecord)return '';
      const checks=row.checks;
      const expired=getToday()!==today;
      const summary=expired?'':!checks?'<p role="status">暂无法核对应检安排，请刷新数据。</p>':
        !row.active?'<p>暂没有本车间在岗人员。</p>':
        `<div class="fx-facts">
          <button type="button" data-jump="employees" data-check-due="overdue"${checks.overdue?'':' disabled'}><span>检查已逾期</span><strong>${checks.overdue} 人</strong>${svg('right')}</button>
          <button type="button" data-jump="employees" data-check-due="soon"${checks.soon?'':' disabled'}><span>提醒期内应检</span><strong>${checks.soon} 人</strong>${svg('right')}</button>
        </div><details class="fx-check-basis"><summary><span class="fx-check-window"><span class="visually-hidden">提醒期，</span>今天至 <time datetime="${h(checks.through)}">${h(checks.through)}</time></span><span class="fx-check-basis-label">统计口径</span></summary>
          <p>按档案中的下次检查日期统计，不表示实时在岗位置或排班。</p></details>`;
      return '<section class="fx-check-handoff" aria-labelledby="fx-check-heading">'+
        '<div class="fx-subhead"><h3 id="fx-check-heading" tabindex="-1">本车间应检交接</h3></div>'+summary+
        '<p class="fx-check-expired" role="status"'+(expired?'':' hidden')+'>北京时间已换日，请重新读取应检安排。 '+
        '<button type="button" data-a="refresh" class="btn">重读数据</button></p></section>';
    }
    function restoreCheckReturn(){
      if(!checkResume||checkResume.code!==selected.code||!rows[halls.indexOf(selected)])return;
      const resume=checkResume;checkResume=null;
      if(document.activeElement!==host&&document.activeElement!==document.body&&document.activeElement!==canvas)return;
      const from=local('[data-check-due="'+resume.key+'"]:not(:disabled)')||local('#fx-check-heading');
      if(from){
        info.closest('.fx-inspector').scrollTop=resume.scroll;
        from.focus({preventScroll:true});from.scrollIntoView({block:'nearest'});
      }
    }
    function refreshTaskDeadlineDay(day=getToday()){
      // The deadline is already in the authorized snapshot; changing the day
      // doesn't require a reread or replacing the current row or its focus.
      if(!alive||!host.isConnected)return;
      for(const label of info.querySelectorAll('[data-fx-task-due]')){
        const due=label.dataset.fxTaskDue,late=Boolean(due&&due<day);
        if(label.hidden===!late)continue;
        label.hidden=!late;
        label.parentElement.classList.toggle('late',late);
      }
    }
    let renderedInfo='';
    function renderPanel(keepGroundStopped=false){
      clearCrew();crewOffset=0;focusOnReady=crewOrigin=taskEyeReturn=null;
      inspection.configure(inside&&!stage.dataset.error?selected:null,currentHazards);
      const row=rows[halls.indexOf(selected)];
      mark('pin',selected.code);mark('hall',selected.code);mark('angle',null);mark('period',period);
      stage.dataset.mode=inside?'inside':'outside';syncScreenNote();
      local('[data-angle=arm]').hidden=local('[data-angle=dock]').hidden=selected.code!=='A2';
      local('[data-angle=detail]').textContent=selected.code==='B2'?'人车分界':'工位近景';
      local('[data-angle=line]').textContent=lineLabel[selected.code];
      const wayBack=a2WayBack(),lookBack=local('[data-angle=back]');
      local('[data-angle=robot]').textContent=wayBack?'入口视角':'入口';
      lookBack.textContent=wayBack?'回望 A2-02':'原地回望';
      if(wayBack){
        lookBack.setAttribute('aria-label','回望 A2-02，站位不变');
        lookBack.title='只转视角，不移动位置；可沿模型通道走回 A2-02。';
      }else{
        lookBack.removeAttribute('aria-label');lookBack.removeAttribute('title');
      }
      local('.fx-locate span').textContent=selected.code+'  '+selected.name;
      local('.fx-locate-code').textContent=selected.code;
      local('.fx-locate-context').setAttribute('aria-label',selected.code+' '+selected.name);
      access.querySelector('span').textContent=selected.code+'  '+selected.name;
      revealSelection();
      local('.fx-tags').hidden=!showLabels;
      local('[data-scene=labels]').setAttribute('aria-pressed',String(showLabels));
      if(inside)local('.fx-foot span').textContent=indoorUsage();
      syncPause();
      const entry=inside?'':`<div class="fx-entry-slot"><button type="button" data-scene="enter" class="fx-enter"></button></div>`;
      const labels={high:'高',medium:'中',low:'低'};
      // Equal room summaries need the same record numbers used in the ledger.
      const ledgerHazardKey=r=>JSON.stringify([r.name,r.job,r.level]),ledgerHazardCounts=new Map();
      for(const record of row?.hazards||[]){const key=ledgerHazardKey(record);ledgerHazardCounts.set(key,(ledgerHazardCounts.get(key)||0)+1);}
      // A room can have indistinguishable pending rows from different checks.
      const taskKey=r=>JSON.stringify([r.title,r.due_date||'',r.owner||'']),taskCounts=new Map();
      for(const task of row?.pending||[]){const key=taskKey(task);taskCounts.set(key,(taskCounts.get(key)||0)+1);}
      const points=inside&&!stage.dataset.error?hazardsInScene(selected.code):null;
      const associations=points&&new Map(points.map(point=>[point,associationFor(point)]));
      const linked=points?.filter(point=>associations.get(point).status==='linked').length;
      const nextInfo=`<div class="fx-title"><h2>${selected.name}</h2><span>${selected.code}</span></div>
        ${row?`<p>${row.jobs.map(h).join(' · ')||'暂无在岗岗位'}</p>`:''}
        ${noScopeModel?`<p id="fx-scope-no-model"><strong>${h(scope)}暂无对应三维模型。</strong>当前画面仅供示意；可回「今日工作」查看本部门记录。</p>`:''}${entry}
        ${points?`<details class="fx-inspection" hidden><summary>工位巡查<span>${points.length} 个示意点${linked?' · '+linked+' 可查档案':''}</span></summary>
          <p class="fx-inspection-scope">模型巡查示意 · 关联状态仅指当前可见台账。</p>
          ${hazardIndex(selected.code,point=>associations.get(point))}
        </details>`:''}
        ${row?`<div class="fx-facts">
          <button type="button" data-jump="employees"><span>在岗员工</span><strong>${row.active}</strong>${svg('right')}</button>
          ${row.hazardsAvailable?`<button type="button" data-jump="hazards" aria-describedby="fx-ledger-origin"><span>危害记录</span><strong>${row.hazards.length} 条</strong>${svg('right')}</button>`:''}
        </div>
        ${checkHandoff(row)}${rosterMarkup(row.roster)}
        <p class="fx-ledger-origin" id="fx-ledger-origin">${!row.hazardsAvailable?'危害台账暂不可用。':row.hazards.length?(inside?'当前授权台账 · 非三维测量':'按车间筛选 · 不对应室外模型点位，也非三维测量'):'当前授权台账暂无危害记录，不代表没有危害。'}</p>
        ${row.hazards.map(r=>`<details class="fx-ledger-hazard"><summary><i data-level="${h(r.level)}" aria-hidden="true"></i>
            <span class="fx-ledger-hazard-title">${h(r.name)}<small>岗位：${h(r.job)}${ledgerHazardCounts.get(ledgerHazardKey(r))>1&&Number.isSafeInteger(r.id)&&r.id>0?' · #'+h(r.id):''}</small></span><span class="fx-ledger-hazard-level">${h(labels[r.level])}等级</span></summary>
            <p>${r.measures?h(r.measures):typeof r.measures==='string'?'台账未登记措施。':'当前视图不显示措施。'}</p></details>`).join('')}
        <div class="fx-subhead"><h3>未办结处置 · ${row.pending?.length??'—'}</h3><button type="button" data-jump="actions">本车间全部任务 ${svg('right')}</button></div>
        ${!row.pending?'<p role="status">暂时无法核对处置统计，请刷新后重试。</p>':row.pending.map(r=>`<button type="button" data-a="record" data-kind="actions" data-id="${r.id}" class="fx-task">
          <span>${h(r.title)}${taskCounts.get(taskKey(r))>1?' · #'+h(r.id):''}${svg('right')}</span><small><span data-fx-task-due="${h(r.due_date||'')}" hidden>已逾期 · </span>${h(r.due_date||'未设期限')}　${h(r.owner)}</small></button>`).join('')||'<p>暂无未办结任务</p>'}`:
          noScopeModel?'':`<p>${scope&&scope!==selected.name?'当前范围不含此车间。':'暂无同名部门的可见台账。'}仅展示厂房示意模型。</p>`}
        <small class="fx-caveat">${row?'数据来自当前授权台账，按同名部门关联。':'模型不代表实际岗位。'}</small>`;
      // Reselecting a room in bird's-eye view resets the camera, not what
      // someone was reading. Keep open disclosures if the content is equal.
      if(nextInfo!==renderedInfo){
        access.querySelector('[data-scene=enter]')?.remove();
        info.innerHTML=nextInfo;renderedInfo=nextInfo;
      }
      refreshTaskDeadlineDay();
      placeEntry();syncOutdoorGround(keepGroundStopped);syncFactoryLink();
      if(stage.dataset.error)textInspection();
      syncW01Shortcut();
    }
    function showCommittedPortal(){
      // A physical crossing already changed the scene; keep the same canvas
      // and focus while the renderer prepares the destination's first frame.
      groundReturnHall=null;setSceneBusy(true);
      loadingText.textContent=inside?'正在切换至'+selected.name+'…':'正在切换至室外厂区…';
      loading.hidden=false;textSwitch.hidden=true;showLoadingHelp();
      renderPanel();mark('angle',null);
      canvas.focus({preventScroll:true});
    }
    function load(){
      if(stage.dataset.error)return;
      // The room selector and return remain usable while the engine imports.
      const nextStatus=sceneLoadingText();
      if(loadingText.textContent!==nextStatus)loadingText.textContent=nextStatus;
      if(!engine)return;
      cancelGroundPrepare();releaseMouseLook();inspection.hide();
      cancelAnimationFrame(frame);
      setSceneBusy(true);canvas.dataset.ready='loading';syncPause();syncOutdoorGround();
      local('[data-scene=enter]')?.setAttribute('disabled','');
      loading.hidden=false;textSwitch.hidden=true;showLoadingHelp();
      // Let the loading state paint before synchronous mesh assembly. Rapid
      // changes coalesce to the most recent selection, even across tab switches.
      frame=requestAnimationFrame(()=>{
        frame=requestAnimationFrame(()=>{
          frame=0;waitingYardEntry=false;
          if(!alive||!host.isConnected||stage.dataset.error||!engine)return;
          const list=inside?crewList():null;
          const crewCount=list?Math.min(crewLimit,list.length-crewOffset):null;
          const crewCapacity=list&&(selected.code==='A2'||selected.code==='B1')?Math.min(crewLimit,list.length):null;
          try{
            engine.load(inside?selected:null,preset,{crewCount,crewCapacity});
            // A B2 roster group changes the figures, not the visitor's standing point.
            const crew=focusOnReady;
            if(crew?.eye&&inside&&crew.code===selected.code&&crew.group===crewOffset&&currentPerson(crew.slot)?.id===crew.id)
              engine.restoreEye(crew.code,crew.eye);
            if(!inside&&loadingYardFocus===selected)engine.focusLoadingYard(selected);
            else if(!inside&&namedYardResume?.code===selected.code&&rows[halls.indexOf(selected)])
              engine.focusLoadingYard(selected,namedYardResume.aspect);
            namedYardResume=null;
            engine.period(period);
          }
          catch(err){console.error('场景载入失败',err);failure();}
        });
      });
    }
    // Deferred reading may reopen its card, but it must not take focus
    // away from a control the user has reached while WebGL was loading.
    function canFocusReturnReading(){
      const active=document.activeElement;
      return active===host||active===canvas||active===loadingHelp||active===document.body||active?.id==='main';
    }
    function ready(){
      if(!alive||frame||stage.dataset.error||canvas.dataset.ready!==(inside?selected.code:'outside'))return;
      loadingYardFocus=null;
      const revision=roomRevision;
      const active=document.activeElement;
      const restoreLoadingFocus=active===loadingHelp||(retry&&(active===host||active===document.body));
      retryReading=null;
      setSceneBusy(false);stopLoadingHelp();loading.hidden=true;textSwitch.hidden=false;syncScreenNote();
      // The header remains usable during a scene load. Reconcile the
      // latest light choice after this first paint only if it was deferred.
      if(engine&&engine.currentPeriod!==period)queueMicrotask(()=>{
        if(alive&&host.isConnected&&roomRevision===revision&&engine&&!stage.dataset.error&&
           !stage.hasAttribute('aria-busy')&&canvas.dataset.ready===(inside?selected.code:'outside')&&
           engine.currentPeriod!==period)engine.period(period);
      });
      if(restoreLoadingFocus)canvas.focus({preventScroll:true});
      local('[data-scene=enter]')?.removeAttribute('disabled');
      syncPause();syncCrew();syncOutdoorGround();
      const foot=local('.fx-foot > span');
      mark('angle',inside?engine.selectedAngle:null);
      if(a2WayBack()&&engine.selectedAngle==='dock'&&idleIndoorHelp.has(foot.textContent))foot.textContent=dockApronHelp;
      const exactRetryBookmark=keepRetryBookmark&&inside&&selected.code==='A2'&&preset===retryBookmark&&engine.selectedAngle===retryBookmark;
      if(keepRetryBookmark&&!exactRetryBookmark&&inside&&preset===retryBookmark){
        state.hallView=preset='robot';syncFactoryLink();
      }
      const trail=local('.fx-inspection');
      if(trail)trail.hidden=false;
      const ground=groundResume;groundResume=null;
      if(ground)queueMicrotask(()=>{
        if(!alive||roomRevision!==revision||!host.isConnected||inside||stage.dataset.error||stage.hasAttribute('aria-busy')||
           canvas.dataset.ready!=='outside'||ground.code!==selected.code||!rows[halls.indexOf(selected)])return;
        if(engine.restoreLedgerGround(ground.pose)){
          syncOutdoorGround();
          if(document.activeElement===host)canvas.focus({preventScroll:true});
        }else foot.textContent='原地面站位当前不可用，已返回鸟瞰。';
      });
      const roomResume=indoorResume;indoorResume=null;
      if(roomResume)queueMicrotask(()=>{
        if(!alive||roomRevision!==revision||!host.isConnected||!inside||stage.dataset.error||stage.hasAttribute('aria-busy')||
           roomResume.code!==selected.code||canvas.dataset.ready!==roomResume.code)return;
        if(engine.restoreEye(roomResume.code,roomResume.eye,roomResume.angle)){
          if(roomResume.module==='actions'&&roomResume.manuallyPaused===true&&!pauseChangedThisMount){
            engine.freeze(true);syncPause();
          }
          if(roomResume.thirdPerson===true&&!engine.thirdPerson)engine.toggleWalkCamera();
          mark('angle',engine.selectedAngle);
          const source=!(checkResume||postResume||hazardListResume)&&
            local(roomResume.module==='hazards'?'.fx-info [data-jump=hazards]':'.fx-info [data-jump=actions]');
          if(document.activeElement===host&&source)source.focus({preventScroll:true});
        }else foot.textContent='原观察位置当前不可用，已保留此车间的可用视角。';
      });
      if(checkResume)queueMicrotask(()=>{if(alive&&host.isConnected)restoreCheckReturn();});
      if(postResume)queueMicrotask(()=>restorePostReturn());
      if(hazardListResume)queueMicrotask(()=>restoreUnlinkedReturn());
      const readingPoint=retryPoint;retryPoint=null;
      if(readingPoint&&!returnPoint&&!recordPoint)queueMicrotask(()=>{
        if(!alive||!host.isConnected||roomRevision!==revision||!inside||stage.dataset.error||
           stage.hasAttribute('aria-busy')||canvas.dataset.ready!==selected.code||
           readingPoint.code!==selected.code||readingPoint.scope!==(scope||'')||
           !rows[halls.indexOf(selected)])return;
        // The user chose a different public model note in reading mode.
        // A new reading never changes the camera; the same ambiguous W01 note can
        // recover only the transient, collision-checked public view from this switch.
        const publicPoint=readingPoint.eye&&hazardsInScene(selected.code).find(p=>p.key===readingPoint.key);
        if(publicPoint&&associationFor(publicPoint).status==='ambiguous'&&engine.restoreEye(selected.code,readingPoint.eye))
          mark('angle',engine.selectedAngle);
        returningEye=true;
        try{inspect(readingPoint.key,local('.fx-hazard-index'),false,canFocusReturnReading());}
        finally{returningEye=false;}
      });
      if(returnPoint){
        const anchor=returnPoint;returnPoint=null;
        // The readiness callback runs inside the first frame. Leave that
        // frame before changing camera, including when animation is paused.
        queueMicrotask(()=>{
          if(!alive||roomRevision!==revision||!inside||stage.dataset.error||stage.hasAttribute('aria-busy')||
            anchor.code!==selected.code||canvas.dataset.ready!==anchor.code)return;
          if(!authorizedReturnPoint(anchor))return;
          // The user may choose another room while the asset is loading.
          // Never apply this point's pause before its exact return is ready.
          if(!retry&&anchor.manuallyPaused&&!pauseChangedThisMount){engine.freeze(true);syncPause();}
          const observation=anchor.observation;
          const observed=!retry&&observation?.owner.deref()===data&&observation.scope===(scope||'')&&
            engine.restoreEye(anchor.code,observation.eye);
          const restored=observed||engine.restoreEye(anchor.code,anchor.eye,anchor.angle);
          returningEye=restored||exactRetryBookmark;
          if(restored){
            // Restore the shoulder view only with the verified pose; never reacquire mouse lock.
            if(anchor.thirdPerson===true&&!engine.thirdPerson)engine.toggleWalkCamera();
            mark('angle',engine.selectedAngle);
          }
          const source=anchor.origin==='marker'&&returningEye?local(`[data-point="${anchor.key}"]`):
            anchor.origin==='w01'&&canReadW01()?w01Shortcut:
            anchor.origin==='workroom'?local(`.fx-info [data-inspect="${anchor.key}"]`):
            anchor.origin==='walk'?local('.fx-info [data-walk-start]'):null;
          const disclosure=source?.closest('details');
          if(disclosure)disclosure.open=true;
          // This reading shortcut never requests a camera move, even if the old pose is unavailable.
          if(source===w01Shortcut)returningEye=true;
          try{inspect(anchor.key,source||local('.fx-hazard-index'),anchor.walking,canFocusReturnReading());}
          finally{returningEye=false;}
        });
      }
      if(recordPoint){
        const anchor=recordPoint;recordPoint=null;
        queueMicrotask(()=>{
          if(!alive||roomRevision!==revision||!inside||stage.dataset.error||stage.hasAttribute('aria-busy')||
            selected.code!==anchor.code||canvas.dataset.ready!==anchor.code)return;
          const point=hazardsInScene(anchor.code).find(p=>p.key===anchor.key);
          if(matchSceneHazard(point,selected,currentHazards())?.id!==anchor.id)return;
          // Keep the normal door position and orientation. This selects the
          // existing qualitative point and card but moves no avatar.
          returningEye=true;
          try{inspect(anchor.key,local('.fx-hazard-index'),false,canFocusReturnReading());}
          finally{returningEye=false;}
        });
      }
      const task=taskEyeReturn;taskEyeReturn=null;
      if(task?.eye&&inside){
        queueMicrotask(()=>{
          if(!alive||!inside||selected.code!==task.code||canvas.dataset.ready!==task.code||
             stage.dataset.error||stage.hasAttribute('aria-busy')||document.activeElement!==task.focus)return;
          if(!engine.restoreEye(task.code,task.eye,task.angle))return;
          if(task.thirdPerson&&!engine.thirdPerson)engine.toggleWalkCamera();
          mark('angle',engine.selectedAngle);
        });
      }
      const pendingCrew=focusOnReady;focusOnReady=null;
      if(pendingCrew)queueMicrotask(()=>{
        const {slot,id,code,group,focus,keyboardButton}=pendingCrew;
        // ready() runs inside the first frame. In reduced motion a look
        // is immediate; applying it now would let that frame clear dirty
        // before the aimed camera has rendered. Keep the normal next frame.
        if(!alive||!host.isConnected||!inside||selected.code!==code||crewOffset!==group||
           canvas.dataset.ready!==code||stage.dataset.error||stage.hasAttribute('aria-busy')||
           currentPerson(slot)?.id!==id)return;
        focusPerson(slot,document.hasFocus()&&document.activeElement===focus,keyboardButton);
      });
      const trip=crewOrigin;crewOrigin=null;
      if(trip&&inside){
        // Use the same checked eye restore as hazard cards, after the initial frame.
        queueMicrotask(()=>{
          if(!alive||!inside||selected.code!==trip.hallCode||canvas.dataset.ready!==trip.hallCode||
            stage.dataset.error||stage.hasAttribute('aria-busy')||crewOffset!==trip.group||
            !trip.row.isConnected||currentPerson(trip.slot)?.id!==trip.id)return;
          const restored=trip.eye!==null&&engine.restoreEye(trip.hallCode,trip.eye,trip.angle);
          if(restored&&trip.thirdPerson&&!engine.thirdPerson)engine.toggleWalkCamera();
          if(restored)mark('angle',engine.selectedAngle);
          if(!trip.fromCard||document.activeElement!==trip.focusFallback)return;
          if(restored&&trip.sameCrew&&trip.slot>=crewOffset&&trip.slot<crewOffset+crewLimit){
            pickCrew(trip.slot-crewOffset,trip.hallCode);
            const trigger=crewCard.querySelector('[data-a=record]');
            if(trigger?.dataset.id===String(trip.id)){trigger.focus({preventScroll:true});return;}
          }
          // If the old pose is no longer safe, there is still a normal list link.
          trip.list.open=true;trip.listBox.scrollTop=trip.scrollTop;
          trip.row.focus({preventScroll:true});trip.row.scrollIntoView({block:'nearest'});
        });
      }
    }
    function cancelSceneReturns(){
      // Changing scenes supersedes pending returns, even if the user
      // selects the original view again before its first frame.
      namedYardResume=groundReturnHall=null;roomRevision++;
      returnPoint=recordPoint=groundResume=indoorResume=checkResume=postResume=hazardListResume=retryReading=retryPoint=fallbackPublicEye=null;
    }
    function switchInside(next){
      if(next===inside||stage.dataset.error)return;
      // Cancelling before a ready yard is replaced leaves its camera and resources intact.
      const orbitIdle=mousePhase==='off'&&!document.pointerLockElement&&!groundPending;
      const keepYard=!next&&waitingYardEntry&&frame&&orbitIdle;
      waitingYardEntry=next&&orbitIdle&&!!engine&&!groundActive()&&!stage.hasAttribute('aria-busy')&&canvas.dataset.ready==='outside';
      cancelSceneReturns();
      state.indoor=inside=next;state.hallView=preset='robot';renderPanel();
      if(keepYard){
        cancelAnimationFrame(frame);frame=0;
        canvas.dataset.ready='outside';ready();
        if(lastProjection)pinFor(lastProjection);
      }else load();
      canvas.focus({preventScroll:true});
      if(!host.classList.contains('fx-wide')&&matchMedia('(max-width:760px)').matches)stage.scrollIntoView({block:'nearest'});
    }
    function choose(item){
      if(!item)return;
      const changedRoom=item.code!==selected.code;
      if(changedRoom)cancelSceneReturns();
      // The pressed room is a selection, not an explicit camera reset.
      // Preserve an open text inspection even if it began in bird's-eye
      // view. Only a working bird's-eye scene recentres the same building.
      if(!changedRoom&&(inside||stage.dataset.error))return;
      // Changing the route guide in the ready yard does not move the visitor.
      // The engine still owns this exact obstruction until real travel clears it.
      const keepGroundStopped=!inside&&groundActive()&&!groundPending&&!stage.dataset.error&&
        !stage.hasAttribute('aria-busy')&&canvas.dataset.ready==='outside';
      selected=item;state.hallCode=item.code;state.hallView=preset='robot';renderPanel(keepGroundStopped);
      if(keepGroundStopped&&changedRoom&&rows[halls.indexOf(item)]&&(!scope||scope===item.name))groundReturnHall=item;
      // When picking another building from the canvas, don't leave its
      // heading and entry above a scroll position from the previous room.
      // Move only the inspector's own overflow; keep document scroll/focus.
      if(changedRoom)info.closest('.fx-inspector').scrollTop=0;
      if(inside)load();
      else if(!stage.dataset.error){
        if(stage.hasAttribute('aria-busy')&&!groundActive()){
          // A keyboard selection during a cold mount must be the first
          // visible bird's-eye shot, not just the selected inspector card.
          loadingYardFocus=item;
          engine?.focusLoadingYard(item);
        }else if(!stage.hasAttribute('aria-busy'))engine?.focus(item);
      }
    }
    const pins=Array.from(host.querySelectorAll('[data-pin]'));
    const compactPins=matchMedia('(max-width:760px)');
    let pinLayout=new Map(),lastProjection=null,pinSize=null;
    const pinFor=(points)=>{
      if(!pinSize)pinSize={width:canvas.clientWidth,height:canvas.clientHeight};
      const {width,height}=pinSize;
      if(!width||!height)return;
      const pinned=points.flatMap(({x,y,z},i)=>{
        const el=pins[i],active=selected.code===halls[i].code,focused=(document.activeElement===el&&el.matches(':focus-visible'));
        if(!focused&&(z>1||z<0||Math.abs(x)>.94||y>.78||y<-.86))return [];
        return [{id:i,x:(.5+x/2)*width,y:(.5-y/2)*height,w:active||focused?(compactPins.matches?44:48+[...halls[i].name].length*12):34,h:30,priority:active?2:focused?1:0}];
      });
      pinLayout=separateCampusPins(pinned,width,height,pinLayout);
      for(let i=0;i<pins.length;i++){
        const node=pins[i],r=pinLayout.get(i);
        if(!r){if(!node.hidden)node.hidden=true;continue;}
        if(node.hidden)node.hidden=false;
        const dx=r.originX-r.x,dy=r.originY+16-r.y,style=node.style;
        const data={left:r.x+'px',top:r.y+'px',width:(r.r-r.l)+'px',
          '--fx-pin-tail':Math.hypot(dx,dy).toFixed(1)+'px',
          '--fx-pin-tail-angle':Math.atan2(-dx,dy).toFixed(3)+'rad'};
        for(const [key,val] of Object.entries(data)){
          if(key.startsWith('--')){if(style.getPropertyValue(key)!==val)style.setProperty(key,val);}
          else if(style[key]!==val)style[key]=val;
        }
      }
    };
    const project=points=>{lastProjection=points;pinFor(points);syncVisitorRoute();};
    const listeners=new AbortController();
    compactPins.addEventListener('change',()=>{
      if(alive&&lastProjection&&!inside)pinFor(lastProjection);
    },{signal:listeners.signal});
    textHeading.addEventListener('blur',()=>{textRoomOrigin=null;},{signal:listeners.signal});
    stage.addEventListener('factory-b2-inspection-visibility',()=>{
      if(inside&&selected.code==='B2')engine?.refreshInspection?.();
    },{signal:listeners.signal});
    const pinObserve=new ResizeObserver(([entry])=>{
      if(!entry)return;
      pinSize=entry.contentRect;
      if(lastProjection&&!inside)pinFor(lastProjection);
    });
    pinObserve.observe(canvas);
    const rerouteFocusedPin=(e)=>{
      if(!e.target?.matches?.('[data-pin]')||!lastProjection||inside)return;
      // Focusout precedes focusin; do not use the old activeElement while it
      // moves between the overlay and the equivalent workroom list.
      queueMicrotask(()=>{if(alive&&lastProjection&&!inside)pinFor(lastProjection);});
    };
    host.addEventListener('focusin',rerouteFocusedPin,{signal:listeners.signal});
    host.addEventListener('focusout',rerouteFocusedPin,{signal:listeners.signal});
    canvas.addEventListener('pointerdown',event=>{
      if(event.button!==0||document.pointerLockElement===canvas)return;
      clearStepHelp();clearCrew();inspection.close();
    },{signal:listeners.signal});
    const listenMouse=(node,type,fn,capture=false)=>node.addEventListener(type,fn,{capture,signal:listeners.signal});
    listenMouse(document,'pointerlockchange',()=>{
      if(document.pointerLockElement===canvas){
        // An async grant may arrive after navigating, tabbing, or cancelling.
        if(mousePhase!=='pending'||!canMouseLook()||document.activeElement!==canvas){
          releaseMouseLook();return;
        }
        // Directions received by this still-focused view during the request
        // are already live. End pointer drags without dropping those keys.
        clearTimeout(mouseTimer);mouseTimer=0;mousePhase='on';engine?.clearPointerInput();syncMouseButton();
      }else if(mousePhase==='on'){
        recentUnlock=performance.now();
        releaseMouseLook();
      }
    });
    listenMouse(document,'pointerlockerror',()=>{
      if(mousePhase==='pending'&&!document.pointerLockElement)releaseMouseLook('无法启用，仍可按住拖动。');
    });
    listenMouse(document,'keydown',e=>{
      if(e.isComposing)return;
      if(e.target===canvas&&!e.ctrlKey&&!e.metaKey&&!e.altKey&&/^(Key[WASDQER]|Arrow(Left|Right|Up|Down))$/.test(e.code))
        clearStepHelp();
      if(e.key==='Tab')releaseMouseLook();
      if(e.key!=='Escape')return;
      // Some browsers handle their own Escape without a page keydown; others
      // deliver it around pointerlockchange. That gesture only releases look,
      // never the neighbouring ground / immersive / workshop Escape modes.
      const unloading=recentUnlock>0&&performance.now()-recentUnlock<55&&e.target===canvas;
      if((escapeHeld&&e.repeat)||mousePhase!=='off'||document.pointerLockElement===canvas||unloading){
        escapeHeld=true;recentUnlock=0;releaseMouseLook();e.preventDefault();e.stopImmediatePropagation();
      }
    },true);
    listenMouse(document,'keyup',e=>{if(e.key==='Escape'){escapeHeld=false;recentUnlock=0;}},true);
    listenMouse(canvas,'blur',()=>{escapeHeld=false;releaseMouseLook();});
    // A dialog releases mouse lock while it owns focus. On return, restore
    // the toggle only; acquiring a new lock still requires a user's click.
    listenMouse(canvas,'focus',()=>syncMouseButton());
    listenMouse(document,'close',e=>{if(e.target?.matches?.('dialog'))syncMouseButton();},true);
    // Entering ground view waits two frames. Leaving the page or moving
    // focus elsewhere during that wait must not enter it and steal focus.
    listenMouse(document,'focusin',e=>{if(e.target!==groundToggle)interruptGroundPrepare();});
    const interruptScene=()=>{escapeHeld=false;interruptGroundPrepare();releaseMouseLook();};
    listenMouse(window,'blur',interruptScene);
    listenMouse(window,'pagehide',interruptScene);
    listenMouse(document,'visibilitychange',()=>{
      if(document.hidden)interruptScene();
    });
    listenMouse(fineMouse,'change',()=>{
      if(!fineMouse.matches)releaseMouseLook();
      syncStaffDoorKey();syncMouseButton();
    });
    function expand(moveFocus=true){
      const value=host.classList.toggle('fx-wide');
      const toggle=local('[data-scene=expand]');
      toggle.setAttribute('aria-pressed',String(value));
      toggle.title=value?'退出沉浸显示':'沉浸显示';
      toggle.setAttribute('aria-label',toggle.title);
      inspection.setImmersive(value);
      placeEntry();placePause();
      if(value){if(moveFocus)(inspection.hasPanel?toggle:canvas).focus({preventScroll:true});}
      else{if(moveFocus)toggle.focus({preventScroll:true});revealSelection();}
    }
    host.addEventListener('keydown',e=>{
      if(e.isComposing||e.defaultPrevented||document.querySelector('dialog[open]'))return;
      if(e.target===ppeButton&&e.repeat&&(e.key==='Enter'||e.key===' ')){e.preventDefault();return;}
      if(e.key==='Tab'&&e.shiftKey&&!e.ctrlKey&&!e.metaKey&&!e.altKey&&e.target===textHeading&&
         stage.dataset.error&&textRoomOrigin?.isConnected&&textRoomOrigin.dataset.hall===selected.code){
        e.preventDefault();textRoomOrigin.focus();return;
      }
      const wide=host.classList.contains('fx-wide');
      // A held Escape may continue after a task drawer or card returns focus here.
      // Only a fresh press may leave the next layer of the scene.
      if(!stage.dataset.error&&e.key==='Escape'&&e.repeat&&(wide||inside||groundActive())){
        e.preventDefault();e.stopPropagation();return;
      }
      if(!stage.dataset.error&&e.key==='Escape'&&groundActive()){
        e.preventDefault();e.stopPropagation();toggleOutdoorGround();return;
      }
      if(!stage.dataset.error&&e.key==='Escape'&&(wide||inside)){
        e.preventDefault();e.stopPropagation();
        if(inspection.hasPanel)inspection.close(true);
        else if(!crewCard.hidden)dismissCrew();
        else if(wide)expand();else local('[data-scene=outside]').click();
      }else if(wide&&e.key==='Tab'){
        const focusable=Array.from(host.querySelectorAll('button:enabled, summary, [tabindex="0"]'))
          .filter(el=>el.getClientRects().length&&getComputedStyle(el).visibility==='visible');
        if(!focusable.length)return;
        const edge=e.shiftKey?focusable[0]:focusable.at(-1);
        if(e.target===edge){
          e.preventDefault();(e.shiftKey?focusable.at(-1):focusable[0]).focus({preventScroll:true});
        }
      }else if(e.target===canvas&&e.key==='Enter'&&!e.repeat&&!inside&&!groundActive()){
        e.preventDefault();local('[data-scene=enter]')?.click();
      }else if(picker.contains(e.target)&&!e.altKey&&!e.ctrlKey&&!e.metaKey&&!e.shiftKey&&
        ['ArrowLeft','ArrowRight','Home','End'].includes(e.key)){
        e.preventDefault();e.stopPropagation();
        const index=halls.findIndex(r=>r.code===e.target.dataset.hall);
        const next=e.key==='Home'?0:e.key==='End'?halls.length-1:(index+(e.key==='ArrowLeft'?-1:1)+halls.length)%halls.length;
        choose(halls[next]);picker.children[next].focus({preventScroll:true});
      }
    },{signal:listeners.signal});
    // A tab switch or an app switch can swallow the keyup for a movement key.
    let restoreCanvas=false;
    window.addEventListener('blur',()=>{
      if(document.activeElement===canvas){restoreCanvas=true;canvas.blur();}
    },{signal:listeners.signal});
    window.addEventListener('focus',()=>{
      if(restoreCanvas&&document.activeElement===document.body&&!stage.dataset.error)canvas.focus({preventScroll:true});
      restoreCanvas=false;
    },{signal:listeners.signal});
    document.addEventListener('keydown',e=>{
      // A preparation click can temporarily disable the focused button,
      // leaving Escape on the document rather than inside the scene.
      if(groundPending&&e.key==='Escape'&&!e.defaultPrevented&&!e.isComposing&&
         !e.ctrlKey&&!e.metaKey&&!e.altKey&&!e.shiftKey&&
         (host.contains(e.target)||e.target===document.body||e.target===document)&&
         !document.querySelector('dialog[open]')){
        e.preventDefault();e.stopPropagation();
        if(!e.repeat){
          interruptGroundPrepare();
          if(document.activeElement===document.body||document.activeElement===groundToggle)
            groundToggle.focus({preventScroll:true});
        }
        return;
      }
      if(!host.classList.contains('fx-wide')||host.contains(e.target)||document.querySelector('dialog[open]'))return;
      if(e.key==='Escape'||e.key==='Tab'){
        e.preventDefault();e.stopPropagation();
        if(e.key==='Escape'){
          if(!e.repeat){
            if(inspection.hasPanel)inspection.close(true);
            else if(!crewCard.hidden)dismissCrew();
            else if(groundActive()&&!document.pointerLockElement&&(e.target===document.body||e.target===document))toggleOutdoorGround();
            else expand();
          }
        }else canvas.focus({preventScroll:true});
      }
    },{capture:true,signal:listeners.signal});
    document.addEventListener('visibilitychange',()=>{
      if(!document.hidden){syncPause();revealSelection();syncMouseButton();}
      else syncPpeCupboard(engine?.ppeCupboard);
    },{signal:listeners.signal});
    compactPause.addEventListener('change',placePause,{signal:listeners.signal});
    pause.addEventListener('focus',syncPause,{signal:listeners.signal});
    pause.addEventListener('pointerenter',syncPause,{signal:listeners.signal});
    // Some browsers report click as a MouseEvent even after pointerdown.
    // Keep actual mouse clicks distinct from touch and keyboard activation.
    let pausePointerType='',pauseChangedThisMount=false;
    pause.addEventListener('pointerdown',e=>{pausePointerType=e.pointerType;},{signal:listeners.signal});
    pause.addEventListener('pointercancel',()=>{pausePointerType='';},{signal:listeners.signal});
    const periodGroup=local('.fx-period');
    let periodPointer=null;
    periodGroup.addEventListener('pointerdown',event=>{
      const button=event.isTrusted&&event.target.closest('[data-period]');
      periodPointer=button?{button,type:event.pointerType}:null;
    },{signal:listeners.signal});
    periodGroup.addEventListener('pointercancel',()=>{periodPointer=null;},{signal:listeners.signal});
    host.addEventListener('click',event=>{
      const b=event.target.closest('button');if(!b||b.disabled)return;
      const {scene,period:key,hall,pin,angle,jump}=b.dataset;
      if(b.dataset.a==='refresh'&&stage.dataset.error&&b.closest('.fx-failure')){
        // A failed retry retains all disclosures. A working model has only one
        // reader, so restore just an unambiguous selection, never an old closed point.
        const open=new Set([...local('.fx-text-points').querySelectorAll('details[data-text-point][open]')].map(item=>item.dataset.textPoint));
        const key=open.size===1?open.values().next().value:null;
        const candidate=inside&&key&&rows[halls.indexOf(selected)]&&hazardsInScene(selected.code).some(point=>point.key===key);
        const anchor=candidate&&fallbackPoint?.code===selected.code&&fallbackPoint.key===key?fallbackPoint:null;
        const savedEye=fallbackPublicEye;fallbackPublicEye=null;
        const eye=savedEye?.code===selected.code&&savedEye.key===key&&savedEye.scope===(scope||'')&&
          savedEye.revision===roomRevision?savedEye.eye:null;
        const point=candidate&&!anchor?{code:selected.code,key,scope:scope||'',eye}:null;
        textRetry.set(state,{anchor,point,reading:{code:selected.code,scope:scope||'',open}});return;
      }
      if(scene==='read-w01'){
        if(b!==w01Shortcut||b.hidden||!canReadW01())return;
        if(stage.dataset.error){
          const item=local('.fx-text-points > [data-text-point=fume-hood]');
          if(item){
            item.open=true;
            const summary=item.querySelector('summary');
            summary?.focus({preventScroll:true});
            summary?.scrollIntoView({block:'nearest',inline:'nearest'});
          }
        }else{
          // Review the workpoint first; use the same card and scoped archive checks.
          // Opening it does not request a change of camera or model position.
          returningEye=true;
          try{inspect('fume-hood',b);}
          finally{returningEye=false;}
        }
        return;
      }
      if(b.dataset.walkStart){inspect(b.dataset.walkStart,b,true);return;}
      if(b.dataset.inspect){inspect(b.dataset.inspect,b);return;}
      if(scene==='text-inspection'){
        if(!loadingHelp.hidden&&!loading.hidden&&stage.hasAttribute('aria-busy')){
          if(event.isTrusted&&!inside&&!groundActive())readOverviewText();
          else failure(true,event.isTrusted);
        }
        return;
      }
      if(scene==='read-inspection-text'){
        if(engine&&!textSwitch.hidden&&!stage.hasAttribute('aria-busy')){
          if(event.isTrusted&&!inside)readOverviewText();
          else failure(true,event.isTrusted);
        }
        return;
      }
      if(scene==='crew-close'){dismissCrew();return;}
      if(b.matches('.fx-task[data-a=record][data-kind=actions]')){
        const id=Number(b.dataset.id);
        if(rows[halls.indexOf(selected)]?.pending?.some(row=>row.id===id))
          rememberTask?.(b,{id,code:selected.code,inside,scroll:info.closest('.fx-inspector').scrollTop,
            text:chosenTextThisMount?readingLedgerSource()?.text:null,
            eye:inside?engine?.captureEye(selected.code)??null:null,angle:inside?engine?.selectedAngle??null:null,
            thirdPerson:engine?.thirdPerson===true});
        return; // The ordinary authorized case workspace still owns the task.
      }
      if(b.dataset.kind==='employees'&&b.dataset.a==='record'){
        const slot=Number(b.dataset.crewIndex??b.closest('[data-crew-slot]')?.dataset.crewSlot);
        const p=currentPerson(slot);
        if(!p||p.id!==Number(b.dataset.id)){
          event.stopPropagation();
          if(crewKeyboardSource&&crewCard.contains(b))dismissCrew();else clearCrew();
          return;
        }
        const list=local('.fx-roster'),crewIds=crewList().slice(crewOffset,crewOffset+crewLimit).map(person=>person.id);
        rosterReturn.set(state,{hallCode:selected.code,id:p.id,group:crewOffset,crewIds,
          fromCard:crewCard.contains(b),listOpen:list?.open===true,scrollTop:list?.querySelector('ol')?.scrollTop??0,
          eye:inside?engine?.captureEye(selected.code)??null:null,angle:inside?engine?.selectedAngle??null:null,thirdPerson:engine?.thirdPerson===true});
        return; // Delegate to the same authorized record viewer as the employee ledger.
      }
      if(b.hasAttribute('data-crew-focus')){
        focusPerson(Number(b.dataset.crewFocus),true,event.isTrusted&&event.detail===0&&document.activeElement===b?b:null);
        return;
      }
      if(jump){
        const row=rows[halls.indexOf(selected)];
        if(row){
          const checkKey=b.dataset.checkDue;
          const check=jump==='employees'&&['overdue','soon'].includes(checkKey)&&row.checks?.[checkKey]>0;
          if(checkKey&&(!check||modelRecord))return;
          if(check&&getToday()!==today){
            const block=b.closest('.fx-check-handoff'),status=block.querySelector('.fx-check-expired');
            block.querySelector('.fx-facts').hidden=true;
            const note=block.querySelector('.fx-check-basis');if(note)note.hidden=true;
            status.hidden=false;status.querySelector('button').focus();
            return;
          }
          let origin=jump==='hazards'||jump==='actions'||check?readingLedgerSource():null;
          if((jump==='hazards'||jump==='actions'||check)&&!stage.dataset.error&&!stage.hasAttribute('aria-busy')&&!groundPending&&
             canvas.dataset.ready===(inside?selected.code:'outside')){
            const fromGround=groundActive();
            const ground=fromGround&&!staffOptIn&&!trafficOptIn?engine?.captureLedgerGround():null;
            origin={code:selected.code,inside,view:preset,period,ground,fromGround,
              eye:inside?engine?.captureEye(selected.code)??null:null,
              angle:inside?engine?.selectedAngle??null:null,thirdPerson:engine?.thirdPerson===true};
          }
          // A temporary department ledger must not narrow the outdoor map
          // on return. This is a view filter, never a new record association.
          if(jump==='hazards'&&!inside&&origin){
            origin.priorOutdoorScope=scope||'';
            const aspect=origin.fromGround===false&&!modelRecord?engine?.namedYardAspect(selected):null;
            if(Number.isFinite(aspect)&&typeof WeakRef==='function')origin.namedYard={aspect,owner:new WeakRef(data)};
          }
          if(jump==='actions'&&origin){
            origin.priorActionsScope=scope||'';
            if(origin.text)origin.text.actions=true;
            else if(inside&&origin.eye&&engine?.manuallyPaused===true)origin.manuallyPaused=true;
          }
          if(check)origin={...(origin||{code:selected.code,inside,view:preset,period}),
            check:{key:checkKey,scroll:info.closest('.fx-inspector').scrollTop,priorScope:scope||''}};
          open(selected.name,jump,jump==='employees'?{status:'active',...(check?{check:checkKey}:{})}:null,origin);
        }
        return;
      }
      if(hall||pin){
        const item=halls.find(item=>item.code===(hall||pin));
        const openText=hall&&picker.contains(b)&&event.isTrusted&&event.detail===0&&document.activeElement===b&&
          stage.dataset.error&&!stage.hasAttribute('aria-busy')&&selected!==item&&!!rows[halls.indexOf(item)];
        choose(item);
        // Arrow keys continue to compare rooms in place. Explicit keyboard
        // activation can enter a newly selected, currently readable text room.
        if(openText){textRoomOrigin=b;textHeading.focus();}
        return;
      }
      if(scene==='previous'||scene==='next'){
        choose(halls[(halls.indexOf(selected)+(scene==='next'?1:-1)+halls.length)%halls.length]);return;
      }
      if(key){
        const usingMouse=event.isTrusted&&event.detail>0&&
          (event.pointerType||(periodPointer?.button===b?periodPointer.type:''))==='mouse';
        periodPointer=null;
        state.hallLight=period=key;mark('period',period);stage.dataset.light=period;
        if(engine&&!stage.dataset.error&&!stage.hasAttribute('aria-busy')){
          engine.period(period);
          // Mouse visitors can keep walking after changing the light. Keep
          // keyboard and touch users on the controls they deliberately used.
          if(usingMouse&&(inside||groundActive())&&acceptsSceneInput()&&
             canvas.dataset.ready===(inside?selected.code:'outside'))canvas.focus({preventScroll:true});
        }
        return;
      }
      // Leaving a loading workshop must remain possible before the first
      // frame (including when the engine module has not arrived yet).
      if(scene==='outside'){switchInside(false);return;}
      // The layout toggle is already visible while the renderer imports.
      if(scene==='expand'&&!stage.dataset.error){expand();return;}
      // This layout choice can be made before the first model frame.
      if(scene==='labels'){
        if(stage.dataset.error||inside||groundActive())return;
        showLabels=!showLabels;local('.fx-tags').hidden=!showLabels;
        b.setAttribute('aria-pressed',String(showLabels));return;
      }
      if(!engine||stage.dataset.error)return;
      if(scene==='ground'){toggleOutdoorGround();return;}
      if(scene==='mouse-look'){enterMouseLook();return;}
      // Reduce motion before the model appears rather than silently
      // ignoring an enabled Pause button until painting has finished.
      if(scene==='pause'){
        const usingMouse=event.detail>0&&(event.pointerType||pausePointerType)==='mouse';
        pausePointerType='';
        pauseChangedThisMount=true;engine.freeze(!engine.paused);syncPause();
        // This button pauses scene animation, not the user's walking.
        if(usingMouse&&inside&&acceptsSceneInput()&&canvas.dataset.ready===selected.code)canvas.focus({preventScroll:true});
        return;
      }
      if(groundActive()&&scene==='enter')return;
      if(!cameraToolsReady())return;
      if(scene==='ppe-cupboard'){
        if(ppeAllowed('B1')&&b.getAttribute('aria-disabled')!=='true')engine.operatePpeCupboard();
        syncPpeCupboard(engine.ppeCupboard);return;
      }
      if(angle||['reset','forward','backward'].includes(scene)){clearCrew();inspection.close();}
      if(angle){
        clearStepHelp();mark('angle',null);engine.preset(angle);
        // Pointer users can resume walking after a preset; keyboard users
        // keep the button focused so they can continue through the toolbar.
        if(inside&&event.detail>0)canvas.focus({preventScroll:true});
      }
      if(scene==='reset'){clearStepHelp();engine.preset('robot');}
      if(scene==='perspective'&&engine.toggleWalkCamera()&&event.detail>0&&!inspection.hasPanel)canvas.focus({preventScroll:true});
      if(scene==='align'&&inside&&engine.align()){
        clearStepHelp();
        if(event.detail>0&&!inspection.hasPanel)canvas.focus({preventScroll:true});
      }
      if(scene==='up'||scene==='down')engine.zoom(scene==='up'?.78:1.28);
      if(scene==='forward'||scene==='backward'){
        let posture=null;
        const stopped=engine.walk(scene==='forward'?1:-1,reason=>{posture=reason;})===false;
        const note=local('.fx-foot > span');
        if(inside&&stopped){
          const feedback=stepPostureHelp[posture]??stepHelp;
          if(note.textContent!==feedback)note.textContent=feedback;
        }else clearStepHelp();
      }
      if(event.detail>0&&(inside||groundActive())&&!inspection.hasPanel&&
        ['forward','backward','up','down','reset'].includes(scene))canvas.focus({preventScroll:true});
      if(scene==='enter')switchInside(true);
    },{signal:listeners.signal});
    renderPanel();
    const active=document.activeElement;
    if(taskResume?.code===selected.code&&taskResume.inside===inside&&rows[halls.indexOf(selected)]&&
       (active===host||active===document.querySelector('#main')||active===document.body)){
      const pane=info.closest('.fx-inspector');
      // A refreshed task may have left the pending list. Do not restore a
      // stale row or claim it closed; use the current room's task-list link.
      const focus=local(`.fx-task[data-id="${taskResume.id}"]`)||local('[data-jump=actions]');
      if(focus){
        pane.scrollTop=taskResume.scroll;
        focus.focus({preventScroll:true});focus.scrollIntoView({block:'nearest'});
        taskEyeReturn={...taskResume,focus};
      }
    }
    const anchor=rosterReturn.get(state);
    rosterReturn.delete(state);
    if(anchor?.hallCode===selected.code){
      const row=local(`.fx-person[data-id="${anchor.id}"]`);
      const slot=Number(row?.closest('[data-crew-slot]')?.dataset.crewSlot);
      if(row&&currentPerson(slot)?.id===anchor.id){
        const listIds=crewList();
        if(anchor.group<listIds.length)crewOffset=anchor.group;
        const sameCrew=anchor.crewIds.length===Math.min(crewLimit,listIds.length-crewOffset)&&
          anchor.crewIds.every((id,i)=>listIds[crewOffset+i]?.id===id);
        const listBox=row.closest('ol'),list=row.closest('details');
        list.open=anchor.listOpen||!anchor.fromCard;
        listBox.scrollTop=anchor.scrollTop;
        const focusFallback=list.open?row:canvas;
        focusFallback.focus({preventScroll:true});
        if(!anchor.fromCard)row.scrollIntoView({block:'nearest'});
        crewOrigin={...anchor,slot,row,listBox,list,focusFallback,group:crewOffset,sameCrew};
      }
    }
    const dispose=()=>{alive=false;cancelGroundPrepare();releaseMouseLook();staffPrompt?.remove();staffStyle?.remove();stopLoadingHelp();cancelAnimationFrame(frame);sizeObserver.disconnect();pinObserve.disconnect();listeners.abort();
      try{engine?.destroy();}finally{releasePendingContext();}};
    dispose.refreshTaskDeadlineDay=refreshTaskDeadlineDay;
    dispose.checkTextForRefresh=control=>{
      if(!chosenTextThisMount||textRetry.has(state)||
        (control!==local('.fx-check-expired:not([hidden]) [data-a=refresh]')&&
         !control?.matches('.deskbar [data-a="refresh"],[data-mobile-refresh]')))
        return null;
      const source=readingLedgerSource();
      return source&&{code:source.code,...source.text};
    };
    if(textResume?.code===selected.code&&rows[halls.indexOf(selected)]){
      failure(textResume.chosen,textResume.chosen);
      stage.scrollTop=textResume.scroll;
      if(checkResume)restoreCheckReturn();
      else if(postResume)restorePostReturn(true);
      else if(document.activeElement===host||document.activeElement===document.body){
        const item=textResume.point&&[...local('.fx-text-points').children].find(node=>node.dataset.textPoint===textResume.point);
        const actionSource=textResume.actions&&local('.fx-info [data-jump=actions]');
        const target=actionSource||item?.open&&item.querySelector('[data-text-ledger]')||
          item?.querySelector('summary')||local('.fx-info [data-jump=hazards]');
        (target||local('.fx-failure h2')).focus();
      }
      return dispose;
    }
    if(!retry&&returnPoint?.chosenText===true&&returnPoint.code===selected.code){
      const point=hazardsInScene(selected.code).find(item=>item.key===returnPoint.key);
      if(matchSceneHazard(point,selected,currentHazards(true))?.id===returnPoint.id){
        // Retain the explicit choice while following and returning from
        // authorized records in this text inspection. Never persist it or
        // override a user's explicit retry of the 3D view.
        returnPoint={...returnPoint,chosenText:false};
        failure(true,true);
        return dispose;
      }
    }
    if(factoryTextAfterScope&&!inside&&!modelRecord&&!retry&&!returnPoint&&!recordPoint&&
       !textResume&&!taskResume&&!groundResume&&!indoorResume&&!checkResume&&!postResume&&!hazardListResume){
      readOverviewText();
      return dispose;
    }
    if(factoryTextDirect&&!retry&&!modelRecord&&inside&&selected.code==='A2'&&demoAccess(data)&&(!scope||scope===selected.name)){
      // Workbench explicitly selected the text-only reader. Do not import
      // three.js, create a renderer, or start the geometry build.
      failure(true,true);
      return dispose;
    }
    // Every other entry (including an explicit retry) now owns a 3D attempt.
    syncInspectionMode('3d');
    showLoadingHelp();
    const probedContext=probeFactoryWebGL2(canvas);
    if(probedContext===false){
      // Nothing beyond the text reader has been imported. Use the same
      // recoverable failure path, including its explicit 3D retry.
      failure();
      return dispose;
    }
    pendingContext=probedContext??null;
    const coursePermitted=code=>{
      const office=halls.find(item=>item.code===code);
      return !!office&&['A1','A3','B1','B2'].includes(code)&&alive&&host.isConnected&&demoAccess(data)&&
        !(scope&&scope!==office.name)&&!!rows[halls.indexOf(office)];
    };
    const optionalStaff=staffOptIn?import('./factory-staff-course-runtime.js').then(async staff=>{
      const getOptional=async(code,load,key)=>{
        if(!coursePermitted(code))return null;
        try{
          const model=await load();
          return coursePermitted(code)?model[key]:null;
        }catch(err){
          console.warn(code+' 示意人员门未加载；保留原门。',err);return null;
        }
      };
      const [b2Model,a3Model]=await Promise.all([
        getOptional('B2',()=>import('./factory-b2-course-door.js'),'b2TeachingPortal'),
        getOptional('A3',()=>import('./factory-a3-course-door.js'),'a3TeachingPortal')
      ]);
      return {...staff,b2Model,a3Model};
    }).catch(err=>{
      console.warn('课程人员门未加载；保留原有场景。',err);return null;
    }):Promise.resolve(null);
    // Private test view, dataset scoped; the normal app never requests these modules.
    const trafficOptIn=new URLSearchParams(location.search).get('traffic-preview')==='1'&&demoAccess(data);
    // Per-preview query only: no persisted preference, network feature or access grant.
    const warmupQuery=new URLSearchParams(location.search).getAll('yard-warmup');
    const yardWarmup=warmupQuery.length===1&&warmupQuery[0]==='1'&&
      (location.hostname==='127.0.0.1'||location.hostname==='localhost')&&demoAccess(data);
    const optionalTraffic=trafficOptIn?import('./factory-road-visual-fleet.js').catch(err=>{
      console.warn('室外交通课设预览未加载。',err);return null;
    }):Promise.resolve(null);
    Promise.all([import('./factory-engine.js'),optionalStaff,optionalTraffic]).then(([{createEngine},staff,road])=>{
      if(!alive||!host.isConnected||stage.dataset.error)return;
      const courseAllowed=code=>!!staff&&coursePermitted(code)&&(code!=='B2'||!!staff.b2Model)&&(code!=='A3'||!!staff.a3Model);
      guideDoorAvailable=code=>code==='A2'||courseAllowed(code);
      engine=createEngine(canvas,halls,{project,projectInside,pick:choose,pickCrew,lost:failure,ready,
        animationPreferenceChanged:syncPause,
        pcMovement:fineMouse.matches,yardWarmup,sceneLoadQueued:()=>!!frame,
        roadTrafficFactory:road?road.createDistrictTraffic:null,
         wantsB2ZoneProjection:()=>inside&&selected.code==='B2'&&inspection.showPoints&&
           (!inspection.selectedPoint||inspection.selectedPoint.key==='fork-noise'),
       staffRuntimeFactory:staff?(T,h,ctx)=>staff.createStaffRuntime(T,h,{...ctx,b2Model:staff.b2Model,a3Model:staff.a3Model}):null,
        courseAllowed,acceptsSceneInput,
        acceptsMouseLook:()=>mousePhase==='on'&&canMouseLook()&&document.activeElement===canvas,
        ppeCupboardMount:ppeMount,ppeCupboardAllowed:ppeAllowed,ppeCupboardState:syncPpeCupboard,
        staffCourseDraw(){staffPrompt?.update();},
        allowStaffPortal(request){
          if(!courseAllowed(request.code)||stage.dataset.error||stage.hasAttribute('aria-busy')||groundPending||
           document.querySelector('dialog[open]')||inspection.hasPanel)return null;
          if(request.source==='hall'&&(!inside||selected.code!==request.code))return null;
          if(request.source==='yard'&&(inside||!groundActive()))return null;
          const dept=halls.find(item=>item.code===request.code),roster=rows[halls.indexOf(dept)]?.roster;
          return {crewCount:roster?Math.min(crewLimit,roster.length):null};
        },
        staffPortalBlocked(reason){
          const text=local('.fx-foot > span');
          if(text)text.textContent=staffPortalFeedback=reason??'这扇示意门对面暂不能站立，请后退一步。';
        },
        staffPortalFeedbackCleared(){
          const text=local('.fx-foot > span'),old=staffPortalFeedback;staffPortalFeedback='';
          if(!alive||!old||text?.textContent!==old)return;
          if(inside)text.textContent=indoorUsage();
          else syncGroundHelp(true);
        },
        didCrossStaffPortal(request,dept){
          if(!alive||!courseAllowed(dept.code))return;
          state.indoor=inside=request.destination==='hall';
          selected=dept;state.hallCode=dept.code;state.hallView=preset='robot';
          showCommittedPortal();
        },
        allowA2Portal(request){
          const a2=halls.find(item=>item.code==='A2');
          if(!a2||!alive||stage.dataset.error||stage.hasAttribute('aria-busy')||groundPending||
            (scope&&scope!==a2.name)||document.querySelector('dialog[open]'))return null;
          if(request.source==='inside'&&(!inside||selected.code!=='A2'))return null;
          if(request.source==='outside'&&(inside||!groundActive()))return null;
          const roster=rows[halls.indexOf(a2)]?.roster;
          return {crewCount:roster?Math.min(crewLimit,roster.length):null};
        },
        a2PortalBlocked(reason){
          if(!alive)return;
          const text=local('.fx-foot > span');
          a2PortalFeedback=scope&&scope!==entryKey.A2[0]?
            '当前授权范围不含焊接车间。可退回鸟瞰查看示意。':
            reason??'A2-02 对面暂不能站立，后退一步再尝试。';
          if(text)text.textContent=a2PortalFeedback;
        },
        portalPostureHint:syncPortalPostureHint,
        a2PortalFeedbackCleared(){
          const text=local('.fx-foot > span'),old=a2PortalFeedback;a2PortalFeedback='';
          if(!alive||!old||text?.textContent!==old)return;
          if(inside)text.textContent=indoorUsage();
          else syncGroundHelp(true);
        },
        didCrossA2Portal(request,a2){
          state.indoor=inside=request.destination==='inside';
          selected=a2;state.hallCode=a2.code;
          state.hallView=preset='robot';
          showCommittedPortal();
        },
        walkCameraChanged:syncWalkCamera,
        manualWalk:()=>mark('angle',null),
        angleState(code,key,status,requested){
          if(!inside||!alive||stage.dataset.error||stage.hasAttribute('aria-busy')||
             selected.code!==code||canvas.dataset.ready!==code)return;
          mark('angle',key);
          const held=status==='blocked-start'&&!!key; // The engine rechecked the exact previous preset.
          if((status==='selected'&&key!=='back')||held)state.hallView=preset=key;
          else if(status==='idle'||status.startsWith('blocked'))state.hallView=preset='robot';
          syncFactoryLink();
          const dockRoute=code==='A2'&&requested==='dock';
          local('.fx-foot span').textContent=dockRoute&&status==='blocked-start'?
            '装卸口在 A2-02 卷帘旁。先沿通道绕过护栏，靠近卷帘再试。':dockRoute&&status==='blocked-during'?
            '已在障碍前停下。等通道腾出，或靠近 A2-02 卷帘再试。':status==='blocked-start'?
            '直线路径受阻，站位不变。可沿通道走近再试。':status==='blocked-air'?
            '落地后再切换站位。':status==='blocked-low'?
            '先站直再切换站位。':status==='blocked-during'?
            '视角在障碍前停下。可沿通道走近再试。':
            status==='selected'&&key==='dock'&&a2WayBack()?dockApronHelp:
            status==='selected'&&key==='back'&&a2WayBack()?
            (engine?.captureEye(code)?.[2]>=selected.d*.5?
              '已朝 A2-02 转身，站位不变。先沿当前方向走回门内，再转身从卷帘中央走到室外；也可返回鸟瞰。':
              '已朝 A2-02 转身，站位不变。模型内沿通道走回卷帘口。'):indoorUsage();
        },
        indoorStopped(reason){
          const note=local('.fx-foot > span');
          if(!reason){
            if(inside&&indoorStopMessage&&note.textContent===indoorStopMessage)note.textContent=indoorUsage();
            indoorStopMessage='';return;
          }
          if(!alive||!inside||!host.isConnected||stage.dataset.error||stage.hasAttribute('aria-busy')||
             note.textContent!==indoorUsage())return;
          indoorStopMessage=indoorStoppedCopy[reason];
          if(indoorStopMessage)note.textContent=indoorStopMessage;
        },
        groundStopped(value){
          if(!alive||inside||!groundActive()||stage.dataset.error||groundPending)return;
          const note=local('.fx-foot > span');
          // A specific door/transition report always takes precedence.
          if(value&&note.textContent===shownGroundHelp)note.textContent=groundStoppedCopy;
          else if(!value&&note.textContent===groundStoppedCopy)syncGroundHelp(true);
        },
        groundHeading(name){
          if(!alive||inside||!groundActive()||stage.dataset.error)return;
          groundHeading.querySelector('strong').textContent=name;
          groundHeading.hidden=false;
        },
        heading(code,name){
          if(!alive||!inside||code!==selected.code)return;
          align.querySelector('small').textContent=name;
          align.setAttribute('aria-label','原地对齐通道，当前'+name);
        }});
      pendingContext=null; // The live renderer now owns the shared context.
      if(staff&&engine.staffSession&&typeof engine.getStaffHandle==='function'&&typeof engine.getStaffContext==='function'){
        staffStyle=document.createElement('link');staffStyle.rel='stylesheet';staffStyle.href='./factory-staff-course-prompt.css';
        document.head.append(staffStyle);
        const cameraContext=handle=>stage.dataset.error||stage.hasAttribute('aria-busy')||
           !alive||!host.isConnected||document.querySelector('dialog[open]')||inspection.hasPanel?
          null:engine.getStaffContext(handle);
        staffPrompt=staff.mountStaffCoursePrompt({stage,canvas,session:engine.staffSession,
          activeHandle:()=>engine.getStaffHandle(),cameraContext});
      }
      load();
    }).catch(err=>{
      if(!alive||!host.isConnected||stage.dataset.error)return;
      console.error('渲染器未能启动',err);failure();
    });
    return dispose;
  }

export {mountFactory};
