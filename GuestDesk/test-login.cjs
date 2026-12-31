const fs=require('node:fs'),path=require('node:path')
const password=require('node:crypto').randomBytes(24).toString('hex')
async function login(base,dir,page){
 const file=path.join(dir,'staff-setup.txt')
 const code=fs.existsSync(file)?fs.readFileSync(file,'utf8').trim():''
 const result=await fetch(base+'/api/staff/login',{method:'POST',headers:{origin:base,'content-type':'application/json'},body:JSON.stringify({code,password,user:'manager',site:'001'})})
 if(!result.ok)throw Error('Test login failed '+result.status)
 const cookie=result.headers.get('set-cookie').split(';')[0]
 if(page)await page.context().addCookies([{name:cookie.split('=')[0],value:cookie.split('=')[1],url:base,httpOnly:true,sameSite:'Strict'}])
 return cookie
}
module.exports=login
