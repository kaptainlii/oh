import './intake-forms.js';
import {
  beijingToday,createIntakeOperation,employeeStatuses,examOutcomes,examTypes,idText,positionOptions
} from './intake-operation.mjs';

const view=globalThis.OHIntakeForms;
const esc=v=>String(v ?? '').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const snapshotDraft=form=>JSON.stringify([
  Array.from(new FormData(form)),
  // A native segmented date can be partly filled while its submitted value is still empty.
  Array.from(form.querySelectorAll('input[type="date"]')).filter(control=>control.validity.badInput).map(control=>control.name)
]);
const statusLabel=s=>employeeStatuses.find(([key])=>key===s)?.[1] || s;
const sameSession=(a,b)=>a?.user?.role===b?.user?.role && a?.user?.username===b?.user?.username;
const idLabels={
  code:'工号', name:'姓名', department:'部门', job:'岗位', status:'任职状态',
  exam_type:'检查类型', exam_date:'检查日期', outcome:'管理标记', next_due:'下次检查日期'
};
let instances=0;

// The field suggestions and CSV reference use the same combinations.
function bindPositions(form,snapshot,prefix,watch,validation){
  const department=form.elements.namedItem('department'), job=form.elements.namedItem('job');
  if(!department||!job)return;
  const doc=form.ownerDocument, options=positionOptions(snapshot);
  const allowConfirmation=snapshot.capabilities?.positionConfirmation===true;
  const main=form.querySelector('.oh-in-main');
  const picker=doc.createElement('label'), select=doc.createElement('select');
  picker.className='oh-in-field field position-picker';
  const caption=doc.createElement('span');
  caption.className='oh-in-caption';
  caption.textContent='选择已登记岗位';
  select.dataset.positionOptions='';
  const placeholder=new Option('请选择部门与岗位组合','');
  placeholder.disabled=true;
  select.append(placeholder);
  const choices=[], labelCounts=new Map();
  const pairLabel=(dept,post)=>dept+' / '+post;
  for(const [dept,posts] of options)for(const post of posts){
    const label=pairLabel(dept,post);
    labelCounts.set(label,(labelCounts.get(label)||0)+1);
  }
  const byName=(a,b)=>a.localeCompare(b,'zh-CN');
  for(const dept of [...options.keys()].sort(byName)){
    const group=doc.createElement('optgroup');
    group.label=dept;
    for(const post of [...options.get(dept)].sort(byName)){
      const label=pairLabel(dept,post);
      const option=new Option(labelCounts.get(label)>1?'部门：'+dept+'；岗位：'+post:label,String(choices.length));
      choices.push({dept,post});
      group.append(option);
    }
    select.append(group);
  }
  picker.append(caption,select);
  const hint=doc.createElement('p');
  hint.id=prefix+'-position-status';
  hint.className='post-check';
  hint.setAttribute('role','status');
  const jobDescriptions=new Set((job.getAttribute('aria-describedby') || '').split(/\s+/).filter(Boolean));
  jobDescriptions.add(hint.id);
  job.setAttribute('aria-describedby',[...jobDescriptions].join(' '));
  const confirmation=doc.createElement('label'), box=doc.createElement('input');
  confirmation.className='post-confirmation';
  box.type='checkbox';
  box.name='confirm_new_position';
  box.setAttribute('aria-describedby',hint.id);
  confirmation.append(box,'已核对部门与岗位名称，确认新增此岗位组合');
  const positionSection=department.closest('fieldset');
  if(choices.length)positionSection.insertBefore(picker,positionSection.querySelector('.oh-in-lines'));
  main.append(hint,confirmation);

  const fieldValues=()=>[department.value,job.value];
  const samePair=(a,b)=>a?.[0]===b[0]&&a?.[1]===b[1];
  let priorValues=fieldValues(), serverPair=null, positionError='';
  function clearPositionError(){
    if(!positionError)return;
    positionError='';
    job.setCustomValidity('');
    validation.update(job);
  }
  function reportPositionError(message){
    positionError=message;
    job.setCustomValidity(message);
    // The form already renders and focuses its accessible native error summary.
    job.reportValidity();
  }
  function update(forceReset=false){
    const values=fieldValues();
    if(!samePair(priorValues,values)){
      serverPair=null;
      priorValues=values;
      forceReset=true;
    }
    const [dept,post]=values.map(value=>value.trim());
    const stale=serverPair!==null&&samePair(serverPair,[dept,post]);
    const index=stale?-1:choices.findIndex(row=>row.dept===dept&&row.post===post);
    select.value=index===-1?'':String(index);
    const isNew=Boolean(dept&&post&&index===-1&&allowConfirmation);
    if(forceReset||!isNew){
      box.checked=false;
      clearPositionError();
    }
    box.disabled=!isNew;
    confirmation.hidden=!isNew;
    if(!dept||!post){
      hint.dataset.match='pending';
      hint.textContent=choices.length?'选择已登记岗位会同时填入部门和岗位。':'填写部门和岗位，建立首个岗位组合。';
      return;
    }
    if(isNew){
      hint.dataset.match='unknown';
      hint.textContent='这个部门和岗位组合尚未登记。请核对名称，确认新增后再保存。';
      return;
    }
    if(!Array.isArray(snapshot.hazards)){
      hint.dataset.match='unavailable';
      hint.textContent='岗位危害暂时无法核对，请刷新后重试。';
      return;
    }
    const matches=[...new Set(snapshot.hazards.filter(row=>row.department===dept&&row.job===post).map(row=>row.name))];
    hint.dataset.match=matches.length?'found':'unknown';
    hint.textContent=matches.length?'已登记危害 · '+matches.join('、'):'当前组合没有对应的危害记录，可在「岗位危害」中补充。';
  }
  watch(select,'change',()=>{
    const choice=select.value===''?null:choices[Number(select.value)];
    if(!choice){update();return;}
    department.value=choice.dept;
    job.value=choice.post;
    update();
    department.dispatchEvent(new Event('change',{bubbles:true}));
    job.dispatchEvent(new Event('change',{bubbles:true}));
  });
  for(const field of [department,job]){
    watch(field,'input',()=>update());
    watch(field,'change',()=>update());
  }
  watch(box,'change',()=>{if(box.checked)clearPositionError();});
  update();
  return {
    canSubmit(){update();return box.disabled || box.checked;},
    report:reportPositionError,
    reject(pair,message){
      const submitted=[pair.department,pair.job];
      if(!allowConfirmation||!samePair(submitted,fieldValues().map(value=>value.trim())))return false;
      priorValues=fieldValues();
      serverPair=submitted;
      update(true);
      reportPositionError(message);
      return true;
    }
  };
}

