const deskServer=location.hostname==='127.0.0.1',releaseHome='https://github.com/ckent455-wq/GuestDesk/releases'
let currentDesk=null,liveSequence=0,lastDisplay='',deskProblem=false
function liveView(){
 const root=$('connected')
 if(!deskServer||frontOnly){root.innerHTML='';return}
 root.innerHTML='<section class="card live"><div class="row"><b id="wifiState" role="status">Connecting…</b><button class="right" onclick="pairBox()">Connect phone</button><button onclick="checkRelease()">Updates</button></div><div id="liveList"></div></section>'
 lastDisplay='';paintLive()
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
function newer(a,b){
 const parts=a.split('.').map(Number),old=b.split('.').map(Number)
 for(let i=0;i<3;i++)if(parts[i]!==old[i])return parts[i]>old[i]
 return false
}
async function checkRelease(){
 const version=currentDesk?.version
 box('GuestDesk updates','<p id="releaseMsg">Checking GitHub Releases…</p><a target="_blank" rel="noopener" href="'+releaseHome+'/latest">View latest release</a>')
 const msg=$('releaseMsg')
 try{
 const r=await fetch('https://api.github.com/repos/ckent455-wq/GuestDesk/releases/latest',{credentials:'omit',referrerPolicy:'no-referrer',cache:'no-store',signal:AbortSignal.timeout(8000)})
 if(!r.ok||!version)throw Error()
 const rel=await r.json(),v=rel.tag_name.slice(1)
 if(!/^\d+\.\d+\.\d+$/.test(v))throw Error()
 msg.textContent='Installed '+version+' · '+(newer(v,version)?'Version '+v+' is available. Extract it into a new folder and close the old server before starting.':'You are up to date.')
 const file='GuestDesk-v'+v+'-Windows-x64.zip'
 if(newer(v,version)&&rel.assets.some(a=>a.name===file))msg.insertAdjacentHTML('afterend','<p><a href="'+releaseHome+'/download/v'+v+'/'+file+'">Download Windows update</a></p>')
 }catch{msg.textContent='Could not check automatically. Open GitHub Releases to compare versions.'}
}
if(deskServer){liveCall();setInterval(()=>{if(!document.hidden)liveCall()},2500)}
