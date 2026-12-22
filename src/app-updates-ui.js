'use strict';
(()=>{
 const panel=document.createElement('dialog');panel.id='app-updates-dialog';panel.setAttribute('aria-label','Actualizaciones');
 const header=el('header','dialog-header');header.append(el('h2','','Actualizaciones'));const close=el('button','','×');close.type='button';close.setAttribute('aria-label','Cerrar');close.onclick=()=>panel.close();header.append(close);
 const body=el('div','dialog-body'),version=el('p'),status=el('p'),progress=el('progress'),buttons=el('div','dialog-actions');status.setAttribute('role','status');progress.max=100;progress.style.width='100%';body.append(version,status,progress,buttons);panel.append(header,body);panel.style.width='min(440px, calc(100vw - 24px))';document.body.append(panel);
 let announced='',readyAnnounced='';
 let state={phase:'idle',currentVersion:appVersion};
 const labels={idle:'Busca si hay una nueva versión.',checking:'Buscando actualizaciones…',current:'Tienes la versión más reciente.',available:'Hay una nueva versión disponible.',downloading:'Descargando actualización…',ready:'Actualización lista. Reinicia cuando quieras instalarla.',installing:'Reiniciando para instalar…',portable:'Instala DreamsIRC una vez para recibir actualizaciones desde la aplicación. Tus datos se conservan.'};
 function draw(){version.textContent='Versión instalada: '+state.currentVersion+(state.version?' · Nueva: '+state.version:'');status.textContent=state.phase==='error'?'No se pudo actualizar. '+state.error:labels[state.phase]||'';progress.hidden=state.phase!=='downloading';progress.value=state.percent||0;buttons.replaceChildren();
  const add=(text,action)=>{const button=el('button','',text);button.type='button';button.onclick=async()=>{button.disabled=true;try{if(action==='install')await persist();const result=await api.update(action);if(result?.error)throw Error(result.error);state=result;draw();}catch(error){state={...state,phase:'error',error:error.message};draw();}};buttons.append(button);};
  if(!state.installed)add('Descargar instalador','installer');else if(state.phase==='available')add('Descargar actualización','download');else if(state.phase==='ready')add('Reiniciar e instalar','install');else if(['idle','current','error'].includes(state.phase))add('Buscar actualizaciones','check');
  const menu=$('app-update-menu');if(menu)menu.textContent=['available','downloading','ready'].includes(state.phase)?'Actualización disponible':'Buscar actualizaciones';
 }
 actions['app-updates']=async()=>{if(!api.update){notify('Esta versión no admite actualizaciones.',true);return;}const result=await api.update('status');if(result?.error)throw Error(result.error);state=result;draw();panel.showModal();};
 api.onEvent(event=>{if(event.type==='app-update'){state=event;draw();if(state.phase==='available'&&announced!==state.version){announced=state.version;if(!panel.open)notify('DreamsIRC '+state.version+' disponible en Ayuda → Buscar actualizaciones.');}if(state.phase==='ready'&&readyAnnounced!==state.version){readyAnnounced=state.version;if(!panel.open)notify('Actualización descargada. Puedes instalarla desde Ayuda.');}}});
 if(api.update)api.update('status').then(result=>{if(!result?.error){state=result;draw();}}).catch(()=>{});
})();
