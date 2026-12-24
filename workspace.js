/* Workspace chrome. Only layout preferences are persisted. All menu contents,
   counts, record names and department choices are scoped to this session. */
(()=>{
'use strict';
const root=document.documentElement;
const $=q=>document.querySelector(q);
const mobile=matchMedia('(max-width: 760px)');
const pref='oh.layout.2';
const tablet=matchMedia('(min-width:761px) and (max-width:960px)');
const shortSearch=matchMedia('(max-width:1060px)');
const wide=matchMedia('(min-width:1400px)');
const fullDirectory=matchMedia('(min-width:1200px)');
// Start with the complete directory on a roomy desktop, but a resize must
// not override an explicit user choice. Tablet still owns its compact mode.
let width=wide.matches?236:224,customWidth=false,fold=null,compact=true;
wide.addEventListener('change',()=>{if(!customWidth){width=wide.matches?236:224;layout();}});
const isFolded=()=>tablet.matches?compact:(fold??!fullDirectory.matches);
let lastLocation='',navScroll=0;
function searchLabel(){
 const launcher=$('.search-open');
 const label=launcher?.querySelector('span');
 if(!label)return;
 const compact=shortSearch.matches;
 label.textContent=compact?'跨台账搜索':'搜索员工、检查或任务';
 launcher.setAttribute('aria-label',compact?label.textContent:'全局查找');
}
shortSearch.addEventListener('change',searchLabel);
const groups=new Set();
try{
 const saved=JSON.parse(localStorage.getItem(pref)||'{}');
 if(saved.width>=196&&saved.width<=330&&(saved.width!==254||saved.customWidth)){width=saved.width;customWidth=true;}
 // Restore explicit choices, including compact; null keeps the adaptive default.
 if(typeof saved.fold==='boolean')fold=saved.fold;
 for(const id of saved.groups||[])groups.add(id);
}catch{}
function save(){
 try{localStorage.setItem(pref,JSON.stringify({width:customWidth?width:null,customWidth,fold,groups:[...groups]}));}catch{}
}
function layout(){
 const fold=isFolded();
 root.style.setProperty('--panel-width',width+'px');
 root.toggleAttribute('data-fold',fold);
 for(const panel of document.querySelectorAll('#desk-rail .rail-fold')){
  panel.inert=(!fold||mobile.matches||root.hasAttribute('data-peek'))&&groups.has(panel.id.slice(5));
 }
 const separator=$('#rail-grip');
 if(separator)separator.setAttribute('aria-valuenow',width);
 const trigger=$('[data-layout="fold"]');
 if(trigger){
  trigger.setAttribute('aria-expanded',String(!fold));
  trigger.setAttribute('aria-label',fold?'展开侧栏':'收起侧栏');
  trigger.title=(fold?'展开侧栏':'收起侧栏')+'  [';
 }
}
let peekTimer,peekDismissed=false;
document.addEventListener('pointermove',e=>{
 if(e.clientX>56)peekDismissed=false;
},{passive:true});
function closePeek(){
 clearTimeout(peekTimer);
 root.removeAttribute('data-peek');
 layout();
}
let railToggle=0;
function toggle(revealCurrent=true){
 const turn=++railToggle;
 const preview=root.hasAttribute('data-peek'), previousFold=isFolded();
 const restore=previousFold&&preview||document.activeElement?.closest?.('#desk-rail,#rail-grip');
 const rail=revealCurrent&&previousFold&&!preview&&!mobile.matches&&!tablet.matches?$('#nav-global-links'):null;
 const current=rail?.querySelector('[aria-current=page]');
 let reveal=false;
 if(current){
   const box=current.getBoundingClientRect(),bounds=rail.getBoundingClientRect();
   reveal=box.height>0&&box.top>=bounds.top-1&&box.bottom<=bounds.bottom+1;
 }
 closePeek();if(tablet.matches)compact=!compact;else fold=!previousFold;layout();save();
 // On a short desktop, expanding can move the previously visible current page
 // completely below the directory. Reveal it without moving focus or the document.
 if(reveal&&!current.closest('[inert]')){
   // Read the new layout before looking for its CSS width transition. While
   // the rail is narrow, its newly visible footer is taller than it will be.
   const scroll=rail.scrollTop;
   const finish=()=>{
     if(turn!==railToggle||isFolded()||mobile.matches||tablet.matches||!current.isConnected||
        current.closest('[inert]')||!current.matches('[aria-current=page]')||rail.scrollTop!==scroll)return;
     const box=current.getBoundingClientRect(),bounds=rail.getBoundingClientRect();
     if(box.top>=bounds.bottom)rail.scrollTop+=Math.ceil(box.bottom-bounds.bottom);
     else if(box.bottom<=bounds.top)rail.scrollTop-=Math.ceil(bounds.top-box.top);
   };
   const animations=root.getAnimations?.();
   const movement=animations?.find(a=>a.transitionProperty==='--oh-desk-rail-edge');
   if(movement?.finished)movement.finished.then(finish).catch(()=>{});
   else if(animations||matchMedia('(prefers-reduced-motion: reduce)').matches)finish();
 }
 if(restore)$('[data-layout="fold"]')?.focus({preventScroll:true});
}
// A temporary rail overlays the list. Only pinning it changes the list's width.
function setupPeek(){
 closePeek();
 const edge=$('#rail-edge'),rail=$('#desk-rail');
 if(!edge||!rail)return;
 edge.onpointermove=edge.onpointerenter=event=>{
   clearTimeout(peekTimer);
   if(peekDismissed||event.clientX>16||!isFolded()||mobile.matches||event.pointerType!=='mouse'||event.buttons)return;
   peekTimer=setTimeout(()=>{
     const focused=document.activeElement;
     const panel=rail.contains(focused)&&focused.matches('.rail-item:focus-visible')&&focused.closest('.rail-fold');
     // A temporary mouse preview must not make the current keyboard target inert.
     if(panel&&groups.has(panel.id.slice(5)))return;
     if(edge.isConnected&&isFolded()&&edge.matches(':hover')&&!$('dialog[open],.desk-pop:popover-open'))
       {root.setAttribute('data-peek','');layout();}
   },260);
 };
 const leave=()=>{
   clearTimeout(peekTimer);
   peekTimer=setTimeout(()=>{
     if(!rail.matches(':hover,:focus-within'))closePeek();
   },100);
 };
 edge.onpointerleave=leave;
 rail.onpointerenter=()=>clearTimeout(peekTimer);
 rail.onpointerleave=rail.onfocusout=leave;
}
const symbol=key=>'<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">'+({
 panel:'<rect x="3" y="4" width="18" height="16" rx="2.5"/><path d="M9 4v16"/>',
 bell:'<path d="M5 10a7 7 0 0 1 14 0c0 3 1 5 2 6v1H3v-1c1-1 2-3 2-6Zm5 10a2.5 2.5 0 0 0 4 0"/>',
 check:'<path d="m5 12 4 4L19 6"/>',
 select:'<path d="m8 8 4-4 4 4M8 16l4 4 4-4"/>',
 close:'<path d="M6 6l12 12M18 6 6 18"/>',
 more:'<path stroke-width="3.5" d="M5 12h.01M12 12h.01M19 12h.01"/>'
})[key]+'</svg>';
function button(name,label,inner,attrs=''){
 return '<button type="button" class="plain" data-layout="'+name+'" title="'+label+'" aria-label="'+label+'" '+attrs+'>'+inner+'</button>';
}
function reminders({alerts,today,btn,h,icon,data,reminderLastKnown}){
 // One navigation target per task even if both dates have arrived.
 const priority=alerts.flatMap(task=>{
   const followup=window.OHFollowups?.last(data,task.id);
   const dates=[[task.due_date,'截止'],[followup,'跟进']].filter(([day])=>day&&day<=today)
      .sort(([a],[b])=>a.localeCompare(b));
   return dates.length?[{task,dates,first:dates[0][0]}]:[];
 }).sort((a,b)=>a.first.localeCompare(b.first));
 const visibleOwner=task=>data.user.department?'':task.owner||'';
 const displayKey=({task,dates})=>JSON.stringify([task.title,visibleOwner(task),dates]);
 const groupSize=new Map();
 for(const item of priority){
   const key=displayKey(item);
   groupSize.set(key,(groupSize.get(key)||0)+1);
 }
 const rows=priority.map(item=>{
   const {task,dates,first}=item, overdue=first<today;
   const owner=visibleOwner(task), duplicate=groupSize.get(displayKey(item))>1;
   // The ID is already available in the task details; visible text also names the button.
   const identity=duplicate?'任务 #'+h(task.id)+' · ':'';
   const timeline=dates.map(([day,action])=>h(day)+' '+action).join(' · ');
   return btn('alert-open',icon('actions')+'<span>'+h(task.title)+'<small>'+identity+(owner?h(owner)+' · ':'')+timeline+'</small></span>'+
     '<b>'+(dates[0][1]==='跟进'?(overdue?'跟进逾期':'今天跟进'):(overdue?'任务逾期':'今天截止'))+'</b>','data-id="'+task.id+'" data-urgency="'+(overdue?'overdue':'today')+'"','pop-link');
 }).join('');
 const badge=priority.length?'<i aria-hidden="true">'+(priority.length>99?'99+':priority.length)+'</i>':'';
 return '<div class="alert-center"><button class="plain alert-trigger" type="button" popovertarget="alert-pop" title="到期提醒" aria-label="到期提醒，'+priority.length+' 项">'+symbol('bell')+badge+'</button>'+
  '<div class="desk-pop" id="alert-pop" popover aria-label="到期提醒" data-reminder-day="'+h(today)+'"><strong>到期提醒 · '+priority.length+'<span data-reminder-last-known'+(reminderLastKnown?'':' hidden')+'> · 上次读取</span></strong><p role="status" data-reminder-day-changed hidden></p><p>当前范围内的待办，按截止或跟进日期排列</p>'+(rows||'<p>暂无到期任务</p>')+'</div></div>';
}
function refreshReminderDay(today,read){
 const menu=$('#alert-pop'),trigger=$('.alert-trigger');
 const prior=menu?.dataset.reminderDay;
 if(!prior||prior===today||!trigger)return;
 // Leave an open menu and its focused item intact. The next opening uses the new day.
 if(menu.matches(':popover-open')){
   const cue=menu.querySelector('[data-reminder-day-changed]');
   const text='北京时间日期已变化，当前提醒仍按 '+prior+'。关闭后再打开可按新日期查看。';
   if(cue&&cue.textContent!==text){cue.hidden=false;cue.textContent=text;}
   return;
 }
 const fresh=document.createElement('div');
 fresh.innerHTML=reminders(read());
 const nextMenu=fresh.querySelector('#alert-pop'),nextTrigger=fresh.querySelector('.alert-trigger');
 // Preserve the popover element and native bindings, and the trigger's focus.
 menu.replaceChildren(...nextMenu.childNodes);menu.dataset.reminderDay=today;
 trigger.replaceChildren(...nextTrigger.childNodes);
 trigger.setAttribute('aria-label',nextTrigger.getAttribute('aria-label'));
}
function frame({state,data,labels,icon,logo,btn,h,count,clock,alerts=[],today,reminderLastKnown=false,measurementEntry=false}){
 const admin=data.user.role==='admin';
 const role=admin?'管理员':'只读用户';
 const where=state.module||state.area;
 const context=state.record?labels[state.record.kind]:where==='home'?'工作台':where==='stats'?'监护统计':labels[where];
 const here=where==='positions'?where:state.record?.kind||where;
 const currentNav=$('.desk-rail nav');
 navScroll=currentNav?.scrollTop||0;
 const entering=!currentNav||lastLocation!==here;
 lastLocation=here;
 const shortNames={measurements:'危害检测',factory:'三维厂区',home:'今日',schedule:'日程',actions:'处置',employees:'员工',positions:'岗位',hazards:'岗位危害',plans:'计划',exams:'实际检查',stats:'统计',audit:'日志'};
 const direct=(key,sym,title,area,extra='')=>{
   const attrs=area?'data-area="'+area+'"':key==='audit'?'':'data-nav-key="'+(key==='hazards'?'people':key==='plans'?'health':'home')+'" data-nav-choice="'+key+'"';
   return btn(area?'area':key==='audit'?'audit':'nav-target',icon(sym)+'<span>'+title+'</span>'+extra,
     attrs+' data-short="'+shortNames[key]+'" title="'+title+'" aria-label="'+title+'" data-revisit="'+key+'"'+(here===key?' aria-current="page"':''),'rail-item');
 };
 const group=(id,title,items)=>{
   const current=items.includes('aria-current="page"');
   if(entering&&current)groups.delete(id);
   const open=!groups.has(id);
   const glyph={work:'home',people:'people',health:'health',reports:'stats'}[id];
   return '<section class="rail-group">'+button('group',title,icon(glyph)+'<span>'+title+'</span>'+icon('next'),'aria-controls="rail-'+id+'" aria-expanded="'+open+'"')+
    '<div class="rail-fold" id="rail-'+id+'"'+(open?'':' inert')+'><div>'+items+'</div></div></section>';
 };
 const locked=data.user.enterprise&&data.user.department;
 const scope=locked||state.department;
 // A registered course job can outlive its last worker or hazard. Keep its
 // department selectable in Positions, using only the admin's authorized catalog.
 const catalog=where==='positions'&&admin&&!data.user.enterprise&&Array.isArray(data.registered_positions)?data.registered_positions:[];
 const visibleDepartments=[...(data.employees||[]),...(data.hazards||[]),...catalog].map(p=>p.department);
 const liveScope=!data.user.enterprise&&Array.isArray(data.employees)&&Array.isArray(data.hazards)&&(!scope||visibleDepartments.includes(scope));
 const departments=[...new Set([scope,...visibleDepartments].filter(Boolean))].sort((a,b)=>a.localeCompare(b,'zh-CN'));
 const scopeName=d=>departments.includes('全部部门')?(d?'部门：'+d:'全部部门（全单位汇总）'):d||'全部部门';
 const shared=['audit','plans'].includes(where)||state.record&&state.record.kind!==state.module;
 const pick=locked?'<span class="shared-scope" title="'+h('只读授权范围：'+locked)+'">'+icon('lock')+'<span class="locked-scope-name">'+h(locked)+'</span></span>':shared?'<span class="shared-scope">'+icon('building')+(state.record?'记录详情':'跨部门')+'</span>':
 '<button type="button" class="scope-open" popovertarget="scope-pop" title="'+h(scopeName(scope))+'" aria-label="切换部门，当前'+h(scopeName(scope))+'">'+icon('building')+'<span>'+h(scopeName(scope))+'</span>'+icon('down')+'</button>'+
 '<div class="desk-pop" popover id="scope-pop"'+(liveScope?' data-live-scope':'')+'><label>'+icon('search')+'<input type="search" autocomplete="off" placeholder="查找部门" aria-label="查找部门"></label><div class="pop-list">'+['',...departments].map(d=>
 btn('department',icon(d?'building':'home')+'<span>'+h(scopeName(d))+'</span>'+(d===scope?symbol('check'):''),'data-value="'+h(d)+'" aria-pressed="'+(d===scope)+'"','pop-link')).join('')+
 '<p hidden>没有匹配的部门</p></div></div>';
 const user='<button class="account" type="button" popovertarget="user-pop" aria-label="账户菜单，'+role+'">' +icon('user')+'</button>'+
 '<div class="desk-pop" id="user-pop" popover><div class="identity"><strong>'+role+'</strong><span>'+h(data.user.username)+(data.user.enterprise?' · 企业试点':' · 本地演示')+'</span></div>'+
 (window.OHInbox?.fontMenu()||'')+
 btn('refresh',icon('refresh')+'刷新数据','data-mobile-refresh'+(mobile.matches?'':' hidden'),'pop-link')+
 btn('help',icon('help')+'使用帮助与快捷键','','pop-link')+btn('logout',icon('exit')+'退出登录','','pop-link')+'</div>';
 const nav=group('work','日常工作',direct('home','home',window.OHInbox?'今日工作':'工作概览','home')+(window.OHSchedule?direct('schedule','calendar','工作日程','schedule'):'')+direct('actions','actions','处置任务','actions',count?'<b>'+count+'</b>':''))+
   group('people','人员与现场',(data.capabilities?.factory?direct('factory','factory','三维厂区','factory'):'')+direct('employees','people','员工档案','people')+(window.OHPositions?direct('positions','building','岗位人员','positions'):'')+direct('hazards','hazards','岗位危害')+
     (measurementEntry?direct('measurements','clipboard','危害检测','measurements'):''))+
   group('health','职业监护',direct('plans','clipboard','应检计划')+direct('exams','health','实际检查','health'))+
   group('reports',admin?'统计与审计':'统计分析',direct('stats','stats','监护统计')+(admin?direct('audit','audit','操作日志'):''));
 const foldIcon='<svg aria-hidden="true" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M14 2v12M7 3 2 8l5 5M2 8h8"/></svg>';
 const brand=btn('area',logo+'<strong>职业健康<span>管理系统</span></strong>'+
   (data.user.enterprise?'<small class="sample-flag">隔离试点</small>':''),
   'data-area="home" aria-label="职业健康管理系统，返回工作台"','site-name');
 const top='<header class="deskbar">'+button('fold','收起侧栏',foldIcon+icon('menu'),'aria-controls="desk-rail"')+
    button('mobile','模块导航',icon('menu'),'aria-expanded="false" aria-controls="desk-rail" id="nav-mobile-toggle"')+
    (data.user.enterprise?brand:'<div class="course-wordmark">'+brand+'<small class="course-mode">模拟数据</small></div>')+
    '<div class="global-tools">'+btn('begin-find','<span>搜索员工或记录</span><kbd>'+(typeof navigator!=='undefined'&&/Mac/.test(navigator.platform)?'⌘ K':'Ctrl K')+'</kbd>'+icon('search'),'aria-label="全局查找" aria-keyshortcuts="Meta+K Control+K"','search-open')+'</div>'+
    '<div class="desk-right"><div class="switcher">'+pick+'</div>'+btn('refresh',icon('refresh'),'aria-label="刷新数据" title="刷新数据"','plain icon-action')+
    (window.OHSections?.header({state,btn,icon,admin,measurementEntry})||'')+reminders({alerts,today,btn,h,icon,data,reminderLastKnown})+user+'</div></header>';
 return '<div class="desk-shell">'+top+'<div id="rail-shade" data-layout="mobile"></div>'+
  '<div id="rail-edge" aria-hidden="true"></div><aside class="desk-rail" id="desk-rail" aria-label="工作区"><div class="rail-brand">'+logo+'<b>职业健康管理系统</b>'+button('mobile','关闭导航',symbol('close'))+button('pin','固定侧栏',symbol('panel'))+'</div>'+
  '<div class="rail-title">工作目录</div><nav id="nav-global-links" aria-label="业务导航">'+nav+'</nav>'+
  '<footer>'+btn('help',icon('help')+'<span>使用帮助</span><kbd>?</kbd>','aria-label="使用帮助" title="使用帮助" data-short="帮助"','rail-item')+'<div class="local-id">'+(data.user.enterprise?'隔离试点':'第 2 组')+'<span>模拟数据</span></div></footer></aside>'+
  '<div id="rail-grip" role="separator" aria-label="调整导航宽度" aria-orientation="vertical" aria-valuemin="196" aria-valuemax="330" aria-valuenow="'+width+'" tabindex="0"></div>'+
  '<div class="pocket">'+btn('area',icon('home')+'工作台','data-area="home"'+(here==='home'?' aria-current="page"':''))+
  btn('begin-find',icon('search')+'搜索')+btn('area',icon('actions')+'处置','data-area="actions"'+(here==='actions'?' aria-current="page"':''))+
  button('mobile','模块导航',icon('menu')+'模块导航')+'</div>'+
  '<div hidden>'+clock+'</div></div>';
}
let mobileOrigin;
function mobileMenu(open,focus=true,trigger){
 if(open)mobileOrigin=trigger;
 root.toggleAttribute('data-mobile-menu',open);
 const rail=$('#desk-rail');
 if(!rail)return;
 rail.inert=mobile.matches&&!open;
 for(const node of document.querySelectorAll('#main,.deskbar,.pocket'))node.inert=open;
 $('#nav-mobile-toggle').setAttribute('aria-expanded',String(open));
 if(open&&focus){
  requestAnimationFrame(()=>requestAnimationFrame(()=>{
   // The initial focus waits for the rail to appear. A user who has already
   // reached a rail control owns focus; don't move them back to the current page.
   if(!rail.isConnected||rail.inert||!root.hasAttribute('data-mobile-menu'))return;
   const focused=document.activeElement;
   if(rail.contains(focused)&&!focused.closest('[inert]'))return;
   const active=rail.querySelector('[aria-current=page]');
   (active&&!active.closest('[inert]')?active:rail.querySelector('button'))?.focus();
  }));
 }else if(!open){
  if(focus)(mobileOrigin?.isConnected?mobileOrigin:$('#nav-mobile-toggle'))?.focus({preventScroll:true});
  mobileOrigin=null;
 }
}
function closeMobileNavigation(){
 if(root.hasAttribute('data-mobile-menu'))mobileMenu(false,false);
}
// Keep the text caret in the combobox while moving through results.
function selectResult(row,scroll=true){
 const input=$('#find-q'),selected=$('#find-hits [aria-selected=true]');
 if(!input||!row)return;
 if(selected!==row){
   selected?.setAttribute('aria-selected','false');
   row.setAttribute('aria-selected','true');
   input.setAttribute('aria-activedescendant',row.id);
 }
 if(scroll)row.scrollIntoView({block:'nearest',behavior:'instant'});
}
// Re-enter the combobox on a visible prior result, not its button. Arrow
// navigation and the announced active option should have the same owner.
function resumeResult(row){
 const box=$('#finder[open]'),input=box?.querySelector('#find-q');
 if(!input||row?.getAttribute('role')!=='option'||!box.querySelector('#find-hits').contains(row))return false;
 input.focus({preventScroll:true});
 selectResult(row);
 return true;
}
function fitFinder(){
 const box=$('#finder[open]'),vp=window.visualViewport;
 if(!box||!vp)return;
 box.style.setProperty('--finder-vh',Math.floor(vp.height)+'px');
 box.style.setProperty('--finder-y',Math.round(vp.offsetTop)+'px');
 if(mobile.matches){
  const row=box.querySelector('[aria-selected=true]');
  if(row)row.scrollIntoView({block:'nearest',behavior:'instant'});
 }
}
window.visualViewport?.addEventListener('resize',fitFinder);
window.visualViewport?.addEventListener('scroll',fitFinder);
function prepareResults(ambiguousHazard=false,ambiguousEmployeeCode=false,numericCodeCollision=false,ambiguousEmployeeName=false){
 fitFinder();
 const list=$('#find-hits'),input=$('#find-q'),help=$('#find-help');
 if(!input||!list)return;
 const rows=list.querySelectorAll('.search-row');
 const sharedNumber=/^#\s*\d+$/.test(input.value.trim().normalize('NFKC'))&&
   new Set(Array.from(rows,row=>row.dataset.kind).filter(Boolean)).size>1;
 input.toggleAttribute('data-finder-shared-number',sharedNumber);
 input.toggleAttribute('data-finder-ambiguous-hazard',ambiguousHazard);
 input.toggleAttribute('data-finder-ambiguous-employee-code',ambiguousEmployeeCode);
 input.toggleAttribute('data-finder-ambiguous-employee-name',ambiguousEmployeeName);
 input.toggleAttribute('data-finder-numeric-code-collision',numericCodeCollision);
 input.setAttribute('role','combobox');
 input.setAttribute('aria-autocomplete','list');
 input.setAttribute('aria-expanded',String(rows.length>0));
 input.setAttribute('aria-label','搜索授权范围内的记录与操作');
 input.removeAttribute('aria-activedescendant');
 if(help)help.textContent=numericCodeCollision?'同时匹配员工工号与记录编号。↑ ↓ 选择　 ↵ 打开　 Esc 关闭':
   sharedNumber?'多个可见台账有同号结果。↑ ↓ 选择　 ↵ 打开　 Esc 关闭':
   ambiguousHazard?'有多条同名危害登记。请按部门、岗位或编号选择。↑ ↓ 选择　 ↵ 打开　 Esc 关闭':
   ambiguousEmployeeCode?'多条员工工号与查询匹配。请按姓名、部门或档案编号选择。↑ ↓ 选择　 ↵ 打开　 Esc 关闭':
   ambiguousEmployeeName?'有多份同名员工档案。请按工号或部门选择。↑ ↓ 选择　 ↵ 打开　 Esc 关闭':
   rows.length?'↑ ↓ 选择　 ↵ 打开　 Esc 关闭':'Esc 关闭';
 if(!rows.length){
   // The dialog stays open for typing, but a status sentence is not a results popup.
   input.removeAttribute('aria-controls');
   list.removeAttribute('role');
   list.removeAttribute('aria-label');
   return;
 }
 input.setAttribute('aria-controls','find-hits');
 list.setAttribute('role','listbox');
 list.setAttribute('aria-label','搜索结果');
 rows.forEach((row,index)=>{
   row.id='finder-choice-'+index;
   row.tabIndex=-1;
   row.setAttribute('role','option');
   row.setAttribute('aria-selected','false');
 });
 list.scrollTop=0;
 list.onpointermove=event=>{
   if(!input.closest('#finder[data-finder-review]')&&event.pointerType==='mouse'&&(event.movementX||event.movementY))
     selectResult(event.target.closest('.search-row'),false);
 };
 list.onfocusin=event=>selectResult(event.target.closest('.search-row'));
 if(!sharedNumber&&!ambiguousHazard&&!ambiguousEmployeeCode&&!numericCodeCollision&&!ambiguousEmployeeName)selectResult(rows[0],false);
}
function dismissFeedback(kind){
 const box=$('.desk-shell .desk-feedback');
 if(!box||!kind||box.dataset.kind!==kind)return;
 clearTimeout(box.timeout);box.hidden=true;
}
function feedback(message,kind='',neutral=false){
 const shell=$('.desk-shell');
 if(!shell)return;
 let box=shell.querySelector('.desk-feedback');
 if(!box){
   box=document.createElement('div');box.className='desk-feedback';
   box.setAttribute('role','status');shell.append(box);
 }
 const text=String(message??'');
 box.innerHTML=(neutral?'':symbol('check'))+'<span></span>';box.lastChild.textContent=text;
 box.dataset.kind=kind;box.hidden=false;clearTimeout(box.timeout);
 // Keep a quick acknowledgement brief, but leave time to read a longer
 // return or reconciliation message. A subsequent message gets its own time.
 const duration=Math.min(9000,Math.max(4000,1800+150*Array.from(text).length));
 box.timeout=setTimeout(()=>{box.hidden=true;},duration);
}
// Only the mounted report owns these listeners. Section IDs and labels come
// from the visible report, so missing sources don't leave dead links.
function reportGuide(){
 const report=$('#stats-root'),charts=$('#analytics');
 if(!report||!charts)return;
 // The dashboard can move the charts above the report; both the index
 // and its scroll indicator must follow the resulting document order.
 const sections=[...document.querySelectorAll('#stats-root .ohm-report-group,#analytics')]
   .filter(el=>el!==charts||charts.querySelector('.charts'))
   .map(el=>[el,el===charts?'趋势与分布':el.querySelector('h2').textContent]);
 if(sections.length<2)return;
 const nav=document.createElement('nav');
 nav.className='report-index';nav.setAttribute('aria-label','本页内容');
 const title=document.createElement('h2');title.textContent='本页内容';nav.append(title);
 const links=sections.map(([section,label])=>{
  const link=document.createElement('button');
  if(!section.id)section.id='report-'+section.dataset.ohmPanel;
  link.type='button';link.textContent=label;
  link.setAttribute('aria-controls',section.id);
  link.addEventListener('click',()=>{
   section.tabIndex=-1;
   section.focus({preventScroll:true});
   section.scrollIntoView({block:'start',behavior:'instant'});
   update();
  });
  nav.append(link);
  return link;
 });
 charts.after(nav);
 let scheduled=0;
 const update=()=>{
   scheduled=0;
   if(!nav.isConnected||!nav.offsetHeight)return;
   const end=window.scrollY+innerHeight>=document.documentElement.scrollHeight-2;
   const marker=nav.getBoundingClientRect().top+24;
   const selected=end&&window.scrollY>1?links.length-1:Math.max(0,sections.findLastIndex(([node])=>node.getBoundingClientRect().top<marker));
   links.forEach((link,i)=>{
    if(i===selected)link.setAttribute('aria-current','location');
    else link.removeAttribute('aria-current');
   });
 };
 const schedule=()=>{if(!scheduled)scheduled=requestAnimationFrame(update);};
 const events=new AbortController();
 for(const type of ['scroll','resize'])window.addEventListener(type,schedule,{signal:events.signal,passive:true});
 schedule();
 return ()=>{events.abort();cancelAnimationFrame(scheduled);};
}
function activate(){
 layout();mobileMenu(false,false);setupPeek();searchLabel();window.OHSections?.activate();
 const tree=$('#desk-rail nav'),current=tree?.querySelector('[aria-current=page]');
 if(tree){
  tree.scrollTop=navScroll;
  if(current&&!current.closest('[inert]')){
   const box=current.getBoundingClientRect(),bounds=tree.getBoundingClientRect();
   if(box.bottom>bounds.bottom)tree.scrollTop+=box.bottom-bounds.bottom+12;
   if(box.top<bounds.top)tree.scrollTop+=box.top-bounds.top-12;
  }
 }
 const grip=$('#rail-grip');
 if(!grip)return;
 grip.onpointerdown=ev=>{
   if(ev.button!==0)return;
   const start=ev.clientX,base=width;
   let moved=false;
   grip.setPointerCapture(ev.pointerId);
   root.setAttribute('data-sizing','');
   grip.onpointermove=e=>{
     if(Math.abs(e.clientX-start)>3)moved=true;
     if(!moved)return;
     width=Math.round(Math.min(330,Math.max(196,base+e.clientX-start)));layout();
   };
   grip.onlostpointercapture=()=>{
     root.removeAttribute('data-sizing');grip.onpointermove=null;
     if(!moved)toggle();else{customWidth=true;save();}
   };
 };
 for(const box of document.querySelectorAll('.desk-pop')){
   if(box.dataset.bound)continue;
   box.dataset.bound='1';
   const trigger=$('[popovertarget="'+box.id+'"]');
   const input=box.querySelector('input');
   const position=(menuWidth=box.offsetWidth)=>{
     const at=trigger.getBoundingClientRect();
     box.style.top=at.bottom+6+'px';
     box.style.left=Math.min(innerWidth-menuWidth-10,Math.max(10,['user-pop','recent-pop','alert-pop'].includes(box.id)?at.right-menuWidth:at.left))+'px';
   };
   let earlyWidth=0;
   if(box.id==='recent-pop'||box.id==='scope-pop'||box.id==='user-pop'||box.id==='alert-pop')box.addEventListener('beforetoggle',ev=>{
     if(ev.newState!=='open'||!trigger.isConnected)return;
     // Closed popovers have no offsetWidth. For the account menu, start
     // at its minimum width and keep the measured adjustment on toggle.
     const sizing=getComputedStyle(box);
     const width=Number.parseFloat(box.id==='user-pop'?sizing.minWidth:sizing.width);
     if(!(width>0))return;
     earlyWidth=Math.round(Math.min(width,innerWidth-20));
     position(earlyWidth);
   });
   box.addEventListener('toggle',ev=>{
     const positioned=earlyWidth;
     earlyWidth=0;
     if(ev.newState!=='open'||!trigger.isConnected)return;
     if(!positioned||positioned!==box.offsetWidth)position();
     if(input){
       input.value='';input.dispatchEvent(new Event('input'));
       // Reopening starts a fresh department search; do not leave its focus above the list viewport.
       if(box.id==='scope-pop')box.scrollTop=0;
       input.focus({preventScroll:true});
     }
   });
   if(input)input.oninput=()=>{
     for(const opt of box.querySelectorAll('[data-value]'))opt.hidden=!opt.textContent.includes(input.value.trim());
     box.querySelector('p').hidden=!!box.querySelector('[data-value]:not([hidden])');
   };
 }
}
document.addEventListener('click',e=>{
 const calendar=$('.calendar-disclosure[open]');
 // Keyboard shortcuts and Enter also dispatch clicks. Let the new
 // foreground control open without dismissing the calendar beneath it.
 const foreground=calendar&&e.detail===0&&e.target.closest('button:is([popovertarget],[data-a=begin-find],[data-a=help])');
 if(calendar&&!calendar.contains(e.target)&&!foreground)calendar.open=false;
 const button=e.target.closest('[data-layout]');
 if(button)switch(button.dataset.layout){
   case 'pin':case 'fold':toggle();break;
   case 'mobile':if(mobile.matches)mobileMenu(!root.hasAttribute('data-mobile-menu'),true,button);break;
   case 'group':{
     const id=button.getAttribute('aria-controls'),node=document.getElementById(id);
     const visible=button.getAttribute('aria-expanded')==='true';
     button.setAttribute('aria-expanded',String(!visible));node.inert=visible;
     if(visible)groups.add(id.slice(5));else groups.delete(id.slice(5));save();break;
   }
 }
 const popLink=e.target.closest('.desk-pop .pop-link');
 if(popLink){
   popLink.closest('.desk-pop').hidePopover();
   if(popLink.hasAttribute('data-mobile-refresh'))$('[popovertarget="user-pop"]')?.focus({preventScroll:true});
 }
 const railAction=e.target.closest('#desk-rail [data-a]');
 if(railAction){
   // A route may be blocked or cancelled after the rail becomes inert.
   // Leave focus on its visible opener until navigation takes over.
   if(mobile.matches)mobileMenu(false,root.hasAttribute('data-mobile-menu'));
   if(tablet.matches&&!compact)toggle();
 }
},true);
document.addEventListener('keydown',ev=>{
 if(!$('.desk-shell')||ev.isComposing||ev.defaultPrevented||ev.ctrlKey||ev.metaKey||ev.altKey)return;
 const target=ev.target,menu=target.closest('.desk-pop,#finder');
 // Some native search inputs consume Escape even when there is no text to clear.
 if(ev.key==='Escape'&&ev.keyCode!==229&&menu?.id==='scope-pop'&&menu.matches(':popover-open')&&
    target.matches('input[type=search]')&&!target.value){
   ev.preventDefault();
   if(!ev.repeat)menu.hidePopover();
   return;
 }
 const calendar=$('.calendar-disclosure[open]');
 // A foreground dialog or popover gets Escape before the background calendar.
 if(calendar&&ev.key==='Escape'&&!$('dialog[open],.desk-pop:popover-open')){
   ev.preventDefault();
   // A held key can outlive the foreground dialog or popover.
   if(!ev.repeat){calendar.open=false;calendar.querySelector('summary').focus();}
   return;
 }
 if(target.id==='find-q'){
   if(ev.keyCode===229||!menu)return;
   if(ev.key==='Escape'){
     // If Escape just returned from a record, require a new press to leave
     // the restored search. Holding one key must not skip both layers.
     ev.preventDefault();
     if(!ev.repeat)$('#finder').close();
     return;
   }
   // The same physical Enter can auto-repeat after IME confirmation.
   // Require a fresh press before activating a search result or a command.
   if(ev.key==='Enter'&&ev.repeat){ev.preventDefault();return;}
   if(['ArrowDown','ArrowUp','Enter'].includes(ev.key)){
     const rows=[...menu.querySelectorAll('.search-row:enabled')];
     if(!rows.length)return;
     ev.preventDefault();
     const at=rows.findIndex(row=>row.getAttribute('aria-selected')==='true');
     if(ev.key==='Enter'){
       if(at>=0)rows[at].click();
       else if(!menu.hasAttribute('data-finder-review')&&!target.hasAttribute('data-finder-ambiguous-employee-code')&&
               !target.hasAttribute('data-finder-numeric-code-collision')&&!target.hasAttribute('data-finder-ambiguous-employee-name')){
         if(target.hasAttribute('data-finder-shared-number')||target.hasAttribute('data-finder-ambiguous-hazard'))selectResult(rows[0]);
         else rows[0].click();
       }
       return;
     }
     const step=ev.key==='ArrowDown'?1:-1;
     const next=at<0?(step>0?0:rows.length-1):(at+step+rows.length)%rows.length;
     selectResult(rows[next]);return;
   }
 }
 if(!menu&&ev.key==='ArrowDown'&&target.hasAttribute('popovertarget')){
   ev.preventDefault();
   const pop=document.getElementById(target.getAttribute('popovertarget'));
   if(pop){
     if(!pop.matches(':popover-open'))pop.showPopover();
     // The first ledger column is fixed and cannot receive keyboard focus.
     pop.querySelector('input:enabled:not([hidden]),.pop-link:enabled:not([hidden])')?.focus();
   }
   return;
 }
 if(menu&&['ArrowUp','ArrowDown','Enter'].includes(ev.key)){
   const options=[...menu.querySelectorAll('.pop-link:not([hidden]),.search-row:not([disabled])')];
   const at=options.indexOf(target);
   if(ev.key==='Enter'){
     if(menu.id==='scope-pop'){
       // A held Enter must not choose a result after focus moves there.
       if(ev.repeat||ev.keyCode===229){ev.preventDefault();return;}
       if(target.matches('input')){
         ev.preventDefault();
         const query=target.value.trim();
         const exact=query?options.filter(option=>option.querySelector('span')?.textContent===query||
           (option.dataset.value||'全部部门')===query):[];
         if(exact.length===1||(query&&options.length===1))(exact[0]||options[0]).click();
         else (exact[0]||options[0])?.focus();
       }
     }
     return;
   }
   if(!options.length)return;
   ev.preventDefault();
   const input=menu.querySelector('input');
   if(at===0&&ev.key==='ArrowUp'&&input)input.focus();
   else options[at<0?(ev.key==='ArrowDown'?0:options.length-1):(at+(ev.key==='ArrowUp'?-1:1)+options.length)%options.length].focus();
   return;
 }
 if($('dialog[open],.desk-pop:popover-open'))return;
 if(ev.key==='Escape'&&root.hasAttribute('data-peek')){
   ev.preventDefault();peekDismissed=true;closePeek();$('[data-layout="fold"]')?.focus({preventScroll:true});return;
 }
 if(ev.key==='Escape'&&root.hasAttribute('data-mobile-menu')){ev.preventDefault();mobileMenu(false);return;}
 if(target.matches('input,select,textarea,[contenteditable=true]'))return;
 if(tablet.matches&&!compact&&ev.key==='Escape'){ev.preventDefault();toggle();return;}
 const tab=target.closest('.harbor-tab');
 if(tab&&['ArrowRight','ArrowLeft','Home','End','ArrowDown'].includes(ev.key)){
   const tabs=[...document.querySelectorAll('.harbor-tab')],i=tabs.indexOf(tab);
   ev.preventDefault();
   if(ev.key==='ArrowDown'){
     const row=$('.inbox-item[aria-pressed=true],.attention-row[aria-pressed=true],.task-row[aria-pressed=true]')||
        $('.attention-row,.task-row,.idle-reader button,.ar-day select');
     row?.focus();
     if(document.activeElement===tab&&tab.matches('[data-board="tasks"][aria-pressed="true"]')&&row?.closest('.idle-reader')){
       // The empty reader is hidden on narrow displays. Focus its action in the visible queue instead.
       const control=row.dataset.a==='clear-queue'?'[data-a="clear-queue"]':
         row.dataset.a==='area'&&row.dataset.area==='actions'?'[data-a="area"][data-area="actions"]':'';
       const next=control?$('.inbox-queue .queue-header '+control+':enabled'):null;
       if(next?.getClientRects().length)next.focus();
     }
     return;
   }
   const at=ev.key==='Home'?0:ev.key==='End'?tabs.length-1:(i+(ev.key==='ArrowLeft'?-1:1)+tabs.length)%tabs.length;
   if(at!==i)tabs[at].click();return;
 }
 const branch=target.closest('.rail-group');
 if(branch&&['ArrowUp','ArrowDown','ArrowLeft','ArrowRight','Home','End'].includes(ev.key)){
   const parent=branch.querySelector('[data-layout=group]'),opened=parent.getAttribute('aria-expanded')==='true';
   const links=[...document.querySelectorAll('#desk-rail nav button')].filter(x=>!x.closest('[inert]')&&x.offsetWidth);
   const index=links.indexOf(target);
   if(index<0)return;
   ev.preventDefault();
   if(isFolded()&&!mobile.matches&&!root.hasAttribute('data-peek')&&ev.key==='ArrowRight'){
    toggle(false);
    if(!opened)parent.click();
    target.focus();
   }else if(ev.key==='ArrowLeft'){
    if(target!==parent)parent.focus();else if(opened)parent.click();
   }else if(ev.key==='ArrowRight'){
    if(!opened)parent.click();else if(target===parent)branch.querySelector('.rail-item')?.focus();
   }else{
    const at=ev.key==='Home'?0:ev.key==='End'?links.length-1:index+(ev.key==='ArrowDown'?1:-1);
    links[Math.min(links.length-1,Math.max(0,at))]?.focus();
   }
   return;
 }
 if(target.id==='rail-grip'&&['Home','End'].includes(ev.key)){
   ev.preventDefault();customWidth=true;width=ev.key==='Home'?196:330;layout();save();return;
 }
 if(target.id==='rail-grip'&&['ArrowLeft','ArrowRight','Enter'].includes(ev.key)){
   ev.preventDefault();if(ev.key==='Enter')toggle();else{customWidth=true;width=Math.max(196,Math.min(330,width+(ev.key==='ArrowLeft'?-10:10)));layout();save();}return;
 }
 if(ev.key==='['&&!mobile.matches){ev.preventDefault();toggle();}
 if(ev.key==='?'){ev.preventDefault();$('#desk-rail [data-a=help]')?.click();}
 if(ev.key==='/'){ev.preventDefault();$('.search-open')?.click();}
});
// At the compact breakpoint the separator's CSS can blur it before the
// media-query callback runs. Remember only that transition, not rail history.
let widthFocusHidden=false;
document.addEventListener('focusout',event=>{
 if(event.target.id==='rail-grip'&&!event.relatedTarget&&tablet.matches)widthFocusHidden=true;
},true);
function adjustScreen(){
 const prior=document.activeElement;
 const owned=prior?.closest?.('#desk-rail,#rail-grip');
 const displaced=widthFocusHidden&&tablet.matches&&prior===document.body;
 widthFocusHidden=false;
 root.setAttribute('data-breakpoint','');
 compact=true;closePeek();layout();
 // A desktop breakpoint can hide the active heading or separator without
 // a keyboard command. Recover only navigation focus that actually vanished.
 if(!mobile.matches&&(displaced||owned&&(prior.closest('[inert]')||!prior.getClientRects().length||getComputedStyle(prior).visibility==='hidden')))
   $('[data-layout="fold"]')?.focus({preventScroll:true});
 requestAnimationFrame(()=>requestAnimationFrame(()=>root.removeAttribute('data-breakpoint')));
}
tablet.addEventListener('change',adjustScreen);
fullDirectory.addEventListener('change',()=>{if(fold===null)adjustScreen();});
mobile.addEventListener('change',()=>{
 adjustScreen();mobileMenu(false,false);
 const refresh=$('#user-pop [data-mobile-refresh]');
 if(!refresh)return;
 if(!mobile.matches&&document.activeElement===refresh)$('[popovertarget="user-pop"]')?.focus({preventScroll:true});
 refresh.hidden=!mobile.matches;
});
// The tablet overlay must not obscure a control reached in the work area.
document.addEventListener('focusin',event=>{
 if(tablet.matches&&!compact&&event.target.closest('#main.content')){
   compact=true;
   layout();
 }
});
document.addEventListener('pointerdown',event=>{
 if(root.hasAttribute('data-peek')&&!event.target.closest('#desk-rail'))closePeek();
 if(tablet.matches&&!compact&&!event.target.closest('#desk-rail,[data-layout=fold]'))toggle();
});
window.addEventListener('resize',()=>{for(const node of document.querySelectorAll('.desk-pop:popover-open'))node.hidePopover();});
layout();
window.OHDesk=Object.freeze({frame,refreshReminderDay,activate,toggle,symbol,prepareResults,resumeResult,feedback,dismissFeedback,reportGuide,closeMobileNavigation});
})();
