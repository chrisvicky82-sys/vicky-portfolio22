# Vicky film portfolio
`npm install`, then `npm run dev` (http://localhost:5180). `npm run build` writes `dist/`.

- `src/film.js` timing, the single camera spline (`this.keys`), walk-in, lights
- `src/comic.js` comic shots, order and sound words
- `src/letters.js` the lettering
- `src/work.js` videos and links, `index.html` the one line and the buttons
- `tools/*.py` rebuild `public/media` from the source folder (needs Python with opencv, scipy, rembg, plus ffmpeg)
- `?t=12.5` freezes the film at 12.5 s. `R` replays it.
- `vercel.json` tells Vercel to build with Vite.
