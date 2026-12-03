/**
 * In-memory stand-in for PrismaClient used by the API tests. It implements only the query features
 * the backend uses (equality / in / lt / lte / gt / gte / not filters, nested relation select and
 * orderBy, increments, createMany, groupBy with _count) plus the database rules the backend relies
 * on: unique constraints (P2002) and the migration's triggers (voter-only participation, immutable
 * ballots, participant role lock). Interactive transactions run one at a time and roll back on error.
 * It is NOT a substitute for the database tests: isolation levels and real concurrency are not modelled.
 */
import { randomUUID } from 'node:crypto';
import { Prisma } from '@prisma/client';

type Row = Record<string, unknown>;
type Model =
  | 'organization'
  | 'user'
  | 'election'
  | 'candidate'
  | 'voterParticipation'
  | 'ballot'
  | 'otpChallenge'
  | 'auditLog'
  | 'smsDelivery';

interface Relation {
  target: Model;
  /** local field → target field */
  keys: [string, string][];
  many: boolean;
}

const RELATIONS: Partial<Record<Model, Record<string, Relation>>> = {
  user: {
    organization: { target: 'organization', keys: [['organizationId', 'id']], many: false },
  },
  election: {
    organization: { target: 'organization', keys: [['organizationId', 'id']], many: false },
  },
  voterParticipation: {
    user: { target: 'user', keys: [['userId', 'id']], many: false },
    election: { target: 'election', keys: [['electionId', 'id']], many: false },
  },
  otpChallenge: { user: { target: 'user', keys: [['userId', 'id']], many: false } },
  candidate: { election: { target: 'election', keys: [['electionId', 'id']], many: false } },
};

const UNIQUES: Partial<Record<Model, string[][]>> = {
  user: [['username'], ['organizationId', 'nationalId']],
  voterParticipation: [['electionId', 'userId']],
};

const DEFAULTS: Record<Model, () => Row> = {
  organization: () => ({ status: 'ACTIVE', createdAt: new Date(), updatedAt: new Date() }),
  user: () => ({
    organizationId: null,
    nationalId: null,
    phoneNumber: null,
    isActive: true,
    tokenVersion: 0,
    createdAt: new Date(),
    updatedAt: new Date(),
  }),
  election: () => ({ timezone: 'Asia/Riyadh', createdAt: new Date(), updatedAt: new Date() }),
  candidate: () => ({ photoUrl: null }),
  voterParticipation: () => ({ hasVoted: false }),
  ballot: () => ({}),
  otpChallenge: () => ({
    attempts: 0,
    consumedAt: null,
    invalidatedAt: null,
    createdAt: new Date(),
  }),
  auditLog: () => ({ actorId: null, organizationId: null, createdAt: new Date() }),
  smsDelivery: () => ({ providerMessageId: null, createdAt: new Date() }),
};

const MODELS = Object.keys(DEFAULTS) as Model[];

function dbError(message: string): Error {
  // Mirrors how a trigger RAISE reaches Prisma: not a known P-code.
  return new Prisma.PrismaClientUnknownRequestError(message, { clientVersion: 'fake' });
}

function compare(a: unknown, b: unknown): number {
  const x = a instanceof Date ? a.getTime() : a;
  const y = b instanceof Date ? b.getTime() : b;
  if (x === y) return 0;
  if (x === null || x === undefined) return -1;
  if (y === null || y === undefined) return 1;
  return (x as number) < (y as number) ? -1 : 1;
}

function same(a: unknown, b: unknown): boolean {
  return compare(a, b) === 0 && (a === null) === (b === null);
}

export class FakePrisma {
  tables = Object.fromEntries(MODELS.map((m) => [m, [] as Row[]])) as Record<Model, Row[]>;
  #lock: Promise<unknown> = Promise.resolve();

  constructor() {
    for (const model of MODELS) {
      (this as unknown as Record<string, unknown>)[model] = this.#delegate(model);
    }
  }

  reset(): void {
    for (const model of MODELS) this.tables[model] = [];
  }

  // --- matching -------------------------------------------------------------------------------
  #matches(model: Model, row: Row, where: Row | undefined): boolean {
    if (!where) return true;
    for (const [key, cond] of Object.entries(where)) {
      if (cond === undefined) continue;
      const relation = RELATIONS[model]?.[key];
      if (relation) {
        const related = this.#related(model, row, key);
        if (!related || !this.#matches(relation.target, related as Row, cond as Row)) return false;
        continue;
      }
      const value = row[key];
      if (cond !== null && typeof cond === 'object' && !(cond instanceof Date)) {
        const c = cond as Row;
        if ('in' in c && !(c.in as unknown[]).some((v) => same(v, value))) return false;
        if ('notIn' in c && (c.notIn as unknown[]).some((v) => same(v, value))) return false;
        if ('lt' in c && !(value !== null && compare(value, c.lt) < 0)) return false;
        if ('lte' in c && !(value !== null && compare(value, c.lte) <= 0)) return false;
        if ('gt' in c && !(value !== null && compare(value, c.gt) > 0)) return false;
        if ('gte' in c && !(value !== null && compare(value, c.gte) >= 0)) return false;
        if ('not' in c && same(value, c.not)) return false;
        if ('equals' in c && !same(value, c.equals)) return false;
        continue;
      }
      if (cond === null ? value !== null && value !== undefined : !same(value, cond)) return false;
    }
    return true;
  }

