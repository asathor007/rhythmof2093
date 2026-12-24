import * as T from '../vendor/three.module.min.js'

// The view below the stone is mirrored in world space. Crop its frustum to
// the floor, so the undersides of a tower or platform never cover the sky.
function mirrorView(eye,mirror,matrix) {
  mirror.copy(eye,false)
  mirror.position.y=-eye.position.y
  mirror.rotation.set(-eye.rotation.x,eye.rotation.y,0,'YXZ')
  mirror.updateMatrixWorld()
  const P=mirror.projectionMatrix,e=P.elements
  const floor=new T.Plane(new T.Vector3(0,1,0),-.003).applyMatrix4(mirror.matrixWorldInverse)
  const v=new T.Vector4(...floor.normal.toArray(),floor.constant)
  const clip=new T.Vector4((Math.sign(v.x)+e[8])/e[0],(Math.sign(v.y)+e[9])/e[5],-1,(1+e[10])/e[14])
  v.multiplyScalar(2/v.dot(clip))
  e[2]=v.x;e[6]=v.y;e[10]=v.z+1;e[14]=v.w
  matrix.multiplyMatrices(P,mirror.matrixWorldInverse)
}

const surface=`
  vec2 uv0=stonePos.xz;
  float fine=texture2D(chips,uv0*.337).g;
  vec2 grain=texture2D(chips,uv0*.281+.34).gb;
  float wet=texture2D(chips,uv0*.071,2.0).g;
  float stain=sin(uv0.x*1.7+cos(uv0.y*2.4))*.18+sin(uv0.y*1.7+sin(uv0.x*3.41))*.24+.32+wet*1.6;
  vec2 base=projected.xy/projected.w*.5+.5;
  float dist=length(cameraPosition.xz-uv0);
  vec2 offset=(grain-.07)*vec2(.053,.282);
  offset.y+=.0028*sin(uv0.y*127.0+2.7*cos(uv0.x*19.)+time*.47);
  vec2 cell=uv0*1.6;
  float seed=fract(sin(dot(floor(cell),vec2(72.49,33.53)))*1237.921);
  float age=fract(time*.98+seed*91.);
  float radius=length(fract(cell)-vec2(.3+.4*seed,.5));
  float ring=(1.-smoothstep(.003,.031,abs(radius-age*.32)))*(1.-age)*rainLevel;
  offset+=.011*ring*normalize(fract(cell)-.5+.00001);
  float fresnel=1.-clamp(normalize(cameraPosition-stonePos).y,0.,1.);
  #ifdef CLOUD_GARDEN
    vec2 joint=uv0/vec2(1.6,1.6);
    vec2 dq=fwidth(joint);
    vec2 mortar=1.-smoothstep(vec2(.0004),dq+.0016,abs(fract(joint+.5)-.5));
    float gold=1.-smoothstep(.006,.009+fwidth(uv0.x),abs(abs(uv0.x)-1.71));
    gold=max(gold,1.-smoothstep(.007,.011+fwidth(dist),abs(length(uv0)-8.46)));
    float polish=clamp(.081+pow(fresnel,3.)*.29+rainLevel*.14,.0,.6);
    vec3 reflection=texture2D(pool,base+offset*.23,1.4).rgb;
    float roughnessStone=.96+.035*stain+.11*(fine-.06);
    outgoingLight=mix(outgoingLight*roughnessStone,reflection,polish);
    outgoingLight*=1.-max(mortar.x,mortar.y)*.24;
    outgoingLight=mix(outgoingLight,outgoingLight*vec3(.94,.634,.29),gold*.91);
    outgoingLight+=vec3(.19,.16,.09)*ring;
  #else
    float smoothPatch=smoothstep(.5,.88,stain);
    offset*=mix(1.5,.29,smoothPatch);
    vec3 bounce=texture2D(pool,clamp(base+offset,.001,.999),.68).rgb;
    float film=(.51+fresnel*.72)*mix(.36,1.,smoothPatch);
    outgoingLight=outgoingLight*(.26+3.8*fine)+bounce*film*vec3(1.37,1.,.94)+vec3(.027,.06,.07)*ring;
    outgoingLight+=vec3(.020,.037,.046)*fine;
  #endif
`
export function makeGround(scene,world,day,assets){
  const target=new T.WebGLRenderTarget(640,400,{minFilter:T.LinearMipmapLinearFilter,generateMipmaps:true})
  const eye=new T.PerspectiveCamera(),projection=new T.Matrix4()
  const uniforms={pool:{value:target.texture},chips:{value:assets.paving},
    time:{value:0},reflection:{value:projection},rainLevel:{value:day?0:1}}
  const material=new T.MeshPhongMaterial({color:day?0xebe5dc:0x484b50,
    specular:day?0x242021:0x3a4e59,shininess:day?31:18})
  material.defines=day?{CLOUD_GARDEN:1}:{}
  material.onBeforeCompile=s=>{
    Object.assign(s.uniforms,uniforms)
    const vars='varying vec4 projected; varying vec3 stonePos;\n'
    s.vertexShader=vars+'uniform mat4 reflection;\n'+s.vertexShader.replace('#include <project_vertex>',
      '#include <project_vertex>\nstonePos=(modelMatrix*vec4(position,1.)).xyz; projected=reflection*vec4(stonePos,1.);')
    s.fragmentShader=vars+'uniform sampler2D pool,chips; uniform float time,rainLevel;\n'+s.fragmentShader.replace('#include <opaque_fragment>',surface+'\n#include <opaque_fragment>')
  }
  const [l,r,b,f]=world.bounds
  const ground=new T.Mesh(new T.PlaneGeometry(r-l+.93,f-b+.93),material)
  ground.position.set((l+r)/2,0,(b+f)/2)
  ground.rotation.x=-Math.PI/2
  ground.receiveShadow=true
  scene.add(ground)
  let last=-1
  function reflect(renderer,camera,t,rain,now,force,moving,mobile){
    uniforms.time.value=t;uniforms.rainLevel.value=rain
    const w=Math.min(renderer.domElement.width>>1,mobile?610:850)
    const h=Math.min(mobile?670:820,Math.round(w/camera.aspect))
    // Reflection cadence follows real frame time, independent of slow rain.
    const interval=mobile?(moving?1/30:1/10):(moving?0:.066)
    if(!force&&w===target.width&&h===target.height&&now-last<interval-.001)return
    last=now
    target.setSize(Math.max(64,w),Math.max(64,h))
    mirrorView(camera,eye,projection)
    ground.visible=false
    const previous=renderer.getRenderTarget()
    renderer.setRenderTarget(target)
    renderer.render(scene,eye)
    renderer.setRenderTarget(previous)
    ground.visible=true
  }
  return {reflect}
}

