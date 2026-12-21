'use strict';
const{test}=require('node:test'),assert=require('node:assert/strict');const{IrcClient,fold}=require('../src/irc');
const profile={host:'localhost',port:6667,tls:false,nick:'Me',channels:[]};
test('Large roster changes publish one latest snapshot instead of copying and sorting for every event',t=>{
 t.mock.timers.enable({apis:['setTimeout']});const c=new IrcClient(profile),events=[];c.members.set('#busy',new Map(Array.from({length:1000},(_,i)=>['user'+i,'User'+i])));c.on('users',e=>events.push(e));for(let i=0;i<20;i++){c.members.get('#busy').set('added'+i,'Added'+i);c.userList('#busy');}assert.equal(events.length,0);t.mock.timers.tick(25);assert.equal(events.length,1);assert.equal(events[0].users.length,1020);assert.ok(events[0].users.includes('Added19'));
});
test('An incoming burst yields for outgoing text without losing or reordering IRC lines',async()=>{
 const c=new IrcClient(profile),seen=[],wire=[];let countAtSend,paused=0;c.ready=true;c.socket={writable:true,destroyed:false,write:b=>wire.push(b.toString()),pause:()=>paused++,resume:()=>{}};c.on('message',m=>{if(!m.own)seen.push(Number(m.text));});
 const input=Array.from({length:1500},(_,i)=>':User!u@h PRIVMSG #busy :'+i+'\r\n').join('');
 setImmediate(()=>{countAtSend=seen.length;c.sendRaw('PRIVMSG #busy :priority');});c.receive(Buffer.from(input));
 await new Promise((resolve,reject)=>{const end=Date.now()+5000;const poll=()=>{if(seen.length===1500)return resolve();if(Date.now()>end)return reject(Error('Burst did not finish'));setImmediate(poll);};poll();});
 assert.ok(countAtSend<1500);assert.ok(wire.includes('PRIVMSG #busy :priority\r\n'));assert.ok(paused>0);assert.deepEqual(seen,Array.from({length:1500},(_,i)=>i));assert.equal(c.byteBuffer.length,0);
});
