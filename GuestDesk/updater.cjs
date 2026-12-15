'use strict'
const {verify,createHash}=require('node:crypto')
const fs=require('node:fs'),path=require('node:path')
const {version}=require('./package.json')
const repo='ckent455-wq/GuestDesk'
const latest='https://api.github.com/repos/'+repo+'/releases/latest'
const assetName=v=>'GuestDesk-v'+v+'-Windows-x64.zip'
function newer(v,current=version){
 if(!/^\d{1,6}\.\d{1,6}\.\d{1,6}$/.test(v))return false
 const a=v.split('.').map(Number),b=current.split('.').map(Number)
 for(let i=0;i<3;i++)if(a[i]!==b[i])return a[i]>b[i]
 return false
}
async function check(){
 const res=await fetch(latest,{headers:{'User-Agent':'GuestDesk/'+version},signal:AbortSignal.timeout(12000)})
 if(!res.ok)throw Error('GitHub check returned '+res.status+'. Try again later.')
 const rel=await res.json()
 if(!/^v\d{1,6}\.\d{1,6}\.\d{1,6}$/.test(rel.tag_name)||rel.draft||rel.prerelease)throw Error('Invalid release metadata.')
 const v=rel.tag_name.slice(1)
 const find=ext=>rel.assets.find(a=>a.name===assetName(v)+ext)
 return {installed:version,latest:v,available:newer(v),ready:!!(find('')&&find('.sig')),managed:!!process.env.GUESTDESK_STAGE}
}
async function download(url,limit){
 const r=await fetch(url,{signal:AbortSignal.timeout(120000)})
 if(!r.ok)throw Error('Download returned '+r.status+'. Try again later.')
 const chunks=[];let size=0
 for await(const chunk of r.body){
  size+=chunk.length
  if(size>limit)throw Error('Download exceeds the release size limit.')
  chunks.push(chunk)
 }
 return Buffer.concat(chunks)
}
function verifyZip(zip,sig){
 if(!verify(null,zip,fs.readFileSync(path.join(__dirname,'update-public.pem')),sig))throw Error('Update signature failed. The current version will keep running.')
 return createHash('sha256').update(zip).digest('hex')
}
async function stage(v,progress){
 const info=await check()
 if(!info.managed||!info.available||!info.ready||info.latest!==v)throw Error('The release changed or is not ready. Check again.')
 const url='https://github.com/'+repo+'/releases/download/v'+v+'/'+assetName(v)
 progress('Downloading '+v+'…')
 const sig=await download(url+'.sig',128)
 const zip=await download(url,150*1024*1024)
 progress('Verifying release signature…')
 const hash=verifyZip(zip,sig)
 fs.writeFileSync(process.env.GUESTDESK_STAGE,zip,{flag:'wx'})
 return hash
}
module.exports={check,stage,verifyZip,newer}
