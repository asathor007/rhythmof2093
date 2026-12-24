import * as T from '../vendor/three.module.min.js';

const TAU = 2 * Math.PI;

// A relief die unrolled around the casting. Wrapped strokes also shade across the seam.
function waveDie() {
  const w = 1024, h = 256;
  const relief = new Float32Array(w * h);
  function dot(x, y, r, depth) {
    for (let j = Math.floor(y-r); j <= y+r; j++) {
      for (let i = Math.floor(x-r); i <= x+r; i++) {
        const falloff = Math.max(0, 1 - ((i-x)**2 + (j-y)**2)/(r*r));
        const ix = j*w + (i & (w-1));
        relief[ix] = Math.max(relief[ix], falloff * depth);
      }
    }
  }
  function trace(steps, stroke, width, depth=1) {
    for (let i=0; i<=steps; i++) {
      const [x,y] = stroke(i/steps);
      dot(x,y,width,depth);
    }
  }
  // Two interleaved tides, then the low mountain skyline and drifting clouds.
  for (let row=0; row<2; row++) {
    for (let k=0; k<8; k++) {
      const x = k*128 + 64*row;
      for (let r=0; r<5; r++) {
        trace(155, u => {
          const a = Math.PI*u;
          const y = 16 + 30*row + (52-9*r)*Math.sin(a);
          const dx = (66-11*r)*Math.cos(a);
          return [x + dx, row ? Math.max(y,16+52*Math.sqrt(Math.max(0,1-((64-Math.abs(dx))/66)**2))) : y];
        },2.9-r*.16,.96);
      }
    }
  }
  for(let k=0; k<4;k++) {
    const base = 256*k;
    for (let j=0;j<3;j++) {
      trace(315,u=>{
        const q = u*TAU;
        return [base+u*256,102+15*Math.cos(q+.9)+10*Math.sin(q*2+.9)+5*Math.cos(4*q)-j*6];
      },2.38,.85);
    }
    for(const [dx,dy,scale] of [[54,145,.93],[193,158,.62]]) {
      for (let j=0;j<2;j++) {
        trace(143,u=>{
          const a= u*TAU*1.25, r = 21*(1-u)*scale;
          return [base+dx + (j ? -1:1)*(11+r*Math.cos(a)),dy+scale*(j?-2:2)+r*Math.sin(a)];
        },2.3,.90);
      }
      trace(126,u=>[base+dx+scale*(u-.5)*112,dy-scale*(20+4*Math.cos(9*u))],2.3,.82);
    }
  }
  for(const y of [11,18,184,190]) trace(w,u=>[u*w,y],1.8,.64);
  const pixels = new Uint8Array(w*h*4);
  for(let y=0;y<h;y++) for(let x=0;x<w;x++) {
    const i=y*w+x;
    const dx=relief[y*w+((x+2)&(w-1))]-relief[y*w+((x-2)&(w-1))];
    const dy=(relief[i+2*w]||0)-(relief[i-2*w]||0);
    pixels[4*i] = 128-123*dx;
    pixels[4*i+1] = 128-123*dy;
    pixels[4*i+2] = 255*relief[i];
    pixels[4*i+3] = 255;
  }
  const texture = new T.DataTexture(pixels,w,h);
  texture.wrapS = T.RepeatWrapping;
  texture.magFilter = T.LinearFilter;
  texture.minFilter = T.LinearMipmapLinearFilter;
  texture.generateMipmaps = true;
  texture.needsUpdate = true;
  return texture;
}

// Bake each rigid assembly in its own pivot's coordinates for one draw call per part.
function foundry(material) {
  const positions=[], normals=[], uv=[], finish=[], indices=[];
  function add(g, strength=1, decorated=false) {
    const a=g.attributes, offset=positions.length/3;
    for (let i=0;i<a.position.count;i++) {
      positions.push(a.position.getX(i),a.position.getY(i),a.position.getZ(i));
      normals.push(a.normal.getX(i),a.normal.getY(i),a.normal.getZ(i));
      uv.push(a.uv.getX(i),decorated ? (a.position.getY(i)+.87)/.78 : a.uv.getY(i));
      finish.push(decorated ? 1:0, strength);
    }
    for(const i of g.index.array) indices.push(offset+i);
    g.dispose();
  }
  function link(y,rx,ry,rod,angle,gloss=1) {
    add(new T.TorusGeometry(ry,rod,10,44).scale(rx/ry,1,1).rotateY(angle).translate(0,y,0),gloss);
  }
  function turn(profile,strength=1,decorated=false) {
    add(new T.LatheGeometry(profile.map(([x,y])=>new T.Vector2(x,y)),96),strength,decorated);
  }
  function bead(y,r,t,gloss=1) {
    add(new T.TorusGeometry(r,t,10,96).rotateX(Math.PI*.5).translate(0,y,0),gloss);
  }
  function mesh() {
    const g=new T.BufferGeometry();
    for(const [key,data,n] of [['position',positions,3],['normal',normals,3],['uv',uv,2],['finish',finish,2]])
      g.setAttribute(key,new T.Float32BufferAttribute(data,n));
    g.setIndex(indices);
    return new T.Mesh(g,material);
  }
  return {add, link, bead, turn, mesh};
}

