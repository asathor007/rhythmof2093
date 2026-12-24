import {t} from './i18n.js'
import * as T from '../vendor/three.module.min.js'
import {makeAir,makeLens} from './air.js'
import {makeGround} from './ground.js'
import {pairs,objects,views,icon} from './views.js'

const $=s=>document.querySelector(s)
const {clamp,damp,lerp,smoothstep}=T.MathUtils
const cityName=y=>t(y===2048?'云上花园':'静默街')
const flip=y=>y===2048?2093:2048
const pairedLens={
  rain:[4,14],umbrella:[6,19],bench:[14,19],lamp:[4,11],
  tree:[8,10],air:[5,22],rail:[3,9],radio:[14,28]
}
const wait=ms=>new Promise(resolve=>setTimeout(resolve,ms))
const nextFrame=()=>new Promise(resolve=>requestAnimationFrame(resolve))
const flash='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2 21 12 12 22 3 12Z"/><circle cx="12" cy="12" r="2" fill="currentColor"/></svg>'

async function loadMap(name){
  const tex=await new T.TextureLoader().loadAsync(new URL('../assets/'+name+'.webp',import.meta.url).href)
  tex.colorSpace=T.SRGBColorSpace
  tex.wrapS=tex.wrapT=T.RepeatWrapping
  tex.anisotropy=name==='sky'?1:4
  return tex
}

