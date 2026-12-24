const point='a2_fume_hood', method='fixed_interval_average', unit='mg_m3', source='simulated';
const datePattern=/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/, reading=/^(?:0|[1-9]\d{0,5})(?:\.\d{1,3})?$/;
const fixed=/^(?:0|[1-9]\d{0,5})\.\d{3}$/, delta=/^-?(?:0|[1-9]\d{0,5})\.\d{3}$/;
const keys=['sampled_from','sampled_to','value'];
const markerName='oh.hm.pending.v1';
// Only a sanitized ID/date query belongs in this browser history entry. Never
// store draft readings, times, correction reasons, confirmations or jump origins.
const filterReloadName='ohHmFilterReloadV1', courseReloadName='ohCourseReloadV1';
function filterReloadState(marker){
 try{
  const prior=history.state;
  if(prior!=null&&(typeof prior!=='object'||Array.isArray(prior)))return;
  if(!marker&&!Object.hasOwn(prior||{},filterReloadName))return;
  if(marker&&JSON.stringify(prior?.[filterReloadName])===JSON.stringify(marker))return;
  const next={...(prior||{})};
  if(marker)next[filterReloadName]=marker;
  else delete next[filterReloadName];
  history.replaceState(Object.keys(next).length?next:null,'');
 }catch{/* Restricted history: keep the ordinary in-memory filter. */}
}
function takeFilterReload(){
 let candidate=null;
 try{
  const h=history.state,route=h?.[courseReloadName],value=h?.[filterReloadName];
  if(performance.getEntriesByType('navigation')[0]?.type==='reload'&&!location.hash&&
    route?.route==='measurements'&&route.role===value?.role&&route.scope===value?.scope)
   candidate=value;
 }catch{}
 filterReloadState(null);
 return candidate;
}
function cleanFilterId(value){
 if(typeof value!=='string'||value.length>24)return null;
 const normalized=value.normalize('NFKC').trim();
 return !normalized||/^#?\s*\d+$/.test(normalized)?normalized:null;
}
function cleanFilterDate(value){
 return typeof value==='string'&&(!value||/^\d{4}-\d{2}-\d{2}$/.test(value)&&
  Number.isFinite(toMinute(value+'T00:00')))?value:null;
}
const validKey=key=>typeof key==='string'&&/^[a-zA-Z0-9_-]{16,80}$/.test(key);
const validSource=identity=>typeof identity==='string'&&/^[a-f0-9]{64}$/.test(identity);
const readMarker=()=>{
 const raw=sessionStorage.getItem(markerName);
 if(raw===null)return null;
 const m=JSON.parse(raw);
 if(!m||m.hazardId!==3||!validSource(m.identity)||!validKey(m.key)||
    ![3,4].includes(Object.keys(m).length)||Object.keys(m).some(key=>!['hazardId','identity','key','kind'].includes(key))||
    (Object.hasOwn(m,'kind')&&!['append','correct'].includes(m.kind)))throw Error('invalid marker');
 // R4 markers had no kind and were necessarily appends; never re-enter a correction as an append.
 return {...m,kind:m.kind??'append'};
};
const sameMarker=(m,op)=>m?.key===op.key&&m?.identity===op.identity&&m?.hazardId===op.id&&m?.kind===op.kind;
function clearMarker(op){
 try{
  const m=readMarker();
  if(m&&!sameMarker(m,op))return false;
  if(m)sessionStorage.removeItem(markerName);
  return readMarker()===null;
 }catch{return false;}
}
const locatedId=op=>op?.status==='saved'?op.record.id:op?.status==='recovered'?op.receiptId:null;
const filtersMarkup='<div class="hm-filters" data-hm-filters hidden role="group" aria-label="筛选检测记录">'+
 '<label>记录编号<input type="search" data-hm-filter-id placeholder="例如 #3" autocomplete="off" maxlength="24"></label>'+
 '<label>采样开始日期<span class="hm-date-box"><input type="date" data-hm-filter-date data-hm-date-empty="true"><span class="hm-date-empty" aria-hidden="true">不限日期</span></span></label>'+
 '<button type="button" class="btn" data-hm-clear disabled>清空筛选</button>'+
 '<button type="button" class="btn hm-return-filters" data-hm-return-filters hidden>返回原筛选</button>'+
 '<p role="status" class="caption" data-hm-results></p></div>';
function matches(r,query,day){
 const text=query.normalize('NFKC').trim();
 const number=/^#?\s*(\d+)$/.exec(text)?.[1].replace(/^0+(?=\d)/,'');
 return (!text||number===String(r.id))&&(!day||r.sampled_from.slice(0,10)===day);
}
function canonicalValue(value){
 const [whole,fraction='']=value.split('.');
 return whole+'.'+fraction.padEnd(3,'0');
}
const validId=id=>Number.isSafeInteger(id)&&id>0;
const toMinute=value=>{
 if(typeof value!=='string'||!datePattern.test(value)||value.startsWith('0000'))return NaN;
 const ms=Date.parse(value+'Z');
 return Number.isFinite(ms)&&new Date(ms).toISOString().slice(0,16)===value?ms/60000:NaN;
};
const dateLabel=value=>value.replace('T',' ');
const esc=value=>String(value).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const time=(value,label=dateLabel(value))=>'<time datetime="'+esc(value)+'+08:00">'+esc(label)+'</time>';
const validRow=(r,id)=>r&&validId(r.id)&&r.hazard_id===id&&id===3&&r.point_key===point&&r.method===method&&
 r.unit===unit&&r.source===source&&typeof r.value==='string'&&fixed.test(r.value)&&
 Number.isSafeInteger(r.duration_minutes)&&r.duration_minutes>0&&toMinute(r.sampled_to)-toMinute(r.sampled_from)===r.duration_minutes&&
 (r.superseded_by==null||validId(r.superseded_by)&&r.superseded_by!==r.id)&&
 (r.correction_of==null?r.correction_reason==null:validId(r.correction_of)&&r.correction_of!==r.id&&
 typeof r.correction_reason==='string'&&r.correction_reason.trim()===r.correction_reason&&r.correction_reason.length>0);
function validComparison(c,r){
 return c&&validId(c.previous_id)&&c.previous_id!==r.id&&toMinute(c.previous_sampled_to)<=toMinute(r.sampled_from)&&
  typeof c.previous_value==='string'&&fixed.test(c.previous_value)&&typeof c.delta==='string'&&delta.test(c.delta);
}
// Keep the interval comparison and concentration correction as independent facts.
const signed=v=>v==='0.000'?'0.000':v.startsWith('-')?'−'+v.slice(1):'+'+v;
const findRow=(rows,id)=>rows.find(row=>row.id===id);
const idMarkup=(id,links,rows)=>links&&findRow(rows,id)?
 '<button type="button" class="hm-id-link" data-hm-link="'+id+'" aria-label="定位检测记录 #'+id+'">#'+id+'</button>':
 '<span class="hm-id-text">#'+id+'</span>';
