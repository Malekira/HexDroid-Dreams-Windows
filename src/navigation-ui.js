'use strict';
(()=>{
 const nav=document.querySelector('.menubar nav'),find=label=>[...nav.querySelectorAll(':scope>.menu')].find(m=>m.querySelector(':scope>summary')?.textContent.trim()===label),view=find('Ver'),commands=find('Comandos'),appearance=find('Apariencia');
 const tools=el('details','menu tools-menu'),head=el('summary','','Herramientas'),popup=el('div','menu-popup');tools.id='commands-menu';tools.append(head,popup);(view||appearance).before(tools);
 for(const child of [...(view?.querySelector(':scope>.menu-popup')?.children||[])]){
  const label=child.textContent.trim();
  if(label==='Visor de logs')popup.append(child);
  else if(child.id==='windows-menu'||child.dataset.action?.startsWith('toggle-'))appearance.querySelector(':scope>.menu-popup').append(child);
 }
 for(const branch of appearance.querySelectorAll('.appearance-branch'))popup.append(branch);
 const appearancePopup=appearance.querySelector(':scope>.menu-popup'),firstPanel=appearancePopup.querySelector('[data-action=toggle-privates]');if(firstPanel)firstPanel.before(el('hr'));if($('windows-menu'))appearancePopup.append($('windows-menu'));
 popup.append(el('hr'));
 for(const node of [...(commands?.querySelector(':scope>.menu-popup')?.children||[])])popup.append(node);
 view?.remove();commands?.remove();
 const hide=()=>{for(const branch of document.querySelectorAll('.menubar .menu-submenu[open]')){branch.open=false;const fly=branch.querySelector(':scope>.menu-flyout');if(fly?.matches(':popover-open'))fly.hidePopover();}};
 for(const root of [tools,appearance])root.addEventListener('toggle',()=>{if(!root.open)hide();else{window.refreshDreamsWritingMenus?.();for(const other of nav.querySelectorAll(':scope>.menu'))if(other!==root)other.open=false;}});
 document.addEventListener('click',event=>{const branch=event.target.closest('.menubar summary')?.parentElement;if(branch?.classList.contains('menu-submenu'))for(const other of nav.querySelectorAll('.menu-submenu[open]'))if(other!==branch&&!other.contains(branch)){other.open=false;const fly=other.querySelector(':scope>.menu-flyout');if(fly?.matches(':popover-open'))fly.hidePopover();}if(event.target.closest('.menubar button')){tools.open=false;appearance.open=false;hide();}});
 window.refreshDreamsScriptMenus?.().catch(error=>notify(error.message,true));
 // The settings tree follows the same ownership as the menu bar.
 const sections=[...document.querySelectorAll('.settings-group')].find(g=>g.querySelector('summary')?.textContent==='Herramientas')?.querySelector('.settings-children');
 if(sections)for(const key of ['writing','nickCompletion']){const button=document.querySelector(`[data-section="${key}"]`);if(button)sections.append(button);}
})();
