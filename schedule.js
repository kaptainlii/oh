/* Calendar dates are supplied in Beijing time by the application. Use UTC
   arithmetic on those date-only values so local offsets cannot move a day. */
(function (root) {
  'use strict';
  const week=['一','二','三','四','五','六','日'];
  const kinds=[
    {key:'exam',label:'应检',unit:'人'},
    {key:'deadline',label:'任务截止',unit:'项'},
    {key:'follow',label:'跟进提醒',unit:'项'}
  ];
  const utc=value=>new Date(value+'T00:00:00Z');
  const iso=d=>Number.isFinite(+d)&&d.getUTCFullYear()>0&&d.getUTCFullYear()<=9999?d.toISOString().slice(0,10):'';
  const valid=value=>typeof value==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(value)&&iso(utc(value))===value;
  const weekday=value=>(utc(value).getUTCDay()+6)%7;
  const monthLabel=value=>value.slice(0,4)+' 年 '+Number(value.slice(5,7))+' 月';
  const dayLabel=value=>Number(value.slice(5,7))+' 月 '+Number(value.slice(8))+' 日';
  function offset(value,days){
    const d=utc(value);
    d.setUTCDate(d.getUTCDate()+days);
    return iso(d);
  }
  function monthOffset(value,months,preferredDay=Number(value.slice(8))){
    const d=utc(value);
    d.setUTCMonth(d.getUTCMonth()+months+1,0);
    d.setUTCDate(Math.min(preferredDay,d.getUTCDate()));
    return iso(d);
  }

  // Build one index per mounted snapshot. A task can have a deadline and
  // a separate follow-up on the same day. Neither substitutes for the other.
  function indexEvents(data,department){
    const byDay=new Map(),unavailable=new Set();
    const read=(key,label)=>{
      if(Array.isArray(data?.[key]))return data[key];
      unavailable.add(label);
      return [];
    };
    const staff=read('employees','员工档案'),exams=read('exams','检查记录');
    const tasks=read('actions','处置任务'),followups=read('followups','跟进提醒');
    const people=new Map(staff.map(person=>[String(person.id),person]));
    const examPeople=new Map(),latest=new Map(),invalid=new Set(),updates=new Map();
    const matches=person=>!department||person?.department===department;
    const add=(date,event)=>{
      if(!date)return;
      if(!valid(date)){unavailable.add('部分日期');return;}
      if(!byDay.has(date))byDay.set(date,[]);
      byDay.get(date).push(event);
    };
    for(const exam of exams){
      const key=String(exam.employee_id),prior=latest.get(key);
      examPeople.set(String(exam.id),people.get(key));
      if(!valid(exam.exam_date)){invalid.add(key);continue;}
      if(!prior||exam.exam_date>prior.exam_date||
        (exam.exam_date===prior.exam_date&&Number(exam.id)>Number(prior.id)))latest.set(key,exam);
    }
    for(const person of staff){
      if(person.status!=='active'||!matches(person))continue;
      const key=String(person.id),exam=latest.get(key);
      if(invalid.has(key)){unavailable.add('部分检查日期');continue;}
      if(exam?.next_due)add(exam.next_due,{kind:'exam',person,exam});
    }
    if(Array.isArray(data?.followup_reminders)){
      for(const item of data.followup_reminders)updates.set(String(item.action_id),item);
    }else{
      for(const update of followups){
        const key=String(update.action_id),prior=updates.get(key);
        // Old service fallback: keep null too, since it cancels an earlier date.
        if(!prior||Number(update.id)>Number(prior.id))updates.set(key,{id:update.id,next_on:update.next_on});
      }
    }
    for(const task of tasks){
      const person=examPeople.get(String(task.exam_id));
      if(task.status==='closed'||!matches(person))continue;
      if(!['open','in_progress'].includes(task.status)){unavailable.add('部分任务状态');continue;}
      add(task.due_date,{kind:'deadline',person,task});
      add(updates.get(String(task.id))?.next_on,{kind:'follow',person,task});
    }
    return {byDay,dates:[...byDay.keys()].sort(),unavailable:[...unavailable]};
  }
  function counts(items=[]){
    const totals={exam:0,deadline:0,follow:0};
    for(const item of items)totals[item.kind]++;
    return kinds.filter(k=>totals[k.key]).map(k=>({...k,n:totals[k.key]}));
  }
  const summary=list=>list.map(k=>k.label+' '+k.n+' '+k.unit).join('，');
  const control=(key,label,attrs='')=>'<button type="button" data-schedule="'+key+'" '+attrs+'>'+label+'</button>';
  // Month counts use the full departmental index. One filter controls the
  // markers, agenda, next dates and the eligibility of the arrange action.
  function filterMonth(model,day,kind){
    const month=day.slice(0,7);
    const totals={all:0,exam:0,deadline:0,follow:0},byDay=new Map();
    for(const value of model.dates){
      const list=model.byDay.get(value);
      if(value.startsWith(month)){
        totals.all+=list.length;
        for(const row of list)totals[row.kind]++;
      }
      const visible=kind==='all'?list:list.filter(row=>row.kind===kind);
      if(visible.length)byDay.set(value,visible);
    }
    return {byDay,dates:[...byDay.keys()],totals,kind,unavailable:model.unavailable};
  }
  function filterBar({kind,totals},day,followUnknown){
    return [{key:'all',label:'全部'},...kinds].map(item=>{
      const {key,label}=item;
      const mark=key==='all'?'':'<i data-kind="'+key+'"></i>';
      const unknown=key==='follow'&&followUnknown;
      const caption=monthLabel(day)+'，'+label+'，'+(unknown?'暂不可用':totals[key]+' 项');
      return control('filter',mark+label+'<b>'+ (unknown?'—':totals[key])+'</b>',
        'data-category="'+key+'" aria-label="'+caption+'" title="'+caption+'" aria-pressed="'+(kind===key)+'"');
    }).join('');
  }

  function grid({today,icon},model,day){
    const month=day.slice(0,7),first=month+'-01';
    const end=utc(first);
    end.setUTCMonth(end.getUTCMonth()+1,0);
    const lead=weekday(first),length=Math.ceil((lead+end.getUTCDate())/7)*7;
    const arrow=(key,label,svg,delta)=>control(key,icon(svg),'aria-label="'+label+'"'+(monthOffset(day,delta)?'':' disabled'));
    const navigation='<div class="sc-controls">'+arrow('prev','上个月','back',-1)+
      control('today','今天','aria-label="回到今天"')+arrow('next','下个月','next',1)+'</div>';
    const headings=week.map(label=>'<span role="columnheader" aria-label="星期'+label+'">'+label+'</span>').join('');
    let weeks='';
    for(let start=0;start<length;start+=7){
      weeks+='<div class="sc-week" role="row">';
      for(let col=0;col<7;col++){
        const value=offset(first,start+col-lead);
        if(!value){weeks+='<span role="gridcell"></span>';continue;}
        const selected=value===day,current=value===today,other=!value.startsWith(month);
        const items=model.byDay.get(value)||[],totals=counts(items);
        const description=value+' 星期'+week[col]+(current?'，今天':'')+(items.length?'，'+summary(totals):'');
        const markers=totals.map(k=>'<i data-kind="'+k.key+'"></i>').join('');
        const firstLabel=totals.length>1?items.length+' 项':totals.length?totals[0].label+' '+totals[0].n:'';
        const marks=items.length?'<span class="sc-marks" data-category="'+(totals.length===1?totals[0].key:'mixed')+'" aria-hidden="true">'+markers+'<small>'+firstLabel+'</small></span>':'';
        const number=Number(value.slice(8));
        const dayNumber=other?'<span><span class="sc-outside-prefix" aria-hidden="true">'+Number(value.slice(5,7))+'/</span>'+number+'</span>':number;
        weeks+='<div role="gridcell" aria-selected="'+selected+'"><button type="button" class="sc-day" data-day="'+value+
          '" tabindex="'+(selected?0:-1)+'" aria-label="'+description+'" title="'+description+'"'+(current?' aria-current="date"':'')+
          (other?' data-outside':'')+'><span class="sc-number">'+dayNumber+'</span>'+marks+'</button></div>';
      }
      weeks+='</div>';
    }
    return '<section class="sc-calendar" aria-labelledby="sc-month"><div class="sc-bar"><h2 id="sc-month">'+monthLabel(day)+'</h2>'+navigation+'</div>'+
      '<div role="grid" aria-labelledby="sc-month" aria-describedby="sc-keys" class="sc-grid"><div role="row" class="sc-week sc-weekdays">'+headings+'</div>'+weeks+'</div>'+
      '<span class="visually-hidden" id="sc-keys">用方向键选日期，Home 和 End 跳到本周首尾，Page Up 和 Page Down 切换月份。</span></section>';
  }

  const taskSubtitle=({person,task})=>
    [person?.name,task.owner&&'责任人 '+task.owner].filter(Boolean).join(' · ');
  function eventRow({btn,icon,lab,h,today},item,day,showTaskId){
    const {kind,person,task,exam}=item;
    const title=task?task.title:person.name;
    const category=kinds.find(k=>k.key===kind);
    const unit=person?[person.department,person.job].filter(Boolean).join(' / '):'';
    const detail=task?taskSubtitle(item):[person.code,unit].filter(Boolean).join(' · ');
    const link=task?'actions':'employees',id=task?task.id:person.id;
    const late=day<today?Math.round((utc(today)-utc(day))/86400000):0;
    const delay=late?'<span class="sc-delay">'+(kind==='follow'?'提醒已过 ':'已逾期 ')+late+' 天</span>':'';
    const extra=task?lab(task.status):'上次检查 '+exam.exam_date;
    const copy='<span class="sc-kind"><i data-kind="'+kind+'"></i>'+category.label+'</span><strong>'+h(title)+'</strong>'+
      '<span class="sc-sub">'+h(detail)+'</span><span class="sc-extra">'+h(extra)+
      (showTaskId?' · 任务 #'+h(task.id):'')+delay+'</span>'+icon('next');
    // One task can legitimately be both a deadline and a follow-up on this day.
    return '<li>'+btn('record',copy,'data-kind="'+link+'" data-id="'+h(id)+'" data-schedule-event="'+kind+
      '" data-schedule-date="'+day+'"','sc-record')+'</li>';
  }
  function agenda(options,model,day,followUnknown){
    const {byDay,dates,unavailable}=model;
    const {today,icon}=options,events=byDay.get(day)||[];
    const label=dayLabel(day)+'　星期'+week[weekday(day)];
    const filter=kinds.find(k=>k.key===model.kind);
    const clearFilter=filter?control('reset','查看全部类型'):'';
    const unknown=model.kind==='follow'&&followUnknown;
    const emptyMessage=unknown?'跟进提醒暂不可用。':
      (unavailable.length?'已读取的记录中，':'')+(filter?'当天没有'+filter.label+'。':'当天没有日程。');
    // Two checks can generate indistinguishable tasks. Disambiguate only
    // matching rows of the same event type in this day's agenda.
    const taskKey=event=>JSON.stringify([event.kind,event.task.title,taskSubtitle(event),options.lab(event.task.status)]);
    const duplicates=new Map();
    for(const event of events)if(event.task){
      const key=taskKey(event);
      duplicates.set(key,(duplicates.get(key)||0)+1);
    }
    const rows=events.length?'<ul class="sc-events">'+events.map(event=>{
      const showTaskId=event.task&&duplicates.get(taskKey(event))>1;
      return eventRow(options,event,day,showTaskId);
    }).join('')+'</ul>':
      '<p class="sc-empty">'+emptyMessage+clearFilter+'</p>';
    const following=dates.filter(d=>d>day).slice(0,3);
    // The upcoming jumps follow the selected day, not the system clock.
    // A past selection may therefore list yesterday and today here.
    const afterHeading=day===today?'接下来':
      (day.slice(0,4)!==today.slice(0,4)?day.slice(0,4)+' 年 ':'')+dayLabel(day)+'之后的日程';
    const earlier=dates.filter(d=>d<day).at(-1);
    const show=following.length?following:earlier?[earlier]:[];
    const jumps=show.map(d=>{
      const when=(d.slice(0,4)!==day.slice(0,4)?d.slice(0,4)+' 年 ':'')+dayLabel(d);
      const entries=counts(byDay.get(d)).map(k=>'<span><i data-kind="'+k.key+'"></i>'+k.label+' '+k.n+'</span>').join('');
      return control('jump','<time datetime="'+d+'">'+when+'</time><span class="sc-counts">'+entries+'</span>'+icon('next'),'data-target="'+d+'"');
    }).join('');
    const hasArrangeEntry=options.data?.user?.role==='admin'&&events.some(row=>row.kind==='exam');
    const canArrange=hasArrangeEntry&&typeof root.mountPlanWorkspace==='function'&&root.OHPlanArrange?.ready?.(options.data);
    return '<aside class="sc-agenda" aria-labelledby="sc-selected"><div class="sc-bar"><h2 id="sc-selected" tabindex="-1"><time datetime="'+day+'">'+label+'</time></h2>'+
      (day===today?'<span class="sc-today">今天</span>':'')+'<span class="sc-total">'+
      (unknown?'<span aria-hidden="true">—</span><span class="visually-hidden">跟进提醒暂不可用</span>':events.length+' 项')+'</span></div>'+
      (canArrange?options.btn('arrange','按当天应检人员编排'+icon('next'),'data-arrange-day="'+day+'"','sc-arrange'):
        hasArrangeEntry?'<p class="sc-sub">当前无法从日程编排应检计划。</p>':'')+rows+
      (jumps?'<section class="sc-upcoming"><h3>'+(following.length?afterHeading:'上一日程')+'</h3>'+jumps+'</section>':'')+
      '<span class="visually-hidden" role="status" aria-live="polite">'+day+'，'+(unknown?'跟进提醒暂不可用':events.length?summary(counts(events)):'当天无已读日程')+'</span></aside>';
  }
  function content(options,model,day){
    const view=filterMonth(model,day,options.state.scheduleKind);
    const followUnknown=!Array.isArray(options.data?.followup_reminders)&&!Array.isArray(options.data?.followups);
    const legend=filterBar(view,day,followUnknown);
    const asOf=options.today,live=options.getToday?.();
    const dateNotice=valid(asOf)&&options.getToday?'<aside class="date-refresh" data-date-kind="schedule" data-schedule-as-of="'+asOf+'"'+
      (valid(live)&&live!==asOf?'':' hidden')+'><span role="status">北京时间已换日，当前仍按 <time datetime="'+asOf+'">'+asOf+
      '</time> 标记今天和逾期。更新日期不会重读日程记录。</span>'+control('read-day','按新日期查看','class="btn"')+'</aside>':'';
    const missing=model.unavailable.length?'<div class="sc-warning" role="status">'+model.unavailable.join('、')+'暂不可用。'+
      options.btn('refresh','重新读取','','text-action')+'</div>':'';
    return '<header class="sc-header"><h1 id="view-title" tabindex="-1">工作日程</h1>'+
      '<div class="sc-legend" role="group" aria-label="按日程类型筛选，数字为所选月份事项数">'+legend+'</div></header>'+dateNotice+missing+
      '<div class="sc-layout">'+grid(options,view,day)+agenda(options,view,day,followUnknown)+'</div>';
  }
  function render(options){
    const {data,state,today}=options;
    const day=valid(state.scheduleDay)?state.scheduleDay:today;
    if(!valid(day))return '<section class="schedule"><h1 id="view-title" tabindex="-1">工作日程</h1><p role="status">当前日期不可用。</p></section>';
    state.scheduleDay=day;
    if(!kinds.some(k=>k.key===state.scheduleKind))state.scheduleKind='all';
    return '<section class="schedule" aria-labelledby="view-title" data-sensitive-print>'+
      content(options,indexEvents(data,state.department),day)+'</section>';
  }
  // Only the current schedule listens to navigation. Detail links bubble to the
  // host unchanged so its existing back, focus and permissions still apply.
  const listeners=new WeakMap();
  function activate(options){
    const host=root.document?.querySelector('#shell-body .schedule');
    if(!host)return;
    const {state,today,data}=options;
    let index,asOf=today,preferredMonthDay;
    function currentDay(){
      const next=options.getToday?.();
      return valid(next)?next:asOf;
    }
    function choose(day,restore,shown=asOf){
      if(!valid(day))return;
      preferredMonthDay=undefined;
      state.scheduleDay=day;asOf=shown;
      index??=indexEvents(data,state.department);
      host.innerHTML=content({...options,today:asOf},index,day);
      let focus=restore==='filter'||restore==='reset'?host.querySelector('[data-schedule="filter"][aria-pressed="true"]'):
        restore&&host.querySelector('[data-schedule="'+restore+'"]:enabled');
      if(restore==='reset'&&focus?.getBoundingClientRect){
        const doc=root.document,top=doc.querySelector('.deskbar')?.getBoundingClientRect().bottom||0;
        const shelf=doc.querySelector('.pocket')?.getBoundingClientRect();
        const bottom=shelf?.height&&shelf.top>top?Math.min(root.innerHeight,shelf.top):root.innerHeight;
        const visible=el=>{
          const box=el.getBoundingClientRect();
          return box.height>0&&box.top>=top&&box.bottom<=bottom;
        };
        // Keep the agenda in view when reset was invoked below a stacked month.
        const heading=host.querySelector('#sc-selected');
        if(heading&&!visible(focus)){
          focus=heading;
          if(!visible(heading))heading.scrollIntoView({block:'nearest',inline:'nearest',behavior:'instant'});
        }
      }
      (focus||host.querySelector('[data-day="'+day+'"]'))?.focus({preventScroll:true});
    }
    // Keep the requested day only between month controls on this mount.
    // A short month shows its actual last day, not a date in the next month.
    function chooseMonth(delta,restore){
      const wanted=preferredMonthDay??Number(state.scheduleDay.slice(8));
      const day=monthOffset(state.scheduleDay,delta,wanted);
      if(!day)return;
      choose(day,restore);
      preferredMonthDay=wanted;
    }
    function revealSelectedDay(){
      host.querySelector('[data-day][tabindex="0"]')?.scrollIntoView({block:'nearest',inline:'nearest'});
    }
    function revealMonthBar(){
      const bar=host.querySelector('.sc-calendar > .sc-bar');
      if(!bar)return;
      const row=bar.getBoundingClientRect(),doc=root.document;
      const top=doc.querySelector('.deskbar')?.getBoundingClientRect().bottom||0;
      const shelf=doc.querySelector('.pocket')?.getBoundingClientRect();
      const bottom=shelf?.height&&shelf.top>top?Math.min(root.innerHeight,shelf.top):root.innerHeight;
      if(row.top<top)root.scrollBy({top:row.top-top-4,behavior:'instant'});
      else if(row.bottom>bottom)root.scrollBy({top:row.bottom-bottom+4,behavior:'instant'});
    }
    function click(event){
      const button=event.target.closest('button[data-schedule],button[data-day]');
      if(!button||!host.contains(button)||button.disabled)return;
      const {day,schedule,target,category}=button.dataset;
      if(day){choose(day);revealSelectedDay();}
      else if(schedule==='filter'||schedule==='reset'){
        const next=kinds.some(k=>k.key===category)?category:'all';
        if(schedule==='filter'&&next===state.scheduleKind){button.focus({preventScroll:true});return;}
        state.scheduleKind=next;
        choose(state.scheduleDay,schedule);
      }
      else if(schedule==='jump'){
        // The agenda can be far below the month grid on a zoomed desktop.
        choose(target);revealSelectedDay();
      }
      else if(schedule==='read-day'){
        choose(state.scheduleDay,null,currentDay());revealSelectedDay();
      }
      else if(schedule==='today'){
        const current=currentDay();choose(current,'today',current);
      }
      else if(schedule==='prev'||schedule==='next'){
        chooseMonth(schedule==='prev'?-1:1,schedule);
        if(event.isTrusted&&event.detail===0)revealMonthBar();
      }
    }
    function keydown(event){
      if(event.isComposing||event.defaultPrevented||event.ctrlKey||event.altKey||event.metaKey)return;
      const day=event.target.closest('button[data-day]')?.dataset.day;
      if(!day)return;
      const step={ArrowLeft:-1,ArrowRight:1,ArrowUp:-7,ArrowDown:7,Home:-weekday(day),End:6-weekday(day)};
      if(Object.hasOwn(step,event.key)){
        event.preventDefault();choose(offset(day,step[event.key]));
      }else if(['PageUp','PageDown'].includes(event.key)){
        event.preventDefault();chooseMonth((event.key==='PageUp'?-1:1)*(event.shiftKey?12:1));
      }else return;
      revealSelectedDay();
    }
    listeners.get(host)?.abort();
    const controller=new AbortController();
    listeners.set(host,controller);
    host.addEventListener('click',click,{signal:controller.signal});
    host.addEventListener('keydown',keydown,{signal:controller.signal});
  }
  root.OHSchedule=Object.freeze({render,activate});
})(globalThis);
