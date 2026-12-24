/* One SQLite file per Worker. No request is forwarded to an application server. */
'use strict';
let packed;
const bundled = self.bundledFiles;
const base = bundled ? "https://offline.invalid/engine/" : new URL("./engine/",location.href).href;
const fromBundle = name => {
  if(packed && Object.hasOwn(packed,name))return packed[name];
  const encoded = bundled[name];
  if (typeof encoded !== 'string') throw new Error("Missing resource: " + name);
  const raw = atob(encoded);
  const result = new Uint8Array(raw.length);
  for(let i=0;i<raw.length;i++) result[i] = raw.charCodeAt(i);
  return result;
};
const originalImport = self.importScripts.bind(self);
const nativeFetch = self.fetch.bind(self);
const getName = input => {
  const url = new URL(input?.url || input,base);
  if(!url.href.startsWith(base)) throw new Error("Unexpected engine request");
  return url.pathname.split('/').pop();
};
self.importScripts = (...args) => {
  if(!packed && !bundled)return originalImport(...args);
  for(const item of args){
    const url=URL.createObjectURL(new Blob([fromBundle(getName(item))],{type:"text/javascript"}));
    originalImport(url);
  }
};
const progress = (progress,message) => postMessage({progress,message});
const received = new Set();
self.fetch = async (input,init) => {
  const name=getName(input);
  const response=(packed||bundled) ? new Response(fromBundle(name)) : await nativeFetch(input,init);
  if(!response.ok) throw Error(name+" · HTTP "+response.status);
  received.add(name);
  progress(Math.min(72,10+received.size*8),"正在加载演示组件");
  if (name.endsWith('.wasm') && response.headers.get('Content-Type')!=='application/wasm')
    return new Response(response.body,{headers:{'Content-Type':'application/wasm'}});
  return response;
};
let dispatch;
async function start(data) {
  packed=data.parts;
  progress(8,packed?'正在启动演示':'正在加载演示组件');
  importScripts(base+'pyodide.js');
  const [py,source]=await Promise.all([
    loadPyodide({indexURL:base,packageBaseUrl:base,packages:['sqlite3','hashlib','ssl']}),
    fetch(base+'course.zip').then(r=>r.arrayBuffer())
  ]);
  progress(80,'正在准备模拟档案');
  py.unpackArchive(source,'zip',{extractDir:'/course'});
  py.runPython("import sys\nsys.dont_write_bytecode = True\nsys.path.insert(0, '/course')\nimport run_demo");
  const init=py.runPython('run_demo.start');
  init(data.snapshot||'',data.role||'admin');
  init.destroy();
  dispatch=py.runPython('run_demo.dispatch');
  postMessage({ready:true});
}
self.onmessage = async ({data})=>{
  try {
    if(data.init) return await start(data);
    postMessage({id:data.id,...JSON.parse(dispatch(JSON.stringify(data)))});
  } catch(error) {
    console.error(error);
    postMessage({id:data.id,problem:String(error).slice(-650)});
  }
};

