labels.push('Guest calendar')
paths.push('M3 5h18v16H3z M3 10h18 M8 2v6 M16 2v6')
let overviewGroup=1
let cal
function calendarReset(day=today()){
 overviewGroup=1
 cal={from:day,to:day,month:day.slice(0,7)+'-01',mode:'day',anchor:null,group:0,query:'',demo:false}
}
calendarReset()
const usingReport=()=>!!prep&&!cal.demo
function calendarData(imported=usingReport()){
 if(imported)return prep.calendar.map((r,rowIndex)=>({
  ...r,rowIndex,unitType:r.unitType||PMS.type(r.room),guest:r.guest||'Name missing',from:r.start&&r.end?r.start:r.service,to:r.start&&r.end?r.end:r.service,
  reference:(r.gmail?'Gmail · ':'')+(r.id?'#'+r.id:r.gmail?'No reference':'Report row '+r.number),requests:[r.request,r.daily&&'Daily notes · '+r.daily,r.occasion&&'Special occasion · '+r.occasion].filter(Boolean),pack:r.task,partial:!r.start||!r.end
 }))
 return data.stays.map((r,rowIndex)=>({...r,rowIndex,unitType:r.unitType||PMS.type(r.room),guest:data.desk.contacts[r.contact]?.name||'Name missing',
  reference:nameOf(r),from:r.start,to:r.end,rate:rateText(r),pack:stayPackages(r),
  requests:hkRequests(r).map(x=>meta(x).decision+(x[3]?' · Resolved':'')+' · '+x[2])
 }))
}
function calSelect(day){
 if(tab===15)return PMS.date(day)
 if(tab===12&&$('hdReport')){cal.from=cal.to=day;cal.month=day.slice(0,7)+'-01';monthDraw();Hotel.date(day);return}
 if(cal.mode==='range'&&!cal.anchor){
  cal.from=cal.to=cal.anchor=day
 }else{
  const a=cal.anchor||day
  cal.from=a<day?a:day;cal.to=a>day?a:day;cal.anchor=null
 }
 cal.month=day.slice(0,7)+'-01';cal.group=0;cal.query=''
 overviewGroup=1
 if(tab!==13){
  go(0)
  if(cal.anchor&&matchMedia('(max-width:760px)').matches)$('quickMonth').open=true
  if(!cal.anchor&&$('dateOverview').getBoundingClientRect().top>innerHeight*.45)document.querySelector('#view .hero').scrollIntoView({block:'start'})
 }
 else{
  $('calSearch').value=''
  calendarInit()
 }
}
function overviewDate(){
 const long=d=>new Date(d+'T12:00Z').toLocaleDateString('en-US',{timeZone:'UTC',weekday:'short',month:'short',day:'numeric',year:'numeric'})
 return long(cal.from)+(cal.from===cal.to?'':' – '+long(cal.to))
}
function dateOverview(){
 return `<section class="card" id="dateOverview">
 <div class="row"><span class="pill">${PMS.calendarRows()?'Front desk & imports':'Demo reservations'}</span>
 ${deskServer?'<button class="right" onclick="weeklyNotes(cal.from)">Edit daily notes</button>':''}
 <button onclick="Hotel.jump(0)">Tape chart</button><button onclick="cal.group=0;cal.query='';go(13)">Full calendar</button>
 <button onclick="if(prep)setPrepDate(cal.from);go(12);if(!prep){$('hkDay').value=cal.from;hkDraw()}">Housekeeping</button></div>
 <div id="dateNotes"></div><div id="calList" aria-live="polite"></div></section>`
}
async function dateNotes(){
 const root=$('dateNotes')
 if(!root||!deskServer)return
 try{
  const rows=await weeklyAPI('/notes')
  root.innerHTML=rows.filter(r=>r.day>=cal.from&&r.day<=cal.to&&(r.note||r.occasion)).reverse().map(r=>`<div class="item"><b>${esc(fmt(r.day))}</b>${r.note?'<p>Daily notes · '+esc(r.note)+'</p>':''}${r.occasion?'<p>Special occasions · '+esc(r.occasion)+'</p>':''}</div>`).join('')
 }catch{root.textContent='Staff notes unavailable.'}
}
function calMove(amount){
 const d=new Date(cal.month)
 d.setUTCMonth(d.getUTCMonth()+amount)
 if(d.getUTCFullYear()>=1000&&d.getUTCFullYear()<10000)cal.month=iso(d)
 monthDraw()
}
function monthDraw(){
 const m=new Date(cal.month+'T12:00'),n=new Date(m.getFullYear(),m.getMonth()+1,0).getDate(),records=tab===15?PMS.month():PMS.calendarRows()||calendarData()
 const caption=m.toLocaleDateString('en-US',{month:'long',year:'numeric'})
 let html='<div class="monthTop"><button aria-label="Previous month" onclick="calMove(-1)">‹</button><strong>'+caption+'</strong><button aria-label="Next month" onclick="calMove(1)">›</button></div><div class="daysGrid">'
 html+=Array.from('SMTWTFS').map(s=>'<span>'+s+'</span>').join('')+'<i></i>'.repeat(m.getDay())
 for(let i=1;i<=n;i++){
  const day=add(cal.month,i-1),selected=day>=cal.from&&day<=cal.to
  const count=records.filter(r=>r.from<=day&&r.to>=day).length
  html+=`<button data-date="${day}" aria-pressed="${selected}" aria-label="${fmt(day)}, ${count} reservations" class="${selected?'chosen ':''}${count?'hasStay ':''}${day===today()?'now':''}" onclick="calSelect('${day}')">${i}</button>`
 }
 html+='</div><div class="monthTop"><button onclick="cal.mode=\'day\';cal.anchor=null;calSelect(today())">Today</button><button aria-pressed="'+(cal.mode==='range')+'" onclick="cal.mode=cal.mode===\'range\'?\'day\':\'range\';cal.anchor=null;monthDraw()">Date range</button></div>'
 html+='<small>'+(cal.mode==='range'?(cal.anchor?'Select the last date':cal.from!==cal.to?'Range selected · Pick again':'Select the first date'):'• Reservation on file')+'</small>'
 $('miniMonth').innerHTML=html
 if(tab===15)$('miniMonth').querySelector('.monthTop:last-of-type button:last-child').hidden=true
}
function calendarInit(){
 const side=$('calendarSide')
 if(frontOnly){side.innerHTML='';return}
 const mobile=matchMedia('(max-width:760px)').matches
 side.innerHTML=mobile&&tab!==13?'<details id="quickMonth"><summary>Dates</summary><div id="miniMonth"></div></details>':'<div id="miniMonth"></div>'
 if(tab===13&&mobile)$('mobileMonth').append($('miniMonth'))
 monthDraw()
 if(tab===13||tab===0)drawCalendar()
 if(tab===0){dateNotes();$('sections').scrollTop=0}
}
function calendarPage(){
 return `<div class="row calendarActions"><button class="primary" onclick="Hotel.jump(0)">Tape chart</button><span class="pill">${PMS.calendarRows()?'Front desk & imports':'Demo reservations'}</span>
 ${prep?`<button onclick="cal.demo=!cal.demo;cal.group=0;render()">${usingReport()?'View demo':'View import'}</button>`:''}
 <button class="right" onclick="overviewGroup=1;go(0)">Overview & arrivals</button><button onclick="if(prep)setPrepDate(cal.from);go(12);if(!prep){$('hkDay').value=cal.from;hkDraw()}">Housekeeping & upload</button><button onclick="window.print()">Print list</button></div>
 ${usingReport()?savedSummary():''}<div id="mobileMonth"></div>
 <section class="card calReport"><div class="calInputs">
 <label>From<input type="date" id="calFrom" min="1000-01-01" max="9999-12-31" onchange="dateInput(true)"></label>
 <label>Through<input type="date" id="calTo" min="1000-01-01" max="9999-12-31" onchange="dateInput(false)"></label>
 <label>Search stays<input type="search" placeholder="Guest, room, package or note" id="calSearch" value="${esc(cal.query)}" oninput="cal.query=this.value;cal.group=0;drawCalendar()"></label></div>
 <div id="calList" aria-live="polite"></div></section>`
}
function dateInput(first){
 const el=$(first?'calFrom':'calTo')
 if(!el.value||!el.validity.valid)return drawCalendar()
 if(first){cal.from=el.value;if(cal.from>cal.to||cal.mode==='day')cal.to=cal.from}
 else{cal.to=el.value;if(cal.to<cal.from)cal.from=cal.to}
 cal.mode=cal.from===cal.to?'day':'range'
 cal.anchor=null;cal.month=el.value.slice(0,7)+'-01';cal.group=0;monthDraw();drawCalendar()
}
function drawCalendar(){
 const overview=tab===0,group=overview?overviewGroup:cal.group
 if(!overview){$('calFrom').value=cal.from;$('calTo').value=cal.to}
 const records=PMS.calendarRows()||calendarData(),between=d=>d>=cal.from&&d<=cal.to
 const found=records.filter(r=>r.from<=cal.to&&r.to>=cal.from&&(overview||[r.guest,r.room,r.reference,r.unitType,r.rate,r.pack,r.notes,...r.requests].join(' ').toLowerCase().includes(cal.query.trim().toLowerCase())))
 const groups=['All stays','Arrivals','Stayovers','Departures','Packages & notes']
 const list=found.map(r=>{
  const flags=[true,r.partial?r.state==='Arrival':between(r.start),r.partial?r.state==='Stayover':add(r.start,1)<=cal.to&&add(r.end,-1)>=cal.from&&add(r.start,1)<r.end,r.partial?r.state==='Departure':between(r.end),!!(r.pack||r.notes||r.requests.length)]
  return {r,flags}
 }).sort((a,b)=>String(a.r.room||'zzz').localeCompare(String(b.r.room||'zzz'),'en',{numeric:true})||a.r.from.localeCompare(b.r.from))
 const visible=list.filter(x=>x.flags[group])
 if(overview)visible.sort((a,b)=>(group===3?a.r.to.localeCompare(b.r.to):a.r.from.localeCompare(b.r.from)))
 const range=fmt(cal.from)+(cal.from===cal.to?'':' – '+fmt(cal.to))
 const badges=['','Arrival','Stayover','Departure']
 $('calList').innerHTML=`<div class="calStats">${groups.map((name,i)=>`<button data-stay-filter="${i}" aria-pressed="${i===group}" onclick="${overview?'overviewGroup':'cal.group'}=${i};drawCalendar()"><b>${list.filter(x=>x.flags[i]).length}</b>${name}</button>`).join('')}</div>
 <h2>${overview?(group===1?'Incoming reservations':groups[group]):range}</h2><small>${visible.length} reservations · ${overview?overviewDate():groups[group]} · ${PMS.calendarRows()?'Front desk & imports':'Demo data'}${cal.from!==cal.to?' · A stay may span several categories.':''}</small>
 ${usingReport()&&records.some(r=>r.partial)?'<p class="muted">Incomplete stays appear only on the known arrival or service day.</p>':''}
 ${visible.map(({r,flags})=>{
 const overlap=r.room&&!r.partial&&r.start<r.end&&records.some(o=>o!==r&&!o.partial&&o.start<o.end&&o.room===r.room&&o.start<r.end&&r.start<o.end&&o.start<=cal.to&&r.start<=cal.to&&o.end>cal.from&&r.end>cal.from)
 const status=badges.slice(1).filter((_,i)=>flags[i+1])
 return `<article class="stayLine item"><div><b>${r.room?'Room '+esc(r.room):'Unassigned'}</b><p>${esc(r.unitType||'Room type missing')}</p><small>${r.partySize?'Party · '+esc(r.partySize):'Party size missing'}</small>${overlap?'<p class="danger">Room overlap</p>':''}</div>
 <div><h3>${esc(r.guest)}</h3><small>${esc(r.reference)}</small><p>${r.start?fmt(r.start):'?'} → ${r.end?fmt(r.end):'?'}</p>
 ${status.map(t=>'<span class="pill '+(t==='Arrival'?'green':t==='Departure'?'warm':'')+'">'+t+'</span>').join(' ')||'<small>Verify dates</small>'}
 ${r.booked?'<p>'+(r.estimated?'Estimated booking date · ':'Booked · ')+esc(fmt(r.booked))+'</p>':''}
 ${r.status?'<p>'+esc(r.status)+'</p>':''}</div>
 <div>${r.checked&&usingReport()&&cal.from===cal.to?'<span class="pill '+(r.checked.includes(cal.from)?'green':'warm')+'">'+(r.checked.includes(cal.from)?'Prep complete':'Prep unchecked')+'</span><br>':''}<b>${esc(r.rate||'Rate missing')}</b>${r.pack?'<p>Package · '+esc(r.pack)+(packageReady(r,r.pack)?' · Prepared':'')+'</p>':''}
 ${r.requests.map(t=>'<p>'+esc(t)+'</p>').join('')}
 ${r.notes?'<p class="calNotes">'+esc(r.notes)+'</p>':!r.pack&&!r.requests.length?'<small> No notes or extras recorded</small>':''}
 ${r.deskIndex!==undefined?`<div><button class="link" onclick="PMS.openStay(${r.deskIndex})">Manage reservation</button></div>`:!usingReport()?`<div><button class="link" onclick="contact(${r.contact})">Profile</button> <button class="link" onclick="edit(${r.id})">Edit stay</button></div>`:''}</div></article>`
 }).join('')||(overview&&group===1?'<p class="item">No arrivals recorded for these dates. <button class="link" onclick="overviewGroup=0;drawCalendar()">View all stays</button></p>':'<p class="item">No matching stays in this data source. Check your dates and filters.</p>')}`
}
matchMedia('(max-width:760px)').addEventListener('change',()=>{if($('miniMonth'))calendarInit()})

