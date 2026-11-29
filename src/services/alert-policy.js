'use strict';
const {fold}=require('../irc');
const SERVICES=['Chan','Nick','ChanServ','NickServ','MemoServ','OperServ','HostServ','BotServ','HelpServ'];
function botNotice(settings,data,client){return data.notice===true&&settings.ignoreBotNotices!==false&&(data.bot===true||client?.userStates?.get(fold(data.nick||''))?.bot===true||[...SERVICES,...(settings.noticeBotNicks||[])].some(n=>fold(n)===fold(data.nick||'')));}
function popup(settings,kind){if(settings.systemAlerts===false)return false;return kind==='private'?settings.popupPrivates===true:settings[{invite:'popupInvites',mention:'popupMentions',notice:'popupNotices',online:'popupNotifyOnline',offline:'popupNotifyOffline',nick:'popupNotifyNick'}[kind]]!==false;}
module.exports={botNotice,popup};
