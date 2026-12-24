import * as T from '../vendor/three.module.min.js';

// The cut edges carry the pale colour of the torn fibres. Mountain folds
// receive a thin highlight; valley folds are scored on the opposite side.
const vertexShader = /* glsl */ `
  attribute vec3 tint, bary, crease, paper;
  varying vec3 vDye, vBary, vCrease, vPaper, vN, vView;
  void main() {
    vDye = tint;
    vBary = bary;
    vCrease = crease;
    vPaper = paper;
    vN = normalMatrix * normal;
    vec4 viewPos = modelViewMatrix * vec4(position, 1.);
    vView = -viewPos.xyz;
    gl_Position = projectionMatrix * viewPos;
  }
`;

const fragmentShader = /* glsl */ `
  uniform float night, hover, glow;
  varying vec3 vDye, vBary, vCrease, vPaper, vN, vView;

  float rand2(vec2 p) {
    vec3 v = fract(p.xyx * vec3(.1031, .1030, .0973));
    v += dot(v, v.yzx + 33.33);
    return fract((v.x + v.y) * v.z);
  }
  float pulp(vec2 p) {
    vec2 i = floor(p), f = fract(p);
    f = f * f * (3. - 2. * f);
    return mix(mix(rand2(i), rand2(i+vec2(1,0)), f.x),
               mix(rand2(i+vec2(0,1)), rand2(i+vec2(1,1)), f.x), f.y);
  }
  void main() {
    vec3 V = normalize(vView);
    vec3 N = normalize(vN);
    N = dot(N,V) < 0. ? -N : N;
    vec3 sun = normalize(vec3(.73,.66,-.42));
    float incidence = dot(N,sun);
    float bounce = max(0.,incidence);
    float through = max(0.,-incidence);
    float grazing = pow(1.-abs(dot(N,V)),3.);
    float exposed = smoothstep(.005,.26,vPaper.y);

    // The grain lives in rest coordinates so no fibres slide over a hinge.
    vec2 p = vPaper.xy + vec2(.47,-.28) * vPaper.z;
    vec2 q = mat2(.8,.6,-.6,.8)*p;
    float texel = length(fwidth(p));
    float detail = 1.-smoothstep(.003,.019,texel);
    float mottling = pulp(q*46.)-.5;
    float shortFibre = pulp(p*vec2(122.,372.));
    float longFibre = pulp(q*vec2(450.,54.));
    float floss = (shortFibre+longFibre-1.) * detail;
    float fleck = smoothstep(.69,.92,pulp(p*170.)) * detail;
    vec3 dye = vDye * (1.+.14*mottling+.12*floss);
    dye += (.055*floss + fleck*.19) * vec3(1.,.79,.53) * (.18+.82*dye.r);

    // Signed fold strengths by edge, evaluated with pixel-width filtering.
    vec3 px = max(fwidth(vBary),vec3(.00001));
    vec3 dist = vBary / px;
    float edge = dot(1.-smoothstep(vec3(.0),vec3(1.08+min(.88,.001/max(texel,.0001))),dist),vCrease);
    float valley = clamp(-edge,0.,1.);
    float ridge = clamp(edge,0.,1.);
    float key = (.18+.82*exposed)*(.26+bounce*.29+through*.45+grazing*.23);
    vec3 day = dye*(.936+bounce*.16+through*.079+hover*.054);
    day += vec3(.079,.038,.014) * key * (.32+glow*.68);
    day = mix(day,vec3(1.,.77,.51),ridge*(.17+.65*key+.09*hover));
    day *= 1.-valley*.53;

    vec3 city = normalize(vec3(-.82,.61,.48));
    float cyan = pow(max(.0,dot(N,city)),1.7);
    vec3 neon = mix(vec3(.96,.055,.023),vec3(.18,.89,1.),cyan);
    vec3 dusk = dye * vec3(.39,.25,.38) * (.65+.35*exposed);
    dusk += vec3(.07,.42,.53)*cyan*(.22+.78*exposed);
    dusk += vec3(.44,.012,.008)*key*(.4+.6*dye.r);
    dusk += neon*ridge*(.28+.36*exposed+.16*hover);
    dusk *= 1.-valley*.55;
    vec3 result = mix(day,dusk,night);
    result += (hover*.054 + glow*.032) * vec3(1.,.34,.12) * (grazing+ridge+exposed*.25);
    gl_FragColor = sRGBTransferEOTF(vec4(clamp(result,0.,1.),1.));
    #include <colorspace_fragment>
  }
`;

