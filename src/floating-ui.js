'use strict';
(()=>{const stack=el('div','floating-alerts');stack.setAttribute('aria-live','polite');document.body.append(stack);if(stack.showPopover)stack.popover='manual';window.showDreamsPopup=(text,kind='notification',action)=>{const item=el('button','floating-alert '+(kind==='notify'?'notify-alert':kind==='tracking'?'tracking-alert':'notification-alert'),text);item.type='button';let timer;const remove=()=>{clearTimeout(timer);item.remove();};item.onclick=()=>{remove();action?.();};stack.append(item);if(stack.showPopover){if(stack.matches(':popover-open'))stack.hidePopover();stack.showPopover();}while(stack.children.length>4)stack.firstChild.remove();timer=setTimeout(remove,7000);};api.onEvent(e=>{
 if(e.type!=='notification-popup')return;
 const kind=e.kind||(/^[#&+!]/.test(e.target||'')?'mention':'private'),s=config.settings;
 if(s.systemAlerts===false||(kind==='private'?s.popupPrivates!==true:kind==='notice'?s.popupNotices===false:kind==='invite'?s.popupInvites===false:s.popupMentions===false))return;
 window.showDreamsPopup((e.nick||'Servidor')+' · '+e.target+'\n'+e.text,'notification',()=>choose(e.id,e.target));
});})();
