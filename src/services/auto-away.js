"use strict";
class AutoAway {
  constructor() {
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
  }
  restoreNick(id,client){const saved=this.nicknames.get(id);this.nicknames.delete(id);if(saved&&client?.ready&&(saved.normal!==client.nick||saved.pending))client.sendRaw("NICK "+saved.normal);}
  activity(id,client,settings,text){if(typeof text!=="string"||text.startsWith("/")&&!text.startsWith("//")||!text.trim())return;if(this.automatic.has(id)&&settings.autoAwayReturn!==false){this.automatic.delete(id);this.pending.set(id,false);client.sendRaw("AWAY");this.restoreNick(id,client);}}
  setManual(id, away, client) {
    if(!away)this.restoreNick(id,client);
    this.automatic.delete(id);
    this.pending.delete(id);
    if (away) this.manual.add(id);
    else this.manual.delete(id);
  }
  observe(id, away, client) {
    if(!away)this.restoreNick(id,client);
    if (this.pending.get(id) === away) {
      this.pending.delete(id);
      return;
    }
    if (this.automatic.has(id) && away) return;
    this.setManual(id, away);
  }
  tick(entries, settings, idleSeconds) {
    const idle = Number.isFinite(idleSeconds) ? Math.max(0, idleSeconds) : 0;
    const shouldAway =
      settings.autoAwayEnabled === true &&
      idle >= Math.max(1, settings.autoAwayMinutes || 10) * 60;
    for (const { id, client } of entries) {
      if (!client?.ready) {
        this.forget(id);
        continue;
      }
      if(client.startupPending)continue;
      if (shouldAway && !this.automatic.has(id) && !this.manual.has(id)) {
        this.automatic.add(id);
        this.pending.set(id, true);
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
        this.pending.set(id, false);
        client.sendRaw("AWAY");
        this.restoreNick(id,client);
      }
    }
  }
}
module.exports = { AutoAway };
