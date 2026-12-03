'use strict';
(()=>{
 async function refresh(items){
  if(!items&&api.advanced){const r=await api.advanced('script.menus');if(r?.error)throw Error(r.error);items=Array.isArray(r)?r:[];}
  for(const menu of [...document.querySelectorAll('.menubar nav>.menu'),document.getElementById('windows-menu')].filter(Boolean)){
   const host=menu.querySelector(':scope>.menu-popup,:scope>.menu-flyout');if(!host)continue;DreamsAddonMenus.clear(host,'script-menu-item');const location=menu.querySelector(':scope>summary')?.textContent.trim();
   DreamsAddonMenus.render(host,(items||[]).filter(item=>(item.location===location||location==='Herramientas'&&['Ver','Comandos'].includes(item.location))),{className:'script-menu-item',close:()=>{menu.open=false;},run:async item=>{const viewing=window.getDreamsProfileContext?.();const r=await api.advanced('script.menu.run',{script:item.script,key:item.key,network:active?.id||selectedNetworkId,target:selected()?.name||'*',nick:viewing&&viewing.id===active?.id?viewing.nick:selected()?.kind==='private'?selected().name:''});if(r?.error)throw Error(r.error);}});
  }
 }
 api.onEvent(e=>{if(e.type==='script-commands')refresh(e.menus).catch(err=>notify(err.message,true));});
 window.refreshDreamsScriptMenus=refresh;
 refresh().catch(e=>notify(e.message,true));
})();
