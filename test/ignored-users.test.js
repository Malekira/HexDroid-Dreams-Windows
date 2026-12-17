'use strict';
const{test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const{Store,DEFAULTS}=require('../src/storage');
const profile=(id,host)=>({id,name:id,host,port:6697,tls:true,nick:'Me',channels:[]});
test('Ignored users survive stale UI saves, reopening and replacement of a profile ID',t=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'dreams-ignore-'));t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));const store=new Store(dir),profiles=[profile('old','irc.viciochat.org'),profile('other','irc.example.org')];
 const saved=store.save({settings:{...DEFAULTS,ignoredUsers:{old:['[Nick]']}},profiles});const stale=structuredClone(saved);stale.settings.ignoredUsers={};
 store.save(stale,{preserveIgnores:true});assert.deepEqual(new Store(dir).load().settings.ignoredUsers.old,['{nick}']);
 const afterUpdate=new Store(dir);afterUpdate.load();const changed=afterUpdate.save({...stale,profiles:[profile('new','orion.viciochat.org'),profiles[1]]},{preserveIgnores:true});assert.deepEqual(changed.settings.ignoredUsers.new,['{nick}']);assert.deepEqual(changed.settings.ignoredUsers.other,[]);
 changed.settings.ignoredUsers.new=[];afterUpdate.save(changed);assert.deepEqual(new Store(dir).load().settings.ignoredUsers.new,[]);
});
