/* Inbox view over the existing authorized snapshot. Layout preferences
   have no record IDs, accounts, department names or search terms. */
(function(root){
 'use strict';
 const styleKey='oh.typeface.1', modeKey='oh.inbox.1';
 const fonts={rounded:'柔圆',native:'系统',han:'思源'};
 let face='native',mode='reader';
 try{
  const name=localStorage.getItem(styleKey);
  if(Object.hasOwn(fonts,name))face=name;
  if(localStorage.getItem(modeKey)==='table')mode='table';
 }catch{}
 const reading=()=>mode==='reader';
 function setReading(use){
  mode=use?'reader':'table';
  try{localStorage.setItem(modeKey,mode);}catch{}
 }
 function applyFace(name){
  if(!Object.hasOwn(fonts,name))return;
  face=name;
  document.documentElement.setAttribute('data-typeface',face);
  document.querySelectorAll('[data-face]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.face===name)));
 }
 applyFace(face);
 document.addEventListener('click',ev=>{
  const option=ev.target.closest('[data-face]');
  if(!option)return;
  applyFace(option.dataset.face);
  try{localStorage.setItem(styleKey,face);}catch{}
 });
 function fontMenu(){
  return '<div class="font-choice"><span>界面字体</span><div role="group" aria-label="界面字体">'+Object.entries(fonts).map(([id,title])=>
  '<button type="button" data-face="'+id+'" aria-pressed="'+(face===id)+'">'+title+'</button>').join('')+'</div></div>';
 }
 const glyph=path=>'<svg aria-hidden="true" viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linejoin="round" stroke-linecap="round">'+path+'</svg>';
 function layoutControl(btn){
  const title=reading()?'表格视图':'阅读视图';
  const grid='<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M3 10h18M3 15h18M10 10v10"/>';
  const split='<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M11 4v16M6 9h2M6 13h2"/>';
  return btn('view-layout',glyph(reading()?grid:split)+'<span>'+title+'</span>','aria-label="切换到'+title+'" title="切换到'+title+'"','layout-control');
 }
 function queue(c){
  const {state,filters,taskSourceOk,visible,scoped,focus,person,due,dueText,btn,h,icon,preview,lab}=c;
  const followMode=state.scope==='reminders';
  const followUnavailable=followMode&&root.OHFollowups?.reminderReady?.(c.data)!==true;
  const filter='<label class="deadline-choice">'+glyph('<path d="M3 6h18M6 12h12M9 18h6"/>')+
   '<select aria-label="按期限或跟进提醒筛选" id="deadline-filter">'+filters.map(([key,label,n])=>
   '<option value="'+key+'"'+(key===state.scope?' selected':'')+'>'+(key==='all'?'全部期限':label+' · '+(key==='reminders'&&followUnavailable?'暂不可用':n))+'</option>').join('')+'</select>'+icon('down')+'</label>';
  const owners=[...new Set(c.pending.map(t=>t.owner).filter(Boolean))].sort((a,b)=>a.localeCompare(b,'zh-CN'));
  if(state.queueOwner&&!owners.includes(state.queueOwner))owners.push(state.queueOwner);
  const limited=!!c.data?.user?.department;
  const owner=limited?'':'<label class="deadline-choice owner-choice">'+icon('user')+'<select id="owner-filter" aria-label="按责任人筛选"><option value="">全部责任人</option>'+
   owners.map(name=>'<option value="'+h(name)+'"'+(name===state.queueOwner?' selected':'')+'>'+h(name)+'</option>').join('')+'</select>'+icon('down')+'</label>';
  const hasDeadline=state.scope!=='all',hasOwner=!!state.queueOwner,filtered=hasDeadline||hasOwner;
  const scopeNote='按顶部部门范围查看，包括已办结任务；不沿用待办的期限或责任人筛选。';
  const tools='<div class="queue-filter-controls">'+filter+owner+'</div><div class="queue-header-actions">'+
   (filtered?btn('clear-queue','清除筛选','','queue-more'):'')+
   btn('area','处置台账'+icon('next'),'data-area="actions" aria-describedby="queue-ledger-hint" title="'+scopeNote+'"','queue-more')+'</div>'+
   '<span id="queue-ledger-hint" class="visually-hidden">'+scopeNote+'</span>';
  const header='<header class="queue-header"><h2 class="visually-hidden" id="queue-heading" tabindex="-1">处置待办</h2>'+
   (taskSourceOk?tools:'')+'</header>';
  const reminderDay=t=>c.reminderDays?.get(t.id);
  const urgency=t=>followMode?(reminderDay(t)<c.today?'overdue':'today'):due(t);
  const groupLabels=followMode?{overdue:'跟进已到期',today:'今天跟进'}:
    {overdue:'已逾期',today:'今天到期',future:'未到期',unscheduled:'未安排期限'};
  const counts=scoped.reduce((a,t)=>{const k=urgency(t);a[k]=(a[k]||0)+1;return a;},{});
  // Keep the usual compact row; reveal the existing work code only when
  // the visible queue would otherwise make different employees look alike.
  const key=(task,p)=>JSON.stringify([task.title,p.name,reading()?'':p.department,task.owner||'待分配',
   task.status,dueText(task),reminderDay(task)]);
  const trialAdmin=!limited&&c.data?.user?.enterprise===true&&c.data.user.role==='admin';
  const byIdentity=new Map(), sameTaskLabels=new Map();
  // Trial admins can distinguish identical rows by task ID, without adding work codes.
  const taskLabelKey=(group,p)=>trialAdmin?group:JSON.stringify([group,p.id]);
  if(!limited&&(trialAdmin||!c.data?.user?.enterprise))for(const task of visible){
   const p=person(task);
   if(!p?.name||(!trialAdmin&&!p.code))continue;
   const group=key(task,p);
   if(!trialAdmin){
    const codes=byIdentity.get(group)||new Set();
    codes.add(p.code);byIdentity.set(group,codes);
   }
   const taskGroup=taskLabelKey(group,p);
   sameTaskLabels.set(taskGroup,(sameTaskLabels.get(taskGroup)||0)+1);
  }
  let last;
  const rows=visible.map(t=>{
   const p=person(t),bucket=urgency(t),first=bucket!==last;
   const group=p?.name&&(trialAdmin||p.code)?key(t,p):null;
   const taskNo=group&&sameTaskLabels.get(taskLabelKey(group,p))>1?'任务 #'+h(t.id)+' · ':'';
   const identity=taskNo+(group&&byIdentity.get(group)?.size>1?h(p.code)+' · ':'');
   last=bucket;
   const caption=first?'<h3 class="due-heading" data-urgency="'+bucket+'">'+(groupLabels[bucket]||'待跟进')+'<span>'+counts[bucket]+'</span></h3>':'';
   const day=reminderDay(t);
   const appointment=day?'<time datetime="'+h(day)+'">'+h(day)+'</time>':'';
   const remind=day?'<span class="inbox-reminder">'+icon('calendar')+(day===c.today?
     '今天跟进'+(followMode?' · '+appointment:''):'跟进已到期 · '+appointment)+'</span>':'';
   const status='<span class="row-status" data-tone="'+h(t.status)+'">'+h(lab(t.status))+'</span>';
   const stamp='<span class="when '+(due(t)==='overdue'?'late':'')+'" title="'+(followMode?'任务截止：':'')+h(t.due_date||'未安排')+'">'+
     (followMode&&reading()?'任务截止 · ':'')+dueText(t)+'</span>';
   if(!reading()){
    const label=h(t.title),owner=h(limited?'未授权查看':t.owner||'待分配');
    return btn('preview','<span class="brief-name"><strong title="'+label+'">'+label+'</strong><small>'+identity+h(p?.name||'未关联')+' · '+h(p?.department||'—')+'</small></span>'+
     '<span class="brief-owner" title="'+owner+'">'+owner+'</span>'+stamp+status+remind,
     'data-id="'+t.id+'" aria-controls="workbench-task-preview" aria-pressed="'+(state.select===t.id)+'"','task-row inbox-item brief-row');
   }
   const avatar='<span class="name-tile" data-hue="'+((p?.id||0)%5)+'" aria-hidden="true">'+h(Array.from(p?.name||'未')[0])+'</span>';
   return caption+btn('preview',avatar+'<span class="task-title"><strong title="'+h(t.title)+'">'+h(t.title)+'</strong></span>'+stamp+
     '<span class="case-subject">'+identity+h(p?.name||'未关联员工')+'<span class="queue-unit" title="'+(limited?'岗位':'责任人')+'">'+h(limited?p?.job:t.owner||'待分配')+'</span></span>'+status+remind,
     'data-id="'+t.id+'" aria-controls="workbench-task-preview" aria-pressed="'+(state.select===t.id)+'"','task-row inbox-item');
  }).join('');
  const hasPending=c.pending.length>0;
  const timing=state.scope==='reminders'?'跟进提醒':'所选期限';
  const emptyText=!hasPending?'当前范围没有待办任务。':
   hasDeadline&&hasOwner?'没有同时符合'+timing+'和责任人的待办任务。':
   hasOwner?'所选责任人在当前范围没有待办任务。':
   state.scope==='reminders'?'没有符合跟进提醒筛选的待办任务。':'所选期限内没有待办任务。';
  const missing=!taskSourceOk?'处置数据不可用。':followUnavailable?'跟进提醒暂不可用。':'';
  const empty=missing?'<p class="empty" role="status">'+missing+btn('refresh','重读数据')+'</p>':
    '<p class="empty">'+emptyText+'</p>';
  const extend=scoped.length>9?btn('toggle-queue',state.showAllTasks?'收起清单':'显示更多待办','','inbox-more'):'';
  const headings=reading()||!taskSourceOk?'':'<div class="brief-head"><span>事项 / 员工</span><span>责任人</span><span>'+(followMode?'任务期限':'期限')+'</span><span>状态</span></div>';
  return '<div class="review-grid inbox-grid'+(reading()?'':' inbox-table')+'"><section class="inbox-queue">'+header+
   '<div id="workbench-list">'+headings+(rows||empty)+'</div>'+extend+'</section>'+
   (!taskSourceOk?'<div class="idle-reader">'+icon('actions')+'<h2>暂不能预览处置任务</h2></div>':
   focus?preview(focus):'<div class="idle-reader">'+icon('actions')+'<h2>'+(followUnavailable?'暂不能预览跟进提醒':hasPending?'没有符合筛选条件的任务':'当前范围暂无待办')+'</h2>'+
    (hasPending&&filtered?btn('clear-queue','清除筛选','','text-action'):btn('area','查看全部处置','data-area="actions"','text-action'))+'</div>')+'</div>';
 }
 function work(c){
  const {today,state,h,btn,icon,admin,tabs,stale,content}=c;
  const day=new Date(today+'T00:00:00Z');
  const date=(day.getUTCMonth()+1)+' 月 '+day.getUTCDate()+' 日　星期'+'日一二三四五六'[day.getUTCDay()];
  const title='<header class="inbox-title"><div class="today-label"><h1 id="view-title" tabindex="-1">今日工作</h1><span class="work-context"><time datetime="'+h(today)+'">'+date+'</time></span></div>';
  if(admin&&c.data?.user?.enterprise&&c.data.employees?.length===0&&state.board==='tasks'){
   return title+tabs+'</header>'+stale+'<section class="pilot-welcome">'+icon('people')+'<h2>建立首份员工档案</h2>'+
    '<p>登记模拟员工的部门和岗位，再安排检查。</p>'+
    btn('intake',icon('plus')+'新建员工档案','data-mode="employee-create"','btn primary')+
    btn('area','查看员工档案','data-area="people"','text-action')+'</section>';
  }
  const add=admin&&state.board==='tasks'?btn('intake',icon('plus')+'登记检查结果','data-mode="exam-registration" aria-label="登记检查结果" title="登记检查结果"','btn new-exam'):'';
  const tools='<div class="inbox-actions">'+add+layoutControl(btn)+'</div>';
  return title+tabs+tools+'</header>'+stale+(state.board==='tasks'?queue(c):content);
 }
 function dates({days,selected,btn,icon}){
   const first=new Date(days[0].date+'T00:00:00Z');
   const pad=(first.getUTCDay()+6)%7;
   const short=day=>Number(day.slice(5,7))+' 月 '+Number(day.slice(8))+' 日';
   const header='<div class="mini-header"><strong>'+short(days[0].date)+' – '+short(days.at(-1).date)+'</strong>'+
    btn('all-dates','全部日期','','date-open')+'</div>';
   const week=Array.from('一二三四五六日',d=>'<small>'+d+'</small>').join('');
   const cells=days.map(({date,count},i)=>{
     const day=Number(date.slice(8)),stamp=day===1?Number(date.slice(5,7))+'月1日':String(day);
     const label=(i===0?'今天，':'')+short(date)+'应检 '+count+' 人';
     const cell=day===1?'<span class="month-turn">'+stamp+'</span>':stamp;
     return count?btn('due-day','<span>'+cell+'</span><b>'+count+'人</b>',
       'data-date="'+date+'" aria-label="'+label+'" aria-pressed="'+(selected===date)+'"'+
       (i===0?' aria-current="date"':''),'mini-day'):'<span class="mini-empty">'+cell+'</span>';
   }).join('');
   const peak=days.reduce((a,b)=>b.count>a.count?b:a);
   const hint=peak.count?days.filter(d=>d.count===peak.count).length>1?
     days.filter(d=>d.count>0).length+' 天有应检，单日最多 '+peak.count+' 人':short(peak.date)+'应检 '+peak.count+' 人':'这段时间没有应检人员';
   const foot='<div class="mini-foot"><span>'+hint+'</span>'+
      btn('area','工作日程'+icon('next'),'data-area="schedule" data-date="'+(selected||days[0].date)+'"','mini-route')+'</div>';
   return '<section class="mini-calendar" aria-label="按应检日期筛选">'+header+
     '<div class="mini-days">'+week+'<i aria-hidden="true"></i>'.repeat(pad)+cells+'</div>'+foot+'</section>';
 }
 function marker(){
  const active=document.querySelector('.harbor-tab[aria-pressed=true]');
  return active?.getBoundingClientRect();
 }
 function slide(from,el){
  if(el?.closest?.('.inbox-title'))return; // The live segmented control animates in place.
  if(!from||!el?.animate||matchMedia('(prefers-reduced-motion: reduce)').matches)return;
  const to=el.getBoundingClientRect(),dx=from.left-to.left;
  if(!to.width||Math.abs(dx)<1)return;
  const frames=[{transform:'translateX('+dx+'px) scaleX('+(from.width/to.width)+')'},{transform:'translateX(0) scaleX(1)'}];
  try{el.animate(frames,{duration:200,easing:'cubic-bezier(.2,.74,.25,1)',pseudoElement:'::after'});}
  catch{/* Selection stays visible without pseudo-element animation. */}
 }
 function connect(onScope,onOwner,onScroll){
  const owner=document.querySelector('#owner-filter'),list=document.querySelector('#workbench-list');
  if(owner)owner.onchange=()=>onOwner(owner.value);
  if(list)list.onscroll=()=>onScroll(list.scrollTop);
  const filter=document.querySelector('#deadline-filter');
  if(filter)filter.addEventListener('change',()=>{
   onScope(filter.value);
  });
 }
 root.OHInbox=Object.freeze({reading,setReading,work,connect,fontMenu,layoutControl,marker,slide,dates});
})(globalThis);
