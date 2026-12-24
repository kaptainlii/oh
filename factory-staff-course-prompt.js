import {handleStaffCourseKey} from './factory-staff-course-session.js';

/* Optional canvas overlay. The host is still responsible for teaching-only
   eligibility, renderer/floor/portal validation and rigid-body integration. */
export function mountStaffCoursePrompt({stage,canvas,session,activeHandle,cameraContext,onAction}={}){
 if(!stage||!canvas||!session||typeof activeHandle!=='function'||typeof cameraContext!=='function')return null;
 const doc=stage.ownerDocument,layer=doc.createElement('div'),button=doc.createElement('button');
 const key=doc.createElement('kbd'),label=doc.createElement('span'),feedback=doc.createElement('p');
 const approach=doc.createElement('p');
 approach.className='fx-staff-course-approach';approach.setAttribute('role','status');approach.hidden=true;
 approach.textContent='示意门已打开 · 对准门口中央，不代表可通行';
 layer.className='fx-staff-course-prompt';layer.hidden=true;
 button.type='button';button.className='fx-staff-course-action';
 button.setAttribute('aria-keyshortcuts','F');
 key.textContent='F';key.setAttribute('aria-hidden','true');button.append(key,label);
 feedback.className='fx-staff-course-feedback';feedback.setAttribute('role','status');feedback.hidden=true;
 layer.append(button,feedback,approach);stage.append(layer);
 let handle=null,shown=null,alive=true;
 const lifecycle=new AbortController();
 function update(){
  if(!alive)return null;
  const current=activeHandle(),ctx=current?cameraContext(current):null;
  const result=current&&ctx?session.cue(current,ctx):null;
  if(!result){
   const focused=doc.activeElement===button;
   const orient=current&&ctx&&session.openApproach?.(current,ctx)===true;
   layer.hidden=!orient;button.hidden=true;approach.hidden=!orient;
   handle=null;shown=null;feedback.textContent='';feedback.hidden=true;
   if(focused&&canvas.isConnected)canvas.focus({preventScroll:true});
   return null;
  }
  button.hidden=false;approach.hidden=true;
  const changed=handle!==current||shown?.id!==result.id||shown?.phase!==result.phase;
  if(changed){feedback.textContent='';feedback.hidden=true;}
  handle=current;shown=result;layer.hidden=false;
  if(label.textContent!==result.label)label.textContent=result.label;
  const detail=result.code+' 人员入口：'+result.label;
  if(button.getAttribute('aria-label')!==detail)button.setAttribute('aria-label',detail);
  button.disabled=result.action==='wait';if(key.hidden!==button.disabled)key.hidden=button.disabled;
  return result;
 }
 function tell(answer){
  if(!answer)return;
  feedback.hidden=answer.ok;feedback.textContent=answer.ok?'':answer.reason;
  onAction?.(answer);
  if(answer.ok&&doc.activeElement===button&&canvas.isConnected)canvas.focus({preventScroll:true});
  update();
 }
 canvas.addEventListener('keydown',e=>{
  if(!alive||layer.hidden||!shown)return;
  const current=activeHandle();
  if(!current||current!==handle)return;
  const answer=handleStaffCourseKey(e,shown,session,handle,()=>cameraContext(handle));
  if(answer){
   e.stopPropagation?.();
   tell(answer);
  }
 },{signal:lifecycle.signal});
 button.addEventListener('click',()=>{
  if(!alive||layer.hidden)return;
  const real=update();if(!real||real.action==='wait')return;
  tell(session.request(handle,real,cameraContext(handle)));
 },{signal:lifecycle.signal});
 return {update,remove(){alive=false;lifecycle.abort();layer.remove();}};
}
