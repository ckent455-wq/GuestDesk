'use strict'
async function weeklyAPI(path='',data){
 const res=await fetch('/api/weekly'+path,data?{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(data)}:{})
 const result=await res.json()
 if(!res.ok)throw Error(result.error||'Could not save. Check the fields and try again.')
 return result
}
function instantSummary(s){
 const last=s.bookingLast
 return `<div class="row"><b>Immediate booking alerts</b><span class="pill">${s.instant?'On':'Off'}</span></div>
 <p>Short-notice bookings and packages · Triggered by saved reports or the Gmail booking monitor in Alerts.</p>
 ${last?'<small>Last booking email · '+esc(last.stamp)+' · '+esc(last.state)+'</small>':''}
 ${s.unconfirmed?'<p class="danger">Delivery unconfirmed. Check Gmail before retrying.</p><button onclick="retryImmediate()">Retry unconfirmed alerts</button>':''}`
}
async function instantStatus(){
 const root=$('instantStatus')
 if(!root||!deskServer)return
 try{
  const s=await weeklyAPI()
  root.innerHTML='<section class="card">'+instantSummary(s)+'<div class="row"><button onclick="weeklySettings()">Email settings</button><small>'+esc(s.to||'No recipient assigned')+'</small></div></section>'
  if(root.isConnected&&['Pending','Sending'].includes(s.bookingLast?.state))setTimeout(()=>{if(root.isConnected)instantStatus()},3000)
 }catch{root.textContent='Email status unavailable.'}
}
async function retryImmediate(){
 if(!confirm('Retry all unconfirmed booking emails for active reservations? If Gmail already accepted them, this can send duplicates.'))return
 try{await weeklyAPI('/retry',{confirm:true});instantStatus();weeklyOverview()}
 catch(e){notify(e.message)}
}
async function weeklyOverview(){
 const card=$('weeklyCard')
 if(!card)return
 card.innerHTML='<h2>Weekly overview email</h2><small>Daily notes · Housekeeping reports · Reservation notes · Guest requests · Rate types · Special occasions</small>'
 if(!deskServer||frontOnly){
  card.insertAdjacentHTML('beforeend','<p>Open the Windows staff dashboard to schedule email.</p>')
  return
 }
 try{
  const s=await weeklyAPI()
  card.insertAdjacentHTML('beforeend',`<div class="row"><span class="pill">${s.enabled?'On':'Off'}</span>
  <b>Monday · 7:00 AM Weston time</b><span>${esc(s.to||'No recipient assigned')}</span></div>
  <p>Monday through Sunday, plus open guest requests. ${s.enabled?'Next scheduled date':'Next preview'} · ${s.next}</p>
  ${s.last?'<p>Last attempt · '+esc(s.last.stamp)+' · '+esc(s.last.status)+'</p>':''}
  ${instantSummary(s)}
  <div class="row"><button class="primary" onclick="weeklySettings()">Email settings</button>
  <button onclick="weeklyPreview()">Preview week</button><button onclick="weeklyNotes()">Daily notes & occasions</button></div>`)
  if(card.isConnected&&['Pending','Sending'].includes(s.bookingLast?.state))setTimeout(()=>{if(card.isConnected)weeklyOverview()},3000)
 }catch{card.insertAdjacentHTML('beforeend','<p>Weekly settings unavailable. Check the staff server and refresh.</p>')}
}
async function weeklyPreview(){
 try{
  const r=await weeklyAPI('/preview')
  box('Weekly email preview','<p>Includes saved imports, staff notes and paired phone requests. Demo inbox items are excluded.</p><pre style="white-space:pre-wrap;overflow-wrap:anywhere;font:inherit">'+esc(r.text)+'</pre>')
 }catch{box('Weekly email','Could not load the preview. Check the staff server.')}
}
function weeklyForm(title,fields,path,read){
 box(title,`<form id="weeklyForm">${fields}<p class="danger" role="alert" id="weeklyError"></p><button class="primary">Save</button> <button type="button" onclick="closeBox()">Cancel</button></form>`)
 const form=$('weeklyForm')
 $('modal').addEventListener('close',()=>form.reset(),{once:true})
 form.onsubmit=async e=>{
  e.preventDefault()
  const submit=form.querySelector('button')
  submit.disabled=true
  try{
   await weeklyAPI(path,read())
   if(form===$('weeklyForm'))closeBox()
   weeklyOverview();instantStatus();gmailStatus();dateNotes()
  }catch(err){form.querySelector('[role=alert]').textContent=err.message}
  finally{submit.disabled=false}
 }
}
async function weeklySettings(){
 let s
 try{s=await weeklyAPI()}catch{return box('Weekly email','Check the staff server and try again.')}
 weeklyForm('Email settings',`
 <p>Weekly reports and immediate alerts share the same Gmail sender and recipient.</p>
 <label>Send email to<input id="weeklyTo" type="email" maxlength="254" value="${esc(s.to)}" placeholder="Recipient email"></label>
 <label>Send from Gmail<input id="weeklyFrom" type="email" maxlength="254" value="${esc(s.from)}"></label>
 <label>Gmail app password<input type="password" autocomplete="new-password" id="weeklyPass" placeholder="${s.connected?'Saved · leave blank to keep':'16 characters'}"></label>
 <small>Use a <a target="_blank" rel="noreferrer" href="https://support.google.com/accounts/answer/185833">Google app password</a>. Stored encrypted for this Windows account. Changing senders requires a new app password.</small>
 ${s.connected?'<label class="taskline"><input id="weeklyForget" type="checkbox">Forget saved password</label>':''}
 <label class="taskline"><input id="weeklyOn" type="checkbox" ${s.enabled?'checked':''}>Enable weekly delivery · Monday at 7 AM Weston time</label>
 <label class="taskline"><input id="instantOn" type="checkbox" ${s.instant?'checked':''}>Immediate booking alerts</label>
 <p>Email new bookings made 0–2 days before check-in and new packages. Existing saved reservations are skipped when enabled. The first import can trigger email for every qualifying stay. Keep GuestDesk running with internet access.</p>
 <small>Enabling sends real email including notes. Verify the recipient and use fictional pilot data only.</small>`,'',()=>({
 to:$('weeklyTo').value.trim(),from:$('weeklyFrom').value.trim(),password:$('weeklyPass').value,
 enabled:$('weeklyOn').checked,instant:$('instantOn').checked,disconnect:!!$('weeklyForget')?.checked
 }))
}
async function weeklyNotes(day){
 let notes,s
 try{[notes,s]=await Promise.all([weeklyAPI('/notes'),weeklyAPI()])}catch{return box('Staff notes','Check the staff server and try again.')}
 weeklyForm('Daily notes & special occasions',`
 <p>Choose a date to view or edit its weekly email entries. Save before changing dates.</p>
 <label>Date<input type="date" id="weeklyDate" value="${day||s.next}" required></label>
 <label>Daily notes<textarea id="weeklyNote" maxlength="3000"></textarea></label>
 <label>Special occasions<textarea id="weeklyOccasion" maxlength="500"></textarea></label>`,'/notes',()=>({
 day:$('weeklyDate').value,note:$('weeklyNote').value,occasion:$('weeklyOccasion').value
 }))
 const loadNotes=()=>{
  const n=notes.find(x=>x.day===$('weeklyDate').value)
  $('weeklyNote').value=n?.note||''
  $('weeklyOccasion').value=n?.occasion||''
 }
 $('weeklyDate').onchange=loadNotes
 loadNotes()
}
async function gmailAPI(path='',data){
 const response=await fetch('/api/gmail'+path,data?{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(data)}:{})
 const result=await response.json()
 if(!response.ok)throw Error(result.error||'Unable to update the Gmail monitor.')
 return result
}
let gmailTimer
async function gmailStatus(){
 clearTimeout(gmailTimer)
 const root=$('gmailStatus')
 if(!root||!deskServer)return
 try{
  const s=await gmailAPI()
  if(!root.isConnected)return
  const html=`<section class="card"><div class="row"><h2>Gmail booking monitor</h2><span class="pill">${esc(s.status)}</span><button class="right" onclick="gmailSetup()">Set up Gmail</button></div>
  ${s.watch?`<p>Inbox · ${esc(s.sender)} · ${s.last?'Last checked '+new Date(s.last).toLocaleString():'Waiting for first check'}</p>
  <button onclick="gmailAction('/check')">Check now</button>`:'<p>Add new Pulse or Expedia reservations to the calendar and send qualifying alerts.</p>'}
  ${s.calendarUpdated?'<p>Calendar updated · '+esc(new Date(s.calendarUpdated).toLocaleString())+' <button onclick="go(13)">View calendar</button></p>':''}
  ${s.review?'<p class="danger">'+s.review+' messages need review. Check the originals in Gmail.</p><button onclick="gmailAction(\'/review\')">Mark reviewed</button>':''}
  ${s.active.map(r=>`<div class="item"><b>Check-in · ${esc(fmt(r.start))}</b> · ${esc(r.id||'No reference')} · ${esc(r.room?'Room '+r.room:'Room unavailable')}<p>${esc(r.task||'Short-notice booking')}${r.estimated?' · Timing estimated from Gmail receipt':''}</p></div>`).join('')}</section>`
  if(root.innerHTML!==html)root.innerHTML=html
  if(s.watch)gmailTimer=setTimeout(()=>{if(root.isConnected){gmailStatus();instantStatus()}},10000)
 }catch{root.textContent='Gmail monitor unavailable. Refresh to retry.'}
}
async function gmailAction(path){
 try{await gmailAPI(path,{});setTimeout(gmailStatus,800)}catch(e){notify(e.message)}
}
async function gmailSetup(){
 let s
 try{s=await gmailAPI()}catch{return notify('Gmail monitor unavailable')}
 box('Gmail booking monitor',`<form id="gmailForm">
 <p>Use Email settings to configure the hotel Gmail account and enable immediate alerts. This monitor opens its Inbox read-only while GuestDesk runs.</p>
 <label>Exact booking notification sender<input type="email" id="mailSender" value="${esc(s.sender)}" placeholder="From address on the Pulse email"></label>
 <label>Subject contains · optional<input id="mailSubject" maxlength="150" value="${esc(s.subject)}"></label>
 <small>New matching reservations are saved to the staff calendar, including bookings without alerts. A missing checkout shows on arrival day only. Use a specific subject filter if the sender also sends unrelated emails. Save again after changing rate mappings.</small>
 <label class="taskline"><input type="checkbox" id="mailWatch" ${s.watch?'checked':''}>Watch for booking emails</label>
 <details><summary>Test a redacted email</summary>
 <p>Use sample data only. Preview does not send or save the example.</p>
 <label>Sample subject<input id="mailExampleSubject" value="New reservation"></label>
 <label>Sample message<textarea maxlength="30000" id="mailExample" rows="7" placeholder="Reservation ID: TEST123&#10;Check-in: 12/25/2027&#10;Package: Flowers"></textarea></label>
 <button type="button" id="parseMail">Preview detection</button><p id="mailResult" role="status"></p></details>
 <p class="danger" id="mailError" role="alert"></p>
 <button class="primary">Save monitor</button> <button type="button" onclick="closeBox()">Cancel</button></form>`)
 const form=$('gmailForm')
 $('modal').addEventListener('close',()=>form.reset(),{once:true})
 $('parseMail').onclick=async()=>{
  try{
   const result=await gmailAPI('/preview',{subject:$('mailExampleSubject').value,text:$('mailExample').value,rates:data.rates})
   const r=result.row
   $('mailResult').textContent=[{alert:'Would trigger an alert',ordinary:'No alert',review:'Needs review in Gmail',cancelled:'Cancellation · no alert'}[result.kind],r?.start&&(r.id||r.guest?'Calendar · ':'Needs guest or reference · ')+'Check-in '+r.start,r?.end&&'Check-out '+r.end,r?.guest,r?.room&&'Room '+r.room,r?.booked&&(r.estimated?'Estimated from receipt ':'Booked ')+r.booked,r?.task].filter(Boolean).join(' · ')
  }catch(e){$('mailError').textContent=e.message}
 }
 form.onsubmit=async e=>{
  e.preventDefault()
  try{
   await gmailAPI('',{watch:$('mailWatch').checked,sender:$('mailSender').value,subject:$('mailSubject').value,rates:data.rates})
   if(form.isConnected){closeBox();gmailStatus();setTimeout(gmailStatus,1700)}
  }catch(err){$('mailError').textContent=err.message}
 }
}
