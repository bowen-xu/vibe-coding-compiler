import { createHash } from 'node:crypto';
import { basename } from 'node:path';
import { parse as parsePeg } from './generated/gnd-parser.mjs';
                                                                              
             
                   
                  
                      
             
            
                        
                            
                        
                
          
               
                      
                          
                   
              
                       
                              
                
                
                
             
                    

function sha256(text        )         {
  return createHash('sha256').update(text).digest('hex').slice(0, 16);
}

function isExternalByPath(relPath        )          {
  return relPath
    .replace(/\\/g, '/')
    .split('/')
    .some((seg) => seg.length > 1 && seg.startsWith('+'));
}

function lowerFrontmatter(
  fm                ,
  relPath        ,
  diagnostics              ,
)                          {
  if (fm.type === 'MissingFrontmatter') {
    diagnostics.push({
      code: 'ERR_MISSING_FRONTMATTER',
      severity: 'error',
      file: relPath,
      line: 1,
      message: 'Specification must begin with a YAML frontmatter block delimited by "---".',
      hint: 'Add a frontmatter block at line 1 declaring kind, id, and target.',
    });
    return {};
  }

  if (!fm.closed) {
    diagnostics.push({
      code: 'ERR_UNCLOSED_FRONTMATTER',
      severity: 'error',
      file: relPath,
      line: fm.line,
      message: 'Frontmatter block is not closed with "---".',
      hint: 'Close the YAML frontmatter block with a line containing only "---".',
    });
    return {};
  }

  const data                          = {};
  let currentKey                = null;

  for (const entry of fm.entries ?? []) {
    if (!entry) continue;

    if (entry.type === 'InvalidFrontmatterLine') {
      diagnostics.push({
        code: 'ERR_INVALID_FRONTMATTER',
        severity: 'error',
        file: relPath,
        line: entry.line,
        message: `Invalid frontmatter line: "${entry.raw ?? ''}".`,
        hint: 'Use "key: value" YAML syntax in frontmatter.',
      });
      continue;
    }

    if (entry.type === 'NestedListItem') {
      if (!currentKey) {
        diagnostics.push({
          code: 'ERR_INVALID_FRONTMATTER',
          severity: 'error',
          file: relPath,
          line: entry.line,
          message: 'List item in frontmatter has no parent key.',
          hint: 'Declare a parent key such as "depends:" above list items.',
        });
        continue;
      }
      const existing = data[currentKey];
      const arr = Array.isArray(existing) ? existing : [];
      arr.push(entry.value);
      data[currentKey] = arr;
      continue;
    }

    if (entry.type === 'KeyValue' && entry.key) {
      if ((entry.indent ?? 0) > 0 && currentKey) {
        const existing = data[currentKey];
        const obj =
          existing && typeof existing === 'object' && !Array.isArray(existing)
            ? (existing                           )
            : {};
        obj[entry.key] = entry.value;
        data[currentKey] = obj;
      } else {
        currentKey = entry.key;
        data[entry.key] = entry.value;
      }
    }
  }

  return data;
}

function lowerNotes(section                        )         {
  if (!section || typeof section.raw !== 'string') return '';
  return section.raw.trim();
}

