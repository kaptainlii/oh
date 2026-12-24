/* Hazard editor, local/offline UI and pure transaction controller. No storage, URLs, dependencies. */
(function (root, build) {
  'use strict';
  const exported = build();
  if (typeof module === 'object' && module.exports) module.exports = exported;
  else Object.defineProperty(root, 'OHHazardEditor', { value: exported, configurable: true });
})(globalThis, function () {
  'use strict';

  const FIELDS = Object.freeze(['name', 'category', 'department', 'job', 'level', 'measures']);
  const NAMES = Object.freeze({ name: '危害因素名称', category: '类别', department: '部门', job: '岗位', level: '等级', measures: '防护措施' });
  const LEVELS = Object.freeze({ low: '低', medium: '中', high: '高' });
  const LIMIT = key => key === 'measures' ? 2000 : 80;
  const logical = values => Object.fromEntries(FIELDS.map(k => [k, String(values?.[k] ?? '').trim()]));
  const raw = values => Object.fromEntries(FIELDS.map(k => [k, String(values?.[k] ?? '')]));
  const bytesEqual = (a, b) => FIELDS.every(k => a?.[k] === b?.[k]);
  const positionFields = ['department','job'];
  const mixesPosition = (before,current,fresh) => {
    const merged = k => current[k] !== before[k] ? current[k] : fresh[k];
    return positionFields.every(k => current[k] && fresh[k]) && positionFields.some(k => merged(k) !== current[k]) &&
      positionFields.some(k => merged(k) !== fresh[k]);
  };
  const hasRev = row => typeof row?._revision === 'string' && /^[a-f\d]{64}$/i.test(row._revision);
  const isId = id => Number.isSafeInteger(id) && id > 0;
  const identity = source => source?.user?.role === 'admin' && typeof source.user.username === 'string'
    && source.user.username.length > 0 ? source.user.username : null;
  const retryCapability = source => Array.isArray(source?.capabilities?.createRetry) && source.capabilities.createRetry.includes('hazards');
  function validate(draft) {
    const values = logical(draft), errors = {};
    for (const k of FIELDS) {
      const value = values[k];
      if (!value && k !== 'measures') errors[k] = '请填写' + NAMES[k] + '。';
      else if ([...value].length > LIMIT(k)) errors[k] = NAMES[k] + '不能超过 ' + LIMIT(k) + ' 个字符。';
      else if (value.includes('\0') || (k !== 'measures' && /[\p{C}\p{Z}]/u.test(value.replace(/ /g,'')))) errors[k] = NAMES[k] + '含不可显示字符。';
      else if (k === 'level' && !Object.hasOwn(LEVELS, value)) errors[k] = '请选择有效的等级。';
    }
    return errors;
  }
  function exposure(people, values) {
    const { department, job } = logical(values);
    if (!department || !job) return null;
    return (people || []).filter(person => person.status === 'active' && person.department === department && person.job === job).length;
  }
  const msg = (e, fallback) => typeof e?.message === 'string' && e.message.trim() ? e.message.trim() : fallback;
  class MissingReceipt extends Error {}

  function createController({ record, session, getSession = () => session, request, mintKey = () => globalThis.crypto?.randomUUID?.(), onUpdate = () => {}, onReviewedPeople = () => {}, onAdoptPositions = () => {} }) {
    const openedSource = getSession(), opened = openedSource?.user, user = identity(openedSource);
    const sameCourse = source => identity(source)===user && opened?.enterprise!==true &&
      source?.user?.enterprise!==true && source?.user?.department===opened?.department;
    if (!user) throw new Error('仅管理员可登记或编辑危害因素。');
    if (record !== undefined && record !== null && !isId(record.id)) throw new Error('无效的危害因素编号。');
    if (typeof request !== 'function') throw new Error('缺少本地服务请求函数。');
    const editing = !!record, id = record?.id;
    const supportsRetry = !editing && retryCapability(getSession());
    let audience = () => identity(getSession()) === user;
    let key = null;
    try { if (supportsRetry) key = mintKey(); } catch {}
    if (typeof key !== 'string' || !/^[a-zA-Z0-9_-]{16,80}$/.test(key)) key = null;
    let base = raw(record || { level: 'medium' }), draft = { ...base };
    let revision = hasRev(record) ? record._revision : null;
    let pending = false, terminated = false, phase = editing && !revision ? 'versionMissing' : supportsRetry && !key ? 'keyMissing' : 'ready';
    let sent = null, sentOriginal = null, latest = null, authorizedReview = false, matches = [], reviewNote = '', error = '', errors = {}, receipt = null;
    let reviewedPositions = null;
    const noChangeError = '没有需要保存的有效修改。';
    const changeSet = () => FIELDS.filter(k => draft[k] !== base[k]);
    const read = () => {
      const current = logical(draft), baseNorm = logical(base);
      return {
        editing, id, draft: { ...draft }, dirty: changeSet().length > 0, pending, phase, errors: { ...errors },
        error: error || (Object.keys(errors).length ? '请核对标记的字段。' : ''),
        sent: sent ? { ...sent } : null, latest: latest ? { ...latest } : null, matches: [...matches],
        reviewNote: reviewNote + (latest && mixesPosition(baseNorm,current,logical(latest)) ?
          ' 部门与岗位会保留草稿中的完整组合，不会自动拼出第三种组合。' : ''),
        originalCreateChanged: phase === 'createUnknown' && !bytesEqual(current,sentOriginal),
        mayRetryCreate: phase === 'createUnknown' && authorizedReview && bytesEqual(current, sentOriginal) && supportsRetry && !!key && !pending && audience(),
        mayAdopt: editing && !!latest && hasRev(latest) && ['editConflict','editUnknown','versionMissing'].includes(phase) && !pending && audience(),
        latestChanges: latest ? FIELDS.filter(k => logical(latest)[k] !== baseNorm[k]) : [],
        conflicts: latest ? FIELDS.filter(k => current[k] !== baseNorm[k] && logical(latest)[k] !== baseNorm[k] && current[k] !== logical(latest)[k]) : [],
        maySubmit: phase === 'ready' && !pending && audience() && (!editing || !!revision),
        mayReview: ['createUnknown','createConflict','editUnknown','editConflict','versionMissing','identity'].includes(phase) && !pending && audience(),
        receipt
      };
    };
    const update = () => { if (!terminated) onUpdate(read()); };
    const set = (field,value) => {
      if (terminated || pending || !FIELDS.includes(field)) return false;
      if (!audience()) { phase = 'identity'; update(); return false; }
      draft[field] = String(value ?? '');
      if (phase === 'ready' && error === noChangeError && draft[field].trim() !== base[field].trim()) error = '';
      // After a local rejection, keep the marked fields in sync with the current draft.
      if (Object.keys(errors).length) errors = validate(draft);
      update();
      return true;
    };
    const transportReview = async () => {
      const value = await request('bootstrap','GET');
      if (!audience() || identity(value) !== user || !Array.isArray(value?.hazards)) {
        throw new Error('当前无法在原管理员会话核对记录，请重新登录同一账号后再试。');
      }
      return value;
    };
    function unknown(firstDraft, originalFull) {
      sent = Object.freeze({ ...firstDraft });
      sentOriginal = Object.freeze({ ...originalFull });
      latest = null; authorizedReview = false; matches = []; reviewNote = '';
      phase = editing ? 'editUnknown' : 'createUnknown';
      error = editing ? '没有收到修改回执。结果未知，请只读核对，不要重复保存。'
        : '没有收到新增回执。结果未知，请先核对记录，不要另外新增。';
    }
    function knownFailure(err, firstDraft, originalFull) {
      latest = null; authorizedReview = false; matches = []; reviewNote = '';
      if (err?.status === 409) {
        sent = Object.freeze({ ...firstDraft });
        sentOriginal = Object.freeze({ ...originalFull });
        phase = editing ? 'editConflict' : 'createConflict';
        error = editing ? '检测到版本或记录冲突，本次修改未保存。原草稿仍在。'
          : '提交标识或新记录存在冲突。不要另建，请先核对已有记录。';
      } else if (err?.status === 401 || err?.status === 403) {
        phase = 'identity';
        error = '当前登录无权保存。未改动当前草稿，请用原管理员会话核对后继续。';
      } else {
        phase = 'ready';
        error = msg(err, '表单未通过本地服务校验，请核对后再保存。');
      }
    }
    const validatedReceipt = value => {
      if (!isId(value?.id) || value.record?.id !== value.id || (editing && value.id !== id)
          || (supportsRetry && typeof value.replayed !== 'boolean')
          || FIELDS.some(k => typeof value.record[k] !== 'string')) throw new MissingReceipt();
      return value;
    };
    async function submit({ retry = false } = {}) {
      if (terminated || pending) return null;
      if (!audience()) { phase = 'identity'; error = '当前登录无权保存，草稿未发送。'; update(); return null; }
      if (retry ? !read().mayRetryCreate : !read().maySubmit) return null;
      const current = logical(draft);
      errors = validate(draft);
      if (Object.keys(errors).length) {
        error = ''; update(); return null;
      }
      // On edit, preserving untouched fields is important after a conflict: never resend stale fields.
      const body = editing ? Object.fromEntries(FIELDS.filter(k => logical(base)[k] !== current[k]).map(k => [k,current[k]]))
        : retry ? { ...sentOriginal } : current;
      if (!Object.keys(body).length) { error = noChangeError; update(); return null; }
      pending = true; error = ''; update();
      try {
        if (retry) {
          // Double-check the capability just before explicit replay. Old backends ignore the header.
          const currentSession = await transportReview();
          if (!retryCapability(currentSession)) {
            authorizedReview = false;
            reviewNote = '服务未声明本次新增可安全重试，已停止，不发送任何请求。';
            error = '请只读核对，勿重复登记。';
            return null;
          }
        }
        // draft/buttons are frozen while pending; changing account cannot start an outgoing write.
        if (!audience()) { phase = 'identity'; error = '登录状态已变更，未向服务发送保存。'; return null; }
        const result = validatedReceipt(await request(editing?'hazards/'+id:'hazards',editing?'PATCH':'POST',body,
          supportsRetry ? key : undefined,editing ? revision : undefined));
        if (!audience()) return null;
        receipt = result; phase = 'confirmed';
        error = '';
        return result;
      } catch (err) {
        if (!audience()) return null;
        if (retry && err?.status && err.status !== 409) {
          // A rejection on the new attempt can't resolve an older possibly committed write.
          phase = 'createUnknown'; authorizedReview = false;
          error = '原提交结果仍未知。这次未收到可确认回执，请重新核对，不要另建。';
          return null;
        }
        if (err?.status === 503 && err.code === 'database_busy') {
          phase = 'ready';
          error = '数据库正忙，本次未保存。原输入已保留，稍后可手动保存。';
        } else if (!err?.status || err.status === 408 || err.status >= 500) unknown(body, current);
        else knownFailure(err, body, current);
        return null;
      } finally {
        pending = false;
        update();
      }
    }
    async function review() {
      if (terminated || !read().mayReview) return false;
      pending = true; error = ''; reviewNote = '正在只读核对最近的服务器记录…';
      latest = null; matches = []; authorizedReview = false; reviewedPositions = null;
      update();
      try {
        const value = await transportReview();
        if (terminated) return false;
        if (editing) {
          const row = value.hazards.find(r => r.id === id);
          if (!row || !hasRev(row) || FIELDS.some(k => typeof row[k] !== 'string')) {
            reviewNote = '无法取得有版本标记的最新记录。草稿仍在，不发送修改。';
            return false;
          }
          latest = { id: row.id, _revision: row._revision, ...raw(row) };
          if(phase==='editConflict'&&sameCourse(value)&&sameCourse(getSession())&&Array.isArray(value.registered_positions))
            reviewedPositions=value.registered_positions;
          const sameAsSent = sent && Object.keys(sent).length && Object.entries(sent).every(([k,v])=>latest[k]===v);
          reviewNote = phase === 'editUnknown' && sameAsSent
            ? '服务器当前值与刚才发送的字段一致，但不能确认是哪次操作写入。可关闭，或核对后继续编辑。'
            : '已读到服务器当前值。核对后可采用最新版本；未修改的字段会采用服务器值，草稿中的修改仍保留。';
        } else {
          const packet = sentOriginal;
          if (packet) matches = value.hazards.filter(r => isId(r?.id) && bytesEqual(logical(r),packet)).map(r=>r.id);
          authorizedReview = phase === 'createUnknown' && supportsRetry && !!key && retryCapability(value);
          if (phase === 'identity' && !sentOriginal) {
            if (!supportsRetry || (key && retryCapability(value))) phase = 'ready';
            reviewNote = phase === 'ready' ? '已核对原管理员会话；保存按钮已恢复，未自动提交。'
              : '服务能力与开表时不一致。请保留需要的信息，刷新后再操作。';
          } else if (matches.length) {
            reviewNote = '找到 ' + matches.length + ' 条字段相同的危害记录；同字段可能来自另一次登记，不代表本次成功。';
          } else {
            reviewNote = '当前未查到字段完全相同的记录；这不能证明原请求一定未执行。';
          }
        }
        // Editing session recovery still needs a version review and a deliberate adopt.
        if (editing && phase === 'identity' && latest) phase = 'editConflict';
        onReviewedPeople(Array.isArray(value.employees)?value.employees:null);
        return true;
      } catch (err) {
        reviewNote = msg(err,'暂时读不到最新记录。当前草稿已保留。');
        return false;
      } finally { pending = false; update(); }
    }
    function adopt() {
      if (terminated || !read().mayAdopt) return false;
      // A value that would not be submitted (for example, trailing spaces)
      // must not resurrect an older value over the server's updated field.
      const before = logical(base), current = logical(draft), fresh = raw(latest);
      const keepPair = mixesPosition(before,current,logical(fresh));
      draft = Object.fromEntries(FIELDS.map(k => [k,(current[k]!==before[k]||keepPair&&positionFields.includes(k))?draft[k]:fresh[k]]));
      const registry=phase==='editConflict'&&sameCourse(getSession())?reviewedPositions:null;
      reviewedPositions=null;
      base = fresh; revision = latest._revision; latest = null; sent = null; sentOriginal = null;
      errors = {}; error = ''; matches = []; authorizedReview = false; phase = 'ready';
      reviewNote = keepPair ? '已采用服务器当前版本，部门与岗位保留草稿中的完整组合。请核对后再保存。'
        : '已采用服务器当前版本，保留你的修改。尚未保存。';
      if(registry)onAdoptPositions(registry,draft.department.trim());
      update(); return true;
    }
    function destroy() {
      terminated = true; reviewedPositions=null;
      base = {}; draft = {}; sent = null; sentOriginal = null; latest = null; matches = []; key = null; authorizedReview = false; receipt = null; audience = () => false;
    }
    return Object.freeze({ set, read, submit, review, adopt, destroy, canClose: () => !pending });
  }

  const TEMPLATE = `
    <form class="haz-form" novalidate>
      <header class="haz-head"><div><p class="haz-kicker"></p><h2 tabindex="-1"></h2></div><button class="haz-btn haz-close" type="button" data-close aria-label="关闭编辑">×</button></header>
      <div class="haz-content">
        <section class="haz-alert" aria-live="polite" hidden>
          <h3 tabindex="-1"></h3><p data-message></p>
          <details class="haz-sent" hidden><summary>上次发送的内容（只读）</summary><dl></dl></details>
          <div class="haz-compare" hidden></div>
          <div class="haz-choices"><button class="haz-btn haz-secondary" type="button" data-review>只读核对服务器</button>
          <button class="haz-btn haz-secondary" type="button" data-adopt>保留草稿，采用最新版本</button>
          <button class="haz-btn haz-primary" type="button" data-retry>重试这一次原提交</button></div>
        </section>
        <div class="haz-fields">
          <fieldset><legend>危害识别</legend><div class="haz-grid" data-fields="name category"></div></fieldset>
          <fieldset><legend>关联范围</legend><div class="haz-grid" data-fields="department job"></div>
            <p class="haz-policy">部门与岗位名称需同时一致，才能关联员工与危害因素。</p>
            <p class="haz-match" role="status"></p></fieldset>
          <fieldset><legend>等级与防护</legend><div class="haz-grid" data-fields="level measures"></div></fieldset>
        </div>
      </div>
      <footer class="haz-foot"><span class="haz-draft" aria-live="polite">修改仅保留于当前表单</span>
        <div class="haz-main-actions"><button class="haz-btn haz-secondary" type="button" data-cancel>取消</button><button class="haz-btn haz-primary" type="submit"></button></div>
        <div class="haz-leave" hidden role="group"><p>关闭后将丢弃当前输入。<span data-leave-extra></span></p>
          <div><button class="haz-btn haz-primary" type="button" data-resume>继续编辑</button><button class="haz-btn haz-danger" type="button" data-discard>放弃输入并关闭</button></div></div>
      </footer>
    </form>
  `;
  let serial = 0;
  function mountHazardEditor({ dialog: supplied, container = document.body, record, session, request, getSession, mintKey,
      hazards = [], employees = [], positionChoices = null, projectPositionChoices, opener = document.activeElement, onSaved = () => {}, onClose = () => {}, onReloadFailure = () => {} }) {
    const getSource = typeof getSession === 'function' ? getSession : () => session;
    // Do not modify a supplied host element before the admin-only controller approves.
    let catalogue=session?.user?.enterprise!==true&&positionChoices instanceof Map ? positionChoices : null;
    const ctl = createController({ record, session, getSession:getSource, request, mintKey, onUpdate:draw,
      onReviewedPeople: rows => { employees=rows; }, onAdoptPositions: (rows,department) => {
        if(!catalogue||typeof projectPositionChoices!=='function')return;
        const next=projectPositionChoices({user:getSource().user,registered_positions:rows});
        // The local course registry is append-only. Keep the last known
        // suggestions when this read omits any previously registered pair.
        if(!(next instanceof Map)||[...catalogue].some(([dept,jobs])=>[...jobs].some(job=>!next.get(dept)?.has(job))))return;
        catalogue=next;
        listedDepartment=department;
        setSuggestions(refs.department.list,refs.department.field,suggestionsFor('department',department));
        setSuggestions(refs.job.list,refs.job.field,suggestionsFor('job',department));
      } });
    const dialog = supplied || document.createElement('dialog');
    if (dialog.open || dialog.childElementCount) { ctl.destroy(); throw new Error('须传入专用且空的对话框。'); }
    let count=++serial, closing=false, leave=false, current=ctl.read(), savedReceipt=null, lastFocus=null, lastDrawnPhase=null;
    const page=dialog.ownerDocument?.defaultView;
    let guardingUnload=false;
    const uncertainty = phase => ['createUnknown','createConflict','editUnknown','editConflict','identity'].includes(phase);
    const needsUnloadGuard = state => state.phase!=='confirmed'&&(state.pending||state.dirty||uncertainty(state.phase));
    function guardUnload(event){
      if(closing||!dialog.open||!needsUnloadGuard(current))return;
      event.preventDefault();event.returnValue=true;
    }
    function syncUnloadGuard(needed){
      if(guardingUnload===needed)return;
      guardingUnload=needed;
      if(needed)page?.addEventListener('beforeunload',guardUnload);
      else page?.removeEventListener('beforeunload',guardUnload);
    }
    const refs = {};
    dialog.classList.add('hazard-editor');
    dialog.innerHTML = TEMPLATE;
    if (!supplied) container.append(dialog);
    const $ = (s, parent=dialog) => parent.querySelector(s);
    const node = (tag, copy, attrs={}) => {
      const p=document.createElement(tag);
      if (copy !== null && copy !== undefined) p.textContent=String(copy);
      for (const [k,v] of Object.entries(attrs)) p.setAttribute(k,v);
      return p;
    };
    const text = (selector, value) => { const el=$(selector); if(el.textContent!==value) el.textContent=value; };
    const uid = key => 'haz-' + count + '-' + key;
    const optionsFor = (key, department) => key==='category' ? hazards.map(h=>h.category)
      : catalogue ? key==='department' ? [...catalogue.keys()] : key==='job' ? [...(catalogue.get(department)||[])] : []
      : key==='department'||key==='job' ? [...hazards,...employees].map(h=>h[key]) : [];
    const suggestionsFor=(key, department)=>[...new Set(optionsFor(key,department).filter(s=>typeof s==='string'&&s))]
      .sort((a,b)=>a.localeCompare(b,'zh-CN'));
    function setSuggestions(list,field,values){
      list.replaceChildren(...values.map(value=>node('option',null,{value})));
      if(values.length)field.setAttribute('list',list.id);
      else field.removeAttribute('list');
    }
    const out = $('.haz-alert'), form=$('form'), fields=$('.haz-fields'), submitBtn=$('[type=submit]'), main=$('.haz-main-actions'),
      exit=$('.haz-leave'), begin = $('.haz-head h2');
    begin.id=uid('title'); dialog.setAttribute('aria-labelledby',begin.id);
    begin.textContent=current.editing?'编辑危害因素':'登记危害因素';
    text('.haz-kicker',current.editing?'岗位危害 / #' + current.id:'岗位危害 / 新记录');
    const exitLabel=$('.haz-leave p');exitLabel.id=uid('discard');exit.setAttribute('aria-labelledby',exitLabel.id);
    for (const group of dialog.querySelectorAll('[data-fields]')) {
      for (const key of group.dataset.fields.split(' ')) {
        const area=key==='measures', label=node('label',null,{for:uid(key),class:'haz-field'+(area?' wide':'')});
        const title=node('span',NAMES[key]+' ');
        title.append(area?node('small','（选填）'):node('b','*',{'aria-hidden':'true'}));
        const field=node(key==='level'?'select':area?'textarea':'input',null,{ id:uid(key), name:key });
        if(key!=='measures') field.required=true;
        if(area) field.rows=4;
        if(key==='level') Object.entries(LEVELS).forEach(([value,display])=>field.append(node('option',display,{value})));
        else if(!area) field.autocomplete='off';
        field.value=current.draft[key];
        const ids=[uid(key+'-error')];
        label.append(title,field);
        const hints={measures:'可以写工程控制、个体防护或管理措施。',level:'取值：低、中、高。现场依据由管理人员核定。'};
        if(hints[key]) {
          title.id=uid(key+'-label');
          field.setAttribute('aria-labelledby',title.id);
          ids.unshift(uid(key+'-hint')); label.append(node('small',hints[key],{id:ids[0]}));
        }
        const suggestions=suggestionsFor(key,current.draft.department.trim());
        const list=suggestions.length||catalogue&&positionFields.includes(key) ? node('datalist',null,{id:uid(key+'-choices')}) : null;
        if(list){ label.append(list);setSuggestions(list,field,suggestions); }
        const problem=node('small',null,{id:uid(key+'-error'),class:'haz-field-error'});problem.hidden=true;label.append(problem);
        field.setAttribute('aria-describedby',ids.join(' '));
        refs[key]={field,problem,list};group.append(label);
      }
    }
    function labelValues(key,value){return key==='level'?(LEVELS[value]||String(value??'')):String(value??'');}
    function renderSnapshot(values, list){
      list.replaceChildren();
      for(const k of FIELDS.filter(k=>Object.hasOwn(values,k))) {
        list.append(node('dt',NAMES[k]),node('dd',labelValues(k,values[k])||'—'));
      }
    }
    function renderComparison(state){
      const pane = $('.haz-compare');
      const header=node('strong','服务器当前值与浏览器草稿');
      const list=node('dl');
      for(const k of FIELDS) {
        const row=node('div',null,{class:'haz-compare-row'}), title=node('dt',NAMES[k]), values=node('dd',null);
        const latest=node('div',null),local=node('div',null);
        if(state.conflicts.includes(k))title.append(node('small','两边均有修改'));
        else if(state.latestChanges.includes(k))title.append(node('small','服务器有更新'));
        latest.append(node('span','服务器'),node('p',labelValues(k,state.latest[k])||'—'));
        local.append(node('span','本地草稿'),node('p',labelValues(k,state.draft[k])||'—'));
        values.append(latest,local);row.append(title,values);list.append(row);
      }
      // Signature lives in this closed form's memory, never attributes/storage.
      pane.replaceChildren(header,list);
    }
    let lastSnapshot=null, lastComparison=null, listedDepartment=current.draft.department.trim();
    function draw(state) {
      const enteredPending=state.pending&&!current.pending;
      current=state;
      if(closing || !out) return;
      syncUnloadGuard(needsUnloadGuard(state));
      const department=state.draft.department.trim();
      if(catalogue&&listedDepartment!==department){
        listedDepartment=department;
        setSuggestions(refs.job.list,refs.job.field,suggestionsFor('job',department));
      }
      for (const k of FIELDS) {
        const {field,problem}=refs[k];
        if(field.value!==state.draft[k]) field.value=state.draft[k];
        if(state.errors[k]) { field.setAttribute('aria-invalid','true'); problem.hidden=false; problem.textContent=state.errors[k]; }
        else { field.removeAttribute('aria-invalid'); problem.hidden=true; problem.textContent=''; }
      }
      const countLocal=exposure(employees,state.draft);
      text('.haz-match',!Array.isArray(employees)?'人员名册暂不可用，无法核对匹配人数。':countLocal===null?'填写部门与岗位后可核对关联人数。'
        : countLocal===0?'当前页面未匹配在岗员工。仍可登记，不影响记录有效性。'
        : '按当前页面数据，匹配 '+countLocal+' 名在岗员工。');
      const alert = !!(state.error || state.reviewNote) || ['versionMissing','keyMissing'].includes(state.phase);
      out.hidden=!alert;
      out.dataset.tone=state.error || ['versionMissing','keyMissing'].includes(state.phase)?'attention':'neutral';
      const statuses={ready:state.error?'请核对输入':'核对完成', createUnknown:'新增结果未知', createConflict:'新增冲突，需核对',
        editUnknown:'修改结果未知', editConflict:'记录已经变更', identity:'保存需要原管理员会话',
        versionMissing:'没有可验证的记录版本', keyMissing:'这次无法生成提交标识'};
      text('.haz-alert h3',statuses[state.phase]||'核对记录');
      const added=state.phase==='keyMissing'?'为避免重复新增，暂不发送。请刷新后重新打开登记表。':state.phase==='versionMissing'?'旧服务或此页面没有此记录的版本，禁止无条件覆盖。可以先只读核对。':'';
      text('[data-message]',[state.error,added,state.reviewNote,state.originalCreateChanged?'已改动草稿；只有恢复发送时的原内容才能重试。':'',state.matches.length?'相同内容的记录编号：'+state.matches.map(n=>'#'+n).join('、'):''].filter(Boolean).join(' '));
      const fingerprint = state.sent ? JSON.stringify(state.sent) : null;
      if (fingerprint && fingerprint!==lastSnapshot) renderSnapshot(state.sent,$('.haz-sent dl'));
      lastSnapshot=fingerprint; $('.haz-sent').hidden=!state.sent;
      const nextComparison = state.latest ? state.latest._revision+'\u0000'+JSON.stringify(state.draft) : null;
      if (nextComparison && nextComparison!==lastComparison) renderComparison(state);
      lastComparison=nextComparison; $('.haz-compare').hidden=!state.latest;
      $('[data-review]').hidden=!state.mayReview;
      $('[data-adopt]').hidden=!state.mayAdopt;
      $('[data-retry]').hidden=!state.mayRetryCreate;
      // The controls become inert while saving; keep key events in this dialog.
      if(enteredPending&&dialog.open)begin.focus({preventScroll:true});
      fields.inert=state.pending||leave;
      out.inert=leave;
      form.setAttribute('aria-busy',String(state.pending));
      $('[data-close]').disabled=state.pending;
      $('[data-cancel]').disabled=state.pending;
      submitBtn.disabled=leave||!state.maySubmit;
      const submitLabel=state.pending?'正在核对…':state.editing?'保存修改':'登记危害';
      // A changed field can blur mid-click; keep the unchanged button label.
      if(submitBtn.textContent!==submitLabel)submitBtn.textContent=submitLabel;
      text('.haz-draft',state.pending?'操作进行中，请勿关闭。':state.dirty?'有修改尚未保存':'修改仅保留于当前表单');
      if (lastDrawnPhase!==state.phase && alert && !state.pending && state.phase!=='ready' && !leave) requestFocus($('.haz-alert h3'));
      lastDrawnPhase=state.phase;
    }
    function requestFocus(element) {
      if(!element||!element.isConnected||element.disabled)return;
      element.focus({preventScroll:true}); element.scrollIntoView({block:'nearest',inline:'nearest'});
    }
    function resetLeave() {
      leave=false;exit.hidden=true;main.hidden=false;draw(ctl.read());requestFocus(lastFocus||refs.name.field);
    }
    function askToClose() {
      if (!ctl.canClose()) return;
      if (leave) return resetLeave();
      const state=ctl.read();
      if (!state.dirty && !uncertainty(state.phase)) return closeNormally();
      leave=true; exit.hidden=false;main.hidden=true;
      text('[data-leave-extra]',uncertainty(state.phase)?' 未确认的提交可能已经发生；关闭后请先核对，勿重复登记。':'');
      draw(state);requestFocus($('[data-resume]'));
    }
    function closeNormally() {
      if (closing) return;
      closing=true;
      if(dialog.open)dialog.close();
      else cleanup();
    }
    function cleanup() {
      const receipt=savedReceipt; savedReceipt=null;
      syncUnloadGuard(false);
      ctl.destroy(); dialog.removeEventListener('cancel',escape); dialog.removeEventListener('close',onCloseEvent);
      dialog.replaceChildren();dialog.classList.remove('hazard-editor');dialog.removeAttribute('aria-labelledby');
      if(!supplied)dialog.remove();
      if(opener?.isConnected && !opener.disabled && !opener.closest('[inert]'))opener.focus({preventScroll:true});
      if(receipt) Promise.resolve().then(()=>onSaved(receipt)).catch(onReloadFailure);
      onClose({saved:!!receipt});
    }
    function escape(event) { event.preventDefault();askToClose(); }
    function onCloseEvent() { if (!closing) closing=true;cleanup(); }
    const execute = async retry => {
      if(leave||closing)return;
      const result=await ctl.submit({retry});
      if(result){savedReceipt=result;closeNormally();return;}
      const state=ctl.read(), first=Object.keys(state.errors)[0];
      if(first)requestFocus(refs[first].field);
      else if(!out.hidden&&!state.pending)requestFocus($('.haz-alert h3'));
    };
    const head=$('.haz-head'),foot=$('.haz-foot');
    function revealFocusedField(field,showHint){
      if(!dialog.open||document.activeElement!==field)return;
      const bounds=dialog.getBoundingClientRect(),rect=field.getBoundingClientRect();
      let top=bounds.top+dialog.clientTop+4,bottom=bounds.top+dialog.clientTop+dialog.clientHeight-4;
      if(getComputedStyle(head).position==='sticky')top=Math.max(top,head.getBoundingClientRect().bottom+4);
      const stickyFoot=getComputedStyle(foot).position==='sticky';
      if(stickyFoot)bottom=Math.min(bottom,foot.getBoundingClientRect().top-4);
      if(bottom<=top)return;
      const hint=showHint&&stickyFoot?$('#'+uid('measures-hint')):null;
      const hintBottom=hint?Math.ceil(hint.getBoundingClientRect().bottom):0;
      const end=hintBottom&&hintBottom-rect.top<=bottom-top?Math.max(rect.bottom,hintBottom):rect.bottom;
      // Native Tab can leave a partially revealed input under our fixed chrome.
      // Correct only occluded fields after the browser's own focus scrolling.
      const shift=rect.height>bottom-top||rect.top<top?rect.top-top:Math.max(0,end-bottom);
      if(Math.abs(shift)>1)dialog.scrollTop+=shift;
    }
    // In a compact dialog, reserve room for the adjacent help on native Tab,
    // without changing normal desktop, pointer focus or programmatic restores.
    let fromTab=false;
    form.addEventListener('keydown',e=>{
      // A browser can make a repeated native dialog cancel non-cancelable.
      // Preserve an unfinished edit; explicit discard remains available.
      if(e.key==='Escape'&&!e.defaultPrevented&&!e.isComposing&&e.keyCode!==229&&
        !e.altKey&&!e.ctrlKey&&!e.metaKey&&!e.shiftKey&&needsUnloadGuard(current)){
        e.preventDefault();
        if(!e.repeat)askToClose();
        return;
      }
      fromTab=e.key==='Tab'&&!e.altKey&&!e.ctrlKey&&!e.metaKey&&!e.isComposing&&dialog.clientHeight<=550;
      if(fromTab)requestAnimationFrame(()=>{fromTab=false;});
    });
    form.addEventListener('pointerdown',()=>{fromTab=false;});
    fields.addEventListener('focusin',e=>{
      const field=e.target;
      if(!FIELDS.includes(field.name))return;
      const showHint=fromTab&&field===refs.measures.field;
      fromTab=false;
      lastFocus=field;requestAnimationFrame(()=>revealFocusedField(field,showHint));
    });
    const updateField=e=>{if(FIELDS.includes(e.target.name)){lastFocus=e.target;ctl.set(e.target.name,e.target.value);}};
    fields.addEventListener('input',updateField);fields.addEventListener('change',updateField);
    $('[data-review]').addEventListener('click',async()=>{
      if(leave)return;
      await ctl.review();if(!out.hidden&&document.activeElement===document.body)requestFocus($('.haz-alert h3'));
    });
    $('[data-adopt]').addEventListener('click',()=>{if(!leave&&ctl.adopt())requestFocus(lastFocus||refs.name.field);});
    $('[data-retry]').addEventListener('click',()=>execute(true));
    $('[data-cancel]').addEventListener('click',askToClose);
    $('[data-close]').addEventListener('click',askToClose);
    $('[data-resume]').addEventListener('click',resetLeave);
    $('[data-discard]').addEventListener('click',()=>{if(leave)closeNormally();});
    form.addEventListener('submit',async e=>{e.preventDefault();await execute(false);});
    dialog.addEventListener('cancel',escape);
    dialog.addEventListener('close',onCloseEvent);
    draw(current);
    dialog.showModal();dialog.scrollTop=0;requestFocus(!out.hidden?$('.haz-alert h3'):refs.name.field);
    return Object.freeze({ close: askToClose, dispose:closeNormally, review:ctl.review, getState:ctl.read, element:dialog });
  }
  return Object.freeze({ createController,mountHazardEditor,validate,exposure,FIELDS,LEVELS,LIMIT });
});
