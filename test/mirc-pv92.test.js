'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs');
const {MslVM}=require('../src/scripts/mirc/language');
const source=fs.readFileSync('addons/Control_Privados_mIRC_v92.mrc','utf8'),f={network:'n',cid:1,queries:[],connections:[{network:'n',cid:1,queries:[]}]};
function importText(vm,text){vm.invoke('pvautoimportar',f);return vm.dialogEvent(f,'pv_importar','sclick','20',{'11':text});}
test('PV import merges text without duplicate nicks and export roundtrips all saved nicks',()=>{const vm=new MslVM(source);vm.invoke('pvautoagregar',f,['Saved']);importText(vm,'Alice\n alice \n\nBob\nSaved');const r=vm.invoke('pvautoexportar',f),text=r.dialogs.find(d=>d.name==='pv_exportar').controls.find(c=>c.id==='11').text;assert.deepEqual(text.split('\n').sort(),['alice','bob','saved']);const next=new MslVM(source);importText(next,text);assert.equal(next.invoke('pv.esauto',f,['bob']).value,'1');assert.equal(vm.menuLabels(f).filter(m=>m.label.startsWith('Control PV ›')).length,5);});
test('invalid import is rejected before changing the saved list',()=>{const vm=new MslVM(source);importText(vm,'Good\nbad nick');assert.equal(vm.invoke('pv.esauto',f,['Good']).value,'0');});
test('50-entry import works within the addon instruction budget',()=>{const vm=new MslVM(source);importText(vm,Array.from({length:50},(_,i)=>'Nick'+i).join('\n'));assert.equal(vm.invoke('pv.esauto',f,['Nick49']).value,'1');const r=vm.invoke('pvautoexportar',f);assert.equal(r.dialogs.find(d=>d.name==='pv_exportar').controls.find(c=>c.id==='11').text.split('\n').length,50);});
test('WHOIS uses the selected sender connection without accepting or changing pending messages',()=>{
 const vm=new MslVM(source),fields={...f,connections:[{network:'n',cid:1,queries:[]},{network:'other',cid:2,queries:[]}]};
 vm.dispatch('OPEN',{...fields,network:'n',cid:1,nick:'Alice',buffer:'Alice',private:true},['Mensaje Alice']);
 vm.dispatch('OPEN',{...fields,network:'other',cid:2,nick:'Bob',buffer:'Bob',private:true},['Mensaje Bob']);
 vm.invoke('pv.refrescar',fields);
 const r=vm.dialogEvent(fields,'pv_pendientes','sclick','25',{'10':2});
 assert.deepEqual(r.actions.map(({type,text,network})=>({type,text,network})),[{type:'whois',text:'Bob',network:'other'}]);
 assert.equal(vm.compat.dialogs.has('pv_pendientes'),true);
 const first=vm.dialogEvent(fields,'pv_pendientes','sclick','25',{'10':1});assert.deepEqual(first.actions.map(({type,text,network})=>({type,text,network})),[{type:'whois',text:'Alice',network:'n'}]);
 const none=vm.dialogEvent(fields,'pv_pendientes','sclick','25',{'10':0});assert.equal(none.actions.some(a=>a.type==='whois'),false);
 assert.equal(vm.invoke('pv.total',fields).value,'2');
});
