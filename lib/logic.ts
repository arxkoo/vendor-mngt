import type { CollectionKey, Rec } from "./schema";
import { todayISO } from "./format";

const CLOSED = new Set(["Done", "Paid", "Installed", "Delivered", "Fixed", "Verified", "Approved", "Rejected", "Not selected"]);

export function isClosed(r: Rec): boolean {
  return CLOSED.has(String(r.status ?? ""));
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
