'use strict';
const {_electron:electron,expect}=require('@playwright/test');
const fs=require('node:fs'),os=require('node:os'),path=require('node:path'),net=require('node:net'),{once}=require('node:events');
async function run(){
 const root=fs.mkdtempSync(path.join(os.tmpdir(),'dreams-mines-')),clients=new Set(),wire=[],apps=[];
 const server=net.createServer(socket=>{const c={socket,nick:'',buffer:''};clients.add(c);socket.on('close',()=>clients.delete(c));socket.on('data',chunk=>{c.buffer+=chunk;let end;while((end=c.buffer.indexOf('\r\n'))>=0){const line=c.buffer.slice(0,end);c.buffer=c.buffer.slice(end+2);wire.push({nick:c.nick,line});
  if(line==='CAP LS 302')socket.write(':local CAP * LS :\r\n');
  if(line.startsWith('NICK '))c.nick=line.slice(5);
  if(line.startsWith('USER '))socket.write(':local 001 '+c.nick+' :Welcome\r\n:local 005 '+c.nick+' PREFIX=(qaohv)~&@%+ :supported\r\n');
  if(line==='JOIN #juego')socket.write(':'+c.nick+'!u@local JOIN :#juego\r\n:local 353 '+c.nick+' = #juego :@Alice Bob\r\n:local 366 '+c.nick+' #juego :End\r\n');
  if(line==='MODE #juego')socket.write(':local 324 '+c.nick+' #juego +nt\r\n');
  const notice=/^NOTICE (\S+) :([\s\S]*)$/.exec(line);if(notice){const peer=[...clients].find(x=>x.nick.toLowerCase()===notice[1].toLowerCase());if(peer)peer.socket.write(':'+c.nick+'!u@local NOTICE '+peer.nick+' :'+notice[2]+'\r\n');else socket.write(':local 401 '+c.nick+' '+notice[1]+' :No such nick\r\n');}
 }});});server.listen(0,'127.0.0.1');await once(server,'listening');
 try{
 async function launch(nick){const args=[...(process.platform==='linux'?['--no-sandbox','--ozone-platform=headless','--disable-gpu']:[]),'--user-data-dir='+path.join(root,nick),...(process.env.DREAMS_BINARY?[]:[process.env.DREAMS_APP_ASAR||'.'])];const app=await electron.launch({args,env:{...process.env,XDG_CONFIG_HOME:path.join(root,nick),XDG_CACHE_HOME:path.join(root,nick,'cache')},timeout:20000,...(process.env.DREAMS_BINARY?{executablePath:process.env.DREAMS_BINARY}:{})});apps.push(app);const page=await app.firstWindow(),errors=[];page.on('pageerror',e=>errors.push(e.message));const fixture=require('./local-irc-fixture');await fixture.prepare(app,page);await app.evaluate(({app})=>{/* Test-only board sequence: the first click must not randomly win the entire round. */const {Board}=process.mainModule.require(app.getAppPath()+'/src/games/minesweeper');const generate=Board.prototype.generate;Board.prototype.generate=function(first){this.randomInt=n=>Math.floor(n/2);return generate.call(this,first);};});await fixture.connect(page,{nick,port:server.address().port,channels:'#juego',name:'Juego local'});
  async function load(file,method){await app.evaluate(({dialog},file)=>{dialog.showOpenDialog=async()=>({canceled:false,filePaths:[file]});},file);const r=await page.evaluate(method=>window.dreams.advanced(method),method);expect(r.error).toBeUndefined();return r;}
  await load(path.join(__dirname,'../test/fixtures/mirc/Control_Privados_mIRC_v87.mrc'),'script.mirc.import');await load(path.join(__dirname,'../extras/Buscaminas_Competencia_v1.hex'),'script.import');return {app,page,errors};
 }
 const a=await launch('Alice'),b=await launch('Bob'),panelA=a.page.locator('.minesweeper-dialog'),panelB=b.page.locator('.minesweeper-dialog');
 await a.page.bringToFront();await a.page.locator('#games-menu>summary').click();await a.page.locator('#games-menu').getByRole('button',{name:/Buscaminas/}).click();await expect(panelA).toBeVisible();
 for(const level of ['easy','medium','hard']){
  if(level!=='easy')await panelA.getByText('Nueva competencia',{exact:true}).click();
  await panelA.getByRole('combobox',{name:'Nivel de Buscaminas',exact:true}).selectOption(level);await panelA.getByRole('textbox',{name:'Rival de Buscaminas',exact:true}).fill('Bob');await panelA.getByRole('button',{name:'Invitar',exact:true}).click();
  await expect(panelB).toBeVisible();await b.page.bringToFront();await panelB.getByRole('button',{name:'Aceptar competencia',exact:true}).click();
  const size={easy:81,medium:256,hard:480}[level];await expect(panelA.locator('.ms-grid').first().locator('.ms-cell:enabled')).toHaveCount(size,{timeout:15000});await expect(panelB.locator('.ms-grid').first().locator('.ms-cell:enabled')).toHaveCount(size,{timeout:15000});
  await a.page.bringToFront();await panelA.locator('.ms-grid').first().locator('.ms-cell').nth(size-1).click();
  await expect.poll(async()=>await panelB.locator('.ms-grid').nth(1).locator('.ms-cell[data-value="0"]').count(),{timeout:15000}).toBeGreaterThan(0);
  await expect.poll(async()=>JSON.stringify(await panelB.locator('.ms-grid').nth(1).locator('.ms-cell').evaluateAll(es=>es.map(e=>e.dataset.value))),{timeout:15000}).toBe(JSON.stringify(await panelA.locator('.ms-grid').first().locator('.ms-cell').evaluateAll(es=>es.map(e=>e.dataset.value))));
  await b.page.bringToFront();await panelB.locator('.ms-grid').first().locator('.ms-cell').nth(size-1).click({button:'right'});await expect(panelA.locator('.ms-grid').nth(1).locator('.ms-cell').nth(size-1)).toHaveAttribute('data-value','10',{timeout:15000});
  await expect(panelB.locator('.ms-grid').first().locator('.ms-cell:enabled')).toHaveCount(size,{timeout:15000});await panelB.locator('.ms-grid').first().locator('.ms-cell').nth(size-1).click({button:'right'});await expect(panelB.locator('.ms-grid').first().locator('.ms-cell').nth(size-1)).toHaveAttribute('data-value','9',{timeout:15000});
  await expect(panelB.locator('.ms-grid').first().locator('.ms-cell:enabled')).toHaveCount(size,{timeout:15000});await panelB.locator('.ms-grid').first().locator('.ms-cell').nth(size-1).click();await expect(panelB.locator('.ms-grid').first().locator('.ms-cell').nth(size-1)).toHaveAttribute('data-value','0',{timeout:15000});
  expect(await panelA.locator('.ms-cell[data-value="11"],.ms-cell[data-value="12"]').count()).toBe(0);expect(await panelB.locator('.ms-cell[data-value="11"],.ms-cell[data-value="12"]').count()).toBe(0);expect(await panelB.locator('.ms-grid').nth(1).locator('.ms-cell:enabled').count()).toBe(0);
  if(process.env.MINES_SCREENSHOT&&level==='easy')await panelB.screenshot({path:process.env.MINES_SCREENSHOT});
  await a.page.bringToFront();await panelA.getByRole('button',{name:'Terminar',exact:true}).click();await expect(panelB.locator('.ms-status')).toHaveText('Partida cancelada.',{timeout:15000});
 }
 for(const x of [a,b]){expect(await x.page.evaluate(()=>[...network(active.id).conversations.values()].some(c=>c.kind==='private'&&c.messages.some(m=>m.text.includes('HDMS'))))).toBe(false);expect(await x.page.locator('.mirc-dialog').count()).toBe(0);expect(x.errors).toEqual([]);}
 const packets=wire.filter(x=>x.line.includes('HDMS'));expect(packets.length).toBeGreaterThan(20);expect(packets.every(x=>x.line.startsWith('NOTICE ')&&Buffer.byteLength(x.line)<=510)).toBe(true);
 console.log('PASS: addon importado y activado, dos clientes Electron con anti-PV v87, tres niveles, invitación, cuenta atrás, apertura segura, banderas, sincronización completa del tablero rival, minas ocultas, cancelación y protocolo IRC privado sin ruido.');
 }catch(error){console.error('IRC local',wire.slice(-20));for(const app of apps)try{console.error('UI',await (await app.firstWindow()).evaluate(()=>({active:typeof active==='undefined'?null:active,invalid:[...document.querySelectorAll('#network-form input')].filter(e=>!e.validity.valid).map(e=>({id:e.id,message:e.validationMessage})),networkError:document.getElementById('network-error')?.textContent,body:document.body.innerText.slice(-2000)})));}catch{}throw error;}finally{for(const app of apps){let timer;try{await Promise.race([app.close(),new Promise((_,reject)=>{timer=setTimeout(()=>reject(Error('Electron no cerró')),10000);})]);}catch{app.process().kill();}finally{clearTimeout(timer);}}for(const c of clients)c.socket.destroy();server.close();fs.rmSync(root,{recursive:true,force:true,maxRetries:5,retryDelay:100});}
}
run().catch(e=>{console.error(e);process.exitCode=1;});
