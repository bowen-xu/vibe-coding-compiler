import { parseSlides } from '../parser/parse-slides.ts';
import { getThemeCss } from '../theme/get-theme-css.ts';
import type { ThemeName } from '../theme/get-theme-css.ts';

function escapeHtml(text: string): string {
  return text
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

export function buildDeckHtml(
  markdown: string,
  theme: ThemeName,
): { html: string; slideCount: number } {
  const slides = parseSlides(markdown);
  const css = getThemeCss(theme);
  const slidesHtml = slides
    .map((s, idx) => {
      const sub = s.subtitle ? `<h2>${escapeHtml(s.subtitle)}</h2>` : '';
      const paras = s.paragraphs.map((p) => `<p>${escapeHtml(p)}</p>`).join('');
      const list = s.bullets.length
        ? `<ul>${s.bullets.map((b) => `<li>${escapeHtml(b)}</li>`).join('')}</ul>`
        : '';
      return `<section class="slide${idx === 0 ? ' active' : ''}"><h1>${escapeHtml(s.title)}</h1>${sub}${paras}${list}</section>`;
    })
    .join('\n');

  const html = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width,initial-scale=1" />
<title>${escapeHtml(slides[0]?.title ?? 'Slide Deck')}</title>
<style>${css}</style>
</head>
<body>
<div class="bar"><div id="fill" class="bar-fill" style="width:0%"></div></div>
<main class="deck">${slidesHtml}</main>
<footer class="controls">
  <span id="counter">1 / ${Math.max(1, slides.length)}</span>
  <div>Use ← / → or Space<button id="prev">Prev</button><button id="next">Next</button></div>
</footer>
<script>
const slides=[...document.querySelectorAll('.slide')];let i=0;
function show(n){if(!slides.length)return;i=Math.max(0,Math.min(slides.length-1,n));slides.forEach((s,idx)=>s.classList.toggle('active',idx===i));document.getElementById('counter').textContent=(i+1)+' / '+slides.length;document.getElementById('fill').style.width=((i+1)/slides.length*100)+'%';}
document.getElementById('prev').onclick=()=>show(i-1);
document.getElementById('next').onclick=()=>show(i+1);
window.addEventListener('keydown',e=>{if(e.key==='ArrowRight'||e.key===' ')show(i+1);if(e.key==='ArrowLeft')show(i-1);});
show(0);
</script>
</body>
</html>`;

  return { html, slideCount: slides.length };
}
