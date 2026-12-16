'use strict'
const {randomUUID}=require('node:crypto')
const hotelDate=()=>new Intl.DateTimeFormat('sv-SE',{timeZone:'America/Chicago'}).format(new Date())
const norm=v=>String(v||'').trim().toLowerCase()
const validDate=v=>typeof v==='string'&&/^\d{4}-\d\d-\d\d$/.test(v)&&Number.isFinite(Date.parse(v))&&new Date(v).toISOString().startsWith(v)
const validMail=v=>/^[a-z0-9_.+-]+@[a-z0-9.-]+\.[a-z]{2,}$/i.test(v)
function annual(day,from){
 let year=Number(from.slice(0,4))
 const date=y=>{
  const result=y+day.slice(4)
  return validDate(result)?result:y+'-02-28'
 }
 return date(year)<from?date(year+1):date(year)
}
function completed(p,day){
 return [...new Set([...p.manual,...Object.values(p.visits).filter(v=>v.end<day||v.end===day&&v.checkedOut).map(v=>v.end)])].sort().reverse()
}
function directory(db){
 db.exec("CREATE TABLE IF NOT EXISTS directory (id INTEGER PRIMARY KEY,revision INTEGER,payload TEXT)")
 const get=()=>db.prepare("SELECT id,revision,unseal('directory.payload',payload) AS payload FROM directory WHERE id=1").get()
 const read=()=>JSON.parse(get()?.payload||'[]')
 const save=rows=>db.prepare("INSERT OR REPLACE INTO directory VALUES(1,?,seal('directory.payload',?))").run((get()?.revision||0)+1,JSON.stringify(rows))
 const make=()=>({id:randomUUID(),name:'',email:'',city:'',region:'',country:'',postal:'',groups:[],occasions:[],manual:[],visits:{},external:[],aliases:[],imports:[],opted:''})
 function sync(rows,removed=[]){
  const people=read(),today=hotelDate(),index=new Map(),reservations=new Map()
  const identity=(name,email)=>JSON.stringify([norm(name),norm(email)])
  const register=p=>{
   for(const id of p.external)index.set('id:'+id,p)
   for(const alias of [...p.aliases,...(p.email?[identity(p.name,p.email)]:[])]){
    if(index.has(alias)&&index.get(alias)!==p)index.set(alias,null)
    else index.set(alias,p)
   }
   for(const key of Object.keys(p.visits))reservations.set(key,p)
  }
  people.forEach(register)
  const current=new Set()
  for(const r of rows){
   if(!norm(r.guest)||/cancel|no[ -]?show|void/i.test(r.status))continue
   const email=validMail(norm(r.email))?norm(r.email):''
   const external=norm(r.guestId),alias=email?identity(r.guest,email):''
   const key=JSON.stringify(r.id?['id',r.id,r.room]:['row',norm(r.guest),r.room,r.start||r.service,r.end])
   current.add(key)
   const old=reservations.get(key)
   let p=(external&&index.get('id:'+external))||old||(alias&&index.get(alias))
   if(!p||external&&p.external.length&&!p.external.includes(external)||p===old&&old.visits[key]?.guest!==norm(r.guest)&&norm(p.name)!==norm(r.guest)&&!external&&!(alias&&index.get(alias)===p)){
    p=make();people.push(p)
   }
   if(old&&old!==p)delete old.visits[key]
   if(!p.edited){
    for(const field of ['city','region','country','postal'])p[field]||=String(r[field]||'').slice(0,100)
    p.email||=email
   }
   p.name||=String(r.guest).slice(0,160)
   if(external&&!p.external.includes(external))p.external.push(external)
   if(alias&&!p.aliases.includes(alias))p.aliases.push(alias)
   const end=validDate(r.end)&&validDate(r.start)&&r.start<=r.end?r.end:''
   p.visits[key]={guest:norm(r.guest),end:end||'9999-12-31',checkedOut:!!end&&/checked[ -]?out|completed/i.test(r.status)}
   reservations.set(key,p)
   for(const [label,date] of [[r.occasion,r.occasionDate],['Birthday',r.birthday],['Anniversary',r.anniversary]]){
    if(!label||!validDate(date))continue
    const event={label:String(label).slice(0,100),day:'2000'+date.slice(4)}
    const token=JSON.stringify(event)
    if(!p.imports.includes(token)){
     p.imports.push(token)
     if(!p.occasions.some(o=>norm(o.label)===norm(event.label)&&o.day===event.day))p.occasions.push(event)
    }
   }
   if(external)index.set('id:'+external,p)
   if(alias)index.set(alias,index.has(alias)&&index.get(alias)!==p?null:p)
  }
  const cancellations=new Set(removed.map(r=>JSON.stringify(['id',r.id,r.room])))
  for(const p of people)for(const [key,v] of Object.entries(p.visits)){
   if(cancellations.has(key)||!current.has(key)&&v.end>=today&&!v.checkedOut)delete p.visits[key]
  }
  save(people)
 }
 if(!get())sync(JSON.parse(db.prepare("SELECT unseal('calendar_store.payload',payload) AS payload FROM calendar_store WHERE id=1").get().payload)?.rows||[])
 function list(){
  const day=hotelDate()
  return {day,revision:get().revision,people:read().map(p=>{
   const {aliases,external,visits,imports,...fields}=p
   const dates=completed(p,day)
   return {...fields,dates,vip:dates.length>=4,occasions:p.occasions.map(o=>({...o,next:annual(o.day,day)}))}
  })}
 }
 function route(post,input,send){
  if(!post)return send(200,list())
  if(input.revision!==get().revision)return send(409,{error:'Guest records changed. Refresh before editing.'})
  const people=read(),p=input.id?people.find(x=>x.id===input.id):make()
  if(!p)return send(404)
  if(input.remove&&input.id){
   people.splice(people.indexOf(p),1)
  }else if(input.merge&&input.id){
   const other=people.find(x=>x.id===input.merge)
   if(!other||other===p)return send(400)
   for(const key of ['city','region','country','postal','email'])p[key]||=other[key]
   for(const key of ['groups','manual','aliases','external','imports'])p[key]=[...new Set([...p[key],...other[key]])]
   for(const o of other.occasions)if(!p.occasions.some(x=>x.label===o.label&&x.day===o.day))p.occasions.push(o)
   Object.assign(p.visits,other.visits)
   p.opted=''
   people.splice(people.indexOf(other),1)
  }else{
   p.edited=true
   const old=p.email
   for(const field of ['name','email','city','region','country','postal']){
    if(typeof input[field]!=='string'||input[field].length>254)return send(400)
    p[field]=input[field].trim()
   }
   p.email=norm(p.email)
   if(!p.name||p.email&&!validMail(p.email)||input.opted&&!p.email)return send(400,{error:'Check the name and email. Opt-in requires an email address.'})
   if(!Array.isArray(input.groups)||input.groups.some(v=>typeof v!=='string'||v.length>60))return send(400,{error:'Use up to 60 characters per group.'})
   p.groups=[...new Set(input.groups.map(norm).filter(Boolean))]
   if(!Array.isArray(input.manual)||input.manual.some(d=>!validDate(d)||d>hotelDate()))return send(400,{error:'Use completed departure dates only.'})
   p.manual=[...new Set(input.manual)]
   if(!Array.isArray(input.occasions)||input.occasions.some(o=>!validDate(o.day)||!o.day.startsWith('2000-')||typeof o.label!=='string'||!o.label.trim()||o.label.length>100))return send(400,{error:'Give each occasion a name and a valid month and day.'})
   p.occasions=input.occasions.map(o=>({label:o.label.trim(),day:o.day}))
   p.opted=input.opted===true?(old===p.email&&p.opted||new Date().toISOString()):''
   if(!input.id)people.push(p)
  }
  save(people)
  send(200,list())
 }
 return {sync,route}
}
module.exports={directory,annual,completed}
