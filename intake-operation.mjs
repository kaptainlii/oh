/* UI-independent request state machine for the real local server. No DOM, storage or hidden retries. */
const modes = Object.freeze({
  'employee-create': {kind:'employees',title:'新增员工档案',method:'POST'},
  'employee-edit': {kind:'employees',title:'编辑员工档案',method:'PATCH'},
  'exam-registration': {kind:'exams',title:'登记职业健康检查',method:'POST'}
});
export const employeeStatuses = [['active','在岗'],['inactive','离岗']];
export const examTypes = [['entry','上岗前'],['periodic','在岗期间'],['exit','离岗时']];
export const examOutcomes = [['normal','正常'],['review','需复查'],['restriction','岗位限制']];
const identityFields = [['code','工号',32],['name','姓名',80],['department','部门',80],['job','岗位',80]];
const own = (ob,key) => Object.hasOwn(ob || {},key);
const revisionGood = x => typeof x==='string' && /^[0-9a-f]{64}$/.test(x);
const asciiFold = x => String(x).replace(/[A-Z]/g,c=>c.toLowerCase());
const joinDate = new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Shanghai',year:'numeric',month:'2-digit',day:'2-digit'});
export const beijingToday = (time=new Date()) => joinDate.format(time);
export const idText = value => {
  if (typeof value!=='string' && (!Number.isSafeInteger(value) || value<1)) return '';
  const text=String(value);
  return /^[1-9][0-9]{0,17}$/.test(text) ? text : '';
};
const role = snap => snap?.user?.role;
const currentAdmin = snap => role(snap)==='admin' && typeof snap?.user?.username==='string' && !!snap.user.username;
const adminSnapshot = snap => currentAdmin(snap) && Array.isArray(snap.employees);
function findPerson(snap,id){ return snap?.employees?.find?.(row=>idText(row.id)===id) || null; }

export function positionOptions(snapshot){
  const options=new Map();
  // Only the course administrator receives the persisted catalogue. An empty
  // catalogue is authoritative; legacy and other roles use their visible rows.
  const catalog=currentAdmin(snapshot)&&snapshot.user.enterprise!==true&&own(snapshot,'registered_positions');
  const sources=catalog?[snapshot.registered_positions]:[snapshot?.employees,snapshot?.hazards];
  for(const records of sources){
    if(!Array.isArray(records))continue;
    for(const row of records){
      const {department,job}=row||{};
      if(typeof department!=='string'||!department.trim()||typeof job!=='string'||!job.trim())continue;
      if(!options.has(department))options.set(department,new Set());
      options.get(department).add(job);
    }
  }
  return options;
}

/** Legacy shape deliberately recognizes the known local protocol, not arbitrary unadvertised providers. */
export function supportsExamReplay(snapshot){
  const caps=snapshot?.capabilities;
  if (own(caps,'examRequestReplay')) return caps.examRequestReplay===true;
  return caps?.noticeExamRevision===true && caps?.planRosterRevision===true && caps?.rosterImport===true &&
    Array.isArray(caps.createRetry) && ['actions','hazards'].every(key=>caps.createRetry.includes(key));
}

