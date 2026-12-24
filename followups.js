/* A draft belongs to this browser page and sign-in only. The API is append-only.
   The idempotency key survives a lost response, including a failed snapshot reload. */
(function(root){
 'use strict';
 let drafts=new Map(),adapter,flightSequence=0;
 const noteLimit=500;
 // Match the stored receipt's Python str.strip(), without changing the submitted note or key.
 const storedMemo=note=>note.replace(/^[\p{Z}\x09-\x0d\x1c-\x1f\x85]+|[\p{Z}\x09-\x0d\x1c-\x1f\x85]+$/gu,'');
 const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 const supported=s=>s?.capabilities?.followups===true;
 const available=s=>supported(s)&&Array.isArray(s.followups);
 const rows=(s,id)=>s.followups.filter(n=>n.action_id===id);
 const nextDay=day=>new Date(Date.parse(day+'T00:00:00Z')+86400000).toISOString().slice(0,10);
 const cache=new WeakMap(),activeCache=new WeakMap();
 function reminderProjection(lookup){
  const dates=new Map();
  for(const row of lookup){
   const id=row?.action_id,day=row?.next_on;
   if(!Number.isSafeInteger(id)||id<1||dates.has(id)||typeof day!=='string'||!/^(?!0000)\d{4}-\d{2}-\d{2}$/.test(day))return null;
   const date=new Date(day+'T00:00:00Z');
   if(!Number.isFinite(+date)||date.toISOString().slice(0,10)!==day)return null;
   dates.set(id,day);
  }
  return dates;
 }
 function currentProjection(s){
  const lookup=s.followup_reminders;
  if(!Array.isArray(lookup))return null;
  if(!activeCache.has(lookup))activeCache.set(lookup,reminderProjection(lookup));
  return activeCache.get(lookup);
 }
 function reminderReady(s){
  return supported(s)&&(Object.hasOwn(s,'followup_reminders')?currentProjection(s)!==null:available(s));
 }
 function reminderDate(s,id){
  if(!supported(s))return '';
  // The authorized current-round projection does not depend on optional history.
  // A present but empty/invalid projection never revives an old appointment.
  if(Object.hasOwn(s,'followup_reminders')){
   const date=currentProjection(s)?.get(id);
   if(!date)return '';
   if(Array.isArray(s.actions)){
    if(!s.actions.some(row=>row?.id===id&&['open','in_progress'].includes(row.status)))return '';
   }else if(!available(s))return '';
   return date;
  }
  if(!available(s))return '';
  // Compatibility with an older server without a current-round projection.
  // A null date on the most recent entry stops the previous reminder.
  if(!cache.has(s.followups)){
    const due=new Map();
    for(const row of s.followups)if(!due.has(row.action_id))due.set(row.action_id,row.next_on||'');
    cache.set(s.followups,due);
  }
  return cache.get(s.followups).get(id)||'';
 }
 const field=(host,name)=>host.querySelector('[data-fu="'+name+'"]');
 const unfinishedDate='跟进日期没有填完整。请重新填写，或点「不提醒」。';
 const changed=d=>!!d&&(d.note.trim()||d.day!==d.initial||d.unfinishedDate||d.key);
 const archiveRound=(s,id)=>s?.user?.role==='admin'&&s.capabilities?.taskArchive===true&&Array.isArray(s.archives)?
   s.archives.reduce((n,a)=>a.action_id===id&&Number.isSafeInteger(a.id)&&a.id>n?a.id:n,0):null;
 const nextRound=(s,task,d)=>{
   if(!d||!changed(d)||!['open','in_progress'].includes(task.status)||!task._revision||d.revision===task._revision||!Number.isSafeInteger(d.round))return null;
   const round=archiveRound(s,task.id);return round!==null&&round>d.round?round:null;
 };
 const discardable=(task,d,round)=>!!d&&(task.status==='closed'||round!==null)&&changed(d)&&!d.busy&&!d.key&&!d.receipt;
 const changedReminders=(d,latest)=>{
   const remote=d.initial!==latest,local=d.day!==d.initial;
   return {remote,local,conflict:remote&&local&&d.day!==latest};
 };
 const dateLabel=value=>value||'不提醒';
 const reminder=(value,inDrawer,today)=>{
   const text=(value<today?'跟进已过期':value===today?'今天跟进':'下次跟进')+'　'+esc(value);
   if(inDrawer)return '<span class="fu-next">'+text+'</span>';
   return '<button type="button" class="fu-next" data-a="area" data-area="schedule" data-date="'+esc(value)+'" title="查看当天日程">'+text+adapter.icon('next')+'</button>';
 };
 function log(item){
   const stamp=String(item.created_at||'').slice(0,16).replace('T',' ');
   return '<article><time>'+esc(stamp)+'</time>　'+esc(item.recorded_by)+
     (item.next_on?'　约定跟进 '+esc(item.next_on):item.next_on===null?'　本次无跟进提醒':'')+'<p>'+esc(item.note)+'</p></article>';
 }
 function handoff(latest,date,active,includesArchivedRounds){
  if(!date&&!latest)return '';
  const next=date||'<span class="fu-next-none">'+(active?
   (latest?.next_on?'旧预约仅作历史，本轮请重新安排':'未安排下次跟进提醒'):'任务已办结，当前不提醒')+'</span>';
  const stamp=String(latest?.created_at||'');
  const byline=[stamp?'<time datetime="'+esc(stamp)+'">'+esc(stamp.slice(0,16).replace('T',' '))+'（北京）</time>':'',
    latest?.recorded_by?esc(latest.recorded_by):''].filter(Boolean).join(' · ');
  const label=includesArchivedRounds?'全部历史中的最近纪要（不一定属于本轮）':'最近跟进';
  const entry=latest?'<div class="fu-handoff-latest"><span>'+label+(byline?' · '+byline:'')+'</span><p>'+esc(latest.note)+'</p></div>':'';
  return '<section class="fu-handoff" aria-label="跟进交接"><div class="fu-handoff-head"><strong>跟进交接</strong>'+next+'</div>'+entry+'</section>';
 }
 function render(s,task,inDrawer=false){
  if(!available(s)||!adapter||!task)return '';
  const id=task.id,admin=s.user?.role==='admin',active=task.status!=='closed';
  const notes=rows(s,id),next=active?reminderDate(s,id):'';
  const today=adapter.today(),d=admin&&drafts.get(id);
  if(d&&!changed(d)&&!d.busy)Object.assign(d,{initial:next,day:next,revision:task._revision,round:archiveRound(s,id)});
  const can=admin&&active&&task._revision;
  const history=admin&&notes.length?'<details class="fu-log"><summary>跟进记录 <span>'+notes.length+'</span>'+adapter.icon('down')+'</summary>'+notes.map(log).join('')+'</details>':'';
  const date=next?reminder(next,inDrawer,today):'';
  const latest=admin&&typeof notes[0]?.note==='string'&&notes[0].note.trim()?notes[0]:null;
  // A reopened task's note stream contains every round; a note has no round ID in this view.
  const includesArchivedRounds=active&&latest&&Array.isArray(s.archives)&&s.archives.some(row=>row.action_id===id);
  if(!can&&!date&&!history&&!changed(d))return '';
  const value=d?.unfinishedDate?'':d?d.day:next||'',waiting=d?.busy?' disabled':'';
  const locked=!!d?.key,confirmed=!!d?.receipt,maySend=can||locked;
  const code=esc(value),label=d?.busy?(confirmed?'跟进回读中':'跟进提交中'):
   confirmed?'跟进已保存 · 待回读':locked?'继续跟进 · 结果待确认':changed(d)?'继续跟进 · 未保存':'记录跟进';
  const stale=!!d&&changed(d)&&d.revision!==task._revision&&!d.key;
  const dates=stale&&changedReminders(d,next);
  // Resolve a newer date before enabling the date picker or sending another write.
  const mutable=d?.busy||locked||stale||!can?' disabled':'';
  const staleWarning=dates?.conflict
    ?'跟进提醒有冲突：当前是「'+dateLabel(next)+'」，草稿是「'+dateLabel(d.day)+'」。请选择沿用哪一个；纪要会保留，之后再保存。'
    :dates?.remote
      ?'跟进提醒已更新为「'+dateLabel(next)+'」。核对新版本后会沿用当前提醒，纪要保留。'
      :'任务有新版本。请核对最新记录和提醒日期。';
  const round=stale?nextRound(s,task,d):null;
  const roundNote=round===null?'':'原办理轮次已结束，任务在归档 #'+round+' 后已重开。草稿尚未保存；如继续，将记入当前轮次。 ';
  const warn=locked?d.message||'等待跟进记录回执。':!can?'任务已不可编辑，未提交的内容仍可复制。':stale?roundNote+(round!==null&&!dates?.conflict&&!dates?.remote?'':staleWarning):d?.message||'';
  const warningId='fu-warning-'+id+'-'+(inDrawer?'drawer':'reader');
  const described=' aria-describedby="'+warningId+'"';
  const roundChoice=round===null?described:described+' data-fu-round="'+round+'"';
  const dateDecision=dates?.conflict
    ?'<button type="button" data-fu="accept-current"'+roundChoice+'>'+(round===null?'':'本轮')+'沿用当前提醒</button>'+
      '<button type="button" data-fu="accept-local"'+roundChoice+'>'+(round===null?'':'本轮')+'保留草稿提醒</button>'
    :'<button type="button" data-fu="accept"'+roundChoice+'>'+(round===null?'已核对新版本':'按当前轮次继续编辑')+'</button>';
  // In the workbench the reader's identity header can leave the view while
  // the editor is still on screen. Repeat only its already visible identity.
  const employee=!inDrawer&&admin?root.OHRoute?.journey(s,task)?.employee:null;
  const subjectId=employee?.name?'fu-subject-'+id+'-reader':'';
  const describedBy=[subjectId,locked?warningId:''].filter(Boolean).join(' ');
  const subject=subjectId?'<p class="fu-subject" id="'+subjectId+'"><span>跟进对象：</span> <strong>'+esc(employee.name)+'</strong> '+
   (employee.code?'<span class="fu-subject-code">工号 '+esc(employee.code)+'</span> ':'')+
   '<span>任务 #'+id+'</span></p>':'';
  const editor=can||changed(d)?
   '<details class="fu-write"'+(d?.busy?' data-fu-flight="'+d.flight+'"':'')+(d?.open?' open':'')+'><summary'+(d?.busy?' aria-disabled="true"':'')+'>'+adapter.icon('clipboard')+'<span>'+label+'</span>'+adapter.icon('down')+'</summary>'+
   '<div class="fu-editor">'+subject+
   '<textarea data-fu="note" rows="3" aria-label="跟进纪要（最多 '+noteLimit+' 字）" autocomplete="off" placeholder="记录沟通结果或下一步安排…（最多 '+noteLimit+' 字）"'+waiting+
   (locked?' readonly':'')+(describedBy?' aria-describedby="'+describedBy+'"':'')+'>'+esc(d?.note)+'</textarea>'+
   '<div class="fu-line"><label>下次跟进 <input type="date" data-fu="date" value="'+code+'" min="'+today+'"'+mutable+'></label>'+
   '<button type="button" data-fu="tomorrow"'+mutable+'>明天</button>'+
   '<button type="button" data-fu="none"'+mutable+'>不提醒</button></div>'+
   '<div class="fu-foot"><span data-fu="hint">'+(confirmed?'已收到保存回执':locked?'原提交已锁定':d?.unfinishedDate?unfinishedDate:hint(next,value,today,false))+'</span>'+
   '<button type="button" data-fu="fold"'+waiting+'>收起</button>'+
   (discardable(task,d,round)?'<button type="button" data-fu="discard">放弃未保存草稿</button>':'')+
   (maySend?(stale?dateDecision:
   '<button type="button" data-fu="send" aria-keyshortcuts="Meta+Enter Control+Enter" title="⌘ Enter 或 Ctrl Enter '+(confirmed?'读取':'提交')+'"'+waiting+'>'+(confirmed?(waiting?'正在读取…':'重新读取档案'):waiting?'正在保存…':locked?'核对原提交':'保存跟进')+'</button>'):'')+'</div>'+
   '<p role="alert" data-fu="warning" id="'+warningId+'">'+esc(warn)+'</p></div></details>':'';
  return '<div class="followups" data-task="'+id+'" data-place="'+(inDrawer?'drawer':'reader')+'" data-sensitive-print>'+
   handoff(latest,date,active,includesArchivedRounds)+
   (inDrawer&&admin?'<div class="cw-meta" role="status" data-fu="receipt" aria-atomic="true"></div>':'')+
   editor+'<div class="fu-meta">'+history+'</div></div>';
 }
 function hint(old,value,today,replaying){
  if(!replaying&&old&&value===old&&old<today)return '原跟进日期已过。请选择今天或以后，或点「不提醒」。';
  if(old&&!value)return '保存后结束原提醒';
  if(value===old&&old)return '保留原提醒';
  return value?'保存后加入工作日程':'提醒日期可选';
 }
 function context(host){
  if(!host||!adapter)return;
  const s=adapter.snapshot();
  if(!available(s)||s.user?.role!=='admin')return;
  const id=Number(host.dataset.task),task=s.actions.find(t=>t.id===id);
  if(!task)return;
  const initial=reminderDate(s,id);
  let d=drafts.get(id);
  if(!d){
   d={id,note:'',initial,day:initial,revision:task._revision,round:archiveRound(s,id),open:false};
   drafts.set(id,d);
  }
  return {s,task,d,initial};
 }
 function repaint(host,focus,removeEmpty=false){
  const c=context(host);
  if(!c||!host.isConnected)return;
  const t=document.createElement('template');
  t.innerHTML=render(c.s,c.task,host.dataset.place==='drawer');
  const replacement=t.content.firstElementChild;
  if(!replacement){if(removeEmpty)host.remove();return;}
  host.replaceWith(replacement);
  if(focus)replacement.querySelector(focus)?.focus({preventScroll:true});
  return replacement;
 }
 // A task can be reopened at its other entry point while a save is pending.
 // Settle only editors rendered for this attempt; leave links, history and unrelated focus alone.
 function repaintFailure(source,c,focus){
  const {d,s:sent}=c,live=adapter.snapshot();
  if(drafts.get(d.id)!==d||!available(live)||live.user?.role!=='admin'||
     ['username','department','enterprise'].some(k=>live.user[k]!==sent.user[k]))return;
  const task=live.actions.find(row=>row.id===d.id);if(!task)return;
  const dialogs=[...document.querySelectorAll('dialog[open]')];
  for(const host of document.querySelectorAll('.followups[data-task="'+d.id+'"]')){
   const editor=host.querySelector('.fu-write');
   if(!editor||editor.dataset.fuFlight!==d.flight)continue;
   const active=document.activeElement,restore=(editor.contains(active)||host===source&&(!active||active===document.body))&&
    !dialogs.some(dialog=>!dialog.contains(host));
   const t=document.createElement('template');
   t.innerHTML=render(live,task,host.dataset.place==='drawer');
   const next=t.content.querySelector('.fu-write');if(!next)continue;
   editor.replaceWith(next);
   if(restore)next.querySelector(focus)?.focus({preventScroll:true});
  }
 }
 function update(host,explicitDateChoice=false){
  const c=context(host);if(!c||c.d.busy)return;
  const {d,initial}=c;
  // Until the result is known, retain the original memo, date and receipt key.
  if(d.key)return c;
  const date=field(host,'date'),note=field(host,'note').value;
  // A partial native date reads as empty, just like an intentional clear.
  // After redraw, only a complete date or the explicit shortcut resolves it.
  const incomplete=date.validity?.badInput===true||Boolean(d.unfinishedDate&&!explicitDateChoice&&!date.value);
  const day=incomplete?d.day:date.value;
  if(d.note!==note||d.day!==day||Boolean(d.unfinishedDate)!==incomplete)d.message='';
  Object.assign(d,{note,day,unfinishedDate:incomplete,open:true});
  field(host,'hint').textContent=incomplete?unfinishedDate:hint(initial,day,adapter.today(),!!d.key);
  if(!d.message&&d.revision===c.task._revision)field(host,'warning').textContent='';
  host.querySelector('.fu-write summary span').textContent=changed(d)?'继续跟进 · 未保存':'记录跟进';
  return c;
 }
 async function save(host){
  const c=update(host);if(!c||!c.d.key&&c.task.status==='closed')return;
  const {d,task}=c;
  if(!d.key&&task._revision!==d.revision){repaint(host,'[data-fu=accept], [data-fu=accept-current]');return;}
  const note=d.note.trim();
  // HTML maxlength counts UTF-16 units and can truncate a paste. Keep the
  // whole draft and count Unicode code points as the service does.
  if(!note||note.length>noteLimit*2||[...note].length>noteLimit){
    field(host,'warning').textContent='请填写 1 至 '+noteLimit+' 字的跟进纪要。';field(host,'note').focus();return;
  }
  if(!d.key){
    const date=field(host,'date');
    const valid=date.reportValidity();
    if(d.unfinishedDate)field(host,'warning').textContent=unfinishedDate;
    if(!valid||d.unfinishedDate){date.focus();return;}
  }
  const replaying=!!d.key;
  d.key??=crypto.randomUUID();d.busy=true;d.message='';d.flight=String(++flightSequence);
  host.querySelector('.fu-write').dataset.fuFlight=d.flight;
  const controls=host.querySelectorAll('textarea,input,button[data-fu]');
  controls.forEach(el=>{el.disabled=true;});
  host.querySelector('.fu-write summary').setAttribute('aria-disabled','true');
  host.querySelector('.fu-write summary span').textContent=d.receipt?'跟进回读中':'跟进提交中';
  field(host,'send').textContent=d.receipt?'正在读取…':'正在保存…';
  try{
    // A confirmed append and its readback are separate. Only an unknown
    // append receipt may be retried with the original idempotency key.
    if(!d.receipt){
      const payload={action_id:d.id,note,next_on:d.day||null};
      const response=await adapter.post(payload,d.key,d.revision);
      if(drafts.get(d.id)!==d)return;
      if(!Number.isSafeInteger(response?.id)||response.id<=0||response.record?.id!==response.id||
        response.record.action_id!==d.id||response.record.note!==storedMemo(payload.note)||
        response.record.next_on!==payload.next_on||typeof response.replayed!=='boolean')throw Error('回执不完整');
      d.receipt=response;
    }
    const started=adapter.readMarker?.();
    const response=d.receipt,incoming=await adapter.read();
    if(drafts.get(d.id)!==d)return;
    if(!available(incoming)||!incoming.followups.some(n=>n.id===response.id&&n.action_id===d.id))throw Error('未读取到最新记录');
    const fresh=adapter.selectConfirmedReadback?.(incoming,response.record,started)??incoming;
    drafts.set(d.id,null);
    const marked=d.day&&reminderDate(fresh,d.id)===d.day&&
      fresh.followups.find(n=>n.action_id===d.id)?.id===response.id;
    adapter.sync(fresh,response.replayed?'已核对跟进记录，未重复保存':marked?'已保存跟进，提醒已加入工作日程':'跟进记录已保存',d.id,host.isConnected,host.dataset.place);
  }catch(err){
    if(drafts.get(d.id)!==d)return;
    d.busy=false;
    if(err.status===401||err.status===403){adapter.expired();return;}
    if(d.receipt){
      d.message='已收到保存回执，但暂未刷新档案。请重新读取，不用再次保存。';
      repaintFailure(host,c,'[data-fu=send]');
      return;
    }
    if(!replaying&&err.status===503&&err.code==='database_busy'){
      d.key=null;
      d.message='数据库正忙，本次未保存。原纪要和提醒仍可修改，稍后可手动保存。';
      repaintFailure(host,c,'textarea');
      return;
    }
    const conflict=err.status===409;
    if([400,404,409,422,428].includes(err.status))d.key=null;
    d.message=d.key?'暂时无法确认结果。已锁定原纪要和提醒日期，可复制原文。重连后请点「核对原提交」，不要另录。':err.message;
    if(conflict){
      try{
       const fresh=await adapter.read();
       if(drafts.get(d.id)===d)adapter.sync(fresh,'任务已变化，请核对记录',d.id,host.isConnected);
       return;
      }catch(readError){
        if(drafts.get(d.id)!==d)return;
        if(readError?.status===401){adapter.expired();return;}
        d.message='暂时无法核对版本，请刷新后再试。';
       }
    }
    repaintFailure(host,c,d.key?'[data-fu=send]':'textarea');
  }
 }
 function setup(api){
   adapter=api;
   document.addEventListener('input',e=>{
    const host=e.target.closest?.('.followups');if(host&&e.target.matches('textarea,input'))update(host);
   });
   document.addEventListener('toggle',e=>{
     if(!e.target.matches?.('.fu-write')||!e.target.isConnected)return;
     const host=e.target.closest('.followups'),c=context(host);if(!c)return;
     c.d.open=e.target.open;
     if(c.d.open&&e.target.contains(document.activeElement)){
       field(host,'note').focus({preventScroll:true});
       host.querySelector('.fu-editor')?.scrollIntoView({block:'nearest'});
     }
   },true);
   document.addEventListener('click',e=>{
    // A hidden editor would also hide the result of the in-flight write.
    if(e.target.closest?.('.fu-write summary[aria-disabled="true"]')){e.preventDefault();return;}
    const b=e.target.closest?.('button[data-fu]');if(!b||b.disabled)return;
    const host=b.closest('.followups'),c=context(host);if(!c||c.d.busy)return;
    const a=b.dataset.fu;
    if(a==='send'){save(host);return;}
    if(a==='discard'){
      if(!host.isConnected||!discardable(c.task,c.d,nextRound(c.s,c.task,c.d)))return;
      const fallback=host.closest('#case-root,.task-reader')?.querySelector('[data-cw-heading],#workbench-preview-title');
      const wasOpen=host.querySelector('.fu-log')?.open;
      drafts.delete(c.d.id);
      const log=repaint(host,null,true)?.querySelector('.fu-log');
      if(log&&wasOpen)log.open=true;
      (log?.querySelector('summary')||fallback)?.focus({preventScroll:true});
      return;
    }
    if(a==='fold'){
      c.d.open=false;
      host.querySelector('.fu-write').open=false;
      host.querySelector('.fu-write summary').focus({preventScroll:true});return;
    }
    if(a==='accept'||a==='accept-current'||a==='accept-local'){
      const {task,d,initial:latest}=c;
      if(d.key||!task._revision||task.status==='closed'||d.revision===task._revision)return;
      const round=nextRound(c.s,task,d);
      if((b.dataset.fuRound??'')!==(round===null?'':String(round))){repaint(host,'[data-fu=accept], [data-fu=accept-current]');return;}
      const dates=changedReminders(d,latest);
      if(dates.conflict?a==='accept':a!=='accept')return;
      if(a==='accept-current'||dates.remote&&!dates.local)d.day=latest;
      if(a==='accept-current')d.unfinishedDate=false;
      d.revision=task._revision;d.initial=latest;d.round=archiveRound(c.s,task.id);
      d.message=dates.remote?'已核对提醒：「'+dateLabel(d.day)+'」。纪要尚未保存。':round!==null?'已按当前轮次继续编辑；纪要尚未保存。':'';
      repaint(host,'textarea');return;
    }
    if(a==='tomorrow'||a==='none'){
      const date=field(host,'date');if(a==='none')date.defaultValue='';
      date.value=a==='tomorrow'?nextDay(adapter.today()):'';update(host,true);
    }
   });
   document.addEventListener('keydown',e=>{
    const host=e.target.closest?.('.followups');
    if(!host||!e.target.closest('.fu-write[open]')||e.isComposing||e.keyCode===229)return;
    const action=e.key==='Escape'?'fold':e.key==='Enter'&&(e.metaKey||e.ctrlKey)?'send':'';
    if(action){e.preventDefault();e.stopPropagation();if(!e.repeat)field(host,action)?.click();}
   },true);
   window.addEventListener('beforeunload',e=>{
     if([...drafts.values()].some(changed)){e.preventDefault();e.returnValue=true;}
   });
 }
 // Other views already call last() only for the effective reminder date, not the latest historical memo.
 root.OHFollowups=Object.freeze({setup,render,reminderReady,reminderDate,last:reminderDate,
   hasUnconfirmedWrite:()=>[...drafts.values()].some(d=>d?.key&&!d.receipt),reset(){drafts=new Map();}});
})(globalThis);
