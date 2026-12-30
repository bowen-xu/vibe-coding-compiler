import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { basename, dirname, join, relative, resolve } from 'node:path';
import { checkVccGraph } from './checker.mjs';
import { buildVccGraph, slugToPascalCase } from './graph.mjs';
import { migrateLockAfterRename } from './lock.mjs';
import { extractReferencedTypeNames } from './type-refs.mjs';
import {
  discoverSpecFiles,
  loadWorkspaceSpecs,
  resolveSpecLink,
  toPosixPath,
} from './workspace.mjs';
             
               
                   
               
                   
                  
                         
           
                    

// ============================================================================
// 1. Cross-Workspace Symbol Reference Lookup (`vcc refs`)
// ============================================================================

export function findSymbolReferences(
  graph          ,
  symbol        ,
)                         {
  const definitions                     = [];
  const references                    = [];

  const mod = graph.modules[symbol];
  if (mod) {
    definitions.push({
      kind: 'module',
      id: mod.id,
      file: mod.relPath,
      line: 1,
      summary: mod.responsibility.split('\n')[0] ?? '',
    });

    for (const edge of graph.edges) {
      if (edge.to === mod.id && (edge.type === 'CONTAINS' || edge.type === 'DEPENDS')) {
        const fromMod = graph.modules[edge.from];
        references.push({
          kind: edge.type,
          fromId: edge.from,
          file: edge.file ?? fromMod?.relPath ?? '',
          line: edge.line,
          detail:
            edge.type === 'CONTAINS'
              ? `Contained as submodule of "${edge.from}"`
              : `Listed in "depends" of "${edge.from}"`,
        });
      }
    }
    for (const dsId of mod.dataStructureIds) {
      const ds = graph.dataStructures[dsId];
      if (ds) {
        references.push({
          kind: 'GROUNDS',
          fromId: ds.id,
          file: ds.relPath,
          line: 1,
          detail: `Data structure owned by module "${mod.id}"`,
        });
      }
    }
    for (const algId of mod.algorithmIds) {
      const alg = graph.algorithms[algId];
      if (alg) {
        references.push({
          kind: 'GROUNDS',
          fromId: alg.id,
          file: alg.relPath,
          line: 1,
          detail: `Owned by module "${mod.id}"`,
        });
      }
    }
  }

  const alg = graph.algorithms[symbol];
  if (alg) {
    definitions.push({
      kind: 'algorithm',
      id: alg.id,
      ownerId: alg.moduleId,
      visibility: alg.visibility,
      file: alg.relPath,
      line: 1,
      summary: alg.signature.raw.split('\n')[0] ?? alg.target,
    });

    for (const edge of graph.edges) {
      if (edge.to === alg.id && (edge.type === 'GROUNDS' || edge.type === 'CALLS')) {
        references.push({
          kind: edge.type,
          fromId: edge.from,
          file: edge.file ?? '',
          line: edge.line,
          detail:
            edge.type === 'GROUNDS'
              ? `Grounded in "${edge.from}" (${edge.visibility ?? 'unknown'})`
              : `Called from "${edge.from}"`,
        });
      }
    }
  }

  const inv = graph.invariants[symbol];
  if (inv) {
    definitions.push({
      kind: 'invariant',
      id: inv.id,
      ownerId: inv.ownerId,
      file: inv.file,
      line: inv.line,
      summary: inv.statement,
    });

    for (const m of Object.values(graph.modules)) {
      if (m.id !== inv.ownerId && m.inheritedInvariantIds.includes(inv.id)) {
        references.push({
          kind: 'INHERITS',
          fromId: m.id,
          file: m.relPath,
          detail: `Inherited by module "${m.id}"`,
        });
      }
    }
    for (const a of Object.values(graph.algorithms)) {
      if (a.id !== inv.ownerId && a.inheritedInvariantIds.includes(inv.id)) {
        references.push({
          kind: 'INHERITS',
          fromId: a.id,
          file: a.relPath,
          detail: `Inherited by algorithm "${a.id}"`,
        });
      }
    }
  }

  // Data structures (match by full ID, grounding name, or PascalCase slug)
  const matchedDsNodes = Object.values(graph.dataStructures).filter(
    (ds) =>
      ds.id === symbol ||
      ds.name === symbol ||
      slugToPascalCase(ds.id.split('/').pop() ?? ds.id) === symbol,
  );
  const matchedDsIds = new Set(matchedDsNodes.map((d) => d.id));
  const matchedTypeNames = new Set        ([symbol]);

  for (const ds of matchedDsNodes) {
    matchedTypeNames.add(ds.name);
    matchedTypeNames.add(slugToPascalCase(ds.id.split('/').pop() ?? ds.id));
    definitions.push({
      kind: 'data-structure',
      id: ds.id,
      ownerId: ds.moduleId,
      visibility: ds.visibility,
      file: ds.relPath,
      line: 1,
      summary: `${ds.name} (${ds.fields.length} fields) — ${ds.description.split('\n')[0] ?? ''}`,
    });

    for (const edge of graph.edges) {
      if (edge.to === ds.id && (edge.type === 'GROUNDS' || edge.type === 'USES')) {
        references.push({
          kind: edge.type,
          fromId: edge.from,
          file: edge.file ?? '',
          line: edge.line,
          detail:
            edge.type === 'GROUNDS'
              ? `Grounded in "${edge.from}" (${edge.visibility ?? 'unknown'})`
              : `Used by "${edge.from}"`,
        });
      }
    }
  }

  for (const ds of Object.values(graph.dataStructures)) {
    if (matchedDsIds.has(ds.id)) continue;
    for (const f of ds.fields) {
      const refs = new Set([
        ...(f.typeExpr ? extractReferencedTypeNames(`\`${f.typeExpr}\``, 'data') : []),
        ...extractReferencedTypeNames(f.description, 'data'),
      ]);
      if ([...matchedTypeNames].some((n) => refs.has(n))) {
        references.push({
          kind: 'TYPE_REF',
          fromId: ds.id,
          file: ds.relPath,
          line: f.line,
          detail: `Referenced in ## Fields "${f.name}" of "${ds.id}"`,
        });
      }
    }
  }

  for (const a of Object.values(graph.algorithms)) {
    const sigText = [a.signature.input, a.signature.output].filter(Boolean).join('\n');
    if (sigText) {
      const refs = extractReferencedTypeNames(sigText, 'signature');
      if ([...matchedTypeNames].some((n) => refs.includes(n))) {
        references.push({
          kind: 'TYPE_REF',
          fromId: a.id,
          file: a.relPath,
          line: 1,
          detail: `Referenced in ## Signature of "${a.id}"`,
        });
      }
    }
  }

  return { symbol, definitions, references };
}

