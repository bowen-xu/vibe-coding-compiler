#!/usr/bin/env node
import { existsSync, readFileSync, realpathSync, statSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  compileWorkspace,
  computeCompilationPlan,
  computeImpact,
  diffGraphs,
  findSymbolReferences,
  formatWorkspaceSpecs,
  getOverview,
  getVccVersionInfo,
  getWriteFence,
  loadBaselineGraph,
  lockWorkspace,
  renameWorkspaceNode,
  searchGraph,
  sliceAlgorithmContext,
} from './core/index.mjs';
                                                                                 
import { startWebServer } from './web/server.mjs';

                      
                  
                        
                                          
 

const VALUE_FLAGS = new Set([
  'depth',
  'kind',
  'port',
  'host',
  'dir',
  'root',
  'base',
  'test-results',
]);

function parseArgs(argv          )             {
  const command = argv[0] ?? 'help';
  const positionals           = [];
  const flags                                   = {};

  for (let i = 1; i < argv.length; i += 1) {
    const token = argv[i] ?? '';
    if (token.startsWith('--')) {
      const eqIdx = token.indexOf('=');
      if (eqIdx !== -1) {
        flags[token.slice(2, eqIdx)] = token.slice(eqIdx + 1);
      } else {
        const key = token.slice(2);
        const next = argv[i + 1];
        if (next && !next.startsWith('--') && VALUE_FLAGS.has(key)) {
          flags[key] = next;
          i += 1;
        } else {
          flags[key] = true;
        }
      }
    } else {
      positionals.push(token);
    }
  }

  return { command, positionals, flags };
}

function isExistingDirectory(candidate        )          {
  try {
    return existsSync(candidate) && statSync(candidate).isDirectory();
  } catch {
    return false;
  }
}

function formatDiagnostics(diagnostics              )         {
  if (diagnostics.length === 0) return 'OK: 0 diagnostics.';
  return diagnostics
    .map((d) => {
      const loc = d.file ? `${d.file}${d.line ? `:${d.line}` : ''}` : d.nodeId ?? 'workspace';
      const hint = d.hint ? `\n    Hint: ${d.hint}` : '';
      return `[${d.severity.toUpperCase()}] ${d.code} (${loc}): ${d.message}${hint}`;
    })
    .join('\n');
}

function formatOverviewTree(nodes                , indent = 0)         {
  const lines           = [];
  const pad = '  '.repeat(indent);
  for (const n of nodes) {
    const expDs = n.exportedDataStructures.map((d) => d.name).join(', ');
    const expAlg = n.exportedAlgorithms.map((a) => a.id.split('/').pop()).join(', ');
    const ext = n.external ? ' [EXTERNAL]' : '';
    const lang = n.language ? ` [${n.language}]` : '';
    const targetPart = n.target ? ` (${n.target})` : '';
    lines.push(
      `${pad}- [${n.health.toUpperCase()}] ${n.id}${ext}${lang}${targetPart} — ${n.responsibility.split('\n')[0] ?? ''}`,
    );
    if (expDs) lines.push(`${pad}    data-structures: ${expDs}`);
    if (expAlg) lines.push(`${pad}    exports: ${expAlg}`);
    if (n.children.length > 0) {
      lines.push(formatOverviewTree(n.children, indent + 1));
    }
  }
  return lines.join('\n');
}

