// Card art (painted once per face into a canvas) and the bendable card geometry.
import * as THREE from 'three';

export const HEX = { r: '#e63b2e', y: '#f8c21c', t: '#25a650', v: '#2e6fdb', w: '#2a1531' };
export const COLS = ['r', 'y', 't', 'v'];
export const CARD_T = 0.012;
// the lamp above the table is bright; cards lying there are toned down so their colours stay true
export const TABLE_K = .4;
const FONT = '"Fredoka","Trebuchet MS",sans-serif';

const mix = (a, b, k) => '#' + new THREE.Color(a).lerp(new THREE.Color(b), k).getHexString();

export function canvas(w, h) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  return [c, c.getContext('2d')];
}
function rr(g, x, y, w, h, r) { g.beginPath(); g.roundRect(x, y, w, h, r); }
function poly(g, pts, x, y, s) {
  g.beginPath();
  pts.forEach(([a, b], i) => i ? g.lineTo(x + a * s, y + b * s) : g.moveTo(x + a * s, y + b * s));
  g.closePath();
}
// Every colour has its own shape, so colours can be told apart without seeing them
export function shape(g, k, x, y, s) {
  g.lineJoin = 'round';
  if (k === 'r') { g.beginPath(); g.arc(x, y, s, 0, 7); }
  else if (k === 'y') poly(g, [[0, -1.08], [1.08, .82], [-1.08, .82]], x, y, s);
  else if (k === 't') poly(g, [[0, -1.15], [1.05, 0], [0, 1.15], [-1.05, 0]], x, y, s);
  else poly(g, [[0, -1.1], [.95, -.55], [.95, .55], [0, 1.1], [-.95, .55], [-.95, -.55]], x, y, s);
}

// A symbol with a short extruded edge, so it looks like it stands on the card
function glyph(g, v, x, y, size, edge, depth) {
  g.save();
  g.translate(x, y);
  g.lineCap = g.lineJoin = 'round';
  const txt = v === 'd2' ? '+2' : v === 'w4' ? '+4' : v;
  const isText = !['skip', 'rev', 'wild'].includes(v);
  let draw;
  if (isText) {
    const fs = txt.length > 1 ? size * .84 : size;
    g.font = `700 ${fs}px ${FONT}`;
    g.textAlign = 'center';
    const m = g.measureText(txt), by = (m.actualBoundingBoxAscent - m.actualBoundingBoxDescent) / 2;
    draw = (col, o, wide) => {
      if (wide) { g.strokeStyle = col; g.lineWidth = wide; g.strokeText(txt, 0, by + o); }
      g.fillStyle = col; g.fillText(txt, 0, by + o);
    };
  } else {
    const s = size / 44;
    draw = (col, o, wide) => {
      g.save(); g.translate(0, o); g.scale(s, s);
      g.strokeStyle = g.fillStyle = col;
      g.lineWidth = 6.4 + (wide || 0) / s;
      g.beginPath();
      if (v === 'skip') { g.arc(0, 0, 15, 0, 7); g.moveTo(-10, 10); g.lineTo(10, -10); }
      else if (v === 'rev') {
        g.moveTo(-15, -7); g.lineTo(11, -7); g.moveTo(4, -14); g.lineTo(12, -7); g.lineTo(4, 0);
        g.moveTo(15, 8); g.lineTo(-11, 8); g.moveTo(-4, 1); g.lineTo(-12, 8); g.lineTo(-4, 15);
      } else {
        for (let i = 0; i < 10; i++) {
          const a = -Math.PI / 2 + i * Math.PI / 5, r = i % 2 ? 8.4 : 18;
          i ? g.lineTo(Math.cos(a) * r, Math.sin(a) * r) : g.moveTo(Math.cos(a) * r, Math.sin(a) * r);
        }
        g.closePath(); g.lineWidth = 3 + (wide || 0) / s; g.fill();
      }
      g.stroke(); g.restore();
    };
  }
  const w = size * .07;
  g.shadowColor = 'rgba(0,0,0,.45)'; g.shadowBlur = depth * 5; g.shadowOffsetY = depth * 4;
  draw(edge, depth, w);
  g.shadowColor = 'transparent';
  for (let i = 6; i >= 0; i--) draw(edge, depth * i / 6, w);
  const gr = g.createLinearGradient(0, -size * .4, 0, size * .4);
  gr.addColorStop(0, '#ffffff'); gr.addColorStop(1, '#ffe8cf');
  draw(gr, 0, 0);
  g.restore();
}

