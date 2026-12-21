import * as THREE from 'three';
import { Film, T } from './film.js';
import { buildWork } from './work.js';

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

// ---- load everything up front ------------------------------------------------
let done = 0; const total = 6 + 2 + 1 + 16 + 1 + 1;
const tick = (v) => { load.firstElementChild.style.backgroundSize = `${++done / total * 100}% 100%`; return v; };
const image = async (src) => { const i = new Image(); i.src = src; await i.decode(); return tick(i); };
const shrink = (i, k) => { const c = document.createElement('canvas'); c.width = i.naturalWidth * k; c.height = i.naturalHeight * k; c.getContext('2d').drawImage(i, 0, 0, c.width, c.height); return c; };
const aniso = Math.min(8, renderer.capabilities.getMaxAnisotropy());
const texture = async (src) => { const t = new THREE.Texture(phone ? shrink(await image(src), .6) : await image(src)); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = aniso; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.needsUpdate = true; return t; };
async function wallPictures() {
  const W = phone ? 480 : 960, H = phone ? 384 : 768, N = 16, c = new OffscreenCanvas(W, H).getContext('2d', { willReadFrequently: true }), data = new Uint8Array(W * H * 4 * N);
  const im = await Promise.all(Array.from({ length: N }, (_, i) => image(`/media/walls/${String(i).padStart(2, '0')}.jpg`)));
  im.forEach((x, i) => { c.setTransform(1, 0, 0, -1, 0, H); c.drawImage(x, 0, 0, W, H); data.set(c.getImageData(0, 0, W, H).data, i * W * H * 4); });
  const t = new THREE.DataArrayTexture(data, W, H, N); t.colorSpace = THREE.SRGBColorSpace; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.anisotropy = aniso; t.wrapS = t.wrapT = THREE.MirroredRepeatWrapping; t.needsUpdate = true; return t;
}
async function walkClip() {
  const v = document.createElement('video'); v.muted = true; v.playsInline = true; v.preload = 'auto';
  v.src = URL.createObjectURL(await (await fetch('/media/walk.mp4')).blob()); // whole clip in memory: no buffering later
  await new Promise((ok, no) => { v.oncanplaythrough = ok; v.onerror = () => no(new Error('walk.mp4 could not be decoded')); v.load(); });
  v.width = v.videoWidth; v.height = v.videoHeight; return tick(v);
}
const seekVideo = (v, s) => new Promise((ok) => { if (Math.abs(v.currentTime - s) < .004 && v.readyState > 1) return ok(); v.onseeked = () => { v.onseeked = null; ok(); }; v.currentTime = s; });

let film, video, t = 0, playing = false, last = 0, ready = false, videoStale = true;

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
async function jumpToEnd() { playing = false; t = T.end; film.seek(t); video.pause(); await seekVideo(video, film.walkTime); film.tex.walk.needsUpdate = true; finish(); film.seek(t); paint(); }
async function start() {
  playing = false; dispatchEvent(new Event('film:start')); scrollTo({ top: 0, behavior: 'instant' }); body.classList.add('playing'); video.pause(); video.playbackRate = 1; film.seek(0); await seekVideo(video, film.walkTime); film.tex.walk.needsUpdate = true;
  t = 0; last = performance.now(); skip.hidden = false; playing = true;
}

let onScreen = true; new IntersectionObserver(([e]) => { onScreen = e.isIntersecting; }).observe(hero);
function frame(now) {
  requestAnimationFrame(frame); if (!ready) return;
  const dt = Math.min((now - last) / 1000, .05); last = now; // a hiccup slows time, it never jumps
  if (playing) { t += dt; film.seek(t); syncVideo(); if (t >= T.end) finish(); paint(dt); }
  else if (onScreen && !body.classList.contains('playing')) { film.seek(T.end); paint(still.matches ? 1 : dt); }
}

