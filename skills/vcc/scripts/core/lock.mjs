import { createHash } from 'node:crypto';
import {
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  renameSync,
  rmSync,
  statSync,
  writeFileSync,
} from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { auditWorkspaceCode } from './audit.mjs';
                                               
import {
  diffFieldLists,
  diffInvariantMaps,
  diffOrderedLines,
  diffSignatureDetails,
  diffTestCaseMaps,
} from './diff.mjs';
import { toPosixPath } from './workspace.mjs';
             
                
                  
                    
             
                          
                       
                        
                           
                  
                     
                  
                 
                  
                          
           
              
                        
                    

function sha256Short(text        )         {
  return createHash('sha256').update(text).digest('hex').slice(0, 16);
}

function hashDiskFile(absPath        )                {
  if (!existsSync(absPath)) return null;
  const normalized = readFileSync(absPath, 'utf8').replace(/\r\n/g, '\n');
  return sha256Short(normalized);
}

export function getLockFilePath(rootDir        )         {
  return join(resolve(rootDir), '.vcc', 'lock.json');
}

export function getSnapshotsRootDir(rootDir        )         {
  return join(resolve(rootDir), '.vcc', 'cache', 'snapshots');
}

export function getInvariantsCachePath(rootDir        )         {
  return join(getSnapshotsRootDir(rootDir), '_invariants.json');
}

export function getNodeSnapshotPath(rootDir        , specRelPath        )         {
  const cleanRel = toPosixPath(specRelPath).replace(/^\/+/, '');
  const root = getSnapshotsRootDir(rootDir);
  const resolved = resolve(root, `${cleanRel}.json`);
  const relCheck = toPosixPath(relative(root, resolved));
  if (relCheck.startsWith('..') || relCheck === '') {
    throw new Error(`Invalid snapshot path derived from "${specRelPath}".`);
  }
  return resolved;
}

function getLegacyMonolithicCachePath(rootDir        )         {
  return join(resolve(rootDir), '.vcc', 'cache', 'snapshots.json');
}

function ensureCacheGitignore(rootDir        )       {
  const cacheDir = join(resolve(rootDir), '.vcc', 'cache');
  mkdirSync(cacheDir, { recursive: true });
  const cacheGitignore = join(cacheDir, '.gitignore');
  if (!existsSync(cacheGitignore)) {
    writeFileSync(cacheGitignore, '*\n', 'utf8');
  }
}

function removeLegacyMonolithicCache(rootDir        )       {
  const legacyPath = getLegacyMonolithicCachePath(rootDir);
  if (existsSync(legacyPath)) {
    rmSync(legacyPath, { force: true });
  }
}

function pruneEmptyDirsUpward(startDir        , stopAtDir        )       {
  const absStop = resolve(stopAtDir);
  let curr = resolve(startDir);
  while (curr !== absStop && curr.startsWith(absStop)) {
    try {
      const entries = readdirSync(curr);
      if (entries.length > 0) break;
      rmSync(curr, { recursive: true, force: true });
      curr = dirname(curr);
    } catch {
      break;
    }
  }
}

export function readVccLock(rootDir        )                                         {
  const lockPath = getLockFilePath(rootDir);
  if (!existsSync(lockPath)) {
    return { exists: false, lock: { lockVersion: '1', nodes: {} } };
  }
  try {
    const parsed = JSON.parse(readFileSync(lockPath, 'utf8'))                        ;
    if (parsed && typeof parsed === 'object' && parsed.nodes && typeof parsed.nodes === 'object') {
      return {
        exists: true,
        lock: {
          lockVersion: '1',
          nodes: parsed.nodes                                   ,
        },
      };
    }
  } catch {
    // treat malformed lockfile as empty so user/agent can re-lock cleanly
  }
  return { exists: false, lock: { lockVersion: '1', nodes: {} } };
}

export function writeVccLock(rootDir        , lock             )         {
  const lockPath = getLockFilePath(rootDir);
  mkdirSync(dirname(lockPath), { recursive: true });
  const sortedNodes                                  = {};
  for (const id of Object.keys(lock.nodes).sort()) {
    const entry = lock.nodes[id] ;
    sortedNodes[id] = {
      kind: entry.kind,
      moduleId: entry.moduleId,
      specFile: entry.specFile,
      specHash: entry.specHash,
      coreSpecHash: entry.coreSpecHash,
      contractHash: entry.contractHash,
      testsHash: entry.testsHash,
      upstreamContractHashes: entry.upstreamContractHashes,
      targetFile: entry.targetFile,
      targetHash: entry.targetHash,
      testFiles: entry.testFiles,
    };
  }
  const canonical              = {
    lockVersion: '1',
    nodes: sortedNodes,
  };
  writeFileSync(lockPath, JSON.stringify(canonical, null, 2) + '\n', 'utf8');
  return lockPath;
}