// Search narrows the visible native options, never the authorized roster or
// the selection. Keeping the current option avoids silently changing a draft.
function bindExamPersonFilter(form,people,prefix,watch,focus){
  const select=form.elements.namedItem('employee_id'), label=select?.closest('label');
  if(!label || ![...select.options].some(option=>!option.value))return;
  const norm=value=>String(value??'').normalize('NFKC').toLocaleLowerCase('zh-CN');
  const lookup=new Map(people.map(p=>[idText(p.id),
    [p.code,p.name,p.department,p.job].map(norm).join(' ')]));
  const options=[...select.options];
  if(options.length<=2)return;
  const doc=form.ownerDocument, field=doc.createElement('label'), caption=doc.createElement('span'),
    search=doc.createElement('input'), summary=doc.createElement('small');
  field.className='oh-in-field field';
  caption.className='oh-in-caption';
  caption.id=prefix+'-person-search-label';
  caption.textContent='查找检查对象';
  search.type='search';
  search.placeholder='工号、姓名、部门或岗位';
  search.autocomplete='off';
  search.spellcheck=false;
  search.maxLength=160;
  search.setAttribute('data-intake-person-search','');
  summary.className='oh-in-hint';
  summary.id=prefix+'-person-search-status';
  summary.setAttribute('role','status');
  search.setAttribute('aria-labelledby',caption.id);
  search.setAttribute('aria-describedby',summary.id);
  field.append(caption,search,summary);
  label.before(field);
  const termsOfQuery=()=>norm(search.value).trim().split(/\s+/).filter(Boolean);
  const matches=(value,terms)=>terms.every(term=>lookup.get(value)?.includes(term));
  let matchCount=0;
  function refresh(){
    const terms=termsOfQuery(), current=select.value;
    const matching=options.filter(option=>option.value&&matches(option.value,terms));
    const visible=new Set(matching);
    matchCount=matching.length;
    const pinned=Boolean(current)&&!matching.some(option=>option.value===current);
    const retained=options.filter(option=>!option.value||visible.has(option)||option.value===current);
    if(retained.length!==select.options.length||retained.some((option,index)=>option!==select.options[index])){
      select.replaceChildren(...retained);
      select.value=current;
    }
    const message=terms.length
      ? (matchCount?'匹配 '+matchCount+' 人。':'没有匹配的员工。试试其他关键词。')+
        (pinned?' 原选择不在匹配内，仍保持。':'')
      : '共 '+matchCount+' 人。输入关键词后，从下方名单选择。';
    if(summary.textContent!==message)summary.textContent=message;
  }
  watch(search,'input',event=>{if(!event.isComposing)refresh();});
  watch(search,'compositionend',refresh);
  watch(select,'change',refresh);
  watch(search,'keydown',event=>{
    if(event.key!=='Enter'||event.isComposing||event.keyCode===229)return;
    event.preventDefault(); // Enter in a filter must not register an exam.
    if(matchCount)focus(select);
  });
  refresh();
  return ()=>{
    const value=select.value,terms=termsOfQuery();
    if(!value||!terms.length||matches(value,terms))return true;
    summary.textContent='登记尚未提交：已选员工不在当前匹配内。请从名单重新选择，或清空搜索词以确认沿用原选择。';
    focus(search);
    return false;
  };
}