addEventListener('pointermove', (e) => { film?.mouse.set(e.clientX / innerWidth * 2 - 1, 1 - e.clientY / innerHeight * 2); });
addEventListener('keydown', (e) => { if (e.key.toLowerCase() !== 'r' || e.metaKey || e.ctrlKey || e.altKey || e.repeat || !ready || still.matches || $('#player').open) return; start(); });
skip.onclick = async () => { load.classList.remove('done'); setTimeout(async () => { await jumpToEnd(); load.classList.add('done'); }, 380); };
let lastW = innerWidth;
addEventListener('resize', () => { if (!film) return;
  if (phone && innerWidth === lastW) return; // the address bar sliding away is not a resize
  if ((innerWidth < 820 && innerHeight > innerWidth) !== phone) return location.reload(); // turned the phone
  lastW = innerWidth; size(); film.resize(); placeCopy(); if (!playing) { film.seek(t); paint(); } });
still.addEventListener('change', () => { if (still.matches && ready) jumpToEnd(); });

(async () => {
  try {
    await Promise.all([document.fonts.load('380px Bangers', 'CLACK!'), document.fonts.load('700 20px "Barlow Condensed"'), document.fonts.load('500 20px Barlow'), document.fonts.load('400 20px Barlow'), document.fonts.load('600 20px "Barlow Condensed"')]);
    const names = ['me', 'headphones', 'can', 'cables', 'key', 'eyes'], tex = {};
    const [a, room, meback, typing, walls, v] = await Promise.all([Promise.all(names.map(n => texture(`/media/comic/${n}.jpg`))), texture('/media/room.jpg'), texture('/media/me-back.webp'), texture('/media/typing.jpg'), wallPictures(), walkClip()]);
    names.forEach((n, i) => { tex[n] = a[i]; }); Object.assign(tex, { room, meback, typing, walls }); video = v;
    tex.walk = new THREE.Texture(video); tex.walk.colorSpace = THREE.NoColorSpace; tex.walk.generateMipmaps = false; tex.walk.minFilter = THREE.LinearFilter;
    const path = await (await fetch('/media/walk-path.json')).json(); await seekVideo(video, .4); tex.walk.needsUpdate = true;
    film = new Film(renderer, tex, video, path, phone); placeCopy(); tick();
    // draw every part once, for real, behind the curtain
    for (let s = 0; s <= T.end; s += .45) { film.seek(s); film.updateMouse(0); film.render(); if (Math.round(s / .45) % 6 === 0) await new Promise(requestAnimationFrame); }
    for (const s of film.comic.shots) { film.seek(s.at); film.render(); film.seek(s.at + .5); film.render(); }
    renderer.getContext().finish();
    const q = new URLSearchParams(location.search);
    window.film = film; window.T = T;
    window.freeze = async (s) => { playing = false; ready = false; t = s; film.seek(s); await seekVideo(video, film.walkTime); film.tex.walk.needsUpdate = true; if (s >= T.end) body.classList.remove('playing'); paint(1); load.classList.add('done'); renderer.getContext().finish(); return s; };
    window.clock = () => t;
    if (q.has('t')) { await freeze(+q.get('t')); body.dataset.ready = '1'; return; }
    ready = true; last = performance.now(); requestAnimationFrame(frame);
    paint(); copy.style.willChange = 'opacity'; await new Promise(r => setTimeout(r, 250)); // let the GPU drain before the first frame
    if (still.matches) await jumpToEnd(); else await start();
    load.classList.add('done'); body.dataset.ready = '1';
  } catch (err) { // never leave a visitor on a black screen
    console.error(err); load.classList.add('done'); body.classList.remove('playing'); hero.style.background = '#D4121A'; bars.forEach(b => b.remove()); canvas.remove(); copy.style.top = '40vh'; line.style.opacity = cta.style.opacity = 1; const h = $('.sr'); h.classList.remove('sr'); h.style.cssText = 'position:absolute;left:var(--edge);top:16vh;font:700 120px/1 var(--cond);color:#EEE8DF';
  }
})();
