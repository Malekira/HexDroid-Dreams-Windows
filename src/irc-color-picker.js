'use strict';
(()=>{
 function open({label='Paleta de colores IRC',value='',onSelect,returnFocus}){
  const picker=document.createElement('dialog');picker.className='irc-color-picker';picker.setAttribute('aria-label',label);
  DreamsFormatting.colors.slice(0,16).forEach((color,index)=>{const button=document.createElement('button');button.type='button';button.style.backgroundColor=color;button.setAttribute('aria-label','Color IRC '+String(index).padStart(2,'0'));button.title=button.getAttribute('aria-label');button.setAttribute('aria-pressed',String(String(value).toLowerCase()===color));button.onclick=()=>{picker.close();onSelect(color,index);};picker.append(button);});
  picker.addEventListener('close',()=>{picker.remove();if(returnFocus?.isConnected)returnFocus.focus();});picker.addEventListener('click',e=>{if(e.target===picker)picker.close();});document.body.append(picker);picker.showModal();(picker.querySelector('[aria-pressed="true"]')||picker.firstChild).focus();return picker;
 }
 window.DreamsIrcColorPicker={open};
 const selector='input[data-irc-color], #setting-ownNickColor, #profile-ownNickColor, #profile-textColor';
 document.addEventListener('click',event=>{const input=event.target.closest(selector);if(!input||input.disabled)return;event.preventDefault();open({value:input.value,returnFocus:input,onSelect:color=>{input.value=color;input.dispatchEvent(new Event('input',{bubbles:true}));input.dispatchEvent(new Event('change',{bubbles:true}));}});},true);
})();