export function paintFace(c, W) {
  const [cv, g] = canvas(W, W * 1.5);
  g.scale(W / 100, W / 100);
  g.fillStyle = '#fffaf0'; g.fillRect(0, 0, 100, 150);
  g.save();
  rr(g, 4.6, 4.6, 90.8, 140.8, 8.5); g.clip();
  if (c.c === 'w') {
    let gr = g.createLinearGradient(0, 0, 60, 150);
    gr.addColorStop(0, '#5a2a78'); gr.addColorStop(.5, '#2b1140'); gr.addColorStop(1, '#130718');
    g.fillStyle = gr; g.fillRect(0, 0, 100, 150);
    let s = 7; const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;
    for (let i = 0; i < 90; i++) { g.fillStyle = `rgba(255,240,220,${.15 + rnd() * .7})`; g.beginPath(); g.arc(rnd() * 100, rnd() * 150, .2 + rnd() * .6, 0, 7); g.fill(); }
    const cg = g.createConicGradient(-Math.PI / 4, 50, 75);
    ['r', 'y', 'v', 't', 'r'].forEach((k, i) => cg.addColorStop(i / 4, HEX[k]));
    g.globalAlpha = .5; g.strokeStyle = cg; g.lineWidth = 3; g.beginPath(); g.arc(50, 75, 40, 0, 7); g.stroke();
    g.globalAlpha = .16; g.lineWidth = 12; g.stroke(); g.globalAlpha = 1;
    for (const [k, x, y] of [['r', 30, 50], ['y', 70, 50], ['t', 30, 101], ['v', 70, 101]]) {
      const rg = g.createRadialGradient(x - 4, y - 6, 1, x, y, 19);
      rg.addColorStop(0, mix(HEX[k], '#ffffff', .45)); rg.addColorStop(.6, HEX[k]); rg.addColorStop(1, mix(HEX[k], '#000000', .25));
      g.shadowColor = HEX[k]; g.shadowBlur = W * .06;
      shape(g, k, x, y, 15.5); g.fillStyle = rg; g.fill();
      g.shadowColor = 'transparent';
      g.strokeStyle = 'rgba(255,255,255,.75)'; g.lineWidth = 1.3; g.stroke();
    }
    glyph(g, c.v, 50, 75, c.v === 'w4' ? 42 : 46, '#8a4a10', 2.4);
  } else {
    const base = HEX[c.c], gr = g.createRadialGradient(32, 26, 4, 50, 75, 105);
    gr.addColorStop(0, mix(base, '#ffffff', .3)); gr.addColorStop(.45, base); gr.addColorStop(1, mix(base, '#1a0610', .42));
    g.fillStyle = gr; g.fillRect(0, 0, 100, 150);
    g.fillStyle = 'rgba(255,255,255,.085)';
    for (let r = 0; r < 14; r++) for (let q = 0; q < 9; q++) { shape(g, c.c, q * 13 + (r % 2 ? 6.5 : 0), r * 12 - 2, 3.4); g.fill(); }
    // the colour's shape as a raised medallion behind the number
    g.save();
    g.shadowColor = 'rgba(0,0,0,.35)'; g.shadowBlur = W * .05; g.shadowOffsetY = W * .012;
    const my = c.c === 'y' ? 80 : 75;
    shape(g, c.c, 50, my, 37);
    const mg = g.createLinearGradient(0, 35, 0, 115);
    mg.addColorStop(0, mix(base, '#ffffff', .34)); mg.addColorStop(1, mix(base, '#1a0610', .14));
    g.fillStyle = mg; g.fill(); g.restore();
    shape(g, c.c, 50, my, 37); g.strokeStyle = 'rgba(255,255,255,.55)'; g.lineWidth = 1.4; g.stroke();
    shape(g, c.c, 50, my, 32.5); g.strokeStyle = 'rgba(255,255,255,.22)'; g.lineWidth = .8; g.stroke();
    const edge = mix(base, '#14040c', .62);
    glyph(g, c.v, 50, c.letter ? 76 : 76, c.letter ? 66 : 62, edge, 3);
    if (!c.letter) for (const f of [0, 1]) {
      g.save();
      if (f) { g.translate(100, 150); g.rotate(Math.PI); }
      glyph(g, c.v, 16.5, 19, 20, edge, 1);
      shape(g, c.c, 16.5, 34, 3.6); g.fillStyle = 'rgba(255,255,255,.9)'; g.fill();
      g.restore();
    }
  }
  if (c.c === 'w') for (const f of [0, 1]) {
    g.save();
    if (f) { g.translate(100, 150); g.rotate(Math.PI); }
    glyph(g, c.v, 16, 18, c.v === 'w4' ? 19 : 17, '#8a4a10', 1);
    g.restore();
  }
  // soft light across the upper half, like varnish
  const sh = g.createLinearGradient(0, 0, 70, 110);
  sh.addColorStop(0, 'rgba(255,255,255,.2)'); sh.addColorStop(.42, 'rgba(255,255,255,.05)'); sh.addColorStop(.43, 'rgba(255,255,255,0)');
  g.fillStyle = sh; g.fillRect(0, 0, 100, 150);
  g.restore();
  rr(g, 4.6, 4.6, 90.8, 140.8, 8.5); g.strokeStyle = 'rgba(60,20,30,.28)'; g.lineWidth = .7; g.stroke();
  return cv;
}