const compare=r=>!r.superseded_by&&validComparison(r.comparison,r)?r.comparison:null;
function latestRows(rows){
 const active=rows.filter(r=>!r.superseded_by);
 const latestEnd=active.reduce((max,row)=>row.sampled_to>max?row.sampled_to:max,'');
 return active.filter(row=>row.sampled_to===latestEnd);
}
function relationValue(id,rows,links){
 const row=findRow(rows,id);
 return idMarkup(id,links,rows)+(row?' <strong>'+esc(row.value)+'</strong> <small>mg/m³</small>':'');
}
function reasonMarkup(r){
 return r.correction_of?'<details class="hm-reason" data-hm-reason="'+r.id+'"><summary>更正原因</summary><p>'+esc(r.correction_reason)+'</p></details>':'';
}
function correctionMarkup(r,rows,links){
 const state=r.superseded_by?(r.correction_of?'已更正 · 历史更正值':'已更正 · 历史原值'):r.correction_of?'有效 · 更正值':'有效 · 采样值';
 const action=r.superseded_by?'':'<button type="button" class="btn hm-correct-button" data-hm-correct="'+r.id+'" aria-label="更正记录 #'+r.id+' 的浓度" hidden>更正浓度</button>';
 return '<div class="hm-provenance"><span class="hm-record-state'+(r.superseded_by?' retired':'')+'">'+state+'</span>'+
  (r.correction_of?'<div class="hm-relation"><span>更正自</span> '+relationValue(r.correction_of,rows,links)+'</div>':'')+
  (r.superseded_by?'<div class="hm-relation"><span>更正为</span> '+relationValue(r.superseded_by,rows,links)+'</div>':'')+
  reasonMarkup(r)+action+'</div>';
}
// The backend supplies a comparison only when the nearest qualifying end is
// unique. Distinguish absence and ties using the same complete authorized
// snapshot (never the filtered rows), without inventing a comparison.
function tiedIds(tied,rows,links){
 return '<span class="hm-tied-records">'+tied.slice().sort((a,b)=>a.id-b.id).map(row=>idMarkup(row.id,links,rows)).join('、')+'</span>';
}
function comparisonAbsence(r,rows,links){
 let end='',tied=[];
 for(const prior of rows){
  if(prior.id===r.id||prior.superseded_by||prior.point_key!==r.point_key||
     prior.method!==r.method||prior.unit!==r.unit||prior.source!==r.source||
     prior.duration_minutes!==r.duration_minutes||prior.sampled_to>r.sampled_from)continue;
  if(prior.sampled_to>end){end=prior.sampled_to;tied=[prior];}
  else if(prior.sampled_to===end)tied.push(prior);
 }
 return !tied.length?'无符合口径的前一期':tied.length>1?'最近可比前一期并列（'+tied.length+' 条）：'+tiedIds(tied,rows,links):'前一期对照暂未核实';
}
function periodMarkup(r,rows,links){
 if(r.superseded_by)return '<div class="hm-period"><span class="caption">历史值，不参与对照</span></div>';
 const c=compare(r);
 if(!c)return '<div class="hm-period"><span class="caption">'+comparisonAbsence(r,rows,links)+'</span></div>';
 return '<div class="hm-period"><strong class="hm-period-delta">'+esc(signed(c.delta))+' <small>mg/m³</small></strong>'+
  '<div class="hm-period-reference"><span>前一期</span> '+idMarkup(c.previous_id,links,rows)+' · '+esc(c.previous_value)+' <small>mg/m³</small></div></div>';
}
function rowMarkup(r,rows){
 return '<li data-hm-record="'+r.id+'"'+(r.superseded_by?' class="hm-retired"':'')+'><span><strong>'+esc(r.value)+' <span class="caption">mg/m³</span></strong> <span class="caption">#'+r.id+'</span><br><span class="caption">'+
   time(r.sampled_from)+' 至 '+time(r.sampled_to)+' · '+r.duration_minutes+' 分钟</span></span>'+
   '<div>'+periodMarkup(r,rows,false)+correctionMarkup(r,rows,false)+'</div></li>';
}
function samplePeriod(r){
 const start=r.sampled_from,end=r.sampled_to,day=start.slice(0,10);
 if(day!==end.slice(0,10))return time(start)+'<br><span class="caption">至 '+time(end)+'<br>'+r.duration_minutes+' 分钟</span>';
 return '<time datetime="'+day+'">'+day+'</time><br><span class="caption">'+
  time(start,start.slice(11))+' – '+time(end,end.slice(11))+' · '+r.duration_minutes+' 分钟</span>';
}
function ledgerRow(r,rows,latest){
 return '<tr data-hm-record="'+r.id+'"'+(r.superseded_by?' class="hm-retired"':r.id===latest?' class="hm-latest"':'')+'>'+
  '<th scope="row">#'+r.id+'</th><td class="hm-sample-period">'+samplePeriod(r)+'</td>'+
  '<td class="hm-row-value"><strong>'+esc(r.value)+'</strong></td>'+
  '<td>'+periodMarkup(r,rows,true)+'</td><td>'+correctionMarkup(r,rows,true)+'</td></tr>';
}
function relativeChange(c){
 const previous=Number(c.previous_value),change=Number(c.delta);
 if(!change)return '与前一期持平';
 if(!previous)return '前一期为 0，不计算变化率';
 const pct=Math.round(Math.abs(change)*1000)*100/Math.round(previous*1000);
 const label=pct<0.1?'不足 0.1':pct>99.9&&pct<100?'超过 99.9':Number(pct.toFixed(1));
 return '较前一期'+(change<0?'下降':'上升')+' '+label+'%';
}
function summaryMarkup(rows){
 const head='<h3>最近有效检测</h3><p class="caption hm-summary-sample">按采样结束时间排序，筛选只影响下方明细</p>';
 const latest=latestRows(rows);
 if(!latest.length)return head+'<p class="caption">暂无有效检测。</p>';
 if(latest.length!==1)return head+'<p class="caption">同一最新结束时刻有 '+latest.length+' 条有效记录，不能选出唯一一条。请核对：'+tiedIds(latest,rows,true)+'</p>';
 const r=latest[0], c=compare(r);
 const metric=(kind,label,value,sub,units=true)=>'<div class="hm-metric hm-metric-'+kind+'"><span class="hm-metric-label">'+label+'</span>'+
  '<strong class="hm-metric-value">'+esc(value)+(units?' <small>mg/m³</small>':'')+'</strong><span class="hm-metric-sub">'+sub+'</span></div>';
 const sample=(id,end)=>'<span class="hm-metric-source">'+idMarkup(id,true,rows)+time(end)+'</span>';
 let out=head+'<div class="hm-metric-grid">'+metric('primary','最近有效浓度',r.value,sample(r.id,r.sampled_to))+
  metric('reference','前一期浓度',c?c.previous_value:'—',c?sample(c.previous_id,c.previous_sampled_to):comparisonAbsence(r,rows,true),!!c)+
  metric('delta','较前次变化',c?signed(c.delta):'—',c?relativeChange(c):'暂不计算',!!c)+'</div>';
 if(r.correction_of)out+='<div class="hm-summary-provenance hm-provenance"><strong>本条浓度更正</strong> <span class="hm-relation">'+
  '本次更正前 '+relationValue(r.correction_of,rows,true)+' <span aria-hidden="true">→</span><span class="visually-hidden">更正为</span> 本次更正后 '+relationValue(r.id,rows,true)+
  '</span><span class="caption">更正前的值留存，不参与前一期对照</span>'+reasonMarkup(r)+'</div>';
 return out;
}
const getKey=()=>{
 const crypto=globalThis.crypto;
 if(crypto?.randomUUID)return crypto.randomUUID();
 if(crypto?.getRandomValues)return Array.from(crypto.getRandomValues(new Uint8Array(18)),n=>n.toString(16).padStart(2,'0')).join('');
 return '';
};
const editor='<details data-hm-editor id="hm-editor" hidden><summary class="text-action">新增模拟记录</summary>'+
 '<form data-hm-form aria-describedby="hm-terms"><div class="hm-mode"><label>办理方式<select data-hm-mode><option value="" disabled>请选择本次原办理方式</option><option value="append">新增模拟记录</option><option value="correct">更正浓度（原记录保留）</option></select></label><p class="caption">新增是新采样；更正仅处理原浓度误录。有未保存输入时，切换方式或原记录须先确认是否放弃。浏览器刷新或关闭不会恢复未保存的输入；请先保存或取消录入。若已提交但未确认，刷新后先核对回执。</p></div>'+
 '<div class="hm-correction" data-hm-correction hidden><label>原检测记录<select data-hm-target><option value="">请选择原记录</option></select></label><p class="hm-target-summary" role="status" data-hm-target-summary></p></div>'+
 '<div class="hm-fields">'+
 '<label>采样开始<input name="sampled_from" type="datetime-local" step="60" required></label>'+
 '<label>采样结束<input name="sampled_to" type="datetime-local" step="60" required></label>'+
 '<label>检测浓度（mg/m³）<input name="value" inputmode="decimal" autocomplete="off" required></label></div>'+
 '<p class="caption">按北京时间录入；浓度最多三位小数。点位、方法及单位与本卡一致；更正不改变采样时段。</p>'+
 '<div class="hm-correction-proof" data-hm-proof hidden><label>更正原因<input name="correction_reason" maxlength="200" autocomplete="off" placeholder="例如：原采样单浓度录入错误"></label><p class="caption">更正原因将随记录供授权用户阅读；仅填写模拟录入差错原因，勿填真实个人资料。</p>'+
 '<label class="hm-original-check"><input type="checkbox" data-hm-correct-confirm disabled><span>已核对原采样单和记录编号，确认仅更正浓度。原记录仍可追溯，不再参与对照。</span></label></div>'+
 '<label class="hm-original-check" data-hm-original-check hidden><input type="checkbox" data-hm-original disabled><span>已核对原提交的办理方式、时段、浓度数值；若为更正，原编号、原因也完全一致。</span></label>'+
 '<div class="hm-form-actions"><button type="submit" class="btn primary">保存模拟记录</button><button type="button" class="btn" data-hm-discard hidden>取消录入</button></div></form></details>';

