import * as T from '../vendor/three.module.min.js'

const PI=Math.PI, TAU=PI*2, {sin,cos,sqrt,pow}=Math
const V=(x=0,y=0,z=0)=>new T.Vector3(x,y,z)
const UP=V(0,1,0)
const color=c=>new T.Color(c)

// Static assemblies share geometry buffers and a vertex-colour palette. Leaves,
// meadow grasses and distant clouds are instanced independently of the stone.
function batch(parent,material,casts=false,receives=false) {
  const p=[],n=[],c=[],faces=[]
  function add(g,tint,x=0,y=0,z=0){
    const rgb=color(tint),start=p.length/3
    const pos=g.attributes.position, nor=g.attributes.normal
    for(let j=0;j<pos.count;j++){
      p.push(pos.getX(j)+x,pos.getY(j)+y,pos.getZ(j)+z)
      n.push(nor.getX(j),nor.getY(j),nor.getZ(j))
      c.push(rgb.r,rgb.g,rgb.b)
    }
    if(g.index)for(const i of g.index.array)faces.push(start+i)
    else for(let j=0;j<pos.count;j++)faces.push(start+j)
    g.dispose()
  }
  function box(x,y,z,w,h,d,col,yaw=0){
    add(new T.BoxGeometry(w,h,d).rotateY(yaw),col,x,y,z)
  }
  function shaft(x,y,z,rb,rt,h,col,segments=16){
    add(new T.CylinderGeometry(rt,rb,h,segments),col,x,y+h*.5,z)
  }
  function rod(a,b,rb,rt,col,sides=8){
    const v=b.clone().sub(a),center=a.clone().lerp(b,.5)
    const g=new T.CylinderGeometry(rt,rb,v.length(),sides)
    g.applyQuaternion(new T.Quaternion().setFromUnitVectors(UP,v.normalize()))
    add(g,col,center.x,center.y,center.z)
  }
  function ring(x,y,z,r,t,col,rx=PI/2,ry=0,segments=64){
    add(new T.TorusGeometry(r,t,7,segments).rotateX(rx).rotateY(ry),col,x,y,z)
  }
  function finish(){
    const geo=new T.BufferGeometry()
    for(const [key,data] of [['position',p],['normal',n],['color',c]])
      geo.setAttribute(key,new T.Float32BufferAttribute(data,3))
    geo.setIndex(faces)
    p.length=n.length=c.length=faces.length=0
    const mesh=new T.Mesh(geo,material)
    mesh.castShadow=casts
    mesh.receiveShadow=receives
    parent.add(mesh)
    return mesh
  }
  return {add,box,shaft,rod,ring,finish}
}

function scatter(parent,geometry,material,casts=false) {
  const matrices=[],palette=[]
  const node=new T.Object3D()
  function place(x,y,z,sx,sy,sz,tint,ax=0,ay=0,az=0){
    node.position.set(x,y,z)
    node.scale.set(sx,sy,sz)
    node.rotation.set(ax,ay,az,'YXZ')
    node.updateMatrix()
    matrices.push(node.matrix.clone())
    palette.push(color(tint))
  }
  function finish(){
    const mesh=new T.InstancedMesh(geometry,material,matrices.length)
    matrices.forEach((m,i)=>{mesh.setMatrixAt(i,m);mesh.setColorAt(i,palette[i])})
    mesh.castShadow=casts
    mesh.receiveShadow=true
    mesh.computeBoundingSphere()
    matrices.length=palette.length=0
    parent.add(mesh)
    return mesh
  }
  return {place,finish}
}

// Sweep an ellipse of varying span along an elevated railway or spiral.
function sweep(count,sides,section){
  const p=[],indices=[]
  for(let k=0;k<=count;k++){
    const [center,a,b]=section(k/count)
    for(let i=0;i<sides;i++){
      const phi=i*TAU/sides
      const u=cos(phi),v=sin(phi)
      p.push(center.x+a.x*u+b.x*v,center.y+a.y*u+b.y*v,center.z+a.z*u+b.z*v)
      if(k===0)continue
      const j=(k-1)*sides+i,l=(k-1)*sides+(i+1)%sides
      indices.push(j,l,j+sides,l,l+sides,j+sides)
    }
  }
  const g=new T.BufferGeometry()
  g.setAttribute('position',new T.Float32BufferAttribute(p,3))
  g.setIndex(indices)
  g.computeVertexNormals()
  return g
}

function glassSkin() {
  return new T.ShaderMaterial({
    side:T.DoubleSide, vertexColors:true,
    vertexShader:`
      varying vec3 vP,vN,vColor;
      void main(){
        vP=position;vN=normal;vColor=color;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
      }`,
    fragmentShader:`
      varying vec3 vP,vN,vColor;
      float rand(vec2 p){
        vec3 q=fract(p.xyx*vec3(.1031,.1030,.0973));
        q+=dot(q,q.yzx+31.32);
        return fract((q.x+q.y)*q.z);
      }
      void main(){
        vec3 N=normalize(vN);
        vec3 V=normalize(cameraPosition-vP);
        float fres=pow(1.-abs(dot(V,N)),2.);
        vec3 R=reflect(-V,N);
        float s=dot(N,normalize(vec3(.84,.51,-.4)));
        float shine=pow(max(0.,dot(R,normalize(vec3(.8,.21,-.57)))),20.);
        float z=length(vP-cameraPosition);
        vec2 grid=vec2((vP.x+vP.z*1.63)*1.65,vP.y*1.46);
        vec2 uv=fract(grid);
        vec2 cell=floor(grid);
        float rib=step(.86,uv.x);
        float floorBar=smoothstep(.42,.5,abs(uv.y-.5));
        float lamp=step(.886,rand(cell))*step(.25,uv.y)*step(uv.y,.83)*(1.-rib);
        float glass=rand(vec2(cell.x,2.2));
        vec3 c=vColor*(.49+.56*s+.17*glass+.18*R.y);
        c=mix(c,vec3(.60,.74,.89),.14+.34*fres);
        c+=vec3(.98,.75,.42)*(.61*shine+.16*max(0.,s));
        c=mix(c,vec3(.64,.72,.78),.21*rib+.14*floorBar);
        c+=lamp*vec3(.94,.60,.23)*(.88+.29*sin(.9*cell.y));
        float air=1.-exp(-.000023*z*z);
        float cloud=1.-smoothstep(-12.,6.,vP.y);
        vec3 haze=mix(vec3(.69,.80,.93),vec3(.99,.845,.68),.5+.5*R.x);
        c=mix(c,haze,clamp(.78*air+.52*cloud,0.,.93));
        gl_FragColor=vec4(c,1.);
        #include <colorspace_fragment>
      }`
  })
}

