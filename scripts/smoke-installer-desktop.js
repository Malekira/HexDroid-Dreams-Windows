'use strict';
// Real Windows install, verified update download, failed-download recovery and reinstallation.
const{_electron:electron,expect}=require('@playwright/test'),fs=require('node:fs'),os=require('node:os'),path=require('node:path'),http=require('node:http'),crypto=require('node:crypto'),{promisify}=require('node:util'),execFile=promisify(require('node:child_process').execFile);
async function run(){
 if(process.platform!=='win32')throw Error('La prueba del instalador requiere Windows.');
 const root=path.resolve(__dirname,'..'),setup=path.join(root,'dist','installer','DreamsIRC-Setup-x64.exe'),temporary=fs.mkdtempSync(path.join(os.tmpdir(),'dreams-installer-')),installation=path.join(temporary,'DreamsIRC instalado'),data=path.join(temporary,'Datos existentes'),shared=path.join(process.env.APPDATA,'HexDroidDreams-Desktop'),sentinel=path.join(shared,'installer-preservation-test.txt');
 fs.mkdirSync(data,{recursive:true});fs.mkdirSync(shared,{recursive:true});fs.writeFileSync(sentinel,'Conservar datos existentes');fs.writeFileSync(path.join(data,'ignored-users.json'),JSON.stringify({version:1,networks:{'viciochat.org':['ignorednick']}}));fs.writeFileSync(path.join(data,'addon-preservado.mrc'),'alias prueba { echo -a intacto }');
 const bytes=fs.readFileSync(setup),sha512=crypto.createHash('sha512').update(bytes).digest('base64');let bad=true,app;
 const server=http.createServer((request,response)=>{const route=new URL(request.url,'http://localhost').pathname;if(route==='/latest.yml'){const version=bad?'9.9.8':'9.9.9',file=bad?'bad.exe':'setup.exe';response.setHeader('Content-Type','text/yaml');response.end(`version: ${version}\nfiles:\n  - url: ${file}\n    sha512: ${sha512}\n    size: ${bytes.length}\npath: ${file}\nsha512: ${sha512}\nreleaseDate: '2026-01-01T00:00:00.000Z'\n`);}else if(route==='/bad.exe')response.end('corrupt download');else if(route==='/setup.exe'){response.setHeader('Content-Length',bytes.length);response.end(bytes);}else{response.statusCode=404;response.end();}});
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
 const install=async()=>{await execFile(setup,['/S','/D='+installation],{timeout:90000,windowsVerbatimArguments:true});expect(fs.existsSync(path.join(installation,'DreamsIRC.exe'))).toBe(true);expect(fs.existsSync(path.join(installation,'.dreams-installed'))).toBe(true);expect(fs.readFileSync(sentinel,'utf8')).toBe('Conservar datos existentes');};
 try{
  await install();app=await electron.launch({executablePath:path.join(installation,'DreamsIRC.exe'),args:['--user-data-dir='+data]});const page=await app.firstWindow();await page.waitForFunction(()=>window.dreams?.update);expect((await page.evaluate(()=>window.dreams.update('status'))).installed).toBe(true);
  // Only this test overrides the public GitHub provider, with a local fixture.
  await app.evaluate(({app},url)=>{require(require('node:path').join(app.getAppPath(),'node_modules','electron-updater')).autoUpdater.setFeedURL({provider:'generic',url});},'http://127.0.0.1:'+server.address().port+'/');
  await page.evaluate(()=>window.dreams.update('check'));expect((await page.evaluate(()=>window.dreams.update('status'))).phase).toBe('available');await page.evaluate(()=>window.dreams.update('download'));await expect.poll(()=>page.evaluate(async()=>(await window.dreams.update('status')).phase),{timeout:30000}).toBe('error');
  bad=false;await page.evaluate(()=>window.dreams.update('check'));await page.evaluate(()=>window.dreams.update('download'));await expect.poll(()=>page.evaluate(async()=>(await window.dreams.update('status')).phase),{timeout:90000}).toBe('ready');expect((await page.evaluate(()=>window.dreams.update('status'))).version).toBe('9.9.9');
  await app.close();app=null;
  await install();expect(JSON.parse(fs.readFileSync(path.join(data,'ignored-users.json'),'utf8')).networks['viciochat.org']).toEqual(['ignorednick']);expect(fs.readFileSync(path.join(data,'addon-preservado.mrc'),'utf8')).toContain('intacto');
  console.log('PASS: instalación con ruta con espacios, actualización descargada con integridad, rechazo de descarga corrupta, reinicio solo explícito y reinstalación sin borrar datos.');
 }finally{
  if(app)await app.close();server.close();const uninstaller=path.join(installation,'Uninstall DreamsIRC Windows.exe');if(fs.existsSync(uninstaller)){await execFile(uninstaller,['/S'],{timeout:60000});await expect.poll(()=>fs.existsSync(path.join(installation,'.dreams-installed')),{timeout:30000}).toBe(false);expect(fs.readFileSync(sentinel,'utf8')).toBe('Conservar datos existentes');}fs.rmSync(sentinel,{force:true});fs.rmSync(temporary,{recursive:true,force:true,maxRetries:10,retryDelay:500});
 }
}
run().catch(error=>{console.error(error);process.exitCode=1;});
