// 《隔了四十五年 · 穹顶长章》
// The piano remains in the room. These pipes have a centre, two lateral
// divisions and a distant loft. The pedal stays dry and on the centre line.
const tau=2*Math.PI
const ease=x=>x<=0?0:x>=1?1:x*x*(3-2*x)
const hz=n=>440*2**((n-69)/12)

// Build one diffuse field in seconds, at a reference sample rate. Resampling
// the same response preserves the colour of a held pipe at 44.1 and 48 kHz.
function ceiling(ctx){
  const sr=ctx.sampleRate,base=24000,length=6.6
  const ir=ctx.createBuffer(2,Math.floor(sr*length),sr)
  const a=new Float32Array(Math.ceil(length*base)+2)
  for(let ch=0;ch<2;ch++){
    let seed=89483+ch*2093,bright=0,dark=0
    for(let i=0;i<a.length;i++){
      const t=i/base-.078
      if(t<0){a[i]=0;continue}
      seed=(Math.imul(1664525,seed)+1013904223)>>>0
      bright+=(seed/2147483648-1-bright)*.75
      dark+=(bright-dark)*.27
      const v=dark*Math.exp(-1.01*t)+.75*(bright-dark)*Math.exp(-1.92*t)
      a[i]=.015*ease(t/.144)*v*ease((length-t-.078)/.58)
    }
    const dst=ir.getChannelData(ch)
    for(let j=0;j<dst.length;j++){
      const x=j*base/sr,k=Math.floor(x)
      dst[j]=(a[k]+(a[k+1]-a[k])*(x-k))*base/sr
    }
    // Reflections from the two walls arrive before the long decay.
    for(const [t,g] of [[.034,.245],[.058,-.17],[.097,.14],[.153,-.113],[.231,.084]]){
      dst[Math.round(sr*(t+ch*(g>0?.012:-.009)))]+=g
    }
  }
  return ir
}
// Raise the existing lateral component by 2.9 dB. The centre line and the
// mono sum are invariant under the width matrix. A mono input stays mono.
function perspective(ctx,destination){
  const input=ctx.createGain(),channels=ctx.createChannelSplitter(2)
  const sides=ctx.createChannelMerger(2)
  input.gain.value=1.12
  input.connect(channels)
  for(let ch=0;ch<2;ch++){
    const same=ctx.createGain(),opposite=ctx.createGain()
    same.gain.value=1.2;opposite.gain.value=-.2
    channels.connect(same,ch);same.connect(sides,0,ch)
    channels.connect(opposite,ch);opposite.connect(sides,0,1-ch)
  }
  sides.connect(destination)
  return input
}
function space(ctx,destination){
  const out=perspective(ctx,destination)
  const node=(level=1)=>{const g=ctx.createGain();g.gain.value=level;return g}
  const verb=ctx.createConvolver(),clear=ctx.createBiquadFilter()
  const loft=ctx.createBiquadFilter()
  verb.normalize=false;verb.buffer=ceiling(ctx)
  clear.type='highpass';clear.frequency.value=154;clear.Q.value=-3
  clear.connect(verb).connect(out)
  loft.type='lowpass';loft.frequency.value=3850;loft.Q.value=-3
  function division(direct,send,delay=0){
    const input=node()
    let source=input
    if(delay){
      source=ctx.createDelay(.2)
      source.delayTime.value=delay
      input.connect(source)
    }
    source.connect(node(direct)).connect(out)
    if(send)source.connect(node(send)).connect(clear)
    return input
  }
  loft.connect(division(.52,1.02,.093))
  return {
    pedal:division(1,0),nave:division(.96,.36),loft,
    side:division(.82,.67,.028),sun:division(.82,.70,.038),dusk:division(.88,.55,.055)
  }
}

function colours(ctx){
  function wave(coeff,angle){
    const im=Float32Array.from([0,...coeff],(v,i)=>v*Math.cos(i*i*angle))
    const re=Float32Array.from([0,...coeff],(v,i)=>v*Math.sin(i*i*angle))
    return ctx.createPeriodicWave(re,im)
  }
  return {
    pedal:wave([1,.64,.29,.2,.083,.05,.012],.095),
    principal:wave([1,.58,.33,.17,.104,.052,.044,.026,.011],.103),
    wood:wave([1,.088,.39,.044,.136,.033,.047,.009,.015],.257),
    flute:wave([1,.29,.13,.05,.023,.013,.007],.188),
    string:wave([.85,.61,.43,.241,.17,.115,.078,.051,.036,.024,.014,.009],.065),
    crown:wave([1,.41,.23,.09,.04,.018,.008],.134)
  }
}

