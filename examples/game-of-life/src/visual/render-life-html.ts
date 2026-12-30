import type { Grid } from '../engine/step-grid.ts';

function escapeHtml(text: string): string {
  return text
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;');
}

export function renderLifeHtml(initialGrid: Grid, title: string): string {
  const safeTitle = escapeHtml(title);
  const gridJson = JSON.stringify(initialGrid);
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width,initial-scale=1" />
<title>${safeTitle}</title>
<style>
body{margin:0;background:#0b1120;color:#e2e8f0;font-family:system-ui,sans-serif;display:flex;flex-direction:column;align-items:center;padding:28px;gap:14px}
h1{margin:0;font-size:22px}
.bar{display:flex;gap:10px;align-items:center;font-size:13px;color:#94a3b8}
button{background:#1e293b;color:#f8fafc;border:1px solid #334155;border-radius:8px;padding:6px 14px;cursor:pointer}
button:hover{border-color:#38bdf8}
canvas{background:#020617;border:1px solid #334155;border-radius:12px;cursor:crosshair}
</style>
</head>
<body>
<h1>${safeTitle}</h1>
<div class="bar">
  <button id="toggle">Play</button><button id="step">Step</button><button id="clear">Clear</button><button id="reset">Reset Glider</button>
  <span id="meta">Gen 0</span>
</div>
<canvas id="c" width="480" height="480"></canvas>
<script>
const SEED=${gridJson};
let grid=SEED.map(r=>[...r]),gen=0,timer=null;
const c=document.getElementById('c'),ctx=c.getContext('2d'),meta=document.getElementById('meta');
const rows=grid.length,cols=grid[0].length,sz=c.width/cols;
function draw(){let live=0;ctx.clearRect(0,0,c.width,c.height);for(let r=0;r<rows;r++)for(let k=0;k<cols;k++){if(grid[r][k]){live++;ctx.fillStyle='#38bdf8';ctx.fillRect(k*sz+1,r*sz+1,sz-2,sz-2);}else{ctx.strokeStyle='#1e293b';ctx.strokeRect(k*sz,r*sz,sz,sz);}}meta.textContent='Gen '+gen+' · Live '+live;}
function next(){grid=grid.map((row,r)=>row.map((a,k)=>{let n=0;for(let dr=-1;dr<=1;dr++)for(let dc=-1;dc<=1;dc++)if(dr||dc)if(grid[(r+dr+rows)%rows][(k+dc+cols)%cols])n++;return a?(n===2||n===3):n===3;}));gen++;draw();}
c.onclick=e=>{const rect=c.getBoundingClientRect();const k=Math.floor((e.clientX-rect.left)/sz),r=Math.floor((e.clientY-rect.top)/sz);if(grid[r])grid[r][k]=!grid[r][k];draw();};
document.getElementById('step').onclick=next;
document.getElementById('clear').onclick=()=>{grid=grid.map(r=>r.map(()=>false));gen=0;draw();};
document.getElementById('reset').onclick=()=>{grid=SEED.map(r=>[...r]);gen=0;draw();};
document.getElementById('toggle').onclick=e=>{if(timer){clearInterval(timer);timer=null;e.target.textContent='Play';}else{timer=setInterval(next,160);e.target.textContent='Pause';}};
draw();
</script>
</body>
</html>`;
}
