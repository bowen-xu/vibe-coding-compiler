import {
  buildIncrementalSliceContext,
  computeWorkspaceStatus,
} from './lock.mjs';
             
                  
                       
                    
                         
               
               
            
                
           
                    

function toDataStructureSliceView(
  graph          ,
  ds                   ,
)                         {
  return {
    id: ds.id,
    name: ds.name,
    moduleId: ds.moduleId,
    external: ds.external,
    visibility: ds.visibility,
    target: ds.target,
    language: ds.language,
    file: ds.relPath,
    description: ds.description,
    fields: ds.fields.map((f) => ({
      name: f.name,
      typeExpr: f.typeExpr,
      description: f.description,
    })),
    invariants: ds.localInvariants.map((inv) => ({
      id: inv.id,
      statement: inv.statement,
    })),
    referenceImplementation: ds.referenceImplementation,
    notes: ds.notes,
  };
}

export function getOverview(graph          , maxDepth = 2)                 {
  function buildNode(modId        , depth        , visited             )                      {
    const mod = graph.modules[modId];
    if (!mod || visited.has(modId)) return null;
    visited.add(modId);

    const exportedDataStructures                                                      = [];
    let internalDataStructureCount = 0;

    for (const dsId of mod.dataStructureIds) {
      const ds = graph.dataStructures[dsId];
      if (!ds) continue;
      if (ds.visibility === 'export') {
        exportedDataStructures.push({ id: ds.id, name: ds.name, target: ds.target });
      } else {
        internalDataStructureCount += 1;
      }
    }

    const exportedAlgorithms                                        = [];
    let internalAlgorithmCount = 0;

    for (const algId of mod.algorithmIds) {
      const alg = graph.algorithms[algId];
      if (!alg) continue;
      if (alg.visibility === 'export') {
        exportedAlgorithms.push({ id: alg.id, target: alg.target });
      } else {
        internalAlgorithmCount += 1;
      }
    }

    const children                 = [];
    if (depth < maxDepth) {
      for (const childId of mod.childModuleIds) {
        const child = buildNode(childId, depth + 1, new Set(visited));
        if (child) children.push(child);
      }
    }

    return {
      id: mod.id,
      isArchRoot: mod.isArchRoot,
      external: mod.external,
      target: mod.target,
      language: mod.language,
      responsibility: mod.responsibility,
      nonGoals: mod.nonGoals,
      exportedDataStructures,
      internalDataStructureCount,
      exportedAlgorithms,
      internalAlgorithmCount,
      invariantCount: mod.inheritedInvariantIds.length,
      health: mod.health,
      children,
    };
  }

  const roots                 = [];
  for (const rootId of graph.rootModuleIds) {
    const node = buildNode(rootId, 0, new Set());
    if (node) roots.push(node);
  }
  return roots;
}

                                
                 
                                                                              
                         
 