// Seconds from 1:30. The nave rises in two waves, with room to breathe
// between them. The keyboard has its own dynamics throughout.
const swell=[
  [0,.49],[5,.58],[9,.70],[14,.93],[19,1.04],[22,1],
  [25,1.13],[30,1.27],[34,1.43],[38,1.56],[41,1.71],
  [45,1.57],[48,1.63],[51.5,1.77],[54,1.67],[57,1.29],
  [60,1.04],[64,.80],[69,.52],[72,.29],[74.6,0]
]
function line(points,x){
  for(let i=1;i<points.length;i++){
    const [t,v]=points[i], [before,y]=points[i-1]
    if(x<=t)return y+(v-y)*ease((x-before)/(t-before))
  }
  return points[points.length-1][1]
}

// One held line per row. Positions are seconds from 1:30 in the complete cue.
// [rank, position, MIDI key, gain, pan, tuning in cents, envelope]
// Common D and A connect the moving bass. The distant pipes hand the
// upper line to one another instead of restarting on the phrase boundary.
const finalRanks=[
  ['wood','side',57,.009,-.49,-1.6,[[0,0],[5,.47],[12,.53],[19,.79],[28,.85],[36,.63],[43,1],[50,.88],[55,.92],[64,.36],[70,0]]],
  ['flute','loft',62,.008,.6,2.7,[[2,0],[9,.64],[15,.43],[24,.9],[31,.57],[39,.98],[46,.77],[53,1],[62,.4],[68,0]]],
  ['string','side',55,.009,.64,2.4,[[7.1,0],[10,.42],[14,.91],[16,0]]],
  ['flute','loft',64,.008,-.57,-2.2,[[7.9,0],[14,.77],[16,.80],[19,0]]],

  // 1:45 — a first, smaller rise. Hold the F through the move to B-flat.
  ['pedal','pedal',26,.021,0,0,[[14.3,0],[18,.66],[20,.82],[23,0]]],
  ['wood','side',50,.012,.04,-2.2,[[14.7,0],[19,.64],[26,.87],[30.8,0]]],
  ['string','side',57,.014,.68,2.1,[[15.6,0],[20,.51],[25,.69],[31,.42],[38,.84],[43,.95],[48,.8],[53,1],[61,.44],[67,0]]],
  ['principal','loft',65,.012,.64,1.7,[[17,0],[22,.38],[27.6,.84],[30.5,0]]],
  ['flute','loft',69,.011,-.63,3.6,[[20,0],[26,.61],[31,.43],[37,.77],[42,.96],[46,.66],[51,1],[56,.72],[62,0]]],
  ['wood','side',48,.012,-.33,1.1,[[29.5,0],[32,.8],[36,.87],[38.6,0]]],
  ['principal','loft',64,.014,.64,1.7,[[29.5,0],[33,.73],[36,.84],[39,0]]],
  ['string','side',55,.013,.58,-2.6,[[29.9,0],[33,.55],[36,.94],[38.8,0]]],

  // 2:07.5 — four bars without piano. Sustain D under the F–G–F
  // suspension. The side pipes widen first, the loft peaks a bar later.
  ['pedal','pedal',26,.034,0,0,[[36.7,0],[39,.78],[42,.97],[46,.88],[51,1],[55,.88],[60,.61],[66,.32],[72,0]]],
  ['wood','side',50,.015,.04,-2.2,[[37,0],[40,.81],[43,1],[48,.81],[53,1],[59,.71],[64,.5],[69,.31],[74,0]]],
  ['string','loft',62,.018,-.59,-3.2,[[30,0],[35,.45],[38,.77],[41.5,1],[46,.76],[52,.97],[56,.76],[61,.53],[66,.29],[72,0]]],
  ['principal','side',69,.014,.44,-1.2,[[32,0],[37,.57],[41,1],[46,.85],[52,.96],[58,.66],[63,0]]],
  ['crown','side',74,.010,-.59,1.1,[[34,0],[38,.59],[41.7,.96],[45,.68],[50,.87],[53,1],[57,.41],[63,0]]],
  ['principal','loft',65,.016,.64,1.7,[[37.8,0],[40,.77],[42,1],[45.6,0]]],
  ['string','side',53,.018,.58,-2.6,[[37.9,0],[39.9,.84],[42,1],[45.2,0]]],
  ['principal','loft',67,.015,.64,1.7,[[44,0],[46.3,.91],[48.3,1],[50.6,0]]],
  ['string','side',55,.017,.58,-2.6,[[44.2,0],[46,.94],[48.5,.97],[50.6,0]]],
  ['crown','loft',81,.0067,.69,-1.8,[[38.5,0],[42,.66],[45,.46],[49,.81],[52,1],[55,.74],[59,0]]],

  // 2:19.5 — resolution and release. The high ranks lift first.
  ['principal','loft',65,.016,.64,1.7,[[49,0],[51.7,1],[54,.91],[58,.51],[62,0]]],
  ['string','side',53,.018,.58,-2.6,[[49.4,0],[52,1],[55,.84],[59,.54],[64,.29],[68.5,0]]],
  ['wood','loft',57,.006,.48,1.4,[[56,0],[62,.84],[68,.68],[72,.29],[75,0]]]
]

