import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, join, relative, resolve, sep } from 'node:path';
import { parseGndSpec } from './parser.mjs';
                                                         

export const IGNORED_DIRS = new Set([
  'node_modules',
  '.git',
  '.archive',
  'dist',
  'build',
  '.vcc',
  '.tmp',
  '.cache',
  'coverage',
  'confidential',
]);

export function toPosixPath(p        )         {
  return p.split(sep).join('/');
}

export function discoverSpecFiles(rootDir        )           {
  const absRoot = resolve(rootDir);
  const found           = [];

  function walk(dir        )       {
    let entries          ;
    try {
      entries = readdirSync(dir);
    } catch {
      return;
    }
    for (const entry of entries) {
      if (IGNORED_DIRS.has(entry)) continue;
      const full = join(dir, entry);
      let stat;
      try {
        stat = statSync(full);
      } catch {
        continue;
      }
      if (stat.isDirectory()) {
        walk(full);
      } else if (entry.endsWith('.gnd')) {
        found.push(full);
      }
    }
  }

  walk(absRoot);
  return found.sort();
}

export function resolveSpecLink(fromFilePath        , link        )         {
  const trimmed = link.trim();
  const gndIdx = trimmed.lastIndexOf('.gnd');
  const cleanLink =
    gndIdx !== -1
      ? trimmed.slice(0, gndIdx + 4)
      : (trimmed.split('#')[0]?.trim() ?? trimmed);
  return resolve(dirname(fromFilePath), cleanLink);
}

export function loadSpecsFromEntries(
  rootDir        ,
  entries                                             ,
)   
                  
                      
                            
  {
  const absRoot = resolve(rootDir);
  const specs               = [];
  const diagnostics               = [];

  for (const entry of entries) {
    const relPath = toPosixPath(entry.relPath);
    const filePath = resolve(absRoot, relPath);
    const parsed = parseGndSpec(entry.content, filePath, relPath);
    diagnostics.push(...parsed.diagnostics);
    if (parsed.spec && parsed.spec.id) {
      specs.push(parsed.spec);
    }
  }

  return { rootDir: absRoot, specs, diagnostics };
}

export function loadWorkspaceSpecs(rootDir        )   
                  
                      
                            
  {
  const absRoot = resolve(rootDir);
  const files = discoverSpecFiles(absRoot);
  const entries = files.map((filePath) => ({
    relPath: toPosixPath(relative(absRoot, filePath)),
    content: readFileSync(filePath, 'utf8'),
  }));
  return loadSpecsFromEntries(absRoot, entries);
}

export function fileExists(absPath        )          {
  return existsSync(absPath);
}
