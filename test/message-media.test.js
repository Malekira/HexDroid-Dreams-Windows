'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const {describe,fromMessage}=require('../src/message-media');
const {Runtime}=require('../src/services/runtime');
test('Voice tags support extensionless recordings and media URLs preserve query versions',()=>{
 assert.equal(describe('https://www.viciochat.org/recording/abc',{'+https://chat.viciochat.org/voice':'1'}).kind,'audio');
 assert.equal(describe('https://media.example/sticker.webp?v=1').kind,'image');
 assert.equal(describe('https://media.example/gif.mp4').kind,'video');
 assert.equal(fromMessage('https://media.example/a.gif https://media.example/a.gif').length,1);
 assert.equal(describe('javascript:alert(1)'),null);assert.equal(describe('https://user:password@host/a.mp3'),null);
});
test('YouTube embeds use validated IDs and do not accept impersonating hosts',()=>{
 assert.equal(describe('https://youtu.be/dQw4w9WgXcQ').id,'dQw4w9WgXcQ');
 assert.equal(describe('https://www.youtube.com/watch?v=dQw4w9WgXcQ').kind,'youtube');
 assert.equal(describe('https://youtube.com.evil.example/watch?v=dQw4w9WgXcQ'),null);
});
test('Multimedia requires approval and checks file signatures instead of trusting the extension',async()=>{
 const context={sessions:{get:()=>null},confirm:async()=>false,web:{request:async()=>{throw Error('unexpected request')}}};
 assert.deepEqual(await Runtime.prototype.action.call(context,'media.preview',{url:'https://example.org/a.mp3'}),{cancelled:true});
 context.confirm=async()=>true;context.web.request=async()=>({status:200,body:Buffer.from('OggS recording')});
 const audio=await Runtime.prototype.action.call(context,'media.preview',{url:'https://example.org/a.ogg'});assert.match(audio.media,/^data:audio\/ogg;base64,/);
 context.web.request=async()=>({status:200,body:Buffer.from('<html>not an audio file</html>')});
 await assert.rejects(Runtime.prototype.action.call(context,'media.preview',{url:'https://example.org/a.mp3'}),/compatible/);
 const youtube=await Runtime.prototype.action.call(context,'media.preview',{url:'https://youtu.be/dQw4w9WgXcQ'});assert.equal(youtube.embed,'https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ');
});
