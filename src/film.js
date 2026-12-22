// The whole film is one function of time: seek(t) places everything, render() draws it.
import * as THREE from 'three';
import { Reflector } from 'three/examples/jsm/objects/Reflector.js';
import { cubicSpline, clamp, lerp, smooth, smoother } from './spline.js';
import { CAP, layout, solidLetter, plateWithName } from './letters.js';
import { Comic, COMIC_END, MELT } from './comic.js';
import * as S from './shaders.js';

const FOV = 50, TAN = Math.tan(FOV * Math.PI / 360), DEPTH = 4, BORDER = .9;
const FLY = 10.2;                              // length of the single camera flight
export const T = { fly: COMIC_END - MELT / 2 };
T.glass = T.fly + 2.9;                          // through the monitor glass (2.6 s after the melt clears)
T.land = T.fly + FLY; T.walk = T.land + 1.0;
const LOGO_S = .95;                             // VICKY plate -> corner logo (s)
const V0 = .4;                                  // walk clip starts here (s)

const ROOM = { w: 3.62 }; ROOM.h = ROOM.w * 9 / 16;
const SCREEN_CY = .4735;                        // screen centre, from the top of the drawing
const Z_SCREEN = -2.32, Z0 = Z_SCREEN - (.5 - SCREEN_CY) * ROOM.h;

const uni = (v) => ({ value: v });
const premul = { transparent: true, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor };

export class Film {
  constructor(renderer, tex, video, path, phone = false) {
    Object.assign(this, { r: renderer, tex, video, path, phone });
    this.mouse = new THREE.Vector2(0, .3); this.mouseS = new THREE.Vector2(0, .3); this.mouseOn = 0; this.live = true;
    this.comic = new Comic(tex, this.phone); this.build(); this.passes(); this.resize();
  }

