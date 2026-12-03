#!/usr/bin/env node
// npm run setup — verify toolchain, install exact dependencies, create missing env files, generate Prisma client.
// Never runs migrations, never overwrites env files, never prints secret values.
import { randomBytes } from 'node:crypto';
import { copyFileSync, existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  BACKEND,
  FRONTEND,
  PRISMA_PLACEHOLDER_ENV,
  npmVersion,
  parseEnvFile,
  pinnedVersions,
  report,
  run,
} from './lib.mjs';

const pins = pinnedVersions();
const actualNode = process.versions.node;
const actualNpm = npmVersion();
const allowMismatch = process.env.AMANVOTE_ALLOW_VERSION_MISMATCH === '1';

let versionProblem = false;
if (actualNode !== pins.node) {
  versionProblem = true;
  report(allowMismatch ? 'WARN' : 'FAIL', `Node ${actualNode} found, ${pins.node} required (see .nvmrc).`);
}
if (actualNpm !== pins.npm) {
  versionProblem = true;
  report(allowMismatch ? 'WARN' : 'FAIL', `npm ${actualNpm ?? 'not found'} found, ${pins.npm} required.`);
}
if (versionProblem && !allowMismatch) {
  console.log('Install the pinned toolchain (e.g. `nvm install` / `fnm use` / `volta install node@' + pins.node + '`), then rerun.');
  console.log('Unsupported override for local experiments only: AMANVOTE_ALLOW_VERSION_MISMATCH=1 npm run setup');
  process.exit(1);
}
if (!versionProblem) report('PASS', `Node ${actualNode} / npm ${actualNpm}`);

// engine-strict would reject a mismatched toolchain; the explicit override relaxes it for this run only.
const installEnv = allowMismatch ? { npm_config_engine_strict: 'false' } : {};

for (const [label, dir] of [
  ['backend', BACKEND],
  ['frontend', FRONTEND],
]) {
  if (!existsSync(join(dir, 'package-lock.json'))) {
    report('FAIL', `${label}/package-lock.json missing — lockfiles are committed; ask the integration lead.`);
    process.exit(1);
  }
  report('INFO', `npm ci (${label}) …`);
  const result = run('npm', ['ci', '--no-audit'], { cwd: dir, env: installEnv });
  if (!result.ok) {
    report('FAIL', `npm ci failed in ${label}`);
    process.exit(1);
  }
  report('PASS', `${label} dependencies installed from lockfile`);
}

function ensureEnvFile(dir, label, generateSecrets) {
  const target = join(dir, '.env');
  const example = join(dir, '.env.example');
  if (existsSync(target)) {
    report('PASS', `${label}/.env exists (left untouched)`);
    return;
  }
  copyFileSync(example, target);
  if (generateSecrets) {
    let content = readFileSync(target, 'utf8');
    for (const key of ['JWT_SECRET', 'OTP_SECRET']) {
      content = content.replace(
        new RegExp(`^${key}=[ \t]*$`, 'm'),
        `${key}=${randomBytes(48).toString('base64url')}`,
      );
    }
    writeFileSync(target, content);
  }
  report('PASS', `${label}/.env created from .env.example${generateSecrets ? ' (local random secrets generated)' : ''}`);
}

ensureEnvFile(BACKEND, 'backend', true);
ensureEnvFile(FRONTEND, 'frontend', false);

const backendEnv = parseEnvFile(join(BACKEND, '.env'));
const prismaEnv = backendEnv.DATABASE_URL ? {} : PRISMA_PLACEHOLDER_ENV;
const generated = run('npm', ['run', 'db:generate'], { cwd: BACKEND, env: prismaEnv });
if (!generated.ok) {
  report('FAIL', 'prisma generate failed');
  process.exit(1);
}
report('PASS', 'Prisma client generated (no migrations were run)');
if (!backendEnv.DATABASE_URL) {
  report('WARN', 'backend/.env DATABASE_URL is empty — fill it with your Neon *development branch* URL before DB work.');
}
console.log('\nSetup complete. Next: npm run doctor, then npm run dev');
