// The opening: every drawing is a panel on one big comic page. Each shot starts close
// on a detail and pulls back to the whole drawing.
import * as THREE from 'three';
import { clamp, lerp, smooth } from './spline.js';
import { roomVert, panelFrag, wordFrag } from './shaders.js';

const PW = 16, PH = 9, GAP = .75;
// focus = detail (0..1 from top left), z0 = how close the shot starts
export const SHOTS = [
  { id: 'me',         col: 1, row: 1, at: .45,  focus: [.50, .41], z0: 4.6, roll: .05 },
  { id: 'headphones', col: 0, row: 1, at: 1.35, focus: [.615, .47], z0: 4.2, roll: -.05 },
  { id: 'typing',     col: 0, row: 0, at: 2.55, focus: [.30, .50], z0: 3.8, roll: .06, word: { t: 'CLACK!', x: .25, y: .16, s: 7.4, r: .13 } },
  { id: 'can',        col: 1, row: 0, at: 3.80, focus: [.47, .20], z0: 3.8, roll: -.05, word: { t: 'THUD!', x: .215, y: .76, s: 7.0, r: .10 } },
  { id: 'cables',     col: 2, row: 0, at: 5.00, focus: [.50, .48], z0: 4.4, roll: .05, word: { t: 'ZAP!', x: .20, y: .17, s: 6.4, r: .14 } },
  { id: 'key',        col: 2, row: 1, at: 6.20, focus: [.49, .68], z0: 4.2, roll: -.05, word: { t: 'SHIP!', x: .20, y: .22, s: 6.8, r: .10 } },
  { id: 'eyes',       col: 1, row: 2, at: 7.45, focus: [.277, .53], z0: 5.4, roll: .03 },
];
export const MELT = .62;          // length of each golden melt
export const COMIC_END = 8.55;    // eyes start melting into the monitor shot
const FOV = 34;

function wordTexture(text) {
  const c = document.createElement('canvas'); c.width = 1400; c.height = 640;
  const g = c.getContext('2d'); g.textAlign = 'left'; g.textBaseline = 'middle'; g.lineJoin = 'round';
  g.font = '380px Bangers'; const L = [...text], ws = L.map(l => g.measureText(l).width - 2), W = ws.reduce((a, b) => a + b, 0);
  const k = Math.min(1, 1180 / W); g.translate(700, 330); g.scale(k, k);
  const each = (fn) => { let x = -W / 2; L.forEach((l, i) => { g.save(); g.translate(x + ws[i] / 2, (i % 2 ? 1 : -1) * 13); g.rotate((i % 2 ? 1 : -1) * .035); const s = 1 + .1 * Math.cos((i / (L.length - 1) - .5) * 5); g.scale(s, s); fn(l, -ws[i] / 2); g.restore(); x += ws[i]; }); };
  for (let d = 30; d >= 0; d -= 2) each((l, x) => { g.strokeStyle = '#120404'; g.lineWidth = 46; g.strokeText(l, x + d, d); });
  for (let d = 26; d > 0; d -= 1) each((l, x) => { g.fillStyle = g.strokeStyle = '#D4121A'; g.lineWidth = 12; g.strokeText(l, x + d, d); });
  each((l, x) => { g.strokeStyle = '#120404'; g.lineWidth = 24; g.strokeText(l, x, 0); });
  each((l, x) => { const h = g.createLinearGradient(0, -170, 0, 170); h.addColorStop(0, '#FFF27A'); h.addColorStop(.5, '#FFD21A'); h.addColorStop(1, '#FFB300'); g.fillStyle = h; g.fillText(l, x, 0); });
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; t.premultiplyAlpha = true; return t;
}

