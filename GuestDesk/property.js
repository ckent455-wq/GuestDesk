'use strict'
function propertyPage(){return PMS.page()}
const PMS=(()=>{
 const tabs=['Tape chart','Reservations','Folios','Rates','Housekeeping','Maintenance','Groups','Financials']
 const seeBill=may('folio')||may('finance')
 const permitted=i=>i===2?seeBill:may(['book','book','finance','rates','clean','work','book','finance'][i])
 const states=HotelRules.states
 const uid=()=>crypto.randomUUID(), key='guestdesk-property-1'
 const initial=()=>({inventory:[...defaultRooms],stays:[],house:{},work:[],plans:[
  {id:uid(),name:'Standard',base:12500,weekend:14500,min:1,start:'',end:'',stop:false}
 ]})
 let db,rev,day=today(),section=0,busy=false,rows=[],query='',filter='',snapshot,drag
 const money=n=>((n||0)/100).toLocaleString('en-US',{style:'currency',currency:'USD'})
 const cents=s=>Math.round(Number(s)*100)
 const nights=(a,b)=>(Date.parse(b)-Date.parse(a))/86400000
 const span=(a,b)=>Array.from({length:nights(a,b)},(_,i)=>add(a,i))
 const overlap=(r,a,b)=>r.start<b&&r.end>a
 const active=r=>['Reserved','In house'].includes(r.status)
 const blocked=r=>!r.done&&r.block
 const type=r=>db?HotelRules.roomType(db,HotelUser.site,r):''
 const floor=r=>HotelRules.floorOf(HotelUser.site,r)
 const label=r=>[r,type(r)].filter(Boolean).join(' · ')
 const allTypes=()=>[...new Set(db.inventory.map(type).filter(Boolean))].sort()
 const house=(r,d=today())=>HotelRules.status(db,r,d)
 const ready=r=>states.slice(3).includes(house(r).state)
 const sum=a=>a.reduce((n,m)=>n+m,0)
 const total=r=>sum(r.prices)+sum(r.items.map(i=>i.amount))
 const val=id=>$(id).value.trim()
 const btn=(name,call,cls='')=>`<button type="button" class="${cls}" onclick="PMS.${call}">${name}</button>`
 const field=(label,id,value='',attrs='')=>`<label>${label}<input id="${id}" value="${esc(value)}" maxlength="100" ${attrs}></label>`
 const select=(caption,id,opts,value,attrs='')=>`<label>${caption}<select id="${id}" ${attrs}>${opts.map(o=>`<option value="${esc(o)}" ${o===value?'selected':''}>${esc(id==='pmRoom'?label(o):o)}</option>`).join('')}</select></label>`
 const dateInput=(label,id,date,required=true)=>field(label,id,date,'type="date" min="1900-01-01" max="9999-12-30" '+(required?'required':''))
 const amount=(label,id,n)=>field(label,id,(n/100).toFixed(2),'required type="number" min="0" max="999999" step=".01"')
 const empty=t=>`<div class="pmEmpty">${t}</div>`
 const tag=(t,c='')=>`<span class="pmTag ${c}">${esc(t)}</span>`
 const table=(headers,body)=>`<div class="pmScroll"><table><thead><tr>${headers.map(h=>`<th>${h}</th>`).join('')}</tr></thead><tbody>${body.join('')}</tbody></table></div>`
 function dialog(title,html,action,submit){
  show(title,`<div class="pmForm">${html}</div><p id="pmError" role="alert"></p>`,action,()=>{if(!busy)submit();return false})
 }
 function error(t){if($('pmError'))$('pmError').textContent=t;else notify(t)}
 const stale='Availability changed in another window. Reload GuestDesk before saving.'
 async function store(value){
  if(localStore){
   const record=JSON.parse(localStorage.getItem(key)||'{"revision":0}')
   if(!value)return record
   if(record.revision!==rev)throw Error(stale)
   localStorage.setItem(key,JSON.stringify({revision:rev+1,value}))
   return {revision:rev+1}
  }
  const response=await fetch('/api/property',{method:value?'POST':'GET',cache:'no-store',headers:{'Content-Type':'application/json'},
   body:value?JSON.stringify({revision:rev,calendarRevision:snapshot,value}):undefined})
  if(!response.ok)throw Error(response.status===409?stale:response.status===422?paymentWarning:(await response.json()).error||'Front desk unavailable. Check your permissions and reload.')
  return response.json()
 }
 async function saveChange(change,message){
  if(busy)return
  busy=true
  try{
   if(snapshot!==revision||!storageReady)throw Error(stale)
   const next=structuredClone(db)
   change(next)
   if(paymentRisk(next))throw Error(paymentWarning)
   const result=await store(next)
   db=result.value||next;rev=result.revision;syncRooms()
   closeBox();draw();if(tab===12)Hotel.report();notify(message)
  }catch(e){error(e.message)}finally{busy=false}
 }
 function syncRooms(){
  rooms=db.inventory
  $('roomCount').textContent=roomCount()
 }
 async function load(background=false){
  try{
   const record=await store()
   if(busy||record.revision<rev||background&&($('modal').open||drag!==undefined))return
   const old=rooms
   db=HotelRules.inventoryFor(record.value||initial(),HotelUser.site);rev=record.revision;syncRooms()
   if($('pm'))draw()
   else if(background&&JSON.stringify(old)!==JSON.stringify(rooms))render()
   else if(tab===12&&background)Hotel.report()
  }catch(e){if($('pm'))$('pm').innerHTML=empty(esc(e.message))}
 }
 function page(){
  queueMicrotask(()=>db?draw():load())
  return '<section id="pm">Loading front desk…</section>'
 }
 // Keep local accounting independent of replacement imports. Changed source dates
 // remain visible as separate inventory holds until staff reconcile the records.
 function combine(){
  rows=db.stays.map(r=>({...r,missing:!!r.source}))
  const linked=new Map(rows.filter(r=>r.source).map(r=>[r.source,r]))
  if(!prep||!may('book')&&!may('finance'))return
  const seen=new Map(),names=new Map(db.inventory.map(s=>[s.toLowerCase(),s]))
  for(const r of calendarData(true)){
   if(/cancel|no.?show|checked.?out/i.test(r.status))continue
   const k=stayKey(r),n=seen.get(k)||0
   seen.set(k,n+1)
   const source=JSON.stringify([k,r.start,r.end,n])
   if(linked.has(source)){linked.get(source).missing=false;continue}
   const label=String(r.room||'').trim()
   rows.push({source,imported:true,guest:r.guest,room:names.get(label.toLowerCase())||label,start:r.from,end:r.partial&&r.from?add(r.from,1):r.to,
    partial:r.partial,party:parseInt(r.partySize)||1,status:'Reserved',note:r.notes||'',prices:[],items:[],reference:r.reference})
  }
 }
 const byRoom=new Map(),indexes=new Map()
 const conflict=(room,a,b,except)=>(byRoom.get(room)||[]).some(r=>r!==except&&overlap(r,a,b))
 // An imported stay still consumes capacity when its room isn't mapped yet.
 // Count demand on the busiest night, not the sum of all stays in the range.
 function capacity(a,b,except){
  const changes=new Map()
  const bump=(d,n)=>changes.set(d,(changes.get(d)||0)+n)
  for(const group of byRoom.values())for(const r of group){
   if(r===except||!overlap(r,a,b))continue
   bump(r.start<a?a:r.start,1)
   if(r.end<b)bump(r.end,-1)
  }
  let used=0,peak=0
  for(const d of [...changes.keys()].sort()){
   used+=changes.get(d)
   peak=Math.max(peak,used)
  }
  return Math.max(0,db.inventory.length-peak)
 }
 function temporaryLabels(){
  return HotelUser.site==='001'&&!db.labelsConfirmed&&HotelRules.placeholders(db)
 }
 function date(d){if(!d||d<'1900-01-01'||d>'9999-12-01')return;day=d;if(section===4)Hotel.setDay(d);draw()}
 function switchTo(i,f=''){if(!permitted(i))return;if(i===0)mapMode=false;if(i===4)Hotel.setDay(day);section=i;query='';filter=f;draw()}
 function draw(){
  if(!$('pm')||!db)return
  if(!permitted(section))section=Hotel.shortcuts()[0][0]
  snapshot=revision;combine()
  cal.from=cal.to=day;cal.mode='day';cal.anchor=null;cal.month=day.slice(0,7)+'-01'
  if($('miniMonth'))monthDraw()
  byRoom.clear();indexes.clear()
  rows.forEach((r,i)=>indexes.set(r,i))
  for(const r of [...rows.filter(active),...db.work.filter(blocked)]){
   if(!byRoom.has(r.room))byRoom.set(r.room,[])
   byRoom.get(r.room).push(r)
  }
  const current=rows.filter(active),occupied=new Set(current.filter(r=>overlap(r,day,add(day,1))).map(r=>r.room))
  const open=capacity(day,add(day,1))
  const metrics=[['Available',open,0,''],['Booked rooms',db.inventory.filter(r=>occupied.has(r)).length,1,'Staying'],['Arrivals',current.filter(r=>r.start===day).length,1,'Arriving'],['Departures',current.filter(r=>r.end===day).length,1,'Departing'],['Open balances',money(sum(db.stays.map(r=>Math.max(0,total(r))))),2,'Balance due']]
  const alerts=rows.filter(review).length
  $('pm').innerHTML=`<div class="pmBar hdTop"><div ${section===4||section===7?'hidden':''}>${btn('‹','shift(-7)')}${btn('Today','today()')}${btn('›','shift(7)')} <input aria-label="Front desk date" type="date" value="${day}" onchange="PMS.date(this.value)"></div>
   ${temporaryLabels()?'<small>Old room numbers in use · Review Room setup</small>':''}
   ${HotelUser.role==='Manager'?btn('Room setup','setup()'):''}${may('book')?btn('+ Reservation','book()','primary'):''}</div>
   <div class="pmStats" ${section===4||section===7?'hidden':''}>${metrics.filter((m,i)=>i===4?may('finance'):may('book')).map(([t,n,i,f])=>btn(`${t}<strong>${n}</strong>`,`switchTo(${i},'${f}')`)).join('')}</div>
   <div class="pmTabs">${tabs.map((t,i)=>!permitted(i)?'':btn(t,`switchTo(${i})`,i===section?'chosen':'')).join('')}</div>
   ${alerts&&may('book')?btn(`${alerts} stay(s) need review · Check conflicts, missing rooms or report changes →`,"switchTo(1,'Review')",'pmAlert'):''}
   <div class="pmPanel">${[chart,list,list,rates,cleaning,maintenance,groups,financials][section]()}</div>
   <p class="pmHint" ${may('book')?'':'hidden'}>Local front desk · USD · ${prep?'Includes saved report stays. Partial dates hold the reported night only.':'No saved report. Demo stays are excluded.'} Local changes stay separate from report tools and booking channels. Verify sample rates and rooms before booking.</p>`
 }
 function review(r){return r.missing||active(r)&&(r.partial||!db.inventory.includes(r.room)||conflict(r.room,r.start,r.end,r))}

 let mapMode=false,level='',category=''
 const layoutMatch=r=>(!level||level===floor(r))&&(!category||category===type(r))
 function picker(id,hint,items,chosen=''){
  return `<select id="${id}" aria-label="${hint}" ${id==='pmKind'?'':'onchange="PMS.narrow()"'}><option value="">${hint}</option>${items.map(x=>`<option value="${esc(x)}" ${chosen===x?'selected':''}>${esc(x)}</option>`).join('')}</select>`
 }
 function narrow(){
  category=$('sgKind')?.value||''
  level=$('sgLevel')?.value||''
  draw()
 }
 function mapTile(id,soldOut){
  const r=String(id),i=db.inventory.indexOf(r)
  if(i<0||!layoutMatch(r))return '<span class="sgBlank" aria-hidden="true"></span>'
  const holds=(byRoom.get(r)||[]).filter(h=>h.start<=day&&day<h.end)
  const hit=holds[0],kind=type(r),idx=indexes.get(hit),multi=holds.length>1
  const reviewNeeded=multi||(!hit&&soldOut)
  const state=multi?'Conflict':hit?idx===undefined?'Blocked':hit.status:soldOut?'Review':'Available'
  const theme=kind.includes('Suite')?'suite':kind.includes('Accessible')?'access':kind==='King Parlor'?'parlor':kind==='Queen Double'?'double':kind==='King Single'?'king':'queen'
  const call=reviewNeeded?"switchTo(1,'Review')":!hit?`book(-1,${i},'${day}')`:idx===undefined?(may('work')?`work(${db.work.indexOf(hit)})`:'blockInfo()'):`detail(${idx})`
  return btn(`<b>${r}</b><span>${esc(kind)}</span><small>${state}</small>`,call,`sgTile ${theme} ${hit||soldOut?'held':''}`)
 }
 function floorPlan(){
  const soldOut=capacity(day,add(day,1))===0
  const tile=id=>mapTile(id,soldOut)
  return `<p class="pmHint">${fmt(day)} · Choose an available room to reserve it, or select a stay to view details. Diagram follows the hotel layout and is not to scale.</p>`+
   HotelRules.floors.map(f=>{
    const matches=db.inventory.filter(r=>floor(r)===f.name&&layoutMatch(r))
    if(!matches.length)return ''
    const open=matches.filter(r=>!conflict(r,day,add(day,1))).length
    return `<div class="sgLevel"><div class="pmBar"><h3>${f.name}</h3><span>${roomCount(matches.length)} · ${open} unblocked</span></div>
     <div class="sgScroll"><div class="sgPlan ${f.side.length>1?'third':'second'}">
      <div class="sgUpper">${f.upper.map(tile).join('')}</div>
      <div class="sgHall">Hallway</div>
      <div class="sgSide">${f.side.map(tile).join('')}</div>
      <div class="sgLower">${f.lower.map(tile).join('')}</div>
     </div></div></div>`
   }).join('')
 }
 function chart(){
  const levels=[...new Set(db.inventory.map(floor).filter(Boolean))],kinds=allTypes()
  if(!levels.includes(level))level=''
  if(!kinds.includes(category))category=''
  const mapped=levels.length&&db.inventory.every(floor)
  if(!mapped)mapMode=false
  const n=db.inventory.filter(layoutMatch).length
  return `<div class="pmBar sgTools"><div>${mapped?btn(mapMode?'Show tape chart':'Floor plan','toggleMap()'):''}
   ${levels.length?picker('sgLevel','All floors',levels,level):''}
   ${kinds.length?picker('sgKind','All room types',kinds,category):''}</div>
   <small>${roomCount(n)}${category||level?' shown':''}</small></div>`+
   (!n?empty('No rooms match these filters.'):mapMode?floorPlan():tape())
 }

 function tape(){
  const days=span(day,add(day,14))
  const header=days.map(d=>`<div>${new Date(d+'T12:00').toLocaleString('en-US',{weekday:'short'})}<b>${d.slice(-2)}</b></div>`).join('')
  return `<div class="pmBar"><strong>${fmt(day)} – ${fmt(days.at(-1))}</strong><div>${tag('Reserved')} ${tag('In house','green')} ${tag('Report','gold')} ${tag('Out of order','gray')}</div></div>
   <div class="pmScroll"><div class="pmStrip pmHead"><div>Room</div>${header}</div>${db.inventory.map((room,i)=>{
    if(!layoutMatch(room))return ''
    const holds=byRoom.get(room)||[]
    let line=btn(esc(room)+`<span class="sgType">${esc(type(room))}</span><small>${house(room,day).state}</small>`,`room(${i},'${day}')`)
    for(let j=0;j<14;){
     const d=days[j],hits=holds.filter(r=>r.start<=d&&r.end>d),r=hits[0]
     let size=1
     if(r&&hits.length===1)while(j+size<14&&days[j+size]<r.end&&!holds.some(h=>h!==r&&h.start===days[j+size]))size++
     const idx=indexes.get(r)??-1,issue=hits.length>1
     const title=issue?'Conflict':!r?'+':idx<0?r.task:r.guest
     const call=issue?"switchTo(1,'Review')":!r?`book(-1,${i},'${d}')`:idx<0?`work(${db.work.indexOf(r)})`:`detail(${idx})`
     const style=issue?'red':!r?'free':idx<0?'gray':r.imported?'gold':r.status==='In house'?'green':'blue'
     line+=`<button style="grid-column:span ${size}" class="${style}" title="${esc(room+' · '+d+' · '+title)}" onclick="PMS.${call}" ${!r?`ondragover="event.preventDefault()" ondrop="PMS.drop(${i},'${d}')"`:idx>=0&&!issue&&r.status==='Reserved'?`draggable="true" ondragstart="PMS.drag(${idx})" ondragend="PMS.drag()"`:''}>${esc(title)}</button>`
     j+=size
    }
    return `<div class="pmStrip">${line}</div>`
   }).join('')}</div><p class="pmHint">Select a night to book or drag a reservation to preview a move. Select a room number to update readiness.</p>`
 }

 function list(){
  const opts=['All','Arriving','Departing','Staying','Reserved','In house','Checked out','Cancelled','Balance due','Review']
  return `<div class="pmBar"><input type="search" placeholder="Guest, room or type" aria-label="Search reservations" value="${esc(query)}" oninput="PMS.search(this.value)">${select('Show','pmFilter',opts,filter,'onchange="PMS.filter(this.value)"')}</div><div id="pmResults">${results()}</div>`
 }
 function results(){
  let found=rows.filter(r=>{
   if(!(r.guest+' '+label(r.room)+' '+(r.reference||'')).toLowerCase().includes(query.toLowerCase()))return false
   switch(filter){
    case 'Arriving':return active(r)&&r.start===day
    case 'Departing':return active(r)&&r.end===day
    case 'Staying':return active(r)&&r.start<=day&&r.end>day
    case 'Review':return review(r)
    case 'Balance due':return total(r)>0
    case '':case 'All':return true
    default:return r.status===filter
   }
  }).sort((a,b)=>String(a.start).localeCompare(String(b.start)))
  return !found.length?empty('No matching stays.'):table(['Guest','Room','Arrival → departure','Status','Balance',''],found.map(r=>`<tr><td><b>${esc(r.guest)}</b><br>${r.source?tag(r.imported?'Report':'Local copy','gold'):''} ${review(r)?tag('Review','red'):''}</td><td>${esc(label(r.room)||'—')}</td><td>${esc(r.start||'?')} → ${esc(r.end||'?')}${r.partial?' (partial)':''}</td><td>${esc(r.status)}</td><td>${!seeBill?'—':r.imported?'Unpriced':money(total(r))}</td><td>${btn(section===2&&!r.imported?'Folio':'Open',`${section===2&&!r.imported?'folio':'detail'}(${indexes.get(r)})`)}</td></tr>`))
 }
 function detail(i){
  const r=rows[i],status=house(r.room).state
  const controls=[]
  if(active(r)&&may('book')){
   if(r.status==='Reserved')controls.push(btn(r.imported?'Set local rate & manage':'Edit stay',`book(${i})`,'primary'))
   if(!r.imported){
    controls.push(btn(r.status==='Reserved'?'Check in':'Check out',`transition(${i},${r.status==='Reserved'?0:1})`))
    if(r.status==='Reserved')controls.push(btn('Cancel reservation',`transition(${i},2)`))
   }
  }
  if(!r.imported&&seeBill)controls.push(btn('View folio',`folio(${i})`))
  const roomIdx=db.inventory.indexOf(r.room)
  if(roomIdx>=0&&may('clean'))controls.push(btn('Room status',`room(${roomIdx})`))
  box(r.guest,`<div class="pmDetail">${tag(r.status)} ${r.source?tag(r.reference||'Report','gold'):''}
   <h3>Room ${esc(label(r.room)||'unassigned')} · ${status}</h3>${esc(r.start||'?')} → ${esc(r.end||'?')} · Party of ${esc(r.party)}
   <p>${r.group?'Group · '+esc(r.group)+'<br>':''}${esc(r.note)}</p>${r.imported?'<p>Confirm the dates and price to manage a local copy. Report edits and channel messages remain separate.</p>':`<p>${esc(r.plan)}${seeBill?' · Balance <b>'+money(total(r))+'</b>':''}</p>`}
   ${review(r)?`<p class="pmAlert">${r.missing?'Original report stay changed or disappeared. Verify this local copy.':r.partial?'Partial dates. Confirm the full stay.':roomIdx<0?'Room outside your inventory.':'Room conflict. Review reservations and maintenance.'}</p>`:''}
   <div class="pmBar">${controls.join('')}</div></div>`)
 }
 function book(i=-1,roomIndex=-1,d=''){
  const r=rows[i],start=d||r?.start||day,end=d&&r?add(d,nights(r.start,r.end)):r?.end||add(start,1)
  const room=db.inventory[roomIndex]||r?.room
  const plans=db.plans.map(p=>p.name)
  const keep=r&&!r.imported?'Original quote':''
  if(keep)plans.unshift(keep)
  dialog(r?'Update reservation':'New reservation',
   field('Guest','pmGuest',r?.guest,'required')+field('Party size','pmParty',r?.party||1,'type="number" min="1" max="99" required')+
   dateInput('Arrival','pmStart',start)+dateInput('Departure','pmEnd',end)+
   select('Rate plan','pmPlan',plans,plans[0])+'<label>Room type'+picker('pmKind','All room types',allTypes(),!room&&!r&&section===0?category:'')+'</label>'+select('Available room','pmRoom',[],room,'required')+
   `<div id="pmQuote"></div>`+field('Stay notes','pmNote',r?.note),r?'Save reservation':'Reserve room',()=>{
    const q=quote()
    if(!val('pmGuest')||!val('pmRoom')||!q)return error('Confirm the guest, dates, rate and available room.')
    const item={...r,id:r?.id||uid(),guest:val('pmGuest'),party:Number(val('pmParty')),note:val('pmNote'),room:val('pmRoom'),unitType:type(val('pmRoom')),
     start:val('pmStart'),end:val('pmEnd'),status:'Reserved',items:r?.items||[],...q}
    delete item.imported;delete item.partial;delete item.missing
    saveChange(x=>{if(r?.id)x.stays[i]=item;else x.stays.push(item)},'Reservation saved')
   })
  function quote(){
   const a=val('pmStart'),b=val('pmEnd'),len=nights(a,b),plan=db.plans.find(p=>p.name===val('pmPlan'))
   let msg='',q
   if(!(len>0&&len<=365))msg='Choose a stay of 1–365 nights.'
   else if(!plan){
    if(a!==r.start||b!==r.end)msg='Choose a current plan for new dates.'
    else q={plan:r.plan,prices:r.prices}
   }else if(plan.stop||plan.start&&a<plan.start||plan.end&&b>plan.end)msg='Plan closed for these dates.'
   else if(len<plan.min)msg=`Minimum stay is ${plan.min} nights.`
   else q={plan:plan.name,prices:HotelRules.quote(plan,a,b)}
   const prev=$('pmRoom').value||room
   const slots=capacity(a,b,r)
   const available=slots?db.inventory.filter(v=>(!val('pmKind')||type(v)===val('pmKind'))&&!conflict(v,a,b,r)):[]
   if(!msg&&!slots)msg='No capacity left for these dates. Check reservations and maintenance blocks.'
   if(!msg&&!available.length)msg='No single room is free for the entire stay.'
   $('pmRoom').replaceChildren(...available.map(v=>new Option(label(v),v,false,v===prev)))
   if(prev&&!available.includes(prev))$('pmRoom').selectedIndex=-1
   $('pmQuote').textContent=msg||`${len} night(s) · ${money(sum(q.prices))} room total · ${roomCount(Math.min(slots,available.length))} available${prev&&!available.includes(prev)?' · Choose another room':''}`
   $('editor').querySelector('button.primary').disabled=!q||!available.length
   return q
  }
  for(const id of ['pmStart','pmEnd','pmPlan','pmKind'])$(id).onchange=quote
  quote()
 }
 function transition(i,op){
  const r=rows[i],name=['Check in','Check out','Cancel reservation'][op],now=today()
  let reason=''
  if(!op){
   if(!db.inventory.includes(r.room))reason='Assign an available room first.'
   else if(now<r.start||now>=r.end)reason='Check-in is available during the stay.'
   else if(conflict(r.room,r.start,r.end,r)||rows.some(s=>s.room===r.room&&s.status==='In house'))reason='Resolve the room conflict first.'
   else if(!ready(r.room))reason='Housekeeping must mark this room clean or inspected first.'
  }
  if(reason)return box(name,`<p>${reason}</p>${btn('Back',`detail(${i})`)}`)
  const cut=op===1&&now<r.end
  const prices=op===2?[]:cut?r.prices.slice(0,Math.max(1,nights(r.start,now))):r.prices
  const balance=sum(prices)+sum(r.items.map(x=>x.amount))
  dialog(name,`<p>${esc(r.guest)} · Room ${esc(label(r.room))} · ${fmt(now)}</p><p>${op===2?'Room charges will be removed. Posted entries remain.':op===1?'The room will be marked dirty. '+(cut?'Unused nights will be released. Minimum charge is one night.':''):''} ${seeBill?'Balance after this change: '+money(balance)+'.':''}</p>`,name,()=>{
   saveChange(x=>{
    const s=x.stays[i]
    s.status=['In house','Checked out','Cancelled'][op]
    s.updated=new Date().toISOString();s.prices=prices
    if(cut)s.end=now
    if(op===1&&localStore)HotelRules.mark(x,s.room,today(),{...house(s.room),state:'Dirty'})
   },name+' complete')
  })
 }
 function folio(i){
  const r=rows[i],items=r.items
  const lines=r.prices.map((n,j)=>`<tr><td>${add(r.start,j)}</td><td>Room · ${esc(r.plan)}</td><td>${money(n)}</td><td></td></tr>`)
  items.forEach((v,j)=>lines.push(`<tr><td>${esc(v.day)}</td><td>${esc(v.type)} · ${esc(v.memo)}</td><td>${money(v.amount)}</td><td>${may('folio')&&v.reverse===undefined&&!items.some(a=>a.reverse===j)?btn('Reverse',`post(${i},${j})`):''}</td></tr>`))
  box('Guest folio',`<div class="pmReceipt"><h3>${esc(r.guest)} · Room ${esc(label(r.room))}</h3>${esc(r.start)} → ${esc(r.end)} · ${r.status}
   ${table(['Date','Description','USD',''],lines)}<h3>${total(r)<0?'Credit':'Balance'} · ${money(Math.abs(total(r)))}</h3>
   <div class="pmBar">${may('folio')?btn('Post entry',`post(${i})`,'primary'):''}${btn('Print folio','print()')}${btn('Stay',`detail(${i})`)}</div></div>`)
 }
 function post(i,j){
  const r=rows[i],entry=r.items[j]
  dialog(entry?'Reverse entry':'Post folio entry',(entry?`<p>Reverse ${esc(entry.type)} · ${money(entry.amount)}</p>`:
   select('Type','pmType',['Charge','Tax','Payment','Credit','Refund'])+amount('Amount (USD)','pmAmount',0))+
   field(entry?'Reason':'Description','pmMemo','','required')+'<p>Records only. Process payments separately. Never enter card or bank details.</p>','Post',()=>{
    const type=entry?'Reversal':val('pmType'),amount=entry?-entry.amount:cents(val('pmAmount'))*(['Credit','Payment'].includes(type)?-1:1)
    if(!amount||!val('pmMemo'))return error('Enter a nonzero amount and a description.')
    saveChange(x=>x.stays[i].items.push({type,amount,day:today(),memo:val('pmMemo'),reverse:j}),'Folio updated')
   })
 }


 function groups(){
  const map=new Map()
  for(const r of rows)if(r.groupId){
   if(!map.has(r.groupId))map.set(r.groupId,[])
   map.get(r.groupId).push(r)
  }
  return `<div class="pmBar"><div><b>Group reservations</b><p class="pmHint">Reserve several rooms together. Manage each guest and folio separately.</p></div>${btn('+ New group','group()','primary')}</div>`+
   ([...map.values()].map(list=>{
    const first=list[0],remaining=list.filter(r=>r.status==='Reserved')
    return `<article class="hdGroup"><div class="pmBar"><div><b>${esc(first.group)}</b> · ${roomCount(list.filter(active).length)} active
      <p class="pmHint">${esc(first.lead||first.guest)} · ${esc(first.groupId.slice(0,8))}</p></div>
      ${btn('Add rooms',`group(${rows.indexOf(first)})`)}
      ${remaining.length?btn('Cancel remaining',`cancelGroup(${rows.indexOf(first)})`):''}</div>
      ${table(['Room','Guest','Arrival → departure','Status',''],list.map(r=>`<tr><td>${esc(label(r.room))}</td><td>${esc(r.guest)}</td><td>${esc(r.start)} → ${esc(r.end)}</td><td>${esc(r.status)}</td><td>${btn('Manage',`detail(${rows.indexOf(r)})`)}</td></tr>`))}</article>`
   }).join('')||empty('No group reservations yet.'))
 }
 function group(index){
  const first=rows[index],a=first?.start||day,b=first?.end||add(a,1)
  dialog(first?'Add rooms · '+first.group:'New group reservation',
   field('Group name','pmGroup',first?.group,first?'readonly':'required')+
   field('Group contact','pmLead',first?.lead,first?'readonly':'required')+
   dateInput('Arrival','pmStart',a)+dateInput('Departure','pmEnd',b)+
   select('Rate per room','pmPlan',db.plans.map(p=>p.name),first?.plan)+
   field('Guests per room','pmParty',1,'required type="number" min="1" max="99"')+
   '<div class="hdFull" id="groupRooms"></div><div id="pmQuote"></div>','Reserve selected rooms',()=>{
    const q=summary()
    if(!q||!val('pmGroup')||!val('pmLead'))return error('Check the contact, dates, rate and rooms.')
    const groupId=first?.groupId||uid()
    const list=q.chosen.map(i=>({id:uid(),groupId,group:val('pmGroup'),lead:val('pmLead'),guest:val('guest'+i)||val('pmLead'),party:Number(val('pmParty')),room:db.inventory[i],unitType:type(db.inventory[i]),start:val('pmStart'),end:val('pmEnd'),plan:val('pmPlan'),prices:q.prices,items:[],note:'',status:'Reserved'}))
    saveChange(x=>x.stays.push(...list),roomCount(list.length)+' reserved')
   })
  function summary(){
   const start=val('pmStart'),end=val('pmEnd'),plan=db.plans.find(p=>p.name===val('pmPlan'))
   const prices=HotelRules.quote(plan,start,end)
   const chosen=[...document.querySelectorAll('#groupRooms input:checked')].map(e=>Number(e.value))
   const slots=capacity(start,end)
   const ok=prices&&chosen.length>0&&chosen.length<=slots&&chosen.every(i=>!conflict(db.inventory[i],start,end))
   $('pmQuote').textContent=!prices?'Select dates that meet the plan window and minimum stay.':chosen.length>slots?'Only '+roomCount(slots)+' available.':roomCount(chosen.length)+' selected · '+money(sum(prices))+' each · '+money(sum(prices)*chosen.length)+' total'
   $('editor').querySelector('button.primary').disabled=!ok
   return ok?{prices,chosen}:null
  }
  function redraw(){
   const start=val('pmStart'),end=val('pmEnd')
   const html=db.inventory.map((r,i)=>{
    if(conflict(r,start,end))return ''
    const old=$('guest'+i),checked=$('pick'+i)?.checked
    return `<div class="hdPair"><label class="hdCheck"><input type="checkbox" id="pick${i}" value="${i}" ${checked?'checked':''}>Room ${esc(label(r))}</label><input aria-label="Guest for room ${esc(r)}" id="guest${i}" value="${esc(old?.value||'')}" maxlength="100" placeholder="Guest or use contact"></div>`
   }).join('')
   $('groupRooms').innerHTML=html||'No rooms available.'
   summary()
  }
  for(const id of ['pmStart','pmEnd','pmPlan'])$(id).onchange=redraw
  $('groupRooms').onchange=summary
  redraw()
 }
 function cancelGroup(index){
  const first=rows[index],list=rows.filter(r=>r.groupId===first.groupId&&r.status==='Reserved')
  dialog('Cancel remaining reservations?',`<p>${esc(first.group)} · ${roomCount(list.length)}. This releases reserved nights and removes their room charges. Posted folio entries and checked-in stays remain.</p>`,'Cancel reserved rooms',()=>{
   saveChange(x=>{for(const r of x.stays)if(r.groupId===first.groupId&&r.status==='Reserved'){r.status='Cancelled';r.prices=[];r.updated=new Date().toISOString()}},'Remaining reservations cancelled')
  })
 }
 function special(i){
  const p=db.plans[i]
  dialog('Nightly override · '+p.name,dateInput('First night','pmStart',day)+dateInput('Last night included','pmEnd',day)+
   amount('New nightly price','pmPrice',p.special?.[day]?.price??p.base)+select('Action','pmAction',['Set price','Use regular price'])+
   field('Reason for change','pmNote','','required')+'<p>Applies to new quotes only. The plan’s sales window and stay rules still apply.</p>','Save override',()=>{
    const a=val('pmStart'),b=val('pmEnd'),reason=val('pmNote')
    if(!reason||b<a||nights(a,b)>365)return error('Enter a reason and a range of up to 366 nights.')
    saveChange(x=>{
     const map=x.plans[i].special??={}
     for(const d of span(a,add(b,1))){
      if(val('pmAction')==='Set price')map[d]={price:cents(val('pmPrice')),reason}
      else delete map[d]
     }
    },'Nightly rates updated')
   })
 }
 async function events(kind){
  const root=$('hdChanges')
  if(!root||localStore)return
  try{
   const items=await Hotel.api('events')
   root.innerHTML=Hotel.eventTable(items.filter(e=>e.action===kind).slice(0,60))
  }catch(e){root.textContent=e.message}
 }
 let from='',to=''
 function journal(){
  const list=[]
  for(const r of db.stays){
   const push=(d,type,memo,n,actor='',reversed=false)=>{
    if(d>=from&&d<=to)list.push([d,r.room,r.guest,type,(reversed?'Reversal · ':'')+memo,n,actor])
   }
   r.prices.forEach((n,i)=>push(add(r.start,i),'Room',r.plan,n))
   for(const v of r.items)push(v.day,v.reverse===undefined?v.type:r.items[v.reverse]?.type||'Adjustment',v.memo,v.amount,v.actor||'',v.reverse!==undefined)
  }
  return list.sort((a,b)=>a[0].localeCompare(b[0]))
 }
 const journalHeader=['Date','Room','Guest','Category','Description','USD','Employee']
 function financials(){
  if(!from){from=day.slice(0,7)+'-01';to=day}
  const lines=journal()
  const amountFor=(...types)=>sum(lines.filter(r=>types.includes(r[3])).map(r=>r[5]))
  const charges=amountFor('Room','Charge','Credit'),taxes=amountFor('Tax'),paid=-amountFor('Payment','Refund')
  const due=sum(db.stays.map(s=>Math.max(0,total(s))))
  queueMicrotask(()=>events('Folio'))
  return `<div class="pmBar"><h2>Financial activity</h2>${dateInput('From','hdFrom',from)}${dateInput('Through','hdTo',to)}${btn('Apply','range()','primary')}${btn('Export CSV','exportJournal()')}</div>
   <p class="pmHint">${fmt(from)} – ${fmt(to)} · USD. Room charges use the stay night, including future nights. Other entries use their posting date. Reversals offset the original category.</p>
   <div class="hdLevels">${[['Charges less credits',charges],['Tax',taxes],['Payments less refunds',paid],['Net change',charges+taxes-paid]].map(([k,v])=>`<div>${k}<strong>${money(v)}</strong></div>`).join('')}</div>
   <div class="pmBar"><b>Outstanding across all stays · ${money(due)}</b>${btn('Review balances',"switchTo(2,'Balance due')")}</div>
   ${lines.length?table(journalHeader,lines.map(row=>'<tr>'+row.map((v,i)=>'<td>'+esc(i===5?money(v):v)+'</td>').join('')+'</tr>')):empty('No activity for this date range.')}
   <h3>Recent folio changes</h3><div id="hdChanges"></div>`
 }
 function range(){
  if(!val('hdFrom')||!val('hdTo')||val('hdFrom')>val('hdTo'))return notify('Choose a valid date range.')
  from=val('hdFrom');to=val('hdTo');draw()
 }
 function exportJournal(){
  const csv=[journalHeader,...journal()].map((row,k)=>row.map((v,i)=>{
   if(k&&i===5)return (v/100).toFixed(2)
   return '"'+String(v).replace(/^(\s*[=+\-@])/,"'$1").replaceAll('"','""')+'"'
  }).join(',')).join('\r\n')
  const link=document.createElement('a')
  link.href=URL.createObjectURL(new Blob(['\ufeff',csv],{type:'text/csv;charset=utf-8'}))
  link.download='GuestDesk-'+HotelUser.site+'-'+from+'-'+to+'.csv'
  link.click();setTimeout(()=>URL.revokeObjectURL(link.href),3000)
 }
 function rates(){
  queueMicrotask(()=>events('Rates'))
  return `<div class="pmBar"><b>Nightly rates · USD</b>${btn('+ Rate plan','plan()')}</div>`+
   table(['Plan','Sun–Thu','Fri–Sat','Minimum nights','Stay window','Sales',''],db.plans.map((p,i)=>`<tr><td>${esc(p.name)}</td><td>${money(p.base)}</td><td>${money(p.weekend)}</td><td>${p.min}</td><td>${p.start||'Any'} → ${p.end||'Any'}</td><td>${tag(p.stop?'Stopped':'Open',p.stop?'red':'green')}</td><td>${btn('Edit',`plan(${i})`)} ${btn('Override nights',`special(${i})`)}</td></tr>`))+
   '<p class="pmHint">Changes apply to new quotes. Existing bookings retain their quoted prices.</p>'+
   db.plans.map(p=>Object.entries(p.special||{}).sort().map(([d,item])=>'<p>'+esc(d+' · '+p.name+' · '+money(item.price)+' · '+item.reason)+'</p>').join('')).join('')+
   '<h3>Recent rate changes</h3><div id="hdChanges"></div>'
 }
 function plan(i=db.plans.length){
  const p=db.plans[i]||{base:0,weekend:0,min:1}
  dialog('Rate plan',field('Plan name','pmName',p.name,'required')+field('Minimum nights','pmMin',p.min,'type="number" required min="1" max="365"')+
   amount('Sun–Thu','pmBase',p.base)+amount('Fri–Sat','pmWeekend',p.weekend)+dateInput('First arrival','pmStart',p.start,false)+dateInput('Last departure','pmEnd',p.end,false)+
   select('Sales','pmStop',['Open','Stopped'],p.stop?'Stopped':'Open'),'Save rate plan',()=>{
    const name=val('pmName'),start=val('pmStart'),end=val('pmEnd'),min=Number(val('pmMin'))
    if(!name||name==='Original quote'||db.plans.some((v,k)=>k!==i&&v.name.toLowerCase()===name.toLowerCase()))return error('Choose a unique plan name.')
    if(start&&end&&nights(start,end)<min)return error('Window too short for this minimum stay.')
    saveChange(x=>x.plans[i]={...p,name,start,end,min,base:cents(val('pmBase')),weekend:cents(val('pmWeekend')),stop:val('pmStop')==='Stopped'},'Rate plan saved')
   })
 }
 function cleaning(){
  if(!localStore)return Hotel.house()
  return table(['Room','Readiness now','Assigned to','Schedule · '+fmt(day),''],db.inventory.map((room,i)=>{
   const h=house(room),events=rows.filter(r=>active(r)&&r.room===room&&r.start<=day&&r.end>=day).map(r=>r.end===day?'Departure':r.start===day?'Arrival':'Stayover')
   if(db.work.some(w=>w.room===room&&blocked(w)&&overlap(w,day,add(day,1))))events.push('Out of order')
   return `<tr><td><b>${esc(room)}</b></td><td>${tag(h.state,ready(room)?'green':h.state==='Dirty'?'red':'gray')}</td><td>${esc(h.owner||'—')}</td><td>${events.join(' · ')||'—'}</td><td>${btn('Update',`room(${i})`)}</td></tr>`
  }))
 }
 function room(i,d=today()){
  if(tab===12)snapshot=revision
  if(!may('clean'))return notify('Housekeeping permission required.')
  const name=db.inventory[i],h=house(name,d)
  dialog('Room '+label(name)+' · '+fmt(d),select('Readiness','pmState',states,h.state)+field('Assigned to','pmOwner',h.owner),'Update room',()=>{
   saveChange(x=>HotelRules.mark(x,name,d,{state:val('pmState'),owner:val('pmOwner')}),'Room updated')
  })
 }
 function maintenance(){
  return `<div class="pmBar"><b>Work orders</b>${btn('+ Work order','work()')}</div>`+
   (db.work.length?table(['Room','Issue','Assigned to','Start → return','Status',''],db.work.map((w,i)=>`<tr><td>${esc(label(w.room))}</td><td>${esc(w.task)}</td><td>${esc(w.owner)}</td><td>${w.start} → ${w.end}</td><td>${tag(w.done?'Resolved':w.block?'Out of order':'Open',w.done?'green':'gray')}</td><td>${btn('Edit',`work(${i})`)}</td></tr>`)):empty('No work orders. Block a room here to remove nights from sale.'))
 }
 function work(i=db.work.length){
  const w=db.work[i]||{start:day,end:add(day,1)}
  dialog('Work order',field('Issue','pmTask',w.task,'required')+field('Assigned to','pmOwner',w.owner)+select('Room','pmRoom',db.inventory,w.room)+
   select('Status','pmState',['Open','Out of order','Resolved'],w.done?'Resolved':w.block?'Out of order':'Open')+
   dateInput('Start','pmStart',w.start)+dateInput('Return to inventory','pmEnd',w.end),'Save work order',()=>{
    const item={task:val('pmTask'),owner:val('pmOwner'),room:val('pmRoom'),start:val('pmStart'),end:val('pmEnd'),done:val('pmState')==='Resolved',block:val('pmState')==='Out of order'}
    if(!item.task||item.end<=item.start)return error('Enter an issue and a later return date.')
    if(item.block&&[...rows.filter(active),...db.work.filter(blocked)].some(r=>r!==w&&r.room===item.room&&overlap(r,item.start,item.end)))return error('Move overlapping reservations or blocks before taking this room out of order.')
    saveChange(x=>x.work[i]=item,'Work order saved')
   })
 }
 function setup(){
  const draft=new Map(db.inventory.map(n=>[n,type(n)]))
  const list=()=>val('pmInventory').split(/[,\r\n\t]+/).map(s=>s.trim()).filter(Boolean)
  function preview(){
   const rooms=list(),seen=new Set(),duplicates=[]
   for(const room of rooms){
    const k=room.toLowerCase()
    if(seen.has(k))duplicates.push(room)
    seen.add(k)
   }
   $('pmTotal').textContent=roomCount(seen.size)
   $('sgTypes').innerHTML=rooms.slice(0,300).map(n=>`<label><b>${esc(n)}</b><input list="sgSuggestions" maxlength="60" data-number="${esc(n)}" value="${esc(draft.get(n)??type(n))}" placeholder="Room type"></label>`).join('')
   const inUse=[...new Set([...rows.filter(active),...db.work.filter(w=>!w.done)].map(r=>r.room).filter(n=>db.inventory.includes(n)&&!rooms.includes(n)))]
   const msg=!rooms.length?'Enter at least one room.':rooms.length>300?'Enter at most 300 rooms.':
    rooms.some(s=>s.length>30)?'Use up to 30 characters per room.':
    duplicates.length?'Repeated room names or numbers: '+duplicates.join(', '):
    inUse.length?'Move active stays or resolve open work orders before removing '+inUse.join(', ')+'.':''
   error(msg)
   $('editor').querySelector('button.primary').disabled=!!msg
   return !msg
  }
  dialog('Room setup',`<div class="pmSetup">
   <div class="pmBar"><label for="pmInventory">Room numbers or names</label><b id="pmTotal" aria-live="polite"></b></div>
   <textarea rows="4" id="pmInventory" spellcheck="false">${esc(db.inventory.join(', '))}</textarea>
   <p class="pmHint">Separate rooms with commas or paste a column from a spreadsheet. Skip any numbers the hotel doesn’t use.</p>
   <details><summary>Room types</summary><datalist id="sgSuggestions">${allTypes().map(t=>`<option value="${esc(t)}"></option>`).join('')}</datalist><div id="sgTypes"></div></details>
   ${HotelUser.site==='001'?'<button type="button" id="sgReset">Use Saint George layout</button>':''}
   <details><summary>Generate consecutive room numbers</summary>
    <div class="pmSequence">${field('First room','pmFirst',/^\d+$/.test(db.inventory[0])?db.inventory[0]:'101','inputmode="numeric"')}${field('How many rooms','pmSize',db.inventory.length,'inputmode="numeric"')}</div>
    <button type="button" id="pmReplace">Replace list</button> <button type="button" id="pmAppend">Add to list</button>
   </details>
  </div>`,'Save rooms',()=>{
   if(!preview())return
   const inventory=list()
   const roomTypes={}
   for(const n of inventory){
    const value=(draft.get(n)??type(n)).trim()
    if(value&&value!==HotelRules.roomType({},HotelUser.site,n))roomTypes['room:'+n]=value
   }
   saveChange(x=>{
    x.inventory=inventory;x.labelsConfirmed=true;x.roomTypes=roomTypes
    for(const r of db.inventory)if(!inventory.includes(r)){
     delete x.house['room:'+r]
     for(const row of Object.values(x.daily||{}))delete row['room:'+r]
    }
   },'Rooms saved')
  })
  function generate(append){
   const a=val('pmFirst'),n=val('pmSize')
   if(!/^\d{1,8}$/.test(a)||!/^\d{1,3}$/.test(n)||Number(n)<1||Number(n)>300)return error('Enter a numeric first room and a count of 1–300.')
   const sequence=Array.from({length:Number(n)},(_,i)=>String(Number(a)+i).padStart(a.length,'0'))
   $('pmInventory').value=[...(append?list():[]),...sequence].join(', ')
   preview()
  }
  $('pmReplace').onclick=()=>generate(false)
  $('pmAppend').onclick=()=>generate(true)
  $('pmInventory').oninput=preview
  $('sgTypes').oninput=e=>draft.set(e.target.dataset.number,e.target.value)
  if($('sgReset'))$('sgReset').onclick=()=>{
   $('pmInventory').value=defaultRooms.join(', ')
   for(const n of defaultRooms)draft.set(n,HotelRules.roomType({},HotelUser.site,n))
   preview()
  }
  preview()
 }
 return {type,label,narrow,toggleMap:()=>{mapMode=!mapMode;draw()},blockInfo:()=>notify('Room blocked for maintenance.'),group,cancelGroup,special,range,exportJournal,load,refresh:v=>{if(rev!==undefined&&v>rev&&!busy&&!Hotel.selected()&&!$('modal').open&&drag===undefined)void load(true)},
  month:()=>rows.filter(active).map(r=>({from:r.start,to:r.end})),page,date,switchTo,book,detail,folio,post,plan,room,work,setup,transition,
  today:()=>date(today()),shift:n=>date(add(day,n)),print:()=>window.print(),
  drag:i=>drag=i,drop:(room,d)=>{if(drag!==undefined)book(drag,room,d);drag=undefined},
  search:v=>{query=v;$('pmResults').innerHTML=results()},filter:v=>{filter=v;$('pmResults').innerHTML=results()}}
})()
