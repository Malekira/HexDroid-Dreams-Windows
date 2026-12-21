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