function noticeSummary(items){
 const short=items.filter(x=>x.short).length,packages=items.filter(x=>x.pack).length
 return [short&&short+' short-notice',packages&&packages+' with packages'].filter(Boolean).join(' · ')
}
let noticeFilter=0
function filterNotices(index){
 noticeFilter=index
 showBookingNotices(deskNotices(calendarData(!!prep),today()))
}
function sampleAlert(){
 const start=add(today(),2)
 const r={id:nextId(),source:'Expedia',booked:today(),room:0,start,end:add(start,1),addOn:'Welcome basket'}
 data.stays.push(r)
 refreshBookings(r.id)
 $('bookingNotices').scrollIntoView({block:'start'})
}
async function resolveNotice(index,kind,undo=false){
 const raw=prep?prep.calendar[index]:data.stays[index]
 if(!raw||savingCalendar)return
 const changed={...raw}
 const pack=prep?raw.task:stayPackages(raw)
 if(kind==='package')changed.preparedPackage=undo?'':packageKey(raw,pack)
 else changed.shortHandled=undo?'':shortKey(raw)
 if(prep){
  const rows=prep.calendar.slice()
  rows[index]=changed
  if(!await commitCalendar({rows,saved:prep.saved,day:prep.day},{checkOnly:true}))return
  prep.calendar=rows
  setPrepDate(prep.day)
 }else{
  data.stays[index]=changed
  save()
 }
 updateAlerts()
 notify(undo?'Alert reopened':kind==='package'?'Package marked prepared':'Short-notice booking handled')
}
function showBookingNotices({items,completed,unknown}){
 const root=$('bookingNotices')
 if(!root)return
 const groups=[items,items.filter(x=>x.short),items.filter(x=>x.pack)]
 const visible=groups[noticeFilter]
 root.innerHTML=`<section class="card"><div class="row"><h2>Booking alerts</h2><span class="pill">${prep?'Saved calendar':'Demo stays'}</span>
 ${!prep?'<button class="right" onclick="sampleAlert()">Add sample alert</button>':''}</div>
 <p class="muted">Short notice includes same-day bookings and reservations made 1 or 2 days before check-in. Packages appear regardless of booking date.</p>
 <div class="calStats bookingFilters" style="grid-template-columns:repeat(3,minmax(0,1fr))">${['All flagged stays','Short notice · 0–2 days','Booked packages'].map((name,i)=>`<button data-notice-filter="${i}" aria-pressed="${noticeFilter===i}" onclick="filterNotices(${i})"><b>${groups[i].length}</b>${name}</button>`).join('')}</div>
 ${visible.length?'':'<p>No active reservations in this category.</p>'}
 ${unknown?'<p class="muted">Timing unavailable for '+unknown+' reservations. Check booking and arrival dates.</p>':''}
 ${visible.map(({r,arrival,lead,short,pack,prepared,handled})=>`<article class="item bookingNotice">
 <div class="row"><b>${esc(r.guest)} · ${r.room?'Room '+esc(r.room):'Unassigned'}</b><small>${esc(r.reference)}</small>
 ${short?'<span class="pill warm">Short notice · '+(lead===0?'Same day':lead+' day'+(lead===1?'':'s')+' before check-in')+'</span>':''}
 ${pack?'<span class="pill">Package booked</span>':''}</div>
 <p>${r.start?'Check-in':'Service date'} · ${fmt(arrival)}${r.booked?(r.estimated?' · Estimated booking date ':' · Booked ')+fmt(r.booked):' · Booking date missing'}</p>
 ${pack?'<p><b>'+esc(pack)+'</b> · '+esc(r.rate||'No rate')+'</p>':''}
 ${prepared?'<p class="good">Package prepared · '+esc(r.pack)+'</p>':''}
 ${handled?'<p class="good">Short notice handled</p>':''}
 ${r.notes?'<p>'+esc(r.notes)+'</p>':''}

 <div class="row">
 ${pack?`<button class="primary" onclick="resolveNotice(${r.rowIndex},'package')">Mark package prepared</button>`:''}
 ${short?`<button onclick="resolveNotice(${r.rowIndex},'short')">Mark short notice handled</button>`:''}
 ${prep?`<button onclick="setPrepDate('${r.partial?r.service:arrival}');go(12)">Open housekeeping</button>`:`<button onclick="edit(${r.id})">Edit reservation</button>`}
 </div></article>`).join('')}
 ${completed.length?`<details id="resolvedNotices" class="item"><summary>Completed actions · ${completed.length} stay${completed.length===1?'':'s'}</summary>
 ${completed.map(({r,arrival,prepared,handled,pack})=>`<div class="item"><b>${esc(r.guest)} · ${r.room?'Room '+esc(r.room):'Unassigned'} · ${fmt(arrival)}</b>
 ${prepared?`<div class="row"><p>Prepared · ${esc(pack)}</p><button onclick="resolveNotice(${r.rowIndex},'package',true)">Reopen package</button></div>`:''}
 ${handled?`<div class="row"><p>Short notice handled</p><button onclick="resolveNotice(${r.rowIndex},'short',true)">Reopen short notice</button></div>`:''}</div>`).join('')}</details>`:''}</section>`
}
