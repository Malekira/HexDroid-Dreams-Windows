'use strict';
// Merely receiving IRC events must never start a game engine.
class LazyGame {
 constructor({enabled,create,activate}){Object.assign(this,{enabled,create,activate});this.instance=null;}
 sync(){
  if(!this.enabled()){
   if(this.instance){this.instance.prune();this.instance.close();this.instance=null;}
  }else if(!this.instance)this.instance=this.create();
  else this.instance.prune();
 }
 get(){this.activate?.();if(!this.instance||!this.enabled())this.sync();if(!this.instance)throw Error('Activá el juego antes de usarlo.');return this.instance;}
 prune(){this.sync();}
 receive(...args){return this.instance?.receive(...args)||false;}
 disconnect(...args){return this.instance?.disconnect(...args);}
 nickChange(...args){return this.instance?.nickChange(...args);}
 close(){this.instance?.close();this.instance=null;}
}
module.exports={LazyGame};