  #related(model: Model, row: Row, field: string): Row | Row[] | null {
    const relation = RELATIONS[model]?.[field];
    if (!relation) throw new Error(`fakePrisma: unknown relation ${model}.${field}`);
    const found = this.tables[relation.target].filter((target) =>
      relation.keys.every(([local, remote]) => same(row[local], target[remote])),
    );
    return relation.many ? found : (found[0] ?? null);
  }

  #project(model: Model, row: Row, select: Row | undefined): Row {
    if (!select) return structuredClone(row);
    const out: Row = {};
    for (const [key, spec] of Object.entries(select)) {
      if (!spec) continue;
      if (RELATIONS[model]?.[key]) {
        const related = this.#related(model, row, key);
        const target = RELATIONS[model]![key]!.target;
        const nested = typeof spec === 'object' ? (spec as Row).select : undefined;
        out[key] = Array.isArray(related)
          ? related.map((r) => this.#project(target, r, nested as Row))
          : related && this.#project(target, related, nested as Row);
      } else {
        out[key] = structuredClone(row[key]);
      }
    }
    return out;
  }

  #sortKey(model: Model, row: Row, order: Row): [unknown, string] {
    const [key, dir] = Object.entries(order)[0] as [string, unknown];
    if (typeof dir === 'object' && dir) {
      const related = this.#related(model, row, key) as Row | null;
      return related
        ? this.#sortKey(RELATIONS[model]![key]!.target, related, dir as Row)
        : [null, 'asc'];
    }
    return [row[key], dir as string];
  }

  #find(model: Model, args: Row = {}): Row[] {
    let rows = this.tables[model].filter((row) => this.#matches(model, row, args.where as Row));
    if (args.orderBy) {
      const orders = (Array.isArray(args.orderBy) ? args.orderBy : [args.orderBy]) as Row[];
      rows = [...rows].sort((a, b) => {
        for (const order of orders) {
          const [x, dir] = this.#sortKey(model, a, order);
          const [y] = this.#sortKey(model, b, order);
          const c = compare(x, y);
          if (c) return dir === 'desc' ? -c : c;
        }
        return 0;
      });
    }
    if (typeof args.skip === 'number') rows = rows.slice(args.skip);
    if (typeof args.take === 'number') rows = rows.slice(0, args.take);
    return rows;
  }

  // --- writes ---------------------------------------------------------------------------------
  #checkUnique(model: Model, candidate: Row, ignore?: Row): void {
    const rows = this.tables[model];
    if (rows.some((row) => row !== ignore && row.id === candidate.id)) this.#p2002(model, ['id']);
    for (const fields of UNIQUES[model] ?? []) {
      if (fields.some((f) => candidate[f] === null || candidate[f] === undefined)) continue;
      if (rows.some((row) => row !== ignore && fields.every((f) => same(row[f], candidate[f])))) {
        this.#p2002(model, fields);
      }
    }
  }

  #p2002(model: Model, fields: string[]): never {
    throw new Prisma.PrismaClientKnownRequestError(
      `Unique constraint failed on the fields: (${fields.join(',')})`,
      { code: 'P2002', clientVersion: 'fake', meta: { modelName: model, target: fields } },
    );
  }

  #beforeInsert(model: Model, row: Row): void {
    if (model === 'voterParticipation') {
      const user = this.tables.user.find((u) => u.id === row.userId);
      if (!user || user.role !== 'VOTER') {
        throw dbError('Only VOTER accounts can participate in elections');
      }
    }
    if (model === 'user') {
      const superAdmin = row.role === 'SUPER_ADMIN';
      if (superAdmin !== (row.organizationId === null || row.organizationId === undefined)) {
        throw dbError('User_role_organization_check');
      }
    }
  }

  #insert(model: Model, data: Row): Row {
    const row: Row = { id: randomUUID(), ...DEFAULTS[model](), ...structuredClone(data) };
    this.#beforeInsert(model, row);
    this.#checkUnique(model, row);
    this.tables[model].push(row);
    return row;
  }

  #apply(model: Model, row: Row, data: Row): void {
    if (model === 'ballot') throw dbError('Ballot rows are immutable');
    const next: Row = { ...row };
    for (const [key, value] of Object.entries(data)) {
      if (value === undefined) continue;
      if (value !== null && typeof value === 'object' && !(value instanceof Date)) {
        const op = value as Row;
        if ('increment' in op) next[key] = (next[key] as number) + (op.increment as number);
        else if ('decrement' in op) next[key] = (next[key] as number) - (op.decrement as number);
        else if ('set' in op) next[key] = op.set;
        continue;
      }
      next[key] = value;
    }
    if (
      model === 'user' &&
      row.role === 'VOTER' &&
      next.role !== 'VOTER' &&
      this.tables.voterParticipation.some((p) => p.userId === row.id)
    ) {
      throw dbError('Cannot change the role of a user who is on a participation list');
    }
    if (
      model === 'otpChallenge' &&
      ((next.attempts as number) < 0 || (next.attempts as number) > 2)
    ) {
      throw dbError('OtpChallenge_attempts_check');
    }
    if ('updatedAt' in row) next.updatedAt = new Date();
    this.#checkUnique(model, next, row);
    Object.assign(row, next);
  }

  #delegate(model: Model) {
    const one = (args: Row = {}) => {
      const row = this.#find(model, args)[0];
      return row ? this.#project(model, row, args.select as Row) : null;
    };
    const orThrow = (args: Row) => {
      const found = one(args);
      if (!found) {
        throw new Prisma.PrismaClientKnownRequestError('No record found', {
          code: 'P2025',
          clientVersion: 'fake',
        });
      }
      return found;
    };
    return {
      findUnique: async (args: Row) => one(args),
      findFirst: async (args: Row) => one(args),
      findUniqueOrThrow: async (args: Row) => orThrow(args),
      findFirstOrThrow: async (args: Row) => orThrow(args),
      findMany: async (args: Row = {}) =>
        this.#find(model, args).map((row) => this.#project(model, row, args.select as Row)),
      count: async (args: Row = {}) => this.#find(model, args).length,
      create: async (args: Row) =>
        this.#project(model, this.#insert(model, args.data as Row), args.select as Row),
      createMany: async (args: Row) => {
        const snapshot = structuredClone(this.tables[model]);
        try {
          for (const data of args.data as Row[]) this.#insert(model, data);
        } catch (error) {
          this.tables[model] = snapshot;
          throw error;
        }
        return { count: (args.data as Row[]).length };
      },
      update: async (args: Row) => {
        const row = this.#find(model, args)[0];
        if (!row) return orThrow(args);
        this.#apply(model, row, args.data as Row);
        return this.#project(model, row, args.select as Row);
      },
      updateMany: async (args: Row) => {
        const rows = this.#find(model, args);
        for (const row of rows) this.#apply(model, row, args.data as Row);
        return { count: rows.length };
      },
      deleteMany: async (args: Row = {}) => {
        if (model === 'ballot') throw dbError('Ballot rows are immutable');
        const rows = new Set(this.#find(model, args));
        if (model === 'candidate') {
          for (const row of rows) {
            if (this.tables.ballot.some((b) => b.candidateId === row.id)) {
              throw new Prisma.PrismaClientKnownRequestError('Foreign key constraint failed', {
                code: 'P2003',
                clientVersion: 'fake',
              });
            }
          }
        }
        this.tables[model] = this.tables[model].filter((row) => !rows.has(row));
        return { count: rows.size };
      },
      groupBy: async (args: Row) => {
        const by = args.by as string[];
        const groups = new Map<string, { key: Row; n: number }>();
        for (const row of this.#find(model, { where: args.where })) {
          const key = Object.fromEntries(by.map((f) => [f, row[f]]));
          const id = JSON.stringify(key);
          const group = groups.get(id) ?? { key, n: 0 };
          group.n++;
          groups.set(id, group);
        }
        return [...groups.values()].map(({ key, n }) => ({ ...key, _count: { _all: n } }));
      },
    };
  }

  async $transaction(arg: unknown, _options?: unknown): Promise<unknown> {
    if (Array.isArray(arg)) return this.#serial(async () => this.#atomic(() => Promise.all(arg)));
    return this.#serial(() => this.#atomic(() => (arg as (tx: this) => Promise<unknown>)(this)));
  }

  async #atomic<T>(run: () => Promise<T>): Promise<T> {
    const snapshot = structuredClone(this.tables);
    try {
      return await run();
    } catch (error) {
      this.tables = snapshot;
      throw error;
    }
  }

  #serial<T>(run: () => Promise<T>): Promise<T> {
    const result = this.#lock.then(run, run);
    this.#lock = result.catch(() => undefined);
    return result;
  }

  async $disconnect(): Promise<void> {}
  async $connect(): Promise<void> {}
}

export const fakePrisma = new FakePrisma();
