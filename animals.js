// The players at the table: plush animals built from simple rounded shapes.
// Local space: y = 0 is the table top, +z points to the middle of the table.
import * as THREE from 'three';
import { canvas } from './cards3d.js';

const BALL = new THREE.SphereGeometry(1, 36, 26);
const V = (x, y, z) => new THREE.Vector3(x, y, z);
const damp = (a, b, l, dt) => a + (b - a) * (1 - Math.exp(-l * dt));
let fuzz = null;

function fuzzTex() {
  if (fuzz) return fuzz;
  const [c, g] = canvas(128, 128), im = g.createImageData(128, 128);
  for (let i = 0; i < im.data.length; i += 4) { const v = 110 + Math.random() * 145; im.data[i] = im.data[i + 1] = im.data[i + 2] = v; im.data[i + 3] = 255; }
  g.putImageData(im, 0, 0);
  fuzz = new THREE.CanvasTexture(c);
  fuzz.wrapS = fuzz.wrapT = THREE.RepeatWrapping; fuzz.repeat.set(7, 4);
  return fuzz;
}
const mats = new Map();
// Plush: rough, slightly bumpy, with a soft bright rim like short fur against the light
function fur(col, rim = .5) {
  const k = col + rim;
  if (mats.has(k)) return mats.get(k);
  const m = new THREE.MeshStandardMaterial({ color: col, roughness: .92, bumpMap: fuzzTex(), bumpScale: 1.1, envMapIntensity: .6 });
  m.onBeforeCompile = s => {
    s.fragmentShader = s.fragmentShader.replace('#include <opaque_fragment>',
      `float rimF=pow(1.0-saturate(dot(normalize(vViewPosition),normal)),2.6);
       outgoingLight+=rimF*${rim.toFixed(2)}*(diffuseColor.rgb*.8+vec3(.16,.1,.14))*(reflectedLight.directDiffuse+reflectedLight.indirectDiffuse+.12);
       #include <opaque_fragment>`);
  };
  m.customProgramCacheKey = () => 'fur' + rim.toFixed(2);
  mats.set(k, m);
  return m;
}
function gloss(col, rough = .15, metal = 0) {
  const k = 'g' + col + rough + metal;
  if (!mats.has(k)) mats.set(k, new THREE.MeshStandardMaterial({ color: col, roughness: rough, metalness: metal }));
  return mats.get(k);
}
function ball(p, mat, x, y, z, sx, sy = sx, sz = sx) {
  const m = new THREE.Mesh(BALL, mat);
  m.position.set(x, y, z); m.scale.set(sx, sy, sz); m.castShadow = m.receiveShadow = true;
  p.add(m); return m;
}
function lathe(p, mat, pts, x = 0, y = 0, z = 0) {
  const c = new THREE.CatmullRomCurve3(pts.map(([a, b]) => V(a, b, 0))).getPoints(28).map(q => new THREE.Vector2(Math.max(q.x, 0), q.y));
  const m = new THREE.Mesh(new THREE.LatheGeometry(c, 36), mat);
  m.position.set(x, y, z); m.castShadow = m.receiveShadow = true; p.add(m); return m;
}
function ear(p, mat, inner, x, y, z, r, h, rz, rx = 0) {
  const g = new THREE.Group(); g.position.set(x, y, z); g.rotation.set(rx, 0, rz); p.add(g);
  const a = lathe(g, mat, [[r, 0], [r * .96, h * .3], [r * .66, h * .7], [r * .2, h * .97], [0, h]]); a.scale.z = .5;
  if (inner) { const b = lathe(g, inner, [[r * .66, h * .04], [r * .62, h * .3], [r * .4, h * .62], [r * .1, h * .8], [0, h * .82]], 0, 0, r * .22); b.scale.z = .5; }
  return g;
}
function torus(p, mat, r, t, x, y, z, arc = 7, seg = 40) {
  const m = new THREE.Mesh(new THREE.TorusGeometry(r, t, 12, seg, Math.min(arc, Math.PI * 2)), mat);
  m.position.set(x, y, z); m.castShadow = true; p.add(m); return m;
}
function smile(p, x, y, z, r, col = '#2a1218') {
  const m = torus(p, gloss(col, .6), r, .016, x, y, z, Math.PI * .8, 16);
  m.rotation.z = Math.PI * 1.1; m.castShadow = false; return m;
}

