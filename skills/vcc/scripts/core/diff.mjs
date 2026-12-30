import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync, realpathSync, statSync } from 'node:fs';
import { relative, resolve } from 'node:path';
import { checkVccGraph } from './checker.mjs';
import { buildVccGraph } from './graph.mjs';
import { IGNORED_DIRS, loadSpecsFromEntries, toPosixPath } from './workspace.mjs';
             
                      
                          
                  
                   
           
                    

function isIgnoredRelPath(relPath        )          {
  return relPath.split('/').some((seg) => IGNORED_DIRS.has(seg));
}

                                  
               
                   
                      
 

                                
                      
                    
               
                  
                   
                    
    
 

export function diffFieldLists(
  beforeFields                            ,
  afterFields                            ,
)                                                             {
  const baseMap = new Map(beforeFields.map((f) => [f.name, f]));
  const currMap = new Map(afterFields.map((f) => [f.name, f]));
  const added = [...currMap.keys()].filter((k) => !baseMap.has(k)).sort();
  const removed = [...baseMap.keys()].filter((k) => !currMap.has(k)).sort();
  const modified = [...currMap.keys()]
    .filter((k) => {
      const bf = baseMap.get(k);
      const cf = currMap.get(k);
      return Boolean(bf && cf && (bf.typeExpr !== cf.typeExpr || bf.description !== cf.description));
    })
    .sort();
  return { added, removed, modified };
}

export function diffSignatureDetails(before               , after               )           {
  const changes           = [];
  if (before.visibility !== undefined && after.visibility !== undefined && before.visibility !== after.visibility) {
    changes.push(`visibility: ${before.visibility} -> ${after.visibility}`);
  }
  if (before.language !== undefined && after.language !== undefined && before.language !== after.language) {
    changes.push(`language: ${before.language} -> ${after.language}`);
  }
  if (before.signature || after.signature) {
    if ((before.signature?.input ?? '') !== (after.signature?.input ?? '')) {
      changes.push(`Input: ${before.signature?.input || '(none)'} -> ${after.signature?.input || '(none)'}`);
    }
    if ((before.signature?.output ?? '') !== (after.signature?.output ?? '')) {
      changes.push(`Output: ${before.signature?.output || '(none)'} -> ${after.signature?.output || '(none)'}`);
    }
    if ((before.signature?.effects ?? '') !== (after.signature?.effects ?? '')) {
      changes.push(`Effects: ${before.signature?.effects || '(none)'} -> ${after.signature?.effects || '(none)'}`);
    }
  }
  return changes;
}

export function diffInvariantMaps(
  beforeMap                             ,
  afterMap                             ,
)   
                  
                    
                                                                 
  {
  const added = [...afterMap.keys()].filter((id) => !beforeMap.has(id)).sort();
  const removed = [...beforeMap.keys()].filter((id) => !afterMap.has(id)).sort();
  const modified = [...afterMap.keys()]
    .filter((id) => beforeMap.has(id) && beforeMap.get(id) !== afterMap.get(id))
    .sort()
    .map((id) => ({
      id,
      before: beforeMap.get(id) ,
      after: afterMap.get(id) ,
    }));
  return { added, removed, modified };
}

export function diffTestCaseMaps(
  beforeMap                             ,
  afterMap                             ,
)                                                             {
  const added = [...afterMap.keys()].filter((id) => !beforeMap.has(id)).sort();
  const removed = [...beforeMap.keys()].filter((id) => !afterMap.has(id)).sort();
  const modified = [...afterMap.keys()]
    .filter((id) => beforeMap.has(id) && beforeMap.get(id) !== afterMap.get(id))
    .sort();
  return { added, removed, modified };
}

/**
 * Order-preserving LCS line diff with 1 line of surrounding context around changed hunks.
 * Accurately detects line reorderings (not just set additions/removals).
 */