// ============================================================================
// 2. Atomic Graph-Aware Refactoring (`vcc rename`)
// ============================================================================

function computeRelativeLink(fromAbsFile        , toAbsFile        )         {
  const rel = toPosixPath(relative(dirname(fromAbsFile), toAbsFile));
  return rel.startsWith('.') ? rel : `./${rel}`;
}

function rewriteMarkdownLinks(
  content        ,
  oldFromAbs        ,
  newFromAbs        ,
  pathMap                     ,
  labelRenames                                                   ,
)         {
  return content.replace(/\[([^\[\]\n]+)\]\(([^)\n]+\.gnd)\)/g, (full, rawLabel        , rawLink        ) => {
    const resolvedOldTarget = resolveSpecLink(oldFromAbs, rawLink);
    const resolvedNewTarget = pathMap.get(resolvedOldTarget) ?? resolvedOldTarget;
    if (resolvedNewTarget === resolvedOldTarget && oldFromAbs === newFromAbs) {
      return full;
    }
    const nextLink = computeRelativeLink(newFromAbs, resolvedNewTarget);
    const rename = labelRenames.get(resolvedOldTarget);
    const trimmedLabel = rawLabel.trim();
    const nextLabel =
      rename && trimmedLabel === rename.oldSlug ? rename.newSlug : rawLabel;
    return `[${nextLabel}](${nextLink})`;
  });
}

