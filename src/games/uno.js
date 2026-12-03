'use strict';
const crypto=require('node:crypto'),zlib=require('node:zlib');
const {fold,token}=require('../irc'),{Round}=require('./uno-rules');
const ACTIVE=new Set(['lobby','invited','waiting','playing','round']);
const uid=()=>crypto.randomBytes(8).toString('hex');
class Uno{
 constructor({client,enabled,send,emit,protectedTarget=()=>false,randomInt=crypto.randomInt,now=()=>Date.now(),tick=true,pace=180,botDelay=650}){
  Object.assign(this,{client,enabled,send,emit,protectedTarget,randomInt,now,pace,botDelay});this.games=new Map();this.assemblies=new Map();this.seen=new Map();this.invites=new Map();this.queues=new Map();this.timers=new Set();if(tick){this.timer=setInterval(()=>this.expire(),10000);this.timer.unref();}
 }
 owner(owner){if(!this.enabled().some(s=>s.id===owner))throw Error('Importá y activá el addon UNO desde Scripts.');}
 ready(network){const c=this.client(network);if(!c?.ready||c.startupPending)throw Error('Esperá a que termine la conexión de esta red.');return c;}
 nick(value){if(typeof value!=='string'||value.length>64||Buffer.byteLength(value)>96||/^[#&+!*:@]|[\s,\0\r\n\x01]/.test(value))throw Error('Escribí un nick válido.');token(value,'Nick');return value;}
 get(owner,id){this.owner(owner);const g=this.games.get(id);if(!g||g.owner!==owner)throw Error('Esta mesa ya no está disponible.');return g;}
 open(owner,network){this.owner(owner);this.emit({owner,network,enabled:true,focus:true,games:[...this.games.values()].filter(g=>g.owner===owner).map(g=>this.view(g))});return{ok:true};}
 make(owner,network,solo,host){
  this.owner(owner);if([...this.games.values()].some(g=>g.owner===owner&&ACTIVE.has(g.status)))throw Error('Terminá la mesa actual antes de crear otra.');
  for(const [id,g]of this.games)if(!ACTIVE.has(g.status))this.games.delete(id);if(this.games.size>=10)throw Error('Hay demasiadas mesas abiertas.');
  const g={id:uid(),owner,network,solo,host,local:true,status:'lobby',players:[{nick:host,bot:false,score:0}],revision:0,roundNumber:0,updated:this.now(),note:'Invitá jugadores y comenzá cuando acepten.'};this.games.set(g.id,g);return g;
 }
 solo(owner,bots=1){if(!Number.isInteger(bots)||bots<1||bots>3)throw Error('Elegí entre una y tres computadoras.');const g=this.make(owner,'',true,'Vos');for(let i=1;i<=bots;i++)g.players.push({nick:'Computadora '+i,bot:true,score:0});this.start(owner,g.id);return{ok:true};}
 create(owner,network){const g=this.make(owner,network,false,this.ready(network).nick);this.publish(g,true);return{ok:true};}
 packet(g,peer,p){
  this.ready(g.network);if(this.protectedTarget(g.network,peer))throw Error('UNO no puede usar un privado cifrado.');
  const encoded=zlib.deflateRawSync(Buffer.from(JSON.stringify(p))).toString('base64url'),chunks=encoded.match(/.{1,280}/g),mid=uid();if(chunks.length>24)throw Error('El estado de la mesa es demasiado grande.');
  let q=this.queues.get(g.network);if(!q){q={items:[],timer:null};this.queues.set(g.network,q);}if(q.items.length+chunks.length>512)throw Error('Esperá a que se actualice la mesa.');for(let i=0;i<chunks.length;i++)q.items.push({peer,line:'HDUNO '+g.id+' '+mid+' '+i+'/'+chunks.length+' '+chunks[i]});this.flush(g.network);
 }
 flush(network){const q=this.queues.get(network);if(!q||q.timer||!q.items.length)return;const item=q.items.shift();try{const c=this.ready(network);if(!this.protectedTarget(network,item.peer))this.send(network,item.peer,item.line);}catch{}{q.timer=setTimeout(()=>{q.timer=null;this.flush(network);},this.pace);q.timer.unref();}}
 invite(owner,id,peer){const g=this.get(owner,id);peer=this.nick(peer);if(!g.local||g.solo||g.status!=='lobby')throw Error('Las invitaciones se envían desde una mesa en espera.');if(g.players.length>=10)throw Error('La mesa admite hasta diez jugadores.');if(g.players.some(p=>fold(p.nick)===fold(peer)))throw Error('Ese jugador ya está en la mesa.');this.ready(g.network);g.players.push({nick:peer,score:0,pending:true,invitedAt:this.now()});try{this.packet(g,peer,{t:'invite',host:g.host});}catch(e){g.players.pop();throw e;}g.revision++;this.publish(g);return{ok:true};}
 accept(owner,id){const g=this.get(owner,id);if(g.local||g.status!=='invited')throw Error('Esta invitación ya no está pendiente.');this.packet(g,g.host,{t:'accept'});g.status='waiting';this.publish(g);return{ok:true};}
 start(owner,id){const g=this.get(owner,id);if(!g.local||g.status!=='lobby'||g.players.length<2||g.players.some(p=>p.pending))throw Error('Se necesitan entre 2 y 10 jugadores y todas las invitaciones resueltas.');return this.newRound(g);}
 newRound(g){g.round=new Round(g.players.length,{randomInt:this.randomInt,dealer:g.round?((g.round.dealer+1)%g.players.length):null});g.roundNumber++;g.scored=false;g.status='playing';g.note=g.round.note;g.updated=this.now();g.revision++;this.publish(g,true);this.bot(g);return{ok:true};}
 nextRound(owner,id){const g=this.get(owner,id);if(!g.local||g.status!=='round')throw Error('Solo quien creó la mesa puede iniciar la siguiente ronda.');return this.newRound(g);}
 index(g){return g.local?0:(g.snapshot?.myIndex??0);}
 view(g,index=this.index(g)){
  if(!g.local)return{...g.snapshot,id:g.id,status:g.status,local:false,solo:false,host:g.host,note:g.note||g.snapshot?.note||'',revision:g.revision};
  const r=g.round;return{id:g.id,local:index===0,solo:g.solo,host:g.host,status:g.status,myIndex:index,revision:g.revision,roundNumber:g.roundNumber,players:g.players.map((p,i)=>({nick:p.nick,bot:!!p.bot,score:p.score,pending:!!p.pending,count:r?.hands[i]?.length??0})),hand:r?.hands[index]?.slice()||[],top:r?.discard.at(-1)??null,color:r?.color??null,phase:r?.phase||'',turn:r?.turn??0,direction:r?.direction||1,myTurn:g.status==='playing'&&r?.turn===index,playable:r?.hands[index]?.filter(id=>r.canPlay(index,id))||[],drawn:r?.drawn??null,vulnerable:r?.vulnerable??null,pendingActor:r?.pending?.actor??null,proof:r?.proof?.viewer===index?r.proof:null,winner:r?.winner??null,roundPoints:r?.score()||0,note:g.note};
 }
 publish(g,focus=false){g.updated=this.now();if(g.local&&!g.solo)for(let i=1;i<g.players.length;i++)if(!g.players[i].pending)try{this.packet(g,g.players[i].nick,{t:'state',s:this.view(g,i)});}catch{}this.emit({owner:g.owner,enabled:this.enabled().some(s=>s.id===g.owner),focus,selected:g.id,network:g.network,games:[...this.games.values()].filter(x=>x.owner===g.owner).map(x=>this.view(x))});}
 apply(g,index,action,data){g.round.action(index,action,data);g.note=g.round.note;g.revision++;g.updated=this.now();if(g.round.phase==='round'&&!g.scored){g.scored=true;g.players[g.round.winner].score+=g.round.score();g.status=g.players[g.round.winner].score>=500?'won':'round';}this.publish(g);this.bot(g);}
 act(owner,id,action,data={}){const g=this.get(owner,id);if(g.status!=='playing')throw Error('La ronda no está en juego.');if(g.local)this.apply(g,0,action,data);else this.packet(g,g.host,{t:'action',r:g.revision,a:action,c:data.card,color:data.color,uno:!!data.uno});return{ok:true};}
 bot(g){if(g.botTimer||!g.solo||g.status!=='playing'||!g.players[g.round.turn].bot)return;g.botTimer=setTimeout(()=>{this.timers.delete(g.botTimer);g.botTimer=null;if(g.status!=='playing')return;const r=g.round,index=r.turn;if(!g.players[index].bot)return;try{if(r.vulnerable!==null&&r.vulnerable!==index)r.action(index,'catch');const choice=r.choice(index);this.apply(g,index,choice.action,choice);}catch(e){this.terminate(g,'cancelled',e.message);}},this.botDelay);this.timers.add(g.botTimer);g.botTimer.unref();}
 terminate(g,status,note){clearTimeout(g.botTimer);this.timers.delete(g.botTimer);g.botTimer=null;g.status=status;g.note=note;g.revision++;if(g.local&&!g.solo)for(const p of g.players.slice(1))try{this.packet(g,p.nick,{t:'end',note});}catch{}this.publish(g);}
 end(owner,id){const g=this.get(owner,id);if(ACTIVE.has(g.status)){if(!g.local)try{this.packet(g,g.host,{t:'leave'});}catch{}this.terminate(g,'cancelled','Mesa terminada.');}return{ok:true};}
 receive(network,data){
  if(data.command!=='HDUNO')return false;if(!data.notice||data.historical)return true;const c=this.client(network);if(!c?.ready||c.startupPending||fold(data.target)!==fold(c.nick)||fold(data.nick)===fold(c.nick)||this.protectedTarget(network,data.nick))return true;
  try{this.nick(data.nick);}catch{return true;}if(typeof data.args!=='string'||data.args.length>360)return true;
  const m=/^([a-f0-9]{16}) ([a-f0-9]{16}) (\d{1,2})\/(\d{1,2}) ([A-Za-z0-9_-]{1,280})$/.exec(data.args);if(!m)return true;const [_,id,mid,partText,totalText,chunk]=m,part=Number(partText),total=Number(totalText);if(total<1||total>24||part>=total)return true;
  const key=network+'\0'+fold(data.nick)+'\0'+mid;if(this.seen.has(key))return true;let a=this.assemblies.get(key);if(!a){if(this.assemblies.size>=64||[...this.assemblies.keys()].filter(k=>k.startsWith(network+'\0'+fold(data.nick)+'\0')).length>=4)return true;a={id,total,parts:new Map(),time:this.now()};this.assemblies.set(key,a);}if(a.id!==id||a.total!==total)return true;a.parts.set(part,chunk);if(a.parts.size!==total)return true;this.assemblies.delete(key);this.seen.set(key,this.now());if(this.seen.size>256)this.seen.delete(this.seen.keys().next().value);
  let p;try{p=JSON.parse(zlib.inflateRawSync(Buffer.from(Array.from({length:total},(_,i)=>a.parts.get(i)).join(''),'base64url'),{maxOutputLength:8192}).toString('utf8'));if(!p||Array.isArray(p)||typeof p!=='object')return true;}catch{return true;}
  let g=this.games.get(id);
  if(p.t==='invite'){
   if(g||!this.enabled().length||[...this.games.values()].some(x=>ACTIVE.has(x.status)))return true;const rateKey=network+'\0'+fold(data.nick),times=(this.invites.get(rateKey)||[]).filter(t=>this.now()-t<60000);if(times.length>=3)return true;times.push(this.now());this.invites.set(rateKey,times);if(this.invites.size>200)this.invites.delete(this.invites.keys().next().value);
   if(p.host!==data.nick)return true;g={id,owner:this.enabled()[0].id,network,host:data.nick,solo:false,local:false,status:'invited',revision:-1,updated:this.now(),note:data.nick+' te invita a una mesa de UNO.',snapshot:{players:[],hand:[],myIndex:0}};this.games.set(id,g);this.publish(g,true);return true;
  }
  if(!g||g.solo||g.network!==network||!ACTIVE.has(g.status)||!this.enabled().some(s=>s.id===g.owner))return true;
  if(g.local){const index=g.players.findIndex(x=>fold(x.nick)===fold(data.nick));if(index<1)return true;const peer=g.players[index];
   if(p.t==='accept'&&g.status==='lobby'&&peer.pending){peer.pending=false;g.revision++;this.publish(g);}
   else if(p.t==='leave'){if(g.status==='lobby'){g.players.splice(index,1);g.revision++;this.publish(g);}else this.terminate(g,'cancelled',data.nick+' dejó la mesa.');}
   else if(p.t==='action'&&g.status==='playing'&&!peer.pending){if(p.r!==g.revision){this.publish(g);return true;}try{this.apply(g,index,p.a,{card:p.c,color:p.color,uno:p.uno});}catch{this.publish(g);}}
  }else if(fold(g.host)===fold(data.nick)){
   if(p.t==='end'){g.status='cancelled';g.note=String(p.note||'Mesa terminada.').slice(0,200);this.publish(g);}
   else if(p.t==='state'&&this.validView(p.s,c.nick)&&p.s.id===id&&p.s.revision>g.revision&&g.status!=='invited'){g.snapshot=p.s;g.revision=p.s.revision;g.status=p.s.status;g.note=p.s.note;this.publish(g);}
  }return true;
 }
 validView(s,nick){const ints=a=>Array.isArray(a)&&a.length<=108&&a.every(n=>Number.isInteger(n)&&n>=0&&n<108);return s&&typeof s==='object'&&['lobby','playing','round','won','cancelled','disconnected','disabled'].includes(s.status)&&Number.isSafeInteger(s.revision)&&s.revision>=0&&Array.isArray(s.players)&&s.players.length>=2&&s.players.length<=10&&s.players.every(p=>typeof p.nick==='string'&&p.nick.length<=64&&Number.isInteger(p.count)&&p.count>=0&&p.count<=108&&Number.isSafeInteger(p.score)&&p.score>=0)&&Number.isInteger(s.myIndex)&&s.myIndex>=1&&s.myIndex<s.players.length&&fold(s.players[s.myIndex].nick)===fold(nick)&&Number.isInteger(s.turn)&&s.turn>=0&&s.turn<s.players.length&&ints(s.hand)&&ints(s.playable)&&new Set(s.hand).size===s.hand.length&&s.playable.every(id=>s.hand.includes(id))&&(s.top===null||Number.isInteger(s.top)&&s.top>=0&&s.top<108)&&typeof s.note==='string'&&s.note.length<=300&&(!s.proof||ints(s.proof.hand));}
 disconnect(network,peer){const q=this.queues.get(network);if(!peer&&q){clearTimeout(q.timer);q.items=[];}for(const g of this.games.values())if(!g.solo&&g.network===network&&ACTIVE.has(g.status)&&(!peer||fold(g.host)===fold(peer)||g.players?.some(p=>fold(p.nick)===fold(peer))))this.terminate(g,'disconnected','Un jugador se desconectó o cambió de nick. Creá una mesa nueva.');}
 nickChange(network,old,nick,own){this.disconnect(network,own?null:old);}
 expire(){const now=this.now();for(const [key,a]of this.assemblies)if(now-a.time>30000)this.assemblies.delete(key);for(const [key,time]of this.seen)if(now-time>60000)this.seen.delete(key);for(const g of this.games.values())if(!g.solo&&ACTIVE.has(g.status)){if(g.local&&g.status==='lobby'){const expired=g.players.filter(p=>p.pending&&now-p.invitedAt>90000);for(const p of expired){g.players.splice(g.players.indexOf(p),1);try{this.packet(g,p.nick,{t:'end',note:'La invitación venció.'});}catch{}}if(expired.length){g.revision++;this.publish(g);}}if(now-g.updated>(['invited','waiting','lobby'].includes(g.status)?120000:1800000))this.terminate(g,'expired','La mesa venció por inactividad.');}}
 prune(){for(const g of this.games.values())if(ACTIVE.has(g.status)&&!this.enabled().some(s=>s.id===g.owner))this.terminate(g,'disabled','El addon UNO está desactivado.');}
 close(){clearInterval(this.timer);for(const t of this.timers)clearTimeout(t);for(const q of this.queues.values())clearTimeout(q.timer);this.games.clear();this.queues.clear();this.assemblies.clear();this.seen.clear();this.invites.clear();}
}
module.exports={Uno,ACTIVE};
