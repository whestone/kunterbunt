// The place: a forest clearing at dusk with a round wooden table under paper lanterns.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { HEX, COLS, canvas, shape } from './cards3d.js';

export const GROUND = -1.72, TABLE_R = 3.15;
const V = (x, y, z) => new THREE.Vector3(x, y, z);
const rng = s => () => (s = (s * 16807) % 2147483647) / 2147483647;
const hash = (x, y) => { const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return s - Math.floor(s); };
function noise(x, y) {
  const i = Math.floor(x), j = Math.floor(y), f = x - i, g = y - j, u = f * f * (3 - 2 * f), v = g * g * (3 - 2 * g);
  return (hash(i, j) * (1 - u) + hash(i + 1, j) * u) * (1 - v) + (hash(i, j + 1) * (1 - u) + hash(i + 1, j + 1) * u) * v;
}
const groundY = (x, z) => {
  const r = Math.hypot(x, z), k = THREE.MathUtils.smoothstep(r, 7, 26);
  return GROUND + k * (noise(x * .13, z * .13) * 3.2 + noise(x * .4, z * .4) * .5) + (noise(x * .9, z * .9) - .5) * .12;
};
const tex = (cv, rx = 1, ry = 1) => {
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(rx, ry); t.anisotropy = 8;
  return t;
};
const lin = h => new THREE.Color(h);

function sky() {
  const m = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false,
    uniforms: { t: { value: 0 }, zen: { value: lin('#1a0d33') }, mid: { value: lin('#5c2a72') }, hor: { value: lin('#e0607a') }, glow: { value: lin('#ff9a4a') }, night: { value: 1 }, aur: { value: 0 }, moon: { value: V(.34, .3, -.89).normalize() } },
    vertexShader: 'varying vec3 d;void main(){d=normalize(position);gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);gl_Position.z=gl_Position.w*.9999;}',
    fragmentShader: `varying vec3 d;uniform float t,night,aur;uniform vec3 zen,mid,hor,glow,moon;
      float h3(vec3 p){return fract(sin(dot(p,vec3(12.9898,78.233,37.719)))*43758.5453);}
      void main(){vec3 v=normalize(d);float h=v.y;
        vec3 c=mix(hor,mid,smoothstep(-.02,.24,h));c=mix(c,zen,smoothstep(.16,.62,h));
        float s=pow(max(dot(v,normalize(vec3(-.45,.02,-1.))),0.),7.);c+=glow*s*.55*smoothstep(.42,.0,h);
        vec3 q=v*95.,i=floor(q);float r=h3(i);vec3 o=fract(q)-.5;
        float st=smoothstep(.16,.0,length(o))*step(.975,r)*smoothstep(.08,.4,h)*(.55+.45*sin(t*(1.+r*3.)+r*90.));
        c+=vec3(1.,.93,.85)*st*2.2*night;
        // northern lights: slow curtains low in the sky
        if(aur>.01){float ax=atan(v.x,-v.z);float w=sin(ax*3.+t*.09)*.07+sin(ax*7.3-t*.13)*.03;float y0=.2+w,yy=(h-y0)*4.2;
          float ray=.62+.38*sin(ax*46.+sin(ax*9.+t*.3)*3.+t*.5);float cu=smoothstep(0.,.09,yy)*exp(-max(yy,0.)*1.7)*ray*(.7+.3*sin(ax*2.1-t*.11));
          c+=mix(vec3(.12,1.,.5),vec3(.5,.25,1.),smoothstep(.15,1.1,yy))*max(cu,0.)*aur*1.15;}
        float md=dot(v,moon),disc=smoothstep(.99785,.9981,md);
        vec3 mq=(v-moon)*34.;float cr=smoothstep(.35,.0,length(mq.xy-vec2(-.7,.5)))*.16+smoothstep(.5,.1,length(mq.xy-vec2(.5,-.4)))*.13+smoothstep(.28,.0,length(mq.xy-vec2(.6,.9)))*.12+smoothstep(.3,.0,length(mq.xy-vec2(-.5,-1.)))*.12;
        c+=vec3(1.,.86,.66)*(pow(max(md,0.),200.)*.32+pow(max(md,0.),22.)*.13)*night;
        c=mix(c,vec3(1.02,.93,.76)-cr,disc*min(1.,.25+night));
        gl_FragColor=vec4(c,1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  const s = new THREE.Mesh(new THREE.SphereGeometry(90, 40, 24), m);
  s.renderOrder = -10; s.frustumCulled = false;
  return s;
}

function ground() {
  // rings of vertices, denser near the table
  const rg = new THREE.RingGeometry(.01, 1, 110, 46), q = rg.attributes.position, col = [];
  const a = lin('#33472a'), b = lin('#1d2f27'), c = lin('#4a3a2c'), k = new THREE.Color();
  for (let i = 0; i < q.count; i++) {
    const x0 = q.getX(i), y0 = q.getY(i), r0 = Math.hypot(x0, y0), r = Math.pow(r0, 2.1) * 72, s = r0 ? r / r0 : 0, x = x0 * s, z = -y0 * s;
    q.setXYZ(i, x, groundY(x, z), z);
    k.copy(a).lerp(b, noise(x * .5 + 9, z * .5)).lerp(c, Math.max(0, .75 - r * .16) * noise(x * 1.7, z * 1.7 + 4) + (r < 2.2 ? .5 : 0));
    col.push(k.r, k.g, k.b);
  }
  rg.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  rg.computeVertexNormals();
  const gm = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, envMapIntensity: .25 });
  gm.onBeforeCompile = s => {
    s.uniforms.uSnow = season.snow; s.uniforms.uTint = season.grass;
    s.vertexShader = 'uniform float uSnow;uniform vec3 uTint;\n' + s.vertexShader.replace('#include <color_vertex>', '#include <color_vertex>\nvColor.rgb=mix(vColor.rgb*uTint,vec3(.42,.5,.68),uSnow*.92);');
  };
  const m = new THREE.Mesh(rg, gm);
  m.receiveShadow = true;
  return m;
}

// Tints that every plant shares, so the season can change while the game runs
const season = { snow: { value: 0 }, tree: { value: new THREE.Color(1, 1, 1) }, grass: { value: new THREE.Color(1, 1, 1) } };

// One wind for everything: slow gusts travel through the clearing in the same direction.
// Grass bends as a blade; on trees the trunk hardly moves and only the branch tips stir.
function sway(mat, tree, time) {
  mat.onBeforeCompile = s => {
    s.uniforms.uT = time; s.uniforms.uSnow = season.snow; s.uniforms.uTint = tree ? season.tree : season.grass;
    s.vertexShader = 'uniform float uT,uSnow;uniform vec3 uTint;\n' + s.vertexShader.replace('#include <color_vertex>',
      `#include <color_vertex>
       ${tree ? `float leafy=smoothstep(1.2,1.6,position.y);vColor.rgb*=mix(vec3(1.),uTint,leafy);
       vColor.rgb=mix(vColor.rgb,vec3(.74,.84,1.),uSnow*leafy*smoothstep(.12,.62,normal.y)*(.45+.55*smoothstep(.0,1.,length(position.xz))));`
        : 'vColor.rgb=mix(vColor.rgb*uTint,vec3(.52,.61,.8),uSnow*(.45+.5*smoothstep(.05,.3,position.y)));'}`).replace('#include <begin_vertex>',
      `#include <begin_vertex>
       #ifdef USE_INSTANCING
       vec3 ip=vec3(instanceMatrix[3]);
       vec3 wl=(transpose(mat3(instanceMatrix))*vec3(.86,0.,.5))/dot(vec3(instanceMatrix[0]),vec3(instanceMatrix[0]));
       float wp=dot(ip.xz,vec2(.86,.5)),hy=max(position.y,0.);
       float gust=(.5+.5*sin(uT*.42-wp*.22))*(.6+.4*sin(uT*.17-wp*.09+ip.z*.05));
${tree ? `       float tip=length(position.xz);
       transformed+=wl*hy*hy*.0011*(gust+.12*sin(uT*.8+ip.x*1.7+ip.z));
       transformed.y+=tip*(.003+.008*gust)*sin(uT*.9+position.x*1.9+position.z*2.3+hy*1.4+ip.x*2.1);
` : `       transformed+=wl*pow(hy,1.6)*(.42*gust+.07*sin(uT*2.1+ip.x*2.3+ip.z*1.7));
`}       #endif`);
  };
  return mat;
}

