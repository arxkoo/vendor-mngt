import { Redis } from "@upstash/redis";
import type { CollectionKey, Rec, Settings } from "./schema";

// Vercel's Upstash integration sets KV_REST_API_URL / KV_REST_API_TOKEN.
// A direct Upstash setup uses UPSTASH_REDIS_REST_URL / UPSTASH_REDIS_REST_TOKEN.
const url = process.env.KV_REST_API_URL || process.env.UPSTASH_REDIS_REST_URL;
const token = process.env.KV_REST_API_TOKEN || process.env.UPSTASH_REDIS_REST_TOKEN;

const PREFIX = process.env.DATA_PREFIX || "office";

const redis = url && token ? new Redis({ url, token }) : null;

// Local fallback so `npm run dev` works without a database (data is lost on restart).
type Mem = { hashes: Map<string, Map<string, string>>; strings: Map<string, string> };
const g = globalThis as unknown as { __officeMem?: Mem };
const mem: Mem = g.__officeMem ?? (g.__officeMem = { hashes: new Map(), strings: new Map() });

export const usingMemory = !redis;

function hashKey(c: CollectionKey) {
  return `${PREFIX}:${c}`;
}

function parse(v: unknown): Rec | null {
  if (v == null) return null;
  if (typeof v === "object") return v as Rec;
  try {
    return JSON.parse(String(v)) as Rec;
  } catch {
    return null;
  }
}

export async function listRecords(c: CollectionKey): Promise<Rec[]> {
  let values: unknown[] = [];
  if (redis) {
    const all = await redis.hgetall<Record<string, unknown>>(hashKey(c));
    values = all ? Object.values(all) : [];
  } else {
    values = [...(mem.hashes.get(hashKey(c))?.values() ?? [])];
  }
  return values
    .map(parse)
    .filter((r): r is Rec => !!r)
    .sort((a, b) => String(a.createdAt).localeCompare(String(b.createdAt)));
}

export async function getRecord(c: CollectionKey, id: string): Promise<Rec | null> {
  if (redis) return parse(await redis.hget(hashKey(c), id));
  return parse(mem.hashes.get(hashKey(c))?.get(id));
}

export async function saveRecord(c: CollectionKey, rec: Rec): Promise<void> {
  const json = JSON.stringify(rec);
  if (redis) {
    await redis.hset(hashKey(c), { [rec.id]: json });
  } else {
    const h = mem.hashes.get(hashKey(c)) ?? new Map<string, string>();
    h.set(rec.id, json);
    mem.hashes.set(hashKey(c), h);
  }
}

export async function deleteRecord(c: CollectionKey, id: string): Promise<void> {
  if (redis) await redis.hdel(hashKey(c), id);
  else mem.hashes.get(hashKey(c))?.delete(id);
}

const SETTINGS_KEY = `${PREFIX}:settings`;

export async function getSettings(): Promise<Settings> {
  const raw = redis ? await redis.get(SETTINGS_KEY) : mem.strings.get(SETTINGS_KEY);
  if (!raw) return {};
  if (typeof raw === "object") return raw as Settings;
  try {
    return JSON.parse(String(raw)) as Settings;
  } catch {
    return {};
  }
}

export async function saveSettings(s: Settings): Promise<void> {
  const json = JSON.stringify(s);
  if (redis) await redis.set(SETTINGS_KEY, json);
  else mem.strings.set(SETTINGS_KEY, json);
}
