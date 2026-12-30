import { cpSync, existsSync, mkdirSync, rmSync } from 'node:fs';
import { homedir } from 'node:os';
import { join, resolve } from 'node:path';

const ROOT = resolve(import.meta.dirname, '..');
const SKILLS_SRC = join(ROOT, 'skills');
const SKILL_NAMES = ['vcc', 'vcc-build', 'vcc-log'] as const;

function resolveTargetDir(): string {
  const cliArg = process.argv[2]?.trim();
  const envDir = process.env.VCC_SKILLS_DIR?.trim();
  const raw = cliArg || envDir || join(homedir(), '.gemini', 'config', 'skills');
  if (raw.startsWith('~/')) {
    return join(homedir(), raw.slice(2));
  }
  return resolve(raw);
}

const targetDir = resolveTargetDir();
mkdirSync(targetDir, { recursive: true });

for (const name of SKILL_NAMES) {
  const src = join(SKILLS_SRC, name);
  if (!existsSync(src)) {
    throw new Error(`Missing source skill directory: ${src}`);
  }
  const dest = join(targetDir, name);
  // Remove existing symlink or stale directory before copying standalone files
  rmSync(dest, { recursive: true, force: true });
  cpSync(src, dest, { recursive: true });
}

console.log(`Synced ${SKILL_NAMES.join(', ')} to ${targetDir}`);
