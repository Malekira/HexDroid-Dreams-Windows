'use strict';
// Real Electron IPC, mSL worker and a local IRC socket; no public IRC network.
const {_electron:electron,expect}=require('@playwright/test');
const fs=require('node:fs'),os=require('node:os'),path=require('node:path'),net=require('node:net');
const {once}=require('node:events');
async function run(){
 const root=fs.mkdtempSync(path.join(os.tmpdir(),'dreams-pv92-')),sockets=new Set(),received=[];
 const source=path.join(__dirname,'../addons/Control_Privados_mIRC_v92.mrc');
 const server=net.createServer(socket=>{
  sockets.add(socket);socket.on('close',()=>sockets.delete(socket));let buffer='',echoEnabled=false;
  socket.on('data',data=>{buffer+=data;let at;while((at=buffer.indexOf('\r\n'))>=0){
   const line=buffer.slice(0,at);buffer=buffer.slice(at+2);received.push(line.replace(/^@\S+ /,''));
   if(line==='CAP LS 302')socket.write(':local CAP * LS :echo-message labeled-response message-tags\r\n');
   if(line.startsWith('CAP REQ :')){echoEnabled=line.includes('echo-message');socket.write(':local CAP * ACK :'+line.split('CAP REQ :')[1]+'\r\n');}
   const sent=/^(?:@([^ ]+) )?PRIVMSG (\S+) :([\s\S]*)$/.exec(line);if(sent&&echoEnabled)socket.write((sent[1]?'@'+sent[1]+' ':'')+':Tester!me@local PRIVMSG '+sent[2]+' :'+sent[3]+'\r\n');
   if(line.startsWith('USER '))socket.write(':local 001 Tester :Welcome\r\n:local 005 Tester PREFIX=(qaohv)~&@%+ :supported\r\n');
   if(line==='JOIN #prueba')socket.write(':Tester!me@local JOIN :#prueba\r\n:local 353 Tester = #prueba :@Tester Victima\r\n:local 366 Tester #prueba :End\r\n:Victima!guest@one.host JOIN :#prueba\r\n');
   if(line==='MODE #prueba')socket.write(':local 324 Tester #prueba +nt\r\n');
  }});
 });
 server.listen(0,'127.0.0.1');await once(server,'listening');let app;
 try{
  const args=[...(process.platform==='linux'?['--no-sandbox','--ozone-platform=headless','--disable-gpu']:[]),'--user-data-dir='+path.join(root,'profile'),...(process.env.DREAMS_BINARY?[]:[process.env.DREAMS_APP_ASAR||'.'])];
  app=await electron.launch({args,env:{...process.env,XDG_CONFIG_HOME:root,XDG_CACHE_HOME:path.join(root,'cache')},timeout:20000,...(process.env.DREAMS_BINARY?{executablePath:process.env.DREAMS_BINARY}:{})});
  app.process().on('exit',(code,signal)=>console.log('Electron exit',code,signal));
  const page=await app.firstWindow(),errors=[];page.on('pageerror',e=>errors.push(e.message));
  const fixture=require('./local-irc-fixture');await fixture.prepare(app,page);await fixture.connect(page,{nick:'Tester',port:server.address().port,channels:'#prueba',name:'Prueba mSL'});
  await expect(page.getByRole('button',{name:'@Tester',exact:true})).toBeVisible();
  await app.evaluate(({dialog},file)=>{dialog.showOpenDialog=async()=>({canceled:false,filePaths:[file]});},source);
  const imported=await page.evaluate(()=>window.dreams.advanced('script.mirc.import'));
  expect(imported.error).toBeUndefined();expect(imported.aliases).toContain('pvconfig');
  const pending=page.locator('.mirc-dialog').filter({has:page.getByRole('heading',{name:/Dramatiik - Solicitudes/})}),config=page.locator('.mirc-dialog').filter({has:page.getByRole('heading',{name:/Dramatiik - Configuracion/})}),bar=page.locator('.mirc-network-button');
  const send=text=>[...sockets].forEach(s=>s.write(text+'\r\n'));
  await expect(bar).toHaveText('PV (0)');expect(await bar.evaluate(b=>b.previousElementSibling.id==='connection-button')).toBe(true);
  await page.locator('.menubar nav>.menu').filter({has:page.locator(':scope>summary',{hasText:/^Scripts$/})}).locator(':scope>summary').click();await page.locator('.addon-menu-branch>summary').filter({hasText:/^Control PV$/}).hover();await page.getByRole('button',{name:'PV pendientes',exact:true}).click();await expect(pending).toHaveCount(0);
  send(':Alice!guest@one.host PRIVMSG Tester :previo Alice');await expect(bar).toHaveText('PV (1)');await expect(pending).toBeVisible();await expect(pending.locator('[data-mirc-id="15"]')).toHaveValue(/previo Alice/);await expect(pending.getByRole('button',{name:'Aceptar',exact:true})).toBeVisible();await expect(pending.getByRole('button',{name:'Ignorar',exact:true})).toBeVisible();await expect(pending.getByRole('button',{name:'Rechazar',exact:true})).toBeVisible();await expect(pending.getByRole('button',{name:'Autoaceptar',exact:true})).toBeVisible();await expect(pending.getByRole('button',{name:'Configuracion',exact:true})).toBeVisible();await expect(pending.locator('[data-mirc-id="40"]')).toHaveCount(0);
  send(':Bob!guest@two.host PRIVMSG Tester :previo Bob');await expect(bar).toHaveText('PV (2)');await pending.getByRole('button',{name:'Ignorar',exact:true}).click();await expect(bar).toHaveText('PV (1)');await expect(pending).toBeVisible();await expect(pending.locator('[data-mirc-id="15"]')).toHaveValue(/previo Bob/);await pending.getByRole('button',{name:'Rechazar',exact:true}).click();await expect(bar).toHaveText('PV (0)');await expect(pending).toHaveCount(0);expect(received.some(l=>/^PRIVMSG Bob :Disculpa/.test(l))).toBe(true);
  await page.evaluate(()=>window.dreams.send({id:active.id,target:'*',text:'/pvconfig'}));await expect(config).toBeVisible();await expect(config.locator('[data-mirc-id="32"]')).toHaveCount(0);await config.locator('[data-mirc-id="41"]').fill('Saved');await config.getByRole('button',{name:'Agregar nick',exact:true}).click();await expect(config.locator('[data-mirc-id="40"]')).toContainText('saved');if(process.env.PV92_SCREENSHOT){await page.setViewportSize({width:1000,height:760});await config.screenshot({path:process.env.PV92_SCREENSHOT});}await config.locator('[data-mirc-id="22"] input').uncheck();await config.getByRole('button',{name:'Guardar',exact:true}).click();await expect(config).toHaveCount(0);
  send(':Carol!guest@three.host PRIVMSG Tester :previo Carol');await expect(bar).toHaveText('PV (1)');await expect(pending).toHaveCount(0);await bar.click();await expect(pending).toBeVisible();await pending.getByRole('button',{name:'Configuracion',exact:true}).click();await expect(config).toBeVisible();await expect(config.locator('[data-mirc-id="40"]')).toContainText('saved');await config.locator('[data-mirc-id="31"]').click();await expect(config).toHaveCount(0);await pending.getByRole('button',{name:'Autoaceptar',exact:true}).click();await expect(pending).toHaveCount(0);await expect(bar).toHaveText('PV (0)');await expect.poll(()=>received.some(l=>/^PRIVMSG Carol :Hola Carol/.test(l))).toBe(true);
  await page.evaluate(async id=>{await window.dreams.advanced('script.mirc.configure',{id,enabled:false});},imported.id);await expect(bar).toHaveCount(0);await page.evaluate(id=>window.dreams.advanced('script.mirc.configure',{id,enabled:true}),imported.id);await expect(bar).toHaveText('PV (0)');send(':Saved!guest@four.host PRIVMSG Tester :guardado');await expect.poll(()=>received.some(l=>/^PRIVMSG Saved :Hola Saved/.test(l))).toBe(true);await expect(pending).toHaveCount(0);
  await page.evaluate(()=>window.dreams.send({id:active.id,target:'*',text:'/pvautoimportar'}));const imp=page.locator('.mirc-dialog').filter({has:page.getByRole('heading',{name:'Control PV - Importar autoaceptados',exact:true})});await expect(imp).toBeVisible();const inputFile=path.join(root,'lista.txt');fs.writeFileSync(inputFile,'ImportedOne\r\nImportedTwo\r\nImportedOne');await app.evaluate(({dialog},file)=>{dialog.showOpenDialog=async()=>({canceled:false,filePaths:[file]});},inputFile);await imp.getByRole('button',{name:'Abrir TXT…',exact:true}).click();await expect(imp.locator('[data-mirc-id="11"]')).toHaveValue('ImportedOne\nImportedTwo\nImportedOne');await imp.getByRole('button',{name:'Importar',exact:true}).click();await expect(imp.locator('[data-mirc-id="12"]')).toContainText('Nicks nuevos: 2');await imp.getByRole('button',{name:'Cerrar',exact:true}).click();await page.evaluate(()=>window.dreams.send({id:active.id,target:'*',text:'/pvautoexportar'}));const exp=page.locator('.mirc-dialog').filter({has:page.getByRole('heading',{name:'Control PV - Exportar autoaceptados',exact:true})});await expect(exp.locator('[data-mirc-id="11"]')).toHaveValue(/importedone\nimportedtwo/);const outputFile=path.join(root,'exportados.txt');await app.evaluate(({dialog},file)=>{dialog.showSaveDialog=async()=>({canceled:false,filePath:file});},outputFile);await exp.getByRole('button',{name:'Guardar TXT…',exact:true}).click();await expect.poll(()=>fs.existsSync(outputFile)).toBe(true);expect(fs.readFileSync(outputFile,'utf8')).toContain('importedone\r\nimportedtwo');
  expect(errors).toEqual([]);console.log('PASS: v92, botón PV(n) junto a Red y menú Scripts, contador vivo, previa y cinco botones conservados, cierre automático, autoaceptados solo en config y persistentes al recargar.');
 }catch(e){const log=path.join(root,'profile','startup.log');if(fs.existsSync(log))console.error(fs.readFileSync(log,'utf8'));throw e;}finally{
  if(app){let timer;try{await Promise.race([app.close(),new Promise((_,reject)=>{timer=setTimeout(()=>reject(Error('Electron no cerró.')),10000);})]);}catch(e){app.process().kill();throw e;}finally{clearTimeout(timer);}}
  for(const socket of sockets)socket.destroy();server.close();fs.rmSync(root,{recursive:true,force:true,maxRetries:5,retryDelay:100});
 }
}
run().catch(e=>{console.error(e);process.exitCode=1;});
