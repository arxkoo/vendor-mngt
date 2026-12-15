import type { CollectionKey, Rec } from "./schema";
import { todayISO } from "./format";

const CLOSED = new Set(["Done", "Paid", "Installed", "Delivered", "Moved", "Fixed", "Verified", "Approved", "Rejected", "Not selected"]);

export function asArray(v: unknown): string[] {
  if (Array.isArray(v)) return v.map(String);
  return v === null || v === undefined || v === "" ? [] : [String(v)];
}

export function isClosed(r: Rec): boolean {
  return asArray(r.status).some((s) => CLOSED.has(s) || s === "Completed" || s === "Cancelled");
}

/** Vendor still waiting on something (any "Pending …" tag) and not cancelled/completed. */
export function vendorWaiting(r: Rec): string[] {
  if (isClosed(r)) return [];
  return asArray(r.status).filter((s) => s.startsWith("Pending"));
}

/** Malaysian number → wa.me link (0168925005 → 60168925005). */
export function whatsappLink(phone: unknown): string | null {
  let d = String(phone ?? "").replace(/\D/g, "");
  if (!d) return null;
  if (d.startsWith("0")) d = "6" + d;
  else if (!d.startsWith("60") && d.length <= 10) d = "60" + d;
  return `https://wa.me/${d}`;
}

/** The date a record is "due" by, if it has one. */
export function dueField(c: CollectionKey): string | null {
  switch (c) {
    case "jobs":
    case "payments":
      return "due";
    case "purchases":
      return "eta";
    case "milestones":
      return "target";
    case "quotations":
      return "validUntil";
    default:
      return null;
  }
}

export function isOverdue(c: CollectionKey, r: Rec, today = todayISO()): boolean {
  const f = dueField(c);
  if (!f) return false;
  const d = r[f];
  return typeof d === "string" && d < today && !isClosed(r);
}

export function purchaseTotal(r: Rec): number {
  const q = Number(r.qty), p = Number(r.unitPrice);
  return Number.isFinite(q) && Number.isFinite(p) ? q * p : 0;
}

export function num(v: unknown): number {
  const n = Number(v);
  return Number.isFinite(n) ? n : 0;
}
