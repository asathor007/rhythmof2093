import * as T from '../vendor/three.module.min.js'
import {makeCup} from './porcelain.js'
import {makeRoom,paperShadow,makeMist,makeRain} from './weather.js'
import {makeCrane} from './crane.js'
import {makeBell} from './bell.js'

const vec=(x=0,y=0)=>new T.Vector2(x,y)
const mix=T.MathUtils.lerp,smooth=T.MathUtils.smoothstep
const value=v=>({value:v})
const origin=new T.Vector3(0,.491,0)

export async function createStage(canvas){
  const renderer=new T.WebGLRenderer({canvas,antialias:true,powerPreference:'high-performance',alpha:false})
  const scene=new T.Scene(),camera=new T.PerspectiveCamera(31,1,.012,60)
  const loader=new T.TextureLoader()
  const [day,street,glaze]=await Promise.all(['day','street','glaze'].map(s=>loader.loadAsync(new URL('../assets/'+s+'.webp',import.meta.url).href)))
  day.anisotropy=glaze.anisotropy=Math.min(8,renderer.capabilities.getMaxAnisotropy())
  // Preserve wood fibres and wet reflections beyond the original view on a wide drag.
  for(const map of [day,street,glaze])map.wrapS=map.wrapT=T.MirroredRepeatWrapping
  const U={
    day:value(day),street:value(street),glaze:value(glaze),
    t:value(0),depth:value(0),rain:value(0),shower:value(0),hover:value(0),impulse:value(25),fold:value(0),
    drift:value(vec()),ripple:value(vec()),screen:value(vec()),framing:value(new T.Vector4(1,1,0,0)),
    aspect:value(1),initial:value(new T.Matrix4()),px:value(1),paperFoot:value(vec())
  }
  const bowl=makeCup(U),crane=makeCrane(),bell=makeBell(),mist=makeMist(U),rain=makeRain(U)
  const room=makeRoom(U),shadow=paperShadow(crane.object)
  const cord=new T.Mesh(new T.CylinderGeometry(.006,.006,1,10),new T.MeshBasicMaterial({color:0x36271d}))
  scene.add(cord,room.object,bowl,crane.object,shadow.object,bell.object,mist,rain)
  let width,height,aspect,small,dist,baseX,baseY,baseAngle,focal,diameter
  const eyes=new T.Vector3(),at=new T.Vector3()
  const motion=vec()
  function place(d,x,y){
    const rise=smooth(d,.015,.93)
    const pan=1-smooth(d,.03,.61)
    const approach=smooth(d,0.,.51)-smooth(d,.51,1.)
    const tilt=mix(baseAngle,1.38,rise)+.105*approach
    const near=Math.min(.715,1.21/Math.hypot(1,aspect))
    const path=d<.55?mix(dist,2.48,smooth(d,0.,.77)):mix(mix(dist,2.48,smooth(.55,0.,.77)),near,1-((1-d)/.45)**1.48)
    const r=path+(small?approach*Math.max(0,1.774/(aspect*.768)-(.22*dist+1.94)):0)
    const turn=x*.135*pan
    eyes.set(Math.sin(turn)*Math.cos(tilt)*r,Math.sin(tilt)*r+y*.255*pan,Math.cos(turn)*Math.cos(tilt)*r).add(origin)
    at.copy(origin)
    at.x-=x*.016*pan
    camera.position.copy(eyes)
    camera.lookAt(at)
    const half=approach
    const cx=mix(baseX,.5,rise)+half*(small?.024:.109)
    const cy=mix(baseY,.5,rise)+half*(small?.093:0.)
    camera.setViewOffset(width,height,(.5-cx)*width,(.5-cy)*height,width,height)
    camera.updateProjectionMatrix()
    camera.updateMatrixWorld()
  }
  const ray=new T.Raycaster()
  const floor=new T.Plane(new T.Vector3(0,1,0),0)
  function floorAt(x,y){
    ray.setFromCamera(vec(2*x-1,1-2*y),camera)
    return ray.ray.intersectPlane(floor,new T.Vector3())
  }
  function resize(){
    width=canvas.clientWidth;height=canvas.clientHeight;aspect=width/height
    small=aspect<=1
    const budget=matchMedia('(pointer:coarse)').matches?1800000:3700000
    const pixelRatio=Math.min(2,devicePixelRatio||1,Math.sqrt(budget/(width*height)))
    renderer.setDrawingBufferSize(width,height,pixelRatio)
    renderer.getDrawingBufferSize(U.screen.value)
    U.aspect.value=aspect; U.px.value=pixelRatio*Math.max(.67,Math.min(1.4,height/992))
    const crop=Math.min(1,aspect/1.599)
    const bias=small?.646:.46
    U.framing.value.set(crop,1,(1-crop)*bias,0)
    baseX=small?.397:.628
    baseY=small?.69:.652
    diameter=small?Math.min(.396*width,.304*height):Math.min(.224*width,.309*height)
    focal=1.774*height;dist=focal/diameter
    baseAngle=small?.227:.171
    camera.fov=2*Math.atan(.5*height/focal)*180/Math.PI
    place(0,0,0)
    U.initial.value.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse)
    const edge=floorAt(.5,.668)
    room.table.position.set(0,0,edge.z+14)
    room.table.userData.edge=edge.z
    const paperX=small?.802:.86
    const paperY=small?baseY+.375*diameter/height:.654+.345*diameter/height
    const foot=floorAt(paperX,paperY)
    const scale=small?Math.min(.276*width,.19*height):Math.min(.171*width,.27*height)
    crane.object.position.copy(foot)
    crane.object.rotation.y=small?.15:.114
    crane.object.scale.setScalar(scale/focal*camera.position.distanceTo(foot)*.972)
    U.paperFoot.value.set(foot.x,foot.z)
    const bellX=small?.879:Math.min(.895,1-Math.min(.205,120/width))
    const bellWidth=small?Math.min(width*.118,.074*height):Math.min(.066*width,.105*height)
    const extra=small&&matchMedia('(pointer:coarse)').matches?
      Math.max(66,document.querySelector('header').getBoundingClientRect().bottom+5):
      Math.max(-.005*height, Math.min(.08*height,57-.41*bellWidth))
    ray.setFromCamera(vec(2*bellX-1,1-2*extra/height),camera)
    const anchor=ray.ray.at(dist*1.43,new T.Vector3())
    bell.object.position.copy(anchor)
    cord.position.copy(anchor)
    cord.position.y+=.485
    bell.object.scale.setScalar((anchor.clone().applyMatrix4(camera.matrixWorldInverse).z*-1/focal)*bellWidth)
    hit('#bowl',baseX*width,baseY*height+.186*diameter,diameter*1.1,diameter*.76)
    hit('#bird',paperX*width-scale*.055,paperY*height-scale*.235,scale,scale*.74)
    hit('#chime',bellX*width,extra+2.06*bellWidth,1.38*bellWidth,3.26*bellWidth)
  }
  function hit(sel,x,y,w,h) {
    const el=document.querySelector(sel)
    Object.assign(el.style,{left:x+'px',top:y+'px',width:w+'px',height:h+'px'})
  }
  function ripple(x=0,y=0){
    U.ripple.value.set(x,y)
    U.impulse.value=0
  }
  function strike(){bell.strike()}
  function draw(dt,state) {
    const {time,depth,rain:shower,fold,hover,drift}=state
    motion.lerp(drift,1-Math.exp(-4*dt))
    U.t.value=time;U.depth.value=depth;U.shower.value=shower;U.rain.value=shower*state.pause
    U.drift.value.copy(motion)
    U.impulse.value+=dt
    U.hover.value=T.MathUtils.damp(U.hover.value,hover==='bowl'?1:0,6,dt)
    U.fold.value=fold
    place(depth,motion.x,motion.y)
    const close=depth>.988
    room.table.position.z=room.table.userData.edge+14-smooth(depth,.1,.47)*Math.max(1.65,.53*dist)
    cord.visible=room.object.visible=mist.visible=shadow.object.visible=crane.object.visible=bell.object.visible=!close
    if(!close){
      crane.update(time,dt,fold,depth+.22*shower,hover==='bird'?1:0)
      bell.update(time,dt,depth+.24*shower,hover==='chime'?1:0)
      shadow.update()
    }
    rain.visible=shower>.002||depth>.65
    renderer.render(scene,camera)
  }
  resize()
  return {resize,draw,strike,ripple,renderer}
}
