import { auditWorkspaceCode } from './audit.mjs';
                                               
import { checkVccGraph } from './checker.mjs';
import { buildVccGraph } from './graph.mjs';
import { loadWorkspaceSpecs } from './workspace.mjs';
                                                                        

export * from './types.mjs';
export * from './type-refs.mjs';
export * from './version.mjs';
export * from './parser.mjs';
export * from './workspace.mjs';
export * from './graph.mjs';
export * from './checker.mjs';
export * from './query.mjs';
export * from './audit.mjs';
export * from './diff.mjs';
export * from './tooling.mjs';

                                         
              
                  
                            
                          
 

export function compileWorkspace(
  rootDir        ,
  options                                                   = {},
)                         {
  const { rootDir: absRoot, specs, diagnostics: parseDiagnostics } = loadWorkspaceSpecs(rootDir);
  const graph = buildVccGraph(absRoot, specs, parseDiagnostics);
  const specDiagnostics = checkVccGraph(graph);

  let audit                             ;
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
