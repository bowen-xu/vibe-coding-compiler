#!/usr/bin/env node
import { readFileSync, realpathSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  compileWorkspace,
  computeCompilationPlan,
  computeImpact,
  getOverview,
  getVccVersionInfo,
  getWriteFence,
  searchGraph,
  sliceAlgorithmContext,
} from './core/index.mjs';
                                                                
import { startWebServer } from './web/server.mjs';

                      
                  
                        
                                          
 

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
        if (next && !next.startsWith('--') && ['depth', 'kind', 'port', 'host', 'dir', 'test-results'].includes(key)) {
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
    const exp = n.exportedAlgorithms.map((a) => a.id.split('/').pop()).join(', ');
    const lang = n.language ? ` [${n.language}]` : '';
    lines.push(
      `${pad}- [${n.health.toUpperCase()}] ${n.id}${lang} (${n.target}) — ${n.responsibility.split('\n')[0] ?? ''}`,
    );
    if (exp) lines.push(`${pad}    exports: ${exp}`);
    if (n.children.length > 0) {
      lines.push(formatOverviewTree(n.children, indent + 1));
    }
  }
  return lines.join('\n');
}

function printHelp()       {
  console.log(`VCC — Vibe Coding Compiler CLI (v0.1)

Usage:
  vcc check [dir] [--json]                         Validate .gnd.md specs and graph rules
  vcc audit [dir] [--test-results file] [--json]   Validate specs + audit target code & 1:1 tests
  vcc graph [dir] [--audit]                        Emit canonical VccGraph JSON
  vcc overview [dir] [--depth N] [--json]          Progressive module hierarchy overview
  vcc search [query] [--dir dir] [--kind K] [--exported] [--json]
                                                   Search modules, algorithms, invariants, testcases
  vcc slice <algorithm-id> [dir] [--json]          Extract minimal context slice & write fence
  vcc impact <node-id> [dir] [--json]              Compute downstream blast radius
  vcc plan [dir] [--json]                          Compute topological compilation levels
  vcc fence <algorithm-id> [dir] [--json]          Output writable file allowlist for an algorithm
  vcc serve [dir] [--port 4173] [--audit]          Launch interactive WebUI graph visualizer
  vcc version [--json]                             Print VCC compiler and GND spec version`);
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

  const resolveDir = (fallbackPosIndex        )         =>
    resolve(typeof flags.dir === 'string' ? flags.dir : positionals[fallbackPosIndex] ?? process.cwd());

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
      ['module', 'algorithm', 'invariant', 'testcase'].includes(flags.kind)
        ? (flags.kind                                                     )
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
      console.error('Usage: vcc slice <algorithm-id> [dir] [--json]');
      return 2;
    }
    const dir = resolveDir(1);
    const result = compileWorkspace(dir);
    const slice = sliceAlgorithmContext(result.graph, algId);
    if (!slice) {
      console.error(`Algorithm "${algId}" not found.`);
      return 1;
    }
    console.log(JSON.stringify(slice, null, 2));
    return 0;
  }

  if (command === 'fence') {
    const algId = positionals[0];
    if (!algId) {
      console.error('Usage: vcc fence <algorithm-id> [dir] [--json]');
      return 2;
    }
    const dir = resolveDir(1);
    const result = compileWorkspace(dir);
    const fence = getWriteFence(result.graph, algId);
    if (!fence) {
      console.error(`Algorithm "${algId}" not found.`);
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
      console.error('Usage: vcc impact <node-id> [dir] [--json]');
      return 2;
    }
    const dir = resolveDir(1);
    const result = compileWorkspace(dir);
    const impact = computeImpact(result.graph, nodeId);
    if (!impact) {
      console.error(`Node "${nodeId}" not found.`);
      return 1;
    }
    console.log(JSON.stringify(impact, null, 2));
    return 0;
  }

  if (command === 'plan') {
    const dir = resolveDir(0);
    const result = compileWorkspace(dir);
    const plan = computeCompilationPlan(result.graph);
    if (asJson) {
      console.log(JSON.stringify(plan, null, 2));
    } else {
      if (plan.hasCycle) {
        console.log(`CYCLE DETECTED: ${plan.cycleNodes.join(', ')}`);
      }
      for (const lvl of plan.levels) {
        console.log(
          `Level ${lvl.level}: ${lvl.algorithms.map((a) => a.id).join(', ')}`,
        );
      }
    }
    return plan.hasCycle ? 1 : 0;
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
