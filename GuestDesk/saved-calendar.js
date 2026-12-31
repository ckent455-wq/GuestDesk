'use strict'
// The pilot server owns the saved calendar. File previews use an isolated browser store.
let revision=0,savingCalendar=false,storageReady=false
const localStore=location.protocol==='file:'
const storageLabel=localStore?'this browser':'this computer'
const changedElsewhere='The calendar changed in another window. Refresh before saving again.'
async function calendarStore(value,options){
 const write=value!==undefined
 if(!localStore){
  const response=await fetch('/api/calendar',{method:write?'POST':'GET',headers:{'Content-Type':'application/json'},body:write?JSON.stringify({revision,value,...options}):undefined,cache:'no-store',signal:AbortSignal.timeout(15000)})
  if(response.status===422)throw Error(paymentWarning)
  if(!response.ok)throw Error(response.status===409?changedElsewhere:'Calendar database unavailable. Check the server or try a smaller file.')
  return response.json()
 }
 return new Promise((resolve,reject)=>{
  const req=indexedDB.open('GuestDesk-imports',1)
  req.onupgradeneeded=()=>req.result.createObjectStore('reports')
  req.onerror=()=>reject(req.error)
  req.onsuccess=()=>{
   const db=req.result,tx=db.transaction('reports',write?'readwrite':'readonly')
   const table=tx.objectStore('reports'),read=table.get('calendar')
   let record,conflict=false
   read.onsuccess=()=>{
    record=read.result||{revision:0,value:null}
    if(!write)return
    if(record.revision!==revision){conflict=true;tx.abort();return}
    record={revision:revision+1,value}
    table.put(record,'calendar')
   }
   tx.oncomplete=()=>{db.close();resolve(record)}
   tx.onabort=()=>{db.close();reject(Error(conflict?changedElsewhere:'Cannot save in this browser. Check disk space and storage permissions.'))}
  }
 })
}
async function startDesk(){
 const propertyReady=PMS.load()
 try{
  const record=await calendarStore()
  revision=record.revision
  if(record.value){
   prep={calendar:record.value.rows,saved:record.value.saved}
   setPrepDate(prep.calendar.some(r=>covers(r,today()))?today():record.value.day)
   calendarReset(prep.day)
  }
  storageReady=true
 }catch(e){
  prep=null
  const warning=document.createElement('div')
  warning.className='notice';warning.textContent='Saved calendar could not load. Imports are disabled. Restart GuestDesk and refresh. Only demo stays are shown.'
  document.querySelector('main').prepend(warning)
 }
 await propertyReady
 data.stays??=sampleStays()
 render();syncGuest()
}
function covers(r,day){return r.start&&r.end?r.start<=day&&day<=r.end:r.service===day}
function setPrepDate(day){
 prep.day=day
 prep.rows=prep.calendar.filter(r=>covers(r,day)).map(r=>{
  const state=!r.start||!r.end?r.state:r.end===day?'Departure':r.start===day?'Arrival':'Stayover'
  return {...r,state,done:r.checked.includes(day),review:!!(r.daily||r.request||r.occasion||r.notes||r.unmapped||r.pkg||state!=='Arrival')}
 }).sort((a,b)=>a.room.localeCompare(b.room,'en',{numeric:true}))
}
function savedSummary(){
 const dates=prep.calendar.flatMap(r=>r.start&&r.end?[r.start,r.end]:[r.service]).sort()
 return `<div class="item savedInfo"><span class="pill green">Saved on ${storageLabel}</span> <b>${prep.calendar.length} reservations</b>${dates.length?' · '+fmt(dates[0])+' – '+fmt(dates.at(-1)):''}<br><small>Last updated ${esc(new Date(prep.saved).toLocaleString())} · ${prep.calendar.filter(r=>r.gmail).length} from Gmail</small></div>`
}
function importOptions(){
 return '<label>Update calendar<select id="importMode"><option value="merge">Add or update stays · keep other dates</option><option value="replace">Replace all saved stays with this report</option></select><small>Updates match by reservation ID and room, or by guest, room and dates without an ID. A unique ID can link a Gmail stay to a newly assigned room. Unlisted stays are kept. Cancellations need a matching ID and room. Use Replace for a complete new report.</small></label>'
}
function stayKey(r){
 const date=r.start&&r.end?[r.start,r.end]:[r.service]
 return JSON.stringify([r.room.trim().toLowerCase(),...(r.id?['id',r.id,...(date.length===1?date:[])]:['stay',r.guest.trim().toLowerCase(),...date])])
}
function mergeCalendar(previous,incoming,replace){
 const group=rows=>{
  const map=new Map()
  for(const r of rows){
   const k=stayKey(r)
   if(!map.has(k))map.set(k,[])
   map.get(k).push(r)
  }
  return map
 }
 // Match a single email reservation to its report row even if the room was assigned later.
 const emails=new Map(),counts=new Map()
 const ref=r=>r.id?.trim().toLowerCase()
 for(const r of previous)if(r.gmail&&ref(r))emails.set(ref(r),emails.has(ref(r))?null:r)
 for(const r of incoming)counts.set(ref(r),(counts.get(ref(r))||0)+1)
 const replaced=new Set()
 incoming=incoming.map(r=>{
  const old=emails.get(ref(r))
  if(!old||counts.get(ref(r))!==1||old.room&&r.room&&old.room!==r.room)return r
  replaced.add(old)
  const merged={...r}
  for(const key of ['guest','room','unitType','partySize','rate','notes','request','occasion','start','end','booked'])merged[key]||=old[key]
  if(!r.rate&&!r.pkg&&!r.task)merged.task=old.task
  if(!r.booked&&old.estimated)merged.estimated=true
  return merged
 })
 const before=group(previous),after=group(incoming)
 const result=replace?[]:previous.filter(r=>!replaced.has(r)&&!after.has(stayKey(r)))
 const setup=r=>JSON.stringify([r.guest,r.start,r.end,r.room,r.unitType,r.partySize,r.rate,r.task,r.notes,r.daily,r.request,r.occasion])
 for(const [key,rows] of after){
  for(const r of rows){
   const prior=before.get(key)||[]
   const same=prior.find(old=>setup(old)===setup(r))
   const original=same||(prior.length===1&&prior[0].guest===r.guest?prior[0]:null)
   const next={...r,booked:r.booked||original?.booked||'',checked:same?[...same.checked]:[]}
   if(original?.preparedPackage===packageKey(next,next.task))next.preparedPackage=original.preparedPackage
   if(original?.shortHandled===shortKey(next))next.shortHandled=original.shortHandled
   result.push(next)
  }
 }
 return result
}
async function commitCalendar(value,options){
 if(!storageReady||savingCalendar)return false
 savingCalendar=true
 document.body.inert=true
 try{
  if(value&&paymentRisk(value.rows))throw Error(paymentWarning)
  if(value&&(value.rows.length>10000||JSON.stringify(value).length>24000000))throw Error('Calendar too large. Use a smaller report or replace the existing calendar.')
  const next=await calendarStore(value,options)
  revision=next.revision
  return true
 }catch(error){
  window.alert('Calendar could not be saved. '+error.message)
  return false
 }finally{savingCalendar=false;document.body.inert=false}
}
async function useReport(){
 if(!(calendarImport.length||inactiveRows.length)||!storageReady)return
 const replace=$('importMode')?.value==='replace'
 if(replace&&!confirm('Replace the entire saved calendar? Any reservations missing from this report will be removed.'))return
 const old=prep?.calendar||[]
 const removed=new Set(inactiveRows.map(r=>JSON.stringify([r.id,r.room])))
 const remaining=old.filter(r=>!removed.has(JSON.stringify([r.id,r.room])))
 if(!replace&&old.length!==remaining.length&&!confirm('Remove '+(old.length-remaining.length)+' saved stays marked canceled or inactive with matching reservation IDs and rooms?'))return
 const rows=mergeCalendar(remaining,calendarImport,replace)
 if(!rows.length)return eraseCalendar({removed:inactiveRows})
 const saved=Date.now(),selected=$('serviceDay').value
 const day=!calendarImport.length||calendarImport.some(r=>covers(r,selected))?selected:calendarImport.map(r=>r.start&&r.end?r.start:r.service).sort()[0]
 if(!await commitCalendar({rows,saved,day},{removed:inactiveRows}))return
 prep={calendar:rows,saved}
 setPrepDate(day);calendarReset(day);releaseFile();render();window.scrollTo(0,0)
 notify('Calendar saved · '+rows.length+' reservations')
}
async function markPrep(i,control){
 const row=prep.rows[i],checked=row.checked.filter(d=>d!==prep.day)
 if(control.checked)checked.push(prep.day)
 const change={checked}
 if(row.task&&prep.day===(row.start&&row.end?row.start:row.service))change.preparedPackage=control.checked?packageKey(row,row.task):''
 const rows=prep.calendar.map(r=>r.checked===row.checked?{...r,...change}:r)
 if(await commitCalendar({rows,saved:prep.saved,day:prep.day},{checkOnly:true})){
  prep.calendar=rows;setPrepDate(prep.day);updateAlerts()
 }
 drawPrep()
}
function clearPrep(){
 box('Clear saved calendar?',`<p>Remove all ${prep.calendar.length} imported reservations, packages, notes and daily checks from the active calendar on ${storageLabel}? Guest profiles, past visits, demo stays and backups are kept.</p><button class="danger" onclick="eraseCalendar()">Clear list</button> <button onclick="closeBox()">Cancel</button>`)
}
async function eraseCalendar(options){
 if(!await commitCalendar(null,options))return
 prep=null;calendarReset();closeBox();releaseFile();render()
}

