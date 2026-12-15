import type { Collection, Rec } from "./schema";

/** Keep only fields the schema knows, coerced to their type. */
export function cleanInput(col: Collection, body: Record<string, unknown>): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const f of col.fields) {
    if (!(f.key in body)) continue;
    let v = body[f.key];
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
          v = String(v).slice(0, 5000);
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
