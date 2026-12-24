import * as T from '../vendor/three.module.min.js'

const skyLight=`
  uniform sampler2D day;
  uniform float rain,t,depth;
  vec3 daylight(vec2 p){
    vec3 c=texture2D(day,p).rgb;
    float luminance=dot(c,vec3(.25,.66,.09));
    vec3 overcast=mix(c,vec3(luminance),.57)*vec3(.61,.72,.82)+vec3(.036,.062,.084);
    float lantern=1.-smoothstep(.055,.148,length((p-vec2(.018,.718))*vec2(1.55,1.)));
    overcast=mix(overcast,c*vec3(1.08,1.,.87),lantern);
    c=mix(c,overcast,rain);
    c+=lantern*c*.047*(sin(t*2.)+.4*cos(3.9*t));
    return c*mix(vec3(1.),vec3(.25,.42,.54),smoothstep(.19,.86,depth));
  }`
export function makeRoom(U){
  const object=new T.Group()
  const backing=new T.Mesh(new T.PlaneGeometry(2,2),new T.ShaderMaterial({
    uniforms:U,depthWrite:false,depthTest:false,
    vertexShader:`varying vec2 coords;
      void main(){coords=uv;gl_Position=vec4(position.xy,.999,1.);}`,
    fragmentShader:skyLight+`
      varying vec2 coords;
      uniform vec4 framing;
      uniform vec2 drift;
      void main(){
        vec2 p=coords*framing.xy+framing.zw;
        p+=vec2(-.0018,.002)*drift;
        p.y-=depth*.067;
        gl_FragColor=vec4(daylight(clamp(p,0.,1.)),1.);
      }`
  }))
  backing.frustumCulled=false;backing.renderOrder=-10
  object.add(backing)

  // Reproject the grain in reference-camera space once per vertex. The table
  // underneath the ceramics is a physical plane sharing their contact points.
  const table=new T.Mesh(new T.PlaneGeometry(34,28),new T.ShaderMaterial({
    uniforms:U,vertexShader:`
      uniform mat4 initial;
      varying vec4 lookup;
      varying vec3 p;
      void main(){
        p=(modelMatrix*vec4(position,1.)).xyz;
        lookup=initial*vec4(p,1.);
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
      }`,
    fragmentShader:skyLight+`
      varying vec4 lookup;
      varying vec3 p;
      uniform vec4 framing;
      uniform vec2 paperFoot;
      uniform float fold;
      float blurDisc(vec2 p,vec2 scale,float radius,float blur){
        return 1.-smoothstep(radius-blur,radius+blur,length(p*scale));
      }
      float lineTick(vec2 p){
        p=abs(p);
        return 1.-smoothstep(.0,.003,max(p.y-.002,p.x-.062));
      }
      void main(){
        vec2 v=lookup.xy/lookup.w*.5+.5;
        vec2 uv=v*framing.xy+framing.zw;
        uv.y=.331-abs(.331-min(uv.y,.658));
        vec3 wood=daylight(uv);
        vec2 d=p.xz;
        vec2 grain=p.xz*vec2(.18,.64);
        vec3 fine=texture2D(day,vec2(.36,.132)+.16*sin(grain+vec2(.3,.1))).rgb;
        wood+=(fine-texture2D(day,vec2(.36,.132)+.16*sin(grain+vec2(.3,.1)),2.25).rgb)*smoothstep(.15,.52,depth)*.57;
        float shade=blurDisc(d,vec2(1.),.319,.19)*.88;
        shade+=blurDisc(d,vec2(1.),.272,.033)*.66;
        float shadow=blurDisc(d+vec2(.70,-.54),vec2(.95,1.),.495,.033);
        shadow=max(shadow,blurDisc(d+vec2(.449,-.34),vec2(.96,1.),.462,.038));
        shadow=max(shadow,blurDisc(d+vec2(.204,-.15),vec2(1.),.377,.039));
        vec2 bird=d-paperFoot;
        float ao=blurDisc(bird+vec2(.084,.01),vec2(1.12,2.6),.30,.22);
        float wing=blurDisc(bird+vec2(.22,-.11),vec2(1.,1.8),.31,.15);
        float k=clamp(max(shade,max(shadow*.83,ao*.82+wing*.23)),0.,1.);
        wood=mix(wood,wood*vec3(.17,.19,.27)+vec3(.008,.012,.018),k*(1.-rain*.41));
        // Only during the fold do the table's eight broken and unbroken marks catch light.
        float a=atan(d.y,d.x)+.12*fold;
        float sector=mod(floor(a/.785398+8.5),8.);
        float l=mod(a+.392699,.785398)-.392699;
        vec2 local=vec2(l*length(d),length(d)-.77);
        float mark=0.;
        for(int i=0;i<3;i++){
          float broken=mod(floor(sector/exp2(float(i))),2.);
          mark+=lineTick(vec2(local.x,local.y-.026*(float(i)-1.)))*(1.-broken*(1.-step(.012,abs(local.x))));
        }
        wood+=vec3(.47,.287,.108)*mark*(.068+.68*fold);
        gl_FragColor=vec4(wood,1.);
      }`
  }))
  table.rotation.x=-Math.PI/2
  object.add(table)
  return {object,table}
}

