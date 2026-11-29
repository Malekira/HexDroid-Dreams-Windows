"use strict";
const fold = (s) =>
  String(s)
    .toLowerCase()
    .replace(
      /[\[\]\\^]/g,
      (c) => ({ "[": "{", "]": "}", "\\": "|", "^": "~" })[c],
    );
function normalizeNotify(input = []) {
  if (!Array.isArray(input) || input.length > 2000)
    throw new Error("La lista Notify admite hasta 2000 apodos combinados.");
  const seen = new Set();
  return input
    .map((n) => {
      if (
        typeof n !== "string" ||
        !n ||
        n.length > 40 ||
        Buffer.byteLength(n) > 80 ||
        /^[#&+!~@%]|[\s\x00-\x1f:,]/.test(n)
      )
        throw new Error("Apodo de Notify no válido.");
      return n;
    })
    .filter((n) => {
      const key = fold(n);
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    });
}
class Presence {
  constructor(client, names = []) {
    this.client = client;
    this.names = normalizeNotify(names);
    this.privateNames=[];
    this.states = new Map();this.identities=new Map();
    this.aliases = new Map();
    this.pending = [];
    this.monitor = false;
    this.monitorLimit = Infinity;
    this.monitored = new Set();
  }
  trackedNames(){return [...new Map([...this.names,...this.privateNames].map(name=>[fold(name),name])).values()];}
  watchPrivates(names){
    if(!Array.isArray(names)||names.length>500)throw new Error('Lista de privados no válida.');
    const next=[...new Map(names.map(name=>{normalizeNotify([name]);return[fold(name),name];})).values()];
    if(JSON.stringify(next)===JSON.stringify(this.privateNames))return;
    this.privateNames=next;this.needsPrivatePoll=true;this.start();
  }
  start() {
    if(this.suspended)return;
    clearInterval(this.timer);
    this.configure(this.names);
    if (this.trackedNames().length || this.client.profile.recoverNick) {
      this.timer = setInterval(() => this.poll(), 30000);
      this.timer.unref();
    }
  }
  configure(names) {
    this.names = normalizeNotify(names);
    const tracked=new Set(this.trackedNames().map(fold));
    for (const key of this.aliases.keys())
      if (!tracked.has(key)) this.aliases.delete(key);
    for (const key of this.states.keys())
      if (!tracked.has(key)) this.states.delete(key);
    const currentTracked=new Set(this.trackedNames().map(n=>fold(this.aliases.get(fold(n))||n)));for(const key of this.identities.keys())if(!currentTracked.has(key))this.identities.delete(key);
    if (!this.client.ready || this.suspended) return;
    if (this.monitor) {
      this.client.sendRaw("MONITOR C");
      const names = [
        ...new Map(
          this.trackedNames().map((n) => {
            const current = this.aliases.get(fold(n)) || n;
            return [fold(current), current];
          }),
        ).values(),
      ];
      const selected = names.slice(0, this.monitorLimit);
      this.monitored = new Set(selected.map(fold));
      for (let i = 0; i < selected.length; i += 5)
        this.client.sendRaw("MONITOR + " + selected.slice(i, i + 5).join(","));
    }
    this.poll();
  }
  setMonitor(enabled, limit = Infinity) {
    if(enabled&&this.monitorFailed)return;
    if(this.monitor===enabled&&this.monitorLimit===limit)return;
    this.monitor = enabled;
    this.monitorLimit = limit;
    if(!enabled)this.monitored.clear();
    if (this.client.ready && !this.suspended) this.configure(this.names);
  }
  poll() {
    const c = this.client;
    if (!c.ready || c.closed || this.suspended) return;
    const names = [...new Map(this.trackedNames().map(n => {const current=this.aliases.get(fold(n))||n;return [fold(current),current];})).values()].filter(n=>!this.monitor||!this.monitored.has(fold(n)));
    if (
      c.profile.recoverNick &&
      fold(c.nick) !== fold(c.profile.nick) &&
      !names.some((n) => fold(n) === fold(c.profile.nick))
    )
      names.push(c.profile.nick);
    if (this.pending.some((q) => Date.now() - q.time < 20000)) return;
    this.pending = [];
    this.polling=true;
    try {for (let i = 0; i < names.length; i += 5)c.sendRaw("ISON " + names.slice(i, i + 5).join(" "));}
    finally {this.polling=false;}
  }
  observe(line) {
    const m = /^ISON\s+(.+)$/i.exec(line.replace(/^@[^ ]+ /, ""));
    if (m) {
      if (this.pending.length >= 200) this.pending.shift();
      this.pending.push({ names: m[1].split(/ +/), time: Date.now(), background:this.polling===true });
    }
  }
  update(nick, online, options = {}) {
    const keyNick=fold(nick);if(options.mask){const match=/^[^!\s]+!([^@\s]+)@([^\s,]+)$/.exec(options.mask);if(match){const identity={ident:match[1],host:match[2],source:options.source||'MONITOR'};this.identities.set(keyNick,identity);if(this.client.userStates){const old=this.client.userStates.get(keyNick)||{};this.client.userStates.set(keyNick,{...old,...identity});this.client.emit('user-state',{nick,...identity});}}}
    const identity=this.identities.get(keyNick)||{};
    const names = this.trackedNames().filter(
      (n) => fold(this.aliases.get(fold(n)) || n) === fold(nick),
    );
    let reset = false,
      emitted = 0;
    for (const name of names) {
      const key = fold(name),
        initial = !this.states.has(key);
      if (!initial && this.states.get(key) === online) continue;
      this.states.set(key, online);
      const currentNick = this.aliases.get(key) || name;
      this.client.emit("presence", {
        nick: name,...identity,
        online,
        initial:initial&&!(options.observed&&this.privateNames.some(n=>fold(n)===key)),
        privateOnly:!this.names.some(n=>fold(n)===key),privateWatch:this.privateNames.some(n=>fold(n)===key),
        ...(currentNick !== name ? { currentNick } : {}),
        ...(options.renamed ? { renamed: true } : {}),
        ...(emitted++ ? { duplicate: true } : {}),
      });
      if (!online && this.aliases.has(key)) {
        this.aliases.delete(key);
        reset = true;
      }
    }
    if (reset && this.monitor && this.client.ready) this.configure(this.names);
  }
  handle(m) {
    if(this.suspended)return;
    let routine=["730","731","732","733"].includes(m.command);
    const p = m.params,
      c = this.client;
    if (m.command === "JOIN") this.update(m.nick, true,{observed:true,mask:m.prefix,source:'JOIN'});
    if (m.command === "QUIT") this.update(m.nick, false,{observed:true,mask:m.prefix,source:'QUIT'});
    if (m.command === "NICK" && m.nick !== p[0]) {
      const mask=/^[^!\s]+!([^@\s]+)@([^\s,]+)$/.exec(m.prefix||'');
      const identity=mask?{ident:mask[1],host:mask[2],source:'NICK'}:this.identities.get(fold(m.nick));if(identity){this.identities.delete(fold(m.nick));this.identities.set(fold(p[0]),identity);}
      const matches = this.trackedNames().filter(
        (n) => fold(this.aliases.get(fold(n)) || n) === fold(m.nick),
      );
      for (const name of matches) {
        const key = fold(name);
        this.aliases.set(key, p[0]);
        this.states.set(key, true);
      }
      if (matches.length)
        this.client.emit("presence-nick", {
          nick: matches[0],
          watched: matches,privateOnly:matches.every(name=>!this.names.some(n=>fold(n)===fold(name))),
          ...(identity||{}),old: m.nick,
          newNick: p[0],
          online: true,
        });
      if (matches.length && this.monitor && this.client.ready)
        this.configure(this.names);
      this.update(p[0], true, { renamed: matches.length > 0 });
    }
    if(m.command==='CHGHOST'&&p[0]&&p[1]&&this.trackedNames().some(n=>fold(this.aliases.get(fold(n))||n)===fold(m.nick))){
      const identity={ident:p[0],host:p[1],source:'CHGHOST'};this.identities.set(fold(m.nick),identity);
      if(this.client.userStates){this.client.userStates.set(fold(m.nick),{...(this.client.userStates.get(fold(m.nick))||{}),...identity});this.client.emit('user-state',{nick:m.nick,...identity});}
    }
    if (m.command === "303") {
      const request = this.pending.shift();
      if (!request) return true;
      routine=request.background===true;
      const online = (p.at(-1) || "").split(/ +/).filter(Boolean);
      for (const nick of request.names)
          this.update(
            nick,
            online.some((n) => fold(n) === fold(nick)),
          );
      if (
        c.profile.recoverNick &&
        fold(c.nick) !== fold(c.profile.nick) &&
        request.names.some((n) => fold(n) === fold(c.profile.nick)) &&
        !online.some((n) => fold(n) === fold(c.profile.nick)) && Date.now()-(this.lastRecoveryAt||0)>=30000
      ){this.lastRecoveryAt=Date.now();c.sendRaw("NICK " + c.profile.nick);}
    }
    if(m.command==='303'&&!this.pending.length&&this.needsPrivatePoll){this.needsPrivatePoll=false;this.poll();}
    if (m.command === "730" || m.command === "731")
      for (const mask of (p.at(-1) || "").split(","))
        this.update(mask.split("!")[0], m.command === "730",{mask});
    if (m.command === "734") {
      this.client.sendRaw("MONITOR C");
      this.monitor = false;
      this.monitorFailed = true;
      this.monitored.clear();
      this.needsPrivatePoll = true;
      this.poll();
    }
    return routine;
  }
  snapshot() {
    return this.names.map((nick) => ({
      nick,...(this.identities.get(fold(this.aliases.get(fold(nick))||nick))||{}),
      ...(this.aliases.has(fold(nick))
        ? { currentNick: this.aliases.get(fold(nick)) }
        : {}),
      online: this.states.has(fold(nick)) ? this.states.get(fold(nick)) : null,
    }));
  }
  stop() {
    clearInterval(this.timer);
    this.pending = [];
    this.states.clear();this.identities.clear();this.lastRecoveryAt=0;this.privateNames=[];this.needsPrivatePoll=false;
    this.aliases.clear();
  }
}
module.exports = { Presence, normalizeNotify };