export function readInvariantsCache(rootDir        )                         {
  const invPath = getInvariantsCachePath(rootDir);
  if (!existsSync(invPath)) return {};
  try {
    const parsed = JSON.parse(readFileSync(invPath, 'utf8'))                           ;
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
      const out                         = {};
      for (const [k, v] of Object.entries(parsed)) {
        if (typeof v === 'string') out[k] = v;
      }
      return out;
    }
  } catch {
    // ignore corrupted cache
  }
  return {};
}

export function writeInvariantsCache(rootDir        , invariants                        )         {
  ensureCacheGitignore(rootDir);
  const invPath = getInvariantsCachePath(rootDir);
  mkdirSync(dirname(invPath), { recursive: true });
  const sorted                         = {};
  for (const id of Object.keys(invariants).sort()) {
    sorted[id] = invariants[id] ;
  }
  writeFileSync(invPath, JSON.stringify(sorted, null, 2) + '\n', 'utf8');
  return invPath;
}

export function readNodeSnapshot(
  rootDir        ,
  specRelPath        ,
)                                 {
  let snapPath        ;
  try {
    snapPath = getNodeSnapshotPath(rootDir, specRelPath);
  } catch {
    return undefined;
  }
  if (!existsSync(snapPath)) return undefined;
  try {
    const parsed = JSON.parse(readFileSync(snapPath, 'utf8'))                      ;
    if (parsed && typeof parsed === 'object' && typeof parsed.target === 'string') {
      return parsed;
    }
  } catch {
    // ignore corrupted per-node cache
  }
  return undefined;
}

export function writeNodeSnapshot(
  rootDir        ,
  specRelPath        ,
  snapshot                    ,
)         {
  ensureCacheGitignore(rootDir);
  const snapPath = getNodeSnapshotPath(rootDir, specRelPath);
  mkdirSync(dirname(snapPath), { recursive: true });
  writeFileSync(snapPath, JSON.stringify(snapshot, null, 2) + '\n', 'utf8');
  return snapPath;
}

function pruneObsoleteSnapshotFiles(rootDir        , keepAbsPaths             )       {
  const snapshotsRoot = getSnapshotsRootDir(rootDir);
  if (!existsSync(snapshotsRoot)) return;
  const invPath = resolve(getInvariantsCachePath(rootDir));

  function walk(dir        )       {
    let entries          ;
    try {
      entries = readdirSync(dir);
    } catch {
      return;
    }
    for (const entry of entries) {
      const full = join(dir, entry);
      let st;
      try {
        st = statSync(full);
      } catch {
        continue;
      }
      if (st.isDirectory()) {
        walk(full);
        try {
          if (readdirSync(full).length === 0) {
            rmSync(full, { recursive: true, force: true });
          }
        } catch {
          // ignore
        }
      } else if (st.isFile() && full.endsWith('.json')) {
        const absFull = resolve(full);
        if (absFull !== invPath && !keepAbsPaths.has(absFull)) {
          rmSync(absFull, { force: true });
        }
      }
    }
  }

  walk(snapshotsRoot);
}

                                                        

function getAllContractNodes(graph          )                   {
  return [
    ...Object.values(graph.dataStructures),
    ...Object.values(graph.algorithms),
  ].sort((a, b) => a.id.localeCompare(b.id));
}

function getCompilableNodes(graph          )                   {
  return getAllContractNodes(graph).filter((n) => !n.external);
}

function buildNodeSnapshot(graph          , node                )                     {
  const invariantIds = node.inheritedInvariantIds.filter((id) => Boolean(graph.invariants[id]));

  const testSuites = node.testSuiteIds
    .map((sid) => graph.testSuites[sid])
    .filter((s)                             => Boolean(s))
    .map((suite) => ({
      name: suite.name,
      target: suite.target,
      cases: suite.caseIds
        .map((ck) => graph.testCases[ck])
        .filter((tc)                               => Boolean(tc))
        .map((tc) => ({
          id: tc.id,
          title: tc.title,
          description: tc.description,
        })),
    }));

  if (node.nodeType === 'data-structure') {
    return {
      visibility: node.visibility,
      language: node.language,
      target: node.target,
      description: node.description,
      nonGoals: [...node.nonGoals],
      fields: node.fields.map((f) => ({
        name: f.name,
        typeExpr: f.typeExpr,
        description: f.description,
      })),
      invariantIds,
      testSuites,
    };
  }

  return {
    visibility: node.visibility,
    language: node.language,
    target: node.target,
    description: node.description,
    nonGoals: [...node.nonGoals],
    signature: {
      input: node.signature.input,
      output: node.signature.output,
      effects: node.signature.effects,
    },
    steps: node.stepsRaw,
    invariantIds,
    examples: node.examples.map((ex) => ({ input: ex.input, output: ex.output })),
    testSuites,
  };
}

                                       
                       
                   
                       
                       
                    
                        
                                                 
                            
                                           
                               
 