function grass(n, time) {
  const pos = [], col = [], nor = [], r = rng(11), lo = lin('#1d3322'), hi = lin('#7fa04a');
  for (let b = 0; b < 6; b++) {
    const a = r() * 6.28, ox = (r() - .5) * .3, oz = (r() - .5) * .3, h = .2 + r() * .28, w = .018 + r() * .016, l = .06 + r() * .14, cx = Math.cos(a), cz = Math.sin(a);
    const P = (u, y, d) => [ox + cx * u + cz * d, y, oz + cz * u - cx * d];
    const v = [P(-w, 0, 0), P(w, 0, 0), P(-w * .7, h * .55, l * .4), P(w * .7, h * .55, l * .4), P(0, h, l)];
    for (const t of [[0, 1, 2], [1, 3, 2], [2, 3, 4]]) for (const i of t) {
      pos.push(...v[i]); nor.push(0, 1, 0);
      const c = lo.clone().lerp(hi, v[i][1] / .48); col.push(c.r, c.g, c.b);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  const m = new THREE.InstancedMesh(g, sway(new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }), false, time), n);
  const o = new THREE.Object3D(), rr = rng(5), c = new THREE.Color();
  for (let i = 0; i < n; i++) {
    const a = rr() * 6.283, d = 2.1 + Math.pow(rr(), 1.5) * 15, x = Math.cos(a) * d, z = Math.sin(a) * d;
    o.position.set(x, groundY(x, z) - .02, z); o.rotation.y = rr() * 6.28; o.scale.setScalar(.75 + rr() * .95); o.updateMatrix();
    m.setMatrixAt(i, o.matrix); m.setColorAt(i, c.setHSL(.24 + rr() * .1, .3 + rr() * .3, .5 + rr() * .3));
  }
  m.receiveShadow = true; m.frustumCulled = false;
  return m;
}

