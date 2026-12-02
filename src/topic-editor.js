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
  let out = '', last = '';
  function walk(n, inherited = {}) {
   if (n.nodeType === Node.TEXT_NODE) {
    const text = clean(n.textContent);
    if (!text) return;
    let code = '';
    for (const [key, control] of [['bold','\x02'],['italic','\x1d'],['underline','\x1f'],['strike','\x1e'],['mono','\x11'],['inverse','\x16']]) if (inherited[key]) code += control;
    const fg = colorIndex(inherited.color), bg = colorIndex(inherited.background);
    if (fg >= 0 || bg >= 0) code += '\x03' + String(fg >= 0 ? fg : 1).padStart(2, '0') + (bg >= 0 ? ',' + String(bg).padStart(2, '0') : '');
    if (code !== last) { out += (last ? '\x0f' : '') + code; last = code; }
    out += text;
    return;
   }
   if (n.nodeType !== Node.ELEMENT_NODE && n.nodeType !== Node.DOCUMENT_FRAGMENT_NODE) return;
   if (['SCRIPT','STYLE','IFRAME','OBJECT','SVG','MATH','IMG','VIDEO','AUDIO'].includes(n.tagName)) return;
   if (n.tagName === 'BR') { out += ' '; return; }
   const state = { ...inherited }, s = n.style, tag = n.tagName;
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
   if (n !== root && ['DIV','P','LI'].includes(tag)) out += ' ';
  }
  walk(root);
  return out + (last ? '\x0f' : '');
 }
 Object.defineProperty(node, 'value', { get: () => serialize(node), set: text => { DreamsFormatting.render(node, clean(text)); range = null; } });
 node.select = () => { node.focus(); const r = document.createRange(); r.selectNodeContents(node); const selection = getSelection(); selection.removeAllRanges(); selection.addRange(r); range = r.cloneRange(); };
 document.addEventListener('selectionchange', () => { const s = getSelection(); if (s.rangeCount && node.contains(s.anchorNode) && node.contains(s.focusNode)) range = s.getRangeAt(0).cloneRange(); });
 node.format = (command, value) => { node.focus(); if (range && node.contains(range.commonAncestorContainer)) { const selection = getSelection(); selection.removeAllRanges(); selection.addRange(range); } document.execCommand(command, false, value); node.dispatchEvent(new Event('input', { bubbles: true })); };
 node.onkeydown = e => { if (e.key === 'Enter') e.preventDefault(); };
 node.onpaste = e => {
  e.preventDefault();
  let text = clean(e.clipboardData.getData('text/plain'));
  const html = e.clipboardData.getData('text/html');
  if (html && !/[\x02-\x04\x0f\x11\x16\x1d-\x1f]/.test(text)) {
   const template = document.createElement('template'); template.innerHTML = html;
   const formatted = serialize(template.content);
   if (formatted) text = formatted;
  }
  const fragment = document.createElement('div'); fragment.className = 'realname-editor';
  DreamsFormatting.render(fragment, text);
  node.format('insertHTML', fragment.innerHTML);
 };
 node.addEventListener('drop', e => e.preventDefault());
 return node;
};