function formatGraphDiff(diff                 )         {
  if (!diff.hasChanges) {
    return `No semantic architecture changes compared to ${diff.baseLabel}.`;
  }
  const lines           = [
    `Semantic Architecture Diff vs ${diff.baseLabel}${diff.hasBreakingChanges ? ' [BREAKING]' : ''}:`,
  ];

  for (const m of diff.modules.added) lines.push(`  + module    ${m.id} (${m.file})`);
  for (const m of diff.modules.removed) lines.push(`  - module    ${m.id} (${m.file}) [BREAKING]`);
  for (const m of diff.modules.renamed) lines.push(`  ~ module    ${m.fromId} -> ${m.toId} (${m.fromFile} -> ${m.toFile})`);
  for (const m of diff.modules.modified) {
    lines.push(`  * module    ${m.id}: ${m.changes.join(', ')}`);
  }

  for (const d of diff.dataStructures.added) lines.push(`  + data-str  ${d.id} (${d.name}) [${d.visibility}] (${d.file})`);
  for (const d of diff.dataStructures.removed) {
    lines.push(`  - data-str  ${d.id} (${d.name}) [${d.visibility}] (${d.file})${d.visibility === 'export' ? ' [BREAKING]' : ''}`);
  }
  for (const d of diff.dataStructures.renamed) lines.push(`  ~ data-str  ${d.fromId} -> ${d.toId} (${d.fromFile} -> ${d.toFile})`);
  for (const d of diff.dataStructures.modified) {
    lines.push(`  * data-str  ${d.id} [${d.visibility}]: ${d.changes.join(', ')}${d.breaking ? ' [BREAKING]' : ''}`);
  }

  for (const a of diff.algorithms.added) lines.push(`  + algorithm ${a.id} [${a.visibility}] (${a.file})`);
  for (const a of diff.algorithms.removed) {
    lines.push(`  - algorithm ${a.id} [${a.visibility}] (${a.file})${a.visibility === 'export' ? ' [BREAKING]' : ''}`);
  }
  for (const a of diff.algorithms.renamed) lines.push(`  ~ algorithm ${a.fromId} -> ${a.toId} (${a.fromFile} -> ${a.toFile})`);
  for (const a of diff.algorithms.modified) {
    lines.push(`  * algorithm ${a.id} [${a.visibility}]: ${a.changes.join(', ')}${a.breaking ? ' [BREAKING]' : ''}`);
  }

  for (const inv of diff.invariants.added) lines.push(`  + invariant [${inv.id}] (${inv.ownerId}): ${inv.statement}`);
  for (const inv of diff.invariants.removed) lines.push(`  - invariant [${inv.id}] (${inv.ownerId}): ${inv.statement} [BREAKING]`);
  for (const inv of diff.invariants.modified) lines.push(`  * invariant [${inv.id}] (${inv.ownerId})`);

  return lines.join('\n');
}

function reportMissingNodeWithDirHint(
  command        ,
  nodeLabel        ,
  rawId        ,
  secondPositional         ,
)       {
  if (isExistingDirectory(rawId)) {
    const suggestedId = secondPositional ?? `<${nodeLabel}>`;
    console.error(`Error: "${rawId}" is a directory, not a ${nodeLabel}. Did you swap the arguments?`);
    console.error(
      `Hint: Use "vcc ${command} ${suggestedId} ${rawId}" or "vcc ${command} --root ${rawId} ${suggestedId}".`,
    );
    return;
  }
  console.error(`${nodeLabel === 'algorithm-id' ? 'Algorithm' : 'Node'} "${rawId}" not found.`);
}