function pine(seed) {
  const r = rng(seed), parts = [], c1 = lin('#16342f'), c2 = lin('#3f7053'), bark = lin('#4b3226');
  const paint = (g, f) => { const p = g.attributes.position, c = []; for (let i = 0; i < p.count; i++) { const k = f(p.getX(i), p.getY(i), p.getZ(i)); c.push(k.r, k.g, k.b); } g.setAttribute('color', new THREE.Float32BufferAttribute(c, 3)); g.deleteAttribute('uv'); return g; };
  parts.push(paint(new THREE.CylinderGeometry(.1, .24, 2.4, 8).translate(0, 1.1, 0), () => bark));
  const n = 6;
  for (let i = 0; i < n; i++) {
    const k = i / (n - 1), rad = 1.35 * (1 - k * .78), h = 1.5 - k * .5, y = 1.3 + i * .72;
    const g = new THREE.ConeGeometry(rad, h, 16, 3, true), p = g.attributes.position;
    for (let v = 0; v < p.count; v++) {
      const yy = p.getY(v), e = (.5 - yy / h), a = Math.atan2(p.getZ(v), p.getX(v)), j = 1 + (Math.sin(a * 8 + i * 2 + seed) * .16 + (hash(v, i + seed) - .5) * .12) * e;
      p.setXYZ(v, p.getX(v) * j, yy - e * e * .28 + (hash(v * 3, i) - .5) * .06, p.getZ(v) * j);
    }
    g.computeVertexNormals(); g.translate((r() - .5) * .08, y + h / 2, (r() - .5) * .08);
    parts.push(paint(g, (x, yy, z) => c1.clone().lerp(c2, Math.min(1, Math.hypot(x, z) / rad * .8 + k * .25))));
  }
  return mergeGeometries(parts.map(g => g.index ? g.toNonIndexed() : g));
}

function forest(n, time) {
  const out = new THREE.Group(), r = rng(77), o = new THREE.Object3D(), c = new THREE.Color();
  const list = [];
  for (let i = 0; list.length < n && i < 4000; i++) {
    const a = r() * 6.283, d = 8.2 + Math.pow(r(), .8) * 27, x = Math.sin(a) * d, z = -Math.cos(a) * d;
    if (z > 1.5 && Math.abs(x) < 7 + z * .35) continue;             // keep the camera's side open
    if (Math.hypot(x, z + 7) < 2 && d < 9) continue;
    if (list.some(q => Math.hypot(q[0] - x, q[1] - z) < 1.7)) continue;
    list.push([x, z, d]);
  }
  [3, 8, 21].forEach((s, gi) => {
    const mine = list.filter((_, i) => i % 3 === gi);
    const m = new THREE.InstancedMesh(pine(s), sway(new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }), true, time), mine.length);
    mine.forEach(([x, z, d], i) => {
      o.position.set(x, groundY(x, z) - .15, z); o.rotation.set((r() - .5) * .06, r() * 6.28, (r() - .5) * .06);
      const s2 = .95 + r() * .75 + d * .012; o.scale.set(s2 * (.9 + r() * .25), s2 * (1 + r() * .35), s2 * (.9 + r() * .25)); o.updateMatrix();
      m.setMatrixAt(i, o.matrix); m.setColorAt(i, c.setHSL(.36 + r() * .12, .25, .62 + r() * .3));
    });
    m.frustumCulled = false; out.add(m);
  });
  return out;
}

// Lanterns in the four card shapes hang on two cords; the current colour burns brightest
function lanterns(hi) {
  const g = new THREE.Group(), pts = [];
  const cord = new THREE.MeshStandardMaterial({ color: '#2b1a1a', roughness: 1 });
  const curve = (a, b, sag, n) => {
    const c = new THREE.QuadraticBezierCurve3(a, a.clone().lerp(b, .5).add(V(0, -sag * 2, 0)), b);
    g.add(new THREE.Mesh(new THREE.TubeGeometry(c, 40, .014, 5), cord));
    for (let i = 0; i < n; i++) pts.push(c.getPoint((i + .5) / n));
  };
  curve(V(-7.2, 4.3, -4.2), V(7.4, 4.5, -4.8), .95, 11);
  curve(V(-9.6, 4.6, -8.2), V(9.4, 4.7, -7.6), .8, 12);
  curve(V(-7.2, 4.9, -4.2), V(-7.4, 4.7, 5), .6, 6);
  curve(V(7.4, 5.1, -4.8), V(7.4, 4.7, 5), .6, 6);
  const geo = {
    r: new THREE.SphereGeometry(.27, 22, 16),
    y: new THREE.CylinderGeometry(.05, .34, .5, 3, 1).toNonIndexed(),
    t: new THREE.OctahedronGeometry(.34, 0),
    v: new THREE.CylinderGeometry(.26, .26, .46, 6, 1).toNonIndexed(),
  };
  geo.y.computeVertexNormals(); geo.v.computeVertexNormals();
  const power = {}, time = { value: 0 }, o = new THREE.Object3D(), strings = [];
  COLS.forEach((k, ki) => {
    const mine = pts.filter((_, i) => i % 4 === ki), u = power[k] = { value: 1 };
    const m = new THREE.ShaderMaterial({
      uniforms: { col: { value: lin(HEX[k]) }, p: u, t: time },
      vertexShader: `varying vec3 n,w;varying float y;uniform float t;
        void main(){y=position.y;vec4 l=vec4(position,1.);float ph=instanceMatrix[3].x*1.3+instanceMatrix[3].z;float a=sin(t*.9+ph)*.09;
        l.y-=.42;l.xy=mat2(cos(a),-sin(a),sin(a),cos(a))*l.xy;
        vec4 q=modelViewMatrix*instanceMatrix*l;n=normalize(normalMatrix*mat3(instanceMatrix)*normal);w=q.xyz;gl_Position=projectionMatrix*q;}`,
      fragmentShader: `varying vec3 n,w;varying float y;uniform vec3 col;uniform float p,t;
        void main(){float f=clamp(dot(normalize(n),normalize(-w)),0.,1.);float rib=.86+.14*smoothstep(.0,.35,abs(fract(y*11.)-.5)*2.);
        vec3 c=mix(col*.5,mix(col,vec3(1.,.8,.45),.2)*1.5,pow(f,1.5)*(1.-abs(y)*.9))*rib*p;
        gl_FragColor=vec4(c,1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        }`,
    });
    const im = new THREE.InstancedMesh(geo[k], m, mine.length);
    mine.forEach((p, i) => { o.position.copy(p); o.rotation.set(0, i * 1.3, 0); o.scale.setScalar(p.z < -6.5 ? 1.15 : 1); o.updateMatrix(); im.setMatrixAt(i, o.matrix); strings.push(p.clone()); });
    im.frustumCulled = false; g.add(im);
  });
  // two tall trunks carry the cords
  const bark = new THREE.MeshStandardMaterial({ color: '#4a3127', roughness: 1 });
  for (const [x, z, h] of [[-7.5, -4.3, 10], [7.7, -4.9, 10], [-7.6, 5.1, 9], [7.6, 5.1, 9]]) {
    const t = new THREE.CylinderGeometry(.28, .5, h, 14, 8), p = t.attributes.position;
    for (let i = 0; i < p.count; i++) { const a = Math.atan2(p.getZ(i), p.getX(i)), k = 1 + Math.sin(a * 6 + p.getY(i) * .8) * .07 + Math.max(0, -p.getY(i) - h * .42) * .9; p.setX(i, p.getX(i) * k); p.setZ(i, p.getZ(i) * k); }
    t.computeVertexNormals();
    const m = new THREE.Mesh(t, bark); m.position.set(x, groundY(x, z) + h / 2 - .1, z); g.add(m);
  }
  return { g, power, time };
}

