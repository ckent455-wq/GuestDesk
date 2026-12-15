const {createHash}=require('node:crypto')
const {version}=require('./GuestDesk/package.json')
async function verify(){
 const base='https://api.github.com/repos/ckent455-wq/GuestDesk/releases/latest'
 const res=await fetch(base)
 if(!res.ok)throw Error('GitHub returned '+res.status)
 const release=await res.json()
 const tag=release.tag_name
 if(!/^v\d+\.\d+\.\d+$/.test(tag))throw Error('Unexpected tag')
 console.log('Local: '+version+' · Latest: '+tag+' · '+release.html_url)
 const name='GuestDesk-'+tag+'-Windows-x64.zip'
 const file=release.assets.find(a=>a.name===name)
 if(!file)throw Error('Missing Windows ZIP')
 const data=await fetch(file.browser_download_url)
 if(!data.ok)throw Error('Download failed: '+data.status)
 const sha=createHash('sha256')
 for await(const chunk of data.body)sha.update(chunk)
 const digest=sha.digest('hex')
 const sum=await fetch(file.browser_download_url+'.sha256')
 if(!sum.ok||digest!==(await sum.text()).trim().split(/\s+/)[0]||file.digest&&file.digest!=='sha256:'+digest)throw Error('Checksum mismatch')
 console.log('Verified public ZIP: '+digest)
}
verify().catch(e=>{console.error(e.message);process.exitCode=1})