function cityscape(scene,rng,pick,remote,glint) {
  const city=batch(scene,glassSkin())
  const pearl=0xf6f5f1,cloud=0xc8d4de,steel=0x6d8a9e
  const crown=(x,z,r,h,signature=false)=>{
    const bottom=-22
    const yaw=rng()*TAU
    const skin=pick([0x93b8d1,0x739abb,0x6893ac,0x98afc1,0x7090a7,0x7c9cb0])
    city.shaft(x,bottom,z,r*1.12,r*.68,h-bottom,skin,12)
    const fins=signature?10:5
    for(let j=0;j<fins;j++){
      const a=yaw+TAU*j/fins
      const top=h+(.8+sin(a)*1.35)*r
      const hi=V(x+.695*r*cos(a),top,z+.695*r*sin(a))
      const lo=V(x+1.07*r*cos(a),bottom,z+1.07*r*sin(a))
      remote.rod(lo,hi,r*(signature?.079:.145),r*.046,j%3===0?pearl:cloud,5)
      if(j%2===0 && r>1.6){
        const mid=hi.clone().lerp(lo,.09)
        glint.rod(mid,hi,r*.019,r*.012,0xffe4b8,4)
      }
    }
    remote.shaft(x,h-.14,z,r*.72,r*.69,.17,pearl,12)
    if(rng()<.7){
      const w=r*.43
      city.shaft(x,h,z,w,w*.79,1.7*r,skin,8)
      remote.shaft(x,h+r,z,.089,.015,r*2.8,pearl,6)
    }
    if(rng()<.45){
      const hh=h*(.5+rng()*.33)
      remote.shaft(x,hh,z,r*.96,r*1.02,r*.145,cloud,16)
      remote.shaft(x,hh+r*.15,z,r*1.02,r*.95,.12,pearl,16)
    }
  }
  for(let k=0;k<3;k++){
    for(let i=0;i<41+k*17;i++){
      const a=(i+rng()*.7)*TAU/(41+k*17)
      const d=53+k*70+rng()*(31+22*k)
      const x=d*sin(a),z=-d*cos(a)
      if(z<0 && Math.abs(x)<.19*d)continue
      // Keep an open saddle in the skyline where the first light comes through.
      const saddle=T.MathUtils.smoothstep(Math.abs(a-.604),.043,.255)
      const h=d*(.029+(.084+.916*saddle)*pow(rng(),2.3)*(.28+.082*k))
      crown(x,z,1.12+rng()*1.53+.5*k,h)
    }
  }
  // The twin sails curl in opposite phases round a cluster of fluted towers.
  const X=0,Z=-115
  crown(X,Z,4.25,57,true)
  for(let j=0;j<7;j++){
    const a=TAU*j/7
    crown(X+4.9*cos(a),Z+4.9*sin(a),1.18+rng()*.56,38+12*cos(a),true)
  }
  for(let side=0;side<2;side++){
    const path=(u,q=0,r=0)=>{
      const a=.38+side*PI+5.67*u
      const radius=17*pow(1-u,2.8)+6.1+2.62*sin(PI*u)
      const w=(4.95-2.5*u)*pow(1-u,.33)+.08
      const h=.95*(1-u)+.24
      const origin=V(X+radius*cos(a),68*u-5,Z+radius*sin(a))
      // Ribbon width follows the pitch, keeping the sweep continuous at the summit.
      const across=V(-sin(a),-.37-.7*pow(1-u,2),cos(a)).normalize().multiplyScalar(w)
      const radial=V(cos(a)*h,0,sin(a)*h)
      return [origin.addScaledVector(across,q).addScaledVector(radial,r),across,radial]
    }
    remote.add(sweep(112,22,u=>path(u)),pearl)
    for(const v of [-.97,-.72,-.44,-.16,.15,.44,.72,.97]){
      const pts=Array.from({length:85},(_,i)=>path(i/84,v,sqrt(1-v*v))[0])
      const edge=Math.abs(v)>.9
      const tube=new T.TubeGeometry(new T.CatmullRomCurve3(pts),100,edge?.113:.041,5,false)
      if(edge)glint.add(tube,0xffe3aa)
      else remote.add(tube,0xc5d1df)
    }
  }
  remote.shaft(0,57,-115,.27,.063,8,pearl,12)
  glint.shaft(0,64.7,-115,.15,.01,.37,0xfff4ce,6)
  // Apertures cut out a second skyline, alternating with the slender spires.
  for(const [x,z,r] of [[-41,-96,6],[55,-109,10],[-112,32,12],[30,97,9],[117,19,8]]){
    const yaw=Math.atan2(x,z)
    const pts=[]
    for(let j=0;j<=42;j++){
      const a=j*PI/42
      pts.push(V(x+cos(yaw)*r*cos(a),-10+sin(a)*r*4.5,z-sin(yaw)*r*cos(a)))
    }
    remote.add(new T.TubeGeometry(new T.CatmullRomCurve3(pts),66,.52,8),pearl)
  }
  city.finish()
}

