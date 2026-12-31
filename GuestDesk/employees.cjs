'use strict'
const {randomUUID,randomBytes,scryptSync,timingSafeEqual}=require('node:crypto')
const {primary,rights,presets,initial,inventoryOk}=require('./operations.js')
const {paymentRisk}=require('./payment-guard.js')
const derive=(password,salt)=>scryptSync(password,salt,32,{N:131072,r:8,p:1,maxmem:192*1024*1024})
const good=p=>typeof p==='string'&&p.length<=256&&p.trim().length>=15
function hash(password){
 const salt=randomBytes(16).toString('base64')
 return salt+':'+derive(password,salt).toString('base64')
}
function match(password,record){
 const [salt,digest]=record.split(':')
 return timingSafeEqual(derive(password,salt),Buffer.from(digest,'base64'))
}
function employees(db,legacy){
 db.exec(`CREATE TABLE IF NOT EXISTS hotels(code TEXT PRIMARY KEY,name TEXT NOT NULL,rev INTEGER NOT NULL DEFAULT 0,payload TEXT);
 CREATE TABLE IF NOT EXISTS employees(id TEXT PRIMARY KEY,site TEXT NOT NULL,payload TEXT NOT NULL);
 CREATE TABLE IF NOT EXISTS desk_events(id INTEGER PRIMARY KEY,site TEXT NOT NULL,stamp TEXT NOT NULL,payload TEXT NOT NULL);
 CREATE TABLE IF NOT EXISTS migration(id INTEGER PRIMARY KEY);`)
 const create=db.prepare("INSERT OR IGNORE INTO hotels(code,name) VALUES(?,seal('hotel',?))").run(primary,'The Saint George Hotel')
 if(legacy&&create.changes)db.exec('INSERT OR IGNORE INTO migration VALUES(1)')
 const migrating=()=>!!db.prepare('SELECT id FROM migration').get()
 const sites=()=>db.prepare("SELECT code,unseal('hotel',name) name FROM hotels ORDER BY code").all()
 const owner={id:'owner',site:primary,user:'manager',name:'Property manager',role:'Manager',rights:Object.keys(rights),enabled:true}
 const members=site=>db.prepare("SELECT unseal('employee',payload) p FROM employees WHERE site=?").all(site).map(r=>JSON.parse(r.p))
 const find=(site,user)=>site===primary&&user===owner.user?owner:members(site).find(x=>x.user===user)
 const publicUser=({verifier,...u})=>u.role==='Manager'?{...u,rights:[...new Set([...u.rights,...presets.Manager])]}:u
 function profile(u,site){
  if(u.id!=='owner'&&site!==u.site)return null
  const hotels=sites().filter(h=>u.id==='owner'||h.code===site),hotel=hotels.find(h=>h.code===site)
  if(!hotel)return null
  return {...publicUser(u),site,hotel:hotel.name,hotels,owner:u.id==='owner',legacy:u.id==='owner'&&site===primary}
 }
 function record(who,action,detail,site=who.site){
  const event=JSON.stringify({actor:who.user,home:who.id==='owner'?primary:who.site,staffId:who.id,action,detail})
  db.prepare("INSERT INTO desk_events(site,stamp,payload) VALUES(?,?,seal('desk_events',?))").run(site,new Date().toISOString(),event)
 }
 function activity(site){
  return db.prepare("SELECT stamp,unseal('desk_events',payload) p FROM desk_events WHERE site=? ORDER BY id DESC LIMIT 500").all(site).map(r=>({stamp:r.stamp,...JSON.parse(r.p)}))
 }
 function admin(who,post,input,send,revoke){
  if(who.role!=='Manager')return send(403)
  const site=who.site,users=members(site)
  if(!post)return send(200,{users:users.map(publicUser),owner:site===primary?owner:null})
  const {action}=input,name=String(input.name||'').trim()
  if(!name||name.length>70||paymentRisk(name))return send(400,{error:'Enter a name without payment details.'})
  if(action==='hotel'){
   if(!who.owner)return send(403)
   const taken=new Set(sites().map(h=>h.code))
   const code=Array.from({length:999},(_,i)=>String(i+1).padStart(3,'0')).find(n=>!taken.has(n))
   if(!code||!inventoryOk(input.rooms)||paymentRisk(input.rooms))return send(400,{error:'Use 1–300 distinct room labels without payment details.'})
   db.prepare("INSERT INTO hotels(code,name,payload) VALUES(?,seal('hotel',?),seal(?,?))").run(code,name,'ledger:'+code,JSON.stringify(initial(input.rooms)))
   record(who,'Property created',code+' · '+name)
   return send(200,{code})
  }
  if(action!=='employee')return send(400)
  const old=users.find(u=>u.id===input.id)
  if(input.id&&!old)return send(404)
  const user=String(input.user||'').trim().toLowerCase()
  if(!/^[a-z0-9][a-z0-9._-]{1,39}$/.test(user)||user==='manager'||users.some(u=>u.user===user&&u!==old))return send(400,{error:'Choose a unique username of 2–40 letters, numbers, dots, dashes or underscores. The name manager is reserved.'})
  if(old?.id===who.id||!Object.hasOwn(presets,input.role)||!Array.isArray(input.rights))return send(403)
  const perms=input.role==='Manager'?[...presets.Manager]:[...new Set(input.rights)]
  if(input.rights.includes('portfolio')&&input.role==='Manager')perms.push('portfolio')
  if(!perms.length||perms.some(k=>typeof k!=='string'||!Object.hasOwn(rights,k))||perms.includes('portfolio')&&!perms.includes('clean'))return send(400,{error:'Choose at least one permission. Cross-property housekeeping also requires room readiness.'})
  if(!who.owner&&(perms.includes('portfolio')||old?.rights.includes('portfolio')))return send(403,{error:'Only the property owner can manage cross-property access.'})
  if((!old||input.password)&&!good(input.password))return send(400,{error:'Use a passphrase of 15–256 characters.'})
  const u={id:old?.id||randomUUID(),site,name,user,role:input.role,rights:perms,enabled:input.enabled===true,verifier:input.password?hash(input.password):old.verifier}
  db.prepare("INSERT OR REPLACE INTO employees VALUES(?,?,seal('employee',?))").run(u.id,site,JSON.stringify(u))
  revoke(u.id)
  record(who,old?'Employee updated':'Employee created',user+' · '+u.role+' · '+(u.enabled?perms.join(', '):'Disabled'))
  return send(200,{})
 }
 return {find,profile,publicUser,admin,record,activity,sites,migrating,good,hash,match}
}
module.exports={employees}
