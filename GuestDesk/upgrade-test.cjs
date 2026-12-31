'use strict'
// Run with two extracted Windows builds, e.g. 0.8.1 and 0.9.0.
const fs=require('node:fs'),path=require('node:path'),os=require('node:os'),assert=require('node:assert/strict')
const {spawn}=require('node:child_process'),{randomBytes}=require('node:crypto')
const [old,current]=process.argv.slice(2)
const dir=fs.mkdtempSync(path.join(os.tmpdir(),'GuestDesk-previous-'))
const port=4415,base='http://127.0.0.1:'+port
let server,cookie=''
async function stop(){
 if(server&&server.exitCode===null){
  const exited=new Promise(r=>server.once('exit',r))
  server.kill()
  await exited
 }
}
async function start(cwd){
 server=spawn(path.join(cwd,'runtime/node.exe'),['GuestDesk/server.cjs'],{cwd,windowsHide:true,env:{...process.env,GUESTDESK_PORT:String(port),GUESTDESK_DATA:dir}})
 for(let i=0;i<120;i++){
  if(server.exitCode!==null)throw Error('Server stopped before opening.')
  try{if((await fetch(base+'/api/health')).ok)return}catch{}
  await new Promise(r=>setTimeout(r,100))
 }
 throw Error('Temporary server did not open.')
}
async function api(name,data){
 const response=await fetch(base+'/api/'+name,{method:data?'POST':'GET',headers:{origin:base,'content-type':'application/json',cookie},body:data?JSON.stringify(data):undefined})
 assert.equal(response.status,200,name)
 if(name==='staff/login')cookie=response.headers.get('set-cookie').split(';')[0]
 return response.json()
}
;(async()=>{
 try{
  await start(old)
  const login={user:'manager',site:'001',password:randomBytes(20).toString('hex')}
  await api('staff/login',{...login,code:fs.readFileSync(path.join(dir,'staff-setup.txt'),'utf8').trim()})
  const rec=await api('property')
  rec.value.stays.push({id:'test',guest:'Fictional guest',room:'203',status:'Reserved',start:'2031-05-05',end:'2031-05-07',plan:'Standard',party:1,prices:[12500,12500],items:[]})
  rec.value.house['room:203']={state:'Dirty',owner:'Test'}
  await api('property',{...rec,calendarRevision:0})
  const previous=await api('property')
  await stop();await start(current)
  cookie=''
  await api('staff/login',login)
  const after=await api('property')
  assert.deepEqual(after,previous)
  after.value.taxes=[{name:'Example',scope:'Room',points:1000,active:true}]
  await api('property',{...after,calendarRevision:0})
  assert.deepEqual((await api('property')).value.stays,previous.value.stays)
  console.log('Previous staff account, housekeeping, room list and original quote preserved after upgrade and tax setup.')
 }finally{await stop()}
})()