function lowerReferenceImplementation(
  section                        ,
)                              {
  if (!section) return { raw: '', links: [], snippets: [] };
  const raw = typeof section.raw === 'string' ? section.raw.trim() : '';
  const links                  = [];
  const snippets                         = [];

  for (const item of section.items ?? []) {
    const line = Number(item.line ?? section.line);
    if (item.type === 'CodeBlock') {
      snippets.push({
        language: String(item.language ?? '').trim(),
        code: String(item.code ?? ''),
        raw: String(item.raw ?? ''),
        line,
      });
    } else if (item.type === 'ReferenceLine') {
      const seenUrls = new Set        ();
      const rawLinks = Array.isArray(item.links)
        ? (item.links                                                           )
        : [];
      for (const ref of rawLinks) {
        const url = String(ref.link ?? '').trim();
        if (!url) continue;
        seenUrls.add(url);
        links.push({
          label: String(ref.label ?? '').trim() || url,
          url,
          line: Number(ref.line ?? line),
        });
      }

      const lineRaw = String(item.raw ?? '').replace(/\[[^\]]+\]\([^)]+\)/g, '');
      const urlRegex = /\bhttps?:\/\/[^\s<>)\]`'"]+/gi;
      for (const m of lineRaw.matchAll(urlRegex)) {
        const cleaned = m[0].replace(/[.,;:!?]+$/, '');
        if (!cleaned || seenUrls.has(cleaned)) continue;
        seenUrls.add(cleaned);
        links.push({ label: cleaned, url: cleaned, line });
      }
    }
  }

  return { raw, links, snippets };
}

function lowerResponsibility(section                        )   
                         
                     
  {
  if (!section) return { responsibility: '', nonGoals: [] };
  const descLines           = [];
  const nonGoals           = [];
  for (const item of section.items ?? []) {
    if (item.type === 'NonGoal' && typeof item.text === 'string') {
      nonGoals.push(item.text);
    } else if (item.type === 'TextLine' && typeof item.text === 'string') {
      descLines.push(item.text);
    }
  }
  return { responsibility: descLines.join('\n'), nonGoals };
}

function lowerFields(
  section                        ,
  relPath        ,
  nodeId        ,
  diagnostics              ,
)                                               {
  if (!section) return { fields: [], refLinks: [] };
  const fields              = [];
  const refLinks            = [];

  for (const item of section.items ?? []) {
    const line = Number(item.line ?? section.line);
    if (item.type === 'FieldEntry') {
      const rawLinks = Array.isArray(item.links)
        ? (item.links                                                           )
        : [];
      const links            = [];
      for (const ref of rawLinks) {
        if (ref.link && ref.link.endsWith('.gnd')) {
          const linkRef          = {
            label: ref.label ?? '',
            link: ref.link,
            line: Number(ref.line ?? line),
          };
          links.push(linkRef);
          refLinks.push(linkRef);
        }
      }
      fields.push({
        name: String(item.name ?? ''),
        typeExpr: String(item.typeExpr ?? ''),
        description: String(item.description ?? ''),
        links,
        line,
      });
    } else if (item.type === 'InvalidFieldEntry') {
      diagnostics.push({
        code: 'ERR_INVALID_FIELD',
        severity: 'error',
        nodeId,
        file: relPath,
        line,
        message: `Invalid Field entry: "${String(item.raw ?? '')}".`,
        hint: 'Use format: - `fieldName` (`Type`): description (or - `fieldName`: description).',
      });
    }
  }
  return { fields, refLinks };
}

function lowerInvariants(
  section                        ,
  relPath        ,
  nodeId        ,
  diagnostics              ,
)                  {
  if (!section) return [];
  const items                  = [];
  for (const item of section.items ?? []) {
    if (item.type === 'InvariantEntry') {
      items.push({
        id: String(item.id ?? ''),
        statement: String(item.statement ?? ''),
        line: Number(item.line ?? section.line),
      });
    } else if (item.type === 'InvalidInvariantEntry') {
      diagnostics.push({
        code: 'ERR_INVALID_INVARIANT',
        severity: 'error',
        nodeId,
        file: relPath,
        line: Number(item.line ?? section.line),
        message: `Invariant entry is missing a bracketed ID: "${String(item.raw ?? '')}".`,
        hint: 'Format invariants as: - [INV-SCOPE-01] Rule statement.',
      });
    }
  }
  return items;
}

function lowerGrounding(
  section                        ,
  relPath        ,
  nodeId        ,
  diagnostics              ,
)   
                                      
                                              
                                      
  {
  const submodules                          = [];
  const dataStructures                              = [];
  const algorithms                          = [];
  if (!section) return { submodules, dataStructures, algorithms };

  let mode                                                         = null;

  for (const item of section.items ?? []) {
    const line = Number(item.line ?? section.line);
    if (item.type === 'GroundingGroup') {
      if (item.group === 'submodules') mode = 'submodules';
      else if (item.group === 'data-structures') mode = 'data-structures';
      else mode = 'algorithms';
      continue;
    }

    if (mode === 'submodules') {
      if (item.type === 'GroundingPlainLink') {
        submodules.push({
          label: String(item.label ?? ''),
          link: String(item.link ?? ''),
          description: String(item.description ?? ''),
          line,
        });
      } else {
        diagnostics.push({
          code: 'ERR_INVALID_GROUNDING_REF',
          severity: 'error',
          nodeId,
          file: relPath,
          line,
          message: `Invalid Submodule grounding reference at line ${line}.`,
          hint: 'Use format: - [name](./submodule/module.gnd): description.',
        });
      }
    } else if (mode === 'data-structures') {
      if (item.type === 'GroundingVisibleLink') {
        dataStructures.push({
          visibility: item.visibility              ,
          label: String(item.label ?? ''),
          link: String(item.link ?? ''),
          description: String(item.description ?? ''),
          line,
        });
      } else if (item.type === 'GroundingPlainLink') {
        diagnostics.push({
          code: 'ERR_MISSING_VISIBILITY',
          severity: 'error',
          nodeId,
          file: relPath,
          line,
          message: `Data structure grounding entry "[${String(item.label ?? '')}](${String(item.link ?? '')})" must specify visibility ("export" or "internal").`,
          hint: 'Use format: - `export` [TypeName](./#type-name.gnd): description (or `internal`).',
        });
      } else {
        diagnostics.push({
          code: 'ERR_INVALID_GROUNDING_REF',
          severity: 'error',
          nodeId,
          file: relPath,
          line,
          message: `Invalid DataStructure grounding reference: "${String(item.raw ?? '')}".`,
          hint: 'Use format: - `export` [TypeName](./#type-name.gnd): description (or `internal`).',
        });
      }
    } else if (mode === 'algorithms') {
      if (item.type === 'GroundingVisibleLink') {
        algorithms.push({
          visibility: item.visibility              ,
          label: String(item.label ?? ''),
          link: String(item.link ?? ''),
          description: String(item.description ?? ''),
          line,
        });
      } else if (item.type === 'GroundingPlainLink') {
        diagnostics.push({
          code: 'ERR_MISSING_VISIBILITY',
          severity: 'error',
          nodeId,
          file: relPath,
          line,
          message: `Algorithm grounding entry "[${String(item.label ?? '')}](${String(item.link ?? '')})" must specify visibility ("export" or "internal").`,
          hint: 'Use format: - `export` [name](./@alg.gnd): description (or `internal`).',
        });
      } else {
        diagnostics.push({
          code: 'ERR_INVALID_GROUNDING_REF',
          severity: 'error',
          nodeId,
          file: relPath,
          line,
          message: `Invalid Algorithm grounding reference: "${String(item.raw ?? '')}".`,
          hint: 'Use format: - `export` [name](./@alg.gnd): description (or `internal`).',
        });
      }
    } else {
      diagnostics.push({
        code: 'ERR_GROUNDING_GROUP_REQUIRED',
        severity: 'error',
        nodeId,
        file: relPath,
        line,
        message: 'Grounding entry appears before "Submodules:", "DataStructures:", or "Algorithms:".',
        hint: 'Group entries under "- Submodules:", "- DataStructures:", and/or "- Algorithms:".',
      });
    }
  }

  return { submodules, dataStructures, algorithms };
}

function lowerSignature(section                        )                {
  if (!section) return { input: '', output: '', effects: '', raw: '', links: [] };
  let input = '';
  let output = '';
  let effects = '';
  const rawLines           = [];
  const links            = [];

  for (const item of section.items ?? []) {
    if (item.type === 'SignatureField') {
      const val = String(item.value ?? '');
      if (item.field === 'input') input = val;
      else if (item.field === 'output') output = val;
      else if (item.field === 'effects') effects = val;
      rawLines.push(String(item.raw ?? ''));
      const rawLinks = Array.isArray(item.links)
        ? (item.links                                                           )
        : [];
      for (const ref of rawLinks) {
        if (ref.link && ref.link.endsWith('.gnd')) {
          links.push({
            label: ref.label ?? '',
            link: ref.link,
            line: Number(ref.line ?? item.line ?? section.line),
          });
        }
      }
    } else if (item.type === 'TextLine' && typeof item.raw === 'string') {
      rawLines.push(item.raw);
    }
  }

  return { input, output, effects, raw: rawLines.join('\n'), links };
}

function lowerExamples(section                        )   
                               
                      
  {
  if (!section) return { examples: [], examplesRaw: '' };
  const examples                     = [];
  const rawLines           = [];
  let pendingInput                                         = null;

  for (const item of section.items ?? []) {
    const line = Number(item.line ?? section.line);
    if (item.type === 'ExampleField') {
      const val = String(item.value ?? '').trim();
      rawLines.push(String(item.raw ?? ''));
      if (item.field === 'input') {
        if (pendingInput) {
          examples.push({ input: pendingInput.value, output: '', line: pendingInput.line });
        }
        pendingInput = { value: val, line };
      } else if (item.field === 'output') {
        if (pendingInput) {
          examples.push({ input: pendingInput.value, output: val, line: pendingInput.line });
          pendingInput = null;
        } else {
          examples.push({ input: '', output: val, line });
        }
      }
    } else if (item.type === 'ExampleCodeBlock' || item.type === 'TextLine') {
      if (typeof item.raw === 'string') rawLines.push(item.raw);
    }
  }

  if (pendingInput) {
    examples.push({ input: pendingInput.value, output: '', line: pendingInput.line });
  }

  return { examples, examplesRaw: rawLines.join('\n').trim() };
}

function lowerSteps(section                        )   
                   
                       
  {
  if (!section) return { stepsRaw: '', callLinks: [] };
  const rawLines           = [];
  const callLinks            = [];

  for (const item of section.items ?? []) {
    if (item.type === 'CodeBlock' && typeof item.raw === 'string') {
      rawLines.push(item.raw);
    } else if (item.type === 'StepLine') {
      rawLines.push(String(item.raw ?? ''));
      const links = Array.isArray(item.links)
        ? (item.links                                                           )
        : [];
      for (const ref of links) {
        if (ref.link && ref.link.endsWith('.gnd')) {
          callLinks.push({
            label: ref.label ?? '',
            link: ref.link,
            line: Number(ref.line ?? item.line ?? section.line),
          });
        }
      }
    }
  }

  return { stepsRaw: rawLines.join('\n').trim(), callLinks };
}

function lowerTestSuites(
  section                        ,
  relPath        ,
  nodeId        ,
  diagnostics              ,
)                  {
  if (!section) return [];
  const suites                  = [];
  let currentSuite                       = null;
  const seenCaseIds = new Set        ();

  for (const item of section.items ?? []) {
    const line = Number(item.line ?? section.line);

    if (item.type === 'SuiteHeader') {
      const name = String(item.name ?? '').trim();
      const target = typeof item.target === 'string' && item.target.trim() ? item.target.trim() : undefined;
      if (!name) {
        diagnostics.push({
          code: 'ERR_INVALID_TESTSUITE_HEADER',
          severity: 'error',
          nodeId,
          file: relPath,
          line,
          message: 'TestSuite name cannot be empty.',
          hint: 'Use format: ### Suite: `suite-name` -> `tests/path.test.ts`.',
        });
        currentSuite = null;
        continue;
      }
      currentSuite = { name, target, cases: [], line };
      suites.push(currentSuite);
      continue;
    }

    if (item.type === 'InvalidSuiteHeader') {
      diagnostics.push({
        code: 'ERR_INVALID_TESTSUITE_HEADER',
        severity: 'error',
        nodeId,
        file: relPath,
        line,
        message: `Invalid TestSuite heading: "${String(item.raw ?? '')}".`,
        hint: 'Use format: ### Suite: `suite-name` -> `tests/path.test.ts` (target path optional).',
      });
      currentSuite = null;
      continue;
    }

    if (item.type === 'TestCaseEntry') {
      if (!currentSuite) {
        diagnostics.push({
          code: 'ERR_TESTCASE_OUTSIDE_SUITE',
          severity: 'error',
          nodeId,
          file: relPath,
          line,
          message: `Test case "[${String(item.id ?? '')}]" appears before any "### Suite:" heading.`,
          hint: 'Declare a "### Suite: `name` -> `tests/file.test.ts`" heading above test cases.',
        });
        continue;
      }
      const caseId = String(item.id ?? '').trim();
      if (seenCaseIds.has(caseId)) {
        diagnostics.push({
          code: 'ERR_DUPLICATE_TESTCASE',
          severity: 'error',
          nodeId,
          file: relPath,
          line,
          message: `Duplicate TestCase ID "[${caseId}]" in "${relPath}".`,
          hint: 'Ensure every [TC-xxx] identifier is unique within the specification.',
        });
      }
      seenCaseIds.add(caseId);
      currentSuite.cases.push({
        id: caseId,
        title: String(item.title ?? '').trim(),
        description: String(item.description ?? '').trim(),
        line,
      });
      continue;
    }

    if (item.type === 'InvalidTestCaseEntry') {
      diagnostics.push({
        code: currentSuite ? 'ERR_INVALID_TESTCASE' : 'ERR_TESTCASE_OUTSIDE_SUITE',
        severity: 'error',
        nodeId,
        file: relPath,
        line,
        message: currentSuite
          ? `Invalid TestCase entry: "${String(item.raw ?? '')}".`
          : `Test case appears before any "### Suite:" heading: "${String(item.raw ?? '')}".`,
        hint: 'Use format: - `[TC-01]` Case title: Given/Input -> Expected outcome.',
      });
    }
  }

  for (const suite of suites) {
    if (suite.cases.length === 0) {
      diagnostics.push({
        code: 'ERR_EMPTY_TESTSUITE',
        severity: 'error',
        nodeId,
        file: relPath,
        line: suite.line,
        message: `TestSuite "${suite.name}" contains no test cases.`,
        hint: 'Add at least one "- `[TC-xxx]` Title: Given -> Expected" test case under the suite.',
      });
    }
  }

  return suites;
}

export function parseGndSpec(content        , filePath        , relPath        )              {
  const diagnostics               = [];
  const normalized = content.replace(/\r\n/g, '\n');

  let cst;
  try {
    cst = parsePeg(normalized, { grammarSource: relPath });
  } catch (err         ) {
    const syntaxErr = err                                                                  ;
    diagnostics.push({
      code: 'ERR_SYNTAX',
      severity: 'error',
      file: relPath,
      line: syntaxErr.location?.start?.line ?? 1,
      message: syntaxErr.message ?? 'PEG syntax error while parsing .gnd specification.',
      hint: 'Check .gnd structure against docs/gnd-spec.md.',
    });
    return { diagnostics };
  }

  const data = lowerFrontmatter(cst.frontmatter, relPath, diagnostics);
  const sectionMap = new Map                    ();
  for (const sec of cst.sections) {
    sectionMap.set(sec.name.toLowerCase(), sec);
  }

  const kind = data.kind;
  const id = typeof data.id === 'string' ? data.id.trim() : '';
  const target = typeof data.target === 'string' ? data.target.trim() : '';
  const language =
    typeof data.language === 'string' && data.language.trim()
      ? data.language.trim()
      : undefined;
  const isArchRoot = basename(filePath) === 'arch.gnd';
  const external = data.external === true || isExternalByPath(relPath);

  if (kind !== 'module' && kind !== 'data-structure' && kind !== 'algorithm') {
    diagnostics.push({
      code: 'ERR_INVALID_KIND',
      severity: 'error',
      file: relPath,
      line: 1,
      message: `Frontmatter "kind" must be "module", "data-structure", or "algorithm" (got ${JSON.stringify(kind)}).`,
      hint: 'Set "kind: module", "kind: data-structure", or "kind: algorithm" in frontmatter.',
    });
    return { diagnostics };
  }

  if (isArchRoot && kind !== 'module') {
    diagnostics.push({
      code: 'ERR_INVALID_ARCH_ROOT',
      severity: 'error',
      nodeId: id || undefined,
      file: relPath,
      line: 1,
      message: 'Root architecture file "arch.gnd" must have "kind: module".',
      hint: 'Set "kind: module" in arch.gnd frontmatter.',
    });
  }

  if (isArchRoot && !language) {
    diagnostics.push({
      code: 'ERR_MISSING_ARCH_LANGUAGE',
      severity: 'error',
      nodeId: id || undefined,
      file: relPath,
      line: 1,
      message: 'Root architecture file "arch.gnd" must declare a default programming "language".',
      hint: 'Add e.g. "language: typescript" in arch.gnd frontmatter.',
    });
  }

  if (!id) {
    diagnostics.push({
      code: 'ERR_MISSING_ID',
      severity: 'error',
      file: relPath,
      line: 1,
      message: 'Frontmatter "id" is required and must be a non-empty string.',
      hint: 'Add a unique path-style "id" such as "project/core".',
    });
  }

  if (!target && !external) {
    diagnostics.push({
      code: 'ERR_MISSING_TARGET',
      severity: 'error',
      nodeId: id || undefined,
      file: relPath,
      line: 1,
      message: 'Frontmatter "target" is required and must specify the mapped code path.',
      hint: 'Add "target: src/..." in frontmatter.',
    });
  }

  const contentHash = sha256(normalized);
  const sectionNames = cst.sections.map((s) => s.name);

  if (kind === 'module') {
    const dependsRaw = data.depends;
    const depends = Array.isArray(dependsRaw)
      ? dependsRaw.map((d) => String(d).trim()).filter(Boolean)
      : [];

    const rawLimits =
      data.limits && typeof data.limits === 'object' && !Array.isArray(data.limits)
        ? (data.limits                           )
        : {};
    const limits               = {};
    if (typeof rawLimits.maxSubmodules === 'number') limits.maxSubmodules = rawLimits.maxSubmodules;
    if (typeof rawLimits.maxDataStructures === 'number') limits.maxDataStructures = rawLimits.maxDataStructures;
    if (typeof rawLimits.maxAlgorithms === 'number') limits.maxAlgorithms = rawLimits.maxAlgorithms;

    const respSection = sectionMap.get('responsibility');
    if (!respSection) {
      diagnostics.push({
        code: 'ERR_MISSING_SECTION',
        severity: 'error',
        nodeId: id || undefined,
        file: relPath,
        line: 1,
        message: 'Module specification is missing required "## Responsibility" section.',
        hint: 'Add a "## Responsibility" section describing what this module owns.',
      });
    }

    const legacyDataSection = sectionMap.get('data');
    if (legacyDataSection) {
      diagnostics.push({
        code: 'ERR_DEPRECATED_DATA_SECTION',
        severity: 'error',
        nodeId: id || undefined,
        file: relPath,
        line: legacyDataSection.line,
        message: 'Inline "## Data" sections in module.gnd are removed; define data structures as standalone "kind: data-structure" (#<name>.gnd) files.',
        hint: 'Create #<name>.gnd files with "kind: data-structure" and register them under "## Grounding -> DataStructures:".',
      });
    }

    const groundingSection = sectionMap.get('grounding');
    if (!groundingSection) {
      diagnostics.push({
        code: 'ERR_MISSING_SECTION',
        severity: 'error',
        nodeId: id || undefined,
        file: relPath,
        line: 1,
        message: 'Module specification is missing required "## Grounding" section.',
        hint: 'Add a "## Grounding" section listing Submodules, DataStructures, and/or Algorithms.',
      });
    }

    const { responsibility, nonGoals } = lowerResponsibility(respSection);
    const invariants = lowerInvariants(sectionMap.get('invariants'), relPath, id, diagnostics);
    const { submodules, dataStructures, algorithms } = lowerGrounding(
      groundingSection,
      relPath,
      id,
      diagnostics,
    );
    const testSuites = lowerTestSuites(sectionMap.get('testsuites'), relPath, id, diagnostics);
    const referenceImplementation = lowerReferenceImplementation(
      sectionMap.get('reference implementation'),
    );
    const notes = lowerNotes(sectionMap.get('notes'));

    const spec                   = {
      kind: 'module',
      isArchRoot,
      external,
      id,
      target,
      language,
      depends,
      limits,
      filePath,
      relPath,
      contentHash,
      rawContent: normalized,
      responsibility,
      nonGoals,
      invariants,
      submodules,
      dataStructures,
      algorithms,
      testSuites,
      referenceImplementation,
      notes,
      sections: sectionNames,
    };
    return { spec, diagnostics };
  }

  if (kind === 'data-structure') {
    const moduleId = typeof data.module === 'string' ? data.module.trim() : '';
    if (!moduleId) {
      diagnostics.push({
        code: 'ERR_MISSING_MODULE',
        severity: 'error',
        nodeId: id || undefined,
        file: relPath,
        line: 1,
        message: 'Data structure frontmatter must declare its owning "module" ID.',
        hint: 'Add "module: <owning-module-id>" to frontmatter.',
      });
    }

    const rawLimits =
      data.limits && typeof data.limits === 'object' && !Array.isArray(data.limits)
        ? (data.limits                           )
        : {};
    const limits                      = {};
    if (typeof rawLimits.maxLines === 'number') limits.maxLines = rawLimits.maxLines;

    const descSection = sectionMap.get('description');
    if (!descSection) {
      diagnostics.push({
        code: 'ERR_MISSING_SECTION',
        severity: 'error',
        nodeId: id || undefined,
        file: relPath,
        line: 1,
        message: 'Data structure specification is missing required "## Description" section.',
        hint: 'Add a "## Description" section explaining what this data structure models.',
      });
    }

    const fieldsSection = sectionMap.get('fields');
    if (!fieldsSection) {
      diagnostics.push({
        code: 'ERR_MISSING_SECTION',
        severity: 'error',
        nodeId: id || undefined,
        file: relPath,
        line: 1,
        message: 'Data structure specification is missing required "## Fields" section.',
        hint: 'Add a "## Fields" section listing the fields or elements of this data structure.',
      });
    }

    const { responsibility: description, nonGoals } = lowerResponsibility(descSection);
    if (descSection && !description.trim()) {
      diagnostics.push({
        code: 'ERR_EMPTY_DESCRIPTION',
        severity: 'error',
        nodeId: id || undefined,
        file: relPath,
        line: descSection.line,
        message: 'Data structure "## Description" must not be empty.',
        hint: 'Write a concise summary of what this data structure models.',
      });
    }
    const { fields, refLinks } = lowerFields(fieldsSection, relPath, id, diagnostics);
    const invariants = lowerInvariants(sectionMap.get('invariants'), relPath, id, diagnostics);
    const testSuites = lowerTestSuites(sectionMap.get('testsuites'), relPath, id, diagnostics);
    const referenceImplementation = lowerReferenceImplementation(
      sectionMap.get('reference implementation'),
    );
    const notes = lowerNotes(sectionMap.get('notes'));

    if (fieldsSection && fields.length === 0) {
      diagnostics.push({
        code: 'ERR_EMPTY_FIELDS',
        severity: 'error',
        nodeId: id || undefined,
        file: relPath,
        line: fieldsSection.line,
        message: 'Data structure "## Fields" must declare at least one field entry.',
        hint: 'Add entries like: - `fieldName` (`String`): description.',
      });
    }

    const fieldsCanonical = fields.map((f) => `${f.name}|${f.typeExpr}|${f.description}`).join('\n');
    const spec                          = {
      kind: 'data-structure',
      external,
      id,
      module: moduleId,
      target,
      language,
      limits,
      filePath,
      relPath,
      contentHash,
      fieldsHash: sha256(fieldsCanonical),
      rawContent: normalized,
      description,
      nonGoals,
      fields,
      invariants,
      refLinks,
      testSuites,
      referenceImplementation,
      notes,
      sections: sectionNames,
    };
    return { spec, diagnostics };
  }

  // kind === 'algorithm'
  const moduleId = typeof data.module === 'string' ? data.module.trim() : '';
  if (!moduleId) {
    diagnostics.push({
      code: 'ERR_MISSING_MODULE',
      severity: 'error',
      nodeId: id || undefined,
      file: relPath,
      line: 1,
      message: 'Algorithm frontmatter must declare its owning "module" ID.',
      hint: 'Add "module: <owning-module-id>" to frontmatter.',
    });
  }

  const rawLimits =
    data.limits && typeof data.limits === 'object' && !Array.isArray(data.limits)
      ? (data.limits                           )
      : {};
  const limits                  = {};
  if (typeof rawLimits.maxLines === 'number') limits.maxLines = rawLimits.maxLines;

  const descSection = sectionMap.get('description');
  if (!descSection) {
    diagnostics.push({
      code: 'ERR_MISSING_SECTION',
      severity: 'error',
      nodeId: id || undefined,
      file: relPath,
      line: 1,
      message: 'Algorithm specification is missing required "## Description" section.',
      hint: 'Add a "## Description" section summarizing what this algorithm does.',
    });
  }

  const sigSection = sectionMap.get('signature');
  if (!sigSection) {
    diagnostics.push({
      code: 'ERR_MISSING_SECTION',
      severity: 'error',
      nodeId: id || undefined,
      file: relPath,
      line: 1,
      message: 'Algorithm specification is missing required "## Signature" section.',
      hint: 'Add "## Signature" declaring Input, Output, and Effects.',
    });
  }

  const examplesSection = sectionMap.get('examples');
  if (!examplesSection && !external) {
    diagnostics.push({
      code: 'ERR_MISSING_SECTION',
      severity: 'error',
      nodeId: id || undefined,
      file: relPath,
      line: 1,
      message: 'Algorithm specification is missing required "## Examples" section.',
      hint: 'Add "## Examples" with at least one "- Input: ..." and "- Output: ..." example pair.',
    });
  }

  const stepsSection = sectionMap.get('steps');
  if (!stepsSection && !external) {
    diagnostics.push({
      code: 'ERR_MISSING_SECTION',
      severity: 'error',
      nodeId: id || undefined,
      file: relPath,
      line: 1,
      message: 'Algorithm specification is missing required "## Steps" section.',
      hint: 'Add "## Steps" describing how executable operations are organized.',
    });
  }

  const suitesSection = sectionMap.get('testsuites');
  if (!suitesSection && !external) {
    diagnostics.push({
      code: 'ERR_MISSING_TESTSUITE',
      severity: 'error',
      nodeId: id || undefined,
      file: relPath,
      line: 1,
      message: 'Algorithm specification is missing required "## TestSuites" section.',
      hint: 'Add "## TestSuites" with at least one "### Suite:" and one "[TC-xxx]" case.',
    });
  }

  const { responsibility: description, nonGoals } = lowerResponsibility(descSection);
  if (descSection && !description.trim()) {
    diagnostics.push({
      code: 'ERR_EMPTY_DESCRIPTION',
      severity: 'error',
      nodeId: id || undefined,
      file: relPath,
      line: descSection.line,
      message: 'Algorithm "## Description" must not be empty.',
      hint: 'Write a concise summary of what this algorithm does.',
    });
  }
  const signature = lowerSignature(sigSection);
  const { examples, examplesRaw } = lowerExamples(examplesSection);
  if (
    examplesSection &&
    !examples.some((ex) => ex.input.trim().length > 0 && ex.output.trim().length > 0)
  ) {
    diagnostics.push({
      code: 'ERR_INVALID_EXAMPLE',
      severity: 'error',
      nodeId: id || undefined,
      file: relPath,
      line: examplesSection.line,
      message: 'Algorithm "## Examples" must contain at least one "- Input: ..." and "- Output: ..." pair.',
      hint: 'Add both "- Input: ..." and "- Output: ..." lines under "## Examples".',
    });
  }
  const invariants = lowerInvariants(sectionMap.get('invariants'), relPath, id, diagnostics);
  const { stepsRaw, callLinks } = lowerSteps(stepsSection);
  const testSuites = lowerTestSuites(suitesSection, relPath, id, diagnostics);
  const referenceImplementation = lowerReferenceImplementation(
    sectionMap.get('reference implementation'),
  );
  const notes = lowerNotes(sectionMap.get('notes'));

  if (suitesSection && testSuites.length === 0) {
    diagnostics.push({
      code: 'ERR_MISSING_TESTCASE',
      severity: 'error',
      nodeId: id || undefined,
      file: relPath,
      line: suitesSection.line,
      message: 'Algorithm "## TestSuites" must declare at least one "### Suite:" with test cases.',
      hint: 'Add a "### Suite: `default` -> `tests/...`" block containing `[TC-xxx]` items.',
    });
  }

  const spec                      = {
    kind: 'algorithm',
    external,
    id,
    module: moduleId,
    target,
    language,
    recursive: data.recursive === true,
    limits,
    filePath,
    relPath,
    contentHash,
    signatureHash: sha256(signature.raw),
    rawContent: normalized,
    signature,
    description,
    nonGoals,
    examples,
    examplesRaw,
    invariants,
    stepsRaw,
    callLinks,
    testSuites,
    referenceImplementation,
    notes,
    sections: sectionNames,
  };
  return { spec, diagnostics };
}
