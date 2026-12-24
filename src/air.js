import * as T from '../vendor/three.module.min.js'
import {exchange,radiantDust} from './echo.js'

// World-space precipitation keeps moving when the visitor turns their head.
export function makeAir(scene,day){
  const root=new T.Group()
  scene.add(root)
  const u={clock:{value:0},amount:{value:0},shelter:{value:0},day:{value:Number(day)},warm:{value:0},density:{value:1}}
  let seed=813917
  function rand(){seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296}
  function field(n,lines){
    const geom=new T.BufferGeometry(),p=[]
    for(let i=0;i<n;i++){
      const x=rand(),y=rand(),z=rand()
      p.push(x,y,z)
      if(lines)p.push(x,y,z+2)
    }
    geom.setAttribute('position',new T.Float32BufferAttribute(p,3));return geom
  }
  const lines=new T.LineSegments(field(5400,true),new T.ShaderMaterial({
    uniforms:u,transparent:true,depthWrite:false,blending:T.AdditiveBlending,
    vertexShader:`
      uniform float clock,amount,shelter,day;
      varying float alpha;
      void main(){
        float end=step(1.,position.z);
        float noise=fract(position.z);
        float rate=mix(.75+position.x*.32,.65,day);
        float y=fract(position.y-clock*rate)*10.+end*(rate*.245+.04)-.31;
        vec2 xz=(fract(vec2(position.x,noise)-cameraPosition.xz/26.)-.5)*26.;
        vec3 p=vec3(xz.x+y*(.067-.064*day),y,xz.y)+vec3(cameraPosition.x,0.,cameraPosition.z);
        vec4 v=viewMatrix*vec4(p,1.);
        gl_Position=projectionMatrix*v;
        alpha=amount*(1.-.86*end)*(.09+.17*fract(noise*317.))*(1.-smoothstep(8.,13.,length(xz)));
        alpha*=smoothstep(.15,1.8,-v.z)*(1.-shelter*(1.-smoothstep(1.,3.,length(xz))));
      }`,
    fragmentShader:`varying float alpha;uniform float day;
      void main(){gl_FragColor=vec4(mix(vec3(.24,.46,.57),vec3(.95,.84,.48),day),alpha);}`
  }))
  const specks=new T.Points(field(day?950:330,false),new T.ShaderMaterial({
    uniforms:u,transparent:true,depthWrite:false,
    vertexShader:`
      uniform float clock,day,warm,density;
      varying float alpha,spin,k;
      void main(){
        float a=position.x*193.;
        k=fract(position.z*379.31);
        float y=fract(position.y-clock*(.035+.043*k))*6.2;
        vec2 v=position.xz-vec2(clock*.016+sin(clock*.54+a)*.029,cos(a+clock*.55)*.034);
        vec2 xz=(fract(v-cameraPosition.xz/23.)-.5)*23.;
        vec3 p=vec3(xz.x+cameraPosition.x,y,xz.y+cameraPosition.z);
        vec4 eye=viewMatrix*vec4(p,1.);
        spin=clock*(.8+k)+a;
        gl_Position=projectionMatrix*eye;
        gl_PointSize=clamp(density*42.*(.27+k*.68)/max(1.,-eye.z),1.,34.);
        alpha=(1.-smoothstep(7.,11.,length(xz)))*smoothstep(.14,1.,-eye.z)*smoothstep(.05,.76,y)*max(day,warm);
      }`,
    fragmentShader:`varying float alpha,spin,k;uniform float day;
      void main(){
        vec2 p=gl_PointCoord-.5;
        float r=cos(spin),s=sin(spin);
        p=mat2(r,-s,s,r)*p;
        p.y*=1.43+.95*abs(s);
        vec3 tint=mix(vec3(1.,.32,.076),mix(vec3(1.,.39,.32),vec3(1.,.91,.72),k),day);
        gl_FragColor=vec4(tint,alpha*(1.-smoothstep(.23,.51,length(p)))*.92);
      }`
  }))
  specks.frustumCulled=lines.frustumCulled=false
  lines.renderOrder=9;specks.renderOrder=8
  root.add(lines,specks)
  return function update(t,dt,rain,flags,near){
    u.clock.value=t;u.amount.value=rain
    u.density.value=Math.min(1.65,innerHeight/850)
    u.warm.value=T.MathUtils.damp(u.warm.value,!day&&flags.has('air')?Math.max(0,1-near.air.distance/7):0,1.4,dt)
    u.shelter.value=T.MathUtils.damp(u.shelter.value,!day&&flags.has('umbrella')?T.MathUtils.clamp(2-near.umbrella.distance/2,0,1):0,5,dt)
    lines.visible=rain>.008
    specks.visible=day||u.warm.value>.01
  }
}

