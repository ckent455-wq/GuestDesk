'use strict'
const {ImapFlow}=require('imapflow')
const {convert}=require('html-to-text')
const PostalMime=require('postal-mime')
const {createHash}=require('node:crypto')
const {bookingNotices}=require('./booking-rules.js')
const localDay=now=>new Intl.DateTimeFormat('sv-SE',{timeZone:'America/Chicago'}).format(now)
const hash=s=>createHash('sha256').update(s).digest('hex')
function date(raw){
 const s=raw.replace(/^(\d{4}-\d\d-\d\d)T/,'$1 ').replace(/^(mon|tue|wed|thu|fri|sat|sun)[a-z]*,?\s+/i,'').replace(/(\d)(st|nd|rd|th)\b/gi,'$1')
 let parts=s.match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})\b/i)
 let y,m,d
 if(parts)[,y,m,d]=parts
 else if(parts=s.match(/^(\d{1,2})[-/](\d{1,2})[-/](\d{4})\b/))[,m,d,y]=parts
 else if(parts=s.match(/^([a-z]+)\s+(\d{1,2}),?\s+(\d{4})\b/i)){
  y=parts[3];d=parts[2];m='jan feb mar apr may jun jul aug sep oct nov dec'.split(' ').indexOf(parts[1].slice(0,3).toLowerCase())+1
 }else return ''
 const result=[y,String(m).padStart(2,'0'),String(d).padStart(2,'0')].join('-')
 return Number.isFinite(Date.parse(result))&&new Date(result).toISOString().startsWith(result)?result:''
}
function parseBooking(subject,text,received,rates={}){
 const lines=(subject+'\n'+text).replace(/\r/g,'').split('\n').map(x=>x.replace(/\s+/g,' ').trim()).filter(Boolean)
 function field(pattern){
  const re=new RegExp('^(?:'+pattern+')(?:\\s*[:#–-]\\s*|\\s+|$)(.*)$','i')
  for(const [i,line] of lines.entries()){
   const match=line.match(re)
   if(match)return (match[1]||lines[i+1]||'').slice(0,160)
  }
  return ''
 }
 const id=field('(?:expedia|booking|reservation|confirmation|itinerary)(?: (?:id|number|no\\.?|code|reference))|confirmation #|reservation #|itinerary #').match(/^[a-z0-9_-]{2,50}\b/i)?.[0]||
  subject.match(/(?:reservation|confirmation|itinerary|booking)\s*#\s*([a-z0-9_-]{2,50})/i)?.[1]||''
 const cancelled=/\b(cancelled|canceled|cancellation|no[- ]show)\b/i.test(subject+' '+field('status|event|reservation status'))
 if(cancelled)return {kind:'cancelled',id}
 const start=date(field('check[ -]?in(?: date)?|arrival(?: date)?|arriving|date of arrival'))
 const end=date(field('check[ -]?out(?: date)?|departure(?: date)?|departing|date of departure'))
 const rawBooked=field('booking date|date booked|booked on|reservation date|created on|date created|booked at')
 const modified=/modif|updated|changed/i.test(subject+' '+field('event'))
 const booked=rawBooked?date(rawBooked):modified?'':localDay(received)
 const rate=field('rate (?:type|code|plan)').toUpperCase()
 const room=field('room(?: number| no\\.?)?|unit number').match(/^[a-z]?\d{1,5}[a-z]?$/i)?.[0]||''
 const explicit=field('packages?(?: booked| name)?|add[ -]?ons?|extras|amenities')
 const task=[...new Set([Object.hasOwn(rates,rate)?rates[rate]:'',explicit].filter(v=>v&&!/^(none|n\/a|no packages?|0|-|not applicable)$/i.test(v)))].join(' + ')
 if(!start||end&&end<start||!id&&!/booking|reservation|expedia|itinerary|confirmation/i.test(subject))return {kind:'review'}
 const guest=field('guest name|primary guest|guest full name|name of guest|booked by|guest(?!s| requests?| notes?| email)')
 const unitType=field('room type|unit type|accommodation')
 const partySize=field('number of guests|guests|party size|occupancy')
 const notes=field('reservation notes?|booking notes?|guest notes?')
 const request=field('special requests?|guest requests?')
 const occasion=field('special occasion|occasion')
 const row={id,room,start,end,booked,task,estimated:!rawBooked&&!!booked,guest,unitType,partySize,notes,request,occasion,rate,packageSpecified:!!explicit||Object.hasOwn(rates,rate)}
 if(require('./payment-guard.js').paymentRisk(row))return {kind:'review'}
 const kind=bookingNotices([{...row,pack:task}],localDay(received)).items.length?'alert':!booked||booked>start?'review':'ordinary'
 return {kind,row,modified}
}
function inbox(db,{config,unlock,queue,dispatch,syncCalendar,create=options=>new ImapFlow(options)}){
 db.exec("CREATE TABLE IF NOT EXISTS gmail_state(id INTEGER PRIMARY KEY,data TEXT); CREATE TABLE IF NOT EXISTS gmail_alerts(k TEXT PRIMARY KEY,data TEXT)")
 const state=()=>JSON.parse(db.prepare("SELECT unseal('gmail_state.data',data) AS data FROM gmail_state WHERE id=1").get()?.data||'{}')
 const put=s=>db.prepare("INSERT OR REPLACE INTO gmail_state VALUES(1,seal('gmail_state.data',?))").run(JSON.stringify(s))
 const rows=()=>db.prepare("SELECT unseal('gmail_alerts.data',data) AS data FROM gmail_alerts").all().map(x=>JSON.parse(x.data))
 let client,running=false,again=false,retryAt=0,failures=0,status='Off',epoch=0
 const info=()=>{
  const s=state()
  const active=bookingNotices(rows().map(r=>({...r,pack:r.task})),localDay(new Date())).items
  return {watch:!!s.watch,sender:s.sender||'',subject:s.subject||'',status,last:s.last,calendarUpdated:s.calendarUpdated,review:s.review||0,active:active.map(({r})=>r)}
 }
 function record(s,parsed,uid){
  const result=syncCalendar?.(parsed)||{}
  if(result.changed)s.calendarUpdated=new Date().toISOString()
  const r=result.row||parsed.row
  const review=parsed.kind==='review'&&(!r?.booked||r.booked>r.start)
  if(review||result.review)s.review=(s.review||0)+1
  if(!review&&(parsed.id||r?.id))db.prepare("DELETE FROM gmail_alerts WHERE json_extract(unseal('gmail_alerts.data',data),'$.id')=?").run(parsed.id||r.id)
  if(r&&bookingNotices([{...r,pack:r.task}],localDay(new Date())).items.length){
   const key=hash(r.id||[s.validity,uid].join(':'))
   db.prepare("INSERT OR REPLACE INTO gmail_alerts VALUES(?,seal('gmail_alerts.data',?))").run(key,JSON.stringify({id:r.id,room:r.room,start:r.start,end:r.end,booked:r.booked,estimated:r.estimated,task:r.task}))
   queue([r])
  }
  s.cursor=uid
  put(s)
 }
 async function check(){
  if(!db.isOpen)return
  const c=config(),s=state(),generation=epoch
  if(!s.watch||!c.instant||!c.secret||s.account!==c.from){status=s.watch?'Paused · Check email settings':'Off';return}
  if(running){again=true;return}
  if(Date.now()<retryAt)return
  running=true
  try{
   if(!client){
    status='Connecting…'
    const conn=create({host:'imap.gmail.com',port:993,secure:true,auth:{user:c.from,pass:unlock(c.secret)},logger:false,connectionTimeout:15000,socketTimeout:180000,maxIdleTime:120000})
    client=conn
    conn.on('error',()=>{if(client===conn)conn.close()})
    conn.on('close',()=>{if(client===conn){client=null;status='Disconnected · Reconnecting'}})
    conn.on('exists',()=>{if(client===conn)void check()})
    await conn.connect()
    await conn.mailboxOpen('INBOX',{readOnly:true})
   }else await client.noop()
   const conn=client
   if(!conn||generation!==epoch)return
   const validity=String(conn.mailbox.uidValidity)
   if(s.validity!==validity){s.cursor=0;s.validity=validity}
   const filter={from:s.sender,uid:(s.cursor+1)+':*'}
   if(!s.cursor)filter.since=new Date(s.since-86400000)
   if(s.subject)filter.subject=s.subject
   const ids=await conn.search(filter,{uid:true})
   if(!Array.isArray(ids))throw Error()
   for(const uid of ids.filter(n=>n>s.cursor).sort((a,b)=>a-b)){
    if(generation!==epoch)return
    const meta=await conn.fetchOne(String(uid),{envelope:true,internalDate:true,size:true},{uid:true})
    if(!meta||new Date(meta.internalDate).getTime()<s.since||meta.envelope?.from?.[0]?.address?.toLowerCase()!==s.sender||
     (s.subject&&!meta.envelope.subject?.toLowerCase().includes(s.subject.toLowerCase()))){s.cursor=uid;continue}
    let parsed={kind:'review'}
    if(meta.size<=2000000){
     const msg=await conn.fetchOne(String(uid),{source:true},{uid:true})
     if(!msg?.source)throw Error()
     try{
      const mime=await PostalMime.parse(msg.source)
      if(mime.from?.address?.toLowerCase()===s.sender){
       const html=mime.html?convert(mime.html.slice(0,300000),{wordwrap:false,selectors:[{selector:'table',format:'dataTable'},{selector:'a',options:{ignoreHref:true}},{selector:'img',format:'skip'}]}):''
       parsed=parseBooking(mime.subject||'',(mime.text||'').slice(0,60000)+'\n'+html.slice(0,60000),new Date(meta.internalDate),s.rates)
      }
     }catch{}
    }
    if(generation!==epoch)return
    db.exec('BEGIN IMMEDIATE')
    try{record(s,parsed,uid);db.exec('COMMIT')}catch(e){db.exec('ROLLBACK');throw e}
   }
   if(generation!==epoch)return
   s.last=new Date().toISOString()
   put(s)
   failures=0;status='Watching Gmail'
   await dispatch()
  }catch{
   if(generation===epoch){
    status='Connection failed · Check Gmail access and app password. Retrying.'
    retryAt=Date.now()+Math.min(300000,15000*2**Math.min(failures++,5))
    const old=client;client=null;old?.close()
   }
  }finally{
   running=false
   if(again){again=false;setImmediate(check)}
  }
 }
 function restart(){
  epoch++;retryAt=0;failures=0
  const old=client;client=null;old?.close()
  status=state().watch?'Connecting…':'Off'
  if(state().watch)setImmediate(check)
 }
 function route(url,post,input,send){
  if(url==='/api/gmail'&&!post)return send(200,info())
  const c=config(),s=state()
  if(!post)return send(404)
  if(url==='/api/gmail/check'){retryAt=0;setImmediate(check);return send(200,info())}
  if(url==='/api/gmail/review'){put({...s,review:0});restart();return send(200,info())}
  const rates=Object.fromEntries((input.rates||[]).filter(a=>Array.isArray(a)&&a[2]).flatMap(a=>a.slice(0,2).map(k=>[String(k).toUpperCase(),String(a[2]).slice(0,240)])))
  if(url==='/api/gmail/preview')return send(200,parseBooking(String(input.subject||''),String(input.text||''),new Date(),rates))
  if(url!=='/api/gmail')return send(404)
  const sender=String(input.sender||'').trim().toLowerCase(),subject=String(input.subject||'').trim()
  if(typeof input.watch!=='boolean'||subject.length>150||/[\r\n]/.test(subject))return send(400)
  if(input.watch&&(!c.instant||!c.secret||!c.from))return send(400,{error:'Set up Gmail and enable immediate booking alerts in Email settings first.'})
  if(input.watch&&(!/^[a-z0-9_.+-]+@[a-z0-9.-]+\.[a-z]{2,}$/i.test(sender)||sender===c.from.toLowerCase()))return send(400,{error:'Enter the exact booking sender address, different from your own Gmail address.'})
  const keep=s.watch&&input.watch&&s.sender===sender&&s.subject===subject&&s.account===c.from
  put({...(keep?s:{since:Date.now()}),sender,subject,watch:input.watch,account:c.from,rates})
  restart()
  send(200,info())
 }
 return {check,restart,route,rows,info}
}
module.exports={inbox,parseBooking}
