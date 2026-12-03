'use strict';
const {fold}=require('../irc');
// Track the real request order per query. A manual WHO can follow the automatic
// JOIN refresh before either reply arrives; only the latter must stay silent.
class WhoRequests{
 constructor(){this.rows=[];}
 clear(){this.rows=[];}
 add(query,target,internal=false,label=''){this.rows=this.rows.filter(r=>Date.now()-r.time<30000);this.rows.push({query:fold(query),target,internal,label,time:Date.now()});if(this.rows.length>100)this.rows.shift();}
 reply(m,batches){if(!['352','354','315'].includes(m.command))return null;this.rows=this.rows.filter(r=>Date.now()-r.time<30000);const p=m.params,label=m.tags?.label||(m.tags?.batch&&batches?.get(m.tags.batch)?.label),query=fold(p[m.command==='354'?2:1]||'');let at=label?this.rows.findIndex(r=>r.label===label):-1;if(at<0&&!label&&m.command!=='315')at=this.rows.findIndex(r=>!r.label&&!r.internal&&r.query===fold(p[5]||''));if(at<0&&!label)at=this.rows.findIndex(r=>!r.label&&r.query===query);if(at<0&&!label)at=this.rows.findIndex(r=>!r.label&&!r.internal&&(r.query==='0'||/[*?]/.test(r.query)));if(at<0&&!label&&m.command!=='315')at=this.rows.findIndex(r=>!r.label&&r.internal&&r.query===fold(p[5]||''));if(at<0)return null;const row=this.rows[at];if(m.command==='315')this.rows.splice(at,1);return{routineWho:row.internal,target:row.target};}
}
module.exports={WhoRequests};
