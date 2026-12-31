labels.push('Guests & stays','Campaigns','Insights','Team & settings')
paths.push('M3 21v-4q0-5 6-5t6 5v4M5 6a4 4 0 1 0 8 0a4 4 0 1 0-8 0M17 4q7 3 0 6M18 13q4 1 4 7','M2 10v4l18 6V4zM6 16l2 5','M3 3v18h18M5 16l6-7 4 4 6-9','M3 6h18M3 17h18M8 3v6M16 14v6')
let category=0,frontOnly=false
const channels=['All','Requests','Messaging','Feedback','Forms','Tasks']
const eventNames=['Guest requests','Messages','Task assignments','Low scores','Booking conflicts']
const head=document.createElement('div')
head.id='deskHead'
document.querySelector('header').append(head)
const nowLabel=()=>new Date().toLocaleString()
const names=()=>['Unassigned',...data.desk.staff]
const picks=(items,chosen)=>items.map((x,i)=>'<option value="'+i+'" '+(i===chosen?'selected':'')+'>'+esc(x)+'</option>').join('')
const typeOf=x=>x[1]==='Guest request'?1:x[1]==='Message'?2:x[1]==='Post-stay survey'?3:4
const meta=x=>x[4]??={owner:0,decision:'Pending',events:[],tasks:[],time:nowLabel()}
function prepareDesk(){
 if(!data.desk){
  data.desk={staff:['Manager','Front desk'],invites:[],alerts:eventNames.map(()=>true),subscriptions:[0,0],recipients:['',''],away:false,awayText:'Thanks for your message. Our team will reply when we return.',campaigns:[],contacts:[],extra:[['Late checkout','Request a later departure time.'],['Room upgrade','Ask about a larger room and the rate difference.'],['Special occasion','Ask about a celebration package.']]}
  data.inbox.push(['Jamie Park','Message','Can I leave luggage before check-in?',false])
 }
 data.desk.outbox??=[]
 data.inbox.forEach(meta)
 for(const r of data.stays){
  if(r.contact===undefined){
   const i=data.desk.contacts.length
   const name=['Maya Chen','Jamie Park','Sam Reed','Alex Lee'][i]||'Guest '+r.id
   r.contact=i
   data.desk.contacts.push({name,email:i<4?name.split(' ')[0].toLowerCase()+'@example.com':'',phone:'',consent:false})
  }
 }
}
function finishDesk(){
 if(tab===1)refreshRows()
 if(tab===8)guestRows();if(tab===12)hkDraw()
 if(tab===9)campaignPreview()
 const nav=document.querySelectorAll('nav button')
 nav.forEach((el,i)=>el.style.display=frontOnly&&i!==1?'none':'')
 document.querySelector('aside>button').style.display=frontOnly?'none':''
 document.querySelector('header>button').style.display=frontOnly?'none':''
 head.innerHTML=frontOnly?'<button onclick="frontOnly=false;go(11)">Exit front desk preview</button>':''
}
function inbox(){
 return `<div class="tabs">${channels.map((t,i)=>`<button class="${category===i?'selected':''}" onclick="category=${i};filter=0;render()">${t}</button>`).join('')}</div>
 <div class="toolbar"><input type="search" id="findDesk" placeholder="Search guest or text" aria-label="Search inbox" oninput="refreshRows()"><select aria-label="Status" onchange="filter=+this.value;refreshRows()">${picks(['All statuses','Open','Resolved'],filter)}</select><select id="assigned" aria-label="Assigned to" onchange="refreshRows()">${picks(['All staff',...names()],0)}</select></div>
 <section class="card"><div class="row"><h2>${channels[category]} · <span id="countDesk"></span></h2><button class="right" onclick="newMessage()">New message</button>${!frontOnly?'<button onclick="go(9)">Bulk message</button>':''}</div><div id="deskResults"></div></section>`
}
function refreshRows(){
 $('deskResults').innerHTML=rows()
 $('countDesk').textContent=$('deskResults').querySelectorAll('.conversation').length
}
function rows(limit=Infinity){
 const inDesk=tab===1
 const query=inDesk?$('findDesk').value.toLowerCase():''
 const owner=inDesk?+$('assigned').value-1:-1
 let result=[]
 data.inbox.forEach((x,i)=>{
  const m=meta(x)
  if(inDesk&&category&&category!==5&&category!==typeOf(x))return
  const taskView=inDesk&&category===5
  const records=taskView?m.tasks:[m]
  records.forEach((record,j)=>{
   const done=taskView?record.done:x[3]
   if(inDesk?(filter&&done!==(filter===2))||owner>=0&&owner!==record.owner:done)return
   if(![x[0],x[2],record.title].join(' ').toLowerCase().includes(query))return
   result.push(`<div class="row item conversation"><div><span class="eyebrow">${esc(taskView?'Task':x[1])}</span> <small>· ${esc(names()[record.owner])} · ${done?'Resolved':typeOf(x)===1&&!taskView?m.decision:'Open'}</small><h3>${esc(x[0])}</h3><p>${esc(taskView?record.title:x[2])}</p>${m.tasks.length&&!taskView?'<small>'+m.tasks.filter(t=>!t.done).length+' outstanding tasks</small>':''}</div><button onclick="thread(${i})">Details</button><button onclick="toggleDone(${i},${taskView?j:-1})">${done?'Reopen':'Resolve'}</button></div>`)
  })
 })
 return result.slice(0,limit).join('')||'<p>No matching items.</p>'
}
function toggleDone(i,j){
 const x=data.inbox[i],m=meta(x)
 if(j<0)x[3]=!x[3]
 else {const t=m.tasks[j];t.done=!t.done;if(t.done)t.parts.forEach(p=>p.done=true)}
 logDesk(i,'Status',j<0?(x[3]?'Resolved':'Reopened'):m.tasks[j].title+(m.tasks[j].done?' completed':' reopened'))
 updateDesk()
}
function updateDesk(){if(tab===13){render();return}if(tab===12){save();hkDraw();return}
 save()
 if(tab===1)refreshRows();else render()
}
function logDesk(i,label,text){meta(data.inbox[i]).events.push({label,text,time:nowLabel()});save()}
function thread(i){
 const x=data.inbox[i],m=meta(x)
 box(x[0],`<small>${esc(x[1])} · ${esc(m.time)}</small><div class="thread guest">${esc(x[2])}</div>
 <div class="row"><button onclick="toggleDone(${i},-1);thread(${i})">${x[3]?'Reopen':'Resolve'}</button>${typeOf(x)===1?`<b>${m.decision}</b><button onclick="decide(${i},true)">Approve</button><button onclick="decide(${i},false)">Decline</button>`:''}</div>
 ${requestStay(i)}<label>Assigned to<select onchange="assignDesk(${i},+this.value)">${picks(names(),m.owner)}</select></label>
 <h3>Tasks</h3>${m.tasks.map((t,j)=>`<label class="taskline"><input type="checkbox" ${t.done?'checked':''} onchange="toggleDone(${i},${j});thread(${i})">${esc(t.title)} · ${esc(names()[t.owner])}</label>${t.parts.map((part,k)=>`<label class="taskline" style="margin-left:24px"><input type="checkbox" ${part.done?'checked':''} onchange="subDone(${i},${j},${k})">${esc(part.title)}</label>`).join('')}`).join('')}
 <details><summary>Add task</summary><form onsubmit="event.preventDefault();addTask(${i})">${field('Task','taskName','')}<label>Owner<select id="taskOwner">${picks(names(),m.owner)}</select></label><label>Subtasks · one per line<textarea maxlength="600" id="parts"></textarea></label><button>Create task</button></form></details>
 <div class="item"><h3>Activity</h3>${m.events.map(e=>`<div class="thread ${e.label==='Internal note'?'note':''}"><small>${esc(e.label)} · ${esc(e.time)}</small><br>${esc(e.text)}</div>`).join('')}</div>
 <form onsubmit="event.preventDefault();replyDesk(${i})"><label>Response<select id="via"><option>Guest app + email preview</option><option>SMS preview</option><option>Internal note</option></select></label><button type="button" onclick="suggestDesk(${i})">Suggest draft</button>${field('Text · saved locally only','replyText','',true)}<button class="primary">Save response</button></form>`)
}
function suggestDesk(i){
 const x=data.inbox[i],decision=meta(x).decision
 $('replyText').value='Hi '+x[0].split(' ')[0]+', '+(typeOf(x)===3?(/^[12]\//.test(x[2])?'thank you for letting us know. I’m sorry your stay fell short. May we contact you to learn more?':'thank you for sharing your feedback about your stay at The Saint George Hotel.'):decision==='Approved'?'we’ve approved your request.':decision==='Declined'?'we’re unable to accommodate this request. Can we help with an alternative?':'thanks for reaching out. Our front desk will follow up shortly.')
}
function decide(i,yes){let m=meta(data.inbox[i]);m.decision=yes?'Approved':'Declined';logDesk(i,'Request',m.decision);updateDesk();thread(i)}
function assignDesk(i,n){meta(data.inbox[i]).owner=n;logDesk(i,'Assignment',names()[n]);updateDesk();thread(i)}
function replyDesk(i){if(!$('replyText').value.trim())return;logDesk(i,$('via').value,$('replyText').value);updateDesk();thread(i)}
function addTask(i){
 const x=data.inbox[i]
 meta(x).tasks.push({title:$('taskName').value,owner:+$('taskOwner').value,done:false,parts:$('parts').value.split('\n').filter(s=>s.trim()).map(title=>({title,done:false}))})
 if(data.desk.alerts[2]&&+$('taskOwner').value)queuePreview('Task for '+names()[+$('taskOwner').value],$('taskName').value)
 logDesk(i,'Task created',$('taskName').value+' · '+names()[+$('taskOwner').value]);updateDesk();thread(i)
}
function subDone(i,j,k){const task=meta(data.inbox[i]).tasks[j],p=task.parts[k];p.done=!p.done;if(!p.done)task.done=false;updateDesk();thread(i)}
function queuePreview(title,text){
 data.desk.outbox.unshift({title,text,time:nowLabel()})
 data.desk.outbox.length=Math.min(50,data.desk.outbox.length)
 save()
}
function viewNotifications(){
 box('Notification previews','<p>Last 50 local events. No email or text delivery.</p>'+data.desk.outbox.map(e=>'<div class="item"><b>'+esc(e.title)+'</b><br><small>'+esc(e.time)+'</small><p>'+esc(e.text)+'</p></div>').join('')||'')
}
function recordIncoming(){
 const x=data.inbox[0],d=data.desk
 meta(x)
 const kind=typeOf(x)
 if(kind<=2&&d.alerts[kind-1])queuePreview(eventNames[kind-1],x[0]+' · '+x[2])
 if(kind===3&&d.alerts[3]&&parseInt(x[2])<=2)queuePreview('Low survey score',x[0]+' · '+x[2])
 if(kind>2){
  const idx=kind===3?1:0
  if(d.subscriptions[idx])queuePreview(x[1]+(d.subscriptions[idx]===1?' · Instant':' · Daily digest entry'),'Recipients: Manager'+(d.recipients[idx]?', '+d.recipients[idx]:'')+' · '+x[2])
 }
 if(typeOf(x)===2&&d.away)logDesk(0,'Away reply preview',d.awayText)
}
function newMessage(){box('Simulate incoming message',`<form onsubmit="event.preventDefault();incoming($('senderName').value,'Message',$('guestText').value)">${field('Sample guest','senderName','Jamie Park')}${field('Message','guestText','',true)}<button class="primary">Add to inbox</button></form>`)}
function incoming(name,type,text){
 data.inbox.unshift([name,type,text,false]);meta(data.inbox[0]).stayKey=activeStayKey;recordIncoming();if(guestMode)return guestReceipt(type);filter=1;go(1)
 notify(data.desk.alerts[type==='Message'?1:0]?'New '+type.toLowerCase()+' from '+name:'Saved to inbox')
}
function guestMessage(){box('Message the front desk',`<form onsubmit="event.preventDefault();incoming(activeGuest,'Message',$('guestText').value)">${field('Sample message','guestText','',true)}<button class="primary">Submit to demo inbox</button></form>`)}
function offers(){box('Extras for your stay','<p>Sample offers only. Availability and pricing require hotel confirmation.</p>'+data.desk.extra.map(([title,text],i)=>`<div class="item"><h3>${esc(title)}</h3><p>${esc(text)}</p><button onclick="incoming(activeGuest,'Guest request',data.desk.extra[${i}][0])">Request</button></div>`).join(''))}
function settings(){
 const d=data.desk
 return `<div class="grid"><div class="stack"><section class="card"><h2>Team invitations</h2><p class="muted">Simulated roles only. No account or email is created. Use sample addresses.</p>
 <form onsubmit="event.preventDefault();inviteDesk()"><label>Email<input id="member" required type="email" placeholder="desk@example.com"></label><label>Access<select id="role"><option>Front desk</option><option>Admin</option></select></label><button class="primary">Create test invitation</button></form>
 ${d.invites.map((inv,i)=>`<div class="item"><b>${esc(inv.email)}</b> · ${inv.role}<br>${inv.joined?'Joined demo':`<button onclick="acceptDesk(${i})">Simulate acceptance</button> <button onclick="data.desk.invites.splice(${i},1);render()">Revoke</button>`}</div>`).join('')}
 <p class="item">Admins see all sections. Front desk staff manage the inbox.</p><button onclick="frontOnly=true;filter=0;go(1)">Preview front desk role</button></section>
 <section class="card"><h2>Out of office</h2><p class="muted">New test messages receive this automatic reply in their activity timeline.</p><form onsubmit="event.preventDefault();data.desk.away=$('away').checked;data.desk.awayText=$('awayCopy').value;save();notify('Away settings saved')"><label class="taskline"><input type="checkbox" id="away" ${d.away?'checked':''}>Enable away replies</label>${field('Message','awayCopy',d.awayText,true)}<button>Save away settings</button></form></section></div>
 <div class="stack"><section class="card"><h2>Notifications</h2><button onclick="viewNotifications()">View previews · ${d.outbox.length}</button><p class="muted">Guest requests and Messages control dashboard notifications and the Alerts count. Open items stay on the Alerts page. Other notifications are previews. Manage weekly email in Overview.</p>${eventNames.map((name,i)=>`<label class="taskline"><input type="checkbox" ${d.alerts[i]?'checked':''} onchange="data.desk.alerts[${i}]=this.checked;save()">${name}</label>`).join('')}<label class="taskline"><input type="checkbox" ${data.report?'checked':''} onchange="data.report=this.checked;save()">Daily report · 5:00 am</label><button onclick="go(6)">Preview daily report</button></section>
 <section class="card"><h2>Form subscriptions</h2><form onsubmit="event.preventDefault();subscriptions()">${data.forms.map((x,i)=>`<label>${esc(x[0])}<select id="sub${i}">${picks(['Off','Instant','Daily digest'],d.subscriptions[i])}</select></label><label>Extra recipients · comma separated<input type="email" multiple id="rec${i}" value="${esc(d.recipients[i])}"></label>`).join('')}<button class="primary">Save subscriptions</button></form></section></div></div>`
}
function subscriptions(){data.forms.forEach((x,i)=>{data.desk.subscriptions[i]=+$('sub'+i).value;data.desk.recipients[i]=$('rec'+i).value});save();notify('Report preferences saved')}
function inviteDesk(){
 const email=$('member').value.trim().toLowerCase()
 if(data.desk.invites.some(x=>x.email===email))return notify('Address already invited')
 data.desk.invites.push({email,role:$('role').value,joined:false});render()
}
function acceptDesk(i){const inv=data.desk.invites[i];inv.joined=true;data.desk.staff.push(inv.email);render()}
const audienceNames=['All contacts','Arriving today','In house','Departing today','Past guests','Expedia','Upcoming stays']
function staysFor(i){return data.stays.filter(r=>r.contact===i)}
function audience(n){
 const t=today()
 return data.desk.contacts.map((c,i)=>({c,i})).filter(({c,i})=>c&&(!n||staysFor(i).some(r=>[true,r.start===t,r.start<=t&&r.end>t,r.end===t,r.end<=t,r.source==='Expedia',r.start>t][n])))
}
function people(){return `<div class="card"><div class="row"><h2>Guest directory</h2><button onclick="go(12)">Housekeeping report</button><button class="right" onclick="contact(-1)">＋ Add contact</button><button onclick="matches()">Review duplicates</button></div><div class="row item"><input type="search" id="guestSearch" placeholder="Search guest, room, rate, package or notes" aria-label="Find guests" oninput="guestRows()"><select id="aud" aria-label="Audience" onchange="guestRows()">${picks(audienceNames,0)}</select></div><div id="guestList"></div></div>`}
function guestRows(){
 const q=$('guestSearch').value.toLowerCase()
 $('guestList').innerHTML=audience(+$('aud').value).map(({c,i})=>{
 const stays=staysFor(i)
 if(![c.name,c.email,...stays.map(r=>[r.room,rateText(r),r.notes,data.rates[r.rate-1]?.[2],...hkRequests(r).map(x=>x[2])].join(" "))].join(' ').toLowerCase().includes(q))return ''
 return `<div class="row item"><div><h3>${esc(c.name)}</h3><small>${esc(c.email||'Missing email')} · ${stays.length} stays</small>${stays.map(r=>`<p>Room ${esc(r.room||'unassigned')} · ${nameOf(r)}<br><small>${datesOf(r)} · ${esc(rateText(r))}</small></p>`).join('')}</div><button onclick="contact(${i})">Profile</button></div>`
 }).join('')||'<p>No matching guests.</p>'
}
function contact(i){
 const c=data.desk.contacts[i]||{name:'',email:'',phone:''}
 box('Guest profile',`<form onsubmit="event.preventDefault();storeContact(${i})"><small>Use fictional contact details only.</small>${field('Guest name','gName',c.name)}<label>Email<input id="gEmail" type="email" value="${esc(c.email)}"></label><label>Phone<input id="gPhone" type="tel" value="${esc(c.phone)}"></label><label class="taskline"><input type="checkbox" id="consent" ${c.consent?'checked':''}>Include in demo marketing audience</label><button class="primary">Save profile</button></form>
 ${staysFor(i).map(r=>`<div class="item">${nameOf(r)} · Room ${esc(r.room||'unassigned')}<br>${datesOf(r)}<br>${esc(rateText(r))}<p><button onclick="confirmation(${r.id})">Resend preview</button> <button onclick="guestStay(${r.id})">Guest page</button></p></div>`).join('')}`)
}
function storeContact(i){
 const c={name:$('gName').value.trim(),email:$('gEmail').value.trim().toLowerCase(),phone:$('gPhone').value.trim(),consent:$('consent').checked}
 if(!c.name)return
 if(i<0)data.desk.contacts.push(c);else data.desk.contacts[i]=c
 go(8)
}
function confirmation(id){
 const r=data.stays.find(x=>x.id===id),c=data.desk.contacts[r.contact]
 const [title,subject,body]=data.templates[+(r.source==='Expedia')]
 box(title+' · Preview',letter(0,subject,body,c.name,fmt(r.start)).replace('onclick="visit(0)"','onclick="guestStay('+id+')"'))
}
function guestStay(id){
 const r=data.stays.find(x=>x.id===id)
 activeStayKey=r.uid;activeGuest=data.desk.contacts[r.contact].name
 box('Welcome, '+activeGuest,'<p>'+datesOf(r)+' · Room '+esc(r.room||'unassigned')+'</p>'+phone(0))
}
let activeGuest='Jamie Park'
function matches(){
 const pairs=[]
 for(const a of audience(0))for(const b of audience(0)){
 if(a.i>=b.i)continue
 const phone=a.c.phone.replace(/\D/g,'')
 const reason=a.c.email&&a.c.email===b.c.email?'Email':phone.length>=7&&phone===b.c.phone.replace(/\D/g,'')?'Phone':''
 if(reason)pairs.push(`<div class="item">${reason} match · ${esc(a.c.name)} and ${esc(b.c.name)}<p>Keep the first contact, fill missing fields and move both stay histories. Marketing requires opt-in on both records.</p><button onclick="mergeContacts(${a.i},${b.i})">Merge demo profiles</button></div>`)
 }
 box('Review duplicate contacts',pairs.join('')||'<p>No matching email addresses or phone numbers.</p>')
}
function mergeContacts(i,j){
 const a=data.desk.contacts[i],b=data.desk.contacts[j]
 a.email||=b.email;a.phone||=b.phone;a.consent=a.consent&&b.consent
 staysFor(j).forEach(r=>r.contact=i);data.desk.contacts[j]=null;go(8)
}
function marketing(){
 return `<div class="grid"><section class="card"><h2>Bulk message</h2><p class="muted">Preview or plan a test campaign. No delivery or background jobs.</p><form oninput="campaignPreview()" onsubmit="event.preventDefault();planCampaign()"><label>Channel<select id="channel"><option>Email</option><option>SMS</option></select></label><label>Audience<select id="segment">${picks(audienceNames,0)}</select></label>${field('Message · use {guest} for first name','campaignText','Hi {guest}, explore Weston with our guest guide.',true)}<label>Planned time · optional, local time<input id="planned" type="datetime-local"></label><button class="primary">Save campaign plan</button></form></section><section class="card"><h2>Audience preview</h2><div id="campaignSample"></div><button onclick="go(8)">Manage contacts</button></section></div><section class="card"><h2>Saved plans</h2>${data.desk.campaigns.map((c,i)=>`<div class="item"><b>${c.channel} · ${esc(c.segment)}</b> · ${c.count} eligible at save time<p>${esc(c.text)}</p><small>${esc(c.time||'Draft')} · No delivery</small> <button onclick="data.desk.campaigns.splice(${i},1);render()">Remove</button></div>`).join('')||'<p>No plans yet.</p>'}</section>`
}
function campaignPreview(){
 const list=audience(+$('segment').value),fieldName=$('channel').value==='Email'?'email':'phone'
 const eligible=list.filter(({c})=>c.consent&&c[fieldName])
 const first=eligible[0]?.c.name.split(' ')[0]||'Jamie'
 $('campaignSample').innerHTML=`<p>${eligible.length} of ${list.length} eligible · Requires demo opt-in and ${fieldName}.</p><div class="thread">${esc($('campaignText').value.replaceAll('{guest}',()=>first))}</div><small>${esc(eligible.map(x=>x.c.name).join(', ')||'Example only. No eligible contacts.')}</small><br>`
 return eligible.length
}
function planCampaign(){
 data.desk.campaigns.unshift({channel:$('channel').value,segment:audienceNames[+$('segment').value],text:$('campaignText').value,time:$('planned').value.replace('T',' '),count:campaignPreview()});render();notify('Saved locally · No delivery')
}
function insights(){
 const scores=data.inbox.filter(x=>typeOf(x)===3).map(x=>parseInt(x[2])).filter(x=>x>=1&&x<=5)
 const count=data.inbox.length
 return `<section class="card"><h2>All demo activity</h2><p>Average survey rating · <b>${scores.length?(scores.reduce((a,b)=>a+b,0)/scores.length).toFixed(1)+' / 5':'No ratings'}</b></p><p>${data.runs.filter(r=>r.sent).length} email previews · ${data.runs.filter(r=>!r.sent).length} paused tests · Delivery and bounces unavailable</p></section>
 <div class="grid"><section class="card"><h2>Inbox breakdown</h2>${channels.slice(1,5).map((t,i)=>{
 const list=data.inbox.filter(x=>typeOf(x)===i+1)
 return `<div class="item"><button class="link" onclick="filter=0;category=${i+1};tab=1;render()">${t} · ${list.length} →</button><p>${list.filter(x=>x[3]).length} resolved · ${list.filter(x=>meta(x).events.some(e=>e.label.includes('preview')&&!e.label.startsWith('Away'))).length} with reply previews</p><div class="meter"><div style="width:${100*list.length/(count||1)}%"></div></div></div>`
 }).join('')}</section><section class="card"><h2>Form reports</h2>${data.forms.map((f,i)=>`<div class="item"><b>${esc(f[0])}</b><p>${data.inbox.filter(x=>x[1]===f[0]).length} responses · ${['Off','Instant','Daily digest'][data.desk.subscriptions[i]]}</p></div>`).join('')}<button onclick="go(11)">Manage subscriptions</button><h2 class="item">Data quality</h2><p>${audience(0).filter(x=>!x.c.email).length} contacts missing email · ${data.stays.filter(r=>!r.room).length} unassigned stays</p><button onclick="go(8)">Review guests</button></section></div><details class="card"><summary>Raw local reservation records</summary><pre>${esc(JSON.stringify(data.stays,null,2))}</pre></details>`
}

$('modal').addEventListener('cancel',()=>{activeStayKey=null;activeGuest='Jamie Park'})