// Render the two districts with the same lens. The smaller mip levels scatter
// the brightest windows into the mist. No prepainted street enters this pass.
export function makeLens(renderer,mobile){
  const frame=new T.WebGLRenderTarget(1,1,{minFilter:T.LinearMipmapLinearFilter,generateMipmaps:true,samples:mobile&&devicePixelRatio>1.5?0:2})
  let second,cleanup
  let previous,elapsed=0
  const u={other:{value:null},seam:{value:-1},image:{value:frame.texture},light:{value:1},time:{value:0},edge:{value:0}}
  u.lastView={value:null}
  u.weight={value:0}
  u.age={value:-1};u.aspect={value:1};u.pair={value:0};u.density={value:1}
  const pass=new T.Mesh(new T.PlaneGeometry(2,2),new T.ShaderMaterial({
    uniforms:u,depthWrite:false,depthTest:false,
    vertexShader:'varying vec2 v;void main(){v=uv;gl_Position=vec4(position.xy,0.,1.);}',
    fragmentShader:`
      uniform sampler2D image,other,lastView;
      uniform float weight;
      uniform float seam;
      uniform float light,time,edge;
      varying vec2 v;
      ${exchange}
      vec3 develop(sampler2D tex,float day){
        vec3 col=texture2D(tex,v).rgb;
        vec3 bloom=textureLod(tex,v,3.).rgb*.52+textureLod(tex,v,5.).rgb*.32+textureLod(tex,v,6.).rgb*.16;
        col+=bloom*max(0.,dot(bloom,vec3(.44,.69,.23))-.03)*mix(.73,.19,day);
        return col*mix(vec3(.88,1.03,1.05),vec3(1.035,1.,.944),day);
      }
      void main(){
        vec3 col=develop(image,light);
        if(seam>=0.){
          float d=v.x-seam+.0018*sin(v.y*33.+time*1.3)*sin(v.y*71.-time*.7);
          float pct=smoothstep(-.009,.009,d);
          col=mix(col,develop(other,1.-light),mix(1.-pct,pct,light));
          col+=vec3(.29,.232,.134)*exp(-abs(d)*292.);
          if(age>=0.)col=exchange(col,d);
        }
        float r=length(v-.5);
        col*=1.-(.235+edge*.69)*smoothstep(.24,.76,r);
        if(weight>0.)col=mix(col,texture2D(lastView,v).rgb,weight);
        gl_FragColor=vec4(col,1.);
        #include <colorspace_fragment>
        if(weight>=0.)gl_FragColor.rgb+=(fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711,.00584))))-.5)*.014;
      }`
  }))
  pass.frustumCulled=false
  const dust=radiantDust(u,mobile)
  pass.add(dust)
  const camera=new T.Camera()
  // A heavy split view must never leave the single view permanently soft.
  const levels=[1,.88,.76,.67]
  const grades=[0,0]
  let slow=0,stable=0,mode=-1
  function endBlend(){
    u.lastView.value=null;u.weight.value=0
    previous?.dispose();previous=null
  }
  function render(scene,eye,day,t,dt,zoom,shadow,ratio,age=-1,pair=0){
    if(cleanup&&shadow){clearTimeout(cleanup);cleanup=0}
    const split=Number(!!shadow)
    if(mode!==split){slow=stable=0;mode=split}
    if(dt>.039)slow++;else slow=Math.max(0,slow-2)
    stable=dt>0&&dt<.026?stable+dt:0
    if(slow>24){grades[mode]=Math.min(levels.length-1,grades[mode]+1);slow=0}
    if(stable>3){grades[mode]=Math.max(0,grades[mode]-1);stable=0}
    const scaled=levels[grades[mode]]
    const w=renderer.domElement.width,h=renderer.domElement.height
    const limit=mobile?(shadow?960000:1320000):(shadow?1590000:2240000)
    const frac=scaled*Math.min(1,Math.sqrt(limit/(w*h)))
    frame.setSize(Math.max(1,Math.floor(w*frac)),Math.max(1,Math.floor(h*frac)))
    renderer.setRenderTarget(frame);renderer.render(scene,eye)
    if(shadow){
      second??=frame.clone()
      second.setSize(frame.width,frame.height)
      renderer.setRenderTarget(second);renderer.render(shadow.scene,shadow.eye)
      u.other.value=second.texture
    }
    u.seam.value=shadow?ratio:-1
    u.age.value=age;u.pair.value=pair;u.aspect.value=w/h
    u.density.value=Math.max(.65,Math.min(1.8,Math.min(h/820,w/855)))
    dust.visible=age>=0&&pair>0
    u.light.value=day?1:0;u.time.value=t;u.edge.value=zoom
    if(previous){
      elapsed+=dt
      u.weight.value=1-T.MathUtils.smoothstep(elapsed,0,.55)
      if(elapsed>=.55)endBlend()
    }
    renderer.setRenderTarget(null);renderer.render(pass,camera)
  }
  // Hold one linear-light frame for a dissolve. No intermediate positions
  // between viewpoints, even when the visitor selects a distant object.
  render.cut=()=>{
    if(frame.width<2)return
    endBlend()
    const k=Math.min(1,Math.sqrt(1100000/(frame.width*frame.height)))
    previous=new T.WebGLRenderTarget(Math.ceil(frame.width*k),Math.ceil(frame.height*k),{depthBuffer:false})
    u.weight.value=-1
    renderer.setRenderTarget(previous)
    renderer.render(pass,camera)
    renderer.setRenderTarget(null)
    elapsed=0;u.lastView.value=previous.texture;u.weight.value=1
  }
  render.release=away=>{
    if(away)endBlend()
    clearTimeout(cleanup)
    u.other.value=null
    if(away)frame.dispose()
    if(second)cleanup=setTimeout(()=>{second.dispose();second=null;cleanup=0},away?0:1800)
  }
  return render
}
