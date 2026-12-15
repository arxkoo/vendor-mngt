import type { Collection, FileRef, Rec } from "./schema";

export const FILE_PREFIX = "office-files/";

function cleanFiles(v: unknown): FileRef[] {
  if (!Array.isArray(v)) return [];
  const out: FileRef[] = [];
  for (const f of v.slice(0, 30)) {
    if (!f || typeof f !== "object") continue;
    const o = f as Record<string, unknown>;
    const pathname = String(o.pathname ?? "");
    if (!pathname.startsWith(FILE_PREFIX)) continue;
    out.push({
      name: String(o.name ?? pathname.split("/").pop()).slice(0, 200),
      pathname,
      url: String(o.url ?? "").slice(0, 1000),
      size: Number.isFinite(Number(o.size)) ? Number(o.size) : undefined,
      contentType: o.contentType ? String(o.contentType).slice(0, 100) : undefined,
      uploadedAt: o.uploadedAt ? String(o.uploadedAt).slice(0, 40) : undefined,
      by: o.by ? String(o.by).slice(0, 60) : undefined,
    });
  }
  return out;
}

/** Keep only fields the schema knows, coerced to their type. */
export function cleanInput(col: Collection, body: Record<string, unknown>): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const f of col.fields) {
    if (!(f.key in body)) continue;
    let v = body[f.key];
    if (f.type === "files") {
      out[f.key] = cleanFiles(v);
      continue;
    }
    if (f.type === "multi") {
      const arr = Array.isArray(v) ? v : v ? [v] : [];
      out[f.key] = arr.map(String).filter((x, i, a) => f.options!.includes(x) && a.indexOf(x) === i);
      continue;
    }
    if (v === "" || v === undefined) v = null;
    if (v !== null) {
      switch (f.type) {
        case "number":
        case "money":
        case "percent": {
          const n = Number(String(v).replace(/[^0-9.\-]/g, ""));
          v = Number.isFinite(n) ? n : null;
          if (f.type === "percent" && typeof v === "number") v = Math.max(0, Math.min(100, v));
          break;
        }
        case "date":
          v = /^\d{4}-\d{2}-\d{2}$/.test(String(v)) ? String(v) : null;
          break;
        case "select":
          v = f.options?.includes(String(v)) ? String(v) : null;
          break;
        default:
          v = String(v).trim().slice(0, 5000) || null;
      }
    }
    out[f.key] = v;
  }
  return out;
}

export function missingRequired(col: Collection, rec: Partial<Rec>): string | null {
  for (const f of col.fields) {
    if (f.required && (rec[f.key] === null || rec[f.key] === undefined || rec[f.key] === "")) {
      return `${f.label} is required`;
    }
  }
  return null;
}

export function cleanName(v: unknown): string | undefined {
  if (typeof v !== "string") return undefined;
  const s = v.trim().slice(0, 60);
  return s || undefined;
}

/** Every file pathname a record holds, across its file fields. */
export function filesOf(col: Collection, rec: Partial<Rec> | null): string[] {
  if (!rec) return [];
  return col.fields
    .filter((f) => f.type === "files")
    .flatMap((f) => (Array.isArray(rec[f.key]) ? (rec[f.key] as FileRef[]) : []).map((x) => x.pathname));
}
