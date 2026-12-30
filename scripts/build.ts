import {
  chmodSync,
  copyFileSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  rmSync,
  statSync,
  writeFileSync,
} from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { stripTypeScriptTypes } from 'node:module';
import { buildGrammar } from './build-grammar.ts';

const ROOT = resolve(import.meta.dirname, '..');
const SRC_DIR = join(ROOT, 'src');
const DIST_DIR = join(ROOT, 'dist');
const SKILL_DIR = join(ROOT, 'skills', 'vcc');
const SKILL_SCRIPTS_DIR = join(SKILL_DIR, 'scripts');
const SKILL_REFS_DIR = join(SKILL_DIR, 'references');

function collectSourceFiles(dir: string): string[] {
  const results: string[] = [];
  for (const entry of readdirSync(dir)) {
    const full = join(dir, entry);
    const stat = statSync(full);
    if (stat.isDirectory()) {
      results.push(...collectSourceFiles(full));
    } else if (
      (entry.endsWith('.ts') && !entry.endsWith('.d.ts')) ||
      entry.endsWith('.mjs')
    ) {
      results.push(full);
    }
  }
  return results.sort();
}

function transpileTsToMjs(source: string): string {
  const stripped = stripTypeScriptTypes(source, { mode: 'strip' });
  return stripped.replace(
    /((?:import|export)\s+(?:[^'"]*?\s+from\s+)?['"])(\.[^'"]+)\.ts(['"])/g,
    '$1$2.mjs$3',
  );
}

function emitTree(targetDir: string, files: string[]): void {
  rmSync(targetDir, { recursive: true, force: true });
  mkdirSync(targetDir, { recursive: true });

  for (const filePath of files) {
    const rel = relative(SRC_DIR, filePath);
    if (filePath.endsWith('.mjs')) {
      const outPath = join(targetDir, rel);
      mkdirSync(dirname(outPath), { recursive: true });
      copyFileSync(filePath, outPath);
      continue;
    }

    const outRel = rel.replace(/\.ts$/, '.mjs');
    const outPath = join(targetDir, outRel);
    mkdirSync(dirname(outPath), { recursive: true });

    const source = readFileSync(filePath, 'utf8');
    let output = transpileTsToMjs(source);
    if (outRel === 'cli.mjs' && !output.startsWith('#!')) {
      output = `#!/usr/bin/env node\n${output}`;
    }
    writeFileSync(outPath, output, 'utf8');
    if (outRel === 'cli.mjs') {
      chmodSync(outPath, 0o755);
    }
  }
}

// 1. Sync version metadata from root version.json (single source of truth)
//    into package.json and src/core/version.ts
const versionJsonPath = join(ROOT, 'version.json');
const versionMeta = JSON.parse(readFileSync(versionJsonPath, 'utf8')) as {
  vccVersion: string;
  gndSpecVersion: string;
  repository: string;
};
if (
  !versionMeta.vccVersion ||
  !versionMeta.gndSpecVersion ||
  !versionMeta.repository
) {
  throw new Error(
    'version.json must define non-empty vccVersion, gndSpecVersion, and repository.',
  );
}

const packageJsonPath = join(ROOT, 'package.json');
const pkg = JSON.parse(readFileSync(packageJsonPath, 'utf8')) as {
  version: string;
  [key: string]: unknown;
};
if (pkg.version !== versionMeta.vccVersion) {
  pkg.version = versionMeta.vccVersion;
  writeFileSync(packageJsonPath, JSON.stringify(pkg, null, 2) + '\n', 'utf8');
}

const versionTsPath = join(SRC_DIR, 'core', 'version.ts');
const versionTs = readFileSync(versionTsPath, 'utf8')
  .replace(
    /export const VCC_VERSION = '[^']+';/,
    `export const VCC_VERSION = '${versionMeta.vccVersion}';`,
  )
  .replace(
    /export const GND_SPEC_VERSION = '[^']+';/,
    `export const GND_SPEC_VERSION = '${versionMeta.gndSpecVersion}';`,
  )
  .replace(
    /export const VCC_REPO_URL = '[^']+';/,
    `export const VCC_REPO_URL = '${versionMeta.repository}';`,
  );
writeFileSync(versionTsPath, versionTs, 'utf8');

// 2. Always regenerate the zero-dependency PEG parser from grammar/gnd.peggy
buildGrammar();

// 3. Emit dist/ and zero-dependency skill scripts bundle
const files = collectSourceFiles(SRC_DIR);
emitTree(DIST_DIR, files);
emitTree(SKILL_SCRIPTS_DIR, files);

// 4. Emit stable skill CLI entrypoint & synced version manifest
const wrapperPath = join(SKILL_SCRIPTS_DIR, 'vcc.mjs');
writeFileSync(
  wrapperPath,
  "#!/usr/bin/env node\nimport { runCli } from './cli.mjs';\nrunCli(process.argv.slice(2)).then((code) => {\n  process.exitCode = code;\n});\n",
  'utf8',
);
chmodSync(wrapperPath, 0o755);
copyFileSync(versionJsonPath, join(SKILL_SCRIPTS_DIR, 'version.json'));

// 5. Sync authoritative GND/VCC references into the skill bundle
mkdirSync(SKILL_REFS_DIR, { recursive: true });
copyFileSync(join(ROOT, 'docs', 'gnd-spec.md'), join(SKILL_REFS_DIR, 'gnd-spec.md'));
copyFileSync(
  join(ROOT, 'docs', 'vcc-graph-and-compiler.md'),
  join(SKILL_REFS_DIR, 'vcc-graph-and-compiler.md'),
);
copyFileSync(
  join(ROOT, 'docs', 'incremental-build-and-audit.md'),
  join(SKILL_REFS_DIR, 'incremental-build-and-audit.md'),
);

console.log(`Built grammar + ${files.length} files to dist/ and skills/vcc/scripts/.`);
