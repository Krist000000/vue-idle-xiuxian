import { frameCount } from '../plugins/skillCasts.js'

// Project the keyed performance onto the live formation, using the same
// anchors as BattleImpactLayer. Distances are in unzoomed field pixels.
const clamp = n => Math.min(1, Math.max(0, n))
const smooth = n => { const t = clamp(n); return t*t*(3-2*t) }
const mix = (a,b,t) => a+(b-a)*t

export function castAnchor(field, id) {
  const unit = [...field.querySelectorAll('[data-battle-actor]')].find(el => el.dataset.battleActor === String(id))
  return unit?.querySelector('.unit-art, .medallion')
}

function measure(el, fieldRect, zoom) {
  const r = el.getBoundingClientRect()
  return {x:(r.left+r.width/2-fieldRect.left)/zoom, y:(r.top+r.height*.46-fieldRect.top)/zoom,
    bottom:(r.bottom-fieldRect.top)/zoom, h:r.height/zoom, w:r.width/zoom}
}

// Mask out the far-side detonation in the actor pass, and the actor in the
// target pass. Feather the frame boundaries so large flashes have no box.
export function castLayers(split, frost = false) {
  const make = (near) => {
    const canvas = document.createElement('canvas')
    canvas.width=560;canvas.height=308
    const ctx=canvas.getContext('2d')
    const mask=document.createElement('canvas');mask.width=560;mask.height=308
    const m=mask.getContext('2d')
    const x=m.createLinearGradient(0,0,560,0)
    x.addColorStop(0,'transparent'); x.addColorStop(.035,near?'white':'transparent')
    if(split){
      x.addColorStop((split-14)/560,near?'white':'transparent')
      x.addColorStop((split+35)/560,near?'transparent':'white')
    }
    x.addColorStop(.9,near && split?'transparent':'white'); x.addColorStop(1,'transparent')
    m.fillStyle=x;m.fillRect(0,0,560,308)
    const y=m.createLinearGradient(0,0,0,308)
    // Feather the effects at the edge without masking the actor's head and boots.
    const margin = near && !frost ? .025 : .09
    y.addColorStop(0,'transparent');y.addColorStop(margin,'white');y.addColorStop(1-margin,'white');y.addColorStop(1,'transparent')
    m.globalCompositeOperation='destination-in';m.fillStyle=y;m.fillRect(0,0,560,308)
    if(frost){
      // The ice bloom fills the entire source at impact. Feather it into
      // the live scene rather than projecting a bright rectangular edge.
      m.save();m.translate(252,154);m.scale(1.75,1)
      const bloom=m.createRadialGradient(0,0,74,0,0,165)
      bloom.addColorStop(0,'white');bloom.addColorStop(.65,'#ffffffbd');bloom.addColorStop(1,'transparent')
      m.fillStyle=bloom;m.fillRect(-160,-154,350,308);m.restore()
    }
    return {canvas, update(img,i){
      ctx.globalCompositeOperation='source-over';ctx.clearRect(0,0,560,308)
      ctx.drawImage(img,i%6*560,Math.floor(i/6)*308,560,308,0,0,560,308)
      ctx.globalCompositeOperation='destination-in';ctx.drawImage(mask,0,0)
    }}
  }
  return split ? [make(true),make(false)] : [make(true)]
}

function trail(ctx, from, to, q, bend, color, width, paper) {
  if(q<=0 || q>=1.25)return
  const angle=Math.atan2(to.y-from.y,to.x-from.x)
  const point=t=>[mix(from.x,to.x,t),mix(from.y,to.y,t)+4*t*(1-t)*bend]
  ctx.save();ctx.globalCompositeOperation='lighter';ctx.lineCap='round'
  for(let j=14;j>0;j--){
    const t=q-j*.022
    if(t<0 || t>1)continue
    ctx.strokeStyle=color;ctx.globalAlpha=(1-j/15)*.78;ctx.lineWidth=width*(1-j/16)
    ctx.beginPath();ctx.moveTo(...point(t));ctx.lineTo(...point(Math.min(t+.025,1)));ctx.stroke()
  }
  if(q<1){
    ctx.translate(...point(q));ctx.rotate(angle+Math.atan2(4*bend*(1-2*q),Math.max(1,Math.abs(to.x-from.x))))
    ctx.globalAlpha=1;ctx.shadowBlur=12;ctx.shadowColor=color;ctx.fillStyle='#ffefb3'
    if(paper){
      ctx.globalCompositeOperation='source-over';ctx.rotate(.14*Math.sin(15*q));ctx.fillRect(-11,-5,22,10)
      ctx.strokeStyle='#ba3117';ctx.lineWidth=1.3;ctx.beginPath();ctx.moveTo(-8,0);ctx.lineTo(6,0);ctx.moveTo(2,-3);ctx.lineTo(0,3);ctx.lineTo(-4,-3);ctx.stroke()
    }else{
      ctx.fillStyle='#e4fcff';ctx.beginPath();ctx.moveTo(12,0);ctx.lineTo(-30,-2);ctx.lineTo(-42,0);ctx.lineTo(-30,2);ctx.fill()
    }
  }
  ctx.restore()
}

