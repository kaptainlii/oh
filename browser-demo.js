/* Keep the course app and all simulation records inside the current tab. */
(async () => {
  'use strict';
  const text=document.querySelector('#demo-status'), bar=document.querySelector('#demo-progress');
  const key='oh-course:v1:';
  const saved=name=>{try{return sessionStorage.getItem(key+name);}catch{return null;}};
  const persist=(name,value)=>{try{sessionStorage.setItem(key+name,value);}catch{
    console.warn('仅在本次页面打开期间保留演示操作。');
  }};
  const pending=new Map();
  let serial=0;
  try{
    const parts=await (window.ohDownloads || null);
    if(parts?.problem)throw Error(parts.problem);
    const worker=new Worker(window.demoWorkerURL || './worker.js?v=2');
    await new Promise((resolve,reject)=>{
      const timer=setTimeout(()=>reject(Error('初始化超时，请检查网络后重试。')),120000);
      worker.onerror=event=>{
        clearTimeout(timer);
        reject(Error(event.message || '演示程序加载失败'));
        for(const call of pending.values())call.reject(Error('演示程序暂停，请刷新重试。'));
      };
      worker.onmessage=({data})=>{
        if(data.progress){
          bar.value=parts?Math.max(bar.value,91+data.progress/20):data.progress;
          text.textContent=data.message;
          return;
        }
        if(data.ready){clearTimeout(timer);bar.value=96;text.textContent='正在打开工作台';resolve();return;}
        if(data.problem&&!data.id){clearTimeout(timer);reject(Error(data.problem));return;}
        if(data.snapshot)persist('snapshot',data.snapshot);
        if(data.role)persist('role',data.role);
        const call=pending.get(data.id);
        if(!call)return;
        pending.delete(data.id);
        if(data.problem){call.reject(Error('演示操作未完成，请重试。'));return;}
        const body=data.body ? Uint8Array.from(atob(data.body),c=>c.charCodeAt(0)) : null;
        call.resolve(new Response(body,{status:data.status,headers:data.headers}));
      };
      worker.postMessage({init:true,parts,snapshot:saved('snapshot'),role:saved('role')||'admin'},parts?[Object.values(parts)[0].buffer]:[]);
    });
    const nativeFetch=window.fetch.bind(window);
    window.fetch=(url,options={})=>{
      if(typeof url!=='string'||!url.startsWith('/api/'))return nativeFetch(url,options);
      const id=++serial, {signal,body='',method='GET',headers={}}=options;
      let abort;
      return new Promise((resolve,reject)=>{
        abort=()=>{pending.delete(id);reject(new DOMException('Aborted','AbortError'));};
        if(signal?.aborted)return abort();
        signal?.addEventListener('abort',abort,{once:true});
        pending.set(id,{resolve,reject});
        worker.postMessage({id,method,path:url,headers:Object.fromEntries(new Headers(headers)),body});
      }).finally(()=>signal?.removeEventListener('abort',abort));
    };
    await import(window.demoAppURL || './app.js');
  }catch(error){
    console.error(error);
    text.textContent='演示暂时未能打开，请刷新重试。';
    bar.hidden=true;
    document.querySelector('#demo-retry').hidden=false;
  }
})();
