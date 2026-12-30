import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync, realpathSync, statSync } from 'node:fs';
import { relative, resolve } from 'node:path';
import { checkVccGraph } from './checker.mjs';
import { buildVccGraph } from './graph.mjs';
import { IGNORED_DIRS, loadSpecsFromEntries, toPosixPath } from './workspace.mjs';
             
                      
                          
                  
                   
           
                    

function isIgnoredRelPath(relPath        )          {
  return relPath.split('/').some((seg) => IGNORED_DIRS.has(seg));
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

    const baseFields = new Map(b.fields.map((f) => [f.name, f]));
    const currFields = new Map(c.fields.map((f) => [f.name, f]));
    const fieldsAdded = [...currFields.keys()].filter((k) => !baseFields.has(k)).sort();
    const fieldsRemoved = [...baseFields.keys()].filter((k) => !currFields.has(k)).sort();
    const fieldsModified = [...currFields.keys()]
      .filter((k) => {
        const bf = baseFields.get(k);
        const cf = currFields.get(k);
        return Boolean(bf && cf && (bf.typeExpr !== cf.typeExpr || bf.description !== cf.description));
      })
      .sort();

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
  const baseInvIds = new Set(Object.keys(base.invariants));
  const currInvIds = new Set(Object.keys(current.invariants));

  const addedInvs = [...currInvIds]
    .filter((id) => !baseInvIds.has(id))
    .sort()
    .map((id) => ({
      id,
      ownerId: current.invariants[id] .ownerId,
      statement: current.invariants[id] .statement,
    }));
  const removedInvs = [...baseInvIds]
    .filter((id) => !currInvIds.has(id))
    .sort()
    .map((id) => ({
      id,
      ownerId: base.invariants[id] .ownerId,
      statement: base.invariants[id] .statement,
    }));
  const modifiedInvs = [...currInvIds]
    .filter((id) => baseInvIds.has(id))
    .sort()
    .filter((id) => base.invariants[id] .statement !== current.invariants[id] .statement)
    .map((id) => ({
      id,
      ownerId: current.invariants[id] .ownerId,
      before: base.invariants[id] .statement,
      after: current.invariants[id] .statement,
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
