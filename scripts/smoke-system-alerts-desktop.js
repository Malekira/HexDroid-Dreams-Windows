'use strict';
const {_electron:electron,expect}=require('@playwright/test');
const fs=require('node:fs'),os=require('node:os'),path=require('node:path'),net=require('node:net'),{once}=require('node:events');
async function run(){
 const root=fs.mkdtempSync(path.join(os.tmpdir(),'dreams-alerts-')),clients=new Set(),wire=[],apps=[];
 const server=net.createServer(socket=>{const c={socket,nick:'',buffer:''};clients.add(c);socket.on('close',()=>clients.delete(c));socket.on('data',chunk=>{c.buffer+=chunk;let end;while((end=c.buffer.indexOf('\r\n'))>=0){const line=c.buffer.slice(0,end);c.buffer=c.buffer.slice(end+2);wire.push({nick:c.nick,line});
  if(line==='CAP LS 302')socket.write(':local CAP * LS :\r\n');
  if(line.startsWith('NICK '))c.nick=line.slice(5);
  if(line.startsWith('USER '))socket.write(':local 001 '+c.nick+' :Welcome\r\n:local 005 '+c.nick+' PREFIX=(qaohv)~&@%+ WHOX MONITOR=100 :supported\r\n');
  if(line==='JOIN #juego')socket.write(':'+c.nick+'!u@local JOIN :#juego\r\n:local 353 '+c.nick+' = #juego :@Alice Bob\r\n:local 366 '+c.nick+' #juego :End\r\n');
  if(line.startsWith('WHO #juego')){const auto=line.includes('152');socket.write(auto?':local 354 '+c.nick+' 152 #juego ident cloak Guard HB 0 :automatic-who-secret\r\n':':local 352 '+c.nick+' #juego ident cloak local Alice H :0 manual-who-visible\r\n');socket.write(':local 315 '+c.nick+' #juego :End of /WHO list.\r\n');}
  if(line==='MODE #juego')socket.write(':local 324 '+c.nick+' #juego +nt\r\n');
  const notice=/^NOTICE (\S+) :([\s\S]*)$/.exec(line);if(notice){const peer=[...clients].find(x=>x.nick.toLowerCase()===notice[1].toLowerCase());if(peer)peer.socket.write(':'+c.nick+'!u@local NOTICE '+peer.nick+' :'+notice[2]+'\r\n');else socket.write(':local 401 '+c.nick+' '+notice[1]+' :No such nick\r\n');}
 }});});server.listen(0,'127.0.0.1');await once(server,'listening');
 try{
 async function launch(nick){const args=[...(process.platform==='linux'?['--no-sandbox','--ozone-platform=headless','--disable-gpu']:[]),'--user-data-dir='+path.join(root,nick),...(process.env.DREAMS_BINARY?[]:[process.env.DREAMS_APP_ASAR||'.'])];const app=await electron.launch({args,env:{...process.env,XDG_CONFIG_HOME:path.join(root,nick),XDG_CACHE_HOME:path.join(root,nick,'cache')},timeout:20000,...(process.env.DREAMS_BINARY?{executablePath:process.env.DREAMS_BINARY}:{})});apps.push(app);const page=await app.firstWindow(),errors=[];page.on('pageerror',e=>errors.push(e.message));const fixture=require('./local-irc-fixture');await fixture.prepare(app,page);await fixture.connect(page,{nick,port:server.address().port,channels:'#juego',name:'Juego local'});
  return {app,page,errors};
 }
 const a=await launch('Me');await expect.poll(()=>wire.filter(x=>x.line.startsWith('WHO #juego')).length).toBe(1);await a.page.waitForTimeout(250);
 await a.page.evaluate(()=>{config.settings.notificationPreview=true;config.settings.noticeWindow=true;config.settings.noticePopup=false;return persist();});
 expect(await a.page.evaluate(()=>[...network(active.id).conversations.values()].flatMap(c=>c.messages).some(m=>/automatic-who-secret|End of \/WHO/.test(m.text)))).toBe(false);
 await a.page.evaluate(()=>window.dreams.send({id:active.id,target:'*',text:'/who #juego'}));await expect.poll(()=>a.page.evaluate(()=>[...network(active.id).conversations.values()].flatMap(c=>c.messages).some(m=>m.text.includes('manual-who-visible')))).toBe(true);
 const me=[...clients].find(c=>c.nick==='Me');me.socket.write(':Guard!u@cloak NOTICE #juego :bot-notice-preserved\r\n:Alice!u@host NOTICE #juego :user-notice-visible\r\n:NewUser!u@host PRIVMSG Me :private-no-floating\r\n');
 await expect.poll(async()=>{const rows=await a.page.evaluate(()=>window.dreams.advanced('notifications.list'));return rows.filter(e=>e.kind==='notice').map(e=>e.nick);}).toEqual(['Alice']);
 await expect(a.page.locator('.floating-alert')).toHaveCount(1);await expect(a.page.locator('.floating-alert')).toContainText('user-notice-visible');
 expect(await a.page.evaluate(()=>[...network(active.id).conversations.values()].flatMap(c=>c.messages).some(m=>m.text.includes('bot-notice-preserved')))).toBe(true);expect(await a.page.evaluate(()=>[...network(active.id).conversations.values()].flatMap(c=>c.messages).some(m=>m.text.includes('private-no-floating')))).toBe(true);expect(a.errors).toEqual([]);
 await a.page.evaluate(async()=>{config.settings.notifyEntries=[{list:active.id,nick:'Alice',scope:'connection'}];config.settings.notifyPrivateLog=true;await persist();await window.dreams.advanced('presence.sync',{network:active.id});});
 me.socket.write(':local 730 Me :Alice!~ident@notify.example\r\n');await expect(a.page.locator('#sidebar-notify-list')).toContainText('Alice');await expect(a.page.locator('#sidebar-notify-list')).not.toContainText('notify.example');
 me.socket.write(':local 731 Me :Alice\r\n:local 730 Me :Alice!newident@new-notify.example\r\n');await expect(a.page.locator('#sidebar-notify-list')).not.toContainText('new-notify.example');await expect.poll(()=>a.page.evaluate(()=>[...network(config.profiles[0].id).conversations.values()].flatMap(c=>c.messages).some(m=>m.text.includes('newident@new-notify.example')&&m.text.includes('se conectó')))).toBe(true);await a.page.getByRole('button',{name:'Notify: usuarios en línea',exact:true}).click();await expect(a.page.locator('#notify-list')).toContainText('newident@new-notify.example');expect(wire.some(x=>x.line.startsWith('WHOIS '))).toBe(false);expect(a.errors).toEqual([]);
 console.log('PASS: Electron real, WHOX automático sin Status, WHO manual completo, bot marcado por WHO sin campanita ni flotante pero mensaje conservado, NOTICE de usuario visible y PV sin aviso flotante.');
 }catch(error){console.error('IRC local',wire.slice(-20));for(const app of apps)try{console.error('UI',await (await app.firstWindow()).evaluate(()=>({active:typeof active==='undefined'?null:active,invalid:[...document.querySelectorAll('#network-form input')].filter(e=>!e.validity.valid).map(e=>({id:e.id,message:e.validationMessage})),networkError:document.getElementById('network-error')?.textContent,body:document.body.innerText.slice(-2000)})));}catch{}throw error;}finally{for(const app of apps){let timer;try{await Promise.race([app.close(),new Promise((_,reject)=>{timer=setTimeout(()=>reject(Error('Electron no cerró')),10000);})]);}catch{app.process().kill();}finally{clearTimeout(timer);}}for(const c of clients)c.socket.destroy();server.close();fs.rmSync(root,{recursive:true,force:true,maxRetries:5,retryDelay:100});}
}
run().catch(e=>{console.error(e);process.exitCode=1;});