function seeds(n){
  const a=new Float32Array(n*3)
  let seed=21851
  for(let i=0;i<a.length;i++)a[i]=((seed=Math.imul(seed,1664525)+1013904223|0)>>>0)/4294967296
  return a
}
// Project the crane onto the table using the actual folding triangles.
 // The broader contact shadow is in the wood shader.
export function paperShadow(crane) {
  const shadows=new T.Group()
  const layers=[]
  const mat=new T.ShaderMaterial({
    transparent:true,depthWrite:false,
    side:T.DoubleSide,forceSinglePass:true,
    vertexShader:`
      void main(){
        vec4 p=modelMatrix*vec4(position,1.);
        p.xyz+=vec3(-1.28,-1.,1.04)*p.y;
        p.y=.002;
        gl_Position=projectionMatrix*viewMatrix*p;
      }`,
    fragmentShader:`void main(){gl_FragColor=vec4(.052,.033,.042,.28);}`
  })
  crane.traverse(x=>{
    if(!x.isMesh)return
    const copy=new T.Mesh(x.geometry,mat)
    copy.matrixAutoUpdate=false
    copy.frustumCulled=false
    copy.renderOrder=1
    shadows.add(copy)
    layers.push([x,copy])
  })
  return {object:shadows,update(){
    crane.updateMatrixWorld()
    for(const [x,copy] of layers)copy.matrix.copy(x.matrixWorld)
  }}
}

