'use strict';
(()=>{
 const games=new Map(['tictactoe','minesweeper','uno'].map(type=>[type,{type,active:false,pending:[],clocks:[]} ]));
 let resizeAttached=false;
 const resize=()=>{for(const g of games.values())if(g.active)g.resize?.();};
 function activity(g,active){
  g.active=active;
  for(const clock of g.clocks){clearInterval(clock.timer);clock.timer=null;if(active)clock.timer=setInterval(clock.fn,clock.ms);}
  const needed=[...games.values()].some(g=>g.active&&g.resize);
  if(needed!==resizeAttached){window[needed?'addEventListener':'removeEventListener']('resize',resize);resizeAttached=needed;}
 }
 function deliver(g,e){if(e.enabled===false&&g.owner&&g.owner!==e.owner)return;g.owner=e.owner;activity(g,e.enabled!==false);g.listener(e);}
 window.DreamsGameUI={
  listen(type,listener){const g=games.get(type);g.listener=listener;for(const e of g.pending.splice(0))deliver(g,e);},
  resize(type,fn){const g=games.get(type);g.resize=fn;activity(g,g.active);},
  clock(type,fn,ms){const g=games.get(type);g.clocks.push({fn,ms,timer:null});activity(g,g.active);}
 };
 api.onEvent(e=>{
  const g=games.get(e.type);
  if(g){
   if(g.listener){deliver(g,e);return;}
   if(e.enabled===false&&!g.loading)return;
   g.pending.push(e);if(g.loading)return;g.loading=true;
   if(g.type!=='tictactoe'){const style=document.createElement('link');style.rel='stylesheet';style.href=g.type+'.css';document.head.append(style);}
   const script=document.createElement('script');script.src=g.type+'-ui.js';script.onerror=()=>{g.loading=false;g.pending=[];notify('No se pudo cargar el juego. Volvé a intentarlo.',true);};document.head.append(script);
  }else if(e.type==='status'){for(const item of games.values())if(item.active)item.listener?.(e);}
 });
})();