// Three wind-up crescents, a gate of seven blades, then a single real hit.
function frostGate(ctx, hand, target, dt, r) {
  const angle=Math.atan2(target.y-hand.y,target.x-hand.x)
  const distance=Math.hypot(target.y-hand.y,target.x-hand.x)
  ctx.save();ctx.translate(hand.x,hand.y);ctx.rotate(angle)
  ctx.globalCompositeOperation='lighter';ctx.lineCap='round'
  for(let i=0;i<3;i++){
    const t=(dt+42-i*11)/14
    if(t<=0||t>=1)continue
    ctx.save();ctx.scale(1,i%2?-1:1);ctx.rotate(-1.5+t*2.8)
    ctx.globalAlpha=Math.sin(t*Math.PI);ctx.fillStyle='#91eaff'
    ctx.beginPath();ctx.arc(0,0,r*(.65+i*.09),-1.6,1.3)
    ctx.quadraticCurveTo(r*1.6,0,0,-r*(.65+i*.09));ctx.fill();ctx.restore()
  }
  const gate=smooth((dt+31)/14)*(1-smooth((dt+5)/8))
  if(gate>0){
    ctx.save();ctx.translate(distance,0);ctx.globalAlpha=gate
    ctx.strokeStyle='#7bd5ff';ctx.lineWidth=1.4
    for(const radius of [.84,.93]){
      ctx.beginPath();ctx.arc(0,0,r*radius*gate,0,Math.PI*2);ctx.stroke()
    }
    ctx.rotate(dt*.046)
    for(let i=0;i<7;i++){
      ctx.rotate(2*Math.PI/7);ctx.save();ctx.translate(r*(1.19-.94*smooth((dt+10)/10)),0)
      ctx.fillStyle='#c4f9ff';ctx.beginPath();ctx.moveTo(-.46*r,0);ctx.lineTo(0,-.045*r);ctx.lineTo(.13*r,0);ctx.lineTo(0,.045*r);ctx.fill()
      ctx.fillStyle='#70baff';ctx.fillRect(0,-r*.115,2,r*.23);ctx.restore()
    }
    ctx.restore()
  }
  const beam=smooth((dt+6)/6)*(1-smooth(dt/12))
  if(beam>0){
    const end=(distance+r*1.7)*smooth((dt+6)/6)
    for(const [width,color] of [[.42,'#356aff44'],[.16,'#69dbff99'],[.039,'#ffffff']]){
      ctx.fillStyle=color;ctx.beginPath();ctx.moveTo(-r,0);ctx.lineTo(distance*.65,-width*r*beam)
      ctx.lineTo(end,0);ctx.lineTo(distance*.65,width*r*beam);ctx.fill()
    }
  }
  if(dt>=0){
    const t=clamp(dt/23);ctx.translate(distance,0);ctx.globalAlpha=1-smooth(t)
    for(let i=0;i<36;i++){
      const a=i*2.4, d=r*(.18+Math.sqrt(t)*(1+i%6*.31))
      ctx.save();ctx.translate(Math.cos(a)*d,Math.sin(a)*d*.74+t*t*r);ctx.rotate(a+t*3)
      ctx.fillStyle=i%3?'#7adfff':'#faffff';ctx.beginPath();ctx.moveTo(0,-2);ctx.lineTo(r*(.08+i%4*.06),0);ctx.lineTo(-3,3);ctx.fill();ctx.restore()
    }
  }
  ctx.restore()
}

