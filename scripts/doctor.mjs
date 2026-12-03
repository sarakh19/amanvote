#!/usr/bin/env node
// npm run doctor — read-only health check of the local environment. Never prints secret values.
import { existsSync } from 'node:fs';
import { createServer } from 'node:net';
import { join } from 'node:path';
import {
  BACKEND,
  EXPECTED_ORIGIN,
  FRONTEND,
  PRISMA_PLACEHOLDER_ENV,
  ROOT,
  npmVersion,
  parseEnvFile,
  pinnedVersions,
  readJson,
  report,
  run,
} from './lib.mjs';

let failures = 0;
let warnings = 0;
const pass = (m) => report('PASS', m);
const warn = (m) => (warnings++, report('WARN', m));
const fail = (m) => (failures++, report('FAIL', m));

console.log('AmanVote doctor\n');

// --- Git --------------------------------------------------------------------
const gitVersion = run('git', ['--version'], { capture: true });
if (!gitVersion.ok) {
  fail('git not found');
} else {
  pass(gitVersion.stdout);
  const inside = run('git', ['rev-parse', '--is-inside-work-tree'], { capture: true });
  if (!inside.ok) {
    fail('not inside a git repository');
  } else {
    const origin = run('git', ['remote', 'get-url', 'origin'], { capture: true });
    if (!origin.ok) fail('git remote "origin" is not configured');
    else if (!origin.stdout.replace(/\.git$/, '').includes(EXPECTED_ORIGIN)) fail(`origin points elsewhere (${origin.stdout})`);
    else pass(`origin ${origin.stdout}`);
    const branch = run('git', ['branch', '--show-current'], { capture: true });
    const name = branch.stdout || '(detached HEAD)';
    if (name === 'main') warn('on main — work on your assigned feature branch; never commit directly to main');
    else pass(`branch ${name}`);
    const status = run('git', ['status', '--porcelain'], { capture: true });
    const changed = status.stdout ? status.stdout.split('\n').length : 0;
    if (changed) warn(`${changed} uncommitted change(s)`);
    else pass('working tree clean');
  }
}

// --- Toolchain ---------------------------------------------------------------
const pins = pinnedVersions();
const nodeV = process.versions.node;
const npmV = npmVersion();
nodeV === pins.node ? pass(`Node ${nodeV}`) : fail(`Node ${nodeV} (required ${pins.node}, see .nvmrc)`);
npmV === pins.npm ? pass(`npm ${npmV}`) : fail(`npm ${npmV ?? 'not found'} (required ${pins.npm})`);

// --- Dependencies -------------------------------------------------------------
for (const [label, dir] of [
  ['backend', BACKEND],
  ['frontend', FRONTEND],
]) {
  if (!existsSync(join(dir, 'package-lock.json'))) fail(`${label}/package-lock.json missing`);
  if (!existsSync(join(dir, 'node_modules'))) {
    fail(`${label}/node_modules missing — run npm run setup`);
    continue;
  }
  const manifest = readJson(join(dir, 'package.json'));
  const declared = { ...manifest.dependencies, ...manifest.devDependencies };
  const mismatched = [];
  for (const [pkg, wanted] of Object.entries(declared)) {
    if (!/^\d+\.\d+\.\d+$/.test(wanted)) mismatched.push(`${pkg} is not an exact pin (${wanted})`);
    const installedPath = join(dir, 'node_modules', pkg, 'package.json');
    if (!existsSync(installedPath)) mismatched.push(`${pkg} not installed`);
    else if (readJson(installedPath).version !== wanted) mismatched.push(`${pkg} ${readJson(installedPath).version} ≠ ${wanted}`);
  }
  mismatched.length
    ? fail(`${label} dependencies: ${mismatched.join('; ')} — run npm run setup`)
    : pass(`${label} dependencies match exact pins (${Object.keys(declared).length})`);
}

// --- Environment files (names only, never values) ------------------------------
const backendRequired = ['PORT', 'NODE_ENV', 'JWT_SECRET', 'OTP_SECRET', 'FRONTEND_URL', 'SMS_PROVIDER'];
const backendEnvPath = join(BACKEND, '.env');
if (!existsSync(backendEnvPath)) {
  fail('backend/.env missing — run npm run setup');
} else {
  const env = parseEnvFile(backendEnvPath);
  const missing = backendRequired.filter((k) => !env[k]);
  missing.length ? fail(`backend/.env empty keys: ${missing.join(', ')}`) : pass('backend/.env required keys present');
  for (const k of ['DATABASE_URL', 'DIRECT_URL']) if (!env[k]) warn(`backend/.env ${k} is empty (needed for database work)`);
  if (env.SMS_PROVIDER && env.SMS_PROVIDER !== 'mock') warn(`SMS_PROVIDER=${env.SMS_PROVIDER} — real SMS may be sent`);
  for (const k of ['JWT_SECRET', 'OTP_SECRET']) if (env[k] && env[k].length < 32) fail(`backend/.env ${k} shorter than 32 chars`);
}
const frontendEnvPath = join(FRONTEND, '.env');
if (!existsSync(frontendEnvPath)) fail('frontend/.env missing — run npm run setup');
else {
  const env = parseEnvFile(frontendEnvPath);
  env.VITE_API_URL ? pass('frontend/.env VITE_API_URL present') : fail('frontend/.env VITE_API_URL empty');
  const suspicious = Object.keys(env).filter((k) => k.startsWith('VITE_') && /SECRET|TOKEN|PASSWORD|KEY/i.test(k));
  if (suspicious.length) fail(`frontend/.env exposes secret-like VITE_ variables: ${suspicious.join(', ')}`);
}

// Real env files must never be tracked.
const tracked = run('git', ['ls-files', '--', '*.env', '**/.env', '.env.*', '**/.env.*'], { capture: true });
const trackedEnv = tracked.stdout.split('\n').filter((f) => f && !f.endsWith('.env.example'));
trackedEnv.length ? fail(`env files tracked by git: ${trackedEnv.join(', ')}`) : pass('no real env files tracked by git');

// --- Ports --------------------------------------------------------------------
function portFree(port) {
  return new Promise((resolve) => {
    const server = createServer()
      .once('error', () => resolve(false))
      .once('listening', () => server.close(() => resolve(true)))
      .listen(port, '0.0.0.0');
  });
}
for (const [port, who] of [
  [5173, 'frontend'],
  [5000, 'backend'],
]) {
  (await portFree(port)) ? pass(`port ${port} (${who}) free`) : warn(`port ${port} (${who}) in use — already running?`);
}

// --- Prisma schema ------------------------------------------------------------
if (existsSync(join(BACKEND, 'node_modules', 'prisma'))) {
  const hasDbUrl = Boolean(parseEnvFile(backendEnvPath).DATABASE_URL);
  const validate = run('npx', ['--no-install', 'prisma', 'validate'], {
    cwd: BACKEND,
    capture: true,
    env: hasDbUrl ? {} : PRISMA_PLACEHOLDER_ENV,
  });
  validate.ok ? pass('prisma schema valid') : fail('prisma validate failed — run npm run db:validate for details');
  existsSync(join(BACKEND, 'node_modules', '.prisma', 'client', 'index.js'))
    ? pass('Prisma client generated')
    : fail('Prisma client not generated — run npm run db:generate');
} else {
  fail('prisma CLI not installed — run npm run setup');
}

console.log(`\n${failures} failure(s), ${warnings} warning(s). Root: ${ROOT}`);
process.exit(failures ? 1 : 0);