  build() {
    const scene = this.scene = new THREE.Scene(); scene.background = new THREE.Color(0);
    this.cam = new THREE.PerspectiveCamera(FOV, 1.6, .02, 400); this.cam.layers.enable(2);
    // --- metal
    const mu = this.metalU = { uBrush: uni(this.brush()), uSweep: uni(new THREE.Vector3(-90, 8, 16)), uSweepAmt: uni(0), uMouse: uni(new THREE.Vector3(0, 0, 14)), uMouseAmt: uni(0), uLight: uni(1), uShadowPass: uni(0) };
    const metal = this.metal = new THREE.ShaderMaterial({ vertexShader: S.metalVert, fragmentShader: S.metalFrag, uniforms: mu, side: THREE.DoubleSide });
    const plateMat = metal.clone(); plateMat.uniforms = mu; plateMat.side = THREE.FrontSide;
    // --- name plate
    this.nameLay = layout('VICKY', { gap: .8, kern: { KY: -.25 } });
    const { geo, walls, panels } = plateWithName(this.nameLay, { border: BORDER, depth: DEPTH });
    this.panels = panels; this.plate = new THREE.Group(); this.plateMesh = new THREE.Mesh(geo, plateMat);
    const swaps = panels.map(() => new THREE.Vector3());
    this.wallU = { uPics: uni(this.tex.walls), uTime: uni(0), uRise: uni(0), uFar: uni(1), uGold: uni(1), uFarY: uni(CAP), uRedden: uni(0), uFlat: uni(0), uCor: uni(1), uPanel: uni(swaps) };
    this.walls = new THREE.Mesh(walls, new THREE.ShaderMaterial({ vertexShader: S.wallVert, fragmentShader: S.wallFrag, uniforms: this.wallU, defines: { PANELS: panels.length } }));
    this.plate.add(this.plateMesh, this.walls); scene.add(this.plate);
    // --- PORTFOLIO + job title, one mesh per letter, each on its own hinge
    const row = (text, opt, depth) => { const l = layout(text, opt); return { ...l, items: l.letters.map(L => { const pivot = new THREE.Group(), m = new THREE.Mesh(solidLetter(L, depth), metal); pivot.add(m); scene.add(pivot); return { L, pivot, m }; }) }; };
    this.port = row('PORTFOLIO', { sx: .84, gap: .68, kern: { RT: -.2, TF: -.05, LI: .12, IO: .12, OL: .06 } }, 1.15);
    this.job = [row('VIDEO', { sx: .94, gap: .78 }, 1.05), row('EDITOR', { sx: .94, gap: .78, kern: { TO: -.15 } }, 1.05)];
    const gap = 1.35, plateW = this.nameLay.width + BORDER * 2; this.plateW = plateW;
    // phones stack the name over PORTFOLIO; desktop keeps them side by side
    const s = this.stack = this.phone; this.titleW = s ? Math.max(plateW, this.port.width) : plateW + gap + this.port.width;
    this.plateX = (s ? -plateW / 2 : -this.titleW / 2) + BORDER; this.portX = s ? -this.port.width / 2 : -this.titleW / 2 + plateW + gap;
    this.y0 = s ? 1.4 : -CAP / 2; this.portY = s ? -1.4 - CAP : -CAP / 2;
    const I = this.nameLay.letters[1]; this.xI = this.plateX + I.x + I.w / 2;
    this.meshes = [this.plateMesh, ...this.port.items.map(i => i.m), ...this.job.flatMap(r => r.items.map(i => i.m))];
    this.meshes.forEach(m => m.layers.enable(1));
    // --- floor that turns into the red wall (a real planar reflection while it is the floor)
    this.shadowCam = new THREE.OrthographicCamera(this.phone ? -40 : -62, this.phone ? 40 : 62, this.phone ? 74 : 42, this.phone ? -74 : -42, 1, 300); this.shadowCam.position.set(-35, 50, 100).multiplyScalar(1); this.shadowCam.lookAt(0, 0, -DEPTH); this.shadowCam.layers.set(1); this.shadowCam.updateMatrixWorld(); this.shadowCam.updateProjectionMatrix();
    const svp = new THREE.Matrix4().multiplyMatrices(this.shadowCam.projectionMatrix, this.shadowCam.matrixWorldInverse);
    this.floor = new Reflector(new THREE.PlaneGeometry(700, 500), { textureWidth: 1024, textureHeight: 640, clipBias: 0, multisample: 0, shader: { name: 'floor', uniforms: { color: uni(null), tDiffuse: uni(null), textureMatrix: uni(null), uShadowVP: uni(svp), uShadow: uni(null), uGloss: uni(1), uRed: uni(0), uRedAt: uni(new THREE.Vector2(this.xI, 0)), uShadowAmt: uni(1), uRedCol: uni(new THREE.Vector3(...S.RED)) }, vertexShader: S.floorVert, fragmentShader: S.floorFrag } });
    this.floor.position.z = -DEPTH; scene.add(this.floor); this.floorU = this.floor.material.uniforms;
    const reflect = this.floor.onBeforeRender; this.floor.onBeforeRender = (...a) => { if (this.floorU.uGloss.value > 0) reflect.apply(this.floor, a); };
    // --- monitor room, standing exactly at the mouth of the letter I
    const plane = new THREE.PlaneGeometry(1, 1);
    this.roomU = { uMap: uni(this.tex.room), uGlass: uni(1), uTime: uni(0) }; this.meU = { uMap: uni(this.tex.meback), uSoft: uni(0) };
    this.room = new THREE.Mesh(plane, new THREE.ShaderMaterial({ vertexShader: S.roomVert, fragmentShader: S.roomFrag, uniforms: this.roomU, ...premul }));
    this.me = new THREE.Mesh(plane, new THREE.ShaderMaterial({ vertexShader: S.roomVert, fragmentShader: S.meFrag, uniforms: this.meU, ...premul, depthWrite: true }));
    this.yGlass = this.y0 + .03; this.camStart = 2.3; this.meGap = 1.0;
    this.room.rotation.x = this.me.rotation.x = Math.PI / 2;
    this.room.position.set(this.xI, this.yGlass, Z0); this.room.scale.set(ROOM.w, ROOM.h, 1);
    const k = (this.camStart - this.meGap) / this.camStart; this.me.position.set(this.xI, this.yGlass - this.meGap, Z0); this.me.scale.set(ROOM.w * k, ROOM.h * k, 1);
    this.room.renderOrder = 10; this.me.renderOrder = 11; [this.room, this.me].forEach(m => m.layers.set(2)); scene.add(this.room, this.me);
    // --- me, walking
    this.walkU = { uMap: uni(this.tex.walk), uShadowPass: mu.uShadowPass, uOn: uni(1) };
    this.walker = new THREE.Mesh(plane, new THREE.ShaderMaterial({ vertexShader: S.roomVert, fragmentShader: S.walkFrag, uniforms: this.walkU, ...premul, depthWrite: false })); this.walker.renderOrder = 20; this.walker.layers.enable(1); scene.add(this.walker);
  }

