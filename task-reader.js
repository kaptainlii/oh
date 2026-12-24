/* One authorized snapshot per render. app.js owns all actions, selection and focus. */
(function (root) {
  'use strict';

  const escape = value => String(value ?? '').replace(/[&<>"']/g, char =>
    ({'&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;'}[char]));
  const arrow = '<svg aria-hidden="true" width="14" height="14" viewBox="0 0 16 16" fill="none"><path d="M4 12 12 4 M4.5 4H12v7.5" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/></svg>';
  const check = '<svg aria-hidden="true" width="12" height="12" viewBox="0 0 12 12" fill="none"><path d="m2.4 6 2.7 2.6 4.6-5.1" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"/></svg>';
  const date = value => `<time datetime="${escape(value)}">${escape(value)}</time>`;
  const target = (kind, id) => `data-kind="${kind}" data-id="${escape(id)}"`;
  const fact = (label, value) => `<div><dt>${label}</dt><dd>${value}</dd></div>`;

  function deadline(task, today) {
    if (!task.due_date) return '未安排';
    const value = date(task.due_date);
    if (!['open', 'in_progress'].includes(task.status)) return value;
    // Compare calendar dates, independently of the browser's local time zone.
    const elapsed = (Date.parse(today + 'T00:00:00Z') - Date.parse(task.due_date + 'T00:00:00Z')) / 86400000;
    if (elapsed > 0) return value + `<span class="reader-overdue">逾期 ${elapsed} 天</span>`;
    if (elapsed === 0) return value + '<span class="reader-due">今日到期</span>';
    return value;
  }

  function step(stage, title, value) {
    const current = stage === 'next' ? ' aria-current="step"' : '';
    return `<li data-stage="${stage}"${current}><i aria-hidden="true">${stage === 'done' ? check : ''}</i>
      <span>${title}</span><span>${value}</span></li>`;
  }

  function progress({exam, notice, phase}, {data, admin, today, lab, btn}) {
    if (!exam) return '<p class="reader-unavailable">关联检查不可用</p>';
    const writable = admin && exam.exam_date && exam.exam_date <= today;
    const canNotify = writable && data.capabilities?.noticeExamRevision === true && exam._revision;
    const register = (command, label) => btn('quick-note', label + arrow,
      `${target('exams', exam.id)} data-command="${command}"`, 'track-action');
    const mark = exam.outcome
      ? `<small class="exam-label" data-outcome="${escape(exam.outcome)}">${escape(lab(exam.outcome))}</small>` : '';
    const type = exam.exam_type ? escape(lab(exam.exam_type)) + '检查' : '职业健康检查';
    let path = step(exam.exam_date ? 'done' : 'unknown', type + mark, exam.exam_date ? date(exam.exam_date) : '日期不可用');
    if (phase === 'unavailable') {
      path += step('unknown', '告知与签收', '数据不可用');
    } else if (phase === 'unnotified') {
      path += step('next', '书面告知', canNotify ? register('notice', '登记告知') : '未登记告知');
      path += step('later', '本人签收', '需先登记告知');
    } else {
      const notified = notice?.notified_on;
      path += step(notified ? 'done' : 'unknown', '书面告知', notified ? date(notified) : '日期不可用');
      path += notice?.receipt_on
        ? step('done', '本人签收', date(notice.receipt_on))
        : step('next', '本人签收', writable && notified ? register('receipt', '登记签收') : '待登记签收');
    }
    return `<ol class="exam-path" role="list" aria-label="检查与告知进度">${path}</ol>`;
  }

  function render(options) {
    const {data, record, admin, today, lab, btn, actions, arrows = '', index, total, icon = () => ''} = options;
    const route = root.OHRoute.journey(data, record);
    const {employee, exam} = route;
    const link = (kind, id, text) => btn('record', escape(text) + arrow, target(kind, id), 'record-hop');
    const position = Number.isInteger(index) && Number.isInteger(total) && index >= 0 && index < total
      ? `<span class="reader-position" aria-label="第 ${index + 1} 项，共 ${total} 项">${index + 1} / ${total}</span>` : '';
    const departed = employee?.status === 'inactive';
    const retained = departed ? [employee.department,employee.job].filter(Boolean).join(' · ') : '';
    const role = (departed ? [employee.code,'已离岗',retained && '档案留存岗位：'+retained] :
      [employee?.code,employee?.department,employee?.job]).filter(Boolean).map(escape).join(' · ');
    const person = employee
      ? link('employees', employee.id, employee.name) + (role ? `<span class="reader-role">${role}</span>` : '')
      : '未关联员工';
    const editable = admin && record._revision && record.status !== 'closed' && actions;
    const ticket = '处置任务 #' + record.id;
    const controls = editable ? actions :
      `<div class="preview-tools">${btn('record', '查看任务详情', target('actions', record.id), 'btn')}</div>`;
    const result = !admin || !record.resolution ? '' : record.status === 'closed'
      ? fact('处理结果', escape(record.resolution)) : ['open','in_progress'].includes(record.status)
      ? fact('办理记录（未办结）', link('actions', record.id, '查看本轮已填记录')) : '';
    const examLink = exam ? link('exams', exam.id, '查看检查 #' + exam.id) : '';
    const factors = (Array.isArray(data.hazards)?data.hazards:[]).filter(item => employee && item.department===employee.department && item.job===employee.job);
    const hazardLabel = root.OHRoute.hazardLabeler?.(factors) || (item=>item.name);
    const emptyHazards = root.OHRoute.currentPostHazardEmpty?.(data,employee,factors);
    // A task can remain open after departure. These links are to the currently
    // visible register for the retained job, not a personal exposure history.
    const hazardHeading = icon('hazards') + (departed ? '留存岗位登记' : '现岗危害');
    const departedNote = departed ? '<span class="caption">按档案留存岗位匹配，不代表个人接触记录。</span>' : '';
    const context = factors.length ? fact(hazardHeading, factors.map(item=>link('hazards',item.id,hazardLabel(item))).join('')+departedNote) :
      emptyHazards ? fact(hazardHeading, '<span class="caption">'+escape(emptyHazards)+'</span>') : '';
    const tile = employee ? '<span class="name-tile" data-hue="'+(employee.id%5)+'" aria-hidden="true">'+escape(Array.from(employee.name)[0])+'</span>' : '';
    const employeeLine = '<div class="subject-line">'+tile+person+'</div>';
    return `<aside class="preview route-preview task-reader" id="workbench-task-preview" aria-labelledby="workbench-preview-title">
      <div class="reader-bar">
        <span class="reader-ticket">${icon('actions')}${editable ? link('actions', record.id, ticket) : data.user?.department?'本部门 · 只读':escape(ticket)}</span>
        ${position}${arrows}
      </div>
      <div class="reading-body"><div class="reader-heading">
        <h2 id="workbench-preview-title" tabindex="-1">${escape(record.title)}</h2>
        <span class="reader-status" data-status="${escape(record.status)}">${escape(lab(record.status))}</span>
      </div>
      ${employeeLine}
      <dl class="reader-facts task-context">
        ${fact(icon('people')+'责任人', escape(data.user?.department?'未授权查看':record.owner || '—'))}
        ${fact(icon('calendar')+'截止日期', deadline(record, today))}
        ${result}
      </dl>
      ${controls}
      ${root.OHFollowups?.render(data, record) || ''}
      <section class="reader-exam">
        <div class="reader-heading"><h3>检查与告知</h3>${examLink}</div>
        ${progress(route, options)}
        ${context?'<dl class="reader-facts exposure-context">'+context+'</dl>':''}
      </section>
      </div>
    </aside>`;
  }

  root.OHTaskReader = Object.freeze({render});
})(globalThis);
