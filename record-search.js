// Search only the visible business fields in the current authorized snapshot.
// Do not cache records or queries between calls (the account may have changed).
(function (root) {
  'use strict';

  const limit = 8;
  // Preserve ledger order for #ID. Build employee and exam lookups before tasks.
  const names = {
    employees: '员工档案', hazards: '岗位危害', exams: '实际检查',
    actions: '处置任务', plans: '应检计划'
  };
  const rowsOf = (data, k) => Array.isArray(data?.[k]) ? data[k] : [];
  const normalize = value => String(value ?? '').trim().normalize('NFKC').toLocaleLowerCase();
  const pending = row => row.status === 'open' || row.status === 'in_progress';

  function level(text, query) {
    const value = normalize(text);
    return value === query ? 1 : value.startsWith(query) ? 2 : value.includes(query) ? 3 : Infinity;
  }

  // Keep the best few rows of each kind, even if the snapshot is not date ordered.
  function keep(list, hit) {
    const {k, row} = hit;
    let at = list.length;
    if (k === 'actions' && pending(row)) {
      while (at && (row.due_date || '9999-12-31') < (list[at - 1].row.due_date || '9999-12-31')) at--;
    } else if (k === 'exams') {
      while (at) {
        const prior = list[at - 1].row;
        if ((prior.exam_date || '') > (row.exam_date || '') ||
            (prior.exam_date === row.exam_date && prior.id >= row.id)) break;
        at--;
      }
    }
    if (at < limit) {
      list.splice(at, 0, hit);
      if (list.length > limit) list.pop();
    }
  }

  function match(value, data) {
    const query = normalize(value);
    const result = {query, rows: [], count: 0};
    if (!query || query === '#') return result;
    // Only numeric # references identify ledger rows; a literal # in a work code is searchable text.
    const reference = /^#\s*([0-9]+)$/u.exec(query)?.[1].replace(/^0+(?=[0-9])/u, '');
    const literalCodes = [];
    let hasLiteralCode = false;
    const staff = new Map();
    const exams = new Map();
    // Exact employee code, exact text, prefix, substring. Within each tier:
    // profiles and catalogs, unfinished tasks, recent exams, completed tasks.
    const tiers = Array.from({length: 4}, () => [[], [], [], []]);
    for (const k of Object.keys(names)) {
      for (const row of rowsOf(data, k)) {
        if (!Number.isSafeInteger(row?.id) || row.id <= 0) continue;
        if (k === 'employees') staff.set(row.id, row);
        if (k === 'exams') exams.set(row.id, row);
        const employee = k === 'actions' ? staff.get(exams.get(row.exam_id)?.employee_id) :
          k === 'exams' ? staff.get(row.employee_id) : null;
        const label = k === 'exams' ? employee?.name || '检查记录' :
          k === 'employees' || k === 'hazards' ? row.name : row.title || '记录';
        const hit = {k, row, label};
        if (reference !== undefined) {
          // Keep exact record numbers first; only a fully matching employee code
          // is a second interpretation. Never expand to that employee's records.
          const workCode = k === 'employees' && normalize(row.code) === query;
          hasLiteralCode ||= workCode;
          if (String(row.id) === reference) {
            result.count++;
            if (result.rows.length < limit) result.rows.push(hit);
          } else if (workCode) {
            result.count++;
            if (literalCodes.length < limit) literalCodes.push(hit);
          }
          continue;
        }
        let score = level(label, query);
        let group = 0;
        if (k === 'employees') {
          const code = level(row.code, query);
          score = code === 1 ? 0 : Math.min(score, code);
        } else if (k === 'actions') {
          group = pending(row) ? 1 : 3;
          score = Math.min(score, level(row.owner, query), level(employee?.name, query), level(employee?.code, query));
        } else if (k === 'exams') {
          group = 2;
          score = Math.min(score, level(row.exam_date, query), level(employee?.code, query));
        }
        if (!Number.isFinite(score)) continue;
        result.count++;
        keep(tiers[score][group], hit);
      }
    }
    if (reference !== undefined) {
      if (hasLiteralCode && result.rows.length && result.count > 1) result.numericCodeCollision = true;
      result.rows.push(...literalCodes.slice(0, limit - result.rows.length));
      return result;
    }
    // When many employees share a name, leave room for the first related
    // task and exam without displacing an exact match for a weaker match.
    for (const tier of tiers) {
      const groups = tier.filter(group => group.length);
      // Closed tasks fill remaining slots only. Never crowd out open work.
      const priority = groups.length - Number(tier[3].length > 0);
      for (const [i, group] of groups.entries()) {
        const room = limit - result.rows.length;
        if (!room) return result;
        const reserve = Math.max(0, priority - i - 1);
        const take = Math.max(1, room - reserve);
        result.rows.push(...group.slice(0, take));
      }
    }
    return result;
  }

  function deadline(row, today) {
    if (!pending(row) || !row.due_date) return '';
    if (row.due_date === today) return '今天到期';
    if (row.due_date < today) {
      const days = (Date.parse(today) - Date.parse(row.due_date)) / 86400000;
      if (Number.isInteger(days)) return '逾期 ' + days + ' 天';
    }
    return row.due_date + ' 到期';
  }

  // Plain text only. The caller escapes the complete string for its HTML context.
  function detail(k, row, data, lab = value => value, today) {
    if (!row || !Object.hasOwn(names, k)) return '';
    let fields;
    if (k === 'employees') fields = [row.code, row.department, row.job];
    if (k === 'hazards') fields = [row.department, row.job];
    if (k === 'plans') fields = [row.due_on];
    if (k === 'exams' || k === 'actions') {
      const exam = k === 'exams' ? row : rowsOf(data, 'exams').find(e => e?.id === row.exam_id);
      const employee = exam && rowsOf(data, 'employees').find(p => p?.id === exam.employee_id);
      fields = k === 'exams' ? [employee?.code, row.exam_date, lab(row.exam_type)] :
        [employee?.name, employee?.code, lab(row.status), deadline(row, today), row.owner];
    }
    return [fields.filter(Boolean).join(' · '), names[k] + ' #' + row.id].filter(Boolean).join('　');
  }

  function describe(hit, data, lab, today, query) {
    const {k, row, label} = hit;
    const type = names[k] + ' #' + row.id;
    let title = label;
    if (k === 'plans') return {title, type, info: row.due_on ? '截止 ' + row.due_on : ''};
    if(k === 'exams'){
      const person = rowsOf(data,'employees').find(p => p.id === row.employee_id);
      title = row.exam_type ? lab(row.exam_type) + '检查' : '检查记录';
      // An authorized exam keeps its own stored management mark. A related task does not change it.
      const mark = ['normal','review','restriction'].includes(row.outcome) && lab(row.outcome);
      return {title, type, info: [person?.name, person?.code, row.exam_date,
        mark && '管理标记：' + mark].filter(Boolean).join(' · ')};
    }
    const record = k === 'actions' && (!row.owner || !normalize(row.owner).includes(query)) ?
      {...row, owner:null} : row;
    const statusLabel = value => {
      if (!['open','in_progress','closed'].includes(value)) return '';
      const text = lab(value);
      return text ? '处置状态：' + text : '';
    };
    const info = detail(k,record,data,k === 'actions' ? statusLabel : lab,today);
    return {title,type,info:info === type ? '' : info.slice(0,-type.length-1)};
  }
  root.OHSearch = Object.freeze({match, detail, describe});
})(typeof window === 'undefined' ? globalThis : window);
