"use strict";
const { test } = require("node:test"),
  assert = require("node:assert/strict");
const fs = require("node:fs"),
  path = require("node:path");
const { Runtime } = require("../src/services/runtime");
function fixture() {
  const bytes = fs.readFileSync(path.join(__dirname, "../src/assets/tray.png")),
    client = { nick: "Me", userStates: new Map() },
    requests = [];
  const context = {
    getConfig: () => ({
      settings: {
        mediaEnabled: true,
        autoAvatars: true,
        showAvatars: true,
        avatarUrlTemplate: "https://photos.example/{Nick}.png",
      },
      profiles: [{ id: "net", nick: "Me" }],
    }),
    sessions: { get: () => client },
    avatarCache: new Map(),
    web: {
      request: async (url) => {
        requests.push(url);
        return { status: 200, body: bytes };
      },
    },
    electron: {
      nativeImage: {
        createFromBuffer: () => ({
          isEmpty: () => false,
          getSize: () => ({ width: 80, height: 40 }),
          resize: () => ({ toDataURL: () => "data:image/png;base64,fixture" }),
        }),
      },
    },
  };
  context.resolvePhoto = Runtime.prototype.resolvePhoto.bind(context);
  return {
    context,
    client,
    requests,
    bytes,
    load: () =>
      Runtime.prototype.action.call(context, "avatar.load", {
        network: "net",
        nick: "Alice",
      }),
  };
}
test("Automatic thumbnails use announced metadata instead of the nick template and use the old template only when no link is supplied", async () => {
  const f = fixture();
  f.client.userStates.set("alice", {
    account:"Alice",
    metadata: { avatar: "https://photos.example/announced.png?v=2" },
    avatarVersion: 1,
  });
  assert.ok((await f.load()).image);
  assert.deepEqual(f.requests, ["https://photos.example/announced.png?v=2"]);
  f.client.userStates.set("alice", {
    account:"Alice",
    metadata: { avatar: "" },
    avatarVersion: 2,
  });
  assert.ok((await f.load()).image);
  assert.deepEqual(f.requests,["https://photos.example/announced.png?v=2","https://photos.example/Alice.png"]);
});
test("A download that completes after newer metadata arrives cannot replace the new avatar", async () => {
  const f = fixture();
  let finish;
  f.client.userStates.set("alice", {
    account:"Alice",
    legacyPhoto: "/old.png",
    avatarVersion: 1,
  });
  f.context.web.request = (url) => {
    f.requests.push(url);
    return new Promise((resolve) => (finish = resolve));
  };
  const pending = f.load();
  f.client.userStates.set("alice", {
    account:"Alice",
    metadata: { avatar: "https://photos.example/new.png" },
    avatarVersion: 2,
  });
  finish({ status: 200, body: f.bytes });
  assert.equal((await pending).stale, true);
  assert.equal(f.context.avatarCache.size, 0);
});
test("Authenticated server metadata supports independent HTTPS avatar providers", async () => {
  const f = fixture();
  f.client.userStates.set("alice", {
    account:"Alice",
    metadata: { avatar: "https://unconfigured.example/photo.png" },
    avatarVersion: 1,
  });
  assert.ok((await f.load()).image);
  assert.deepEqual(f.requests,["https://unconfigured.example/photo.png"]);
});
test("Saving photo publication updates the active client and the profile used for automatic reconnect", async () => {
  const p = {
      id: "net",
      nick: "Me",
      publishPhoto: true,
      photoUrl: "https://photos.example/new.png",
    },
    session = {
      profile: {
        publishPhoto: false,
        photoUrl: "https://photos.example/old.png",
      },
    },
    client = {
      ready: true,
      profile: {},
      publishOwnAvatar(force) {
        return { ok: force, url: this.ownAvatarTemplate };
      },
    },
    context = {
      getConfig: () => ({ profiles: [p], settings: {} }),
      sessions: { get: () => client, sessions: new Map([["net", session]]) },
    };
  const result = await Runtime.prototype.action.call(
    context,
    "identity.publish",
    { network: "net" },
  );
  assert.equal(result.url, p.photoUrl);
  assert.equal(session.profile.photoUrl, p.photoUrl);
  assert.equal(session.profile.publishPhoto, true);
  assert.equal(client.profile.publishPhoto, true);
});

