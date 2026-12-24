/* Workbench components receive the authorized snapshot from app.js.
   No secondary data cache, patient identifiers or selection in storage. */
(function(root) {
  'use strict';
  const esc=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const short=date=>date?.slice(5).replace('-','/')||'';
  const marker='<svg width="12" height="12" viewBox="0 0 12 12" fill="none" aria-hidden="true"><path d="M2.5 6.2 5 8.6 9.8 3.5" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"/></svg>';
  const out='<svg width="14" height="14" viewBox="0 0 16 16" fill="none" aria-hidden="true"><path d="M4 12 12 4 M4.5 4H12v7.5" stroke="currentColor" stroke-width="1.45" stroke-linecap="round" stroke-linejoin="round"/></svg>';

  function lead(state,data,snapshot){
    if(state.board==='tasks')return null;
    const field=state.board==='awaiting'?'signatures':'checks';
    const count=snapshot?.panels?.[field]?.rows.find(item=>item.bucket===state.board)?.count;
    if(count==null)return '暂时无法核对这份清单。';
    if(state.board==='overdue')return count?'有 '+count+' 名在岗员工已超过下次检查日期。':'没有检查逾期的在岗员工。';
    if(state.board==='awaiting')return count?'有 '+count+' 份检查结果已告知，等待本人签收。':'已告知的检查结果均无待签收项。';
    const days=root.OHRoute.calendar(data,snapshot);
    const day=days?.find(item=>item.date===state.dueOn);
    if(day)return short(day.date).replace('/',' 月 ')+' 日有 '+day.count+' 人应检。';
    return count?'未来 '+(snapshot.windowDays||30)+' 天内有 '+count+' 人应检'+(days?.[0].count?'，其中今天 '+days[0].count+' 人。':'。'):'未来 '+(snapshot.windowDays||30)+' 天内没有应检人员。';
  }
  function board({entries,data,state,snapshot,btn,icon}){
    const withOverview=entries.length===3&&!!root.OHInbox?.work;
    const windows={tasks:['项','未办结处置'],soon:['人','逾期及近期应检'],awaiting:['份','待登记签收']};
    const tabs=entries.map(([key,label,count])=>{
      const [unit,meaning]=windows[key]||['',''];
      const content=withOverview?'<span class="harbor-tab-label">'+esc(label)+'</span><span class="harbor-tab-count"><b>'+esc(count??'—')+'</b>'+
        (count==null?'<small class="visually-hidden">数据暂不可用</small>':'<small>'+esc(unit)+'</small>')+'</span><span class="harbor-tab-meaning">'+esc(meaning)+'</span>':
        '<span>'+esc(label)+'</span><b>'+esc(count??'—')+'</b>';
      return btn('board',content,'data-board="'+key+'" aria-pressed="'+(state.board===key)+'"','harbor-tab');
    }).join('');
    const days=root.OHInbox&&state.board!=='soon'?null:root.OHRoute.calendar(data,snapshot);
    let chart='';
    const calendarMode=days&&root.OHInbox?.dates;
    if(days&&!calendarMode){
      const max=Math.max(2,...days.map(day=>day.count));
      const marks=days.map(({date,count},i)=>{
        const active=state.dueOn===date, title=(i===0?'今天 · ':'')+short(date)+' 应检 '+count+' 人';
        const style='--height:'+Math.round(30+70*count/max)+'%';
        return count?btn('due-day','<i style="'+style+'"></i><span aria-hidden="true">'+title+'</span>',
          'aria-pressed="'+active+'" aria-label="'+title+'" data-date="'+date+'"','day-mark'):
          '<span class="day-mark" aria-hidden="true" title="'+title+'"><i></i></span>';
      }).join('');
      chart='<section class="check-dates" aria-label="在岗人员应检日历">'+
        '<div class="date-key">'+btn('all-dates',icon('calendar')+'应检日历 '+icon('next'),'aria-label="查看未来 '+(days.length-1)+' 天应检名单，含今天"','date-open')+
        '<time>'+(state.dueOn?short(state.dueOn)+' · '+(days.find(d=>d.date===state.dueOn)?.count||0)+' 人':short(days[0].date)+' – '+short(days.at(-1).date))+'</time></div>'+ 
        '<div class="date-marks">'+marks+'</div></section>';
    }
    if(calendarMode)chart=root.OHInbox.dates({days,selected:state.dueOn,btn,icon});
    if(chart&&root.OHInbox)chart='<details class="calendar-disclosure"><summary>'+icon('calendar')+'应检日历'+icon('down')+'</summary>'+chart+'</details>';
    const groupName=withOverview?'aria-labelledby="workbench-queue-label"':'aria-label="工作交接总览"';
    const groupLabel=withOverview?'<span class="harbor-queue-label" id="workbench-queue-label">工作队列</span>':'';
    return '<div class="harbor-summary"><div class="harbor-tabs'+(withOverview?' harbor-overview':'')+'" role="group" '+groupName+'>'+groupLabel+tabs+'</div>'+chart+'</div>';
  }

  function preview({data,record:r,admin,today,lab,btn,rec,actions,arrows}) {
    const {employee:p,exam:e,notice:n,phase}=root.OHRoute.journey(data,r);
    const target='data-kind="actions" data-id="'+r.id+'"';
    const trigger=(mode,txt)=>btn('quick-note',txt+out,'data-command="'+mode+'" data-kind="exams" data-id="'+e.id+'"','track-action');
    const recordLink=(kind,id,txt)=>btn('record',esc(txt)+out,'data-kind="'+kind+'" data-id="'+id+'"','record-hop');
    const date=value=>'<time datetime="'+esc(value)+'">'+esc(value)+'</time>';
    const node=(tone,label,value,tag='')=>'<li data-stage="'+tone+'"><i aria-hidden="true">'+(tone==='done'?marker:'')+'</i><span>'+label+tag+'</span><span>'+value+'</span></li>';
    const canWrite=admin&&e&&e.exam_date<=today;
    let path='';
    if(e){
      path+=node('done',recordLink('exams',e.id,lab(e.exam_type)+'检查'),date(e.exam_date),
        '<small class="exam-label" data-outcome="'+esc(e.outcome)+'">'+esc(lab(e.outcome))+'</small>');
      if(phase==='unavailable')path+=node('unknown','告知与签收','数据不可用');
      else {
        const first=canWrite&&data.capabilities?.noticeExamRevision===true&&e._revision;
        path+=node(n?'done':'next','告知登记',n?date(n.notified_on):first?trigger('notice','登记告知'):'未登记告知');
        path+=node(n?.receipt_on?'done':n?'next':'later','签收登记',
          n?.receipt_on?date(n.receipt_on):!n?'待告知':canWrite?trigger('receipt','登记签收'):'待签收');
      }
    }else path=node('unknown','关联检查','暂无记录');
    const person=p?recordLink('employees',p.id,p.name):'未关联员工';
    const job=p?'<span>'+[p.department,p.job].filter(Boolean).map(esc).join(' / ')+'</span>':'';
    const finish=actions||btn('record','查看任务详情',target,'btn primary');
    return '<aside class="preview route-preview" id="workbench-task-preview" aria-label="处置预览">'+
      '<div class="route-person"><h2 id="workbench-preview-title" tabindex="-1">'+person+'</h2>'+job+arrows+'</div>'+
      '<ol class="exam-path" aria-label="关联检查及告知进度">'+path+'</ol>'+
      '<div class="separate-task"><div class="route-title">'+recordLink('actions',r.id,r.title)+
      '<span data-status="'+esc(r.status)+'">'+esc(lab(r.status))+'</span></div>'+
      '<dl><div><dt>责任人</dt><dd>'+esc(r.owner||'—')+'</dd></div>'+
      '<div><dt>任务截止</dt><dd class="'+(r.due_date&&r.due_date<today?'late':'')+'">'+(r.due_date?date(r.due_date):'未安排')+'</dd></div></dl>'+
      finish+'</div></aside>';
  }
  root.OHHarbor=Object.freeze({preview,board,lead});
})(globalThis);