export function searchGraph(graph          , options                = {})              {
  const q = (options.query ?? '').trim().toLowerCase();
  const hits              = [];

  const matches = (haystack        )          => !q || haystack.toLowerCase().includes(q);

  if (!options.kind || options.kind === 'module') {
    for (const mod of Object.values(graph.modules)) {
      if (options.exportedOnly) continue;
      const text = `${mod.id} ${mod.responsibility} ${mod.nonGoals.join(' ')} ${mod.referenceImplementation.raw} ${mod.notes}`;
      if (matches(text)) {
        hits.push({
          kind: 'module',
          id: mod.id,
          file: mod.relPath,
          summary: mod.responsibility.split('\n')[0] ?? '',
        });
      }
    }
  }

  if (!options.kind || options.kind === 'data-structure') {
    for (const ds of Object.values(graph.dataStructures)) {
      if (options.exportedOnly && ds.visibility !== 'export') continue;
      const text = `${ds.id} ${ds.name} ${ds.moduleId} ${ds.target} ${ds.description} ${ds.referenceImplementation.raw} ${ds.notes} ${ds.fields.map((f) => `${f.name} ${f.typeExpr} ${f.description}`).join(' ')}`;
      if (matches(text)) {
        hits.push({
          kind: 'data-structure',
          id: ds.id,
          ownerId: ds.moduleId,
          visibility: ds.visibility,
          file: ds.relPath,
          summary: `${ds.name} (${ds.fields.length} fields) — ${ds.description.split('\n')[0] ?? ''}`,
        });
      }
    }
  }

  if (!options.kind || options.kind === 'algorithm') {
    for (const alg of Object.values(graph.algorithms)) {
      if (options.exportedOnly && alg.visibility !== 'export') continue;
      const text = `${alg.id} ${alg.moduleId} ${alg.target} ${alg.description} ${alg.referenceImplementation.raw} ${alg.notes} ${alg.signature.raw} ${alg.stepsRaw}`;
      if (matches(text)) {
        const descFirst = alg.description.split('\n')[0] ?? '';
        hits.push({
          kind: 'algorithm',
          id: alg.id,
          ownerId: alg.moduleId,
          visibility: alg.visibility,
          file: alg.relPath,
          summary: descFirst || `${alg.signature.input ? `in(${alg.signature.input}) ` : ''}-> ${alg.signature.output || 'void'}`.trim(),
        });
      }
    }
  }

  if (!options.kind || options.kind === 'invariant') {
    if (!options.exportedOnly) {
      for (const inv of Object.values(graph.invariants)) {
        if (matches(`${inv.id} ${inv.ownerId} ${inv.statement}`)) {
          hits.push({
            kind: 'invariant',
            id: inv.id,
            ownerId: inv.ownerId,
            file: inv.file,
            summary: inv.statement,
          });
        }
      }
    }
  }

  if (!options.kind || options.kind === 'testcase') {
    if (!options.exportedOnly) {
      for (const tc of Object.values(graph.testCases)) {
        if (matches(`${tc.id} ${tc.ownerId} ${tc.title} ${tc.description}`)) {
          hits.push({
            kind: 'testcase',
            id: tc.id,
            ownerId: tc.ownerId,
            file: tc.file,
            summary: `${tc.title}: ${tc.description}`,
          });
        }
      }
    }
  }

  return hits.sort((a, b) => a.kind.localeCompare(b.kind) || a.id.localeCompare(b.id));
}

export function getWriteFence(
  graph          ,
  nodeId        ,
  options                            = {},
)                  {
  const alg = graph.algorithms[nodeId];
  const ds = graph.dataStructures[nodeId];
  const node = alg ?? ds;
  if (!node) return null;
  if (node.external) return [];

  if (options.incremental) {
    const inc = buildIncrementalSliceContext(graph, nodeId);
    if (inc?.testPolicy.testsReadOnly) {
      return [node.target];
    }
  }

  const paths = new Set        ([node.target]);
  for (const suiteId of node.testSuiteIds) {
    const suite = graph.testSuites[suiteId];
    if (suite) paths.add(suite.target);
  }
  return [...paths];
}

