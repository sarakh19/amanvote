#!/usr/bin/env node
// npm run check:contracts — validates machine-readable contracts and reports ACTUAL implementation coverage.
// Fails (exit 1) on contract inconsistencies; coverage is informational and never inflated.
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join, relative } from 'node:path';
import { BACKEND, FRONTEND, ROOT, report } from './lib.mjs';

const OPENAPI_PATH = join(ROOT, 'docs', 'openapi.yaml');
const PRISMA_PATH = join(BACKEND, 'prisma', 'schema.prisma');
const BACKEND_ERRORS_PATH = join(BACKEND, 'src', 'utils', 'errorCodes.ts');
const FRONTEND_TYPES_PATH = join(FRONTEND, 'src', 'types', 'api.ts');
const BACKEND_ROUTES_DIR = join(BACKEND, 'src', 'routes');

// Mirror of docs/AMANVOTE_MASTER.md "API contract" (paths relative to /api).
const REQUIRED_OPERATIONS = [
  'GET /health',
  'POST /auth/login',
  'POST /auth/verify-otp',
  'POST /auth/resend-otp',
  'GET /auth/me',
  'GET /super-admin/dashboard',
  'GET /super-admin/organizations',
  'POST /super-admin/organizations',
  'PATCH /super-admin/organizations/{id}',
  'POST /super-admin/organizations/{id}/admins',
  'GET /admin/dashboard',
  'GET /admin/elections',
  'POST /admin/elections',
  'PATCH /admin/elections/{id}',
  'GET /admin/elections/{id}/candidates',
  'POST /admin/elections/{id}/candidates',
  'PATCH /admin/candidates/{id}',
  'DELETE /admin/candidates/{id}',
  'GET /admin/elections/{id}/voters',
  'POST /admin/elections/{id}/voters/import',
  'POST /admin/elections/{id}/voters/send-credentials',
  'POST /admin/voters/{id}/reset-password',
  'GET /admin/elections/{id}/export/all',
  'GET /admin/elections/{id}/export/voted',
  'GET /admin/elections/{id}/export/not-voted',
  'GET /admin/elections/{id}/results',
  'GET /elections/current',
  'GET /elections/{id}/candidates',
  'GET /elections/{id}/vote/status',
  'POST /elections/{id}/vote',
  'GET /elections/{id}/results',
];

// Mirror of docs/AMANVOTE_MASTER.md "Database contract".
const REQUIRED_MODEL_FIELDS = {
  Organization: ['id', 'name', 'type', 'billingModel', 'status', 'createdAt', 'updatedAt'],
  User: ['id', 'organizationId', 'fullName', 'username', 'nationalId', 'phoneNumber', 'passwordHash', 'role', 'isActive', 'tokenVersion', 'createdAt', 'updatedAt'],
  Election: ['id', 'organizationId', 'title', 'startAt', 'endAt', 'timezone', 'createdAt', 'updatedAt'],
  Candidate: ['id', 'organizationId', 'electionId', 'fullName', 'description', 'photoUrl'],
  VoterParticipation: ['id', 'organizationId', 'electionId', 'userId', 'hasVoted'],
  Ballot: ['id', 'organizationId', 'electionId', 'candidateId'],
  OtpChallenge: ['id', 'userId', 'codeHash', 'expiresAt', 'attempts', 'consumedAt', 'invalidatedAt', 'createdAt'],
  AuditLog: ['id', 'actorId', 'organizationId', 'action', 'createdAt'],
  SmsDelivery: ['id', 'userId', 'purpose', 'status', 'providerMessageId', 'createdAt'],
};
const SHARED_ENUMS = ['Role', 'OrganizationType', 'BillingModel', 'OrganizationStatus'];
const FRONTEND_ENUM_CONSTS = {
  Role: 'ROLES',
  OrganizationType: 'ORGANIZATION_TYPES',
  BillingModel: 'BILLING_MODELS',
  OrganizationStatus: 'ORGANIZATION_STATUSES',
  ElectionStatus: 'ELECTION_STATUSES',
  ErrorCode: 'ERROR_CODES',
};
const KNOWN_ROLES = new Set(['PUBLIC', 'SUPER_ADMIN', 'ADMIN', 'VOTER']);
const HTTP_METHODS = ['get', 'post', 'put', 'patch', 'delete'];

let failures = 0;
const fail = (m) => (failures++, report('FAIL', m));
const pass = (m) => report('PASS', m);
const sameSet = (a, b) => a.length === b.length && [...a].sort().join() === [...b].sort().join();
const fmt = (list) => `[${list.join(', ')}]`;

// --- 1. OpenAPI structural validation -------------------------------------------
const requireFromBackend = createRequire(join(BACKEND, 'package.json'));
let SwaggerParser;
try {
  SwaggerParser = requireFromBackend('@apidevtools/swagger-parser');
} catch {
  report('FAIL', '@apidevtools/swagger-parser not installed in backend — run npm run setup');
  process.exit(1);
}

