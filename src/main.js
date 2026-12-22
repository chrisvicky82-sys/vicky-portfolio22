import * as THREE from 'three';
import { Film, T } from './film.js';
import { SHOTS, MELT } from './comic.js';
import { buildWork } from './work.js';
import path from './walk-path.json';

const $ = (s) => document.querySelector(s), body = document.body, canvas = $('#film'), hero = $('#hero');
const bars = [...document.querySelectorAll('.bar')], copy = $('#copy'), line = $('#line'), cta = $('#cta'), skip = $('#skip'), load = $('#load');
const phone = innerWidth < 820 && innerHeight > innerWidth;
const still = matchMedia('(prefers-reduced-motion: reduce)');
history.scrollRestoration = 'manual';
buildWork($('#work'));

const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
renderer.outputColorSpace = THREE.LinearSRGBColorSpace; renderer.toneMapping = THREE.NoToneMapping; renderer.autoClear = true;
const size = () => { renderer.setPixelRatio(Math.min(devicePixelRatio, 1.5)); renderer.setSize(hero.clientWidth, hero.clientHeight, false); };
size();

// ---- loading: files come in film order, the film starts as soon as the rest can keep up ----
const DIR = phone ? '/media/fast/phone' : '/media/fast', aniso = Math.min(8, renderer.capabilities.getMaxAnisotropy()), WALLS = 16;
const cut = (id) => SHOTS.find(s => s.id === id).at - MELT / 2;
const file = (id, big, small, gate = cut(id), src = `${DIR}/${id}.webp`) => ({ id, kB: phone ? small : big, gate, src });
// big / small = rough size in kB on desktop / phone; gate = the moment in the film that needs this file
const FILES = [file('me', 223, 99, 0), file('headphones', 325, 144), file('typing', 1095, 501), file('can', 506, 218), file('cables', 403, 167), file('key', 277, 123), file('eyes', 356, 156),
  file('room', 142, 40, T.fly), file('meback', 544, 109, T.fly, phone ? `${DIR}/me-back.webp` : '/media/me-back.webp'), file('walls', 970, 339, T.fly), file('walk', 2518, 686, T.walk - .1, phone ? `${DIR}/walk.mp4` : '/media/walk.mp4')];
const TOTAL = FILES.reduce((n, f) => n + f.kB, 0), t0 = performance.now(), nextFrame = () => new Promise(requestAnimationFrame);
const tex = {}; for (const f of FILES) { const x = tex[f.id] = f.id === 'walls' ? new THREE.DataArrayTexture(null, 1, 1, 1) : new THREE.Texture(); x.colorSpace = THREE.SRGBColorSpace; x.anisotropy = aniso; x.generateMipmaps = true; x.minFilter = THREE.LinearMipmapLinearFilter; x.magFilter = THREE.LinearFilter; x.flipY = false; }
tex.walls.wrapS = tex.walls.wrapT = THREE.MirroredRepeatWrapping;
Object.assign(tex.walk, { colorSpace: THREE.NoColorSpace, generateMipmaps: false, minFilter: THREE.LinearFilter, flipY: true });
const video = document.createElement('video'); video.muted = true; video.playsInline = true; video.preload = 'auto';

