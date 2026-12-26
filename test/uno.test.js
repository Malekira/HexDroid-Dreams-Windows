'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const {Round,CARDS,COLORS,points}=require('../src/games/uno-rules'),{Uno}=require('../src/games/uno');
const id=(color,value,n=0)=>CARDS.filter(c=>c.color===color&&c.value===value)[n].id;
function state(hands,top=id('red',5)){
 const r=new Round(hands.length);Object.assign(r,{hands:hands.map(a=>a.slice()),discard:[top],color:CARDS[top].color||'red',phase:'playing',turn:0,direction:1,drawn:null,pending:null,winner:null,vulnerable:null,proof:null});const used=new Set([...hands.flat(),top]);r.pile=CARDS.map(c=>c.id).filter(c=>!used.has(c));return r;
}
test('UNO has exactly 108 unique cards with the classic face distribution and scores',()=>{
 assert.equal(CARDS.length,108);for(const color of COLORS){assert.equal(CARDS.filter(c=>c.color===color).length,25);assert.equal(CARDS.filter(c=>c.color===color&&c.value===0).length,1);for(const value of [1,2,3,4,5,6,7,8,9,'skip','reverse','draw2'])assert.equal(CARDS.filter(c=>c.color===color&&c.value===value).length,2);}assert.equal(CARDS.filter(c=>c.value==='wild').length,4);assert.equal(CARDS.filter(c=>c.value==='draw4').length,4);assert.equal(points(id(null,'draw4')),50);assert.equal(points(id('red','reverse')),20);assert.equal(points(id('blue',8)),8);
});
test('2-10 seats receive seven cards and opening effects follow the official rules',()=>{
 for(const size of [2,4,10]){const first=id('red',5),pile=CARDS.map(c=>c.id).filter(n=>n!==first);pile.splice(pile.length-7*size,0,first);const r=new Round(size,{drawPile:pile});assert.deepEqual(r.hands.map(h=>h.length),Array(size).fill(7));assert.equal(new Set([...r.hands.flat(),...r.pile,...r.discard]).size,108);}
 for(const value of ['wild','draw4','skip','reverse','draw2']){const first=id(value.startsWith('w')||value==='draw4'?null:'red',value),pile=CARDS.map(c=>c.id).filter(n=>n!==first);pile.splice(pile.length-14,0,first);const r=new Round(2,{dealer:0,drawPile:pile});assert.notEqual(CARDS[r.discard[0]].value,'draw4');if(value==='wild'){assert.equal(r.phase,'color');r.action(1,'color',{color:'blue'});assert.equal(r.color,'blue');}if(value==='skip')assert.equal(r.turn,0);if(value==='reverse'){assert.equal(r.turn,0);assert.equal(r.direction,-1);}if(value==='draw2'){assert.equal(r.hands[1].length,9);assert.equal(r.turn,0);}}
});
test('matching uses color, number or symbol and drawing permits only the newly drawn card',()=>{
 const r=state([[id('blue',5),id('red',3),id('green',1)],[id('yellow',8)]]);r.pile.push(id('red',8));r.action(0,'draw');assert.equal(r.drawn,id('red',8));assert.throws(()=>r.action(0,'play',{card:id('red',3)}));assert.throws(()=>r.action(0,'draw'));r.action(0,'play',{card:id('red',8)});assert.equal(r.turn,1);assert.throws(()=>r.action(0,'draw'));assert.throws(()=>r.action(1,'play',{card:id('yellow',7)}));
 const s=state([[id('blue',5),id('red',3)],[id('yellow',8)]]);s.pile.push(id('red',8));s.action(0,'draw');s.action(0,'pass');assert.equal(s.turn,1);
});
test('Skip, Reverse and Draw Two skip correctly, cannot stack, and last-card penalties count in scoring',()=>{
 for(const value of ['skip','reverse','draw2']){const r=state([[id('red',value),id('green',1)],[id('blue',1)]]);r.action(0,'play',{card:id('red',value),uno:true});assert.equal(r.turn,0);if(value==='draw2')assert.equal(r.hands[1].length,3);}
 const r=state([[id('red','reverse'),id('green',1)],[id('blue',1)],[id('yellow',1)]]);r.action(0,'play',{card:id('red','reverse')});assert.equal(r.turn,2);assert.equal(r.direction,-1);
 const last=state([[id('red','draw2')],[id('blue',1)]]);last.pile=[id('yellow',9),id(null,'wild')];last.action(0,'play',{card:id('red','draw2')});assert.equal(last.phase,'round');assert.equal(last.score(),60);
});
test('Draw Four can be challenged: guilty draws four, innocent challenger draws six and proof is retained',()=>{
 const illegal=state([[id(null,'draw4'),id('red',1)],[id('blue',2)]]);illegal.action(0,'play',{card:id(null,'draw4'),color:'green',uno:true});assert.equal(illegal.phase,'challenge');assert.throws(()=>illegal.action(1,'play',{card:id('blue',2)}));illegal.action(1,'challenge');assert.equal(illegal.hands[0].length,5);assert.equal(illegal.hands[1].length,1);assert.equal(illegal.turn,1);assert.equal(illegal.proof.illegal,true);
 const legal=state([[id(null,'draw4'),id('blue',1)],[id('blue',2)]]);legal.action(0,'play',{card:id(null,'draw4'),color:'green'});legal.action(1,'challenge');assert.equal(legal.hands[1].length,7);assert.equal(legal.turn,0);assert.equal(legal.proof.illegal,false);
 const win=state([[id(null,'draw4')],[id('green',1)]]);win.action(0,'play',{card:id(null,'draw4'),color:'blue'});assert.equal(win.winner,null);win.action(1,'take4');assert.equal(win.winner,0);assert.equal(win.hands[1].length,5);
});
test('UNO must be called before the next action; catching adds two without changing the turn',()=>{
 const r=state([[id('red',1),id('blue',1)],[id('green',1)],[id('yellow',1)]]);r.action(0,'play',{card:id('red',1)});assert.equal(r.vulnerable,0);r.action(2,'catch');assert.equal(r.hands[0].length,3);assert.equal(r.turn,1);assert.throws(()=>r.action(2,'catch'));
 const s=state([[id('red',1),id('blue',1)],[id('green',1)]]);s.action(0,'play',{card:id('red',1)});s.action(0,'uno');assert.throws(()=>s.action(1,'catch'));
});
test('reshuffling keeps the top discard and complete computer rounds conserve all 108 cards',()=>{
 const zero=state([[],[id('red',0)]]);zero.winner=0;assert.equal(zero.score(),0);
 const r=state([[id('red',1)],[id('blue',1)]]);r.pile=[];r.discard=[id('green',3),id('yellow',3),id('red',5)];const top=r.discard.at(-1);r.draw(1,2);assert.deepEqual(r.discard,[top]);
 for(let run=0;run<20;run++){const game=new Round(2+run%4);for(let step=0;step<5000&&game.phase!=='round';step++){const turn=game.turn,choice=game.choice(turn);game.action(turn,choice.action,choice);const ids=[...game.hands.flat(),...game.pile,...game.discard];assert.equal(ids.length,108);assert.equal(new Set(ids).size,108);}assert.equal(game.phase,'round');assert.equal(game.hands[game.winner].length,0);assert.equal(game.score(),game.hands.flat().reduce((sum,id)=>sum+(CARDS[id].color===null?50:typeof CARDS[id].value==='number'?CARDS[id].value:20),0));}
});
function peers(){const queue=[],events=[[],[]],instances=[],clients=[{nick:'Alice',ready:true},{nick:'Bob',ready:true}];for(let i=0;i<2;i++)instances.push(new Uno({tick:false,pace:0,client:()=>clients[i],enabled:()=>[{id:'addon'}],send:(network,peer,line)=>queue.push({from:i,peer,line}),emit:e=>events[i].push(e)}));function drain(){for(let n=0;n<200;n++){for(const u of instances)for(const [network,q]of u.queues){clearTimeout(q.timer);q.timer=null;while(q.items.length){u.flush(network);clearTimeout(q.timer);q.timer=null;}}if(!queue.length)return;const item=queue.shift(),to=clients.findIndex(c=>c.nick===item.peer);if(to>=0)instances[to].receive('net',{command:'HDUNO',notice:true,target:item.peer,nick:clients[item.from].nick,args:item.line.slice(6)});}throw Error('loop');}return{instances,clients,events,drain};}
test('addon-only IRC tables handshake, hide rival hands, reject forged moves and terminate on disconnect',()=>{
 const {instances:[a,b],events,drain}=peers();try{a.create('addon','net');const g=[...a.games.values()][0];a.invite('addon',g.id,'Bob');drain();const remote=[...b.games.values()][0];assert.equal(remote.status,'invited');b.accept('addon',g.id);drain();assert.equal(remote.status,'lobby');a.start('addon',g.id);drain();assert.equal(remote.status,'playing');assert.ok(b.view(remote).hand.length>=7&&b.view(remote).hand.length<=9);assert.deepEqual(b.view(remote).hand,g.round.hands[1]);assert.equal('hands'in b.view(remote),false);assert.equal('pile'in b.view(remote),false);assert.equal(b.view(remote).local,false);
  const turn=g.round.turn,u=turn?b:a,choice=g.round.choice(turn);u.act('addon',g.id,choice.action,choice);drain();assert.equal(remote.revision,g.revision);assert.deepEqual(b.view(remote).hand,g.round.hands[1]);assert.ok(events[1].length>2);a.disconnect('net','Bob');drain();assert.equal(g.status,'disconnected');assert.equal(remote.status,'cancelled');
 }finally{a.close();b.close();}
});
test('disabled addon cannot create games and malformed/oversized protocol never enters chat',()=>{
 const u=new Uno({tick:false,client:()=>({nick:'Me',ready:true}),enabled:()=>[],send:()=>{},emit:()=>{}});try{assert.throws(()=>u.solo('addon',1));assert.equal(u.receive('net',{command:'HDUNO',notice:true,target:'Me',nick:'Bad',args:'x'.repeat(10000)}),true);assert.equal(u.assemblies.size,0);assert.equal(u.receive('net',{command:'OTHER'}),false);}finally{u.close();}
});
test('UNO addon requires UI and send permission and all .hex addons can declare submenu paths',async t=>{
 const fs=require('node:fs'),os=require('node:os'),path=require('node:path'),{ScriptManager}=require('../src/scripts/manager'),{menuCatalog}=require('../src/scripts/menu-catalog'),{Runtime}=require('../src/services/runtime'),directory=fs.mkdtempSync(path.join(os.tmpdir(),'uno-permissions-')),actions=[];
 const manager=new ScriptManager(directory,{host:async action=>actions.push(action)});t.after(()=>{manager.close();fs.rmSync(directory,{recursive:true,force:true});});const source=fs.readFileSync('extras/UNO_Basico_v1.hex','utf8'),owner=manager.install('UNO.hex',source);assert.deepEqual(menuCatalog(source).map(m=>m.path),[['UNO','Jugar'],['UNO','Ayuda']]);await manager.configure(owner,{enabled:true});manager.scripts.find(s=>s.id===owner).permissions=['ui'];await manager.alias('uno',{},[]);assert.equal(actions.length,0);manager.scripts.find(s=>s.id===owner).permissions=['ui','send'];await manager.alias('uno',{},[]);assert.equal(actions[0].type,'game.uno');let called;await Runtime.prototype.scriptAction.call({uno:{get:()=>({open:(...args)=>{called=args;}})}},actions[0],{script:owner,network:'network'});assert.deepEqual(called,[owner,'network']);let consumed=false;await Runtime.prototype.receive.call({closed:false,uno:{receive:()=>{consumed=true;return true;}}},'network','ctcp',{command:'HDUNO'});assert.equal(consumed,true);
});
test('only the challenged player sees the +4 proof; round points accumulate until 500',()=>{
 const u=new Uno({tick:false,botDelay:60000,enabled:()=>[{id:'addon'}],client:()=>null,send:()=>{},emit:()=>{}});try{u.solo('addon',2);const g=[...u.games.values()][0];clearTimeout(g.botTimer);g.botTimer=null;g.round=state([[id(null,'draw4'),id('red',1)],[id('blue',2)],[id('yellow',2)]]);u.apply(g,0,'play',{card:id(null,'draw4'),color:'green'});u.apply(g,1,'challenge',{});assert.equal(u.view(g,0).proof,null);assert.equal(u.view(g,2).proof,null);assert.deepEqual(u.view(g,1).proof.hand,[id('red',1)]);
  g.round=state([[id('red',1)],[id(null,'wild')],[id(null,'draw4')]]);g.players[0].score=450;g.scored=false;u.apply(g,0,'play',{card:id('red',1)});assert.equal(g.players[0].score,550);assert.equal(g.status,'won');
 }finally{u.close();}
});
test('a third party, wrong turn and stale revision cannot change an IRC round',()=>{
 const {instances:[a,b],drain}=peers();try{a.create('addon','net');const g=[...a.games.values()][0];a.invite('addon',g.id,'Bob');drain();b.accept('addon',g.id);drain();a.start('addon',g.id);drain();g.round.turn=0;const revision=g.revision,original=g.round.hands.map(h=>h.slice()),zlib=require('node:zlib');
  for(const [nick,r]of [['Mallory',revision],['Bob',revision],['Bob',revision-1]]){const p={t:'action',r,a:'draw'},payload=zlib.deflateRawSync(Buffer.from(JSON.stringify(p))).toString('base64url');a.receive('net',{command:'HDUNO',notice:true,nick,target:'Alice',args:g.id+' '+require('node:crypto').randomBytes(8).toString('hex')+' 0/1 '+payload});assert.equal(g.revision,revision);assert.deepEqual(g.round.hands,original);}
 }finally{a.close();b.close();}
});
