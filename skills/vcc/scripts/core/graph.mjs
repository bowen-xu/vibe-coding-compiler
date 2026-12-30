import { basename, dirname, posix } from 'node:path';
import { resolveSpecLink } from './workspace.mjs';
             
                
             
            
                
             
                      
                   
             
               
                
           
                    

export const KNOWN_CODE_EXTENSIONS = new Set([
  '.ts', '.tsx', '.mts', '.cts',
  '.js', '.jsx', '.mjs', '.cjs',
  '.py', '.go', '.rs', '.java', '.kt', '.swift', '.c', '.cc', '.cpp', '.h', '.hpp', '.cs', '.rb',
]);

export function hasKnownCodeExtension(filePath        )          {
  const normalized = filePath.replace(/\\/g, '/').trim();
  const base = posix.basename(normalized);
  const dotIdx = base.lastIndexOf('.');
  if (dotIdx <= 0) return false;
  return KNOWN_CODE_EXTENSIONS.has(base.slice(dotIdx).toLowerCase());
}

export function resolveAlgorithmTargetPath(rawTarget        , language         )         {
  const normalized = rawTarget.replace(/\\/g, '/').trim();
  if (hasKnownCodeExtension(normalized)) {
    return normalized;
  }

  const base = posix.basename(normalized);
  const dir = posix.dirname(normalized);
  const lang = (language ?? 'typescript').toLowerCase();
  const snakeBase = base.replace(/-/g, '_');

  let fileName        ;
  if (lang === 'python' || lang === 'py') fileName = `${snakeBase}.py`;
  else if (lang === 'go' || lang === 'golang') fileName = `${snakeBase}.go`;
  else if (lang === 'rust' || lang === 'rs') fileName = `${snakeBase}.rs`;
  else if (lang === 'javascript' || lang === 'js') fileName = `${base}.js`;
  else if (lang === 'typescript' || lang === 'ts') fileName = `${base}.ts`;
  else return normalized;

  return dir === '.' ? fileName : `${dir}/${fileName}`;
}

export function resolveSuiteTargetPath(rawTarget        , language         )         {
  const normalized = rawTarget.replace(/\\/g, '/').trim();
  if (hasKnownCodeExtension(normalized)) {
    return normalized;
  }

  const base = posix.basename(normalized);
  const dir = posix.dirname(normalized);
  const lang = (language ?? 'typescript').toLowerCase();
  const snakeBase = base.replace(/[-.]+/g, '_');

  let fileName        ;
  if (lang === 'python' || lang === 'py') {
    fileName = snakeBase.startsWith('test_') ? `${snakeBase}.py` : `test_${snakeBase}.py`;
  } else if (lang === 'go' || lang === 'golang') {
    fileName = snakeBase.endsWith('_test') ? `${snakeBase}.go` : `${snakeBase}_test.go`;
  } else if (lang === 'rust' || lang === 'rs') {
    fileName = snakeBase.endsWith('_test') ? `${snakeBase}.rs` : `${snakeBase}_test.rs`;
  } else if (lang === 'javascript' || lang === 'js') {
    fileName = base.endsWith('.test') ? `${base}.js` : `${base}.test.js`;
  } else if (lang === 'typescript' || lang === 'ts') {
    fileName = base.endsWith('.test') ? `${base}.ts` : `${base}.test.ts`;
  } else {
    return normalized;
  }

  return dir === '.' ? fileName : `${dir}/${fileName}`;
}

