'use strict'
const http=require('node:http'),os=require('node:os'),fs=require('node:fs'),path=require('node:path')
const {randomBytes,timingSafeEqual}=require('node:crypto')
const {DatabaseSync}=require('node:sqlite')
const version=require('./package.json').version
const port=Number(process.env.GUESTDESK_PORT||4317)
const iface=Object.entries(os.networkInterfaces()).flatMap(([name,rows])=>rows.map(r=>({...r,name}))).filter(r=>r.family==='IPv4'&&!r.internal&&/^(192\.168\.|10\.|172\.(1[6-9]|2\d|3[01])\.)/.test(r.address))
const ip=process.env.GUESTDESK_ADDRESS||iface.find(r=>/wi-?fi|wireless/i.test(r.name))?.address||iface.find(r=>/^ethernet$/i.test(r.name))?.address
const dir=process.env.GUESTDESK_DATA||path.join(process.env.LOCALAPPDATA||os.homedir(),'GuestDeskPilot')
fs.mkdirSync(dir,{recursive:true})
const db=new DatabaseSync(path.join(dir,'pilot.sqlite'))
require('./vault.cjs').vault(db)
db.exec("CREATE TABLE IF NOT EXISTS requests (id INTEGER PRIMARY KEY, session TEXT, requestKey TEXT, kind TEXT, body TEXT, status TEXT, reply TEXT, created INTEGER, UNIQUE(session,requestKey))")
if(!db.prepare('PRAGMA table_info(requests)').all().some(c=>c.name==='room'))db.exec("ALTER TABLE requests ADD COLUMN room TEXT DEFAULT '104'")
db.prepare('DELETE FROM requests WHERE created<? AND (status IN (\'Completed\',\'Declined\') OR kind=\'Feedback\')').run(Date.now()-7*86400000)
db.exec("CREATE TABLE IF NOT EXISTS calendar_store (id INTEGER PRIMARY KEY CHECK(id=1), revision INTEGER NOT NULL, payload TEXT); INSERT OR IGNORE INTO calendar_store VALUES(1,0,NULL)")
db.exec('CREATE TABLE IF NOT EXISTS workspace (id INTEGER PRIMARY KEY, value TEXT)')
db.exec("CREATE TABLE IF NOT EXISTS property_store (id INTEGER PRIMARY KEY CHECK(id=1), revision INTEGER NOT NULL, payload TEXT); INSERT OR IGNORE INTO property_store VALUES(1,0,NULL)")
const access=require('./staff.cjs').staffAccess(db,dir,port)
const operations=require('./ledger.cjs').ledger(db,access)
const {paymentRisk,paymentWarning}=require('./payment-guard.js')
const directory=require('./directory.cjs').directory(db)
const {applyReservation}=require('./gmail-calendar.cjs')
const mail=require('./weekly.cjs').weekly(db,undefined,event=>applyReservation(db,directory,event))
const guestFiles=['phone.html','payment-guard.js','phone.js','base.css','desk.css','guide.js','hotel-logo.png','saint-george.jpg']
const staffFiles=['operations.js','hotel.js','hotel.css','property.js','property.css','index.html','staff.js','booking-rules.js','directory.js','weekly.js','saved-calendar.js','calendar.js','desk.js','experience.js','import.js','housekeeping.js','xlsx.full.min.js','qr.js','live.js','sample-housekeeping.csv',...guestFiles]
const mime={html:'text/html; charset=utf-8',js:'text/javascript; charset=utf-8',css:'text/css',png:'image/png',jpg:'image/jpeg',csv:'text/csv'}
const query="SELECT id,room,kind,unseal('requests.body',body) AS body,status,unseal('requests.reply',reply) AS reply,created FROM requests"
let session=null,lastSeen=0
const updater=require('./updater.cjs')
let updating=false,updateStatus=process.env.GUESTDESK_ROLLBACK?'Update failed. GuestDesk restored the previous version. See startup.log for details.':''
async function installUpgrade(v){
 updating=true
 updateStatus='Checking release…'
 try{
  const hash=await updater.stage(v,s=>{updateStatus=s})
  updateStatus='Backing up requests…'
  await require('node:sqlite').backup(db,path.join(dir,'before-update-'+version+'.sqlite'))
  updateStatus='Restarting GuestDesk…'
  console.log('GUESTDESK_UPGRADE '+v+' '+hash)
  setTimeout(()=>process.exit(42),700)
 }catch(e){
  updating=false
  updateStatus=e.message==='fetch failed'?'Cannot reach GitHub. Check the connection and try again.':e.message
  if(process.env.GUESTDESK_STAGE)fs.rmSync(process.env.GUESTDESK_STAGE,{force:true})
 }
}
function authorized(req){
 if(!session||session.expires<=Date.now())return false
 const a=Buffer.from(req.headers.authorization||''),b=Buffer.from('Bearer '+session.key)
 return a.length===b.length&&timingSafeEqual(a,b)
}
async function read(req,max=8192){
 let body=''
 req.setEncoding('utf8')
 for await(const chunk of req){body+=chunk;if(body.length>max)throw Error()}
 return JSON.parse(body)
}
function clean(v,max){if(typeof v!=='string'||v.length>max)throw Error();return v.trim()}
const guestPort=port+1
const staffURL='http://127.0.0.1:'+port
const guestURL='http://'+ip+':'+guestPort
const lan=!!ip&&iface.some(r=>r.address===ip)
let guestListener,expireTimer,closeTimer
const links=new Map()
function closeBooking(key){
 const ticket=links.get(key)
 if(!ticket)return
 clearTimeout(ticket.timer);links.delete(key)
 if(!session&&guestListener&&![...links.values()].some(t=>t.wifi))endPhone()
}
function endPhone(){
 session=null
 lastSeen=0
 clearTimeout(expireTimer)
 clearTimeout(closeTimer)
 // Allow the guest page one final poll to learn the link has expired.
 closeTimer=setTimeout(()=>{
  if(!session&&guestListener&&![...links.values()].some(t=>t.wifi)){
   guestListener.close();guestListener.closeAllConnections();guestListener=null
  }
 },5000).unref()
}
async function openPhone(){
 if(guestListener?.listening)return
 if(guestListener)throw Error('Phone listener busy')
 const listener=guestListener=service(false)
 await new Promise((resolve,reject)=>{
  listener.on('error',e=>{guestListener=null;reject(e)})
  listener.listen(guestPort,ip,resolve)
 })
}
function dispatchMail(){mail.dispatch().catch(()=>console.error('Booking email unavailable'))}
function service(staff){
 const origin=staff?staffURL:guestURL
 return http.createServer(async(req,res)=>{
  res.setHeader('Cache-Control','no-store')
  res.setHeader('Referrer-Policy','no-referrer')
  res.setHeader('X-Content-Type-Options','nosniff')
  res.setHeader('Content-Security-Policy',"default-src 'self'; img-src 'self' data:; style-src 'self' 'unsafe-inline'; script-src 'self' 'unsafe-inline'; connect-src 'self'"+(staff?' https://api.github.com':'')+"; frame-ancestors 'none'; base-uri 'none'; form-action 'self'")
  function send(code,data={}){res.writeHead(code,{'Content-Type':'application/json'});res.end(JSON.stringify(data))}
  try{
   if(req.headers.host!==origin.slice(7))return send(403)
   const post=req.method==='POST'
   if(!post&&req.method!=='GET')return send(405)
   if(post&&(req.headers.origin!==origin||req.headers['content-type']!=='application/json'))return send(403)
   const route=req.url.split('?')[0]
   if(!route.startsWith('/api/')){
    const file=route==='/'?(staff?'index.html':'phone.html'):route.slice(1)
    if(!post&&['reserve.html','reserve.js'].includes(file)){
     res.setHeader('Content-Type',mime[file.split('.').pop()])
     return res.end(fs.readFileSync(path.join(__dirname,file)))
    }
    if(post||!(staff?staffFiles:guestFiles).includes(file))return send(404)
    if(staff&&!access.valid(req)&&!['base.css','hotel-logo.png','saint-george.jpg'].includes(file)){
     if(file!=='index.html')return send(401)
     res.setHeader('Content-Type',mime.html)
     return res.end(fs.readFileSync(path.join(__dirname,'lock.html'),'utf8').replace('<body ','<body data-migration="'+access.staff.migrating()+'" data-setup="'+access.setup()+'" data-verified="'+access.enrolledBrowser(req)+'" '))
    }
    res.setHeader('Content-Type',mime[file.split('.').pop()])
    if(staff&&file==='index.html'){
     const profile=access.profile(req,new URL(req.url,origin).searchParams.get('site'))
     if(!profile){res.writeHead(303,{Location:'/'});return res.end()}
     const value=profile.legacy&&db.prepare("SELECT unseal('workspace',value) AS data FROM workspace WHERE id=1").get()?.data
     const html=fs.readFileSync(path.join(__dirname,file),'utf8').replace('<!--profile-->',()=>'<script id="hotelProfile" type="application/json">'+JSON.stringify(profile).replaceAll('<','\\u003c')+'</script>')
     return res.end(value?html.replace('<!--workspace-->',()=>'<script id="staffState" type="application/json">'+value.replaceAll('<','\\u003c')+'</script>'):html)
    }
    return res.end(fs.readFileSync(path.join(__dirname,file)))
   }
   if(route==='/api/booking'&&post){
    const key=req.headers.authorization?.slice(7),ticket=links.get(key)
    if(!ticket||ticket.wifi===staff||ticket.expires<=Date.now())return send(401)
    const input=await read(req)
    if(!links.has(key)||ticket.expires<=Date.now())return send(401)
    if(++ticket.hits>100)return send(429)
    if(paymentRisk(input))return send(422,{error:paymentWarning})
    return operations.reserve(ticket.site,input,(code,data)=>{if(code===201)closeBooking(key);send(code,data)})
   }
   if(!staff&&!authorized(req))return send(401)
   // The v0.4 dashboard polls this after restart, before the first staff login.
   if(staff&&!post&&route==='/api/upgrade'&&!access.valid(req))return send(200,{version})
   if(staff&&route!=='/api/health'&&route!=='/api/staff/login'&&!(post&&route==='/api/staff/setup')&&!access.valid(req))return send(401)
   const input=post?await read(req,staff&&(route==='/api/property'||route==='/api/calendar'||route==='/api/workspace')?24*1024*1024:staff&&(route==='/api/rooms'||route==='/api/team')?4*1024*1024:staff&&(route==='/api/directory'||route.startsWith('/api/gmail'))?65536:8192):{}
   if(!staff&&!authorized(req))return send(401)
   if(staff&&post&&route.startsWith('/api/staff/'))return access.handle(req,res,route,input,send)
   if(staff&&route!=='/api/health'&&!access.valid(req))return send(401)
   if(post&&paymentRisk(route==='/api/team'?{...input,password:undefined}:route==='/api/weekly'?{from:input.from,to:input.to}:route==='/api/request'?{body:input.body}:input))return send(422,{error:paymentWarning})
   if(staff){
    if(route==='/api/health'&&!post)return send(200,{app:'GuestDesk',version})
    const person=access.profile(req)
    if(!person)return send(401)
    if(route==='/api/rooms'&&!post){
     input.day=new URL(req.url,origin).searchParams.get('day')
     if(!require('./operations.js').validDay(input.day))return send(400)
    }
    if(route==='/api/booking-link'&&post){
     if(!person.rights.includes('book'))return send(403)
     if(input.revoke){
      if(links.get(input.revoke)?.site===person.site)closeBooking(input.revoke)
      return send(200,{})
     }
     if(links.size>=100)return send(429,{error:'Too many active links.'})
     const wifi=input.wifi===true
     if(wifi){if(!lan)return send(400,{error:'Connect to private Wi-Fi and restart the app.'});await openPhone()}
     const key=randomBytes(24).toString('hex'),duration=1800000
     links.set(key,{site:person.site,wifi,hits:0,expires:Date.now()+duration,timer:setTimeout(()=>closeBooking(key),duration).unref()})
     return send(200,{url:(wifi?guestURL:staffURL)+'/reserve.html#'+key})
    }
    if(operations.route(person,post,route,input,send)!==false)return
    if(post&&route==='/api/workspace'){
     if(!Array.isArray(input.stays)||!Array.isArray(input.inbox))return send(400)
     db.prepare("INSERT OR REPLACE INTO workspace VALUES(1,seal('workspace',?))").run(JSON.stringify(input))
     return send(200)
    }
    if(route==='/api/directory')return directory.route(post,input,send)
    if(route.startsWith('/api/gmail'))return mail.watcher.route(route,post,input,send)
    if(route.startsWith('/api/weekly'))return mail.route(req,post,input,send)
    if(route==='/api/calendar'){
     if(!post){
      const saved=db.prepare("SELECT revision,unseal('calendar_store.payload',payload) AS payload FROM calendar_store WHERE id=1").get()
      return send(200,{revision:saved.revision,value:JSON.parse(saved.payload)})
     }
     if(!Number.isSafeInteger(input.revision)||input.value!==null&&(!Array.isArray(input.value?.rows)||input.value.rows.length>10000))return send(400)
     db.exec('BEGIN IMMEDIATE')
     try{
     const result=db.prepare("UPDATE calendar_store SET payload=seal('calendar_store.payload',?),revision=revision+1 WHERE id=1 AND revision=?").run(input.value===null?null:JSON.stringify(input.value),input.revision)
     if(result.changes&&!input.checkOnly){
      directory.sync(input.value?.rows||[],input.removed||[])
      mail.queue(input.value?.rows||[])
     }
     db.exec('COMMIT')
     if(result.changes&&!input.checkOnly)setImmediate(dispatchMail)
     return result.changes?send(200,{revision:input.revision+1}):send(409)
     }catch(e){if(db.isTransaction)db.exec('ROLLBACK');throw e}
    }
    if(route==='/api/releases'&&!post){
     try{return send(200,await updater.check())}catch{return send(503,{error:'Cannot check GitHub Releases. Check your internet connection and try again.'})}
    }
    if(route==='/api/upgrade'&&!post)return send(200,{updating,updateStatus,version})
    if(route==='/api/upgrade'&&post){
     if(!process.env.GUESTDESK_STAGE||updating||typeof input.version!=='string'||!updater.newer(input.version))return send(409)
     installUpgrade(input.version)
     return send(202,{updating:true})
    }
    if(route==='/api/pair'&&post&&lan){
     await openPhone()
     clearTimeout(closeTimer);clearTimeout(expireTimer)
     expireTimer=setTimeout(endPhone,8*3600000).unref()
     session={id:randomBytes(16).toString('hex'),key:randomBytes(24).toString('hex'),expires:Date.now()+8*3600000}
     lastSeen=0
    }else if(route==='/api/end'&&post){endPhone()}
    else if(route==='/api/update'&&post){
     if(!['Received','In progress','Completed','Declined'].includes(input.status)||!Number.isSafeInteger(input.id))return send(400)
     db.prepare("UPDATE requests SET status=?,reply=seal('requests.reply',?) WHERE id=?").run(input.status,clean(input.reply,1200),input.id)
    }else if(route!=='/api/desk'||post)return send(404)
    const active=session&&session.expires>Date.now()
    return send(200,{version,lan,propertyRevision:db.prepare('SELECT revision FROM property_store WHERE id=1').get().revision,calendarRevision:db.prepare('SELECT revision FROM calendar_store WHERE id=1').get().revision,url:active?guestURL+'/#'+session.key:null,expires:active?session.expires:null,online:!!active&&Date.now()-lastSeen<15000,rows:db.prepare(query+" WHERE id IN (SELECT id FROM requests ORDER BY id DESC LIMIT 100) OR (kind!='Feedback' AND status NOT IN ('Completed','Declined')) ORDER BY id DESC").all()})
   }
   if(route==='/api/request'&&post){
    const text=clean(input.body,1000),key=require('node:crypto').createHash('sha256').update(clean(input.key,90)).digest('hex')
    if(!text||!key||!['Service','Message','Extra','Preferences','Feedback'].includes(input.kind))return send(400)
    if(db.prepare('SELECT COUNT(*) n FROM requests WHERE session=?').get(session.id).n>=100)return send(429)
    db.prepare("INSERT OR IGNORE INTO requests(session,requestKey,kind,body,status,reply,created,room) VALUES(?,?,?,seal('requests.body',?), 'Received',seal('requests.reply',''),?,'204')").run(session.id,key,input.kind,text,Date.now())
   }else if(route!=='/api/requests'||post)return send(404)
   lastSeen=Date.now()
   send(200,{rows:db.prepare(query+' WHERE session=? ORDER BY id DESC').all(session.id),version})
  }catch{send(400)}
 })
}
service(true).on('error',()=>{console.error('Staff port unavailable. Check for an existing GuestDesk window.');process.exit(1)}).listen(port,'127.0.0.1',()=>{
 const checkMail=()=>{dispatchMail();mail.tick().catch(()=>console.error('Weekly schedule unavailable'))}
 checkMail()
 const monitor=()=>mail.watcher.check().catch(()=>console.error('Mailbox unavailable'))
 monitor();setInterval(monitor,30000).unref()
 setInterval(checkMail,60000).unref()
 console.log('GuestDesk '+version+' | Staff: '+staffURL+' | Keep this window open. Press Ctrl+C to stop.')
 if(!lan)console.log('Connect to private Wi-Fi and restart to enable phone pairing.')
})

if(process.argv.includes('--open')){
 const {spawn}=require('node:child_process')
 setTimeout(()=>spawn('explorer.exe',[staffURL+'/'],{windowsHide:true,stdio:'ignore'}).on('error',()=>console.log('Open '+staffURL)),500)
}
