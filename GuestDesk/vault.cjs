'use strict'
const {randomBytes,createCipheriv,createDecipheriv}=require('node:crypto')
const {protect}=require('./weekly.cjs')
const columns={calendar_store:['payload'],directory:['payload'],requests:['body','reply'],shift_notes:['note','occasion'],weekly_config:['json'],gmail_state:['data'],gmail_alerts:['data']}
function vault(db){
 db.exec('PRAGMA secure_delete=ON; PRAGMA trusted_schema=OFF; PRAGMA temp_store=MEMORY; CREATE TABLE IF NOT EXISTS vault(id INTEGER PRIMARY KEY,wrapped TEXT NOT NULL)')
 db.exec('BEGIN IMMEDIATE')
 try{
  const existing=db.prepare('SELECT wrapped FROM vault WHERE id=1').get()
  const key=existing?Buffer.from(protect(existing.wrapped,true),'base64'):randomBytes(32)
  if(key.length!==32)throw Error('GuestDesk data key unavailable')
  if(!existing)db.prepare('INSERT INTO vault VALUES(1,?)').run(protect(key.toString('base64')))
  function seal(domain,v){
   if(v==null)return null
   const nonce=randomBytes(12),cipher=createCipheriv('aes-256-gcm',key,nonce)
   cipher.setAAD(Buffer.from(domain))
   const ciphertext=Buffer.concat([cipher.update(v,'utf8'),cipher.final()])
   return 'gd1:'+Buffer.concat([nonce,cipher.getAuthTag(),ciphertext]).toString('base64')
  }
  function unseal(domain,v){
   if(v==null)return null
   if(!v.startsWith('gd1:'))throw Error('Unexpected data format')
   const raw=Buffer.from(v.slice(4),'base64')
   const cipher=createDecipheriv('aes-256-gcm',key,raw.subarray(0,12))
   cipher.setAAD(Buffer.from(domain))
   cipher.setAuthTag(raw.subarray(12,28))
   return Buffer.concat([cipher.update(raw.subarray(28)),cipher.final()]).toString('utf8')
  }
  db.function('seal',{directOnly:true},seal)
  db.function('unseal',{directOnly:true},unseal)
  if(!existing){
   for(const [table,fields] of Object.entries(columns)){
    if(!db.prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name=?").get(table))continue
    for(const field of fields)db.exec(`UPDATE ${table} SET ${field}=seal('${table}.${field}',${field}) WHERE ${field} IS NOT NULL`)
   }
  }
  db.exec('COMMIT')
 }catch(e){db.exec('ROLLBACK');throw e}
}
module.exports={vault}

