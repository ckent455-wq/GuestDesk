let guestMode=false,guestPage=0
const portal=$('guestPortal')
function staffTools(){
 const menu=$('shortcuts')
 menu.hidden=frontOnly
 if(frontOnly){menu.innerHTML='';return}
 menu.innerHTML=`<div class="fast">${[[0,'Today'],[1,'Inbox'],[13,'Calendar'],[12,'Housekeeping'],[8,'Guests']].map(([i,title])=>`<button class="${tab===i&&(i!==0||cal.from===today()&&cal.to===today())?'selected':''}" onclick="filter=0;${i===0?'calendarReset();':''}go(${i})">${icon(i)}${title}${i===1&&openCount()?' ('+openCount()+')':''}</button>`).join('')}<button onclick="openPortal()">${icon(5)}Guest view</button></div>`
 const n=document.querySelector('nav')
 n.querySelectorAll('button').forEach((b,i)=>{if(i===tab)b.setAttribute('aria-current','page')})
 if(tab===12){
  const panel=$('importPanel')
  const title=panel.querySelector('h2')
  title.textContent=prep?'Update saved calendar':'Start with a WebRezPro report'
  if(!prep){
   const group=document.createElement('details')
   group.className='manual'
   group.innerHTML='<summary>Manual reservations & demo report</summary>'
   panel.after(group)
   group.append(document.querySelector('.hkControls:not(#importPanel)'),$('hkResults'))
   group.open=true
  }
 }
}
function openPortal(){location.hash='guest';syncGuest()}
function syncGuest(){
 const next=location.hash==='#guest'
 if(next===guestMode)return
 guestMode=next;closeBox()
 document.body.classList.toggle('guestOnly',next)
 portal.hidden=!next
 if(next){
  guestPage=0
  activeGuest='Jamie Park'
  activeStayKey=null
  $('msg').hidden=true
  showPortal(0)
 }else{render();window.scrollTo(0,0)}
}
window.addEventListener('hashchange',syncGuest)
function showPortal(n){
 guestPage=n
 const [title,body]=data.pages[n]
 const actions=[['Request service','Towels, pillows & more','quickService()',1],['Message the desk','Ask a question','portalMessage()',3],['Extras','Upgrades & late checkout','offers()',2]]
 if(data.forms[0][2])actions.push(['Arrival preferences','Help us plan your stay','portalForm(0)',4])
 portal.innerHTML=`<div class="demoStrip">Guest preview · Local demo <button onclick="location.hash='staff'">Return to staff</button></div>
 <div class="guestWrap"><img class="hotel-logo" src="hotel-logo.png" alt="The Saint George Hotel">
 <div class="guestTabs">${data.pages.map(([t],i)=>`<button ${i===n?'class="selected" aria-current="page"':''} onclick="showPortal(${i})">${esc(t)}</button>`).join('')}</div>
 ${n===0?`<div class="welcomePhoto"><h1>Welcome to Weston</h1></div><div class="guestActions">${actions.map(([t,desc,fn,i])=>`<button onclick="${fn}">${icon(i)}<b>${t}</b><small>${desc}</small></button>`).join('')}</div>`:''}
 <section class="card"><h2>${esc(title)}</h2><div class="guide">${guideContent(body)}</div></section>
 <div class="row guestBottom">${n!==0?'<button onclick="showPortal(0)">← Your stay</button>':''}${data.forms[1][2]?'<button onclick="portalForm(1)">Share feedback</button>':''}<button onclick="portalMessage()">Message the desk</button></div></div>`
 window.scrollTo(0,0)
}
function portalForm(index){
 submitForm(index)
 const answer=$('answer')
 if(!answer)return
 $('body').querySelector('form p').textContent='Sample stay · Nothing is sent to the hotel.'
 $('body').querySelector('form button').textContent=index===1?'Submit feedback':index===0?'Save preferences':'Submit request'
 answer.required=true
 answer.oninput=()=>answer.setCustomValidity(answer.value.trim()?'':'Please enter a message.')
}
function quickService(){
 portalForm(2)
 const label=$('answer').parentElement
 label.insertAdjacentHTML('beforebegin','<div class="row serviceChoices">'+['Extra towels','Extra pillows','Fresh linens'].map(t=>`<button type="button" aria-pressed="false" onclick="toggleService(this)">${t}</button>`).join('')+'</div>')
}
function toggleService(button){
 const a=$('answer'),t=button.textContent,lines=a.value.split('\n').filter(Boolean)
 const included=lines.includes(t)
 a.value=(included?lines.filter(l=>l!==t):[...lines,t]).join('\n')
 button.setAttribute('aria-pressed',String(!included))
 button.classList.toggle('selected',!included)
 a.dispatchEvent(new Event('input'))
}
function portalMessage(){
 guestMessage()
 const form=$('body').querySelector('form')
 form.querySelector('button').textContent='Submit message'
 form.querySelector('textarea').placeholder='What can we help with?'
 form.onsubmit=e=>{e.preventDefault();if($('guestText').value.trim())incoming(activeGuest,'Message',$('guestText').value.trim())}
}
function guestReceipt(type){
 save()
 const x=data.inbox[0]
 box(type+' received',`<div class="thread guest">${esc(x[2])}</div><p>Saved in the demo inbox. No message was sent to the hotel.${type.includes('request')?' Requests still need staff approval.':''}</p><button class="primary" onclick="closeBox()">Back to your stay</button>`)
}
function toggleMenu(open=!document.body.classList.contains('menuOpen')){
 document.body.classList.toggle('menuOpen',open)
 document.querySelector('#menuToggle button').setAttribute('aria-expanded',String(open))
}