const noise = /* glsl */ `
  float grain(vec2 p) {
    vec3 q=fract(vec3(p.xyx)*vec3(.1031,.1030,.0973));
    q+=dot(q,q.yzx+33.33);
    return fract((q.x+q.y)*q.z);
  }
  float value(vec2 p) {
    vec2 i=floor(p), f=fract(p);
    f=f*f*(3.-2.*f);
    return mix(mix(grain(i),grain(i+vec2(1.,0.)),f.x),
               mix(grain(i+vec2(0.,1.)),grain(i+1.),f.x),f.y);
  }
`;

function castBronze(uniforms) {
  return new T.ShaderMaterial({
    uniforms:{ ...uniforms, die:{value:waveDie()} },
    vertexShader: /* glsl */ `
      attribute vec2 finish;
      varying vec2 vUV,vFinish;
      varying vec3 vN,vEye,vAxis;
      void main() {
        vec4 p=modelViewMatrix*vec4(position,1.);
        vEye=-p.xyz;
        vN=normalMatrix*normal;
        vAxis=normalMatrix*vec3(0.,1.,0.);
        vUV=uv;
        vFinish=finish;
        gl_Position=projectionMatrix*p;
      }`,
    fragmentShader: /* glsl */ `
      uniform sampler2D die;
      uniform float night,hover;
      varying vec2 vUV,vFinish;
      varying vec3 vN,vEye,vAxis;
      ${noise}
      void main() {
        vec3 eye=normalize(vEye);
        vec3 n=normalize(vN);
        vec3 axis=normalize(vAxis);
        vec3 e=cross(axis,n);
        e *= inversesqrt(.0001+dot(e,e));
        vec3 b=cross(n,e);
        vec2 p=vUV*vec2(2.86,.78);
        vec3 stamp=texture2D(die,vUV,-.66).rgb;
        float etched=vFinish.x, ridge=stamp.b*etched;
        float pits=value(p*93.);
        float speckle=value(p*178.);
        float patina=value(p*11.+pits*.22)*.67+value(p*34.)*.33;
        float wear=smoothstep(.63,.87,patina+speckle*.13);
        vec2 bump=(stamp.rg-.502)*1.23*etched+vec2(pits-.5,speckle-.5)*.14;
        n=normalize(n+e*bump.x+b*bump.y);
        // Room and sky reflections in a local camera basis. Edge highlights remain
        // on the sunward side as the clapper and the casing move independently.
        vec3 X=normalize(cross(vec3(0.,1.,0.),eye)),Y=cross(eye,X);
        vec3 N=vec3(dot(n,X),dot(n,Y),dot(n,eye));
        vec3 R=2.*N.z*N-vec3(0.,0.,1.);
        float sky=smoothstep(-.58,.61,R.y);
        float fres=pow(clamp(1.-N.z,0.,1.),3.);
        float streak=smoothstep(.47,.75,R.x)*(1.-smoothstep(.76,.99,R.y));
        float lit=clamp(dot(N,normalize(vec3(.83,.40,-.44))),0.,1.);
        float spec=pow(clamp(dot(N,normalize(vec3(.855,.42,.335))),0.,1.),67.);
        float base=vFinish.y;
        float oxidized=clamp(.18+wear*.57-ridge*.49,0.,1.);
        vec3 metal=mix(vec3(.092,.052,.028),vec3(.025,.046,.043),oxidized);
        metal*=.60+pits*.31+speckle*.33;
        metal+=ridge*vec3(.102,.048,.015);
        float shine=(.52+.46*pits+ridge*.6)*(1.-.58*oxidized);
        vec3 warm=vec3(1.,.55,.253);
        vec3 day=metal*(.26+.45*sky+1.8*lit)+vec3(.012,.025,.05)*sky;
        day+=shine*(vec3(.16,.10,.06)*streak+.046*fres);
        day+=shine*warm*(.22*lit*lit+2.55*spec+fres*lit*1.9);
        day+=vec3(1.,.86,.64)*smoothstep(.67,1.,lit)*fres*1.32;
        vec3 moon=vec3(.14,.47,.84);
        vec3 dark=metal*vec3(.22,.27,.32)+moon*(.028*sky+.032*fres);
        dark+=shine*(moon*(streak*.065+.235*lit+spec+fres*lit*.85)
                    +vec3(.72,.146,.046)*pow(max(-N.x,0.),3.)*(.42+fres*.7));
        vec3 rgb=mix(day,dark,night)*base;
        rgb+=hover*(ridge*.08+fres*.18+lit*.055)*mix(warm,vec3(.9,.45,.16),night)*base;
        gl_FragColor=vec4(rgb,1.);
        #include <colorspace_fragment>
      }`
  });
}