export function sliceAlgorithmContext(
  graph          ,
  nodeId        ,
  options                            = {},
)                       {
  const ds = graph.dataStructures[nodeId];
  if (ds) {
    const ownerMod = graph.modules[ds.moduleId] ?? null;
    const inheritedInvariants = ds.inheritedInvariantIds
      .map((invId) => graph.invariants[invId])
      .filter((inv)                                 => Boolean(inv))
      .map((inv) => ({
        id: inv.id,
        ownerId: inv.ownerId,
        statement: inv.statement,
      }));
    const testSuites = ds.testSuiteIds
      .map((suiteId) => graph.testSuites[suiteId])
      .filter((s)                             => Boolean(s))
      .map((suite) => ({
        name: suite.name,
        target: suite.target,
        cases: suite.caseIds
          .map((key) => graph.testCases[key])
          .filter((tc)                               => Boolean(tc))
          .map((tc) => ({ id: tc.id, title: tc.title, description: tc.description })),
      }));
    const usedDataStructures = ds.usedDataStructureIds
      .map((id) => graph.dataStructures[id])
      .filter((n)                             => Boolean(n))
      .map((n) => toDataStructureSliceView(graph, n));

    return {
      kind: 'data-structure',
      dataStructure: {
        id: ds.id,
        name: ds.name,
        moduleId: ds.moduleId,
        external: ds.external,
        visibility: ds.visibility,
        target: ds.target,
        language: ds.language,
        file: ds.relPath,
        limits: ds.limits,
        description: ds.description,
        nonGoals: ds.nonGoals,
        fields: ds.fields.map((f) => ({
          name: f.name,
          typeExpr: f.typeExpr,
          description: f.description,
        })),
        referenceImplementation: ds.referenceImplementation,
        notes: ds.notes,
        testSuites,
      },
      owningModule: ownerMod
        ? {
            id: ownerMod.id,
            external: ownerMod.external,
            responsibility: ownerMod.responsibility,
            nonGoals: ownerMod.nonGoals,
            referenceImplementation: ownerMod.referenceImplementation,
            notes: ownerMod.notes,
            dataStructures: ownerMod.dataStructureIds
              .map((id) => graph.dataStructures[id])
              .filter((n)                             => Boolean(n))
              .map((n) => toDataStructureSliceView(graph, n)),
            depends: ownerMod.depends,
          }
        : null,
      inheritedInvariants,
      usedDataStructures,
      callees: [],
      writeFence: getWriteFence(graph, nodeId, options) ?? [],
      ...(options.incremental
        ? { incremental: buildIncrementalSliceContext(graph, nodeId) ?? undefined }
        : {}),
    };
  }

  const alg = graph.algorithms[nodeId];
  if (!alg) return null;

  const ownerMod = graph.modules[alg.moduleId] ?? null;
  const inheritedInvariants = alg.inheritedInvariantIds
    .map((invId) => graph.invariants[invId])
    .filter((inv)                                 => Boolean(inv))
    .map((inv) => ({
      id: inv.id,
      ownerId: inv.ownerId,
      statement: inv.statement,
    }));

  const testSuites = alg.testSuiteIds
    .map((suiteId) => graph.testSuites[suiteId])
    .filter((s)                             => Boolean(s))
    .map((suite) => ({
      name: suite.name,
      target: suite.target,
      cases: suite.caseIds
        .map((key) => graph.testCases[key])
        .filter((tc)                               => Boolean(tc))
        .map((tc) => ({
          id: tc.id,
          title: tc.title,
          description: tc.description,
        })),
    }));

  const usedDataStructures = alg.usedDataStructureIds
    .map((id) => graph.dataStructures[id])
    .filter((n)                             => Boolean(n))
    .map((n) => toDataStructureSliceView(graph, n));

  const callees = alg.calleeIds
    .map((calleeId) => graph.algorithms[calleeId])
    .filter((c)                             => Boolean(c))
    .map((callee) => {
      const calleeMod = graph.modules[callee.moduleId];
      const exportedDataStructures = calleeMod
        ? calleeMod.dataStructureIds
            .map((id) => graph.dataStructures[id])
            .filter((n)                             => Boolean(n))
            .filter((n) => callee.moduleId === alg.moduleId || n.visibility === 'export')
            .map((n) => toDataStructureSliceView(graph, n))
        : [];
      return {
        id: callee.id,
        moduleId: callee.moduleId,
        external: callee.external,
        visibility: callee.visibility,
        target: callee.target,
        signature: callee.signature,
        exportedDataStructures,
      };
    });

  return {
    kind: 'algorithm',
    algorithm: {
      id: alg.id,
      moduleId: alg.moduleId,
      external: alg.external,
      visibility: alg.visibility,
      target: alg.target,
      language: alg.language,
      file: alg.relPath,
      limits: alg.limits,
      description: alg.description,
      nonGoals: alg.nonGoals,
      signature: alg.signature,
      examples: alg.examples,
      steps: alg.stepsRaw,
      referenceImplementation: alg.referenceImplementation,
      notes: alg.notes,
      testSuites,
    },
    owningModule: ownerMod
      ? {
          id: ownerMod.id,
          responsibility: ownerMod.responsibility,
          nonGoals: ownerMod.nonGoals,
          referenceImplementation: ownerMod.referenceImplementation,
          notes: ownerMod.notes,
          dataStructures: ownerMod.dataStructureIds
            .map((id) => graph.dataStructures[id])
            .filter((n)                             => Boolean(n))
            .map((n) => toDataStructureSliceView(graph, n)),
          depends: ownerMod.depends,
        }
      : null,
    inheritedInvariants,
    usedDataStructures,
    callees,
    writeFence: getWriteFence(graph, nodeId, options) ?? [],
    ...(options.incremental
      ? { incremental: buildIncrementalSliceContext(graph, nodeId) ?? undefined }
      : {}),
  };
}

