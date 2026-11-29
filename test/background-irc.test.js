'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const {IrcClient,parseLine}=require('../src/irc');
test('first room message goes directly to the socket before automatic WHO and Notify, preserving startup',t=>{
 t.mock.timers.enable({apis:['setTimeout','Date']});const wire=[],c=new IrcClient({host:'localhost',port:6667,tls:false,nick:'Me',channels:[],notifyNicks:['Alice']});t.after(()=>{c.background.clear();c.presence.stop();c.clones.stop();});c.ready=true;c.socket={writable:true,write:b=>wire.push(b.toString().trim())};c.background.start();c.startupPending=true;c.joined.set('#room','#room');c.refreshWho('#room');c.presence.suspended=true;c.presence.start();t.mock.timers.tick(3000);assert.equal(wire.length,0);
 c.startupPending=false;c.presence.suspended=false;c.presence.start();c.sendMessage('#room','primer mensaje');assert.deepEqual(wire,['PRIVMSG #room :primer mensaje']);for(let i=0;i<8;i++)t.mock.timers.tick(750);assert.ok(wire.some(l=>l.startsWith('WHO #room')));assert.ok(wire.some(l=>l.startsWith('ISON Alice')));assert.equal(c.pendingEcho.size,0);
});
test('both extended MONITOR capability names can be negotiated when advertised',()=>{const c=new IrcClient({host:'localhost',port:6667,tls:false,nick:'Me',channels:[]}),wire=[];c.sendRaw=l=>wire.push(l);c.handle(parseLine(':s CAP Me LS :draft/extended-monitor extended-monitor'));assert.ok(wire.some(l=>l.includes('CAP REQ')&&l.includes('extended-monitor')));c.background.clear();c.presence.stop();c.clones.stop();});
