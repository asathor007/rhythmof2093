import {t} from './i18n.js'
import * as T from '../vendor/three.module.min.js'
import {createStage} from './stage.js'
import {createSound} from './sound.js'
import {createJourney} from './journey.js'

const $=selector=>document.querySelector(selector)
const room=$('#room'),canvas=$('canvas'),story=$('article'),foot=$('#foot')
const gesture=$('#gesture'),bowl=$('#bowl'),objects=$('#objects'),choices=$('nav')
const gate=$('#gate')
let trip
const waitButton=$('[data-answer="wait"]')
const audio=$('#sound'),full=$('#full')
const sound=createSound(()=>{
  showSound(false)
  notice('暂时无法开启声音')
})
const reduced=matchMedia('(prefers-reduced-motion:reduce)')
const fallback=$('dialog')
fallback.querySelector('button').addEventListener('click',()=>location.reload())
const texts={
  dawn:['稍等','你迟到了。\n或者说，你来早了四十五年。','按住茶盏，靠近倒影'],
  fold:['折痕','“这是折纸？”\n“我更喜欢叫它等待。”','按住茶盏，靠近倒影'],
  ring:['尾音','风铃的音高偏了一点。\n你忽然松了一口气。','按住茶盏，靠近倒影'],
  street:['倒影','这里的美，和那里的烂，\n哪一个才是倒影？','松手，放下茶盏'],
  ask:['是否返回 2048？','',''],
  pause:['','','回到茶桌']
}
let stage,mode='dawn',press=null,drag=null,transition=null
let showThird=0,quietTimer=0,toastTimer=0
const state={time:0,depth:0,rain:0,pause:0,fold:0,hover:'',drift:new T.Vector2()}
const look=new T.Vector2()
const clamp=T.MathUtils.clamp
const daytime=()=>['dawn','fold','ring'].includes(mode)
let noticeKey=''
function notice(s){
  noticeKey=s
  clearTimeout(toastTimer);$('#notice').textContent=t(s);$('#notice').classList.add('show')
  toastTimer=setTimeout(()=>$('#notice').classList.remove('show'),2300)
}
function renderText(){
  const copy=texts[mode]?.map(t)
  if(!copy)return
  $('h1 span').textContent=copy[0]
  $('#verse').textContent=copy[1]
  $('#gesture span').textContent=copy[2]
  $('#gesture').setAttribute('aria-label',$('#gesture span').textContent||t('放下茶盏'))
}
function note(){
  renderText()
  room.dataset.state=mode
  objects.hidden=!daytime()
  choices.hidden=mode!=='ask'
  foot.hidden=mode==='ask'||daytime()
  gate.hidden=!daytime()
  story.hidden=mode==='pause'
  if(mode!=='ask') waitButton.hidden=true
  if(mode==='ask'){
    // Nothing is selected on the visitor's behalf, however long they stay.
    waitButton.hidden=true
    showThird=setTimeout(()=>{if(mode==='ask')waitButton.hidden=false},2550)
  }
}
function fadeOut(){gate.classList.add('fading');story.classList.add('fading');foot.classList.add('fading')}
function fadeIn(){gate.classList.remove('fading');story.classList.remove('fading');foot.classList.remove('fading')}
function quiet(){
  clearTimeout(quietTimer)
  if(mode==='pause')quietTimer=setTimeout(()=>{
    room.classList.add('quiet')
    if(document.activeElement instanceof HTMLButtonElement&&!document.activeElement.matches(':focus-visible'))document.activeElement.blur()
  },3100)
}
function reveal(){
  if(mode==='pause'){room.classList.remove('quiet');quiet()}
}
function change(next,immediate=false){
  clearTimeout(showThird);clearTimeout(quietTimer)
  room.classList.remove('quiet')
  if(next!=='pause')room.querySelectorAll('.drop').forEach(drop=>drop.remove())
  mode=next
  state.hover=''
  objects.inert=!daytime()
  choices.inert=mode!=='ask'
  fadeOut()
  if(!daytime())look.set(0,0)
  clearTimeout(change.timer)
  const delay=immediate||reduced.matches?0:mode==='street'?940:mode==='ask'?520:380
  change.timer=setTimeout(()=>{
    note()
    requestAnimationFrame(()=>requestAnimationFrame(fadeIn))
    if(mode==='pause')quiet()
  },delay)
}
function move(to,seconds){
  transition={from:state.depth,to,age:0,duration:reduced.matches?.08:seconds}
}
function home(){
  if(trip?.active()){trip.travel(0);return}
  sound.move(0)
  press=null;drag=null
  look.set(0,0)
  move(0,.63+state.depth*.97);change('dawn')
}
function ask(){
  press=null
  change('ask')
  move(.535,1.24)
}
function answer(kind){
  if(mode!=='ask')return
  if(kind==='wait'){sound.hit('cup',false);change('pause');move(0,1.54)}
  else trip.travel(kind==='yes'?2048:2093)
}
function begin(id,x=0,y=0) {
  if(!daytime()||press||!stage||trip.active())return
  press={id,at:performance.now()}
  stage.ripple(x,y)
  sound.hit('cup')
  change('street')
  move(1,2.72)
}
function release(id,cancelled=false){
  if(!press||press.id!==id)return
  const duration=performance.now()-press.at
  press=null
  if(cancelled){home();return}
  // Tap through to the street, or linger over the old reflection and put it down.
  if(duration<330){
    trip.travel(2093)
  }else ask()
}
function other(){
  if(mode==='street'&&!press)ask()
  else if(mode==='pause')home()
}
function interact(name){
  if(!daytime())return
  if(name==='bird'){
    sound.hit('paper',mode!=='fold')
    change(mode==='fold'?'dawn':'fold')
  }else{
    stage.strike();sound.hit('chime',mode!=='ring')
    change(mode==='ring'?'dawn':'ring')
  }
}
function showSound(voice){
  audio.setAttribute('aria-pressed',String(voice))
  audio.title=t(voice?'关闭声音':'开启声音')
  audio.setAttribute('aria-label',audio.title)
}
// Relabel without resetting the timer for the third answer or any sound.
function localize(){
  renderText()
  showSound(sound.enabled)
  full.title=t(document.fullscreenElement?'退出全屏':'全屏')
  full.setAttribute('aria-label',full.title)
  $('#notice').textContent=t(noticeKey)
  trip?.localize()
}
localize()
document.addEventListener('tea-language',localize)
function toggle(){
  showSound(sound.setEnabled(!sound.enabled))
  if(sound.enabled)sound.hit('drop')
}