  brush() { // long horizontal scratches
    const w = 512, h = 512, d = new Uint8Array(w * h * 4); let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    for (let y = 0; y < h; y++) { const base = rnd(); let v = rnd(), tgt = rnd(); for (let x = 0; x < w; x++) { if (rnd() < .02) tgt = rnd(); v += (tgt - v) * .05; const c = (base * .62 + v * .38) * 255; d.set([c, c, c, 255], (y * w + x) * 4); } }
    const t = new THREE.DataTexture(d, w, h); t.wrapS = t.wrapT = THREE.MirroredRepeatWrapping; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.anisotropy = 16; t.needsUpdate = true; return t;
  }

  passes() {
    const HF = THREE.HalfFloatType, rt = (o = {}) => new THREE.WebGLRenderTarget(4, 4, { type: HF, depthBuffer: false, ...o });
    const mip = { generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter };
    this.rtMain = rt({ depthBuffer: true, samples: this.phone ? 2 : 4, depthTexture: new THREE.DepthTexture(4, 4, THREE.FloatType) });
    this.rtMove = rt(mip); this.rtA = rt({ ...mip, depthBuffer: true, samples: this.phone ? 0 : 4 }); this.rtB = rt({ ...mip, depthBuffer: true, samples: this.phone ? 0 : 4 });
    this.rtMelt = rt(); this.rtBright = rt(mip); this.rtRays = rt();
    this.rtSh = rt({ depthBuffer: true, type: THREE.UnsignedByteType }); this.rtSh2 = rt({ type: THREE.UnsignedByteType }); this.rtSh.setSize(1024, 694); this.rtSh2.setSize(1024, 694);
    this.floorU.uShadow.value = this.rtSh.texture;
    this.fsScene = new THREE.Scene(); this.fsCam = new THREE.Camera(); this.fsQuad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2)); this.fsQuad.frustumCulled = false; this.fsScene.add(this.fsQuad);
    const m = (fragmentShader, uniforms) => new THREE.ShaderMaterial({ vertexShader: S.fsVert, fragmentShader, uniforms, depthTest: false, depthWrite: false });
    this.mMove = m(S.motionFrag, { uMap: uni(this.rtMain.texture), uDepth: uni(this.rtMain.depthTexture), uInv: uni(new THREE.Matrix4()), uPrev: uni(new THREE.Matrix4()), uAmt: uni(0) });
    this.mMelt = m(S.meltFrag, { uA: uni(null), uB: uni(null), uP: uni(0), uZoom: uni(new THREE.Vector2()), uAsp: uni(new THREE.Vector2(1.6, 1)), uGlow: uni(new THREE.Vector3()), uRedA: uni(0), uRedB: uni(0), uGoldA: uni(0), uGoldB: uni(0), uBcomic: uni(1), uTime: uni(0) });
    this.mBright = m(S.brightFrag, { uMap: uni(null) }); this.mRays = m(S.raysFrag, { uMap: uni(this.rtBright.texture), uAt: uni(new THREE.Vector2(.5, .5)) });
    this.mBlur = m(S.blurFrag, { uMap: uni(null), uDir: uni(new THREE.Vector2()) });
    this.mFinal = m(S.finalFrag, { uMap: uni(null), uRays: uni(this.rtRays.texture), uBright: uni(this.rtBright.texture), uRay: uni(0), uBloom: uni(0), uGrain: uni(.03), uSeed: uni(0), uVig: uni(0), uFade: uni(1), uHi: uni(1) });
  }
  fs(mat, target) { this.fsQuad.material = mat; this.r.setRenderTarget(target); this.r.render(this.fsScene, this.fsCam); }

  resize() {
    const s = this.r.getDrawingBufferSize(new THREE.Vector2()), w = s.x, h = s.y;
    [this.rtMain, this.rtMove, this.rtA, this.rtB, this.rtMelt].forEach(t => t.setSize(w, h));
    [this.rtBright, this.rtRays].forEach(t => t.setSize(w >> 2, h >> 2));
    const a = this.aspect = w / h; this.cam.aspect = a; this.cam.updateProjectionMatrix(); this.mMelt.uniforms.uAsp.value.x = a;
    this.floor.getRenderTarget().setSize(this.phone ? 512 : 1024, Math.round((this.phone ? 512 : 1024) / a));
    // final framing: the whole title fills 88% of the width
    const D = this.D = this.titleW / 2 / .88 / a / TAN, hH = this.hH = D * TAN, hW = this.hW = hH * a, x = this.xI, R = Math.PI / 2;
    const yS = this.yGlass - this.camStart;
    //  THE FLIGHT: one cubic spline from behind my back to the finished title
    //  [time, x, y, z, tilt, heading]
    this.keys = [
      [0,    x,        yS,        Z0,        R,        0],
      [1.05, x + .09,  yS + .42,  Z0 + .05,  R,        .02],
      [2.0,  x + .34, yS + 1.28,  Z0 + .175, R - .02,  .09],
      [2.9,  x + .10,  yS + 2.3, Z_SCREEN + .02, R - .01, .03],
      [3.9,  x + .0,   yS + 4.35,  -2.40,     R,        .0],
      [5.0,  x + .02,  yS + 6.95,  -2.15,     R - .02,  -.01],
      [5.9,  x + .35,  yS + 8.4,  -.75,      R - .16,  -.05],
      [6.7,  x + 1.9,  yS + 7.2,  3.2,       R - .64,  -.09],
      [7.6,  x + 6.8,  yS + 2.67, 13.5,      R - 1.13,  -.10],
      [8.5,  x + 16,   -6.2,      D * .52,   .235,     -.05],
      [9.35, -4.4,     -2.0,      D * .87,   .06,      -.012],
      [FLY,  0,        0,         D,         0,        0]];
    if (this.stack) { const k = this.keys; k[9].splice(1, 5, x * .45, -7, D * .42, .16, -.03); k[10].splice(1, 5, x * .1, -2.2, D * .84, .045, -.008); }
    this.flight = cubicSpline(this.keys);
    this.place();
    this.last = null;
  }

  place() { // where everything ends up, and when each letter swings
    const { hH, hW, aspect } = this;
    // walk: crop window -> plane in front of the title
    const z = this.zW = 7, hh = (this.D - z) * TAN, hw = hh * aspect, H = this.stack ? Math.min(2 * hh * .525, 2 * hw * .92 / 408 * this.path.h) : 2 * hh * .955, k = H / this.path.h, P = this.path.x;
    this.walker.scale.set(k * this.path.w, H, 1);
    const xStop = hw * (this.stack ? .10 : .635), xIn = -hw - k * 225, i0 = Math.round(V0 * 60), end = P[P.length - 1], st = Math.max(1, (xStop - xIn) / ((end - P[i0]) * k));
    this.walkX = P.map(p => xStop - (end - p) * k * (p < end ? st : 1)); this.walkY = -hh + H / 2 - .02;
    this.stopI = P.findIndex((p) => p >= end); T.stop = T.walk + this.stopI / 60 - V0; T.vEnd = T.walk + (P.length - 1) / 60 - V0;
    T.copy = T.stop + .55; T.end = Math.max(T.copy + 1.4, T.vEnd + .1);
    // time at which my body (projected on the title plane) reaches x
    const toTitle = this.D / (this.D - z); const reach = (x) => { for (let i = i0; i < P.length; i++) if (this.walkX[i] * toTitle >= x) return T.walk + i / 60 - V0; return null; };
    const at = (x, n = 0) => reach(x) ?? T.stop + .02 + n * .07;
    // PORTFOLIO folds away exactly where the front of my body is: front = its position on the title plane, frame by frame.
    // 80 px ahead of my centre in profile; it widens as I turn to face the camera (frames 206-226 of the clip)
    let far = -Infinity; this.front = P.map((p, i) => (far = Math.max(far, (this.walkX[i] + k * lerp(80, 185, smooth(206, 226, i))) * toTitle)));
    this.port.items.forEach(it => { const x = this.portX + it.L.x; it.from = x - 5; it.to = x + 5.4; });
    // on a phone I stop before the last letters: the same sweep carries on past me while I slow down and turn
    const more = Math.max(0, this.port.items.at(-1).to + .5 - far); if (more) this.front = this.front.map((f, i) => f + more * smooth(185, this.stopI + 4, i));
    // job title
    const s = this.stack, margin = this.margin = hW * 2 * .062, sJ = Math.min(hH * 2 * (s ? .13 : .222) / CAP, hW * 2 * (s ? .876 : .545) / this.job[1].width), lead = CAP * sJ * 1.14; this.sJ = sJ;
    const top = hH - hH * 2 * (s ? .135 : .175); this.job.forEach((row, ri) => row.items.forEach(it => {
      it.x = -hW + margin + it.L.x * sJ; it.y = top - CAP * sJ - ri * lead; it.t = at(it.x + it.L.w * sJ / 2 + 8.5) + ri * .10; }));
    this.jobBottom = (hH - (top - CAP * sJ - lead)) / (hH * 2); // fraction from the top, for the HTML copy
    // logo
    // leaves the moment my front touches it, and is parked in the corner before the first job-title letter opens
    const touch = this.front.findIndex((f, i) => i >= i0 && f >= this.plateX - BORDER), firstJob = Math.min(...this.job.flatMap(r => r.items.map(i => i.t)));
    T.lift = Math.min(touch < 0 ? Infinity : T.walk + touch / 60 - V0, firstJob - LOGO_S); const sL = this.sL = hH * 2 * (s ? .042 : .052) / (CAP + BORDER * 2); this.logo = { x: -hW + margin + BORDER * sL, y: hH - hH * 2 * (s ? .085 : .088) + (CAP / 2) * sL * 0, s: sL };
  }

  flightAt(t) { return this.flight(clamp(t - T.fly, 0, FLY)); }
  setCam(c, t) { const [x, y, z, tilt, head] = this.flightAt(t); c.position.set(x, y, z); c.quaternion.setFromAxisAngle(X, tilt).multiply(Q.setFromAxisAngle(Y, -head)); c.updateMatrixWorld(); }

  seek(t) {
    this.t = t; const f = t - T.fly, land = T.land, U = this.wallU;
    this.setCam(this.cam, t);
    // room
    const inRoom = f < 3.02 && this.cam.position.y < this.yGlass; this.room.visible = inRoom; this.me.visible = inRoom && this.cam.position.y < this.me.position.y - .03;
    this.roomU.uGlass.value = 1 - smoother(.35, 2.1, f) * .995; this.roomU.uTime.value = t; this.meU.uSoft.value = smooth(.62, .12, this.me.position.y - this.cam.position.y);
    this.plateMesh.visible = !inRoom; const portOn = !inRoom;
    // corridor light
    const rise = smooth(5.35, 6.7, f); U.uTime.value = t; U.uRise.value = rise; U.uGold.value = 1 - smooth(4.35, 5.95, f); U.uFar.value = lerp(1, .35, 1 - U.uGold.value); U.uCor.value = smooth(.6, 2.2, f) * .4 + .6;
    this.metalU.uLight.value = smooth(5.2, 7.2, f); const F = this.floorU;
    F.uGloss.value = 1 - smooth(6.6, 8.2, f); F.uRed.value = smooth(7.75, 9.5, f); 
    // pictures change one wall at a time
    this.panels.forEach((p, i) => {
      const v = U.uPanel.value[i], n = 16;
      if (p.far) return v.set(0, 0, 0);
      const cor = p.letter === 1, per = cor ? 4.4 : 5.2, ph = cor ? [2.75, 1.1, 1.95, .3][((p.x > this.nameLay.letters[1].x + 1 ? 2 : 0) + p.k) % 4] : (i * 1.618 % 1) * per;
      const q = Math.max(0, t - T.fly + 6 + ph), k = Math.floor(q / per), pr = clamp((q - k * per) / 1.5), base = i * 5 + p.letter * 3;
      v.set((base + k * 7) % n, (base + (k + 1) * 7) % n, pr >= 1 ? 0 : pr); if (pr >= 1) v.set((base + (k + 1) * 7) % n, 0, 0);
    });
    // sweep of light + mouse light
    const sw = (t - (land - .75)) / 1.9; this.metalU.uSweep.value.set(lerp(-this.hW * 1.9, this.hW * 1.9, sw), 5, 20); this.metalU.uSweepAmt.value = .95 * smooth(0, .12, sw) * smooth(1, .85, sw);
    // walk
    const w = t - T.walk, idx = clamp((w + V0) * 60, 0, this.path.x.length - 1), a = Math.floor(idx), b = Math.min(a + 1, this.path.x.length - 1);
    this.walkOn = w > -.05; this.walker.visible = this.walkOn; this.walkTime = clamp(w + V0, 0, (this.path.x.length - 1) / 60);
    this.walker.position.set(lerp(this.walkX[a], this.walkX[b], idx - a), this.walkY, this.zW);
    // plate lifts off, shrinks, becomes the logo
    const L = t - T.lift, up = smoother(0, .36, L), go = smoother(0, LOGO_S, L), G = this.logo, s = lerp(1, G.s, go), arc = Math.sin(go * Math.PI);
    this.plate.scale.setScalar(s); this.plate.position.set(lerp(this.plateX, G.x, go), lerp(this.y0, G.y, go) + arc * 2.2, up * 3.2 * (1 - go) + arc * 1.5 - go * .2); this.plate.rotation.set(arc * -.10, arc * .16, arc * .03);
    U.uRedden.value = smooth(land - 1.3, land + .15, t); U.uFlat.value = smooth(.35, .95, go);
    // PORTFOLIO swings shut as I reach each letter
    const front = lerp(this.front[a], this.front[b], idx - a);
    this.port.items.forEach(it => { const p = smooth(it.from, it.to, front), e = p * p * .35 + p * .65; const v = portOn && p < .999; it.pivot.visible = v; if (!v) return; it.pivot.position.set(this.portX + it.L.x, this.portY, 0); it.pivot.rotation.y = -e * Math.PI / 2 * 1.0; it.pivot.scale.set(1, 1, Math.max(.001, 1 - p * p)); });
    // job title swings open
    this.job.forEach(row => row.items.forEach(it => { const u = (t - it.t) / .78, v = u > 0; it.pivot.visible = v; if (!v) return; const p = clamp(u), e = 1 - Math.pow(1 - p, 3) * Math.cos(p * 4.2); it.pivot.position.set(it.x, it.y, 0); it.pivot.rotation.y = -(1 - e) * Math.PI / 2; it.pivot.scale.set(this.sJ, this.sJ, this.sJ * smooth(0, .25, p) + .001); }));
    // post
    const P = this.mFinal.uniforms, off = 1 - smooth(land - 2.4, land - .2, t);
    this.rayAmt = f < 0 ? .55 : lerp(lerp(.36, .46, smooth(2.6, 3.4, f)), .12, smooth(5, 6.4, f)) * off ;
    P.uRay.value = this.rayAmt; P.uBloom.value = .20 * off + .02; P.uVig.value = .42 * off; P.uGrain.value = lerp(.028, .062, off); P.uSeed.value = Math.floor(t * 24) % 97 * .137; P.uFade.value = smooth(0, .3, t);
    V3.set(this.xI, f < 2.9 ? this.yGlass : this.y0 + CAP, Z_SCREEN).project(this.cam); this.mRays.uniforms.uAt.value.set(clamp(V3.x * .5 + .5, -.2, 1.2), clamp(V3.y * .5 + .5, -.2, 1.2)); if (f < 0 || f > 6.6) this.mRays.uniforms.uAt.value.set(lerp(.5, .3, smooth(6.6, 8, f)), lerp(.55, 1.05, smooth(6.6, 8, f)));
    this.bars = 1 - smoother(land - .35, land + .55, t);
    this.copy = smooth(T.copy, T.copy + .8, t); this.copy2 = smooth(T.copy + .3, T.copy + 1.1, t);
  }

  updateMouse(dt) { // only after I have stopped; the light glides, never snaps
    const on = smooth(T.stop - .1, T.stop + 1, this.t); const k = 1 - Math.exp(-dt * 5.5); this.mouseS.lerp(this.mouse, k);
    this.metalU.uMouse.value.set(this.mouseS.x * this.hW * 1.02, this.mouseS.y * this.hH * 1.02, 15); this.metalU.uMouseAmt.value = on;
  }

  render(target = null) {
    const r = this.r, t = this.t, c = this.comic, mm = this.mMelt.uniforms; let src;
    const flying = t >= T.fly;
    if (flying) {
      if (this.floorU.uRed.value > 0) { // soft shadows on the wall
        const v = [this.floor.visible, this.walls.visible]; this.floor.visible = this.walls.visible = false; this.metalU.uShadowPass.value = 1;
        const bg = this.scene.background; this.scene.background = null; r.setRenderTarget(this.rtSh); r.setClearColor(0, 0); r.clear(); r.render(this.scene, this.shadowCam); this.scene.background = bg;
        this.metalU.uShadowPass.value = 0; [this.floor.visible, this.walls.visible] = v;
        const d = this.mBlur.uniforms; d.uMap.value = this.rtSh.texture; d.uDir.value.set(2.1 / 1024, 0); this.fs(this.mBlur, this.rtSh2); d.uMap.value = this.rtSh2.texture; d.uDir.value.set(0, 2.1 / 694); this.fs(this.mBlur, this.rtSh);
      }
      r.setRenderTarget(this.rtMain); r.render(this.scene, this.cam); src = this.rtMain;
      if (t < T.land + .02) { // camera motion blur from depth, half-frame shutter at 24 fps
        const u = this.mMove.uniforms; u.uInv.value.multiplyMatrices(this.cam.matrixWorld, this.cam.projectionMatrixInverse);
        const pc = this.prev ||= this.cam.clone(); pc.projectionMatrix.copy(this.cam.projectionMatrix); this.setCam(pc, t - 1 / 60); u.uPrev.value.multiplyMatrices(pc.projectionMatrix, pc.matrixWorldInverse); u.uAmt.value = 1.25;
        this.fs(this.mMove, this.rtMove); src = this.rtMove;
      }
    }
    const pc = clamp((t - T.fly) / MELT);
    if (!flying || pc < 1) {
      const st = flying ? { a: c.shots.length - 1, b: -1, p: pc } : c.state(t);
      const zb = (i) => { const s = c.shots[i], q = c.zoomAt(s, t - 1 / 60) / c.zoomAt(s, t); return clamp((q - 1) * 1.5, 0, .22); };
      const red = (i) => [1, .72, .16, 0, 0, 0, .12][i] ?? 0, gold = (i) => [0, 0, .5, .9, .7, 1, .35][i] ?? 0;
      r.setRenderTarget(this.rtA); r.render(c.scene, c.aim(st.a, t, this.aspect)); mm.uA.value = this.rtA.texture; mm.uZoom.value.x = zb(st.a); mm.uRedA.value = red(st.a); mm.uGoldA.value = gold(st.a);
      if (flying) { mm.uB.value = this.rtMove.texture; mm.uZoom.value.y = 0; mm.uBcomic.value = 0; }
      else if (st.b >= 0) { r.setRenderTarget(this.rtB); r.render(c.scene, c.aim(st.b, t, this.aspect)); mm.uB.value = this.rtB.texture; mm.uZoom.value.y = zb(st.b); mm.uBcomic.value = 1; mm.uRedB.value = red(st.b); mm.uGoldB.value = gold(st.b); }
      else mm.uB.value = this.rtA.texture;
      mm.uP.value = st.p; const g = smooth(.6, 3.2, t); mm.uGlow.value.set(lerp(.95, 1.55, g), lerp(.13, 1.02, g), lerp(.03, .30, g)).multiplyScalar(flying ? .55 : 1);
      this.fs(this.mMelt, this.rtMelt); src = this.rtMelt;
    }
    if (this.rayAmt > 0 || this.mFinal.uniforms.uBloom.value > 0) { this.mBright.uniforms.uMap.value = src.texture; this.fs(this.mBright, this.rtBright); this.fs(this.mRays, this.rtRays); }
    this.mFinal.uniforms.uMap.value = src.texture; this.fs(this.mFinal, target);
  }
}
const X = new THREE.Vector3(1, 0, 0), Y = new THREE.Vector3(0, 1, 0), Q = new THREE.Quaternion(), V3 = new THREE.Vector3();
