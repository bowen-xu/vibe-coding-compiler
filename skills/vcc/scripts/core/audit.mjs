import { existsSync, readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { toPosixPath } from './workspace.mjs';
                                                                                        

const IMPORT_REGEX =
  /(?:^|\n)\s*(?:import|export)\s+(?:type\s+)?(?:[\s\S]*?\s+from\s+)?['"]([^'"]+)['"]/g;

function extractRelativeImports(source        )           {
  const imports           = [];
  let match                        ;
  IMPORT_REGEX.lastIndex = 0;
  while ((match = IMPORT_REGEX.exec(source)) !== null) {
    const spec = match[1]?.trim();
    if (spec && spec.startsWith('.')) {
      imports.push(spec);
    }
  }
  return imports;
}

function resolveImportToFile(fromAbsFile        , specifier        )         {
  const base = resolve(dirname(fromAbsFile), specifier);
  const candidates = [
    base,
    `${base}.ts`,
    `${base}.tsx`,
    `${base}.mts`,
    `${base}.js`,
    `${base}.mjs`,
    base.replace(/\.mjs$/, '.ts'),
    base.replace(/\.js$/, '.ts'),
    resolve(base, 'index.ts'),
    resolve(base, 'index.js'),
  ];
  for (const candidate of candidates) {
    if (existsSync(candidate)) return candidate;
  }
  return base;
}

                          
                         
                           
                                  
 

function scanPythonTestFile(source        , expectedIds          )                 {
  const found = new Set        ();
  const skipped = new Set        ();
  const emptyAssertion = new Set        ();

  const defRegex =
    /(?:^|\n)([ \t]*(?:@[^\n]+\n[ \t]*)*)def\s+(test_[A-Za-z0-9_]+)\s*\([^)]*\)\s*(?:->\s*[^:\n]+)?\s*:/g;
  const matches                                                    = [];
  let m                        ;
  while ((m = defRegex.exec(source)) !== null) {
    matches.push({ decorators: m[1] ?? '', startIndex: m.index });
  }

  for (let i = 0; i < matches.length; i += 1) {
    const item = matches[i];
    if (!item) continue;
    const nextStart = matches[i + 1]?.startIndex ?? source.length;
    const snippet = source.slice(item.startIndex, nextStart);

    for (const tcId of expectedIds) {
      if (!snippet.includes(`[${tcId}]`)) continue;
      found.add(tcId);
      if (/@(?:unittest\.skip|pytest\.mark\.skip)\b|\bskipTest\s*\(/.test(snippet)) {
        skipped.add(tcId);
      }
      const hasAssertion = /\b(assert|assertEqual|assertAlmostEqual|assertTrue|assertFalse|assertRaises|assertIn)\b/.test(
        snippet,
      );
      if (!hasAssertion) {
        emptyAssertion.add(tcId);
      }
    }
  }

  return {
    foundCaseIds: [...found],
    skippedCaseIds: [...skipped],
    emptyAssertionCaseIds: [...emptyAssertion],
  };
}

function scanTestFile(source        , expectedIds          , targetFile        )                 {
  if (targetFile.endsWith('.py')) {
    return scanPythonTestFile(source, expectedIds);
  }
  const found = new Set        ();
  const skipped = new Set        ();
  const emptyAssertion = new Set        ();

  const testDeclRegex =
    /\b(test|it|xit|xtest)(?:\.(skip|todo|only))?\s*\(\s*(['"`])([\s\S]*?)\3/g;

  const matches         
               
                                 
                  
                       
     = [];

  let m                        ;
  while ((m = testDeclRegex.exec(source)) !== null) {
    matches.push({
      fn: m[1] ?? '',
      modifier: m[2],
      title: m[4] ?? '',
      startIndex: m.index,
    });
  }

  for (let i = 0; i < matches.length; i += 1) {
    const item = matches[i];
    if (!item) continue;
    const nextStart = matches[i + 1]?.startIndex ?? source.length;
    const snippet = source.slice(item.startIndex, nextStart);

    for (const tcId of expectedIds) {
      if (!item.title.includes(`[${tcId}]`)) continue;
      found.add(tcId);
      if (
        item.modifier === 'skip' ||
        item.modifier === 'todo' ||
        item.fn === 'xit' ||
        item.fn === 'xtest'
      ) {
        skipped.add(tcId);
      }
      const hasAssertion =
        /\b(assert|expect|should|strictEqual|deepStrictEqual|throws|rejects|ok|equal|match)\b/.test(
          snippet,
        );
      if (!hasAssertion) {
        emptyAssertion.add(tcId);
      }
    }
  }

  return {
    foundCaseIds: [...found],
    skippedCaseIds: [...skipped],
    emptyAssertionCaseIds: [...emptyAssertion],
  };
}

                               
                                                                                              
                                                    
 

export function auditWorkspaceCode(
  graph          ,
  options               = {},
)                  {
  const diagnostics               = [];
  const entries                   = [];

  // Map absolute target file path -> owning node (algorithm or data-structure)
  const targetToNode = new Map 
           
                                                                                              
   ();
  for (const alg of Object.values(graph.algorithms)) {
    if (!alg.target) continue;
    targetToNode.set(resolve(graph.rootDir, alg.target), {
      id: alg.id,
      kind: 'algorithm',
      moduleId: alg.moduleId,
      visibility: alg.visibility,
    });
  }
  for (const ds of Object.values(graph.dataStructures)) {
    if (!ds.target) continue;
    targetToNode.set(resolve(graph.rootDir, ds.target), {
      id: ds.id,
      kind: 'data-structure',
      moduleId: ds.moduleId,
      visibility: ds.visibility,
    });
  }

  // Helper to resolve which module owns a file path by module target prefix
  const sortedModules = Object.values(graph.modules)
    .filter((m) => Boolean(m.target))
    .map((m) => ({
      id: m.id,
      absDir: toPosixPath(resolve(graph.rootDir, m.target)).replace(/\/+$/, ''),
    }))
    .sort((a, b) => b.absDir.length - a.absDir.length);

  function findOwningModuleForPath(absPath        )                {
    const posix = toPosixPath(absPath);
    for (const item of sortedModules) {
      if (posix === item.absDir || posix.startsWith(`${item.absDir}/`)) {
        return item.id;
      }
    }
    return null;
  }

  const compilableNodes = [
    ...Object.values(graph.dataStructures)
      .filter((ds) => !ds.external)
      .map((ds) => ({
        kind: 'data-structure'         ,
        id: ds.id,
        moduleId: ds.moduleId,
        target: ds.target,
        limits: ds.limits,
        testSuiteIds: ds.testSuiteIds,
      })),
    ...Object.values(graph.algorithms)
      .filter((alg) => !alg.external)
      .map((alg) => ({
        kind: 'algorithm'         ,
        id: alg.id,
        moduleId: alg.moduleId,
        target: alg.target,
        limits: alg.limits,
        testSuiteIds: alg.testSuiteIds,
      })),
  ].sort((a, b) => a.id.localeCompare(b.id));

  for (const alg of compilableNodes) {
    const absTarget = resolve(graph.rootDir, alg.target);
    const exists = existsSync(absTarget);
    let lineCount = 0;
    let actualImports           = [];
    const illegalImports           = [];

    if (!exists) {
      diagnostics.push({
        code: 'ERR_MISSING_TARGET_FILE',
        severity: 'error',
        nodeId: alg.id,
        file: alg.target,
        message: `Target source file "${alg.target}" for ${alg.kind} "${alg.id}" does not exist.`,
        hint: `Compile ${alg.kind} "${alg.id}" into "${alg.target}".`,
      });
    } else {
      const source = readFileSync(absTarget, 'utf8');
      lineCount = source.replace(/\r\n/g, '\n').split('\n').length;

      if (typeof alg.limits.maxLines === 'number' && lineCount > alg.limits.maxLines) {
        diagnostics.push({
          code: 'ERR_SPLIT_REQUIRED',
          severity: 'error',
          nodeId: alg.id,
          file: alg.target,
          message: `Target file "${alg.target}" has ${lineCount} lines, exceeding maxLines limit (${alg.limits.maxLines}).`,
          hint: `Split ${alg.kind} "${alg.id}" into smaller specs in .gnd before recompiling.`,
        });
      }

      actualImports = extractRelativeImports(source);
      const callerMod = graph.modules[alg.moduleId];

      for (const spec of actualImports) {
        const resolvedAbs = resolveImportToFile(absTarget, spec);
        const importedNode = targetToNode.get(resolvedAbs);
        const importedModId = importedNode
          ? importedNode.moduleId
          : findOwningModuleForPath(resolvedAbs);

        if (!importedModId || !callerMod || importedModId === callerMod.id) {
          continue;
        }

        const isDirectChild = callerMod.childModuleIds.includes(importedModId);
        const isAllowedDep = callerMod.depends.includes(importedModId);

        if (!isDirectChild && !isAllowedDep) {
          illegalImports.push(spec);
          diagnostics.push({
            code: 'ERR_ILLEGAL_CODE_IMPORT',
            severity: 'error',
            nodeId: alg.id,
            file: alg.target,
            message: `Source file "${alg.target}" imports "${spec}" from module "${importedModId}", violating "${callerMod.id}" dependency allowlist.`,
            hint: `Remove the import or propose a Bubble-Up update to "depends" in ${callerMod.relPath}.`,
          });
          if (importedNode) {
            graph.edges.push({
              id: `VIOLATION:CODE:${alg.id}->${importedNode.id}`,
              type: 'VIOLATION',
              from: alg.id,
              to: importedNode.id,
              label: 'ERR_ILLEGAL_CODE_IMPORT',
              file: alg.target,
            });
          }
          continue;
        }

        if (importedNode && importedNode.visibility !== 'export') {
          illegalImports.push(spec);
          diagnostics.push({
            code: 'ERR_ILLEGAL_CODE_IMPORT',
            severity: 'error',
            nodeId: alg.id,
            file: alg.target,
            message: `Source file "${alg.target}" imports internal ${importedNode.kind} "${importedNode.id}" across module boundary.`,
            hint: `Import only exported items from module "${importedModId}".`,
          });
          graph.edges.push({
            id: `VIOLATION:CODE-VIS:${alg.id}->${importedNode.id}`,
            type: 'VIOLATION',
            from: alg.id,
            to: importedNode.id,
            label: 'ERR_ILLEGAL_CODE_IMPORT',
            file: alg.target,
          });
        }
      }
    }

    // Audit TestSuites & 1:1 TestCases
    const suiteAudits                               = [];
    for (const suiteId of alg.testSuiteIds) {
      const suite = graph.testSuites[suiteId];
      if (!suite) continue;
      const absTest = resolve(graph.rootDir, suite.target);
      const testExists = existsSync(absTest);
      const expectedCaseIds = suite.caseIds
        .map((key) => graph.testCases[key]?.id)
        .filter((v)              => Boolean(v));

      if (!testExists) {
        diagnostics.push({
          code: 'ERR_MISSING_TEST_FILE',
          severity: 'error',
          nodeId: alg.id,
          file: suite.target,
          message: `TestSuite "${suite.name}" file "${suite.target}" does not exist.`,
          hint: `Create "${suite.target}" implementing test cases: ${expectedCaseIds.map((c) => `[${c}]`).join(', ')}.`,
        });
        for (const key of suite.caseIds) {
          const tc = graph.testCases[key];
          if (tc) tc.status = 'missing';
        }
        suiteAudits.push({
          name: suite.name,
          targetFile: suite.target,
          exists: false,
          expectedCaseIds,
          foundCaseIds: [],
          missingCaseIds: expectedCaseIds,
          skippedCaseIds: [],
          emptyAssertionCaseIds: [],
          failedCaseIds: [],
        });
        continue;
      }

      const testSource = readFileSync(absTest, 'utf8');
      const scanned = scanTestFile(testSource, expectedCaseIds, suite.target);
      const foundSet = new Set(scanned.foundCaseIds);
      const missingCaseIds = expectedCaseIds.filter((id) => !foundSet.has(id));
      const failedCaseIds           = [];

      for (const tcId of missingCaseIds) {
        diagnostics.push({
          code: 'ERR_MISSING_TESTCASE_IMPL',
          severity: 'error',
          nodeId: alg.id,
          file: suite.target,
          message: `Test case "[${tcId}]" required by suite "${suite.name}" is missing in "${suite.target}".`,
          hint: `Add a test whose title includes "[${tcId}]" in "${suite.target}".`,
        });
      }

      for (const tcId of scanned.skippedCaseIds) {
        diagnostics.push({
          code: 'ERR_SKIPPED_TESTCASE',
          severity: 'error',
          nodeId: alg.id,
          file: suite.target,
          message: `Test case "[${tcId}]" in "${suite.target}" is marked skip/todo, which is forbidden.`,
          hint: `Remove .skip/.todo and make "[${tcId}]" pass cleanly.`,
        });
      }

      for (const tcId of scanned.emptyAssertionCaseIds) {
        diagnostics.push({
          code: 'ERR_SHALLOW_TESTCASE',
          severity: 'error',
          nodeId: alg.id,
          file: suite.target,
          message: `Test case "[${tcId}]" in "${suite.target}" contains no recognizable assertion.`,
          hint: `Add explicit assertions verifying the expected outcome of "[${tcId}]".`,
        });
      }

      // Sync statuses onto graph TestCaseNodes
      for (const key of suite.caseIds) {
        const tc = graph.testCases[key];
        if (!tc) continue;
        if (missingCaseIds.includes(tc.id)) {
          tc.status = 'missing';
        } else if (scanned.skippedCaseIds.includes(tc.id)) {
          tc.status = 'skipped';
        } else if (options.testResults?.[tc.id] === 'failed') {
          tc.status = 'failed';
          failedCaseIds.push(tc.id);
          diagnostics.push({
            code: 'ERR_TESTCASE_FAILED',
            severity: 'error',
            nodeId: alg.id,
            file: suite.target,
            message: `Test case "[${tc.id}]" failed in test execution report.`,
            hint: `Fix the implementation in "${alg.target}" or verify test setup in "${suite.target}".`,
          });
        } else if (options.testResults?.[tc.id] === 'passed') {
          tc.status = 'passed';
        } else {
          tc.status = 'unknown';
        }
      }

      suiteAudits.push({
        name: suite.name,
        targetFile: suite.target,
        exists: true,
        expectedCaseIds,
        foundCaseIds: scanned.foundCaseIds,
        missingCaseIds,
        skippedCaseIds: scanned.skippedCaseIds,
        emptyAssertionCaseIds: scanned.emptyAssertionCaseIds,
        failedCaseIds,
      });
    }

    const splitRequired =
      typeof alg.limits.maxLines === 'number' && lineCount > alg.limits.maxLines;

    entries.push({
      algorithmId: alg.id,
      targetFile: alg.target,
      exists,
      lineCount,
      maxLines: alg.limits.maxLines,
      splitRequired,
      actualImports,
      illegalImports,
      testSuites: suiteAudits,
    });
  }

  // Reflect audit errors on algorithm & data-structure node health
  for (const diag of diagnostics) {
    if (diag.severity === 'error' && diag.nodeId) {
      const alg = graph.algorithms[diag.nodeId];
      if (alg) alg.health = 'error';
      const ds = graph.dataStructures[diag.nodeId];
      if (ds) ds.health = 'error';
    }
  }

  return {
    ok: diagnostics.every((d) => d.severity !== 'error'),
    entries,
    diagnostics,
  };
}