// The native select is a single line. Show the actual selected option's
// identity next to it, without changing choices or the submitted value.
function bindExamPerson(form,people,prefix,watch){
  const select=form.elements.namedItem('employee_id'),label=select?.closest('label');
  if (!label) return;
  const context=form.ownerDocument.createElement('p');
  context.className='oh-in-person-context';
  context.id=prefix+'-selected-employee';
  context.setAttribute('data-intake-person-context','');
  label.after(context);
  const choices=new Map(people.filter(p=>idText(p.id)).map(p=>[idText(p.id),p]));
  function update(){
    const p=choices.get(select.value);
    const descriptions=(select.getAttribute('aria-describedby')||'').split(/\s+/)
      .filter(id=>id&&id!==context.id);
    context.hidden=!p;
    context.textContent=p?'已选检查对象：'+[p.code,p.name,'当前任职：'+statusLabel(p.status),p.department+' / '+p.job].join(' · '):'';
    if(p) descriptions.push(context.id);
    if(descriptions.length) select.setAttribute('aria-describedby',descriptions.join(' '));
    else select.removeAttribute('aria-describedby');
  }
  watch(select,'change',update);
  update();
}

function field(key,label,{value='',type='text',options,maxLength,required=true,placeholder,min}={}){
  const attr=`name="${key}"${required?' required':''}${maxLength?' maxlength="'+maxLength+'"':''}${placeholder?' placeholder="'+esc(placeholder)+'"':''}${min?' min="'+esc(min)+'"':''}`;
  let control;
  if (options){
    control=`<select ${attr}>${options.map(([k,text])=>`<option value="${esc(k)}"${String(k)===String(value)?' selected':''}>${esc(text)}</option>`).join('')}</select>`;
  } else if (type==='textarea'){
    control=`<textarea ${attr} rows="3">${esc(value)}</textarea>`;
  } else {
    control=`<input ${attr} type="${type}" value="${esc(value)}"${type==='text'?' autocomplete="off"':''}>`;
  }
  return {key,label,control,required};
}

function fieldsOf(operation){
  const p=operation.initialValues;
  if (operation.exam){
    const choices=operation.initialPeople.filter(x=>idText(x.id)).sort((a,b)=>String(a.code).localeCompare(String(b.code),'zh-CN')).map(x=>[
      idText(x.id), [x.code,x.name,x.department+' / '+x.job,'（'+statusLabel(x.status)+'）'].join(' · ')
    ]);
    return [
      field('employee_id','检查对象',{options:operation.plan?choices.filter(([value])=>value===p.employee_id):[['','请选择员工'],...choices],value:p.employee_id}),
      field('exam_type','检查类型',{options:operation.plan?examTypes.filter(([value])=>value===p.exam_type):examTypes,value:p.exam_type}),
      field('outcome','管理标记',{options:examOutcomes,value:p.outcome}),
      field('exam_date','实际检查日期',{type:'date',value:p.exam_date,min:operation.plan?.start_on}),
      field('next_due','下次检查日期',{type:'date',value:p.next_due,required:false}),
      field('notes','备注',{type:'textarea',value:p.notes,required:false})
    ];
  }
  return [
    // Validate the trimmed work code in the operation, before any write. A native cap can silently truncate a paste first.
    field('code','工号',{value:p.code}),
    field('name','姓名',{value:p.name,maxLength:80}),
    field('department','部门',{value:p.department,maxLength:80}),
    field('job','岗位',{value:p.job,maxLength:80}),
    field('status','任职状态',{options:employeeStatuses,value:p.status})
  ];
}

