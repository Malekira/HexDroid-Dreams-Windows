'use strict';
const {_electron:electron,expect}=require('@playwright/test');
const fs=require('node:fs'),os=require('node:os'),path=require('node:path'),net=require('node:net'),crypto=require('node:crypto');
async function run(){
 const directory=fs.mkdtempSync(path.join(os.tmpdir(),'dreams-vicio-')),clients=new Set();let app,peer;
 const server=net.createServer(socket=>{clients.add(socket);peer=socket;socket.setEncoding('utf8');let nick='',buffer='';
  socket.on('close',()=>clients.delete(socket));socket.on('data',data=>{buffer+=data;let at;while((at=buffer.indexOf('\r\n'))>=0){const line=buffer.slice(0,at);buffer=buffer.slice(at+2);const send=text=>socket.write(text+'\r\n');
   if(line==='CAP LS 302')send(':relay CAP * LS :account-notify extended-join');
   if(line.startsWith('CAP REQ :'))send(':relay CAP '+(nick||'*')+' ACK :'+line.slice(9));
   if(line.startsWith('NICK '))nick=line.slice(5);
   if(line.startsWith('USER ')){send(':relay 900 '+nick+' '+nick+'!u@host RegisteredMe :You are logged in');send(':relay 001 '+nick+' :Welcome');send(':relay 005 '+nick+' NETWORK=VicioChat WHOX :supported');}
   if(line==='JOIN #test'){send(':'+nick+'!u@host JOIN #test RegisteredMe :Real name');send(':relay 353 '+nick+' = #test :'+nick+' Alice Guest');send(':relay 366 '+nick+' #test :End');}
   if(/^WHOIS .*Ozuna/i.test(line)){send(':relay 311 '+nick+' Ozuna chatero somos.Todos.Montiel * :Conectados irc Android');send(':relay 312 '+nick+' Ozuna orion.viciochat.org :VicioChat');send(':relay 330 '+nick+' Ozuna Ozuna :Account');send(':relay 318 '+nick+' Ozuna :End');}
   if(line.startsWith('WHO #test')){for(const [user,account]of [[nick,'RegisteredMe'],['Alice','AliceAccount'],['Guest','0']])send(':relay 354 '+nick+' 152 #test u host '+user+' H '+account+' :Real name');send(':relay 315 '+nick+' #test :End');}
  }});
 });
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
 try{
  app=await electron.launch({args:[...(process.platform==='linux'?['--no-sandbox','--ozone-platform=headless','--disable-gpu']:[]),'--user-data-dir='+directory,...(process.env.DREAMS_BINARY?[]:['.'])],cwd:path.join(__dirname,'..'),...(process.env.DREAMS_BINARY?{executablePath:process.env.DREAMS_BINARY}:{})});
  const page=await app.firstWindow();await require('./local-irc-fixture').prepare(app,page);
  await app.evaluate(({app,nativeImage,BrowserWindow})=>{
   BrowserWindow.getAllWindows()[0].setSize(1000,800);global.__avatarUrls=[];
   const image=nativeImage.createFromBitmap(Buffer.alloc(40*40*4,180),{width:40,height:40}).toPNG();
   const {WebClient}=process.mainModule.require(app.getAppPath()+'/src/services/web');WebClient.prototype.request=async url=>{global.__avatarUrls.push(url);return{status:200,body:image};};
  });
  await require('./local-irc-fixture').connect(page,{nick:'Me',port:server.address().port,channels:'#test',name:'Vicio por alias'});
  expect(await page.evaluate(()=>appVersion)).toBe('3.9.1');
  await expect.poll(()=>page.evaluate(()=>network(active.id).userStates?.me?.account),{timeout:15000}).toBe('RegisteredMe');
  await expect.poll(()=>page.evaluate(()=>!!network(active.id).avatars?.me),{timeout:20000}).toBe(true);
  await expect.poll(()=>page.evaluate(()=>!!network(active.id).avatars?.alice),{timeout:20000}).toBe(true);
  const urls=await app.evaluate(()=>global.__avatarUrls),hash=account=>crypto.createHash('md5').update(account.toLowerCase()).digest('hex');
  for(const account of ['RegisteredMe','AliceAccount'])expect(urls.some(url=>url.startsWith('https://www.viciochat.org/auth/assets/uploads/users/'+hash(account)+'?v='))).toBe(true);
  expect(urls.some(url=>url.includes('chateagratis.net'))).toBe(false);expect(await page.evaluate(()=>network(active.id).avatars?.guest)).toBeUndefined();
  await page.evaluate(()=>{choose(active.id,'*');window.openDreamsWhois(active.id,'Ozuna');});
  await expect(page.locator('#whois-profile-dialog .profile-photo-button img')).toBeVisible({timeout:20000});
  await expect.poll(async()=>(await app.evaluate(()=>global.__avatarUrls)).some(url=>url.includes('/3467ed75a0a0066738fb90d09be0c12f?')),{timeout:20000}).toBe(true);
  await expect(page.locator('#whois-profile-dialog .profile-photo-button img')).toHaveAttribute('src',/^data:image\/png/,{timeout:20000});
  await page.locator('#whois-profile-dialog').getByRole('button',{name:'Cerrar',exact:true}).click();
  peer.write(':Me!u@host NICK :NoToy\r\n');
  await expect.poll(()=>page.evaluate(()=>network(active.id).nick)).toBe('NoToy');
  await expect.poll(()=>page.evaluate(()=>!!avatarFor(active.id,'NoToy')),{timeout:15000}).toBe(true);
  peer.write(':NoToy!u@host ACCOUNT *\r\n');
  await expect.poll(()=>page.evaluate(()=>avatarFor(active.id,'NoToy'))).toBe(null);
  console.log('PASS: cuenta confirmada antes de 001, Vicio detectado por NETWORK sobre un alias, fotos propias y WHOX por cuenta, cambio de nick y retirada al cerrar sesión.');
 }finally{if(app)await app.close();for(const socket of clients)socket.destroy();server.close();fs.rmSync(directory,{recursive:true,force:true,maxRetries:5,retryDelay:100});}
}
run().catch(error=>{console.error(error);process.exitCode=1;});
