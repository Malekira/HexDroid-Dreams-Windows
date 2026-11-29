'use strict';
const fs=require('node:fs'),path=require('node:path');
class ScriptLocations {
 constructor(directory,folder){this.folder=folder;this.file=path.join(directory,'script-locations.json');try{this.last=JSON.parse(fs.readFileSync(this.file,'utf8')).last;}catch{}}
 current(){if(this.last)try{if(fs.statSync(this.last).isDirectory())return this.last;}catch{}fs.mkdirSync(this.folder,{recursive:true});return this.folder;}
 remember(file){this.last=path.dirname(file);fs.mkdirSync(path.dirname(this.file),{recursive:true});fs.writeFileSync(this.file+'.tmp',JSON.stringify({last:this.last}),{mode:0o600});fs.renameSync(this.file+'.tmp',this.file);}
}
module.exports={ScriptLocations};