test('Automatic portraits defer decoding to a worker instead of blocking the IRC process',async()=>{
 const f=fixture();f.client.userStates.set('alice',{account:'Alice'});f.context.electron.nativeImage.createFromBuffer=()=>{throw Error('No decoding on the IRC thread');};const r=await f.load();assert.equal(r.decodeInWorker,true);assert.equal(r.image,'data:image/png;base64,'+f.bytes.toString('base64'));assert.equal((await f.load()).decodeInWorker,true);assert.equal(f.requests.length,1);
});

test('Account confirmation during registration defers photos until the connection is ready',async()=>{
 const f=fixture();f.client.userStates.set('alice',{account:'Alice',metadata:{avatar:'https://photos.example/current.png'}});f.client.ready=false;
 assert.equal((await f.load()).deferred,true);assert.equal(f.requests.length,0);
 f.client.ready=true;assert.ok((await f.load()).image);assert.equal(f.requests.length,1);
});

test('A valid published URL that returns an error never falls back to a stale image',async()=>{
 const f=fixture();f.client.userStates.set('alice',{account:'Alice',metadata:{avatar:'https://photos.example/current.png'},avatarVersion:1});f.context.web.request=async url=>{f.requests.push(url);return{status:404,body:Buffer.alloc(0)};};await assert.rejects(f.load(),/404/);assert.deepEqual(f.requests,['https://photos.example/current.png']);
});
test('Persistent thumbnails skip HTTP and decoding after restart, but never bypass authentication',async t=>{const os=require('node:os'),directory=fs.mkdtempSync(path.join(os.tmpdir(),'dreams-persist-photo-')),{AvatarStore}=require('../src/services/avatar-store'),f=fixture();f.context.avatarStore=new AvatarStore(directory);t.after(()=>{f.context.avatarStore.close();fs.rmSync(directory,{recursive:true,force:true});});f.client.userStates.set('alice',{account:'Alice',avatarVersion:2});const first=await f.load();assert.equal(first.decodeInWorker,true);await Runtime.prototype.action.call(f.context,'avatar.thumbnail',{network:'net',nick:'Alice',version:2,image:first.image});f.context.avatarStore.close();f.context.avatarStore=new AvatarStore(directory);f.context.avatarCache.clear();const second=await f.load();assert.equal(second.decodeInWorker,false);assert.equal(f.requests.length,1);f.client.userStates.set('alice',{account:'',avatarVersion:3});assert.equal((await f.load()).empty,true);assert.equal(f.requests.length,1);});
test('Persistent negative photo entries avoid repeated downloads, and expiry uses conditional HTTP',async t=>{const os=require('node:os'),directory=fs.mkdtempSync(path.join(os.tmpdir(),'dreams-photo-http-')),{AvatarStore}=require('../src/services/avatar-store'),f=fixture();f.context.avatarStore=new AvatarStore(directory);t.after(()=>{f.context.avatarStore.close();fs.rmSync(directory,{recursive:true,force:true});});f.client.userStates.set('alice',{account:'Alice',avatarVersion:1});let calls=0;f.context.web.request=async()=>{calls++;return{status:404,body:Buffer.alloc(0)};};assert.equal((await f.load()).empty,true);assert.equal((await f.load()).empty,true);assert.equal(calls,1);f.context.avatarStore.clear();f.context.web.request=async()=>({status:200,body:f.bytes,headers:{etag:'"photo-1"'}});await f.load();f.context.avatarStore.db.exec('UPDATE avatars SET expires=0');f.context.avatarCache.clear();f.context.web.request=async(url,options)=>{assert.equal(options.headers['If-None-Match'],'"photo-1"');return{status:304,body:Buffer.alloc(0)};};assert.ok((await f.load()).image);});
test('An explicit photo refresh replaces negative or old automatic cache data',async t=>{const os=require('node:os'),directory=fs.mkdtempSync(path.join(os.tmpdir(),'dreams-refresh-photo-')),{AvatarStore}=require('../src/services/avatar-store'),f=fixture();f.context.avatarStore=new AvatarStore(directory);f.context.mediaCache=new Map();t.after(()=>{f.context.avatarStore.close();fs.rmSync(directory,{recursive:true,force:true});});f.client.userStates.set('alice',{account:'Alice',avatarVersion:1});const key=f.context.avatarStore.key('net','Alice','https://photos.example/Alice.png');f.context.avatarStore.put(key,{negative:true});await Runtime.prototype.action.call(f.context,'photo.load',{network:'net',nick:'Alice'});assert.ok((await f.load()).image);assert.equal(f.requests.length,1);});