function makeSlip(uniforms) {
  const nx=10, ny=36;
  const geometry=new T.PlaneGeometry(1,1,nx,ny);
  const position=geometry.attributes.position;
  position.setUsage(T.DynamicDrawUsage);
  const paper=new T.Mesh(geometry,new T.ShaderMaterial({
    uniforms,side:T.DoubleSide,
    vertexShader: /* glsl */ `
      varying vec2 vUV;
      varying vec3 vN;
      void main(){
        vUV=vec2(uv.x,1.-uv.y);
        vN=normalMatrix*normal;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
      }`,
    fragmentShader: /* glsl */ `
      varying vec2 vUV;
      varying vec3 vN;
      uniform float night,hover;
      ${noise}
      void main(){
        vec2 uv=vUV, p=uv*vec2(.36,1.58);
        float aperture=distance(p,vec2(.18,.075));
        float rim=min(min(p.x,.36-p.x),min(p.y,1.58-p.y));
        float fibers=value(p*vec2(208.,48.));
        float grit=value(p*154.);
        if(aperture<.019 || rim<.001+grit*.003) discard;
        vec3 n=normalize(vN)*(gl_FrontFacing?1.:-1.);
        float sun=dot(n,normalize(vec3(-.68,-.28,.71)));
        float patches=.58*value(p*vec2(9.,6.)+grit*.14)+.24*value(p*31.)+.18*grit;
        float worn=smoothstep(.52,.79,patches+.12*uv.y)*smoothstep(.05,.78,uv.y);
        worn+=.26*smoothstep(.86,.99,fibers)+.15*step(.87,grit);
        float edge=1.-smoothstep(.003,.018,rim);
        float hole=1.-smoothstep(.022,.037,aperture);
        float wrinkle=1.-smoothstep(.0001,.005,abs(p.x-.03-p.y*.19));
        vec3 tint=mix(vec3(.285,.048,.030),vec3(.69,.298,.174),clamp(worn,0.,1.));
        tint*=.80+.25*patches+.12*grit+.085*wrinkle;
        vec3 day=tint*(.57+.50*abs(sun)+.27*uv.y)+vec3(.029,.018,.022);
        day+=edge*vec3(.14,.069,.038);
        vec3 dark=tint*(.18+.53*max(-n.x,0.))+.032*vec3(.23,.62,1.);
        dark+=edge*vec3(.092,.031,.019);
        vec3 rgb=mix(day,dark,night)*(.99-.56*hole)+hover*vec3(.11,.033,.012);
        gl_FragColor=vec4(rgb,1.);
        #include <colorspace_fragment>
      }`
  }));
  // Pin the eyelet. Integrate a unit-length tangent down the strip, with the
  // phase lag increasing toward the torn end. The sheet never stretches in Y.
  function flow(t, impulse, hover) {
    let x=0,y=.075,z=0;
    const wind=.89+.32*Math.sin(t*1.59)+.18*Math.sin(t*2.17+.2)+hover*.27;
    for(let j=0;j<=ny;j++){
      const v=j/ny, s=Math.max(0,(v-.05)/.95);
      const bend=-.32*s*wind + .084*s*Math.sin(3.28*t-s*3.) + impulse*s*.86;
      const lift=s*(.098*Math.sin(t*2.34-s*4.)+.135*Math.sin(t*1.22)-.095);
      if(j){
        x+=1.58/ny*Math.sin(bend)*Math.cos(lift);
        y-=1.58/ny*Math.cos(bend)*Math.cos(lift);
        z+=1.58/ny*Math.sin(lift);
      }
      const roll=.05+.26*Math.sin(t*1.78-s*2.4)*s+.56*s*impulse;
      for(let i=0;i<=nx;i++){
        const u=i/nx, dx=(u-.5)*(.344+.038*s);
        const dy=.008*(Math.sin(i*9.4)+.4*Math.sin(19*u))*s**10;
        const dz=.027*(u-.5)**2+.011*Math.sin(5*v+u)*s;
        const w=dx*Math.cos(roll);
        position.setXYZ(j*(nx+1)+i,
          x+w*Math.cos(bend),y+w*Math.sin(bend)+dy,z-dx*Math.sin(roll)+dz);
      }
    }
    position.needsUpdate=true;
    geometry.computeVertexNormals();
    geometry.computeBoundingSphere();
  }
  return { paper, flow };
}

