import {timbre} from './timbres.js'
import {roomTone, score} from './score.js'

const hz = 24000
const tau = 2 * Math.PI
const noise = () => Math.random() * 2 - 1
const unit = x => Math.max(0, Math.min(1, Number(x) || 0))
const track = seconds => new Float32Array(Math.round(seconds * hz))

function ring(data, at, f, decay, gain, bend = 0, attack = .003) {
  const start = Math.round(hz * at)
  const count = Math.min(data.length - start, Math.ceil(hz * decay * 7))
  const step = tau * f / hz, fall = Math.exp(-1 / (hz * decay))
  let phase = 0, delta = bend * tau / hz
  for (let i = 0; i < count; i++) {
    data[start + i] += Math.sin(phase) * gain * Math.min(1, i / (hz * attack))
    phase += step + delta
    delta *= fall
    gain *= fall
  }
}

// 限时的摩擦声，头尾平滑归零。
function brush(data, at, length, gain, color) {
  const start = Math.round(at * hz)
  const n = Math.min(data.length - start, Math.round(length * hz))
  let fast = 0, slow = 0
  for (let i = 0; i < n; i++) {
    fast += (noise() - fast) * color
    slow += (fast - slow) * color * .35
    const x = i / n
    data[start + i] += (fast - slow) * gain * Math.min(1, x * 7) * (1 - x) ** 2
  }
}

function hinge() {
  const data = track(.38)
  // 向下滑落的折页只碰一下，余振在第二下之前就失去力气。
  brush(data, 0, .17, .24, .21)
  ring(data, .021, 483, .058, .31, 67, .011)
  ring(data, .021, 811, .041, .12, 31)
  ring(data, .137, 268, .039, .26, 43)
  return data
}

function birds() {
  // 只有一个标本。第二次调用不重新合成，连第一声的包络和停顿也一并复制。
  const data = track(.68)
  const n = Math.round(.179 * hz)
  let phase = 0
  for (let i = 0; i < n; i++) {
    const x = i / n
    phase += tau / hz * (824 + 318 * Math.sin(Math.PI * x) + 86 * x)
    data[i] = Math.sin(Math.PI * x) ** 2 * (Math.sin(phase) + .056 * Math.sin(2 * phase))
  }
  return data
}

function breath() {
  // 稍等时只听一口气。吸、呼之间停半秒。
  const data = track(2.93)
  for (const [start, duration, color] of [[0, 1.02, .175], [1.54, 1.37, .105]]) {
    let a = 0, b = 0
    const n = Math.round(duration * hz)
    for (let i = 0; i < n; i++) {
      a += (noise() - a) * color
      b += (a - b) * .062
      data[Math.round(start * hz) + i] = (a - b) * Math.sin(Math.PI * i / n) ** 2
    }
  }
  return data
}

function receiver() {
  // 拨动旋钮才有这个短句。哼到一半，想从头再来，只剩第一个音。
  const data = track(2.44)
  for (const [at, f] of [[0, 293], [.44, 349], [.9, 328], [1.83, 291]]) {
    ring(data, at, f, .178, .35, -7, .085)
    ring(data, at, f * 2.006, .137, .094, -4, .09)
  }
  brush(data, 1.25, .286, .122, .226)
  brush(data, 1.34, .116, .093, .37)
  return data
}

const materials={
  chime:.052,cup:.091,paper:.058,drop:.078,rain:.086,umbrella:.103,
  bench:.097,lamp:.082,tree:.056,air:.076,rail:.067,radio:.083
}
const ambience={bird:[birds,.014],hinge:[hinge,.023],breath:[breath,.016],song:[receiver,.045]}