const KIND = {
  fox: { main: '#e2661f', light: '#fff0dc', dark: '#3b1c14' },
  owl: { main: '#80532f', light: '#e9cfa4', dark: '#4c2d19' },
  bear: { main: '#7d4c2a', light: '#dcb07c', dark: '#3a2012' },
  panda: { main: '#f4efe9', light: '#ffffff', dark: '#26212b' },
  hase: { main: '#cbbfd3', light: '#fff6f2', dark: '#8d7d9b' },
  katze: { main: '#5b6f97', light: '#eef2fa', dark: '#34415f' },
  frosch: { main: '#5cae45', light: '#dcefa5', dark: '#2d6a2c' },
};

export const isKind = k => Object.hasOwn(KIND, k);

export function makeAnimal(kind) {
  const K = KIND[kind] || KIND.bear, main = fur(K.main), light = fur(K.light), dark = fur(K.dark, .35);
  const root = new THREE.Group(), body = new THREE.Group(), head = new THREE.Group();
  root.add(body); body.add(head);
  head.position.set(0, .7, .04);

  // body on its tree stump
  lathe(body, main, [[.02, -1.32], [.55, -1.28], [.82, -.9], [.84, -.4], [.7, .15], [.52, .55], [.34, .78], [0, .86]]);
  ball(body, light, 0, -.28, .3, .56, .72, .54);
  const legs = [ball(body, dark, -.42, -1.05, .52, .27, .24, .4), ball(body, dark, .42, -1.05, .52, .27, .24, .4)];
  if (kind === 'owl' || kind === 'frosch') legs.forEach(l => { l.material = kind === 'owl' ? fur('#e8a13a') : main; });

  const eyes = [], pupils = [];
  const bead = (x, y, z, r) => {
    const g = new THREE.Group(); g.position.set(x, y, z); head.add(g);
    ball(g, gloss('#170c10', .08), 0, 0, 0, r, r * 1.12, r * .7);
    const h = ball(g, new THREE.MeshBasicMaterial({ color: '#ffffff' }), r * .34, r * .42, r * .62, r * .26); h.castShadow = false;
    const h2 = ball(g, new THREE.MeshBasicMaterial({ color: '#cfd8ff' }), -r * .3, -r * .35, r * .6, r * .13); h2.castShadow = false;
    eyes.push(g); return g;
  };
  const big = (x, y, z, r, iris) => {
    const g = new THREE.Group(); g.position.set(x, y, z); head.add(g);
    ball(g, gloss(iris, .2), 0, 0, 0, r, r, r * .55);
    const p = ball(g, gloss('#120a0e', .06), 0, 0, r * .3, r * .58, r * .58, r * .4);
    const h = ball(g, new THREE.MeshBasicMaterial({ color: '#ffffff' }), r * .24, r * .28, r * .64, r * .17); h.castShadow = false;
    eyes.push(g); pupils.push(p); return g;
  };

  let extra = null;       // a part that swings along (tail, pompom)
  if (kind === 'fox') {
    ball(head, main, 0, .44, 0, .64, .55, .57);
    ball(head, light, -.3, .28, .2, .34, .27, .36); ball(head, light, .3, .28, .2, .34, .27, .36);
    lathe(head, light, [[.27, 0], [.25, .16], [.16, .36], [.075, .5], [0, .53]], 0, .3, .32).rotation.x = Math.PI / 2 + .06;
    ball(head, main, 0, .46, .42, .16, .11, .3);
    ball(head, gloss('#1c0f12', .12), 0, .32, .86, .085, .07, .07);
    smile(head, 0, .245, .7, .1);
    ear(head, main, dark, -.37, .78, 0, .23, .5, .3); ear(head, main, dark, .37, .78, 0, .23, .5, -.3);
    bead(-.23, .53, .5, .085); bead(.23, .53, .5, .085);
    const tail = new THREE.Group(); tail.position.set(.5, -.95, -.5); body.add(tail);
    const t1 = lathe(tail, main, [[.02, 0], [.2, .2], [.33, .65], [.29, 1.05], [.2, 1.28]]); lathe(tail, light, [[.21, 1.24], [.17, 1.42], [.07, 1.62], [0, 1.68]]);
    t1.castShadow = true; tail.rotation.set(-.35, 0, -.65); extra = tail;
    const sc = fur('#1f8a5b', .4);
    torus(body, sc, .42, .13, 0, .66, .05).rotation.x = Math.PI / 2 - .1;
    const e = ball(body, sc, .22, .34, .56, .12, .3, .06); e.rotation.z = -.15;
  } else if (kind === 'owl') {
    ball(head, main, 0, .4, 0, .68, .58, .58);
    ball(head, light, -.25, .42, .36, .33, .34, .24); ball(head, light, .25, .42, .36, .33, .34, .24);
    big(-.25, .44, .54, .19, '#f6b81f'); big(.25, .44, .54, .19, '#f6b81f');
    const bk = lathe(head, gloss('#e9912a', .4), [[.1, 0], [.085, .1], [.04, .2], [0, .25]], 0, .36, .6); bk.rotation.x = 2.35; bk.scale.z = .8;
    ear(head, dark, null, -.42, .76, .02, .15, .38, .5); ear(head, dark, null, .42, .76, .02, .15, .38, -.5);
    const gold = gloss('#e8b54a', .22, .9);
    torus(head, gold, .235, .02, -.25, .44, .64); torus(head, gold, .235, .02, .25, .44, .64);
    const br = torus(head, gold, .05, .018, 0, .47, .68, Math.PI, 12); br.castShadow = false;
    for (let r = 0; r < 4; r++) for (let i = -2; i <= 2; i++) {
      if (r % 2 && i === 2) continue;
      const x = (i + (r % 2 ? .5 : 0)) * .19; ball(body, dark, x, .16 - r * .2, .83 - Math.abs(x) * .32 - Math.abs(r - 1.6) * .03, .055, .075, .03).castShadow = false;
    }
  } else if (kind === 'bear') {
    ball(head, main, 0, .42, 0, .66, .58, .58);
    ball(head, light, 0, .27, .44, .3, .23, .24);
    ball(head, gloss('#1c0f12', .12), 0, .37, .66, .11, .08, .07);
    smile(head, 0, .22, .67, .09);
    for (const s of [-1, 1]) { ball(head, main, s * .5, .83, -.02, .2, .2, .13); ball(head, light, s * .5, .83, .08, .12, .12, .07); }
    bead(-.23, .52, .52, .075); bead(.23, .52, .52, .075);
    const hat = fur('#2f63c9', .45), hat2 = fur('#f3c22b', .45);
    lathe(head, hat, [[.44, 0], [.45, .12], [.38, .3], [.2, .44], [0, .48]], 0, .84, -.02);
    torus(head, hat2, .43, .08, 0, .85, -.02).rotation.x = Math.PI / 2;
    extra = ball(head, hat2, 0, 1.38, -.02, .14);
  } else if (kind === 'panda') {
    ball(head, main, 0, .42, 0, .67, .59, .58);
    for (const s of [-1, 1]) {
      ball(head, dark, s * .5, .86, -.02, .2, .2, .13);
      const p = ball(head, dark, s * .25, .47, .47, .17, .21, .12); p.rotation.z = s * .5;
    }
    ball(head, light, 0, .27, .46, .25, .19, .2);
    ball(head, gloss('#1c0f12', .12), 0, .35, .65, .09, .065, .06); smile(head, 0, .22, .65, .08);
    bead(-.23, .5, .59, .068); bead(.23, .5, .59, .068);
    const rd = fur('#d9372c', .45);
    ball(body, rd, -.2, .6, .52, .2, .14, .09).rotation.z = .3; ball(body, rd, .2, .6, .52, .2, .14, .09).rotation.z = -.3; ball(body, rd, 0, .6, .57, .08);
  } else if (kind === 'hase') {
    ball(head, main, 0, .42, 0, .6, .55, .55);
    ball(head, light, -.13, .27, .46, .19, .15, .16); ball(head, light, .13, .27, .46, .19, .15, .16);
    ball(head, gloss('#e0668a', .3), 0, .36, .62, .06, .045, .05);
    ball(head, gloss('#fffaf0', .3), -.035, .12, .56, .035, .07, .02); ball(head, gloss('#fffaf0', .3), .035, .12, .56, .035, .07, .02);
    const pink = fur('#f0a6b8', .4);
    const l = ear(head, main, pink, -.22, .84, -.04, .16, 1.0, .16), r = ear(head, main, pink, .22, .84, -.04, .16, 1.0, -.34); extra = r; l.userData = {};
    bead(-.24, .5, .47, .08); bead(.24, .5, .47, .08);
    const v = fur('#7b3fb0', .45); torus(body, v, .42, .11, 0, .66, .05).rotation.x = Math.PI / 2 - .1; ball(body, v, 0, .5, .54, .13, .11, .1);
  } else if (kind === 'katze') {
    ball(head, main, 0, .42, 0, .64, .55, .56);
    ball(head, light, -.12, .27, .46, .18, .14, .15); ball(head, light, .12, .27, .46, .18, .14, .15);
    ball(head, gloss('#e0868f', .3), 0, .35, .62, .055, .04, .045);
    ear(head, main, fur('#f0a6b8', .4), -.38, .78, 0, .21, .4, .32); ear(head, main, fur('#f0a6b8', .4), .38, .78, 0, .21, .4, -.32);
    big(-.24, .5, .46, .125, '#a9d94c'); big(.24, .5, .46, .125, '#a9d94c');
    for (const s of [-1, 1]) for (const k of [-1, 0, 1]) {
      const w = new THREE.Mesh(new THREE.CylinderGeometry(.006, .004, .5, 5), gloss('#ffffff', .5)); w.position.set(s * .46, .26 + k * .06, .46); w.rotation.z = Math.PI / 2 + s * k * .22; head.add(w);
    }
    for (const k of [-1, 0, 1]) ball(head, dark, k * .13, .93, .12, .045, .13, .1).castShadow = false;
    torus(body, gloss('#c8322b', .5), .42, .06, 0, .66, .05).rotation.x = Math.PI / 2 - .1; ball(body, gloss('#f2c13c', .2, .9), 0, .55, .5, .1);
    const tail = new THREE.Group(); tail.position.set(.5, -1, -.45); body.add(tail);
    lathe(tail, main, [[.02, 0], [.11, .1], [.11, .9], [.1, 1.5], [0, 1.62]]); tail.rotation.set(-.3, 0, -.6); extra = tail;
  } else {
    ball(head, main, 0, .36, 0, .72, .46, .56);
    ball(head, light, 0, .22, .16, .62, .28, .44);
    for (const s of [-1, 1]) { ball(head, main, s * .33, .76, .16, .22, .22, .2); big(s * .33, .78, .28, .16, '#ffe9a8'); }
    const mo = torus(head, gloss('#23501f', .6), .4, .018, 0, .42, .24, Math.PI * .74, 24); mo.rotation.set(-.35, 0, Math.PI * 1.13); mo.position.z = .32;
    const cr = gloss('#f2c13c', .25, .9);
    const cg = new THREE.Group(); cg.position.set(0, .8, 0); head.add(cg); extra = cg;
    torus(cg, cr, .18, .035, 0, .04, 0).rotation.x = Math.PI / 2;
    for (let i = 0; i < 6; i++) { const a = i / 6 * 6.283; ball(cg, cr, Math.cos(a) * .18, .13, Math.sin(a) * .18, .035, .1, .035); }
  }

  // arms reach forward and hold the cards
  const arms = [-1, 1].map(s => {
    const g = new THREE.Group(); g.position.set(s * .6, .3, .16); body.add(g);
    const pawAt = V(s * .31, .32, .92).sub(g.position), len = pawAt.length();
    const am = new THREE.Mesh(new THREE.CapsuleGeometry(kind === 'owl' ? .15 : .16, len * .8, 8, 18), kind === 'fox' || kind === 'panda' ? dark : main);
    am.rotation.x = Math.PI / 2; am.position.z = len / 2; am.castShadow = am.receiveShadow = true; g.add(am);
    if (kind === 'owl') am.scale.set(1.5, 1, .8);
    ball(g, kind === 'fox' ? dark : kind === 'panda' ? dark : kind === 'owl' ? dark : light, 0, 0, len, .17, .15, .17);
    const rest = new THREE.Quaternion().setFromUnitVectors(V(0, 0, 1), pawAt.clone().normalize());
    const up = new THREE.Quaternion().setFromUnitVectors(V(0, 0, 1), V(s * .5, 1, .25).normalize());
    g.quaternion.copy(rest);
    return { g, rest, up, s };
  });
  const fan = new THREE.Group(); fan.position.set(0, .56, .98); fan.rotation.x = -.18; body.add(fan);

  const st = { hop: 0, shake: 0, lean: 0, droop: 0, cheer: 0, yaw: 0, pitch: 0, blink: 2 + Math.random() * 3, nod: 0 };
  const seed = Math.random() * 10, tq = new THREE.Quaternion(), tv = V(0, 0, 0), look = V(0, 0, 0);
  return {
    kind, root, head, fan, st,
    headPos(out) { return head.getWorldPosition(out).add(tv.set(0, .55, 0)); },
    fanPos(out) { return fan.getWorldPosition(out); },
    react(k) {
      if (k === 'play') { st.lean = 1; st.hop = Math.max(st.hop, .25); }
      else if (k === 'draw') st.nod = 1;
      else if (k === 'hit') { st.shake = 1; st.droop = 1; }
      else if (k === 'skip') { st.shake = .7; st.droop = .8; }
      else if (k === 'call') st.hop = 1;
      else if (k === 'win') { st.cheer = 6; st.hop = 1; }
      else if (k === 'lose') st.droop = 5;
    },
    // target: world point to look at; active: is it this player's turn
    update(t, dt, target, active, calm) {
      const dk = (k, r) => { st[k] = Math.max(0, st[k] - dt * r); return st[k]; };
      const ch = Math.min(1, dk('cheer', 1)), dr = Math.min(1, dk('droop', .7)), sk = dk('shake', 1.3), ln = dk('lean', 2.4), nd = dk('nod', 1.8);
      if (ch > 0 && st.hop < .1) st.hop = 1;
      const hp = dk('hop', ch > 0 ? 2.2 : 1.8), jump = calm ? 0 : Math.sin(Math.min(1, hp) * Math.PI) * (ch > 0 ? .34 : .16);
      const br = Math.sin(t * 1.7 + seed);
      body.position.y = jump + (active && !calm ? Math.abs(Math.sin(t * 3.2)) * .025 : 0);
      body.scale.set(1 - jump * .12, 1 + br * .008 + jump * .2, 1 - jump * .12);
      body.rotation.x = Math.sin(ln * Math.PI) * .16 + dr * .07;
      look.copy(target); head.parent.worldToLocal(look).sub(head.position);
      const yaw = THREE.MathUtils.clamp(Math.atan2(look.x, look.z), -1, 1) + Math.sin(t * .6 + seed) * .06;
      const pit = THREE.MathUtils.clamp(-Math.atan2(look.y - .4, Math.hypot(look.x, look.z)), -.4, .5);
      st.yaw = damp(st.yaw, yaw, 4.5, dt); st.pitch = damp(st.pitch, pit * .75, 4.5, dt);
      head.rotation.set(st.pitch + dr * .3 + Math.sin(nd * Math.PI) * .22 - ch * .22, st.yaw + (calm ? 0 : Math.sin(t * 34) * sk * .22), Math.sin(t * .9 + seed) * .035 + (active ? Math.sin(t * 1.5) * .05 : 0));
      st.blink -= dt; if (st.blink < -.13) st.blink = 1.8 + Math.random() * 4;
      const open = st.blink < 0 ? .08 : 1 - dr * .45;
      for (const e of eyes) e.scale.y = open;
      for (const p of pupils) { p.position.x = damp(p.position.x, THREE.MathUtils.clamp(yaw - st.yaw, -.5, .5) * .12, 9, dt); }
      for (const a of arms) a.g.quaternion.slerpQuaternions(a.rest, a.up, ch * (.85 + .15 * Math.sin(t * 13 + a.s)));
      fan.position.z = .98 + Math.sin(ln * Math.PI) * .3; fan.position.y = .56 - ch * .4;
      if (extra) { if (kind === 'fox' || kind === 'katze') extra.rotation.z = -.62 + Math.sin(t * (active ? 4.4 : 1.6) + seed) * (active ? .2 : .1); else if (kind === 'hase') extra.rotation.z = -.34 + Math.sin(t * 1.3) * .05 - dr * .5; else extra.position.x = Math.sin(t * 2) * .012; }
      return tq;
    },
    // where the head is, for portraits
    headBox() { root.updateMatrixWorld(true); return new THREE.Box3().setFromObject(head); },
    dispose() { root.removeFromParent(); root.traverse(o => { if (o.geometry && o.geometry !== BALL) o.geometry.dispose(); }); },
  };
}
