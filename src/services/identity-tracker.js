'use strict';
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto'),readline=require('node:readline');
const {fold}=require('../irc');
const plain=s=>require('../formatting').plain(String(s||''));
const norm=s=>plain(s).toLocaleLowerCase();
class IdentityTracker{
 constructor(directory,{error=()=>{},changed=()=>{},match=()=>{},now=()=>Date.now()}={}){
  this.directory=path.join(directory,'identity-tracker');this.configFile=path.join(this.directory,'config.json');this.journal=path.join(this.directory,'observations.jsonl');this.config={watches:[],reportsDirectory:path.join(directory,'Informes')};this.error=error;this.changed=changed;this.match=match;this.now=now;this.live=new Map();this.queues=new Map();this.lastSearch=new Map();this.pending=[];this.inFlight=new Map();this.serverLastQuery=new Map();this.roundRobin=0;this.lastEnrichment=new Map();this.lastLocalScan=new Map();
  try{const cfg=JSON.parse(fs.readFileSync(this.configFile,'utf8'));if(!Array.isArray(cfg.watches)||cfg.watches.length>100||cfg.watches.some(w=>!w||!/^[a-f0-9-]{36}$/i.test(w.id)||typeof w.network!=='string'||!['nick','host','ident','realName'].includes(w.type)||typeof w.value!=='string'||!w.value||w.value.length>200)||typeof cfg.reportsDirectory!=='string'||!path.isAbsolute(cfg.reportsDirectory))throw Error('Configuración de seguimiento no válida.');this.config={...cfg,watches:cfg.watches.map(w=>w.type==='realName'?{...w,paused:true}:w)};}catch(e){if(e.code!=='ENOENT'){this.storageError=e.message;queueMicrotask(()=>this.error('No se pudo cargar el seguimiento: '+e.message));}}
 }
 save(){if(this.storageError)throw Error('Revisá el archivo de configuración de seguimiento: '+this.storageError);fs.mkdirSync(this.directory,{recursive:true});const temp=this.configFile+'.tmp';fs.writeFileSync(temp,JSON.stringify(this.config,null,2),{mode:0o600});fs.renameSync(temp,this.configFile);}
 list(){return{watches:this.config.watches.map(w=>({...w,observed:[...this.live.values()].filter(s=>s.network===w.network&&s.watches.includes(w.id)).map(s=>({nick:s.nick,host:s.host,session:s.id})),state:w.paused?'Pausado: criterio anterior de nombre real': [...this.live.values()].some(s=>s.watches.includes(w.id))?'Última observación en esta conexión':'Esperando coincidencias visibles'})),directory:this.config.reportsDirectory,error:this.storageError||''};}
 add({network,type,value},profiles){if(!profiles.some(p=>p.id===network)||!['nick','host','ident'].includes(type))throw Error('Red o tipo de seguimiento no válido.');value=String(value||'').trim();if(!value||value.length>200||/[\x00-\x1f\x7f]/.test(value)||type==='nick'&&(/^[#&+!~@%]|[\s,:*!?]/.test(value)||value.length>40))throw Error('Escribí un nick exacto, una parte de host o un ident válido.');if(this.config.watches.length>=100)throw Error('Se admiten hasta 100 seguimientos.');if(this.config.watches.some(w=>w.network===network&&w.type===type&&norm(w.value)===norm(value)))throw Error('Ese seguimiento ya existe.');const w={id:crypto.randomUUID(),network,type,value,created:new Date(this.now()).toISOString()};this.config.watches.push(w);try{this.save();}catch(e){this.config.watches.pop();throw e;}this.search(network);return w;}
 remove(id){const previous=this.config.watches,network=previous.find(w=>w.id===id)?.network;this.config.watches=previous.filter(w=>w.id!==id);try{this.save();}catch(e){this.config.watches=previous;throw e;}for(const [key,s]of this.live){s.watches=s.watches.filter(v=>v!==id);if(!s.watches.length)this.live.delete(key);}if(network){this.queues.delete(network);this.lastSearch.delete(network);}this.changed();}
 setFolder(directory){if(!path.isAbsolute(directory))throw Error('Elegí una carpeta absoluta.');const before=this.config.reportsDirectory;this.config.reportsDirectory=directory;try{this.save();}catch(e){this.config.reportsDirectory=before;throw e;}}
 matches(w,o){return w.type==='nick'?fold(w.value)===fold(o.nick):w.type==='host'?!!o.host&&norm(o.host).includes(norm(w.value)):w.type==='ident'?!!o.ident&&norm(o.ident).includes(norm(w.value)):!!o.realName&&norm(o.realName).includes(norm(w.value));}
 activeWatches(network){return this.config.watches.filter(w=>w.network===network&&!w.paused&&w.type!=='realName');}
 key(network,nick){return network+'\0'+fold(nick);}
 append(s,o,evidence){this.pending.push(JSON.stringify({time:new Date(this.now()).toISOString(),session:s.id,network:s.network,server:s.server||'',watches:[...s.watches],nick:s.nick,ident:s.ident||'',host:s.host||'',realName:s.realName||'',account:s.account||'',channels:[...s.channels],source:o.source,evidence,kind:o.kind,old:o.old||'',reason:o.reason||''})+'\n');if(!this.flushTimer){this.flushTimer=setTimeout(()=>this.flush(),200);this.flushTimer.unref();}this.changed();}
 flush(){clearTimeout(this.flushTimer);this.flushTimer=null;if(!this.pending.length)return;try{fs.mkdirSync(this.directory,{recursive:true});fs.appendFileSync(this.journal,this.pending.join(''),{mode:0o600});this.pending=[];this.writeFailed=false;}catch(e){if(!this.writeFailed)this.error('Captura de seguimiento en pausa porque no se pudo guardar: '+e.message);this.writeFailed=true;this.hadWriteFailure=true;}}
 observe(network,o){if(o&&['query-end','missing'].includes(o.kind)&&fold(this.inFlight.get(network)?.nick||'')===fold(o.nick)){this.inFlight.delete(network);}if(o?.kind==='query-end')return;if(this.writeFailed)return;if(!o?.nick||!this.activeWatches(network).length)return;if(o.kind==='part'&&o.own){for(const [key,s]of this.live)if(s.network===network&&s.channels.delete(o.channel)&&!s.channels.size){this.append(s,{...o,kind:'visibility'},'DreamsIRC salió de la última sala compartida; se perdió visibilidad, sin confirmar salida del usuario');this.live.delete(key);}return;}const key=this.key(network,o.nick);let s=this.live.get(key);let previousWatches=new Set(s?.watches||[]);
  if(['quit','missing','part'].includes(o.kind)){if(!s)return;if(o.kind==='part'){s.channels.delete(o.channel);if(s.channels.size)return;}this.append(s,o,o.kind==='quit'?'Desconexión observada':o.kind==='missing'?'El servidor indica que el nick no está conectado':'Se perdió visibilidad; no prueba desconexión');this.live.delete(key);return;}
  let evidence='Coincidencia de criterio; no identifica a una persona';
  if(s&&o.host&&s.host&&norm(o.host)!==norm(s.host)&&!['host','nick'].includes(o.kind)){
   this.append(s,{...o,kind:'visibility',source:o.source},'Host diferente sin CHGHOST: termina el intervalo anterior; continuidad no confirmada');this.live.delete(key);s=null;previousWatches=new Set();evidence='Nuevo intervalo por host distinto; posible coincidencia, sin vínculo confirmado';
  }
  const nick=o.kind==='nick'?o.next:o.nick;if(!nick)return;
  const candidate={...s,...o,nick};const found=this.activeWatches(network).filter(w=>(this.matches(w,candidate)||o.kind==='nick'&&w.type==='nick'&&fold(w.value)===fold(o.nick))).map(w=>w.id);
  if(!s&&!found.length)return;
  if(!s){if(this.live.size>=5000){if(!this.capacityWarned){this.error('Seguimiento: límite de 5000 intervalos visibles alcanzado; los informes indicarán solo lo registrado.');this.capacityWarned=true;}return;}s={id:crypto.randomUUID(),network,nick:o.nick,watches:found,channels:new Set()};this.live.set(key,s);}
  if(o.server)s.server=o.server;const before=JSON.stringify([s.nick,s.ident,s.host,s.realName,s.account,[...s.channels],s.watches]);s.watches=[...new Set([...s.watches,...found])];
  if(o.kind==='nick'){this.live.delete(key);o={...o,old:o.nick};s.nick=o.next;this.live.set(this.key(network,s.nick),s);evidence='NICK observado: continuidad confirmada de la conexión, no identidad personal';}
  else s.nick=o.nick;
  for(const field of ['ident','host','realName','account'])if(o[field]!==undefined)s[field]=field==='realName'?plain(o[field]):o[field];
  if(o.channel&&/^[#&+!]/.test(o.channel))s.channels.add(o.channel);if(Array.isArray(o.channels))for(const channel of o.channels)if(/^[#&+!]/.test(channel))s.channels.add(channel);
  if(o.kind==='host')evidence='CHGHOST observado: cambio de host/vhost en la misma conexión';
  const after=JSON.stringify([s.nick,s.ident,s.host,s.realName,s.account,[...s.channels],s.watches]);if(before!==after||o.kind==='nick'||o.kind==='host')this.append(s,o,evidence);
  const added=s.watches.filter(id=>!previousWatches.has(id));if(added.length||before!==after&&['nick','host'].includes(o.kind))this.match({network,nick:s.nick,old:o.old||'',host:s.host||'',ident:s.ident||'',source:o.source,evidence,watches:this.activeWatches(network).filter(w=>(added.length?added:s.watches).includes(w.id)).map(w=>({id:w.id,type:w.type,value:w.value}))});
 }
 disconnect(network){for(const [key,s]of this.live)if(s.network===network){this.append(s,{kind:'visibility',source:'Desconexión local'},'Fin de visibilidad por desconexión de DreamsIRC; no prueba salida del usuario');this.live.delete(key);}this.queues.delete(network);this.lastSearch.delete(network);this.inFlight.delete(network);}
 search(network){
  this.flush();if(this.writeFailed)throw Error('No se pudo reanudar el guardado de observaciones.');
  const watches=this.activeWatches(network);
  const nicks=watches.filter(w=>w.type==='nick').flatMap(w=>[w.value,...[...this.live.values()].filter(s=>s.network===network&&s.watches.includes(w.id)).map(s=>s.nick)]);
  this.queues.set(network,[...new Map(nicks.map(nick=>[fold(nick),nick])).values()].map(nick=>'WHOIS '+nick+' '+nick));this.lastSearch.set(network,this.now());this.lastLocalScan.delete(network);
 }
 tick(sessions){
  const entries=[...sessions];if(!entries.length)return;
  const start=this.roundRobin++%entries.length;
  for(let i=0;i<entries.length;i++){
   const [id,s]=entries[(start+i)%entries.length],c=s.client;
   if(s.stopped||!c?.ready||c.startupPending)continue;
   const watches=this.activeWatches(id);if(!watches.length)continue;
   if(!this.lastSearch.has(id)||this.now()-this.lastSearch.get(id)>=300000&&!(this.queues.get(id)||[]).length)this.search(id);
   const q=this.queues.get(id)||[];
   // Reuse only observations already received. Never enumerate the network with WHO *.
   const scan=!this.lastLocalScan.has(id)||this.now()-this.lastLocalScan.get(id)>=60000;
   const snapshot=scan?(c.identityCache?.snapshot()||[]):[];if(scan)this.lastLocalScan.set(id,this.now());
   for(const row of snapshot){
    this.observe(id,{...row,server:c.profile?.host||''});
    const missingIdent=watches.some(w=>w.type==='ident')&&row.ident===undefined;
    const knownHost=watches.some(w=>w.type==='host'&&this.matches(w,row))&&row.ident===undefined;
    if((missingIdent||knownHost)&&row.channel&&(!this.lastEnrichment.has(this.key(id,row.nick))||this.now()-this.lastEnrichment.get(this.key(id,row.nick))>=600000)){
     const command='WHOIS '+row.nick+' '+row.nick;
     if(!q.includes(command)&&fold(this.inFlight.get(id)?.nick||'')!==fold(row.nick)&&q.length<100)q.push(command);
    }
   }
   if(!q.length)continue;
   const current=this.inFlight.get(id);
   if(current&&this.now()-current.time<30000)continue;
   this.inFlight.delete(id);
   if(c.pendingWhois&&[...c.pendingWhois.values()].some(v=>v.target!=='*rastreo*'&&this.now()-v.time<30000)||c.pendingWho&&c.pendingWho.target!=='*rastreo*'&&this.now()-c.pendingWho.time<30000)continue;
   const server=String(c.profile?.host||id).toLowerCase().replace(/\.$/,'');
   if([...this.inFlight.values()].some(p=>p.server===server&&this.now()-p.time<30000))continue;
   if(this.serverLastQuery.has(server)&&this.now()-this.serverLastQuery.get(server)<15000)continue;
   const command=q.shift(),nick=command.split(' ').at(-1);
   try{c.request(command,'*rastreo*');this.serverLastQuery.set(server,this.now());this.inFlight.set(id,{nick,time:this.now(),server});this.lastEnrichment.set(this.key(id,nick),this.now());if(this.lastEnrichment.size>10000)this.lastEnrichment.delete(this.lastEnrichment.keys().next().value);}
   catch(e){this.error('No se pudo consultar el seguimiento: '+e.message);}
  }
 }
 async report(id,profiles){const watch=this.config.watches.find(w=>w.id===id);if(!watch)throw Error('Seguimiento no encontrado.');this.flush();if(this.pending.length)throw Error('No se puede generar el informe mientras falla el guardado de observaciones.');const lines=[],sessions=new Map();let total=0,unreadable=0,reportBytes=0;
  const eligible=new Set();
  if(fs.existsSync(this.journal)){const input=fs.createReadStream(this.journal,{encoding:'utf8'}),reader=readline.createInterface({input,crlfDelay:Infinity});try{for await(const line of reader){let row;try{row=JSON.parse(line);}catch{continue;}if(row?.network===watch.network&&typeof row.session==='string'&&(Array.isArray(row.watches)&&row.watches.includes(id)||this.matches(watch,row)||watch.type==='nick'&&row.old&&fold(row.old)===fold(watch.value)))eligible.add(row.session);}}finally{reader.close();input.destroy();}}
  if(fs.existsSync(this.journal)){const input=fs.createReadStream(this.journal,{encoding:'utf8'});const reader=readline.createInterface({input,crlfDelay:Infinity});try{for await(const line of reader){if(!line)continue;let row;try{row=JSON.parse(line);}catch{unreadable++;continue;}if(!row||typeof row.session!=='string'||!Array.isArray(row.watches)||!Array.isArray(row.channels)){unreadable++;continue;}if(row.network!==watch.network||!eligible.has(row.session))continue;total++;if(lines.length>=100000||reportBytes+Buffer.byteLength(line)>52428800)continue;reportBytes+=Buffer.byteLength(line);lines.push(row);const group=sessions.get(row.session)||{nicks:new Set(),hosts:new Set(),realNames:new Set(),first:row.time,last:row.time};group.nicks.add(row.nick);if(row.old)group.nicks.add(row.old);if(row.host)group.hosts.add(row.host);if(row.realName)group.realNames.add(row.realName);group.last=row.time;sessions.set(row.session,group);}}finally{reader.close();input.destroy();}}
  const profile=profiles.find(p=>p.id===watch.network);const text=['Seguimiento DreamsIRC para Windows','Configuración actual de red: '+(profile?.name||watch.network)+' · '+(profile?.host||''),'Criterio: '+watch.type+' contiene/es '+watch.value,'Generado: '+new Date(this.now()).toISOString(),'','Un host/vhost, ident o nombre real puede ser compartido o reutilizado. Cada intervalo se mantiene separado. Solo NICK/CHGHOST observados confirman continuidad dentro de una conexión. WHO/WHOIS solo ven lo permitido por el servidor.','Sin resultados no significa que el usuario no exista o esté desconectado.','','Intervalos observados: '+sessions.size+' · Observaciones: '+total,''];for(const [sid,g]of sessions)text.push('Intervalo '+sid,'Desde '+g.first+' hasta '+g.last,'Nicks: '+[...g.nicks].join(', '),'Hosts/vhosts: '+[...g.hosts].join(', '),'Nombres reales: '+[...g.realNames].join(' | '),'');text.push('Detalle de evidencias');for(const r of lines)text.push(r.time+' | '+r.session+' | Servidor observado: '+(r.server||'No registrado')+' | '+r.source+' | '+r.nick+'!'+r.ident+'@'+r.host+' | Real name: '+r.realName+' | Cuenta: '+r.account+' | Salas: '+r.channels.join(', ')+' | '+r.evidence+(r.old?' | Antes: '+r.old:'')+(r.reason?' | '+r.reason:''));if(total>lines.length)text.push('Informe limitado a '+lines.length+' observaciones coincidentes (máximo 100000 o 50 MB); el resto permanece en el registro.');if(unreadable)text.push('Aviso: '+unreadable+' líneas del registro no se pudieron leer.');if(this.hadWriteFailure)text.push('Aviso: la captura se pausó por un fallo de escritura durante esta sesión; puede haber observaciones no registradas.');if(this.capacityWarned)text.push('Aviso: se alcanzó el límite de intervalos en memoria durante esta sesión.');
  await fs.promises.mkdir(this.config.reportsDirectory,{recursive:true});const file=path.join(this.config.reportsDirectory,'Seguimiento-'+watch.id+'-'+crypto.randomUUID()+'.txt');await fs.promises.writeFile(file,text.join('\r\n'),{encoding:'utf8',mode:0o600,flag:'wx'});return{file,observations:total,sessions:sessions.size};
 }
 close(){clearTimeout(this.flushTimer);for(const network of new Set([...this.live.values()].map(s=>s.network)))this.disconnect(network);this.flush();}
}
module.exports={IdentityTracker};
