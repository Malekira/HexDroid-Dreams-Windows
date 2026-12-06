'use strict';
const {fold}=require('../irc');
function decode(value){
 if(typeof value!=='string'||value.length>4096||!/^([A-Za-z0-9+/]{4})*([A-Za-z0-9+/]{3}=|[A-Za-z0-9+/]{2}==)?$/.test(value))return null;
 const text=Buffer.from(value,'base64').toString('utf8'),parts=text.split('|');
 if(parts.length<4||/[\x00-\x1f\ufffd]/.test(text))return null;
 return {location:parts[0],sex:parts[1],age:parts[2],photo:parts[3],extra:parts.slice(4)};
}
function encode(fields){
 const values=['location','sex','age','photo'].map(key=>String(fields[key]??''));
 if(values.some(v=>/[|\x00-\x1f]/.test(v)||v.length>500))throw Error('Los datos del perfil no pueden contener barras | ni saltos de línea.');
 if(values[2]&&!/^\d{1,3}$/.test(values[2]))throw Error('La edad debe ser un número de hasta tres cifras.');
 if(values[3]&&values[3]!=='#'&&!require('./avatar-policy').normalizePhoto(values[3],true))throw Error('La foto del perfil web debe ser una ruta o una URL del servicio de fotos compatible.');
 const extra=Array.isArray(fields.extra)?fields.extra.map(String):[];if(extra.some(v=>/[|\x00-\x1f]/.test(v)))throw Error('Metadatos adicionales no válidos.');
 return Buffer.from([...values,...extra].join('|'),'utf8').toString('base64');
}
function snapshot(runtime,id){
 const p=runtime.getConfig().profiles.find(p=>p.id===id);if(!p)throw Error('Seleccioná una red guardada.');
 const c=runtime.sessions.get(id),state=c?.userStates.get(fold(c.nick))||{};
 return {nick:c?.nick||p.nick,account:state.account||'',realName:p.realName||'',profile:decode(p.realName),photoUrl:p.photoUrl||'',publicMetadata:p.publicMetadata||{},metadata:{...p.publicMetadata,...(state.metadata||{})},connected:!!c?.ready,supported:!!c?.capabilities.has('draft/metadata-2'),setname:!!c?.capabilities.has('setname')};
}
function update(runtime,id,data){
 const config=structuredClone(runtime.getConfig()),p=config.profiles.find(p=>p.id===id);if(!p)throw Error('Seleccioná una red guardada.');
 const c=runtime.sessions.get(id),realName=data.webProfile?encode({...data.profile,extra:decode(p.realName)?.extra||[]}):String(data.realName??'');
 if(!realName||/[\0\r\n]/.test(realName)||Buffer.byteLength(realName)>Math.min(490,c?.realNameLimit||490))throw Error('El perfil supera el límite de nombre real de esta red o contiene datos no válidos.');
 const photoUrl=String(data.photoUrl||'');if(p.publicMetadata&&photoUrl!==p.photoUrl){delete p.publicMetadata.avatar;delete p.publicMetadata['avatar-url'];}const validated=require('../irc').validateProfile({...p,realName,photoUrl});Object.assign(p,{realName:validated.realName,photoUrl:validated.photoUrl});
 runtime.saveConfig(config);const session=runtime.sessions.sessions.get(id);if(session)Object.assign(session.profile,{realName:p.realName,photoUrl:p.photoUrl,publicMetadata:p.publicMetadata||{}});
 if(c){Object.assign(c.profile,{realName:p.realName,photoUrl:p.photoUrl,publicMetadata:p.publicMetadata||{}});c.ownAvatarTemplate=p.photoUrl||config.settings.avatarUrlTemplate;if(c.ready&&c.capabilities.has('setname'))c.sendRaw('SETNAME :'+realName);if(c.ready)c.publishOwnAvatar(true);}
 return {ok:true,reconnect:!c?.ready||!c.capabilities.has('setname')};
}
function command(client,key,value,remove=false){
 if(!client?.ready)throw Error('Conectate a esta red.');if(!client.capabilities.has('draft/metadata-2'))throw Error('Esta red no admite IRC METADATA.');
 if(key===undefined){client.request('METADATA * LIST','*consultas*');return {sent:true};}
 if(typeof key!=='string'||!/^[A-Za-z0-9][A-Za-z0-9_.:/-]{0,63}$/.test(key))throw Error('Clave de metadatos no válida.');
 if(typeof value!=='string'||/[\0\r\n]/.test(value))throw Error('Valor de metadatos no válido.');
 const line='METADATA * SET '+key+(remove?'':' :'+value);if(Buffer.byteLength(line)>510)throw Error('El valor de metadatos supera el tamaño permitido por IRC.');
 client.request(line,'*consultas*');return {sent:true};
}
function publicFields(input={}){if(!input||typeof input!=='object'||Array.isArray(input))throw Error('Metadatos no válidos.');const result={};const entries=Object.entries(input);if(entries.length>64)throw Error('Se admiten hasta 64 metadatos por red.');for(const [key,value]of entries){if(!/^[A-Za-z0-9][A-Za-z0-9_.:/-]{0,63}$/.test(key)||typeof value!=='string'||/[\x00-\x1f]/.test(value)||Buffer.byteLength(value)>460||Buffer.byteLength('METADATA * SET '+key+' :'+value)>510)throw Error('Clave o valor de metadatos no válido; usá un solo párrafo de hasta 460 bytes.');result[key]=value;}return result;}
function updateEntries(runtime,id,entries){entries=publicFields(entries);const config=structuredClone(runtime.getConfig()),p=config.profiles.find(p=>p.id===id);if(!p)throw Error('Seleccioná una red guardada.');const values=publicFields({...p.publicMetadata,...entries});p.publicMetadata=values;runtime.saveConfig(config);const session=runtime.sessions.sessions.get(id);if(session)session.profile.publicMetadata=values;const client=runtime.sessions.get(id);if(client){client.profile.publicMetadata=values;if(client.ready&&client.capabilities.has('draft/metadata-2')){for(const [key,value]of Object.entries(entries))command(client,key,value,!value);return{sent:true};}}return{pending:true};}
function updatePublic(runtime,id,data){return updateEntries(runtime,id,{status:data.status??'',bio:data.bio??''});}
module.exports={decode,encode,snapshot,update,command,publicFields,updatePublic,updateEntries};
