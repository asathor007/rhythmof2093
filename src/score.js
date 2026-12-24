import {distance} from './distance.js'

// The tea house keeps its short response phrases. Only the continuous score changes.
const sr=24000
const pitch=n=>440*2**((n-69)/12)
const clamp=(v,a,b)=>Math.min(Math.max(v,a),b)
const motif=[[0,62,1],[.47,69,.71],[1.06,74,.54]]
const phrases=[null,motif,[[0,57,1],[.57,65,.78],[1.2,69,.62]],
  [[0,60,.87],[.24,67,.65],[.63,74,.67],[1.28,77,.41]],
  [[0,62,.88],[.43,65,.81],[.9,64,.76],[1.7,62,.69]]]

// Retain the two existing instruments for navigation and replies.
// Paired strings drift apart above the fundamental. The hammer recedes first.
function instrument(ctx,type,root){
  const glass=type==='glass', short=type==='pluck'
  const duration=short?1.42:4.1
  const buffer=ctx.createBuffer(1,Math.round(sr*duration),sr)
  const dst=buffer.getChannelData(0),f=pitch(root),tau=2*Math.PI/sr
  const modes=glass?[[1,1],[1.002,.27],[2.003,.16],[3.017,.042],[4.18,.056],[5.23,.016]]:
    [[1,1],[1.0011,.37],[2.0004,.53],[2.003,.18],[3.003,.29],[4.006,.15],[5.012,.082],[6.018,.041],[8.05,.014],[10.12,.013]]
  for(const [factor,weight] of modes){
    const omega=f*factor*tau
    if(omega>2.9)continue
    const decay=(short?.29:glass?1.04:1.42* Math.sqrt(240/f))/(1+.28*(factor-1))
    const fall=Math.exp(-1/(sr*decay)),a=2*fall*Math.cos(omega),b=fall*fall
    let s=0,last=-weight*Math.sin(omega)/fall
    const stop=Math.min(dst.length,Math.ceil(sr*decay*7))
    for(let i=0;i<stop;i++){
      dst[i]+=s
      const next=a*s-b*last
      last=s;s=next
    }
  }
  const attack=sr*(glass?.041:.009)
  let peak=0,wood=0
  for(let i=0;i<dst.length;i++){
    let v=dst[i]
    if(!glass&&i<1800){
      wood+=(Math.random()-.5-wood)*.28
      v+=wood*.21*(1-i/1800)**2
    }
    const fade=clamp((dst.length-i)/(sr*.59),0,1)
    const rise=Math.min(1,i/attack)
    v*=rise*(2-rise)*fade*fade*(3-2*fade)
    dst[i]=v;peak=Math.max(peak,Math.abs(v))
  }
  for(let i=0;i<dst.length;i++)dst[i]/=peak
  return buffer
}

// Stereo reflections of the same room for both instruments and touched objects.
// This impulse is excited only by notes. It never acts as a noise source.
export function roomTone(ctx,master){
  const bus=ctx.createGain(),verb=ctx.createConvolver(),wet=ctx.createGain()
  const sr=ctx.sampleRate,len=Math.floor(2.17*sr),ir=ctx.createBuffer(2,len,sr)
  for(let c=0;c<2;c++){
    const dst=ir.getChannelData(c)
    let lp=0,seed=2872+c*4913
    for(let i=Math.round(sr*.032);i<len;i++){
      seed=(Math.imul(1664525,seed)+1013904223)>>>0
      lp+=(seed/2147483648-1-lp)*.29
      const t=i/sr-.032
      dst[i]=lp*.023*Math.min(1,t*14)*Math.exp(-t*3.1)
    }
    for(const [s,g] of [[.021,.23],[.049,-.16],[.085,.124],[.13,.07]])dst[Math.floor((s+c*.0062)*sr)]+=g
  }
  verb.normalize=false;verb.buffer=ir
  wet.gain.value=.32
  bus.connect(master);bus.connect(verb).connect(wet).connect(master)
  return bus
}

export function score(ctx,bus,organOut=bus){
  const clips=new Map(),music=ctx.createGain(),organLevel=ctx.createGain()
  music.connect(bus)
  // Only the piano uses the tea room. Sending the pipes through two rooms
  // in series would colour the sustained bass twice.
  organLevel.connect(organOut)
  const background=distance(ctx,music,organLevel)
  const replies=new Map()
  let soft=-1
  function note(kind,n,when,peak,pan,target=music){
    if(!n||when<ctx.currentTime-.09)return
    const root=kind==='glass'?76:67
    const key=kind+root
    if(!clips.has(key))clips.set(key,instrument(ctx,kind,root))
    const src=ctx.createBufferSource(),gain=ctx.createGain(),spatial=ctx.createStereoPanner()
    src.buffer=clips.get(key)
    src.playbackRate.value=2**((n-root)/12)
    gain.gain.value=peak;spatial.pan.value=pan
    src.connect(gain).connect(spatial).connect(target)
    if(target===bus&&kind==='glass')replies.set(src,gain.gain)
    src.onended=()=>{replies.delete(src);src.disconnect();gain.disconnect();spatial.disconnect()}
    src.start(Math.max(when,ctx.currentTime))
  }
  function mix(sun,pause=0){
    background.mix(sun)
    if(Math.abs(soft-pause)>.005){
      soft=pause
      music.gain.setTargetAtTime(1-.67*pause,ctx.currentTime,.27)
      organLevel.gain.setTargetAtTime(1-.67*pause,ctx.currentTime,.27)
    }
  }
  function cancel(){
    for(const [source,level] of replies){
      level.setTargetAtTime(0,ctx.currentTime,.016)
      source.stop(ctx.currentTime+.095)
    }
    replies.clear()
  }
  function answer(slot){
    cancel()
    const t=ctx.currentTime+.014
    for(const [at,n,v] of phrases[slot])note('glass',n,t+at,.046*v,-.36+.44*at,bus)
  }
  // The navigation notes sit below the actual object sounds.
  let last=-1
  function move(slot=0,side=0){
    const t=ctx.currentTime
    if(t-last<.11)return
    last=t
    note('pluck',[62,69,65,72,67][slot],t+.008,.031,side*.28,bus)
  }
  return {tick:background.tick,resting:background.resting,mix,answer,move,cancel}
}