function fireflies(n, time) {
  const g = new THREE.BufferGeometry(), p = [], s = [], r = rng(31);
  for (let i = 0; i < n; i++) { const a = r() * 6.283, d = 3.8 + r() * 9; p.push(Math.cos(a) * d, GROUND + .3 + r() * 3.4, Math.sin(a) * d - 2); s.push(r() * 100, .6 + r()); }
  g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('s', new THREE.Float32BufferAttribute(s, 2));
  const m = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { t: time, px: { value: 1 }, pw: { value: 1 } },
    vertexShader: `attribute vec2 s;uniform float t,px;varying float a;void main(){vec3 q=position;float k=t*.32*s.y+s.x;
      q+=vec3(sin(k*1.7)+sin(k*.6)*1.3,sin(k*2.3)*.45,cos(k*1.3)+cos(k*.5)*1.2);a=pow(.5+.5*sin(t*1.9*s.y+s.x*7.),3.);
      vec4 v=modelViewMatrix*vec4(q,1.);gl_Position=projectionMatrix*v;gl_PointSize=px*(.13*s.y+.06)/-v.z;}`,
    fragmentShader: `uniform float pw;varying float a;void main(){float d=length(gl_PointCoord*2.-1.);float k=pow(max(1.-d,0.),2.6);
      gl_FragColor=vec4(vec3(1.,.86,.36)*k*a*3.4*pw,1.);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
      }`,
  });
  const q = new THREE.Points(g, m); q.frustumCulled = false; return q;
}

// Snowflakes or leaves drifting down with the wind; the shader wraps them around the clearing
function falling(n, time) {
  const g = new THREE.BufferGeometry(), p = [], s = [], r = rng(63);
  for (let i = 0; i < n; i++) { p.push((r() - .5) * 22, r() * 10, -9 + r() * 13); s.push(r() * 100, .6 + r() * .8, r()); }
  g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('s', new THREE.Float32BufferAttribute(s, 3));
  const m = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, uniforms: { t: time, px: { value: 1 }, amt: { value: 0 }, leaf: { value: 0 } },
    vertexShader: `attribute vec3 s;uniform float t,px,amt,leaf;varying float a,rot;varying vec3 col;void main(){vec3 q=position;float sp=mix(.5,.42,leaf)*s.y;
      q.y=mod(position.y-t*sp,10.)-1.6;q.x=mod(position.x+11.+t*.22+sin(t*.7*s.y+s.x)*mix(.35,.8,leaf),22.)-11.;q.z+=cos(t*.5*s.y+s.x)*.4;
      vec4 v=modelViewMatrix*vec4(q,1.);gl_Position=projectionMatrix*v;gl_PointSize=px*mix(.05,.15,leaf)*s.y/-v.z;
      a=amt*smoothstep(1.6,3.4,-v.z)*smoothstep(-1.6,-1.,q.y)*step(s.z,mix(1.,.4,leaf));rot=s.x+t*(1.2+s.z);
      col=mix(vec3(.93,.96,1.),mix(vec3(.95,.42,.08),vec3(1.,.72,.12),s.z*2.5),leaf);}`,
    fragmentShader: `uniform float leaf;varying float a,rot;varying vec3 col;void main(){vec2 q=gl_PointCoord*2.-1.;float c=cos(rot),z=sin(rot);q=mat2(c,-z,z,c)*q;
      float snow=smoothstep(1.,.25,length(q));float w=.12+.5*abs(sin(rot*1.7));float lf=smoothstep(1.,.8,length(vec2(q.x/(w*(1.-q.y*q.y*.55)),q.y)));
      float k=mix(snow*.9,lf,leaf)*a;if(k<.01)discard;gl_FragColor=vec4(col*mix(.95,.55+.35*abs(cos(rot*1.7)),leaf),k);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
      }`,
  });
  const q = new THREE.Points(g, m); q.frustumCulled = false; q.visible = false; return q;
}

