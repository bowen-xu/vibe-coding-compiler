export type ThemeName = 'midnight' | 'paper';

export function getThemeCss(theme: ThemeName): string {
  const isPaper = theme === 'paper';
  const vars = isPaper
    ? '--bg:#f6f5f0;--card:#ffffff;--text:#18181b;--muted:#52525b;--accent:#4f46e5;--border:#e4e4e7;'
    : '--bg:#0f1117;--card:#171b24;--text:#f4f4f5;--muted:#a1a1aa;--accent:#60a5fa;--border:#272c3a;';

  return `:root{${vars}}
*{box-sizing:border-box}
body{margin:0;background:var(--bg);color:var(--text);font-family:-apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,sans-serif;height:100vh;display:flex;flex-direction:column}
.deck{flex:1;display:flex;align-items:center;justify-content:center;padding:40px}
.slide{display:none;width:min(920px,92vw);min-height:480px;background:var(--card);border:1px solid var(--border);border-radius:18px;padding:56px 64px;box-shadow:0 24px 60px rgba(0,0,0,.22);flex-direction:column;justify-content:center}
.slide.active{display:flex}
.slide h1{margin:0 0 12px;font-size:44px;letter-spacing:-.02em;line-height:1.15}
.slide h2{margin:0 0 28px;font-size:22px;font-weight:500;color:var(--accent)}
.slide p{margin:0 0 16px;font-size:20px;line-height:1.6;color:var(--muted)}
.slide ul{margin:12px 0 0;padding-left:26px;font-size:22px;line-height:1.75}
.slide li::marker{color:var(--accent)}
.bar{height:4px;background:var(--border)}.bar-fill{height:100%;background:var(--accent);transition:width .2s ease}
.controls{display:flex;align-items:center;justify-content:space-between;padding:12px 24px;border-top:1px solid var(--border);font-size:13px;color:var(--muted)}
.controls button{background:var(--card);color:var(--text);border:1px solid var(--border);border-radius:8px;padding:6px 14px;cursor:pointer;margin-left:8px}
.controls button:hover{border-color:var(--accent)}`;
}
