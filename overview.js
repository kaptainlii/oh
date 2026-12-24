/* Counts and interactive visualizations are derived from the same authorized
   snapshot as the statistical report. No names or record bodies in chart DOM. */
(function(root){
  'use strict';
  const labels = {normal:'正常', review:'需复查', restriction:'岗位限制'};
  const palette = {normal:'#1975cc', review:'#ebaa32', restriction:'#ce6553'};
  function series(exams, today, months = 12) {
    const [y,m] = today.split('-').map(Number);
    const bins = new Map();
    for(let back=months-1; back>=0; back--){
      const key = new Date(Date.UTC(y,m-1-back,1)).toISOString().slice(0,7);
      bins.set(key,{key,total:0});
    }
    for(const exam of exams){
      const row=bins.get(exam.exam_date.slice(0,7));
      if(row&&exam.exam_date<=today)row.total++;
    }
    return [...bins.values()];
  }

  function chart(exams, today, months, departmentBasis){
    const rows=series(exams,today,months);
    const rangeStart=rows[0]&&rows[0].key+'-01';
    const asOfMonth=today.slice(0,7);
    const asOf=rows.some(row=>row.key===asOfMonth)
      ? '本月截至 '+Number(today.slice(5,7))+' 月 '+Number(today.slice(8,10))+' 日（北京时间）' : '';
    const step=Math.max(1,Math.ceil(Math.max(...rows.map(b=>b.total))/4));
    const max=step*4;
    const points=rows.map(({total},i)=>[i*600/(months-1), 160-total/max*160]);
    // Horizontal tangents keep the curve inside each pair of observed values.
    const path=points.map(([x,y],i)=>{
      if(!i)return 'M0 '+y;
      const [px,py]=points[i-1],w=(x-px)*.38;
      return ' C'+(px+w)+' '+py+', '+(x-w)+' '+y+', '+x+' '+y;
    }).join('');
    const ticks=Array.from({length:5},(_,i)=>'<div class="grid-rule" style="top:'+i*25+'%"><span>'+step*(4-i)+'</span></div>').join('');
    const targets=rows.map(({key,total},i)=>{
      const [x,y]=points[i];
      const month=Number(key.slice(5));
      const title=key.slice(0,4)+' 年 '+month+' 月';
      const note=key===asOfMonth&&asOf;
      return '<button type="button" data-a="overview" data-dimension="month" data-value="'+key+'" class="trend-hit" style="--x:'+x/6+'%;--y:'+y/1.6+'%" aria-label="查看'+title+'的 '+total+' 次检查'+(note?'，'+note:'')+'">'+
        '<span class="trend-dot"></span><span class="trend-tick">'+month+'月</span><span class="trend-tip" aria-hidden="true">'+title+
        '<b>'+total+' 次检查</b>'+(note?'<small>'+note+'</small>':'')+'</span></button>';
    }).join('');
    return '<section class="trend surface" aria-labelledby="trend-title"><div class="chart-head"><h2 id="trend-title">检查趋势</h2>'+
      '<label class="period"><select id="trend-period" aria-label="检查趋势时间范围">'+[6,12].map(n=>'<option value="'+n+'"'+(months===n?' selected':'')+'>近 '+n+' 个月</option>').join('')+'</select></label></div>'+
      '<div class="trend-note"><i></i>'+departmentBasis+'<span>按实检日期统计，共 '+rows.reduce((a,b)=>a+b.total,0)+' 次，每份检查记录计 1 次</span></div>'+
      (asOf&&rangeStart?'<p class="trend-asof"><time datetime="'+rangeStart+'">'+rangeStart+'</time> 至 <time datetime="'+today+'">'+today+'</time>（北京时间）</p>':'')+
      '<div class="trend-plot" data-period="'+months+'" style="--count:'+months+'">'+ticks+
      '<svg aria-hidden="true" viewBox="0 0 600 160" preserveAspectRatio="none"><defs><linearGradient id="trend-ink" x1="0" y1="0" x2="0" y2="1"><stop stop-color="#2683dc" stop-opacity=".17"/><stop offset="1" stop-color="#2683dc" stop-opacity=".012"/></linearGradient></defs>'+
      '<path d="'+path+' L600 160 L0 160 Z" fill="url(#trend-ink)"/><path d="'+path+'" stroke="#0768c9" stroke-width="2.3" fill="none" vector-effect="non-scaling-stroke"/></svg>'+targets+'</div></section>';
  }

  function noticeSummary(snapshot){
    const months=6, today=snapshot.today;
    const heading='<section class="surface notice-events" aria-labelledby="notice-events-title" '+
      'style="min-width:0;padding:14px var(--pad,18px)"><div class="chart-head" style="flex-wrap:wrap">'+
      '<h2 id="notice-events-title">告知与本人签收</h2><span>近 '+months+' 个月</span></div>';
    const ledger=typeof module==='object'&&module.exports?require('./monitoring-ledger.js'):root.OHMonitoringLedger;
    // These counts and record filters originate from the exact same snapshot.
    const rows=ledger?.noticeEventSummary(snapshot);
    if(!rows)return heading+'<p class="caption" role="status">告知与签收统计暂不可用：登记数据或日期资料不完整。</p></section>';
    const canDrill=!!root.OHDesk;
    const start=rows[0].key+'-01';
    const totalNotified=rows.reduce((n,row)=>n+row.notified,0);
    const totalReceived=rows.reduce((n,row)=>n+row.received,0);
    const cell=(key,kind,count)=>{
      if(!canDrill||!count)return String(count);
      const label=kind==='notified'?'已登记告知':'已登记本人签收';
      return '<button type="button" class="notice-event-drill" data-ohm-drill="exams|notice_'+kind+'_'+key+
        '" aria-label="查看'+key+' '+label+'的 '+count+' 份原检查">'+count+' <span aria-hidden="true">›</span></button>';
    };
    const detail=rows.map(({key,notified,received})=>'<tr><th scope="row" class="number">'+key+
      '</th><td class="number">'+cell(key,'notified',notified)+'</td><td class="number">'+cell(key,'received',received)+'</td></tr>').join('');
    return heading+'<p>已登记告知 <b class="number">'+totalNotified+'</b> 次 · 已登记本人签收 <b class="number">'+
      totalReceived+'</b> 次</p><p class="caption"><time datetime="'+start+'">'+start+'</time> 至 <time datetime="'+today+'">'+
      today+'</time>（北京时间）</p><details style="margin-top:8px"><summary style="cursor:pointer">逐月明细</summary>'+
      '<table class="notice-event-table" style="width:100%;text-align:left;table-layout:fixed;margin-top:6px" aria-label="逐月登记次数">'+
      '<thead><tr><th scope="col">月份</th><th scope="col">已登记告知</th><th scope="col">已登记本人签收</th></tr></thead>'+
      '<tbody>'+detail+'</tbody></table><p class="caption">分别按告知日期、本人签收日期计数。未登记不计；此处不是签收率。'+
      (canDrill?'点非零次数核对该月原检查，筛选不按实检月份。':'')+'</p></details></section>';
  }

  function distribution(exams,snapshot,departmentBasis){
    const range=snapshot.limited?'本部门可见':snapshot.department?'所选部门':'全部部门';
    const counts={normal:0,review:0,restriction:0};
    for(const row of exams)counts[row.outcome]++;
    const size=exams.length;
    let offset=0;
    let arcs='',legend='';
    for(const [key,label] of Object.entries(labels)){
      const n=counts[key], ratio=size?n*100/size:0;
      const gap=n===size?0:Math.min(ratio*.12,.72);
      if(n)arcs+='<circle cx="80" cy="80" r="67" fill="none" pathLength="100" stroke="'+palette[key]+'" stroke-dasharray="'+(ratio-gap)+' 100" stroke-dashoffset="'+(-offset-gap/2)+'"/>';
      offset+=ratio;
      const percent=!size?'—':ratio&&ratio<.1?'&lt;0.1%':n<size&&ratio>99.9?'&gt;99.9%':Number(ratio.toFixed(1))+'%';
      legend+='<button type="button" data-a="overview" data-dimension="outcome" data-value="'+key+'"'+(!n?' disabled':'')+'><i style="background:'+palette[key]+'"></i><span>'+label+'</span><b>'+n+' 次</b><small>'+percent+'</small></button>';
    }
    return '<section class="distribution surface" aria-labelledby="distribution-title"><div class="chart-head"><h2 id="distribution-title">检查管理标记分布</h2><span>'+range+' · 不限日期</span></div>'+
      '<div class="ring-body"><div class="ring"><svg aria-hidden="true" viewBox="0 0 160 160" stroke-width="19"><circle cx="80" cy="80" r="67" fill="none" stroke="#edf2f1"/>'+arcs+'</svg>'+
      '<div><b>'+size+'</b><span>次检查</span></div></div><div class="ring-legend">'+legend+'</div></div>'+
      (size?'<p class="caption distribution-method">'+departmentBasis+'。分母为当前范围的 '+size+' 次检查。管理标记不等于当前待办数量，也不代表医学结论。</p>':
        '<p class="caption distribution-empty">当前范围暂无可见检查，不计算占比。</p>')+'</section>';
  }

  function render(data, snapshot, months, icon){
    if(snapshot?.status!=='ready')return '<p class="notice" role="status">暂时无法核对监护指标，请刷新数据。</p>';
    const {department,today,panels,late}=snapshot;
    const departmentBasis=snapshot.limited?'按本部门可见检查归集':'按员工当前部门归集';
    const staff=data.employees.filter(p=>!department||department===p.department);
    const ids=new Set(staff.map(p=>p.id));
    const exams=department?data.exams.filter(x=>ids.has(x.employee_id)):data.exams;
    const soon=panels.checks.rows.find(r=>r.bucket==='soon').count;
    const recent=exams.filter(e=>e.exam_date<=today&&e.exam_date.slice(0,7)===today.slice(0,7)).length;
    const tiles=[
      ['people','在岗员工',panels.checks.total,'人','共 '+staff.length+' 份档案','active'],
      ['clipboard','累计检查记录',exams.length,'次','本月 '+recent+' 次','exams'],
      ['calendar','检查即将到期',soon,'人',(snapshot.windowDays||30)+' 天内','soon'],
      ['actions','待办处置',late.total,'项',late.count?'<em>截止逾期 '+late.count+' 项</em>':'截止未逾期','pending']
    ];
    const metrics=tiles.map(([symbol,title,n,unit,note,key])=>
      '<button type="button" class="metric" data-a="overview" data-dimension="'+key+'"'+(!n&&['soon','pending'].includes(key)?' disabled':'')+'>'+
      '<span class="metric-label">'+icon(symbol)+title+'</span><span class="metric-n"><b>'+n+'</b>'+unit+'</span><span class="metric-note">'+note+'</span></button>').join('');
    return '<div class="overview" data-sensitive-print><div class="metrics surface">'+metrics+'</div>'+
      '<div class="charts">'+chart(exams,today,months,departmentBasis)+distribution(exams,snapshot,departmentBasis)+'</div>'+
      noticeSummary(snapshot)+'</div>';
  }
  const api=Object.freeze({series,render});
  if(typeof module==='object'&&module.exports)module.exports=api;
  else root.OHOverview=api;
})(globalThis);
