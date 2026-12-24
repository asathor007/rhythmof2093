import * as T from '../vendor/three.module.min.js'

// A swept foot, belly, lip and inner wall. Carve the unglazed chip through
// the rim itself, so the opening and its shadow survive the overhead view.
function vessel(){
  const rows=[
    [.001,.006],[.223,.006],[.238,.008],[.246,.017],[.247,.028],[.244,.057],
    [.251,.066],[.272,.071],[.303,.085],[.34,.106],[.377,.133],[.41,.17],
    [.43,.201],[.45,.241],[.466,.29],[.478,.34],[.486,.405],[.493,.473],
    [.497,.502],[.499,.522],[.5,.532],[.499,.536],[.496,.54],[.492,.541],
    [.485,.541],[.48,.539],[.478,.536],[.477,.53],[.476,.517],[.475,.498],
    [.471,.455],[.463,.36],[.437,.26],[.386,.18],[.32,.138],[.22,.11],[.001,.096]
  ]
  const divisions=384,p=[],uv=[],index=[],cuts=[]
  for(let i=0;i<=divisions;i++){
    const a=i/divisions*Math.PI*2
    const distance=Math.abs(a-.48)
    const notch=Math.max(0,1-distance/.125)**.64*(.03+.004*Math.sin(a*121.)+.006*Math.sin(a*49.))
    const wobble=.0013*Math.cos(9*a+.32)+.0009*Math.sin(16*a)+.001*Math.sin(a*4+1.)
    for(let j=0;j<rows.length;j++){
      const [r,y]=rows[j], k=p.length/3
      const lip=T.MathUtils.smoothstep(y,.484,.538)
      const rad=r+wobble*(.27+y)+.00048*Math.sin(140*y+a*3.)-.0035*lip*(notch/.037)
      p.push(rad*Math.sin(a),y+wobble*lip-notch*lip,rad*Math.cos(a))
      cuts.push(notch*lip,j>25?1:0,y)
      uv.push(i/divisions*4.0,(j<25?y:1.08-y)*1.55)
      if(i>0&&j>0){
        const prev=k-rows.length
        index.push(prev-1,k,prev,k,prev-1,k-1)
      }
    }
  }
  const g=new T.BufferGeometry()
  g.setIndex(index)
  g.setAttribute('position',new T.Float32BufferAttribute(p,3))
  g.setAttribute('cuts',new T.Float32BufferAttribute(cuts,3))
  g.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
  g.computeVertexNormals()
  return g
}

