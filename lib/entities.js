// Entity API (list / filter / get / create / update…) on top of Supabase.
// Shared by the browser client (RLS, user session) and the server (service role).
//
//   Entity.list(sort?, limit?, skip?)
//   Entity.filter(query, sort?, limit?, skip?)
//   Entity.get(id)
//   Entity.create(data) / bulkCreate(rows)
//   Entity.update(id, data) / bulkUpdate([{id, ...}]) / updateMany(query, {$set})
//   Entity.delete(id)
//
// Fields that are not real columns are kept in the `extra` jsonb column and
// merged back into the row on read, so records read as one flat object.

import { SCHEMA } from './schema.js';

const PAGE = 1000;

export class EntityError extends Error {
  constructor(message, status = 400, data) {
    super(message);
    this.status = status;
    this.data = data || { error: message };
    this.response = { status, data: this.data };
  }
}

function fail(error, fallbackStatus = 400) {
  const status = error?.code === 'PGRST116' ? 404 : (error?.status || fallbackStatus);
  const message = error?.message || 'Database error';
  throw new EntityError(message, status, { error: message, code: error?.code });
}

function toRow(def, rec) {
  if (!rec) return rec;
  const { extra, ...rest } = rec;
  return { ...(extra || {}), ...rest };
}

function fromData(def, data, { forInsert = false, existingExtra } = {}) {
  const row = {};
  const extra = { ...(existingExtra || {}) };
  let hasExtra = false;
  for (const [k, v] of Object.entries(data || {})) {
    if (v === undefined) continue;
    if (k === 'extra') continue;
    if (def.columns.includes(k)) {
      if (!forInsert && (k === 'id' || k === 'created_date' || k === 'created_by' || k === 'created_by_id')) continue;
      row[k] = v;
    } else {
      extra[k] = v;
      hasExtra = true;
    }
  }
  if (hasExtra || forInsert) row.extra = extra;
  return { row, hasExtra };
}

function colRef(def, field) {
  return def.columns.includes(field) ? field : `extra->>${field}`;
}

function scalar(v) {
  if (v instanceof Date) return v.toISOString();
  return v;
}

function listLiteral(values) {
  return `(${values.map((v) => `"${String(scalar(v)).replace(/"/g, '\\"')}"`).join(',')})`;
}

// Translate a Mongo-style condition on one field into a PostgREST filter string.
function condToFilters(def, field, cond) {
  const col = colRef(def, field);
  const isJsonbArray = def.jsonb.includes(field);
  if (cond === null) return [`${col}.is.null`];
  if (typeof cond !== 'object' || cond instanceof Date || Array.isArray(cond)) {
    if (Array.isArray(cond)) return [`${col}.cs.${JSON.stringify(cond)}`];
    if (isJsonbArray) return [`${col}.cs.${JSON.stringify([cond])}`];
    if (typeof cond === 'boolean') return [`${col}.is.${cond}`];
    return [`${col}.eq.${scalar(cond)}`];
  }
  const out = [];
  for (const [op, v] of Object.entries(cond)) {
    switch (op) {
      case '$eq': out.push(...condToFilters(def, field, v)); break;
      case '$ne': out.push(v === null ? `${col}.not.is.null` : (typeof v === 'boolean' ? `${col}.not.is.${v}` : `or(${col}.neq.${scalar(v)},${col}.is.null)`)); break;
      case '$in':
        if (isJsonbArray) out.push((v || []).length ? `or(${v.map((x) => `${col}.cs.${JSON.stringify([x])}`).join(',')})` : `id.is.null`);
        else out.push((v || []).length ? `${col}.in.${listLiteral(v)}` : `id.is.null`);
        break;
      case '$nin': if ((v || []).length) out.push(`${col}.not.in.${listLiteral(v)}`); break;
      case '$gt': out.push(`${col}.gt.${scalar(v)}`); break;
      case '$gte': out.push(`${col}.gte.${scalar(v)}`); break;
      case '$lt': out.push(`${col}.lt.${scalar(v)}`); break;
      case '$lte': out.push(`${col}.lte.${scalar(v)}`); break;
      case '$exists': out.push(v ? `${col}.not.is.null` : `${col}.is.null`); break;
      case '$regex': out.push(`${col}.ilike.*${String(v).replace(/[\^$]/g, '')}*`); break;
      default: throw new EntityError(`Unsupported query operator ${op}`);
    }
  }
  return out;
}

function queryToFilters(def, query) {
  const parts = [];
  for (const [k, v] of Object.entries(query || {})) {
    if (k === '$or' || k === '$and') {
      const subs = v.map((q) => {
        const f = queryToFilters(def, q);
        return f.length === 1 ? f[0] : `and(${f.join(',')})`;
      });
      parts.push(k === '$or' ? `or(${subs.join(',')})` : `and(${subs.join(',')})`);
    } else {
      parts.push(...condToFilters(def, k, v));
    }
  }
  return parts;
}

