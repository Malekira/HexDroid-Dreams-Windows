'use strict';
(()=>{
 const call=async(name,data)=>{const r=await api.advanced(name,data);if(r?.error)throw Error(r.error);return r;};
 const fields=(id=active?.id||selectedNetworkId,target=selected()?.name||'*',nick='')=>({network:id,target,nick});
 const run=(item,f)=>call('script.mirc.menu',{...f,script:item.script,key:item.key});
 const catalog=async f=>{const r=await call('script.mirc.menus',f);return Array.isArray(r)?r:[];};
 let toolbarSerial=0;
 function toolbar(script,items){
  const bar=document.querySelector('.network-strip');if(!bar)return;
  const old=[...bar.querySelectorAll('.mirc-network-button')].filter(b=>b.dataset.script===script);
  for(const item of items){let b=old.find(b=>b.dataset.key===item.key);if(b)old.splice(old.indexOf(b),1);else{b=el('button','small-button mirc-network-button');b.type='button';b.dataset.script=script;b.dataset.key=item.key;bar.append(b);}b.textContent=item.label.slice(0,100);b.title=item.label;b.onclick=()=>run({...item,script},fields()).catch(e=>notify(e.message,true));}
  old.forEach(b=>b.remove());const picker=bar.querySelector('.network-picker');let after=picker;for(const b of bar.querySelectorAll('.mirc-network-button')){if(after&&after.nextElementSibling!==b)after.after(b);after=b;}
 }
 async function refreshToolbar(){if(!api.advanced)return;const serial=++toolbarSerial;const rows=await catalog(fields());if(serial!==toolbarSerial)return;const owners=new Set([...document.querySelectorAll('.mirc-network-button')].map(b=>b.dataset.script));for(const r of rows)if(r.scopes.includes('networkbar'))owners.add(r.script);for(const id of owners)toolbar(id,rows.filter(r=>r.script===id&&r.scopes.includes('networkbar')));}
 api.onEvent(e=>{
  if(e.type==='mirc-dialogs'){
   if(e.reset){toolbarSerial++;document.querySelectorAll('.mirc-network-button').forEach(b=>b.remove());return;}
   if(e.removeScript){toolbarSerial++;toolbar(e.removeScript,[]);refreshToolbar().catch(()=>{});}
   if(Array.isArray(e.toolbar)){toolbarSerial++;toolbar(e.script,e.toolbar);}
  }
  if(e.type==='script-commands')refreshToolbar().catch(e=>notify(e.message,true));
 });
 refreshToolbar().catch(()=>{});
 const scriptsMenu=()=>[...document.querySelectorAll('.menubar nav>.menu')].find(m=>m.querySelector(':scope>summary')?.textContent.trim()==='Scripts');
 document.addEventListener('click',async e=>{
  const menu=scriptsMenu();if(!menu||e.target!==menu.querySelector(':scope>summary'))return;
  try{const f=fields(),rows=await catalog(f);menu.querySelectorAll('.mirc-menu-item').forEach(n=>n.remove());
   for(const item of rows.filter(r=>r.scopes.includes('menubar'))){const b=el('button','mirc-menu-item',item.label);b.title=item.scriptName;b.onclick=()=>{menu.open=false;run(item,f).catch(e=>notify(e.message,true));};menu.querySelector(':scope>.menu-popup')?.append(b);}
  }catch(e){notify(e.message,true);}
 });
 function wrap(name,scope){const original=window[name];if(typeof original!=='function')return;
  window[name]=async function(event,id,c,nick){event.preventDefault();event.stopPropagation();try{
   const f=fields(id,c.name,nick||''),rows=await catalog(f),show=contextMenu.show;
   contextMenu.show=function(ev,title,items){return show.call(this,ev,title,[...items,...rows.filter(r=>r.scopes.includes(scope|| (c.kind==='channel'?'channel':c.kind==='server'?'status':'query'))).map(r=>({label:r.label,action:()=>run(r,f)}))]);};
   try{return original(event,id,c,nick);}finally{contextMenu.show=show;}
  }catch(e){notify(e.message,true);original(event,id,c,nick);}};
 }
 wrap('conversationMenu');wrap('userMenu','nicklist');
})();