const surface=`
  varying vec2 tex;
  varying vec3 point,N,profile;
  uniform sampler2D glaze,day;
  uniform float hover,depth,rain;
  float sat(float a){return clamp(a,0.,1.);}
  // Distance to the two nearest kiln grains. Faintly bend the seams with
  // the clay texture, then anti-alias in screen space.
  float crazing(vec2 st){
    vec2 tile=floor(st),local=fract(st);
    vec2 nearest=vec2(7.);
    for(int j=-1;j<=1;j++){
      for(int i=-1;i<=1;i++){
        vec2 d=vec2(float(i),float(j));
        vec2 q=tile+d;
        vec2 jitter=fract(sin(vec2(dot(q,vec2(19.8,7.2)),dot(q,vec2(27.13,31.75))))*21788.41);
        vec2 r=d+jitter*.88+.06-local;
        float a=dot(r,r);
        nearest=vec2(min(a,nearest.x),min(nearest.y,max(a,nearest.x)));
      }
    }
    float line=sqrt(nearest.y)-sqrt(nearest.x);
    float w=max(.009,min(.15,fwidth(line)*.83));
    return (1.-smoothstep(.004,.012+w,line))*clamp(.046/w,.16,1.);
  }
  void main(){
    vec3 sampleColor=texture2D(glaze,tex).rgb;
    float hair=crazing(tex*vec2(9.,7.5)+.045*sin(tex.yx*58.)+.102*sampleColor.gb);
    vec3 base=sampleColor*vec3(.88,1.02,1.02);
    vec3 V=normalize(cameraPosition-point),n=normalize(N);
    float ridges=sin(point.y*960.+.13*sin(135.*point.x))*.002;
    n.y+=ridges+(.52-sampleColor.g)*.09;
    n=normalize(n);
    vec3 L=normalize(vec3(.87,.55,-.54));
    float ao=smoothstep(.0,.067,point.y)*.43+.57;
    float front=sat(dot(n,L)),side=sat(dot(n,vec3(.79,.1,-.15)));
    float inner=profile.g;
    float rim=smoothstep(.525,.54,profile.b);
    float edge=1.-max(0.,dot(n,V));
    vec3 R=reflect(-V,n);
    vec2 env=vec2(.5+.47*R.x,.5+.48*R.y);
    vec3 room=texture2D(day,env,2.3).rgb;
    float groove=1.-smoothstep(.02,.1,abs(point.y-.065));
    float crack=1.-smoothstep(.24,.49,sampleColor.g);
    float fired=sat(.66*crack+rim*.85+groove*.47);
    base=mix(base,vec3(.37,.205,.104)*(.39+sampleColor.g),fired);
    float sky=smoothstep(-.17,.44,R.y);
    float exposure=.37+front*.92+side*.28+.14*n.y;
    vec3 color=base*exposure*mix(vec3(1.),vec3(1.35,1.06,.84),side);
    color+=room*room*(.085+.21*sky+.19*edge);
    float windowEdge=smoothstep(-.21,-.07,R.y)*(1.-smoothstep(.03,.095,R.y))*smoothstep(-.18,.3,R.x);
    color+=vec3(.92,.87,.68)*windowEdge*.21;
    color+=vec3(.11,.15,.17)*(.27+.48*sky);
    color+=vec3(1.,.72,.4)*pow(max(0.,R.x*.85+R.y*.31-R.z*.4),9.);
    color+=vec3(1.,.66,.39)*pow(side,4.)*.8;
    color+=vec3(1.,.82,.65)*pow(edge,4.3)*(.24+1.5*front);
    float highlight=pow(sat(dot(R,normalize(vec3(.85,.46,-.54)))),72.);
    color+=vec3(1.,.9,.68)*highlight*1.5;
    if(inner>.4)color*=.62+.38*smoothstep(.33,.53,point.y);
    color+=rim*(.13+side*.31)*vec3(1.,.73,.44);
    color*=mix(vec3(1.),vec3(.57,.32,.22),hair*.83*(1.-rim));
    color*=ao;
    color*=1.-.24*groove;
    vec3 unglazed=vec3(.75,.49,.30)*(.74+front*.69+.31*sampleColor.r);
    color=mix(color,unglazed,smoothstep(.002,.011,profile.r));
    color+=hover*.115*vec3(1.,.81,.51)*(rim+.22+edge*.35);
    color=mix(color,color*vec3(.61,.79,.90),rain*.65);
    color*=mix(vec3(1.),vec3(.31,.52,.57),smoothstep(.42,.92,depth));
    color+=vec3(.05,.12,.12)*inner*depth;
    gl_FragColor=vec4(color,1.);
  }`

