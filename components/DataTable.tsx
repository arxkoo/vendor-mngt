"use client";

import { useMemo, useState } from "react";
import { SUGGESTED_MILESTONES, type Collection, type Field, type Rec } from "@/lib/schema";
import { fmtDate, fmtMoney, timeAgo } from "@/lib/format";
import { isOverdue, num } from "@/lib/logic";
import type { Actions, DataMap, Run } from "./Tracker";
import Pill from "./Pill";
import RecordModal from "./RecordModal";

type SortState = { key: string; dir: 1 | -1 } | null;

export function cellText(f: Field | { type: string }, v: unknown): string {
  if (v === null || v === undefined || v === "") return "";
  switch (f.type) {
    case "money":
      return fmtMoney(v);
    case "date":
      return fmtDate(v);
    case "percent":
      return `${num(v)}%`;
    default:
      return String(v);
  }
}

export default function DataTable({
  col,
  data,
  actions,
  run,
}: {
  col: Collection;
  data: DataMap;
  actions: Actions;
  run: Run;
}) {
  const rows = data[col.key];
  const [q, setQ] = useState("");
  const [status, setStatus] = useState<string>("");
  const [sort, setSort] = useState<SortState>(null);
  const [editing, setEditing] = useState<Rec | "new" | null>(null);
  const [seeding, setSeeding] = useState(false);

  const tableFields = col.fields.filter((f) => !f.hideInTable && f.type !== "textarea");
  const statusOptions = col.statusField ? col.fields.find((f) => f.key === col.statusField)?.options ?? [] : [];
  const money = col.fields.find((f) => f.type === "money" && f.key === "amount");

  const visible = useMemo(() => {
    const needle = q.trim().toLowerCase();
    let out = rows.filter((r) => {
      if (status && r[col.statusField!] !== status) return false;
      if (!needle) return true;
      return col.fields.some((f) => String(r[f.key] ?? "").toLowerCase().includes(needle));
    });
    if (sort) {
      const comp = col.computed?.find((c) => c.key === sort.key);
      const field = col.fields.find((f) => f.key === sort.key);
      const numeric = comp || (field && ["money", "number", "percent"].includes(field.type));
      out = [...out].sort((a, b) => {
        const av = comp ? comp.fn(a) : a[sort.key];
        const bv = comp ? comp.fn(b) : b[sort.key];
        const ae = av === null || av === undefined || av === "";
        const be = bv === null || bv === undefined || bv === "";
        if (ae && be) return 0;
        if (ae) return 1; // blanks last
        if (be) return -1;
        if (numeric) return (num(av) - num(bv)) * sort.dir;
        return String(av).localeCompare(String(bv)) * sort.dir;
      });
    }
    return out;
  }, [rows, q, status, sort, col]);

  function toggleSort(key: string) {
    setSort((s) => (!s || s.key !== key ? { key, dir: 1 } : s.dir === 1 ? { key, dir: -1 } : null));
  }

  function exportCsv() {
    const cols = [
      ...col.fields.map((f) => ({ label: f.label, get: (r: Rec) => (f.type === "money" || f.type === "number" || f.type === "percent" ? r[f.key] ?? "" : cellText(f, r[f.key])) })),
      ...(col.computed ?? []).map((c) => ({ label: c.label, get: (r: Rec) => c.fn(r) ?? "" })),
      { label: "Last updated", get: (r: Rec) => r.updatedAt },
      { label: "Updated by", get: (r: Rec) => r.updatedBy ?? "" },
    ];
    const esc = (v: unknown) => {
      const s = String(v ?? "");
      return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
    };
    const csv = [cols.map((c) => esc(c.label)).join(","), ...visible.map((r) => cols.map((c) => esc(c.get(r))).join(","))].join("\n");
    const blob = new Blob(["﻿" + csv], { type: "text/csv;charset=utf-8" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `${col.key}.csv`;
    a.click();
    URL.revokeObjectURL(a.href);
  }

  async function seedMilestones() {
    setSeeding(true);
    for (const title of SUGGESTED_MILESTONES) {
      const ok = await run(() => actions.create("milestones", { title, status: "Not started" }));
      if (!ok) break;
    }
    setSeeding(false);
  }

  const sumVisible = money ? visible.reduce((s, r) => s + num(r.amount), 0) : null;
  const purchaseSum = col.key === "purchases" ? visible.reduce((s, r) => s + (col.computed![0].fn(r) ?? 0), 0) : null;
  const total = sumVisible ?? purchaseSum;

  return (
    <section>
      <div className="toolbar">
        <input className="search" placeholder={`Search ${col.label.toLowerCase()}…`} value={q} onChange={(e) => setQ(e.target.value)} />
        {statusOptions.length > 0 && (
          <div className="chips">
            <button className={!status ? "chip on" : "chip"} onClick={() => setStatus("")}>
              All <em>{rows.length}</em>
            </button>
            {statusOptions.map((s) => {
              const n = rows.filter((r) => r[col.statusField!] === s).length;
              return (
                <button key={s} className={status === s ? "chip on" : "chip"} onClick={() => setStatus(status === s ? "" : s)}>
                  {s} <em>{n}</em>
                </button>
              );
            })}
          </div>
        )}
        <div className="toolbar-right">
          <button className="btn ghost" onClick={exportCsv} disabled={!visible.length}>Export CSV</button>
          <button className="btn primary" onClick={() => setEditing("new")}>+ Add {col.singular}</button>
        </div>
      </div>

      {rows.length === 0 ? (
        <div className="empty">
          <div className="empty-icon">{col.icon}</div>
          <p>No {col.label.toLowerCase()} yet.</p>
          <button className="btn primary" onClick={() => setEditing("new")}>+ Add the first {col.singular.toLowerCase()}</button>
          {col.key === "milestones" && (
            <button className="btn ghost" onClick={seedMilestones} disabled={seeding}>
              {seeding ? "Adding…" : `Add ${SUGGESTED_MILESTONES.length} suggested milestones`}
            </button>
          )}
        </div>
      ) : (
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                {tableFields.map((f) => (
                  <th key={f.key} onClick={() => toggleSort(f.key)} className={["money", "number", "percent"].includes(f.type) ? "num" : ""}>
                    {f.label}
                    {sort?.key === f.key ? (sort.dir === 1 ? " ↑" : " ↓") : ""}
                  </th>
                ))}
                {col.computed?.map((c) => (
                  <th key={c.key} className="num" onClick={() => toggleSort(c.key)}>
                    {c.label}
                    {sort?.key === c.key ? (sort.dir === 1 ? " ↑" : " ↓") : ""}
                  </th>
                ))}
                <th>Updated</th>
              </tr>
            </thead>
            <tbody>
              {visible.map((r) => {
                const overdue = isOverdue(col.key, r);
                return (
                  <tr key={r.id} onClick={() => setEditing(r)} className={overdue ? "overdue" : ""}>
                    {tableFields.map((f, i) => (
                      <td key={f.key} className={["money", "number", "percent"].includes(f.type) ? "num" : i === 0 ? "first" : ""}>
                        {f.type === "select" && (f.key === col.statusField || f.key === "priority" || f.key === "stage") ? (
                          <Pill value={r[f.key]} />
                        ) : f.type === "percent" ? (
                          r[f.key] === null || r[f.key] === undefined ? "" : (
                            <span className="bar-cell">
                              <span className="bar"><span style={{ width: `${num(r[f.key])}%` }} /></span>
                              {num(r[f.key])}%
                            </span>
                          )
                        ) : f.type === "email" && r[f.key] ? (
                          <a href={`mailto:${r[f.key]}`} onClick={(e) => e.stopPropagation()}>{String(r[f.key])}</a>
                        ) : f.type === "phone" && r[f.key] ? (
                          <a href={`tel:${String(r[f.key]).replace(/\s/g, "")}`} onClick={(e) => e.stopPropagation()}>{String(r[f.key])}</a>
                        ) : f.type === "date" && overdue && f.key === "due" ? (
                          <span className="late">{cellText(f, r[f.key])} · overdue</span>
                        ) : (
                          cellText(f, r[f.key])
                        )}
                      </td>
                    ))}
                    {col.computed?.map((c) => (
                      <td key={c.key} className="num strong">{cellText(c, c.fn(r))}</td>
                    ))}
                    <td className="muted small nowrap" title={r.updatedAt}>
                      {timeAgo(r.updatedAt)}
                      {r.updatedBy ? ` · ${r.updatedBy}` : ""}
                    </td>
                  </tr>
                );
              })}
              {visible.length === 0 && (
                <tr>
                  <td colSpan={tableFields.length + (col.computed?.length ?? 0) + 1} className="muted center">
                    Nothing matches this search or filter.
                  </td>
                </tr>
              )}
            </tbody>
            {total !== null && visible.length > 0 && (
              <tfoot>
                <tr>
                  <td colSpan={tableFields.length + (col.computed?.length ?? 0) + 1}>
                    {visible.length} shown · Total <strong>{fmtMoney(total)}</strong>
                  </td>
                </tr>
              </tfoot>
            )}
          </table>
        </div>
      )}

      {editing && (
        <RecordModal
          col={col}
          record={editing === "new" ? null : editing}
          data={data}
          onClose={() => setEditing(null)}
          onSave={async (values) => {
            const ok =
              editing === "new"
                ? await run(() => actions.create(col.key, values))
                : await run(() => actions.update(col.key, editing.id, values));
            if (ok) setEditing(null);
          }}
          onDelete={
            editing === "new"
              ? undefined
              : async () => {
                  await run(() => actions.remove(col.key, editing.id));
                  setEditing(null);
                }
          }
        />
      )}
    </section>
  );
}