// The clearing at different times. Colours: sky from top to horizon, glow of the sun, fog, sky light, ground light, side light, back light
const MOODS = {
  abend: { c: ['#1a0d33', '#5c2a72', '#e0607a', '#ff9a4a', '#43204c', '#9a86d8', '#3a2c34', '#ff8f60', '#a9bcff', '#c06a9a', '#7a58b0'], v: [.026, .95, 2.4, 2.3, 1, 0, 1, 0, 0], tree: [1, 1, 1], grass: [1, 1, 1] },
  morgen: { c: ['#3b6fb5', '#8fb7dc', '#ffcf9e', '#ffb050', '#c39a86', '#c6d6f5', '#6d6a3c', '#ffc070', '#dfe9ff', '#ffe0bd', '#e3d4e6'], v: [.021, 1.45, 5.2, 1.6, 0, 0, .15, 0, 0], tree: [1.75, 1.55, .85], grass: [1.75, 1.45, .8] },
  herbst: { c: ['#2b1a3f', '#8c4150', '#f58a45', '#ffc04a', '#6a3530', '#d09a8a', '#4a3022', '#ffa04a', '#ffd2a8', '#d98a5a', '#a4557a'], v: [.026, 1.1, 3.4, 2, .5, 0, .5, 0, 1], tree: [9.5, .95, .22], grass: [2.5, 1.1, .6] },
  nacht: { c: ['#030716', '#0c1f45', '#235a7d', '#2f8a96', '#0e2340', '#6b93e0', '#14222c', '#4f8dff', '#c4e2ff', '#2f6ea5', '#3a4f9a'], v: [.026, .9, 1.7, 3.2, 1.7, 1, 1.7, 0, 0], tree: [.8, 1, 1.35], grass: [.75, 1, 1.25] },
  winter: { c: ['#101c40', '#46629c', '#d9a7bf', '#ffc0a0', '#6f7ea6', '#b5cbff', '#5a6480', '#ffb08a', '#dbe9ff', '#b9c7e6', '#8d9fd0'], v: [.026, 1.05, 2.2, 2.4, .9, 0, 0, 1, 0], tree: [.9, 1, 1.1], grass: [.9, 1, 1.1] },
};

function mist() {
  const [c, g] = canvas(256, 256), gr = g.createRadialGradient(128, 128, 0, 128, 128, 128);
  gr.addColorStop(0, 'rgba(255,255,255,.6)'); gr.addColorStop(.5, 'rgba(255,255,255,.22)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = gr; g.fillRect(0, 0, 256, 256);
  const t = new THREE.CanvasTexture(c), out = new THREE.Group(), r = rng(9);
  for (let i = 0; i < 11; i++) {
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, color: i % 2 ? '#c06a9a' : '#7a58b0', transparent: true, opacity: .3, depthWrite: false, fog: false }));
    const a = -1.5 + i / 10 * 3, d = 8 + r() * 5;
    s.position.set(Math.sin(a) * d, GROUND + .7 + r() * .7, -Math.cos(a) * d); s.scale.set(8 + r() * 5, 2.6 + r() * 1.4, 1); s.userData = { x: s.position.x, s: r() * 6 };
    out.add(s);
  }
  return out;
}

function woodTex(dark, light, w, h, seed) {
  const [c, g] = canvas(w, h), r = rng(seed), im = g.createImageData(w, h), a = new THREE.Color(dark), b = new THREE.Color(light);
  const A = [a.r, a.g, a.b].map((_, i) => parseInt(a.getHexString().slice(i * 2, i * 2 + 2), 16)), B = [0, 1, 2].map(i => parseInt(b.getHexString().slice(i * 2, i * 2 + 2), 16));
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const u = x / w, wob = Math.sin(u * 6.283) * 2.2 + Math.sin(u * 12.566 + 2) * 1.1, v = y / h * 15 + wob * .5 + (noise(Math.cos(u * 6.283) * 2 + 5, y / h * 9) - .5) * 2.6;
    const ring = .5 + .5 * Math.sin(v * 3.1), fine = noise(Math.cos(u * 6.283) * 9 + 20, y * .9) * .35 + noise(x * .5, y * 2.2) * .12;
    const k = Math.min(1, Math.pow(ring, 1.6) * .6 + fine), i = (y * w + x) * 4;
    for (let q = 0; q < 3; q++) im.data[i + q] = A[q] + (B[q] - A[q]) * k;
    im.data[i + 3] = 255;
  }
  g.putImageData(im, 0, 0);
  return c;
}