const raw = await SwaggerParser.parse(OPENAPI_PATH);
try {
  // validate() dereferences in place, so give it its own copy.
  await SwaggerParser.validate(structuredClone(raw));
  pass(`OpenAPI ${raw.openapi} document is valid (${relative(ROOT, OPENAPI_PATH)})`);
} catch (error) {
  fail(`OpenAPI validation: ${error.message}`);
}
if (raw.openapi !== '3.0.3') fail(`openapi must be 3.0.3 (found ${raw.openapi})`);

// --- 2. Operation completeness and per-operation rules -----------------------------
const operations = [];
for (const [path, item] of Object.entries(raw.paths ?? {})) {
  for (const method of HTTP_METHODS) {
    if (item[method]) operations.push({ key: `${method.toUpperCase()} ${path}`, path, method, op: item[method] });
  }
}
const declared = operations.map((o) => o.key);
const missing = REQUIRED_OPERATIONS.filter((k) => !declared.includes(k));
const extra = declared.filter((k) => !REQUIRED_OPERATIONS.includes(k));
missing.length ? fail(`operations missing from OpenAPI: ${fmt(missing)}`) : pass(`all ${REQUIRED_OPERATIONS.length} master-file operations declared`);
if (extra.length) fail(`operations not in master file (need approval): ${fmt(extra)}`);

const operationIds = new Set();
const opProblems = [];
for (const { key, op } of operations) {
  if (!op.operationId) opProblems.push(`${key}: no operationId`);
  else if (operationIds.has(op.operationId)) opProblems.push(`${key}: duplicate operationId ${op.operationId}`);
  operationIds.add(op.operationId);

  const roles = op['x-roles'];
  if (!Array.isArray(roles) || roles.length === 0) opProblems.push(`${key}: x-roles missing`);
  else if (roles.some((r) => !KNOWN_ROLES.has(r))) opProblems.push(`${key}: unknown role in ${fmt(roles)}`);
  const isPublic = Array.isArray(roles) && roles.includes('PUBLIC');
  const explicitlyUnsecured = Array.isArray(op.security) && op.security.length === 0;
  if (isPublic !== explicitlyUnsecured) opProblems.push(`${key}: PUBLIC role must match security: []`);

  const codes = Object.keys(op.responses ?? {});
  if (!codes.some((c) => /^2\d\d$/.test(c))) opProblems.push(`${key}: no 2xx response`);
  if (key !== 'GET /health') {
    if (!codes.includes('500')) opProblems.push(`${key}: no 500 response`);
    if (!isPublic && !codes.includes('401')) opProblems.push(`${key}: authenticated operation without 401`);
    if (!isPublic && !codes.includes('403')) opProblems.push(`${key}: authenticated operation without 403`);
  }
  if (op.requestBody && !codes.includes('400') && !key.endsWith('/send-credentials')) {
    opProblems.push(`${key}: has a request body but no 400 response`);
  }
}
opProblems.length ? opProblems.forEach(fail) : pass(`${operations.length} operations have operationId, roles, security and status codes`);

// Super admin must never reach election data.
const superAdminLeaks = operations.filter(
  ({ path, op }) => op['x-roles']?.includes('SUPER_ADMIN') && /elections|candidates|voters|results|vote/.test(path),
);
superAdminLeaks.length
  ? fail(`SUPER_ADMIN granted election-data operations: ${fmt(superAdminLeaks.map((o) => o.key))}`)
  : pass('SUPER_ADMIN has no election/candidate/voter/result operations');

const pending = operations.filter(({ op }) => op['x-pending-approval']).map((o) => o.key);
if (pending.length) report('WARN', `${pending.length} operation(s) still x-pending-approval: ${fmt(pending)}`);

// --- 3. Enum and error-code consistency ---------------------------------------
const schemas = raw.components?.schemas ?? {};
const prismaSource = readFileSync(PRISMA_PATH, 'utf8');
const frontendSource = readFileSync(FRONTEND_TYPES_PATH, 'utf8');
const backendErrorsSource = readFileSync(BACKEND_ERRORS_PATH, 'utf8');

function prismaEnum(name) {
  const match = new RegExp(`enum\\s+${name}\\s*\\{([^}]*)\\}`).exec(prismaSource);
  return match ? match[1].split(/\s+/).filter((t) => t && !t.startsWith('//')) : null;
}
function tsConstArray(source, constName) {
  const match = new RegExp(`export const ${constName}\\s*=\\s*\\[([^\\]]*)\\]`).exec(source);
  return match ? [...match[1].matchAll(/'([A-Z_]+)'/g)].map((m) => m[1]) : null;
}