// The shared graph remains alive across all camera cuts, including the tea house.
function build(ctx){
  const master=ctx.createGain()
  master.gain.value=0
  master.connect(ctx.destination)
  const bus=roomTone(ctx,master),music=score(ctx,bus,master)
  const cache=new Map(),voices=new Set()
  let year=0,paused=false,points,nextAir=Infinity,radioAt=Infinity
  let last=-1,tuned=false
  function sample(name,opening){
    const key=name+Number(opening)
    if(cache.has(key))return cache.get(key)
    const data=ambience[name]?ambience[name][0]():timbre(name,opening)
    if(ambience[name]){
      let peak=.00001
      for(let i=0;i<data.length;i++){
        data[i]*=Math.min(1,i/72,(data.length-1-i)/384)
        peak=Math.max(peak,Math.abs(data[i]))
      }
      for(let i=0;i<data.length;i++)data[i]/=peak
      if(name==='bird')data.copyWithin(Math.round(.458*hz),0,Math.round(.201*hz))
    }
    const b=ctx.createBuffer(1,data.length,hz)
    b.copyToChannel(data,0)
    cache.set(key,b)
    return b
  }
  function fade(v){
    voices.delete(v)
    v.gain.gain.setTargetAtTime(0,ctx.currentTime,.019)
    v.src.stop(ctx.currentTime+.126)
  }
  function play(name,pan=0,opening=true,level=1,rate=1){
    if(voices.size>=4)fade(voices.values().next().value)
    const src=ctx.createBufferSource(),gain=ctx.createGain(),spatial=ctx.createStereoPanner()
    src.buffer=sample(name,opening)
    src.playbackRate.value=rate
    gain.gain.value=level*(ambience[name]?.[1]??materials[name])*(opening?1:.8)
    spatial.pan.value=Math.min(.66,Math.max(-.66,pan))
    src.connect(gain).connect(spatial).connect(bus)
    const voice={name,src,gain}
    voices.add(voice)
    src.onended=()=>{voices.delete(voice);src.disconnect();gain.disconnect();spatial.disconnect()}
    src.start()
  }
  function hit(name,opening=true,side=0){
    if(ctx.currentTime-last<.075)return
    last=ctx.currentTime
    for(const v of voices)if(v.name===name||ambience[v.name])fade(v)
    const pan=side?side*.43:(points?.[name]?.pan??(name==='chime'?.33:-.08))*.7
    play(name,pan,opening)
  }
  function update(depth,rain,pause){
    music.mix(.63-.56*depth,pause)
    if(year){
      year=0;points=null;radioAt=Infinity;tuned=false
      for(const v of voices)if(ambience[v.name])fade(v)
    }
    if(!paused&&pause>.46){paused=true;play('breath')}
    if(paused&&pause<.13)paused=false
  }
  function place(next,near,flags,sun){
    const now=ctx.currentTime,night=next===2093
    music.mix(sun)
    if(next!==year){
      paused=false;year=next
      nextAir=now+(night?8+Math.random()*4:9)
      for(const v of voices)if(ambience[v.name])fade(v)
    }
    points=near
    const on=night&&flags.has('radio')&&near?.radio?.distance<5
    if(on&&!tuned)radioAt=now+.78
    if(!on){
      radioAt=Infinity
      if(tuned)for(const v of voices)if(v.name==='song')fade(v)
    }
    tuned=on
    if(now>=radioAt){
      radioAt=Infinity
      if(now-last>.68)play('song',near.radio.pan)
    }
    // 准时的鸟声与稀疏的水滴。错过就不补播。
    if(now>=nextAir){
      nextAir=night?now+18+Math.random()*19:nextAir+32*(1+Math.floor((now-nextAir)/32))
      // Skip unsolicited sounds in the final rest. Player actions remain live.
      if(!music.resting()&&!voices.size&&now-last>3){
        if(!night)play('bird',-.32)
        else if(!flags.has('lamp')&&Math.random()<.39)play('hinge',.51,true,.77+.2*noise(),.92+.07*noise())
        else play('drop',noise()*.6,true,flags.has('umbrella')&&near?.umbrella?.distance<3.4?.15:.27,.84+.14*noise())
      }
    }
  }
  return {master,music,update,place,hit,hush(){
    music.cancel()
    for(const v of voices)fade(v)
    radioAt=Infinity;tuned=false
  }}
}