function makeTransit(scene,remote,glint) {
  const convoys=[]
  const ceramic=0xf1f1ee, trim=0xffe0ae
  for(const [index,[radius,base,amp,speed,phase]] of [
    [39,1.75,3.6,.12,-.51],[60,6.8,6.1,-.082,.77],[89,1.6,3.8,.046,2.5]
  ].entries()){
    function track(a,dr=0,dy=0){
      const r=radius+dr
      const y=base+amp*sin(2*a+.68*index)+.73*sin(4*a+.47)
      return V(r*sin(a),y+dy,-r*cos(a))
    }
    function deck(offset,height,width,thick){
      return sweep(204,10,u=>{
        const a=u*TAU
        return [track(a,offset,height),V(sin(a)*width,0,-cos(a)*width),V(0,thick,0)]
      })
    }
    remote.add(deck(0,-.43,1.52,.47),0xc1cdda)
    remote.add(deck(0,-.18,1.66,.21),ceramic)
    remote.add(deck(0,.023,.81,.07),0x577188)
    for(const side of [-1,1]){
      glint.add(deck(1.42*side,-.05,.09,.058),trim)
      remote.add(deck(1.09*side,.044,.065,.086),ceramic)
    }
    const pillars=14+index*6
    for(let i=0;i<pillars;i++){
      const a=(i+.48)*TAU/pillars, c=track(a)
      const height=c.y+22
      remote.shaft(c.x,-22,c.z,.47,.32,height-2.18,0xb0c2cd,9)
      const base=track(a,0,-4.81)
      for(const dir of [-1,1]){
        const end=track(a+dir*2.71/radius,0,-.64)
        const elbow=base.clone().lerp(end,.73)
        elbow.y+=1
        remote.add(new T.TubeGeometry(new T.QuadraticBezierCurve3(base,elbow,end),8,.31,6),ceramic)
      }
    }
    const cars=[]
    const painted=new T.MeshPhongMaterial({vertexColors:true,shininess:68,specular:0xffe4bf})
    for(let i=0;i<3;i++){
      const car=batch(scene,painted)
      const len=2.23
      const nose=i!==1 ? Math.sign(1-i):0
      car.box(0,.49,0,3.71,.74,1.34,ceramic)
      car.box(0,.58,0,3.73,.45,1.37,0x264760)
      car.add(new T.SphereGeometry(1,18,10).scale(len,.54,.71),ceramic,0,.54,0)
      for(const side of [-1,1]){
        car.box(0,.59,side*.70,3.56,.37,.04,0x24435e)
        for(let j=0;j<6;j++)car.box(-1.46+j*.57,.63,side*.726,.42,.185,.026,j===3?0x9aafbc:0xffdc99)
        car.box(0,.27,side*.674,3.68,.062,.04,0xb5915a)
      }
      if(nose){
        car.add(new T.SphereGeometry(1,14,8).scale(.92,.44,.682),ceramic,nose*1.77,.52,0)
        car.add(new T.SphereGeometry(1,12,8).scale(.84,.24,.67),0x385771,nose*1.86,.62,0)
      }
      cars.push(car.finish())
    }
    convoys.push(t=>cars.forEach((car,i)=>{
      const a=t*speed+phase+4.54*(1-i)/radius
      car.position.copy(track(a))
      const dir=track(a+.001).sub(car.position).normalize()
      car.rotation.set(0,-a,Math.asin(dir.y),'YXZ')
    }))
  }
  return t=>convoys.forEach(f=>f(t))
}

function cloudbanks(scene,rng){
  const cloudSurface=new T.ShaderMaterial({
    transparent:true,depthWrite:false,
    vertexShader:`
      varying vec3 world,cloudN;
      void main() {
        vec4 w = modelMatrix * instanceMatrix * vec4(position,1.);
        world=w.xyz;
        cloudN=mat3(instanceMatrix)*normal;
        gl_Position=projectionMatrix*viewMatrix*w;
      }`,
    fragmentShader:`
      varying vec3 world,cloudN;
      float hash(vec2 v){
        vec3 p=fract(v.xyx*.1031);
        p+=dot(p,p.yzx+33.3);
        return fract((p.x+p.y)*p.z);
      }
      float noise(vec2 p){
        vec2 v=floor(p),f=fract(p);
        f=f*f*(3.-2.*f);
        return mix(mix(hash(v),hash(v+vec2(1.,0.)),f.x),
                   mix(hash(v+vec2(0.,1.)),hash(v+1.),f.x),f.y);
      }
      void main(){
        vec3 N=normalize(cloudN);
        vec3 V=normalize(cameraPosition-world);
        vec2 p=.32*(world.xz+world.y*vec2(.68,.78));
        float m=noise(p)*.54+noise(p*2.38)*.28+noise(p*5.76)*.13+noise(p*13.1)*.05;
        float sun=dot(N,normalize(vec3(.95,.68,-.28)));
        float bright=smoothstep(-.54,1.26,sun+.91*(m-.41));
        vec3 c=mix(vec3(.355,.49,.647),vec3(1.,.90,.815),bright);
        c=mix(c,vec3(.79,.83,.89),smoothstep(35.,196.,length(world))*.76);
        float a=smoothstep(.03,.82,dot(N,V)+.66*(m-.49));
        gl_FragColor=vec4(c,.76*a);
        #include <colorspace_fragment>
      }`
  })
  const contour=new T.IcosahedronGeometry(1,1)
  const pos=contour.attributes.position
  for(let i=0;i<pos.count;i++){
    const x=pos.getX(i),y=pos.getY(i),z=pos.getZ(i)
    const r=1+.128*sin(x*6.9+y*2.1)*cos(z*5.7-y*2.3)
    pos.setXYZ(i,x*r,y*r,z*r)
  }
  const cloud=scatter(scene,contour,cloudSurface)
  // Back banks first. Distinct heights reveal parallax at the outer balustrade.
  for(let i=0;i<136;i++){
    const a=rng()*TAU
    const d=185-i*1.13
    const s=2.6+rng()*3.6+d*.036
    const x=sin(a)*d,z=cos(a)*d,y=-13+rng()*7.4
    for(let k=0;k<5;k++){
      const r=s*(.43+rng()*.63)
      cloud.place(x+(rng()-.5)*s*2.9,y+(rng()-.5)*s*.89,z+(rng()-.5)*s*2.8,
        r*1.76,r*.79,r*1.43,0xffffff,0,rng()*PI,0)
    }
  }
  const banks=cloud.finish()
  banks.renderOrder=-2
  const bottom=new T.Mesh(new T.CircleGeometry(298,72),new T.MeshBasicMaterial({color:0xc8d5df}))
  bottom.rotation.x=-PI/2
  bottom.position.y=-17
  scene.add(bottom)
  return t=>{banks.position.x=1.5*sin(.052*t);banks.position.z=.9*sin(.072*t)}
}

