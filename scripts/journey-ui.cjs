// In a fresh playtest account capture a real reward feed and socket interaction.
const {chromium}=require(process.env.PLAYWRIGHT_CORE||'playwright-core')
const assert=require('node:assert/strict'),fs=require('node:fs'),dir=process.argv[2]?'.tools/journey/public-check':'.tools/journey'
fs.mkdirSync(dir,{recursive:true})
;(async()=>{
 const b=await chromium.launch({channel:'msedge'})
 try{
 const page=await b.newPage({viewport:{width:390,height:844},deviceScaleFactor:2,hasTouch:true})
 const errors=[];page.on('pageerror',e=>errors.push(e.message))
  page.setDefaultTimeout(35000)
 const snap=async (selector,name)=>{const el=page.locator(selector).first();await el.waitFor();await el.screenshot({path:`${dir}/${name}.jpg`,quality:96})}
 const tap=t=>page.getByText(t,{exact:true}).filter({visible:true}).first().tap()
 await page.goto(process.argv[2]||'http://127.0.0.1:2063/');await page.locator('button.gate').tap();await tap('探索');await snap('.realm-map','map');await tap('青萝林')
 await page.getByRole('button',{name:/开始挂机/}).first().tap();await page.getByRole('button',{name:/确认并开始挂机/}).first().tap()
 const mode=page.locator('.rage-head button').first()
 for(const name of ['智能释放','全力输出','仅限首领','手动释放']){assert((await mode.innerText()).includes(name));await mode.tap()}
 const feed=page.locator('.harvest').first()
 await feed.getByText('回响',{exact:true}).waitFor({timeout:98000});await snap('.harvest','harvest');await feed.getByText('回响',{exact:true}).tap();await feed.locator('p').waitFor()
 console.log(await feed.innerText());await feed.getByText('全部明细').tap();await tap('停止挂机')
  const summary=page.locator('.idle-summary-section .harvest').first()
  await summary.getByText('本次收获',{exact:false}).waitFor()
  await summary.getByText('全部明细').tap()
  await summary.getByText('回响',{exact:true}).waitFor()
  console.log('Settlement:',await summary.innerText())
 await page.getByRole('button',{name:/万法宝珠/}).first().click()
 const a=page.locator('dialog.atlas');await a.locator('.slots button').filter({hasText:'回锋'}).tap();await snap('.atlas','slot0')
 await a.locator('.thread button').nth(1).tap();await snap('.atlas','slot1')
 await a.locator('.grid button').filter({hasText:'回响'}).first().tap();await snap('.atlas','slot2');await tap('连入当前技能');await snap('.atlas','slot3')
 assert.equal(await a.locator('.thread button').nth(1).innerText(),'回响');assert.deepEqual(errors,[])
 }finally{await b.close()}
})()
