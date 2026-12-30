import { auditWorkspaceCode } from './audit.mjs';
                                               
import { checkVccGraph } from './checker.mjs';
import { buildVccGraph } from './graph.mjs';
import { computeWorkspaceStatus } from './lock.mjs';
import { loadWorkspaceSpecs } from './workspace.mjs';
             
                  
             
           
                        
                    

export * from './types.mjs';
export * from './type-refs.mjs';
export * from './version.mjs';
export * from './parser.mjs';
export * from './workspace.mjs';
export * from './graph.mjs';
export * from './checker.mjs';
export * from './audit.mjs';
export * from './lock.mjs';
export * from './query.mjs';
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
  let status                                   ;
  let allDiagnostics = [...specDiagnostics];

  if (options.audit) {
    audit = auditWorkspaceCode(graph, options.auditOptions);
    status = computeWorkspaceStatus(graph, {
      audit,
      auditOptions: options.auditOptions,
    });
    allDiagnostics = [...specDiagnostics, ...audit.diagnostics, ...status.diagnostics];
    graph.diagnostics = allDiagnostics;

    for (const diag of status.diagnostics) {
      if (diag.severity === 'warning' && diag.nodeId) {
        const alg = graph.algorithms[diag.nodeId];
        if (alg && alg.health === 'healthy') alg.health = 'warning';
        const ds = graph.dataStructures[diag.nodeId];
        if (ds && ds.health === 'healthy') ds.health = 'warning';
      }
    }
  }

  return {
    ok: allDiagnostics.every((d) => d.severity !== 'error'),
    graph,
    diagnostics: allDiagnostics,
    audit,
    status,
  };
}