function feltTex(S) {
  const [c, g] = canvas(S, S), h = S / 2;
  const gr = g.createRadialGradient(h, h, 0, h, h, h);
  gr.addColorStop(0, '#1f6a70'); gr.addColorStop(.62, '#124a55'); gr.addColorStop(1, '#0a2f3b');
  g.fillStyle = gr; g.fillRect(0, 0, S, S);
  g.save(); g.translate(h, h);
  // printed ornament: a ring of the four shapes
  for (let i = 0; i < 48; i++) {
    g.save(); g.rotate(i / 48 * Math.PI * 2); shape(g, COLS[i % 4], 0, -h * .665, S * .0125);
    g.fillStyle = 'rgba(255,226,160,.26)'; g.fill(); g.restore();
  }
  g.strokeStyle = 'rgba(255,226,160,.2)'; g.lineWidth = S * .0022;
  for (const r of [.63, .7]) { g.beginPath(); g.arc(0, 0, h * r, 0, 7); g.stroke(); }
  g.restore();
  const im = g.getImageData(0, 0, S, S), d = im.data;
  for (let i = 0; i < d.length; i += 4) { const n = (Math.random() - .5) * 20; d[i] += n; d[i + 1] += n; d[i + 2] += n; }
  g.putImageData(im, 0, 0);
  return c;
}

function table(hi) {
  const g = new THREE.Group();
  const wood = new THREE.MeshPhysicalMaterial({ map: tex(woodTex('#4a2614', '#b9743c', 1024, 256, 3), 3, 1), roughness: .5, clearcoat: hi ? .5 : 0, clearcoatRoughness: .35, envMapIntensity: .7 });
  const prof = [[2.7, -.03], [2.71, .035], [2.75, .062], [2.83, .075], [2.98, .074], [3.09, .05], [3.15, -.02], [3.155, -.12], [3.1, -.22], [2.98, -.27], [2.9, -.3], [2.86, -.42], [2.7, -.46], [0, -.46]].map(p => new THREE.Vector2(...p));
  const rim = new THREE.Mesh(new THREE.LatheGeometry(prof, 128), wood); rim.castShadow = rim.receiveShadow = true; g.add(rim);
  const felt = new THREE.Mesh(new THREE.CircleGeometry(2.72, 96).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ map: tex(feltTex(hi ? 2048 : 1024)), roughness: 1, envMapIntensity: .35 }));
  felt.receiveShadow = true; g.add(felt);
  // brass studs on the rim
  const st = new THREE.InstancedMesh(new THREE.SphereGeometry(.034, 12, 8), new THREE.MeshStandardMaterial({ color: '#e9b85a', metalness: 1, roughness: .25 }), 40), o = new THREE.Object3D();
  for (let i = 0; i < 40; i++) { const a = i / 40 * 6.283; o.position.set(Math.cos(a) * 2.915, .078, Math.sin(a) * 2.915); o.scale.set(1, .6, 1); o.updateMatrix(); st.setMatrixAt(i, o.matrix); }
  g.add(st);
  // the foot: an old stump with roots
  const bark = new THREE.MeshStandardMaterial({ map: tex(woodTex('#24140e', '#6d4630', 512, 256, 8), 3, 2), roughness: 1 });
  const fp = new THREE.LatheGeometry([[.95, -.44], [.8, -.7], [.78, -1.1], [.95, -1.45], [1.5, -1.8]].map(p => new THREE.Vector2(...p)), 64, 0, Math.PI * 2), p = fp.attributes.position;
  for (let i = 0; i < p.count; i++) { const a = Math.atan2(p.getZ(i), p.getX(i)), k = 1 + Math.sin(a * 7) * (.05 + Math.max(0, -p.getY(i) - 1.1) * .45); p.setX(i, p.getX(i) * k); p.setZ(i, p.getZ(i) * k); }
  fp.computeVertexNormals();
  const foot = new THREE.Mesh(fp, bark); foot.material.side = THREE.DoubleSide; foot.receiveShadow = true; g.add(foot);
  return { g, wood, bark };
}