// PostgREST filter strings → builder calls. Top-level entries are ANDed.
function applyFilters(builder, filters) {
  for (const f of filters) {
    if (f.startsWith('or(')) builder = builder.or(f.slice(3, -1));
    else if (f.startsWith('and(')) builder = builder.or(`and(${f.slice(4, -1)})`);
    else {
      const m = f.match(/^(.+?)\.(not\.)?(eq|neq|gt|gte|lt|lte|is|in|cs|ov|ilike)\.(.*)$/s);
      if (!m) throw new EntityError(`Bad filter ${f}`);
      const [, col, not, op, val] = m;
      builder = not ? builder.not(col, op, val) : builder.filter(col, op, val);
    }
  }
  return builder;
}

function applySort(builder, def, sort) {
  if (!sort) return builder;
  const desc = sort.startsWith('-');
  const field = sort.replace(/^[-+]/, '');
  const col = def.columns.includes(field) ? field : `extra->>${field}`;
  return builder.order(col, { ascending: !desc, nullsFirst: false }).order('id', { ascending: !desc });
}

export function createEntities(supabase, { getActor, onAfterUpdate, browser = false } = {}) {
  const cache = {};

  function make(name) {
    const def = SCHEMA[name];
    if (!def) throw new EntityError(`Unknown entity ${name}`, 404);
    const table = () => supabase.from(def.table);
    // Some columns hold someone else's address, so the database refuses them to browsers.
    const shown = browser && def.hidden
      ? [...def.columns.filter((c) => !def.hidden.includes(c)), 'extra'].join(',') : '*';

    async function find(query, sort, limit, skip = 0) {
      const filters = queryToFilters(def, query);
      const want = limit == null ? Infinity : Number(limit);
      const out = [];
      let offset = Number(skip) || 0;
      while (out.length < want) {
        const take = Math.min(PAGE, want - out.length);
        let b = applySort(applyFilters(table().select(shown), filters), def, sort || '-created_date');
        const { data, error } = await b.range(offset, offset + take - 1);
        if (error) fail(error);
        out.push(...data.map((r) => toRow(def, r)));
        if (data.length < take) break;
        offset += take;
      }
      return out;
    }

    async function stampForInsert(data) {
      const actor = getActor ? await getActor() : null;
      const base = { ...data };
      if (actor?.email && base.created_by == null) base.created_by = actor.email;
      if (actor?.id && base.created_by_id == null) base.created_by_id = actor.id;
      return fromData(def, base, { forInsert: true }).row;
    }

    async function updateOne(id, data) {
      let { row, hasExtra } = fromData(def, data);
      let before = null;
      if (hasExtra || onAfterUpdate) {
        const { data: cur, error } = await table().select(shown).eq('id', id).single();
        if (error) fail(error);
        before = cur;
        if (hasExtra) row = fromData(def, data, { existingExtra: cur.extra }).row;
      }
      const { data: rec, error } = await table().update(row).eq('id', id).select(shown).single();
      if (error) fail(error);
      const after = toRow(def, rec);
      if (onAfterUpdate) await onAfterUpdate(name, toRow(def, before), after, data);
      return after;
    }

    return {
      list: (sort, limit, skip) => find({}, sort, limit, skip),
      filter: (query, sort, limit, skip) => find(query, sort, limit, skip),
      async get(id) {
        const { data, error } = await table().select(shown).eq('id', id).maybeSingle();
        if (error) fail(error);
        if (!data) throw new EntityError(`${name} not found`, 404);
        return toRow(def, data);
      },
      async create(data) {
        const row = await stampForInsert(data);
        const { data: rec, error } = await table().insert(row).select(shown).single();
        if (error) fail(error);
        return toRow(def, rec);
      },
      async bulkCreate(rows) {
        if (!rows?.length) return [];
        const prepared = await Promise.all(rows.map(stampForInsert));
        const { data, error } = await table().insert(prepared).select(shown);
        if (error) fail(error);
        return data.map((r) => toRow(def, r));
      },
      update: updateOne,
      async bulkUpdate(rows) {
        const out = [];
        for (const { id, ...rest } of rows || []) out.push(await updateOne(id, rest));
        return out;
      },
      async updateMany(query, update) {
        const patch = update?.$set || update || {};
        const rows = await find(query);
        for (const r of rows) await updateOne(r.id, patch);
        return { updated: rows.length };
      },
      async delete(id) {
        const { error } = await table().delete().eq('id', id);
        if (error) fail(error);
        return { id, deleted: true };
      },
      async deleteMany(query) {
        const rows = await find(query);
        // In batches, because the ids travel in the request's URL.
        for (let i = 0; i < rows.length; i += 100) {
          const { error } = await table().delete().in('id', rows.slice(i, i + 100).map((r) => r.id));
          if (error) fail(error);
        }
        return { deleted: rows.length };
      },
    };
  }

  return new Proxy({}, {
    get(_, name) {
      if (typeof name !== 'string' || name === 'then') return undefined;
      return cache[name] || (cache[name] = make(name));
    },
  });
}

export { toRow, fromData };
