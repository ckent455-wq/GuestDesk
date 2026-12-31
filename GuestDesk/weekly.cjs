'use strict'
const {execFileSync}=require('node:child_process')
const path=require('node:path')
const {createHash}=require('node:crypto')
const {bookingNotices,packageReady}=require('./booking-rules.js')
const clock=new Intl.DateTimeFormat('sv-SE',{timeZone:'America/Chicago',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hourCycle:'h23'})
const local=now=>clock.format(now).replace(',','')
const add=(day,n)=>new Date(Date.parse(day)+86400000*n).toISOString().slice(0,10)
const label=new Intl.DateTimeFormat('en-US',{weekday:'short',month:'short',day:'numeric',timeZone:'UTC'})
const dayName=d=>label.format(new Date(d+'T12:00Z'))
const defaults={instant:false,enabled:false,weekday:1,time:'07:00',to:'',from:'',secret:''}
function schedule(c,now){
 const [day,time]=local(now).split(' ')
 const delta=(c.weekday+7-new Date(day).getUTCDay())%7
 return {day,currentTime:time,next:add(day,delta|| (time>=c.time?7:0)),due:delta===0&&time>=c.time}
}
function protect(value,read=false){
 const code='Add-Type -AssemblyName System.Security; $v=[Console]::ReadLine(); $s=[Security.Cryptography.DataProtectionScope]::CurrentUser; '+
 (read?'[Text.Encoding]::UTF8.GetString([Security.Cryptography.ProtectedData]::Unprotect([Convert]::FromBase64String($v),$null,$s))':'[Convert]::ToBase64String([Security.Cryptography.ProtectedData]::Protect([Text.Encoding]::UTF8.GetBytes($v),$null,$s))')
 return execFileSync(path.join(process.env.SystemRoot,'System32','WindowsPowerShell','v1.0','powershell.exe'),['-NoProfile','-NonInteractive','-Command',code],{input:value+'\n',windowsHide:true,timeout:15000,encoding:'utf8',stdio:['pipe','pipe','ignore']}).trim()
}
async function gmail(c,report){
 if(require('./payment-guard.js').paymentRisk(report.text))throw Error('Payment details blocked')
 const text=report.text.replace(/[\w.+-]+@[\w.-]+\.[a-z]{2,}/gi,'[email omitted]').replace(/(?:\+?1[ .-]?)?\(?\d{3}\)?[ .-]?\d{3}[ .-]?\d{4}\b/g,'[number omitted]')
 const transporter=require('nodemailer').createTransport({host:'smtp.gmail.com',port:465,secure:true,auth:{user:c.from,pass:protect(c.secret,true)},connectionTimeout:15000,socketTimeout:30000})
 const result=await transporter.sendMail({from:c.from,to:c.to,subject:report.subject,text,disableFileAccess:true,disableUrlAccess:true})
 if(!result.accepted.length)throw Error('Delivery failed')
}
function weekly(db,deliver=gmail,syncCalendar){
 db.exec(`CREATE TABLE IF NOT EXISTS weekly_config(id INTEGER PRIMARY KEY, json TEXT);
 CREATE TABLE IF NOT EXISTS shift_notes(day TEXT PRIMARY KEY,note TEXT,occasion TEXT);
 CREATE TABLE IF NOT EXISTS booking_mail(token TEXT PRIMARY KEY,state TEXT,stamp TEXT);
 CREATE TABLE IF NOT EXISTS weekly_runs(day TEXT PRIMARY KEY,status TEXT,stamp TEXT)`)
 const config=()=>({...defaults,...JSON.parse(db.prepare("SELECT unseal('weekly_config.json',json) AS json FROM weekly_config WHERE id=1").get()?.json||'{}')})
 // Keep fingerprints only. Re-read current stays before delivery to drop cancellations.
 db.exec("UPDATE booking_mail SET state='Unconfirmed' WHERE state='Sending'")
 const savedRows=()=>JSON.parse(db.prepare("SELECT unseal('calendar_store.payload',payload) AS payload FROM calendar_store WHERE id=1").get().payload)?.rows||[]
 const token=parts=>createHash('sha256').update(JSON.stringify(parts)).digest('hex')
 function candidates(rows,now){
  const records=rows.map(r=>({...r,from:r.service,pack:r.task||r.pkg}))
  const {items}=bookingNotices(records,local(now).slice(0,10))
  return items.map(item=>{
   const {r,arrival,short,pack}=item
   const identity=r.id?['id',r.id,r.room]:['stay',String(r.guest||'').trim().toLowerCase(),r.room,arrival,r.end]
   const keys=[]
   if(short)keys.push(token([identity,'short',arrival]))
   if(pack)keys.push(token([identity,'package',pack.trim().toLowerCase().split(/\s*\+\s*/).sort()]))
   return {...item,keys}
  })
 }
 function queue(rows,baseline=false,now=new Date()){
  if(!baseline&&!config().instant)return
  const insert=db.prepare('INSERT OR IGNORE INTO booking_mail VALUES(?,?,?)')
  for(const {keys} of candidates(rows,now))for(const key of keys)insert.run(key,baseline?'Existing':'Pending',local(now))
 }
 const watcher=require('./gmail.cjs').inbox(db,{config,syncCalendar,unlock:secret=>protect(secret,true),queue,dispatch})
 const change=db.prepare('UPDATE booking_mail SET state=?,stamp=? WHERE token=?')
 let sending=false
 async function dispatch(now=new Date()){
  const c=config()
  if(sending||!c.instant)return
  const pending=new Set(db.prepare("SELECT token FROM booking_mail WHERE state='Pending'").all().map(x=>x.token))
  if(!pending.size)return
  const batch=[],lines=[]
  for(const {r,arrival,short,lead,pack,keys} of candidates([...watcher.rows(),...savedRows()],now)){
   const fresh=keys.filter(k=>pending.delete(k))
   if(!fresh.length)continue
   batch.push(...fresh)
   const reasons=[short&&(lead===0?'Same-day booking':'Booked '+lead+' day'+(lead===1?'':'s')+' before check-in'),pack&&'Package booked'].filter(Boolean)
   lines.push([reasons.join(' · '),r.room?'Room '+r.room:'Unassigned room',r.id&&'Reservation '+r.id,
    (r.start?'Check-in ':'Service date ')+arrival,r.booked&&(r.estimated?'Gmail receipt date (estimated booking date) ':'Booked ')+r.booked,pack&&'Package · '+pack].filter(Boolean).join('\n'))
  }
  for(const key of pending)change.run('Inactive',local(now),key)
  if(!batch.length)return
  const subject='Saint George Hotel | Booking alert | '+lines.length+' reservation'+(lines.length===1?'':'s')
  const text=subject+'\n\n'+lines.join('\n\n')+'\n\nOpen GuestDesk → Alerts and confirm details in the reservation system.'
  sending=true
  try{
   for(const key of batch)change.run('Sending',local(now),key)
   let state='Accepted by mail server'
   try{await deliver(c,{subject,text})}catch{state='Unconfirmed'}
   for(const key of batch)change.run(state,local(new Date()),key)
  }finally{sending=false}
  if(db.prepare("SELECT 1 FROM booking_mail WHERE state='Pending' LIMIT 1").get())await dispatch()
 }
 const latest=()=>db.prepare('SELECT * FROM weekly_runs ORDER BY day DESC LIMIT 1').get()
 function info(now=new Date()){
  const c=config(),{secret,firstDay,...safe}=c
  const bookingLast=db.prepare("SELECT state,stamp FROM booking_mail WHERE state NOT IN ('Existing','Inactive') ORDER BY stamp DESC,rowid DESC LIMIT 1").get()
  const unconfirmed=!!db.prepare("SELECT 1 FROM booking_mail WHERE state='Unconfirmed' LIMIT 1").get()
  return {...safe,bookingLast,unconfirmed,connected:!!secret,...schedule(c,now),last:latest()}
 }
 function report(start){
  const end=add(start,6)
  const days=Array.from({length:7},(_,n)=>add(start,n))
  const rows=JSON.parse(db.prepare("SELECT unseal('calendar_store.payload',payload) AS payload FROM calendar_store WHERE id=1").get().payload)?.rows||[]
  const headings=['Daily notes','Housekeeping reports','Reservation notes','Guest requests','Rate types','Special occasions']
  const sections=headings.map(()=>[])
  const seen=new Set()
  const push=(i,line)=>{if(!seen.has(i+line)){seen.add(i+line);sections[i].push(line)}}
  for(const note of db.prepare("SELECT day,unseal('shift_notes.note',note) AS note,unseal('shift_notes.occasion',occasion) AS occasion FROM shift_notes WHERE day BETWEEN ? AND ? ORDER BY day").all(start,end)){
   if(note.note)push(0,dayName(note.day)+' · '+note.note)
   if(note.occasion)push(5,dayName(note.day)+' · '+note.occasion)
  }
  const range=r=>r.start&&r.end?[r.start,r.end]:[r.service,r.service]
  const room=r=>r.room?'Room '+r.room:'Room unassigned'
  for(const day of days){
   const stays=rows.filter(r=>{const [a,b]=range(r);return a<=day&&day<=b})
   const lines=stays.map(r=>{
    const state=r.start&&r.end?day===r.end?'Departure':day===r.start?'Arrival':'Stayover':r.state
    return [room(r),state,r.checked?.includes(day)?'Checked':'Unchecked',r.task,packageReady(r,r.task)&&'Package prepared'].filter(Boolean).join(' · ')
   })
   sections[1].push(dayName(day)+' — '+(lines.length?lines.length+' stays\n  '+lines.join('\n  '):'No saved stays'))
  }
  for(const r of rows){
   const [a,b]=range(r)
   if(!a||!b||a>end||b<start)continue
   const tag=dayName(a)+(a!==b?' – '+dayName(b):'')+' · '+room(r)+' · '
   if(r.daily)push(0,tag+r.daily)
   if(r.notes)push(2,tag+r.notes)
   if(r.request)push(3,tag+r.request)
   sections[4].push(tag+(r.rate||'Rate missing')+(r.task?' · '+r.task:''))
   if(r.occasion)push(5,tag+r.occasion)
   else{
    const hint=[r.task,r.notes,r.request].filter(Boolean).find(v=>/anniversary|birthday|celebration|honeymoon|wedding|special occasion/i.test(v))
    if(hint)push(5,tag+'Verify · '+hint)
   }
  }
  for(const r of db.prepare("SELECT room,kind,unseal('requests.body',body) AS body,status,created FROM requests WHERE kind IN ('Service','Message','Extra','Preferences') ORDER BY created").all()){
   const day=local(r.created).slice(0,10)
   if((day>=start&&day<=end)||!['Completed','Declined'].includes(r.status)){
    const line=dayName(day)+' · Pilot room '+r.room+' · '+r.status+' · '+r.body
    sections[3].push(line)
    if(/birthday|anniversary|special occasion|celebration|wedding|honeymoon/i.test(r.body))push(5,'Verify · '+line)
   }
  }
  const subject='The Saint George Hotel | Weekly overview | '+start+' – '+end
  return {subject,text:subject+'\nSaved calendar and phone pilot · Includes outstanding phone requests.\n'+headings.map((h,i)=>'\n'+h.toUpperCase()+'\n'+(sections[i].join('\n')||'None recorded')).join('\n')+'\n'}
 }
 let busy=false
 async function tick(now=new Date()){
  const c=config(),s=schedule(c,now)
  if(!c.enabled||!s.due||s.day<c.firstDay||busy)return
  const claim=db.prepare("INSERT OR IGNORE INTO weekly_runs VALUES(?,'Sending',?)").run(s.day,local(now))
  if(!claim.changes)return
  busy=true
  try{
   await deliver(c,report(s.day))
   db.prepare("UPDATE weekly_runs SET status='Accepted by mail server' WHERE day=?").run(s.day)
  }catch{db.prepare("UPDATE weekly_runs SET status='Delivery unconfirmed. Check Gmail.' WHERE day=?").run(s.day)}
  finally{busy=false}
 }
 function route(req,post,input,send){
  const c=config(),s=info()
  if(!post){
   if(req.url==='/api/weekly')return send(200,s)
   if(req.url==='/api/weekly/preview')return send(200,report(s.next))
   if(req.url==='/api/weekly/notes')return send(200,db.prepare("SELECT day,unseal('shift_notes.note',note) AS note,unseal('shift_notes.occasion',occasion) AS occasion FROM shift_notes ORDER BY day DESC").all())
  }
  if(post&&req.url==='/api/weekly/notes'){
   const {day,note,occasion}=input
   if(!/^\d{4}-\d\d-\d\d$/.test(day)||!Number.isFinite(Date.parse(day))||add(day,0)!==day||typeof note!=='string'||typeof occasion!=='string'||note.length>3000||occasion.length>500)return send(400)
   db.prepare("INSERT OR REPLACE INTO shift_notes VALUES(?,seal('shift_notes.note',?),seal('shift_notes.occasion',?))").run(day,note.trim(),occasion.trim())
   return send(200,{})
  }
  if(post&&req.url==='/api/weekly/retry'){
   if(!c.instant||sending||input.confirm!==true)return send(409,{error:'Enable alerts and wait for pending delivery first.'})
   db.exec("UPDATE booking_mail SET state='Pending' WHERE state='Unconfirmed'")
   setImmediate(()=>dispatch().catch(()=>console.error('Booking email unavailable')))
   return send(200,info())
  }
  if(post&&req.url==='/api/weekly'){
   const {to,from,enabled,instant=c.instant}=input
   const valid=a=>typeof a==='string'&&a.length<=254&&/^[a-z0-9_.+-]+@[a-z0-9.-]+\.[a-z]{2,}$/i.test(a)
   if(typeof instant!=='boolean'||typeof enabled!=='boolean'||typeof to!=='string'||typeof from!=='string'||to&&!valid(to)||from&&!valid(from))return send(400,{error:'Check the schedule and email addresses.'})
   let secret=from===c.from&&!input.disconnect?c.secret:''
   if(input.password&&!input.disconnect){
    const pass=input.password.replace(/\s/g,'')
    if(!from||!/^[a-zA-Z0-9]{16}$/.test(pass))return send(400,{error:'Enter the sender and a 16-character Gmail app password.'})
    try{secret=protect(pass)}catch{return send(400,{error:'Windows could not encrypt the app password. Settings unchanged.'})}
   }
   if((enabled||instant)&&(!to||!from||!secret))return send(400,{error:'Enter a recipient, sender and Gmail app password before enabling.'})
   const firstDay=c.enabled?c.firstDay:s.next
   db.exec('BEGIN IMMEDIATE')
   try{
    if(instant&&!c.instant)queue(savedRows(),true)
    if(!instant||to!==c.to)db.exec("UPDATE booking_mail SET state='Inactive' WHERE state IN ('Pending','Unconfirmed')")
    db.prepare("INSERT OR REPLACE INTO weekly_config VALUES(1,seal('weekly_config.json',?))").run(JSON.stringify({to,from,enabled,instant,secret,firstDay}))
    db.exec('COMMIT')
   }catch(e){db.exec('ROLLBACK');throw e}
   watcher.restart()
   return send(200,info())
  }
  return send(404)
 }
 return {tick,info,report,route,queue,dispatch,watcher}
}
module.exports={weekly,schedule,protect}
