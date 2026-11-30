'use strict';
(()=>{
 window.addDreamsRoomFavorite=async(id,room)=>{if(!profile(id)||!network(id).conversations.get(fold(room))?.joined)throw Error('Entrá en la sala para agregarla a favoritas.');config.settings.favoriteRooms ||= [];if(!config.settings.favoriteRooms.some(r=>r.network===id&&fold(r.name)===fold(room))){config.settings.favoriteRooms.push({network:id,name:room});await persist();}notify(room+' está en favoritas.');};
 window.openDreamsRoomInfo=async(id,room)=>{if(!profile(id)||network(id).state!=='connected'||!/^[#&+!][^\s,:\0]{1,199}$/.test(room||''))throw Error('Seleccioná una sala y conectate a su red.');await sendCommand(id,room,'/msg chan info '+room);choose(id,'chan');};
 const menu=[...document.querySelectorAll('.menubar nav>.menu')].find(m=>m.querySelector(':scope>summary')?.textContent==='Salas'),popup=menu?.querySelector(':scope>.menu-popup');
 for(const [label,action] of [['Info de sala',()=>window.openDreamsRoomInfo(active.id,selected().name)],['Agregar sala actual a favoritas',()=>window.addDreamsRoomFavorite(active.id,selected().name)]]){const b=el('button','',label);b.type='button';b.onclick=()=>{menu.open=false;Promise.resolve(action()).catch(e=>notify(e.message,true));};popup?.insertBefore(b,popup.querySelector('#favorites-menu'));menu?.addEventListener('toggle',()=>{b.disabled=!active||selected()?.kind!=='channel'||!selected().joined;});}
})();