const pref='origami2093.audio'
export function createSound(onFailure){
  let ctx,scene,release,clock,pending,disposed=false,hidden=false,enabled=true
  let city=0,points,flags,light=.63,d=0,r=0,p=0
  try{enabled=localStorage.getItem(pref)!=='off'}catch{}
  const active=()=>enabled&&!disposed&&!hidden&&!document.hidden
  function close(){
    clearInterval(clock);clearTimeout(release)
    ctx?.close().catch(()=>{})
    scene=ctx=null
  }
  function failed(){
    close();enabled=false;onFailure?.()
  }
  function restart(){
    if(!active()||!scene)return
    if(city)scene.place(city,points,flags,light)
    else scene.update(d,r,p)
    scene.master.gain.setTargetAtTime(1,ctx.currentTime,.018)
    scene.music.tick()
    clearInterval(clock)
    clock=setInterval(()=>{if(ctx?.state==='running'&&active())scene.music.tick()},210)
  }
  function start(gesture=true){
    if(!active())return
    clearTimeout(release)
    try{
      if(!ctx||ctx.state==='closed'){
        const Audio=window.AudioContext||window.webkitAudioContext
        ctx=new Audio()
        const current=ctx
        current.onstatechange=()=>{
          if(current!==ctx||current.state!=='running'||scene)return
          if(active())start(false)
          else current.suspend().catch(()=>{})
        }
      }
      // Do not synthesize the instruments while awaiting user activation.
      if(!gesture&&ctx.state!=='running')return
      // Call resume within the gesture, before awaiting or creating the instruments.
      if(ctx.state!=='running'){
        const current=ctx
        ctx.resume().then(()=>{
          if(current===ctx&&active()&&ctx.state==='running')restart()
        }).catch(()=>{}) // A later pointerup can unlock a suspended mobile context.
      }
      scene??=build(ctx)
      restart()
      if(pending&&performance.now()-pending.at<2800)scene.hit(...pending.args)
      pending=null
    }catch{failed()}
  }
  function sync(){
    clearTimeout(release)
    pending=null
    if(!ctx)return
    if(active()){start(!!scene);return}
    clearInterval(clock)
    if(!scene)return
    scene.hush()
    scene.master.gain.setTargetAtTime(0,ctx.currentTime,.012)
    release=setTimeout(()=>{
      if(!active())ctx?.suspend().catch(()=>{})
    },115)
  }
  // First interaction anywhere unlocks both layers. A first press on mute must be silent.
  function unlock(e){
    if(!active()||(scene&&ctx?.state==='running')||e.target.closest?.('#sound'))return
    if(e.type==='pointerdown'&&e.pointerType==='touch')return
    if(e.type==='keydown'&&(e.repeat||e.metaKey||e.ctrlKey||e.altKey||e.key==='Tab'))return
    start()
  }
  const unlockEvents=['pointerdown','pointerup','touchend','click','keydown']
  for(const name of unlockEvents)document.addEventListener(name,unlock,true)
  function hide(){hidden=true;sync()}
  function show(){hidden=false;sync()}
  document.addEventListener('visibilitychange',sync)
  window.addEventListener('pagehide',hide)
  window.addEventListener('pageshow',show)
  queueMicrotask(()=>{
    let policy
    try{policy=navigator.getAutoplayPolicy?.('audiocontext')}catch{}
    if(!policy||policy==='allowed')start(false)
  })
  return {
    get enabled(){return enabled},
    setEnabled(want){
      enabled=!!want
      try{localStorage.setItem(pref,enabled?'on':'off')}catch{}
      if(enabled)start();else sync()
      return enabled
    },
    update(depth,rain,pause){
      city=0;points=flags=null
      d=unit(depth);r=unit(rain);p=unit(pause)
      if(active())scene?.update(d,r,p)
    },
    place(year,near,state,sun=+(year===2048)){
      city=year;points=near;flags=state;light=sun
      if(active())scene?.place(city,points,flags,light)
    },
    hit(...args){
      if(!active())return
      if(scene)scene.hit(...args)
      else pending={args,at:performance.now()}
    },
    move(...args){if(active())scene?.music.move(...args)},
    answer(slot){if(active())scene?.music.answer(slot)},
    cancel(){scene?.music.cancel()},
    dispose(){
      disposed=true
      for(const name of unlockEvents)document.removeEventListener(name,unlock,true)
      document.removeEventListener('visibilitychange',sync)
      window.removeEventListener('pagehide',hide)
      window.removeEventListener('pageshow',show)
      close()
    }
  }
}