// There is only one water surface. Its reflected street progressively fills
// the real camera frustum. During the descent the edges stay pinned to the rim.
const tea=`
  uniform sampler2D day,street;
  uniform float t,depth,rain,hover,impulse,aspect;
  uniform vec2 screen,drift,ripple;
  varying vec3 point;
  float hash(vec2 p){return fract(sin(dot(p,vec2(41.73,17.91)))*43758.5453);}
  float wave(vec2 p,float time) {
    vec2 cell=floor(p);
    float seed=hash(cell);
    float age=fract(.69*time+seed*59.);
    float dist=length(fract(p)-.5);
    return cos((dist-age*.42)*75.)*(1.-smoothstep(.0,.12,abs(dist-age*.42)))*(1.-age)*step(.57,seed);
  }
  void main(){
    vec2 p=point.xz/.474;
    float d=length(p);
    vec2 v=gl_FragCoord.xy/screen;
    float close=smoothstep(.31,.96,depth);
    float streetWeight=smoothstep(.045,.67,depth);
    vec2 local=p-ripple;
    float radius=length(local);
    float phase=radius-impulse*1.18;
    float energy=exp(-phase*phase*6.-impulse*1.45);
    float pulse=sin(phase*42.)*energy;
    float rings=sin(d*53.-t*1.94)*.0012+cos(d*41.-t)*.0014;
    vec2 bend=local/max(.013,radius)*pulse*.045+p*rings;
    bend+=.0027*vec2(sin(21.*p.x+t),sin(23.*p.y-.8*t));
    float meniscus=smoothstep(.912,1.,d);
    vec2 roomUv=clamp(vec2(.62+p.x*.29,.57-p.y*.31)+bend*2.7,0.,1.);
    vec3 sky=texture2D(day,roomUv,1.55).rgb;
    vec3 teaColor=mix(vec3(.31,.119,.024),vec3(.74,.347,.052),clamp(.54+.42*p.x-.2*p.y,0.,1.));
    teaColor*=1.-.69*pow(d,8.);
    vec3 color=teaColor+sky*sky*.24;
    color+=vec3(.27,.115,.027)*smoothstep(.27,.77,p.x-bend.y*3.)*(1.-smoothstep(.71,.97,d));
    color+=vec3(.62,.49,.36)*exp(-abs(p.x+.27*p.y-.52+bend.y*3.)*19.)*smoothstep(.026,.6,-p.y);
    color+=vec3(1.,.81,.52)*(.29*meniscus+.7*pow(max(0.,pulse),2.));
    color+=vec3(1.,.82,.56)*smoothstep(.921,.97,d)*(1.-smoothstep(.97,1.,d))*.27;
    vec2 cover=vec2(min(1.,aspect/1.599),min(1.,1.599/aspect));
    vec2 windowUv=(v-.5)*cover*.966+vec2(.5+.204*(1.-cover.x),.5)+drift*vec2(.026,.012);
    vec2 mirrorUv=vec2(.55+.5*p.x,.5-.49*p.y);
    vec2 q=mix(mirrorUv,windowUv,close);
    q+=bend*(1.-.93*close);
    float ground=1.-smoothstep(.14,.39,q.y);
    if(ground>0.){
      float ring=wave(q*vec2(24.,48.),t)+.56*wave(q*vec2(17.,39.)+.47,t*.73);
      q.y+=ground*(.0011*sin(q.y*495.+t*3.+sin(q.x*44.))+.00169*ring);
      color+=vec3(.12,.26,.31)*ring*ground;
    }
    vec3 night=texture2D(street,q).rgb;
    float flicker=smoothstep(.89,1.,sin(t*3.31+3.*sin(t*4.))) * smoothstep(.65,1.,sin(t*28.));
    night*=1.-vec3(.36,.025,.06)*flicker*step(.76,q.x)*smoothstep(.42,.53,q.y);
    night+=vec3(.08,.17,.19)*ground*max(0.,wave(q*vec2(24.,48.),t));
    night+=vec3(.07,.12,.14)*pulse*(.22+.72*ground);
    float reveal=mix(.018+.20*hover+.057*rain,1.,streetWeight);
    reveal*=1.-.8*meniscus;
    color=mix(color,night,reveal);
    color+=vec3(1.,.83,.56)*pow(max(0.,p.x),6.)*.38*(1.-streetWeight);
    gl_FragColor=vec4(color,1.);
  }`

export function makeCup(U) {
  const object=new T.Group()
  const mesh=new T.Mesh(vessel(),new T.ShaderMaterial({
    uniforms:U,side:T.DoubleSide,vertexShader:`
      varying vec2 tex; varying vec3 point,N,profile;
      attribute vec3 cuts;
      void main(){
        tex=uv;profile=cuts;point=position;N=normal;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
      }`,fragmentShader:surface
  }))
  object.add(mesh)
  const liquid=new T.Mesh(new T.CircleGeometry(.475,192),new T.ShaderMaterial({
    uniforms:U,vertexShader:`
      varying vec3 point;
      void main(){
        point=(modelMatrix*vec4(position,1.)).xyz;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
      }`,fragmentShader:tea
  }))
  liquid.rotation.x=-Math.PI/2
  liquid.position.y=.491
  object.add(liquid)
  return object
}