function computeAllNodeContracts(graph          )   
                                      
                                             
                                         
  {
  const allNodes = getAllContractNodes(graph);
  const contractHashes = new Map                ();
  const snapshots = new Map                            ();
  const nodesById = new Map                        ();

  for (const node of allNodes) {
    nodesById.set(node.id, node);
    const snap = buildNodeSnapshot(graph, node);
    snapshots.set(node.id, snap);
    const ownerDepends = [...(graph.modules[node.moduleId]?.depends ?? [])].sort();
    const resolvedInvariants = snap.invariantIds.map((invId) => ({
      id: invId,
      statement: graph.invariants[invId]?.statement ?? '',
    }));
    const contractPayload = JSON.stringify({
      kind: node.nodeType,
      visibility: snap.visibility,
      language: snap.language,
      target: snap.target,
      signature: snap.signature,
      fields: snap.fields,
      invariants: resolvedInvariants,
      depends: ownerDepends,
    });
    contractHashes.set(node.id, sha256Short(contractPayload));
  }

  return { contractHashes, snapshots, nodesById };
}

export function computeAllNodeLockData(graph          )                                    {
  const nodes = getCompilableNodes(graph);
  const { contractHashes, snapshots } = computeAllNodeContracts(graph);

  const result = new Map                              ();
  for (const node of nodes) {
    const snap = snapshots.get(node.id) ;
    const contractHash = contractHashes.get(node.id) ;
    const testsHash = sha256Short(JSON.stringify(snap.testSuites));
    const coreSpecHash = sha256Short(
      JSON.stringify({
        contractHash,
        description: snap.description,
        nonGoals: snap.nonGoals,
        steps: snap.steps ?? '',
        examples: snap.examples ?? [],
        testsHash,
        limits: node.limits,
        recursive: node.nodeType === 'algorithm' ? node.recursive : false,
        referenceImplementation: node.referenceImplementation.raw,
        calleeIds: node.nodeType === 'algorithm' ? [...node.calleeIds].sort() : [],
        usedDataStructureIds: [...node.usedDataStructureIds].sort(),
      }),
    );

    const upstreamIdSet = new Set        (node.usedDataStructureIds);
    if (node.nodeType === 'algorithm') {
      for (const cid of node.calleeIds) {
        if (cid !== node.id) upstreamIdSet.add(cid);
      }
    }
    const upstreamIds = [...upstreamIdSet].sort();
    const upstreamContractHashes                         = {};
    for (const uid of upstreamIds) {
      const ch = contractHashes.get(uid);
      if (ch) upstreamContractHashes[uid] = ch;
    }

    const targetHash = hashDiskFile(resolve(graph.rootDir, node.target));
    const testFiles                                = {};
    for (const sid of node.testSuiteIds) {
      const suite = graph.testSuites[sid];
      if (!suite) continue;
      const relTest = toPosixPath(suite.target);
      testFiles[relTest] = hashDiskFile(resolve(graph.rootDir, relTest));
    }

    result.set(node.id, {
      node,
      specHash: node.contentHash,
      coreSpecHash,
      contractHash,
      testsHash,
      upstreamIds,
      upstreamContractHashes,
      targetHash,
      testFiles,
      snapshot: snap,
    });
  }

  return result;
}