function pendulum(rate,damping) {
  let x=0,v=0;
  return {
    kick(speed){v=T.MathUtils.clamp(v+speed,-1.45*Math.abs(speed),1.45*Math.abs(speed));},
    tick(dt){
      const s=Math.sin(dt*rate), c=Math.cos(dt*rate), decay=Math.exp(-dt*damping);
      const a=(v+damping*x)/rate;
      const y=decay*(x*c+a*s);
      v=decay*rate*(a*c-x*s)-damping*y;
      return x=y;
    }
  };
}

export function makeBell(){
  const object=new T.Group();
  const uniforms={night:{value:0},hover:{value:0}};
  const bronze=castBronze(uniforms);
  const cord=foundry(bronze);
  cord.link(-.127,.049,.118,.015,.65,.62);
  cord.link(-.318,.060,.102,.015,-.8,.72);
  cord.link(-.500,.035,.104,.012,1.0,.76);
  const hanging=cord.mesh();
  object.add(hanging);

  const shell=foundry(bronze);
  shell.link(0,.071,.072,.021,-.15);
  shell.turn([[0,-.119],[.083,-.119],[.081,-.088],[.063,-.075],[0,-.064]]);
  shell.bead(-.108,.09,.009,1.36);
  // The cavity faces inward and deepens to a nearly unlit bronze, while
  // the lip curls back into a raised, polished edge.
  shell.turn([[0,-.185],[.12,-.20],[.24,-.232],[.32,-.283],[.38,-.39],
              [.412,-.53],[.432,-.72],[.455,-.83],[.467,-.86]],.28);
  shell.turn([[.467,-.86],[.475,-.872],[.493,-.873],[.50,-.865],[.498,-.85],
              [.489,-.824],[.474,-.76],[.462,-.665],[.448,-.53],[.43,-.42],
              [.415,-.36],[.385,-.296],[.346,-.242],[.303,-.203],[.256,-.170],
              [.205,-.144],[.154,-.126],[.098,-.113],[0,-.105]],1,true);
  shell.bead(-.859,.492,.009,1.65);
  shell.bead(-.817,.486,.005,1.04);
  const housing=shell.mesh();
  housing.position.y=-.626;
  hanging.add(housing);

  const tongue=foundry(bronze);
  tongue.add(new T.CylinderGeometry(.010,.014,.69,12).translate(0,-.344,0),.48);
  tongue.add(new T.SphereGeometry(.086,28,16).scale(1,1.03,1).translate(0,-.728,0),.88);
  tongue.bead(-.73,.084,.006);
  const clapper=tongue.mesh();
  clapper.position.y=-.784;
  hanging.add(clapper);
  const links=foundry(bronze);
  links.link(-.120,.063,.082,.014,-.13);
  links.link(-.291,.047,.105,.010,.54);
  links.link(-.474,.044,.109,.010,1.11);
  const tail=links.mesh();
  tail.position.y=-.785;
  clapper.add(tail);

  const {paper,flow}=makeSlip(uniforms);
  paper.position.y=-.58;
  tail.add(paper);
  const rope=pendulum(3.42,1.05);
  const bell=pendulum(9.8,1.27);
  const weight=pendulum(12.64,1.72);
  const sail=pendulum(5.64,1.03);
  const twist=pendulum(4.12,.94);
  function strike(){
    rope.kick(.12);
    bell.kick(1.76);
    weight.kick(-4.05);
    sail.kick(1.38);
    twist.kick(-1.71);
  }
  function update(t,dt,night=0,hover=0){
    uniforms.night.value=night;
    uniforms.hover.value=hover;
    const s=rope.tick(dt), b=bell.tick(dt), c=weight.tick(dt);
    const p=sail.tick(dt), r=twist.tick(dt);
    const breeze=Math.sin(t*1.43)+.38*Math.sin(t*2.73);
    hanging.rotation.set(.008*Math.sin(t*1.22)-s*.4,0,s+.008*breeze,'ZXY');
    housing.rotation.set(-.076+.36*b+.007*breeze,-.37+r*.125+.026*Math.sin(t*.77),
                         b-.03-.014*breeze,'ZXY');
    clapper.rotation.set(-.018-.30*c,-.17*r,.035+.027*breeze+c,'ZXY');
    tail.rotation.set(.035+c*.21,.24*r,-.011+.055*Math.sin(1.44*t-.51)+p-.70*c,'ZXY');
    paper.rotation.set(.066-.34*p,-.27+r+.092*breeze,-.039+.027*Math.sin(1.87*t-.82)-.53*p,'ZXY');
    flow(t,p,hover);
  }
  update(0,0);
  return {object,update,strike};
}

