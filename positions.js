/* All views are derived from the current authorized bootstrap. No browser storage. */
(function (root) {
  'use strict';
  const fresh = () => ({owner:'', scope:'', view:'posts', query:'', filter:'all', page:0, expanded:new Set(), coverageExpanded:new Set()});
  const order = new Intl.Collator('zh-CN',{numeric:true});
  const pageSize = 20;
  let state = fresh(), pending = null, binding = null, refreshHazards = null;

  function reset() {
    binding?.abort();
    binding = pending = refreshHazards = null;
    state = fresh();
  }

  const values = list => Array.isArray(list) ? list : [];
  const allowed = data => ['admin','viewer'].includes(data?.user?.role);
  const historyDenied = '岗位变动记录仅管理员可见';
  const historyRestricted = data => data.user.enterprise === true && data.user.role === 'viewer' &&
    Boolean(data.user.department) && data.capabilities?.assignments === false;
  const unique = list => [...new Map(values(list).filter(row => row?.id != null)
    .map(row => [String(row.id), row])).values()];
  const normalizeSearch = value => String(value ?? '').normalize('NFKC').toLowerCase();
  const matches = (item, term) => normalizeSearch(item).includes(term);
  const search = (parts, term) => !term || parts.some(item => matches(item, term));
  const historyPosition = side => (side.department ?? '') + ' / ' + (side.job ?? '');
  const riskLevels = new Map([['high','高'],['medium','中'],['low','低']]);
  const displayTime = when => String(when ?? '').replace('T',' ').replace(/\+08:00$/,'');
  const changeLabel = ({before,after}) => {
    if (before == null) return '建档';
    const position = before.department !== after.department ? '部门调整'
      : before.job !== after.job ? '岗位调整' : '';
    const status = before.status === after.status ? '' : after.status === 'active' ? '转为在岗' : '转为离岗';
    return position && status ? position+' · '+status : position || status || '岗位调整';
  };

  function index(data, scope) {
    const people = unique(data.employees);
    const byId = new Map(people.map(person => [String(person.id),person]));
    const groups = new Map();
    const catalogReady = data.user.role === 'admin' && data.user.enterprise !== true &&
      Array.isArray(data.registered_positions);
    function add(item, kind = '') {
      const {department,job} = item ?? {};
      if (typeof department !== 'string' || !department.trim() || typeof job !== 'string' || !job.trim() ||
          (scope && department !== scope)) return;
      const key = JSON.stringify([department,job]);
      if (!groups.has(key)) groups.set(key, {key,department,job,staff:[],hazards:[]});
      if (kind) groups.get(key)[kind].push(item);
    }
    // Course admins can see the durable catalogue even after the last worker moves away.
    // Never infer historical-only posts for viewers or use course-only data in the pilot.
    if (catalogReady) for (const post of data.registered_positions) add(post);
    for (const person of people) if (person.status === 'active') add(person,'staff');
    for (const hazard of unique(data.hazards)) add(hazard,'hazards');
    const posts = [...groups.values()].sort((a,b) =>
      order.compare(a.department,b.department) || order.compare(a.job,b.job));
    for (const post of posts) {
      post.staff.sort((a,b) => order.compare(a.code,b.code) || a.id-b.id);
      post.hazards.sort((a,b) => order.compare(a.name,b.name) || a.id-b.id);
    }
    // A transfer concerns both departments, even when one no longer has a current post.
    const changes = unique(data.assignments).filter(event => event.after &&
      byId.has(String(event.employee_id)) && (!scope || event.before?.department === scope ||
      event.after.department === scope)).sort((a,b) => b.id-a.id);
    return {posts,changes,byId,catalogReady,staffReady:Array.isArray(data.employees),
      hazardsReady:Array.isArray(data.hazards), historyReady:Array.isArray(data.assignments)};
  }

  function filtered(model) {
    const term = normalizeSearch(state.query).trim();
    if (state.view === 'history') {
      return model.changes.filter(event => {
        const employee = model.byId.get(String(event.employee_id));
        return search([employee.name,employee.code,event.created_at,displayTime(event.created_at),changeLabel(event)],term) ||
          [event.before,event.after].some(side => side && (search([side.department,side.job],term) ||
            normalizeSearch(historyPosition(side))===term ||
            values(side.hazards).some(row => matches(row.name,term))));
      });
    }
    return model.posts.filter(post => {
      if (state.filter === 'unlisted' && (!post.staff.length || post.hazards.length)) return false;
      if (state.filter === 'vacant' && post.staff.length) return false;
      if (riskLevels.has(state.filter) && !post.hazards.some(item => item.level === state.filter)) return false;
      return search([post.job,post.department],term) || normalizeSearch(historyPosition(post))===term ||
        post.hazards.some(row => search([row.name,row.category],term)) ||
        post.staff.some(row => search([row.name,row.code],term));
    });
  }

  function record(kind, row, content, {btn,h}, command='') {
    const key = command ? ` data-command="position-${h(command)}"` : '';
    return btn('record',content,`data-kind="${kind}" data-id="${h(row.id)}"${key}`,'ps-record');
  }

  const coverageChecks = [
    ['missing','暂无可见实检'], ['unscheduled','最新实检无应检安排'],
    ['soon','近期应检（含今天）'], ['overdue','应检已逾期'],
    ['valid','超过提醒窗口']
  ];
  const coverageDate = new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Shanghai'});
  const coverageAllowed = data => !data.user?.enterprise && !data.user?.department &&
    root.document?.documentElement?.dataset?.deployment !== 'enterprise';
  function coverageIndex(data,scope,today) {
    // Course-only, read-only projection over the same authorized ledger partitions.
    const ledger=root.OHMonitoringLedger;
    const snapshot=ledger?.buildSnapshot(data,{department:scope,today});
    if(snapshot?.status!=='ready')return {snapshot:null};
    const latest=new Map(), examPeople=new Map(), pendingByPerson=new Map();
    for(const exam of data.exams){
      const employee=String(exam.employee_id), old=latest.get(employee);
      examPeople.set(String(exam.id),employee);
      if(!old||old.exam_date<exam.exam_date||old.exam_date===exam.exam_date&&Number(old.id)<Number(exam.id))
        latest.set(employee,exam);
    }
    for(const task of data.actions){
      const employee=examPeople.get(String(task.exam_id));
      if(!employee||!ledger.hasRecord(snapshot,'actions','pending',task.id))continue;
      if(!pendingByPerson.has(employee))pendingByPerson.set(employee,[]);
      pendingByPerson.get(employee).push(task);
    }
    const hasCheck=(employee,bucket)=>ledger.hasRecord(snapshot,'employees',bucket,employee.id);
    return {snapshot,latest,pendingByPerson,hasCheck};
  }

  function currentCoverage(context) {
    const today=coverageDate.format(new Date());
    if(context.coverage?.today!==today)
      context.coverage={today,report:coverageIndex(context.data,context.scope,today)};
    return context.coverage;
  }

  function coverageContent(post,context,report) {
    const {h,btn,model}=context, {staff,hazards}=post;
    const link=(kind,item,label)=>btn('record',h(label),
      'data-kind="'+kind+'" data-id="'+h(item.id)+'" data-command="coverage-record"','ps-record');
    const metric=(name,label,count,unit,links=[])=>'<div class="ps-coverage-metric" data-coverage-metric="'+name+
      '"><dt>'+label+'</dt><dd>'+(count===null?'—':count+' '+unit)+
      (links.length?'<ul>'+links.map(x=>'<li>'+x+'</li>').join('')+'</ul>':'')+'</dd></div>';
    const checks=coverageChecks.map(([name,label])=>{
      const people=report.snapshot?staff.filter(p=>report.hasCheck(p,name)):[];
      const links=people.map(p=>{
        const exam=report.latest.get(String(p.id));
        return exam?link('exams',exam,p.code+' · 检查 #'+exam.id):link('employees',p,p.name+' · '+p.code);
      });
      return metric(name,label,report.snapshot?people.length:null,'人',links);
    });
    const tasks=report.snapshot?staff.flatMap(p=>report.pendingByPerson.get(String(p.id))||[]):[];
    return '<dl>'+
      metric('active','当前在岗',model.staffReady?staff.length:null,'人')+checks.join('')+
      metric('pending','在岗人员未办结任务',report.snapshot?tasks.length:null,'项',
        tasks.map(t=>link('actions',t,'任务 #'+t.id+' · '+t.title)))+
      metric('hazards','同岗危害登记',model.hazardsReady?hazards.length:null,'条',
        hazards.map(r=>link('hazards',r,'#'+r.id+' · '+r.name)))+
      '</dl><p class="ps-muted">'+(report.snapshot?
        '北京时间 '+h(report.snapshot.today)+'；近期含今天至第 '+report.snapshot.windowDays+' 天。':
        '暂无法核对应检和任务。')+
      ' 暂无可见实检不等于实际未检；危害登记不代表个人接触。离岗人员的待办仍在原台账。</p>';
  }

  function coverageBlock(post,context) {
    if(!coverageAllowed(context.data))return '';
    const {h}=context, {key,department,job}=post;
    // A closed fold gets just its summary, not a second record list.
    const open=state.coverageExpanded.has(key), coverage=open?currentCoverage(context):null;
    return '<details class="ps-coverage" data-coverage-post="'+h(key)+'" data-sensitive-print'+
      (open?' open':'')+'><summary aria-label="'+h(department+' / '+job+' · 健康管理覆盖')+
      '">'+context.icon('shield')+'健康管理覆盖'+context.icon('down')+'</summary>'+(open?'<div data-coverage-content="'+coverage.today+'">'+
        coverageContent(post,context,coverage.report)+'</div>':'')+'</details>';
  }

  // A small visual anchor for the course jobs. Custom positions use the same
  // general building symbol as the department picker.
  const jobSymbols = new Map([
    ['叉车工','<circle cx="6" cy="18" r="2.5"/><circle cx="14" cy="18" r="2.5"/><path d="M3.5 18H2v-7h6V4h5l2 7v4.7M8 11h7M8.5 18h3M18 3v15h4"/>'],
    ['焊接工','<path d="M4 5q8-5 16 0l-1 12-7 5-7-5z"/><rect x="7.5" y="7" width="9" height="5" rx="1"/><path d="M10 16h4M12 4v.2"/>'],
    ['数控车工','<rect x="2" y="4" width="20" height="16" rx="2"/><path d="M16 4v16M2 16h14M6 8v5m0-3h6m0-2v5M19 8v.1M19 11v.1"/>'],
    ['喷涂工','<path d="M8 3h9l-1 5H9zM12.5 8v3M7 11h11v4h-3l1 6h-4l-1-6H7zM7 13H5m-3 0h.2M2 9.5l1.2.6M2 16.5l1.2-.6M18 13h3"/>'],
    ['装配工','<path d="M12 2 7 5v6l5 3 5-3V5zM7 5l5 3 5-3M12 8v6M7 11l-5 3v5l5 3 5-3 5 3 5-3v-5l-5-3M2 14l5 3 5-3 5 3 5-3M7 17v5m5-8v5m5-2v5"/>']
  ]);
  function jobSymbol(job,icon) {
    const paths=jobSymbols.get(job);
    return paths?'<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round">'+paths+'</svg>':icon('building');
  }

  function groupRows(rows, context) {
    const {h,btn,icon,model,data} = context;
    const admin = data.user.role === 'admin';
    const unknown = '<span class="ps-muted">数据不可用</span>';
    const term = normalizeSearch(state.query).trim();
    const highlight = (...parts) => term && search(parts,term) ? ' class="ps-hit"' : '';
    const people = list => `<ul class="ps-people">${list.map(person =>
      `<li${highlight(person.name,person.code)}>${record('employees',person,`<span>${h(person.name)}</span><small>${h(person.code)}</small>`,context)}</li>`
    ).join('')}</ul>`;
    const entries = rows.map(post => {
      const {staff,hazards,department,job,key} = post;
      const summary = model.staffReady ? `<span>${staff.length} 人在岗</span>` : '';
      const arrange = admin && staff.length ? btn('arrange',icon('calendar')+'编排计划',
        `data-department="${h(department)}" data-job="${h(job)}" aria-label="为${h(department)}${h(job)}编排计划"`,'ps-arrange') : '';
      const frequencies = new Map();
      for (const item of hazards) frequencies.set(item.name,(frequencies.get(item.name)||0)+1);
      const factors = hazards.map(item => {
        const duplicate = frequencies.get(item.name) > 1;
        const label = h(item.name)+(duplicate ? ' #'+h(item.id) : '');
        const level=riskLevels.get(item.level);
        return `<li${highlight(item.name,item.category)}>${record('hazards',item,label,context)}<small>${h(item.category)}</small>${level?`<span class="ps-level" data-level="${h(item.level)}" title="登记风险等级">${h(level)}</span>`:''}</li>`;
      });
      const risks = !model.hazardsReady ? unknown : factors.length
        ? `<ul class="ps-factors">${factors.join('')}</ul>` : '<span class="ps-muted">未匹配危害登记</span>';
      // A person's name or code must be visible when it was the reason a post matched.
      const limit = state.query.trim() ? staff.length : 6;
      const more = staff.length > limit ? `<details class="ps-rest" data-post="${h(key)}"${state.expanded.has(key)?' open':''}>
        <summary>其余 ${staff.length-limit} 人</summary>${people(staff.slice(limit))}</details>` : '';
      const roster = !model.staffReady ? unknown : staff.length ? people(staff.slice(0,limit))+more
        : '<span class="ps-muted">暂无在岗人员</span>';
      return `<tr>
        <th scope="row"><div class="ps-post-label"><span class="ps-symbol">${jobSymbol(job,icon)}</span>
          <div><strong>${h(job)}</strong><div class="ps-place">${h(department)}${summary}</div></div></div></th>
        <td class="ps-risk" data-label="危害登记">${risks}</td>
        <td class="ps-staff" data-label="在岗人员">${roster}${coverageBlock(post,context)}</td>
        ${admin?`<td class="ps-operation">${arrange}</td>`:''}
      </tr>`;
    }).join('');
    return `<table class="ps-posts" aria-label="岗位、危害登记与在岗人员">
      <thead><tr><th scope="col">岗位与部门</th><th scope="col">危害登记</th><th scope="col">在岗人员</th>
      ${admin?'<th scope="col" class="ps-operation">应检计划</th>':''}</tr></thead><tbody>${entries}</tbody></table>`;
  }

  function time(when,h) {
    if (!when) return '时间未记录';
    const text = displayTime(when);
    return `<time datetime="${h(when)}" title="北京时间">${h(text)}</time>`;
  }

  function snapshot(side,h) {
    if (!side) return '<span class="ps-muted">建档前无记录</span>';
    const status = side.status === 'active' ? '在岗' : side.status === 'inactive' ? '离岗' : '状态未知';
    const names = new Map();
    for (const row of values(side.hazards)) {
      if (!row?.name) continue;
      if (!names.has(row.name)) names.set(row.name,new Set());
      for (const id of values(row.ids)) if (Number.isSafeInteger(id) && id>0) names.get(row.name).add(id);
    }
    const label = !Array.isArray(side.hazards) ? '关联资料不可用'
      : names.size ? [...names].map(([name,ids]) => h(name)+(ids.size>1?'（登记 '+[...ids].map(id=>'#'+id).join('、')+'）':'')).join('、') : '未匹配危害登记';
    const pair = historyPosition(side);
    const place = pair.indexOf(' / ') === pair.lastIndexOf(' / ') ? h(pair)
      : `<span>部门：${h(side.department ?? '')}</span> · <span>岗位：${h(side.job ?? '')}</span>`;
    return `<div class="ps-snapshot"><span>${place}</span>
      <small>${status}${side.status==='active'?' · '+label:''}</small></div>`;
  }

  function changeRows(rows, context) {
    const {h,model} = context;
    const entries = rows.map(event => {
      const person = model.byId.get(String(event.employee_id));
      const employee = record('employees',person,h(person.name),context,event.id);
      return `<tr><th scope="row">${employee}<small>${h(person.code)}</small></th>
        <td class="ps-change">${changeLabel(event)}${time(event.created_at,h)}</td>
        <td data-label="变更前">${snapshot(event.before,h)}</td>
        <td data-label="变更后">${snapshot(event.after,h)}</td></tr>`;
    }).join('');
    return `<table class="ps-changes" aria-label="岗位变动记录">
      <thead><tr><th scope="col">员工</th><th scope="col">变动与记录时间</th>
        <th scope="col">变更前</th><th scope="col">变更后</th></tr></thead><tbody>${entries}</tbody></table>`;
  }

  function postOverview(rows,context,total) {
    const {icon,model}=context;
    const metric=(glyph,title,value,unit)=>`<span class="ps-stat" aria-hidden="true">
      <span class="ps-stat-icon">${icon(glyph)}</span><span>${title}</span>
      <span><b>${value??'—'}</b>${value==null?'':unit}</span></span>`;
    const registrations=model.hazardsReady?total('hazards'):null;
    const counts=new Map([...riskLevels.keys()].map(level=>[level,0]));
    for(const {hazards} of rows) for(const {level} of hazards) {
      const key=riskLevels.has(level)?level:'other';
      counts.set(key,(counts.get(key)||0)+1);
    }
    const grades=[...counts].filter(([,count])=>count);
    const legend=grades.map(([key,count])=>
      `<span data-level="${key}">${riskLevels.get(key)||'未分级'} ${count}</span>`).join('');
    const bar=grades.map(([key,count])=>`<i data-level="${key}" style="flex:${count}"></i>`).join('');
    return `<span class="ps-overview">
      ${metric('building','岗位数',rows.length,'个')}
      ${metric('people','在岗人员',model.staffReady?total('staff'):null,'人')}
      ${metric('clipboard','危害登记',registrations,'条')}
      <span class="ps-distribution"><span>登记风险等级</span>
        ${registrations?`<span class="ps-legend">${legend}</span><span class="ps-bar" aria-hidden="true">${bar}</span>`:
          `<span class="ps-muted">${registrations===null?'危害数据不可用':'暂无危害登记'}</span>`}
      </span></span>`;
  }

  function results(context) {
    const {model,scope} = context;
    const past = state.view === 'history';
    if (past && historyRestricted(context.data))
      return '<p class="ps-count" role="status" tabindex="-1">'+historyDenied+'</p>';
    const available = past ? model.historyReady && model.staffReady : model.catalogReady || model.staffReady || model.hazardsReady;
    const rows = filtered(model);
    state.page = Math.min(state.page, Math.max(0,Math.ceil(rows.length/pageSize)-1));
    const first = state.page*pageSize, visible = rows.slice(first,first+pageSize);
    const searched = state.query.trim() || (!past && state.filter !== 'all');
    const total = key => rows.reduce((sum,post) => sum+post[key].length,0);
    const summary = past ? `${rows.length} 条记录${scope?' · 含调入和调出':''}`
      : [rows.length+' 个岗位',model.staffReady?total('staff')+' 人在岗':'人员数据不可用',
        model.hazardsReady?total('hazards')+' 条危害登记':'危害数据不可用'].join(' · ');
    const empty = !available ? (past?'岗位变动记录暂不可用':'岗位数据暂不可用')
      : searched ? '没有符合条件的记录' : past ? '还没有建档或岗位调整记录'
      : model.staffReady && model.hazardsReady
        ? (model.catalogReady ? '当前范围没有已登记岗位' : '当前范围没有在岗人员或岗位危害登记')
        : '暂无法核对岗位关联';
    const resetButton = searched && available ? '<button type="button" data-ps="clear">清除筛选</button>' : '';
    const list = visible.length ? (past ? changeRows : groupRows)(visible,context)
      : `<div class="ps-empty">${empty}${resetButton}</div>`;
    const nav = rows.length > pageSize ? `<nav class="ps-pagination" aria-label="结果翻页">
        <span>${first+1}–${first+visible.length} / ${rows.length}</span>
        <button type="button" data-ps="prev"${first?'':' disabled'}>上一页</button>
        <button type="button" data-ps="next"${first+visible.length<rows.length?'':' disabled'}>下一页</button></nav>` : '';
    const note = past ? '这里显示变更当时匹配到的岗位危害登记，不代表此人的实际接触或测量结果。未匹配登记不等于没有危害。记录时间为北京时间。'
      : (searched?'汇总包含匹配岗位的全部在岗人员和危害登记。':'')+'危害登记按部门与岗位匹配。未匹配到登记不代表岗位没有危害。';
    const coverageHint = !past && visible.length && coverageAllowed(context.data)
      ? '<p class="visually-hidden" data-ps-coverage-hint>在每个岗位的「在岗人员」一栏展开「健康管理覆盖」。</p>' : '';
    const overview=!past && available ? postOverview(rows,context,total) : '';
    return `<p class="ps-count" role="status" tabindex="-1">${overview?`<span class="visually-hidden">${summary}</span>${overview}`:available?summary:empty}</p>
      ${coverageHint}${available?list:''}${nav}${visible.length?`<p class="ps-note">${note}</p>`:''}`;
  }

  function render({data,scope='',h,btn,icon,historyReturn,postReturn,keepScopeView=false}) {
    if (!allowed(data)) { reset(); return ''; }
    const owner = JSON.stringify([data.user.username,data.user.role,!!data.user.enterprise,data.user.department||'']);
    const sameOwner = owner === state.owner;
    const sameView = sameOwner && scope === state.scope;
    if (!sameView) {
      // A deliberate scope change keeps the tab, but not its old data filters.
      const view = keepScopeView && sameOwner && !historyRestricted(data) ? state.view : 'posts';
      reset(); Object.assign(state,{owner,scope,view});
    }
    const model = index(data,scope);
    if (sameView && state.view === 'posts' && postReturn && model.staffReady) {
      const at = filtered(model).findIndex(post => post.department === postReturn.department && post.job === postReturn.job &&
        post.staff.some(person => person.id === postReturn.employeeId));
      if (at >= 0) state.page = Math.floor(at/pageSize);
    }
    if (sameView && state.view === 'history' && historyReturn && model.historyReady && model.staffReady && !historyRestricted(data)) {
      const target = filtered(model).findIndex(row => String(row.id) === historyReturn.eventId && row.employee_id === historyReturn.employeeId);
      if (target >= 0) state.page = Math.floor(target/pageSize);
    }
    pending = {data,scope,h,btn,icon,model};
    const filters = [['all','全部岗位']];
    if (model.hazardsReady) for (const [key,label] of riskLevels) filters.push([key,'含'+label+'风险登记的岗位']);
    if (model.staffReady && model.hazardsReady) filters.push(['unlisted','有人在岗、未匹配危害登记']);
    if (model.staffReady) filters.push(['vacant','暂无在岗人员']);
    if (!filters.some(([key]) => key === state.filter)) state.filter = 'all';
    const views = [['posts','岗位一览'],['history','岗位变动']].map(([name,label]) =>
      `<button type="button" data-ps-view="${name}" aria-pressed="${name===state.view}" aria-controls="ps-results">${label}</button>`);
    const select = filters.length > 1 ? `<select aria-label="岗位关联筛选" data-ps-filter${state.view==='history'?' hidden':''}>
      ${filters.map(([key,label]) =>
        `<option value="${key}"${state.filter===key?' selected':''}>${label}</option>`).join('')}</select>` : '';
    return `<section id="positions-root" data-sensitive-print aria-label="岗位人员">
      <h1 id="view-title" tabindex="-1">岗位人员</h1>
      <div class="ps-toolbar">
        <div class="ps-views" role="group" aria-label="岗位视图">${views.join('')}</div>
        <div class="ps-find">
          <label>${icon('search')}<input type="search" autocomplete="off" spellcheck="false" data-ps-query
            aria-label="搜索部门、岗位、危害、姓名或工号" placeholder="岗位、危害、姓名或工号" value="${h(state.query)}"></label>
          ${select}
        </div>
      </div>
      <div id="ps-results">${results(pending)}</div>
    </section>`;
  }

  function activate() {
    const host = root.document?.getElementById('positions-root');
    if (!host || !pending) return;
    const context = pending;
    pending = null;
    binding?.abort();
    binding = new AbortController();
    const {signal} = binding;
    const query = host.querySelector('[data-ps-query]');
    const filter = host.querySelector('[data-ps-filter]');
    const output = host.querySelector('#ps-results');
    function paint() { output.innerHTML = results(context); }
    refreshHazards = (next,scope) => {
      // Keep the current inputs and give an in-progress result action priority.
      if (!host.isConnected || signal.aborted || context.scope !== scope ||
          state.view !== 'posts' || output.contains(root.document.activeElement)) return false;
      context.model = index(next,scope);
      context.data = next;
      context.coverage = null;
      paint();
      return true;
    };
    function updateQuery() {
      if (state.query === query.value) return;
      state.query = query.value;
      state.page = 0;
      paint();
    }
    query.addEventListener('input',e => { if (!e.isComposing) updateQuery(); },{signal});
    query.addEventListener('compositionend',updateQuery,{signal});
    filter?.addEventListener('change',() => {
      state.filter = filter.value;
      state.page = 0;
      paint();
    },{signal});
    host.addEventListener('toggle',event => {
      const details=event.target, {post,coveragePost}=details.dataset||{};
      if(post){details.open?state.expanded.add(post):state.expanded.delete(post);return;}
      if(!coveragePost||!output.contains(details)||!coverageAllowed(context.data))return;
      let content=details.querySelector('[data-coverage-content]');
      if(!details.open){state.coverageExpanded.delete(coveragePost);content?.remove();return;}
      const row=context.model.posts.find(item=>item.key===coveragePost);
      if(!row)return;
      state.coverageExpanded.add(coveragePost);
      const coverage=currentCoverage(context);
      if(content?.dataset.coverageContent===coverage.today)return;
      if(!content){content=root.document.createElement('div');details.append(content);}
      content.setAttribute('data-coverage-content',coverage.today);
      content.innerHTML=coverageContent(row,context,coverage.report);
    },{capture:true,signal});
    host.addEventListener('click',event => {
      const button = event.target.closest('button[data-ps],button[data-ps-view]');
      if (!button || button.disabled) return;
      const {ps,psView} = button.dataset;
      if (psView) {
        if (state.view === psView) return;
        state.view = psView;
        state.page = 0;
        for (const el of host.querySelectorAll('[data-ps-view]'))
          el.setAttribute('aria-pressed',String(el === button));
        if (filter) filter.hidden = psView === 'history';
        paint();
      } else if (ps === 'clear') {
        state.query = query.value = '';
        // The history view does not expose or apply the post filter.
        if (state.view === 'posts') {
          state.filter = 'all';
          if (filter) filter.value = 'all';
        }
        state.page = 0;
        paint();
        query.focus();
      } else {
        state.page += ps==='next' ? 1 : -1;
        paint();
        output.querySelector('.ps-count').focus();
      }
    },{signal});
  }

  function history({data,employee,h}) {
    if (!allowed(data) || !employee || !values(data.employees).some(p => p.id === employee.id)) return '';
    const changes = unique(data.assignments).filter(row => row.after && row.employee_id===employee.id)
      .sort((a,b) => b.id-a.id);
    const list = rows => `<ol>${rows.map(row =>
      `<li><div class="ps-event"><strong>${changeLabel(row)}</strong>${time(row.created_at,h)}</div>
        ${row.before?`<div class="ps-side"><span>变更前</span>${snapshot(row.before,h)}</div>`:''}
        <div class="ps-side"><span>${row.before?'变更后':'建档时'}</span>${snapshot(row.after,h)}</div></li>`
    ).join('')}</ol>`;
    const empty = data.user?.department ? historyDenied : Array.isArray(data.assignments) ? '暂无留存的岗位变动记录' : '岗位变动记录暂不可用';
    const extra = changes.length > 2
      ? `<details><summary>更早的 ${changes.length-2} 条记录</summary>${list(changes.slice(2))}</details>` : '';
    return `<section class="ps-history" data-sensitive-print><h2>岗位变动</h2>
      ${changes.length ? list(changes.slice(0,2))+extra+
        '<p class="ps-note">仅显示记录时的档案关联，不代表实际接触情况。</p>' : `<p class="ps-note">${empty}</p>`}
    </section>`;
  }

  root.OHPositions = Object.freeze({render, activate, history, reset, refreshHazards:(...args)=>refreshHazards?.(...args)});
})(globalThis);