function shadows(scene) {
  const size=96,data=new Uint8Array(size*size*4)
  for(let j=0;j<size;j++)for(let i=0;i<size;i++){
    const r=Math.hypot((i+.5)/size-.5,(j+.5)/size-.5)*2
    const k=4*(i+j*size)
    data[k]=data[k+1]=data[k+2]=255
    data[k+3]=Math.round(pow(Math.max(1-r*r,0),2.7)*182)
  }
  const tex=new T.DataTexture(data,size,size)
  tex.magFilter=T.LinearFilter;tex.minFilter=T.LinearFilter;tex.needsUpdate=true
  const material=new T.MeshBasicMaterial({color:0x403a32,map:tex,transparent:true,depthWrite:false})
  const spots=scatter(scene,new T.PlaneGeometry(1,1).rotateX(-PI/2),material)
  return {at(x,z,w,d,y=.009,angle=0){spots.place(x,y,z,w,1,d,0xffffff,0,angle)},finish:spots.finish}
}

function perimeter(scene,stone,gold,glint,glass,shadow){
  for(let side=0;side<4;side++){
    const yaw=side*PI/2,s=sin(yaw),c=cos(yaw)
    const half=side%2===0?17.45:18.45, deep=side%2===0?18.48:17.48
    function rail(batch,x,y,z,w,h,d,col){
      batch.box(c*x+s*(z-deep),y,-s*x+c*(z-deep),w,h,d,col,yaw)
    }
    rail(stone,0,.085,0,half*2+.17,.17,.4,0xe4e0d6)
    rail(gold,0,.17,0,half*2+.05,.026,.30,0xcaa06c)
    rail(glass,0,.602,0,half*2,.844,.038,0x97c3cc)
    rail(gold,0,1.023,0,half*2+.2,.048,.065,0xbd9565)
    rail(stone,0,1.072,0,half*2+.18,.052,.12,0xece6d8)
    rail(glint,0,.972,0,half*2+.01,.012,.048,0xfff4d1)
    for(let i=0;i<=16;i++){
      const x=half*(i/8-1)
      rail(stone,x,.57,0,.077,.97,.142,0xe9e9e2)
      rail(gold,x,.56,.075,.026,.95,.014,0xd1ad6c)
      rail(gold,x,.23,0,.114,.12,.171,0xae8354)
      if(i%4===0) {
        rail(stone,x,.61,0,.185,1.22,.235,0xebeae1)
        rail(gold,x,1.16,0,.226,.057,.259,0xd4aa66)
        rail(glint,x,1.24,0,.182,.111,.208,0xfff0c7)
      }
    }
  }
  // Curved fillets in the paving mark the regular circulation of the garden.
  for(const r of [8.46,8.57,14.54,14.62])gold.ring(0,.008,0,r,.012,0xc49850,PI/2,0,192)
  for(let i=0;i<32;i++){
    const a=TAU*i/32
    gold.box(8.31*sin(a),.009,8.31*cos(a),.049,.012,.19,0xd0a763,a)
  }
}

function bench(x,z,yaw,stone,gold,shadow,solids) {
  const s=sin(yaw),c=cos(yaw), faceZ=Math.abs(c)>.5
  const item=(batch,u,y,v,w,h,d,col)=>batch.box(x+c*u+s*v,y,z-s*u+c*v,w,h,d,col,yaw)
  for(const dir of [-1,1]){
    const u=1.1*dir
    item(stone,u,.222,0,.166,.404,.64,0xe8ddcb)
    item(gold,u,.035,0,.18,.06,.665,0x9c7438)
    item(gold,u,.446,0,.21,.055,.64,0xcfa569)
    item(gold,u,.621,-.27,.055,.46,.057,0xab7a43)
    item(gold,u,.55,.15,.042,.24,.044,0xc4975e)
    item(stone,u,.682,0,.083,.059,.46,0x9a5830)
    shadow.at(x+c*u,z-s*u,.72,1.59,.012,yaw)
  }
  for(let i=0;i<7;i++)item(stone,0,.465,i*.093-.271,2.74,.067,.081,i%3===2?0xa56640:0xbb7950)
  for(let i=0;i<4;i++)item(stone,0,.588+i*.093,-.29-i*.022,2.72,.081,.058,i%2?0xb67443:0xc98954)
  item(gold,0,.931,-.365,2.756,.022,.068,0xe2bd72)
  shadow.at(x,z,4.4,1.7,.008,yaw)
  solids.push([x,z,faceZ?2.76:.77,faceZ?.77:2.76])
}

