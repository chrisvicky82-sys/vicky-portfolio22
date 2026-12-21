// Everything from the old portfolio, same clips and links.
const yt = (id, poster) => ({ yt: id, poster: poster ? `/reels/thumbnails/${poster}.jpg` : `https://i.ytimg.com/vi/${id}/hqdefault.jpg` });
const mp4 = (f) => ({ mp4: `/reels/${f}.mp4`, poster: `/reels/thumbnails/${f}.jpg` });
const GROUPS = [
  { title: 'Ad creative edits', text: 'High-impact ad creatives built for engagement and results.', name: 'Ad Creative', cols: 6,
    items: [mp4('AdCreative1'), mp4('AdCreative2'), mp4('AdCreative3'), mp4('AdCreative4'), yt('heVdsUsweTo', 'AdCreative5'), yt('29f5f7rdlIE', 'AdCreative6')] },
  { title: 'Client projects', text: 'Edits delivered for real brands and creators.', name: 'Client Project', cols: 6,
    items: [yt('WpEUxsWEaUE', 'WpEUxsWEaUE'), mp4('ClientProject2'), mp4('ClientProject3'), mp4('ClientProject4'), mp4('ClientProject5'), yt('-X1fttKBTiY', 'ClientProject6')] },
  { title: 'Podcast reels', text: 'Short vertical edits that hold attention to the end.', name: 'Podcast Reel', cols: 5,
    items: [yt('2hfWCmPFn3Y', '2hfWCmPFn3Y'), mp4('DUvK1QQkncV'), yt('5IDNjfzogoM'), mp4('DWWKSi5AZtr'), mp4('Db-wLOjvz0S')] },
  { title: 'YouTube podcast edits', text: 'Long-form podcast edits, cut for clarity and story.', name: 'YouTube Podcast', cols: 3, wide: true,
    items: [yt('nGV715T0Jos'), yt('DlgBadG_msg'), yt('OP4VtEeu6t8')] },
];
const still = matchMedia('(prefers-reduced-motion: reduce)');
export function buildWork(root) {
  const dlg = document.getElementById('player'), box = dlg.querySelector('div');
  dlg.querySelector('button').onclick = () => dlg.close(); dlg.onclick = (e) => { if (e.target === dlg) dlg.close(); }; dlg.onclose = () => box.replaceChildren();
  for (const g of GROUPS) {
    const s = document.createElement('section'); s.className = 'group' + (g.wide ? ' wide' : '');
    s.innerHTML = `<h2>${g.title}</h2><p>${g.text}</p><div class="row" style="grid-template-columns:repeat(${g.cols},1fr)"></div>`;
    g.items.forEach((it, i) => {
      const b = document.createElement('button'), name = `${g.name} ${i + 1}`; b.className = 'panel'; b.type = 'button'; b.setAttribute('aria-label', `Play ${name}`);
      b.innerHTML = `<img src="${it.poster}" alt="" loading="lazy" decoding="async">${it.mp4 ? `<video src="${it.mp4}" muted loop playsinline preload="none"></video>` : ''}<span>${name}</span>`;
      const v = b.querySelector('video');
      if (v) { v.onplaying = () => v.classList.add('on'); b.onmouseenter = () => { if (!still.matches) v.play().catch(() => {}); }; b.onmouseleave = () => { v.pause(); v.classList.remove('on'); }; }
      b.onclick = () => {
        dlg.className = g.wide ? 'wide' : '';
        if (it.yt) { const f = document.createElement('iframe'); f.src = `https://www.youtube.com/embed/${it.yt}?autoplay=1&playsinline=1`; f.allow = 'autoplay; fullscreen; encrypted-media'; f.title = name; box.append(f); }
        else { const f = document.createElement('video'); f.src = it.mp4; f.controls = f.autoplay = true; box.append(f); }
        dlg.showModal();
      };
      s.querySelector('.row').append(b);
    });
    root.append(s);
  }
  root.insertAdjacentHTML('beforeend', `<section id="contact"><h2>Let’s work together</h2><p>Have footage that needs a story? Send it over and let’s make something people watch to the end.</p>
    <nav><a class="btn solid" href="https://wa.me/919787357501" target="_blank" rel="noopener noreferrer">WhatsApp</a><a class="btn" href="https://www.instagram.com/wikki22vignesh/" target="_blank" rel="noopener noreferrer">Instagram</a><a class="mail" href="mailto:vickyonreel@gmail.com">vickyonreel@gmail.com</a></nav></section>`);
}
