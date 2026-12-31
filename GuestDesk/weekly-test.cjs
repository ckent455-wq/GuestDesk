'use strict'
const {weekly,schedule,protect}=require('./weekly.cjs')
const {DatabaseSync}=require('node:sqlite')
const assert=require('node:assert/strict')
const fs=require('node:fs'),path=require('node:path'),os=require('node:os')
const {spawn}=require('node:child_process')
const {chromium}=require('playwright')
const dir=fs.mkdtempSync(path.join(os.tmpdir(),'GuestDesk-week-'))
const base='http://127.0.0.1:4391'
let child
async function boot(){
 const cwd=process.argv[2]||process.cwd()
 child=spawn(process.argv[2]?path.join(cwd,'runtime/node.exe'):process.execPath,['GuestDesk/server.cjs'],{cwd,windowsHide:true,env:{...process.env,GUESTDESK_DATA:dir,GUESTDESK_PORT:'4391'}})
 for(let i=0;i<150;i++){
  try{if((await fetch(base+'/api/health')).ok)return}catch{}
  await new Promise(r=>setTimeout(r,100))
 }
 throw Error('Server failed to start')
}
async function stop(){
 if(child&&child.exitCode===null&&!child.killed)await new Promise(resolve=>{child.once('exit',resolve);child.kill()})
}
async function test(){
 const b=await chromium.launch({channel:'msedge'})
 try{
  await boot()
  const p=await b.newPage()
  p.setDefaultTimeout(5000)
  p.on('pageerror',error=>{throw error})
  await require('./test-login.cjs')(base,dir,p)
  await p.goto(base)
  await p.locator('#shortcuts').getByRole('button',{name:'Today',exact:true}).click()
  const click=name=>p.getByRole('button',{name,exact:true}).click()
  const save=async()=>{await p.click('#weeklyForm button.primary');await p.waitForSelector('#modal',{state:'hidden'})}
  await click('Email settings')
  await p.fill('#weeklyTo','test@example.invalid')
  await p.check('#weeklyOn')
  await p.click('#weeklyForm button.primary')
  await p.waitForSelector('#weeklyError:not(:empty)')
  await p.uncheck('#weeklyOn')
  await save()
  await click('Daily notes & occasions')
  const next=await p.inputValue('#weeklyDate')
  assert.equal(new Date(next).getUTCDay(),1)
  await p.fill('#weeklyNote','Lobby inspection')
  await p.fill('#weeklyOccasion','Team lunch')
  await save()
  await p.evaluate(()=>go(12))
  const add=n=>new Date(Date.parse(next)+86400000*n).toISOString().slice(0,10)
  const csv='Room,Rate Type,Arrival,Departure,Reservation Notes,Daily Notes,Guest Requests,Special Occasions,Package\n105,ROM,'+next+','+add(6)+',Pillows,Check flowers,Late arrival,Birthday,Flowers\n106,ROM,'+add(7)+','+add(8)+',Outside range,,,,'
  await p.setInputFiles('#uploadReport',{name:'test.csv',mimeType:'text/csv',buffer:Buffer.from(csv)})
  await p.click('#saveImport')
  await p.waitForSelector('#saveImport',{state:'detached'})
  await p.close()
  await stop()
  const db=new DatabaseSync(path.join(dir,'pilot.sqlite'))
  require('./vault.cjs').vault(db)
  const insert=db.prepare("INSERT INTO requests(kind,body,status,created) VALUES('Service',seal('requests.body',?),?,?)")
  insert.run('Old towels','In progress',Date.now()-20*86400000)
  insert.run('Old closed','Completed',Date.now()-20*86400000)
  db.close()
  await boot()
  const q=await b.newPage()
  q.setDefaultTimeout(5000)
  await require('./test-login.cjs')(base,dir,q)
  await q.goto(base)
  await q.locator('#shortcuts').getByRole('button',{name:'Today',exact:true}).click()
  await q.getByText('test@example.invalid').waitFor()
  await q.getByText('Preview week',{exact:true}).click()
  const text=await q.innerText('#body pre')
  for(const value of ['DAILY NOTES','HOUSEKEEPING REPORTS','RESERVATION NOTES','GUEST REQUESTS','RATE TYPES','SPECIAL OCCASIONS','Old towels','Team lunch','Lobby inspection','Pillows','Check flowers','Late arrival','Birthday','Flowers','ROM','Departure',add(6)])assert.ok(text.includes(value),value+' missing from '+text)
  assert.doesNotMatch(text,/Outside range|Old closed/)
  await stop()
  // Only injected transport is used below, after stopping the HTTP server.
  const testDB=new DatabaseSync(path.join(dir,'pilot.sqlite')),sent=[]
  require('./vault.cjs').vault(testDB)
  const mail=weekly(testDB,async(c,r)=>{sent.push(r.text)})
  const password='abcdefghijklmnop'
  assert.equal(protect(protect(password),true),password)
  mail.route({url:'/api/weekly'},true,{enabled:true,to:'new@example.invalid',from:'from@example.invalid',password},(status,s)=>{
   assert.equal(status,200)
   assert.equal(s.time,'07:00')
   assert.ok(s.connected&&!s.secret)
  })
  for(const [date,hour] of [['2030-01-07',13],['2030-07-01',12]]){
   const at=Date.parse(date+'T'+hour+':00Z')
   assert.equal(schedule(mail.info(),new Date(at-1)).due,false)
   assert.equal(schedule(mail.info(),new Date(at)).due,true)
  }
  const due=new Date(next+'T13:00Z')
  await mail.tick(new Date(next+'T11:59Z'))
  assert.equal(sent.length,0)
  await mail.tick(due)
  await weekly(testDB,async()=>sent.push('duplicate')).tick(due)
  assert.deepEqual(sent,[text])
  assert.equal(mail.info().last.status,'Accepted by mail server')
  await weekly(testDB,async()=>{throw Error()}).tick(new Date(add(7)+'T13:00Z'))
  assert.match(mail.info().last.status,/unconfirmed/)
  testDB.close()
  console.log('Weekly settings, import, notes, restart, date boundaries, open requests, DPAPI, DST, simulated success/failure and duplicate suppression passed')
 }finally{await stop();await b.close()}
}
test().catch(e=>{console.error(e);process.exitCode=1})