export function organ(ctx,out,beat){
  const bus=space(ctx,out),stops=colours(ctx)
  let last=-1
  bus.sun.gain.value=bus.dusk.gain.value=.68
  function pipe(n,t,span,peak,kind,where,cents,pan,envelope){
    const osc=ctx.createOscillator(),amp=ctx.createGain(),position=ctx.createStereoPanner()
    osc.setPeriodicWave(stops[kind])
    osc.frequency.value=hz(n)
    osc.detune.value=cents
    position.pan.value=pan
    const shape=new Float32Array(Math.ceil(span*40)+1)
    for(let i=0;i<shape.length;i++){
      const x=i*span/(shape.length-1)
      shape[i]=peak*envelope(x)
    }
    shape[0]=shape[shape.length-1]=0
    amp.gain.setValueCurveAtTime(shape,t,span)
    osc.connect(amp).connect(position).connect(bus[where])
    osc.onended=()=>{osc.disconnect();amp.disconnect();position.disconnect()}
    osc.start(t);osc.stop(t+span)
  }
  function bank(keys,t,span,level,at){
    const final=at>=12
    keys.forEach((n,i)=>{
      const bass=n<44,side=i%2?1:-1
      const gain=level*(bass?.0235:.0142)*(i===0?1:.84)
      function voice(offset,relative,rank,where,cents,pan,delay,attack,release){
        const length=span+release*.55
        pipe(n+offset,t+delay,length,gain*relative,rank,where,cents,pan,x=>{
          const pulse=.5+.5*Math.cos(tau*(x/beat-.13))
          const force=final?line(swell,(at-12)*8*beat+x):.84+.16*Math.sin(Math.PI*x/length)
          const breath=where==='sun'?.105:where==='dusk'?.053:.066
          const air=ease(x/attack)*ease((length-x)/release)
          return air*force*(1-breath*(1-pulse*pulse))
        })
      }
      voice(0,1,'principal','nave',0,bass?0:side*.14,0,1.43,2.2)
      voice(bass?24:12,.47,'flute','sun',2.55*side,side*.64,.085,2.28,2.43)
      voice(bass?12:0,.68,'wood','dusk',-3.4*side,-side*.53,.17,1.81,2.57)
      // An open rank sits across the nave in both cities. It cannot disappear
      // when the user drags the partition to either extreme.
      if(i===0)voice(bass?12:0,.44,'string','side',2.26,.55,.29,2.58,2.91)
      if(i===keys.length-1)voice(bass?24:12,.46,'flute','loft',-2.1,-.61,.51,2.79,3.14)
    })
  }
  function lastChapter(k,t){
    if(k<12)return
    const block=(k-12)*beat*8
    for(const [rank,where,n,gain,pan,cents,curve] of finalRanks){
      const begin=curve[0][0],length=curve.at(-1)[0]-begin
      if(begin<block||begin>=block+8*beat)continue
      pipe(n,t+begin-block,length,gain,rank,where,cents,pan,x=>line(curve,begin+x))
    }
  }
  function mix(value){
    if(Math.abs(last-value)<.001)return
    last=value
    bus.sun.gain.setTargetAtTime(.035+.965*Math.sin(value*Math.PI*.5),ctx.currentTime,.42)
    bus.dusk.gain.setTargetAtTime(.035+.965*Math.cos(value*Math.PI*.5),ctx.currentTime,.54)
  }
  return {bank,lastChapter,mix}
}
