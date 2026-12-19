const importFields=[
 ['Room','room|room no|room number|unit|unit no|unit number|unit name|room name|room unit|suite'],
 ['Rate type','rate type|rate code|rate type code|rate plan|rate name|rate type name|rate plan code|rate plan name|rate types|rate'],
 ['Reservation notes','reservation notes|reservation note|res notes|notes|booking notes|housekeeping notes|comments|guest notes|reservation comments'],
 ['Package','package|packages|package name|package type|add ons|extras|amenities'],
 ['Arrival','arrival|check in|arrival date|check in date|arrive|checkin'],
 ['Departure','departure|check out|departure date|check out date|depart|checkout'],
 ['Status','status|booking status|reservation status|stay status|guest status'],
 ['Reservation ID','reservation id|reservation number|reservation no|confirmation number|confirmation no|booking id|folio'],
 ['Guest name','guest name|primary guest|guest|name|full name|reservation name|registered guest'],
 ['First name','first name|guest first name|given name'],
 ['Last name','last name|guest last name|surname'],
 ['Room type','room type|unit type|accommodation|accommodation type|room category'],
 ['Guests','guests|guest count|number of guests|party size|occupants|pax'],
 ['Adults','adults|adult count'],
 ['Children','children|kids|child count'],
 ['Daily notes','daily notes|daily note|day notes'],
 ['Guest requests','guest requests|guest request|special requests|special request'],
 ['Special occasions','special occasions|special occasion|occasion|occasions'],
 ['Guest ID','guest id|guest number|customer id|profile id'],
 ['Email','email|email address|guest email|e mail|guest email address'],
 ['City','city|home city|guest city|town'],
 ['State or province','state|province|state province|region|guest state'],
 ['Country','country|guest country'],
 ['Postal code','zip|zipcode|zip code|postal code'],
 ['Occasion date','occasion date|special occasion date'],
 ['Birthday','birthday|birth date|date of birth|dob'],
 ['Anniversary','anniversary|anniversary date|wedding anniversary'],
 ['Booking date','booking date|date booked|booked on|booked date|booked|reservation date|reservation created|reservation created date|reservation creation date|date created|created date|created on|created at|date made|date reserved|booking created|booking created date|booking creation date|booking date time|reservation made|reservation made on|reserved on|date reservation made|booked at|created|reservation booked date|reservation date created|booking created at|booking timestamp']
]
let inactiveRows=[]
let calendarImport=[]
let workbook=null,tableRows=[],pendingRows=[],prep=null,importSerial=0
const cleanCell=s=>String(s??'').trim()
const cleanKey=s=>cleanCell(s).toLowerCase().replace(/[^a-z0-9]+/g,' ').trim()
function importPanel(){
 return `<section id="importPanel" class="card hkControls"><div class="row"><div><h2>WebRezPro report</h2><small>CSV, TSV, XLS or XLSX · One reservation per row · Up to 8 MB</small></div>${prep?'':'<button onclick="sampleImport()">Try sample</button>'}
 <button id="chooseReport" class="primary right" onclick="$('uploadReport').click()">Upload report</button><input hidden type="file" style="display:none" id="uploadReport" accept=".csv,.tsv,.xlsx,.xls" onchange="readReport(this.files[0]);this.value=''"></div>
 <p class="muted">Save once to keep mapped reservations, packages, notes and daily checks locally. The original file is not stored. Use test data only. <a href="sample-housekeeping.csv" download>Sample CSV</a></p>
 <div id="fileStatus" role="status"></div><div id="mapping"></div></section>`
}
function releaseFile(){
 calendarImport=[];importSerial++;workbook=null;tableRows=[];pendingRows=[]
 if($('mapping')){$('mapping').innerHTML='';$('fileStatus').textContent=''}
}
function importError(message){$('fileStatus').textContent=message}
async function readReport(file){
 if(!file)return
 releaseFile()
 const ticket=importSerial
 try{
  if(!/\.(csv|tsv|xlsx?)$/i.test(file.name)||file.size>8388608||!file.size)throw Error()
  importError('Reading report…')
  const bytes=new Uint8Array(await file.arrayBuffer())
  if(ticket!==importSerial||!$('mapping'))return
  const textFile=/\.(csv|tsv)$/i.test(file.name)
  let input=bytes
  if(textFile){
   try{input=new TextDecoder(bytes[0]===255?'utf-16le':'utf-8',{fatal:true}).decode(bytes)}catch{input=new TextDecoder('windows-1252').decode(bytes)}
  }
  workbook=XLSX.read(input,{type:textFile?'string':'array',raw:true,cellHTML:false,cellFormula:false,sheetRows:2002})
  $('mapping').innerHTML=`<div class="hkFilters"><label>Worksheet<select id="sheetPick" onchange="selectSheet()">${picks(workbook.SheetNames,0)}</select></label><label>Header row<input type="number" min="1" id="firstRow" onchange="mapFields()"></label><label>Service date<input type="date" id="serviceDay" value="${$('hkDay')?.value||prep?.day||today()}" onchange="previewReport()"></label><label>Date format<select id="dateOrder" onchange="previewReport()"><option>Month/day/year</option><option>Day/month/year</option></select></label></div><details id="advancedCols"><summary>Check or change column matches</summary><div id="columns"></div></details><div id="previewReport"></div><button onclick="releaseFile()">Cancel upload</button>`
  selectSheet()
 }catch{releaseFile();importError('Could not read the report. Choose a nonempty CSV, TSV, XLS or XLSX under 8 MB without a password.')}
}
function selectSheet(){
 const ws=workbook.Sheets[workbook.SheetNames[+$('sheetPick').value]]
 $('previewReport').innerHTML=$('columns').innerHTML=''
 pendingRows=[]
 const range=XLSX.utils.decode_range(ws['!fullref']||ws['!ref']||'A1')
 if(range.e.r>2000||range.e.c>149){importError('Export a smaller sheet with up to 2,001 rows and 150 columns.');return}
 tableRows=XLSX.utils.sheet_to_json(ws,{header:1,defval:'',raw:false,blankrows:true,range:0}).map(row=>row.map(cleanCell))
 const scores=tableRows.map(row=>importFields.reduce((n,[,keys])=>n+Number(row.some(c=>keys.split('|').includes(cleanKey(c)))),0))
 $('firstRow').max=tableRows.length
 $('firstRow').value=scores.indexOf(Math.max(...scores))+1
 mapFields()
}
function mapFields(){
 pendingRows=[]
 $('columns').innerHTML=$('previewReport').innerHTML=''
 $('advancedCols').open=true
 const head=tableRows[+$('firstRow').value-1]
 if(!head?.length){importError('Choose a header row with column names.');return}
 importError('Check the service date and preview below. Change the column matches if anything is missing.')
 $('columns').innerHTML='<div class="hkFilters">'+importFields.map(([title,keys],i)=>{
  const idx=keys.split('|').map(k=>head.findIndex(h=>cleanKey(h)===k)).find(n=>n>=0)??-1
  return `<label>${title}<select id="col${i}" onchange="previewReport()">${picks(['Skip',...head.map((h,j)=>XLSX.utils.encode_col(j)+' · '+h.slice(0,65))],idx+1)}</select></label>`
 }).join('')+'</div>'
 $('advancedCols').open=!$('col0').selectedIndex||!$('col1').selectedIndex||!$('col2').selectedIndex
 previewReport()
}
function reportDate(v){
 if(!v)return ''
 let a=v.match(/^(\d{4})[-\/](\d\d?)[-\/](\d\d?)(?:\s.*)?$/)
 let y,m,d
 if(a)[,y,m,d]=a
 else{
  a=v.match(/^(\d\d?)[-\/](\d\d?)[-\/](\d{2}|\d{4})(?:\s.*)?$/)
  if(!a)return '?'
  ;[,m,d,y]=a
  if($('dateOrder').selectedIndex)[m,d]=[d,m]
  if(y.length===2)y='20'+y
 }
 const s=y+'-'+m.padStart(2,'0')+'-'+d.padStart(2,'0')
 return !isNaN(Date.parse(s))&&add(s,0)===s?s:'?'
}
function annualField(value){
 const d=reportDate(/^\d{1,2}[/-]\d{1,2}$/.test(value)?value+'/2000':value)
 return d&&d!=='?'?'2000'+d.slice(4):''
}
function rateMatch(rate){
 const key=cleanCell(rate).toLowerCase()
 if(!key)return null
 const code=data.rates.find(r=>r[0].toLowerCase()===key)
 const matches=data.rates.filter(r=>r[1].toLowerCase()===key)
 return code||(matches.length===1?matches[0]:null)
}
function previewReport(){
 inactiveRows=[]
 calendarImport=[]
 pendingRows=[]
 const area=$('previewReport'),day=$('serviceDay').value
 if(!$('col0'))return
 const cols=importFields.map((_,i)=>+$('col'+i).value-1),used=cols.filter(n=>n>=0)
 if(!day||cols[0]<0||cols.slice(1).every(n=>n<0)||new Set(used).size!==used.length){
  area.textContent='Select a date, a room column and at least one other reservation field. Use each column once.';return
 }
 const excluded=[],unknown=new Set(),seen=new Set()
 tableRows.slice(+$('firstRow').value).forEach((row,j)=>{
  const cells=cols.map(c=>row[c]||''),[room,rate,notes,pkg,arrival,departure,status,id,full,first,last,unitType,partySize,adults,children,daily,request,occasion,guestId,email,city,region,country,postal,occasionDate,birthday,anniversary,bookedRaw]=cells
  if(!cells.some(Boolean))return
  const number=+$('firstRow').value+j+1,start=reportDate(arrival),end=reportDate(departure)
  const omit=reason=>excluded.push('Row '+number+' · '+reason)
  if((!room&&!full&&!first&&!last&&!id)||/^(grand )?(sub)?total(s)?\b/i.test(room))return omit('No room or summary row')
  if(/cancel|no[ -]?show|void/i.test(status)){
   if(id&&prep?.calendar.some(r=>r.id===id&&r.room===room)){
    inactiveRows.push({room,id})
    return omit('Inactive · remove saved reservation '+id+' for room '+room)
   }
   return omit('Inactive · no matching saved ID and room')
  }
  if(start==='?'||end==='?'||start&&end&&start>end)return omit('Check dates: '+arrival+' – '+departure)

  const signature=JSON.stringify(cells)
  if(seen.has(signature))return omit('Identical mapped values, verify duplicate')
  seen.add(signature)
  const match=rateMatch(rate)
  if(rate&&!match)unknown.add(rate)
  const included=match?.[2]||''
  const hint=data.rates.filter(r=>r[2]&&notes.toLowerCase().includes(r[2].toLowerCase())).map(r=>r[2])
  const state=end===day||/depart|check[ -]?out/i.test(status)?'Departure':start===day||/arrival|arriving/i.test(status)?'Arrival':start&&day>start||/stay[ -]?over|in[ -]?house/i.test(status)?'Stayover':'Verify timing'
  const task=[...new Set([included,pkg].filter(v=>v&&!/^(none|n\/a|no package|0|-)$/i.test(v.trim())))].join(' + ')
  const booked=reportDate(bookedRaw.replace(/^(\d{4}-\d\d-\d\d)T/,'$1 '))
  const record={service:day,booked:booked==='?'?'':booked,guestId,email,city,region,country,postal,occasionDate:annualField(occasionDate),birthday:annualField(birthday),anniversary:annualField(anniversary),daily,request,occasion,checked:[],guest:full||[first,last].filter(Boolean).join(" "),unitType,partySize:partySize||[adults&&adults+(adults==="1"?" adult":" adults"),children&&children!=="0"&&children+(children==="1"?" child":" children")].filter(Boolean).join(", "),start,end,room,rate,notes,pkg,arrival,departure,status,id,state,task,hint,number,unmapped:!match,review:!!(daily||request||occasion||notes||!match||pkg||state!=='Arrival'),done:false}
  calendarImport.push(record)
  if(start&&end&&(day<start||day>end))return omit("Outside selected day")
  pendingRows.push(record)
 })
 pendingRows.sort((a,b)=>a.room.localeCompare(b.room,'en',{numeric:true}))
 area.innerHTML=`<p class="muted">${[0,1,2].map(k=>importFields[k][0]+': '+esc($('col'+k).selectedOptions[0].textContent)).join(' · ')}</p><h3>Preview · ${pendingRows.length} rows for ${fmt(day)}</h3>
 ${calendarImport.some(r=>r.start&&(!r.booked||r.booked>r.start))?'<p class="danger">Some booking dates are missing, invalid or after check-in. Check the Booking date column for short-notice alerts.</p>':''}
 ${unknown.size?'<p class="danger">Unmapped rates: '+esc([...unknown].join(', '))+'. Use Manage rate types to define their packages, then refresh this preview.</p>':''}
 ${excluded.length?`<details><summary>${excluded.length} excluded from this day · Review reasons</summary>${excluded.map(x=>'<p>'+esc(x)+'</p>').join('')}</details>`:''}
 <p class="muted">The staff app saves mapped guest details and annual dates in Guests &amp; stays. Check column matches before saving. Email opt-in is separate.</p><div class="reportScroll">${pendingRows.map(r=>`<div class="item"><b>Room ${esc(r.room||"unassigned")} · ${esc(r.rate||'No rate')} · ${r.state}</b><p>${esc(r.task||(r.unmapped?'Verify rate':'No included package'))}</p><p class="rawNote">${esc(r.notes)}</p>${extraNotes(r)}</div>`).join('')}</div>
 <div class="row">${prep&&calendarImport.length?importOptions():''}<button onclick="previewReport()">Refresh preview</button><button onclick="rateList()">Manage rate types</button>${storageReady&&(calendarImport.length||inactiveRows.length)?'<button class="primary" id="saveImport" onclick="useReport()">Save to calendar</button>':''}</div>
 <small>${inactiveRows.length?inactiveRows.length+" matching inactive rows will be removed. ":""}Save all ${calendarImport.length} valid rows across all dates. Rows without both dates appear only on the service day.</small>`
}
function prepView(){
 return `<div class="card hkControls"><div class="row"><h2>Package preparation</h2><label>Day to prepare<input type="date" id="prepDay" value="${prep.day}" onchange="if(this.value){setPrepDate(this.value);render()}"></label><button onclick="calendarReset(prep.day);go(13)">Guest calendar</button><button class="right" onclick="window.print()">Print list</button><button onclick="clearPrep()">Clear report</button></div>
 ${savedSummary()}<p class="muted">Packages come from exact rate matches or the package column. Check notes for changes and cancellations. Confirm timing for departures and stayovers.</p>
 <div class="toolbar item"><input type="search" id="prepQuery" placeholder="Room, rate, package or note" aria-label="Search prep list" oninput="drawPrep()"><select aria-label="Preparation filter" id="prepFilter" onchange="drawPrep()"><option>All rooms</option><option>Packages & notes</option><option>Needs review</option><option>Outstanding</option><option>Completed</option></select><select aria-label="Rate type" id="prepRate" onchange="drawPrep()">${picks(['All rates',...new Set(prep.rows.map(r=>r.rate||'No rate'))],0)}</select></div></div><section id="hkResults" class="card"></section>`
}
function drawPrep(){
 const q=$('prepQuery').value.toLowerCase().trim(),filter=$('prepFilter').selectedIndex,rate=$('prepRate')
 const visible=prep.rows.map((r,i)=>({r,i})).filter(({r})=>(!rate.selectedIndex||rate.selectedOptions[0].textContent===(r.rate||'No rate'))&&[true,!!(r.task||r.notes||r.daily||r.request||r.occasion),r.review&&!r.done,!r.done,r.done][filter]&&[r.room,r.rate,r.task,r.notes,r.daily,r.request,r.occasion,r.id].join(' ').toLowerCase().includes(q))
 $('hkResults').innerHTML=`<div class="eyebrow">The Saint George Hotel · Saved calendar</div><h2>Housekeeping · ${fmt(prep.day)}</h2><progress aria-label="Completed rooms" max="${prep.rows.length}" value="${prep.rows.filter(r=>r.done).length}"></progress><small>${prep.rows.filter(r=>r.done).length} of ${prep.rows.length} completed overall</small><p>${visible.length} of ${prep.rows.length} rows · ${visible.filter(x=>x.r.task).length} with packages · ${visible.filter(x=>x.r.review&&!x.r.done).length} to review · ${visible.filter(x=>x.r.done).length} completed</p>
 ${visible.map(({r,i})=>`<article class="hkRow item"><div><span class="pill">${r.state}</span><h2>Room ${esc(r.room||"unassigned")}</h2><small>${esc(r.guest||'Guest name missing')} · ${esc(r.rate||'No rate')} · ${r.gmail?'Gmail':'Row '+r.number}</small>${r.unmapped?'<p class="danger">Unmapped rate</p>':''}</div><div><b>${esc(r.task||'No package mapped')}</b>${packageReady(r,r.task)?'<p class="pill green">Package prepared</p>':''}${r.hint?.length?'<p>Note mentions · '+esc(r.hint.join(', '))+'</p>':''}<p class="danger">${r.review&&!r.done?'Verify before setup':''}</p></div><div><b>Reservation notes</b><p>${esc(r.notes||'—')}</p>${extraNotes(r)}</div><label class="taskline"><input type="checkbox" ${r.done?'checked':''} onchange="markPrep(${i},this)">${r.done?'Completed':'Mark done'}</label></article>`).join('')||'<p>No matching rooms.</p>'}`
}
function sampleImport(){
 const d=today()
 const rows=[
  ['Reservation ID','Guest Name','Room','Room Type','Guests','Arrival','Departure','Rate Type','Reservation Notes','Package'],
  ['DEMO-101','Alex Sample','104','King','2',d,add(d,2),'ROM','Extra pillows',''],
  ['DEMO-102','Sam Sample','108','Suite','2',d,add(d,1),'CELEB','Leave birthday card on desk',''],
  ['DEMO-103','Taylor Example','112','Double queen','3',add(d,1),add(d,4),'ROOM','Check arrival time','Welcome basket'],
  ['DEMO-104','Drew Example','115','King','1',d,add(d,3),'UNKNOWN','Ask front desk about package','']
 ]
 return readReport(new File([rows.map(row=>row.join(',')).join('\n')],'sample.csv'))
}
function extraNotes(r){
 return [['Daily notes',r.daily],['Guest requests',r.request],['Special occasions',r.occasion]].map(([name,val])=>val?'<p><b>'+name+'</b> · '+esc(val)+'</p>':'').join('')
}