export function diffOrderedLines(
  beforeText        ,
  afterText        ,
  maxLines = 60,
)           {
  const norm = (text        )           =>
    text
      .replace(/\r\n/g, '\n')
      .split('\n')
      .map((l) => l.trimEnd());

  const a = norm(beforeText);
  const b = norm(afterText);
  if (a.length === b.length && a.every((line, idx) => line === b[idx])) {
    return [];
  }

  // Trim identical leading and trailing lines to keep DP small
  let prefix = 0;
  while (prefix < a.length && prefix < b.length && a[prefix] === b[prefix]) {
    prefix += 1;
  }
  let suffix = 0;
  while (
    suffix < a.length - prefix &&
    suffix < b.length - prefix &&
    a[a.length - 1 - suffix] === b[b.length - 1 - suffix]
  ) {
    suffix += 1;
  }

  const aMid = a.slice(prefix, a.length - suffix);
  const bMid = b.slice(prefix, b.length - suffix);

  const ops                                               = [];
  if (prefix > 0) {
    ops.push({ op: ' ', line: a[prefix - 1]  });
  }

  const m = aMid.length;
  const n = bMid.length;
  if (m * n <= 250_000) {
    const stride = n + 1;
    const dp = new Int32Array((m + 1) * stride);
    for (let i = m - 1; i >= 0; i -= 1) {
      for (let j = n - 1; j >= 0; j -= 1) {
        if (aMid[i] === bMid[j]) {
          dp[i * stride + j] = dp[(i + 1) * stride + (j + 1)]  + 1;
        } else {
          const down = dp[(i + 1) * stride + j] ;
          const right = dp[i * stride + (j + 1)] ;
          dp[i * stride + j] = down >= right ? down : right;
        }
      }
    }

    let i = 0;
    let j = 0;
    while (i < m && j < n) {
      if (aMid[i] === bMid[j]) {
        ops.push({ op: ' ', line: aMid[i]  });
        i += 1;
        j += 1;
      } else if (dp[(i + 1) * stride + j]  >= dp[i * stride + (j + 1)] ) {
        ops.push({ op: '-', line: aMid[i]  });
        i += 1;
      } else {
        ops.push({ op: '+', line: bMid[j]  });
        j += 1;
      }
    }
    while (i < m) {
      ops.push({ op: '-', line: aMid[i]  });
      i += 1;
    }
    while (j < n) {
      ops.push({ op: '+', line: bMid[j]  });
      j += 1;
    }
  } else {
    // Safety fallback for unusually large inputs
    for (const line of aMid) ops.push({ op: '-', line });
    for (const line of bMid) ops.push({ op: '+', line });
  }

  if (suffix > 0) {
    ops.push({ op: ' ', line: a[a.length - suffix]  });
  }

  // Emit changed lines + 1 line of adjacent context
  const include = new Array         (ops.length).fill(false);
  for (let idx = 0; idx < ops.length; idx += 1) {
    if (ops[idx] .op !== ' ') {
      include[idx] = true;
      if (idx > 0) include[idx - 1] = true;
      if (idx + 1 < ops.length) include[idx + 1] = true;
    }
  }

  const out           = [];
  let skipping = false;
  for (let idx = 0; idx < ops.length; idx += 1) {
    if (!include[idx]) {
      skipping = true;
      continue;
    }
    if (skipping && out.length > 0) {
      out.push('...');
    }
    skipping = false;
    const item = ops[idx] ;
    out.push(item.op === ' ' ? `  ${item.line}` : `${item.op} ${item.line}`);
    if (out.length >= maxLines) break;
  }

  return out;
}

