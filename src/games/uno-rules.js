'use strict';
const crypto=require('node:crypto');
const COLORS=['red','yellow','green','blue'];
function deck(){const out=[];for(const color of COLORS){out.push({color,value:0});for(let value=1;value<=9;value++)for(let n=0;n<2;n++)out.push({color,value});for(const value of ['skip','reverse','draw2'])for(let n=0;n<2;n++)out.push({color,value});}for(const value of ['wild','draw4'])for(let n=0;n<4;n++)out.push({color:null,value});return out.map((c,id)=>({...c,id}));}
const CARDS=deck();
function card(id){if(!Number.isInteger(id)||!CARDS[id])throw Error('Carta no válida.');return CARDS[id];}
function points(id){const c=card(id);return c.color===null?50:typeof c.value==='number'?c.value:20;}
function shuffle(rows,randomInt=crypto.randomInt){const out=rows.slice();for(let i=out.length-1;i>0;i--){const at=randomInt(i+1);[out[i],out[at]]=[out[at],out[i]];}return out;}
class Round{
 constructor(size,{randomInt=crypto.randomInt,dealer=null,drawPile=null}={}){
  if(!Number.isInteger(size)||size<2||size>10)throw Error('UNO admite de 2 a 10 jugadores.');this.size=size;this.randomInt=randomInt;
  const selection=shuffle(CARDS.map(c=>c.id),randomInt);this.dealer=dealer??selection.slice(0,size).reduce((best,id,i,rows)=>(typeof card(id).value==='number'?card(id).value:0)>(typeof card(rows[best]).value==='number'?card(rows[best]).value:0)?i:best,0);
  this.pile=drawPile?drawPile.slice():shuffle(CARDS.map(c=>c.id),randomInt);this.hands=Array.from({length:size},()=>[]);this.discard=[];this.direction=1;this.turn=(this.dealer+1)%size;this.drawn=null;this.pending=null;this.vulnerable=null;this.winner=null;this.proof=null;this.phase='playing';this.note='Se reparten siete cartas por jugador.';
  for(let n=0;n<7;n++)for(let p=1;p<=size;p++)this.draw((this.dealer+p)%size,1);
  let top;for(let n=0;n<108;n++){top=this.pile.pop();if(card(top).value!=='draw4')break;this.pile.unshift(top);}this.discard.push(top);const c=card(top);this.color=c.color;
  if(c.value==='wild')this.phase='color';
  else if(c.value==='draw2'){this.draw(this.turn,2);this.turn=this.next(this.turn);this.note='El primer jugador roba dos y pierde su turno.';}
  else if(c.value==='skip')this.turn=this.next(this.turn);
  else if(c.value==='reverse'){this.direction=-1;this.turn=this.dealer;}
 }
 next(index,steps=1){return(index+this.direction*steps+this.size*steps)%this.size;}
 draw(index,count){const got=[];for(let i=0;i<count;i++){if(!this.pile.length&&this.discard.length>1){const top=this.discard.pop();this.pile=shuffle(this.discard,this.randomInt);this.discard=[top];}if(!this.pile.length)break;const id=this.pile.pop();this.hands[index].push(id);got.push(id);}return got;}
 matches(id){const c=card(id),top=card(this.discard.at(-1));return c.color===null||c.color===this.color||c.value===top.value;}
 canPlay(index,id){return this.phase==='playing'&&this.turn===index&&this.hands[index].includes(id)&&(this.drawn===null||this.drawn===id)&&this.matches(id);}
 draw4Legal(index){return !this.hands[index].some(id=>card(id).color===this.color);}
 finish(index){if(this.hands[index].length===0){this.winner=index;this.phase='round';this.vulnerable=null;return true;}return false;}
 action(index,action,data={}){
  if(!Number.isInteger(index)||index<0||index>=this.size)throw Error('Jugador no válido.');
  if(action==='uno'){if(this.phase!=='round'&&this.vulnerable===index&&this.hands[index].length===1){this.vulnerable=null;this.note='¡UNO!';return;}throw Error('No tenés un aviso de UNO pendiente.');}
  if(action==='catch'){if(this.phase!=='round'&&this.vulnerable!==null&&this.vulnerable!==index){this.draw(this.vulnerable,2);this.vulnerable=null;this.note='No dijo UNO: roba dos cartas.';return;}throw Error('No hay un UNO sin anunciar.');}
  if(index!==this.turn||this.phase==='round')throw Error('Esperá tu turno.');
  if(this.phase==='color'){if(action!=='color'||!COLORS.includes(data.color))throw Error('Elegí el color inicial.');this.color=data.color;this.phase='playing';return;}
  if(this.phase==='challenge'){
   if(!['take4','challenge'].includes(action))throw Error('Robá cuatro o desafiá el +4.');this.vulnerable=null;const p=this.pending;this.pending=null;this.phase='playing';
   if(action==='challenge'){this.proof={viewer:index,hand:p.hand.slice(),illegal:p.illegal};if(p.illegal){this.draw(p.actor,4);this.note='Desafío correcto: quien jugó el +4 roba cuatro.';return;}this.draw(index,6);this.note='El +4 era legal: quien desafió roba seis.';}else{this.draw(index,4);this.note='Roba cuatro y pierde su turno.';}
   this.turn=this.next(index);this.finish(p.actor);return;
  }
  if(action==='play'){
   if(!this.canPlay(index,data.card))throw Error('Esta carta no se puede jugar ahora.');const c=card(data.card);if(c.color===null&&!COLORS.includes(data.color))throw Error('Elegí el color del comodín.');
   const illegal=c.value==='draw4'&&!this.draw4Legal(index);this.vulnerable=null;this.proof=null;this.hands[index].splice(this.hands[index].indexOf(data.card),1);this.discard.push(data.card);this.color=c.color||data.color;this.drawn=null;
   if(this.hands[index].length===1&&!data.uno)this.vulnerable=index;
   this.note=data.uno&&this.hands[index].length===1?'¡UNO!':'Carta jugada.';
   if(c.value==='draw4'){this.pending={actor:index,hand:this.hands[index].slice(),illegal};this.turn=this.next(index);this.phase='challenge';return;}
   if(c.value==='reverse'){this.direction*=-1;this.turn=this.size===2?index:this.next(index);}
   else if(c.value==='skip')this.turn=this.next(index,2);
   else if(c.value==='draw2'){this.draw(this.next(index),2);this.turn=this.next(index,2);this.note='El siguiente jugador roba dos y pierde su turno.';}
   else this.turn=this.next(index);
   this.finish(index);return;
  }
  if(action==='draw'){
   if(this.drawn!==null)throw Error('Ya robaste: jugá esa carta o pasá.');this.vulnerable=null;this.proof=null;const [id]=this.draw(index,1);if(id!==undefined&&this.matches(id)){this.drawn=id;this.note='Podés jugar la carta robada o pasar.';}else{this.turn=this.next(index);this.note=id===undefined?'No quedan cartas para robar: pasa el turno.':'Carta robada; pasa el turno.';}return;
  }
  if(action==='pass'&&this.drawn!==null){this.vulnerable=null;this.drawn=null;this.turn=this.next(index);this.note='Pasa el turno.';return;}
  throw Error('Acción no disponible.');
 }
 score(){return this.winner===null?0:this.hands.reduce((sum,hand,i)=>sum+(i===this.winner?0:hand.reduce((n,id)=>n+points(id),0)),0);}
 choice(index){
  const color=COLORS.reduce((best,c)=>this.hands[index].filter(id=>card(id).color===c).length>this.hands[index].filter(id=>card(id).color===best).length?c:best,COLORS[0]);
  if(this.phase==='color')return{action:'color',color};if(this.phase==='challenge')return{action:'take4'};
  const playable=this.hands[index].filter(id=>this.canPlay(index,id)&&(card(id).value!=='draw4'||this.draw4Legal(index))).sort((a,b)=>Number(card(a).color===null)-Number(card(b).color===null)||points(b)-points(a));
  return playable.length?{action:'play',card:playable[0],color,uno:true}:{action:this.drawn===null?'draw':'pass'};
 }
}
module.exports={COLORS,CARDS,card,points,shuffle,Round};
