const {chromium}=require('playwright')
const assert=require('node:assert/strict')
const url=require('node:url').pathToFileURL(require('node:path').join(__dirname,'index.html')).href
;(async()=>{
 const b=await chromium.launch({channel:'msedge'})
 try{
  for(const mobile of [false,true]){
   const p=await b.newPage({viewport:mobile?{width:360,height:800}:{width:1200,height:850}})
   p.setDefaultTimeout(4000)
   p.on('pageerror',e=>{throw e})
   const tour=p.locator('#welcomeTour')
   const click=name=>tour.getByRole('button',{name,exact:true}).click()
   await p.goto(url+'#guest')
   await p.waitForSelector('#guestPortal')
   assert(!await tour.isVisible())
   await p.goto(url)
   await tour.waitFor()
   assert(await p.evaluate(()=>document.body.scrollWidth<=innerWidth))
   let chooser=false
   p.on('filechooser',()=>{chooser=true})
   {
    await click('Start tour')
    await p.click('[data-stay-filter="0"]')
    assert(await p.locator('.tourTarget').isVisible())
    await p.locator('.tourTarget').press('Enter')
    await click('Next →')
    await click('Back')
    for(const [section,name] of [['Overview','Arrivals'],['Guest calendar','Packages & notes'],['Alerts','Booked packages'],['Housekeeping','Upload report']]){
     assert((await tour.innerText()).includes(section))
     assert.equal((await p.innerText('nav [aria-current]')).replace(/\s*\d+$/,''),section)
     const target=p.locator('.tourTarget')
     assert((await target.innerText()).includes(name))
     assert.equal(await tour.locator('.primary').count(),0)
     const rect=await target.boundingBox()
     assert(rect.y>=0&&rect.y+rect.height<(await tour.boundingBox()).y)
     await target.click()
     await tour.locator('.primary').waitFor()
     assert.equal(await target.count(),0)
     assert(!chooser)
     await click(section==='Housekeeping'?'Finish tour':'Next →')
    }
   }
   assert(!await tour.isVisible())
   await p.reload()
   await p.waitForSelector('#dateOverview')
   assert(!await tour.isVisible())
   if(mobile)await p.click('#menuToggle button')
   await p.locator('nav button').filter({hasText:'Tutorials'}).click()
   await p.getByText('Replay tour',{exact:true}).click()
   await click('Skip tour')
   assert.equal(await p.locator('.tourTarget').count(),0)
   await p.waitForSelector('#dateOverview')
   assert.equal(await p.locator('[data-stay-filter="1"]').getAttribute('aria-pressed'),'true')
   await p.close()
  }
  console.log('Welcome tour, guest exclusion, skip, finish, reload and replay passed')
 }finally{await b.close()}
})()