export function computeWorkspaceStatus(
  graph          ,
  options                                                           = {},
)                        {
  const { exists: lockExists, lock } = readVccLock(graph.rootDir);
  const lockFileRel = '.vcc/lock.json';
  const audit = options.audit ?? auditWorkspaceCode(graph, options.auditOptions);
  const computedMap = computeAllNodeLockData(graph);

  const errorsByNode = new Map                      ();
  for (const diag of audit.diagnostics) {
    if (diag.severity === 'error' && diag.nodeId) {
      const arr = errorsByNode.get(diag.nodeId) ?? [];
      arr.push(diag);
      errorsByNode.set(diag.nodeId, arr);
    }
  }

  const counts                                 = {
    CLEAN: 0,
    NOTES_ONLY: 0,
    NEW: 0,
    SPEC_CHANGED: 0,
    UPSTREAM_CHANGED: 0,
    CODE_REFINED: 0,
    DRIFTED: 0,
  };

  // First pass: identify per-node contract changes against lockfile
  const contractChangedMap = new Map                 ();
  for (const [id, data] of computedMap.entries()) {
    const locked = lock.nodes[id];
    contractChangedMap.set(id, !locked || locked.contractHash !== data.contractHash);
  }

  const statusEntries                    = [];
  const lockDiagnostics               = [];

  for (const [id, data] of computedMap.entries()) {
    const locked = lock.nodes[id];
    const nodeErrors = errorsByNode.get(id) ?? [];
    const targetMissing = data.targetHash === null;
    const anyTestMissing = Object.values(data.testFiles).some((h) => h === null);
    const reasons           = [];

    const changedUpstreams           = [];
    if (locked) {
      for (const uid of data.upstreamIds) {
        const prevHash = locked.upstreamContractHashes[uid];
        const currHash = data.upstreamContractHashes[uid];
        if (!prevHash || prevHash !== currHash || contractChangedMap.get(uid) === true) {
          changedUpstreams.push(uid);
        }
      }
      for (const oldUid of Object.keys(locked.upstreamContractHashes)) {
        if (!data.upstreamIds.includes(oldUid) && !changedUpstreams.includes(oldUid)) {
          changedUpstreams.push(oldUid);
        }
      }
    }

    let state                ;
    const contractChanged = !locked || locked.contractHash !== data.contractHash;
    const testsChanged = !locked || locked.testsHash !== data.testsHash;

    if (!locked) {
      state = 'NEW';
      if (targetMissing || anyTestMissing) {
        reasons.push('Node has not been built or locked yet.');
      } else if (nodeErrors.length > 0) {
        reasons.push(
          `Unlocked node has existing files that fail ${nodeErrors.length} audit check(s): ${[...new Set(nodeErrors.map((e) => e.code))].join(', ')}.`,
        );
      } else {
        reasons.push('Target and test files pass audit but have not been sealed in .vcc/lock.json yet.');
      }
    } else if (targetMissing || anyTestMissing) {
      state = 'NEW';
      reasons.push('Previously locked target or test file is missing on disk.');
    } else if (locked.coreSpecHash !== data.coreSpecHash) {
      state = 'SPEC_CHANGED';
      reasons.push('Specification changed since last locked build.');
      if (contractChanged) reasons.push('Public contract (signature/fields/invariants/depends) changed.');
      if (testsChanged) reasons.push('TestSuites / [TC-xxx] specification changed.');
      if (lockExists) {
        lockDiagnostics.push({
          code: 'WARN_STALE_TARGET',
          severity: 'warning',
          nodeId: id,
          file: data.node.relPath,
          message: `Specification "${data.node.relPath}" changed since last locked build of "${data.node.target}".`,
          hint: `Run incremental vcc-build ("vcc slice ${id} --incremental") and seal with "vcc lock".`,
        });
      }
    } else if (changedUpstreams.length > 0) {
      state = 'UPSTREAM_CHANGED';
      reasons.push(`Upstream contract(s) changed: ${changedUpstreams.join(', ')}.`);
      if (lockExists) {
        lockDiagnostics.push({
          code: 'WARN_UPSTREAM_CONTRACT_CHANGED',
          severity: 'warning',
          nodeId: id,
          file: data.node.target,
          message: `Upstream contract(s) (${changedUpstreams.join(', ')}) changed since "${id}" was last locked.`,
          hint: `Verify or patch "${data.node.target}" via "vcc slice ${id} --incremental" and seal with "vcc lock".`,
        });
      }
    } else if (nodeErrors.length > 0) {
      state = 'DRIFTED';
      reasons.push(
        `Code drifted and violated hard-boundary check(s): ${[...new Set(nodeErrors.map((e) => e.code))].join(', ')}.`,
      );
    } else {
      const targetCodeModified = locked.targetHash !== data.targetHash;
      const testCodeModified =
        Object.keys(data.testFiles).length !== Object.keys(locked.testFiles).length ||
        Object.entries(data.testFiles).some(([p, h]) => locked.testFiles[p] !== h);

      if (targetCodeModified || testCodeModified) {
        state = 'CODE_REFINED';
        if (targetCodeModified) reasons.push(`Target file "${data.node.target}" was modified manually while all boundary checks still pass.`);
        if (testCodeModified) reasons.push('Test suite file(s) were modified manually while all 1:1 [TC-xxx] checks still pass.');
        if (lockExists) {
          lockDiagnostics.push({
            code: 'WARN_CODE_REFINED',
            severity: 'warning',
            nodeId: id,
            file: data.node.target,
            message: `Implementation of "${id}" was refined manually since last lock (all hard boundaries pass).`,
            hint: `Run "vcc lock ${id}" (or "vcc lock") after running tests to accept and seal the refined code hash.`,
          });
        }
      } else if (locked.specHash !== data.specHash) {
        state = 'NOTES_ONLY';
        reasons.push('Only freeform ## Notes changed; no code recompilation needed.');
      } else {
        state = 'CLEAN';
      }
    }

    counts[state] += 1;
    const dirty =
      state === 'NEW' ||
      state === 'SPEC_CHANGED' ||
      state === 'UPSTREAM_CHANGED' ||
      state === 'DRIFTED';

    statusEntries.push({
      id,
      kind: data.node.nodeType,
      moduleId: data.node.moduleId,
      specFile: data.node.relPath,
      targetFile: data.node.target,
      state,
      dirty,
      contractChanged,
      testsChanged,
      reasons,
      changedUpstreams,
    });
  }

  const activeTargetToNodeId = new Map                ();
  for (const [id, data] of computedMap.entries()) {
    activeTargetToNodeId.set(toPosixPath(data.node.target), id);
  }

  const removedLockedNodes = Object.keys(lock.nodes)
    .filter((id) => !computedMap.has(id))
    .sort();

  const removedLockedDetails                            = removedLockedNodes.map((id) => {
    const entry = lock.nodes[id] ;
    const targetFile = toPosixPath(entry.targetFile);
    const claimedByNodeId = activeTargetToNodeId.get(targetFile);
    return {
      id,
      specFile: entry.specFile,
      targetFile,
      testFiles: Object.keys(entry.testFiles ?? {}).sort(),
      ...(claimedByNodeId ? { claimedByNodeId } : {}),
    };
  });

  const clean =
    counts.NEW === 0 &&
    counts.SPEC_CHANGED === 0 &&
    counts.UPSTREAM_CHANGED === 0 &&
    counts.DRIFTED === 0;

  return {
    lockExists,
    lockFile: lockFileRel,
    clean,
    counts,
    nodes: statusEntries,
    removedLockedNodes,
    removedLockedDetails,
    diagnostics: lockDiagnostics,
  };
}