function issue(field,message){ throw Object.assign(new Error(message),{field}); }
function clean(x){ return typeof x==='string' ? x.trim() : ''; }
function text(body,key,title,max,optional=false){
  const value=clean(body[key]);
  if (!value && !optional) issue(key,'请填写'+title+'，不能只输入空格。');
  if ([...value].length>max) issue(key,title+'不能超过 '+max+' 个字符。');
  if (value.includes('\0')) issue(key,title+'含不可显示字符。');
  return value;
}
function choice(body,key,values,title){
  const raw=clean(body[key]);
  if (!values.some(([x])=>x===raw)) issue(key,'请选择有效的'+title+'。');
  return raw;
}
function dateOK(value){
  if (!/^(?!0000)\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const check = new Date(value+'T00:00:00.000Z');
  return Number.isFinite(check.valueOf()) && check.toISOString().slice(0,10)===value;
}

export function buildIntakeBody(mode, values, {snapshot, today=beijingToday()}={}){
  if (!own(modes,mode)) throw new TypeError('未知录入方式');
  values = values && typeof values==='object' ? values : {};
  if (modes[mode].kind==='employees'){
    const employee={...Object.fromEntries(identityFields.map(([k,label,limit])=>[k,text(values,k,label,limit)])),
      status:choice(values,'status',employeeStatuses,'任职状态')};
    if(snapshot?.capabilities?.positionConfirmation===true){
      employee.confirm_new_position=values.confirm_new_position==='on';
    }
    return employee;
  }
  const person=idText(values.employee_id);
  if (!person || !findPerson(snapshot,person)) issue('employee_id','请从档案中选择有效的员工。');
  const examType=choice(values,'exam_type',examTypes,'检查类型');
  const examDate=clean(values.exam_date), next=clean(values.next_due);
  if (!dateOK(examDate)) issue('exam_date','请填写实际检查日期。');
  if (examDate>today) issue('exam_date','实际检查日期不得晚于北京时间今天。');
  if (next && (!dateOK(next) || next<examDate)) issue('next_due','下次检查日期不得早于检查日期。');
  return {employee_id:person,exam_type:examType,exam_date:examDate,next_due:next,
    outcome:choice(values,'outcome',examOutcomes,'管理标记'),notes:text(values,'notes','备注',2000,true)};
}

function message(err,fallback='当前操作失败，请核对后重试。'){
  return typeof err?.message==='string' && err.message && err.status ? err.message : fallback;
}
const requestAmbiguous = err => !Number.isInteger(err?.status) || err.status>=500 || [408,429].includes(err.status);
const outcome = (kind,fields={}) => ({kind,...fields});

export function createIntakeOperation({
  mode,id,employeeId,planContext,request,getSnapshot,onSnapshot=()=>{},onSessionExpired=()=>{},day=beijingToday,randomKey
}){
  if (!own(modes,mode) || typeof request!=='function' || typeof getSnapshot!=='function')
    throw new TypeError('录入需要有效方式和服务接口。');
  const config=modes[mode], atOpen=getSnapshot(), openedAs=atOpen?.user?.username;
  const selected=idText(id), editing=mode==='employee-edit', exam=mode==='exam-registration';
  const employee=editing ? findPerson(atOpen,selected) : null;
  const revision=revisionGood(employee?._revision) ? employee._revision : undefined;
  const examReplay=exam && supportsExamReplay(atOpen);
  const plan=exam&&planContext?atOpen?.plans?.find(p=>idText(p.id)===idText(planContext.planId)):null;
  const planMember=plan?.members?.find(m=>idText(m.employee_id)===idText(employeeId));
  const locked=Boolean(planContext&&exam&&plan&&planMember&&!planMember.exam_id&&plan.start_on<=day());
  const notQualified=exam&&planContext&&!locked;
  const unavailable=!adminSnapshot(atOpen) ? '仅管理员可录入，当前档案不可写。' :
    editing && !employee ? '当前未找到员工档案，请刷新后再试。' :
    editing && !revision ? '此档案缺少可核对版本，不能覆盖写入。请刷新并使用新版服务。' :
    notQualified ? '当前计划或人员不再符合登记条件，请返回核对。' :
    exam && !atOpen.employees.length ? '没有可选员工，请先新增员工档案。' : '';
  if (!randomKey) randomKey=()=>globalThis.crypto?.randomUUID?.();
  const initialValues=exam ? {employee_id:findPerson(atOpen,idText(employeeId)) ? idText(employeeId) : '',
    exam_type:locked?plan.exam_type:'periodic',outcome:'normal',exam_date:day(),next_due:'',notes:''} :
    {...Object.fromEntries(identityFields.map(([key])=>[key,employee?.[key] || ''])),status:employee?.status || 'active'};
  let phase=unavailable?'blocked':'ready', busy=false, key=null, sent=null, ack=null, exited=false;
  let dispatched=false, definiteConflict=false, rolledBackExam=null;
  const ownAdmin = snap=>currentAdmin(snap) && snap.user.username===openedAs &&
    snap.user.department===atOpen?.user?.department && !!snap.user.enterprise===!!atOpen?.user?.enterprise;

  const readState=()=>({
    phase,busy,exited,canRetry:phase==='uncertain' && examReplay && !!key && !!sent,
    confirmed:!!ack,writePending:dispatched && !ack,
    title:config.title,route:config.kind,unavailable,
  });

  function retire(){
    exited=true;
    busy=false;
    sent=null;
    key=null;
    ack=null;
    rolledBackExam=null;
  }

  function expired(){
    if (exited) return outcome('closed');
    const previous=readState();
    phase='expired';
    retire();
    try { onSessionExpired({mode,writePending:previous.writePending,confirmed:previous.confirmed}); } catch {}
    return outcome('expired');
  }

  function acceptSnapshot(snap){
    if (!ownAdmin(snap)) return false;
    if (!Array.isArray(snap.employees) || !Array.isArray(snap.exams) || !Array.isArray(snap.actions)) {
      throw new Error('本地服务未返回完整档案，请重试读取。');
    }
    return true;
  }

  async function syncAfterSave(){
    phase='saved-refresh-needed';
    try {
      const before=getSnapshot(), fresh=await request('bootstrap','GET');
      if (exited) return outcome('closed');
      const current=getSnapshot();
      if (!ownAdmin(current) || !acceptSnapshot(fresh)) return expired();
      if (current!==before && current!==fresh) return outcome('saved-refresh-needed',{receipt:ack,
        message:'已确认保存；读取期间档案又有更新，请只重读，不用再次提交。'});
      await onSnapshot(fresh);
      if (exited) return outcome('closed');
      if (!ownAdmin(getSnapshot())) return expired();
      phase='done';
      return outcome('saved',{receipt:ack});
    } catch(err){
      if (exited) return outcome('closed');
      if (err?.status===401) return expired();
      return outcome('saved-refresh-needed',{receipt:ack,message:'已确认保存，但列表未刷新。请只重读档案，勿再次登记。'});
    }
  }

  async function refreshSaved(){
    if (exited) return outcome('closed');
    if (!ownAdmin(getSnapshot())) return expired();
    if (!ack || phase!=='saved-refresh-needed') return outcome('blocked');
    if (busy) return outcome('busy');
    busy=true;
    try { return await syncAfterSave(); }
    finally { busy=false; }
  }

  async function save(values){
    if (exited) return outcome('closed');
    if (busy) return outcome('busy');
    if (unavailable) return outcome('blocked',{message:unavailable});
    if (!ownAdmin(getSnapshot())) return expired();
    if (phase!=='ready' && !(phase==='uncertain' && readState().canRetry)) {
      return outcome('blocked',{message:unavailable || '请先核对已有记录，不要重复提交。'});
    }
    let body;
    try { body=buildIntakeBody(mode,values,{snapshot:getSnapshot(),today:day()}); }
    catch(err){ return outcome('validation',{field:err.field,message:err.message}); }
    if(locked){
      if(body.employee_id!==idText(employeeId))return outcome('validation',{field:'employee_id',message:'检查对象须与计划名单一致。'});
      if(body.exam_type!==plan.exam_type)return outcome('validation',{field:'exam_type',message:'检查类型须与冻结计划一致。'});
      if(body.exam_date<plan.start_on)return outcome('validation',{field:'exam_date',message:'关联计划的检查日期不得早于计划开始日。'});
    }
    const retry=phase==='uncertain';
    if (retry && JSON.stringify(body)!==JSON.stringify(sent)) {
      return outcome('uncertain',{canRetry:true,message:'内容已变化，不能重试另一份登记。请恢复原内容或先核对记录。'});
    }
    // Only a definitely rolled-back exam may be edited and receive a new key here.
    if (rolledBackExam && JSON.stringify(body)!==JSON.stringify(rolledBackExam)) key=null;
    if (exam && !key) {
      try { key=randomKey(); } catch {}
      if (typeof key!=='string' || !/^[a-zA-Z0-9_-]{16,80}$/.test(key)) {
        phase='blocked';
        return outcome('blocked',{message:'当前浏览器不能生成稳定的提交标识，未发送检查登记。'});
      }
    }
    if (!retry) sent=Object.freeze({...body});
    else body=sent;
    rolledBackExam=null;
    busy=true;
    phase='saving';
    dispatched=true;
    try {
      const result=await request(editing?'employees/'+selected:config.kind,config.method,body,exam?key:undefined,revision);
      if (exited) return outcome('closed');
      if (!ownAdmin(getSnapshot())) return expired();
      const resultId=idText(result?.id);
      if (!resultId || resultId!==idText(result?.record?.id) ||
          (editing && resultId!==selected) || (exam && idText(result?.record?.employee_id)!==body.employee_id)) {
        throw new Error('本地服务未返回可核验的写入回执。');
      }
      ack=Object.freeze({id:result.id,record:result.record,auto_action_id:idText(result.auto_action_id)?result.auto_action_id:null});
      return await syncAfterSave();
    } catch(err){
      if (exited) return outcome('closed');
      if (err?.status===401) return expired();
      if (retry && !requestAmbiguous(err)) {
        phase='conflicting-receipt';
        return outcome('uncertain',{canRetry:false,message:'重试未获可确认回执，不能据此判断第一次是否保存。请先只读核对记录。'});
      }
      if (err?.status===403) {
        phase='blocked';
        dispatched=false;
        return outcome('forbidden',{message:'当前账号无权修改档案。本次未写入。'});
      }
      if (editing && (err?.code==='stale_record' || [404,428].includes(err?.status))) {
        phase='stale';
        definiteConflict=err.status===409&&err.code==='stale_record';
        dispatched=false;
        return outcome('stale',{message:message(err,'档案已变化，本次未保存。请先只读核对最新值。')});
      }
      if ((!exam || (examReplay && !planContext)) && !retry && !ack && atOpen.user?.enterprise!==true &&
          err?.status===503 && err.code==='database_busy') {
        phase='ready';
        dispatched=false;
        rolledBackExam=exam?sent:null;
        sent=null;
        return outcome('rejected',{message:'数据库正忙，本次未保存。原输入已保留，请稍后手动重试。'});
      }
      if (requestAmbiguous(err)){
        phase='uncertain';
        return outcome('uncertain',{canRetry:readState().canRetry,
          message:readState().canRetry?'未收到已确认回执。可重试当前原样登记，或先只读核对。':
            exam && !examReplay?'未收到已确认回执，未能确认此服务支持安全重放。请只读核对，勿再次登记。':
              '未收到已确认回执。请只读核对记录，勿再次提交。'});
      }
      phase='ready';
      dispatched=false;
      // Only the stable field-aware response or the exact legacy local
      // uniqueness response gets inline editing. Other conflicts stay distinct.
      const employeeCodeConflict = err?.status===409 && (
        err.code==='employee_code_conflict' && err.detail?.field==='code' ||
        !err.code && err.detail?.error==='工号已存在，请使用其他工号' && err.message===err.detail.error
      );
      if (!exam && employeeCodeConflict) {
        return outcome('validation',{field:'code',message:message(err,'工号已存在，请使用其他工号。')});
      }
      if (!exam && err?.code==='position_confirmation_required') {
        return outcome('validation',{field:'job',message:message(err),
          positionConfirmation:{department:body.department,job:body.job}});
      }
      // The local service rejects these exact identity-field values without writing.
      // Keep the pasted draft as entered and point its error to the matching control.
      const invalidEmployeeText=config.kind==='employees'&&err?.status===400&&!err.code&&err.detail?.error===err.message
        ?identityFields.find(([field,label])=>err.message===(field==='name'?'名称':label)+'含不可显示字符'):null;
      if(invalidEmployeeText){
        const [field,label]=invalidEmployeeText;
        return outcome('validation',{field,message:label+'含不可显示字符。请重新输入这一栏。',invalidUntilEdited:true});
      }
      return outcome('rejected',{message:message(err)});
    } finally { busy=false; }
  }

  async function readLatest(){
    if (exited) return outcome('closed');
    if (!ownAdmin(getSnapshot())) return expired();
    if (busy) return outcome('busy');
    if (!['stale','uncertain','conflicting-receipt'].includes(phase)) return outcome('blocked');
    busy=true;
    try {
      const latest=await request('bootstrap','GET');
      if (exited) return outcome('closed');
      if (!acceptSnapshot(latest)) return expired();
      const rows=editing ? [findPerson(latest,selected)].filter(Boolean) : exam ?
        latest.exams.filter(e=>idText(e.employee_id)===sent?.employee_id && e.exam_type===sent?.exam_type &&
          e.exam_date===sent?.exam_date && e.outcome===sent?.outcome &&
          clean(e.next_due)===clean(sent?.next_due) && clean(e.notes)===clean(sent?.notes)).slice(0,6) :
        latest.employees.filter(e=>asciiFold(e.code)===asciiFold(sent?.code)).slice(0,6);
      if(editing && sent && (phase==='uncertain'||phase==='stale'&&definiteConflict)){
        const current=rows[0],keys=[...identityFields.map(([key])=>key),'status'];
        return outcome('latest',{definiteConflict,employeeComparison:{
          id:selected,fields:current?keys.map(key=>({key,original:initialValues[key],submitted:sent[key],current:current[key]})):null
        }});
      }
      return outcome('latest',{rows,confirmed:editing && phase==='stale'});
    } catch(err){
      if (exited) return outcome('closed');
      if (err?.status===401) return expired();
      return outcome('read-failed',{message:message(err,'未能读取档案，当前输入仍保留。')});
    } finally{ busy=false; }
  }

  return Object.freeze({
    plan:locked?{id:plan.id,start_on:plan.start_on,due_on:plan.due_on}:null,mode, title:config.title, kind:config.kind, editing, exam,
    initialValues:Object.freeze(initialValues), initialPeople:Object.freeze(Array.isArray(atOpen?.employees) ? [...atOpen.employees] : []),
    getState:readState, save, readLatest, refreshSaved, reset:retire
  });
}