let turn = Promise.resolve(); const onOwnFrame = (fn) => (turn = turn.then(nextFrame).then(fn)); // one upload per frame, so none is felt
const bitmap = (blob) => createImageBitmap(blob, { imageOrientation: 'flipY', premultiplyAlpha: 'none', colorSpaceConversion: 'none' });
async function wallPictures(blob) { // one sheet, 4 x 4
  const sheet = await createImageBitmap(blob), W = sheet.width / 4, H = sheet.height / 4, c = new OffscreenCanvas(W, H).getContext('2d', { willReadFrequently: true }), x = tex.walls;
  x.image = { data: new Uint8Array(W * H * 4 * WALLS), width: W, height: H, depth: WALLS }; c.setTransform(1, 0, 0, -1, 0, H);
  for (let i = 0; i < WALLS; i++) await onOwnFrame(() => { c.drawImage(sheet, i % 4 * W, (i >> 2) * H, W, H, 0, 0, W, H); x.image.data.set(c.getImageData(0, 0, W, H).data, i * W * H * 4); x.addLayerUpdate(i); x.needsUpdate = true; renderer.initTexture(x); });
  sheet.close();
}
async function walkClip(blob) {
  await new Promise((ok, no) => { video.oncanplaythrough = ok; video.onerror = () => no(new Error('walk.mp4 could not be decoded')); video.src = URL.createObjectURL(blob); video.load(); }); // whole clip in memory: no buffering later
  video.oncanplaythrough = null; video.width = video.videoWidth; video.height = video.videoHeight; await seekVideo(video, .4);
  await onOwnFrame(() => { tex.walk.image = video; tex.walk.needsUpdate = true; renderer.initTexture(tex.walk); });
}
async function fetchFile(f) {
  const get = async () => { const r = await fetch(f.src); if (!r.ok) throw new Error(`${f.src} ${r.status}`); return r.blob(); }, blob = await get().catch(get); // one more try on a dropped connection
  f.got = true; load.firstElementChild.style.backgroundSize = `${FILES.reduce((n, x) => n + (x.got ? x.kB : 0), 0) / TOTAL * 100}% 100%`;
  return async () => {
    if (f.id === 'walls') await wallPictures(blob); else if (f.id === 'walk') await walkClip(blob);
    else { const b = await bitmap(blob); await onOwnFrame(() => { tex[f.id].image = b; tex[f.id].needsUpdate = true; renderer.initTexture(tex[f.id]); }); }
    f.up = true;
  };
}
function loadAll() { // three at a time, in film order
  const queue = [...FILES], work = []; const lane = async () => { for (let f; (f = queue.shift());) { const place = await fetchFile(f); work.push(place()); } };
  return Promise.all([lane(), lane(), lane()]).then(() => Promise.all(work));
}
function canStart() { // two drawings in hand, and every later file due before its scene at the speed seen so far
  if (!FILES[0].up || !FILES[1].up) return false;
  const speed = FILES.reduce((n, f) => n + (f.got ? f.kB : 0), 0) / (performance.now() - t0) * 1000; let wait = 0;
  return FILES.every(f => { if (!f.got) wait += f.kB; return f.up || wait / speed * 1.3 + .4 < f.gate; });
}
const seekVideo = (v, s) => new Promise((ok) => { if (Math.abs(v.currentTime - s) < .004 && v.readyState > 1) return ok(); v.onseeked = () => { v.onseeked = null; ok(); }; v.currentTime = s; });

let film, all, t = 0, playing = false, last = 0, ready = false, videoStale = true;

function paint(dt = 0) { // DOM follows the same clock as the canvas
  film.updateMouse(dt); film.render();
  bars[0].style.transform = `translateY(${-(1 - film.bars) * 101}%)`; bars[1].style.transform = `translateY(${(1 - film.bars) * 101}%)`;
  line.style.opacity = film.copy; line.style.transform = `translateY(${(1 - film.copy) * 14}px)`; cta.style.opacity = film.copy2; cta.style.transform = `translateY(${(1 - film.copy2) * 14}px)`;
  cta.style.visibility = film.copy2 > 0 ? 'visible' : 'hidden';
}
const placeCopy = () => { const y = `${hero.clientHeight * (film.jobBottom + (phone ? .022 : .046))}px`; copy.style.top = y; copy.style.setProperty('--copy-top', y); };

function syncVideo() {
  if (!film.walkOn) { if (!video.paused) video.pause(); return; }
  const want = film.walkTime, end = video.duration - .03;
  if (t < T.vEnd && want < end) {
    if (video.paused) { video.currentTime = want; video.play().catch(() => {}); }
    const drift = want - video.currentTime; // position comes from the saved path; the clip only supplies the pose
    if (Math.abs(drift) > .25) video.currentTime = want; else video.playbackRate = 1 + Math.max(-.12, Math.min(.12, drift * 1.5));
  } else if (!video.paused) video.pause();
  film.tex.walk.needsUpdate = true;
}

function finish() { playing = false; t = T.end; body.classList.remove('playing'); skip.hidden = true; }
async function jumpToEnd() { await all; playing = false; t = T.end; film.seek(t); video.pause(); await seekVideo(video, film.walkTime); film.tex.walk.needsUpdate = true; finish(); film.seek(t); paint(); }
async function start() {
  playing = false; dispatchEvent(new Event('film:start')); scrollTo({ top: 0, behavior: 'instant' }); body.classList.add('playing'); video.pause(); video.playbackRate = 1; film.seek(0); if (FILES.at(-1).up) { await seekVideo(video, film.walkTime); film.tex.walk.needsUpdate = true; }
  t = 0; last = performance.now(); skip.hidden = false; playing = true;
}