function computeSpecDelta(
  prev                                ,
  prevInvariantsMap                        ,
  curr                    ,
  currInvariantsMap                        ,
  contractChanged         ,
  testsChanged         ,
)                       {
  if (!prev) {
    return {
      hasPreviousSnapshot: false,
      contractChanged,
      descriptionChanged: true,
      stepsChanged: Boolean(curr.steps),
      invariantsChanged: curr.invariantIds.length > 0,
      examplesChanged: (curr.examples?.length ?? 0) > 0,
      testsChanged,
      signatureChanges: [],
      fieldsAdded: (curr.fields ?? []).map((f) => f.name),
      fieldsRemoved: [],
      fieldsModified: [],
      invariantsAdded: [...curr.invariantIds],
      invariantsRemoved: [],
      testCasesAdded: curr.testSuites.flatMap((s) => s.cases.map((c) => c.id)),
      testCasesRemoved: [],
      testCasesModified: [],
      stepsDiff: [],
    };
  }

  const signatureChanges = diffSignatureDetails(prev, curr);
  const { added: fieldsAdded, removed: fieldsRemoved, modified: fieldsModified } = diffFieldLists(
    prev.fields ?? [],
    curr.fields ?? [],
  );

  const prevInvIds = prev.invariantIds ?? [];
  const prevInvs = new Map(prevInvIds.map((id) => [id, prevInvariantsMap[id] ?? '']));
  const currInvs = new Map(curr.invariantIds.map((id) => [id, currInvariantsMap[id] ?? '']));
  const invDiff = diffInvariantMaps(prevInvs, currInvs);

  const prevCases = new Map(
    prev.testSuites.flatMap((s) => s.cases.map((c) => [c.id, `${s.target}|${c.title}|${c.description}`])),
  );
  const currCases = new Map(
    curr.testSuites.flatMap((s) => s.cases.map((c) => [c.id, `${s.target}|${c.title}|${c.description}`])),
  );
  const tcDiff = diffTestCaseMaps(prevCases, currCases);

  const prevSteps = prev.steps ?? '';
  const currSteps = curr.steps ?? '';
  const stepsChanged = prevSteps !== currSteps;
  const stepsDiff = stepsChanged ? diffOrderedLines(prevSteps, currSteps) : [];

  const examplesChanged =
    JSON.stringify(prev.examples ?? []) !== JSON.stringify(curr.examples ?? []);

  return {
    hasPreviousSnapshot: true,
    contractChanged,
    descriptionChanged: prev.description !== curr.description,
    stepsChanged,
    invariantsChanged:
      invDiff.added.length > 0 || invDiff.removed.length > 0 || invDiff.modified.length > 0,
    examplesChanged,
    testsChanged,
    signatureChanges,
    fieldsAdded,
    fieldsRemoved,
    fieldsModified,
    invariantsAdded: invDiff.added,
    invariantsRemoved: invDiff.removed,
    testCasesAdded: tcDiff.added,
    testCasesRemoved: tcDiff.removed,
    testCasesModified: tcDiff.modified,
    stepsDiff,
  };
}