export function loadBaselineGraphFromGit(rootDir        , gitRef        )           {
  const absRoot = resolve(rootDir);
  const realAbsRoot = realpathSync(absRoot);
  const gitRoot = realpathSync(
    execFileSync('git', ['-C', realAbsRoot, 'rev-parse', '--show-toplevel'], {
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'pipe'],
    }).trim(),
  );

  const relPrefix = toPosixPath(relative(gitRoot, realAbsRoot));
  const lsArgs = ['-C', gitRoot, 'ls-tree', '-r', '--name-only', gitRef];
  if (relPrefix && relPrefix !== '.') {
    lsArgs.push('--', relPrefix);
  }

  const listed = execFileSync('git', lsArgs, {
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'pipe'],
  })
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean);

  const entries                                              = [];
  for (const gitRel of listed) {
    if (!gitRel.endsWith('.gnd')) continue;
    const localRel =
      relPrefix && relPrefix !== '.' && gitRel.startsWith(`${relPrefix}/`)
        ? gitRel.slice(relPrefix.length + 1)
        : gitRel;
    if (isIgnoredRelPath(localRel)) continue;

    const content = execFileSync('git', ['-C', gitRoot, 'show', `${gitRef}:${gitRel}`], {
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    entries.push({ relPath: localRel, content });
  }

  const loaded = loadSpecsFromEntries(absRoot, entries);
  const graph = buildVccGraph(absRoot, loaded.specs, loaded.diagnostics);
  checkVccGraph(graph);
  return graph;
}

export function loadBaselineGraph(
  rootDir        ,
  baseSpec = 'HEAD',
)                                     {
  const candidatePath = resolve(baseSpec);
  if (existsSync(candidatePath) && statSync(candidatePath).isFile()) {
    const parsed = JSON.parse(readFileSync(candidatePath, 'utf8'))            ;
    if (!parsed || typeof parsed !== 'object' || !parsed.modules || !parsed.algorithms) {
      throw new Error(`Baseline JSON "${baseSpec}" is not a valid VccGraph document.`);
    }
    return { graph: parsed, label: baseSpec };
  }

  const graph = loadBaselineGraphFromGit(rootDir, baseSpec);
  return { graph, label: `git:${baseSpec}` };
}

function setDiff(before          , after          )                                         {
  const bSet = new Set(before);
  const aSet = new Set(after);
  return {
    added: [...aSet].filter((x) => !bSet.has(x)).sort(),
    removed: [...bSet].filter((x) => !aSet.has(x)).sort(),
  };
}

export function diffGraphs(
  base          ,
  current          ,
  baseLabel = 'base',
)                  {
  const baseModIds = new Set(Object.keys(base.modules));
  const currModIds = new Set(Object.keys(current.modules));

  const rawRemovedMods = [...baseModIds].filter((id) => !currModIds.has(id)).sort();
  const rawAddedMods = [...currModIds].filter((id) => !baseModIds.has(id)).sort();

  const renamedMods                                        = [];
  const matchedRemovedMods = new Set        ();
  const matchedAddedMods = new Set        ();

  for (const remId of rawRemovedMods) {
    const rem = base.modules[remId];
    if (!rem) continue;
    const matchAddId = rawAddedMods.find((addId) => {
      if (matchedAddedMods.has(addId)) return false;
      const add = current.modules[addId];
      if (!add) return false;
      return add.target === rem.target || add.contentHash === rem.contentHash;
    });
    if (matchAddId) {
      const add = current.modules[matchAddId] ;
      matchedRemovedMods.add(remId);
      matchedAddedMods.add(matchAddId);
      renamedMods.push({
        fromId: remId,
        toId: matchAddId,
        fromFile: rem.relPath,
        toFile: add.relPath,
      });
    }
  }

  const removedMods = rawRemovedMods
    .filter((id) => !matchedRemovedMods.has(id))
    .map((id) => ({ id, file: base.modules[id]?.relPath ?? '' }));
  const addedMods = rawAddedMods
    .filter((id) => !matchedAddedMods.has(id))
    .map((id) => ({ id, file: current.modules[id]?.relPath ?? '' }));

  const modifiedMods                     = [];
  for (const id of [...currModIds].filter((m) => baseModIds.has(m)).sort()) {
    const b = base.modules[id] ;
    const c = current.modules[id] ;
    const changes           = [];
    if (b.responsibility !== c.responsibility) changes.push('responsibility');
    if ((b.referenceImplementation?.raw ?? '') !== (c.referenceImplementation?.raw ?? '')) {
      changes.push('reference-implementation');
    }
    if ((b.notes ?? '') !== (c.notes ?? '')) changes.push('notes');
    if (Boolean(b.external) !== Boolean(c.external)) {
      changes.push(`external (${Boolean(b.external)} -> ${Boolean(c.external)})`);
    }
    if (b.language !== c.language) changes.push(`language (${b.language} -> ${c.language})`);
    if (b.target !== c.target) changes.push(`target (${b.target} -> ${c.target})`);

    const depDiff = setDiff(b.depends, c.depends);
    if (depDiff.added.length > 0 || depDiff.removed.length > 0) changes.push('depends');

    if (changes.length > 0) {
      modifiedMods.push({
        id,
        file: c.relPath,
        changes,
        dependsAdded: depDiff.added,
        dependsRemoved: depDiff.removed,
      });
    }
  }

  // Data Structures
  const baseDsMap = base.dataStructures ?? {};
  const currDsMap = current.dataStructures ?? {};
  const baseDsIds = new Set(Object.keys(baseDsMap));
  const currDsIds = new Set(Object.keys(currDsMap));

  const rawRemovedDs = [...baseDsIds].filter((id) => !currDsIds.has(id)).sort();
  const rawAddedDs = [...currDsIds].filter((id) => !baseDsIds.has(id)).sort();

  const renamedDs                                               = [];
  const matchedRemovedDs = new Set        ();
  const matchedAddedDs = new Set        ();

  for (const remId of rawRemovedDs) {
    const rem = baseDsMap[remId];
    if (!rem) continue;
    const matchAddId = rawAddedDs.find((addId) => {
      if (matchedAddedDs.has(addId)) return false;
      const add = currDsMap[addId];
      if (!add) return false;
      return add.target === rem.target || add.contentHash === rem.contentHash;
    });
    if (matchAddId) {
      const add = currDsMap[matchAddId] ;
      matchedRemovedDs.add(remId);
      matchedAddedDs.add(matchAddId);
      renamedDs.push({
        fromId: remId,
        toId: matchAddId,
        fromFile: rem.relPath,
        toFile: add.relPath,
      });
    }
  }

  const removedDs = rawRemovedDs
    .filter((id) => !matchedRemovedDs.has(id))
    .map((id) => ({
      id,
      name: baseDsMap[id]?.name ?? id,
      file: baseDsMap[id]?.relPath ?? '',
      visibility: baseDsMap[id]?.visibility ?? 'unregistered',
    }));
  const addedDs = rawAddedDs
    .filter((id) => !matchedAddedDs.has(id))
    .map((id) => ({
      id,
      name: currDsMap[id]?.name ?? id,
      file: currDsMap[id]?.relPath ?? '',
      visibility: currDsMap[id]?.visibility ?? 'unregistered',
    }));

  const modifiedDs                            = [];
  for (const id of [...currDsIds].filter((d) => baseDsIds.has(d)).sort()) {
    const b = baseDsMap[id] ;
    const c = currDsMap[id] ;
    const changes           = [];
    let breaking = false;

    if (b.visibility !== c.visibility) {
      changes.push(`visibility (${b.visibility} -> ${c.visibility})`);
      if (b.visibility === 'export' && c.visibility !== 'export') breaking = true;
    }
    if (b.language !== c.language) changes.push(`language (${b.language} -> ${c.language})`);
    if (b.target !== c.target) changes.push(`target (${b.target} -> ${c.target})`);
    if (b.description !== c.description) changes.push('description');
    if ((b.referenceImplementation?.raw ?? '') !== (c.referenceImplementation?.raw ?? '')) {
      changes.push('reference-implementation');
    }
    if ((b.notes ?? '') !== (c.notes ?? '')) changes.push('notes');
    if (Boolean(b.external) !== Boolean(c.external)) {
      changes.push(`external (${Boolean(b.external)} -> ${Boolean(c.external)})`);
    }

    const { added: fieldsAdded, removed: fieldsRemoved, modified: fieldsModified } = diffFieldLists(
      b.fields,
      c.fields,
    );

    if (fieldsAdded.length > 0 || fieldsRemoved.length > 0 || fieldsModified.length > 0) {
      changes.push('fields');
      if (b.visibility === 'export' && (fieldsRemoved.length > 0 || fieldsModified.length > 0)) {
        breaking = true;
      }
    }

    if (changes.length > 0) {
      modifiedDs.push({
        id,
        name: c.name,
        file: c.relPath,
        visibility: c.visibility,
        breaking,
        changes,
        fieldsAdded,
        fieldsRemoved,
        fieldsModified,
      });
    }
  }

  // Algorithms
  const baseAlgIds = new Set(Object.keys(base.algorithms));
  const currAlgIds = new Set(Object.keys(current.algorithms));

  const rawRemovedAlgs = [...baseAlgIds].filter((id) => !currAlgIds.has(id)).sort();
  const rawAddedAlgs = [...currAlgIds].filter((id) => !baseAlgIds.has(id)).sort();

  const renamedAlgs                                           = [];
  const matchedRemovedAlgs = new Set        ();
  const matchedAddedAlgs = new Set        ();

  for (const remId of rawRemovedAlgs) {
    const rem = base.algorithms[remId];
    if (!rem) continue;
    const matchAddId = rawAddedAlgs.find((addId) => {
      if (matchedAddedAlgs.has(addId)) return false;
      const add = current.algorithms[addId];
      if (!add) return false;
      return add.target === rem.target || add.contentHash === rem.contentHash;
    });
    if (matchAddId) {
      const add = current.algorithms[matchAddId] ;
      matchedRemovedAlgs.add(remId);
      matchedAddedAlgs.add(matchAddId);
      renamedAlgs.push({
        fromId: remId,
        toId: matchAddId,
        fromFile: rem.relPath,
        toFile: add.relPath,
      });
    }
  }

  const removedAlgs = rawRemovedAlgs
    .filter((id) => !matchedRemovedAlgs.has(id))
    .map((id) => ({
      id,
      file: base.algorithms[id]?.relPath ?? '',
      visibility: base.algorithms[id]?.visibility ?? 'unregistered',
    }));
  const addedAlgs = rawAddedAlgs
    .filter((id) => !matchedAddedAlgs.has(id))
    .map((id) => ({
      id,
      file: current.algorithms[id]?.relPath ?? '',
      visibility: current.algorithms[id]?.visibility ?? 'unregistered',
    }));

  const modifiedAlgs                        = [];
  for (const id of [...currAlgIds].filter((a) => baseAlgIds.has(a)).sort()) {
    const b = base.algorithms[id] ;
    const c = current.algorithms[id] ;
    const changes           = [];
    let breaking = false;

    if (b.signatureHash !== c.signatureHash) {
      changes.push('signature');
      if (b.visibility === 'export') breaking = true;
    }
    if (b.visibility !== c.visibility) {
      changes.push(`visibility (${b.visibility} -> ${c.visibility})`);
      if (b.visibility === 'export' && c.visibility !== 'export') breaking = true;
    }
    if (b.language !== c.language) changes.push(`language (${b.language} -> ${c.language})`);
    if (b.target !== c.target) changes.push(`target (${b.target} -> ${c.target})`);
    if (b.description !== c.description) changes.push('description');
    if (b.stepsRaw !== c.stepsRaw) changes.push('steps');
    if ((b.referenceImplementation?.raw ?? '') !== (c.referenceImplementation?.raw ?? '')) {
      changes.push('reference-implementation');
    }
    if ((b.notes ?? '') !== (c.notes ?? '')) changes.push('notes');
    if (Boolean(b.external) !== Boolean(c.external)) {
      changes.push(`external (${Boolean(b.external)} -> ${Boolean(c.external)})`);
    }

    const calleeDiff = setDiff(b.calleeIds, c.calleeIds);
    const baseCases = Object.values(base.testCases)
      .filter((tc) => tc.ownerId === id)
      .map((tc) => tc.id);
    const currCases = Object.values(current.testCases)
      .filter((tc) => tc.ownerId === id)
      .map((tc) => tc.id);
    const tcDiff = setDiff(baseCases, currCases);
    if (tcDiff.added.length > 0 || tcDiff.removed.length > 0) changes.push('testCases');

    if (changes.length > 0) {
      modifiedAlgs.push({
        id,
        file: c.relPath,
        visibility: c.visibility,
        breaking,
        changes,
        calleesAdded: calleeDiff.added,
        calleesRemoved: calleeDiff.removed,
        testCasesAdded: tcDiff.added,
        testCasesRemoved: tcDiff.removed,
      });
    }
  }

  // Invariants
  const baseInvMap = new Map(
    Object.values(base.invariants).map((inv) => [inv.id, inv.statement]),
  );
  const currInvMap = new Map(
    Object.values(current.invariants).map((inv) => [inv.id, inv.statement]),
  );
  const invDiff = diffInvariantMaps(baseInvMap, currInvMap);

  const addedInvs = invDiff.added.map((id) => ({
    id,
    ownerId: current.invariants[id] .ownerId,
    statement: current.invariants[id] .statement,
  }));
  const removedInvs = invDiff.removed.map((id) => ({
    id,
    ownerId: base.invariants[id] .ownerId,
    statement: base.invariants[id] .statement,
  }));
  const modifiedInvs = invDiff.modified.map((item) => ({
    id: item.id,
    ownerId: current.invariants[item.id] .ownerId,
    before: item.before,
    after: item.after,
  }));

  const hasChanges =
    addedMods.length > 0 ||
    removedMods.length > 0 ||
    renamedMods.length > 0 ||
    modifiedMods.length > 0 ||
    addedDs.length > 0 ||
    removedDs.length > 0 ||
    renamedDs.length > 0 ||
    modifiedDs.length > 0 ||
    addedAlgs.length > 0 ||
    removedAlgs.length > 0 ||
    renamedAlgs.length > 0 ||
    modifiedAlgs.length > 0 ||
    addedInvs.length > 0 ||
    removedInvs.length > 0 ||
    modifiedInvs.length > 0;

  const hasBreakingChanges =
    removedMods.length > 0 ||
    removedDs.some((d) => d.visibility === 'export') ||
    modifiedDs.some((d) => d.breaking) ||
    removedAlgs.some((a) => a.visibility === 'export') ||
    modifiedAlgs.some((a) => a.breaking) ||
    removedInvs.length > 0;

  return {
    baseLabel,
    hasChanges,
    hasBreakingChanges,
    modules: {
      added: addedMods,
      removed: removedMods,
      renamed: renamedMods,
      modified: modifiedMods,
    },
    dataStructures: {
      added: addedDs,
      removed: removedDs,
      renamed: renamedDs,
      modified: modifiedDs,
    },
    algorithms: {
      added: addedAlgs,
      removed: removedAlgs,
      renamed: renamedAlgs,
      modified: modifiedAlgs,
    },
    invariants: {
      added: addedInvs,
      removed: removedInvs,
      modified: modifiedInvs,
    },
  };
}
