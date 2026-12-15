'use strict'
// The pilot server owns the saved calendar. File previews use an isolated browser store.
let revision=0,savingCalendar=false,storageReady=false
const localStore=location.protocol==='file:'
const storageLabel=localStore?'this browser':'this computer'
const changedElsewhere='The calendar changed in another window. Refresh before saving again.'
async function calendarStore(value){
 const write=value!==undefined
 if(!localStore){
  const response=await fetch('/api/calendar',{method:write?'POST':'GET',headers:{'Content-Type':'application/json'},body:write?JSON.stringify({revision,value}):undefined,cache:'no-store',signal:AbortSignal.timeout(15000)})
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
 render();syncGuest()
}
function covers(r,day){return r.start&&r.end?r.start<=day&&day<=r.end:r.service===day}
function setPrepDate(day){
 prep.day=day
 prep.rows=prep.calendar.filter(r=>covers(r,day)).map(r=>{
  const state=!r.start||!r.end?r.state:r.end===day?'Departure':r.start===day?'Arrival':'Stayover'
  return {...r,state,done:r.checked.includes(day),review:!!(r.notes||r.unmapped||r.pkg||state!=='Arrival')}
 }).sort((a,b)=>a.room.localeCompare(b.room,'en',{numeric:true}))
}
function savedSummary(){
 const dates=prep.calendar.flatMap(r=>r.start&&r.end?[r.start,r.end]:[r.service]).sort()
 return `<div class="item savedInfo"><span class="pill green">Saved on ${storageLabel}</span> <b>${prep.calendar.length} reservations</b> · ${fmt(dates[0])} – ${fmt(dates.at(-1))}<br><small>Last import ${esc(new Date(prep.saved).toLocaleString())} · No live synchronization</small></div>`
}
function importOptions(){
 return '<label>Update calendar<select id="importMode"><option value="merge">Add or update stays · keep other dates</option><option value="replace">Replace all saved stays with this report</option></select><small>Updates match by reservation ID and room, or by guest, room and dates without an ID. Unlisted stays are kept. Cancellations need a matching ID and room. Use Replace for a complete new report.</small></label>'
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
 const before=group(previous),after=group(incoming)
 const result=replace?[]:previous.filter(r=>!after.has(stayKey(r)))
 const setup=r=>JSON.stringify([r.guest,r.start,r.end,r.room,r.unitType,r.partySize,r.rate,r.task,r.notes])
 for(const [key,rows] of after){
  for(const r of rows){
   const same=before.get(key)?.find(old=>setup(old)===setup(r))
   result.push({...r,checked:same?[...same.checked]:[]})
  }
 }
 return result
}
async function commitCalendar(value){
 if(!storageReady||savingCalendar)return false
 savingCalendar=true
 document.body.inert=true
 try{
  if(value&&(value.rows.length>10000||JSON.stringify(value).length>24000000))throw Error('Calendar too large. Use a smaller report or replace the existing calendar.')
  const next=await calendarStore(value)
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
 if(!rows.length)return eraseCalendar()
 const saved=Date.now(),selected=$('serviceDay').value
 const day=!calendarImport.length||calendarImport.some(r=>covers(r,selected))?selected:calendarImport.map(r=>r.start&&r.end?r.start:r.service).sort()[0]
 if(!await commitCalendar({rows,saved,day}))return
 prep={calendar:rows,saved}
 setPrepDate(day);calendarReset(day);releaseFile();render();window.scrollTo(0,0)
 notify('Calendar saved · '+rows.length+' reservations')
}
async function markPrep(i,control){
 const row=prep.rows[i],checked=row.checked.filter(d=>d!==prep.day)
 if(control.checked)checked.push(prep.day)
 const rows=prep.calendar.map(r=>r.checked===row.checked?{...r,checked}:r)
 if(await commitCalendar({rows,saved:prep.saved,day:prep.day})){
  prep.calendar=rows;setPrepDate(prep.day)
 }
 drawPrep()
}
function clearPrep(){
 box('Clear saved calendar?',`<p>Remove all ${prep.calendar.length} imported reservations, packages, notes and daily checks from the active calendar on ${storageLabel}? Demo stays and backups are unaffected.</p><button class="danger" onclick="eraseCalendar()">Clear list</button> <button onclick="closeBox()">Cancel</button>`)
}
async function eraseCalendar(){
 if(!await commitCalendar(null))return
 prep=null;calendarReset();closeBox();releaseFile();render()
}
