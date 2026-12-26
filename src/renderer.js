'use strict';
const $ = id => document.getElementById(id);
const api = {...window.dreams};
if(api.onEvents){const listeners=new Set();api.onEvent=callback=>{listeners.add(callback);return()=>listeners.delete(callback);};api.onEvents(events=>{for(const event of events)for(const callback of listeners)try{callback(event);}catch(error){console.error('Evento de interfaz',error);}});}
let appVersion = '0.4.0';
let config = { settings: {}, profiles: [] }, active = null, selectedNetworkId = null, toastTimer, saveQueue = Promise.resolve();
let workspace = new DreamsWorkspace.Workspace();
let networks = workspace.networks;
const selectedMessages = new Set();
let framePending = false, lastMessageView = '', draggedItem = null, settingsSection = 'appearance', pendingAction = null;
const contextMenu = new DreamsDesktop.ContextMenu($('context-menu'), error => notify(error.message, true));
const passwords = new Map();
function fold(s) { return String(s).toLowerCase().replace(/[\[\]\\^]/g, c => ({ '[': '{', ']': '}', '\\': '|', '^': '~' })[c]); }
function el(tag, className, text) {
  const n = document.createElement(tag);
  if (className) n.className = className;
  if (text !== undefined) n.textContent = text;
  if (tag === 'button' && /^(Guardar(?:\s|$)|Aceptar$)/.test(text || '')) n.classList.add('commit-action');
  if (tag === 'button' && ['Cerrar', 'Cancelar'].includes(text)) n.setAttribute('aria-label', text);
  return n;
}
function network(id) { return workspace.network(id); }
function conversation(id, name = '*') { return workspace.conversation(id,name); }
function selected() { return active ? conversation(active.id, active.target) : null; }
function profile(id) { return config.profiles.find(p => p.id === id); }
function notify(text, error = false) {
  $('toast').textContent = text; $('toast').classList.toggle('error', error); $('toast').hidden = false;
  clearTimeout(toastTimer); toastTimer = setTimeout(() => { $('toast').hidden = true; }, error ? 9000 : 4000);
}
function persist() {
  workspace.profiles = config.profiles; workspace.active = active;
  const snapshot = structuredClone({ ...config, workspace:workspace.serialize() });
  saveQueue = saveQueue.catch(() => {}).then(async () => {
    const result = await api.save(snapshot);
    if (result?.error) { $('settings-feedback').textContent = 'No se pudo guardar. Vuelve a intentarlo.'; notify(result.error, true); throw new Error(result.error); }
    $('settings-feedback').textContent = 'Cambios guardados.';
  });
  return saveQueue;
}
function applySettings() {
  window.dreamsSettingsRevision=(window.dreamsSettingsRevision||0)+1;
  lastMessageView='';
  const s = config.settings, sizes = DreamsWorkspace.panelSizes(innerWidth,{...s,showUsers:conversationShowsUsers()});
  const root = document.documentElement.style;
  root.setProperty('--sidebar-width', sizes.left + 'px'); root.setProperty('--users-width', sizes.right + 'px');
  root.setProperty('--font-size', s.fontSize + 'px'); root.setProperty('--chat-font', s.fontFamily);
  root.setProperty('--chat-line-height',Number.isFinite(s.lineHeightPt)?s.lineHeightPt+'pt':s.lineHeight); root.setProperty('--message-spacing',Number.isFinite(s.messageSpacingPt)?s.messageSpacingPt+'pt':s.messageSpacing+'px');document.body.toggleAttribute('data-spacing-points',Number.isFinite(s.messageSpacingPt)); root.setProperty('--own-nick-color',s.ownNickColor);
  $('sidebar-resizer').setAttribute('aria-valuenow',String(sizes.left)); $('users-resizer').setAttribute('aria-valuenow',String(sizes.right));
  document.body.classList.toggle('compact',s.compact);
  $('private-panel').hidden = !s.showPrivates; $('sidebar-resizer').hidden = !s.showPrivates;
  $('users-panel').hidden = !s.showUsers; $('users-resizer').hidden = !s.showUsers;
  for (const [id, key, noun] of [['users-toggle','showUsers','usuarios'],['privates-toggle','showPrivates','panel izquierdo']]) {
    $(id).setAttribute('aria-pressed',String(s[key])); $(id).setAttribute('aria-label',(s[key] ? 'Ocultar ' : 'Mostrar ') + noun);
  }
  $('private-sort').value = s.privateSort;
  for (const [id,key] of [['font','fontSize'],['sidebar','sidebarWidth'],['usersWidth','usersWidth'],['fontFamily','fontFamily'],['ownNickColor','ownNickColor']]) $('setting-' + id).value = String(s[key]);
  for (const key of ['compact','timestamps','showPrivates','showUsers','usersCollapsed','showTopic','showEvents','eventShowHost','autoScroll']) $('setting-' + key).checked = s[key];
  applyConversationUsers();
}
function captureConversation() {
  const c = selected(); if (!c) return;
  c.draft = $('message-input').value;
  if (!$('message-search').value) c.scrollTop = $('messages').scrollTop;
}
function choose(id,target,focus = true) {
  captureConversation(); if (active) network(active.id).lastTarget = active.target;
  selectedNetworkId=id; active = { id,target }; workspace.choose(id,target); selectedMessages.clear(); $('selection-count').textContent = '';
  $('message-input').value = conversation(id,target).draft; $('message-search').value = '';
  render(); previewFormat(); if (focus && !$('message-input').disabled) $('message-input').focus();
  persist().catch(() => {});
}
let activityTimer;
function applyDelivery(message,event){message.pending=false;message.failed=event.failed===true;message.deliveryError=event.text||'';if(event.messageId)message.messageId=event.messageId;}
function addMessage(id,target,message) {
  if(network(id).closedRooms?.has(fold(target)))return;
  workspace.active = active;
  if (!config.settings.autoScroll && !message.own && active?.id === id && fold(active.target) === fold(target)) conversation(id,target).follow = false;
  const inserted=workspace.addMessage(id,target,message),delivery=network(id).deliveryStates?.get(message.clientId);if(delivery)applyDelivery(inserted,delivery);clearTimeout(activityTimer);activityTimer=setTimeout(renderTabs,4100);
}
function dragOrder(node,id,target) {
  node.draggable = true;
  node.addEventListener('dragstart',e => { draggedItem = { id,target }; e.dataTransfer.setData('text/plain',target); e.dataTransfer.effectAllowed = 'move'; });
  node.addEventListener('dragover',e => { if (draggedItem?.id === id && DreamsWorkspace.kind(draggedItem.target) === DreamsWorkspace.kind(target)) { e.preventDefault(); node.classList.add('drag-over'); } });
  node.addEventListener('dragleave',() => node.classList.remove('drag-over'));
  node.addEventListener('drop',e => { e.preventDefault(); const item = draggedItem; draggedItem = null; node.classList.remove('drag-over'); if (item?.id === id && workspace.move(id,item.target,target)) { if (DreamsWorkspace.kind(target) === 'private') config.settings.privateSort = 'manual'; persist().catch(() => {}); render(); } });
  node.addEventListener('dragend',() => { draggedItem = null; renderSidebar(); renderTabs(); });
}
function renderSidebar() {
  const picker = $('network-select'); const existing=new Map([...picker.options].map(o=>[o.value,o]));
  for (const p of config.profiles) {
    const n = network(p.id), unread = [...n.conversations.values()].reduce((sum,c) => sum + c.unread,0);
    let option=existing.get(p.id);if(!option){option=el('option');option.value=p.id;picker.append(option);}option.textContent=p.name+(unread?` (${unread})`:'');existing.delete(p.id);
  }
  const addOption=existing.get('__add_network__'),emptyOption=existing.get('');existing.delete('__add_network__');existing.delete('');for(const option of existing.values())option.remove();
  if(!config.profiles.length){const empty=emptyOption||el('option','','Sin redes guardadas');empty.value='';empty.disabled=true;picker.prepend(empty);}else emptyOption?.remove();
  if(!addOption){const add=el('option','','Agregar red…');add.value='__add_network__';picker.append(add);}else if(picker.lastElementChild!==addOption)picker.append(addOption);
  picker.value=[active?.id,selectedNetworkId,config.profiles[0]?.id].find(id=>profile(id))||'';picker.disabled=false;
  if (draggedItem) return;
  window.renderDreamsTree?.();
}

function renderTabs() { $('room-tabs').hidden = true; }
async function closeConversation(id, target) {
  const c = conversation(id, target);
  const closedRooms=network(id).closedRooms??=new Set();
  if(c.kind==='channel')closedRooms.add(fold(target));
  if(c.kind==='server'&&network(id).state!=='disconnected'){notify('Desconecta la red antes de cerrar Status.',true);return;}
  if (c.joined && network(id).state === 'connected') {
    const result = await api.send({ id, target, text: '/part' }); if (result?.error) { closedRooms.delete(fold(target));notify(result.error, true); return; }
  }
  if(c.kind==='private'&&api.advanced)api.advanced('script.mirc.queryClosed',{network:id,target}).catch(()=>{});
  if(c.kind==='server'){const n=network(id);for(const room of n.conversations.values())if(room.kind==='channel')closedRooms.add(fold(room.name));n.conversations.clear();n.lastTarget='*';window.closeDreamsNetworkWindows?.(id);if(active?.id===id){active=null;workspace.active=null;$('message-input').value='';selectedMessages.clear();}render();persist().catch(()=>{});return;}
  const cWasActive = active?.id === id && fold(active.target) === fold(target);
  network(id).conversations.delete(fold(target));
  if(cWasActive){active=null;workspace.active=null;if(c.kind!=='server')choose(id,'*');else{$('message-input').value='';render();}}else render();
  persist().catch(() => {});
}
function avatarFor(id,nick,scope="users",messageAccount){
  if(config.settings.mediaEnabled===false||(scope==="messages"?config.settings.showMessageAvatars===false:config.settings.showAvatars===false))return null;
  const n=network(id),state=n.userStates?.[fold(nick)]||{},account=state.account||messageAccount,photo=n.avatars?.[fold(nick)]||n.accountAvatars?.[fold(account||"")];
  if(!account||['*','0'].includes(account)||(Object.hasOwn(state,'account')&&!state.account))return null;
  if(!state.account){if(n.accountIndexRevision!==(n.avatarRevision||0)){n.accountIndexRevision=n.avatarRevision||0;n.activeAccounts=new Set(Object.values(n.userStates||{}).map(row=>row.account).filter(Boolean));}if(!n.activeAccounts?.has(account))return null;}
  if(Object.hasOwn(state.metadata||{},'avatar')||Object.hasOwn(state.metadata||{},'avatar-url'))return photo||null;
  return photo||(fold(n.nick)===fold(nick)?profile(id)?.photo:null);
}
const messageRows = new Map();
const messageDates = new Intl.DateTimeFormat("es", {
    day: "numeric",
    month: "long",
    year: "numeric",
  }),
  messageTimes = new Intl.DateTimeFormat("es", {
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  });
window.dreamsMessageDay = (date) =>
  Number.isNaN(date.valueOf()) ? "" : messageDates.format(date);