function deriveDefaultTestPath(ownerId        , suiteName        , language         )         {
  const safeSuite = suiteName.toLowerCase().replace(/[^a-z0-9-_]+/g, '-');
  const lang = (language ?? 'typescript').toLowerCase();
  const safeOwnerSnake = ownerId.replace(/-/g, '_');
  if (lang === 'python' || lang === 'py') return `tests/${safeOwnerSnake}_${safeSuite.replace(/-/g, '_')}_test.py`;
  if (lang === 'go' || lang === 'golang') return `tests/${safeOwnerSnake}_${safeSuite.replace(/-/g, '_')}_test.go`;
  if (lang === 'rust' || lang === 'rs') return `tests/${safeOwnerSnake}_${safeSuite.replace(/-/g, '_')}_test.rs`;
  if (lang === 'javascript' || lang === 'js') return `tests/${ownerId}.${safeSuite}.test.js`;
  return `tests/${ownerId}.${safeSuite}.test.ts`;
}

export function buildVccGraph(
  rootDir        ,
  specs              ,
  initialDiagnostics               = [],
)           {
  const diagnostics               = [...initialDiagnostics];
  const modules                             = {};
  const algorithms                                = {};
  const invariants                                = {};
  const testSuites                                = {};
  const testCases                               = {};
  const edges              = [];

  const fileToSpec = new Map                    ();
  const moduleSpecs                     = [];
  const algorithmSpecs                        = [];

  for (const spec of specs) {
    fileToSpec.set(spec.filePath, spec);
    if (spec.kind === 'module') {
      if (modules[spec.id] || algorithms[spec.id]) {
        diagnostics.push({
          code: 'ERR_DUPLICATE_ID',
          severity: 'error',
          nodeId: spec.id,
          file: spec.relPath,
          line: 1,
          message: `Duplicate specification ID "${spec.id}".`,
          hint: 'Assign a globally unique "id" to every .gnd file.',
        });
        continue;
      }
      moduleSpecs.push(spec);
      modules[spec.id] = {
        nodeType: 'module',
        isArchRoot: spec.isArchRoot,
        id: spec.id,
        parentModuleId: null,
        filePath: spec.filePath,
        relPath: spec.relPath,
        target: spec.target,
        declaredLanguage: spec.language,
        language: spec.language ?? '',
        depends: [...spec.depends],
        limits: { ...spec.limits },
        responsibility: spec.responsibility,
        nonGoals: [...spec.nonGoals],
        data: [...spec.data],
        localInvariants: [...spec.invariants],
        inheritedInvariantIds: [],
        childModuleIds: [],
        algorithmIds: [],
        testSuiteIds: [],
        contentHash: spec.contentHash,
        health: 'healthy',
        rawContent: spec.rawContent,
      };
    } else {
      if (algorithms[spec.id] || modules[spec.id]) {
        diagnostics.push({
          code: 'ERR_DUPLICATE_ID',
          severity: 'error',
          nodeId: spec.id,
          file: spec.relPath,
          line: 1,
          message: `Duplicate specification ID "${spec.id}".`,
          hint: 'Assign a globally unique "id" to every .gnd file.',
        });
        continue;
      }
      algorithmSpecs.push(spec);
      algorithms[spec.id] = {
        nodeType: 'algorithm',
        id: spec.id,
        moduleId: spec.module,
        visibility: 'unregistered',
        filePath: spec.filePath,
        relPath: spec.relPath,
        target: spec.target,
        declaredLanguage: spec.language,
        language: spec.language ?? '',
        recursive: spec.recursive,
        limits: { ...spec.limits },
        signature: { ...spec.signature },
        stepsRaw: spec.stepsRaw,
        localInvariants: [...spec.invariants],
        inheritedInvariantIds: [],
        calleeIds: [],
        testSuiteIds: [],
        contentHash: spec.contentHash,
        signatureHash: spec.signatureHash,
        health: 'healthy',
        rawContent: spec.rawContent,
      };
    }
  }

  // Register Invariants & TestSuites/TestCases
  function registerInvariantsAndTests(spec            )       {
    for (const inv of spec.invariants) {
      if (invariants[inv.id]) {
        diagnostics.push({
          code: 'ERR_DUPLICATE_INVARIANT',
          severity: 'error',
          nodeId: spec.id,
          file: spec.relPath,
          line: inv.line,
          message: `Duplicate Invariant ID "[${inv.id}]" (already defined on "${invariants[inv.id]?.ownerId}").`,
          hint: 'Use unique invariant IDs across the workspace (e.g., include module prefix).',
        });
        continue;
      }
      invariants[inv.id] = {
        nodeType: 'invariant',
        id: inv.id,
        ownerId: spec.id,
        ownerKind: spec.kind,
        statement: inv.statement,
        file: spec.relPath,
        line: inv.line,
      };
    }

    const suiteIds           = [];
    for (const suite of spec.testSuites) {
      const suiteId = `${spec.id}::suite:${suite.name}`;
      const target = suite.target || deriveDefaultTestPath(spec.id, suite.name);
      const caseIds           = [];

      for (const tc of suite.cases) {
        const tcKey = `${spec.id}::${tc.id}`;
        testCases[tcKey] = {
          nodeType: 'testcase',
          id: tc.id,
          suiteId,
          ownerId: spec.id,
          title: tc.title,
          description: tc.description,
          file: spec.relPath,
          line: tc.line,
          status: 'unknown',
        };
        caseIds.push(tcKey);
      }

      testSuites[suiteId] = {
        nodeType: 'testsuite',
        id: suiteId,
        name: suite.name,
        ownerId: spec.id,
        ownerKind: spec.kind,
        declaredTarget: suite.target,
        target,
        caseIds,
        file: spec.relPath,
        line: suite.line,
      };
      suiteIds.push(suiteId);

      edges.push({
        id: `VERIFIES:${suiteId}->${spec.id}`,
        type: 'VERIFIES',
        from: suiteId,
        to: spec.id,
        file: spec.relPath,
        line: suite.line,
      });
    }

    if (spec.kind === 'module') {
      const mod = modules[spec.id];
      if (mod) mod.testSuiteIds = suiteIds;
    } else {
      const alg = algorithms[spec.id];
      if (alg) alg.testSuiteIds = suiteIds;
    }
  }

  for (const spec of [...moduleSpecs, ...algorithmSpecs]) {
    registerInvariantsAndTests(spec);
  }

  // Wire Module CONTAINS, GROUNDS, and DEPENDS edges
  for (const spec of moduleSpecs) {
    const mod = modules[spec.id];
    if (!mod) continue;

    for (const sub of spec.submodules) {
      const resolvedPath = resolveSpecLink(spec.filePath, sub.link);
      const targetSpec = fileToSpec.get(resolvedPath);
      if (!targetSpec) {
        diagnostics.push({
          code: 'ERR_BROKEN_LINK',
          severity: 'error',
          nodeId: spec.id,
          file: spec.relPath,
          line: sub.line,
          message: `Submodule link "${sub.link}" does not resolve to any .gnd file.`,
          hint: 'Create the referenced submodule .gnd file or fix the relative link path.',
        });
        continue;
      }
      if (targetSpec.kind !== 'module') {
        diagnostics.push({
          code: 'ERR_WRONG_LINK_KIND',
          severity: 'error',
          nodeId: spec.id,
          file: spec.relPath,
          line: sub.line,
          message: `Submodule link "${sub.link}" points to an algorithm ("${targetSpec.id}"), not a module.`,
          hint: 'Move this entry under "Algorithms:" or point to a "kind: module" file.',
        });
        continue;
      }
      const childMod = modules[targetSpec.id];
      if (!childMod) continue;
      if (childMod.parentModuleId && childMod.parentModuleId !== mod.id) {
        diagnostics.push({
          code: 'ERR_MULTIPLE_PARENTS',
          severity: 'error',
          nodeId: childMod.id,
          file: spec.relPath,
          line: sub.line,
          message: `Module "${childMod.id}" is already contained by "${childMod.parentModuleId}" and cannot also be a submodule of "${mod.id}".`,
          hint: 'Each module must have at most one parent module. Use "depends" for cross-references.',
        });
        continue;
      }
      childMod.parentModuleId = mod.id;
      if (!mod.childModuleIds.includes(childMod.id)) {
        mod.childModuleIds.push(childMod.id);
      }
      edges.push({
        id: `CONTAINS:${mod.id}->${childMod.id}`,
        type: 'CONTAINS',
        from: mod.id,
        to: childMod.id,
        file: spec.relPath,
        line: sub.line,
      });
    }

    for (const algRef of spec.algorithms) {
      const resolvedPath = resolveSpecLink(spec.filePath, algRef.link);
      const targetSpec = fileToSpec.get(resolvedPath);
      if (!targetSpec) {
        diagnostics.push({
          code: 'ERR_BROKEN_LINK',
          severity: 'error',
          nodeId: spec.id,
          file: spec.relPath,
          line: algRef.line,
          message: `Algorithm grounding link "${algRef.link}" does not resolve to any .gnd file.`,
          hint: 'Create the referenced algorithm .gnd file or fix the relative link path.',
        });
        continue;
      }
      if (targetSpec.kind !== 'algorithm') {
        diagnostics.push({
          code: 'ERR_WRONG_LINK_KIND',
          severity: 'error',
          nodeId: spec.id,
          file: spec.relPath,
          line: algRef.line,
          message: `Algorithm grounding link "${algRef.link}" points to a module ("${targetSpec.id}"), not an algorithm.`,
          hint: 'Move this entry under "Submodules:" or point to a "kind: algorithm" file.',
        });
        continue;
      }
      const algNode = algorithms[targetSpec.id];
      if (!algNode) continue;
      if (algNode.moduleId && algNode.moduleId !== mod.id) {
        diagnostics.push({
          code: 'ERR_OWNERSHIP_MISMATCH',
          severity: 'error',
          nodeId: algNode.id,
          file: spec.relPath,
          line: algRef.line,
          message: `Module "${mod.id}" grounds algorithm "${algNode.id}", but the algorithm declares "module: ${algNode.moduleId}".`,
          hint: `Align frontmatter "module: ${mod.id}" in ${algNode.relPath} or move the grounding reference.`,
        });
      }
      algNode.visibility = algRef.visibility;
      if (!mod.algorithmIds.includes(algNode.id)) {
        mod.algorithmIds.push(algNode.id);
      }
      edges.push({
        id: `GROUNDS:${mod.id}->${algNode.id}`,
        type: 'GROUNDS',
        from: mod.id,
        to: algNode.id,
        visibility: algRef.visibility,
        file: spec.relPath,
        line: algRef.line,
      });
    }

    for (const depId of spec.depends) {
      if (!modules[depId]) {
        diagnostics.push({
          code: 'ERR_UNKNOWN_DEPENDENCY',
          severity: 'error',
          nodeId: mod.id,
          file: spec.relPath,
          line: 1,
          message: `Module "${mod.id}" depends on unknown module "${depId}".`,
          hint: 'Check the module ID spelling or create the missing module specification.',
        });
        continue;
      }
      edges.push({
        id: `DEPENDS:${mod.id}->${depId}`,
        type: 'DEPENDS',
        from: mod.id,
        to: depId,
        file: spec.relPath,
      });
    }
  }

  // Wire Algorithm CALLS edges
  for (const spec of algorithmSpecs) {
    const alg = algorithms[spec.id];
    if (!alg) continue;
    const seenCallees = new Set        ();

    for (const ref of spec.callLinks) {
      const resolvedPath = resolveSpecLink(spec.filePath, ref.link);
      const targetSpec = fileToSpec.get(resolvedPath);
      if (!targetSpec) {
        diagnostics.push({
          code: 'ERR_BROKEN_LINK',
          severity: 'error',
          nodeId: alg.id,
          file: spec.relPath,
          line: ref.line,
          message: `Algorithm call link "${ref.link}" does not resolve to any .gnd file.`,
          hint: 'Fix the relative link path in "## Steps" or create the target algorithm spec.',
        });
        continue;
      }
      if (targetSpec.kind !== 'algorithm') {
        diagnostics.push({
          code: 'ERR_CALL_NON_ALGORITHM',
          severity: 'error',
          nodeId: alg.id,
          file: spec.relPath,
          line: ref.line,
          message: `Algorithm "${alg.id}" links to module "${targetSpec.id}" in "## Steps"; calls must target an algorithm.`,
          hint: 'Link directly to an exported algorithm .gnd file inside that module.',
        });
        continue;
      }
      if (!seenCallees.has(targetSpec.id)) {
        seenCallees.add(targetSpec.id);
        alg.calleeIds.push(targetSpec.id);
        edges.push({
          id: `CALLS:${alg.id}->${targetSpec.id}`,
          type: 'CALLS',
          from: alg.id,
          to: targetSpec.id,
          file: spec.relPath,
          line: ref.line,
        });
      }
    }
  }

  // Compute arch root, default language, root modules, inherited invariants & language
  const archRoots = Object.values(modules).filter((m) => m.isArchRoot);
  const archRoot = archRoots.length === 1 ? archRoots[0] ?? null : null;
  const archRootId = archRoot?.id ?? null;
  const defaultLanguage = archRoot?.declaredLanguage ?? null;

  const rootModuleIds = Object.values(modules)
    .filter((m) => m.parentModuleId === null)
    .map((m) => m.id)
    .sort();

  function resolveModuleLanguage(modId        , visited = new Set        ())         {
    const mod = modules[modId];
    if (!mod || visited.has(modId)) return defaultLanguage ?? '';
    if (mod.declaredLanguage) return mod.declaredLanguage;
    visited.add(modId);
    if (mod.parentModuleId) {
      return resolveModuleLanguage(mod.parentModuleId, visited);
    }
    return defaultLanguage ?? '';
  }

  function collectInheritedForModule(modId        , visited = new Set        ())           {
    const mod = modules[modId];
    if (!mod || visited.has(modId)) return [];
    visited.add(modId);
    const parentInvs = mod.parentModuleId
      ? collectInheritedForModule(mod.parentModuleId, visited)
      : [];
    const ownInvs = mod.localInvariants.map((i) => i.id);
    return [...parentInvs, ...ownInvs];
  }

  for (const mod of Object.values(modules)) {
    mod.inheritedInvariantIds = collectInheritedForModule(mod.id);
    mod.language = resolveModuleLanguage(mod.id);
  }

  for (const alg of Object.values(algorithms)) {
    const ownerMod = modules[alg.moduleId];
    const modInvs = ownerMod?.inheritedInvariantIds ?? [];
    const ownInvs = alg.localInvariants.map((i) => i.id);
    alg.inheritedInvariantIds = [...modInvs, ...ownInvs];
    alg.language = alg.declaredLanguage ?? ownerMod?.language ?? defaultLanguage ?? '';
    alg.target = resolveAlgorithmTargetPath(alg.target, alg.language);
  }

  // Resolve explicit extension-free and implicit TestSuite target paths using effective language
  for (const spec of [...moduleSpecs, ...algorithmSpecs]) {
    const effectiveLang =
      spec.kind === 'module'
        ? modules[spec.id]?.language
        : algorithms[spec.id]?.language;
    for (const suite of spec.testSuites) {
      const suiteId = `${spec.id}::suite:${suite.name}`;
      const node = testSuites[suiteId];
      if (!node) continue;
      if (suite.target) {
        node.target = resolveSuiteTargetPath(suite.target, effectiveLang);
      } else {
        node.target = deriveDefaultTestPath(spec.id, suite.name, effectiveLang);
      }
    }
  }

  return {
    version: '0.1',
    rootDir,
    generatedAt: new Date().toISOString(),
    archRootId,
    defaultLanguage,
    rootModuleIds,
    modules,
    algorithms,
    invariants,
    testSuites,
    testCases,
    edges,
    diagnostics,
  };
}