function bind(){
  showSound(sound.enabled)
  $('#go-day').onclick=()=>{if(daytime())trip.travel(2048)}
  const outside=$('#window')
  let shifted=false
  outside.onclick=e=>{if(daytime()&&(!e.detail||!shifted))trip.travel(2048)}
  $('#go-night').onclick=()=>{if(daytime())trip.travel(2093)}
  for(const el of [bowl,gesture]){
    el.addEventListener('pointerdown',e=>{
      if(e.button!==0||!e.isPrimary||mode==='ask')return
      if(daytime()){
        const b=el.getBoundingClientRect()
        el.setPointerCapture(e.pointerId)
        begin(e.pointerId,el===bowl?1.55*((e.clientX-b.left)/b.width-.5):0,0)
      }else other()
    })
    el.addEventListener('click',e=>{
      if(e.detail)return
      if(daytime()){begin('keyboard');release('keyboard')}else other()
    })
  }
  // Keep a touch hold on the tea from opening a system context menu.
  room.addEventListener('contextmenu',e=>{if(press||e.target.closest('#bowl,#gesture'))e.preventDefault()})
  window.addEventListener('pointerup',e=>{
    release(e.pointerId)
    if(drag?.id===e.pointerId)drag=null
  })
  window.addEventListener('pointercancel',e=>{
    release(e.pointerId,true)
    if(drag?.id===e.pointerId)drag=null
  })
  function cancel(){if(press)release(press.id,true);drag=null;state.hover=''}
  window.addEventListener('blur',cancel)
  window.addEventListener('pagehide',cancel)
  document.addEventListener('visibilitychange',()=>{if(document.hidden)cancel()})
  for(const id of ['bird','chime','bowl']){
    const el=$('#'+id)
    el.addEventListener('pointerenter',()=>{state.hover=id})
    el.addEventListener('pointerleave',()=>{state.hover=''})
    if(id!=='bowl')el.addEventListener('click',()=>interact(id))
  }
  for(const el of choices.querySelectorAll('button'))el.addEventListener('click',()=>answer(el.dataset.answer))
  $('#home').addEventListener('click',home)
  audio.addEventListener('click',toggle)
  if(!document.fullscreenEnabled)full.hidden=true
  full.addEventListener('click',async()=>{
    sound.move(4)
    try{
      if(!document.fullscreenElement)await document.documentElement.requestFullscreen()
      else await document.exitFullscreen()
    }catch{notice('此窗口暂时无法全屏')}
  })
  document.addEventListener('fullscreenchange',()=>{
    const enlarged=!!document.fullscreenElement
    full.title=t(enlarged?'退出全屏':'全屏')
    full.setAttribute('aria-label',full.title)
    $('#full path').setAttribute('d',enlarged?'M10 2v8H2M26 10h-8V2M2 18h8v8M18 26v-8h8':'M2 10V2h8M18 2h8v8M2 18v8h8M18 26h8v-8')
  })
  function startLook(e){
    if(trip.active()||!e.isPrimary||e.button!==0||press)return
    shifted=false
    if(mode==='pause'){
      // Let a fingertip briefly catch the rain without resolving the question.
      reveal()
      const ring=document.createElement('i')
      ring.className='drop'
      ring.style.left=e.clientX+'px'
      ring.style.top=e.clientY+'px'
      if(!reduced.matches){room.append(ring);setTimeout(()=>ring.remove(),1410)}
      stage.ripple((e.clientX/innerWidth-.5)*1.3,0)
      sound.hit('drop',false)
      return
    }
    e.currentTarget.setPointerCapture(e.pointerId)
    drag={id:e.pointerId,x:e.clientX,y:e.clientY,sx:look.x,sy:look.y}
    if(mode==='ask'){
      stage.ripple((e.clientX/innerWidth-.5)*1.4,(e.clientY/innerHeight-.5)*1.04)
      sound.hit('drop')
    }
  }
  canvas.addEventListener('pointerdown',startLook)
  outside.addEventListener('pointerdown',startLook)
  window.addEventListener('pointermove',e=>{
    if(trip.active())return
    reveal()
    if(drag){
      if(e.pointerId!==drag.id)return
      if(Math.hypot(e.clientX-drag.x,e.clientY-drag.y)>8)shifted=true
    }
    if(reduced.matches)return
    if(drag){
      look.set(clamp(drag.sx+(e.clientX-drag.x)/innerWidth*1.87,-.94,.94),clamp(drag.sy+(drag.y-e.clientY)/innerHeight*2,-.84,.84))
    }else if(e.pointerType!=='touch')look.set((e.clientX/innerWidth-.5)*.47,(e.clientY/innerHeight-.5)*.47)
  })
  document.documentElement.addEventListener('pointerleave',()=>{if(!drag)look.set(0,0)})
  window.addEventListener('keydown',e=>{
    if(trip.key(e))return
    if(e.metaKey||e.ctrlKey||e.altKey||e.repeat)return
    if(e.key==='Escape'||e.key==='Home')home()
    if(e.key==='Tab')reveal()
    if(e.code==='Space'&&!(e.target instanceof HTMLButtonElement)){
      e.preventDefault()
      if(daytime())begin('space');else other()
    }
  })
  window.addEventListener('keyup',e=>{if(e.code==='Space')release('space')})
  let nextResize=0
  function resize(){
    if(nextResize)return
    nextResize=requestAnimationFrame(()=>{
      nextResize=0
      if(canvas.clientWidth&&canvas.clientHeight)stage.resize()
    })
  }
  window.addEventListener('resize',resize)
  if(window.ResizeObserver)new ResizeObserver(resize).observe(room)
  canvas.addEventListener('webglcontextlost',e=>{e.preventDefault();notice('显卡连接中断，正在等待恢复')})
  canvas.addEventListener('webglcontextrestored',()=>{stage.resize();trip.restore();notice('已恢复')})
}
let previous=0
function draw(now){
  requestAnimationFrame(draw)
  if(document.hidden){previous=0;return}
  const dt=previous?Math.min(.075,(now-previous)/1000):0
  previous=now
  if(trip.active()){trip.draw(dt);return}
  state.time+=dt*(reduced.matches?.045:1)
  if(transition){
    transition.age+=dt
    const k=clamp(transition.age/transition.duration,0,1)
    const s=k*k*(3-2*k)
    state.depth=T.MathUtils.lerp(transition.from,transition.to,s)
    if(k>=1)transition=null
  }
  state.fold=T.MathUtils.damp(state.fold,mode==='fold'?1:0,3.8,dt)
  state.rain=T.MathUtils.damp(state.rain,mode==='pause'?1:0,1.35,dt)
  state.pause=T.MathUtils.damp(state.pause,mode==='pause'?1:0,2.35,dt)
  state.drift.lerp(look,1-Math.exp(-7*dt))
  stage.draw(dt,state)
  sound.update(state.depth,state.rain,state.pause)
}
try{
  stage=await createStage(canvas)
  stage.draw(0,state)
  trip=createJourney(stage.renderer,sound,reduced,{
    notice,
    enter(){
      clearTimeout(change.timer);clearTimeout(quietTimer);clearTimeout(showThird)
      drag=press=transition=null;mode='walk'
      room.classList.remove('quiet');room.dataset.state=mode
      story.hidden=foot.hidden=objects.hidden=gate.hidden=true
      state.hover='';look.set(0,0);state.drift.set(0,0)
    },
    exit(question){
      press=drag=transition=null;state.depth=question?.535:0
      state.rain=state.fold=state.pause=0
      change(question?'ask':'dawn',true)
      stage.draw(0,state)
    }
  })
  bind()
  room.classList.remove('opening')
  $('#loading').hidden=true
  requestAnimationFrame(draw)
}catch(error){
  console.error(error)
  fallback.showModal()
}