function pruneMessageRows() {
  const live = new Set(
    [...networks.values()].flatMap((n) => [...n.conversations.values()]),
  );
  for (const c of messageRows.keys()) if (!live.has(c)) messageRows.delete(c);
}
window.getDreamsRenderStats = () => ({
  cachedConversations: messageRows.size,
  cachedRows: [...messageRows.values()].reduce((n, rows) => n + rows.size, 0),
});
function messageRenderContext(id, c) {
  const surface = getComputedStyle($("messages")),
    p = profile(id),
    n = network(id),
    s = config.settings;
  const background = s.roomAppearance?.background || surface.backgroundColor,
    foreground = s.roomAppearance?.text || surface.color;
  const key = JSON.stringify([
    background,
    foreground,
    p?.ownNickColor,
    c.muted,
    s.coloredNicks,
    s.nickPalette,s.nickBold,s.noticePrefix,s.noticePrefixGap,s.actionPrefix,s.actionColor,s.actionNickColor,s.actionStyle,
    s.timestamps,
    s.showMessageAvatars,
    s.mediaEnabled,
    s.noticeColor,
    s.noticeBackground,
    s.noticeStyle,
    s.eventShowHost,
    s.eventShowIdent,
    s.highlightMentions,
  ]);
  let cache = messageRows.get(c);
  if (!cache) cache = new Map();
  messageRows.delete(c);
  messageRows.set(c, cache);
  while (messageRows.size > 8)
    messageRows.delete(messageRows.keys().next().value);
  while(cache.size>1000)cache.delete(cache.keys().next().value);
  return { background, foreground, key, cache };
}
function syncMessageChildren(parent, children) {
  const keep = new Set(children);
  for (const child of [...parent.childNodes])
    if (!keep.has(child)) child.remove();
  children.forEach((child, index) => {
    if (parent.childNodes[index] !== child)
      parent.insertBefore(child, parent.childNodes[index] || null);
  });
}
function messageRow(id, c, m, context) {
  const signature = context.key + "|" + JSON.stringify(m),
    cached = context.cache.get(m.id),
    photo = m.event ? null : avatarFor(id, m.nick, "messages",m.account);
  if (cached?.signature === signature && cached.photo === photo) {
    cached.row.classList.toggle("selected", selectedMessages.has(m.id));
    return cached.row;
  }
  const date = new Date(m.time),
    valid = !Number.isNaN(date.valueOf());
  const time = el(
    "time",
    "",
    valid ? "[" + messageTimes.format(date) + "]" : "",
  );
  if (valid) time.dateTime = date.toISOString();
  const row = el(
    m.event ? "div" : "article",
    m.event
      ? "event-message" + (m.error ? " error" : "")
      : "message" +
          (m.own ? " own" : "") +
          (m.action ? " action" : "") +
          (m.notice ? " notice" : "") +
          (m.mention && !c.muted && config.settings.highlightMentions !== false
            ? " mention"
            : "") +
          (selectedMessages.has(m.id) ? " selected" : ""),
  );
  row.dataset.messageId = m.id;
  if (m.event) {
    if (config.settings.timestamps) row.append(time);
    const formatted = el("span", "event-text");
    DreamsFormatting.render(formatted, m.text, context.background);
    row.append(formatted);
    if (m.eventType && !window.renderDreamsSpecialEvent?.(row, m, time, id, c))
      if(["join","part","quit","kick"].includes(m.eventType))window.renderDreamsChannelEvent?.(row, m, time, id, c);
  } else {
    if (m.notice) {
      if (config.settings.noticeBackground)
        row.style.backgroundColor = config.settings.noticeBackground;
      row.style.fontWeight = config.settings.noticeStyle?.includes("bold")
        ? "700"
        : "";
      row.style.fontStyle = config.settings.noticeStyle?.includes("italic")
        ? "italic"
        : "";
    }
    const avatar = el(
        "span",
        "avatar",
        "",
      ),
      src = photo;
    avatar.dataset.network=id;avatar.dataset.nick=fold(m.nick);avatar.dataset.account=m.account||'';
    avatar.draggable=false;avatar.setAttribute("aria-hidden","true");
    if(!src){const icon=el("img");icon.src="assets/user-silhouette.svg";icon.alt="Sin foto";icon.draggable=false;avatar.append(icon);}
    if (src) {
      const img = el("img");
      img.src = src;
      img.draggable=false;
      img.alt = m.nick;
      avatar.replaceChildren(img);
    }
    if (
      config.settings.showMessageAvatars !== false &&
      config.settings.mediaEnabled !== false
    )
      row.append(avatar);
    const content = el("div", "message-content"),
      header = el("div", "message-header");
    const nick = el("button", "message-nick", "{" + m.nick + "}");
    nick.style.fontWeight=config.settings.nickBold===false?"400":"700";
    nick.setAttribute("aria-label", m.nick);
    if (!m.own && config.settings.coloredNicks !== false) {
      let hash = 0;
      for (const ch of fold(m.nick)) hash = (hash * 31 + ch.charCodeAt(0)) | 0;
      nick.style.color = `hsl(${Math.abs(hash) % 360} ${config.settings.nickPalette === "pastel" ? 48 : 78}% ${DreamsFormatting.luminance(context.background) > 0.4 ? (config.settings.nickPalette === "pastel" ? 36 : 28) : config.settings.nickPalette === "pastel" ? 78 : 68}%)`;
    }
    nick.onclick = () => window.openDreamsUser?.(id, m.nick);
    if (config.settings.timestamps)
      header.append(time, document.createTextNode(" "));
    header.append(nick, document.createTextNode(" "));
    const body = el("div", "message-text");
    DreamsFormatting.render(
      body,
      m.action ? (config.settings.actionPrefix??"*")+" "+m.nick+" "+m.text : m.notice ? (config.settings.noticePrefix??"")+((config.settings.noticePrefix??"")?" ".repeat(config.settings.noticePrefixGap??1):"")+m.text : m.text,
      context.background,
    );
    if (
      m.notice &&
      (config.settings.noticeColor || config.settings.noticeBackground)
    ) {
      const bg = config.settings.noticeBackground || context.background;
      body.style.color = DreamsFormatting.readableColor(
        config.settings.noticeColor || context.foreground,
        bg,
      );
      for (const span of body.querySelectorAll("span"))
        span.style.color = config.settings.noticeColor
          ? "inherit"
          : DreamsFormatting.readableColor(
              span.style.color || body.style.color,
              bg,
            );
    }
    if(m.action){const action=el('span','action-text');DreamsFormatting.render(action,m.text,context.background);const prefix=el('span','action-prefix',(config.settings.actionPrefix??'*')+' '),actionNick=el('span','action-nick',m.nick+' ');actionNick.style.color=nick.style.color||getComputedStyle($("messages")).getPropertyValue(m.own?"--room-own":"--text").trim()||context.foreground;body.replaceChildren(prefix,actionNick,action);const color=config.settings.actionColor;if(color){body.style.color=DreamsFormatting.readableColor(color,context.background);for(const span of body.querySelectorAll('.action-text span'))span.style.color='inherit';}body.style.fontWeight=config.settings.actionStyle?.includes('bold')?'700':'';body.style.fontStyle=config.settings.actionStyle?.includes('italic')?'italic':'';}
    content.append(header, body);
    if (api.advanced && config.settings.mediaEnabled !== false) {
      for (const media of DreamsMessageMedia.fromMessage(m.text,m.tags)) {
        const preview=el('button','message-media',media.label);
        preview.onclick=()=>window.previewDreamsMedia?.(media.url,{container:content,tags:m.tags,button:preview});
        content.append(preview);
      }
    }

    if (m.pending)
      content.append(
        el("small", "delivery-state", "Pendiente de confirmación"),
      );
    if (m.failed)
      content.append(
        el("small", "delivery-state", "No se confirmó la entrega"),
      );
    if (m.replyTo)
      content.prepend(
        el("small", "reply-reference", "↳ Respuesta a " + m.replyTo),
      );
    if (m.reactions)
      content.append(
        el(
          "small",
          "reactions",
          Object.entries(m.reactions)
            .map(([emoji, nicks]) => emoji + " " + nicks.join(", "))
            .join(" · "),
        ),
      );
    row.append(content);
  }
  row.oncontextmenu = (e) => {
    if (active?.id !== id || fold(active.target) !== fold(c.name))
      choose(id, c.name, false);
    messageMenu(e, m, row);
  };
  row.addEventListener(
    "click",
    (e) => {
      if (e.ctrlKey || e.metaKey) {
        e.preventDefault();
        e.stopPropagation();
        toggleMessageSelection(m.id, row);
      }
    },
    true,
  );

  const cacheEntry={signature,row,photo};row._dreamsPhotoCache=cacheEntry;context.cache.set(m.id,cacheEntry);
  return row;
}
window.getDreamsMessageRow = messageRow;
window.getDreamsMessageContext = messageRenderContext;
window.syncDreamsMessageChildren = syncMessageChildren;
let renderedAvatarView='';
const recentViews=new WeakMap();
function recentMessages(c){
  const limit=c.visibleMessageLimit||400,eventLimit=c.visibleEventLimit||150;
  const holding=c.follow===false,eventHolding=c.eventsFollow===false;
  let view=recentViews.get(c);
  const reset=!view||view.source!==c.messages||view.length>c.messages.length||
    view.last&&c.messages[view.length-1]!==view.last||view.limit!==limit||view.eventLimit!==eventLimit||
    view.holding&&!holding||view.eventHolding&&!eventHolding;
  if(reset){
    const old=view;
    const stop=rows=>rows?.length?rows.at(-1).index:Infinity;
    view={source:c.messages,length:0,chat:[],events:[],limit,eventLimit,
      chatStop:holding?stop(old?.chat):Infinity,eventStop:eventHolding?stop(old?.events):Infinity};
    recentViews.set(c,view);
  }else{
    if(holding&&!view.holding)view.chatStop=view.chat.at(-1)?.index??Infinity;
    if(eventHolding&&!view.eventHolding)view.eventStop=view.events.at(-1)?.index??Infinity;
  }
  view.holding=holding;view.eventHolding=eventHolding;
  for(let i=view.length;i<c.messages.length;i++){
    const m=c.messages[i];
    if(i>(m.event?view.eventStop:view.chatStop))continue;
    const rows=m.event?view.events:view.chat;rows.push({message:m,index:i});
    if(rows.length>(m.event?eventLimit:limit))rows.shift();
  }
  view.length=c.messages.length;view.last=c.messages.at(-1);
  return [...view.chat,...view.events].sort((a,b)=>a.index-b.index).map(row=>row.message);
}
window.getDreamsRecentMessages=recentMessages;
function renderMessages(preserveScroll = false) {
  const list = $("messages"),
    c = selected(),
    query = fold($("message-search").value);
  const eventList = window.prepareDreamsEventPane?.(c);
  list.hidden = !c;
  $("welcome").hidden = !!c;
  if (!c) {
    list.replaceChildren();
    lastMessageView = "";
    return;
  }
  const signature = JSON.stringify([
    profile(active.id)?.photo,
    c.revision,
    c.messages.at(-1)?.pending,
    c.messages.at(-1)?.failed,
    c.messages.at(-1)?.messageId,
    active.id,
    fold(c.name),
    c.messages.length,
    c.messages.at(-1)?.id,
    query,
    config.settings.noticeColor,
    config.settings.noticeBackground,
    config.settings.noticeStyle,
    config.settings.showMessageAvatars,
    config.settings.mediaEnabled,
    config.settings.showClones,
    config.settings.roomView,
    config.settings.highlightMentions,
    config.settings.timestamps,
    config.settings.showEvents,
    config.settings.statusFilters,
    network(active.id).state,
    c.muted,c.follow,c.eventsFollow,
  ]);
  const avatarView=active.id+'|'+network(active.id).avatarRevision;if(signature===lastMessageView){if(renderedAvatarView!==avatarView){renderedAvatarView=avatarView;window.refreshDreamsAvatarViews?.(active.id,'');}return;}renderedAvatarView=avatarView;
  const anchor =
    preserveScroll && !c.follow
      ? [...list.querySelectorAll("[data-message-id]")].find(
          (row) => row.offsetTop + row.offsetHeight > list.scrollTop,
        )
      : null;
  const anchorId = anchor?.dataset.messageId,
    anchorOffset = anchor ? anchor.offsetTop - list.scrollTop : 0;
  lastMessageView = signature;
  if(c.kind==='server'&&!c.messages.length&&network(active.id).state==='connected')window.recoverDreamsStatus?.(active.id,c);
  const context = messageRenderContext(active.id, c),
    messageNodes = [],
    eventNodes = [];
  const visible = (query?c.messages:recentMessages(c)).filter(
    (m) =>
      (c.kind!=="server"||!window.DreamsStatus||DreamsStatus.visible(m,config.settings.statusFilters)) &&
      (m.eventType !== "clones" || config.settings.showClones !== false) &&
      (!m.event || m.scriptOutput ||
        c.kind === "queries" || c.kind === "server" || ['notify','notices','script'].includes(c.kind) || m.eventType==="presence" ||
        config.settings.showEvents ||
        m.error) &&
      true,
  );
  $("search-count").textContent = query ? `${visible.length} resultados` : "";
  if (!visible.some((m) => !eventList || !m.event))
    messageNodes.push(
      el(
        "div",
        "event-message",
        query
          ? "No hay mensajes que coincidan."
          : c.kind === "server"
            ? DreamsStatus.emptyText(network(active.id).state,c.messages.length,network(active.id).nick)
            : "Este es el comienzo de la conversación.",
      ),
    );
  if(c.kind==='server'&&!visible.length&&c.messages.length){const review=el('button','secondary status-review-filters','Revisar filtros de Status');review.onclick=()=>window.openDreamsStatusSettings?.();messageNodes.push(review);}
  if(!query&&c.messages.length>visible.length){const more=el('button','secondary','Ver mensajes anteriores');more.onclick=()=>{c.visibleMessageLimit=(c.visibleMessageLimit||400)+400;c.visibleEventLimit=(c.visibleEventLimit||150)+150;lastMessageView='';renderMessages(true);};messageNodes.push(more);}
  let day = "";
  for (const m of visible) {
    const date = new Date(m.time),
      valid = !Number.isNaN(date.valueOf());
    const label = valid ? messageDates.format(date) : "";
    const destination = m.event && eventList ? eventNodes : messageNodes;
    if (destination === messageNodes && label && label !== day) {
      day = label;
      messageNodes.push(el("div", "message-day", label));
    }
    destination.push(messageRow(active.id, c, m, context));
  }
  syncMessageChildren(list, messageNodes);
  if (eventList) syncMessageChildren(eventList, eventNodes);
  if (eventList) {
    if (!eventList.children.length)
      eventList.append(el("div", "event-message", "Sin eventos de sala."));
    eventList.scrollTop =
      c.eventsFollow === false ? c.eventScrollTop || 0 : eventList.scrollHeight;
  }
  if (query) list.scrollTop = 0;
  else if (c.follow && config.settings.autoScroll)
    list.scrollTop = list.scrollHeight;
  else {
    const savedAnchor =
      preserveScroll &&
      anchorId &&
      [...list.querySelectorAll("[data-message-id]")].find(
        (row) => row.dataset.messageId === anchorId,
      );
    list.scrollTop = savedAnchor
      ? savedAnchor.offsetTop - anchorOffset
      : c.scrollTop;
  }
  $("new-messages").hidden = c.follow || !c.unread;
  $("first-unread").disabled = !c.firstUnreadId;
}
function stripFormatting(text) { return DreamsFormatting.plain(text); }
let lastUsersView = "",
  lastUserConversation = "",
  userRows = new Map();
