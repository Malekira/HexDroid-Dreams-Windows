(function(root,factory){const api=factory();if(typeof module==='object'&&module.exports)module.exports=api;else root.DreamsMessageMedia=api;})(globalThis,function(){
 'use strict';
 function describe(value,tags={}){let u;try{u=new URL(value);}catch{return null;}if(u.protocol!=='https:'||u.username||u.password)return null;
 const h=u.hostname.toLowerCase(),path=u.pathname.toLowerCase();let id;
 if(['youtube.com','www.youtube.com','m.youtube.com','youtube-nocookie.com','www.youtube-nocookie.com'].includes(h))id=u.searchParams.get('v')||/^\/(?:shorts|embed)\/([^/]+)/.exec(u.pathname)?.[1];else if(h==='youtu.be')id=u.pathname.slice(1);
 if(id&&/^[a-zA-Z0-9_-]{11}$/.test(id))return{url:u.href,kind:'youtube',id,label:'Ver YouTube'};
 if(Object.hasOwn(tags,'+https://chat.viciochat.org/voice')||/\.(?:mp3|ogg|oga|opus|wav|m4a|aac)$/.test(path))return{url:u.href,kind:'audio',label:'Escuchar audio'};
 if(/\.(?:mp4|webm|ogv|mov)$/.test(path))return{url:u.href,kind:'video',label:'Ver video'};
 if(/\.(?:png|jpe?g|gif|webp|bmp|avif)$/.test(path))return{url:u.href,kind:'image',label:/\.(?:gif|webp)$/.test(path)?'Ver GIF / imagen':'Cargar imagen'};
 return null;}
 function fromMessage(text,tags){return [...new Set(String(text||'').match(/https:\/\/[^\s<>]+/gi)||[])].map(url=>describe(url,tags)).filter(Boolean);}
 return{describe,fromMessage};
});
