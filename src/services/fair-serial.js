'use strict';
// One running task preserves worker state. User input may pass waiting background
// events, but never interrupts a running addon or crosses a management barrier.
class FairSerial {
 constructor(){this.tasks=[];this.running=false;this.idlePromise=Promise.resolve();}
 add(fn,priority=false,barrier=false){
  if(!this.running&&!this.tasks.length)this.idlePromise=new Promise(resolve=>this.resolveIdle=resolve);
  const result=new Promise((resolve,reject)=>{const task={fn,resolve,reject,priority,barrier};let index=this.tasks.length;if(priority){const lastBarrier=this.tasks.findLastIndex(t=>t.barrier);index=lastBarrier+1;while(index<this.tasks.length&&this.tasks[index].priority)index++;}this.tasks.splice(index,0,task);});
  if(!this.running){this.running=true;setImmediate(()=>this.next());}return result;
 }
 async next(){const task=this.tasks.shift();if(!task){this.running=false;this.resolveIdle?.();return;}try{task.resolve(await task.fn());}catch(error){task.reject(error);}setImmediate(()=>this.next());}
 idle(){return this.idlePromise;}
}
module.exports={FairSerial};