for (const name of [...SHARED_ENUMS, 'ElectionStatus', 'ErrorCode']) {
  const api = schemas[name]?.enum;
  if (!api) {
    fail(`OpenAPI schema ${name} missing`);
    continue;
  }
  const fe = tsConstArray(frontendSource, FRONTEND_ENUM_CONSTS[name]);
  if (!fe || !sameSet(api, fe)) fail(`${name}: OpenAPI ${fmt(api)} ≠ frontend ${fe ? fmt(fe) : '(missing)'}`);
  if (SHARED_ENUMS.includes(name)) {
    const db = prismaEnum(name);
    if (!db || !sameSet(api, db)) fail(`${name}: OpenAPI ${fmt(api)} ≠ Prisma ${db ? fmt(db) : '(missing)'}`);
  }
  if (name === 'ErrorCode') {
    const be = tsConstArray(backendErrorsSource, 'ERROR_CODES');
    if (!be || !sameSet(api, be)) fail(`ErrorCode: OpenAPI ${fmt(api)} ≠ backend ${be ? fmt(be) : '(missing)'}`);
  }
}
if (prismaEnum('ElectionStatus')) fail('ElectionStatus must be derived from server time, not stored in Prisma');
pass('enum/error-code check complete (OpenAPI ↔ Prisma ↔ backend ↔ frontend)');

// --- 4. Database contract -------------------------------------------------------
function prismaModel(name) {
  const match = new RegExp(`model\\s+${name}\\s*\\{([\\s\\S]*?)\\n\\}`).exec(prismaSource);
  if (!match) return null;
  const fields = new Map();
  for (const line of match[1].split('\n')) {
    const m = /^\s*([a-zA-Z][a-zA-Z0-9]*)\s+([A-Za-z]+)(\[\])?(\?)?/.exec(line);
    if (m && !line.trim().startsWith('//') && !line.trim().startsWith('@@')) fields.set(m[1], { type: m[2], list: Boolean(m[3]) });
  }
  return { body: match[1], fields };
}
let dbProblems = 0;
for (const [model, required] of Object.entries(REQUIRED_MODEL_FIELDS)) {
  const parsed = prismaModel(model);
  if (!parsed) {
    fail(`Prisma model ${model} missing`);
    dbProblems++;
    continue;
  }
  const absent = required.filter((f) => !parsed.fields.has(f));
  if (absent.length) {
    fail(`Prisma ${model} missing fields ${fmt(absent)}`);
    dbProblems++;
  }
  if (parsed.fields.get('id') && !/id\s+String\s+@id[^\n]*@db\.Uuid/.test(parsed.body)) {
    fail(`Prisma ${model}.id must be a UUID`);
    dbProblems++;
  }
}
const ballot = prismaModel('Ballot');
if (ballot) {
  const forbidden = [...ballot.fields.keys()].filter((f) => /user|voter|createdAt|updatedAt|time/i.test(f));
  if (forbidden.length) {
    fail(`Ballot must not carry voter identifiers or timestamps: ${fmt(forbidden)}`);
    dbProblems++;
  }
}
const user = prismaModel('User');
if (user && [...user.fields.values()].some((f) => f.type === 'Ballot')) {
  fail('User must not have a relation to Ballot');
  dbProblems++;
}
if (!/@@unique\(\[electionId, userId\]\)/.test(prismaModel('VoterParticipation')?.body ?? '')) {
  fail('VoterParticipation needs @@unique([electionId, userId])');
  dbProblems++;
}
if (!dbProblems) pass(`Prisma models match the database contract (${Object.keys(REQUIRED_MODEL_FIELDS).length} models)`);

// --- 5. Actual implementation coverage (informational) -----------------------------
function listFiles(dir) {
  if (!existsSync(dir)) return [];
  return readdirSync(dir).flatMap((entry) => {
    const full = join(dir, entry);
    return statSync(full).isDirectory() ? listFiles(full) : full.endsWith('.ts') ? [full] : [];
  });
}
// Convention (documented in master file): feature routers declare full paths relative to /api.
const implemented = new Set();
for (const file of listFiles(BACKEND_ROUTES_DIR)) {
  const source = readFileSync(file, 'utf8');
  for (const m of source.matchAll(/\.(get|post|put|patch|delete)\(\s*['"`](\/[^'"`]*)['"`]/g)) {
    implemented.add(`${m[1].toUpperCase()} ${m[2].replace(/:([A-Za-z]+)/g, '{$1}')}`);
  }
}
const covered = REQUIRED_OPERATIONS.filter((k) => implemented.has(k));
const undocumented = [...implemented].filter((k) => !REQUIRED_OPERATIONS.includes(k));
report('INFO', `backend route coverage: ${covered.length}/${REQUIRED_OPERATIONS.length} operations registered (${fmt(covered)})`);
report('INFO', 'coverage = route registered in backend/src/routes; it does NOT mean behaviour is complete or tested');
if (undocumented.length) fail(`backend routes not in the contract: ${fmt(undocumented)}`);

console.log(`\n${failures} contract failure(s).`);
process.exit(failures ? 1 : 0);
