import { posix } from 'node:path';
import { hasKnownCodeExtension } from './graph.mjs';
                                                                   

                       
                  
                
                     
 

const LANGUAGE_LEAKAGE_RULES                = [
  { pattern: /\bPromise\s*</, label: 'Promise<T>', suggestion: 'Use abstract "Async<T>" or note async in Effects.' },
  { pattern: /\bNumber\.(?:isFinite|isInteger|isNaN)\b/, label: 'Number.is*()', suggestion: 'Use language-agnostic phrasing like "is finite" or "is integer".' },
  { pattern: /\bmath\.(?:isfinite|ceil|floor|isnan)\b/, label: 'math.*()', suggestion: 'Use language-agnostic math wording like "is finite", "ceil(...)", or "floor(...)".' },
  { pattern: /\bstatistics\.\w+\b/, label: 'statistics.*()', suggestion: 'Describe the statistical operation directly (e.g., "median of clean").' },
  { pattern: /\bArray\.(?:from|isArray)\b/, label: 'Array.*()', suggestion: 'Use abstract list operations in pseudo-code.' },
  { pattern: /\bRecord\s*</, label: 'Record<K, V>', suggestion: 'Use abstract "Map<K, V>" in GND specs.' },
  { pattern: /\b(?:boolean|string|number)\[\]/, label: 'primitive[]', suggestion: 'Use abstract "List<Bool>", "List<String>", or "List<Number>".' },
  { pattern: /\blist\s*\[/, label: 'list[T]', suggestion: 'Use abstract "List<T>".' },
  { pattern: /\bdict\s*\[|\bdict\b(?=\s+with|\s*$)/, label: 'dict', suggestion: 'Use abstract "Map<K, V>" or "Record { ... }".' },
  { pattern: /\b(?:str|float)\b(?=\s*[,)\]|]|$)/, label: 'Python scalar type (str/float)', suggestion: 'Use abstract "String" / "Float" / "Number".' },
  { pattern: /===|!==/, label: '=== / !==', suggestion: 'Use language-agnostic "=" / "!=" or "equals" in pseudo-code.' },
  { pattern: /\bawait\b/, label: 'await', suggestion: 'Use language-agnostic async wording (e.g., "wait for", "invoke async", or "resolve").' },
  { pattern: /\btry\s*\/\s*catch\b|\btry\s*\{|\bcatch\s*\(/, label: 'try/catch', suggestion: 'Express error handling via Result<T, E> or "if operation fails -> ..." instead of try/catch.' },
  { pattern: /\bthrow(?:s|ing)?\b/, label: 'throw', suggestion: 'Express errors via fail(CODE) or Result<T, E> instead of language-specific exceptions.' },
  { pattern: /\b(?:AbortSignal|AbortController)\b/, label: 'AbortSignal / AbortController', suggestion: 'Use language-agnostic "CancelSignal" / "CancelController".' },
  { pattern: /\b(?:Date\.now|performance\.now)\s*\(/, label: 'Date.now() / performance.now()', suggestion: 'Use abstract "current timestamp" or "now()".' },
  { pattern: /\bnew\s+(?:Map|Set|Error|RangeError|TypeError|Date|RegExp|Uint8Array)\b/, label: 'new BuiltIn()', suggestion: 'Use abstract constructors like "empty Map<K, V>" or "fail(CODE)".' },
  { pattern: /\b(?:RangeError|TypeError|ReferenceError|SyntaxError|Uint8Array|Buffer|typeof|instanceof)\b/, label: 'JS/TS runtime idiom', suggestion: 'Replace JS/TS runtime primitives/operators with language-agnostic phrasing.' },
  { pattern: /\b(?:isinstance|getattr|setattr|KeyError|ValueError|RuntimeError)\b/, label: 'Python runtime idiom', suggestion: 'Replace Python runtime primitives with abstract GND phrasing.' },
  { pattern: /\b(?:std::|Vec<|async fn|nullptr|console\.log|tokio::|anyhow::|Option::Some|Result::Ok|fmt\.Errorf|context\.Context)\b/, label: 'target-specific syntax', suggestion: 'Replace with language-agnostic pseudo-code.' },
];

export const BUILTIN_ABSTRACT_TYPES = new Set([
  'Bool',
  'Boolean',
  'Int',
  'Integer',
  'Float',
  'Number',
  'String',
  'Bytes',
  'Void',
  'Unit',
  'Any',
  'Unknown',
  'Never',
  'Null',
  'Json',
  'List',
  'Map',
  'Set',
  'Optional',
  'Tuple',
  'Record',
  'Union',
  'Result',
  'Stream',
  'Async',
  'CancelSignal',
  'CancelController',
  'Timestamp',
  'Duration',
  'Uuid',
  'Url',
  'Path',
  'Error',
  'Function',
  'Callback',
  'Handler',
  'Predicate',
  'Event',
  'Ok',
  'Err',
  'Promise',
  'NaN',
  'Infinity',
  'True',
  'False',
  'None',
]);

function extractPascalIdentifiers(segment        )           {
  const withoutStrings = segment
    .replace(/'[^']*'/g, ' ')
    .replace(/"[^"]*"/g, ' ');
  const matches = withoutStrings.match(/\b[A-Z][a-z][A-Za-z0-9]*\b/g) ?? [];
  return [...new Set(matches)];
}

export function extractReferencedTypeNames(text        , mode                      )           {
  const cleaned = stripFencedCode(text);
  const backtickSpans           = [];
  const spanRe = /`([^`\n]+)`/g;
  let m                        ;
  while ((m = spanRe.exec(cleaned)) !== null) {
    if (m[1]) backtickSpans.push(m[1]);
  }

  if (mode === 'data') {
    const refs = new Set        ();
    for (const span of backtickSpans) {
      for (const id of extractPascalIdentifiers(span)) refs.add(id);
    }
    return [...refs];
  }

  // Signature mode: prefer backticked spans when present; otherwise inspect raw type text
  if (backtickSpans.length > 0) {
    const refs = new Set        ();
    for (const span of backtickSpans) {
      for (const id of extractPascalIdentifiers(span)) refs.add(id);
    }
    return [...refs];
  }

  return extractPascalIdentifiers(cleaned);
}

function suggestExtensionFreeSuitePath(declaredTarget        )         {
  const normalized = declaredTarget.replace(/\\/g, '/').trim();
  const dir = posix.dirname(normalized);
  const base = posix.basename(normalized);
  const stripped = base
    .replace(/\.test\.(?:ts|tsx|mts|cts|js|jsx|mjs|cjs)$/i, '')
    .replace(/_test\.(?:go|rs)$/i, '')
    .replace(/^test_(.+)\.py$/i, '$1')
    .replace(/\.(?:ts|tsx|mts|cts|js|jsx|mjs|cjs|py|go|rs|java|kt|cpp|cs|rb)$/i, '');
  return dir === '.' ? stripped : `${dir}/${stripped}`;
}

function stripFencedCode(text        )         {
  return text.replace(/```[\s\S]*?```/g, '');
}

function checkLanguageLeakage(
  text        ,
  nodeId        ,
  file        ,
  sectionLabel        ,
  diagnostics              ,
)       {
  const cleaned = stripFencedCode(text);
  for (const rule of LANGUAGE_LEAKAGE_RULES) {
    const match = cleaned.match(rule.pattern);
    if (!match) continue;
    diagnostics.push({
      code: 'WARN_LANGUAGE_LEAKAGE',
      severity: 'warning',
      nodeId,
      file,
      message: `Target-language construct "${match[0]}" (${rule.label}) found in ${sectionLabel} of "${nodeId}". GND specs should remain language-agnostic.`,
      hint: rule.suggestion,
    });
  }
}

function findCycles(nodes          , adjacency                       )             {
  const color = new Map                   ();
  const stack           = [];
  const cycles             = [];
  const seenSignatures = new Set        ();

  function dfs(u        )       {
    color.set(u, 1);
    stack.push(u);
    const neighbors = adjacency.get(u) ?? [];
    for (const v of neighbors) {
      const c = color.get(v) ?? 0;
      if (c === 1) {
        const idx = stack.indexOf(v);
        if (idx !== -1) {
          const cycle = [...stack.slice(idx), v];
          const canonical = [...cycle.slice(0, -1)].sort().join('|');
          if (!seenSignatures.has(canonical)) {
            seenSignatures.add(canonical);
            cycles.push(cycle);
          }
        }
      } else if (c === 0) {
        dfs(v);
      }
    }
    stack.pop();
    color.set(u, 2);
  }

  for (const node of nodes) {
    if ((color.get(node) ?? 0) === 0) {
      dfs(node);
    }
  }
  return cycles;
}

export function checkVccGraph(graph          )               {
  const diagnostics               = [...graph.diagnostics];

  // 0. Root architecture (arch.gnd) presence, uniqueness, and single-root hierarchy
  const archRoots = Object.values(graph.modules).filter((m) => m.isArchRoot);
  if (archRoots.length === 0) {
    diagnostics.push({
      code: 'ERR_MISSING_ARCH_ROOT',
      severity: 'error',
      message: 'GND project must contain a root "arch.gnd" module declaring the default "language".',
      hint: 'Create "arch.gnd" with "kind: module", "id", "target", and "language".',
    });
  } else if (archRoots.length > 1) {
    for (const root of archRoots) {
      diagnostics.push({
        code: 'ERR_MULTIPLE_ARCH_ROOTS',
        severity: 'error',
        nodeId: root.id,
        file: root.relPath,
        line: 1,
        message: `Multiple "arch.gnd" files found (${archRoots.map((r) => r.relPath).join(', ')}). A GND project must have exactly one root arch.gnd.`,
        hint: 'Keep one root "arch.gnd" and rename child modules to "module.gnd".',
      });
    }
  } else {
    const archRoot = archRoots[0];
    if (archRoot && archRoot.parentModuleId !== null) {
      diagnostics.push({
        code: 'ERR_ARCH_NOT_ROOT',
        severity: 'error',
        nodeId: archRoot.id,
        file: archRoot.relPath,
        line: 1,
        message: `Root architecture "${archRoot.id}" (arch.gnd) cannot be nested as a submodule of "${archRoot.parentModuleId}".`,
        hint: 'Remove arch.gnd from any parent module Submodules list.',
      });
    }
    for (const mod of Object.values(graph.modules)) {
      if (!mod.isArchRoot && mod.parentModuleId === null) {
        diagnostics.push({
          code: 'ERR_ORPHAN_MODULE',
          severity: 'error',
          nodeId: mod.id,
          file: mod.relPath,
          line: 1,
          message: `Module "${mod.id}" is detached from the root architecture tree ("${archRoot?.id}").`,
          hint: 'Register this module under "## Grounding -> Submodules" of arch.gnd or a descendant module.',
        });
      }
    }
  }

  // 1. Module grounding completeness & limits
  for (const mod of Object.values(graph.modules)) {
    if (mod.childModuleIds.length === 0 && mod.algorithmIds.length === 0) {
      diagnostics.push({
        code: 'ERR_EMPTY_MODULE',
        severity: 'error',
        nodeId: mod.id,
        file: mod.relPath,
        message: `Module "${mod.id}" has neither Submodules nor grounded Algorithms.`,
        hint: 'Decompose into Submodules or ground onto at least one Algorithm in "## Grounding".',
      });
    }

    if (
      typeof mod.limits.maxSubmodules === 'number' &&
      mod.childModuleIds.length > mod.limits.maxSubmodules
    ) {
      diagnostics.push({
        code: 'WARN_MODULE_BLOAT',
        severity: 'warning',
        nodeId: mod.id,
        file: mod.relPath,
        message: `Module "${mod.id}" has ${mod.childModuleIds.length} submodules (limit: ${mod.limits.maxSubmodules}).`,
        hint: 'Consider grouping related submodules into intermediate architectural layers.',
      });
    }

    if (
      typeof mod.limits.maxAlgorithms === 'number' &&
      mod.algorithmIds.length > mod.limits.maxAlgorithms
    ) {
      diagnostics.push({
        code: 'WARN_MODULE_BLOAT',
        severity: 'warning',
        nodeId: mod.id,
        file: mod.relPath,
        message: `Module "${mod.id}" grounds ${mod.algorithmIds.length} algorithms (limit: ${mod.limits.maxAlgorithms}).`,
        hint: 'Split cohesive groups of algorithms into child modules.',
      });
    }
  }

  // 2. Algorithm filename, registration & ownership checks
  for (const alg of Object.values(graph.algorithms)) {
    const fileName = posix.basename(alg.relPath.replace(/\\/g, '/'));
    const owner = graph.modules[alg.moduleId];

    if (!fileName.startsWith('@')) {
      diagnostics.push({
        code: 'ERR_ALGORITHM_FILENAME',
        severity: 'error',
        nodeId: alg.id,
        file: alg.relPath,
        line: 1,
        message: `Algorithm specification file "${fileName}" must start with "@" (expected "@${fileName}").`,
        hint: `Rename "${alg.relPath}" to prefix its filename with "@" and update references in ${owner?.relPath ?? 'its owning module.gnd'} and caller "## Steps".`,
      });
    }

    if (!owner) {
      diagnostics.push({
        code: 'ERR_UNKNOWN_MODULE',
        severity: 'error',
        nodeId: alg.id,
        file: alg.relPath,
        line: 1,
        message: `Algorithm "${alg.id}" references unknown owning module "${alg.moduleId}".`,
        hint: 'Fix the frontmatter "module" field or create the owning module.gnd.',
      });
      continue;
    }

    if (alg.visibility === 'unregistered') {
      const baseSlug = alg.id.split('/').pop() ?? 'alg';
      diagnostics.push({
        code: 'ERR_ORPHAN_ALGORITHM',
        severity: 'error',
        nodeId: alg.id,
        file: alg.relPath,
        line: 1,
        message: `Algorithm "${alg.id}" is not registered under "## Grounding -> Algorithms" of module "${owner.id}".`,
        hint: `Add "- \`export\` [${baseSlug}](./@${baseSlug}.gnd)" or "- \`internal\` ..." in ${owner.relPath}.`,
      });
    }
  }

  // 3. Module CONTAINS cycle check
  const moduleIds = Object.keys(graph.modules).sort();
  const containsAdj = new Map                  ();
  for (const mod of Object.values(graph.modules)) {
    containsAdj.set(mod.id, mod.childModuleIds);
  }
  for (const cycle of findCycles(moduleIds, containsAdj)) {
    diagnostics.push({
      code: 'ERR_CONTAINS_CYCLE',
      severity: 'error',
      nodeId: cycle[0],
      file: graph.modules[cycle[0] ?? '']?.relPath,
      message: `Module hierarchy contains a cycle: ${cycle.join(' -> ')}.`,
      hint: 'Module containment must form a strict tree. Break the cycle in "## Grounding -> Submodules".',
    });
  }

  // 4. Module DEPENDS DAG cycle check
  const dependsAdj = new Map                  ();
  for (const mod of Object.values(graph.modules)) {
    dependsAdj.set(
      mod.id,
      mod.depends.filter((dep) => Boolean(graph.modules[dep])),
    );
  }
  for (const cycle of findCycles(moduleIds, dependsAdj)) {
    diagnostics.push({
      code: 'ERR_MODULE_CYCLE',
      severity: 'error',
      nodeId: cycle[0],
      file: graph.modules[cycle[0] ?? '']?.relPath,
      message: `Circular module dependency detected: ${cycle.join(' -> ')}.`,
      hint: 'Refactor shared contracts into a lower-level module so module dependencies form a DAG.',
    });
  }

  // 5. Algorithm CALLS visibility & dependency boundary checks
  for (const edge of graph.edges.filter((e) => e.type === 'CALLS')) {
    const caller = graph.algorithms[edge.from];
    const callee = graph.algorithms[edge.to];
    if (!caller || !callee) continue;

    if (caller.moduleId === callee.moduleId) {
      continue; // Same module can call export or internal algorithms
    }

    const callerMod = graph.modules[caller.moduleId];
    const calleeMod = graph.modules[callee.moduleId];
    if (!callerMod || !calleeMod) continue;

    const isDirectChild = callerMod.childModuleIds.includes(calleeMod.id);
    const isAllowedDep = callerMod.depends.includes(calleeMod.id);

    if (!isDirectChild && !isAllowedDep) {
      diagnostics.push({
        code: 'ERR_DEPENDENCY_VIOLATION',
        severity: 'error',
        nodeId: caller.id,
        file: edge.file ?? caller.relPath,
        line: edge.line,
        message: `Algorithm "${caller.id}" (module "${callerMod.id}") calls "${callee.id}" (module "${calleeMod.id}"), but "${calleeMod.id}" is neither a direct submodule nor listed in "${callerMod.id}" depends.`,
        hint: `Either remove this call or review and add "${calleeMod.id}" to "depends" in ${callerMod.relPath}.`,
      });
      graph.edges.push({
        id: `VIOLATION:DEP:${caller.id}->${callee.id}`,
        type: 'VIOLATION',
        from: caller.id,
        to: callee.id,
        label: 'ERR_DEPENDENCY_VIOLATION',
        file: edge.file,
        line: edge.line,
      });
      continue;
    }

    if (callee.visibility !== 'export') {
      diagnostics.push({
        code: 'ERR_VISIBILITY_VIOLATION',
        severity: 'error',
        nodeId: caller.id,
        file: edge.file ?? caller.relPath,
        line: edge.line,
        message: `Algorithm "${caller.id}" calls non-exported algorithm "${callee.id}" (visibility: "${callee.visibility}") across module boundary.`,
        hint: `Call an exported algorithm of "${calleeMod.id}" or explicitly export "${callee.id}" in ${calleeMod.relPath}.`,
      });
      graph.edges.push({
        id: `VIOLATION:VIS:${caller.id}->${callee.id}`,
        type: 'VIOLATION',
        from: caller.id,
        to: callee.id,
        label: 'ERR_VISIBILITY_VIOLATION',
        file: edge.file,
        line: edge.line,
      });
    }
  }

  // 6. Algorithm call cycle check (respecting explicit recursive: true for self-recursion)
  const algIds = Object.keys(graph.algorithms).sort();
  const algAdj = new Map                  ();
  for (const alg of Object.values(graph.algorithms)) {
    algAdj.set(alg.id, alg.calleeIds);
  }
  for (const cycle of findCycles(algIds, algAdj)) {
    const isSelfCycle = cycle.length === 2 && cycle[0] === cycle[1];
    const firstAlg = graph.algorithms[cycle[0] ?? ''];
    if (isSelfCycle && firstAlg?.recursive) {
      continue;
    }
    diagnostics.push({
      code: 'ERR_ALGORITHM_CYCLE',
      severity: 'error',
      nodeId: cycle[0],
      file: firstAlg?.relPath,
      message: isSelfCycle
        ? `Algorithm "${cycle[0]}" calls itself without declaring "recursive: true".`
        : `Circular algorithm call chain detected: ${cycle.join(' -> ')}.`,
      hint: isSelfCycle
        ? 'Add "recursive: true" in frontmatter if self-recursion is intentional.'
        : 'Break mutual recursion by extracting a shared lower-level algorithm or restructuring control flow.',
    });
  }

  // 7. TestSuite 1:1 target file uniqueness check
  const suiteTargetOwners = new Map                ();
  for (const suite of Object.values(graph.testSuites)) {
    const existing = suiteTargetOwners.get(suite.target);
    if (existing) {
      diagnostics.push({
        code: 'ERR_DUPLICATE_TEST_TARGET',
        severity: 'error',
        nodeId: suite.ownerId,
        file: suite.file,
        line: suite.line,
        message: `TestSuite "${suite.name}" maps to "${suite.target}", which is already claimed by "${existing}".`,
        hint: 'Each TestSuite must map 1:1 to a distinct test file path.',
      });
    } else {
      suiteTargetOwners.set(suite.target, suite.id);
    }
  }

  // 8. Language-agnostic pseudo-code & suite-extension leakage checks
  for (const mod of Object.values(graph.modules)) {
    const dataText = mod.data.map((d) => `${d.name}: ${d.description}`).join('\n');
    if (dataText) {
      checkLanguageLeakage(dataText, mod.id, mod.relPath, '## Data', diagnostics);
    }
  }
  for (const alg of Object.values(graph.algorithms)) {
    if (alg.signature.raw) {
      checkLanguageLeakage(alg.signature.raw, alg.id, alg.relPath, '## Signature', diagnostics);
    }
    if (alg.stepsRaw) {
      checkLanguageLeakage(alg.stepsRaw, alg.id, alg.relPath, '## Steps', diagnostics);
    }
  }
  for (const suite of Object.values(graph.testSuites)) {
    if (suite.declaredTarget && hasKnownCodeExtension(suite.declaredTarget)) {
      const logical = suggestExtensionFreeSuitePath(suite.declaredTarget);
      diagnostics.push({
        code: 'WARN_LANGUAGE_LEAKAGE',
        severity: 'warning',
        nodeId: suite.ownerId,
        file: suite.file,
        line: suite.line,
        message: `TestSuite "${suite.name}" hardcodes target-language extension in "${suite.declaredTarget}".`,
        hint: `Use an extension-free logical suite path such as "${logical}" so VCC resolves extensions from effective language.`,
      });
    }
  }

  // 9. Cross-module type reference & dependency boundary checks (## Data and ## Signature)
  const typeOwners = new Map                                                                                         ();
  for (const mod of Object.values(graph.modules)) {
    for (const item of mod.data) {
      const list = typeOwners.get(item.name) ?? [];
      list.push({ moduleId: mod.id, visibility: item.visibility, file: mod.relPath, line: item.line });
      typeOwners.set(item.name, list);
    }
  }

  function validateTypeRefs(
    ownerModId        ,
    nodeId        ,
    file        ,
    line        ,
    sectionLabel        ,
    typeNames          ,
    excludeSelfName         ,
  )       {
    const ownerMod = graph.modules[ownerModId];
    if (!ownerMod) return;
    const allowedRemoteMods = new Set        ([...ownerMod.depends, ...ownerMod.childModuleIds]);

    for (const typeName of typeNames) {
      if (typeName === excludeSelfName || BUILTIN_ABSTRACT_TYPES.has(typeName)) continue;

      const declarations = typeOwners.get(typeName);
      if (!declarations || declarations.length === 0) {
        diagnostics.push({
          code: 'WARN_UNKNOWN_TYPE',
          severity: 'warning',
          nodeId,
          file,
          line,
          message: `Referenced type "${typeName}" in ${sectionLabel} of "${nodeId}" is not declared in any module's "## Data".`,
          hint: `Declare "${typeName}" under "## Data" in ${ownerMod.relPath} or an allowed dependency module.`,
        });
        continue;
      }

      // Same-module declaration (export or internal) is always valid
      if (declarations.some((d) => d.moduleId === ownerModId)) continue;

      // Allowed dependency or direct child module with exported type
      const inAllowedMods = declarations.filter((d) => allowedRemoteMods.has(d.moduleId));
      if (inAllowedMods.some((d) => d.visibility === 'export')) continue;

      if (inAllowedMods.length > 0) {
        const decl = inAllowedMods[0];
        diagnostics.push({
          code: 'ERR_TYPE_VISIBILITY_VIOLATION',
          severity: 'error',
          nodeId,
          file,
          line,
          message: `Type "${typeName}" referenced in ${sectionLabel} of "${nodeId}" is internal to module "${decl?.moduleId}".`,
          hint: `Export "${typeName}" in ${decl?.file ?? 'its owning module.gnd'} or use an exported contract type.`,
        });
        continue;
      }

      const foreignModIds = [...new Set(declarations.map((d) => d.moduleId))].sort();
      diagnostics.push({
        code: 'ERR_TYPE_DEPENDENCY_VIOLATION',
        severity: 'error',
        nodeId,
        file,
        line,
        message: `Type "${typeName}" referenced in ${sectionLabel} of "${nodeId}" (module "${ownerModId}") is declared in ${foreignModIds.map((m) => `"${m}"`).join(', ')}, which is not in "${ownerModId}" depends.`,
        hint: `Move "${typeName}" to a shared lower-level module or add the owning module to "depends" in ${ownerMod.relPath}.`,
      });
    }
  }

  for (const mod of Object.values(graph.modules)) {
    for (const item of mod.data) {
      const refs = extractReferencedTypeNames(item.description, 'data');
      validateTypeRefs(mod.id, mod.id, mod.relPath, item.line, '## Data', refs, item.name);
    }
  }
  for (const alg of Object.values(graph.algorithms)) {
    const sigText = [alg.signature.input, alg.signature.output].filter(Boolean).join('\n');
    if (sigText) {
      const refs = extractReferencedTypeNames(sigText, 'signature');
      validateTypeRefs(alg.moduleId, alg.id, alg.relPath, 1, '## Signature', refs);
    }
  }

  // 10. Recompute node health from diagnostics
  for (const mod of Object.values(graph.modules)) mod.health = 'healthy';
  for (const alg of Object.values(graph.algorithms)) alg.health = 'healthy';

  for (const diag of diagnostics) {
    if (!diag.nodeId) continue;
    const mod = graph.modules[diag.nodeId];
    if (mod) {
      if (diag.severity === 'error') mod.health = 'error';
      else if (mod.health === 'healthy') mod.health = 'warning';
    }
    const alg = graph.algorithms[diag.nodeId];
    if (alg) {
      if (diag.severity === 'error') alg.health = 'error';
      else if (alg.health === 'healthy') alg.health = 'warning';
    }
  }

  graph.diagnostics = diagnostics;
  return diagnostics;
}