export function buildIncrementalSliceContext(
  graph          ,
  nodeId        ,
  precomputed                                                                          ,
)                                 {
  const computedMap = computeAllNodeLockData(graph);
  const data = computedMap.get(nodeId);
  if (!data) return null;

  const { lock } = readVccLock(graph.rootDir);
  const prevInvariantsMap = readInvariantsCache(graph.rootDir);
  const currInvariantsMap                         = {};
  for (const inv of Object.values(graph.invariants)) {
    currInvariantsMap[inv.id] = inv.statement;
  }

  const auditReport = precomputed?.auditReport ?? auditWorkspaceCode(graph);
  const statusReport =
    precomputed?.statusReport ?? computeWorkspaceStatus(graph, { audit: auditReport });
  const statusEntry = statusReport.nodes.find((n) => n.id === nodeId);
  if (!statusEntry) return null;

  const locked = lock.nodes[nodeId];
  // O(1) read of only this node's mirrored snapshot file (never guesses rename by targetFile)
  const prevSnap = locked
    ? readNodeSnapshot(graph.rootDir, locked.specFile)
    : undefined;
  const absTarget = resolve(graph.rootDir, data.node.target);
  const targetExists = existsSync(absTarget);
  const mode                     = targetExists ? 'patch' : 'create';

  const specDelta = computeSpecDelta(
    prevSnap,
    prevInvariantsMap,
    data.snapshot,
    currInvariantsMap,
    statusEntry.contractChanged,
    statusEntry.testsChanged,
  );

  const upstreamDeltas                             = [];
  const allContracts =
    statusEntry.changedUpstreams.length > 0 ? computeAllNodeContracts(graph) : null;
  for (const uid of statusEntry.changedUpstreams) {
    const upCurrData = computedMap.get(uid);
    const upExtNode = !upCurrData ? allContracts?.nodesById.get(uid) : undefined;
    const upCurrSnap = upCurrData?.snapshot ?? (upExtNode ? allContracts?.snapshots.get(uid) : undefined);
    const upCurrKind = upCurrData?.node.nodeType ?? upExtNode?.nodeType;
    const upLocked = lock.nodes[uid];
    const upPrevSpecFile = upLocked?.specFile ?? upExtNode?.relPath;
    const upPrev = upPrevSpecFile ? readNodeSnapshot(graph.rootDir, upPrevSpecFile) : undefined;
    if (!upCurrSnap || !upCurrKind) {
      upstreamDeltas.push({
        id: uid,
        kind: 'algorithm',
        summary: ['Upstream dependency was removed from workspace.'],
      });
      continue;
    }
    const upDelta = computeSpecDelta(
      upPrev,
      prevInvariantsMap,
      upCurrSnap,
      currInvariantsMap,
      true,
      false,
    );
    const summary           = [];
    summary.push(...upDelta.signatureChanges);
    if (upDelta.fieldsAdded.length > 0) summary.push(`fields added: ${upDelta.fieldsAdded.join(', ')}`);
    if (upDelta.fieldsRemoved.length > 0) summary.push(`fields removed: ${upDelta.fieldsRemoved.join(', ')}`);
    if (upDelta.fieldsModified.length > 0) summary.push(`fields modified: ${upDelta.fieldsModified.join(', ')}`);
    if (upDelta.invariantsAdded.length > 0) summary.push(`invariants added: ${upDelta.invariantsAdded.join(', ')}`);
    if (summary.length === 0) summary.push('Upstream contract updated.');
    upstreamDeltas.push({
      id: uid,
      kind: upCurrKind,
      summary,
    });
  }

  // Determine player-vs-referee test isolation policy
  const suiteTargetList = [...Object.keys(data.testFiles)];
  const auditEntry = auditReport.entries.find((e) => e.algorithmId === nodeId);
  const allTestsHealthyOnDisk =
    suiteTargetList.length === 0 ||
    (suiteTargetList.every((rel) => existsSync(resolve(graph.rootDir, rel))) &&
      Boolean(
        auditEntry &&
          auditEntry.testSuites.every(
            (s) =>
              s.exists &&
              s.missingCaseIds.length === 0 &&
              s.skippedCaseIds.length === 0 &&
              s.emptyAssertionCaseIds.length === 0,
          ),
      ));

  const testsReadOnly =
    Boolean(locked) && !statusEntry.testsChanged && allTestsHealthyOnDisk && suiteTargetList.length > 0;
  const editableTestFiles = testsReadOnly ? [] : suiteTargetList;
  const readOnlyTestFiles = testsReadOnly ? suiteTargetList : [];
  const twoStageRequired = !testsReadOnly && suiteTargetList.length > 0;

  const testPolicy                        = {
    testsReadOnly,
    twoStageRequired,
    editableTestFiles,
    readOnlyTestFiles,
    rationale: testsReadOnly
      ? 'TestSuites specification has not changed since last lock and all [TC-xxx] suites are intact on disk; test files are locked read-only to prevent weakening assertions during code updates.'
      : suiteTargetList.length === 0
        ? 'Node declares no local TestSuites.'
        : 'Author or update TestSuite files from .gnd first (Stage A), then treat test files as read-only while implementing target code (Stage B).',
  };

  const existingTests = suiteTargetList.map((rel) => {
    const abs = resolve(graph.rootDir, rel);
    const exists = existsSync(abs);
    return {
      path: rel,
      exists,
      readOnly: testsReadOnly,
      content: exists ? readFileSync(abs, 'utf8') : undefined,
    };
  });

  return {
    mode,
    state: statusEntry.state,
    reasons: statusEntry.reasons,
    specDelta,
    upstreamDeltas,
    existingTarget: {
      path: data.node.target,
      exists: targetExists,
      content: targetExists ? readFileSync(absTarget, 'utf8') : undefined,
    },
    existingTests,
    testPolicy,
  };
}

