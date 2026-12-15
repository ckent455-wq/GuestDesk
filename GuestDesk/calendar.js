labels.push('Guest calendar')
paths.push('M3 5h18v16H3z M3 10h18 M8 2v6 M16 2v6')
let cal
function calendarReset(day=today()){
 cal={from:day,to:day,month:day.slice(0,7)+'-01',mode:'day',anchor:null,group:0,query:'',demo:false}
}
calendarReset()
const usingReport=()=>!!prep&&!cal.demo
function calendarData(){
 if(usingReport())return prep.calendar.map(r=>({
  ...r,guest:r.guest||'Name missing',from:r.start&&r.end?r.start:r.service,to:r.start&&r.end?r.end:r.service,
  reference:r.id?'#'+r.id:'Report row '+r.number,requests:[],pack:r.task,partial:!r.start||!r.end
 }))
 return data.stays.map(r=>({...r,guest:data.desk.contacts[r.contact]?.name||'Name missing',
  reference:nameOf(r),from:r.start,to:r.end,rate:rateText(r),pack:data.rates[r.rate-1]?.[2],
  requests:hkRequests(r).map(x=>meta(x).decision+(x[3]?' · Resolved':'')+' · '+x[2])
 }))
}
function calSelect(day){
 if(cal.mode==='range'&&!cal.anchor){
  cal.from=cal.to=cal.anchor=day
 }else{
  const a=cal.anchor||day
  cal.from=a<day?a:day;cal.to=a>day?a:day;cal.anchor=null
 }
 cal.month=day.slice(0,7)+'-01';cal.group=0;cal.query=''
 if(tab!==13){go(13);document.querySelector('aside').scrollTop=0}
 else{
  $('calSearch').value=''
  calendarInit()
 }
}
function calMove(amount){
 const d=new Date(cal.month)
 d.setUTCMonth(d.getUTCMonth()+amount)
 if(d.getUTCFullYear()>=1000&&d.getUTCFullYear()<10000)cal.month=iso(d)
 monthDraw()
}
function monthDraw(){
 const m=new Date(cal.month+'T12:00'),n=new Date(m.getFullYear(),m.getMonth()+1,0).getDate(),records=calendarData()
 const caption=m.toLocaleDateString('en-US',{month:'long',year:'numeric'})
 let html='<div class="monthTop"><button aria-label="Previous month" onclick="calMove(-1)">‹</button><strong>'+caption+'</strong><button aria-label="Next month" onclick="calMove(1)">›</button></div><div class="daysGrid">'
 html+=Array.from('SMTWTFS').map(s=>'<span>'+s+'</span>').join('')+'<i></i>'.repeat(m.getDay())
 for(let i=1;i<=n;i++){
  const day=add(cal.month,i-1),selected=day>=cal.from&&day<=cal.to
  const count=records.filter(r=>r.from<=day&&r.to>=day).length
  html+=`<button data-date="${day}" aria-pressed="${selected}" aria-label="${fmt(day)}, ${count} reservations" class="${selected?'chosen ':''}${count?'hasStay ':''}${day===today()?'now':''}" onclick="calSelect('${day}')">${i}</button>`
 }
 html+='</div><div class="monthTop"><button onclick="calendarReset();calSelect(today())">Today</button><button aria-pressed="'+(cal.mode==='range')+'" onclick="cal.mode=cal.mode===\'range\'?\'day\':\'range\';cal.anchor=null;monthDraw()">Date range</button></div>'
 html+='<small>'+(cal.mode==='range'?(cal.anchor?'Select the last date':cal.from!==cal.to?'Range selected · Pick again':'Select the first date'):'• Reservation on file')+'</small>'
 $('miniMonth').innerHTML=html
}
function calendarInit(){
 const side=$('calendarSide')
 if(frontOnly){side.innerHTML='';return}
 side.innerHTML='<details '+(tab===13?'open':'')+'><summary>Choose dates</summary><div id="miniMonth"></div></details>'
 if(tab===13&&matchMedia('(max-width:760px)').matches)$('mobileMonth').append($('miniMonth'))
 monthDraw()
 if(tab===13)drawCalendar()
}
function calendarPage(){
 return `<div class="row calendarActions"><span class="pill">${usingReport()?'Saved report':'Demo reservations'}</span>
 ${prep?`<button onclick="cal.demo=!cal.demo;cal.group=0;render()">${usingReport()?'View demo':'View import'}</button>`:''}
 <button class="right" onclick="if(prep)setPrepDate(cal.from);go(12);if(!prep){$('hkDay').value=cal.from;hkDraw()}">Housekeeping & upload</button><button onclick="window.print()">Print list</button></div>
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
 $('calFrom').value=cal.from;$('calTo').value=cal.to
 const records=calendarData(),between=d=>d>=cal.from&&d<=cal.to
 const found=records.filter(r=>r.from<=cal.to&&r.to>=cal.from&&[r.guest,r.room,r.reference,r.unitType,r.rate,r.pack,r.notes,...r.requests].join(' ').toLowerCase().includes(cal.query.trim().toLowerCase()))
 const groups=['All stays','Arrivals','Stayovers','Departures','Packages & notes']
 const list=found.map(r=>{
  const flags=[true,r.partial?r.state==='Arrival':between(r.start),r.partial?r.state==='Stayover':add(r.start,1)<=cal.to&&add(r.end,-1)>=cal.from&&add(r.start,1)<r.end,r.partial?r.state==='Departure':between(r.end),!!(r.pack||r.notes||r.requests.length)]
  return {r,flags}
 }).sort((a,b)=>String(a.r.room||'zzz').localeCompare(String(b.r.room||'zzz'),'en',{numeric:true})||a.r.from.localeCompare(b.r.from))
 const visible=list.filter(x=>x.flags[cal.group])
 const range=fmt(cal.from)+(cal.from===cal.to?'':' – '+fmt(cal.to))
 const badges=['','Arrival','Stayover','Departure']
 $('calList').innerHTML=`<div class="calStats">${groups.map((name,i)=>`<button aria-pressed="${i===cal.group}" onclick="cal.group=${i};drawCalendar()"><b>${list.filter(x=>x.flags[i]).length}</b>${name}</button>`).join('')}</div>
 <h2>${range}</h2><small>${visible.length} reservations · ${groups[cal.group]} · ${usingReport()?'Imported report only':'Demo data'}${cal.from!==cal.to?' · A stay may span several categories.':''}</small>
 ${usingReport()&&records.some(r=>r.partial)?'<p class="muted">Incomplete dates appear only on the report service day.</p>':''}
 ${visible.map(({r,flags})=>{
 const overlap=r.room&&!r.partial&&r.start<r.end&&records.some(o=>o!==r&&!o.partial&&o.start<o.end&&o.room===r.room&&o.start<r.end&&r.start<o.end&&o.start<=cal.to&&r.start<=cal.to&&o.end>cal.from&&r.end>cal.from)
 const status=badges.slice(1).filter((_,i)=>flags[i+1])
 return `<article class="stayLine item"><div><b>${r.room?'Room '+esc(r.room):'Unassigned'}</b><p>${esc(r.unitType||'Room type missing')}</p><small>${r.partySize?'Party · '+esc(r.partySize):'Party size missing'}</small>${overlap?'<p class="danger">Room overlap</p>':''}</div>
 <div><h3>${esc(r.guest)}</h3><small>${esc(r.reference)}</small><p>${r.start?fmt(r.start):'?'} → ${r.end?fmt(r.end):'?'}</p>
 ${status.map(t=>'<span class="pill '+(t==='Arrival'?'green':t==='Departure'?'warm':'')+'">'+t+'</span>').join(' ')||'<small>Verify dates</small>'}
 ${r.status?'<p>'+esc(r.status)+'</p>':''}</div>
 <div>${usingReport()&&cal.from===cal.to?'<span class="pill '+(r.checked.includes(cal.from)?'green':'warm')+'">'+(r.checked.includes(cal.from)?'Prep complete':'Prep unchecked')+'</span><br>':''}<b>${esc(r.rate||'Rate missing')}</b>${r.pack?'<p>Package · '+esc(r.pack)+'</p>':''}
 ${r.requests.map(t=>'<p>'+esc(t)+'</p>').join('')}
 ${r.notes?'<p class="calNotes">'+esc(r.notes)+'</p>':!r.pack&&!r.requests.length?'<small> No notes or extras recorded</small>':''}
 ${!usingReport()?`<div><button class="link" onclick="contact(${r.contact})">Profile</button> <button class="link" onclick="edit(${r.id})">Edit stay</button></div>`:''}</div></article>`
 }).join('')||'<p class="item">No matching stays in this data source. Check your dates and filters.</p>'}`
}
window.addEventListener('resize',()=>{if(tab===13)calendarInit()})
