'use strict'
const Hotel=(()=>{
 const me=HotelUser,manager=me.role==='Manager',server=location.hostname==='127.0.0.1'
 const names=HotelRules.rights
 const field=(label,id,value='',attrs='')=>`<label>${label}<input id="${id}" value="${esc(value)}" maxlength="70" required ${attrs}></label>`
 const password=(label,id,optional=false)=>`<label>${label}<input type="password" autocomplete="new-password" minlength="15" maxlength="256" id="${id}" ${optional?'':'required'}></label>`
 const btn=(text,call,cls='')=>`<button class="${cls}" type="button" onclick="Hotel.${call}">${text}</button>`
 const opts=(a,v)=>a.map(t=>`<option ${v===t?'selected':''}>${esc(t)}</option>`).join('')
 const busy=t=>`<p class="pmHint" role="status">${esc(t)}</p>`
 async function api(path,body){
  const res=await fetch('/api/'+path,{method:body?'POST':'GET',headers:{'Content-Type':'application/json'},body:body?JSON.stringify(body):undefined,cache:'no-store'})
  const json=await res.json()
  if(!res.ok)throw Error(json.error||'Access denied or the service is unavailable.')
  return json
 }
 let users=[],day=today(),reports=[],roomFilter='',siteFilter='',floorFilter='',selected=new Set(),turn=0
 function form(title,html,label,action){
  show(title,`<div class="hdForm">${html}</div><p role="alert" id="hdError"></p>`,label,()=>{
   const button=$('editor').querySelector('button.primary')
   button.disabled=true
   action().then(()=>{if(button.isConnected)closeBox()}).catch(e=>{if(button.isConnected){$('hdError').textContent=e.message;button.disabled=false}})
   return false
  })
 }
 function changePassword(){
  form('Change passphrase',password('Current passphrase','hdOld')+password('New passphrase · 15 characters minimum','hdNew')+'<p>All sessions for your account will sign out.</p>','Save and sign out',async()=>{
   await api('staff/password',{previous:$('hdOld').value,password:$('hdNew').value})
   location.replace('/')
  })
 }
 function team(){
  if(!server)return '<section class="card">Open the Windows app to manage staff accounts.</section>'
  queueMicrotask(refreshTeam)
  return '<section id="hdTeam" class="card">Loading employees…</section>'
 }
 async function refreshTeam(){
  const root=$('hdTeam')
  if(!root)return
  try{
   const result=await api('team')
   if(!root.isConnected)return
   users=result.users
   const all=result.owner?[result.owner,...users]:users
   root.innerHTML=`<div class="pmBar"><h2>${esc(me.hotel)} · ${me.site}</h2>${me.owner?btn('Add property','hotel()'):''}${btn('+ Employee','employee()','primary')}</div>
    <p class="muted">Everyone at this hotel signs in with property ID <b>${me.site}</b> and their own username and passphrase.</p>
    <div class="pmScroll"><table><thead><tr><th>Employee</th><th>Security level</th><th>Access</th><th>Status</th><th></th></tr></thead><tbody>
    ${all.map(u=>`<tr><td><b>${esc(u.name)}</b><br>${esc(u.user)}</td><td>${u.id==='owner'?'Owner':esc(u.role)}</td><td class="hdWrap">${u.rights.map(k=>esc(names[k])).join(' · ')}${u.role==='Manager'?' · Manage team and rooms':''}</td><td>${u.enabled?'Active':'Disabled'}</td><td>${u.id===me.id?btn('Change passphrase','changePassword()'):u.id==='owner'||!me.owner&&u.rights.includes('portfolio')?'Owner managed':btn('Edit',`employee(${users.indexOf(u)})`)}</td></tr>`).join('')}
    </tbody></table></div>
    <h3>Security levels</h3><p class="muted">Managers control employees and inventory at their hotel. Only the owner adds hotels, switches properties, grants cross-property housekeeping and manages the original integrations.</p>
    <div class="hdLevels">${Object.entries(HotelRules.presets).slice(1).map(([role,rights])=>`<div><b>${role}</b><br>${rights.map(k=>names[k]).join(' · ')||'Select individual permissions'}</div>`).join('')}</div>
    <h3>Recent changes</h3><div id="hdEvents"></div>`
   const events=await api('events')
   if(root.isConnected)$('hdEvents').innerHTML=eventTable(events.slice(0,50))
  }catch(e){root.textContent=e.message}
 }
 function eventTable(list){
  return list.length?`<div class="pmScroll"><table><thead><tr><th>When</th><th>Employee</th><th>Action</th><th>Details</th></tr></thead><tbody>${list.map(r=>`<tr><td>${esc(new Date(r.stamp).toLocaleString())}</td><td>${esc(r.home+' / '+r.actor)}</td><td>${esc(r.action)}</td><td class="hdWrap">${esc(r.detail)}</td></tr>`).join('')}</tbody></table></div>`:busy('No changes recorded yet.')
 }
 function employee(i){
  const u=users[i]||{name:'',user:'',role:'Front desk',rights:HotelRules.presets['Front desk'],enabled:true}
  form(u.id?'Edit employee':'New employee',`<div class="hdPair">${field('Full name','hdName',u.name)}${field('Username','hdUser',u.user,'autocomplete="off"')}</div>
   ${password(u.id?'Reset passphrase · leave blank to keep':'Passphrase · 15 characters minimum','hdPassword',!!u.id)}
   <label>Security level<select id="hdRole">${opts(Object.keys(HotelRules.presets),u.role)}</select></label>
   ${PMS.profiles().length?`<label>Apply security profile<select id="hdProfile"><option value="">Individual permissions</option>${PMS.profiles().map((t,j)=>`<option value="${j}">${esc(t.name)}</option>`).join('')}</select></label>`:''}
   <div id="hdRights"></div>
   <label class="hdCheck"><input id="hdActive" type="checkbox" ${u.enabled?'checked':''}>Account active</label>
   <p class="pmHint">Saving signs this employee out. They can change their passphrase from their account menu.</p>`,'Save employee',async()=>{
    await api('team',{action:'employee',id:u.id,name:$('hdName').value,user:$('hdUser').value,password:$('hdPassword').value,role:$('hdRole').value,enabled:$('hdActive').checked,
     rights:[...document.querySelectorAll('#hdRights input:checked')].map(el=>el.value)})
    await refreshTeam();notify('Employee saved')
   })
  function checks(rights){
   $('hdRights').innerHTML=Object.keys(names).filter(k=>me.owner||k!=='portfolio').map(k=>`<label class="hdCheck"><input type="checkbox" value="${k}" ${rights.includes(k)?'checked':''} ${$('hdRole').value==='Manager'&&k!=='portfolio'?'disabled':''}>${names[k]}</label>`).join('')
  }
  checks(u.rights)
  if($('hdProfile'))$('hdProfile').onchange=e=>{const t=PMS.profiles()[e.target.value];if(t){$('hdRole').value='Custom';checks(t.rights)}}
  $('hdRole').onchange=()=>checks(HotelRules.presets[$('hdRole').value])
  $('hdRights').onchange=e=>{
   if($('hdRole').value!=='Manager')$('hdRole').value='Custom'
   if(e.target.value==='portfolio'&&e.target.checked)$('hdRights').querySelector('[value=clean]').checked=true
  }
 }
 function hotel(){
  form('Add property',field('Hotel name','hdName')+'<label>Room numbers or names<textarea required rows="4" id="hdRooms" placeholder="101, 102, 103"></textarea></label><p>Separate rooms by commas or new lines. GuestDesk assigns the next available three-digit ID on this computer.</p>','Create property',async()=>{
   const {code}=await api('team',{action:'hotel',name:$('hdName').value,rooms:$('hdRooms').value.split(/[,\r\n\t]+/).map(r=>r.trim()).filter(Boolean)})
   location.assign('/?site='+code+'#team')
  })
 }
 function jump(i){
  PMS.switchTo(i)
  go(15)
 }
 function shortcuts(){
  const list=[]
  if(may('book'))list.push([0,'Tape chart'],[6,'Groups'],[8,'Waitlist'])
  if(may('sell'))list.push([9,'Point of sale'])
  if(may('clean'))list.push([4,'Housekeeping'])
  if(may('work'))list.push([5,'Maintenance'])
  if(may('rates'))list.push([3,'Rates'])
  if(may('folio'))list.push([2,'Folios'])
  if(may('finance'))list.push([10,'Reports'],[7,'Financials'])
  if(manager)list.push([11,'Setup'])
  return list
 }
 function account(){
  if(!server||$('hdAccount'))return
  document.body.classList.add('staffDesk')
  const group=document.createElement('div')
  group.id='hdAccount'
  const hotels=me.hotels
  group.innerHTML=(hotels.length>1?`<select aria-label="Current property" id="hdSwitch">${hotels.map(h=>`<option value="${h.code}" ${me.site===h.code?'selected':''}>${h.code} · ${esc(h.name)}</option>`).join('')}</select>`:`<strong>${me.site} · ${esc(me.hotel)}</strong>`)+btn(esc(me.name),'changePassword()')
  document.querySelector('header').insertBefore(group,document.querySelector('header').lastElementChild)
  if($('hdSwitch'))$('hdSwitch').onchange=()=>location.assign('/?site='+$('hdSwitch').value+'#frontdesk')
 }
 function decorate(){
  account()
  if(frontOnly||!server)return
  document.querySelector('header .pill').textContent=tab>=15||tab===12?'Staff pilot':'Local demo'
  if(tab===12){
   const panel=$('importPanel')
   if(panel)panel.insertAdjacentHTML('beforebegin',house())
  }
  if(tab===11)$('view').insertAdjacentHTML('afterbegin',`<section class="card"><b>Staff access</b> · Employee accounts and permissions ${btn('Manage employees','teamPage()','primary')}</section>`)
  const fast=document.querySelector('#shortcuts .fast')
  if(fast){
   fast.lastElementChild.insertAdjacentHTML('beforebegin',btn('Staff access','teamPage()',tab===16?'selected':''))
   if(tab===15)fast.lastElementChild.insertAdjacentHTML('beforebegin','<button onclick="pairBox()">Connect phone</button><button onclick="checkRelease()">Updates</button>')
   const nav=$('sections')
   nav.children[15].onclick=()=>jump(0)
   for(const [i,name] of shortcuts().filter(([k])=>[0,9,10,11,5].includes(k))){
    const link=document.createElement('button')
    link.innerHTML=icon(({0:15,9:6,10:10,11:11,5:12})[i])+name
    link.className='deskJump'
    link.style.order=i===0?-6:i===11?-1:-2
    link.onclick=()=>jump(i)
    nav.append(link)
   }
   {
    const primary=fast.children[1]
    primary.onclick=()=>jump(0)
    primary.title='Open the room tape chart'
   }
  }
 }
 function restricted(){
  account()
  const choices=shortcuts()
  if(tab!==16||!manager)tab=15
  document.querySelector('aside>button').hidden=true
  document.body.classList.add('limitedDesk')
  $('runTest').hidden=true
  document.querySelector('header .pill').textContent=me.role
  $('foot').textContent='Local hotel workspace · Pilot only · Use fictional guest data'
  $('sections').innerHTML=choices.map(([i,t])=>btn(t,`jump(${i})`)).join('')+(manager?btn('Staff access','teamPage()'):'')
  if($('calendarSide')&&tab===15)calendarInit()
  $('view').innerHTML=tab===16?'<h1>Staff access</h1>'+team():'<h1>Front desk</h1>'+propertyPage()
 }
 function house(){
  if(!server)return ''
  queueMicrotask(()=>report())
  return `<section class="card hdDaily"><div class="pmBar"><h2>Daily housekeeping</h2>
   <input aria-label="Housekeeping date" id="hdDay" type="date" value="${day}" onchange="Hotel.date(this.value)">${btn('Today','date()')}</div>
   <div id="hdReport" aria-live="polite">Loading rooms…</div></section>`
 }
 async function report(keep=false){
  const root=$('hdReport'),id=++turn
  if(!root)return
  if(!keep)selected.clear()
  try{
   const result=await api('rooms?day='+day)
   if(!root.isConnected||id!==turn)return
   reports=result
   if(!reports.some(g=>g.code===siteFilter))siteFilter=''
   if(!floors().includes(floorFilter))floorFilter=''
   draw()
  }catch(e){root.textContent=e.message}
 }
 const floors=()=>[...new Set(reports.filter(h=>!siteFilter||siteFilter===h.code).flatMap(h=>h.rooms.map(r=>r.floor)).filter(Boolean))]
 function visible(){
  return reports.flatMap((h,j)=>h.rooms.map((r,i)=>({...r,hotel:h,idx:j+'-'+i}))).filter(r=>(!siteFilter||r.hotel.code===siteFilter)&&(!roomFilter||r.state===roomFilter)&&(!floorFilter||r.floor===floorFilter))
 }
 function draw(){
  const rows=visible(),n=rows.filter(r=>selected.has(r.idx)).length
  $('hdReport').innerHTML=`<div class="hdTools"><select id="hdSite" aria-label="Hotel filter"><option value="">All properties</option>${reports.map(h=>`<option value="${h.code}" ${siteFilter===h.code?'selected':''}>${h.code} · ${esc(h.name)}</option>`).join('')}</select>
   <select id="hdFloor" aria-label="Housekeeping floor" ${floors().length?'':'hidden'}><option value="">All floors</option>${opts(floors(),floorFilter)}</select>
   <select id="hdFilter" aria-label="Readiness filter"><option value="">All statuses</option>${opts(HotelRules.states,roomFilter)}</select>
   <span>${roomCount(rows.length)} · <b id="hdN">${n} selected</b></span>
   ${btn('Mark clean',"bulk('Clean')",'primary hdBulk')}${btn('Mark dirty',"bulk('Dirty')",'hdBulk')}</div>
   <div class="pmScroll"><table><thead><tr><th><input type="checkbox" id="hdAll" aria-label="Select all visible rooms"></th><th>Property</th><th>Room</th><th>Status</th><th>Assigned to</th><th>Schedule · ${fmt(day)}</th><th></th></tr></thead>
   <tbody>${rows.map(r=>`<tr><td><input type="checkbox" aria-label="Select ${esc(r.hotel.code+' room '+r.room)}" value="${r.idx}" ${selected.has(r.idx)?'checked':''}></td><td>${esc(r.hotel.name)} · ${r.hotel.code}</td><td><b>${esc(r.room)}</b> ${esc(r.roomType)}<small class="sgFloor">${esc(r.floor)}</small></td><td><span class="pmTag ${r.state==='Dirty'?'red':['Clean','Inspected'].includes(r.state)?'green':'gray'}">${esc(r.state)}</span></td><td>${esc(r.owner||'—')}</td><td>${esc(r.events.join(' · ')||'—')}</td><td>${r.hotel.code===me.site?btn('Update',`room(${r.idx.split('-')[1]})`):''}</td></tr>`).join('')}</tbody></table></div>
   ${rows.length?'':busy('No rooms match the filters.')}<p role="alert" id="hdError"></p>`
  $('hdSite').onchange=e=>{siteFilter=e.target.value;floorFilter='';selected.clear();draw()}
  $('hdFloor').onchange=e=>{floorFilter=e.target.value;selected.clear();draw()}
  $('hdFilter').onchange=e=>{roomFilter=e.target.value;selected.clear();draw()}
  $('hdReport').onchange=e=>{
   if(e.target.type!=='checkbox')return
   const all=e.target===$('hdAll')
   for(const box of document.querySelectorAll('#hdReport tbody input')){
    if(all)box.checked=e.target.checked
    if(box.checked)selected.add(box.value);else selected.delete(box.value)
   }
   count()
  }
  count()
 }
 function count(){
  $('hdN').textContent=selected.size+' selected'
  const n=visible().length
  $('hdAll').checked=!!n&&n===selected.size
  $('hdAll').indeterminate=selected.size>0&&selected.size<n
  document.querySelectorAll('.hdBulk').forEach(b=>b.disabled=!selected.size)
 }
 async function bulk(state){
  const items=visible().filter(r=>selected.has(r.idx))
  if(!items.length)return
  const groups=reports.map(h=>({site:h.code,revision:h.revision,calendarRevision:h.calendarRevision,rooms:items.filter(r=>r.hotel===h).map(r=>r.room)})).filter(g=>g.rooms.length)
  document.querySelectorAll('.hdBulk').forEach(b=>b.disabled=true)
  try{
   await api('rooms',{groups,day,state})
   selected.clear()
   await PMS.load()
   if(tab===12)await report()
   notify(roomCount(items.length)+' marked '+state.toLowerCase())
  }catch(e){
   if($('hdError'))$('hdError').textContent=e.message
   if($('hdReport'))count()
  }
 }
 function date(d=today()){
  if(!HotelRules.validDay(d))return
  day=d
  PMS.openDate(d)
  if($('hdDay'))$('hdDay').value=d
  if(tab===12&&me.legacy){
   cal.from=cal.to=d;cal.month=d.slice(0,7)+'-01';if($('miniMonth'))monthDraw()
   if(prep){setPrepDate(d);if($('prepDay'))$('prepDay').value=d;drawPrep()}
   else if($('hkDay')){$('hkDay').value=d;hkDraw()}
  }
  report()
 }
 return {account,api,btn,decorate,restricted,jump,team,teamPage:()=>go(16),hotel,employee,changePassword,house,report,bulk,date,selected:()=>!!$('hdReport')&&!!selected.size,
  setDay:d=>day=d,room:i=>PMS.room(i,day),eventTable,shortcuts}
})()
function teamPage(){return Hotel.team()}