let loadingUpdates=false
async function receiveCalendar(version){
 const editing=()=>Hotel.selected()||savingCalendar||$('modal').open||workbook||frontOnly||!!$('fileStatus')?.textContent&&!!$('mapping')?.childElementCount
 if(!storageReady||loadingUpdates||!(version>revision)||editing())return
 loadingUpdates=true
 try{
  const record=await calendarStore()
  if(!record||record.revision<=revision||editing())return
  const day=prep?.day||$('hkDay')?.value||cal.from
  revision=record.revision
  prep=record.value?{calendar:record.value.rows,saved:record.value.saved}:null
  if(prep)setPrepDate(day)
  if([0,7,12,13,15].includes(tab)){
   const focused=document.activeElement
   const keep=focused?.id,position=focused?.selectionStart
   const filters=['prepQuery','prepRate','prepFilter'].map(id=>[id,$(id)?.value])
   render()
   if(tab===12&&prep){
    for(const [id,val] of filters)if(val!=null)$(id).value=val
    if($('prepRate').selectedIndex<0)$('prepRate').selectedIndex=0
    drawPrep()
   }
   if(keep&&$(keep)){
    $(keep).focus({preventScroll:true})
    if(position!=null)$(keep).setSelectionRange(position,position)
   }
  }else{monthDraw();updateAlerts()}
  notify('Saved calendar updated')
 }catch{notify('Calendar refresh failed. Check the staff connection.')}
 finally{loadingUpdates=false}
}
