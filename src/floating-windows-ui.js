'use strict';
// Shared controls for every HTML floating window, including dynamically created addons.
(()=>{
 const dock=document.createElement('div');dock.id='floating-window-dock';dock.setAttribute('aria-label','Ventanas minimizadas');document.body.append(dock);
 const states=new WeakMap();
 function enhance(dialog){
  let header=dialog.querySelector('.dialog-header');
  if(states.get(dialog)?.header===header&&header?.querySelector('.floating-control'))return;
  states.get(dialog)?.restore?.remove();
  if(!header){header=document.createElement('header');header.className='dialog-header';const title=document.createElement('h2');title.textContent=dialog.getAttribute('aria-label')||'Ventana';header.append(title);dialog.prepend(header);}
  const state={restore:null,modal:false,header};states.set(dialog,state);dialog.classList.add('floating-window');
  let close=header.querySelector(':scope > button:last-child');
  if(!close){close=document.createElement('button');close.type='button';close.textContent='×';close.onclick=()=>dialog.close();header.append(close);}
  if(!close.getAttribute('aria-label'))close.setAttribute('aria-label','Cerrar');
  function control(label,text,action){const b=document.createElement('button');b.type='button';b.className='secondary floating-control';b.setAttribute('aria-label',label);b.title=label;b.textContent=text;b.onclick=action;header.insertBefore(b,close);return b;}
  const maximize=control('Maximizar','□',()=>{const on=dialog.classList.toggle('floating-maximized');maximize.textContent=on?'❐':'□';maximize.setAttribute('aria-label',on?'Restaurar':'Maximizar');maximize.title=on?'Restaurar':'Maximizar';});
  const minimize=control('Minimizar','−',()=>{
   if(state.restore)return;state.modal=dialog.matches(':modal');
   const restore=document.createElement('button');restore.type='button';restore.className='secondary';restore.textContent=header.querySelector('h2')?.textContent||dialog.getAttribute('aria-label')||'Ventana';restore.setAttribute('aria-label','Restaurar '+restore.textContent);state.restore=restore;
   // Close natively to release modal focus/inertness; suppress disposal for this one close event.
   state.minimizing=true;dialog.close();dock.append(restore);restore.onclick=()=>{restore.remove();state.restore=null;if(!dialog.isConnected)return;state.modal?dialog.showModal():dialog.show();};restore.focus();
  });header.insertBefore(minimize,maximize);
  header.addEventListener('dblclick',e=>{if(!e.target.closest('button,input,select'))maximize.click();});
  let drag=null;header.addEventListener('pointerdown',e=>{if(e.button!==0||e.target.closest('button,input,select')||dialog.classList.contains('floating-maximized'))return;const r=dialog.getBoundingClientRect();drag={x:e.clientX-r.left,y:e.clientY-r.top};header.setPointerCapture(e.pointerId);e.preventDefault();});
  header.addEventListener('pointermove',e=>{if(!drag)return;Object.assign(dialog.style,{position:'fixed',margin:'0',transform:'none',inset:'auto',left:Math.max(0,Math.min(innerWidth-60,e.clientX-drag.x))+'px',top:Math.max(0,Math.min(innerHeight-32,e.clientY-drag.y))+'px'});});
  for(const name of ['pointerup','pointercancel','lostpointercapture'])header.addEventListener(name,()=>drag=null);
  dialog.addEventListener('close',event=>{if(state.minimizing){event.stopImmediatePropagation();state.minimizing=false;return;}state.restore?.remove();state.restore=null;},true);
 }
 function scan(){document.querySelectorAll('dialog').forEach(enhance);for(const b of dock.children)if(![...document.querySelectorAll('dialog')].some(d=>states.get(d)?.restore===b))b.remove();}
 new MutationObserver(scan).observe(document.body,{childList:true,subtree:true});scan();
})();