export class Comic {
  constructor(tex, phone = false) {
    this.fit = phone ? .40 : .80; // phones crop in on the middle of each drawing
    this.scene = new THREE.Scene(); this.scene.background = new THREE.Color('#efe3cb');
    this.cam = new THREE.PerspectiveCamera(FOV, 1.6, .1, 200);
    const plane = new THREE.PlaneGeometry(1, 1), ink = new THREE.MeshBasicMaterial({ color: '#0d0605' });
    this.shots = SHOTS.map((s0) => {
      const s = phone && s0.word ? { ...s0, word: { ...s0.word, x: .5, y: s0.id === 'can' ? .93 : .06, s: s0.word.s * 1.05 } } : s0;
      const x = (s.col - 1) * (PW + GAP), y = (1 - s.row) * (PH + GAP);
      const back = new THREE.Mesh(plane, ink); back.scale.set(PW + .26, PH + .26, 1); back.position.set(x, y, -.02);
      const m = new THREE.ShaderMaterial({ vertexShader: roomVert, fragmentShader: panelFrag, uniforms: { uMap: { value: tex[s.id] }, uCellA: { value: new THREE.Vector4(0, 0, 1, 1) }, uCellB: { value: new THREE.Vector4(0, 0, 1, 1) }, uMixAB: { value: 0 } } });
      const p = new THREE.Mesh(plane, m); p.scale.set(PW, PH, 1); p.position.set(x, y, 0);
      this.scene.add(back, p);
      let word;
      if (s.word) {
        word = new THREE.Mesh(plane, new THREE.ShaderMaterial({ vertexShader: roomVert, fragmentShader: wordFrag, transparent: true, depthWrite: false, depthTest: false, premultipliedAlpha: true, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, uniforms: { uMap: { value: wordTexture(s.word.t) }, uA: { value: 1 } } }));
        word.position.set(x + (s.word.x - .5) * PW, y + (.5 - s.word.y) * PH, .5); word.renderOrder = 5; this.scene.add(word);
      }
      return { ...s, x, y, mat: m, word: s.word, mesh: word };
    });
  }
  // zoom is an exponential pull-back that always keeps a little speed
  zoomAt(s, t) { const u = Math.max(t - s.at + MELT / 2, 0); return (1 + (s.z0 - 1) * Math.exp(-u * 2.7)) * Math.exp(-u * .035) * this.fit; }
  aim(i, t, aspect) {
    const s = this.shots[i], z = this.zoomAt(s, t), k = clamp((1 / z - 1 / s.z0) / (1 / this.fit - .05 - 1 / s.z0), 0, 1);
    const halfW = PH / 2 * aspect / z, lim = Math.max(PW / 2 - halfW, 0);
    const fx = clamp((s.focus[0] - .5) * PW, -lim, lim), fy = (.5 - s.focus[1]) * PH;
    const D = PH / 2 / Math.tan(FOV * Math.PI / 360) / z, c = this.cam; c.aspect = aspect; c.near = D * .05; c.far = D * 4; c.updateProjectionMatrix();
    const e = 1 - k;
    c.position.set(s.x + fx * e + e * .5 * Math.sign(s.roll), s.y + fy * e - e * .35, D); c.rotation.set(e * .05, e * .06 * Math.sign(s.roll), s.roll * e);
    // sound word lands with a punch
    if (s.mesh) {
      const u = t - s.at - .16, a = clamp(u / .11), pop = a < 1 ? lerp(2.3, .92, a * a) : 1 + Math.exp(-(u - .11) * 9) * -.08 * Math.cos((u - .11) * 26);
      s.mesh.scale.set(s.word.s * pop, s.word.s * pop * 640 / 1400, 1); s.mesh.rotation.z = s.word.r + (1 - a) * .25; s.mesh.material.uniforms.uA.value = clamp(u / .07); s.mesh.visible = u > 0;
    }
    if (s.id === 'typing') { // the 8 best frames, a little cross-blend so it flows
      const f = Math.max(0, (t - s.at + MELT / 2) * 9), a = Math.floor(f) % 8, cell = (n, v) => v.set((n % 2) * .5 + .001, 1 - (Math.floor(n / 2) + 1) * .25 + .001, .498, .248), u = s.mat.uniforms;
      cell(a, u.uCellA.value); cell((a + 1) % 8, u.uCellB.value); u.uMixAB.value = smooth(.55, 1, f % 1);
    }
    return c;
  }
  // which shot(s) are on screen, and how far the melt is
  state(t) {
    let i = 0; while (i < this.shots.length - 1 && t >= this.shots[i + 1].at - MELT / 2) i++;
    if (i === 0) return { a: 0, b: -1, p: 0 };
    const p = clamp((t - this.shots[i].at + MELT / 2) / MELT);
    return p < 1 ? { a: i - 1, b: i, p } : { a: i, b: -1, p: 0 };
  }
}
