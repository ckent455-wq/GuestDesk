const deskServer=location.hostname==='127.0.0.1',releaseHome='https://github.com/ckent455-wq/GuestDesk/releases'
let currentDesk=null,liveSequence=0,lastDisplay='',deskProblem=false
function liveView(){
 const root=$('connected')
 if(!deskServer||frontOnly){root.innerHTML='';return}
 root.innerHTML='<section class="card live"><div class="row"><b id="wifiState" role="status">Connecting…</b><button class="right" onclick="pairBox()">Connect phone</button><button id="updateButton" onclick="checkRelease()">Updates</button></div><div id="liveList"></div></section>'
 lastDisplay='';paintLive();paintUpdate()
}
function paintLive(){
 if(!$('wifiState'))return
 if(deskProblem){$('wifiState').textContent='Disconnected · Restart GuestDesk';return}
 if(!currentDesk)return
 const d=currentDesk,open=d.rows.filter(x=>!['Completed','Declined'].includes(x.status))
 $('wifiState').textContent=(d.online?'● Phone connected':d.url?'Waiting for phone':'Wi-Fi pilot')+' · '+open.length+' open'
 const rows=tab===1?d.rows:open.slice(0,3)
 const html=rows.map(x=>`<div class="row item"><div><small>Room 104 · ${esc(x.kind)} · ${new Date(x.created).toLocaleString()}</small><p style="white-space:pre-wrap">${esc(x.body)}</p>${x.reply?'<small>Desk: '+esc(x.reply)+'</small>':''}</div><span class="pill">${esc(x.status)}</span><button onclick="respondLive(${x.id})">Reply / update</button></div>`).join('')+(tab!==1&&d.rows.length?'<button class="link" onclick="go(1)">All phone requests →</button>':'')
 if(html!==lastDisplay){$('liveList').innerHTML=html;lastDisplay=html}
}
async function liveCall(route='desk',body){
 const seq=++liveSequence
 try{
  const r=await fetch('/api/'+route,{method:body?'POST':'GET',headers:{'Content-Type':'application/json'},body:body?JSON.stringify(body):undefined,signal:AbortSignal.timeout(5000)})
  if(!r.ok)throw Error()
  const d=await r.json()
  if(seq===liveSequence){deskProblem=false;currentDesk=d;paintLive()}
  return true
 }catch{deskProblem=true;paintLive();return false}
}
async function pairBox(action){
 if(!await liveCall(action||'desk',action?{}:null))return box('Connection unavailable','Restart the GuestDesk server and try again.')
 const d=currentDesk
 if(!d.lan)return box('Wi-Fi unavailable','Connect the computer to Wi-Fi, then restart GuestDesk.')
 if(!d.url)return box('Connect a phone','<p>On a trusted Wi-Fi network, create a temporary guest link for sample room 104. Anyone with this link can read and send messages for this test. Use fictional information only.</p><button class="primary" onclick="pairBox(\'pair\')">Create QR code</button>')
 const qr=qrcode(0,'M');qr.addData(d.url);qr.make()
 box('Scan with the phone camera',`<p>Use the same Wi-Fi as this computer. Leave GuestDesk running.</p><div style="text-align:center">${qr.createImgTag(5,20,'Guest link QR code')}</div><p>Room 104 · Expires ${new Date(d.expires).toLocaleString()}</p><details><summary>Show private link</summary><input readonly aria-label="Guest link" value="${esc(d.url)}" onclick="this.select()"></details><br><button onclick="pairBox('end')">End link</button> <button class="primary" onclick="closeBox()">View requests</button>`)
}
function respondLive(id){
 const x=currentDesk.rows.find(row=>row.id===id)
 box('Room 104 · '+x.kind,`<div class="thread">${esc(x.body)}</div><form id="liveForm"><label>Status<select id="liveStatus">${['Received','In progress','Completed','Declined'].map(t=>'<option '+(x.status===t?'selected':'')+'>'+t+'</option>').join('')}</select></label><label>Reply shown on the phone<textarea maxlength="1200" id="liveReply">${esc(x.reply)}</textarea></label><p id="liveError"></p><button class="primary">Send update</button></form>`)
 $('liveForm').onsubmit=async e=>{e.preventDefault();if(await liveCall('update',{id,status:$('liveStatus').value,reply:$('liveReply').value})){closeBox();notify('Updated guest request')}else $('liveError').textContent='Not saved. Check the server.'}
}
let updateInFlight=false,releaseInfo=null
async function releaseAPI(route,body){
 const response=await fetch('/api/'+route,{method:body?'POST':'GET',headers:{'Content-Type':'application/json'},body:body?JSON.stringify(body):undefined,signal:AbortSignal.timeout(15000)})
 if(!response.ok)throw Error('Request failed')
 return response.json()
}
async function checkRelease(){
 if(updateInFlight)return
 box('GuestDesk updates','<p id="releaseMsg">Checking GitHub Releases…</p><div id="releaseAction"></div><p><a target="_blank" rel="noopener" href="'+releaseHome+'/latest">View release notes</a></p>')
 const msg=$('releaseMsg'),action=$('releaseAction')
 try{
  const info=await releaseAPI('releases')
  releaseInfo=info;paintUpdate()
  msg.textContent='Installed '+info.installed+' · '+(info.available?'Version '+info.latest+' is available.':'You are up to date.')
  if(info.available&&info.ready&&info.managed){
   action.innerHTML='<p>GuestDesk will restart. Save edits and print temporary reports first. Paired phones will need a new link.</p><button class="primary" onclick="installRelease()">Update &amp; restart</button>'
  }else if(info.available){
   action.innerHTML='<p>'+(info.managed?'The release is missing a signed update.':'Start GuestDesk with the Windows launcher to update automatically.')+'</p>'
  }
 }catch{msg.textContent='Could not check GitHub. Check your internet connection and try again.'}
}
async function installRelease(){
 if(updateInFlight||!releaseInfo)return
 const msg=$('releaseMsg'),v=releaseInfo.latest
 updateInFlight=true
 $('releaseAction').replaceChildren()
 msg.textContent='Starting update… Keep the server window open.'
 const modal=$('modal')
 const block=e=>e.preventDefault()
 modal.addEventListener('cancel',block)
 const close=modal.querySelector('button')
 close.disabled=true
 try{
  await releaseAPI('upgrade',{version:v})
  let restarting=false
  const deadline=Date.now()+200000
  while(Date.now()<deadline){
   await new Promise(resolve=>setTimeout(resolve,800))
   let d
   try{d=await releaseAPI('upgrade')}catch{msg.textContent='Waiting for GuestDesk to restart…';continue}
   if(d.version===v){location.reload();return}
   if(!d.updating){
    msg.textContent=d.updateStatus||(restarting?'The new version did not start. GuestDesk restored your previous version.':'The update did not finish. Check the startup log.')
    return
   }
   if(d.updateStatus.startsWith('Restarting'))restarting=true
   msg.textContent=d.updateStatus+' Keep this window open.'
  }
  msg.textContent='GuestDesk has not reconnected. Reopen the desktop shortcut and check the startup log.'
 }catch{msg.textContent='Could not start the update. Check that GuestDesk is running and try again.'}
 finally{close.disabled=false;modal.removeEventListener('cancel',block);updateInFlight=false}
}
function paintUpdate(){
 const root=$('connected')?.querySelector('.live')
 if(!root||$('oneClick')||!releaseInfo?.available||!releaseInfo.ready||!releaseInfo.managed)return
 root.insertAdjacentHTML('afterbegin','<div id="oneClick" class="row item"><div><b>GuestDesk '+esc(releaseInfo.latest)+' available</b><br><small>Save changes and print temporary reports first. Phones will need a new link.</small></div><button class="primary" onclick="startUpdate()">Update &amp; restart</button></div>')
}
function startUpdate(){
 if(updateInFlight)return
 box('Updating GuestDesk','<p id="releaseMsg" role="status"></p><div id="releaseAction"></div>')
 installRelease()
}
async function offerRelease(){
 try{
  const info=await releaseAPI('releases')
  releaseInfo=info;paintUpdate()
 }catch{}
}
if(deskServer){liveCall();setTimeout(offerRelease,1500);setInterval(()=>{if(!document.hidden)liveCall()},2500)}