function printHelp()       {
  console.log(`VCC — Vibe Coding Compiler CLI (v0.1)

Usage:
  vcc check [root] [--root dir] [--json]                         Validate .gnd specs and graph rules
  vcc audit [root] [--root dir] [--test-results file] [--json]   Validate specs + audit target code, 1:1 tests & lock drift
  vcc status [root] [--root dir] [--json]                        Show incremental build & lockfile drift status
  vcc lock [node-id...] [--root dir] [--test-results file] [--json]
                                                                 Seal verified spec & target hashes into .vcc/lock.json
  vcc graph [root] [--root dir] [--audit]                        Emit canonical VccGraph JSON
  vcc overview [root] [--root dir] [--depth N] [--json]          Progressive module hierarchy overview
  vcc search [query] [--root dir] [--kind K] [--exported] [--json]
                                                                 Search modules, algorithms, invariants, testcases
  vcc slice <node-id> [root] [--root dir] [--incremental] [--json]
                                                                 Extract minimal context slice (+ delta & test policy)
  vcc impact <node-id> [root] [--root dir] [--json]              Compute downstream blast radius
  vcc plan [root] [--root dir] [--dirty] [--json]                Compute topological compilation levels (--dirty for incremental)
  vcc fence <node-id> [root] [--root dir] [--incremental] [--json]
                                                                 Output writable file allowlist for a node
  vcc diff [root] [--root dir] [--base ref|graph.json] [--json]  Semantic architecture diff vs Git ref or baseline JSON
  vcc refs <symbol> [root] [--root dir] [--json]                 Find definitions & references (node, invariant, or type)
  vcc rename <old-id> <new-id> [root] [--root dir] [--dry-run] [--json]
                                                                 Atomically rename module/algorithm and update all links
  vcc fmt [root] [--root dir] [--check] [--json]                 Format .gnd files canonically
  vcc serve [root] [--root dir] [--port 4173] [--audit]          Launch interactive WebUI graph visualizer
  vcc version [--json]                                           Print VCC compiler and GND spec version`);
}

