// Run against Vite --mode playtest --port 2063 in an isolated browser context.
const {chromium}=require(process.env.PLAYWRIGHT_CORE || 'playwright-core')
const fs=require('node:fs')
const journey=process.argv[2]==='journey'
const out=journey?'.tools/journey':'.tools/breakthrough'
fs.mkdirSync(out,{recursive:true})
;(async()=>{
 const browser=await chromium.launch({channel:'msedge'})
 try {
 const page=await browser.newPage({viewport:{width:540,height:960},deviceScaleFactor:1})
 if(journey)await page.routeWebSocket('**/*',()=>{}) // keep Vite hot reload out of the recording
 page.on('pageerror',err=>console.error(err.message))
 await page.goto('http://127.0.0.1:2063/',{waitUntil:'domcontentloaded'})
 await page.locator('button.gate').click()
 await page.getByText('探索',{exact:true}).filter({visible:true}).first().waitFor()
 const c=await page.context().newCDPSession(page)
 const snap=async key=>{const {data}=await c.send('Page.captureScreenshot',{format:'jpeg',quality:96,optimizeForSpeed:true});fs.writeFileSync(`${out}/${key}.jpg`,Buffer.from(data,'base64'))}
 await page.evaluate(async()=>{
   const app=document.querySelector('#app').__vue_app__,store=app.config.globalProperties.$pinia._s.get('player')
   const {maxHero}=await import('/src/utils/devPerfectSave.js')
   const {gems,attachBook}=await import('/src/plugins/orbit.js')
   const {syncHeroSkills}=await import('/src/plugins/heroProgression.js')
   store.fxQuality='high';store.dynamicPortrait=true;store.bossKillAnimation=true
   store.orbBook.wins=150
   for(const g of gems){store.orbBook.ranks[g.id]=1;store.orbBook.counts[g.id]=1}
   for(const [i,m] of store.sectMembers.entries()){
     maxHero(m,i);m.heroSkin=0;attachBook(m,store.orbBook);syncHeroSkills(m,9)
   }
   window.playerStore=store
 })
 if(process.argv[2]==='gear'){
   const click=t=>page.getByText(t,{exact:true}).filter({visible:true}).first().click()
   await click('探索');await click('青萝林');await page.getByRole('button',{name:/万法宝珠/}).first().click()
   const a=page.locator('dialog.atlas')
   await a.locator('.grid button').filter({hasText:'御剑术'}).first().click();await click('装入当前槽');await click('辅助')
   for(const [i,n] of ['回响','多重投射','破甲','聚锋','灼炎'].entries()){
     await a.locator('.grid button').filter({hasText:n}).first().click();await click('连入当前技能');await a.evaluate(el=>el.scrollTop=0);await snap('link'+i)
   }
   await click('经脉');await a.locator('input').fill('御剑仙尊 · 升华');await a.locator('button').filter({hasText:'点亮路径'}).first().click();await a.locator('input').fill('');await click('归位');await snap('stars')
   await a.getByText('返回').click();await click('宗门');await page.getByRole('button',{name:'装备',exact:true}).first().click()
   const grid=page.locator('.equip-grid').first();await grid.scrollIntoViewIfNeeded();await grid.screenshot({path:`${out}/gear.jpg`,quality:98});console.log(await grid.innerText())
   await page.getByRole('button',{name:'队伍',exact:true}).first().click();await page.locator('.team-card').first().getByText('详情').click()
   await page.locator('.detail-equip-slot .detail-enhance-btn').first().click();await page.waitForTimeout(700);await snap('forge');console.log(await page.evaluate(()=>document.body.innerText.slice(-400)));return
 }
 const info=await page.evaluate(async journey=>{
   const app=document.querySelector('#app').__vue_app__
   const src=await (await fetch('/src/components/BattleStage.vue')).text()
   const {h,render,reactive,nextTick}=await import(src.match(/from "([^"\n]*\/vue.js\?v=[^"\n]+)"/)[1])
   const Stage=(await import('/src/components/BattleStage.vue')).default
   const {createMemberCombatEntity,createBossEnemy,useIdleSystem}=await import('/src/composables/useIdleSystem.js')
   const {zones}=await import('/src/plugins/zones.js'),idle=useIdleSystem(),zone=zones.at(-1)
   const area=idle.buildEffectiveZone(zone,idle.getZoneDifficulty(zone,'tiandao'),true)
   const {warmBattleFx}=await import('/src/effects/meleeFx.js')
   const root=document.body.appendChild(document.createElement('div'));root.id='broadcast'
   document.querySelector('#app').style.display='none'
   const data=[]
   let seed=19423
   Math.random=()=>((seed=seed*16807%2147483647)/2147483647)
   const store=playerStore
   if(journey){
     const {createHeroRoster}=await import('/src/plugins/heroProgression.js')
     const {generateZoneEnemy}=await import('/src/composables/useIdleSystem.js')
     const {battleControls}=await import('/src/plugins/battleControls.js')
     const early=idle.buildEffectiveZone(zones[0],idle.getZoneDifficulty(zones[0],'xiongxian'),false)
     const rookie=createHeroRoster()
     function build(i,skills,loadout){
       const m=JSON.parse(JSON.stringify(store.sectMembers[i]))
       m.equippedPet=null
       for(const [slot,eq] of Object.entries(m.equippedArtifacts)){
         if(!loadout.includes(slot))delete m.equippedArtifacts[slot]
         eq.runes=[]
       }
       m.equippedSkills=skills.map(n=>m.skills.find(s=>s.name===n).id)
       m.orbit.links={}
       for(const id of m.equippedSkills)m.orbit.links[id]=['link:7','link:0','link:1','link:5','link:38']
       return m
     }
     const team=[build(0,['点寒','照影','回锋','穿霜','横霜'],['head','legs','hands','shoulder']),build(2,['回春引','护脉','续脉散'],['body','feet']),build(3,['立山','叩关','横关'],['body','feet','legs'])]
     const storm=[build(1,['朱签','飞烛','百灯焚','流霞火书','万灯照劫'],['head','feet']),build(4,['落枢','照星'],['body','feet']),build(0,['御剑术','霜花落','剑雨','天河断','万剑诀'],['body','feet'])]
     for(const [key,members] of [['first',[rookie[0],rookie[2],rookie[3]]],['final',team],['fusion',storm]]){
       for(let attempt=0;attempt<180;attempt++){
       seed=key==='first'?937:31297+attempt*3803
       const start=data.length
       const players=members.map(m=>createMemberCombatEntity(m,{memberId:m.id}))
       store.skillChains=Object.fromEntries(members.filter(m=>m.equippedSkills.length===5).map(m=>[m.id,m.equippedSkills]))
       const pack=key==='first'?generateZoneEnemy(early,1,'xiongxian',false):null
       const enemy=pack?.mainEnemy||createBossEnemy(area.bosses[key==='final'?0:2],area)
       const enemies=pack?.enemies||[enemy]
       const enc=reactive({enemy,players,enemies,round:0,zoneName:key==='first'?early.name:area.name,combatLog:[],combatStats:{},inProgress:true})
       battleControls.rageMode='手动释放'
       if(key==='final')enc.players[0].currentHealth=Math.floor(enc.players[0].stats.maxHealth*.55)
       for(let j=0;j<(key==='fusion'?1:2);j++){
         if(j && key==='final')enc.players[0].rage.queued=true
         const result=await idle.executeRound(key==='first'?early:area,{encounter:enc,idleSpeed:1})
         const packet=enc.presentation
         const copy=JSON.parse(JSON.stringify({players:enc.players,enemies:enc.enemies,round:enc.round,zoneName:enc.zoneName,combatLog:[],combatStats:{},inProgress:true}))
         copy.enemy=copy.enemies[0];copy.presentation=null
         const {makeBattleBeats}=await import('/src/plugins/battlePresentation.js')
         packet.idleSteps=makeBattleBeats(packet.events).map(e=>e.kind==='followup'?135:e.kind==='dot'?140:e.chainIndex?435:key==='first'?990:700)
         data.push({key:key+j,enc:reactive(copy),packet})
         if(result.finished)break
       }
       const hits=data[start].packet.events.filter(e=>e.hpLost>0)
       if(key==='first' || (key==='final' ? hits.some(e=>e.skillName==='霜痕归锋·弱点') && hits.filter(e=>e.chainIndex).length===5 && data[start+1]?.packet.events.some(e=>e.ultimate && e.hpLost>0) : hits.filter(e=>e.chainIndex).length>=9 && hits.some(e=>e.skillName==='引燃')))break
       data.splice(start)
       if(attempt===179)throw Error('No complete sequence for '+key)
       }
     }
   }else for(const [key,index,foe,skills] of [
     ['sword',0,0,['点寒','照影','回锋','穿霜','横霜']],
     ['fire',1,1,['朱签','飞烛','百灯焚','流霞火书','万灯照劫']],
     ['storm',4,2],['rage',0,1],['guard',3,0],['ember',1,2],
     ['gems',0,2,['御剑术','霜花落','剑雨','天河断','万剑诀']]
   ]){
     const m=JSON.parse(JSON.stringify(store.sectMembers[index]))
     if(skills){
       m.equippedPet=null
       const first=m.equippedArtifacts.head
       m.equippedArtifacts={head:first}
       first.runes=[]
     }
     if(skills)m.equippedSkills=skills.map(name=>m.skills.find(s=>s.name===name).id)
     m.orbit.links={}
     for(const id of m.equippedSkills)m.orbit.links[id]=key==='gems'&&id==='orb:0:0'?['link:0','link:1','link:6','link:8','link:5']:['link:7','link:8','link:6']
     store.skillChains=skills?{[m.id]:m.equippedSkills}:{}
     const p=createMemberCombatEntity(m,{memberId:m.id,rage:{value:skills?0:100,queued:!skills}})
     const enemy=createBossEnemy(area.bosses[foe],area)
     const enc=reactive({enemy,players:[p],enemies:[enemy],round:0,zoneName:area.name,combatLog:[],combatStats:{},inProgress:true})
     await idle.executeRound(area,{encounter:enc,idleSpeed:1})
     const packet=enc.presentation;enc.presentation=null
     data.push({key,enc,packet})
   }
   window.mountFight=async key=>{
     const {enc,packet}=data.find(s=>s.key===key)
     render(null,root);const vnode=h(Stage,{encounter:enc});vnode.appContext=app._context;render(vnode,root);await nextTick()
     await Promise.allSettled([...root.querySelectorAll('img')].map(img=>img.decode()))
     window.fire=()=>{packet.createdAt=performance.now();enc.presentation=packet}
     return [root.querySelector('.enemy-art img')?.src,root.querySelector('.td-arena')?.offsetHeight]
   }
   await warmBattleFx(['dashSurge','skyRend','frostShatter','hexagram','lightning','star','flames','vortex','sweepBurst','thrust','heavySlam','quakeStomp','mountainBreak'])
   await document.fonts.ready
   return data.map(({key,packet,enc})=>({key,boss:enc.enemy.name,shots:packet.shots,events:packet.events.map(e=>[e.skillName,e.hpLost,e.chainIndex,e.isCrit,e.attacker]),health:enc.enemy.stats.maxHealth}))
 },journey)
 console.log(JSON.stringify(info));fs.writeFileSync(`${out}/rounds.json`,JSON.stringify(info))
 await page.addStyleTag({content:`body{margin:0!important;overflow:hidden;background:#061321!important}#broadcast{position:fixed;inset:0;background:#061321;z-index:99000}#broadcast .battle-stage{border:0!important;margin:0!important;padding:0!important;max-width:none!important;width:100vw!important}#broadcast .battle-stage>:not(.cast-viewport){display:none!important}#broadcast .td-arena{height:959px!important;max-width:none!important;border:0!important}#broadcast .cast-viewport,#broadcast .battle-field{border-radius:0!important}#broadcast .chain-readout{zoom:1.32}#broadcast .impact-number{font-size:33px!important}.hero-finish .scroll{width:100vw!important;height:100dvh!important}.hero-finish{background:#061623!important}`})
 await page.evaluate(()=>{
   let t=performance.now(),seq=1000000;const timers=new Map(),raf=new Map(),animations=new WeakMap(),epoch=Date.now()-t
   performance.now=()=>t;Date.now=()=>Math.round(epoch+t)
   window.setTimeout=(fn,d=0,...args)=>{timers.set(++seq,[t+Number(d),()=>fn(...args)]);return seq};window.clearTimeout=id=>timers.delete(id)
   window.requestAnimationFrame=fn=>{raf.set(++seq,fn);return seq};window.cancelAnimationFrame=id=>raf.delete(id)
   window.advance=async()=>{
     t+=1000/60
     for(const [id,[due,fn]] of [...timers])if(t>=due&&timers.delete(id)){fn();await Promise.resolve()}
     for(const [id,fn] of [...raf])if(raf.delete(id))fn(t)
     await Promise.resolve();await Promise.resolve()
     for(const a of document.getAnimations()){
       if(!animations.has(a)){animations.set(a,[t,a.playbackRate]);a.pause()}
       const [start,rate]=animations.get(a);a.currentTime=(t-start)*rate
       if(a.currentTime>=a.effect.getComputedTiming().endTime){try{a.finish()}catch{}}
     }
     for(const svg of document.querySelectorAll('svg.impact-trails')){svg.pauseAnimations();svg.dataset.start||=t;svg.setCurrentTime((t-Number(svg.dataset.start))/1000)}
     const q=s=>document.querySelector(s)
     const centers=['.member .unit-art','.enemy-art'].map(s=>{const r=q(s).getBoundingClientRect();return [Math.round(r.x+r.width/2),Math.round(r.y+r.height/2)]})
     return [q('.hero-finish strong')?.textContent||q('.battle-action-strip strong')?.textContent,q('.chain-readout')?.dataset.step,q('.impact-number')?.textContent,centers,[...document.querySelectorAll('[data-battle-fx]')].map(el=>el.dataset.battleFx),!!q('.hero-finish')]
   }
 })
 for(const key of process.argv.slice(journey?3:2)){
   console.log(key,await page.evaluate(k=>mountFight(k),key))
   await page.evaluate(()=>fire())
   const states=[]
   const frames=({first0:360,first1:275,final0:750,final1:530,fusion0:1040,sword:505,fire:505,storm:320,rage:300,guard:315,ember:300,gems:505})[key]
   for(let i=0;i<frames;i++){
     const state=await page.evaluate(()=>advance());states.push(state)
     await snap(`${key}-${i}`)
   }
   fs.writeFileSync(`${out}/${key}.json`,JSON.stringify(states))
   console.log(key,states.flatMap((s,i)=>s[0]===states[i-1]?.[0]?[]:[[i,s[0]]]))
 }
 }finally{await browser.close()}
})()