// The off-axis rays in the 1586 × 992 composition point 17.8° to the
// right and 12° down. Back-project each crease intersection at its own
// depth. This keeps the nearer wing from growing past the frame.
const focal = 1760;
const pitch = 4.1*Math.PI / 180;
const az = 17.8*Math.PI / 180;
const cp = Math.cos(pitch), sp = Math.sin(pitch);
function corner(x, y, depth) {
  const sx = (x - 793) / focal, sy = (y - 496) / focal;
  const z = depth === undefined ? (y-753)/(sp+sy*cp) :
    depth * Math.cos(az) + (x-1367) * Math.sin(az);
  const h = (753-y+z*(sp+sy*cp))/(cp-sy*sp);
  const u = x-1367-sx*(z*cp+h*sp);
  return new T.Vector3(u,h,z).divideScalar(268);
}

// Non-indexed paper facets keep sharp normals. Each wing turns rigidly
// around its own diagonal, sharing the hinge line with the breast.
function panel(material, name, origin = new T.Vector3()) {
  const geo = new T.BufferGeometry();
  const part = new T.Mesh(geo, material);
  part.name = name;
  part.position.copy(origin);
  const a = {position: [], paper: [], tint: [], bary: [], crease: []};
  function triangle(A, B, C, colors, weights) {
    [A, B, C].forEach((v,i) => {
      a.position.push(v.x-origin.x,v.y-origin.y,v.z-origin.z);
      a.paper.push(v.x,v.y,v.z);
      const col = colors[i];
      a.tint.push((col>>16)/255,((col>>8)&255)/255,(col&255)/255);
      a.bary.push(Number(i===0),Number(i===1),Number(i===2));
      a.crease.push(...weights); // BC, CA, AB
    });
  }
  function finish() {
    for (const [attr, buffer] of Object.entries(a)) {
      geo.setAttribute(attr, new T.Float32BufferAttribute(buffer,3));
    }
    geo.computeVertexNormals();
    geo.computeBoundingSphere();
    return part;
  }
  return {triangle, finish};
}

