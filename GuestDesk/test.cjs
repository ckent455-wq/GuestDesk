const {chromium}=require('playwright'),assert=require('node:assert')
;(async()=>{const b=await chromium.launch({channel:'msedge'});try{let p=await b.newPage({viewport:{width:1360,height:900}});p.setDefaultTimeout(2000);p.on('pageerror',e=>{throw e});await p.goto(require('url').pathToFileURL(process.cwd()+'/GuestDesk/index.html').href)
await p.waitForSelector('header .hotel-logo')
for(const [i,selector] of [[0,'header'],[3,'.letter'],[5,'.phone'],[6,'.card']]){
 await p.evaluate(n=>go(n),i)
 for(let j=0;j<(i===3?3:1);j++){
 if(i===3)await p.selectOption('#view select',String(j))
 await p.locator(selector+' .hotel-logo').evaluate(async img=>{await img.decode();if(img.naturalWidth!==889)throw Error('Logo missing')})
 }
}
await p.evaluate(()=>go(0))
await p.screenshot({path:'GuestDesk/overview.png'})
const click=t=>p.getByText(t,{exact:true}).first().click(), nav=async i=>{if(!await p.locator('nav').isVisible())await p.click('#menuToggle button');await p.locator('nav button').nth(i).click()}
await click('Review alerts →')
assert.equal(await p.locator('.alert').count(),1)
await p.locator('#view summary').filter({hasText:'Test an email'}).click();await click('Check email');assert.match(await p.innerText('#result'),/SMS preview/);await click('Check email');assert.match(await p.innerText('#result'),/Duplicate/)
await click('Review stay');await p.fill('#end',await p.evaluate(()=>data.stays[1].start));await click('Save demo stay')
assert.equal(await p.locator('.alert').count(),0)
await p.reload();assert.equal(await p.innerText('#warning'),'')
await nav(7);await click('Simulate Expedia booking');assert.equal(await p.locator('.alert').count(),1)
await click('＋ Add stay');await click('Save demo stay');assert.equal(await p.locator('#list .item').count(),6)
await click('Remove');await click('Remove stay');assert.equal(await p.locator('#list .item').count(),5)
assert.deepEqual(await p.evaluate(()=>[26,27].map(n=>conflicts(Array.from({length:n},(_,id)=>({...data.stays[0],room:0,id})),today()).length)),[0,1])
await nav(0)
await p.click('header button');await click('Run test →');await click('Open guest page →');await click('Request service');await p.fill('#answer','Two pillows');await click('Submit to demo inbox');await click('Resolve');await p.reload();assert(await p.evaluate(()=>data.inbox[0][3]))
await nav(2);await click('Pause');await click('Test');await click('Run test →');assert.equal(await p.innerText('#heading'),'Workflow paused');await p.keyboard.press('Escape')
await nav(4);await p.selectOption('#view select','1');await click('Try saved form');await p.fill('#answer','great');await click('Submit to demo inbox')
assert.equal(await p.evaluate(()=>data.inbox[0][2]),'5/5 · great');await p.setViewportSize({width:360,height:800});for(let i=0;i<8;i++){await nav(i);console.log(i,await p.evaluate(()=>document.body.scrollWidth))}
}finally{await b.close()}})()