// The centered performances contain the complete actor. Project their magic
// separately: one recipient per actual event, including mixed strikes/wards.
function enchant(ctx, art, profile, hand, target, kind, frame, index, size) {
  const release=profile.impact+(profile.interval||0)*index
  const dt=frame-release, travel=profile.ultimate?19:13
  const q=1+dt/travel, fade=clamp(1-dt/(profile.interval?10:17))
  if(art==='shuangtian'){
    frostGate(ctx,hand,target,dt,Math.min(size*.65,target.h*.7))
    return
  }
  if(q<=0 || fade<=0)return
  const herb=profile.hero==='wen-qingheng', stone=profile.hero==='pei-zhenyue'
  const star=profile.hero==='xie-guanxing', fire=art==='denghai'
  const ward=kind==='shield'||art==='humai'||art==='lishan'
  const color=herb?'#66ffce':stone?'#ffbf54':star?'#c498ff':fire?'#ff6428':'#7adaff'
  const r=Math.min(size*1.04,Math.max(size*.43,target.h*.47))
  const tau=Math.PI*2
  if(fire){
    for(let k=-2;k<=2;k++)trail(ctx,hand,target,q*(1+k*.05),r*(-1.22+k*.43),color,6,true)
  }else if(art!=='xinghe' && Math.hypot(hand.x-target.x,hand.y-target.y)>size*.46){
    trail(ctx,hand,target,q,stone?0:-r*.66,color,5,false)
  }
  ctx.save();ctx.translate(target.x,target.y);ctx.globalCompositeOperation='lighter'
  ctx.lineCap='round';ctx.strokeStyle=color;ctx.shadowColor=color;ctx.shadowBlur=8
  ctx.fillStyle=color;ctx.globalAlpha=fade*smooth(q)
  const stroke=(points,width=1.5)=>{
    ctx.beginPath();ctx.lineWidth=width
    points.forEach(([x,y],i)=>i?ctx.lineTo(x,y):ctx.moveTo(x,y));ctx.stroke()
  }
  const ring=(radius,h)=>{
    ctx.beginPath();ctx.lineWidth=1.5;ctx.ellipse(0,0,radius,radius*h,0,0,tau);ctx.stroke()
  }
  if(art==='xinghe'){
    ctx.save();ctx.rotate(frame*.05);ring(r*.7,1)
    stroke(Array.from({length:10},(_,i)=>[r*.68*Math.cos(i*tau*4/9),r*.68*Math.sin(i*tau*4/9)]));ctx.restore()
    const side=(index-1)*.65
    const bolt=Array.from({length:12},(_,i)=>[r*(side*i/11+(i%2?1:-1)*.14*Math.sin(i*3.7+index)), -r*i*.28])
    if(dt>=-3){
      const line=bolt.slice(Math.floor(clamp(-dt/3)*10))
      stroke(line,7*fade);ctx.strokeStyle='#fff';stroke(line,2*fade)
    }
  } else if(star){
    ctx.save();ctx.translate(0,art==='luoshu'?target.h*.44:0);ctx.scale(1,art==='luoshu'?.36:1)
    ctx.rotate(frame*.043);ring(r*.8,1);ring(r*.69,1)
    stroke(Array.from({length:8},(_,i)=>[r*.7*Math.cos(i*tau*3/7),r*.7*Math.sin(i*tau*3/7)]))
    ctx.restore()
  }
  if(profile.ultimate && (fire||herb||stone)){
    ctx.save();ctx.translate(0,r*.68);ctx.scale(1,.33);ctx.rotate(frame*.055)
    ring(r*smooth(q),1);ring(r*1.13*smooth(q),1)
    for(let k=0;k<8;k++){
      ctx.rotate(tau/8);ctx.fillRect(r*.86*smooth(q),-2,r*.22,4)
    }
    ctx.restore()
  }
  if(dt>=0){
    const wave=1-Math.exp(-dt*.22)
    if(ward){
      const shell=r*(.68+.45*wave)
      ctx.beginPath();ctx.arc(0,0,shell,0,tau);ctx.lineWidth=2;ctx.stroke()
      ctx.save();ctx.globalAlpha*=.13;ctx.fill();ctx.restore()
      if(stone)stroke([[-.6*r,-.38*r],[0,-.68*r],[.6*r,-.38*r],[.46*r,.24*r],[0,.66*r],[-.46*r,.24*r],[-.6*r,-.38*r]],3)
    }else if(herb){
      for(let i=-3;i<=3;i++){
        ctx.save();ctx.translate(0,r*.66);ctx.rotate(i*.42)
        ctx.beginPath();ctx.ellipse(0,-r*.45*wave,r*.13,r*.56*wave,0,0,tau);ctx.stroke();ctx.restore()
      }
    }else{
      ctx.save();ctx.translate(0,stone?r*.75:0);ring(r*(.24+wave*1.22),stone?.28:1);ctx.restore()
    }
    for(let k=0;k<(profile.ultimate?23:12);k++){
      const theta=k*2.4+index, length=r*(.24+wave*(.55+k%5*.21))
      const x=Math.cos(theta)*length,y=Math.sin(theta)*length*(stone?.48:1)-(herb||fire?wave*r*.58:0)
      ctx.save();ctx.translate(x,y);ctx.rotate(theta);ctx.fillRect(0,-1,(star?13:7)*fade,2.4);ctx.restore()
    }
  }
  ctx.restore()
}

