'use strict';
const fs=require('node:fs'),path=require('node:path');
class AvatarStore {
 constructor(directory){this.file=path.join(directory,'media-cache','avatars.sqlite');}
 open(){if(this.db)return;fs.mkdirSync(path.dirname(this.file),{recursive:true,mode:0o700});this.db=new(require('node:sqlite').DatabaseSync)(this.file);fs.chmodSync(this.file,0o600);this.db.exec('PRAGMA journal_mode=WAL; PRAGMA synchronous=NORMAL; CREATE TABLE IF NOT EXISTS avatars(key TEXT PRIMARY KEY,image TEXT,thumbnail INTEGER NOT NULL,negative INTEGER NOT NULL,expires INTEGER NOT NULL,etag TEXT,modified TEXT,updated INTEGER NOT NULL,bytes INTEGER NOT NULL)');if(!this.db.prepare('PRAGMA table_info(avatars)').all().some(c=>c.name==='bytes')){this.db.exec('ALTER TABLE avatars ADD COLUMN bytes INTEGER NOT NULL DEFAULT 0;UPDATE avatars SET bytes=LENGTH(CAST(image AS BLOB))');}this.read=this.db.prepare('SELECT * FROM avatars WHERE key=?');this.write=this.db.prepare('INSERT OR REPLACE INTO avatars VALUES(?,?,?,?,?,?,?,?,?)');}
 key(network,account,url){return JSON.stringify([network,require('../irc').fold(account),url]);}
 get(key,now=Date.now()){this.open();const row=this.read.get(key);return row?{...row,fresh:row.expires>now}:null;}
 put(key,{image=null,thumbnail=false,negative=false,etag='',modified='',ttl=900000},now=Date.now()){this.open();this.write.run(key,image,+thumbnail,+negative,now+ttl,etag,modified,now,Buffer.byteLength(image||''));let totals=this.db.prepare('SELECT COUNT(*) AS count,COALESCE(SUM(bytes),0) AS bytes FROM avatars').get();while(totals.count>512||totals.bytes>64*1024*1024){this.db.exec('DELETE FROM avatars WHERE key=(SELECT key FROM avatars ORDER BY updated LIMIT 1)');totals=this.db.prepare('SELECT COUNT(*) AS count,COALESCE(SUM(bytes),0) AS bytes FROM avatars').get();}}
 thumbnail(key,image){if(typeof image!=='string'||!/^data:image\/png;base64,[a-zA-Z0-9+/=]+$/.test(image)||image.length>2097152)throw Error('Miniatura no válida.');const bytes=Buffer.from(image.split(',')[1],'base64');if(bytes.length<24||bytes.subarray(0,8).toString('hex')!=='89504e470d0a1a0a'||bytes.toString('ascii',12,16)!=='IHDR'||bytes.readUInt32BE(16)<1||bytes.readUInt32BE(20)<1||bytes.readUInt32BE(16)>512||bytes.readUInt32BE(20)>512)throw Error('Miniatura no válida.');const row=this.get(key);if(row&&!row.negative)this.put(key,{...row,image,thumbnail:true,ttl:Math.max(1,row.expires-Date.now())});}
 delete(key){this.open();this.db.prepare('DELETE FROM avatars WHERE key=?').run(key);}
 clear(){this.open();this.db.exec('DELETE FROM avatars');}
 close(){this.db?.close();this.db=null;}
}
module.exports={AvatarStore};