// Card backs. The first is always there, the others are rewards for collected stars.
const BACKS = {
  konfetti: { g: ['#6b3480', '#3a1d44', '#1d0b24'], line: 'rgba(255,214,140,.65)' },
  wald: { g: ['#2f8f8a', '#123c55', '#081a33'], line: 'rgba(190,240,215,.6)' },
  honig: { g: ['#ffd25a', '#e08a17', '#8a3f0a'], line: 'rgba(255,248,214,.85)' },
  eis: { g: ['#e4f6ff', '#6fb4e8', '#27549c'], line: 'rgba(255,255,255,.9)' },
  gold: { g: ['#fff0b0', '#d9a02c', '#7a4a0c'], line: 'rgba(90,40,4,.65)' },
};
export function paintBack(W, kind = 'konfetti') {
  const B = BACKS[kind] || BACKS.konfetti, [cv, g] = canvas(W, W * 1.5);
  g.scale(W / 100, W / 100);
  g.fillStyle = '#fffaf0'; g.fillRect(0, 0, 100, 150);
  g.save(); rr(g, 4.6, 4.6, 90.8, 140.8, 8.5); g.clip();
  const gr = g.createRadialGradient(50, 75, 6, 50, 75, 95);
  B.g.forEach((k, n) => gr.addColorStop([0, .6, 1][n], k));
  g.fillStyle = gr; g.fillRect(0, 0, 100, 150);
  const rnd = (n => () => (n = (n * 16807) % 2147483647) / 2147483647)(77);
  if (kind === 'wald') {
    for (let n = 0; n < 60; n++) { g.fillStyle = `rgba(255,250,220,${.25 + rnd() * .6})`; g.beginPath(); g.arc(rnd() * 100, rnd() * 95, .35 + rnd() * .6, 0, 7); g.fill(); }
    g.fillStyle = '#fff3cf'; g.beginPath(); g.arc(72, 28, 9, 0, 7); g.fill(); g.fillStyle = '#123c55'; g.beginPath(); g.arc(67.5, 25.5, 7.6, 0, 7); g.fill();
    [['#1c5a63', 104, 30, 9], ['#123f4c', 118, 34, 7], ['#0a2632', 134, 36, 6]].forEach(([col, y, h, n]) => {
      g.fillStyle = col;
      for (let q = -1; q <= n; q++) { const x = (q + rnd() * .5) * 100 / n + 4, k = h * (.75 + rnd() * .5); for (let a = 0; a < 3; a++) { const w = k * (.2 + a * .09), t = y - k + a * k * .26; g.beginPath(); g.moveTo(x, t); g.lineTo(x + w, t + k * .46); g.lineTo(x - w, t + k * .46); g.fill(); } }
      g.fillRect(0, y - 1, 100, 60);
    });
  } else if (kind === 'honig') {
    const s = 7.4;
    for (let r = -1; r < 15; r++) for (let q = -1; q < 9; q++) {
      const x = (q + (r % 2 ? .5 : 0)) * s * 1.78, y = r * s * 1.54;
      g.beginPath(); for (let a = 0; a < 6; a++) g.lineTo(x + Math.sin(a * Math.PI / 3) * s * .92, y + Math.cos(a * Math.PI / 3) * s * .92); g.closePath();
      g.fillStyle = `rgba(255,${200 + rnd() * 50 | 0},90,${.12 + rnd() * .5})`; g.fill(); g.strokeStyle = 'rgba(120,50,0,.4)'; g.lineWidth = .7; g.stroke();
    }
  } else if (kind === 'eis') {
    g.lineCap = 'round';
    for (const [x, y, r] of [[22, 24, 13], [77, 32, 9], [50, 14, 5], [14, 62, 6], [87, 66, 8], [20, 104, 9], [79, 122, 14], [47, 132, 7], [55, 106, 5], [88, 95, 4], [40, 36, 4]]) {
      g.strokeStyle = 'rgba(255,255,255,.85)'; g.lineWidth = r * .1;
      for (let a = 0; a < 6; a++) { g.save(); g.translate(x, y); g.rotate(a * Math.PI / 3 + r); g.beginPath(); g.moveTo(0, 0); g.lineTo(0, r); for (const k of [.45, .72]) { g.moveTo(-r * .24, r * (k + .2)); g.lineTo(0, r * k); g.lineTo(r * .24, r * (k + .2)); } g.stroke(); g.restore(); }
    }
  } else if (kind === 'gold') {
    g.save(); g.translate(50, 75);
    for (let a = 0; a < 32; a++) { g.rotate(Math.PI / 16); g.fillStyle = a % 2 ? 'rgba(255,248,205,.5)' : 'rgba(120,66,8,.16)'; g.beginPath(); g.moveTo(0, 0); g.lineTo(-9.8, 100); g.lineTo(9.8, 100); g.fill(); }
    g.restore();
    for (const [x, y] of [[20, 24], [80, 24], [20, 126], [80, 126]]) { g.beginPath(); for (let a = 0; a < 10; a++) { const r = a % 2 ? 3.2 : 7.4; g.lineTo(x + Math.sin(a * Math.PI / 5) * r, y - Math.cos(a * Math.PI / 5) * r); } g.closePath(); g.fillStyle = '#fffbe2'; g.fill(); g.strokeStyle = 'rgba(110,56,4,.6)'; g.lineWidth = .8; g.stroke(); }
  } else {
    for (let r = 0; r < 14; r++) for (let q = 0; q < 9; q++) {
      const k = COLS[(r + q * 2 + (r >> 1)) % 4];
      shape(g, k, q * 12.5 + (r % 2 ? 6.25 : 0), r * 11.5, 2.7);
      g.fillStyle = mix(HEX[k], '#3a1d44', .38); g.globalAlpha = .75; g.fill();
    }
  }
  g.globalAlpha = 1; g.restore();
  rr(g, 10, 10, 80, 130, 6); g.strokeStyle = B.line; g.lineWidth = 1; g.stroke();
  // four stripes with the K
  g.save(); g.translate(50, 75); g.rotate(-.32);
  g.shadowColor = 'rgba(0,0,0,.55)'; g.shadowBlur = W * .05; g.shadowOffsetY = W * .01;
  rr(g, -33, -24, 66, 48, 9); g.fillStyle = '#fffaf0'; g.fill(); g.shadowColor = 'transparent';
  rr(g, -31, -22, 62, 44, 7.5); g.clip();
  COLS.forEach((k, i) => { g.fillStyle = HEX[k]; g.fillRect(-31, -22 + i * 11, 62, 11.4); });
  g.restore();
  glyph(g, 'K', 50, 75, 44, '#2a1531', 2.6);
  return cv;
}

