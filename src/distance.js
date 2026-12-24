import {organ} from './organ.js'

// 《隔了四十五年 · 穹顶长章》 The same three attacks, forty-five seconds apart.
// 64 bpm · two bars of 4/4 · 3 + 2 + 3 beats. Zero means leave the key alone.
const beat=60/64, period=8*beat
const keys=[62,69,62], steps=[0,3,5]
const hand=[
  // 0:00   一个人先弹。琴键松开，管风琴才慢慢进来。
  [.82,.60,.55], [.78,.67,.46], [.74,.57,  0],
  [.59,.74,.51], [.76,.56,.48], [.57,.45,  0],
  // 0:45   完全相同的起句。下方的和声换了，第二拍组渐重。
  [.82,.60,.55], [.76,.74,.58], [.66,.79,.49],
  [.80,.85,.54], [.84,.69,.63], [.59,  0,.44],
  // 1:30   第三次重逢。第五句把上行的和声交给管风琴。
  [.82,.60,.55], [.79,.78,.62], [.91,.75,.65],
  [.74,.70,  0], [.81,.63,.47],
  // 2:07.5  两句只留给管风琴。随后钢琴由三次落键减到单独的 D。
  [  0,  0,  0], [  0,  0,  0],
  [.64,.52,.47], [.49,.36,  0], [.34,  0,  0],
  // 2:45   第一小句等尾声散尽，第二小句彻底留空。
  [  0,  0,  0], [  0,  0,  0]
]
export const duration=hand.length*period

// Lasting pipes: [first phrase, length in phrases, strength, keys low to high].
// Hold common pitches instead of re-striking a block chord on every bar line.
const banks=[
  [ .36,1.64,.42,50,57], [1,1,.40,38],
  [2,2,.58,34,53], [2,1.92,.38,50],
  [4,1,.55,41,48,57], [5,1,.48,36,55],
  [6,2,.68,38,45], [6,3,.50,53],
  [8,1,.72,34,50], [9,1,.69,41,48,57],
  [10,1,.74,36,43,52], [11,1,.53,33,50],
  [12,1,1,34,41,50], [12,1,.58,53],
  [13,1,1,36,43,52],
  [14,1,.96,38,45], [14.27,1.73,.81,53],
  [15,1,1,34,41,50], [16,1,1,36,43,52],
  // Tie the low D and A through both halves of the crest. The third
  // releases to a suspended fourth, then returns under the high pipes.
  [17,3.7,1,38,45], [17.18,.8,.82,53],
  [17.92,.77,.78,55], [18.63,1.34,.84,53],
  [19.45,2.14,.52,50,57]
]
const tau=2*Math.PI
const hz=n=>440*2**((n-69)/12)
const ease=x=>x<0?0:x>1?1:x*x*(3-2*x)
function random(seed){
  return ()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/2147483648-1}
}

// Two prepared keys. Three strings share a hammer, with individual tuning,
// dispersive upper partials and a slower, sympathetic tail. Everything beyond
// the hammer is pitched. We never run an ambient noise loop.
function felt(ctx,n){
  const sr=24000,len=Math.ceil(sr*7.43),out=ctx.createBuffer(2,len,sr)
  const l=out.getChannelData(0),r=out.getChannelData(1)
  const rand=random(n*2093),f=hz(n),stiff=n===62?.00022:.00031
  function mode(freq,amp,t60,start,pan,phase){
    const w=tau*freq/sr,d=Math.exp(-6.908/(sr*t60)),p=2*d*Math.cos(w),q=d*d
    const end=Math.min(len,start+Math.round(t60*sr*1.25))
    let s=amp*Math.sin(phase),prev=amp*Math.sin(phase-w)/d
    const left=Math.sqrt(1-pan),right=Math.sqrt(1+pan)
    for(let i=start;i<end;i++){
      const v=s*Math.min(1,(i-start)/160)
      l[i]+=v*left;r[i]+=v*right
      const next=p*s-q*prev
      prev=s;s=next
    }
  }
  const partial=[1,.59,.31,.24,.105,.039,.024,.011,.012,.017,.009,.005]
  for(let i=0;i<partial.length;i++){
    const k=i+1,pitch=f*k*Math.sqrt((1+stiff*k*k)/(1+stiff))
    const phase=rand()*.45
    for(const [detune,level,pan,decay] of [[0,.53,-.08,1],[-1.28,.31,-.54,.81],[1.55,.27,.62,1.05]]){
      const life=decay*(n===62?7.9:6.8)/(1+.32*i+.053*i*i)
      mode(pitch*2**(detune/1200),partial[i]*level,life,Math.round(16+rand()*8),pan,phase)
    }
    mode(pitch*1.0007,partial[i]*.56,.95/(1+i*.16),0,.02,phase+.4)
  }
  // A faint wooden soundboard impulse, struck through felt.
  for(const m of [112,176,258,394,687,1021])mode(m,.027,.13+.04*rand(),0,.27*rand(),rand())
  let wood=0,peak=0
  for(let i=0;i<len;i++){
    wood=i<1700?wood+(rand()-wood)*.19:0
    const tap=wood*.092*Math.max(0,1-i/1700)**3
    const env=ease(i/235)*ease((len-i)/13200)
    l[i]=(l[i]+tap)*env;r[i]=(r[i]+tap)*env
    peak=Math.max(peak,Math.abs(l[i]),Math.abs(r[i]))
  }
  for(let i=0;i<len;i++){l[i]/=peak;r[i]/=peak}
  return out
}

