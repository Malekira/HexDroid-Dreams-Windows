"use strict";
(()=>{
 const list=$('sidebar-notify-list'),header=document.querySelector('.notify-sidebar-title'),divider=list?.nextElementSibling;
 if(!list||!header||!divider)return;
 const toggle=el('button','icon-button contacts-height-toggle','▾');toggle.type='button';header.append(toggle);
 divider.id='contacts-height-resizer';divider.tabIndex=0;divider.setAttribute('role','separator');divider.setAttribute('aria-label','Altura de Contactos');divider.setAttribute('aria-orientation','horizontal');divider.setAttribute('aria-valuemin','0');
 function apply(){const limit=Math.max(0,$('private-panel').clientHeight-header.offsetHeight-160),height=Math.min(config.settings.contactsHeight??160,limit);list.style.height=height+'px';list.style.maxHeight=height+'px';list.style.minHeight='0';list.style.paddingBottom=height?'5px':'0';list.hidden=height===0;toggle.textContent=height?'▾':'▸';toggle.setAttribute('aria-label',height?'Compactar Contactos':'Expandir Contactos');toggle.setAttribute('aria-expanded',String(height>0));divider.setAttribute('aria-valuenow',String(height));divider.setAttribute('aria-valuemax',String(limit));}
 function change(value){config.settings.contactsHeight=Math.max(0,Math.min(1000,Math.round(value)));if(config.settings.contactsHeight>0)config.settings.contactsExpandedHeight=config.settings.contactsHeight;apply();}
 function save(){persist().catch(e=>notify(e.message,true));}
 toggle.onclick=()=>{change(config.settings.contactsHeight===0?(config.settings.contactsExpandedHeight||160):0);save();};
 let start;
 divider.addEventListener('pointerdown',e=>{if(e.button!==0)return;e.preventDefault();start={y:e.clientY,height:list.getBoundingClientRect().height};divider.setPointerCapture(e.pointerId);});
 divider.addEventListener('pointermove',e=>{if(start)change(start.height+e.clientY-start.y);});
 for(const event of ['pointerup','pointercancel','lostpointercapture'])divider.addEventListener(event,()=>{if(start){start=null;save();}});
 divider.addEventListener('keydown',e=>{if(!['ArrowUp','ArrowDown','Home','End'].includes(e.key))return;e.preventDefault();change(e.key==='Home'?0:e.key==='End'?$('private-panel').clientHeight-header.offsetHeight-160:(config.settings.contactsHeight??160)+(e.key==='ArrowUp'?-10:10));save();});
 divider.ondblclick=()=>toggle.click();window.addEventListener('resize',apply);const previous=window.refreshDreamsNetworkActivity;window.refreshDreamsNetworkActivity=()=>{previous?.();apply();};apply();
})();
