'use strict';
(()=>{
 document.addEventListener('click',e=>{const button=e.target.closest('#users-toggle,.mdi-users-button');if(!button||button.disabled||innerWidth>=560)return;e.preventDefault();e.stopImmediatePropagation();const window=button.closest('.mdi-window');if(window&&active?.target!==window.dataset.target)choose(window.dataset.network,window.dataset.target,false);if(selected())selected().showUsers=true;applyConversationUsers();document.body.classList.toggle('compact-users-open');},true);
 window.addEventListener('resize',()=>{if(innerWidth>=560)document.body.classList.remove('compact-users-open');});
 const footer=document.querySelector('.sidebar-footer');if(!footer)return;
 footer.tabIndex=0;footer.setAttribute('role','button');footer.setAttribute('aria-label','Cambiar de red');footer.setAttribute('aria-haspopup','dialog');
 const dialog=el('dialog','utility-dialog');dialog.id='network-switch-dialog';const header=el('header','dialog-header'),close=el('button','secondary','Cerrar'),body=el('div','form-content');header.append(el('h2','','Cambiar de red'),close);close.type='button';close.onclick=()=>dialog.close();dialog.append(header,body);document.body.append(dialog);
 function open(){body.replaceChildren();for(const p of config.profiles){const n=network(p.id),b=el('button','secondary',p.name+' · '+(n.nick||p.nick||'')+(n.state==='connected'?' · Conectada':''));b.type='button';b.setAttribute('aria-pressed',String(p.id===(active?.id||selectedNetworkId)));b.onclick=()=>{dialog.close();const picker=$('network-select');picker.value=p.id;picker.dispatchEvent(new Event('change',{bubbles:true}));};body.append(b);}const add=el('button','secondary','Agregar red…');add.type='button';add.onclick=()=>{dialog.close();openNetwork();};body.append(add);if(!dialog.open)dialog.showModal();}
 footer.addEventListener('click',open);footer.addEventListener('keydown',e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();open();}});
})();
