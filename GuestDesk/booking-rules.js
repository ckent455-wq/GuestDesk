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
if(typeof module!=='undefined')module.exports={bookingNotices}
