'use strict';
// Automatic discovery yields to room entry, user input and socket backpressure.
class BackgroundIRC {
 constructor(client,{interval=750,grace=1500,now=()=>Date.now()}={}){Object.assign(this,{client,interval,grace,now});this.enabled=false;this.jobs=new Map();this.holds=new Set();this.queries=new Map();this.after=0;this.quietUntil=0;}
 start(){this.clear();this.enabled=true;this.activity();}
 add(key,run){if(!this.enabled)return run();if(this.jobs.size>=2500&&!this.jobs.has(key))return;this.jobs.set(key,run);this.schedule();}
 activity(){if(this.enabled){this.quietUntil=this.now()+this.grace;this.after=Math.max(this.after,this.quietUntil);}}
 holdInput(){const token={};this.holds.add(token);this.activity();return()=>{if(this.holds.delete(token))this.activity();};}
 holdQuery(key){this.completeQuery(key);const release=this.holdInput(),timer=setTimeout(()=>this.completeQuery(key),15000);timer.unref?.();this.queries.set(key,{release,timer});}
 completeQuery(key){const q=this.queries.get(key);if(q){clearTimeout(q.timer);q.release();this.queries.delete(key);}}
 canLoadMedia(){const c=this.client;return this.enabled&&c.ready&&!c.closed&&!c.startupPending&&!this.holds.size&&this.now()>=this.quietUntil&&!c.socket?.writableNeedDrain&&!c.socket?.writableLength;}
 canRun(){return this.canLoadMedia()&&this.now()>=this.after;}
 waitTime(){return Math.max(this.interval,this.quietUntil-this.now());}
 schedule(){if(this.timer||!this.jobs.size)return;this.timer=setTimeout(()=>{this.timer=null;this.flush();},this.interval);this.timer.unref?.();}
 flush(){if(!this.canRun()){this.schedule();return;}const first=this.jobs.entries().next();if(first.done)return;const [key,run]=first.value;this.jobs.delete(key);try{run();}catch(e){this.client.emit('problem',e.message);}this.after=Math.max(this.after,this.now()+this.interval);this.schedule();}
 cancel(prefix){for(const key of this.jobs.keys())if(key.startsWith(prefix))this.jobs.delete(key);}
 clear(){clearTimeout(this.timer);for(const key of this.queries.keys())this.completeQuery(key);this.timer=null;this.jobs.clear();this.holds.clear();this.enabled=false;}
}
module.exports={BackgroundIRC};