export function lockWorkspace(
  graph          ,
  options   
                       
                                   
                                
    = {},
)                  {
  const specErrors = (options.specDiagnostics ?? []).filter((d) => d.severity === 'error');
  const audit = auditWorkspaceCode(graph, options.auditOptions);
  const lockFileRel = '.vcc/lock.json';
  const targetFilter =
    options.nodeIds && options.nodeIds.length > 0 ? new Set(options.nodeIds) : null;

  const allContracts = computeAllNodeContracts(graph);
  const computedMap = computeAllNodeLockData(graph);
  if (targetFilter) {
    for (const id of targetFilter) {
      const extNode = allContracts.nodesById.get(id);
      if (extNode?.external) {
        return {
          ok: false,
          lockFile: lockFileRel,
          lockedNodeIds: [],
          prunedNodeIds: [],
          diagnostics: [
            {
              code: 'ERR_EXTERNAL_READONLY',
              severity: 'error',
              nodeId: id,
              file: extNode.relPath,
              message: `External node "${id}" is read-only and cannot be compiled or locked directly.`,
              hint: 'Lock internal workspace nodes instead (or run "vcc lock" with no IDs).',
            },
          ],
        };
      }
      if (!computedMap.has(id)) {
        return {
          ok: false,
          lockFile: lockFileRel,
          lockedNodeIds: [],
          prunedNodeIds: [],
          diagnostics: [
            {
              code: 'ERR_UNKNOWN_NODE',
              severity: 'error',
              nodeId: id,
              message: `Cannot lock unknown data-structure or algorithm node "${id}".`,
              hint: 'Pass a valid data-structure or algorithm ID, or run "vcc lock" with no IDs to lock the entire workspace.',
            },
          ],
        };
      }
    }
  }

  const blockingDiagnostics = [...specErrors, ...audit.diagnostics.filter((d) => d.severity === 'error')].filter(
    (d) => !targetFilter || !d.nodeId || targetFilter.has(d.nodeId),
  );

  if (blockingDiagnostics.length > 0) {
    return {
      ok: false,
      lockFile: lockFileRel,
      lockedNodeIds: [],
      prunedNodeIds: [],
      diagnostics: blockingDiagnostics,
    };
  }

  const { lock } = readVccLock(graph.rootDir);
  const invCache = readInvariantsCache(graph.rootDir);
  const lockedNodeIds           = [];

  for (const [id, data] of computedMap.entries()) {
    if (targetFilter && !targetFilter.has(id)) continue;
    const prevEntry = lock.nodes[id];
    if (prevEntry && prevEntry.specFile !== data.node.relPath) {
      // Remove stale snapshot at previous path if this node's spec file moved
      try {
        const oldSnapPath = getNodeSnapshotPath(graph.rootDir, prevEntry.specFile);
        if (existsSync(oldSnapPath)) {
          rmSync(oldSnapPath, { force: true });
          pruneEmptyDirsUpward(dirname(oldSnapPath), getSnapshotsRootDir(graph.rootDir));
        }
      } catch {
        // ignore invalid legacy path
      }
    }

    const cleanTestFiles                         = {};
    for (const [rel, hash] of Object.entries(data.testFiles)) {
      if (hash !== null) cleanTestFiles[rel] = hash;
    }
    lock.nodes[id] = {
      kind: data.node.nodeType,
      moduleId: data.node.moduleId,
      specFile: data.node.relPath,
      specHash: data.specHash,
      coreSpecHash: data.coreSpecHash,
      contractHash: data.contractHash,
      testsHash: data.testsHash,
      upstreamContractHashes: data.upstreamContractHashes,
      targetFile: data.node.target,
      targetHash: data.targetHash ?? '',
      testFiles: cleanTestFiles,
    };

    // O(1) write for this node's mirrored snapshot file (plus any referenced external upstream contract snapshots)
    writeNodeSnapshot(graph.rootDir, data.node.relPath, data.snapshot);
    for (const invId of data.snapshot.invariantIds) {
      const inv = graph.invariants[invId];
      if (inv) invCache[invId] = inv.statement;
    }
    for (const uid of data.upstreamIds) {
      const extUpNode = allContracts.nodesById.get(uid);
      const extUpSnap = allContracts.snapshots.get(uid);
      if (extUpNode?.external && extUpSnap) {
        writeNodeSnapshot(graph.rootDir, extUpNode.relPath, extUpSnap);
        for (const invId of extUpSnap.invariantIds) {
          const inv = graph.invariants[invId];
          if (inv) invCache[invId] = inv.statement;
        }
      }
    }
    lockedNodeIds.push(id);
  }

  const prunedNodeIds           = [];
  if (!targetFilter) {
    for (const existingId of Object.keys(lock.nodes)) {
      if (!computedMap.has(existingId)) {
        delete lock.nodes[existingId];
        prunedNodeIds.push(existingId);
      }
    }
    const keepSnapAbsPaths = new Set        ();
    const activeInvIds = new Set        ();
    for (const [id, entry] of Object.entries(lock.nodes)) {
      try {
        keepSnapAbsPaths.add(resolve(getNodeSnapshotPath(graph.rootDir, entry.specFile)));
      } catch {
        // ignore
      }
      const data = computedMap.get(id);
      if (data) {
        for (const invId of data.snapshot.invariantIds) activeInvIds.add(invId);
        for (const uid of data.upstreamIds) {
          const extUpNode = allContracts.nodesById.get(uid);
          const extUpSnap = allContracts.snapshots.get(uid);
          if (extUpNode?.external && extUpSnap) {
            try {
              keepSnapAbsPaths.add(resolve(getNodeSnapshotPath(graph.rootDir, extUpNode.relPath)));
            } catch {
              // ignore
            }
            for (const invId of extUpSnap.invariantIds) activeInvIds.add(invId);
          }
        }
      }
    }
    pruneObsoleteSnapshotFiles(graph.rootDir, keepSnapAbsPaths);
    for (const invId of Object.keys(invCache)) {
      if (!activeInvIds.has(invId)) delete invCache[invId];
    }
  }

  removeLegacyMonolithicCache(graph.rootDir);
  writeInvariantsCache(graph.rootDir, invCache);
  writeVccLock(graph.rootDir, lock);
  return {
    ok: true,
    lockFile: lockFileRel,
    lockedNodeIds: lockedNodeIds.sort(),
    prunedNodeIds: prunedNodeIds.sort(),
    diagnostics: [],
  };
}

