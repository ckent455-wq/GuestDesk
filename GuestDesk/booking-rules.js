'use strict'
// Compare calendar dates, including the check-in day, independently of upload time.
function bookingNotices(records,day){
 const items=[]
 let unknown=0
 for(const r of records){
  if(/cancel|no[ -]?show|void|checked[ -]?out/i.test(r.status))continue
  const arrival=r.start||r.from
  if(!arrival||(r.end?r.end<=day&&arrival<day:arrival<day))continue
  const lead=r.start&&r.booked?(Date.parse(r.start)-Date.parse(r.booked))/86400000:NaN
  const short=arrival>=day&&lead>=0&&lead<=2
  if(arrival>=day&&(!Number.isFinite(lead)||lead<0))unknown++
  const pack=r.pack&&!/^(none|n\/a|no package|0|-)$/i.test(r.pack.trim())?r.pack:''
  if(short||pack)items.push({r,arrival,lead,short,pack})
 }
 items.sort((a,b)=>a.arrival.localeCompare(b.arrival)||String(a.r.room).localeCompare(String(b.r.room),'en',{numeric:true}))
 return {items,unknown}
}
// Alert actions are independent of the booking events that trigger email.
function packageKey(r,pack){
 return JSON.stringify([r.start||r.service,r.room,pack])
}
function packageReady(r,pack){
 return !!pack&&r.preparedPackage===packageKey(r,pack)
}
function shortKey(r){
 return JSON.stringify([r.start,r.booked])
}
function deskNotices(records,day){
 const {items,unknown}=bookingNotices(records,day)
 const open=[],completed=[]
 for(const item of items){
  const {r,short,pack}=item
  const prepared=packageReady(r,pack)
  const handled=short&&r.shortHandled===shortKey(r)
  if(prepared||handled)completed.push({...item,prepared,handled})
  if(short&&!handled||pack&&!prepared)open.push({...item,short:short&&!handled,pack:prepared?'':pack,prepared,handled})
 }
 return {items:open,completed,unknown}
}
if(typeof module!=='undefined')module.exports={bookingNotices,packageReady}
