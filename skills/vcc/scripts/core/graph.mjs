import { posix } from 'node:path';
import { BUILTIN_ABSTRACT_TYPES, extractReferencedTypeNames } from './type-refs.mjs';
import { resolveSpecLink } from './workspace.mjs';
             
                
                    
             
            
                
             
                      
                          
                   
             
               
                
           
                    

export const KNOWN_CODE_EXTENSIONS = new Set([
  '.ts', '.tsx', '.mts', '.cts',
  '.js', '.jsx', '.mjs', '.cjs',
  '.py', '.go', '.rs', '.java', '.kt', '.swift', '.c', '.cc', '.cpp', '.h', '.hpp', '.cs', '.rb',
]);

export function slugToPascalCase(slug        )         {
  return slug
    .replace(/^[#@]+/, '')
    .split(/[^A-Za-z0-9]+/)
    .filter(Boolean)
    .map((part) => (part[0]?.toUpperCase() ?? '') + part.slice(1))
    .join('');
}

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
  const dataStructures                                    = {};
  const algorithms                                = {};
  const invariants                                = {};
  const testSuites                                = {};
  const testCases                               = {};
  const edges              = [];

  const fileToSpec = new Map                    ();
  const moduleSpecs                     = [];
  const dataStructureSpecs                            = [];
  const algorithmSpecs                        = [];

  const hasId = (id        )          =>
    Boolean(modules[id] || dataStructures[id] || algorithms[id]);

  for (const spec of specs) {
    fileToSpec.set(spec.filePath, spec);
    if (hasId(spec.id)) {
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

    if (spec.kind === 'module') {
      moduleSpecs.push(spec);
      modules[spec.id] = {
        nodeType: 'module',
        isArchRoot: spec.isArchRoot,
        external: spec.external,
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
        localInvariants: [...spec.invariants],
        inheritedInvariantIds: [],
        childModuleIds: [],
        dataStructureIds: [],
        algorithmIds: [],
        testSuiteIds: [],
        referenceImplementation: {
          raw: spec.referenceImplementation.raw,
          links: [...spec.referenceImplementation.links],
          snippets: [...spec.referenceImplementation.snippets],
        },
        notes: spec.notes,
        contentHash: spec.contentHash,
        health: 'healthy',
        rawContent: spec.rawContent,
      };
    } else if (spec.kind === 'data-structure') {
      dataStructureSpecs.push(spec);
      const slug = spec.id.split('/').pop() ?? spec.id;
      dataStructures[spec.id] = {
        nodeType: 'data-structure',
        external: spec.external,
        id: spec.id,
        name: slugToPascalCase(slug),
        moduleId: spec.module,
        visibility: 'unregistered',
        filePath: spec.filePath,
        relPath: spec.relPath,
        target: spec.target,
        declaredLanguage: spec.language,
        language: spec.language ?? '',
        limits: { ...spec.limits },
        description: spec.description,
        nonGoals: [...spec.nonGoals],
        fields: [...spec.fields],
        localInvariants: [...spec.invariants],
        inheritedInvariantIds: [],
        usedDataStructureIds: [],
        testSuiteIds: [],
        referenceImplementation: {
          raw: spec.referenceImplementation.raw,
          links: [...spec.referenceImplementation.links],
          snippets: [...spec.referenceImplementation.snippets],
        },
        notes: spec.notes,
        contentHash: spec.contentHash,
        fieldsHash: spec.fieldsHash,
        health: 'healthy',
        rawContent: spec.rawContent,
      };
    } else {
      algorithmSpecs.push(spec);
      algorithms[spec.id] = {
        nodeType: 'algorithm',
        external: spec.external,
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
        description: spec.description,
        nonGoals: [...spec.nonGoals],
        examples: [...spec.examples],
        examplesRaw: spec.examplesRaw,
        stepsRaw: spec.stepsRaw,
        localInvariants: [...spec.invariants],
        inheritedInvariantIds: [],
        calleeIds: [],
        usedDataStructureIds: [],
        testSuiteIds: [],
        referenceImplementation: {
          raw: spec.referenceImplementation.raw,
          links: [...spec.referenceImplementation.links],
          snippets: [...spec.referenceImplementation.snippets],
        },
        notes: spec.notes,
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
    } else if (spec.kind === 'data-structure') {
      const ds = dataStructures[spec.id];
      if (ds) ds.testSuiteIds = suiteIds;
    } else {
      const alg = algorithms[spec.id];
      if (alg) alg.testSuiteIds = suiteIds;
    }
  }

  for (const spec of [...moduleSpecs, ...dataStructureSpecs, ...algorithmSpecs]) {
    registerInvariantsAndTests(spec);
  }

  // Wire Module CONTAINS, GROUNDS (DataStructures & Algorithms), and DEPENDS edges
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
          message: `Submodule link "${sub.link}" points to a ${targetSpec.kind} ("${targetSpec.id}"), not a module.`,
          hint: 'Move this entry under the matching Grounding group or point to a "kind: module" file.',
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

    for (const dsRef of spec.dataStructures) {
      const resolvedPath = resolveSpecLink(spec.filePath, dsRef.link);
      const targetSpec = fileToSpec.get(resolvedPath);
      if (!targetSpec) {
        diagnostics.push({
          code: 'ERR_BROKEN_LINK',
          severity: 'error',
          nodeId: spec.id,
          file: spec.relPath,
          line: dsRef.line,
          message: `Data structure grounding link "${dsRef.link}" does not resolve to any .gnd file.`,
          hint: 'Create the referenced data-structure .gnd file or fix the relative link path.',
        });
        continue;
      }
      if (targetSpec.kind !== 'data-structure') {
        diagnostics.push({
          code: 'ERR_WRONG_LINK_KIND',
          severity: 'error',
          nodeId: spec.id,
          file: spec.relPath,
          line: dsRef.line,
          message: `Data structure grounding link "${dsRef.link}" points to a ${targetSpec.kind} ("${targetSpec.id}"), not a data-structure.`,
          hint: 'Move this entry under the matching Grounding group or point to a "kind: data-structure" file.',
        });
        continue;
      }
      const dsNode = dataStructures[targetSpec.id];
      if (!dsNode) continue;
      if (dsNode.moduleId && dsNode.moduleId !== mod.id) {
        diagnostics.push({
          code: 'ERR_OWNERSHIP_MISMATCH',
          severity: 'error',
          nodeId: dsNode.id,
          file: spec.relPath,
          line: dsRef.line,
          message: `Module "${mod.id}" grounds data structure "${dsNode.id}", but it declares "module: ${dsNode.moduleId}".`,
          hint: `Align frontmatter "module: ${mod.id}" in ${dsNode.relPath} or move the grounding reference.`,
        });
      }
      dsNode.visibility = dsRef.visibility;
      if (dsRef.label.trim()) {
        dsNode.name = dsRef.label.trim();
      }
      if (!mod.dataStructureIds.includes(dsNode.id)) {
        mod.dataStructureIds.push(dsNode.id);
      }
      edges.push({
        id: `GROUNDS:${mod.id}->${dsNode.id}`,
        type: 'GROUNDS',
        from: mod.id,
        to: dsNode.id,
        visibility: dsRef.visibility,
        file: spec.relPath,
        line: dsRef.line,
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
          message: `Algorithm grounding link "${algRef.link}" points to a ${targetSpec.kind} ("${targetSpec.id}"), not an algorithm.`,
          hint: 'Move this entry under the matching Grounding group or point to a "kind: algorithm" file.',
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

  // Wire DataStructure USES edges (from ## Fields links)
  for (const spec of dataStructureSpecs) {
    const ds = dataStructures[spec.id];
    if (!ds) continue;
    const seenUses = new Set        ();

    for (const ref of spec.refLinks) {
      const resolvedPath = resolveSpecLink(spec.filePath, ref.link);
      const targetSpec = fileToSpec.get(resolvedPath);
      if (!targetSpec) {
        diagnostics.push({
          code: 'ERR_BROKEN_LINK',
          severity: 'error',
          nodeId: ds.id,
          file: spec.relPath,
          line: ref.line,
          message: `Data structure field link "${ref.link}" does not resolve to any .gnd file.`,
          hint: 'Fix the relative link path in "## Fields" or create the referenced data-structure spec.',
        });
        continue;
      }
      if (targetSpec.kind !== 'data-structure') {
        diagnostics.push({
          code: 'ERR_WRONG_LINK_KIND',
          severity: 'error',
          nodeId: ds.id,
          file: spec.relPath,
          line: ref.line,
          message: `Data structure "${ds.id}" links to ${targetSpec.kind} "${targetSpec.id}" in "## Fields"; field links must target a data-structure.`,
          hint: 'Link directly to a "kind: data-structure" (#<name>.gnd) file.',
        });
        continue;
      }
      if (targetSpec.id !== ds.id && !seenUses.has(targetSpec.id)) {
        seenUses.add(targetSpec.id);
        ds.usedDataStructureIds.push(targetSpec.id);
        edges.push({
          id: `USES:${ds.id}->${targetSpec.id}`,
          type: 'USES',
          from: ds.id,
          to: targetSpec.id,
          file: spec.relPath,
          line: ref.line,
        });
      }
    }
  }

  // Wire Algorithm CALLS and USES edges
  for (const spec of algorithmSpecs) {
    const alg = algorithms[spec.id];
    if (!alg) continue;
    const seenCallees = new Set        ();
    const seenUses = new Set        ();

    // Signature links -> USES data-structure
    for (const ref of spec.signature.links) {
      const resolvedPath = resolveSpecLink(spec.filePath, ref.link);
      const targetSpec = fileToSpec.get(resolvedPath);
      if (!targetSpec) {
        diagnostics.push({
          code: 'ERR_BROKEN_LINK',
          severity: 'error',
          nodeId: alg.id,
          file: spec.relPath,
          line: ref.line,
          message: `Signature link "${ref.link}" does not resolve to any .gnd file.`,
          hint: 'Fix the relative link path in "## Signature" or create the referenced data-structure spec.',
        });
        continue;
      }
      if (targetSpec.kind !== 'data-structure') {
        diagnostics.push({
          code: 'ERR_WRONG_LINK_KIND',
          severity: 'error',
          nodeId: alg.id,
          file: spec.relPath,
          line: ref.line,
          message: `Algorithm "${alg.id}" links to ${targetSpec.kind} "${targetSpec.id}" in "## Signature"; signature links must target a data-structure.`,
          hint: 'Link directly to a "kind: data-structure" (#<name>.gnd) file.',
        });
        continue;
      }
      if (!seenUses.has(targetSpec.id)) {
        seenUses.add(targetSpec.id);
        alg.usedDataStructureIds.push(targetSpec.id);
        edges.push({
          id: `USES:${alg.id}->${targetSpec.id}`,
          type: 'USES',
          from: alg.id,
          to: targetSpec.id,
          file: spec.relPath,
          line: ref.line,
        });
      }
    }

    // Steps links -> CALLS algorithm OR USES data-structure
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
          hint: 'Fix the relative link path in "## Steps" or create the target spec.',
        });
        continue;
      }
      if (targetSpec.kind === 'data-structure') {
        if (!seenUses.has(targetSpec.id)) {
          seenUses.add(targetSpec.id);
          alg.usedDataStructureIds.push(targetSpec.id);
          edges.push({
            id: `USES:${alg.id}->${targetSpec.id}`,
            type: 'USES',
            from: alg.id,
            to: targetSpec.id,
            file: spec.relPath,
            line: ref.line,
          });
        }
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

  // Wire named USES edges from ## Fields and ## Signature type names -> visible DataStructureNode
  const dsByName = new Map                             ();
  for (const ds of Object.values(dataStructures)) {
    const names = new Set        ([ds.name, slugToPascalCase(ds.id.split('/').pop() ?? ds.id)]);
    for (const n of names) {
      if (!n) continue;
      const list = dsByName.get(n) ?? [];
      list.push(ds);
      dsByName.set(n, list);
    }
  }

  function resolveVisibleDsByName(ownerModId        , typeName        )                           {
    if (BUILTIN_ABSTRACT_TYPES.has(typeName)) return null;
    const candidates = dsByName.get(typeName);
    if (!candidates || candidates.length === 0) return null;
    const sameMod = candidates.filter((d) => d.moduleId === ownerModId);
    if (sameMod.length === 1) return sameMod[0] ?? null;
    const ownerMod = modules[ownerModId];
    if (!ownerMod) return null;
    const allowedRemote = new Set([...ownerMod.depends, ...ownerMod.childModuleIds]);
    const remoteExported = candidates.filter(
      (d) => allowedRemote.has(d.moduleId) && d.visibility === 'export',
    );
    if (remoteExported.length === 1) return remoteExported[0] ?? null;
    return null;
  }

  for (const ds of Object.values(dataStructures)) {
    const seen = new Set(ds.usedDataStructureIds);
    for (const field of ds.fields) {
      const refs = new Set([
        ...(field.typeExpr ? extractReferencedTypeNames(`\`${field.typeExpr}\``, 'data') : []),
        ...extractReferencedTypeNames(field.description, 'data'),
      ]);
      for (const name of refs) {
        const targetDs = resolveVisibleDsByName(ds.moduleId, name);
        if (!targetDs || targetDs.id === ds.id || seen.has(targetDs.id)) continue;
        seen.add(targetDs.id);
        ds.usedDataStructureIds.push(targetDs.id);
        edges.push({
          id: `USES:${ds.id}->${targetDs.id}`,
          type: 'USES',
          from: ds.id,
          to: targetDs.id,
          file: ds.relPath,
          line: field.line,
        });
      }
    }
  }

  for (const alg of Object.values(algorithms)) {
    const seen = new Set(alg.usedDataStructureIds);
    const sigText = [alg.signature.input, alg.signature.output].filter(Boolean).join('\n');
    if (!sigText) continue;
    for (const name of extractReferencedTypeNames(sigText, 'signature')) {
      const targetDs = resolveVisibleDsByName(alg.moduleId, name);
      if (!targetDs || seen.has(targetDs.id)) continue;
      seen.add(targetDs.id);
      alg.usedDataStructureIds.push(targetDs.id);
      edges.push({
        id: `USES:${alg.id}->${targetDs.id}`,
        type: 'USES',
        from: alg.id,
        to: targetDs.id,
        file: alg.relPath,
        line: 1,
      });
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

  function resolveModuleExternal(modId        , visited = new Set        ())          {
    const mod = modules[modId];
    if (!mod || visited.has(modId)) return false;
    if (mod.external) return true;
    visited.add(modId);
    if (mod.parentModuleId) {
      return resolveModuleExternal(mod.parentModuleId, visited);
    }
    return false;
  }

  for (const mod of Object.values(modules)) {
    mod.inheritedInvariantIds = collectInheritedForModule(mod.id);
    mod.language = resolveModuleLanguage(mod.id);
    mod.external = resolveModuleExternal(mod.id);
  }

  for (const ds of Object.values(dataStructures)) {
    const ownerMod = modules[ds.moduleId];
    const modInvs = ownerMod?.inheritedInvariantIds ?? [];
    const ownInvs = ds.localInvariants.map((i) => i.id);
    ds.inheritedInvariantIds = [...modInvs, ...ownInvs];
    ds.language = ds.declaredLanguage ?? ownerMod?.language ?? defaultLanguage ?? '';
    ds.external = ds.external || Boolean(ownerMod?.external);
    if (ds.target && (!ds.external || ds.target.includes('/'))) {
      ds.target = resolveAlgorithmTargetPath(ds.target, ds.language);
    }
  }

  for (const alg of Object.values(algorithms)) {
    const ownerMod = modules[alg.moduleId];
    const modInvs = ownerMod?.inheritedInvariantIds ?? [];
    const ownInvs = alg.localInvariants.map((i) => i.id);
    alg.inheritedInvariantIds = [...modInvs, ...ownInvs];
    alg.language = alg.declaredLanguage ?? ownerMod?.language ?? defaultLanguage ?? '';
    alg.external = alg.external || Boolean(ownerMod?.external);
    if (alg.target && (!alg.external || alg.target.includes('/'))) {
      alg.target = resolveAlgorithmTargetPath(alg.target, alg.language);
    }
  }

  // Resolve explicit extension-free and implicit TestSuite target paths using effective language
  for (const spec of [...moduleSpecs, ...dataStructureSpecs, ...algorithmSpecs]) {
    const effectiveLang =
      spec.kind === 'module'
        ? modules[spec.id]?.language
        : spec.kind === 'data-structure'
          ? dataStructures[spec.id]?.language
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
    dataStructures,
    algorithms,
    invariants,
    testSuites,
    testCases,
    edges,
    diagnostics,
  };
}
