/* Fetch the classroom engine early. Only a missed block needs to be retried. */
window.ohDownloads=(async()=>{
  if(!self.DecompressionStream || !self.crypto?.subtle)return null;
  const {files,blocks,length}={"files":[["course.zip",0,77221],["hashlib-1.0.0-cp313-cp313-pyodide_2025_0_wasm32.whl",77221,11288],["libopenssl-1.1.1w.zip",88509,796824],["pyodide-lock.json",885333,109732],["pyodide.asm.js",995065,1073033],["pyodide.asm.wasm",2068098,8645967],["pyodide.js",10714065,17331],["python_stdlib.zip",10731396,2416866],["sqlite3-1.0.0-cp313-cp313-pyodide_2025_0_wasm32.whl",13148262,566355],["ssl-1.0.0-cp313-cp313-pyodide_2025_0_wasm32.whl",13714617,65169]],"blocks":[{"hash":"f7d8ae96d7c21ae3a843f45c451746d5878eb714b23bfb3d23c216449db742eb","offset":0,"size":262144},{"hash":"dc47e3eb45aeb3bb9d810c3659aedeb91bfe41e68c43c2e64c1a90cd3d7cf77f","offset":262144,"size":262144},{"hash":"8f1ccd01d876942ceeb096e4524771b5f7e62b1441a8414ebf56772988ee2a09","offset":524288,"size":262144},{"hash":"1844d1f85398d380c103fda77c9091381328131c3f689f5c955a15cbc0d659de","offset":786432,"size":262144},{"hash":"8a9d20afc6cf1b6da42be63eea6d93f096589ecee7dc2821ecde4f12165ba7b6","offset":1048576,"size":262144},{"hash":"85f96e8ac403a082a5b8278cc6fe3f0656c6adaf2e6215f22a628b7087c8b052","offset":1310720,"size":262144},{"hash":"7abfa2a4f5927afb666c347da6cbe99623c53380a8ef6905784fb19455da013d","offset":1572864,"size":262144},{"hash":"042c1c6becd4d4ae4b07d65e5d90b5d539c02fe5766f282a44bb649b02da3eb6","offset":1835008,"size":262144},{"hash":"d9247e51ec120eaf90e14831ee85e39ae73d365068a3f29a3fa33a4be73fe280","offset":2097152,"size":262144},{"hash":"2e15b3e4d005543bc73f58ddd2d1ddc0a77b401dea2e1d465cbf005907852b6a","offset":2359296,"size":262144},{"hash":"6b00fa42fedc450ad0fc6ab1652e1dfb4c52827744911bf38314038000ff0dd6","offset":2621440,"size":262144},{"hash":"c09d2d240ed0adeabdd6a272184c3e9685f0244a9ac66e2d048b6b1ccd6c78be","offset":2883584,"size":262144},{"hash":"b5dda935e8742d2ef1baef9f2eeec2f7a56df81e28b2b3d26385b443035f10ad","offset":3145728,"size":262144},{"hash":"60aebebb5485e288455e46f62820ee618eb7af05179e259877411174d90d02d2","offset":3407872,"size":262144},{"hash":"6527269edd25fde631dac6702cbffaef60d45f8d32cb9c684e54ef7c0794b366","offset":3670016,"size":262144},{"hash":"07b4f647ff9d93de1a4dbea9d7d26cb40e8cd2381a3ecf23e3c8d1ee736465cb","offset":3932160,"size":262144},{"hash":"5ecc7881281c229fd9c7a0d5d67480216f9c295e6d4669bd777ac0f422d729eb","offset":4194304,"size":262144},{"hash":"7387bdc6b9b1e2dee785a4ea3cbb8a85cd0123e7684bebcc8fd3927e558e1bfd","offset":4456448,"size":262144},{"hash":"4cbe941ec563b2ed1866a9e2e9ea9cc69eb9a2cfdbec5dca4f1c02fe3b4a71d4","offset":4718592,"size":262144},{"hash":"a382f4c9a85c513a3e478448add8f23e9ee81d99eeb65134e6bce9cdc30b4868","offset":4980736,"size":262144},{"hash":"faa8e4643d0ec236afe49a8cbb60b48f6c15833cf543908b387561f2b0eead65","offset":5242880,"size":262144},{"hash":"d389bd4d2c9859fb76b64e9643ee68f4449bfaddce543ca6adc7422adac21f3b","offset":5505024,"size":262144},{"hash":"a072e1113b37704c5f0bc35d4025f84e15aecaeca3e1ee3f62a191e7d0ac1551","offset":5767168,"size":262144},{"hash":"28e762a5acdc94d2019a8453c482c833c190b91342472e5de9f2027d35da16b5","offset":6029312,"size":262144},{"hash":"23826d7613fd0ddca14813f9074c79ddf28913dcf9ab9d9e2c520b154a3011d7","offset":6291456,"size":262144},{"hash":"8fd1d83da4460425f49831e5a0f1620cee9547f39dc7f14b896a792dc130f33f","offset":6553600,"size":262144},{"hash":"fd860a9786c46a8adc8c065d9cbbd12c5ed156dbb0b7d625f3e2751906cab903","offset":6815744,"size":149397}],"length":6965141};
  const result=new Uint8Array(length);
  let next=0,done=0;
  function report(){
    const progress=document.getElementById("demo-progress");
    if(!progress)return;
    const percent=Math.floor(88*done/length);
    progress.value=3+percent;
    document.getElementById('demo-status').textContent="正在加载演示组件 · "+Math.floor(100*done/length)+"%";
  }
  document.addEventListener('DOMContentLoaded',report,{once:true});
  async function download(){
    while(next<blocks.length){
      const {hash,offset,size}=blocks[next++];
      for(let attempt=0;;attempt++){
        const controller=new AbortController();
        const clock=setTimeout(()=>controller.abort(),45000+attempt*15000);
        try {
          const r=await fetch('./parts/'+hash+'.bin',{signal:controller.signal,cache:attempt?'reload':'force-cache'});
          if(!r.ok)throw Error('HTTP '+r.status);
          const bytes=await r.arrayBuffer();
          const digest=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),b=>b.toString(16).padStart(2,'0')).join('');
          if(bytes.byteLength!==size||digest!==hash)throw Error('演示组件校验未通过');
          result.set(new Uint8Array(bytes),offset);
          done+=size;
          report();
          break;
        } catch(err) {
          if(attempt>=3)throw err;
          await new Promise(resolve=>setTimeout(resolve,500*(attempt+1)));
        } finally {clearTimeout(clock);}
      }
    }
  }
  await Promise.all(Array.from({length:6},download));
  const stream=new Blob([result]).stream().pipeThrough(new DecompressionStream('gzip'));
  const bytes=await new Response(stream).arrayBuffer();
  const contents={};
  for(const [name,offset,size] of files)contents[name]=new Uint8Array(bytes,offset,size);
  return contents;
})().catch(e=>({problem:String(e)}));
