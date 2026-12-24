/* 台账的视图偏好只记录列索引和每页条数。业务查询留在登录会话中。 */
(() => {
  'use strict';
  const pageSizes = Object.freeze([10, 20, 50]);
  const saved = new Map();
  const key = table => 'oh:catalog:v1:' + table;
  function view(table, count) {
    if (!saved.has(table)) {
      let value;
      try { value = JSON.parse(localStorage.getItem(key(table))); } catch { /* 受限环境仍可调整当前窗口 */ }
      const hidden = Array.isArray(value?.hidden) ? value.hidden : [];
      saved.set(table, {
        size: pageSizes.includes(value?.size) ? value.size : 10,
        hidden: hidden.filter(i => Number.isInteger(i) && i > 0 && i < count),
      });
    }
    const { size, hidden } = saved.get(table);
    const columns = Array.from({ length: count }, (_, i) => i).filter(i => !hidden.includes(i));
    return { size, columns };
  }
  function update(table, count, { size, column, visible, reset }) {
    view(table, count);
    const pref = saved.get(table);
    if (pageSizes.includes(size)) pref.size = size;
    if (reset) pref.hidden = [];
    if (Number.isInteger(column) && column > 0 && column < count) {
      pref.hidden = pref.hidden.filter(i => i !== column);
      if (!visible) pref.hidden.push(column);
    }
    try { localStorage.setItem(key(table), JSON.stringify(pref)); } catch { /* 内存偏好仍然有效 */ }
    return view(table, count);
  }
  function canExport(data, table) {
    return data?.user?.role === 'admin' && data.capabilities?.ledgerExport === true &&
      ['employees', 'hazards', 'exams', 'actions', 'audit'].includes(table);
  }
  function download(name, csv) {
    const href = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
    const link = document.createElement('a');
    link.href = href;
    link.download = name + '.csv';
    try { link.click(); }
    finally { setTimeout(() => URL.revokeObjectURL(href), 1000); }
  }
  const glyph = paths => '<svg aria-hidden="true" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round">' + paths + '</svg>';
  function controls(table, headers, data, btn) {
    const { columns } = view(table, headers.length);
    const checkboxes = headers.map((label, i) =>
      '<label><input type="checkbox" data-ledger-column="' + i + '"' +
        (columns.includes(i) ? ' checked' : '') + (!i ? ' disabled' : '') + '>' + label + '</label>').join('');
    const edit = glyph('<rect x="2" y="3" width="16" height="14" rx="2"/><path d="M7 3v14m6-14v14"/>');
    const down = glyph('<path d="M10 2v10m-4-4 4 4 4-4M3 13v3a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-3"/>');
    return '<div class="catalog-options"><button type="button" popovertarget="catalog-columns" class="catalog-tool">' +
      edit + '显示列</button><div id="catalog-columns" role="group" aria-label="显示列" popover>' +
      '<header>显示列' + btn('ledger-all-columns', '全部显示', '', 'text-action') + '</header>' +
      checkboxes + '</div>' + (canExport(data, table)
        ? btn('ledger-export', down + '导出全部匹配', 'title="导出当前筛选的所有页（仅可见列，CSV）" aria-label="导出全部匹配结果（当前筛选的所有页，CSV）"', 'catalog-tool')
        : '') + '</div>';
  }
  function pagination(page, pages, size, btn) {
    const capacity = '<select id="ledger-size" aria-label="每页条数">' + pageSizes.map(n =>
      '<option value="' + n + '"' + (n === size ? ' selected' : '') + '>' + n + ' 条 / 页</option>').join('') + '</select>';
    if (pages < 2) return capacity;
    const first = Math.max(1, Math.min(page - 1, pages - 2));
    const numbers = [];
    for (let i = first; i <= Math.min(pages, first + 2); i++) {
      numbers.push(btn('ledger-page', i, 'data-page="' + i + '" aria-label="第 ' + i + ' 页"' +
        (page === i ? ' aria-current="page"' : ''), 'btn catalog-number'));
    }
    return capacity + '<div class="catalog-pages">' + btn('previous', '上一页', page === 1 ? 'disabled' : '') +
      numbers.join('') + btn('next', '下一页', page === pages ? 'disabled' : '') + '</div>';
  }
  const shortColumnsWindow = window.matchMedia?.('(max-height: 480px)');
  if (shortColumnsWindow) window.addEventListener?.('resize', () => {
    if (!shortColumnsWindow.matches) return;
    const active = document.activeElement;
    if (!active?.matches('input[data-ledger-column]:enabled')) return;
    const menu = active.closest('#catalog-columns:popover-open');
    if (!menu || menu.scrollHeight <= menu.clientHeight) return;
    // Keep the existing keyboard focus in view without scrolling the ledger.
    const target = active.getBoundingClientRect(), clip = menu.getBoundingClientRect();
    const margin = 4;
    const top = clip.top + menu.clientTop + margin;
    const bottom = top + menu.clientHeight - 2 * margin;
    if (target.top < top) menu.scrollTop -= Math.ceil(top - target.top);
    else if (target.bottom > bottom) menu.scrollTop += Math.ceil(target.bottom - bottom);
  });
  window.OHCatalog = Object.freeze({ view, update, controls, pagination, canExport, download });
})();