export function computeImpact(graph          , nodeId        )                      {
  const isModule = Boolean(graph.modules[nodeId]);
  const isDs = Boolean(graph.dataStructures[nodeId]);
  const isAlg = Boolean(graph.algorithms[nodeId]);
  if (!isModule && !isDs && !isAlg) return null;

  // Reverse CALLS: calleeAlg -> callerAlgs[]
  const reverseCalls = new Map                  ();
  for (const alg of Object.values(graph.algorithms)) {
    for (const calleeId of alg.calleeIds) {
      const arr = reverseCalls.get(calleeId) ?? [];
      arr.push(alg.id);
      reverseCalls.set(calleeId, arr);
    }
  }

  // Reverse USES: targetDS -> using DS / Alg IDs
  const reverseUsesDs = new Map                  ();
  const reverseUsesAlg = new Map                  ();
  for (const ds of Object.values(graph.dataStructures)) {
    for (const usedId of ds.usedDataStructureIds) {
      const arr = reverseUsesDs.get(usedId) ?? [];
      arr.push(ds.id);
      reverseUsesDs.set(usedId, arr);
    }
  }
  for (const alg of Object.values(graph.algorithms)) {
    for (const usedId of alg.usedDataStructureIds) {
      const arr = reverseUsesAlg.get(usedId) ?? [];
      arr.push(alg.id);
      reverseUsesAlg.set(usedId, arr);
    }
  }

  // Reverse module DEPENDS / CONTAINS
  const reverseModDeps = new Map                  ();
  for (const mod of Object.values(graph.modules)) {
    for (const dep of mod.depends) {
      const arr = reverseModDeps.get(dep) ?? [];
      arr.push(mod.id);
      reverseModDeps.set(dep, arr);
    }
    if (mod.parentModuleId) {
      const arr = reverseModDeps.get(mod.id) ?? [];
      arr.push(mod.parentModuleId);
      reverseModDeps.set(mod.id, arr);
    }
  }

  const affectedDataStructures = new Set        ();
  const affectedAlgorithms = new Set        ();
  const affectedModules = new Set        ();

  const dsQueue           = [];
  const algQueue           = [];
  const modQueue           = [];

  if (isAlg) {
    algQueue.push(nodeId);
  } else if (isDs) {
    dsQueue.push(nodeId);
  } else {
    modQueue.push(nodeId);
    const mod = graph.modules[nodeId];
    if (mod) {
      for (const dsId of mod.dataStructureIds) dsQueue.push(dsId);
      for (const algId of mod.algorithmIds) algQueue.push(algId);
    }
  }

  while (dsQueue.length > 0) {
    const curr = dsQueue.shift();
    if (!curr || affectedDataStructures.has(curr)) continue;
    affectedDataStructures.add(curr);
    const currDs = graph.dataStructures[curr];
    if (currDs) affectedModules.add(currDs.moduleId);
    for (const parentDsId of reverseUsesDs.get(curr) ?? []) {
      if (!affectedDataStructures.has(parentDsId)) dsQueue.push(parentDsId);
    }
    for (const usingAlgId of reverseUsesAlg.get(curr) ?? []) {
      if (!affectedAlgorithms.has(usingAlgId)) algQueue.push(usingAlgId);
    }
  }

  while (algQueue.length > 0) {
    const curr = algQueue.shift();
    if (!curr || affectedAlgorithms.has(curr)) continue;
    affectedAlgorithms.add(curr);
    const currAlg = graph.algorithms[curr];
    if (currAlg) affectedModules.add(currAlg.moduleId);
    for (const callerId of reverseCalls.get(curr) ?? []) {
      if (!affectedAlgorithms.has(callerId)) {
        algQueue.push(callerId);
      }
    }
  }

  while (modQueue.length > 0) {
    const curr = modQueue.shift();
    if (!curr || affectedModules.has(curr)) continue;
    affectedModules.add(curr);
    for (const depModId of reverseModDeps.get(curr) ?? []) {
      if (!affectedModules.has(depModId)) {
        modQueue.push(depModId);
      }
    }
  }

  const affectedTestCases = new Set        ();
  for (const dsId of affectedDataStructures) {
    const ds = graph.dataStructures[dsId];
    if (!ds) continue;
    for (const suiteId of ds.testSuiteIds) {
      const suite = graph.testSuites[suiteId];
      if (!suite) continue;
      for (const key of suite.caseIds) {
        const tc = graph.testCases[key];
        if (tc) affectedTestCases.add(tc.id);
      }
    }
  }
  for (const algId of affectedAlgorithms) {
    const alg = graph.algorithms[algId];
    if (!alg) continue;
    for (const suiteId of alg.testSuiteIds) {
      const suite = graph.testSuites[suiteId];
      if (!suite) continue;
      for (const key of suite.caseIds) {
        const tc = graph.testCases[key];
        if (tc) affectedTestCases.add(tc.id);
      }
    }
  }
  for (const modId of affectedModules) {
    const mod = graph.modules[modId];
    if (!mod) continue;
    for (const suiteId of mod.testSuiteIds) {
      const suite = graph.testSuites[suiteId];
      if (!suite) continue;
      for (const key of suite.caseIds) {
        const tc = graph.testCases[key];
        if (tc) affectedTestCases.add(tc.id);
      }
    }
  }

  return {
    sourceId: nodeId,
    sourceKind: isModule ? 'module' : isDs ? 'data-structure' : 'algorithm',
    affectedModules: [...affectedModules].sort(),
    affectedDataStructures: [...affectedDataStructures].sort(),
    affectedAlgorithms: [...affectedAlgorithms].sort(),
    affectedTestCases: [...affectedTestCases].sort(),
  };
}

