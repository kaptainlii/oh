import {createIntakeWorkspace} from './intake-workspace.mjs';
import {createCaseWorkspace, renderRecordAudit} from './case-workspace.mjs';
import {openRoster} from './roster-ui.js';
import {positionOptions} from './intake-operation.mjs';
import {matchRecordSceneLocation} from './factory-hazards.js';
import {createHazardMeasurements} from './hazard-measurements.mjs';
'use strict';
const pilotMode=document.documentElement?.dataset?.deployment==='enterprise';
const $=(q,root=document)=>root.querySelector(q), app=$('#app');
const h=x=>String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const icon=( name )=>'<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round">'+({
 factory:'<path d="m12 2 9 5v10l-9 5-9-5V7zM3 7l9 5 9-5m-9 5v10M7.5 4.5l9 5"/>',
 home:'<rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/>',
 people:'<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20v-1.3a5.2 5.2 0 0 1 5.2-5.2h2.6a5.2 5.2 0 0 1 5.2 5.2V20M16 5a3.5 3.5 0 0 1 0 6.5m2 2.5a5 5 0 0 1 3.5 5.5"/>',
 health:'<path d="M4 3v5a5 5 0 0 0 10 0V3m-8 0H4m8 0h2M9 13v2a5 5 0 0 0 10 0v-1"/><circle cx="19" cy="11" r="2.5"/>',
 hazards:'<path d="M10 4 2 18a2 2 0 0 0 2 3h16a2 2 0 0 0 2-3L14 4a2.3 2.3 0 0 0-4 0ZM12 9v4m0 4h.01"/>',
 actions:'<path d="M13 4H5a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h13a2 2 0 0 0 2-2v-6M8 11l4 4L21 5"/>',
 calendar:'<rect x="3" y="5" width="18" height="16" rx="2.5"/><path d="M7 3v4m10-4v4M3 10h18M8 15h3m3 0h2"/>',
 clipboard:'<rect x="8" y="2.5" width="8" height="4" rx="1.5"/><path d="M8 4H6a2 2 0 0 0-2 2v13a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V6a2 2 0 0 0-2-2h-2M8 11h8m-8 5h5"/>',
 stats:'<path d="M3 3v16a2 2 0 0 0 2 2h16M8 16v-5m5 5V5m5 11V8"/>',
 plus:'<path d="M4 12h16M12 4v16"/>', down:'<path d="m6 9 6 6 6-6"/>',
 menu:'<path d="M3 5h18M3 12h18M3 19h18"/>',
 user:'<circle cx="12" cy="8" r="4"/><path d="M4 21a8 7 0 1 1 16 0"/>',
 lock:'<rect x="5" y="10" width="14" height="11" rx="2.5"/><path d="M8 10V7a4 4 0 0 1 8 0v3M12 14v3"/>',
 eye:'<path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12Z"/><circle cx="12" cy="12" r="3"/>',
 hide:'<path d="M3 3l18 18M9 5.5a10 10 0 0 1 3-.5c6.5 0 10 7 10 7a22 22 0 0 1-3 4M5 8a19 19 0 0 0-3 4s3.5 7 10 7c1.6 0 3-.4 4-1M10 10a3 3 0 0 0 4 4"/>',
 building:'<rect x="4" y="3" width="11" height="18" rx="1.5"/><path d="M15 9h4a1 1 0 0 1 1 1v11h-6M8 7h3m-3 4h3m-3 4h3"/>',
 help:'<circle cx="12" cy="12" r="9"/><path d="M9 9a3 3 0 0 1 6 0c0 2-3 2-3 5m0 3h.01"/>',
 shield:'<path d="M12 3l7 3v6c0 4-3 7-7 9-4-2-7-5-7-9V6l7-3Z"/><path d="M8 12h2l1.4-3 1.7 6 1.3-3H16"/>',
 search:'<circle cx="10.8" cy="10.8" r="5.8"/><path d="m15 15 4 4"/>',
 refresh:'<path d="M18.7 8A7.8 7.8 0 1 0 19 15M19 4v4h-4"/>',
 exit:'<path d="M9 5H5v14h4M10 12h10m-4-4 4 4-4 4"/>',
 next:'<path d="m9 6 6 6-6 6"/>',back:'<path d="m14 6-6 6 6 6"/>',arrow:'<path d="M4 12h15m-5-5 5 5-5 5"/>',
 clock:'<circle cx="12" cy="12" r="8"/><path d="M12 8v4l2.5 1.6"/>', audit:'<path d="M6 5h12v14H6zM9 9h6m-6 3h6m-6 3h3"/>'}
 [name]||'')+'</svg>';
const fmtDate=new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Shanghai'}),fmtClock=new Intl.DateTimeFormat('zh-CN',{timeZone:'Asia/Shanghai',hour:'2-digit',minute:'2-digit',second:'2-digit',hourCycle:'h23'});
const tz=()=>fmtDate.format(new Date()), clock=()=>fmtClock.format(new Date());
const clockMarkup=()=>[...clock()].map(c=>c===':'?'<span class="clock-colon">:</span>':'<span class="clock-cell"><span>'+c+'</span></span>').join('');
function markAgedDate(day){
 const hint=$('[data-date-kind]');
 if(!hint)return;
 const shown=hint.dataset.dateKind==='home' ? $('.work-context time')?.dateTime :
   hint.dataset.dateKind==='schedule' ? hint.dataset.scheduleAsOf : mountedStats?.getSnapshot()?.today;
 const expired=Boolean(shown&&shown!==day);
 if(hint.hidden===expired)hint.hidden=!expired;
}
function syncReminderDay(day=tz()){
 if(data)window.OHDesk?.refreshReminderDay?.(day,()=>({alerts:queueView(day).pending,today:day,btn,h,icon,data,reminderLastKnown}));
}
function tickClock(){
 const item=$('[data-clock]');if(!item)return;
 const day=tz(),val=clock();
 markAgedDate(day);
 syncReminderDay(day);
 refreshDatedLedger(day);
 if(item.dataset.day!==day){
   if(caseActive)caseUI?.refreshDeadlineDay?.(day);
   disposeFactory?.refreshTaskDeadlineDay?.(day);
 }
 if(planUI&&!waiting&&!caseActive&&!$('dialog[open]'))planUI.refreshListDate?.(day);
 if(item.dataset.now===val&&item.dataset.day===day)return;
 const prev=item.dataset.now||val;
 item.dateTime=day+'T'+val+'+08:00'; item.dataset.now=val; item.dataset.day=day;
 const digits=val.replaceAll(':',''), before=prev.replaceAll(':','');
 item.querySelectorAll('.clock-cell').forEach((cell,i)=>{
  if(digits[i]===before[i])return;
  const next=document.createElement('span');
  next.textContent=digits[i]; next.classList.add('clock-change'); cell.replaceChildren(next);
 });
}
function startClock(){
 tickClock(); setTimeout(startClock,1020-Date.now()%1000);
}
const labels={measurements:'危害检测',factory:'三维厂区',positions:'岗位人员',schedule:'工作日程',open:'待处理',in_progress:'处理中',closed:'已办结',normal:'正常',review:'需复查',restriction:'岗位限制',periodic:'在岗期间',entry:'上岗前',exit:'离岗时',active:'在岗',inactive:'离岗',high:'高',medium:'中',low:'低',overdue:'已逾期',today:'今日到期',future:'以后到期',employees:'员工档案',hazards:'岗位危害',exams:'实际检查',plans:'应检计划',actions:'处置任务',audit:'操作日志'};
const lab=v=>labels[v]||v||'—';
const areas={measurements:{title:'危害检测',items:[]},home:{title:'工作台',items:[]},people:{title:'人员与现场',items:['employees','hazards']},health:{title:'职业监护',items:['exams','plans']},actions:{title:'异常处置',items:['actions']}};
const description={employees:'按当前档案查找人员和岗位。',hazards:'按现有部门和岗位登记、查看相关危害。',exams:'检查、告知与签收分别核对。',plans:'计划冻结名单，并关联已有检查记录。',actions:'按待处理状态和到期时间核对任务。',audit:'在此核对真实操作留痕。'};
const sortDue=(a,b)=>(a.due_date||'9999').localeCompare(b.due_date||'9999')||a.id-b.id;
const stub = {scheduleDay:'',months:12,statsOrigin:null,dueOn:'',board:'tasks',sort:null,area:'home',module:null,scope:'all',department:'',showAllTasks:false,planId:0,planView:null,ledgerFilter:null,drill:null,statsSnapshot:null,statsDepartment:'',select:0,page:1,search:'',record:null,trail:[]};
const employeeReadbacks=new Set(); // Confirmed employee writes awaiting a verified read, in this login only.
const planRegistrationReceipts=new Map(); // Confirmed exam IDs awaiting readback, in this login only.
let state={...stub}, data=null, waiting=false, statusMsg='',mountedStats=null,homeSnapshot=null,finishHomePrint=null,caseUI=null,caseActive=false,caseExitAnchor=null,planUI=null,hazardUI=null,intakeUI=null,dataGeneration=0;
function clearCase(){caseUI?.destroy();caseUI=null;caseActive=false;caseExitAnchor=null;}
function clearIntake(){intakeUI?.destroy();intakeUI=null;}
function clearPlan(){
 if(planUI)window.OHDesk?.dismissFeedback?.('plan-refresh');
 planUI?.destroy();planUI=null;
}
function refreshActiveDrill(next){
 const prior=state.drill,stats=window.OHMonitoringLedger;
 if(!prior){state.statsSnapshot=null;return;}
 // Recompute the selected partition after an explicit refresh or confirmed write,
 // without broadening it. Returned rows still belong to the current authorization.
 const snapshot=stats?.buildSnapshot(next,{department:prior.department,today:tz()});
 state.statsSnapshot=snapshot||null;state.statsDepartment=prior.department||'';
 const panel={employees:'checks',exams:'signatures',actions:'dispositions'}[prior.view];
 const unavailable=snapshot?.status!=='ready'||!snapshot.panels[panel]||
   (prior.view==='actions'&&prior.filter==='followup_due'&&
     stats.drillAvailable?.(snapshot,prior.view,prior.filter)!==true);
 state.drill=(snapshot&&stats.drillFor(snapshot,prior.view+'|'+prior.filter))||
   Object.freeze({...prior,label:unavailable?prior.label:snapshot.panels[panel].rows.find(row=>row.bucket===prior.filter)?.label??prior.label,
   asOf:snapshot?.today||tz(),expectedCount:unavailable?null:0,unavailable,matchesRecord:()=>false});
}
const reminderDays=()=>data?.rules?.active?.reminder_days||30;
let reminderLastKnown=false;
function setReminderLastKnown(value){
 reminderLastKnown=value;
 const cue=$('#alert-pop [data-reminder-last-known]');
 if(cue)cue.hidden=!value;
}
function receiveSnapshot(next,hasFullRead=true){
 if(hasFullRead)setReminderLastKnown(false);
 if(pilotMode&&next.user?.department)state.department=state.statsDepartment=next.user.department;
 dataGeneration++;data=next;homeSnapshot=null;refreshActiveDrill(next);
}
async function guardPlan({workbenchReturn=false}={}){
 const hint=planUI?.leaveStatus?.({includeSuspended:true});
 if(hint==='busy'){announce('正在处理计划，请等待回执。');return false;}
 if(hint!=='dirty')return true;
 const box=$('#switch-check');
 if(!box||box.open)return false;
 const detail=workbenchReturn&&planUI?.uncertainWrite?.()?'冻结结果尚未确认。离开后先在计划列表核对，不要重复创建。':'未保存的名单和关联设置会丢失。';
 box.innerHTML='<form class="flow" method="dialog"><h2 id="leave-title">要保留这份草稿吗？</h2><p>'+detail+'</p><footer><button class="btn" value="keep" autofocus>继续编辑</button><button class="btn primary" value="discard">放弃并离开</button></footer></form>';
 return new Promise(resolve=>{
   const form=box.querySelector('form'),owner=planUI,epoch=accountEpoch;
   const finish=leave=>{
     box.oncancel=null;
     form.onsubmit=null;
     box.close(leave?'discard':'keep');
     resolve(leave&&owner===planUI&&epoch===accountEpoch);
   };
   // Native close events are queued. A second quick attempt must never read
   // the first dialog's returnValue, or act on a different plan/account.
   form.onsubmit=event=>{event.preventDefault();finish(event.submitter?.value==='discard');};
   box.oncancel=event=>{event.preventDefault();finish(false);};
   box.showModal();
 });
}
let detachGuide;
let disposeReference,disposeFactory;
function clearStats(){disposeFactory?.();disposeFactory=null;disposeReference?.();disposeReference=null;detachGuide?.();detachGuide=null;mountedStats?.destroy();mountedStats=null;finishHomePrint?.();finishHomePrint=null;}
const emp=id=>allOf('employees').find(p=>p.id===id), examination=id=>allOf('exams').find(e=>e.id===id);
const sortExam=(a,b)=>b.exam_date.localeCompare(a.exam_date)||b.id-a.id;
const notice=id=>allOf('notices').find(n=>n.exam_id===id);
function noticeLabel(exam,lookup=notice){
 if(!exam)return '无关联检查';
 if(!Array.isArray(data?.notices))return '告知数据不可用';
 const n=lookup(exam.id);
 return n?.receipt_on?'已登记签收':n?'待登记签收':'未登记告知';
}
const person=r=>emp(examination(r.exam_id)?.employee_id);
const due=(r,day=tz())=>!r?.due_date?'unscheduled':r.due_date<day?'overdue':r.due_date===day?'today':'future';
const isAdmin=()=>data?.user?.role==='admin';
const restrictedScope=()=>Boolean(data?.user?.enterprise&&data.user.department);
const missingExamLabel=()=>restrictedScope()?'暂无可见检查':'暂无检查记录';
const allOf=k=>Array.isArray(data?.[k])?data[k]:[];
// A single explicit round-trip in memory, not a route, shareable URL, or record change.
const factoryRecordTrips=new WeakMap(),factoryHazardLedgers=new WeakMap(),factoryLedgerReturns=new WeakMap();
// The original return marker is keyed by the live shell route; factory and
// calendar cannot share a marker or keep one after leaving their route.
const factoryHomeTrips=new WeakMap(),bellCheckReturns=new WeakMap();
const factoryBookmark=/^#factory(?:\/(A[123]|B[12])(?:\/(arm|dock))?)?$/;
let renderedArea=null;
function replaceFactoryBookmark(enter){
 const url=new URL(window.location.href);
 if(enter ? !!url.hash : !factoryBookmark.test(url.hash))return;
 url.hash=enter?'factory':'';
 try{history.replaceState(history.state,'',url.href);}
 catch{/* Browser rate limits must not block workspace navigation. */}
}
// Only the existing factory bookmarks take over a clean workspace.
// UI bookmark updates use replaceState, so they do not run this handler.
const factoryHallScope=Object.freeze({A1:'机加工车间',A2:'焊接车间',A3:'涂装车间',B1:'装配车间',B2:'仓储物流部'});
function canOpenCourseA2(){
 const scope=selectedDepartment();
 return !pilotMode&&data?.capabilities?.factory===true&&!data.user?.enterprise&&
   (!scope||scope===factoryHallScope.A2);
}
const factoryHashBack=new WeakMap();
window.addEventListener('hashchange',event=>{
 if(!data||sessionPhase!=='workspace')return;
 const before=new URL(event.oldURL),now=new URL(event.newURL);
 if(now.href!==location.href||before.origin!==now.origin||before.pathname!==now.pathname||before.search!==now.search)return;
 const matched=factoryBookmark.exec(now.hash);
 const entry=matched&&(!matched[2]||matched[1]==='A2')?matched:null;
 const origin=factoryHashBack.get(state),scope=selectedDepartment();
 const back=state.area==='factory'&&origin?.href===now.href&&origin.epoch===accountEpoch;
 if(!entry&&!back)return;
 const decline=message=>{
   try{history.replaceState(history.state,'',before.href);}catch{/* Never discard the current work. */}
   announce(message);window.OHDesk?.feedback?.(message);
 };
 const archive=state.trail.length===1?state.trail[0]:null;
 // A direct archive opened from this factory bookmark is a read trip,
 // not an editor. Let Back reach the exact saved entry without rewriting it.
 const archiveBack=back&&origin.scope===scope&&data.capabilities?.factory===true&&
   state.record?.kind==='hazards'&&archive?.kind==='hazards'&&archive.id===state.record.id&&
   archive.action==='record'&&archive.finder===null&&!archive.record;
 if(waiting||((state.record||state.trail.length)&&!archiveBack)||caseActive||planUI||intakeUI||hazardUI||$('dialog[open]')){
   decline('已保留当前工作。请先结束当前操作，再打开三维链接。');return;
 }
 if(back){
   const sameScope=origin.scope===scope;
   state=sameScope?origin.route:{...stub,area:origin.route.area,module:origin.route.module,department:scope,statsDepartment:scope,trail:[]};
   statusMsg='';resetWorkspaceNavigation();refreshActiveDrill(data);
   render();window.scrollTo({top:sameScope?origin.scroll:0,behavior:'instant'});
   ($('#view-title')||$('#pw-heading')||$('#main'))?.focus({preventScroll:true});
   return;
 }
 // The current user and scope still own the existing factory renderer.
 // A pasted link never switches departments or opts into private features.
 if(data.capabilities?.factory!==true||(entry[1]&&scope&&scope!==factoryHallScope[entry[1]])){
   decline('当前范围无法直接打开这个三维入口，已保留当前页面。');return;
 }
 const previous=state.area==='factory'?origin:{route:state,href:before.href,scroll:window.scrollY,scope,epoch:accountEpoch};
 state={...stub,area:'factory',department:scope,hallCode:entry[1]||'A2',hallView:entry[2],indoor:!!entry[1],trail:[]};
 if(previous?.epoch===accountEpoch&&previous.scope===scope)factoryHashBack.set(state,previous);
 resetWorkspaceNavigation();statusMsg='';render();
 window.scrollTo({top:0});$('#factory-root')?.focus({preventScroll:true});
});
const factoryTaskSources=new WeakMap(),factoryTaskReturn=new WeakMap();
const sceneForRecord=r=>matchRecordSceneLocation(r,data,state.department||'',document.documentElement.dataset.deployment||'');
let liveAnnouncementKind='';
const announce=(text,kind='')=>{
 liveAnnouncementKind=kind;
 return $('#announce').textContent=text;
};
const btn=(a,txt,extra='',cls='btn')=>'<button type="button" class="'+cls+'" data-a="'+a+'" '+extra+'>'+txt+'</button>';
const staleDateHint=kind=>'<aside class="date-refresh" data-date-kind="'+kind+'" aria-label="日期已变化" hidden><span>北京时间已换日，当前仍显示原统计日期。</span>'+btn('refresh','读取今天的数据')+'</aside>';
const chip=(text,tone='')=>'<span class="pill" data-tone="'+tone+'">'+h(text)+'</span>';
const logo='<svg class="oh-mark" aria-hidden="true" viewBox="0 0 36 36" fill="currentColor"><path d="M12 1h9a3 3 0 0 1 3 3v8h-7L12 17V1Z"/><path opacity=".75" d="M35 12v9a3 3 0 0 1-3 3h-8v-7l-5-5h16Z"/><path d="M24 35h-9a3 3 0 0 1-3-3v-8h7l5-5v16Z"/><path opacity=".75" d="M1 24v-9a3 3 0 0 1 3-3h8v7l5 5H1Z"/></svg>';
const brand=()=>'<div class="brand"><span class="brand-mark">'+logo+'</span>职业健康管理系统</div>';
const rec=(k,id,txt)=>id?'<button class="text-action" type="button" data-a="record" data-kind="'+k+'" data-id="'+id+'">'+h(txt)+'</button>':'';
const summaryOutputStatus=snapshot=>window.OHMonitoringLedger?.summaryOutputStatus?.(snapshot)||'unavailable';
function snap(day=tz()){
 homeSnapshot=window.OHMonitoringLedger?.buildSnapshot(data,{today:day,department:state.department})??null;
 const p=homeSnapshot?.panels;
 return {ready:homeSnapshot?.status==='ready', summaryOutput:summaryOutputStatus(homeSnapshot), date:homeSnapshot?.today??tz(), active:p?.checks?.total??'—',
   signature:p?.signatures ? p.signatures.completion+' / '+p.signatures.total : '—',
   signatureNote:!p?.signatures?'告知数据不可用':p.signatures.total?'以检查为分母 · 份':'没有检查记录 · 无分母',
   task:p?.dispositions ? p.dispositions.completion+' / '+p.dispositions.total : '—'};
}
const sessionSignal='oh:tab:'+performance.timeOrigin;
let accountEpoch=0, sessionChannel=null, sessionPhase='initial', expectedUser=null;
const pendingRequests=new Set(), seenSessionSignals=new Set();
const authClock=()=>performance.timeOrigin+performance.now();
let loginIntent=performance.timeOrigin;
const sameAccount=(a,b)=>a?.username===b?.username&&a?.role===b?.role&&a?.department===b?.department&&!!a?.enterprise===!!b?.enterprise;
// Browser Reload can return to a plain course workspace, never a record,
// search, draft, modal, previous report partition, or authenticated session.
// Use only this history entry (no URL parameters or cross-tab storage).
const courseReloadKey='ohCourseReloadV1';
const courseReloadRoutes=Object.freeze({
 home:{area:'home',module:null},
 measurements:{area:'measurements',module:null},
 employees:{area:'people',module:'employees'},
 hazards:{area:'people',module:'hazards'},
 positions:{area:'people',module:'positions'},
 exams:{area:'health',module:'exams'},
 actions:{area:'actions',module:'actions'},
 schedule:{area:'schedule',module:null}
});
function courseDemoRole(snapshot){
 const u=snapshot?.user;
 return !pilotMode&&!u?.enterprise&&!u?.department&&['admin','viewer'].includes(u?.role)&&u.username===u.role?u.role:null;
}
function courseReloadScopeValid(snapshot,route,scope){
 if(typeof scope!=='string'||!Array.isArray(snapshot?.employees)||!Array.isArray(snapshot?.hazards))return false;
 if(scope==='')return true;
 const catalog=route==='positions'&&snapshot.user.role==='admin'&&Array.isArray(snapshot.registered_positions)?snapshot.registered_positions:[];
 return [...snapshot.employees,...snapshot.hazards,...catalog].some(row=>row?.department===scope);
}
function courseReloadRouteValid(snapshot,route,scope){
 if(typeof route!=='string'||!Object.hasOwn(courseReloadRoutes,route)||!courseReloadScopeValid(snapshot,route,scope))return false;
 if(route==='measurements')return measurementEntry(snapshot,scope);
 if(route==='positions')return !!window.OHPositions;
 if(route==='schedule')return !!window.OHSchedule;
 return (route!=='exams'||Array.isArray(snapshot.exams))&&(route!=='actions'||Array.isArray(snapshot.actions));
}
function setCourseReloadMarker(marker){
 try{
   const prior=history.state;
   if(prior!=null&&(typeof prior!=='object'||Array.isArray(prior)))return;
   if(!marker&&!Object.hasOwn(prior||{},courseReloadKey))return;
   if(marker&&JSON.stringify(prior?.[courseReloadKey])===JSON.stringify(marker))return;
   const next={...(prior||{})};
   if(marker)next[courseReloadKey]=marker;
   else delete next[courseReloadKey];
   history.replaceState(Object.keys(next).length?next:null,'');
 }catch{/* Reload should still open the normal login/workspace if storage is blocked. */}
}
function rememberCourseReload(){
 const role=courseDemoRole(data),scope=state.department;
 const standalone=!state.record&&!state.trail.length&&!caseActive&&!intakeUI&&!hazardUI&&!planUI&&!state.drill&&!state.statsOrigin&&
   !factoryHazardLedgers.has(state)&&!location.hash;
 const route=role&&standalone?Object.keys(courseReloadRoutes).find(k=>{
   const r=courseReloadRoutes[k];return r.area===state.area&&r.module===state.module;
 }):null;
 const marker=route&&sessionPhase==='workspace'&&courseReloadRouteValid(data,route,scope)?{role,route,scope}:null;
 setCourseReloadMarker(marker);
}
function restoreCourseReload(fresh){
 let marker=null;
 try{marker=history.state?.[courseReloadKey];}catch{}
 // Consume before deciding, so a rejected or non-reload navigation cannot
 // leave an old route for a later login. The normal renderer saves a new one.
 setCourseReloadMarker(null);
 const role=courseDemoRole(fresh);
 if(location.hash||performance.getEntriesByType('navigation')[0]?.type!=='reload'||!marker||!role||
   role!==marker.role||!courseReloadRouteValid(fresh,marker.route,marker.scope))return false;
 const route=courseReloadRoutes[marker.route],scope=marker.scope;
 state={...stub,...route,department:scope,statsDepartment:scope,trail:[],
   ...(route.module&&scope?{ledgerFilter:{department:scope}}:{}),
   ...(marker.route==='schedule'?{scheduleDay:tz(),scheduleKind:'all'}:{})};
 return true;
}
window.addEventListener('pagehide',rememberCourseReload);

// The server owns expiry. This deadline also locks an idle, already rendered workspace.
let pilotDeadline=0,pilotTimer;
function lockPilot(reason='会话已过期，请重新登录并核对最近的提交。'){
 if(!pilotMode||(!data&&sessionPhase!=='hydrating'))return;
 accountEpoch++;for(const ctl of pendingRequests)ctl.abort();
 waiting=false;login(reason);
}
function warnPilot(){
 if(!data||$('#pilot-expiry')?.open)return;
 const box=$('#pilot-expiry')||app.appendChild(document.createElement('dialog'));
 box.id='pilot-expiry';box.setAttribute('aria-labelledby','pilot-expiry-label');
 box.innerHTML='<h2 id="pilot-expiry-label">会话即将到期</h2><p>两分钟内将自动锁定。继续使用可保留当前输入。</p>'+
  '<p role="alert"></p><button class="btn primary" type="button" autofocus>继续使用</button>';
 const stay=box.querySelector('button');
 stay.onclick=async()=>{
   const epoch=accountEpoch;stay.disabled=true;
   try{
     const fresh=await api('bootstrap');
     if(epoch===accountEpoch&&!sameAccount(data?.user,fresh.user))crossSession('login');
   }catch(err){
     if(epoch===accountEpoch){box.querySelector('[role=alert]').textContent='续期失败，请检查服务后重试。';stay.disabled=false;}
   }
 };
 box.showModal();
}
function checkPilotDeadline(){
 if(!pilotDeadline)return;
 const left=pilotDeadline-Date.now();
 clearTimeout(pilotTimer);
 if(left<=0)lockPilot();
 else if(left<=120000){warnPilot();pilotTimer=setTimeout(checkPilotDeadline,left);}
 else{
   const box=$('#pilot-expiry');if(box?.open)box.close();
   pilotTimer=setTimeout(checkPilotDeadline,left-120000);
 }
}
if(pilotMode)document.addEventListener('visibilitychange',checkPilotDeadline);
function crossSession(kind){
 if(!data&&!['initial','hydrating'].includes(sessionPhase))return;
 accountEpoch++;for(const ctl of pendingRequests)ctl.abort();
 waiting=false;login((kind==='logout'?'已在另一个标签页退出。':'登录状态已在另一个标签页变更。')+' 未保存的输入已清除；如有正在提交的记录，重新登录后先核对。');
}
function receiveSession(signal){
 if(!signal||!['login','logout'].includes(signal.kind)||typeof signal.id!=='string'||!signal.id||signal.id.length>80||
    !Number.isFinite(signal.stamp)||signal.stamp<loginIntent||seenSessionSignals.has(signal.id))return;
 seenSessionSignals.add(signal.id);
 if(seenSessionSignals.size>64)seenSessionSignals.delete(seenSessionSignals.values().next().value);
 crossSession(signal.kind);
}
try{
 sessionChannel=new BroadcastChannel(sessionSignal);
 sessionChannel.addEventListener('message',e=>receiveSession(e.data));
}catch(_){}
window.addEventListener('storage',e=>{if(e.key===sessionSignal&&e.newValue)try{receiveSession(JSON.parse(e.newValue));}catch(_){}});
function publishSession(kind){
 const signal={kind,stamp:authClock(),id:globalThis.crypto?.randomUUID?.()||Math.random().toString(36).slice(2)};
 try{if(sessionChannel){sessionChannel.postMessage(signal);return;}}catch(_){}
 try{localStorage.setItem(sessionSignal,JSON.stringify(signal));localStorage.removeItem(sessionSignal);}catch(_){}
}
async function readArchiveAttachment(response,limit){
 const mime=response.headers.get('Content-Type')||'',disposition=response.headers.get('Content-Disposition')||'';
 const length=Number(response.headers.get('Content-Length'));
 if(!/^text\/plain(?:;|$)/i.test(mime)||!/^attachment(?:;|$)/i.test(disposition)||length>limit||!response.body){
   response.body?.cancel().catch(()=>{});
   throw new Error('附件格式或大小无法核对。');
 }
 const reader=response.body.getReader(),parts=[];
 let bytes=0,complete=false;
 try{
   for(;;){
     const {done,value}=await reader.read();
     if(done)break;
     bytes+=value.byteLength;
     if(bytes>limit)throw new Error('附件超过允许大小。');
     parts.push(value);
   }
   complete=true;
   if(!bytes)throw new Error('附件内容为空。');
   return new Blob(parts,{type:'text/plain;charset=utf-8'});
 }finally{
   if(!complete)reader.cancel().catch(()=>{});
   reader.releaseLock();
 }
}
async function request(path,method='GET',body,key,revision,{archiveLimit=0,signal}={}){
 const epoch=accountEpoch, ctl=new AbortController(), timer=setTimeout(()=>ctl.abort(),10000);
 const abort=()=>ctl.abort();
 if(signal?.aborted)abort();
 else signal?.addEventListener('abort',abort,{once:true});
 pendingRequests.add(ctl);
 function checkEpoch(){
   if(epoch!==accountEpoch){const err=new Error('会话已变更，忽略旧响应。');err.status=401;err.sessionChanged=true;throw err;}
 }
 const headers={}; if(body!==undefined)headers['Content-Type']='application/json';
 if(key)headers['Idempotency-Key']=key; if(revision)headers['If-Match']=revision;
 try{
   const res=await fetch('/api/'+path.replace(/^\/api\//,'').replace(/^\//,''),{method,credentials:'same-origin',cache:'no-store',signal:ctl.signal,headers,
     ...(archiveLimit?{redirect:'error'}:{}),body:body===undefined?undefined:JSON.stringify(body)});
   const value=archiveLimit&&res.ok?{}:await res.json().catch(()=>({}));
   checkEpoch();
   if(pilotMode&&data&&res.status===503&&value.code==='policy_changed')lockPilot('授权已变更，请使用当前版本的服务重新登录。');
   if(pilotMode&&res.status===401&&data)lockPilot();
   if(pilotMode&&res.ok&&path!=='logout'&&(data||value.user?.enterprise)){
     pilotDeadline=Date.now()+30*60*1000;checkPilotDeadline();
   }
   if(!res.ok){const err=new Error(value.error||'请求未完成');Object.assign(err,{status:res.status,code:value.code,detail:value});throw err;}
   if(!archiveLimit)return value;
   const file=await readArchiveAttachment(res,archiveLimit);
   checkEpoch();
   if(ctl.signal.aborted)throw new DOMException('已取消附件读取。','AbortError');
   return file;
 }finally{clearTimeout(timer);pendingRequests.delete(ctl);signal?.removeEventListener('abort',abort);}
}
const api=(path,body)=>request(path,body===undefined?'GET':'POST',body);
const hazardMeasurements=createHazardMeasurements(request);
const measurementsAllowed=()=>!pilotMode&&!data?.user?.enterprise&&
 data?.capabilities?.hazardMeasurements===true&&['admin','viewer'].includes(data.user?.role);
// This route represents one reviewed point, not all occupational hazards.
function measurementEntry(snapshot=data,scope=selectedDepartment()){
 if(pilotMode||snapshot?.user?.enterprise||snapshot?.capabilities?.hazardMeasurements!==true||
    !['admin','viewer'].includes(snapshot?.user?.role)||snapshot.user.department||
    !['','焊接车间'].includes(scope))return false;
 const record=(snapshot.hazards||[]).find(r=>r.id===3);
 return matchRecordSceneLocation(record,snapshot,scope,document.documentElement.dataset.deployment||'')?.key==='fume-hood';
}
function standaloneMeasurement(){
 const visit=state,epoch=accountEpoch,scope=selectedDepartment();
 shell(path('人员与现场')+'<div class="hero ledger-hero"><div><h1 tabindex="-1" id="view-title">危害检测</h1><p>W–01 焊接集气罩 · 焊接车间</p></div></div><section class="hm-ledger ledger" data-table="measurements" data-hazard-measurements data-sensitive-print></section>');
 const host=$('#shell-body [data-hazard-measurements]');
 const current=()=>epoch===accountEpoch&&state===visit&&state.area==='measurements'&&!state.record&&scope===selectedDepartment()&&measurementEntry();
 if(host)hazardMeasurements.mount(host,{id:3,visit,scope,current,standalone:true,
   receiptContext:()=>({enabled:data?.capabilities?.hazardMeasurementReceipts===true,actor:data?.user?.username,role:data?.user?.role,enterprise:!!data?.user?.enterprise,department:data?.user?.department||''}),
   canWrite:()=>current()&&isAdmin(),onExpired:write=>login(write?'登录已过期。请重新登录后核对本次检测记录，不用直接重复登记。':'登录已过期，请重新登录。')});
 document.title='危害检测 · 职业健康';
}
function measurementOriginFocus(){
 const shown=el=>el?.isConnected&&!el.closest('[hidden],[inert]')&&el.getClientRects().length;
 const options=[$('#desk-rail [data-area="measurements"]'),$('#nav-mobile-toggle'),
   $('#desk-rail [aria-controls="rail-people"]'),$('#view-title'),$('#main')];
 options.find(shown)?.focus({preventScroll:true});
}
/* Disclosure navigation: real destinations only. Both controls use native buttons
   and normal Tab order; the subpanels aren't ARIA menus. */
const navShortcuts=Object.freeze({
 home:[{key:'stats',title:'监护统计',detail:'统一口径统计与汇总输出'}],
 people:[{key:'employees',title:'员工档案',detail:'人员、岗位与历次检查'},
         {key:'hazards',title:'岗位危害',detail:'按部门和岗位核对危害因素'}],
 health:[{key:'exams',title:'实际检查',detail:'检查、书面告知与签收'},
         {key:'plans',title:'应检计划',detail:'冻结名单与已关联的实检'}],
 actions:[{key:'open',title:'待处理',detail:'尚未开始的处置任务',module:'actions',filter:{status:'open'}},
          {key:'overdue',title:'逾期未办结',detail:'截止日期已过，且还未办结',module:'actions',filter:{deadline:'overdue'}},
          {key:'closed',title:'已办结',detail:'核对处理结果与办结时间',module:'actions',filter:{status:'closed'}}]
});
let navSelection=null, navMobileOpen=false;
const navMedia=window.matchMedia?.('(max-width:700px)')||null;
const narrowNav=()=>Boolean(navMedia?.matches);
const navHere=()=>state.area==='stats'?'home':Object.hasOwn(areas,state.area)?state.area:'';
const activeNavText=()=>state.area==='stats'?'监护统计':state.module&&labels[state.module]?labels[state.module]:areas[state.area]?.title||'工作区';
const navChevron='<svg width="14" height="14" viewBox="0 0 16 16" aria-hidden="true" focusable="false" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="m3.5 6 4.5 4.5L12.5 6"/></svg>';
function navChildCurrent(areaKey,entry){
 if(entry.key==='stats')return state.area==='stats';
 if(state.area!==areaKey||state.module!==(entry.module||entry.key))return false;
 if(!entry.filter)return true;
 const f=state.ledgerFilter||{};
 return Object.entries(entry.filter).every(([key,val])=>f[key]===val)&&
    !Object.keys(f).some(key=>f[key]&&!Object.hasOwn(entry.filter,key));
}
function workspaceNavigation(){
 const here=navHere(),isNarrow=narrowNav(),mobile=isNarrow&&navMobileOpen;
 const groups=['home','actions','people','health'].map(key=>{
  const val=areas[key];
  const isHere=here===key, selected=navSelection===key&&(!isNarrow||mobile);
  const choices=navShortcuts[key]||[], control='nav-flyout-'+key;
  const level=isHere?(state.area===key&&(!state.module||state.module===val.items[0]&&!Object.values(state.ledgerFilter||{}).some(Boolean))?'page':'location'):'';
  const shortcutList=choices.map(x=>{
   const current=navChildCurrent(key,x);
   // Avoid announcing two equally current pages in the same navigation landmark.
   const inSameDefault=level==='page'&&(x.module||x.key)===val.items[0]&&!x.filter;
   return '<li>'+btn('nav-target','<strong>'+h(x.title)+'</strong><small>'+h(x.detail)+'</small>',
    'data-nav-key="'+key+'" data-nav-choice="'+x.key+'"'+(current?' data-nav-current="true"':'')+
      (current&&!inSameDefault?' aria-current="page"':''),'nav-shortcut')+'</li>';
  }).join('');
  const badge=key==='actions'&&Array.isArray(data?.actions)?queueView().pending.length:0;
  const direct=btn('area',icon(key)+'<span>'+h(({people:'员工档案',health:'实际检查'})[key]||val.title)+'</span>'+(badge?'<b class="nav-count">'+badge+'</b>':''),'data-area="'+key+'"'+(level?' aria-current="'+level+'"':'')+
    (isHere?' data-nav-current="true"':''),'nav-link');
  const arrow=btn('nav-disclose',navChevron,'data-nav-key="'+key+'" aria-expanded="'+selected+'" aria-controls="'+control+
    '" aria-label="'+h((selected?'收起':'展开')+val.title+'导航')+'"','nav-disclose');
  const second=choices[1];
  const pin=val.items.length>1?btn('nav-target',icon(key==='people'?'hazards':'calendar')+'<span>'+second.title+'</span>',
    'data-nav-key="'+key+'" data-nav-choice="'+second.key+'"'+(state.module===second.key?' data-pinned="true"':''),'nav-link pinned'):'';
  return (key==='people'||key==='health'?'<div class="nav-section">'+val.title+'</div>':'')+'<div class="nav-group" data-nav-group="'+key+'"><div class="nav-group-head">'+direct+arrow+'</div>'+
    '<div class="nav-flyout" id="'+control+'"'+(selected?'':' hidden')+'><ul class="nav-flyout-list">'+shortcutList+'</ul></div></div>'+pin;
 }).join('');
 return '<nav class="primary-nav workspace-nav" aria-label="工作区">'+
   btn('nav-mobile',icon('menu')+'<span class="visually-hidden">模块导航</span><span class="nav-mobile-current">'+h(activeNavText())+'</span>'+navChevron,
     'id="nav-mobile-toggle" aria-controls="nav-global-links" aria-expanded="'+mobile+
     '" aria-label="'+h((mobile?'收起':'展开')+'模块导航；当前：'+activeNavText())+'"'+(isNarrow?'':' hidden'),'nav-mobile-toggle nav-link')+
   '<div class="nav-groups" id="nav-global-links"'+(isNarrow&&!mobile?' hidden':'')+'><div class="nav-section">常用</div>'+groups+
    (measurementEntry()?btn('area',icon('clipboard')+'<span>危害检测</span>','data-area="measurements"'+(state.area==='measurements'?' aria-current="page"':''),'nav-link pinned'):'')+
    '<div class="nav-section">分析与管理</div>'+btn('nav-target',icon('stats')+'<span>监护统计</span>','data-nav-key="home" data-nav-choice="stats"'+(state.area==='stats'?' data-pinned="true"':''),'nav-link pinned')+
    (isAdmin()?btn('audit',icon('audit')+'<span>操作日志</span>',state.area==='audit'?'aria-current="page"':'','nav-link pinned'):'')+
    '<div class="nav-base">'+btn('help',icon('help')+'<span>使用帮助</span>','','nav-link pinned')+'<span class="system-foot"><i></i>课堂演示 · 第 2 组</span></div></div></nav>';
}
const navRoot=()=>$('.workspace-nav');
const navTrigger=(key)=>$('[data-a="nav-disclose"][data-nav-key="'+key+'"]');
function synchronizeWorkspaceNav(){
 const root=navRoot();if(!root)return;
 const mobile=$('#nav-mobile-toggle'), links=$('#nav-global-links'),isNarrow=narrowNav(),expanded=isNarrow&&navMobileOpen;
 if(mobile){mobile.hidden=!isNarrow;mobile.setAttribute('aria-expanded',String(expanded));
  mobile.setAttribute('aria-label',(expanded?'收起':'展开')+'模块导航；当前：'+activeNavText());}
 if(links)links.hidden=isNarrow&&!expanded;
 for(const key of Object.keys(areas)){
  const button=navTrigger(key), panel=$('#nav-flyout-'+key),opened=navSelection===key&&(!isNarrow||expanded);
  if(button){button.setAttribute('aria-expanded',String(opened));button.setAttribute('aria-label',(opened?'收起':'展开')+areas[key].title+'导航');}
  if(panel)panel.hidden=!opened;
 }
}
function setWorkspaceGroup(key,{focus=false}={}){
 if(key!==null&&(!Object.hasOwn(navShortcuts,key)||narrowNav()&&!navMobileOpen))return;
 const previous=navSelection;navSelection=key;synchronizeWorkspaceNav();
 if(focus&&previous)navTrigger(previous)?.focus({preventScroll:true});
}
function toggleMobileNav({focus=false}={}){
 if(!narrowNav())return;
 navMobileOpen=!navMobileOpen;
 if(!navMobileOpen)navSelection=null;
 synchronizeWorkspaceNav();
 if(focus)$('#nav-mobile-toggle')?.focus({preventScroll:true});
}
function resetWorkspaceNavigation(){navSelection=null;navMobileOpen=false;}
function captureWorkspaceFocus(){
 const root=navRoot(),node=document.activeElement;
 return node&&root?.contains(node)?{a:node.dataset?.a,area:node.dataset?.area,key:node.dataset?.navKey,choice:node.dataset?.navChoice}:null;
}
function restoreWorkspaceFocus(saved){
 if(!saved)return;
 const root=navRoot();
 const target=[...(root?.querySelectorAll('button[data-a]')||[])].find(x=>x.dataset.a===saved.a&&x.dataset.area===saved.area&&
   x.dataset.navKey===saved.key&&x.dataset.navChoice===saved.choice&&!x.closest('[hidden]'));
 (target||(narrowNav()?$('#nav-mobile-toggle'):$('[data-a="area"][data-area="'+(navHere()||'home')+'"]')))?.focus({preventScroll:true});
}
function reconsiderWorkspaceNav(){
 const root=navRoot();if(!root)return;
 const focused=document.activeElement,wasIn=focused&&root.contains(focused);
 const source=wasIn?focused.closest('.nav-group')?.dataset.navGroup:null;
 navSelection=null;synchronizeWorkspaceNav();
 if(wasIn&&focused.closest('[hidden]')){
   (narrowNav()?$('#nav-mobile-toggle'):(source?navTrigger(source):null)||$('[data-a="area"][data-area="'+(navHere()||'home')+'"]'))?.focus({preventScroll:true});
 }
}
if(navMedia?.addEventListener)navMedia.addEventListener('change',reconsiderWorkspaceNav);
else navMedia?.addListener?.(reconsiderWorkspaceNav);
function workspaceNavigationKeys(e){
 if(e.defaultPrevented||e.isComposing||e.ctrlKey||e.altKey||e.metaKey||$('dialog[open]'))return false;
 const root=navRoot();if(!root||!root.contains(e.target))return false;
 if(e.key==='Escape'){
  if(navSelection){e.preventDefault();setWorkspaceGroup(null,{focus:true});return true;}
  if(narrowNav()&&navMobileOpen){e.preventDefault();toggleMobileNav({focus:true});return true;}
 }
 const button=e.target.closest?.('button[data-a="nav-disclose"]');
 if(button&&['ArrowDown','ArrowUp'].includes(e.key)){
  const key=button.dataset.navKey;if(!Object.hasOwn(navShortcuts,key))return false;
  e.preventDefault();setWorkspaceGroup(key);
  const options=$('#nav-flyout-'+key)?.querySelectorAll('.nav-shortcut:not(:disabled)');
  if(options?.length)options[e.key==='ArrowDown'?0:options.length-1]?.focus();
  return true;
 }
 return false;
}
document.addEventListener('pointerdown',e=>{
 const root=navRoot();if(navSelection&&root&&!$('dialog[open]')&&!root.contains(e.target))setWorkspaceGroup(null);
});
document.addEventListener('focusin',e=>{
 if(navSelection&&!$('dialog[open]')&&e.target.closest?.('.nav-group')?.dataset.navGroup!==navSelection)setWorkspaceGroup(null);
});
function openWorkspaceShortcut(group,key){
 const target=Object.hasOwn(navShortcuts,group)?navShortcuts[group].find(x=>x.key===key):null;
 if(!target)return;
 if(target.key==='stats')return showStats();
 return area(group,target.module||target.key,target.filter);
}
const followupFeedbackKind='followup-receipt';
function dismissFollowupReceipt(){
 if(liveAnnouncementKind===followupFeedbackKind)announce('');
 window.OHDesk?.dismissFeedback?.(followupFeedbackKind);
 const receipt=$('#record-drawer[open] #case-root [data-fu="receipt"]');
 if(receipt)receipt.textContent='';
}
const activeCaseWriteReceipt=()=>caseActive&&['sending','checking','confirmed','blocked','uncertain']
 .includes($('#case-root [data-cw-write-state]')?.dataset.stage);
window.OHFollowups?.setup({
 snapshot:()=>data,today:tz,icon,
 post(payload,key,revision){
   // Only a validated new dispatch supersedes the previous follow-up receipt.
   // Leave other workspace feedback and the saved history alone.
   dismissFollowupReceipt();
   return request('followups','POST',payload,key,revision);
 },
 read:()=>api('bootstrap'),
 readMarker:()=>({epoch:accountEpoch,generation:dataGeneration}),
 selectConfirmedReadback(fresh,receipt,started){
   // Compare only full course admin snapshots from the same login and API
   // projection. Both must prove this receipt and share the older audit event.
   if(!started||started.epoch!==accountEpoch||started.generation>=dataGeneration||
      data?.user?.role!=='admin'||data.user.enterprise||!sameAccount(data.user,fresh?.user)||
      data.capabilities?.followups!==true||JSON.stringify(data.capabilities)!==JSON.stringify(fresh.capabilities))return fresh;
   const complete=s=>['employees','hazards','exams','actions','archives','assignments','notices','followups',
     'plans','followup_reminders','registered_positions','audit'].every(key=>Array.isArray(s[key]))&&
     s.exam_department_history&&typeof s.exam_department_history==='object'&&!Array.isArray(s.exam_department_history);
   if(!complete(fresh)||!complete(data))return fresh;
   const older=fresh.audit[0],newer=data.audit[0];
   if(!Number.isSafeInteger(older?.id)||older.id<=0||
      !Number.isSafeInteger(newer?.id)||newer.id<=older.id)return fresh;
   const ancestor=data.audit.find(row=>row?.id===older.id);
   if(!ancestor||!['actor','action','entity','entity_id','created_at'].every(key=>
      Object.hasOwn(older,key)&&ancestor[key]===older[key]))return fresh;
   const hasReceipt=s=>Array.isArray(s.followups)&&s.followups.some(row=>
     ['id','action_id','note','next_on','recorded_by','created_at'].every(key=>
       Object.hasOwn(receipt,key)&&row?.[key]===receipt[key]));
   return hasReceipt(fresh)&&hasReceipt(data)?data:fresh;
 },
 expired:()=>login('登录已过期，请重新登录。'),
 sync(fresh,message,id,restore,confirmedPlace){
   if(!data||!sameAccount(fresh.user,data.user)){crossSession('login');return;}
   const panel=caseActive?$('#case-root'):$('#shell-body');
   const reminderDay=restore&&confirmedPlace==='reader'&&!caseActive&&state.area==='home'&&
     state.board==='tasks'&&!state.record&&state.scope==='reminders'&&state.select===id?tz():'';
   const reminderOrigin=reminderDay&&queueView(reminderDay).visible.some(task=>task.id===id)?
     {state,department:state.department,owner:state.queueOwner}:null;
   const logWasOpen=restore&&!!panel?.querySelector('.followups[data-task="'+id+'"] .fu-log[open]');
   const otherReaderId=!restore&&confirmedPlace==='reader'&&!caseActive&&state.area==='home'&&state.board==='tasks'&&
       !state.record&&state.select&&state.select!==id?state.select:0;
   const readerBox='#workbench-task-preview .followups[data-place="reader"][data-task="'+otherReaderId+'"]';
   const noteSelector=readerBox+' .fu-write[open] textarea[data-fu="note"]:enabled';
   const priorNote=otherReaderId&&document.activeElement?.matches(noteSelector)?document.activeElement:null;
   const selection=priorNote&&[priorNote.selectionStart,priorNote.selectionEnd,priorNote.selectionDirection];
   const changedSnapshot=fresh!==data;
   // No redraw is needed for another task when the accepted data is kept.
   // Still clear the submitting task's busy editor if it is mounted.
   const submittingHere=confirmedPlace&&panel?.querySelector('.followups[data-task="'+id+'"] .fu-write summary[aria-disabled="true"]');
   if(caseActive){
     if(changedSnapshot||submittingHere)caseUI.onExternalSnapshot(fresh);
     if(caseActive&&changedSnapshot)receiveSnapshot(fresh);
   }else{
     if(changedSnapshot)receiveSnapshot(fresh);
     if((changedSnapshot||submittingHere)&&!$('dialog[open]')&&!planUI&&!intakeUI)render();
   }
   const sameOtherReader=otherReaderId&&!caseActive&&state.area==='home'&&state.board==='tasks'&&
       !state.record&&state.select===otherReaderId&&$(readerBox);
   // An unrelated completion may redraw the reader. Keep the current memo editor and its caret.
   if(sameOtherReader&&priorNote&&!priorNote.isConnected&&document.activeElement===document.body){
     const nextNote=$(noteSelector);
     if(nextNote?.value===priorNote.value&&nextNote.getClientRects().length){
       nextNote.focus({preventScroll:true});
       if(document.activeElement===nextNote)nextNote.setSelectionRange(...selection);
     }
   }
   // A saved follow-up can remove its task from this report drill while the drawer stays open.
   if(restore&&confirmedPlace==='drawer'&&caseActive&&state.statsOrigin&&state.drill?.view==='actions'&&
      state.drill.filter==='followup_due'&&!state.record&&caseExitAnchor?.kind==='actions'&&caseExitAnchor.id===id){
     const drawer=$('#record-drawer[open]'),root=$('#case-root');
     if(root&&!root.hasAttribute('data-related-case')&&drawer?.dataset.kind==='actions'&&Number(drawer.dataset.id)===id&&drawer.contains(root))
       syncCaseDrawerSequence(drawer,drawerSequence('actions',id,caseExitAnchor));
   }
   if(restore){
     const host=caseActive?$('#case-root'):$('#shell-body');
     const box=host?.querySelector('.followups[data-task="'+id+'"]');
     const log=box?.querySelector('.fu-log');
     if(log&&logWasOpen)log.open=true;
     box?.querySelector('.fu-write summary')?.focus({preventScroll:true});
   }
   // A late follow-up response can still land after the case starts writing.
   // Save/read back history as usual, but let the active case solely own its
   // submission feedback until the case transaction has settled.
   if(!activeCaseWriteReceipt()){
     const receipt=restore&&caseActive&&confirmedPlace==='drawer'?
       $('#record-drawer[open] #case-root .followups[data-place="drawer"][data-task="'+id+'"] [data-fu="receipt"]'):null;
     if(receipt)receipt.textContent=message;
     else{
       const toastSelector='.desk-feedback[data-kind="'+followupFeedbackKind+'"]:not([hidden])';
       // Keep the active reader's own in-flight or visible confirmed feedback.
       if(sameOtherReader&&(sameOtherReader.querySelector('.fu-write summary[aria-disabled="true"]')||
          $(toastSelector)?.dataset.followupTask===String(otherReaderId)))return;
       // Saving here can replace the preview with the next task. Name the actual
       // receipt and explain the removal only in the same follow-up queue.
       const freshTask=reminderOrigin&&allOf('actions').find(task=>task.id===id);
       const leftReminderQueue=reminderOrigin?.state===state&&freshTask&&freshTask.status!=='closed'&&
         (!state.department||person(freshTask)?.department===state.department)&&
         (!state.queueOwner||freshTask.owner===state.queueOwner)&&state.area==='home'&&
         state.board==='tasks'&&!state.record&&state.scope==='reminders'&&
         state.department===reminderOrigin.department&&state.queueOwner===reminderOrigin.owner&&
         tz()===reminderDay&&window.OHFollowups?.reminderReady(data)&&
         !queueView(reminderDay).scoped.some(task=>task.id===id);
       const result=leftReminderQueue?'任务 #'+id+'：'+message+'。任务已移出当前跟进到期清单。':
         confirmedPlace&&(!restore||caseActive)?'任务 #'+id+'：'+message:message;
       window.OHDesk?.feedback?.(result,followupFeedbackKind);
       const toast=$(toastSelector);
       if(toast){
         if(confirmedPlace)toast.dataset.followupTask=String(id);
         else delete toast.dataset.followupTask;
       }
       announce(result,followupFeedbackKind);
     }
   }
 }
});
function shell(content){
 hazardMeasurements.detach();
 const navFocus=captureWorkspaceFocus(),nav=workspaceNavigation();
 const role=isAdmin()?'管理员':'只读用户';
 clearStats();clearCase();clearPlan();clearIntake();
 const inHome=state.area==='home'&&!state.record;
 const where=state.record?labels[state.record.kind]:state.area==='stats'?'监护统计':state.area==='audit'?'操作日志':areas[state.area]?.title;
 const alerts=queueView().pending;
 const modern=window.OHDesk?.frame({state,data,labels,icon,logo,btn,h,count:alerts.length,alerts,today:tz(),reminderLastKnown,measurementEntry:measurementEntry(),
   clock:'<time data-clock>'+clockMarkup()+'</time>'});
 const pageMarkup=(modern??'<header class="mast"><div class="edge mast__inner">'+brand()+nav+'<div class="shell-context">'+icon('building')+'<span>第 2 组</span>'+icon('next')+'<strong>'+h(inHome?'工作台':where)+'</strong></div><div class="shell-actions"><div class="local-clock" title="北京时间"><span>北京</span><time data-clock aria-hidden="true" datetime="'+tz()+'T'+clock()+'+08:00" data-day="'+tz()+'" data-now="'+clock()+'">'+clockMarkup()+'</time></div>'+btn('begin-find',icon('search')+'<span class="zoek">搜索员工、检查或任务</span><kbd>'+(typeof navigator!=='undefined'&&/Mac/.test(navigator.platform)?'⌘':'Ctrl+')+'K</kbd>','aria-label="查找记录" aria-keyshortcuts="Meta+K Control+K" title="查找记录（⌘K 或 Ctrl+K）"','icon-action')+'<span class="top-divider"></span>'+btn('refresh',icon('refresh'),'aria-label="刷新数据"','icon-action')+'<span class="role caption"><i>'+icon('user')+'</i>'+role+'</span>'+btn('logout',icon('exit'),'aria-label="退出"','icon-action')+'</div></div></header>')+'<main class="edge content" id="main" tabindex="-1">'+(statusMsg?'<p role="status" class="notice">'+h(statusMsg)+'</p>':'')+'<div id="shell-body">'+content+'</div><div id="case-root" hidden></div></main><dialog id="guide" class="find-box" aria-label="使用帮助"></dialog><dialog id="finder" class="find-box" aria-label="全局查找"></dialog><dialog id="roster-work" class="flow-dialog"></dialog><dialog id="switch-check" class="flow-dialog" aria-labelledby="leave-title"></dialog>';
 if(!window.OHSections?.commit(app,pageMarkup,modern))app.innerHTML=pageMarkup;
 window.OHDesk?.activate();
 rememberCourseReload();
 // The incremental workbench commit can keep the original heading node.
 // Preserve one eligible shortcut (and its focus) instead of appending per render.
 const title=inHome&&canOpenCourseA2()?$('#shell-body > .inbox-title > .today-label')||
   $('#shell-body > .work-hero > div:first-child'):null;
 const existingA2=[...app.querySelectorAll('#shell-body .a2-entry-pair')];
 const keepA2=title&&existingA2.find(group=>group.parentElement===title&&
   group.children.length===2&&group.querySelector('[data-a="course-a2"]')&&group.querySelector('[data-a="course-a2-text"]'));
 for(const group of existingA2)if(group!==keepA2)group.remove();
 // Remove an old standalone entry if an incremental render retained one.
 for(const button of app.querySelectorAll('#shell-body :is(.a2-demo-entry,.a2-text-entry)'))
   if(!keepA2?.contains(button))button.remove();
 if(title&&!keepA2)title.insertAdjacentHTML('beforeend','<div class="a2-entry-pair" role="group" aria-label="A2 W–01 同一工位巡查的两种方式">'+
   btn('course-a2',icon('factory')+'A2 三维巡查','aria-label="A2 三维巡查，查看 W–01 所在工位" title="进入焊接车间三维画面，查看 W–01 所在工位"','btn a2-demo-entry')+
   btn('course-a2-text','A2 文字巡查','aria-label="A2 文字巡查，查看 W–01，不加载三维画面" title="直接查看 W–01 巡查要点，无需载入三维"','btn a2-text-entry')+'</div>');
 if(window.OHDesk){
  const hero=$('#shell-body>.work-hero'),dates=$('.harbor-summary .check-dates');
  if(hero&&dates)hero.append(dates);
  if(hero&&window.OHInbox)hero.querySelector('.workbench-hero-actions')?.insertAdjacentHTML('beforeend',window.OHInbox.layoutControl(btn));
  if(window.OHInbox?.connect){
   const list=$('#workbench-list');
   if(list&&state.queueTop)list.scrollTop=state.queueTop;
   const currentState=state;
   window.OHInbox.connect(changeDeadline,value=>{
    state.queueOwner=value;state.queueTop=0;state.showAllTasks=false;render();
    $('#owner-filter')?.focus({preventScroll:true});announce('显示 '+queueView().scoped.length+' 项待办');
   },top=>{currentState.queueTop=top;});
  }
 }
 restoreWorkspaceFocus(navFocus);
}
window.addEventListener('pageshow',e=>{if(e.persisted&&data){crossSession();hydrate(true);}});
const path=(text)=>window.OHDesk?'<nav class="directory-path" aria-label="当前位置">'+btn('area','首页','data-area="home"','plain')+'<span aria-hidden="true">/</span>'+h(text)+'</nav>':'<div class="path"><span>课堂演示</span><span aria-hidden="true">/</span><span>'+h(text)+'</span></div>';
const demoLoginPrompt='填入演示账号';
const demoCredentialError='用户名或密码不正确';
const demoLoginPassword=user=>user==='admin'?'HealthDemo2026':'ViewDemo2026';
// Keep only a rejected demo choice (or null for other pairs), never submitted credentials.
const rejectedDemoChoice=new WeakMap();
function showDemoLoginHint(message=demoLoginPrompt){
 const hint=$('#demo-login-status');
 if(hint&&hint.textContent!==message)hint.textContent=message;
}
function login(message=''){
 setCourseReloadMarker(null);
 hazardMeasurements.reset();
 // The mobile drawer owns a document scroll lock, not just its DOM.
 // Release it before a session change replaces the workspace with sign-in.
 window.OHDesk?.closeMobileNavigation?.();
 setReminderLastKnown(false);
 if(pilotMode){clearTimeout(pilotTimer);pilotDeadline=0;}
 window.OHFollowups?.reset();
 window.OHPositions?.reset();window.OHSections?.reset();employeeReadbacks.clear();planRegistrationReceipts.clear();
 renderedArea=null;resetWorkspaceNavigation();clearStats();clearCase();clearPlan();clearIntake();hazardUI?.dispose();hazardUI=null;dataGeneration++;data=null;homeSnapshot=null;expectedUser=null;sessionPhase='login';document.title='登录 · 职业健康';announce('');state={...stub,trail:[]};statusMsg='';
 app.innerHTML='<main id="main" class="login-wrap entry-refined" tabindex="-1"><div class="entry-pair"><header class="entry-shell-head"><span class="entry-shell-name">'+logo+'<span>职业健康管理系统</span></span><span class="entry-shell-mode">'+(pilotMode?'企业隔离试点':'课程演示')+'</span></header><section class="login-box" aria-labelledby="entry-h"><div class="entry-emblem" aria-hidden="true">'+logo+'</div><h1 id="entry-h" tabindex="-1">登录工作空间</h1><p class="caption entry-lead">'+(pilotMode?'使用个人账号登录。':'管理健康档案、应检计划与跟进事项。')+'</p><form id="login" aria-describedby="login-err"><label>用户名<span class="auth-control">'+icon('user')+'<input name="username" placeholder="输入用户名" autocomplete="username" autocapitalize="none" required></span></label><div class="auth-field"><label for="password">密码</label><div class="auth-control">'+icon('lock')+'<input id="password" type="password" name="password" placeholder="输入密码" autocomplete="current-password" required>'+btn('reveal',icon('eye'),'aria-label="显示密码"','eye')+'</div></div><div id="login-err" role="alert">'+h(message)+'</div><button type="submit" class="btn primary">登录 '+icon('arrow')+'</button></form>'+(pilotMode?'':'<div class="demo-label" id="demo-login-status" role="status">'+demoLoginPrompt+'</div><div class="demo" aria-label="自动填写演示账号">'+btn('fill',icon('shield')+'管理员','data-user="admin"')+btn('fill',icon('eye')+'只读用户','data-user="viewer"')+'</div>')+'<p class="caption entry-foot">'+icon('lock')+(pilotMode?'仅限模拟资料 · 30 分钟未访问自动锁定':'仅本标签页保留模拟操作，请勿录入真实信息。')+'</p></section><footer class="entry-shell-foot">'+(pilotMode?'职业健康管理系统':'华南理工大学 <span>·</span> 安全信息管理与数据分析 <span>·</span> 第 2 组')+'</footer></div></main>';
 if(message)$('#entry-h')?.focus({preventScroll:true});
}
const ledgerCompositions=new WeakSet();
const positionsQueryInput='#shell-body #positions-root input[type=search][data-ps-query]';
function holdLedgerComposition(failed=false){
 const positions=state.area==='people'&&state.module==='positions';
 const input=positions?$(positionsQueryInput):$('#ledger-q');
 if(!input||document.activeElement!==input||!ledgerCompositions.has(input)||state.record||caseActive||$('dialog[open]'))return false;
 if(positions){
   const message=failed?'刷新失败，岗位人员未更新。完成输入后可再刷新。':'正在输入，暂未更新岗位人员。完成后可再刷新。';
   if(window.OHDesk?.feedback)window.OHDesk.feedback(message,'refresh',true);else announce(message);
   return true;
 }
 const status=$('#catalog-notice');
 if(!status)return false;
 const message=failed?'刷新失败，台账未更新。完成输入后可再刷新。':'正在输入，暂未更新台账。完成后可再刷新。';
 status.removeAttribute('data-ledger-return');status.removeAttribute('data-column-sort-reset');
 status.dataset.error=String(failed);
 if(status.textContent!==message)status.textContent=message;
 return true;
}
function renderWorkspaceAfterRefresh(control,orderOrigin){
 // Read at redraw time: a user may have opened or dismissed this menu while the request was in flight.
 const active=control?document.activeElement:null;
 const noticeDetail=control&&state.area==='stats'&&state.reportView==='unit'&&$('#analytics .notice-events details[open]')?
   {department:mountedStats?.getSnapshot()?.department,months:state.months}:null;
 const focusedAlert=active?.matches?.('button[popovertarget="alert-pop"]')||active?.closest?.('#alert-pop:popover-open');
 const open=active?.matches?.('input[data-ledger-column]:enabled')?active.closest('#catalog-columns:popover-open'):null;
 const table=open?.closest('.ledger')?.dataset.table,index=Number(active?.dataset?.ledgerColumn);
 const ledgerSearch='#shell-body .ledger .table-tools input#ledger-q[type=search]:enabled';
 const positionSearch='#shell-body #positions-root input[type=search][data-ps-query]:enabled';
 const position=state.area==='people'&&state.module==='positions'&&!state.record&&active?.matches?.(positionSearch);
 const searchSelector=position?positionSearch:ledgerSearch;
 const search=(position||active?.matches?.(ledgerSearch)&&active.closest('.ledger')?.dataset.table===state.module&&
   active.value.trim()===state.search)?{area:state.area,module:state.module,scope:state.department,query:position?active.value:state.search,
     value:active.value,start:active.selectionStart,end:active.selectionEnd,direction:active.selectionDirection}:null;
 const filterSelect='#shell-body .ledger .table-tools select[data-ledger-filter]:enabled';
 const orderSelect='#shell-body .ledger .table-tools select#ledger-order:enabled';
 const sameOrderRoute=()=>orderOrigin?.route===state&&orderOrigin.area===state.area&&orderOrigin.module===state.module&&
    orderOrigin.department===state.department&&sameAccount(orderOrigin.user,data?.user);
 const ordering=active?.matches?.(orderSelect)&&sameOrderRoute();
 const key=ordering?'order':active?.matches?.(filterSelect)?active.dataset.ledgerFilter:'';
 const selectValue=()=>ordering?(sameOrderRoute()?(state.sort?.key===state.module?state.sort.column+':'+state.sort.direction:''):null):
    (state.ledgerFilter?.[key]||'');
 const filter=key&&active.closest('.ledger')?.dataset.table===state.module&&active.value===selectValue()?
   {key,value:active.value,area:state.area,module:state.module,scope:state.department}:null;
 const ledgerRow='#shell-body .ledger #ledger-results tbody button[data-a="record"][data-kind][data-id]:enabled';
 const coverageButton='#shell-body #positions-root details[open][data-coverage-post] button[data-command="coverage-record"][data-kind][data-id]:enabled';
 const coverageMetric=state.area==='people'&&state.module==='positions'&&!state.record&&sameOrderRoute()&&
   control?.matches('.deskbar [data-a="refresh"]')&&active?.matches(coverageButton)?active.closest('[data-coverage-metric]'):null;
 const coverageFold=coverageMetric?.closest('details[open][data-coverage-post]');
 const focusedCoverage=coverageFold?
   {post:coverageFold.dataset.coveragePost,metric:coverageMetric.dataset.coverageMetric,kind:active.dataset.kind,id:active.dataset.id}:null;
 const calendarDay='#shell-body .schedule .sc-calendar button[data-day][tabindex="0"]:enabled';
 const a2Shortcut='#shell-body .a2-entry-pair :is([data-a="course-a2"],[data-a="course-a2-text"]):enabled';
 const focusedA2=state.area==='home'&&!state.record&&sameOrderRoute()&&canOpenCourseA2()&&active?.matches?.(a2Shortcut)?
   active.dataset.a:null;
 const focusedDay=state.area==='schedule'&&!state.record&&sameOrderRoute()&&active?.matches?.(calendarDay)&&
   active.dataset.day===state.scheduleDay?active.dataset.day:'';
 const focusedRow=!state.record&&!state.drill&&!state.statsOrigin&&sameOrderRoute()&&active?.matches?.(ledgerRow)&&
   active.dataset.kind===state.module&&active.closest('.ledger')?.dataset.table===state.module?
     {kind:active.dataset.kind,id:active.dataset.id,search:state.search,filter:state.ledgerFilter,sort:state.sort}:null;
 // A local data reread isn't a request to leave an explicitly selected text tour.
 const checkText=state.area==='factory'&&!state.record&&data?.capabilities?.factory===true&&sameOrderRoute()&&
   disposeFactory?.checkTextForRefresh?.(control);
 if(checkText)factoryLedgerReturns.set(state,{text:checkText});
 render();
 if(noticeDetail&&state.area==='stats'&&state.reportView==='unit'&&
     noticeDetail.department===mountedStats?.getSnapshot()?.department&&noticeDetail.months===state.months)
   $('#analytics .notice-events details')?.setAttribute('open','');
 if(focusedAlert&&!active.isConnected&&document.activeElement===document.body&&!$('dialog[open]')){
   // Changed reminders replace the native popover. Leave it closed on the fresh invoker.
   const bell=$('.alert-center > button[popovertarget="alert-pop"]:enabled');
   if(bell?.getClientRects().length)bell.focus({preventScroll:true});
 }
 if(search&&!active.isConnected&&document.activeElement===document.body&&!$('dialog[open]')&&
    search.area===state.area&&search.module===state.module&&search.scope===state.department&&(position||search.query===state.search)){
   const next=$(searchSelector),r=next?.getBoundingClientRect();
   if((position||next?.closest('.ledger')?.dataset.table===search.module)&&next?.value===search.query&&r?.width&&r.height&&
      document.elementFromPoint(r.x+r.width/2,r.y+r.height/2)===next){
     next.focus({preventScroll:true});
     if(document.activeElement===next){
       if(next.value!==search.value)next.value=search.value;
       if(Number.isInteger(search.start)&&Number.isInteger(search.end))next.setSelectionRange(search.start,search.end,search.direction);
     }
   }
 }
 if(filter&&!active.isConnected&&document.activeElement===document.body&&!$('dialog[open]')&&!state.record&&
    filter.area===state.area&&filter.module===state.module&&filter.scope===state.department&&
    filter.value===selectValue()&&Array.isArray(data?.[state.module])){
   const next=$(ordering?orderSelect:filterSelect+'[data-ledger-filter="'+filter.key+'"]'),r=next?.getBoundingClientRect();
   if(next?.closest('.ledger')?.dataset.table===filter.module&&next.value===filter.value&&r?.width&&r.height&&
      document.elementFromPoint(r.x+r.width/2,r.y+r.height/2)===next)next.focus({preventScroll:true});
 }
 if(focusedRow&&sameOrderRoute()&&!state.record&&!active.isConnected&&
    document.activeElement===document.body&&!$('dialog[open]')){
   const next=[...app.querySelectorAll(ledgerRow)].find(row=>row.dataset.kind===focusedRow.kind&&row.dataset.id===focusedRow.id);
   const r=next?.getBoundingClientRect();
   if(r?.width&&r.height&&next.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2)))
     next.focus({preventScroll:true});
   else if(!next&&focusedRow.kind==='employees'&&state.area==='people'&&document.hasFocus()&&
      state.search===focusedRow.search&&state.ledgerFilter===focusedRow.filter&&state.sort===focusedRow.sort&&
      Array.isArray(data.employees)&&Array.isArray(data.exams)&&data.employees.some(row=>String(row.id)===focusedRow.id)&&
      !ledgerRows('employees').some(row=>String(row.id)===focusedRow.id)){
     // The original employee left this filtered list, not merely this page.
     const query=$(ledgerSearch),bounds=query?.getBoundingClientRect();
     if(query?.value.trim()===focusedRow.search&&bounds?.width&&bounds.height&&
        document.elementFromPoint(bounds.x+bounds.width/2,bounds.y+bounds.height/2)===query)
       query.focus({preventScroll:true});
   }
 }
 if(focusedCoverage&&sameOrderRoute()&&!state.record&&!active.isConnected&&
    document.activeElement===document.body&&document.hasFocus()&&!$('dialog[open]')){
   const next=[...app.querySelectorAll(coverageButton)].find(button=>
     button.dataset.kind===focusedCoverage.kind&&button.dataset.id===focusedCoverage.id&&
     button.closest('[data-coverage-metric]')?.dataset.coverageMetric===focusedCoverage.metric&&
     button.closest('[data-coverage-post]')?.dataset.coveragePost===focusedCoverage.post);
   const r=next?.getBoundingClientRect();
   if(r?.width&&r.height&&next.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2)))
     next.focus({preventScroll:true});
 }
 if(focusedDay&&sameOrderRoute()&&!state.record&&!active.isConnected&&document.hasFocus()&&
    document.activeElement===document.body&&!$('dialog[open]')){
   const next=$(calendarDay),r=next?.getBoundingClientRect();
   if(next?.dataset.day===focusedDay&&r?.width&&r.height&&
      next.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2)))next.focus({preventScroll:true});
 }
 if(focusedA2&&sameOrderRoute()&&!state.record&&canOpenCourseA2()&&!active.isConnected&&document.hasFocus()&&
    document.activeElement===document.body&&!$('dialog[open]')){
   const next=$(a2Shortcut+'[data-a="'+focusedA2+'"]'),r=next?.getBoundingClientRect();
   if(r?.width&&r.height&&next.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2)))
     next.focus({preventScroll:true});
 }
 if(!open||open.isConnected||state.module!==table||document.activeElement!==document.body||!Number.isInteger(index))return;
 const menu=$('#catalog-columns');
 if(menu?.closest('.ledger')?.dataset.table!==table)return;
 const checkbox=menu.querySelector('input[data-ledger-column="'+index+'"]:enabled');
 const trigger=menu.parentElement?.querySelector('button[popovertarget="catalog-columns"]:enabled');
 if(!checkbox||!trigger)return;
 // Use the native invoker so anchoring, light-dismiss and Escape behave as on normal open.
 trigger.focus({preventScroll:true});trigger.click();
 if(menu.matches(':popover-open'))checkbox.focus({preventScroll:true});
}
function visibleEmployeeChecksChanged(person,fresh){
 if(!Array.isArray(data?.exams)||!Array.isArray(fresh.exams))return false;
 const forPerson=rows=>rows.filter(exam=>exam.employee_id===person.id).sort(sortExam);
 const previous=forPerson(data.exams),next=forPerson(fresh.exams);
 const fields=['id','exam_date','exam_type','outcome'];
 return previous.length!==next.length||previous.some((exam,i)=>fields.some(key=>exam[key]!==next[i][key]))||
   person.status==='active'&&(previous[0]?.next_due||'')!==(next[0]?.next_due||'');
}
function visibleEmployeeTasksChanged(person,fresh){
 if(![data?.actions,data?.exams,fresh.actions,fresh.exams].every(Array.isArray))return false;
 const forPerson=s=>{
  const exams=new Set(s.exams.filter(exam=>exam.employee_id===person.id).map(exam=>exam.id));
  return s.actions.filter(task=>exams.has(task.exam_id)&&task.status!=='closed').sort(sortDue);
 };
 const previous=forPerson(data),next=forPerson(fresh);
 return previous.length!==next.length||previous.some((task,i)=>task.id!==next[i].id||task.title!==next[i].title||
  (task.due_date||'')!==(next[i].due_date||''));
}
function employeeVisibleHazards(snapshot,person){
 return (Array.isArray(snapshot?.hazards)?snapshot.hazards:[]).filter(x=>x.department===person.department&&x.job===person.job);
}
function visibleEmployeeHazardsChanged(person,fresh){
 if(!Array.isArray(data?.hazards)||!Array.isArray(fresh.hazards))return false;
 const previous=employeeVisibleHazards(data,person),next=employeeVisibleHazards(fresh,person);
 return previous.length!==next.length||previous.some((risk,i)=>risk.id!==next[i].id||risk.name!==next[i].name||risk.level!==next[i].level);
}
function employeeVisiblePlans(snapshot,person){
 const today=tz(),matches=[],counts=new Map();
 for(const plan of Array.isArray(snapshot?.plans)?snapshot.plans:[]){
  const entry=plan.members?.find(m=>m.employee_id===person.id);
  if(!entry)continue;
  const status=entry.exam_id?(entry.late?'逾期补检':'已关联实检'):(plan.due_on<today?'待关联实检（计划截止日已过）':'待关联实检');
  const key=JSON.stringify([plan.title,plan.due_on,status]);
  matches.push({plan,status,key});counts.set(key,(counts.get(key)||0)+1);
 }
 return matches.map(({plan,status,key})=>({id:plan.id,day:plan.due_on,status,
   label:counts.get(key)>1?plan.title+' · '+lab(plan.exam_type)+' · #'+plan.id:plan.title}));
}
function visibleEmployeePlansChanged(person,fresh){
 if(!Array.isArray(data?.plans)||!Array.isArray(fresh.plans))return false;
 const previous=employeeVisiblePlans(data,person),next=employeeVisiblePlans(fresh,person);
 return previous.length!==next.length||previous.some((plan,i)=>plan.id!==next[i].id||plan.day!==next[i].day||
  plan.status!==next[i].status||plan.label!==next[i].label);
}
function showDeferredDocumentRead(fresh){
 const {kind,id}=state.record||{},employee=kind==='employees';
 if(!id||pilotMode||hazardUI||caseActive||!employee&&kind!=='hazards'||
    employee&&(intakeUI||employeeReadbacks.has(id)))return false;
 const drawer=$('#record-drawer[open][data-kind="'+kind+'"]');
 if(!drawer||Number(drawer.dataset.id)!==id||app.querySelectorAll('dialog[open]').length!==1)return false;
 const cue=drawer.querySelector(employee?'[data-employee-read-refresh]':'[data-hazard-read-refresh]');
 const prior=allOf(kind).find(r=>r.id===id),current=Array.isArray(fresh[kind])&&fresh[kind].find(r=>r.id===id);
 const fields=employee?['code','name','department','job','status']:['name','category','department','job','level','measures'];
 if(!cue||!prior||!current||employee&&!fields.every(k=>Object.hasOwn(prior,k)&&Object.hasOwn(current,k)))return false;
 if(!fields.some(k=>prior[k]!==current[k])&&!(employee&&(visibleEmployeeChecksChanged(prior,fresh)||
    visibleEmployeeTasksChanged(prior,fresh)||visibleEmployeeHazardsChanged(prior,fresh)||visibleEmployeePlansChanged(prior,fresh))))return false;
 cue.hidden=false;cue.textContent=(employee?'员工档案':'危害档案')+'仍显示上次读取的数据。关闭详情后可再刷新。';return true;
}
function closeOutOfScopeEmployee(fresh,control,origin){
 const scope=data?.user?.department,record=state.record,anchor=state.trail[0];
 if(!pilotMode||data?.user?.role!=='viewer'||!scope||!sameAccount(data.user,fresh.user)||
    !control?.matches('.deskbar [data-a="refresh"]')||origin?.route!==state||
    origin.area!=='people'||origin.module!=='employees'||origin.department!==scope||
    state.area!=='people'||state.module!=='employees'||state.department!==scope||state.drill||state.statsOrigin||
    record?.kind!=='employees'||state.trail.length!==1||anchor?.kind!=='employees'||anchor.id!==record.id||
    anchor.employeeLedger?.department!==scope||anchor.employeeLedger.epoch!==accountEpoch||
    caseActive||intakeUI||hazardUI||planUI)return false;
 const drawer=$('#record-drawer[open][data-kind="employees"]');
 if(Number(drawer?.dataset.id)!==record.id||app.querySelectorAll('dialog[open]').length!==1||
    emp(record.id)?.department!==scope||!Array.isArray(fresh.employees)||
    fresh.employees.some(person=>!Number.isSafeInteger(person?.id)||person.id<=0||
      person.department!==scope||person.id===record.id))return false;
 // A complete, verified department read no longer authorizes this drawer.
 receiveSnapshot(fresh);
 state.record=null;state.trail=[];
 statusMsg='原员工档案已不在本部门查看范围，已关闭详情。';
 returnToDirectoryLedger(anchor);
 announce(statusMsg);
 return true;
}
function closeOutOfScopePlanEmployee(fresh,control,origin){
 const scope=data?.user?.department,record=state.record,view=state.planView,source=state.trail[0];
 if(!pilotMode||data?.user?.role!=='viewer'||!scope||!sameAccount(data.user,fresh.user)||
    !control?.matches('.deskbar [data-a="refresh"]')||origin?.route!==state||
    origin.area!=='health'||origin.module!=='plans'||origin.department!==state.department||
    state.area!=='health'||state.module!=='plans'||selectedDepartment()!==scope||state.drill||state.statsOrigin||
    record?.kind!=='employees'||state.trail.length!==1||source?.kind!=='employees'||source.record||source.pw!=='person'||source.id!==record.id||
    view?.view!=='detail'||view.planId!==state.planId||!state.planId||
    caseActive||intakeUI||hazardUI||planUI||$('dialog[open]')||!$('#shell-body .document #view-title')||
    emp(record.id)?.department!==scope||
    !allOf('plans').some(p=>p.id===state.planId&&p.members?.some(m=>m.employee_id===record.id))||
    !Array.isArray(fresh.plans)||!Array.isArray(fresh.employees)||
    fresh.employees.some(person=>!Number.isSafeInteger(person?.id)||person.id<=0||
      person.department!==scope||person.id===record.id))return false;
 // The frozen roster was only an entry point. It cannot keep an employee
 // record active after the department no longer authorizes that record.
 const planVisible=fresh.plans.some(p=>p.id===state.planId);
 receiveSnapshot(fresh);
 state.record=null;state.trail=[];
 if(!planVisible){
   state.planId=0;state.planView={...view,view:'list',planId:0,detailPage:0};
 }
 statusMsg=planVisible?'原员工档案已不在本部门查看范围，已返回原应检计划。':
   '原员工档案和应检计划已不在本部门查看范围，已返回当前计划列表。';
 render();window.scrollTo({top:0});$('#pw-heading')?.focus({preventScroll:true});announce(statusMsg);
 return true;
}
const planRefreshFailed='刷新失败，仍显示上次读取的计划数据。可再次点击刷新数据。';
async function hydrate(first=false,refreshControl=null,retryFromKeyboard=false){
 if(waiting)return;
 waiting=true;const epoch=accountEpoch,generation=dataGeneration;
 const retryButton=retryFromKeyboard&&first&&!data&&document.activeElement?.matches('button[data-a="hydrate"]')?document.activeElement:null;
 const retryScroll=retryButton?[window.scrollX,window.scrollY]:null;
 const ownColdRetry=()=>retryButton?.isConnected&&document.activeElement===retryButton&&document.hasFocus()&&
   window.scrollX===retryScroll[0]&&window.scrollY===retryScroll[1];
 const orderOrigin=refreshControl&&data?{route:state,area:state.area,module:state.module,department:state.department,user:data.user}:null;
 const refreshPlan=refreshControl?.matches('.deskbar [data-a="refresh"]')&&!caseActive&&!$('dialog[open]')?planUI:null;
 const factoryRetryDay=refreshControl?.matches('#factory-root .fx-failure [data-a="refresh"]')?tz():'';
 let preservedFactory=false;
 const planAtRefresh=refreshPlan?.navigationState?.();
 const refreshPlanId=planAtRefresh?.view==='detail'?planAtRefresh.planId:0;
 const leftRefreshPlan=()=>Boolean(refreshPlan&&refreshPlan!==planUI);
 const planRefreshFeedback=(message,neutral=true)=>{
   if(!refreshPlan||leftRefreshPlan()||!refreshControl.isConnected||caseActive||$('dialog[open]')||!window.OHDesk?.feedback)return false;
   window.OHDesk.feedback(message,'plan-refresh',neutral);return true;
 };
 if(refreshControl){
  window.OHDesk?.dismissFeedback?.('refresh');
  if(refreshPlan)window.OHDesk?.dismissFeedback?.('plan-refresh');
  refreshControl.setAttribute('aria-busy','true');refreshControl.setAttribute('aria-label','正在刷新数据');refreshControl.classList.add('is-refreshing');
 }
 try{
   const fresh=await api('bootstrap');if(epoch!==accountEpoch||generation!==dataGeneration)return;
   if(!fresh.user?.username||!!fresh.user.enterprise!==pilotMode||!['admin','viewer'].includes(fresh.user.role)||(expectedUser&&!sameAccount(expectedUser,fresh.user))||
      (data&&!sameAccount(data.user,fresh.user))){crossSession('login');return;}
   // A departed plan no longer owns this toolbar response. Auth checks above still apply.
   if(leftRefreshPlan())return;
   if(refreshControl&&holdLedgerComposition())return;
   if(refreshControl&&state.area==='measurements'&&!state.record&&measurementEntry(fresh)&&hazardMeasurements.holdRefresh()){
     const msg='当前检测录入已保留。结束编辑后可重新刷新。';
     window.OHDesk?.feedback?.(msg,'refresh',true);announce(msg);return;
   }
   // A departed text retry must not replace a new, ready model when nothing changed.
   const currentFactory=factoryRetryDay&&factoryRetryDay===tz()&&!refreshControl.isConnected&&
     disposeFactory&&state.area==='factory'&&!state.record&&!caseActive&&!factoryRecordTrips.has(state)&&!$('dialog[open]')?
     $('#factory-root .fx-stage:not([data-error]):not([aria-busy]) canvas'):null;
   if(/^(outside|A[123]|B[12])$/.test(currentFactory?.dataset.ready||'')&&JSON.stringify(fresh)===JSON.stringify(data)){
     preservedFactory=true;setReminderLastKnown(false);return;
   }
   state.statsDepartment=mountedStats?.getSnapshot()?.department??state.statsDepartment;statusMsg='';
   const interactiveEntry=first&&!data&&Boolean(expectedUser);
   if(first&&!data){
     const initial=fresh.capabilities?.factory&&factoryBookmark.exec(window.location?.hash||'');
     // Explicit factory bookmarks retain their original behavior and outrank
     // a same-entry Reload. Interactive sign-in never resumes a saved route.
     if(initial){
       setCourseReloadMarker(null);
       state={...stub,area:'factory',hallCode:initial[1]||'A2',hallView:initial[1]==='A2'?initial[2]:undefined,indoor:!!initial[1],trail:[]};
     }else if(!interactiveEntry)restoreCourseReload(fresh);
     else setCourseReloadMarker(null);
   }
   expectedUser=null;sessionPhase='workspace';
   if(closeOutOfScopeEmployee(fresh,refreshControl,orderOrigin)||closeOutOfScopePlanEmployee(fresh,refreshControl,orderOrigin))return;
   if(caseActive){
     // A vanished record exits synchronously. Its return list must already
     // use the newly authorized snapshot rather than the old rows.
     receiveSnapshot(fresh);caseUI.onExternalSnapshot(fresh);
     syncActionLedgerDrawer();
     syncExamLedgerDrawer({allowReport:false});
     syncStatDrillCaseDrawer();
     syncWorkbenchActionDrawer();
   }
   else if((planUI&&planUI.leaveStatus?.()!=='clean')||$('dialog[open]')){
     if(!showFinderRefreshNote(finderRefreshDeferred)&&!showDeferredDocumentRead(fresh)&&!planRefreshFeedback(planUI?.leaveStatus?.()==='dirty'?
       '未更新计划数据，当前草稿已保留。结束编辑后再刷新。':
       '未更新计划数据，当前操作已保留。结束操作后再刷新。'))announce('已保留当前操作；关闭后可再刷新。');
   }
   else if(planUI){
     receiveSnapshot(fresh);planUI.redraw();
     if(!planRefreshFeedback('计划已刷新',false)){
       if(refreshControl)window.OHDesk?.feedback?.('计划已刷新','refresh');else announce('已刷新当前计划视图。');
     }
   }
   else{
     if(Array.isArray(fresh.employees))employeeReadbacks.clear();
     const restoreRetryFocus=ownColdRetry();
     receiveSnapshot(fresh);renderWorkspaceAfterRefresh(refreshControl,orderOrigin);
     // The submitted form was replaced. A verified local sign-in gets a new
     // reading position, unlike a cached-session load or an ordinary refresh.
     if((interactiveEntry||restoreRetryFocus)&&document.activeElement===document.body){
       const entry=state.area==='factory'?$('#factory-root'):$('#view-title');
       const bar=state.area==='home'&&entry&&$('.deskbar');
       if(bar&&window.scrollY>0&&entry.getBoundingClientRect().top<bar.getBoundingClientRect().bottom)
         window.scrollTo({top:0,behavior:'instant'});
       (entry||$('#main'))?.focus({preventScroll:true});
     }
     // The workbench already gives unavailable tasks a visible status and retry.
     // Do not pair that warning with a success toast for the same manual read.
     if(refreshControl&&!(state.area==='home'&&state.board==='tasks'&&!Array.isArray(fresh.actions)&&
        $('#workbench-list .empty[role="status"] [data-a="refresh"]')))window.OHDesk?.feedback?.('数据已刷新','refresh');
   }
 }
 catch(e){
   if(epoch!==accountEpoch||generation!==dataGeneration)return;
   const failedToolbarRead=e.status!==401&&data&&refreshControl?.matches('.deskbar [data-a="refresh"]');
   if(failedToolbarRead)setReminderLastKnown(true);
   if(e.status===401){
     const restoreRetryFocus=ownColdRetry();
     login(data?'当前会话已失效，请重新登录后核对记录。':
       expectedUser?'未能建立登录会话。请重新登录；如果反复返回登录，可检查浏览器是否允许此本机页面使用 Cookie。':'');
     if(restoreRetryFocus&&document.activeElement===document.body)$('#entry-h')?.focus({preventScroll:true});
   }
   else if(leftRefreshPlan())return;
   else if(data){
     if(planRefreshFeedback(planUI?.leaveStatus?.()==='dirty'?
       '刷新失败，仍显示原计划数据，当前草稿已保留。结束编辑后可重试。':
       planRefreshFailed))return;
     // The native exam drawer makes shell feedback inert. Defer only the
     // failure belonging to this exact plan and its own linked examination.
     if(refreshPlanId&&caseActive&&caseExitAnchor?.pw==='exam'&&caseExitAnchor.kind==='exams'&&
        state.area==='health'&&state.module==='plans'&&!state.record&&state.planView?.view==='detail'&&
        state.planId===refreshPlanId&&$('#record-drawer[open] #case-root')&&window.OHDesk?.feedback){
       caseExitAnchor.planRefreshFailure={owner:refreshPlan,epoch,generation,planId:refreshPlanId};
       return;
     }
     statusMsg='暂未刷新，已保留当前视图。';
     // Keep the report that is visible now, not the scope at request start.
     const visibleStats=state.area==='stats'?mountedStats?.getSnapshot():null;
     if(visibleStats&&visibleStats.department===selectedDepartment()){
       state.statsSnapshot=visibleStats;state.statsDepartment=visibleStats.department;
     }
     if(failedToolbarRead&&showFinderRefreshNote(finderRefreshFailed))return;
     if(refreshControl&&holdLedgerComposition(true))return;
     if(refreshControl&&state.area==='measurements'&&!state.record&&hazardMeasurements.holdRefresh()){
       const msg='刷新失败，当前检测录入已保留。结束编辑后可重试。';
       window.OHDesk?.feedback?.(msg,'refresh',true);announce(msg);return;
     }
     const hazardReadFailure=failedToolbarRead&&orderOrigin?.route===state&&orderOrigin.area==='people'&&orderOrigin.module==='hazards'&&
       orderOrigin.department===state.department&&sameAccount(orderOrigin.user,data.user)&&state.record?.kind==='hazards'&&
       !caseActive&&!planUI&&!intakeUI&&!hazardUI&&app.querySelectorAll('dialog[open]').length===1?
       $('#record-drawer[open][data-kind="hazards"][data-id="'+state.record.id+'"] [data-hazard-read-refresh]'):null;
     if(hazardReadFailure){
       hazardReadFailure.hidden=false;hazardReadFailure.textContent='刷新失败，危害档案仍显示上次读取的数据。关闭详情后可重试。';
       return;
     }
     // The exact ordinary task drawer, not the inert shell, owns this failed read.
     const actionDrawer=failedToolbarRead&&!pilotMode&&caseActive&&!planUI&&!intakeUI&&!hazardUI&&
       orderOrigin?.route===state&&orderOrigin.area==='actions'&&orderOrigin.module==='actions'&&
       orderOrigin.department===state.department&&sameAccount(orderOrigin.user,data.user)&&
       caseExitAnchor?.actionLedger?.epoch===epoch&&caseExitAnchor.actionLedger.department===state.department&&
       app.querySelectorAll('dialog[open]').length===1?
       $('#record-drawer[open][data-kind="actions"][data-id="'+caseExitAnchor.id+'"]'):null;
     const actionReadFailure=actionDrawer?.querySelector('#case-root:not([data-related-case]):not([hidden])')&&
       !actionDrawer.querySelector('#case-root [data-cw-editor]')&&actionDrawer.querySelector(':scope > [data-action-read-refresh]');
     if(actionReadFailure){
       actionReadFailure.hidden=false;
       actionReadFailure.textContent='刷新失败，任务仍显示上次读取的数据。关闭详情后可重试。';
       return;
     }
     if(caseActive||planUI||$('dialog[open]'))announce(statusMsg);
     else{
       // A failed workspace refresh has no new data. Keep a running scene,
       // including any door passage that completed while the request was pending.
       const canvas=disposeFactory&&state.area==='factory'&&!state.record&&refreshControl&&
         !refreshControl.closest('#factory-root')&&$('#factory-root .fx-stage:not([data-error]) canvas[data-ready]');
       const content=canvas?.closest?.('#main > #shell-body'),main=content?.parentElement;
       if(!main)renderWorkspaceAfterRefresh(refreshControl,orderOrigin);
       else{
         let notice=main.querySelector(':scope > .notice');
         if(!notice){notice=document.createElement('p');notice.className='notice';main.insertBefore(notice,content);}
         notice.textContent=statusMsg;
         if(notice.getAttribute('role')!=='status')announce(statusMsg);
       }
     }
   }
   else {app.innerHTML='<main id="main" class="waiting"><div><h1>暂未读取本地档案</h1><p>'+h(e.status?e.message:'请刷新页面后重新打开。')+'</p>'+btn('hydrate','重试读取')+'</div></main>'; $('[data-a=hydrate]')?.focus();}
 }finally{
   if(epoch===accountEpoch)waiting=false;
   if(refreshControl?.isConnected){
    refreshControl.removeAttribute('aria-busy');refreshControl.setAttribute('aria-label','刷新数据');refreshControl.classList.remove('is-refreshing');
   }else if(!preservedFactory&&refreshControl&&epoch===accountEpoch&&data&&document.activeElement===document.body){
    $(refreshControl.hasAttribute('data-mobile-refresh')?'[popovertarget="user-pop"]':
       refreshControl.closest('.fx-failure')?'#factory-root':'[data-a=refresh]')?.focus({preventScroll:true});
   }
 }
}
const queueMedia=window.matchMedia?.('(max-width:760px)')||null;
const compactQueue=()=>Boolean(queueMedia?.matches);
const queueRow=id=>Number.isSafeInteger(id)&&id>0?$('[data-a="preview"][data-id="'+id+'"]'):null;
function queueView(today=tz()){
 const department=state.department;
 let pending=allOf('actions').filter(x=>x.status!=='closed');
 if(department&&pending.length>1){
  // Same strict first-match lookup, rebuilt from this authorized snapshot.
  const departments=new Map(),examDepartments=new Map();
  for(const row of allOf('employees'))if(!departments.has(row.id))departments.set(row.id,row.department);
  for(const row of allOf('exams'))if(!examDepartments.has(row.id))examDepartments.set(row.id,departments.get(row.employee_id));
  pending=pending.filter(row=>examDepartments.get(row.exam_id)===department);
 }else if(department)pending=pending.filter(row=>person(row)?.department===department);
 pending.sort(sortDue);
 const reminderDays=new Map();
 const reminders=pending.filter(x=>{
   const day=window.OHFollowups?.last(data,x.id);
   if(!day||day>today)return false;
   reminderDays.set(x.id,day);return true;
 });
 // The follow-up appointment is separate from the task deadline; only this view uses it for ordering.
 if(state.scope==='reminders')reminders.sort((a,b)=>reminderDays.get(a.id).localeCompare(reminderDays.get(b.id))||sortDue(a,b));
 const byOwner=x=>!state.queueOwner||x.owner===state.queueOwner;
 const scoped=(state.scope==='reminders'?reminders:pending.filter(x=>state.scope==='all'||due(x,today)===state.scope)).filter(byOwner);
 return {pending,scoped,reminders,reminderDays,byOwner,visible:state.showAllTasks?scoped:scoped.slice(0,9),today};
}
const queueButton=(action,label,extra='')=>btn(action,label,'data-queue-compact '+extra+(compactQueue()?'':' hidden'),
  action==='queue-preview-locate'?'queue-preview-locate':'queue-preview-back');
function moveQueueFocus(target){
 if(!target||target.closest?.('[hidden],[inert]'))return;
 target.scrollIntoView?.({block:'nearest',inline:'nearest'});
 target.focus({preventScroll:true});
}
function queuePreviewBreakpoint(){
 const grid=$('#shell-body>.review-grid');if(!grid||caseActive)return;
 const prior=document.activeElement,compact=compactQueue();
 const active=prior&&grid.contains(prior)&&prior.hasAttribute('data-queue-compact')?prior.dataset.a:null;
 for(const b of grid.querySelectorAll('[data-queue-compact]'))b.hidden=!compact;
 if(active&&!compact){
  const replacement=active==='queue-preview-locate'?queueRow(state.select):$('#workbench-preview-title');
  moveQueueFocus(replacement||$('#queue-heading'));
 }else if(compact&&state.area==='home'&&state.board==='tasks'&&!state.record&&!$('dialog[open]')){
  // The wide reader is now hidden. Keep focus on its same selected task, without opening it.
  const preview=grid.querySelector('#workbench-task-preview');
  if(prior&&preview?.contains(prior)&&!preview.getClientRects().length){
   const row=queueRow(state.select);
   if(row?.matches('#workbench-list .task-row[aria-pressed="true"]:enabled')&&row.getClientRects().length)moveQueueFocus(row);
  }
 }
}
if(queueMedia?.addEventListener)queueMedia.addEventListener('change',queuePreviewBreakpoint);
else queueMedia?.addListener?.(queuePreviewBreakpoint);
function shownTaskQueueDay(source){
 const todayScope=state.scope==='today';
 if(state.area!=='home'||state.board!=='tasks'||(!todayScope&&state.scope!=='future')||state.record||
    !source?.isConnected||!source.matches?.('#workbench-list .task-row[data-a="preview"],#workbench-task-preview [data-a="queue-step"]'))return;
 const displayed=$('#shell-body .inbox-title .work-context time')?.dateTime;
 if(!ledgerDateValid(displayed)||displayed!==homeSnapshot?.today)return;
 const current=tz();
 // A visible future task can become due today before the user reads the new day.
 if(todayScope?(compactQueue()||displayed!==current):displayed<current)return displayed;
}
function queueOrigin(source){
 if(state.area!=='home'||state.record||!(source?.closest('#workbench-task-preview')||source?.dataset.a==='preview'))return null;
 const id=state.select,day=Number(source?.dataset.id)===id?shownTaskQueueDay(source):undefined;
 const ids=queueView(day).visible.map(item=>item.id),at=ids.indexOf(id);
 if(at<0)return null;
 // Only IDs in the displayed queue and its current filter context, never a cached record body.
 return {id,department:state.department,scope:state.scope,owner:state.queueOwner,at,after:ids.slice(at+1),before:ids.slice(0,at).reverse(),
   compactDay:day?{day,epoch:accountEpoch,generation:dataGeneration}:null};
}
const sameQueue=q=>q&&state.area==='home'&&!state.record&&q.department===state.department&&q.scope===state.scope;
// Hold the displayed date only for the same read-only drawer trip. Explicit
// refreshes, authorization changes and confirmed writes retain fresh behavior.
function compactTripDay(anchor){
 const q=anchor?.queue,held=q?.compactDay;
 return held&&sameQueue(q)&&state.board==='tasks'&&q.owner===state.queueOwner&&
   held.epoch===accountEpoch&&held.generation===dataGeneration?held.day:undefined;
}
function changeDeadline(scope){
 state.scope=scope;state.queueTop=0;state.showAllTasks=false;render();
 ($('#deadline-filter')||app.querySelector('[data-scope="'+scope+'"]'))?.focus({preventScroll:true});
 announce('当前期限内共有 '+queueView().scoped.length+' 项待办');
}
function settleQueueReturn(anchor){
 const q=anchor?.queue;if(!sameQueue(q))return;
 const {visible}=queueView(compactTripDay(anchor)),ids=visible.map(item=>item.id);
 if(ids.includes(q.id)){state.select=q.id;return;}
 // Prefer the first remaining next item from the old visible order, not a new insertion.
 state.select=q.after.find(id=>ids.includes(id))||q.before.find(id=>ids.includes(id))||
   ids[Math.min(q.at,ids.length-1)]||0;
}
function overdueReturnFeedback(anchor){
 const q=anchor?.queue;
 if(!sameQueue(q)||q.scope!=='overdue'||q.owner!==state.queueOwner||!Array.isArray(data?.actions))return '';
 const task=allOf('actions').find(row=>row.id===q.id);
 // A missing or differently scoped record is not evidence of its closure or deadline.
 if(!task||(q.department&&person(task)?.department!==q.department)||(q.owner&&task.owner!==q.owner))return '';
 const closure=q.confirmedClosed&&task.status==='closed';
 const rescheduled=q.confirmedDeadline===task.due_date&&['open','in_progress'].includes(task.status)&&
   ledgerDateValid(task.due_date)&&['today','future'].includes(due(task));
 if(!closure&&!rescheduled)return '';
 const remaining=queueView().scoped.length;
 return '任务 #'+q.id+(closure?' 已办结':' 不再逾期')+'，已移出当前清单。'+
   (remaining?'还有 '+remaining+' 项逾期。':'当前筛选已无逾期任务。');
}
function resumeCheckAfterBell(){
 const saved=bellCheckReturns.get(state);
 bellCheckReturns.delete(state);
 const ledger=window.OHMonitoringLedger;
 if(!saved||saved.epoch!==accountEpoch||saved.department!==state.department||
    saved.day!==tz()||homeSnapshot?.today!==saved.day||homeSnapshot.department!==(data.user.department||state.department)||!ledger)return;
 const latest=allOf('exams').filter(exam=>exam.employee_id===saved.id).sort(sortExam)[0];
 if(latest?.next_due!==saved.date||
    !(ledger.hasRecord(homeSnapshot,'employees','soon',saved.id)||ledger.hasRecord(homeSnapshot,'employees','overdue',saved.id)))return;
 state.checkDay=saved.date;
 state.attentionViews={...state.attentionViews,soon:{board:'soon',id:saved.id}};
}
function continueQueueFocus(anchor){
 if(!sameQueue(anchor?.queue))return false;
 const scope=['all','today','overdue','future','reminders'].includes(state.scope)?state.scope:'all';
 const target=queueRow(state.select)||$('#deadline-filter')||$('.filters [data-scope="'+scope+'"]')||$('#queue-heading');
 if(!target)return false;
 moveQueueFocus(target);
 return true;
}
function preview(r,today=tz(),list=queueView(today).visible){
 if(!r)return '<aside class="preview"><div class="preview-heading">处置预览</div><div class="empty">'+
   (Array.isArray(data?.actions)?'没有可预览的任务。':'处置数据不可用。')+'</div></aside>';
 const p=person(r),e=examination(r.exam_id);
 const tone=r.status==='closed'?'closed':r.status==='open'?'open':'progress';
 const editable=Boolean(window.OHDesk&&isAdmin()&&r._revision&&r.status!=='closed');
 const target='data-kind="actions" data-id="'+r.id+'"';
 const details=editable?btn('record','查看详情 '+icon('arrow'),target,'text-action preview-link'):'';
 const actions=editable?'<div class="preview-tools">'+
   btn('quick-case','编辑任务',target+' data-command="taskEdit"')+
   btn('quick-case',data.capabilities?.taskArchive?'办理并归档':'填写办结结果',target+' data-command="finish"','btn primary')+'</div>':'';
 if(window.OHTaskReader&&window.OHRoute&&window.OHInbox?.work){
  return window.OHTaskReader.render({data,record:r,admin:isAdmin(),today,lab,btn,rec,icon,actions,arrows:queueArrows(r.id,list),index:list.findIndex(row=>row.id===r.id),total:list.length});
 }
 if(window.OHHarbor&&window.OHRoute)return window.OHHarbor.preview({data,record:r,admin:isAdmin(),today,lab,btn,rec,actions,arrows:queueArrows(r.id,list)});
 return '<aside class="preview" id="workbench-task-preview" aria-label="处置预览"><div class="preview-heading"><span>任务 #'+r.id+'</span>'+details+queueArrows(r.id)+''+
  queueButton('queue-preview-back','返回所选行','aria-controls="workbench-list"')+'</div><div class="preview-body">'+chip(lab(r.status),tone)+'<h2 id="workbench-preview-title" tabindex="-1">'+h(r.title)+'</h2><dl class="facts"><div><dt>责任人</dt><dd>'+h(r.owner||'—')+'</dd></div><div><dt>截止日期</dt><dd class="number '+(due(r)==='overdue'?'late':'')+'">'+h(r.due_date||'—')+'</dd></div><div><dt>员工</dt><dd>'+(p?rec('employees',p.id,p.name):'—')+'</dd></div><div><dt>告知与签收</dt><dd>'+noticeLabel(e)+'</dd></div></dl><div class="related">'+(e?rec('exams',e.id,'关联检查 · '+e.exam_date):'<span class="caption">暂无关联检查</span>')+'</div>'+(actions||btn('record',(isAdmin()?'处理任务 ':'查看任务 ')+icon('arrow'),target,'btn primary'))+'</div></aside>';
}
function home(day=tz()){
 const departments=[...new Set(allOf('employees').map(p=>p.department).filter(Boolean))].sort((a,b)=>a.localeCompare(b,'zh-CN'));
 const vanishedDept=state.department&&!departments.includes(state.department)?state.department:null;
 const {pending:allPending,scoped,visible,reminders:allReminders,reminderDays,byOwner,today}=queueView(day);
 const pending=allPending.filter(byOwner),reminders=allReminders.filter(byOwner);
 const deptFilter='<label class="queue-dept">'+icon('building')+'<select id="workbench-dept" aria-label="工作台部门"><option value="">全部部门</option>'+(vanishedDept?'<option value="'+h(vanishedDept)+'" selected disabled>'+h(vanishedDept)+'（当前无记录）</option>':'')+departments.map(d=>'<option value="'+h(d)+'"'+(state.department===d?' selected':'')+'>'+h(d)+'</option>').join('')+'</select></label>';
 const focus=visible.find(t=>t.id===state.select)||visible[0]; state.select=focus?.id||0;
 const queueDue=r=>due(r,today);
 const filters=[['all','全部',pending.length],['overdue','逾期',pending.filter(x=>queueDue(x)==='overdue').length],['today','今日到期',pending.filter(x=>queueDue(x)==='today').length],['future','未到期',pending.filter(x=>queueDue(x)==='future').length]];
 if(reminders.length||state.scope==='reminders')filters.push(['reminders','跟进到期',reminders.length]);
 const taskSourceOk=Array.isArray(data?.actions);
 if(window.OHInbox?.work&&window.OHRoute&&window.OHTaskReader&&window.OHAttentionReader){
  snap(today);
  return window.OHInbox.work({state,data,today,reminderDays,filters,pending:allPending,taskSourceOk,visible,scoped,focus,person,due:queueDue,dueText:r=>dueText(r,today),lab,btn,h,icon,preview:r=>preview(r,today,visible),
   admin:isAdmin(),tabs:workTabs(),stale:staleDateHint('home'),content:state.board==='tasks'?'':attentionList()});
 }
 const rows=visible.map(t=>{
  const p=person(t);
  const followOn=state.scope==='reminders'&&reminderDays.get(t.id);
  const appointment=followOn?'<small>跟进日期 <time datetime="'+h(followOn)+'">'+h(followOn)+'</time></small>':'';
  return btn('preview','<span class="task-title"><strong>'+h(t.title)+'</strong><small>'+h(p?.name||'未关联员工')+'<span class="queue-unit">'+h(p?.department||'')+'</span><span class="compact-state">'+h(lab(t.status))+'</span></small>'+appointment+'</span><span>'+h(t.owner||'—')+'</span><span class="number '+(due(t)==='overdue'?'late':'')+'" title="'+h(t.due_date)+'">'+dueText(t)+'</span>'+chip(lab(t.status),t.status==='open'?'open':'progress')+icon('next'),'data-id="'+t.id+'" aria-pressed="'+(state.select===t.id)+'"','task-row')+
    (state.select===t.id?queueButton('queue-preview-locate','定位到预览','aria-controls="workbench-task-preview"'):'');
 }).join('');
 const emptyCopy=state.scope==='today'?'当前范围没有今日到期的待办。':
    state.scope==='overdue'?'当前范围没有逾期未办结的任务。':'当前范围没有待跟进事项。';
 const v=snap();
 const longDate=new Intl.DateTimeFormat('zh-CN',{month:'long',day:'numeric',year:'numeric',weekday:'long',timeZone:'Asia/Shanghai'}).format(new Date(v.date));
 const quickAdd=isAdmin()?btn('intake',icon('plus')+'登记检查','data-mode="exam-registration"','btn primary'):'';
 const late=filters[1][2];
 const pendingSummary=taskSourceOk?(pending.length?'有 '+pending.length+' 项处置任务待跟进'+(late?'，其中 '+late+' 项已逾期。':'。'):'当前没有待跟进的处置任务。'):'处置任务暂时无法读取。';
 const summary=window.OHHarbor?.lead?.(state,data,homeSnapshot)??pendingSummary;
 const overview=workTabs();
 const desk=state.board==='tasks';
 return (window.OHDesk?path('工作台'):'')+'<div class="hero work-hero"><div><div class="work-kicker"><span></span>职业健康 · 日常监护</div><h1 id="view-title" tabindex="-1">工作概览</h1>'+(window.OHDesk?'<p class="daily-lead">'+h(summary)+'</p>':'')+'<p class="'+(isAdmin()?'visually-hidden':'reader-mode')+'">'+(isAdmin()?'先处理需要跟进的事项，再核对检查与签收。':'只读模式：可查看待办、检查、签收进度和监护统计，不能新增或修改记录。')+'</p></div><div class="work-context"><time datetime="'+h(v.date)+'">'+h(longDate.replace('星期','　星期'))+'</time>'+deptFilter+'<div class="ohm-header-actions workbench-hero-actions">'+btn('stats',icon('stats')+'监护统计','aria-label="查看监护统计"','btn hero-stats-link')+'</div></div>'+quickAdd+'</div>'+staleDateHint('home')+overview+(desk?'<div class="review-grid"><section><div class="section-top"><h2 id="queue-heading" tabindex="-1">'+(window.OHDesk?'待办清单':'处置待办')+'</h2>'+btn('area','全部处置 '+icon('next'),'data-area="actions"','queue-more')+'</div><div class="filters" role="group" aria-label="处置期限">'+(taskSourceOk?filters.map(([key,label,count])=>btn('scope',label+(key==='all'?'':' <strong>'+count+'</strong>'),'data-scope="'+key+'" aria-pressed="'+(state.scope===key)+'"','filter')).join(''):'')+'</div><div class="list" id="workbench-list"><div class="list-head"><span>事项</span><span>责任人</span><span>截止日期</span><span>状态</span><span></span></div>'+(rows||(taskSourceOk?'<p class="empty" data-result="empty">'+emptyCopy+'</p>':'<p class="empty" data-result="unavailable" role="status">处置数据不可用。 '+btn('refresh','重读数据')+'</p>'))+'</div>'+
 (taskSourceOk?'<div class="queue-foot"><span>显示 '+visible.length+' / '+scoped.length+' 项 · 按'+(state.scope==='reminders'?'跟进日期':'截止日期')+'排序</span>'+(scoped.length>9?btn('toggle-queue',state.showAllTasks?'仅显示前 9 项':'展开待办'):'')+'</div>':'')+'</section>'+preview(focus)+'</div>':attentionList())+'<details class="snapshot"><summary>监护简报与汇总输出</summary><div class="section-top"><h2>监护简报</h2>'+btn('stats','查看统计台账','', 'btn')+'<span class="caption">'+h(state.department||'全单位')+'汇总 · <time datetime="'+h(v.date)+'">'+h(v.date)+'</time> · 北京时间</span></div><div class="snapshot-grid"><div class="snap"><h3>在岗员工</h3><strong>'+v.active+'</strong><small>按当前档案 · 人</small></div><div class="snap"><h3>已登记签收 / 全部检查记录</h3><strong>'+v.signature+'</strong><small>'+h(v.signatureNote)+'</small></div><div class="snap"><h3>已办结任务 / 全部处置任务</h3><strong>'+v.task+'</strong><small>按处置任务统计 · 项</small></div></div><div class="workbench-summary-actions"><p class="caption">'+(v.summaryOutput==='small-group'?'当前统计范围不足 5 人，暂停打印与导出。':'只输出名册人数档位、岗位危害登记数和分组检查量，不是匿名化数据。')+'</p><div class="ohm-header-actions">'+btn('export-stats','导出统计 CSV',v.summaryOutput==='ready'?'':'disabled')+btn('print','打印汇总',v.summaryOutput==='ready'?'':'disabled')+'</div></div></details>';
}
function firstValue(k,r,employee=emp){
 if(k==='employees')return r.name;
 if(k==='exams')return employee(r.employee_id)?.name||'检查记录';
 if(k==='hazards')return r.name;
 if(k==='audit')return r.action;
 return r.title||'记录';
}
function cells(k,r,examNotice=noticeLabel){
 if(k==='employees')return [r.code,r.department,r.job,lab(r.status)];
 if(k==='exams')return [r.exam_date,lab(r.exam_type),lab(r.outcome),r.next_due||'未安排',examNotice(r)];
 if(k==='hazards')return [r.category,r.department,r.job,lab(r.level)];
 if(k==='plans')return [r.start_on,r.due_on,lab(r.exam_type),String(r.completed??'—')+' / '+String(r.total??'—')];
 if(k==='audit')return [r.actor,r.created_at,r.entity,r.entity_id];
 return [restrictedScope()?'未授权查看':r.owner,r.due_date,lab(r.status),'#'+r.id];
}
const headers={employees:['姓名','工号','部门','岗位','任职状态','下次检查'],exams:['员工','检查日期','检查类型','管理标记','下次检查日期','告知与签收'],hazards:['危害因素','类别','部门','岗位','等级'],plans:['计划','开始','截止','类型','关联人数'],actions:['事项','责任人','截止日期','处置状态','编号'],audit:['操作','操作人','时间','模块','被操作的记录']};
// A display/search projection only. CSV and stored audit text keep their original values.
function auditActionText(row){
 const raw=String(row.action??'');
 if(row.entity!=='plans')return {raw,title:raw,detail:''};
 const linked=/^关联员工 #([1-9][0-9]{0,17}) 的(按期实检|逾期补检)记录 #([1-9][0-9]{0,17})$/.exec(raw);
 const created=/^创建应检计划，冻结名单 ([0-9]+) 人(?:，已核对 ([0-9]+) 份重叠计划)?$/.exec(raw);
 if(!linked&&!created)return {raw,title:raw,detail:''};
 const title=linked?'将'+linked[2]+'纳入计划':'建立应检计划';
 const detail=linked?'员工 #'+linked[1]+' · 体检记录 #'+linked[3]:
   '已固定 '+created[1]+' 名应检人员'+(created[2]?' · 已核对 '+created[2]+' 份重叠计划':'');
 return {raw,title,detail};
}
function auditActionMarkup(row,showTrace=false){
 const {raw,title,detail}=auditActionText(row);
 const trace=showTrace&&Number.isSafeInteger(row.id)&&row.id>0?'<small>日志流水 #'+h(row.id)+'</small>':'';
 if(!detail)return trace?'<div class="audit-reading"><span>'+h(raw)+'</span>'+trace+'</div>':h(raw);
 return '<div class="audit-reading" title="'+h(raw)+'"><strong>'+h(title)+'</strong><small>'+h(detail)+'</small>'+trace+'</div>';
}
function auditTargetText(row,plansById){
 const id = String(row.entity_id??'');
 if(!/^[1-9][0-9]{0,17}$/.test(id))return {label:'',detail:''};
 const kinds={employees:'员工',hazards:'危害',exams:'体检记录',plans:'计划',actions:'任务',notices:'检查',archives:'归档',hazard_measurements:'模拟检测记录'};
 const label=(Object.hasOwn(kinds,row.entity)?kinds[row.entity]:'记录')+' #'+id;
 const plan=row.entity!=='plans'?null:plansById?plansById.get(id):allOf('plans').find(x=>String(x.id)===id);
 return {label,detail:plan?.title?'现名：'+plan.title:''};
}
function auditTimeText(value){return value?.replace('T',' ').slice(0,19);}
function auditTargetMarkup(row){
 const {label,detail}=auditTargetText(row);
 if(!label)return '—';
 return '<span class="audit-target"><strong>'+h(label)+'</strong>'+(detail?'<small>'+h(detail)+'</small>':'')+'</span>';
}
function ledgerDateValid(value){
 if(typeof value!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(value))return false;
 const date=new Date(value+'T00:00:00Z');
 return Number.isFinite(+date)&&date.toISOString().slice(0,10)===value;
}
function ledgerBasisDay(k){
 // Table filters and date labels should use the date shown on a statistics drill.
 const drill=state.drill;
 return (k==='employees'||k==='actions')&&drill?.view===k&&ledgerDateValid(drill.asOf)?drill.asOf:tz();
}
function refreshDatedLedger(day){
 // Reclassify only standalone ledgers from the current snapshot. Leave
 // statistics drill cohorts, details and open forms unchanged.
 const k=state.module;
 const field=state.area==='people'&&k==='employees'?'employeeCheckDay':
   state.area==='actions'&&k==='actions'?'actionDeadlineDay':null;
 if(!field||state.record||state.drill||waiting||caseActive)return;
 const current=$('#ledger-results'),shown=current?.dataset[field];
 if(!shown||shown===day||$('dialog[open]'))return;
 const active=document.activeElement,hadFocus=current.contains(active);
 const targetKey=element=>[element.id,element.dataset.a,element.dataset.kind,element.dataset.id,
   element.dataset.page,element.dataset.column].join('|');
 const key=hadFocus?targetKey(active):null;
 current.outerHTML=tableResult(k,day);
 if(hadFocus){
  const same=[...$('#ledger-results').querySelectorAll('button:enabled,select:enabled')].find(target=>targetKey(target)===key);
  (same||$('#ledger-q'))?.focus({preventScroll:true});
 }
}
function ledgerSchedules(k,day=tz()){
 if(k!=='employees')return null;
 // Match monitoring statistics, including the highest record ID on the same day.
 const latest=new Map(),invalid=new Set(),today=Date.parse(day);
 const available=Array.isArray(data?.exams);
 for(const exam of available?data.exams:[]){
  const id=String(exam.employee_id),current=latest.get(id);
  if(!ledgerDateValid(exam.exam_date)){invalid.add(id);continue;}
  if(!current||sortExam(exam,current)<0)latest.set(id,exam);
 }
 return employee=>{
  if(employee.status==='inactive')return {state:'inactive',label:'离岗 · 无提醒'};
  const id=String(employee.id),exam=latest.get(id),date=exam?.next_due;
  if(!available||invalid.has(id)||employee.status!=='active'||(date&&!ledgerDateValid(date)))
    return {state:'unavailable',label:'检查数据不可用'};
  if(!exam)return {state:'missing',label:missingExamLabel()};
  if(!date)return {state:'unscheduled',label:'未安排'};
  const days=(Date.parse(date)-today)/86400000;
  if(days<0)return {date,state:'overdue',label:'逾期 '+(-days)+' 天'};
  if(days<=reminderDays())return {date,state:'soon',label:days?days+' 天后':'今日到期'};
  return {date,state:'valid',label:''};
 };
}
function ledgerNextCheck(check){
 const date=check.date?'<time datetime="'+h(check.date)+'">'+h(check.date)+'</time>':'';
 return '<span class="ledger-next" data-check="'+check.state+'">'+(check.date||check.state==='unscheduled'?'<span class="next-label" aria-hidden="true">下次检查</span>':'')+
  date+(check.label?'<span class="next-note">'+h(check.label)+'</span>':'')+'</span>';
}
function ledgerReceipt(exam,label){
 if(!Array.isArray(data?.notices)||!ledgerDateValid(exam.exam_date))return h(label);
 const record=notice(exam.id);
 if(record&&(!ledgerDateValid(record.notified_on)||(record.receipt_on&&!ledgerDateValid(record.receipt_on))))return h(label);
 const count=record?.receipt_on?3:record?2:1;
 const steps=['检查','告知','签收'].map((_,i)=>'<i data-stage="'+(i<count?'done':i===count?'next':'later')+'"></i>').join('');
 const summary=count>1?'已检查、已告知':'已检查';
 return '<span class="ledger-receipt" title="检查 → 告知 → 签收"><span class="receipt-track" aria-hidden="true">'+steps+
  '</span><span><span class="visually-hidden">'+summary+'，</span>'+h(label)+'</span></span>';
}
function ledgerActionPerson(record){
 const p=person(record),user=data?.user;
 if(!p||!user)return null;
 // Resolve from the authorized action -> exam -> employee IDs, not a display name or old search state.
 if(user.enterprise&&user.role!=='admin'&&(!user.department||p.department!==user.department))return null;
 return p;
}
const ledgerActionIdentity=p=>[p?.name,p?.code].filter(Boolean).join(' · ');
const ledgerExamIdentity=(code,id)=>[code,'#'+id].filter(Boolean).join(' · ');
const actionFollowupDate=r=>state.drill?.view==='actions'&&state.drill.filter==='followup_due'
   ?state.drill.followupDateFor?.(r.id):null;
function trendDrillThrough(k,filter){
 const origin=state.statsOrigin;
 return k==='exams'&&origin?.dimension==='month'&&filter.month===origin.value&&ledgerDateValid(origin.monthAsOf)?origin.monthAsOf:'';
}
function indexExamLedger(){
 // These lookups belong only to this computation's authorized data.
 const index=(table,key)=>{
  const rows=new Map();
  for(const row of allOf(table))if(!rows.has(row[key]))rows.set(row[key],row);
  return rows;
 };
 const people=index('employees','id'),notices=index('notices','exam_id');
 const findNotice=id=>notices.get(id);
 return {employee:id=>people.get(id),label:exam=>noticeLabel(exam,findNotice)};
}
function ledgerRows(k,schedule,f=state.ledgerFilter||{},day=ledgerBasisDay(k)){
 if(schedule===undefined)schedule=ledgerSchedules(k,day);
 const examRefs=k==='exams'?indexExamLedger():null;
 const q=state.search.normalize('NFKC').toLocaleLowerCase();
 const exactRecordId=['exams','hazards','actions'].includes(k)?/^#\s*([0-9]+)$/u.exec(q.trim())?.[1].replace(/^0+(?=[0-9])/u,''):undefined;
 const exactWorkCode=k==='exams'||k==='actions'?/^工号[:：]\s*(.+)$/u.exec(state.search.trim())?.[1].replace(/[A-Z]/g,c=>c.toLowerCase()):undefined;
 const exactAuditTarget=k==='audit'?/^(任务|危害|体检记录|计划|员工|模拟检测记录)\s*#\s*([0-9]+)$/u.exec(q.trim()):null;
 const exactAuditRecordId=exactAuditTarget?.[2].replace(/^0+(?=[0-9])/u,'');
 const exactNoticeAuditId=k==='audit'?/^检查\s*#\s*([0-9]+)$/u.exec(q.trim())?.[1].replace(/^0+(?=[0-9])/u,''):undefined;
 const exactAuditEntity=exactAuditTarget?({任务:'actions',危害:'hazards',体检记录:'exams',计划:'plans',员工:'employees',模拟检测记录:'hazard_measurements'})[exactAuditTarget[1]]:null;
 // Match a copied trace reference only in the authorized, filtered log ledger.
 const auditEvent=k==='audit'?/^(?:(员工档案|岗位危害|应检计划|检查|处置任务|告知)\s*#\s*([0-9]+)\s*·\s*)?日志流水\s*#\s*([0-9]+)$/u.exec(q.trim()):null;
 const unpadded=id=>id.replace(/^0+(?=[0-9])/u,'');
 const auditEventId=auditEvent?unpadded(auditEvent[3]):null;
 const auditEventRecord=auditEvent?.[1]?{kind:({员工档案:'employees',岗位危害:'hazards',应检计划:'plans',检查:'exams',处置任务:'actions',告知:'notices'})[auditEvent[1]],
   id:unpadded(auditEvent[2])}:null;
 const department=state.department||f.department, trendThrough=trendDrillThrough(k,f);
 const filters=(r)=>{
  if(k==='employees'&&f.check&&schedule(r).state!==f.check)return false;
  if((k==='employees'||k==='hazards')&&f.job&&f.job!==r.job)return false;
  if(k==='audit'&&f.entity&&f.entity!==r.entity)return false;
  if(k==='audit'&&f.actor&&f.actor!==r.actor)return false;
  if(k==='employees'&&f.status&&f.status!==r.status)return false;
  if(k==='hazards'&&f.level&&f.level!==r.level)return false;
  if(k==='exams'){
   if(trendThrough&&r.exam_date>trendThrough)return false;
   if(f.month&&!r.exam_date.startsWith(f.month))return false;
   if(f.outcome&&r.outcome!==f.outcome)return false;
   if(f.notice&&f.notice!==examRefs.label(r))return false;
  }
  if(k==='actions'){
   if(f.status&&f.status!==r.status)return false;
   if(f.owner&&f.owner!==r.owner)return false;
   if(department&&department!==(person(r)?.department||''))return false;
   if(f.deadline&&(r.status==='closed'||f.deadline!==due(r,day)))return false;
  }
  if(k==='employees'||k==='hazards'||k==='exams'){
   const p=k==='exams'?examRefs.employee(r.employee_id):r;
   if(department&&department!==(p?.department||''))return false;
  }
  return true;
 };
 const records=k==='exams'?[...allOf(k)].sort(sortExam):k==='actions'?[...allOf(k)].sort((a,b)=>Number(a.status==='closed')-Number(b.status==='closed')||sortDue(a,b)):allOf(k);
 const auditTargetSorted=k==='audit'&&state.sort?.key===k&&state.sort.column===4;
 const plansById=k==='audit'&&(q||auditTargetSorted)?new Map(allOf('plans').map(row=>[String(row.id),row])):null;
 const matches=records.filter(r=>!state.drill||state.drill.matchesRecord(r.id)).filter(filters)
  .filter(r=>{
   if(!q)return true;
   // A complete #reference identifies one record, not a text prefix.
   // Compare as strings so a large mistyped identifier cannot round to another exam.
   if(exactRecordId!==undefined)return String(r.id)===exactRecordId;
   if(exactWorkCode!==undefined){
    const employee=k==='exams'?examRefs.employee(r.employee_id):ledgerActionPerson(r);
    return employee?.code?.replace(/[A-Z]/g,c=>c.toLowerCase())===exactWorkCode;
   }
   // A notice target displays its exam ID. Other modules still search their own text.
   if(exactNoticeAuditId!==undefined&&r.entity==='notices')return String(r.entity_id)===exactNoticeAuditId;
   if(exactAuditRecordId!==undefined){
     if(r.entity===exactAuditEntity)return String(r.entity_id)===exactAuditRecordId;
     // Only exact references explicitly shown in a real plan association.
     if(r.entity!=='plans'||!['employees','exams'].includes(exactAuditEntity))return false;
     const linked=/^员工 #([1-9][0-9]{0,17}) · 体检记录 #([1-9][0-9]{0,17})$/.exec(auditActionText(r).detail);
     return linked?.[exactAuditEntity==='employees'?1:2]===exactAuditRecordId;
   }
   if(auditEventId!==null)return String(r.id)===auditEventId&&
     (!auditEventRecord||r.entity===auditEventRecord.kind&&String(r.entity_id)===auditEventRecord.id);
   const check=schedule?.(r);
   const readable=k==='audit'?[...Object.values(auditActionText(r)),...Object.values(auditTargetText(r,plansById))]:[];
   const linked=k==='actions'?ledgerActionPerson(r):null;
   if(linked?.name&&linked?.code&&ledgerActionIdentity(linked).normalize('NFKC').toLocaleLowerCase()===q)return true;
   const examCode=k==='exams'?examRefs.employee(r.employee_id)?.code:null;
   if(examCode&&ledgerExamIdentity(examCode,r.id).normalize('NFKC').toLocaleLowerCase()===q)return true;
   if(k==='hazards'&&(firstValue(k,r)+' #'+r.id).normalize('NFKC').toLocaleLowerCase()===q)return true;
   const followupDate=k==='actions'?actionFollowupDate(r):null;
   const fields=k==='actions'?[linked?.name,linked?.code,followupDate?'本轮跟进 '+followupDate:null]:
    k==='exams'?[examCode]:k==='audit'?[auditModule(r.entity),auditTimeText(r.created_at)]:[];
   return [...readable,firstValue(k,r,examRefs?.employee),...cells(k,r,examRefs?.label),'#'+r.id,check?.date,check?.label,...fields].some(x=>String(x??'').normalize('NFKC').toLocaleLowerCase().includes(q));
  });
 const sort=state.sort;
 if(sort?.key!==k||!headers[k][sort.column])return matches;
 // Sort the full filtered set before pagination, leaving the authorized snapshot untouched.
 const column=sort.column,sign=sort.direction==='desc'?-1:1;
 const collator=new Intl.Collator('zh-CN',{numeric:true,sensitivity:'base'});
 const keyFor=r=>{
  if(column===0)return k==='audit'?auditActionText(r).title:firstValue(k,r,examRefs?.employee);
  if(k==='employees'&&column===5)return schedule(r).date;
  if(k==='audit'&&column===3)return auditModule(r.entity);
  if(auditTargetSorted)return auditTargetText(r,plansById).label||null;
  if(k==='exams'&&column===4)return r.next_due;
  if(k==='hazards'&&column===4)return ['low','medium','high'].indexOf(r.level);
  if(k==='actions'&&column===3)return ['open','in_progress','closed'].indexOf(r.status);
  return cells(k,r,examRefs?.label)[column-1];
 };
 return matches.map(r=>({r,value:keyFor(r)})).sort((a,b)=>{
  if(a.value==null||b.value==null)return Number(a.value==null)-Number(b.value==null);
  const order=collator.compare(a.value,b.value);
  if(k==='audit'&&column===2&&!order)return sign*(a.r.id-b.r.id);
  return sign*(order|| (k==='audit'&&column===0?collator.compare(a.r.action,b.r.action):0));
 }).map(x=>x.r);
}
function auditModule(value){
 return labels[value]||({database:'数据库',notices:'告知签收',workflow_rules:'提醒规则',hazard_measurements:'模拟检测台账'})[value]||value;
}
function ledgerView(k){
 return window.OHCatalog?.view(k,headers[k].length)??{size:10,columns:headers[k].map((_,i)=>i)};
}
function ledgerExportSpec(k){
 if(!window.OHCatalog?.canExport(data,k)||state.drill?.unavailable||!Array.isArray(data[k]))return null;
 return {table:k,columns:ledgerView(k).columns,ids:ledgerRows(k).map(row=>row.id),audit_id:data.audit?.[0]?.id||0};
}
function exportNotice(message,error=false){
 const target=$('#catalog-notice')||$('[data-ohm-export-status]');
 if(target){target.removeAttribute('data-ledger-return');target.removeAttribute('data-column-sort-reset');target.textContent=message;target.dataset.error=String(error);}
 else if(!error)window.OHDesk?.feedback?.(message);
 announce(message);
}
function lockOutput(button,owner){
 const hadFocus=document.activeElement===button,route=state,epoch=accountEpoch;
 button.disabled=true;button.setAttribute('aria-busy','true');
 return restore=>{
   button.disabled=false;button.removeAttribute('aria-busy');
   // Native disabling can drop keyboard focus. Never move a user who
   // already reached a different control or left this output altogether.
   if(restore&&hadFocus&&owner===data&&route===state&&epoch===accountEpoch&&
      button.isConnected&&document.activeElement===document.body&&
      !$('dialog[open]')&&!button.closest('[hidden],[inert]')&&button.getClientRects().length)
     button.focus({preventScroll:true});
 };
}
async function exportLedger(button){
 const k=state.module,clickDay=tz(),spec=ledgerExportSpec(k),owner=data;
 if(!spec||button.disabled)return;
 const dateField=k==='employees'?'employeeCheckDay':k==='actions'?'actionDeadlineDay':null;
 const dateChanged=()=>{
   if(!dateField||tz()===clickDay&&$('#ledger-results')?.dataset[dateField]===clickDay)return false;
   exportNotice('北京时间日期已变化，请刷新核对当前台账后再导出。',true);return true;
 };
 if(dateChanged())return;
 const ordinaryExam=k==='exams'&&!pilotMode&&!owner.user.enterprise&&!owner.user.department&&!state.drill&&
   ['employees','exams','notices'].every(key=>Array.isArray(owner[key]));
 const ordinaryAction=()=>k==='actions'&&!pilotMode&&!owner.user.enterprise&&!owner.user.department&&
   state.area==='actions'&&state.module===k&&!state.record&&!state.drill&&!state.statsOrigin&&!factoryHazardLedgers.has(state)&&
   ['actions','employees','exams'].every(key=>Array.isArray(owner[key]));
 const useTaskCheckedAudit=ordinaryAction();
 const useCheckedAudit=k==='hazards'||(k==='employees'&&!owner.user.enterprise)||ordinaryExam||useTaskCheckedAudit;
 const filteredView=()=>JSON.stringify([state.area,state.module,state.department,state.search,state.ledgerFilter,state.sort]);
 const sourceView=useCheckedAudit?filteredView():null;
 const changed=()=>ordinaryExam&&Boolean(state.drill)||useTaskCheckedAudit&&!ordinaryAction()||
   JSON.stringify(spec)!==JSON.stringify(ledgerExportSpec(k))||
   sourceView!==null&&sourceView!==filteredView();
 if(!spec.ids.length){exportNotice('当前筛选结果为空，请调整条件后导出。',true);return;}
 if(k==='exams'&&spec.columns.includes(headers.exams.indexOf('告知与签收'))&&!Array.isArray(owner.notices)){
   exportNotice('告知与签收资料暂不可用，未导出。请刷新数据，或取消该列后再试。',true);return;
 }
 let restore=true;
 const unlock=lockOutput(button,owner);
 exportNotice('正在核对 '+spec.ids.length+' 条记录…');
 try{
   const fresh=await request('bootstrap');
   if(!button.isConnected||data!==owner)return;
   if(!sameAccount(owner.user,fresh.user)){restore=false;crossSession('login');return;}
   const sources=new Set([k,...(['employees','actions','exams'].includes(k)?['employees','exams','notices']:[])]);
   const allowed=window.OHCatalog.canExport(fresh,k);
   if(!allowed||[...sources].some(source=>JSON.stringify(fresh[source])!==JSON.stringify(owner[source]))){
     restore=allowed;exportNotice('台账数据或权限已变化，请刷新后再导出。',true);return;
   }
   if(dateChanged())return;
   let submission=spec;
   if(useCheckedAudit&&Array.isArray(fresh.audit)){
     if(changed()){
       exportNotice('筛选或显示列已变化，请重新导出。',true);return;
     }
     // The verified export sources are unchanged. Use the checked snapshot's
     // audit head, so only writes after this read invalidate the request.
     submission={...spec,audit_id:fresh.audit[0]?.id||0};
   }
   const result=await request('export','POST',submission);
   if(!button.isConnected||data!==owner)return;
   if(dateChanged())return;
   if(changed()){
     exportNotice('筛选或显示列已变化，请重新导出。',true);return;
   }
   if(result.count!==spec.ids.length||!result.csv)throw Error('导出结果不完整。');
   const courseExport=!pilotMode&&!owner.user.enterprise;
   window.OHCatalog.download((courseExport?'模拟数据-':'')+labels[k]+'-'+tz(),result.csv);
   const advisory=courseExport&&k==='actions'&&result.ambiguous_task_rows===true?
     ' 有任务行无法区分，建议在「显示列」勾选「编号」后重新导出。':
   courseExport&&k==='employees'&&result.ambiguous_employee_rows===true?
     ' 有员工行无法区分，建议在「显示列」勾选「工号」后重新导出。':'';
   exportNotice('已导出 '+result.count+' 条记录，共 '+spec.columns.length+' 列'+(courseExport?'（课设模拟数据）。':'。')+advisory);
 }catch(err){
   if(!button.isConnected||data!==owner)return;
   if(err.status===401||err.status===403)restore=false;
   if(err.status===401){login('登录已过期，请重新登录后导出。');return;}
   exportNotice(err.status?err.message:'暂时无法导出，请检查本地服务后重试。',true);
 }finally{unlock(restore);}
}
async function saveRule(body,version){
 const owner=data;
 const rules=await request('workflow-rules','POST',body,undefined,String(version));
 let fresh=null;
 try{
   const next=await request('bootstrap');
   if(!sameAccount(owner.user,next.user)){crossSession('login');return ()=>{};}
   fresh=next;
 }catch{ /* 写入已确认。刷新不成功时保留规则回执，避免重复提交。 */ }
 return ()=>{
   if(owner!==data||!rules.active)return;
   receiveSnapshot(fresh||{...data,rules},Boolean(fresh));
   state.statsSnapshot=null;state.dueOn='';state.attentionViews=null;
   const notice={propose:'提案已提交，等待另一名管理员复核。',approve:'规则已发布。',reject:'已退回提案，现行规则保持不变。'}[body.event];
   render();
   $('button[data-report-view="rules"]')?.focus({preventScroll:true});
   const message=notice+(fresh?'':' 请刷新核对最新日志。');
   window.OHDesk?.feedback?.(message);announce(message);
 };
}
function exportSummary(snapshot,button){
 return outputSummary(snapshot,button,false);
}
function printSummary(snapshot,button){
 return outputSummary(snapshot,button,true);
}
async function outputSummary(snapshot,button,printing){
 if(button.disabled||snapshot?.status!=='ready')return;
 const owner=data,months=state.months,operation=printing?'打印':'导出';
 let read=false;
 let restore=true;
 const leftUnitView=()=>{
   if(!state.reportView||state.reportView==='unit')return false;
   const status=$('[data-ohm-export-status]');
   if(status?.textContent==='正在核对统计数据…')status.textContent='已切换统计视图，已取消本次汇总'+operation+'。';
   return true;
 };
 const unlock=lockOutput(button,owner);
 exportNotice('正在核对统计数据…');
 try{
   const fresh=await request('bootstrap');
   if(!button.isConnected||owner!==data)return;
   if(!sameAccount(owner.user,fresh.user)){restore=false;crossSession('login');return;}
   if(leftUnitView())return;
   read=true;
   const stats=window.OHMonitoringLedger;
   const latest=stats.buildSnapshot(fresh,{department:snapshot.department,today:tz()});
   const output=summaryOutputStatus(latest);
   if(output==='small-group'){
     restore=false;exportNotice('当前统计范围不足 5 人，未'+operation+'。',true);return;
   }
   if(output!=='ready'){
     restore=false;exportNotice('统计暂不可用，未'+operation+'。请刷新后重试。',true);return;
   }
   const changed=state.months!==months||(printing
     ? stats.renderPrintable(snapshot,undefined,months)!==stats.renderPrintable(latest,undefined,months)
     : stats.exportCsv(snapshot,undefined,months)!==stats.exportCsv(latest,undefined,months));
   if(homeSnapshot!==snapshot||changed){
     exportNotice('统计数据或口径已变化，请刷新核对后再'+operation+'。',true);return;
   }
   if(printing){
     finishHomePrint?.();finishHomePrint=stats.printSnapshot(latest,undefined,document,months);
     if(!finishHomePrint)throw Error('未建立打印快照');
     exportNotice('已生成简版打印汇总。');
   }else{
     if(!stats.downloadCsv(latest,undefined,document,months))throw Error('导出失败');
     exportNotice('已导出简版汇总，含近 '+months+' 个月的分组检查量。');
   }
 }catch(err){
   if(!button.isConnected||owner!==data)return;
   if(err.status===401||err.status===403)restore=false;
   if(err.status===401){login('登录已过期，请重新登录后'+operation+'。');return;}
   if(leftUnitView())return;
   exportNotice((read?'暂未'+operation:'统计暂不可用，未'+operation)+'。请重试。',true);
 }finally{unlock(restore);}
}
function ledgerHead(k){
 const compact={employees:['姓名','工号','部门','岗位','状态','下次'],hazards:['危害','类别','部门','岗位','等级'],
  actions:['事项','责任人','截止','状态','编号'],exams:['员工','日期','类型','标记','下次','签收'],
  audit:['操作','操作人','时间','模块','目标记录']};
 const sort=state.sort?.key===k?state.sort:null;
 const {columns}=ledgerView(k);
 return headers[k].map((label,i)=>{
  if(!columns.includes(i))return '';
  const direction=sort?.column===i?sort.direction:(!sort&&k==='exams'&&i===1?'desc':'');
  const order=direction?' aria-sort="'+(direction==='asc'?'ascending':'descending')+'"':'';
  const arrow=direction==='asc'?'M4 8l4-4 4 4M8 4v9':direction==='desc'?'M4 8l4 4 4-4M8 12V3':'M5 6l3-3 3 3M5 10l3 3 3-3';
  const glyph='<svg viewBox="0 0 16 16" aria-hidden="true" stroke="currentColor" stroke-width="1.45" stroke-linejoin="round" stroke-linecap="round" fill="none"><path d="'+arrow+'"/></svg>';
  const action='按'+label+(direction==='asc'?'降序':'升序')+'排列';
  const content='<span>'+label+'</span><span class="compact-sort">'+(compact[k]?.[i]||label)+'</span>'+glyph;
  // Keep a hazard column's name distinct from its sort button's next action.
  const columnName=k==='hazards'?' aria-label="'+h(label)+'"':'';
  return '<th scope="col"'+columnName+order+'><span class="ledger-column-name">'+label+'</span>'+btn('sort',content,'data-column="'+i+'" aria-label="'+action+'" title="'+action+'"','ledger-sort')+'</th>';
 }).join('');
}
function ledgerOrder(k){
 // The default combines fields for tasks and otherwise follows the original list order.
 const defaults={employees:'最新录入',hazards:'最新录入',exams:'最新检查',actions:'待办优先',audit:'最新日志'};
 const current=state.sort?.key===k?state.sort:null;
 const {columns}=ledgerView(k);
 const options=headers[k].map((label,column)=>['asc','desc'].map(direction=>{
  if(!columns.includes(column))return '';
  const selected=current?.column===column&&current.direction===direction?' selected':'';
  const name='按'+label+(direction==='asc'?'升序':'降序')+'排列';
  const short=label==='下次检查日期'?'下次检查':label==='告知与签收'?'告知签收':label;
  return '<option value="'+column+':'+direction+'" aria-label="'+name+'"'+selected+'>排序 · '+short+(direction==='asc'?' ↑':' ↓')+'</option>';
 }).join('')).join('');
 return '<label class="ledger-filter ledger-order"><select id="ledger-order" aria-label="排序方式">'+
  '<option value="" aria-label="默认排序，'+defaults[k]+'">排序 · '+defaults[k]+'</option>'+options+'</select></label>';
}
function changeLedgerOrder(column,direction,{report=true}={}){
 const k=state.module;
 if(!headers[k]||column!==null&&(!Number.isInteger(column)||!headers[k][column]||!['asc','desc'].includes(direction)))return;
 state.sort=column===null?null:{key:k,column,direction};
 clearLedgerReturnNotice();state.page=1;
 const menu=$('#ledger-order');
 if(menu)menu.value=state.sort?column+':'+direction:'';
 $('#ledger-results').outerHTML=tableResult(k);
 if(report)announce(state.sort?'已按'+headers[k][column]+(direction==='asc'?'升序':'降序')+'排列':'已恢复默认排序');
}
function clearLedgerReturnNotice(){
 const target=$('#catalog-notice[data-ledger-return],#catalog-notice[data-column-sort-reset]');
 if(target){target.removeAttribute('data-ledger-return');target.removeAttribute('data-column-sort-reset');target.textContent='';}
}
function ledgerFilters(k,{onlyActive=false}={}){
 if(!['employees','hazards','exams','actions','audit'].includes(k))return '';
 const rows=allOf(k), values=items=>[...new Set(items.filter(Boolean))].sort((a,b)=>a.localeCompare(b,'zh-CN')).map(x=>[x,x]);
 const unavailable=(k==='employees'&&(!Array.isArray(data?.employees)||state.drill?.unavailable))||
   k==='exams'&&(!Array.isArray(data.exams)||!Array.isArray(data.employees)||!Array.isArray(data.notices)||state.drill?.unavailable);
 const chips=[];
 const control=(key,label,choices)=>{
  const current=state.ledgerFilter?.[key];
  if(current&&key!=='department'){
   const choice=choices.find(([value])=>value===current)?.[1]??current;
   chips.push(btn('remove-ledger-filter','<span>'+h(label+'：'+choice)+'</span><span aria-hidden="true">×</span>',
     'data-filter-key="'+key+'" aria-label="'+h('移除筛选：'+label+' '+choice)+'"','active-ledger-filter'));
  }
  const missing=current&&!choices.some(([value])=>value===current);
  const suffix=unavailable?'':key==='notice'&&current==='待登记签收'?'（0）':'（当前无记录）';
  const options=choices.map(([value,name])=>'<option value="'+h(value)+'"'+(current===value?' selected':'')+'>'+h(name)+'</option>');
  if(missing){
   // An empty month reached from the trend still belongs inside the
   // descending date order (including across years), not before it.
   const index=key==='month'?choices.findIndex(([value])=>value<current):0;
   options.splice(index<0?options.length:index,0,'<option value="'+h(current)+'" selected disabled>'+h(current)+suffix+'</option>');
  }
  return '<label class="ledger-filter"><span class="visually-hidden">'+label+'</span><select aria-label="'+label+'" data-ledger-filter="'+key+'"><option value="">全部'+label+'</option>'+
   options.join('')+'</select></label>';
 };
 const examRefs=k==='exams'?indexExamLedger():null;
 const available=rows.filter(r=>!state.drill||state.drill.matchesRecord(r.id)).filter(r=>{
  const department=state.department||state.ledgerFilter?.department;
  return k==='audit'||!department||department===(k==='actions'?person(r):k==='exams'?examRefs.employee(r.employee_id):r)?.department;
 });
 const jobs=()=>control('job','岗位',values(available.map(r=>r.job)));
 const more=k==='employees'?jobs()+control('status','状态',[['active','在岗'],['inactive','离岗']])+
   control('check','检查安排',[['overdue','检查逾期'],['soon',reminderDays()+' 天内到期'],['valid','距到期超过 '+reminderDays()+' 天'],['missing',missingExamLabel()],['unscheduled','未安排'],['inactive','离岗 · 无提醒']]):
  k==='hazards'?jobs()+control('level','等级',[['high','高'],['medium','中'],['low','低']]):
  k==='audit'?control('entity','模块',values(available.map(r=>r.entity)).map(([x])=>[x,auditModule(x)]))+control('actor','操作人',values(available.map(r=>r.actor))):
  k==='exams'?control('month','月份',values(available.map(r=>r.exam_date.slice(0,7))).reverse())+
    control('outcome','管理标记',[['normal','正常'],['review','需复查'],['restriction','岗位限制']])+
    control('notice','告知状态',values(available.map(examRefs.label))):
  k==='actions'?control('status','状态',[['open','待处理'],['in_progress','处理中'],['closed','已办结']])+
  (restrictedScope()?'':control('owner','责任人',values(available.map(r=>r.owner))))+
  control('deadline','期限',[['overdue','已逾期'],['today','今日到期'],['future','以后到期'],['unscheduled','未安排']]):'';
 const chipUndo=state.ledgerChipUndo;
 if(chipUndo?.module===k&&chipUndo.department===state.department&&chipUndo.drill===state.drill&&!state.ledgerFilter?.[chipUndo.key])
   chips.push(btn('restore-ledger-chip','撤销移除','','ledger-chip-undo'));
 const active='<div id="ledger-active-filters" class="ledger-active-filters" role="group" aria-label="已应用筛选"'+(chips.length?'':' hidden')+'>'+chips.join('')+'</div>';
 if(onlyActive)return active;
 const missingScope=k!=='audit'&&!unavailable&&state.department&&!available.length&&Array.isArray(data?.[k])?
   '<span class="caption">'+h(state.department)+'（当前无记录）</span>':'';
 const undo=state.ledgerUndo;
 const restore=undo?.module===k&&undo.department===state.department&&undo.drill===state.drill?
   btn('restore-ledger','恢复筛选','','catalog-undo'):'';
 return '<div class="ledger-filters" aria-label="组合筛选">'+missingScope+more+ledgerOrder(k)+btn('clear-ledger',state.drill?'清除表内筛选':'清除筛选')+restore+'</div>'+
   (window.OHCatalog?.controls(k,headers[k],data,btn)||'')+'<span id="catalog-notice" role="status"></span>'+active;
}
function tableResult(k,day=ledgerBasisDay(k),{auditPageFocus=false}={}){
 const dateBasis=k==='employees'?' data-employee-check-day="'+h(day)+'"':
   k==='actions'?' data-action-deadline-day="'+h(day)+'"':'';
 const trendThrough=trendDrillThrough(k,state.ledgerFilter||{});
 const context=trendThrough?'<p class="caption" data-trend-cutoff>检查趋势：截至 <time datetime="'+h(trendThrough)+'">'+h(trendThrough)+'</time>（北京）。</p>':'';
 const empty=(kind,text,action='')=>'<div id="ledger-results" aria-label="查询结果"'+dateBasis+' data-result="'+kind+'">'+context+'<p class="empty" role="status">'+text+(action?' '+action:'')+'</p></div>';
 if(k==='audit'&&!isAdmin())return empty('restricted','当前账号不能查看操作日志。');
 if(state.drill?.unavailable)return empty('unavailable','该项统计暂不可用，未显示任何明细。',btn('refresh','重读数据'));
 if(!Array.isArray(data?.[k]))return empty('unavailable','暂时无法读取这份台账。',btn('refresh','重读数据'));
 if(k==='exams'&&state.ledgerFilter?.notice){
  if(!Array.isArray(data.employees))return empty('unavailable','暂时无法读取员工资料，无法核对签收范围。',btn('refresh','重读数据'));
  if(!Array.isArray(data.notices))return empty('unavailable','暂时无法读取告知与签收记录。',btn('refresh','重读数据'));
 }
 if(k==='exams'&&(state.department||state.ledgerFilter?.department)&&!Array.isArray(data.employees))
  return empty('unavailable','暂时无法读取员工资料，无法按部门筛选检查。',btn('refresh','重读数据'));
 const schedule=ledgerSchedules(k,day),list=ledgerRows(k,schedule,undefined,day);
 if(!list.length){
  const emptyDrill=()=>empty('filtered','当前已读档案中没有符合这项统计筛选的记录。',btn('return-stats','返回统计'));
  // A confirmed empty statistics cohort cannot regain rows by resetting table filters.
  if(state.drill?.view===k&&state.drill.expectedCount===0)return emptyDrill();
  if(k==='actions'&&state.ledgerFilter?.status==='closed'&&state.ledgerFilter.deadline){
   return empty('filtered','<strong>已办结任务不适用待办期限筛选。</strong><br>可以保留部门、任务状态和其他条件。',btn('clear-action-deadline','只取消期限筛选'));
  }
  if(k==='exams'&&state.ledgerFilter?.notice==='待登记签收'){
   const received=ledgerRows(k,schedule,{...state.ledgerFilter,notice:'已登记签收'}).length;
   return empty('filtered','<strong>当前筛选下没有待登记签收的记录。</strong>'+
    (received?'<br>切换告知状态，保留其他筛选条件。':''),
    received?btn('view-received','查看已登记签收（'+received+' 份）','','btn primary'):btn('clear-ledger','重置筛选'));
  }
  if(state.search||Object.entries(state.ledgerFilter||{}).some(([field,value])=>field!=='department'&&value))return empty('filtered','没有符合当前筛选的记录。',btn('clear-ledger','重置筛选'));
  if(state.drill)return emptyDrill();
  if(k!=='audit'&&(state.department||state.ledgerFilter?.department))return empty('empty','所选部门暂无记录。');
  return empty('empty','尚无记录。');
 }
 const {size,columns}=ledgerView(k),pages=Math.ceil(list.length/size);
 state.page=Math.max(1,Math.min(state.page,pages));
 const visibleRows=list.slice((state.page-1)*size,state.page*size);
 const latestExams=new Map();
 // Use all authorized exams, not just the filtered or paged records.
 if(k==='exams'&&columns.includes(4)){
   const duePeople=new Set(visibleRows.map(row=>row.employee_id));
   if(duePeople.size)for(const exam of allOf('exams')){
     if(!duePeople.has(exam.employee_id)||!ledgerDateValid(exam.exam_date))continue;
     const latest=latestExams.get(exam.employee_id);
     if(!latest||sortExam(exam,latest)<0)latestExams.set(exam.employee_id,exam);
   }
 }
 const displayCell=(value,i,r)=>{
  if(k==='employees'&&i===4)return ledgerNextCheck(value);
  if(k==='exams'&&i===4)return ledgerReceipt(r,value);
  if(k==='exams'&&i===3&&ledgerDateValid(r.exam_date)){
    const latest=latestExams.get(r.employee_id);
    if(emp(r.employee_id)?.status==='inactive'||(latest&&sortExam(latest,r)<0)){
      if(ledgerDateValid(r.next_due))return '<time datetime="'+h(value)+'">'+h(value)+'</time> <small class="caption" title="非当前应检提醒">原档日期<span class="visually-hidden">（非当前应检提醒）</span></small>';
      if(r.next_due===null||r.next_due==='')return '<small class="caption" title="非当前应检提醒">原档未登记<span class="visually-hidden">（非当前应检提醒）</span></small>';
    }
  }
  const flag={employees:[3,r.status],exams:[2,r.outcome],actions:[2,r.status],hazards:[3,r.level]}[k];
  if(flag&&flag[0]===i){
    const tones={normal:'closed',active:'closed',low:'closed',high:'late',medium:'open',review:'open',restriction:'late',in_progress:'progress'};
    return chip(value,tones[flag[1]]||flag[1]);
  }
  if(k==='actions'&&i===1&&r.status!=='closed'&&due(r,day)==='overdue')
    return '<span class="late"><time datetime="'+h(value)+'">'+h(value)+'</time> · 已逾期</span>';
  if(k==='audit'&&i===1)return h(auditTimeText(value));
  if(k==='audit'&&i===2)return h(auditModule(value));
  if(k==='audit'&&i===3)return auditTargetMarkup(r);
  return h(value??'—');
 };
 const employeeDisplayKeys=new Map(),employeeCollisions=new Map();
 // Respect a hidden work code; distinguish only otherwise identical rows on this page.
 if(k==='employees'&&!columns.includes(1)){
   for(const row of visibleRows){
     const values=cells(k,row);
     if(columns.includes(5))values.push(schedule(row));
     const key=JSON.stringify([row.name,...columns.slice(1).map(i=>displayCell(values[i-1],i-1,row))]);
     employeeDisplayKeys.set(row.id,key);
     employeeCollisions.set(key,(employeeCollisions.get(key)||0)+1);
   }
 }
 const actionDisplayKeys=new Map(),actionCollisions=new Map();
 // Respect the hidden task-number column; distinguish only otherwise identical visible rows.
 if(k==='actions'&&!columns.includes(4)){
   for(const row of visibleRows){
     const values=cells(k,row);
     const key=JSON.stringify([firstValue(k,row),ledgerActionIdentity(ledgerActionPerson(row)),actionFollowupDate(row),
       ...columns.slice(1).map(i=>displayCell(values[i-1],i-1,row))]);
     actionDisplayKeys.set(row.id,key);
     actionCollisions.set(key,(actionCollisions.get(key)||0)+1);
   }
 }
 let auditDisplayKeys,auditCollisions;
 // Distinguish only otherwise identical entries in the same filtered results,
 // including when one falls on another page. Keep the stored/CSV columns unchanged.
 if(k==='audit'&&list.length>1){
  auditDisplayKeys=new Map();auditCollisions=new Map();
  const plansById=new Map(allOf('plans').map(row=>[String(row.id),row]));
  const keyFor=row=>{
   const {title,detail}=auditActionText(row),target=auditTargetText(row,plansById);
   return JSON.stringify([title,detail,row.actor,auditTimeText(row.created_at),auditModule(row.entity),target.label,target.detail]);
  };
  for(const row of visibleRows){
   const key=keyFor(row);auditDisplayKeys.set(row.id,key);auditCollisions.set(key,0);
  }
  for(const row of list){
   const key=auditDisplayKeys.get(row.id)??keyFor(row);
   if(auditCollisions.has(key))auditCollisions.set(key,auditCollisions.get(key)+1);
  }
 }
 const rows=visibleRows.map(r=>{
  const employeeNumber=employeeCollisions.get(employeeDisplayKeys.get(r.id))>1?'#'+r.id:'';
  const actionNumber=actionCollisions.get(actionDisplayKeys.get(r.id))>1?'#'+r.id:'';
  const linked=k==='actions'?ledgerActionPerson(r):null;
  const examCode=k==='exams'?emp(r.employee_id)?.code:null,examNumber=k==='exams'?'#'+r.id:'';
  const related=k==='actions'?ledgerActionIdentity(linked):
    examNumber?ledgerExamIdentity(examCode,r.id):'';
  const title=k==='audit'?auditActionMarkup(r,auditCollisions?.get(auditDisplayKeys.get(r.id))>1):k==='actions'&&(related||actionNumber)?
    btn('record',h(firstValue(k,r))+(actionNumber?' <small>'+h(actionNumber)+'</small>':''),
      'data-kind="actions" data-id="'+h(r.id)+'" aria-label="'+h(firstValue(k,r)+(related?'，'+related:'')+(actionNumber?'，任务 '+actionNumber:''))+'"','text-action'):k==='hazards'?
    btn('record',h(firstValue(k,r))+' <small>#'+h(r.id)+'</small>',
      'data-kind="hazards" data-id="'+h(r.id)+'" aria-label="'+h(firstValue(k,r)+'，危害档案 #'+r.id)+'"','text-action'):
    examNumber?btn('record',h(firstValue(k,r)),
      'data-kind="exams" data-id="'+h(r.id)+'" aria-label="'+h(firstValue(k,r)+(examCode?'，工号 '+examCode:'')+'，检查 '+examNumber)+'"','text-action'):
    employeeNumber?btn('record',h(firstValue(k,r))+' <small>'+h(employeeNumber)+'</small>',
      'data-kind="employees" data-id="'+h(r.id)+'" aria-label="'+h(firstValue(k,r)+'，员工档案 '+employeeNumber)+'"','text-action'):
    rec(k,r.id,firstValue(k,r));
  const followupDate=k==='actions'?actionFollowupDate(r):null;
  const meta=(related?'<small>'+h(related)+'</small>':'')+
    (followupDate?'<small class="ledger-current-followup">本轮跟进 <time datetime="'+h(followupDate)+'">'+h(followupDate)+'</time></small>':'');
  const values=cells(k,r);
  if(schedule)values.push(schedule(r));
  const tile=k==='employees'||k==='exams'?'<span class="name-tile" aria-hidden="true" data-hue="'+((r.employee_id||r.id)%5)+'">'+h(Array.from(firstValue(k,r)||'')[0])+'</span>':'';
  return '<tr><td><div class="ledger-name">'+tile+title+meta+'</div></td>'+
   values.map((v,i)=>columns.includes(i+1)?'<td data-label="'+headers[k][i+1]+'">'+displayCell(v,i,r)+'</td>':'').join('')+'</tr>';
 }).join('');
 const paging=pages>1?'<div>'+btn('previous','上一页',state.page===1?'disabled':'')+btn('next','下一页',state.page===pages?'disabled':'')+'</div>':'';
 const custom=columns.length===headers[k].length?'':' data-custom-columns';
 const count='共 '+list.length+' 条',position=' · 第 '+state.page+' / '+pages+' 页';
 const auditSummary=k==='audit'?'<div id="audit-page-summary" class="caption" role="region" tabindex="-1" aria-label="操作日志查询结果：'+count+position+'">'+count+position+'</div>':'';
 return '<div id="ledger-results" aria-label="查询结果"'+dateBasis+custom+'>'+context+auditSummary+'<div class="ledger-scroll"><table aria-label="'+labels[k]+'"><thead><tr>'+ledgerHead(k)+'</tr></thead><tbody>'+rows+'</tbody></table></div>'+
  '<div class="pager"><small '+(auditSummary&&auditPageFocus?'aria-hidden="true"':'role="status"')+'>'+count+(pages>1?position:'')+'</small>'+(window.OHCatalog?.pagination(state.page,pages,size,btn)??paging)+'</div></div>';
}
function factoryHazardOrigin(){
 const trip=factoryHazardLedgers.get(state);
 if(!trip)return null;
 if(((state.area==='people'&&state.module==='hazards'&&(!trip.module||trip.module==='hazards'))||
     (state.area==='actions'&&state.module==='actions'&&trip.module==='actions')||
     (state.area==='people'&&state.module==='employees'&&trip.module==='employees'&&(trip.check||trip.post)))&&state.department===trip.department&&
    accountEpoch===trip.epoch&&data.capabilities?.factory===true&&
    (!data.user.department||data.user.department===trip.department)&&
    (allOf('hazards').some(row=>row.department===trip.department)||
     allOf('employees').some(row=>row.department===trip.department)))return trip;
 factoryHazardLedgers.delete(state);
 return null;
}
function ledger(){
 const k=state.module, group=areas[state.area];
 const placeholder={employees:'搜索姓名、工号或岗位',exams:'查员工、日期、#编号或工号:…',actions:restrictedScope()?'搜索事项、姓名、工号或 #编号':'搜索事项、姓名、工号、责任人或 #编号',hazards:'搜索危害因素、类别、岗位或 #编号',audit:'搜索操作、操作人、时间或模块'}[k]||'在当前台账中查找';
 const reference=k==='exams'?['ledger-exam-query-hint',42]:k==='hazards'?['ledger-hazard-query-hint',3]:k==='actions'?['ledger-action-query-hint',2]:null;
 const searchHint=reference?'<span id="'+reference[0]+'" class="visually-hidden">输入 #编号精确查找，例如 #'+reference[1]+'。'+(k==='exams'||k==='actions'?'也可输入「工号:」加完整工号，例如「工号:#4」。':'')+'当前台账筛选仍然适用。</span>':k==='audit'?'<span id="ledger-audit-query-hint" class="visually-hidden">可按日志流水 #编号精确查询，与业务编号不同。当前筛选仍然适用。</span>':'';
 const importBtn=k==='employees'&&isAdmin()&&data.capabilities?.rosterImport?btn('roster','导入名册'):
   k==='hazards'&&isAdmin()?btn('edit-hazard',icon('plus')+'登记危害因素','','btn primary'):
   k==='employees'&&isAdmin()?btn('intake',icon('plus')+'新增员工','data-mode="employee-create"','btn primary'):
   k==='exams'&&isAdmin()?btn('intake',icon('plus')+'登记检查结果','data-mode="exam-registration"','btn primary'):'';
 const addEmployee=k==='employees'&&isAdmin()&&data.capabilities?.rosterImport?btn('intake',icon('plus')+'新增员工','data-mode="employee-create"','btn primary'):'';
 const tabs=group&&group.items.length>1?'<nav class="subnav" aria-label="当前工作区模块">'+group.items.filter(x=>Array.isArray(data[x])).map(x=>btn('module',h(labels[x]),'data-module="'+x+'"'+(x===k?' aria-current="page"':''),'')).join('')+'</nav>':'';
 const trip=factoryHazardOrigin();
 const drillReturn=k==='actions'&&state.statsOrigin?btn('return-stats',icon('back')+'返回统计','data-report-drill-back'):btn('return-stats','返回统计');
 const resume=state.statsOrigin&&!state.drill?btn('return-stats',icon('back')+'返回监护统计','','text-action report-back'):
   trip?btn('factory-hazard-ledger-back',icon('back')+(trip.text?'返回文字巡查 · ':trip.ground?'返回地面巡查 · ':trip.fromGround?'返回厂区鸟瞰 · ':'返回 ')+h(trip.code+' '+trip.department),'','text-action report-back'):'';
 return path(k==='actions'?'工作台':k==='audit'?'统计与审计':group?.title||'系统管理')+resume+'<div class="hero ledger-hero"><div><h1 tabindex="-1" id="view-title">'+labels[k]+'</h1><p class="visually-hidden">'+(k==='hazards'&&!isAdmin()?(restrictedScope()?'查阅本部门已登记的危害因素。防护与管理措施不在当前账号查阅范围。':'按部门和岗位查看已登记的危害因素及防护措施。'):description[k])+'</p>'+(!isAdmin()&&k!=='audit'?'<p class="visually-hidden">当前为只读账号，可查看记录，不能新增或修改。</p>':'')+'</div><div class="doc-tools">'+importBtn+addEmployee+'</div></div>'+tabs+(state.drill?'<div class="drill-label"><span>统计筛选：'+h(state.drill.label)+' · '+h(state.drill.asOf)+'（北京） · '+h(state.drill.department||'全单位')+' · '+(state.drill.unavailable?'统计暂不可用':'快照 '+h(state.drill.expectedCount)+' 条')+'</span>'+btn('clear-drill','清除统计筛选')+drillReturn+'</div>':'')+'<section class="ledger" data-table="'+k+'">'+(k==='audit'?'<p class="audit-explainer">每行是一条操作留痕。「被操作的记录」标明关联的业务编号（如有）。时间为北京时间，CSV 保留原始文案。</p>':'')+'<div class="table-tools"><div class="ledger-search">'+icon('search')+'<input id="ledger-q" type="search" aria-label="在当前台账中查找"'+(reference?' aria-describedby="'+reference[0]+'"':k==='audit'?' aria-describedby="ledger-audit-query-hint" title="可粘贴详情的日志流水 #编号"':'')+' placeholder="'+h(placeholder)+'" autocomplete="off" value="'+h(state.search)+'">'+searchHint+'<span class="caption">当前台账</span></div>'+ledgerFilters(k)+'</div>'+tableResult(k)+'</section>';
}
function fact(k,v){return '<div><dt>'+h(k)+'</dt><dd>'+h(v??'—')+'</dd></div>'}
function examReceiptDetails(receipt){
 const id=Number(receipt.id),candidate=examination(id);
 const exam=candidate?.employee_id===receipt.record?.employee_id?candidate:null;
 const task=exam&&allOf('actions').find(row=>row.id===Number(receipt.auto_action_id)&&row.exam_id===exam.id);
 return {id,exam,task};
}
function examReceiptMarkup(prefix,{id,exam,task},next,{screenOnly=false}={}){
 return '<aside id="'+prefix+'" class="notice" '+(screenOnly||prefix==='list-exam-receipt'?'data-sensitive-print ':'')+'aria-labelledby="'+prefix+'-title">'+
  '<h2 id="'+prefix+'-title" tabindex="-1" aria-describedby="'+prefix+'-next">检查记录 #'+h(id)+' 已保存</h2>'+
  '<p id="'+prefix+'-next">'+h(next)+'</p>'+
  (exam?rec('exams',exam.id,'查看本次检查'):'')+(task?' '+rec('actions',task.id,'查看跟进任务'):'')+'</aside>';
}
function documentView(k,r,{inDrawer=false,employeeExamReceipt=null,employeeEditReceipt=null}={}){
 // The drawer's toolbar already names the category. Keep the record number
 // separate from the person's work code; standalone pages still need both.
 const caption=inDrawer?(k==='employees'?'档案编号':'记录编号')+' #'+r.id:labels[k]+' · #'+r.id;
 const employeeReadback=k==='employees'&&isAdmin()&&employeeReadbacks.has(r.id);
 const editSaved=inDrawer&&k==='employees'&&isAdmin()&&!employeeReadback&&employeeEditReceipt?.id===r.id;
 const changedEdit=editSaved&&['code','name','department','job','status'].some(key=>
   Object.hasOwn(employeeEditReceipt.record||{},key)&&Object.hasOwn(r,key)&&employeeEditReceipt.record[key]!==r[key]);
 const previous=state.trail.at(-1);
 const backToEmployee=!inDrawer&&k==='hazards'&&state.area!=='factory'&&previous?.record?.kind==='employees'&&emp(previous.record.id)&&
   previous.kind===k&&previous.id===r.id&&previous.action==='record'&&previous.command==='employee-hazard'&&previous.finder===null;
 const backName=backToEmployee?'返回员工档案':'返回';
 const base=(window.OHDesk&&state.module===k&&['employees','hazards'].includes(k)?'':path('记录详情'))+'<div class="hero"><div><div class="caption">'+caption+'</div><h1 id="view-title" tabindex="-1">'+h(firstValue(k,r))+'</h1></div><div class="doc-tools">'+(k==='hazards'&&isAdmin()?btn('edit-hazard','编辑危害因素','data-id="'+r.id+'"','btn primary'):'')+
 (employeeReadback?btn('employee-readback','重读档案','data-id="'+r.id+'" aria-describedby="employee-readback-notice"','btn primary'):
   k==='employees'&&isAdmin()?btn('intake','编辑档案','data-mode="employee-edit" data-id="'+r.id+'"'+(editSaved?' aria-describedby="employee-edit-receipt"':''))+btn('intake','登记检查','data-mode="exam-registration" data-employee="'+r.id+'"','btn primary'):'')+btn('back',icon('back')+backName,'aria-label="'+(backToEmployee?backName:'返回上一级')+'"')+'</div></div>';
 const savedEdit=editSaved?'<p id="employee-edit-receipt" class="notice" role="status" data-sensitive-print>员工档案 #'+h(r.id)+' 已保存。'+(changedEdit?'当前档案与本次保存回执不同，请核对当前值。':'')+'</p>':'';
 let body=(employeeReadback?'<p id="employee-readback-notice" class="notice" role="status">员工档案 #'+h(r.id)+' 已保存。详情暂未刷新，不用重复保存。</p>':'')+
   '<section><h2>记录信息</h2><dl class="facts">'+cells(k,r).map((v,i)=>fact(headers[k][i+1],v)).join('')+'</dl></section>';
 let receiptMarkup='';
 if(k==='employees'){
   const rows=allOf('exams').filter(e=>e.employee_id===r.id).sort(sortExam),latest=rows[0];
   if(employeeExamReceipt?.record?.employee_id===r.id){
     const details=examReceiptDetails(employeeExamReceipt),{exam,task}=details;
     receiptMarkup=examReceiptMarkup('employee-exam-receipt',details,
       task?'已生成跟进任务 #'+task.id+'。':exam?'已回到原员工档案。':'当前页尚未显示这次检查，请刷新核对，不用重复登记。');
   }else if(isAdmin()&&employeeExamReceipt){
     const details=examReceiptDetails(employeeExamReceipt),recipient=details.exam&&emp(details.exam.employee_id);
     if(recipient)receiptMarkup=examReceiptMarkup('employee-exam-receipt',details,
       '本次检查登记给 '+recipient.name+'（工号 '+recipient.code+'），不属于当前员工档案。',{screenOnly:!inDrawer});
   }
   const next=ledgerSchedules('employees')(r);
   const nextLabel=restrictedScope()&&(next.date||next.state==='unscheduled')?'下次应检（按本部门可见检查）':'下次应检';
   const checkSummary='<p class="person-next" data-next="'+next.state+'">'+nextLabel+
    (next.date?' <time datetime="'+h(next.date)+'">'+h(next.date)+'</time>':'')+
    (next.label?' <span>'+h(next.label)+'</span>':'')+'</p>';
   const work=allOf('actions').filter(t=>person(t)?.id===r.id&&t.status!=='closed').sort(sortDue);
   // Add a record number only when the shown title and deadline cannot distinguish two tasks.
   const taskIdentity=t=>JSON.stringify([t.title,t.due_date||'']),taskLabels=new Map();
   for(const t of work){const key=taskIdentity(t);taskLabels.set(key,(taskLabels.get(key)||0)+1);}
   const taskLabel=t=>taskLabels.get(taskIdentity(t))>1?t.title+' · #'+t.id:t.title;
   const risks=employeeVisibleHazards(data,r);
   const hazardLabel=window.OHRoute?.hazardLabeler?.(risks)||(x=>x.name);
   const missing=key=>!Array.isArray(data?.[key]);
   const membership=employeeVisiblePlans(data,r).map(({id,day,status,label})=>
     '<li>'+rec('plans',id,label)+'<span class="caption">'+h(day)+' · '+status+'</span></li>');
   body+='<section class="person-plans"><div><h2>应检计划</h2>'+
    (isAdmin()&&!employeeReadback&&data.capabilities?.planRosterRevision?btn('plan-person',icon('plus')+'为此人建计划','data-kind="employees" data-id="'+r.id+'"','text-action'):'')+'</div>'+
    (missing('plans')?'<p class="empty">计划数据不可用。</p>':membership.length?'<ul class="linked-list">'+membership.join('')+'</ul>':'<p class="empty">'+(restrictedScope()?'本部门暂无可见应检计划。':'尚未加入应检计划。')+'</p>')+'</section>';
   const historyLabel=e=>e.exam_date+' · '+lab(e.exam_type),historyCounts=new Map();
   for(const e of rows){const label=historyLabel(e);historyCounts.set(label,(historyCounts.get(label)||0)+1);}
   const history=rows.map(e=>{
    const label=historyLabel(e),number='#'+e.id;
    const link=historyCounts.get(label)>1&&Number.isSafeInteger(e.id)&&e.id>0?
      btn('record',h(label+' · '+number),'data-kind="exams" data-id="'+e.id+'" aria-label="'+h(label+'，检查 '+number)+'"','text-action'):
      rec('exams',e.id,label);
    return '<li>'+link+'<span class="caption">'+h(lab(e.outcome))+'</span></li>';
   }).join('');
   body+='<section><h2>健康检查</h2>'+(missing('exams')?'<p class="empty">检查资料暂不可用，可刷新后核对。</p>':latest?checkSummary:'<p class="empty">'+(restrictedScope()?'本部门暂无可见检查。':'尚无检查记录。')+'</p>')+
    (rows.length?'<ul class="linked-list">'+history+'</ul>':'')+'</section>';
   body+='<section><h2>待跟进事项</h2>'+((missing('actions')||missing('exams'))?'<p class="empty">处置或关联检查资料暂不可用。</p>':work.length?'<ul class="linked-list">'+work.map(t=>'<li>'+rec('actions',t.id,taskLabel(t))+'<span class="caption">'+(t.due_date?'截止 '+h(t.due_date):'未安排')+'</span></li>').join('')+'</ul>':'<p class="empty">没有未办结任务。</p>')+'</section>';
   const retainedPost=r.status==='inactive';
   body+='<section><h2>'+(retainedPost?'留存岗位对应的当前危害登记':'同部门、同岗位的危害登记')+'</h2>'+
    (retainedPost&&!missing('hazards')?'<p class="caption">仅作岗位查阅，不代表此人离岗前的危害登记或实际接触。</p>':'')+(missing('hazards')?'<p class="empty">危害登记资料暂不可用。</p>':risks.length?'<ul class="linked-list">'+risks.map(x=>'<li>'+btn('record',h(hazardLabel(x)),'data-kind="hazards" data-id="'+h(x.id)+'" data-command="employee-hazard"','text-action')+'<span class="caption">'+h(lab(x.level))+'</span></li>').join('')+'</ul>':'<p class="empty">没有匹配的登记。这不代表岗位没有风险。</p>')+'</section>';
 }
 if(k==='employees'&&window.OHPositions)body+=window.OHPositions.history({data,employee:r,h});
 if(k==='hazards'){
   const restrictedMeasures=document.documentElement.dataset.deployment==='enterprise'&&!isAdmin()&&!Object.hasOwn(r,'measures');
   body+='<section><h2>防护与管理措施</h2><p class="user-detail">'+h(restrictedMeasures?'当前账号无权查看防护与管理措施。':r.measures||'尚未登记防护或管理措施。')+'</p></section>';
   const model=state.area!=='factory'&&sceneForRecord(r);
   if(model)body+='<section class="scene-check"><h2>位置示意</h2><p class="user-detail">'+h(model.description)+'</p>'+
     btn('record-scene',icon('factory')+'在三维中看位置','data-id="'+r.id+'"','btn')+'</section>';
   if(measurementsAllowed())body+='<section data-hazard-measurements data-sensitive-print></section>';
 }
 if(k==='actions'){
   const e=examination(r.exam_id),p=person(r);
   body+='<section><h2>处理结果</h2><p>'+h(r.resolution||'尚未记录处理结果。')+'</p></section><section><h2>关联记录</h2>'+(e?rec('exams',e.id,'检查 · '+e.exam_date):'<p class="caption">暂无关联检查。</p>')+(p?'<div>'+rec('employees',p.id,p.name+' · 员工档案')+'</div>':'')+'</section>';
 }
 if(k==='exams'){
    const p=emp(r.employee_id), n=notice(r.id), t=allOf('actions').filter(x=>x.exam_id===r.id);
    body+='<section><h2>告知与签收</h2><dl class="facts">'+fact('告知日期',n?.notified_on)+fact('签收日期',n?.receipt_on)+'</dl></section><section><h2>相关处置</h2>'+(t.length?t.map(x=>'<div>'+rec('actions',x.id,x.title)+'</div>').join(''):'<p class="caption">暂无关联处置。</p>')+'</section>'+(p?'<section><h2>人员</h2>'+rec('employees',p.id,p.name+' · 员工档案')+'</section>':'');
 }
 return '<div class="document">'+base+savedEdit+receiptMarkup+'<div class="document-sections">'+body+'</div>'+renderRecordAudit(data,k,r.id)+'</div>';
}
function render({measurementRead=null,employeeExamReceipt=null,employeeEditReceipt=null,listExamReceipt=null,factoryTextAfterScope=false,factoryTextDirect=false,compactDay,positionHistoryReturn,positionPostReturn,positionScopeChange=false}={}){
 if(!data)return;
 // Leave our bookmark only on a top-level workspace change, including
 // one made while the scene is still loading; record/case trips are not
 // new workspace navigation and must keep their current return path.
 if(renderedArea==='factory'&&state.area!=='factory'&&!state.record&&!state.trail.length)
   replaceFactoryBookmark(false);
 renderedArea=state.area;
 if(state.area==='measurements'&&!measurementEntry()){
   resetWorkspaceNavigation();state={...stub,area:'people',module:'hazards',department:selectedDepartment(),trail:[]};
 }
 const visit=state.record,record=visit && allOf(visit.kind).find(r=>r.id===visit.id);
 if(!record&&state.area==='measurements'){standaloneMeasurement();return;}
 if(!record&&state.area==='factory'&&data.capabilities?.factory){
   shell('<section id="factory-root" data-sensitive-print tabindex="-1"><p role="status">正在载入'+(factoryTextDirect?'文字巡查':'三维厂区')+'…</p></section>');
   const host=$('#factory-root'),owner=data,ownerState=state,trip=factoryRecordTrips.get(state);
   const taskResume=factoryTaskReturn.get(state);factoryTaskReturn.delete(state);
   const ledgerResume=factoryLedgerReturns.get(state);factoryLedgerReturns.delete(state);
   const modelRecord=trip&&sceneForRecord(allOf('hazards').find(r=>r.id===trip.id))===trip.model?trip.model:null;
   // The active mount owns the tab title. Delayed renderer work must not
   // rename a different workspace (or an archive opened from this one).
   const setFactoryTitle=mode=>{
     if(owner===data&&ownerState===state&&host?.isConnected&&$('#factory-root')===host&&
        state.area==='factory'&&!state.record&&!caseActive)
       document.title=(mode==='text'?'文字巡查':'三维厂区')+' · 职业健康';
   };
   setFactoryTitle(factoryTextDirect||factoryTextAfterScope||ledgerResume?.text?'text':'3d');
   import('./factory.js').then(({mountFactory})=>{
     if(!host?.isConnected||owner!==data||ownerState!==state)return;
     const modelSelect=!!modelRecord&&!trip.opened;
     if(modelSelect)trip.opened=true;
     disposeFactory=mountFactory(host,{data,state,h,icon,today:tz(),getToday:tz,modelRecord,modelSelect,taskResume,factoryTextAfterScope,factoryTextDirect,groundResume:ledgerResume?.ground,namedYardResume:ledgerResume?.namedYard,textResume:ledgerResume?.text,indoorResume:ledgerResume?.indoor,checkResume:ledgerResume?.check,postResume:ledgerResume?.post,hazardListResume:ledgerResume?.hazardList,
       setInspectionMode:setFactoryTitle,rememberTask:(button,source)=>{
         if(owner===data&&ownerState===state&&host.contains(button))
           factoryTaskSources.set(button,{...source,scope:selectedDepartment(),epoch:accountEpoch});
       },open:(department,kind,filter,sceneContext)=>{
       if(owner!==data||!host.isConnected)return;
       if(data.user.department&&data.user.department!==department)return;
       // The authorized overview ledger is a read-only detour, not a new workbench visit.
       const homeOrigin=kind==='hazards'&&!filter&&sceneContext?.inside===false&&!sceneContext.text&&!sceneContext.fromGround&&
         sceneContext.priorOutdoorScope===department&&department===selectedDepartment()?factoryHomeTrips.get(state):null;
       const post=kind==='employees'&&sceneContext?.post, hazardList=kind==='hazards'&&sceneContext?.hazardList;
       // The room's plain hazard ledger is a read-only detour from this verified source.
       const recordLedger=kind==='hazards'&&!filter&&!hazardList&&modelRecord&&sceneContext?.inside===true&&
         sceneContext.code===modelRecord.code&&department===modelRecord.dept&&selectedDepartment()===trip?.department;
       state.department=department;
       const source=sceneContext&&(post||hazardList||recordLedger||!modelRecord&&(['hazards','actions'].includes(kind)||kind==='employees'&&sceneContext.check))?
         {...sceneContext,module:kind,department,epoch:accountEpoch,recordOrigin:(post||hazardList||recordLedger)&&modelRecord?trip:null,
           ...(recordLedger?{recordLedger:true}:{}),homeOrigin}:null;
       area(kind==='actions'?'actions':'people',kind,filter,null,source);
     }});
   }).catch(()=>{
     if(!host?.isConnected||owner!==data||ownerState!==state)return;
     const notice=host.querySelector(':scope > p[role="status"]')||document.createElement('p');
     if(!notice.isConnected){notice.setAttribute('role','status');host.replaceChildren(notice);}
     notice.textContent=factoryTextDirect?'暂未载入文字巡查。可返回今日工作重试。':'暂未载入三维厂区。点击右上角「刷新数据」重试。';
   });
   return;
 }
 if(!record&&state.module==='positions'&&window.OHPositions){
   shell(path('人员与现场')+window.OHPositions.render({data,scope:state.department||'',h,btn,icon,historyReturn:positionHistoryReturn,postReturn:positionPostReturn,keepScopeView:positionScopeChange}));
   window.OHPositions.activate();document.title='岗位人员 · 职业健康';return;
 }
 if(!record&&state.area==='schedule'&&window.OHSchedule){
   const options={data,state,today:tz(),getToday:tz,btn,icon,h,lab};
   shell(path('工作台')+window.OHSchedule.render(options));
   window.OHSchedule.activate(options);
   document.title='工作日程 · 职业健康';return;
 }
 if(!record&&state.area==='stats'){
   const methodOpen=Boolean($('#stats-root details.ohm-method[open]')?.getClientRects().length);
   shell((window.OHDesk?path(isAdmin()?'统计与审计':'统计分析'):'')+'<div class="stats-trail">'+path('监护统计')+btn('area',icon('back')+'返回工作台','data-area="home"')+'</div>'+staleDateHint('stats')+'<div id="stats-root" '+(window.OHDesk?'data-external-scope':'')+' data-sensitive-print></div><div id="analytics"></div>');
   if(!window.OHMonitoringLedger){
     const root=$('#stats-root');
     root.setAttribute('role','status');
     root.textContent='统计模块未加载，请重新加载网页后再试。';
     return;
   }
   mountedStats=window.OHMonitoringLedger.mount($('#stats-root'),{getData:()=>data,getToday:tz,getMonths:()=>state.months,onRendered:container=>{
      disposeReference?.();
      disposeReference=window.OHReference?.mount?.(container,{state,data,h,save:saveRule});
    },onExport:exportSummary,onPrint:printSummary,onRetry:()=>hydrate(false),department:state.statsDepartment,initialSnapshot:state.statsSnapshot,onDrill:(d,snap)=>{
    const key=d.view, area=key==='employees'?'people':key==='actions'?'actions':'health';
    // Pointer and touch activation need not focus the clicked statistic.
    const statsOrigin={...reportPosition(),drill:key+'|'+d.filter};
    state={...stub,trail:[],area,module:key,department:snap.department,statsOrigin,drill:d,statsSnapshot:snap,statsDepartment:snap.department};render();$('#view-title').focus();
   }});
   if(methodOpen)$('#stats-root details.ohm-method')?.setAttribute('open','');
   homeSnapshot=mountedStats.getSnapshot();
   if(window.OHOverview&&$('#analytics'))$('#analytics').innerHTML=window.OHOverview.render(data,homeSnapshot,state.months,icon);
   if(window.OHDesk&&$('#analytics'))$('#stats-root .ohm-report')?.before?.($('#analytics'));
   detachGuide=window.OHDesk?.reportGuide?.();
   markAgedDate(tz());document.title='监护统计 · 职业健康';return;
 }
 if(!record&&state.module==='plans'){
   const tabs='<nav class="subnav" aria-label="职业监护"><button type="button" data-a="module" data-module="exams">实际检查</button><button type="button" data-a="module" data-module="plans" aria-current="page">应检计划</button></nav>';
   const prior=state.trail.at(-1),fromCase=prior?.type==='case-transfer';
   const returnLink=fromCase?btn('back','← 返回关联记录','id="case-plan-back"','btn'):
     prior?.type==='workbench-plan-draft'?btn('back',icon('back')+'返回员工档案','id="workbench-plan-back"','text-action report-back'):
     prior?.type==='workbench-plan-view'?btn('back',icon('back')+'返回安排检查','id="workbench-existing-plan-back"','text-action report-back'):
     prior?.type==='finder-plan'?btn('back',icon('back')+'返回搜索结果','id="finder-plan-back"','text-action report-back'):'';
   shell((window.OHDesk?path('职业监护'):'')+tabs+returnLink+'<div id="plan-root" data-sensitive-print></div>');
   const planRoot=$('#plan-root');
   if(!window.mountPlanWorkspace){planRoot.textContent='应检计划组件未加载。请刷新浏览器页面，再打开应检计划。';return;}
   const initialArrange=state.initialArrange;
   state.initialArrange=null;
   const initialEmployee=state.planEmployee;state.planEmployee=null;
   planUI=window.mountPlanWorkspace({root:planRoot,initialArrange,initialEmployee,request,getSnapshot:()=>data,onSnapshot:receiveSnapshot,
    registrationReceipts:planRegistrationReceipts,
    onAuthLost:why=>login(why||'登录已过期，请重新登录。'),renderAudit:renderRecordAudit,initialPlanId:state.planId,initialNavigation:state.planView,day:tz,
    returnEmployeePlan:prior?.type==='employee-plan'?prior.planId:null,onReturnEmployee:stepBack,
    returnWorkbenchPlan:prior?.type==='workbench-plan-view'?prior.planId:null,
    openExam:(id,origin)=>{rememberPlan(origin.returnPlanId,{preserveChecked:true});showRecord('exams',id,origin.returnFocus);},
    openEmployee:(id,origin)=>{rememberPlan(origin.returnPlanId,{preserveChecked:true});showRecord('employees',id,origin.returnFocus);},
    registerExam:(context,onReturn)=>{openIntake('exam-registration',{employeeId:context.employeeId,planContext:context,origin:{onReturn},trigger:document.activeElement});}
   });
   document.title='应检计划 · 职业健康';return;
 }
 if(record&&window.OHDesk&&window.OHPositions&&state.module==='positions'&&['employees','hazards'].includes(visit.kind)&&state.trail.length===1&&state.trail[0].finder===null){
   const list=window.OHPositions.render({data,scope:state.department||'',h,btn,icon});
   shell(path('人员与现场')+list.replace('id="view-title"','id="list-heading"'));
   window.OHPositions.activate();
   const drawer=prepareDrawer(visit.kind,record.id,state.trail[0]);
   drawer.insertAdjacentHTML('beforeend',documentView(visit.kind,record,{inDrawer:true,employeeExamReceipt,employeeEditReceipt}));
   drawer.showModal();window.scrollTo({top:state.trail[0].scroll||0});
 }else if(record&&window.OHDesk&&visit.kind===state.module&&['employees','hazards'].includes(visit.kind)&&state.trail.length===1&&state.trail[0].finder===null){
   shell(ledger().replace('id="view-title"','id="list-heading"'));
   const drawer=prepareDrawer(visit.kind,record.id,state.trail[0]);
   drawer.insertAdjacentHTML('beforeend',documentView(visit.kind,record,{inDrawer:true,employeeExamReceipt,employeeEditReceipt}));
   drawer.showModal();window.scrollTo({top:state.trail[0].scroll||0});
 }else {
   const content=record?documentView(visit.kind,record,{employeeExamReceipt}):state.area==='home'?home(compactDay):ledger();
   const receipt=listExamReceipt&&listExamRoute()?
     examReceiptMarkup('list-exam-receipt',listExamReceipt,
       (listExamReceipt.task?'已生成跟进任务 #'+listExamReceipt.task.id+'。':'')+'告知与签收：'+noticeLabel(listExamReceipt.exam)+'。可打开本次检查核对。'):'';
   shell(receipt+content);
   if(compactDay)markAgedDate(tz());
 }
 if(visit?.kind==='hazards'&&record&&measurementsAllowed()){
   const host=$('#record-drawer[open] [data-hazard-measurements]')||$('#shell-body [data-hazard-measurements]');
   const owner=state,epoch=accountEpoch,scope=selectedDepartment();
   const current=()=>epoch===accountEpoch&&owner===state&&state.record===visit&&scope===selectedDepartment()&&
     measurementsAllowed()&&allOf('hazards').includes(record);
   if(host)hazardMeasurements.mount(host,{id:record.id,visit,scope,current,initialRead:measurementRead,
     receiptContext:()=>({enabled:data?.capabilities?.hazardMeasurementReceipts===true,actor:data?.user?.username,role:data?.user?.role,enterprise:!!data?.user?.enterprise,department:data?.user?.department||''}),
     canWrite:()=>current()&&isAdmin()&&record.id===3&&sceneForRecord(record)?.key==='fume-hood',
     onExpired:write=>login(write?'登录已过期。请重新登录后核对本次检测记录，不用直接重复登记。':'登录已过期，请重新登录。')});
 }
 document.title=(record?labels[visit.kind]:areas[state.area]?.title||labels[state.module])+' · 职业健康';
}
const isCaseKind=k=>k==='actions'||k==='exams';
function rememberPlan(id,options){
 const view=planUI?.navigationState?.(options);
 if(view)state.planView=view;
 if(id!==undefined)state.planId=id;
 else if(view)state.planId=view.planId;
}
function signatureQueueOrigin(kind,id,source,reader,readerRow){
 if(state.area!=='home'||state.board!=='awaiting'||state.record||!isAdmin()||kind!=='exams'||
    !notice(id)?.notified_on||notice(id)?.receipt_on)return null;
 const list=source?.closest?.('.ar-reader[data-view="awaiting"]'),pane=list?.querySelector('#attention-detail');
 const quick=reader&&source.dataset.a==='quick-note'&&source.dataset.command==='receipt'&&Number(readerRow?.dataset.id)===id;
 // Narrow screens open the same examination directly from its queue row.
 const compactRow=!pilotMode&&!data.user.enterprise&&!data.user.department&&source?.isConnected&&
   source.matches('.attention-row[data-a="record"][data-kind="exams"]')&&Number(source.dataset.id)===id&&
   pane&&!pane.getClientRects().length&&source.getClientRects().length;
 if(!list||(!quick&&!compactRow))return null;
 const ids=[...list.querySelectorAll('.attention-row[data-kind="exams"]')].map(el=>Number(el.dataset.id));
 const at=ids.indexOf(id);
 return at<0?null:{id,after:ids.slice(at+1),before:ids.slice(0,at).reverse(),scope:selectedDepartment(),user:data.user,epoch:accountEpoch};
}
const sameSignatureQueue=q=>Boolean(q&&state.area==='home'&&state.board==='awaiting'&&!state.record&&isAdmin()&&
 q.epoch===accountEpoch&&q.scope===selectedDepartment()&&sameAccount(q.user,data.user));
function settleSignatureReturn(anchor){
 const q=anchor?.signatureQueue;
 if(!sameSignatureQueue(q)||!q.day||notice(q.id)?.receipt_on!==q.day||!examination(q.id))return '';
 if(q.scope&&emp(examination(q.id).employee_id)?.department!==q.scope)return '';
 const ledger=window.OHMonitoringLedger,report=ledger?.buildSnapshot(data,{today:tz(),department:q.scope});
 if(!report?.panels?.signatures||report.department!==q.scope)return '';
 const visible=allOf('exams').filter(e=>ledger.hasRecord(report,'exams','awaiting',e.id));
 const ids=new Set(visible.map(e=>e.id));
 if(ids.has(q.id))return '';
 const first=visible.sort((a,b)=>(notice(a.id)?.notified_on||'').localeCompare(notice(b.id)?.notified_on||'')).at(0)?.id;
 const next=q.after.find(id=>ids.has(id))||q.before.find(id=>ids.has(id))||first;
 q.next=next||null;
 const selection=next?{board:'awaiting',id:next}:null;
 state.attentionSelection=selection;
 state.attentionViews={...state.attentionViews,awaiting:selection};
 return '检查记录 #'+q.id+' 已登记签收。'+(ids.size?'当前还有 '+ids.size+' 份待登记签收。':'当前范围已无待登记签收。');
}
const workbenchTaskReadLinks={
 employees:'#workbench-task-preview .subject-line [data-a="record"][data-kind="employees"]',
 exams:'#workbench-task-preview .reader-exam .reader-heading [data-a="record"][data-kind="exams"]',
 hazards:'#workbench-task-preview .exposure-context [data-a="record"][data-kind="hazards"]'
};
const taskReaderLog=(pane,id)=>pane.querySelector('.followups[data-place="reader"][data-task="'+id+'"] details.fu-log');
const reportExamLedger=()=>['month','outcome','exams'].includes(state.statsOrigin?.dimension);
function recordAnchor(kind,id,source){
 const finder=source?.closest?.('#finder[open]'),launch=finder&&finderLaunches.get(finder);
 const finderCase=!pilotMode&&!data.user.enterprise&&!data.user.department&&launch?.epoch===accountEpoch&&
   isCaseKind(kind)&&source.isConnected&&source.matches('#find-hits button[data-a="record"][data-kind="'+kind+'"][data-id="'+id+'"]')?
   {epoch:accountEpoch,user:data.user,scope:selectedDepartment()}:null;
 const reader=source?.closest?.('#attention-detail'),readerRow=reader?.closest('.ar-reader')?.querySelector('.attention-row[aria-pressed="true"]');
 const readerOrigin=reader&&!window.OHAttentionReader?.isForwardedRowRead?.(source)?'preview':'row';
 const sheet=source?.closest?.('#record-drawer[open] .document'),drawer=sheet?.closest('#record-drawer');
 const queue=queueOrigin(source);
 const taskReadLink=workbenchTaskReadLinks[kind];
 const taskReadPane=queue&&taskReadLink&&state.board==='tasks'&&!compactQueue()&&source?.matches?.(taskReadLink)
   ? source.closest('#workbench-task-preview') : null;
 const taskReadTop=Number.isFinite(taskReadPane?.scrollTop)?Math.max(0,taskReadPane.scrollTop):0;
 const followupOpen=isAdmin()&&taskReadPane&&taskReaderLog(taskReadPane,queue.id)?.open===true;
 // The post table and its employee drawer can both link the same hazard.
 const positionDrawer=kind==='hazards'&&state.module==='positions'&&state.record?.kind==='employees'&&
   drawer?.dataset.kind==='employees'&&Number(drawer.dataset.id)===state.record.id?
   {olderOpen:sheet.querySelector('.ps-history details')?.open===true}:null;
 const postPerson=kind==='employees'&&!state.record&&state.area==='people'&&state.module==='positions'&&
   source?.isConnected&&source.dataset.a==='record'&&source.dataset.kind===kind&&Number(source.dataset.id)===id&&
   source.closest('#positions-root .ps-posts .ps-people')?emp(id):null;
 const positionPost=postPerson?.status==='active'?{employeeId:id,department:postPerson.department,job:postPerson.job,
   scope:selectedDepartment(),epoch:accountEpoch,user:data.user}:null;
 const fold=kind==='actions'&&!state.record&&state.area==='people'&&state.module==='positions'&&
   source?.isConnected&&source.dataset.command==='coverage-record'&&Number(source.dataset.id)===id&&
   source.closest('#positions-root [data-coverage-metric="pending"]')?.closest('details[open][data-coverage-post]');
 const coverageTask=fold&&allOf('actions').find(t=>t.id===id);
 const coverageEmployee=coverageTask&&person(coverageTask);
 const sameCoveredPost=coverageEmployee?.status==='active'&&
   JSON.stringify([coverageEmployee.department,coverageEmployee.job])===fold.dataset.coveragePost;
 const coveragePost=fold?{key:fold.dataset.coveragePost,scope:selectedDepartment(),epoch:accountEpoch,user:data.user,
   examId:sameCoveredPost?coverageTask.exam_id:0,employeeId:sameCoveredPost?coverageEmployee.id:0}:null;
 return {id,kind,action:source?.dataset.a,command:source?.dataset.command,pw:source?.dataset.pw,preview:Boolean(source?.closest('.preview')),positionDrawer,positionPost,coveragePost,
   readerTop:reader?.scrollTop,readerRow:readerRow?.dataset.id,readerBoard:reader?.closest('.ar-reader')?.dataset.view,
   documentTop:sheet?.scrollTop,documentOwner:drawer?.dataset.id,documentKind:drawer?.dataset.kind,
   finder:source?.closest('#finder')?$('#find-q')?.value??'':null,finderLauncher:finderLaunches.get(source?.closest('#finder'))?.launcher,finderCase,scroll:window.scrollY,queue,
   taskPreviewRead:taskReadTop>0||followupOpen?{top:taskReadTop,epoch:accountEpoch,
     followupGeneration:followupOpen?dataGeneration:null}:null,
   signatureQueue:signatureQueueOrigin(kind,id,source,reader,readerRow),
   historyReport:kind==='exams'&&state.area==='stats'&&state.reportView==='history'&&
     (state.historyDepartment??state.department)===''&&source?.isConnected&&source.closest('#stats-root [data-history-results]')?
     {months:state.historyMonths??12,epoch:accountEpoch}:null,
   employeeLedger:kind==='employees'&&state.area==='people'&&state.module==='employees'&&!state.record&&
     source?.closest?.('#ledger-results tbody')?{department:state.department,epoch:accountEpoch}:null,
   hazardLedger:kind==='hazards'&&state.area==='people'&&state.module==='hazards'&&!state.record&&!state.drill&&
     !state.statsOrigin&&!factoryHazardLedgers.has(state)&&source?.isConnected&&source.dataset.a==='record'&&
     source.dataset.kind===kind&&Number(source.dataset.id)===id&&source.closest('#ledger-results tbody')?
     {department:state.department,epoch:accountEpoch,search:state.search,filter:state.ledgerFilter,sort:state.sort}:null,
   examLedger:kind==='exams'&&state.area==='health'&&state.module==='exams'&&!state.record&&!state.drill&&(!state.statsOrigin||reportExamLedger())&&
     source?.isConnected&&source.dataset.a==='record'&&source.closest('#ledger-results tbody')?
     {department:state.department,epoch:accountEpoch}:null,
   actionLedger:kind==='actions'&&state.area==='actions'&&state.module==='actions'&&!state.record&&!state.drill&&
     !state.statsOrigin&&!factoryHazardLedgers.has(state)&&source?.isConnected&&source.dataset.a==='record'&&
     source.dataset.kind===kind&&Number(source.dataset.id)===id&&source.closest('#ledger-results tbody')?
     {department:state.department,epoch:accountEpoch}:null,
   workbenchCheck:state.area==='home'&&state.board==='soon'&&kind==='employees'&&source?.closest?.('.ar-reader')?readerOrigin:null,
   signatureRead:state.area==='home'&&state.board==='awaiting'&&kind==='exams'&&source?.dataset.a==='record'&&
     source?.closest?.('.ar-reader')?readerOrigin:null,
   schedule:state.area==='schedule'&&source?.dataset.scheduleEvent&&source.closest('.sc-agenda')?
     {event:source.dataset.scheduleEvent,day:source.dataset.scheduleDate,department:state.department}:null,
   factoryTask:kind==='actions'&&state.area==='factory'?factoryTaskSources.get(source):null};
}
function focusOrigin(anchor){
 if(!anchor)return;
 if(anchor.action==='measurement-archive'){window.scrollTo({top:anchor.scroll||0,behavior:'instant'});($('#shell-body [data-a=measurement-archive]:not([hidden])')||$('#view-title'))?.focus({preventScroll:true});return;}
 if(anchor.action==='measurement-shortcut'){window.scrollTo({top:anchor.scroll||0,behavior:'instant'});measurementOriginFocus();return;}
 const signature=anchor.signatureQueue;
 if(sameSignatureQueue(signature)&&Object.hasOwn(signature,'next')){
   const row=signature.next&&$('.ar-reader[data-view="awaiting"] .attention-row[data-id="'+signature.next+'"]');
   window.scrollTo({top:anchor.scroll||0});
   moveQueueFocus(row||$('.harbor-tab[data-board="awaiting"]')||$('#view-title'));
   return;
 }
 if(anchor.schedule&&state.area==='schedule'){
   const host=$('#shell-body .schedule'),context=anchor.schedule;
   const sameDay=state.scheduleDay===context.day&&state.department===context.department;
   // Never return to a different event for the same record when the original
   // event was removed or rescheduled. Leave the active day/filter in place.
   const row=sameDay&&host&&[...host.querySelectorAll('.sc-agenda [data-schedule-event]')].find(el=>
     el.dataset.kind===anchor.kind&&Number(el.dataset.id)===anchor.id&&
     el.dataset.scheduleEvent===context.event&&el.dataset.scheduleDate===context.day);
   if(sameDay)window.scrollTo({top:anchor.scroll||0});
   const target=row||host?.querySelector('#sc-selected')||$('#view-title');
   target?.focus({preventScroll:true});target?.scrollIntoView({block:'nearest',inline:'nearest'});
   return;
 }
 if(anchor.finder!==null&&anchor.finder!==undefined&&$('#finder')){
  showFind(anchor.finderLauncher,true);const input=$('#find-q');input.value=anchor.finder;input.dispatchEvent(new Event('input',{bubbles:true}));
 }
 const focusable=el=>el?.isConnected&&!el.closest?.('[hidden],[inert],dialog:not([open])');
 const fromFinder=anchor.finder!==null&&anchor.finder!==undefined;
 const positionDrawer=anchor.positionDrawer&&state.module==='positions'&&state.record?.kind==='employees'&&
   state.record.id===Number(anchor.documentOwner)?$('#record-drawer[open][data-kind="employees"][data-id="'+state.record.id+'"]'):null;
 if(positionDrawer&&anchor.positionDrawer.olderOpen){
   const older=positionDrawer.querySelector('.ps-history details');
   if(older)older.open=true;
 }
 // A modal makes its background inert natively, without an [inert] attribute.
 const searchRoot=anchor.positionDrawer?positionDrawer:app,attentionRead=anchor.workbenchCheck||anchor.signatureRead;
 const signaturePreview=anchor.signatureRead==='preview'&&anchor.readerRow;
 const checkHazardPreview=anchor.kind==='hazards'&&anchor.readerBoard==='soon'&&anchor.readerRow;
 const sameCheckHazardReader=checkHazardPreview&&
   $('.ar-reader[data-view="soon"] .attention-row[aria-pressed="true"]')?.dataset.id===checkHazardPreview;
 const compactTaskPreview=anchor.preview&&sameQueue(anchor.queue)&&state.board==='tasks'&&
   anchor.queue.owner===state.queueOwner&&compactQueue();
 let same=[...(searchRoot?.querySelectorAll('[data-id]')||[])].find(el=>focusable(el)&&(!anchor.readerBoard||el.getClientRects().length)&&
  (!compactTaskPreview||!el.closest('#workbench-task-preview')||el.getClientRects().length)&&
  (!signaturePreview||el.closest('.ar-reader[data-view="awaiting"]')?.querySelector('.attention-row[aria-pressed="true"]')?.dataset.id===signaturePreview)&&
  (!checkHazardPreview||sameCheckHazardReader&&el.closest('#attention-detail'))&&
  (!attentionRead||el.closest?.('.ar-reader')&&Boolean(el.closest('#attention-detail'))===(attentionRead==='preview'))&&Number(el.dataset.id)===anchor.id&&(
  el.dataset.a===anchor.action&&(!anchor.command||anchor.command===el.dataset.command)&&el.dataset.kind===anchor.kind&&Boolean(el.closest?.('.preview'))===Boolean(anchor.preview)&&
    Boolean(el.closest?.('#finder'))===(anchor.finder!==null&&anchor.finder!==undefined) || Boolean(anchor.pw)&&el.dataset.pw===anchor.pw));
 window.scrollTo({top:anchor.scroll||0});
 if(state.area==='stats'&&state.reportView==='history'&&anchor.action==='record'&&anchor.kind==='exams'&&
    ['history-exam','history-pending-exam'].includes(anchor.command)){
   const results=$('#stats-root [data-history-results]');
   // An exam date correction can move the same authorized record between
   // verified and pending. Both groups are already in the all-department view.
   if(!same&&results&&anchor.historyReport?.epoch===accountEpoch&&anchor.historyReport.months===(state.historyMonths??12)&&
      (state.historyDepartment??state.department)===''){
     const other=anchor.command==='history-exam'?'history-pending-exam':'history-exam';
     same=[...results.querySelectorAll('[data-a="record"][data-kind="exams"][data-command="'+other+'"]')]
       .find(el=>focusable(el)&&Number(el.dataset.id)===anchor.id);
   }
   const group=same?.closest('details[data-history-month],details[data-history-pending-month]');
   if(group&&results?.contains(group)&&!group.open){
     group.open=true;same.scrollIntoView({block:'center',inline:'nearest'});
   }else if(results&&!same){
     const status=$('#stats-root [data-history-status]'),heading=$('#historical-trend-heading');
     if(status)status.textContent='原检查不在当前历史分组，已保留筛选。 '+status.textContent;
     if(heading){
       heading.tabIndex=-1;heading.focus({preventScroll:true});heading.scrollIntoView({block:'center',inline:'nearest'});return;
     }
   }
 }
 if(same&&anchor.pw==='exam'&&state.area==='health'&&state.module==='plans'&&state.planView?.view==='list'){
   const more=same.closest('#plan-root #pw-due-more');
   if(more&&!more.open){more.open=true;same.scrollIntoView({block:'nearest',inline:'nearest'});}
 }
 if(fromFinder&&window.OHDesk?.resumeResult?.(same))return;
 if(fromFinder&&!same&&markMissingFinderResult())return;
 const sheet=same?.closest?.('#record-drawer[open] .document'),drawer=sheet?.closest('#record-drawer');
 if(drawer&&drawer.dataset.id===anchor.documentOwner&&drawer.dataset.kind===anchor.documentKind&&Number.isFinite(anchor.documentTop)){
   // The drawer has its own scroller. Restore it before returning focus, and
   // keep the original link in view if the available height has changed.
   sheet.scrollTop=anchor.documentTop;
   const rect=same.getBoundingClientRect(),bounds=sheet.getBoundingClientRect();
   if(rect.top<bounds.top)sheet.scrollTop+=rect.top-bounds.top;
   else if(rect.bottom>bounds.bottom)sheet.scrollTop+=rect.bottom-bounds.bottom;
 }
 // The task preview has its own scroll area. Never transfer its position
 // to another task with the same link target or to another filtered queue.
 const taskRead=anchor.taskPreviewRead,q=anchor.queue,taskReadLink=workbenchTaskReadLinks[anchor.kind];
 if(taskRead?.epoch===accountEpoch&&taskReadLink&&sameQueue(q)&&state.board==='tasks'&&q.owner===state.queueOwner&&
    q.id===state.select&&!compactQueue()&&same?.matches?.(taskReadLink)&&
    queueView().visible.some(task=>task.id===q.id&&(anchor.kind!=='exams'||task.exam_id===anchor.id))){
   const preview=same.closest('#workbench-task-preview');
   // This one disclosure bit belongs to an unchanged read trip, not a task
   // preference. Reopen before restoring scroll because it changes layout.
   const log=taskRead.followupGeneration===dataGeneration&&isAdmin()&&taskReaderLog(preview,q.id);
   if(log)log.open=true;
   if(taskRead.top>0||log)preview.scrollTop=taskRead.top;
   if(anchor.kind==='hazards'){
     // After a resize, keep the exact link in view below the sticky reader bar.
     const rect=same.getBoundingClientRect(),bounds=preview.getBoundingClientRect();
     const top=bounds.top+(preview.querySelector('.reader-bar')?.offsetHeight||0);
     if(rect.height>0&&Number.isFinite(top)&&bounds.bottom>top){
       if(rect.top<top)preview.scrollTop+=rect.top-top;
       else if(rect.bottom>bounds.bottom)preview.scrollTop+=rect.bottom-bounds.bottom;
     }
   }
 }
 const pane=same?.closest?.('#attention-detail');
 if(pane&&Number.isFinite(anchor.readerTop)){
   pane.scrollTop=anchor.readerTop;
   // A completed task can move to the end. Keep its trigger below the sticky bar.
   const rect=same.getBoundingClientRect(),bounds=pane.getBoundingClientRect();
   const top=bounds.top+(pane.querySelector('.ar-bar')?.offsetHeight||0);
   if(rect.top<top)pane.scrollTop+=rect.top-top;
   else if(rect.bottom>bounds.bottom)pane.scrollTop+=rect.bottom-bounds.bottom;
 }
 // When the reader collapses while the case is open, return to its same visible row.
 if(!same&&anchor.readerRow&&anchor.readerBoard===state.board){
   const row=[...app.querySelectorAll('.ar-reader .attention-row')].find(el=>el.dataset.id===anchor.readerRow&&el.getClientRects().length);
   if(row){moveQueueFocus(row);return;}
 }
 // A completed or transferred task leaves its original coverage group.
 const cov=anchor.coveragePost;
 if(cov&&!state.record&&state.area==='people'&&state.module==='positions'&&cov.epoch===accountEpoch&&
    cov.scope===selectedDepartment()&&sameAccount(cov.user,data?.user)){
   const task=allOf('actions').find(t=>t.id===anchor.id),worker=task&&person(task);
   const moved=task?.status!=='closed'&&worker?.status==='active'&&worker.id===cov.employeeId&&
     task.exam_id===cov.examId&&worker.department&&worker.job&&JSON.stringify([worker.department,worker.job])!==cov.key;
   if((!same&&task?.status==='closed')||(moved&&same?.closest('[data-coverage-post]')?.dataset.coveragePost!==cov.key)){
     const fold=[...app.querySelectorAll('#positions-root details[open][data-coverage-post]')].find(el=>el.dataset.coveragePost===cov.key);
     const summary=fold?.querySelector('summary');
     if(focusable(summary)&&summary.getClientRects().length){summary.focus({preventScroll:true});summary.scrollIntoView({block:'nearest',inline:'nearest'});return;}
   }
 }
 if(!same&&checkHazardPreview&&state.board==='soon'){
   const target=$('.harbor-tab[data-board="soon"]');
   moveQueueFocus(target?.getClientRects().length?target:$('#view-title'));return;
 }
 if(!same&&continueQueueFocus(anchor))return;
 if(!same&&anchor.action==='preview'){moveQueueFocus(queueRow(state.select)||$('#queue-heading'));return;}
 (same||(fromFinder?$('#find-q'):null)||$('#view-title')||$('#pw-heading')||$('#main'))?.focus({preventScroll:true});
}
const shellTrail=frame=>{state.trail=[...state.trail.slice(-7),frame];};
function captureShellRoute(){
 // In-memory navigation fields only; no form drafts, DOM, API responses, or persistence.
 const {area,module,months,statsOrigin,dueOn,scheduleDay,board,sort,scope,department,showAllTasks,planId,planView,record,select,page,search,ledgerFilter,drill,statsSnapshot,statsDepartment,reportView,historyDepartment,historyMonths,historyOpenEntry}=state;
 const retainUndo=undo=>!statsOrigin&&!drill&&['exams','actions'].includes(module)&&
   undo?.module===module&&undo.department===department&&undo.drill===drill?undo:undefined;
 return {area,module,months,statsOrigin,dueOn,scheduleDay,hallCode:state.hallCode,indoor:state.indoor,hallLight:state.hallLight,hallView:state.hallView,scheduleKind:state.scheduleKind,board,sort,scope,department,showAllTasks,planId,planView,record,select,page,search,ledgerFilter,drill,statsSnapshot,statsDepartment,reportView,historyDepartment,historyMonths,historyOpenEntry,
   ledgerUndo:retainUndo(state.ledgerUndo),ledgerChipUndo:retainUndo(state.ledgerChipUndo),queueTop:state.queueTop,queueOwner:state.queueOwner,attentionViews:state.attentionViews,checkDay:state.checkDay};
}
function ordinaryCaseEmployeePlan(entry,id){
 if(entry?.type!=='case-transfer'||entry.route?.token?.kind!=='employees'||Number(entry.route.token.id)!==id)return false;
 const {anchor,shellRoute:origin}=entry;
 if(!origin||origin.record||origin.drill||origin.statsOrigin)return false;
 const k=origin.area==='actions'&&origin.module==='actions'?'actions':
   origin.area==='health'&&origin.module==='exams'?'exams':'';
 const proof=k==='actions'?anchor?.actionLedger:k==='exams'?anchor?.examLedger:null;
 const source=entry.route.current,scope=selectedDepartment(),finder=anchor?.finderCase;
 const sameLedger=proof&&proof.epoch===accountEpoch&&proof.department===origin.department&&scope===origin.department&&
   anchor.kind===k&&allOf(k).some(r=>r.id===anchor.id);
 // Finder may read across display filters; keep this return only inside the original visible scope.
 const sameFinder=!pilotMode&&!data.user.enterprise&&!data.user.department&&(origin.area==='home'||k)&&
   finder?.epoch===accountEpoch&&finder.scope===scope&&scope===origin.department&&sameAccount(finder.user,data.user)&&
   anchor.finder!==null&&anchor.action==='record'&&isCaseKind(anchor.kind)&&source?.kind===anchor.kind&&source.id===anchor.id&&
   !entry.route.trail?.length&&allOf(anchor.kind).some(row=>row.id===anchor.id)&&(!scope||emp(id)?.department===scope);
 if(!sameLedger&&!sameFinder)return false;
 const exam=source?.kind==='exams'?examination(source.id):
   source?.kind==='actions'?examination(allOf('actions').find(r=>r.id===source.id)?.exam_id):null;
 return Boolean(exam&&exam.employee_id===id);
}
function followCaseExternal(kind,id,route){
 if(!route||!caseActive||!['employees','hazards','plans'].includes(kind)||!allOf(kind).some(r=>r.id===id)){
  announce('当前关联记录不可用，已保留本页。');return false;
 }
 const shellRoute=captureShellRoute(),anchor=caseExitAnchor;
 shellTrail({type:'case-transfer',route,shellRoute,anchor});
 if(kind==='plans'){state.area='health';state.module='plans';state.planId=id;state.planView=null;state.record=null;}
 else state.record={kind,id};
 render();window.scrollTo({top:0});
 ($('#view-title')||$('#pw-heading')||$('#main'))?.focus({preventScroll:true});return true;
}
function syncCaseDrawerSequence(drawer,rows,hiddenByWindow=false){
 const counter=drawer.querySelector('.drawer-toolbar>span');
 if(!counter)return;
 const index=rows.findIndex(row=>row.id===Number(drawer.dataset.id));
 counter.textContent=index<0?(hiddenByWindow?'仍匹配，未显示在前 '+rows.length+' 项':'已移出当前清单'):(index+1)+' / '+rows.length;
 for(const step of drawer.querySelectorAll('[data-a=drawer-step]')){
   step.disabled=index<0||!rows[index+Number(step.dataset.delta)];
 }
}
function syncActionLedgerDrawer(){
 const actionLedger=caseExitAnchor?.actionLedger;
 if(caseActive&&actionLedger?.epoch===accountEpoch&&actionLedger.department===state.department&&
    state.area==='actions'&&state.module==='actions'&&!state.record&&!state.drill&&!state.statsOrigin&&!factoryHazardLedgers.has(state)){
   const drawer=$('#record-drawer[open]'),root=$('#case-root'),id=caseExitAnchor.id;
   if(root&&drawer?.dataset.kind==='actions'&&Number(drawer.dataset.id)===id&&drawer.contains(root))
     syncCaseDrawerSequence(drawer,drawerSequence('actions',id,caseExitAnchor));
 }
}
function syncWorkbenchActionDrawer(){
 const q=caseExitAnchor?.queue;
 if(!caseActive||!sameQueue(q)||state.board!=='tasks'||q.owner!==state.queueOwner)return;
 const drawer=$('#record-drawer[open]'),root=$('#case-root'),id=caseExitAnchor.id;
 if(root&&drawer?.dataset.kind==='actions'&&Number(drawer.dataset.id)===id&&drawer.contains(root)){
   const {visible,scoped}=queueView(compactTripDay(caseExitAnchor));
   syncCaseDrawerSequence(drawer,visible,scoped.some(row=>row.id===id));
 }
}
function syncStatDrillCaseDrawer(){
 if(caseActive&&state.statsOrigin&&state.drill&&caseExitAnchor&&!state.record){
   const drawer=$('#record-drawer[open]'),root=$('#case-root');
   if(root&&drawer?.dataset.kind===state.drill.view&&drawer.contains(root)){
     const {kind,id}=drawer.dataset;
     syncCaseDrawerSequence(drawer,drawerSequence(kind,Number(id),caseExitAnchor));
   }
 }
}
function syncExamLedgerDrawer({allowReport=true}={}){
 const directExamLedger=!state.statsOrigin;
 const examLedger=(directExamLedger||allowReport&&reportExamLedger())&&caseExitAnchor?.examLedger;
 if(caseActive&&examLedger?.epoch===accountEpoch&&examLedger.department===state.department&&
    state.area==='health'&&state.module==='exams'&&!state.record&&!state.drill){
   const drawer=$('#record-drawer[open]'),root=$('#case-root'),id=caseExitAnchor.id;
   if(root&&(state.statsOrigin?.dimension==='outcome'||!root.hasAttribute('data-related-case'))&&
      drawer?.dataset.kind==='exams'&&Number(drawer.dataset.id)===id&&drawer.contains(root))
     syncCaseDrawerSequence(drawer,drawerSequence('exams',id,caseExitAnchor));
 }
}
function receiveCaseSnapshot(next,confirmation){
 // This callback follows a confirmed case save and its server readback, not an ordinary refresh or close.
 const q=caseExitAnchor?.queue;
 if(sameQueue(q)&&q.scope==='overdue'&&q.owner===state.queueOwner&&Array.isArray(next?.actions)){
   const task=next.actions.find(row=>row.id===q.id),prior=allOf('actions').find(row=>row.id===q.id);
   if(task&&prior){
     if(task.status==='closed'&&['open','in_progress'].includes(prior.status))q.confirmedClosed=true;
     if(task.due_date!==prior.due_date)q.confirmedDeadline=task.due_date;
   }
 }
 const signature=caseExitAnchor?.signatureQueue;
 if(sameSignatureQueue(signature)&&confirmation?.type==='signature'&&signature.id===confirmation.id)
   signature.day=confirmation.day;
 receiveSnapshot(next);
 syncActionLedgerDrawer();
 syncExamLedgerDrawer();
 syncStatDrillCaseDrawer();
 if(!caseActive||!isAdmin()||state.area!=='home'||state.record)return;
 if(state.board==='soon'&&$('#record-drawer[open] #case-root')&&$('#shell-body .ar-reader')){
   $('#shell-body').innerHTML=home();
   return;
 }
 if(state.board!=='tasks')return;
 const drawer=$('#record-drawer[open]'),body=$('#shell-body');
 if(!drawer||!body||!body.querySelector('.inbox-grid')||!drawer.contains($('#case-root')))return;
 // The modal keeps its own DOM, focus and route. Only the inert queue changes
 // until onExit renders the interactive page and reconnects its controls.
 const top=$('#workbench-list')?.scrollTop||0;
 statusMsg='';
 for(const message of document.querySelectorAll('#main>.notice,.desk-shell>.desk-feedback'))message.hidden=true;
 settleQueueReturn(caseExitAnchor);
 body.innerHTML=home();
 const list=$('#workbench-list');
 if(list){list.scrollTop=top;state.queueTop=list.scrollTop;}
 const alerts=queueView().pending,frame=document.createElement('template');
 frame.innerHTML=window.OHDesk.frame({state,data,labels,icon,logo,btn,h,count:alerts.length,alerts,today:tz(),reminderLastKnown,clock:''});
 for(const selector of ['#rail-work [data-area=actions]','.alert-center']){
   const fresh=frame.content.querySelector(selector);
   if(fresh)$(selector)?.replaceWith(fresh);
 }
 if(drawer.dataset.kind==='actions'&&drawer.querySelector('.drawer-toolbar>span')){
   const {visible,scoped}=queueView(),id=Number(drawer.dataset.id);
   syncCaseDrawerSequence(drawer,visible,scoped.some(row=>row.id===id));
 }
}
function caseLedgerReturnTarget(anchor){
 const kind=anchor?.kind;
 const origin=kind==='exams'?anchor.examLedger:kind==='actions'?anchor.actionLedger:null;
 if(!origin||origin.epoch!==accountEpoch||origin.department!==state.department||state.record||
    state.area!==(kind==='exams'?'health':'actions')||state.module!==kind||state.drill||
    state.statsOrigin&&(kind!=='exams'||!reportExamLedger())||
    kind==='actions'&&factoryHazardLedgers.has(state))return null;
 // Refreshes and confirmed edits can shift a record onto another page.
 // Resolve its ID only within the current, authorized filtered order.
 const index=ledgerRows(kind).findIndex(row=>row.id===anchor.id);
 if(index<0)return '#ledger-q';
 const page=1+Math.floor(index/ledgerView(kind).size);
 if(page===state.page)return null;
 state.page=page;
 return '#ledger-results [data-kind="'+kind+'"][data-id="'+anchor.id+'"]';
}
async function openCase(kind,id,anchor,{source,resume=null}={}){
 const root=$('#case-root');
 if(!root||!anchor)return false;
 const overlay=window.OHDesk&&document.createElement&& !caseActive;
 if(overlay){
   const drawer=prepareDrawer(kind,id,anchor);
   drawer.append(root);drawer.showModal();
 }
 if(!caseUI){
  caseExitAnchor=anchor;
  caseUI=createCaseWorkspace({root,request,getSnapshot:()=>data,onSnapshot:receiveCaseSnapshot,onReadSnapshot:receiveSnapshot,onWriteStart:dismissFollowupReceipt,
   onRecordKind:(kind,closingId='')=>{
    const drawer=root.parentElement,label=labels[kind];
    if(drawer?.id!=='record-drawer'||!label)return;
    const readFailure=caseExitAnchor?.actionLedger&&drawer.querySelector(':scope > [data-action-read-refresh]:not([hidden])');
    if(readFailure){readFailure.hidden=true;readFailure.textContent='';}
    const title=drawer.querySelector(':scope > .drawer-toolbar > strong');
    // Keep the open closure identifiable while the task heading scrolls out.
    // The drawer's data-kind/id stay anchored to the underlying list.
    const display=closingId?label+' #'+closingId:label;
    if(title){
      if(title.textContent!==display)title.textContent=display;
      if(closingId)title.setAttribute('aria-hidden','true');
      else title.removeAttribute('aria-hidden');
    }
    const name=closingId?label+'详情，编号 '+closingId:label+'详情';
    if(drawer.getAttribute('aria-label')!==name)drawer.setAttribute('aria-label',name);
   },
   onSessionExpired:({confirmedCreation}={})=>login(confirmedCreation?
    '本次处置已保存。登录已过期，请重新登录后核对，不用重新新增。':'登录已过期，请重新登录。'),
   onExit:({message,confirmedReadPending})=>{
    const target=caseExitAnchor,feedback=message?'':confirmedReadPending?
      '已收到保存回执。返回页可能仍是旧数据，请刷新数据核对，不用再次提交。':
      settleSignatureReturn(target)||overdueReturnFeedback(target);
    const failure=target?.planRefreshFailure;
    if(failure)delete target.planRefreshFailure;
    const sameFailedPlan=failure&&failure.owner===planUI&&failure.epoch===accountEpoch&&failure.generation===dataGeneration&&
      state.area==='health'&&state.module==='plans'&&!state.record&&state.planId===failure.planId&&state.planView?.view==='detail';
    const task=target?.factoryTask;
    if(task&&target.kind==='actions'&&target.id===task.id&&
       task.epoch===accountEpoch&&task.scope===selectedDepartment()&&state.area==='factory'){
      // Default and scope-selected halls do not always have a route hallCode.
      // Verify the mounted room and mode before handing its read trip back.
      const factory=$('#factory-root');
      const room=factory?.querySelector('.fx-picker [data-hall][aria-pressed=true]')?.dataset.hall;
      const mode=factory?.querySelector('.fx-stage')?.dataset.mode;
      if(room===task.code&&mode===(task.inside?'inside':'outside'))
        factoryTaskReturn.set(state,task);
    }
    statusMsg=message||feedback;settleQueueReturn(target);
    const ledgerReturn=caseLedgerReturnTarget(target);
    if(!statusMsg&&ledgerReturn==='#ledger-q'&&target?.kind==='exams'&&['month','exams'].includes(state.statsOrigin?.dimension)&&
       Array.isArray(data.employees)&&allOf('exams').some(exam=>exam.id===target.id))
      statusMsg='原检查不在当前筛选结果中，已保留原筛选条件。';
    render({compactDay:compactTripDay(target)});
    if(ledgerReturn){
      const focus=$(ledgerReturn)||$('#ledger-q')||$('#view-title');
      focus?.scrollIntoView({block:'nearest',inline:'nearest'});focus?.focus({preventScroll:true});
    }else focusOrigin(target);
    if(feedback){
      if(window.OHDesk?.feedback){announce('');window.OHDesk.feedback(feedback);}
      else announce(feedback);
    }else if(!message&&sameFailedPlan&&planUI&&state.planId===failure.planId){
      window.OHDesk?.feedback?.(planRefreshFailed,'plan-refresh',true);
    }
   },
   onNavigate:(k,r,route)=>followCaseExternal(k,Number(r),route)
  });
 }
 const scheduleStart=resume?.trail?.[0];
 const resumesScheduleTask=scheduleStart?.kind==='actions'&&scheduleStart.id===anchor.id;
 const calendarOrigin=anchor.kind==='actions'&&state.area==='schedule'&&anchor.schedule&&
   (kind==='actions'&&anchor.id===id||resumesScheduleTask)&&
   anchor.schedule.department===state.department&&anchor.schedule.day===state.scheduleDay?
   {id:anchor.id,event:anchor.schedule.event,day:anchor.schedule.day}:null;
 const historyOrigin=state.area==='stats'&&state.reportView==='history'&&anchor.kind==='exams'&&anchor.action==='record'&&
   ['history-exam','history-pending-exam'].includes(anchor.command);
 const opened=await caseUI.open(kind,id,{label:anchor.factoryTask?'车间待办':anchor.pw?'计划名单':anchor.finder!==null?'查找结果':historyOrigin?'检查当日部门':state.record?labels[state.record.kind]:state.area==='home'?(window.OHAttentionReader?.boardLabel?.(state.board)||'工作台'):state.area==='schedule'?'工作日程':'台账',
  trigger:source,resume,scheduleOrigin:calendarOrigin});
 if(opened&&$('#case-root')===root){caseActive=true;if(!root.closest?.('dialog'))$('#shell-body').hidden=true;document.title=labels[kind]+' · 职业健康';return true;}
 if(!caseActive&&$('#case-root')===root){clearCase();if(overlay)render();}
 return false;
}
async function showRecord(kind,id,source,measurementRead=null){
 if(state.area==='measurements'&&!state.record){
   const leave=hazardMeasurements.confirmLeave();if(leave&&!await leave)return false;
 }
 if(!headers[kind]||kind==='audit'||!allOf(kind).some(r=>r.id===id)){announce('当前记录无法打开，列表保持原样。');return false;}
 const fromFinder=source?.closest?.('#finder[open]');
 if(fromFinder&&(!await permitFinderSelection(source,{guard:!caseActive})||!allOf(kind).some(r=>r.id===id)))return false;
 const anchor=recordAnchor(kind,id,source);
 if(anchor.finder!==null)closeFinderForNavigation();
 if(caseActive){
  if(isCaseKind(kind))return openCase(kind,id,caseExitAnchor);
  const current=caseUI,seen=accountEpoch;
  if(!await current.canLeave()||seen!==accountEpoch||caseUI!==current)return false;
  return followCaseExternal(kind,id,current.routeSnapshot());
 }
 if(kind==='plans'){
   if(!fromFinder&&!await guardPlan())return false;
   const from=state.record,entry=state.trail.length===1?state.trail[0]:null;
   const fromFinderEmployee=entry?.finder!=null&&entry.action==='record'&&
     entry.kind==='employees'&&entry.id===from?.id;
   const fromPlanMember=entry?.finder===null&&entry.pw==='person'&&entry.kind==='employees'&&entry.id===from?.id&&
     state.area==='health'&&state.module==='plans'&&state.planView?.view==='detail'&&state.planView.planId===state.planId&&
     allOf('plans').some(p=>p.id===state.planId&&p.members?.some(m=>m.employee_id===from.id));
   const fromScheduleEmployee=entry?.finder===null&&entry.action==='record'&&entry.kind==='employees'&&entry.id===from?.id&&
     state.area==='schedule'&&entry.schedule?.event==='exam'&&entry.schedule.day===state.scheduleDay&&entry.schedule.department===state.department;
   const enteredFromEmployee=from?.kind==='employees'&&source?.isConnected&&source.closest('.person-plans')&&
     (fromFinderEmployee||fromPlanMember||fromScheduleEmployee||ordinaryCaseEmployeePlan(entry,from.id)||
       entry?.finder===null&&state.area==='people'&&['employees','positions'].includes(state.module));
   if(fromFinder&&state.module==='plans')rememberPlan();
   const trail=enteredFromEmployee?[{type:'employee-plan',planId:id,employeeId:from.id,route:state,anchor,user:data.user,epoch:accountEpoch,scope:selectedDepartment(),fromFinderEmployee,fromPlanMember}]:
     fromFinder?[{type:'finder-plan',route:state,anchor,user:data.user,epoch:accountEpoch,scope:selectedDepartment()}]:[];
   state={...stub,trail,department:selectedDepartment(),area:'health',module:'plans',planId:id};render();$('#pw-heading')?.focus({preventScroll:true});return true;
 }
 if(isCaseKind(kind))return openCase(kind,id,anchor,{source});
 if(state.record?.kind===kind&&state.record.id===id){$('#view-title')?.focus({preventScroll:true});return true;}
 shellTrail({record:state.record,...anchor});
 state.record={kind,id};render({measurementRead});if(!$('#record-drawer')?.open)window.scrollTo({top:0});$('#view-title')?.focus({preventScroll:true});return true;
}
function returnToPositionPost(anchor){
 const post=anchor?.positionPost;
 if(!post||state.record||state.area!=='people'||state.module!=='positions')return false;
 const same=post.epoch===accountEpoch&&post.scope===selectedDepartment()&&sameAccount(post.user,data?.user);
 const p=same&&emp(post.employeeId),matches=p?.status==='active'&&p.department===post.department&&p.job===post.job;
 render({positionPostReturn:matches?post:null});
 const row=matches&&$('#positions-root .ps-posts .ps-people [data-a="record"][data-kind="employees"][data-id="'+post.employeeId+'"]');
 const extra=row&&row.closest('details.ps-rest');
 if(extra)extra.open=true;
 const count=$('#positions-root .ps-count');
 if(!row&&same&&Array.isArray(data.employees)&&count)count.append(' 原员工不在当前岗位的筛选结果中，已保留筛选。');
 const target=row||count||$('#view-title');
 target?.focus({preventScroll:true});target?.scrollIntoView({block:'nearest',inline:'nearest'});
 return true;
}
function returnToDirectoryLedger(anchor,focusedSearch=null){
 const kind=anchor?.kind,source=kind==='employees'?anchor.employeeLedger:kind==='hazards'?anchor.hazardLedger:null;
 if(!source||source.epoch!==accountEpoch||source.department!==state.department||state.record||
   state.area!=='people'||state.module!==kind||
   kind==='hazards'&&(state.drill||state.statsOrigin||factoryHazardLedgers.has(state)||
     source.search!==state.search||source.filter!==state.ledgerFilter||source.sort!==state.sort))return false;
 const ready=Array.isArray(data?.[kind])&&!state.drill?.unavailable;
 const index=ready?ledgerRows(kind).findIndex(row=>row.id===anchor.id):-1;
 if(index>=0&&!focusedSearch)state.page=1+Math.floor(index/ledgerView(kind).size);
 render();window.scrollTo({top:anchor.scroll||0});
 const row=index>=0&&$('#ledger-results [data-kind="'+kind+'"][data-id="'+anchor.id+'"]');
 if(index<0&&ready){
   const hint=$('#catalog-notice');
   if(hint){hint.setAttribute('data-ledger-return','');hint.textContent='原档案不在当前筛选结果中，已保留原筛选条件。';}
 }
 const query=$('#ledger-q'),focus=(focusedSearch?query:row)||query||$('#view-title');
 if(!focusedSearch)focus?.scrollIntoView({block:'nearest',inline:'nearest'});
 focus?.focus({preventScroll:true});
 if(focusedSearch&&query&&document.activeElement===query){
   query.value=focusedSearch.value;
   if(Number.isInteger(focusedSearch.start)&&Number.isInteger(focusedSearch.end))
     query.setSelectionRange(focusedSearch.start,focusedSearch.end,focusedSearch.direction);
 }
 return true;
}
async function stepBack(){
 const measurementLeave=hazardMeasurements.confirmLeave();
 if(measurementLeave&&!await measurementLeave)return;
 const workbenchReturn=['workbench-plan-draft','workbench-plan-view'].includes(state.trail.at(-1)?.type);
 if(planUI&&!caseActive&&!await guardPlan({workbenchReturn}))return;
 const target=state.trail.pop();
 if(target?.type==='finder-plan'){
   if(accountEpoch===target.epoch&&sameAccount(target.user,data?.user)&&selectedDepartment()===target.scope){
     state=target.route;statusMsg='';refreshActiveDrill(data);render();focusOrigin(target.anchor);return;
   }
   rememberPlan();statusMsg='原搜索范围已变化，已留在应检计划。';
   render();$('#pw-heading')?.focus({preventScroll:true});return;
 }
 if(target?.type==='workbench-plan-view'){
   if(accountEpoch!==target.epoch||!sameAccount(target.user,data.user)||selectedDepartment()!==target.scope){
     rememberPlan();statusMsg='原查看范围已变化，已留在应检计划。';
     render();$('#pw-heading')?.focus({preventScroll:true});return;
   }
   state={...stub,...target.route,trail:[]};statusMsg='';render();
   const reader=$('#shell-body .ar-reader[data-view="soon"]');
   const row=reader?.querySelector('.attention-row[data-kind="employees"][data-id="'+target.employeeId+'"][aria-pressed="true"]');
   const pane=reader?.querySelector('#attention-detail');
   const pending=allOf('plans').some(p=>p.id===target.planId&&
     p.members?.some(m=>m.employee_id===target.employeeId&&!m.exam_id));
   const button=row&&pending?pane?.querySelector(target.control+' [data-a="work-plan"][data-id="'+target.planId+'"]'):null;
   const visible=el=>el?.isConnected&&el.getClientRects().length;
   window.scrollTo({top:target.scroll});
   if(pane&&visible(button))pane.scrollTop=target.paneTop;
   const focus=(visible(button)?button:null)||(visible(row)?row:null)||reader?.querySelector('.ar-day select')||$('#view-title');
   focus?.focus({preventScroll:true});focus?.scrollIntoView({block:'nearest',inline:'nearest'});
   if(!row)announce('原人员已不在当前应检清单，保留了原日期和部门。');
   return;
 }
 if(target?.type==='workbench-plan-draft'){
   const scope=selectedDepartment(),person=emp(target.employeeId);
   if(accountEpoch===target.epoch&&sameAccount(target.user,data.user)&&scope===target.scope&&person&&
     (!scope||person.department===scope)){
     state=target.route;statusMsg='';render();focusOrigin(target.anchor);return;
   }
   rememberPlan();statusMsg='原员工档案或查看范围已变化，已留在应检计划。';
   render();$('#pw-heading')?.focus({preventScroll:true});return;
 }
 if(target?.type==='employee-plan'){
  const person=emp(target.employeeId),scope=selectedDepartment();
  const linked=allOf('plans').some(p=>p.id===target.planId&&p.members?.some(m=>m.employee_id===target.employeeId));
  const originalPlanMember=target.fromPlanMember&&allOf('plans').some(p=>p.id===target.route.planId&&
    p.members?.some(m=>m.employee_id===target.employeeId));
  // The selected department is a display filter. An authorized historical row may
  // belong to this department as a transfer-out even though the employee now doesn't.
  const sourceCommand=target.route?.module==='positions'?target.route.trail?.[0]?.command||'':'';
  const fromHistory=sourceCommand.startsWith('position-');
  const sourceEvent=fromHistory&&/^position-([1-9][0-9]{0,15})$/.exec(sourceCommand);
  const historyInScope=sourceEvent&&allOf('assignments').some(row=>
    row.id===Number(sourceEvent[1])&&row.employee_id===target.employeeId&&
    (!scope||row.before?.department===scope||row.after?.department===scope));
  const caseEntry=target.route.trail.length===1&&target.route.trail[0]?.type==='case-transfer'?target.route.trail[0]:null;
  if(accountEpoch===target.epoch&&sameAccount(target.user,data.user)&&scope===target.scope&&person&&linked&&
     (!data.user.department||person.department===data.user.department)&&
     (!caseEntry||ordinaryCaseEmployeePlan(caseEntry,target.employeeId))&&
     // Finder can open authorized records outside the unchanged display filter.
     (target.fromFinderEmployee||(target.fromPlanMember?originalPlanMember:fromHistory?historyInScope:!scope||person.department===scope))){
   state=target.route;refreshActiveDrill(data);render();focusOrigin(target.anchor);return;
  }
  state.planId=0;state.planView=null;statusMsg='原员工档案或计划关联已不可见，已返回计划列表。';
  render();$('#pw-heading')?.focus({preventScroll:true});return;
 }
 if(target?.type==='case-transfer'){
  const prior=state,remaining=state.trail,entry=target.anchor?.schedule;
  const calendarHome=prior.area==='schedule'&&prior.record?.kind==='employees'&&!remaining.length&&
    target.shellRoute.area==='schedule'&&entry&&entry.day===prior.scheduleDay&&entry.day===target.shellRoute.scheduleDay&&
    entry.department===prior.department&&entry.department===target.shellRoute.department&&
    target.route.current.kind==='actions'&&target.route.current.id===target.anchor.id?factoryHomeTrips.get(prior):null;
  const restored=state={...stub,...target.shellRoute,trail:remaining};
  refreshActiveDrill(data);render();
  if(await openCase(target.route.current.kind,target.route.current.id,target.anchor,{resume:target.route})){
    // The calendar was rebuilt for the linked record, but still belongs to the same Home trip.
    if(calendarHome&&state===restored&&!state.record&&calendarHome.epoch===accountEpoch&&
       calendarHome.department===selectedDepartment()&&sameAccount(calendarHome.user,data.user)&&
       factoryHomeTrips.get(prior)===calendarHome){
      factoryHomeTrips.delete(prior);
      factoryHomeTrips.set(restored,calendarHome);
    }
    return;
  }
  statusMsg='原关联记录已不可见，已回到上一层的工作区。';render();focusOrigin(target.anchor);return;
 }
 state.record=target?.record||null;
 if(returnToDirectoryLedger(target)||returnToPositionPost(target))return;
 const history=!state.record&&state.module==='positions'&&target?.kind==='employees'&&target.action==='record'&&target.finder===null?
   /^position-([1-9][0-9]{0,15})$/.exec(target.command||''):null;
 render({positionHistoryReturn:history&&{eventId:history[1],employeeId:target.id}});
 if(target){
   focusOrigin(target);
   const focused=document.activeElement;
   if(history&&focused?.dataset.command===target.command&&Number(focused.dataset.id)===target.id)
     focused.scrollIntoView({block:'nearest',inline:'nearest'});
 }else ($('#view-title')||$('#pw-heading')||$('#main'))?.focus({preventScroll:true});
}
async function refreshKnownWrite(message,focusSelector,{hazardId=0,savedHazardId=0,employeeExamId=0,employeeExamReceiptId=0,readMessage,renderReadback,rosterReceipt=false}={}){
 const epoch=accountEpoch,user=data?.user,route=state,generation=dataGeneration;
 if(!user)return;
 const sourceRecord=route.record,drawerId=hazardId||employeeExamId;
 const sourceDepartment=route.department;
 const drawerKind=hazardId?'hazards':employeeExamId?'employees':'';
 const drawerSelector=drawerId?'#record-drawer[open][data-kind="'+drawerKind+'"][data-id="'+drawerId+'"]':'';
 const sourceDrawer=drawerId&&sourceRecord?.kind===drawerKind&&sourceRecord.id===drawerId?$(drawerSelector):null;
 const returnHazard=hazardId&&sourceDrawer&&route.trail.length===1&&route.trail[0]?.hazardLedger?route.trail[0]:null;
 const returnedExam=employeeExamReceiptId&&sourceDrawer&&route.trail.length===1&&route.trail[0]?.employeeLedger&&
   route.area==='people'&&route.module==='employees'&&!route.drill&&!route.statsOrigin?
   {search:route.search,filter:route.ledgerFilter,sort:route.sort,page:route.page,view:ledgerView('employees')}:null;
 // The editor is already closed. Repaint its own still-open record drawer,
 // but never interrupt a new form or a drawer opened after the receipt.
 const canReload=()=> !$('dialog[open]')||Boolean(sourceDrawer?.open&&sourceDrawer.isConnected&&
   route===state&&state.record===sourceRecord&&!$('dialog[open]:not(#record-drawer)'));
 let added='',applied=false,readFailed=false;
 try{
  const fresh=await request('bootstrap');
  if(epoch!==accountEpoch)return;
  if(!sameAccount(user,fresh.user)){crossSession('login');return;}
  if(generation===dataGeneration){
   if(rosterReceipt&&!pilotMode&&state!==route&&state.area==='stats'&&
      (!state.reportView||state.reportView==='unit')&&mountedStats){
     // The open report and its chart links must share one snapshot.
     const feedback=message+' 当前统计仍是上次读取的数据，可点击「刷新数据」核对。';
     if(window.OHDesk?.feedback)window.OHDesk.feedback(feedback,'roster-readback',true);else announce(feedback);
     return;
   }
   if(savedHazardId&&!pilotMode&&state!==route&&state.area==='people'&&state.module==='positions'&&
      !state.record&&!caseActive&&!planUI&&canReload()){
     // Only the ordinary position list can adopt an isolated hazard readback in place.
     if(state.department!==sourceDepartment){announce(message);return;}
     const unchanged=Object.keys({...data,...fresh}).every(key=>key==='hazards'||key==='audit'||
       JSON.stringify(data[key])===JSON.stringify(fresh[key]));
     const updated=unchanged&&Array.isArray(fresh.hazards)&&fresh.hazards.some(row=>row.id===savedHazardId)&&window.OHPositions?.refreshHazards?.(fresh,state.department);
     if(updated)receiveSnapshot(fresh);
     const feedback=updated?message:message+' 当前岗位一览未更新，可点击「刷新数据」核对。';
     if(window.OHDesk?.feedback)window.OHDesk.feedback(feedback,'hazard-readback',true);else announce(feedback);
     return;
   }
   if(canReload()&&!caseActive&&(!planUI||planUI.leaveStatus?.()==='clean')){receiveSnapshot(fresh);applied=true;}
   else added=' 当前窗口结束后可刷新列表。';
  }
 }catch(e){
  if(epoch!==accountEpoch)return;
  if(e.status===401){login(message+' 重新登录后核对，勿重复提交。');return;}
  readFailed=true;
  added=drawerId?' 详情暂未刷新，请先刷新核对，不用重复保存。':' 列表暂未刷新，请核对后再提交其他记录。';
 }
 if(epoch!==accountEpoch)return;
 // A confirmed registration can reach the same ledger after its drawer closes.
 if(applied&&returnedExam&&!pilotMode&&!user.enterprise&&!user.department&&isAdmin()&&sameAccount(user,data.user)&&
    state===route&&!sourceDrawer.isConnected&&!state.record&&!state.trail.length&&!state.drill&&!state.statsOrigin&&
    !caseActive&&!planUI&&!intakeUI&&!$('dialog[open]')&&document.hasFocus()&&
    state.department===sourceDepartment&&state.search===returnedExam.search&&state.ledgerFilter===returnedExam.filter&&
    state.sort===returnedExam.sort&&state.page===returnedExam.page&&
    examination(employeeExamReceiptId)?.employee_id===employeeExamId&&emp(employeeExamId)&&
    (!sourceDepartment||emp(employeeExamId).department===sourceDepartment)){
   const view=ledgerView('employees'),results=$('#shell-body .ledger[data-table="employees"] #ledger-results');
   const active=document.activeElement,query=$('#ledger-q');
   const employeeRow='#ledger-results tbody [data-kind="employees"][data-id="'+employeeExamId+'"]';
   const focusedRow=active===$(employeeRow);
   const focusedSearch=active===query&&!ledgerCompositions.has(query)&&query?.value.trim()===state.search;
   if(results&&(focusedRow||focusedSearch)&&view.size===returnedExam.view.size&&view.columns.join()===returnedExam.view.columns.join()){
     const markup=tableResult('employees'),unchangedPage=state.page===returnedExam.page;
     state.page=returnedExam.page;
     if(unchangedPage){
       const scroller=results.querySelector('.ledger-scroll'),left=scroller?.scrollLeft,top=scroller?.scrollTop;
       const x=window.scrollX,y=window.scrollY;
       results.outerHTML=markup;
       const updated=$('#ledger-results .ledger-scroll');
       if(updated&&scroller){updated.scrollLeft=left;updated.scrollTop=top;}
       if(focusedRow&&!active.isConnected&&document.activeElement===document.body)
         ($(employeeRow)||query)?.focus({preventScroll:true});
       if(window.scrollX!==x||window.scrollY!==y)window.scrollTo({left:x,top:y,behavior:'instant'});
       if(window.OHDesk?.feedback)window.OHDesk.feedback(message);else announce(message);
       return;
     }
   }
 }
 // A confirmed edit can be read back after its original drawer has closed.
 // Reconcile that same ordinary ledger, without assuming ownership of any new action.
 if(applied&&returnHazard&&!pilotMode&&!user.enterprise&&!user.department&&isAdmin()&&state===route&&
    !sourceDrawer.isConnected&&!state.record&&!state.trail.length&&!caseActive&&!planUI&&!$('dialog[open]')&&document.hasFocus()&&
    allOf('hazards').some(row=>row.id===hazardId)){
   const active=document.activeElement,query=$('#ledger-q');
   const row=$('#ledger-results [data-a="record"][data-kind="hazards"][data-id="'+hazardId+'"]');
   const search=query&&active===query&&!ledgerCompositions.has(query)&&query.value.trim()===state.search?
     {value:query.value,start:query.selectionStart,end:query.selectionEnd,direction:query.selectionDirection}:null;
   if(search||row&&active===row){
     const prior=statusMsg;statusMsg=message;
     if(returnToDirectoryLedger({...returnHazard,scroll:window.scrollY||0},search))return;
     statusMsg=prior;
   }
 }
 if(state===route&&(!drawerId||state.record===sourceRecord)&&canReload()&&!caseActive&&!planUI){
   // The write editor has closed. A user can reach the record's exit while
   // the readback is in flight; keep that action after rebuilding the record.
   const back=sourceDrawer?.isConnected?'#record-drawer[open] .drawer-toolbar [data-a="drawer-close"]':
     hazardId&&sourceRecord?.kind==='hazards'&&sourceRecord.id===hazardId?'#shell-body .document .doc-tools [data-a="back"]':'';
   const backButton=back?$(back):null,returning=backButton&&backButton===document.activeElement;
   if(applied&&renderReadback?.(returning))return;
   const drawerReadFailed=readFailed&&generation===dataGeneration&&sourceDrawer?.open&&sourceDrawer.isConnected;
   statusMsg=(applied?readMessage?.():'')||message+added;render();
   const hero=drawerReadFailed&&$(drawerSelector+' .document .hero');
   let feedback=null;
   if(hero){
     feedback=document.createElement('p');feedback.className='notice';feedback.setAttribute('role','status');feedback.tabIndex=-1;
     feedback.textContent=message+' 详情暂未刷新。可关闭详情后点击「刷新数据」核对，不用重复保存。';
     hero.after(feedback);
   }
   (returning?$(back)||$('#view-title'):feedback||$(focusSelector))?.focus({preventScroll:true});
   if(feedback&&!returning)feedback.scrollIntoView({block:'nearest',inline:'nearest'});
 }else announce(message+added);
}
async function readSavedEmployee(button,id){
 if(!isAdmin()||!employeeReadbacks.has(id)||button.disabled||state.record?.kind!=='employees'||state.record.id!==id)return;
 const epoch=accountEpoch,user=data.user,route=state,generation=dataGeneration;
 const drawerSelector='#record-drawer[open][data-kind="employees"][data-id="'+id+'"]';
 const closeSelector='.drawer-toolbar [data-a="drawer-close"]';
 const drawer=button.closest(drawerSelector);
 const sameRecord=()=>epoch===accountEpoch&&route===state&&state.record?.kind==='employees'&&state.record.id===id&&button.isConnected&&
   !caseActive&&(drawer?drawer.open&&$(drawerSelector)===drawer&&!$('dialog[open]:not(#record-drawer)'):!$('dialog[open]'));
 button.disabled=true;button.setAttribute('aria-busy','true');
 try{
   const fresh=await request('bootstrap');
   if(epoch!==accountEpoch)return;
   if(!sameAccount(user,fresh.user)){crossSession('login');return;}
   if(!sameRecord()||generation!==dataGeneration)return;
   if(!Array.isArray(fresh.employees))throw Error('未读取到员工资料');
   const found=fresh.employees.some(row=>row.id===id);
   employeeReadbacks.delete(id);receiveSnapshot(fresh);
   if(!found){state.record=null;state.trail=[];}
   statusMsg='员工档案 #'+id+' 已保存。'+(found?'已重读档案。':'目前没有可查看的详情。');
   const close=drawer?.querySelector(closeSelector),keepClose=close&&document.activeElement===close;
   render();
   const next=found?(keepClose?$(drawerSelector+' '+closeSelector):null)||$('[data-mode="employee-edit"][data-id="'+id+'"]')||$('#view-title'):$('#ledger-q')||$('#view-title');
   next?.focus({preventScroll:true});
 }catch(e){
   if(!sameRecord())return;
   if(e.status===401){login('员工档案已保存。请重新登录查看，不用重复保存。');return;}
   const note=$('#employee-readback-notice');
   if(note)note.textContent='员工档案 #'+id+' 已保存。暂时仍无法重读，请稍后重试读取，不用重复保存。';
 }finally{
   if(button.isConnected){
     button.disabled=false;button.removeAttribute('aria-busy');
     if(sameRecord()&&(!drawer||document.activeElement===button||document.activeElement===document.body))button.focus({preventScroll:true});
   }
 }
}
const listExamRoute=()=>!state.record&&(state.area==='home'||state.area==='health'&&state.module==='exams');
function showListExamReceipt(receipt,list){
 if(!isAdmin()||list?.route!==state||!listExamRoute()||list.area!==state.area||
    list.module!==state.module||list.department!==state.department)return false;
 // Only display a transient link for the exact check in the fresh, authorized snapshot.
 const details=examReceiptDetails(receipt);
 if(!details.exam)return false;
 statusMsg='';render({listExamReceipt:details});
 ($('#list-exam-receipt-title')||$('#view-title'))?.focus();return true;
}
function hiddenEmployeeCreateMessage(created,receipt){
 if(created?.route!==state||state.record||state.area!=='people'||state.module!=='employees'||
    state.department!==created.department||!isAdmin()||!Number.isSafeInteger(receipt.id)||receipt.record?.id!==receipt.id||
    !allOf('employees').some(row=>row.id===receipt.id))return '';
 const rows=ledgerRows('employees'),index=rows.findIndex(row=>row.id===receipt.id);
 if(index<0)return '员工档案 #'+receipt.id+' 已新增。当前清单未包含此档案，可调整部门或筛选后查看。';
 const {size}=ledgerView('employees');
 if(created.search!==state.search||created.filter!==state.ledgerFilter||created.sort!==state.sort||created.size!==size)return '';
 const page=1+Math.floor(index/size);
 const current=Math.max(1,Math.min(state.page,Math.ceil(rows.length/size)));
 return page!==current?'员工档案 #'+receipt.id+' 已新增，按当前排序在第 '+page+' 页。':'';
}
function openIntake(mode,opts){
 if(!isAdmin()||!['employee-create','employee-edit','exam-registration'].includes(mode))return;
 if(mode==='employee-edit'&&employeeReadbacks.has(opts.id)){announce('该档案已保存，请先重读，不用重复编辑。');return;}
 try{
  if(!intakeUI)intakeUI=createIntakeWorkspace({request,getSnapshot:()=>data,onSnapshot:receiveSnapshot,
   onSessionExpired:({writePending,confirmed})=>login(confirmed?
     '本次已保存。请重新登录核对原记录，不用重复录入。':
     writePending?'登录状态变更。请重新登录并核对提交结果，不要直接重发。':'登录已过期，请重新登录。'),
   onExit:({origin,message,receipt,mode,refreshNeeded})=>{
    if(!intakeUI?.getState())clearIntake();
    if(origin?.onReturn){origin.onReturn(receipt||null);return;}
    if(receipt){
     const selector='[data-a=intake][data-mode="'+mode+'"]';
     if(refreshNeeded&&mode==='employee-edit'&&state.record?.kind==='employees'&&state.record.id===receipt.id){
       employeeReadbacks.add(receipt.id);statusMsg='';render();$('[data-a=employee-readback]')?.focus();return;
     }
     const readMessage=mode==='employee-create'?()=>hiddenEmployeeCreateMessage(origin?.employeeCreateReturn,receipt):undefined;
     const list=origin?.listExamReturn,target=origin?.employeeExamReturn;
     // A Finder visit is a standalone employee page, not the ledger drawer.
     // Confirm only this same visit and a different authorized receipt recipient.
     const finderReceipt=()=>{
       const finder=target?.finder;
       if(!finder||target.route!==state||state.record!==finder.visit||state.trail.length!==1||
          state.trail[0]!==finder.anchor||finder.epoch!==accountEpoch||!sameAccount(finder.user,data.user)||
          finder.scope!==selectedDepartment()||!isAdmin())return false;
       const original=emp(target.id),exam=examReceiptDetails(receipt).exam,recipient=exam&&emp(exam.employee_id);
       return original&&recipient&&recipient.id!==original.id&&
         (!finder.scope||original.department===finder.scope&&recipient.department===finder.scope);
     };
     if(refreshNeeded){
       const employeeExamId=mode==='exam-registration'&&target?.route===state&&state.record?.kind==='employees'&&
         state.record.id===target.id&&Number.isSafeInteger(receipt.record?.employee_id)&&receipt.record.employee_id>0&&
         $('#record-drawer[open][data-kind="employees"][data-id="'+target.id+'"]')?target.id:0;
       const renderReadback=(employeeExamId||target?.finder)?returning=>{
         const {exam}=examReceiptDetails(receipt),fromFinder=!employeeExamId&&finderReceipt();
         if(!fromFinder&&(!isAdmin()||!emp(employeeExamId)||!exam||!emp(exam.employee_id)))return false;
         const back=fromFinder?'#shell-body .document .doc-tools [data-a="back"]':'#record-drawer[open] .drawer-toolbar [data-a="drawer-close"]';
         const leaving=returning||fromFinder&&$(back)===document.activeElement;
         statusMsg='';render({employeeExamReceipt:receipt});
         ((leaving&&$(back))||$('#employee-exam-receipt-title')||$('#view-title'))?.focus({preventScroll:true});
         return true;
       }:mode==='exam-registration'&&list?()=>list.search===state.search&&list.filter===state.ledgerFilter&&
         (list.area!=='home'||list.board===state.board)&&showListExamReceipt(receipt,list):undefined;
       const employeeExamReceiptId=employeeExamId&&receipt.record.employee_id===employeeExamId?receipt.id:0;
       return refreshKnownWrite(message||'已保存。',selector,{employeeExamId,employeeExamReceiptId,readMessage,renderReadback});
     }
     if(mode==='exam-registration'&&target?.route===state&&state.record?.kind==='employees'&&state.record.id===target.id){
       const samePerson=receipt.record?.employee_id===target.id;
       const otherExam=!samePerson&&isAdmin()&&emp(target.id)&&
         $('#record-drawer[open][data-kind="employees"][data-id="'+target.id+'"]')&&examReceiptDetails(receipt).exam;
       if(samePerson||(otherExam&&emp(otherExam.employee_id))||finderReceipt()){
         // A confirmed registration for a different employee is not part of this chart.
         statusMsg='';render({employeeExamReceipt:receipt});
         ($('#employee-exam-receipt-title')||$('#view-title'))?.focus();
         return;
       }
     }
     if(mode==='exam-registration'&&showListExamReceipt(receipt,list))return;
     // A background notice is inert while the employee record drawer is open.
     const editReceipt=mode==='employee-edit'&&state.record?.kind==='employees'&&
       state.record.id===receipt.id&&receipt.record?.id===receipt.id&&emp(receipt.id)&&
       $('#record-drawer[open][data-kind="employees"][data-id="'+receipt.id+'"]')?receipt:null;
     statusMsg=editReceipt?'':readMessage?.()||message||'已保存。';
     render({employeeEditReceipt:editReceipt});$(selector)?.focus({preventScroll:true});
    }
   }});
  const person=state.record,anchor=state.trail.at(-1),fromFinder=anchor?.finder!=null;
  const fromWorkbench=state.area==='home'&&anchor?.action==='record'&&anchor.kind==='employees'&&anchor.id===person?.id&&
    (anchor.preview&&anchor.queue||state.board==='soon'&&anchor.workbenchCheck);
  const employeeExamReturn=mode==='exam-registration'&&!opts.origin&&person?.kind==='employees'&&person.id===opts.employeeId&&
    (fromFinder||fromWorkbench||state.area==='people'&&['employees','positions'].includes(state.module));
  const listExamReturn=mode==='exam-registration'&&!opts.origin&&listExamRoute();
  const employeeCreateReturn=mode==='employee-create'&&!opts.origin&&!person&&state.area==='people'&&state.module==='employees';
  const finder=employeeExamReturn&&fromFinder&&!pilotMode&&!data.user.enterprise&&!data.user.department&&
    state.trail.length===1&&anchor.action==='record'&&anchor.kind==='employees'&&anchor.id===person.id&&
    opts.trigger?.isConnected&&opts.trigger.matches('#shell-body .document [data-a="intake"][data-mode="exam-registration"][data-employee="'+person.id+'"]')?
    {anchor,visit:person,epoch:accountEpoch,scope:selectedDepartment(),user:data.user}:null;
  const returnOrigin=employeeExamReturn?{employeeExamReturn:{route:state,id:person.id,finder}}:
    listExamReturn?{listExamReturn:{route:state,area:state.area,module:state.module,department:state.department,search:state.search,filter:state.ledgerFilter,board:state.board}}:
    employeeCreateReturn?{employeeCreateReturn:{route:state,department:state.department,search:state.search,filter:state.ledgerFilter,sort:state.sort,size:ledgerView('employees').size}}:null;
  const result=intakeUI.open(mode,returnOrigin?{...opts,origin:returnOrigin}:opts);
  if(!result.opened&&result.message)announce(result.message);
 }catch(e){announce(e.message);}
}
const normalizedFindText=value=>String(value??'').trim().normalize('NFKC').toLocaleLowerCase();
function finderMatches(value){
 if(window.OHSearch)return window.OHSearch.match(value,data);
 const q=normalizedFindText(value);
 if(!q||q==='#')return {query:q,rows:[],count:0};
 const reference=/^#\s*([0-9]+)$/u.exec(q)?.[1].replace(/^0+(?=[0-9])/u,'');
 const buckets=[[],[],[],[]];let count=0,hasLiteralCode=false;
 for(const k of ['employees','hazards','exams','actions','plans']){
  for(const row of allOf(k)){
   const label=firstValue(k,row);
   const name=normalizedFindText(label), code=normalizedFindText(row.code);
   const workCode=reference!==undefined&&k==='employees'&&code===q;
   if(workCode)hasLiteralCode=true;
   const score=reference!==undefined?(String(row.id)===reference?0:workCode?1:-1):
    code===q?0:name===q?1:code.startsWith(q)||name.startsWith(q)?2:code.includes(q)||name.includes(q)?3:-1;
   if(score>=0){
    count++;
    if(buckets[score].length<8)buckets[score].push({k,row,label});
   }
  }
 }
 // Keep at most eight candidates per match level without sorting whole ledgers.
 const result={query:q,rows:buckets.flat().slice(0,8),count};
 if(hasLiteralCode&&buckets[0].length&&count>1)result.numericCodeCollision=true;
 return result;
}
const factoryFinderTerms=new Set(['三维厂区','进入三维厂区','三维','3d厂区','厂区','3d']);
function commandRows(query=''){
 if(!window.OHDesk)return '';
 const candidates=[
   ...(isAdmin()?[['newExam','plus','登记检查'],['newEmployee','plus','新增员工'],['newPlan','plus','新建应检计划']]:[]),
   ['home','home','工作台'],...(window.OHSchedule?[['schedule','calendar','工作日程']]:[]),['actions','actions','处置任务'],['employees','people','员工档案'],...(window.OHPositions?[['positions','building','岗位人员']]:[]),['hazards','hazards','岗位危害'],
   ...(measurementEntry()?[['measurements','clipboard','危害检测']]:[]),
   ['plans','calendar','应检计划'],['exams','health','实际检查'],['stats','stats','监护统计'],
   ...(data?.capabilities?.factory===true&&factoryFinderTerms.has(query)?[['factory','factory','三维厂区']]:[]),
   ...(isAdmin()?[['audit','audit','操作日志']]:[]),
   ...(!narrowNav()?[['layout','menu',document.documentElement.hasAttribute('data-fold')?'展开侧栏':'收起侧栏']]:[])
 ];
 let group='';
 return candidates.filter(([action,,name])=>action==='factory'||!query||normalizedFindText(name).includes(query)).map(([action,symbol,name])=>{
   const section=symbol==='plus'?'快捷操作':action==='layout'?'界面':'前往';
   const heading=section===group?'':'<div class="command-heading" role="presentation">'+section+'</div>';
   group=section;
   return heading+btn('command',icon(symbol)+name,'data-command="'+action+'"','search-row');
 }).join('');
}
async function runCommand(key,source){
 const factory=key==='factory'?$('.desk-rail button[data-area="factory"]'):null;
 const audit=key==='audit'&&isAdmin()?$('.desk-rail [data-a=audit]'):null;
 if(key==='factory'&&(data?.capabilities?.factory!==true||!factory||factory.disabled)||key==='audit'&&(!audit||audit.disabled)||
    key==='measurements'&&!measurementEntry())return;
 const guardedPlan=!caseActive&&(key==='measurements'||planUI?.leaveStatus?.()==='dirty')?planUI:null;
 if(!await permitFinderSelection(source,{guard:key!=='layout'})||source.dataset.command!==key)return;
 // Re-evaluate the current scope after the async draft guard; never navigate
 // using a stale Finder result or a detached sidebar entry.
 const measurement=key==='measurements'?$('#desk-rail button[data-area="measurements"]'):null;
 if(key==='measurements'&&(!measurementEntry()||!measurement?.isConnected||measurement.disabled))return;
 const launch=finderLaunches.get(source.closest('#finder')),launchRoute=state;
 closeFinderForNavigation();
 if(measurement){
   // Selecting the current page is not an instruction to reset its draft.
   if(state.area==='measurements'&&!state.record&&!caseActive){($('#view-title')||$('.search-open'))?.focus({preventScroll:true});return;}
   return clickFinderRoute(measurement,guardedPlan);
 }
 if(factory||audit)return clickFinderRoute(factory||audit,guardedPlan);
 const shortcuts={employees:'people',hazards:'people',exams:'health',plans:'health',actions:'actions'};
 if(Object.hasOwn(shortcuts,key))return area(shortcuts[key],key);
 if(key==='stats')return showStats();
 if(key==='home'||key==='schedule'||key==='positions')return area(key);
 if(key==='layout')return window.OHDesk.toggle();
 if(!isAdmin())return;
 if(key==='newPlan'){area('health','plans');return $('#pw-new')?.click();}
 const trigger=$('.search-open');
 const restoreIntakeSearch=()=>{
   if(launch?.epoch!==accountEpoch||$('dialog[open]'))return;
   if(finderTargetVisible(trigger)){trigger.focus({preventScroll:true});return;}
   if(state!==launchRoute||finderTargetVisible(document.activeElement))return;
   // The original desktop control can disappear while the form is open.
   const target=finderTargetVisible(launch.launcher)?launch.launcher:
     [...app.querySelectorAll('button[data-a="begin-find"]')].find(finderTargetVisible);
   target?.focus({preventScroll:true});
 };
 if(key==='newEmployee')openIntake('employee-create',{trigger,restoreFocus:restoreIntakeSearch});
 if(key==='newExam'){
   openIntake('exam-registration',{trigger,restoreFocus:({reason,receipt})=>{
     const heading=$('#list-exam-receipt-title');
     const focusedReceipt=reason==='saved'&&heading&&heading===document.activeElement&&
       heading.parentElement?.querySelector('[data-a="record"][data-kind="exams"][data-id="'+Number(receipt?.id)+'"]');
     if(!focusedReceipt)restoreIntakeSearch();
   }});
 }
}
function searchDetail(k,row){
 if(window.OHSearch)return h(window.OHSearch.detail(k,row,data,lab,tz()));
 const qualifier=k==='employees'?row.code+' · '+row.department:
   k==='exams'?row.exam_date+' · '+lab(row.exam_type):
   k==='actions'?(person(row)?.name||'')+' · '+lab(row.status):
   k==='hazards'?row.department:row.due_on;
 return h(qualifier||'')+'　'+labels[k]+' #'+row.id;
}
function resultMarkup(k,row,label,query,visible){
 const result=window.OHSearch?.describe?.({k,row,label},data,lab,tz(),query);
 if(!result)return h(label)+'<span class="caption">'+searchDetail(k,row)+'</span>';
 const tiedPlan=k==='plans'&&visible.some(other=>other.k==='plans'&&other.row.id!==row.id&&
   other.label===label&&other.row.due_on===row.due_on);
 const info=tiedPlan?[lab(row.exam_type),row.start_on&&'开始 '+row.start_on,result.info].filter(Boolean).join(' · '):result.info;
 return '<span class="match-copy"><strong>'+h(result.title)+'</strong><small>'+h(result.type)+'</small>'+
   (info?'<span>'+h(info)+'</span>':'')+'</span>';
}
const finderRefreshDeferred='未更新搜索结果，关闭搜索后可再刷新。';
const finderRefreshFailed='刷新失败，仍显示上次读取的搜索结果。关闭搜索后可再刷新。';
function showFinderRefreshNote(message){
 const note=$('#finder[open] #find-refresh-note');
 if(!note)return false;
 note.hidden=false;note.textContent=message;announce(message);return true;
}
const finderReturnQueries=new WeakMap();
const finderLaunches=new WeakMap();
const finderTargetVisible=el=>el?.isConnected&&!el.matches('body,html,:disabled')&&
 !el.closest('[hidden],[inert],dialog:not([open])')&&el.getClientRects().length&&getComputedStyle(el).visibility==='visible';
const finderLauncherSlot=el=>el?.closest('.pocket')?'pocket':el?.closest('.deskbar')?'deskbar':el?.closest('.mast')?'mast':null;
let finderRouteClick=null;
function clickFinderRoute(button,owner){
 if(!owner)return button.click();
 // Only this synchronous sidebar click owns the confirmation already given in Finder.
 finderRouteClick={button,owner,epoch:accountEpoch};
 try{button.click();}finally{finderRouteClick=null;}
}
async function permitFinderSelection(source,{guard=true}={}){
 const finder=source?.closest('#finder[open]'),owner=planUI,epoch=accountEpoch;
 if(!finder)return false;
 // Keep the exact result under the confirmation so Cancel restores its focus and query.
 if(guard&&owner&&!await guardPlan())return false;
 return epoch===accountEpoch&&owner===planUI&&finder===$('#finder[open]')&&finder.contains(source)&&!source.disabled;
}
function closeFinderForNavigation(){
 const box=$('#finder');
 if(box){finderLaunches.delete(box);box.close();}
}
// This key holds no state. The currently shown query belongs only to its input.
const finderPaint=Symbol('finder-paint');
const finderDescription=(returnNote=false)=>'find-help'+(window.OHSearch?'':' find-basic-note')+(returnNote?' find-return-note':'');
function markMissingFinderResult(){
 const box=$('#finder[open]'),input=box?.querySelector('#find-q');
 if(!input)return false;
 box.setAttribute('data-finder-review','');
 finderReturnQueries.set(box,normalizedFindText(input.value));
 box.querySelector('#find-hits [aria-selected="true"]')?.setAttribute('aria-selected','false');
 input.removeAttribute('aria-activedescendant');
 input.setAttribute('aria-describedby',finderDescription(true));
 box.querySelector('#find-return-note').hidden=false;
 input.focus({preventScroll:true});
 return true;
}
function showFind(launcher=null,returned=false){
 const box=$('#finder');
 const visibleAtOpen=launcher?.nodeType===1&&finderTargetVisible(launcher);
 finderLaunches.set(box,{launcher,returned,visibleAtOpen,epoch:accountEpoch});
 if(!box.open&&[finderRefreshDeferred,finderRefreshFailed].includes($('#announce')?.textContent))announce('');
 box.removeAttribute?.('data-finder-review');finderReturnQueries.delete(box);
 const basicHint=window.OHSearch?'':'<p class="find-limit" id="find-basic-note">完整查找未加载。记录可按名称、员工工号或 #编号查找；重新加载网页可重试完整查找。</p>';
 box.innerHTML='<div class="find-controls" role="search" aria-label="查找档案">'+icon('search')+'<input type="search" id="find-q" aria-label="查编号或名称" aria-describedby="'+finderDescription()+'" autocomplete="off" placeholder="搜索授权范围内的记录、工号或操作"><button class="btn" type="button" data-a="close-find" aria-label="关闭搜索"><span class="key-close">Esc</span><span class="touch-close">取消</span></button></div><p class="find-limit" id="find-help">↑ ↓ 选择　 ↵ 打开　 Esc 关闭</p>'+basicHint+'<p id="find-refresh-note" class="find-limit" role="status" hidden>'+finderRefreshDeferred+'</p><p class="find-limit find-return-note" id="find-return-note" role="status" hidden>原记录不在当前搜索结果中。请重新选择结果，或修改搜索词。</p><div id="find-hits" aria-live="polite">'+commandRows()+'</div>';
 const input=$('#find-q');
 input[finderPaint]={query:'',generation:dataGeneration};
 box.showModal();input.focus();
 window.OHDesk?.prepareResults?.();
}
app.addEventListener('close',e=>{
 const box=e.target;
 if(box?.id!=='finder'||box.open)return;
 const launch=finderLaunches.get(box);finderLaunches.delete(box);
 // A returned dialog or a launcher hidden by a breakpoint can lose its
 // native focus target. Let real existing focus (including another modal) win.
 if(launch&&(launch.returned||launch.visibleAtOpen&&!finderTargetVisible(launch.launcher))&&
    launch.epoch===accountEpoch&&box===$('#finder')&&
    !$('dialog[open]')&&!finderTargetVisible(document.activeElement)){
  const visible=[...app.querySelectorAll('button[data-a="begin-find"]')].filter(finderTargetVisible);
  const slot=finderLauncherSlot(launch.launcher);
  const target=visible.includes(launch.launcher)?launch.launcher:
    visible.find(button=>slot&&finderLauncherSlot(button)===slot)||visible[0];
  target?.focus({preventScroll:true});
 }
 const note=box.querySelector('#find-refresh-note');
 if(!note||note.hidden)return;
 note.hidden=true;
 if($('#announce')?.textContent===note.textContent)announce('');
},true);
app.addEventListener('submit',async e=>{
 if(e.target.id!=='login')return;
 e.preventDefault();if(waiting)return;waiting=true;const epoch=accountEpoch;loginIntent=authClock();
 const button=e.target.querySelector('[type=submit]'),label=button.firstChild,idleLabel=label?.textContent;
 const username=e.target.elements.username.value;
 const demoChoice=!pilotMode&&(username==='admin'||username==='viewer')&&
   e.target.elements.password.value===demoLoginPassword(username)?username:null;
 let signingIn=true;
 // A pending demo login still belongs to the submitted role. Keep its inputs
 // readable and focusable, but do not let a different preset replace them.
 const demoFields=pilotMode?[]:[e.target.elements.username,e.target.elements.password].filter(input=>!input.readOnly);
 const demoPresets=pilotMode?[]:Array.from(e.target.closest('.login-box')?.querySelectorAll('button[data-a="fill"]:enabled')||[]);
 for(const input of demoFields)input.readOnly=true;
 for(const preset of demoPresets)preset.disabled=true;
 button.disabled=true;if(label)label.textContent='正在登录… ';
 try{const signed=await api('login',Object.fromEntries(new FormData(e.target)));
  signingIn=false;
  if(!signed.user?.username||!['admin','viewer'].includes(signed.user.role))throw Error('未收到登录确认，请重试。');
  expectedUser=signed.user;sessionPhase='hydrating';publishSession('login');waiting=false;await hydrate(true);}
 catch(err){
  const alert=$('#login-err');
  if(epoch===accountEpoch&&alert){
   if(!pilotMode&&alert.closest('form')===e.target){
    if(signingIn&&err.status===401&&!err.sessionChanged&&err.message===demoCredentialError)rejectedDemoChoice.set(e.target,demoChoice);
    else rejectedDemoChoice.delete(e.target);
   }
   showDemoLoginHint();alert.textContent=err.message;button.disabled=false;if(label)label.textContent=idleLabel;
  }
 }finally{
  if(epoch===accountEpoch){
   waiting=false;
   if(e.target.isConnected){
    for(const input of demoFields)input.readOnly=false;
    for(const preset of demoPresets)preset.disabled=false;
   }
  }
 }
});
app.addEventListener('input',e=>{
 if(!data){
   if(!pilotMode&&e.target.form?.id==='login'&&['username','password'].includes(e.target.name))showDemoLoginHint();
   return;
 }
 if(e.isComposing)return;
 if(e.target.id==='ledger-q'){
   const query=e.target.value.trim();
   if(query===state.search)return;
   clearLedgerReturnNotice();state.search=query;state.page=1;
   $('#ledger-results').outerHTML=tableResult(state.module);
 }
 if(e.target.id==='find-q'){
   const box=$('#finder'),query=normalizedFindText(e.target.value),review=box?.hasAttribute('data-finder-review');
   if(review){
     // An IME can emit compositionend/input without changing the query.
     if(finderReturnQueries.get(box)===query)return;
     box.removeAttribute('data-finder-review');finderReturnQueries.delete(box);
     box.querySelector('#find-return-note').hidden=true;
     e.target.setAttribute('aria-describedby',finderDescription());
   }
   const shown=e.target[finderPaint];
   // Equivalent input must not discard an intentional keyboard selection.
   if(!review&&shown?.query===query&&shown.generation===dataGeneration)return;
   const result=finderMatches(e.target.value);
   const actions=commandRows(result.query);
   const options=result.rows.map(({k,row,label})=>btn('record',icon(({employees:'people',hazards:'hazards',exams:'health',actions:'actions',plans:'calendar'})[k])+resultMarkup(k,row,label,result.query,result.rows),'data-kind="'+k+'" data-id="'+row.id+'"','search-row'));
   const limited=result.count>options.length?'<p class="find-limit">共 '+result.count+' 条，显示前 '+options.length+' 条。可用完整工号或 #编号缩小范围。</p>':'';
   $('#find-hits').innerHTML=options.length||actions?limited+(window.OHDesk&&options.length?'<div class="command-heading" role="presentation">记录</div>':'')+options.join('')+actions:'<p class="empty">'+(result.query?(window.OHSearch?'没有匹配记录。可搜名称、工号，或在记录编号前加 #。':'基础查找没有匹配记录。'):'输入后查找当前角色可读的记录。')+'</p>';
   e.target[finderPaint]={query:result.query,generation:dataGeneration};
   // Distinct registrations can have the same name even in the same post.
   const exactHazards=result.rows.filter(({k,label})=>k==='hazards'&&normalizedFindText(label)===result.query);
   const exactEmployeeCodes=result.rows.filter(({k,row})=>k==='employees'&&normalizedFindText(row.code)===result.query);
   const ambiguousEmployeeName=!exactEmployeeCodes.length&&
     result.rows.filter(({k,label})=>k==='employees'&&normalizedFindText(label)===result.query).length>1;
   window.OHDesk?.prepareResults?.(exactHazards.length>1,exactEmployeeCodes.length>1,result.numericCodeCollision===true,ambiguousEmployeeName);
 }
});
function selectedDepartment(){
 return data?.user?.department||(mountedStats?.getSnapshot()?.department??state.department);
}
// Report position is held only for this trip to the ledger. A return always
// reads the current department, including any scope change made in the ledger.
function reportPosition(dimension,value){
 return {top:window.scrollY||0,months:state.months,reportYear:state.reportYear,dimension,value,
   ...(dimension==='month'?{monthAsOf:homeSnapshot?.today}:{}),
   historyDepartment:state.historyDepartment,historyMonths:state.historyMonths,
   method:!!$('#stats-root details.ohm-method')?.open,
   noticeReadScope:homeSnapshot?.status==='ready'&&$('#analytics .notice-events details[open]')?homeSnapshot.department:null};
}
function openOverview(dimension,value){
 if(caseActive||!['home','stats'].includes(state.area)||state.record||homeSnapshot?.status!=='ready')return;
 const origin=state.area==='stats'?reportPosition(dimension,value):null;
 if(dimension==='active')return area('people','employees',{status:'active'},origin);
 if(['month','outcome','exams'].includes(dimension))return area('health','exams',value?{[dimension]:value}:null,origin);
 if(!['soon','pending'].includes(dimension))return;
 const staff=dimension==='soon';
 const drill=window.OHMonitoringLedger.drillFor(homeSnapshot,staff?'employees|soon':'actions|pending');
 if(!drill)return;
 state={...stub,statsOrigin:origin,area:staff?'people':'actions',module:drill.view,drill,department:drill.department,
   statsDepartment:drill.department,statsSnapshot:homeSnapshot};
 render();window.scrollTo({top:0});$('#view-title')?.focus({preventScroll:true});
}
function scheduleHomeOrigin(){
 return state.area==='home'&&!state.record&&!state.trail.length&&!caseActive&&!planUI&&!intakeUI&&!hazardUI?
   {epoch:accountEpoch,user:data.user,department:selectedDepartment()}:null;
}
function area(k,module,filter,statsOrigin=null,factoryHazardSource=null){
 if(k==='measurements'){
   if(!measurementEntry())return;
   resetWorkspaceNavigation();statusMsg='';
   state={...stub,area:k,department:selectedDepartment(),trail:[]};
   render();window.scrollTo({top:0});$('#view-title')?.focus({preventScroll:true});return;
 }
 if(k==='positions'&&window.OHPositions){
  resetWorkspaceNavigation();statusMsg='';
  state={...stub,area:'people',module:k,department:selectedDepartment(),trail:[]};
  render();window.scrollTo({top:0});$('#view-title')?.focus({preventScroll:true});return;
 }
 if(k==='factory'&&data?.capabilities?.factory){
   const department=selectedDepartment();
   const fromHome=state.area==='home'&&!state.record&&!state.trail.length&&!caseActive&&!planUI&&!intakeUI&&!hazardUI;
   const a2=module==='course-a2'||module==='course-a2-text',a2Text=module==='course-a2-text';
   if(a2&&(!fromHome||!canOpenCourseA2()))return;
   // The text-only choice belongs to this visit, not a persisted 3D bookmark.
   if(!a2Text)replaceFactoryBookmark(true);
   resetWorkspaceNavigation();statusMsg='';
   state={...stub,area:k,department,trail:[],...(a2?{hallCode:'A2',hallView:'dock',indoor:true}:{})};
   if(fromHome)factoryHomeTrips.set(state,{epoch:accountEpoch,user:data.user,department,entry:a2?module:null});
   render({factoryTextDirect:a2Text});window.scrollTo({top:0});$('#factory-root')?.focus({preventScroll:true});return;
 }
 if(k==='schedule'&&window.OHSchedule){
  const origin=scheduleHomeOrigin();
  resetWorkspaceNavigation();statusMsg='';
  state={...stub,area:k,department:selectedDepartment(),scheduleDay:filter?.day||tz(),
    scheduleKind:filter?.kind==='exam'?'exam':'all',trail:[]};
  if(origin)factoryHomeTrips.set(state,origin);
  render();window.scrollTo({top:0});$('#view-title')?.focus({preventScroll:true});return;
 }
 if(!Object.hasOwn(areas,k)||module!==undefined&&!areas[k].items.includes(module))return;
 resetWorkspaceNavigation();statusMsg='';
 const department=selectedDepartment();
 const activeFilter=department&&k!=='home'?{...filter,department}:filter;
 state={...stub,trail:[],area:k,department,statsOrigin,module:module||areas[k].items[0]||null,ledgerFilter:activeFilter?{...activeFilter}:null};
 if(factoryHazardSource)factoryHazardLedgers.set(state,factoryHazardSource);
 render();window.scrollTo({top:0});($('#view-title')||$('#pw-heading')||$('#main'))?.focus({preventScroll:true});
}
function showStats(previous=null,origin=null){
 resetWorkspaceNavigation();statusMsg='';
 const department=previous?.department??selectedDepartment();
 state={...stub,trail:[],area:'stats',department,months:origin?.months||12,reportYear:origin?.reportYear,statsSnapshot:previous,statsDepartment:department,
   historyDepartment:origin?.historyDepartment,historyMonths:origin?.historyMonths};
 render();
 const method=$('#stats-root details.ohm-method');
 if(method&&origin?.method)method.open=true;
 // Resume the explicitly open reading fold only on return to the same report scope.
 if(typeof origin?.noticeReadScope==='string'&&homeSnapshot?.status==='ready'&&origin.noticeReadScope===homeSnapshot.department){
   const notice=$('#analytics .notice-events details');
   if(notice)notice.open=true;
 }
 const target=origin&&window.OHDesk?[...app.querySelectorAll('#analytics [data-dimension],#stats-root [data-ohm-drill]')].find(el=>
   !el.disabled&&(origin.dimension?el.dataset.dimension===origin.dimension&&el.dataset.value===origin.value:
     origin.drill&&el.dataset.ohmDrill===origin.drill)):null;
 (target||$('#stats-root [id^="ohm-title-"]')||$('#main'))?.focus({preventScroll:true});
 // Old scroll positions only belong to a surviving report control.
 window.scrollTo({top:target?origin.top||0:0,behavior:'instant'});
 if(!target)return;
 // Zoom or a changed page layout may put the old pixel offset under a fixed
 // navigation bar. Preserve it exactly only while the active report link is visible.
 const rect=target.getBoundingClientRect(),bar=$('.deskbar')?.getBoundingClientRect(),
  pocket=$('.desk-shell .pocket')?.getBoundingClientRect();
 const top=bar?.height?Math.max(8,bar.bottom+8):8;
 const bottom=pocket?.height?Math.min(window.innerHeight-8,pocket.top-8):window.innerHeight-8;
 if(bottom>top&&(rect.top<top||rect.bottom>bottom)){
  const center=top+Math.max(0,bottom-top-rect.height)/2;
  window.scrollBy({top:rect.top-center,behavior:'instant'});
 }
}
app.addEventListener('click',async e=>{
 const b=e.target.closest('button[data-a]');
 if(!b){
   const row=e.target.closest?.('#ledger-results tbody tr');
   if(row&&!(window.getSelection?.()?.toString()))row.querySelector('button[data-a="record"]')?.click();
   return;
 }
 if(b.disabled)return;
 // The brand says “return to the workbench”; only explicit direct return
 // trips may interpret it as a revisit instead of opening a fresh Home.
 const factoryHome=b.matches?.('.site-name[data-area="home"]')&&state.area==='factory'?
   factoryHomeTrips.get(state):null;
 const scheduleHome=b.matches?.('.site-name[data-area="home"]')&&state.area==='schedule'?
   factoryHomeTrips.get(state):null;
 const a=(b.dataset.revisit||factoryHome||scheduleHome)&&window.OHSections?'section':b.dataset.a;
 if(a==='reveal'&&!data){
   const password=$('#login').elements.password, reveal=password.type==='password';
   password.type=reveal?'text':'password';b.innerHTML=icon(reveal?'hide':'eye');
   b.setAttribute('aria-label',reveal?'隐藏密码':'显示密码');return;
 }
 if(a==='fill'&&!data&&!pilotMode){const f=$('#login');f.elements.password.type='password';const toggle=$('[data-a="reveal"]');
   if(toggle){toggle.innerHTML=icon('eye');toggle.setAttribute('aria-label','显示密码');}
   const user=b.dataset.user,admin=user==='admin',password=demoLoginPassword(user);
   const changed=f.elements.username.value!==user||f.elements.password.value!==password;
   if(changed&&rejectedDemoChoice.has(f)&&rejectedDemoChoice.get(f)!==user){
    const alert=$('#login-err');
    if(alert?.textContent===demoCredentialError)alert.textContent='';
    rejectedDemoChoice.delete(f);
   }
   f.elements.username.value=user;f.elements.password.value=password;
   showDemoLoginHint(admin?'已填入管理员演示账号':'已填入只读演示账号');
   f.querySelector('[type=submit]').focus();return;}
 if(a==='hydrate'){hydrate(true,null,e.detail===0);return;} if(!data)return;
 if(state.area==='measurements'&&!state.record){
   if(!caseActive&&(a==='section'&&b.dataset.revisit==='measurements'||a==='area'&&b.dataset.area==='measurements'))return;
   if(a==='measurement-archive'){
     if(!measurementEntry()||!b.closest('[data-hazard-measurements]'))return;
     await showRecord('hazards',3,b);return;
   }
   const stays=a==='command'&&b.dataset.command==='measurements'&&!caseActive;
   if(!stays&&(['area','nav-target','module','audit','logout','stats','arrange','section','alert-open','command'].includes(a)||
     a==='department'&&(b.dataset.value||'')!==state.department)){
     const leave=hazardMeasurements.confirmLeave();if(leave&&!await leave)return;
   }
 }
 if(a==='command'){await runCommand(b.dataset.command,b);return;}
 if(a==='help'){
   const box=$('#guide');
   box.innerHTML='<form method="dialog"><div class="chart-head"><h2>使用帮助</h2><button class="btn">关闭</button></div>'+
     '<h3>快速操作</h3><p><strong>侧栏与目录：</strong>桌面主界面输入框外按&nbsp;[ 展开或收起侧栏，拖动分隔线调宽。收起后移到屏幕左边缘可临时查看。目录内 ↑ ↓ 移动，← → 收起或展开分组。</p>'+
     '<p><strong>工作清单：</strong>← → 切换，↓ 进清单；↑ ↓ 选待办，回车打开，Esc 返回。宽屏下，待办行按 → 进任务预览，Esc 回到所选行。</p>'+
     '<p><strong>台账（操作日志除外）：</strong>搜索框按 ↓ 进入本页名单，↑ ↓ 选行，回车打开记录；名单内按 Esc 返回搜索框。</p>'+
     '<p><strong>查找与帮助：</strong>按 /、⌘ K 或 Ctrl K 查找。↑ ↓ 选记录或操作，回车打开，Esc 关闭。按&nbsp;? 打开帮助。</p>'+
     '<h3>工作范围</h3><p>'+(restrictedScope()?'仅限本部门授权范围。只展示现属本部门且在本部门登记的检查。调岗前的记录可能不可见，计划进度只统计可见成员。':'选择部门后，工作台、统计和业务列表会保留这个范围。'+(isAdmin()?'应检计划、日志和全局搜索覆盖全部部门。':'应检计划和全局搜索覆盖全部部门。操作日志仅管理员可查看。'))+
     '最近访问仅保留本次登录的浏览位置。切换部门后，重新打开的列表使用新范围。</p>'+
     (measurementsAllowed()?'<p><strong>危害检测：</strong>W–01 模拟检测仅在全部部门或焊接车间范围、且已核实关联档案时显示。</p>':'')+
     '<h3>查找与核对</h3><p>可搜名称、工号或 #编号。点击图表中的月份或结果分类可以查看检查明细。</p>'+
     '<h3>跟进异常</h3><p>在待办列表选中任务，通过预览查看关联检查。管理员可写跟进纪要，按 ⌘ Enter 或 Ctrl Enter 保存。按 Esc 收起，草稿仅在本次打开的页面中保留。工作日程按部门列出应检、任务截止和下次跟进日期。</p><p>登记告知、签收和处置办结是三个独立步骤。</p>'+
     '<h3>按岗位核对人员</h3><p>在岗位人员中按部门和岗位查看在岗名单与危害登记。本版本启用后发生的建档和岗位变动会留痕，不补记旧档。'+(pilotMode?'':'默认演示库另带初始化的模拟历史。')+'应检计划可按应检日、部门、岗位编排，勾选后先带入草稿，核对后再冻结。</p><h3>关于系统</h3>'+(pilotMode?'<p>企业隔离试点，仅限模拟资料。30 分钟内未访问服务将锁定工作空间，未保存的内容会丢失。</p>':'<p>华南理工大学 · 安全信息管理与数据分析<br>第 2 组　桑子言、梁宏铭、成梓洋</p><p>写实厂区版 · 仅供课程演示。请勿录入真实个人健康信息。</p>')+'</form>';
   box.showModal();box.scrollTop=0;return;
 }
 if(a==='nav-mobile'){toggleMobileNav({focus:true});return;}
 if(a==='nav-disclose'){const k=b.dataset.navKey;setWorkspaceGroup(navSelection===k?null:k);return;}
 if(waiting&&a==='logout'){
   const message='暂未退出。请等当前操作完成后再试。';
   if(window.OHDesk?.feedback)window.OHDesk.feedback(message,'logout',true);else announce(message);
   return;
 }
 if(waiting&&['intake','roster','edit-hazard'].includes(a)){announce('正在刷新，请稍后再打开。');return;}
 // Clicking the current plan tab is not an instruction to discard its draft.
 if(a==='module'&&b.dataset.module==='plans'&&state.area==='health'&&state.module==='plans'&&
    !state.record&&!caseActive&&!$('dialog[open]')&&b.matches('.subnav [aria-current="page"]')&&
    planUI?.leaveStatus?.({includeSuspended:true})==='dirty')return;
 const verifiedFinderRoute=finderRouteClick?.button===b&&finderRouteClick.owner===planUI&&finderRouteClick.epoch===accountEpoch&&
   (a==='section'||a==='audit'||a==='area')&&b.matches('#desk-rail :is(button[data-area=factory],button[data-area=measurements],button[data-a=audit])');
 if(verifiedFinderRoute)finderRouteClick=null;
 if(planUI&&!caseActive&&!verifiedFinderRoute&&['area','nav-target','module','audit','logout','stats','arrange','section','alert-open'].includes(a)&&!await guardPlan())return;
 if(a==='alert-open'){
   const id=Number(b.dataset.id);
   if(!queueView().pending.some(t=>t.id===id))return;
   const picked=b.closest('#alert-pop')&&state.area==='home'&&state.board==='soon'&&!state.record&&ledgerDateValid(state.dueOn)?
     $('.ar-reader[data-view="soon"] .attention-row[aria-pressed="true"]'):null;
   const saved=picked?{date:state.dueOn,id:Number(picked.dataset.id),department:state.department,epoch:accountEpoch,day:tz()}:null;
   state={...stub,department:state.department,select:id,showAllTasks:true,trail:[]};
   if(saved?.id>0)bellCheckReturns.set(state,saved);
   statusMsg='';render();moveQueueFocus(queueRow(id));
   if(compactQueue())await showRecord('actions',id,queueRow(id));
   return;
 }
 if(caseActive&&['area','nav-target','stats','audit','logout','arrange','section'].includes(a)){
  const current=caseUI,seen=accountEpoch;
  if(!await current.canLeave()||seen!==accountEpoch||caseUI!==current)return;
  // A failed logout or a cancelled finder must leave the current route and draft intact.
  // Render/login owns destruction only after explicit navigation or confirmed logout.
 }
 if(a==='record-scene'){
   const current=state.area!=='factory'&&state.record?.kind==='hazards'&&state.record.id===Number(b.dataset.id)?
     allOf('hazards').find(r=>r.id===state.record.id):null;
   const model=sceneForRecord(current);
   if(!model||caseActive||planUI){announce('这个档案没有当前可查看的三维示意位置。');return;}
   const sheet=b.closest('#record-drawer[open] .document');
   const origin={route:state,department:selectedDepartment(),user:data.user,epoch:accountEpoch,
     id:current.id,model,inDrawer:!!sheet,scroll:sheet?.scrollTop??window.scrollY??0};
   state={...stub,area:'factory',department:origin.department,hallCode:model.code,indoor:true,hallView:'robot',trail:[]};
   factoryRecordTrips.set(state,origin);statusMsg='';render();window.scrollTo({top:0});
   $('#factory-root')?.focus({preventScroll:true});return;
 }
 if(a==='factory-hazard-ledger-back'){
   const trip=factoryHazardOrigin();
   if(!trip||state.record||caseActive||planUI||$('dialog[open]'))return;
   factoryHazardLedgers.delete(state);
   resetWorkspaceNavigation();if(!trip.recordLedger)replaceFactoryBookmark(true);statusMsg='';
   // The normal indoor return keeps its named view. A validated ground
   // bookmark is consumed by this one mount, never by the URL or storage.
   const outdoorScope=trip.module==='hazards'&&trip.inside===false&&
     (trip.priorOutdoorScope===''||trip.priorOutdoorScope===trip.department)?trip.priorOutdoorScope:undefined;
   const actionsScope=trip.module==='actions'&&
     (trip.priorActionsScope===''||trip.priorActionsScope===trip.department)?trip.priorActionsScope:undefined;
   const previousScope=data.user.department||
     (trip.hazardList?.priorScope??trip.post?.priorScope??trip.check?.priorScope??
       (trip.recordLedger?trip.recordOrigin?.department:undefined)??outdoorScope??actionsScope??trip.department);
   state={...stub,area:'factory',department:previousScope,hallCode:trip.code,
     hallView:trip.view,hallLight:trip.period,indoor:trip.inside,trail:[]};
   const homeOrigin=trip.homeOrigin;
   if(homeOrigin&&trip.module==='hazards'&&trip.inside===false&&!trip.text&&!trip.fromGround&&
      previousScope===trip.department&&homeOrigin.department===previousScope&&
      homeOrigin.epoch===accountEpoch&&sameAccount(homeOrigin.user,data.user)){
     factoryHomeTrips.set(state,homeOrigin);
   }
   const recordOrigin=trip.recordOrigin;
   if(recordOrigin?.epoch===accountEpoch&&sameAccount(recordOrigin.user,data.user)&&
      recordOrigin.department===previousScope&&matchRecordSceneLocation(
        allOf('hazards').find(r=>r.id===recordOrigin.id),data,previousScope,document.documentElement.dataset.deployment||'')===recordOrigin.model){
     factoryRecordTrips.set(state,recordOrigin);
   }
   const namedYard=trip.module==='hazards'&&trip.inside===false&&outdoorScope===previousScope&&
     trip.namedYard?.owner.deref()===data?{code:trip.code,aspect:trip.namedYard.aspect}:null;
   if(trip.check||trip.post||trip.hazardList||trip.text||namedYard||trip.ground&&!trip.inside||trip.eye&&trip.inside)factoryLedgerReturns.set(state,{
     namedYard,
     hazardList:trip.hazardList&&!trip.text?{...trip.hazardList,code:trip.code}:null,
     post:trip.post?{...trip.post,code:trip.code}:null,
     check:trip.check?{code:trip.code,key:trip.check.key,scroll:trip.check.scroll}:null,
     text:trip.text?{code:trip.code,...trip.text}:null,ground:trip.ground&&!trip.inside?{code:trip.code,pose:trip.ground}:null,
     indoor:trip.eye&&trip.inside?{code:trip.code,eye:trip.eye,angle:trip.angle,thirdPerson:trip.thirdPerson,module:trip.module,
       ...(trip.module==='actions'&&trip.manuallyPaused===true&&trip.priorActionsScope===previousScope?{manuallyPaused:true}:{})}:null});
   render();window.scrollTo({top:0});$('#factory-root')?.focus({preventScroll:true});return;
 }
 if(a==='factory-record-back'){
   const origin=state.area==='factory'&&factoryRecordTrips.get(state);
   if(!origin)return;
   factoryRecordTrips.delete(state);
   const row=allOf('hazards').find(r=>r.id===origin.id);
   if(origin.epoch!==accountEpoch||!sameAccount(origin.user,data.user)||
      origin.department!==selectedDepartment()||sceneForRecord(row)!==origin.model){
     area('people','hazards');announce('原记录或查看范围已变化，已返回当前危害台账。');return;
   }
   state=origin.route;render();
   const trigger=$('#record-drawer[open] [data-a=record-scene]')||$('#shell-body [data-a=record-scene]');
   const sheet=trigger?.closest('#record-drawer[open] .document');
   if(sheet&&origin.inDrawer){
     // The document scrolls inside the dialog. The dialog itself does not.
     sheet.scrollTop=origin.scroll;
     const rect=trigger.getBoundingClientRect(),clip=sheet.getBoundingClientRect();
     if(rect.top<clip.top)sheet.scrollTop+=rect.top-clip.top;
     else if(rect.bottom>clip.bottom)sheet.scrollTop+=rect.bottom-clip.bottom;
   }else if(!sheet&&!origin.inDrawer){
     window.scrollTo({top:origin.scroll,behavior:'instant'});
     if(trigger){
       // A zoom or viewport change can make the old document offset hide this button.
       const rect=trigger.getBoundingClientRect(),bar=$('.deskbar,.mast')?.getBoundingClientRect(),
        pocket=$('.desk-shell .pocket')?.getBoundingClientRect();
       const overlaps=box=>box?.height&&box.width&&box.left<rect.right&&box.right>rect.left;
       const top=overlaps(bar)?Math.max(0,bar.bottom):0;
       const bottom=overlaps(pocket)?Math.min(window.innerHeight,pocket.top):window.innerHeight;
       if(rect.height&&bottom>top&&(rect.top<top||rect.bottom>bottom)){
         const center=top+Math.max(0,bottom-top-rect.height)/2;
         window.scrollBy({top:rect.top-center,behavior:'instant'});
       }
     }
   }
   // On phones the detail is a full-screen modal. Offer its visible way
   // out immediately after a round trip; desktop users keep the source link.
   const exit=origin.inDrawer&&navMedia?.matches&&sheet?.parentElement?.querySelector('.drawer-toolbar [data-a="drawer-close"]');
   (exit||trigger||$('#view-title'))?.focus({preventScroll:true});
   return;
 }
 if(a==='department'){
   const selected=b.dataset.value||'';
   if(selected===state.department){
     // Dismissing the current scope must not reset the active view or its filters.
     const scopePopover=b.closest('#scope-pop');
     if(scopePopover?.matches(':popover-open'))scopePopover.hidePopover();
     $('.scope-open')?.focus({preventScroll:true});
     return;
   }
   // Widen the workbench list without switching an already displayed task.
   // home() still accepts the ID only if it belongs to the recomputed visible queue.
   const keptTask=!selected&&state.department&&b.closest('#scope-pop')&&sessionPhase==='workspace'&&
     !restrictedScope()&&state.area==='home'&&state.board==='tasks'&&!state.record&&!state.trail.length&&
     !caseActive&&!$('dialog[open]')&&queueRow(state.select)?.matches('#workbench-list [aria-pressed=true]')?state.select:0;
   const positionScopeChange=state.area==='people'&&state.module==='positions'&&!state.record&&!state.trail.length&&
     !caseActive&&!restrictedScope()&&Boolean(b.closest('#scope-pop'));
   // Preserve only a deliberate overview reading mode for this scope re-render.
   // A refresh, route entry, or another tab never receives this render option.
   const factoryTextAfterScope=b.closest('#scope-pop')&&selected!==state.department&&
     !waiting&&sessionPhase==='workspace'&&state.area==='factory'&&!state.indoor&&!state.record&&!state.trail.length&&
     !data.user.department&&$('#factory-root[data-manual-overview-text]')!==null;
   // Relaxing a view filter does not select a different workshop. A
   // scope-selected workshop may not yet be the explicit model bookmark.
   if(!selected&&state.department&&state.area==='factory'&&!data.user.department&&data.capabilities?.factory){
     const hall=$('#factory-root .fx-picker [data-hall][aria-pressed=true]'),code=hall?.dataset.hall;
     if(/^(?:A[123]|B[12])$/.test(code||'')&&code!==state.hallCode&&hall.querySelector('span')?.textContent===state.department){
       state.hallCode=code;
       state.hallView='robot';
     }
   }
   if(selected!==state.department){
     factoryRecordTrips.delete(state);factoryHazardLedgers.delete(state);factoryHomeTrips.delete(state);
   }
   bellCheckReturns.delete(state);
   state.department=selected;state.dueOn='';state.checkDay='';state.attentionViews=null;state.attentionSelection=null;state.statsDepartment=selected;state.statsSnapshot=null;
   state.select=keptTask;state.page=1;state.showAllTasks=false;state.queueTop=0;state.queueOwner='';
   delete state.ledgerChipUndo;if(state.ledgerFilter)state.ledgerFilter={...state.ledgerFilter,department:selected};
   if(state.drill){
     state.drill={...state.drill,department:selected};
     refreshActiveDrill(data);
   }
   render({factoryTextAfterScope,positionScopeChange});$('.scope-open')?.focus({preventScroll:true});announce('当前范围为'+(selected||'全部部门'));return;
 }
 if(a==='sort'){
   const column=Number(b.dataset.column);
   const desc=state.sort?.key===state.module&&state.sort.column===column&&state.sort.direction==='asc';
   changeLedgerOrder(column,desc?'desc':'asc');
   $('#ledger-results [data-column="'+column+'"]')?.focus({preventScroll:true});return;
 }
 if(a==='due-day'||a==='all-dates'){
   bellCheckReturns.delete(state);
   const day=a==='due-day'?b.dataset.date:'';
   state.board='soon';state.dueOn=day===state.dueOn?'':day;
   render();
   const target=$('.ar-day select')||(day&&$('.day-mark[data-date="'+day+'"]'))||$('.date-open');
   target?.focus({preventScroll:true});
   announce((state.dueOn||'逾期和未来 '+reminderDays()+' 天')+'应检 '+app.querySelectorAll('.attention-row').length+' 人');return;
 }
 if(a==='view-layout'){
   window.OHInbox.setReading(!window.OHInbox.reading());render();$('[data-a=view-layout]')?.focus({preventScroll:true});return;
 }
 if(a==='board'){
   if(state.board===b.dataset.board&&window.OHInbox?.work)return;
   const origin=window.OHInbox?.marker();
   if(state.board==='soon')state.checkDay=state.dueOn;
   if(state.area==='home'&&b.dataset.board==='soon')resumeCheckAfterBell();
   state.board=b.dataset.board;
   state.dueOn=state.board==='soon'?state.checkDay||'':'';
   render();
   const current=$('[data-board="'+state.board+'"]');
   current?.focus({preventScroll:true});window.OHInbox?.slide(origin,current);
   announce($('.daily-lead')?.textContent||b.textContent?.trim()||'清单已切换');return;
 }
 if(a==='queue-step'){
   const direction=b.getAttribute('aria-label');
   if(!selectTask(Number(b.dataset.id),shownTaskQueueDay(b)))return;
   queueRow(state.select)?.scrollIntoView({block:'nearest'});
   const next=$('.queue-arrows [aria-label="'+direction+'"]:enabled');
   // At a reading boundary, repeated Enter must not activate the opposite arrow.
   const heading=!next&&e.detail===0&&b.closest('#workbench-task-preview')&&$('#workbench-preview-title');
   if(heading&&heading.getClientRects().length)moveQueueFocus(heading);
   else (next||$('.queue-arrows button:enabled'))?.focus({preventScroll:true});
   return;
 }
 if(a==='drawer-step'){await stepDrawer(Number(b.dataset.delta),e.detail===0);return;}
 if(a==='drawer-close'){closeDrawer();return;}
 if(a==='overview'){openOverview(b.dataset.dimension,b.dataset.value);return;}
 if(a==='course-a2'||a==='course-a2-text'){
   if(waiting||sessionPhase!=='workspace'||$('dialog[open]')){announce('请完成当前操作后再打开工位巡查。');return;}
   if(b.isConnected&&b.closest('#shell-body .a2-entry-pair'))area('factory',a);
   return;
 }
 if(a==='section'&&window.OHSections){
   const department=selectedDepartment();
   if(factoryHome){
     const returnAllowed=factoryHomeTrips.get(state)===factoryHome&&state.area==='factory'&&
       factoryHome.epoch===accountEpoch&&sameAccount(factoryHome.user,data.user)&&
       factoryHome.department===department&&data.capabilities?.factory===true;
     if(!returnAllowed){area('home');return;}
     factoryHomeTrips.delete(state);
   }
   if(scheduleHome){
     const returnAllowed=factoryHomeTrips.get(state)===scheduleHome&&state.area==='schedule'&&!state.record&&!state.trail.length&&
       scheduleHome.epoch===accountEpoch&&sameAccount(scheduleHome.user,data.user)&&scheduleHome.department===department;
     if(!returnAllowed){area('home');return;}
     factoryHomeTrips.delete(state);
   }
   const {target,restore,top}=window.OHSections.destination(b.dataset.section,factoryHome||scheduleHome?'home':b.dataset.revisit,department);
   // A saved factory page does not own the return path from a new Home visit.
   if(target==='factory'&&state.area==='home'&&data.capabilities?.factory){area('factory');return;}
   if(target==='measurements'&&!measurementEntry())return;
   if(restore){
     const scheduleOrigin=target==='schedule'?scheduleHomeOrigin():null;
     // Reopening the active ledger keeps only undo already owned by this exact view.
     const sameLedger=(state.ledgerUndo||state.ledgerChipUndo)&&target===state.module&&restore.module===target&&restore.area===state.area&&
       state.department===department&&!state.record&&!state.trail.length&&!state.drill&&!state.statsOrigin&&
       !factoryHazardLedgers.has(state)&&restore.search===state.search&&
       restore.ledgerFilter===state.ledgerFilter&&restore.sort===state.sort&&
       b.matches('#desk-rail [data-revisit][aria-current="page"]')&&$('.ledger[data-table="'+target+'"]');
     const undo=entry=>sameLedger&&entry?.module===target&&entry.department===department&&entry.drill===state.drill?entry:undefined;
     const ledgerUndo=undo(state.ledgerUndo),ledgerChipUndo=undo(state.ledgerChipUndo);
     resetWorkspaceNavigation();statusMsg='';
     state={...stub,...restore,department,trail:[],ledgerUndo,ledgerChipUndo};
     if(scheduleOrigin)factoryHomeTrips.set(state,scheduleOrigin);
     render();
     window.scrollTo({top:top||0});
     if((target==='hazards'||target==='actions')&&top>0&&e.isTrusted&&e.detail===0&&
        b.matches('#desk-rail [data-revisit="'+target+'"]')&&matchMedia('(min-width: 961px)').matches){
       // Keep the restored read position when the ledger heading is entirely above it.
       const heading=$('#view-title'),query=$('.ledger[data-table="'+target+'"] .table-tools #ledger-q');
       if(heading&&heading.getBoundingClientRect().bottom<=0&&query){
         const r=query.getBoundingClientRect();
         if(r.width&&r.height&&document.elementFromPoint(r.x+r.width/2,r.y+r.height/2)===query){
           query.focus({preventScroll:true});
           if(document.activeElement===query)return;
         }
       }
     }
   }else if(target==='stats'){
     showStats();
     // showStats already focuses the report heading. Do not replace that
     // focused reading position with the generic workspace landmark.
     if(b.dataset.section)b.focus({preventScroll:true});
     return;
   }
   else if(target==='audit'&&isAdmin()){
     resetWorkspaceNavigation();statusMsg='';state={...stub,trail:[],department,area:'audit',module:'audit'};render();window.scrollTo({top:0});
   }
   else if(['employees','hazards'].includes(target))area('people',target);
   else if(['plans','exams'].includes(target))area('health',target);
   else area(target);
   if(target==='home'&&factoryHome?.entry&&canOpenCourseA2()){
     const entry=$('#shell-body .a2-entry-pair [data-a="'+factoryHome.entry+'"]');
     if(entry?.getClientRects().length){entry.focus({preventScroll:true});return;}
   }
   if(b.dataset.section)b.focus({preventScroll:true});
   else ($('#view-title')||$('#pw-heading')||$('#main'))?.focus({preventScroll:true});
   return;
 }
 if(a==='view-unnotified'){area('health','exams',{notice:'未登记告知'});return;}
 if(a==='work-plan'&&data.plans?.some(p=>p.id===Number(b.dataset.id))){
   const planId=Number(b.dataset.id),scope=selectedDepartment(),pane=b.closest('#attention-detail');
   const reader=pane?.closest('.ar-reader[data-view="soon"]');
   const employeeId=Number(reader?.querySelector('.attention-row[data-kind="employees"][aria-pressed="true"]')?.dataset.id);
   const control=b.closest('.ar-operate')?'.ar-operate':b.closest('.ar-basis')?'.ar-basis':'';
   const exact=state.area==='home'&&state.board==='soon'&&!state.record&&!state.trail.length&&
     b.isConnected&&reader&&control&&Number.isSafeInteger(employeeId)&&
     data.plans.some(p=>p.id===planId&&p.members?.some(m=>m.employee_id===employeeId&&!m.exam_id));
   const trail=exact?[{type:'workbench-plan-view',planId,employeeId,scope,control,user:data.user,epoch:accountEpoch,
     scroll:window.scrollY,paneTop:pane.scrollTop,route:{...captureShellRoute(),attentionViews:{...state.attentionViews,
       soon:{...state.attentionViews?.soon,board:'soon',id:employeeId}}}}]:[];
   state={...stub,trail,area:'health',module:'plans',department:scope,planId};
   statusMsg='';render();window.scrollTo({top:0});$('#pw-heading')?.focus({preventScroll:true});return;
 }
 if(a==='plan-person'&&isAdmin()&&emp(Number(b.dataset.id))){
   const employeeId=Number(b.dataset.id),prior=state.trail[0],scope=selectedDepartment();
   // Only the workbench's examination list opened this document. Other entry
   // routes still open an independent plan and never inherit this return path.
   const fromCheck=state.area==='home'&&state.board==='soon'&&state.record?.kind==='employees'&&state.record.id===employeeId&&
     state.trail.length===1&&prior?.workbenchCheck&&prior.id===employeeId&&b.isConnected&&b.closest('.person-plans');
   const trail=fromCheck?[{type:'workbench-plan-draft',route:state,employeeId,anchor:recordAnchor('employees',employeeId,b),
     user:data.user,epoch:accountEpoch,scope}]:[];
   state={...stub,trail,area:'health',module:'plans',department:scope,planEmployee:employeeId};
   statusMsg='';render();window.scrollTo({top:0});return;
 }
 if(a==='arrange'&&isAdmin()){
   resetWorkspaceNavigation();statusMsg='';
   const department=selectedDepartment();
   state={...stub,trail:[],area:'health',module:'plans',department,
    initialArrange:{department:b.dataset.department||department||'',job:b.dataset.job||'',day:b.dataset.arrangeDay||''}};
   render();window.scrollTo({top:0});($('#pa-department')||$('#pw-heading'))?.focus({preventScroll:true});return;
 }
 if(a==='area'){
   // The current directory page is not a request to rebuild a ready scene.
   if(b.dataset.area==='factory'&&state.area==='factory'&&data.capabilities?.factory===true&&
      (!data.user.department||state.department===data.user.department)&&
      !state.record&&!caseActive&&!planUI&&!intakeUI&&!hazardUI&&!$('dialog[open]')&&
      !factoryRecordTrips.has(state)&&b.matches('#desk-rail .rail-item[data-revisit="factory"][aria-current="page"]')){
     const ready=$('#factory-root .fx-stage:not([data-error]):not([aria-busy]) canvas')?.dataset.ready;
     if(/^(outside|A[123]|B[12])$/.test(ready||''))return;
   }
   const checks=b.matches('.ar-empty button.ar-schedule-fallback[data-area="schedule"]');
   const day=b.dataset.date||'';
   if(checks&&(state.area!=='home'||state.board!=='soon'||state.record||(state.dueOn||'')!==day))return;
   area(b.dataset.area,undefined,checks?{kind:'exam',day}:day?{day}:undefined);
 }
 if(a==='nav-target'){openWorkspaceShortcut(b.dataset.navKey,b.dataset.navChoice);return;}
 if(a==='audit'&&isAdmin()){resetWorkspaceNavigation();statusMsg='';state={...stub,trail:[],department:selectedDepartment(),area:'audit',module:'audit'};render();($('#view-title')||$('#pw-heading'))?.focus({preventScroll:true});}
 if(a==='stats'||a==='return-stats'){showStats(a==='return-stats'?state.statsSnapshot:null,a==='return-stats'?state.statsOrigin:null);}
 if(a==='clear-drill'){
   if(!state.drill)return;
   // Only remove the statistics cohort. Keep the department, hand-entered
   // conditions and report origin; returning should rebuild today's snapshot.
   delete state.ledgerChipUndo;delete state.ledgerUndo;
   state.drill=null;state.statsSnapshot=null;state.page=1;
   render();$('#ledger-q')?.focus();announce('已清除统计筛选，保留部门、表内筛选和排序。');return;
 }
 if(a==='employee-readback'){await readSavedEmployee(b,Number(b.dataset.id));return;}
 if(a==='intake'){openIntake(b.dataset.mode,{id:Number(b.dataset.id)||undefined,employeeId:Number(b.dataset.employee)||undefined,trigger:b});}
 if(a==='edit-hazard'&&isAdmin()&&!hazardUI){
  if(typeof window.OHHazardEditor?.mountHazardEditor!=='function'){
   const message='危害编辑组件未加载。请刷新浏览器页面后再试。';
   const hero=b.closest('#record-drawer[open] .hero');
   if(hero){
    window.OHDesk?.dismissFeedback?.('hazard-editor');
    // A top-layer drawer must own its own readable status.
    let note=hero.nextElementSibling;
    if(!note?.hasAttribute('data-hazard-editor-notice')){
     note=document.createElement('p');note.className='notice';note.setAttribute('role','status');
     note.setAttribute('data-hazard-editor-notice','');hero.after(note);
    }
    if(note.textContent!==message)note.textContent=message;
   }else if(window.OHDesk?.feedback)window.OHDesk.feedback(message,'hazard-editor',true);
   else announce(message);
   return;
  }
  const record=b.dataset.id?allOf('hazards').find(x=>x.id===Number(b.dataset.id)):undefined;
  if(b.dataset.id&&!record){announce('原危害档案暂不可用，请刷新后核对。');return;}
  const creationOrigin=record?null:{route:state,department:state.department,search:state.search,filter:state.ledgerFilter};
  try{hazardUI=window.OHHazardEditor.mountHazardEditor({record,session:data,getSession:()=>data,
   request:async(...args)=>{try{return await request(...args);}catch(e){if(e.status===401&&!e.sessionChanged)login('登录已过期，请重新登录。');throw e;}},
   opener:b,hazards:allOf('hazards'),employees:allOf('employees'),
   positionChoices:!data.user.enterprise&&Object.hasOwn(data,'registered_positions')?positionOptions(data):null,projectPositionChoices:positionOptions,
   onClose:()=>{hazardUI=null;},
   onSaved:receipt=>refreshKnownWrite('危害档案 #'+receipt.id+(receipt.replayed?' 已核对，没有重复新增。':' 已保存。'),
     record?'[data-a=edit-hazard][data-id="'+receipt.id+'"]':'[data-a=edit-hazard]:not([data-id])',{hazardId:record?.id||0,savedHazardId:receipt.id,
       readMessage:()=>{
         const origin=creationOrigin;
         if(!origin||state!==origin.route||state.area!=='people'||state.module!=='hazards'||state.record||state.drill||
            state.department!==origin.department||state.search!==origin.search||state.ledgerFilter!==origin.filter||!isAdmin()||
            !allOf('hazards').some(row=>row.id===receipt.id)||ledgerRows('hazards').some(row=>row.id===receipt.id))return '';
         return '危害档案 #'+receipt.id+(receipt.replayed?' 已核对，没有重复新增。':' 已保存。')+
           '当前清单未包含这份档案，可调整部门或筛选后查看。';
       }})
  });}catch(e){announce(e.message);}
 }
 if(a==='roster'&&isAdmin()&&data.capabilities?.rosterImport){
  const dialog=$('#roster-work');
  const checkPositions=data.capabilities?.positionConfirmation===true;
  const source={route:state,department:state.department,search:state.search,filter:state.ledgerFilter,
    sort:state.sort,size:ledgerView('employees').size};
  openRoster({dialog,request,trigger:b,checkPositions,positions:checkPositions?positionOptions(data):undefined,sessionExpired:()=>login('登录已过期，请重新登录。'),afterCommit:(total,ids)=>{
   const message='已导入 '+total+' 份员工档案。';
   const readMessage=()=>{
     if(state!==source.route||state.area!=='people'||state.module!=='employees'||state.record||state.drill||!isAdmin()||
        state.department!==source.department||state.search!==source.search||state.ledgerFilter!==source.filter||!Array.isArray(ids))return '';
     const freshIds=new Set(allOf('employees').map(row=>row.id));
     if(ids.length!==total||ids.some(id=>!freshIds.has(id)))return '';
     const rows=ledgerRows('employees'),matching=new Map(rows.map((row,index)=>[row.id,index]));
     const hidden=ids.filter(id=>!matching.has(id)).length;
     if(hidden)return '已导入 '+total+' 份员工档案，其中 '+hidden+' 份不在当前筛选范围。';
     const {size}=ledgerView('employees');
     if(source.sort!==state.sort||source.size!==size||!ids.length)return '';
     const pageFor=id=>1+Math.floor(matching.get(id)/size);
     const page=pageFor(ids[0]),current=Math.max(1,Math.min(state.page,Math.ceil(rows.length/size)));
     return page!==current&&ids.every(id=>pageFor(id)===page)?
       '已导入 '+total+' 份员工档案，按当前排序在第 '+page+' 页。':'';
   };
   dialog.addEventListener('close',()=>refreshKnownWrite(message,'[data-a=roster]',{readMessage,rosterReceipt:true}),{once:true});
  }});
 }
 if(a==='view-received'&&state.module==='exams'){
   const select=$('[data-ledger-filter="notice"]');
   if(!select?.querySelector('option[value="已登记签收"]:enabled'))return;
   select.value='已登记签收';select.dispatchEvent(new Event('change',{bubbles:true}));select.focus();return;
 }
 if(a==='clear-action-deadline'&&state.module==='actions'&&state.ledgerFilter?.status==='closed'){
   const select=$('[data-ledger-filter="deadline"]');
   if(!select?.value||select.value!==state.ledgerFilter.deadline)return;
   select.value='';select.dispatchEvent(new Event('change',{bubbles:true}));select.focus();return;
 }
 if(a==='remove-ledger-filter'){
   const key=b.dataset.filterKey;
   if(!state.ledgerFilter?.[key]||!/^(job|status|check|level|entity|actor|month|outcome|notice|owner|deadline)$/.test(key))return;
   const select=$('select[data-ledger-filter="'+key+'"]');
   if(!select||select.disabled)return;
   const lab=select.getAttribute('aria-label')||'筛选';
   const {module,department,ledgerFilter,drill}=state;
   state.ledgerChipUndo={module,department,drill,key,value:ledgerFilter[key]};
   const next={...ledgerFilter};delete next[key];state.ledgerFilter=next;clearLedgerReturnNotice();state.page=1;
   select.value='';
   $('#ledger-results').outerHTML=tableResult(module);
   const chips=$('#ledger-active-filters');if(chips)chips.outerHTML=ledgerFilters(module,{onlyActive:true});
   select.focus({preventScroll:true});
   // The ledger toolbar uses the document scroller; fixed navigation can hide the returned focus.
   const rect=select.getBoundingClientRect(),bar=$('.deskbar')?.getBoundingClientRect(),
    pocket=$('.desk-shell .pocket')?.getBoundingClientRect();
   const overlaps=box=>box?.height&&box.width&&box.left<rect.right&&box.right>rect.left;
   const top=overlaps(bar)?Math.max(0,bar.bottom):0;
   const bottom=overlaps(pocket)?Math.min(window.innerHeight,pocket.top):window.innerHeight;
   if(rect.height&&bottom-top>=rect.height&&(rect.top<top||rect.bottom>bottom)){
     const gap=Math.min(6,bottom-top-rect.height);
     window.scrollBy({top:rect.top<top?rect.top-top-gap:rect.bottom-bottom+gap,behavior:'instant'});
   }
   announce('已移除'+lab+'筛选');
   return;
 }
 if(a==='restore-ledger-chip'){
   const undo=state.ledgerChipUndo;
   if(!undo||undo.module!==state.module||undo.department!==state.department||undo.drill!==state.drill||
      state.ledgerFilter?.[undo.key]||!/^(job|status|check|level|entity|actor|month|outcome|notice|owner|deadline)$/.test(undo.key))return;
   const select=$('select[data-ledger-filter="'+undo.key+'"]');
   if(!select||select.disabled)return;
   delete state.ledgerChipUndo;
   if([...select.options].some(o=>o.value===undo.value)){
     select.value=undo.value;
     select.dispatchEvent(new Event('change',{bubbles:true}));
     select.focus({preventScroll:true});
   }else{
     // A cross-refresh option can disappear; rebuild with the prior value as an explicit missing option.
     state.ledgerFilter={...state.ledgerFilter,[undo.key]:undo.value};state.page=1;render();
     $('select[data-ledger-filter="'+undo.key+'"]')?.focus({preventScroll:true});
   }
   announce('已恢复这项筛选');return;
 }
 if(a==='clear-ledger'){
   const {module,department,search,page,sort,ledgerFilter,drill}=state;
   const previous=state.ledgerUndo;
   if(previous?.module===module&&previous.department===department&&previous.drill===drill&&
      !search&&!sort&&page===1&&!Object.entries(ledgerFilter||{}).some(([key,value])=>key!=='department'&&value)){
     // A repeated clear did not change the list; retain the previous undo.
     announce('当前没有新的筛选条件，仍可恢复上次条件。');return;
   }
   state.ledgerUndo={module,department,search,page,sort,ledgerFilter,drill};
   delete state.ledgerChipUndo;
   state.sort=null;state.ledgerFilter=state.department?{department:state.department}:null;state.search='';state.page=1;
   render();$('#ledger-q')?.focus({preventScroll:true});announce('已清除筛选，可以恢复上次条件。');return;
 }
 if(a==='restore-ledger'){
   const undo=state.ledgerUndo;
   if(!undo||state.module!==undo.module||state.department!==undo.department||state.drill!==undo.drill)return;
   const hiddenSort=undo.sort?.key===state.module&&!ledgerView(state.module).columns.includes(undo.sort.column);
   Object.assign(state,undo,{sort:hiddenSort?null:undo.sort,ledgerUndo:null});
   render();$('#ledger-q')?.focus({preventScroll:true});
   const actualPage=$('#ledger-results table')?state.page:null;
   const pageChanged=actualPage!==null&&actualPage!==undo.page;
   const pageNote=pageChanged?'；原第 '+undo.page+' 页已无匹配记录，已显示第 '+actualPage+' 页':actualPage===null?'':'和页码';
   const message='已恢复筛选'+pageNote+(hiddenSort?'；原排序列已隐藏，使用默认排序。':'。');
   const notice=(hiddenSort||pageChanged)&&$('#catalog-notice');
   if(notice&&!notice.textContent){
     notice.setAttribute(pageChanged?'data-ledger-return':'data-column-sort-reset','');notice.textContent=message;
   }else announce(message);
   return;
 }
 if(a==='ledger-all-columns'&&window.OHCatalog){
   window.OHCatalog.update(state.module,headers[state.module].length,{reset:true});
   for(const box of app.querySelectorAll('[data-ledger-column]'))box.checked=true;
   const order=$('.ledger-order');if(order)order.outerHTML=ledgerOrder(state.module);
   $('#ledger-results').outerHTML=tableResult(state.module);
   const old=$('#catalog-notice[data-column-sort-reset]');
   if(old){old.removeAttribute('data-column-sort-reset');old.textContent='';}
   announce('已显示全部列。');return;
 }
 if(a==='ledger-export'){await exportLedger(b);return;}
 if(a==='module'){
   if(!areas[state.area]?.items.includes(b.dataset.module))return;
   // The active subnav marks the current ledger. Use an explicit action to clear filters or return.
   if(b.dataset.module===state.module&&!state.record&&!caseActive&&!planUI&&
     !$('dialog[open]')&&b.matches('.subnav [aria-current="page"]'))return;
   if(b.dataset.module!==state.module){
     factoryHazardLedgers.delete(state);
     // Keep the outgoing state for Recent Visits; a different module is not a report return.
     state={...state,statsOrigin:null};delete state.ledgerUndo;delete state.ledgerChipUndo;
   }
   statusMsg='';state.module=b.dataset.module;state.page=1;state.search='';state.drill=null;state.statsSnapshot=null;
   state.ledgerFilter=state.department?{department:state.department}:null;
   render();($('#view-title')||$('#pw-heading'))?.focus({preventScroll:true});
 }
 if(a==='scope'){changeDeadline(b.dataset.scope);return;}
 if(a==='clear-queue'){state.queueOwner='';changeDeadline('all');return;}
 if(a==='toggle-queue'){
   const previousCount=!state.showAllTasks&&compactQueue()&&e.detail===0?queueView().visible.length:null;
   state.showAllTasks=!state.showAllTasks;render();
   // In a stacked queue the toggle moves below the new rows. Keep keyboard focus visible.
   const firstNew=previousCount!==null?queueRow(queueView().visible[previousCount]?.id):null;
   if(firstNew)moveQueueFocus(firstNew);
   else app.querySelector('[data-a=toggle-queue]')?.focus({preventScroll:true});
 }
 if(a==='quick-note'){
   const command=b.dataset.command;
   if(!isAdmin()||caseActive||!['notice','receipt'].includes(command))return;
   if(await showRecord('exams',Number(b.dataset.id),b)){
     const action=$('#case-root [data-cw-command="'+command+'"]');
     if(action)action.click();else announce('登记进度已变化，请核对最新记录。');
   }
   return;
 }
 if(a==='quick-case'){
   const command=b.dataset.command;
   if(!isAdmin()||caseActive||!['taskEdit','finish'].includes(command))return;
   if(await showRecord('actions',Number(b.dataset.id),b)){
     $('#case-root [data-cw-command="'+command+'"]')?.click();
   }
   return;
 }
 if(a==='preview'){
   const openDirect=window.OHDesk&&(compactQueue()||e.detail===2);
   const id=Number(b.dataset.id),day=shownTaskQueueDay(b);
   const selected=selectTask(id,day);
   if(openDirect&&(selected||!day))await showRecord('actions',id,queueRow(id));
   return;
 }
 if(a==='queue-preview-locate'&&state.area==='home'&&!caseActive&&compactQueue()){
  moveQueueFocus($('#workbench-preview-title'));return;
 }
 if(a==='queue-preview-back'&&state.area==='home'&&!caseActive&&compactQueue()){
  moveQueueFocus(queueRow(state.select)||$('#queue-heading'));return;
 }
 if(a==='record')showRecord(b.dataset.kind,Number(b.dataset.id),b);
 if(a==='back')stepBack();
 if(a==='previous'||a==='next'||a==='ledger-page'){
   state.page=a==='ledger-page'?Number(b.dataset.page):Math.max(1,state.page+(a==='next'?1:-1));
   const auditPage=state.module==='audit';
   // Focus alone announces the audit result. Other ledger updates use their
   // existing live count; there is no second announcement for this page turn.
   $('#ledger-results').outerHTML=tableResult(state.module,undefined,{auditPageFocus:auditPage});
   // Audit rows intentionally have no open action. Focus the new page's
   // summary at the reading position, not a pager below the visible rows.
   const start=(auditPage?$('#audit-page-summary'):$('#ledger-results tbody button[data-a="record"]'))||
     $('#ledger-results button[data-a="'+a+'"]:enabled');
   start?.focus({preventScroll:true});$('.ledger')?.scrollIntoView?.({block:'start'});
   if(!auditPage&&start?.closest('tbody')){
     const pocket=$('.desk-shell .pocket')?.getBoundingClientRect();
     if(pocket?.height){
       const rect=start.getBoundingClientRect(),top=$('.deskbar')?.getBoundingClientRect().bottom||0;
       const room=pocket.top-top-rect.height;
       if(rect.height&&room>=0&&rect.bottom>pocket.top&&rect.left<pocket.right&&rect.right>pocket.left)
         window.scrollBy({top:rect.bottom-pocket.top+Math.min(6,room),behavior:'instant'});
     }
   }
 }
 if(a==='begin-find')showFind(b);
 if(a==='close-find')$('#finder')?.close();
 if(a==='print'&&homeSnapshot){
  await printSummary(homeSnapshot,b);
 }
 if(a==='export-stats'&&homeSnapshot){
  await exportSummary(homeSnapshot,b);
 }
 if(a==='refresh'){await hydrate(false,b);}
 if(a==='logout'&&!waiting){
  waiting=true;const epoch=accountEpoch;
  try{
   const response=await api('logout',{});
   if(response.ok!==true)throw Error('未收到退出确认');
   const unconfirmed=window.OHFollowups?.hasUnconfirmedWrite?.();
   login(unconfirmed?'退出前有跟进保存结果尚未确认。重新登录后先核对跟进记录，不用重复登记。':'');
   publishSession('logout');
  }catch(e){if(epoch===accountEpoch)announce('未收到退出确认');}
  finally{if(epoch===accountEpoch)waiting=false;}
 }
});
app.addEventListener('beforetoggle',event=>{
 if(event.newState==='open'&&event.target===$('#alert-pop'))syncReminderDay();
},true);
app.addEventListener('change',e=>{
 if(!data)return;
 const field=e.target.dataset.ledgerFilter;
 if(e.target.dataset.ledgerColumn!==undefined&&window.OHCatalog){
   const column=Number(e.target.dataset.ledgerColumn),k=state.module,visible=e.target.checked;
   const resetsSort=!visible&&state.sort?.key===k&&state.sort.column===column;
   window.OHCatalog.update(k,headers[k].length,{column,visible});
   if(resetsSort)changeLedgerOrder(null,undefined,{report:false});
   else{
     const old=$('#catalog-notice[data-column-sort-reset]');
     if(old){old.removeAttribute('data-column-sort-reset');old.textContent='';}
     $('#ledger-results').outerHTML=tableResult(k);
   }
   const order=$('.ledger-order');if(order)order.outerHTML=ledgerOrder(k);
   const message=(visible?'已显示':'已隐藏')+headers[k][column]+'列';
   const notice=resetsSort&&$('#catalog-notice');
   if(notice){
     notice.removeAttribute('data-error');
     notice.setAttribute('data-column-sort-reset','');
     notice.textContent=message+'，排序已恢复为默认。';
   }else announce(message+(resetsSort?'，排序已恢复为默认。':'。'));
   return;
 }
 if(e.target.id==='ledger-size'&&window.OHCatalog){
   const k=state.module,offset=(state.page-1)*ledgerView(k).size;
   const {size}=window.OHCatalog.update(k,headers[k].length,{size:Number(e.target.value)});
   state.page=1+Math.floor(offset/size);
   $('#ledger-results').outerHTML=tableResult(k);
   const sizeControl=$('#ledger-size');
   sizeControl?.scrollIntoView?.({block:'nearest',inline:'nearest',behavior:'instant'});
   sizeControl?.focus({preventScroll:true});
   announce('每页显示 '+size+' 条记录。');return;
 }
 if(e.target.id==='ledger-order'){
   const [column,direction]=e.target.value.split(':');
   changeLedgerOrder(column===''?null:Number(column),direction);
   return;
 }
 if(e.target.id==='trend-period'){
   state.months=Number(e.target.value)===6?6:12;
   const view=$('.overview');
   if(view&&homeSnapshot){
     const noticeOpen=view.querySelector('.notice-events details')?.open;
     view.outerHTML=window.OHOverview.render(data,homeSnapshot,state.months,icon);
     if(noticeOpen) $('.overview .notice-events details')?.setAttribute('open','');
     $('#trend-period')?.focus({preventScroll:true});
   }
   return;
 }
 if(field){clearLedgerReturnNotice();if(field==='department'||state.ledgerChipUndo?.key===field)delete state.ledgerChipUndo;if(field==='department')state.department=e.target.value;state.ledgerFilter={...state.ledgerFilter,[field]:e.target.value};state.page=1;$('#ledger-results').outerHTML=tableResult(state.module);const chips=$('#ledger-active-filters');if(chips)chips.outerHTML=ledgerFilters(state.module,{onlyActive:true});if(field==='department')rememberCourseReload();announce('已应用筛选');return;}
 if(e.target.id!=='workbench-dept')return;
 state.department=e.target.value;state.select=0;state.showAllTasks=false;render();
 $('#workbench-dept')?.focus({preventScroll:true});announce('已更新部门范围、监护指标、图表和待办');
});
document.addEventListener('keydown',e=>{
 if(workspaceNavigationKeys(e))return;
 if(window.OHDesk)deskKeys(e);
 if(!e.defaultPrevented&&e.key==='Enter'&&e.target?.id==='find-q'&&$('#finder')?.open){
   if(e.isComposing||e.keyCode===229)return;
   e.preventDefault();
   if($('#finder')?.hasAttribute?.('data-finder-review'))return;
   const results=$('#find-hits')?.querySelectorAll('button.search-row:enabled');
   if(results?.length===1)results[0].click();
   else if(results?.length)results[0].focus();
   else if(e.target.value.trim())announce($('#find-hits .empty')?.textContent||'没有匹配记录。');
   return;
 }
 if(data&&!waiting&&!e.isComposing&&e.key.toLowerCase()==='k'&&(e.ctrlKey||e.metaKey)&&!e.altKey&&!e.shiftKey&&
    !$('dialog[open]')&&!e.target.closest?.('input,textarea,select,[contenteditable="true"]')){
   e.preventDefault();$('[data-a=begin-find]')?.click();
 }
});
document.addEventListener('compositionstart',e=>{if(e.target.id==='ledger-q'||e.target.matches?.(positionsQueryInput))ledgerCompositions.add(e.target);});
document.addEventListener('focusout',e=>ledgerCompositions.delete(e.target));
document.addEventListener('compositionend',e=>{ledgerCompositions.delete(e.target);if(e.target.id==='finder-q' || e.target.id==='ledger-q' || e.target.id==='find-q')e.target.dispatchEvent(new Event('input',{bubbles:true}));});
startClock();
hydrate(true);

/* The worklist shares the report's partitions and date, including the
   most-recent-exam rule. It never treats a missing source as an empty list. */
function workTabs(){
 const checks=homeSnapshot?.panels.checks, signatures=homeSnapshot?.panels.signatures;
 const n=(panel,bucket)=>panel?.rows.find(row=>row.bucket===bucket)?.count;
 const checksDue=(n(checks,'overdue')??0)+(n(checks,'soon')??0);
 const entries=window.OHInbox?.work?[
   ['tasks','处理异常',homeSnapshot?.late?.total],['soon','安排检查',checks?checksDue:null],['awaiting','跟进签收',n(signatures,'awaiting')]
 ]:[['tasks','处置待办',homeSnapshot?.late?.total],['overdue','检查逾期',n(checks,'overdue')],
   ['soon','近期应检',n(checks,'soon')],['awaiting','待签收',n(signatures,'awaiting')]];
 if(window.OHHarbor&&window.OHRoute)return window.OHHarbor.board({entries,data,state,snapshot:homeSnapshot,btn,icon});
 return '<div class="work-tabs" role="group" aria-label="工作清单">'+entries.map(([id,label,count])=>
   btn('board',label+'<b>'+h(count??'—')+'</b>','data-board="'+id+'" aria-pressed="'+(id===state.board)+'"','work-tab')).join('')+'</div>';
}
function dueText(task,today=tz()){
 const date=task.due_date;
 if(!date)return '未安排';
 const days=Math.round((Date.parse(date)-Date.parse(today))/86400000);
 return days<0?'逾期 '+(-days)+' 天':days===0?'今天':days===1?'明天':
   h(date.slice(0,4)===today.slice(0,4)?date.slice(5).replace('-',' / '):date);
}
function attentionList(){
 const letter=state.board==='awaiting', view=letter?'exams':'employees';
 const panel=homeSnapshot?.panels[letter?'signatures':'checks'];
 if(!panel)return '<p role="status" class="empty">数据暂不可用。'+btn('refresh','重读数据')+'</p>';
 const exams=[...allOf('exams')].sort(sortExam), latest=new Map();
 for(const exam of exams)if(!latest.has(exam.employee_id))latest.set(exam.employee_id,exam);
 const combined=window.OHInbox?.work&&state.board==='soon';
 const matches=(r,bucket)=>window.OHMonitoringLedger.hasRecord(homeSnapshot,view,bucket,r.id);
 const candidates=allOf(view).filter(r=>matches(r,state.board)||(combined&&matches(r,'overdue'))).map(r=>{
   const e=letter?r:latest.get(r.id),p=letter?emp(e.employee_id):r;
   const date=letter?notice(r.id)?.notified_on:e.next_due;
   return {e,p,date};
 }).sort((a,b)=>(a.date||'').localeCompare(b.date||''));
 const entries=candidates.filter(row=>state.board!=='soon'||!state.dueOn||row.date===state.dueOn);
 if(window.OHAttentionReader&&window.OHInbox?.work)return window.OHAttentionReader.render({
  entries,candidates,state,data,btn,icon,lab,h,letter,view,admin:isAdmin(),today:tz(),snapshot:homeSnapshot,table:!window.OHInbox.reading()
 });
 const hint=letter?'已登记告知，尚未登记签收':state.board==='soon'?'未来 '+reminderDays()+' 天内到期，含今天':'最近一次检查记录中的下次检查日期已过';
 const title=state.board==='soon'&&state.dueOn?
   '<span>'+h(state.dueOn)+' 应检 · '+entries.length+' 人</span>'+btn('all-dates','查看全部日期','','text-action'):hint;
 return '<section class="attention"><p>'+title+'</p>'+entries.map(({p,e,date})=>
   btn('record','<strong>'+h(p?.name||'—')+'</strong><span>'+h(p?.department)+'</span><span>'+h(p?.job)+'</span><span>'+h(lab(e.exam_type))+'</span><time class="'+(state.board==='overdue'?'late':'')+'">'+(letter?'告知于 ':'到期于 ')+h(date)+'</time>'+icon('next'),
   'data-kind="'+view+'" data-id="'+(letter?e.id:p.id)+'"','attention-row')).join('')+
   (entries.length?'':'<p class="empty">当前部门没有符合条件的记录。</p>')+'</section>';
}
function queueArrows(id,list=queueView().visible){
 const i=list.findIndex(r=>r.id===id);
 return '<div class="queue-arrows">'+[-1,1].map(delta=>btn('queue-step',icon(delta===1?'next':'back'),
   'aria-label="'+(delta===1?'下一项':'上一项')+'" '+(list[i+delta]?'data-id="'+list[i+delta].id+'"':'disabled'),'plain')).join('')+'</div>';
}
function selectTask(id,day){
 const view=queueView(day),item=view.visible.find(row=>row.id===id);
 if(!item)return false;
 if(state.select===id&&$('.task-reader')&&!compactQueue()){
  queueRow(id)?.focus({preventScroll:true});return true;
 }
 state.select=id;
 const grid=$('#shell-body>.review-grid');
 if(!grid?.querySelectorAll||compactQueue())render({compactDay:day});
 else {
  grid.querySelectorAll('.task-row').forEach(row=>row.setAttribute('aria-pressed',String(Number(row.dataset.id)===id)));
  $('.preview').outerHTML=preview(item,view.today,view.visible);
 }
 queueRow(id)?.focus({preventScroll:true});announce('已选择'+item.title);
 return true;
}
function drawerSequence(kind,id,anchor){
 if(anchor.finder!=null||anchor.pw||state.record&&state.record.kind!==kind||state.trail.length>1)return [];
 if(kind===state.module&&['employees','exams','hazards','actions'].includes(kind))return ledgerRows(kind);
 if(state.area==='home'&&kind==='actions'&&state.board==='tasks')return queueView(compactTripDay(anchor)).visible;
 return [];
}
function closeDrawer(){
 if(caseActive)$('#case-root [data-cw-command="origin"]')?.click();
 else if(state.record)stepBack();
}
function prepareDrawer(kind,id,anchor){
 const drawer=document.createElement('dialog'),list=drawerSequence(kind,id,anchor);
 const previous=$('#record-drawer');
 if(previous?.open){previous.close();previous.id='prior-drawer';}
 const index=list.findIndex(row=>row.id===id);
 drawer.id='record-drawer';drawer.setAttribute('aria-label',labels[kind]+'详情');
 drawer.dataset.kind=kind;drawer.dataset.id=id;
 const arrows=index>=0?'<span>'+ (index+1)+' / '+list.length+'</span>'+[-1,1].map(delta=>btn('drawer-step',
   icon(delta===1?'next':'back'),'aria-label="'+(delta===1?'下一条':'上一条')+'" data-delta="'+delta+'"'+(list[index+delta]?'':' disabled'),'plain')).join(''):'';
 const hazardLedger=kind==='hazards'&&state.module==='hazards'&&anchor?.action==='record'&&anchor.finder===null;
 const dismissal=anchor?.factoryTask?'返回车间待办':hazardLedger?'返回台账':'关闭详情';
 const dismissIcon=hazardLedger?icon('back'):window.OHDesk.symbol('close');
 const readCue=!pilotMode&&(kind==='employees'?'employee':kind==='hazards'?'hazard':kind==='actions'&&anchor?.actionLedger?'action':'');
 drawer.innerHTML='<div class="drawer-toolbar"><strong>'+labels[kind]+'</strong>'+arrows+
   btn('drawer-close',dismissIcon+'<span class="drawer-dismiss-label" aria-hidden="true">'+dismissal+'</span>',
     'aria-label="'+dismissal+'" title="'+dismissal+' (Esc)"','plain drawer-dismiss')+'</div>'+(readCue?
      '<p class="notice" data-'+readCue+'-read-refresh role="status" hidden></p>':'');
 drawer.oncancel=event=>{
   // A file picker can emit a bubbling cancel without closing this drawer.
   if(event.target!==drawer)return;
   event.preventDefault();closeDrawer();
 };
 const onBackdrop=event=>event.target===drawer&&event.clientX<drawer.getBoundingClientRect().left;
 let backdropPress=null;
 const moved=(event,press)=>Math.hypot(event.clientX-press.x,event.clientY-press.y)>8;
 drawer.onpointerdown=event=>{
   backdropPress=event.isPrimary&&event.button===0&&onBackdrop(event)?
     {id:event.pointerId,x:event.clientX,y:event.clientY}:null;
 };
 drawer.onpointermove=event=>{
   if(backdropPress&&backdropPress.id===event.pointerId&&moved(event,backdropPress))backdropPress=null;
 };
 drawer.onpointercancel=()=>{backdropPress=null;};
 drawer.onclick=event=>{
   const press=backdropPress;backdropPress=null;
   // Dismiss on activation, not on touch-down or the release of a drag.
   if(press&&event.detail>0&&event.button===0&&onBackdrop(event)&&!moved(event,press)&&
      (event.pointerId===undefined||event.pointerId===press.id))closeDrawer();
 };
 $('#main').append(drawer);
 const trigger=$('#ledger-results [data-kind="'+kind+'"][data-id="'+id+'"]');
 trigger?.closest('tr')?.setAttribute('data-open','');
 return drawer;
}
async function stepDrawer(delta,keyboard=false){
 const box=$('#record-drawer');if(!box?.open||box.querySelector('#case-root[data-related-case]'))return;
 const kind=box.dataset.kind,id=Number(box.dataset.id);
 const anchor=caseActive?caseExitAnchor:state.trail.at(-1);
 const list=drawerSequence(kind,id,anchor),index=list.findIndex(row=>row.id===id);
 const next=list[index+delta];
 if(index<0||!next)return;
 const measurementLeave=hazardMeasurements.confirmLeave();
 if(measurementLeave&&!await measurementLeave)return;
 if(caseActive){
  const active=caseUI;
  if(!await active.canLeave()||caseUI!==active)return;
 }
 if(state.module===kind)state.page=1+Math.floor((index+delta)/ledgerView(kind).size);
 else state.select=next.id;
 const to={...anchor,id:next.id,queue:null},day=compactTripDay(anchor);
 if(caseActive){
   render({compactDay:day});
   const button=day?queueRow(next.id):
     state.area==='home'?$('.preview [data-a="record"][data-kind="actions"]'):$('#ledger-results [data-id="'+next.id+'"]');
   if(state.area==='home')to.queue=queueOrigin(button);
   if(!await openCase(kind,next.id,to,{source:button}))return;
 }else{
   state.trail=[to];state.record={kind,id:next.id};render();
 }
 const current=$('#record-drawer[open]');
 if(current?.dataset.kind!==kind||Number(current.dataset.id)!==next.id)return;
 // After keyboard paging, start reading inside the new scrollable document.
 // The toolbar remains the point of control for pointer paging.
 const heading=keyboard&&current.querySelector('.document #view-title,#case-root [data-cw-heading]');
 (heading||current.querySelector('[data-delta="'+delta+'"]:enabled'))?.focus({preventScroll:true});
}
function keepEmployeeDrawerOnHeldEscape(drawer){
 const controller=new AbortController(),stop=()=>controller.abort(),{signal}=controller;
 document.addEventListener('keyup',e=>{if(e.key==='Escape')stop();},{capture:true,signal});
 window.addEventListener('blur',stop,{once:true,signal});
 drawer.addEventListener('close',stop,{once:true,signal});
 drawer.addEventListener('keydown',event=>{
   if(event.key!=='Escape'||event.target.closest?.('dialog[open]')!==drawer)return;
   if(!event.repeat){stop();return;}
   if(!event.isComposing&&event.keyCode!==229&&!event.altKey&&!event.ctrlKey&&!event.metaKey&&!event.shiftKey)
     event.preventDefault();
 },{capture:true,signal});
}
function deskKeys(e){
 if(!data||e.defaultPrevented||e.isComposing||e.metaKey||e.ctrlKey||e.altKey||e.target.closest?.('input,textarea,select,[contenteditable=true]'))return;
 const drawer=$('#record-drawer[open]');
 if(drawer&&!$('dialog[open] dialog[open]')&&!drawer.querySelector('[data-cw-editor]')){
   // A separate native edit dialog can sit above this drawer. Only the
   // dialog that actually received the key can navigate its records.
   if(e.target.closest?.('dialog[open]')!==drawer||drawer.querySelector('#case-root[data-related-case]'))return;
   if(['ArrowLeft','ArrowRight'].includes(e.key)){
    e.preventDefault();drawer.querySelector('[data-delta="'+(e.key==='ArrowRight'?1:-1)+'"]:enabled')?.click();
   }
   return;
 }
 if($('dialog[open]')||e.target.closest?.('.desk-pop,.desk-rail,.deskbar'))return;
 if(state.record&&e.key==='Escape'){
  e.preventDefault();
  if(!e.repeat){
    const prior=state,source=prior.trail.at(-1);
    const employee=!pilotMode&&!planUI&&!caseActive&&!e.shiftKey&&e.keyCode!==229&&
      prior.area==='people'&&prior.module==='employees'&&prior.record.kind==='hazards'&&
      source?.command==='employee-hazard'&&source.finder===null&&source.kind==='hazards'&&
      source.id===prior.record.id&&source.record?.kind==='employees'?source.record.id:0;
    stepBack();
    // A repeat of this Escape must not dismiss the employee drawer it just brought back.
    const restored=employee&&state===prior&&state.record?.kind==='employees'&&state.record.id===employee?
      $('#record-drawer[open][data-kind="employees"][data-id="'+employee+'"]'):null;
    if(restored)keepEmployeeDrawerOnHeldEscape(restored);
  }
  return;
 }
 if(e.target.closest?.('#workbench-task-preview')&&e.key==='Escape'){e.preventDefault();moveQueueFocus(queueRow(state.select));return;}
 const task=e.target.closest?.('.task-row');if(!task)return;
 const day=shownTaskQueueDay(task),rows=queueView(day).visible,i=rows.findIndex(t=>t.id===Number(task.dataset.id));
 if(e.key==='ArrowRight'&&!compactQueue()&&i>=0){
  e.preventDefault();if(selectTask(rows[i].id,day))moveQueueFocus($('#workbench-preview-title'));return;
 }
 if(e.key==='Enter'){
  e.preventDefault();if(i>=0){const id=rows[i].id;if(selectTask(id,day))showRecord('actions',id,queueRow(id));}
 }else if(e.key==='ArrowDown'||e.key==='ArrowUp'){
  e.preventDefault();const row=rows[i+(e.key==='ArrowDown'?1:-1)];if(row){selectTask(row.id,day);queueRow(row.id)?.scrollIntoView({block:'nearest'});}
 }
}
