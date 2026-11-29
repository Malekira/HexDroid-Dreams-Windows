'use strict';
// Render any addon menu hierarchy using the same side panels as native menus.
window.DreamsAddonMenus={
 render(host,items,{className='addon-menu-item',run,role=null,close=()=>{}}={}){
  const branches=[];
  function hide(branch){branch.open=false;for(const child of branch.querySelectorAll('details[open]'))child.open=false;}
  function append(parent,rows,depth){
   const groups=new Map();
   for(const item of rows){const path=Array.isArray(item.path)&&item.path.length?item.path:[item.label];const label=path[depth];if(label===undefined)continue;
    if(depth===path.length-1){const b=el('button',className,label);b.type='button';if(role)b.setAttribute('role',role);b.title=item.scriptName||'';b.dataset.script=item.script||'';b.onclick=()=>{branches.forEach(hide);close();Promise.resolve(run(item)).catch(e=>notify(e.message,true));};parent.append(b);continue;}
    if(!groups.has(label)){const branch=el('details',className+' menu-submenu addon-menu-branch'),head=el('summary','',label),fly=el('div','menu-flyout');fly.setAttribute('popover','manual');head.setAttribute('aria-haspopup','menu');head.setAttribute('aria-expanded','false');branch.append(head,fly);parent.append(branch);branches.push(branch);groups.set(label,{branch,head,fly,rows:[]});
     const open=()=>{for(const sibling of parent.children)if(sibling!==branch&&sibling.matches('details'))hide(sibling);branch.open=true;};head.onpointerenter=open;head.onclick=e=>{e.preventDefault();open();};head.onkeydown=e=>{if(e.key==='ArrowRight'){e.preventDefault();open();requestAnimationFrame(()=>fly.querySelector('button,summary')?.focus());}};
     branch.addEventListener('toggle',()=>{head.setAttribute('aria-expanded',String(branch.open));if(!branch.open){if(fly.matches(':popover-open'))fly.hidePopover();return;}fly.showPopover();const r=head.getBoundingClientRect(),width=fly.offsetWidth;fly.style.left=Math.max(4,r.right+width+4<innerWidth?r.right+3:r.left-width-3)+'px';fly.style.top=Math.max(4,Math.min(r.top,innerHeight-fly.offsetHeight-4))+'px';});
     fly.onkeydown=e=>{if(e.key==='ArrowLeft'||e.key==='Escape'){e.preventDefault();e.stopPropagation();hide(branch);head.focus();}else if(['ArrowDown','ArrowUp','Home','End'].includes(e.key)){e.preventDefault();e.stopPropagation();const buttons=[...fly.querySelectorAll(':scope>button,:scope>details>summary')],i=buttons.indexOf(document.activeElement);buttons[e.key==='Home'?0:e.key==='End'?buttons.length-1:(i+(e.key==='ArrowDown'?1:-1)+buttons.length)%buttons.length]?.focus();}};
    }groups.get(label).rows.push({...item,path});
   }for(const group of groups.values())append(group.fly,group.rows,depth+1);
  }
  append(host,items.map(item=>({...item,path:Array.isArray(item.path)&&item.path.length?item.path:[item.label]})),0);
  const root=host.closest('.menu');if(root){const onToggle=()=>{if(!root.open)branches.forEach(hide);};root.addEventListener('toggle',onToggle);host.__addonCleanups ||= new Map();host.__addonCleanups.set(className,()=>{branches.forEach(hide);root.removeEventListener('toggle',onToggle);});}
 },
 clear(host,className){host.__addonCleanups?.get(className)?.();host.__addonCleanups?.delete(className);for(const branch of host.querySelectorAll('details.'+className))for(const fly of branch.querySelectorAll('.menu-flyout'))if(fly.matches(':popover-open'))fly.hidePopover();for(const row of host.querySelectorAll('.'+className))row.remove();}
};

document.addEventListener('pointerdown',e=>{if(!e.target.closest('.menu,.addon-menu-branch'))for(const b of document.querySelectorAll('.addon-menu-branch[open]'))b.open=false;});
window.addEventListener('resize',()=>{for(const b of document.querySelectorAll('.addon-menu-branch[open]'))b.open=false;});
