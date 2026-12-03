// Shared helpers for AmanVote scripts. Node built-ins only (no dependencies).
import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

export const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
export const FRONTEND = join(ROOT, 'frontend');
export const BACKEND = join(ROOT, 'backend');
export const IS_WINDOWS = process.platform === 'win32';
export const EXPECTED_ORIGIN = 'github.com/sarakh19/amanvote';

export function readJson(path) {
  return JSON.parse(readFileSync(path, 'utf8'));
}

export function pinnedVersions() {
  const node = readFileSync(join(ROOT, '.nvmrc'), 'utf8').trim();
  const npm = readJson(join(ROOT, 'package.json')).packageManager.replace(/^npm@/, '');
  return { node, npm };
}

/** Runs a command with fixed arguments. On Windows npm is a .cmd shim, which requires a shell. */
export function run(command, args, options = {}) {
  const result = spawnSync(command, args, {
    cwd: options.cwd ?? ROOT,
    stdio: options.capture ? ['ignore', 'pipe', 'pipe'] : 'inherit',
    encoding: 'utf8',
    shell: IS_WINDOWS && (command === 'npm' || command === 'npx'),
    env: { ...process.env, ...(options.env ?? {}) },
  });
  return {
    ok: result.status === 0,
    status: result.status,
    stdout: (result.stdout ?? '').trim(),
    stderr: (result.stderr ?? '').trim(),
    error: result.error,
  };
}

export function npmVersion() {
  const r = run('npm', ['--version'], { capture: true });
  return r.ok ? r.stdout : null;
}

/** Parses KEY=VALUE lines. Values are returned to callers but must never be printed. */
export function parseEnvFile(path) {
  const out = {};
  if (!existsSync(path)) return out;
  for (const line of readFileSync(path, 'utf8').split(/\r?\n/)) {
    const match = /^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)\s*$/.exec(line);
    if (match) out[match[1]] = match[2].replace(/^(['"])(.*)\1$/, '$2');
  }
  return out;
}

const COLORS = { PASS: '\x1b[32m', WARN: '\x1b[33m', FAIL: '\x1b[31m', INFO: '\x1b[36m' };
export function report(level, message) {
  const color = process.stdout.isTTY ? COLORS[level] ?? '' : '';
  const reset = color ? '\x1b[0m' : '';
  console.log(`${color}[${level}]${reset} ${message}`);
}

/** Placeholder used only so `prisma validate/generate` can resolve env() without a real database. */
export const PRISMA_PLACEHOLDER_ENV = {
  DATABASE_URL: 'postgresql://placeholder:placeholder@localhost:5432/placeholder',
  DIRECT_URL: 'postgresql://placeholder:placeholder@localhost:5432/placeholder',
};