/**
 * One shared modal per shell. Calling reset() is required for externally invalidated sessions.
 * No server mutation is attempted from onExit/canLeave/reset.
 */
export function createIntakeWorkspace({
  dialog:provided,request,getSnapshot,onSnapshot=()=>{},onExit=()=>{},onSessionExpired=()=>{},day=beijingToday,randomKey
}){
  if (typeof request!=='function' || typeof getSnapshot!=='function') throw new TypeError('缺少主壳请求或快照接口。');
  const doc=provided?.ownerDocument || document;
  let dialog=provided || doc.createElement('dialog');
  if (dialog.localName!=='dialog') throw new TypeError('录入组件需要原生 dialog。');
  if (!provided) doc.body.append(dialog);
  dialog.classList.add('oh-intake-dialog');
  let current=null;
  const labelId='oh-intake-title-'+(++instances);
  const scope=(item,selector)=>item.form.querySelector(selector);
  const live=item=>current===item && dialog.open;

  function focusWithin(item,node){
    if (!live(item) || !node?.isConnected || node.disabled) return;
    node.focus({preventScroll:true});
    const rect=node.getBoundingClientRect(), frame=dialog.getBoundingClientRect();
    const head=scope(item,'.dialog-head'), foot=scope(item,'.dialog-foot');
    const sticky=n=>n && getComputedStyle(n).position==='sticky';
    const top=Math.max(frame.top,sticky(head)&&!head.contains(node) ? head.getBoundingClientRect().bottom:frame.top);
    const bottom=Math.min(frame.bottom,sticky(foot)&&!foot.contains(node) ? foot.getBoundingClientRect().top:frame.bottom);
    if (rect.top<top+3 || rect.bottom>bottom-3) {
      dialog.scrollTop+=rect.top<top+3 || rect.height>bottom-top ? rect.top-top-6 : rect.bottom-bottom+6;
    }
  }

  function alertText(item,message,fromRead=false){
    if (!live(item)) return;
    const alert=scope(item,'.form-error');
    item.latestReadAlert=fromRead;
    alert.hidden=!message;
    alert.textContent=message || '';
    if (message) {
      alert.tabIndex=-1;
      focusWithin(item,alert);
    }
  }

  function restoreFrame(item){
    if (!item.pendingLeave) return;
    const p=item.pendingLeave;
    item.pendingLeave=null;
    scope(item,'.oh-intake-confirm').hidden=true;
    scope(item,'.oh-intake-actions').hidden=false;
    item.body.inert=false;
    p.resolve(false);
  }

  function hasUnsettledIntake(item,state=item.operation.getState()){
    return !state.confirmed && (state.writePending || snapshotDraft(item.form)!==item.initial);
  }

  function setUnloadGuard(item,protect){
    if (protect===Boolean(item.unloadGuard)) return;
    const win=doc.defaultView;
    if (!protect) {
      win?.removeEventListener('beforeunload',item.unloadGuard);
      item.unloadGuard=null;
      return;
    }
    item.unloadGuard=event=>{
      if (!live(item)) return;
      // A verified receipt stops protection, even while the post-save read is still running.
      if (!hasUnsettledIntake(item)) return;
      event.preventDefault();
      event.returnValue=true;
    };
    win?.addEventListener('beforeunload',item.unloadGuard);
  }

  function release({close=true}={}){
    if (!current) return null;
    const item=current;
    current=null;
    setUnloadGuard(item,false);
    restoreFrame(item);
    item.life.abort();
    item.unbindEscape?.();
    item.operation.reset();
    if (close && dialog.open) dialog.close();
    dialog.replaceChildren();
    return item;
  }

  function finish(item,detail){
    if (current!==item) return;
    release();
    const info={...detail,mode:item.operation.mode,origin:item.origin};
    Promise.resolve().then(()=>onExit(info)).catch(()=>{}).finally(()=>{
      if (current) return;
      try {
        if (typeof item.restoreFocus==='function') item.restoreFocus(info);
        else if (item.trigger?.isConnected) item.trigger.focus({preventScroll:true});
      } catch {}
    });
  }

  function sync(item){
    if (!live(item)) return;
    const state=item.operation.getState(), saved=state.confirmed;
    // Browser navigation follows the same draft/receipt boundary as closing the form.
    setUnloadGuard(item,hasUnsettledIntake(item,state));
    item.form.setAttribute('aria-busy',String(state.busy));
    scope(item,'.oh-in-main').inert=state.busy || state.phase!=='ready';
    const save=scope(item,'[data-intake-submit]');
    const retry=scope(item,'[data-intake-replay]');
    const read=scope(item,'[data-intake-read]');
    const refresh=scope(item,'[data-intake-refresh]');
    const exit=scope(item,'[data-intake-close]');
    save.disabled=state.busy || state.phase!=='ready';
    save.textContent=state.busy?'正在保存…':item.operation.exam?'登记检查结果':item.operation.editing?'保存档案':'建立档案';
    save.setAttribute('aria-busy',String(state.busy));
    save.hidden=saved || state.phase==='uncertain' || state.phase==='conflicting-receipt';
    retry.hidden=!state.canRetry;
    retry.disabled=state.busy;
    read.hidden=!['stale','uncertain','conflicting-receipt'].includes(state.phase);
    read.disabled=state.busy;
    refresh.hidden=state.phase!=='saved-refresh-needed';
    refresh.disabled=state.busy;
    exit.disabled=state.busy;
    scope(item,'[data-intake-head-close]').disabled=state.busy;
    if (saved||item.operation.editing&&state.phase==='uncertain'){
      const status=scope(item,'[data-intake-status]');
      status.textContent=saved?'已确认保存':'修改结果未确认 · 只读核对';
      status.removeAttribute('data-intake-dirty');
    }
  }

  function mayLeave(item){
    if (!live(item)) return Promise.resolve(true);
    const state=item.operation.getState();
    if (state.busy) return Promise.resolve(false);
    if (item.pendingLeave) return item.pendingLeave.promise;
    if (!hasUnsettledIntake(item,state)) return Promise.resolve(true);
    const bar=scope(item,'.oh-intake-confirm');
    bar.hidden=false;
    scope(item,'.oh-intake-actions').hidden=true;
    item.body.inert=true;
    const text=scope(item,'[data-intake-ask-label]');
    scope(item,'[data-intake-stay]').textContent=item.operation.editing&&state.phase==='uncertain'?'留在核对':'继续编辑';
    text.textContent=state.writePending ? '离开前请留意：这次提交还未确认。返回后先核对档案，勿重复登记。' :
      '这份录入单有未保存的修改。';
    let resolve;
    const promise=new Promise(r=>{resolve=r;});
    item.pendingLeave={promise,resolve,prior:item.lastField};
    focusWithin(item,scope(item,'[data-intake-stay]'));
    return promise;
  }

  function continueEditing(item){
    if (!item.pendingLeave) return;
    const prior=item.pendingLeave.prior;
    restoreFrame(item);
    sync(item);
    if(item.operation.editing&&item.operation.getState().phase==='uncertain'){
      focusWithin(item,scope(item,'[data-intake-latest-panel]:not([hidden]) h3')||scope(item,'[data-intake-read]'));
      return;
    }
    const inert=prior?.closest('[inert]');
    focusWithin(item, prior?.isConnected && !inert ? prior : scope(item,'[data-intake-head-close]'));
  }

  function exitDetail(item,reason){
    if(!item.confirmedReceipt)return {reason};
    const receipt=item.confirmedReceipt;
    return {reason,receipt,refreshNeeded:true,message:receiptMessage(item,receipt)};
  }
  async function attemptExit(item){
    if (await mayLeave(item)) finish(item,exitDetail(item,'closed'));
  }

  function appendLatest(item,result){
    const wrap=scope(item,'[data-intake-latest-panel]');
    wrap.hidden=false;
    wrap.replaceChildren();
    const h=doc.createElement('h3');
    h.tabIndex=-1;
    if(result.employeeComparison){
      const {id,fields}=result.employeeComparison,tip=doc.createElement('p');
      h.textContent='原档案 #'+id+' 的现值（只读）';
      tip.id=dialog.getAttribute('aria-labelledby')+'-result-note';
      h.setAttribute('aria-describedby',tip.id);
      tip.textContent=result.definiteConflict?
        (fields?'本次修改未写入，表格可核对并保留原提交值。关闭录入单后，先点击顶部「刷新数据」，再重新打开档案编辑。':
          '本次修改未写入，暂未读取到此员工档案。关闭录入单后，可点击顶部「刷新数据」重新核对。'):
        fields?'即使现值与原提交一致，也不能确认本次是否写入。此处只读，不会重试。若需再编辑，先关闭详情并刷新台账重新核对。':
        '暂未读取到这份档案的现值，不能确认本次是否写入。此处只读，不会重试。';
      wrap.append(h,tip);
      if(fields){
        const table=doc.createElement('table');table.className='oh-in-compare';
        const caption=table.createCaption();caption.className='visually-hidden';caption.textContent='档案原字段、原提交值和服务器现值对照';
        const heading=table.createTHead().insertRow(),body=table.createTBody();
        for(const label of ['字段','打开时','原提交值','服务器现值']){
          const cell=doc.createElement('th');cell.scope='col';cell.textContent=label;heading.append(cell);
        }
        for(const {key,original,submitted,current} of fields){
          const row=body.insertRow(),name=doc.createElement('th');name.scope='row';name.textContent=idLabels[key];row.append(name);
          for(const value of [original,submitted,current])row.insertCell().textContent=(key==='status'?statusLabel(value):value)||'—';
        }
        wrap.append(table);
      }
      focusWithin(item,h);return;
    }
    h.textContent=result.confirmed?'档案现值（只读）':'可能相关的现有记录（只读）';
    wrap.append(h);
    const tip=doc.createElement('p');
    tip.textContent=result.confirmed?'原表单和原版本没有更改。请记录需要保留的输入，关闭后重新打开档案编辑。':
      '相似的记录不一定是本次提交。同名或同日登记可以是不同事件；请核对后再决定是否操作。';
    wrap.append(tip);
    for (const row of result.rows){
      const dl=doc.createElement('dl');
      const heading=doc.createElement('dt'), value=doc.createElement('dd');
      heading.textContent='记录编号';
      value.textContent=idText(row.id)?'#'+row.id:'未显示';
      dl.append(heading,value);
      const fields=item.operation.exam ? ['exam_type','exam_date','outcome','next_due'] : ['code','name','department','job','status'];
      for (const key of fields){
        const t=doc.createElement('dt'),v=doc.createElement('dd');
        t.textContent=idLabels[key];
        v.textContent=(({status:statusLabel,
          exam_type:x=>examTypes.find(([y])=>y===x)?.[1]||x,
          outcome:x=>examOutcomes.find(([y])=>y===x)?.[1]||x})[key]?.(row[key]) ?? row[key]) || '—';
        dl.append(t,v);
      }
      wrap.append(dl);
    }
    if (!result.rows.length){
      const p=doc.createElement('p');
      p.textContent='未找到匹配记录；这不是失败或未写入的证明。';
      wrap.append(p);
    }
    focusWithin(item,h);
  }

  const receiptMessage=(item,receipt)=>{
    if (item.operation.exam && receipt?.auto_action_id) return '检查记录已确认保存；系统已有跟进任务 #'+receipt.auto_action_id+'。';
    return item.operation.exam?'检查记录已确认保存。':'员工档案已确认保存。';
  };

  async function run(item,promise){
    sync(item);
    let result;
    try { result=await promise; }
    catch { if (live(item)) { sync(item); alertText(item,'未能完成操作，请读取档案核对。'); } return; }
    if (!live(item)) return;
    sync(item);
    if (result.kind==='saved') {
      finish(item,{reason:'saved',receipt:result.receipt,message:receiptMessage(item,result.receipt)});
      return;
    }
    if (result.kind==='read-failed') {
      const panel=scope(item,'[data-intake-latest-panel]');
      panel.hidden=true;panel.replaceChildren();
      alertText(item,result.message,true);return;
    }
    if (result.kind==='latest') {
      if(item.latestReadAlert)alertText(item,'');
      appendLatest(item,result);
      return;
    }
    if (result.kind==='validation' && result.positionConfirmation && item.position){
      if (!item.position.reject(result.positionConfirmation,result.message)) alertText(item,result.message);
      return;
    }
    if (result.kind==='validation' && item.validation.report(result.field,result.message,result.invalidUntilEdited===true)) return;
    if (result.kind==='saved-refresh-needed') {
      item.confirmedReceipt=result.receipt;
      alertText(item,receiptMessage(item,result.receipt)+' 列表暂未刷新，只需重读档案。');
      return;
    }
    if (result.message) alertText(item,result.message);
  }

  function open(mode,{id,employeeId,planContext,origin,trigger,restoreFocus}={}){
    if (current || dialog.open) return {opened:false,reason:'dialog-busy'};
    const snapshot=getSnapshot();
    if (snapshot?.user?.role!=='admin') return {opened:false,reason:'forbidden',message:'仅管理员可填写录入单。'};
    const item={life:new AbortController(),origin,trigger:trigger||doc.activeElement,restoreFocus,lastField:null,pendingLeave:null};
    const operation=item.operation=createIntakeOperation({
      mode,id,employeeId,planContext,request,getSnapshot,onSnapshot,day,randomKey,
      onSessionExpired:info=>{
        if (current!==item) return;
        release();
        onSessionExpired(info);
      }
    });
    const help=operation.plan?'先登记实际检查，再确认关联计划。晚于截止日的记录不计入按期完成。':operation.exam
      ? '实际检查日期不得晚于今天（北京）。登记需复查或岗位限制时，是否创建跟进任务由服务端根据记录判定。'
      : '请填写人员标识、部门、岗位和任职状态。此处只更新人员档案，不重写已冻结的历史记录。';
    const body=view.render({kind:operation.kind,editing:operation.editing,fields:fieldsOf(operation),help});
    dialog.setAttribute('closedby','none');
    dialog.setAttribute('aria-labelledby',labelId);
    dialog.innerHTML=`<form class="oh-intake-editor">
      <header class="dialog-head oh-intake-head"><h2 id="${labelId}" tabindex="-1">${esc(operation.title)}</h2>
        <button class="btn icon-btn" type="button" data-intake-head-close aria-label="关闭录入单">×</button></header>
      <div class="dialog-body oh-intake-body">${body}<section class="oh-in-latest" data-intake-latest-panel hidden></section></div>
      <footer class="dialog-foot oh-intake-foot">
        <div class="oh-intake-actions">${view.footer()}
          <button class="btn secondary" data-intake-read type="button" hidden>只读核对</button>
          <button class="btn secondary" data-intake-close type="button">关闭</button>
          <button class="btn primary" data-intake-refresh type="button" hidden>重读档案</button>
          <button class="btn primary" data-intake-replay type="button" hidden>重试原登记</button>
          <button class="btn primary" data-intake-submit type="submit">保存</button>
        </div>
        <div class="oh-intake-confirm" role="group" aria-labelledby="${labelId}-decision" hidden>
          <span id="${labelId}-decision" data-intake-ask-label role="status"></span>
          <button class="btn primary" data-intake-stay type="button">继续编辑</button>
          <button class="btn danger" data-intake-discard type="button">放弃并关闭</button>
        </div>
      </footer>
    </form>`;
    item.form=dialog.querySelector('form');
    item.body=scope(item,'.dialog-body');
    item.initial=snapshotDraft(item.form);
    current=item;
    item.validation=view.createValidation(item.form,{prefix:labelId,focus:node=>focusWithin(item,node),
      active:()=>live(item)&&!item.pendingLeave&&operation.getState().phase==='ready'});
    const signal=item.life.signal;
    const watch=(node,type,fn,opts={})=>node.addEventListener(type,fn,{...opts,signal});
    const doButton=(selector,fn)=>watch(scope(item,selector),'click',fn);
    const activeSession=()=>sameSession(snapshot,getSnapshot());
    let confirmFilteredPerson;
    if(operation.exam){
      bindExamPerson(item.form,operation.initialPeople,labelId,watch);
      if(!operation.plan&&!operation.getState().unavailable)
        confirmFilteredPerson=bindExamPersonFilter(item.form,operation.initialPeople,labelId,watch,node=>focusWithin(item,node));
    } else item.position=bindPositions(item.form,snapshot,labelId,watch,item.validation);
    function clampDates(){
      if (!operation.exam) return;
      const start=item.form.elements.exam_date, due=item.form.elements.next_due;
      const today=day();
      // Reassigning an unchanged date constraint can reset the browser's partial segments.
      if(start.max!==today)start.max=today;
      if(due.min!==start.value)due.min=start.value;
    }
    clampDates();
    if(operation.exam){
      const start=item.form.elements.exam_date;
      const beforeDatePicker=()=>{
        const state=operation.getState();
        if(!live(item)||item.pendingLeave||start.disabled||state.busy||state.phase!=='ready'||!activeSession())return;
        const today=day();
        if(start.max!==today)start.max=today;
      };
      for(const type of ['pointerdown','focusin','keydown','click'])watch(start,type,beforeDatePicker,{capture:true});
      // A submit button's default click checks native constraints before the submit handler.
      if(!operation.plan)watch(scope(item,'[data-intake-submit]'),'click',beforeDatePicker,{capture:true});
    }
    watch(item.form,'focusin',ev=>{if(ev.target.matches('input,select,textarea')) item.lastField=ev.target;});
    const updateValidation=ev=>{
      clampDates(); item.validation.update(ev.target);
      if (live(item)) setUnloadGuard(item,hasUnsettledIntake(item));
    };
    watch(item.form,'input',updateValidation);
    watch(item.form,'change',updateValidation);
    watch(item.form,'invalid',item.validation.invalid,{capture:true});
    watch(item.form,'submit',ev=>{
      ev.preventDefault();
      if (!live(item) || item.pendingLeave) return;
      if (!activeSession()) { release(); onSessionExpired({mode}); return; }
      alertText(item,'');
      clampDates();
      if (!item.validation.validate()||confirmFilteredPerson?.()===false) return;
      if (item.position?.canSubmit()===false) {
        item.position.report('请改选已登记的岗位，或核对后勾选新增岗位。');
        return;
      }
      void run(item,operation.save(Object.fromEntries(new FormData(item.form))));
    });
    doButton('[data-intake-replay]',()=>{
      if (!live(item) || item.pendingLeave) return;
      void run(item,operation.save(Object.fromEntries(new FormData(item.form))));
    });
    doButton('[data-intake-read]',()=>{if (live(item)) void run(item,operation.readLatest());});
    doButton('[data-intake-refresh]',()=>{if (live(item)) void run(item,operation.refreshSaved());});
    doButton('[data-intake-close]',()=>void attemptExit(item));
    doButton('[data-intake-head-close]',()=>{if(item.pendingLeave) continueEditing(item); else void attemptExit(item);});
    doButton('[data-intake-stay]',()=>continueEditing(item));
    doButton('[data-intake-discard]',()=>{
      if (!item.pendingLeave) return;
      const pending=item.pendingLeave;
      item.pendingLeave=null;
      pending.resolve(true);
      // If canLeave() was initiated by shell navigation, it can safely act after this event.
      finish(item,{reason:'discarded'});
    });
    item.unbindEscape=view.bindEscape(dialog,{active:()=>live(item),onEscape:()=>{
      if (item.pendingLeave) continueEditing(item); else void attemptExit(item);
    }});
    watch(dialog,'cancel',ev=>{
      if (!live(item)) return;
      if (ev.cancelable) ev.preventDefault();
      if (item.pendingLeave) continueEditing(item); else void attemptExit(item);
    });
    watch(dialog,'close',()=>{ if (current===item&&!dialog.open) finish(item,exitDetail(item,'native-close')); });
    view.bind(item.form,{kind:operation.kind,editing:operation.editing,getDraft:snapshotDraft,
      rememberFocus:field=>{item.lastField=field;},onDateSegment:updateValidation});
    dialog.showModal();
    sync(item);
    if (operation.getState().unavailable) alertText(item,operation.getState().unavailable);
    else focusWithin(item,operation.exam&&operation.initialValues.employee_id
      ? scope(item,'[name=employee_id]') : scope(item,'.oh-in-main input,.oh-in-main select'));
    return {opened:true,readOnly:!!operation.getState().unavailable};
  }

  return Object.freeze({
    open,
    canLeave:()=>current ? mayLeave(current):Promise.resolve(true),
    reset:()=>{release();},
    getState:()=>current?.operation.getState() || null,
    destroy:()=>{release(); if (!provided) dialog.remove(); }
  });
}
