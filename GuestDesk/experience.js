let guestMode=false,guestPage=0
const portal=$('guestPortal')
const tourKey='guestdesk-welcome-seen'
const tourSteps=[
 [0,'[data-stay-filter="1"]','Arrivals','See who’s checking in today.','Incoming reservations lists today’s arrivals. Pick another date on the calendar to check a different day.'],
 [13,'[data-stay-filter="4"]','Packages & notes','Find extras to get ready, like flowers or a welcome basket.','Check each room’s notes below. A zero means there’s nothing listed for the selected dates.'],
 [7,'[data-notice-filter="2"]','Booked packages','Find packages that still need attention.','When an extra is ready, choose Mark package prepared. Leave it open until the work is done.'],
 [12,'#chooseReport','Upload report','Practice only. You won’t need a file and nothing will be uploaded.','Normally you’d pick a WebRezPro housekeeping report, check the rooms and dates, then save it to the calendar.']
]
let tourStep=null,tourPage=null
const tour=document.createElement('section')
tour.id='welcomeTour'
tour.setAttribute('aria-label','GuestDesk welcome tour')
tour.hidden=true
$('shortcuts').before(tour)
function offerTour(){
 if(guestMode||frontOnly||!HotelUser.legacy)return
 try{
  if(localStorage.getItem(tourKey))return
  localStorage.setItem(tourKey,'yes')
 }catch{
  if(data.welcomeSeen)return
  data.welcomeSeen=true
  save()
 }
 showTour(-1)
}
function showTour(step){
 if(tourStep===2)noticeFilter=0
 if(tourStep===1)cal.group=0
 if(tourStep===0&&step<0){overviewGroup=1;drawCalendar()}
 clearSpotlight()
 tourStep=step
 const intro=step<0
 tourPage=intro?tab:tourSteps[step][0]
 tour.hidden=false
 if(!intro){
  if(step===0){calendarReset();overviewGroup=0}
  if(tourPage===13)cal.group=0
  if(tourPage===7)noticeFilter=0
  go(tourPage)
  tour.classList.add('guided')
  drawTourPrompt(false)
  return
 }
 tour.innerHTML=`<div class="row"><b>Quick tour</b>
 <button class="right" onclick="endTour()">Skip tour</button></div>
 <h2 tabindex="-1">Welcome to GuestDesk</h2><p>Follow four highlighted buttons to learn the basics. You can replay the tour anytime under Tutorials.</p>
 <button class="primary" onclick="showTour(0)">Start tour</button>`
 tour.querySelector('h2').focus()
}
function drawTourPrompt(done){
 const [,selector,name,hint,result]=tourSteps[tourStep]
 const last=tourStep===tourSteps.length-1
 const target=document.querySelector(selector)
 if(!target){endTour();return}
 target.classList.remove('tourTarget')
 target.removeAttribute('aria-describedby')
 tour.innerHTML=`<div class="row"><b>${tourStep+1} of ${tourSteps.length} · ${labels[tab]}</b>
 <button class="right" onclick="endTour()">Skip tour</button></div>
 <h2 id="tourTitle">${done?'✓ ':'Click '}${esc(name)}</h2>
 <p id="tourHint">${esc(done?result:hint)}</p>
 <div class="row"><button onclick="showTour(tourStep-1)">Back</button>
 ${done?`<button class="primary right" onclick="${last?'endTour();go(0)':'showTour(tourStep+1)'}">${last?'Finish tour':'Next →'}</button>`:''}</div>`
 if(!done){
  target.classList.add('tourTarget')
  target.setAttribute('aria-describedby','tourTitle tourHint')
 }
 const focus=done?tour.querySelector('.primary'):target
 focus.focus({preventScroll:true})
 positionTourTarget()
}
function positionTourTarget(){
 if(!tour.classList.contains('guided'))return
 const target=document.querySelector(tourSteps[tourStep][1])
 if(!target)return
 const rect=target.getBoundingClientRect()
 const space=tour.getBoundingClientRect().top
 window.scrollBy(0,rect.top+rect.height/2-space*.45)
}
window.addEventListener('resize',positionTourTarget)
function clearSpotlight(){
 const target=document.querySelector('.tourTarget')
 if(target){
  target.classList.remove('tourTarget')
  target.removeAttribute('aria-describedby')
 }
 tour.classList.remove('guided')
}
document.addEventListener('click',event=>{
 if(!tour.classList.contains('guided')||tour.contains(event.target))return
 const [,selector]=tourSteps[tourStep]
 if(!event.target.closest(selector)){
  event.preventDefault()
  event.stopPropagation()
  positionTourTarget()
  return
 }
 // Practice the upload button without opening a file chooser or importing data.
 if(selector==='#chooseReport'){
  event.preventDefault()
  event.stopPropagation()
  drawTourPrompt(true)
  return
 }
 // Filters rebuild their buttons during the click. Read the new one afterward.
 const step=tourStep
 setTimeout(()=>{if(step===tourStep)drawTourPrompt(true)},0)
},true)
document.addEventListener('keydown',event=>{
 if(event.key==='Escape'&&tour.classList.contains('guided'))endTour()
})
function endTour(){
 if(tourStep===0&&overviewGroup===0){
  overviewGroup=1
  if(tab===0&&$('calList'))drawCalendar()
 }
 if(tourStep===2&&tab===7)filterNotices(0)
 clearSpotlight()
 tourStep=null
 tour.hidden=true
 tour.replaceChildren()
}
// Keep the last question handy when staff return from trying a step.
let helpQuery='', helpOpen=0
function tutorialPage(){
 const lessons=[
  ['Who’s checking in today?',0,'Today',[
   'Choose Today to see what’s happening at the hotel.',
   'Find Incoming reservations. These are the guests due to arrive today.',
   'Check each room for a package or a note before the guest arrives.'
  ],'For another day, pick a date on the calendar. On a small screen, open Dates first.'],
  ['What do I need to prepare?',13,'Guest calendar',[
   'Pick the date you’re getting rooms ready for.',
   'Choose Packages & notes. A package is an extra, like flowers or a welcome basket.',
   'Match the guest and room to the note. Once the extra is ready, go to Alerts to mark it prepared.'
  ],'To see the whole weekend, choose Date range, then pick the first and last day.'],
  ['How do I clear a booking alert?',7,'Alerts',[
   'Find Booking alerts. Check the room, date and guest name.',
   'When the extra is ready, choose Mark package prepared.',
   'Short notice means someone booked on check-in day or up to two days before. Once you’ve checked that the room will be ready, choose Mark short notice handled.'
  ],'Still see the guest? They may have both alerts. To undo a click, open Completed actions and choose Reopen package or Reopen short notice. The reservation stays on the calendar.'],
  ['How do I find a reservation?',13,'Guest calendar',[
   'Pick a day the guest will be here. Choose All stays.',
   'In Search stays, type part of their name or their room number.',
   'Check the dates. Arrivals means checking in, Stayovers means staying another night and Departures means checking out.'
  ],'Missing someone? Clear the search and check the dates. If you see Demo reservations, choose View import if available to see the saved list.'],
  ['How do I load the hotel’s reservation list?',12,'Housekeeping',[
   'Save the housekeeping report from WebRezPro to this computer as an Excel or CSV file.',
   'Choose Upload report and pick that file. Check a few names, rooms and dates in the preview.',
   'If they look right, choose Save to calendar. Open Guest calendar and pick a date from the report.'
  ],'A rate type is the name of the deal a guest booked. If an extra is missing, check Manage rate types, then Refresh preview before saving.'],
  ['How do I answer a guest?',7,'Alerts',deskServer?[
   'Find Guest messages & requests. Read the message and check the room.',
   'Choose Reply / update. Type your answer and pick In progress if someone is still working on it.',
   'Choose Send update. When the job is done, change the status to Completed and send the update.'
  ]:[
   'Find Guest messages & requests and choose Details beside a sample message.',
   'Read what the guest needs. For example, they might want extra towels.',
   'Try Save response in the demo. It won’t send a message to a real guest.'
  ],'In the staff app, use Reply / update for messages from a connected phone.'],
  ['What if two guests have the same room?',7,'Alerts',[
   'Check the room number and the nights each guest is staying.',
   'Compare both reservations in WebRezPro. One guest can check out the day another checks in.',
   'If both need the same room overnight, ask the manager to fix the booking in WebRezPro.'
  ],'Clearing a warning here won’t change a booking in WebRezPro or Expedia.'],
  ['How do I remember a birthday or anniversary?',8,'Guests & stays',[
   'Find the guest by name and check you have the right person.',
   'Choose Edit guest, then Add occasion. Enter the event and date.',
   'Choose Save guest. Look under Upcoming occasions as the date gets closer.'
  ],'VIP means the guest has stayed at least four times.',true],
  ['How do I get booking emails?',7,'Alerts',[
   'Under Gmail booking monitor, choose Set up Gmail. This lets GuestDesk look for reservation emails.',
   'Check the sender details, turn on Watch for booking emails and choose Save monitor.',
   'Open Email settings. Check who should get the alerts, turn on Immediate booking alerts and save.'
  ],'Keep GuestDesk running. Check the calendar against WebRezPro until you’ve confirmed your hotel’s emails are being read correctly.',true],
  ['How do I get the weekly email?',0,'Overview',[
   'Find Weekly overview email and choose Email settings.',
   'Enter the address that should receive the report and set up the sending account. Turn on Enable weekly delivery and save.',
   'Choose Preview week to check the plans for Monday through Sunday and any open requests.'
  ],'Leave GuestDesk running on Monday at 7 AM, Weston time.',true]
 ]
 return `<section id="lessons">
 <div class="row"><h2>What do you want to do?</h2><button class="right" onclick="showTour(0)">Replay tour</button></div>
 <p>${deskServer?'Pick a question. You can come back here at any time.':'You’re in the demo. Practice with made-up names and sample reports only.'}</p>
 <input type="search" aria-label="Search tutorials" placeholder="Try “flowers” or “check-in”" value="${esc(helpQuery)}" oninput="filterLessons(this.value)">
 <p id="helpEmpty" role="status" hidden>Try a shorter word, like “room”, or <button onclick="helpQuery='';go(14)">Show all questions</button></p>
 ${lessons.map(([title,page,button,steps,tip,staff],i)=>`
 <details name="lesson" class="card" ${helpOpen===i?'open':''} ontoggle="if(this.open)helpOpen=${i}">
 <summary>${esc(title)}</summary>
 <ol>${steps.map(step=>'<li>'+esc(step)+'</li>').join('')}</ol>
 <p>${esc(tip)}</p>
 ${staff&&!deskServer?'<b>Open the staff app to try this.</b>':`<button class="primary" onclick="filter=0;${i===0?'calendarReset();':''}go(${page})">Open ${button} →</button>`}
 </details>`).join('')}</section>`
}
function filterLessons(value){
 helpQuery=value
 const words=value.toLowerCase().trim().split(/\s+/)
 const rows=[...$('lessons').querySelectorAll('details')]
 for(const row of rows)row.hidden=!words.every(word=>row.textContent.toLowerCase().includes(word))
 $('helpEmpty').hidden=rows.some(row=>!row.hidden)
}
function staffTools(){
 if(tourStep!==null&&(frontOnly||tab!==tourPage))endTour()
 if(tab===14)filterLessons(helpQuery)
 const menu=$('shortcuts')
 menu.hidden=frontOnly
 if(frontOnly){menu.innerHTML='';return}
 menu.innerHTML=`<div class="fast">${[[0,'Today'],[15,'Front desk'],[1,'Inbox'],[13,'Calendar'],[12,'Housekeeping'],[8,'Guests']].map(([i,title])=>`<button class="${tab===i&&(i!==0||cal.from===today()&&cal.to===today())?'selected':''}" onclick="filter=0;${i===0?'calendarReset();':''}go(${i})">${icon(i)}${title}${i===1&&openCount()?' ('+openCount()+')':''}</button>`).join('')}<button onclick="openPortal()">${icon(5)}Guest view</button></div>`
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
  endTour()
  guestPage=0
  activeGuest='Jamie Park'
  activeStayKey=null
  $('msg').hidden=true
  showPortal(0)
 }else{render();window.scrollTo(0,0);offerTour()}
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