export function createJourney(renderer,sound,reduced,hooks){
  const room=$('#room'),canvas=renderer.domElement,walk=$('#walk'),lights=$('#lights')
  const help=$('#manual'),caption=$('#words'),action=$('#near'),veil=$('#veil')
  const places=$('#places'),split=$('#split'),dual=$('#dual'),handle=$('#handle'),cross=$('#cross')
  const mobile=matchMedia('(pointer:coarse)').matches
  const lens=makeLens(renderer,mobile)
  const worlds=new Map(),flags=new Set(),touched=new Set(),lines=new Map()
  const look=new T.Vector2(),offset=new T.Vector2(),projected=new T.Vector3()
  const teaLabel='茶桌。按住茶盏，松手放下。可以触碰风铃和纸鹤。'
  let captionKey=''
  let city=null,twin=null,busy=false,slot=0,ratio=.5,drag=null,grip=null
  let now=0,time=0,settle=0,force=true,hideWords=Infinity,paving,echo=Infinity,listening=null
  let lit=-Infinity
  const daylight=()=>twin?ratio:Number(city.day)
  const active=()=>busy||!!city
  const idFor=(place,w=city)=>pairs[place][w.day?0:1]
  const current=()=>idFor(slot)
  const aspectRatio=()=>canvas.clientWidth/Math.max(1,canvas.clientHeight)
  const buttons=pairs.map((_,n)=>{
    const b=document.createElement('button')
    b.onclick=()=>choose(n)
    places.append(b)
    return b
  })
  function shadows(){
    renderer.shadowMap.enabled=true
    renderer.shadowMap.type=T.PCFShadowMap
    renderer.shadowMap.autoUpdate=false
  }
  shadows()
  async function load(year){
    const day=year===2048
    const [module,tex,road]=await Promise.all([
      day?import('./garden.js'):import('./alley.js'),
      loadMap(day?'sky':'wall'),paving??=loadMap('paving').catch(e=>{paving=null;throw e})
    ])
    const scene=new T.Scene()
    const assets={[day?'sky':'wall']:tex,paving:road}
    const world=(day?module.buildGarden:module.buildAlley)(scene,assets)
    if(mobile)scene.traverse(obj=>{
      if(obj.isDirectionalLight&&obj.castShadow)obj.shadow.mapSize.setScalar(day?1280:1024)
    })
    const ground=makeGround(scene,world,day,assets)
    const sky=makeAir(scene,day)
    const eye=new T.PerspectiveCamera(61,1,.035,520)
    return {...world,scene,day,year,ground,sky,eye,first:true,state:0,wet:+!day}
  }
  function district(y){
    if(!worlds.has(y))worlds.set(y,load(y).catch(e=>{worlds.delete(y);throw e}))
    return worlds.get(y)
  }
  function clearEcho(){
    if(Number.isFinite(lit))sound.cancel()
    echo=Infinity
    lit=-Infinity
    delete room.dataset.echo
  }
  function renderCaption(){
    caption.textContent=Array.isArray(captionKey)?captionKey.map(t).join(' · '):t(captionKey)
  }
  function say(text,subtle=false,duration=Infinity){
    clearEcho()
    captionKey=text
    renderCaption()
    caption.className=subtle?'subtle':''
    if(text&&!reduced.matches){
      void caption.offsetWidth
      caption.classList.add('changed')
    }
    hideWords=now+duration
  }
  function guide(show){
    help.hidden=!show
    walk.classList.toggle('show-help',show)
    $('#tips').setAttribute('aria-expanded',String(show))
  }
  function release(){
    drag=grip=null;look.set(0,0)
  }
  function markers(){
    lights.replaceChildren()
    if(slot||twin)return
    for(const q of city.points){
      const n=pairs.findIndex(pair=>pair.includes(q.id))
      const b=document.createElement('button'),title=t(objects[q.id][0])
      b.dataset.id=q.id
      b.setAttribute('aria-label',t('去看')+title)
      b.innerHTML='<span>'+title+'</span>'
      b.onclick=()=>choose(n)
      lights.append(b);q.el=b
    }
  }
  function labelAction(button,id,side=''){
    const verb=t(objects[id][flags.has(id)?3:1])
    button.innerHTML=flash+verb
    button.setAttribute('aria-label',side+verb)
    button.setAttribute('aria-pressed',String(flags.has(id)))
    button.classList.toggle('touched',touched.has(id))
  }
  function label(){
    const id=current(),year=city.year
    room.dataset.year=year;room.dataset.node=id
    const partner=idFor(slot,{day:!city.day})
    $('#home span').textContent=year
    $('#home b').textContent=cityName(year)
    $('#home').title=t('回到折纸茶屋')
    $('#home').setAttribute('aria-label',t('回到折纸茶屋'))
    $('#cross span').textContent=flip(year)
    cross.title=t('去往')+' '+flip(year)+' · '+t(objects[partner][0])
    cross.setAttribute('aria-label',cross.title)
    canvas.setAttribute('aria-label',twin?t('两城叠影。拖动分界，或点下方切换景物。'):cityName(year)+' · '+t(objects[id][0]))
    for(let i=0;i<pairs.length;i++){
      const name=idFor(i),b=buttons[i],other=idFor(i,{day:!city.day})
      const complete=touched.has(name)&&(!twin||touched.has(other))
      const title=t(twin?pairs[i][2]:objects[name][0])
      const description=twin&&i?t(objects[pairs[i][0]][0])+' · '+t(objects[pairs[i][1]][0]):title
      if(b.dataset.id!==name||b.dataset.view!==title){
        b.innerHTML=icon(twin?pairs[i][0]:name)+'<span>'+title+'</span>'+(i?'<i aria-hidden="true"></i>':'')
        b.dataset.id=name;b.dataset.view=title
      }
      b.title=description
      b.setAttribute('aria-label',description+(i?t(complete?'，已触碰':'，尚未触碰'):''))
      b.setAttribute('aria-current',String(i===slot))
      b.classList.toggle('seen',complete)
    }
    action.hidden=!slot||!!twin
    $('#couplet').hidden=!slot||!twin
    if(!action.hidden)labelAction(action,id)
    if(slot&&twin){
      labelAction($('#left-act'),pairs[slot][0],'2048 ')
      labelAction($('#right-act'),pairs[slot][1],'2093 ')
    }
  }
  function describe(){
    const id=current(),pair=pairs[slot]
    if(twin){
      if(!slot)say('拖动分界，看同一刻的两座城',true,6)
      else{
        say([objects[pair[0]][0],objects[pair[1]][0]],true)
        waitForPair(1.45)
      }
    }else if(slot){
      say(lines.get(id)??objects[id][2],!lines.has(id))
    }else{
      say('轻点光点，或选下方一处停留',true,6)
    }
  }
  function waitForPair(seconds){
    const [a,b]=pairs[slot]
    if(!slot||!twin||!touched.has(a)||!touched.has(b))return
    echo=now+seconds
    room.dataset.echo='waiting'
  }
  function answer(){
    say(pairs[slot][3])
    lit=now
    room.dataset.echo=pairs[slot][0]
    sound.answer(slot)
  }
  function cut(){
    if(!reduced.matches)lens.cut()
  }
  function resetView(){
    $('#notice').classList.remove('show')
    release();listening=city;offset.set(0,0);force=true;settle=reduced.matches?0:1
    guide(false)
    for(const w of [city,twin]){
      if(!w)continue
      w.state=+flags.has(idFor(slot,w))
    }
    label();markers();describe()
  }
  function leave(){
    for(const id of ['bench','rail']){
      if(flags.delete(id))lines.delete(id)
    }
  }
  function choose(n){
    if(busy||!city||!pairs[n])return
    sound.move(n,twin?0:city.day?-1:1)
    if(slot!==n){
      cut()
      leave()
      slot=n
    }
    resetView()
  }
  function touch(w=city){
    if(busy||!city||!w||!slot)return
    guide(false)
    const id=idFor(slot,w),on=flags.has(id),o=objects[id]
    if(twin&&((w.day&&ratio<.25)||(!w.day&&ratio>.75)))divide(.5)
    if(listening!==w){
      listening=w
      sound.place(w.year,w.near,flags,daylight())
    }
    if(id==='bench'||id==='rail'){
      cut()
      w.state=+!on
      settle=reduced.matches?0:1
    }
    release()
    if(on)flags.delete(id);else flags.add(id)
    touched.add(id)
    sound.hit(id,!on,twin?w.day?-1:1:0)
    let text=o[on?5:4]
    if(!on&&id==='bench'&&flags.has('lamp'))text='你还记得四十五年后，\n哪一扇窗亮着灯。'
    if(!on&&id==='radio'&&$('#sound').getAttribute('aria-pressed')==='false')hooks.notice('右上角可开启声音')
    lines.set(id,text)
    label();say(text);force=true
    waitForPair(5.6)
  }

  function divide(value){
    ratio=clamp(value,.07,.93)
    handle.style.left=ratio*100+'%'
    handle.setAttribute('aria-valuenow',Math.round(ratio*100))
    const w=canvas.clientWidth
    handle.firstElementChild.style.opacity=w*ratio>(mobile?96:119)?1:0
    handle.lastElementChild.style.opacity=w*(1-ratio)>(mobile?96:119)?1:0
  }
  function setTwin(world){
    twin=world;split.hidden=!twin;grip=null
    room.classList.toggle('between',!!twin)
    dual.setAttribute('aria-pressed',String(!!twin))
    labelDual()
    if(twin)divide(.5)
    else lens.release()
  }
  function labelDual(){
    dual.lastElementChild.textContent=t(twin?'收起':'叠影')
    dual.setAttribute('aria-label',t(twin?'收起叠影':'叠影'))
    dual.title=t(twin?'收起叠影 · 空格':'两个年代同时看 · 空格')
  }
  async function compare(){
    if(!city||busy)return
    sound.move(twin?0:3)
    busy=true;release();guide(false)
    try{
      if(twin){
        cut();setTwin(null)
      }else{
        dual.lastElementChild.textContent=t('稍等')
        const other=await district(flip(city.year))
        cut();setTwin(other)
      }
      resetView();dual.blur()
    }catch(error){
      setTwin(null);hooks.notice('另一个年代还没准备好，请重试');console.error(error)
    }finally{busy=false}
  }
  function tea(question){
    clearEcho()
    city=null;slot=0;walk.hidden=dual.hidden=cross.hidden=true
    lens.release(true)
    room.classList.remove('walking')
    delete room.dataset.year;delete room.dataset.node
    $('#home span').textContent='2093';$('#home b').textContent=t('折纸茶屋');$('#home').title=t('回到最初')
    canvas.setAttribute('aria-label',t(teaLabel))
    hooks.exit(question)
  }
  async function travel(next,question=false){
    if(busy)return
    sound.move(next===2048?1:next?2:0,next===2048?-1:next?1:0)
    busy=true;release();guide(false)
    if(document.activeElement instanceof HTMLButtonElement)document.activeElement.blur()
    const changeYear=city&&next
    let loading
    try{
      if(!changeYear){
        veil.classList.toggle('sun',next===2048)
        veil.classList.add('in')
        loading=setTimeout(()=>{veil.textContent=next?cityName(next):t('折纸茶屋')},740)
        if(!reduced.matches)await wait(435)
      }else{
        $('#cross span').textContent='···'
      }
      if(next){
        const dest=await district(next)
        if(changeYear)cut()
        else slot=0
        if(twin)setTwin(null)
        if(city)leave()
        city=dest
        walk.hidden=dual.hidden=cross.hidden=false;room.classList.add('walking')
        hooks.enter();resetView()
        city.wet=+(!city.day||flags.has('rain'))
        draw(0,true)
      }else{
        if(twin)setTwin(null)
        leave();tea(question)
      }
    }catch(error){
      console.error(error)
      if(twin)setTwin(null)
      tea(false)
      hooks.notice('暂时无法进入，请回茶屋重试')
    }finally{
      clearTimeout(loading);veil.textContent=''
      if(!changeYear){await nextFrame();await nextFrame();veil.classList.remove('in')}
      busy=false
    }
  }

  // A small angular offset is the only visitor-controlled camera transform.
  // The eye is interpolated strictly between the two authored poses of a node.
  const values=new Float32Array(7)
  function frame(w,dt){
    const {eye,day}=w,id=idFor(slot,w),shot=views[id]
    const aspect=aspectRatio(),narrow=1-smoothstep(aspect,.52,1.28)
    const on=+flags.has(id)
    const before=w.state
    w.state=reduced.matches?on:damp(w.state,on,3.5,dt)
    for(let i=0;i<7;i++){
      const a=lerp(shot.wide[i],shot.tall[i],narrow)
      const b=shot.after?lerp(shot.after[i],shot.portrait[i],narrow):a
      values[i]=lerp(a,b,w.state)
    }
    // The subjects stay put as the seam moves. Only entering split changes framing.
    const paired=slot&&twin
    if(paired){
      if(id==='lamp')values[3]-=.29
      if(id==='radio')values[3]-=.07
    }
    eye.position.fromArray(values)
    eye.lookAt(values[3],values[4],values[5])
    eye.rotation.reorder('YXZ')
    eye.rotation.y+=offset.x*lerp(1,.6,narrow)
    eye.rotation.x+=offset.y
    eye.fov=values[6]+settle*3.4
    const short=canvas.clientHeight<535&&aspect>1.2
    if(paired){
      const [wide,tall]=pairedLens[id]
      eye.fov=Math.min(103,eye.fov+lerp(wide,tall,narrow))
    }
    const shift=paired?(day?-1:1)*lerp(.223,.247,narrow):0
    const lift=slot?(short?.125:.078):0
    eye.setViewOffset(aspect,1,-shift*aspect,lift,aspect,1)
    eye.updateMatrixWorld()
    const near={}
    for(const q of w.points){
      const dx=q.x-eye.position.x,dz=q.z-eye.position.z,distance=Math.hypot(dx,dz)
      const yaw=eye.rotation.y
      near[q.id]={distance,pan:clamp((Math.cos(yaw)*dx-Math.sin(yaw)*dz)/Math.max(1,distance),-1,1)}
      if(w===city&&!slot&&!twin){
        const e=q.el
        projected.set(q.x,q.y,q.z).project(eye)
        const visible=day||q.id==='umbrella'||q.id==='air'
        e.hidden=!visible||projected.z>=1||projected.z<0||Math.abs(projected.x)>1-54/canvas.clientWidth||Math.abs(projected.y)>.50
        if(!e.hidden){
          e.style.left=(1+projected.x)*50+'%'
          e.style.top=(1-projected.y)*50+'%'
        }
      }
    }
    w.wet=damp(w.wet,+(!day||flags.has('rain')),1.65,dt)
    w.sky(time,dt,w.wet,flags,near)
    w.update(time,dt,eye,flags)
    if(w.first)renderer.shadowMap.needsUpdate=true
    const moving=Math.abs(w.state-before)>.0001||settle>.002||offset.distanceToSquared(look)>1e-7||!!drag
    w.ground.reflect(renderer,eye,time,w.wet,now,w.first||force,moving,mobile)
    w.first=false
    w.near=near
  }
  function draw(dt,evenIfBusy=false){
    if(!city||(busy&&!evenIfBusy))return
    now+=dt;time+=dt*(reduced.matches?.085:1)
    settle=damp(settle,0,3,dt)
    offset.lerp(look,reduced.matches?1:1-Math.exp(-dt*(drag?19:5.5)))
    if(now>=hideWords){caption.classList.add('vanish');hideWords=Infinity}
    if(!help.hidden&&Number.isFinite(echo))echo+=dt
    if(now>=echo&&twin&&slot)answer()
    frame(city,dt)
    if(twin)frame(twin,dt)
    const zoom=current()==='rail'&&flags.has('rail')&&!twin?1:0
    const age=(now-lit)/5.8
    lens(city.scene,city.eye,city.day,time,dt,zoom,twin,ratio,
      twin&&age<1?age:-1,reduced.matches?0:slot)
    sound.place(listening.year,listening.near,flags,daylight())
    force=false
  }
  function key(e){
    if(!active())return false
    if(busy||e.metaKey||e.altKey||e.ctrlKey)return true
    if(e.key==='Escape'||e.key==='Home'){
      e.preventDefault()
      if(!help.hidden)guide(false)
      else if(twin)compare()
      else if(slot)choose(0)
      else travel(0)
      return true
    }
    if(e.code==='Space'&&e.target instanceof HTMLButtonElement&&e.target.matches(':focus-visible'))return true
    const n=/^Digit[0-4]$/.test(e.code)?Number(e.key):-1
    const handlers={KeyQ:()=>travel(flip(city.year)),KeyE:touch,Space:compare,KeyH:()=>guide(help.hidden),
      KeyR:()=>travel(0,true),KeyF:()=>$('#full').click()}
    const run=n>=0?()=>choose(n):handlers[e.code]
    if(run){e.preventDefault();if(!e.repeat)run()}
    return true
  }
  handle.onpointerdown=e=>{
    if(e.button!==0||grip||!twin||busy)return
    handle.setPointerCapture(e.pointerId)
    grip={id:e.pointerId,x:e.clientX,at:ratio,width:canvas.clientWidth}
  }
  handle.onpointermove=e=>{
    if(grip?.id===e.pointerId)divide(grip.at+(e.clientX-grip.x)/grip.width)
  }
  handle.onkeydown=e=>{
    if(e.key!=='ArrowLeft'&&e.key!=='ArrowRight')return
    e.stopPropagation();e.preventDefault();divide(ratio+(e.key==='ArrowLeft'?-.04:.04))
  }
  canvas.addEventListener('pointerdown',e=>{
    if(!city||busy||e.button!==0||drag)return
    if(!help.hidden){guide(false);return}
    canvas.setPointerCapture(e.pointerId)
    drag={id:e.pointerId,x:e.clientX,y:e.clientY,moved:false}
  })
  canvas.addEventListener('pointermove',e=>{
    if(e.pointerId!==drag?.id)return
    const dx=e.clientX-drag.x,dy=e.clientY-drag.y
    if(Math.hypot(dx,dy)>(mobile?8:5))drag.moved=true
    if(!drag.moved)return
    const scale=slot?.28:.59
    look.set(scale*Math.tanh(3*dx/canvas.clientWidth),scale*.52*Math.tanh(3*dy/canvas.clientHeight))
  })
  function end(e){
    if(e.pointerId===grip?.id)grip=null
    if(e.pointerId!==drag?.id)return
    const tap=!drag.moved&&e.type==='pointerup'
    drag=null;look.set(0,0)
    if(tap&&slot&&city){
      const box=canvas.getBoundingClientRect()
      const at=(e.clientX-box.left)/box.width,y=(e.clientY-box.top)/box.height-.42
      const w=!twin||city.day===(at<ratio)?city:twin
      const x=at-(twin?w.day?.26:.74:.5)
      if(Math.abs(x)<Math.min(.43,.39/aspectRatio())&&Math.abs(y)<.28)touch(w)
    }
  }
  for(const type of ['pointerup','pointercancel','lostpointercapture'])window.addEventListener(type,end)
  for(const type of ['orientationchange','pagehide','blur'])window.addEventListener(type,release)
  window.addEventListener('resize',()=>{if(twin)divide(ratio);force=true})
  document.addEventListener('visibilitychange',release)
  $('#tips').onclick=()=>{sound.move(0);guide(help.hidden)}
  $('#put').onclick=()=>travel(0,true)
  cross.onclick=()=>travel(flip(city.year))
  dual.onclick=compare
  action.onclick=()=>touch()
  $('#left-act').onclick=()=>touch(city.day?city:twin)
  $('#right-act').onclick=()=>touch(city.day?twin:city)
  function restore(){
    release();shadows();lens.release(true)
    if(city){city.first=force=true;if(twin)twin.first=true;draw(0,true)}
  }
  function localize(){
    labelDual()
    if(!city)return
    label()
    renderCaption()
    if(!slot&&!twin){markers();force=true}
  }
  return {travel,draw,active,key,restore,localize}
}
