/* 职业健康监护统计台账。独立模块：仅汇总已经获准读取的数据。 */
(function (root, factory) {
  'use strict';
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.OHMonitoringLedger = api;
})(globalThis, function () {
  'use strict';

  const scopeLabel = '显示范围，不改变账号权限';
  const checks = [
    ['overdue', '已逾期', 'urgent'],
    ['soon', '30 天内到期', 'warning'],
    ['valid', '距到期超过 30 天', 'done'],
    ['unscheduled', '未安排下次检查', 'neutral'],
    ['missing', '暂无检查记录', 'neutral']
  ];
  const signatures = [
    ['unnotified', '未登记告知', 'neutral'],
    ['awaiting', '待登记签收', 'warning'],
    ['received', '已登记签收', 'done']
  ];
  const dispositions = [
    ['open', '待处理', 'warning'],
    ['in_progress', '处理中', 'neutral'],
    ['closed', '已办结', 'done']
  ];
  const followupDueLabel = '已到期跟进（含今天）';
  const partitioned = new WeakMap();
  const projectedFollowupDates = new WeakMap();
  const aggregate = new WeakMap();
  const monthly = new WeakMap();
  const noticeEvents = new WeakMap();
  let seq = 0;
  const has = (object, key) => Object.hasOwn(object, key);
  const id = x => String(x ?? '');
  const safe = v => String(v ?? '').replace(/[&<>"']/g, c => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  }[c]));
  const dateFormatter = new Intl.DateTimeFormat('sv-SE', {timeZone:'Asia/Shanghai'});

  function dateValue(date) {
    if (typeof date !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(date)) return false;
    const parsed = new Date(date + 'T00:00:00Z');
    return !Number.isNaN(+parsed) && parsed.toISOString().slice(0, 10) === date;
  }
  function throughWindow(today, days) {
    return new Date(Date.parse(today) + days * 86400000).toISOString().slice(0, 10);
  }
  // A fixed observation window makes the monthly cohorts comparable. This is
  // a course reporting window, not a deadline inferred from any regulation.
  const receiptWindowDays = 30;
  function closureDay(value) {
    // The service writes ISO timestamps with an explicit offset. Do not
    // silently interpret a missing offset in the browser's local timezone.
    if (typeof value !== 'string' ||
        !/^\d{4}-\d{2}-\d{2}T(?:[01]\d|2[0-3]):[0-5]\d:[0-5]\d(?:\.\d+)?(?:Z|[+-](?:[01]\d|2[0-3]):[0-5]\d)$/.test(value) ||
        !dateValue(value.slice(0,10))) return null;
    const moment = new Date(value);
    return Number.isFinite(+moment) ? dateFormatter.format(moment) : null;
  }
  function buildMonthly(exams, actions, allExams, noticeIndex, today, courseDrill) {
    const cutoff = throughWindow(today,-1);
    const rows = new Map();
    const [year,month] = today.split('-').map(Number);
    const counter = () => ({total:new Set(), completed:new Set(), pending:new Set(), unknown:false});
    // Newest first; all displayed months use the same cutoff and cohort rules.
    for (let back=0;back<6;back++) {
      const first = new Date(Date.UTC(year,month-1-back,1)).toISOString().slice(0,10);
      rows.set(first.slice(0,7),{month:first.slice(0,7), signature:counter(), closure:counter()});
    }
    for (const exam of exams) {
      const count = rows.get(exam.exam_date.slice(0,7))?.signature;
      if (!count || exam.exam_date>today) continue;
      const due = throughWindow(exam.exam_date,receiptWindowDays);
      if (due>cutoff) {count.pending.add(id(exam.id));continue;}
      count.total.add(id(exam.id));
      const notice = noticeIndex?.get(id(exam.id));
      if (!notice) continue; // Authoritative empty notice list => not signed.
      const {notified_on,receipt_on}=notice;
      if (!dateValue(notified_on) || notified_on<exam.exam_date || notified_on>today ||
          (receipt_on!==null && (!dateValue(receipt_on) || receipt_on<notified_on || receipt_on>today))) {
        count.unknown=true;continue;
      }
      if (receipt_on!==null && receipt_on<=due) count.completed.add(id(exam.id));
    }
    let missingActionDue=false;
    for (const action of actions) {
      // A missing deadline cannot truthfully be assigned to any displayed month.
      if (!dateValue(action.due_date)) {missingActionDue=true;continue;}
      const count = rows.get(action.due_date.slice(0,7))?.closure;
      if (!count) continue;
      if (action.due_date>cutoff) {count.pending.add(id(action.id));continue;}
      count.total.add(id(action.id));
      if (action.status!=='closed') continue; // Reopened tasks are not currently closed.
      const completed=closureDay(action.closed_at);
      const exam=allExams.get(id(action.exam_id));
      if (!completed || completed>today || !exam || completed<exam.exam_date || action.due_date<exam.exam_date) {
        count.unknown=true;continue;
      }
      if(completed<=action.due_date) count.completed.add(id(action.id));
    }
    const metric=(part,missing) => Object.freeze(missing||part.unknown
      ? {kind:'unknown'}
      : {kind:part.total.size?'ready':part.pending.size?'pending':'empty',total:part.total.size,
        completed:part.completed.size,pending:part.pending.size,
        // The exact partitions are private to the authorized report, not exported.
        ids:{total:part.total,completed:part.completed,pending:part.pending}});
    return Object.freeze({cutoff,courseDrill,rows:Object.freeze([...rows.values()].map(row=>Object.freeze({
      month:row.month,signature:metric(row.signature,!noticeIndex),
      closure:metric(row.closure,missingActionDue)
    })))});
  }
  // Separate business-date events from exam-month cohorts and lifetime signatures.
  // Only the in-scope authorized exams (not current task status) can supply event IDs.
  function projectNoticeEvents(exams, noticeIndex, today) {
    if (!noticeIndex) return null;
    const [year,month] = today.split('-').map(Number);
    const rows = new Map();
    for (let back=5;back>=0;back--) {
      const key=new Date(Date.UTC(year,month-1-back,1)).toISOString().slice(0,7);
      rows.set(key,{key,notified:new Set(),received:new Set()});
    }
    for (const exam of exams) {
      const key=id(exam.id), notice=noticeIndex.get(key);
      if (!notice) continue;
      const {notified_on,receipt_on}=notice;
      if (!dateValue(notified_on)||notified_on<exam.exam_date||notified_on>today||
          (receipt_on!==null&&(!dateValue(receipt_on)||receipt_on<notified_on||receipt_on>today)))
        return null;
      rows.get(notified_on.slice(0,7))?.notified.add(key);
      if (receipt_on!==null) rows.get(receipt_on.slice(0,7))?.received.add(key);
    }
    return rows;
  }
  function noticeEventSummary(snapshot) {
    const rows=noticeEvents.get(snapshot);
    if (!rows) return null;
    return Object.freeze([...rows.values()].map(row=>Object.freeze({
      key:row.key,notified:row.notified.size,received:row.received.size
    })));
  }

  function recordIndex(rows) {
    const index = new Map();
    for (const row of rows) {
      const key = id(row?.id);
      if (!key || index.has(key)) throw new TypeError('统计使用的业务编号缺失或重复。');
      index.set(key, row);
    }
    return index;
  }
  function orderLatest(a, b) {
    const ka = id(a.id), kb = id(b.id);
    return b.exam_date.localeCompare(a.exam_date) ||
      (Number(kb) - Number(ka) || kb.localeCompare(ka));
  }
  const state = (key, total, defs, view, partition, completion) => Object.freeze({
    key, total, view,
    rows: Object.freeze(defs.map(([bucket, label, tone]) => Object.freeze({
      bucket, label, tone, count: partition.get(bucket).size
    }))),
    completion
  });

  function buildSnapshot(data, scope = {}) {
    const today = scope.today ?? dateFormatter.format(new Date());
    if (!dateValue(today)) throw new TypeError('需要有效的北京时间日期。');
    const limited=!!data?.user?.department,trial=data?.user?.enterprise===true;
    const department = data?.user?.department || (scope.department ?? '');
    if (typeof department !== 'string') throw new TypeError('无效的部门筛选。');
    if (!data || ['employees','exams','actions'].some(k=>!Array.isArray(data[k]))) {
      return Object.freeze({today, department, limited, trial, status: 'unavailable', panels: Object.freeze({})});
    }
    try {
      const employees = recordIndex(data.employees), exams = recordIndex(data.exams);
      const actions = recordIndex(data.actions);
      const noticeIndex = Array.isArray(data.notices) ? new Map() : null;
      if (noticeIndex) for (const notice of data.notices) {
        const key = id(notice?.exam_id);
        if (!key || noticeIndex.has(key)) throw new TypeError('告知数据不完整。');
        noticeIndex.set(key, notice);
      }
      const latest = new Map();
      for (const exam of [...data.exams].sort(orderLatest)) {
        if (!dateValue(exam.exam_date) || (exam.next_due && !dateValue(exam.next_due))) throw new TypeError('检查日期不完整。');
        const employeeKey = id(exam.employee_id);
        if (!latest.has(employeeKey)) latest.set(employeeKey, exam);
      }
      const windowDays = data.rules?.active?.reminder_days ?? 30;
      if (!Number.isInteger(windowDays) || windowDays < 7 || windowDays > 60) throw new TypeError('请核对提醒天数。');
      const range = throughWindow(today, windowDays);
      const checkLabels = checks.map(([key,label,tone]) => [key,
        limited && key === 'missing' ? '暂无可见检查' : label.replace('30 天',windowDays+' 天'),tone]);
      const matchScope = employee => !department || employee?.department === department;
      const active = data.employees.filter(x => x.status === 'active' && matchScope(x));
      const inScopeExams = data.exams.filter(x => matchScope(employees.get(id(x.employee_id))));
      const inScopeActions = data.actions.filter(x => matchScope(employees.get(id(exams.get(id(x.exam_id))?.employee_id))));
      const make = defs => new Map(defs.map(([key]) => [key, new Set()]));
      const byCheck = make(checks), bySignature = make(signatures), byAction = make(dispositions);
      const late = new Set(), pending = new Set();
      for (const employee of active) {
        const current = latest.get(id(employee.id));
        const due = current?.next_due;
        const bucket = !current ? 'missing' : !due ? 'unscheduled' : due < today ? 'overdue' : due <= range ? 'soon' : 'valid';
        byCheck.get(bucket).add(id(employee.id));
      }
      if (noticeIndex) for (const exam of inScopeExams) {
        const notice = noticeIndex.get(id(exam.id));
        bySignature.get(!notice ? 'unnotified' : notice.receipt_on ? 'received' : 'awaiting').add(id(exam.id));
      }
      for (const action of inScopeActions) {
        const bucket = byAction.get(action.status);
        if (!bucket || (action.due_date && !dateValue(action.due_date))) throw new TypeError('任务状态或期限不完整。');
        const key = id(action.id);
        bucket.add(key);
        if (action.status !== 'closed') {
          pending.add(key);
          if (action.due_date && action.due_date < today) late.add(key);
        }
      }
      // A deadline and a follow-up can refer to the same task. Count follow-ups
      // from authorized, server-confirmed current rounds, never from history.
      let followupDue = null, followupDates;
      if (Array.isArray(data.followup_reminders)) {
        const current = new Map();
        const valid = data.followup_reminders.every(row => {
          const key = id(row?.action_id), task = actions.get(key);
          if (!task || !['open','in_progress'].includes(task.status) ||
              current.has(key) || !dateValue(row.next_on)) return false;
          current.set(key, row.next_on);
          return true;
        });
        if (valid) {
          followupDates = new Map([...pending].filter(key => current.has(key) && current.get(key) <= today)
            .map(key => [key, current.get(key)]));
          byAction.set('followup_due', new Set(followupDates.keys()));
          followupDue = Object.freeze({count:followupDates.size, total:pending.size});
        }
      }
      const panels = Object.freeze({
        checks: state('checks', active.length, checkLabels, 'employees', byCheck),
        signatures: noticeIndex ? state('signatures', inScopeExams.length, signatures, 'exams', bySignature, bySignature.get('received').size) : null,
        dispositions: state('dispositions', inScopeActions.length, dispositions, 'actions', byAction, byAction.get('closed').size)
      });
      const activityByMonth = new Map();
      for (const exam of inScopeExams) {
        const person = id(exam.employee_id);
        if (!employees.has(person) || exam.exam_date > today) continue;
        const key = exam.exam_date.slice(0, 7);
        if (!activityByMonth.has(key)) activityByMonth.set(key, {count:0, people:new Set()});
        const entry = activityByMonth.get(key);
        entry.count++;
        entry.people.add(person);
      }
      const outputSource = Object.freeze({
        activityByMonth,
        headcount: data.employees.filter(matchScope).length,
        hazardCount: Array.isArray(data.hazards)
          ? data.hazards.filter(x=>!department || x?.department===department).length : null
      });
      byAction.set('late', late);
      byAction.set('pending', pending);
      const archived=data.user?.role==='admin'&&Array.isArray(data.archives)
        ? new Set(data.archives.map(row=>id(row.action_id))) : null;
      if(archived)byAction.set('archived',new Set(inScopeActions.filter(row=>archived.has(id(row.id))).map(row=>id(row.id))));
      const snapshot = Object.freeze({
        status: 'ready', today, through: range, windowDays, department, panels, limited,
        trial,
        archived:byAction.get('archived')?.size,
        followupDue,
        late: Object.freeze({count:late.size, total:pending.size})
      });
      partitioned.set(snapshot, new Map([['employees', byCheck], ['exams', bySignature], ['actions', byAction]]));
      // Retain only confirmed, in-scope reminder dates from this report's partition.
      if (followupDates) projectedFollowupDates.set(snapshot, followupDates);
      aggregate.set(snapshot, outputSource);
      monthly.set(snapshot, buildMonthly(inScopeExams,inScopeActions,exams,noticeIndex,today,
        !limited && !trial && ['admin','viewer'].includes(data.user?.role)));
      noticeEvents.set(snapshot,projectNoticeEvents(inScopeExams,noticeIndex,today));
      return snapshot;
    } catch {
      return Object.freeze({today, department, limited, trial, status:'unavailable', panels:Object.freeze({})});
    }
  }

  const definitions = {
    checks: {unit:'人', population:'在岗员工',
      note:'取每人最近一次检查档案中的下次检查日期，同日以记录号较大者为准。按当前内部提醒天数计算，起止日均计入。系统不推算法定周期。未读到检查记录不代表实际未检；无可见记录或无安排不计逾期。'},
    signatures: {unit:'份', population:'检查记录',
      note:'分母为全部检查记录，不只计算已告知的记录。登记不代替书面签收凭证。'},
    dispositions: {unit:'项', population:'处置任务',
      note:'分母为所选范围内全部处置任务，包括异常检查后自动创建的任务，以及人工登记的任务（含正常检查）。按当前处置状态归类，不按办结日期筛选。到期跟进只统计本轮提醒已到或已过的未办结任务，可能与截止逾期重叠，不相加。管理员可查看有归档的任务，同一任务多次办结计一次，重开后仍保留。'}
  };
  const printScope = (snapshot, departmentCode) => {
    if (snapshot.limited) return '本部门可见记录';
    if (!snapshot.department) return '全部部门';
    const label = typeof departmentCode === 'string' && /^[A-Z]{1,6}-[0-9]{1,6}$/.test(departmentCode) ? departmentCode : '';
    return label ? '所选部门（' + label + '）' : '所选部门（非全单位）';
  };
  const caption = (snapshot, forPrint, deptCode) => forPrint
    ? printScope(snapshot, deptCode) : snapshot.department || '全部部门';

  // Only fixed labels leave the application. No department, user or free-text
  // field enters the file name, and the seven original CSV columns stay stable.
  const workspaceLabel = snapshot => snapshot.trial ? '隔离试点' : '课设演示';
  function summaryOutputStatus(snapshot) {
    // The whole authorized employee cohort, not the number of exams/tasks.
    // Duplicate or unavailable records already fail snapshot verification.
    const headcount=aggregate.get(snapshot)?.headcount;
    if (snapshot?.status!=='ready'||!Number.isSafeInteger(headcount)) return 'unavailable';
    return headcount<5?'small-group':'ready';
  }
  const sharedNote = '管理标记、告知签收、处置仅在站内查看；汇总不是匿名化数据。';
  const trendNote = '近 6 或 12 个自然月按每 3 个月一组（含当月至统计日）。每组实际受检员工不足 5 人时，不区分零与少量、统一不列出；其余只列检查量档位，不列人数、累计或月明细。';
  function summaryOutputNote(snapshot, state) {
    if (state==='ready') return '仅输出简版汇总，不含个体标记和办理情况。';
    if (state==='small-group') return '不足 5 人，暂停打印和导出。'+
      (snapshot.limited?'仍可在本页查看。':snapshot.department?'可选「全部部门」。':'仍可在本页查看。');
    return '暂无法核对统计范围，暂停打印和导出。';
  }
  function countBand(n) {
    if (n<10) return '5–9';
    if (n<20) return '10–19';
    if (n<50) return '20–49';
    if (n<100) return '50–99';
    return '100 及以上';
  }
  // CSV and print share this allowlist. Never add corresponding totals,
  // denominator columns or narrower cuts that reveal omitted cells by subtraction.
  function shareableReport(snapshot, months) {
    if (summaryOutputStatus(snapshot)!=='ready') return null;
    const source = aggregate.get(snapshot), period = months===6 ? 6 : 12;
    const [year, month] = snapshot.today.split('-').map(Number);
    const items = [
      {title:'名册人数', value:countBand(source.headcount), unit:'人', status:'档位'},
      {title:'岗位危害登记数', value:source.hazardCount ?? '', unit:'项', status:source.hazardCount==null?'不可用':'登记总数'}
    ];
    const spans = [];
    const monthKey = back => new Date(Date.UTC(year,month-1-back,1)).toISOString().slice(0,7);
    for (let back=period-1; back>=2; back-=3) {
      const start = monthKey(back), end = monthKey(back-2);
      const distinct = new Set();
      let visits = 0;
      for (let offset=back; offset>=back-2; offset--) {
        const cohort = source.activityByMonth.get(monthKey(offset));
        if (!cohort) continue;
        visits += cohort.count;
        for (const person of cohort.people) distinct.add(person);
      }
      spans.push({title:start+' 至 '+end, value:distinct.size>=5?countBand(visits):'', unit:'次',
        status:distinct.size>=5?'档位':'未列出'});
    }
    return {items, spans, period};
  }
  function exportCsv(snapshot, departmentCode, months=12) {
    const report = shareableReport(snapshot,months);
    if (!report) return null;
    const range = caption(snapshot,true,departmentCode)+' · '+workspaceLabel(snapshot);
    const rows = [['统计日期（北京）','项目','数量或档位','单位','显示范围（非匿名）','数据状态']];
    const append = row => rows.push([snapshot.today,row.title,row.value,row.unit,range,row.status]);
    report.items.forEach(append);
    report.spans.forEach(row=>append({...row,title:'实检量：'+row.title}));
    rows.push([snapshot.today,'说明','','',range,sharedNote+trendNote]);
    const quote = v => {
      const text = String(v??'');
      return /[",\r\n]/.test(text) ? '"'+text.replaceAll('"','""')+'"' : text;
    };
    return '\uFEFF'+rows.map(row=>row.map(quote).join(',')).join('\r\n')+'\r\n';
  }
  function downloadCsv(snapshot, departmentCode, doc=globalThis.document, months=12) {
    const csv = exportCsv(snapshot,departmentCode,months);
    if (!csv || !doc?.body) return false;
    const win = doc.defaultView, url = win.URL.createObjectURL(new win.Blob([csv],{type:'text/csv;charset=utf-8'}));
    const anchor = doc.createElement('a');
    anchor.hidden = true;
    const scope=snapshot.limited?'本部门':snapshot.department?'所选部门':'全部部门';
    anchor.download = workspaceLabel(snapshot)+'-职业健康管理统计-'+scope+'-'+snapshot.today+'-趋势'+(months===6?6:12)+'个月.csv';
    anchor.href = url;
    doc.body.append(anchor);
    try { anchor.click(); }
    finally {
      anchor.remove();
      win.setTimeout(()=>win.URL.revokeObjectURL(url),30000);
    }
    return true;
  }
  function printSnapshot(snapshot, departmentCode, doc=globalThis.document, months=12) {
    if (summaryOutputStatus(snapshot)!=='ready' || !doc?.body) return null;
    const root = doc.documentElement, win = doc.defaultView, outlet = doc.createElement('div');
    if (root.hasAttribute('data-ohm-ledger-print')) return null;
    outlet.setAttribute('data-ohm-print-outlet','');
    outlet.innerHTML = renderPrintable(snapshot,departmentCode,months);
    doc.body.append(outlet);
    root.setAttribute('data-ohm-ledger-print','');
    const originalTitle=doc.title, printTitle='职业健康监护统计 '+snapshot.today;
    doc.title=printTitle;
    let finished=false;
    const reset = () => {
      if (finished) return;
      finished=true;
      outlet.remove();
      root.removeAttribute('data-ohm-ledger-print');
      if (doc.title===printTitle) doc.title=originalTitle;
      win.removeEventListener('afterprint',reset);
    };
    win.addEventListener('afterprint',reset,{once:true});
    try { win.print(); } catch (error) { reset(); throw error; }
    return reset;
  }

  // Exact counts and related drill-downs belong to the authorized screen only.
  const screenLabels = {
    checks: {title:'下次检查', unit:'人在岗'},
    signatures: {title:'告知与签收', unit:'份已登记签收'},
    dispositions: {title:'处置任务', unit:'项已办结'}
  };
  function shareLabel(value,total) {
    if(!total)return '—';
    const percent = value / total * 100;
    if(value && percent < .1)return '&lt;0.1%';
    if(value < total && percent > 99.9)return '&gt;99.9%';
    return Number(percent.toFixed(1)) + '%';
  }
  function renderMonthly(snapshot, headingId) {
    const view=monthly.get(snapshot);
    if (!view) return '';
    // Each record belongs to exactly one month. Pool the counts, not the
    // percentages, and never present a partial total as a six-month result.
    function overview(key, unit, waiting) {
      const parts=view.rows.map(row=>row[key]);
      if (parts.some(part=>part.kind==='unknown')) return '<span class="ohm-month-state">日期资料不足</span>';
      const sum=field=>parts.reduce((n,part)=>n+part[field],0);
      const total=sum('total'), completed=sum('completed'), pending=sum('pending');
      const counts=total?completed+' / '+total+' '+unit:pending?'暂无可统计记录':'暂无记录';
      return '<div class="ohm-month-overview"><strong>'+shareLabel(completed,total)+'</strong>'+
        '<span>'+counts+'</span>'+(pending?'<span class="ohm-month-waiting">'+(total?'另有 ':'')+pending+' '+unit+waiting+'</span>':'')+'</div>';
    }
    const clock='<svg aria-hidden="true" viewBox="0 0 16 16"><circle cx="8" cy="8" r="6.25"/><path d="M8 4.5V8l2.3 1.5"/></svg>';
    // Take the counts and their links from the same private partition. In the
    // isolated trial the table remains aggregate-only.
    function cell(part, pending, month, viewKey) {
      if (part.kind==='unknown') return '<span class="ohm-month-state">日期资料不足</span>';
      if (part.kind==='empty') return '<span class="ohm-month-state"><span aria-hidden="true">—</span><span class="ohm-sr">暂无记录</span></span>';
      const button=(bucket,text,caption,count)=>view.courseDrill&&count
        ? '<button type="button" class="ohm-month-drill" data-ohm-drill="'+viewKey+'|monthly_'+bucket+'_'+month+
          '" title="'+(bucket==='total'?'查看计入比例的全部记录':'查看'+caption+'的记录')+'" aria-label="'+month+' '+caption+'，'+count+(viewKey==='exams'?' 份检查':' 项处置')+
          (bucket==='pending'?'':'，'+text)+'">'+text+'</button>'
        : text;
      const pendingText=clock+part.pending+(viewKey==='exams'?' 份':' 项')+pending;
      const waiting=part.pending?'<small class="ohm-month-observing">'+button('pending',pendingText,pending,part.pending)+'</small>':'';
      if (part.kind==='pending') return '<div class="ohm-month-values"><span class="ohm-month-await">待统计</span>'+waiting+'</div>';
      const share=shareLabel(part.completed,part.total);
      return '<div class="ohm-month-values"><strong>'+button('completed',share,
        viewKey==='exams'?'检查后 30 天内签收（分子）':'当前已按期办结（分子）',part.completed)+'</strong>'+
        '<span class="ohm-meter" aria-hidden="true"><i style="--percent:'+100*part.completed/part.total+'%"></i></span>'+
        '<small>'+button('total',part.completed+' / '+part.total,'核对分母',part.total)+'</small>'+waiting+'</div>';
    }
    const method=
      '<p>此表与告知、签收事件趋势的归组方式不同；不随检查趋势的 6／12 个月切换。分母只计截至昨天（<time datetime="'+view.cutoff+'">'+view.cutoff+'</time>，北京）观察期已结束的记录。'+
      (view.courseDrill?'点击每月的比例查看按时完成的记录，点击分数查看全部计入统计的记录。观察中或未到期的记录可单独查看。':'')+'</p>';
    return '<section class="ohm-monthly" aria-labelledby="'+headingId+'-monthly">'+
      '<header><h2 id="'+headingId+'-monthly">逐月办理表现</h2><span>近 6 个自然月 · 截至 <time datetime="'+view.cutoff+'">'+view.cutoff+'</time>（北京）</span></header>'+
      '<table><caption class="ohm-sr">各月按时签收与按期办结对比</caption>'+
      '<thead><tr><th scope="col">月份</th><th scope="col">30 天内签收率<span>按实检月</span></th>'+
      '<th scope="col">按期办结率<span>按任务截止月</span></th></tr>'+
      '<tr class="ohm-month-totals"><th scope="row"><span>近 6 个月</span>合计</th><td>'+overview('signature','份','观察中')+
      '</td><td>'+overview('closure','项','未到期')+'</td></tr></thead><tbody>'+
      view.rows.map((row,index)=>'<tr><th scope="row"><time datetime="'+row.month+'">'+row.month+'</time>'+(index===0?'<span>本月</span>':'')+'</th><td data-ohm-month-signature>'+
        cell(row.signature,'观察中',row.month,'exams')+'</td><td data-ohm-month-closure>'+
        cell(row.closure,'未到期',row.month,'actions')+'</td></tr>').join('')+
      '</tbody></table><div class="ohm-month-note">— 表示当月无记录。观察中和未到期的记录暂不计入比例。</div>'+
      '<details><summary>分母与口径</summary>'+method+
      '<p>签收按实检月归组，分母为该月截至昨日距离实检已满 30 天的检查记录，包括未告知记录。统计 30 天内已登记本人签收的比例。这是比较窗口，不是法定期限。</p>'+
      '<p>办结按当前任务的截止月归组，分母为该月截至昨日已过期或于昨日到期的全部处置任务（含人工登记）。当前仍已办结且办结日不晚于截止日才计入。重开按当前状态，不重建历史月末状态。</p>'+
      '</details></section>';
  }
  function partitionMarkup(snapshot, key) {
    const info = definitions[key], panel = snapshot.panels[key];
    if (!panel) return `<section class="ohm-report-group"><div class="ohm-total"><h2>${screenLabels[key].title}</h2></div>
      <p class="ohm-unavailable">暂未读取到告知记录，无法统计签收情况。</p></section>`;
    function bucketLine(row, denominator, view, note = '', caption = row.label) {
      const value = row.count / (denominator || 1) * 100;
      const share = shareLabel(row.count, denominator);
      const details = `<span class="ohm-item-label">${caption}${note ? `<small>${note}</small>` : ''}</span>
        <span class="ohm-meter" aria-hidden="true"><i style="--percent:${value}%"></i></span>
        <strong>${row.count}<small>${info.unit}</small></strong>
        <span class="ohm-share">${share}</span>`;
      const tone = row.tone === 'urgent' && row.count ? ' data-alert' : '';
      if(!row.count)return `<div class="ohm-item">${details}<span></span></div>`;
      return `<button class="ohm-item" type="button"${tone} data-ohm-drill="${view}|${row.bucket}"
        aria-label="查看${caption}${row.count}${info.unit}，占${share}${note ? '，'+note : ''}">
        ${details}<svg viewBox="0 0 16 16" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.5"><path d="m6 3 5 5-5 5"/></svg></button>`;
    }
    const dimensions = key === 'dispositions' && panel.total ? `<div class="ohm-overlap">
      ${snapshot.archived!=null?bucketLine({label:'有归档的任务',bucket:'archived',tone:'done',count:snapshot.archived},panel.total,panel.view):''}
      ${bucketLine({label:'其中处置逾期', bucket:'late', tone:'urgent', count:snapshot.late.count}, snapshot.late.total, panel.view,
        !snapshot.late.total ? '暂无未办结任务，不计算比例' : `未办结共 ${snapshot.late.total} 项`, '逾期未办结')}
      ${snapshot.followupDue?
        bucketLine({label:followupDueLabel, bucket:'followup_due', tone:'urgent', count:snapshot.followupDue.count},
          snapshot.followupDue.total,panel.view,
          snapshot.followupDue.total?`未办结共 ${snapshot.followupDue.total} 项；勿与截止逾期相加`:'暂无未办结任务，不计算比例'):
        '<p class="ohm-unavailable">本轮跟进提醒暂不可用，未计作零。</p>'}</div>` : '';
    const label = screenLabels[key];
    const emptyNote=key==='signatures'?'所选范围暂无检查记录，不计算签收比例。':
      key==='dispositions'?'所选范围暂无处置任务，不计算办结比例。':
      '所选范围暂无在岗员工，不计算各类占比。';
    const number = panel.completion === undefined || !panel.total
      ? `<strong>${panel.total}</strong> ${panel.total ? label.unit : info.unit + info.population}`
      : `<strong>${panel.completion}</strong> ${label.unit} <span>· 分母 ${panel.total} ${info.unit}${info.population}</span>`;
    return `<section class="ohm-report-group" data-ohm-panel="${key}" aria-label="${label.title}">
      <div class="ohm-total"><h2>${label.title}</h2><p>${number}${key!=='checks'?' <span>· 不限日期</span>':''}</p></div>
      ${panel.total ? `<div class="ohm-items">${panel.rows.map(row=>bucketLine(row,panel.total,panel.view)).join('')}${dimensions}</div>`
        : `<p class="ohm-unavailable">${emptyNote}</p>`}
    </section>`;
  }
  function renderPrintable(snapshot, departmentCode, months=12) {
    const report = shareableReport(snapshot,months);
    if (!report) return null;
    const header = `<header class="ohm-print-heading"><h2>职业健康监护统计 · 简版</h2>
      <p>统计日期 ${safe(snapshot.today)}（北京）　·　显示范围：${safe(caption(snapshot, true, departmentCode))}</p>
      <p>${workspaceLabel(snapshot)} · ${snapshot.limited?'按本部门可见记录归集':'按员工当前部门归集'} · ${sharedNote}请勿随意分享。</p>
      ${snapshot.trial?'':'<p>本系统仅供模拟演练，请勿录入真实健康资料。</p>'}</header>`;
    const lines = rows => rows.map(row=>`<div class="ohm-row"><span class="ohm-row-label">${safe(row.title)}</span>
      <strong>${row.value===''?row.status:safe(row.value)+' '+row.unit}</strong><span aria-hidden="true"></span></div>`).join('');
    const section = (title,note,rows) => `<section class="ohm-panel">
      <div class="ohm-heading"><span aria-hidden="true"></span><div><h3>${title}</h3><p>${note}</p></div></div>
      <div class="ohm-series">${lines(rows)}</div></section>`;
    const sections = [
      section('范围概览','名册人数仅显示档位，不拆分在岗与离岗。',report.items),
      section('近 '+report.period+' 个月检查量',trendNote,report.spans)
    ];
    // Native print header groups repeat the same date and aggregate scope
    // without overlaying the numbers or opting into browser-generated footers.
    return `<div class="ohm-print"><table class="ohm-print-pages" role="presentation">
      <thead><tr><td>${header}</td></tr></thead>
      <tbody>${sections.map(section=>`<tr><td>${section}</td></tr>`).join('')}</tbody>
    </table></div>`;
  }
  function monthlyFilter(view,filter) {
    return ['exams','actions'].includes(view)&&/^monthly_(total|completed|pending)_([0-9]{4}-(?:0[1-9]|1[0-2]))$/.exec(filter||'');
  }
  function monthlyRecords(snapshot,view,filter) {
    const match=monthlyFilter(view,filter), report=monthly.get(snapshot);
    if(!match||!report?.courseDrill)return null;
    const row=report.rows.find(r=>r.month===match[2]);
    return row?.[view==='exams'?'signature':'closure']?.ids?.[match[1]]??null;
  }
  function hasRecord(snapshot, view, filter, recordId) {
    if(monthlyFilter(view,filter))return monthlyRecords(snapshot,view,filter)?.has(id(recordId))===true;
    return partitioned.get(snapshot)?.get(view)?.get(filter)?.has(id(recordId)) === true;
  }
  function noticeEventFilter(view,filter) {
    return view==='exams'&&/^notice_(notified|received)_([0-9]{4}-(?:0[1-9]|1[0-2]))$/.exec(filter||'');
  }
  function drillAvailable(snapshot, view, filter) {
    // The set can be empty and still be backed by a verified source.
    if(monthlyFilter(view,filter))return monthlyRecords(snapshot,view,filter)!==null;
    const event=noticeEventFilter(view,filter);
    if(event)return noticeEvents.get(snapshot)?.has(event[2])===true;
    return partitioned.get(snapshot)?.get(view)?.has(filter) === true;
  }
  function drillFor(snapshot, path) {
    const [view, filter] = typeof path === 'string' ? path.split('|') : [];
    const monthFilter=monthlyFilter(view,filter);
    if(monthFilter&&snapshot){
      const [,bucket,month]=monthFilter, set=monthlyRecords(snapshot,view,filter);
      // A refresh can move the six-month window or invalidate source dates.
      // Do not turn those situations into a wider or allegedly empty cohort.
      const dimension=view==='exams'?'实检月':'截止月';
      const label=bucket==='pending'?(view==='exams'?'观察中':'未到期'):
        bucket==='total'?(view==='exams'?'30 天签收分母':'按期办结分母'):
        view==='exams'?'30 天内已签收（分子）':'当前已按期办结（分子）';
      return Object.freeze({view,filter,label:month+' '+dimension+' · '+label,
        department:snapshot.department,asOf:snapshot.today,expectedCount:set?.size??null,unavailable:!set,
        matchesRecord:recordId=>set?.has(id(recordId))===true});
    }
    const event=noticeEventFilter(view,filter);
    if(event&&snapshot){
      const [,kind,month]=event;
      const rows=noticeEvents.get(snapshot);
      const set=rows?.get(month)?.[kind];
      // A refresh may make the event dates unavailable or move the window.
      // Never substitute zero or broaden a selected drill in those cases.
      return Object.freeze({view,filter,label:month+(kind==='notified'?' 已登记告知':' 已登记本人签收'),
        department:snapshot.department,asOf:snapshot.today,expectedCount:set?.size??null,unavailable:!set,
        matchesRecord: recordId=>set?.has(id(recordId))===true});
    }
    const set = partitioned.get(snapshot)?.get(view)?.get(filter);
    if (!set?.size) return null;
    const label = Object.values(snapshot.panels).find(p=>p?.view===view)?.rows.find(r=>r.bucket===filter)?.label
      || (filter==='late' ? '处置逾期' : filter==='pending' ? '未办结处置' : filter==='archived'?'有归档的任务':
        filter==='followup_due'?followupDueLabel:filter);
    const dates = view==='actions' && filter==='followup_due' ? projectedFollowupDates.get(snapshot) : null;
    return Object.freeze({
      view, filter, label, department:snapshot.department, asOf:snapshot.today, expectedCount:set.size,
      matchesRecord: recordId => hasRecord(snapshot, view, filter, recordId),
      ...(dates ? {followupDateFor: recordId => dates.get(id(recordId)) ?? null} : {})
    });
  }

  // Explain server-pending rows using only the authorized assignment snapshot.
  // Never turn a reason (including a missing/invalid snapshot) into an attribution.
  function pendingDepartmentReasons(events) {
    if (!Array.isArray(events)) return () => 'unclassified';
    const grouped=new Map(), evidence=new Map();
    for(const event of events){
      const key=id(event?.employee_id);
      if(!key)continue;
      if(!grouped.has(key))grouped.set(key,[]);
      grouped.get(key).push(event);
    }
    return exam=>{
      const key=id(exam.employee_id), rows=grouped.get(key);
      if(!key)return 'unclassified';
      if(!rows)return 'noHistory';
      if(!evidence.has(key)){
        let first='', last='', previous=null, lastId=0, valid=true;
        const transfers=new Set();
        for(const event of rows.sort((a,b)=>a.id-b.id)){
          const day=typeof event.created_at==='string'?event.created_at.slice(0,10):'';
          const before=event.before===null?null:event.before?.department, after=event.after?.department;
          if(!Number.isSafeInteger(event.id)||event.id<=lastId||!dateValue(day)||day<last||
            (before!==null&&(typeof before!=='string'||!before.trim()))||
            (first&&before!==previous)||typeof after!=='string'||!after.trim()){
            valid=false;break;
          }
          if(before!==null&&before!==after)transfers.add(day);
          if(!first)first=day;
          last=day;previous=after;lastId=event.id;
        }
        evidence.set(key,valid?{first, transfers}:null);
      }
      const chain=evidence.get(key);
      if(!chain)return 'inconsistentHistory';
      if(exam.exam_date<chain.first)return 'beforeHistory';
      if(chain.transfers.has(exam.exam_date))return 'sameDayTransfer';
      if(exam.exam_date===chain.first)return 'sameDayStart';
      return 'unclassified';
    };
  }

  function historicalTrend(data, {department='', months=12, today=dateFormatter.format(new Date())}={}) {
    const proof=data?.exam_department_history;
    if (!data?.user || data.user.enterprise || data.user.department || !proof || Array.isArray(proof) ||
        typeof proof!=='object' || !Array.isArray(data.exams) || !dateValue(today)) return null;
    const [year, month] = today.split('-').map(Number);
    const bins = new Map(), seen = new Set();
    let pendingReason;
    for(let back=months===6?5:11;back>=0;back--){
      const key=new Date(Date.UTC(year,month-1-back,1)).toISOString().slice(0,7);
      bins.set(key,{key,known:[],unverified:0,pending:[]});
    }
    for(const exam of data.exams){
      const key=id(exam?.id);
      if(!/^[1-9][0-9]{0,17}$/.test(key)||seen.has(key)||!dateValue(exam.exam_date))return null;
      seen.add(key);
      if(exam.exam_date>today)continue;
      const row=bins.get(exam.exam_date.slice(0,7));
      if(!row)continue;
      const verified=has(proof,key)?proof[key]:null;
      if(typeof verified!=='string'||!verified.trim()){
        row.unverified++;
        // Unknown attribution cannot be filtered by today's department. Only the
        // whole-unit view surfaces drill links, drawn from its authorized exams.
        if(!department){
          pendingReason??=pendingDepartmentReasons(data.assignments);
          row.pending.push({id:key,date:exam.exam_date,reason:has(proof,key)&&verified===null?
            pendingReason(exam):'unclassified'});
        }
      }else if(!department||verified===department)row.known.push({id:key,date:exam.exam_date,department:verified});
    }
    return [...bins.values()];
  }

  function mount(container, options) {
    const {getData, getToday, onDrill, onRetry, departmentCodes} = options;
    if (!container || typeof getData !== 'function') throw new TypeError('需要挂载节点和授权数据读取器。');
    const initial = aggregate.has(options.initialSnapshot) ? options.initialSnapshot : null;
    let department = initial?.department ?? options.department ?? '';
    const headingId = 'ohm-title-' + (++seq);
    let snapshot, finishPrint;
    function render({restoreScope = false, announce = false, reuse = null} = {}) {
      // 获取一次授权数据和统计日，屏幕、打印、钻取共用数据范围，输出指标另行限缩。
      const source = getData();
      const expanded = container.querySelector?.('details.ohm-method')?.open;
      snapshot = reuse ?? buildSnapshot(source, {department, today:getToday?.()});
      const outputStatus = summaryOutputStatus(snapshot);
      const departments = snapshot.limited?[snapshot.department]:Array.isArray(source?.employees)
        ? [...new Set(source.employees.map(x=>x?.department).filter(x=>typeof x === 'string' && x))]
          .sort((a,b)=>a.localeCompare(b,'zh-CN')) : [];
      if (snapshot.department && !departments.includes(snapshot.department)) departments.unshift(snapshot.department);
      const scopeName=d=>!snapshot.limited&&departments.includes('全部部门')?
        (d?'部门：'+d:'全部部门（全单位汇总）'):d||'全部部门';
      container.innerHTML = `<section class="ohm-ledger" aria-labelledby="${headingId}">
        <div class="ohm-screen">
          <header class="ohm-header">
            <div><div class="ohm-kicker"><span></span> 职业健康监护 / 统计</div>
              <h1 id="${headingId}" tabindex="-1">监护统计</h1>
              <p class="ohm-view-context"><span>${snapshot.trial?'隔离试点':'课设演示 · 模拟数据'}</span>
                <span>统计范围：${safe(scopeName(snapshot.department))}${snapshot.limited?'（本部门可见）':''}</span></p>
            </div>
            <div class="ohm-header-actions" data-ohm-output-gate="${outputStatus}"><p class="ohm-output-scope" id="${headingId}-output">汇总范围：${safe(printScope(snapshot))}
              <span class="ohm-output-policy" data-ohm-output-policy="${outputStatus}">${summaryOutputNote(snapshot,outputStatus)}</span></p>
              <button class="ohm-print-btn" type="button" data-ohm-print aria-describedby="${headingId}-output"${outputStatus !== 'ready' ? ' disabled' : ''}>打印汇总</button>
              <button class="ohm-print-btn" type="button" data-ohm-download aria-describedby="${headingId}-output"${outputStatus !== 'ready' ? ' disabled' : ''}>导出汇总</button></div>
          </header>
          <div class="ohm-scope">
            <label>部门
              <select data-ohm-scope aria-describedby="${headingId}-scope"${snapshot.limited?' disabled':''}>
                ${snapshot.limited?'':'<option value="">'+safe(scopeName(''))+'</option>'}
                ${departments.map(d=>`<option value="${safe(d)}"${d===snapshot.department ? ' selected' : ''}>${safe(scopeName(d))}</option>`).join('')}
              </select>
            </label>
            <div class="ohm-scope-note"><span class="ohm-sr" id="${headingId}-scope">${scopeLabel}</span>
              <span role="status" data-ohm-export-status></span>
              <time datetime="${safe(snapshot.today)}">截至 ${safe(snapshot.today)}（北京）</time>
              ${snapshot.status === 'ready' && snapshot.panels.checks ? `<button class="ohm-detail-jump" type="button" data-ohm-jump aria-controls="${headingId}-detail">跳到统计明细</button>` : ''}
            </div>
          </div>
          ${snapshot.limited?'<p class="pilot-scope-note">仅统计现属本部门的员工及在本部门登记的检查。暂无可见检查的员工可能有其他部门的记录。</p>':''}
          <div class="ohm-report" id="${headingId}-detail">${snapshot.status === 'ready' ? Object.keys(definitions).map(k=>partitionMarkup(snapshot,k)).join('')+renderMonthly(snapshot,headingId)
            : `<p class="ohm-error">统计暂不可用，请核对本地数据来源。${onRetry ? ' <button type="button" data-ohm-retry>重试读取</button>' : ''}</p>`}
          </div>
          <details class="ohm-method"${expanded?' open':''}><summary>统计口径</summary>
            <p>本期应检提醒至 ${safe(snapshot.through||'待核对')}。${snapshot.limited?'仅统计本部门可见记录。':'检查按员工当前部门归集，调岗后原有检查也计入现部门。'}所选名册不足 5 人时暂停输出。${sharedNote}${trendNote}月份选择不改变其他站内指标。</p>
            <dl>${Object.keys(definitions).map(k=>`<div><dt>${screenLabels[k].title}</dt><dd>${definitions[k].note}</dd></div>`).join('')}</dl>
          </details>
          <span class="ohm-sr" role="status" data-ohm-announcement></span>
        </div>
      </section>`;
      options.onRendered?.(container);
      if (restoreScope) container.querySelector('[data-ohm-scope]')?.focus({preventScroll:true});
      if (announce) {
        const region = container.querySelector('[data-ohm-announcement]');
        const desc = snapshot.status === 'ready'
          ? `在岗 ${snapshot.panels.checks.total} 人，${snapshot.panels.signatures ? '检查 '+snapshot.panels.signatures.total+' 份，' : '签收统计暂不可用，'}处置任务 ${snapshot.panels.dispositions.total} 项。`
          : '统计不可用。';
        requestAnimationFrame(()=> { if (region?.isConnected) region.textContent = `${scopeName(snapshot.department)}。 ${desc}`; });
      }
      return snapshot;
    }
    function click(event) {
      const target = event.target.closest('[data-ohm-jump],[data-ohm-drill],[data-ohm-print],[data-ohm-download],[data-ohm-retry]');
      if (!target || !container.contains(target) || target.disabled) return;
      if (target.hasAttribute('data-ohm-jump')) {
        const section = container.querySelector('.ohm-report [data-ohm-panel="checks"]');
        const heading = section?.querySelector('h2');
        if (!heading || !section.getClientRects().length) return;
        heading.tabIndex = -1;
        heading.focus({preventScroll:true});
        section.scrollIntoView({block:'start',behavior:'instant'});
        return;
      }
      const code = departmentCodes instanceof Map ? departmentCodes.get(snapshot.department) : undefined;
      if (target.hasAttribute('data-ohm-print') && summaryOutputStatus(snapshot)==='ready') {
        if (options.onPrint) return options.onPrint(snapshot,target);
        finishPrint?.();
        finishPrint = printSnapshot(snapshot, code, container.ownerDocument,options.getMonths?.());
      } else if (target.hasAttribute('data-ohm-download') && summaryOutputStatus(snapshot)==='ready') {
        if (options.onExport) return options.onExport(snapshot,target);
        const ok=downloadCsv(snapshot,code,container.ownerDocument,options.getMonths?.());
        const region=container.querySelector('[data-ohm-export-status]');
        if(region)region.textContent=ok?'已开始下载汇总':'暂时无法生成文件';
      } else if (target.hasAttribute('data-ohm-retry')) onRetry?.();
      else if (has(target.dataset, 'ohmDrill')) {
        const drill = drillFor(snapshot, target.dataset.ohmDrill);
        if (drill) onDrill?.(drill,snapshot);
      }
    }
    function change(event) {
      if (!event.target.matches('[data-ohm-scope]')) return;
      department = event.target.value;
      render({restoreScope:true, announce:true});
    }
    container.addEventListener('click', click);
    container.addEventListener('change', change);
    render({reuse:initial});
    return Object.freeze({
      refresh: () => render({announce:true}),
      setDepartment(value) {
        if(!snapshot || typeof value!=='string' || value===department)return;
        department=value;
        render({announce:true});
      },
      getSnapshot: () => snapshot,
      destroy() {
        finishPrint?.();
        container.removeEventListener('click', click);
        container.removeEventListener('change', change);
        container.replaceChildren();
        snapshot = null;
      }
    });
  }
  return Object.freeze({buildSnapshot, hasRecord, drillAvailable, drillFor, noticeEventSummary, historicalTrend, summaryOutputStatus, renderPrintable, exportCsv, downloadCsv, printSnapshot, mount});
});

/* 统计视图的独立来源与提醒参数面板。公开数据不读取授权业务快照。 */
;(function (root) {
  'use strict';
  // 仅收录已逐项核对的公报。报告例数、目录条目、单位管理标记分别统计。
  const reports = [
    [2022,11108,7615,7577,1879,'https://www.nhc.gov.cn/wjw/c100178/202310/03b9127a410f42a3af3191fe33a3a0d1/files/1734002358800_13240.pdf','22'],
    [2023,12087,8105,8051,2228,'https://www.nhc.gov.cn/wjw/c100178/202408/1de460738f81464280e9ed3277630e33/files/1734002454304_67772.pdf','22'],
    [2024,11289,7312,7251,2227,'https://www.nhc.gov.cn/guihuaxxs/c100133/202512/f1c3a3c617484a27a1a26a468afbaeee/files/2024%E5%B9%B4%E6%88%91%E5%9B%BD%E5%8D%AB%E7%94%9F%E5%81%A5%E5%BA%B7%E4%BA%8B%E4%B8%9A%E5%8F%91%E5%B1%95%E7%BB%9F%E8%AE%A1%E5%85%AC%E6%8A%A5-20251201161542231.pdf','22–23'],
    [2025,10237,6214,6153,2083,'https://www.nhc.gov.cn/guihuaxxs/c100133/202608/1b45959033524f48867d90e822be5394/files/2025%E5%B9%B4%E6%88%91%E5%9B%BD%E5%8D%AB%E7%94%9F%E5%81%A5%E5%BA%B7%E4%BA%8B%E4%B8%9A%E5%8F%91%E5%B1%95%E7%BB%9F%E8%AE%A1%E5%85%AC%E6%8A%A5-20260828105402342.pdf','21']
  ].map(([year,total,lung,dust,ent,url,pages])=>Object.freeze({year,total,lung,dust,ent,pages,url:url+'#page='+pages.split('–')[0]}));
  const catalog = [['尘肺及其他呼吸系统疾病',19],['皮肤病',9],['眼病',3],['耳鼻喉口腔疾病',4],['化学中毒',59],
    ['物理因素所致职业病',7],['放射性疾病',13],['传染病',5],['肿瘤',11],['肌肉骨骼疾病',2],['精神和行为障碍',1],['其他职业病',2]];
  const link=(url,text)=>`<a target="_blank" rel="noopener noreferrer" referrerpolicy="no-referrer" href="${url}">${text} <span aria-hidden="true">↗</span></a>`;
  const number=n=>n.toLocaleString('zh-CN');
  const source=row=>link(row.url,`${row.year} 年公报 · 第 ${row.pages} 页`);
  function publicCsv(row){
    return '\uFEFF全国新病例报告年度,职业病新病例总数（例）,职业性尘肺病及其他呼吸系统疾病（例）,其中职业性尘肺病（例）,职业性耳鼻喉口腔疾病（例）,其余类别合计（推算例数）,国家卫生健康委公报\r\n'+
      [row.year,row.total,row.lung,row.dust,row.ent,row.total-row.lung-row.ent,row.url].join(',')+'\r\n';
  }
  function publicPanel(host,state){
    const years=reports.map(row=>row.year);
    const coverage=years.length>2&&years.every((year,i)=>year===years[0]+i)
      ?`${years[0]}–${years.at(-1)}`:years.join('、');
    const hasReports=years.length>0;
    const max=Math.max(1,...reports.map(r=>r.total));
    host.innerHTML=`<div class="ref-line"><div><h2>全国职业病新病例</h2>
      <p>国家卫生健康委年度公报 · 全国汇总，独立于单位台账</p>
      <p>${hasReports?`内置公报摘录（${coverage} 年），可离线查看和导出；打开公报原文需要联网。`:
        '暂无内置公报摘录，不能查看或导出年度病例数。这不表示没有病例或没有已发布公报。'}</p></div>
      <button type="button" data-public-download class="ref-btn"${hasReports?'':' disabled'}>导出所选年度</button></div>
      ${hasReports?`<div class="ref-grid">
        <section><h3>年度报告新病例数</h3>
          <div class="ref-years" role="group" aria-label="选择报告年度">${reports.map(r=>
            `<button type="button" data-ref-year="${r.year}"><span>${r.year}</span><i><b style="width:${100*r.total/max}%"></b></i><strong>${number(r.total)} 例</strong></button>`).join('')}</div>
          <p>选取年份查看构成与原文。新版职业病目录自 2025 年 8 月 1 日起施行，各年按原公报分类，不能用来直接比较同口径增减。报告例数不能直接换算为发病率或本单位风险。</p></section>
        <section data-ref-detail aria-live="polite"></section>
      </div>`:''}
      <p class="ref-status" role="status"></p>
      <details class="ref-catalog"><summary>职业病分类和目录 <span>2025 年 8 月起施行 · 12 类 135 项</span></summary>
        <p>下列数字按目录逐项计数，含 4 项开放性条款。${hasReports?`上方 ${coverage} 年度统计沿用各年公报原分类，未按 2025 年新版目录重新分类。`:''}</p>
        <div>${catalog.map(([name,n])=>`<div><span>${name}</span><b>${n} 项</b></div>`).join('')}</div>
        ${link('https://www.gov.cn/zhengce/zhengceku/202412/content_6992843.htm','核对目录原文')}　${link('https://www.gov.cn/zhengce/202412/content_6992845.htm','查看修订说明')}
      </details>`;
    if(!hasReports)return;
    const status=host.querySelector('.ref-status');
    const pick=row=>{
      state.reportYear=row.year;
      status.textContent='';
      const values=[['尘肺病及其他呼吸系统疾病',row.lung],['耳鼻喉口腔疾病',row.ent],['其余类别合计',row.total-row.lung-row.ent]];
      host.querySelectorAll('[data-ref-year]').forEach(b=>b.setAttribute('aria-pressed',Number(b.dataset.refYear)===row.year));
      host.querySelector('[data-ref-detail]').innerHTML=`<div class="ref-line"><h3>${row.year} 年报告构成</h3>${source(row)}</div>
        <div class="ref-total"><strong>${number(row.total)}</strong> 例</div>
        <div class="ref-bands" aria-hidden="true">${values.map(([,v])=>`<i style="width:${100*v/row.total}%"></i>`).join('')}</div>
        ${values.map(([name,n])=>`<div class="ref-category"><i></i><span>${name}</span><b>${number(n)} 例</b><span>${(100*n/row.total).toFixed(1)}%</span></div>`).join('')}
        <p>首项含尘肺病 ${number(row.dust)} 例。其余类别为总数扣除前两项的差额。</p>`;
    };
    for(const button of host.querySelectorAll('[data-ref-year]'))button.onclick=()=>pick(reports.find(row=>row.year===Number(button.dataset.refYear)));
    pick(reports.find(r=>r.year===state.reportYear)||reports.at(-1));
    host.querySelector('[data-public-download]').onclick=()=>{
      const row=reports.find(r=>r.year===state.reportYear);
      try{
        root.OHCatalog.download('全国职业病报告-'+row.year,publicCsv(row));
        status.textContent=`已生成 ${row.year} 年全国汇总 CSV，含公报链接。`;
      }catch{status.textContent='暂时无法生成文件，请重试。';}
    };
  }
  const fields=[['reminder_days','应检提前提醒',7],['review_days','复查跟进期限',1],['restriction_days','岗位处置期限',1]];
  const defaults={version:0,reminder_days:30,review_days:7,restriction_days:7};
  const events={propose:'提交复核',approve:'复核并发布',reject:'退回提案'};
  const metrics=row=>`<dl class="ref-metrics">${fields.map(([k,name])=>`<div><dt>${name}</dt><dd><b>${row[k]}</b> 天</dd></div>`).join('')}</dl>`;
  function rulesPanel(host,{data,h,save}){
    const rules=data.rules, active=rules?.active||defaults;
    const admin=!!(data.user?.enterprise && data.user.role==='admin' && rules?.history);
    const latest=rules?.history?.[0], pending=latest?.event==='propose'?latest:null;
    const own=pending?.actor===data.user?.username;
    const button=(event,title,primary='')=>`<button type="button" class="ref-btn ${primary}" data-rule="${event}">${title}</button>`;
    host.innerHTML=`<div class="ref-line"><div><h2>内部提醒规则</h2><p>${active.version?'已发布 · 版本 '+active.version:'默认演示参数'}${active.basis?' · '+h(active.basis):''}</p></div>
      ${admin&&!pending?button('propose','调整规则','ref-primary'):''}</div>${metrics(active)}
      <p>应检提醒按已登记的下次检查日计算，包含今天和窗口末日。新建自动任务从检查日起计算跟进期限，已生成的任务保留原期限。</p>
      ${admin&&pending?`<section class="ref-pending"><div class="ref-line"><h3>待复核 · 提案 ${pending.version}</h3><span>${h(pending.actor)} 提交</span></div>
        <p>${h(pending.basis)}</p>${metrics(pending)}<div class="ref-line"><span>${own?'请另一名管理员复核发布。':'请核对制度版本与三项参数。'}</span>
        <div class="ref-actions">${button('reject',own?'撤回提案':'退回提案')}${own?'':button('approve','复核并发布','ref-primary')}</div></div></section>`:''}
      <section class="ref-guide"><h3>适用范围</h3>
        <p>这些天数用于内部办理提醒。实际检查周期按岗位、危害因素和经核定的适用要求另行确定。系统内的“需复查”表示待跟进，不能据此作出诊断。</p>
        ${link('https://www.gov.cn/zhengce/202509/content_7039414.htm','职业健康监护技术规范解读')}
        ${!data.user?.enterprise?'<p>演示库只读展示参数。企业试点可由两名管理员分别提案和发布。</p>':!rules?'<p>当前服务尚未加载规则模块，请使用新版服务。</p>':''}
      </section>${admin&&rules.history.length?`<section class="ref-history"><h3>近期变更</h3>${rules.history.map(r=>
        `<div><strong>${r.version} · ${events[r.event]}</strong><span>${h(r.actor)}</span><span>${h(r.basis)} · ${r.reminder_days} / ${r.review_days} / ${r.restriction_days} 天</span><time>${h(r.created_at.slice(0,16).replace('T',' '))}</time></div>`).join('')}</section>`:''}
      <dialog class="ref-dialog" aria-labelledby="rule-dialog-title"></dialog>`;
    if(!admin)return;
    const dialog=host.querySelector('dialog');
    for(const trigger of host.querySelectorAll('[data-rule]'))trigger.onclick=()=>{
      if(dialog.open)return;
      const event=trigger.dataset.rule, editing=event==='propose';
      const title=editing?'调整提醒规则':trigger.textContent;
      const caption=editing?'提交后需由另一名管理员复核。':event==='approve'?'发布后立即更新应检提醒和新任务期限。':'现行规则保持不变，本次提案将保留在历史中。';
      dialog.innerHTML=`<form><h2 id="rule-dialog-title">${title}</h2><p>${caption}</p>
        ${editing?`<label>制度名称与版本<input name="basis" required minlength="2" maxlength="120" placeholder="例如：设备巡检制度 V2" aria-describedby="rule-basis-help" autofocus></label>
          <p id="rule-basis-help">请勿填写个人信息。</p>
          ${fields.map(([k,name,min])=>`<label>${name}（${min} 至 60 天）<input name="${k}" type="number" required step="1" min="${min}" max="60" value="${active[k]}"></label>`).join('')}`:
          `<strong>${h(pending.basis)}</strong>${metrics(pending)}`}
        <p class="ref-error" role="alert"></p><footer><button type="button" class="ref-btn" data-cancel>取消</button><button type="submit" class="ref-btn ref-primary">${editing?events.propose:title}</button></footer></form>`;
      const form=dialog.querySelector('form'), error=form.querySelector('[role=alert]');
      let dirty=false,busy=false,stale=false,uncertain=false;
      const leave=e=>{if(dialog.isConnected&&dialog.open&&(dirty||busy)){e.preventDefault();e.returnValue='';}};
      const end=()=>{root.removeEventListener('beforeunload',leave);dialog.close();trigger.focus();};
      const cancel=()=>{if(!busy&&(!dirty||root.confirm(uncertain?'是否关闭表单？本次结果尚未确认，关闭不会撤销已保存的内容。':'要放弃尚未提交的规则修改吗？')))end();};
      form.oninput=()=>{dirty=true;};
      dialog.oncancel=e=>{e.preventDefault();cancel();};
      form.querySelector('[data-cancel]').onclick=cancel;
      form.onsubmit=async e=>{
        e.preventDefault();
        if(busy||stale||uncertain||!dialog.open)return;
        const body={event};
        if(editing){
          body.basis=form.elements.basis.value.trim();
          for(const [k] of fields)body[k]=form.elements[k].valueAsNumber;
        }
        busy=true;
        error.textContent='正在提交…';
        for(const control of form.elements)control.disabled=true;
        try{
          const commit=await save(body,rules.version);
          end();
          commit();
        }catch(err){
          stale=err.status===409&&err.message==='规则已变更，请刷新并重新核对。';
          uncertain=!err.status;
          error.textContent=stale?'规则已变更，本次未保存。'+(editing?'原输入可复制。':'原提案仅供核对。')+'请关闭表单，点顶部「刷新数据」，再核对后操作。':
            uncertain?'尚未确认本次操作是否保存。'+(editing?'原输入可复制。':'')+'请关闭表单，点顶部「刷新数据」，先核对近期变更，确认未保存再操作。':err.message;
          busy=false;
          for(const control of form.elements)control.disabled=false;
          const submit=form.querySelector('[type=submit]');
          submit.disabled=stale||uncertain;
          if(!stale&&!uncertain)submit.focus();
          else if(dialog.open&&dialog.isConnected){
            const doc=dialog.ownerDocument, active=doc.activeElement;
            if((active===submit||active===dialog||active===doc.body)&&!doc.getSelection?.()?.toString())
              form.querySelector('[data-cancel]').focus({preventScroll:true});
          }
        }
      };
      root.addEventListener('beforeunload',leave);
      dialog.showModal();
      host.disposeRule=()=>root.removeEventListener('beforeunload',leave);
    };
  }
  const historyReasonLabels={noHistory:'无岗位历史',beforeHistory:'早于首条岗位历史',sameDayStart:'与首条岗位登记同日',
    sameDayTransfer:'与部门变更登记同日',inconsistentHistory:'岗位历史不一致',unclassified:'现有资料不足以确定原因'};
  function historyPanel(panel,options){
    const {state,data,h}=options;
    const tracked=data.exam_department_history;
    const departments=[...new Set([state.department,...(data.employees||[]).map(p=>p.department),...Object.values(tracked)]
      .filter(value=>typeof value==='string'&&value.trim()))].sort((a,b)=>a.localeCompare(b,'zh-CN'));
    const scopeName=d=>departments.includes('全部部门')?(d?'部门：'+d:'全部部门（全单位汇总）'):d||'全部部门';
    let department=state.historyDepartment??state.department??'', months=state.historyMonths??12;
    const scopeMissing=Boolean(department&&!departments.includes(department));
    // Confirm a scope change only from the complete current business data.
    let scopeReset=scopeMissing&&Array.isArray(data.employees)&&Array.isArray(data.exams);
    if(scopeMissing)department='';
    const today=options.getToday?.();
    panel.innerHTML='<section class="ref-history-trend" aria-labelledby="historical-trend-heading">'+
      '<h2 id="historical-trend-heading">按检查当日部门看趋势</h2>'+
      '<p>用实检日期与系统岗位登记核对部门。「已核实」仅表示登记记录足以归组；待核实记录不归入任何部门。工作台、打印和 CSV 按当前部门统计。</p>'+
      '<p class="caption">调岗的系统登记日不等于实际生效日。迟录的调岗可能让检查仍归在旧部门；需要确认实际归属时，请查当时的名册或调岗单。</p>'+
      '<div class="ref-line"><label>检查当日部门 <select data-history-scope><option value="">'+h(scopeName(''))+'</option>'+
      departments.map(value=>'<option value="'+h(value)+'"'+(value===department?' selected':'')+'>'+h(scopeName(value))+'</option>').join('')+
      '</select></label><label>时间范围 <select data-history-period><option value="12"'+(months===12?' selected':'')+
      '>近 12 个月</option><option value="6"'+(months===6?' selected':'')+'>近 6 个月</option></select></label></div>'+
      '<p class="caption ref-history-limit" data-history-limit></p>'+
      '<details data-history-help hidden><summary>待核实记录怎么查？</summary><ul>'+
      '<li>同日登记：检查记录只有日期，不能按系统录入的先后判断。请用原检查单和人事记录核对实检时间及入岗、调岗生效时间。</li>'+
      '<li>缺少或早于岗位历史：查检查当时的人员名册或调岗单，不用现在的岗位补填。</li>'+
      '<li>历史不一致或原因未明：请档案管理人员核对原资料。证据不足就维持待核实。</li></ul>'+
      '<p>本页只用于查阅，不改动原检查或历史归属。</p></details>'+
      '<p class="caption" data-history-status role="status"></p><div data-history-results></div></section>';
    const scope=panel.querySelector('[data-history-scope]'),period=panel.querySelector('[data-history-period]');
    const result=panel.querySelector('[data-history-results]'),status=panel.querySelector('[data-history-status]');
    const limits=panel.querySelector('[data-history-limit]'),help=panel.querySelector('[data-history-help]');
    const entryList=(month,kind,items)=>{
      const pending=kind==='pending', label=pending?'全单位待核实':'已核实';
      const monthAttr=pending?'data-history-pending-month':'data-history-month';
      const command=pending?'history-pending-exam':'history-exam';
      const restore=state.historyOpenEntry;
      return '<details '+monthAttr+'="'+month+'"'+
        (restore?.department===department&&restore.month===month&&restore.kind===kind?' open':'')+
        '><summary aria-label="'+month+' '+label+'，核对 '+items.length+' 份">核对 '+items.length+' 份</summary><ul>'+
        items.map(item=>{
          const reason=pending?historyReasonLabels[item.reason]??historyReasonLabels.unclassified:'';
          return '<li><button type="button" class="ref-btn" data-a="record" data-command="'+command+
            '" data-kind="exams" data-id="'+item.id+'" aria-label="查看检查 #'+item.id+'，'+item.date+'，'+
            (pending?'待核实：'+reason:h(item.department))+'">'+item.date+' · #'+item.id+
            (pending?'<br><small class="caption">'+reason+'</small>':!department?' · '+h(item.department):'')+
            '</button></li>';
        }).join('')+'</ul></details>';
    };
    const render=()=>{
      limits.textContent=department?
        '右列是全单位数量，不归入所选部门。切回「'+scopeName('')+'」可核对原检查。':
        '展开当月待核实列表，可看到原因并打开原检查。详情里的当前岗位不代表检查当日部门。';
      const rows=root.OHMonitoringLedger.historicalTrend(data,{department,months,today});
      if(!rows){status.textContent='暂无法核对检查部门历史。';result.replaceChildren();help.hidden=true;return;}
      if(scopeReset)state.historyDepartment='';
      const known=rows.reduce((sum,row)=>sum+row.known.length,0);
      const pending=rows.reduce((sum,row)=>sum+row.unverified,0);
      help.hidden=Boolean(department)||!pending;
      status.textContent=(scopeReset?'原筛选部门已不在可选范围，已切换到全部部门。 ':'')+
        scopeName(department)+' · 已核实 '+known+' 份。同期全单位 '+pending+' 份部门待核实，不计入已核实量。';
      result.innerHTML='<table aria-label="按检查当日部门统计的逐月检查量">'+
        '<thead><tr><th scope="col">检查月份</th><th scope="col">已核实</th><th scope="col">全单位待核实</th></tr></thead><tbody>'+
        rows.map(row=>'<tr><th scope="row">'+row.key+'</th><td>'+
          (row.known.length?entryList(row.key,'known',row.known):'0 份')+'</td><td>'+
          (row.pending.length?entryList(row.key,'pending',row.pending):row.unverified+' 份')+'</td></tr>').join('')+'</tbody></table>';
    };
    result.addEventListener('click',event=>{
      const link=event.target.closest('[data-command="history-exam"],[data-command="history-pending-exam"]');
      const origin=link?.closest('details[data-history-month],details[data-history-pending-month]');
      if(origin)state.historyOpenEntry={department,month:origin.dataset.historyMonth||origin.dataset.historyPendingMonth,
        kind:origin.hasAttribute('data-history-pending-month')?'pending':'known'};
    });
    scope.onchange=()=>{scopeReset=false;state.historyDepartment=department=scope.value;render();};
    period.onchange=()=>{state.historyMonths=months=period.value==='6'?6:12;render();};
    render();
  }
  function mount(container,options){
    const head=container?.querySelector?.('.ohm-header');
    if(!head||!head.after)return;
    const {state}=options;
    const switcher=document.createElement('div'), panel=document.createElement('div');
    switcher.className='ref-switch';panel.className='ref-panel';
    switcher.setAttribute('role','group');switcher.setAttribute('aria-label','统计视图');
    const history=options.data?.user && !options.data.user.enterprise && !options.data.user.department &&
      options.data.exam_department_history && !Array.isArray(options.data.exam_department_history) &&
      typeof options.data.exam_department_history==='object';
    const views={unit:'本单位',...(history?{history:'检查当日部门'}:{}),national:'全国公开数据',rules:'提醒规则'};
    switcher.innerHTML=Object.entries(views).map(([key,label])=>`<button type="button" data-report-view="${key}">${label}</button>`).join('');
    head.after(switcher,panel);
    let activeView=null;
    const select=key=>{
      // Selecting the current view is not a refresh. Keep any expanded
      // monthly records or guidance in place until the view actually changes.
      if(key===activeView)return;
      activeView=key;
      state.reportView=container.dataset.reportView=key;
      for(const b of switcher.children)b.setAttribute('aria-pressed',b.dataset.reportView===key);
      panel.hidden=key==='unit';
      if(key==='national')publicPanel(panel,state);
      if(key==='rules')rulesPanel(panel,options);
      if(key==='history')historyPanel(panel,options);
    };
    for(const b of switcher.children)b.onclick=()=>select(b.dataset.reportView);
    select(Object.hasOwn(views,state.reportView)?state.reportView:'unit');
    return ()=>panel.disposeRule?.();
  }
  root.OHReference=Object.freeze({mount});
})(globalThis);
