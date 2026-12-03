'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const {IrcClient}=require('../src/irc');
const {destinations}=require('../src/services/notice-policy');
const {parseDictionary,serializeDictionary}=require('../src/services/dictionary-files');
const W=require('../src/writing');
for(const labeled of [false,true])test('outgoing Notice shares its identity with server echo '+labeled,()=>{
 const c=new IrcClient({host:'localhost',port:6667,tls:false,nick:'Me',channels:[]}),messages=[];c.ready=true;c.capabilities.add('echo-message');if(labeled)c.capabilities.add('labeled-response');c.sendRaw=()=>{};c.on('message',m=>messages.push(m));
 c.sendNotice('Alice','hello',{originTarget:'#chat'});const local=messages[0];assert.equal(local.originTarget,'#chat');assert.equal(local.notice,true);
 c.receive(Buffer.from((labeled?'@label='+local.clientId+' ':'')+':Me!u@h NOTICE Alice :hello\r\n'));
 assert.equal(messages.length,2);assert.equal(messages[1].clientId,local.clientId);assert.equal(messages[1].pending,false);assert.equal(c.pendingEcho.size,0);
});
test('outgoing Notice follows sending room and only opens recipient when requested',()=>{
 const data={own:true,target:'Alice',nick:'Me',originTarget:'#chat'};
 assert.deepEqual(destinations(data,{noticeDestinations:['original','room']},{target:'#chat'}),['#chat']);
 assert.deepEqual(destinations(data,{noticeDestinations:['private']},{target:'#chat'}),['Alice']);
});
test('dictionary exchange retains visible formatting, case and disabled rules and merges updates',()=>{
 const rules=W.validate({dictionary:[{from:'Hola',to:'\x0304Rojo\x0f',enabled:false,matchCase:true}]}).dictionary;
 assert.deepEqual(parseDictionary('\ufeff'+serializeDictionary(rules)),rules);
 const merged=W.mergeDictionary([{from:'viejo',to:'uno'}],rules);assert.equal(merged.length,2);assert.equal(merged[1].to,rules[0].to);
 assert.equal(W.mergeDictionary(merged,[{from:'viejo',to:'dos',enabled:true,matchCase:false}])[0].to,'dos');
 assert.throws(()=>parseDictionary('{"format":"hexdreams-dictionary","version":1,"entries":[{}]}'));
 assert.throws(()=>parseDictionary('{"format":"other","version":1,"entries":[]}'));
});
