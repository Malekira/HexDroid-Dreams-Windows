"use strict";
const fs = require("node:fs"),
  path = require("node:path");
const { IrcClient } = require("../irc");
const { SessionManager } = require("./sessions");
const { SecretVault } = require("./vault");
const { HistoryStore } = require("./history");
const { CryptoManager, validateTargets } = require("../crypto/manager");
const { ScriptManager } = require("../scripts/manager");
const { DccManager } = require("./dcc");
const { ProtocolLog } = require("./protocol-log");
const { ScriptMedia } = require("./script-media");
const { WebClient, imageMime, titleOf } = require("./web");
const { executeInput } = require("../commands");
const { guardHistoryWrite } = require("./history-guard");
class Runtime {
  constructor({ directory, electron, getWindow, getConfig, saveConfig, beginRestore, emit }) {
    Object.assign(this, {
      directory,
      electron,
      getWindow,
      getConfig,
      saveConfig,
      beginRestore,
      emit,
    });
    this.statusActivity=new (require('./status-activity').StatusActivity)();
    const deliver=this.emit;
    this.emit=(id,type,data)=>{if(type==='message'&&data.scriptOutput)this.logMircEcho(id,data);if(type==='status'&&data.state==='disconnected')this.mircHeldHistory?.delete(id);if(type==='mirc-tip')this.mircTip(id,data);if(type==='mirc-window'){type='script-conversation';data={target:'*addon-'+data.name.slice(1)+'*',operation:data.operation};}if(type==='script-conversation')this.mirc?.query(id,data.target,data.operation==='open');if(type==='query')this.mirc?.query(id,data.target);const saved=this.statusActivity.record(id,type,data);deliver(id,type,saved?{...data,time:saved.time,statusEventId:saved.statusEventId}:data);};
    this.identityTracker=new (require('./identity-tracker').IdentityTracker)(directory,{error:text=>this.emit(null,'tracker-error',{text}),changed:()=>this.emit(null,'tracker-changed',{}),match:data=>{const criteria=data.watches.map(w=>({nick:'nick',host:'host contiene',ident:'ident contiene'}[w.type])+': '+w.value).join(' · ');this.recordWatch(data.network,{kind:'tracking',nick:data.nick,host:data.host,ident:data.ident,text:'Seguimiento · '+(data.old?data.old+' → ':'')+data.nick+(data.host?' ('+(data.ident?data.ident+'@':'')+data.host+')':'')+' · '+criteria+' · '+data.evidence});}});
    this.memory = new Map();
    this.cryptoAdapters = new Map();
    this.queues = new Map();
    this.sts = {};
    this.mediaCache = new Map();
    this.avatarStore=new (require("./avatar-store").AvatarStore)(directory);
    this.avatarCache=new Map();this.pendingCertificates=new Map();this.trustedCertificates={};
    try{this.trustedCertificates=JSON.parse(fs.readFileSync(path.join(directory,'server-certificates.json'),'utf8'));}catch{}
    this.launchers = new Map();
    this.badge = 0;
    this.notificationLog = [];
    this.nickHistory=new (require('./nick-history').NickHistory)(directory);
    this.autoAway=new (require('./auto-away').AutoAway)();

    try {
      this.sts = JSON.parse(
        fs.readFileSync(path.join(directory, "sts.json"), "utf8"),
      );
    } catch {}
    this.vault = new SecretVault(directory, electron.safeStorage);
    let historyDirectory = directory;
    try {
      historyDirectory = JSON.parse(
        fs.readFileSync(path.join(directory, "history-folder.json"), "utf8"),
      ).directory;
    } catch {}
    this.history = new HistoryStore(historyDirectory);
    this.textLogs=new (require("./html-logs").HtmlLogs)(directory);
    try{const selected=JSON.parse(fs.readFileSync(path.join(directory,"text-log-folder.json"),"utf8")).directory;if(typeof selected==="string"&&path.isAbsolute(selected))this.textLogs.directory=selected;}catch{}
    this.protocolLog = new ProtocolLog(directory, electron.safeStorage);
    this.crypto = new CryptoManager(directory, this.vault);
    this.sessions = new SessionManager({
      credentials: (id) => this.credentials(id),
      policy: (host) => this.sts[host],
      clientFactory: (profile, secrets) => {
        const c = new IrcClient({...profile,ownAvatarTemplate:profile.photoUrl||this.getConfig().settings.avatarUrlTemplate||'https://chat-avatars.chateagratis.net/avatar/Chat/{Nick}.png',avatarDiscovery:this.getConfig().settings.mediaEnabled!==false&&this.getConfig().settings.autoAvatars===true&&(this.getConfig().settings.showAvatars!==false||this.getConfig().settings.showMessageAvatars!==false)}, secrets);
        this.cryptoAdapters.set(profile.id, this.crypto.attach(profile.id, c));
        return c;
      },
    });
    this.awayTimer=setInterval(()=>{try{this.autoAway.tick([...this.sessions.sessions.values()].map(s=>({id:s.profile.id,client:s.stopped?null:s.client})),this.getConfig().settings,this.electron.powerMonitor?.getSystemIdleTime()||0);}catch(e){this.emit(null,'problem',{text:e.message});}},1000);this.awayTimer.unref();
    this.web = new WebClient({
      canConnect: () =>
        ![...this.sessions.sessions.values()].some(
          (s) => !s.stopped && s.profile.proxy,
        ),
    });
    this.photoAccounts = new (require('./photo-account').PhotoAccount)(this);
    this.scripts = new ScriptManager(directory, {
      web: this.web,
      host: (a, f) => this.scriptAction(a, f),
      getState: (id) =>
        this.vault.available()
          ? this.vault.get("script-state:" + id) || {}
          : {},
      fields: (f) => ({
        me: this.sessions.get(f?.network)?.nick || "",
        settings: {
          applang: electron.app.getLocale().split("-")[0],
          lang: electron.app.getLocale().split("-")[0],
        },
        ...f,
      }),
    });
    this.mircHost = new (require('../scripts/mirc/host').MircHost)({client:id=>this.sessions.get(id),emit:(...args)=>this.emit(...args),local:(a,f)=>this.mircLocal(a,f)});
    this.mirc = new (require('../scripts/mirc/manager').MircManager)(directory,{
      session:fields=>this.sessions.get(fields.network)?.socket,
      available:fields=>!!this.sessions.get(fields.network)?.ready&&!this.sessions.get(fields.network)?.startupPending,
      error:text=>this.emit(null,'problem',{text:'Addon mIRC: '+text}),
      connections:()=>[...this.sessions.sessions].filter(([,s])=>s.client?.ready).map(([network])=>({network,buffer:'*'})),
      ui:data=>this.emit(null,'mirc-dialogs',data),
      snapshot:(fields,options)=>require('../scripts/mirc/host').snapshot(this.sessions.get(fields.network),fields,options),
      host:(actions,fields,valid)=>this.mircHost.deliver(actions,fields,valid),
      changed:()=>this.emit(null,'script-commands',{commands:this.scriptCommands(),menus:this.scripts.menus()}),
    });
    this.roomSettings=new (require('./room-settings').RoomSettings)({client:id=>this.sessions.get(id),settings:()=>this.getConfig().settings,save:settings=>{const config=structuredClone(this.getConfig());config.settings=settings;this.saveConfig(config);this.emit(null,'preferences',{settings,patch:{roomModeration:settings.roomModeration}});},emit:(...args)=>this.emit(...args)});
    this.games=new (require('../games/tictactoe').TicTacToe)({
      client:id=>this.sessions.get(id),enabled:()=>[{id:'builtin-tictactoe',name:'Ta-Te-Ti'},...this.scripts.scripts.filter(s=>s.enabled&&s.permissions.includes('ui')&&s.permissions.includes('send')&&/(?:^|\n)\s*game\.tictactoe(?:\s|$)/.test(s.source))],
      send:(id,nick,body)=>this.sessions.get(id).sendRaw('NOTICE '+nick+' :\x01'+body+'\x01'),
      protectedTarget:(id,nick)=>!!this.crypto.descriptor(id,nick),emit:data=>this.emit(null,'tictactoe',data)
    });
    this.mines=new (require('../games/minesweeper').Minesweeper)({client:id=>this.sessions.get(id),enabled:()=>this.scripts.scripts.filter(s=>s.enabled&&s.permissions.includes('ui')&&s.permissions.includes('send')&&/(?:^|\n)\s*game\.minesweeper(?:\s|$)/.test(s.source)),send:(id,nick,body)=>this.sessions.get(id).sendRaw('NOTICE '+nick+' :\x01'+body+'\x01'),protectedTarget:(id,nick)=>!!this.crypto.descriptor(id,nick),emit:data=>this.emit(null,'minesweeper',data)});
    this.uno=new (require('../games/uno').Uno)({client:id=>this.sessions.get(id),enabled:()=>this.scripts.scripts.filter(s=>s.enabled&&s.permissions.includes('ui')&&s.permissions.includes('send')&&/(?:^|\n)\s*game\.uno(?:\s|$)/.test(s.source)),send:(id,nick,body)=>this.sessions.get(id).sendRaw('NOTICE '+nick+' :\x01'+body+'\x01'),protectedTarget:(id,nick)=>!!this.crypto.descriptor(id,nick),emit:data=>this.emit(null,'uno',data)});
    this.scripts.on('changed',()=>this.uno?.prune());
    this.scripts.on('changed',()=>this.mines?.prune());
    this.scripts.on('changed',()=>this.games?.prune());
    this.scriptConversations = new (require('./script-conversations').ScriptConversations)({emit:(...args)=>this.emit(...args),client:id=>this.sessions.get(id),enabled:id=>this.scripts.scripts.some(s=>s.id===id&&s.enabled),replay:(id,data)=>{if(this.getConfig().settings.historyEnabled)guardHistoryWrite(this,id,()=>{this.history.append(id,data);this.history.prune(this.getConfig().settings.historyDays);});this.writeTextLog(id,data);this.emit(id,"message",data);}});
    this.scripts.on("changed",()=>this.scriptConversations.clean());
    this.scripts.on("ready",()=>{this.emit(null,"script-commands",{commands:this.scriptCommands(),menus:this.scripts.menus()});for(const [network,session]of this.sessions.sessions)if(session.client?.ready)this.scripts.event("SIGNAL:NETWORK_READY",{network}).catch(e=>this.scripts.report("",e.message));});
    this.scripts.on("changed",()=>this.emit(null,"script-commands",{commands:this.scriptCommands(),menus:this.scripts.menus()}));
    this.scriptMedia = new ScriptMedia({
      web: this.web,
      pick: (o) => this.pick(o),
      confirm: (m, d) => this.confirm(m, d),
      allowed: (...args) => this.scripts.allowed(...args),
      domainsFor: (...args)=>this.scripts.domainsFor(...args),
      signal: (owner, name, fields, result, args) =>
        this.scripts
          .event(
            "SIGNAL:" + name.toUpperCase(),
            {
              ...fields,
              ...result,
              __onlyScript: owner,
              __scriptCallers: [owner],
            },
            args,
          )
          .catch((e) => this.scripts.report(owner, e.message)),
    });
    try {
      this.downloadsDirectory = JSON.parse(
        fs.readFileSync(path.join(directory, "downloads-folder.json"), "utf8"),
      ).directory;
    } catch {}
    this.dcc = new DccManager({
      directory,
      settings: () => ({
        ...this.getConfig().settings,
        ...(this.downloadsDirectory
          ? { downloadsDirectory: this.downloadsDirectory }
          : {}),
      }),
      send: (id, nick, line) => this.ctcp(id, nick, line),
      canConnect: (id) =>
        !this.sessions.sessions.get(id)?.profile.proxy ||
        this.getConfig().settings.dccAllowDirect === true,
      trust: (network, nick) =>
        this.vault.available()
          ? this.vault.get("dcc-trust:" + network + ":" + nick.toLowerCase())
          : null,
      tlsMaterial: (host) => this.dccCertificate(host),
    });
    this.trackerTimer=setInterval(()=>{try{this.identityTracker.tick(this.sessions.sessions);}catch(e){this.emit(null,'tracker-error',{text:e.message});}},2000);this.trackerTimer.unref();
    this.sessions.on("event",(id,type,data)=>this.enqueue(id,type,data));
    this.crypto.on("security", (data) =>
      this.emit(data.network, "security", data),
    );
    this.scripts.on("error-report", (data) =>
      this.emit(null, "script-error", data),
    );
    this.dcc.on("update", (data) => this.emit(data.network, "dcc", data));
    this.dcc.on("chat", (data) => this.emit(data.network, "dcc-chat", data));
    this.dcc.on("problem", (text) => this.emit(null, "problem", { text }));
    this.ready=this.scripts
      .restart()
      .catch((e) => this.emit(null, "problem", { text: e.message }));
  }
  credentials(id) {
    const secrets = (
      this.memory.get(id) ||
      (this.vault.available() ? this.vault.get("network:" + id) : null) ||
      {}
    );
    const pin=this.trustedCertificates?.[id];return pin?{...secrets,tlsPin:pin}:secrets;
  }
  connect({ id, password, credentials, remember = false } = {}) {
    const originalProfile = this.getConfig().profiles.find((p) => p.id === id);
    const profile = originalProfile && {...originalProfile,notifyNicks:require("./notify-policy").names(this.getConfig(),originalProfile)};
    if (!profile) throw new Error("Guarda la red antes de conectar.");
    let secrets = { ...this.credentials(id) };
    if (password !== undefined) secrets.serverPassword = String(password);
    if (credentials?.channelKeys) {
      if (
        typeof credentials.channelKeys !== "object" ||
        Array.isArray(credentials.channelKeys) ||
        Object.keys(credentials.channelKeys).length > 100
      )
        throw new Error("Claves de canal no válidas.");
      for (const [channel, key] of Object.entries(credentials.channelKeys))
        if (
          !/^[#&+!][^\s,:\0]+$/.test(channel) ||
          typeof key !== "string" ||
          !key ||
          /[\s\0\r\n:,]/.test(key)
        )
          throw new Error("Clave de canal no válida.");
      secrets.channelKeys = credentials.channelKeys;
    }
    if (credentials?.commands) {
      if (
        !Array.isArray(credentials.commands) ||
        credentials.commands.length > 50 ||
        credentials.commands.some(
          (c) =>
            typeof c !== "string" ||
            /[\0\r\n]/.test(c) ||
            Buffer.byteLength(c) > 500,
        )
      )
        throw new Error("Comandos protegidos no válidos.");
      secrets.commands = credentials.commands;
    }
    if (credentials) {
      for (const key of [
        "serverPassword",
        "saslPassword",
        "proxyUser",
        "proxyPassword",
      ])
        if (
          typeof credentials[key] === "string" &&
          credentials[key].length <= 4096
        )
          secrets[key] = credentials[key];
    }
    this.memory.set(id, secrets);
    if (remember) this.vault.set("network:" + id, secrets);
    this.sessions.connect(profile, secrets);
    return { ok: true };
  }
  rememberMircPrivate(id,message){
    this.mircHeldHistory ||= new Map();let messages=this.mircHeldHistory.get(id);if(!messages)this.mircHeldHistory.set(id,messages=[]);
    messages.push({...message,clientId:message.clientId||'mirc-held-'+require('node:crypto').randomUUID()});if(messages.length>2000)messages.splice(0,messages.length-2000);
  }
  logMircEcho(id,output){
    if(!output.target||/^[#&+!*]/.test(output.target))return;
    const plain=require('../formatting').plain,messages=this.mircHeldHistory?.get(id)||[],match=/^\[(\d{2}:\d{2}(?::\d{2})?)\] <([^>]+)> ([\s\S]*)$/.exec(plain(output.text));
    let message={...output,time:output.time||new Date().toISOString(),clientId:'mirc-echo-'+require('node:crypto').randomUUID()};
    if(match){const fold=require('../irc').fold,matches=row=>fold(row.target)===fold(output.target)&&fold(row.nick)===fold(match[2])&&plain((row.action?'* ':'')+row.text).trim().replace(/\s+/g,' ')===match[3].trim().replace(/\s+/g,' ');let index=messages.findIndex(row=>matches(row)&&new Date(row.time).toTimeString().startsWith(match[1]));if(index<0)index=messages.findLastIndex(matches);if(index>=0)message=messages.splice(index,1)[0];}
    if(this.getConfig().settings.historyEnabled)guardHistoryWrite(this,id,()=>this.history.append(id,message));this.writeTextLog(id,message);
  }
  writeTextLog(id,message){
    if(this.getConfig().settings.textLogsEnabled===false||!this.textLogs)return;
    const profile=this.getConfig().profiles.find(p=>p.id===id);if(!profile)return;
    try{this.textLogs.configure({...this.getConfig().settings,deferWrites:true});this.textLogs.append(profile,message);}catch(error){if(!this.textLogErrorAt||Date.now()-this.textLogErrorAt>30000){this.textLogErrorAt=Date.now();this.emit(id,'problem',{text:'No se pudo guardar el historial HTML: '+error.message});}}
  }
  enqueue(id,type,data){if(this.closed)return;if(type==='delivery'){this.emit(id,type,data);return;}this.eventSchedulers||=new Map();let queue=this.eventSchedulers.get(id);if(!queue){queue=new (require('./fair-serial').FairSerial)();this.eventSchedulers.set(id,queue);}const client=this.sessions?.get?.(id);if(queue.tasks.length>4096&&client?.socket){client.runtimeReadHeld=true;client.socket.pause();}queue.add(()=>this.receive(id,type,data),type==='message'&&data.own).catch(e=>this.emit(id,'problem',{text:e.message})).finally(()=>{if(client?.runtimeReadHeld&&queue.tasks.length<1024){client.runtimeReadHeld=false;client.socket?.resume?.();}});this.queues.set(id,queue.idle());}
  async receive(id, type, data) {
    if(this.closed)return;
    this.photoAccounts?.observe(id,type,data);
    if(type==='presence-identity'){
      if(!data.host||!data.presenceKey)return;
      const address=' ('+(data.ident?data.ident+'@':'')+data.host+')';
      for(const entry of this.watchNotificationLog||[])if(entry.network===id&&entry.kind==='notify'&&entry.presenceKey===data.presenceKey&&!entry.host){entry.host=data.host;entry.ident=data.ident;entry.text=entry.text.replace(' (host no disponible)',address);this.emit(id,'watch-notification-update',{entry:{...entry}});}
      this.emit(id,'notify-host-update',{presenceKey:data.presenceKey,host:data.host,ident:data.ident,address});return;
    }
    if(type==='presence-notification'){if(!['presence','presence-nick'].includes(data.eventType))return;type=data.eventType;}
    if(type==='invitation'){Runtime.prototype.invitation.call(this,id,data);return;}
    this.roomSettings?.observe(id,type,data);
    if(type==='ctcp'&&(this.games?.receive(id,data)||this.mines?.receive(id,data)||this.uno?.receive(id,data)))return;
    if(type==='status'&&data.state==='disconnected'){this.games?.disconnect(id);this.mines?.disconnect(id);this.uno?.disconnect(id);}
    if(type==='nick'){this.games?.nickChange(id,data.old,data.nick,data.own);this.mines?.nickChange(id,data.old,data.nick,data.own);this.uno?.nickChange(id,data.old,data.nick,data.own);}
    if(type==='channel'&&data.action==='quit'){this.games?.disconnect(id,data.nick);this.mines?.disconnect(id,data.nick);this.uno?.disconnect(id,data.nick);}
    if(type==='script-raw'){
      if(data.command==='401'){this.games?.disconnect(id,data.params[1],'unavailable');this.mines?.disconnect(id,data.params[1],'unavailable');this.uno?.disconnect(id,data.params[1]);}
      if(!this.sessions.get(id)?.startupPending)await this.mirc?.event('RAW',{network:id,buffer:'*',code:data.command,nick:data.nick,text:data.params.join(' ')},data.params).catch(e=>this.emit(id,'problem',{text:'RAW mIRC: '+e.message}));return;
    }
    if(type==='startup-ready'){this.mirc?.event('CONNECT',{network:id,buffer:'*'}).catch(e=>this.emit(id,'problem',{text:e.message}));return;}
    if(type==='status'&&data.state==='disconnected'){this.mirc?.disconnect(id);this.mirc?.event('DISCONNECT',{network:id,buffer:'*'}).catch(e=>this.emit(id,'problem',{text:e.message}));}
    if(type==='channel'&&data.action==='join'&&this.mirc&&!this.sessions.get(id)?.startupPending){
      await this.mirc.event('JOIN',{network:id,buffer:data.target,chan:data.target,nick:data.nick,ident:data.ident||'',host:data.host||''},[data.target]).catch(error=>this.emit(id,'problem',{text:'Addon mIRC: '+error.message}));
    }
    if(this.mirc&&!this.sessions.get(id)?.startupPending){
      const name=type==='nick'?'NICK':type==='channel'&&data.action==='part'?data.action.toUpperCase():null;
      if(name)await this.mirc.event(name,{network:id,buffer:data.target||'*',chan:data.target||'',nick:data.old||data.nick||'',newnick:data.nick||'',host:data.host||'',ident:data.ident||'',text:data.reason||''},name==='PART'?String(data.reason||'').split(/\s+/):[data.nick||'']).catch(e=>this.emit(id,'problem',{text:'Addon mIRC: '+e.message}));
    }
    if(type==='identity-observation'){
      try{const previous=this.nickHistory?.observe(id,data)||[];if(previous.length){
        const item={nick:data.next||data.nick,text:(data.next||data.nick)+' entró antes como: '+[...new Set(previous.map(row=>row.nick))].slice(0,30).join(', ')+' · Coincidencia de host/vhost, no identidad confirmada.',category:'nick-history'};
        Runtime.prototype.recordEvent.call(this,id,item);
        const client=this.sessions?.get?.(id),rooms=new Set((this.nickHistory?.takeJoinedChannels?.(id,item.nick)||[]).filter(room=>client?.joined?.has(require('../irc').fold(room))));
        for(const target of rooms)await Runtime.prototype.receive.call(this,id,'room-event',{target,text:require('./event-style').format(item),eventType:'nick-history',nick:item.nick});
      }}catch(e){this.emit(id,'problem',{text:'Nicks de usuario: '+e.message});}
      this.identityTracker?.observe(id,{...data,server:this.sessions?.get?.(id)?.profile.host||this.getConfig().profiles?.find(p=>p.id===id)?.host||''});return;
    }
    if(type==='status'&&data.state==='disconnected'){this.identityTracker?.disconnect(id);this.nickHistory?.disconnect(id);}
    if(type==='server'&&data.target==='*rastreo*')return;
    if (type === "protocol") {
      if (this.getConfig().settings.protocolLogging)
        this.protocolLog.append(id, data.direction, data.line);
      return;
    }
    if(type==='certificate'&&!data.trusted){this.pendingCertificates.set(id,data);const s=this.sessions.sessions.get(id);if(s){s.stopped=true;clearTimeout(s.retry);}}
    if(type==="connection-error") {
      const name=this.getConfig().profiles?.find(p=>p.id===id)?.name||id;
      const text=name+" · "+(data.stage==="connect"?"No se pudo completar la conexión: ":"Problema de conexión: ")+data.reason;
      this.writeTextLog(id,{target:'*',event:true,error:true,text});
      const entry={key:require('node:crypto').randomUUID(),network:id,target:'*',kind:'connection',nick:'Servidor',text,time:new Date().toISOString(),read:false};
      this.notificationLog||=[];this.notificationLog.push(entry);if(this.notificationLog.length>500)this.notificationLog.shift();this.emit(id,'notification-entry',{entry});
      try{if(this.getConfig().settings.notifications!==false&&!this.getWindow?.()?.isFocused?.()&&this.electron?.Notification?.isSupported?.()){const popup=new this.electron.Notification({title:'DreamsIRC · Conexión · '+name,body:data.reason,silent:true});popup.show();}}catch{}
      this.emit(id,type,{...data,text});return;
    }
    if (type === "problem") {
      if(this.sessions?.get?.(id)?.lastConnectionError===String(data))return;
      this.writeTextLog(id,{target:"*",event:true,text:String(data)});
      this.emit(id, type, { text: String(data) });
      return;
    }
    if (type === "sts" && data.expires > Date.now()) {
      this.sts[this.sessions.get(id).profile.host] = data;
      fs.writeFileSync(
        path.join(this.directory, "sts.json"),
        JSON.stringify(this.sts),
      );
    }
    if((type==='presence'||type==='presence-nick')&&data.hostPending){this.emit(id,type,data);return;}
    if(type==='presence'||type==='presence-nick'){const feed=require('./notify-feed').entry(this.getConfig(),id,type,data);if(feed)Runtime.prototype.recordEvent.call(this,id,{...feed,eventKey:type==='presence-nick'?'nick:'+data.old+':'+data.newNick:undefined});}
    if((type==='presence'||type==='presence-nick')&&!data.privateOnly&&!data.initial&&!data.duplicate&&!(type==='presence'&&data.renamed)){
      const s=this.getConfig().settings,renamed=type==='presence-nick',kind=renamed?'nick':data.online?'online':'offline';
      if(!(s.mutedUsers?.[id]||[]).some(n=>[data.nick,data.old,data.newNick].some(name=>name&&require('../irc').fold(n)===require('../irc').fold(name)))){
        const text=renamed?data.old+' → '+data.newNick:data.nick+(data.online?' se conectó':' se desconectó'),name=this.getConfig().profiles?.find(p=>p.id===id)?.name||id;
        const address=data.host?' ('+(data.ident?data.ident+'@':'')+data.host+')':data.hostUnavailable?' (host no disponible)':'';Runtime.prototype.recordWatch.call(this,id,{kind:'notify',nick:data.newNick||data.currentNick||data.nick,text:'Contactos · '+name+' · '+text+address+(data.guest?' · Cambio a nick Guest; motivo no confirmado por la red.':''),host:data.host,ident:data.ident,guest:data.guest===true,time:data.time,presenceKey:data.presenceKey});
        if(require('./alert-policy').popup(s,kind))this.emit(id,'presence-alert',{text:'Contactos · '+name+' · '+text,nick:data.nick,ident:data.ident,host:data.host,hostUnavailable:data.hostUnavailable,...(renamed?{old:data.old,newNick:data.newNick}:{online:data.online})});
        if(s.notifications!==false&&s.notifyPresence!==false&&(renamed?s.notifyNickChanges!==false:data.online||s.notifyPresenceOffline!==false)){
          if(s.notifyPresenceSound!==false)this.electron.shell.beep();
          if(!this.getWindow()?.isFocused()&&this.electron.Notification.isSupported()){const n=new this.electron.Notification({title:'Contactos · '+(renamed?'Cambio de nick':name),body:text+(data.host?' · '+(data.ident?data.ident+'@':'')+data.host:data.hostUnavailable?' · Host no disponible':''),silent:true});n.show();}
        }
      }
    }
    if(type==='nick'&&(data.targets||[]).length)Runtime.prototype.recordEvent.call(this,id,{nick:data.nick,text:data.old+' → '+data.nick+' cambió de nick.',category:'nick',eventKey:'nick:'+data.old+':'+data.nick});
    if(type==='clones')Runtime.prototype.recordEvent.call(this,id,{nick:data.nicks?.[0],text:'Posibles clones (mismo host/vhost '+data.host+'): '+(data.nicks||[]).join(', '),category:'clones',eventKey:'clones:'+data.host+':'+(data.nicks||[]).join(',')});
    if(data.notificationOnly&&(type==='presence'||type==='presence-nick'))return;
    if (type === "message") {
      if(!data.account)data={...data,account:this.sessions?.get?.(id)?.userStates?.get(require("../irc").fold(data.nick))?.account||""};
      if (
        !data.own &&
        (this.getConfig().settings.ignoredUsers?.[id] || []).some(
          (n) => require('../irc').fold(n) === require('../irc').fold(data.nick),
        )
      )
        return;
      if (
        data.own &&
        /^(?:nickserv|chanserv|hostserv|operserv|auth|q)$/i.test(data.target) &&
        /^(?:identify|register|recover|ghost|release|login|set\s+password)\b/i.test(
          data.text,
        )
      )
        data = { ...data, text: "[Credenciales omitidas]" };
      data = this.cryptoAdapters.get(id).receive(data);
      if (!data) return;
      const privateMessage=!/^[#&+!]/.test(data.target);
      const eventFields={
        private:privateMessage, channel:!privateMessage, notice:!!data.notice, historical:!!data.historical, new:!data.historical, conversation:data.target,
        network: id,
        buffer: data.target,
        chan: data.target,
        nick: data.nick,
        own: !!data.own,
        text: data.text,
      };
      if(!data.own&&!data.historical&&this.mirc?.ignored(eventFields))return;
      if(privateMessage&&!data.own&&!data.historical&&!data.notice&&!require('../service-targets').isService(data.nick)){
        const receivedAt=data.time||new Date().toISOString();
        const intercepted=await this.mirc?.privateMessage({...eventFields,chan:'',action:!!data.action});
        if(intercepted?.halted){this.rememberMircPrivate(id,{...data,time:receivedAt});return;}
      }
      if(!data.own&&!data.historical&&(!privateMessage||data.notice)){const result=await this.mirc?.event(data.notice?'NOTICE':data.action?'ACTION':'TEXT',eventFields,data.text.split(/\s+/));if(result?.halted)return;}
      const result=await this.scripts.event(data.action?"ACTION":"TEXT",eventFields);
      if(data.notice){const notice=await this.scripts.event("NOTICE",{...eventFields,text:result.text});result.halted ||= notice.halted;result.haltedBy ||= notice.haltedBy;result.text=notice.text;}
      if (result.halted && privateMessage && !data.own && !data.historical) { this.scriptConversations?.hold(result.haltedBy,id,data); return; }
      data = { ...data, text: result.text };
      if(data.notice){const windowEntry=require('./notice-policy').windowEntry(data,this.getConfig().settings);if(windowEntry)this.emit(id,'notice-log',windowEntry);}
      const outputs=data.notice?require('./notice-policy').destinations(data,this.getConfig().settings,this.activeConversation?.id===id?this.activeConversation:null).map(target=>({...data,target,sourceTarget:data.target})):[data];
      for(const output of outputs){if(this.getConfig().settings.historyEnabled)guardHistoryWrite(this,id,()=>{this.history.append(id,output);this.history.prune(this.getConfig().settings.historyDays);});this.writeTextLog(id,output);}
      if(!data.own&&!data.historical)this.notify(id,{...data,notificationTarget:outputs[0]?.target});
      if(data.notice){for(const output of outputs)this.emit(id,type,output);return;}

    }
    if (type === "server") {
      const r = await this.scripts.event("NUMERIC", {
        network: id,
        buffer: data.target || "*",
        text: data.text,
        code: data.code || "",
        whois: String(data.whois === true),
      });
      if (r.halted || data.routinePresence || data.routineWho || require("../status-filters").routine(data)) return;
      data = { ...data, text: r.text };
      this.writeTextLog(id,{...data,target:data.target||"*",nick:"Servidor",event:true});
      if(data.target==='*consultas*'&&this.getConfig().settings.queryHistoryEnabled!==false)guardHistoryWrite(this,id,()=>{this.history.append(id,{...data,target:'*consultas*',nick:'Servidor'});this.history.prune(this.getConfig().settings.historyDays);});
    }
    if (
      type === "certificate" &&
      data.trusted &&
      this.sessions.get(id)?.profile.tofu
    ) {
      const secrets = this.credentials(id);
      if (!secrets.tlsPin) {
        secrets.tlsPin = { fingerprint: data.fingerprint, pem: data.pem };
        this.vault.set("network:" + id, secrets);
        this.memory.set(id, secrets);
      }
    }
    if (type === "redact" && this.getConfig().settings.historyEnabled)
      guardHistoryWrite(this,id,()=>this.history.redact(id, data.messageId));
    if (type === "ctcp" && data.command === "DCC") {
      try {
        this.dcc.offer(id, data.nick, data.args);
      } catch (e) {
        this.emit(id, "problem", { text: e.message });
      }
    }
    if (type === "status" && ["connected", "disconnected"].includes(data.state))
      await this.scripts.event(
        data.state === "connected" ? "CONNECT" : "DISCONNECT",
        { network: id },
      );
    if(type==='channel'&&data.action==='join')await this.scripts.event('JOIN',{network:id,buffer:data.target,chan:data.target,nick:data.nick,host:data.host||'',ident:data.ident||'',own:!!data.own});
    if(type==='nick')await this.scripts.event('NICK',{network:id,buffer:(data.targets||[])[0]||'*',chan:(data.targets||[])[0]||'*',nick:data.old,newnick:data.nick,host:data.host||'',ident:data.ident||'',own:!!data.own});
    if(type==='away-state')this.autoAway?.observe(id,data.away,this.sessions.get(id));
    if(type==='status'&&data.state==='disconnected')this.autoAway?.forget(id);
    if(type==='status')this.writeTextLog(id,{target:'*',event:true,text:data.text||data.state});
    const roomEvents=[];
    const event=(target,text)=>{if(/^[#&+!]/.test(target||''))roomEvents.push({target,event:true,time:data.time,text});};
    if(type==='room-event')event(data.target,data.text);
    if(type==='channel')event(data.target,(data.nick||'')+' '+({join:'entró en la sala',part:'salió de la sala',quit:'se desconectó',kick:'fue expulsado'}[data.action]||data.action)+(data.by?' por '+data.by:'')+(data.reason?' · '+data.reason:''));
    if(type==='nick')for(const target of data.targets||[])event(target,data.old+' → '+data.nick+' cambió de nick');
    if(type==='clones')event(data.target,'Posibles clones (mismo host): '+data.nicks.join(', '));
    if(type==='topic')event(data.target,'Tema de la sala: '+data.text);
    if(type==='modes')event(data.target,'Modos de la sala: '+data.text);
    for(const message of roomEvents){
      this.writeTextLog(id,message);
      if(this.getConfig().settings.historyEnabled)guardHistoryWrite(this,id,()=>{this.history.append(id,message);this.history.prune(this.getConfig().settings.historyDays);});
    }
    this.emit(id, type, data);
  }
  recordEvent(id,data){
    if(this.getConfig().settings.eventsEnabled===false)return;this.eventKeys||=new Map();const key=id+'|'+(data.eventKey||'');if(data.eventKey&&Date.now()-(this.eventKeys.get(key)||0)<3000)return;if(data.eventKey)this.eventKeys.set(key,Date.now());if(this.eventKeys.size>1000)this.eventKeys.delete(this.eventKeys.keys().next().value);
    const entry={...data,text:require('./event-style').format(data),target:'*notify*',nick:data.nick||'Eventos',event:true,eventType:'notify',activity:true,time:data.time||new Date().toISOString()};
    this.writeTextLog?.(id,entry);if(this.history&&this.getConfig().settings.historyEnabled)guardHistoryWrite(this,id,()=>this.history.append(id,entry));this.emit(id,'notify-log',entry);
  }
  recordWatch(id,data){const entry={...data,key:require('node:crypto').randomUUID(),network:id,time:data.time||new Date().toISOString(),read:false};this.watchNotificationLog ||= [];this.watchNotificationLog.push(entry);if(this.watchNotificationLog.length>500)this.watchNotificationLog.shift();this.emit(id,'watch-notification-entry',{entry});if(this.getConfig&&data.kind!=='notify')Runtime.prototype.recordEvent.call(this,id,{nick:data.nick,text:data.text,category:data.kind,time:data.time});}
  invitation(id,data){
    if(data.historical||(this.getConfig().settings.ignoredUsers?.[id]||[]).some(n=>require('../irc').fold(n)===require('../irc').fold(data.nick||'')))return;
    const text=data.nick+' te invitó a '+data.channel+'.',settings=this.getConfig().settings,privateCopy=settings.invitePrivate!==false;
    this.emit(id,'server',{target:'*',text,code:'INVITE',time:data.time});
    if(privateCopy){const message={target:data.nick,nick:data.nick,text,time:data.time,event:true,eventType:'invite',activity:true,invitation:true,channel:data.channel};this.writeTextLog?.(id,message);if(settings.historyEnabled&&this.history)guardHistoryWrite(this,id,()=>this.history.append(id,message));this.emit(id,'message',message);}
    Runtime.prototype.notify.call(this,id,{nick:data.nick,target:data.channel,notificationTarget:privateCopy?data.nick:'*',text,invitation:true,time:data.time});
  }
  notify(id, data) {
    const settings = this.getConfig().settings,
      w = this.getWindow();
    const ws = this.getConfig().workspace;
    const record = ws?.networks?.find((n) => n.id === id);
    const focused=!!w?.isFocused(),viewing=focused&&this.activeConversation?.id===id&&require('../irc').fold(this.activeConversation.target)===require('../irc').fold(data.target);
    if((settings.mutedUsers?.[id]||[]).some(n=>require('../irc').fold(n)===require('../irc').fold(data.nick||'')))return;
    const self=this.sessions.get(id)?.nick||'',plain=require('../formatting').plain(data.text||''),fold=require('../irc').fold;
    const mentioned=data.invitation===true||!!self&&fold(plain).split(/[^\p{L}\p{N}_{}|~\-]+/u).includes(fold(self))||(settings.highlightWords||[]).some(word=>fold(plain).includes(fold(word)));
    const botNotice=require('./alert-policy').botNotice(settings,data,this.sessions.get(id));
    if((mentioned||data.notice)&&!botNotice&&!data.own&&!data.historical){
      const entry={key:require('node:crypto').randomUUID(),network:id,target:data.notificationTarget||data.target,nick:data.nick||'Servidor',text:plain.slice(0,10000),kind:data.invitation?'invite':data.notice?'notice':'mention',time:data.time||new Date().toISOString(),read:false};
      this.notificationLog||=[];this.notificationLog.push(entry);if(this.notificationLog.length>500)this.notificationLog.shift();this.emit(id,'notification-entry',{entry});
    }
    const popupKind=data.invitation?'invite':data.notice?'notice':!/^[#&+!]/.test(data.target)?'private':mentioned?'mention':null;
    if(popupKind&&!botNotice&&!data.own&&!data.historical&&require('./alert-policy').popup(settings,popupKind)&&!(focused&&settings.notifyWhileFocused===false)&&!(viewing&&settings.notifyInCurrentRoom===false)&&!record?.conversations?.some(c=>fold(c.name)===fold(data.target)&&c.muted))this.emit(id,'notification-popup',{kind:popupKind,nick:data.nick,target:data.notificationTarget||data.target,text:settings.notificationPreview?plain.slice(0,200):data.invitation?'Invitación a una sala':'Nuevo mensaje'});
    if(data.invitation&&settings.notifyInvites===false)return;
    if(!(data.notice?settings.noticePopup!==false:settings.notifications)||focused&&settings.notifyWhileFocused===false||viewing&&settings.notifyInCurrentRoom===false||record?.conversations?.some(c=>require('../irc').fold(c.name)===require('../irc').fold(data.target)&&c.muted))return;
    const nick=this.sessions.get(id)?.nick||'',words=require('../irc').fold(require('../formatting').plain(data.text)).split(/[^\p{L}\p{N}_{}|~\-]+/u),privateMessage=!/^[#&+!]/.test(data.target),mention=data.invitation===true||!!nick&&words.includes(require('../irc').fold(nick))||(settings.highlightWords||[]).some(word=>data.text.toLowerCase().includes(word.toLowerCase()));
    if(!data.invitation&&!data.notice&&(privateMessage?settings.notifyPrivates===false:mention&&settings.notifyMentions===false))return;
    const sound=mention?settings.mentionSound!==false:privateMessage?settings.privateSound!==false:settings.channelSound===true;
    if(sound)this.electron.shell.beep();
    if(mention||privateMessage)this.emit(id,'attention',{target:data.invitation?(data.notificationTarget||'*'):data.target,mention,flash:settings.flashOnMention});
    if(!privateMessage&&!mention&&!data.notice)return;
    this.badge++;
    this.electron.app.setBadgeCount(this.badge);
    if (process.platform === "win32")
      w?.setOverlayIcon(
        this.electron.nativeImage.createFromPath(
          path.join(__dirname, "../assets/tray.png"),
        ),
        this.badge + " mensajes nuevos",
      );
    if ((!focused||data.notice) && this.electron.Notification.isSupported()) {
      const n = new this.electron.Notification({
        title: `${data.nick} · ${data.target}`,
        body: settings.notificationPreview
          ? data.text.slice(0, 200)
          : data.invitation ? "Invitación a una sala" : "Nuevo mensaje",
        silent: true,
      });
      n.on("click", () => {
        w?.show();
        w?.focus();
        this.emit(id, "navigate", { target: data.notificationTarget||data.target });
      });
      n.show();
    }
    if (settings.flashOnMention) w?.flashFrame(true);
  }
  async mircLocal(action,fields){
   const id=action.network||fields.network,client=this.sessions.get(id);
   if(action.type==='fullname'){
    if(typeof action.text!=='string'||/[\r\n\0]/.test(action.text)||Buffer.byteLength(action.text)>490)throw Error('Nombre real mIRC no válido.');
    const config=structuredClone(this.getConfig()),profile=config.profiles.find(p=>p.id===id);if(!profile)throw Error('Seleccioná una red.');profile.realName=action.text;this.saveConfig(config);
    if(this.sessions.sessions.get(id)?.profile)this.sessions.sessions.get(id).profile.realName=action.text;
    if(client)client.profile.realName=action.text;return;
   }

  }
  mircTip(id,data){
    try{if(this.getConfig().settings.notifications!==false&&this.electron.Notification.isSupported()){
      const tip=new this.electron.Notification({title:String(data.title||'Addon'),body:String(data.text||''),silent:true});tip.show();
    }}catch{}
  }
  scriptCommands(){return [...new Map([...this.mirc.completions(),...this.scripts.completions()].map(c=>[c.name.toLowerCase(),c])).values()];}
  async send(payload){
    const release=this.sessions?.get?.(payload.id)?.background?.holdInput?.();
    try{return await Runtime.prototype.sendInput.call(this,payload);}finally{release?.();}
  }
  async sendInput({ id, target, text }) {
    const game=/^\/tateti(?: +([^\s]+))? *$/i.exec(text);if(game)return this.games.open('builtin-tictactoe',id,game[1]||'');
    if(String(target).startsWith('*addon-'))throw Error('Ventana local de solo lectura.');
    if(target==='*notify*'||target==='*notices*')throw new Error('Esta es una ventana local de solo lectura.');
    if(target==='*consultas*'&&!text.startsWith('/'))throw new Error('Usa un comando IRC, por ejemplo /whois nick o /time, en Comandos.');
    const ignore = /^\/(ignore|unignore) +([^\s,]+)$/i.exec(text);
    if (ignore) {
      const cfg = structuredClone(this.getConfig());
      cfg.settings.ignoredUsers ||= {};
      const list = new Set(cfg.settings.ignoredUsers[id] || []);
      if (ignore[1].toLowerCase() === "ignore")
        list.add(require('../irc').fold(ignore[2]));
      else list.delete(require('../irc').fold(ignore[2]));
      cfg.settings.ignoredUsers[id] = [...list];
      const key=require('./ignored-users').networkKey,subject=(cfg.profiles||[]).find(p=>p.id===id);
      if(subject)for(const p of cfg.profiles||[])if(key(p)===key(subject))cfg.settings.ignoredUsers[p.id]=[...list];
      this.saveConfig(cfg);
      this.emit(id, "preferences", { settings: cfg.settings,patch:{ignoredUsers:cfg.settings.ignoredUsers} });
      this.emit(id, "server", { text: "Lista de ignorados actualizada." });
      return { ok: true };
    }
    const dns = /^\/dns +([a-z\d.:-]+)$/i.exec(text);
    if (dns) {
      if (this.sessions.sessions.get(id)?.profile.proxy)
        throw new Error(
          "La consulta DNS directa está desactivada al usar proxy.",
        );
      const records = await require("node:dns").promises.lookup(dns[1], {
        all: true,
      });
      this.emit(id, "server", {
        text: records.map((r) => r.address).join(", "),
      });
      return { ok: true };
    }
    const nativeInput=await this.mirc.event('INPUT',{network:id,buffer:target,chan:target,channel:/^[#&+!]/.test(target),text},text.split(/\s+/));if(nativeInput.halted)return {ok:true};
    const input = await this.scripts.event("INPUT", {
      network: id,
      buffer: target,
      chan: target,
      text,
    });
    if (input.halted) return { ok: true };
    text = input.text;
    const fields = { network: id, buffer: target, chan: target, text };
    const m = /^\/([^\s]+)\s*(.*)$/.exec(text);
    if (m) {
      const result = await this.scripts.alias(m[1], fields, m[2].split(/\s+/));
      if (result.handled) return { ok: true };
      if ((await this.mirc.alias(m[1],fields,m[2].split(/\s+/).filter(Boolean))).handled) return {ok:true};
    }
    if(/^\/quit(?:\s|$)/i.test(text)){const reason=text.replace(/^\/quit\s*/i,'');if(/[\r\n\0]/.test(reason))throw new Error('Motivo de salida inválido.');this.sessions.disconnect(id,reason||undefined);return {ok:true};}
    if(/^\/(away|back)(?:\s|$)/i.test(text)){const match=/^\/(away|back)\s*(.*)$/i.exec(text);this.autoAway?.setManual(id,match[1].toLowerCase()==="away"&&!!match[2],this.sessions.get(id));}
    this.autoAway?.activity(id,this.sessions.get(id),this.getConfig().settings,text);
    executeInput(this.sessions.get(id), target, text, (type, data) =>
      this.emit(id, type, data),
    );
    return { ok: true };
  }
  ctcp(id, nick, line) {
    if (
      typeof nick !== "string" ||
      /[\s\0\r\n]/.test(nick) ||
      /[\0\r\n\x01]/.test(line)
    )
      throw new Error("CTCP inválido.");
    const client = this.sessions.get(id);
    if (!client?.ready) throw new Error("La red no está conectada.");
    if (this.crypto.descriptor(id, nick))
      throw new Error(
        "No se enviará CTCP directo en una conversación cifrada.",
      );
    client.sendRaw(`PRIVMSG ${nick} :\x01${line}\x01`);
  }
  scriptLocations(){return this.locations ||= new (require('./script-locations').ScriptLocations)(this.directory,path.join(this.electron.app.isPackaged?path.dirname(process.execPath):this.electron.app.getAppPath?.()||path.resolve(__dirname,'../..'),'Scripts'));}
  async pickScript(options){const locations=this.scriptLocations(),file=await this.pick({...options,defaultPath:locations.current()});if(file)locations.remember(file);return file;}
  async saveScript(options){const locations=this.scriptLocations(),file=await this.destination({...options,defaultPath:path.join(locations.current(),options.defaultPath||'script.hex')});if(file)locations.remember(file);return file;}
  async pick(options) {
    const result = await this.electron.dialog.showOpenDialog(this.getWindow(), {
      properties: ["openFile"],
      ...options,
    });
    return result.canceled ? null : result.filePaths[0];
  }
  async destination(options) {
    const result = await this.electron.dialog.showSaveDialog(
      this.getWindow(),
      options,
    );
    return result.canceled ? null : result.filePath;
  }
  async confirm(message, detail = "") {
    const r = await this.electron.dialog.showMessageBox(this.getWindow(), {
      type: "question",
      message,
      detail,
      buttons: ["Cancelar", "Confirmar"],
      defaultId: 0,
      cancelId: 0,
    });
    return r.response === 1;
  }
  async dccCertificate(host) {
    let material = this.vault.get("dcc-certificate");
    if (!material) {
      const { generate } = require("selfsigned");
      const result = await generate([{ name: "commonName", value: host }], {
        keyType: "ec",
        curve: "P-256",
        algorithm: "sha256",
        extensions: [
          { name: "subjectAltName", altNames: [{ type: 7, ip: host }] },
        ],
      });
      material = { cert: result.cert, key: result.private };
      this.vault.set("dcc-certificate", material);
    }
    return material;
  }
  async scriptAction(action, fields) {
    if(action.type==='game.uno')return this.uno.open(fields.script,fields.network);
    if(action.type==='game.minesweeper')return this.mines.open(fields.script,fields.network);
    if(action.type==='game.tictactoe')return this.games.open('builtin-tictactoe',fields.network,action.args?.[0]||'');
    const id = fields.network,
      target = fields.buffer;
    if (["send.direct","conversation.open","conversation.close","tree.add","tree.remove"].includes(action.type)) return this.scriptConversations.action(action,fields);
    if (["media.pick", "media.upload"].includes(action.type)) {
      this.scriptMedia
        .run(action, fields)
        .catch((e) => this.scripts.report(fields.script, e.message));
      return;
    }
    if (action.type === "echo") {
      const [buffer, ...rest] = action.args;
      this.emit(id, "message", {
        target: buffer === "-s" ? "*" : buffer || target,
        text: rest.join(" "),
        event: true,
        nick: "script",
        systemSource: "script",
      });
      return;
    }
    if (action.type === "sidebar") {
      const [verb, key, command, ...label] = action.args || [];
      if (!key || key.length > 100)
        throw new Error("Lanzador de script inválido.");
      const id = fields.script + ":" + key;
      if (verb === "remove") this.launchers.delete(id);
      else if (verb === "add") {
        if (this.launchers.size >= 100)
          throw new Error("Demasiados lanzadores.");
        this.launchers.set(id, {
          id,
          script: fields.script,
          command,
          label: label.join(" ") || key,
        });
      } else throw new Error("Acción de lanzador inválida.");
      this.emit(null, "script-launchers", {
        launchers: [...this.launchers.values()],
      });
      return;
    }
    if(action.type === "tip"){const Notification=this.electron.Notification;if(Notification.isSupported()){const popup=new Notification({title:action.args?.[0]||"Script",body:(action.args||[]).slice(1).join(" ").slice(0,4000)});popup.show();}return;}
    if (["toast", "view", "view.close"].includes(action.type)) {
      this.emit(id, "script-ui", { ...action, fields, script: fields.script });
      return;
    }
    if (action.type === "raw") {
      this.sessions
        .get(id)
        ?.sendRaw(action.text || action.args?.join(" ") || "");
      return;
    }
    if (action.type === "state.set") {
      const [key, ...rest] = action.args;
      if (!key || key.length > 100 || ["__proto__","constructor","prototype"].includes(key))
        throw new Error("Clave de configuración inválida.");
      const state = this.vault.get("script-state:" + fields.script) || {};
      state[key] = rest.join(" ");
      if (JSON.stringify(state).length > 65536)
        throw new Error("Configuración de script demasiado grande.");
      this.vault.set("script-state:" + fields.script, state);
      await this.scripts.request({
        type: "state",
        script: fields.script,
        state,
      });
      return;
    }
    if (action.type === "state.delete") {
      const state = this.vault.get("script-state:" + fields.script) || {};
      delete state[action.args[0]];
      this.vault.set("script-state:" + fields.script, state);
      await this.scripts.request({
        type: "state",
        script: fields.script,
        state,
      });
      return;
    }
    if (action.type.startsWith("age."))
      throw new Error(
        "Esta acción AGE requiere control explícito desde Cifrado.",
      );
    if (["ignore", "unignore"].includes(action.type))
      return this.send({
        id,
        target,
        text: "/" + action.type + " " + action.text,
      });
    const args = action.args || [];
    executeInput(
      this.sessions.get(id),
      target,
      "/" + action.type + " " + (action.text ?? args.join(" ")),
      (type, data) => this.emit(id, type, data),
    );
  }
  resolvePhoto(id,nick,options={}){
    const client=this.sessions.get(id),p=this.getConfig().profiles.find(p=>p.id===id),own=require('../irc').fold(client?.nick||p?.nick||'')===require('../irc').fold(nick),state=client?.userStates?.get(require('../irc').fold(nick))||{};
    return{...require('./avatar-policy').resolveAvatar({state,nick,host:p?.host,networkName:client?.networkName,serverName:client?.serverName,template:own&&p?.photoUrl||this.getConfig().settings.avatarUrlTemplate,...options}),client,version:state.avatarVersion||0};
  }
  async action(name, data = {}) {
    const id = data.network,
      client = this.sessions.get(id),
      target = data.target;
    switch (name) {
      case 'dictionary.export': {const file=await this.destination({defaultPath:'DreamsIRC-diccionario.json',filters:[{name:'Diccionario DreamsIRC',extensions:['json']}]});if(!file)return{cancelled:true};fs.writeFileSync(file,require('./dictionary-files').serializeDictionary(this.getConfig().settings.dictionary),{mode:0o600});return{ok:true};}
      case 'dictionary.import': {const file=await this.pick({filters:[{name:'Diccionario DreamsIRC',extensions:['json']}]});if(!file)return{cancelled:true};if(fs.statSync(file).size>8*1024*1024)throw Error('El archivo de diccionario supera 8 MB.');const rules=require('./dictionary-files').parseDictionary(fs.readFileSync(file,'utf8')),config=structuredClone(this.getConfig());config.settings.dictionary=require('../writing').mergeDictionary(config.settings.dictionary,rules);this.saveConfig(config);return{ok:true,dictionary:config.settings.dictionary,imported:rules.length};}
      case 'game.uno.solo':return this.uno.solo(data.owner,data.bots);
      case 'game.uno.create':return this.uno.create(data.owner,id);
      case 'game.uno.invite':return this.uno.invite(data.owner,data.game,data.nick);
      case 'game.uno.accept':return this.uno.accept(data.owner,data.game);
      case 'game.uno.start':return this.uno.start(data.owner,data.game);
      case 'game.uno.act':return this.uno.act(data.owner,data.game,data.action,data);
      case 'game.uno.next':return this.uno.nextRound(data.owner,data.game);
      case 'game.uno.end':return this.uno.end(data.owner,data.game);
      case 'game.minesweeper.solo':return this.mines.solo(data.owner,data.level);
      case 'game.minesweeper.invite':return this.mines.invite(data.owner,id,data.nick,data.level);
      case 'game.minesweeper.accept':return this.mines.accept(data.owner,data.game);
      case 'game.minesweeper.move':return this.mines.move(data.owner,data.game,data.action,data.cell);
      case 'game.minesweeper.end':return this.mines.end(data.owner,data.game);
      case 'game.minesweeper.rematch':return this.mines.rematch(data.owner,data.game);
      case 'game.tictactoe.open':return this.games.open('builtin-tictactoe',id);
      case 'game.tictactoe.solo':return this.games.solo(data.owner,id,data.level);
      case 'game.tictactoe.invite':return this.games.invite(data.owner,id,data.nick);
      case 'game.tictactoe.accept':return this.games.accept(data.owner,data.game);
      case 'game.tictactoe.move':return this.games.move(data.owner,data.game,data.cell);
      case 'game.tictactoe.end':return this.games.end(data.owner,data.game);
      case 'game.tictactoe.rematch':return this.games.rematch(data.owner,data.game);
      case 'game.tictactoe.list':return this.games.list(data.owner);

      case "theme.import": {const file=await this.pick({filters:[{name:'Tema DreamsIRC',extensions:['json']}]});if(!file)return {cancelled:true};if(fs.statSync(file).size>262144)throw Error('El tema supera 256 KB.');return {theme:require('../theme-files').parseTheme(fs.readFileSync(file,'utf8'))};}
      case "theme.export": {const text=require('../theme-files').serializeTheme(data.name||'Mi tema',data.settings||this.getConfig().settings);const file=await this.destination({defaultPath:'DreamsIRC-tema.json',filters:[{name:'Tema DreamsIRC',extensions:['json']}]});if(file)fs.writeFileSync(file,text,'utf8');return {ok:!!file};}

      case 'logs.text.list':this.textLogs.configure(this.getConfig().settings);this.textLogs.prune();return this.textLogs.describe(this.getConfig().profiles,this.getConfig().settings);
      case 'logs.text.read':return this.textLogs.read(data.id,data.offset);
      case 'logs.text.search':return this.textLogs.search(data.text,data.id,Array.isArray(data.ids)?data.ids:undefined);
      case 'logs.text.folder':{this.textLogs.flush();const directory=await this.pick({properties:['openDirectory','createDirectory']});if(!directory)return{cancelled:true};this.textLogs.directory=directory;fs.writeFileSync(path.join(this.directory,'text-log-folder.json'),JSON.stringify({directory}));return{directory};}
      case 'logs.text.status':return{directory:this.textLogs.directory,enabled:this.getConfig().settings.textLogsEnabled!==false};
      case 'logs.text.open':{const error=await this.electron.shell.openPath(this.textLogs.open());if(error)throw new Error(error);return{ok:true};}
      case 'watch.notifications.list':return this.watchNotificationLog||[];
      case 'watch.notifications.read':{const keys=new Set(Array.isArray(data.keys)?data.keys:[]);for(const item of this.watchNotificationLog||[])if(keys.has(item.key))item.read=true;return {ok:true};}
      case 'watch.notifications.clear':this.watchNotificationLog=[];return {ok:true};
      case 'notifications.list':return this.notificationLog||[];
      case 'notifications.read':{const keys=new Set(Array.isArray(data.keys)?data.keys:[]);for(const item of this.notificationLog||[])if(keys.has(item.key))item.read=true;return{ok:true};}
      case 'notifications.clear':this.notificationLog=[];return{ok:true};
      case 'photo.account.status':return this.photoAccounts.status(id);
      case 'photo.account.login':return this.photoAccounts.login(id);
      case 'photo.account.refresh':return this.photoAccounts.refresh(id);
      case 'photo.account.logout':return this.photoAccounts.logout(id);
      case 'photo.account.choose':return this.photoAccounts.choose(id);
      case 'photo.account.upload':return this.photoAccounts.upload(id,data);
      case 'identity.publish':{const p=this.getConfig().profiles.find(p=>p.id===id);if(!p)throw new Error('Guarda la red antes de publicar.');const session=this.sessions.sessions.get(id);if(session){session.profile.publishPhoto=p.publishPhoto;session.profile.photoUrl=p.photoUrl;}if(!client?.ready)return{pending:true};client.profile.publishPhoto=p.publishPhoto;client.ownAvatarTemplate=p.photoUrl||this.getConfig().settings.avatarUrlTemplate||'https://chat-avatars.chateagratis.net/avatar/Chat/{Nick}.png';return client.publishOwnAvatar(true);}
      case 'presence.sync': {
        const cfg=this.getConfig();if(!cfg.profiles.some(p=>p.id===id))throw Error('Red no válida.');
        for(const p of cfg.profiles){const names=require('./notify-policy').names(cfg,p);const session=this.sessions.sessions.get(p.id);if(session)session.profile.notifyNicks=[...names];const c=this.sessions.get(p.id);if(c){c.profile.notifyNicks=[...names];c.presence.names=[...names];if(c.ready)c.presence.start();}}
        return {ok:true};
      }
      case 'presence.privates':if(client?.ready)client.presence.watchPrivates(data.nicks);return{ok:true};
      case 'performance.startup':{const row=client?.startupTiming;if(!row)return{};const {started,...timings}=row;return timings;}
      case 'presence.status':return client?.ready?client.presence.snapshot():require("./notify-policy").names(this.getConfig(),this.getConfig().profiles.find(p=>p.id===id)||{}).map(nick=>({nick,online:null}));

      case 'tls.accept':{
        const cert=this.pendingCertificates.get(id),p=this.getConfig().profiles.find(p=>p.id===id);
        if(!cert||!p||cert.fingerprint!==data.fingerprint||cert.host!==p.host||cert.port!==p.port||!p.tls)throw new Error('La solicitud de certificado ya no corresponde a esta red.');
        this.trustedCertificates[id]={host:cert.host,port:cert.port,fingerprint:cert.fingerprint,pem:cert.pem};
        fs.writeFileSync(path.join(this.directory,'server-certificates.json'),JSON.stringify(this.trustedCertificates),{mode:0o600});this.pendingCertificates.delete(id);this.sessions.disconnect(id);this.connect({id});return{ok:true};}
      case 'room.settings.operator':return this.roomSettings.operator(id,data.channel,data.enabled===true);
      case 'room.settings.get':return this.roomSettings.get(id,data.channel);
      case 'room.settings.query':return this.roomSettings.query(id,data.channel);
      case 'room.settings.topic':return this.roomSettings.topic(id,data.channel,data.text);
      case 'room.settings.applyModes':return this.roomSettings.applyModes(id,data.channel,data.values);
      case 'room.settings.modes':return this.roomSettings.modes(id,data.channel,data.text);
      case 'room.settings.preferences':return this.roomSettings.preferences(id,data.channel,data.preferences);
      case 'bans.list':require('./moderation').request(client,data.channel,data.mode||'b',data.service||'ChanServ');return{ok:true,canRemove:require('./moderation').canModerate(client,data.channel)};
      case 'bans.context':return require('./moderation').context(client,data);
      case 'bans.add':return require('./moderation').add(client,data);
      case 'bans.remove':require('./moderation').remove(client,data);return{ok:true};
      case 'user.invite': {if(!client?.ready)throw Error('Conectate a esta red.');require('../irc').token(data.nick,'Apodo');require('./room-settings').channel(data.channel);if(!client.joined.has(require('../irc').fold(data.channel)))throw Error('Entrá en esta sala antes de invitar.');client.sendRaw('INVITE '+data.nick+' '+data.channel);return{ok:true};}
      case 'user.idle':return client?.idleQuery.query(data.nick);
      case 'user.nicks':if(!this.getConfig().profiles.some(p=>p.id===id))throw Error('Elegí una red guardada.');await this.nickHistory.importJournal();return this.nickHistory.query(id,data.query);
      case 'metadata.get':return require('./profile-metadata').snapshot(this,id);
      case 'metadata.public':return require('./profile-metadata').updatePublic(this,id,data);
      case 'metadata.profile':return require('./profile-metadata').update(this,id,data);
      case 'metadata.list':return require('./profile-metadata').command(client);
      case 'metadata.set':return require('./profile-metadata').updateEntries(this,id,{[data.key]:data.remove===true?'':data.value});
      case 'user.cached':return client?.userStates.get(require('../irc').fold(data.nick))?.whoisTime||{};
      case 'user.whois':
        if(!client?.ready)throw new Error('Conecta esta red.');require('../irc').token(data.nick,'Apodo');client.request('WHOIS '+data.nick+' '+data.nick,'*consultas*');if(client.capabilities?.has('draft/metadata-2'))client.background?.add('metadata-user:'+require('../irc').fold(data.nick),()=>client.sendRaw('METADATA '+data.nick+' LIST'));return{ok:true};
      case 'rooms.list':
        if(!client?.ready)throw new Error('Conecta esta red.');client.sendRaw('LIST');return{ok:true};
      case 'photo.load':{
        require('../irc').token(data.nick,'Apodo');
        const resolved=this.resolvePhoto(id,data.nick,{explicit:data.url,refresh:true});if(!resolved.url)throw new Error('Este usuario no anuncia una foto válida.');
        const endpoint=new URL(resolved.url);
        if(!data.url&&this.resolvePhoto(id,data.nick,{automatic:true}).blocked&&!(await this.confirm('¿Cargar la foto de '+endpoint.hostname+'?','El servidor web recibirá tu dirección IP.')))return{cancelled:true};
        const r=await this.web.request(endpoint.toString(),{domains:[endpoint.hostname],maxBytes:5242880});const currentPhoto=this.resolvePhoto(id,data.nick,{explicit:data.url});if(!currentPhoto.url||currentPhoto.client!==resolved.client||currentPhoto.version!==resolved.version)throw Error('La foto ya no está disponible.');if(r.status!==200)throw new Error('Foto no encontrada (HTTP '+r.status+').');const mime=imageMime(r.body);if(!mime)throw new Error('La dirección no devolvió una imagen.');
        const picture=this.electron.nativeImage.createFromBuffer(r.body);if(picture.isEmpty()||picture.getSize().width*picture.getSize().height>32000000)throw new Error('Imagen no válida o demasiado grande.');
        if(!data.url&&this.avatarStore){const automatic=this.resolvePhoto(id,data.nick,{automatic:true}),profile=this.getConfig().profiles?.find(p=>p.id===id),state=automatic.client?.userStates?.get(require('../irc').fold(data.nick));if(automatic.url&&profile&&state?.account){const key=this.avatarStore.key(require('./ignored-users').networkKey(profile),state.account,automatic.url);if(r.body.length<=2097152)this.avatarStore.put(key,{image:'data:'+mime+';base64,'+r.body.toString('base64'),etag:r.headers?.etag,modified:r.headers?.['last-modified']});else this.avatarStore.delete(key);}}
        const cacheId=require('node:crypto').randomUUID();if(this.mediaCache.size>=10)this.mediaCache.delete(this.mediaCache.keys().next().value);this.mediaCache.set(cacheId,{bytes:r.body,mime});return{cacheId,image:'data:'+mime+';base64,'+r.body.toString('base64')};}

      case "bouncer.list":
        if (!client?.capabilities.has("soju.im/bouncer-networks"))
          throw new Error("El servidor no admite gestionar redes soju.");
        client.sendRaw("BOUNCER LISTNETWORKS");
        return { ok: true };
      case "network.commands.get":
        return {
          commands: [
            ...(this.getConfig().profiles.find((p) => p.id === id)?.commands ||
              []),
            ...(this.credentials(id).commands || []),
          ],
        };
      case "network.commands.save": {
        if (
          typeof id !== "string" ||
          !/^[a-z\d_-]{1,80}$/i.test(id) ||
          !Array.isArray(data.commands) ||
          data.commands.length > 50 ||
          data.commands.some(
            (c) =>
              typeof c !== "string" ||
              /[\0\r\n]/.test(c) ||
              Buffer.byteLength(c) > 500,
          )
        )
          throw new Error("Comandos de conexión no válidos.");
        const protectedCommands =
          this.vault.available() ||
          data.commands.some((c) =>
            /\b(?:PASS|AUTHENTICATE|OPER|IDENTIFY|LOGIN)\b/i.test(c),
          );
        const secrets = {
          ...this.credentials(id),
          commands: protectedCommands ? data.commands : [],
        };
        if (protectedCommands || this.vault.available())
          this.vault.set("network:" + id, secrets);
        this.memory.set(id, secrets);
        return {
          ok: true,
          publicCommands: protectedCommands ? [] : data.commands,
        };
      }
      case "identity.photo": {
        const file = await this.pick({
          title: "Foto de identidad de esta red",
          filters: [
            {
              name: "Fotos",
              extensions: ["png", "jpg", "jpeg", "webp", "gif"],
            },
          ],
        });
        if (!file) return { cancelled: true };
        if (fs.statSync(file).size > 5242880)
          throw new Error("La foto debe ocupar menos de 5 MB.");
        const bytes = fs.readFileSync(file);
        if (!imageMime(bytes))
          throw new Error("Formato de imagen no compatible.");
        const image = this.electron.nativeImage.createFromBuffer(bytes);
        if (image.isEmpty()) throw new Error("No se pudo decodificar la foto.");
        const size = image.getSize();
        if (size.width * size.height > 32000000)
          throw new Error("La foto tiene demasiados píxeles.");
        return {
          image: image
            .resize({ width: Math.max(1,Math.round(size.width*Math.min(128/size.width,128/size.height))), height: Math.max(1,Math.round(size.height*Math.min(128/size.width,128/size.height))), quality: "good" })
            .toDataURL(),
        };
      }
      case "network.connect":
        return this.connect({
          id,
          credentials: data.credentials,
          remember: data.remember,
        });
      case "status":
        return {
          secureStorage: this.vault.available(),
          scripts: this.scripts.list(),
          mircScripts:this.mirc.list(),mircError:this.mirc.loadError,
          scriptRunning: !!this.scripts.worker,
          aliases:this.scripts.worker?(this.scripts.aliasNames||[]):[],
          launchers: [...this.launchers.values()].filter((l) =>
            this.scripts.scripts.some((s) => s.id === l.script && s.enabled),
          ),
          transfers: this.dcc.list(),
          crypto: this.crypto.targets,
          debug: this.scripts.debug,
        };
      case 'tracker.list':return this.identityTracker.list();
      case 'tracker.add':return this.identityTracker.add(data,this.getConfig().profiles);
      case 'tracker.remove':this.identityTracker.remove(data.watch);return{ok:true};
      case 'tracker.search':this.identityTracker.search(id);return{ok:true};
      case 'tracker.folder':{const directory=await this.pick({properties:['openDirectory','createDirectory']});if(!directory)return{cancelled:true};this.identityTracker.setFolder(directory);return{directory};}
      case 'tracker.report':return this.identityTracker.report(data.watch,this.getConfig().profiles);
      case 'tracker.openFolder':{await fs.promises.mkdir(this.identityTracker.config.reportsDirectory,{recursive:true});const error=await this.electron.shell.openPath(this.identityTracker.config.reportsDirectory);if(error)throw Error(error);return{ok:true};}
      case 'status.activity':return{messages:this.statusActivity.snapshot(id)};
      case "protocol.read":
        return this.protocolLog.read();
      case "history.folder": {
        const r = await this.electron.dialog.showOpenDialog(this.getWindow(), {
          properties: ["openDirectory", "createDirectory"],
        });
        if (r.canceled) return { cancelled: true };
        this.history.close();
        this.history = new HistoryStore(r.filePaths[0]);
        fs.writeFileSync(
          path.join(this.directory, "history-folder.json"),
          JSON.stringify({ directory: r.filePaths[0] }),
        );
        return { ok: true };
      }
      case "history.search": {
        if(data.recentConversation){const profile=this.getConfig().profiles.find(p=>p.id===id);if(!profile)throw Error('Red no disponible para recuperar el historial.');return require('./recent-history').recentHistory(this.history,this.textLogs,profile,data);}
        return this.history.query(data,600);
      }
      case "history.clear":
        if (await this.confirm("¿Eliminar todo el historial local?"))
          this.history.clear();
        return { ok: true };
      case "history.export": {
        const file=await this.destination({defaultPath:data.zip?'historial.zip':'historial.html',filters:[{name:data.zip?'HTML comprimido':'Historial HTML',extensions:[data.zip?'zip':'html']}]});
        if(!file)return{cancelled:true};
        return require('./history-export').exportHistory(file,this.history,{...data,logs:this.textLogs,profiles:this.getConfig().profiles});
      }
      case "history.server":
        client.requestHistory(target, data.limit, data.before);
        return { ok: true };
      case "typing":
        if(this.getConfig().settings.sendTyping!==false || data.state==="done")client?.sendTyping(target, data.state);
        return { ok: true };
      case "reply":
        client.sendMessage(target, data.text, false, {
          replyTo: data.messageId,
        });
        return { ok: true };
      case "reaction":
        client.react(target, data.messageId, data.emoji);
        return { ok: true };
      case "redact":
        client.redact(target, data.messageId);
        return { ok: true };
      case "read":
        this.activeConversation={id,target};if(String(target).startsWith('*addon-'))return {ok:true};
        if(!/^[#&+!*]/.test(target))this.mirc.query(id,target);
        client.markRead(target);
        return { ok: true };
      case "crypto.export": {
        if (
          !(await this.confirm(
            "¿Copiar la clave de " + target + "?",
            "El portapapeles podrá ser leído por otras aplicaciones. Comparte la clave por un medio seguro.",
          ))
        )
          return { cancelled: true };
        const key = this.vault.get("key:" + id + "\0" + target.toLowerCase());
        if (!key)
          throw new Error("No hay una clave compartida para este destino.");
        this.electron.clipboard.writeText(key);
        return { ok: true };
      }
      case "crypto.verify": {
        const age = this.cryptoAdapters.get(id).age(),
          pin = age.state.pins[data.fingerprint];
        if (!pin) throw new Error("Identidad no encontrada.");
        if (
          await this.confirm(
            "¿Has verificado esta huella por otro medio?",
            data.fingerprint,
          )
        ) {
          pin.verified = true;
          age.save();
        }
        return { ok: true };
      }
      case "crypto.status":
        return this.crypto.status(id, target);
      case "crypto.configure": {
        if (
          !(await this.confirm(
            "¿Cambiar el cifrado de " + target + "?",
            data.scheme === "none"
              ? "Los próximos mensajes se enviarán sin cifrar."
              : "Comparte las claves por un canal seguro y verifica las huellas.",
          ))
        )
          return { cancelled: true };
        const result = this.crypto.configure(id, target, data.scheme, data.key);
        if (data.scheme === "AGE" && client?.ready)
          this.cryptoAdapters.get(id).age().enable(target);
        return result;
      }
      case "crypto.confirm":
        if (
          await this.confirm(
            "¿Aceptar la nueva identidad de " + data.nick + "?",
            data.fingerprint,
          )
        )
          this.cryptoAdapters
            .get(id)
            .age()
            .confirm(data.nick, data.fingerprint);
        return { ok: true };
      case "script.reload":await this.scripts.restart();return{ok:true};
      case 'script.list':return this.scripts.list();
      case 'script.menus':return this.scripts.menus();
      case 'script.menu.run':return this.scripts.menuRun(data.script,data.key,{network:id,target:data.target||'*',buffer:data.target||'*',chan:data.target||'*',nick:data.nick||'',me:client?.nick||''});
      case 'script.help':return this.scripts.help(data.id);
      case 'script.commands':return this.scriptCommands();
      case 'script.read':return this.scripts.read(data.id);
      case 'script.validate':{if(typeof data.source!=='string'||Buffer.byteLength(data.source)>262144)throw Error('El script supera 256 KB.');new (require('../scripts/interpreter').HexVM)().install([{id:'validation',name:'validation',source:data.source,enabled:false,permissions:[],domains:[]}]);return{ok:true};}
      case 'script.save':{
        if(typeof data.name!=='string'||!data.name.trim()||data.name.length>100)throw Error('Nombre de script no válido.');
        if(data.id)return this.scripts.update(data.id,{...data,name:data.name.trim()});
        const id=this.scripts.install(data.name.trim(),data.source);await this.scripts.configure(id,{enabled:true});return this.scripts.read(id);
      }
      case 'script.mirc.dialog':return this.mirc.dialog(data.script,String(data.name),String(data.interaction),String(data.control),data.values,{network:id,buffer:target||'*'});
      case 'script.mirc.queryClosed':this.mirc.query(id,target,false);return {ok:true};
      case 'script.mirc.menus':return this.mirc.menus({network:id,buffer:target||'*',chan:target||'',nick:data.nick||'',channel:/^[#&+!]/.test(target||'')});
      case 'script.mirc.menu':return this.mirc.menu(data.script,data.key,{network:id,buffer:target||'*',chan:target||'',nick:data.nick||'',selectedNicks:data.nicks||[data.nick].filter(Boolean),channel:/^[#&+!]/.test(target||'')});
      case 'script.mirc.read':return this.mirc.read(data.id);
      case 'script.mirc.help':return this.mirc.help(data.id);
      case 'script.mirc.validate':require('../scripts/mirc/language').compile(data.source);return {ok:true};
      case 'script.mirc.save':{
        const names=[...require('../scripts/mirc/language').compile(data.source).values()].filter(a=>!a.local&&!a.name.includes('.')).map(a=>a.name);
        const collisions=this.scripts.completions().filter(a=>names.includes(a.name.toLowerCase()));if(collisions.length)throw Error('Desactivá primero el script .hex que comparte comandos: '+collisions.map(a=>a.script).join(', '));
        return this.mirc.update(data.id,data);
      }
      case 'script.textFile':{
        if(data.operation==='import'){const file=await this.pick({filters:[{name:'Lista de texto',extensions:['txt']}]});if(!file)return {cancelled:true};if(fs.statSync(file).size>65536)throw Error('El TXT supera 64 KB.');const text=fs.readFileSync(file,'utf8').replace(/^\uFEFF/,'').replace(/\r\n?/g,'\n');if(text.length>16384||text.includes('\0'))throw Error('El texto supera el límite del addon o contiene caracteres no admitidos.');return {text};}
        if(data.operation!=='export'||typeof data.text!=='string'||data.text.length>16384||data.text.includes('\0'))throw Error('Exportación de texto no válida.');
        const file=await this.destination({defaultPath:'lista.txt',filters:[{name:'Lista de texto',extensions:['txt']}]});if(!file)return {cancelled:true};fs.writeFileSync(file,data.text.replace(/\r\n?/g,'\n').replace(/\n/g,'\r\n'),{encoding:'utf8',mode:0o600});return {ok:true};
      }
      case 'script.folder':{const locations=this.scriptLocations();fs.mkdirSync(locations.folder,{recursive:true});const error=await this.electron.shell.openPath(locations.folder);if(error)throw Error(error);return {ok:true};}
      case 'script.mirc.openFile':{const file=await this.pickScript({filters:[{name:'Scripts compatibles',extensions:['mrc','xcr']}]});if(!file)return{cancelled:true};if(fs.statSync(file).size>262144)throw Error('El script supera 256 KB.');return{name:path.basename(file),source:require('../scripts/mirc/importer').decode(fs.readFileSync(file)).source};}
      case 'script.mirc.exportSource':{require('../scripts/mirc/language').compile(data.source);const file=await this.saveScript({defaultPath:path.basename(String(data.name||'addon.mrc')),filters:[{name:'Scripts compatibles',extensions:['mrc','xcr']}]});if(file)fs.writeFileSync(file,data.source,{encoding:'utf8',mode:0o600});return{ok:!!file};}
      case 'script.mirc.list':return this.mirc.list();
      case 'script.mirc.configure':return this.mirc.configure(data.id,data.enabled);
      case 'script.mirc.remove':return this.mirc.remove(data.id);
      case 'script.mirc.import': {
        const file=await this.pickScript({filters:[{name:'Addons mIRC (subconjunto compatible)',extensions:['mrc','xcr']}]});
        if(!file)return {cancelled:true};
        if(fs.statSync(file).size>262144)throw Error('El addon supera 256 KB.');
        const bytes=fs.readFileSync(file),source=require('../scripts/mirc/importer').decode(bytes).source;
        const names=new Set([...require('../scripts/mirc/language').compile(source).values()].filter(a=>!a.local&&!a.name.includes('.')).map(a=>a.name));
        const collisions=this.scripts.completions().filter(a=>names.has(a.name.toLowerCase()));
        if(collisions.length)throw Error('Desactivá primero el script .hex que comparte comandos: '+[...new Set(collisions.map(a=>a.script))].join(', ')+'.');
        return this.mirc.install(path.basename(file),bytes,{network:this.activeConversation?.id||this.getConfig().profiles[0]?.id,buffer:'*'});
      }
      case 'script.mirc.inspect': {
        const file=await this.pickScript({filters:[{name:'Addons mIRC (diagnóstico)',extensions:['mrc','xcr']}]});
        if(!file)return{cancelled:true};
        if(fs.statSync(file).size>262144)throw Error('El addon supera 256 KB.');
        return require('../scripts/mirc/importer').inspect(fs.readFileSync(file),path.basename(file));
      }
      case 'script.openFile':{const file=await this.pickScript({filters:[{name:'Scripts .hex',extensions:['hex']}]});if(!file)return{cancelled:true};if(fs.statSync(file).size>262144)throw Error('El script supera 256 KB.');return{name:path.basename(file),source:fs.readFileSync(file,'utf8')};}
      case 'script.exportSource':{if(typeof data.source!=='string'||Buffer.byteLength(data.source)>262144)throw Error('El script supera 256 KB.');const file=await this.saveScript({defaultPath:path.basename(String(data.name||'script.hex')),filters:[{name:'Scripts .hex',extensions:['hex']}]});if(file)fs.writeFileSync(file,data.source,{encoding:'utf8',mode:0o600});return{ok:!!file};}
      case "script.import": {
        const file = await this.pickScript({
          filters: [{ name: "Hex scripts", extensions: ["hex"] }],
        });
        if (!file) return { cancelled: true };
        if (fs.statSync(file).size > 262144)
          throw new Error("El script supera 256 KB.");
        const id = this.scripts.install(path.basename(file), fs.readFileSync(file, "utf8"));
        await this.scripts.configure(id, {enabled: true});
        return {id};
      }
      case "script.configure":
        this.scriptMedia.clear();
        await this.scripts.configure(data.id, data);
        return { ok: true };
      case "script.remove":
        this.scriptMedia.clear();
        await this.scripts.remove(data.id);
        return { ok: true };
      case "script.tree.list": return [...this.scriptConversations.entries.values()];
      case "script.tree.open": {
        const entry=this.scriptConversations.entries.get(data.id);if(!entry||!this.scripts.scripts.some(s=>s.id===entry.script&&s.enabled))throw Error('Entrada de script no disponible.');
        return this.scripts.alias(entry.command,{network:entry.network,buffer:'*',__onlyScript:entry.script},[]);
      }
      case "script.launcher": {
        const launcher = this.launchers.get(data.id);
        if (!launcher) throw new Error("Lanzador no disponible.");
        this.scripts.allowed(launcher.script, "ui");
        if (launcher.command.startsWith("SIGNAL:"))
          await this.scripts.event(
            launcher.command,
            {
              network: id,
              buffer: target,
              __onlyScript: launcher.script,
              __scriptCallers: [launcher.script],
            },
            [],
          );
        else
          await this.scripts.alias(
            launcher.command,
            { network: id, buffer: target, __scriptCallers: [launcher.script] },
            [],
          );
        return { ok: true };
      }
      case "script.signal": {
        this.scripts.allowed(data.script, "ui");
        const form=Object.create(null);
        if(data.form&&typeof data.form==="object"){if(Buffer.byteLength(JSON.stringify(data.form))>65536||Object.keys(data.form).length>200)throw Error("Formulario demasiado grande.");for(const [k,v]of Object.entries(data.form).slice(0,200))if(/^[a-zA-Z0-9_.-]{1,80}$/.test(k)&&["string","boolean","number"].includes(typeof v))form[k]=v;}
        const fields = {
          network: id, form, window:data.windowId||"default", selected:data.selected||"", control:data.control||"", interaction:data.interaction||"click",
          buffer: target,
          __onlyScript: data.script,
          __scriptCallers: [data.script],
        };
        const alias = await this.scripts.alias(
          String(data.signal),
          fields,
          data.args || [],
        );
        if (!alias.handled)
          await this.scripts.event(
            "SIGNAL:" + String(data.signal).toUpperCase(),
            fields,
            data.args || [],
          );
        return { ok: true };
      }
      case "dcc.folder": {
        const r = await this.electron.dialog.showOpenDialog(this.getWindow(), {
          properties: ["openDirectory", "createDirectory"],
        });
        if (r.canceled) return { cancelled: true };
        this.downloadsDirectory = r.filePaths[0];
        fs.writeFileSync(
          path.join(this.directory, "downloads-folder.json"),
          JSON.stringify({ directory: this.downloadsDirectory }),
        );
        return { ok: true };
      }
      case "dcc.cancel":
        this.dcc.cancel(data.id);
        return { ok: true };
      case "dcc.reject":
        this.dcc.cancel(data.id, true);
        return { ok: true };
      case "dcc.accept": {
        const t = this.dcc.transfers.get(data.id);
        if (!t) throw new Error("Oferta no encontrada.");
        if (t.chat) {
          if (
            !(await this.confirm(
              "¿Aceptar DCC CHAT de " + t.nick + "?",
              `Conexión directa a ${t.host}:${t.port}`,
            ))
          )
            return { cancelled: true };
          return this.dcc.accept(data.id);
        }
        const file = await this.destination({ defaultPath: t.name });
        if (!file) return { cancelled: true };
        return this.dcc.accept(data.id, {
          destination: file,
          resume: data.resume === true,
        });
      }
      case "dcc.send": {
        const file = await this.pick({
          title: "Seleccionar archivo para enviar a " + target,
        });
        return file
          ? this.dcc.sendFile(id, target, file, {
              secure: data.secure === true,
              passive: data.passive === true,
            })
          : { cancelled: true };
      }
      case "dcc.chat":
        return this.dcc.startChat(id, target, { secure: data.secure === true });
      case "dcc.message":
        this.dcc.sendChat(data.id, data.text);
        return { ok: true };
      case "dcc.trust": {
        const file = await this.pick({
          filters: [
            { name: "Certificado público", extensions: ["pem", "crt"] },
          ],
        });
        if (file) {
          const cert = fs.readFileSync(file, "utf8");
          new (require("node:crypto").X509Certificate)(cert);
          this.vault.set("dcc-trust:" + id + ":" + target.toLowerCase(), cert);
        }
        return { ok: !!file };
      }
      case "dcc.certificate": {
        const cert = (
          await this.dccCertificate(
            this.getConfig().settings.dccAddress || "127.0.0.1",
          )
        ).cert;
        const file = await this.destination({
          defaultPath: "hexdroid-dcc.crt",
        });
        if (file) fs.writeFileSync(file, cert);
        return { ok: !!file };
      }
      case "tls.import": {
        const file = await this.pick({
          filters: [
            { name: "Certificado", extensions: ["pfx", "p12", "pem", "crt"] },
          ],
        });
        if (!file) return { cancelled: true };
        if (fs.statSync(file).size > 1048576)
          throw new Error("Certificado demasiado grande.");
        const secrets = this.credentials(id);
        if (/\.(pfx|p12)$/i.test(file))
          secrets.clientCertificate = {
            pfx: fs.readFileSync(file).toString("base64"),
            passphrase: data.passphrase || "",
          };
        else secrets.ca = fs.readFileSync(file, "utf8");
        this.vault.set("network:" + id, secrets);
        this.memory.set(id, secrets);
        return { ok: true };
      }
      case "secrets.forget":
        this.vault.set("network:" + id, undefined);
        this.memory.delete(id);
        return { ok: true };
      case "backup.export": {
        if(this.backupBusy)throw Error('Ya hay un respaldo en curso.');this.backupBusy=true;
        const progress=value=>this.emit(null,'backup-progress',{operationId:data.operationId,...value});
        try{
          const selected=require('./config-selection').exportConfig(this.getConfig(),data.sections);
          if((data.includeHistory||data.includeSecrets)&&!selected.sections.includes('networks'))throw Error('Incluye redes para exportar el historial y las credenciales asociadas.');
          const file=await this.destination({defaultPath:'DreamsIRC-backup.hdb',filters:[{name:'Respaldo DreamsIRC',extensions:['hdb']}]});if(!file)return{cancelled:true};
          progress({phase:'Preparando respaldo',percent:0});
          const secrets=data.includeSecrets?{vault:this.vault.exportValues(),encryption:this.crypto.targets,scripts:this.scripts.scripts}:null;
          const ids=new Set(selected.config.profiles.map(p=>p.id));
          const history=data.includeHistory?(function*(store){for(const row of store.exportRows())if(ids.has(row.network))yield row;})(this.history):null;
          this.textLogs.flush();
          const result=await require('./backup-stream').exportFile(file,{config:selected.config,secrets,password:data.password,sections:selected.sections,history,logs:data.includeHistory?this.textLogs:null,progress});
          progress({phase:'Respaldo exportado y verificado',percent:100});return{ok:true,...result,file};
        }finally{this.backupBusy=false;}
      }
      case "backup.import": {
        if(this.backupBusy)throw Error('Ya hay un respaldo en curso.');this.backupBusy=true;
        let backup;const progress=value=>this.emit(null,'backup-progress',{operationId:data.operationId,...value});
        try{
        const file=await this.pick({filters:[{name:'Respaldo DreamsIRC Windows',extensions:['hdb','json']}]});if(!file)return{cancelled:true};
        progress({phase:'Leyendo y validando respaldo',percent:0});
        backup=await require('./backup-stream').prepareFile(file,data.password,progress);
        const selectedSections=require('./config-selection').selection(data.sections);
        backup.config=require('./config-selection').importConfig(this.getConfig(),backup.config,selectedSections,backup.sections);
        if(!selectedSections.includes('networks'))delete backup.secrets;
        if(data.includeHistory&&!selectedSections.includes('networks'))throw Error('Incluye redes para restaurar el historial asociado.');
        if(!data.includeHistory){delete backup.history;delete backup.historyFile;backup.historyCount=0;backup.logs=[];}
        if (backup.secrets) {
          if (
            !backup.secrets ||
            typeof backup.secrets !== "object" ||
            Array.isArray(backup.secrets)
          )
            throw new Error("Secretos de respaldo inválidos.");
          if (backup.secrets.encryption)
            backup.secrets.encryption = validateTargets(
              backup.secrets.encryption,
            );
          if (backup.secrets.scripts) {
            if (
              !Array.isArray(backup.secrets.scripts) ||
              backup.secrets.scripts.length > 50
            )
              throw new Error("Scripts de respaldo inválidos.");
            for (const script of backup.secrets.scripts) {
              script.enabled = false;
              script.permissions = [...require("../scripts/manager").PERMISSIONS];
              script.domains = [];
              this.scripts.validate(script);
            }
          }
          if (!this.vault.available())
            throw new Error(
              "El almacén seguro es necesario para restaurar claves y credenciales.",
            );
        }
        if (
          !(await this.confirm(
            "¿Restaurar el respaldo?",
            `Se restaurarán: ${selectedSections.join(', ')}. Las redes con el mismo identificador se actualizarán; las demás se conservan${data.includeHistory ? '. Incluye historial ('+backup.historyCount+' mensajes y '+backup.logs.length+' archivos)' : ''}. Las conexiones se cerrarán.`,
          ))
        )
          return { cancelled: true };
        this.restoringBackup=true;progress({phase:'Restaurando configuración',percent:5});
        this.sessions.close();
        await Promise.allSettled([...this.queues.values()]);this.textLogs.flush();this.nickHistory.flush();
        const previousConfig=structuredClone(this.getConfig());
        const rollbackSecrets=backup.secrets?{files:[this.vault.file,this.crypto.file,this.scripts.file].map(file=>({file,bytes:fs.existsSync(file)?fs.readFileSync(file):null})),targets:structuredClone(this.crypto.targets),scripts:structuredClone(this.scripts.scripts)}:null;
        this.history.open();this.history.db.exec('BEGIN IMMEDIATE');const installed=[];
        try{
          if(data.includeHistory&&(backup.history||backup.historyFile)){
            let restored=0;
            const clearNetworks=new Set();
            for await(const row of require('./backup-stream').messages(backup)){
              if(!clearNetworks.has(row.network)){this.history.db.prepare('DELETE FROM messages WHERE network=?').run(row.network);clearNetworks.add(row.network);}
              this.history.append(row.network,row);restored++;
              if(restored%250===0){progress({phase:'Restaurando mensajes',current:restored,total:backup.historyCount,percent:10+Math.floor(70*restored/Math.max(1,backup.historyCount))});await require('./backup-stream').tick();}
            }
          }
          let copiedLogs=0;for(const log of backup.logs){progress({phase:'Restaurando archivos de historial',current:copiedLogs,total:backup.logs.length,percent:80+Math.floor(15*copiedLogs/Math.max(1,backup.logs.length))});const target=path.join(this.textLogs.directory,...log.id.split('/')),rollback=target+'.'+require('node:crypto').randomUUID()+'.restore-old';fs.mkdirSync(path.dirname(target),{recursive:true});const existed=fs.existsSync(target);if(existed)fs.renameSync(target,rollback);installed.push({target,rollback,existed});await fs.promises.copyFile(log.file,target);copiedLogs++;}
        if (backup.secrets) {
          for (const [k, v] of Object.entries(
            backup.secrets.vault || backup.secrets,
          ))
            this.vault.set(k, v);
          if (Array.isArray(backup.secrets.encryption)) {
            this.crypto.targets = backup.secrets.encryption;
            this.crypto.write();
          }
          if (Array.isArray(backup.secrets.scripts)) {
            for (const s of backup.secrets.scripts) {
              s.enabled = false;
              s.permissions = [...require("../scripts/manager").PERMISSIONS];
              s.domains = [];
              this.scripts.validate(s);
            }
            this.scripts.scripts = backup.secrets.scripts;
            this.scripts.save();
            await this.scripts.restart();
          }
        }
          this.saveConfig(backup.config);this.history.db.exec('COMMIT');this.beginRestore?.();
        }catch(error){this.history.db.exec('ROLLBACK');if(rollbackSecrets){for(const item of rollbackSecrets.files){if(item.bytes)fs.writeFileSync(item.file,item.bytes,{mode:0o600});else fs.rmSync(item.file,{force:true});}this.vault.values=null;this.crypto.targets=rollbackSecrets.targets;this.scripts.scripts=rollbackSecrets.scripts;await this.scripts.restart();}for(const item of installed.reverse()){fs.rmSync(item.target,{force:true});if(item.existed)fs.renameSync(item.rollback,item.target);}this.saveConfig(previousConfig);throw error;}
        for(const item of installed)if(item.existed)fs.rmSync(item.rollback,{force:true});
        this.historyWriteFailure=null;this.restoreReloadPending=true;progress({phase:'Restauración completada',percent:100});
        return {ok:true,reload:true,rows:backup.historyCount,files:backup.logs.length};
        }finally{backup?.cleanup?.();this.backupBusy=false;this.restoringBackup=false;}
      }
      case "filehost.upload": {
        if (!client?.filehost || !client.profile.tls)
          throw new Error(
            "La red no anuncia un filehost utilizable mediante TLS.",
          );
        const endpoint = new URL(client.filehost);
        if (
          endpoint.protocol !== "https:" ||
          endpoint.username ||
          endpoint.password
        )
          throw new Error("Filehost HTTPS no válido.");
        const file = await this.pick({
          title: "Archivo para compartir mediante " + endpoint.hostname,
        });
        if (!file) return { cancelled: true };
        const stat = fs.statSync(file);
        if (!stat.isFile() || stat.size > 67108864)
          throw new Error("El archivo debe tener hasta 64 MB.");
        const secrets = this.credentials(id),
          password =
            client.profile.sasl === "PLAIN"
              ? secrets.saslPassword
              : secrets.serverPassword,
          user = client.profile.saslUsername || client.nick;
        const authenticated =
          endpoint.hostname.toLowerCase() ===
            client.profile.host.toLowerCase() &&
          password &&
          !user.includes(":");
        if (
          !(await this.confirm(
            "¿Subir " + path.basename(file) + "?",
            `Destino: ${endpoint.origin}\n${authenticated ? "Se autenticará con las credenciales de esta red." : "No se enviarán las credenciales IRC a este destino."}\nEl archivo puede contener metadatos personales.`,
          ))
        )
          return { cancelled: true };
        const headers = {
          "Content-Type": "application/octet-stream",
          "Content-Disposition":
            'attachment; filename="' +
            path
              .basename(file)
              .replace(/["\r\n\0]/g, "_")
              .replace(/[^\x20-\x7e]/g, "_") +
            '"',
          ...(authenticated
            ? {
                Authorization:
                  "Basic " +
                  Buffer.from(user + ":" + password).toString("base64"),
              }
            : {}),
        };
        const r = await this.web.request(endpoint.toString(), {
          domains: [endpoint.hostname],
          method: "POST",
          headers,
          body: fs.createReadStream(file),
          contentLength: stat.size,
          redirects: 0,
        });
        if (r.status !== 201 || !r.headers.location)
          throw new Error(
            "El filehost no confirmó la subida (HTTP " + r.status + ").",
          );
        const url = new URL(r.headers.location, endpoint);
        if (
          !["https:", "http:"].includes(url.protocol) ||
          url.username ||
          url.password
        )
          throw new Error("El filehost devolvió un enlace no permitido.");
        return { url: url.toString() };
      }
      case "network.icon": {
        if (!client?.networkIcon)
          throw new Error("La red no anuncia un icono.");
        return this.action("media.preview", {
          url: client.networkIcon.replace(/\{size\}/g, "64"),
        });
      }
      case 'avatars.sync':{
        this.avatarCache.clear();this.avatarStore?.clear();const s=this.getConfig().settings;
        for(const session of this.sessions.sessions.values()){const c=session.client;if(!c)continue;c.avatarDiscovery=s.mediaEnabled!==false&&s.autoAvatars===true&&(s.showAvatars!==false||s.showMessageAvatars!==false);if(!c.ready||!c.avatarDiscovery)continue;c.avatarSubscribed=false;c.syncAvatars();for(const channel of c.joined.values())c.refreshWho(channel);}return{ok:true};}
      case 'input.activity':client?.background?.activity();return{ok:true};
      case 'avatar.thumbnail':{
        const resolved=this.resolvePhoto(id,data.nick,{automatic:true}),state=resolved.client?.userStates?.get(require('../irc').fold(data.nick)),profile=this.getConfig().profiles.find(p=>p.id===id);
        if(!resolved.url||!profile||!state?.account||data.version!==resolved.version)return{stale:true};
        const key=this.avatarStore.key(require('./ignored-users').networkKey(profile),state.account,resolved.url);this.avatarStore.thumbnail(key,data.image);return{ok:true};}
      case 'avatar.load':{
        require('../irc').token(data.nick,'Apodo');
        const settings=this.getConfig().settings;if(settings.mediaEnabled===false||(settings.showAvatars===false&&settings.showMessageAvatars===false)||!settings.autoAvatars)return{disabled:true};
        if(client?.ready===false)return{deferred:true,retryAfter:750};
        const now=Date.now(),resolved=this.resolvePhoto(id,data.nick,{automatic:true,now});if(!resolved.url)return{empty:true,blocked:resolved.blocked};
        if(client?.background?.enabled&&!client.background.canLoadMedia())return{deferred:true,retryAfter:client.background.waitTime()};
        const state=client?.userStates?.get(require('../irc').fold(data.nick)),profile=this.getConfig().profiles?.find(p=>p.id===id),storeKey=this.avatarStore&&profile&&state?.account?this.avatarStore.key(require('./ignored-users').networkKey(profile),state.account,resolved.url):null,cached=storeKey?this.avatarStore.get(storeKey,now):null;
        if(cached?.fresh)return cached.negative?{empty:true}:{image:cached.image,decodeInWorker:!cached.thumbnail};
        if(this.avatarStore&&!profile)return{empty:true};
        const key=id+'|'+resolved.version+'|'+resolved.url,saved=this.avatarCache.get(key);if(saved&&now-saved.time<60000)return{image:saved.image,decodeInWorker:true};
        if(client?.background?.enabled&&!client.background.canLoadMedia())return{deferred:true,retryAfter:client.background.waitTime()};
        const response=await this.web.request(resolved.url,{domains:[new URL(resolved.url).hostname],maxBytes:2097152,headers:{...(cached?.etag?{'If-None-Match':cached.etag}:{}),...(cached?.modified?{'If-Modified-Since':cached.modified}:{})}});if(response.status===304&&cached?.image){this.avatarStore.put(storeKey,{...cached,ttl:900000},now);return{image:cached.image,decodeInWorker:!cached.thumbnail};}if(response.status===404&&storeKey){this.avatarStore.put(storeKey,{negative:true,ttl:900000},now);return{empty:true};}if(response.status!==200)throw new Error('Foto no encontrada (HTTP '+response.status+').');if(!imageMime(response.body))throw new Error('La URL de foto no devolvió una imagen compatible.');
        await new Promise(resolve=>setImmediate(resolve));
        if(client?.background?.enabled&&!client.background.canLoadMedia())return{deferred:true,retryAfter:client.background.waitTime()};
        const current=this.resolvePhoto(id,data.nick,{automatic:true,now});if(current.client!==resolved.client||current.version!==resolved.version||current.url!==resolved.url)return{stale:true};
        const image='data:'+imageMime(response.body)+';base64,'+response.body.toString('base64');if(storeKey)this.avatarStore.put(storeKey,{image,etag:response.headers?.etag,modified:response.headers?.['last-modified']},now);if(this.avatarCache.size>=64)this.avatarCache.delete(this.avatarCache.keys().next().value);this.avatarCache.set(key,{image,time:now});return{image,decodeInWorker:true};}
      case "avatar.preview":return this.action('photo.load',{network:id,nick:data.nick});
      case "media.preview": {
        const u = new URL(data.url);
        if (
          !(await this.confirm(
            "¿Cargar contenido de " + u.hostname + "?",
            "El servidor web verá tu dirección IP.",
          ))
        )
          return { cancelled: true };
        const media=require('../message-media').describe(u.toString(),data.tags);
        if(media?.kind==='youtube')return{embed:'https://www.youtube-nocookie.com/embed/'+media.id};
        const r = await this.web.request(u.toString(), {
          domains: [u.hostname],
          maxBytes: media&&['audio','video'].includes(media.kind)?26214400:5242880,
        });
        if (r.status !== 200) throw new Error("Respuesta HTTP " + r.status);
        const mime = imageMime(r.body);
        if(!mime&&media&&['audio','video'].includes(media.kind)){
          const bytes=r.body;let type;
          if(bytes.subarray(0,4).toString()==='OggS')type=media.kind==='audio'?'audio/ogg':'video/ogg';
          else if(bytes.subarray(0,4).equals(Buffer.from([0x1a,0x45,0xdf,0xa3])))type=media.kind==='audio'?'audio/webm':'video/webm';
          else if(bytes.subarray(4,8).toString()==='ftyp')type=media.kind==='audio'?'audio/mp4':'video/mp4';
          else if(bytes.subarray(0,4).toString()==='RIFF'&&bytes.subarray(8,12).toString()==='WAVE')type='audio/wav';
          else if(bytes.subarray(0,3).toString()==='ID3'||bytes.length>2&&bytes[0]===255&&(bytes[1]&224)===224)type='audio/mpeg';
          if(!type)throw Error('El enlace no devolvió audio o video compatible.');
          return{media:'data:'+type+';base64,'+bytes.toString('base64'),kind:media.kind};
        }
        let cacheId;
        if (mime) {
          cacheId = require("node:crypto").randomUUID();
          if (this.mediaCache.size >= 10)
            this.mediaCache.delete(this.mediaCache.keys().next().value);
          this.mediaCache.set(cacheId, { bytes: r.body, mime });
        }
        return mime
          ? {
              cacheId,
              image: `data:${mime};base64,${r.body.toString("base64")}`,
            }
          : { title: titleOf(r.body.toString("utf8")) };
      }
      case "media.save": {
        const image = this.mediaCache.get(data.cacheId);
        if (!image)
          throw new Error("La vista previa caducó. Vuelve a cargarla.");
        const file = await this.destination({
          defaultPath: "imagen." + image.mime.split("/")[1],
        });
        if (file) fs.writeFileSync(file, image.bytes);
        return { ok: !!file };
      }
      case "link.open": {
        const u = new URL(data.url);
        if (
          !["https:", "http:"].includes(u.protocol) ||
          u.username ||
          u.password
        )
          throw new Error("Enlace no permitido.");
        await this.electron.shell.openExternal(u.toString());
        return { ok: true };
      }
      default:
        throw new Error("Acción no reconocida.");
    }
  }
  close() {
    if(this.closed)return;this.closed=true;
    clearInterval(this.awayTimer);clearInterval(this.trackerTimer);this.identityTracker?.close();
    this.nickHistory?.close();
    this.uno?.close();
    this.mines?.close();
    this.games?.close();
    this.roomSettings?.close();
    this.sessions.close();
    this.scripts.close();
    this.mirc?.close();
    this.dcc.close();
    this.avatarStore?.close();
    this.textLogs?.close();
    this.history.close();
  }
}
module.exports = { Runtime };
