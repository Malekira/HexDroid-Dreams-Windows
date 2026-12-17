'use strict';
const fs=require('node:fs'),path=require('node:path');
function networkKey(profile){const host=String(profile.host||profile.id||'').toLowerCase().replace(/\.$/,'');return host.replace(/^.*\.(viciochat\.org|chatzona\.org)$/,'$1');}
function clean(rows){return [...new Set((Array.isArray(rows)?rows:[]).filter(n=>typeof n==='string'&&/^[^\s,:\0]{1,200}$/.test(n)).map(n=>require('../irc').fold(n)))].slice(0,500);}
class IgnoredUsers{
 constructor(directory,report=()=>{}){this.file=path.join(directory,'ignored-users.json');this.rows={};try{const data=JSON.parse(fs.readFileSync(this.file,'utf8'));for(const[key,list]of Object.entries(data.networks||{}))if(/^[a-z\d._:-]{1,253}$/i.test(key))this.rows[key]=clean(list);}catch(e){if(e.code!=='ENOENT')report('No se pudo leer el archivo de ignorados: '+e.message);}}
 hydrate(profiles,legacy={},previous=[]){const initial={},old=new Map(previous.map(p=>[p.id,networkKey(p)]));for(const p of profiles){const key=networkKey(p);if(!Object.hasOwn(this.rows,key))initial[key]=clean([...(initial[key]||[]),...(old.has(p.id)&&old.get(p.id)!==key?[]:legacy[p.id]||[])]);}Object.assign(this.rows,initial);return this.snapshot(profiles);}
 snapshot(profiles){return Object.fromEntries(profiles.map(p=>[p.id,[...(this.rows[networkKey(p)]||[])]]));}
 update(profiles,lists){for(const p of profiles)this.rows[networkKey(p)]=clean(lists[p.id]);return this.snapshot(profiles);}
 save(){fs.mkdirSync(path.dirname(this.file),{recursive:true});const tmp=this.file+'.tmp';fs.writeFileSync(tmp,JSON.stringify({version:1,networks:this.rows},null,2),{mode:0o600});fs.renameSync(tmp,this.file);}
}
module.exports={IgnoredUsers,networkKey};
