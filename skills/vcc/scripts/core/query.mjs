             
                  
                       
               
               
            
                
           
                    

export function getOverview(graph          , maxDepth = 2)                 {
  function buildNode(modId        , depth        , visited             )                      {
    const mod = graph.modules[modId];
    if (!mod || visited.has(modId)) return null;
    visited.add(modId);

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
      target: mod.target,
      language: mod.language,
      responsibility: mod.responsibility,
      nonGoals: mod.nonGoals,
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
      const text = `${mod.id} ${mod.responsibility} ${mod.nonGoals.join(' ')} ${mod.data.map((d) => `${d.name} ${d.description}`).join(' ')}`;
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

  if (!options.kind || options.kind === 'algorithm') {
    for (const alg of Object.values(graph.algorithms)) {
      if (options.exportedOnly && alg.visibility !== 'export') continue;
      const text = `${alg.id} ${alg.moduleId} ${alg.target} ${alg.signature.raw} ${alg.stepsRaw}`;
      if (matches(text)) {
        hits.push({
          kind: 'algorithm',
          id: alg.id,
          ownerId: alg.moduleId,
          visibility: alg.visibility,
          file: alg.relPath,
          summary: `${alg.signature.input ? `in(${alg.signature.input}) ` : ''}-> ${alg.signature.output || 'void'}`.trim(),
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

export function getWriteFence(graph          , algorithmId        )                  {
  const alg = graph.algorithms[algorithmId];
  if (!alg) return null;
  const paths = new Set        ([alg.target]);
  for (const suiteId of alg.testSuiteIds) {
    const suite = graph.testSuites[suiteId];
    if (suite) paths.add(suite.target);
  }
  return [...paths];
}

export function sliceAlgorithmContext(
  graph          ,
  algorithmId        ,
)                       {
  const alg = graph.algorithms[algorithmId];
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

  const callees = alg.calleeIds
    .map((calleeId) => graph.algorithms[calleeId])
    .filter((c)                             => Boolean(c))
    .map((callee) => {
      const calleeMod = graph.modules[callee.moduleId];
      const exportedData = calleeMod
        ? callee.moduleId === alg.moduleId
          ? calleeMod.data
          : calleeMod.data.filter((d) => d.visibility === 'export')
        : [];
      return {
        id: callee.id,
        moduleId: callee.moduleId,
        visibility: callee.visibility,
        target: callee.target,
        signature: callee.signature,
        exportedData,
      };
    });

  return {
    algorithm: {
      id: alg.id,
      moduleId: alg.moduleId,
      visibility: alg.visibility,
      target: alg.target,
      language: alg.language,
      file: alg.relPath,
      limits: alg.limits,
      signature: alg.signature,
      steps: alg.stepsRaw,
      testSuites,
    },
    owningModule: ownerMod
      ? {
          id: ownerMod.id,
          responsibility: ownerMod.responsibility,
          nonGoals: ownerMod.nonGoals,
          data: ownerMod.data,
          depends: ownerMod.depends,
        }
      : null,
    inheritedInvariants,
    callees,
    writeFence: getWriteFence(graph, algorithmId) ?? [],
  };
}

export function computeImpact(graph          , nodeId        )                      {
  const isModule = Boolean(graph.modules[nodeId]);
  const isAlg = Boolean(graph.algorithms[nodeId]);
  if (!isModule && !isAlg) return null;

  // Build reverse call map: callee -> callers[]
  const reverseCalls = new Map                  ();
  for (const alg of Object.values(graph.algorithms)) {
    for (const calleeId of alg.calleeIds) {
      const arr = reverseCalls.get(calleeId) ?? [];
      arr.push(alg.id);
      reverseCalls.set(calleeId, arr);
    }
  }

  // Build reverse module dependency map: dep -> dependentModules[]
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

  const affectedAlgorithms = new Set        ();
  const affectedModules = new Set        ();

  const algQueue           = [];
  const modQueue           = [];

  if (isAlg) {
    algQueue.push(nodeId);
  } else {
    modQueue.push(nodeId);
    const mod = graph.modules[nodeId];
    if (mod) {
      for (const algId of mod.algorithmIds) {
        algQueue.push(algId);
      }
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
    sourceKind: isModule ? 'module' : 'algorithm',
    affectedModules: [...affectedModules].sort(),
    affectedAlgorithms: [...affectedAlgorithms].sort(),
    affectedTestCases: [...affectedTestCases].sort(),
  };
}

export function computeCompilationPlan(graph          )                  {
  const algIds = Object.keys(graph.algorithms).sort();
  // Dependency: caller depends on callee (ignoring explicit self-recursion)
  const deps = new Map                     ();
  const dependents = new Map                  ();

  for (const id of algIds) {
    deps.set(id, new Set());
    dependents.set(id, []);
  }

  for (const alg of Object.values(graph.algorithms)) {
    for (const calleeId of alg.calleeIds) {
      if (calleeId === alg.id && alg.recursive) continue;
      if (!graph.algorithms[calleeId]) continue;
      deps.get(alg.id)?.add(calleeId);
      dependents.get(calleeId)?.push(alg.id);
    }
  }

  const inDegree = new Map                ();
  for (const id of algIds) {
    inDegree.set(id, deps.get(id)?.size ?? 0);
  }

  const levels                         = [];
  let ready = algIds.filter((id) => (inDegree.get(id) ?? 0) === 0);
  const scheduled = new Set        ();
  let levelIdx = 0;

  while (ready.length > 0) {
    ready.sort();
    const levelAlgs                                     = [];
    const nextReady           = [];

    for (const id of ready) {
      scheduled.add(id);
      const alg = graph.algorithms[id];
      if (!alg) continue;
      const testFiles = alg.testSuiteIds
        .map((sId) => graph.testSuites[sId]?.target)
        .filter((t)              => Boolean(t));
      levelAlgs.push({
        id: alg.id,
        moduleId: alg.moduleId,
        target: alg.target,
        testFiles,
        dependsOn: [...(deps.get(id) ?? [])].sort(),
      });

      for (const callerId of dependents.get(id) ?? []) {
        const nextDeg = (inDegree.get(callerId) ?? 0) - 1;
        inDegree.set(callerId, nextDeg);
        if (nextDeg === 0) {
          nextReady.push(callerId);
        }
      }
    }

    levels.push({ level: levelIdx, algorithms: levelAlgs });
    levelIdx += 1;
    ready = nextReady;
  }

  const cycleNodes = algIds.filter((id) => !scheduled.has(id));
  return {
    hasCycle: cycleNodes.length > 0,
    cycleNodes,
    levels,
  };
}