// Only the music reaches this longer, darker acoustic space. The objects
// still ring inside the original tea room. The late field has no dry input.
function hall(ctx,out){
  const dry=ctx.createGain(),wet=ctx.createGain(),verb=ctx.createConvolver()
  const sr=ctx.sampleRate,frames=Math.floor(sr*5.25),ir=ctx.createBuffer(2,frames,sr)
  for(let ch=0;ch<2;ch++){
    const a=ir.getChannelData(ch),rand=random(2048+ch*45)
    let high=0,low=0
    const amp=.0102*Math.sqrt(44100/sr)
    for(let i=Math.floor(.061*sr);i<frames;i++){
      const t=i/sr-.061
      high+=(rand()-high)*Math.min(.8,26500/sr)
      low+=(high-low)*Math.min(.5,6500/sr)
      a[i]=amp*ease(t*6)*(low*Math.exp(-1.13*t)+.64*(high-low)*Math.exp(-2.4*t))*ease((frames-i)/(.3*sr))
    }
    for(const [t,g] of [[.046,.21],[.079,-.14],[.121,.121],[.172,.085],[.29,-.054]]){
      a[Math.round(sr*(t+ch*.009+rand()*.003))]+=g
    }
  }
  verb.normalize=false;verb.buffer=ir
  wet.gain.value=.65
  dry.connect(out);dry.connect(verb).connect(wet).connect(out)
  return dry
}

export function distance(ctx,out,organOut){
  const stage=hall(ctx,out),piano=new Map()
  const pipes=organ(ctx,organOut,beat)
  const start=ctx.currentTime+.095
  let index=0
  function strike(n,t,velocity){
    if(!velocity||t<ctx.currentTime-.061)return
    const source=ctx.createBufferSource(),volume=ctx.createGain(),tone=ctx.createBiquadFilter()
    if(!piano.has(n))piano.set(n,felt(ctx,n))
    source.buffer=piano.get(n)
    tone.type='lowpass'
    tone.Q.value=-3
    tone.frequency.value=850+velocity*2450
    volume.gain.value=velocity*(n===62?.078:.070)
    source.connect(tone).connect(volume).connect(stage)
    source.onended=()=>{source.disconnect();tone.disconnect();volume.disconnect()}
    source.start(t)
  }
  function plan(i){
    const k=i%hand.length,time=start+i*period
    for(let j=0;j<3;j++)strike(keys[j],time+beat*steps[j],hand[k][j])
    for(const [at,len,level,...notes] of banks){
      if(Math.floor(at)===k)pipes.bank(notes,time+period*(at-k),len*period,level,at)
    }
    pipes.lastChapter(k,time)
  }
  function tick(horizon=ctx.currentTime+1.15){
    index=Math.max(index,Math.floor((ctx.currentTime-start)/period))
    while(start+index*period<horizon)plan(index++)
  }
  // Let automatic environmental sounds decay before the last silent phrase.
  // Like tick(), this clock stops on mute and when the page is hidden.
  function resting(){
    return (ctx.currentTime-start)%duration >= duration-period-3.5
  }
  return {tick,mix:pipes.mix,resting}
}