let rosterCache={version:0},rosterFrame;
window.getDreamsVisibleUserNicks=()=>!$('users-panel').hidden&&!$('user-list').hidden&&!$('users-panel').classList.contains('contacts-collapsed')?(rosterCache.visible||[]):[];
function renderUsers() {
  const list=$('user-list'),c=selected(),n=active&&network(active.id),query=fold($('user-search').value),key=active?.id+'|'+c?.name,nodes=[],liveUsers=new Set();
  if(key!==lastUserConversation){lastUserConversation=key;userRows.clear();list.scrollTop=0;}
  const rank=user=>{const i=n?.prefixes.indexOf(user[0]);return i<0?999:i;};
  if(rosterCache.source!==c?.users||rosterCache.key!==key||rosterCache.query!==query||rosterCache.prefixes!==n?.prefixes){const sorted=[...(c?.users||[])].sort((a,b)=>rank(a)-rank(b)||a.localeCompare(b));rosterCache={source:c?.users,key,query,prefixes:n?.prefixes,users:sorted.filter(user=>fold(user).includes(query)),total:sorted.length,version:rosterCache.version+1};}
  const users=rosterCache.users,virtual=users.length>80,rowHeight=44,visibleCount=Math.ceil((list.clientHeight||600)/rowHeight),start=virtual?Math.max(0,Math.min(users.length-1,Math.floor(list.scrollTop/rowHeight))-10):0,end=virtual?Math.min(users.length,start+visibleCount+20):users.length;
  rosterCache.visible=users.slice(start,end);
  const view=[rosterCache.version,n?.avatarRevision,start,end,config.settings.mediaEnabled,config.settings.showAvatars].join('|');
  if(view===lastUsersView)return;lastUsersView=view;
  list.classList.toggle('virtual-users',virtual);
  $('user-count').textContent=String(rosterCache.total);
  if(virtual&&start){const spacer=el('div','user-list-spacer');spacer.style.height=(start*rowHeight)+'px';spacer.setAttribute('aria-hidden','true');nodes.push(spacer);}
  if (!users.length) {
    userRows.clear();
    list.replaceChildren(
      el(
        "div",
        "empty-users",
        c?.kind === "channel"
          ? "Los usuarios aparecerán al entrar en la sala."
          : "Selecciona una sala para ver sus usuarios.",
      ),
    );
    return;
  }
  for (const user of rosterCache.visible) {
    const bare = bareNick(user, n),
      photo = avatarFor(active.id, bare),
      cached = userRows.get(user);
    liveUsers.add(user);
    if (cached?.photo === photo && cached?.node) {
      nodes.push(cached.node);
      continue;
    }
    const b = el(
      "button",
      "user-button" + (rank(user) < 999 ? " operator" : ""),
    );
    b.setAttribute("aria-label", statusPrefix(user, n) + bare);
    const picture = el("span", "user-avatar");
    const fallback=el("img");fallback.src="assets/user-silhouette.svg";fallback.alt="Sin foto";picture.append(fallback);
    if (photo) {
      const img = el("img");
      img.src = photo;
      img.alt = bare;
      picture.replaceChildren(img);
    }
    b.append(picture, el("span", "user-name", statusPrefix(user, n) + bare));
    b.setAttribute("aria-label", user);
    b.title = "Doble clic para abrir un privado con " + bare;
    const id = active.id;
    let profileTimer;
    b.onclick = () => {
      clearTimeout(profileTimer);
      profileTimer = setTimeout(() => window.openDreamsUser?.(id, bare), 220);
    };
    b.ondblclick = () => {
      clearTimeout(profileTimer);
      choose(id, bare);
    };
    b.onkeydown = (e) => {
      const users=rosterCache.users,virtual=users.length>80;
      if(virtual&&['ArrowUp','ArrowDown','Home','End'].includes(e.key)){e.preventDefault();let index=users.indexOf(user);index=e.key==='Home'?0:e.key==='End'?users.length-1:Math.max(0,Math.min(users.length-1,index+(e.key==='ArrowUp'?-1:1)));list.scrollTop=index*rowHeight;lastUsersView='';renderUsers();userRows.get(users[index])?.node.focus();}
      else if (e.key === "Enter") {e.preventDefault();choose(id,bare);}
    };
    b.oncontextmenu = (e) => userMenu(e, id, c, bare);
    userRows.set(user, { photo, node: b,version:rosterCache.version });
    nodes.push(b);
  }
  if(virtual&&end<users.length){const spacer=el('div','user-list-spacer');spacer.style.height=((users.length-end)*rowHeight)+'px';spacer.setAttribute('aria-hidden','true');nodes.push(spacer);}
  for (const user of userRows.keys())
    if (!liveUsers.has(user)) userRows.delete(user);
  syncMessageChildren(list, nodes);
}
$('user-list').addEventListener('scroll',()=>{if(rosterFrame)return;rosterFrame=requestAnimationFrame(()=>{rosterFrame=null;renderUsers();window.loadDreamsAvatars?.();});},{passive:true});
window.refreshDreamsAvatarViews=(id,nick,previousAccount)=>{
  const key=fold(nick),account=previousAccount||network(id).userStates?.[key]?.account;if(active?.id===id)renderUsers();
  for(const picture of document.querySelectorAll('.avatar[data-network]')){if(picture.dataset.network!==id||(key&&picture.dataset.nick!==key&&(!account||fold(picture.dataset.account)!==fold(account))))continue;const src=avatarFor(id,picture.dataset.nick,'messages',picture.dataset.account),img=picture.querySelector('img'),next=src||'assets/user-silhouette.svg';if(img?.getAttribute('src')!==next){const image=el('img');image.src=next;image.alt=src?nick:'Sin foto';image.draggable=false;picture.replaceChildren(image);}const cache=picture.closest('[data-message-id]')?._dreamsPhotoCache;if(cache)cache.photo=src;}
  for(const button of document.querySelectorAll('.mdi-user[data-nick]'))if(fold(button.dataset.nick)===key&&button.closest('[data-network]')?.dataset.network===id){const photo=avatarFor(id,nick),picture=button.querySelector('.user-avatar');if(picture&&button._photo!==photo){button._photo=photo;const image=el('img');image.src=photo||'assets/user-silhouette.svg';image.alt=photo?nick:'Sin foto';picture.replaceChildren(image);}}
  if((active?.id||selectedNetworkId)===id&&key===fold(network(id).nick)){const picture=document.querySelector('.sidebar-footer>.avatar'),src=avatarFor(id,nick);if(picture&&src&&picture.querySelector('img')?.getAttribute('src')!==src){const img=el('img');img.src=src;img.alt='Tu foto';picture.replaceChildren(img);}else if(picture&&!src){const img=el('img');img.src='assets/user-silhouette.svg';img.alt='Sin foto';picture.replaceChildren(img);}}
  window.refreshDreamsUserPhoto?.();
};
let messagePaintTimer;
function scheduleMessagePaint(){if(messagePaintTimer)return;messagePaintTimer=setTimeout(()=>{messagePaintTimer=null;renderMessages(true);renderSidebar();renderTabs();window.loadDreamsAvatars?.();window.refreshDreamsNetworkActivity?.();window.refreshDreamsMessageMirrors?.();},75);}
let roomActivityTimer;
function scheduleRoomActivity(){if(roomActivityTimer)return;roomActivityTimer=setTimeout(()=>{roomActivityTimer=null;renderMessages(true);renderUsers();renderSidebar();renderTabs();window.loadDreamsAvatars?.();window.refreshDreamsNetworkActivity?.();window.refreshDreamsMessageMirrors?.();},100);}
let rosterUpdateFrame,rosterUpdates=new Map();
function scheduleRosterRender(id,target){rosterUpdates.set(id+'|'+fold(target),{id,target});if(rosterUpdateFrame)return;rosterUpdateFrame=requestAnimationFrame(()=>{rosterUpdateFrame=null;for(const update of rosterUpdates.values()){if(active?.id===update.id&&fold(active.target)===fold(update.target)){renderUsers();const info=$('footer-info');if(info)info.textContent=info.textContent.replace(/Usuarios: \d+/, 'Usuarios: '+(selected()?.users.length||0));}window.refreshDreamsMirrorRosters?.(update.id,update.target);}rosterUpdates.clear();});}
function statusPrefix(user,n){let i=0;while(i<user.length&&n.prefixes.includes(user[i]))i++;return user.slice(0,i);}
function bareNick(user,n) { let i = 0; while (i < user.length && n.prefixes.includes(user[i])) i++; return user.slice(i).split("!")[0]; }
function renderHeader() {
  applyConversationUsers();
  const own=profile(active?.id)?.ownNickColor||config.settings.ownNickColor||'#c0adf1',mention=profile(active?.id)?.mentionHighlightColor||config.settings.mentionHighlightColor||'#7650aa',bg=getComputedStyle($('messages')).backgroundColor;
  $('messages').style.setProperty('--room-own',DreamsFormatting.readableColor(own,bg));$('messages').style.setProperty('--mention-border',mention);$('messages').style.setProperty('--mention-background','color-mix(in srgb, '+mention+' 26%, '+bg+')');
  document.documentElement.style.setProperty('--own-nick-color',profile(active?.id)?.ownNickColor||config.settings.ownNickColor||'#c0adf1');
  applyComposerStyle();
  const p = profile(active?.id||selectedNetworkId||config.profiles[0]?.id), n = p && network(p.id), c = selected();
  const connection = n?.state !== 'disconnected' && n?.connection || p;
  $('conversation-title').textContent = c ? c.name === '*' ? 'Status' : c.kind==='queries'?'Comandos':c.kind==='notify'?'Eventos':c.kind==='notices'?'NOTICE':c.name : 'Bienvenido a DreamsIRC Windows';
  $('channel-symbol').textContent = c ? c.name === '*' ? '◈' : /^[#&+!]/.test(c.name) ? '#' : '◌' : '✦';
  $('conversation-subtitle').hidden = !config.settings.showTopic || c?.kind !== 'channel' || !c.topic;
  const topicDivider=$('topic-height-resizer');if(topicDivider)topicDivider.hidden = $('conversation-subtitle').hidden;
  $('channel-modes').hidden = !c?.modes; $('channel-modes').textContent = c?.modes || '';
  $('server-button').disabled = !p;
  DreamsFormatting.render($('conversation-subtitle'), c ? c.kind==='queries'?'Resultados de consultas al servidor · Historial':c.topic || (c.name === '*' ? `${connection.host}:${connection.port} · ${connection.tls ? 'TLS' : 'Sin TLS'}` : /^[#&+!]/.test(c.name) ? p.name + ' · Sala IRC' : p.name + ' · Mensaje privado') : 'Un lugar para todas tus conversaciones.');
  $('conversation-subtitle').dataset.ircTopic=c?.kind==='channel'?c.topic||'':'';
  $('connection-button').disabled = !p;
  $('connection-button').textContent = n?.state === 'connected' ? 'Desconectar' : n?.state === 'connecting' ? 'Cancelar' : 'Conectar';
  $('join-button').disabled = n?.state !== 'connected';
  const canSend = n?.state === 'connected' && c && !['notify','notices','script'].includes(c.kind) && (c.name === '*' || !/^[#&+!]/.test(c.name) || c.joined);
  $('message-input').disabled = !canSend; $('send-button').disabled = !canSend;
  $('message-input').maxLength = active?.target === '*' ? 65534 : 10000;
  for (const button of document.querySelectorAll('#composer .format-bar button')) button.disabled = !canSend;
  $('message-input').placeholder = !c ? 'Selecciona una conversación…' : ['notify','notices','script'].includes(c?.kind)?'Registro local · Solo lectura':!canSend ? 'Conecta la red y entra en la sala para escribir…' : c.kind==='queries'?'Consulta: /whois nick o /who nick':c.name === '*' ? 'Escribe un comando, por ejemplo /join #general' : `Mensaje a ${c.name}…`;
  $('composer-context').textContent = c ? `${n.nick || p.nick} · ${n.state === 'connected' ? 'Conectado' : n.state === 'connecting' ? 'Conectando…' : 'Desconectado'}` : 'Conecta una red para empezar a conversar';
  $('transport-label').textContent = p ? (connection.tls ? n.state === 'connected' ? '◈ TLS verificado' : '◈ TLS activado' : '⚠ Conexión sin cifrar') : 'IRC · Tu próximo espacio';
  const connected = [...networks.values()].filter(n => n.state === 'connected').length;
  const ownAvatar=document.querySelector('.sidebar-footer>.avatar');const selfPhoto=n?avatarFor(p.id,n.nick):null;if(selfPhoto){let img=ownAvatar.querySelector('img');if(!img||img.getAttribute('src')!==selfPhoto){img=el('img');img.src=selfPhoto;ownAvatar.replaceChildren(img);}img.alt='Tu foto en '+p.name;}else if(ownAvatar.textContent!=='H')ownAvatar.textContent='H';
  window.refreshDreamsNetworkActivity?.();
  $('self-nick').textContent = n?.nick || 'Tu espacio IRC'; $('connection-summary').textContent = connected ? `${connected} ${connected === 1 ? 'red conectada' : 'redes conectadas'}` : 'Sin conexión';
  for (const id of ['global-status','footer-dot']) $(id).className = 'status-dot' + (connected ? ' online' : n?.state === 'connecting' ? ' connecting' : '');
  $('footer-info').textContent = p ? `${connection.host}:${connection.port} · Usuarios: ${c?.users.length || 0} · ${connection.tls ? 'TLS' : 'TCP'}` : 'DreamsIRC Windows ' + appVersion;
  $('first-unread').disabled = !c?.firstUnreadId;
  $('new-messages').hidden = !c || c.follow || !c.unread;
  $('footer-status').textContent = n?.state === 'connecting' ? `Conectando a ${p.name}…` : connected ? `${connected} ${connected === 1 ? 'red conectada' : 'redes conectadas'}${p ? ' · ' + p.name : ''}` : 'Listo para conectar';
}
function render(preserveScroll = false) { pruneMessageRows();renderSidebar(); renderTabs(); renderHeader(); renderMessages(preserveScroll); renderUsers();window.loadDreamsAvatars?.();window.refreshDreamsUserPhoto?.(); }
function scheduleRender() { if (!framePending) { framePending = true; requestAnimationFrame(() => { framePending = false; render(true); }); } }
function conversationShowsUsers(c=selected()){return !!c&&(c.kind==='channel'||c.profileVisible)&&(c.showUsers??config.settings.showUsers)!==false;}
function applyConversationUsers(){const collapsed=config.settings.usersCollapsed===true;$('users-panel').classList.toggle('contacts-collapsed',collapsed);$('contacts-collapse').textContent=collapsed?'‹':'›';$('contacts-collapse').setAttribute('aria-label',collapsed?'Expandir Contactos':'Minimizar Contactos');$('contacts-collapse').setAttribute('aria-expanded',String(!collapsed));const visible=conversationShowsUsers(),sizes=DreamsWorkspace.panelSizes(innerWidth,{...config.settings,showUsers:visible});document.documentElement.style.setProperty('--sidebar-width',sizes.left+'px');document.documentElement.style.setProperty('--users-width',sizes.right+'px');$('users-panel').hidden=$('users-resizer').hidden=!visible;$('users-toggle').disabled=(selected()?.kind==='server'&&!selected()?.profileVisible)||!selected();$('users-toggle').setAttribute('aria-pressed',String(visible));$('users-toggle').setAttribute('aria-label',(visible?'Ocultar':'Mostrar')+' usuarios');}
function togglePanel(key) { if(key==='showUsers'&&selected()){if(selected().kind==='server'&&!selected().profileVisible)return;selected().showUsers=!conversationShowsUsers();applyConversationUsers();render();return;}config.settings[key] = !config.settings[key]; applySettings(); persist().catch(() => {}); }
function goLatest() {
  const c = selected(); if (!c) return;
  c.visibleMessageLimit=400;if(c.eventsFollow!==false)c.visibleEventLimit=150;lastMessageView='';
  c.follow = true; c.unread = 0; c.mentions = 0; c.firstUnreadId = null; $('message-search').value = '';
  renderMessages(); $('messages').scrollTop = $('messages').scrollHeight; $('new-messages').hidden = true; renderHeader(); renderSidebar(); renderTabs();
}
function goFirstUnread() {
  const c = selected(); if (!c?.firstUnreadId) return;
  $('message-search').value = ''; c.follow = false; renderMessages();
  const row = [...$('messages').querySelectorAll('[data-message-id]')].find(row => row.dataset.messageId === c.firstUnreadId);
  if (row) { row.scrollIntoView({ block:'center' }); row.classList.add('focus-message'); }
  else notify('Ese mensaje ya no está en el historial en memoria.');
}
function cycleChannel(direction) {
  if (!active) return;
  const all=[...network(active.id).conversations.values()],channels=[...all.filter(c=>c.kind==='channel'),...all.filter(c=>c.kind==='private').sort((a,b)=>a.name.localeCompare(b.name,'es',{sensitivity:'base'})),...all.filter(c=>c.kind==='queries')]; if (!channels.length) return;
  const i = channels.findIndex(c => fold(c.name) === fold(active.target));
  choose(active.id,channels[i < 0 ? direction > 0 ? 0 : channels.length - 1 : (i + direction + channels.length) % channels.length].name);
}
function toggleMessageSelection(id,row) {
  if (selectedMessages.has(id)) selectedMessages.delete(id); else selectedMessages.add(id);
  row.classList.toggle('selected',selectedMessages.has(id)); $('selection-count').textContent = selectedMessages.size ? `${selectedMessages.size} seleccionados · Ctrl+C` : '';
}
async function copyText(text) { const result = await api.copy(text); if (result?.error) throw new Error(result.error); }
function printable(m) { if(m.eventType)return m.time+' '+stripFormatting(m.text)+(m.reason?' · '+stripFormatting(m.reason):'');return `${m.time} ${m.nick ? '<' + m.nick + '> ' : ''}${stripFormatting(m.text)}`; }
function copyMessages() { return copyText(selected().messages.filter(m => selectedMessages.has(m.id)).map(printable).join('\n')); }
function messageMenu(event,m,row) {
  const selection = document.getSelection()?.toString();
  contextMenu.show(event,m.nick || 'Mensaje del servidor',[
    ...(selection ? [{ label:'Copiar texto seleccionado',action:() => copyText(selection) }] : []),
    { label:'Copiar mensaje',action:() => copyText(printable(m)) },
    ...(api.advanced&&m.messageId&&network(active.id).capabilities?.includes('message-tags') ? [
      {label:'Responder',action:()=>askAction('Responder a '+m.nick,'Respuesta','',text=>advancedMessage('reply',m,{text}))},
      {label:'Reaccionar',action:()=>askAction('Reaccionar','Emoji','👍',emoji=>advancedMessage('reaction',m,{emoji}))},
      ...(m.own&&network(active.id).capabilities.includes('draft/message-redaction')?[{label:'Eliminar del servidor',action:()=>advancedMessage('redact',m)}]:[])
    ]:[]),
    ...(api.advanced&&/https?:\/\/[^\s]+/.test(m.text)?[{label:'Abrir primer enlace',action:()=>advancedMessage('link.open',m,{url:m.text.match(/https?:\/\/[^\s]+/)[0]})}]:[]),
    { label:selectedMessages.has(m.id) ? 'Deseleccionar mensaje' : 'Seleccionar mensaje',action:() => toggleMessageSelection(m.id,row) },
    { label:'Copiar mensajes seleccionados',disabled:!selectedMessages.size,action:copyMessages }
  ]);
}
async function advancedMessage(action,m,extra={}){const r=await api.advanced(action,{network:active.id,target:active.target,messageId:m.messageId,...extra});if(r?.error)throw new Error(r.error);}
async function sendCommand(id,target,text) { const r = await api.send({ id,target,text }); if (r?.error) throw new Error(r.error); }
function askAction(title,prompt,value,action) {
  pendingAction = action; $('action-title').textContent = title; $('action-prompt').textContent = prompt;
  $('action-input').value = value || ''; $('action-error').textContent = ''; $('action-dialog').showModal(); $('action-input').focus();
}
$('action-form').onsubmit = async e => {
  e.preventDefault(); try { await pendingAction?.($('action-input').value.trim()); $('action-dialog').close(); } catch (error) { $('action-error').textContent = error.message; }
};
$('action-dialog').addEventListener('close',() => { pendingAction = null; $('action-input').value = ''; });
function conversationMenu(event,id,c) {
  const sameKind = [...network(id).conversations.values()].filter(item => item.kind === c.kind), index = sameKind.indexOf(c);
  const move = direction => {
    if (direction < 0 && index > 0) workspace.move(id,c.name,sameKind[index - 1].name);
    else if (direction > 0 && index < sameKind.length - 1) workspace.move(id,sameKind[index + 1].name,c.name);
    config.settings.privateSort = 'manual'; applySettings(); persist().catch(() => {}); render();
  };
  contextMenu.show(event,c.name,[
    { label:'Abrir conversación',action:() => choose(id,c.name) },
    { label:'Marcar como leído',action:() => { c.unread = 0; c.mentions = 0; c.firstUnreadId = null; render(); } },
    { label:c.muted ? 'Activar resaltado de actividad' : 'Silenciar resaltado de actividad',action:() => { c.muted = !c.muted; persist().catch(() => {}); render(); } },
    null,
    ...(c.kind==='channel'?[{label:'Mover pestaña a la izquierda',disabled:index<=0,action:()=>move(-1)},{label:'Mover pestaña a la derecha',disabled:index>=sameKind.length-1,action:()=>move(1)}]:[]),
    ...(c.kind === 'channel' ? [
      {label:'Info de sala',action:()=>window.openDreamsRoomInfo(id,c.name)},
      {label:'Agregar a favoritas',disabled:!c.joined,action:()=>window.addDreamsRoomFavorite(id,c.name)},
      { label:'Entrar de nuevo en el canal',disabled:c.joined || network(id).state !== 'connected',action:() => sendCommand(id,'*','/join ' + c.name) },
      { label:'Editar topic',disabled:!c.joined,action:() => window.openDreamsRoomTopic ? window.openDreamsRoomTopic(id,c.name) : askAction('Editar topic','Nuevo topic',c.topic,value => sendCommand(id,c.name,'/topic ' + value)) }
    ] : [{ label:'WHOIS',disabled:network(id).state !== 'connected',action:async () => { await sendCommand(id,c.name,'/whois ' + c.name); } }]),
    ...(c.kind==='private'?[{label:'Ver nicks',action:()=>window.openDreamsUserNicks?.(c.name,id)},{label:DreamsConversationGroups.section(c)==='system'?'Mover a Privados':'Mover a Sistema',action:async()=>{c.sidebarSection=DreamsConversationGroups.section(c)==='system'?'private':'system';config.settings.conversationSections||={};config.settings.conversationSections[id]||={};config.settings.conversationSections[id][fold(c.name)]=c.sidebarSection;await persist();render();}}]:[]),
    null,{ label:c.kind === 'channel' ? 'Cerrar canal' : 'Cerrar privado',action:() => closeConversation(id,c.name) }
  ]);
}
function userMenu(event,id,c,nick) {
  const n = network(id), connected = n.state === 'connected';
  const own = c.users.find(user => fold(bareNick(user,n)) === fold(n.nick)) || '';
  const ownSymbols = statusPrefix(own,n);
  const hasMode = modes => [...ownSymbols].some(symbol => modes.includes(n.prefixModes[n.prefixes.indexOf(symbol)]));
  const operator = connected && hasMode('oaq'), moderator = connected && hasMode('hoaq');
  contextMenu.show(event,nick,[
    { label:'Abrir privado',action:() => choose(id,nick) },
    ...(api.advanced?[{label:'Ignorar usuario',action:()=>sendCommand(id,c.name,'/ignore '+nick)},{label:'Dejar de ignorar',action:()=>sendCommand(id,c.name,'/unignore '+nick)}]:[]),
    ...(api.advanced&&(n.capabilities?.includes('draft/metadata-2')||config.settings.avatarUrlTemplate)?[{label:'Cargar avatar publicado',action:async()=>{const r=await api.advanced('avatar.preview',{network:id,nick});if(r?.error)throw new Error(r.error);if(r.image){n.avatars||={};n.avatars[fold(nick)]=r.image;n.avatarRevision=(n.avatarRevision||0)+1;lastMessageView='';render();}else if(r.pending)notify('Avatar solicitado. Vuelve a elegir Cargar avatar cuando llegue la respuesta.');}}]:[]),
    { label:'Ver nicks',action:()=>window.openDreamsUserNicks?.(nick,id) },
    { label:'WHOIS',disabled:!connected,action:async () => { await sendCommand(id,c.name,'/whois ' + nick); } },
    { label:'WHO',disabled:!connected,action:async () => { await sendCommand(id,c.name,'/who ' + nick); } },
    { label:'Invitar a un canal…',disabled:!connected,action:() => askAction('Invitar a ' + nick,'Canal de destino',c.name,value => { if (!/^[#&+!][^\s,:]+$/.test(value)) throw new Error('Introduce un canal válido.'); return sendCommand(id,value,'/invite ' + nick); }) },
    null,
    {label:'Consultar bans',disabled:!connected,action:()=>sendCommand(id,c.name,'/mode '+c.name+' +b')},
    {label:'Consultar excepciones',disabled:!connected,action:()=>sendCommand(id,c.name,'/mode '+c.name+' +e')},
    {label:'Aplicar ban…',disabled:!moderator,action:()=>askAction('Aplicar ban','Máscara',nick+'!*@*',mask=>sendCommand(id,c.name,'/ban '+mask))},
    {label:'Kick y ban…',disabled:!moderator,action:()=>askAction('Expulsar y bloquear','Motivo','Expulsado',reason=>sendCommand(id,c.name,'/kickban '+nick+' '+reason))},
    ...(n.prefixModes.includes('h')?[{label:'Dar halfop',disabled:!operator,action:()=>sendCommand(id,c.name,'/mode '+c.name+' +h '+nick)},{label:'Quitar halfop',disabled:!operator,action:()=>sendCommand(id,c.name,'/mode '+c.name+' -h '+nick)}]:[]),
    { label:'Expulsar del canal…',disabled:!moderator,action:() => askAction('Expulsar a ' + nick,'Motivo','Expulsado',value => sendCommand(id,c.name,`/kick ${nick} ${value}`)) },
    ...(n.prefixModes.includes('v') ? [
      { label:'Dar voz',disabled:!operator,action:() => sendCommand(id,c.name,'/voice ' + nick) },
      { label:'Quitar voz',disabled:!operator,action:() => sendCommand(id,c.name,'/devoice ' + nick) }
    ] : []),
    ...(n.prefixModes.includes('o') ? [
      { label:'Dar operador',disabled:!operator,action:() => sendCommand(id,c.name,'/op ' + nick) },
      { label:'Quitar operador',disabled:!operator,action:() => sendCommand(id,c.name,'/deop ' + nick) }
    ] : [])
  ]);
}
function effectiveComposerSettings(id=active?.id){const p=profile(id),s={...config.settings};if(p?.textColor)s.textColor=p.textColor;if(p?.textStyle){s.composerBold=p.textStyle.includes('bold');s.composerItalic=p.textStyle.includes('italic');s.composerUnderline=p.textStyle.includes('underline');}return s;}
function composeText(text){const service=DreamsServices.outgoingTarget(text,active?.target);if(DreamsServices.isService(service))return DreamsFormatting.plain(text);const s=effectiveComposerSettings(),colorIndex=s.textColor?DreamsFormatting.colors.findIndex(c=>c.toLowerCase()===s.textColor.toLowerCase()):s.composerColor,prefix=(s.composerBold?'\x02':'')+(s.composerItalic?'\x1d':'')+(s.composerUnderline?'\x1f':'')+(s.textColor?DreamsWriting.colorCode(s.textColor):Number.isInteger(colorIndex)&&colorIndex>=0?'\x03'+String(colorIndex).padStart(2,'0'):'');text=window.prepareDreamsOutgoing?.(text,prefix)??text;if(!prefix)return text;const wrap=value=>value.split('\n').filter(line=>DreamsFormatting.plain(line).trim()).map(line=>prefix+line+'\x0f').join('\n');if(text.startsWith('/')){const m=/^(\/(?:me)\s+|\/(?:msg|notice)\s+\S+\s+)([\s\S]*)$/i.exec(text);return m?m[1]+wrap(m[2]):text;}return wrap(text);}
let composerStyleKey='';
function applyComposerStyle(){const key=JSON.stringify([active?.id,config.settings.roomAppearance,config.settings.textColor,config.settings.composerColor,config.settings.composerBold,config.settings.composerItalic,config.settings.composerUnderline,profile(active?.id)?.textColor,profile(active?.id)?.textStyle,window.dreamsSettingsRevision]);if(key===composerStyleKey)return;composerStyleKey=key;const s=effectiveComposerSettings(),i=$('message-input');i.style.color=config.settings.roomAppearance?.inputText?DreamsFormatting.readableColor(config.settings.roomAppearance.inputText,getComputedStyle(i).backgroundColor):s.textColor?DreamsFormatting.readableColor(s.textColor,getComputedStyle($('message-input')).backgroundColor):Number.isInteger(s.composerColor)?DreamsFormatting.readableColor(DreamsFormatting.colors[s.composerColor],getComputedStyle($('message-input')).backgroundColor):DreamsFormatting.readableColor(getComputedStyle(document.documentElement).getPropertyValue('--text').trim(),getComputedStyle(i).backgroundColor);i.style.fontWeight=s.composerBold?'700':'';i.style.fontStyle=s.composerItalic?'italic':'';i.style.textDecoration=s.composerUnderline?'underline':'';for(const b of document.querySelectorAll('[data-format]'))b.setAttribute('aria-pressed',String(b.dataset.format==='color'?!!s.textColor||Number.isInteger(s.composerColor):!!s[{bold:'composerBold',italic:'composerItalic',underline:'composerUnderline'}[b.dataset.format]]));}
function previewFormat(){applyComposerStyle();$('format-preview').hidden=true;}
document.querySelectorAll('[data-format]').forEach(button=>button.onclick=event=>{const type=button.dataset.format;if(type==='color'){contextMenu.show(event,'Color permanente para escribir',[{label:'Sin color',action:()=>{config.settings.composerColor=null;const p=profile(active?.id);if(p)delete p.textColor;previewFormat();persist().catch(()=>{});}},...DreamsFormatting.colors.slice(0,16).map((color,i)=>({label:'Color '+String(i).padStart(2,'0'),color,action:()=>{config.settings.composerColor=i;const p=profile(active?.id);if(p)p.textColor=color;applySettings();previewFormat();persist().catch(()=>{});$('message-input').focus();}}))]);}else{const key={bold:'composerBold',italic:'composerItalic',underline:'composerUnderline'}[type];const current=effectiveComposerSettings();config.settings[key]=!current[key];const p=profile(active?.id);if(p?.textStyle){current[key]=config.settings[key];p.textStyle=[current.composerBold?'bold':'',current.composerItalic?'italic':'',current.composerUnderline?'underline':''].filter(Boolean).join('-')||'normal';}previewFormat();persist().catch(()=>{});$('message-input').focus();}});
function filterSettings() {
  const normalize = text => text.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
  const query = normalize($('settings-search').value.trim());
  for (const panel of document.querySelectorAll('[data-panel]')) {
    panel.hidden = query ? !normalize(panel.textContent).includes(query) : panel.dataset.panel !== settingsSection;
    for (const row of panel.querySelectorAll('.setting-row')) row.hidden = !!query && !normalize(row.textContent).includes(query);
  }
}
function openSettings(section = 'networks') {
  for (const node of document.querySelectorAll('[data-panel]')) node.hidden = node.dataset.panel !== section;
  for (const node of document.querySelectorAll('[data-section]')) node.classList.toggle('selected', node.dataset.section === section);
  settingsSection = section; $('settings-search').value = ''; filterSettings();
  renderProfiles(); applySettings(); if (!$('settings-dialog').open) $('settings-dialog').showModal();
}
function renderProfiles() {
  const list = $('profile-list'); list.replaceChildren();
  if (!config.profiles.length) list.append(el('p', 'muted', 'Todavía no has añadido ninguna red.'));
  for (const p of config.profiles) {
    const card = el('article', 'profile-card'), header = el('header'), actions = el('div', 'profile-actions');
    header.append(el('strong', '', p.name), el('span', 'status-dot' + (network(p.id).state === 'connected' ? ' online' : '')));
    card.append(header, el('p', '', `${p.host}:${p.port} · ${p.nick} · ${p.tls ? 'TLS' : 'Sin TLS'}`));
    const edit = el('button', '', 'Editar'); edit.onclick = () => openNetwork(p.id);
    const connect = el('button', '', network(p.id).state === 'disconnected' ? 'Conectar' : 'Desconectar'); connect.onclick = async () => { await toggleConnection(p.id); renderProfiles(); };
    const remove = el('button', 'danger', 'Eliminar'); remove.onclick = async () => {
      if (network(p.id).state !== 'disconnected') { notify('Desconecta la red antes de eliminarla.', true); return; }
      if (!window.confirm(`¿Eliminar la red «${p.name}» y sus conversaciones de esta sesión?`)) return;
      config.profiles = config.profiles.filter(item => item.id !== p.id); passwords.delete(p.id); networks.delete(p.id);
      if (active?.id === p.id) active = config.profiles.length ? { id: config.profiles[0].id, target: '*' } : null;
      workspace.profiles = config.profiles; workspace.networks.delete(p.id);
      $('message-input').value = selected()?.draft || ''; await persist(); renderProfiles(); render();
    };
    actions.append(edit, connect, remove); card.append(actions); list.append(card);
  }
}
let editingPhoto="";
function updatePhotoPreview(){const img=$("profile-photo-preview");img.hidden=!editingPhoto;if(editingPhoto)img.src=editingPhoto;else img.removeAttribute("src");}
$("profile-photo-choose").onclick=async()=>{try{if(!api.advanced)throw new Error("Selector de fotos no disponible.");const r=await api.advanced("identity.photo");if(r.error)throw new Error(r.error);if(r.image){editingPhoto=r.image;updatePhotoPreview();}}catch(e){$("network-error").textContent=e.message;}};
$("profile-photo-remove").onclick=()=>{editingPhoto="";updatePhotoPreview();};
function openNetwork(id) {
  const p = id && profile(id); $('network-form').reset(); $('profile-id').value = p?.id || '';
  $('network-dialog-title').textContent = p ? 'Editar red' : 'Añadir una red';
  for (const key of ['name','host','nick','port','alternateNick']) $('profile-' + key).value = p?.[key] ?? (key === 'port' ? 6697 : '');
  $('profile-publishPhoto').checked=p?.publishPhoto!==false;$('profile-photoUrl').value=p?.photoUrl||'https://chat-avatars.chateagratis.net/avatar/Chat/{Nick}.png';$('profile-username').value=p?.username||p?.nick||'';$('profile-realName').value=p?.realName||'DreamsIRC Windows';$('profile-commandDelay').value=p?.commandDelay||1000;editingPhoto=p?.photo||'';updatePhotoPreview();$('profile-commands').value=(p?.commands||[]).join('\n');
  if(p&&api.advanced){const currentId=p.id,initialCommands=$('profile-commands').value;api.advanced('network.commands.get',{network:p.id}).then(r=>{if($('profile-id').value===currentId&&$('profile-commands').value===initialCommands&&r.commands)$('profile-commands').value=r.commands.join('\n');}).catch(e=>notify(e.message,true));}
  for(const key of ['ownNickColor','textColor'])$('profile-'+key).value=p?.[key]||config.settings.ownNickColor||'#c0adf1';$('profile-textStyle').value=p?.textStyle||'normal';$('profile-customText').checked=!!(p?.textColor||p?.textStyle);
  $('profile-channels').value = p?.channels.join(', ') || ''; $('profile-tls').checked = p?.tls ?? true; $('profile-password').value = ''; $('network-error').textContent = '';
  if (!$('network-dialog').open) $('network-dialog').showModal(); $('profile-name').focus();
}
async function toggleConnection(id = active?.id||selectedNetworkId||config.profiles[0]?.id) {
  if (!id) { openNetwork(); return; }
  const n = network(id);
  if (n.state !== 'disconnected') { const r = await api.disconnect(id); if (r?.error) notify(r.error, true); return; }
  try { await persist(); } catch { return; }
  n.state = 'connecting'; render();
  const result = await api.connect({ id, password: passwords.get(id) || '' }); passwords.delete(id);
  if (result?.error) { n.state = 'disconnected'; addMessage(id, '*', { event: true, error: true, text: result.error }); notify(result.error, true); render(); }
}
function openJoin() {
  if (!active || network(active.id).state !== 'connected') { notify('Conecta una red antes de entrar en una sala.', true); return; }
  $('join-channel').value = ''; $('join-error').textContent = ''; $('join-dialog').showModal(); $('join-channel').focus();
}
function info(title, lines) {
  $('info-title').textContent = title; $('info-content').replaceChildren();
  for (const line of lines) $('info-content').append(el('p', 'info-lines', line));
  if(title==='DreamsIRC Windows'){const logo=el('img','about-logo');logo.src='assets/logo.png';logo.alt='DreamsIRC Windows';$('info-content').prepend(logo,el('h2','about-credit','By DramatiiK Dreams'));}
  $('info-dialog').showModal();
}
const actions = {
  'add-network': () => openNetwork(), settings: () => openSettings('appearance'), networks: () => openSettings(),
  'toggle-users': () => togglePanel('showUsers'),
  'toggle-privates': () => togglePanel('showPrivates'),
  server: () => { if (active) choose(active.id,'*'); },
  'search-messages': () => { $('chat-search').hidden = !$('chat-search').hidden; if (!$('chat-search').hidden) $('message-search').focus(); else { $('message-search').value = ''; renderMessages(); } },
  latest: () => goLatest(),
  'first-unread': () => goFirstUnread(),
  connection: () => toggleConnection(), join: () => openJoin(),
  logs: async () => { const r = await api.logs(); if (r?.error) notify(r.error, true); }, quit: () => api.quit(),
  help: () => info('Comandos y atajos', ['/join #sala · /part · /nick apodo · /me acción', '/msg apodo mensaje · /whois apodo · /topic texto · /quit', 'Para enviar un mensaje que empieza por /, escribe // al principio.', 'Ctrl+N: nueva red · Ctrl+J: entrar en sala · Ctrl+U: ocultar usuarios · Ctrl+,: configuración.', 'Las salas y privados se abren desde el árbol izquierdo. Arrastra el borde izquierdo de la conversación para ajustar la barra lateral.']),
  about: () => info('DreamsIRC Windows', ['Versión ' + (appVersion) + ' · Cliente IRC para Windows.', 'Cliente de escritorio con IRCv3, autenticación SASL, historial opcional, DCC, cifrado y scripts .hex.', 'Las funciones dependen de las capacidades de cada servidor. Revisa Herramientas para configurarlas.'])
};
document.addEventListener('click', event => {
  const button = event.target.closest('[data-action]');
  if (button) { for (const menu of document.querySelectorAll('.menu[open]')) menu.open = false; Promise.resolve(actions[button.dataset.action]?.()).catch(e => notify(e.message, true)); }
  const close = event.target.closest('[data-close]'); if (close) $(close.dataset.close).close();
  const section = event.target.closest('[data-section]'); if (section) openSettings(section.dataset.section);
  if (!event.target.closest('.menu')) for (const menu of document.querySelectorAll('.menu[open]')) menu.open = false;
});
document.querySelectorAll('.menu').forEach(menu => menu.addEventListener('toggle', () => { if (menu.open) for (const other of document.querySelectorAll('.menu')) if (other !== menu) other.open = false; }));
$('network-form').addEventListener('submit', async event => {
  event.preventDefault(); const host = $('profile-host').value.trim(), nick = $('profile-nick').value.trim();
  if (!host || /[\s\0\r\n,]/.test(host) || !/^[^\s\0\r\n:,]+$/.test(nick)) { $('network-error').textContent = 'Revisa el servidor y el apodo: no pueden contener espacios ni dos puntos.'; return; }
  const channels = [...new Set($('profile-channels').value.trim().split(/[\s,]+/).filter(Boolean))];
  if (channels.some(c => !/^[#&+!][^\s:,]+$/.test(c)) || channels.length > 30) { $('network-error').textContent = 'Introduce hasta 30 salas, empezando por #, &, + o !.'; return; }
  if (!$('profile-id').value && config.profiles.length >= 30) { $('network-error').textContent = 'Esta versión admite hasta 30 redes.'; return; }
  const id = $('profile-id').value || crypto.randomUUID();
  const p = { ...profile(id), id, name: $('profile-name').value.trim() || host, host, port: Number($('profile-port').value), nick, tls: $('profile-tls').checked, channels,username:$("profile-username").value.trim()||nick,realName:$("profile-realName").value.replace(/\r?\n/g,' '),alternateNick:$('profile-alternateNick').value.trim()||nick+'_',photoUrl:$('profile-photoUrl').value.trim(),photo:editingPhoto,publishPhoto:$('profile-publishPhoto').checked,commandDelay:Number($("profile-commandDelay").value),commands:[],ownNickColor:$('profile-ownNickColor').value,textColor:$('profile-customText').checked?$('profile-textColor').value:undefined,textStyle:$('profile-customText').checked?$('profile-textStyle').value:undefined };
  const previousProfiles=[...config.profiles];
  const previous = config.profiles.findIndex(p => p.id === id); if (previous < 0) config.profiles.push(p); else config.profiles[previous] = p;
  const password = $('profile-password').value;
  try { const commands=$('profile-commands').value.split(/\r?\n/).map(s=>s.trim()).filter(Boolean);if(api.advanced){const r=await api.advanced('network.commands.save',{network:id,commands});if(r.error)throw new Error(r.error);p.commands=r.publicCommands||[];}else p.commands=commands;await persist(); } catch (e) { config.profiles=previousProfiles;$('network-error').textContent = e.message; return; }
  window.resetDreamsAvatars?.();if(api.advanced){try{const r=await api.advanced('identity.publish',{network:id});if(r?.error)notify(r.error,true);else if(r?.unsupported)notify('Esta red no admite publicar fotos mediante METADATA.');}catch(e){notify(e.message,true);}}if (password) passwords.set(id, password); $('profile-password').value = '';
  if (network(id).state === 'disconnected') network(id).nick = nick;
  $('network-dialog').close(); choose(id, previous>=0&&active?.id===id?active.target:'*'); if ($('settings-dialog').open) renderProfiles();
  if (event.submitter?.value === 'connect') { if (network(id).state === 'disconnected') await toggleConnection(id); else notify('Red guardada. Desconecta y vuelve a conectar para aplicar los cambios.'); }
});
$('profile-tls').addEventListener('change', () => { const p = $('profile-port'); if (p.value === '6697' || p.value === '6667') p.value = $('profile-tls').checked ? '6697' : '6667'; });
$('network-dialog').addEventListener('close', () => { $('profile-password').value = ''; });
$('join-form').addEventListener('submit', async event => {
  event.preventDefault(); if (!active) return;
  let target = $('join-channel').value.trim(); if (!/^[#&+!]/.test(target)) target = '#' + target;
  const result = await api.send({ id: active.id, target: '*', text: '/join ' + target });
  if (result?.error) { $('join-error').textContent = result.error; return; }
  $('join-dialog').close(); // Wait for the server's JOIN before showing a joined room.
});
let sendPlainOnce=false;
$('composer').addEventListener('submit', async event => {
  const plain=sendPlainOnce;sendPlainOnce=false;
  event.preventDefault(); if (!active) return;
  const id = active.id, target = active.target, c = selected(), text = $('message-input').value;
  if (!text.trim()) return;
  if (text.trim() === '/markread') { c.unread = 0; c.mentions = 0; c.firstUnreadId = null; c.draft = ''; $('message-input').value = ''; render(); return; }
  const result = await api.send({ id,target,text:plain?DreamsFormatting.plain(text):composeText(text) });
  if (result?.error) notify(result.error,true);
  else {
    c.history.push(text); if (c.history.length > 100) c.history.shift(); c.historyIndex = -1;
    if (c.draft === text) c.draft = '';
    if (active?.id === id && fold(active.target) === fold(target) && $('message-input').value === text) { $('message-input').value = ''; c.draft = ''; previewFormat(); }
  }
});
$('message-input').addEventListener('input',() => { if (selected()) selected().draft = $('message-input').value; previewFormat(); });
$('message-input').addEventListener('keydown', e => {
  const c = selected(); if (!c || e.isComposing) return;
  if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); sendPlainOnce=e.ctrlKey; $('composer').requestSubmit(); }
  else if (['ArrowUp','ArrowDown'].includes(e.key) && (e.ctrlKey || !e.target.value || c.historyIndex >= 0) && c.history.length) {
    e.preventDefault(); if (c.historyIndex < 0) c.historyDraft = e.target.value;
    c.historyIndex = e.key === 'ArrowUp' ? Math.min(c.history.length-1,c.historyIndex + 1) : Math.max(-1,c.historyIndex - 1);
    e.target.value = c.historyIndex < 0 ? c.historyDraft || '' : c.history[c.history.length - 1 - c.historyIndex]; c.draft = e.target.value; previewFormat();
  }
});
$('search').addEventListener('input',renderSidebar); $('user-search').addEventListener('input',renderUsers);
$('network-select').onchange = e => { const id = e.target.value;if(id==='__add_network__'){e.target.value=[active?.id,selectedNetworkId,config.profiles[0]?.id].find(id=>profile(id))||'';openNetwork();return;} if(!profile(id))return;const n = network(id); const target = n.lastTarget && n.conversations.has(fold(n.lastTarget)) ? n.lastTarget : '*'; if (active) network(active.id).lastTarget = active.target; choose(id,target); };
$('private-sort').onchange = e => { config.settings.privateSort = e.target.value; renderSidebar(); persist().catch(() => {}); };
$('message-search').oninput = () => renderMessages();
$('settings-search').oninput = filterSettings;
$('new-messages').onclick = goLatest;
$('messages').addEventListener('scroll',() => {
  const list = $('messages'), c = selected(); if (!c || $('message-search').value) return;
  c.scrollTop = list.scrollTop; c.follow = list.scrollHeight - list.scrollTop - list.clientHeight < 70;
  if (c.follow) { c.unread = 0; c.mentions = 0; $('new-messages').hidden = true; }
});
for (const key of ['compact','timestamps','showPrivates','showUsers','usersCollapsed','showTopic','showEvents','eventShowHost','autoScroll']) $('setting-' + key).onchange = () => { config.settings[key] = $('setting-' + key).checked;if(key==='showUsers'&&selected())delete selected().showUsers;applySettings(); render(); persist().catch(() => {}); };
for (const [id,key,numeric] of [['font','fontSize',true],['fontFamily','fontFamily',false],['ownNickColor','ownNickColor',false],['sidebar','sidebarWidth',true],['usersWidth','usersWidth',true]]) {
  const node = $('setting-' + id); node.oninput = () => { config.settings[key] = numeric ? Number(node.value) : node.value; applySettings(); };
  node.onchange = () => { config.settings[key] = numeric ? Number(node.value) : node.value; applySettings(); persist().catch(() => {}); };
}
for (const [id,key,min,max,pointer] of [['sidebar-resizer','sidebarWidth',50,420,e => e.clientX],['users-resizer','usersWidth',48,360,e => ($('users-resizer').closest('.mdi-window')?.getBoundingClientRect().right||innerWidth)-e.clientX]]) DreamsDesktop.bindResizer($(id),{ min,max,read:() => key==='sidebarWidth'?$('private-panel').getBoundingClientRect().width:config.settings[key],write:v => { config.settings[key] = v; },apply:applySettings,save:() => persist().catch(() => {}),fromPointer:pointer });
let resizeFrame;window.addEventListener('resize',()=>{if(resizeFrame)return;resizeFrame=requestAnimationFrame(()=>{resizeFrame=null;applySettings();});});
document.addEventListener('keydown',e => {
  if (e.ctrlKey && e.key.toLowerCase() === 'c' && selectedMessages.size && !document.getSelection()?.toString() && !['INPUT','TEXTAREA'].includes(document.activeElement.tagName)) { e.preventDefault(); copyMessages(); return; }
  if (!e.ctrlKey || e.altKey) return;
  if(['+','=','-'].includes(e.key)||['NumpadAdd','NumpadSubtract'].includes(e.code)){e.preventDefault();e.stopPropagation();const delta=e.key==='-'||e.code==='NumpadSubtract'?-1:1;const next=Math.max(11,Math.min(24,(config.settings.fontSize||14)+delta));if(next===(config.settings.fontSize||14))return;config.settings.fontSize=next;applySettings();render(true);persist().catch(()=>{});return;}
  if (e.key === 'Tab' && active && !document.querySelector('dialog[open]')) { e.preventDefault(); cycleChannel(e.shiftKey ? -1 : 1); return; }
  const map = { n:'add-network',j:'join',u:'toggle-users',p:'toggle-privates',f:'search-messages',',':'settings' }, action = map[e.key.toLowerCase()];
  if (!action) return; e.preventDefault(); if (document.querySelector('dialog[open]') && e.key !== ',') return;
  Promise.resolve(actions[action]()).catch(error => notify(error.message,true));
});
$('room-tabs').addEventListener('keydown',e => { if (['ArrowLeft','ArrowRight'].includes(e.key) && e.target.getAttribute('role') === 'tab') { e.preventDefault(); cycleChannel(e.key === 'ArrowLeft' ? -1 : 1); $('room-tabs [aria-selected=true]')?.focus(); } });
$('contacts-collapse').onclick=()=>{config.settings.usersCollapsed=!config.settings.usersCollapsed;applySettings();render();persist().catch(()=>{});};
api.onEvent(event => {
  if (!profile(event.id)) return;
  if(['user-state','user-profile','identity-observation','protocol','script-raw'].includes(event.type))return;
  const n = network(event.id), id = event.id;
  if(event.type==='join-request'){n.closedRooms?.delete(fold(event.target));return;}
  if(n.closedRooms?.has(fold(event.target||''))&&['message','users','topic','modes','channel','room-event','clones'].includes(event.type))return;
  switch (event.type) {
    case 'status':
      n.state = event.state; if (event.nick) n.nick = event.nick; if (event.connection) n.connection = event.connection;
      addMessage(id, '*', { event: true,statusCategory:'connection', text: event.text,time:event.time||new Date().toISOString(),statusEventId:event.statusEventId });
      if(event.state==='disconnected'){n.ircOper=false;n.privatePresence={};n.deliveryStates=new Map();}
      if(event.state==='connected'&&!active&&id===(selectedNetworkId||config.profiles[0]?.id))choose(id,'*',false);
      if (event.state === 'disconnected') {captureConversation();for(const c of n.conversations.values())if(c.kind==='channel'){c.joined=false;c.users=[];}persist().catch(()=>{});}
      break;
    case 'connection-error': addMessage(id,'*',{event:true,error:true,critical:true,statusCategory:'errors',code:event.code,text:event.text,time:event.time||new Date().toISOString(),statusEventId:event.statusEventId});notify(event.text,true);break;
    case 'problem': addMessage(id, '*', { event: true, error: true, critical:event.historyFailure===true, text: event.text,time:event.time||new Date().toISOString(),statusEventId:event.statusEventId }); notify(event.text, true); break;
    case 'server': addMessage(id,event.target||'*',{event:true,statusCategory:event.error?'errors':event.whois?'queries':event.code?'commands':'server',code:event.code,text:event.text,error:event.error,time:event.time||new Date().toISOString(),statusEventId:event.statusEventId}); break;
    case 'notice-log': addMessage(id,'*notices*',event);break;
    case 'notify-host-update': {const c=n.conversations.get(fold('*notify*'));if(c)for(const message of c.messages)if(message.presenceKey===event.presenceKey)message.text=message.text.replace(' (host no disponible)',event.address);lastMessageView='';break;}
    case 'notify-log': addMessage(id,'*notify*',{...event,event:true,eventType:'notify',activity:true});scheduleMessagePaint();return;
    case 'query': conversation(id,event.target);if(event.whois)window.openDreamsWhois?.(id,event.whois,{request:false});break;
    case 'modes': conversation(id,event.target).modes = event.text; break;
    case 'presence': {
      n.privatePresence||={};const nick=event.currentNick||event.nick,key=fold(nick),c=n.conversations.get(key);if(c?.kind!=='private')break;const previous=n.privatePresence[key];n.privatePresence[key]=event.online;
      if(!event.initial&&!event.renamed&&previous!==event.online){const c=n.conversations.get(key);if(c?.kind==='private')addMessage(id,c.name,{event:true,eventType:'presence',time:event.time,text:nick+(event.online?' volvió a conectarse':' se desconectó')});}
      break;
    }
    case 'delivery': {if(typeof event.clientId!=='string')break;n.deliveryStates||=new Map();n.deliveryStates.set(event.clientId,event);if(n.deliveryStates.size>256)n.deliveryStates.delete(n.deliveryStates.keys().next().value);for(const c of n.conversations.values())for(const m of c.messages)if(m.clientId===event.clientId){applyDelivery(m,event);c.revision=(c.revision||0)+1;}lastMessageView='';break;}
    case 'message': addMessage(id, event.target && event.target !== '*' ? event.target : '*', event);scheduleMessagePaint();return;
    case 'users': {const c=conversation(id,event.target),ownStatus=users=>statusPrefix(users.find(user=>fold(bareNick(user,n))===fold(n.nick))||'',n),before=ownStatus(c.users);if(event.prefixes)n.prefixes=event.prefixes;if(event.prefixModes)n.prefixModes=event.prefixModes;c.users=event.users.map(user=>statusPrefix(user,n)+bareNick(user,n));if(before!==ownStatus(c.users))scheduleRender();else scheduleRosterRender(id,event.target);return;}
    case 'oper-state':n.ircOper=event.oper;break;
    case 'topic': conversation(id, event.target).topic = event.text; break;
    case 'channel': {
      if (!n.conversations.has(fold(event.target)) && event.action !== 'join') break;
      const c = conversation(id, event.target);
      if (event.own) { c.joined = event.action === 'join'; if (!c.joined) c.users = []; }
      const verb = { join: 'ha entrado en la sala', part: 'ha salido de la sala', quit: 'se ha desconectado', kick: 'ha sido expulsado' }[event.action];
      addMessage(id, event.target, { event: true,eventType:event.action,nick:event.nick,ident:event.ident||'',host:event.host||'',reason:(event.by?'Por '+event.by+' · ':'')+(event.reason||''),own:event.own, activity:config.settings.highlightEvents!==false, text: event.nick + ' ' + verb });
      if (event.own && event.action === 'join') choose(id,event.target,false);
      if(!event.own){scheduleRoomActivity();return;}
      break;
    }
    case 'room-event':addMessage(id,event.target,{event:true,text:event.text,eventType:event.eventType||'sanction',activity:config.settings.highlightEvents!==false});scheduleRoomActivity();return;
    case 'clones': addMessage(id,event.target,{event:true,eventType:'clones',nicks:event.nicks,host:event.host,activity:config.settings.showClones!==false&&config.settings.highlightEvents!==false,text:'Posibles clones (mismo host): '+event.nicks.join(', ')});scheduleRoomActivity();return;
    case 'nick': {
      for(const c of n.conversations.values())if(c.kind==='channel'&&((event.targets||[]).some(t=>fold(t)===fold(c.name))||c.users.some(u=>[fold(event.old),fold(event.nick)].includes(fold(bareNick(u,n))))))addMessage(id,c.name,{event:true,eventType:'nick',oldNick:event.old,nick:event.nick,own:event.own,activity:config.settings.highlightEvents!==false,text:event.old+' → '+event.nick+' cambió de nick'});
      if (event.own) n.nick = event.nick;
      for(const c of n.conversations.values())if(c.users.length<=80)c.users=c.users.map(user=>fold(bareNick(user,n))===fold(event.old)?statusPrefix(user,n)+event.nick:user);
      if(fold(event.old)!==fold(event.nick)&&n.userStates?.[fold(event.old)]){n.userStates[fold(event.nick)]=n.userStates[fold(event.old)];delete n.userStates[fold(event.old)];}
      if(n.avatars){const photo=n.avatars[fold(event.old)];delete n.avatars[fold(event.old)];delete n.avatars[fold(event.nick)];if(photo&&n.userStates?.[fold(event.nick)]?.account)n.avatars[fold(event.nick)]=photo;n.avatarRevision=(n.avatarRevision||0)+1;}
      const old = n.conversations.get(fold(event.old));
      if (old && !/^[#&+!]/.test(old.name)) {
        const existing = n.conversations.get(fold(event.nick)); n.conversations.delete(fold(event.old));
        old.name = event.nick;
        if (existing && existing !== old) { old.messages = [...old.messages, ...existing.messages].sort((a,b) => a.time.localeCompare(b.time)).slice(-600); old.unread += existing.unread; }
        n.conversations.set(fold(event.nick), old);
        if (active?.id === id && fold(active.target) === fold(event.old)) active.target = event.nick;
      }
      if(!event.own&&!old){scheduleRoomActivity();return;}
      break;
    }
  }
  scheduleRender();
  if ($('settings-dialog').open) renderProfiles();
});
(async () => {
  try {
    const result = await api.load(); if (result.error) throw new Error(result.error);
    config = { configRevision:result.configRevision, profiles:result.profiles, settings: { fontSize:14,sidebarWidth:240,usersWidth:192,showPrivates:true,showUsers:true,showTopic:true,timestamps:true,showEvents:true,compact:false,autoScroll:true,fontFamily:'Segoe UI',lineHeight:1.65,messageSpacing:9,ownNickColor:'#c0adf1',privateSort:'manual',...result.settings } };
    workspace = new DreamsWorkspace.Workspace(config.profiles,{}); networks = workspace.networks; active = null;workspace.active=null;selectedNetworkId=config.profiles[0]?.id||null;
    appVersion = (result.version || '3.9.0').replace(/^(\d+\.\d+)\.0$/, '$1');
    if (active) $('message-input').value = selected().draft;
    const ready=()=>{try{applySettings();previewFormat();render();window.dreamsUIReady=true;api.ready?.().catch(error=>notify(error.message,true));}catch(error){notify('No se pudo iniciar la interfaz: '+error.message,true);}};
    if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',ready,{once:true});else ready();
    if (result.warnings?.length) notify(result.warnings.join(' '), true);
  } catch (error) { notify('No se pudo iniciar la interfaz: ' + error.message, true); }
})();
