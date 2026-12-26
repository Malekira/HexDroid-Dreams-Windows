'use strict';
const {expect}=require('@playwright/test');
async function prepare(app,page){
 await page.waitForFunction(()=>window.dreamsUIReady===true);await page.bringToFront();
 await app.evaluate(({Notification,shell,BrowserWindow,app,nativeImage})=>{
  Notification.isSupported=()=>false;shell.beep=()=>{};const win=BrowserWindow.getAllWindows()[0];win.show();win.focus();
  const {WebClient}=process.mainModule.require(app.getAppPath()+'/src/services/web.js');
  const image=nativeImage.createFromBitmap(Buffer.alloc(40*40*4,180),{width:40,height:40}).toPNG();
  WebClient.prototype.request=async function(url){if(!url.startsWith('https://chat-avatars.chateagratis.net/'))throw Error('Unexpected fixture URL: '+url);return {status:200,body:image};};
 });
}
async function connect(page,{nick,port,channels,name='IRC local'}){
 await page.keyboard.press('Control+n');await expect(page.locator('#network-dialog')).toBeVisible();
 // These are fixture values, not a test of native typing/focus. The general
 // desktop smoke test separately exercises manual profile entry and save.
 await page.evaluate(({nick,port,channels,name})=>{for(const [key,value]of Object.entries({name,host:'127.0.0.1',port:String(port),nick,channels}))document.getElementById('profile-'+key).value=value;document.getElementById('profile-tls').checked=false;},{nick,port,channels,name});
 const invalid=await page.locator('#network-form').evaluate(form=>[...form.elements].filter(e=>e.validity&&!e.validity.valid).map(e=>({id:e.id,message:e.validationMessage})));
 expect(invalid).toEqual([]);
 await page.locator('#network-form').evaluate(form=>form.requestSubmit(form.querySelector('button[value="connect"]')));
 try{await expect(page.locator('#network-dialog')).not.toBeVisible();await expect(page.locator('#message-input')).toBeEnabled({timeout:15000});if(channels)await expect.poll(()=>page.evaluate(channels=>channels.split(/[ ,]+/).filter(Boolean).every(room=>network(active.id).conversations.get(fold(room))?.joined),channels),{timeout:15000}).toBe(true);}
 catch(error){console.error('Local IRC fixture',await page.evaluate(()=>({active,profiles:config.profiles.map(p=>({id:p.id,host:p.host,port:p.port,tls:p.tls,nick:p.nick,channels:p.channels})),states:[...networks].map(([id,n])=>({id,state:n.state,rooms:[...n.conversations.values()].map(c=>({name:c.name,joined:c.joined}))})),error:document.getElementById('network-error').textContent,status:document.body.innerText.slice(-2000)})));throw error;}
}
module.exports={prepare,connect};
