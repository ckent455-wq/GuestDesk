'use strict'
const {randomBytes,scryptSync,timingSafeEqual,createHmac}=require('node:crypto')
const fs=require('node:fs'),path=require('node:path')
const idle=15*60*1000
function staffAccess(db,dir,port){
 db.exec('CREATE TABLE IF NOT EXISTS staff_lock(id INTEGER PRIMARY KEY, verifier TEXT NOT NULL)')
 const get=()=>db.prepare("SELECT unseal('staff',verifier) v FROM staff_lock WHERE id=1").get()?.v
 let verifier=get()
 const file=path.join(dir,'staff-setup.txt')
 let code
 if(!verifier){
  code=fs.existsSync(file)?fs.readFileSync(file,'utf8').trim():randomBytes(10).toString('hex').match(/.{4}/g).join('-')
  if(!/^(?:[a-f0-9]{4}-){4}[a-f0-9]{4}$/.test(code))throw Error('Invalid staff setup file')
  if(!fs.existsSync(file))fs.writeFileSync(file,code+'\n',{mode:0o600,flag:'wx'})
 }
 const sessions=new Map(),name='gdStaff'+port
 // A launcher handoff only authorizes initial enrollment. These IDs never
 // grant staff access, even though the cookie is replaced at sign-in.
 const used=new Map(),pending=new Map()
 function enrolledBrowser(req){
  return !verifier&&pending.get(token(req))>Date.now()
 }
 const derive=(password,salt)=>scryptSync(password,salt,32,{N:131072,r:8,p:1,maxmem:192*1024*1024})
 let failures=0,blocked=0
 function token(req){
  return (req.headers.cookie||'').split(';').map(x=>x.trim()).find(x=>x.startsWith(name+'='))?.slice(name.length+1)
 }
 function valid(req){
  const now=Date.now()
  for(const [id,s] of sessions)if(s.until<=now||s.limit<=now)sessions.delete(id)
  return sessions.has(token(req))
 }
 function handle(req,res,route,input,send){
  const now=Date.now()
  const cookie=(id,age)=>res.setHeader('Set-Cookie',name+'='+id+'; Path=/; HttpOnly; SameSite=Strict; Max-Age='+age)
  if(route==='/api/staff/setup'){
   const claim=input?.claim
   if(verifier||!code||typeof claim!=='string'||!/^\d{10}\.[a-f0-9]{32}\.[a-f0-9]{64}$/.test(claim))return send(403)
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
    return send(401,{error:verifier?'That passphrase didn’t match. Try again.':'Check the setup code or reopen GuestDesk Pilot from your desktop.'})
   }
   const password=input.password
   if(typeof password!=='string'||password.length>256||password.trim().length<15)return send(400,{error:'Use a passphrase of 15 to 256 characters.'})
   if(!verifier){
    if(!enrolledBrowser(req)){
     if(input.launch)return send(409,{error:'Setup expired. Reopen GuestDesk Pilot from your desktop.'})
     if(!code||input.code!==code)return fail()
    }
    const salt=randomBytes(16).toString('base64')
    const record=salt+':'+derive(password,salt).toString('base64')
    db.prepare("INSERT INTO staff_lock VALUES(1,seal('staff',?))").run(record)
    verifier=record;code=null;pending.clear();used.clear()
    try{fs.unlinkSync(file)}catch{}
   }else{
    const [salt,hash]=verifier.split(':')
    if(!timingSafeEqual(derive(password,salt),Buffer.from(hash,'base64')))return fail()
   }
   failures=blocked=0
   const id=randomBytes(32).toString('hex')
   sessions.delete(token(req))
   sessions.set(id,{until:now+idle,limit:now+8*3600000})
   cookie(id,28800)
   return send(200,{})
  }
  if(!valid(req))return send(401)
  if(route==='/api/staff/lock'){
   sessions.delete(token(req));cookie('',0);return send(200,{})
  }
  if(route==='/api/staff/active'){
   sessions.get(token(req)).until=now+idle
   return send(200,{})
  }
  return send(404)
 }
 return {valid,handle,setup:()=>!verifier,enrolledBrowser}
}
module.exports={staffAccess}