export function makeCrane() {
  const object = new T.Group();
  object.name = 'Red paper crane';
  const uniforms = {night:{value:0}, hover:{value:0}, glow:{value:0}};
  const material = new T.ShaderMaterial({
    uniforms, vertexShader, fragmentShader, side:T.DoubleSide, toneMapped:false,
  });
  const L = corner(1289,753), F = corner(1318,761);
  const R = corner(1382,753), B = corner(1346,745);
  const peak = corner(1332,672,-4);
  const left = corner(1317,685,12), right = corner(1360,691,17);
  const body = panel(material,'Folded breast');
  const b = body.triangle;
  b(peak, left, F, [0xe94a2c,0xa0150a,0x330703],[-.58,-.91,.93]);
  b(peak, F, right,[0xff603c,0x7e0c08,0xc42c20],[-.62,.96,.47]);
  b(F, right, R, [0x360605,0x9a180d,0x601309],[.23,.18,.24]);
  b(F, L, left,[0x180302,0x230705,0x680906],[-.3,.21,-.28]);
  b(peak, R, right,[0xf65129,0x650903,0xb42e14],[-.12,.34,-.1]);
  b(peak, B, R,[0xde3820,0x4f0c05,0x7e100a],[.35,.56,.61]);
  b(peak, L, B,[0xdd3a1b,0x530a04,0x861304],[.22,.55,.29]);
  b(peak, left, L,[0xdd371a,0x9e200a,0x550a07],[-.4,.17,.23]);
  b(F, L, R,[0x180404,0x1c0403,0x280604],[.08,.1,.13]);
  b(B, L, R,[0x1b0303,0x2b0504,0x3d0a06],[.12,.14,.17]);

  // Two nested reverse folds, one visible over the other at the tail.
  const tail = corner(1427,579,-68);
  const tailRoot = corner(1344,719,-27), keel = corner(1370,722,-2);
  const inner = corner(1374,716,-33);
  b(tail,tailRoot,keel,[0xff7233,0x6f0b04,0xa4260c],[-.47,-.28,1.15]);
  b(tail,keel,R,[0xf76732,0xb32d16,0x4e0704],[.32,1.05,.54]);
  b(tail,inner,tailRoot,[0xff8646,0x72120a,0x8c1005],[-.3,.63,.7]);
  b(tail,R,inner,[0xe1391b,0x781408,0x90180e],[.41,.49,.63]);
  b(keel,tailRoot,R,[0x611108,0x3d0805,0x300605],[.21,.24,-.45]);
  object.add(body.finish());

  const neckPaper = panel(material,'Reverse-folded neck and beak',L);
  const n = neckPaper.triangle;
  const crown = corner(1279,618,33), nape = corner(1285,623,27);
  const cheek = corner(1273,630,39), hook = corner(1267,616,34);
  const beak = corner(1235,646,53), ridge = corner(1269,623,43);
  const bib = corner(1299,705,41), collar = corner(1284,690,29);
  n(F,bib,left,[0x4b0704,0xb41f11,0xde4524],[.12,.51,-.4]);
  n(L,collar,bib,[0x380704,0x812409,0x5c1207],[-.25,-.35,.86]);
  n(L,bib,F,[0x461006,0x4d1007,0x1e0504],[.27,.17,.67]);
  n(bib,collar,cheek,[0x862009,0x882408,0xb43112],[.98,.81,.34]);
  n(cheek,crown,bib,[0x5a0b04,0xca3811,0x7e1a08],[.45,-.21,-.69]);
  n(bib,crown,left,[0xb62611,0xed4c2b,0xe94734],[.76,-.16,.93]);
  n(crown,nape,left,[0xff9259,0xff865a,0xf86243],[1.18,-.47,.8]);
  n(nape,collar,left,[0xe8673b,0x651108,0xa7230b],[.36,.4,.54]);
  n(collar,L,left,[0x8b1707,0x5c1006,0x730906],[.11,.32,.41]);
  n(beak,hook,ridge,[0xff733b,0xfa7b53,0xe34924],[.74,-.42,1.15]);
  n(hook,crown,ridge,[0xff693d,0xff5532,0xdb3016],[.31,.58,1.24]);
  n(beak,ridge,cheek,[0xfe8051,0xca2a13,0x8d170a],[.31,.9,.79]);
  n(cheek,ridge,crown,[0x4e0906,0x7e1408,0x941506],[.35,.32,-.79]);
  n(crown,hook,cheek,[0xcf2813,0xe55124,0x791605],[.4,-.15,.37]);
  const neck = neckPaper.finish();
  object.add(neck);

  const rearBase = corner(1292,748,2), rearRoot = corner(1348,683,-28);
  const rearTip = corner(1233,676,-142), rearRib = corner(1280,706,-79);
  const rearPaper = panel(material,'Far wing',rearBase);
  const w = rearPaper.triangle;
  w(rearBase,rearTip,rearRib,[0x991810,0xfc824f,0xe3452e],[.6,-.33,.87]);
  w(rearRib,rearTip,rearRoot,[0xe95336,0xff965e,0xf47452],[1.23,-.31,-.3]);
  w(rearBase,rearRib,rearRoot,[0x651208,0xec5133,0xbc2512],[.38,.64,.28]);
  const rear = rearPaper.finish();
  object.add(rear);

  const frontBase = F.clone().lerp(right,.206);
  const frontTip = corner(1501,711,100), spine = corner(1369,718,52);
  const junction = frontBase.clone().lerp(right,.65);
  const lower = frontBase.clone().lerp(frontTip,.21);
  const wingPaper = panel(material,'Near wing',frontBase);
  const f = wingPaper.triangle;
  f(frontBase,junction,spine,[0xbd1e13,0xc03022,0x9e1f23],[-.44,.36,.61]);
  f(junction,right,spine,[0xc33124,0xd53020,0xb92421],[.39,.26,.5]);
  f(right,frontTip,spine,[0xce301c,0xf35b3c,0x9e2329],[-.91,-.31,1.01]);
  f(spine,frontTip,lower,[0xb02e33,0xf46b4f,0xc33834],[.79,-.35,.7]);
  f(frontBase,spine,lower,[0xe0381c,0xb42a25,0xc82820],[.28,.93,-.59]);
  const front = wingPaper.finish();
  object.add(front);
  const frontHinge = right.clone().sub(frontBase).normalize();
  const rearHinge = rearRoot.clone().sub(rearBase).normalize();
  const neckHinge = F.clone().sub(L).normalize();

  function update(t, dt, fold=0, night=0, hover=0) {
    const breath = Math.sin(t*1.92) * .61 + Math.sin(t*2.81) * .39;
    const lift = fold*(1.+.035*breath) + hover*.08;
    front.quaternion.setFromAxisAngle(frontHinge,-.36*lift-.004*breath);
    rear.quaternion.setFromAxisAngle(rearHinge,.405*lift+.005*Math.sin(t*2.16));
    neck.quaternion.setFromAxisAngle(neckHinge,-.073*lift-.002*breath);
    uniforms.night.value = night;
    uniforms.hover.value = hover;
    uniforms.glow.value = fold*(.78+.22*breath);
  }
  return {object,update};
}