export function computeCompilationPlan(
  graph          ,
  options                          = {},
)                  {
  const dsIds = Object.keys(graph.dataStructures)
    .filter((id) => !graph.dataStructures[id]?.external)
    .sort();
  const algIds = Object.keys(graph.algorithms)
    .filter((id) => !graph.algorithms[id]?.external)
    .sort();
  const allIds = [...dsIds, ...algIds].sort();
  const allIdsSet = new Set(allIds);

  const deps = new Map                     ();
  const dependents = new Map                  ();

  for (const id of allIds) {
    deps.set(id, new Set());
    dependents.set(id, []);
  }

  // DataStructure depends on used internal DataStructures
  for (const ds of Object.values(graph.dataStructures)) {
    if (ds.external) continue;
    for (const usedId of ds.usedDataStructureIds) {
      if (usedId === ds.id || !allIdsSet.has(usedId)) continue;
      deps.get(ds.id)?.add(usedId);
      dependents.get(usedId)?.push(ds.id);
    }
  }

  // Algorithm depends on callee internal Algorithms and used internal DataStructures
  for (const alg of Object.values(graph.algorithms)) {
    if (alg.external) continue;
    for (const calleeId of alg.calleeIds) {
      if (calleeId === alg.id && alg.recursive) continue;
      if (!allIdsSet.has(calleeId)) continue;
      deps.get(alg.id)?.add(calleeId);
      dependents.get(calleeId)?.push(alg.id);
    }
    for (const usedId of alg.usedDataStructureIds) {
      if (!allIdsSet.has(usedId)) continue;
      deps.get(alg.id)?.add(usedId);
      dependents.get(usedId)?.push(alg.id);
    }
  }

  const inDegree = new Map                ();
  for (const id of allIds) {
    inDegree.set(id, deps.get(id)?.size ?? 0);
  }

  const levels                         = [];
  let ready = allIds.filter((id) => (inDegree.get(id) ?? 0) === 0);
  const scheduled = new Set        ();
  let levelIdx = 0;

  while (ready.length > 0) {
    ready.sort();
    const levelItems                                = [];
    const levelAlgs                                     = [];
    const nextReady           = [];

    for (const id of ready) {
      scheduled.add(id);
      const ds = graph.dataStructures[id];
      const alg = graph.algorithms[id];
      const node = ds ?? alg;
      if (!node) continue;
      const testFiles = node.testSuiteIds
        .map((sId) => graph.testSuites[sId]?.target)
        .filter((t)              => Boolean(t));
      const dependsOn = [...(deps.get(id) ?? [])].sort();

      levelItems.push({
        kind: ds ? 'data-structure' : 'algorithm',
        id: node.id,
        moduleId: node.moduleId,
        target: node.target,
        testFiles,
        dependsOn,
      });

      if (alg) {
        levelAlgs.push({
          id: alg.id,
          moduleId: alg.moduleId,
          target: alg.target,
          testFiles,
          dependsOn,
        });
      }

      for (const depBy of dependents.get(id) ?? []) {
        const nextDeg = (inDegree.get(depBy) ?? 0) - 1;
        inDegree.set(depBy, nextDeg);
        if (nextDeg === 0) nextReady.push(depBy);
      }
    }

    levels.push({ level: levelIdx, items: levelItems, algorithms: levelAlgs });
    levelIdx += 1;
    ready = nextReady;
  }

  const cycleNodes = allIds.filter((id) => !scheduled.has(id));
  if (!options.dirtyOnly || cycleNodes.length > 0) {
    return {
      hasCycle: cycleNodes.length > 0,
      cycleNodes,
      levels,
    };
  }

  const status = computeWorkspaceStatus(graph);
  const statusById = new Map(status.nodes.map((n) => [n.id, n]));
  const dirtySet = new Set        ();
  const contractWaveQueue           = [];

  for (const entry of status.nodes) {
    if (entry.dirty) {
      dirtySet.add(entry.id);
      if (entry.contractChanged) {
        contractWaveQueue.push(entry.id);
      }
    }
  }

  // Propagate dirty compilation downstream when a dirty node's public contract changed
  while (contractWaveQueue.length > 0) {
    const curr = contractWaveQueue.shift() ;
    for (const depBy of dependents.get(curr) ?? []) {
      if (!dirtySet.has(depBy)) {
        dirtySet.add(depBy);
        const depEntry = statusById.get(depBy);
        if (depEntry?.contractChanged) {
          contractWaveQueue.push(depBy);
        }
      }
    }
  }

  const dirtyLevels                         = [];
  let dirtyIdx = 0;
  for (const lvl of levels) {
    const items = lvl.items.filter((it) => dirtySet.has(it.id));
    if (items.length === 0) continue;
    const algorithms = lvl.algorithms.filter((a) => dirtySet.has(a.id));
    dirtyLevels.push({
      level: dirtyIdx,
      items,
      algorithms,
    });
    dirtyIdx += 1;
  }

  return {
    hasCycle: false,
    cycleNodes: [],
    levels: dirtyLevels,
  };
}
