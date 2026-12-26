'use strict';
// Clipboard HTML is converted to IRC text; only our own renderer creates live DOM.
window.DreamsTopicCodes = {
 encode: text => String(text).replace(/\\/g, '\\\\').replace(/[\x02-\x04\x0f\x11\x16\x1d-\x1f]/g, c => '\\x' + c.charCodeAt(0).toString(16).padStart(2, '0')),
 decode: text => String(text).replace(/\\(\\|x(?:02|03|04|0f|11|16|1d|1e|1f))/gi, (_, code) => code === '\\' ? '\\' : String.fromCharCode(parseInt(code.slice(1), 16))).replace(/[\r\n]+/g, ' ').replace(/[\x00\x01\x05-\x0e\x10\x12-\x15\x17-\x1c\x7f]/g, ''),
};
window.createDreamsTopicEditor = () => {
 const node = document.createElement('div');
 node.className = 'room-topic-editor realname-editor';
 node.contentEditable = 'true';
 node.setAttribute('role', 'textbox');
 node.setAttribute('aria-multiline', 'false');
 let range = null;
 const sourceSnapshots=new Map();
 function rememberSource(text){sourceSnapshots.set(node.innerHTML,text);if(sourceSnapshots.size>64)sourceSnapshots.delete(sourceSnapshots.keys().next().value);}
 const clean = text => String(text).replace(/[\r\n]+/g, ' ').replace(/[\x00\x01\x05-\x0e\x10\x12-\x15\x17-\x1c\x7f]/g, '');
 function colorIndex(value) {
  if (!value || value === 'transparent' || value === 'rgba(0, 0, 0, 0)') return -1;
  const probe = document.createElement('span');
  probe.style.color = value;
  const normalized = probe.style.color;
  if (!normalized) return -1;
  const exact = DreamsFormatting.colors.findIndex(c => { probe.style.color = c; return probe.style.color === normalized; });
  if (exact >= 0) return exact;
  const rgb = normalized.match(/^rgba?\((\d+),\s*(\d+),\s*(\d+)/)?.slice(1, 4).map(Number);
  if (!rgb) return -1;
  return DreamsFormatting.colors.slice(0, 16).map((c, i) => ({ i, distance: [1, 3, 5].reduce((sum, k, j) => sum + (parseInt(c.slice(k, k + 2), 16) - rgb[j]) ** 2, 0) })).sort((a, b) => a.distance - b.distance)[0].i;
 }
 function serialize(root) {
  let out = '',last={fg:-1,bg:-1},pendingBreak=false;
  const toggles=[['bold','\x02'],['italic','\x1d'],['underline','\x1f'],['strike','\x1e'],['mono','\x11'],['inverse','\x16']];
  function walk(n, inherited = {}) {
   if (n.nodeType === Node.TEXT_NODE) {
    const text = clean(n.textContent);
    if (!text) return;
    if(pendingBreak&&out&&!/\s$/.test(out)&&!/^\s/.test(text))out+=' ';pendingBreak=false;
    const next={fg:colorIndex(inherited.color),bg:colorIndex(inherited.background)};
    if(next.bg>=0&&next.fg<0)next.fg=1;
    let colorCode='';
    if(next.fg!==last.fg||next.bg!==last.bg){
      if(next.fg<0&&next.bg<0){
        if(/^\d/.test(text)){out+='\x0f';last={fg:-1,bg:-1};}else colorCode='\x03';
      }else colorCode=(last.bg>=0&&next.bg<0?'\x03':'')+'\x03'+String(next.fg).padStart(2,'0')+(next.bg>=0?','+String(next.bg).padStart(2,'0'):'');
    }
    for(const [key,control]of toggles){next[key]=!!inherited[key];if(next[key]!==!!last[key])out+=control;}
    out+=colorCode;
    // A literal comma+digit must not be consumed as an IRC background color.
    if(next.bg<0&&next.fg>=0&&/^,\d/.test(text)&&/\x03\d{2}$/.test(out))out+='\x02\x02';
    last=next;out+=text;
    return;
   }
   if (n.nodeType !== Node.ELEMENT_NODE && n.nodeType !== Node.DOCUMENT_FRAGMENT_NODE) return;
   if (['SCRIPT','STYLE','IFRAME','OBJECT','SVG','MATH','IMG','VIDEO','AUDIO'].includes(n.tagName)) return;
   if (n.tagName === 'BR') { out += ' ';pendingBreak=false;return; }
   const state = { ...inherited }, s = n.style, tag = n.tagName;
   const block=n!==root&&['DIV','P','LI'].includes(tag);if(block&&out)pendingBreak=true;
   if (s) {
    if (['B','STRONG'].includes(tag) || ['bold','bolder'].includes(s.fontWeight) || Number(s.fontWeight) >= 600) state.bold = true;
    if (['I','EM'].includes(tag) || s.fontStyle === 'italic') state.italic = true;
    if (tag === 'U' || s.textDecoration.includes('underline')) state.underline = true;
    if (['S','STRIKE','DEL'].includes(tag) || s.textDecoration.includes('line-through')) state.strike = true;
    if (s.fontFamily.includes('monospace')) state.mono = true;
    if (s.filter === 'invert(1)') state.inverse = true;
    if (['normal','400'].includes(s.fontWeight)) state.bold = false;
    if (s.fontStyle === 'normal') state.italic = false;
    if (s.textDecoration === 'none') { state.underline = false; state.strike = false; }
    if (tag === 'FONT' && n.getAttribute('color')) state.color = n.getAttribute('color');
    if (s.color) state.color = s.color;
    if (s.backgroundColor) state.background = s.backgroundColor;
   }
   for (const child of n.childNodes) walk(child, state);
   if(block)pendingBreak=true;
  }
  walk(root);
  return out;
 }
 Object.defineProperty(node, 'value', { get: () => sourceSnapshots.has(node.innerHTML)?sourceSnapshots.get(node.innerHTML):serialize(node), set: text => { const original=clean(text);if(node.value===original)return;DreamsFormatting.render(node,original);rememberSource(original);range=null; } });
 node.select = () => { node.focus(); const r = document.createRange(); r.selectNodeContents(node); const selection = getSelection(); selection.removeAllRanges(); selection.addRange(r); range = r.cloneRange(); };
 document.addEventListener('selectionchange', () => { const s = getSelection(); if (s.rangeCount && node.contains(s.anchorNode) && node.contains(s.focusNode)) range = s.getRangeAt(0).cloneRange(); });
 node.format = (command, value) => { node.focus(); if (range && node.contains(range.commonAncestorContainer)) { const selection = getSelection(); selection.removeAllRanges(); selection.addRange(range); } document.execCommand(command, false, value); node.dispatchEvent(new Event('input', { bubbles: true })); };
 node.onkeydown = e => { if (e.key === 'Enter') e.preventDefault(); };
 node.onpaste = e => {
  e.preventDefault();
  const exact=e.clipboardData.getData('application/x-hexdreams-topic');
  let text = clean(exact||e.clipboardData.getData('text/plain'));
  const html = e.clipboardData.getData('text/html');
  if (!exact && html && !/[\x02-\x04\x0f\x11\x16\x1d-\x1f]/.test(text)) {
   const template = document.createElement('template'); template.innerHTML = html;
   const formatted = serialize(template.content);
   if (formatted) text = formatted;
  }
  const selection=getSelection(),selected=selection.rangeCount?selection.getRangeAt(0):null;
  const fragment = document.createElement('div'); fragment.className = 'realname-editor';
  DreamsFormatting.render(fragment, text);
  if(!node.textContent||selected&&node.contains(selected.startContainer)&&node.contains(selected.endContainer)&&selected.toString()===node.textContent){
    if(node.contentEditable!=='true')return;
    node.focus();const all=document.createRange();all.selectNodeContents(node);selection.removeAllRanges();selection.addRange(all);
    if(document.execCommand('insertHTML',false,fragment.innerHTML))rememberSource(text);else node.value=text;
    if(selection.rangeCount)range=selection.getRangeAt(0).cloneRange();node.dispatchEvent(new Event('input',{bubbles:true}));return;
  }
  node.format('insertHTML', fragment.innerHTML);
 };
 node.addEventListener('drop', e => e.preventDefault());
 return node;
};

// Full topic copies keep the original IRC payload alongside ordinary clipboard text/HTML.
document.addEventListener('copy',event=>{
 const selection=getSelection();if(!event.clipboardData||!selection?.rangeCount)return;
 const range=selection.getRangeAt(0),start=range.startContainer.nodeType===Node.ELEMENT_NODE?range.startContainer:range.startContainer.parentElement,topic=start?.closest('#conversation-subtitle,.mdi-topic-text,.room-topic-editor');
 if(!topic||!topic.contains(range.endContainer)||!selection.toString()||selection.toString()!==topic.textContent)return;
 const raw=topic.classList.contains('room-topic-editor')?topic.value:topic.dataset.ircTopic;if(!raw)return;
 const fragment=document.createElement('div');fragment.append(range.cloneContents());event.preventDefault();event.clipboardData.setData('application/x-hexdreams-topic',raw);event.clipboardData.setData('text/plain',selection.toString());event.clipboardData.setData('text/html',fragment.innerHTML);
});
