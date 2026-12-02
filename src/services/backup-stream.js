'use strict';
const fs=require('node:fs'),path=require('node:path'),os=require('node:os'),crypto=require('node:crypto');
const {pipeline}=require('node:stream/promises'),{Readable}=require('node:stream'),{createGzip,createGunzip}=require('node:zlib'),{createInterface}=require('node:readline');
const {createBackup,readBackup,validateHistory}=require('./backups');
const tick=()=>new Promise(resolve=>setImmediate(resolve));
function safeLog(id){const parts=String(id).split('/');return parts.length===3&&/^red-.+--[a-f0-9]{16}$/.test(parts[0])&&['salas','privados','status','whois-who'].includes(parts[1])&&/^.+--[a-f0-9]{16}\.(txt|html)$/.test(parts[2])&&parts.every(p=>!/[\\\x00-\x1f<>:"|?*]/.test(p)&&p!=='.'&&p!=='..');}
async function exportFile(file,{config,secrets,password,sections,history,logs,progress=()=>{}}){
 const metadata=JSON.parse(await createBackup(config,secrets,password,undefined,sections));
 const temporary=file+'.'+crypto.randomUUID()+'.partial',hash=crypto.createHash('sha256');let rows=0,files=0;
 async function* records(){
  const record=value=>{const line=JSON.stringify(value)+'\n';hash.update(line);return line;};
  yield record({format:'hexdreams-stream-backup',version:2,backup:metadata,includesHistory:!!history});
  if(history)for(const row of history){yield record({type:'message',message:validateHistory([row],config)[0]});rows++;if(rows%500===0){progress({phase:'Exportando mensajes',current:rows});await tick();}}
  if(logs)for(const item of logs.files()){
   if(!safeLog(item.id))throw Error('Ruta de historial no válida.');
   yield record({type:'log-start',id:item.id});
   const input=fs.createReadStream(logs.resolve(item.id),{highWaterMark:65536});
   for await(const bytes of input)yield record({type:'log-data',data:bytes.toString('base64')});
   yield record({type:'log-end'});files++;progress({phase:'Exportando archivos de historial',current:files});
  }
  yield JSON.stringify({type:'end',rows,files,sha256:hash.digest('hex')})+'\n';
 }
 try{await pipeline(Readable.from(records()),createGzip(),fs.createWriteStream(temporary,{flags:'wx',mode:0o600}));await fs.promises.rename(temporary,file);return{rows,files};}
 catch(error){await fs.promises.rm(temporary,{force:true});throw error;}
}
async function prepareFile(file,password,progress=()=>{}){
 const stage=await fs.promises.mkdtemp(path.join(os.tmpdir(),'hexdreams-restore-'));
 const cleanup=()=>fs.rmSync(stage,{recursive:true,force:true});
 try{
  const fd=fs.openSync(file,'r'),magic=Buffer.alloc(2);try{fs.readSync(fd,magic,0,2,0);}finally{fs.closeSync(fd);}
  if(magic[0]!==31||magic[1]!==139){const result=await readBackup(await fs.promises.readFile(file,'utf8'),password);return{...result,historyCount:result.history?.length||0,logs:[],cleanup};}
  const input=fs.createReadStream(file),gunzip=createGunzip();input.on('error',e=>gunzip.destroy(e));input.pipe(gunzip);
  const lines=createInterface({input:gunzip,crlfDelay:Infinity}),hash=crypto.createHash('sha256'),historyFile=path.join(stage,'messages.ndjson'),logs=[];
  let metadata,ended=false,rows=0,open=null,lastProgress=0;
  fs.writeFileSync(historyFile,'',{mode:0o600});
  try{for await(const line of lines){
   if(ended)throw Error('El respaldo contiene datos después del cierre.');
   if(Buffer.byteLength(line)>(metadata?2:64)*1024*1024)throw Error('Registro de respaldo no válido.');
   const record=JSON.parse(line);
   if(record.type==='end'){
    if(open||record.rows!==rows||record.files!==logs.length||record.sha256!==hash.digest('hex'))throw Error('Respaldo incompleto o alterado.');
    ended=true;continue;
   }
   hash.update(line+'\n');
   if(!metadata){if(record.format!=='hexdreams-stream-backup'||record.version!==2)throw Error('Formato de respaldo no reconocido.');metadata=await readBackup(JSON.stringify(record.backup),password);metadata.includesHistory=record.includesHistory===true;continue;}
   if(record.type==='message'&&!open){const row=validateHistory([record.message],metadata.config)[0];fs.appendFileSync(historyFile,JSON.stringify(row)+'\n');rows++;}
   else if(record.type==='log-start'&&!open&&safeLog(record.id)&&!logs.some(l=>l.id===record.id)){const target=path.join(stage,'logs',...record.id.split('/'));fs.mkdirSync(path.dirname(target),{recursive:true});open={id:record.id,file:target};fs.writeFileSync(target,'',{mode:0o600});}
   else if(record.type==='log-data'&&open&&typeof record.data==='string'&&/^[A-Za-z0-9+/]*={0,2}$/.test(record.data))fs.appendFileSync(open.file,Buffer.from(record.data,'base64'));
   else if(record.type==='log-end'&&open){logs.push(open);open=null;}
   else throw Error('Registro de respaldo no válido.');
   if(record.type==='message'&&rows%500===0||Date.now()-lastProgress>100){lastProgress=Date.now();progress({phase:'Validando respaldo',current:rows,bytes:input.bytesRead,total:fs.statSync(file).size});await tick();}
  }}finally{lines.close();input.destroy();gunzip.destroy();}
  if(!metadata||!ended)throw Error('Respaldo incompleto: falta el cierre de verificación.');
  return{...metadata,historyFile,historyCount:rows,logs,cleanup};
 }catch(error){cleanup();throw error;}
}
async function* messages(backup){if(backup.history){yield*backup.history;return;}if(!backup.historyFile)return;const input=fs.createReadStream(backup.historyFile),lines=createInterface({input,crlfDelay:Infinity});try{for await(const line of lines)yield JSON.parse(line);}finally{lines.close();input.destroy();}}
module.exports={exportFile,prepareFile,messages,tick};
