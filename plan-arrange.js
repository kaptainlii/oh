/* Candidates are a read-only projection. Only plan-core can freeze a roster. */
(function(root){
  'use strict';
  const C=root.OHPlanCore;
  if(!C)return;
  const text=value=>typeof value==='string'?value:'';
  const sorted=values=>[...new Set(values.filter(Boolean))].sort((a,b)=>a.localeCompare(b,'zh-CN'));
  const dateAfter=(today,days)=>new Date(Date.parse(today)+days*86400000).toISOString().slice(0,10);
  const validWindow=days=>Number.isInteger(days)&&days>=7&&days<=60;
  const ready=s=>C.admin(s)&&C.capable(s)&&Array.isArray(s.employees)&&Array.isArray(s.plans);
  const datesOnly=s=>s.user?.role==='admin'&&!s.user.enterprise&&!s.user.department&&s.capabilities?.planDueBasis===true;
  const stamp=(person,exam,byDates)=>JSON.stringify([person._revision,person.status,person.department,person.job,
    byDates?null:exam.id,exam.exam_date,exam.next_due]);
  function latestExams(exams){
    const result=new Map();
    for(const row of exams){
      const id=C.validId(row.employee_id),previous=result.get(id);
      // An undated exam cannot be ordered reliably. Never borrow a previous date.
      if(!C.date(row.exam_date)||!C.validId(row.id)){result.set(id,null);continue;}
      if(previous===null)continue;
      if(!previous||row.exam_date>previous.exam_date||
        (row.exam_date===previous.exam_date&&Number(row.id)>Number(previous.id)))result.set(id,row);
    }
    return result;
  }
  function pendingByPerson(plans,start,end){
    const pending=new Map();
    for(const plan of plans){
      if(plan.exam_type!=='periodic')continue;
      if(!C.date(plan.start_on)||!C.date(plan.due_on)||plan.start_on>plan.due_on)return null;
      if(plan.due_on<start||plan.start_on>end)continue;
      if(!Array.isArray(plan.members)||Number.isInteger(plan.total)&&plan.total!==plan.members.length)return null;
      for(const member of plan.members){
        if(member.exam_id!=null)continue;
        const id=C.validId(member.employee_id);
        if(!id)return null;
        if(!pending.has(id))pending.set(id,[]);
        pending.get(id).push(plan);
      }
    }
    return pending;
  }
  function initial(seed,today,reminderDays=30){
    const day=text(seed?.day);
    return {
      department:text(seed?.department),job:text(seed?.job),
      from:day||today,through:day||text(seed?.through)||(C.date(today)&&validWindow(reminderDays)?dateAfter(today,reminderDays):''),
      overdue:seed?.includeOverdue===true||Boolean(day&&day<today)
    };
  }
  function candidates(source,scope,today){
    const result={available:[],excluded:[],undated:0,departments:[],jobs:[],error:'',start:'',end:''};
    const fail=message=>({...result,error:message});
    if(!ready(source))return fail('当前账号或服务无法编排计划。');
    const {department,job,from,through,overdue}=scope;
    result.departments=sorted(source.employees.map(p=>p.department));
    const staff=source.employees.filter(p=>!department||p.department===department);
    result.jobs=sorted(staff.map(p=>p.job));
    if(!Array.isArray(source.exams))return {...fail('检查记录暂不可用，无法核对应检日期。'),examsUnavailable:true};
    const dateError=message=>({...fail(message),dateError:true});
    if(!C.date(today)||!C.date(from)||!C.date(through))return dateError('请选择有效的应检起止日期。');
    if(through<from)return dateError('应检截止日不能早于起始日。');
    if(!overdue&&through<today)return dateError('该时段已过，请勾选“含已逾期”或改选日期。');
    result.start=from<today?today:from;
    result.end=through<today?today:through;
    const pending=pendingByPerson(source.plans,result.start,result.end);
    if(!pending)return fail('已有计划的执行期或名单不完整，暂时无法核对重复人员。');
    const latest=latestExams(source.exams);
    const seen=new Set();
    for(const person of staff){
      if(person.status!=='active'||job&&job!==person.job)continue;
      const id=C.validId(person.id),exam=latest.get(id);
      if(!id||seen.has(id))return fail('员工编号缺失或重复，请刷新档案后再编排。');
      seen.add(id);
      const due=exam?.next_due;
      if(!C.date(due)||due<exam.exam_date){result.undated++;continue;}
      // Selecting an earlier day from the calendar means precisely that day.
      const late=due<today;
      if(due>through||late&&!overdue||due<from&&!(late&&overdue&&from>=today))continue;
      const row={id,person,exam,due,late,stamp:stamp(person,exam,datesOnly(source)),plans:pending.get(id)||[]};
      if(row.plans.length||!C.version(person._revision))result.excluded.push(row);
      else result.available.push(row);
    }
    const order=(a,b)=>a.due.localeCompare(b.due)||a.person.department.localeCompare(b.person.department,'zh-CN')||
      a.person.job.localeCompare(b.person.job,'zh-CN')||a.person.code.localeCompare(b.person.code,'zh-CN',{numeric:true});
    result.available.sort(order);
    result.excluded.sort(order);
    return result;
  }
  function draftName(source,scope,start,end){
    const period=start===end?start:start+' 至 '+end;
    const place=[scope.department,scope.job].filter(Boolean).join(' · ');
    const base=period+' 在岗期间检查'+(place?' · '+Array.from(place).slice(0,55).join(''):'');
    const taken=new Set(source.plans.filter(p=>p.exam_type==='periodic'&&p.start_on===start&&p.due_on===end).map(p=>p.title));
    let title=base,n=2;
    while(taken.has(title))title=base+'（'+(n++)+'）';
    return title;
  }
  // A useful next action only when every matching person is already in an
  // overlapping plan. Keep an incomplete or mixed projection separate.
  function existingPlans(result,source){
    if(result.error||result.available.length||!result.excluded.length)return [];
    const visible=new Map();
    for(const plan of source.plans){
      const id=C.validId(plan.id);
      if(id&&id===plan.id)visible.set(id,visible.has(id)?null:plan);
    }
    const existing=new Map();
    for(const row of result.excluded){
      if(!C.version(row.person._revision)||!row.plans.length)return [];
      for(const plan of row.plans){
        if(visible.get(plan.id)!==plan||plan.pending===0)return [];
        existing.set(plan.id,plan);
      }
    }
    return [...existing.values()].sort((a,b)=>a.id-b.id);
  }
  function create({seed,restore,restoreSelection,getSnapshot,day,ui}){
    const {H,b,attrs,opt,header,date}=ui;
    const source=getSnapshot(),{username,department,enterprise}=source.user;
    // Use the published reminder window only when opening a new arrangement.
    // Subsequent refreshes must not replace the operator's chosen dates or roster.
    const configuredWindow=source.rules?.active?.reminder_days;
    const scope=restore?{department:text(restore.department),job:text(restore.job),
      from:text(restore.from),through:text(restore.through),overdue:restore.overdue===true}:
      initial(seed,day(),configuredWindow);
    let selected=new Map(restoreSelection instanceof Map?restoreSelection:[]),shown=null,message='',page=0;
    const size=30;
    function accessible(data=getSnapshot()){
      if(ready(data)&&data.user.username===username&&data.user.department===department&&
         !!data.user.enterprise===!!enterprise)return true;
      selected.clear();shown=null;message='';page=0;
      return false;
    }
    function sync(data=getSnapshot()){
      const allowed=accessible(data);
      const fresh=candidates(data,scope,day());
      // Neither transient invalid dates nor an unavailable examination source
      // proves a selection changed. Revalidate the original stamps on recovery.
      if(allowed&&(fresh.dateError||fresh.examsUnavailable)){shown=fresh;return 0;}
      const next=new Map();
      if(!fresh.error&&allowed){
        for(const row of fresh.available)if(selected.get(row.id)===row.stamp)next.set(row.id,row.stamp);
      }
      const changed=selected.size-next.size;
      if(changed)message=changed+' 人的范围或记录发生变化，已取消相应勾选，请核对。';
      selected=next;shown=fresh;
      page=Math.min(Math.max(0,page),Math.max(0,Math.ceil(shown.available.length/size)-1));
      return changed;
    }
    const choice=(id,label,list,value,lock)=>{
      const all='全部'+label,collision=list.includes(all);
      return '<label>'+label+'<select id="'+id+'"'+lock+'>'+opt('',collision?all+'（不筛选）':all,value)+
        list.map(k=>opt(k,collision?label+'：'+k:k,value)).join('')+
        (value&&!list.includes(value)?opt(value,value+'（暂无人员）',value):'')+'</select></label>';
    };
    function filters(){
      const lock=shown.examsUnavailable?' disabled':'';
      return '<div class="pa-fields">'+choice('pa-department','部门',shown.departments,scope.department,lock)+
        choice('pa-job','岗位',shown.jobs,scope.job,lock)+
        '<label>应检起始日<input type="date" id="pa-from" required'+attrs('value',scope.from)+lock+'></label>'+
        '<label>应检截止日<input type="date" id="pa-end" required'+attrs('min',scope.from)+attrs('value',scope.through)+lock+'></label>'+
        '<label class="pa-overdue"><input type="checkbox" id="pa-overdue"'+(scope.overdue?' checked':'')+lock+'>含已逾期</label></div>';
    }
    const labelFor=p=>H(p.name)+' <small>'+H(p.code)+'</small>';
    function rows(){
      const start=page*size;
      const visible=shown.available.slice(start,start+size);
      const title='<div class="pa-columns" aria-hidden="true"><span>员工 / 工号</span><span>部门 / 岗位</span><span>最近检查</span><span>应检日期</span></div>';
      const list=visible.map(({id,person:p,exam,due,late},index)=>'<li><label class="pa-candidate">'+
        '<input type="checkbox" name="pa-person" value="'+id+'" id="pa-person-'+id+'"'+(!index?' aria-describedby="pa-keys"':'')+(selected.has(id)?' checked':'')+'>'+
        '<span class="pa-person">'+labelFor(p)+'</span><span class="pa-role">'+H(p.department)+' / '+H(p.job)+'</span>'+
        '<span class="pa-last"><span>最近检查 </span>'+date(exam.exam_date)+'</span>'+
        '<span class="pa-date"'+(late?' data-late':'')+'><span>应检 </span>'+date(due)+(late?'<small>已逾期</small>':'')+'</span></label></li>').join('');
      const nav=shown.available.length<=size?'':'<nav class="pa-pages" aria-label="候选人员分页">'+
        b('上一页','pa-prev','id="pa-prev"'+(!page?' disabled':''))+
        '<span role="status">'+(start+1)+'–'+(start+visible.length)+' / '+shown.available.length+' 人</span>'+
        b('下一页','pa-next','id="pa-next"'+(start+visible.length>=shown.available.length?' disabled':''))+'</nav>';
      return list?title+'<span id="pa-keys" hidden>上下方向键移动，空格键勾选或取消。Home 和 End 跳到本页首尾。</span><ul class="pa-list" aria-label="可编排人员">'+list+'</ul>'+nav:
        '<p class="pa-empty" role="status">'+(shown.excluded.length?'符合日期条件的人员均已排除。':'该范围内暂无可编排的应检人员。')+'</p>';
    }
    const openExisting=p=>b('查看已有计划 #'+p.id,'pa-open-existing','id="pa-existing-plan-'+p.id+'" data-id="'+p.id+'"');
    function existingEmpty(plans){
      return '<div class="pa-empty"><p role="status">这些人员已列入现有计划，尚未关联实检。</p>'+
        (plans.length===1?openExisting(plans[0]):b('查看已有计划','pa-show-existing','id="pa-show-existing-plans" aria-controls="pa-excluded"'))+'</div>';
    }
    function excluded(plans){
      if(!shown.excluded.length)return '';
      const reasons=shown.excluded.map(({person,plans})=>'<li><span>'+labelFor(person)+'</span><div>'+
        (plans.length?plans.map(p=>'<p>已在 #'+H(p.id)+' '+H(p.title)+' 中，尚未关联实检。'+
          '<small>'+date(p.start_on)+' 至 '+date(p.due_on)+'</small></p>').join(''):'档案版本不可核验，请刷新后重试。')+'</div></li>').join('');
      const links=plans.length>1?'<div class="pw-actions" role="group" aria-label="现有计划">'+plans.map(openExisting).join('')+'</div>':'';
      return '<details class="pa-excluded" id="pa-excluded"><summary id="pa-excluded-summary">已排除 '+shown.excluded.length+' 人 · 查看原因</summary>'+links+'<ul>'+reasons+'</ul></details>';
    }
    function render(){
      const source=getSnapshot();
      if(!accessible(source))return '<p role="status">当前无法编排计划。</p>'+b('返回计划列表','pa-back');
      sync(source);
      const notice=message;message='';
      const n=shown.available.length;
      const existing=existingPlans(shown,source);
      const missingDefault=shown.dateError&&!scope.through&&configuredWindow!==undefined&&!validWindow(configuredWindow);
      const recovery=shown.examsUnavailable?
        (selected.size?' 已保留 '+selected.size+' 人的勾选，暂不能带入草稿。':'')+' 请返回应检计划列表，刷新数据后再继续编排。':
        shown.dateError&&selected.size?' 已保留 '+selected.size+' 人的勾选，日期有效后会重新核对。':'';
      const period=shown.error?'':'<span class="pa-period">草稿执行期　'+date(shown.start)+' 至 '+date(shown.end)+'</span>';
      return '<div class="pa-wrap">'+b('← 应检计划','pa-back','id="pa-back"')+
        '<header class="pw-head">'+header('应检计划','按应检日编排','<p class="pw-sub">按最近检查记录的应检日筛选在岗人员。<span>勾选后带入草稿，核对后再冻结。</span></p>')+
        b('手动新建','pa-manual','id="pa-manual"')+'</header>'+filters()+
        (notice?'<p class="pa-note" role="status" tabindex="-1" id="pa-message">'+H(notice)+'</p>':'')+
        (shown.error?'<p class="pa-note" role="alert">'+H(missingDefault?'未读到有效的内部提醒天数，请手动选择应检截止日。':shown.error)+recovery+'</p>':
          '<div class="pa-tools"><div><strong>可编排 '+n+' 人</strong>'+
          b('全选 '+n+' 人','pa-all','id="pa-all"'+(!n?' disabled':''))+
          b('取消全选','pa-none','id="pa-none"'+(!selected.size?' disabled':''))+'</div>'+
          '<div class="pa-confirm"><span id="pa-selected" role="status">已选 '+selected.size+' 人</span>'+b('带入草稿','pa-import','id="pa-import"'+(!selected.size?' disabled':''),true)+'</div></div>'+
          '<div class="pa-summary">'+period+(shown.undated?'<span>'+shown.undated+' 名在岗员工无有效应检日期</span>':'')+'</div>'+
          (existing.length?existingEmpty(existing)+excluded(existing):excluded([])+rows()))+'</div>';
    }
    function update(scopeField,value){
      if(!accessible()||shown?.examsUnavailable)return false;
      if(scopeField==='pa-department'){
        scope.department=value;
        if(scope.job&&value&&!getSnapshot().employees?.some(p=>p.department===value&&p.job===scope.job))scope.job='';
      }
      else if(scopeField==='pa-job')scope.job=value;
      else if(scopeField==='pa-end')scope.through=value;
      else if(scopeField==='pa-from')scope.from=value;
      else if(scopeField==='pa-overdue')scope.overdue=value;
      else return false;
      page=0;
      return true;
    }
    function toggle(id,checked){
      const row=shown?.available.find(item=>item.id===id);
      if(!row||!accessible())return false;
      if(checked)selected.set(id,row.stamp);
      else selected.delete(id);
      return true;
    }
    function action(key){
      if(!accessible()||shown?.examsUnavailable)return;
      if(key==='pa-all'){
        selected=new Map(shown.available.map(row=>[row.id,row.stamp]));
      }else if(key==='pa-none')selected=new Map();
      else if(key==='pa-next'||key==='pa-prev')page+=key==='pa-next'?1:-1;
    }
    function draft(){
      if(!accessible()||sync()||!selected.size||shown.error)return null;
      const source=getSnapshot(),start=shown.start,end=shown.end;
      const baseline=new Map(shown.available.filter(r=>selected.has(r.id)).map(r=>[r.id,[r.exam.id,r.exam.exam_date,r.due]]));
      const verify=(m,fresh)=>{
        if(m.header.exam_type!=='periodic')return '';
        const pending=pendingByPerson(fresh.plans,m.header.start_on,m.header.due_on);
        if(!pending)return '已有计划资料不完整，暂时无法确认名单。';
        const latest=latestExams(fresh.exams);
        const staff=new Map(fresh.employees.map(p=>[p.id,p]));
        for(const id of m.ids){
          const p=staff.get(id),exam=latest.get(id),old=baseline.get(id);
          const name=p?.name||'员工 #'+id;
          const plan=pending.get(id)?.[0];
          if(plan)return name+' 已在重叠时段的计划 #'+plan.id+' '+plan.title+' 中，尚未关联实检。请返回调整人员或执行期。';
          if(old&&(p?.status!=='active'||(!datesOnly(source)&&exam?.id!==old[0])||exam?.exam_date!==old[1]||exam?.next_due!==old[2]))
            return name+' 的任职状态或应检记录已变化，请返回调整名单并重新核对应检日。';
        }
        return '';
      };
      if(datesOnly(source))verify.examBasis=m=>m.header.exam_type==='periodic'?Object.fromEntries(
        m.ids.filter(id=>baseline.has(id)).map(id=>[id,baseline.get(id).slice(1)])):null;
      const dates=new Map([...baseline].map(([id,record])=>[id,record[2]]));
      return {ids:[...selected.keys()],dates,header:{title:draftName(source,scope,start,end),exam_type:'periodic',start_on:start,due_on:end},verify};
    }
    function currentExistingPlans(){
      const source=getSnapshot();
      return accessible(source)?existingPlans(candidates(source,scope,day()),source):[];
    }
    if(restoreSelection instanceof Map)sync(source);
    return {render,update,toggle,action,draft,accessible,currentExistingPlans,
      selectionSnapshot:()=>new Map(selected),filterSnapshot:()=>({...scope}),count:()=>accessible()?selected.size:0};
  }
  root.OHPlanArrange=Object.freeze({create,candidates,initial,ready});
})(globalThis);
