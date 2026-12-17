const { test } = require("node:test"),
  assert = require("node:assert/strict");
const net = require("node:net"),
  crypto = require("node:crypto"),
  { once, EventEmitter } = require("node:events");
const { IrcClient } = require("../src/irc");
const { ScramSha256 } = require("../src/services/sasl");
const { SessionManager } = require("../src/services/sessions");
async function until(fn) {
  for (let i = 0; i < 300; i++) {
    if (fn()) return;
    await new Promise((r) => setTimeout(r, 10));
  }
  assert.fail("No llegó el evento de protocolo.");
}
test("SCRAM-SHA-256 verifies server signature and rejects injected nonces and excessive work", () => {
  const nonce = "clientnonce123",
    s = new ScramSha256("user", "pencil", nonce);
  assert.equal(s.first(), "n,,n=user,r=" + nonce);
  const salt = Buffer.from("test-salt-123"),
    first = `r=${nonce}servernonce,s=${salt.toString("base64")},i=4096`,
    final = s.challenge(first),
    bare = final.split(",p=")[0],
    auth = `n=user,r=${nonce},${first},${bare}`,
    salted = crypto.pbkdf2Sync("pencil", salt, 4096, 32, "sha256"),
    serverKey = crypto
      .createHmac("sha256", salted)
      .update("Server Key")
      .digest(),
    signature = crypto
      .createHmac("sha256", serverKey)
      .update(auth)
      .digest("base64");
  s.challenge("v=" + signature);
  assert.equal(s.verified, true);
  const bad = new ScramSha256("user", "pass", "nonce");
  bad.first();
  assert.throws(() => bad.challenge("r=other,s=YWJjZGVmZ2g=,i=4096"));
  assert.throws(() => bad.challenge("r=nonceserver,s=YWJjZGVmZ2g=,i=99999999"));
});
test("CAP negotiation exposes only acknowledged features and handles labeled history and typing", async (t) => {
  const received = [],
    peers = new Set();
  const server = net.createServer((socket) => {
    peers.add(socket);
    let buffer = "";
    socket.setEncoding("utf8");
    socket.on("data", (data) => {
      buffer += data;
      let i;
      while ((i = buffer.indexOf("\r\n")) >= 0) {
        const line = buffer.slice(0, i);
        buffer = buffer.slice(i + 2);
        received.push(line);
        if (line === "CAP LS 302")
          socket.write(
            ":s CAP * LS :server-time message-tags batch draft/chathistory echo-message\r\n",
          );
        if (line.startsWith("CAP REQ"))
          socket.write(
            ":s CAP * ACK :server-time message-tags batch draft/chathistory echo-message\r\n",
          );
        if (line === "CAP END") socket.write(":s 001 Tester :Welcome\r\n");
      }
    });
  });
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  const c = new IrcClient({
    host: "127.0.0.1",
    port: server.address().port,
    nick: "Tester",
    tls: false,
    channels: [],
  });
  t.after(() => {
    c.disconnect();
    for (const p of peers) p.destroy();
    server.close();
  });
  const messages = [];
  c.on("message", (m) => messages.push(m));
  c.connect();
  await until(() => c.ready);
  assert.ok(c.capabilities.has("draft/chathistory"));
  assert.ok(
    received.indexOf("CAP END") >
      received.findIndex((x) => x.startsWith("CAP REQ")),
  );
  c.requestHistory("#room", 25);
  c.sendTyping("#room", "active");
  c.sendMessage("#room", "hello");
  await until(() => received.some((x) => x === "PRIVMSG #room :hello"));
  const peer = [...peers][0];
  peer.write(
    "@msgid=server1;time=2026-11-05T00:00:00Z :Tester!u@h PRIVMSG #room :hello\r\n",
  );
  await until(() => messages.length === 2);
  assert.equal(messages[0].clientId, messages[1].clientId);
  assert.equal(messages[1].messageId, "server1");
  assert.equal(messages[1].pending, false);
  assert.ok(received.includes("CHATHISTORY LATEST #room * 25"));
  assert.ok(received.some((x) => x.startsWith("@+typing=active TAGMSG")));
});
test("Required SASL cannot silently fall back to unencrypted authentication", async () => {
  const c = new IrcClient(
    {
      host: "127.0.0.1",
      port: 6667,
      nick: "Tester",
      tls: false,
      channels: [],
      sasl: "PLAIN",
      saslUsername: "account",
    },
    { saslPassword: "never-sent" },
  );
  const problems = [];
  c.on("problem", (p) => problems.push(p));
  c.connect();
  await until(() => problems.length);
  assert.match(problems[0], /TLS/);
  assert.equal(c.socket, null);
});
test("Manual disconnect cancels a queued reconnect and preserves channel state", async () => {
  const clients = [];
  const manager = new SessionManager({
    clientFactory: () => {
      const c = new EventEmitter();
      c.profile = {};
      c.connect = () => {};
      c.disconnect = () => c.emit("status", { state: "disconnected" });
      clients.push(c);
      return c;
    },
  });
  manager.connect({
    id: "one",
    host: "irc.example",
    port: 6697,
    tls: true,
    channels: ["#room"],
    commands: [],
    commandDelay: 1000,
    autoReconnect: true,
    reconnectDelay: 1,
  });
  clients[0].emit("channel", { own: true, action: "join", target: "#other" });
  clients[0].emit("status", { state: "disconnected" });
  assert.ok(manager.sessions.get("one").retry);
  manager.disconnect("one");
  await new Promise((r) => setTimeout(r, 1100));
  assert.equal(clients.length, 1);
  assert.equal(manager.sessions.get("one").stopped, true);
  manager.close();
});
for (const mechanism of ["PLAIN", "SCRAM-SHA-256", "EXTERNAL"])
  test(
    "SASL " +
      mechanism +
      " completes over verified TLS" +
      (mechanism === "EXTERNAL" ? " with client certificate" : ""),
    async (t) => {
      const tls = require("node:tls"),
        certificate = await require("selfsigned").generate(
          [{ name: "commonName", value: "127.0.0.1" }],
          {
            keyType: "ec",
            curve: "P-256",
            extensions: [
              {
                name: "subjectAltName",
                altNames: [{ type: 7, ip: "127.0.0.1" }],
              },
            ],
          },
        );
      let authenticated = false,
        peerVerified = false,
        step = 0,
        first,
        serverFirst,
        nonce,
        salt = Buffer.from("independent-server-salt");
      const peers = new Set();
      const server = tls.createServer(
        {
          key: certificate.private,
          cert: certificate.cert,
          requestCert: mechanism === "EXTERNAL",
          rejectUnauthorized: mechanism === "EXTERNAL",
          ca: certificate.cert,
        },
        (socket) => {
          peers.add(socket);
          peerVerified = socket.authorized;
          let buffer = "";
          socket.setEncoding("utf8");
          socket.on("data", (data) => {
            buffer += data;
            let i;
            while ((i = buffer.indexOf("\r\n")) >= 0) {
              const line = buffer.slice(0, i);
              buffer = buffer.slice(i + 2);
              if (line === "CAP LS 302")
                socket.write(":s CAP * LS :sasl=" + mechanism + "\r\n");
              else if (line.startsWith("CAP REQ"))
                socket.write(":s CAP * ACK :sasl\r\n");
              else if (line === "AUTHENTICATE " + mechanism)
                socket.write("AUTHENTICATE +\r\n");
              else if (line.startsWith("AUTHENTICATE ")) {
                const response = line.slice(13),
                  decoded =
                    response === "+"
                      ? ""
                      : Buffer.from(response, "base64").toString();
                if (mechanism === "PLAIN") {
                  assert.equal(decoded, "\0account\0correct-password");
                  authenticated = true;
                  socket.write(":s 903 Tester :Authenticated\r\n");
                } else if (mechanism === "EXTERNAL") {
                  assert.equal(decoded, "account");
                  assert.equal(peerVerified, true);
                  authenticated = true;
                  socket.write(":s 903 Tester :Authenticated\r\n");
                } else if (step++ === 0) {
                  assert.ok(decoded.startsWith("n,,n=account,r="));
                  first = decoded.slice(3);
                  nonce = first.split("r=")[1] + "server";
                  serverFirst = `r=${nonce},s=${salt.toString("base64")},i=4096`;
                  socket.write(
                    "AUTHENTICATE " +
                      Buffer.from(serverFirst).toString("base64") +
                      "\r\n",
                  );
                } else if (step === 2) {
                  const final = decoded.split(",p=")[0],
                    auth = first + "," + serverFirst + "," + final,
                    salted = crypto.pbkdf2Sync(
                      "correct-password",
                      salt,
                      4096,
                      32,
                      "sha256",
                    ),
                    h = (k, v) =>
                      crypto.createHmac("sha256", k).update(v).digest(),
                    clientKey = h(salted, "Client Key"),
                    stored = crypto
                      .createHash("sha256")
                      .update(clientKey)
                      .digest(),
                    signature = h(stored, auth),
                    expected = Buffer.from(
                      clientKey.map((b, j) => b ^ signature[j]),
                    ).toString("base64");
                  assert.equal(decoded.split(",p=")[1], expected);
                  socket.write(
                    "AUTHENTICATE " +
                      Buffer.from(
                        "v=" +
                          h(h(salted, "Server Key"), auth).toString("base64"),
                      ).toString("base64") +
                      "\r\n",
                  );
                } else {
                  assert.equal(response, "+");
                  authenticated = true;
                  socket.write(":s 903 Tester :Authenticated\r\n");
                }
              } else if (line === "CAP END") {
                assert.equal(authenticated, true);
                socket.write(":s 001 Tester :Welcome\r\n");
              }
            }
          });
        },
      );
      server.listen(0, "127.0.0.1");
      await once(server, "listening");
      const c = new IrcClient(
        {
          host: "127.0.0.1",
          port: server.address().port,
          nick: "Tester",
          channels: [],
          tls: true,
          sasl: mechanism,
          saslUsername: "account",
        },
        {
          ca: certificate.cert,
          saslPassword: "correct-password",
          ...(mechanism === "EXTERNAL"
            ? {
                clientCertificate: {
                  cert: certificate.cert,
                  key: certificate.private,
                },
              }
            : {}),
        },
      );
      const problems = [];
      c.on("problem", (p) => problems.push(p));
      t.after(() => {
        c.disconnect();
        for (const p of peers) p.destroy();
        server.close();
      });
      c.connect();
      await until(() => c.ready || problems.length);
      assert.deepEqual(problems, []);
      assert.equal(c.ready, true);
      assert.equal(authenticated, true);
    },
  );
