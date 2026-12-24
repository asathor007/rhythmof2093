import * as T from '../vendor/three.module.min.js'

// Both subjects keep their depth and framing. Reflected light travels from
// the live boundary, even when it is being pulled across the two objects.
export const exchange = `
  uniform float age,aspect;
  uniform int pair;
  float square(float x){return x*x;}
  float filament(float metres,float thin){
    return exp(-abs(metres)*thin);
  }
  vec3 exchange(vec3 base,float d) {
    float power=smoothstep(0.,.13,age)*(1.-smoothstep(.43,1.,age));
    float strength=power*(1.-smoothstep(.24,.46,abs(v.y-.54)));
    float distanceX=abs(d),spread=age*(1.42-age*.5);
    vec3 gold=vec3(1.,.56,.18),silver=vec3(.24,.72,.9);
    vec3 dye=mix(silver,gold,smoothstep(-.05,.05,d));
    if(pair==2)dye=vec3(1.,.45,.11);
    if(pair==3)dye=mix(vec3(1.,.59,.24),vec3(1.,.29,.12),smoothstep(-.1,.1,d));
    vec3 col=base;
    float wing=exp(-square((distanceX-spread*.64)*7.));
    float halo=exp(-distanceX*12.);
    col+=strength*dye*(.155*halo+.064*wing+.49*filament(d,122.));
    col*=1.+strength*(.12+.11*wing)*dye;
    if(pair==1){
      // Reflections of a single raindrop, stretching in perspective.
      vec2 xy=vec2(d,(v.y-.5)*3.4/min(aspect,1.75));
      float r=length(xy);
      for(int j=0;j<3;j++){
        float front=spread*.59-.060*float(j);
        float delta=r-front;
        float line=filament(delta,510.)+.18*filament(delta,80.);
        col+=strength*(.22*dye+.165)*line*smoothstep(.012,.08,front)*(1.-.20*float(j));
      }
    }else if(pair==2){
      // The lamp warms the other side of the bench.
      vec2 xy=vec2((d-.21+age*.63)*aspect,v.y-.59);
      col+=strength*gold*.22*exp(-dot(xy,xy)*9.);
    }else if(pair==4){
      // Interfering transmissions. Each strand begins and ends in the mist.
      float a=exp(-square(d*2.7));
      for(int j=0;j<3;j++){
        float k=float(j);
        float phase=d*(21.+3.*k)+age*15.2;
        float y=.5+.061*a*sin(phase+.92*k)*cos(phase*.37+k);
        col+=strength*a*mix(dye,vec3(1.),.34)*(.27-.055*k)*filament(v.y-y,448.);
      }
    }
    return col;
  }`

export function radiantDust(u,mobile){
  const n=mobile?112:184,xyz=new Float32Array(3*n)
  let seed=20932048
  for(let i=0;i<xyz.length;i++){
    seed=(Math.imul(seed,1664525)+1013904223)>>>0
    xyz[i]=seed/4294967296
  }
  const shape=new T.BufferGeometry()
  shape.setAttribute('position',new T.BufferAttribute(xyz,3))
  const dust=new T.Points(shape,new T.ShaderMaterial({
    uniforms:u,depthTest:false,depthWrite:false,transparent:true,
    vertexShader:`
      uniform float age,seam,density;
      uniform int pair;
      varying float opacity,spin,k;
      void main(){
        float a=position.x,b=position.y;
        k=position.z;
        float life=(age-.41*b+.11)/(.58+.22*k);
        float fade=smoothstep(.0,.22,life)*(1.-smoothstep(.57,1.,life));
        spin=a*82.+age*(3.+b*7.);
        float offset=2.*a-1.;
        float x=0.,y=0.;
        float size=5.+k*k*18.;
        if(pair==1){
          // Small pearls suspended for a moment, then falling back into the rain.
          x=offset*(.066+life*.37);
          y=.62+.30*k-.50*life*life-.16*b;
          size*=.88;
        }else if(pair==2){
          x=.29+offset*.13-life*(.33+.54*k);
          y=.31+.22*a+.47*life+.06*sin(spin);
        }else if(pair==3){
          x=-.35+.24*a+life*.65+.06*cos(spin);
          y=.85-.46*life+.1*sin(spin)+.16*offset;
          size=8.+k*k*28.;
        }else{
          x=offset*(.018+life*.55);
          y=.5+.065*sin(x*22.+age*15.)*cos(x*9.+age*5.)+(k-.5)*.22*life;
          size*=.74;
        }
        gl_Position=vec4((seam+x)*2.-1.,y*2.-1.,0.,1.);
        gl_PointSize=size*density;
        opacity=fade*(.43+.52*k)*smoothstep(.0,.13,age)*(1.-smoothstep(.63,1.,age))
               *smoothstep(.25,.4,y)*(1.-smoothstep(.77,.9,y));
      }`,
    fragmentShader:`
      uniform int pair;
      varying float opacity,spin,k;
      void main(){
        vec2 p=gl_PointCoord-.5;
        float r=length(p);
        float shine=1.-smoothstep(.015,.122,r);
        vec3 tint=mix(vec3(1.,.57,.19),vec3(1.,.93,.64),k);
        float a=shine+.44*exp(-r*9.);
        if(pair==1){
          float q=length(p*vec2(1.55,.84));
          a+=.56*exp(-abs(q-.157)*61.);
          tint=mix(vec3(.69,.88,1.),vec3(1.,.91,.62),k);
        }else if(pair==3&&k>.48){
          p=mat2(cos(spin),sin(spin),-sin(spin),cos(spin))*p;
          p.y*=1.27+1.78*abs(sin(spin));
          float q=length(p+vec2(0.,.48*p.x*p.x))+.35*p.x;
          a=1.-smoothstep(.235,.31,q);
          tint=mix(vec3(.98,.32,.16),vec3(1.,.91,.75),.4+.47*sin(spin)+p.y);
        }
        gl_FragColor=vec4(mix(tint,vec3(1.),shine*.36),opacity*min(1.,a));
      }`
  }))
  dust.frustumCulled=false;dust.visible=false;dust.renderOrder=12
  return dust
}

