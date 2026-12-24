/* Intake sheet: view-only module. Native controls and all business mutations belong to the host. */
(() => {
  'use strict';
  const safe = v => String(v ?? '').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const sheet = {
    employees:{
      code:'01 / 人员', eyebrow:'人员资料单',
      subtitle:'维护用于名单和岗位匹配的基础资料。',
      groups:[['身份信息',['code','name']],['部门与任职',['department','job','status']]],
      checks:[['关联依据','部门和岗位同时匹配才关联危害因素。'],['历史边界','更改现值不会改写已有计划的冻结名单或当时留存值。']]
    },
    exams:{
      code:'02 / 检查', eyebrow:'检查录入单',
      subtitle:'记录实际检查信息与下次安排。',
      groups:[['检查归属',['employee_id','exam_type','outcome']],['日期安排',['exam_date','next_due']],['补充记录',['notes']]],
      checks:[['资料边界','管理标记只供系统跟进，不替代医学结论。'],['后续动作','录入检查不代表已完成书面告知或签收。']]
    }
  };
  const row = item => `<label class="oh-in-field field">
    <span data-field-caption="${safe(item.label)}" class="oh-in-caption">${safe(item.label)}${item.disabled ? '<i aria-hidden="true" class="oh-in-locked">锁定</i>' :
      item.required ? '<i aria-hidden="true" class="oh-in-required">*</i>' : '<small class="oh-in-optional">选填</small>'}</span>
    ${item.control}${item.hint?'<small class="oh-in-hint">'+safe(item.hint)+'</small>':''}
  </label>`;

  function render({kind,editing=false,fields=[],help='',supplement=''}){
    const info=sheet[kind];
    if (!info) return null;
    const index=new Map(fields.map(f=>[f.key,f]));
    const used=new Set();
    const groups=info.groups.map(([title,keys])=>{
      const visible=keys.filter(key=>index.has(key));
      if (!visible.length) return '';
      visible.forEach(key=>used.add(key));
      return `<fieldset class="oh-in-section"><legend>${title}</legend>
        <div class="oh-in-lines">${visible.map(key=>row(index.get(key))).join('')}</div>
      </fieldset>`;
    }).join('');
    const extra=fields.filter(f=>!used.has(f.key));
    const extras=extra.length ? `<fieldset class="oh-in-section"><legend>其他记录</legend><div class="oh-in-lines">${extra.map(row).join('')}</div></fieldset>`:'';
    return `<div class="oh-in-sheet" data-intake-sheet="${kind}">
      <header class="oh-in-cover">
        <div><p class="oh-in-code"><span>${info.code}</span><span>${editing?'修改现有记录':'新建记录'}</span></p>
          <p class="oh-in-name">${info.eyebrow}</p><p class="oh-in-subtitle">${info.subtitle}</p></div>
        <p class="oh-in-key"><i aria-hidden="true">*</i> 必填</p>
      </header>
      <section class="oh-in-errors" data-intake-errors hidden>
        <h3 tabindex="-1"></h3><ul></ul>
      </section>
      <span class="oh-in-error-count" data-intake-error-count role="status" aria-atomic="true"></span>
      <div class="oh-in-body">
        <section class="oh-in-main" aria-label="填写项目">${groups}${extras}</section>
        <aside class="oh-in-rail" aria-label="记录说明">
          <h3>记录说明</h3>
          ${help ? '<p class="oh-in-notice">'+safe(help)+'</p>' : ''}
          <dl>${info.checks.map(([title,desc])=>'<div><dt>'+title+'</dt><dd>'+desc+'</dd></div>').join('')}</dl>
        </aside>
      </div>
      ${supplement}<div class="form-error oh-in-failure" role="alert" hidden></div>
    </div>`;
  }

  const footer=()=>'<span class="oh-in-state" data-intake-status role="status" aria-atomic="true">当前无未保存的修改</span>';
  const fieldName = el => el?.closest('label')?.querySelector('[data-field-caption]')?.dataset.fieldCaption;
  function nativeFieldError(control){
    if (!control?.willValidate) return '';
    const validity=control.validity;
    const name=fieldName(control);
    const value=String(control.value ?? '');
    if (!name) return '';
    if (validity.badInput && control.type==='date') return '请输入有效的'+name+'。';
    if (validity.valueMissing || (control.required && !value.trim())) {
      if (control.matches('select')) return '请选择'+name+'。';
      return value ? '请填写'+name+'，不能只输入空格。' : '请填写'+name+'。';
    }
    if (control.name==='next_due' && validity.rangeUnderflow) return '下次检查日期不得早于检查日期。';
    if (control.name==='exam_date' && validity.rangeUnderflow) return '实际检查日期不得早于计划开始日。';
    if (control.name==='exam_date' && validity.rangeOverflow) return '检查日期不得晚于今天（北京）。';
    if (control.maxLength >= 0 && [...value.trim()].length > control.maxLength) {
      return name+'不能超过 '+control.maxLength+' 个字符。';
    }
    return validity.valid ? '' : (control.validationMessage || '请检查'+name+'。');
  }

  function createValidation(form,{prefix,focus,active}){
    const doc=form.ownerDocument;
    const panel=form.querySelector('[data-intake-errors]');
    const heading=panel.querySelector('h3');
    const list=panel.querySelector('ul');
    const liveCount=form.querySelector('[data-intake-error-count]');
    const fields=[...form.querySelectorAll('.oh-in-main input[name],.oh-in-main select[name],.oh-in-main textarea[name]')];
    const byName=new Map(fields.map(control=>[control.name,control]));
    const recorded=new Map();
    let revealed=false, queued=false, summarySignature='';
    heading.id=prefix+'-validation';
    panel.setAttribute('aria-labelledby',heading.id);
    for(const control of fields){
      if(!control.id)control.id=prefix+'-field-'+control.name;
    }

    function set(control,message,source='native'){
      const old=recorded.get(control.name);
      if (!message){
        if(!old)return;
        const described=control.getAttribute('aria-describedby')?.split(/\s+/).filter(Boolean).filter(x=>x!==old.error.id) || [];
        if(described.length)control.setAttribute('aria-describedby',described.join(' '));else control.removeAttribute('aria-describedby');
        if(old.priorInvalid===null)control.removeAttribute('aria-invalid');else control.setAttribute('aria-invalid',old.priorInvalid);
        if(old.priorLabel===null)control.removeAttribute('aria-labelledby');else control.setAttribute('aria-labelledby',old.priorLabel);
        old.error.remove();
        recorded.delete(control.name);
        return;
      }
      if(old){
        old.error.textContent=message;
        old.message=message;
        old.source=source;
        old.value=control.value;
        return;
      }
      const fieldLabel=control.closest('label');
      const caption=fieldLabel?.querySelector('[data-field-caption]');
      if(!caption)return;
      const error=doc.createElement('span');
      error.className='field-error';
      error.id=prefix+'-error-'+control.name;
      error.textContent=message;
      const priorInvalid=control.getAttribute('aria-invalid');
      const priorLabel=control.getAttribute('aria-labelledby');
      if(!caption.id)caption.id=prefix+'-label-'+control.name;
      if(priorLabel===null)control.setAttribute('aria-labelledby',caption.id);
      control.setAttribute('aria-invalid','true');
      const described=new Set(control.getAttribute('aria-describedby')?.split(/\s+/).filter(Boolean)||[]);
      described.add(error.id);
      control.setAttribute('aria-describedby',[...described].join(' '));
      fieldLabel.append(error);
      recorded.set(control.name,{error,message,source,value:control.value,priorInvalid,priorLabel});
    }

    function summary(move=false){
      const rows=fields.flatMap(control=>recorded.has(control.name)?[[control,recorded.get(control.name).message]]:[]);
      const signature=JSON.stringify(rows.map(([control,message])=>[control.name,message]));
      if(signature!==summarySignature){
        summarySignature=signature;
        panel.hidden=rows.length===0;
        heading.textContent=rows.length?'请修正 '+rows.length+' 项填写问题':'';
        liveCount.textContent=move?'':rows.length?'还剩 '+rows.length+' 项填写问题。':'填写问题已修正。';
        const links=rows.map(([control,message])=>{
          const li=doc.createElement('li'), link=doc.createElement('a');
          link.href='#'+control.id;
          link.dataset.intakeErrorField=control.name;
          link.textContent=fieldName(control)+'：'+message;
          li.append(link);
          return li;
        });
        list.replaceChildren(...links);
      }
      if(move&&rows.length)focus(heading);
    }
    panel.addEventListener('click',ev=>{
      const key=ev.target.closest('[data-intake-error-field]')?.dataset.intakeErrorField;
      const control=byName.get(key);
      if(!control || !recorded.has(key))return;
      ev.preventDefault();
      focus(control);
    });

    function validate(move=true,nativeBlocked=false){
      revealed=true;
      for(const control of fields){
        const message=nativeFieldError(control),old=recorded.get(control.name);
        // A rejected literal stays invalid until edited. Other operation errors may be
        // retried explicitly, but an unrelated native-invalid submission is not a retry.
        if(!message&&old?.value===control.value&&
           (old.source==='rejected-value'||nativeBlocked&&old.source==='operation'))continue;
        set(control,message);
      }
      summary(move);
      return !recorded.size;
    }
    function invalid(ev){
      if(!active()||!byName.has(ev.target.name))return;
      // Native constraint validation still prevents the submit; suppress only its single-error popup.
      ev.preventDefault();
      if(queued)return;
      queued=true;
      queueMicrotask(()=>{queued=false;if(active())validate(true,true);});
    }
    function update(changed){
      if(!revealed||!active()||byName.get(changed?.name)!==changed)return;
      const local=[changed];
      if(changed.name==='exam_date'&&byName.has('next_due'))local.push(byName.get('next_due'));
      for(const control of local){
        const old=recorded.get(control.name);
        if(old&&old.source!=='native'&&old.value===control.value&&control===changed)continue;
        set(control,nativeFieldError(control));
      }
      summary();
    }
    function report(key,message,invalidUntilEdited=false){
      const control=byName.get(key);
      if(!control || !message)return false;
      revealed=true;
      set(control,message,invalidUntilEdited?'rejected-value':'operation');
      summary(true);
      return true;
    }
    return {validate,invalid,update,report};
  }

  function bind(form, {kind,editing,getDraft,rememberFocus,onDateSegment}){
    form.dataset.intakeMode=kind==='employees' ? (editing?'employee-edit':'employee-create') :
      (editing?'exam-edit':'exam-registration');
    const status=form.querySelector('[data-intake-status]');
    const initial=getDraft(form);
    const paintDraft=()=>{
      const dirty=getDraft(form)!==initial;
      const message=dirty?'有修改尚未保存':'当前无未保存的修改';
      if (status && status.textContent!==message) {
        status.toggleAttribute('data-intake-dirty',dirty);
        status.textContent=message;
      }
    };
    // 宿主先同步 date min/max，再同步本组件的错误描述。
    function queuedUpdate(ev){
      queueMicrotask(()=>{
        if(!form.isConnected)return;
        if(ev.target.matches('input:not([type=hidden]), select, textarea'))rememberFocus(ev.target);
        paintDraft();
      });
    }
    form.addEventListener('input',queuedUpdate);
    form.addEventListener('change',queuedUpdate);
    // Some native date segments change badInput without emitting input/change.
    const dateSegment=ev=>{
      if(!ev.target.matches('input[type="date"]'))return;
      onDateSegment?.(ev);
      // A date can lose focus to another field; never replace that field as the return target.
      queueMicrotask(()=>{if(form.isConnected)paintDraft();});
    };
    form.addEventListener('keyup',dateSegment);
    form.addEventListener('focusout',dateSegment);
  }
  function bindEscape(dialog,{active,onEscape}){
    const receive=ev=>{
      if (ev.key!=='Escape' || ev.defaultPrevented || ev.isComposing ||
          ev.altKey || ev.ctrlKey || ev.metaKey || !dialog.open || !active()) return;
      // Chrome 后续原生 cancel 可变成不可取消。仅处理确实到达页面的按键，
      // 让原生日期或系统菜单优先消费自己的 Escape，避免浏览器绕过草稿保护。
      ev.preventDefault();
      if (!ev.repeat) onEscape();
    };
    dialog.addEventListener('keydown',receive);
    return ()=>dialog.removeEventListener('keydown',receive);
  }
  globalThis.OHIntakeForms=Object.freeze({render,footer,bind,bindEscape,createValidation});
})();
