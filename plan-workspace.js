/* 由宿主提供现有会话和容器。不自建登录，不外发数据。 */
((g)=>{
'use strict';
const C=g.OHPlanCore;if(!C)return;
const H=v=>String(v??'').replace(/[&<>"']/g,x=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[x]));
// Match ordinary text independently of display spelling; identifiers and writes remain exact.
const findText=v=>String(v??'').normalize('NFKC').toLowerCase();
const states={all:'全部',open:'进行中',ended:'已结束待核对',upcoming:'未开始',complete:'全部已关联',unknown:'状态未知'};
const field={code:'工号',name:'姓名',department:'部门',job:'岗位',status:'任职状态'};
const unit=p=>p?[p.department,p.job,p.status==='active'?'在岗':p.status==='inactive'?'离岗':'状态未留存'].join(' / '):'未留存';
const date=d=>C.date(d)?'<time datetime="'+d+'">'+d+'</time>':'未记录';
const type=id=>C.TYPES[id]||'未记录类型';
const examMarks={normal:'正常',review:'需复查',restriction:'岗位限制'};
function attachLabel(exam,due){
  const label=exam.exam_date+' · 记录 #'+exam.id+' · '+(exam.exam_date>due?'逾期补检':'按期实检');
  return typeof exam.outcome==='string'&&Object.hasOwn(examMarks,exam.outcome)?
    label+' · 管理标记：'+examMarks[exam.outcome]:label;
}
const attrs=(name,value)=>' '+name+'="'+H(value)+'"';
const opt=(id,label,current)=>'<option value="'+H(id)+'"'+(id===current?' selected':'')+'>'+H(label)+'</option>';
const b=(label,action,attr='',primary=false)=>'<button type="button" class="pw-button'+(primary?' pw-primary':'')+'" data-pw="'+action+'" '+attr+'>'+H(label)+'</button>';
const arrow='<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><path d="M9 6l6 6-6 6"/></svg>';
const header=(sub,title,details='')=>'<div><p class="pw-crumb">'+H(sub)+'</p><h1 id="pw-heading" tabindex="-1">'+H(title)+'</h1>'+details+'</div>';
const msg=(message,issue)=>message?'<p class="pw-message" role="status" id="pw-message" tabindex="-1"'+
  (issue==='members'?' data-pw-members-required':issue==='title'?' data-pw-title-required':'')+'>'+H(message)+'</p>':'';
const mark=s=>'<span class="pw-mark" data-stage="'+s+'">'+H(states[s])+'</span>';
const plural=(n,label)=>H(n)+' '+label;
const ROSTER_PAGE=60;
const PLAN_PAGE=10;
// A single in-memory linked-record return, never a portable navigation state.
const suspendedPicks=new WeakMap();
const planOrders={newest:'最新创建',deadline:'截止日优先',pending:'待关联人数优先'};
const planStages=['all','open','ended','upcoming','complete'];
const atPage=(all,want)=>{
  const pages=Math.max(1,Math.ceil(all.length/ROSTER_PAGE));
  const page=Math.min(pages-1,Math.max(0,Number.isSafeInteger(want)?want:0));
  const offset=page*ROSTER_PAGE;
  return {page,pages,offset,total:all.length,rows:all.slice(offset,offset+ROSTER_PAGE)};
};
const pagerNote=w=>w.total?'第 '+(w.page+1)+' / '+w.pages+' 页 · '+(w.offset+1)+'–'+(w.offset+w.rows.length)+' / '+w.total+' 人':'无匹配人员';
// Keep the page number attached to the first focused row, even when the pager is rebuilt.
const pageHint=(w,i,key)=>i===0&&w.pages>1?' aria-describedby="pw-'+key+'-page-status"':'';
const pager=(key,desc,w)=>'<nav class="pw-pagination" aria-label="'+desc+'">'+
  b('上一页',key+'-prev','id="pw-'+key+'-prev" aria-label="上一页，'+desc+'" '+(w.page?'':'disabled'))+
  '<span id="pw-'+key+'-page-status" role="status" tabindex="-1">'+pagerNote(w)+'</span>'+
  b('下一页',key+'-next','id="pw-'+key+'-next" aria-label="下一页，'+desc+'" '+(w.page+1<w.pages?'':'disabled'))+'</nav>';
function mountPlanWorkspace({root,getSnapshot,request,onSnapshot=()=>{},onAuthLost=()=>{},openExam,openEmployee,registerExam,registrationReceipts=new Map(),renderAudit,returnEmployeePlan=null,onReturnEmployee,returnWorkbenchPlan=null,initialPlanId=0,initialNavigation=null,initialArrange=null,initialEmployee=0,day=C.today}){
  const state={view:initialPlanId?'detail':'list',planId:C.validId(initialPlanId),member:0,stage:'all',query:'',peopleQuery:'',department:'',page:0,pickPage:0,previewPage:0,detailPage:0,notice:'',cancelDraft:false};
  if(initialNavigation){
    state.stage=Object.hasOwn(states,initialNavigation.stage)?initialNavigation.stage:'all';
    state.query=typeof initialNavigation.query==='string'?initialNavigation.query.slice(0,100):'';
    const initial=C.validId(initialNavigation.planId);
    if(initialNavigation.view==='detail'&&initial){state.view='detail';state.planId=initial;state.detailPage=Number.isSafeInteger(initialNavigation.detailPage)?initialNavigation.detailPage:0;}
    else if(initialNavigation.view==='list')state.view='list';
  }
  let dead=false,quiet=false,painted='',rosterSource=null,sortedRoster=[],departments=[],filtered=null,pendingRegistration=null,readingRegistration=null;
  let dueExpanded=initialNavigation?.dueExpanded===true,shownAttachmentReview=null;
  let order=Object.hasOwn(planOrders,initialNavigation?.order)?initialNavigation.order:'newest';
  let listPage=Number.isSafeInteger(initialNavigation?.listPage)?Math.max(0,initialNavigation.listPage):0;
  const savedListOrigin=state.view==='detail'&&initialNavigation?.listOrigin?.id===state.planId?initialNavigation.listOrigin:null;
  let listOrigin=savedListOrigin,listDay='';
  const $=s=>root.querySelector(s),users=()=>getSnapshot()||{},admin=()=>C.admin(users()),cur=()=>C.planFrom(users(),state.planId);
  const run=C.createPlanWorkflow({getSnapshot:users,request,onSnapshot,onAuthLost,day,onChange(m){
    if(dead||quiet)return;
    if(['committed','existing'].includes(m.phase)){
      state.planId=m.planId;state.notice=m.message;state.view='detail';paint('member');
    }else if(m.phase==='invalid'){state.view='list';state.notice=m.message;paint();}
    else paint(m.message&&m.phase==='edit'&&m.previewIssue==='title'?'#pw-title':m.message?'#pw-message':null);
  }});
  const model=()=>run.model(),mute=fn=>{quiet=true;try{return fn();}finally{quiet=false;}};
  const view=(screen,target,reopenReasons=false)=>{if(screen!=='attach')pendingRegistration=null;state.view=screen;paint(target||'#pw-heading',reopenReasons);};
  const nameMap=()=>new Map((users().employees||[]).map(p=>[p.id,p]));
  function focus(target){$(target)?.focus();}
  let arranger=null,arrangeReturn=null,verifyArrangement=null,arrangedDates=null;
  const mountArranger=(seed,restore,restoreSelection)=>g.OHPlanArrange.create({seed,restore,restoreSelection,getSnapshot:users,day,ui:{H,b,attrs,opt,header,date}});
  const sameArrangerAccount=(a,b)=>!!a&&!!b&&a.username===b.username&&a.department===b.department&&!!a.enterprise===!!b.enterprise;
  const priorArrange=initialNavigation?.arrangeReturn;
  // The host may remount this view after opening an employee or linked exam.
  // Carry the filters only for this plan and the same administrator's scope.
  if(state.view==='detail'&&priorArrange?.planId===state.planId&&priorArrange.scope&&
      g.OHPlanArrange?.ready(users())&&sameArrangerAccount(priorArrange.user,users().user)){
    arranger=mountArranger(null,priorArrange.scope);
    arrangeReturn={planId:state.planId,reasonsOpen:priorArrange.reasonsOpen===true};
  }
  const parked=suspendedPicks.get(initialNavigation);
  if(parked){
    suspendedPicks.delete(initialNavigation);
    if(!initialArrange&&!arranger&&g.OHPlanArrange?.ready(users())&&sameArrangerAccount(parked.user,users().user))
      arranger=mountArranger(null,parked.scope,parked.selected);
  }
  function beginArrange(seed){
    if(!g.OHPlanArrange?.ready(users())||run.busy())return false;
    if(seed||!arranger?.accessible())arranger=mountArranger(seed);
    arrangeReturn=null;state.view='arrange';state.notice='';state.planId=0;
    return true;
  }
  if(initialArrange&&typeof initialArrange==='object')beginArrange(initialArrange);
  const newPlan=()=>'<div class="pw-start-tools">'+
    (g.OHPlanArrange?b(arranger?.count()?'继续编排 · 已选 '+arranger.count()+' 人':'按应检日编排','arrange','id="pw-arrange"'):'')+
    b('新建应检计划','create','id="pw-new"',true)+'</div>';
  function startDraft(draft=null){
    if(!mute(()=>run.beginCreate()))return false;
    verifyArrangement=draft?.verify||null;
    arrangedDates=draft?.dates||null;
    if(draft)mute(()=>{
      for(const [key,value] of Object.entries(draft.header))run.editHeader(key,value);
      run.pick(draft.ids);
      arranger?.action('pa-none');
    });
    state.peopleQuery=state.department=state.notice='';
    state.page=state.pickPage=state.previewPage=0;state.cancelDraft=false;
    view('create');
    return true;
  }
  // Read the same all-departments calendar as the workbench. The calendar
  // deliberately contains only counts, so join names only in this view.
  function comingChecks(source){
    const ledger=g.OHMonitoringLedger,today=listDay;
    if(!C.date(today)||!ledger?.buildSnapshot||!ledger.hasRecord||!g.OHRoute?.calendar)return null;
    const snapshot=ledger.buildSnapshot(source,{today,department:''});
    const calendar=g.OHRoute.calendar(source,snapshot);
    if(!calendar)return null;
    const latest=new Map(),groups=new Map(calendar.filter(d=>d.count).map(d=>[d.date,[]]));
    for(const exam of source.exams){
      const id=String(exam.employee_id);
      if(!ledger.hasRecord(snapshot,'employees','soon',id))continue;
      const current=latest.get(id);
      if(!current||exam.exam_date>current.exam_date||
        (exam.exam_date===current.exam_date&&Number(exam.id)>Number(current.id)))latest.set(id,exam);
    }
    for(const who of source.employees){
      const exam=latest.get(String(who.id));
      if(exam)groups.get(exam.next_due)?.push({who,exam});
    }
    if(calendar.some(d=>(groups.get(d.date)?.length||0)!==d.count))return null;
    const checks=snapshot.panels.checks;
    return {today,through:snapshot.through,groups,checks,total:latest.size};
  }
  function reminderTable(groups,today){
    const rows=groups.map(([due,people])=>{
      const weekday=due===today?'今天':'周'+'日一二三四五六'[new Date(due).getUTCDay()];
      const head='<th scope="row">'+date(due)+'<span>'+weekday+'</span></th>';
      return '<tbody>'+people.map(({who,exam})=>{
        const employeeId=C.validId(who.id),examId=C.validId(exam.id);
        const name=who.name||who.code||'姓名未记录';
        const person=employeeId&&typeof openEmployee==='function'?
          b(name,'person','data-id="'+employeeId+'" id="pw-due-person-'+employeeId+'" class-mask="link"'+attrs('aria-label','查看员工档案，'+name+'，'+(who.code||''))):H(name);
        const record=examId&&typeof openExam==='function'?
          b(exam.exam_date,'exam','data-id="'+examId+'" class-mask="link"'+attrs('aria-label','查看'+name+'的检查记录，'+exam.exam_date)):date(exam.exam_date);
        return '<tr>'+head+'<td class="pw-due-person">'+person+'<small>'+H(who.code)+'</small></td>'+
          '<td class="pw-due-unit">'+H([who.department,who.job].filter(Boolean).join(' / ')||'未记录')+'</td>'+
          '<td class="pw-due-record"><span>最近检查</span>'+record+'</td></tr>';
      }).join('')+'</tbody>';
    }).join('');
    return '<table class="pw-due-table" aria-label="按应检日期分组的提醒"><thead><tr><th scope="col">应检日期</th><th scope="col">员工</th>'+
      '<th scope="col">部门 / 岗位</th><th scope="col">最近检查</th></tr></thead>'+rows+'</table>';
  }
  function reminders(source){
    const due=comingChecks(source);
    const count=due?'<span>'+due.total+' 人</span>':'';
    const range=due?'<p>'+date(due.today)+' 至 '+date(due.through)+'</p>':'';
    const head='<section class="pw-due" aria-labelledby="pw-due-title"><div class="pw-due-head"><h2 id="pw-due-title">近期应检提醒'+count+'</h2>'+range+'</div>';
    if(!due)return head+'<p class="pw-due-note" role="status">应检提醒暂不可用，请刷新后重试。</p></section>';
    if(!due.total){
      const missing=due.checks.rows.find(row=>row.bucket==='missing')?.count;
      const reason=!due.checks.total?'当前范围暂无在岗员工。':missing===due.checks.total?'在岗员工暂无可见的检查记录。':'在岗员工最近的检查记录中，没有落在此期间的下次检查日期。';
      return head+'<p class="pw-due-note">'+reason+'</p></section>';
    }
    const note='<p class="pw-due-note">按当前可见的在岗员工最近一次检查记录中的下次检查日期列出。提醒名单不会自动加入计划。</p>';
    const visible=[],extra=[];
    let left=10;
    for(const [day,people] of due.groups){
      if(left)visible.push([day,people.slice(0,left)]);
      if(people.length>left)extra.push([day,people.slice(left)]);
      left=Math.max(0,left-people.length);
    }
    const more=extra.length?'<details id="pw-due-more"'+(dueExpanded?' open':'')+'><summary>其余 '+(due.total-10)+' 人</summary>'+
      reminderTable(extra,due.today)+'</details>':'';
    return head+note+reminderTable(visible,due.today)+more+'</section>';
  }
  function firstPlan(source,canCreate){
    const guidance=!admin()?'管理员创建计划后，你可以在这里查看应检名单和检查进度。':
      !Array.isArray(source.employees)?'员工档案暂不可用，无法新建计划。':
      !source.employees?.length?'请先在员工档案中新增或导入人员，再安排检查。':
      !canCreate?'当前服务无法核对员工档案版本，暂时不能新建计划。':
      '新建计划时可选定检查日期和人员，确认名单后即可跟踪进度。';
    return '<section class="pw-first" aria-labelledby="pw-first-title">'+
      '<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.55" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="5" width="18" height="16" rx="2"/><path d="M7 3v4m10-4v4M3 10h18M7 14h2m3 0h2m-7 3h2"/></svg>'+
      '<h2 id="pw-first-title">当前范围暂无应检计划</h2><p>'+guidance+'</p></section>'+reminders(source);
  }
  function exactPlanReference(){
    return /^#\s*([0-9]+)$/u.exec(state.query.normalize('NFKC').trim())?.[1].replace(/^0+(?=[0-9])/u,'')??null;
  }
  function outsidePlanStage(reference,plans){
    return reference!==null&&state.stage!=='all'&&
      plans.some(p=>String(p.id)===reference&&C.pendingFilter(p,listDay)!==state.stage);
  }
  function lines(returnId=0){
    const q=findText(state.query).trim(),reference=exactPlanReference(),names=nameMap(),plans=users().plans||[];
    const exactPlan=p=>reference!==null&&String(p.id)===reference;
    const memberIds=new Set(reference===null?[]:[...names.values()].filter(p=>findText(p.code)===q).map(p=>p.id));
    const memberPlans=new Set(memberIds.size?plans.filter(p=>p.members.some(m=>memberIds.has(m.employee_id))).map(p=>p.id):[]);
    const rows=plans.filter(p=>{
      if(state.stage!=='all'&&C.pendingFilter(p,listDay)!==state.stage)return false;
      if(!q)return true;
      if(reference!==null)return exactPlan(p)||memberPlans.has(p.id);
      return findText(p.title).includes(q)||p.members.some(m=>[names.get(m.employee_id)?.code,names.get(m.employee_id)?.name].some(x=>findText(x).includes(q)));
    });
    if(!rows.length&&outsidePlanStage(reference,plans))return '<div class="pw-no-results"><p role="status">当前状态筛选下没有这个编号的计划。</p>'+
      b('查看全部状态，保留编号','show-all-matching','id="pw-show-all-matching"')+' '+b('重置筛选','reset-filters')+'</div>';
    if(!rows.length)return '<div class="pw-no-results"><p role="status">没有符合条件的计划。</p>'+b('重置筛选','reset-filters')+'</div>';
    rows.sort((a,b)=>{
      const exactFirst=Number(exactPlan(b))-Number(exactPlan(a));
      if(exactFirst)return exactFirst;
      if(order==='deadline')return a.due_on.localeCompare(b.due_on)||b.id-a.id;
      if(order==='pending')return (b.total-b.completed)-(a.total-a.completed)||b.id-a.id;
      return b.id-a.id;
    });
    // An exact return can move pages after a refresh, but only within the current results.
    const returnIndex=returnId?rows.findIndex(p=>p.id===returnId):-1;
    if(returnIndex>=0)listPage=Math.floor(returnIndex/PLAN_PAGE);
    const pages=Math.ceil(rows.length/PLAN_PAGE);
    listPage=Math.min(pages-1,Math.max(0,listPage));
    const navigation=pages<2?'':'<nav class="pw-pagination" aria-label="计划分页">'+
      b('上一页','list-prev',listPage?'':'disabled')+'<span role="status">共 '+rows.length+' 项 · 第 '+(listPage+1)+' / '+pages+' 页</span>'+
      b('下一页','list-next',listPage+1<pages?'':'disabled')+'</nav>';
    const showMatches=rows.some(p=>memberPlans.has(p.id));
    const matchHint=showMatches&&outsidePlanStage(reference,plans)?'<p class="pw-sub">当前状态未显示该计划编号，下方按成员工号匹配。 '+
      b('查看全部状态，保留编号','show-all-matching','id="pw-show-all-matching"')+'</p>':'';
    const matchLabel=p=>!showMatches?'':exactPlan(p)?(memberPlans.has(p.id)?' · 计划编号及成员工号均匹配':' · 匹配计划编号'):' · 匹配成员工号';
    return matchHint+'<div class="pw-line pw-labels" aria-hidden="true"><span>计划 / 类型</span><span>执行期</span><span>关联实检 / 冻结应检</span><span>按期 / 逾期补检</span><span></span></div><ul class="pw-plans">'+
      rows.slice(listPage*PLAN_PAGE,(listPage+1)*PLAN_PAGE).map(p=>'<li><button type="button" class="pw-line pw-plan" id="pw-open-'+p.id+'" data-pw="detail" data-id="'+p.id+'"><span class="pw-name"><strong>'+H(p.title)+'</strong><small>#'+p.id+' · '+H(type(p.exam_type))+' '+mark(C.pendingFilter(p,listDay))+matchLabel(p)+'</small></span>'+
      '<span class="pw-period">'+date(p.start_on)+' 至 '+date(p.due_on)+'</span>'+(p.total===0?'<span class="pw-tally"><small>无冻结应检人员</small></span>':'<span class="pw-tally" aria-label="已关联实检 '+p.completed+' 人，冻结应检 '+p.total+' 人"><progress aria-hidden="true" max="'+Number(p.total)+'" value="'+Number(p.completed)+'"></progress><strong>'+H(p.completed)+'</strong> / '+H(p.total)+(p.total>p.completed?'<small class="pw-left">'+(p.total-p.completed)+' 待关联</small>':'')+'</span>')+
      '<span class="pw-outcome">'+(Object.hasOwn(p,'late_completed')?H(p.completed_on_time)+' 按期 · '+H(p.late_completed)+' 逾期补检':'当前服务未拆分')+'</span><span class="pw-arrow">'+arrow+'</span></button></li>').join('')+'</ul>'+navigation;
  }
  function list(returnId=0){
    listDay=day();
    const dateHint='<aside class="date-refresh" data-pw-list-date hidden><span>北京时间日期已变化，当前列表与应检提醒仍按 '+date(listDay)+' 显示。</span>'+
      b('按今天显示','today-list')+'</aside>';
    const source=users(), total={all:source.plans?.length||0};
    const canCreate=admin()&&C.capable(source)&&Array.isArray(source.employees)&&source.employees.length>0;
    if(Array.isArray(source.plans)&&!total.all){
      return '<header class="pw-head">'+header('监护业务 / 应检计划','应检计划')+(canCreate?newPlan():'')+'</header>'+msg(state.notice)+dateHint+firstPlan(source,canCreate);
    }
    for(const x of ['open','ended','upcoming','complete','unknown'])total[x]=0;
    source.plans?.forEach(p=>total[C.pendingFilter(p,listDay)]++);
    return '<header class="pw-head">'+header('监护业务 / 应检计划','应检计划')+
      (canCreate&&Array.isArray(source.plans)?newPlan():'')+'</header>'+
      msg(state.notice)+dateHint+(Array.isArray(source.plans)?'<div class="pw-tools pw-list-tools"><div class="pw-filters" role="group" aria-label="计划状态筛选">'+planStages.map(x=>
      b(states[x]+' '+total[x],'filter','id="pw-filter-'+x+'" data-id="'+x+'" aria-pressed="'+(x===state.stage)+'"')).join('')+
      '</div><select aria-label="计划状态筛选" id="pw-stage">'+planStages.map(x=>opt(x,states[x]+' · '+total[x],state.stage)).join('')+'</select>'+
      '<select aria-label="计划排序" id="pw-order">'+Object.entries(planOrders).map(([id,label])=>opt(id,label,order)).join('')+'</select>'+
      '<label class="pw-search"><span class="pw-sr">搜索计划</span><input type="search" id="pw-query" maxlength="100" placeholder="计划、员工、工号或 #编号" aria-describedby="pw-query-hint"'+attrs('value',state.query)+'></label><span id="pw-query-hint" class="pw-sr">输入 #编号精确找计划。当前状态筛选仍然适用。</span></div>'+
      '<div class="pw-ledger" id="pw-results">'+lines(returnId)+'</div>':'<p class="pw-empty">当前服务尚未返回应检计划资料。</p>')+
      '<details class="pw-method"><summary>检查进度如何计算？</summary><p class="pw-sub">按人统计。只计算已关联的检查记录。逾期补检计入累计实检，按期实检只统计截止日及之前的检查。</p></details>'+reminders(source);
  }
  function metrics(p){
    const hasLate=Object.hasOwn(p,'late_completed'), hasRoster=p.total!==0;
    return '<dl class="pw-metrics"><div><dt>冻结应检</dt><dd>'+p.total+' <small>人</small></dd></div><div><dt>已关联实检</dt><dd>'+(hasRoster?p.completed+' <small>/ '+p.total+'</small>':'—')+'</dd></div><div><dt>按期实检</dt><dd>'+(!hasRoster?'—':hasLate?p.completed_on_time+' <small>/ '+p.total+'</small>':'未拆分')+'</dd></div>'+
    '<div><dt>逾期补检</dt><dd>'+(hasLate?plural(p.late_completed,'人'):'未拆分')+'</dd></div></dl>';
  }
  function detail(){
    const p=cur(),names=nameMap(),records=new Map((users().exams||[]).map(e=>[e.id,e]));
    const contextual=p?.id===returnEmployeePlan&&typeof onReturnEmployee==='function';
    const back=arrangeReturn?.planId===state.planId&&arranger?.accessible()?
      b('← 返回原编排','pa-return-existing','id="pa-return-existing"'):contextual?b('返回原员工档案','return-employee'):
      b(p?.id===returnWorkbenchPlan?'查看计划列表':'← 返回计划列表','back-list','id="pw-detail-back"');
    if(!p)return back+'<header class="pw-head">'+header('应检安排','未读取到此计划')+'</header>'+msg(state.notice);
    const hasRoster=p.total!==0, window=atPage(p.members,state.detailPage);state.detailPage=window.page;
    const rows=window.rows.map((m,i)=>{
      const who=names.get(m.employee_id),actual=records.get(m.exam_id),frozen=m.at_freeze;
      const changed=who&&(!frozen||['department','job','status'].some(k=>frozen[k]!==who[k]));
      const title=who?who.name+' · '+who.code:'员工 #'+m.employee_id;
      const person=who&&typeof openEmployee==='function'?b(title,'person','data-id="'+who.id+'" id="pw-member-'+m.employee_id+'" class-mask="link"'+pageHint(window,i,'member')):'<strong tabindex="-1" id="pw-member-'+m.employee_id+'"'+pageHint(window,i,'member')+'>'+H(title)+'</strong>';
      const opensExam=actual&&typeof openExam==='function';
      const link=opensExam?b('查看实检 #'+actual.id,'exam',attrs('data-id',actual.id)+' class-mask="link"'):actual?date(actual.exam_date):m.exam_id?'实检记录未读取':'待关联';
      return '<li class="pw-member"><div class="pw-person">'+person+'</div><div class="pw-freeze"><span>冻结档案：</span> '+H(unit(frozen))+
        (changed?'<p class="pw-sub">档案现值：'+H(unit(who))+'</p>':'')+'</div><div class="pw-exam">'+link+
        (m.exam_id?'<p class="pw-sub">'+(opensExam?date(actual.exam_date)+' · ':'')+(m.late===true?'逾期补检':m.late===false?'按期实检':'未留存时间口径')+'</p>':'')+'</div><div class="pw-link">'+
        (!m.exam_id&&who&&admin()?b(registrationFor(p.id,who.id)?'重读已登记的实检':p.start_on>day()?'查看安排':C.eligibleRecords(users(),p,who.id,day()).length?'关联实检':'登记检查结果','attach','data-id="'+who.id+'" id="pw-attach-'+who.id+'"'):
          actual&&who&&C.correctionCapable(users())&&C.version(actual._revision)&&C.version(who._revision)?
          b('纠正误关联','detach','data-id="'+who.id+'" id="pw-detach-'+who.id+'"'+attrs('aria-label','纠正'+title+'的误关联实检 #'+actual.id)):'')+'</div></li>';
    }).join('');
    return back+'<header class="pw-head">'+header('计划 #'+p.id+(hasRoster?' · 名单已冻结':''),p.title,'<p class="pw-sub">'+H(type(p.exam_type))+' · '+date(p.start_on)+' 至 '+date(p.due_on)+'</p>')+mark(C.pendingFilter(p,day()))+'</header>'+msg(state.notice)+metrics(p)+
      (hasRoster?'<p class="pw-sub">这里只统计已关联到本计划的检查。待关联不表示尚未检查；逾期补检不计入按期实检。</p>':'')+
      (admin()&&typeof renderAudit==='function'?renderAudit(users(),'plans',p.id):'')+
      '<section class="pw-section" aria-labelledby="pw-member-title"><h2 id="pw-member-title">冻结应检名单</h2>'+
      (!hasRoster?'<p class="pw-sub pw-note">无冻结应检人员，不计算检查进度。</p>':'<p class="pw-sub pw-note">名单按员工 ID 冻结。姓名与工号显示档案现值；冻结岗位、部门和在离岗状态不代表个人接触史或实检时岗位。</p>'+
      '<div class="pw-ledger"><div class="pw-member pw-labels" aria-hidden="true"><span>现姓名 / 工号</span><span>冻结部门与岗位</span><span>实检记录</span><span></span></div><ul class="pw-roster">'+rows+'</ul></div>'+
      (window.pages>1?pager('member','冻结应检名单',window):''))+'</section>';
  }
  function visible(m){
    if(m.roster!==rosterSource){
      rosterSource=m.roster;sortedRoster=[...m.roster.values()].sort((a,b)=>{
        if(arrangedDates){
          const first=arrangedDates.get(a.id)||'',second=arrangedDates.get(b.id)||'';
          const order=Number(Boolean(second))-Number(Boolean(first))||first.localeCompare(second);
          if(order)return order;
        }
        return a.code.localeCompare(b.code,'zh-CN');
      });
      departments=[...new Set(sortedRoster.map(x=>x.department))].sort((a,b)=>a.localeCompare(b,'zh-CN'));filtered=null;
    }
    const query=findText(state.peopleQuery).trim(), dept=state.department.trim();
    if(!filtered||filtered.query!==query||filtered.dept!==dept){
      filtered={query,dept,rows:!query&&!dept?sortedRoster:sortedRoster.filter(p=>(!dept||p.department===dept)&&
        (!query||[p.code,p.name,p.job].some(x=>findText(x).includes(query))))};
    }
    return filtered.rows;
  }
  function pickWindow(){const w=atPage(visible(model()),state.pickPage);state.pickPage=w.page;return w;}
  function pickList(w){
    const due=p=>arrangedDates?.has(p.id)?' · 编排时应检 '+H(arrangedDates.get(p.id)):'';
    const ids=new Set(model().ids);return w.rows.map((p,i)=>'<label class="pw-pick"><input type="checkbox" name="pick" value="'+p.id+'"'+pageHint(w,i,'pick')+(ids.has(p.id)?' checked':'')+'><span><strong>'+H(p.name)+' · '+H(p.code)+'</strong><small>'+H(unit(p))+due(p)+'</small></span></label>').join('')||'<p class="pw-empty">该筛选没有人员。未清除其他已选人员。</p>';
  }
  function selected(w){
    const ids=new Set(model().ids),current=w.rows.reduce((n,p)=>n+Number(ids.has(p.id)),0);
    return '全名单已选 '+ids.size+' 人 · 本页已选 '+current+' 人';
  }
  function deptControl(){
    if(departments.length>60)return '<label><span class="pw-sr">按完整部门名称精确筛人</span><input type="search" id="pw-dept" maxlength="80" placeholder="部门全名（精确筛选）"'+attrs('value',state.department)+'></label>';
    const collision=departments.includes('全部部门');
    return '<label><span class="pw-sr">按部门筛人</span><select id="pw-dept">'+
      opt('',collision?'全部部门（不筛选）':'全部部门',state.department)+
      departments.map(x=>opt(x,collision?'部门：'+x:x,state.department)).join('')+
      (state.department&&!departments.includes(state.department)?opt(state.department,state.department+'（当前无人员）',state.department):'')+'</select></label>';
  }
  function create(){
    const m=model();
    if(m.kind!=='create'||!admin())return list();
    const {header:h,phase}=m;
    const editing=phase==='edit', review=['drift','uncertain','reading','comparison'].includes(phase);
    const duplicate=['duplicate','reading-duplicate'].includes(phase);
    const flags=[editing,review,!editing&&!review].map((on,i)=>'<li'+(on?' aria-current="step"':'')+'>'+['01 设定范围','02 核对档案','03 确认冻结'][i]+'</li>').join('');
    if(state.cancelDraft){
      const existing=state.cancelDraft.duplicatePlanId;
      return '<header class="pw-head">'+header('应检安排',existing?'放弃草稿，查看已有计划？':'离开计划草稿？')+'</header>'+
        msg(m.phase==='uncertain'?'写入结果尚未确认。离开后请到计划列表核对，不要重复创建。':'标题、日期和选择人员尚未保存。离开后无法恢复本页输入。')+
        '<div class="pw-actions">'+b('继续核对','cancel-exit','id="pw-keep"',true)+
        b(existing?'放弃草稿并查看计划 #'+existing:'离开草稿','discard-create','id="pw-discard"')+'</div>';
    }
    const instruction=arrangedDates&&editing?'已按应检日带入 '+arrangedDates.size+' 人，排在名单前面。可调整日期、名称和人员后再预览。':'先选人，预览核对，最后确认冻结。';
    // One heading across named review and the saved plan. A draft, pending
    // request or uncertain receipt must never display a guessed plan number.
    const heading=editing?'新建应检计划':h.title.trim()||'新建应检计划';
    const stage=editing?'应检安排 · 草稿':phase==='saving'?'冻结提交中 · 等待服务回执':
      phase==='uncertain'||m.writeUncertain===true?'冻结结果待确认':phase==='checking'?'提交前核对应检记录':
      duplicate?'草稿 · 同名计划待核对':review?'草稿 · 核对人员档案':'草稿 · 待确认冻结';
    const overview=editing?instruction:H(type(h.exam_type))+' · '+date(h.start_on)+' 至 '+date(h.due_on);
    const base=b('← 返回计划列表','quit-create','id="pw-quit"'+(run.busy()?' disabled':''))+
      '<header class="pw-head">'+header(stage,heading,'<p class="pw-sub">'+overview+'</p>')+'</header><ol class="pw-steps" aria-label="新建计划步骤">'+flags+'</ol>'+msg(m.message,m.previewIssue);
    if(editing){
      const w=pickWindow();
      return base+'<form id="pw-create-form" autocomplete="off"><section class="pw-panel"><h2>计划范围</h2><div class="pw-fields">'+
        '<label>计划名称<input id="pw-title" name="title" required'+(m.message&&m.previewIssue==='title'?' aria-invalid="true" aria-describedby="pw-message"':'')+attrs('value',h.title)+'></label>'+
        '<label>检查类型<select id="pw-type" name="exam_type">'+Object.entries(C.TYPES).map(([id,l])=>opt(id,l,h.exam_type)).join('')+'</select></label>'+
        '<label>计划开始<input id="pw-start" name="start_on" type="date" required'+attrs('value',h.start_on)+'></label>'+
        '<label>计划截止<input id="pw-end" name="due_on" type="date" required'+attrs('value',h.due_on)+attrs('min',h.start_on)+'></label></div></section>'+
        '<section class="pw-panel"><h2>选择应检人员</h2><div class="pw-tools"><label class="pw-search"><span class="pw-sr">搜索应检人员</span><input id="pw-person-query" type="search" maxlength="100" placeholder="姓名、工号或岗位"'+attrs('value',state.peopleQuery)+'></label>'+
        deptControl()+
        b('全选筛选结果 · '+w.total+' 人','pick-visible','id="pw-pick-visible" '+(w.total?'':'disabled'))+
        b('全选本页 · '+w.rows.length+' 人','pick-page','id="pw-pick-page" '+(w.rows.length?'':'disabled'))+
        b('清空所有选择','clear','id="pw-clear" '+(m.ids.length?'':'disabled'))+'</div>'+
        '<div class="pw-create-summary"><p class="pw-selected" id="pw-selection" tabindex="-1" aria-live="polite">'+selected(w)+'</p>'+
        '<button class="pw-button pw-primary" type="submit">预览冻结名单</button></div>'+
        '<div class="pw-picks" id="pw-picks">'+pickList(w)+'</div><div id="pw-picker-nav">'+pager('pick','选择应检人员',w)+'</div></section></form>';
    }
    if(review){
      const diff=m.compare?.diff||[], pages=Math.max(1,Math.ceil(diff.length/10));state.page=Math.min(pages-1,state.page);
      const groups=diff.slice(state.page*10,(state.page+1)*10).map(d=>'<li><h3>'+H(d.fresh.name)+' · '+H(d.fresh.code)+'</h3><p class="pw-sub">'+
      H(d.fields.length?'变化：'+d.fields.map(k=>field[k]).join('、'):'可见值已恢复原样，但档案版本已变化。')+'</p><dl class="pw-diff"><div><dt>原核对档案</dt><dd>'+H(d.old?[d.old.name,d.old.code,unit(d.old)].join(' · '):'不可读')+'</dd></div>'+
      '<div><dt>最新档案</dt><dd>'+H([d.fresh.name,d.fresh.code,unit(d.fresh)].join(' · '))+'</dd></div></dl><label class="pw-check"><input data-review="'+d.id+'" type="checkbox"'+(m.checked.includes(d.id)?' checked':'')+'>已核对其最新档案</label></li>').join('');
      return base+'<section class="pw-panel"><h2>读取所选人员的新版本</h2><p class="pw-sub">已选 '+m.ids.length+' 人。此处只读取，不会自动冻结或关联。</p>'+b('读取最新档案','read-roster','id="pw-read" '+(run.busy()?'disabled':''))+
        (phase==='comparison'?(groups?'<ul class="pw-diffs" aria-label="档案差异">'+groups+'</ul>':'<p class="pw-sub">本次未查到所选档案版本变化。</p>')+
        (pages>1?'<div class="pw-tools">'+b('上一组','previous',state.page===0?'disabled':'')+' '+(state.page+1)+' / '+pages+' '+b('下一组','next',state.page+1>=pages?'disabled':'')+'</div>':'')+
        '<div class="pw-actions">'+b('采用核对后的版本','adopt','id="pw-adopt" '+(m.checked.length!==diff.length?'disabled':''),true)+'</div>':'')+'</section>';
    }
    const preview=atPage(m.ids,state.previewPage);state.previewPage=preview.page;
    return base+'<section class="pw-panel"><h2>冻结 '+m.ids.length+' 人之前核对</h2><ul class="pw-mini">'+
      preview.rows.map(id=>m.roster.get(id)).filter(Boolean).map((p,i)=>'<li'+(i===0&&preview.pages>1?' tabindex="-1"'+pageHint(preview,i,'preview'):'')+'><strong>'+H(p.name)+' · '+H(p.code)+'</strong><small>'+H(unit(p))+'</small></li>').join('')+'</ul>'+
      (preview.pages>1?pager('preview','冻结前预览名单',preview):'')+
      '<p class="pw-callout">服务会重新核对这些档案，再冻结部门、岗位、在离岗状态和名单。计划类型、时段及名单不会在此后更改。</p></section>'+
      (m.overlap?.length?'<section class="pw-conflicts"><h2>待检人员的执行期重叠</h2><ul>'+m.overlap.map(id=>{
        const other=C.planFrom(users(),id);
        return '<li>#'+H(id)+' '+(other?H(other.title)+' · '+date(other.start_on)+' 至 '+date(other.due_on):'其他窗口新建的计划')+'</li>';
      }).join('')+'</ul><p>同一条实检只能关联一份计划。若需要独立检查，请确认另建平行计划。</p></section>':'')+
      '<div class="pw-actions">'+b('返回调整','edit-back',run.busy()?'disabled':'')+
      (duplicate?b(phase==='reading-duplicate'?'读取中…':'读取已有计划','read-duplicate','id="pw-read-duplicate" '+(run.busy()?'disabled':''))+
        (m.duplicatePlanId?b('查看计划 #'+m.duplicatePlanId,'review-existing','id="pw-review-existing" data-id="'+m.duplicatePlanId+'"',true):''):
        b(phase==='checking'?'核对中…':run.busy()?'冻结提交中…':m.overlap?.length?'确认另建平行计划':'确认冻结名单','freeze','id="pw-freeze" '+(run.busy()?'disabled':''),true))+'</div>';
  }
  function attach(){
    shownAttachmentReview=null;
    const m=model(),p=cur(),who=nameMap().get(m.employeeId);
    if(!p||!who||!admin()||m.kind!=='attach')return detail();
    const code=typeof who.code==='string'?who.code.trim():'';
    const picked=run.selectedExam(), records=run.optionsForAttach();
    const linkedId=C.validId(C.memberFrom(p,m.employeeId)?.exam_id);
    const waiting=run.busy(), unclear=['recheck','uncertain','reading','unavailable'].includes(m.phase);
    let section,stageTitle='关联实检';
    if(registrationHere(pendingRegistration)){
      const saved=pendingRegistration;
      const reading=readingRegistration===saved;
      section='<p class="pw-message" role="status" id="pw-registered-pending" tabindex="-1">检查 #'+H(saved.examId)+' 已保存，尚未关联。'+
        (reading?'正在重新读取本次检查。':'暂未读到可核对的本次检查。请重读，不用再次登记。')+'</p>'+
        b('重读本次实检','read-registered','id="pw-read-registered" '+(reading?'disabled':''),true);
    }
    else if(unclear)section='<p class="pw-sub">读取时不会提交或重试关联。</p>'+b(m.phase==='recheck'?'读取最新检查':'读取现在的关联','read-attach','id="pw-read-attach" '+(waiting||m.phase==='unavailable'?'disabled':''),true);
    else if(linkedId&&!waiting&&m.phase==='choose'&&!m.attachUncertain&&
      sameRegistrationUser(users().user,m.user)){
      const linked=C.byId(users(),'exams',linkedId);
      stageTitle='此成员已关联实检';
      section='<p class="pw-sub" role="status">已读取到该成员的实检关联'+
        (linked?.employee_id===m.employeeId?'：检查 #'+H(linkedId):'')+'。返回冻结名单可核对，无需为本计划再次登记。</p>';
    }
    else if(users().capabilities?.planExamRevision!==true)section='<p class="pw-sub">当前服务无法核验检查版本。请用新版服务重新打开计划。</p>';
    else if(m.selectedExam&&!picked.ready&&!waiting&&!linkedId)section=
      '<p class="pw-callout" role="status">原选择已变化或无法核对，未提交关联。请按最新记录重新选择。</p>'+
      b('重新选择检查','reselect-exam','id="pw-reselect-exam"');
    else if(records.length){
      shownAttachmentReview=picked.ready?picked.reviewKey:null;
      section='<form id="pw-attach-form"><label>实际发生的检查<select id="pw-exam-select" required'+(waiting?' disabled':'')+'>'+
      opt(0,'请选择实际检查',m.selectedExam)+records.map(e=>opt(e.id,attachLabel(e,p.due_on),m.selectedExam)).join('')+'</select></label>'+
      (picked.late?'<p class="pw-callout">晚于截止日。只计入累计实检，不计入按期实检。</p><label class="pw-check"><input id="pw-confirm-late" type="checkbox" required'+
        (m.lateAcknowledgment?' checked':'')+(waiting?' disabled':'')+'>确认此项是逾期补检</label>':'')+
      (picked.ready?'<fieldset class="pw-attach-review"><legend>核对本次关联</legend>'+
        '<dl id="pw-attach-summary"><div><dt>应检计划</dt><dd>#'+H(p.id)+' · '+H(p.title)+'</dd></div>'+
        '<div><dt>应检员工</dt><dd>'+H(who.name)+(code?' · 工号 '+H(code):' · 员工 #'+H(who.id))+'</dd></div>'+
        '<div><dt>实检记录</dt><dd>检查 #'+H(picked.exam.id)+' · '+date(picked.exam.exam_date)+' · '+H(type(picked.exam.exam_type))+'</dd></div>'+
        '<div><dt>计入方式</dt><dd>'+H(picked.late?'逾期补检（仅计累计实检）':'按期实检（计累计及按期实检）')+'</dd></div></dl>'+
        '<p id="pw-attach-warning" class="pw-sub">关联成功后不能直接更换。'+(C.correctionCapable(users())?'如选错实检，须通过冻结名单的「纠正误关联」留痕解除后重新关联。':'当前账号不支持撤销实检关联。')+'</p>'+
        '<label class="pw-check"><input id="pw-confirm-attachment" type="checkbox" required aria-describedby="pw-attach-summary pw-attach-warning"'+
        (picked.confirmed?' checked':'')+(waiting?' disabled':'')+'>我已核对以上员工、计划和实检记录</label></fieldset>':
        '<p class="pw-sub pw-note">请先选择检查，再核对本次关联。保存后不能直接更换。</p>')+
      '<div class="pw-actions"><button class="pw-button pw-primary" type="submit"'+(waiting||!picked.confirmed||picked.late&&!m.lateAcknowledgment?' disabled':'')+'>'+
      (waiting?'正在关联…':'确认关联实检')+'</button></div></form>';
    }else{
      const asOf=day();
      const canRegister=typeof registerExam==='function'&&p.start_on<=asOf;
      const alreadyUsed=p.start_on<=asOf&&C.hasLinkedCompatibleRecord(users(),p,m.employeeId,asOf);
      if(canRegister&&!waiting&&!state.notice&&!m.message)stageTitle=alreadyUsed?'实检已计入其他计划':'先登记检查结果';
      section='<p class="pw-sub">'+(p.start_on>asOf?'计划尚未开始，不能关联未来检查。':
        alreadyUsed?'已有符合日期和类型的检查计入其他计划。同一次检查不要重复登记；只有确实另做了检查，才登记新结果。':
        '没有同一员工、同类型、在计划起日至今天且未被其他计划使用的检查。')+'</p>'+
        (canRegister?b(alreadyUsed?'登记另一次实际检查':'登记检查结果','register','id="pw-register"',true)+'<p class="pw-sub">保存后请核对检查编号，再确认关联到本计划。</p>':'');
    }
    return b('← 返回冻结名单','back-member',waiting?'disabled':'')+'<header class="pw-head">'+header('应检安排 / #'+p.id,stageTitle,'<p class="pw-sub">'+H(p.title)+'</p>')+'</header>'+
      '<dl class="pw-metrics"><div><dt>应检人员</dt><dd>'+H(who.name)+(code?' · 工号 '+H(code):'')+'</dd></div><div><dt>检查类型</dt><dd>'+H(type(p.exam_type))+'</dd></div><div><dt>计划开始</dt><dd>'+date(p.start_on)+'</dd></div><div><dt>计划截止</dt><dd>'+date(p.due_on)+'</dd></div></dl>'+
      msg(m.message||state.notice)+'<section class="pw-panel"><h2>核对与确认</h2>'+section+'</section>';
  }
  function detach(){
    const m=model();
    if(m.kind!=='detach'||!C.correctionCapable(users()))return detail();
    const waiting=run.busy(),review=m.review,needsRead=['recheck','uncertain','reading'].includes(m.phase);
    const valid=run.detachReady();
    const confirm=needsRead?
      '<p class="pw-sub">再次读取不会提交或重试纠正。核对现状与本记录日志后，才可重新发起。</p>'+
        b('读取当前关联','read-detach','id="pw-read-detach" '+(waiting?'disabled':''),true):
      !valid&&!waiting?
        '<p class="pw-callout">原计划或档案已变化，当前确认不可继续。请返回名单，刷新并核对。</p>':
      '<form id="pw-detach-form">'+
        '<label>纠正原因 <small>必填，1～160 字，仅模拟业务原因，不填健康信息</small>'+
        '<input id="pw-detach-reason" type="text" maxlength="160" required '+(waiting?'disabled':'')+attrs('value',m.reason)+'></label>'+
        '<label class="pw-check"><input id="pw-confirm-detach" type="checkbox" required'+
        (m.acknowledged?' checked':'')+(waiting?' disabled':'')+'>我已核对原实检编号，确认仅解除本计划关联</label>'+
        '<div class="pw-actions"><button class="pw-button pw-primary" type="submit"'+(waiting||!run.detachCanSubmit()?' disabled':'')+'>'+
        (waiting?'正在提交…':'确认解除误关联')+'</button></div></form>';
    return b(needsRead?'← 返回冻结名单（先核对）':'← 返回冻结名单','back-detach',waiting?'disabled':'')+
      '<header class="pw-head">'+header('应检安排 / #'+m.planId,'纠正误关联','<p class="pw-sub">'+H(review.title)+'</p>')+'</header>'+
      msg(m.message)+'<section class="pw-panel pw-detach-review"><h2>核对原关联</h2><dl id="pw-detach-summary">'+
      '<div><dt>应检计划</dt><dd>#'+m.planId+' · '+H(review.title)+'</dd></div>'+
      '<div><dt>冻结成员</dt><dd>员工 #'+m.employeeId+' · '+H(review.name)+' · '+H(review.code)+'</dd></div>'+
      '<div><dt>原实检记录</dt><dd>检查 #'+m.originalExam+' · '+date(review.day)+' · '+H(type(review.exam_type))+'</dd></div>'+
      '<div><dt>原计入方式</dt><dd>'+H(review.late===true?'逾期补检':review.late===false?'按期实检':'未留存时间口径')+'</dd></div></dl>'+
      '<p class="pw-callout">仅将该成员恢复为待关联。冻结人数不变，累计实检减少 1 人；'+
      (review.late===true?'逾期补检减少 1 人，按期人数不变。':'按期人数减少 1 人。')+
      '原检查、告知签收、处置任务和原日志均保留。纠正原因将写入本记录日志。解除后须重新核对正确实检，不会自动关联。</p>'+confirm+'</section>';
  }
  function paint(target,reopenReasons=false){
    if(dead)return;
    if(pendingRegistration&&!registrationHere(pendingRegistration))pendingRegistration=null;
    const previous=painted, focused=root.contains(document.activeElement)?document.activeElement.id:'';
    const reasonsOpen=previous==='arrange:'&&$('#pa-excluded')?.open;
    if(previous==='list:')dueExpanded=Boolean($('#pw-due-more')?.open);
    painted=state.view+':'+(['create','attach','detach'].includes(state.view)?model().phase:'');
    root.dataset.planView=state.view;
    const origin=target==='row'?listOrigin:null,user=users().user;
    if(target==='row')listOrigin=null;
    const restore=origin?.id===state.planId&&sameArrangerAccount(origin.user,user)&&origin.user.role===user.role;
    if(state.view==='detail'&&target==='member'){
      const index=cur()?.members.findIndex(m=>m.employee_id===state.member)??-1;
      if(index>=0)state.detailPage=Math.floor(index/ROSTER_PAGE);
    }
    root.innerHTML='<section class="pw-body" aria-label="应检计划工作区">'+(users().user?.department?'<p class="pilot-scope-note">人数与完成率仅统计本部门可见的冻结名单。调出人员和其他部门登记的检查不在此范围。</p>':'')+(state.view==='arrange'?arranger.render():state.view==='list'?list(restore?origin.id:0):state.view==='detail'?detail():state.view==='create'?create():state.view==='detach'?detach():attach())+'</section>';
    if((reasonsOpen||reopenReasons)&&$('#pa-excluded'))$('#pa-excluded').open=true;
    if(target==='member')focus(($('#pw-attach-'+state.member)?'#pw-attach-'+state.member:$('#pw-detach-'+state.member)?'#pw-detach-'+state.member:$('#pw-member-'+state.member)?'#pw-member-'+state.member:'#pw-heading'));
    else if(target==='row')focus((!origin||restore)&&$('#pw-open-'+state.planId)?'#pw-open-'+state.planId:'#pw-heading');
    else if(target){
      const next=$(target),planLink=target.startsWith('#pa-existing-plan-');
      focus(next&&!(planLink&&next.closest?.('details:not([open])'))?target:
        planLink&&$('#pa-show-existing-plans')?'#pa-show-existing-plans':'#pw-heading');
    }
    else if(previous!==painted)focus('#pw-heading');
    else if(focused){
      if($('#'+focused))focus('#'+focused);
      else if(state.view==='attach'&&['pw-exam-select','pw-confirm-attachment','pw-confirm-late'].includes(focused))
        focus($('#pw-reselect-exam')?'#pw-reselect-exam':$('#pw-exam-select')?'#pw-exam-select':'#pw-heading');
    }
  }
  function repaintListDate(){
    const methodOpen=$('.pw-method')?.open;
    paint();
    if(methodOpen&&$('.pw-method'))$('.pw-method').open=true;
  }
  function refreshListDate(asOf){
    if(dead||state.view!=='list'||run.busy()||!C.date(asOf))return;
    const hint=$('[data-pw-list-date]');
    if(asOf===listDay){
      if(hint&&!hint.hidden)hint.hidden=true;
      return;
    }
    // Leave focused controls in place; offer a manual date update instead.
    if(root.contains(document.activeElement)){
      if(hint?.hidden)hint.hidden=false;
      return;
    }
    repaintListDate();
  }
  function refreshPickStatus(w){
    const p=$('#pw-selection');if(p)p.textContent=selected(w);
    const picked=model().ids.length;
    const clear=$('#pw-clear');if(clear)clear.disabled=!picked;
    // The in-place roster repaint should withdraw only the now-resolved selection error.
    if(picked)$('#pw-message[data-pw-members-required]')?.remove();
  }
  function redrawPicked(pageFocus=false){
    const list=$('#pw-picks');if(!list)return;
    const w=pickWindow();list.innerHTML=pickList(w);list.scrollTop=0;
    $('#pw-picker-nav').innerHTML=pager('pick','选择应检人员',w);
    const all=$('#pw-pick-visible'),here=$('#pw-pick-page');
    all.textContent='全选筛选结果 · '+w.total+' 人';all.disabled=!w.total;
    here.textContent='全选本页 · '+w.rows.length+' 人';here.disabled=!w.rows.length;
    refreshPickStatus(w);
    if(pageFocus)focus(w.rows.length?'#pw-picks input[name="pick"]':'#pw-pick-page-status');
  }
  const sameRegistrationUser=(actual,opened)=>actual?.role==='admin'&&actual.username===opened?.username&&
    actual.department===opened?.department&&!!actual.enterprise===!!opened?.enterprise;
  const registeredExamVisible=(snapshot,ack)=>C.byId(snapshot,'exams',ack.examId)?.employee_id===ack.employeeId;
  const registrationKey=(planId,employeeId)=>planId+':'+employeeId;
  function registrationFor(planId,employeeId){
    const ack=registrationReceipts.get(registrationKey(planId,employeeId));
    return ack&&sameRegistrationUser(users().user,ack.user)?ack:null;
  }
  function forgetRegistration(ack){
    const key=registrationKey(ack.planId,ack.employeeId);
    if(registrationReceipts.get(key)===ack)registrationReceipts.delete(key);
  }
  function registrationHere(ack){
    return !dead&&!!ack&&pendingRegistration===ack&&state.view==='attach'&&state.planId===ack.planId&&state.member===ack.employeeId&&
      sameRegistrationUser(users().user,ack.user);
  }
  async function readRegisteredExam(ack){
    if(!registrationHere(ack)||readingRegistration===ack)return;
    const before=users();
    readingRegistration=ack;paint('#pw-registered-pending');
    try{
      const fresh=await request('bootstrap');
      if(!registrationHere(ack))return;
      if(!sameRegistrationUser(fresh?.user,ack.user)){forgetRegistration(ack);pendingRegistration=null;onAuthLost('登录身份已变更，请重新核对。');return;}
      // A toolbar refresh may already have applied a newer authorized snapshot.
      const current=users(), useRead=current===before, snapshot=useRead?fresh:current;
      const freshPlan=Array.isArray(snapshot.plans)?C.planFrom(snapshot,ack.planId):undefined;
      const freshMember=Array.isArray(freshPlan?.members)?C.memberFrom(freshPlan,ack.employeeId):null;
      if(Array.isArray(snapshot.plans)&&(!freshPlan||Array.isArray(freshPlan.members)&&(!freshMember||freshMember.exam_id!=null))){
        if(useRead)onSnapshot(fresh);
        forgetRegistration(ack);mute(()=>run.abandon());
        state.notice=freshMember?'原检查已登记；该成员已有实检关联，未覆盖原关联。':
          '原检查已登记；当前无法查看原计划人员。未提交关联。';
        view(freshPlan?'detail':'list',freshPlan?'member':'#pw-message');
      }else if(freshMember&&registeredExamVisible(snapshot,ack)){
        if(useRead)onSnapshot(fresh);
        resume(ack);
      }
    }catch(e){
      if(registrationHere(ack)&&e?.status===401){forgetRegistration(ack);pendingRegistration=null;onAuthLost('登录已过期，请重新登录核对。');}
    }finally{
      if(readingRegistration===ack)readingRegistration=null;
      if(registrationHere(ack))paint('#pw-read-registered');
    }
  }
  function resume({planId,employeeId,examId=0}){
    if(dead)return;
    pendingRegistration=null;
    const next=C.validId(planId);if(next!==state.planId)state.detailPage=0;
    state.planId=next;state.member=C.validId(employeeId);
    let e=C.validId(examId);
    // A confirmed registration must not disappear just because the list or
    // another module was opened before the exact examination could be read.
    const saved=registrationReceipts.get(registrationKey(next,state.member));
    if(saved){
      if(!sameRegistrationUser(users().user,saved.user))forgetRegistration(saved);
      else if(registeredExamVisible(users(),saved)){e=saved.examId;forgetRegistration(saved);}
      else {pendingRegistration=saved;e=0;}
    }
    const started=mute(()=>run.beginAttach(state.planId,state.member,e));
    if(started){state.notice=e?(e===model().selectedExam?'检查已登记，尚未关联。请核对后确认。':'检查已登记，但当前不符合关联条件。'):'';view('attach');}
    else{
      if(pendingRegistration)forgetRegistration(pendingRegistration);
      state.notice='请核对计划人员及已有实检，未覆盖任何原关联。';view('detail','member');
    }
  }
  function incompleteCreateDate(){
    return [...root.querySelectorAll('#pw-create-form input[type=date]:enabled')].find(input=>input.validity?.badInput);
  }
  function cancelDraftExit(){
    if(state.cancelDraft?.nativeDate){
      state.cancelDraft=false;
      $('#pw-date-exit')?.remove();
      $('#pw-create-form').inert=false;$('#pw-quit').disabled=false;
      (incompleteCreateDate()||$('#pw-quit'))?.focus({preventScroll:true});
      return;
    }
    const fromReview=state.cancelDraft?.duplicatePlanId;
    state.cancelDraft=false;
    paint(fromReview?'#pw-review-existing':'#pw-quit');
  }
  function onClick(e){
    const node=e.target.closest('button[data-pw]');
    if(!node||!root.contains(node)||node.disabled)return;
    const {pw,id}=node.dataset, n=C.validId(id);
    if(pw==='today-list'&&state.view==='list'&&!run.busy()){
      repaintListDate();
      ($('#pw-query')||$('#pw-heading'))?.focus({preventScroll:true});
      return;
    }
    if(pw==='arrange'&&state.view==='list'){
      if(beginArrange())paint('#pw-heading');
      return;
    }
    if(state.view==='arrange'){
      if(pw==='pa-back'){state.notice='';view('list','#pw-arrange');return;}
      if(pw==='pa-show-existing'){
        const reasons=$('#pa-excluded');
        if(!reasons||arranger.currentExistingPlans().length<2){paint('#pw-heading');return;}
        reasons.open=true;focus('#pa-excluded-summary');return;
      }
      if(pw==='pa-open-existing'){
        if(!n||!arranger.currentExistingPlans().some(p=>p.id===n)){paint('#pw-heading');return;}
        arrangeReturn={planId:n,reasonsOpen:Boolean($('#pa-excluded')?.open)};
        state.planId=n;state.member=0;state.detailPage=0;state.notice='';view('detail');return;
      }
      if(pw==='pa-manual'){startDraft();return;}
      if(pw==='pa-import'){
        const draft=arranger.draft();
        if(!draft||!startDraft(draft))paint('#pa-message');
        return;
      }
      if(['pa-all','pa-none','pa-prev','pa-next'].includes(pw)){
        arranger.action(pw);
        paint(pw==='pa-none'||pw==='pa-all'?'#pa-all':'input[name="pa-person"]');
      }
      return;
    }
    if(pw==='pa-return-existing'&&state.view==='detail'&&arrangeReturn?.planId===state.planId&&arranger?.accessible()){
      const {planId,reasonsOpen}=arrangeReturn;
      arrangeReturn=null;state.planId=0;state.member=0;state.notice='';
      view('arrange','#pa-existing-plan-'+planId,reasonsOpen);return;
    }
    if(pw==='detail'){
      listOrigin=state.view==='list'?{id:n,user:users().user}:null;
      state.planId=n;state.member=0;state.detailPage=0;state.notice='';view('detail');
    }
    else if(pw==='return-employee'&&state.view==='detail'&&state.planId===returnEmployeePlan)onReturnEmployee?.();
    else if(pw==='back-list'){state.notice='';view('list','row');}
    else if(pw==='filter'&&Object.hasOwn(states,id)){state.stage=id;listPage=0;paint('#pw-filter-'+id);}
    else if(pw==='show-all-matching'&&state.view==='list'){
      const reference=exactPlanReference();
      if(!outsidePlanStage(reference,users().plans||[])){paint('#pw-query');return;}
      state.stage='all';listPage=0;paint('#pw-open-'+reference);
    }
    else if(pw==='reset-filters'&&state.view==='list'){state.stage='all';state.query='';listPage=0;paint('#pw-query');}
    else if((pw==='list-prev'||pw==='list-next')&&state.view==='list'){
      listPage+=pw==='list-next'?1:-1;
      $('#pw-results').innerHTML=lines();focus('#pw-results .pw-plan');
    }
    else if(pw==='create'&&state.view==='list')startDraft();
    else if(pw==='quit-create'&&!run.busy()){
      if(incompleteCreateDate()){
        // An unfinished native date cannot be serialized to restore it after paint().
        state.cancelDraft={nativeDate:true};
        const ask=document.createElement('section'), host=$('.pw-body');
        ask.id='pw-date-exit';ask.className='pw-panel';ask.setAttribute('aria-label','离开计划草稿？');
        ask.innerHTML='<p role="status">日期尚未填完，离开将放弃此草稿。</p><div class="pw-actions">'+
          b('继续核对','cancel-exit','id="pw-keep"',true)+b('离开草稿','discard-create','id="pw-discard"')+'</div>';
        $('#pw-create-form').inert=true;node.disabled=true;host.insertBefore(ask,host.firstElementChild);
        focus('#pw-keep');return;
      }
      const m=model(),dirty=m.phase!=='edit'||m.ids.length>0||m.header.title.trim()||m.header.due_on||m.header.start_on!==day()||m.header.exam_type!=='periodic';
      if(dirty){state.cancelDraft=true;paint('#pw-keep');}
      else if(mute(()=>run.abandon())){state.notice='';view('list','#pw-new');}
    }
    else if(pw==='cancel-exit')cancelDraftExit();
    else if(pw==='discard-create'){
      const existing=state.cancelDraft?.duplicatePlanId;
      if(existing){
        const m=model(),fresh=users();
        if(state.view!=='create'||m.phase!=='duplicate'||m.duplicatePlanId!==existing||
           !admin()||!sameArrangerAccount(m.user,fresh.user)||!C.planFrom(fresh,existing)){
          cancelDraftExit();return;
        }
        const message=m.message;
        if(mute(()=>run.abandon())){
          state.cancelDraft=false;state.planId=existing;state.member=0;state.detailPage=0;state.notice=message;view('detail');
        }
      }else if(mute(()=>run.abandon())){state.cancelDraft=false;state.notice='';view('list','#pw-new');}
    }
    else if(['pick-visible','pick-page','clear'].includes(pw)&&state.view==='create'&&model().phase==='edit'){
      const ids=pw==='clear'?[]:[...model().ids,...(pw==='pick-page'?pickWindow().rows:visible(model())).map(x=>x.id)];
      mute(()=>run.pick(ids));redrawPicked();
      if(pw==='clear')focus('#pw-selection');
    }
    else if((pw==='pick-prev'||pw==='pick-next')&&state.view==='create'&&model().phase==='edit'){
      state.pickPage+=pw==='pick-next'?1:-1;redrawPicked(true);
    }
    else if((pw==='preview-prev'||pw==='preview-next')&&state.view==='create'&&['preview','saving'].includes(model().phase)){
      state.previewPage+=pw==='preview-next'?1:-1;paint('.pw-mini li[tabindex]');
    }
    else if((pw==='member-prev'||pw==='member-next')&&state.view==='detail'){
      state.detailPage+=pw==='member-next'?1:-1;paint('.pw-roster .pw-person [id]');
    }
    else if(pw==='edit-back')run.returnToEdit();
    else if(pw==='freeze')run.commit(verifyArrangement,!!model().overlap?.length);
    else if(pw==='read-roster'){state.page=0;run.refreshRoster();}
    else if(pw==='read-duplicate')run.readDuplicate();
    else if(pw==='review-existing'&&state.view==='create'&&model().phase==='duplicate'&&n&&n===model().duplicatePlanId&&C.planFrom(users(),n)){
      state.cancelDraft={duplicatePlanId:n};
      paint('#pw-keep');
    }
    else if(pw==='adopt')run.adopt();
    else if(pw==='previous'||pw==='next'){state.page=Math.max(0,state.page+(pw==='next'?1:-1));paint('#pw-message');}
    else if(pw==='person'&&typeof openEmployee==='function')openEmployee(n,{returnPlanId:state.planId,returnFocus:node});
    else if(pw==='exam'&&typeof openExam==='function')openExam(n,{returnPlanId:state.planId,returnFocus:node});
    else if(pw==='attach')resume({planId:state.planId,employeeId:n});
    else if(pw==='detach'&&state.view==='detail'&&mute(()=>run.beginDetach(state.planId,n))){
      state.member=n;state.notice='';view('detach','#pw-detach-reason');
    }
    else if(pw==='read-detach')run.verifyDetach();
    else if(pw==='back-detach'&&!run.busy()){
      if(['recheck','uncertain'].includes(model().phase)){run.verifyDetach();return;}
      if(mute(()=>run.abandon())){state.notice='';view('detail','member');}
    }
    else if(pw==='back-member'){
      if(model().phase==='uncertain'){
        const {planId,member}=state;
        run.verifyAttach().then(ok=>{
          // A found association already opens the updated member list. Finish
          // this Back only when the exact member is verified still unlinked.
          if(ok&&!dead&&state.view==='attach'&&state.planId===planId&&state.member===member&&
            model().phase==='choose'&&mute(()=>run.abandon())){
            state.notice='';view('detail','member');
          }
        });
      }else if(mute(()=>run.abandon())){state.notice='';view('detail','member');}
    }
    else if(pw==='read-attach')run.verifyAttach();
    else if(pw==='reselect-exam'&&state.view==='attach'&&model().phase==='choose'){
      mute(()=>run.chooseExam(0));paint('#pw-exam-select');
    }
    else if(pw==='read-registered')readRegisteredExam(pendingRegistration);
    else if(pw==='register'&&!registrationHere(pendingRegistration)&&typeof registerExam==='function'&&admin()&&cur()?.start_on<=day()){
      const context={planId:state.planId,employeeId:state.member,examType:cur().exam_type};
      registerExam(context,async receipt=>{
        const stillHere=()=>!dead&&state.view==='attach'&&state.planId===context.planId&&state.member===context.employeeId;
        if(!stillHere())return;
        if(!receipt){resume(context);return;}
        const examId=C.validId(receipt.id),openedAs=model().user;
        const cached=users();
        if(!sameRegistrationUser(cached.user,openedAs)){onAuthLost('登录身份已变更，请重新核对。');return;}
        // 宿主的录入单在返回确认回执前已重新读取 bootstrap；优先用已确认快照中的准确 ID。
        const {username,department,enterprise}=openedAs;
        const ack={planId:context.planId,employeeId:context.employeeId,examId,user:{username,department,enterprise:!!enterprise}};
        if(examId&&registeredExamVisible(cached,ack)){resume(ack);return;}
        if(!examId){state.notice='登记已有回执，但无法核对编号。请刷新核对，不要重复登记。';view('detail','member');return;}
        registrationReceipts.set(registrationKey(ack.planId,ack.employeeId),ack);
        pendingRegistration=ack;
        await readRegisteredExam(ack);
      });
    }
  }
  function onInput(e){
    const x=e.target;
    if(x.id==='pw-detach-reason'){
      mute(()=>run.editDetach(x.value,Boolean($('#pw-confirm-detach')?.checked)));
      const submit=$('#pw-detach-form [type=submit]');if(submit)submit.disabled=!run.detachCanSubmit();
    }
    else if(x.id==='pw-query'){state.query=x.value;listPage=0;$('#pw-results').innerHTML=lines();}
    else if(x.id==='pw-person-query'){state.peopleQuery=x.value;state.pickPage=0;redrawPicked();}
    else if(x.id==='pw-dept'&&x.type==='search'){state.department=x.value;state.pickPage=0;redrawPicked();}
    else if(x.form?.id==='pw-create-form'&&['title','exam_type','start_on','due_on'].includes(x.name)){
      mute(()=>run.editHeader(x.name,x.value));if(x.name==='start_on')$('#pw-end').min=x.value;
      // Header edits do not repaint the form. Remove only a resolved title error.
      if(x.name==='title'){
        const error=$('#pw-message[data-pw-title-required]');
        if(error){
          const issue=C.titleIssue(x.value);
          if(issue)error.textContent=issue;
          else {error.remove();x.removeAttribute('aria-invalid');x.removeAttribute('aria-describedby');}
        }
      }
    }
  }
  function onChange(e){
    const x=e.target;
    if(state.view==='list'){
      if(x.id==='pw-stage'&&planStages.includes(x.value)){state.stage=x.value;listPage=0;paint('#pw-stage');}
      if(x.id==='pw-order'&&Object.hasOwn(planOrders,x.value)){order=x.value;listPage=0;$('#pw-results').innerHTML=lines();}
      return;
    }
    if(state.view==='arrange'){
      if(x.name==='pa-person'){
        if(!arranger.toggle(C.validId(x.value),x.checked)){paint();return;}
        const count=arranger.count();
        $('#pa-selected').textContent='已选 '+count+' 人';
        $('#pa-none').disabled=$('#pa-import').disabled=!count;
      }else if(arranger.update(x.id,x.type==='checkbox'?x.checked:x.value))paint('#'+x.id);
      return;
    }
    if(x.id==='pw-confirm-detach'){
      mute(()=>run.editDetach($('#pw-detach-reason')?.value,x.checked));
      const submit=$('#pw-detach-form [type=submit]');if(submit)submit.disabled=!run.detachCanSubmit();
    }
    else if(x.id==='pw-dept'&&x.type!=='search'){state.department=x.value;state.pickPage=0;redrawPicked();}
    else if(x.name==='pick'){
      const id=C.validId(x.value),ids=new Set(model().ids);if(x.checked)ids.add(id);else ids.delete(id);
      mute(()=>run.pick([...ids]));refreshPickStatus(pickWindow());
    }else if(x.dataset.review){
      mute(()=>run.reviewed(C.validId(x.dataset.review),x.checked));$('#pw-adopt').disabled=model().checked.length!==model().compare.diff.length;
    }else if(x.id==='pw-exam-select'){mute(()=>run.chooseExam(C.validId(x.value)));paint('#pw-exam-select');}
    else if(x.id==='pw-confirm-late'||x.id==='pw-confirm-attachment'){
      if(x.id==='pw-confirm-late')mute(()=>run.acceptLate(x.checked));
      else if(!mute(()=>run.acceptAttachment(x.checked,shownAttachmentReview))){
        paint(run.selectedExam().ready?'#pw-confirm-attachment':'#pw-reselect-exam');return;
      }
      const picked=run.selectedExam(),submit=$('#pw-attach-form [type=submit]');
      if(submit)submit.disabled=!picked.confirmed||picked.late&&!model().lateAcknowledgment;
    }
    else if(x.name==='exam_type')mute(()=>run.editHeader(x.name,x.value));
  }
  function onSubmit(e){
    if(e.target.id==='pw-create-form'){e.preventDefault();state.previewPage=0;run.preview();}
    if(e.target.id==='pw-attach-form'){e.preventDefault();run.attach();}
    if(e.target.id==='pw-detach-form'){e.preventDefault();run.detach();}
  }
  function onKey(e){
    if(e.defaultPrevented||e.isComposing||e.keyCode===229||e.metaKey||e.ctrlKey||e.altKey)return;
    if(state.view==='create'&&state.cancelDraft&&e.key==='Escape'){
      e.preventDefault();cancelDraftExit();return;
    }
    if(state.view==='arrange'&&e.target.name==='pa-person'&&!e.shiftKey&&['ArrowDown','ArrowUp','Home','End'].includes(e.key)){
      e.preventDefault();
      const rows=Array.from(root.querySelectorAll('input[name="pa-person"]'));
      const next=e.key==='Home'?0:e.key==='End'?rows.length-1:rows.indexOf(e.target)+(e.key==='ArrowDown'?1:-1);
      if(rows[next]){
        rows[next].focus();
        rows[next].scrollIntoView({block:'nearest'});
      }else{
        const direction=next<0?'pa-prev':'pa-next';
        if($('#'+direction+':enabled')){
          arranger.action(direction);
          paint(next<0?'.pa-list li:last-child input':'input[name="pa-person"]');
        }
      }
      return;
    }
    if(e.key!=='Enter')return;
    if(['pw-person-query','pw-dept'].includes(e.target.id)&&e.target.type==='search')e.preventDefault();
    if(e.target.id==='pw-query'&&state.view==='list'){
      e.preventDefault();
      const hits=root.querySelectorAll('#pw-results .pw-plan');
      if(hits.length===1&&!$('#pw-results .pw-pagination'))hits[0].click();
      else if(hits.length)hits[0].focus();
      else focus($('#pw-show-all-matching')?'#pw-show-all-matching':'[data-pw="reset-filters"]');
    }
  }
  const pairs=[['click',onClick],['input',onInput],['change',onChange],['submit',onSubmit],['keydown',onKey]];
  pairs.forEach(([event,fn])=>root.addEventListener(event,fn));paint();
  const employeeSeed=initialEmployee&&nameMap().get(C.validId(initialEmployee));
  if(employeeSeed&&admin()&&state.view==='list'&&startDraft()){
    state.peopleQuery=employeeSeed.code;
    mute(()=>run.pick([employeeSeed.id]));
    paint('#pw-title');
  }
  function leaveStatus({includeSuspended=false}={}){
    if(run.busy())return 'busy';
    // The list can temporarily hold a selected roster without an active draft.
    // Protect it on exit, but keep ordinary in-place refresh available.
    if((state.view==='arrange'||includeSuspended)&&arranger?.count())return 'dirty';
    if(state.view==='create'){
      const m=model();
      if(incompleteCreateDate()||m.phase!=='edit'||m.ids.length>0||m.header.title.trim()||m.header.due_on||m.header.start_on!==day()||m.header.exam_type!=='periodic')return 'dirty';
    }
    if(state.view==='attach'&&(model().selectedExam||model().lateAcknowledgment))return 'dirty';
    if(state.view==='detach'&&(model().reason||model().acknowledged||model().phase!=='choose'))return 'dirty';
    return 'clean';
  }
  function protectDraft(event){
    // Reuse the in-app leave decision for browser reloads or closing the tab.
    if(dead||leaveStatus({includeSuspended:true})==='clean')return;
    event.preventDefault();event.returnValue=true;
  }
  g.addEventListener?.('beforeunload',protectDraft);
  function navigationState({preserveChecked=false}={}){
    // A record visit remounts plan details before returning to the original list.
    const reminderOpen=state.view==='list'?$('#pw-due-more')?.open:
      state.view==='detail'&&listOrigin?.id===state.planId&&dueExpanded;
    const navigation={view:state.view==='detail'?'detail':'list',planId:state.planId,stage:state.stage,query:state.query,order,listPage,detailPage:state.detailPage,
      ...(reminderOpen?{dueExpanded:true}:{})};
    if(navigation.view==='detail'&&listOrigin?.id===state.planId)navigation.listOrigin=listOrigin;
    if(navigation.view==='detail'&&arrangeReturn?.planId===state.planId&&arranger?.accessible()){
      const {username,department,enterprise}=users().user;
      navigation.arrangeReturn={...arrangeReturn,scope:arranger.filterSnapshot(),user:{username,department,enterprise:!!enterprise}};
    }
    if(preserveChecked&&!navigation.arrangeReturn&&arranger?.count()){
      const {username,department,enterprise}=users().user;
      suspendedPicks.set(navigation,{scope:arranger.filterSnapshot(),selected:arranger.selectionSnapshot(),user:{username,department,enterprise:!!enterprise}});
    }
    return navigation;
  }
  return {resume,leaveStatus,refreshListDate,uncertainWrite:()=>model().phase==='uncertain'||model().writeUncertain===true,navigationState,showPlan(id){if(!dead&&!run.busy()){listOrigin=null;state.planId=C.validId(id);state.member=0;state.detailPage=0;state.notice='';view('detail');}},
    redraw(){
      // The toolbar already refreshed the current snapshot. An unedited
      // picker should show it too, without replacing a reviewed/selected draft.
      if(state.view==='create'&&!arrangedDates&&leaveStatus()==='clean')mute(()=>run.refreshDraftRoster());
      const query=state.view==='list'?$('#pw-query'):null;
      const selection=query&&document.activeElement===query&&typeof query.selectionStart==='number'?
        {value:query.value,range:[query.selectionStart,query.selectionEnd,query.selectionDirection]}:null;
      paint();
      const next=selection&&$('#pw-query');
      if(next&&document.activeElement===next&&next.value===selection.value)next.setSelectionRange(...selection.range);
    },destroy(){
      dead=true;g.removeEventListener?.('beforeunload',protectDraft);run.destroy();
      delete root.dataset.planView;pairs.forEach(([event,fn])=>root.removeEventListener(event,fn));
    }};
}
g.mountPlanWorkspace=mountPlanWorkspace;
})(globalThis);
