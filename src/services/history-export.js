'use strict';
const fs=require('node:fs'),crypto=require('node:crypto'),{Readable}=require('node:stream'),{pipeline}=require('node:stream/promises');
const {header,row,escape}=require('./html-logs');
async function exportHistory(file,store,options={}){
 const temporary=file+'.'+crypto.randomUUID()+'.partial';let count=0;
 async function* archiveRows(){
  const represented=new Map();
  if(options.logs){
   const {filename}=require('./text-logs'),{createInterface}=require('node:readline'),{parse}=require('./html-logs');
   for(const item of options.logs.describe(options.profiles||[])){
    const profile=(options.profiles||[]).find(p=>item.id.startsWith('red-'+filename(p.id,false)+'/'));
    if(!profile||options.network&&profile.id!==options.network||options.target&&item.target.toLowerCase()!==options.target.toLowerCase())continue;
    const key=profile.id+'\0'+item.target.toLowerCase(),input=fs.createReadStream(options.logs.resolve(item.id)),lines=createInterface({input,crlfDelay:Infinity});
    try{for await(const line of lines){
     let message;
     if(item.id.endsWith('.html'))message=parse(line);
     else{const match=/^\[([^\]]+)\] (.*)$/.exec(line);if(match){const stamp=new Date(match[1].replace(' ','T'));if(!Number.isNaN(stamp.valueOf()))message={network:profile.id,target:item.target,nick:'',event:true,text:match[2],time:stamp.toISOString()};}}
     if(!message)continue;
     const time=Date.parse(message.time);represented.set(key,Math.min(represented.get(key)??Infinity,time));
     if(options.text&&!message.text.toLowerCase().includes(options.text.toLowerCase())||options.nick&&message.nick.toLowerCase()!==options.nick.toLowerCase())continue;
     yield message;
    }}finally{lines.close();input.destroy();}
   }
  }
  for(const message of store.exportRows(options)){const first=represented.get(message.network+'\0'+message.target.toLowerCase());if(first===undefined||Date.parse(message.time)<first)yield message;}
 }
 async function* html(){yield header({id:options.network||'todas',name:'Historial de DreamsIRC para Windows'},options.target||'Todas las conversaciones');let previous='';for await(const message of archiveRows()){const group=message.network+' · '+message.target;if(group!==previous){yield '<h2>'+escape(group)+'</h2>\n';previous=group;}yield row(message);count++;if(count%500===0)await new Promise(resolve=>setImmediate(resolve));}yield '</body></html>\n';}
 async function* zip(){const {Zip,ZipDeflate,strToU8}=require('fflate');let pending=[],error;const archive=new Zip((e,data)=>{if(e)error=e;else pending.push(data);}),entry=new ZipDeflate('historial.html');archive.add(entry);for await(const chunk of html()){entry.push(strToU8(chunk));if(error)throw error;for(const bytes of pending)yield bytes;pending=[];}entry.push(new Uint8Array(),true);archive.end();if(error)throw error;for(const bytes of pending)yield bytes;}
 try{await pipeline(Readable.from(options.zip?zip():html()),fs.createWriteStream(temporary,{flags:'wx',mode:0o600}));await fs.promises.rename(temporary,file);return{ok:true,rows:count};}catch(e){await fs.promises.rm(temporary,{force:true});throw e;}
}
module.exports={exportHistory};
