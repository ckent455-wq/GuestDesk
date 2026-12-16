const {spawn,execFileSync}=require('node:child_process'),fs=require('node:fs'),path=require('node:path'),os=require('node:os'),assert=require('node:assert/strict')
const {chromium}=require('playwright')
const version=require('./GuestDesk/package.json').version
const fail=process.argv.includes('--rollback')
const root=fs.mkdtempSync(path.join(os.tmpdir(),'GuestDesk QA '))
const port=4373,base='http://127.0.0.1:'+port
const file='GuestDesk-v'+version+'-Windows-x64.zip'
const zip=path.resolve('dist',file)
const setup=path.resolve('dist','GuestDesk-Setup-v'+version+'-Windows-x64.exe')
const env={...process.env,GUESTDESK_DATA:root,GUESTDESK_TEST:'1',GUESTDESK_PORT:String(port)}
const sleep=n=>new Promise(resolve=>setTimeout(resolve,n))
async function waitFor(check){
 for(let i=0;i<120;i++){if(await check())return;await sleep(250)}
 throw Error('Timed out')
}
const start=(exe=setup)=>spawn(exe,[],{env,windowsHide:true,stdio:'inherit'})
const current=()=>path.join(root,'app',fs.readFileSync(path.join(root,'app/current.txt'),'utf8'))
async function waitVersion(v){
 await waitFor(async()=>{try{return (await(await fetch(base+'/api/health')).json()).version===v&&fs.existsSync(path.join(root,'app/current.txt'))}catch{return false}})
}
async function stop(s){
 if(s.exitCode===null)execFileSync('taskkill.exe',['/PID',String(s.pid),'/T','/F'],{windowsHide:true})
 await sleep(500)
}
;(async()=>{
 let s=start(),browser
 try{
  await waitVersion(version)
  const updater=require('./GuestDesk/updater.cjs')
  const bad=fs.readFileSync(zip)
  bad[10]^=1
  assert.throws(()=>updater.verifyZip(bad,fs.readFileSync(zip+'.sig')),/signature failed/)
  const first=current()
  const duplicate=start()
  await waitFor(()=>duplicate.exitCode!==null)
  assert.equal(duplicate.exitCode,0)
  await stop(s)
  // Exercise the previously shipped client and database schema, in an isolated test install.
  const previous=path.join(root,'previous.tar')
  execFileSync('git',['archive','--format=tar','-o',previous,'v0.4.0','GuestDesk','Launcher.cs'],{windowsHide:true})
  execFileSync('tar.exe',['-xf',previous,'-C',first],{windowsHide:true})
  const fixture=path.join(first,'GuestDesk/server.cjs')
  const code=fs.readFileSync(fixture,'utf8')
  const mock=`
const fixtureFetch=global.fetch
global.fetch=async function(url,opts){
 if(url.includes('api.github.com'))return Response.json({tag_name:'v${version}',assets:[{name:'${file}'},{name:'${file}.sig'}]})
 if(url.endsWith('.sig'))return new Response(fs.readFileSync(${JSON.stringify(zip+'.sig')}))
 if(url.endsWith('.zip'))return new Response(fs.readFileSync(${JSON.stringify(zip)}))
 return fixtureFetch(url,opts)
}
require('./package.json').version='0.4.0'
`
  fs.writeFileSync(fixture,code.replace("const version=require('./package.json').version",mock+"\nconst version=require('./package.json').version"))
  const older=path.join(root,'old.exe'),src=path.join(root,'test.cs')
  const packagePath=path.join(first,'GuestDesk','package.json')
  fs.writeFileSync(packagePath,JSON.stringify({version:'0.4.0'}))
  fs.writeFileSync(src,fs.readFileSync(path.join(first,'Launcher.cs'),'utf8').replace('BUILD_VERSION','0.4.0').replace('child.Start();',fail?'if(fallback!=null)throw new IOException("Simulated startup failure");child.Start();':'child.Start();'))
  execFileSync(path.join(process.env.WINDIR,'Microsoft.NET/Framework64/v4.0.30319/csc.exe'),['/nologo','/target:exe','/platform:x64','/r:System.Windows.Forms.dll','/r:System.Web.Extensions.dll','/r:System.IO.Compression.dll','/r:System.IO.Compression.FileSystem.dll','/r:Microsoft.CSharp.dll','/out:'+older,src],{windowsHide:true})
  s=start(older)
  await waitVersion('0.4.0')
  browser=await chromium.launch({channel:'msedge'})
  const p=await browser.newPage()
  p.setDefaultTimeout(20000)
  await p.goto(base)
  await p.waitForSelector('#oneClick')
  await p.getByText('Update & restart',{exact:true}).click()
  if(fail){
   await p.getByText(/restored the previous version/).waitFor()
   assert.equal(current(),first)
   await waitVersion('0.4.0')
   console.log('Rollback passed')
   return
  }
  await waitVersion(version)
  await waitFor(()=>current()!==first)
  await p.waitForSelector('#login')
  await require('./GuestDesk/test-login.cjs')(base,root,p)
  await p.reload()
  await p.waitForFunction(v=>currentDesk?.version===v,version)
  assert(fs.existsSync(path.join(root,'before-update-0.4.0.sqlite')))
  console.log('Setup, second launch, signed upgrade, automatic reload and backup passed')
 }finally{await browser?.close();await stop(s)}
})()
