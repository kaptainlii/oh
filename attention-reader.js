/* The host owns the current department, date filter and all write operations.
   The reader retains only record IDs in the current in-memory route. */
(function (root) {
  'use strict';
  let sequence=0;
  const forwardedRowReads=new WeakSet();
  const dayMs=86400000;
  function realDay(value){
    if(typeof value!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(value))return false;
    const day=new Date(value+'T00:00:00Z');
    return Number.isFinite(+day)&&day.getUTCFullYear()>0&&day.toISOString().slice(0,10)===value;
  }
  const short=date=>date?Number(date.slice(5,7))+' 月 '+Number(date.slice(8))+' 日':'未记录';
  function filterDateLabel(day,today,days){
    // An overdue date and an upcoming date can share month/day a year apart.
    const year=day.slice(0,4),monthDay=day.slice(5);
    const needsYear=year!==today.slice(0,4)||days.some(other=>other&&other!==day&&other.slice(5)===monthDay);
    return (needsYear?year+' 年 ':'')+short(day);
  }
  const daysBetween=(start,end)=>Math.round((Date.parse(end)-Date.parse(start))/dayMs);
  const names={soon:'安排检查',overdue:'检查逾期',awaiting:'跟进签收'};
  const limitedChecks=({letter,data})=>!letter&&data?.user?.enterprise===true&&
    data.user.role==='viewer'&&Boolean(data.user.department);

  function dateOptions({state,data,snapshot,today,entries}){
    const counts=new Map();
    if(state.dueOn){
      const report=snapshot||root.OHMonitoringLedger?.buildSnapshot(data,{today,department:state.department||''});
      const calendar=root.OHRoute?.calendar(data,report);
      if(calendar){
        for(const d of calendar)if(d.count)counts.set(d.date,d.count);
      }
    }
    if(!counts.size)for(const {date} of entries)if(date)counts.set(date,(counts.get(date)||0)+1);
    if(state.dueOn&&!counts.has(state.dueOn))counts.set(state.dueOn,0);
    return [...counts].sort(([a],[b])=>a.localeCompare(b));
  }

  function listHeader(context,outsideWindow){
    const {entries,state,h,btn,icon,today,letter}=context;
    if(letter){
      const missing=context.snapshot?.panels?.signatures?.rows.find(item=>item.bucket==='unnotified')?.count;
      const other=missing?btn('view-unnotified','未登记告知 '+missing+' 份'+icon('next'),'','ar-unnotified'):'';
      return '<div class="ar-list-head"><span>待登记签收 '+entries.length+' 份<small>按告知日期排列</small></span>'+other+'</div>';
    }
    if(state.board!=='soon')return '<div class="ar-list-head"><span>按应检日期排列</span><span>'+entries.length+' 人</span></div>';
    const days=dateOptions({...context,state:{...state,dueOn:''},entries:context.candidates||entries});
    if(state.dueOn&&!days.some(([day])=>day===state.dueOn))days.push([state.dueOn,0]);
    const selectable=days.map(([day])=>day);
    const options=days.map(([day,count])=>'<option value="'+h(day)+'"'+(state.dueOn===day?' selected':'')+'>'+
      h(filterDateLabel(day,today,selectable))+(day===today?'（今天）':'')+' · '+
      (outsideWindow&&state.dueOn===day?'超出提醒范围':count+' 人')+'</option>').join('');
    const reset=btn('all-dates','全部日期',state.dueOn?'':'hidden','date-open');
    return '<div class="ar-list-head"><label class="ar-day">'+icon('calendar')+
      '<select aria-label="按应检日期筛选"><option value="">逾期及 '+(context.snapshot?.windowDays||30)+' 天内</option>'+options+'</select>'+icon('next')+'</label>'+
      (state.dueOn?'':'<span>'+entries.length+' 人</span>')+reset+
      btn('due-day','筛选日期','hidden','ar-apply-day')+'</div>';
  }

  const position=p=>[p?.department,p?.job].filter(Boolean).join(' / ');
  const receiptGroup=({p,date})=>JSON.stringify([p?.name,position(p),date.slice(5)]);

  const dueGroup=({p,date})=>JSON.stringify([p?.name,position(p),date]);

  function listRow({btn,icon,letter,view,h,today,receiptDates,dueIdentities,data},entry,index,active){
    const {p,e,date}=entry, id=letter?e.id:p.id;
    const days=daysBetween(today,date);
    const unit=(position(p)||'部门与岗位未记录')+(letter&&p?.status==='inactive'?'（离岗）':'');
    const sameDay=letter&&date&&p?receiptDates.get(receiptGroup(entry)):null;
    const full=letter&&date&&(date.slice(0,4)!==today.slice(0,4)||sameDay?.size>1);
    const matchingDate=sameDay?.get(date);
    const showId=matchingDate?.count>1&&Number.isSafeInteger(e.id)&&e.id>0;
    const showCode=p?.code&&(letter?
      !data.user?.department&&!data.user?.enterprise&&matchingDate?.people.size>1:
      dueIdentities.get(dueGroup(entry))>1);
    const when=letter?(date?'告知日 '+short(date):'告知日期未记录'):days<0?'逾期 '+(-days)+' 天':days===0?'今天到期':days===1?'明天到期':short(date);
    const tone=letter?'waiting':days<0?'urgent':days===0?'today':'upcoming';
    const attrs='data-priority="'+tone+'" data-index="'+index+'" data-kind="'+h(view)+'" data-id="'+h(id)+'" aria-pressed="'+active+'" aria-controls="attention-detail"';
    const tile=p?'<span class="name-tile" data-hue="'+(p.id%5)+'" aria-hidden="true">'+h(Array.from(p.name)[0])+'</span>':'';
    const whenText=full||showId?'<span class="visually-hidden">告知日 </span><span class="ar-notice-date">'+h(full?date:short(date))+'</span>':h(when);
    const identity=(showCode?'工号 '+h(p.code):'')+
      (showId?(showCode?' · ':'')+'<span class="visually-hidden">检查 </span>#'+h(e.id):'');
    const place=identity?'<span class="ar-position ar-position-identity"><span class="ar-position-label">'+h(unit)+
      '</span><span class="ar-exam-id">'+identity+'</span></span>':'<span class="ar-position">'+h(unit)+'</span>';
    const text=tile+'<strong>'+h(p?.name||'员工档案不可用')+'</strong><time'+(date?' datetime="'+h(date)+'"':'')+'>'+whenText+'</time>'+
      place+icon('next');
    return btn('record',text,attrs,'attention-row'+(full||showId?' ar-receipt-distinct':''));
  }

  function detail(context,index){
    const {entries,btn,h,icon,lab,admin,today,letter,data}=context;
    const {p,e,date}=entries[index];
    const note=Array.isArray(data.notices)?data.notices.find(n=>n.exam_id===e.id):null;
    const link=(kind,id,label,cls)=>btn('record',h(label)+icon('arrow'),'data-kind="'+kind+'" data-id="'+h(id)+'"',cls);
    const time=value=>value?'<time datetime="'+h(value)+'">'+h(value)+'</time>':'未记录';
    const noteAction=(command,text)=>btn('quick-note',text,'data-command="'+command+'" data-kind="exams" data-id="'+h(e.id)+'"',letter?'btn primary':'ar-link');
    const canNotify=admin&&note!==null&&e.exam_date&&e.exam_date<=today;
    const canSign=canNotify&&note?.notified_on&&note.notified_on<=today&&!note.receipt_on;
    const main=letter?(canSign?noteAction('receipt','登记签收'):''):
      admin&&p?btn('intake','登记检查结果','data-mode="exam-registration" data-employee="'+h(p.id)+'"','btn'):'';
    const step=delta=>btn('attention-step',icon(delta===1?'next':'back'),'data-step="'+delta+'" aria-label="'+(delta===1?'下一条':'上一条')+'"'+
      (entries[index+delta]?'':' disabled'),'ar-step');
    const direction=entries.length>1?'<div class="ar-paging"><span>'+(index+1)+' / '+entries.length+'</span>'+step(-1)+step(1)+'</div>':'';
    const identity=p?link('employees',p.id,p.name,'ar-person'):'员工档案不可用';
    const positionText=[p?.department,p?.job].filter(Boolean).map(h).join(' / ');
    const departed=letter&&p?.status==='inactive';
    const unit=departed?(positionText?'档案留存岗位 '+positionText+'（离岗）':'离岗'):positionText;
    const days=daysBetween(today,date);
    const status=letter?'待登记签收':days<0?'已逾期 '+(-days)+' 天':days===0?'今天到期':days+' 天后到期';
    const row=(title,content)=>'<div><dt>'+title+'</dt><dd>'+content+'</dd></div>';
    let verification='';
    if(note===null)verification=row('告知与签收','资料暂不可用');
    else{
      const notify=!note&&canNotify&&data.capabilities?.noticeExamRevision===true&&e._revision;
      verification=row('告知登记',note?time(note.notified_on):notify?noteAction('notice','登记告知'):'未登记告知')+
        row('签收登记',note?.receipt_on?time(note.receipt_on):!note?'待告知':canSign&&!letter?noteAction('receipt','登记签收'):'待登记签收');
    }
    const check=link('exams',e.id,(e.exam_type?lab(e.exam_type)+'检查':'检查记录')+' #'+e.id,'ar-link');
    const title=letter?'待登记签收的检查':'最近检查';
    // A pending receipt may refer to an earlier examination. Never transfer its
    // action to the newer record or present an old due date as a current reminder.
    let later=null;
    if(letter&&p&&Array.isArray(data.exams))for(const other of data.exams){
      if(other.employee_id!==p.id)continue;
      const current=later||e;
      if(other.exam_date>current.exam_date||(other.exam_date===current.exam_date&&other.id>current.id))later=other;
    }
    const nextCheckLabel=exam=>p?.status==='inactive'&&exam.next_due?'原记下次检查日（非当前提醒）':'下次检查日期';
    const recent=later?'<section class="ar-notice"><h3>最近检查</h3><dl>'+
      row('检查日期',link('exams',later.id,later.exam_date+' #'+later.id,'ar-link'))+
      row(nextCheckLabel(later),later.next_due?time(later.next_due):'未安排')+'</dl></section>':'';
    const plans=(data.plans||[]).filter(plan=>plan.members?.some(m=>m.employee_id===p?.id&&!m.exam_id));
    const pending=plans.sort((a,b)=>a.due_on.localeCompare(b.due_on));
    const planTitleCounts=new Map();
    for(const plan of pending)planTitleCounts.set(plan.title,(planTitleCounts.get(plan.title)||0)+1);
    const planLinks=pending.map(plan=>{
      const start=daysBetween(today,plan.start_on),end=daysBetween(today,plan.due_on);
      const phase=start>0?(start===1?'明天开始':start+' 天后开始'):end<0?'已截止 '+(-end)+' 天':end===0?'今天截止':'执行中';
      const distinct=planTitleCounts.get(plan.title)>1&&Number.isSafeInteger(plan.id)&&plan.id>0;
      const accessible=distinct?' aria-label="'+h([plan.title,plan.exam_type?lab(plan.exam_type):'', '计划 #'+plan.id].filter(Boolean).join('，'))+'"':'';
      return btn('work-plan',h(plan.title)+icon('arrow'),'data-id="'+plan.id+'"'+accessible,'ar-link')+
        '<span class="ar-window">'+(plan.exam_type?h(lab(plan.exam_type))+' · ':'')+time(plan.start_on)+' 至 '+time(plan.due_on)+' · '+phase+'</span>';
    }).join('<br>');
    const planAction=letter||!p?'':pending.length===1?
      btn('work-plan','查看应检计划','data-id="'+pending[0].id+'"','btn primary'):
      pending.length>1?btn('plan-list','核对 '+pending.length+' 份计划','','btn primary'):
      admin&&Array.isArray(data.plans)&&data.capabilities?.planRosterRevision?
      btn('plan-person',icon('plus')+'为此人建计划','data-id="'+p.id+'"','btn primary'):'';
    const hazards=(Array.isArray(data.hazards)?data.hazards:[]).filter(f=>f.department===p?.department&&f.job===p?.job);
    const hazardLabel=root.OHRoute?.hazardLabeler?.(hazards);
    // Duplicate names can be distinct registrations with different measures.
    const exposures=hazardLabel?hazards.map(item=>{
      const label=hazardLabel(item);
      return label===item.name?h(label):link('hazards',item.id,label,'ar-link');
    }):[...new Set(hazards.map(item=>item.name))].map(h);
    const tasks=letter||!Array.isArray(data.actions)?[]:data.actions.filter(a=>a.exam_id===e.id);
    const taskKey=a=>JSON.stringify([a.title,lab(a.status),a.status==='closed'?'':a.due_date]);
    const taskCounts=new Map();
    for(const task of tasks){const key=taskKey(task);taskCounts.set(key,(taskCounts.get(key)||0)+1);}
    const related=tasks.sort((a,b)=>(a.status==='closed')-(b.status==='closed')||a.due_date.localeCompare(b.due_date)).map(a=>{
      const late=daysBetween(a.due_date,today);
      const deadline=a.status==='closed'?'':' · 任务截止 '+time(a.due_date)+(late>0?' · 逾期 '+late+' 天':'');
      const distinct=taskCounts.get(taskKey(a))>1&&Number.isSafeInteger(a.id)&&a.id>0;
      return link('actions',a.id,distinct?a.title+' · 任务 #'+a.id:a.title,'ar-link')+'<span class="ar-window">'+h(lab(a.status))+deadline+'</span>';
    }).join('<br>');
    const arrangement=letter?'':'<section class="ar-basis"><h3>应检依据</h3><dl>'+
      row('现岗位危害',Array.isArray(data.hazards)?exposures.join('、')||'暂无匹配的危害记录':'危害资料不可用')+
      row('上次检查',check+'<span class="ar-window">'+time(e.exam_date)+' · '+h(lab(e.outcome))+'</span>')+
      (related?row('关联处置',related):'')+
      row('待关联计划',planLinks||(Array.isArray(data.plans)?'暂无待关联计划':'暂时无法读取计划'))+'</dl></section>';
    // A separately frozen plan need not cover the due date shown on this card.
    const action=letter?'核对签收登记':limitedChecks(context)?'核对本部门应检记录':
      days<0?'尽快安排补检':days===0?'今天安排检查':'安排下次检查';
    const dayStamp=date?'<div class="ar-stamp" aria-hidden="true"><span>'+Number(date.slice(5,7))+' 月</span><b>'+Number(date.slice(8))+'</b></div>':'';
    const urgency=letter?'waiting':days<0?'urgent':days===0?'today':'upcoming';
    const overdue=entries.filter(item=>item.date<today).length;
    const due=entries.filter(item=>item.date===today).length;
    const elapsed=daysBetween(date,today);
    const summary=letter?(elapsed>0?'距告知日 '+elapsed+' 天':elapsed===0?'告知日为今天':'告知日期待核对'):
      context.state.dueOn?filterDateLabel(context.state.dueOn,today,(context.candidates||entries).map(item=>item.date))+'应检 · '+entries.length+' 人':
      '已逾期 '+overdue+' 人　·　今天到期 '+due+' 人';
    return '<div class="ar-bar"><span>'+h(summary)+'</span>'+direction+'</div>'+
      '<div class="ar-paper" data-priority="'+urgency+'"><header class="ar-heading"><div><h2 id="ar-title">'+identity+'</h2>'+
      (p?.code?'<span>'+h(p.code)+'</span>':'')+'<strong class="ar-flag">'+h(status)+'</strong></div></header>'+
      (unit?'<p class="ar-dept">'+unit+'</p>':'')+
      '<div class="ar-next">'+dayStamp+'<div><h3>'+action+'</h3><p>'+(letter?'告知日':'下次检查日')+' · '+time(date)+'</p></div></div>'+
      (main||planAction?'<div class="ar-operate">'+planAction+main+'</div>':'')+
      (pending.length>1&&!letter?'<span id="ar-plan-list" tabindex="-1">请按检查类型和执行期选择计划</span>':'')+arrangement+
      (letter?'<section class="ar-check"><h3>'+title+'</h3><dl>'+row('检查记录',check)+row('检查日期',time(e.exam_date))+
        row('管理标记',h(lab(e.outcome)))+(letter&&!later?row(nextCheckLabel(e),e.next_due?time(e.next_due):'未安排'):'')+'</dl></section>'+
      recent:'<details class="ar-history"><summary>上次检查的告知与签收</summary><dl>'+verification+'</dl></details>')+'</div>';
  }

  function connect(host,context,start){
    const {state,entries,letter}=context;
    const pane=host.querySelector('#attention-detail');
    const rows=[...host.querySelectorAll('.attention-row')];
    const menu=host.querySelector('.ar-day select');
    let selected=start;
    const compact=()=>!pane||!pane.getClientRects().length;
    const remember=index=>{
      const entry=entries[index];
      state.attentionSelection={board:state.board,id:letter?entry.e.id:entry.p.id};
      state.attentionViews={...state.attentionViews,[state.board]:state.attentionSelection};
    };
    const select=index=>{
      if(!rows[index])return;
      remember(index);
      if(index===selected)return;
      rows[selected]?.setAttribute('aria-pressed','false');
      rows[index].setAttribute('aria-pressed','true');
      selected=index;
      pane.innerHTML=detail(context,index);
      pane.scrollTop=0;
      const live=host.querySelector('[role=status]');
      if(live)live.textContent=(index+1)+' / '+rows.length+'，'+(entries[index].p?.name||'员工档案不可用');
    };
    const move=index=>{
      if(!rows[index])return;
      select(index);
      rows[index].scrollIntoView({block:'nearest'});
    };
    menu?.addEventListener('change',()=>{
      const action=host.querySelector(menu.value?'.ar-apply-day':'.date-open');
      if(menu.value)action.dataset.date=menu.value;
      action.click();
      // The host replaces the whole workbench when changing the date.
      document.querySelector('.ar-reader .ar-day select')?.focus({preventScroll:true});
    });
    host.addEventListener('click',event=>{
      if(event.target.closest('[data-a="plan-list"]')){
        event.stopPropagation();
        pane.querySelector('.ar-basis [data-a="work-plan"]')?.focus();
        return;
      }
      if(event.target.closest('.date-open')){
        queueMicrotask(()=>document.querySelector('.ar-reader .ar-day select')?.focus({preventScroll:true}));
        return;
      }
      const row=event.target.closest('.attention-row');
      if(row){
        const index=Number(row.dataset.index);
        if(compact()){remember(index);return;}
        event.stopPropagation();
        select(index);
        return;
      }
      const step=event.target.closest('[data-step]');
      if(step){
        event.stopPropagation();
        const delta=Number(step.dataset.step);
        move(selected+delta);
        (pane.querySelector('[data-step="'+delta+'"]:enabled')||pane.querySelector('[data-step]:enabled'))?.focus({preventScroll:true});
      }
    });
    host.addEventListener('keydown',event=>{
      if(event.altKey||event.ctrlKey||event.metaKey||event.isComposing)return;
      const row=event.target.closest('.attention-row');
      if(!row){
        if(pane?.contains(event.target)&&['ArrowLeft','Escape'].includes(event.key)){
          event.preventDefault();rows[selected]?.focus();
        }
        return;
      }
      const index=Number(row.dataset.index);
      const to={ArrowDown:index+1,ArrowUp:index-1,Home:0,End:rows.length-1}[event.key];
      if(to!==undefined){
        event.preventDefault();
        if(rows[to]){move(to);rows[to].focus({preventScroll:true});}
      }else if(!compact()&&['ArrowRight','Enter'].includes(event.key)){
        event.preventDefault();
        select(index);
        const target=pane.querySelector('[data-kind="'+row.dataset.kind+'"][data-a="record"]');
        if(event.key==='Enter'&&target){
          // Preserve the actual row trigger while its duplicate preview link dispatches.
          forwardedRowReads.add(target);
          try{target.click();}finally{forwardedRowReads.delete(target);}
        }else if(event.key==='ArrowRight')target?.focus();
      }
    });
  }

  function render(context){
    const {entries,state,letter,h}=context;
    const saved=state.attentionViews?.[state.board]||state.attentionSelection;
    const start=saved?.board===state.board?Math.max(0,entries.findIndex(({p,e})=>(letter?e.id:p.id)===saved.id)):0;
    const instance=++sequence;
    const group=entry=>{
      const delta=daysBetween(context.today,entry.date);
      return letter?'已登记告知，待登记签收':delta<0?'已逾期':delta===0?'今天到期':delta<=7?'未来 7 天':'8 至 '+(context.snapshot?.windowDays||30)+' 天内';
    };
    const counts=entries.reduce((map,entry)=>{const k=group(entry);map.set(k,(map.get(k)||0)+1);return map;},new Map());
    // Dates and check numbers identify individual notices. When two
    // different people still look alike, the paper receipt identifies them by work code.
    const receiptDates=new Map();
    if(letter)for(const entry of entries){
      if(!entry.p||!entry.date)continue;
      const key=receiptGroup(entry),dates=receiptDates.get(key)||new Map();
      const matching=dates.get(entry.date)||{count:0,people:new Set()};
      matching.count++;
      matching.people.add(entry.p.id);
      dates.set(entry.date,matching);
      receiptDates.set(key,dates);
    }
    const dueIdentities=new Map();
    if(!letter&&!context.data?.user?.department&&!context.data?.user?.enterprise)for(const entry of entries){
      if(!entry.p?.name||!entry.p.code||!entry.date)continue;
      const key=dueGroup(entry);
      dueIdentities.set(key,(dueIdentities.get(key)||0)+1);
    }
    const listContext={...context,receiptDates,dueIdentities};
    const rows=entries.map((entry,i)=>{
      const label=group(entry);
      const heading=letter||state.dueOn||(i&&label===group(entries[i-1]))?'':'<h3 class="ar-group">'+label+'<span>'+counts.get(label)+'</span></h3>';
      return heading+listRow(listContext,entry,i,i===start);
    }).join('');
    const through=context.snapshot?.through;
    const outsideWindow=!entries.length&&state.board==='soon'&&context.snapshot?.status==='ready'&&
      realDay(state.dueOn)&&realDay(through)&&state.dueOn>through;
    const scope=limitedChecks(context)?'<p class="caption" data-ar-check-scope>仅按本部门可见检查计算</p>':'';
    const list='<div class="ar-list">'+listHeader(context,outsideWindow)+scope+'<div class="ar-rows">'+rows+'</div></div>';
    const copy=outsideWindow?'所选日期超出当前提醒范围。可在工作日程查看当天安排。':
      state.dueOn&&state.board==='soon'?'所选日期没有应检人员。':letter?'当前范围没有待登记签收记录。':
      state.board==='overdue'?'当前范围没有检查逾期人员。':'当前范围没有逾期或 '+(context.snapshot?.windowDays||30)+' 天内应检的人员。';
    const scheduleFallback=!entries.length&&state.board==='soon'&&(!state.dueOn||outsideWindow)&&context.snapshot?.status==='ready'&&root.OHSchedule;
    const body=entries.length?'<article id="attention-detail" aria-labelledby="ar-title">'+detail(context,start)+'</article>'+
      '<span role="status" class="visually-hidden"></span>':scheduleFallback?
      '<div class="ar-empty"><span role="status">'+copy+'</span>'+context.btn('area',outsideWindow?'查看当天应检日程':'查看工作日程',
        'data-area="schedule"'+(outsideWindow?' data-date="'+h(state.dueOn)+'"':''),'text-action ar-schedule-fallback')+'</div>':'<p class="ar-empty" role="status">'+copy+'</p>';
    // Scope listeners and data to the freshly mounted view. No document-level
    // handlers or cached employee data remain after navigation or sign-out.
    if(typeof document!=='undefined'&&typeof queueMicrotask==='function')queueMicrotask(()=>{
      const host=document.querySelector('[data-ar-instance="'+instance+'"]');
      if(host){
        connect(host,context,start);
        const scroll=host.querySelector('.ar-rows'),active=host.querySelector('[aria-pressed=true]');
        if(active&&scroll.clientHeight<scroll.scrollHeight){
          const y=active.getBoundingClientRect().top-scroll.getBoundingClientRect().top;
          const prior=saved?.on===(state.dueOn||'')?saved?.offset||0:0;
          scroll.scrollTop=y>=prior&&y+active.offsetHeight<=prior+scroll.clientHeight?prior:Math.max(0,y-48);
        }
        scroll.addEventListener('scroll',()=>{
          const choice=state.attentionViews?.[state.board];
          if(choice&&host.isConnected){choice.offset=scroll.scrollTop;choice.on=state.dueOn||'';}
        },{passive:true});
      }
    });
    return '<section class="attention ar-reader'+(context.table?' ar-compact':'')+'" data-ar-instance="'+instance+'" data-view="'+h(state.board)+'" aria-label="'+h(names[state.board])+'">'+list+body+'</section>';
  }
  root.OHAttentionReader=Object.freeze({render,boardLabel:key=>names[key],
    isForwardedRowRead:target=>forwardedRowReads.has(target)});
})(globalThis);
