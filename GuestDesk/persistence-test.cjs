const {chromium}=require('playwright'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),os=require('node:os'),{spawn}=require('node:child_process')
const dir=fs.mkdtempSync(path.join(os.tmpdir(),'GuestDesk-calendar-')),base='http://127.0.0.1:4361'
const cwd=process.argv[2]||process.cwd()
let server,cookie
async function boot(){
 server=spawn(process.argv[2]?path.join(cwd,'runtime/node.exe'):process.execPath,['GuestDesk/server.cjs'],{cwd,windowsHide:true,env:{...process.env,GUESTDESK_DATA:dir,GUESTDESK_PORT:4361}})
 for(let i=0;i<150;i++){try{if((await fetch(base+'/api/health')).ok)return}catch{}await new Promise(r=>setTimeout(r,100))}
 throw Error('No test server')
}
async function stop(){if(server&&server.exitCode===null){const done=new Promise(r=>server.once('exit',r));server.kill();await done}}
const csv='Reservation ID,Guest Name,Room,Room Type,Arrival,Departure,Rate Code,Notes,Status\n'
const first='A01,Guest One,105,King,12/31/2030,1/2/2031,ROM,Two pillows,Booked'
const other='A02,Guest Two,106,Suite,1/5/2031,1/7/2031,CELEB,Card,Booked'
;(async()=>{
 const b=await chromium.launch({channel:'msedge'})
 try{
 await boot()
 let p
 async function open(){
  p=await b.newPage();p.setDefaultTimeout(3500);p.on('pageerror',e=>{throw e})
  cookie=await require('./test-login.cjs')(base,dir,p)
  await p.goto(base+'/#housekeeping');await p.waitForSelector('#uploadReport',{state:'attached'})
 }
 const upload=async rows=>{
  await p.setInputFiles('#uploadReport',{name:'test.csv',mimeType:'text/csv',buffer:Buffer.from(csv+rows)})
  await p.click('#saveImport');await p.waitForSelector('#saveImport',{state:'detached'})
 }
 const state=async()=> (await (await fetch(base+'/api/calendar',{headers:{cookie}})).json())
 const day=async d=>{await p.fill('#prepDay',d);await p.waitForFunction(day=>prep.day===day,d)}
 await open()
 await upload(first+'\n'+other)
 assert.equal((await state()).value.rows.length,2)
 await p.locator('.hkRow input').check()
 await p.waitForFunction(()=>revision===2)
 await day('2031-01-01')
 assert(!await p.locator('.hkRow input').isChecked())
 assert.match(await p.innerText('#hkResults'),/Two pillows/)
 await p.close();await stop();await boot();await open()
 assert(await p.locator('.hkRow input').isChecked())
 await upload(first)
 assert.equal((await state()).value.rows.length,2)
 assert(await p.locator('.hkRow input').isChecked())
 await upload(first.replace('Two pillows','Changed request'))
 assert(!await p.locator('.hkRow input').isChecked())
 await day('2031-01-05')
 assert.match(await p.innerText('#hkResults'),/Celebration package/)
 await p.getByText('Guest calendar',{exact:true}).last().click()
 assert.match(await p.innerText('#calList'),/Guest Two/)
 await p.click('[data-date="2031-01-02"]')
 assert.match(await p.innerText('#calList'),/Changed request/)
 assert.match(await p.innerText('#calList'),/Romance package/)
 await p.reload();await p.waitForSelector('#uploadReport',{state:'attached'})
 assert.equal(await p.evaluate(async()=> (await fetch('/api/calendar',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({revision:0,value:null})})).status),409)
 p.on('dialog',d=>d.accept())
 await upload(other.replace('Booked','Cancelled'))
 assert.equal((await state()).value.rows.length,1)
 await p.getByText('Clear report',{exact:true}).click();await p.getByText('Clear list',{exact:true}).click()
 await p.waitForFunction(()=>!prep)
 assert.equal((await state()).value,null)
 console.log('Restart, per-day checks, calendar, merge, package change, stale write, cancellation and clear passed')
 }finally{await b.close();await stop()}
})()