function rewriteNamedTypeRefs(
  content        ,
  typeRenames                     ,
)         {
  if (typeRenames.size === 0) return content;
  const lines = content.split('\n');
  let activeSection = '';
  let inFence = false;

  const updated = lines.map((line) => {
    if (/^\s*```/.test(line)) {
      inFence = !inFence;
      return line;
    }
    if (inFence) return line;
    const secMatch = line.match(/^##\s+(.+)$/);
    if (secMatch) {
      activeSection = (secMatch[1] ?? '').trim().toLowerCase();
      return line;
    }
    if (activeSection !== 'signature' && activeSection !== 'fields') {
      return line;
    }
    return line.replace(/`([^`\n]+)`/g, (_full, inner        ) => {
      let next = inner;
      for (const [oldName, newName] of typeRenames) {
        next = next.replace(new RegExp(`\\b${oldName}\\b`, 'g'), newName);
      }
      return `\`${next}\``;
    });
  });

  return updated.join('\n');
}

function rewriteFrontmatterIds(
  content        ,
  idMap                     ,
)         {
  const match = content.match(/^---\r?\n([\s\S]*?)\r?\n---/);
  if (!match) return content;
  const fmBody = match[1] ?? '';
  const updatedLines = fmBody.split(/\r?\n/).map((line) => {
    const kv = line.match(/^(\s*(?:id|module)\s*:\s*)(.+?)(\s*(?:#.*)?)$/);
    if (kv) {
      const val = (kv[2] ?? '').trim().replace(/^['"]|['"]$/g, '');
      const mapped = idMap.get(val);
      if (mapped) return `${kv[1]}${mapped}${kv[3] ?? ''}`;
    }
    const listItem = line.match(/^(\s*-\s+)(.+?)(\s*(?:#.*)?)$/);
    if (listItem) {
      const val = (listItem[2] ?? '').trim().replace(/^['"]|['"]$/g, '');
      const mapped = idMap.get(val);
      if (mapped) return `${listItem[1]}${mapped}${listItem[3] ?? ''}`;
    }
    return line;
  });

  const nextFm = `---\n${updatedLines.join('\n')}\n---`;
  return content.replace(/^---\r?\n[\s\S]*?\r?\n---/, nextFm);
}

export function renameWorkspaceNode(
  rootDir        ,
  oldId        ,
  newId        ,
  options                       = {},
)               {
  const absRoot = resolve(rootDir);
  const dryRun = options.dryRun === true;
  const loaded = loadWorkspaceSpecs(absRoot);
  const graph = buildVccGraph(absRoot, loaded.specs, loaded.diagnostics);
  checkVccGraph(graph);

  const existingAlg = graph.algorithms[oldId];
  const existingDs = graph.dataStructures[oldId];
  const existingMod = graph.modules[oldId];
  const nodeKind = existingAlg ? 'algorithm' : existingDs ? 'data-structure' : 'module';

  if (!existingAlg && !existingDs && !existingMod) {
    return {
      ok: false,
      dryRun,
      nodeKind: 'algorithm',
      oldId,
      newId,
      actions: [],
      diagnostics: [
        {
          code: 'ERR_NODE_NOT_FOUND',
          severity: 'error',
          message: `Node "${oldId}" was not found in workspace.`,
        },
      ],
    };
  }

  if (!newId.trim() || graph.modules[newId] || graph.dataStructures[newId] || graph.algorithms[newId]) {
    return {
      ok: false,
      dryRun,
      nodeKind,
      oldId,
      newId,
      actions: [],
      diagnostics: [
        {
          code: 'ERR_INVALID_RENAME_TARGET',
          severity: 'error',
          message: `Target ID "${newId}" is empty or already exists in workspace.`,
        },
      ],
    };
  }

  const allSpecFiles = discoverSpecFiles(absRoot);
  const idMap = new Map                ();
  const pathMap = new Map                ();
  const labelRenames = new Map                                              ();
  const typeRenames = new Map                ();
  const actions                     = [];

  if (existingAlg) {
    const oldSlug = oldId.split('/').pop() ?? oldId;
    const newSlug = newId.split('/').pop() ?? newId;
    idMap.set(oldId, newId);

    const algPrefix = basename(existingAlg.filePath).startsWith('+@') ? '+@' : '@';
    const newFilePath = join(dirname(existingAlg.filePath), `${algPrefix}${newSlug}.gnd`);
    if (newFilePath !== existingAlg.filePath) {
      if (existsSync(newFilePath)) {
        return {
          ok: false,
          dryRun,
          nodeKind: 'algorithm',
          oldId,
          newId,
          actions: [],
          diagnostics: [
            {
              code: 'ERR_TARGET_FILE_EXISTS',
              severity: 'error',
              message: `Cannot rename to "${toPosixPath(relative(absRoot, newFilePath))}": file already exists.`,
            },
          ],
        };
      }
      pathMap.set(existingAlg.filePath, newFilePath);
      labelRenames.set(existingAlg.filePath, { oldSlug, newSlug });
      actions.push({
        kind: 'rename_file',
        from: toPosixPath(relative(absRoot, existingAlg.filePath)),
        to: toPosixPath(relative(absRoot, newFilePath)),
        description: `Rename algorithm spec file to ${algPrefix}${newSlug}.gnd`,
      });
    }
  } else if (existingDs) {
    const oldSlug = oldId.split('/').pop() ?? oldId;
    const newSlug = newId.split('/').pop() ?? newId;
    idMap.set(oldId, newId);

    const dsPrefix = basename(existingDs.filePath).startsWith('+#') ? '+#' : '#';
    const newFilePath = join(dirname(existingDs.filePath), `${dsPrefix}${newSlug}.gnd`);
    if (newFilePath !== existingDs.filePath) {
      if (existsSync(newFilePath)) {
        return {
          ok: false,
          dryRun,
          nodeKind: 'data-structure',
          oldId,
          newId,
          actions: [],
          diagnostics: [
            {
              code: 'ERR_TARGET_FILE_EXISTS',
              severity: 'error',
              message: `Cannot rename to "${toPosixPath(relative(absRoot, newFilePath))}": file already exists.`,
            },
          ],
        };
      }
      const newTypeName = slugToPascalCase(newSlug);
      if (existingDs.name !== newTypeName) {
        typeRenames.set(existingDs.name, newTypeName);
      }
      pathMap.set(existingDs.filePath, newFilePath);
      labelRenames.set(existingDs.filePath, {
        oldSlug: existingDs.name,
        newSlug: newTypeName,
      });
      actions.push({
        kind: 'rename_file',
        from: toPosixPath(relative(absRoot, existingDs.filePath)),
        to: toPosixPath(relative(absRoot, newFilePath)),
        description: `Rename data-structure spec file to ${dsPrefix}${newSlug}.gnd`,
      });
    }
  } else if (existingMod) {
    const oldSlug = oldId.split('/').pop() ?? oldId;
    const newSlug = newId.split('/').pop() ?? newId;
    idMap.set(oldId, newId);

    for (const m of Object.values(graph.modules)) {
      if (m.id.startsWith(`${oldId}/`)) {
        idMap.set(m.id, `${newId}${m.id.slice(oldId.length)}`);
      }
    }
    for (const d of Object.values(graph.dataStructures)) {
      if (d.id.startsWith(`${oldId}/`)) {
        idMap.set(d.id, `${newId}${d.id.slice(oldId.length)}`);
      }
    }
    for (const a of Object.values(graph.algorithms)) {
      if (a.id.startsWith(`${oldId}/`)) {
        idMap.set(a.id, `${newId}${a.id.slice(oldId.length)}`);
      }
    }

    const oldDir = dirname(existingMod.filePath);
    const oldDirBase = basename(oldDir);
    const modPrefix = oldDirBase.startsWith('+') && !newSlug.startsWith('+') ? '+' : '';
    const nextDirName = `${modPrefix}${newSlug}`;
    const shouldMoveDir = !existingMod.isArchRoot && oldDirBase !== nextDirName;
    const newDir = shouldMoveDir ? join(dirname(oldDir), nextDirName) : oldDir;

    if (shouldMoveDir && newDir !== oldDir) {
      if (existsSync(newDir)) {
        return {
          ok: false,
          dryRun,
          nodeKind: 'module',
          oldId,
          newId,
          actions: [],
          diagnostics: [
            {
              code: 'ERR_TARGET_DIR_EXISTS',
              severity: 'error',
              message: `Cannot rename module directory to "${toPosixPath(relative(absRoot, newDir))}": path already exists.`,
            },
          ],
        };
      }

      for (const file of allSpecFiles) {
        if (file === existingMod.filePath || file.startsWith(`${oldDir}/`) || file.startsWith(`${oldDir}\\`)) {
          const relInside = relative(oldDir, file);
          pathMap.set(file, join(newDir, relInside));
        }
      }
      labelRenames.set(existingMod.filePath, { oldSlug, newSlug });
      actions.push({
        kind: 'rename_dir',
        from: toPosixPath(relative(absRoot, oldDir)),
        to: toPosixPath(relative(absRoot, newDir)),
        description: `Rename module directory to ${nextDirName}/`,
      });
    }
  }

  // Compute all updated file contents first before touching disk
  const pendingWrites                                                                = [];
  for (const oldAbs of allSpecFiles) {
    const newAbs = pathMap.get(oldAbs) ?? oldAbs;
    const original = readFileSync(oldAbs, 'utf8');
    let updated = rewriteFrontmatterIds(original, idMap);
    updated = rewriteMarkdownLinks(updated, oldAbs, newAbs, pathMap, labelRenames);
    updated = rewriteNamedTypeRefs(updated, typeRenames);
    if (updated !== original) {
      pendingWrites.push({
        targetAbs: newAbs,
        oldRel: toPosixPath(relative(absRoot, oldAbs)),
        content: updated,
      });
      actions.push({
        kind: 'edit_file',
        from: toPosixPath(relative(absRoot, newAbs)),
        description: 'Update IDs, depends, and/or relative .gnd links',
      });
    }
  }

  if (!dryRun) {
    for (const act of actions) {
      if (act.kind === 'rename_dir' && act.to) {
        const fromAbs = resolve(absRoot, act.from);
        const toAbs = resolve(absRoot, act.to);
        mkdirSync(dirname(toAbs), { recursive: true });
        renameSync(fromAbs, toAbs);
      } else if (act.kind === 'rename_file' && act.to) {
        const fromAbs = resolve(absRoot, act.from);
        const toAbs = resolve(absRoot, act.to);
        mkdirSync(dirname(toAbs), { recursive: true });
        renameSync(fromAbs, toAbs);
      }
    }
    for (const w of pendingWrites) {
      writeFileSync(w.targetAbs, w.content, 'utf8');
    }
  }

  if (dryRun) {
    return {
      ok: true,
      dryRun: true,
      nodeKind,
      oldId,
      newId,
      actions,
      diagnostics: [],
    };
  }

  const reLoaded = loadWorkspaceSpecs(absRoot);
  const reGraph = buildVccGraph(absRoot, reLoaded.specs, reLoaded.diagnostics);
  const reDiags = checkVccGraph(reGraph);

  const relPathMap = new Map                ();
  for (const [oldAbs, newAbs] of pathMap.entries()) {
    relPathMap.set(toPosixPath(relative(absRoot, oldAbs)), toPosixPath(relative(absRoot, newAbs)));
  }
  migrateLockAfterRename(absRoot, reGraph, idMap, relPathMap);

  return {
    ok: reDiags.every((d) => d.severity !== 'error'),
    dryRun: false,
    nodeKind,
    oldId,
    newId,
    actions,
    diagnostics: reDiags,
  };
}

// ============================================================================
// 3. Canonical `.gnd` Formatter (`vcc fmt`)
// ============================================================================

const FRONTMATTER_KEY_ORDER = [
  'kind',
  'id',
  'module',
  'target',
  'language',
  'external',
  'depends',
  'recursive',
  'limits',
];

function formatFrontmatterBlock(fmLines          )           {
                     
                
                    
   
  const groups            = [];
  const leadingComments           = [];

  for (const rawLine of fmLines) {
    const line = rawLine.replace(/[ \t]+$/, '');
    if (!line.trim()) continue;
    if (/^\s*#/.test(line) && groups.length === 0) {
      leadingComments.push(line);
      continue;
    }
    const topKv = line.match(/^([A-Za-z0-9_-]+)\s*:(.*)$/);
    if (topKv) {
      const key = topKv[1] ;
      const rest = (topKv[2] ?? '').trim();
      groups.push({
        key,
        lines: [rest ? `${key}: ${rest}` : `${key}:`],
      });
    } else if (groups.length > 0) {
      const trimmed = line.trim();
      groups[groups.length - 1] .lines.push(`  ${trimmed}`);
    } else {
      // Unrecognized frontmatter line; preserve original trimmed lines untouched
      return fmLines.map((l) => l.replace(/[ \t]+$/, ''));
    }
  }

  for (const g of groups) {
    if (g.key === 'depends' && g.lines.length > 1) {
      const items = g.lines.slice(1).sort((a, b) => a.localeCompare(b));
      g.lines = [g.lines[0] , ...items];
    }
  }

  groups.sort((a, b) => {
    const ai = FRONTMATTER_KEY_ORDER.indexOf(a.key);
    const bi = FRONTMATTER_KEY_ORDER.indexOf(b.key);
    if (ai !== -1 && bi !== -1) return ai - bi;
    if (ai !== -1) return -1;
    if (bi !== -1) return 1;
    return a.key.localeCompare(b.key);
  });

  return [...leadingComments, ...groups.flatMap((g) => g.lines)];
}

export function formatGndContent(raw        )         {
  const normalized = raw.replace(/\r\n/g, '\n');
  const lines = normalized.split('\n');

  let bodyStart = 0;
  let formattedFm                  = null;
  if (lines[0]?.trim() === '---') {
    const closeIdx = lines.findIndex((l, idx) => idx > 0 && l.trim() === '---');
    if (closeIdx > 0) {
      formattedFm = ['---', ...formatFrontmatterBlock(lines.slice(1, closeIdx)), '---'];
      bodyStart = closeIdx + 1;
    }
  }

  const outBody           = [];
  let inFence = false;
  let prevBlank = false;

  for (let i = bodyStart; i < lines.length; i += 1) {
    const rawLine = lines[i] ?? '';
    if (/^\s*```/.test(rawLine)) {
      inFence = !inFence;
      outBody.push(rawLine.replace(/[ \t]+$/, ''));
      prevBlank = false;
      continue;
    }
    if (inFence) {
      outBody.push(rawLine);
      continue;
    }

    const trimmedRight = rawLine.replace(/[ \t]+$/, '');
    if (trimmedRight === '') {
      if (outBody.length > 0 && !prevBlank) {
        outBody.push('');
        prevBlank = true;
      }
      continue;
    }

    if (/^#{2,3}\s+/.test(trimmedRight) && outBody.length > 0 && !prevBlank) {
      outBody.push('');
    }
    outBody.push(trimmedRight);
    prevBlank = false;
  }

  while (outBody.length > 0 && outBody[outBody.length - 1] === '') {
    outBody.pop();
  }

  if (formattedFm) {
    return outBody.length > 0
      ? `${formattedFm.join('\n')}\n\n${outBody.join('\n')}\n`
      : `${formattedFm.join('\n')}\n`;
  }
  return outBody.length > 0 ? `${outBody.join('\n')}\n` : '';
}

export function formatWorkspaceSpecs(
  rootDir        ,
  options                          = {},
)               {
  const absRoot = resolve(rootDir);
  const checkOnly = options.checkOnly === true;
  const files = discoverSpecFiles(absRoot);
  const changedFiles           = [];

  for (const filePath of files) {
    const original = readFileSync(filePath, 'utf8');
    const formatted = formatGndContent(original);
    if (formatted !== original) {
      changedFiles.push(toPosixPath(relative(absRoot, filePath)));
      if (!checkOnly) {
        writeFileSync(filePath, formatted, 'utf8');
      }
    }
  }

  return {
    ok: checkOnly ? changedFiles.length === 0 : true,
    checkOnly,
    checkedFiles: files.length,
    changedFiles,
  };
}
