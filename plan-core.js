/* 应检计划状态机：无 DOM、无浏览器依赖，所有写入经现有 /api 请求适配器。 */
((root, factory) => {
  const api=factory();
  if(typeof module==='object'&&module.exports)module.exports=api;
  else root.OHPlanCore=api;
})(globalThis, () => {
  'use strict';
  const TYPES={entry:'上岗前',periodic:'在岗期间',exit:'离岗时'};
  const validId=x=>/^[1-9]\d{0,15}$/.test(String(x))&&Number.isSafeInteger(+x)?+x:0;
  const version=x=>typeof x==='string'&&/^[0-9a-f]{64}$/.test(x);
  const date=x=>typeof x==='string'&&/^\d{4}-\d\d-\d\d$/.test(x)&&!isNaN(Date.parse(x))&&new Date(x).toISOString().slice(0,10)===x;
  // Keep the original browser payload. Python normalizes that submitted title once more with str.strip().
  const submittedTitle=raw=>String(raw??'').trim();
  const stripServiceTitle=value=>value.replace(/^[\p{Z}\t-\r\x1c-\x1f\x85]+|[\p{Z}\t-\r\x1c-\x1f\x85]+$/gu,'');
  const storedTitle=raw=>stripServiceTitle(submittedTitle(raw));
  function titleIssue(raw){
    const value=submittedTitle(raw);
    if(!value||value.length>320||[...value].length>160)return '填写 1～160 字的计划名称。';
    // Compare only controls and separators known to be rejected after Python str.strip().
    // Keep the submitted spelling intact; other Unicode categories stay server-authoritative.
    const checked=stripServiceTitle(value);
    if(!checked)return '填写 1～160 字的计划名称。';
    return /[\p{Cc}\p{Z}]/u.test(checked.replace(/ /g,''))?'计划名称中有特殊空白或控制字符。请改用普通空格或删除该字符。':'';
  }
  const identity=(a,b)=>a?.username===b?.username&&a?.role===b?.role;
  const admin=s=>s?.user?.role==='admin';
  const capable=s=>s?.capabilities?.planRosterRevision===true;
  const exactSet=(a,b)=>Array.isArray(a)&&Array.isArray(b)&&a.length===b.length&&new Set(a).size===a.length&&a.every(x=>b.includes(x));
  const fields=['code','name','department','job','status'];
  const byId=(s,k,id)=>s?.[k]?.find(x=>x.id===id);
  const planFrom=(s,id)=>byId(s,'plans',id);
  const matchingDraftPlan=(s,h)=>s.plans.find(p=>p.title===storedTitle(h.title)&&p.exam_type===h.exam_type&&p.start_on===h.start_on&&p.due_on===h.due_on);
  const memberFrom=(p,id)=>p?.members?.find(x=>x.employee_id===id);
  const correctionCapable=s=>admin(s)&&!s.user.enterprise&&!s.user.department&&s.capabilities?.planAssociationCorrection===true&&Array.isArray(s.audit);
  function associationRevision(s,pid){
    if(!correctionCapable(s))return null;
    return s.audit.reduce((last,row)=>row.entity==='plans'&&row.entity_id===pid&&Number.isSafeInteger(row.id)&&row.id>last?row.id:last,0);
  }
  const reasonReady=raw=>typeof raw==='string'&&[...raw.trim()].length>=1&&[...raw.trim()].length<=160&&!/[\p{C}\p{Z}]/u.test(raw.trim().replace(/ /g,''));
  const pendingFilter=(plan,today)=>!date(today)?'unknown':plan.total&&plan.pending===0?'complete':plan.start_on>today?'upcoming':plan.due_on<today?'ended':'open';
  const hasExam=(s,eid)=>s.plans?.some(p=>p.members?.some(m=>m.exam_id===eid))===true;
  const error=(code,message)=>Object.assign(new Error(message),{code});
  const Beijing=new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Shanghai'});
  const today=()=>Beijing.format(new Date());
  function matchingRecords(snapshot,plan,employeeId,asOf){
    const member=memberFrom(plan,employeeId);
    if(!member||member.exam_id!=null||!date(plan?.start_on)||!date(plan?.due_on)||!date(asOf))return [];
    const lateOn=Object.hasOwn(plan,'late_completed');
    return (snapshot.exams||[]).filter(e=>e.employee_id===employeeId&&e.exam_type===plan.exam_type&&date(e.exam_date)&&
      e.exam_date>=plan.start_on&&e.exam_date<=asOf&&(lateOn||e.exam_date<=plan.due_on));
  }
  function eligibleRecords(snapshot,plan,employeeId,asOf=today()){
    return matchingRecords(snapshot,plan,employeeId,asOf).filter(e=>!hasExam(snapshot,e.id))
      .sort((a,b)=>b.exam_date.localeCompare(a.exam_date)||b.id-a.id);
  }
  function hasLinkedCompatibleRecord(snapshot,plan,employeeId,asOf=today()){
    return matchingRecords(snapshot,plan,employeeId,asOf).some(e=>hasExam(snapshot,e.id));
  }
  function shareState(m,state,result){
    if(!result||!validId(result.id)||result.record?.id!==result.id||!Array.isArray(result.record.members))
      throw error('unknown_receipt','未收到有效写入回执。只能读取现状核对。');
    if(state==='create'){
      const ids=result.record.members.map(x=>x.employee_id);
      if(result.record.title!==storedTitle(m.header.title)||result.record.exam_type!==m.header.exam_type||
        result.record.start_on!==m.header.start_on||result.record.due_on!==m.header.due_on||!exactSet(ids,m.ids))
        throw error('unknown_receipt','写入回执与所选计划或名单不一致。只能读取现状核对。');
    }else if(result.id!==m.planId||memberFrom(result.record,m.employeeId)?.exam_id!==m.selectedExam||
      memberFrom(result.record,m.employeeId)?.late!==(m.lateAcknowledgment===true))
        throw error('unknown_receipt','写入回执与本次实检不一致。只能读取现状核对。');
    return result.record;
  }
  function createPlanWorkflow({getSnapshot,request,onSnapshot=()=>{},onChange=()=>{},onAuthLost=()=>{},day=today}){
    let model={phase:'idle'}, priority=0, destroyed=false;
    const active=(t)=>!destroyed&&priority===t;
    const bump=()=>++priority;
    const mapSnap=s=>new Map((s?.employees||[]).map(p=>[p.id,p]));
    const set=patch=>{model={...model,...patch};onChange(model);return model;};
    const reset=(v)=>{const token=bump();model=v;onChange(model);return token;};
    const busy=()=>['reading','saving','checking','reading-duplicate'].includes(model.phase);
    const sessionLost=(message)=>{reset({phase:'invalid',message});onAuthLost(message);};
    const useFresh=(snap,user)=>{
      if(!identity(user,snap?.user)||!admin(snap)){
        sessionLost('登录身份已变化。请重新登录核对记录，不自动恢复写入。');return false;
      }
      if(!Array.isArray(snap.employees)||!Array.isArray(snap.exams)||!Array.isArray(snap.plans))throw Error('未收到可核验的完整数据。');
      return true;
    };
    function beginCreate(){
      if(destroyed||busy())return false;
      const snap=getSnapshot();
      if(!admin(snap)||!capable(snap)||!Array.isArray(snap.employees)||!Array.isArray(snap.plans))return false;
      const roster=mapSnap(snap);
      if(roster.size!==snap.employees.length||roster.size===0)return false;
      reset({kind:'create',phase:'edit',user:snap.user,header:{title:'',exam_type:'periodic',start_on:day(),due_on:''},
        ids:[],roster,compare:null,checked:[],message:''});
      return true;
    }
    function refreshDraftRoster(){
      if(destroyed||model.kind!=='create'||model.phase!=='edit'||model.ids.length)return false;
      const fresh=getSnapshot();
      if(!admin(fresh)||!identity(model.user,fresh.user)||model.user.department!==fresh.user.department||
         !!model.user.enterprise!==!!fresh.user.enterprise||!capable(fresh)||
         !Array.isArray(fresh.employees)||!Array.isArray(fresh.plans))return false;
      const roster=mapSnap(fresh);
      if(roster.size!==fresh.employees.length)return false;
      set({roster});return true;
    }
    function editHeader(key,value){
      if(model.kind!=='create'||model.phase!=='edit'||!Object.hasOwn(model.header,key))return false;
      set({header:{...model.header,[key]:String(value??'')},message:''});
      return true;
    }
    function pick(ids){
      if(model.kind!=='create'||model.phase!=='edit'||!Array.isArray(ids))return false;
      const chosen=[...new Set(ids.map(validId))].filter(id=>id!==0&&model.roster.has(id)).sort((a,b)=>a-b);
      set({ids:chosen,message:''});return true;
    }
    function submission(m){
      const h=m.header;
      const issue=titleIssue(h.title);if(issue)throw error('title',issue);
      if(!Object.hasOwn(TYPES,h.exam_type))throw error('exam_type','请选择有效的检查类型。');
      if(!date(h.start_on)||!date(h.due_on)||h.due_on<h.start_on)throw error('days','填写有效起止日期，截止日不能早于开始日。');
      if(!m.ids.length)throw error('members','请至少选择一位应检员工。');
      const pairs=m.ids.map(id=>[id,m.roster.get(id)?._revision]);
      if(pairs.some(([,v])=>!version(v)))throw error('plan_revision_required','部分已选档案无法核对版本，请查看最新档案。');
      return {title:submittedTitle(h.title),exam_type:h.exam_type,start_on:h.start_on,due_on:h.due_on,
        employee_ids:[...m.ids],employee_revisions:Object.fromEntries(pairs)};
    }
    function preview(){
      if(model.kind!=='create'||model.phase!=='edit')return false;
      try{submission(model);set({phase:'preview',message:'',previewIssue:null});return true;}
      catch(e){set({phase:e.code==='plan_revision_required'?'drift':'edit',message:e.message,previewIssue:e.code});return false;}
    }
    function returnToEdit(){
      if(model.kind!=='create'||!['preview','duplicate'].includes(model.phase))return false;
      set({phase:'edit',message:'',overlap:null,duplicatePlanId:0});return true;
    }
    function pilotAttachAlreadyRead(fresh,prior,current,receipt,event,attachment){
      const complete=s=>admin(s)&&s.user.enterprise===true&&!s.user.department&&
        s.capabilities?.planExamRevision===true&&s.capabilities?.ledgerExport===true&&
        s.rules?.active&&['employees','hazards','exams','actions','archives','assignments',
          'notices','followups','followup_reminders','plans','audit'].every(k=>Array.isArray(s[k]));
      if(!attachment||!complete(fresh)||!complete(prior)||!identity(fresh.user,prior.user)||
        fresh.user.department!==prior.user.department||JSON.stringify(fresh.capabilities)!==JSON.stringify(prior.capabilities))return false;
      const kind=attachment.lateAcknowledgment?'逾期补检':'按期实检';
      if(event.action!=='关联员工 #'+attachment.employeeId+' 的'+kind+'记录 #'+attachment.selectedExam||
        !fresh.exams.some(e=>e.id===attachment.selectedExam&&e.employee_id===attachment.employeeId))return false;
      const byMember=new Map(current.members.map(m=>[m.employee_id,m]));
      if(byMember.size!==current.members.length||byMember.size!==receipt.members.length)return false;
      // Never replace a confirmed later association with the already-accounted-for receipt.
      return receipt.members.every(m=>{
        const observed=byMember.get(m.employee_id);
        return observed&&m.at_freeze&&['department','job','status'].every(k=>
          Object.hasOwn(m.at_freeze,k)&&observed.at_freeze?.[k]===m.at_freeze[k])&&
          (m.exam_id==null||m.exam_id===observed.exam_id&&m.late===observed.late);
      });
    }
    function integrate(plan,event,sentSnapshot,attachment=null){
      const fresh=getSnapshot();
      if(!Array.isArray(fresh?.plans))return;
      // 已在可核快照中找到真实回执及该计划：该快照不早于回执。
      // 保留当前计划，不按完成数推断时序，也不影响调用者报告本次写入成功。
      const current=planFrom(fresh,plan.id),keys=['id','actor','action','entity','entity_id','created_at'];
      if(fresh!==sentSnapshot&&admin(fresh)&&Array.isArray(current?.members)&&
         ['title','exam_type','start_on','due_on'].every(k=>current[k]===plan[k])&&
         Number.isSafeInteger(event?.id)&&event.id>0&&event.entity==='plans'&&event.entity_id===plan.id&&
         event.actor===fresh.user.username&&typeof event.action==='string'&&typeof event.created_at==='string'&&
         Array.isArray(fresh.audit)&&fresh.audit.some(row=>row&&keys.every(k=>row[k]===event[k]))&&
         ((!fresh.user.enterprise&&!fresh.user.department&&Array.isArray(fresh.registered_positions))||
          pilotAttachAlreadyRead(fresh,sentSnapshot,current,plan,event,attachment)))return;
      const ps=fresh.plans.some(p=>p.id===plan.id)?fresh.plans.map(p=>p.id===plan.id?plan:p):[plan,...fresh.plans];
      const next={...fresh,plans:ps};
      // 只并入服务端回传的本计划日志，沿用流水号倒序。旧版回执没有日志时保留原快照。
      if(admin(fresh)&&Array.isArray(fresh.audit)&&validId(event?.id)&&event.entity==='plans'&&
         event.entity_id===plan.id&&event.actor===fresh.user.username&&typeof event.action==='string'&&
         typeof event.created_at==='string'&&!fresh.audit.some(row=>row.id===event.id)){
        next.audit=[...fresh.audit];
        const index=next.audit.findIndex(row=>row.id<event.id);
        next.audit.splice(index<0?next.audit.length:index,0,event);
      }
      onSnapshot(next);
    }
    function requireSameUser(){
      const fresh=getSnapshot();
      if(!identity(model.user,fresh?.user)||!admin(fresh)){sessionLost('账号身份变化，无法继续写入。');return false;}
      return true;
    }
    async function commit(verifyArrangement=null,confirmParallel=false){
      if(model.kind!=='create'||model.phase!=='preview'||!requireSameUser())return false;
      if(model.overlap?.length&&!confirmParallel)return false;
      if(!capable(getSnapshot())){set({phase:'drift',message:'当前服务不能核验档案版本，本次未提交。'});return false;}
      // Only an explicit confirmation from the arranged draft takes this path.
      // A new overlapping plan or a newer exam can leave roster versions intact.
      if(typeof verifyArrangement==='function'){
        const before=model,read=bump();
        set({phase:'checking',message:'正在核对应检记录和已有计划…'});
        try{
          const fresh=await request('bootstrap');
          if(!active(read)||!requireSameUser()||!useFresh(fresh,before.user))return false;
          if(!capable(fresh))throw Error('当前服务无法核验档案版本。');
          const roster=mapSnap(fresh),warning=verifyArrangement(before,fresh);
          onSnapshot(fresh);
          if(!active(read)||!requireSameUser())return false;
          if(warning){set({phase:'preview',message:warning});return false;}
          if(before.ids.some(id=>roster.get(id)?._revision!==before.roster.get(id)?._revision)){
            set({phase:'drift',compare:null,checked:[],message:'已选档案发生变化，请核对新版本后再次确认。'});return false;
          }
        }catch(e){
          if(!active(read))return false;
          if(e.status===401){sessionLost('登录已过期，请重新登录核对应检名单。');return false;}
          set({phase:'preview',message:'未提交计划。'+(e.message||'核对失败，请稍后重试。')});return false;
        }
      }
      let body;
      try{body=submission(model);}
      catch(e){set({phase:'drift',message:e.message});return false;}
      const basis=verifyArrangement?.examBasis?.(model);
      if(basis&&Object.keys(basis).length)body.exam_basis=basis;
      if(confirmParallel&&model.overlap?.length)body.confirm_overlap=[...model.overlap];
      const sent=Object.freeze({...model}),sentSnapshot=getSnapshot(),token=bump();
      set({phase:'saving',message:'正在请求服务冻结名单…'});
      try{
        const result=await request('plans','POST',body);
        if(!active(token)||!requireSameUser())return false;
        const plan=shareState(sent,'create',result);
        integrate(plan,result.audit,sentSnapshot);set({phase:'committed',message:'已创建计划并冻结名单。',planId:plan.id});return true;
      }catch(e){
        if(!active(token))return false;
        if(e.status===401){sessionLost('登录已过期。请重新登录后核对，不要重复创建。');return false;}
        if(e.status===409&&e.code==='plan_overlap'&&Array.isArray(e.detail?.overlap)&&e.detail.overlap.every(validId)){
          set({phase:'preview',overlap:e.detail.overlap,message:e.message});
          return false;
        }
        if(e.status===409&&e.message?.includes('同名同类型')){
          set({phase:'duplicate',overlap:null,duplicatePlanId:0,message:'本次未创建。已有同名同类型、同执行期的计划；可读取核对，或返回调整草稿。'});return false;
        }
        if(e.status===409&&e.code==='stale_plan_exam_basis'){
          set({phase:'preview',overlap:null,message:e.message});return false;
        }
        if(['stale_plan_roster','plan_revision_required'].includes(e.code)){
          set({phase:'drift',compare:null,checked:[],message:'未创建计划。标题、日期与已选人员仍在；请核对最新档案。'});return false;
        }
        if(typeof verifyArrangement!=='function'&&e.status===503&&e.code==='database_busy'&&sent.user?.enterprise!==true&&!sent.user?.department&&!sent.createUncertain){
          set({phase:'preview',message:'数据库正忙，本次未创建计划。原名单和日期已保留，请稍后手动确认冻结。'});return false;
        }
        if(!e.status||e.status>=500||e.status===409){
          set({phase:'uncertain',createUncertain:true,message:'未确认本次写入。请回读核对，不会自动再次提交。'});return false;
        }
        set({phase:'preview',message:e.status===413?'本次名单超过提交大小。请返回减少本次选择。':e.message});
        return false;
      }
    }
    async function readDuplicate(){
      if(model.kind!=='create'||model.phase!=='duplicate'||!requireSameUser())return false;
      const before=model,token=bump();
      set({phase:'reading-duplicate',duplicatePlanId:0,message:'本次未创建，正在读取已有计划…'});
      try{
        const snap=await request('bootstrap');
        if(!active(token)||!useFresh(snap,before.user))return false;
        const match=matchingDraftPlan(snap,before.header);
        const id=validId(match?.id),members=match?.members;
        onSnapshot(snap);
        if(!active(token))return false;
        const detail=id&&Array.isArray(members)?(exactSet(members.map(m=>m.employee_id),before.ids)?
          '已读到同条件、同冻结名单的计划。':'已读到同条件但冻结名单不同的计划；该计划未被覆盖。'):
          '当前未读到可核对的计划，可再次读取或返回调整。';
        set({phase:'duplicate',duplicatePlanId:id&&Array.isArray(members)?id:0,message:'本次未创建。'+detail});
        return Boolean(model.duplicatePlanId);
      }catch(e){
        if(!active(token))return false;
        if(e.status===401){sessionLost('登录已过期。本次未创建计划，请重新登录核对。');return false;}
        set({phase:'duplicate',message:'本次未创建。暂时无法读取已有计划，草稿仍在。'});
        return false;
      }
    }
    async function refreshRoster(){
      if(model.kind!=='create'||!['drift','uncertain','comparison'].includes(model.phase))return false;
      const before=model,token=bump(),checking=before.phase==='uncertain'||before.writeUncertain===true;
      set({phase:'reading',compare:null,checked:[],writeUncertain:checking,message:'正在读取最新档案，计划输入保持不变。'});
      try{
        const snap=await request('bootstrap');
        if(!active(token)||!useFresh(snap,before.user))return false;
        if(checking){
          const match=matchingDraftPlan(snap,before.header);
          if(match){
            const matches=exactSet(match.members.map(m=>m.employee_id),before.ids);
            onSnapshot(snap);
            if(!matches){
              // Matching the unique plan header does not identify this roster.
              // Offer the existing-plan handoff without replacing this draft.
              set({phase:'duplicate',overlap:null,duplicatePlanId:validId(match.id),writeUncertain:false,
                message:'已读到同条件的计划，但冻结名单不同，不能作为本次提交的回执。现有计划未被覆盖。'});
              return true;
            }
            set({phase:'existing',planId:match.id,writeUncertain:false,
              message:'已回读到同条件、同名单的计划；无法确认由哪个窗口创建。请查看现有计划，不重复提交。'});
            return true;
          }
        }
        if(!capable(snap))throw Error('新版服务未返回可核对的档案版本。');
        const roster=mapSnap(snap);
        if(roster.size!==snap.employees.length||before.ids.some(id=>!version(roster.get(id)?._revision)))
          throw Error('原选档案中至少一项缺少有效版本。保留原草稿，仍无法冻结。');
        const diff=before.ids.flatMap(id=>{
          const old=before.roster.get(id), fresh=roster.get(id);
          return old?._revision!==fresh._revision?[{id,old,fresh,fields:fields.filter(k=>old?.[k]!==fresh[k])}]:[];
        });
        onSnapshot(snap);
        set({phase:'comparison',compare:{roster,diff},checked:[],writeUncertain:false,
          message:diff.length?`有 ${diff.length} 份已选档案变化，请核对每项。 `:'所选档案版本未变化。仍需先采用，再单独确认冻结。'});
        return true;
      }catch(e){
        if(!active(token))return false;
        if(e.status===401){sessionLost('登录已过期，请重新登录后核对。');return false;}
        set({phase:checking?'uncertain':'drift',compare:null,checked:[],message:(e.message||'读取失败。')+' 原草稿保留。'});
        return false;
      }
    }
    function reviewed(id,yes){
      if(model.phase!=='comparison'||!model.compare.diff.some(d=>d.id===id))return false;
      const checks=new Set(model.checked);if(yes)checks.add(id);else checks.delete(id);set({checked:[...checks]});return true;
    }
    function adopt(){
      if(model.phase!=='comparison'||model.compare.diff.some(d=>!model.checked.includes(d.id))||!requireSameUser())return false;
      set({phase:'preview',compare:null,checked:[],roster:model.compare.roster,message:'已采用核对后的档案版本，尚未创建。'});
      return true;
    }
    function beginAttach(planId,employeeId,selected=0){
      if(destroyed||busy())return false;
      const snap=getSnapshot(), plan=planFrom(snap,planId);
      if(!admin(snap)||!plan||!memberFrom(plan,employeeId)||memberFrom(plan,employeeId).exam_id!=null)return false;
      const found=eligibleRecords(snap,plan,employeeId,day()).find(e=>e.id===selected);
      reset({kind:'attach',phase:'choose',user:snap.user,planId,employeeId,selectedExam:found?.id||0,
        selectedRevision:found?._revision,lateAcknowledgment:false,attachmentAcknowledgment:null,message:''});
      return true;
    }
    function optionsForAttach(){
      if(model.kind!=='attach')return [];
      const snap=getSnapshot();return eligibleRecords(snap,planFrom(snap,model.planId),model.employeeId,day());
    }
    function chooseExam(id){
      if(model.phase!=='choose')return false;
      const valid=validId(id),selected=optionsForAttach().find(x=>x.id===valid);
      set({selectedExam:selected?.id||0,selectedRevision:selected?._revision,lateAcknowledgment:false,attachmentAcknowledgment:null,message:''});return true;
    }
    function selectedExam(){
      const snap=getSnapshot();
      const plan=planFrom(snap,model.planId), person=byId(snap,'employees',model.employeeId);
      const exam=model.kind==='attach'&&plan?eligibleRecords(snap,plan,model.employeeId,day()).find(e=>e.id===model.selectedExam):undefined;
      const late=!!(exam&&plan&&exam.exam_date>plan.due_on);
      // Review is bound to this exact record version and the identity/context
      // shown in the confirmation. A redraw with changed facts cannot silently
      // reuse an earlier acknowledgment.
      const ready=!!(exam&&person&&plan&&version(model.selectedRevision)&&exam._revision===model.selectedRevision);
      const reviewKey=ready?JSON.stringify([plan.id,plan.title,plan.exam_type,plan.start_on,plan.due_on,
        person.id,person.code,person.name,person._revision,exam.id,exam.exam_date,exam.exam_type,exam._revision,late,
        associationRevision(snap,plan.id)]):null;
      return {exam,late,ready,reviewKey,confirmed:ready&&model.attachmentAcknowledgment===reviewKey};
    }
    function acceptLate(yes){
      if(model.kind!=='attach'||model.phase!=='choose')return false;
      const {late}=selectedExam();set({lateAcknowledgment:late&&yes===true});return true;
    }
    function acceptAttachment(yes,shownReviewKey){
      if(model.kind!=='attach'||model.phase!=='choose')return false;
      const {ready,reviewKey}=selectedExam();
      if(yes===true&&(!ready||shownReviewKey!==reviewKey)){
        set({attachmentAcknowledgment:null});return false;
      }
      set({attachmentAcknowledgment:yes===true?reviewKey:null});return true;
    }
    async function attach(){
      if(model.kind!=='attach'||model.phase!=='choose'||!requireSameUser())return false;
      const {exam,late,confirmed}=selectedExam();
      if(model.selectedExam&&(!exam||!version(model.selectedRevision)||exam._revision!==model.selectedRevision)){
        set({phase:'recheck',message:'所选检查的版本已变化或无法核验。请读取最新记录后重新选择。'});return false;
      }
      if(getSnapshot().capabilities?.planExamRevision!==true){
        set({message:'当前服务无法核验检查版本。请用新版服务重新打开计划。'});return false;
      }
      if(!exam||late&&!model.lateAcknowledgment){set({message:!exam?'请选择符合条件的检查。':'请明确确认逾期补检，不将其计入按期实检。'});return false;}
      if(!confirmed){set({attachmentAcknowledgment:null,message:'请核对所选员工、计划和检查记录，再确认不可直接更换的关联。'});return false;}
      const sent={...model,lateAcknowledgment:late},sentSnapshot=getSnapshot(),token=bump();
      set({phase:'saving',message:'正在提交关联…'});
      try{
        const r=await request('plans/'+sent.planId+'/attach','POST',
          {employee_id:sent.employeeId,exam_id:exam.id,...(late?{confirm_late:true}:{}),
            ...(correctionCapable(sentSnapshot)?{association_revision:associationRevision(sentSnapshot,sent.planId)}:{})},undefined,sent.selectedRevision);
        if(!active(token)||!requireSameUser())return false;
        const plan=shareState(sent,'attach',r);integrate(plan,r.audit,sentSnapshot,sent);
        set({phase:'committed',message:late?'已关联逾期补检，仅增加累计实检。':'已关联按期实检。'});return true;
      }catch(e){
        if(!active(token))return false;
        if(e.status===401){sessionLost('登录已过期，请重新登录核对。');return false;}
        if(['stale_plan_association','plan_association_revision_required'].includes(e.code)){
          set({phase:'recheck',message:'计划关联状态已变更，本次未关联。请读取最新关联后重新选择。'});return false;
        }
        if(e.code==='stale_plan_exam'){
          set({phase:'recheck',message:'所选检查已变更，本次未关联。请读取最新检查后重新选择。'});return false;
        }
        if(e.status===503&&e.code==='database_busy'&&sent.user?.enterprise!==true&&!sent.attachUncertain){
          set({phase:'choose',message:'数据库正忙，本次未关联。原选择和确认已保留，请稍后手动重试。'});return false;
        }
        if([404,409].includes(e.status)||e.status>=500||!e.status){
          set({phase:'uncertain',message:'未确认关联，请读取现在的关联状态核对，系统不会重复提交。'});return false;
        }
        set({phase:'choose',message:e.message});return false;
      }
    }
    async function verifyAttach(){
      if(model.kind!=='attach'||!['uncertain','recheck'].includes(model.phase))return false;
      const before=model,token=bump();set({phase:'reading',message:'正在读取检查与关联状态…'});
      try{
        const snap=await request('bootstrap');
        if(!active(token)||!useFresh(snap,before.user))return false;
        const p=planFrom(snap,before.planId), the=memberFrom(p,before.employeeId);
        onSnapshot(snap);
        if(!p||!the){set({phase:'unavailable',message:'计划或成员不可读，未自动写入。'});return false;}
        if(the.exam_id!=null){set({phase:'existing',message:the.exam_id===before.selectedExam?
          '已回读到该实检关联，未再次提交。':'已有其他实检关联，未覆盖原记录。'});return true;}
        const survives=before.phase!=='recheck'&&eligibleRecords(snap,p,before.employeeId,day()).some(
          e=>e.id===before.selectedExam&&version(e._revision)&&e._revision===before.selectedRevision);
        set({phase:'choose',selectedExam:survives?before.selectedExam:0,selectedRevision:survives?before.selectedRevision:undefined,
          attachUncertain:before.attachUncertain===true||before.phase==='uncertain',
          lateAcknowledgment:false,attachmentAcknowledgment:null,message:survives?'当前仍待关联。重新核对后可确认。':'已读取最新检查，请重新选择符合条件的记录。'});
        return true;
      }catch(e){
        if(!active(token))return false;
        if(e.status===401){sessionLost('登录已过期，请重新登录后核对。');return false;}
        set({phase:before.phase,message:e.message||'读取状态失败。'});return false;
      }
    }
    function beginDetach(planId,employeeId){
      if(destroyed||busy())return false;
      const snap=getSnapshot(),plan=planFrom(snap,planId),member=memberFrom(plan,employeeId);
      const exam=byId(snap,'exams',member?.exam_id),person=byId(snap,'employees',employeeId);
      if(!correctionCapable(snap)||!exam||!person||typeof member.late!=='boolean'||exam.employee_id!==employeeId||!version(exam._revision)||!version(person._revision))return false;
      reset({kind:'detach',phase:'choose',user:snap.user,planId,employeeId,originalExam:exam.id,
        expectedRevision:exam._revision,expectedPlanRevision:associationRevision(snap,planId),expectedPersonRevision:person._revision,
        review:{title:plan.title,exam_type:plan.exam_type,due_on:plan.due_on,name:person.name,code:person.code,day:exam.exam_date,late:member.late},
        reason:'',acknowledged:false,message:''});
      return true;
    }
    function detachReady(snap=getSnapshot()){
      const m=model,plan=planFrom(snap,m.planId),member=memberFrom(plan,m.employeeId);
      const exam=byId(snap,'exams',m.originalExam),person=byId(snap,'employees',m.employeeId);
      return m.kind==='detach'&&correctionCapable(snap)&&identity(m.user,snap.user)&&member?.exam_id===m.originalExam&&
        exam?.employee_id===m.employeeId&&exam._revision===m.expectedRevision&&person?._revision===m.expectedPersonRevision&&
        associationRevision(snap,m.planId)===m.expectedPlanRevision;
    }
    function editDetach(reason,confirmed){
      if(model.kind!=='detach'||model.phase!=='choose')return false;
      set({reason:String(reason??''),acknowledged:confirmed===true,message:''});return true;
    }
    function detachCanSubmit(){
      return model.phase==='choose'&&detachReady()&&reasonReady(model.reason)&&model.acknowledged;
    }
    async function detach(){
      if(model.kind!=='detach'||model.phase!=='choose'||!requireSameUser())return false;
      if(!detachReady()){set({phase:'recheck',message:'计划或原档案已变化，本次未解除。请读取现在的关联。'});return false;}
      if(!detachCanSubmit())return false;
      const sent={...model},sentSnapshot=getSnapshot(),token=bump();
      set({phase:'saving',message:'正在提交误关联纠正…'});
      try{
        const reason=sent.reason.trim(),r=await request('plans/'+sent.planId+'/detach','POST',
          {employee_id:sent.employeeId,exam_id:sent.originalExam,association_revision:sent.expectedPlanRevision,
            reason,confirm_detach:true},undefined,sent.expectedRevision);
        if(!active(token)||!requireSameUser())return false;
        const plan=r?.record,prior=planFrom(sentSnapshot,sent.planId),event=r?.audit;
        const receiptOk=r?.id===sent.planId&&plan?.id===r.id&&Array.isArray(plan.members)&&Array.isArray(prior?.members)&&
          prior.members.length===plan.members.length&&plan.total===prior.total&&
          prior.members.every(m=>{const now=memberFrom(plan,m.employee_id);
            return now&&JSON.stringify(now.at_freeze)===JSON.stringify(m.at_freeze)&&
              (m.employee_id===sent.employeeId?now.exam_id===null:now.exam_id===m.exam_id&&now.late===m.late);})&&
          Number.isSafeInteger(event?.id)&&event.id>sent.expectedPlanRevision&&event.entity==='plans'&&event.entity_id===sent.planId&&
          event.actor===sent.user.username&&event.action==='解除员工 #'+sent.employeeId+' 的误关联实检 #'+sent.originalExam+'；原因：'+reason;
        if(!receiptOk)throw Error('未收到可核对的误关联纠正回执。');
        integrate(plan,event,sentSnapshot);set({phase:'committed',message:'已解除误关联检查 #'+sent.originalExam+'，纠正原因已留痕。原检查及告知、处置不变。'});return true;
      }catch(e){
        if(!active(token))return false;
        if(e.status===401){sessionLost('登录已过期，请重新登录核对关联和日志，不要重复提交。');return false;}
        if(e.status===409||e.status===428||e.status===404){set({phase:'recheck',message:e.message+' 请读取当前状态。'});return false;}
        if(!e.status||e.status>=500){set({phase:'uncertain',message:'未确认本次纠正。请读取当前关联和日志，不会自动重试。'});return false;}
        set({phase:'choose',acknowledged:false,message:e.message||'未解除关联。请重新核对。'});return false;
      }
    }
    async function verifyDetach(){
      if(model.kind!=='detach'||!['recheck','uncertain'].includes(model.phase))return false;
      const before=model,token=bump();set({phase:'reading',message:'正在读取当前关联与日志…'});
      try{
        const snap=await request('bootstrap');
        if(!active(token)||!useFresh(snap,before.user))return false;
        if(!correctionCapable(snap)){sessionLost('当前账号不能核对课程纠正记录，请重新登录。');return false;}
        const member=memberFrom(planFrom(snap,before.planId),before.employeeId);
        onSnapshot(snap);
        if(!member){set({phase:'existing',message:'当前计划或成员不可读，未自动重试。'});return true;}
        set({phase:'existing',message:member.exam_id==null?
          '当前此成员待关联。请在本记录日志核对纠正留痕；未自动再次提交。':
          '当前关联检查 #'+member.exam_id+'。请在本记录日志核对，再决定是否重新纠正。未自动再次提交。'});
        return true;
      }catch(e){
        if(!active(token))return false;
        if(e.status===401){sessionLost('登录已过期，请重新登录核对。');return false;}
        set({phase:before.phase,message:'读取未完成，请稍后再读。不会自动再次提交。'});return false;
      }
    }
    function abandon(){
      if(destroyed||busy())return false;
      reset({phase:'idle'});return true;
    }
    return {model:()=>model,busy,beginCreate,refreshDraftRoster,editHeader,pick,preview,returnToEdit,commit,readDuplicate,refreshRoster,reviewed,adopt,beginAttach,optionsForAttach,chooseExam,
      selectedExam,acceptLate,acceptAttachment,attach,verifyAttach,beginDetach,detachReady,editDetach,detachCanSubmit,detach,verifyDetach,abandon,destroy(){destroyed=true;bump();}};
  }
  return {TYPES,validId,version,date,today,titleIssue,admin,capable,byId,planFrom,memberFrom,correctionCapable,pendingFilter,eligibleRecords,hasLinkedCompatibleRecord,createPlanWorkflow};
});
