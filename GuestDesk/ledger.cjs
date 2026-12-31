'use strict'
const {isDeepStrictEqual:same}=require('node:util')
const R=require('./operations.js')
const {paymentRisk,paymentWarning}=require('./payment-guard.js')
function ledger(db,access){
 const team=access.staff
 const allowed=(p,k)=>p.rights.includes(k)
 const value=(p,site=p.site)=>{
  const r=site===R.primary?db.prepare("SELECT revision,unseal('property_store.payload',payload) AS data FROM property_store WHERE id=1").get():
    db.prepare('SELECT rev revision,unseal(?,payload) AS data FROM hotels WHERE code=?').get('ledger:'+site,site)
  return {revision:r.revision,value:r.data?R.inventoryFor(JSON.parse(r.data),site):R.initial()}
 }
 function calendar(site){
  if(site!==R.primary)return {revision:0,value:null}
  const r=db.prepare("SELECT revision,unseal('calendar_store.payload',payload) AS data FROM calendar_store WHERE id=1").get()
  return {revision:r.revision,value:JSON.parse(r.data)}
 }
 function visible(p,v){
  if(p.role==='Manager')return v
  const book=allowed(p,'book'),finance=allowed(p,'finance')||allowed(p,'folio'),rates=allowed(p,'rates')
  return {...v,plans:book||rates?v.plans:[],stays:book||finance?v.stays.map(r=>finance?r:{...r,items:[]}):[],
   work:allowed(p,'work')?v.work:v.work.filter(w=>w.block&&!w.done).map(({room,start,end})=>({room,start,end,block:true,task:'Out of order'}))}
 }
 function save(site,rev,next){
  const json=JSON.stringify(next)
  const r=site===R.primary?db.prepare("UPDATE property_store SET revision=revision+1,payload=seal('property_store.payload',?) WHERE id=1 AND revision=?").run(json,rev):
   db.prepare('UPDATE hotels SET rev=rev+1,payload=seal(?,?) WHERE code=? AND rev=?').run('ledger:'+site,json,site,rev)
  if(!r.changes)throw Error('stale')
 }
 const amount=n=>Number.isSafeInteger(n)&&n>=0&&n<=99999900
 const text=(s,max=300)=>typeof s==='string'&&s.trim().length>0&&s.length<=max
 const dates=r=>R.validDay(r.start)&&R.validDay(r.end)&&r.start<r.end
 const overlap=(a,b)=>a.start<b.end&&b.start<a.end
 const block=r=>r.block&&!r.done
 const withoutItems=({items,...stay})=>stay
 const healthy=h=>R.states.includes(h.state)&&typeof h.owner==='string'&&h.owner.length<=100
 const live=r=>r.status==='In house'
 function verify(p,prev,input,calendarRows){
  const view=visible(p,prev),next={...prev,daily:structuredClone(prev.daily||{})},changes=[]
  const log=(action,detail)=>changes.push({action,detail})
  const can=k=>allowed(p,k),manager=p.role==='Manager'
  const check=(condition,msg='This action requires additional permissions.')=>{if(!condition)throw new Error(msg)}
  check(input&&typeof input==='object'&&['stays','plans','work','inventory'].every(k=>Array.isArray(input[k]))&&input.house,'Incomplete property data.')
  check(Object.keys(input).every(k=>Object.hasOwn(view,k)||['labelsConfirmed','daily','roomTypes'].includes(k)))
  if(!same(view.inventory,input.inventory)||view.labelsConfirmed!==input.labelsConfirmed){
   check(manager)
   check(R.inventoryOk(input.inventory),'Check the room list.')
   next.inventory=input.inventory;next.labelsConfirmed=true
   log('Operations','Room setup · '+next.inventory.length+' rooms')
  }
  if(!same(view.roomTypes,input.roomTypes)){
   check(manager)
   const keys=new Set(next.inventory.map(r=>'room:'+r))
   check(input.roomTypes&&typeof input.roomTypes==='object'&&!Array.isArray(input.roomTypes)&&
    Object.entries(input.roomTypes).every(([k,v])=>keys.has(k)&&text(v,60)&&v===v.trim()),'Check the room types.')
   next.roomTypes=input.roomTypes
   log('Operations','Room types updated')
  }
  if(!same(view.plans,input.plans)){
   check(can('rates'))
   check(input.plans.length&&new Set(input.plans.map(n=>n.name.toLowerCase())).size===input.plans.length,'Use distinct rate names.')
   for(const [i,r] of input.plans.entries()){
    check(text(r.name,100)&&amount(r.base)&&amount(r.weekend)&&Number.isInteger(r.min)&&r.min>=1&&r.min<=365&&
     (!r.start||R.validDay(r.start))&&(!r.end||R.validDay(r.end))&&typeof r.stop==='boolean','Invalid rate plan.')
    const old=prev.plans[i]
    if(!same(old,r))log('Rates',r.name+' · Sun–Thu '+(old?old.base/100+' → ':'')+r.base/100+' · Fri–Sat '+(old?old.weekend/100+' → ':'')+r.weekend/100+(r.stop?' · stopped':' · open'))
    for(const [day,item] of Object.entries(r.special||{})){
     check(R.validDay(day)&&amount(item.price)&&text(item.reason),'Invalid nightly override.')
     if(!same(item,old?.special?.[day]))log('Rates',r.name+' · '+day+' · '+item.price/100+' · '+item.reason)
    }
    for(const day of Object.keys(old?.special||{}))if(!r.special?.[day])log('Rates',r.name+' · '+day+' · override cleared')
   }
   next.plans=input.plans
  }
  if(!same(view.work,input.work)){
   check(can('work'))
   check(input.work.length>=prev.work.length&&input.work.every(w=>dates(w)&&text(w.task)&&typeof w.block==='boolean'&&typeof w.done==='boolean'&&(w.done||next.inventory.includes(w.room))),'Check maintenance dates and rooms.')
   next.work=input.work;log('Operations','Maintenance changed')
  }
  if(!same(view.house,input.house)||!same(view.daily,input.daily)){
   check(can('clean'))
   const validRows=h=>h&&Object.entries(h).every(([key,v])=>key.startsWith('room:')&&healthy(v))
   check(validRows(input.house)&&Object.entries(input.daily||{}).every(([d,h])=>R.validDay(d)&&validRows(h)),'Check room status.')
   next.house=input.house
   if(input.daily)next.daily=input.daily
   log('Housekeeping','Room status changed')
  }
  if(!same(view.stays,input.stays)){
   check(can('book')||can('folio'))
   check(input.stays.length>=prev.stays.length&&new Set(input.stays.map(r=>r.id)).size===input.stays.length,'Reservations cannot be erased or duplicated.')
   next.stays=input.stays.map((r,i)=>{
    const before=prev.stays[i],old=view.stays[i]
    if(same(old,r))return before
    check(text(r.id,80)&&(!old||r.id===old.id)&&Array.isArray(r.items)&&Array.isArray(r.prices),'Invalid reservation.')
    const items=old?.items||[]
    if(!same(items,r.items)){
     check(can('folio')&&old&&same(withoutItems(old),withoutItems(r)))
     check(r.items.length===items.length+1&&same(r.items.slice(0,-1),items),'Posted entries cannot be edited. Use a reversal.')
     const item=r.items.at(-1)
     check(item.day===R.today()&&text(item.memo)&&amount(Math.abs(item.amount))&&item.amount!==0,'Invalid folio entry.')
     if(item.type==='Reversal'){
      const idx=item.reverse
      check(Number.isInteger(idx)&&items[idx]&&items[idx].reverse===undefined&&!items.some(v=>v.reverse===idx)&&item.amount===-items[idx].amount,'Check the reversal.')
     }else check(item.reverse===undefined&&(item.amount<0?['Payment','Credit']:['Charge','Tax','Refund']).includes(item.type),'Check transaction type and amount.')
     item.actor=p.user;item.stamp=new Date().toISOString()
     log('Folio','Room '+r.room+' · '+item.type+' '+item.amount/100+' · '+item.memo)
     return r
    }
    check(can('book'))
    check(!old||old.source===r.source)
    check(text(r.guest,100)&&next.inventory.includes(r.room)&&r.prices.every(amount)&&(!old||R.active(old)),'Check the guest, room and status.')
    const now=R.today()
    if(r.status==='Reserved'){
     check(!old||old.status==='Reserved')
     check(dates(r)&&Number.isInteger(r.party)&&r.party>=1&&r.party<=99,'Check guest count and dates.')
     const retained=old&&old.start===r.start&&old.end===r.end&&old.plan===r.plan&&same(old.prices,r.prices)
     if(!retained)check(same(r.prices,R.quote(next.plans.find(plan=>plan.name===r.plan),r.start,r.end)),'Choose a valid posted rate for these dates.')
    }else{
     check(old&&r.room===old.room&&r.start===old.start&&r.plan===old.plan)
     if(r.status==='Cancelled')check(old.status==='Reserved'&&!r.prices.length&&r.end===old.end)
     else if(live(r)){
      check(old.status==='Reserved'&&old.start<=now&&now<old.end&&r.end===old.end&&same(r.prices,old.prices)&&['Clean','Inspected'].includes(R.status(next,r.room,now).state)&&!prev.stays.some(s=>s.room===r.room&&live(s)),'Check room readiness and arrival date.')
     }else{
      check(r.status==='Checked out'&&live(old)&&r.end===(now<old.end?now:old.end)&&same(r.prices,old.prices.slice(0,Math.max(1,(Date.parse(r.end)-Date.parse(r.start))/86400000))))
      R.mark(next,r.room,now,{...R.status(next,r.room,now),state:'Dirty'})
     }
    }
    log('Operations','Room '+r.room+' · '+r.status+' · '+r.start+' to '+r.end+(r.group?' · '+r.group:''))
    return {...r,items:before?.items||[]}
   })
  }
  const holds=R.imports(next,calendarRows)
  const local=[...next.stays.filter(R.active),...next.work.filter(block)]
  const changed=local.filter(r=>!prev.stays.includes(r)&&!prev.work.some(w=>same(w,r)))
  if(next.inventory!==prev.inventory)check([...local,...holds,...next.work.filter(w=>!w.done)].every(r=>!prev.inventory.includes(r.room)||next.inventory.includes(r.room)),'A removed room is in use.')
  if(changed.length){
   const all=local.concat(holds)
   const sources=new Set(R.imports(prev,calendarRows).map(r=>r.source))
   const newRows=next.stays.slice(prev.stays.length).filter(r=>r.source)
   for(const stay of newRows)check(sources.delete(stay.source),'That report stay is no longer available.')
   for(const r of changed){
    check(!all.some(s=>s!==r&&s.room===r.room&&overlap(s,r)),'A room is already booked or blocked.')
    const starts=new Map()
    for(const s of all)if(overlap(s,r)){
     const a=s.start<r.start?r.start:s.start
     starts.set(a,(starts.get(a)||0)+1)
     if(s.end<r.end)starts.set(s.end,(starts.get(s.end)||0)-1)
    }
    let used=0
    for(const d of [...starts.keys()].sort()){used+=starts.get(d);check(used<=next.inventory.length,'No remaining inventory for these dates.')}
   }
  }
  return {next,changes}
 }

 function route(p,post,path,input,send){
  const site=p.site
  if(path==='/api/team')return team.admin(p,post,input,send,access.revoke)
  if(path==='/api/events'&&!post){
   if(!allowed(p,'finance')&&!allowed(p,'rates'))return send(403)
   return send(200,team.activity(site).filter(e=>p.role==='Manager'||e.action==='Rates'&&allowed(p,'rates')||e.action==='Folio'&&allowed(p,'finance')))
  }
  if(path==='/api/rooms'){
   if(!allowed(p,'clean'))return send(403)
   const sites=team.sites().filter(h=>h.code===site||allowed(p,'portfolio'))
   if(!post){
    return send(200,sites.map(h=>{
     const rec=value(p,h.code),cal=calendar(h.code)
     return {...h,revision:rec.revision,calendarRevision:cal.revision,rooms:R.schedule(rec.value,cal.value?.rows||[],input.day,h.code)}
    }))
   }
   if(!R.validDay(input.day)||!['Dirty','Clean'].includes(input.state)||!Array.isArray(input.groups)||!input.groups.length)return send(400)
   db.exec('BEGIN IMMEDIATE')
   try{
    for(const g of input.groups){
     if(!sites.some(h=>h.code===g.site))throw Error('denied')
     const rec=value(p,g.site)
     if(rec.revision!==g.revision||calendar(g.site).revision!==g.calendarRevision)throw Error('stale')
     if(!Array.isArray(g.rooms)||!g.rooms.length||!g.rooms.every(n=>rec.value.inventory.includes(n)))throw Error('room')
     for(const n of g.rooms)R.mark(rec.value,n,input.day,{...R.status(rec.value,n,input.day),state:input.state})
     save(g.site,g.revision,rec.value)
     team.record(p,'Housekeeping',input.day+' · '+input.state+' · '+g.rooms.join(', '),g.site)
    }
    db.exec('COMMIT');return send(200,{})
   }catch(e){
    db.exec('ROLLBACK')
    return send(e.message==='denied'?403:409,{error:'No changes saved. Refresh the report and reselect rooms.'})
   }
  }
  if(path==='/api/property'){
   if(!post){
    const r=value(p)
    return send(200,{revision:r.revision,value:visible(p,r.value)})
   }
   db.exec('BEGIN IMMEDIATE')
   try{
    const r=value(p),cal=calendar(site)
    if(r.revision!==input.revision||cal.revision!==input.calendarRevision){db.exec('ROLLBACK');return send(409)}
    const {next,changes}=verify(p,r.value,input.value,cal.value?.rows||[])
    if(paymentRisk(next)){db.exec('ROLLBACK');return send(422,{error:paymentWarning})}
    save(site,r.revision,next)
    for(const {action,detail} of changes)team.record(p,action,detail)
    db.exec('COMMIT')
    return send(200,{revision:r.revision+1,value:visible(p,next)})
   }catch(e){
    if(db.isTransaction)db.exec('ROLLBACK')
    return send(e.message==='This action requires additional permissions.'?403:400,{error:e.constructor===Error&&!e.code?e.message:'Check the property data and try again.'})
   }
  }
  if(!p.legacy){
   if(path==='/api/calendar'&&!post){
    const cal=calendar(site)
    if(!allowed(p,'book')&&!allowed(p,'finance'))return send(200,{revision:cal.revision,value:null})
    if(cal.value)cal.value.rows=cal.value.rows.map(({room,id,number,guest,start,end,service,status,partySize,unitType})=>({room,id,number,guest,start,end,service,status,partySize,unitType,checked:[]}))
    return send(200,cal)
   }
   if(path==='/api/desk'&&!post){
    const rev=site===R.primary?db.prepare('SELECT revision FROM property_store WHERE id=1').get().revision:db.prepare('SELECT rev revision FROM hotels WHERE code=?').get(site).revision
    return send(200,{propertyRevision:rev,calendarRevision:site===R.primary?db.prepare('SELECT revision FROM calendar_store WHERE id=1').get().revision:0,rows:[]})
   }
   return send(403)
  }
  return false
 }
 return {route}
}
module.exports={ledger}