export function createHazardMeasurements(request){
 let active=null,operation=null,drafts=new WeakMap(),filterReload=takeFilterReload();
 function detach(){active?.close();active=null;filterReloadState(null);}
 function reset(){detach();operation=null;drafts=new WeakMap();filterReload=null;}
 function mount(root,{id,visit,scope,current,canWrite,onExpired,initialRead=null,standalone=false,receiptContext=()=>null}){
  detach();
  if(!validId(id))return;
  // Consume even on a mismatched visit; a later login/navigation must not reuse it.
  let reloadFilter=filterReload;filterReload=null;
  const loadSignal=new AbortController(), path='hazards/'+id+'/measurements';
  const view={close:()=>loadSignal.abort(),sync:null,id,expire:()=>{if(live())onExpired(true);}};
  active=view;
  const live=()=>active===view&&root.isConnected&&current();
  // Display scope is a filter, not a different write identity. Preserve an
  // unresolved submission on this same accessible hazard until readback.
  const local=()=>operation?.id===id?operation:null;
  let draft=drafts.get(visit);
  if(!draft||draft.scope!==scope){
   draft={scope,values:{},open:false,filterId:'',filterDate:''};drafts.set(visit,draft);
  }
  let verified=false,loading=false,readAfterSave=false,cachedRows=[],pendingReceiptFocus=null;
  let identity='',dataIdentity='',receiptReady=false,checking=false,preparing=false,gateMessage='',receiptMessage='';
  const eligible=()=>{
   const user=receiptContext();
   return live()&&verified&&canWrite()&&id===3&&['','焊接车间'].includes(scope)&&
    user?.enabled===true&&user.actor==='admin'&&user.role==='admin'&&!user.enterprise&&!user.department;
  };
  async function sourceIdentity(){
   if(!eligible()||!validSource(dataIdentity))throw Error('permission or source unverified');
   const h=await request(path+'/source','GET',undefined,undefined,undefined,{signal:loadSignal.signal});
   if(!eligible()||h?.hazard_id!==id||!validSource(h.source_identity)||h.source_identity!==dataIdentity)
    throw Error('source changed since the records were loaded');
   return h.source_identity;
  }
  const header=standalone?'<div class="hm-ledger-header"><div><h2>电焊烟尘 · 模拟检测记录 <small data-hm-count></small></h2></div><div class="hm-ledger-tools"><button type="button" data-a="measurement-archive" class="btn" hidden>查看危害档案 #3</button><button type="button" class="btn primary" data-hm-add aria-controls="hm-editor" aria-expanded="false" hidden>新增模拟记录</button></div></div>':'<h2>职业危害检测记录</h2>';
  const rows=standalone?'<div class="hm-table-wrap" data-hm-table hidden><table class="hm-table"><thead><tr><th scope="col">编号</th><th scope="col">采样时段（北京）</th><th scope="col">浓度（mg/m³）</th><th scope="col">前一期对照</th><th scope="col">记录状态与更正</th></tr></thead><tbody data-hm-rows></tbody></table></div>':'<ul class="linked-list" data-hm-rows hidden></ul>';
  const receipt='<div class="hm-receipt"><p class="caption" role="status" data-hm-write></p><button class="text-action" type="button" data-hm-locate hidden>查看本次记录</button></div>'+
   '<div class="hm-recovery" data-hm-recovery hidden><p class="caption" role="status" data-hm-recovery-text></p><div><button type="button" class="btn" data-hm-check hidden>核对本次回执</button><button type="button" class="btn" data-hm-reenter hidden>按原内容重新填写</button></div></div>';
  const read='<p class="caption" role="status" data-hm-load>正在读取检测记录…</p><button class="btn" type="button" data-hm-reload hidden>重新读取</button>';
  const summaryPanel='<section class="hm-summary" data-hm-summary hidden></section>';
  const rules='<details class="hm-rules" data-hm-rules hidden><summary>对照与更正口径</summary><p class="caption">只比较有效记录中同点位、同方法、同单位、同时长且不重叠的最近前一期；最近前一期并列时不比较。更正只针对原浓度，原值留存且不参与对照。</p></details>';
  const history='<details data-hm-more hidden><summary class="text-action"></summary><ul class="linked-list"></ul></details>';
  root.innerHTML=header+'<p class="caption" id="hm-terms" hidden></p>'+
   (standalone?summaryPanel+rules+editor+receipt+'<div class="hm-load-panel">'+read+'</div>'+filtersMarkup+rows+
     '<p class="hm-no-match" data-hm-empty hidden><strong>没有符合条件的检测记录</strong>请核对记录编号和采样开始日期，或点击「清空筛选」查看全部记录。</p>'+history:read+rules+rows+history+receipt+editor);
  const q=s=>root.querySelector(s), form=q('[data-hm-form]'), details=q('[data-hm-editor]'),submit=form.querySelector('button'),
    readStatus=q('[data-hm-load]'), writeStatus=q('[data-hm-write]'), terms=q('#hm-terms'), list=q('[data-hm-rows]'),
    more=q('[data-hm-more]'),table=q('[data-hm-table]'),add=q('[data-hm-add]'),archive=q('[data-a=measurement-archive]'),count=q('[data-hm-count]'),reload=q('[data-hm-reload]'),locate=q('[data-hm-locate]');
  const inputs=keys.map(key=>form.querySelector('[name="'+key+'"]'));
  const originalLabel=q('[data-hm-original-check]'),originalCheck=q('[data-hm-original]');
  const mode=q('[data-hm-mode]'),correction=q('[data-hm-correction]'),target=q('[data-hm-target]'),
    targetSummary=q('[data-hm-target-summary]'),proof=q('[data-hm-proof]'),reason=form.elements.correction_reason,
    correctCheck=q('[data-hm-correct-confirm]'),discard=q('[data-hm-discard]');
  const selectedTarget=()=>cachedRows.find(row=>String(row.id)===target.value);
  function fillTargets(selection=target.value){
   const status=local()?.status;
   const all=['pending','unknown','reenter'].includes(status);
   const candidates=cachedRows.filter(row=>!row.superseded_by||all||String(row.id)===String(selection));
   let options='<option value="">请选择原记录</option>'+candidates.map(row=>'<option value="'+row.id+'"'+
    (row.superseded_by&&!all?' disabled':'')+'>#'+row.id+' · '+esc(row.value)+' mg/m³ · '+esc(dateLabel(row.sampled_from))+
    (row.superseded_by?' · 已更正':'')+'</option>').join('');
   if(selection&&!candidates.some(row=>String(row.id)===String(selection)))
    options+='<option value="'+esc(selection)+'" disabled>原记录 #'+esc(selection)+' · 暂无法核对</option>';
   target.innerHTML=options;target.value=String(selection||'');
  }
  const capture=()=>({
   ...Object.fromEntries(inputs.map(el=>[el.name,el.value])),
   ...(mode.value==='correct'?{correction_of:Number(target.value)||null,correction_reason:reason.value}:{})
  });
  const recovery=q('[data-hm-recovery]'),recoveryText=q('[data-hm-recovery-text]'),
    check=q('[data-hm-check]'),reenter=q('[data-hm-reenter]');
  const summaryBox=q('[data-hm-summary]'),rulesBox=q('[data-hm-rules]');
  const filter=q('[data-hm-filters]'),filterId=q('[data-hm-filter-id]'),filterDate=q('[data-hm-filter-date]'),
    clear=q('[data-hm-clear]'),returnFilters=q('[data-hm-return-filters]'),results=q('[data-hm-results]'),empty=q('[data-hm-empty]');
  if(filter){filterId.value=draft.filterId||'';filterDate.value=draft.filterDate||'';}
  const filterRole=()=>{
   const u=receiptContext();
   return standalone&&id===3&&['','焊接车间'].includes(scope)&&!u?.enterprise&&!u?.department&&
    ['admin','viewer'].includes(u?.role)&&u.actor===u.role?u.role:null;
  };
  function restoreFilters(){
   const previous=reloadFilter;reloadFilter=null;
   const role=filterRole();
   if(!previous||!filter||!verified||!role||previous.role!==role||previous.scope!==scope||
      (role==='admin'?(!validSource(dataIdentity)||previous.identity!==dataIdentity):previous.identity!==null))return;
    const query=cleanFilterId(previous.query),day=cleanFilterDate(previous.date);
    if(query===null||day===null)return;
    // Viewers do not receive the administrator's source identity. Only retain
    // their safe queries that the newly authorized snapshot itself can support.
    if(role==='viewer'&&((query&&!cachedRows.some(r=>matches(r,query,'')))||
      (day&&!cachedRows.some(r=>matches(r,'',day)))))return;
    draft.filterId=filterId.value=query;draft.filterDate=filterDate.value=day;
  }
  function rememberFilterReload(){
   try{
    const role=filterRole(),route=window.history.state?.[courseReloadName];
    if(!live()||!verified||!filter||!role||route?.route!=='measurements'||route.role!==role||route.scope!==scope){
     filterReloadState(null);return;
    }
    const query=cleanFilterId(filterId.value),day=cleanFilterDate(filterDate.value);
    if(query===null||day===null||(!query&&!day)||role==='admin'&&!validSource(dataIdentity)){
     filterReloadState(null);return;
    }
    filterReloadState({role,scope,query,date:day,identity:role==='admin'?dataIdentity:null});
   }catch{/* No persistence in this browser; ordinary in-memory filtering remains usable. */}
  }
  function paintFiltered(){
   if(!standalone||!live()||!verified)return;
   const filtered=cachedRows.filter(row=>matches(row,filterId.value,filterDate.value));
   const opened=new Set([...list.querySelectorAll('[data-hm-reason][open]')].map(el=>el.dataset.hmReason));
   const latest=latestRows(cachedRows), latestId=latest.length===1?latest[0].id:null;
   filterDate.dataset.hmDateEmpty=String(!filterDate.value);
   list.innerHTML=filtered.map(row=>ledgerRow(row,cachedRows,latestId)).join('');
   list.querySelectorAll('[data-hm-reason]').forEach(el=>{el.open=opened.has(el.dataset.hmReason);});
   table.hidden=list.hidden=!filtered.length;
   empty.hidden=!cachedRows.length||filtered.length>0;
   clear.disabled=!filterId.value&&!filterDate.value;
   returnFilters.hidden=!draft.returnFilters;
   results.textContent='显示 '+filtered.length+' / '+cachedRows.length+' 条';
   rememberFilterReload();syncRowActions();
  }
  function rememberFilters(){
   draft.filterId=filterId.value;draft.filterDate=filterDate.value;
   paintFiltered();
  }
  function changeFilters(){
   if(!live()||!verified)return;
   // Editing filters deliberately starts a new query, not a continuation of the jump.
   draft.returnFilters=null;rememberFilters();
  }
  filterId?.addEventListener('input',changeFilters);
  filterDate?.addEventListener('input',changeFilters);
  clear?.addEventListener('click',()=>{
   if(!live()||!verified)return;
   filterId.value=filterDate.value='';changeFilters();filterId.focus();
  });
  returnFilters?.addEventListener('click',()=>{
   if(!live()||!verified||!draft.returnFilters)return;
   const previous=draft.returnFilters;draft.returnFilters=null;
   filterId.value=previous.id;filterDate.value=previous.date;rememberFilters();
   const selector=previous.link?'[data-hm-link="'+previous.link+'"]':null;
   const caller=previous.row?list.querySelector('[data-hm-record="'+previous.row+'"]'):
    previous.summary?summaryBox:null;
   const focus=previous.receipt&&!locate.hidden?locate:selector&&caller?.querySelector(selector)||filterId;
   focus.focus({preventScroll:true});focus.scrollIntoView({block:'nearest'});
  });
  function focusRecord(recordId,from=document.activeElement){
   if(!standalone||!live()||!verified||!cachedRows.some(r=>r.id===recordId))return false;
   let targetRow=list.querySelector('[data-hm-record="'+recordId+'"]');
   if(!targetRow){
    // The first jump captures the original exact filter (never persisted).
    // Following more links keeps that origin, rather than overwriting it.
    if(!draft.returnFilters){
     draft.returnFilters={id:filterId.value,date:filterDate.value,
      row:Number(from?.closest('[data-hm-record]')?.dataset.hmRecord)||null,
      link:Number(from?.dataset.hmLink)||null,summary:summaryBox.contains(from),receipt:from===locate};
    }
    filterId.value='#'+recordId;filterDate.value='';rememberFilters();
    targetRow=list.querySelector('[data-hm-record="'+recordId+'"]');
   }
   if(!targetRow)return false;
   targetRow.setAttribute('tabindex','-1');
   targetRow.focus({preventScroll:true});targetRow.scrollIntoView({block:'nearest'});
   return true;
  }
  root.addEventListener('click',ev=>{
   const button=ev.target.closest('[data-hm-link]');
   if(!button||button.disabled||!live()||loading||!verified)return;
   ev.preventDefault();focusRecord(Number(button.dataset.hmLink),button);
  });
  const hasDraftInput=()=>mode.value!=='append'||inputs.some(el=>el.value!==''||el.validity.badInput);
  // The native prompt is the only dependable warning for browser-level Reload
  // or Close. Keep it installed only while this writable view has live input.
  let unloadWarning=false;
  const warnUnload=event=>{if(live()&&canWrite()&&hasDraftInput()){event.preventDefault();event.returnValue=true;}};
  function syncUnloadWarning(){
   const needed=live()&&canWrite()&&!details.hidden&&hasDraftInput();
   if(needed===unloadWarning)return;
   unloadWarning=needed;
   if(needed)window.addEventListener('beforeunload',warnUnload);
   else window.removeEventListener('beforeunload',warnUnload);
  }
  loadSignal.signal.addEventListener('abort',()=>window.removeEventListener('beforeunload',warnUnload),{once:true});
  function syncRowActions(){
   const op=local();
   const ready=eligible()&&receiptReady&&!loading&&!checking&&!preparing&&!op?.blocked&&!op?.cleanupFailed;
   const blocked=['pending','unknown','restored','reenter'].includes(op?.status);
   root.querySelectorAll('[data-hm-correct]').forEach(button=>{
    button.hidden=!ready||blocked;
    button.disabled=hasDraftInput();button.title=button.disabled?'请先完成或清空当前录入':'';
   });
  }
  // Do not re-create a partially typed datetime, or a focused concentration field,
  // when an asynchronous topbar reread resolves during keyboard entry.
  view.holdRefresh=()=>live()&&verified&&canWrite()&&!details.hidden&&
    !['pending','unknown'].includes(local()?.status)&&
    (hasDraftInput()||form.contains(document.activeElement));
  const savedHistoryRow=()=>{
   const op=local();
   const saved=locatedId(op);
   if(loading||!verified||!eligible()||!receiptReady||!saved||hasDraftInput())return null;
   const selector='[data-hm-record="'+saved+'"]';
   return list.querySelector(selector)||(!more.hidden?more.querySelector(selector):null);
  };
  const savedLedgerRecord=()=>{
   const op=local();
   const saved=locatedId(op);
   return standalone&&!loading&&verified&&eligible()&&receiptReady&&saved&&!hasDraftInput()?
    cachedRows.find(row=>row.id===saved):null;
  };
  function setValues(values,kind=values.correction_of?'correct':'append'){
   mode.value=kind;draft.mode=kind;
   inputs.forEach(el=>{el.value=values[el.name]||'';});
   fillTargets(values.correction_of||'');reason.value=values.correction_reason||'';
  }
  function captureDraft(){
   draft.mode=mode.value;draft.values=capture();
   if(local()?.status==='invalid')operation=null;
   locate.hidden=true;setStatus('');sync();
  }
  const setStatus=value=>{if(writeStatus.textContent!==value)writeStatus.textContent=value;};
  setValues(draft.values,draft.mode??(draft.values.correction_of?'correct':'append'));details.open=draft.open;
  function enteredInput(kind){
   return (kind==='append'?inputs:inputs.slice(2)).some(el=>el.value!==''||el.validity.badInput)||
    kind==='correct'&&(reason.value!==''||correctCheck.checked||originalCheck.checked);
  }
  let leaveBox=null;
  function confirmSwitch(message,prior,apply){
   if(leaveBox)return;
   const box=document.createElement('dialog');
   box.className='flow-dialog';box.setAttribute('aria-label','放弃未保存的输入？');
   box.innerHTML='<form class="flow" method="dialog"><h2>放弃未保存的输入？</h2><p></p><footer><button class="btn" type="submit" value="keep" autofocus>保留并继续填写</button><button class="btn" type="submit" value="discard">放弃并切换</button></footer></form>';
   box.querySelector('p').textContent=message;
   root.append(box);leaveBox=box;
   let done=false;
   const finish=discard=>{
    if(done)return;done=true;
    const owns=live()&&eligible()&&receiptReady;
    loadSignal.signal.removeEventListener('abort',abandon);
    box.close();box.remove();leaveBox=null;
    if(owns&&discard&&!preparing&&!checking&&!prior.disabled)apply();
    if(owns&&prior.isConnected)prior.focus({preventScroll:true});
   };
   const abandon=()=>finish(false);
   loadSignal.signal.addEventListener('abort',abandon,{once:true});
   box.querySelector('form').onsubmit=e=>{e.preventDefault();finish(e.submitter?.value==='discard');};
   box.oncancel=e=>{e.preventDefault();finish(false);};
   box.onkeydown=e=>{
    if(e.key==='Escape'&&!e.isComposing&&e.keyCode!==229){e.preventDefault();if(!e.repeat)finish(false);}
   };
   box.showModal();
  }
  mode.addEventListener('change',()=>{
   if(!eligible()||!receiptReady||mode.disabled)return;
   const kind=mode.value,previous=draft.mode||'append';
   if(kind===previous)return;
   mode.value=previous; // Restore the committed choice without replacing partially typed dates.
   const apply=()=>{
    correctCheck.checked=originalCheck.checked=false;setValues({},kind);captureDraft();
   };
   if(enteredInput(previous))confirmSwitch('切换办理方式会清空当前尚未保存的录入。保留后仍可完成本次录入。',mode,apply);
   else apply();
  });
  target.addEventListener('change',()=>{
   if(!eligible()||!receiptReady||target.disabled||mode.value!=='correct')return;
   const next=target.value,previous=String(draft.values.correction_of||'');
   if(next===previous)return;
   target.value=previous;
   const apply=()=>{
    if(next&&!Array.from(target.options).some(option=>option.value===next&&!option.disabled))return;
    target.value=next;
    const row=selectedTarget();
    inputs[0].value=row?.sampled_from||'';inputs[1].value=row?.sampled_to||'';
    inputs[2].value=reason.value='';correctCheck.checked=originalCheck.checked=false;captureDraft();
   };
   if(enteredInput('correct'))confirmSwitch('切换原检测记录会清空本次未保存的浓度、原因及核对结果。保留后仍可完成原记录更正。',target,apply);
   else apply();
  });
  root.addEventListener('click',ev=>{
   const b=ev.target.closest('[data-hm-correct]');
   if(!b||b.hidden||b.disabled||!eligible()||!receiptReady||loading||checking||preparing||hasDraftInput())return;
   const row=cachedRows.find(r=>r.id===Number(b.dataset.hmCorrect)&&!r.superseded_by);
   if(!row)return;
   ev.preventDefault();
   setValues({correction_of:row.id,sampled_from:row.sampled_from,sampled_to:row.sampled_to},'correct');
   correctCheck.checked=originalCheck.checked=false;
   draft.open=true;details.open=true;captureDraft();inputs[2].focus();
  });
  details.addEventListener('toggle',()=>{if(live()&&!details.hidden){draft.open=details.open;syncAdd();}});
  function syncAdd(){
   if(!add)return;
   add.hidden=details.hidden;add.setAttribute('aria-expanded',String(details.open));
   add.textContent=mode.value==='correct'?(details.open?'收起更正':'继续更正'):(details.open?'收起录入':'新增模拟记录');
  }
  discard.addEventListener('click',()=>{
   if(!eligible()||discard.hidden||discard.disabled)return;
   const op=local();
   const reentering=op?.status==='reenter';
   if(reentering)op.status='restored';
   else if(op?.status==='invalid')operation=null;
   draft.values={};setValues(draft.values);draft.open=false;details.open=false;
   correctCheck.checked=originalCheck.checked=false;setStatus('');sync();add?.focus();
  });
  add?.addEventListener('click',()=>{if(live()&&!details.hidden){details.open=!details.open;if(details.open)(mode.value==='correct'?target:inputs[0]).focus();}});
  // An unsubmitted reading belongs to this visit only; never restore it on another record.
  view.confirmLeave=()=>{
   if(!live()||!verified||!canWrite())return null;
   // Preflight belongs to the explicit save click; do not allow a competing
   // discard-navigation to race a later POST.
   if(preparing){gateMessage='正在核对保存环境，请稍候。';sync();return Promise.resolve(false);}
   if(details.hidden||['pending','unknown'].includes(local()?.status)||!hasDraftInput())return null;
   if(leaveBox)return Promise.resolve(false);
   const prior=document.activeElement,box=document.createElement('dialog');
   box.className='flow-dialog';box.setAttribute('aria-label','放弃本次检测录入？');
   box.innerHTML='<form class="flow" method="dialog"><h2>放弃本次检测录入？</h2><p>本次检测录入尚未保存，离开后需要重新填写。</p><footer><button class="btn" type="submit" value="keep" autofocus>继续填写</button><button class="btn" type="submit" value="discard">放弃并离开</button></footer></form>';
   root.append(box);leaveBox=box;
   return new Promise(resolve=>{
    let done=false;
    const finish=discard=>{
     if(done)return;done=true;
     const owns=!loadSignal.signal.aborted&&live()&&canWrite();
     loadSignal.signal.removeEventListener('abort',abandon);
     box.close();box.remove();leaveBox=null;
     if(owns&&discard){draft.values={};draft.open=false;setValues(draft.values);
      const op=local();if(op?.status==='reenter')op.status='restored';
     }
     else if(owns&&prior?.isConnected)prior.focus({preventScroll:true});
     resolve(owns&&discard);
    };
    const abandon=()=>finish(false);
    loadSignal.signal.addEventListener('abort',abandon,{once:true});
    box.querySelector('form').onsubmit=e=>{e.preventDefault();finish(e.submitter?.value==='discard');};
    box.oncancel=e=>{e.preventDefault();finish(false);};
    box.onkeydown=e=>{
     if(e.key==='Escape'&&!e.isComposing&&e.keyCode!==229){e.preventDefault();if(!e.repeat)finish(false);}
    };
    box.showModal();
   });
  };
  function sync(){
   if(!live())return;
   locate.hidden=true;
   const authorized=eligible(),op=authorized&&receiptReady?local():null,
    retry=op?.status==='unknown',busy=op?.status==='pending',
    restored=op?.status==='restored',refill=op?.status==='reenter';
   const writable=authorized&&receiptReady&&!op?.cleanupFailed&&!op?.blocked;
   details.hidden=!writable||restored;
   syncAdd();
   const summary=details.querySelector('summary');
   if(archive)archive.hidden=!verified;
   if(!details.hidden&&(busy||retry)&&op.payload){
    draft.values=op.values;setValues(op.payload);details.open=true;
   }
   const correcting=mode.value==='correct', chosen=selectedTarget(), locked=Boolean(busy||retry||preparing||checking);
   const targetUsable=!!chosen&&(!chosen.superseded_by||refill||busy||retry);
   mode.disabled=locked||refill;target.disabled=locked||!correcting;
   correction.hidden=proof.hidden=!correcting;
   target.required=correcting;reason.required=correcting;
   reason.readOnly=locked||!targetUsable;
   correctCheck.disabled=locked||!targetUsable||!writable;
   if(!correcting)correctCheck.checked=false;
   targetSummary.textContent=!chosen?(target.value?'当前无法核对原记录；请重新读取。':'请选择需要更正浓度的原记录。'):
    '#'+chosen.id+' · 更正前浓度 '+chosen.value+' mg/m³ · '+dateLabel(chosen.sampled_from)+' 至 '+dateLabel(chosen.sampled_to)+
    (chosen.superseded_by?' · 原记录已被更正，仅可原提交核对，不得再次更正该记录。':' · 仅新建更正记录，不覆盖原件。');
   inputs.forEach((field,index)=>{
    field.readOnly=locked||!mode.value||(correcting&&(index<2||!targetUsable));
    if(index<2)field.closest('label').hidden=correcting;
   });
   discard.hidden=!writable||busy||retry||restored||!hasDraftInput();
   discard.disabled=locked;
   discard.textContent=refill?'暂停重填（保留原标识）':'取消录入';
   const correctionReady=correcting&&targetUsable&&correctCheck.checked;
   summary.textContent=correcting?'更正浓度（保留原件）':'新增模拟记录';
   originalLabel.hidden=!refill;
   originalCheck.disabled=!refill||!writable||preparing||checking;
   if(!refill)originalCheck.checked=false;
   submit.disabled=Boolean(!writable||loading||busy||preparing||checking||restored||(!retry&&(!mode.value||correcting&&!correctionReady))||(refill&&!originalCheck.checked));
   submit.textContent=busy?'正在保存…':preparing?'正在核对提交环境…':retry?'用原内容重试保存':refill?'确认原内容并重试':correcting?'保存更正记录':'保存模拟记录';
   syncRowActions();syncUnloadWarning();
   form.setAttribute('aria-busy',String(Boolean(busy||preparing)));
   const pending=retry||restored||refill;
   const hint=canWrite()&&verified?(!authorized?'当前无法确认课程管理员回执权限；未启用新增。':op?.cleanupFailed?'已收到回执或拒绝结果，但无法安全清理本标签页标识；暂不接受新提交，请重新核对。':gateMessage||receiptMessage):'';
   recovery.hidden=!hint&&!pending&&!checking;
   recoveryText.textContent=hint||(pending?'本标签页有未核对提交；只核对回执，不会自动写入。':'');
   check.hidden=!authorized||(!pending&&receiptReady&&!op?.cleanupFailed);
   check.disabled=checking||preparing||busy;
   check.textContent=checking?'正在核对…':receiptReady?'核对本次回执':'重新核对环境';
   reenter.hidden=!restored||!op.missing;
   reenter.disabled=checking;
   if(!authorized||!receiptReady){setStatus('');return;}
   if(!op){return;}
   if(busy)setStatus('正在保存本次模拟记录…');
   else if(retry)setStatus(op.message||'尚未确认是否保存。请用原内容重试，避免重复登记。');
   else if(op.status==='saved'){
    if(draft.values===op.values){
     const focused=form.contains(document.activeElement);
     if(standalone&&(focused||document.activeElement===document.body))pendingReceiptFocus=op.record.id;
     draft.values={};setValues(draft.values);correctCheck.checked=originalCheck.checked=false;
     if(op.record.correction_of){draft.open=false;details.open=false;if(focused)(add||summary)?.focus();}
     sync();return;
    }
    if(hasDraftInput())setStatus('');
    else if(standalone&&!verified)setStatus('已收到保存回执。请重新读取检测记录核对。');
    else{
     const prefix=(op.replayed?'已核对原保存：':op.record.correction_of?'已保存更正记录 ':'已保存模拟记录 ' )+'#'+op.record.id+
      (op.record.correction_of?'（原记录 #'+op.record.correction_of+' 保留）':'');
     // The receipt shows the stored value, independent of current table filters.
     setStatus(standalone?prefix+' · '+op.record.value+' mg/m³ · '+dateLabel(op.record.sampled_from)+' 至 '+dateLabel(op.record.sampled_to)+'。':prefix+'。');
    }
    locate.hidden=!(savedHistoryRow()||savedLedgerRecord());
   }else if(op.status==='recovered'){
    if(!hasDraftInput())setStatus('已核对原提交，保存记录 #'+op.receiptId+'。');
    locate.hidden=!(savedHistoryRow()||savedLedgerRecord());
   }else if(restored||refill){if(!hasDraftInput())setStatus('');}
   else setStatus(op.message);
   // An explicit save that has completed readback gets a concrete, reachable
   // action. Do not alter the filter or steal focus when the user has moved on.
   if(!locate.hidden){
    const id=locatedId(op);
    locate.textContent='定位本次记录 #'+id;
    if(pendingReceiptFocus===id){
     pendingReceiptFocus=null;
     const focused=document.activeElement;
     if(focused===document.body||focused===add||focused===summary||form.contains(focused)){
      locate.focus({preventScroll:true});
      locate.closest('.hm-receipt').scrollIntoView({block:'nearest'});
     }
    }
   }
  }
  async function establish(){
   if(!eligible()||checking)return;
   checking=true;receiptReady=false;gateMessage='正在核对本标签页的保存环境…';sync();
   let lookup=false;
   try{
    const source=await sourceIdentity();
    if(!eligible())return;
    const m=readMarker();
    if(m&&m.identity!==source){
     gateMessage='此标签页有其他系统副本的待核对提交，不能在当前副本新增。请返回原副本核对。';return;
    }
    const op=local();
    if(op&&op.identity!==source){operation=null;}
    if(m){
     if(!local()||local().key!==m.key||['saved','invalid','recovered'].includes(local().status)){
      operation={id,key:m.key,identity:source,kind:m.kind,status:'restored',missing:false};
      draft.values={};draft.open=false;setValues(draft.values);details.open=false;
     }
     lookup=local()?.status==='restored';
    }else if(['pending','unknown','restored','reenter'].includes(local()?.status)){
     gateMessage='原提交标识无法核对，当前不能安全重试或另行登记。';return;
    }
    if(!m&&['saved','invalid','recovered'].includes(local()?.status))local().cleanupFailed=false;
    identity=source;receiptReady=true;gateMessage='';
    // A lookup may be automatic, but a POST is never issued by mounting.
   }catch(e){
    if(live())gateMessage='无法核对本标签页的保存环境或存储，暂不接受新增。请勿另行重复登记。';
   }finally{
    checking=false;if(live())sync();
    if(lookup&&receiptReady&&eligible())void lookupReceipt();
   }
  }
  async function lookupReceipt(){
   const op=local();
   if(!eligible()||!receiptReady||checking||preparing||!op||op.status==='pending'||!validKey(op.key))return;
   checking=true;receiptMessage='正在核对原提交…';sync();
   try{
    const source=await sourceIdentity();
    if(!eligible()||operation!==op)return;
    if(source!==identity||!sameMarker(readMarker(),op)){receiptReady=false;gateMessage='当前副本或本标签页标识已变，不能核对或继续提交。';throw Error('source or marker changed');}
    const result=await request(path+'/receipt','GET',undefined,op.key,op.identity,{signal:loadSignal.signal});
    if(!eligible()||operation!==op)return;
    if(result?.hazard_id!==id||typeof result.found!=='boolean'||(result.found?!validId(result.id):Object.hasOwn(result,'id')))throw Error('receipt response');
    if(result.found){
     op.cleanupFailed=!clearMarker(op);
     op.status='recovered';op.receiptId=result.id;op.missing=false;receiptMessage='';
     draft.values={};draft.open=false;setValues(draft.values);details.open=false;
     view.afterSave();
    }else{
     op.missing=true;
     receiptMessage='本次未找到回执。不能据此确认此前请求未保存。请只用完全相同的原内容和原标识手动重试，或稍后再核对。';
    }
   }catch(e){
    if(!live())return;
    if(e.status===401&&!e.sessionChanged){onExpired(true);return;}
    if(e.status===403||e.status===409){receiptReady=false;gateMessage='当前账号、点位或数据库副本不能核对回执，暂不接受新增。';}
    receiptMessage='本次核对未完成；原标识仍保留。请勿另行重复登记。';
   }finally{checking=false;if(live())sync();}
  }
  check.addEventListener('click',()=>{
   if(!eligible()||checking)return;
   receiptReady?void lookupReceipt():void establish();
  });
  reenter.addEventListener('click',()=>{
   if(!eligible()||!receiptReady||checking)return;
   const op=local();
   if(op?.status!=='restored'||!op.missing)return;
   op.status='reenter';draft.values={};setValues(draft.values,op.kind);draft.open=true;details.open=true;
   correctCheck.checked=originalCheck.checked=false;
   receiptMessage='原办理方式已锁定（'+(op.kind==='correct'?'更正':'新增')+'）。请对照原提交填写完全相同内容；更正须核对原编号、浓度数值及原因。无法核实任何一项时请只核对回执，不要另填。';
   sync();(op.kind==='correct'?target:inputs[0]).focus();
  });
  async function prepare(op){
   if(!eligible()||!receiptReady||preparing||checking)return;
   preparing=true;sync();
   try{
    const source=await sourceIdentity();
    if(!eligible())return;
    if(source!==identity||op.identity&&op.identity!==source)throw Error('source changed');
    op.identity=source;
    const prior=readMarker();
    if(prior&&!sameMarker(prior,op)||!prior&&op.recoveredRetry)throw Error('different or missing marker');
    if(!prior){
     sessionStorage.setItem(markerName,JSON.stringify({key:op.key,identity:source,hazardId:id,kind:op.kind}));
     // If storage readback then fails, keep the original in-memory content;
     // the marker may exist and the next verified attempt must use this key.
     op.status='unknown';operation=op;
    }
    if(!sameMarker(readMarker(),op))throw Error('marker not stored');
    if(!eligible())return;
    if(!prior&&!op.recoveredRetry)op.status='new';
    gateMessage='';operation=op;preparing=false;
    void save(op,path);
   }catch{
    if(live()){
     receiptReady=false;gateMessage='无法安全保留或核对提交标识。本次尚未发送；请保留原内容并核对原副本。';
    }
   }finally{preparing=false;if(live())sync();}
  }
  async function load(){
   if(!live()||loading)return;
   loading=true;reload.hidden=true;sync();
   readStatus.textContent='正在读取检测记录…';list.setAttribute('aria-busy','true');
   try{
    const preflight=initialRead,saved=preflight?local():null;
    initialRead=null;
    // The shortcut may have read before the save while this drawer was not mounted.
    const stalePreflight=preflight?.hazard_id===id&&preflight.binding==='verified'&&preflight.point_key===point&&
      saved?.status==='saved'&&Array.isArray(preflight.records)&&!preflight.records.some(r=>r?.id===saved.record.id);
    const data=preflight&&!stalePreflight?preflight:await request(path,'GET',undefined,undefined,undefined,{signal:loadSignal.signal});
    if(!live()||readAfterSave)return;
    if(data.hazard_id!==id||!['verified','unverified'].includes(data.binding)||!Array.isArray(data.records)||
       (data.binding==='verified'?id!==3||data.point_key!==point:data.point_key!==null)||
       !data.records.every(r=>validRow(r,id)))throw Error('invalid measurement response');
    verified=data.binding==='verified';
    dataIdentity=verified&&validSource(data.source_identity)?data.source_identity:'';
    if(identity!==dataIdentity)receiptReady=false;
    const rows=standalone&&!verified?[]:data.records;
    cachedRows=rows;restoreFilters();fillTargets();
    terms.hidden=!verified&&!rows.length;
    terms.textContent=(verified?(standalone?'':'W–01 关联点位。'):'以下为历史留存；当前已无有效工位绑定。')+
      '场所定点采样 · 定时平均 · 北京时间。仅模拟数据，不代表个人暴露，不作达标判断。';
    readStatus.textContent=rows.length?(standalone?'':'仅比较有效记录的最近可比前一期；更正保留原值。'):
      verified?'暂无检测记录。':'该档案未关联已核验的模拟检测点位。';
    rulesBox.hidden=!rows.length;
    if(standalone){
     filter.hidden=!verified||!rows.length;
     if(rows.length)filterId.placeholder='例如 #'+rows[0].id;
     if(verified){
      if(!rows.length){
       readStatus.innerHTML='<strong>W–01 暂无检测记录</strong>'+
        (eligible()?'可在上方点击「新增模拟记录」登记首次采样。':'管理员登记采样结果后，这里将显示检测浓度。')+
        '若已在其他页面登记，请重新读取。';
       reload.hidden=false;
      }
      const opened=summaryBox.querySelector('[data-hm-reason][open]')?.dataset.hmReason;
      summaryBox.innerHTML=summaryMarkup(rows);summaryBox.hidden=!rows.length;rulesBox.hidden=!rows.length;
      const reasonEl=summaryBox.querySelector('[data-hm-reason]');
      if(reasonEl&&reasonEl.dataset.hmReason===opened)reasonEl.open=true;
      paintFiltered();
     }
     else {filterReloadState(null);list.replaceChildren();summaryBox.replaceChildren();summaryBox.hidden=rulesBox.hidden=true;table.hidden=list.hidden=empty.hidden=true;results.textContent='';}
    }else{
     list.innerHTML=rows.slice(0,3).map(row=>rowMarkup(row,rows)).join('');list.hidden=!rows.length;
     more.hidden=rows.length<=3;
     const history=rows.slice(3),related=history.filter(r=>r.correction_of||r.superseded_by).length;
     more.querySelector('summary').textContent='查看其余 '+history.length+' 条'+(related?' · '+related+' 条含更正留痕':'');
     more.querySelector('ul').innerHTML=rows.slice(3).map(row=>rowMarkup(row,rows)).join('');
    }
    if(count)count.textContent=verified?'共 '+rows.length+' 条'+(rows.some(r=>r.superseded_by)?' · '+rows.filter(r=>!r.superseded_by).length+' 条有效':''):'';
    if(eligible()&&!receiptReady&&!checking)void establish();
   }catch(e){
    if(!live())return;
    if(e.status===401&&!e.sessionChanged){onExpired();return;}
    verified=false;dataIdentity='';receiptReady=false;cachedRows=[];filterReloadState(null);terms.hidden=true;list.hidden=true;more.hidden=true;if(table)table.hidden=true;if(count)count.textContent='';
    if(filter){filter.hidden=empty.hidden=true;summaryBox.replaceChildren();summaryBox.hidden=rulesBox.hidden=true;results.textContent='';}
    rulesBox.hidden=true;list.replaceChildren();more.querySelector('ul').replaceChildren();
    if(e.status===403||e.status===404)readStatus.textContent='当前无法查看此档案的检测记录。';
    else if(e.status===503&&e.code==='database_invalid'){
     const historyError='检测更正关系与原记录或操作日志不一致。请保留原件，核对完好的备份。';
     readStatus.textContent=e.message===historyError?historyError:'检测数据库校验未通过。请保留原件，核对完好的备份。';
     reload.hidden=false;
    }else {readStatus.textContent='检测记录暂未读取。';reload.hidden=false;}
   }finally{
    loading=false;
    if(live()){
     if(readAfterSave){readAfterSave=false;void load();}
     else {list.removeAttribute('aria-busy');sync();}
    }
   }
  }
  view.sync=sync;
  view.load=load;
  view.afterSave=()=>{
   if(!live())return;
   receiptMessage='';
   // A reopened drawer may still be reading a snapshot from before this save.
   if(loading)readAfterSave=true;
   else void load();
  };
  reload.addEventListener('click',load);
  locate.addEventListener('click',()=>{
   if(!live()||locate.hidden)return;
   let row;
   if(standalone){
    const saved=savedLedgerRecord();
    if(!saved){locate.hidden=true;return;}
    if(!focusRecord(saved.id,locate))locate.hidden=true;
    return;
   }else{
    row=savedHistoryRow();
    if(row&&!list.querySelector('[data-hm-record="'+locatedId(local())+'"]'))more.open=true;
   }
   if(!row){locate.hidden=true;return;}
   row.setAttribute('tabindex','-1');row.focus({preventScroll:true});row.scrollIntoView({block:'nearest'});
  });
  form.addEventListener('input',event=>{
   if(live()&&verified&&canWrite()&&!['pending','unknown'].includes(local()?.status)){
    if(event.target===mode||event.target===target)return;
    if(event.target===originalCheck){sync();return;}
    originalCheck.checked=false;
    if(event.target!==correctCheck)correctCheck.checked=false;
    captureDraft();
   }
  });
  originalCheck.addEventListener('change',sync);correctCheck.addEventListener('change',sync);
  form.addEventListener('submit',event=>{
   event.preventDefault();
   if(!eligible()||!receiptReady||details.hidden||submit.disabled||preparing||checking||operation?.status==='pending')return;
   let op=local();
   if(op?.status==='restored')return;
   if(op?.status!=='unknown'){
    const [sampled_from,sampled_to,value]=inputs.map(el=>el.value.trim());
    const from=toMinute(sampled_from),to=toMinute(sampled_to),now=Math.floor(Date.now()/60000)+8*60;
    const bad=!Number.isFinite(from)?[0,'请填写有效的采样开始时间。']:
     !Number.isFinite(to)||to<=from?[1,'采样结束时间须晚于开始时间。']:
     to>now?[1,'采样结束时间不能晚于当前北京时间。']:
     !reading.test(value)?[2,'请输入 0 至 999999.999，最多三位小数。']:null;
    if(bad){setStatus(bad[1]);inputs[bad[0]].focus();return;}
    const corrected=mode.value==='correct', original=selectedTarget(), why=reason.value.trim();
    if(corrected){
     if(!original||original.superseded_by&&op?.status!=='reenter'||sampled_from!==original.sampled_from||sampled_to!==original.sampled_to){
      setStatus('原检测记录已变化或不能核对。请重新读取后选择原记录。');target.focus();return;
     }
     if(canonicalValue(value)===original.value){setStatus('更正后的浓度应不同于原值。');inputs[2].focus();return;}
     if(!why||why.length>200){setStatus('请填写更正原因（最多 200 字）。');reason.focus();return;}
     if(!correctCheck.checked)return;
    }
    if(mode.value!=='append'&&!corrected)return;
    let key;
    const recoveredRetry=op?.status==='reenter';
    if(recoveredRetry&&(!originalCheck.checked||(corrected?'correct':'append')!==op.kind))return;
    try{key=recoveredRetry?op.key:getKey();}catch{/* No request can be sent without a secure retry key. */}
    if(!key){setStatus('暂无法生成安全的保存标识，未提交。');return;}
    const values={sampled_from,sampled_to,value,...(corrected?{correction_of:original.id,correction_reason:why}:{})};
    draft.values=values;draft.mode=mode.value;draft.open=true;
    op={id,key,identity,kind:corrected?'correct':'append',values,recoveredRetry,payload:{point_key:point,method,unit,source,...values}};
   }else op.recoveredRetry=true;
   void prepare(op);
  });
  sync();void load();
 }
 async function save(op,path){
  const hadUnknown=op.status==='unknown'||op.recoveredRetry===true;
  op.status='pending';op.message='';op.recheck=false;active?.sync?.();
  try{
   const result=await request(path,'POST',op.payload,op.key,op.identity);
   if(operation!==op)return;
   if(!validId(result.id)||result.record?.id!==result.id||!validRow(result.record,op.id)||typeof result.replayed!=='boolean'||
      result.record.sampled_from!==op.payload.sampled_from||result.record.sampled_to!==op.payload.sampled_to||
      result.record.value!==canonicalValue(op.payload.value)||
      (result.record.correction_of??null)!==(op.payload.correction_of??null)||
      (result.record.correction_reason??null)!==(op.payload.correction_reason??null))
    throw Error('invalid measurement receipt');
   op.status='saved';op.record=result.record;op.replayed=result.replayed;
  }catch(e){
   if(operation!==op)return;
   if(e.status===401){
    op.status='unknown';
    if(!e.sessionChanged&&active?.id===op.id)active.expire?.();
   }else if(e.status===403||e.status===404||e.status===409){
    op.blocked=e.status===403;
    op.recheck=true;
    // Permission and request checks can fail before the server sees the old key.
    // This reply alone cannot decide an earlier uncertain transaction.
    const uncertain=hadUnknown||e.code==='idempotency_conflict'||e.code==='measurement_source_changed';
    op.status=uncertain?'unknown':'invalid';
    op.message=uncertain?'仍未确认原记录是否保存。请在原数据库副本核对现有记录，不要重复登记。':
     op.payload.correction_of?'未保存更正。原记录可能已变化，请重新读取后核对原编号。':
     '当前不能新增此档案的检测记录，将重新核对权限和绑定。';
   }else if(e.status===400||e.status===422){
    op.status=hadUnknown?'unknown':'invalid';
    op.message=hadUnknown?'本次重试未获确认，原记录仍需核对。请勿另行登记。':
     op.payload.correction_of?'未保存。请核对原记录、更正浓度及原因后重试。':'未保存。请核对采样时段与浓度后重试。';
   }else op.status='unknown';
  }
  if(operation!==op)return;
  if(['saved','invalid'].includes(op.status))op.cleanupFailed=!clearMarker(op);
  active?.sync?.();
  if(active?.id===op.id){
   if(op.status==='saved')active.afterSave();
   else if(op.recheck)void active.load();
  }
 }
 return {mount,detach,reset,confirmLeave:()=>active?.confirmLeave?.(),holdRefresh:()=>active?.holdRefresh?.()===true};
}