export function makeMist(U) {
  const group=new T.Group()
  const steam=new T.Mesh(new T.PlaneGeometry(1.28,1.42),new T.ShaderMaterial({
    uniforms:U,transparent:true,depthWrite:false,
    vertexShader:`varying vec2 v;
      void main(){
        v=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
      }`,
    fragmentShader:`
      varying vec2 v;
      uniform float t,depth,rain;
      float hash(vec2 p){return fract(sin(dot(p,vec2(119.34,58.1)))*31921.734);}
      float noise(vec2 p){
        vec2 i=floor(p),a=fract(p);a=a*a*(3.-2.*a);
        return mix(mix(hash(i),hash(i+vec2(1.,0.)),a.x),mix(hash(i+vec2(0.,1.)),hash(i+1.),a.x),a.y);
      }
      void main(){
        float y=v.y;
        float x=v.x-.52-.159*y-.106*sin(y*10.-t*.82)*y;
        float s=t*.25;
        float wriggle=noise(vec2(x*6.-s,y*4.-s))-.5;
        x-=wriggle*(y*.27+.043);
        float n=noise(vec2(x*18.,y*6.-t*.43));
        float dens=0.;
        for(int j=0;j<4;j++){
          float u=float(j);
          float shift=.052*sin(t*.75+u*2.37+6.*y)+.036*sin(y*12.-t+u)+.044*(n-.5);
          float w=.009+.024*y+.007*(1.+sin(9.*y-t+u));
          dens+=exp(-pow(abs((x+shift)/w),2.))*.292;
        }
        float a=dens*(.52+n)*smoothstep(.012,.075,y)*(1.-smoothstep(.15,.81,y));
        gl_FragColor=vec4(mix(vec3(1.,.88,.75),vec3(.85,.88,.93),rain),a*(1.-smoothstep(.065,.54,depth)));
      }`
  }))
  steam.position.set(0,1.185,0);steam.renderOrder=2
  group.add(steam)
  const motes=new T.BufferGeometry()
  motes.setAttribute('position',new T.BufferAttribute(seeds(360),3))
  const dust=new T.Points(motes,new T.ShaderMaterial({
    uniforms:U,transparent:true,blending:T.AdditiveBlending,depthWrite:false,
    vertexShader:`
      uniform float t,px,depth,rain;
      varying float a;
      void main(){
        vec3 p=vec3((position.x-.5)*10.,.42+3.7*fract(position.y+t*.017),position.z*7.-3.);
        p.x+=.22*sin(position.y*19.+t*.33+p.y*.53);
        gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);
        gl_PointSize=px*(2.8+8.*pow(position.x,3.)+position.z*2.5);
        a=(.21+.17*sin(t+position.x*420.))*(1.-smoothstep(.13,.6,depth))*(1.-rain*.85);
      }`,
    fragmentShader:`varying float a;
      void main(){float d=length(gl_PointCoord-.5);gl_FragColor=vec4(1.,.79,.49,a*exp(-d*d*23.));}`
  }))
  dust.frustumCulled=false;dust.renderOrder=3
  group.add(dust)
  return group
}

export function makeRain(U){
  // Each line has perspective speed, length and fall time. In the tea house
  // only rain outside the open frame is visible.
  const g=new T.BufferGeometry(),n=2550,pos=new Float32Array(n*6),input=seeds(n)
  for(let i=0;i<n;i++){
    pos.set(input.subarray(i*3,i*3+3),6*i)
    pos.set(input.subarray(i*3,i*3+3),6*i+3);pos[i*6+5]+=2
  }
  g.setAttribute('position',new T.BufferAttribute(pos,3))
  const rain=new T.LineSegments(g,new T.ShaderMaterial({
    uniforms:U,depthWrite:false,depthTest:false,transparent:true,
    vertexShader:`
      uniform float t,depth,rain;
      uniform vec4 framing;
      varying vec2 uvDay;
      varying float a;
      void main(){
        float z=fract(position.z),endPoint=step(1.,position.z);
        float amount=smoothstep(.66,.99,depth);
        float wild=max(rain,amount);
        float speed=mix(.60,(z*.92+.46)*mix(.57,1.28,amount),wild);
        float tail=fract(position.y-t*speed);
        float x=position.x*1.12-.06+.01*wild*sin(t*.24+z*14.);
        float y=1.23*tail-.13+speed*endPoint*.029;
        vec2 pos=vec2(x+y*(rain*(.046+.05*sin(t*.46+z*3.))+.065*amount),y);
        uvDay=pos*framing.xy+framing.zw;
        gl_Position=vec4(pos*2.-1.,0.,1.);
        a=(.072+pow(z,3.)*.3)*(1.-endPoint*.91);
      }`,
    fragmentShader:`
      varying float a;varying vec2 uvDay;
      uniform float rain,shower,depth;
      void main(){
        float window=step(.315,uvDay.x)*step(.401,uvDay.y)*step(uvDay.y,.49+min(.54,uvDay.x*.79));
        float outside=smoothstep(.67,.97,depth);
        float amount=outside+window*shower*(1.-smoothstep(.02,.34,depth));
        vec3 hue=mix(vec3(1.,.936,.67),vec3(.83,.88,.93),rain);
        gl_FragColor=vec4(mix(hue,vec3(.68,.9,.98),outside),amount*a*mix(1.93,1.,outside));
      }`
  }))
  rain.frustumCulled=false;rain.renderOrder=10
  return rain
}
