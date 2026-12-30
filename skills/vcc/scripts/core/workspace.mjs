import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, join, relative, resolve, sep } from 'node:path';
import { parseGndSpec } from './parser.mjs';
                                                         

const IGNORED_DIRS = new Set([
  'node_modules',
  '.git',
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
      } else if (entry.endsWith('.gnd.md')) {
        found.push(full);
      }
    }
  }

  walk(absRoot);
  return found.sort();
}

export function resolveSpecLink(fromFilePath        , link        )         {
  const cleanLink = link.split('#')[0]?.trim() ?? link;
  return resolve(dirname(fromFilePath), cleanLink);
}

export function loadWorkspaceSpecs(rootDir        )   
                  
                      
                            
  {
  const absRoot = resolve(rootDir);
  const files = discoverSpecFiles(absRoot);
  const specs               = [];
  const diagnostics               = [];

  for (const filePath of files) {
    const relPath = toPosixPath(relative(absRoot, filePath));
    const content = readFileSync(filePath, 'utf8');
    const parsed = parseGndSpec(content, filePath, relPath);
    diagnostics.push(...parsed.diagnostics);
    if (parsed.spec && parsed.spec.id) {
      specs.push(parsed.spec);
    }
  }

  return { rootDir: absRoot, specs, diagnostics };
}

export function fileExists(absPath        )          {
  return existsSync(absPath);
}