// The glowing ring: shows the colour in play, the direction (moving arrows) and whose turn it is (bright arc)
function ring() {
  const m = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
    uniforms: { col: { value: lin(HEX.r) }, t: { value: 0 }, dir: { value: 1 }, at: { value: 0 }, flash: { value: 0 }, on: { value: 1 } },
    vertexShader: 'varying vec2 p;void main(){p=position.xy;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader: `varying vec2 p;uniform vec3 col;uniform float t,dir,at,flash,on;
      void main(){float r=length(p),a=atan(p.x,p.y),x=(r-2.41)/.17;
        float line=exp(-pow((abs(x)-.92)*9.,2.))*.9;
        float s=a*36./6.28318-t*1.15*sign(dir)+abs(x)*.55*sign(dir);
        float q=abs(fract(s)-.5)*2.;float arrow=smoothstep(.62,.8,q)*smoothstep(1.,.72,abs(x))*abs(dir);
        float da=abs(mod(a-at+3.14159,6.28318)-3.14159);float turn=exp(-da*da*5.5);
        float halo=exp(-x*x*.32)*.16;
        float e=line*(.5+turn*1.8)+arrow*(.42+turn*2.6)+halo*(.5+turn*2.6);
        e=(e*(1.+flash*1.1)+flash*halo*1.2)*on;
        vec3 c=mix(col,vec3(1.),.05+turn*.08+flash*.06);
        gl_FragColor=vec4(c*e*1.7,1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  const g = new THREE.RingGeometry(1.95, 2.72, 160, 1), q = new THREE.Mesh(g, m);
  q.rotation.x = -Math.PI / 2; q.position.y = .012; q.renderOrder = 1;
  return q;
}

function mushrooms() {
  const g = new THREE.Group(), r = rng(44), cap = new THREE.MeshStandardMaterial({ color: '#d8402f', roughness: .45, emissive: '#7a1408', emissiveIntensity: .5 });
  const stem = new THREE.MeshStandardMaterial({ color: '#f4e4cc', roughness: .8, emissive: '#5a3a28', emissiveIntensity: .35 }), dot = new THREE.MeshStandardMaterial({ color: '#fff6e6', roughness: .7, emissive: '#aa8866', emissiveIntensity: .4 });
  const cg = new THREE.LatheGeometry([[0, .2], [.08, .19], [.16, .13], [.2, .03], [.18, 0], [0, .02]].map(p => new THREE.Vector2(...p)), 20), sg = new THREE.CylinderGeometry(.045, .07, .26, 10), dg = new THREE.SphereGeometry(.024, 8, 6);
  for (const [cx, cz] of [[-4.9, 1.7], [5, 1.2], [-3.5, -5.6], [3.3, -5.9], [5.6, -2.3], [-5.8, -2.4], [1.7, 3.9], [-2.2, 3.8]]) for (let i = 0; i < 4; i++) {
    const m = new THREE.Group(), x = cx + (r() - .5) * .9, z = cz + (r() - .5) * .9, s = .6 + r() * 1.1;
    const a = new THREE.Mesh(sg, stem), b = new THREE.Mesh(cg, cap); a.position.y = .12; b.position.y = .22; m.add(a, b);
    for (let k = 0; k < 6; k++) { const d = new THREE.Mesh(dg, dot), q = k / 6 * 6.28 + i, e = .1 + (k % 2) * .05; d.position.set(Math.cos(q) * e, .4 - (k % 2) * .05, Math.sin(q) * e); m.add(d); }
    m.position.set(x, groundY(x, z), z); m.scale.setScalar(s); m.rotation.set((r() - .5) * .3, r() * 6, (r() - .5) * .3); g.add(m);
  }
  return g;
}

function envMap(renderer) {
  const s = new THREE.Scene(), box = (c, i, w, h, x, y, z) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(i), side: THREE.DoubleSide })); m.position.set(x, y, z); m.lookAt(0, 0, 0); s.add(m); };
  s.add(new THREE.Mesh(new THREE.SphereGeometry(20, 24, 16), new THREE.ShaderMaterial({ side: THREE.BackSide, vertexShader: 'varying vec3 d;void main(){d=normalize(position);gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: 'varying vec3 d;void main(){vec3 c=mix(vec3(.32,.1,.22),vec3(.1,.06,.2),smoothstep(-.1,.6,d.y));c=mix(vec3(.03,.045,.04),c,smoothstep(-.25,.02,d.y));gl_FragColor=vec4(c,1.);}' })));
  box('#ffd2a0', 9, 5, 5, 1, 9, 3); box('#ffd2a0', 5, 2, 7, -8, 5, 5); box('#8fa8ff', 4, 7, 2.5, 7, 6, -8); box('#ff7fa8', 3, 9, 1.4, -5, 2.4, -11); box('#ffe9c8', 3, 8, 2, 0, 3, 12);
  const p = new THREE.PMREMGenerator(renderer), t = p.fromScene(s, .035).texture; p.dispose();
  return t;
}

export function buildWorld(renderer, hi) {
  const scene = new THREE.Scene(), time = { value: 0 };
  scene.fog = new THREE.FogExp2('#43204c', .026);
  scene.environment = envMap(renderer); scene.environmentIntensity = .55;
  const sk = sky(), lan = lanterns(hi), ms = mist(), ff = fireflies(hi ? 70 : 34, time), tb = table(hi), rg = ring();
  scene.add(sk, ground(), grass(hi ? 5200 : 1300, time), forest(hi ? 120 : 70, time), lan.g, ms, ff, tb.g, rg, mushrooms());

  const hemi = new THREE.HemisphereLight('#9a86d8', '#3a2c34', .95), fl = falling(hi ? 900 : 380, time); scene.add(hemi, fl);
  const key = new THREE.SpotLight('#ffdcae', 330, 26, .72, .75, 1.9);
  key.position.set(1.6, 8.2, 2.6); key.target.position.set(0, 0, -.4); key.castShadow = true;
  key.shadow.mapSize.setScalar(hi ? 2048 : 1024); key.shadow.camera.near = 2; key.shadow.camera.far = 14; key.shadow.bias = -.0004; key.shadow.normalBias = .018; key.shadow.radius = 5;
  const rimL = new THREE.DirectionalLight('#a9bcff', 2.3); rimL.position.set(5, 7, -10);
  const sun = new THREE.DirectionalLight('#ff8f60', 2.4); sun.position.set(-9, 3, -8);
  const la = new THREE.PointLight(HEX.r, 26, 11, 1.9), lb = new THREE.PointLight(HEX.r, 26, 11, 1.9); la.position.set(-4.3, 2.7, -2.4); lb.position.set(4.3, 2.7, -2.4);
  const flash = new THREE.PointLight('#ffffff', 0, 9, 1.8); flash.position.set(.7, 1.1, .3);
  scene.add(key, key.target, rimL, sun, la, lb, flash);

  // a slanted tray for the two piles, so the cards face the player
  const tray = new THREE.Group(); tray.position.set(0, .3, .2); tray.rotation.x = .27; scene.add(tray);
  const tm = new THREE.MeshPhysicalMaterial({ map: tex(woodTex('#3a1d10', '#8f5429', 512, 256, 21), 1, 1), roughness: .45, clearcoat: hi ? .6 : 0, clearcoatRoughness: .3, envMapIntensity: .7 });
  // a wedge that stands on the felt: its top is slanted, its underside lies flat on the table
  const side = new THREE.Shape([[-.92, -.05], [.92, -.05], [.935, -.066], [-.775, -.54]].map(q => new THREE.Vector2(...q)));
  const base = new THREE.Mesh(new THREE.ExtrudeGeometry(side, { depth: 2.66, bevelSize: .03, bevelThickness: .03, bevelSegments: 3 }).rotateY(-Math.PI / 2).translate(1.33, 0, 0), tm); base.castShadow = base.receiveShadow = true; tray.add(base);
  const lip = new THREE.Mesh(new RoundedBoxGeometry(2.72, .13, .1, 3, .04), tm); lip.position.set(0, .015, .88); lip.castShadow = lip.receiveShadow = true; tray.add(lip);
  const [cv, g] = canvas(512, 358); g.fillStyle = '#0d3a45'; g.fillRect(0, 0, 512, 358);
  g.strokeStyle = 'rgba(255,214,140,.5)'; g.lineWidth = 3;
  for (const x of [124, 388]) { g.beginPath(); g.roundRect(x - 92, 40, 184, 276, 16); g.stroke(); }
  { const im = g.getImageData(0, 0, 512, 358), d = im.data; for (let i = 0; i < d.length; i += 4) { const n = (Math.random() - .5) * 18; d[i] += n; d[i + 1] += n; d[i + 2] += n; } g.putImageData(im, 0, 0); }
  const inlay = new THREE.Mesh(new THREE.PlaneGeometry(2.56, 1.66).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ map: tex(cv), roughness: 1, envMapIntensity: .3 })); inlay.position.set(0, -.016, -.04); inlay.receiveShadow = true; tray.add(inlay);

  // the mood in use, blended towards the wanted one
  const su = sk.material.uniforms, mc = [su.zen.value, su.mid.value, su.hor.value, su.glow.value, scene.fog.color, hemi.color, hemi.groundColor, sun.color, rimL.color];
  const pack = k => ({ c: MOODS[k].c.map(lin), v: MOODS[k].v, tree: new THREE.Color(...MOODS[k].tree), grass: new THREE.Color(...MOODS[k].grass) });
  const have = { v: [...MOODS.abend.v] }; let mood = 'abend', goal = pack('abend'), moving = 0;
  function blend(k) {
    mc.forEach((c, i) => c.lerp(goal.c[i], k));
    ms.children.forEach((s, i) => s.material.color.lerp(goal.c[i % 2 ? 9 : 10], k));
    season.tree.value.lerp(goal.tree, k); season.grass.value.lerp(goal.grass, k);
    have.v = have.v.map((x, i) => x + (goal.v[i] - x) * k);
    const [fog, hi2, sn, rl, night, aur, flies, snow, leaf] = have.v;
    scene.fog.density = fog; hemi.intensity = hi2; sun.intensity = sn; rimL.intensity = rl; su.night.value = night; su.aur.value = aur; ff.material.uniforms.pw.value = flies; ff.visible = flies > .02; season.snow.value = snow;
    const a = Math.max(snow, leaf); fl.visible = a > .02; fl.material.uniforms.amt.value = a; fl.material.uniforms.leaf.value = goal.v[8] > goal.v[7] ? 1 : goal.v[7] > goal.v[8] ? 0 : leaf > snow ? 1 : 0;
  }

  const cur = { col: new THREE.Color(HEX.r), want: new THREE.Color(HEX.r), key: 'r', at: 0, wantAt: 0, dir: 1, wantDir: 1, flash: 0 };
  return {
    scene, tray, key, flash, ring: rg, fireflies: ff, falling: fl, cur, wood: tb.wood, bark: tb.bark, groundY,
    mood(k, now) { if (!MOODS[k]) k = 'abend'; if (k === mood) return; mood = k; goal = pack(k); moving = 4; if (now) { blend(1); moving = 0; } },
    setColour(k) { if (HEX[k] && k !== 'w') { cur.key = k; cur.want.set(HEX[k]); } },
    update(t, dt, calm) {
      time.value = lan.time.value = sk.material.uniforms.t.value = t;
      const k = 1 - Math.exp(-dt * 5);
      cur.col.lerp(cur.want, k);
      if (moving > 0) { moving -= dt; blend(moving <= 0 ? 1 : 1 - Math.exp(-dt * 1.7)); }
      la.color.copy(cur.col); lb.color.copy(cur.col);
      la.intensity = lb.intensity = 26 * (1 + cur.flash * .9) * (1 + (calm ? 0 : Math.sin(t * 7.3) * .03 + Math.sin(t * 11.9) * .03));
      for (const c of COLS) { const u = lan.power[c], w = c === cur.key ? 1.7 + cur.flash * .9 : .7; u.value += (w - u.value) * k; }
      const da = ((cur.wantAt - cur.at + Math.PI) % (2 * Math.PI) + 2 * Math.PI) % (2 * Math.PI) - Math.PI; cur.at += da * (1 - Math.exp(-dt * 6));
      cur.dir += (cur.wantDir - cur.dir) * k; cur.flash = Math.max(0, cur.flash - dt * 1.7);
      const u = rg.material.uniforms; u.col.value.copy(cur.col); u.t.value = calm ? 0 : t; u.dir.value = cur.dir; u.at.value = cur.at; u.flash.value = cur.flash;
      if (!calm) for (const s of ms.children) s.position.x = s.userData.x + Math.sin(t * .07 + s.userData.s) * 1.6;
    },
  };
}
