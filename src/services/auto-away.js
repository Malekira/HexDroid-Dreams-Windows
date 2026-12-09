"use strict";
class AutoAway {
  constructor({ now = () => performance.now() } = {}) {
    this.now = now;
    this.lastActivity = new Map();
    this.observed = new Map();
    this.automatic = new Set();
    this.manual = new Set();
    this.pending = new Map();
    this.nicknames = new Map();
  }
  forget(id) {
    this.automatic.delete(id);
    this.manual.delete(id);
    this.pending.delete(id);
    this.nicknames.delete(id);
    this.lastActivity.delete(id);
    this.observed.delete(id);
  }
  restoreNick(id,client){const saved=this.nicknames.get(id);this.nicknames.delete(id);if(saved&&client?.ready&&(saved.normal!==client.nick||saved.pending))client.sendRaw("NICK "+saved.normal);}
  expect(id, away) {
    const queue = this.pending.get(id) || [];
    queue.push(away);
    if (queue.length > 64) queue.shift();
    this.pending.set(id, queue);
  }
  activity(id,client,settings,text){
    if(typeof text!=="string"||text.startsWith("/")&&!text.startsWith("//")||!text.trim())return;
    if(settings.autoAwayEnabled===true||this.automatic.has(id))this.lastActivity.set(id,this.now());
    if(this.automatic.has(id)&&settings.autoAwayReturn!==false){
      this.automatic.delete(id);
      this.expect(id,false);
      client.sendRaw("AWAY");
      this.restoreNick(id,client);
    }
  }
  setManual(id, away, client, expecting = true) {
    if(!away){this.restoreNick(id,client);this.lastActivity.set(id,this.now());}
    this.automatic.delete(id);
    if(expecting)this.expect(id,away);
    if (away) this.manual.add(id);
    else this.manual.delete(id);
  }
  observe(id, away, client) {
    const queue = this.pending.get(id), index = queue?.indexOf(away) ?? -1;
    if(index >= 0){
      queue.splice(0,index+1);
      if(!queue.length)this.pending.delete(id);
      this.observed.set(id,away);
      return;
    }
    if(this.observed.get(id)===away)return;
    this.observed.set(id,away);
    // Replies to older requests must not change the current automatic/manual intent.
    if(queue?.length || this.automatic.has(id)&&away)return;
    this.setManual(id,away,client,false);
  }
  tick(entries, settings, idleSeconds) {
    const idle = Number.isFinite(idleSeconds) ? Math.max(0, idleSeconds) : 0;
    const threshold = Math.max(1, settings.autoAwayMinutes || 10) * 60;
    for (const { id, client } of entries) {
      if (!client?.ready) {
        this.forget(id);
        continue;
      }
      if(client.startupPending)continue;
      const localIdle = this.lastActivity.has(id) ? Math.max(0,(this.now()-this.lastActivity.get(id))/1000) : Infinity;
      const shouldAway = settings.autoAwayEnabled === true && Math.min(idle,localIdle) >= threshold;
      if (shouldAway && !this.automatic.has(id) && !this.manual.has(id)) {
        this.automatic.add(id);
        this.expect(id, true);
        try {
          client.sendRaw(
            "AWAY :" + (settings.autoAwayMessage || "Ausente por inactividad"),
          );
          const awayNick=settings.autoAwayNick;if(settings.autoAwayNickEnabled===true&&typeof awayNick==='string'&&/^[^\s,:\x00-\x1f]{1,64}$/.test(awayNick)&&!/^[#&+!*@]/.test(awayNick)&&awayNick!==client.nick){this.nicknames.set(id,{normal:client.nick,away:awayNick,pending:true});client.sendRaw('NICK '+awayNick);}
        } catch (e) {
          this.forget(id);
          throw e;
        }
      } else if (
        this.automatic.has(id) && settings.autoAwayEnabled !== true
      ) {
        this.automatic.delete(id);
        this.expect(id, false);
        client.sendRaw("AWAY");
        this.restoreNick(id,client);
      }
    }
  }
}
module.exports = { AutoAway };
