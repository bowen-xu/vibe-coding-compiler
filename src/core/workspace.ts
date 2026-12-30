import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, join, relative, resolve, sep } from 'node:path';
import { parseGndSpec } from './parser.ts';
import type { Diagnostic, ParsedSpec } from './types.ts';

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

export function toPosixPath(p: string): string {
  return p.split(sep).join('/');
}

export function discoverSpecFiles(rootDir: string): string[] {
  const absRoot = resolve(rootDir);
  const found: string[] = [];

  function walk(dir: string): void {
    let entries: string[];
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

export function resolveSpecLink(fromFilePath: string, link: string): string {
  const trimmed = link.trim();
  const gndIdx = trimmed.lastIndexOf('.gnd');
  const cleanLink =
    gndIdx !== -1
      ? trimmed.slice(0, gndIdx + 4)
      : (trimmed.split('#')[0]?.trim() ?? trimmed);
  return resolve(dirname(fromFilePath), cleanLink);
}

export function loadSpecsFromEntries(
  rootDir: string,
  entries: Array<{ relPath: string; content: string }>,
): {
  rootDir: string;
  specs: ParsedSpec[];
  diagnostics: Diagnostic[];
} {
  const absRoot = resolve(rootDir);
  const specs: ParsedSpec[] = [];
  const diagnostics: Diagnostic[] = [];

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

export function loadWorkspaceSpecs(rootDir: string): {
  rootDir: string;
  specs: ParsedSpec[];
  diagnostics: Diagnostic[];
} {
  const absRoot = resolve(rootDir);
  const files = discoverSpecFiles(absRoot);
  const entries = files.map((filePath) => ({
    relPath: toPosixPath(relative(absRoot, filePath)),
    content: readFileSync(filePath, 'utf8'),
  }));
  return loadSpecsFromEntries(absRoot, entries);
}

export function fileExists(absPath: string): boolean {
  return existsSync(absPath);
}
