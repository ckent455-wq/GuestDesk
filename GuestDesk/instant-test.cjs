'use strict'
const assert=require('node:assert/strict')
const path=require('node:path'),fs=require('node:fs'),os=require('node:os')
const {spawn}=require('node:child_process')
const {chromium}=require('playwright')
const root=process.argv[2]||process.cwd()
const dir=fs.mkdtempSync(path.join(os.tmpdir(),'guestdesk-mail-'))
const base='http://127.0.0.1:4397'
const log=path.join(dir,'outbox')
const stub=path.join(dir,'stub.cjs')
// Replace SMTP only inside the isolated test server. Block network delivery even if the transport changes.
fs.writeFileSync(stub,`
const fs=require('node:fs')
const imap=require(require('node:path').resolve('GuestDesk/node_modules/imapflow'))
const inboxPath=${JSON.stringify(log+'.inbox')}
imap.ImapFlow=class extends require('node:events').EventEmitter{
 async connect(){}
 async mailboxOpen(name,opts){
  if(name!=='INBOX'||!opts.readOnly)throw Error('Unexpected mailbox')
  this.mailbox={uidValidity:1}
  this.timer=setInterval(()=>{if(fs.existsSync(inboxPath)&&!this.seen){this.seen=true;this.emit('exists')}},100)
 }
 async noop(){}
 async search(){this.messages=fs.existsSync(inboxPath)?JSON.parse(fs.readFileSync(inboxPath)):[];return this.messages.map((_,i)=>i+1)}
 async fetchOne(uid,q){
  const m=this.messages[uid-1]
  if(!q.source)return {envelope:{from:[{address:m.from}],subject:m.subject},internalDate:new Date(),size:500}
  if(m.from!=='pulse@example.invalid')throw Error('Unexpected message download')
  return {source:Buffer.from(['From: '+m.from,'Subject: '+m.subject,'Content-Type: text/'+(m.type||'plain'),'',m.text].join('\\r\\n'))}
 }
 close(){clearInterval(this.timer);this.emit('close')}
}
const mail=require(require('node:path').resolve('GuestDesk/node_modules/nodemailer'))
require('node:tls').connect=()=>{throw Error('Network delivery disabled')}
mail.createTransport=()=>({sendMail:async m=>{
 if(fs.existsSync(${JSON.stringify(log+'.fail')}))throw Error('Failure')
 fs.appendFileSync(${JSON.stringify(log)},JSON.stringify(m)+'\\n')
 return {accepted:[m.to]}
}})
`)
const messages=()=>fs.existsSync(log)?fs.readFileSync(log,'utf8').trim().split('\n').map(x=>JSON.parse(x)):[]
let server,cookie
async function boot(){
 server=spawn(process.argv[2]?path.join(root,'runtime/node.exe'):process.execPath,['--require',stub,'GuestDesk/server.cjs'],{cwd:root,windowsHide:true,env:{...process.env,GUESTDESK_DATA:dir,GUESTDESK_PORT:'4397'}})
 for(let i=0;i<150;i++){
  try{if((await fetch(base+'/api/health')).ok){cookie=await require('./test-login.cjs')(base,dir);return}}catch{}
  await new Promise(r=>setTimeout(r,100))
 }
 throw Error('Server not ready')
}
async function stop(){
 if(server&&!server.killed&&server.exitCode===null)await new Promise(r=>{server.once('exit',r);server.kill()})
}
async function api(route,data){
 const res=await fetch(base+'/api/'+route,data?{method:'POST',headers:{cookie,Origin:base,'Content-Type':'application/json'},body:JSON.stringify(data)}:{headers:{cookie}})
 assert.equal(res.status,200)
 return res.json()
}
async function waitForState(state){
 for(let n=0;n<150;n++){
  if((await api('weekly')).bookingLast?.state===state)return
  await new Promise(r=>setTimeout(r,100))
 }
 throw Error('Delivery state missing '+state)
}
;(async()=>{
 const b=await chromium.launch({channel:'msedge'})
 try{
  await boot()
  const {day}=await api('weekly')
  const plus=n=>new Date(Date.parse(day)+86400000*n).toISOString().slice(0,10)
  const row=(id,n,task='')=>({id:String(id),guest:'Private Name',room:String(100+id),start:plus(n),end:plus(n+2),booked:day,checked:[],task,notes:'Private notes',service:day})
  let revision=0
  const save=async rows=>{revision=(await api('calendar',{revision,value:{rows,day,saved:Date.now()}})).revision}
  const old=row(1,1)
  await save([old])
  const p=await b.newPage()
  p.setDefaultTimeout(12000)
  await require('./test-login.cjs')(base,dir,p)
  await p.goto(base)
  await p.evaluate(()=>go(7))
  await p.locator('#instantStatus button').click()
  await p.fill('#weeklyTo','manager@example.invalid')
  await p.fill('#weeklyFrom','hotel@example.invalid')
  await p.fill('#weeklyPass','abcdefghijklmnop')
  await p.check('#instantOn')
  await p.click('#weeklyForm .primary')
  await p.waitForSelector('#modal',{state:'hidden'})
  const info=await api('weekly')
  assert.ok(info.instant&&!info.enabled&&!info.secret)
  const future=row(5,8)
  const rows=[old,row(2,0),row(3,1),row(4,2,'Flowers'),future,row(6,10,'Breakfast'),row(7,3),{...row(8,1),status:'Cancelled'},{...row(9,0),booked:''}]
  await save(rows)
  await waitForState('Accepted by mail server')
  assert.equal(messages().length,1)
  const m=messages()[0]
  assert.equal(m.to,'manager@example.invalid')
  assert.match(m.subject,/4 reservations/)
  for(const term of ['Same-day','1 day','2 days','Flowers','Breakfast'])assert.ok(m.text.includes(term))
  assert.doesNotMatch(m.text,/Private|Room 101|Room 107|Room 108|Room 109/)
  await stop()
  await boot()
  await save(rows)
  await api('weekly')
  assert.equal(messages().length,1)
  future.task='Cake'
  await save(rows)
  await waitForState('Accepted by mail server')
  assert.equal(messages().length,2)
  assert.match(messages()[1].text,/Cake/)
  fs.writeFileSync(log+'.fail','')
  rows.push(row(10,2))
  await save(rows)
  await waitForState('Unconfirmed')
  await save(rows)
  assert.equal(messages().length,2)
  fs.unlinkSync(log+'.fail')
  await api('weekly/retry',{confirm:true})
  await waitForState('Accepted by mail server')
  assert.equal(messages().length,3)
  await require('./test-login.cjs')(base,dir,p)
  await p.reload()
 await p.locator('#shortcuts').getByRole('button',{name:'Today',exact:true}).click()
  await p.waitForSelector('#weeklyCard')
  await p.evaluate(()=>go(7))
  await p.click('#gmailStatus button')
  await p.fill('#mailSender','pulse@example.invalid')
  await p.click('#gmailForm summary')
  await p.fill('#mailExample','Check-in: '+plus(9)+'\nPackage: Cake')
  await p.click('#parseMail')
  await p.waitForFunction(()=>document.getElementById('mailResult').textContent.includes('Would trigger'))
  await p.check('#mailWatch')
  await p.click('#gmailForm button.primary')
  await p.waitForSelector('#modal',{state:'hidden'})
  const sample=(id,text,subject='New reservation')=>({from:'pulse@example.invalid',subject,text:'Reservation ID: '+id+'\nCheck-in: '+plus(1)+'\n'+text})
  await p.evaluate(d=>{go(13);calSelect(d)},plus(7))
  const ordinary=(id,n,subject='New reservation')=>({from:'pulse@example.invalid',subject,text:['Reservation ID: '+id,'Guest name: Test Arrival','Room: 210','Check-in: '+plus(n),'Check-out: '+plus(n+2),'Room type: King','Guests: 2','Reservation notes: Upper floor'].join('\n')})
  const incoming=[ordinary('NORMAL1',6),ordinary('NORMAL1',7,'Reservation modified'),ordinary('DROP1',8),sample('DROP1','','Reservation cancelled'),sample('A91','Room: 209'),sample('A91','Room: 209'),
   {...sample('B92',''),type:'html',text:'<table><tr><td>Reservation ID</td><td>B92</td></tr><tr><td>Arrival</td><td>'+plus(9)+'</td></tr><tr><td>Rate type</td><td>ROM</td></tr></table>'},
   {...sample('C93',''),from:'random@example.invalid'},sample('D94','Package: Flowers','Reservation cancelled'),
   {from:'pulse@example.invalid',subject:'New reservation',text:'Unable to parse'}]
  fs.writeFileSync(log+'.inbox',JSON.stringify(incoming))
  for(let i=0;i<150&&messages().length<4;i++)await p.waitForTimeout(100)
  const state=await api('gmail')
  assert.equal(state.status,'Watching Gmail')
  assert.equal(state.active.length,2)
  assert.equal(state.review,1)
  assert.equal(messages().length,4)
  assert.match(messages()[3].text,/Romance package/)
  assert.match(messages()[3].text,/estimated booking date/)
  assert.doesNotMatch(messages()[3].text,/C93|D94/)
  await p.waitForFunction(()=>document.querySelector('#calList').innerText.includes('Test Arrival'))
  assert.match(await p.innerText('#calList'),/Upper floor/)
  const snapshot=await api('calendar')
  const gmailRows=snapshot.value.rows.filter(r=>r.gmail)
  assert.equal(gmailRows.length,3)
  assert.equal(gmailRows.filter(r=>r.id==='A91').length,1)
  assert.equal(gmailRows.find(r=>r.id==='A91').service,plus(1))
  assert.equal(gmailRows.find(r=>r.id==='NORMAL1').start,plus(7))
  assert.equal(gmailRows.find(r=>r.id==='NORMAL1').end,plus(9))
  assert.ok(!gmailRows.some(r=>r.id==='DROP1'))
  assert.ok((await api('directory')).people.some(r=>r.name==='Test Arrival'))
  await p.evaluate(d=>calSelect(d),plus(8))
  assert.match(await p.innerText('#calList'),/NORMAL1/)
  await p.evaluate(d=>calSelect(d),plus(1))
  assert.match(await p.innerText('#calList'),/Verify checkout/)
  await p.evaluate(()=>go(12))
  await p.fill('#prepDay',plus(9))
  await p.locator('.hkRow').filter({hasText:'Romance package'}).filter({hasText:'Gmail'}).waitFor()
  const merged=await p.evaluate(()=>mergeCalendar(prep.calendar,[{id:'B92',room:'211',start:prep.calendar.find(r=>r.id==='B92').start,end:'2099-01-01',guest:'Report Guest'}],false))
  assert.equal(merged.filter(r=>r.id==='B92').length,1)
  assert.equal(merged.find(r=>r.id==='B92').room,'211')
  revision=snapshot.revision
  incoming.push(sample('10','','Reservation cancelled'))
  fs.writeFileSync(log+'.inbox',JSON.stringify(incoming))
  await api('gmail/check',{})
  for(let i=0;i<60&&(await api('gmail')).review<2;i++)await p.waitForTimeout(100)
  assert.equal((await api('gmail')).review,2)
  assert.ok((await api('calendar')).value.rows.some(r=>r.id==='10'))
  assert.equal(messages().length,4)
  await api('weekly',{enabled:false,instant:false,from:info.from,to:info.to})
  await save([...snapshot.value.rows,row(11,0)])
  assert.equal(messages().length,4)
  await stop();await boot()
  assert.equal((await api('calendar')).value.rows.filter(r=>r.gmail).length,3)
  console.log('Gmail calendar, ordinary arrivals, live refresh, stayovers, partial dates, change, cancellation, report merge and restart passed')
  console.log('Read-only Gmail monitoring, sender filter, preview, IMAP event, HTML package, short notice, review and cancellation passed')
  console.log('Instant email settings, save trigger, timing, packages, deduplication after restart, no backfill, retry and disable passed with mock SMTP')
 }finally{await b.close();await stop()}
})().catch(e=>{console.error(e);process.exitCode=1})