test("Multiline sends negotiated batches and protected raw sends cannot bypass the cipher", () => {
  const c = new IrcClient({
      host: "localhost",
      port: 6667,
      nick: "Tester",
      tls: false,
      channels: [],
    }),
    wire = [],
    messages = [];
  c.ready = true;
  c.socket = {
    writable: true,
    destroyed: false,
    write: (bytes) => wire.push(bytes.toString()),
  };
  c.on("message", (m) => messages.push(m));
  c.capabilities = new Set(["draft/multiline", "batch", "message-tags"]);
  c.sendMultiline("#room", ["first", "second"]);
  assert.match(wire[0], /^BATCH \+.* draft\/multiline #room/);
  assert.match(wire[1], /^@batch=.* PRIVMSG #room :first/);
  assert.equal(messages[0].text, "first\nsecond");
  c.protectedTarget = (target) => target === "#secret";
  assert.throws(() => c.sendRaw("PRIVMSG #secret :exposed"), /cifrado/);
  assert.throws(() => c.sendRaw("@x=y NOTICE #secret :exposed"), /cifrado/);
  c.cipher = { encrypt: () => ["+AGM ciphertext"] };
  c.sendMessage("#secret", "hidden");
  assert.ok(
    wire.some((line) => line.includes("PRIVMSG #secret :+AGM ciphertext")),
  );
  assert.ok(
    !wire.some((line) => line.includes(":hidden") || line.includes(":exposed")),
  );
});

test('Per-network post-connect slash commands run in order and stop after disconnect',async()=>{
 const clients=[],lines=[];const manager=new SessionManager({clientFactory:()=>{const c=new EventEmitter();c.ready=true;c.profile={};c.connect=()=>{};c.disconnect=()=>{c.ready=false;c.emit('status',{state:'disconnected'});};c.sendRaw=line=>lines.push(line);c.sendMessage=(target,text)=>lines.push('PRIVMSG '+target+' :'+text);clients.push(c);return c;}});
 manager.connect({id:'one',host:'localhost',port:6667,tls:false,nick:'Me',channels:[],commands:['/nick NewNick','/identify pass'],commandDelay:20});clients[0].emit('status',{state:'connected'});await until(()=>lines.includes('PRIVMSG NickServ :IDENTIFY pass'));clients[0].nick='Me';clients[0].emit('user-state',{nick:'Me',account:'account'});await until(()=>lines.length===2);assert.deepEqual(lines,['PRIVMSG NickServ :IDENTIFY pass','NICK NewNick']);manager.disconnect('one');manager.close();
});
test('Avatar metadata numeric replies update the network user state',()=>{
 const client=new IrcClient({host:'localhost',port:6667,tls:false,nick:'Me',channels:[]}),events=[];client.on('user-state',e=>events.push(e));client.receive(Buffer.from(':server 761 Me Alice avatar * :https://example.org/avatar.png\r\n'));assert.equal(client.userStates.get('alice').metadata.avatar,'https://example.org/avatar.png');assert.equal(events[0].nick,'Alice');
});
test('Avatar discovery subscribes after registration and learns legacy photos through WHO, WHOX, JOIN and SETNAME',()=>{
 const client=new IrcClient({host:'localhost',port:6667,tls:false,nick:'Me',channels:[]}),wire=[],events=[];client.sendRaw=line=>wire.push(line);client.on('user-state',e=>events.push(e));
 client.receive(Buffer.from(':s CAP Me ACK :draft/metadata-2 batch standard-replies\r\n'));assert.equal(wire.some(l=>l.startsWith('METADATA')),false);
 client.receive(Buffer.from(':s 001 Me :welcome\r\n:s 005 Me WHOX :supported\r\n:Me!u@h JOIN :#room\r\n'));
 assert.ok(wire.includes('METADATA * SUB avatar'));assert.ok(wire.includes('METADATA * GET avatar'));assert.ok(wire.includes('METADATA #room SYNC'));assert.ok(wire.includes('WHO #room %tcuhnfar,152'));
 const encoded=Buffer.from('#|female|42|/avatar/Chat/Other.png').toString('base64');
 for(const line of [':Alice!u@h JOIN #room account :'+encoded,':Bob!u@h SETNAME :'+encoded,':s 352 Me #room u h s Carol H :0 '+encoded,':s 354 Me 152 #room u h Dave H account :'+encoded])client.receive(Buffer.from(line+'\r\n'));
 for(const nick of ['alice','bob','carol','dave'])assert.equal(client.userStates.get(nick).legacyPhoto,'https://chat-avatars.chateagratis.net/avatar/Chat/Other.png');
 client.receive(Buffer.from(':s METADATA Alice!u@h avatar * :https://chat-avatars.chateagratis.net/new.png?v=2\r\n'));
 assert.equal(client.userStates.get('alice').metadata.avatar,'https://chat-avatars.chateagratis.net/new.png?v=2');
 client.receive(Buffer.from(':Alice!u@h SETNAME :'+encoded+'\r\n'));assert.equal(events.at(-1).metadata.avatar,'https://chat-avatars.chateagratis.net/new.png?v=2');
 client.receive(Buffer.from(':s METADATA Alice avatar *\r\n'));assert.equal(client.userStates.get('alice').metadata.avatar,'');
 client.receive(Buffer.from(':Alice!u@h QUIT :bye\r\n:Alice!new@host JOIN #room new :'+encoded+'\r\n'));assert.equal(client.userStates.get('alice').metadata,undefined);
});
test('Own avatar publication is gated by registration and capability, follows nick changes and can be removed',()=>{
 const c=new IrcClient({host:'localhost',port:6667,tls:false,nick:'Me',channels:[],ownAvatarTemplate:'https://chat-avatars.chateagratis.net/avatar/Chat/{Nick}.png'}),wire=[];c.sendRaw=line=>wire.push(line);
 assert.equal(c.publishOwnAvatar().pending,true);c.ready=true;assert.equal(c.publishOwnAvatar().unsupported,true);c.capabilities.add('draft/metadata-2');c.userStates.set('me',{account:'Me'});c.publishOwnAvatar();assert.match(wire.at(-1),/^METADATA \* SET avatar :https:\/\/chat-avatars.chateagratis.net\/avatar\/Chat\/Me.png\?v=/);const count=wire.length;c.publishOwnAvatar();assert.equal(wire.length,count);
 c.receive(Buffer.from(':Me!u@h NICK :NewMe\r\n'));assert.ok(wire.at(-1).includes('/Me.png?v='));c.profile.publishPhoto=false;c.publishOwnAvatar(true);assert.equal(wire.at(-1),'METADATA * SET avatar');c.presence.stop();
});
test('IRC operator permission follows server authentication and explicit user-mode removal',()=>{const c=new IrcClient({host:'localhost',port:6667,tls:false,nick:'Me',channels:[]}),events=[];c.on('oper-state',e=>events.push(e));c.receive(Buffer.from(':s 381 Me :You are an IRC operator\r\n:Me!u@h MODE Me -o\r\n:s 221 Me +iO\r\n'));assert.deepEqual(events.map(e=>e.oper),[true,false,true]);});
test('Styled echoes consume one pending send at a time even if the server strips IRC styles',()=>{
 const {parseLine}=require('../src/irc'),{Workspace}=require('../src/workspace');
 const c=new IrcClient({host:'localhost',port:6667,nick:'Me',tls:false,channels:[]});c.ready=true;c.capabilities.add('echo-message');c.sendTagged=()=>{};
 const ws=new Workspace();c.on('message',m=>ws.addMessage('n',m.target,m));
 for(let i=0;i<2;i++)c.sendMessage('Bob','\x02\x0313hola\x0f');
 assert.equal(ws.conversation('n','Bob').messages.length,2);
 for(let i=0;i<2;i++)c.handle(parseLine(':Me!u@h PRIVMSG Bob :hola'));
 const rows=ws.conversation('n','Bob').messages;assert.equal(rows.length,2);assert.ok(rows.every(m=>!m.pending));assert.notEqual(rows[0].clientId,rows[1].clientId);assert.equal(c.pendingEcho.size,0);
 c.handle(parseLine(':Me!u@h PRIVMSG Bob :hola'));assert.equal(ws.conversation('n','Bob').messages.length,3);
});
test('Echo labels confirm their own send; history and other users never consume pending sends',()=>{
 const{parseLine}=require('../src/irc');const c=new IrcClient({host:'localhost',port:6667,nick:'Me',tls:false,channels:[]});c.ready=true;c.capabilities=new Set(['echo-message','labeled-response']);let sent;c.sendTagged=(line,tags)=>sent=tags;
 const rows=[];c.on('message',m=>rows.push(m));c.sendMessage('#room','\x1fhello\x1f');const id=sent.label;
 c.batches.set('old',{type:'chathistory'});c.handle(parseLine('@batch=old :Me!u@h PRIVMSG #room :hello'));c.handle(parseLine(':Alice!u@h PRIVMSG #room :hello'));assert.equal(c.pendingEcho.size,1);
 c.handle(parseLine('@label='+id+' :Me!u@h PRIVMSG #room :server-normalized hello'));assert.equal(rows.at(-1).clientId,id);assert.equal(rows.at(-1).pending,false);assert.equal(c.pendingEcho.size,0);
});
test('WHOIS server-routing failures finish the floating profile instead of leaving an endless lookup',()=>{
 const{parseLine}=require('../src/irc'),c=new IrcClient({host:'localhost',port:6667,nick:'Me',tls:false,channels:[]});const profile=[];c.on('user-profile',e=>profile.push(e));c.on('problem',()=>{});c.handle(parseLine(':server 402 Me MissingNick :No such server'));assert.equal(profile[0].code,'402');assert.equal(profile[0].nick,'MissingNick');assert.equal(profile[0].error,true);
});
test('Room events include bans, rejected joins and server sanctions without inventing events',()=>{
 const c=new IrcClient({id:'test',host:'localhost',port:6667,tls:false,nick:'Me',channels:[]});c.sendRaw=()=>{};c.joined.set('#room','#Room');c.members.set('#room',new Map([['me','Me'],['alice','Alice']]));const rows=[];c.on('room-event',e=>rows.push(e));c.on('problem',()=>{});const {parseLine}=require('../src/irc');
 for(const line of [':Op!u@host MODE #Room +b *!*@bad',':s 474 Me #Room :Cannot join (+b)',':s NOTICE Me :Z-lined user Alice',':s NOTICE Me :Welcome',':Oper KILL Alice :Policy'])c.handle(parseLine(line));
 assert.equal(rows.length,4);assert.ok(rows[3].text.includes("KILL"));assert.ok(rows[0].text.includes('+b *!*@bad'));assert.ok(rows[1].text.includes('Cannot join'));assert.ok(rows[2].text.includes('Z-lined'));
 const profiles=[];c.on('user-profile',e=>profiles.push(e));c.receive(Buffer.from(':s 311 Me Alice u h * :\x0313💋🦆\x0f\r\n'));assert.equal(profiles[0].realName,'\x0313💋🦆\x0f');c.presence.stop();
});
test('Long Status VALIDATE is one exact wire line; chat limits and injection protection remain enforced',()=>{
 const {executeInput}=require('../src/commands'),c=new IrcClient({id:'long',host:'localhost',port:6667,nick:'Tester',tls:false,channels:[]}),wire=[],events=[];c.ready=true;c.socket={writable:true,destroyed:false,write:bytes=>wire.push(bytes.toString())};c.on('protocol',e=>events.push(e));const token='eyJ'+('Ab9_-'.repeat(2500));executeInput(c,'*','/raw VALIDATE '+token);assert.deepEqual(wire,['VALIDATE '+token+'\r\n']);assert.equal(events.at(-1).line,'VALIDATE [omitido]');assert.ok(!JSON.stringify(events).includes(token));for(const target of ['#room','Alice'])assert.throws(()=>executeInput(c,target,'/raw VALIDATE '+token));for(const cmd of ['PRIVMSG #room :','NOTICE Alice :','TAGMSG #room '])assert.throws(()=>executeInput(c,'*','/raw '+cmd+'x'.repeat(600)));assert.throws(()=>executeInput(c,'*','/raw VALIDATE token\nOPER x y'));assert.equal(wire.length,1);executeInput(c,'*','/quote VALIDATE '+token);assert.equal(wire[1],wire[0]);assert.throws(()=>executeInput(c,'*','/raw VALIDATE '+'💋'.repeat(20000)));assert.equal(wire.length,2);
});
test('Empty direct sends and negotiated multiline gaps produce neither wire frames nor local echoes',()=>{const c=new IrcClient({id:'blank',host:'localhost',port:6667,nick:'Me',tls:false,channels:[]}),wire=[],messages=[];c.ready=true;c.socket={writable:true,destroyed:false,write:b=>wire.push(b.toString())};c.on('message',m=>messages.push(m));c.capabilities=new Set(['draft/multiline','batch','message-tags']);for(const body of [' ','\x02\x0306 \x0f','\x1b[31m \x1b[0m'])c.sendMessage('#room',body);c.sendMultiline('#room',[' ','\x02\x0f']);c.sendRaw('PRIVMSG #room :\x02 \x0f');assert.equal(wire.length,0);assert.equal(messages.length,0);c.sendMultiline('#room',['\x02 \x0f','Hola','\t','Adiós']);assert.equal(wire.filter(line=>line.includes('PRIVMSG')).length,2);assert.ok(wire.some(line=>line.includes(':Hola')));assert.ok(wire.some(line=>line.includes(':Adiós')));});
test('a missing WHOIS nick triggers WHOWAS once on the same client and keeps replies in the original conversation',()=>{
 const c=new IrcClient({host:'localhost',port:6667,nick:'Me',channels:[]}),wire=[],rows=[],profiles=[];c.sendRaw=line=>wire.push(line);c.on('server',e=>rows.push(e));c.on('user-profile',e=>profiles.push(e));
 c.request('WHOIS Gone Gone','*consultas*');c.receive(Buffer.from(':s 401 Me Gone :No such nick\r\n:s 401 Me Gone :No such nick\r\n:s 318 Me Gone :End WHOIS\r\n:s 314 Me Gone ident vhost * :Nombre anterior\r\n:s 312 Me Gone irc.example :Last seen\r\n:s 369 Me Gone :End WHOWAS\r\n'));
 assert.deepEqual(wire,['WHOIS Gone Gone','WHOWAS Gone']);assert.equal(profiles.find(p=>p.code==='401').whowas,true);assert.equal(profiles.find(p=>p.code==='314').realName,'Nombre anterior');assert.equal(profiles.find(p=>p.code==='369').complete,true);assert.equal(rows.filter(r=>['314','312','369'].includes(r.code)).every(r=>r.target==='*consultas*'),true);
 c.receive(Buffer.from(':s 401 Me Unrelated :No such nick\r\n'));assert.equal(wire.length,2);c.request('WHOIS Other Other','#room');c.receive(Buffer.from(':s 401 Me Other :No such nick\r\n:s 318 Me Other :End\r\n:s 406 Me Other :No history\r\n'));assert.equal(rows.at(-1).target,'#room');assert.equal(wire.at(-1),'WHOWAS Other');
});
test('Contactos fallback WHOX decodes the vhost without leaking the automatic reply into Status',()=>{const c=new IrcClient({host:'localhost',port:6667,nick:'Me',channels:[],notifyNicks:['Alice']}),wire=[],profiles=[],server=[];c.ready=true;c.sendRaw=line=>{wire.push(line);c.presence.observe(line);};c.whox=true;c.on('server',e=>server.push(e));c.on('presence-notification',e=>profiles.push(e));c.presence.update('Alice',false);c.presence.update('Alice',true);c.presence.hosts.flush();c.receive(Buffer.from(':s 302 Me :\r\n'));const pending=c.presence.hosts.waiting.get('alice');pending.after=0;c.presence.hosts.flush();assert.equal(wire.at(-1),'WHO Alice %tcuhnfar,154');c.receive(Buffer.from(':s 354 Me 154 * ident vhost.example Alice H 0 :Someone\r\n:s 315 Me Alice :End\r\n'));assert.equal(profiles.length,1);assert.equal(profiles[0].host,'vhost.example');assert.equal(server.filter(e=>['354','315'].includes(e.code)).every(e=>e.routineWho),true);assert.equal(wire.some(line=>line.startsWith('WHOIS ')),false);c.presence.stop();});
test('Contactos reuses a host received in chat after a failed lookup, without another alert or a query',()=>{const c=new IrcClient({host:'localhost',port:6667,nick:'Me',channels:[],notifyNicks:['Alice']}),wire=[],updates=[],alerts=[];c.ready=true;c.sendRaw=line=>wire.push(line);c.on('presence-identity',e=>updates.push(e));c.on('presence-notification',e=>alerts.push(e));c.presence.update('Alice',false);c.presence.update('Alice',true);c.presence.hosts.fail();assert.equal(alerts.length,1);c.receive(Buffer.from(':Alice!ident@from-chat.vhost PRIVMSG Me :hola\r\n'));assert.equal(c.presence.known('Alice').host,'from-chat.vhost');assert.equal(updates.length,1);assert.equal(updates[0].presenceKey,alerts[0].presenceKey);assert.equal(alerts.length,1);assert.deepEqual(wire,[]);c.presence.stop();});
