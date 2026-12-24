/* Drop-in case view; no session owner, storage, fetch configuration, or route takeover. */
/* Shared scoped log disclosure, using only the current authenticated bootstrap snapshot. */
const auditEntities=Object.freeze({employees:'员工档案',hazards:'岗位危害',plans:'应检计划',exams:'检查',actions:'处置任务',notices:'告知'});
const safeAudit=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const auditId=v=>(typeof v==='string'||typeof v==='number'&&Number.isSafeInteger(v))&&/^[1-9][0-9]{0,17}$/.test(String(v))?String(v):'';
const AUDIT_WINDOW=12;
function readableAuditTime(value){
  if(typeof value!=='string'||!value.trim())return '未留存时间';
  if(/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\+08:00$/.test(value)&&!isNaN(Date.parse(value)))
    return '<time datetime="'+safeAudit(value)+'">'+safeAudit(value.replace('T',' ').slice(0,19))+'（北京）</time>';
  return safeAudit(value);
}
export function renderRecordAudit(snapshot,entity,id,{includeExistingExamRelations=false}={}){
  // An audit row is not an access grant. Check role and current business record before turning any event into markup.
  if(snapshot?.user?.role!=='admin'||!Object.hasOwn(auditEntities,entity)||entity==='notices'||!Array.isArray(snapshot.audit))return '';
  const key=auditId(id);
  if(!key||!Array.isArray(snapshot[entity])||!snapshot[entity].some(r=>auditId(r?.id)===key))return '';
  const related=entity==='exams'&&includeExistingExamRelations;
  const linkedTasks=new Set(related&&Array.isArray(snapshot.actions)?snapshot.actions
    .filter(x=>auditId(x?.exam_id)===key).map(x=>auditId(x?.id)).filter(Boolean):[]);
  const own=[], extra=[];
  let ownCount=0,extraCount=0;
  // Bootstrap gives audit in descending ledger ID; keep that order while rendering at most 12 per scope.
  for(const row of snapshot.audit){
    const target=auditId(row?.entity_id);
    if(!target||!auditId(row?.id))continue;
    if(row.entity===entity&&target===key){ownCount++;if(own.length<AUDIT_WINDOW)own.push(row);}
    else if(related&&(row.entity==='notices'&&target===key||row.entity==='actions'&&linkedTasks.has(target))){
      extraCount++;if(extra.length<AUDIT_WINDOW)extra.push(row);
    }
  }
  if(!ownCount&&!extraCount)return '';
  const rows=(list,n)=>'<ol class="record-audit-events">'+list.map(a=>
    '<li><strong>'+safeAudit(a.action||'未留存操作名称')+'</strong>'+
    '<span>'+readableAuditTime(a.created_at)+' · 账号 '+safeAudit(a.actor||'未留存')+'</span>'+
    '<span>'+safeAudit(auditEntities[a.entity])+' #'+safeAudit(a.entity_id)+' · 日志流水 #'+safeAudit(a.id)+'</span></li>').join('')+'</ol>'+
    (n>AUDIT_WINDOW?'<p class="record-audit-note">共 '+n+' 条，此处仅显示最近 '+AUDIT_WINDOW+' 条。</p>':'');
  const label=(entity==='actions'||entity==='plans')&&ownCount>AUDIT_WINDOW
    ?'本记录日志 · 显示最近 '+AUDIT_WINDOW+' 条，共 '+ownCount+' 条'
    :ownCount?'本记录日志 · '+ownCount+' 条':'关联留痕 · '+extraCount+' 条';
  return '<details class="record-audit" data-sensitive-print><summary>'+label+'</summary><div class="record-audit-body">'+
    (ownCount?(extraCount?'<p class="record-audit-scope">仅本记录 · '+ownCount+' 条</p>':'')+rows(own,ownCount):
       '<p class="record-audit-note">当前未找到此检查本身的日志。</p>')+
    (extraCount?'<section class="record-audit-related" aria-label="关联留痕，非本记录"><h3>关联留痕 · '+extraCount+' 条</h3>'+
       '<p class="record-audit-note">以下是同一检查的告知及已关联处置，不计入本记录日志。</p>'+rows(extra,extraCount)+'</section>':'')+
    '<p class="record-audit-note">一般操作日志仅记录操作事件；模拟告知签收日期的更正日志另留存前后值和原因。</p></div></details>';
}
export const createCaseWorkspace = (()=>{
  const g = globalThis;
  const esc=(v)=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const today=()=>new Date(Date.now()+8*3600000).toISOString().slice(0,10);
  const knownDay=day=>typeof day==='string'&&/^\d{4}-\d\d-\d\d$/.test(day)&&Number.isFinite(Date.parse(day))&&
    new Date(day).toISOString().slice(0,10)===day;
  const label={open:'待处理',in_progress:'处理中',closed:'已办结',entry:'上岗前',periodic:'在岗期间',exit:'离岗时',normal:'正常',review:'需复查',restriction:'岗位限制'};
  const name={exams:'检查档案',actions:'处置任务'};
  const readOnlySnapshotHint='此处显示最近一次读取的数据。要核对最新状态，请关闭详情后点顶部的「刷新数据」。';
  const same=(a,b)=>String(a??'')===String(b??'');
  const format=(s)=>esc(Object.hasOwn(label,s)?label[s]:(s||'—'));
  const date=(v,empty='未登记')=>v?`<time datetime="${esc(v)}">${esc(String(v).replace('T',' ').replace(/\+08:00$/,'（北京）'))}</time>`:esc(empty);
  const dot=(s,type='neutral')=>`<span class="cw-dot cw-${type}">${esc(s)}</span>`;
  const taskDot=(a)=>dot(label[a.status]??'状态未知', a.status==='closed'?'ok':a.status==='open'?'wait':'neutral');
  function deadlineCaption(due,day){
    // 两端均为北京时间的日历日，按 UTC 日期相减，避免浏览器时区影响天数。
    const days=(Date.parse(day)-Date.parse(due))/86400000;
    return days===0?['cw-due-today','今日到期']:days>0?['cw-overdue',`逾期 ${days} 天`]:['',''];
  }
  function deadlineNote(task){
    if(!['open','in_progress'].includes(task.status)||!/^\d{4}-\d\d-\d\d$/.test(task.due_date))return '';
    const [cls,caption]=deadlineCaption(task.due_date,today());
    return `<span data-cw-due="${esc(task.due_date)}" class="${cls}"${caption?'':' hidden'}>${caption}</span>`;
  }
  const fact=(k,v)=>`<div><dt>${esc(k)}</dt><dd>${v}</dd></div>`;
  const section=(title,body,area,cap='',headExtra='')=>`<section class="cw-doc cw-${area}" aria-label="${esc(title)}">${cap?`<p class="cw-kicker">${esc(cap)}</p>`:''}<div class="cw-section-title"><h2>${esc(title)}</h2>${headExtra}</div>${body}</section>`;
  const text=(value,fallback='—')=>esc(value||fallback);
  const option=(key,current)=>`<option value="${key}" ${key===current?'selected':''}>${format(key)}</option>`;
  const link=(kind,id,title,describedBy='')=>`<button type="button" class="cw-link" data-cw-kind="${esc(kind)}" data-cw-id="${esc(id)}"${describedBy?` aria-describedby="${esc(describedBy)}"`:''}>${esc(title)} <span aria-hidden="true">→</span></button>`;
  const button=(key,title,strong=false)=>`<button type="button" class="cw-button ${strong?'cw-strong':''}" data-cw-command="${key}">${esc(title)}</button>`;
  const ownerLabel='业务责任人 / 岗位';
  const reviews={title:'任务',owner:ownerLabel,due_date:'截止日期',status:'处置状态',resolution:'处理结果',exam_type:'检查类型',exam_date:'检查日期',outcome:'管理标记',next_due:'下次检查日期',notes:'备注',notified_on:'书面告知日期',receipt_on:'签收日期'};
  const types=['entry','periodic','exit'], outcomes=['normal','review','restriction'], states=['open','in_progress','closed'];
  const reviewList=(fields)=>`<dl class="cw-review-fields">${fields.map(([key,value])=>
    fact(reviews[key]||key,['status','exam_type','outcome'].includes(key)?format(value):text(value))).join('')}</dl>`;
  const modeLabels={notice:'登记书面告知',receipt:'登记签收',noticeCorrect:'纠正登记日期',finish:'填写结果并办结',reopen:'重新打开任务',taskEdit:'编辑任务',examEdit:'编辑检查',newTask:'新增处置'};
  // Compare only submitted archive text with the server's str.strip() storage form; never change the sent payload.
  const storedArchiveText=v=>typeof v==='string'?v.replace(/^[\p{Z}\x09-\x0d\x1c-\x1f\x85]+|[\p{Z}\x09-\x0d\x1c-\x1f\x85]+$/gu,''):v;
  const archiveEnabled=s=>s.capabilities?.taskArchive===true&&s.user?.role==='admin';
  const finishLabel=s=>archiveEnabled(s)?'办理并归档':'办结任务';
  const attachmentLimit=16*1024;
  const validAttachmentName=name=>typeof name==='string'&&/\.txt$/iu.test(name)&&!name.startsWith('.')&&
    name.trim()===name&&[...name].length<=100&&!/[\\/:*?"<>|\x00-\x1f\x7f]/u.test(name);
  // A selected file stays in the native input. Read it only on explicit submit.
  async function readAttachment(file){
    if(!validAttachmentName(file.name))throw Error('请选择文件名不超过 100 字的 .txt 文件。');
    if(!file.size||file.size>attachmentLimit)throw Error('附件不能为空，文件大小不能超过 16 KiB。');
    let content;
    // Preserve a leading UTF-8 BOM so downloading an archived file does not change its bytes.
    try{content=new TextDecoder('utf-8',{fatal:true,ignoreBOM:true}).decode(await file.arrayBuffer());}
    catch{throw Error('无法读取附件，请选择 UTF-8 编码的纯文本文件。');}
    const body=content.replace(/^\uFEFF/u,'');
    if(!body.trim()||/[\x00-\x08\x0b\x0c\x0e-\x1f\x7f\uFEFF]/u.test(body))
      throw Error('请检查附件内容，文本为空或包含不可显示的字符。');
    return {name:file.name,text:content};
  }
  function archiveHistory(s,task,exam){
    if(!archiveEnabled(s)||!Array.isArray(s.archives))return '';
    const items=s.archives.filter(row=>same(row.action_id,task.id));
    if(!items.length)return '';
    const filenames=new Map();
    for(const item of items)if(auditId(item.id)&&validAttachmentName(item.attachment_name))
      filenames.set(item.attachment_name,(filenames.get(item.attachment_name)||0)+1);
    return `<section class="cw-archives" aria-label="历次归档" data-sensitive-print>
      <h2>归档记录 <span>${items.length}</span></h2>
      ${items.map((item,i)=>{
        const id=auditId(item.id);
        const distinguish=filenames.get(item.attachment_name)>1?
          ` aria-label="下载附件 · ${esc(item.attachment_name)}，归档 #${id}"`:'';
        const file=id&&validAttachmentName(item.attachment_name)
          ?`<button type="button" class="cw-link cw-download" data-cw-download="${id}" aria-describedby="cw-download-status-${id}"${distinguish}>下载附件 · ${esc(item.attachment_name)}</button>
             <span class="cw-meta" id="cw-download-status-${id}" role="status"></span>`:'';
        const currentReview=i===0&&exam?.outcome==='review'&&task.status==='closed'&&task.closed_at&&item.closed_at===task.closed_at;
        const receipt=item.receipt_on?`<p class="cw-meta">复查回执日期 ${date(item.receipt_on)}</p>`:
          currentReview&&item.receipt_on===null?'<p class="cw-meta">复查回执日期：未登记</p>':'';
        return `<details${id?` data-cw-archive-id="${esc(id)}"`:''} class="cw-archive-entry"${i===0&&task.status==='closed'?' open':''}>
          <summary>归档 #${esc(id)} · ${date(item.closed_at)}<span>${file?'有附件':''}</span></summary>
          <p class="cw-meta">${text(item.title)} · ${ownerLabel}：${text(item.owner)} · 截止 ${date(item.due_date,'未安排')}</p>
          ${receipt}<p class="cw-meta">归档登记（留存）：${text(item.recorded_by,'未留存')}</p>
          <p class="cw-result">${text(item.resolution,'未留存处理结果')}</p>${file}
        </details>`;
      }).join('')}
    </section>`;
  }
  const titleLimit=160, resultLimit=2000, examNoteLimit=2000;
  const field=(key,type,v,attr='',values=[],caption=reviews[key])=>{
    const result=key==='resolution', notes=key==='notes';
    let control;
    if(type==='area')control=`<textarea name="${key}" rows="3"${result||notes?'':' maxlength="2000"'} ${attr}>${esc(v)}</textarea>`;
    else if(type==='select')control=`<select name="${key}" ${attr}>${values.map(s=>option(s,v)).join('')}</select>`;
    else control=`<input name="${key}" type="${type}" ${attr} value="${esc(v)}">`;
    const limit=key==='title'?titleLimit:result?resultLimit:notes?examNoteLimit:null;
    return `<label class="cw-field ${type==='area'?'cw-wide':''}"><span>${esc(caption)}${limit?'（最多 '+limit+' 个字符）':''}</span>${control}</label>`;
  };
  function noteInfo(s,c){
    if(!Array.isArray(s.notices))return null;
    return s.notices.find(n=>same(n.exam_id??n.id,c.id))||undefined;
  }
  const correctionEnabled=s=>s?.user?.role==='admin'&&!s.user.enterprise&&!s.user.department&&s.capabilities?.noticeDateCorrection===true;
  const correctableNotice=(s,r,n)=>correctionEnabled(s)&&r?._revision&&knownDay(r.exam_date)&&
    same(n?.exam_id,r.id)&&Number.isSafeInteger(n?.notice_revision)&&n.notice_revision>=0&&knownDay(n.notified_on)&&
    (n.receipt_on===null||knownDay(n.receipt_on));
  const correctionPrefix='更正模拟告知签收日期：';
  // Page the already-authorized bootstrap audit locally. Do not fetch anything
  // extra, retain other exams' events, or render more than the existing limit.
  function correctionHistoryPage(s,e,page=0){
    if(!correctionEnabled(s)||!Array.isArray(s.audit)||!auditId(e?.id)||
      !Array.isArray(s.exams)||!s.exams.some(x=>same(x?.id,e.id))||
      !Number.isSafeInteger(page)||page<0)return null;
    let count=0,newest='';
    const rows=[],start=page*AUDIT_WINDOW;
    for(const a of s.audit){
      if(a?.entity!=='notices'||!same(a.entity_id,e.id)||!auditId(a.id)||
        typeof a.action!=='string'||!a.action.startsWith(correctionPrefix))continue;
      if(!count)newest=auditId(a.id);
      if(count>=start&&rows.length<AUDIT_WINDOW)rows.push(a);
      count++;
    }
    if(!rows.length)return null;
    return {page,count,start,rows,pages:Math.ceil(count/AUDIT_WINDOW),stamp:newest+':'+count};
  }
  function correctionHistoryBody(info){
    const {page,count,start,rows,pages}=info;
    const pager=pages>1?'<div class="cw-correction-pager" role="group" aria-label="日期更正记录分页">'+
      '<p class="record-audit-note" data-cw-correction-status tabindex="-1">第 '+(page+1)+' / '+pages+' 页 · 第 '+(start+1)+'–'+(start+rows.length)+' 条，共 '+count+' 条（由新到旧）</p>'+
      '<div class="cw-correction-controls">'+
      '<button type="button" class="cw-button" data-cw-correction-step="-1"'+(!page?' disabled':'')+'>较新记录</button>'+
      '<button type="button" class="cw-button" data-cw-correction-step="1"'+(page+1>=pages?' disabled':'')+'>较早记录</button></div></div>':'';
    return pager+'<ol class="record-audit-events">'+rows.map(a=>
      '<li><strong>'+esc(a.action.slice(correctionPrefix.length))+'</strong>'+
      '<span>'+readableAuditTime(a.created_at)+' · 账号 '+text(a.actor,'未留存')+'</span>'+
      '<span>日志流水 #'+esc(a.id)+'</span></li>').join('')+'</ol>';
  }
  function correctionHistory(s,e){
    const info=correctionHistoryPage(s,e);
    if(!info)return '';
    return '<details class="cw-correction-history record-audit" data-sensitive-print><summary>日期更正记录 · '+info.count+' 条</summary>'+
      '<div class="record-audit-body" data-cw-correction-page="0" data-cw-correction-stamp="'+esc(info.stamp)+'">'+
      correctionHistoryBody(info)+'</div></details>';
  }
  const noticeState=(n)=>n===null?dot('告知数据不可用'):n?.receipt_on?dot('已登记签收','ok'):n?dot('待登记签收','wait'):dot('未登记告知');
  const checkMark='<svg width="12" height="12" viewBox="0 0 12 12" fill="none" aria-hidden="true"><path d="M2.5 6.2 5 8.6 9.8 3.5" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"/></svg>';
  function taskHistory(exam,notice){
    // 按检查、告知、签收的业务顺序展示。日期只来自原记录，任务办结另列在处理结果中。
    const events=[];
    const event=(when,title,pending='日期不可用',stage='unknown',detail='')=>{
      events.push({when,title,pending,stage:when?'done':stage,detail});
    };
    if(exam){
      const mark=exam.outcome?`<small class="exam-label" data-outcome="${esc(exam.outcome)}"><span class="visually-hidden">管理标记</span>${format(exam.outcome)}</small>`:'';
      event(exam.exam_date,types.includes(exam.exam_type)?label[exam.exam_type]+'检查':'职业健康检查','日期不可用','unknown',mark);
      if(notice===null)event(null,'告知与签收','数据不可用');
      else {
        event(notice?.notified_on,'书面告知','未登记告知','next');
        event(notice?.receipt_on,'本人签收',notice?.notified_on?'待登记签收':'需先登记告知',notice?.notified_on?'next':'later');
      }
    }
    if(!events.length)return '';
    return `<ol class="cw-history exam-path" role="list" aria-label="关联检查及告知进度">${events.map(item=>
      `<li data-stage="${item.stage}"${item.stage==='next'?' aria-current="step"':''}><i aria-hidden="true">${item.stage==='done'?checkMark:''}</i><span>${esc(item.title)}${item.detail}</span><span>${date(item.when,item.pending)}</span></li>`
    ).join('')}</ol>`;
  }
  function createCaseWorkspace({root,request,getSnapshot,onSnapshot=()=>{},onReadSnapshot=()=>{},onExit=()=>{},onNavigate,onRecordKind=()=>{},onSessionExpired=()=>{},onWriteStart=()=>{}}){
    if(!root || typeof request!=='function' || typeof getSnapshot!=='function')throw new TypeError('Case workspace needs root, request and getSnapshot.');
    root.classList.add('cw');
    let snapshot,current=null,trail=[],origin=null,draft=null,note='',epoch=0,ask=null,who=null,heldTaskEscape=null;
    const downloads=new Map();
    function cancelDownloads(){for(const ctl of downloads.values())ctl.abort();downloads.clear();}
    const currentData=()=>snapshot||getSnapshot()||{};
    const records=(s,k)=>Array.isArray(s[k])?s[k]:[];
    const find=(s,k,id)=>records(s,k).find(c=>same(c.id,id));
    const adm=(s=currentData())=>s.user?.role==='admin';
    const inDrawer=()=>Boolean(root.closest?.('dialog'));
    const scrollY=()=>inDrawer()?root.scrollTop:window.scrollY;
    const scrollTop=(at=0)=>{if(inDrawer())root.scrollTop=at;else window.scrollTo(0,at);};
    const node=(selector)=>root.querySelector(selector);
    const currentRow=()=>current&&find(currentData(),current.kind,current.id);
    const busy=()=>Boolean(draft?.pending);
    function clearAsk(){const pending=ask;ask=null;pending?.(false);}
    function reset(){epoch++;clearHeldTaskEscape();cancelDownloads();clearAsk();snapshot=undefined;current=null;trail=[];origin=null;draft=null;note='';who=null;root.removeAttribute?.('data-related-case');root.replaceChildren();root.hidden=true;}
    function exit(message=''){
      const at=origin,confirmedReadPending=!message&&!!draft?.confirmed;
      reset();
      Promise.resolve(onExit({origin:at,message,confirmedReadPending})).then(()=>{
        const el=at?.trigger;
        if(el?.isConnected && !el.closest('[hidden],[inert]'))el.focus({preventScroll:true});
        else at?.restoreFocus?.();
      }).catch(()=>{});
    }
    function expire(confirmedCreation=false){reset();onSessionExpired({confirmedCreation});}
    function sessionValid(s){return s?.user?.role==='admin'||s?.user?.role==='viewer';}
    function sameSession(next){
      const old=who||currentData().user;
      return sessionValid(next)&&next.user.role===old?.role&&next.user.username===old?.username&&
        next.user.department===old?.department&&!!next.user.enterprise===!!old?.enterprise;
    }
    function apply(s,confirmation){snapshot=s;onSnapshot(s,confirmation);}
    function taskRelated(s,e){
      return records(s,'actions').filter(a=>same(a.exam_id,e.id)).sort((a,b)=>Number(a.status==='closed')-Number(b.status==='closed')||
        String(a.due_date||'9999').localeCompare(String(b.due_date||'9999')) || a.id-b.id);
    }
    const memberFor=(plan,e)=>Array.isArray(plan?.members)&&plan.members.find(m=>
      m?.exam_id!=null&&same(m.exam_id,e.id)&&same(m.employee_id,e.employee_id));
    const planFor=(s,e)=>records(s,'plans').find(p=>memberFor(p,e));
    const recordedDueLabel='原记下次检查日（非当前提醒）';
    function historicalDue(s,e,p){
      return Boolean(e&&(p?.status==='inactive'||records(s,'exams').some(row=>
        same(row.employee_id,e.employee_id)&&(row.exam_date>e.exam_date||
          row.exam_date===e.exam_date&&Number(row.id)>Number(e.id)))));
    }
    function examDepartmentNote(s,e,p){
      const proof=s.exam_department_history;
      if(!e||s.user?.enterprise||s.user?.department||!proof||Array.isArray(proof)||
         typeof proof!=='object'||!Object.hasOwn(proof,e.id))return '';
      const dept=proof[e.id];
      const detail=dept===null?'待核实。不能用当前岗位补填。':
        typeof dept==='string'&&dept.trim()&&p?.department&&dept!==p.department?text(dept)+'（按岗位变动登记）':'';
      return detail?`<p class="cw-meta" data-sensitive-print>检查当日部门：${detail}</p>`:'';
    }
    function planContext(plan,e,person){
      const member=memberFor(plan,e);
      if(!member)return '';
      // 只读该次关联的冻结行。旧名单无留存时，不能用现在的岗位回填。
      const at=member.at_freeze;
      const frozen=at?.department&&at.job&&['active','inactive'].includes(at.status);
      const changed=frozen&&person&&['department','job','status'].some(k=>at[k]!==person[k]);
      const timing=member.late===true?dot('逾期补检','wait'):member.late===false?dot('按期实检','ok'):dot('时间分类未留存');
      const role=frozen?`冻结时 ${text(at.department)} / ${text(at.job)} · ${at.status==='active'?'在岗':'离岗'}`:'未留存冻结岗位';
      return `<p class="cw-meta" data-sensitive-print>${timing}　执行期 ${date(plan.start_on)} 至 ${date(plan.due_on)}</p>
        <p class="cw-meta" data-sensitive-print>${role}${changed?'。与当前档案不同，实检时岗位请核对原始材料。':''}</p>`;
    }
    function trace(s,k,r){
      const body=renderRecordAudit(s,k,r.id,{includeExistingExamRelations:k==='exams'});
      return body?section('操作轨迹',body,'trace','已记录的操作'):'';
    }
    function scheduleContext(kind,row){
      const source=origin?.scheduleOrigin;
      if(kind!=='actions'||!source||!same(source.id,row.id)||!['follow','deadline'].includes(source.event)||
          !/^\d{4}-\d{2}-\d{2}$/.test(source.day))return '';
      const follow=source.event==='follow',label=follow?'跟进提醒':'任务截止',s=currentData();
      const reminder=follow&&Array.isArray(s.followups)?globalThis.OHFollowups?.last(s,row.id):undefined;
      const fresh=follow?reminder:row.due_date;
      const suffix=row.status==='closed'?'；当前任务已办结':follow&&reminder===undefined?'；当前提醒暂不可核对':
        follow&&!reminder?'；当前没有跟进提醒':fresh!==source.day?'；当前'+label+' '+date(fresh,'未填写'):'';
      const freshFollow=follow&&reminder===source.day&&adm(s)&&['open','in_progress'].includes(row.status)&&
        archiveEnabled(s)&&Array.isArray(s.archives)&&!s.archives.some(item=>same(item.action_id,row.id));
      return `<p id="cw-schedule-origin" class="cw-meta"${freshFollow?' data-current-schedule-follow':''}>工作日程打开时：${label} ${date(source.day)}（北京）${suffix}</p>`;
    }
    function header(kind,r,p,buttons,mark=''){
      const title=kind==='exams'?(p?.name?p.name+'的检查记录':'职业健康检查'):r.title;
      const schedule=scheduleContext(kind,r);
      const previous=trail.at(-1);
      const originTitle=origin?.label==='工作台'&&kind==='actions'?'待办列表':origin?.label||'列表';
      const person=p&&kind==='actions'&&onNavigate?
        `<button type="button" class="cw-link cw-person" data-cw-kind="employees" data-cw-id="${esc(p.id)}" aria-label="查看${esc(p.name)}的员工档案" title="查看员工档案">${text(p.name)}<span aria-hidden="true">↗</span></button>`:text(p?.name);
      const examNumber=kind==='exams'?`<span id="cw-exam-number" class="cw-mono" data-sensitive-print>检查 #${esc(r.id)}</span>`:'';
      // Some department snapshots already put the number in the generic title.
      const actionNumber=kind==='actions'&&String(title??'').trim()!==`${name.actions} #${r.id}`?
        `<span id="cw-action-number" class="cw-mono" data-sensitive-print>任务 #${esc(r.id)}</span>`:'';
      const recordNumber=examNumber||actionNumber;
      const headerDescription=schedule?'cw-schedule-origin':examNumber?'cw-exam-number':actionNumber?'cw-action-number':'';
      return `<nav class="cw-path" aria-label="档案路径">
        <button class="cw-link" type="button" data-cw-command="origin">← 返回${esc(originTitle)}</button>
        ${previous?`<i aria-hidden="true">/</i><button class="cw-link" type="button" data-cw-command="back">返回${name[previous.kind]}</button>`:''}
        <i aria-hidden="true">/</i><span aria-current="page">${name[kind]} #${esc(r.id)}</span></nav>
        <header class="cw-head"><p class="cw-kicker">${name[kind]}</p><div class="cw-heading"><h1 tabindex="-1" data-cw-heading${headerDescription?` aria-describedby="${headerDescription}"`:''}>${text(title)}</h1>${mark}
        ${!draft&&buttons?`<div class="cw-actions">${buttons}</div>`:''}</div>
        ${p||recordNumber?`<p class="cw-sub">${recordNumber}${recordNumber&&p?' · ':''}${p?`${kind==='exams'?'':person+' · '}<span class="cw-mono">${esc(p.code)}</span> · ${p.status==='inactive'?'档案留存岗位':'当前岗位'} ${text(p.department)} / ${text(p.job)}${p.status==='inactive'?'（离岗）':''}`:''}</p>`:''}
        ${schedule}${note?`<p class="cw-status" role="status">${esc(note)}</p>`:''}</header>`;
    }
    function relatedTasksMarkup(s,e){
      const task=taskRelated(s,e),receipts=new Map();
      if(archiveEnabled(s)&&e.outcome==='review')for(const a of records(s,'archives')){
        const key=String(a.action_id);
        // 归档按流水倒序。仅取最近一轮，不能把已重开任务的历史回执当作本轮回执。
        if(!receipts.has(key))receipts.set(key,a);
      }
      const receiptLine=a=>{
        const last=receipts.get(String(a.id));
        if(a.status!=='closed'||!a.closed_at||last?.closed_at!==a.closed_at)return '';
        return `<p class="cw-meta" data-sensitive-print>归档 #${esc(last.id)} · 复查回执日期 ${date(last.receipt_on)}</p>`;
      };
      const pairs=task.map(a=>{
        const fields=[a.title,taskDot(a),text(s.user?.department?'未授权查看':a.owner),date(a.due_date,'未填写'),deadlineNote(a),receiptLine(a)];
        return {a,fields,key:JSON.stringify(fields)};
      });
      const counts=new Map();
      for(const {key} of pairs)counts.set(key,(counts.get(key)||0)+1);
      return pairs.length?`<ul class="cw-relation-list">${pairs.map(({a,fields,key})=>{
        const [title,status,owner,due,hint,receipt]=fields;
        const label=counts.get(key)>1?title+' · 任务 #'+a.id:title;
        return `<li><div class="cw-relation-line">${link('actions',a.id,label)}${status}</div>
        <p class="cw-meta">${owner} · 截止 ${due} ${hint}</p>${receipt}</li>`;
      }).join('')}</ul>`:'<p class="cw-meta">未关联处置任务</p>';
    }
    function examContent(s,e){
      const p=find(s,'employees',e.employee_id),n=noteInfo(s,e),plan=planFor(s,e);
      const future=e.exam_date>today(),canNotice=adm(s)&&n!==null&&!future&&!n?.receipt_on&&(Boolean(n)||s.capabilities?.noticeExamRevision===true&&e._revision);
      const actions=adm(s)?`${e._revision?button('examEdit','编辑检查'):''}${button('newTask','新增处置')}${canNotice?button(n?'receipt':'notice',n?'登记签收':'登记书面告知',true):''}`:'';
      const noteline=n===null?'当前服务未提供告知记录，不能判断登记进度。':future?'检查日期晚于今天，暂不可登记。':
        n?.receipt_on?'已登记签收日期。签收与处置分别记录。':
        !adm(s)?(n?'已有书面告知日期，尚未登记签收日期。':'尚无书面告知日期；不能据此判断是否已完成书面告知。'):
        !n && !canNotice?'当前服务无法核对检查版本，暂不能首次登记。':
        n?'收到书面回执后再登记；系统日期不替代本人签收。':'完成书面告知后再登记日期；系统不会发送消息。';
      const dates=n===null?'':`<dl class="cw-dates">${fact('书面告知日期',date(n?.notified_on))}${fact('签收日期',date(n?.receipt_on))}</dl>`;
      const related=relatedTasksMarkup(s,e);
      if(draft?.mode==='newTask')draft.relatedMarkup=related;
      const planNameId='cw-exam-plan-name';
      const planLink=onNavigate&&plan?link('plans',plan.id,'所属计划 #'+plan.id,planNameId):'';
      const other=onNavigate?`<div class="cw-other">${p?link('employees',p.id,'查看员工档案'):''}${planLink?`<span class="cw-plan-name" id="${planNameId}" data-sensitive-print>${text(plan.title)}</span>`:''}</div>`:plan?`<p class="cw-meta">所属计划：${text(plan.title)}</p>`:'';
      const editor=draft?editorMarkup():''; 
      const flow=[draft?.mode==='examEdit'?editor:'',`<div class="cw-notice-state">${noticeState(n)}</div>${dates}<p class="cw-meta">${esc(noteline)}</p>`,
        adm(s)&&n?.recorded_by?`<p class="cw-meta">书面告知登记人：${text(n.recorded_by)} · ${date(n.created_at,'未知时间')}</p>`:'',
        !draft&&correctableNotice(s,e,n)?'<div class="cw-notice-correct">'+button('noticeCorrect','纠正登记日期')+'</div>':'',
        !draft?correctionHistory(s,e):''].join('');
      const relation=(draft?.mode==='newTask'?
        `<div data-cw-related-tasks>${related}</div><p class="cw-meta" data-cw-related-task-update role="status" hidden></p>${editor}`:related)+
        '<p class="cw-meta">是否办结不由告知或签收状态推断。</p>';
      const historical=historicalDue(s,e,p);
      const archive=`${other}${examDepartmentNote(s,e,p)}${planContext(plan,e,p)}<details><summary>${historical?'原记下次检查日期':'下次检查安排'}${adm(s)?'及原档备注':''}</summary>
        <dl class="cw-review-fields">${fact(historical?recordedDueLabel:'下次检查',date(e.next_due,historical?'本次未登记':'未安排'))}${adm(s)?fact('备注',text(e.notes)):''}</dl></details>`;
      const access=!adm(s)?`<p class="cw-meta cw-readonly">当前只读，不能修改或登记。${readOnlySnapshotHint}</p>`:
        !e._revision?'<p class="cw-meta">缺少记录版本，暂不能编辑检查。可刷新后再次核对。</p>':'';
      const summary=header('exams',e,p,actions)+access+`<dl class="cw-facts">${fact('检查日期',date(e.exam_date))}${fact('检查类型',format(e.exam_type))}${fact('管理标记 · 非医学结论',dot(label[e.outcome]||'状态未知',e.outcome==='normal'?'ok':'wait'))}</dl>`;
      if(['notice','receipt','noticeCorrect'].includes(draft?.mode))return summary+`<div class="cw-doc cw-registration">${editor}</div>`;
      return summary+`<div class="cw-grid cw-exam">${section('告知与签收',flow,'flow','告知记录')}${section('关联处置',relation,'relation','关联证据')}
        ${section('档案信息',archive,'archive','',planLink)}${trace(s,'exams',e)}</div>`;
    }
    function taskContent(s,a){
      const e=find(s,'exams',a.exam_id),p=e&&find(s,'employees',e.employee_id),closed=a.status==='closed';
      const n=e?noteInfo(s,e):null;
      const actions=adm(s)&&a._revision?(closed?button('reopen','重新打开'):
        button('finish',finishLabel(s),true)+button('taskEdit','编辑任务')):'';
      const quick=(key,value)=>!actions||draft||closed?value:
        `<button type="button" class="cw-quick" data-cw-command="adjust" data-cw-field="${key}" title="修改${reviews[key]}">${value}<span class="visually-hidden">，修改${esc(reviews[key])}</span><span aria-hidden="true">⌄</span></button>`;
      const hazards=p&&onNavigate?records(s,'hazards').filter(h=>h.department===p.department&&h.job===p.job):[];
      const hazardLabel=globalThis.OHRoute?.hazardLabeler?.(hazards)||(h=>h.name);
      const emptyHazards=onNavigate&&globalThis.OHRoute?.currentPostHazardEmpty?.(s,p,hazards);
      const departed=p?.status==='inactive';
      const hazardHeading=departed?'留存岗位登记':'现岗危害';
      const departedNote=departed?'<p class="cw-meta">按留存岗位匹配，不代表个人接触记录。</p>':'';
      const context=hazards.length?fact(hazardHeading,hazards.map(h=>link('hazards',h.id,hazardLabel(h))).join('')+departedNote):
        emptyHazards?fact(hazardHeading,'<span class="cw-meta">'+esc(emptyHazards)+'</span>'):'';
      const relatedFacts=(draft?fact('告知与签收',noticeState(n)):'')+(e?.next_due?fact(historicalDue(s,e,p)?recordedDueLabel:'下次检查',date(e.next_due)):'');
      const plan=e&&planFor(s,e);
      const planLink=plan?`<p class="cw-meta" data-sensitive-print>${onNavigate?link('plans',plan.id,'所属计划：'+plan.title):text(plan.title)}</p>`:'';
      const relation=e?(relatedFacts?`<dl class="cw-related-facts">${relatedFacts}</dl>`:'')+link('exams',e.id,'查看检查与告知')+examDepartmentNote(s,e,p)+planLink+planContext(plan,e,p):
        '<p class="cw-meta">关联检查不可用</p>';
      const finished=closed&&a.closed_at?`<p class="cw-meta">办结时间 ${date(a.closed_at)}</p>`:'';
      const archives=!draft?archiveHistory(s,a,e):'';
      const result=adm(s)&&(a.resolution||closed)?`<div class="cw-history-result"><h3>${closed?'处理结果':'办理记录（未办结）'}</h3><p class="cw-result">${text(a.resolution,'未留存处理结果')}</p>${finished}</div>`:finished;
      const latestArchived=closed&&archives&&s.archives.some(item=>same(item.action_id,a.id)&&item.closed_at===a.closed_at);
      const flow=draft?editorMarkup():taskHistory(e,n)+(latestArchived?'':result);
      const due=`<span class="cw-deadline">${date(a.due_date,'未填写')}${deadlineNote(a)}</span>`;
      const access=!adm(s)?`<p class="cw-meta cw-readonly">当前只读。${readOnlySnapshotHint}</p>`:
        !a._revision?'<p class="cw-meta">缺少记录版本，暂不能修改任务。可刷新后再次核对。</p>':'';
      return header('actions',a,p,'',quick('status',taskDot(a)))+access+`<dl class="cw-facts cw-task-facts">${context}${fact(ownerLabel,quick('owner',text(s.user?.department?'未授权查看':a.owner)))}${fact('截止日期',quick('due_date',due))}</dl>
        ${!draft&&actions?`<div class="cw-actions cw-task-tools">${actions}</div>`:''}
        ${draft?'':globalThis.OHFollowups?.render(s,a,true)||''}
        ${archives}
        <div class="cw-grid cw-task">${flow?section(draft||closed&&!latestArchived?'处置记录':'检查与告知进度',flow,'flow'):''}${section(e?'关联检查 #'+e.id:'关联检查',relation,'relation')}
        ${trace(s,'actions',a)}</div>`;
    }
    function editorMarkup(){
      return `<form class="cw-editor" data-cw-editor data-mode="${draft.mode}" aria-labelledby="cw-edit-title">
        <h3 id="cw-edit-title" data-cw-form-head tabindex="-1">${esc(draft.title||modeLabels[draft.mode])}</h3>${draft.fields}
        <p class="cw-meta" data-cw-help id="cw-edit-guidance">${esc(draft.help)}</p>
        <p class="cw-error" data-cw-error role="alert" tabindex="-1" hidden></p><div data-cw-review-wrap hidden><button type="button" class="cw-link" data-cw-command="review">查看最新值（只读）</button>
        <div data-cw-reviewed role="status"></div></div><div class="cw-form-buttons">
          <button type="button" class="cw-button" data-cw-command="cancelForm" aria-keyshortcuts="Escape">取消</button>
          <button class="cw-button cw-strong" type="submit" data-cw-submit aria-keyshortcuts="Control+Enter Meta+Enter" title="⌘ Enter 或 Ctrl Enter 提交">${esc(draft.saveText)}</button>
        </div><p class="cw-write-state" data-cw-write-state role="status" aria-atomic="true" hidden></p></form>`;
    }
    function render(focus=''){
      if(!current)return;
      cancelDownloads();
      const s=currentData(),r=currentRow();
      if(!sessionValid(s)){expire();return;}
      if(!r){exit('记录不可见，已返回列表。');return;}
      // A related record uses its own Back route, not the outer list's pager.
      root.toggleAttribute?.('data-related-case',trail.length>0);
      root.hidden=false;
      root.innerHTML=(current.kind==='exams'?examContent(s,r):taskContent(s,r))+
        `<dialog class="cw-confirm" aria-label="是否离开编辑"><p data-cw-confirm-copy></p><div class="cw-form-buttons">
          ${button('keep','继续编辑',true)}${button('discard','离开表单')}</div></dialog>`;
      if(draft)paintDraft();
      // An edited related task can differ from the drawer’s original list anchor.
      const closingId=current.kind==='actions'&&draft?.mode==='finish'?auditId(r.id):'';
      onRecordKind(current.kind,closingId);
      if(focus)node(focus)?.focus({preventScroll:true});
    }
    function formValues(){
      const values=Object.fromEntries([...new FormData(node('[data-cw-editor]'))].map(([k,v])=>[k,String(v).trim()]));
      // A file input has no name: its bytes must never be serialized as "[object File]".
      if(draft?.attachment)values.fileVersion=draft.fileVersion;
      return values;
    }
    const samePayload=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
    function incompleteDate(){
      const dates=node('[data-cw-editor]')?.querySelectorAll('input[type=date]:enabled');
      // An unfinished native date can contain user input but serialize as empty.
      return [...(dates||[])].find(control=>control.validity?.badInput);
    }
    function dirty(){return draft&&(Boolean(incompleteDate())||!samePayload(draft.initial,formValues()));}
    function canLeave(){
      if(busy())return Promise.resolve(false);
      if(!draft||(!dirty()&&!draft.uncertain&&!draft.confirmed&&!draft.blocked))return Promise.resolve(true);
      const d=node('.cw-confirm');
      if(ask||!d)return Promise.resolve(false);
      const field=draft.focusField;
      const focused=incompleteDate()||(field?.isConnected?field:document.activeElement);
      const confirmed=!!draft.confirmed,keep=node('[data-cw-command="keep"]'),discard=node('[data-cw-command="discard"]');
      node('[data-cw-confirm-copy]').textContent=confirmed?'已收到保存回执。退出不会撤销保存；将回到原工作区，数据可能尚未更新。可留在此页重读。':
        draft.uncertain?'尚未确认服务器是否保存。离开会清除本页草稿，请先复制需要保留的内容，并核对原记录。':
        '当前输入未保存。离开会放弃这份草稿。';
      d.setAttribute('aria-label',confirmed?'是否退出详情':'是否离开编辑');
      keep.textContent=confirmed?'留在此页重读':'继续编辑';discard.textContent=confirmed?'退出详情':'离开表单';
      d.showModal();
      keep.focus();
      return new Promise(resolve=>{
        ask=(choice)=>{
          ask=null;
          d.close();
          if(choice&&confirmed){
            // The confirmed-write dialog offers Exit, not a related-record hop.
            resolve(false);exit();return;
          }
          if(!choice && focused?.isConnected){
            const target=confirmed?node('[data-cw-submit]'):
              focused.disabled||focused.closest?.('[inert]')?node('[data-cw-command="cancelForm"]'):focused;
            target?.focus({preventScroll:true});
            target?.scrollIntoView?.({block:'nearest'});
          }
          resolve(choice);
        };
        d.oncancel=ev=>{ev.preventDefault();ask?.(false);};
      });
    }
    function paintCorrectionPage(page,focus=false,stamp=null){
      const body=node('.cw-correction-history > [data-cw-correction-page]');
      if(!body||draft||current?.kind!=='exams')return;
      const info=correctionHistoryPage(currentData(),currentRow(),page);
      if(!info||stamp!==null&&stamp!==info.stamp)return;
      body.dataset.cwCorrectionPage=String(page);body.dataset.cwCorrectionStamp=info.stamp;
      body.innerHTML=correctionHistoryBody(info);
      if(focus)body.querySelector('[data-cw-correction-status]')?.focus();
    }
    const matchingCaseLink=(kind,id)=>[...root.querySelectorAll('[data-cw-kind]')].find(a=>a.dataset.cwKind===kind&&same(a.dataset.cwId,id));
    function focusToken(el){
      if(!el||!root.contains(el))return null;
      if(el.closest?.('.cw-correction-history'))return {correctionHistory:true};
      const {cwKind,cwId,cwCommand,cwField}=el.dataset||{};
      if(cwKind)return {kind:cwKind,id:cwId};
      if(cwCommand==='adjust')return {command:cwCommand,field:cwField};
      return cwCommand?{command:cwCommand}:{};
    }
    function restoreToken(value){
      if(!value)return;
      const target=value.correctionHistory?(node('.cw-correction-history[open] [data-cw-correction-status]')||node('.cw-correction-history > summary')):
        value.kind?matchingCaseLink(value.kind,value.id):
        value.command?[...root.querySelectorAll('[data-cw-command]')].find(b=>
          b.dataset.cwCommand===value.command&&
          (value.command!=='adjust'||!!value.field&&b.dataset.cwField===value.field)):null;
      (target||node('[data-cw-heading]'))?.focus({preventScroll:true});
    }
    const sectionFoldSelectors=['.cw-archive details','.cw-trace details','.fu-log','.cw-correction-history'];
    function detailFolds(){
      const correction=node('.cw-correction-history > [data-cw-correction-page]');
      return {
        correction:correction?{page:Number(correction.dataset.cwCorrectionPage),stamp:correction.dataset.cwCorrectionStamp}:null,
        sections:sectionFoldSelectors.map(key=>Boolean(node(key)?.open)),
        archives:new Map([...(root.querySelectorAll?.('[data-cw-archive-id]')||[])]
          .map(item=>[item.dataset.cwArchiveId,item.open])),
      };
    }
    function restoreFolds(values){
      if(!Array.isArray(values?.sections))return;
      sectionFoldSelectors.forEach((key,i)=>{const n=node(key);if(n)n.open=values.sections[i]===true;});
      // A changed history starts at the newest records instead of retaining
      // a page offset whose entries may have moved after another correction.
      if(values.correction?.page>0)paintCorrectionPage(values.correction.page,false,values.correction.stamp);
      for(const item of root.querySelectorAll?.('[data-cw-archive-id]')||[]){
        const open=values.archives?.get(item.dataset.cwArchiveId);
        if(typeof open==='boolean')item.open=open;
      }
    }
    function routeSnapshot(button){
      return current?{current:{...current},trail:trail.map(x=>({...x})),token:focusToken(button||document.activeElement),
        folds:detailFolds(),scrollY:scrollY()}:null;
    }
    async function move(kind,id,opts={}){
      const seen=epoch;
      if(!name[kind] || !find(currentData(),kind,id))return false;
      if(current && current.kind===kind && same(current.id,id))return true;
      if(!await canLeave() || epoch!==seen || !find(currentData(),kind,id))return false;
      if(!current){
        const {resume,...originOpts}=opts;origin=originOpts;
        const u=currentData().user;who=u?{role:u.role,username:u.username,department:u.department,enterprise:!!u.enterprise}:null;
        if(resume?.current?.kind===kind&&same(resume.current.id,id)){
          const seenRecords=new Set([kind+':'+id]);
          trail=(Array.isArray(resume.trail)?resume.trail:[]).slice(-8).filter(entry=>{
            if(!entry||!name[entry.kind]||!find(currentData(),entry.kind,entry.id))return false;
            const key=entry.kind+':'+entry.id;
            if(seenRecords.has(key))return false;
            seenRecords.add(key);return true;
          });
        }
      }
      else {
        const at=trail.findIndex(t=>t.kind===kind && same(t.id,id));
        if(at>=0)trail.length=at;
        else {
          trail.push({...current,focusKind:kind,focusId:id,folds:detailFolds(),scrollY:scrollY()});
          if(trail.length>8)trail.shift();
        }
      }
      current={kind,id}; draft=null; note='';render('[data-cw-heading]');
      if(opts.resume?.current?.kind===kind&&same(opts.resume.current.id,id)){
        restoreFolds(opts.resume.folds);restoreToken(opts.resume.token);
        scrollTop(Number.isFinite(opts.resume.scrollY)?opts.resume.scrollY:0);
      }else scrollTop();
      return Boolean(current);
    }
    async function back(){
      const seen=epoch;
      if(!await canLeave()||seen!==epoch)return;
      const previous=trail.pop();
      if(!previous||!find(currentData(),previous.kind,previous.id)){exit();return;}
      current={kind:previous.kind,id:previous.id};draft=null;note='';
      render('[data-cw-heading]');restoreFolds(previous.folds);
      scrollTop(previous.scrollY||0);
      restoreToken({kind:previous.focusKind,id:previous.focusId});
    }
    function newKey(){
      if(g.crypto?.randomUUID)return g.crypto.randomUUID();
      if(!g.crypto?.getRandomValues)return undefined;
      return [...g.crypto.getRandomValues(new Uint8Array(18))].map(n=>n.toString(16).padStart(2,'0')).join('');
    }
    async function start(mode,focusField){
      if(draft||!adm()||!Object.hasOwn(modeLabels,mode))return;
      const s=currentData(),r=currentRow();if(!r)return;
      const check=current.kind==='exams',n=check?noteInfo(s,r):undefined;
      const id=r.id,t=today(),rev=r._revision;
      const d={mode,id,method:'PATCH',revision:rev,saveText:'确认保存',needsReview:false,
        path:current.kind+'/'+id,key:undefined,kind:current.kind,focusKey:focusField};
      let fields=[],help='';
      if(mode==='notice'||mode==='receipt'){
        if(!check||n===null||n?.receipt_on||r.exam_date>t) return;
        if(mode==='notice'&&(n||s.capabilities?.noticeExamRevision!==true||!rev))return;
        if(mode==='receipt'&&(!n||!n.notified_on))return;
        const notify=mode==='notice', key=notify?'notified_on':'receipt_on';
        d.saveText=notify?'保存告知日期':'保存签收日期';
        d.path=notify?'notices':`notices/${id}`;d.method=notify?'POST':'PATCH';d.revision=notify||s.user?.enterprise?rev:undefined;d.safeRetry=true;
        if(!notify&&correctionEnabled(s)){
          if(!Number.isSafeInteger(n.notice_revision)||n.notice_revision<0)return;
          d.receiptRevision=n.notice_revision;
        }
        if(!s.user?.enterprise&&!s.user?.department&&s.capabilities?.noticeExamRevision===true)
          d.noticeOrigin={employeeId:r.employee_id,revision:rev,notifiedOn:n?.notified_on};
        fields=[field(key,'date',t,`required aria-describedby="cw-edit-guidance" min="${esc(notify?r.exam_date:n.notified_on)}" max="${t}" data-cw-date-limit=""`)];
        help=(notify?'完成书面告知后再登记，系统不会发送消息。':
          `按本人签收凭证登记，签收日期不得早于告知日（${n.notified_on}）。`)+
          (correctionEnabled(s)?'如凭证日期误录，保存后请使用原检查的日期纠正入口留痕更正。':'保存后不能更改日期。');
      } else if(mode==='noticeCorrect'){
        if(!check||!correctableNotice(s,r,n))return;
        d.path=`notices/${id}/correct`;d.method='POST';d.safeRetry=false;d.saveText='确认纠正日期';
        d.noticeBefore={notified_on:n.notified_on,receipt_on:n.receipt_on,notice_revision:n.notice_revision};
        d.noticeEmployee=r.employee_id;
        fields=[`<div class="cw-wide"><p class="cw-meta">原登记 · 检查 #${esc(id)}</p><dl class="cw-dates">${fact('原书面告知日期',date(n.notified_on))}${fact('原签收日期',date(n.receipt_on))}</dl></div>`,
          field('corrected_notified_on','date',n.notified_on,`required min="${esc(r.exam_date)}" max="${t}" data-cw-date-limit=""`,[],'更正后书面告知日期'),
          n.receipt_on===null?`<dl class="cw-review-fields">${fact('签收日期','未登记（本次不新增）')}</dl>`:
            field('corrected_receipt_on','date',n.receipt_on,`required min="${esc(n.notified_on)}" max="${t}" data-cw-date-limit=""`,[],'更正后签收日期'),
          field('reason','text','','required maxlength="320" class="cw-correction-reason" placeholder="按模拟凭证说明误录原因"',[],'更正原因（1–160 个字符）'),
          '<label class="cw-wide cw-correction-confirm"><input type="checkbox" name="confirm_correction" value="yes" required><span>已核对原凭证，确认仅纠正登记日期。</span></label>'];
        help='仅限模拟记录。更正后保留原日期和更正原因；不新增或撤回告知、签收，不更改原检查或处置。不得填写真实个人资料。';
      } else if(mode==='examEdit'){
        if(!check||!rev)return;
        d.saveText='保存检查记录';
        const plan=planFor(s,r), locked=Boolean(n)||taskRelated(s,r).length>0, late=plan?.members.some(m=>same(m.exam_id,r.id)&&m.late);
        if(!locked&&!plan&&r.outcome==='normal'&&!s.user.enterprise&&!s.user.department&&
           Array.isArray(s.actions)&&Array.isArray(s.notices))d.examTaskOrigin=r.employee_id;
        if(d.examTaskOrigin&&s.capabilities?.planExamRevision===true&&Array.isArray(s.plans))d.examPlanOrigin=r.employee_id;
        const bound=plan?.due_on;
        const min=plan?(late?new Date(Date.parse(bound)+86400000).toISOString().slice(0,10):plan.start_on):undefined;
        const max=plan&&!late&&bound<t?bound:t;
        fields=[field('exam_type','select',r.exam_type,(locked||plan)?'disabled':'required',types),
          field('exam_date','date',r.exam_date,locked?'disabled':`required max="${esc(max)}" data-cw-date-limit="${esc(plan&&!late?bound:'')}" ${min?'min="'+esc(min)+'"':''}`),
          field('outcome','select',r.outcome,locked?'disabled':'required',outcomes),
          field('next_due','date',r.next_due,`min="${esc(r.exam_date)}"`,[],
            historicalDue(s,r,find(s,'employees',r.employee_id))?recordedDueLabel:undefined),field('notes','area',r.notes)];
        help=locked?'该检查已有关联处置或已告知，类型、日期和管理标记不可更改。':
          plan?'计划关联锁定检查类型，日期须符合原计划和本次关联规则。':
          '管理标记不代替医学结论。异常记录可能按规则生成跟进任务。';
      } else if(mode==='newTask'||mode==='taskEdit'){
        const create=mode==='newTask';
        if(create!==check||(!create&&(!rev||r.status==='closed')))return;
        if(create){
          d.path='actions';d.method='POST';d.revision=undefined;
          d.key=s.capabilities?.createRetry?.includes?.('actions')?newKey():undefined;d.safeRetry=Boolean(d.key);
        }
        const exam=create?r:find(s,'exams',r.exam_id);
        const min=exam?.exam_date?' min="'+esc(exam.exam_date)+'"':'';
        d.saveText=create?'新增处置任务':'保存任务修改';
        fields=[field('title','text',create?'':r.title,'required'),field('owner','text',create?'':r.owner,'required maxlength="80"'),
          field('due_date','date',create?t:r.due_date,'required'+min),field('status','select',create?'open':r.status,'required',states),
          field('resolution','area',create?'':r.resolution)];
        help='责任人或岗位为业务填报项，不绑定登录账号。'+(create?'新任务只关联本页检查，已办结须填写处理结果。':
          '改为已办结须填写处理结果；办结时间由系统记录。');
      } else if(mode==='finish'){
        if(check||!rev||r.status==='closed')return;
        fields=[field('resolution','area',r.resolution,'required')];d.saveText='确认办结';
        help='请填写实际处理结果，办结时间由系统记录。';
        if(archiveEnabled(s)){
          const exam=find(s,'exams',r.exam_id),review=exam?.outcome==='review';
          d.title=finishLabel(s);
          d.saveText='确认办结并归档';
          d.key=newKey();d.safeRetry=Boolean(d.key);d.archive=true;
          if(review){
            fields[0]=field('resolution','area',r.resolution,'required placeholder="填写本项任务的实际处理结果" ',[],'处理结果（如有复查回执，可一并说明）');
            fields.push(field('receipt_on','date','',`min="${esc(exam.exam_date)}" max="${t}" data-cw-date-limit="" aria-describedby="cw-edit-guidance"`,[],'复查回执日期（选填）'));
          }
          fields.push(`<label class="cw-field cw-wide cw-file"><span>办理凭据（选填）</span>
            <input type="file" data-cw-attachment accept=".txt" aria-describedby="cw-file-help">
            <small id="cw-file-help">UTF-8 文本 .txt，最大 16 KiB。仅上传模拟资料。</small></label>
          <button type="button" class="cw-link cw-wide" data-cw-command="clearAttachment" hidden>移除已选附件</button>`);
          help=review?'复查回执不等于原检查告知的本人签收。未收到复查回执可先记录跟进。归档只办结这条任务，不改变原检查记录和下次检查日期。处理结果和附件仅管理员可见。':
            '提交后任务将办结，处理结果和附件仅管理员可见。';
          help+='本次归档会另行留存提交账号。';
        }
      } else if(mode==='reopen'){
        if(check||!rev||r.status!=='closed')return;
        d.reopenFolds=new Map([...(root.querySelectorAll?.('[data-cw-archive-id]')||[])]
          .map(item=>[item.dataset.cwArchiveId,item.open]));
        fields=[`<p class="cw-result">${text(r.resolution,'没有原处理结果。')}</p>`];d.saveText='确认重新打开';
        help=archiveEnabled(s)?'重开后任务回到待处理，历次归档及附件仍可查阅。':'重开将清空原处理结果和办结时间，仅保留操作轨迹。';
      } else return;
      d.help=help;d.fields=`<div class="cw-editor-fields">${fields.join('')}</div>`;draft=d;note='';render();
      d.initial=formValues();
      // 已锁定的检查字段不可聚焦。重新打开任务没有输入框，先读标题，避免直接确认。
      const requested=mode==='taskEdit'&&['status','owner','due_date'].includes(focusField)?node(`[data-cw-editor] [name="${focusField}"]`):null;
      const first=requested||node('.cw-editor-fields :is(input,textarea,select):enabled')||node('[data-cw-form-head]');
      first?.focus({preventScroll:true});
      node('[data-cw-editor]')?.scrollIntoView({block:'nearest'});
      first?.scrollIntoView?.({block:'nearest'});
    }
    function updateDateLimit(){
      if(!draft||draft.pending||draft.confirmed||draft.blocked||draft.uncertain)return;
      for(const input of node('[data-cw-editor]')?.querySelectorAll('input[data-cw-date-limit]:enabled')||[]){
        const cap=input.dataset.cwDateLimit,day=today(),limit=cap&&cap<day?cap:day;
        if(input.max!==limit)input.max=limit;
      }
    }
    function syncFields(){
      updateDateLimit();
      const f=node('[data-cw-editor]');
      if(!f)return;
      if(f.elements.status && f.elements.resolution){
        const closing=f.elements.status.value==='closed', result=f.elements.resolution;
        // The whitespace check can set a custom error while the result is
        // required. Turning off that requirement must clear its stale error.
        if(!closing&&result.required)result.setCustomValidity('');
        result.required=closing;
        const snapshot=currentData();
        if(archiveEnabled(snapshot)){
          draft.saveText=closing?'办结并归档':draft.mode==='newTask'?'新增处置任务':'保存任务修改';
          let guidance=closing?'请填写处理结果。提交后将生成归档记录。':draft.help;
          if(closing&&draft.mode==='newTask'){
            const review=currentRow()?.outcome==='review';
            guidance+=' 如需'+(review?'登记复查回执或':'')+'上传办理凭据，请先以待处理或处理中状态新增，再打开该任务的「办理并归档」。';
          }
          if(closing&&draft.mode==='taskEdit'){
            const review=find(snapshot,'exams',currentRow()?.exam_id)?.outcome==='review';
            guidance+=' 如需'+(review?'登记复查回执或':'')+'上传办理凭据，请先不要提交办结；可取消编辑后从「办理并归档」进入。其他修改可先按未办结状态保存。';
          }
          node('[data-cw-help]').textContent=guidance;
        }
      }
      if(f.elements.exam_date && f.elements.next_due)f.elements.next_due.min=f.elements.exam_date.value;
      if(f.elements.corrected_notified_on&&f.elements.corrected_receipt_on)
        f.elements.corrected_receipt_on.min=f.elements.corrected_notified_on.value;
    }
    function paintDraft(){
      const f=node('[data-cw-editor]');if(!f||!draft)return;
      syncFields();
      const d=draft,s=node('[data-cw-submit]'),err=node('[data-cw-error]');
      const cancel=node('[data-cw-command="cancelForm"]');
      const leaveLabel=d.confirmed?'退出详情':'取消';
      if(cancel.textContent!==leaveLabel)cancel.textContent=leaveLabel;
      const submitHint=d.confirmed?'⌘ Enter 或 Ctrl Enter 重新读取':'⌘ Enter 或 Ctrl Enter 提交';
      if(s.title!==submitHint)s.title=submitHint;
      const unchanged=!d.uncertain||samePayload(d.sent?.input,formValues());
      s.disabled=Boolean(d.pending||d.blocked||d.recordedDate||d.uncertain&&(!d.safeRetry||!unchanged)&&!d.confirmed);
      const submitLabel=d.pending?(d.confirmed||d.checking?'正在读取…':'正在提交…'):d.confirmed?'重新读取已保存档案':d.uncertain?(d.safeRetry&&unchanged?'重试原提交':'请先核对'):d.saveText;
      // A date's focusout can repaint between pointer down and up. Keep the
      // label node if it has not changed so the native click can complete.
      if(s.textContent!==submitLabel)s.textContent=submitLabel;
      const state=node('[data-cw-write-state]');
      const stage=d.checking?'checking':d.confirmed?'confirmed':d.pending?'sending':d.blocked?'blocked':d.uncertain?'uncertain':d.recordedDate?'recorded':d.initial&&dirty()?'dirty':'';
      const stageText={checking:'只读核对中，不会提交原草稿。',confirmed:d.pending?'已收到保存回执，正在重新读取档案。':'已收到保存回执。可重读，不用再提交。',
        dirty:'有未保存的修改。',sending:'正在提交，尚未收到保存回执。',blocked:'未覆盖最新记录，原草稿仍在。',uncertain:'是否保存尚未确认，请先核对。'};
      if(state){
        // On an ambiguous write the adjacent focused alert carries the full
        // current action and next step. Do not render or announce it twice.
        const caption=stage==='recorded'?'原档案已登记'+(d.mode==='notice'?'书面告知日期':'签收日期')+' '+d.recordedDate+
          '，不可覆盖。本表单未提交；关闭表单后可核对。':stage==='uncertain'&&d.error?'':stageText[stage]||'';
        state.hidden=!caption;state.dataset.stage=stage;
        if(state.textContent!==caption)state.textContent=caption;
      }
      err.hidden=!d.error;err.textContent=d.uncertain&&!unchanged?d.error+' 草稿已更改，不能用原提交重试。':d.error||'';
      node('[data-cw-review-wrap]').hidden=!d.needsReview;
      const fieldset=node('.cw-editor-fields');
      fieldset.inert=Boolean(d.pending||d.confirmed);
      if(d.pending)f.setAttribute('aria-busy','true');else f.removeAttribute('aria-busy');
      for(const b of root.querySelectorAll('[data-cw-command],[data-cw-kind]')) b.disabled=Boolean(d.pending);
      const clear=node('[data-cw-command="clearAttachment"]');
      if(clear)clear.disabled=clear.hidden=!d.attachment||Boolean(d.pending||d.blocked||d.uncertain||d.confirmed);
    }
    function clearAttachment(){
      const d=draft,file=node('[data-cw-attachment]');
      if(!file||!d?.attachment||ask||d.pending||d.blocked||d.uncertain||d.confirmed)return;
      file.value='';d.attachment=null;d.fileVersion++;
      if(d.attachmentError){d.error='';d.attachmentError=false;}
      d.focusField=file;paintDraft();file.focus({preventScroll:true});
    }
    function payload(d,input){
      if(d.mode==='noticeCorrect')return {...d.noticeBefore,corrected_notified_on:input.corrected_notified_on,
        corrected_receipt_on:d.noticeBefore.receipt_on===null?null:input.corrected_receipt_on,
        reason:input.reason,confirm_correction:input.confirm_correction==='yes'};
      if(d.mode==='receipt'&&d.receiptRevision!==undefined)return {...input,notice_revision:d.receiptRevision};
      if(d.mode==='notice'||d.mode==='newTask')return {exam_id:d.id,...input};
      if(d.mode==='finish')return {status:'closed',resolution:input.resolution,...(d.archive&&input.receipt_on?{receipt_on:input.receipt_on}:{})};
      if(d.mode==='reopen')return {status:'open'};
      return input;
    }
    function validAck(d,reply,body){
      if(!Number.isSafeInteger(reply?.id)||reply.id<=0||!same(reply.record?.id,reply.id))return false;
      if(d.mode==='newTask')return same(reply.record.exam_id,d.id)&&(!d.key || typeof reply.replayed==='boolean');
      if(!same(reply.id,d.id))return false;
      if(d.archive)return (reply.record.status==='closed'||reply.replayed===true)&&Number.isSafeInteger(reply.archive_id)&&reply.archive_id>0;
      if(d.mode==='noticeCorrect'){
        const n=reply.record,a=reply.audit;
        return same(n.exam_id,d.id)&&n.notified_on===body.corrected_notified_on&&n.receipt_on===body.corrected_receipt_on&&
          Number.isSafeInteger(n.notice_revision)&&n.notice_revision>d.noticeBefore.notice_revision&&n.notice_revision===a?.id&&
          a.entity==='notices'&&same(a.entity_id,d.id)&&typeof a.action==='string'&&a.action.startsWith(correctionPrefix);
      }
      if(d.mode==='notice'||d.mode==='receipt'){
        const k=d.mode==='notice'?'notified_on':'receipt_on';
        return same(reply.record.exam_id,d.id)&&reply.record[k]===body[k]&&typeof reply.replayed==='boolean';
      }
      // Ordinary PATCH may report a row without revision. Only bootstrap supplies fresh version.
      return true;
    }
    async function finishConfirmed(d,capture){
      const before=currentData();
      let fresh;
      try{fresh=await request('bootstrap');}
      catch(e){
        if(capture!==epoch || draft!==d)return;
        if(e?.status===401){
          // Report only a validated fresh creation, without passing task data to sign-in.
          expire(d.mode==='newTask'&&d.confirmed?.replayed===false);return;
        }
        d.error='已确认保存；暂时无法读取更新后的档案。重读只查询，不会重复保存。';return;
      }
      if(capture!==epoch||draft!==d)return;
      if(!sameSession(fresh)){expire();return;}
      if(currentData()!==before&&currentData()!==fresh){
        d.error='已确认保存；读取期间档案又有更新。请重新读取最新档案，不用再次提交。';return;
      }
      if(d.archive&&!records(fresh,'archives').some(a=>same(a.id,d.confirmed.archive_id)&&same(a.action_id,d.id)
        &&a.resolution===storedArchiveText(d.sent.body.resolution)&&same(a.receipt_on,d.sent.body.receipt_on)
        &&same(a.attachment_name,d.sent.body.attachment?.name)
        &&(d.mode!=='taskEdit'||(a.due_date===d.sent.body.due_date&&['title','owner'].every(k=>a[k]===storedArchiveText(d.sent.body[k])))))){
        d.error='已收到归档回执，尚未读到对应归档。请重新读取档案。';return;
      }
      const fetched=find(fresh,current.kind,current.id);
      if(d.mode==='reopen'&&d.confirmed?.record?.status==='open'&&d.revision&&fetched?.status==='closed'&&fetched._revision===d.revision){
        d.error='已收到重新打开回执，但仍读到办理前的已办结版本。请只重读，不用再次办理。';return;
      }
      if(d.mode==='newTask'&&fetched){
        const task=find(fresh,'actions',d.confirmed.id);
        if(!task||!same(task.exam_id,d.id)){
          d.error='已收到新增处置回执，尚未读到对应任务。请重读档案，不用重复新增。';return;
        }
      }
      let confirmation;
      if(d.mode==='notice'&&fetched){
        const savedNotice=noteInfo(fresh,fetched);
        // A confirmed write is not a fresh read. Keep the exact notice form read-only until it catches up.
        if(!same(savedNotice?.exam_id,d.id)||savedNotice.notified_on!==d.sent.body.notified_on){
          d.error='已收到保存回执，尚未读到本次告知日期。请重读档案，不用重复登记。';return;
        }
      }
      if(d.mode==='receipt'&&fetched){
        const day=d.sent.body.receipt_on;
        if(noteInfo(fresh,fetched)?.receipt_on!==day){
          d.error='已收到签收回执，尚未读到对应签收日期。请重读档案，不用重复登记。';return;
        }
        if(d.confirmed.replayed===false)confirmation={type:'signature',id:d.id,day};
      }
      let correctionLater=false;
      if(d.mode==='noticeCorrect'&&fetched){
        const n=noteInfo(fresh,fetched),a=d.confirmed.audit;
        if(!correctionEnabled(fresh)||!Array.isArray(fresh.audit)||!fresh.audit.some(event=>
          event.id===a.id&&event.entity==='notices'&&same(event.entity_id,d.id)&&event.action===a.action)||
          !same(n?.exam_id,d.id)||!Number.isSafeInteger(n.notice_revision)||n.notice_revision<a.id){
          d.error='已收到日期纠正回执，尚未读到对应日志或最新档案。请重新读取，不用重复更正。';return;
        }
        correctionLater=n.notified_on!==d.confirmed.record.notified_on||n.receipt_on!==d.confirmed.record.receipt_on;
      }
      apply(fresh,confirmation);
      if(!fetched){exit('已确认保存，但当前记录不可见。');return;}
      const reply=d.confirmed;draft=null;
      const changedOnRead=(d.mode==='taskEdit'||d.mode==='examEdit')&&!d.archive&&Object.entries(d.sent.input).some(([key,value])=>
        value!==d.initial[key]&&Object.hasOwn(reply.record,key)&&Object.hasOwn(fetched,key)&&reply.record[key]!==fetched[key]);
      const confirmedNotice=reply.replayed===true?'已核对原登记。':'';
      const currentArchive=d.archive&&fetched.status==='closed'&&records(fresh,'archives').find(a=>same(a.action_id,d.id));
      const otherArchive=currentArchive&&auditId(currentArchive.id)&&!same(currentArchive.id,reply.archive_id)&&currentArchive.closed_at===fetched.closed_at?currentArchive:null;
      note=d.archive?`${reply.replayed?'已核对原提交，未重复办理。':''}归档 #${reply.archive_id} 已保存。${currentRow()?.status!=='closed'?'任务已重新打开。':otherArchive?'任务已再次办结，当前显示归档 #'+otherArchive.id+'。':''}`:
        d.mode==='noticeCorrect'?'日期已纠正并留痕，日志 #'+reply.audit.id+'。本次未改变检查及处置。'+
          (correctionLater?'当前日期随后有变化，请核对最新档案。':'') :
        d.mode==='notice'?confirmedNotice+'已登记书面告知日期。系统未发送消息；本次登记不改变处置状态。':
        d.mode==='receipt'?confirmedNotice+'已登记签收日期。本次登记不改变处置状态。':
        d.mode==='newTask'?(reply.replayed===true?'已核对原提交：处置 #'+reply.id+'，未重复新增。':'已新增处置 #'+reply.id+'。'):
        reply.replayed===true?'原提交已存在，未重复写入。':
        d.mode==='reopen'&&reply.record.status==='open'&&fetched.status==='closed'?'本次已重新打开；任务随后又已办结，当前显示最新办理结果。':
        d.mode==='reopen'&&reply.record.status==='open'&&fetched.status==='in_progress'?'本次已重新打开；当前任务已转为处理中。':
        changedOnRead?(reply.auto_action_id?'已保存，并生成跟进任务 #'+reply.auto_action_id+'。':'本次修改已保存。')+'重新读取的值与本次回执不同，请核对当前档案。':
        reply.auto_action_id?'已保存，并生成跟进任务 #'+reply.auto_action_id+'。':'已保存并重新读取档案。';
      render('[data-cw-heading]');scrollTop();
    }
    async function submit(event){
      event.preventDefault();
      const d=draft,f=event.target;
      if(!d||d.pending||d.blocked||d.recordedDate||!adm()||f!==node('[data-cw-editor]'))return;
      const capture=epoch;
      const input=formValues(),body=payload(d,input);
      if(!d.confirmed){
        if(d.uncertain && (!d.safeRetry||!samePayload(d.sent.input,input)))return;
        // Match the submitted Unicode code-point limit; native maxlength
        // counts UTF-16 units and can drop part of an otherwise valid result.
        if(!d.uncertain&&typeof input.title==='string'&&
          (input.title.length>titleLimit*2||[...input.title].length>titleLimit)){
          d.error='任务标题不能超过 '+titleLimit+' 个字符。请删减后再保存。';
          paintDraft();node('[data-cw-error]')?.focus();return;
        }
        if(!d.uncertain&&typeof input.resolution==='string'&&[...input.resolution].length>resultLimit){
          d.error='处理结果不能超过 '+resultLimit+' 个字符。请删减后再保存。';
          paintDraft();node('[data-cw-error]')?.focus();return;
        }
        if(!d.uncertain&&d.mode==='examEdit'&&typeof input.notes==='string'&&
          (input.notes.length>examNoteLimit*2||[...input.notes].length>examNoteLimit)){
          d.error='备注不能超过 '+examNoteLimit+' 个字符。请删减后再保存。';
          paintDraft();node('[data-cw-error]')?.focus();return;
        }
        if(d.mode==='noticeCorrect'){
          if(!correctionEnabled(currentData())||!body.confirm_correction)return f.reportValidity();
          if(!knownDay(body.corrected_notified_on)||body.corrected_notified_on>today()||
            body.corrected_notified_on<currentRow().exam_date||
            (d.noticeBefore.receipt_on!==null&&(!knownDay(body.corrected_receipt_on)||body.corrected_receipt_on<body.corrected_notified_on||body.corrected_receipt_on>today()))){
            d.error='请核对日期：检查日 ≤ 告知日 ≤ 已登记的签收日，各日期均不得晚于今天。';
          }else if(body.corrected_notified_on===body.notified_on&&body.corrected_receipt_on===body.receipt_on){
            d.error='至少纠正一个已登记日期。';
          }else if(!body.reason||[...body.reason].length>160||/\p{C}/u.test(body.reason)){
            d.error='请填写 1–160 个可显示字符作为更正原因。';
          }
          if(d.error){paintDraft();node('[data-cw-error]')?.focus();return;}
        }
        const fields=[...f.querySelectorAll('input[required], textarea[required]')];
        for(const item of fields){
          if(!item.disabled&&!item.value.trim()){item.setCustomValidity('请填写有效内容。');item.reportValidity();return;}
        }
        if(!f.reportValidity())return;
        if(!d.uncertain){
          if(d.mode==='taskEdit'){
            // Closing from the general editor creates the same durable archive as the dedicated action.
            // Use its exact retry key only for a closing write; a normal edit still uses plain PATCH.
            d.archive=body.status==='closed'&&archiveEnabled(currentData());
            d.key=d.archive?(d.key||newKey()):undefined;
            d.safeRetry=Boolean(d.key);
          }
          d.sent={input,body};
        }
        // Switch ownership when the validated write starts, including local
        // attachment preparation; an invalid draft or a read does not do so.
        onWriteStart();
      }
      d.pending=true;d.error='';d.attachmentError=false;paintDraft();
      try{
        if(!d.confirmed){
          if(d.archive&&d.attachment&&!d.uncertain){
            try{d.sent.body.attachment=await readAttachment(d.attachment);}
            catch(err){d.error=err.message;d.attachmentError=true;return;}
            if(capture!==epoch||draft!==d)return;
          }
          const reply=await request(d.path,d.method,d.sent.body,d.key,d.revision);
          if(capture!==epoch||draft!==d)return;
          if(!validAck(d,reply,d.sent.body))throw new Error('未收到有效保存回执');
          d.confirmed=reply;paintDraft();
        }
        await finishConfirmed(d,capture);
      }catch(e){
        if(capture!==epoch||draft!==d)return;
        if(e?.status===401){expire();return;}
        const status=e?.status,code=e?.code,ambiguous=(!status||status===408||status>=500);
        // A definite busy response before a first course task write leaves an editable draft.
        const unstartedTask=d.mode==='newTask'&&!currentData().user?.enterprise&&['open','in_progress'].includes(d.sent?.body.status);
        if(status===503&&code==='database_busy'&&(unstartedTask||d.mode==='taskEdit'||d.mode==='examEdit'||d.mode==='reopen'&&!currentData().user?.enterprise)&&!d.archive&&!d.uncertain&&!d.confirmed){
          d.error=d.mode==='reopen'?'数据库正忙，任务未重新打开。请稍后手动重试。':'数据库正忙，本次未保存。原输入已保留，请稍后手动重试。';
        }else if(status===400&&code==='exam_facts_locked'&&d.mode==='examEdit'){
          d.examFactsLocked=true;d.blocked=true;d.needsReview=true;
          d.error=e.message+' 本次未保存。可查看最新关联；原输入已保留。';
        }else if(status===409&&code==='exam_plan_constraint'&&d.mode==='examEdit'){
          d.planConstraint=true;d.blocked=true;d.needsReview=true;
          d.error='此检查已关联计划。不能改变检查类型、改到计划开始前，或在按期与逾期之间变更。本次未保存，可核对关联计划；原输入已保留。';
        }else if(status===409||status===428){
          d.blocked=true;d.needsReview=true;
          d.error=code==='idempotency_conflict'?'该提交标识已有不同内容，禁止覆盖或重试。原输入已保留。':
            '记录已变更或已有登记，未覆盖原记录。原输入已保留；只读核对后再重新打开表单。';
        }else if(ambiguous){
          d.uncertain=true;d.needsReview=true;
          const which=d.archive?'本次归档':d.mode==='notice'?'本次告知登记':d.mode==='receipt'?'本次签收登记':d.mode==='noticeCorrect'?'本次日期纠正':'本次提交';
          d.error=which+'尚未收到保存确认。'+(d.safeRetry?'请用原内容重试，或先查看最新值；不要另建一条。':
            '不能自动重发。请先查看最新值（只读），不要再次提交。');
        }else d.error=(status===403?'当前账户没有保存权限。':e?.message||'保存失败。')+' 当前输入已保留。';
      }finally{
        if(capture===epoch&&draft===d){d.pending=false;paintDraft();if(d.error)node('[data-cw-error]')?.focus();}
      }
    }
    async function review(){
      const d=draft,capture=epoch;if(!d||d.pending||!d.needsReview)return;
      const out=node('[data-cw-reviewed]'), before=currentData(), outer=getSnapshot();
      d.pending=true;d.checking=true;paintDraft();out.textContent='正在读取…';
      try {
        const fresh=await request('bootstrap');
        if(capture!==epoch||draft!==d)return;
        if(!sameSession(fresh)||!adm(fresh)){expire();return;}
        if(currentData()!==before||d.uncertain&&['notice','receipt','noticeCorrect'].includes(d.mode)&&(before!==outer||getSnapshot()!==outer)){out.textContent='已有其他读取结果，请重新核对，原输入不变。';return;}
        const noticeDraft=['notice','receipt'].includes(d.mode);
        if(!['employees','exams','actions'].every(key=>Array.isArray(fresh[key]))||(noticeDraft||d.mode==='noticeCorrect'||d.examFactsLocked)&&!Array.isArray(fresh.notices)||d.planConstraint&&!Array.isArray(fresh.plans)){
          out.textContent='最新档案暂未完整读取，原输入不变。';return;
        }
        const r=find(fresh,d.kind,d.id);
        // A definite write conflict is still blocked. Only advance the read
        // view so closing this obsolete form does not resurrect its old action.
        const correctedReview=d.mode==='noticeCorrect'&&d.uncertain;
        if(d.blocked||correctedReview)apply(fresh);
        if(capture!==epoch||draft!==d)return;
        if(!r){out.textContent='当前无法读取原记录。';return;}
        const n=d.kind==='exams'?noteInfo(fresh,r):null;
        // A verified registration is a current fact, not proof that this particular submission succeeded.
        const prior=noticeDraft&&find(before,'exams',d.id), priorNotice=prior&&noteInfo(before,prior);
        const field=d.mode==='receipt'?'receipt_on':'notified_on';
        const reviewedNotice=d.uncertain&&noticeDraft&&prior&&same(prior.employee_id,r.employee_id)&&find(fresh,'employees',r.employee_id)&&
          fresh.capabilities&&
          same(n?.exam_id,d.id)&&!priorNotice?.[field]&&knownDay(n.notified_on)&&n.notified_on>=r.exam_date&&n.notified_on<=today()&&
          (!priorNotice?.notified_on||n.notified_on===priorNotice.notified_on)&&
          (n.receipt_on==null||knownDay(n.receipt_on)&&n.receipt_on>=n.notified_on&&n.receipt_on<=today())&&knownDay(n[field])&&
          Object.keys(before).every(k=>!Array.isArray(before[k])||Array.isArray(fresh[k]));
        if(reviewedNotice){snapshot=fresh;onReadSnapshot(fresh);}
        const rows= d.mode==='newTask'?taskRelated(fresh,r).map(a=>[`处置 #${a.id}`,a.title+' · '+(label[a.status]||a.status)]):
          ['notice','receipt','noticeCorrect'].includes(d.mode)?[['exam_type',r.exam_type],['exam_date',r.exam_date],['outcome',r.outcome],['notified_on',n?.notified_on],['receipt_on',n?.receipt_on]]:
          Object.keys(reviews).filter(k=>Object.hasOwn(r,k)).map(k=>[k,r[k]]);
        if(d.planConstraint){
          const p=planFor(fresh,r),m=p&&memberFor(p,r);
          if(m)rows.push(['关联计划 #'+p.id,p.title+' · '+p.start_on+' 至 '+p.due_on+' · '+(m.late?'逾期补检':'按期实检')]);
        }
        if(d.examFactsLocked){
          if(n?.notified_on)rows.push(['notified_on',n.notified_on]);
          for(const a of taskRelated(fresh,r))rows.push(['处置 #'+a.id,a.title+' · '+(label[a.status]||a.status)]);
        }
        out.innerHTML='<h4 tabindex="-1">服务器当前记录（只读）</h4>'+(rows.length?reviewList(rows):'<p>暂无关联处置。</p>')+
          '<p class="cw-meta">'+(d.blocked||reviewedNotice||correctedReview?'离开表单后显示核对后的记录。':'此处只显示当前记录。')+
          '原草稿、提交内容与并发版本未被替换。</p>';
        out.querySelector('h4')?.focus();
      } catch(e){if(capture!==epoch||draft!==d)return;if(e?.status===401){expire();return;}out.textContent='未能读取最新记录，原输入不变。';}
      finally{if(capture===epoch&&draft===d){d.pending=false;d.checking=false;paintDraft();}}
    }
    function clearHeldTaskEscape(){heldTaskEscape?.abort();heldTaskEscape=null;}
    function guardTaskEditorEscape(drawer,record){
      clearHeldTaskEscape();
      const controller=new AbortController(),{signal}=controller;
      heldTaskEscape=controller;
      const stop=()=>{if(heldTaskEscape===controller)clearHeldTaskEscape();};
      document.addEventListener('keyup',e=>{if(e.key==='Escape')stop();},{capture:true,signal});
      document.addEventListener('pointerdown',stop,{capture:true,once:true,signal});
      window.addEventListener('blur',stop,{once:true,signal});
      drawer.addEventListener('close',stop,{once:true,signal});
      drawer.addEventListener('keydown',e=>{
        if(e.key!=='Escape')return;
        if(!e.repeat||current!==record){stop();return;}
        if(!draft&&!ask&&e.target.closest?.('dialog[open]')===drawer&&
          !e.isComposing&&e.keyCode!==229&&!e.altKey&&!e.ctrlKey&&!e.metaKey&&!e.shiftKey)e.preventDefault();
      },{capture:true,signal});
    }
    async function cancelForm(escapeDrawer=null){
      const editing=draft,seen=epoch,record=current;
      const keepDrawer=escapeDrawer&&record?.kind==='actions'&&editing?.mode==='taskEdit'&&
        !editing.pending&&!editing.confirmed&&!editing.uncertain&&!editing.blocked&&!dirty();
      if(!editing||!await canLeave()||editing!==draft||seen!==epoch)return;
      if(editing.confirmed){exit();return;}
      const folds=editing.mode==='reopen'&&!editing.sent&&!dirty()&&!editing.uncertain&&!editing.blocked&&
        current?.kind==='actions'&&same(current.id,editing.id)?editing.reopenFolds:null;
      draft=null;
      render();
      if(folds?.size)for(const item of root.querySelectorAll?.('[data-cw-archive-id]')||[]){
        const open=folds.get(item.dataset.cwArchiveId);
        if(typeof open==='boolean')item.open=open;
      }
      const trigger=['status','owner','due_date'].includes(editing.focusKey)?node(`[data-cw-field="${editing.focusKey}"]`):null;
      const target=trigger||node(`[data-cw-command="${editing.mode}"]`)||node('[data-cw-heading]');
      // Only a clean Escape returning to this same open task may have a held repeat.
      if(keepDrawer&&escapeDrawer.open&&root.closest?.('dialog[open]')===escapeDrawer)
        guardTaskEditorEscape(escapeDrawer,record);
      target?.focus({preventScroll:true});
      target?.scrollIntoView?.({block:'nearest'});
    }
    function editorKeys(event){
      // A download may finish while the original activation key is still held down.
      if(event.repeat&&(event.key==='Enter'||event.key===' ')&&event.target.closest?.('button[data-cw-download]')){
        event.preventDefault();
        return;
      }
      if(draft&&!ask&&!event.defaultPrevented&&!event.isComposing&&event.keyCode!==229&&
        event.key==='Enter'&&event.target.closest?.('[data-cw-editor]')){
        const shortcut=event.ctrlKey||event.metaKey;
        // Enter may open an editor and then repeat into its prefilled input.
        // Keep one physical press from becoming an implicit second submit.
        const repeatSubmit=event.repeat&&event.target.matches?.('input[type=text],button[type=submit]');
        if(shortcut||repeatSubmit){
          event.preventDefault();event.stopPropagation();
          if(shortcut&&!event.repeat&&!busy())node('[data-cw-submit]')?.click();
          return;
        }
      }
      if(!draft||ask||event.key!=='Escape'||event.defaultPrevented||event.isComposing||event.keyCode===229)return;
      event.preventDefault();
      event.stopPropagation();
      if(!event.repeat){
        const plain=!event.altKey&&!event.ctrlKey&&!event.metaKey&&!event.shiftKey;
        const drawer=plain&&event.target.closest?.('[data-cw-editor]')?root.closest?.('dialog[open]'):null;
        cancelForm(drawer);
      }
    }
    async function downloadArchive(control){
      const id=auditId(control.dataset.cwDownload),data=currentData(),record=current;
      if(!id||downloads.has(id)||record?.kind!=='actions'||draft||!archiveEnabled(data)||!sameSession(getSnapshot()))return;
      const entry=records(data,'archives').find(row=>same(id,row.id)&&same(record.id,row.action_id));
      if(!validAttachmentName(entry?.attachment_name))return;
      const ctl=new AbortController(),status=node('#cw-download-status-'+id);
      const live=()=>downloads.get(id)===ctl&&!ctl.signal.aborted&&current===record&&root.contains(control)&&
        sameSession(getSnapshot())&&archiveEnabled(getSnapshot());
      const feedback=message=>{if(status)status.textContent=message;};
      downloads.set(id,ctl);
      control.setAttribute('aria-disabled','true');control.setAttribute('aria-busy','true');feedback('正在读取附件…');
      try{
        const file=await request('archives/'+id+'/attachment','GET',undefined,undefined,undefined,
          {archiveLimit:attachmentLimit,signal:ctl.signal});
        if(!live())return;
        if(!(file instanceof Blob)||file.size<1||file.size>attachmentLimit)throw Error('附件未通过校验。');
        const href=URL.createObjectURL(file),link=document.createElement('a');
        try{link.href=href;link.download=entry.attachment_name;link.click();}
        finally{setTimeout(()=>URL.revokeObjectURL(href),1000);}
        feedback('已发起下载。');
      }catch(e){
        if(!live())return;
        if(e?.status===401){expire();return;}
        feedback(e?.status===403?'当前账号没有下载权限。原归档仍可查阅。':
          e?.status===404?'此附件暂不可用。可重新核对，原归档仍可查阅。':
          '附件未能下载。可再次尝试，原归档仍可查阅。');
      }finally{
        if(downloads.get(id)===ctl){
          downloads.delete(id);control.removeAttribute('aria-disabled');control.removeAttribute('aria-busy');
        }
      }
    }
    async function click(event){
      const b=event.target.closest('button');if(!b||!root.contains(b)||b.disabled)return;
      if(b.dataset.cwDownload){await downloadArchive(b);return;}
      if(b.dataset.cwCorrectionStep){
        const panel=b.closest('.cw-correction-history[open] > [data-cw-correction-page]');
        if(panel&&['-1','1'].includes(b.dataset.cwCorrectionStep))
          paintCorrectionPage(Number(panel.dataset.cwCorrectionPage)+Number(b.dataset.cwCorrectionStep),true,panel.dataset.cwCorrectionStamp);
        return;
      }
      const k=b.dataset.cwKind,id=b.dataset.cwId,action=b.dataset.cwCommand;
      if(k && !name[k]){
        const seen=epoch;
        if(onNavigate&&await canLeave()&&seen===epoch&&current)await onNavigate(k,id,routeSnapshot(b));
        return;
      }
      if(k){await move(k,id);return;}
      if(action==='origin'){if(await canLeave())exit();return;}
      if(action==='back'){await back();return;}
      if(action==='keep'){ask?.(false);return;}
      if(action==='discard'){ask?.(true);return;}
      if(action==='cancelForm'){await cancelForm();return;}
      if(action==='clearAttachment'){clearAttachment();return;}
      if(action==='review'){await review();return;}
      if(action)await start(action==='adjust'?'taskEdit':action,b.dataset.cwField);
    }
    const input=(e)=>{if(draft && e.target.closest('[data-cw-editor]')){
      if(e.target.name||e.target.type==='file')draft.focusField=e.target;
      if(e.target.type==='file'&&draft.archive){
        const selected=e.target.files?.[0]||null;
        if(draft.attachment!==selected){
          draft.attachment=selected;draft.fileVersion=(draft.fileVersion||0)+1;draft.attachmentError=false;
        }
      }
      if(!draft.pending&&!draft.blocked&&!draft.confirmed&&!draft.uncertain&&!draft.attachmentError)draft.error='';
      e.target.setCustomValidity?.('');paintDraft();
    }};
    const dateSegment=event=>{
      // Some date segments can change validity without emitting input or change.
      if(draft&&!draft.pending&&!draft.confirmed&&event.target.matches?.('input[type=date]:enabled')&&
        event.target.closest?.('[data-cw-editor]'))paintDraft();
    };
    const protectDraft=event=>{
      if(!draft||!busy()&&!draft.uncertain&&!draft.confirmed&&!dirty())return;
      event.preventDefault();event.returnValue=true;
    };
    g.addEventListener?.('beforeunload',protectDraft);
    for(const event of ['pointerdown','focusin','keydown','click'])root.addEventListener(event,updateDateLimit,true);
    root.addEventListener('keydown',editorKeys);
    root.addEventListener('keyup',dateSegment);root.addEventListener('focusout',dateSegment);
    root.addEventListener('click',click);root.addEventListener('submit',submit);root.addEventListener('input',input);root.addEventListener('change',input);
    const aliases={exam:'exams',task:'actions'};
    return {open(kind,id,opts){return move(aliases[kind]||kind,id,opts);},canLeave,routeSnapshot,reset,
      refreshDeadlineDay(day){
        if(!current)return;
        for(const el of root.querySelectorAll('[data-cw-due]')){
          const [cls,caption]=deadlineCaption(el.dataset.cwDue,day);
          if(el.textContent===caption)continue;
          el.className=cls;el.hidden=!caption;el.textContent=caption;
        }
      },
      onExternalSnapshot(next){
        if(!sessionValid(next)||(current&&!sameSession(next))){expire();return;}
        const active=document.activeElement,f=focusToken(active),folds=detailFolds();
        const editableMemo='.fu-write[open] textarea[data-fu="note"]:enabled:not([readonly])';
        const memoTask=active?.matches?.(editableMemo)&&active.closest('.followups[data-place="drawer"]');
        const memo=(!draft&&current?.kind==='actions'&&memoTask&&root.contains(memoTask)&&inDrawer()&&document.hasFocus()&&adm(next)&&
          same(memoTask.dataset.task,current.id)&&['open','in_progress'].includes(find(next,'actions',current.id)?.status))?
          {id:current.id,value:active.value,selection:[active.selectionStart,active.selectionEnd,active.selectionDirection],
            top:active.scrollTop,left:active.scrollLeft}:null;
        const cancelled=current?.kind==='actions'&&!draft&&archiveEnabled(next)?[...downloads.keys()]:[];
        // A newer examination may turn this unchanged record's date into history.
        if(current?.kind==='exams'&&draft?.mode==='examEdit'&&same(current.id,draft.id)&&adm(next)&&
           !draft.pending&&!draft.blocked&&!draft.uncertain&&!draft.confirmed&&Array.isArray(next.exams)){
          const prior=currentRow(),exam=find(next,'exams',current.id),employee=exam&&find(next,'employees',exam.employee_id);
          const label=node('[data-cw-editor] input[name="next_due"]')?.closest('label')?.querySelector('span');
          if(label&&employee&&prior&&same(prior.employee_id,exam.employee_id)&&exam._revision===draft.revision){
            const historical=historicalDue(next,exam,employee);
            const fold=node('.cw-exam .cw-archive > details');
            const dateFact=fold?.querySelector(':scope > .cw-review-fields > div');
            const dateValue=dateFact?.querySelector(':scope > dd');
            const setText=(element,text)=>{if(element&&element.textContent!==text)element.textContent=text;};
            setText(label,historical?recordedDueLabel:reviews.next_due);
            setText(fold?.querySelector(':scope > summary'),(historical?'原记下次检查日期':'下次检查安排')+'及原档备注');
            setText(dateFact?.querySelector(':scope > dt'),historical?recordedDueLabel:'下次检查');
            if(!exam.next_due&&!dateValue?.querySelector('time'))setText(dateValue,historical?'本次未登记':'未安排');
            // A first linked task locks examination facts even when it leaves the exam version unchanged.
            const facts=['exam_type','exam_date','outcome'].map(key=>node('[data-cw-editor] [name="'+key+'"]'));
            // A newly confirmed plan narrows this examination's edit window without changing its revision.
            const linked=!draft.sent&&same(draft.examPlanOrigin,exam.employee_id)&&draft.initial&&
               !next.user.enterprise&&!next.user.department&&next.capabilities?.planExamRevision===true&&
               Array.isArray(next.actions)&&Array.isArray(next.notices)&&!noteInfo(next,exam)&&!taskRelated(next,exam).length?
               planFor(next,exam):null;
            const member=linked&&memberFor(linked,exam),type=facts[0],day=facts[1];
            if(member&&typeof member.late==='boolean'&&knownDay(linked.start_on)&&knownDay(linked.due_on)&&
               knownDay(exam.exam_date)&&exam.exam_type===linked.exam_type&&linked.start_on<=linked.due_on&&
               exam.exam_date>=linked.start_on&&exam.exam_date<=today()&&member.late===(exam.exam_date>linked.due_on)&&
               type&&!type.disabled&&day&&!day.disabled){
              const min=member.late?new Date(Date.parse(linked.due_on)+86400000).toISOString().slice(0,10):linked.start_on;
              const changedType=type.value!==draft.initial.exam_type,help=node('[data-cw-help]');
              type.disabled=true;
              day.setAttribute('min',min);
              day.setAttribute('data-cw-date-limit',member.late?'':linked.due_on);
              updateDateLimit();
              draft.help='已读取本检查的计划关联。检查类型不可更改。'+(member.late?
                '日期不得早于 '+min+'，也不能晚于今天。':'日期须在 '+min+' 至 '+linked.due_on+' 之间，且不能晚于今天。');
              if(changedType){
                draft.planConstraint=true;draft.blocked=true;draft.needsReview=true;
                draft.error='本页尚未提交。检查类型原输入已保留；核对计划后，可复制需保留的备注并重新打开编辑。';
              }else{
                delete draft.initial.exam_type;
                help?.setAttribute('role','status');
              }
              setText(help,draft.help);paintDraft();
              if(active===type&&document.hasFocus()){
                const target=changedType?node('[data-cw-error]'):help;
                if(target?.getClientRects().length){target.tabIndex=-1;target.focus({preventScroll:true});}
              }
            }
            if(!draft.sent&&same(draft.examTaskOrigin,exam.employee_id)&&exam.outcome==='normal'&&!next.user.enterprise&&!next.user.department&&
               Array.isArray(next.actions)&&Array.isArray(next.notices)&&!noteInfo(next,exam)&&!planFor(next,exam)&&
               taskRelated(next,exam).length&&draft.initial&&facts.every(field=>field&&!field.disabled)){
              const changed=facts.some(field=>field.validity?.badInput||field.value!==draft.initial[field.name]);
              for(const field of facts){
                // A partially entered native date cannot be reconstructed; keep its segments visible.
                if(!field.validity?.badInput)field.disabled=true;
                if(!changed)delete draft.initial[field.name];
              }
              const help=node('[data-cw-help]');
              draft.help='已读取本检查的关联处置。类型、日期和管理标记不可更改。';
              if(changed){
                draft.examFactsLocked=true;draft.blocked=true;draft.needsReview=true;
                draft.error='本页尚未提交。原输入已保留；可核对关联处置，复制需保留的备注后重新打开编辑。';
              }else{
                draft.help+='仍可修改下次检查日期或备注。';
                help?.setAttribute('role','status');
              }
              setText(help,draft.help);paintDraft();
              if(facts.includes(active)&&active.disabled&&document.hasFocus()){
                const target=changed?node('[data-cw-error]'):help;
                if(target?.getClientRects().length){target.tabIndex=-1;target.focus({preventScroll:true});}
              }
            }
          }
        }
        // A late toolbar read must never retarget a date correction or a receipt to a revised notice.
        if(current?.kind==='exams'&&draft&&!draft.sent&&!draft.pending&&!draft.blocked&&!draft.uncertain&&!draft.confirmed&&
           (draft.mode==='noticeCorrect'||draft.mode==='receipt'&&draft.receiptRevision!==undefined)&&
           same(current.id,draft.id)&&Array.isArray(next.notices)&&Array.isArray(next.exams)){
          const exam=find(next,'exams',draft.id),seen=exam&&noteInfo(next,exam);
          const stale=draft.mode==='noticeCorrect'?
            !correctableNotice(next,exam,seen)||!same(exam.employee_id,draft.noticeEmployee)||exam._revision!==draft.revision||
            seen.notice_revision!==draft.noticeBefore.notice_revision||seen.notified_on!==draft.noticeBefore.notified_on||seen.receipt_on!==draft.noticeBefore.receipt_on:
            !correctionEnabled(next)||!seen||seen.notice_revision!==draft.receiptRevision&&!seen.receipt_on;
          if(stale){
            draft.blocked=true;draft.needsReview=true;
            draft.error='本页尚未提交。原登记或检查版本已变化，请只读核对最新值，关闭旧表单后重新办理。';
            paintDraft();
          }
        }
        // A completed registration can arrive while its original form is open.
        const origin=draft?.noticeOrigin;
        if(origin&&current?.kind==='exams'&&same(current.id,draft.id)&&adm(next)&&
           !next.user.enterprise&&!next.user.department&&next.capabilities?.noticeExamRevision===true&&
           !draft.sent&&!draft.pending&&!draft.blocked&&!draft.uncertain&&!draft.confirmed&&!draft.recordedDate){
          const exam=find(next,'exams',current.id),record=exam&&noteInfo(next,exam);
          const day=draft.mode==='notice'?record?.notified_on:record?.receipt_on;
          if(exam&&origin.revision&&exam._revision===origin.revision&&same(exam.employee_id,origin.employeeId)&&
             find(next,'employees',origin.employeeId)&&same(record?.exam_id,current.id)&&knownDay(exam.exam_date)&&
             knownDay(record.notified_on)&&record.notified_on>=exam.exam_date&&knownDay(day)&&day<=today()&&
             (draft.mode==='notice'||record.notified_on===origin.notifiedOn&&day>=record.notified_on)){
            const submit=node('[data-cw-submit]'),keepPlace=active===submit&&document.hasFocus();
            draft.recordedDate=day;paintDraft();
            if(keepPlace&&(document.activeElement===submit||document.activeElement===document.body)){
              const status=node('[data-cw-write-state]');
              if(status?.getClientRects().length){status.tabIndex=-1;status.focus({preventScroll:true});}
            }
          }
        }
        // A toolbar read can complete after this exact new-task form opens.
        // Update only its confirmed source date and lower bound, never the draft value.
        if(current?.kind==='exams'&&draft?.mode==='newTask'&&same(current.id,draft.id)&&adm(next)&&
           !draft.pending&&!draft.blocked&&!draft.uncertain&&!draft.confirmed){
          const exam=find(next,'exams',current.id),due=node('[data-cw-editor] input[name=due_date]'),shown=node('.cw-facts time');
          const list=node('[data-cw-related-tasks]'),update=node('[data-cw-related-task-update]');
          if(list&&update&&exam&&!next.user.enterprise&&!next.user.department&&Array.isArray(next.actions)){
            const tasks=taskRelated(next,exam),markup=relatedTasksMarkup(next,exam);
            const seen=new Set([...list.querySelectorAll('button[data-cw-kind="actions"]')].map(button=>button.dataset.cwId));
            if(draft.relatedMarkup!==markup){
              const focusedId=list.contains(active)?active?.dataset?.cwId:null;
              list.innerHTML=markup;draft.relatedMarkup=markup;
              if(focusedId)[...list.querySelectorAll('button[data-cw-kind="actions"]')]
                .find(button=>button.dataset.cwId===focusedId)?.focus({preventScroll:true});
            }
            if(!update.hidden||tasks.some(t=>!seen.has(String(t.id)))){
              const message=tasks.length?'已有 '+tasks.length+' 项关联处置。请核对是否还需另行新增。':'';
              update.hidden=!message;
              if(update.textContent!==message)update.textContent=message;
            }
            const mark=node('.cw-facts .cw-dot');
            if(mark&&outcomes.includes(exam.outcome)&&mark.textContent!==label[exam.outcome]){
              mark.textContent=label[exam.outcome];mark.className='cw-dot cw-'+(exam.outcome==='normal'?'ok':'wait');
            }
          }
          const day=exam?.exam_date;
          if(due&&shown&&typeof day==='string'&&/^(?!0000)\d{4}-\d{2}-\d{2}$/.test(day)&&day<=today()&&day!==due.getAttribute('min')){
            due.min=day;
            shown.setAttribute('datetime',day);shown.textContent=day;
          }
        }
        snapshot=next;
        if(current&&!draft){
          render();restoreFolds(folds);
          let target;
          for(const id of cancelled){
            const status=node('#cw-download-status-'+id);
            if(!status)continue; // The exact archive and its download must still be available.
            status.textContent='本次下载因刷新而取消。可再次下载。';
            if(active?.dataset?.cwDownload===id)target=node('button[data-cw-download="'+id+'"]');
          }
          if(target&&!target.closest('details:not([open])'))target.focus({preventScroll:true});
          else {
            // Keep typing in the same unsubmitted memo after a late toolbar read.
            const nextMemo=memo&&!active.isConnected&&document.hasFocus()&&document.activeElement===document.body&&
              current?.kind==='actions'&&same(current.id,memo.id)?node('.followups[data-place="drawer"][data-task="'+memo.id+'"] '+editableMemo):null;
            if(nextMemo?.getClientRects().length&&nextMemo.value===memo.value){
              nextMemo.focus({preventScroll:true});
              if(document.activeElement===nextMemo){
                nextMemo.setSelectionRange(...memo.selection);nextMemo.scrollTop=memo.top;nextMemo.scrollLeft=memo.left;
                return;
              }
            }
            restoreToken(f);
          }
        }
      },
      destroy(){reset();for(const event of ['pointerdown','focusin','keydown','click'])root.removeEventListener(event,updateDateLimit,true);g.removeEventListener?.('beforeunload',protectDraft);root.removeEventListener('keydown',editorKeys);root.removeEventListener('keyup',dateSegment);root.removeEventListener('focusout',dateSegment);root.removeEventListener('click',click);root.removeEventListener('submit',submit);root.removeEventListener('input',input);root.removeEventListener('change',input);}};
  }

  return createCaseWorkspace;
})();
