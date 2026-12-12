'use strict';
function entry(config,id,type,data){
 if(config.settings.eventsEnabled===false||data.privateOnly||data.initial||data.duplicate)return null;
 const profile=config.profiles?.find(p=>p.id===id);if(!profile)return null;
 const address=data.host?' ('+(data.ident?data.ident+'@':'')+data.host+')':data.hostUnavailable?' (host no disponible)':'';
 let text;
 if(type==='presence'&&!data.renamed&&typeof data.online==='boolean')text=(data.currentNick||data.nick)+address+(data.online?' se conectó':' se desconectó');
 else if(type==='presence-nick'&&data.old&&data.newNick&&data.old!==data.newNick)text=data.old+' → '+data.newNick+address+(data.guest?' cambió a un nick Guest; motivo no confirmado por la red':' cambió de nick');
 if(!text)return null;
 return{category:type==='presence-nick'?'nick':'notify',online:data.online,target:'*notify*',nick:'Contactos',event:true,eventType:'notify',activity:true,presenceKey:data.presenceKey,text:'['+profile.name+' · '+profile.host+'] '+text,time:data.time||new Date().toISOString()};
}
module.exports={entry};
