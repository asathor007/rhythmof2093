import {t,lang} from './i18n.js'
import * as T from '../vendor/three.module.min.js'

const TAU = Math.PI*2
const V = (x,y,z)=>new T.Vector3(x,y,z)
const up = V(0,1,0)
const xyz = (x,y,z)=>new T.Quaternion().setFromEuler(new T.Euler(x,y,z,'YXZ'))
const turn = a=>new T.Quaternion().setFromAxisAngle(up,a)
const color = c=>new T.Color(c)
const ZERO = new T.Quaternion()

// The window light passes through dusty glass, leaving shelves, bottles and
// fabric as silhouettes. The actual jambs and rails sit in front in 3D.
function glassPane(rng) {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = 384
  const g=canvas.getContext('2d')
  const pool = g.createRadialGradient(191,109,11,188,141,290)
  pool.addColorStop(0,'#fff');pool.addColorStop(.38,'#ece6d8');pool.addColorStop(1,'#645046')
  g.fillStyle=pool;g.fillRect(0,0,384,384)
  for(let i=0;i<8;i++){
    g.fillStyle='rgba(44,38,32,.20)'
    g.fillRect(rng()*370,0,rng()*55,384)
  }
  for(const y of [237,335]){
    g.fillStyle='#413731ad'; g.fillRect(0,y,384,9)
    for(let x=5;x<378;x+=21+rng()*18){
      const h=16+rng()*40, w=8+rng()*22
      g.fillStyle='rgba(27,21,19,'+(.16+rng()*.57)+')'
      g.fillRect(x,y-h,w,h)
      if(rng()<.67)g.fillRect(x+w*.29,y-h-9,w*.44,10)
    }
  }
  for(let i=0;i<540;i++){
    g.fillStyle='rgba(21,16,12,'+(rng()*.105)+')'
    g.fillRect(rng()*384,rng()*384,1+rng()*2,rng()*82)
  }
  for(let i=0;i<7700;i++){
    g.fillStyle=rng()<.5?'rgba(255,249,206,.20)':'rgba(23,19,14,.20)'
    g.fillRect(rng()*384,rng()*384,1.5,1+rng()*4)
  }
  const map = new T.CanvasTexture(canvas)
  map.colorSpace=T.SRGBColorSpace
  return map
}

