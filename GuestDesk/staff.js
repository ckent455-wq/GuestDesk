'use strict'
if(location.hostname==='127.0.0.1'){
 const request=window.fetch.bind(window)
 let locked=false,lastActivity=Date.now(),lastPing=0
 function lock(revoke){
  if(locked)return
  locked=true
  document.documentElement.replaceChildren()
  if(revoke)request('/api/staff/lock',{method:'POST',headers:{'Content-Type':'application/json'},body:'{}',keepalive:true}).finally(()=>location.replace('/'))
  else location.replace('/')
 }
 window.fetch=async(...args)=>{
  const res=await request(...args)
  if(res.status===401&&res.url.startsWith(location.origin+'/api/'))lock(false)
  return res
 }
 const button=document.createElement('button')
 button.textContent='Lock'
 button.onclick=()=>lock(true)
 document.querySelector('header').append(button)
 const expired=()=>Date.now()-lastActivity>=900000
 function active(event){
  if(expired())return lock(true)
  if(!event.isTrusted||locked)return
  lastActivity=Date.now()
  if(lastActivity-lastPing>30000){
   lastPing=lastActivity
   fetch('/api/staff/active',{method:'POST',headers:{'Content-Type':'application/json'},body:'{}'}).catch(()=>lock(false))
  }
 }
 for(const event of ['pointerdown','keydown','wheel','touchstart'])document.addEventListener(event,active,{passive:true,capture:true})
 setInterval(()=>{if(expired())lock(true)},5000)
 document.addEventListener('visibilitychange',()=>{if(expired())lock(true)})
 window.addEventListener('pageshow',e=>{if(e.persisted)location.reload()})
 window.addEventListener('pagehide',()=>{document.documentElement.style.visibility='hidden'})
}
