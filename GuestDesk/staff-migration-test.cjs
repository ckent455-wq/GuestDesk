'use strict'
// Start the last installed build and its successor against the same disposable hotel.
const fs=require('node:fs'),path=require('node:path'),os=require('node:os'),assert=require('node:assert/strict')
const {randomBytes}=require('node:crypto'),{spawn}=require('node:child_process')
const [prior,build]=process.argv.slice(2)
const dir=fs.mkdtempSync(path.join(os.tmpdir(),'GuestDesk-migration-')),base='http://127.0.0.1:4381'
let child
async function start(cwd){
 child=spawn(path.join(cwd,'runtime/node.exe'),['GuestDesk/server.cjs'],{cwd,windowsHide:true,env:{...process.env,GUESTDESK_DATA:dir,GUESTDESK_PORT:'4381'}})
 for(let i=0;i<150;i++){
  if(child.exitCode!==null)throw Error('Server closed')
  try{if((await fetch(base+'/api/health')).ok)return}catch{}
  await new Promise(r=>setTimeout(r,100))
 }
 throw Error('Server did not start')
}
async function stop(){if(child&&child.exitCode===null){const done=new Promise(r=>child.once('exit',r));child.kill();await done}}
const call=(route,body,cookie='')=>fetch(base+'/api/'+route,{method:body?'POST':'GET',headers:{cookie,origin:base,'Content-Type':'application/json'},body:body?JSON.stringify(body):undefined})
const token=r=>r.headers.get('set-cookie').split(';')[0]
const code=()=>fs.readFileSync(path.join(dir,'staff-setup.txt'),'utf8').trim()
;(async()=>{
 try{
  await start(prior)
  const previous=randomBytes(24).toString('hex'),password=randomBytes(24).toString('hex')
  const first=token(await call('staff/login',{code:code(),password:previous}))
  const value={inventory:['104'],stays:[{id:'demo1',guest:'Fictional Guest',room:'104',status:'Reserved',start:'2030-01-01',end:'2030-01-02',plan:'Standard',party:1,prices:[12000],items:[{type:'Payment',amount:-2500,memo:'Test',day:'2029-12-29'}]}],plans:[{name:'Standard',base:12000,weekend:13000,min:1,start:'',end:'',stop:false}],work:[],house:{'room:104':{state:'Clean',owner:'Demo'}}}
  assert.equal((await call('property',{value,revision:0,calendarRevision:0},first)).status,200)
  await stop();await start(build)
  assert((await (await fetch(base)).text()).includes('data-migration="true"'))
  const login={site:'001',user:'manager',password}
  assert.equal((await call('staff/login',{...login,previous})).status,401)
  assert.equal((await call('staff/login',{...login,previous,password:previous,code:code()})).status,400)
  const session=token(await call('staff/login',{...login,previous,code:code()}))
  assert.deepEqual((await (await call('property',null,session)).json()).value,value)
  await stop();await start(build)
  assert.equal((await call('staff/login',{...login,password:previous})).status,401)
  const auth=token(await call('staff/login',login))
  assert.deepEqual((await (await call('property',null,auth)).json()).value,value)
  console.log('Upgrade preserved previous reservations, payments and readiness. Shared login retired.')
 }finally{await stop()}
})()
