'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const {Runtime}=require('../src/services/runtime');
test('accepted mIRC private echoes persist original time, sender, colors and action without logging rejected traffic',()=>{
 const saved=[],logs=[],r={getConfig:()=>({settings:{historyEnabled:true}}),history:{append:(id,m)=>saved.push({id,...m})},writeTextLog:(id,m)=>logs.push({id,...m}),emit:()=>{}};
 const first={target:'Alice',nick:'Alice',text:'\x0313Hola 🌸\x0f',time:'2026-12-02T10:00:00Z',messageId:'first'};Runtime.prototype.rememberMircPrivate.call(r,'one',first);Runtime.prototype.rememberMircPrivate.call(r,'two',{...first,text:'otra red'});assert.equal(saved.length,0);
 const echo={target:'Alice',text:'[10:00:00] <Alice> '+first.text,event:true,nick:'script',scriptOutput:true};Runtime.prototype.logMircEcho.call(r,'one',echo);assert.equal(saved[0].time,first.time);assert.equal(saved[0].text,first.text);assert.equal(saved[0].nick,'Alice');assert.equal(saved[0].messageId,'first');assert.equal(saved[0].event,undefined);assert.equal(r.mircHeldHistory.get('two').length,1);
 Runtime.prototype.rememberMircPrivate.call(r,'one',{...first,action:true,text:'saluda',messageId:'action'});Runtime.prototype.logMircEcho.call(r,'one',{...echo,text:'[10:00:00] <Alice> * saluda'});assert.equal(saved[1].action,true);assert.equal(saved[1].text,'saluda');assert.equal(logs.length,2);
 Runtime.prototype.logMircEcho.call(r,'one',{...echo,target:'*',text:'diagnóstico'});assert.equal(saved.length,2);
});
