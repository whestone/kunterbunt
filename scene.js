// The 3D view: camera, cards in motion, players, effects. It only shows the game; the rules live in index.html.
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { HEX, COLS, CARD_T, TABLE_K, CardFactory, canvas, paintBack } from './cards3d.js';
import { makeAnimal, isKind } from './animals.js';
import { buildWorld } from './world.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z), Q = () => new THREE.Quaternion(), E = (x, y, z) => new THREE.Euler(x, y, z);
const clamp = THREE.MathUtils.clamp, lerp = THREE.MathUtils.lerp, PI = Math.PI;
const damp = (a, b, l, dt) => a + (b - a) * (1 - Math.exp(-l * dt));
const io = k => k < .5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2, out = k => 1 - Math.pow(1 - k, 3);
const rnd = (a = 1, b) => b === undefined ? Math.random() * a : a + Math.random() * (b - a);
const HUMANS = ['panda', 'hase', 'katze', 'frosch'], SHAPE_ID = { dot: 0, r: 1, y: 2, t: 3, v: 4 };
const SEAT_R = 3.98, TS = .98, DECK_T = .0046, PILE_T = .0095;      // seat distance, card size on the table

// ---------- glowing particles, some of them in the card shapes
class Sparks {
  constructor(n) {
    this.n = n; this.i = 0; this.live = 0;
    this.p = new Float32Array(n * 3); this.v = new Float32Array(n * 3); this.c = new Float32Array(n * 3);
    this.a = new Float32Array(n * 4);            // size, alpha, shape, spin
    this.l = new Float32Array(n * 4);            // life left, life, gravity, drag
    const g = this.g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(this.p, 3)); g.setAttribute('col', new THREE.BufferAttribute(this.c, 3)); g.setAttribute('a', new THREE.BufferAttribute(this.a, 4));
    this.m = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { px: { value: 800 } },
      vertexShader: 'attribute vec3 col;attribute vec4 a;uniform float px;varying vec3 c;varying vec4 q;void main(){c=col;q=a;vec4 v=modelViewMatrix*vec4(position,1.);gl_Position=projectionMatrix*v;gl_PointSize=a.y>0.?px*a.x/-v.z:0.;}',
      fragmentShader: `varying vec3 c;varying vec4 q;
        void main(){vec2 p=gl_PointCoord*2.-1.;float k;
          if(q.z<.5){float d=length(p);k=pow(max(1.-d,0.),2.4)*1.8;}
          else{float s=sin(q.w),o=cos(q.w);p=mat2(o,-s,s,o)*p*1.25;p.y=-p.y;float d;
            if(q.z<1.5)d=length(p)-.72;
            else if(q.z<2.5)d=max(abs(p.x)*.87+p.y*.5,-p.y)-.45;
            else if(q.z<3.5)d=(abs(p.x)+abs(p.y)-.85)*.7;
            else d=max(abs(p.x)*.87+abs(p.y)*.5,abs(p.y))-.68;
            k=smoothstep(.06,-.02,d)*(.45+.55*smoothstep(-.3,.0,d));}
          gl_FragColor=vec4(c*k*q.y,1.);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    });
    this.o = new THREE.Points(g, this.m); this.o.frustumCulled = false; this.o.renderOrder = 5;
  }
  add(p, v, c, o) {
    const i = this.i = (this.i + 1) % this.n, j = i * 3, k = i * 4, l = o.life || .8;
    this.p[j] = p.x; this.p[j + 1] = p.y; this.p[j + 2] = p.z; this.v[j] = v.x; this.v[j + 1] = v.y; this.v[j + 2] = v.z;
    const h = o.hot ?? 2; this.c[j] = c.r * h; this.c[j + 1] = c.g * h; this.c[j + 2] = c.b * h;
    this.a[k] = o.size || .1; this.a[k + 1] = 1; this.a[k + 2] = SHAPE_ID[o.shape] || 0; this.a[k + 3] = rnd(6);
    this.l[k] = this.l[k + 1] = l; this.l[k + 2] = o.g ?? 3; this.l[k + 3] = o.drag ?? 1.5; this.live = 2;
  }
  burst(p, col, n, o = {}) {
    const c = new THREE.Color(col), v = V(0, 0, 0);
    for (let i = 0; i < n; i++) {
      const a = rnd(6.283), u = o.flat ? rnd(.05, .5) : rnd(-.2, 1), r = Math.sqrt(Math.max(0, 1 - u * u)), s = (o.speed || 3) * rnd(.35, 1);
      v.set(Math.cos(a) * r * s, u * s * (o.up ?? 1), Math.sin(a) * r * s);
      this.add(p, v, c, { ...o, life: (o.life || .8) * rnd(.6, 1.2), size: (o.size || .1) * rnd(.6, 1.4), shape: Math.random() < (o.shapes ?? .4) ? o.shape : 'dot' });
    }
  }
  update(dt) {
    if (!this.live) return;
    let any = 0;
    for (let i = 0; i < this.n; i++) {
      const k = i * 4; if (this.l[k] <= 0) continue;
      const j = i * 3; this.l[k] -= dt; any = 1;
      const f = Math.max(this.l[k] / this.l[k + 1], 0), d = Math.exp(-this.l[k + 3] * dt);
      this.v[j] *= d; this.v[j + 1] = this.v[j + 1] * d - this.l[k + 2] * dt; this.v[j + 2] *= d;
      for (let q = 0; q < 3; q++) this.p[j + q] += this.v[j + q] * dt;
      this.a[k + 1] = f > .8 ? 1 : f / .8; if (f <= 0) this.a[k + 1] = 0; this.a[k + 3] += dt * 4;
    }
    this.live = any ? 2 : this.live - 1;
    for (const n of ['position', 'col', 'a']) this.g.attributes[n].needsUpdate = true;
  }
}

export async function create(opt) {
  const hex = HEX, calm = !!opt.reduced;
  const quality = opt.quality || 'high', hi = quality === 'high', post = quality !== 'low';
  const renderer = new THREE.WebGLRenderer({ antialias: !post, powerPreference: 'high-performance', alpha: false });
  const cv = renderer.domElement; cv.id = 'gl'; cv.setAttribute('aria-hidden', 'true');
  renderer.toneMapping = THREE.NeutralToneMapping; renderer.toneMappingExposure = 1.0;
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  opt.mount.prepend(cv);
  try { await Promise.race([Promise.all([document.fonts.load('700 40px Fredoka', 'KUNTERB0123456789+'), document.fonts.ready]), new Promise(r => setTimeout(r, 2500))]); } catch (e) {}
  opt.progress?.(.35);
  await new Promise(r => setTimeout(r));

  const W3 = buildWorld(renderer, hi), scene = W3.scene, F = new CardFactory(hi, renderer.capabilities.getMaxAnisotropy());
  opt.progress?.(.7);
  await new Promise(r => setTimeout(r));
  const camera = new THREE.PerspectiveCamera(48, 1, .1, 200); scene.add(camera);
  const handG = new THREE.Group(), titleG = new THREE.Group(); camera.add(handG, titleG);
  const handLight = new THREE.PointLight('#fff0da', 5.5, 6, 1.6); handLight.position.set(-.5, .9, -1.4); camera.add(handLight);
  const sparks = new Sparks(hi ? 2600 : 1100); scene.add(sparks.o);

  // ---------- glow sprites, shock waves, lightning, confetti
  const glowTex = (() => {
    const [c, g] = canvas(160, 224); g.filter = 'blur(11px)'; g.fillStyle = '#fff'; g.beginPath(); g.roundRect(28, 28, 104, 168, 16); g.fill();
    return new THREE.CanvasTexture(c);
  })();
  const glowMat = new THREE.MeshBasicMaterial({ map: glowTex, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false, toneMapped: false });
  const glowGeo = new THREE.PlaneGeometry(1.52, 2.05);
  const glow = (col, k) => { const m = new THREE.Mesh(glowGeo, glowMat.clone()); m.material.color.set(col).multiplyScalar(k); m.userData.k = k; m.renderOrder = -1; return m; };
  const waves = [];
  function wave(p, col, size = 2.6, dur = .8, q) {
    if (calm) return;
    const m = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, uniforms: { c: { value: new THREE.Color(col).multiplyScalar(1.5) }, k: { value: 0 } },
      vertexShader: 'varying vec2 u;void main(){u=uv*2.-1.;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
      fragmentShader: 'varying vec2 u;uniform vec3 c;uniform float k;void main(){float r=length(u),w=.05+.12*(1.-k);float e=smoothstep(w,0.,abs(r-(.9-w)))+smoothstep(.9,.2,r)*.07*(1.-k);gl_FragColor=vec4(c*e*pow(1.-k,1.5),1.);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}',
    }));
    m.position.copy(p); q ? m.quaternion.copy(q) : m.rotation.set(-PI / 2, 0, 0); m.renderOrder = 4; scene.add(m);
    waves.push({ m, t: 0, dur, size });
  }
  const bolts = [];
  function bolt(a, b, col, dur = .42) {
    if (calm) return;
    const m = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshBasicMaterial({ color: new THREE.Color(col).lerp(new THREE.Color('#ffffff'), .45).multiplyScalar(5), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false }));
    m.frustumCulled = false; m.renderOrder = 6; scene.add(m); bolts.push({ m, a: a.clone(), b: b.clone(), t: 0, dur, next: 0 });
  }
  function shapeBolt(o) {
    const pts = [], n = 9, len = o.a.distanceTo(o.b);
    for (let i = 0; i <= n; i++) { const k = i / n, s = Math.sin(k * PI); pts.push(o.a.clone().lerp(o.b, k).add(V((rnd() - .5) * len * .16 * s, s * len * .16 + (rnd() - .5) * len * .13 * s, (rnd() - .5) * len * .16 * s))); }
    o.m.geometry.dispose(); o.m.geometry = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts, false, 'catmullrom', .05), 40, rnd(.014, .032), 5);
  }
  const CONF = 70, conf = [];
  { const shapes = { r: new THREE.CircleGeometry(.07, 14), y: new THREE.CircleGeometry(.085, 3), t: new THREE.CircleGeometry(.08, 4), v: new THREE.CircleGeometry(.075, 6) };
    for (const k of COLS) {
      const m = new THREE.InstancedMesh(shapes[k], new THREE.MeshStandardMaterial({ color: hex[k], side: THREE.DoubleSide, roughness: .35, metalness: .15, emissive: hex[k], emissiveIntensity: .35 }), CONF);
      m.visible = false; m.frustumCulled = false; scene.add(m); conf.push({ m, d: [], t: 9 });
    } }
  function confetti() {
    if (calm) return;
    for (const c of conf) { c.t = 0; c.m.visible = true; c.d = Array.from({ length: CONF }, () => ({ p: V(rnd(-4.5, 4.5), rnd(4, 9), rnd(-4, 3.5)), v: rnd(.9, 1.9), w: V(rnd(-5, 5), rnd(-5, 5), rnd(-5, 5)), s: rnd(6), e: E(rnd(6), rnd(6), rnd(6)) })); }
  }
  const dummy = new THREE.Object3D();
  let trauma = 0, bloomKick = 0;
  const shake = k => { if (!calm) trauma = Math.min(1, trauma + k); };
  const flashAt = (p, col, i) => { W3.flash.position.copy(p).add(V(0, .7, 0)); W3.flash.color.set(col); W3.flash.intensity = Math.max(W3.flash.intensity, i); };

  // ---------- picture chain
  const size = V(1, 1, 0);
  let composer = null, bloom = null, final = null, W = 1, H = 1, scaleDown = 1;
  function chain() {
    composer?.dispose(); composer = null;
    if (!post) return;
    const rt = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: hi ? 4 : 2 });
    composer = new EffectComposer(renderer, rt);
    composer.addPass(new RenderPass(scene, camera));
    bloom = new UnrealBloomPass(new THREE.Vector2(4, 4), .34, .5, 1.05); composer.addPass(bloom);
    composer.addPass(new OutputPass());
    final = new ShaderPass({
      uniforms: { tDiffuse: { value: null }, t: { value: 0 }, k: { value: 0 } },
      vertexShader: 'varying vec2 u;void main(){u=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
      fragmentShader: `varying vec2 u;uniform sampler2D tDiffuse;uniform float t,k;
        void main(){vec2 d=u-.5;float r=dot(d,d);vec2 o=d*(r*.006+k*.02);
          vec3 c=vec3(texture2D(tDiffuse,u+o).r,texture2D(tDiffuse,u).g,texture2D(tDiffuse,u-o).b);
          c*=1.-smoothstep(.18,.62,r)*.62;
          c+=(fract(sin(dot(u*vec2(917.,631.)+t,vec2(12.9898,78.233)))*43758.5453)-.5)*.022;
          gl_FragColor=vec4(c,1.);}`,
    });
    composer.addPass(final);
  }
  chain();

  // ---------- camera
  const cam = { fov: 50, pos: V(0, 5, 8), quat: Q(), dist: 8, seat: 1.3, port: 0 };
  const now = { pos: V(0, 2, 11), quat: Q(), fov: 44 };
  let mode = 'title', modeT = 0, modeFrom = null, win = 0, winWant = 0;
  const mouse = { x: 0, y: 0, sx: 0, sy: 0 };
  const tmpO = new THREE.Object3D();
  function fit() {
    W = Math.max(1, opt.mount.clientWidth || innerWidth); H = Math.max(1, opt.mount.clientHeight || innerHeight);
    const pr = Math.min(devicePixelRatio || 1, hi ? 2 : post ? 1.5 : 1.25) * scaleDown;
    renderer.setPixelRatio(pr); renderer.setSize(W, H, false);
    if (composer) { composer.setPixelRatio(pr); composer.setSize(W, H); bloom.setSize(W * pr * .5, H * pr * .5); }
    const px = H * pr; sparks.m.uniforms.px.value = px * 1.1; W3.fireflies.material.uniforms.px.value = px * 1.1; W3.falling.material.uniforms.px.value = px * 1.1;
    const asp = W / H, port = cam.port = clamp((1.15 - asp) / .6, 0, 1);
    cam.fov = 50; camera.aspect = asp;
    const tf = Math.tan(cam.fov * PI / 360), seat = cam.seat = lerp(77, 45, port) * PI / 180, el = lerp(27, 39, port) * PI / 180;
    const half = Math.sin(seat) * SEAT_R + 1.05, need = half / (tf * asp) - Math.cos(seat) * SEAT_R * Math.cos(el);
    const d = cam.dist = Math.max(8.2, need, 3.05 / (tf * asp));
    const tgt = V(0, .1, lerp(-.1, -.35, port)), fy = lerp(.535, .455, port);
    cam.pos.set(0, Math.sin(el) * d, Math.cos(el) * d).add(tgt);
    tmpO.position.copy(cam.pos); tmpO.up.set(0, 1, 0);
    const m = new THREE.Matrix4().lookAt(cam.pos, tgt, tmpO.up); cam.quat.setFromRotationMatrix(m);
    cam.quat.multiply(Q().setFromAxisAngle(V(1, 0, 0), -Math.atan((1 - 2 * fy) * tf)));
    scene.fog.density = .027 * 8.2 / Math.max(8.2, d);
    { const k = lerp(1, 1.16, port); W3.tray.scale.setScalar(k); W3.tray.position.y = .3 * k; }
    for (const s of seats) if (s) placeSeat(s);
    layoutHand(); layoutTitle();
  }
  const titleCam = t => {
    const port = cam.port, r = lerp(9.6, 13.5, port), a = calm ? .1 : Math.sin(t * .11) * .34;
    const p = V(Math.sin(a) * r, lerp(1.5, 2.2, port), Math.cos(a) * r), m = new THREE.Matrix4().lookAt(p, V(0, lerp(1.75, 2.0, port), -1), V(0, 1, 0));
    return { p, q: Q().setFromRotationMatrix(m), f: lerp(46, 54, port) };
  };

  // ---------- tweens
  const tweens = new Set();
  const clock = () => performance.now();
  function tw(o) { o.t0 = clock() + (o.delay || 0); tweens.add(o); return o; }
  function after(ms, f) { return tw({ delay: ms, dur: 1, done: f, fx: true }); }
  let quiet = false;                 // true while catching up after the page was in the background
  // Moves a card along an arc to a (possibly moving) goal, in the space of `parent`
  const qa = Q(), qb = Q(), va = V(0, 0, 0);
  const still = m => { for (const t of tweens) if (t.m === m) tweens.delete(t); };
  const drop = m => { still(m); F.drop(m); };
  function fly(m, parent, goal, o = {}) {
    still(m); m.userData.fly = true;
    tw({
      delay: o.delay, dur: calm ? 1 : o.dur || 600, m,
      start() { m.visible = true; parent.attach(m); this.p = m.position.clone(); this.q = m.quaternion.clone(); this.s = m.scale.x; o.start?.(); },
      step(k) {
        const g = goal(), e = (o.ease || io)(k), h = 4 * k * (1 - k);
        m.position.lerpVectors(this.p, g.p, e); if (o.arc) m.position.addScaledVector(o.arc, h);
        m.quaternion.slerpQuaternions(this.q, g.q, e);
        if (o.spin) m.quaternion.multiply(qa.setFromAxisAngle(o.axis || V(0, 0, 1), o.spin * (1 - e)));
        m.scale.setScalar(this.s * Math.pow(g.s / this.s, e));
        m.morphTargetInfluences[0] = Math.sin(k * PI) * (o.bend ?? .5);
        if (o.trail && !calm && k > .05 && k < .97) { m.getWorldPosition(va); for (let i = 0; i < (hi ? 3 : 1); i++) sparks.add(va.clone().add(V(rnd(-.3, .3), rnd(-.1, .1), rnd(-.3, .3))), V(rnd(-.3, .3), rnd(-.1, .5), rnd(-.3, .3)), new THREE.Color(o.trail), { life: rnd(.3, .7), size: rnd(.05, .12), g: .6, hot: 1.8, shape: o.shape && Math.random() < .3 ? o.shape : 'dot' }); }
      },
      done() { m.userData.fly = false; m.morphTargetInfluences[0] = 0; o.done?.(); },
    });
  }

  // ---------- piles
  const pile = new Map();            // id -> card on (or flying to) the discard pile
  const trayPoint = (x, y, z, o = V(0, 0, 0)) => W3.tray.localToWorld(o.set(x, y, z));
  const flatQ = (yaw, up = true) => { const q = Q(); W3.tray.getWorldQuaternion(q); return q.multiply(Q().setFromEuler(E(-PI / 2, 0, 0))).multiply(Q().setFromAxisAngle(V(0, 0, 1), yaw)).multiply(up ? Q() : Q().setFromAxisAngle(V(0, 1, 0), PI)); };
  const yawOf = id => ((id * 37 % 17) - 8) * PI / 180 * 1.15;
  let pileN = 0, pend = 0;
  const pileGoal = (id, i) => { const s = TS * W3.tray.scale.x, y = .008 + Math.min(i, 14) * PILE_T + Math.min(Math.max(0, i - 14), 80) * DECK_T; return { p: trayPoint(.69 + ((id * 13 % 7) - 3) * .009, y, -.04 + ((id * 7 % 5) - 2) * .009), q: flatQ(yawOf(id)), s }; };
  const pileBase = new THREE.Mesh(F.geo, [F.back, F.back, F.side]); pileBase.morphTargetInfluences = [0]; pileBase.castShadow = pileBase.receiveShadow = true; pileBase.visible = false; W3.tray.add(pileBase);
  const deck = new THREE.Group(); W3.tray.add(deck); deck.position.set(-.69, 0, -.04);
  const deckParts = Array.from({ length: 6 }, (_, i) => { const m = new THREE.Mesh(F.geo, [F.back, F.back, F.side]); m.morphTargetInfluences = [0]; m.rotation.set(-PI / 2, PI, (i * 29 % 7 - 3) * .008); m.castShadow = m.receiveShadow = true; deck.add(m); return m; });
  const deckGlow = glow('#ffc93c', 2.2); deckGlow.rotation.x = -PI / 2; deckGlow.scale.setScalar(1.08); deckGlow.position.y = .006; deck.add(deckGlow); deckGlow.renderOrder = 2;
  let deckN = 79, deckShown = 79, deckOk = false;
  function deckHeight(n) {
    const th = Math.max(n, 0) * DECK_T, k = deckParts.length;
    deckParts.forEach((m, i) => { m.visible = n > 0 && (i < Math.max(1, Math.ceil(n / 14))); const vis = Math.min(k, Math.max(1, Math.ceil(n / 14))), h = th / vis; m.scale.set(TS, TS, Math.max(1, h / CARD_T)); m.position.y = h * (i + .5) + .003; });
    return th;
  }
  const deckTop = () => { const m = deck.getWorldScale(va).x; return { p: deck.localToWorld(V(0, deckShown * DECK_T + .02, 0)), q: flatQ(0, false), s: TS * m }; };

  // ---------- seats
  let seats = [], seatKey = '', ME = 0, st = null;
  const SPOT = { T: 0, L: -1, R: 1 };
  function placeSeat(s) {
    const a = SPOT[s.spot] * cam.seat; s.a = a;
    s.an.root.position.set(Math.sin(a) * SEAT_R, 0, -Math.cos(a) * SEAT_R); s.an.root.rotation.y = -a * .8;
    s.an.root.updateMatrixWorld(true);
  }
  function setSeats(S, me) {
    const key = [S.n, me, ...S.av.map((a, p) => p === me ? '' : a)].join();
    if (key === seatKey) return;
    seatKey = key; ME = me;
    for (const s of seats) if (s) { s.an.dispose(); }
    const POS = [[], ['T'], ['L', 'R'], ['L', 'T', 'R']][S.n - 1];
    seats = S.av.map((a, p) => {
      if (p === me) return null;
      const s = { p, spot: POS[(p - me + S.n) % S.n - 1], an: makeAnimal(isKind(a) ? a : HUMANS[p % 4]), cards: [], count: 0, wait: 0, hold: 0 };
      scene.add(s.an.root); placeSeat(s); return s;
    });
  }
  function fanOut(s) {
    const n = Math.min(s.count, 15), c = s.cards;
    while (c.length < n) { const m = F.make(null); m.receiveShadow = false; m.scale.setScalar(.62); s.an.fan.add(m); m.rotation.set(0, 0, 0); m.position.set(0, -.2, 0); c.push(m); }
    while (c.length > n) F.drop(c.pop());
    const st = Math.min(.19, 1.5 / Math.max(n, 1));
    c.forEach((m, i) => { const a = (i - (n - 1) / 2) * st; m.userData.to = { a, x: -Math.sin(a) * .78, y: Math.cos(a) * .78 - .74, z: i * .012 }; });
  }
  const handWorld = () => { const s = slotBox(); return camera.localToWorld(V(0, s.y + s.h * .35, -HD)); };
  const seatPoint = p => p === ME || !seats[p] ? handWorld() : seats[p].an.fanPos(V(0, 0, 0));

  // ---------- my hand, laid out in screen pixels and held in front of the camera
  const HD = 3.3, hand = new Map();
  let order = [], ok = new Set(), my = false, hover = null, focused = null, press = null, slots = new Map(), box = { cw: 100, ch: 150, top: 0, y: 0, h: 1, x0: [], cx: [] };
  const unit = () => 2 * HD * Math.tan(cam.fov * PI / 360) / H;
  const slotBox = () => box;
  function layoutHand() {
    const k = order.length, u = unit(), safe = opt.safeBottom?.() || 0;
    const cw = clamp(Math.min(H * .158, W * .25), 46, 176), ch = cw * 1.5;
    const an = k > 1 ? Math.min(4.2, 25 / (k - 1)) : 0, mid = (k - 1) / 2, maxA = mid * an * PI / 180;
    // the outer cards lean outwards, so their corners need room too
    const avail = Math.min(W - 22 - Math.sin(maxA) * ch * 1.25, cw * 9.5), step = k > 1 ? Math.min(cw * .64, (avail - cw) / (k - 1)) : 0;
    const base = H - safe - 10 - ch / 2 - (1 - Math.cos(maxA)) * cw * 4.4 - Math.sin(maxA) * cw * .5;
    slots = new Map(); box = { cw, ch, top: base - ch / 2, y: (H / 2 - base) * u, h: ch * u, x0: [], cx: [], step };
    order.forEach((id, i) => {
      const a = (i - mid) * an * PI / 180, px = W / 2 + (i - mid) * step, py = base + (1 - Math.cos(a)) * cw * 4.4;
      box.x0.push(px - cw / 2); box.cx.push(px);
      slots.set(id, { i, x: (px - W / 2) * u, y: (H / 2 - py) * u, z: -HD + i * .011, a: -a, s: cw * u });
    });
    opt.onHand?.(box);
  }
  const handGoal = id => {
    const s = slots.get(id); if (!s) return { p: V(0, -3, -HD), q: Q(), s: .3 };
    const u = unit(), good = ok.has(id), hot = hover === id || focused === id;
    let y = s.y, x = s.x, z = s.z, sc = s.s, a = s.a, rx = -.1, ry = 0;
    if (good) y += box.ch * .09 * u;
    if (hot) {
      y = Math.max(y + box.ch * .11 * u, s.y + box.ch * .12 * u); z += .16; sc *= good ? 1.12 : 1.04; a *= .35;
      if (!calm && hover === id) { ry = clamp((mouse.px - box.cx[s.i]) / box.cw, -.6, .6) * .5; rx = -.1 + clamp((mouse.py - box.top - box.ch * .4) / box.ch, -.6, .6) * .4; }
    } else {
      const hs = slots.get(hover ?? focused); if (hs) { const d = s.i - hs.i; x += Math.sign(d) * box.cw * .13 * u * Math.exp(-(Math.abs(d) - 1) * .8) * (box.step < box.cw * .5 ? 1.8 : 1); }
    }
    // the lifted card comes well towards the camera (looking the same size), so that neither it
    // nor its glow can cut into the neighbours when it tilts
    const f = hot ? .84 : 1;
    return { p: V(x * f, y * f, z * f), q: Q().setFromEuler(E(rx, ry, a)), s: sc * f };
  };
  function handCard(c) {
    const m = F.make(c); m.castShadow = false; m.receiveShadow = false;
    const g = m.userData.glow = glow('#ffb62e', 2.1); g.position.z = -.3; g.scale.setScalar(1.07); g.material.opacity = 0; m.add(g);
    m.userData.hand = true; return m;
  }

  // ---------- title: the name as ten cards
  const titleCards = [...'KUNTERBUNT'].map((ch, i) => { const m = F.make({ c: COLS[(i * 3 + (i > 5 ? 1 : 0)) % 4], v: ch, letter: true }); m.castShadow = m.receiveShadow = false; m.userData.i = i; m.userData.front.emissiveIntensity = .34; m.userData.front.color.setScalar(.85); titleG.add(m); return m; });
  let titleOn = false; titleG.visible = false;
  function layoutTitle() {
    const two = W / H < 1.05, D = 4, u = 2 * D * Math.tan(lerp(46, 54, cam.port) * PI / 360) / H;
    // far enough apart that floating and tilting cards never reach into each other
    const per = two ? 6 : 10, gap = two ? 1.15 : 1.25, cw = Math.min(W * .95 / (per * gap + .08), H * (two ? .114 : .17), 150);
    titleCards.forEach((m, i) => {
      const row = two && i > 5 ? 1 : 0, n = two ? (row ? 4 : 6) : 10, j = row ? i - 6 : i, a = (j - (n - 1) / 2) / n;
      const px = W / 2 + (j - (n - 1) / 2) * cw * gap, py = H * (two ? .195 : .25) + row * cw * 1.78 + a * a * cw * (two ? .7 : 1.5);
      m.userData.t = { x: (px - W / 2) * u, y: (H / 2 - py) * u, z: -D, r: -a * (two ? .3 : .24) + ((i * 7 % 5) - 2) * .02, s: cw * u };
    });
  }

  // ---------- effects of single cards
  const top = V(0, 0, 0);
  const pileTop = () => trayPoint(.69, .07 + Math.min(pileN, 14) * PILE_T + Math.min(Math.max(0, pileN - 14), 80) * DECK_T, -.04, top).clone();
  function landed(c, col, big) {
    const p = pileTop(), h = hex[c.c === 'w' ? col || 'v' : c.c];
    if (calm || quiet) return;
    sparks.burst(p, h, big ? 90 : 34, { speed: big ? 5 : 3, flat: true, up: 1.3, life: big ? 1 : .7, size: big ? .17 : .11, shape: c.c === 'w' ? COLS[Math.random() * 4 | 0] : c.c, shapes: .5, hot: 2 });
    wave(p, h, big ? 3.4 : 1.7, big ? .9 : .55, flatQ(0)); flashAt(p, h, big ? 20 : 7); shake(big ? .42 : .1);
  }
  function wishFx(col) {
    const p = pileTop(); W3.setColour(col); W3.cur.flash = 1;
    if (calm) return;
    COLS.forEach((k, i) => after(i * 60, () => sparks.burst(pileTop(), hex[k], hi ? 60 : 26, { speed: 6.5, up: 1.5, life: 1.3, size: .16, shape: k, shapes: .7, g: 4, hot: 2 })));
    wave(p, hex[col], 6.6, 1.1); after(130, () => wave(p, hex[col], 4.6, .9)); flashAt(p, hex[col], 26); shake(.3); bloomKick = 1;
  }
  // the black card takes on the wished colour
  function tint(m, col) {
    if (!m) return; const u = m.userData; u.tint = col;
    tw({ dur: calm ? 1 : 750, step(k) { if (u.tint === col) F.tint(m, col, k < 1 ? .02 + .98 * io(k) : 1); } });
  }
  function vortex(dir) {
    W3.cur.flash = .8; if (calm) return;
    const c = new THREE.Color(W3.cur.want);
    for (let i = 0; i < (hi ? 220 : 90); i++) after(rnd(420), () => { const a = rnd(6.283), r = rnd(2.1, 2.65), s = rnd(4, 7) * dir; sparks.add(V(Math.sin(a) * r, rnd(.05, .3), -Math.cos(a) * r), V(Math.cos(a) * s, rnd(.4, 2.2), Math.sin(a) * s), c, { life: rnd(.5, 1.1), size: rnd(.07, .16), g: .2, drag: 1.1, hot: 2.4 }); });
    shake(.2);
  }
  function zap(p, n) {
    const a = pileTop(), b = p === ME ? handWorld() : seats[p] ? seats[p].an.fanPos(V(0, 0, 0)).add(V(0, .3, 0)) : a, h = hex[W3.cur.key];
    seats[p]?.an.react('hit');
    if (calm) return;
    const k = Math.min(5, 2 + n / 2 | 0);
    for (let i = 0; i < k; i++) after(i * 85, () => { bolt(a, b.clone().add(V(rnd(-.3, .3), rnd(-.2, .3), 0)), i % 2 ? '#b9a4ff' : h, .36); if (p !== ME) sparks.burst(b, '#d8ccff', 22, { speed: 3.6, life: .6, size: .09, shapes: 0, hot: 2.6 }); });
    flashAt(b, '#b9a2ff', 34); shake(Math.min(.75, .3 + n * .07)); bloomKick = 1;
    if (p === ME) for (const m of hand.values()) m.userData.kick = 1;
  }
  const stars = [];
  function dizzy(p) {
    const s = seats[p]; s?.an.react('skip');
    if (!s) { if (!calm) { for (const m of hand.values()) m.userData.kick = .7; const q = handWorld(); sparks.burst(q, '#9fd4ff', 40, { speed: 2, life: .9, size: .06, shapes: 0, g: 1 }); } return; }
    if (calm) return;
    const g = new THREE.Group(), mat = new THREE.MeshBasicMaterial({ color: new THREE.Color('#ffd65a').multiplyScalar(2.2), toneMapped: false });
    const sh = new THREE.Shape(); for (let i = 0; i < 10; i++) { const a = -PI / 2 + i * PI / 5, r = i % 2 ? .05 : .11; i ? sh.lineTo(Math.cos(a) * r, Math.sin(a) * r) : sh.moveTo(Math.cos(a) * r, Math.sin(a) * r); }
    const geo = new THREE.ExtrudeGeometry(sh, { depth: .03, bevelEnabled: false });
    for (let i = 0; i < 5; i++) { const m = new THREE.Mesh(geo, mat); m.position.set(Math.cos(i * 1.2566) * .62, 0, Math.sin(i * 1.2566) * .62); m.rotation.z = PI; g.add(m); }
    s.an.head.add(g); g.position.y = 1.05; stars.push({ g, t: 0 }); wave(s.an.headPos(V(0, 0, 0)), '#8fd0ff', 1.6, .7);
  }
  function firework(p, col) {
    const s = p.clone(); s.y = 1; const c = new THREE.Color(col);
    for (let i = 0; i < 26; i++) after(i * 15, () => sparks.add(V(p.x + rnd(-.04, .04), lerp(1, p.y, out(i / 26)), p.z), V(0, .3, 0), new THREE.Color('#ffd9a0'), { life: .45, size: .09, g: .5, hot: 1.6 }));
    after(410, () => {
      const k = COLS.find(q => hex[q] === col), v = V(0, 0, 0);
      for (let i = 0; i < (hi ? 130 : 60); i++) { v.randomDirection().multiplyScalar(rnd(3.6, 4.4)); sparks.add(p, v, c, { life: rnd(1, 1.7), size: rnd(.12, .2), g: 1.5, drag: 1.7, hot: 2.4, shape: i % 4 ? 'dot' : k }); }
      sparks.burst(p, '#ffffff', 14, { speed: 1.5, life: .5, size: .3, shapes: 0, g: 0, hot: 2 }); bloomKick = Math.max(bloomKick, .7); opt.sfx?.('boom');
    });
  }
  function celebrate(p) {
    for (const s of seats) if (s) s.an.react(s.p === p ? 'win' : 'lose');
    winWant = 1; W3.cur.flash = 1;
    if (calm) return;
    const mine = p === ME;
    if (mine) { confetti(); after(1100, confetti); }
    for (let i = 0; i < (mine ? 13 : 5); i++) after(250 + i * (mine ? 330 : 480), () => firework(V(rnd(-5.5, 5.5), rnd(3.4, 6), rnd(-9.5, -6)), hex[COLS[i % 4]]));
  }

  // ---------- the game speaks to this
  function flyToSeat(p, delay, dur, done) {
    const s = seats[p]; if (!s) return;
    const m = F.make(null); m.visible = false; scene.add(m); s.wait++;
    fly(m, scene, () => ({ p: s.an.fanPos(V(0, 0, 0)), q: s.an.fan.getWorldQuaternion(Q()), s: .62 }), {
      delay, dur, arc: V(0, .85, 0), bend: .7, spin: PI * 2, axis: V(0, 0, 1),
      start() { const d = deckTop(); m.position.copy(d.p); m.quaternion.copy(d.q); m.scale.setScalar(d.s); this_(m, d); },
      done() { F.drop(m); s.wait = Math.max(0, s.wait - 1); if (!s.hold) { s.count = Math.max(0, s.total - s.wait); fanOut(s); } done?.(); },
    });
  }
  // whole hands change owner (a seven swaps two, a zero moves all of them on)
  function passHands(moves, t, byId) {
    const fanAt = s => ({ p: s.an.fanPos(V(0, 0, 0)), q: s.an.fan.getWorldQuaternion(Q()), s: .62 });
    for (const [from, to] of moves) {
      const a = seats[from], b = seats[to];
      if (from === ME && b) {
        // mine leave as they are and turn their backs on the way
        const old = [...hand].filter(([id]) => !byId.has(id));
        old.forEach(([id, m], i) => {
          hand.delete(id); if (hover === id) hover = null;
          const g = m.userData.glow; if (g) { m.remove(g); m.userData.glow = null; } m.userData.hand = false;
          fly(m, scene, () => fanAt(b), { delay: t + i * 45, dur: 820, arc: V(0, .5, 0), bend: .6, done() { drop(m); } });
        });
      } else if (to !== ME && a && b) {
        const n = Math.min(b.total, 12);
        for (let i = 0; i < n; i++) {
          const m = F.make(null); m.visible = false; scene.add(m);
          fly(m, scene, () => fanAt(b), { delay: t + i * 45, dur: 820, arc: V(0, .8, 0), bend: .6, start() { this_(m, fanAt(a)); }, done() { F.drop(m); } });
        }
      }
      if (to === ME && a) order.forEach((id, i) => {
        const c = byId.get(id); if (!c || hand.has(id)) return;
        const m = handCard(c); m.visible = false; scene.add(m); hand.set(id, m);
        fly(m, handG, () => handGoal(id), { delay: t + 160 + i * 45, dur: 820, arc: V(0, .3, .4), bend: -.5, start() { this_(m, fanAt(a)); } });
      });
      if (b) {
        b.hold++;
        tw({ delay: t, dur: 1, done() { b.count = 0; fanOut(b); } });
        tw({ delay: t + 860, dur: 1, done() { b.hold = Math.max(0, b.hold - 1); b.count = Math.max(0, b.total - b.wait); fanOut(b); } });
      }
    }
    for (let i = 0; i < 6; i++) opt.sfxAt(i % 2 ? 'draw' : 'deal', t + i * 90);
  }
  // a card starts where the deck is at that moment
  function this_(m, d) { for (const t of tweens) if (t.m === m && t.p) { t.p.copy(m.parent.worldToLocal(d.p.clone())); t.q.copy(m.parent.getWorldQuaternion(qb).invert().multiply(d.q)); t.s = d.s / m.parent.getWorldScale(va).x; } }
  function flyToHand(c, delay) {
    const m = handCard(c); m.visible = false; scene.add(m); hand.set(c.id, m);
    fly(m, handG, () => handGoal(c.id), { delay, dur: 720, arc: V(0, .28, .5), bend: -.55, start() { this_(m, deckTop()); } });
  }

  function update(o) {
    const { S, fx } = o, prev = st; st = o; my = o.my; ok = new Set(o.ok); deckOk = o.drawOk;
    setSeats(S, o.me); ME = o.me;
    const mine = S.hands[ME], byId = new Map(mine.map(c => [c.id, c]));
    order = o.order; layoutHand();
    for (const s of seats) if (s) s.total = S.hands[s.p].length;
    W3.cur.wantDir = S.dir;
    const a = S.phase === 'over' ? S.winner : S.turn; W3.cur.wantAt = a === ME ? PI : seats[a] ? seats[a].a : 0;
    if (S.phase !== 'over') winWant = 0;
    pileN = S.disc.length;
    let t = o.wait || 0, colDelay = 0;
    for (const f of fx) {
      if (f.k === 'play') {
        const wish = fx.find(x => x.k === 'wish'), mineP = f.p === ME, c = f.c, d = mineP ? 520 : 760; let m = mineP && hand.get(c.id);
        const idx = Math.max(0, S.disc.findIndex(x => x.id === c.id));
        if (m) { hand.delete(c.id); const g = m.userData.glow; if (g) { m.remove(g); m.userData.glow = null; } m.userData.hand = false; }
        else { m = F.make(c); const s = seats[f.p]; if (s) { m.position.copy(s.an.fanPos(V(0, 0, 0))); m.quaternion.copy(s.an.fan.getWorldQuaternion(qa)); m.scale.setScalar(.62); } m.visible = false; scene.add(m); }
        if (hover === c.id) hover = null; if (focused === c.id) focused = null;
        if (c.c === 'w') { F.tint(m, wish?.col || 'r', 0); m.userData.tint = wish?.col; } m.castShadow = m.receiveShadow = true; const twin = pile.get(c.id); if (twin && twin !== m) drop(twin); pile.set(c.id, m);
        const act = !/^\d$/.test(c.v), colour = hex[c.c === 'w' ? 'y' : c.c];
        fly(m, scene, () => pileGoal(c.id, idx), {
          delay: t, dur: d, arc: V(0, mineP ? .5 : 1.25, 0), spin: (act ? 4 : 2) * PI * (mineP ? 1 : -1), axis: V(0, 0, 1), bend: .75, trail: colour, shape: c.c === 'w' ? null : c.c,
          start() { m.userData.dim = 0; m.userData.front.emissiveIntensity = .14; if (mineP) tw({ dur: d, step(k) { m.userData.front.color.setScalar(lerp(.92, TABLE_K, k)); } }); const s = seats[f.p]; if (s) { s.an.react('play'); } },
          done() { landed(c, wish?.col, act); if (c.c !== 'w') { W3.setColour(c.c); W3.cur.flash = Math.max(W3.cur.flash, act ? .7 : .3); } tidy(); },
        });
        opt.sfxAt('play', t + d - 60); if (act && c.c !== 'w') opt.sfxAt(c.v, t + d - 40);
        colDelay = t + d; t += d;
      } else if (f.k === 'draw') {
        f.ids.forEach((id, i) => {
          const at = t + i * 130;
          if (f.p === ME) { const c = byId.get(id); if (c && !hand.has(id)) flyToHand(c, at); } else flyToSeat(f.p, at, 560);
          opt.sfxAt('draw', at);
        });
        t += 220 + f.ids.length * 130;
      } else if (f.k === 'deal') {
        for (const m of hand.values()) drop(m); hand.clear(); hover = focused = null;
        for (const [id, m] of pile) { drop(m); pile.delete(id); }
        for (const s of seats) if (s) { s.count = 0; s.wait = 0; s.hold = 0; fanOut(s); }
        deckShown = 108; let i = 0;
        for (let r = 0; r < (f.n || 7); r++) for (let q = 0; q < S.n; q++) {
          const at = t + i++ * 62;
          if (q === ME) { const c = byId.get(order[r]); if (c) flyToHand(c, at); } else flyToSeat(q, at, 520);
          opt.sfxAt('deal', at);
        }
        t += i * 62 + 450;
      } else if (f.k === 'sfx') opt.sfxAt(f.s, t);
      else if (f.k === 'wish') { const w = fx.find(x => x.k === 'play'); after(Math.max(0, t - 40), () => wishFx(f.col)); if (w) tw({ delay: t + 60, dur: 1, done() { tint(pile.get(w.c.id), f.col); } }); opt.sfxAt('wish', Math.max(0, t - 60)); }
      else if (f.k === 'dir') after(t, () => vortex(S.dir));
      else if (f.k === 'pass') { passHands(f.m, t + 120, byId); t += 900; }
      else if (f.k === 'zap') { after(t, () => zap(f.p, f.n)); opt.sfxAt('zap', t); t += 260; }
      else if (f.k === 'skip') after(t, () => dizzy(f.p));
      else if (f.k === 'win') { after(t + 150, () => celebrate(f.p)); if (f.p === ME) opt.sfxAt('win', t + 200); t += 300; }
      if (f.k === 'sfx' && f.s === 'last') { const q = fx.find(x => x.k === 'play'); if (q) after(t, () => { const s = seats[q.p]; s?.an.react('call'); if (!calm) sparks.burst(seatPoint(q.p).add(V(0, .5, 0)), '#ffcf4a', 40, { speed: 2.6, life: .9, size: .1, shapes: 0, hot: 2.4 }); }); }
    }
    // whatever no animation covers is simply put in place
    for (const c of mine) if (!hand.has(c.id)) { const m = handCard(c), g = handGoal(c.id); handG.add(m); m.position.copy(g.p); m.quaternion.copy(g.q); m.scale.setScalar(g.s); hand.set(c.id, m); }
    for (const [id, m] of hand) if (!byId.has(id)) { drop(m); hand.delete(id); }
    for (const s of seats) if (s && !s.hold) { const n = Math.max(0, s.total - s.wait); if (n !== s.count) { s.count = n; fanOut(s); } }
    const last = S.disc.slice(-14);
    last.forEach((c, i) => { if (!pile.has(c.id)) { const m = F.make(c), g = pileGoal(c.id, S.disc.length - last.length + i); scene.add(m); m.position.copy(g.p); m.quaternion.copy(g.q); m.scale.setScalar(g.s); pile.set(c.id, m); } });
    for (const c of last) if (c.col && !fx.some(f => f.k === 'play' && f.c.id === c.id)) { const m = pile.get(c.id); if (m && m.userData.tint !== c.col) { m.userData.tint = c.col; F.tint(m, c.col, 1); } }
    if (!colDelay && !fx.some(f => f.k === 'wish')) W3.setColour(S.col);
    if (!fx.some(f => f.k === 'play')) tidy();
    deckN = S.deck.length; pend = S.pend || 0;
  }
  // keeps the visible pile short and its thickness right
  function tidy() {
    if (!st) return;
    const D = st.S.disc, keep = new Set(D.slice(-14).map(c => c.id));
    for (const [id, m] of pile) if (!keep.has(id) && !m.userData.fly) { drop(m); pile.delete(id); }
    const n = D.length - 14;
    pileBase.visible = n > 0; if (n > 0) { const h = Math.min(n, 80) * DECK_T; pileBase.scale.set(TS, TS, h / CARD_T); pileBase.rotation.set(-PI / 2, PI, 0); pileBase.position.set(.69, h / 2, -.04); }
    D.slice(-14).forEach((c, i) => { const m = pile.get(c.id); if (m && !m.userData.fly) { const g = pileGoal(c.id, D.length - Math.min(14, D.length) + i); m.position.copy(g.p); m.quaternion.copy(g.q); m.scale.setScalar(g.s); } });
  }

  // ---------- pointer: hover, slide along the fan, release to play
  function pick(x, y) {
    if (!order.length || mode !== 'play' || y < box.top - box.ch * (hover != null ? .34 : .1)) return null;
    let id = null; box.x0.forEach((l, i) => { if (x >= l) id = order[i]; });
    return id != null && x <= box.x0[box.x0.length - 1] + box.cw ? id : null;
  }
  const at = e => { const r = cv.getBoundingClientRect(); mouse.px = e.clientX - r.left; mouse.py = e.clientY - r.top; mouse.x = mouse.px / W * 2 - 1; mouse.y = mouse.py / H * 2 - 1; return pick(mouse.px, mouse.py); };
  const setHover = id => { if (id !== hover) { hover = id; if (id != null) opt.onHover?.(id); } cv.style.cursor = id != null && ok.has(id) ? 'pointer' : ''; };
  cv.addEventListener('pointermove', e => { const id = at(e); if (e.pointerType === 'mouse' || press) setHover(id); });
  cv.addEventListener('pointerdown', e => { const id = at(e); press = id != null; setHover(id); if (press) try { cv.setPointerCapture(e.pointerId); } catch (x) {} });
  cv.addEventListener('pointerup', e => { const id = at(e), was = press; press = null; if (was && id != null) { if (ok.has(id)) opt.onCard(id); else nudge(id); } if (e.pointerType !== 'mouse') setHover(null); });
  cv.addEventListener('pointercancel', () => { press = null; setHover(null); });
  cv.addEventListener('pointerleave', () => { if (!press) setHover(null); });
  function nudge(id) { const m = hand.get(id); if (m) m.userData.kick = 1; }

  // ---------- one frame
  const p3 = V(0, 0, 0), look = V(0, 0, 0);
  const project = v => { p3.copy(v).project(camera); return { x: (p3.x * .5 + .5) * W, y: (-p3.y * .5 + .5) * H, ok: p3.z < 1 }; };
  let active = true, raf = 0, lastT = 0, T = 0, slow = 0, frames = 0, born = 0;
  function frame(ts) {
    raf = requestAnimationFrame(frame);
    const dt = Math.min(.1, (ts - lastT) / 1000 || .016), real = ts - lastT; lastT = ts; T += dt; frames++;
    // steps down once if the device cannot keep up
    if (opt.auto && document.visibilityState === 'visible' && frames > 90 && real < 400) { slow = real > 36 ? slow + 1 : Math.max(0, slow - 2); if (slow > 70 && scaleDown > .6) { scaleDown = scaleDown > .8 ? .75 : .55; slow = 0; frames = 0; fit(); opt.onSlow?.(scaleDown); } }
    const c = clock();
    quiet = real > 1000;
    if (quiet) { for (const o of tweens) if (o.fx && c > o.t0 + 400) tweens.delete(o); if (st) { W3.setColour(st.S.col); winWant = st.S.phase === 'over' ? 1 : 0; } }
    for (const o of [...tweens]) {
      if (c < o.t0) continue;
      if (!o.on) { o.on = true; o.start?.(); }
      const k = Math.min(1, (c - o.t0) / o.dur); o.step?.(k);
      if (k >= 1) { tweens.delete(o); o.done?.(); }
    }
    // camera
    mouse.sx = damp(mouse.sx, mouse.x, 3, dt); mouse.sy = damp(mouse.sy, mouse.y, 3, dt); win = damp(win, winWant, 1.3, dt);
    let P = cam.pos, qn = cam.quat, f = cam.fov;
    if (mode === 'title') { const t = titleCam(T); P = t.p; qn = t.q; f = t.f; now.pos.copy(P); now.quat.copy(qn); now.fov = f; }
    else {
      const k = calm ? 1 : clamp((c - modeT) / 2100, 0, 1), e = io(k);
      if (modeFrom && k < 1) { now.pos.lerpVectors(modeFrom.p, P, e); now.pos.y += Math.sin(k * PI) * 1.3; now.quat.slerpQuaternions(modeFrom.q, qn, e); now.fov = lerp(modeFrom.f, f, e); }
      else { now.pos.copy(P); now.quat.copy(qn); now.fov = f; }
      if (!calm) {
        now.pos.x += mouse.sx * .22 * e; now.pos.y -= mouse.sy * .1 * e + win * .5; now.pos.z += win * .4;
        now.quat.multiply(qa.setFromEuler(E(win * .15, mouse.sx * .016 * e, 0)));
      }
    }
    trauma = Math.max(0, trauma - dt * 1.7);
    camera.position.copy(now.pos); camera.quaternion.copy(now.quat);
    if (trauma > 0) { const s = trauma * trauma; camera.position.x += Math.sin(T * 71) * s * .13; camera.position.y += Math.sin(T * 83 + 1) * s * .11; camera.quaternion.multiply(qa.setFromEuler(E(Math.sin(T * 77) * s * .012, Math.sin(T * 67) * s * .012, Math.sin(T * 91) * s * .016))); }
    if (Math.abs(camera.fov - now.fov) > .001 || camera.userData.a !== camera.aspect) { camera.fov = now.fov; camera.userData.a = camera.aspect; camera.updateProjectionMatrix(); }
    camera.updateMatrixWorld(true);

    W3.update(T, dt, calm);
    W3.flash.intensity = damp(W3.flash.intensity, 0, 5.5, dt); if (W3.flash.intensity < .01) W3.flash.intensity = 0;

    // deck
    const waiting = [...tweens].some(o => o.m && !o.on);
    deckShown = waiting ? Math.max(deckN, deckShown - dt * 17) : damp(deckShown, deckN, 7, dt); deckHeight(deckShown);
    deckGlow.material.opacity = damp(deckGlow.material.opacity, deckOk && mode === 'play' ? .75 + Math.sin(T * 4) * .25 : 0, 8, dt); deckGlow.visible = deckGlow.material.opacity > .01;
    const topM = deckParts.filter(m => m.visible).pop(); if (topM) topM.position.y += deckOk && !calm ? .03 + Math.sin(T * 4) * .03 : 0;

    // players
    const act = st && st.S.phase !== 'over' ? st.S.turn : -1, tp = pileTop();
    for (const s of seats) if (s) {
      const isA = act === s.p; if (isA) look.copy(tp).add(V(0, .2, 0)); else if (act === ME || act < 0 || mode === 'title') look.copy(camera.position); else if (seats[act]) seats[act].an.headPos(look); else look.copy(tp);
      s.an.update(T, dt, look, isA && mode === 'play', calm);
      for (const m of s.cards) { const g = m.userData.to; if (!g) continue; const r = 1 - Math.exp(-dt * 11); m.position.x += (g.x - m.position.x) * r; m.position.y += (g.y - m.position.y) * r; m.position.z += (g.z - m.position.z) * r; m.rotation.z += (g.a - m.rotation.z) * r; }
    }

    // my cards
    handG.visible = mode === 'play'; handG.position.y = modeFrom && !calm ? -2.2 * (1 - out(clamp((c - modeT - 900) / 1100, 0, 1))) : 0;
    for (const [id, m] of hand) {
      const u = m.userData, good = ok.has(id), hot = hover === id || focused === id;
      if (!u.fly) { const g = handGoal(id), r = 1 - Math.exp(-dt * (hot ? 20 : 13)); m.position.lerp(g.p, r); m.quaternion.slerp(g.q, r); m.scale.setScalar(damp(m.scale.x, g.s, 14, dt)); }
      if (u.kick > 0) { u.kick = Math.max(0, u.kick - dt * 2.4); if (!calm) m.position.x += Math.sin(T * 48 + id) * .022 * u.kick; }
      u.dim = damp(u.dim, good || (u.fly && !my) ? 0 : 1, 7, dt); u.lit = damp(u.lit, good ? 1 : 0, 8, dt);
      const k = lerp(1, .47, u.dim); u.front.color.setScalar(k * .92); u.front.emissiveIntensity = lerp(.36, .13, u.dim) + (hot && good ? .1 : 0);
      if (u.glow) { u.glow.position.z = damp(u.glow.position.z, hot ? -.05 : -.3, 16, dt); u.glow.material.opacity = u.lit * (hot ? 1 : .62 + (calm ? 0 : Math.sin(T * 3.4 + slots.get(id)?.i * .5) * .16)); u.glow.visible = u.lit > .02; }
    }
    if (titleOn) for (const m of titleCards) {
      const t = m.userData.t, i = m.userData.i; if (m.userData.fly || !t) continue;
      const k = calm ? 1 : clamp((c - born - 250 - i * 85) / 900, 0, 1), e = out(k), b = calm ? 0 : Math.sin(T * 1.3 + i * .7);
      m.visible = k > 0; m.position.set(t.x, t.y + (1 - e) * 2.4 + b * .05 * t.s, t.z - (1 - e) * 2);
      m.rotation.set((calm ? 0 : Math.sin(T * .9 + i) * .1) + mouse.sy * .12, (1 - e) * -7 + (calm ? 0 : Math.sin(T * .8 + i * .55) * .24) + mouse.sx * .22, t.r); m.scale.setScalar(t.s);
    }

    // a growing stack of +2/+4 crackles above the pile
    if (pend > 0 && !calm && Math.random() < dt * (14 + pend * 6)) { const a = rnd(6.283), q = pileTop(); sparks.add(q.add(V(Math.cos(a) * .7, 0, Math.sin(a) * .7)), V(-Math.sin(a) * 1.6, rnd(1, 2.6), Math.cos(a) * 1.6), new THREE.Color(hex[W3.cur.key]), { life: rnd(.5, 1), size: rnd(.07, .15), g: -.6, hot: 2.4 }); }
    sparks.update(dt);
    for (let i = waves.length; i--;) { const w = waves[i]; w.t += dt; const k = Math.min(1, w.t / w.dur); w.m.material.uniforms.k.value = k; w.m.scale.setScalar(.2 + out(k) * w.size); if (k >= 1) { w.m.removeFromParent(); w.m.geometry.dispose(); w.m.material.dispose(); waves.splice(i, 1); } }
    for (let i = bolts.length; i--;) { const b = bolts[i]; b.t += dt; if (b.t >= b.next) { shapeBolt(b); b.next = b.t + .045; } b.m.material.opacity = 1 - Math.pow(b.t / b.dur, 2); if (b.t >= b.dur) { b.m.removeFromParent(); b.m.geometry.dispose(); b.m.material.dispose(); bolts.splice(i, 1); } }
    for (let i = stars.length; i--;) { const s = stars[i]; s.t += dt; s.g.rotation.y = s.t * 4; s.g.scale.setScalar(Math.min(1, s.t * 5) * Math.min(1, Math.max(0, (2 - s.t) * 3))); if (s.t > 2) { s.g.removeFromParent(); stars.splice(i, 1); } }
    for (const q of conf) if (q.m.visible) { q.t += dt; q.d.forEach((d, i) => { d.p.y -= d.v * dt; d.p.x += Math.sin(T * 2 + d.s) * dt * .5; d.e.x += d.w.x * dt; d.e.y += d.w.y * dt; dummy.position.copy(d.p); dummy.rotation.copy(d.e); dummy.scale.setScalar(d.p.y < -1.7 ? 0 : 1); dummy.updateMatrix(); q.m.setMatrixAt(i, dummy.matrix); }); q.m.instanceMatrix.needsUpdate = true; if (q.t > 11) q.m.visible = false; }

    // HTML labels follow the scene
    if (opt.onFrame) {
      const lab = {};
      for (const s of seats) if (s) { const a = s.a, pr = s.spot === 'T' ? 2.95 : lerp(2.32, 2.75, cam.port); lab[s.p] = { spot: s.spot, plate: project(V(Math.sin(a) * pr, .1, -Math.cos(a) * pr)), head: project(s.an.headPos(V(0, 0, 0)).add(V(0, s.an.kind === 'bear' ? .72 : s.an.kind === 'hase' ? .85 : .45, 0))) }; }
      const a = project(deck.localToWorld(V(-.5, deckShown * DECK_T, -.78))), b = project(deck.localToWorld(V(.5, 0, .78))), d = project(trayPoint(0, .05, 1.02));
      opt.onFrame({ seats: lab, deck: { x: Math.min(a.x, b.x), y: Math.min(a.y, b.y), w: Math.abs(b.x - a.x), h: Math.abs(b.y - a.y) }, info: d, hand: box, mode });
    }
    if (composer) {
      bloomKick = Math.max(0, bloomKick - dt * 2.2); bloom.strength = .34 + bloomKick * .22; final.uniforms.t.value = T % 10; final.uniforms.k.value = trauma * .5;
      composer.render(dt);
    } else renderer.render(scene, camera);
  }
  function setActive(on) { active = on; cancelAnimationFrame(raf); cv.style.display = on ? '' : 'none'; if (on) { fit(); lastT = performance.now(); raf = requestAnimationFrame(frame); } }

  const ro = new ResizeObserver(() => active && fit()); ro.observe(opt.mount);
  cv.addEventListener('webglcontextlost', e => { e.preventDefault(); if (active) { setActive(false); opt.onFail?.(); } });
  // portraits of all figures for the dialogs, taken with the same materials as at the table
  const faces = {};
  {
    const BG = { fox: '#ffcf9e', owl: '#cdb6ea', bear: '#a9ddd3', panda: '#b4dca0', hase: '#bfaef0', katze: '#ffbccb', frosch: '#ffe07a' };
    const sc = new THREE.Scene(), pc = new THREE.PerspectiveCamera(24, 1, .1, 30); sc.environment = scene.environment; sc.environmentIntensity = .7;
    const key = new THREE.DirectionalLight('#fff1dc', 2.6), rim = new THREE.DirectionalLight('#bcd0ff', 1.5); key.position.set(-2, 3, 4); rim.position.set(3, 2.5, -2); sc.add(key, rim);
    const sh = renderer.shadowMap.enabled; renderer.shadowMap.enabled = false; renderer.setPixelRatio(1); renderer.setSize(176, 176, false);
    for (const k in BG) {
      try {
        const an = makeAnimal(k); sc.add(an.root); sc.background = new THREE.Color(BG[k]);
        an.update(0, .016, V(-.7, .9, 6), false, true); an.head.rotation.set(0, -.2, 0);
        const b = an.headBox(), c = b.getCenter(V(0, 0, 0)), r = Math.max(b.max.y - b.min.y, b.max.x - b.min.x) / 2;
        pc.position.set(c.x, c.y + .05, c.z + r * 5.7); pc.lookAt(c); renderer.render(sc, pc); faces[k] = cv.toDataURL('image/webp', .9); an.dispose();
      } catch (e) {}
    }
    renderer.shadowMap.enabled = sh;
  }
  born = clock(); fit();
  now.pos.copy(titleCam(0).p); now.quat.copy(titleCam(0).q); camera.position.copy(now.pos); camera.quaternion.copy(now.quat);
  try { await renderer.compileAsync(scene, camera); } catch (e) {}
  opt.progress?.(1);
  setActive(true);

  return {
    update, nudge, setActive, fit, faces,
    back(k) { F.setBack(k); }, backPic(k) { return paintBack(112, k).toDataURL('image/webp', .9); },
    mood(k, now) { W3.mood(k, now || calm); },
    get arriving() { return mode === 'play' && !calm ? Math.max(0, modeT + 2100 - clock()) : 0; },
    focus(id) { focused = id; },
    clearHover() { hover = null; },
    // the players for the title picture before a game exists
    preview(S, me) { setSeats(S, me); for (const s of seats) if (s && !s.count) { s.total = s.count = 7; fanOut(s); } },
    title() { mode = 'title'; titleOn = true; titleG.visible = true; born = clock(); for (const m of titleCards) { titleG.add(m); m.userData.fly = false; m.visible = false; } winWant = 0; },
    // leaves the title: its cards shuffle themselves into the deck while the camera flies to the table
    play() {
      if (mode === 'play') return;
      mode = 'play'; modeT = clock(); modeFrom = { p: now.pos.clone(), q: now.quat.clone(), f: now.fov };
      if (titleOn && !calm) titleCards.forEach((m, i) => fly(m, scene, deckTop, { delay: i * 70, dur: 1250, arc: V(0, 1.1, 0), spin: PI * 2, axis: V(0, 1, 0), bend: .8, trail: hex[m.userData.c.c], shape: m.userData.c.c, done() { m.visible = false; } }));
      titleOn = false; if (calm) titleG.visible = false;
    },
    dispose() {
      setActive(false); ro.disconnect(); tweens.clear(); composer?.dispose();
      scene.traverse(o => { o.geometry?.dispose(); for (const m of [o.material].flat()) if (m) { m.map?.dispose(); m.dispose(); } });
      renderer.dispose(); renderer.forceContextLoss(); cv.remove();
    },
    stats: () => ({ calls: renderer.info.render.calls, tris: renderer.info.render.triangles, mode, tweens: tweens.size, scaleDown, W, H, hand: hand.size, pile: pile.size }),
    _: { camera, scene, W3, cam, renderer, seats: () => seats, wishFx, zap, vortex, dizzy, celebrate },
  };
}
