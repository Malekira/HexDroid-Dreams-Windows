'use strict';
const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('dreams', {
  advanced: (name, data) => ipcRenderer.invoke('advanced:action', name, data),
  update: name => ipcRenderer.invoke('app:update', name),
  ready: () => ipcRenderer.invoke('app:ready'),
  load: () => ipcRenderer.invoke('config:load'),
  save: data => ipcRenderer.invoke('config:save', data),
  connect: data => ipcRenderer.invoke('irc:connect', data),
  disconnect: id => ipcRenderer.invoke('irc:disconnect', id),
  send: data => ipcRenderer.invoke('irc:send', data),
  logs: () => ipcRenderer.invoke('app:logs'),
  quit: () => ipcRenderer.invoke('app:quit'),
  copy: text => ipcRenderer.invoke('app:copy', text),
  onEvents: callback => {const many=(_,events)=>callback(events),one=(_,event)=>callback([event]);ipcRenderer.on('irc:events',many);ipcRenderer.on('irc:event',one);return()=>{ipcRenderer.removeListener('irc:events',many);ipcRenderer.removeListener('irc:event',one);};},
  onEvent: callback => {const many=(_,events)=>{for(const event of events)callback(event);},one=(_,event)=>callback(event);ipcRenderer.on('irc:events',many);ipcRenderer.on('irc:event',one);return()=>{ipcRenderer.removeListener('irc:events',many);ipcRenderer.removeListener('irc:event',one);};}
});
