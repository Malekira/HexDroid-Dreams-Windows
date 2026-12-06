'use strict';
const fold=s=>String(s||'').toLowerCase().replace(/[\[\]\\^]/g,c=>({'[':'{',']':'}','\\':'|','^':'~'})[c]);
const codes={TOPIC:[331,332,333],MODE:[221,324,329],WHOWAS:[314,312,369,406],TIME:[391],VERSION:[351],ADMIN:[256,257,258,259],INFO:[371,374],MOTD:[375,372,376,422],LUSERS:[251,252,253,254,255,265,266],USERS:[392,393,394,395,446],LINKS:[364,365],STATS:[210,211,212,213,214,215,216,217,218,219,240,241,242,243,244,249],TRACE:[200,201,202,203,204,205,206,207,208,209,262],USERHOST:[302],ISON:[303],HELP:[704,705,706],MAP:[6,7,15,16,17],LIST:[321,322,323],NAMES:[353,366],MONITOR:[732,733,734],METADATA:[760,761,762,764,765,766,767,768,769],OPER:[381,491],AWAY:[305,306],KNOCK:[710,711,712,713,714],REHASH:[382]};
const ends=new Set([221,329,331,333,369,406,391,351,259,374,376,422,266,395,446,365,219,262,302,303,706,7,17,323,366,733,734,762,769,381,491,305,306,711,714,382]);
class CommandReplies{
 constructor(){this.rows=[];}
 clear(){this.rows=[];}
 add(line,target){if(target!=='*consultas*')return;const [verb,...args]=line.replace(/^@[^ ]+ /,'').trim().split(/ +/);if(['WHO','WHOIS'].includes(verb.toUpperCase()))return;this.rows=this.rows.filter(r=>Date.now()-r.time<30000);this.rows.push({verb:verb.toUpperCase(),args,target,time:Date.now()});if(this.rows.length>100)this.rows.shift();}
 reply(m){this.rows=this.rows.filter(r=>Date.now()-r.time<30000);const code=Number(m.command);if(m.command==='PONG'){const i=this.rows.findIndex(r=>r.verb==='PING');return i<0?null:this.rows.splice(i,1)[0].target;}if(!/^\d{3}$/.test(m.command))return null;let at=this.rows.findIndex(r=>(codes[r.verb]||[]).includes(code)&&(['TOPIC','MODE'].includes(r.verb)&&r.args[0]?fold(r.args[0])===fold(m.params[1]):r.verb==='WHOWAS'?fold(r.args[0])===fold(m.params[1]):r.verb==='NAMES'&&r.args[0]?r.args[0].split(',').some(n=>fold(n)===fold(m.params[code===353?2:1])):true));if(at<0&&code>=400)at=this.rows.findIndex(r=>fold(r.verb)===fold(m.params[1])||r.args.length&&fold(r.args[0])===fold(m.params[1]));if(at<0)return null;const r=this.rows[at];if(ends.has(code)||code>=400)this.rows.splice(at,1);return r.target;}
}
module.exports={CommandReplies};
