'use strict';
// Only automatic discovery uses this queue. Login, PONG and user input stay direct.
class BackgroundIRC {
 constructor(client,{interval=750,grace=1500,now=()=>Date.now()}={}){Object.assign(this,{client,interval,grace,now});this.enabled=false;this.jobs=new Map();this.after=0;}
 start(){this.clear();this.enabled=true;this.after=this.now()+this.grace;}
 add(key,run){if(!this.enabled)return run();if(this.jobs.size>=2500&&!this.jobs.has(key))return;this.jobs.set(key,run);this.schedule();}
 activity(){if(this.enabled)this.after=this.now()+this.grace;}
 schedule(){if(this.timer||!this.jobs.size)return;this.timer=setTimeout(()=>{this.timer=null;this.flush();},this.interval);this.timer.unref?.();}
 flush(){const c=this.client;if(!c.ready||c.closed||c.startupPending||this.now()<this.after){this.schedule();return;}const first=this.jobs.entries().next();if(first.done)return;const [key,run]=first.value;this.jobs.delete(key);try{run();}catch(e){c.emit('problem',e.message);}this.after=this.now()+this.interval;this.schedule();}
 cancel(prefix){for(const key of this.jobs.keys())if(key.startsWith(prefix))this.jobs.delete(key);}
 clear(){clearTimeout(this.timer);this.timer=null;this.jobs.clear();this.enabled=false;}
}
module.exports={BackgroundIRC};
