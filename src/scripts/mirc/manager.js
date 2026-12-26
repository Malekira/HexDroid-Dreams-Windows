'use strict';
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
const {Worker}=require('node:worker_threads');
const {compile}=require('./language');
const {decode}=require('./importer');
class MircManager {
 constructor(directory,{host=async()=>{},snapshot=()=>({}),session=()=>null,connections=()=>[],ui=()=>{},error=()=>{},available=()=>true,changed=()=>{}}={}){
  this.file=path.join(directory,'mirc-addons.json');this.host=host;this.snapshot=snapshot;this.session=session;this.changed=changed;this.connections=connections;this.ui=ui;this.queries=new Map();this.cids=new Map();this.error=error;this.available=available;this.timers=new Map();this.ignores=new Map();this.timerSequence=0;this.initialized=new Set();this.nextCid=0;
  this.catalog=new Map();this.loadError=null;this.scripts=[];this.pending=new Map();this.count=0;this.serial=Promise.resolve();this.scheduler=new (require("../../services/fair-serial").FairSerial)();this.closed=false;this.epoch=0;this.activeCalls=0;this.worker=null;
  try{if(fs.existsSync(this.file)){
   const data=JSON.parse(fs.readFileSync(this.file,'utf8'));if(!Array.isArray(data)||data.length>50)throw Error('Registro de addons mIRC no válido.');
   for(const s of data){if(typeof s.id!=='string'||typeof s.name!=='string'||typeof s.source!=='string'||typeof s.enabled!=='boolean')throw Error('Addon guardado no válido.');compile(s.source);this.scripts.push(s);}
  }}catch(e){this.scripts=[];this.loadError='No se pudo cargar el registro mIRC: '+e.message;}
 }
 aliases(source){if(!this.catalog.has(source))this.catalog.set(source,compile(source));return [...this.catalog.get(source).values()].filter(a=>!a.local&&!a.name.includes('.')).map(a=>a.name);}
 list(){return this.scripts.map(s=>({id:s.id,name:s.name,enabled:s.enabled,aliases:this.aliases(s.source),events:this.catalog.get(s.source).handlers.map(h=>h.event)}));}
 read(id){const s=this.scripts.find(s=>s.id===id);if(!s)throw Error('Addon no encontrado.');return {id:s.id,name:s.name,source:s.source,revision:crypto.createHash('sha256').update(s.name+'\0'+s.source).digest('hex')};}
 help(id){const s=this.read(id),tree=compile(s.source);return {name:s.name,commands:[...tree.values()].filter(a=>!a.local&&!a.name.includes('.')).map(a=>({name:a.name,usage:'/'+a.name,description:'Alias del addon compatible.'})),details:[...new Set(tree.handlers.map(h=>h.event))].map(e=>'Evento: '+e).concat([...tree.dialogs.keys()].map(d=>'Panel: '+d))};}
 update(id,{name,source,revision}){this.epoch++;return this.transaction(async()=>{
  const old=this.read(id);if(old.revision!==revision)throw Error('El addon cambió desde que lo abriste. Volvé a cargarlo para no sobrescribir otros cambios.');
  if(typeof name!=='string'||!name.trim()||name.length>100||! /\.(mrc|xcr)$/i.test(name))throw Error('Usá un nombre .mrc o .xcr.');
  const tree=compile(source),names=[...tree.values()].filter(a=>!a.local).map(a=>a.name);
  for(const s of this.scripts.filter(s=>s.id!==id))for(const n of this.aliases(s.source))if(names.includes(n))throw Error('Alias ya instalado: '+n);
  const s=this.scripts.find(s=>s.id===id);s.name=name.trim();s.source=source;try{this.save();}catch(e){s.name=old.name;s.source=old.source;throw e;}
  this.clearTimers(id);this.clearIgnores(id);this.initialized.delete(id);this.ui({removeScript:id});await this.sync();return this.read(id);
 });}
 completions(){return this.list().filter(s=>s.enabled).flatMap(s=>s.aliases.filter(name=>!name.includes('.')).map(name=>({name,usage:'/'+name,description:'Alias mIRC · '+s.name,script:s.name,owner:s.id,scriptName:s.name})));}
 save(){this.rawNeedsState=undefined;if(this.loadError)throw Error(this.loadError);fs.mkdirSync(path.dirname(this.file),{recursive:true});fs.writeFileSync(this.file+'.tmp',JSON.stringify(this.scripts,null,2),{mode:0o600});fs.renameSync(this.file+'.tmp',this.file);this.catalog.clear();this.changed();}
 transaction(fn,priority=false,barrier=true){const task=this.scheduler.add(()=>{if(this.closed)throw Error('Motor mSL cerrado.');if(this.loadError)throw Error(this.loadError);return fn();},priority,barrier);this.serial=this.scheduler.idle();return task;}
 install(name,buffer,fields={}){return this.transaction(async()=>{
  if(typeof name!=='string'||!name||name.length>100||this.scripts.length>=50)throw Error('Nombre o límite de addons no válido.');
  const {source}=decode(buffer),aliases=[...compile(source).values()].filter(a=>!a.local).map(a=>a.name);
  const existing=new Set(this.list().flatMap(s=>s.aliases));for(const a of aliases)if(existing.has(a))throw Error('Alias mIRC ya instalado: '+a);
  const script={id:crypto.randomUUID(),name,source,enabled:true};this.scripts.push(script);
  try{this.save();}catch(e){this.scripts.pop();throw e;}try{await this.sync();if(compile(source).handlers.some(h=>['LOAD','START'].includes(h.event))||compile(source).init.length){await this.start();await this.initialize(script.id,fields);const result=await this.request({type:'event',script:script.id,name:'LOAD',fields:this.context({...fields,buffer:'*'}),args:[]});await this.deliver(script.id,result,{...fields,buffer:'*'},()=>!this.closed);}return {id:script.id,aliases};}catch(e){script.enabled=false;this.clearTimers(script.id);this.clearIgnores(script.id);this.initialized.delete(script.id);this.save();await this.sync();throw Error('Addon importado desactivado: '+e.message);}
 });}
 configure(id,enabled){this.epoch++;return this.transaction(async()=>{const s=this.scripts.find(s=>s.id===id);if(!s)throw Error('Addon no encontrado.');const old=s.enabled;s.enabled=enabled===true;try{this.save();}catch(e){s.enabled=old;throw e;}this.clearTimers(id);this.clearIgnores(id);this.initialized.delete(id);await this.sync();if(!s.enabled)this.ui({removeScript:id});return {ok:true};});}
 remove(id){this.epoch++;return this.transaction(async()=>{const old=this.scripts;this.scripts=this.scripts.filter(s=>s.id!==id);try{this.save();}catch(e){this.scripts=old;throw e;}this.clearTimers(id);this.clearIgnores(id);this.initialized.delete(id);await this.sync();this.ui({removeScript:id});return {ok:true};});}
 stop(){this.clearIgnores();this.clearTimers();this.initialized.clear();this.ui({reset:true});const worker=this.worker;this.worker=null;if(worker)worker.terminate();for(const p of this.pending.values()){clearTimeout(p.timer);p.reject(Error('El motor mSL se detuvo.'));}this.pending.clear();}
 request(message){return new Promise((resolve,reject)=>{
  const id=++this.count,timer=setTimeout(()=>{this.pending.delete(id);reject(Error('Se detuvo el addon por exceder el tiempo mSL.'));this.stop();},1000);
  this.pending.set(id,{resolve,reject,timer});this.worker.postMessage({...message,id});
 });}
 async sync(){if(this.worker)await this.request({type:'update',scripts:this.scripts.filter(s=>s.enabled).map(s=>({...s,ini:this.readIni(s.id),files:this.readFiles(s.id)}))});}
 async start(){
  if(this.worker)return;
  const worker=this.worker=new Worker(path.join(__dirname,'worker.js'),{resourceLimits:{maxOldGenerationSizeMb:64,stackSizeMb:2}});
  worker.on('message',message=>{if(this.worker!==worker)return;const p=this.pending.get(message.id);if(!p)return;this.pending.delete(message.id);clearTimeout(p.timer);message.error?p.reject(Error(message.error)):p.resolve(message.result);});
  worker.on('error',()=>{if(this.worker===worker)this.stop();});
  worker.on('exit',()=>{if(this.worker===worker)this.stop();});
  await this.request({type:'install',scripts:this.scripts.filter(s=>s.enabled).map(s=>({...s,ini:this.readIni(s.id),files:this.readFiles(s.id)}))});
 }
 alias(name,fields,args=[]){
  if(this.loadError||!this.completions().some(a=>a.name.toLowerCase()===name.toLowerCase()))return Promise.resolve({handled:false});

  this.activeCalls++;const session=this.session(fields);
  return this.transaction(async()=>{const epoch=this.epoch;if(this.session(fields)!==session)throw Error('Se canceló el comando mSL porque cambió la sesión.');
  const command=this.completions().find(a=>a.name.toLowerCase()===name.toLowerCase());if(!command)return {handled:false};
  if(!Array.isArray(args)||args.length>1000||args.some(a=>typeof a!=='string')||JSON.stringify(args).length>16384)throw Error('Argumentos mSL demasiado grandes.');
  const snapshot=this.context(fields);this.checkSnapshot(snapshot);
  await this.start();await this.initialize(command.owner,fields);const result=await this.request({type:'alias',script:command.owner,name,fields:snapshot,args});
  // The host validates the entire action batch before delivering anything.
  if(result.handled)await this.deliver(command.owner,result,fields,()=>!this.closed&&this.epoch===epoch&&this.session(fields)===session);return result;
 },true,false).finally(()=>{this.activeCalls--;});}
 event(name,fields,args=[]){
  const owners=this.list().filter(s=>s.enabled&&(s.events.includes(name)||name==='CONNECT'&&s.events.includes('START')));
  if(!owners.length||this.loadError||this.closed)return Promise.resolve({handled:false});

  this.activeCalls++;const session=this.session(fields);
  return this.transaction(async()=>{
   if(this.session(fields)!==session)return {handled:false};
   const needsState=this.rawNeedsState??=this.scripts.some(s=>s.enabled&&/\$(?:(?:chan|nick|address|ial|comchan|scon|scid)\s*\(|(?:site|eval)\b)|\$\+|\$\(|\bignore\b/i.test(s.source));
   const epoch=this.epoch,snapshot=this.context(fields,!needsState);
   this.checkSnapshot(snapshot);
   await this.start();let handled=false,halted=false;
   for(const owner of owners){
    if(!this.scripts.some(s=>s.id===owner.id&&s.enabled)||epoch!==this.epoch)break;
    await this.initialize(owner.id,fields);const result=await this.request({type:'event',script:owner.id,name,fields:snapshot,args});
    if(result.handled){handled=true;halted ||= !!result.halted;await this.deliver(owner.id,result,fields,()=>!this.closed&&epoch===this.epoch&&this.session(fields)===session);}
   }
   return {handled,halted};
  },name==='INPUT',['CONNECT','DISCONNECT','LOAD','START'].includes(name)).finally(()=>{this.activeCalls--;});
 }
 async initialize(id,fields){
  if(this.initialized.has(id)||!this.available(fields))return;
  this.initialized.add(id);
  const script=this.scripts.find(s=>s.id===id);const compiled=compile(script.source);if(!compiled.init.length&&!compiled.handlers.some(h=>h.event==='START'))return;
  try{const initial=await this.request({type:'initialize',script:id,fields:this.context(fields)});if(compiled.init.length)await this.deliver(id,initial,fields,()=>!this.closed);
   const started=await this.request({type:'event',script:id,name:'START',fields:this.context(fields),args:[]});if(started.handled)await this.deliver(id,started,fields,()=>!this.closed);
  }catch(e){this.initialized.delete(id);throw e;}
 }
 clearTimers(owner,network){for(const [key,timer]of this.timers)if((!owner||timer.owner===owner)&&(!network||timer.fields.network===network)){clearTimeout(timer.handle);this.timers.delete(key);}}
 disconnect(network){this.clearTimers(null,network);this.clearIgnores(null,network);}
 clearIgnores(owner,network){for(const [key,row]of this.ignores)if((!owner||row.owner===owner)&&(!network||row.network===network))this.ignores.delete(key);}
 ignored(fields){
  if(!this.ignores.size)return false;
  const f=this.context(fields),u=(f.addresses||[]).find(u=>u.nick.toLowerCase()===String(f.nick).toLowerCase()),address=f.nick+'!'+(f.ident||u?.ident||'')+'@'+(f.host||u?.host||''),scope=f.notice?'n':/^[#&+!]/.test(f.buffer||'')?'c':'p';
  for(const [key,row]of this.ignores){if(row.until&&row.until<=Date.now()){this.ignores.delete(key);continue;}if(row.network===f.network&&row.scopes.includes(scope)&&require('./extended').glob(row.mask,row.mask.includes('!')||row.mask.includes('@')?address:String(f.nick)))return true;}return false;
 }
 schedule(owner,timer){
  const name=timer.name||String(++this.timerSequence),key=owner+'\0'+name.toLowerCase();
  if(timer.off){if(timer.name){const old=this.timers.get(key);if(old){clearTimeout(old.handle);this.timers.delete(key);}}else this.clearTimers(owner);return;}
  if(this.timers.size>=100&&!this.timers.has(key))throw Error('Límite de temporizadores del motor.');
  const old=this.timers.get(key);if(old)clearTimeout(old.handle);
  const record={...timer,owner,name,remaining:timer.repeats,session:this.session(timer.fields)};this.timers.set(key,record);
  const tick=()=>{record.handle=setTimeout(()=>{this.transaction(async()=>{
   if(this.timers.get(key)!==record)return;
   if(!this.scripts.some(s=>s.id===owner&&s.enabled)||!this.available(record.fields)||this.session(record.fields)!==record.session){this.timers.delete(key);return;}
   await this.start();const result=await this.request({type:'line',script:owner,source:record.code,fields:this.context(record.fields)});
   await this.deliver(owner,result,record.fields,()=>!this.closed&&this.session(record.fields)===record.session);
   if(this.timers.get(key)!==record)return;
   if(record.remaining>0&&--record.remaining===0)this.timers.delete(key);else tick();
  },false,false).catch(error=>{this.timers.delete(key);this.error('Temporizador '+name+': '+error.message);});},record.delay);record.handle.unref?.();};tick();
 }
 readFiles(id){const file=this.dataFile(id).replace(/ini\.json$/,'files.json');if(!fs.existsSync(file))return {};if(fs.statSync(file).size>1048576)throw Error('Archivos del addon demasiado grandes.');return JSON.parse(fs.readFileSync(file,'utf8'));}
 menus(fields={}){return this.transaction(async()=>{
  const rows=[];if(!this.scripts.some(s=>s.enabled))return rows;await this.start();for(const s of this.scripts.filter(s=>s.enabled)){await this.initialize(s.id,fields);const menu=await this.request({type:'menu-labels',script:s.id,fields:this.context(fields)});rows.push(...menu.map(m=>({...m,script:s.id,scriptName:s.name})));}return rows;
 });}

 menu(id,key,fields){return this.transaction(async()=>{
  if(!this.scripts.some(s=>s.id===id&&s.enabled))throw Error('Addon desactivado.');await this.start();await this.initialize(id,fields);
  const result=await this.request({type:'menu',script:id,key,fields:this.context(fields)});await this.deliver(id,result,fields,()=>!this.closed);return {ok:true};
 });}
 cid(network){if(!this.cids.has(network))this.cids.set(network,++this.nextCid);return this.cids.get(network);}
 checkSnapshot(snapshot){
  const rows=[snapshot,...(snapshot.connections||[])];
  let size;
  if(rows.every(row=>Number.isFinite(row.__stateBytes)&&row.__stateBytes>=0)){
   const meta=rows.map(({rooms,addresses,connections,__stateBytes,...fields})=>fields);
   size=JSON.stringify(meta).length+rows.reduce((sum,row)=>sum+row.__stateBytes,0);
  }else size=JSON.stringify(snapshot).length;
  if(size>2*1024*1024)throw Error('Estado IRC demasiado grande para el addon.');
 }
 context(fields,minimal=false){
  const all=this.connections().map(c=>this.oneContext(c,minimal));
  const current=this.oneContext(fields,minimal);if(!all.some(c=>c.network===current.network))all.push(current);
  return {...current,connections:all};
 }
 oneContext(fields,minimal=false){return {...this.snapshot(fields,{minimal}),cid:this.cid(fields.network),queries:[...(this.queries.get(fields.network)||[])],now:Date.now()};}
 query(network,nick,open=true){if(!this.queries.has(network))this.queries.set(network,new Set());const names=this.queries.get(network),key=String(nick).toLowerCase();if(open)names.add(key);else names.delete(key);}
 dataFile(id){if(!/^[a-z\d-]{1,80}$/i.test(id))throw Error('Identificador de addon no válido.');return path.join(path.dirname(this.file),'mirc-data',id,'ini.json');}
 readIni(id){const file=this.dataFile(id);if(!fs.existsSync(file))return {};if(fs.statSync(file).size>1048576)throw Error('INI del addon demasiado grande.');return JSON.parse(fs.readFileSync(file,'utf8'));}
 async deliver(id,result,fields,valid){
  if(!valid())throw Error('Addon mSL cancelado.');
  if(result.ini){const file=this.dataFile(id);fs.mkdirSync(path.dirname(file),{recursive:true});fs.writeFileSync(file+'.tmp',JSON.stringify(result.ini),{mode:0o600});fs.renameSync(file+'.tmp',file);}
  if(result.files){const file=this.dataFile(id).replace(/ini\.json$/,'files.json'),data=JSON.stringify(result.files);if(Buffer.byteLength(data)>1048576)throw Error('Archivos del addon demasiado grandes.');fs.mkdirSync(path.dirname(file),{recursive:true});fs.writeFileSync(file+'.tmp',data,{mode:0o600});fs.renameSync(file+'.tmp',file);}
  try{await this.host(result.actions,fields,valid);for(const row of result.ignores||[]){const key=id+'\0'+row.network+'\0'+row.mask.toLowerCase();if(row.remove)this.ignores.delete(key);else{if(this.ignores.size>=1000)throw Error('Demasiados ignores del addon.');this.ignores.set(key,{...row,owner:id,until:row.seconds?Date.now()+row.seconds*1000:0});}}for(const timer of result.timers||[])this.schedule(id,timer);
   for(const module of result.modules||[]){const name=path.win32.basename(module.path.replace(/\//g,'\\')).toLowerCase(),target=this.scripts.find(s=>s.name.toLowerCase()===name);if(!target)throw Error('Dependencia no importada: '+module.path);target.enabled=module.verb!=='unload';if(!target.enabled){this.clearTimers(target.id);this.clearIgnores(target.id);this.initialized.delete(target.id);this.ui({removeScript:target.id});}this.save();await this.sync();}
  }finally{if(valid()){
   if((result.dialogs||[]).length||(result.closed||[]).length)this.ui({script:id,network:fields.network,dialogs:result.dialogs||[],closed:result.closed||[]});
   const script=this.scripts.find(s=>s.id===id&&s.enabled);if(script&&/^\s*;\s*@hexdreams-network-button\s/mi.test(script.source)){const rows=await this.request({type:'menu-labels',script:id,fields:this.context(fields)});if(valid())this.ui({script:id,toolbar:rows.filter(m=>m.scopes.includes('networkbar'))});}
  }}
 }
 dialog(id,name,interaction,control,values,fields){return this.transaction(async()=>{
  if(!this.scripts.some(s=>s.id===id&&s.enabled))throw Error('Addon desactivado.');
  if(JSON.stringify(values||{}).length>65536)throw Error('Formulario demasiado grande.');
  const session=this.session(fields),epoch=this.epoch;await this.start();await this.initialize(id,fields);
  const result=await this.request({type:'dialog',script:id,name,interaction,control,values,fields:this.context(fields)});
  await this.deliver(id,result,fields,()=>!this.closed&&epoch===this.epoch&&this.session(fields)===session);return {ok:true};
 });}
 privateMessage(fields){
  const owners=this.list().filter(s=>s.enabled&&s.events.some(e=>['OPEN','TEXT','ACTION'].includes(e)));
  if(!owners.length)return Promise.resolve({halted:false});
  const session=this.session(fields),epoch=this.epoch;
  return this.transaction(async()=>{
   if(this.session(fields)!==session)return {halted:true};
   await this.start();const snapshot=this.context(fields),args=String(fields.text||'').split(/\s+/),open=(this.queries.get(fields.network)||new Set()).has(String(fields.nick).toLowerCase());
   for(const owner of owners){
    await this.initialize(owner.id,fields);for(const name of open?[fields.action?'ACTION':'TEXT']:['OPEN',fields.action?'ACTION':'TEXT']){
     const result=await this.request({type:'event',script:owner.id,name,fields:snapshot,args});
     if(result.handled)await this.deliver(owner.id,result,{...fields,suppressPrivateEcho:!!result.halted},()=>!this.closed&&epoch===this.epoch&&this.session(fields)===session);
     if(result.halted)return {halted:true};
    }
   }
   this.query(fields.network,fields.nick);return {halted:false};
  });
 }
 close(){this.closed=true;this.epoch++;this.stop();}
}
module.exports={MircManager};
