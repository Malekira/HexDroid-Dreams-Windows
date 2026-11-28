'use strict';
(()=>{
 let receivedNativeState=false;
 const update=fullscreen=>document.documentElement.classList.toggle('dreams-fullscreen',fullscreen===true);
 document.addEventListener('keydown',e=>{if(e.key!=='F11'||e.ctrlKey||e.altKey||e.metaKey)return;e.preventDefault();if(e.repeat)return;if(api.advanced)api.advanced('app.fullscreen.toggle').then(r=>{if(r?.error)notify(r.error,true);}).catch(error=>notify(error.message,true));});
 api.onEvent(e=>{if(e.type==='fullscreen'){receivedNativeState=true;update(e.fullscreen);}});
 if(api.advanced)api.advanced('app.fullscreen').then(result=>{if(!receivedNativeState&&typeof result?.fullscreen==='boolean')update(result.fullscreen);}).catch(()=>{});
})();
