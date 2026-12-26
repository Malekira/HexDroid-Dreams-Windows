'use strict';
class EventBatcher {
 constructor(send,{delay=12,limit=128}={}){this.send=send;this.delay=delay;this.limit=limit;this.pending=[];}
 push(event){this.pending.push(event);if(this.pending.length>=this.limit){this.flush();return;}if(!this.timer){this.timer=setTimeout(()=>this.flush(),this.delay);this.timer.unref();}}
 flush(){clearTimeout(this.timer);this.timer=null;if(!this.pending.length)return;const events=this.pending;this.pending=[];this.send(events);}
 clear(){clearTimeout(this.timer);this.timer=null;this.pending=[];}
}
module.exports={EventBatcher};
