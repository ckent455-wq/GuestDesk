'use strict'
// Called inside the same SQLite transaction as the Gmail cursor and alert queue.
function applyReservation(db,directory,event){
 const {row:r,modified,kind}=event
 const cancel=kind==='cancelled'
 const id=String(event.id||r?.id||'').trim()
 if(!cancel&&(!r?.start||(!id&&!r.guest)))return {review:true}
 if(cancel&&!id)return {review:true}
 const store=db.prepare("SELECT unseal('calendar_store.payload',payload) AS payload FROM calendar_store WHERE id=1").get()
 const calendar=JSON.parse(store.payload)||{rows:[]}
 const rows=calendar.rows
 const norm=v=>String(v||'').trim().toLowerCase()
 let matches=id?rows.filter(x=>norm(x.id)===norm(id)):[]
 if(!matches.length&&r?.guest){
  matches=rows.filter(x=>(!id||!x.id)&&norm(x.guest)===norm(r.guest)&&x.start===r.start&&(!x.room||!r.room||x.room===r.room)&&(!x.end||!r.end||x.end===r.end))
 }
 if(matches.length>1&&r?.room){
  matches=matches.filter(x=>x.room===r.room)
  if(!matches.length)return {review:true}
 }
 if(matches.length>1||(!id&&modified))return {review:true}
 const old=matches[0]
 if(cancel&&!old)return {}
 // Never remove or reschedule an imported PMS record from an email alone.
 if(old&&!old.gmail)return {review:cancel||modified||old.start!==r.start||!!(r.end&&old.end!==r.end)}
 const removed=[]
 let next
 if(cancel){
  removed.push(old)
  rows.splice(rows.indexOf(old),1)
 }else{
  if(old&&!modified&&(old.start!==r.start||old.end&&r.end&&old.end!==r.end||old.room&&r.room&&old.room!==r.room))return {review:true}
  const start=r.start,end=r.end||(old?.start===start?old.end:'')
  const value=key=>r[key]||old?.[key]||''
  const task=r.packageSpecified?r.task:value('task')
  const keepBooking=!!old?.booked&&(r.estimated||!r.booked)
  const booked=keepBooking?old.booked:r.booked
  next={
   gmail:true,id:value('id'),room:value('room'),guest:value('guest'),start,end,booked,
   estimated:!!(keepBooking?old.estimated:r.estimated),
   service:start,state:'Arrival',status:end?'From booking email':'Verify checkout',
   unitType:value('unitType'),partySize:value('partySize'),rate:value('rate'),
   task,pkg:task,notes:value('notes'),daily:'',request:value('request'),occasion:value('occasion'),
   hint:[],checked:[],unmapped:!task&&!value('rate'),number:0
  }
  if(old){
   const same=['guest','room','start','end','task','notes','request','occasion','rate','unitType','partySize'].every(k=>old[k]===next[k])
   if(same)next.checked=old.checked
   if(old.preparedPackage&&old.task===next.task&&old.room===next.room&&old.start===next.start)next.preparedPackage=old.preparedPackage
   if(old.shortHandled&&old.start===next.start&&old.booked===next.booked)next.shortHandled=old.shortHandled
   if(JSON.stringify(old)===JSON.stringify(next))return {row:old}
   if(old.room!==next.room||old.id!==next.id)removed.push(old)
   rows[rows.indexOf(old)]=next
  }else rows.push(next)
 }
 const payload=JSON.stringify({rows,day:next?.start||rows[0]?.service||old.start,saved:Date.now()})
 if(rows.length>10000||payload.length>24000000)return {review:true}
 db.prepare("UPDATE calendar_store SET revision=revision+1,payload=seal('calendar_store.payload',?) WHERE id=1").run(payload)
 directory.sync(rows,removed)
 return {row:next,changed:true}
}
module.exports={applyReservation}
