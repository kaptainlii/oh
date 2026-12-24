/* A three-step roster operation. CSV is kept only for the open import. */
const EMPTY_TEMPLATE='\ufeff工号,姓名,部门,岗位,状态\r\n';
function encodePositionCell(value){
 // Match the ledger CSV guard's compatibility normalization without changing the exported spelling.
 const formulaLike=/^[=+@-]/.test(value.normalize('NFKC').trimStart());
 const text=formulaLike||/^[\t\r\n]/.test(value)?"'"+value:value;
 return /[",\r\n]/.test(text)?'"'+text.replaceAll('"','""')+'"':text;
}
export function positionReferenceCsv(pairs){
 return '\ufeff部门,岗位\r\n'+pairs.map(pair=>pair.map(encodePositionCell).join(',')+'\r\n').join('');
}
function downloadCsv(csv,filename){
 const u=URL.createObjectURL(new Blob([csv],{type:'text/csv;charset=utf-8'}));
 const a=document.createElement('a');a.href=u;a.download=filename;a.click();setTimeout(()=>URL.revokeObjectURL(u),1000);
}
export function openRoster({dialog,request,afterCommit,sessionExpired,trigger,checkPositions=false,positions=new Map()}){
 const $=q=>dialog.querySelector(q);
 dialog.setAttribute('aria-labelledby','roster-title');
 dialog.innerHTML=`<div class="flow">
 <header><div><p class="caption">人员与现场 / 批量新增</p><h2 id="roster-title">导入员工名册</h2></div><button type="button" class="btn" data-r="exit">关闭</button></header>
 <ol class="flow-steps"><li>选择文件</li><li>核对名册</li><li>确认写入</li></ol>
 <section class="flow-file" aria-label="准备名册">
  <button type="button" class="text-action" data-r="template">下载空白模板</button>
  <details><summary>Excel / Numbers 填写说明</summary><p>保留首行表头，从第 2 行开始，一人一行，单元格内不要换行。工号列先设为文本再录入，如 0007，以免前导零丢失。状态填「在岗」或「离岗」，完成后导出为 UTF-8 CSV（英文逗号分隔）。</p></details>
  <details data-r="positions" hidden><summary>查看已登记的部门和岗位</summary><p class="caption">对照表取自打开窗口时的目录；预检以最新登记为准。</p><p>部门和岗位请按同一组填写。确有新岗位时，在员工档案单独建档并确认新增，或先登记相应的岗位危害。</p><dl></dl></details>
  <div><button type="button" class="btn" data-r="pick" aria-describedby="roster-selected roster-limits">选择 CSV 文件</button> <span class="caption" id="roster-selected">尚未选择文件</span></div>
  <input type="file" id="roster-csv" accept=".csv,text/csv" hidden><p class="caption" id="roster-limits">每批最多 100 人、32 KiB。只新增，不覆盖同工号档案。</p>
 </section>
 <p class="flow-feedback" role="status" tabindex="-1"></p><ul class="flow-problems" aria-label="待修正的问题" hidden></ul><div class="flow-results" hidden><table aria-label="预检名册"><thead><tr><th scope="col">文件行号</th><th scope="col">工号</th><th scope="col">姓名</th><th scope="col">部门</th><th scope="col">岗位</th><th scope="col">状态</th></tr></thead><tbody></tbody></table></div>
 <section class="flow-review" data-r="reconcile" hidden><h3 id="roster-reconcile-title">本次预检工号（不是写入回执）</h3><textarea rows="4" readonly aria-labelledby="roster-reconcile-title" spellcheck="false"></textarea></section>
 <section class="flow-review" data-r="confirm" hidden><h3 tabindex="-1"></h3><p>整批写入；有一条冲突，本批就不会写入任何记录。</p></section>
 <footer><button type="button" class="btn" data-r="back" hidden>返回核对</button><button type="button" class="btn primary" data-r="preview">预检名单</button><button type="button" class="btn primary" data-r="review" hidden>继续确认</button><button type="button" class="btn primary" data-r="commit" hidden>确认导入</button></footer></div>`;
 const guarded=checkPositions===true;
 const b=k=>$('[data-r="'+k+'"]'), input=$('#roster-csv'), note=$('.flow-feedback'), list=$('.flow-results'),
  confirm=b('confirm'), reconcile=b('reconcile'), problems=$('.flow-problems'), tbody=$('tbody'), selected=$('#roster-selected');
 let step='file', csv=null, data=null, generation=0;
 const live=()=>dialog.open && input.isConnected;
 const status=(msg,focus=false)=>{note.textContent=msg;if(focus)note.focus();};
 const render=()=>{
  const busy=['preview','saving'].includes(step);
  input.disabled=busy||step==='confirm'||step==='done'||step==='unknown';b('pick').disabled=input.disabled;
  b('exit').disabled=step==='saving';
  b('preview').hidden=step==='confirm'||step==='saving'||step==='done'||step==='unknown'||(step==='checked'&&data?.ok);
  b('preview').disabled=!csv||busy;
  b('review').hidden=!(step==='checked'&&data?.ok);
  b('commit').hidden=step!=='confirm'; b('back').hidden=step!=='confirm'; confirm.hidden=!['confirm','saving'].includes(step);
  reconcile.hidden=step!=='unknown';
  [...dialog.querySelectorAll('.flow-steps li')].forEach((el,index)=>{if(index===(step==='file'?0:step==='checked'||step==='preview'?1:2)){el.setAttribute('aria-current','step')}else el.removeAttribute('aria-current')});
  list.hidden=!data?.rows?.length||!['checked','confirm'].includes(step);
  problems.hidden=!data?.error_count||step!=='checked';
 };
 const resetResults=()=>{data=null;tbody.replaceChildren();problems.replaceChildren();};
 const clearSelection=()=>{csv=null;input.value='';selected.textContent='尚未选择文件';};
 const close=()=>{if(step==='saving')return;generation++;csv=null;resetResults();dialog.close();dialog.replaceChildren();if(trigger?.isConnected)trigger.focus();};
 dialog.oncancel=e=>{
  // Cancelling a replacement file bubbles from the input, not the dialog.
  if(e.target!==dialog)return;
  e.preventDefault();close();
 };
 input.onchange=async ()=>{
  const file=input.files?.[0];if(!file)return;
  // Hold the File snapshot, not an input selection: choosing the same path again must re-read it.
  const ticket=++generation;clearSelection();step='file';resetResults();render();
  if(!file.name.toLowerCase().endsWith('.csv')||file.size>32768||file.size===0)return status('请选择非空的 CSV，且不超过 32 KiB。',true);
  try{const contents=new TextDecoder('utf-8',{fatal:true,ignoreBOM:true}).decode(await file.arrayBuffer());if(!live()||ticket!==generation)return;csv=contents;selected.textContent='已选：'+file.name;status('接下来预检；文件内容尚未写入。');render();}
  catch{if(live()&&ticket===generation)status('无法读取文件，请另存为 UTF-8 CSV。',true);}
 };
 function add(parent,tag,content){const node=document.createElement(tag);node.textContent=content;parent.append(node);return node;}
 if(guarded){
  const details=b('positions'), list=details.querySelector('dl');
  const byName=(a,b)=>a.localeCompare(b,'zh-CN')||(a<b?-1:a>b?1:0);
  const pairs=[];
  for(const department of [...positions.keys()].sort(byName)){
   const jobs=[...positions.get(department)].sort(byName);
   if(!jobs.length)continue;
   add(list,'dt',department);
   const jobList=add(list,'dd',jobs.length===1?jobs[0]:'');
   for(const job of jobs){
    if(jobs.length>1)add(jobList,'div',job);
    pairs.push([department,job]);
   }
  }
  if(pairs.length){
   const download=add(details,'button','下载部门与岗位对照表');
   download.type='button';download.className='text-action';download.dataset.r='position-download';
   download.onclick=()=>{if(live())downloadCsv(positionReferenceCsv(pairs),'部门与岗位对照表.csv');};
  }else add(details,'p','当前没有已登记的部门和岗位。请先单独建档或登记岗位危害。');
  details.hidden=false;
 }
 b('exit').onclick=close;
 b('pick').onclick=()=>{if(live()&&!input.disabled)input.click();};
 b('template').onclick=()=>downloadCsv(EMPTY_TEMPLATE,'员工名册空白模板.csv');
 b('preview').onclick=async()=>{
  if(!csv||!live()||b('preview').disabled)return;const ticket=++generation;step='preview';resetResults();render();status(guarded?'正在核对字段、工号和岗位…':'正在核对字段和工号…');
  try{
   const v=await request('employees/import/preview','POST',guarded?{csv,check_positions:true}:{csv});if(!live()||ticket!==generation)return;
   if(typeof v.ok!=='boolean'||!Number.isInteger(v.total)||!Number.isInteger(v.error_count)||!Array.isArray(v.rows)||!Array.isArray(v.errors)||!/^[a-f0-9]{64}$/.test(v.digest||'')||
     (v.ok&&(!v.total||v.total!==v.rows.length||v.error_count!==0)))throw Error('未收到完整预检回执。');
   data=v;step='checked';
   data.rows.forEach(row=>{const tr=add(tbody,'tr','');[row.line,row.code,row.name,row.department,row.job,row.status==='active'?'在岗':'离岗'].forEach(value=>add(tr,'td',value??''));});
   data.errors.forEach(x=>add(problems,'li',(x.line?'第 '+x.line+' 行：':'')+x.message));
   const limited=data.error_count>data.errors.length?'（本次显示前 '+data.errors.length+' 项）':'';
   const where=data.errors.some(x=>x.line>0)?'第 1 行是表头，空白行也要计入行号。':'';
   const existingOnly=data.error_count>0&&data.error_count===data.errors.length&&
     data.errors.every(x=>x.message==='工号已存在，仅支持新增，不会覆盖原档案');
   const positionsOnly=guarded&&data.error_count>0&&data.error_count===data.errors.length&&
     data.errors.every(x=>Number.isInteger(x.line)&&x.line>1&&typeof x.message==='string'&&
       x.message.startsWith('未登记的部门和岗位组合：')&&x.message.endsWith('。请核对名称；新岗位可先单独建档或登记危害。'));
   const recover=existingOnly?'如果已有档案的工号确认有误并已更正，可直接重新预检当前文件；如果文件有误，修改保存后重新选择。':
     positionsOnly?'如果表中名称正确，先登记缺少的岗位，再直接重新预检当前文件；如果名称填错，修改保存后重新选择文件。':
     '修正并保存后，重新选择同一个文件。';
   status(data.ok?'已核对 '+data.total+' 人，尚未写入。请核对工号（含前导零）再继续。':'未写入：预检有 '+data.error_count+' 项问题'+limited+'。'+where+recover,true);
  }catch(e){if(!live()||ticket!==generation)return;if(e.status===401)return sessionExpired();step='file';status(e.message||'预检失败，请重试。',true)}
  render();
 };
 b('review').onclick=()=>{if(!data?.ok||step!=='checked')return;step='confirm';const title=confirm.querySelector('h3');title.textContent='确认新增 '+data.total+' 份员工档案？';render();title.focus();};
 b('back').onclick=()=>{step='checked';render();b('review').focus();};
 b('commit').onclick=async()=>{
  if(!live()||step!=='confirm'||!data?.ok||!csv)return;
  const {digest,total}=data;const ticket=++generation;step='saving';render();status('正在整批写入，请等待回执。',true);
  let ids;
  // Keep the receipt available while this explicit batch write is in flight.
  const win=dialog.ownerDocument?.defaultView;
  const protectCommit=event=>{
   if(!live()||step!=='saving'||ticket!==generation)return;
   event.preventDefault();event.returnValue=true;
  };
  win?.addEventListener('beforeunload',protectCommit);
  try{
   const v=await request('employees/import/commit','POST',guarded?{csv,digest,check_positions:true}:{csv,digest});if(!live()||ticket!==generation)return;
   if(v.ok!==true||v.inserted!==total||v.total!==total||!Array.isArray(v.ids)||v.ids.length!==total||new Set(v.ids).size!==total)throw Error('未收到完整写入回执。');
   ids=v.ids.slice();
  }catch(e){
   if(!live()||ticket!==generation)return;
   if(e.status===401)return sessionExpired();
   if(e.status===503&&e.code==='database_busy'){step='confirm';status('数据库正忙，本批未写入。已保留预检名单，可稍后手动确认导入。',true);}
   else if([400,403,409,422].includes(e.status)){step='file';resetResults();status('未导入：'+e.message+' 请重新预检。',true);}
   else{
    // Keep only the prechecked codes in this dialog as a lookup aid, not evidence of a write.
    reconcile.querySelector('textarea').value=data.rows.map(row=>row.code).join('\n');
    step='unknown';clearSelection();resetResults();
    status('写入结果未确认。请记下下方工号，关闭后刷新员工档案，逐一核对；不要直接重发。',true);
   }
   render();return;
  }finally{win?.removeEventListener('beforeunload',protectCommit);}
  // A verified receipt is final; local UI/readback setup cannot make it unknown.
  step='done';clearSelection();resetResults();render();
  const receipt='已新增 '+total+' 份员工档案。';
  status(receipt,true);
  try{afterCommit?.(total,ids);}
  catch{status(receipt+' 未安排列表刷新，请关闭后手动刷新。',true);}
 };
 status('先预检再提交；文件仅由本机系统处理。');render();dialog.showModal();b('pick').focus();
}
