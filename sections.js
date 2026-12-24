/* Business sections own the user's place. Keep page state in memory for this
   login only. No form drafts, records or query strings go into URLs or storage. */
(()=>{
 'use strict';
 const sections=[
   ['work','工作台',['home','schedule','actions']],
   ['people','人员与现场',['employees','positions','hazards','measurements','factory']],
   ['health','职业监护',['plans','exams']],
   // The task ledger belongs to the daily work section.
   ['reports','统计分析',['stats','audit']]
 ];
 const names={measurements:'危害检测',factory:'三维厂区',home:'工作台',schedule:'工作日程',employees:'员工档案',positions:'岗位人员',hazards:'岗位危害',
   plans:'应检计划',exams:'实际检查',actions:'处置任务',stats:'监护统计',audit:'操作日志'};
 const byKey=k=>sections.find(r=>r[2].includes(k))||sections[0];
 const pages=new Map();
 let current=null;
 function reset(){pages.clear();current=null;filterSize?.disconnect();}
 function remember(state){
   if(state.record)return;
   const k=state.module||state.area;
   if(!Object.hasOwn(names,k))return;
   if(current&&current.key!==k)current.top=window.scrollY;
   const entry={key:k,state,top:0};
   pages.delete(k);pages.set(k,entry);current=entry;
 }
 function destination(group,key,department){
   const recent=Array.from(pages.values()).reverse();
   const found=recent.find(p=>key?p.key===key:byKey(p.key)[0]===group);
   const target=found?.key||(Object.hasOwn(names,key)?key:sections.find(r=>r[0]===group)?.[2][0])||'home';
   const old=found?.state;
   if(!old||old.department!==department||old.drill||old.statsOrigin||target==='plans'||target==='stats'||target==='measurements')
      return {target};
   // Pick only controls, never reattach an old snapshot, dialog or form.
   const {area,module,sort,scope,showAllTasks,board,dueOn,select,page,search,ledgerFilter,scheduleDay,queueOwner,queueTop}=old;
   return {target,top:found.top,restore:{area,module,sort,scope,showAllTasks,board,dueOn,select,page,search,ledgerFilter,scheduleDay,scheduleKind:old.scheduleKind,queueOwner,queueTop,attentionViews:old.attentionViews,checkDay:old.checkDay}};
 }
 function header({state,btn,icon,admin,measurementEntry}){
   names.home=window.OHInbox?'今日工作':'工作概览';
   remember(state);
   const page=state.module||state.area;
   const group=byKey(page)[0];
   const links=sections.map(([key,label])=>btn('section',key==='reports'&&admin?'统计与审计':label,'data-section="'+key+'"'+(key===group?' aria-current="true"':''),'topic')).join('');
   const symbols={measurements:'clipboard',employees:'people',positions:'building',exams:'health',plans:'clipboard',schedule:'calendar'};
   const boards={tasks:'处理异常',soon:'安排检查',awaiting:'跟进签收'};
   const recents=Array.from(pages.keys()).reverse().filter(k=>k!==page&&(k!=='measurements'||measurementEntry)).map(k=>{
     // Show only the queue this click actually restores. Never echo searches or record names.
     const queue=k==='home'&&window.OHInbox&&destination(null,k,state.department).restore?.board;
     const note=Object.hasOwn(boards,queue)?'<small>'+boards[queue]+'</small>':'';
     return btn('section',icon(symbols[k]||k)+'<span>'+names[k]+'</span>'+note,'data-revisit="'+k+'"','pop-link');
   }).join('');
   return '<div class="topic-bar"><nav hidden aria-label="业务区域">'+links+'<i class="topic-mark" aria-hidden="true"></i></nav>'+
    '<button type="button" class="topic-tool" title="最近访问" aria-label="最近访问" popovertarget="recent-pop">'+icon('clock')+'</button>'+
    '<div class="desk-pop" id="recent-pop" popover aria-label="最近访问"><strong>最近访问</strong>'+(recents||'<p>切换页面后，可在这里返回。</p>')+'</div>'+
    btn('help','帮助'+icon('down'),'aria-haspopup="dialog"','topic-tool')+'</div>';
 }
 function indicate(){
   const active=document.querySelector('.topic[aria-current]'),mark=document.querySelector('.topic-mark');
   if(!active||!mark||!active.offsetWidth)return;
   const pad=parseFloat(getComputedStyle(active).paddingLeft);
   mark.style.width=Math.max(1,active.offsetWidth-2*pad)+'px';
   mark.style.transform='translateX('+(active.offsetLeft+pad)+'px)';
 }
 let filterSize;
 function bindLedger(){
   filterSize?.disconnect();
   const filters=document.querySelector('.ledger .table-tools');
   if(!filters)return;
   const ledger=filters.closest('.ledger');
   const update=()=>{
     ledger.style.setProperty('--filter-height',filters.offsetHeight+'px');
     const active=document.activeElement;
     if(!ledger.contains(active)||active.getClientRects().length||document.querySelector('dialog[open]'))return;
     const menu=ledger.querySelector('#ledger-order');
     const header=ledger.querySelector('th[aria-sort] .ledger-sort');
     const direction={ascending:'asc',descending:'desc'}[header?.closest('th')?.getAttribute('aria-sort')];
     if(!direction||menu?.value!==header.dataset.column+':'+direction)return;
     // Only transfer focus between the two controls for the same applied sort.
     const next=active===header?menu:active===menu?header:null;
     if(next?.getClientRects().length&&!next.disabled)next.focus();
   };
   filterSize=new ResizeObserver(update);
   filterSize.observe(filters);update();
   ledger.addEventListener('keydown',event=>{
     if(event.defaultPrevented||event.altKey||event.ctrlKey||event.metaKey||event.isComposing||event.keyCode===229)return;
     const fromSearch=event.target.id==='ledger-q';
     const rows=[...ledger.querySelectorAll('tbody [data-a=record]')];
     const i=rows.indexOf(event.target);
     if(!rows.length||(!fromSearch&&i<0))return;
     const q=ledger.querySelector('#ledger-q');
     if(fromSearch&&event.key!=='ArrowDown')return;
     const dest={Home:0,End:rows.length-1,ArrowDown:Math.min(i+1,rows.length-1),ArrowUp:i-1,Escape:-1}[event.key];
     if(dest==null)return;
     event.preventDefault();
     const focus=dest===-1?q:rows[dest];
     focus?.focus({preventScroll:true});
     if(dest>=0)focus.closest('tr').scrollIntoView({block:'nearest',inline:'nearest'});
     else if(q){
       const top=Math.max(0,document.querySelector('.deskbar')?.getBoundingClientRect().bottom||0);
       if(q.getBoundingClientRect().top<top)ledger.scrollIntoView({block:'start'});
     }
   });
 }
 function activate(){
   bindLedger();
   const bar=document.querySelector('.topic-bar nav');
   if(!bar)return;
   indicate();
   if(bar.dataset.ready)return;
   bar.dataset.ready='true';
   document.fonts?.ready.then(indicate);
   bar.addEventListener('keydown',e=>{
     const tabs=[...bar.querySelectorAll('.topic')],i=tabs.indexOf(e.target);
     if(i<0||e.altKey||e.ctrlKey||e.metaKey)return;
     const to={Home:0,End:tabs.length-1,ArrowLeft:(i+tabs.length-1)%tabs.length,ArrowRight:(i+1)%tabs.length}[e.key];
     if(to!=null){e.preventDefault();tabs[to].focus();}
     if(e.key==='ArrowDown'){
       e.preventDefault();
       const topic=e.target.dataset.section;
       const id=topic;
       const trigger=document.querySelector('[aria-controls=rail-'+id+']');
       if(document.documentElement.hasAttribute('data-fold'))window.OHDesk.toggle();
       if(trigger?.getAttribute('aria-expanded')==='false')trigger.click();
       const box=document.querySelector('#rail-'+id);
       (box?.querySelector('[aria-current=page]')||box?.querySelector('.rail-item'))?.focus({preventScroll:true});
       if(box){const scroller=box.closest('nav'),r=box.getBoundingClientRect(),s=scroller.getBoundingClientRect();
        if(r.bottom>s.bottom||r.top<s.top)scroller.scrollTop+=r.top-s.top-32;}
     }
   });
 }
 window.addEventListener('resize',indicate,{passive:true});
 // Keep the work switch, focus and surrounding layout in place. Only the
 // selected list, disclosure and context-specific tools need a new subtree.
 function updateWorkView(main,next){
   const current=main.querySelector('#shell-body'),fresh=next.querySelector('#shell-body');
   const title=current?.querySelector('.inbox-title'),newTitle=fresh?.querySelector('.inbox-title');
   if(!title||!newTitle||current.children.length!==fresh.children.length||
      !current.lastElementChild.matches('.ar-reader,.inbox-grid')||!fresh.lastElementChild.matches('.ar-reader,.inbox-grid')||
      current.hidden||main.querySelector('dialog,.notice,[inert]')||next.querySelector('.notice')||main.querySelector('#case-root')?.childElementCount)return false;
   const group=title.querySelector('.harbor-tabs'),newGroup=newTitle.querySelector('.harbor-tabs');
   if(!group||!newGroup||group.children.length!==newGroup.children.length)return false;
   for(const tab of group.querySelectorAll('[data-board]')){
     const other=newGroup.querySelector('[data-board="'+tab.dataset.board+'"]');
     if(!other)return false;
     tab.setAttribute('aria-pressed',other.getAttribute('aria-pressed'));
     if(tab.textContent!==other.textContent)tab.innerHTML=other.innerHTML;
   }
   const day=title.querySelector('time'),newDay=newTitle.querySelector('time');
   if(day&&newDay&&!day.isEqualNode(newDay))day.replaceWith(newDay);
   const oldCalendar=title.querySelector('.calendar-disclosure'),calendar=newTitle.querySelector('.calendar-disclosure');
   if(oldCalendar)oldCalendar.replaceWith(...(calendar?[calendar]:[]));
   else if(calendar)group.after(calendar);
   const oldTools=title.querySelector('.inbox-actions'),newTools=newTitle.querySelector('.inbox-actions');
   if(!oldTools.isEqualNode(newTools))oldTools.replaceWith(newTools);
   const refresh=fresh.querySelector('.date-refresh');
   if(refresh)current.querySelector('.date-refresh')?.replaceWith(refresh);
   current.lastElementChild.replaceWith(fresh.lastElementChild);
   return true;
 }
 function commit(app,markup,modern){
   const shell=app.querySelector('.desk-shell');
   if(!modern||!shell||!shell.querySelector('.topic-bar'))return false;
   const t=document.createElement('template');
   t.innerHTML=markup;
   const newer=t.content.querySelector('.desk-shell');
   if(!newer)return false;
   const priorIdentity=shell.querySelector('#user-pop .identity'),freshIdentity=newer.querySelector('#user-pop .identity');
   const samePrincipal=Boolean(priorIdentity&&freshIdentity&&priorIdentity.textContent===freshIdentity.textContent);
   // Preserve the actual navigation elements, including the keyboard target,
   // scroll offsets, disclosure animations and the moving section indicator.
   for(const selector of ['.switcher','#recent-pop','.account','#user-pop','.alert-center']){
     const old=shell.querySelector(selector),next=newer.querySelector(selector);
     const changed=selector==='.switcher'?
       (old.firstElementChild?.outerHTML!==next.firstElementChild?.outerHTML||
       old.querySelector('.pop-list')?.textContent!==next.querySelector('.pop-list')?.textContent||
       Boolean(old.querySelector('#scope-pop[data-live-scope]'))!==Boolean(next.querySelector('#scope-pop[data-live-scope]'))||
       !samePrincipal&&Boolean(old.querySelector('#scope-pop:popover-open'))):
       old.innerHTML!==next.innerHTML||old.getAttribute('aria-label')!==next.getAttribute('aria-label');
     if(changed){
       if(selector==='.switcher'&&samePrincipal&&old.firstElementChild?.outerHTML===next.firstElementChild?.outerHTML){
         const pop=old.querySelector('#scope-pop[data-live-scope]:popover-open'),field=pop?.querySelector('input[type=search]');
         const current=pop?.querySelector('.pop-list'),fresh=next.querySelector('#scope-pop[data-live-scope] .pop-list');
         if(field&&field===document.activeElement&&current&&fresh){
           // Update the results without closing the native popover or replacing its focused search.
           current.replaceWith(fresh);field.dispatchEvent(new Event('input'));continue;
         }
       }
       old.replaceWith(next);
     }
   }
   // Reconcile the authorization-sensitive route before comparing the rail.
   // Reconcile
   // only this optional button before comparing the ordinary rail by index.
   const shortcut='[data-area="measurements"]',oldShortcut=shell.querySelector(shortcut),newShortcut=newer.querySelector(shortcut);
   if(oldShortcut&&!newShortcut)oldShortcut.remove();
   else if(newShortcut&&!oldShortcut)shell.querySelector('#rail-people [data-revisit="hazards"]')?.after(newShortcut.cloneNode(true));
   const sync=(selector,attr)=>{
     const fresh=newer.querySelectorAll(selector);
     shell.querySelectorAll(selector).forEach((el,i)=>{
       const value=fresh[i].getAttribute(attr);
       if(value===el.getAttribute(attr))return;
       if(value==null)el.removeAttribute(attr);else el.setAttribute(attr,value);
     });
   };
   sync('.topic','aria-current');sync('.rail-group .rail-item','aria-current');
   sync('.pocket button[data-area="home"],.pocket button[data-area="actions"]','aria-current');
   sync('[data-layout=group]','aria-expanded');sync('.rail-fold','inert');
   for(const q of ['#rail-work [data-area=actions]','#rail-work [data-area=home]','[data-clock]']){
     const a=shell.querySelector(q),b=newer.querySelector(q);
     if(a&&b&&!a.isEqualNode(b))a.innerHTML=b.innerHTML;
   }
   const main=app.querySelector('#main');
   if(!main)return false;
   const incoming=t.content.querySelector('#main');
   if(updateWorkView(main,incoming))return true;
   main.replaceWith(incoming);
   for(const dialog of t.content.querySelectorAll(':scope > dialog, dialog#finder, dialog#guide, dialog#switch-check, dialog#roster-work')){
     const old=app.querySelector('#'+dialog.id);
     if(old)old.replaceWith(dialog);
   }
   return true;
 }
 window.OHSections=Object.freeze({header,activate,commit,reset,destination});
})();
