'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const {IrcClient}=require('../src/irc'),{SessionManager}=require('../src/services/sessions'),{Presence}=require('../src/services/presence');
test('Session startup executes login commands, waits for room confirmations, then starts Contactos',t=>{
 t.mock.timers.enable({apis:['setTimeout','Date']});let client;const wire=[];
 const manager=new SessionManager({clientFactory:p=>{client=new IrcClient(p);client.connect=()=>{};client.sendRaw=line=>{wire.push(line);client.presence.observe(line);};return client;}});
 manager.connect({id:'a',host:'localhost',port:6667,nick:'Me',tls:false,channels:['#one','#two'],commands:[],commandDelay:1000,notifyNicks:['Alice']},{commands:['/identify secret','/mode Me +x']});
 client.receive(Buffer.from(':s 001 Me :Welcome\r\n:s 005 Me MONITOR=30 :supported\r\n'));assert.deepEqual(wire,[]);
 t.mock.timers.tick(0);assert.deepEqual(wire,['PRIVMSG NickServ :IDENTIFY secret']);t.mock.timers.tick(1000);assert.deepEqual(wire,['PRIVMSG NickServ :IDENTIFY secret']);client.receive(Buffer.from(':s 900 Me Me!u@h Me :Logged in\r\n'));t.mock.timers.tick(1000);assert.deepEqual(wire.slice(0,4),['PRIVMSG NickServ :IDENTIFY secret','MODE Me +x','JOIN #one','JOIN #two']);assert.ok(!wire.some(l=>/^(MONITOR|ISON)/.test(l)));
 client.receive(Buffer.from(':Me!u@h JOIN :#one\r\n'));assert.ok(!wire.some(l=>/^(MONITOR|ISON)/.test(l)));
 client.receive(Buffer.from(':Me!u@h JOIN :#two\r\n'));for(let i=0;i<12;i++)t.mock.timers.tick(750);assert.ok(wire.includes('MONITOR + Alice'));assert.equal(client.startupPending,false);client.presence.stop();client.clones.stop();manager.close();
});
test('A rejected startup room does not leave Contactos blocked after other rooms were joined',t=>{
 t.mock.timers.enable({apis:['setTimeout','Date']});let client;const wire=[];const manager=new SessionManager({clientFactory:p=>{client=new IrcClient(p);client.connect=()=>{};client.sendRaw=l=>wire.push(l);return client;}});
 manager.connect({id:'a',host:'localhost',port:6667,nick:'Me',channels:['#one','#locked'],commands:[],notifyNicks:['Alice']});client.receive(Buffer.from(':s 001 Me :Welcome\r\n:s 005 Me MONITOR=30 :supported\r\n'));t.mock.timers.tick(0);client.receive(Buffer.from(':Me!u@h JOIN :#one\r\n:s 473 Me #locked :Invite only\r\n'));assert.equal(client.startupPending,false);for(let i=0;i<12;i++)t.mock.timers.tick(750);assert.ok(wire.includes('MONITOR + Alice'));client.presence.stop();client.clones.stop();manager.close();
});
test('Contactos respects advertised MONITOR capacity and polls remaining nicks using ISON',()=>{
 const wire=[],events=[],client={ready:true,nick:'Me',profile:{nick:'Me'},emit:(...args)=>events.push(args)};const p=new Presence(client,['Alice','Bob','Carol']);client.sendRaw=l=>{wire.push(l);p.observe(l);};p.setMonitor(true,2);assert.ok(wire.includes('MONITOR + Alice,Bob'));assert.ok(!wire.some(l=>l.startsWith('MONITOR + ')&&l.includes('Carol')));assert.ok(wire.includes('ISON Carol'));p.handle({command:'303',params:['Me','Carol']});assert.equal(p.snapshot().find(n=>n.nick==='Carol').online,true);p.stop();
});

test('Connected status includes accounts confirmed before welcome and never keeps old connection state',()=>{
 let client;const events=[];
 const manager=new SessionManager({clientFactory:p=>{client=new IrcClient(p);client.connect=()=>{};client.sendRaw=()=>{};return client;}});
 manager.on('event',(id,type,data)=>events.push({id,type,...data}));
 try{
  manager.connect({id:'a',host:'localhost',port:6667,nick:'Me',tls:false,channels:[],commands:[]});
  client.receive(Buffer.from(':s 900 Me Me!u@host RegisteredMe :Logged in\r\n:s 001 Me :Welcome\r\n'));
  const connected=events.find(e=>e.type==='status'&&e.state==='connected');assert.equal(connected.userStates.me.account,'RegisteredMe');
  assert.equal(Object.hasOwn(connected.userStates,'oldnick'),false);
 }finally{client.presence.stop();client.clones.stop();manager.close();}
});

test('VicioChat NickServ confirmation unlocks custom commands and joins without assuming login success',t=>{
 t.mock.timers.enable({apis:['setTimeout','Date']});let client;const wire=[];
 const manager=new SessionManager({clientFactory:p=>{client=new IrcClient(p);client.connect=()=>{};client.sendRaw=line=>wire.push(line);return client;}});
 try{manager.connect({id:'a',host:'irc.viciochat.org',port:6667,nick:'Me',tls:false,channels:['#chat'],commands:['/mode Me +x'],commandDelay:1000},{commands:['/identify password']});client.receive(Buffer.from(':s 001 Me :Welcome\r\n'));t.mock.timers.tick(10000);assert.deepEqual(wire,['PRIVMSG NickServ :IDENTIFY password']);client.receive(Buffer.from(':NickServ!service@network NOTICE Me :Contraseña aceptada - Has sido reconocido.\r\n'));t.mock.timers.tick(0);assert.deepEqual(wire,['PRIVMSG NickServ :IDENTIFY password','MODE Me +x','JOIN #chat']);}finally{client.presence.stop();client.clones.stop();manager.close();}
});
