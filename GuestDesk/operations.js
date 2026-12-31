'use strict'
// Shared rules for the staff interface and the authoritative Windows service.
const HotelRules=(()=>{
 const primary='001'
 const rights={sell:'Record POS sales and gift cards',book:'Manage reservations and groups',clean:'Update room readiness',work:'Manage maintenance blocks',rates:'Set prices and sales rules',folio:'Post charges, payments and reversals',finance:'Read financial reports and export CSV',portfolio:'Housekeeping across all properties'}
 const presets={Manager:['sell','book','clean','work','rates','folio','finance'],'Front desk':['sell','book','clean','folio'],Housekeeping:['clean'],Maintenance:['work'],Accounting:['finance'],Custom:[]}
 const states=['Unchecked','Dirty','Cleaning','Clean','Inspected']
 const validDay=d=>typeof d==='string'&&/^\d{4}-\d\d-\d\d$/.test(d)&&Number.isFinite(Date.parse(d))&&new Date(d).toISOString().slice(0,10)===d
 const shift=(d,i)=>new Date(Date.parse(d)+i*86400000).toISOString().slice(0,10)
 const today=()=>new Date(Date.now()-new Date().getTimezoneOffset()*60000).toISOString().slice(0,10)
 // Saint George Hotel, property 001. Room order follows the supplied floor plan.
 const floors=[
  {name:'Second floor',upper:[205,206,207,208,209,210,211],side:[212],lower:[204,203,202,201]},
  {name:'Third floor',upper:[308,309,310,311],side:[312,314,315],lower:[307,306,305,304,303,302,301]}
 ]
 const types={
  201:'Captain Suite',202:'King Single',203:'King Accessible',204:'Queen Single',
  205:'King Parlor',206:'King Parlor',207:'King Parlor',208:'Queen Double',
  209:'Queen Single',210:'Queen Accessible',211:'King Single',212:'Queen Single',
  301:'Queen Double',302:'Queen Single',303:'Queen Single',304:'Queen Single',
  305:'Queen Single',306:'Queen Single',307:'Queen Single',308:'King Single',
  309:'Queen Double',310:'Queen Double',311:'Orville Hixon Suite',312:'Queen Single',
  314:'Queen Single',315:'Queen Single'
 }
 const rooms=Object.keys(types)
 const floorOf=(site,r)=>site===primary&&Object.hasOwn(types,r)?floors[Number(String(r)[0])-2].name:''
 const roomType=(db,site,r)=>db.roomTypes?.['room:'+r]??(site===primary&&Object.hasOwn(types,r)?types[r]:'')
 const placeholders=v=>v.inventory.length===26&&v.inventory.every((r,i)=>r===String(i+101))
 function inventoryFor(v,site){
  if(site===primary&&placeholders(v)&&!v.labelsConfirmed&&!v.stays.length&&!v.work.length&&
    !Object.keys(v.house).length&&!Object.keys(v.daily||{}).length&&!Object.keys(v.roomTypes||{}).length){
   return {...v,inventory:[...rooms]}
  }
  return v
 }
 const initial=(inventory=[...rooms])=>({inventory,stays:[],house:{},work:[],plans:[
  {id:'standard',name:'Standard',base:12500,weekend:14500,min:1,start:'',end:'',stop:false}
 ]})
 const inventoryOk=v=>Array.isArray(v)&&v.length>0&&v.length<=300&&v.every(r=>typeof r==='string'&&r===r.trim()&&r&&r.length<=30&&!/[,\r\n\t]/.test(r))&&new Set(v.map(r=>r.toLowerCase())).size===v.length
 function status(db,room,day){
  const k='room:'+room
  let result=db.house[k]||{state:states[0],owner:''},last=''
  for(const [d,row] of Object.entries(db.daily||{}))if(d<=day&&d>last&&row[k]){result=row[k];last=d}
  return result
 }
 function mark(db,room,day,h){
  db.daily??={}
  ;(db.daily[day]??={})['room:'+room]=h
 }
 function quote(plan,a,b){
  const len=(Date.parse(b)-Date.parse(a))/86400000
  if(!(len>=1&&len<=365)||!plan||plan.stop||len<plan.min||len>(plan.max||365)||plan.arrivals&&!plan.arrivals.includes(new Date(a).getUTCDay())||plan.start&&a<plan.start||plan.end&&b>plan.end)return null
  return Array.from({length:len},(_,i)=>{
   const d=shift(a,i)
   return plan.special?.[d]?.price??([5,6].includes(new Date(d).getUTCDay())?plan.weekend:plan.base)
  })
 }
 function tax(db,scope,n){
  return (db.taxes||[]).reduce((s,t)=>s+(t.active&&(t.scope===scope||t.scope==='Both')?Math.round(n*t.points/10000):0),0)
 }
 function offer(db,site,plan,stay,online=false){
  const {start:a,end:b,room,party}=stay
  const base=quote(plan,a,b)
  if(!base||online&&!plan.online||!Number.isInteger(party)||party<1||party>(plan.limit||99)||plan.kind&&plan.kind!==roomType(db,site,room))return null
  const code=String(stay.code||'').trim().toUpperCase()
  const promo=code&&(db.promos||[]).find(t=>t.code===code&&t.active&&(!t.start||a>=t.start)&&(!t.end||b<=t.end)&&base.length>=t.min&&(!t.plan||t.plan===plan.name))
  if(code&&!promo)return null
  const prices=base.map((n,i)=>{
   const price=n+(i===0&&plan.style==='Package'?plan.extra:0)
   return Math.max(0,price-(!promo?0:promo.percent?Math.round(price*promo.amount/10000):promo.amount))
  })
  return {plan:plan.name,code,prices,roomTaxes:prices.map(n=>tax(db,'Room',n)),includes:plan.includes||'',policy:plan.policy||db.settings?.policies||''}
 }
 function giftBalance(sales,ref){
  return sales.reduce((n,x)=>n+(x.kind==='Gift card'&&x.ref===ref?x.amount:0)-(x.tender==='Gift card'&&x.ref===ref?x.amount+x.tax:0),0)
 }
 const active=r=>['Reserved','In house'].includes(r.status)
 function imports(db,calendar){
  const names=new Map(db.inventory.map(n=>[n.toLowerCase(),n])),seen=new Map(),linked=new Set(db.stays.map(r=>r.source))
  const out=[]
  for(const r of calendar){
   if(/cancel|no.?show|checked.?out/i.test(r.status))continue
   const name=String(r.room||'').trim().toLowerCase(),full=r.start&&r.end,dates=full?[r.start,r.end]:[r.service]
   const k=JSON.stringify([name,...(r.id?['id',r.id,...(full?[]:dates)]:['stay',String(r.guest||'').trim().toLowerCase(),...dates])])
   const n=seen.get(k)||0;seen.set(k,n+1)
   const source=JSON.stringify([k,r.start,r.end,n])
   if(linked.has(source))continue
   if(!full&&!validDay(r.service))continue
   out.push({source,room:names.get(name)||r.room,start:full?r.start:r.service,end:full?r.end:shift(r.service,1),status:'Reserved'})
  }
  return out
 }
 function schedule(db,calendar,day,site){
  const stays=[...db.stays,...imports(db,calendar)].filter(r=>r.status!=='Cancelled'&&r.start<=day&&r.end>=day)
  return db.inventory.map(room=>{
   const events=stays.filter(r=>r.room===room).map(r=>r.end===day?'Departure':r.start===day?'Arrival':'Stayover')
   if(db.work.some(w=>w.room===room&&w.block&&!w.done&&w.start<=day&&day<w.end))events.push('Out of order')
   const {state,owner}=status(db,room,day)
   return {room,state,owner,events,roomType:roomType(db,site,room),floor:floorOf(site,room)}
  })
 }
 return {primary,rights,presets,states,validDay,shift,today,initial,inventoryOk,status,mark,quote,offer,tax,giftBalance,active,imports,schedule,
  rooms,floors,roomType,floorOf,placeholders,inventoryFor}
})()
if(typeof module!=='undefined')module.exports=HotelRules
