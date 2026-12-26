"use strict";
// Desktop interactions shared by the room, identity editor and user sidebar.
(() => {
  const DEFAULT_PHOTOS =
    "https://chat-avatars.chateagratis.net/avatar/Chat/{Nick}.png";
  const call = async (name, data = {}) => {
    if (!api.advanced) throw new Error("Función no disponible.");
    const r = await api.advanced(name, data);
    if (r?.error) throw new Error(r.error);
    return r;
  };
  const run = (fn) =>
    Promise.resolve()
      .then(fn)
      .catch((e) => notify(e.message, true));
  function button(text, fn, parent) {
    const b = el("button", "secondary", text);
    b.type = "button";
    b.onclick = () => run(fn);
    parent.append(b);
    return b;
  }
  function floating(id, title, small = false) {
    const d = el("dialog", small ? "utility-dialog" : "feature-dialog");
    d.id = id;
    const h = el("header", "dialog-header");
    h.append(el("h2", "", title));
    button("Cerrar", () => d.close(), h);
    const body = el("div", "form-content");
    d.append(h, body);
    document.body.append(d);
    return { dialog: d, body };
  }
  function field(parent, text, type, value) {
    if (type === "color" && /^#[a-f\d]{3}$/i.test(value || ""))
      value =
        "#" +
        value
          .slice(1)
          .split("")
          .map((c) => c + c)
          .join("");
    const label = el("label", "feature-field", text),
      i = el(type === "select" ? "select" : "input");
    i.setAttribute("aria-label", text);
    if (type !== "select") i.type = type;
    if (type === "checkbox") i.checked = !!value;
    else if (type !== "select") i.value = value ?? "";
    label.append(i);
    parent.append(label);
    return i;
  }
  function photoSource(id, nick) {
    return avatarFor(id, nick);
  }
  const full = floating("photo-dialog", "Foto completa", true);
  let fullRequest = 0,fullSubject=null;
  async function showPhoto(id, nick, url) {
    const request = ++fullRequest;fullSubject={id,nick};
    full.body.replaceChildren(el("p", "muted", "Cargando foto…"));
    if (!full.dialog.open) full.dialog.showModal();
    try {
      const r = await call("photo.load", { network: id, nick, url });
      if (request !== fullRequest || !full.dialog.open) return;
      if (r.cancelled) {
        full.dialog.close();
        return;
      }
      const img = el("img", "full-photo");
      img.src = r.image;
      img.alt = "Foto de " + nick;
      full.body.replaceChildren(img);
      button(
        "Guardar foto",
        () => call("media.save", { cacheId: r.cacheId }),
        full.body,
      );
    } catch (e) {
      if (request === fullRequest)
        full.body.replaceChildren(el("p", "form-error", e.message));
    }
  }
  full.dialog.addEventListener("close", () => fullRequest++);
  api.onEvent(event=>{if(event.type==='nick'&&fullSubject?.id===event.id&&fold(fullSubject.nick)===fold(event.old))fullSubject.nick=event.nick;if(event.type==='user-state'&&Object.hasOwn(event,'account')&&!event.account&&fullSubject?.id===event.id&&fold(fullSubject.nick)===fold(event.nick)&&full.dialog.open){fullRequest++;full.body.replaceChildren(el('p','note','Foto no disponible: el usuario no está identificado.'));}});
  const whoisWindow = floating("whois-profile-dialog", "WHOIS", true);
  const userPanel = el("section", "user-profile");
  userPanel.id = "user-profile";
  userPanel.hidden = true;
  $("users-panel").append(userPanel);
  let viewing = null;
  window.getDreamsAvatarSubjects=()=>viewing?[{id:viewing.id,nick:viewing.nick}]:[];
  window.refreshDreamsViewedProfile=(id,nick)=>{if(viewing?.id===id&&fold(viewing.nick)===fold(nick))showProfile();};
  window.getDreamsProfileContext=()=>userPanel.hidden?null:viewing;
  function closeProfile() {
    if (whoisWindow.dialog.open) whoisWindow.dialog.close();
    $("users-panel").append(userPanel);
    viewing = null;
    if(selected()?.kind!=='channel'&&selected()?.profileVisible){delete selected().profileVisible;applyConversationUsers();}
    userPanel.hidden = true;
    $("user-list").hidden = false;
    document.querySelector(".user-search").hidden = false;
    document.querySelector(".users-hint").hidden = false;
  }
  function openInvite(id,nick){
    const n=network(id),rooms=[...n.conversations.values()].filter(c=>c.kind==='channel'&&c.joined);
    if(n.state!=='connected'||!rooms.length)throw Error('Entrá en una sala de esta red para invitar al usuario.');
    const {dialog,body}=floating('profile-invite-dialog','Invitar a '+nick,true),label=el('label','','Sala'),select=el('select'),feedback=el('p','form-error');select.setAttribute('aria-label','Sala de la invitación');
    for(const c of rooms){const option=el('option','',c.name);option.value=c.name;select.append(option);}if(active?.id===id&&selected()?.kind==='channel')select.value=selected().name;
    label.append(select);body.append(label,feedback);const send=button('Invitar',async()=>{send.disabled=true;try{await call('user.invite',{network:id,nick,channel:select.value});dialog.close();dialog.remove();notify('Invitación enviada a '+nick+'.');}catch(error){feedback.textContent=error.message;}finally{send.disabled=false;}},body);dialog.addEventListener('close',()=>dialog.remove(),{once:true});dialog.showModal();
  }
  async function openGiveBan(id,room,nick,details){
    const known=await call('bans.context',{network:id,channel:room,nick});
    const state=network(id).userStates?.[fold(nick)]||{},host=known.host||state.host||details.host,ident=known.ident||state.ident||details.ident;
    const {dialog,body}=floating('give-ban-dialog','Dar ban · '+nick,true),type=el('select'),mask=el('input'),kick=el('input'),reason=el('input'),feedback=el('p','note');
    body.append(el('p','',room));type.setAttribute('aria-label','Tipo de ban');mask.setAttribute('aria-label','Máscara de ban');reason.setAttribute('aria-label','Motivo de expulsión');kick.type='checkbox';
    const choices=[['nick','Nick',nick+'!*@*'],...(host?[['host','Host / vhost','*!*@'+host]]:[]),...(host&&ident?[['ident','Ident y host','*!'+ident+'@'+host]]:[]),['custom','Máscara personalizada','']];
    for(const [value,label]of choices){const option=el('option','',label);option.value=value;type.append(option);}type.onchange=()=>{mask.value=choices.find(row=>row[0]===type.value)[2];mask.readOnly=type.value!=='custom';};type.onchange();
    const label=el('label','','Expulsar también al usuario');label.prepend(kick);reason.placeholder='Motivo de expulsión';reason.disabled=true;kick.onchange=()=>reason.disabled=!kick.checked;
    body.append(type,mask,label,reason,feedback);const send=button('Aplicar ban',async()=>{send.disabled=true;try{await call('bans.add',{network:id,channel:room,nick,mask:mask.value.trim(),kick:kick.checked,reason:reason.value});dialog.close();notify('Petición de ban enviada a '+room+'.');}catch(e){feedback.textContent=e.message;}finally{send.disabled=false;}},body);
    dialog.addEventListener('close',()=>dialog.remove(),{once:true});dialog.showModal();
  }
  function showProfile() {
    if (!viewing) return;
    const { id, nick, details } = viewing;
    window.queueDreamsAvatar?.(id,nick);
    const fullOpen=userPanel.querySelector(".whois-full")?.open||false;
    userPanel.replaceChildren();
    if(!viewing.floating)button("← Usuarios", closeProfile, userPanel);
    userPanel.append(el("h3", "", nick));
    const photo = el("button", "profile-photo-button"),
      img = el("img", "profile-photo"),
      src = photoSource(id, nick);
    photo.type = "button";
    photo.setAttribute("aria-label", "Ampliar foto de " + nick);
    if (src) {
      img.src = src;
      img.alt = "Foto de " + nick;
      photo.append(img);
    } else {img.src="assets/user-silhouette.svg";img.alt="Sin foto";photo.append(img);photo.disabled=true;}
    photo.onclick = () => run(() => showPhoto(id, nick));
    userPanel.append(photo);
    if (viewing.floating && (details.error || !details.complete))
      userPanel.append(el("p", "muted", details.error || (details.whowas?"Consultando WHOWAS…":"Consultando WHOIS…")));
    if(viewing.floating&&details.whowas&&details.complete&&!details.error)userPanel.append(el('p','muted','Últimos datos conocidos · WHOWAS (usuario desconectado).'));
    if (viewing.floating && details.realName?.includes("\ufffd"))
      userPanel.append(
        el(
          "p",
          "note",
          "El servidor entregó caracteres incompletos en el nombre real. Vuelve a guardar la identidad y reconectar; el límite del servidor puede cortar emojis o formato.",
        ),
      );
    const list = el("dl", "user-details"),state=network(id).userStates?.[fold(nick)]||{},webData=details.profileMetadata||state.profileMetadata||{},publicData=state.metadata||{};
    if(state.account&&network(id).avatarErrors?.[fold(nick)])userPanel.append(el('p','note','No se pudo cargar la foto: '+network(id).avatarErrors[fold(nick)]));
    const photoFields={};for(const [key,label]of [['location','Ubicación'],['age','Edad']])if(webData[key]&&webData[key]!=='#')photoFields[label]=webData[key];for(const [key,label]of [['status','Estado']])if(publicData[key]||key==='status')photoFields[label]=publicData[key]||'No facilitado';
    Object.assign(photoFields,DreamsProfileFields.fields(webData,publicData,details.webProfile));
    for(const [label,text]of Object.entries(photoFields)){const dt=el('dt','',label),dd=el('dd');DreamsFormatting.render(dd,text);list.append(dt,dd);}
    for (const [key, label] of Object.entries({
      realName: "Nombre real",
      idle: "Inactividad (idle)",
      ...(details.connectedAt?{connectedAt:"Conectado desde",connectedFor:"Tiempo conectado"}:{}),
      ident: "Ident",
      host: "Host",
      server: "Servidor",
      channels: "Salas",
      account: "Cuenta",
      away: "Ausente",
    })) {
      const term = el("dt", "", label),
        value = el("dd");
      DreamsFormatting.render(
        value,
        details[key] ||
          (key === "idle"
            ? details.complete
              ? "No facilitado por el servidor"
              : "Consultando…"
            : "—"),
      );
      if (key === "channels" && details.channels) {
        value.replaceChildren();
        for (const channel of details.channels.split(/\s+/)) {
          const target = channel.replace(/^[~&@%+]+(?=[#&!+])/, "");
          if (/^[#&!+]/.test(target))
            button(
              channel,
              () =>
                api.send({
                  id,
                  target: active?.target || "*",
                  text: "/join " + target,
                }),
              value,
            );
        }
      }
      list.append(term, value);
    }
    const own = network(id).nick && fold(network(id).nick) === fold(nick),
      saved = profile(id)?.realName;
    if (
      viewing.floating &&
      own &&
      details.complete &&
      saved &&
      details.realName &&
      DreamsFormatting.plain(saved) !== DreamsFormatting.plain(details.realName)
    )
      userPanel.append(
        el(
          "p",
          "note",
          "El nombre recibido no coincide con el guardado. Si lo acabas de cambiar, vuelve a conectar; el servidor puede aplicar su propio límite.",
        ),
      );
    // Put actions before long WHOIS fields so they remain easy to reach.
    button(
      "Mencionar",
      () => {
        if(viewing?.floating)closeProfile();
        const input = $("message-input");
        input.value += (input.value ? " " : "") + nick + ": ";
        input.dispatchEvent(new Event("input"));
        input.focus();
      },
      userPanel,
    );
    const ignored = (config.settings.ignoredUsers?.[id] || []).some(
      (n) => fold(n) === fold(nick),
    );
    button(
      "Ignorar",
      async () => {
        const r = await api.send({
          id,
          target: active?.target || "*",
          text: (ignored ? "/unignore " : "/ignore ") + nick,
        });
        if (r?.error) throw new Error(r.error);
        config.settings = (await api.load()).settings;
        showProfile();
      },
      userPanel,
    );
    const muted = (config.settings.mutedUsers?.[id] || []).some(
      (n) => fold(n) === fold(nick),
    );
    button(
      "Silenciar",
      async () => {
        config.settings.mutedUsers ||= {};
        const nicks = new Set(config.settings.mutedUsers[id] || []);
        for (const n of nicks) if (fold(n) === fold(nick)) nicks.delete(n);
        if (!muted) nicks.add(nick);
        config.settings.mutedUsers[id] = [...nicks];
        await persist();
        showProfile();
      },
      userPanel,
    );
    button("Abrir PV", () => choose(id, nick), userPanel);
    button(
      "Contactos",
      async () => {
        await window.followDreamsUser?.(id, nick);
        showProfile();
      },
      userPanel,
    );
    button("WHOIS", () => window.openDreamsWhois(id, nick), userPanel);
    const actions = el("div", "profile-action-buttons");
    const profileButtons=[...userPanel.children].filter(n=>n.tagName==='BUTTON'&&(viewing.floating||n!==userPanel.firstElementChild)&&!n.classList.contains('profile-photo-button'));
    for(const index of [3,4,0,1,5,2])if(profileButtons[index]&&!(viewing.floating&&index===5))actions.append(profileButtons[index]);
    if(viewing.floating)profileButtons[5]?.remove();
    profileButtons[1]?.setAttribute('aria-pressed',String(ignored));profileButtons[2]?.setAttribute('aria-pressed',String(muted));profileButtons[4]?.setAttribute('aria-pressed',String(NotifyPolicy.entries(config).some(r=>r.list===id&&fold(r.nick)===fold(nick))));
    userPanel.append(actions);
    const invite=button('Invitar',()=>openInvite(id,nick),actions);invite.classList.add('profile-invite');invite.disabled=own||network(id).state!=='connected'||![...network(id).conversations.values()].some(c=>c.kind==='channel'&&c.joined);
    if (viewing.floating) {
      userPanel.append(list);
      if(details.lines?.length){const full=el('details','whois-full'),head=el('summary','','WHOIS completo'),text=el('pre');head.title='Todos los datos enviados por el servidor';text.textContent=details.lines.join('\n');full.open=fullOpen;full.append(head,text);userPanel.append(full);}
    } else if(details.idle){userPanel.append(el('p','muted','Inactividad: '+details.idle),el('small','muted','Dato de la última consulta WHOIS'+(details.sampledAt?' · '+new Date(details.sampledAt).toLocaleTimeString():'')));}
    const ownRoom=own&&active?.id===id&&selected()?.kind==='channel'?selected().name:null;
    if(ownRoom&&window.canDreamsManageRoom?.(id,ownRoom)){
      const key=id+'\0'+fold(ownRoom),view=viewing;
      if(view.operatorKey!==key){view.operatorKey=key;view.operatorState=null;call('room.settings.get',{network:id,channel:ownRoom}).then(state=>{if(viewing===view&&view.operatorKey===key){view.operatorState=state;showProfile();}}).catch(e=>notify(e.message,true));}
      const controls=el('div','profile-operator-actions'),state=view.operatorState;
      for(const [label,enabled]of [['Subir @',true],['Bajar @',false]]){const b=button(label,async()=>{await call('room.settings.operator',{network:id,channel:ownRoom,enabled});notify(enabled?'Petición de +o enviada al servicio.':'Petición para bajar +o enviada.');},controls);b.disabled=!state||!(state.canManage??state.canEdit)||(enabled?state.ownModes?.includes('o'):!state.ownModes?.includes('o'));}
      userPanel.append(controls);
    }
    const room=DreamsProfileModeration.roomFor(network(id),nick,selected()?.kind==='channel'&&active?.id===id?selected().name:'');
    if(room&&!viewing.floating){const ban=button('Ver / quitar bans',()=>window.openDreamsBans?.(id,room,nick,details),userPanel);ban.classList.add('profile-moderation');}
    if(room&&!viewing.floating&&!own){const n=network(id),member=network(id).conversations.get(fold(room))?.users?.find(u=>fold(bareNick(u,n))===fold(n.nick))||'',prefixes=n.prefixes||'~&@%+',modes=n.prefixModes||'qaohv';let op=false;for(const p of member){const at=prefixes.indexOf(p);if(at<0)break;if('qao'.includes(modes[at]))op=true;}if(op){const give=button('Dar ban',()=>openGiveBan(id,room,nick,details),userPanel);give.classList.add('profile-moderation');}}
    if(viewing.floating){
      const summary=el('div','whois-summary'),portrait=el('div','whois-portrait'),information=el('div','whois-information');
      portrait.append(userPanel.querySelector('h3'),photo);
      for(const note of [...userPanel.children].filter(node=>node.tagName==='P'))information.append(note);
      information.append(list);summary.append(portrait,information);userPanel.prepend(summary);
      const full=userPanel.querySelector('.whois-full');if(full)summary.after(full);
      if(full)full.after(actions);else summary.after(actions);
    }


  }
  window.refreshDreamsUserPhoto = () => {
    if (!viewing) return;
    const src = photoSource(viewing.id, viewing.nick),
      b = userPanel.querySelector(".profile-photo-button");
    if(b)b.disabled=!src;
    if (src && b) {
      let img = b.querySelector("img");
      if (!img) {
        img = el("img", "profile-photo");
        img.alt = "Foto de " + viewing.nick;
        b.replaceChildren(img);
      }
      img.alt="Foto de "+viewing.nick;
      if (img.getAttribute("src") !== src) img.src = src;
    } else if (b) {
      const img=b.querySelector("img");
      if(img){img.src="assets/user-silhouette.svg";img.alt="Sin foto";}
    }
  };
  window.openDreamsUser = (id, nick, options = {}) => {
    if (!options.floating && whoisWindow.dialog.open)
      whoisWindow.dialog.close();
    (options.floating ? whoisWindow.body : $("users-panel")).append(userPanel);
    if(!options.floating&&selected()){if(selected().kind!=='channel')selected().profileVisible=true;selected().showUsers=true;applyConversationUsers();}
    viewing = { id, nick, details: {}, floating: !!options.floating };
    userPanel.hidden = false;
    $("user-list").hidden = true;
    document.querySelector(".user-search").hidden = true;
    document.querySelector(".users-hint").hidden = true;
    showProfile();
    if(!options.floating&&api.advanced)call('user.cached',{network:id,nick}).then(timing=>{if(viewing?.id===id&&fold(viewing.nick)===fold(nick)){Object.assign(viewing.details,timing);showProfile();}}).catch(()=>{});
    if (options.floating && options.request !== false)
      call("user.whois", { network: id, nick }).catch((e) => {
        if (viewing?.id === id && viewing.nick === nick) {
          viewing.details.error = e.message;
          showProfile();
        }
      });
  };
  window.openDreamsWhois = (id, nick, options = {}) => {
    whoisWindow.dialog.querySelector("h2").textContent = "WHOIS · " + nick;
    window.openDreamsUser(id, nick, { ...options, floating: true });
    if (!whoisWindow.dialog.open) whoisWindow.dialog.showModal();
  };
  whoisWindow.dialog.addEventListener("close", () => {
    if (viewing?.floating) closeProfile();
  });
  const originalChoose = choose;
  choose = function (...args) {
    closeProfile();
    const result = originalChoose(...args);
    return result;
  };
  // Keep IRC controls out of the editable surface; serialize only supported styles.
  const realEditor = $("profile-realName");
  let realRange;
  function colorHex(value) {
    if (!value || value === "transparent") return;
    const m = /^rgba?\((\d+),\s*(\d+),\s*(\d+)/.exec(value);
    if (m)
      return m
        .slice(1)
        .map((n) => Number(n).toString(16).padStart(2, "0"))
        .join("");
    if (/^#[a-f\d]{6}$/i.test(value)) return value.slice(1);
    if (/^#[a-f\d]{3}$/i.test(value))
      return value
        .slice(1)
        .split("")
        .map((c) => c + c)
        .join("");
  }
  function serializeReal(node, state = {}) {
    if (node.nodeType === Node.TEXT_NODE) {
      const nearest=hex=>{if(!hex)return -1;const rgb=[0,2,4].map(i=>parseInt(hex.slice(i,i+2),16));return DreamsFormatting.colors.slice(0,16).map((c,i)=>({i,d:[1,3,5].reduce((sum,k,j)=>sum+(parseInt(c.slice(k,k+2),16)-rgb[j])**2,0)})).sort((a,b)=>a.d-b.d)[0].i;};
      const fg=nearest(state.color),bg=nearest(state.background),color=fg>=0||bg>=0?'\x03'+String(fg>=0?fg:1).padStart(2,'0')+(bg>=0?','+String(bg).padStart(2,'0'):''):'';
      const prefix =
        (state.bold ? "\x02" : "") +
        (state.italic ? "\x1d" : "") +
        (state.underline ? "\x1f" : "") +
        color;
      return prefix + node.textContent + (prefix ? "\x0f" : "");
    }
    if (node.nodeType !== Node.ELEMENT_NODE) return "";
    if (node.tagName === "BR") return " ";
    const style = { ...state },
      css = node.style;
    if (
      ["B", "STRONG"].includes(node.tagName) ||
      ["bold", "bolder"].includes(css.fontWeight) ||
      Number(css.fontWeight) >= 600
    )
      style.bold = true;
    if (css.fontWeight === "normal" || css.fontWeight === "400")
      style.bold = false;
    if (["I", "EM"].includes(node.tagName) || css.fontStyle === "italic")
      style.italic = true;
    if (css.fontStyle === "normal") style.italic = false;
    if (node.tagName === "U" || css.textDecoration.includes("underline"))
      style.underline = true;
    const color = colorHex(css.color || node.getAttribute("color")),
      background = colorHex(css.backgroundColor);
    if (color) style.color = color;
    if (background) style.background = background;
    return (
      [...node.childNodes]
        .map((child) => serializeReal(child, style))
        .join("") +
      (["DIV", "P"].includes(node.tagName) && node !== realEditor ? " " : "")
    );
  }
  Object.defineProperty(realEditor, "value", {
    get() {
      return [...realEditor.childNodes]
        .map((n) => serializeReal(n))
        .join("")
        .trim();
    },
    set(value) {
      DreamsFormatting.render(realEditor, value);
      realRange = null;
    },
  });
  document.addEventListener("selectionchange", () => {
    const selection = getSelection();
    if (
      selection.rangeCount &&
      realEditor.contains(selection.anchorNode) &&
      realEditor.contains(selection.focusNode)
    )
      realRange = selection.getRangeAt(0).cloneRange();
  });
  function realPreview() {
    DreamsFormatting.render($("realname-preview"), realEditor.value);
  }
  function formatReal(command, value) {
    realEditor.focus();
    const selection = getSelection();
    if (realRange && realEditor.contains(realRange.commonAncestorContainer)) {
      selection.removeAllRanges();
      selection.addRange(realRange);
    } else {
      const range = document.createRange();
      range.selectNodeContents(realEditor);
      selection.removeAllRanges();
      selection.addRange(range);
    }
    document.execCommand("styleWithCSS", false, true);
    document.execCommand(command, false, value);
    realPreview();
  }
  for (const [label, command] of [
    ["Negrita", "bold"],
    ["Cursiva", "italic"],
    ["Subrayado", "underline"],
  ]) {
    const b = button(label, () => formatReal(command), $("realname-tools"));
    b.onmousedown = (e) => e.preventDefault();
  }
  for (const [command, label] of [
    ["foreColor", "Color del nombre real"],
    ["hiliteColor", "Fondo del nombre real"],
  ]) {
    const picker = el("select");
    picker.setAttribute("aria-label", label);
    const empty = el("option", "", label);
    empty.value = "";
    picker.append(empty);
    DreamsFormatting.colors.slice(0,16).forEach((color, index) => {
      const option = el("option", "", String(index).padStart(2, "0"));
      option.value = color;
      option.style.color = color;
      picker.append(option);
    });
    picker.onchange = () => {
      if (picker.value) formatReal(command, picker.value);
      picker.value = "";
    };
    $("realname-tools").append(picker);
  }
  realEditor.addEventListener("paste", (event) => {
    event.preventDefault();
    document.execCommand(
      "insertText",
      false,
      event.clipboardData.getData("text/plain").replace(/[\r\n]+/g, " "),
    );
  });
  realEditor.addEventListener("drop", (event) => event.preventDefault());
  realEditor.addEventListener("input", realPreview);
  const baseOpenNetwork = openNetwork;
  openNetwork = function (...args) {
    baseOpenNetwork(...args);
    realPreview();
    if (
      api.advanced &&
      config.settings.mediaEnabled !== false &&
      config.settings.showAvatars !== false
    )
      run(refreshIdentityPhoto);
  };
  let identityRequest = 0;
  async function refreshIdentityPhoto() {
    const request = ++identityRequest,
      nick = $("profile-nick").value.trim();
    if (!nick) return;
    try {
      const r = await call("photo.load", {
        network: $("profile-id").value,
        nick,
        url: $("profile-photoUrl").value || DEFAULT_PHOTOS,
      });
      if (request === identityRequest && $("network-dialog").open) {
        editingPhoto = "";
        $("profile-photo-preview").src = r.image;
        $("profile-photo-preview").hidden = false;
        if ($("network-error").textContent.startsWith("Foto:"))
          $("network-error").textContent = "";
      }
    } catch (e) {
      if (request === identityRequest)
        $("network-error").textContent = "Foto: " + e.message;
    }
  }
  for (const id of ["profile-photo-choose", "profile-photo-remove"]) {
    const original = $(id).onclick;
    $(id).onclick = (...args) => {
      identityRequest++;
      return original(...args);
    };
  }
  $("identity-photo-refresh").onclick = () => run(refreshIdentityPhoto);
  $("profile-photoUrl").addEventListener("change", () =>
    run(refreshIdentityPhoto),
  );
  $("profile-nick").addEventListener("change", () => run(refreshIdentityPhoto));
  $("network-dialog").addEventListener("close", () => identityRequest++);
  $("identity-photo-enlarge").onclick = () =>
    run(() =>
      showPhoto(
        $("profile-id").value,
        $("profile-nick").value,
        $("profile-photoUrl").value || DEFAULT_PHOTOS,
      ),
    );
  $("profile-photo-preview").onclick = $("identity-photo-enlarge").onclick;
  // Emoji insertion uses the current cursor and preserves the message draft.
  const emoji = floating("emoji-dialog", "Emojis", true),
    search = field(emoji.body, "Buscar emojis", "search", ""),
    grid = el("div", "emoji-grid");
  emoji.body.append(grid);
  const groups = [
    [
      "Caras",
      "😀 😃 😄 😁 😆 😅 😂 🤣 😊 🙂 🙃 😉 😍 🥰 😘 😎 🤔 🙄 😢 😭 😡 🥳 😴 🤗 🤩 🫶",
    ],
    ["Animales", "🦆 🐥 🐣 🐤 🐔 🐧 🐦 🐶 🐱 🐈 🐕 🐼 🐻 🦊 🦋 🐝 🦄 🐸"],
    [
      "Corazones y gestos",
      "❤️ 🧡 💛 💚 💙 💜 🖤 🤍 💕 💖 💔 💋 👍 👎 👏 🙌 👋 🤝 💪 🙏",
    ],
    [
      "Naturaleza y objetos",
      "🌸 🌹 🌻 🌷 🌈 ☀️ 🌙 ⭐ ✨ 🔥 🎉 🎶 🎵 ☕ 🧉 🍕 🍰 🎂 🎁 🏠 🚗 💻 📷 ✅ ❌",
    ],
  ];
  function emojis() {
    grid.replaceChildren();
    for (const [name, items] of groups) {
      const filtered = items
        .split(" ")
        .filter(
          (e) =>
            !search.value ||
            fold(name).includes(fold(search.value)) ||
            e.includes(search.value),
        );
      if (!filtered.length) continue;
      grid.append(el("h3", "", name));
      for (const e of filtered) {
        const b = button(
          e,
          () => {
            const input = $("message-input");
            input.setRangeText(
              e,
              input.selectionStart,
              input.selectionEnd,
              "end",
            );
            input.dispatchEvent(new Event("input"));
            emoji.dialog.close();
            input.focus();
          },
          grid,
        );
        b.setAttribute("aria-label", "Insertar " + e);
      }
    }
  }
  search.oninput = emojis;
  emojis();
  const emojiButton = button(
    "☺",
    () => emoji.dialog.showModal(),
    document.querySelector("#composer .format-bar"),
  );
  emojiButton.id = "emoji-button";
  emojiButton.setAttribute("aria-label", "Abrir emojis");
  // Room appearance: use the same live preview in both themes.
  const appearance = floating("room-appearance-dialog", "Apariencia de sala"),
    appearanceForm = el("form");
  appearance.body.append(appearanceForm);
  const preview = el("div", "room-live-preview");
  appearance.body.prepend(preview);
  let appearanceFields = {};
  function fillAppearance() {
    appearanceForm.replaceChildren();
    const grid = el("div", "appearance-grid"),
      nickSettings = el("div", "appearance-nicks"),
      actions = el("div", "appearance-actions");
    appearanceForm.append(grid, nickSettings, actions);
    const a = config.settings.roomAppearance || {};
    appearanceFields = {};
    for (const [key, label, fallback] of [
      ["windowBackground","Fondo de la ventana",getComputedStyle(document.documentElement).getPropertyValue("--surface").trim()],
      [
        "background",
        "Fondo de sala",
        getComputedStyle(document.documentElement)
          .getPropertyValue("--bg")
          .trim(),
      ],
      [
        "inputBackground",
        "Fondo del cuadro de texto",
        getComputedStyle(document.documentElement)
          .getPropertyValue("--surface")
          .trim(),
      ],
      [
        "text",
        "Color del texto en sala",
        getComputedStyle(document.documentElement)
          .getPropertyValue("--text")
          .trim(),
      ],
      ["inputText","Color del texto en el cuadro de escritura",getComputedStyle(document.documentElement).getPropertyValue("--text").trim()],
      ["topicBackground","Fondo del topic",getComputedStyle(document.documentElement).getPropertyValue("--surface").trim()],
    ])
      appearanceFields[key] = field(grid, label, "color", a[key] || fallback);
    const initialWindowBackground=appearanceFields.windowBackground.value;
    const font = field(grid, "Fuente", "select");
    for (const name of ["Segoe UI", "Consolas", "Arial", "Cascadia Mono"])
      font.append(el("option", "", name));
    font.value = config.settings.fontFamily;
    appearanceFields.font = font;
    const size = field(
      grid,
      "Tamaño de letra",
      "number",
      config.settings.fontSize,
    );
    size.min = 11;
    size.max = 24;
    appearanceFields.size = size;
    const style = field(grid, "Estilo", "select");
    for (const [v, t] of [
      ["normal", "Normal"],
      ["bold", "Negrita"],
      ["italic", "Cursiva"],
      ["bold italic", "Negrita y cursiva"],
    ]) {
      const option = el("option", "", t);
      option.value = v;
      style.append(option);
    }
    style.value = a.style || "normal";
    appearanceFields.style = style;
    appearanceFields.nicks = field(
      nickSettings,
      "Nicks coloreados",
      "checkbox",
      config.settings.coloredNicks !== false,
    );
    const nickBold=field(nickSettings,"Nicks en negrita","checkbox",config.settings.nickBold!==false),nickPalette=field(nickSettings,"Estilo de colores de nicks","select");for(const [v,t]of [["strong","Fuertes"],["pastel","Pastel"]]){const o=el("option","",t);o.value=v;nickPalette.append(o);}nickPalette.value=config.settings.nickPalette||"strong";
    const ownColor = field(
      nickSettings,
      "Color del propio nick",
      "color",
      config.settings.ownNickColor || "#c0adf1",
    );
    function update() {
      preview.style.backgroundColor = appearanceFields.background.value;
      preview.replaceChildren(
        el(
          "strong",
          "",
          "[12:34] {" + (active ? network(active.id).nick : "TuNick") + "}",
        ),
      );
      const frame=el('div','preview-window-header','Ventana de sala');frame.style.background=appearanceFields.windowBackground.value;frame.style.color=DreamsFormatting.readableColor(getComputedStyle(document.documentElement).getPropertyValue('--text').trim(),appearanceFields.windowBackground.value);preview.prepend(frame);const topicSample=el('div','preview-topic','Topic de la sala');topicSample.style.background=appearanceFields.topicBackground.value;topicSample.style.color=DreamsFormatting.readableColor(getComputedStyle(document.documentElement).getPropertyValue('--text').trim(),appearanceFields.topicBackground.value);frame.after(topicSample);
      const text = el("p");
      DreamsFormatting.render(
        text,
        "\x0313Bienvenidos\x0f 🦆 Texto de ejemplo",
      );
      const other=el("span","preview-other-nick","{Nora} ");other.style.fontWeight=nickBold.checked?"700":"400";other.style.color=appearanceFields.nicks.checked?(nickPalette.value==="pastel"?"#b6a0d8":"#a94bd6"):"inherit";text.prepend(other);preview.append(text);
      const input = el("div", "preview-input", "Escribir mensaje…");
      input.style.backgroundColor = appearanceFields.inputBackground.value;input.style.color=appearanceFields.inputText.value;
      preview.append(input);
      preview.style.backgroundColor = appearanceFields.background.value;
      preview.style.color = appearanceFields.text.value;
      preview.style.fontFamily = font.value + ", sans-serif";
      preview.style.fontSize = size.value + "px";
      preview.style.fontWeight = style.value.includes("bold") ? "700" : "400";
      preview.style.fontStyle = style.value.includes("italic")
        ? "italic"
        : "normal";
      preview.querySelector("strong").style.fontWeight=nickBold.checked?"700":"400";preview.querySelector("strong").style.color = appearanceFields.nicks
        .checked
        ? ownColor.value
        : "inherit";
    }
    appearanceForm.oninput = update;
    update();
    button(
      "Guardar apariencia",
      async () => {
        config.settings.fontFamily = font.value;
        config.settings.fontSize = Math.max(
          11,
          Math.min(24, Number(size.value) || 14),
        );
        config.settings.nickBold=nickBold.checked;config.settings.nickPalette=nickPalette.value;
        config.settings.coloredNicks = appearanceFields.nicks.checked;
        config.settings.ownNickColor = ownColor.value;
        config.settings.roomAppearance = {
          background: appearanceFields.background.value,topicBackground:appearanceFields.topicBackground.value,windowBackground:appearanceFields.windowBackground.value,
          inputBackground: appearanceFields.inputBackground.value,inputText:appearanceFields.inputText.value,
          text: appearanceFields.text.value,
          style: style.value,
        };
        if(!a.windowBackground&&appearanceFields.windowBackground.value===initialWindowBackground)delete config.settings.roomAppearance.windowBackground;
        await persist();
        applySettings();
        render();
        appearance.dialog.close();
      },
      actions,
    );
    button(
      "Restaurar apariencia del tema",
      async () => {
        config.settings.roomAppearance = {};
        config.settings.coloredNicks = true;
        config.settings.fontFamily = "Segoe UI";
        config.settings.fontSize = 14;
        await persist();
        applySettings();
        render();
        fillAppearance();
      },
      actions,
    );
  }
  const baseApply = applySettings;
  applySettings = function () {
    baseApply();
    const a = config.settings.roomAppearance || {},
      messages = $("messages");
    document.documentElement.style.setProperty('--topic-background',a.topicBackground||'var(--surface)');document.documentElement.style.setProperty('--topic-text',a.topicBackground?DreamsFormatting.readableColor(getComputedStyle(document.documentElement).getPropertyValue("--text").trim(),a.topicBackground):'var(--text)');
    document.body.classList.toggle(
      "plain-nicks",
      config.settings.coloredNicks === false,
    );
    for (const [k, v] of Object.entries({
      backgroundColor: a.background || "",
      color: a.text || "",
      fontWeight: a.style?.includes("bold") ? "700" : "",
      fontStyle: a.style?.includes("italic") ? "italic" : "",
    }))
      messages.style[k] = v;
    const background =
      a.background || getComputedStyle(messages).backgroundColor;
    messages.style.color = DreamsFormatting.readableColor(
      a.text ||
        getComputedStyle(document.documentElement)
          .getPropertyValue("--text")
          .trim(),
      background,
    );
    messages.style.setProperty(
      "--room-muted",
      DreamsFormatting.readableColor(
        getComputedStyle(document.documentElement)
          .getPropertyValue("--muted")
          .trim(),
        background,
      ),
    );
    messages.style.setProperty(
      "--room-own",
      DreamsFormatting.readableColor(
        config.settings.ownNickColor || "#c0adf1",
        background,
      ),
    );
    const composer = $("message-input");
    composer.style.backgroundColor = a.inputBackground || "";
    composer.style.color = DreamsFormatting.readableColor(
      getComputedStyle(document.documentElement)
        .getPropertyValue("--text")
        .trim(),
      getComputedStyle(composer).backgroundColor,
    );
    applyComposerStyle();
    for (const [key, color] of Object.entries({
      join: "#6dc7a1",
      part: "#d8b541",
      quit: "#e07878",
    }))
      messages.style.setProperty(
        "--room-" + key,
        DreamsFormatting.readableColor(color, background, 3),
      );
  };
  const appearanceButton = button(
    "◐",
    () => {
      fillAppearance();
      appearance.dialog.showModal();
    },
    document.querySelector(".chat-tools"),
  );
  appearanceButton.id = "room-appearance-button";
  appearanceButton.setAttribute("aria-label", "Apariencia de sala");
  // LIST results are bounded and rendered as text, with a substring search.
  const rooms = el("section", "room-browser");
  const sorting = field(rooms, "Orden de salas", "select");
  for (const [value, text] of [
    ["members", "Más miembros"],
    ["name", "Alfabético"],
  ]) {
    const o = el("option", "", text);
    o.value = value;
    sorting.append(o);
  }
  const roomStatus = el("p", "muted"),
    roomList = el("div", "room-results");
  rooms.append(roomStatus, roomList);
  document.querySelector("#join-dialog .form-content").append(rooms);
  let roomNetwork = null,
    roomRows = new Map(),
    roomComplete = false,
    roomFrame = false;
  function renderRooms() {
    roomFrame = false;
    const query = fold($("join-channel").value.replace(/^#/, ""));
    const rows = [...roomRows.values()].filter((r) =>
      fold(r.name.replace(/^#/, "")).includes(query),
    );
    rows.sort(
      sorting.value === "name"
        ? (a, b) => a.name.localeCompare(b.name)
        : (a, b) => b.members - a.members || a.name.localeCompare(b.name),
    );
    roomList.replaceChildren();
    roomStatus.textContent =
      (roomComplete ? "Salas disponibles" : "Cargando salas…") +
      " · " +
      rows.length +
      (rows.length > 300 ? " · se muestran las primeras 300" : "");
    for (const r of rows.slice(0, 300)) {
      const row = el("div", "room-result"),
        b = button(
          r.name + " · " + r.members,
          async () => {
            const result = await api.send({
              id: roomNetwork,
              target: "*",
              text: "/join " + r.name,
            });
            if (result?.error) throw new Error(result.error);
            $("join-dialog").close();
          },
          row,
        );
      b.title = "Unirse a " + r.name;
      const favorite=(config.settings.favoriteRooms||[]).some(f=>f.network===roomNetwork&&fold(f.name)===fold(r.name));
      const favoriteStar=button(favorite?'★':'☆',async()=>{
        const before=config.settings.favoriteRooms||[];
        config.settings.favoriteRooms=favorite?before.filter(f=>!(f.network===roomNetwork&&fold(f.name)===fold(r.name))):[...before,{network:roomNetwork,name:r.name}];
        try{await persist();}catch(e){config.settings.favoriteRooms=before;throw e;}
        renderRooms();renderSidebar();renderHeader();
      },row);
      favoriteStar.classList.add('room-list-favorite');favoriteStar.setAttribute('aria-label',favorite?'Quitar de favoritos':'Agregar a favoritos');favoriteStar.setAttribute('aria-pressed',String(favorite));

      const topic = el("div", "room-result-topic");
      DreamsFormatting.render(topic, r.topic);
      row.append(topic);
      roomList.append(row);
    }
  }
  sorting.onchange = renderRooms;
  $("join-channel").addEventListener("input", renderRooms);
  const baseOpenJoin = openJoin;
  openJoin = function () {
    baseOpenJoin();
    if (!$("join-dialog").open) return;
    roomNetwork = active.id;
    roomRows = new Map();
    roomComplete = false;
    renderRooms();
    if (api.advanced)
      call("rooms.list", { network: roomNetwork }).catch((e) => {
        roomStatus.textContent = e.message;
      });
  };
  button(
    "Actualizar lista",
    () => call("rooms.list", { network: roomNetwork }),
    rooms,
  );
  $("join-channel").placeholder = "Buscar sala o escribir su nombre";
  $("join-button").textContent = "＋ Unirse a sala";
  const certificate = floating(
    "certificate-dialog",
    "Certificado TLS de la red",
  );
  function showCertificate(event) {
    certificate.body.replaceChildren();
    for (const [label, value] of [
      ["Servidor", event.host + ":" + event.port],
      ["Motivo", event.reason],
      ["Titular", JSON.stringify(event.subject || {})],
      ["Emisor", JSON.stringify(event.issuer || {})],
      ["Válido desde", event.validFrom],
      ["Válido hasta", event.validTo],
      ["Huella SHA-256", event.fingerprint],
    ])
      certificate.body.append(
        el("p", "certificate-detail", label + ": " + (value || "—")),
      );
    button(
      "Aceptar y guardar para esta red",
      async () => {
        await call("tls.accept", {
          network: event.id,
          fingerprint: event.fingerprint,
        });
        certificate.dialog.close();
      },
      certificate.body,
    );
    button("Cancelar", () => certificate.dialog.close(), certificate.body);
    if (!certificate.dialog.open) certificate.dialog.showModal();
  }
  if (api.advanced)
    api.onEvent((event) => {
      if(event.type==='user-state'&&viewing&&viewing.id===event.id&&fold(viewing.nick)===fold(event.nick))showProfile();
      if(event.type==='users'&&viewing&&viewing.id===event.id){const n=network(event.id),own=(selected()?.users||[]).find(user=>fold(bareNick(user,n))===fold(n.nick))||'',key=statusPrefix(own,n);if(viewing.operatorKey!==key){viewing.operatorKey=key;showProfile();}}
      if(event.type==="status"&&event.state==="disconnected"&&viewing?.id===event.id)closeProfile();
      if (event.type === "certificate" && !event.trusted)
        showCertificate(event);
      if (
        event.type === "user-profile" &&
        viewing?.id === event.id &&
        fold(viewing.nick) === fold(event.nick)
      ) {
        const d = viewing.details,
          p = event.params;
        d.lines||=[];if(d.lines.length<200)d.lines.push(event.code+' · '+(event.raw||[event.nick,...p].join(' ')));
        switch (event.code) {
          case "314":
            d.whowas=true;d.error=null;
          case "311":
            Object.assign(d, {
              ident: p[0],
              host: p[1],
              realName: event.realName ?? p[3],
              profileMetadata:event.profileMetadata,
            });
            break;
          case "312":
            d.server = p[0];
            break;
          case "317": {
            delete d.idle;delete d.connectedAt;delete d.connectedFor;
            Object.assign(d,DreamsWhoisTime.parse317(p));
            break;
          }
          case "319":
            d.channels = [d.channels, p[0]].filter(Boolean).join(" ");
            break;
          case "330":
            d.account = p[0];
            break;
          case "301":
            d.away = p[0];
            break;
          case "402":
            d.error = "El usuario o su servidor no está disponible.";
            d.complete = true;
            break;
          case "401":
            d.whowas=!!event.whowas;d.error=event.whowas?'El usuario no está conectado. Consultando WHOWAS…':'El usuario no está conectado.';
            d.complete = !event.whowas;
            break;
          case "369":
            d.complete=true;d.error=null;break;
          case "406":
            d.complete=true;d.error='No hay datos anteriores para este nick (WHOWAS).';break;
          case "318":
            if(!d.whowas)d.complete = true;
            break;
        }
        showProfile();
      }
      if (event.type === "room-list" && event.id === roomNetwork) {
        if (event.reset) roomRows.clear();
        if (event.name && roomRows.size < 20000)
          roomRows.set(fold(event.name), event);
        if (event.complete) roomComplete = true;
        if (!roomFrame) {
          roomFrame = true;
          requestAnimationFrame(renderRooms);
        }
      }
      if (
        event.type === "nick" &&
        viewing?.id === event.id &&
        fold(viewing.nick) === fold(event.old)
      ) {
        viewing.nick = event.nick;
        showProfile();
      }
    });
  if (api.advanced)
    api
      .load()
      .then(async (c) => {
        if (!c.settings.photoDefaultsVersion) {
          config.settings.photoDefaultsVersion = 1;
          config.settings.autoAvatars = true;
          config.settings.mediaEnabled = true;
          config.settings.showAvatars = true;
          config.settings.avatarUrlTemplate = DEFAULT_PHOTOS;
          await persist();
          render();
        }
      })
      .catch((e) => notify(e.message, true));
  applySettings();
})();
