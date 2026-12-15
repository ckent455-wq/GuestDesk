const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto')
const pub='GuestDesk/update-public.pem'
const privatePath=path.join(process.env.LOCALAPPDATA,'GuestDeskSigning','release-key.pem')
if(process.argv[2]==='--init'){
 if(fs.existsSync(pub)||fs.existsSync(privatePath))throw Error('Refusing to replace an existing release key')
 fs.mkdirSync(path.dirname(privatePath),{recursive:true})
 const pair=crypto.generateKeyPairSync('ed25519')
 fs.writeFileSync(privatePath,pair.privateKey.export({type:'pkcs8',format:'pem'}),{flag:'wx',mode:0o600})
 fs.writeFileSync(pub,pair.publicKey.export({type:'spki',format:'pem'}),{flag:'wx'})
}else{
 const version=require('./GuestDesk/package.json').version
 const zip='dist/GuestDesk-v'+version+'-Windows-x64.zip'
 const bytes=fs.readFileSync(zip)
 const sig=crypto.sign(null,bytes,fs.readFileSync(privatePath))
 if(!crypto.verify(null,bytes,fs.readFileSync(pub),sig))throw Error('Release signing key mismatch')
 fs.writeFileSync(zip+'.sig',sig)
}