export function buildAlley(scene,assets){
  let seed=171235
  const rng = ()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296)
  const choose = a=>a[Math.floor(rng()*a.length)]
  scene.background=color(0x509fa7)
  scene.fog = new T.FogExp2(0x41949e,.041)
  const root = new T.Group()
  root.name='静默街'
  scene.add(root)
  const bounds=[-14.65,14.65,-20.55,20.55],solids=[],points=[]
  const wall = assets.wall.clone()
  wall.wrapS=wall.wrapT=T.RepeatWrapping
  wall.needsUpdate=true
  const concrete = new T.MeshPhongMaterial({map:wall,specular:0x264145,shininess:12})
  // World-locked physical texel scale, including the inside corners of
  // intersecting blocks. Dampness darkens the first half metre of each wall.
  concrete.onBeforeCompile = s=>{
    s.vertexShader='varying vec3 vMasonry;varying vec3 vAxis;\n'+s.vertexShader.replace('#include <project_vertex>',`
      #include <project_vertex>
      vMasonry = (modelMatrix*instanceMatrix*vec4(position,1.)).xyz;
      vAxis = abs(normalize(mat3(instanceMatrix)*normal));`)
    s.fragmentShader='varying vec3 vMasonry;varying vec3 vAxis;\n'+s.fragmentShader.replace('#include <map_fragment>',`
      vec2 panelUV=vAxis.y>.6 ? vMasonry.xz : vec2(vAxis.x>.6?vMasonry.z:vMasonry.x,vMasonry.y);
      vec3 tile=texture2D(map,panelUV*.228).rgb;
      vec3 weather=texture2D(map,panelUV*vec2(.124,.045)+.21).rgb;
      diffuseColor.rgb*=clamp((.14+1.57*tile)*(.74+weather),.085,1.12);
      diffuseColor.rgb*=.46+.54*smoothstep(.04,1.2,vMasonry.y);`)
  }
  const metal = new T.MeshPhongMaterial({specular:0x405257,shininess:31})
  const glowMat = new T.MeshBasicMaterial()
  const glass = new T.MeshBasicMaterial({map:glassPane(rng)})
  // Lamps and ironwork in the draught between two distant service courts
  // are seen through less steam than the buildings behind them.
  const horizon = new T.MeshBasicMaterial()
  horizon.onBeforeCompile = s=>{
    s.fragmentShader = s.fragmentShader.replace('#include <fog_fragment>',
      T.ShaderChunk.fog_fragment.replace('fogDensity * fogDensity','0.37 * fogDensity * fogDensity'))
  }
  const matte = new T.MeshLambertMaterial({side:T.DoubleSide})
  const planes = new T.PlaneGeometry()
  const cube = new T.BoxGeometry()
  const cylinder=new T.CylinderGeometry(1,1,1,10)
  const bins = {
    masonry:[cube,concrete], box:[cube,metal], pipe:[cylinder,metal],
    bulb:[new T.SphereGeometry(1,10,7),glowMat], tube:[cylinder,glowMat],
    pane:[planes,glass],light:[cube,glowMat], sphere:[new T.SphereGeometry(1,10,8),metal],
    distant:[cube,horizon],
    leaf:[new T.OctahedronGeometry(1),matte],
    fiber:[new T.CylinderGeometry(1,1,1,5,1,true),matte],
    pot:[new T.CylinderGeometry(.82,1,1,12),matte],
    halo:[planes,new T.ShaderMaterial({
      transparent:true,depthWrite:false,blending:T.AdditiveBlending,
      vertexShader:`
        varying vec2 p;varying vec3 c;varying float distanceToEye;
        void main(){
          vec4 pos=modelViewMatrix*instanceMatrix*vec4(0.,0.,0.,1.);
          c=instanceColor;p=uv*2.-1.;distanceToEye=-pos.z;
          pos.xy+=position.xy*vec2(length(instanceMatrix[0].xyz),length(instanceMatrix[1].xyz));
          gl_Position=projectionMatrix*pos;
        }`,
      fragmentShader:`
        varying vec2 p;varying vec3 c;varying float distanceToEye;
        void main(){
          float d=length(p);float v=clamp(1.-d,0.,1.);
          float a=(.23*v*v*v+.59*exp(-10.*d))*exp(-.041*max(0.,distanceToEye-5.));
          gl_FragColor=vec4(c,a);
          #include <colorspace_fragment>
        }`
    })],
    shadow:[planes,new T.ShaderMaterial({
      transparent:true,depthWrite:false,
      vertexShader:`
        varying vec2 v;
        void main(){v=uv*2.-1.;gl_Position=projectionMatrix*modelViewMatrix*instanceMatrix*vec4(position,1.);}
      `,
      fragmentShader:`
        varying vec2 v;
        void main(){gl_FragColor=vec4(.003,.007,.008,.75*pow(max(0.,1.-dot(v,v)),2.));}
      `
    })]
  }
  for(const b of Object.values(bins))b.push([])
  function add(key,p,w,h,d,c,q=ZERO) {
    const a=bins[key][2]
    a.push([new T.Matrix4().compose(p,q,V(w,h,d)),color(c)])
    return a.length-1
  }
  const box=(x,y,z,w,h,d,c,k='box')=>add(k,V(x,y,z),w,h,d,c)
  const halo=(p,w,h,c)=>add('halo',p,w,h,1,c)
  const shade=(p,w,d,angle=0)=>add('shadow',p,w,d,1,0,xyz(-Math.PI/2,angle,0))
  function bar(a,b,r,c,k='pipe'){
    const ab=b.clone().sub(a)
    const h=ab.length()
    return add(k,a.clone().lerp(b,.5),r,h,r,c,new T.Quaternion().setFromUnitVectors(up,ab.normalize()))
  }
  function wire(a,b,sag,r=.014,c=0x162124){
    let last=a
    for(let i=1;i<=12;i++){
      const k=i/12, p=a.clone().lerp(b,k)
      p.y-=4*k*(1-k)*sag
      bar(last,p,r,c,'fiber');last=p
    }
  }
  function solid(x,z,w,d) {solids.push([x,z,w,d])}
  function lamp(p,c,power,range){
    const light = new T.PointLight(c,power,range,1.7)
    light.position.copy(p); root.add(light); return light
  }
  root.add(new T.HemisphereLight(0xbdeef4,0x609098,1.04))
  const sky = new T.DirectionalLight(0xc7fdff,1.7)
  sky.position.set(1.4,29,-12);sky.castShadow=true
  sky.shadow.mapSize.set(1536,1536)
  Object.assign(sky.shadow.camera,{left:-17,right:17,top:23,bottom:-23,near:1,far:66})
  sky.shadow.bias=-.0003;sky.shadow.normalBias=.018
  root.add(sky)
  const iron=0x354342, trim=0x233435, dark=0x151d1d, rust=0x87432b
  const orange=0xff9444, warm=0xffce80, mint=0x47ffe0, red=0xff3e1e
  const lamps = [0xffb14a,0xffd887,0xff8945,0xffcc73,0xffb641,0xffdd8a,0x87ccd1,0x88e6fa]
  const siding=[0x849a93,0x79908f,0x90a2a2,0x857668,0x759396]
  const pipes=[0x555748,0x774534,0x71614e,0x4f6666,0x3f4b45]
  function plant(p,s=1) {
    const terracotta=choose([0xb16138,0x8e6854,0x52696b,0x715342])
    add('pot',p.clone().add(V(0,.13*s,0)),.15*s,.26*s,.15*s,terracotta)
    add('pipe',p.clone().add(V(0,.26*s,0)),.156*s,.038*s,.156*s,terracotta)
    for(let j=0;j<10;j++){
      const a=j*2.41, h=(.13+.26*rng())*s, r=(.07+rng()*.23)*s
      const delta=V(r*Math.sin(a),h-.25*r,r*Math.cos(a))
      const q=new T.Quaternion().setFromUnitVectors(up,delta.clone().normalize())
      add('leaf',p.clone().add(V(0,.235*s,0)).addScaledVector(delta,.61),s*.058,delta.length()*.7,s*.043,choose([0x527035,0x385434,0x87a348,0x57743b,0x1d443c]),q)
    }
  }
  function local(x,z,a) {
    const sn=Math.sin(a),cs=Math.cos(a),q=turn(a)
    const P=(u,y,v)=>V(x+u*cs+v*sn,y,z-u*sn+v*cs)
    const B=(u,y,v,w,h,d,c,k='box',pitch=0)=>add(k,P(u,y,v),w,h,d,c,pitch?xyz(pitch,a,0):q)
    const R=(u,y,v,r,h,c,k='pipe')=>add(k,P(u,y,v),r,h,r,c)
    const S=(u,v,w,d)=>{
      const p=P(u,0,v);solid(p.x,p.z,Math.abs(cs)*w+Math.abs(sn)*d,Math.abs(sn)*w+Math.abs(cs)*d)
    }
    return {B,P,R,S,q,a}
  }
  // Recessed shop windows with steel frames and a drip moulding.
  let answeringPane,answeringGlow
  function window(f,u,y,w,h,lit,close,answer=false){
    const {B,P}=f
    B(u,y,.056,w+.23,h+.27,.13,trim)
    const pane=B(u,y,.132,w,h,.009,lit||choose([0x152225,0x203536,0x193337]),'pane')
    for(const k of [-1,1]) B(u+w*k*.503,y,.17,.07,h+.12,.083,iron)
    for(let j=-1;j<=1;j++) B(u+w*j*.249,y,.17,.027,h,.038,dark)
    for(let j=0;j<(close?2:1);j++)B(u,y+h*(.25-j*.43),.17,w,.037,.041,trim)
    B(u,y-h/2-.064,.23,w+.3,.12,.46,0x71695d,'masonry')
    if(lit) {
      const glow=halo(P(u,y,.255),w*1.9,h*1.9,color(lit).multiplyScalar(.23))
      if(answer){answeringPane=pane;answeringGlow=glow}
      if(close) {
        const pp=P(u-w*.22,y+.19,.215)
        add('bulb',pp,.055,.079,.055,0xffe3b0)
        bar(P(u-w*.22,y+.22,.215),P(u-w*.22,y+h*.5,.215),.008,dark)
        halo(pp,.97,.97,orange)
      }
    }
  }
  function ac(f,u,y,s=1){
    const {B,P,q}=f
    B(u,y,.34,1.15*s,.69*s,.61,0xa1a199,'masonry')
    B(u+.28*s,y,.661,.4*s,.53*s,.036,0x506767)
    for(let j=-3;j<=3;j++)B(u+.28*s,y+j*.064*s,.69,.41*s,.015,.033,iron)
    const p=P(u-.23*s,y,.66)
    bar(p,P(u-.23*s,y,.689),.286*s,0x101c1d)
    for(let j=0;j<7;j++){
      const a=j*TAU/7
      add('box',P(u-.23*s+.14*s*Math.sin(a),y+.14*s*Math.cos(a),.699),.085*s,.215*s,.013,0x536869,q.clone().multiply(xyz(0,0,-a+.38)))
    }
    for(let j=-2;j<=2;j++)B(u-.23*s+j*.094*s,y,.716,.013,(.56-j*j*.032)*s,.021,iron)
    bar(P(u-.23*s,y,.7),P(u-.23*s,y,.734),.058*s,0x7a7872)
    for(let j of [-1,1]) B(u+.37*s*j,y-.39*s,.34,.067,.08,.71,iron)
  }
  function awning(f,u,y,w,col,light){
    const {B,P}=f
    B(u,y,.62,w,.064,1.25,col,'masonry',.196)
    B(u,y-.17,1.21,w,.18,.052,col)
    for(let j=-1;j<=1;j++){
      const v=u+j*(w/2-.11)
      bar(P(v,y+.27,.05),P(v,y-.16,1.22),.019,iron)
      bar(P(v,y-.6,.05),P(v,y-.16,1.22),.022,iron)
    }
    for(let i=-5;i<=5;i++)B(u+w*i/12,y-.17,1.244,.016,.17,.009,iron)
    if(light){
      B(u,y-.24,1.08,w*.77,.09,.14,iron)
      B(u,y-.292,1.12,w*.74,.041,.067,light,'light')
      halo(P(u,y-.34,1.14),w*1.14,1.28,light)
    }
  }
  function sconce(f,u,y,c=red) {
    const {P,B,R}=f
    B(u,y+.29,.24,.064,.052,.49,iron)
    R(u,y+.18,.44,.042,.23,iron)
    R(u,y,.44,.105,.292,c,'tube')
    for(const k of [-1,1])R(u,y+.147*k,.44,.136,.051,trim)
    for(let k=0;k<6;k++) R(u+.113*Math.sin(k*TAU/6),y,.44+.113*Math.cos(k*TAU/6),.009,.3,dark)
    halo(P(u,y,.47),1.57,1.89,c)
  }

  function door(f,u,w) {
    const {B,P,S}=f
    B(u,1.46,.061,w*.72,2.63,.126,trim)
    B(u,1.51,.132,w*.62,2.32,.043,choose([0x88553d,0x516062,0x796146]),'masonry')
    B(u,1.97,.171,w*.49,.66,.033,choose([0xc78749,0x24323a,0x273634,0x183035]),'pane')
    for(let j=-2;j<=2;j++) B(u+j*w*.09,1.97,.202,.024,.7,.028,dark)
    B(u+w*.243,1.23,.236,.048,.29,.12,0x957351)
    for(let k=0;k<2;k++) B(u,.19+.09*k,.53-.18*k,w*.74,.135,1.04-.36*k,0x939087,'masonry')
    S(u,.3,w*.74,.58)
    shade(P(u,.012,.52),w,2.23,f.a)
  }
  function drain(f,u,h,thick) {
    const {R,B}=f
    const r=thick?.127:.069, c=choose(pipes)
    R(u,h*.5,.26,r,h,c)
    R(u,.6,.26,r*1.19,1.22,c)
    for(let y=.39;y<h;y+=2.13){
      R(u,y,.26,r*1.29,.098,iron)
      B(u,y,.13,r*2.5,.062,.23,trim)
    }
    if(thick){
      R(u+.217,h*.48,.178,.046,h*.96,iron)
      for(let k=0;k<5;k++)R(u,.45+k*.36,.26,r*1.22,.026,0x654025)
    }
  }
  function balcony(f,u,y,w){
    const {P,B,R}=f
    B(u,y,.47,w,.163,1.0,0x757477,'masonry')
    B(u,y+.955,.96,w,.057,.048,trim)
    B(u,y+.265,.96,w,.047,.04,iron)
    for(let j=-4;j<=4;j++)R(u+j*w*.12,y+.48,.96,.019,.91,iron)
    for(let k of [-1,1])B(u+k*w*.483,y+.955,.49,.05,.048,.95,trim)
    const v=rng()
    if(v<.43)plant(P(u+w*.23,y+.085,.68),1.33)
    if(v<.25) plant(P(u-w*.12,y+.085,.68),.91)
    if(v>.68) {
      // Linen over a drying rod, its creases separated by a few millimetres.
      B(u,y+1.72,.97,w,.024,.028,iron)
      const wash=choose([0x887264,0xacb092,0x69575a,0x364857])
      for(let j=-3;j<=3;j++) {
        B(u+j*.102-.2,y+1.119,.988+.019*Math.sin(j*2),.105,1.22+.04*rng(),.013,wash,'masonry')
      }
    }
  }
  function neon(f,u,y,len,c) {
    const {B,P}=f
    B(u,y,.457,.159,len+.26,.17,iron)
    for(const k of [-1,1]){
      B(u,y+k*len*.39,.258,.19,.068,.52,dark)
      B(u+k*.045,y,.562,.044,len,.04,c,'light')
    }
    for(let j=-1;j<=1;j++)halo(P(u,y+j*len*.342,.59),1.72,2.18,c)
  }
  function barrel(f,u,v,y,c) {
    const {R,P}=f
    R(u,y+.44,v,.31,.88,c)
    for(let i=0;i<4;i++)R(u,y+.025+i*.277,v,.324,.034,iron)
    R(u+.13,y+.892,v,.038,.024,iron)
    shade(P(u,.13,v),1.3,1.28)
  }
  function crate(f,u,v,y,w=.66) {
    const {B}=f
    const wood=choose([0x8a5834,0x7b614a,0x987346,0x806854])
    B(u,y+.266,v,w,.51,w,wood,'masonry')
    for(let k of [-1,1]){
      B(u,y+.263,v+k*w*.5,w,.089,.045,wood)
      B(u+k*(w*.45),y+.266,v,.061,.552,w+.037,wood)
    }
  }
  function streetClutter(f,u,w){
    const {P,S}=f
    const p=rng()
    if(p<.22){
      barrel(f,u,.527,.122,choose([0x8b3020,0x675b37,0x2d5868,0x546757]))
      if(rng()<.5)plant(P(u,1.018,.527),1.2)
    }else if(p<.52){
      plant(P(u,.121,.53),1.9)
    }else{
      crate(f,u,.579,.119)
      if(rng()<.43)crate(f,u+.023,.56,.66,.585)
      else plant(P(u,.653,.53),1.14)
    }
    S(u,.54,.72,.7)
  }
  // The four inhabited courts share service alleys but have different
  // fenestration, shops, rooftops and pipework on every approach.
  function facade(x,z,a,n,width,levels,mode='') {
    const f=local(x,z,a), {B,P,R,S}=f
    const bay=width/n, h=levels*3.19+.64
    const front=mode==='main', street=mode==='rim'
    const side=front?.86:.65
    for(let j=0;j<n*3;j++){
      const u=-width/2+width/(3*n)*(j+.5)
      B(u,.05,side/2,width/(3*n)-.012,.14,side,choose(siding),'masonry')
    }
    for(let k=0;k<n;k++){
      const u=bay*(k+.5)-width*.5
      const point=P(u,0,0)
      const air=front && x<0 && Math.abs(point.z-4.6)<1.51
      const um=front && x>0 && Math.abs(point.z-1.65)<1.4
      const radio=z===-4.1 && Math.abs(point.x+7.3)<2.1
      const home=z===13 && Math.abs(point.x-7.2)<2.1
      const spot=air||um||home||radio
      const y0=3.22+rng()*.31
      const doorHere=!spot&&(rng()<.32||k===0)
      B(u,1.76,.006,bay-.038,3.53,.042,choose(siding),'masonry')
      if(doorHere)door(f,u,bay)
      else if(!spot&&rng()<.28){
        B(u,1.56,.079,bay*.79,2.73,.141,0x526568,'masonry')
        for(let j=0;j<23;j++) B(u,.29+j*.114,.17,bay*.782,.019,.051,iron)
        B(u,2.987,.18,bay*.91,.216,.42,trim)
      }else{
        const lit=air?0xffac57:um?0xffbd69:home?0x924121:radio?0x245052:
          (rng()<(front?.79:.43)?choose(lamps):null)
        window(f,u,1.88,bay*.71,1.61,lit,true,home)
        if(!spot && rng()<.73){
          for(let j=0;j<3;j++)plant(P(u+bay*(.26-.127*j),1.074,.29),.66+rng()*.53)
        }
      }
      if(spot||rng()<.45)awning(f,u,y0,bay*.99,choose([0x465854,0x924932,0x466972,0x395757]),spot?(um||home?warm:mint):(rng()<.41?choose([mint,warm]):null))
      if((doorHere&&rng()<.63)||air||um)sconce(f,u+bay*.366,2.45,um?orange:red)
      if(!spot&&!doorHere&&rng()<.66)streetClutter(f,u-bay*.14,bay)
      if(k===0||rng()<.58)drain(f,u-bay*.5+.117,h-.33,k===0)
      else B(u-bay*.48,1.87,.085,.218,3.74,.183,0x897562,'masonry')
      if(front&&!spot&&rng()<.81) {
        const v=u+bay*.313
        B(v,1.66,.285,.417,.636,.369,0x807567,'masonry')
        B(v,1.69,.49,.31,.43,.034,0x5f6260)
        B(v,1.797,.51,.1,.044,.012,red,'light')
        R(v,2.71,.24,.018,1.54,trim)
      }
      for(let i=1;i<levels;i++){
        const y=3.19*i+2.04
        const w=bay*(.42+.31*rng())
        const v=u+bay*(.085-rng()*.17)
        const lit=rng()<(front?.41:.29)?choose(lamps):null
        if(rng()<.92)window(f,v,y,w,1.92,lit,false)
        if(rng()<(front?.46:.252)&&i<5) balcony(f,v,y-1.26,bay*.84)
        else if(rng()<.34&&i<4)ac(f,u+bay*.19,y-1.358,.87)
        else if(rng()<.23) B(v,y+1.136,.377,w+.47,.087,.753,choose(pipes),'masonry',.12)
      }
    }
    for(let y=3.66;y<h-1;y+=3.19)B(0,y,.104,width,.178,.29,0x757577,'masonry')
    B(0,3.564,.251,width,.043,.389,iron)
    B(0,3.873,.205,width,.112,.168,0x41372b)
    B(0,h,.115,width+.12,.35,.356,0x536665,'masonry')
    if(front){
      const z1=z>0?3.92:-10.52
      const v=(z-z1)*Math.sin(a)
      neon(f,v,x>0?5.52:7.42,x>0?2.21:1.81,x>0?red:mint)
      if(x>0)neon(f,v,9.22,2.29,red)
      ac(f,-width*.32,3.85,.95)
      const ox=x>0?width*.177:-width*.177
      for(let j=0;j<2;j++){
        const u=ox+j*.122
        const y=j===0?.85:.62
        const start=-width*.5
        bar(P(start,y,.323),P(u,y,.323),j?.062:.106,choose(pipes))
        for(let k=start+.122;k<u;k+=1.15)bar(P(k,y,.323),P(k+.069,y,.323),j?.077:.123,iron)
      }
      for(let k=0;k<4;k++)wire(P(-width*.5,4.31+.23*k,.41),P(width*.5,3.94+.27*k,.49),.44+rng()*.39,.016)
    }else if(street||rng()<.53){
      neon(f,-width*.31,4.71,1.78,choose([red,mint,orange]))
    }
  }
  const inside=3.46,outside=10.84
  const cx=(inside+outside)/2, bx=outside-inside
  for(const s of [-1,1]){
    for(const [lo,hi] of [[-16.45,-4.1],[.6,13]]){
      const z=(lo+hi)/2, d=hi-lo
      const levels=s<0?(lo>0?6:8):(lo>0?7:6)
      const h=levels*3.19+.64
      box(s*cx,h*.5,z,bx,h,d,choose(siding),'masonry')
      solid(s*cx,z,bx,d)
      facade(s*inside,z,-s*Math.PI/2,4,d,levels,'main')
      facade(s*outside,z,s*Math.PI/2,4,d,levels)
      facade(s*cx,hi,0,3,bx,levels)
      facade(s*cx,lo,Math.PI,3,bx,levels)
      for(let k=0;k<3;k++){
        const dz=d*(.32*k-.32),H=2+rng()*7
        box(s*cx,h+H*.5,z+dz,bx*.8,H,d*.31,choose(siding),'masonry')
        bar(V(s*cx,h,z+dz),V(s*cx,h+H+4,z+dz),.044,trim)
        add('bulb',V(s*cx,h+H+4,z+dz),.068,.093,.068,red)
      }
    }
    // Continuous outer walls contain the street but keep both side lanes open.
    for(let j=-1;j<=1;j++){
      const z=j*14, h=19.78
      box(s*18.4,h/2,z,6,h,14.02,choose(siding),'masonry')
      facade(s*15.4,z,-s*Math.PI/2,4,14,6,'rim')
    }
    for(const dir of [-1,1]){
      const x=s*9.46, z=dir*21.58, h=16.59
      box(x,h/2,z+dir*2.5,12,h,5,choose(siding),'masonry')
      facade(x,z,dir>0?Math.PI:0,4,12,5,'rim')
    }
  }
  for(const s of [-1,1]){
    const z=s*21
    for(const h of [.19,.76,1.04]){
      box(0,h,z,7.05,.074,.079,iron)
    }
    for(let j=-4;j<=4;j++){
      box(j*.812,.551,z,.067,1.101,.065,trim)
      box(j*.812,1.116,z,.082,.061,.08,j%2?orange:mint,'light')
    }
    for(let j=0;j<3;j++){
      for(const side of [-1,1]){
        const h=18+rng()*17, d=s*(26.9+j*11.42), x=side*(7.16+j*.48)
        box(x,h/2,d,7.4,h,11.44,0x47565a,'masonry')
        for(let row=0;row<8;row++){
          for(let k=-1;k<=1;k++){
            const l=choose(lamps)
            if(rng()>.39)box(x-side*3.721,2.12+row*3.24,d+k*3.21,.058,1.51,1.94,color(l).multiplyScalar(.71),'light')
          }
        }
      }
    }
  }
  // Lattice bridges, ventilation conduits, twisted telecom lines.
  function bridge(z,y,width){
    const span=7.02
    box(0,y,z,span,.248,width,0x4e5d60,'masonry')
    for(let s of [-1,1]){
      const v=z+s*width*.5
      box(0,y-.166,v,span,.26,.111,iron)
      for(const dy of [.55,1.12])box(0,y+dy,v,span,.046,.05,iron)
      for(let j=-4;j<=4;j++){
        const x=.854*j
        box(x,y+.626,v,.056,1.13,.057,trim)
        box(x,y-.265,z,.109,.119,width,iron)
        if(j<4){
          bar(V(x,y+.13,v),V(x+.854,y+1.11,v),.018,iron)
          bar(V(x+.854,y+.13,v),V(x,y+1.11,v),.018,iron)
        }
      }
    }
    for(let j=0;j<3;j++){
      const v=z+j*.256-.4
      bar(V(-3.5,y-.46,v),V(3.5,y-.46,v),.088,choose(pipes))
      for(let x=-3;x<=3;x+=1.2)bar(V(x,y-.46,v),V(x+.08,y-.46,v),.116,iron)
    }
    box(-1.213,y-.369,z+width*.5,1.64,.055,.093,mint,'light')
    halo(V(-1.213,y-.418,z+width*.5+.12),3.81,1.32,mint)
    for(let j=0;j<3;j++)wire(V(-3.52,y-.31,z+j*.24),V(3.52,y-.21,z),.51+rng()*.76,.016)
  }
  bridge(-8.79,6.93,1.81)
  bridge(-18.96,10.63,1.72)
  bridge(5.43,12.14,1.66)
  bridge(13.07,6.73,1.79)
  for(let j=0;j<11;j++){
    const z=-20+4.28*j
    const y=5.17+rng()*2.9
    const d=-1.82+rng()*4.07
    for(let i=0;i<4;i++){
      wire(V(-3.62,y+i*.215,z-.075*i),V(3.56,y+.291*i+.51,z+d+i*.13),.87+rng()*.81,.014+rng()*.014)
    }
  }
  for(const s of [-1,1]){
    for(const z of [-11.3,4.8,9.4]){
      bar(V(s*10.62,4.03,z),V(s*15.55,4.03,z),.145,0x725138)
      bar(V(s*10.62,4.33,z),V(s*15.55,4.33,z),.083,iron)
      for(let i=0;i<3;i++)wire(V(s*10.6,4.87,z+.28*i),V(s*15.65,5.1,z+.22*i),.71+rng()*.75,.019)
    }
    for(const z of [-1.6,16.81,-18.89]){
      for(let i=0;i<4;i++) wire(V(3.427*s,5.762+.241*i,z-.9),V(15.67*s,5.224+i*.19,z+.111*i),.51+rng()*.93,.018)
    }
  }

  // The ends are fenced off above a lower service street, not closed by
  // an empty backdrop. Its surface continues beyond the reflective floor.
  for(const s of [-1,1]){
    box(0,-.255,s*37,31,.461,33,0x2a4e55,'masonry')
    for(const x of [-2.83,2.83]){
      box(x,.754,s*21,.13,1.53,.128,trim)
      box(x,1.541,s*21,.114,.083,.107,red,'light')
      halo(V(x,1.591,s*21),1.3,1.4,red)
    }
  }
  function remember(id,p){
    points.push({id,x:p.x,y:p.y,z:p.z})
  }
  function table(f,u,d,h,w,depth){
    const {P,B,S}=f
    const wood=0x976343
    for(let j=0;j<4;j++)
      B(u,h-.039,d+depth*((j+.5)/4-.5),w,.078,depth*.247,wood,'masonry')
    for(let side of [-1,1]){
      const v=u+side*(w*.5-.083)
      for(let hz of [-1,1])B(v,h*.49,d+hz*(depth*.5-.066),.074,h*.976,.075,iron)
      B(v,h-.13,d,.08,.126,depth,trim)
      B(v,.305,d,.061,.069,depth,iron)
    }
    B(u,h*.39,d,w-.1,.068,.15,iron)
    S(u,d,w,depth)
    shade(P(u,.013,d),w*1.44,depth*2.52,f.a)
    shade(P(u,.127,d),w*1.27,depth*2.02,f.a)
  }
  function custom(geometry,material,p,q=ZERO){
    const mesh=new T.Mesh(geometry,material)
    mesh.position.copy(p);mesh.quaternion.copy(q);root.add(mesh)
    return mesh
  }
  // Pull the parts of a moving object out of the static batches only once.
  // Their vertex data then stays on the GPU as the parent hinge rotates.
  function movingParts(pivot) {
    const start = Object.fromEntries(Object.entries(bins).map(([key,b])=>[key,b[2].length]))
    return ()=>{
      const group=new T.Group()
      group.position.copy(pivot)
      root.add(group)
      const inverse=new T.Matrix4().makeTranslation(-pivot.x,-pivot.y,-pivot.z)
      for(const [key,[geo,mat,rows]] of Object.entries(bins)){
        const parts=rows.splice(start[key])
        if(!parts.length)continue
        const mesh=new T.InstancedMesh(geo,mat,parts.length)
        parts.forEach(([m,c],i)=>{
          mesh.setMatrixAt(i,m.premultiply(inverse))
          mesh.setColorAt(i,c)
        })
        group.add(mesh)
      }
      return group
    }
  }
  const amberGlass=new T.MeshPhongMaterial({color:0xf5c688,transparent:true,opacity:.27,shininess:87,specular:0xffd5b8,depthWrite:false})
  const jarSolid=new T.MeshPhongMaterial({color:0x563617,emissive:0x9a4b12,specular:0xe89362,shininess:54})
  function jarLabel(){
    const el=document.createElement('canvas')
    el.width=640;el.height=228
    const ctx=el.getContext('2d')
    ctx.fillStyle='#c7ae7b';ctx.fillRect(0,0,640,228)
    for(let k=0;k<8400;k++){
      ctx.fillStyle=rng()<.5?'#5c45231d':'#fff2c628'
      ctx.fillRect(rng()*640,rng()*228,rng()*8,1+rng()*2)
    }
    ctx.strokeStyle='#805130'
    ctx.lineWidth=2;ctx.strokeRect(8,8,624,212)
    // Keep the four original random offsets. Only repaint the handwriting,
    // never rebuild the alley or re-randomize the objects on a language switch.
    const shifts=Array.from({length:4},()=>rng()*11)
    const paper=document.createElement('canvas')
    paper.width=el.width;paper.height=el.height
    paper.getContext('2d').drawImage(el,0,0)
    const map=new T.CanvasTexture(el)
    map.colorSpace=T.SRGBColorSpace
    map.anisotropy=4
    function inscribe(){
      ctx.drawImage(paper,0,0)
      ctx.fillStyle='#352313'
      ctx.textAlign='center';ctx.textBaseline='middle'
      const label=t('母亲厨房')
      if(lang==='en'){
        ctx.save()
        ctx.translate(320,119);ctx.rotate(-.022)
        ctx.font='italic 79px Georgia,serif'
        ctx.fillText(label,0,0,565);ctx.restore()
      }else{
        ctx.font=lang==='zh-Hant'?'125px "Kaiti TC","BiauKai","Songti TC",serif':'125px "Kaiti SC",STKaiti,KaiTi,"Songti SC",serif'
        ;[...label].forEach((ch,i)=>{
          ctx.save()
          ctx.translate(105+143*i,114+shifts[i])
          ctx.rotate([-.08,.04,-.035,.052][i])
          ctx.fillText(ch,0,0);ctx.restore()
        })
      }
      map.needsUpdate=true
    }
    inscribe()
    document.addEventListener('tea-language',inscribe)
    map.addEventListener('dispose',()=>document.removeEventListener('tea-language',inscribe))
    return map
  }

  // The gas bottles are individually sealed. The central bottle alone has
  // a curved handwritten label; the others have old coloured paper bands.
  const shop = local(-3.46,4.6,Math.PI/2)
  table(shop,0,.947,.97,2.44,.893)
  for(const x of [-.95,.95]){
    shop.B(x,1.36,.575,.077,.86,.115,0x855736)
  }
  shop.B(0,1.729,.605,2.043,.069,.322,0x925435,'masonry')
  for(let i=0;i<7;i++){
    const u=(i-3)*.269
    const h=.22+rng()*.213,c=choose([0x826339,0x34827e,0x745438,0x78937c,0x86391c])
    shop.R(u,1.763+h/2,.641,.106,h,c)
    shop.R(u,1.78+h,.641,.097,.038,0x99713e)
    shop.R(u,1.738+h*.57,.641,.107,.086,0xb9a483)
  }
  for(const side of [-1,1]){
    for(let j=0;j<3;j++){
      const u=side*(.387+.299*j), y=.97,v=.99+.12*Math.sin(j*2.31+side)
      const h=.24+.21*rng(), r=.115+.029*rng()
      const dye=choose([0x996537,0x534b30,0x5e8182,0x955328])
      shop.R(u,y+h*.5,v,r,h,dye)
      shop.R(u,y+h*.95,v,r*.893,.076,0x413127)
      shop.R(u,y+h+.029,v,r*.921,.043,0x9c6233)
      shop.R(u,y+h*.5,v,r+.002,h*.22,0xb5976a)
    }
  }
  const centerJar=shop.P(0,1.216,1.204)
  custom(new T.CylinderGeometry(.172,.17,.437,40),jarSolid,centerJar)
  custom(new T.CylinderGeometry(.18,.18,.466,40,1,true),amberGlass,centerJar)
  custom(new T.CylinderGeometry(.182,.182,.148,40,1,true,-1.146,2.292),
    new T.MeshBasicMaterial({map:jarLabel(),color:0xffe6b5}),centerJar,turn(1.055))
  for(const y of [.992,1.416])shop.R(0,y,1.204,.184,.026,0xab8048)
  shop.R(0,1.438,1.204,.153,.015,0x291a0e)
  const takeLid=movingParts(shop.P(0,1.461,1.204))
  shop.R(0,1.461,1.204,.169,.056,0x673719)
  shop.R(0,1.494,1.204,.165,.018,0xcc8d53)
  shop.B(.022,1.506,1.204,.076,.005,.283,0xad793e)
  for(let k=0;k<34;k++){
    const a=k/34*TAU
    shop.R(.169*Math.sin(a),1.462,1.204+.169*Math.cos(a),.004,.051,0x9c7643)
  }
  const lid=takeLid()
  const airFlare=halo(centerJar.clone().add(V(.09,.025,.05)),.92,.89,0xfc8021)
  const airLight=lamp(V(-1.94,1.913,4.854),0xffa445,3.6,4.51)
  crate(shop,-.62,.945,.125);crate(shop,.534,.86,.127)
  remember('air',centerJar.clone().add(V(.139,.018,.058)))

  // A red oiled-paper umbrella: bowed bamboo ribs, alternating folds and
  // scalloped edges. Its handle rests in a narrow iron stand beside a bench.
  const canopyRoot=V(1.706,2.04,1.62)
  const panels=12,N=6,M=7
  const canopyMat=new T.MeshPhongMaterial({
    side:T.DoubleSide,vertexColors:true,emissive:0x730503,shininess:39,specular:0xffae85,
  })
  function canopyPoint(a,r,flute){
    const w=.842*r*(1-.04*flute*r)
    return V(w*Math.cos(a),-.071*r-.305*r*r+.037*r*flute,w*Math.sin(a))
      .applyAxisAngle(V(0,0,1),-.081).add(canopyRoot)
  }
  const canopy=new T.BufferGeometry(),verts=[],cols=[],indices=[]
  const takeParasol=movingParts(canopyRoot)
  for(let j=0;j<panels;j++){
    const dye=color(j%2?0xe4200c:0xfc3514)
    for(let i=0;i<=M;i++){
      const r=i/M
      for(let k=0;k<=N;k++){
        const a=(j+k/N)/panels*TAU
        const flute=Math.sin(k/N*Math.PI)
        const p=canopyPoint(a,r,flute)
        verts.push(p.x,p.y,p.z)
        const c=dye.clone().multiplyScalar(.78+.21*flute+.16*r+.085*Math.sin(3.7*j))
        cols.push(c.r,c.g,c.b)
        if(i<M&&k<N) {
          const ix=verts.length/3-1
          indices.push(ix,ix+1,ix+N+1,ix+N+1,ix+1,ix+N+2)
        }
      }
    }
    const a=j/panels*TAU
    for(let i=0;i<M;i++){
      const p=canopyPoint(a,i/M,0),q=canopyPoint(a,(i+1)/M,0)
      bar(p,q,.006,0x932b15,'fiber')
    }
    const tip=canopyPoint(a,1,0)
    add('sphere',tip,.016,.021,.016,0xe9b069)
    bar(V(1.706,1.562,1.62),canopyPoint(a,.728,0),.006,0x986343,'fiber')
  }
  canopy.setAttribute('position',new T.Float32BufferAttribute(verts,3))
  canopy.setAttribute('color',new T.Float32BufferAttribute(cols,3))
  canopy.setIndex(indices);canopy.computeVertexNormals()
  const parasol=takeParasol()
  canopy.translate(-canopyRoot.x,-canopyRoot.y,-canopyRoot.z)
  const oilPaper=new T.Mesh(canopy,canopyMat)
  oilPaper.castShadow=true
  parasol.add(oilPaper)
  const stand=local(1.706,1.62,0)
  stand.R(0,1.197,0,.019,1.781,0xa96a34)
  stand.R(0,2.087,0,.036,.09,0x70391a)
  stand.R(0,.274,0,.132,.547,0x645346)
  for(const y of [.038,.496,.543])stand.R(0,y,0,.153,.024,0xb48442)
  stand.R(0,.043,0,.25,.068,0x242727)
  stand.S(0,0,1.302,1.284)
  shade(V(1.706,.01,1.62),1.53,1.42)
  const bench=local(2.825,1.762,-Math.PI/2)
  table(bench,.118,.038,.641,1.837,.55)
  plant(bench.P(.681,.644,0),1.12)
  const umbrellaLight=lamp(V(2.05,2.679,2.194),0xff8e3f,7.24,5.77)
  const parasolHalo=halo(V(1.7,1.818,1.9),2.69,1.74,0xde3413)
  remember('umbrella',V(1.702,1.79,1.947))

  // A walnut transistor receiver in the lee of the western return wall.
  const radio=local(-7.3,-4.1,0)
  table(radio,0,.852,.835,1.982,.91)
  radio.B(0,1.121,.953,.978,.542,.342,0x9a522c,'masonry')
  radio.B(0,1.12,1.132,.894,.448,.036,0xca9251)
  radio.B(-.156,1.12,1.156,.521,.382,.022,0x2c2218)
  for(let j=-13;j<=13;j++)radio.B(-.156+j*.01839,1.121,1.171,.006,.361,.011,0xaa8650)
  for(let i=-7;i<=7;i++)radio.B(-.156,1.121+i*.024,1.177,.508,.006,.011,0x705031)
  radio.B(.268,1.204,1.157,.268,.178,.019,0x261c14)
  const scale=radio.B(.268,1.204,1.172,.238,.132,.012,0xe9983f,'light')
  for(let i=0;i<19;i++)radio.B(.158+i*.0122,1.216,1.183,.003,i%3?.04:.074,.004,0x321e0c)
  radio.B(.279,1.205,1.187,.009,.12,.006,0xa5200d)
  for(const u of [.196,.342]){
    bar(radio.P(u,1,1.151),radio.P(u,1,1.225),.058,0x312823)
    bar(radio.P(u,1,1.225),radio.P(u,1,1.231),.044,0xca9c63)
  }
  bar(radio.P(-.4,1.372,.945),radio.P(-.783,2.01,.89),.009,0xaaa397)
  radio.B(0,1.481,.941,.472,.045,.056,0x39251c)
  for(let j of [-1,1])radio.B(j*.201,1.434,.94,.04,.102,.04,iron)
  const dial=halo(radio.P(.268,1.21,1.233),.56,.392,0xffac43)
  const radioLight=lamp(radio.P(.1,1.82,1.621),0xffac5b,1.98,4.28)
  plant(radio.P(.717,.841,.793),1.21)
  crate(radio,-.47,.821,.127)
  remember('radio',radio.P(.028,1.129,1.187))

  // A pool of late light falls over two empty cups and an unfinished book.
  const room=local(7.2,13,0)
  table(room,0,.884,.818,2.14,.945)
  room.R(-.468,.857,1.023,.19,.088,0x593d26)
  room.R(-.468,1.176,1.023,.038,.629,0xab7846)
  room.R(-.468,1.382,1.023,.114,.103,0x785038)
  const shadeMat=new T.MeshBasicMaterial({color:0xf99d40,side:T.DoubleSide})
  custom(new T.CylinderGeometry(.157,.334,.319,32,1,true),shadeMat,room.P(-.468,1.521,1.023))
  for(let i=0;i<22;i++) {
    const a=TAU*i/22
    bar(room.P(-.468+.334*Math.sin(a),1.362,1.023+.334*Math.cos(a)),
      room.P(-.468+.157*Math.sin(a),1.681,1.023+.157*Math.cos(a)),.005,0x914729,'fiber')
  }
  room.R(-.468,1.358,1.023,.335,.023,0x98592f)
  room.R(-.468,1.68,1.023,.159,.021,0x835733)
  add('bulb',room.P(-.468,1.39,1.023),.103,.112,.101,0xffe4bc)
  const lampGlow=halo(room.P(-.468,1.487,1.273),2.56,2.21,0xff9330)
  const houseLight=lamp(room.P(-.465,1.428,1.399),0xff9e46,1.285,5.77)
  for(const u of [.113,.629]){
    const v=u<.3?.744:.868
    room.R(u,.896,v,.088,.156,0x93957e)
    room.R(u,.974,v,.091,.013,0xbb9e72)
    room.R(u,.986,v,.077,.003,0x562c17)
    custom(new T.TorusGeometry(.047,.012,7,12),metal,room.P(u+.091,.911,v))
  }
  for(let i of [-1,1]){
    const p=room.P(.271+i*.121,.857,1.163)
    add('box',p,.237,.035,.296,0xd6bd92,xyz(0,.05,i*.112))
    for(let k=0;k<13;k++){
      add('box',p.clone().add(V(0,.019,-.107+k*.017)),.144+.029*rng(),.001,.003,0x5e5346,xyz(0,.05,i*.112))
    }
  }
  for(let j of [-1,1]){
    const u=j*1.398
    table(room,u,1.186,.51,.537,.483)
    room.B(u,.854,1.402,.521,.271,.058,0x71533a,'masonry')
    for(let k of [-1,1]) room.B(u+k*.212,.751,1.397,.052,.464,.064,0x735237)
  }
  plant(room.P(1.842,.127,.438),1.78)
  remember('lamp',room.P(-.468,1.525,1.216))

  // The route ends at a railing above a narrow service canal. Staggered
  // backs of apartments and a pump house rise out of the mist beyond it.
  // Nothing beyond the rail participates in pedestrian collisions.
  function endCourt(s) {
    const facing=s<0?0:Math.PI
    const far=(x,y,d,w,h,t,c)=>box(x,y,s*d,w,h,t,c,'distant')
    const joint=0x10191d,wallTone=0x263539, frame=0x132227
    function tower(x,d,width,rows,interval,tone,roof){
      const h=rows*interval+.71
      far(x,h*.5,d+1.41,width,h,2.82,tone)
      const panels=Math.max(1,Math.round(width/1.91))
      const span=width/panels
      for(let j=0;j<rows;j++) {
        const y=j*interval+1.53
        far(x,y-1.34,d-.16,width+.094,.18,.4,frame)
        for(let k=0;k<panels;k++){
          const u=x+span*(k+.5-panels/2)
          const w=span*(.57+rng()*.15)
          far(u,y,d-.081,w+.16,1.69,.166,joint)
          const lit=rng()<.33
          const fill=lit?choose([0xffb250,0xd96529,0xe19141,0xffc870,0x68baca]):choose([0x0b191d,0x203434,0x172a31])
          far(u,y,d-.179,w,1.44,.037,fill)
          far(u,y+.274,d-.227,w+.07,.082,.068,frame)
          far(u-.124,y,d-.215,.072,1.48,.066,joint)
          if(lit){
            far(u+w*.41,y,d-.214,w*.17,1.46,.057,0x694934)
            far(u-w*.249,y-.601,d-.226,w*.36,.262,.062,frame)
            halo(V(u,y,s*(d-.289)),w*1.6,2.42,color(fill).multiplyScalar(.32))
          }
        }
        if(j%3===1){
          far(x,y-1.014,d-.491,width+.15,.193,1.09,joint)
          far(x,y-.128,d-.99,width+.12,.063,.059,frame)
          for(let k=-2;k<=2;k++) far(x+width*.218*k,y-.57,d-.99,.051,.928,.06,joint)
        }
      }
      for(const side of [-1,1])far(x+(width*.5-.119)*side,h*.5,d-.221,.117,h,.153,joint)
      far(x,h+.03,d+.87,width+.31,.182,2.36,frame)
      if(roof){
        far(x+.29,h+1.25,d+1.47,width*.61,2.47,2.77,frame)
        far(x-.37,h+2.98,d+.41,.089,6.12,.11,joint)
        far(x-.37,h+5.97,d+.41,.139,.224,.126,red)
        halo(V(x-.37,h+5.98,s*(d+.29)),1.64,1.62,red)
      }
    }
    const dir=s<0?1:-1
    tower(-2.972*dir,23.74,3.46,4,2.73,0x142429,true)
    tower(3.19*dir,25.61,4.16,6,3.07,0x1d2b30,true)
    tower(-3.66*dir,30.47,6.21,10,2.89,wallTone,true)
    tower(3.47*dir,33.41,4.841,12,2.62,0x27474d,true)
    tower(.083*dir,39.82,7.61,13,3.12,0x304653,false)

    // A crooked stack of rainwater pipes and a thin strip of spill light
    // break the near silhouette. The other side has a fire escape instead.
    for(const [x,d,r] of [[-1.31,23.17,.093],[-1.07,22.97,.146],[1.29,25.07,.079]]){
      const u=x*dir, H=x>0?18.96:11.91
      bar(V(u,.03,s*d),V(u,H,s*d),r,iron)
      for(let y=.45;y<H;y+=1.84)far(u,y,d,r*2.45,.104,r*2.29,0x1b282b)
    }
    for(const y of [1.23,3.95,6.67,9.39]){
      const x=1.18*dir
      far(x,y,24.801,1.357,.188,1.42,frame)
      for(const k of [-1,1])far(x+k*.576,y+.438,24.129,.064,.937,.07,joint)
      far(x,y+.862,24.126,1.38,.065,.076,joint)
      bar(V(x-.578,y,s*24.129),V(x+.578,y+2.73,s*24.129),.037,iron)
    }
    const cross=local(0,s*25.86,facing)
    for(const v of [3.86,4.172]){
      far(0,v,26.01,7.12,.209,.163,frame)
      for(let x=-3.3;x<3.48;x+=.856)far(x,v,26.01,.097,.265,.224,joint)
    }
    far(0,4.8,26.01,7.12,.068,.11,frame)
    for(let j=-3;j<=3;j++)far(j*.818,4.42,26.01,.061,.891,.062,joint)
    for(let i=0;i<4;i++){
      wire(cross.P(-3.623,6.723+.113*i,2.511),cross.P(3.36,7.68+.175*i,1.65),1.47+.128*i,.026)
    }
    for(let i=0;i<3;i++){
      wire(cross.P(-3.42,13.77+.26*i,2.91),cross.P(3.48,11.079+.151*i,2.23),1.31+.194*i,.024)
    }
    // Cage lamps beneath the gantry, of intentionally unequal lengths.
    for(const [u,h,lit] of [[-.82,2.58,0xff3613],[.793,3.122,0xff8c2a]]){
      cross.R(u,(h+3.92)*.5,0,.028,3.92-h,trim)
      far(u*dir,h,25.83,.255,.461,.264,lit)
      for(const k of [-1,1])far(u*dir,h+k*.236,25.83,.341,.062,.302,joint)
      halo(cross.P(u,h,.17),2.32,2.21,lit)
    }
    far(-1.774*dir,7.65,22.96,.259,3.284,.224,joint)
    far(-1.774*dir,7.65,22.77,.084,3.05,.134,0xff491a)
    halo(V(-1.774*dir,7.65,22.667*s),1.556,4.38,0xf54f14)
    far(1.014*dir,2.3,23.87,.067,1.62,.073,0xffb558)
    halo(V(1.013*dir,2.3,23.762*s),1.02,2.44,0xe79336)
    // Weak warehouse lights behind the last visible windows.
    halo(V(.29*dir,6.721,s*36.84),8.617,19.41,0x16989f)
    halo(V(-.633*dir,16.74,s*36.72),8,17.32,0x217b81)
  }
  endCourt(-1)
  endCourt(1)
  // Repair lights overhanging the gutter, carried on old angle brackets.
  function gutterLamp(x,y,z,height,c){
    const side=Math.sign(x)
    const wallX=side*3.47
    box((wallX+x)/2,y+height*.5+.143,z,Math.abs(wallX-x)+.286,.065,.074,iron)
    bar(V(wallX,y+height*.5+.697,z),V(x,y+height*.5+.15,z),.022,trim)
    box(x,y,z,.158,height+.26,.132,0x312621)
    box(x,y,z+.082,.079,height,.056,c,'light')
    box(x-side*.085,y,z,.049,height,.061,c,'light')
    for(const f of [-1,1])box(x,y+f*height*.5,z,.19,.064,.196,iron)
    halo(V(x,y,z+.125),1.431,2.034*height,c)
  }
  gutterLamp(-2.416,2.659,-4.983,.976,0xff4b13)
  gutterLamp(2.09,2.79,-11.253,1.238,0xff8d2b)
  gutterLamp(-2.128,3.417,10.932,1.133,0xff6021)

  // Shafts of damp light between the towers. Large low-opacity billboards
  // are occluded by the nearer railings and pipes, including in the mirror.
  for(const s of [-1,1]){
    halo(V(.247,2.3,s*28.61),7.325,11.223,0x39c9c5)
    halo(V(-.66,.36,s*21.855),11.23,4.686,0x38a8ae)
    halo(V(1.728,18.472,s*25.596),14,22,0x307781)
    halo(V(-.269,20.11,s*16.34),12,22,0x24727d)
    halo(V(s*12.94,1.08,-14.1),6.1,3.2,0x287e80)
    halo(V(s*12.94,1.31,10.57),6.1,3.2,0x276668)
  }
  const beacon=lamp(V(-2.04,2.41,-6.61),0x33ffe6,8.328,7.42)
  const shopLight=lamp(V(2.273,3.693,3.754),0xff4123,4.12,5.56)
  const lights = [
    [-2.21,2.41,4.572,0x61ffde,3.5],[2.211,2.07,-13.7,0xff892c,6.4],
    [-2.13,2.01,11.39,0xff9437,5.6],[12.69,2.27,7.21,0xff7743,5.21],
    [-12.73,2.37,5.22,0xffa667,4.16],[12.77,2.23,-10.6,0x54e7d6,5.2],
    [7.071,2.1,-1.52,0xffb445,5.66],[-8.46,2.48,15.44,0x33ffcd,7.44],
    [-12.76,2.55,-10.33,0xff7722,5.86],[7.236,2.54,-18.82,0x62d7ff,5.73],
    [-4.793,2.2,-18.32,0xdb7239,5.04]
  ]
  const roaming=lamp(V(-2.21,2.41,4.572),mint,3.51,5.8)
  // Divide only the largest instance pools into spatial batches. Both eyes
  // can then reject inaccessible courts without uploading matrices per frame.
  const pools={}
  for(const [kind,[geo,mat,instances]] of Object.entries(bins)){
    const split=instances.length>2900
    const zones=new Map()
    for(const pair of instances){
      const e=pair[0].elements
      const key=split ? Number(e[12]>0)+':'+Math.round(e[14]/16) : 'all'
      if(!zones.has(key))zones.set(key,[])
      zones.get(key).push(pair)
    }
    for(const [key,items] of zones){
      const mesh=new T.InstancedMesh(geo,mat,items.length)
      mesh.name=kind+' '+key
      items.forEach(([m,c],i)=>{
        mesh.setMatrixAt(i,m)
        mesh.setColorAt(i,c)
      })
      mesh.castShadow=['masonry','box','pipe'].includes(kind)
      mesh.receiveShadow=['masonry','box','pipe','leaf','pot','sphere'].includes(kind)
      if(kind==='halo')mesh.renderOrder=2
      mesh.computeBoundingSphere()
      if(!split)pools[kind]=mesh
      root.add(mesh)
    }
    instances.length=0
  }
  let lampLevel=0,airLevel=0,redLevel=0,radioLevel=0
  let active=0
  const flareColor=new T.Color()
  function tint(k,i,c,strength){
    const inst=pools[k]
    inst.setColorAt(i,flareColor.setHex(c).multiplyScalar(strength))
    inst.instanceColor.needsUpdate=true
  }
  function update(t,dt,camera,flags) {
    const f=1-Math.exp(-dt*4.31)
    lampLevel+=(Number(flags.has('lamp'))-lampLevel)*f
    airLevel+=(Number(flags.has('air'))-airLevel)*f
    radioLevel+=(Number(flags.has('radio'))-radioLevel)*f
    redLevel+=(Number(flags.has('umbrella'))-redLevel)*f
    const pulse=.72+.18*Math.sin(t*9.63)+.096*Math.sin(t*21.8)
    houseLight.intensity=1.285+lampLevel*7.85+.125*pulse
    shadeMat.color.setHex(0xe4822b).lerp(flareColor.setHex(0xffe1a1),lampLevel)
    tint('halo',lampGlow,0xff9330,.37+lampLevel*1.65)
    if(answeringPane!==undefined){
      const reply=T.MathUtils.smoothstep(lampLevel,.76,.999)
      tint('pane',answeringPane,0xffbc66,.064+1.74*reply)
      tint('halo',answeringGlow,0xff9933,.058+.58*reply)
    }
    radioLight.intensity=1.98+radioLevel*(1.4+2.87*pulse)
    tint('light',scale,0xffad48,.39+radioLevel*(1.37+1.07*pulse))
    tint('halo',dial,0xffad43,.26+radioLevel*(1.3+.42*pulse))
    const warmth=airLevel*(.8+.2*Math.sin(t*2.66))
    lid.rotation.y=airLevel*2.126
    lid.position.y=1.461+.158*airLevel
    lid.position.z=4.6-.065*airLevel
    lid.rotation.x=-airLevel*.195
    airLight.intensity=3.59+warmth*2.93
    jarSolid.emissiveIntensity=.32+1.67*warmth
    tint('halo',airFlare,0xffb24e,.1+warmth*.88)
    umbrellaLight.intensity=7.24+redLevel*2.81
    const open=.61+.39*redLevel
    parasol.scale.set(open,1.86-.86*redLevel,open)
    parasol.rotation.y=.17*redLevel+.016*Math.sin(t*1.35)
    canopyMat.emissiveIntensity=1.89+redLevel*2.53
    tint('halo',parasolHalo,0xff2609,.13+redLevel*.72)
    beacon.intensity=8.25+.51*Math.sin(t*.89)
    shopLight.intensity=4.12+.287*Math.sin(t*2.55)
    const eye=camera.position
    let closest=active, best=Infinity
    for(let i=0;i<lights.length;i++){
      const l=lights[i]
      const d=(eye.x-l[0])**2+(eye.z-l[2])**2
      if(d<best){best=d;closest=i}
    }
    if(closest!==active) {
      roaming.intensity+=(0-roaming.intensity)*Math.min(1,dt*11)
      if(roaming.intensity<.05)active=closest
    }else{
      const l=lights[active]
      roaming.position.set(l[0],l[1],l[2])
      roaming.color.setHex(l[3])
      roaming.intensity+=(l[4]-roaming.intensity)*f
    }
  }
  return {bounds,solids,points,update}
}
