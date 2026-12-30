export function renderWebUiHtml()         {
  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>VCC — Architecture Graph Visualizer</title>
  <style>
    :root {
      --bg: #0f1115;
      --surface: #171a21;
      --surface-2: #1e222b;
      --surface-3: #252b36;
      --border: #2c3342;
      --border-strong: #3d4659;
      --text: #e6e9f0;
      --muted: #939db0;
      --accent: #5b9cf6;
      --accent-soft: rgba(91, 156, 246, 0.14);
      --green: #38c172;
      --green-soft: rgba(56, 193, 114, 0.14);
      --amber: #f5a623;
      --amber-soft: rgba(245, 166, 35, 0.14);
      --red: #f25f5c;
      --red-soft: rgba(242, 95, 92, 0.15);
      --purple: #a78bfa;
      --mono: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
      --sans: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
    }
    * { box-sizing: border-box; }
    html, body {
      margin: 0; padding: 0; width: 100%; height: 100%;
      background: var(--bg); color: var(--text); font-family: var(--sans);
      overflow: hidden; font-size: 13px;
    }
    .app { display: flex; flex-direction: column; height: 100vh; }
    .topbar {
      height: 50px; background: var(--surface); border-bottom: 1px solid var(--border);
      display: flex; align-items: center; justify-content: space-between;
      padding: 0 14px; gap: 12px; flex-shrink: 0;
    }
    .brand { display: flex; align-items: center; gap: 10px; font-weight: 600; }
    .brand-badge {
      background: var(--accent-soft); color: var(--accent); border: 1px solid rgba(91,156,246,0.35);
      border-radius: 6px; padding: 2px 7px; font-family: var(--mono); font-size: 11px;
    }
    .status-pill {
      display: inline-flex; align-items: center; gap: 6px; padding: 3px 9px;
      border-radius: 999px; font-size: 12px; font-weight: 500;
    }
    .status-pill.ok { background: var(--green-soft); color: var(--green); }
    .status-pill.err { background: var(--red-soft); color: var(--red); }
    .toolbar { display: flex; align-items: center; gap: 8px; }
    .search-input {
      background: var(--bg); color: var(--text); border: 1px solid var(--border);
      border-radius: 7px; padding: 5px 10px; width: 220px; font-size: 12px; outline: none;
    }
    .search-input:focus { border-color: var(--accent); }
    .btn {
      background: var(--surface-2); color: var(--text); border: 1px solid var(--border);
      border-radius: 7px; padding: 5px 10px; font-size: 12px; cursor: pointer;
      display: inline-flex; align-items: center; gap: 5px;
    }
    .btn:hover { background: var(--surface-3); border-color: var(--border-strong); }
    .btn.active { background: var(--accent-soft); border-color: var(--accent); color: var(--accent); }

    .main { display: flex; flex: 1; min-height: 0; position: relative; }
    .canvas-wrap {
      flex: 1; position: relative; overflow: hidden; cursor: grab;
      background-image: radial-gradient(rgba(255,255,255,0.05) 1px, transparent 1px);
      background-size: 20px 20px;
    }
    .canvas-wrap.dragging { cursor: grabbing; }
    .viewport {
      position: absolute; top: 0; left: 0; transform-origin: 0 0;
      padding: 40px; min-width: 100%; min-height: 100%;
    }
    .edges-layer {
      position: absolute; top: 0; left: 0; width: 100%; height: 100%;
      pointer-events: none; overflow: visible; z-index: 20;
    }
    .graph-roots {
      display: flex; flex-wrap: wrap; gap: 28px; align-items: flex-start;
      position: relative; z-index: 10;
    }

    /* Compound Module Card */
    .module-box {
      background: rgba(23, 26, 33, 0.92); border: 1.5px solid var(--border-strong);
      border-radius: 12px; min-width: 260px; max-width: 960px;
      box-shadow: 0 8px 24px rgba(0,0,0,0.3); transition: border-color 0.15s, box-shadow 0.15s;
    }
    .module-box.depth-1 { background: rgba(28, 32, 41, 0.94); }
    .module-box.depth-2 { background: rgba(34, 39, 50, 0.96); }
    .module-box.health-error { border-color: var(--red); }
    .module-box.health-warning { border-color: var(--amber); }
    .module-box.selected { border-color: var(--accent); box-shadow: 0 0 0 2px var(--accent-soft); }
    .module-box.dimmed { opacity: 0.25; }
    .module-box.impacted { box-shadow: 0 0 0 2px var(--amber); }

    .module-header {
      padding: 10px 12px; border-bottom: 1px solid var(--border);
      display: flex; align-items: center; justify-content: space-between; gap: 8px;
      cursor: pointer; user-select: none;
    }
    .module-header:hover { background: rgba(255,255,255,0.03); border-radius: 10px 10px 0 0; }
    .module-title-row { display: flex; align-items: center; gap: 7px; min-width: 0; }
    .collapse-btn {
      width: 20px; height: 20px; border-radius: 5px; border: 1px solid var(--border);
      background: var(--bg); color: var(--muted); font-family: var(--mono);
      display: inline-flex; align-items: center; justify-content: center; cursor: pointer;
      flex-shrink: 0; font-size: 11px;
    }
    .collapse-btn:hover { color: var(--text); border-color: var(--accent); }
    .health-dot { width: 8px; height: 8px; border-radius: 50%; flex-shrink: 0; }
    .health-dot.healthy { background: var(--green); }
    .health-dot.warning { background: var(--amber); }
    .health-dot.error { background: var(--red); }
    .module-id { font-family: var(--mono); font-weight: 600; font-size: 12.5px; }
    .module-meta { font-size: 11px; color: var(--muted); display: flex; gap: 6px; align-items: center; }
    .module-desc {
      padding: 7px 12px 2px; color: var(--muted); font-size: 11.5px;
      max-width: 440px; line-height: 1.4;
    }
    .module-body { padding: 12px; display: flex; flex-direction: column; gap: 12px; }
    .module-algs { display: flex; flex-wrap: wrap; gap: 10px; }
    .module-children { display: flex; flex-wrap: wrap; gap: 16px; align-items: flex-start; }

    /* Algorithm Node Card */
    .alg-node {
      background: var(--surface-2); border: 1px solid var(--border-strong);
      border-radius: 9px; padding: 8px 10px; min-width: 175px; max-width: 240px;
      cursor: pointer; user-select: none; position: relative;
      transition: transform 0.1s, border-color 0.15s, box-shadow 0.15s;
    }
    .alg-node:hover { border-color: var(--accent); }
    .alg-node.internal { border-style: dashed; }
    .alg-node.health-error { border-color: var(--red); background: rgba(242,95,92,0.08); }
    .alg-node.health-warning { border-color: var(--amber); }
    .alg-node.selected { border-color: var(--accent); box-shadow: 0 0 0 2px var(--accent-soft); }
    .alg-node.dimmed { opacity: 0.25; }
    .alg-node.impacted { box-shadow: 0 0 0 2px var(--amber); }
    .alg-top { display: flex; align-items: center; justify-content: space-between; gap: 6px; }
    .alg-name { font-family: var(--mono); font-size: 12px; font-weight: 600; overflow: hidden; text-overflow: ellipsis; }
    .vis-tag {
      font-family: var(--mono); font-size: 10px; padding: 1px 5px; border-radius: 4px;
      text-transform: uppercase;
    }
    .vis-tag.export { background: var(--accent-soft); color: var(--accent); }
    .vis-tag.internal { background: rgba(147,157,176,0.14); color: var(--muted); }
    .vis-tag.unregistered { background: var(--red-soft); color: var(--red); }
    .alg-sub {
      margin-top: 5px; font-size: 11px; color: var(--muted);
      display: flex; justify-content: space-between; gap: 8px;
    }

    /* Legend overlay */
    .legend {
      position: absolute; bottom: 14px; left: 14px; z-index: 30;
      background: rgba(23,26,33,0.92); border: 1px solid var(--border);
      border-radius: 9px; padding: 8px 12px; display: flex; gap: 14px; font-size: 11px; color: var(--muted);
    }
    .legend-item { display: inline-flex; align-items: center; gap: 6px; }
    .line-swatch { width: 18px; height: 2px; display: inline-block; }

    /* Inspector Sidebar */
    .inspector {
      width: 400px; flex-shrink: 0; background: var(--surface);
      border-left: 1px solid var(--border); display: flex; flex-direction: column; min-height: 0;
    }
    .inspector-head {
      padding: 12px 14px; border-bottom: 1px solid var(--border);
      display: flex; flex-direction: column; gap: 6px;
    }
    .inspector-title { font-family: var(--mono); font-weight: 600; font-size: 13.5px; word-break: break-all; }
    .tabs { display: flex; border-bottom: 1px solid var(--border); padding: 0 10px; gap: 4px; }
    .tab {
      padding: 8px 10px; font-size: 12px; color: var(--muted); cursor: pointer;
      border-bottom: 2px solid transparent;
    }
    .tab:hover { color: var(--text); }
    .tab.active { color: var(--accent); border-bottom-color: var(--accent); font-weight: 500; }
    .inspector-body {
      flex: 1; overflow-y: auto; padding: 14px; display: flex; flex-direction: column; gap: 14px;
    }
    .section-label {
      font-size: 11px; text-transform: uppercase; letter-spacing: 0.05em;
      color: var(--muted); margin-bottom: 6px; font-weight: 600;
    }
    .card {
      background: var(--surface-2); border: 1px solid var(--border);
      border-radius: 8px; padding: 10px; font-size: 12px; line-height: 1.5;
    }
    .inv-item, .tc-item, .diag-item {
      padding: 7px 9px; border-radius: 7px; border: 1px solid var(--border);
      background: var(--bg); margin-bottom: 6px; font-size: 12px;
    }
    .diag-item.error { border-left: 3px solid var(--red); }
    .diag-item.warning { border-left: 3px solid var(--amber); }
    .code-badge { font-family: var(--mono); font-size: 11px; color: var(--accent); font-weight: 600; }
    .code-badge.err { color: var(--red); }
    .code-badge.ok { color: var(--green); }
    pre.raw-md {
      margin: 0; white-space: pre-wrap; word-break: break-word;
      font-family: var(--mono); font-size: 11.5px; line-height: 1.5;
      background: var(--bg); border: 1px solid var(--border); border-radius: 8px; padding: 10px;
    }
    .empty-state { color: var(--muted); text-align: center; padding: 24px 12px; }
  </style>
</head>
<body>
  <div class="app">
    <header class="topbar">
      <div class="brand">
        <span class="brand-badge">VCC</span>
        <span>Architecture Graph</span>
        <span id="status-pill" class="status-pill ok">Loading...</span>
        <span id="summary-counts" style="color:var(--muted);font-size:12px;"></span>
      </div>
      <div class="toolbar">
        <input id="search" class="search-input" placeholder="Search module, algorithm, INV, TC..." />
        <button id="btn-toggle-calls" class="btn active">Calls</button>
        <button id="btn-toggle-deps" class="btn active">Depends</button>
        <button id="btn-expand-all" class="btn">Expand All</button>
        <button id="btn-collapse-l1" class="btn">L0-L1</button>
        <button id="btn-reset-view" class="btn">Reset View</button>
      </div>
    </header>

    <div class="main">
      <div id="canvas-wrap" class="canvas-wrap">
        <div id="viewport" class="viewport">
          <svg id="edges-layer" class="edges-layer">
            <defs>
              <marker id="arrow-call" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
                <path d="M 0 1 L 10 5 L 0 9 z" fill="#5b9cf6" />
              </marker>
              <marker id="arrow-dep" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
                <path d="M 0 1 L 10 5 L 0 9 z" fill="#a78bfa" />
              </marker>
              <marker id="arrow-viol" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
                <path d="M 0 1 L 10 5 L 0 9 z" fill="#f25f5c" />
              </marker>
            </defs>
          </svg>
          <div id="graph-roots" class="graph-roots"></div>
        </div>
        <div class="legend">
          <span class="legend-item"><span class="line-swatch" style="background:#5b9cf6"></span>CALLS (nested)</span>
          <span class="legend-item"><span class="line-swatch" style="background:#a78bfa;border-top:2px dashed #a78bfa;height:0"></span>DEPENDS</span>
          <span class="legend-item"><span class="line-swatch" style="background:#f25f5c"></span>VIOLATION</span>
          <span class="legend-item"><span class="health-dot healthy"></span>Healthy</span>
          <span class="legend-item"><span class="health-dot warning"></span>Warning</span>
          <span class="legend-item"><span class="health-dot error"></span>Error</span>
        </div>
      </div>

      <aside class="inspector">
        <div class="inspector-head">
          <div id="inspector-title" class="inspector-title">Workspace Overview</div>
          <div id="inspector-sub" style="font-size:11.5px;color:var(--muted);">Click any module or algorithm node to inspect.</div>
        </div>
        <div class="tabs">
          <div class="tab active" data-tab="overview">Details</div>
          <div class="tab" data-tab="diagnostics">Diagnostics <span id="diag-badge"></span></div>
          <div class="tab" data-tab="agent">Agent Slice / Impact</div>
          <div class="tab" data-tab="spec">.gnd</div>
        </div>
        <div id="inspector-body" class="inspector-body"></div>
      </aside>
    </div>
  </div>

  <script>
    const state = {
      data: null,
      selectedId: null,
      selectedKind: null,
      activeTab: 'overview',
      collapsed: new Set(),
      showCalls: true,
      showDeps: true,
      searchQuery: '',
      impactSet: new Set(),
      agentCache: {},
      pan: { x: 0, y: 0 },
      scale: 1,
      dragging: false,
      dragStart: { x: 0, y: 0 },
    };

    const $roots = document.getElementById('graph-roots');
    const $svg = document.getElementById('edges-layer');
    const $viewport = document.getElementById('viewport');
    const $canvasWrap = document.getElementById('canvas-wrap');
    const $inspectorBody = document.getElementById('inspector-body');
    const $inspectorTitle = document.getElementById('inspector-title');
    const $inspectorSub = document.getElementById('inspector-sub');
    const $statusPill = document.getElementById('status-pill');
    const $summaryCounts = document.getElementById('summary-counts');
    const $diagBadge = document.getElementById('diag-badge');

    function esc(str) {
      return String(str ?? '').replace(/[&<>"']/g, (c) => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
    }

    function applyTransform() {
      $viewport.style.transform = \`translate(\${state.pan.x}px, \${state.pan.y}px) scale(\${state.scale})\`;
    }

    async function fetchGraph() {
      const res = await fetch('/api/graph');
      state.data = await res.json();
      state.agentCache = {};
      renderAll();
    }

    function matchesSearch(node) {
      const q = state.searchQuery.trim().toLowerCase();
      if (!q) return true;
      const text = JSON.stringify(node).toLowerCase();
      return text.includes(q);
    }

    function moduleMatchesSubtree(modId) {
      const graph = state.data.graph;
      const mod = graph.modules[modId];
      if (!mod) return false;
      if (matchesSearch(mod)) return true;
      if ((mod.dataStructureIds || []).some((id) => matchesSearch((graph.dataStructures || {})[id]))) return true;
      if (mod.algorithmIds.some((id) => matchesSearch(graph.algorithms[id]))) return true;
      return mod.childModuleIds.some((cid) => moduleMatchesSubtree(cid));
    }

    function renderModule(modId, depth) {
      const graph = state.data.graph;
      const mod = graph.modules[modId];
      if (!mod) return '';
      const isCollapsed = state.collapsed.has(modId);
      const isSelected = state.selectedId === modId;
      const dimmed = state.searchQuery && !moduleMatchesSubtree(modId);
      const impacted = state.impactSet.has(modId);

      const classes = [
        'module-box',
        \`depth-\${Math.min(depth, 2)}\`,
        \`health-\${mod.health}\`,
        isSelected ? 'selected' : '',
        dimmed ? 'dimmed' : '',
        impacted ? 'impacted' : '',
      ].filter(Boolean).join(' ');

      const hasKids =
        mod.childModuleIds.length > 0 ||
        (mod.dataStructureIds && mod.dataStructureIds.length > 0) ||
        mod.algorithmIds.length > 0;
      const shortDesc = (mod.responsibility || '').split('\\n')[0] || '';

      let bodyHtml = '';
      if (!isCollapsed && hasKids) {
        const dsHtml = (mod.dataStructureIds || []).map((dsId) => renderDataStructure(dsId)).join('');
        const algsHtml = mod.algorithmIds.map((algId) => renderAlgorithm(algId)).join('');
        const childrenHtml = mod.childModuleIds.map((cid) => renderModule(cid, depth + 1)).join('');
        bodyHtml = \`
          <div class="module-body">
            \${dsHtml ? \`<div class="module-algs">\${dsHtml}</div>\` : ''}
            \${algsHtml ? \`<div class="module-algs">\${algsHtml}</div>\` : ''}
            \${childrenHtml ? \`<div class="module-children">\${childrenHtml}</div>\` : ''}
          </div>
        \`;
      }

      return \`
        <div class="\${classes}" data-node-id="\${esc(modId)}" data-node-kind="module">
          <div class="module-header" data-select-id="\${esc(modId)}" data-select-kind="module">
            <div class="module-title-row">
              \${hasKids ? \`<button class="collapse-btn" data-toggle-collapse="\${esc(modId)}">\${isCollapsed ? '+' : '−'}</button>\` : ''}
              <span class="health-dot \${mod.health}"></span>
              <span class="module-id">\${esc(mod.id)}</span>
              \${mod.isArchRoot ? '<span class="vis-tag export">ARCH</span>' : ''}
              \${mod.external ? '<span class="vis-tag internal">EXT</span>' : ''}
              \${mod.declaredLanguage ? \`<span class="vis-tag internal">\${esc(mod.declaredLanguage)}</span>\` : ''}
            </div>
            <div class="module-meta">
              <span>\${(mod.dataStructureIds || []).length} ds</span>
              <span>\${mod.algorithmIds.length} alg</span>
              <span>\${mod.inheritedInvariantIds.length} inv</span>
            </div>
          </div>
          \${shortDesc ? \`<div class="module-desc">\${esc(shortDesc)}</div>\` : ''}
          \${bodyHtml}
        </div>
      \`;
    }

    function renderDataStructure(dsId) {
      const graph = state.data.graph;
      const ds = (graph.dataStructures || {})[dsId];
      if (!ds) return '';
      const isSelected = state.selectedId === dsId;
      const dimmed = state.searchQuery && !matchesSearch(ds);
      const impacted = state.impactSet.has(dsId);
      const auditEntry = state.data.audit?.entries?.find((e) => e.algorithmId === dsId);
      const locLabel = auditEntry && auditEntry.exists ? \`\${auditEntry.lineCount}L\` : '';

      const classes = [
        'alg-node',
        ds.visibility,
        \`health-\${ds.health}\`,
        isSelected ? 'selected' : '',
        dimmed ? 'dimmed' : '',
        impacted ? 'impacted' : '',
      ].filter(Boolean).join(' ');

      return \`
        <div class="\${classes}" data-node-id="\${esc(dsId)}" data-node-kind="data-structure" data-select-id="\${esc(dsId)}" data-select-kind="data-structure">
          <div class="alg-top">
            <span style="display:flex;align-items:center;gap:6px;min-width:0;">
              <span class="health-dot \${ds.health}"></span>
              <span class="alg-name" title="\${esc(ds.id)}">#\${esc(ds.name)}</span>
            </span>
            <span class="vis-tag \${ds.visibility}">\${esc(ds.visibility)}</span>\${ds.external ? ' <span class="vis-tag internal">EXT</span>' : ''}
          </div>
          <div class="alg-sub">
            <span>\${ds.fields.length} fields</span>
            <span>\${esc(locLabel)}</span>
          </div>
        </div>
      \`;
    }

    function renderAlgorithm(algId) {
      const graph = state.data.graph;
      const alg = graph.algorithms[algId];
      if (!alg) return '';
      const shortName = alg.id.split('/').pop();
      const isSelected = state.selectedId === algId;
      const dimmed = state.searchQuery && !matchesSearch(alg);
      const impacted = state.impactSet.has(algId);
      const tcCount = alg.testSuiteIds.reduce((sum, sid) => sum + (graph.testSuites[sid]?.caseIds.length || 0), 0);
      const auditEntry = state.data.audit?.entries?.find((e) => e.algorithmId === algId);
      const locLabel = auditEntry && auditEntry.exists ? \`\${auditEntry.lineCount}L\` : '';

      const classes = [
        'alg-node',
        alg.visibility,
        \`health-\${alg.health}\`,
        isSelected ? 'selected' : '',
        dimmed ? 'dimmed' : '',
        impacted ? 'impacted' : '',
      ].filter(Boolean).join(' ');

      return \`
        <div class="\${classes}" data-node-id="\${esc(algId)}" data-node-kind="algorithm" data-select-id="\${esc(algId)}" data-select-kind="algorithm">
          <div class="alg-top">
            <span style="display:flex;align-items:center;gap:6px;min-width:0;">
              <span class="health-dot \${alg.health}"></span>
              <span class="alg-name" title="\${esc(alg.id)}">\${esc(shortName)}</span>
            </span>
            <span class="vis-tag \${alg.visibility}">\${esc(alg.visibility)}</span>\${alg.external ? ' <span class="vis-tag internal">EXT</span>' : ''}
          </div>
          <div class="alg-sub">
            <span>\${tcCount} TC</span>
            <span>\${esc(locLabel)}</span>
          </div>
        </div>
      \`;
    }

    function drawEdges() {
      const defs = $svg.querySelector('defs').outerHTML;
      if (!state.data) { $svg.innerHTML = defs; return; }
      const graph = state.data.graph;
      const vpRect = $viewport.getBoundingClientRect();
      const paths = [];

      function getAnchor(nodeId) {
        const el = $viewport.querySelector(\`[data-node-id="\${CSS.escape(nodeId)}"]\`);
        if (!el) return null;
        const r = el.getBoundingClientRect();
        return {
          x: (r.left - vpRect.left + r.width / 2) / state.scale,
          y: (r.top - vpRect.top + r.height / 2) / state.scale,
          top: (r.top - vpRect.top) / state.scale,
          bottom: (r.bottom - vpRect.top) / state.scale,
          left: (r.left - vpRect.left) / state.scale,
          right: (r.right - vpRect.left) / state.scale,
        };
      }

      for (const edge of graph.edges) {
        if ((edge.type === 'CALLS' || edge.type === 'USES') && !state.showCalls) continue;
        if (edge.type === 'DEPENDS' && !state.showDeps) continue;
        if (edge.type !== 'CALLS' && edge.type !== 'USES' && edge.type !== 'DEPENDS' && edge.type !== 'VIOLATION') continue;

        const a = getAnchor(edge.from);
        const b = getAnchor(edge.to);
        if (!a || !b) continue;

        const isHighlighted = state.selectedId && (edge.from === state.selectedId || edge.to === state.selectedId);
        const stroke = edge.type === 'VIOLATION' ? '#f25f5c' : edge.type === 'DEPENDS' ? '#a78bfa' : edge.type === 'USES' ? '#22d3ee' : '#5b9cf6';
        const marker = edge.type === 'VIOLATION' ? 'url(#arrow-viol)' : edge.type === 'DEPENDS' ? 'url(#arrow-dep)' : 'url(#arrow-call)';
        const dash = edge.type === 'DEPENDS' ? '6 4' : edge.type === 'USES' ? '3 3' : edge.type === 'VIOLATION' ? '4 3' : '';
        const opacity = state.selectedId ? (isHighlighted ? 0.95 : 0.16) : (edge.type === 'VIOLATION' ? 0.95 : 0.6);
        const width = edge.type === 'VIOLATION' || isHighlighted ? 2.2 : 1.5;

        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const cx1 = a.x + dx * 0.25;
        const cy1 = a.y + (Math.abs(dy) < 40 ? -36 : dy * 0.1);
        const cx2 = b.x - dx * 0.25;
        const cy2 = b.y - (Math.abs(dy) < 40 ? 36 : dy * 0.1);

        paths.push(\`<path d="M \${a.x} \${a.y} C \${cx1} \${cy1}, \${cx2} \${cy2}, \${b.x} \${b.y}" fill="none" stroke="\${stroke}" stroke-width="\${width}" stroke-opacity="\${opacity}" \${dash ? \`stroke-dasharray="\${dash}"\` : ''} marker-end="\${marker}" />\`);
      }

      $svg.innerHTML = defs + paths.join('');
    }

    async function loadAgentInfo(id, kind) {
      if (state.agentCache[id]) return state.agentCache[id];
      const [impactRes, sliceRes] = await Promise.all([
        fetch('/api/impact?id=' + encodeURIComponent(id)),
        (kind === 'algorithm' || kind === 'data-structure') ? fetch('/api/slice?id=' + encodeURIComponent(id)) : Promise.resolve(null),
      ]);
      const impact = impactRes.ok ? await impactRes.json() : null;
      const slice = sliceRes && sliceRes.ok ? await sliceRes.json() : null;
      state.agentCache[id] = { impact, slice };
      state.impactSet = new Set([
        ...(impact?.affectedModules || []),
        ...(impact?.affectedDataStructures || []),
        ...(impact?.affectedAlgorithms || []),
      ]);
      renderGraphOnly();
      renderInspector();
    }

    function renderInspector() {
      if (!state.data) return;
      const graph = state.data.graph;
      const diags = state.data.diagnostics || [];
      const errCount = diags.filter((d) => d.severity === 'error').length;
      $diagBadge.textContent = diags.length ? \`(\${diags.length})\` : '';

      const node = state.selectedId
        ? (state.selectedKind === 'module'
            ? graph.modules[state.selectedId]
            : state.selectedKind === 'data-structure'
              ? (graph.dataStructures || {})[state.selectedId]
              : graph.algorithms[state.selectedId])
        : null;

      if (!node) {
        $inspectorTitle.textContent = 'Workspace Overview';
        $inspectorSub.textContent = \`\${Object.keys(graph.modules).length} modules · \${Object.keys(graph.dataStructures || {}).length} data-structures · \${Object.keys(graph.algorithms).length} algorithms · \${Object.keys(graph.testCases).length} test cases\`;
      } else {
        $inspectorTitle.textContent = node.id;
        $inspectorSub.textContent = \`\${node.nodeType.toUpperCase()} · \${node.language || 'unspecified'} · \${node.relPath} → \${node.target}\`;
      }

      if (state.activeTab === 'diagnostics') {
        const list = node ? diags.filter((d) => d.nodeId === node.id || d.file === node.relPath || d.file === node.target) : diags;
        if (!list.length) {
          $inspectorBody.innerHTML = \`<div class="empty-state">No diagnostics \${node ? 'for this node' : 'in workspace'}. Everything conforms to gnd-spec.</div>\`;
          return;
        }
        $inspectorBody.innerHTML = list.map((d) => \`
          <div class="diag-item \${d.severity}">
            <div style="display:flex;justify-content:space-between;gap:8px;">
              <span class="code-badge \${d.severity === 'error' ? 'err' : ''}">\${esc(d.code)}</span>
              <span style="color:var(--muted);font-family:var(--mono);font-size:11px;">\${esc(d.file || '')}\${d.line ? ':' + d.line : ''}</span>
            </div>
            <div style="margin-top:4px;">\${esc(d.message)}</div>
            \${d.hint ? \`<div style="margin-top:4px;color:var(--muted);font-size:11.5px;">Hint: \${esc(d.hint)}</div>\` : ''}
          </div>
        \`).join('');
        return;
      }

      if (!node) {
        if (state.activeTab === 'agent') {
          $inspectorBody.innerHTML = \`
            <div>
              <div class="section-label">Topological Compilation Plan</div>
              <pre class="raw-md">\${esc(JSON.stringify(state.data.plan, null, 2))}</pre>
            </div>
          \`;
          return;
        }
        $inspectorBody.innerHTML = \`
          <div class="card">
            <div><strong>Root Directory:</strong> <span style="font-family:var(--mono)">\${esc(graph.rootDir)}</span></div>
            <div style="margin-top:6px;"><strong>Status:</strong> \${errCount === 0 ? '<span class="code-badge ok">COMPLIANT</span>' : \`<span class="code-badge err">\${errCount} ERROR(S)</span>\`}</div>
          </div>
          <div class="empty-state">Select any module or algorithm card on the graph to view its contract, inherited invariants, 1:1 test cases, agent context slice, and raw .gnd source.</div>
        \`;
        return;
      }

      if (state.activeTab === 'spec') {
        $inspectorBody.innerHTML = \`<pre class="raw-md">\${esc(node.rawContent)}</pre>\`;
        return;
      }

      if (state.activeTab === 'agent') {
        const cached = state.agentCache[node.id];
        if (!cached) {
          $inspectorBody.innerHTML = '<div class="empty-state">Computing slice & impact...</div>';
          loadAgentInfo(node.id, node.nodeType);
          return;
        }
        $inspectorBody.innerHTML = \`
          <div>
            <div class="section-label">Blast Radius (Impact)</div>
            <pre class="raw-md">\${esc(JSON.stringify(cached.impact, null, 2))}</pre>
          </div>
          \${cached.slice ? \`
          <div>
            <div class="section-label">Minimal Context Slice & Write Fence</div>
            <pre class="raw-md">\${esc(JSON.stringify(cached.slice, null, 2))}</pre>
          </div>\` : ''}
        \`;
        return;
      }

      // Overview / Details tab
      const parts = [];
      const statusEntry = state.data.status?.nodes?.find((n) => n.id === node.id);
      if (statusEntry) {
        const badgeCls = statusEntry.state === 'CLEAN' || statusEntry.state === 'NOTES_ONLY'
          ? 'ok'
          : statusEntry.state === 'DRIFTED'
            ? 'err'
            : '';
        parts.push(\`
          <div>
            <div class="section-label">Incremental Build Status</div>
            <div class="card">
              <span class="code-badge \${badgeCls}">\${esc(statusEntry.state)}</span>
              \${statusEntry.reasons.length ? \`<div style="margin-top:6px;color:var(--muted);">\${statusEntry.reasons.map((r) => esc(r)).join('<br/>')}</div>\` : ''}
            </div>
          </div>
        \`);
      }
      if (node.nodeType === 'module') {
        parts.push(\`
          <div>
            <div class="section-label">Responsibility</div>
            <div class="card">\${esc(node.responsibility || '(none)')}
              \${node.nonGoals.length ? \`<div style="margin-top:8px;color:var(--amber);"><strong>Non-Goals:</strong><br/>\${node.nonGoals.map((g) => '• ' + esc(g)).join('<br/>')}</div>\` : ''}
            </div>
          </div>
        \`);
        if (node.dataStructureIds && node.dataStructureIds.length) {
          parts.push(\`
            <div>
              <div class="section-label">Grounded Data Structures</div>
              \${node.dataStructureIds.map((dsId) => {
                const d = (graph.dataStructures || {})[dsId];
                if (!d) return '';
                return \`<div class="inv-item"><span class="vis-tag \${d.visibility}">\${d.visibility}</span> <span class="code-badge">#\${esc(d.name)}</span> — \${esc(d.description.split('\\n')[0] || '')}</div>\`;
              }).join('')}
            </div>
          \`);
        }
        if (node.depends.length) {
          parts.push(\`
            <div>
              <div class="section-label">Allowed Dependencies</div>
              <div class="card" style="font-family:var(--mono);">\${node.depends.map((d) => esc(d)).join(', ')}</div>
            </div>
          \`);
        }
      } else if (node.nodeType === 'data-structure') {
        parts.push(\`
          <div>
            <div class="section-label">Description & Visibility</div>
            <div class="card">
              <div><span class="vis-tag \${node.visibility}">\${esc(node.visibility)}</span> · Module: <span class="code-badge">\${esc(node.moduleId)}</span></div>
              <div style="margin-top:6px;">\${esc(node.description || '(none)')}</div>
            </div>
          </div>
        \`);
        if (node.fields && node.fields.length) {
          parts.push(\`
            <div>
              <div class="section-label">Fields</div>
              \${node.fields.map((f) => \`<div class="inv-item"><span class="code-badge">\${esc(f.name)}</span> \${f.typeExpr ? \`<span style="color:var(--muted);font-family:var(--mono);font-size:11px;">(\${esc(f.typeExpr)})</span>\` : ''} — \${esc(f.description)}</div>\`).join('')}
            </div>
          \`);
        }
      } else {
        parts.push(\`
          <div>
            <div class="section-label">Description & Signature</div>
            <div class="card">
              <div><span class="vis-tag \${node.visibility}">\${esc(node.visibility)}</span> · Module: <span class="code-badge">\${esc(node.moduleId)}</span></div>
              \${node.description ? \`<div style="margin-top:6px;">\${esc(node.description)}</div>\` : ''}
              <div style="margin-top:6px;"><strong>Input:</strong> \${esc(node.signature.input || '-')}</div>
              <div><strong>Output:</strong> \${esc(node.signature.output || '-')}</div>
              <div><strong>Effects:</strong> \${esc(node.signature.effects || '-')}</div>
            </div>
          </div>
        \`);
        if (node.examples && node.examples.length) {
          parts.push(\`
            <div>
              <div class="section-label">Examples</div>
              \${node.examples.map((ex) => \`
                <div class="card" style="margin-bottom:6px;">
                  <div><strong>Input:</strong> \${esc(ex.input || '-')}</div>
                  <div style="margin-top:4px;"><strong>Output:</strong> \${esc(ex.output || '-')}</div>
                </div>
              \`).join('')}
            </div>
          \`);
        }
        if (node.calleeIds.length) {
          parts.push(\`
            <div>
              <div class="section-label">Nested Algorithm Calls</div>
              <div class="card" style="font-family:var(--mono);">\${node.calleeIds.map((c) => esc(c)).join('<br/>')}</div>
            </div>
          \`);
        }
      }

      if (node.referenceImplementation && node.referenceImplementation.raw) {
        const ref = node.referenceImplementation;
        const linkItems = (ref.links || []).map((l) => {
          const isHttp = /^https?:\\/\\//i.test(l.url || '');
          const anchor = isHttp
            ? \`<a href="\${esc(l.url)}" target="_blank" rel="noopener noreferrer" style="color:var(--accent);text-decoration:underline;">\${esc(l.label)}</a>\`
            : \`<span class="code-badge">\${esc(l.label)}</span> <span style="color:var(--muted);font-family:var(--mono);font-size:11px;">\${esc(l.url)}</span>\`;
          return \`<div class="inv-item">\${anchor}</div>\`;
        }).join('');
        const snippetItems = (ref.snippets || []).map((s) => \`
          <div style="margin-top:6px;">
            \${s.language ? \`<div style="margin-bottom:4px;"><span class="code-badge">\${esc(s.language)}</span></div>\` : ''}
            <pre class="raw-md">\${esc(s.code)}</pre>
          </div>
        \`).join('');
        const fallbackCard = !linkItems && !snippetItems
          ? \`<div class="card" style="white-space:pre-wrap;">\${esc(ref.raw)}</div>\`
          : '';
        parts.push(\`
          <div>
            <div class="section-label">Reference Implementation</div>
            \${linkItems}
            \${snippetItems}
            \${fallbackCard}
          </div>
        \`);
      }

      if (node.notes) {
        parts.push(\`
          <div>
            <div class="section-label">Notes</div>
            <div class="card" style="white-space:pre-wrap;">\${esc(node.notes)}</div>
          </div>
        \`);
      }

      if (node.inheritedInvariantIds.length) {
        parts.push(\`
          <div>
            <div class="section-label">Effective Invariants (Inherited + Local)</div>
            \${node.inheritedInvariantIds.map((invId) => {
              const inv = graph.invariants[invId];
              if (!inv) return '';
              return \`<div class="inv-item"><span class="code-badge">[\${esc(inv.id)}]</span> <span style="color:var(--muted);font-size:11px;">(\${esc(inv.ownerId)})</span><div style="margin-top:3px;">\${esc(inv.statement)}</div></div>\`;
            }).join('')}
          </div>
        \`);
      }

      if (node.testSuiteIds.length) {
        parts.push(\`
          <div>
            <div class="section-label">TestSuites & 1:1 TestCases</div>
            \${node.testSuiteIds.map((sid) => {
              const s = graph.testSuites[sid];
              if (!s) return '';
              return \`
                <div class="card" style="margin-bottom:8px;">
                  <div style="font-family:var(--mono);font-size:11.5px;margin-bottom:6px;"><strong>\${esc(s.name)}</strong> → <span style="color:var(--muted)">\${esc(s.target)}</span></div>
                  \${s.caseIds.map((ckey) => {
                    const tc = graph.testCases[ckey];
                    if (!tc) return '';
                    return \`<div class="tc-item"><span class="code-badge">[\${esc(tc.id)}]</span> <strong>\${esc(tc.title)}</strong> <span style="float:right;font-size:10.5px;color:var(--muted)">\${esc(tc.status)}</span><div style="color:var(--muted);margin-top:2px;">\${esc(tc.description)}</div></div>\`;
                  }).join('')}
                </div>
              \`;
            }).join('')}
          </div>
        \`);
      }

      $inspectorBody.innerHTML = parts.join('');
    }

    function renderGraphOnly() {
      const graph = state.data.graph;
      const roots = graph.rootModuleIds.length ? graph.rootModuleIds : Object.keys(graph.modules);
      $roots.innerHTML = roots.map((id) => renderModule(id, 0)).join('') || '<div class="empty-state">No .gnd specifications found in this workspace.</div>';
      requestAnimationFrame(drawEdges);
    }

    function renderAll() {
      if (!state.data) return;
      const graph = state.data.graph;
      const errs = (state.data.diagnostics || []).filter((d) => d.severity === 'error').length;
      $statusPill.className = 'status-pill ' + (errs === 0 ? 'ok' : 'err');
      $statusPill.textContent = errs === 0 ? 'Spec Valid' : \`\${errs} Error(s)\`;
      $summaryCounts.textContent = \`\${graph.defaultLanguage ? graph.defaultLanguage + ' · ' : ''}\${Object.keys(graph.modules).length} modules · \${Object.keys(graph.dataStructures || {}).length} data-structures · \${Object.keys(graph.algorithms).length} algorithms · \${Object.keys(graph.testCases).length} testcases\`;
      renderGraphOnly();
      renderInspector();
    }

    // Event delegation for graph interactions
    $roots.addEventListener('click', (e) => {
      const toggleBtn = e.target.closest('[data-toggle-collapse]');
      if (toggleBtn) {
        e.stopPropagation();
        const id = toggleBtn.getAttribute('data-toggle-collapse');
        if (state.collapsed.has(id)) state.collapsed.delete(id);
        else state.collapsed.add(id);
        renderGraphOnly();
        return;
      }
      const sel = e.target.closest('[data-select-id]');
      if (sel) {
        e.stopPropagation();
        state.selectedId = sel.getAttribute('data-select-id');
        state.selectedKind = sel.getAttribute('data-select-kind');
        state.impactSet = new Set();
        renderGraphOnly();
        renderInspector();
        loadAgentInfo(state.selectedId, state.selectedKind);
      }
    });

    $canvasWrap.addEventListener('click', (e) => {
      if (e.target === $canvasWrap || e.target === $viewport || e.target === $roots) {
        state.selectedId = null;
        state.selectedKind = null;
        state.impactSet = new Set();
        renderGraphOnly();
        renderInspector();
      }
    });

    // Pan & Zoom
    $canvasWrap.addEventListener('mousedown', (e) => {
      if (e.target.closest('.module-box') || e.target.closest('.alg-node')) return;
      state.dragging = true;
      state.dragStart = { x: e.clientX - state.pan.x, y: e.clientY - state.pan.y };
      $canvasWrap.classList.add('dragging');
    });
    window.addEventListener('mousemove', (e) => {
      if (!state.dragging) return;
      state.pan.x = e.clientX - state.dragStart.x;
      state.pan.y = e.clientY - state.dragStart.y;
      applyTransform();
    });
    window.addEventListener('mouseup', () => {
      state.dragging = false;
      $canvasWrap.classList.remove('dragging');
    });
    $canvasWrap.addEventListener('wheel', (e) => {
      e.preventDefault();
      const delta = e.deltaY > 0 ? 0.92 : 1.08;
      state.scale = Math.min(2.2, Math.max(0.35, state.scale * delta));
      applyTransform();
    }, { passive: false });

    // Toolbar controls
    document.getElementById('search').addEventListener('input', (e) => {
      state.searchQuery = e.target.value;
      renderGraphOnly();
    });
    document.getElementById('btn-toggle-calls').addEventListener('click', (e) => {
      state.showCalls = !state.showCalls;
      e.currentTarget.classList.toggle('active', state.showCalls);
      drawEdges();
    });
    document.getElementById('btn-toggle-deps').addEventListener('click', (e) => {
      state.showDeps = !state.showDeps;
      e.currentTarget.classList.toggle('active', state.showDeps);
      drawEdges();
    });
    document.getElementById('btn-expand-all').addEventListener('click', () => {
      state.collapsed.clear();
      renderGraphOnly();
    });
    document.getElementById('btn-collapse-l1').addEventListener('click', () => {
      if (!state.data) return;
      state.collapsed.clear();
      for (const mod of Object.values(state.data.graph.modules)) {
        if (mod.parentModuleId !== null) state.collapsed.add(mod.id);
      }
      renderGraphOnly();
    });
    document.getElementById('btn-reset-view').addEventListener('click', () => {
      state.pan = { x: 0, y: 0 };
      state.scale = 1;
      applyTransform();
      drawEdges();
    });
    document.querySelectorAll('.tab').forEach((tab) => {
      tab.addEventListener('click', () => {
        document.querySelectorAll('.tab').forEach((t) => t.classList.remove('active'));
        tab.classList.add('active');
        state.activeTab = tab.getAttribute('data-tab');
        renderInspector();
      });
    });
    window.addEventListener('resize', drawEdges);

    // Live reload via SSE
    const es = new EventSource('/api/events');
    es.onmessage = () => fetchGraph();

    fetchGraph();
  </script>
</body>
</html>`;
}
