'use strict'
const {randomBytes,timingSafeEqual,createHmac}=require('node:crypto')
const fs=require('node:fs'),path=require('node:path')
const idle=15*60*1000
function staffAccess(db,dir,port){
 db.exec('CREATE TABLE IF NOT EXISTS staff_lock(id INTEGER PRIMARY KEY, verifier TEXT NOT NULL)')
 const get=()=>db.prepare("SELECT unseal('staff',verifier) v FROM staff_lock WHERE id=1").get()?.v
 let verifier=get()
 const staff=require('./employees.cjs').employees(db,!!verifier)
 const file=path.join(dir,'staff-setup.txt')
 let code
 if(!verifier||staff.migrating()){
  code=fs.existsSync(file)?fs.readFileSync(file,'utf8').trim():randomBytes(10).toString('hex').match(/.{4}/g).join('-')
  if(!/^(?:[a-f0-9]{4}-){4}[a-f0-9]{4}$/.test(code))throw Error('Invalid staff setup file')
  if(!fs.existsSync(file))fs.writeFileSync(file,code+'\n',{mode:0o600,flag:'wx'})
 }
 const sessions=new Map(),name='gdStaff'+port
 // A launcher handoff only authorizes initial enrollment. These IDs never
 // grant staff access, even though the cookie is replaced at sign-in.
 const used=new Map(),pending=new Map()
 function enrolledBrowser(req){
  return (!verifier||staff.migrating())&&pending.get(token(req))>Date.now()
 }
 let failures=0,blocked=0
 function token(req){
  return (req.headers.cookie||'').split(';').map(x=>x.trim()).find(x=>x.startsWith(name+'='))?.slice(name.length+1)
 }
 function valid(req){
  const now=Date.now()
  for(const [id,s] of sessions)if(s.until<=now||s.limit<=now)sessions.delete(id)
  return sessions.has(token(req))
 }
 function profile(req,site){
  if(!valid(req))return null
  const session=sessions.get(token(req))
  if(req.headers['x-desk-session']&&req.headers['x-desk-session']!==session.view)return null
  const p=staff.profile(session.user,site||req.headers['x-desk-property']||session.user.site)
  return p&&{...p,view:session.view}
 }
 function revoke(id){
  for(const [key,s] of sessions)if(s.user.id===id)sessions.delete(key)
 }
 function handle(req,res,route,input,send){
  const now=Date.now()
  const cookie=(id,age)=>res.setHeader('Set-Cookie',name+'='+id+'; Path=/; HttpOnly; SameSite=Strict; Max-Age='+age)
  if(route==='/api/staff/setup'){
   const claim=input?.claim
   if(!code||typeof claim!=='string'||!/^\d{10}\.[a-f0-9]{32}\.[a-f0-9]{64}$/.test(claim))return send(403)
   const [seconds,nonce,signature]=claim.split('.')
   const issued=Number(seconds)*1000
   if(issued>now||now-issued>=120000||used.has(nonce))return send(403)
   const mac=createHmac('sha256',code).update('GuestDesk setup http://127.0.0.1:'+port+'/'+seconds+'.'+nonce).digest()
   if(!timingSafeEqual(mac,Buffer.from(signature,'hex')))return send(403)
   for(const map of [used,pending])for(const [id,end] of map)if(end<=now)map.delete(id)
   used.set(nonce,issued+120000)
   const id=randomBytes(32).toString('hex')
   pending.set(id,now+idle)
   cookie(id,idle/1000)
   return send(200)
  }
  if(route==='/api/staff/login'){
   if(blocked>now)return send(429,{error:'Too many attempts. Wait one minute and try again.'})
   const fail=()=>{
    if(++failures>=5){failures=0;blocked=now+60000}
    return send(401,{error:verifier?'Check your property ID, username and passphrase.':'Check the setup code or reopen GuestDesk Pilot from your desktop.'})
   }
   const password=input.password
   if(typeof password!=='string'||password.length>256||password.trim().length<15)return send(400,{error:'Use a passphrase of 15 to 256 characters.'})
   const site=input.site??(verifier?'':'001'),username=String(input.user??(verifier?'':'manager')).trim().toLowerCase()
   if(typeof site!=='string'||!/^\d{3}$/.test(site))return fail()
   const account=staff.find(site,username)
   if(!account?.enabled)return fail()
   if(!verifier||staff.migrating()){
    if(account.id!=='owner')return fail()
    if(!enrolledBrowser(req)){
     if(input.launch)return send(409,{error:'Setup expired. Reopen GuestDesk Pilot from your desktop.'})
     if(!code||input.code!==code)return fail()
    }
    if(verifier){
     if(!staff.good(input.previous)||!staff.match(input.previous,verifier))return fail()
     if(password===input.previous)return send(400,{error:'Choose a new personal manager passphrase.'})
    }
    const record=staff.hash(password)
    db.exec('BEGIN IMMEDIATE')
    try{
     db.prepare("INSERT OR REPLACE INTO staff_lock VALUES(1,seal('staff',?))").run(record)
     db.exec('DELETE FROM migration; COMMIT')
    }catch(e){db.exec('ROLLBACK');throw e}
    verifier=record;code=null;pending.clear();used.clear()
    try{fs.unlinkSync(file)}catch{}
   }else{
    if(!staff.match(password,account.id==='owner'?verifier:account.verifier))return fail()
   }
   failures=blocked=0
   const id=randomBytes(32).toString('hex')
   sessions.delete(token(req))
   sessions.set(id,{user:staff.publicUser(account),view:randomBytes(16).toString('hex'),until:now+idle,limit:now+8*3600000})
   cookie(id,28800)
   return send(200,{})
  }
  if(!profile(req))return send(401)
  if(route==='/api/staff/password'){
   const {user}=sessions.get(token(req))
   const u=staff.find(user.site,user.user)
   if(!staff.good(input.password)||!staff.good(input.previous)||!staff.match(input.previous,user.id==='owner'?verifier:u.verifier))return send(400,{error:'Check your current passphrase and use 15–256 characters for the new one.'})
   const next=staff.hash(input.password)
   if(user.id==='owner'){
    db.prepare("UPDATE staff_lock SET verifier=seal('staff',?) WHERE id=1").run(next)
    verifier=next
   }else db.prepare("UPDATE employees SET payload=seal('employee',?) WHERE id=?").run(JSON.stringify({...u,verifier:next}),user.id)
   revoke(user.id);cookie('',0);return send(200)
  }
  if(route==='/api/staff/lock'){
   sessions.delete(token(req));cookie('',0);return send(200,{})
  }
  if(route==='/api/staff/active'){
   sessions.get(token(req)).until=now+idle
   return send(200,{})
  }
  return send(404)
 }
 return {valid,handle,setup:()=>!verifier||staff.migrating(),enrolledBrowser,staff,profile,revoke}
}
module.exports={staffAccess}