// A rounded card as a fine grid (so it can bend), with front, back and paper edge as three groups.
// Morph target 0 is the same card curled lengthways; its influence is the bend.
export function cardGeometry() {
  const w = 1, h = 1.5, r = .095, t = CARD_T, NX = 6, R = 1.35;
  const rows = [];
  for (let i = 0; i <= 5; i++) { const a = i / 5 * Math.PI / 2; rows.push([-h / 2 + r * (1 - Math.cos(a)), w / 2 - r + r * Math.sin(a)]); }
  for (let i = 1; i < 8; i++) rows.push([-h / 2 + r + (h - 2 * r) * i / 8, w / 2]);
  for (let i = 5; i >= 0; i--) { const a = i / 5 * Math.PI / 2; rows.push([h / 2 - r * (1 - Math.cos(a)), w / 2 - r + r * Math.sin(a)]); }
  const pos = [], nor = [], uv = [], idx = [], groups = [];
  const face = (z, n) => {
    const b = pos.length / 3, s = idx.length;
    for (const [y, hw] of rows) for (let j = 0; j <= NX; j++) {
      const x = hw * (-1 + 2 * j / NX);
      pos.push(x, y, z); nor.push(0, 0, n);
      uv.push(n > 0 ? x / w + .5 : .5 - x / w, y / h + .5);
    }
    for (let i = 0; i < rows.length - 1; i++) for (let j = 0; j < NX; j++) {
      const a = b + i * (NX + 1) + j, c = a + NX + 1;
      n > 0 ? idx.push(a, a + 1, c, a + 1, c + 1, c) : idx.push(a, c, a + 1, a + 1, c, c + 1);
    }
    groups.push([s, idx.length - s]);
  };
  face(t / 2, 1); face(-t / 2, -1);
  const edge = [...rows.map(([y, x]) => [x, y]), ...[...rows].reverse().map(([y, x]) => [-x, y])];
  const b = pos.length / 3, s = idx.length, n = edge.length;
  for (let i = 0; i <= n; i++) {
    const p = edge[i % n], a = edge[(i - 1 + n) % n], c = edge[(i + 1) % n];
    let nx = c[1] - a[1], ny = -(c[0] - a[0]); const l = Math.hypot(nx, ny) || 1; nx /= l; ny /= l;
    pos.push(p[0], p[1], t / 2, p[0], p[1], -t / 2); nor.push(nx, ny, 0, nx, ny, 0); uv.push(i / n * 8, 1, i / n * 8, 0);
  }
  for (let i = 0; i < n; i++) { const a = b + i * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
  groups.push([s, idx.length - s]);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  groups.forEach(([a, c], i) => g.addGroup(a, c, i));
  const mp = [], mn = [];
  for (let i = 0; i < pos.length; i += 3) {
    const f = pos[i + 1] / R, sf = Math.sin(f), cf = Math.cos(f), q = R - pos[i + 2];
    mp.push(pos[i], q * sf, R - q * cf);
    mn.push(nor[i], nor[i + 1] * cf - nor[i + 2] * sf, nor[i + 1] * sf + nor[i + 2] * cf);
  }
  g.morphAttributes.position = [new THREE.Float32BufferAttribute(mp, 3)];
  g.morphAttributes.normal = [new THREE.Float32BufferAttribute(mn, 3)];
  g.computeBoundingSphere(); g.boundingSphere.radius *= 1.1;
  return g;
}

export class CardFactory {
  constructor(hi, aniso) {
    this.hi = hi; this.w = hi ? 420 : 280; this.aniso = aniso;
    this.geo = cardGeometry(); this.tex = new Map(); this.free = [];
    this.backTex = this.texture(paintBack(this.w));
    this.back = this.material(this.backTex, false); this.back.color.setScalar(.62);
    this.side = new THREE.MeshStandardMaterial({ color: '#f3e6d2', roughness: .9, emissive: '#f3e6d2', emissiveIntensity: .16 });
  }
  texture(cv) {
    const t = new THREE.CanvasTexture(cv);
    t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = this.aniso;
    return t;
  }
  material(map, wild) {
    const o = { map, roughness: .6, emissive: '#ffffff', emissiveMap: map, emissiveIntensity: .1, envMapIntensity: .3 };
    if (!this.hi) return new THREE.MeshStandardMaterial(o);
    return new THREE.MeshPhysicalMaterial({ ...o, clearcoat: .28, clearcoatRoughness: .3, ...(wild ? { iridescence: 1, iridescenceIOR: 1.7, iridescenceThicknessRange: [180, 520], metalness: .25, roughness: .35, clearcoat: .5, envMapIntensity: .6 } : {}) });
  }
  // Another card back for every card at once
  setBack(kind) {
    if (kind === this.kind) return; this.kind = kind;
    const old = this.backTex, m = this.back; this.backTex = this.texture(paintBack(this.w, kind));
    m.map = m.emissiveMap = this.backTex; m.metalness = kind === 'gold' ? .55 : 0; m.roughness = kind === 'gold' ? .34 : .6; m.envMapIntensity = kind === 'gold' ? 1.1 : .3;
    m.color.setScalar(kind === 'eis' ? .52 : kind === 'gold' ? .85 : kind === 'honig' ? .56 : .62); m.needsUpdate = true; setTimeout(() => old.dispose(), 500);
  }
  faceTex(c) {
    const k = c.c + c.v + (c.letter ? 'L' : '');
    let t = this.tex.get(k);
    if (!t) this.tex.set(k, t = this.texture(paintFace(c, this.w)));
    return t;
  }
  // A wild card carries a second face in the wished colour; k (0..1) lets it spread from the middle.
  wishable(mat) {
    const u = mat.userData.wish = { map2: { value: this.backTex }, wk: { value: 0 } };
    mat.onBeforeCompile = s => {
      Object.assign(s.uniforms, u);
      s.fragmentShader = s.fragmentShader
        .replace('void main() {', 'uniform sampler2D map2;uniform float wk;\nvoid main() {')
        .replace('#include <map_fragment>', `#include <map_fragment>
          float wd=length((vMapUv-.5)*vec2(1.,1.5))-wk*1.02,wm=(1.-smoothstep(-.025,.025,wd))*step(.001,wk);
          vec3 wc=texture2D(map2,vMapUv).rgb;diffuseColor.rgb=diffuse*mix(sampledDiffuseColor.rgb,wc,wm);`)
        .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
          totalEmissiveRadiance=emissive*mix(emissiveColor.rgb,wc,wm)+(wc*1.6+.5)*smoothstep(.09,0.,abs(wd))*step(.001,wk)*(1.-smoothstep(.75,.95,wk));`);
    };
    mat.customProgramCacheKey = () => 'wish';
  }
  // Shows the wild card m in colour col, spread to k
  tint(m, col, k) {
    const f = m.userData.front, u = f?.userData.wish; if (!u) return;
    u.map2.value = this.faceTex({ c: col, v: m.userData.c.v }); u.wk.value = k;
    if (f.iridescence !== undefined) { f.iridescence = 1 - .97 * k; f.metalness = .25 * (1 - k); f.roughness = .35 + .25 * k; }
  }
  // c = null makes a card whose front nobody may know
  make(c) {
    const front = c ? this.material(this.faceTex(c), c.c === 'w') : this.back;
    const m = new THREE.Mesh(this.geo, [front, this.back, this.side]);
    m.morphTargetInfluences = [0];
    m.castShadow = true; m.receiveShadow = true;
    if (c) { front.color.setScalar(TABLE_K); front.emissiveIntensity = .14; }
    m.userData = { c, front: c ? front : null, dim: 0, lit: 0 };
    if (c && c.c === 'w') { this.wishable(front); if (c.col) this.tint(m, c.col, 1); }
    return m;
  }
  drop(m) { m.removeFromParent(); m.userData.front?.dispose(); }
}
