'use strict'
const key=location.hash.slice(1),el=id=>document.getElementById(id),notice=s=>el('notice').textContent=s
history.replaceState(null,'',location.pathname)
const usd=n=>(n/100).toLocaleString('en-US',{style:'currency',currency:'USD'})
let query,pick,epoch=0
async function request(action,data={}){
 const res=await fetch('/api/booking',{method:'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer '+key},body:JSON.stringify({...data,action})})
 const result=await res.json()
 if(!res.ok)throw Error(result.error||'Ask the front desk for a fresh link.')
 return result
}
request('info').then(h=>{
 el('hotel').textContent=h.name
 el('location').textContent=h.location
 el('policy').textContent=[h.arrival&&'Check-in '+h.arrival+' · Check-out '+h.departure,h.policies].filter(Boolean).join('\n')
 el('start').min=el('start').value=h.today
 el('end').min=el('end').value=new Date(Date.parse(h.today)+86400000).toISOString().slice(0,10)
 el('search').hidden=false
}).catch(e=>notice(e.message))
function clear(){epoch++;el('confirm').hidden=true;el('results').replaceChildren();pick=null;notice('')}
el('dates').oninput=clear
el('start').onchange=()=>{
 const d=el('start').value
 if(!d)return
 el('end').min=new Date(Date.parse(d)+86400000).toISOString().slice(0,10)
 if(el('end').value<=d)el('end').value=el('end').min
}
el('dates').onsubmit=async e=>{
 e.preventDefault();clear()
 const id=epoch
 query={start:el('start').value,end:el('end').value,party:+el('party').value,code:el('code').value.trim()}
 try{
  const {offers}=await request('search',query)
  if(id!==epoch)return
  if(!offers.length)notice(query.code?'No eligible offers. Check the code or try different dates.':'No rooms available for these dates and party size.')
  for(const q of offers){
   const card=document.createElement('article')
   const title=(q.kind||'Room')+' · '+q.plan
   const detail=[q.description,q.includes,q.policy,q.code&&'Promotion applied · '+q.code,'Tax '+usd(q.roomTaxes.reduce((a,b)=>a+b,0))+' included'].filter(Boolean).join('\n')
   for(const [tag,content] of [['h2',title],['p',detail],['button','Select · '+usd(q.total)+' total']]){
    const node=document.createElement(tag)
    node.textContent=content
    card.append(node)
    if(tag==='button')node.onclick=()=>{
     pick=q;el('choice').textContent=title+' · '+usd(q.total)
     el('terms').textContent=query.start+' → '+query.end+'\n'+detail
     el('confirm').hidden=false;el('name').focus()
    }
   }
   el('results').append(card)
  }
 }catch(e){notice(e.message)}
}
el('guest').onsubmit=async e=>{
 e.preventDefault()
 if(!pick)return
 const btn=el('guest').querySelector('button')
 btn.disabled=true
 try{
  const result=await request('book',{...query,quote:pick,kind:pick.kind,plan:pick.plan,guest:el('name').value,contact:el('contact').value})
  clear();el('search').hidden=true;el('guest').reset()
  notice('Reservation confirmed · '+result.reference+' · '+usd(result.total)+' · No payment collected.')
 }catch(e){notice(e.message);el('notice').scrollIntoView();btn.disabled=false}
}
