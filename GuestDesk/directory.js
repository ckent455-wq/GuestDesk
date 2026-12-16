'use strict'
let registry,registrySeq=0
const hotelGroups=()=>[...new Set(registry.people.flatMap(p=>p.groups))].sort()
const guestEvents=()=>registry.people.flatMap(p=>p.occasions.map(o=>({...o,p}))).sort((a,b)=>a.next.localeCompare(b.next))
const soon=o=>o.next<=add(registry.day,30)
const place=p=>[p.city,p.region,p.postal,p.country].filter(Boolean).join(', ')
const displayDay=d=>new Date(d+'T12:00Z').toLocaleDateString('en-US',{month:'short',day:'numeric',year:'numeric',timeZone:'UTC'})
async function registryCall(input){
 const response=await fetch('/api/directory',input?{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({...input,revision:registry.revision})}:{})
 const result=await response.json()
 if(!response.ok)throw Error(result.error||'Unable to save guest details.')
 return result
}
async function loadDirectory(){
 const seq=++registrySeq
 if(!deskServer||frontOnly||![0,8,9,10].includes(tab))return
 const root=document.createElement('div')
 if(!tab)$('weeklyCard').after(root)
 else{
  const demo=document.createElement('details')
  demo.innerHTML='<summary>Browser demo · Sample records</summary>'
  for(const el of [...$('view').children])if(el.tagName!=='H1')demo.append(el)
  $('view').append(root,demo)
 }
 root.id='registry'
 root.innerHTML='<p>Loading staff directory…</p>'
 try{
  const next=await registryCall()
  if(seq!==registrySeq||!root.isConnected)return
  registry=next
  showDirectory()
 }catch{root.innerHTML='<p>Guest directory unavailable. Refresh the staff dashboard.</p>'}
}
function showDirectory(){
 const root=$('registry')
 if(!root)return
 const guests=registry.people,events=guestEvents()
 const upcoming=events.filter(soon)
 const stats=`<div class="stats">${[['Guest profiles',guests.length],['VIP guests',guests.filter(p=>p.vip).length],['Occasions · 30 days',upcoming.length],['Email opt-ins',guests.filter(p=>p.opted).length]].map(([label,n])=>'<div class="card"><small>'+label+'</small><b>'+n+'</b></div>').join('')}</div>`
 const eventRows=list=>list.map(o=>`<div class="row item"><div><small>${displayDay(o.next)} · ${esc(o.label)}</small><h3>${esc(o.p.name)}</h3></div><span class="pill">${o.p.opted?'Opted in':'No email consent'}</span><button class="right" onclick="profileEditor('${o.p.id}')">View guest</button></div>`).join('')
 if(tab===0){
  root.innerHTML=`<section class="card"><div class="row"><h2>Upcoming occasions</h2><button class="right" onclick="go(8)">Guests & stays →</button></div><small>Annual reminders · Next 30 days</small>${eventRows(upcoming.slice(0,5))||'<p>No occasions in the next 30 days.</p>'}${upcoming.length>5?'<button onclick="go(8)">View all '+upcoming.length+'</button>':''}</section>`
  return
 }
 if(tab===10){root.innerHTML=stats+guestCharts(guests,events);return}
 const options='<option value="all">All guests</option><option value="vip">VIP · 4+ stays</option><option value="soon">Occasion in 30 days</option>'+hotelGroups().map(g=>'<option value="group:'+esc(g)+'">Group · '+esc(g)+'</option>').join('')
 const email=tab===9
 root.innerHTML=(email?'':stats)+`<section class="card">
 <div class="row"><h2>${email?'Group email':'Hotel guest directory'}</h2>
 ${email?'<button class="right" onclick="go(8)">Manage guests</button>':'<button class="right" onclick="go(9)">Group email</button><button onclick="go(10)">Charts</button><button class="primary" onclick="profileEditor()">＋ Add guest</button>'}</div>
 <p class="muted">${email?'Choose an audience and review eligible addresses before copying into Gmail’s BCC field. No automatic delivery.':'Imported stays and staff entries · Four completed visits earn VIP status. One visit per departure date. Use fictional test details only.'}</p>
 <div class="row"><input style="flex:2;min-width:140px" type="search" id="profileSearch" placeholder="Search name, email, location or occasion" oninput="filterDirectory()"><select style="flex:1;min-width:150px" aria-label="Guest group" id="profileGroup" onchange="filterDirectory()">${options}</select></div>
 <div id="profileResults"></div></section>`+(email?'':`<section class="card"><h2>Annual occasions</h2>${eventRows(events)||'<p>Add a birthday, anniversary or another occasion to a guest profile.</p>'}</section>`)
 filterDirectory()
}
function filteredGuests(){
 const q=$('profileSearch').value.trim().toLowerCase(),group=$('profileGroup').value
 return registry.people.filter(p=>(group==='all'||group==='vip'&&p.vip||group==='soon'&&p.occasions.some(soon)||group.startsWith('group:')&&p.groups.includes(group.slice(6)))&&
 [p.name,p.email,place(p),...p.groups,...p.occasions.map(o=>o.label)].join(' ').toLowerCase().includes(q)).sort((a,b)=>a.name.localeCompare(b.name))
}
function eligibleGuests(list){
 const skip=new Set(registry.people.filter(p=>!p.opted).map(p=>p.email))
 return list.filter(p=>{
  if(!p.opted||!p.email||skip.has(p.email))return false
  skip.add(p.email)
  return true
 })
}
function filterDirectory(){
 const list=filteredGuests(),email=tab===9,shown=email?eligibleGuests(list):list
 $('profileResults').innerHTML=(email?`<p><b>${shown.length} unique recipients</b> · ${list.length} matching profiles. Excludes missing consent and shared addresses with conflicting consent.</p>
 <button class="primary" onclick="copyRecipients()" ${shown.length?'':'disabled'}>Copy BCC addresses</button><p role="status" id="copyStatus"></p>`:'<p>'+list.length+' guests</p>')+shown.map(p=>`<div class="row item">
 <div style="overflow-wrap:anywhere;min-width:0"><h3>${esc(p.name)} ${p.vip?'<span class="pill warm">VIP</span>':''}</h3>
 <small>${esc(p.email||'No email')} · ${p.opted?'Opted in':'No email consent'}</small>
 <p>${esc(place(p)||'Location unknown')} · ${p.dates.length} completed stays${p.dates.length?' · Last visit '+displayDay(p.dates[0]):''}</p>
 ${p.groups.map(g=>'<span class="pill">'+esc(g)+'</span>').join(' ')}
 ${p.occasions.map(o=>'<p>'+esc(o.label)+' · '+displayDay(o.next)+'</p>').join('')}</div>
 <button class="right" onclick="profileEditor('${p.id}')">Edit guest</button></div>`).join('')+(!shown.length?'<p>No matching guests.</p>':'')
}
async function copyRecipients(){
 const status=$('copyStatus')
 try{
  const fresh=await registryCall()
  if(fresh.revision!==registry.revision||fresh.day!==registry.day){
   registry=fresh;showDirectory();notify('Records changed. Review the updated list before copying.');return
  }
  const addresses=eligibleGuests(filteredGuests()).map(p=>p.email)
  if(!addresses.length)return
  await navigator.clipboard.writeText(addresses.join(', '))
  status.textContent=addresses.length+' addresses copied. Paste into BCC, then review before sending.'
 }catch{status.textContent='Unable to copy. Check clipboard access and refresh.'}
}
function guestCharts(guests,events){
 const chart=(label,values,ordered=false)=>{
  const map=new Map()
  for(const value of values){
   const key=(value||'Unknown').trim().toUpperCase()
   map.set(key,(map.get(key)||0)+1)
  }
  const rows=[...map].sort((a,b)=>ordered?a[0].localeCompare(b[0]):b[1]-a[1])
  return `<section class="card"><h2>${label}</h2>${rows.map(([key,n])=>`<div class="item"><div class="row"><span>${esc(key)}</span><b class="right">${n}</b></div><div class="meter"><div style="width:${100*n/values.length}%"></div></div></div>`).join('')||'<p>No records yet.</p>'}</section>`
 }
 return '<p>Guest counts by home location and completed stays. The occasion chart counts saved dates.</p><div class="grid">'+
 chart('State or province',guests.map(p=>p.region))+chart('City',guests.map(p=>p.city&&[p.city,p.region].filter(Boolean).join(', ')))+
 chart('Country',guests.map(p=>p.country))+chart('Repeat visits',guests.map(p=>p.vip?'4+ · VIP':p.dates.length+' stays'),true)+
 chart('Occasions by month',events.map(e=>e.day.slice(5,7)+' · '+displayDay(e.day).split(' ')[0]),true)+
 chart('Email permission',guests.map(p=>p.opted?'Opted in':'No consent'))+'</div>'
}
function addEventEditor(o={}){
 $('annualFields').insertAdjacentHTML('beforeend',`<div class="row item">
 <label style="flex:2">Occasion<input required maxlength="100" placeholder="Anniversary" value="${esc(o.label||'')}"></label>
 <label>Month<input type="number" min="1" max="12" required value="${o.day?.slice(5,7)||''}"></label>
 <label>Day<input type="number" min="1" max="31" required value="${o.day?.slice(8)||''}"></label>
 <button type="button" onclick="this.parentElement.remove()">Remove</button></div>`)
}
function pastEditor(date=''){
 $('pastFields').insertAdjacentHTML('beforeend',`<div class="row"><label>Departure<input type="date" required max="${registry.day}" value="${date}"></label><button type="button" onclick="this.parentElement.remove()">Remove</button></div>`)
}
function profileEditor(id=''){
 const p=registry.people.find(c=>c.id===id)||{groups:[],manual:[],dates:[],occasions:[]}
 const input=(name,label,type='text')=>`<label>${label}<input name="${name}" type="${type}" maxlength="254" value="${esc(p[name]||'')}" ${name==='name'?'required':''}></label>`
 const other=registry.people.filter(c=>c.id!==id)
 box(id?'Edit guest':'Add guest',`<form id="profileEdit">
 <small>Staff only · Use fictional pilot data</small>
 ${input('name','Guest name')}${input('email','Email','email')}
 <label class="taskline"><input type="checkbox" name="opted" ${p.opted?'checked':''}>Guest has agreed to marketing emails</label>
 <div class="grid"><div>${input('city','City')}${input('region','State or province')}</div><div>${input('postal','ZIP or postal code')}${input('country','Country')}</div></div>
 <label>Email groups · separate with commas<input name="groups" value="${esc(p.groups.join(', '))}" placeholder="Wine weekends, weddings"></label>
 <div id="groupChoices" class="row"></div>
 <h3>Annual reminders</h3><div id="annualFields"></div><button type="button" onclick="addEventEditor()">＋ Add occasion</button>
 <h3>Completed stays · ${p.dates.length}${p.vip?' · VIP':''}</h3>
 <p>${p.dates.map(displayDay).join(' · ')||'No completed stays'}</p>
 <small>Add past departures missing from the report. The same date counts once.</small>
 <div id="pastFields"></div><button type="button" onclick="pastEditor()">＋ Add past stay</button>
 <p id="profileError" role="alert" class="danger"></p>
 <button class="primary">Save guest</button> <button type="button" onclick="closeBox()">Cancel</button>
 ${id?'<button type="button" id="deleteGuest" class="danger">Delete profile</button>':''}</form>
 ${id&&other.length?`<details class="item"><summary>Merge duplicate guest</summary>
 <p>Keep this profile, combine dates and groups, and clear email consent. This cannot be undone.</p>
 <select id="mergeGuest"><option value="">Select duplicate</option>${other.map(c=>'<option value="'+c.id+'">'+esc([c.name,c.email,place(c),c.dates[0]].filter(Boolean).join(' · '))+'</option>').join('')}</select>
 <button id="mergeProfiles">Merge profiles</button></details>`:''}`)
 p.occasions.forEach(addEventEditor)
 p.manual.forEach(pastEditor)
 const form=$('profileEdit'),fields=form.elements
 fields.email.oninput=()=>{fields.opted.checked=false}
 for(const group of hotelGroups()){
  const item=document.createElement('button')
  item.type='button';item.textContent='+ '+group
  item.onclick=()=>{fields.groups.value=[...new Set([...fields.groups.value.split(',').map(x=>x.trim().toLowerCase()).filter(Boolean),group])].join(', ')}
  $('groupChoices').append(item)
 }
 async function submit(input){
  try{
   const saved=await registryCall({id,...input})
   registry=saved
   if(form.isConnected)closeBox()
   if($('registry'))showDirectory()
   notify('Guest directory updated')
  }catch(e){if($('profileError'))$('profileError').textContent=e.message}
 }
 if($('deleteGuest'))$('deleteGuest').onclick=()=>{
  if(confirm('Delete this profile and its guest history? Calendar rows and backups remain. Importing the same calendar data can recreate the profile without email consent.'))submit({remove:true})
 }
 if($('mergeProfiles'))$('mergeProfiles').onclick=()=>{
  const merge=$('mergeGuest').value
  if(merge&&confirm('Merge '+$('mergeGuest').selectedOptions[0].textContent+' into '+p.name+' and clear email consent?'))submit({merge})
 }
 form.onsubmit=e=>{
  e.preventDefault()
  const values=Object.fromEntries(new FormData(form))
  const occasions=[...$('annualFields').children].map(row=>{
   const [label,m,d]=row.querySelectorAll('input')
   return {label:label.value.trim(),day:'2000-'+m.value.padStart(2,'0')+'-'+d.value.padStart(2,'0')}
  })
  submit({...values,groups:values.groups.split(','),opted:fields.opted.checked,manual:[...$('pastFields').querySelectorAll('input')].map(el=>el.value),occasions})
 }
}