export async function runCli(argv          )                  {
  const { command, positionals, flags } = parseArgs(argv);
  const asJson = flags.json === true;

  if (command === 'help' || command === '--help' || command === '-h') {
    printHelp();
    return 0;
  }

  if (command === 'version' || command === '--version' || command === '-v') {
    const info = getVccVersionInfo();
    if (asJson) {
      console.log(JSON.stringify(info, null, 2));
    } else {
      console.log(`vcc ${info.vccVersion} (gnd-spec v${info.gndSpecVersion}) — ${info.repository}`);
    }
    return 0;
  }

  const resolveDir = (fallbackPosIndex        )         => {
    const explicit =
      typeof flags.root === 'string'
        ? flags.root
        : typeof flags.dir === 'string'
          ? flags.dir
          : undefined;
    return resolve(explicit ?? positionals[fallbackPosIndex] ?? process.cwd());
  };

  if (command === 'check') {
    const dir = resolveDir(0);
    const result = compileWorkspace(dir);
    if (asJson) {
      console.log(
        JSON.stringify(
          {
            ok: result.ok,
            rootDir: result.graph.rootDir,
            counts: {
              modules: Object.keys(result.graph.modules).length,
              dataStructures: Object.keys(result.graph.dataStructures).length,
              algorithms: Object.keys(result.graph.algorithms).length,
              invariants: Object.keys(result.graph.invariants).length,
              testSuites: Object.keys(result.graph.testSuites).length,
              testCases: Object.keys(result.graph.testCases).length,
            },
            diagnostics: result.diagnostics,
          },
          null,
          2,
        ),
      );
    } else {
      console.log(formatDiagnostics(result.diagnostics));
    }
    return result.ok ? 0 : 1;
  }

  if (command === 'audit') {
    const dir = resolveDir(0);
    let testResults                                                 ;
    if (typeof flags['test-results'] === 'string') {
      testResults = JSON.parse(readFileSync(resolve(flags['test-results']), 'utf8'))           
               
                           
       ;
    }
    const result = compileWorkspace(dir, { audit: true, auditOptions: { testResults } });
    if (asJson) {
      console.log(
        JSON.stringify(
          {
            ok: result.ok,
            diagnostics: result.diagnostics,
            audit: result.audit,
            status: result.status,
          },
          null,
          2,
        ),
      );
    } else {
      console.log(formatDiagnostics(result.diagnostics));
    }
    return result.ok ? 0 : 1;
  }

  if (command === 'status') {
    const dir = resolveDir(0);
    const result = compileWorkspace(dir, { audit: true });
    const status = result.status ;
    if (asJson) {
      console.log(JSON.stringify(status, null, 2));
    } else {
      console.log(
        `Lockfile: ${status.lockFile} (${status.lockExists ? 'present' : 'not created yet'}) · Workspace: ${status.clean ? 'CLEAN' : 'DIRTY'}`,
      );
      for (const n of status.nodes) {
        const reasonSuffix = n.reasons.length > 0 ? ` — ${n.reasons.join(' ')}` : '';
        console.log(`  [${n.state}] ${n.kind === 'data-structure' ? '#' : '@'}${n.id} (${n.targetFile})${reasonSuffix}`);
      }
      for (const removed of status.removedLockedDetails) {
        const extra           = [`target: ${removed.targetFile}`];
        if (removed.testFiles.length > 0) extra.push(`tests: ${removed.testFiles.join(', ')}`);
        if (removed.claimedByNodeId) extra.push(`now targeted by ${removed.claimedByNodeId}`);
        console.log(`  [REMOVED_IN_SPEC] ${removed.id} (${extra.join('; ')})`);
      }
    }
    return result.ok ? 0 : 1;
  }

  if (command === 'lock') {
    const hasExplicitRoot = typeof flags.root === 'string' || typeof flags.dir === 'string';
    let dir        ;
    let nodeIds          ;
    if (!hasExplicitRoot && positionals.length === 1 && isExistingDirectory(positionals[0] )) {
      dir = resolve(positionals[0] );
      nodeIds = [];
    } else {
      dir = resolveDir(-1);
      nodeIds = [...positionals];
    }

    let testResults                                                 ;
    if (typeof flags['test-results'] === 'string') {
      testResults = JSON.parse(readFileSync(resolve(flags['test-results']), 'utf8'))           
               
                           
       ;
    }

    const compiled = compileWorkspace(dir);
    const report = lockWorkspace(compiled.graph, {
      nodeIds,
      specDiagnostics: compiled.diagnostics,
      auditOptions: { testResults },
    });
    if (asJson) {
      console.log(JSON.stringify(report, null, 2));
    } else if (!report.ok) {
      console.error(formatDiagnostics(report.diagnostics));
    } else {
      console.log(
        `Locked ${report.lockedNodeIds.length} node(s) in ${report.lockFile}${report.prunedNodeIds.length > 0 ? ` (pruned ${report.prunedNodeIds.length} removed node(s))` : ''}.`,
      );
    }
    return report.ok ? 0 : 1;
  }

  if (command === 'graph') {
    const dir = resolveDir(0);
    const result = compileWorkspace(dir, { audit: flags.audit === true });
    console.log(JSON.stringify(result.graph, null, 2));
    return result.ok ? 0 : 1;
  }

  if (command === 'overview') {
    const dir = resolveDir(0);
    const depth = typeof flags.depth === 'string' ? Number(flags.depth) : 2;
    const result = compileWorkspace(dir);
    const overview = getOverview(result.graph, Number.isFinite(depth) ? depth : 2);
    if (asJson) {
      console.log(JSON.stringify(overview, null, 2));
    } else {
      console.log(formatOverviewTree(overview) || '(no modules found)');
    }
    return 0;
  }

  if (command === 'search') {
    const query = positionals[0] ?? '';
    const dir = resolveDir(1);
    const kind =
      typeof flags.kind === 'string' &&
      ['module', 'data-structure', 'algorithm', 'invariant', 'testcase'].includes(flags.kind)
        ? (flags.kind                                                                        )
        : undefined;
    const result = compileWorkspace(dir);
    const hits = searchGraph(result.graph, {
      query,
      kind,
      exportedOnly: flags.exported === true,
    });
    if (asJson) {
      console.log(JSON.stringify(hits, null, 2));
    } else if (hits.length === 0) {
      console.log('No matches found.');
    } else {
      for (const h of hits) {
        const vis = h.visibility ? ` [${h.visibility}]` : '';
        console.log(`${h.kind.toUpperCase()} ${h.id}${vis} (${h.file}) — ${h.summary}`);
      }
    }
    return 0;
  }

  if (command === 'slice') {
    const algId = positionals[0];
    if (!algId) {
      console.error('Usage: vcc slice <node-id> [root] [--root dir] [--incremental] [--json]');
      return 2;
    }
    const dir = resolveDir(1);
    const result = compileWorkspace(dir);
    const slice = sliceAlgorithmContext(result.graph, algId, {
      incremental: flags.incremental === true,
    });
    if (!slice) {
      reportMissingNodeWithDirHint('slice', 'node-id', algId, positionals[1]);
      return 1;
    }
    console.log(JSON.stringify(slice, null, 2));
    return 0;
  }

  if (command === 'fence') {
    const algId = positionals[0];
    if (!algId) {
      console.error('Usage: vcc fence <node-id> [root] [--root dir] [--incremental] [--json]');
      return 2;
    }
    const dir = resolveDir(1);
    const result = compileWorkspace(dir);
    const fence = getWriteFence(result.graph, algId, {
      incremental: flags.incremental === true,
    });
    if (!fence) {
      reportMissingNodeWithDirHint('fence', 'node-id', algId, positionals[1]);
      return 1;
    }
    if (asJson) {
      console.log(JSON.stringify({ algorithmId: algId, writeFence: fence }, null, 2));
    } else {
      console.log(fence.join('\n'));
    }
    return 0;
  }

  if (command === 'impact') {
    const nodeId = positionals[0];
    if (!nodeId) {
      console.error('Usage: vcc impact <node-id> [root] [--root dir] [--json]');
      return 2;
    }
    const dir = resolveDir(1);
    const result = compileWorkspace(dir);
    const impact = computeImpact(result.graph, nodeId);
    if (!impact) {
      reportMissingNodeWithDirHint('impact', 'node-id', nodeId, positionals[1]);
      return 1;
    }
    console.log(JSON.stringify(impact, null, 2));
    return 0;
  }

  if (command === 'plan') {
    const dir = resolveDir(0);
    const result = compileWorkspace(dir);
    const dirtyOnly = flags.dirty === true;
    const plan = computeCompilationPlan(result.graph, { dirtyOnly });
    if (asJson) {
      console.log(JSON.stringify(plan, null, 2));
    } else {
      if (plan.hasCycle) {
        console.log(`CYCLE DETECTED: ${plan.cycleNodes.join(', ')}`);
      } else if (plan.levels.length === 0) {
        console.log(dirtyOnly ? 'OK: 0 dirty nodes to compile (workspace is up to date).' : '(no compilable nodes)');
      }
      for (const lvl of plan.levels) {
        console.log(
          `Level ${lvl.level}: ${lvl.items.map((it) => `${it.kind === 'data-structure' ? '#' : '@'}${it.id}`).join(', ')}`,
        );
      }
    }
    return plan.hasCycle ? 1 : 0;
  }

  if (command === 'diff') {
    const dir = resolveDir(0);
    const baseSpec = typeof flags.base === 'string' ? flags.base : 'HEAD';
    try {
      const baseline = loadBaselineGraph(dir, baseSpec);
      const current = compileWorkspace(dir);
      const report = diffGraphs(baseline.graph, current.graph, baseline.label);
      if (asJson) {
        console.log(JSON.stringify(report, null, 2));
      } else {
        console.log(formatGraphDiff(report));
      }
      return 0;
    } catch (err         ) {
      console.error(`Failed to compute diff against "${baseSpec}": ${err instanceof Error ? err.message : String(err)}`);
      return 1;
    }
  }

  if (command === 'refs') {
    const symbol = positionals[0];
    if (!symbol) {
      console.error('Usage: vcc refs <symbol> [root] [--root dir] [--json]');
      return 2;
    }
    const dir = resolveDir(1);
    const result = compileWorkspace(dir);
    const report = findSymbolReferences(result.graph, symbol);
    if (report.definitions.length === 0 && report.references.length === 0 && isExistingDirectory(symbol)) {
      reportMissingNodeWithDirHint('refs', 'symbol', symbol, positionals[1]);
      return 1;
    }
    if (asJson) {
      console.log(JSON.stringify(report, null, 2));
    } else if (report.definitions.length === 0 && report.references.length === 0) {
      console.log(`No definitions or references found for "${symbol}".`);
    } else {
      for (const def of report.definitions) {
        const vis = def.visibility ? ` [${def.visibility}]` : '';
        console.log(`DEF ${def.kind.toUpperCase()} ${def.id}${vis} (${def.file}:${def.line}) — ${def.summary}`);
      }
      for (const ref of report.references) {
        const loc = ref.line ? `${ref.file}:${ref.line}` : ref.file;
        console.log(`REF ${ref.kind} ${ref.fromId} (${loc}) — ${ref.detail}`);
      }
    }
    return 0;
  }

  if (command === 'rename') {
    const oldId = positionals[0];
    const newId = positionals[1];
    if (!oldId || !newId) {
      console.error('Usage: vcc rename <old-id> <new-id> [root] [--root dir] [--dry-run] [--json]');
      return 2;
    }
    const dir = resolveDir(2);
    const report = renameWorkspaceNode(dir, oldId, newId, { dryRun: flags['dry-run'] === true });
    if (asJson) {
      console.log(JSON.stringify(report, null, 2));
    } else if (!report.ok) {
      console.error(formatDiagnostics(report.diagnostics));
    } else {
      const prefix = report.dryRun ? '[DRY-RUN] ' : '';
      console.log(`${prefix}Renamed ${report.nodeKind} "${report.oldId}" -> "${report.newId}" (${report.actions.length} actions):`);
      for (const act of report.actions) {
        console.log(`  - ${act.kind}: ${act.from}${act.to ? ` -> ${act.to}` : ''} (${act.description})`);
      }
    }
    return report.ok ? 0 : 1;
  }

  if (command === 'fmt') {
    const dir = resolveDir(0);
    const report = formatWorkspaceSpecs(dir, { checkOnly: flags.check === true });
    if (asJson) {
      console.log(JSON.stringify(report, null, 2));
    } else if (report.changedFiles.length === 0) {
      console.log(`OK: ${report.checkedFiles} .gnd files already formatted.`);
    } else if (report.checkOnly) {
      console.log(`Needs formatting (${report.changedFiles.length} files):\n${report.changedFiles.map((f) => `  - ${f}`).join('\n')}`);
    } else {
      console.log(`Formatted ${report.changedFiles.length} of ${report.checkedFiles} .gnd files:\n${report.changedFiles.map((f) => `  - ${f}`).join('\n')}`);
    }
    return report.ok ? 0 : 1;
  }

  if (command === 'serve') {
    const dir = resolveDir(0);
    const port = typeof flags.port === 'string' ? Number(flags.port) : 4173;
    const host = typeof flags.host === 'string' ? flags.host : '127.0.0.1';
    const running = await startWebServer({
      rootDir: dir,
      port: Number.isFinite(port) ? port : 4173,
      host,
      audit: flags.audit === true,
    });
    console.log(`VCC WebUI running at ${running.url} (watching ${dir})`);
    console.log('Press Ctrl+C to stop.');
    await new Promise      ((resolveWait) => {
      const stop = () => {
        running.close().then(() => resolveWait());
      };
      process.on('SIGINT', stop);
      process.on('SIGTERM', stop);
    });
    return 0;
  }

  console.error(`Unknown command: ${command}`);
  printHelp();
  return 2;
}

function isMainModule()          {
  if (!process.argv[1]) return false;
  try {
    return realpathSync(fileURLToPath(import.meta.url)) === realpathSync(process.argv[1]);
  } catch {
    return fileURLToPath(import.meta.url) === resolve(process.argv[1]);
  }
}

if (isMainModule()) {
  runCli(process.argv.slice(2)).then((code) => {
    process.exitCode = code;
  });
}
