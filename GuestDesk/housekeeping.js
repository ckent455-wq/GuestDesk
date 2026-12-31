labels.push('Housekeeping')
paths.push('M3 20V9l9-7 9 7v11z M7 16l3 3 7-8')
let activeStayKey=null
function prepareHousekeeping(){
 data.rates??=[['ROOM','Room only',''],['ROM','Romance','Romance package'],['CELEB','Celebration','Celebration package']]
 for(const r of data.stays){
  r.uid??=crypto.randomUUID()
  r.notes??=''
  r.rate??=0
 }
}
function rateText(r){
 const rate=data.rates[r.rate-1]
 return rate?rate.slice(0,2).join(' · '):'Unassigned rate'
}
const hkRequests=r=>data.inbox.filter(x=>meta(x).stayKey===r.uid&&typeOf(x)===1)
function stayPackages(r){
 return [...new Set([data.rates[r.rate-1]?.[2],r.addOn].filter(Boolean))].join(' + ')
}
function hkFields(r){
 return `<label>Booking date<input type="date" id="bookedOn" value="${esc(r.booked||'')}"></label><label>Room type<input id="unitType" maxlength="90" placeholder="e.g. King suite" value="${esc(r.unitType||'')}"></label><label>Guests in room<input id="partySize" type="number" min="1" max="99" value="${esc(r.partySize||'')}"></label><label>Rate type<select id="stayRate">${picks(['Unassigned rate',...data.rates.map(a=>a.slice(0,2).join(' · '))],r.rate||0)}</select></label>
 <label>Additional package<input id="stayPackage" maxlength="180" placeholder="e.g. Flowers or breakfast" value="${esc(r.addOn||'')}"></label>
 <label>Reservation notes · staff only, printed on housekeeping report<textarea id="stayNotes" placeholder="e.g. Extra pillows before arrival" maxlength="1600">${esc(r.notes||'')}</textarea></label>`
}
function hkRead(r){r.addOn=$('stayPackage').value.trim();r.booked=$('bookedOn').value;r.unitType=$('unitType').value.trim();r.partySize=$('partySize').value;r.rate=+$('stayRate').value;r.notes=$('stayNotes').value.trim()}
function housekeeping(){
 if(prep)return importPanel()+prepView()
 return importPanel()+`<section class="card hkControls"><div class="row"><h2>Housekeeping report</h2><button class="right" onclick="rateList()">Manage rate types</button><button class="primary" onclick="window.print()">Print report</button></div>
 <p class="muted">Sample rates · Includes check-outs on the selected day. Confirm package requests before setting up rooms.</p>
 <div class="hkFilters"><label>Service date<input type="date" id="hkDay" value="${today()}" onchange="hkDraw()"></label>
 <label>Stay status<select id="hkStatus" onchange="hkDraw()"><option>All stays</option><option>Arrival</option><option>Stayover</option><option>Departure</option></select></label>
 <label>Rate type<select id="hkRate" onchange="hkDraw()">${picks(['All rates','Unassigned rate',...data.rates.map(r=>r.slice(0,2).join(' · '))],0)}</select></label>
 <label>Search<input type="search" id="hkSearch" oninput="hkDraw()" placeholder="Room, guest, code, package, notes"></label></div>
 <div class="row"><label class="taskline"><input type="checkbox" id="hkOnly" onchange="hkDraw()">Only stays with packages, requests or notes</label><button class="link right" onclick="render()">Reset filters</button></div></section><section id="hkResults" class="card" aria-live="polite"></section>`
}
function hkDraw(){
 if(prep)return drawPrep()
 const day=$('hkDay').value,q=$('hkSearch').value.trim().toLowerCase(),rate=+$('hkRate').value-1,status=$('hkStatus').value
 const result=$('hkResults')
 if(!day){result.textContent='Choose a service date.';return}
 const rows=[]
 for(const r of data.stays){
  if(day<r.start||day>r.end)continue
  const state=day===r.end?'Departure':day===r.start?'Arrival':'Stayover'
  if(rate>=0&&r.rate!==rate||status!=='All stays'&&status!==state)continue
  const guest=data.desk.contacts[r.contact].name,pack=stayPackages(r),requests=hkRequests(r)
  if($('hkOnly').checked&&!pack&&!requests.length&&!r.notes)continue
  if(![r.room||'Unassigned',guest,nameOf(r),rateText(r),pack,r.notes,...requests.map(x=>x[2]+' '+meta(x).decision)].join(' ').toLowerCase().includes(q))continue
  rows.push({r,state,guest,pack,requests})
 }
 rows.sort((a,b)=>String(a.r.room||'\uffff').localeCompare(String(b.r.room||'\uffff'),'en',{numeric:true})||a.r.start.localeCompare(b.r.start))
 const conflictsToday=conflicts(data.stays,day).filter(c=>c.start===day)
 result.innerHTML=`<div class="eyebrow">The Saint George Hotel · Housekeeping · Demo</div><h2>${fmt(day)} · ${rows.length} ${rows.length===1?"stay":"stays"}</h2>
 <p>${['Arrival','Stayover','Departure'].map(s=>s+'s: '+rows.filter(x=>x.state===s).length).join(' · ')}</p>
 ${conflictsToday.length?'<p class="danger">Booking conflict tonight · '+conflictsToday.map(c=>c.room?'Room '+esc(c.room):'Over capacity').join(', ')+'</p>':''}
 ${rows.map(({r,state,guest,pack,requests})=>`<article class="hkRow item"><div><span class="pill">${state}</span><h2>${r.room?'Room '+esc(r.room):'Unassigned'}</h2><b>${esc(guest)}</b><br><small>${nameOf(r)}<br>${datesOf(r)}</small></div>
 <div><h3>${esc(rateText(r))}</h3>${pack?'<p>Included · '+esc(pack)+(packageReady(r,pack)?' · Prepared':'')+'</p>':''}
 ${requests.map(x=>`<p><b>${meta(x).decision}${x[3]?' · Resolved':''}</b> · ${esc(x[2])} <button class="link" onclick="thread(${data.inbox.indexOf(x)})">Review</button></p>`).join('')}
 ${!requests.length&&!pack?'<small>No package or request recorded</small>':''}</div>
 <div><b>Reservation notes</b><p>${esc(r.notes||'—')}</p></div><button onclick="hkEdit(${r.id})">Edit stay</button></article>`).join('')||'<p>No matching reservations. Choose another date or clear the filters.</p>'}`
}
function hkEdit(id){
 const r=data.stays.find(x=>x.id===id)
 show('Room '+(r.room||'unassigned')+' · '+nameOf(r),hkFields(r)+'<label>New package or service request · optional<input id="hkWant" maxlength="250" placeholder="e.g. Anniversary flowers"></label>','Save stay',()=>{
  hkRead(r)
  const text=$('hkWant').value.trim()
  if(text){
   const x=[data.desk.contacts[r.contact].name,'Guest request',text,false]
   meta(x).stayKey=r.uid
   data.inbox.unshift(x);recordIncoming()
  }
  save();hkDraw();updateAlerts();if(document.getElementById("col0"))previewReport()
 })
}
function rateList(){
 box('Rate types',`<p>Enter the rate codes used by the hotel. Changes to a rate apply to every linked stay.</p><button class="primary" onclick="rateEdit(-1)">Add rate type</button>${data.rates.map(([code,title,pack],i)=>`<div class="item row"><div><b>${esc(code)} · ${esc(title)}</b><br><small>${esc(pack||'No included package')}</small></div><button onclick="rateEdit(${i})">Edit</button></div>`).join('')}`)
}
function rateEdit(i){
 const [code,title,pack]=data.rates[i]||['','','']
 show('Rate details',field('Code','codeInput',code)+field('Rate name','nameInput',title)+`<label>Included package or setup<input id="packInput" maxlength="240" value="${esc(pack)}"></label><p id="codeError" class="danger"></p>`,'Save rate',()=>{
  const c=$('codeInput').value.trim().toUpperCase(),n=$('nameInput').value.trim()
  if(!c||!n||data.rates.some((x,j)=>j!==i&&x[0]===c)){$('codeError').textContent='Enter a unique code and a rate name.';return false}
  data.rates[i<0?data.rates.length:i]=[c,n,$('packInput').value.trim()]
  const sel=$('hkRate')
  if(sel)sel.innerHTML=picks(['All rates','Unassigned rate',...data.rates.map(a=>a.slice(0,2).join(' · '))],+sel.value)
  save();hkDraw();updateAlerts();if(document.getElementById("col0"))previewReport()
 })
}
function requestStay(i){
 const x=data.inbox[i],m=meta(x)
 if(typeOf(x)!==1)return ''
 const found=data.stays.find(r=>r.uid===m.stayKey)
 if(frontOnly)return found?'<p>'+nameOf(found)+' · '+esc(rateText(found))+'</p>':''
 return `<label>Housekeeping reservation<select onchange="linkRequest(${i},this.value)"><option value="">${m.stayKey&&!found?'Stay removed':'Unlinked request'}</option>${data.stays.map(r=>`<option value="${esc(r.uid)}" ${r===found?'selected':''}>${esc(data.desk.contacts[r.contact].name)} · ${nameOf(r)} · Room ${esc(r.room||'unassigned')} · ${fmt(r.start)}</option>`).join('')}</select></label>`
}
function linkRequest(i,key){
 meta(data.inbox[i]).stayKey=key
 const r=data.stays.find(x=>x.uid===key)
 logDesk(i,'Housekeeping',r?'Linked to '+nameOf(r):'Unlinked')
 updateDesk();thread(i)
}