export function paintCast(canvas, layers, source, target, profile, p, art, anchors) {
  const bounds=canvas.getBoundingClientRect()
  if (!bounds.width || !bounds.height) return false
  const zoom=bounds.width/canvas.clientWidth
  const a=measure(source,bounds,zoom), b=measure(target,bounds,zoom)
  if(!a.h || !b.h)return false
  const dpi=Math.min(devicePixelRatio||1,2)
  const w=Math.round(canvas.clientWidth*dpi),h=Math.round(canvas.clientHeight*dpi)
  if(canvas.width!==w || canvas.height!==h){canvas.width=w;canvas.height=h}
  const ctx=canvas.getContext('2d')
  ctx.setTransform(dpi,0,0,dpi,0,0);ctx.clearRect(0,0,w,h)
  const sword=profile.hero==='shen-zhaoxue', returning=art==='huifeng'
  const hit=profile.impact/frameCount(profile), t=p/hit, recovery=clamp((p-hit)/(1-hit))
  const direction=b.x>=a.x?1:-1, distance=Math.abs(b.x-a.x)
  const reach=Math.max(0,distance-Math.min(distance*.75,a.h*.58+b.w*.27))
  const dash=art==='shuangtian'?(.18*smooth(t/.48)+.82*smooth((t-.65)/.32))*(1-smooth((recovery-.16)/.8))
    :sword||art==='kouguan'?smooth((t-.35)/.48)*(1-smooth((recovery-.27)/.73)):0
  const x=a.x+direction*reach*dash
  const foot=mix(a.bottom,b.y+a.h*.49,dash)-Math.sin(Math.PI*dash)*a.h*.16
  const unitHeight = source.classList.contains('unit-art') ? Math.min(a.w, a.h) : a.h
  const scale = unitHeight / (profile.bodyHeight || 233)
  const hand={x:x+direction*unitHeight*.22,y:foot-unitHeight*.55}
  const opacity=1-smooth((p-.91)/.09)
  ctx.save();ctx.globalAlpha=opacity;ctx.translate(x,foot);ctx.scale(direction*scale,scale)
  ctx.drawImage(layers[0].canvas,-profile.foot[0],-profile.foot[1]);ctx.restore()
  if (!profile.split) {
    for(const [index,{el,kind}] of anchors.entries()){
      enchant(ctx,art,profile,hand,measure(el,bounds,zoom),kind,p*frameCount(profile),index,a.h)
    }
    return true
  }
  const size=Math.min(Math.max(a.h,b.h*.86),a.h*1.65)/226
  ctx.save();ctx.globalCompositeOperation='screen';ctx.globalAlpha=opacity*(.36+.54*smooth((t-.74)/.25))
  ctx.translate(b.x,b.y);ctx.scale(direction*size,size)
  ctx.drawImage(layers[1].canvas,-profile.contact[0],-profile.contact[1]);ctx.restore()
  if(sword){
    if(returning){
      for(const side of [-1,1])trail(ctx,hand,b,(t-.74)/.26,side*a.h*.26,'#66cbff',6,false)
    }else{
      const through={x:b.x+direction*a.h*.52,y:b.y}
      const q=(t-.64)/.36
      trail(ctx,hand,b,q,0,'#82eaff',8,false)
      if(q>=1)trail(ctx,b,through,recovery*2.6,0,'#abfaff',6,false)
    }
  }else{
    const seal=art==='fenglu'
    for(const i of [-1,0,1]){
      const start=.22+(i+1)*.10
      trail(ctx,hand,b,(t-start)/(1-start),a.h*(seal?-.58+i*.18:i*.57-.13),'#ff6a20',5,true)
    }
  }
  return true
}