let onScreen = true; new IntersectionObserver(([e]) => { onScreen = e.isIntersecting; }).observe(hero);
function frame(now) {
  requestAnimationFrame(frame); if (!ready) return;
  const dt = Math.min((now - last) / 1000, .05); last = now; // a hiccup slows time, it never jumps
  if (playing) { const late = FILES.find(f => !f.up && t + dt >= f.gate); if (!late) t += dt; // wait on the current picture if a file is late
    film.seek(t); syncVideo(); if (t >= T.end) finish(); paint(dt); }
  else if (onScreen && !body.classList.contains('playing')) { film.seek(T.end); paint(still.matches ? 1 : dt); }
}

addEventListener('pointermove', (e) => { film?.mouse.set(e.clientX / innerWidth * 2 - 1, 1 - e.clientY / innerHeight * 2); });
addEventListener('keydown', (e) => { if (e.key.toLowerCase() !== 'r' || e.metaKey || e.ctrlKey || e.altKey || e.repeat || !ready || still.matches || $('#player').open) return; start(); });
skip.onclick = async () => { load.classList.remove('done'); setTimeout(async () => { try { await jumpToEnd(); load.classList.add('done'); } catch (err) { fail(err); } }, 380); };
let lastW = innerWidth;
addEventListener('resize', () => { if (!film) return;
  if (phone && innerWidth === lastW) return; // the address bar sliding away is not a resize
  if ((innerWidth < 820 && innerHeight > innerWidth) !== phone) return location.reload(); // turned the phone
  lastW = innerWidth; size(); film.resize(); placeCopy(); if (!playing) { film.seek(t); paint(); } });
still.addEventListener('change', () => { if (still.matches && ready) jumpToEnd(); });

function fail(err) { // never leave a visitor on a black screen
  if (!ready && !canvas.isConnected) return; ready = playing = false; skip.hidden = true;
  console.error(err); load.classList.add('done'); body.classList.remove('playing'); hero.style.background = '#D4121A'; bars.forEach(b => b.remove()); canvas.remove(); copy.style.top = '40vh'; line.style.opacity = cta.style.opacity = 1; cta.style.visibility = 'visible'; line.style.transform = cta.style.transform = 'none'; const h = $('.sr'); h.classList.remove('sr'); h.style.cssText = 'position:absolute;left:var(--edge);top:16vh;font:700 min(120px,15vw)/1 var(--cond);color:#EEE8DF';
}
(async () => {
  try {
    all = loadAll(); all.catch(fail);
    await Promise.all([document.fonts.load('380px Bangers', 'CLACK!'), document.fonts.load('700 20px "Barlow Condensed"'), document.fonts.load('500 20px Barlow'), document.fonts.load('400 20px Barlow'), document.fonts.load('600 20px "Barlow Condensed"')]);
    film = new Film(renderer, tex, video, path, phone); placeCopy();
    // draw every part once, for real, behind the curtain, while the files are still coming in
    for (let s = 0, n = 0; s <= T.end; s += .45) { film.seek(s); film.updateMouse(0); film.render(); if (++n % 6 === 0) await nextFrame(); }
    for (const s of film.comic.shots) { film.seek(s.at); film.render(); film.seek(s.at + .5); film.render(); }
    renderer.getContext().finish();
    const q = new URLSearchParams(location.search);
    window.film = film; window.T = T;
    window.freeze = async (s) => { playing = false; ready = false; t = s; film.seek(s); await seekVideo(video, film.walkTime); film.tex.walk.needsUpdate = true; if (s >= T.end) body.classList.remove('playing'); paint(1); load.classList.add('done'); renderer.getContext().finish(); return s; };
    window.clock = () => t;
    if (q.has('t')) { await all; await freeze(+q.get('t')); body.dataset.ready = '1'; return; }
    if (still.matches) await all; else while (!canStart()) await nextFrame();
    if (!canvas.isConnected) return;
    ready = true; last = performance.now(); requestAnimationFrame(frame);
    paint(); copy.style.willChange = 'opacity'; await new Promise(r => setTimeout(r, 250)); // let the GPU drain before the first frame
    if (still.matches) await jumpToEnd(); else await start();
    load.classList.add('done'); body.dataset.ready = '1';
  } catch (err) { fail(err); }
})();
