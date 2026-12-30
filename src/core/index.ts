import { auditWorkspaceCode } from './audit.ts';
import type { AuditOptions } from './audit.ts';
import { checkVccGraph } from './checker.ts';
import { buildVccGraph } from './graph.ts';
import { loadWorkspaceSpecs } from './workspace.ts';
import type { CodeAuditReport, Diagnostic, VccGraph } from './types.ts';

export * from './types.ts';
export * from './type-refs.ts';
export * from './version.ts';
export * from './parser.ts';
export * from './workspace.ts';
export * from './graph.ts';
export * from './checker.ts';
export * from './query.ts';
export * from './audit.ts';
export * from './diff.ts';
export * from './tooling.ts';

export interface CompileWorkspaceResult {
  ok: boolean;
  graph: VccGraph;
  diagnostics: Diagnostic[];
  audit?: CodeAuditReport;
}

export function compileWorkspace(
  rootDir: string,
  options: { audit?: boolean; auditOptions?: AuditOptions } = {},
): CompileWorkspaceResult {
  const { rootDir: absRoot, specs, diagnostics: parseDiagnostics } = loadWorkspaceSpecs(rootDir);
  const graph = buildVccGraph(absRoot, specs, parseDiagnostics);
  const specDiagnostics = checkVccGraph(graph);

  let audit: CodeAuditReport | undefined;
  let allDiagnostics = [...specDiagnostics];

  if (options.audit) {
    audit = auditWorkspaceCode(graph, options.auditOptions);
    allDiagnostics = [...specDiagnostics, ...audit.diagnostics];
    graph.diagnostics = allDiagnostics;
  }

  return {
    ok: allDiagnostics.every((d) => d.severity !== 'error'),
    graph,
    diagnostics: allDiagnostics,
    audit,
  };
}
