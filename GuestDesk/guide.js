const sights=[
 ['The Farmer’s House Market','415 Main Street','Pick up apple butter or jam at this downtown market. Purchases support job training for people with developmental disabilities.'],
 ['National Silk Art Museum','423 Main Street','Look closely at the pictures. What looks like a brushstroke is woven silk. The collection includes tapestries from France and England.'],
 ['Weston Bend State Park','Weston Bend State Park','For a short outing, head to the accessible Missouri River overlook. For a longer one, follow the three-mile paved trail through the woods.'],
 ['Historic Weston Orchard and Vineyard','18545 Highway H','Check what’s ripe before you go. In picking season, gather your own fruit and stop by the Cider Barn for doughnuts.'],
 ['O’Malley’s 1842 Pub','500 Welt Street','Head underground for an evening in the brewery’s vaulted limestone cellars. Check the music schedule before heading over.'],
 ['Riverwood Winery','22200 State Route 45 N, Rushville, MO','Plan a drive north of Weston for a tasting. Check the winery calendar for live music and special events.']
]
const guideDefaults=[
 ['Your stay','The Saint George Hotel\n500 Main Street, Weston, Missouri\n\nCheck your reservation confirmation for arrival details. Explore nearby stops or read the history of the building you’re staying in.'],
 ['Explore','Start on Main Street, then head out for a river view or an evening of music. Check opening hours and seasonal dates before you go.\n\n'+sights.map(([name,address,text])=>name+'\n'+(name===address?'':address+'\n')+text).join('\n\n')],
 ['History','1845 · A river town hotel\nThe Saint George opened when Weston was a busy Missouri River port. Steamboat captains and tradespeople were among the travelers who stopped here for the night.\n\nA changing river\nFloods in 1858 and 1881 disrupted trade. The river eventually shifted away from Weston, leaving the town without its port. Over the years, the building also housed apartments, a post office and a bank.\n\n1890 · Rebuilding after fire\nThe hotel was rebuilt after a fire in 1890. The Saint George you see on Main Street today is part of that second chapter.\n\n2004 · Guests return\nAfter standing vacant since 1984, the hotel reopened in 2004. A partnership between public and private groups restored the building and brought overnight guests back to the corner of Main Street.']
]
function guideContent(copy){
 const link=(url,text)=>'<a href="'+esc(url)+'" target="_blank" rel="noopener noreferrer">'+esc(text)+'</a>'
 const map=address=>link('https://www.google.com/maps/dir/?api=1&destination='+encodeURIComponent(address+(address.includes(', MO')?'':', Weston, MO')),'Get directions ↗')
 return copy.split(/\n\n+/).map(block=>{
  const [heading,...lines]=block.split('\n')
  if(!lines.length)return '<p>'+esc(block)+'</p>'
  const place=sights.find(([name,address])=>name===heading&&(name===address||lines[0]===address))
  let extra=''
  if(place)extra=map(place[1])
  if(heading==='The Saint George Hotel'&&lines[0].startsWith('500 Main Street'))extra=map('500 Main Street')
  if(heading==='Riverwood Winery')extra+=' '+link('https://riverwoodwinery.com/directions','Tasting room ↗')
  if(heading==='National Silk Art Museum')extra+=' '+link('https://nationalsilkartmuseum.com/','Museum ↗')
  if(heading==='Weston Bend State Park')extra+=' '+link('https://mostateparks.com/park/weston-bend-state-park','Park info ↗')
  if(heading==='2004 · Guests return')extra=link('https://www.achp.gov/preserve-america/community/weston-missouri','Weston history ↗')
  return '<section class="stop"><h3>'+esc(heading)+'</h3><p>'+esc(lines.join('\n'))+'</p>'+extra+'</section>'
 }).join('')+(copy.includes('O’Malley’s 1842 Pub')?link('https://www.westonmo.com/play','Weston visitor guide ↗'):'')
}
