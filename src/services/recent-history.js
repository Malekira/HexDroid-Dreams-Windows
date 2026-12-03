'use strict';
const fs=require('node:fs'),{fold}=require('../irc'),{plain}=require('../formatting'),{parse}=require('./html-logs');
const tick=()=>new Promise(resolve=>setImmediate(resolve));
function textRow(line,network,target){
 line=line.replace(/^\ufeff/,'');
 const match=/^\[(\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}[+-]\d{2}:\d{2})\] (.*)$/.exec(line);
 if(!match)return null;
 const date=new Date(match[1].replace(' ','T'));if(Number.isNaN(date.valueOf()))return null;
 const body=match[2],message=/^<([^>]+)> (.*)$/.exec(body),action=/^\* (\S+) (.*)$/.exec(body),notice=/^-([^\s]+)- (.*)$/.exec(body);
 return{network,target,time:date.toISOString(),nick:message?.[1]||action?.[1]||notice?.[1]||'',text:message?.[2]??action?.[2]??notice?.[2]??body.replace(/^\*\*\* /,''),action:!!action,notice:!!notice,event:!message&&!action&&!notice};
}
async function archiveTail(file,profile,target,limit,messagesOnly){
 let handle;try{handle=await fs.promises.open(file,'r');}catch(error){if(error.code==='ENOENT')return[];throw error;}
 const rows=[];let malformed=0,pending=Buffer.alloc(0);
 try{
  let offset=(await handle.stat()).size;
  while(offset>0&&rows.length<limit){
   const size=Math.min(65536,offset);offset-=size;const bytes=Buffer.alloc(size),{bytesRead}=await handle.read(bytes,0,size,offset);const data=Buffer.concat([bytes.subarray(0,bytesRead),pending]);
   const first=offset>0?data.indexOf(10):-1;
   if(offset>0&&first<0){pending=data;await tick();continue;}
   const complete=offset>0?data.subarray(first+1):data;pending=offset>0?data.subarray(0,first):Buffer.alloc(0);
   for(const line of complete.toString('utf8').split('\n').reverse()){
    let row;try{row=file.endsWith('.html')?parse(line):textRow(line.replace(/\r$/,''),profile.id,target);}catch{malformed++;continue;}
    if(!row||row.network!==profile.id||fold(row.target)!==fold(target)||!Number.isFinite(Date.parse(row.time))||typeof row.text!=='string'||messagesOnly&&row.event)continue;
    rows.push({...row,own:!!row.own,action:!!row.action,event:!!row.event});if(rows.length===limit)break;
   }
   await tick();
  }
 }finally{await handle.close();}
 if(!rows.length&&malformed)throw Error('El archivo contiene registros de historial ilegibles.');
 return rows.reverse();
}
function signature(row){return JSON.stringify([fold(row.nick||''),plain(row.text||''),Date.parse(row.time),!!row.own,!!row.event,!!row.action]);}
function merge(sources,limit){
 const rows=[],counts=new Map(),ids=new Set();
 for(const source of sources){const occurrences=new Map();
  for(const row of source){const key=signature(row),n=(occurrences.get(key)||0)+1;occurrences.set(key,n);const id=row.messageId?'server:'+row.messageId:row.clientId?'client:'+row.clientId:null;
   if(id&&ids.has(id)||n<=(counts.get(key)||0))continue;
   rows.push(row);if(id)ids.add(id);
  }
  for(const [key,count]of occurrences)counts.set(key,Math.max(counts.get(key)||0,count));
 }
 return rows.sort((a,b)=>Date.parse(a.time)-Date.parse(b.time)).slice(-limit);
}
async function recentHistory(store,logs,profile,{target,limit=50,messagesOnly=false}={}){
 limit=Math.max(1,Math.min(600,Math.floor(Number(limit)||50)));const sources=[],errors=[];
 try{sources.push(store.query({network:profile.id,target,limit,messagesOnly},600));}catch(error){errors.push(error);}
 // Archives can contain messages missing from the index. Read only the recent
 // tail and merge without changing either source.
 const html=logs?.file(profile,target);
 if(html)for(const file of [html,html.replace(/\.html$/,'.txt')]){
  try{sources.push(await archiveTail(file,profile,target,limit,messagesOnly));}catch(error){errors.push(error);}
  if(!html.endsWith('.html'))break;
 }
 const rows=merge(sources,limit);
 if(!rows.length&&errors.length)throw Error('No se pudo leer el historial de '+target+': '+errors[0].message);
 return rows;
}
module.exports={recentHistory,archiveTail,merge,textRow};
