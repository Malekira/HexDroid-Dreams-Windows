"use strict";
const { token, cleanText, fold } = require("./irc");
function executeInput(client, target, text, emit = () => {}) {
  if (!client?.ready) throw new Error("Conecta primero esta red.");
  const statusRaw = target === "*" && typeof text === "string" && /^\/(?:raw|quote)\s/i.test(text);
  if (typeof text !== "string" || text.length > (statusRaw ? 65534 : 10000))
    throw new Error("Mensaje no válido o demasiado largo.");
  if (!text.startsWith("/") || text.startsWith("//")) {
    token(target, "Destino");
    if (target === "*")
      throw new Error("Selecciona una sala o un privado para enviar mensajes.");
    const lines = (text.startsWith("//") ? text.slice(1) : text)
      .split(/\r?\n/)
      .filter((line) => require("./formatting").plain(line).trim());
    if (lines.length > 20)
      throw new Error("Envía como máximo 20 líneas cada vez.");
    for (const line of lines) {
      cleanText(line);
      if (Buffer.byteLength(`PRIVMSG ${target} :${line}`) > 510)
        throw new Error("Una línea es demasiado larga para IRC.");
    }
    if (lines.length > 1 && typeof client.sendMultiline === "function")
      client.sendMultiline(target, lines);
    else for (const line of lines) client.sendMessage(target, line);
    return;
  }
  cleanText(text);
  const split = text.indexOf(" "),
    command = (split < 0 ? text.slice(1) : text.slice(1, split)).toLowerCase(),
    args = split < 0 ? "" : text.slice(split + 1).trim();
  const serverRequest=(line,options)=>{
    if(require('./service-targets').isService(line.replace(/^@[^ ]+ /,'').split(' ')[0])){client.sendRaw(line,options);return;}
    if(options!==undefined){const who=/^WHO\s+(\S+)/i.exec(line);if(who)client.whoRequests?.add(who[1],'*consultas*');client.sendRaw(line,options);client.commandReplies?.add(line,'*consultas*');}
    else if(typeof client.request==='function')client.request(line,'*consultas*');else client.sendRaw(line);
    emit('query',{target:'*consultas*'});
  };
  const channel = () => {
    token(target, "Sala");
    if (!/^[#&+!]/.test(target))
      throw new Error("Selecciona una sala para esta acción.");
    return target;
  };
  if (command === "join" || command === "j") {
    const [rooms,keys,...extra]=args.split(/\s+/);if(!rooms||extra.length)throw Error('Uso: /join #sala [clave]');
    if(rooms==='0'){if(keys)throw Error('JOIN 0 no acepta clave.');client.sendRaw('JOIN 0');return;}
    const names=rooms.split(',').map(room=>/^[#&+!]/.test(room)?room:'#'+room),secrets=keys?.split(',')||[];
    for(const room of names){token(room,'Sala');if(room.length<2)throw Error('Indica una sala.');}for(const key of secrets)token(key,'Clave');
    if(secrets.length>names.length)throw Error('Hay más claves que salas.');for(let i=0;i<names.length;i++)client.join(names[i],secrets[i]);
  }
  else if (command === "identify") {
    if (!args)
      throw new Error(
        "Uso: /identify contraseña o /identify cuenta contraseña",
      );
    client.sendMessage("NickServ", "IDENTIFY " + args);
  } else if (command === "login") {
    if (!args) throw new Error("Uso: /login cuenta contraseña");
    client.sendRaw("LOGIN " + args);
  } else if (command === "dice") {
    if(args)throw new Error("Uso: /dice (un dado de seis lados).");
    token(target,"Destino");if(target==='*'||target==='*consultas*')throw new Error("Selecciona una sala o un privado para lanzar el dado.");
    client.sendMessage(target,"lanza un dado de 6 lados y obtiene "+require('node:crypto').randomInt(1,7)+" 🎲",true);
  } else if (command === "me") client.sendMessage(target, args, true);
  else if(command==="idle"){token(args||target,"Apodo");if(!client.idleQuery)throw Error("Consulta de idle no disponible.");client.idleQuery.query(args||target);emit("query",{target:"*consultas*"});}
  else if (command === "query") {
    token(args, "Apodo");
    emit("query", { target: args });
  } else if (command === "msg" || command === "notice") {
    const space = args.indexOf(" ");
    if (space < 1) throw new Error(`Uso: /${command} apodo mensaje`);
    const to = args.slice(0, space),
      body = require("./service-targets").plain(to,args.slice(space + 1));
    token(to, "Destino");
    if(!require("./formatting").plain(body).trim())return;
    if (command === "msg") client.sendMessage(to, body);
    else if(client.sendNotice)client.sendNotice(to,body,{originTarget:target});
    else {
      client.sendRaw(`NOTICE ${to} :${body}`);
      emit("message", {
        target: to,
        text: body,
        nick: client.nick,
        own: true,
        notice: true,
        originTarget:target,
      });
    }
  } else if (['part','leave','cycle','hop','rejoin'].includes(command)) {
    const words=args.split(/\s+/),explicit=/^[#&+!]/.test(words[0]),room=explicit?words.shift():channel(),reason=(explicit?words.join(' '):args)||(['part','leave'].includes(command)?'Hasta pronto':'Volviendo');
    for(const name of room.split(',')){token(name,'Sala');if(!/^[#&+!].+/.test(name))throw Error('Sala no válida.');}
    if(!['part','leave'].includes(command)&&room.includes(','))throw Error('Uso: /hop [#sala] [motivo]');
    if(!['part','leave'].includes(command)&&client.joined&&!client.joined.has(fold(room)))throw Error('No estás en esa sala.');
    client.sendRaw('PART '+room+' :'+reason);if(!['part','leave'].includes(command))client.join(room);
  } else if (command === "nick") {
    token(args, "Apodo");
    client.sendRaw(`NICK ${args}`);
  } else if (command === "whois" || command === "who") {
    const words=(args||target).split(/\s+/);for(const word of words)token(word.replace(/,/g,''),'Destino');if(command==='whois'&&words.length>2)throw Error('Uso: /whois [servidor] nick');
    const nick=words.at(-1),line=command.toUpperCase()+' '+(command==='whois'&&words.length===1&&!nick.includes(',')?nick+' '+nick:words.join(' '));
    if(typeof client.request==='function')client.request(line,'*consultas*');else client.sendRaw(line);
    emit('query',{target:'*consultas*',...(command==='whois'?{whois:nick}:{})});
  } else if (command === "topic") {
    const space=args.indexOf(' '),explicit=/^[#&+!]/.test(args),room=explicit?(space<0?args:args.slice(0,space)):channel(),body=explicit?(space<0?'':args.slice(space+1)):args;token(room,'Sala');
    client.sendRaw('TOPIC '+room+(body?' :'+body.replace(/^:/,''):''));
  }
  else if (command === "mode") {const destination=/^[#&+!]/.test(target)?channel():client.nick;const value=args&&/^[+-]/.test(args)?destination+' '+args:args||destination;client.sendRaw('MODE '+value);}
  else if (
    ["op", "deop", "voice", "devoice", "ban", "unban"].includes(command)
  ) {
    const words=args.split(/\s+/).filter(Boolean),room=/^[#&+!]/.test(words[0]||'')?words.shift():channel();token(room,'Sala');
    const mode={op:'o',deop:'o',voice:'v',devoice:'v',ban:'b',unban:'b'}[command],minus=['deop','devoice','unban'].includes(command);
    if(!words.length){if(command==='ban'){serverRequest('MODE '+room+' +b');return;}throw Error('Indica un usuario o máscara.');}
    if(words.length>4)throw Error('Usá como máximo cuatro usuarios por comando.');for(const word of words)token(word,'Usuario o máscara');client.sendRaw('MODE '+room+' '+(minus?'-':'+')+mode.repeat(words.length)+' '+words.join(' '));
  } else if (command === "kick" || command === "kickban") {
    const words=args.split(/\s+/),room=/^[#&+!]/.test(words[0])?words.shift():channel(),nick=words.shift();token(room,'Sala');token(nick,'Apodo');
    if(command==='kickban')client.sendRaw('MODE '+room+' +b '+nick+'!*@*');client.sendRaw('KICK '+room+' '+nick+' :'+(words.join(' ').replace(/^:/,'')||'Expulsado'));
  } else if (command === "invite") {
    const [nick,room,...extra]=args.split(/\s+/);token(nick,'Apodo');if(extra.length)throw Error('Uso: /invite nick [#sala]');const destination=room||channel();token(destination,'Sala');if(!/^[#&+!]/.test(destination))throw Error('Sala no válida.');client.sendRaw('INVITE '+nick+' '+destination);
  } else if (command === "amsg" || command === "ame") {
    for (const joined of client.joined?.values() || [])
      client.sendMessage(joined, args, command === "ame");
  } else if (command === "markread") client.markRead(args || target);
  else if (command === "ctcp" || command === "ping") {
    const [nick, ...words] = args.split(" ");
    token(nick, "Apodo");
    const body = command === "ping" ? "PING " + Date.now() : words.join(" ");
    if (!body) throw new Error("Uso: /ctcp apodo VERSION");
    client.sendRaw(`PRIVMSG ${nick} :\x01${body}\x01`);
  } else if (
    [
      "ns",
      "nickserv",
      "cs",
      "chanserv",
      "hs",
      "hostserv",
      "os",
      "operserv",
    ].includes(command)
  ) {
    const service = {
      ns: "NickServ",
      nickserv: "NickServ",
      cs: "ChanServ",
      chanserv: "ChanServ",
      hs: "HostServ",
      hostserv: "HostServ",
      os: "OperServ",
      operserv: "OperServ",
    }[command];
    client.sendMessage(service, args);
  } else if (
    [
      "monitor",
      "metadata",
      "register",
      "verify",
      "names",
      "whowas",
      "knock",
      "oper",
      "kline",
      "unkline",
      "gline",
      "ungline",
      "rehash",
    ].includes(command)
  )
    serverRequest(command.toUpperCase() + (args ? " " + args : ""));
  else if (command === "quit") client.disconnect(args||undefined);
  else if(command==='kill'){const [nick,...reason]=args.split(/\s+/);token(nick,'Apodo');serverRequest('KILL '+nick+' :'+(reason.join(' ')||'Desconectado'));}
  else if(command==='wallops'){if(!args)throw Error('Uso: /wallops mensaje');serverRequest('WALLOPS :'+args.replace(/^:/,''));}
  else if (command === "raw" || command === "quote") {
    if (!args) throw new Error("Introduce un comando IRC.");
    if(/^(?:PRIVMSG|NOTICE|TAGMSG)\s/i.test(args))client.sendRaw(args,{statusCommand:statusRaw});else serverRequest(args,{statusCommand:statusRaw});
  } else if (
    [
      "list",
      "time",
      "version",
      "motd",
      "admin",
      "info",
      "away",
      "back",
    ].includes(command)
  )
    serverRequest(
      command === "back"
        ? "AWAY"
        : command === "away"
          ? `AWAY${args ? " :" + args : ""}`
          : command.toUpperCase() + (args ? " " + args : ""),
    );
  else if (/^[a-z][a-z0-9_-]*$/.test(command))
    serverRequest(command.toUpperCase() + (args ? " " + args : ""));
  else throw new Error("Nombre de comando IRC no válido.");
}
module.exports = { executeInput };