function makeOculus(scene,stone,gold,glint,shadow,solids) {
  const x=-3.70,z=4.55
  const yaw=.39
  solids.push([x,z,2.4,2.4])
  shadow.at(x,z,4.5,4.5)
  for(const [bottom,width,top,height,hue] of [
    [0,1.08,1.16,.09,0xbdaba0],[.09,1.17,1.12,.082,0xf3ebde],
    [.172,.91,.72,.17,0xc8c7bd],[.34,.72,1.18,.22,0xf3ebdf],
    [.56,1.18,1.235,.13,0xece4d9],[.69,1.235,1.216,.036,0xfbf7f2]
  ])stone.shaft(x,bottom,z,width,top,height,hue,72)
  for(const [y,r] of [[.165,1.126],[.33,.761],[.555,1.177],[.68,1.226],[.731,1.115]])
    gold.ring(x,y,z,r,.016,0xd1a058,PI/2,0,84)
  gold.ring(x,1.48,z,.81,.054,0xce9957,0,yaw,96)
  gold.ring(x,1.48,z,.731,.013,0xddb469,0,yaw,96)
  glint.ring(x,1.48,z,.785,.012,0xfff5b7,0,yaw,96)
  for(let i=0;i<21;i++){
    const a=TAU*i/21
    const radius=i%3===0?.036:.019
    glint.add(new T.SphereGeometry(radius,8,6),0xfff0be,
      x+cos(yaw)*cos(a)*.809,1.48+sin(a)*.809,z-sin(yaw)*cos(a)*.809)
  }
  gold.shaft(x,2.168,z,.045,.093,.097,0xc89651,24)
  const surface=new T.Mesh(new T.CircleGeometry(1.105,80),new T.ShaderMaterial({
    uniforms:{clock:{value:0},wet:{value:0}},
    vertexShader:`varying vec2 p;
      void main(){p=position.xy;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader:`
      varying vec2 p;uniform float clock,wet;
      void main(){
        float d=length(p),noise=sin(p.x*31.+clock)*sin(p.y*22.-clock);
        float r=sin(31.*d-clock*8.+.15*noise)*exp(-1.2*d);
        r+=.12*sin(51.*d+clock*7.+noise);
        r+=wet*.22*sin(length(p+vec2(.41,.31))*42.-clock*9.);
        vec3 c=mix(vec3(.041,.237,.23),vec3(.46,.82,.82),.44+.46*r+.13*p.y);
        c+=vec3(1.,.83,.49)*pow(max(0.,.8*r+.18*noise+.34),6.);
        c*=1.-.44*smoothstep(1.,1.1,d);
        gl_FragColor=vec4(c,1.);
        #include <colorspace_fragment>
      }`
  }))
  surface.rotation.x=-PI/2
  surface.position.set(x,.732,z)
  scene.add(surface)
  const rain=new T.InstancedMesh(new T.SphereGeometry(1,8,6),
    new T.MeshPhongMaterial({color:0xa6e7f0,specular:0xffffff,shininess:70}),46)
  rain.frustumCulled=false
  scene.add(rain)
  const m=new T.Matrix4()
  return (t,f)=>{
    surface.material.uniforms.clock.value=t
    surface.material.uniforms.wet.value=f?1:0
    rain.count=f?46:12
    for(let i=0;i<rain.count;i++){
      const phase=(t*1.34+i*.38196)%1
      const radius=i<12?.008:.39+.15*sin(i*13)
      const size=i<12?.026:.014
      m.makeScale(size,size*(1.49+phase*1.17),size)
      m.setPosition(x+radius*cos(i*2.7),.766+(1-phase*phase)*(1.38-radius),z+radius*sin(i*2.7))
      rain.setMatrixAt(i,m)
    }
    rain.instanceMatrix.needsUpdate=true
  }
}

function foliage(wind,bloom) {
  const leaves = new T.MeshLambertMaterial({side:T.DoubleSide})
  leaves.onBeforeCompile=s=>{
    s.uniforms.windTime=wind
    s.uniforms.bloom=bloom
    s.vertexShader='uniform float windTime, bloom;\n'+s.vertexShader
    s.vertexShader=s.vertexShader.replace('#include <color_vertex>',`
      #include <color_vertex>
      vec3 center=instanceMatrix[3].xyz;
      float season=smoothstep(.42,1.42,center.y)*step(distance(center.xz,vec2(6.1,-.9)),4.7);
      float changed=smoothstep(.0,.37,bloom*1.32-.19*(center.y-.68));
      vec3 red=vec3(.84,.046,.012)+.32*vColor.rgb*vec3(.95,.38,.13);
      vColor.rgb=mix(vColor.rgb,red,changed*season);
    `)
    s.vertexShader=s.vertexShader.replace('#include <begin_vertex>',`
      #include <begin_vertex>
      float flutter=sin(windTime*1.6+center.z*.72+center.x*1.28);
      transformed.x+=.26*flutter+.08*sin(windTime*4.6+center.x*3.);
      transformed.y+=.053*cos(windTime*3.1+center.y*3.+center.z*2.);
      transformed.z+=.106*flutter;
    `)
  }
  leaves.customProgramCacheKey=()=> 'azaleas-and-maples'
  return leaves
}

function sprig(){
  const geo=new T.BufferGeometry()
  // Four curled blades with a shared centre, so patches remain legible edge-on.
  const vertices=[]
  for(let j=0;j<4;j++){
    const a=j*1.69, h=.21+.67*(j%3)/2
    const ax=sin(a),az=cos(a)
    vertices.push(0,0,0, ax*.5+az*.256,h*.46,az*.5-ax*.256, ax,h,az,
      0,0,0, ax,h,az,ax*.5-az*.256,h*.46,az*.5+ax*.256)
  }
  geo.setAttribute('position',new T.Float32BufferAttribute(vertices,3))
  geo.computeVertexNormals()
  return geo
}

// A small cutout map is shared by thousands of folded, independently tilted
// branchlets. Its silhouette is made from individual laminae, not a crown mask.
function botanicalMap(flower){
  const w=128, data=new Uint8Array(w*w*4)
  let seed=flower?171:55
  const r=()=>((seed=(1664525*seed+1013904223)>>>0)/4294967296)
  // Colours are linear, with a lighter midrib and a fine vein on each blade.
  function blade(x,y,angle,length,radius,light,petal=false){
    const X=cos(angle),Y=sin(angle),cx=x+length*X*.5,cy=y+length*Y*.5
    const ext=length*.5+radius
    for(let j=Math.max(0,Math.floor(cy-ext));j<=Math.min(w-1,cy+ext);j++) {
      for(let i=Math.max(0,Math.floor(cx-ext));i<=Math.min(w-1,cx+ext);i++){
        const u=((i-x)*X+(j-y)*Y)/length
        if(u<=0||u>=1)continue
        let v=((j-y)*X-(i-x)*Y)/radius
        const t=4*u*(1-u)
        v+=.21*t
        const edge=petal?sqrt(t)*(.59+.8*u):pow(t,.87)*(.9+.055*sin(u*27))
        if(Math.abs(v)>edge)continue
        const pigment=light*(.75+.24*u+.11*v+.06*r())+(Math.abs(v)<.063?.12:0)
        const k=(j*w+i)*4
        data[k]=Math.min(255,pigment*255)
        data[k+1]=Math.min(255,pigment*(petal?238:255))
        data[k+2]=Math.min(255,pigment*(petal?248:212))
        data[k+3]=255
      }
    }
  }
  for(let j=0;j<7;j++){
    const a=2.39*j
    const d=18+r()*13
    const x=64+cos(a)*d,y=64+sin(a)*d
    blade(64,64,a,d+4,2,.55)
    for(let k=-1;k<2;k++) {
      blade(x,y,a+k*1.12+.25*r(),18+r()*14,4.9+r()*3,.62+r()*.63)
    }
    if(flower){
      for(let k=0;k<5;k++)blade(x,y,k*TAU/5+a,14+r()*6,6.4,.85+r()*.54,true)
      blade(x-3,y-2,.5,7,3,.47,true)
    }
  }
  const texture=new T.DataTexture(data,w,w)
  texture.magFilter=T.LinearFilter
  texture.minFilter=T.LinearMipmapLinearFilter
  texture.generateMipmaps=true
  texture.needsUpdate=true
  return texture
}

function fanMesh() {
  const g=new T.PlaneGeometry(2,2,2,2)
  const a=g.attributes.position
  for(let i=0;i<a.count;i++){
    const x=a.getX(i),y=a.getY(i)
    a.setZ(i,.31*x*x+.21*y*y+.185*x*y)
  }
  g.computeVertexNormals()
  return g
}

function cambium(){
  const mat=new T.MeshLambertMaterial({vertexColors:true})
  mat.onBeforeCompile=s=>{
    s.vertexShader='varying vec3 growth;\n'+s.vertexShader.replace('#include <begin_vertex>',`
      #include <begin_vertex>
      growth=position;
    `)
    s.fragmentShader='varying vec3 growth;\n'+s.fragmentShader.replace('#include <color_fragment>',`
      #include <color_fragment>
      vec2 q=growth.xz+.012*sin(growth.zx*18.+growth.y*5.);
      float flutes=sin(q.x*148.+growth.y*9.)*cos(q.y*116.-growth.y*5.);
      float thin=cos(240.*q.x+9.*sin(q.y*30.)+sin(growth.y*21.));
      diffuseColor.rgb*=.93+.141*flutes+.084*thin;
      diffuseColor.rgb+=vec3(.044,.023,.014)*smoothstep(.92,.999,flutes);
    `)
  }
  mat.customProgramCacheKey=()=> 'garden-bark'
  return mat
}

// A centripetal spline through each fork avoids exposed cylinder joints.
// Taper and fluting are baked once, before all the branches are merged.
function bough(trunk,path,r0,r1,hue,segments,sides){
  const g=new T.TubeGeometry(new T.CatmullRomCurve3(path),segments,1,sides,false)
  const a=g.attributes.position,n=g.attributes.normal
  for(let i=0;i<a.count;i++) {
    const u=Math.floor(i/(sides+1))/segments
    const angle=TAU*(i%(sides+1))/sides
    const radius=(r0+(r1-r0)*u)*(.982+.09*sin(4*angle+u*3.8)+.056*cos(7*angle-u*11.))
    a.setXYZ(i,a.getX(i)+n.getX(i)*(radius-1),a.getY(i)+n.getY(i)*(radius-1),a.getZ(i)+n.getZ(i)*(radius-1))
  }
  trunk.add(g,hue)
}

function orchard(scene,stone,gold,shadow,solids,pick,rng){
  const wind={value:0}, bloom={value:0}
  const material=foliage(wind,bloom)
  const leaf=scatter(scene,sprig(),material,true)
  const bush=scatter(scene,new T.IcosahedronGeometry(1,0),material,true)
  const stalk=scatter(scene,new T.ConeGeometry(.014,1,4),new T.MeshLambertMaterial())
  const trunk=batch(scene,cambium(),true,true)
  // A separate random stream keeps all city towers and landmarks fixed.
  let seed=9326
  const detail=()=>((seed=(1664525*seed+1013904223)>>>0)/4294967296)
  const branches=[false,true].map(pink=>{
    const m=foliage(wind,bloom)
    m.map=botanicalMap(pink)
    m.alphaTest=.315
    m.emissive.setHex(pink?0x46202b:0x111903)
    return scatter(scene,fanMesh(),m,true)
  })
  const greens=[0x304e34,0x697e39,0x89a349,0x93a953,0x496d3a,0x9ba748]
  const blush=[0xffb6b6,0xffe3d1,0xffc8c7,0xf58d98,0xfff5ea,0xffaaa6]
  const fern=[0x73984d,0x93b151,0xafd077,0x476a44,0xb7bf5e,0x8eb56c]
  const bark=[0x6c4940,0x694235,0x735239,0x624337]
  const shrub=[0x375c37,0x476138,0x739047,0x5a7736]
  function island(x,z,r,pink,size=1){
    solids.push([x,z,r*1.94,r*1.94])
    shadow.at(x,z,3.95*r,3.95*r)
    stone.shaft(x,.005,z,r*.84,r*.86,.105,0xa09483,48)
    stone.shaft(x,.11,z,r*.86,r,.328,0xeeeadd,48)
    stone.shaft(x,.438,z,r,r*.987,.077,0xf5f0e7,48)
    stone.shaft(x,.52,z,r*.87,r*.86,.066,0x53623a,48)
    gold.ring(x,.11,z,r*.86,.014,0xc69953)
    gold.ring(x,.435,z,r,.013,0xdcb972)
    gold.ring(x,.518,z,r*.874,.014,0xcda35c)
    for(let i=0;i<r*68;i++){
      const a=rng()*TAU, d=r*(.15+sqrt(rng())*.65)
      const px=x+d*sin(a),pz=z+d*cos(a)
      const s=.135+.123*rng()
      bush.place(px,.576,pz,s*.82,s*(.59+.32*rng()),s*.82,pick(shrub),0,rng()*PI)
      branches[0].place(px,.737,pz,s,s,s,greens[i%6],detail()*PI,detail()*TAU,.41)
    }
    for(let i=0;i<r*191;i++){
      const a=rng()*TAU, d=(.15+.65*sqrt(rng()))*r
      const px=x+cos(a)*d,pz=z+sin(a)*d
      const sy=.12+rng()*.26
      leaf.place(px,.678,pz,.13,sy,.109,pick(greens),.22*rng(),a)
      if(rng()<.42){
        const h=.198+rng()*.29
        stalk.place(px,.69+h/2,pz,.69,h,.69,0x58733e)
        const tint=pick(pink?[0xffe398,0xffffff,0xffbccc]:[0xb9a5ed,0xffe0bf,0xebefff])
        leaf.place(px,.68+h,pz,.064,.045,.065,tint,.21,a,.37)
      }
    }
    // Knees of exposed roots and graduated forks give each tree a distinct silhouette.
    const k=rng()*TAU
    const origin=V(x,.548,z)
    const P=(a,y,b)=>origin.clone().addScaledVector(V(a,y,b),size)
    for(let j=0;j<7;j++){
      const a=k+j*.9
      trunk.rod(P(.039,.31,0),P(.48*sin(a),.046,.48*cos(a)),.097*size,.032*size,pick(bark))
    }
    const spine=[P(0,0,0),P(.11,.88,-.089),P(-.056,1.44,-.041),
      P(-.251,1.87,.088),P(-.31,2.27,.19),P(-.19,2.86,.28),P(-.32,3.49,.38)]
    const tones=spine.slice(1).map(()=>pick(bark))
    bough(trunk,[spine[0],P(.033,.18,-.031),P(.111,.54,-.009),...spine.slice(1)],
      .203*size,.046*size,tones[2],25,14)
    for(let j=0;j<6;j++){
      const a=j*TAU/6
      bough(trunk,[P(.35*sin(a),.03,.34*cos(a)),
        P(.06+.14*sin(a),.28,.14*cos(a)),P(.12+.081*sin(a),.71,.063*cos(a)-.04),
        P(.091,.94,-.084)],.072*size,.009*size,tones[j],5,5)
    }
    const palette=pink?blush:fern
    const canopy=branches[Number(pink)]
    function spray(tip,r,angle){
      for(let j=0;j<6;j++){
        const q=rng()*TAU
        const ox=.38*r*cos(q),oz=.38*r*sin(q)
        const s=(.32+rng()*.29)*r
        const py=tip.y+.096*size+rng()*.135
        const h=s*(.62+.27*rng()), tint=pick(palette),tilt=rng()*.35
        const end=V(tip.x+ox*1.45,py+h*.43,tip.z+oz*1.45)
        if(j%2===0) {
          const splice=tip.clone().lerp(end,.51).add(V(.036,-.061,.018))
          bough(trunk,[tip,splice,end],.016*size,.0045*size,tones[j],3,4)
          const fork=splice.clone().add(V(cos(q+.7)*r*.39,r*.11,sin(q+.7)*r*.39))
          trunk.rod(splice,fork,.008,.0025,tones[1],4)
        }
        // Four irregular bent fans enclose each shoot, followed by smaller,
        // more widely spaced sprays on the sunlit and trailing edges.
        for(let l=0;l<4;l++){
          const phi=q+1.627*l
          const radius=(.75+.21*detail())*s
          canopy.place(tip.x+ox+cos(phi)*s*.46,py+h*(detail()-.63),tip.z+oz+sin(phi)*s*.46,
            radius,h*.93,s*.72,tint,tilt+detail()*1.66,phi,.29+detail()*PI)
        }
      }
      const count=pink?68:47
      for(let j=0;j<count;j++){
        const a=rng()*TAU, w=sqrt(rng())
        const px=tip.x+r*w*cos(a),pz=tip.z+r*w*sin(a)
        const y=tip.y+r*(.42-.42*w*w+rng()*.27-.136)
        const s=size*(.075+rng()*.092)
        canopy.place(px,y,pz,s*1.77,s*1.83,s,pick(palette),rng()*1.68,angle+a,rng()*PI)
      }
      for(let j=0;j<11;j++){
        const a=angle+j*2.4,radius=(.62+.44*detail())*r
        const x=tip.x+radius*cos(a),y=tip.y+r*(detail()*.23-.21),z=tip.z+radius*sin(a)
        const s=size*(.079+.091*detail())
        canopy.place(x,y,z,s*1.26,s,s,palette[j%6],detail()*PI,a,.6)
        if(j%4===0){
          const middle=V(x*.53+tip.x*.47,y+.089*size,z*.53+tip.z*.47)
          bough(trunk,[tip,middle,V(x,y,z)],.012*size,.003*size,tones[1],3,4)
        }
      }
    }
    for(let j=0;j<12;j++){
      const u=j/12,a=k+j*2.4
      const fork=spine[2+Math.floor(u*4)]
      const dist=size*(1.9-.85*u+.36*rng())
      const end=fork.clone().add(V(dist*sin(a),(.37+.86*rng())*size,dist*cos(a)))
      const elbow=fork.clone().lerp(end,.53).add(V(-.09,.21+.12*detail(),.113))
      const knee=fork.clone().lerp(elbow,.49).add(V(.108*cos(a),-.083,-.092*sin(a)))
      const wrist=elbow.clone().lerp(end,.62).add(V(-.13*cos(a),-.083,.119*sin(a)))
      bough(trunk,[fork,knee,elbow,wrist,end],.079*size,.015*size,pick(bark),9,7)
      const split=knee.clone().add(V(.64*sin(a+.82),.42+.21*detail(),.53*cos(a+.82)))
      const mid=knee.clone().lerp(split,.45).add(V(-.05,.142,.06))
      bough(trunk,[knee,mid,split],.031*size,.009*size,pick(bark),4,5)
      for(let n=0;n<3;n++){
        const pt=split.clone().add(V(.21*cos(a+n),.08*detail(),.19*sin(a+n)))
        trunk.rod(split,pt,.009,.003,tones[n],4)
        canopy.place(pt.x,pt.y,pt.z,.216,.125,.18,palette[(j+n)%6],detail()*1.23,a+n,.13)
      }
      for(const sign of [-1,1]){
        const tip=end.clone().addScaledVector(V(.54*sign*cos(a),.15+rng()*.52,-.54*sign*sin(a)),size)
        const spur=elbow.clone().lerp(tip,.61).add(V(.059*sign,-.106,.081))
        bough(trunk,[elbow,spur,tip],.036*size,.011*size,pick(bark),5,5)
        spray(tip,(.54+.36*rng())*size,a)
      }
      const twig=elbow.clone().addScaledVector(V(sin(a-.6)*.61,.61,cos(a-.6)*.49),size)
      bough(trunk,[elbow,elbow.clone().lerp(twig,.58).add(V(-.096,.113,.05)),twig],
        .032*size,.008*size,pick(bark),4,5)
      spray(twig,.62*size,a)
    }
    spray(spine[6],size*.98,k)
  }
  island(6.1,-.9,1.72,true,1.18)
  island(-7.24,.36,1.88,false,1.34)
  island(-11.45,-10.43,1.73,true,.97)
  island(12.73,-10.69,1.85,false,1.13)
  island(-11.48,11.2,1.94,true,1.31)
  island(11.84,11.51,1.91,false,1.20)
  island(-.66,15.46,1.31,false,.79)
  trunk.finish();leaf.finish();bush.finish();stalk.finish()
  for(const branch of branches)branch.finish()
  return (t,dt,show)=>{
    wind.value=t
    bloom.value=T.MathUtils.damp(bloom.value,show?1:0,2.5,dt)
  }
}

function viewer(scene,stone,gold,shadow,solids) {
  const x=0,z=-15.6
  solids.push([x,z,1.05,1.04])
  shadow.at(x,z,1.91,1.79)
  stone.shaft(x,0,z,.51,.44,.074,0xbdb8b1,48)
  gold.shaft(x,.074,z,.437,.412,.048,0xbb9050,48)
  stone.shaft(x,.122,z,.32,.137,.293,0xeae2d7,40)
  gold.shaft(x,.415,z,.125,.091,.74,0xbb8a45,26)
  for(let i=0;i<2;i++){
    const dir=i===0?1:-1
    stone.rod(V(0,1.1,z),V(.23*dir,1.25,z),.102,.066,0xfbefe0)
    stone.shaft(dir*.23,1.25,z,.065,.053,.19,0xe8e5db)
    gold.rod(V(.15*dir,1.43,z),V(.31*dir,1.43,z),.066,.066,0xbf884f,20)
  }
  const scope=batch(scene,new T.MeshPhongMaterial({vertexColors:true,shininess:71,specular:0xffdcaa}),true)
  const cylinder=(front,end,a,b,col)=>scope.rod(V(0,0,front),V(0,0,end),a,b,col,36)
  cylinder(.35,.125,.101,.135,0x393d41)
  cylinder(.165,-.39,.17,.194,0xfaf6e8)
  cylinder(-.39,-.52,.192,.205,0xb58347)
  cylinder(-.522,-.536,.17,.167,0x1c5065)
  cylinder(.374,.338,.073,.094,0x203640)
  for(const h of [.152,-.07,-.342,-.495])scope.ring(0,0,h,.177-h*.044,.011,0xd0a461,0)
  const lens=scope.finish()
  lens.position.set(0,1.43,z)
  lens.rotation.x=.139
  return (dt,active)=>{lens.rotation.x=T.MathUtils.damp(lens.rotation.x,active?.451:.139,3.6,dt)}
}

function skyDome(scene,map){
  // A camera-centred sphere lets the gardens and the trains move with parallax
  // while the solar disc stays over the eastern arc of the city.
  if(!map){scene.background=new T.Color(0x9cd0ec);return}
  const dome=new T.Mesh(new T.SphereGeometry(1,56,36),new T.ShaderMaterial({
    side:T.BackSide,depthTest:false,depthWrite:false,
    uniforms:{panorama:{value:map}},
    vertexShader:`
      varying vec3 dir;
      void main(){
        dir=position;
        gl_Position=(projectionMatrix*vec4(mat3(viewMatrix)*position,1.)).xyww;
      }`,
    fragmentShader:`
      uniform sampler2D panorama;
      varying vec3 dir;
      void main(){
        vec3 d=normalize(dir);
        float lifted=.087*smoothstep(.103,.56,d.y);
        vec2 st=vec2(.833+atan(d.x,-d.z)/6.2831853,.451+asin(clamp(d.y,-1.,1.))/3.14159265+lifted);
        vec3 c=textureGrad(panorama,vec2(fract(st.x),st.y),dFdx(st),dFdy(st)).rgb;
        float horizon=exp(-abs(d.y-.065)*3.2);
        c=mix(c,vec3(.69,.788,.85),.091+.088*horizon);
        c=mix(c,vec3(.146,.452,.768),.109*smoothstep(.149,.47,d.y));
        gl_FragColor=vec4(c,1.);
        #include <colorspace_fragment>
      }`
  }))
  dome.frustumCulled=false
  dome.renderOrder=-999
  scene.add(dome)
}

export function buildGarden(scene,assets){
  let seed=2048
  const rng=()=>((seed=(1664525*seed+1013904223)>>>0)/4294967296)
  const pick=a=>a[Math.floor(a.length*rng())]
  const bounds=[-17,17,-18,18],solids=[]
  const points=[
    {id:'rain',x:-3.7,y:1.37,z:4.55},
    {id:'bench',x:4.25,y:.89,z:3.3},
    {id:'tree',x:6.1,y:1.72,z:-.9},
    {id:'rail',x:0,y:1.50,z:-15.6}
  ]
  skyDome(scene,assets.sky)
  scene.fog=new T.FogExp2(0xe5ecf3,.0044)
  const sun=new T.DirectionalLight(0xffe2b4,2.85)
  sun.position.set(27,29,-31)
  sun.castShadow=true
  const s=sun.shadow
  s.mapSize.set(2048,2048)
  Object.assign(s.camera,{left:-25,right:25,top:26,bottom:-26,near:1,far:98})
  s.camera.updateProjectionMatrix()
  s.bias=-.00022
  s.normalBias=.027
  s.radius=2
  const fill=new T.DirectionalLight(0xc2d7fa,.54)
  fill.position.set(-28,15,32)
  scene.add(sun,sun.target,fill,new T.HemisphereLight(0xe5f2ff,0xffd9bc,1.77))
  const palette={vertexColors:true}
  const stone=batch(scene,new T.MeshStandardMaterial({...palette,roughness:.61,metalness:.078}),true,true)
  const gold=batch(scene,new T.MeshPhongMaterial({...palette,shininess:67,specular:0xffc681}),true,true)
  const glass=batch(scene,new T.MeshPhongMaterial({...palette,transparent:true,opacity:.17,
     shininess:90,specular:0xffffff,depthWrite:false,side:T.DoubleSide}))
  const remote=batch(scene,new T.MeshPhongMaterial({...palette,shininess:31,specular:0xffe2b8,side:T.DoubleSide}))
  const glint=batch(scene,new T.MeshBasicMaterial({...palette,side:T.DoubleSide}))
  const shadow=shadows(scene)
  const trees=orchard(scene,stone,gold,shadow,solids,pick,rng)
  const rain=makeOculus(scene,stone,gold,glint,shadow,solids)
  const rail=viewer(scene,stone,gold,shadow,solids)
  for(const [x,z,yaw] of [[4.25,3.3,-PI/2],[-6.6,-4.4,PI/2],[9.87,-9.9,-PI/2],[-7.12,10.77,PI],[7.12,10.77,PI]])
    bench(x,z,yaw,stone,gold,shadow,solids)
  perimeter(scene,stone,gold,glint,glass,shadow)
  cityscape(scene,rng,pick,remote,glint)
  const trains=makeTransit(scene,remote,glint)
  const clouds=cloudbanks(scene,rng)
  shadow.finish();stone.finish();gold.finish();glass.finish();remote.finish();glint.finish()
  function update(t,dt,camera,flags){
    trains(t)
    clouds(t)
    trees(t,dt,!!flags?.has('tree'))
    rain(t,!!flags?.has('rain'))
    rail(dt,!!flags?.has('rail'))
  }
  update(0,0)
  return {bounds,solids,points,update}
}

