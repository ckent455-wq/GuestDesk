const el=id=>document.getElementById(id)
function esc(s){const a=document.createElement('span');a.textContent=s;return a.innerHTML}
const key=location.hash.slice(1)||sessionStorage.getItem('pair')||''
if(location.hash){sessionStorage.setItem('pair',key);history.replaceState(null,'',location.pathname)}
let kind,requestId,previous='',sequence=0
function page(i){
 el('landing').hidden=i!==0
 const [title,text]=guideDefaults[i]
 el('info').innerHTML='<h2>'+esc(title)+'</h2><div class="guide">'+guideContent(text)+'</div>'
 document.querySelectorAll('.guestTabs button').forEach((b,j)=>b.classList.toggle('selected',i===j))
}
function compose(type){
 kind=type;requestId=Array.from(crypto.getRandomValues(new Uint32Array(4))).join('-')
 el('title').textContent=type;el('text').value='';el('error').textContent=''
 const items=type==='Service'?['Extra towels','Extra pillows','Fresh linens']:type==='Extra'?['Late checkout','Room upgrade','Special occasion']:[]
 el('choices').replaceChildren()
 for(const text of items){
  const b=document.createElement('button');b.type='button';b.textContent=text
  b.onclick=()=>{const lines=el('text').value.split('\n').filter(Boolean);el('text').value=(lines.includes(text)?lines.filter(s=>s!==text):lines.concat(text)).join('\n');b.classList.toggle('selected',el('text').value.split('\n').includes(text))}
  el('choices').append(b)
 }
 el('compose').showModal()
}
async function sync(payload){
 const seq=++sequence
 try{
  const r=await fetch(payload?'/api/request':'/api/requests',{method:payload?'POST':'GET',headers:{Authorization:'Bearer '+key,'Content-Type':'application/json'},body:payload?JSON.stringify(payload):undefined,signal:AbortSignal.timeout(6000)})
  if(r.status===401){
   sessionStorage.removeItem('pair')
   el('mine').replaceChildren()
   if(el('compose').open)el('compose').close()
  }
  if(!r.ok)throw Error(r.status===401?'Link expired. Scan a new code at the desk.':r.status===429?'Test limit reached. Ask for a new link.':'Request failed. Please try again.')
  const data=await r.json()
  if(seq!==sequence)return
  el('signal').textContent='Connected · Room 104 · Wi-Fi test'
  const html=data.rows.map(x=>`<div class="item"><span class="pill ${x.status==='Completed'?'green':''}">${esc(x.status)}</span> · ${esc(x.kind)}<p style="white-space:pre-wrap">${esc(x.body)}</p>${x.reply?'<div class="thread guest"><b>From the desk</b><br>'+esc(x.reply)+'</div>':''}</div>`).join('')||'<p>No requests yet.</p>'
  if(html!==previous){el('mine').innerHTML=html;previous=html}
 }catch(e){
  const msg=/^(Link|Test limit|Request failed)/.test(e.message)?e.message:'Disconnected · Check Wi-Fi and the front desk computer.'
  el('signal').textContent=msg
  if(payload)throw Error(msg)
 }
}
el('send').onsubmit=async e=>{
 e.preventDefault()
 const body=el('text').value.trim()
 if(/(?:\d[ .()+-]*){10,}|\S+@\S+\.\S+/.test(body)&&!paymentRisk(body)){el('error').textContent='Leave phone numbers and email addresses out of this Wi-Fi test.';return}
 if(paymentRisk(body)){el('error').textContent=paymentWarning;return}
 if(!body){el('error').textContent='Enter a message or choose an item.';return}
 el('submit').disabled=true
 try{await sync({body,kind,key:requestId});el('compose').close();page(0);el('mine').scrollIntoView({block:'center'})}
 catch(err){el('error').textContent='Delivery unconfirmed. '+err.message}
 finally{el('submit').disabled=false}
}
page(0);sync();setInterval(()=>{if(!document.hidden&&!el('submit').disabled)sync()},2500)