/**
 * Explicitly migrates .vcc/lock.json keys and mirrored snapshot files after a user-invoked
 * `vcc rename`. Never overwrites coreSpecHash/contractHash so any real contract or signature
 * change (such as a renamed data-structure type name) still marks downstream callers dirty.
 */
export function migrateLockAfterRename(
  rootDir        ,
  renamedGraph          ,
  idMap                             ,
  relPathMap                             ,
)          {
  const { exists, lock } = readVccLock(rootDir);
  if (!exists) return false;

  const computedAfter = computeAllNodeLockData(renamedGraph);
  const nextNodes                                  = {};
  let changed = false;

  for (const [oldId, entry] of Object.entries(lock.nodes)) {
    const newId = idMap.get(oldId) ?? oldId;
    const newModuleId = idMap.get(entry.moduleId) ?? entry.moduleId;
    const newSpecFile = relPathMap.get(entry.specFile) ?? entry.specFile;

    const nextUpstreams                         = {};
    for (const [upOldId, hash] of Object.entries(entry.upstreamContractHashes ?? {})) {
      const upNewId = idMap.get(upOldId) ?? upOldId;
      nextUpstreams[upNewId] = hash;
      if (upNewId !== upOldId) changed = true;
    }

    if (newId !== oldId || newModuleId !== entry.moduleId || newSpecFile !== entry.specFile) {
      changed = true;
    }

    // Move mirrored snapshot file if the spec path changed
    if (newSpecFile !== entry.specFile) {
      try {
        const oldSnap = getNodeSnapshotPath(rootDir, entry.specFile);
        const newSnap = getNodeSnapshotPath(rootDir, newSpecFile);
        if (existsSync(oldSnap) && oldSnap !== newSnap) {
          mkdirSync(dirname(newSnap), { recursive: true });
          renameSync(oldSnap, newSnap);
          pruneEmptyDirsUpward(dirname(oldSnap), getSnapshotsRootDir(rootDir));
        }
      } catch {
        // ignore snapshot move errors; next lock will regenerate it
      }
    }

    // If only frontmatter id/path changed (coreSpecHash unchanged), sync specHash so node stays CLEAN
    const afterData = computedAfter.get(newId);
    const syncedSpecHash =
      afterData && afterData.coreSpecHash === entry.coreSpecHash
        ? afterData.specHash
        : entry.specHash;

    nextNodes[newId] = {
      ...entry,
      moduleId: newModuleId,
      specFile: newSpecFile,
      specHash: syncedSpecHash,
      upstreamContractHashes: nextUpstreams,
    };
  }

  if (changed) {
    removeLegacyMonolithicCache(rootDir);
    writeVccLock(rootDir, { lockVersion: '1', nodes: nextNodes });
  }
  return changed;
}
