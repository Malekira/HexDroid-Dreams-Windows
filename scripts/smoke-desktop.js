'use strict';
// Runs the actual Electron app and IPC against a local IRC server.
const { _electron: electron, expect } = require('@playwright/test');
const net = require('node:net');
const tls = require('node:tls');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { once } = require('node:events');
const { spawn } = require('node:child_process');
async function closeApplication(application){
  let timer;
  // Drain the same preference queue used by the real UI before ending a scenario.
  for(const page of application.windows())if(!page.isClosed())try{await Promise.race([page.evaluate(async()=>{if(typeof saveQueue!=='undefined')await saveQueue.catch(()=>{});}),new Promise(resolve=>{const timeout=setTimeout(resolve,3000);timeout.unref();})]);}catch{}
  try{await Promise.race([application.close(),new Promise((_,reject)=>{timer=setTimeout(()=>reject(new Error('Electron no terminó en 10 segundos.')),10000);})]);}
  catch(error){
    try{console.error(await Promise.race([application.evaluate(({app,BrowserWindow})=>({quittingProfile:app.getPath('userData'),windows:BrowserWindow.getAllWindows().length,log:process.mainModule.require('node:fs').readFileSync(process.mainModule.require('node:path').join(app.getPath('userData'),'startup.log'),'utf8')})),new Promise(resolve=>{const timeout=setTimeout(()=>resolve('El proceso no respondió al diagnóstico de cierre.'),2000);timeout.unref();})]));}catch{}
    if(process.platform==='win32'){const killer=spawn('taskkill',['/PID',String(application.process().pid),'/T','/F'],{stdio:'ignore'});await once(killer,'exit');}else application.process().kill();throw error;
  }finally{clearTimeout(timer);}
}
async function run() {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'dreams-desktop-'));
  const sockets = new Set(), received = [];
  const server = net.createServer(socket => {
    let avatar='',roomBan=true;sockets.add(socket); socket.on('close', () => sockets.delete(socket)); socket.setEncoding('utf8'); let buffer = '';
    socket.on('data', data => {
      buffer += data; let i;
      while ((i = buffer.indexOf('\r\n')) >= 0) {
        const line = buffer.slice(0, i); buffer = buffer.slice(i + 2); received.push(line);
        if(line==='CAP LS 302')socket.write(':local CAP * LS :batch draft/metadata-2 standard-replies extended-join\r\n');
        if(line.startsWith('CAP REQ :'))socket.write(':local CAP Dreamer ACK :'+line.slice(9)+'\r\n');
        if(line.startsWith('METADATA * SET avatar')){avatar=line.includes(' :')?line.split(' :')[1]:'';socket.write(':local METADATA Dreamer avatar * :'+avatar+'\r\n');}
        if(line==='METADATA * GET avatar')socket.write(':local 761 Dreamer Dreamer avatar * :'+avatar+'\r\n');
        if(line.startsWith('ISON '))socket.write(':local 303 Dreamer :'+line.slice(5)+'\r\n');
        if(line.startsWith('USERHOST '))socket.write(':local 302 Dreamer :'+line.slice(9).split(' ').map(nick=>nick+'=+ident@host').join(' ')+'\r\n');
        if(line.startsWith('MONITOR + '))socket.write(':local 730 Dreamer :'+line.slice(10).split(',').map(nick=>nick+'!ident@host').join(',')+'\r\n');
        if (line.startsWith('USER ')) socket.write(':local 001 Dreamer :Welcome\r\n:local 900 Dreamer Dreamer!u@local Dreamer :logged in\r\n:local 330 Dreamer Alice Alice :logged in\r\n:local 005 Dreamer MONITOR=100 TOPICLEN=300 :supported\r\nPING :desktop-test\r\n');
        if (line === 'JOIN #dreams') socket.write(':Dreamer!u@local JOIN :#dreams\r\n:local 332 Dreamer #dreams :Topic de prueba\r\n:local 353 Dreamer = #dreams :Dreamer!u@local @Alice!ident@host\r\n:Alice!u@local PRIVMSG #dreams :Desktop IPC works\r\n');
        if (line === 'LIST') socket.write(':local 321 Dreamer Channel :Users Name\r\n:local 322 Dreamer #zeta 100 :\x0304Popular\x0f\r\n:local 322 Dreamer #alpha 3 :Small room\r\n:local 323 Dreamer :End of LIST\r\n');
        if(line==='TOPIC #dreams')socket.write(':local 332 Dreamer #dreams :Topic de prueba\r\n');
        if(line.startsWith('TOPIC #dreams :'))socket.write(':Dreamer!u@local '+line+'\r\n');
        if (line === 'MODE #dreams') socket.write(':local 324 Dreamer #dreams +nt\r\n');
        if(line==='MODE #dreams +b')socket.write((roomBan?':local 367 Dreamer #dreams *!*@bad.host Oper!ident@staff.host 1700000000\r\n':'')+':local 368 Dreamer #dreams :End of ban list\r\n');
        if(line==='MODE #dreams -b *!*@bad.host'){roomBan=false;socket.write(':Dreamer!u@local MODE #dreams -b *!*@bad.host\r\n');}

        if (line === 'WHOIS Absent Absent') socket.write(':local 401 Dreamer Absent :No such nick\r\n');
        if (line.startsWith('AWAY :'))socket.write(':local 306 Dreamer :You have been marked away\r\n');
        if (line==='AWAY')socket.write(':local 305 Dreamer :You are no longer away\r\n');
        if (line === 'WHO Alice') socket.write(':local 352 Dreamer #dreams ident host local Alice H :0 Alice WHO result\r\n:local 315 Dreamer Alice :End of WHO\r\n');
        if (line === 'WHOIS Alice' || line === 'WHOIS Alice Alice') socket.write(':local 311 Dreamer Alice user host * :\x02\x0313Alice Test\x0f\r\n:local 317 Dreamer Alice 125 123456 :seconds idle\r\n:local 318 Dreamer Alice :End of WHOIS\r\n');
        if (line.startsWith('PART #dreams')) socket.write(':Dreamer!u@local PART #dreams :bye\r\n');
      }
    });
  });
  server.listen(0, '127.0.0.1'); await once(server, 'listening');
  const tlsLines=[];
  const tlsServer=tls.createServer({key:fs.readFileSync(path.join(__dirname,'../test/fixtures/server.key')),cert:fs.readFileSync(path.join(__dirname,'../test/fixtures/server.crt'))},socket=>{sockets.add(socket);socket.on('close',()=>sockets.delete(socket));let buffer='';socket.on('data',data=>{buffer+=data;let at;while((at=buffer.indexOf('\r\n'))>=0){const line=buffer.slice(0,at);buffer=buffer.slice(at+2);tlsLines.push(line);if(line.startsWith('USER '))socket.write(':tls 001 TLSNick :Welcome over approved TLS\r\n');}});});
  tlsServer.on('tlsClientError',()=>{});tlsServer.listen(0,'127.0.0.1');await once(tlsServer,'listening');
  const profileDirectory = path.join(root,'profile');
  const args = [...(process.platform === 'linux' ? ['--no-sandbox','--ozone-platform=headless','--disable-gpu'] : []), '--user-data-dir=' + profileDirectory, ...(process.env.DREAMS_BINARY?[]:['.'])];
  const env = { ...process.env, XDG_CONFIG_HOME: root, XDG_CACHE_HOME: path.join(root, 'cache') };
  // On Windows, isolate userData too, without modifying the production application.
  if (process.platform === 'win32') env.APPDATA = root;
  let app;
  try {
    console.log('Prueba Electron: '+(process.env.DREAMS_BINARY?'ejecutable empaquetado':'código fuente')+' · abrir');
    app = await electron.launch({ args, env, timeout:20000, ...(process.env.DREAMS_BINARY?{executablePath:process.env.DREAMS_BINARY}:{}) }); let page = await app.firstWindow({timeout:20000});
    // Ozone headless reports a 1px display; exercise the desktop suite at a desktop size.
    if(process.platform==='linux')await app.evaluate(({BrowserWindow})=>BrowserWindow.getAllWindows()[0].setSize(1000,800));
    await app.evaluate(({Notification,shell})=>{Notification.isSupported=()=>false;global.__notifyBeeps=0;shell.beep=()=>global.__notifyBeeps++;});
    const rendererErrors = []; page.on('pageerror', e => rendererErrors.push(e.message));
    await page.waitForLoadState('load');await page.waitForFunction(()=>window.dreamsUIReady===true);await page.bringToFront();
    await expect(page.locator('#conversation-title')).toHaveText('Bienvenido a DreamsIRC Windows');
    await expect(page.locator('#network-select')).toHaveValue('');await page.locator('#network-select').selectOption('__add_network__');await expect(page.locator('#network-dialog')).toBeVisible();await page.locator('#network-dialog [data-close="network-dialog"]').first().click();await expect(page.locator('#network-select')).toHaveValue('');await page.locator('#network-select').selectOption('__add_network__');await expect(page.locator('#network-dialog')).toBeVisible();await page.locator('#network-dialog [data-close="network-dialog"]').first().click();
    // Native fullscreen requires a window manager; verify the actual Windows executable.
    if(process.platform==='win32'){
    console.log('Prueba Electron: F11 nativo y marca solo en pantalla completa');
    const beforeFullscreen=await app.evaluate(({BrowserWindow})=>{const {width,height}=BrowserWindow.getAllWindows()[0].getBounds();return {width,height};});
    await expect(page.locator('.brand-title')).toBeHidden();
    await page.keyboard.press('F11');
    await expect.poll(()=>app.evaluate(({BrowserWindow})=>BrowserWindow.getAllWindows()[0].isFullScreen())).toBe(true);
    await expect(page.locator('.brand-title')).toBeVisible();
    await page.keyboard.press('F11');
    await expect.poll(()=>app.evaluate(({BrowserWindow})=>BrowserWindow.getAllWindows()[0].isFullScreen())).toBe(false);
    await expect(page.locator('.brand-title')).toBeHidden();

    }
    await page.keyboard.press('Control+n');
    await page.locator('#profile-name').fill('Servidor de prueba'); await page.locator('#profile-host').fill('127.0.0.1');await expect(page.locator('#profile-host')).toHaveValue('127.0.0.1');
    await page.locator('#profile-port').fill(String(server.address().port)); await page.locator('#profile-tls').uncheck();
    await page.locator('#profile-nick').fill('Dreamer'); await page.locator('#profile-channels').fill('#dreams');
    await page.getByRole('button', { name: 'Guardar y conectar', exact: true }).click();
    await expect(page.locator('#messages .message-text')).toHaveText('Desktop IPC works');
    await page.locator('#message-input').fill('borrador de foco');await page.evaluate(()=>document.activeElement.blur());await page.locator('.mdi-active .mdi-title').click();await expect(page.locator('#message-input')).toBeFocused();await expect(page.locator('#message-input')).toHaveValue('borrador de foco');await page.locator('#message-input').fill('');
    await expect(page.getByRole('button', { name: '@Alice', exact: true })).toBeVisible();
    await expect(page.locator('#channel-modes')).toHaveText('+nt');
    console.log('Prueba Electron: dado de seis lados y menú ortográfico nativo');
    await page.locator('#message-input').fill('/dice');await page.locator('#message-input').press('Enter');await expect.poll(()=>received.some(line=>/^PRIVMSG #dreams :\x01ACTION lanza un dado de 6 lados y obtiene [1-6] 🎲\x01$/.test(line))).toBe(true);
    const spelling=await app.evaluate(({BrowserWindow,Menu})=>{const win=BrowserWindow.getAllWindows()[0],wc=win.webContents,build=Menu.buildFromTemplate,replace=wc.replaceMisspelling;let items,replacement;try{Menu.buildFromTemplate=template=>({popup:()=>{items=template;}});wc.replaceMisspelling=word=>replacement=word;wc.emit('context-menu',{}, {isEditable:true,misspelledWord:'holaa',dictionarySuggestions:['hola']});items.find(item=>item.label==='hola').click();return{replacement,paste:items.some(item=>item.role==='paste')};}finally{Menu.buildFromTemplate=build;wc.replaceMisspelling=replace;}});expect(spelling).toEqual({replacement:'hola',paste:true});
    console.log('Prueba Electron: comandos de MeMo sin formato en MSG y PV');
    await page.evaluate(()=>{window.__memoSettings={...config.settings};config.settings.composerBold=true;config.settings.composerColor=6;applySettings();});await page.locator('#message-input').fill('/msg memo read 7');await page.locator('#message-input').press('Enter');await expect.poll(()=>received.includes('PRIVMSG memo :read 7')).toBe(true);await page.evaluate(()=>choose(config.profiles[0].id,'MeMo'));await page.locator('#message-input').fill('read last');await page.locator('#message-input').press('Enter');await expect.poll(()=>received.includes('PRIVMSG MeMo :read last')).toBe(true);await page.evaluate(()=>{config.settings=window.__memoSettings;applySettings();choose(config.profiles[0].id,'#dreams');});

    console.log('Prueba Electron: IPVirtual sin formato en MSG y PV');
    await page.evaluate(()=>{window.__ipvSettings={...config.settings};config.settings.composerBold=true;config.settings.composerColor=6;applySettings();});
    await page.locator('#message-input').fill('/msg IPVirtual help');await page.locator('#message-input').press('Enter');await expect.poll(()=>received.includes('PRIVMSG IPVirtual :help')).toBe(true);
    await page.evaluate(()=>choose(config.profiles[0].id,'IPVirtual'));await page.locator('#message-input').fill('request my.vhost');await page.locator('#message-input').press('Enter');await expect.poll(()=>received.includes('PRIVMSG IPVirtual :request my.vhost')).toBe(true);await page.evaluate(()=>{config.settings=window.__ipvSettings;applySettings();choose(config.profiles[0].id,'#dreams');});
    console.log('Prueba Electron: búsqueda resaltada sin filtrar mensajes ni cambiar borradores');
    const messageCount=await page.locator('#messages .message').count();await page.locator('#message-input').fill('native draft');await page.keyboard.press('Control+f');await page.locator('#message-search').fill('Desktop IPC works');await expect(page.locator('#messages mark.chat-match')).toHaveCount(1);await expect(page.locator('#messages .message')).toHaveCount(messageCount);await page.keyboard.press('Escape');await expect(page.locator('#message-input')).toHaveValue('native draft');await page.locator('#message-input').fill('');
    console.log('Prueba Electron: VALIDATE largo desde Status, sin cortar ni dividir');
    const longStatusToken='eyJ'+('Test_9-'.repeat(1800));await page.evaluate(()=>choose(config.profiles[0].id,'*'));await page.locator('#message-input').fill('/raw VALIDATE '+longStatusToken);await page.locator('#message-input').press('Enter');await expect.poll(()=>received.filter(line=>line.startsWith('VALIDATE '))).toEqual(['VALIDATE '+longStatusToken]);await expect(page.locator('#message-input')).toHaveValue('');await page.getByRole('button',{name:'Sala #dreams',exact:true}).click();
    await expect.poll(()=>received.some(line=>line.startsWith('METADATA * SET avatar :https://chat-avatars.chateagratis.net/avatar/Chat/Dreamer.png?v='))).toBe(true);
    const beforeHidden=await page.locator('#messages').evaluate(n=>n.clientHeight);
    await page.getByRole('button',{name:'Ocultar topic',exact:true}).click();
    await expect(page.locator('#conversation-subtitle')).toBeHidden();
    await expect.poll(()=>page.locator('#messages').evaluate(n=>n.clientHeight)).toBeGreaterThan(beforeHidden);
    await page.getByRole('button',{name:'Mostrar topic',exact:true}).click();
    await page.getByRole('separator',{name:'Altura del topic',exact:true}).focus();await page.keyboard.press('Home');
    await expect(page.locator('#conversation-subtitle')).toHaveCSS('height','17px');
    await page.evaluate(()=>window.openDreamsNotify());
    await page.getByRole('textbox',{name:'Nick para Contactos',exact:true}).fill('Alice');await page.locator('#notify-dialog').getByRole('button',{name:'Añadir',exact:true}).click();
    // Automatic ISON/WHO waits behind room entry and foreground input.
    await expect(page.locator('#notify-list')).toContainText('En línea',{timeout:15000});
    await page.getByRole('checkbox',{name:'Mostrar eventos en Eventos',exact:true}).check();

    const notifyWhoisBefore=received.filter(line=>line.startsWith('WHOIS ')).length;await page.locator('#notify-list').getByRole('button',{name:'Alice',exact:true}).click();await expect(page.locator('#user-profile')).toBeVisible();await expect(page.locator('#user-profile h3')).toHaveText('Alice');expect(received.filter(line=>line.startsWith('WHOIS ')).length).toBe(notifyWhoisBefore);await page.evaluate(()=>window.openDreamsNotify());

    await expect(page.getByRole('button',{name:'Contactos Alice en línea',exact:true})).toBeVisible();
    expect(await app.evaluate(()=>global.__notifyBeeps)).toBe(0);
    for(const socket of sockets)socket.write(':local 731 Dreamer :Alice\r\n');
    await expect(page.locator('#notify-list')).toContainText('Desconectado');
    await expect(page.getByRole('button',{name:'Contactos Alice en línea',exact:true})).toHaveCount(0);
    await expect.poll(()=>app.evaluate(()=>global.__notifyBeeps)).toBe(1);
    expect(await page.evaluate(()=>conversation(config.profiles[0].id,'*notify*').messages.some(m=>m.text.includes('Alice (ident@host) se desconectó')))).toBe(true);

    await page.getByRole('button',{name:'Cerrar Contactos',exact:true}).click();
    await page.getByRole('button',{name:'Registro Eventos *notify*',exact:true}).click();await expect(page.locator('#conversation-title')).toHaveText('Eventos');await expect(page.locator('#message-input')).toBeDisabled();await expect(page.locator('#messages')).toContainText('Alice (ident@host) se desconectó');await page.evaluate(()=>choose(config.profiles[0].id,'#dreams'));

    await page.evaluate(()=>window.openDreamsNotify());
    await page.locator('#notify-list .notify-row').filter({hasText:'Alice'}).getByRole('button',{name:'WHOIS',exact:true}).click();
    await expect(page.locator('#whois-profile-dialog')).toContainText('Alice Test');
    await expect(page.locator('#whois-profile-dialog')).toContainText('0 h 2 min 5 s');
    await expect(page.locator('#whois-profile-dialog')).toContainText('Conectado desde');await expect(page.locator('#whois-profile-dialog')).toContainText('Tiempo conectado');
    await page.locator('#whois-profile-dialog .dialog-header').getByRole('button',{name:'Cerrar',exact:true}).click();


    for(const socket of sockets)socket.write(':local 332 Dreamer #dreams :\x02\x0302Bienvenidos\x0f al canal \x0304Chat\x0f 🦆\r\n');
    await expect(page.locator('#conversation-subtitle')).toHaveText('Bienvenidos al canal Chat 🦆');
    await expect(page.locator('#conversation-subtitle span').filter({hasText:/^Bienvenidos$/})).toHaveCSS('font-weight','700');
    await page.getByLabel('Estilos de escritura',{exact:true}).click();
    await page.getByRole('button',{name:'Abrir emojis',exact:true}).click();
    await page.getByRole('button',{name:'Insertar 🦆',exact:true}).click();
    await expect(page.locator('#message-input')).toHaveValue('🦆');
    await page.locator('#message-input').fill('');

    await page.locator('#message-input').fill('Desktop sent a message'); await page.locator('#message-input').press('Enter');
    await expect.poll(() => received.includes('PRIVMSG #dreams :Desktop sent a message')).toBe(true);
    await expect.poll(() => received.includes('PONG :desktop-test')).toBe(true);
    await page.locator('#message-input').fill('draft in channel');
    await page.getByRole('button',{name:'@Alice',exact:true}).dblclick();
    await expect(page.getByRole('button',{name:'Privado Alice',exact:true})).toBeVisible();
    await expect(page.getByRole('button',{name:'Privado Alice',exact:true})).toHaveCount(1);
    await page.locator('#message-input').fill('draft in private');
    await page.getByRole('button',{name:'Sala #dreams',exact:true}).click();
    await expect(page.locator('#message-input')).toHaveValue('draft in channel');
    await page.getByRole('button',{name:'Privado Alice',exact:true}).click();
    await expect(page.locator('#message-input')).toHaveValue('draft in private');
    await page.getByRole('button',{name:'Privado Alice',exact:true}).click({button:'right'});
    await page.getByRole('menuitem',{name:'WHOIS',exact:true}).click();
    await expect.poll(() => received.includes('WHOIS Alice Alice')).toBe(true);
    await expect(page.getByRole('button',{name:'Privado Alice',exact:true})).toHaveAttribute('aria-current','true');
    await expect(page.locator('#whois-profile-dialog')).toContainText('Alice Test');
    await page.locator('#whois-profile-dialog .dialog-header').getByRole('button',{name:'Cerrar',exact:true}).click();
    await page.getByRole('button',{name:'Consulta *consultas*',exact:true}).click();
    await expect(page.locator('#messages')).toContainText('Alice Test');
    await expect(page.getByRole('button',{name:'Consulta *consultas*',exact:true})).toBeVisible();
    await page.locator('#message-input').fill('/who Alice');await page.locator('#message-input').press('Enter');
    await expect(page.locator('#messages')).toContainText('Alice WHO result');
    await page.locator('#message-input').fill('/whois Absent');await page.locator('#message-input').press('Enter');
    await expect(page.locator('#whois-profile-dialog')).toContainText('El usuario no está conectado.');
    await page.locator('#whois-profile-dialog .dialog-header').getByRole('button',{name:'Cerrar',exact:true}).click();

    for(const socket of sockets)socket.write(':Alice!ident@host NICK :Alicia\r\n');
    await page.getByRole('button',{name:'Sala #dreams',exact:true}).click();
    await expect(page.getByRole('button',{name:'@Alicia',exact:true})).toBeVisible();
    await expect(page.getByRole('button',{name:'Contactos Alicia en línea',exact:true})).toBeVisible();
    await expect(page.locator('#messages .event-nick-change').last()).toContainText('Alice → Alicia');
    await expect(page.getByRole('button',{name:'@Alice',exact:true})).toHaveCount(0);
    for(const socket of sockets)socket.write(':Alicia!ident@host NICK :Alice\r\n');
    await expect(page.getByRole('button',{name:'@Alice',exact:true})).toBeVisible();
    for(const socket of sockets)socket.write(':CloneNick!other@host JOIN :#dreams\r\n');
    await expect(page.locator('#messages .event-clones')).toContainText('Alice, CloneNick');
    await page.getByRole('button',{name:'Abrir configuración',exact:true}).click();await page.getByRole('button',{name:'Paneles',exact:true}).click();await page.getByRole('combobox',{name:'Vista de eventos de sala',exact:true}).selectOption('split');await page.getByRole('button',{name:'Listo',exact:true}).click();
    await expect(page.locator('#channel-events .event-clones')).toContainText('Alice, CloneNick');
    await expect(page.locator('#messages .event-clones')).toHaveCount(0);
    const split=page.getByRole('separator',{name:'Altura de eventos de sala',exact:true});await split.focus();await page.keyboard.press('Home');
    await expect.poll(()=>page.evaluate(async()=>(await window.dreams.load()).settings.eventsPanePercent)).toBe(12);
    await page.getByRole('button',{name:'Abrir configuración',exact:true}).click();await page.getByRole('button',{name:'Paneles',exact:true}).click();await page.getByRole('combobox',{name:'Vista de eventos de sala',exact:true}).selectOption('unified');await page.getByRole('button',{name:'Listo',exact:true}).click();
    for(const socket of sockets)socket.write(':CloneNick!other@host PART #dreams :bye\r\n');
    await page.locator('#message-input').fill('first line\nsecond line'); await page.locator('#message-input').press('Enter');
    await expect.poll(() => received.includes('PRIVMSG #dreams :first line') && received.includes('PRIVMSG #dreams :second line')).toBe(true);
    await page.getByRole('separator',{name:'Ancho de usuarios'}).focus(); await page.keyboard.press('End');
    await page.getByRole('button', { name: 'Ocultar usuarios', exact: true }).click();
    await page.getByRole('separator', { name: 'Ancho de conversaciones' }).focus(); await page.keyboard.press('End');
    await page.getByRole('button', { name: 'Cerrar nodo #dreams', exact: true }).click();
    await expect(page.getByRole('button',{name:'Sala #dreams',exact:true})).toHaveCount(0);
    await expect.poll(() => received.some(line => line.startsWith('PART #dreams'))).toBe(true);
    await page.getByRole('button',{name:'Salas',exact:true}).click();await page.getByRole('menuitem',{name:'Listado de salas',exact:true}).click();
    await page.locator('#join-channel').fill('#dreams'); await page.locator('#join-form button[type=submit]').click();
    await expect(page.locator('#messages .message-text').last()).toHaveText('Desktop IPC works');await expect(page.locator('#messages')).toContainText('first line');await expect(page.locator('#messages .message-text').filter({hasText:/^Desktop IPC works$/})).toHaveCount(2);
    await page.locator('#message-input').fill('borrador de foco');await page.evaluate(()=>document.activeElement.blur());await page.locator('.mdi-active .mdi-title').click();await expect(page.locator('#message-input')).toBeFocused();await expect(page.locator('#message-input')).toHaveValue('borrador de foco');await page.locator('#message-input').fill('');
    console.log('Prueba Electron: formato permanente sin códigos en el editor');
    await page.getByLabel('Estilos de escritura',{exact:true}).click();
    if(!await page.locator('.composer-styles').getAttribute('open').then(v=>v!==null))await page.getByLabel('Estilos de escritura',{exact:true}).click();
    await page.getByRole('button',{name:'Negrita',exact:true}).click();
    await page.getByRole('button',{name:'Color IRC',exact:true}).click();
    await page.getByRole('menuitem',{name:'Color 13',exact:true}).click();
    for(const text of ['persistent format one','persistent format two']){
      await page.locator('#message-input').fill(text);
      await expect(page.locator('#message-input')).toHaveValue(text);
      await page.locator('#message-input').press('Enter');
      await expect.poll(()=>received.includes('PRIVMSG #dreams :\x02\x0313'+text+'\x0f')).toBe(true);
      await expect(page.locator('#messages .message-text span').filter({hasText:text})).toHaveCSS('font-weight','700');
    }
    if(!await page.locator('.composer-styles').getAttribute('open').then(v=>v!==null))await page.getByLabel('Estilos de escritura',{exact:true}).click();
    await page.getByRole('button',{name:'Negrita',exact:true}).click();
    await page.getByRole('button',{name:'Color IRC',exact:true}).click();
    await page.getByRole('menuitem',{name:'Sin color',exact:true}).click();
    console.log('Prueba Electron: diccionario, nick completion y minimización');
    await page.getByRole('button',{name:'Abrir configuración',exact:true}).click();await page.getByRole('button',{name:'Nick completion',exact:true}).click();await page.getByRole('checkbox',{name:'Personalizar nick completion',exact:true}).check();await expect.poll(()=>page.evaluate(async()=>(await window.dreams.load()).settings.nickCompletion.enabled)).toBe(true);await page.getByRole('button',{name:'Listo',exact:true}).click();
    await page.evaluate(async()=>{config.settings.dictionaryEnabled=true;config.settings.dictionary=[{from:'XDD',to:'😂',enabled:true,matchCase:false}];config.settings.nickCompletion={enabled:true,template:'👋 {nick} 💜',color:'#123abc',bold:true};await persist();});
    console.log('Prueba Electron: intercambio de diccionario e invitación en la red activa');
    const dictionaryFile=path.join(root,'dictionary.json');
    await app.evaluate(({dialog},file)=>{global.__dictionarySave=dialog.showSaveDialog;global.__dictionaryOpen=dialog.showOpenDialog;dialog.showSaveDialog=async()=>({canceled:false,filePath:file});dialog.showOpenDialog=async()=>({canceled:false,filePaths:[file]});},dictionaryFile);
    try{
      await page.evaluate(()=>window.dreams.advanced('dictionary.export',{}));expect(JSON.parse(fs.readFileSync(dictionaryFile,'utf8')).entries[0].from).toBe('XDD');
      await page.evaluate(async()=>{config.settings.dictionary=[];await persist();const result=await window.dreams.advanced('dictionary.import',{});config.settings.dictionary=result.dictionary;});
      expect(await page.evaluate(async()=>(await window.dreams.load()).settings.dictionary[0].to)).toBe('😂');
    }finally{await app.evaluate(({dialog})=>{dialog.showSaveDialog=global.__dictionarySave;dialog.showOpenDialog=global.__dictionaryOpen;});}
    await page.evaluate(()=>window.dreams.advanced('user.invite',{network:active.id,nick:'Alice',channel:'#dreams'}));await expect.poll(()=>received.includes('INVITE Alice #dreams')).toBe(true);
    await page.locator('#message-input').fill('XDD ');await expect(page.locator('#message-input')).toHaveValue('😂 ');await page.locator('#message-input').press('Enter');await expect.poll(()=>received.includes('PRIVMSG #dreams :😂 ')).toBe(true);
    await page.locator('#message-input').fill('Al');await page.locator('#message-input').press('Tab');await expect(page.locator('#message-input')).toHaveValue('👋 Alice 💜 ');await page.getByRole('button',{name:'Minimizar ventana #dreams',exact:true}).click();await page.getByRole('button',{name:'Restaurar conversación #dreams',exact:true}).click();await expect(page.locator('#message-input')).toHaveValue('👋 Alice 💜 ');await page.locator('#message-input').press('Enter');await expect.poll(()=>received.includes('PRIVMSG #dreams :\x0f\x02\x0302👋 Alice 💜\x0f ')).toBe(true);
    await page.evaluate(async()=>{config.settings.nickCompletion={enabled:true,template:'✨ {nick} 💜',colorMode:'rainbow',color:'#db0abf'};await persist();});await page.locator('#message-input').fill('Al');await page.locator('#message-input').press('Tab');await page.locator('#message-input').press('Enter');
    const legacyPlain=text=>text.replace(/\x03\d{1,2}(?:,\d{1,2})?/g,'').replace(/[\x02\x0f\x1d\x1f]/g,'');await expect.poll(()=>received.some(line=>legacyPlain(line)==='PRIVMSG #dreams :✨ Alice 💜 ')).toBe(true);const rainbowWire=received.find(line=>legacyPlain(line)==='PRIVMSG #dreams :✨ Alice 💜 ');expect(rainbowWire).not.toContain('\x04');expect(rainbowWire).not.toContain('db0abf');expect(new Set([...rainbowWire.matchAll(/\x03(\d{2})/g)].map(m=>m[1])).size).toBeGreaterThan(3);
    await page.evaluate(async()=>{config.settings.dictionary=[];config.settings.nickCompletion={enabled:false,template:'{nick}'};await persist();});
    console.log('Prueba Electron: Autoaway y retorno automático');
    await app.evaluate(({powerMonitor})=>{global.__testIdleSeconds=120;powerMonitor.getSystemIdleTime=()=>global.__testIdleSeconds;});
    await page.evaluate(async()=>{config.settings.autoAwayEnabled=true;config.settings.autoAwayMinutes=1;config.settings.autoAwayMessage='Autoaway de prueba';config.settings.autoAwayReturn=true;await persist();});
    await expect.poll(()=>received.includes('AWAY :Autoaway de prueba')).toBe(true);
    await app.evaluate(()=>{global.__testIdleSeconds=0;});
    await page.locator('#message-input').fill('Volví del Autoaway');await page.locator('#message-input').press('Enter');
    await expect.poll(()=>received.includes('AWAY')).toBe(true);
    await page.evaluate(async()=>{config.settings.autoAwayEnabled=false;await persist();});
    if(process.platform==='win32'){
      expect(await app.evaluate(({globalShortcut})=>globalShortcut.isRegistered('CommandOrControl+Shift+Z'))).toBe(true);
      await page.keyboard.press('Control+Shift+Z');await expect.poll(()=>app.evaluate(({BrowserWindow})=>BrowserWindow.getAllWindows()[0].isVisible())).toBe(false);
      await app.evaluate(({BrowserWindow})=>{const win=BrowserWindow.getAllWindows()[0];win.show();win.focus();});
    }
    console.log('Prueba Electron: importar y exportar un tema validado');
    const themeFile=path.join(root,'fixture-theme.json');
    await app.evaluate(({dialog},file)=>{dialog.showSaveDialog=async()=>({canceled:false,filePath:file});dialog.showOpenDialog=async()=>({canceled:false,filePaths:[file]});},themeFile);
    const exportedTheme=await page.evaluate(()=>window.dreams.advanced('theme.export',{name:'Fixture Theme',settings:{theme:'violet',roomAppearance:{background:'#ffffff',inputText:'#123456'},nickBold:false}}));expect(exportedTheme.error).toBeUndefined();expect(JSON.parse(fs.readFileSync(themeFile,'utf8')).format).toBe('hexdreams-theme');
    const importedTheme=await page.evaluate(()=>window.dreams.advanced('theme.import'));expect(importedTheme.error).toBeUndefined();expect(importedTheme.theme.settings.roomAppearance.inputText).toBe('#123456');expect(importedTheme.theme.settings.nickBold).toBe(false);
    console.log('Prueba Electron: importar script, permisos automáticos y ayuda');
    const fixture=path.join(root,'desktop.hex');fs.writeFileSync(fixture,'alias desktophello { msg $buffer scripted desktop transmission }');
    await app.evaluate(({dialog},file)=>{dialog.showOpenDialog=async()=>({canceled:false,filePaths:[file]});dialog.showMessageBox=async()=>({response:1});},fixture);
    const scriptImport=await page.evaluate(()=>window.dreams.advanced('script.import'));
    expect(scriptImport.error).toBeUndefined();expect(typeof scriptImport.id).toBe('string');
    expect((await page.evaluate(()=>window.dreams.advanced('script.commands'))).some(c=>c.name==='desktophello')).toBe(true);
    const scriptConfigure=await page.evaluate(id=>window.dreams.advanced('script.configure',{id,enabled:true,permissions:['send'],domains:[]}),scriptImport.id);
    expect(scriptConfigure.error).toBeUndefined();
    const scriptHelp=await page.evaluate(id=>window.dreams.advanced('script.help',{id}),scriptImport.id);
    expect(scriptHelp.commands.some(c=>c.name==='desktophello'&&c.description)).toBe(true);
    const available=await page.evaluate(()=>window.dreams.advanced('script.commands'));
    expect(available.some(c=>c.name==='desktophello')).toBe(true);
    await page.locator('#message-input').fill('/desktop');
    await expect(page.locator('#composer-suggestions')).toContainText('/desktophello');

    await page.locator('#message-input').fill('/desktophello');await page.locator('#message-input').press('Enter');
    await expect.poll(()=>received.includes('PRIVMSG #dreams :scripted desktop transmission')).toBe(true);
    console.log('Prueba Electron: formularios .hex independientes, Unicode e intercepción antes de historiales');
    const formScript=await page.evaluate(()=>window.dreams.advanced('script.save',{name:'Forms fixture.hex',source:`alias forms.open { view config "Native configuration" width 550 height 400 { column { input greeting $state(greeting) label "Greeting" | button Save forms.save } } }
alias forms.save { state.set greeting $form(greeting) | view requests "Native requests" width 320 height 250 { text $form(greeting) } }
on TEXT { if ($nick == BlockedFixture && $isprivate == true && $isme == false) { halt } }`}));
    expect(formScript.error).toBeUndefined();
    const scriptStateSecure=(await page.evaluate(()=>window.dreams.advanced('status'))).secureStorage;
    expect((await page.evaluate(id=>window.dreams.advanced('script.configure',{id,enabled:true,domains:[]}),formScript.id)).error).toBeUndefined();
    await page.evaluate(id=>window.dreams.advanced('script.signal',{script:id,network:active.id,target:active.target,signal:'forms.open'}),formScript.id);
    const nativeForm=page.locator('.script-view').filter({has:page.getByRole('heading',{name:'Native configuration',exact:true})});
    await nativeForm.getByLabel('Greeting',{exact:true}).fill('  Unicode 💜 <tag> con espacios  ');
    await nativeForm.getByRole('button',{name:'Save',exact:true}).click();
    await expect(page.locator('.script-view')).toHaveCount(2);
    await page.evaluate(id=>window.dreams.advanced('script.signal',{script:id,network:active.id,target:active.target,signal:'forms.open'}),formScript.id);
    await expect(nativeForm.getByLabel('Greeting',{exact:true})).toHaveValue('  Unicode 💜 <tag> con espacios  ');
    await nativeForm.getByRole('button',{name:'Cerrar',exact:true}).click();
    await expect(page.locator('.script-view')).toHaveCount(1);await page.locator('.script-view').getByRole('button',{name:'Cerrar',exact:true}).click();
    for(const socket of sockets)socket.write(':BlockedFixture!u@host PRIVMSG Dreamer :must not reach any history\r\n');
    await page.waitForTimeout(150);
    await expect(page.getByRole('button',{name:'Privado BlockedFixture',exact:true})).toHaveCount(0);
    const blockedHistory=await page.evaluate(()=>window.dreams.advanced('history.search',{text:'must not reach any history'}));expect(blockedHistory).toHaveLength(0);
    if(process.platform==='win32'){
      const secure=await page.evaluate(()=>window.dreams.advanced('status'));expect(secure.secureStorage).toBe(true);
      const encrypted=await app.evaluate(({safeStorage})=>{const secret='desktop DPAPI fixture';const bytes=safeStorage.encryptString(secret);return{plain:bytes.includes(Buffer.from(secret)),roundTrip:safeStorage.decryptString(bytes)};});expect(encrypted.plain).toBe(false);expect(encrypted.roundTrip).toBe('desktop DPAPI fixture');
      const cryptoResult=await page.evaluate(async()=>{const id=(await window.dreams.load()).profiles[0].id;const setup=await window.dreams.advanced('crypto.configure',{network:id,target:'#dreams',scheme:'AGM',key:'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA='});const sent=await window.dreams.send({id,target:'#dreams',text:'encrypted desktop fixture'});const blocked=await window.dreams.send({id,target:'#dreams',text:'/raw PRIVMSG #dreams :must-not-leak'});await window.dreams.advanced('crypto.configure',{network:id,target:'#dreams',scheme:'none'});return{setup,sent,blocked};});expect(cryptoResult.setup.error).toBeUndefined();expect(cryptoResult.sent.error).toBeUndefined();expect(cryptoResult.blocked.error).toContain('cifrado');await expect.poll(()=>received.some(line=>line.startsWith('PRIVMSG #dreams :+AGM '))).toBe(true);expect(received.some(line=>line.includes('must-not-leak')||line.includes(':encrypted desktop fixture'))).toBe(false);

    }
    console.log('Prueba Electron: editor de scripts');
    await page.locator('#scripts-menu>summary').click();await page.getByRole('button',{name:'Editor de scripts…',exact:true}).click();
    await page.getByLabel('Nombre del script',{exact:true}).fill('Editor fixture.hex');await page.getByLabel('Código del script',{exact:true}).fill('alias editorfixture { echo -s Hola =) }');
    await page.locator('#script-editor-dialog').getByRole('button',{name:'Validar',exact:true}).click();await expect(page.locator('#script-editor-dialog')).toContainText('Sintaxis válida');
    await page.locator('#script-editor-dialog').getByRole('button',{name:'Guardar en la aplicación',exact:true}).click();await expect(page.locator('#script-editor-dialog')).toContainText('Guardado');
    const edited=await page.evaluate(async()=>{const scripts=await window.dreams.advanced('script.list');const script=scripts.find(s=>s.name==='Editor fixture.hex');return{...script,...await window.dreams.advanced('script.read',{id:script.id})};});expect(edited.enabled).toBe(true);expect(edited.permissions).toContain('raw');expect(edited.source).toBe('alias editorfixture { echo -s Hola =) }');
    await page.getByLabel('Código del script',{exact:true}).fill('on TEXT {');await page.locator('#script-editor-dialog').getByRole('button',{name:'Guardar en la aplicación',exact:true}).click();await expect(page.locator('#script-editor-dialog')).toContainText('Bloque .hex sin cerrar');
    await page.getByLabel('Código del script',{exact:true}).fill(edited.source);await page.locator('#script-editor-dialog').getByRole('button',{name:'Cerrar',exact:true}).click();
    console.log('Prueba Electron: multimedia guardada y miniaturas');
    // Supply an image at the HTTP boundary; keep IPC, native decoding, cache and UI real.
    await app.evaluate(({app})=>{
      const req=process.mainModule.require.bind(process.mainModule);
      const {WebClient}=req(app.getAppPath()+'/src/services/web.js');
      const image=process.mainModule.require('electron').nativeImage.createFromBitmap(Buffer.alloc(80*40*4,180),{width:80,height:40}).toPNG();
      const published=process.mainModule.require('electron').nativeImage.createFromBitmap(Buffer.alloc(40*80*4,120),{width:40,height:80}).toPNG();global.__photoRequests=[];
      WebClient.prototype.request=async function(url){if(!url.startsWith('https://photos.example/')&&!url.startsWith('https://chat-avatars.chateagratis.net/'))throw new Error('Unexpected fixture URL');global.__photoRequests.push(url);return{status:200,body:url.includes('published')?published:image};};
    });
    await page.getByRole('button',{name:'Abrir configuración',exact:true}).click();
    await page.getByRole('button',{name:'Multimedia',exact:true}).click();
    await page.getByLabel('Cargar automáticamente fotos desde mi plantilla',{exact:true}).check();
    await page.getByLabel('URL común de fotos (usa {nick} o {nickLower})',{exact:true}).fill('https://photos.example/{nickLower}.png');
    await page.getByRole('button',{name:'Guardar configuración multimedia',exact:true}).click();
    await expect(page.locator('#settings-feedback')).toHaveText('Listo.');
    await page.locator('#settings-dialog .dialog-header button:last-child').click();
    await expect(page.locator('#users-panel')).toBeVisible();
    await expect(page.getByRole('button',{name:'@Alice',exact:true}).locator('img')).toBeVisible();
    await expect.poll(()=>page.getByRole('button',{name:'@Alice',exact:true}).locator('img').evaluate(img=>img.naturalWidth/img.naturalHeight),{timeout:10000}).toBe(2);
    console.log('Prueba Electron: fotos del chat mediante GECOS y METADATA');
    const legacy=Buffer.from('#|female|42|/legacy/Alice.png').toString('base64');
    for(const socket of sockets)socket.write(':Alice!u@host SETNAME :'+legacy+'\r\n');
    await expect.poll(()=>app.evaluate(()=>global.__photoRequests.some(url=>url.includes('/legacy/Alice.png')))).toBe(true);
    for(const socket of sockets)socket.write(':s METADATA Alice avatar * :https://photos.example/published.png?v=100\r\n');
    await expect.poll(()=>page.getByRole('button',{name:'@Alice',exact:true}).locator('img').evaluate(img=>img.naturalWidth/img.naturalHeight)).toBe(0.5);
    for(const socket of sockets)socket.write(':Alice!u@host SETNAME :'+legacy+'\r\n');
    await expect.poll(()=>app.evaluate(()=>global.__photoRequests.at(-1))).toBe('https://photos.example/published.png?v=100');
    for(const socket of sockets)socket.write(':s METADATA Alice avatar *\r\n');
    await expect.poll(()=>page.getByRole('button',{name:'@Alice',exact:true}).locator('img').evaluate(img=>img.naturalWidth/img.naturalHeight)).toBe(2);
    for(const socket of sockets)socket.write(':s 761 Dreamer Alice avatar * :https://photos.example/published.png?v=200\r\n');
    await expect.poll(()=>app.evaluate(()=>global.__photoRequests.includes('https://photos.example/published.png?v=200'))).toBe(true);
    await expect(page.getByRole('button',{name:'@Alice',exact:true}).locator('img')).toBeVisible();

    await page.getByRole('button',{name:'@Alice',exact:true}).click();
    await expect(page.locator('#user-profile .user-details')).toHaveCount(0);
    await expect(page.getByRole('button',{name:'WHOIS',exact:true})).toBeVisible();
    await page.getByRole('button',{name:'Mencionar',exact:true}).click();
    await expect(page.locator('#message-input')).toHaveValue('Alice: ');
    await page.locator('#message-input').fill('');
    await page.getByRole('button',{name:'Silenciar',exact:true}).click();
    await expect(page.getByRole('button',{name:'Silenciar',exact:true})).toHaveAttribute('aria-pressed','true');
    await page.getByRole('button',{name:'Silenciar',exact:true}).click();
    await page.getByRole('button',{name:'Ignorar',exact:true}).click();
    await expect(page.getByRole('button',{name:'Ignorar',exact:true})).toHaveAttribute('aria-pressed','true');
    await page.getByRole('button',{name:'Ignorar',exact:true}).click();
    await expect(page.getByRole('button',{name:'Ignorar',exact:true})).toHaveAttribute('aria-pressed','false');await expect(page.getByRole('button',{name:'Silenciar',exact:true})).toHaveAttribute('aria-pressed','false');
    await page.getByRole('button',{name:'Ampliar foto de Alice',exact:true}).click();
    await expect(page.locator('#photo-dialog .full-photo')).toBeVisible();
    const savedPhoto=path.join(root,'saved-photo.png');
    await app.evaluate(({dialog},file)=>{dialog.showSaveDialog=async()=>({canceled:false,filePath:file});},savedPhoto);
    await page.getByRole('button',{name:'Guardar foto',exact:true}).click();
    await expect.poll(()=>fs.existsSync(savedPhoto)).toBe(true);
    await page.locator('#photo-dialog').getByRole('button',{name:'Cerrar',exact:true}).click();
    await page.getByRole('button',{name:'← Usuarios',exact:true}).click();

    await page.getByRole('button',{name:'Ocultar usuarios',exact:true}).click();
    await page.getByRole('button',{name:'Abrir configuración',exact:true}).click();
    await page.getByRole('button',{name:'Multimedia',exact:true}).click();
    await expect(page.getByLabel('URL común de fotos (usa {nick} o {nickLower})',{exact:true})).toHaveValue('https://photos.example/{nickLower}.png');
    await page.getByLabel('Mostrar miniaturas en la lista de usuarios y perfiles',{exact:true}).uncheck();
    await page.getByRole('button',{name:'Guardar configuración multimedia',exact:true}).click();
    await expect(page.locator('#settings-feedback')).toHaveText('Listo.');
    await expect(page.locator('.user-avatar img:not([src$="user-silhouette.svg"])')).toHaveCount(0);
    await page.getByLabel('Mostrar miniaturas junto a los mensajes',{exact:true}).uncheck();
    await page.getByRole('button',{name:'Guardar configuración multimedia',exact:true}).click();
    await expect(page.locator('#messages .message>.avatar')).toHaveCount(0);
    await expect.poll(()=>page.evaluate(async()=>(await window.dreams.load()).settings.showMessageAvatars)).toBe(false);
    await page.getByLabel('Mostrar miniaturas junto a los mensajes',{exact:true}).check();
    await page.getByLabel('Mostrar miniaturas en la lista de usuarios y perfiles',{exact:true}).check();
    await page.getByRole('button',{name:'Guardar configuración multimedia',exact:true}).click();
    await expect(page.locator('#settings-feedback')).toHaveText('Listo.');
    await page.locator('#settings-dialog .dialog-header button:last-child').click();
    console.log('Prueba Electron: listado y apariencia de salas');
    await page.getByRole('button',{name:'Salas',exact:true}).click();await page.getByRole('menuitem',{name:'Listado de salas',exact:true}).click();
    await expect(page.locator('.room-result>button').first()).toHaveText('#zeta · 100');
    await page.getByLabel('Orden de salas',{exact:true}).selectOption('name');
    await expect(page.locator('.room-result>button').first()).toHaveText('#alpha · 3');
    await page.locator('#join-channel').fill('lph');
    await expect(page.locator('.room-result')).toHaveCount(1);
    await page.locator('.room-result').getByRole('button',{name:'Agregar a favoritos',exact:true}).click();
    expect((await page.evaluate(()=>window.dreams.load())).settings.favoriteRooms.some(r=>r.name==='#alpha')).toBe(true);
    await page.locator('.room-result').getByRole('button',{name:'Quitar de favoritos',exact:true}).click();

    await page.locator('#join-dialog .dialog-header [data-close]').click();
    await page.getByRole('button',{name:'Apariencia de sala',exact:true}).click();
    await page.getByLabel('Fondo de sala',{exact:true}).fill('#ffffff');
    await page.getByLabel('Color del texto en sala',{exact:true}).fill('#111111');
    await page.getByLabel('Nicks coloreados',{exact:true}).uncheck();
    await expect(page.locator('.room-live-preview')).toHaveCSS('background-color','rgb(255, 255, 255)');
    await page.getByRole('button',{name:'Guardar apariencia',exact:true}).click();
    await expect(page.locator('#messages')).toHaveCSS('background-color','rgb(255, 255, 255)');
    await page.getByRole('button',{name:'Apariencia de sala',exact:true}).click();
    await page.getByRole('button',{name:'Restaurar apariencia del tema',exact:true}).click();
    await page.locator('#room-appearance-dialog').getByRole('button',{name:'Cerrar',exact:true}).click();
    console.log('Prueba Electron: historial y preferencias');
    // Edit identity and commands in the network form; use a native-decoded photo.
    const photoFile=path.join(root,'identity.png');fs.copyFileSync(path.join(__dirname,'../src/assets/tray.png'),photoFile);
    await app.evaluate(({dialog},file)=>{dialog.showOpenDialog=async()=>({canceled:false,filePaths:[file]});},photoFile);
    await page.getByRole('button',{name:'Abrir configuración',exact:true}).click();
    await expect(page.locator('.settings-group')).toHaveCount(4);
    await page.locator('#profile-list').getByRole('button',{name:'Editar',exact:true}).click();
    await page.locator('#profile-username').fill('desktop_ident');await page.locator('#profile-realName').fill('Desktop Real Name');
    await page.locator('#profile-commands').fill('/nick Dreamer');
    await page.getByRole('button',{name:'Elegir foto',exact:true}).click();
    await expect(page.locator('#profile-photo-preview')).toBeVisible();
    const editSize=await page.locator('#network-dialog').boundingBox(),viewport=await page.evaluate(()=>({width:innerWidth,height:innerHeight}));expect(editSize.x).toBeGreaterThanOrEqual(0);expect(editSize.y).toBeGreaterThanOrEqual(0);expect(editSize.x+editSize.width).toBeLessThanOrEqual(viewport.width);expect(editSize.y+editSize.height).toBeLessThanOrEqual(viewport.height);await expect(page.locator('#network-dialog .network-card')).toHaveCount(4);
    await page.locator('#network-form').getByRole('button',{name:'Guardar',exact:true}).click();
    const identity=await page.evaluate(async()=>{const c=await window.dreams.load();return c.profiles[0];});expect(identity.username).toBe('desktop_ident');expect(identity.realName).toBe('Desktop Real Name');expect(identity.photo).toMatch(/^data:image\/png;base64,/);const storedCommands=await page.evaluate(async id=>(await window.dreams.advanced('network.commands.get',{network:id})).commands,identity.id);expect(storedCommands).toEqual(['/nick Dreamer']);
    await page.locator('#settings-dialog .dialog-header button:last-child').click();
    await page.locator('#message-input').fill('\x0398,16visible extended color\x0f');await page.locator('#message-input').press('Enter');
    await expect(page.locator('#messages .message-text span').filter({hasText:'visible extended color'})).toHaveCSS('color','rgb(255, 255, 255)');
    await expect(page.locator('#messages .message-text span').filter({hasText:'visible extended color'})).toHaveCSS('background-color','rgb(71, 0, 0)');
    await expect(page.locator('#messages .message.own .avatar img').last()).toBeVisible();
    // Exercise the advanced controls through the actual preload and main process.
    await page.getByRole('button',{name:'Abrir configuración',exact:true}).click();
    await expect(page.locator('.advanced-dialog')).toBeVisible();
    await page.getByRole('button',{name:'Historial',exact:true}).click();
    await page.getByLabel('Guardar historial HTML por sala (mensajes y eventos)',{exact:true}).check();
    await page.getByLabel('Recargar últimas filas de salas',{exact:true}).fill('20');
    await page.getByLabel('Recargar últimas filas de PV',{exact:true}).fill('10');
    await page.getByRole('button',{name:'Guardar preferencias',exact:true}).click();
    await expect(page.locator('#settings-feedback')).toHaveText('Listo.');
    await page.locator('.advanced-dialog .dialog-header button:last-child').click();
    await page.locator('#message-input').fill('persisted SQLite desktop message');
    await page.locator('#message-input').press('Enter');
    await expect.poll(async()=>await page.evaluate(async()=>{const rows=await window.dreams.advanced('history.search',{text:'persisted SQLite desktop message'});return Array.isArray(rows)&&rows.some(m=>m.text==='persisted SQLite desktop message');})).toBe(true);
    await page.getByRole('button',{name:'Abrir configuración',exact:true}).click();
    await page.getByRole('button',{name:'Scripts',exact:true}).click();
    await expect(page.locator('.advanced-content')).toContainText('Los scripts se activan automáticamente');
    const scriptCard=page.locator('.script-card').filter({hasText:'desktop.hex'});await expect(scriptCard.getByLabel('Activar desktop.hex',{exact:true})).toBeChecked();await expect(scriptCard.locator('input')).toHaveCount(1);
    await scriptCard.getByRole('button',{name:'Ayuda',exact:true}).click();await expect(page.locator('#script-help-dialog')).toContainText('/desktophello');await expect(page.locator('#script-help-dialog')).toContainText('Envía un mensaje');await page.locator('#script-help-dialog').getByRole('button',{name:'Cerrar',exact:true}).click();

    await scriptCard.getByRole('button',{name:'Eliminar',exact:true}).click();await expect(scriptCard).toHaveCount(0);expect((await page.evaluate(()=>window.dreams.advanced('script.commands'))).some(c=>c.name==='desktophello')).toBe(false);
    await page.locator('.settings-nav').getByRole('button',{name:'Notificaciones',exact:true}).click();
    await page.getByRole('button',{name:'Colores del entorno',exact:true}).click();
    await page.getByLabel('Tema',{exact:true}).selectOption('light');
    await page.getByRole('button',{name:'Aplicar',exact:true}).click();
    await expect(page.locator('html')).toHaveAttribute('data-theme','light');
    await page.getByRole('button',{name:'Colores del entorno',exact:true}).click();
    await page.getByLabel('Fondo de conversación',{exact:true}).fill('#123456');
    await page.getByRole('button',{name:'Guardar colores del entorno',exact:true}).click();
    await expect(page.locator('html')).toHaveCSS('--bg','#123456');
    await page.locator('.advanced-dialog .dialog-header button:last-child').click();
    await expect(page.locator('.menubar .tools-menu>summary')).toHaveText('Herramientas');
    await page.getByRole('button',{name:'Abrir configuración',exact:true}).click();await page.getByRole('button',{name:'Colores del entorno',exact:true}).click();await page.getByLabel('Tema',{exact:true}).selectOption('dark');await page.getByRole('button',{name:'Aplicar',exact:true}).click();await page.locator('#settings-dialog .dialog-header button:last-child').click();
    await expect(page.locator('html')).toHaveAttribute('data-theme','dark');
    await page.getByRole('button',{name:'Abrir configuración',exact:true}).click();await page.getByRole('button',{name:'Colores del entorno',exact:true}).click();await page.getByLabel('Tema',{exact:true}).selectOption('light');await page.getByRole('button',{name:'Aplicar',exact:true}).click();await page.locator('#settings-dialog .dialog-header button:last-child').click();
    await expect(page.locator('html')).toHaveAttribute('data-theme','light');
    await expect(page.locator('html')).toHaveCSS('--bg','#f5f6fa');
    await page.getByRole('button',{name:'Abrir configuración',exact:true}).click();await page.getByRole('button',{name:'Colores del entorno',exact:true}).click();await page.getByLabel('Fondo de conversación',{exact:true}).fill('#123456');await page.getByRole('button',{name:'Guardar colores del entorno',exact:true}).click();await page.locator('#settings-dialog .dialog-header button:last-child').click();
    const dataPath = await app.evaluate(({ app }) => app.getPath('userData'));
    expect(path.resolve(dataPath)).toBe(path.resolve(profileDirectory));
    // Ensure all queued preference writes have reached the actual main process.
    await expect.poll(() => JSON.parse(fs.readFileSync(path.join(dataPath, 'settings.json'))).settings.sidebarWidth).toBe(420);
    await expect.poll(() => JSON.parse(fs.readFileSync(path.join(dataPath, 'settings.json'))).settings.usersWidth).toBe(360);
    console.log('Prueba Electron: historial HTML separado por sala y privado');
    for(const socket of sockets)socket.write(':Alice!u@host PRIVMSG Dreamer :Historial TXT privado 🦆\r\n:Alice!u@host PRIVMSG #dreams :\x0313Historial TXT de sala\x0f\r\n');
    for(const socket of sockets)socket.write(':EventUser!u@host JOIN :#dreams\r\n:Oper!o@host MODE #dreams +b *!*@event-host\r\n:Oper!o@host KICK #dreams EventUser :Motivo historial evento\r\n');
    const textLogInfo=await page.evaluate(()=>window.dreams.advanced('logs.text.status'));
    await expect.poll(()=>{if(!fs.existsSync(textLogInfo.directory))return false;const files=fs.readdirSync(textLogInfo.directory,{recursive:true}).filter(f=>String(f).endsWith('.html'));return files.some(f=>String(f).includes(path.sep+'privados'+path.sep))&&files.some(f=>String(f).includes(path.sep+'salas'+path.sep));}).toBe(true);
    await expect.poll(()=>fs.readdirSync(textLogInfo.directory,{recursive:true}).filter(f=>String(f).endsWith('.html')).map(f=>fs.readFileSync(path.join(textLogInfo.directory,f),'utf8')).join('\n')).toContain('Historial TXT privado 🦆');
    await expect.poll(()=>fs.readdirSync(textLogInfo.directory,{recursive:true}).filter(f=>String(f).includes(path.sep+'salas'+path.sep)&&String(f).endsWith('.html')).map(f=>fs.readFileSync(path.join(textLogInfo.directory,f),'utf8')).join('\n')).toContain('Historial TXT de sala');
    await expect.poll(()=>fs.readdirSync(textLogInfo.directory,{recursive:true}).filter(f=>String(f).includes(path.sep+'salas'+path.sep)&&String(f).endsWith('.html')).map(f=>fs.readFileSync(path.join(textLogInfo.directory,f),'utf8')).join('\n')).toContain('EventUser fue expulsado por Oper · Motivo historial evento');
    await expect.poll(async()=>await page.evaluate(async()=>{const rows=await window.dreams.advanced('history.search',{text:'Motivo historial evento'});return rows.some(m=>m.event===1&&m.target==='#dreams');})).toBe(true);
    const textFiles=fs.readdirSync(textLogInfo.directory,{recursive:true}).filter(f=>String(f).endsWith('.html'));
    const roomLog=textFiles.filter(f=>String(f).includes(path.sep+'salas'+path.sep)).map(f=>fs.readFileSync(path.join(textLogInfo.directory,f),'utf8')).join('\n');
    expect(roomLog).not.toContain('must not reach any history');expect(fs.readdirSync(textLogInfo.directory,{recursive:true}).filter(f=>String(f).endsWith('.html')).map(f=>fs.readFileSync(path.join(textLogInfo.directory,f),'utf8')).join('\n')).not.toContain('must not reach any history');expect(roomLog).toContain('Historial TXT de sala');expect(roomLog).not.toContain('\x03');expect(roomLog).toMatch(/\[\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}[+-]\d{2}:\d{2}\]/);
    console.log('Prueba Electron: visor HTML en ventana independiente');
    const viewerPromise=app.waitForEvent('window');
    await page.evaluate(()=>window.dreams.advanced('history.window'));
    const viewer=await viewerPromise;await viewer.waitForLoadState();
    await expect(viewer.getByRole('combobox',{name:'Red del historial',exact:true})).toBeVisible();await expect(viewer.locator('#network')).toContainText('Servidor de prueba');await expect(viewer.locator('select')).toHaveCount(4);
    await viewer.getByRole('textbox',{name:'Buscar palabra',exact:true}).fill('Historial TXT privado');
    await viewer.getByRole('button',{name:'Buscar',exact:true}).click();
    await expect(viewer.locator('#results')).toContainText('Historial TXT privado 🦆');
    await viewer.locator('#results button').first().click();await expect(viewer.locator('#content')).toContainText('Historial TXT privado 🦆');
    const denied=await viewer.evaluate(async()=>{try{await window.historyApi.call('backup.export');return false;}catch{return true;}});expect(denied).toBe(true);await viewer.close();
    console.log('Prueba Electron: #chat recupera logs aunque el índice solo tenga eventos');
    const chatProfile=await page.evaluate(()=>config.profiles[0]),archive=new (require('../src/services/html-logs').HtmlLogs)(dataPath),chatIndex=new (require('../src/services/history').HistoryStore)(dataPath);archive.directory=textLogInfo.directory;archive.configure({});
    for(let i=0;i<55;i++)archive.append(chatProfile,{target:'#chat',nick:'Antes',text:'\x0313Archivo chat '+i+'\x0f',time:new Date(Date.UTC(2026,11,1,10,0,i)).toISOString()});
    for(let i=0;i<200;i++)chatIndex.append(chatProfile.id,{target:'#chat',event:true,text:'Evento masivo '+i,time:'2026-12-03T10:00:00Z'});chatIndex.close();
    for(const socket of sockets)socket.write(':Dreamer!u@local JOIN :#chat\r\n:local 353 Dreamer = #chat :Dreamer Alice\r\n:local 366 Dreamer #chat :End\r\n');
    await page.evaluate(()=>choose(config.profiles[0].id,'#chat'));await expect(page.locator('#messages')).toContainText('Archivo chat 54');await expect.poll(()=>page.evaluate(()=>conversation(active.id,'#chat').messages.filter(m=>m.historical&&!m.event).length)).toBe(20);await expect(page.locator('#messages')).toContainText('Archivo chat 35');
    for(const socket of sockets)socket.write(':Alice!u@host PRIVMSG #chat :Nuevo chat uno\r\n:Alice!u@host PRIVMSG #chat :Nuevo chat dos\r\n');await expect(page.locator('#messages')).toContainText('Nuevo chat dos');expect(await page.evaluate(()=>conversation(active.id,'#chat').messages.filter(m=>m.text.includes('Archivo chat')).length)).toBe(20);await page.evaluate(()=>choose(config.profiles[0].id,'#dreams'));
    console.log('Prueba Electron: respaldo con historial y restauración');
    const backupFile=path.join(root,'backup-with-history.json');
    await app.evaluate(({dialog},file)=>{dialog.showSaveDialog=async()=>({canceled:false,filePath:file});},backupFile);
    await page.getByRole('button',{name:'Abrir configuración',exact:true}).click();
    await page.getByRole('button',{name:'Respaldos',exact:true}).click();
    await page.getByRole('button',{name:'Exportar configuración',exact:true}).click();
    await page.getByLabel('Incluir historial de conversaciones de la aplicación',{exact:true}).check();
    await page.getByRole('button',{name:'Exportar',exact:true}).click();
    await expect.poll(()=>fs.existsSync(backupFile)).toBe(true);
    const records=require('node:zlib').gunzipSync(fs.readFileSync(backupFile)).toString('utf8').trim().split('\n').map(line=>JSON.parse(line));const backup={history:records.filter(r=>r.type==='message').map(r=>r.message)};expect(backup.history.some(m=>m.text==='persisted SQLite desktop message')).toBe(true);expect(backup.history.some(m=>m.target==='*consultas*')).toBe(true);
    await page.locator('#selective-backup-dialog').getByRole('button',{name:'Cerrar',exact:true}).click();
    await page.locator('#settings-dialog .dialog-header button:last-child').click();
    await page.evaluate(async()=>{config.settings.customColors.bg='#654321';await persist();});
    await app.evaluate(({dialog},file)=>{dialog.showOpenDialog=async()=>({canceled:false,filePaths:[file]});dialog.showMessageBox=async()=>({response:1});},backupFile);
    await page.evaluate(()=>window.openDreamsBackup('import'));const restorePanel=page.locator('#selective-backup-dialog');await restorePanel.getByRole('button',{name:'Importar',exact:true}).click();await expect(restorePanel).toContainText('Restauración completada');
    await page.evaluate(()=>persist());expect((await page.evaluate(()=>window.dreams.load())).settings.customColors.bg).toBe('#123456');
    const reloaded=page.waitForEvent('domcontentloaded');await restorePanel.getByRole('button',{name:'Volver a la aplicación',exact:true}).click();await reloaded;await page.waitForFunction(()=>window.dreamsUIReady===true);await expect(page.locator('#selective-backup-dialog')).not.toBeVisible();await expect(page.locator('html')).toHaveCSS('--bg','#123456');
    await page.evaluate(async()=>{config.settings.autoAvatars=false;await persist();});expect((await page.evaluate(()=>window.dreams.load())).settings.autoAvatars).toBe(false);

    await closeApplication(app); app = null;

    console.log('Prueba Electron: '+(process.env.DREAMS_BINARY?'ejecutable empaquetado':'código fuente')+' · abrir');
    app = await electron.launch({ args, env, timeout:20000, ...(process.env.DREAMS_BINARY?{executablePath:process.env.DREAMS_BINARY}:{}) }); page = await app.firstWindow({timeout:20000});
    // Ozone headless reports a 1px display; exercise the desktop suite at a desktop size.
    if(process.platform==='linux')await app.evaluate(({BrowserWindow})=>BrowserWindow.getAllWindows()[0].setSize(1000,800));
    await expect(page.locator('html')).toHaveCSS('--bg','#123456');
    expect((await page.evaluate(()=>window.dreams.load())).settings.avatarUrlTemplate).toBe('https://photos.example/{nickLower}.png');
    const restoredLeft = await page.evaluate(() => Math.min(420,innerWidth - 365));
    await expect(page.locator('.sidebar')).toHaveCSS('width', restoredLeft + 'px');
    await expect(page.locator('#users-panel')).toBeHidden();
    await expect(page.getByRole('button',{name:'Privado Alice',exact:true})).toHaveCount(0);
    await expect(page.locator('.mdi-window')).toHaveCount(0);
    await page.waitForFunction(()=>window.dreamsUIReady===true);await page.bringToFront();
    if(scriptStateSecure){await page.evaluate(id=>window.dreams.advanced('script.signal',{script:id,signal:'forms.open'}),formScript.id);
    await expect(page.locator('.script-view').getByLabel('Greeting',{exact:true})).toHaveValue('  Unicode 💜 <tag> con espacios  ');
    await page.locator('.script-view').getByRole('button',{name:'Cerrar',exact:true}).click();}
    expect(fs.existsSync(path.join(dataPath,'window-state.json'))).toBe(true);
    await expect(page.locator('#connection-button')).toHaveAttribute('aria-label','Conectar');
    await expect(page.getByRole('button',{name:'Consulta *consultas*',exact:true})).toHaveCount(0);
    await page.locator('#connection-button').click();
    await expect(page.locator('#messages .message-text').last()).toHaveText('Desktop IPC works');
    await expect(page.locator('#messages .message-text').filter({hasText:'persisted SQLite desktop message'})).toHaveCount(1);
    // A second launch must exit and restore the existing application window.
    const child = spawn(process.env.DREAMS_BINARY||require('electron'), args, { cwd: path.resolve(__dirname, '..'), env, stdio: 'ignore' });
    const timer = setTimeout(() => child.kill(), 10000);
    const [code] = await once(child, 'exit'); clearTimeout(timer);
    expect(code).toBe(0); expect(await app.windows()).toHaveLength(1);
    console.log('Prueba Electron: campanita de menciones y NOTICE en sala activa');
    await app.evaluate(({Notification,shell})=>{Notification.isSupported=()=>false;shell.beep=()=>{};});
    for(const socket of sockets)socket.write(':Alice!u@local PRIVMSG #dreams :Dreamer: campanita de prueba\r\n:Alice!u@local NOTICE #dreams :NOTICE registrado en la sala activa\r\n');
    await expect.poll(()=>page.evaluate(async()=>(await window.dreams.advanced('notifications.list')).length)).toBe(2);
    await page.locator('#notification-bell').click();await expect(page.locator('#notification-dialog')).toContainText('campanita de prueba');await expect(page.locator('#notification-dialog')).toContainText('NOTICE registrado');
    await expect.poll(()=>page.evaluate(async()=>(await window.dreams.advanced('notifications.list')).every(n=>n.read))).toBe(true);
    await page.getByRole('button',{name:'Vaciar registro',exact:true}).click();await expect(page.locator('#notification-dialog')).toContainText('Sin notificaciones');await page.locator('#notification-dialog').getByRole('button',{name:'Cerrar',exact:true}).click();
    console.log('Prueba Electron: destinos de NOTICE sin cambiar la sala activa');
    await page.evaluate(async()=>{config.settings.noticeDestinations=['status'];await persist();});
    for(const socket of sockets)socket.write(':Alice!u@local NOTICE #dreams :NOTICE redirigido al status\r\n');
    await expect.poll(()=>page.evaluate(()=>network(config.profiles[0].id).conversations.get('*')?.messages.some(m=>m.notice&&m.text==='NOTICE redirigido al status'))).toBe(true);
    await expect(page.locator('#messages')).not.toContainText('NOTICE redirigido al status');await page.evaluate(async()=>{config.settings.noticeDestinations=['original'];await persist();});
    console.log('Prueba Electron: Anti-PV con IRC real, retención, foco, aceptación y limpieza lateral');
    const antiSource=fs.readFileSync(path.join(__dirname,'../extras/AntiPV_HexDreams_0.29.hex'),'utf8');
    const anti=await page.evaluate(source=>window.dreams.advanced('script.save',{name:'AntiPV native.hex',source}),antiSource);expect(anti.error).toBeUndefined();
    const antiNetwork=await page.evaluate(()=>active.id);
    await expect.poll(async()=>{const entries=await page.evaluate(()=>window.dreams.advanced('script.tree.list'));return entries.some(e=>e.script===anti.id&&e.network===antiNetwork);}).toBe(true);
    for(const socket of sockets)socket.write(':PendingNative!u@host PRIVMSG Dreamer :Primer mensaje retenido AntiPV\r\n');
    await expect.poll(()=>received.some(line=>line.startsWith('PRIVMSG PendingNative :Solicitud recibida.'))).toBe(true);
    expect(await page.evaluate(()=>network(active.id).conversations.has(fold('PendingNative')))).toBe(false);
    expect((await page.evaluate(()=>window.dreams.advanced('history.search',{text:'Primer mensaje retenido AntiPV'}))).length).toBe(0);
    await page.evaluate(({script,network})=>window.dreams.advanced('script.signal',{script,network,signal:'pv'}),{script:anti.id,network:antiNetwork});
    const pendingView=page.locator('.script-view').filter({has:page.getByRole('heading',{name:'Anti-PV',exact:true})});await expect(pendingView).toContainText('PendingNative');
    await page.evaluate(({script,network})=>window.dreams.advanced('script.signal',{script,network,signal:'pv'}),{script:anti.id,network:antiNetwork});await expect(pendingView).toHaveCount(1);expect(await pendingView.evaluate(n=>n.contains(document.activeElement))).toBe(true);
    await pendingView.getByRole('button',{name:'Aceptar',exact:true}).click();
    await expect.poll(()=>page.evaluate(()=>network(active.id).conversations.get(fold('PendingNative'))?.messages.some(m=>m.text==='Primer mensaje retenido AntiPV'))).toBe(true);
    await expect.poll(async()=>{const rows=await page.evaluate(()=>window.dreams.advanced('history.search',{text:'Primer mensaje retenido AntiPV'}));return rows.length;}).toBe(1);
    await page.evaluate(({script,network})=>window.dreams.advanced('script.signal',{script,network,signal:'apv_reject',args:['PendingNative']}),{script:anti.id,network:antiNetwork});
    await expect.poll(()=>page.evaluate(()=>network(active.id).conversations.has(fold('PendingNative')))).toBe(false);
    for(const view of await page.locator('.script-view').all())await view.getByRole('button',{name:'Cerrar',exact:true}).click();
    expect((await page.evaluate(id=>window.dreams.advanced('script.configure',{id,enabled:false}),anti.id)).error).toBeUndefined();
    await expect.poll(async()=>{const rows=await page.evaluate(()=>window.dreams.advanced('script.tree.list'));return rows.some(e=>e.script===anti.id);}).toBe(false);
    await page.evaluate(id=>window.dreams.advanced('script.remove',{id}),anti.id);

    console.log('Prueba Electron: Seguidor de Nicks con JOIN/NICK, host y aviso solo local');
    const trackerSource=fs.readFileSync(path.join(__dirname,'../addons/Seguidor-de-Nicks.hex'),'utf8');
    const tracker=await page.evaluate(source=>window.dreams.advanced('script.save',{name:'Seguidor native.hex',source}),trackerSource);expect(tracker.error).toBeUndefined();
    await page.evaluate(()=>{config.settings.roomView='unified';config.settings.showEvents=true;applySettings();choose(config.profiles[0].id,'#dreams');});
    const trackerWireStart=received.length;
    for(const socket of sockets)socket.write(':TrackOld!ident@tracker.example JOIN :#dreams\r\n:TrackOld!ident@tracker.example NICK :TrackNew\r\n:TrackNew!ident@tracker.example QUIT :bye\r\n:TrackNew!ident@tracker.example JOIN :#dreams\r\n');
    await expect.poll(()=>page.evaluate(()=>selected().messages.filter(m=>m.text.includes('SEGUIDOR DE NICKS:')).length)).toBe(1);
    await expect(page.locator('#messages')).toContainText('SEGUIDOR DE NICKS:');
    await expect(page.locator('#messages')).toContainText('TrackNew comparte host con estos nicks anteriores: TrackOld.');
    expect(received.slice(trackerWireStart).some(line=>/^PRIVMSG #dreams :.*SEGUIDOR/.test(line))).toBe(false);
    if(scriptStateSecure){
      await page.evaluate(id=>window.dreams.advanced('script.configure',{id,enabled:false}),tracker.id);await page.evaluate(id=>window.dreams.advanced('script.configure',{id,enabled:true}),tracker.id);
      for(const socket of sockets)socket.write(':TrackThird!ident@tracker.example JOIN :#dreams\r\n');
      await expect(page.locator('#messages')).toContainText('TrackThird comparte host con estos nicks anteriores: TrackOld, TrackNew.');
    }
    await page.evaluate(id=>window.dreams.advanced('script.remove',{id}),tracker.id);

    console.log('Prueba Electron: bans completos, retirada autorizada y menú de script con alias interno');
    await page.evaluate(()=>choose(config.profiles[0].id,'#dreams'));
    for(const socket of sockets)socket.write(':local 353 Dreamer = #dreams :@Dreamer!u@local @Alice!ident@host\r\n');
    await page.getByRole('button',{name:'Configuración de sala',exact:true}).click();
    const roomPanel=page.locator('#room-settings-dialog');await expect(roomPanel.getByRole('checkbox',{name:'Solo mensajes de miembros',exact:true})).toBeChecked();
    await roomPanel.getByRole('textbox',{name:'Topic de la sala',exact:true}).evaluate(n=>{n.select();const data=new DataTransfer();data.setData('text/plain','\x02\x0313,01Topic 🌸\x02\x0f');n.dispatchEvent(new ClipboardEvent('paste',{clipboardData:data,bubbles:true,cancelable:true}));});
    await expect(roomPanel.locator('.room-topic-editor')).toHaveText('Topic 🌸');await roomPanel.getByRole('button',{name:'Aplicar topic',exact:true}).click();
    await expect.poll(()=>received.includes('TOPIC #dreams :\x02\x0313,01Topic 🌸\x02\x0f')).toBe(true);await expect(page.locator('#conversation-subtitle')).toHaveText('Topic 🌸');
    await roomPanel.getByRole('button',{name:'Códigos',exact:true}).click();
    const topicCodes=roomPanel.getByRole('textbox',{name:'Topic con códigos IRC',exact:true});
    await expect(topicCodes).toHaveValue('\\x02\\x0313,01Topic 🌸\\x02\\x0f');
    await topicCodes.fill('\\x0309Topic numérico\\x0f');await expect(roomPanel.locator('.room-topic-preview')).toHaveText('Topic numérico');
    await roomPanel.getByRole('button',{name:'Aplicar topic',exact:true}).click();await expect.poll(()=>received.includes('TOPIC #dreams :\x0309Topic numérico\x0f')).toBe(true);
    await roomPanel.getByRole('button',{name:'Códigos',exact:true}).click();
    await roomPanel.getByRole('checkbox',{name:'Auto-voz',exact:true}).check();await roomPanel.getByRole('button',{name:'Aplicar mis modos',exact:true}).click();await expect(roomPanel).toContainText('Preferencias guardadas');
    expect(await page.evaluate(async()=>{const r=await window.dreams.advanced('room.settings.get',{network:active.id,channel:'#dreams'});return r.preferences.autoVoice;})).toBe(true);
    await roomPanel.getByRole('button',{name:'Cerrar',exact:true}).click();
    await page.evaluate(()=>window.openDreamsBans(config.profiles[0].id,'#dreams'));
    await expect(page.locator('#bans-dialog .ban-row')).toContainText('Oper!ident@staff.host');
    await page.locator('#bans-dialog').getByRole('button',{name:'Quitar',exact:true}).click();
    await expect.poll(()=>received.includes('MODE #dreams -b *!*@bad.host')).toBe(true);
    await expect(page.locator('#bans-dialog .ban-row')).toHaveCount(0);
    await page.locator('#bans-dialog').getByRole('button',{name:'Cerrar',exact:true}).click();
    const menuScript=await page.evaluate(()=>window.dreams.advanced('script.save',{name:'Menu-native.hex',source:'; @menu Salas | Menú nativo de prueba | helper\n; @internal\nalias helper { echo $chan Menú nativo ejecutado }\nalias visible { echo Comando público }'}));
    expect(menuScript.error).toBeUndefined();
    expect((await page.evaluate(()=>window.dreams.advanced('script.commands'))).some(c=>c.name==='helper')).toBe(false);
    await page.locator('.menubar nav>.menu>summary').filter({hasText:/^Salas$/}).click();await page.getByRole('button',{name:'Menú nativo de prueba',exact:true}).click();
    await expect(page.locator('#messages')).toContainText('Menú nativo ejecutado');
    await page.evaluate(id=>window.dreams.advanced('script.configure',{id,enabled:false}),menuScript.id);
    await expect(page.locator('.script-menu-item').filter({hasText:'Menú nativo de prueba'})).toHaveCount(0);
    console.log('Prueba Electron: recuperar Status desde los eventos reales de la sesión');
    await page.evaluate(()=>{const id=config.profiles[0].id,c=conversation(id,'*');c.messages=[];c.revision=(c.revision||0)+1;choose(id,'*');});
    await expect(page.locator('#messages')).toContainText('Conectado como Dreamer');
    await expect(page.locator('#messages')).not.toContainText('Conecta esta red');
    await page.evaluate(()=>choose(config.profiles[0].id,'#dreams'));


    console.log('Prueba Electron: seguimiento integrado, vhost compartido e informe en carpeta elegida');
    const identityWatch=await page.evaluate(()=>window.dreams.advanced('tracker.add',{network:config.profiles[0].id,type:'host',value:'shared-tracker.host'}));expect(identityWatch.error).toBeUndefined();
    const reportsDirectory=path.join(root,'informes-elegidos');
    await app.evaluate(({dialog},directory)=>{dialog.showOpenDialog=async()=>({canceled:false,filePaths:[directory]});},reportsDirectory);
    expect((await page.evaluate(()=>window.dreams.advanced('tracker.folder'))).directory).toBe(reportsDirectory);
    for(const socket of sockets)socket.write(':EvidenceOne!ident@shared-tracker.host JOIN :#dreams\r\n:EvidenceTwo!ident@shared-tracker.host JOIN :#dreams\r\n:EvidenceOne!ident@shared-tracker.host NICK EvidenceNew\r\n:EvidenceNew!ident@shared-tracker.host CHGHOST ident actual.host\r\n');
    await expect.poll(async()=>{const data=await page.evaluate(()=>window.dreams.advanced('tracker.list'));return data.watches.find(w=>w.id===identityWatch.id)?.observed.map(o=>o.nick).sort();}).toEqual(['EvidenceNew','EvidenceTwo']);
    const identityReport=await page.evaluate(watch=>window.dreams.advanced('tracker.report',{watch}),identityWatch.id);expect(identityReport.error).toBeUndefined();expect(identityReport.sessions).toBe(2);expect(path.dirname(identityReport.file)).toBe(reportsDirectory);const evidence=fs.readFileSync(identityReport.file,'utf8');expect(evidence).toContain('EvidenceOne, EvidenceNew');expect(evidence).toContain('CHGHOST observado');expect(evidence).toContain('actual.host');expect(received.some(line=>/^WHO \*(?: |$)/.test(line))).toBe(false);
    await page.evaluate(watch=>window.dreams.advanced('tracker.remove',{watch}),identityWatch.id);

    console.log('Prueba Electron: Sistema separa servicios y usuarios; NOTICE opcional conserva los privados');
    await page.evaluate(async()=>{window.__noticeCopySettings={noticeWindow:config.settings.noticeWindow,noticeDestinations:config.settings.noticeDestinations};config.settings.noticeWindow=true;config.settings.noticeDestinations=['original','private'];await persist();});
    for(const socket of sockets)socket.write(':NoticeAlice!ident@host NOTICE Dreamer :Aviso agrupado de Alice\r\n:NoticeBob!ident@host NOTICE Dreamer :Aviso agrupado de Bob\r\n');
    await expect(page.locator('#tree-system')).toContainText('NOTICE');await expect(page.locator('#tree-privates')).toContainText('NoticeAlice');
    await page.getByRole('button',{name:'Registro NOTICE *notices*',exact:true}).click();await expect(page.locator('#message-input')).toBeDisabled();await expect(page.locator('#messages')).toContainText('Aviso agrupado de Alice');await expect(page.locator('#messages')).toContainText('Aviso agrupado de Bob');
    expect(await page.evaluate(()=>network(config.profiles[0].id).conversations.get('noticealice').messages.at(-1).text)).toBe('Aviso agrupado de Alice');
    await page.evaluate(async()=>{Object.assign(config.settings,window.__noticeCopySettings);await persist();choose(config.profiles[0].id,'#dreams');});

    console.log('Prueba Electron: aprobación de certificado TLS por red');
    await page.keyboard.press('Control+n');
    await page.locator('#profile-name').fill('TLS local');await page.locator('#profile-host').fill('127.0.0.1');await page.locator('#profile-port').fill(String(tlsServer.address().port));await page.locator('#profile-nick').fill('TLSNick');await page.locator('#profile-channels').fill('');
    await page.getByRole('button',{name:'Guardar y conectar',exact:true}).click();
    await expect(page.locator('#certificate-dialog')).toBeVisible();
    await expect(page.locator('#certificate-dialog')).toContainText('Huella SHA-256');expect(tlsLines).toHaveLength(0);
    await page.getByRole('button',{name:'Aceptar y guardar para esta red',exact:true}).click();
    await expect(page.locator('#connection-button')).toHaveAttribute('aria-label','Desconectar');
    expect(tlsLines.some(line=>line==='NICK TLSNick')).toBe(true);
    const trust=JSON.parse(fs.readFileSync(path.join(dataPath,'server-certificates.json'),'utf8'));expect(Object.values(trust).some(c=>c.port===tlsServer.address().port)).toBe(true);
    await page.locator('#connection-button').click();await expect(page.locator('#connection-button')).toHaveAttribute('aria-label','Conectar');await page.locator('#connection-button').click();
    await expect(page.locator('#connection-button')).toHaveAttribute('aria-label','Desconectar');await expect(page.locator('#certificate-dialog')).not.toBeVisible();

    console.log('Prueba Electron: error FTS simulado no bloquea JOIN ni el cuadro de escritura');
    const historyNetwork=await page.evaluate(()=>config.profiles[0].id);
    await page.evaluate(async id=>{config.settings.historyEnabled=true;config.settings.historyRoomRows=0;await persist();choose(id,'#dreams');await window.dreams.send({id,target:'#dreams',text:'/part #dreams'});},historyNetwork);
    await expect(page.locator('#message-input')).toBeDisabled();
    await app.evaluate(({app})=>{const path=process.mainModule.require('node:path');const {HistoryStore}=process.mainModule.require(path.join(app.getAppPath(),'src/services/history.js'));global.__historyAppendBeforeTest=HistoryStore.prototype.append;global.__failedHistoryAttempts=0;HistoryStore.prototype.append=function(){global.__failedHistoryAttempts++;throw Error('fts5: corruption found reading blob (simulado) from table search');};});
    try{
      await page.evaluate(id=>window.dreams.send({id,target:'*',text:'/join #dreams'}),historyNetwork);
      await expect(page.locator('#message-input')).toBeEnabled();await expect(page.locator('#toast')).toContainText('historial SQLite');
      await page.locator('#message-input').fill('Chat disponible con historial en pausa');await page.locator('#message-input').press('Enter');await expect.poll(()=>received.some(l=>l.includes('Chat disponible con historial en pausa'))).toBe(true);
      expect(await app.evaluate(()=>global.__failedHistoryAttempts)).toBe(1);
      await page.evaluate(id=>choose(id,'*'),historyNetwork);await expect(page.locator('#messages')).toContainText('historial SQLite');
    }finally{await app.evaluate(({app})=>{const path=process.mainModule.require('node:path');process.mainModule.require(path.join(app.getAppPath(),'src/services/history.js')).HistoryStore.prototype.append=global.__historyAppendBeforeTest;delete global.__historyAppendBeforeTest;});}

    console.log('Prueba Electron: rechazo G-line conserva motivo en Status sin depender de filtros');
    const denyServer=net.createServer(socket=>{socket.on('error',()=>{});socket.end(':denied 465 * :G-lined: motivo de prueba\r\n');});
    await new Promise(resolve=>denyServer.listen(0,'127.0.0.1',resolve));
    try{
      await page.keyboard.press('Control+n');await page.locator('#profile-name').fill('Red rechazada');await page.locator('#profile-host').fill('127.0.0.1');await page.locator('#profile-port').fill(String(denyServer.address().port));await page.locator('#profile-nick').fill('DeniedNick');await page.locator('#profile-channels').fill('');await page.locator('#profile-tls').uncheck();
      await page.getByRole('button',{name:'Guardar y conectar',exact:true}).click();
      await expect(page.locator('#messages')).toContainText('G-lined: motivo de prueba');await expect(page.locator('#toast')).toContainText('G-lined: motivo de prueba');expect(await page.evaluate(()=>network(active.id).state)).toBe('disconnected');
      expect((await page.evaluate(()=>window.dreams.advanced('notifications.list'))).some(e=>e.kind==='connection'&&e.text.includes('G-lined'))).toBe(true);
    }finally{denyServer.close();}

    await closeApplication(app); app = null;

    fs.writeFileSync(path.join(dataPath, 'settings.json'), '{broken-settings');
    console.log('Prueba Electron: '+(process.env.DREAMS_BINARY?'ejecutable empaquetado':'código fuente')+' · abrir');
    app = await electron.launch({ args, env, timeout:20000, ...(process.env.DREAMS_BINARY?{executablePath:process.env.DREAMS_BINARY}:{}) }); page = await app.firstWindow({timeout:20000});
    // Ozone headless reports a 1px display; exercise the desktop suite at a desktop size.
    if(process.platform==='linux')await app.evaluate(({BrowserWindow})=>BrowserWindow.getAllWindows()[0].setSize(1000,800));
    await page.waitForLoadState('load');await page.waitForFunction(()=>window.dreamsUIReady===true);await page.bringToFront();
    await expect(page.locator('#conversation-title')).toHaveText('Bienvenido a DreamsIRC Windows');
    await expect(page.locator('#network-select')).toHaveValue('');await page.locator('#network-select').selectOption('__add_network__');await expect(page.locator('#network-dialog')).toBeVisible();await page.locator('#network-dialog [data-close="network-dialog"]').first().click();await expect(page.locator('#network-select')).toHaveValue('');await page.locator('#network-select').selectOption('__add_network__');await expect(page.locator('#network-dialog')).toBeVisible();await page.locator('#network-dialog [data-close="network-dialog"]').first().click();
    await expect(page.locator('#toast')).toContainText('No se pudo leer la configuración');
    expect(fs.readdirSync(dataPath).some(name => name.startsWith('settings.json.recovery-'))).toBe(true);
    expect(fs.readFileSync(path.join(dataPath, 'startup.log'), 'utf8')).toContain('Inicio ' + require('../package.json').version);
    expect(rendererErrors).toEqual([]);
    console.log('PASS: Electron startup, real IPC/IRC, private/channel isolation, drafts, multiline, WHOIS, channel modes, both panel widths, PART/rejoin, second launch, window geometry, single instance, settings recovery, SQLite history, script aliases, themes and startup log.');
  } catch(error){
    const log=path.join(profileDirectory,'startup.log');if(fs.existsSync(log))console.error('Registro de la aplicación de prueba:\n'+fs.readFileSync(log,'utf8'));throw error;
  } finally {
    if (app) try{await closeApplication(app);}catch(error){console.error(error.message);} for (const socket of sockets) socket.destroy(); server.close(); tlsServer.close(); fs.rmSync(root, { recursive: true, force: true, maxRetries:10, retryDelay:100 });
  }
}
run().catch(e => { console.error(e); process.exitCode = 1; });
