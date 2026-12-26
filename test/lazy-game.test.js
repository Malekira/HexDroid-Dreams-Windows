'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const {LazyGame}=require('../src/services/lazy-game');
test('Disabled games never load or receive passive IRC work; disable closes all engine work',()=>{
 let enabled=false,created=0,received=0,closed=0,pruned=0;
 const lazy=new LazyGame({enabled:()=>enabled,create:()=>{created++;return{receive(){received++;return true;},disconnect(){received++;},nickChange(){received++;},prune(){pruned++;},close(){closed++;}};}});
 for(let i=0;i<10000;i++){assert.equal(lazy.receive('n',{command:'HDUNO'}),false);lazy.disconnect('n');lazy.nickChange('n','a','b');}
 lazy.sync();assert.equal(created,0);assert.throws(()=>lazy.get(),/Activá/);assert.equal(created,0);
 enabled=true;lazy.sync();assert.equal(created,1);assert.equal(lazy.receive('n',{}),true);assert.equal(received,1);
 enabled=false;lazy.sync();assert.equal(closed,1);assert.equal(pruned,1);assert.equal(lazy.instance,null);
 lazy.receive('n',{});lazy.close();assert.equal(closed,1);assert.equal(received,1);
 enabled=true;lazy.sync();assert.equal(created,2);lazy.close();assert.equal(closed,2);
});
test('Built-in game activation is explicit and cannot be triggered by incoming events',()=>{
 let active=false,loads=0;const game=new LazyGame({enabled:()=>active,activate:()=>active=true,create:()=>{loads++;return{open(){return'ok';},prune(){},close(){}};}});
 game.receive('n',{});assert.equal(loads,0);assert.equal(game.get().open(),'ok');assert.equal(loads,1);game.get();assert.equal(loads,1);game.close();
});
