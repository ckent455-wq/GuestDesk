'use strict'
function propertyPage(){return PMS.page()}
const PMS=(()=>{
 const tabs=['Room calendar','Reservations','Folios','Rates','Housekeeping','Maintenance']
 const states=['Unchecked','Dirty','Cleaning','Clean','Inspected']
 const uid=()=>crypto.randomUUID(), key='guestdesk-property-1'
 const initial=()=>({inventory:[...defaultRooms],stays:[],house:{},work:[],plans:[
  {id:uid(),name:'Standard',base:12500,weekend:14500,min:1,start:'',end:'',stop:false}
 ]})
 let db,rev,day=today(),section=0,busy=false,rows=[],query='',filter='',snapshot,drag
 const money=n=>(n/100).toLocaleString('en-US',{style:'currency',currency:'USD'})
 const cents=s=>Math.round(Number(s)*100)
 const nights=(a,b)=>(Date.parse(b)-Date.parse(a))/86400000
 const span=(a,b)=>Array.from({length:nights(a,b)},(_,i)=>add(a,i))
 const overlap=(r,a,b)=>r.start<b&&r.end>a
 const active=r=>['Reserved','In house'].includes(r.status)
 const blocked=r=>!r.done&&r.block
 const house=r=>db.house['room:'+r]||{state:states[0],owner:''}
 const ready=r=>states.slice(3).includes(house(r).state)
 const sum=a=>a.reduce((n,m)=>n+m,0)
 const total=r=>sum(r.prices)+sum(r.items.map(i=>i.amount))
 const val=id=>$(id).value.trim()
 const btn=(name,call,cls='')=>`<button type="button" class="${cls}" onclick="PMS.${call}">${name}</button>`
 const field=(label,id,value='',attrs='')=>`<label>${label}<input id="${id}" value="${esc(value)}" maxlength="100" ${attrs}></label>`
 const select=(label,id,opts,value,attrs='')=>`<label>${label}<select id="${id}" ${attrs}>${opts.map(o=>`<option ${o===value?'selected':''}>${esc(o)}</option>`).join('')}</select></label>`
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
  if(!response.ok)throw Error(response.status===409?stale:response.status===422?paymentWarning:'Front desk unavailable. Check your staff login and reload.')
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
   db=next;rev=result.revision;syncRooms()
   closeBox();draw();notify(message)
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
   db=record.value||initial();rev=record.revision;syncRooms()
   if($('pm'))draw()
   else if(background&&JSON.stringify(old)!==JSON.stringify(rooms))render()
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
  if(!prep)return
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
  return !db.labelsConfirmed&&db.inventory.length===defaultRooms.length&&db.inventory.every((n,i)=>n===defaultRooms[i])
 }
 function date(d){if(!d||d<'1900-01-01'||d>'9999-12-01')return;day=d;draw()}
 function switchTo(i,f=''){section=i;query='';filter=f;draw()}
 function draw(){
  if(!$('pm')||!db)return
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
  $('pm').innerHTML=`<div class="pmBar"><div>${btn('‹','shift(-7)')}${btn('Today','today()')}${btn('›','shift(7)')} <input aria-label="Front desk date" type="date" value="${day}" onchange="PMS.date(this.value)"></div>
   ${temporaryLabels()?'<small>Temporary room numbers · 101–126</small>':''}
   ${btn('Room setup','setup()')}${btn('+ Reservation','book()','primary')}</div>
   <div class="pmStats">${metrics.map(([t,n,i,f])=>btn(`${t}<strong>${n}</strong>`,`switchTo(${i},'${f}')`)).join('')}</div>
   <div class="pmTabs">${tabs.map((t,i)=>btn(t,`switchTo(${i})`,i===section?'chosen':'')).join('')}</div>
   ${alerts?btn(`${alerts} stay(s) need review · Check conflicts, missing rooms or report changes →`,"switchTo(1,'Review')",'pmAlert'):''}
   <div class="pmPanel">${[chart,list,list,rates,cleaning,maintenance][section]()}</div>
   <p class="pmHint">Local front desk · USD · ${prep?'Includes saved report stays. Partial dates hold the reported night only.':'No saved report. Demo stays are excluded.'} Local changes stay separate from report tools and booking channels. Verify sample rates and rooms before booking.</p>`
 }
 function review(r){return r.missing||active(r)&&(r.partial||!db.inventory.includes(r.room)||conflict(r.room,r.start,r.end,r))}
 function chart(){
  const days=span(day,add(day,14))
  const header=days.map(d=>`<div>${new Date(d+'T12:00').toLocaleString('en-US',{weekday:'short'})}<b>${d.slice(-2)}</b></div>`).join('')
  return `<div class="pmBar"><strong>${fmt(day)} – ${fmt(days.at(-1))}</strong><div>${tag('Reserved')} ${tag('In house','green')} ${tag('Report','gold')} ${tag('Out of order','gray')}</div></div>
   <div class="pmScroll"><div class="pmStrip pmHead"><div>Room</div>${header}</div>${db.inventory.map((room,i)=>{
    const holds=byRoom.get(room)||[]
    let line=btn(esc(room)+`<small>${house(room).state}</small>`,`room(${i})`)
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
  return `<div class="pmBar"><input type="search" placeholder="Guest or room" aria-label="Search reservations" value="${esc(query)}" oninput="PMS.search(this.value)">${select('Show','pmFilter',opts,filter,'onchange="PMS.filter(this.value)"')}</div><div id="pmResults">${results()}</div>`
 }
 function results(){
  let found=rows.filter(r=>{
   if(!(r.guest+' '+r.room+' '+(r.reference||'')).toLowerCase().includes(query.toLowerCase()))return false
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
  return !found.length?empty('No matching stays.'):table(['Guest','Room','Arrival → departure','Status','Balance',''],found.map(r=>`<tr><td><b>${esc(r.guest)}</b><br>${r.source?tag(r.imported?'Report':'Local copy','gold'):''} ${review(r)?tag('Review','red'):''}</td><td>${esc(r.room||'—')}</td><td>${esc(r.start||'?')} → ${esc(r.end||'?')}${r.partial?' (partial)':''}</td><td>${esc(r.status)}</td><td>${r.imported?'Unpriced':money(total(r))}</td><td>${btn(section===2&&!r.imported?'Folio':'Open',`${section===2&&!r.imported?'folio':'detail'}(${indexes.get(r)})`)}</td></tr>`))
 }
 function detail(i){
  const r=rows[i],status=house(r.room).state
  const controls=[]
  if(active(r)){
   if(r.status==='Reserved')controls.push(btn(r.imported?'Set local rate & manage':'Edit stay',`book(${i})`,'primary'))
   if(!r.imported){
    controls.push(btn(r.status==='Reserved'?'Check in':'Check out',`transition(${i},${r.status==='Reserved'?0:1})`))
    if(r.status==='Reserved')controls.push(btn('Cancel reservation',`transition(${i},2)`))
   }
  }
  if(!r.imported)controls.push(btn('View folio',`folio(${i})`))
  const roomIdx=db.inventory.indexOf(r.room)
  if(roomIdx>=0)controls.push(btn('Room status',`room(${roomIdx})`))
  box(r.guest,`<div class="pmDetail">${tag(r.status)} ${r.source?tag(r.reference||'Report','gold'):''}
   <h3>Room ${esc(r.room||'unassigned')} · ${status}</h3>${esc(r.start||'?')} → ${esc(r.end||'?')} · Party of ${esc(r.party)}
   <p>${esc(r.note)}</p>${r.imported?'<p>Confirm the dates and price to manage a local copy. Report edits and channel messages remain separate.</p>':`<p>${esc(r.plan)} · Balance <b>${money(total(r))}</b></p>`}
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
   select('Rate plan','pmPlan',plans,plans[0])+select('Available room','pmRoom',[],room,'required')+
   `<div id="pmQuote"></div>`+field('Stay notes','pmNote',r?.note),r?'Save reservation':'Reserve room',()=>{
    const q=quote()
    if(!val('pmGuest')||!val('pmRoom')||!q)return error('Confirm the guest, dates, rate and available room.')
    const item={...r,id:r?.id||uid(),guest:val('pmGuest'),party:Number(val('pmParty')),note:val('pmNote'),room:val('pmRoom'),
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
   else q={plan:plan.name,prices:span(a,b).map(d=>[5,6].includes(new Date(d).getUTCDay())?plan.weekend:plan.base)}
   const prev=$('pmRoom').value||room
   const slots=capacity(a,b,r)
   const available=slots?db.inventory.filter(v=>!conflict(v,a,b,r)):[]
   if(!msg&&!slots)msg='No capacity left for these dates. Check reservations and maintenance blocks.'
   if(!msg&&!available.length)msg='No single room is free for the entire stay.'
   $('pmRoom').replaceChildren(...available.map(v=>new Option(v,v,false,v===prev)))
   if(prev&&!available.includes(prev))$('pmRoom').selectedIndex=-1
   $('pmQuote').textContent=msg||`${len} night(s) · ${money(sum(q.prices))} room total · ${roomCount(Math.min(slots,available.length))} available${prev&&!available.includes(prev)?' · Choose another room':''}`
   $('editor').querySelector('button.primary').disabled=!q||!available.length
   return q
  }
  for(const id of ['pmStart','pmEnd','pmPlan'])$(id).onchange=quote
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
  dialog(name,`<p>${esc(r.guest)} · Room ${esc(r.room)} · ${fmt(now)}</p><p>${op===2?'Room charges will be removed. Posted entries remain.':op===1?'The room will be marked dirty. '+(cut?'Unused nights will be released. Minimum charge is one night.':''):''} Balance after this change: ${money(balance)}.</p>`,name,()=>{
   saveChange(x=>{
    const s=x.stays[i]
    s.status=['In house','Checked out','Cancelled'][op]
    s.updated=new Date().toISOString();s.prices=prices
    if(cut)s.end=now
    if(op===1)x.house['room:'+s.room]={...house(s.room),state:'Dirty'}
   },name+' complete')
  })
 }
 function folio(i){
  const r=rows[i],items=r.items
  const lines=r.prices.map((n,j)=>`<tr><td>${add(r.start,j)}</td><td>Room · ${esc(r.plan)}</td><td>${money(n)}</td><td></td></tr>`)
  items.forEach((v,j)=>lines.push(`<tr><td>${esc(v.day)}</td><td>${esc(v.type)} · ${esc(v.memo)}</td><td>${money(v.amount)}</td><td>${v.reverse===undefined&&!items.some(a=>a.reverse===j)?btn('Reverse',`post(${i},${j})`):''}</td></tr>`))
  box('Guest folio',`<div class="pmReceipt"><h3>${esc(r.guest)} · Room ${esc(r.room)}</h3>${esc(r.start)} → ${esc(r.end)} · ${r.status}
   ${table(['Date','Description','USD',''],lines)}<h3>${total(r)<0?'Credit':'Balance'} · ${money(Math.abs(total(r)))}</h3>
   <div class="pmBar">${btn('Post entry',`post(${i})`,'primary')}${btn('Print folio','print()')}${btn('Stay',`detail(${i})`)}</div></div>`)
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

 function rates(){
  return `<div class="pmBar"><b>Nightly rates · USD</b>${btn('+ Rate plan','plan()')}</div>`+
   table(['Plan','Sun–Thu','Fri–Sat','Minimum nights','Stay window','Sales',''],db.plans.map((p,i)=>`<tr><td>${esc(p.name)}</td><td>${money(p.base)}</td><td>${money(p.weekend)}</td><td>${p.min}</td><td>${p.start||'Any'} → ${p.end||'Any'}</td><td>${tag(p.stop?'Stopped':'Open',p.stop?'red':'green')}</td><td>${btn('Edit',`plan(${i})`)}</td></tr>`))+
   '<p class="pmHint">Rate changes apply to new quotes. Existing bookings retain their quoted prices.</p>'
 }
 function plan(i=db.plans.length){
  const p=db.plans[i]||{base:0,weekend:0,min:1}
  dialog('Rate plan',field('Plan name','pmName',p.name,'required')+field('Minimum nights','pmMin',p.min,'type="number" required min="1" max="365"')+
   amount('Sun–Thu','pmBase',p.base)+amount('Fri–Sat','pmWeekend',p.weekend)+dateInput('First arrival','pmStart',p.start,false)+dateInput('Last departure','pmEnd',p.end,false)+
   select('Sales','pmStop',['Open','Stopped'],p.stop?'Stopped':'Open'),'Save rate plan',()=>{
    const name=val('pmName'),start=val('pmStart'),end=val('pmEnd'),min=Number(val('pmMin'))
    if(!name||name==='Original quote'||db.plans.some((v,k)=>k!==i&&v.name.toLowerCase()===name.toLowerCase()))return error('Choose a unique plan name.')
    if(start&&end&&nights(start,end)<min)return error('Window too short for this minimum stay.')
    saveChange(x=>x.plans[i]={name,start,end,min,base:cents(val('pmBase')),weekend:cents(val('pmWeekend')),stop:val('pmStop')==='Stopped'},'Rate plan saved')
   })
 }
 function cleaning(){
  return table(['Room','Readiness now','Assigned to','Schedule · '+fmt(day),''],db.inventory.map((room,i)=>{
   const h=house(room),events=rows.filter(r=>active(r)&&r.room===room&&r.start<=day&&r.end>=day).map(r=>r.end===day?'Departure':r.start===day?'Arrival':'Stayover')
   if(db.work.some(w=>w.room===room&&blocked(w)&&overlap(w,day,add(day,1))))events.push('Out of order')
   return `<tr><td><b>${esc(room)}</b></td><td>${tag(h.state,ready(room)?'green':h.state==='Dirty'?'red':'gray')}</td><td>${esc(h.owner||'—')}</td><td>${events.join(' · ')||'—'}</td><td>${btn('Update',`room(${i})`)}</td></tr>`
  }))
 }
 function room(i){
  const name=db.inventory[i],h=house(name)
  dialog('Room '+name,select('Readiness','pmState',states,h.state)+field('Assigned to','pmOwner',h.owner),'Update room',()=>{
   saveChange(x=>x.house['room:'+name]={state:val('pmState'),owner:val('pmOwner')},'Room updated')
  })
 }
 function maintenance(){
  return `<div class="pmBar"><b>Work orders</b>${btn('+ Work order','work()')}</div>`+
   (db.work.length?table(['Room','Issue','Assigned to','Start → return','Status',''],db.work.map((w,i)=>`<tr><td>${esc(w.room)}</td><td>${esc(w.task)}</td><td>${esc(w.owner)}</td><td>${w.start} → ${w.end}</td><td>${tag(w.done?'Resolved':w.block?'Out of order':'Open',w.done?'green':'gray')}</td><td>${btn('Edit',`work(${i})`)}</td></tr>`)):empty('No work orders. Block a room here to remove nights from sale.'))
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
  const list=()=>val('pmInventory').split(/[,\r\n\t]+/).map(s=>s.trim()).filter(Boolean)
  function preview(){
   const rooms=list(),seen=new Set(),duplicates=[]
   for(const room of rooms){
    const k=room.toLowerCase()
    if(seen.has(k))duplicates.push(room)
    seen.add(k)
   }
   $('pmTotal').textContent=roomCount(seen.size)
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
   <details><summary>Generate consecutive room numbers</summary>
    <div class="pmSequence">${field('First room','pmFirst',/^\d+$/.test(db.inventory[0])?db.inventory[0]:'101','inputmode="numeric"')}${field('How many rooms','pmSize',db.inventory.length,'inputmode="numeric"')}</div>
    <button type="button" id="pmReplace">Replace list</button> <button type="button" id="pmAppend">Add to list</button>
   </details>
  </div>`,'Save rooms',()=>{
   if(!preview())return
   const inventory=list()
   saveChange(x=>{x.inventory=inventory;x.labelsConfirmed=true;for(const r of db.inventory)if(!inventory.includes(r))delete x.house['room:'+r]},'Rooms saved')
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
  preview()
 }
 return {load,refresh:v=>{if(rev!==undefined&&v>rev&&!busy&&!$('modal').open&&drag===undefined)void load(true)},
  month:()=>rows.filter(active).map(r=>({from:r.start,to:r.end})),page,date,switchTo,book,detail,folio,post,plan,room,work,setup,transition,
  today:()=>date(today()),shift:n=>date(add(day,n)),print:()=>window.print(),
  drag:i=>drag=i,drop:(room,d)=>{if(drag!==undefined)book(drag,room,d);drag=undefined},
  search:v=>{query=v;$('pmResults').innerHTML=results()},filter:v=>{filter=v;$('pmResults').innerHTML=results()}}
})()
