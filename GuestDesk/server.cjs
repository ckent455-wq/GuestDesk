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
db.exec("CREATE TABLE IF NOT EXISTS requests (id INTEGER PRIMARY KEY, session TEXT, requestKey TEXT, kind TEXT, body TEXT, status TEXT, reply TEXT, created INTEGER, UNIQUE(session,requestKey))")
db.prepare('DELETE FROM requests WHERE created<?').run(Date.now()-7*86400000)
db.exec("CREATE TABLE IF NOT EXISTS calendar_store (id INTEGER PRIMARY KEY CHECK(id=1), revision INTEGER NOT NULL, payload TEXT); INSERT OR IGNORE INTO calendar_store VALUES(1,0,NULL)")
const guestFiles=['phone.html','phone.js','base.css','desk.css','guide.js','hotel-logo.png','saint-george.jpg']
const staffFiles=['index.html','saved-calendar.js','calendar.js','desk.js','experience.js','import.js','housekeeping.js','xlsx.full.min.js','qr.js','live.js','sample-housekeeping.csv',...guestFiles]
const mime={html:'text/html; charset=utf-8',js:'text/javascript; charset=utf-8',css:'text/css',png:'image/png',jpg:'image/jpeg',csv:'text/csv'}
const query='SELECT id,kind,body,status,reply,created FROM requests'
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
let lan=false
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
    if(post||!(staff?staffFiles:guestFiles).includes(file))return send(404)
    res.setHeader('Content-Type',mime[file.split('.').pop()])
    return res.end(fs.readFileSync(path.join(__dirname,file)))
   }
   if(!staff&&!authorized(req))return send(401)
   const input=post?await read(req,staff&&route==='/api/calendar'?24*1024*1024:8192):{}
   if(!staff&&!authorized(req))return send(401)
   if(staff){
    if(route==='/api/calendar'){
     if(!post){
      const saved=db.prepare('SELECT revision,payload FROM calendar_store WHERE id=1').get()
      return send(200,{revision:saved.revision,value:JSON.parse(saved.payload)})
     }
     if(!Number.isSafeInteger(input.revision)||input.value!==null&&(!Array.isArray(input.value?.rows)||input.value.rows.length>10000))return send(400)
     const result=db.prepare('UPDATE calendar_store SET payload=?,revision=revision+1 WHERE id=1 AND revision=?').run(input.value===null?null:JSON.stringify(input.value),input.revision)
     return result.changes?send(200,{revision:input.revision+1})
      :send(409)
    }
    if(route==='/api/health'&&!post)return send(200,{app:'GuestDesk',version})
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
     session={id:randomBytes(16).toString('hex'),key:randomBytes(24).toString('hex'),expires:Date.now()+8*3600000}
     lastSeen=0
    }else if(route==='/api/end'&&post){session=null;lastSeen=0}
    else if(route==='/api/update'&&post){
     if(!['Received','In progress','Completed','Declined'].includes(input.status)||!Number.isSafeInteger(input.id))return send(400)
     db.prepare('UPDATE requests SET status=?,reply=? WHERE id=?').run(input.status,clean(input.reply,1200),input.id)
    }else if(route!=='/api/desk'||post)return send(404)
    const active=session&&session.expires>Date.now()
    return send(200,{version,lan,url:active?guestURL+'/#'+session.key:null,expires:active?session.expires:null,online:!!active&&Date.now()-lastSeen<15000,rows:db.prepare(query+' ORDER BY id DESC LIMIT 100').all()})
   }
   if(route==='/api/request'&&post){
    const text=clean(input.body,1000),key=clean(input.key,90)
    if(!text||!key||!['Service','Message','Extra','Preferences','Feedback'].includes(input.kind))return send(400)
    if(db.prepare('SELECT COUNT(*) n FROM requests WHERE session=?').get(session.id).n>=100)return send(429)
    db.prepare("INSERT OR IGNORE INTO requests(session,requestKey,kind,body,status,reply,created) VALUES(?,?,?,?, 'Received','',?)").run(session.id,key,input.kind,text,Date.now())
   }else if(route!=='/api/requests'||post)return send(404)
   lastSeen=Date.now()
   send(200,{rows:db.prepare(query+' WHERE session=? ORDER BY id DESC').all(session.id),version})
  }catch{send(400)}
 })
}
service(true).on('error',()=>{console.error('Staff port unavailable. Check for an existing GuestDesk window.');process.exit(1)}).listen(port,'127.0.0.1',()=>{
 console.log('GuestDesk '+version+' | Staff: '+staffURL+' | Keep this window open. Press Ctrl+C to stop.')
 if(ip&&iface.some(r=>r.address===ip))service(false).on('error',()=>console.error('Phone listener unavailable')).listen(guestPort,ip,()=>{lan=true;console.log('Phone pairing ready on '+ip)})
 else console.log('Connect to private Wi-Fi and restart to enable phone pairing.')
})

if(process.argv.includes('--open')){
 const {spawn}=require('node:child_process')
 setTimeout(()=>spawn('explorer.exe',[staffURL+'/'],{windowsHide:true,stdio:'ignore'}).on('error',()=>console.log('Open '+staffURL)),500)
}
