'use strict';
const {_electron:electron,expect}=require('@playwright/test'),fs=require('node:fs'),os=require('node:os'),path=require('node:path'),net=require('node:net'),{once}=require('node:events');
async function run(){
 const directory=fs.mkdtempSync(path.join(os.tmpdir(),'dreams-metadata-')),clients=new Set(),wire=[],metadata=new Map();let app;
 const server=net.createServer(socket=>{const c={nick:'',buffer:''};clients.add(socket);socket.on('close',()=>clients.delete(socket));socket.on('data',bytes=>{c.buffer+=bytes;let end;while((end=c.buffer.indexOf('\r\n'))>=0){const line=c.buffer.slice(0,end);c.buffer=c.buffer.slice(end+2);wire.push(line);const send=text=>socket.write(text+'\r\n');
 if(line==='CAP LS 302')send(':s CAP * LS :draft/metadata-2 setname account-notify');
 if(line.startsWith('CAP REQ :'))send(':s CAP '+(c.nick||'*')+' ACK :'+line.slice(9));
 if(line.startsWith('NICK '))c.nick=line.slice(5);
 if(line.startsWith('USER ')){send(':s 001 '+c.nick+' :Welcome');send(':s 005 '+c.nick+' PREFIX=(ov)@+ CHANTYPES=# REALNAMELEN=400 :supported');send(':s 900 '+c.nick+' '+c.nick+'!u@host Me :logged in');}
 if(line==='JOIN #test'){send(':'+c.nick+'!u@host JOIN #test');send(':s 353 '+c.nick+' = #test :@'+c.nick);send(':s 366 '+c.nick+' #test :End');}
 if(line==='MODE #test')send(':s 324 '+c.nick+' #test +nt');
 const set=/^METADATA \* SET ([^ ]+)(?: :(.*))?$/.exec(line);if(set){metadata.set(set[1],set[2]||'');send(':s 761 '+c.nick+' '+c.nick+' '+set[1]+' * :'+(set[2]||''));}
 if(line==='METADATA * LIST'){for(const [key,value]of metadata)send(':s 761 '+c.nick+' '+c.nick+' '+key+' * :'+value);send(':s 762 '+c.nick+' :End of metadata');}
 if(line.startsWith('SETNAME :'))send(':'+c.nick+'!u@host '+line);
 if(line.startsWith('WHOIS ')){send(':s 311 '+c.nick+' '+c.nick+' user host * :Nombre de prueba');send(':s 317 '+c.nick+' '+c.nick+' 30 '+Math.floor(Date.now()/1000-3600)+' :seconds idle');send(':s 318 '+c.nick+' '+c.nick+' :End');}
 if(line.startsWith('QUIT'))socket.end();
 }});});server.listen(0,'127.0.0.1');await once(server,'listening');
 async function launch(){app=await electron.launch({args:[...(process.platform==='linux'?['--no-sandbox','--ozone-platform=headless','--disable-gpu']:[]),'--user-data-dir='+directory,...(process.env.DREAMS_BINARY?[]:['.'])],cwd:path.join(__dirname,'..'),...(process.env.DREAMS_BINARY?{executablePath:process.env.DREAMS_BINARY}:{})});const page=await app.firstWindow();await require('./local-irc-fixture').prepare(app,page);return page;}
 try{let page=await launch();const errors=[];page.on('pageerror',e=>errors.push(e.message));await require('./local-irc-fixture').connect(page,{nick:'Me',port:server.address().port,channels:'#test',name:'Metadatos uno'});const id=await page.evaluate(()=>active.id);
 await page.evaluate(()=>window.openDreamsMetadata());const dialog=page.locator('#metadata-dialog');await dialog.getByLabel('Estado',{exact:true}).fill('Disponible');await dialog.getByLabel('Biografía',{exact:true}).fill('Biografía nativa');await dialog.getByRole('button',{name:'Guardar estado y biografía',exact:true}).click();await expect.poll(()=>metadata.get('bio')).toBe('Biografía nativa');
 await dialog.getByLabel('Clave',{exact:true}).fill('custom.note');await dialog.getByLabel('Valor',{exact:true}).fill('Primera red');await dialog.getByRole('button',{name:'Aplicar metadato',exact:true}).click();await expect(dialog).toContainText('confirmado por el servidor');await expect.poll(()=>metadata.get('custom.note')).toBe('Primera red');
 await dialog.getByLabel('Nombre real',{exact:true}).fill('Nombre modificado');await dialog.getByRole('button',{name:'Guardar perfil',exact:true}).click();await expect.poll(()=>wire.includes('SETNAME :Nombre modificado')).toBe(true);await dialog.getByRole('button',{name:'Cerrar',exact:true}).click();
 await page.evaluate(async id=>{config.profiles.push({...config.profiles.find(p=>p.id===id),id:'second-network',name:'Segunda red',publicMetadata:{},autoConnect:false});await persist();await window.dreams.advanced('metadata.set',{network:'second-network',key:'custom.note',value:'Segunda red'});},id);expect(await page.evaluate(async id=>(await window.dreams.advanced('metadata.get',{network:id})).metadata['custom.note'],id)).toBe('Primera red');
 await page.evaluate(id=>window.openDreamsWhois(id,'Me'),id);const whois=page.locator('#whois-profile-dialog');await expect(whois).toContainText('Tiempo conectado');await expect(whois.getByRole('button',{name:'WHOIS',exact:true})).toHaveCount(0);await expect.poll(()=>whois.locator('.whois-summary .profile-photo').evaluate(img=>img.naturalWidth)).toBeGreaterThan(0);expect(await whois.locator('.profile-action-buttons button').count()).toBe(6);await whois.getByRole('button',{name:'Cerrar',exact:true}).click();
 await app.close();app=null;metadata.clear();wire.length=0;page=await launch();await page.evaluate(id=>window.dreams.connect({id}),id);await expect.poll(()=>wire.includes('METADATA * SET custom.note :Primera red')).toBe(true);await expect.poll(()=>wire.includes('METADATA * SET bio :Biografía nativa')).toBe(true);expect(wire.some(line=>line.includes('Segunda red'))).toBe(false);expect(await page.evaluate(async()=>(await window.dreams.load()).profiles.find(p=>p.id==='second-network').publicMetadata['custom.note'])).toBe('Segunda red');expect(errors).toEqual([]);
 console.log('PASS: edición real de perfil/SETNAME, estado y biografía, confirmación IRC, claves personalizadas, aislamiento por red y publicación tras reiniciar; WHOIS nuevo sin acción duplicada.');
 }finally{if(app)await app.close();for(const socket of clients)socket.destroy();server.close();fs.rmSync(directory,{recursive:true,force:true,maxRetries:5,retryDelay:100});}
}
run().catch(e=>{console.error(e);process.exitCode=1;});
