"use client";

import { useMemo, useState } from "react";
import { SUGGESTED_MILESTONES, type Collection, type Field, type FileRef, type Rec } from "@/lib/schema";
import { SEED_VENDORS } from "@/lib/seed-vendors";
import { fmtDate, fmtMoney, timeAgo } from "@/lib/format";
import { asArray, isClosed, isOverdue, num, whatsappLink } from "@/lib/logic";
import type { Actions, DataMap, Run, UploadInfo } from "./Tracker";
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
    case "multi":
      return asArray(v).join(", ");
    case "files":
      return Array.isArray(v) ? (v as FileRef[]).map((x) => x.name).join(", ") : "";
    default:
      return String(v);
  }
}

export function fileHref(f: FileRef, download = false) {
  return `/api/file?p=${encodeURIComponent(f.pathname)}&name=${encodeURIComponent(f.name)}${download ? "&download=1" : ""}`;
}

const NUMERIC = ["money", "number", "percent"];

export default function DataTable({
  col,
  data,
  actions,
  run,
  upload,
  name,
}: {
  col: Collection;
  data: DataMap;
  actions: Actions;
  run: Run;
  upload: UploadInfo;
  name: string;
}) {
  const rows = data[col.key];
  const [q, setQ] = useState("");
  const [status, setStatus] = useState<string>("");
  const [sort, setSort] = useState<SortState>(null);
  const [editing, setEditing] = useState<Rec | "new" | null>(null);
  const [seeding, setSeeding] = useState(false);

  const tableFields = col.fields.filter((f) => !f.hideInTable && f.type !== "textarea");
  const statusField = col.statusField ? col.fields.find((f) => f.key === col.statusField) : undefined;
  const statusOptions = statusField?.options ?? [];

  const hasStatus = (r: Rec, s: string) => asArray(r[col.statusField!]).includes(s);

  const visible = useMemo(() => {
    const needle = q.trim().toLowerCase();
    let out = rows.filter((r) => {
      if (status && !hasStatus(r, status)) return false;
      if (!needle) return true;
      return col.fields.some((f) => cellText(f, r[f.key]).toLowerCase().includes(needle));
    });
    if (sort) {
      const comp = col.computed?.find((c) => c.key === sort.key);
      const field = col.fields.find((f) => f.key === sort.key);
      const numeric = comp || (field && NUMERIC.includes(field.type));
      const prio = sort.key === "priority" ? { High: 0, Medium: 1, Low: 2 } as Record<string, number> : null;
      const val = (r: Rec) => (comp ? comp.fn(r) : field ? (field.type === "multi" || field.type === "files" ? cellText(field, r[sort.key]) : r[sort.key]) : null);
      out = [...out].sort((a, b) => {
        const av = val(a), bv = val(b);
        const ae = av === null || av === undefined || av === "";
        const be = bv === null || bv === undefined || bv === "";
        if (ae && be) return 0;
        if (ae) return 1; // blanks last
        if (be) return -1;
        if (prio) return ((prio[String(av)] ?? 9) - (prio[String(bv)] ?? 9)) * sort.dir;
        if (numeric) return (num(av) - num(bv)) * sort.dir;
        return String(av).localeCompare(String(bv)) * sort.dir;
      });
    }
    return out;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rows, q, status, sort, col]);

  function toggleSort(key: string) {
    setSort((s) => (!s || s.key !== key ? { key, dir: 1 } : s.dir === 1 ? { key, dir: -1 } : null));
  }

  function exportCsv() {
    const cols = [
      ...col.fields.map((f) => ({ label: f.label, get: (r: Rec) => (NUMERIC.includes(f.type) ? r[f.key] ?? "" : cellText(f, r[f.key])) })),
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

  async function seed(items: Record<string, unknown>[]) {
    setSeeding(true);
    for (const item of items) {
      const ok = await run(() => actions.create(col.key, item));
      if (!ok) break;
    }
    setSeeding(false);
  }

  // Totals for every money column shown in the table.
  const hasMoneyCols = tableFields.some((f) => f.type === "money") || (col.computed ?? []).some((c) => c.type === "money");
  const sumField = (key: string) => visible.reduce((s, r) => s + num(r[key]), 0);

  // With a long status list, only show chips that are in use.
  const chipOptions = statusOptions.length > 6 ? statusOptions.filter((s) => rows.some((r) => hasStatus(r, s))) : statusOptions;

  function renderCell(f: Field, r: Rec, overdue: boolean) {
    const v = r[f.key];
    if (f.type === "multi") {
      const arr = asArray(v);
      return arr.length ? <span className="pills">{arr.map((x) => <Pill key={x} value={x} />)}</span> : null;
    }
    if (f.key === "priority" && col.priorityDot) {
      if (!v) return null;
      return <span className={`prio-dot p-${String(v).toLowerCase()}`} title={`${v} priority`} aria-label={`${v} priority`} />;
    }
    if (f.type === "select" && (f.key === col.statusField || f.key === "priority" || f.key === "stage")) return <Pill value={v} />;
    if (f.type === "files") {
      const files = Array.isArray(v) ? (v as FileRef[]) : [];
      if (col.filesAsStatus)
        return files.length ? (
          <span className="pill c-green" title={files.map((x) => x.name).join("\n")}>
            ✓ Uploaded{files.length > 1 ? ` (${files.length})` : ""}
          </span>
        ) : (
          <span className="pill c-gray">None</span>
        );
      if (!files.length) return <span className="muted small">—</span>;
      if (files.length === 1)
        return (
          <a className="file-chip" href={fileHref(files[0])} target="_blank" rel="noreferrer" onClick={(e) => e.stopPropagation()} title={files[0].name}>
            📎 {files[0].name}
          </a>
        );
      return <span className="file-chip">📎 {files.length} files</span>;
    }
    if (f.type === "percent") {
      if (v === null || v === undefined) return "";
      return (
        <span className="bar-cell">
          <span className="bar"><span style={{ width: `${num(v)}%` }} /></span>
          {num(v)}%
        </span>
      );
    }
    if (f.type === "email" && v)
      return <a href={`mailto:${v}`} onClick={(e) => e.stopPropagation()}>{String(v)}</a>;
    if (f.type === "phone" && v) {
      const wa = whatsappLink(v);
      return (
        <span className="phone">
          <a href={`tel:${String(v).replace(/\s/g, "")}`} onClick={(e) => e.stopPropagation()}>{String(v)}</a>
          {wa && (
            <a className="wa" href={wa} target="_blank" rel="noreferrer" onClick={(e) => e.stopPropagation()} title="WhatsApp">
              WA
            </a>
          )}
        </span>
      );
    }
    if (f.key === "cost" && v !== null && v !== undefined && v !== "" && r.budget !== null && r.budget !== undefined && r.budget !== "" && num(v) > num(r.budget))
      return <span className="late" title={`Over budget by ${fmtMoney(num(v) - num(r.budget))}`}>{cellText(f, v)}</span>;
    if (f.type === "date" && overdue && f.key === "due") return <span className="late">{cellText(f, v)} · overdue</span>;
    return cellText(f, v);
  }

  const colCount = tableFields.length + (col.computed?.length ?? 0) + (col.hideUpdated ? 0 : 1);
  const subtitle = col.subtitleField ? col.fields.find((f) => f.key === col.subtitleField) : undefined;

  return (
    <section>
      <div className="toolbar">
        <input className="search" placeholder={`Search ${col.label.toLowerCase()}…`} value={q} onChange={(e) => setQ(e.target.value)} />
        <div className="toolbar-right">
          <button className="btn ghost" onClick={exportCsv} disabled={!visible.length}>Export CSV</button>
          <button className="btn primary" onClick={() => setEditing("new")}>+ Add {col.singular}</button>
        </div>
      </div>
      {chipOptions.length > 0 && rows.length > 0 && (
        <div className="chips">
          <button className={!status ? "chip on" : "chip"} onClick={() => setStatus("")}>
            All <em>{rows.length}</em>
          </button>
          {chipOptions.map((s) => (
            <button key={s} className={status === s ? "chip on" : "chip"} onClick={() => setStatus(status === s ? "" : s)}>
              {s} <em>{rows.filter((r) => hasStatus(r, s)).length}</em>
            </button>
          ))}
        </div>
      )}

      {rows.length === 0 ? (
        <div className="empty">
          <div className="empty-icon">{col.icon}</div>
          <p>No {col.label.toLowerCase()} yet.</p>
          <button className="btn primary" onClick={() => setEditing("new")}>+ Add the first {col.singular.toLowerCase()}</button>
          {col.key === "vendors" && (
            <button className="btn ghost" onClick={() => seed(SEED_VENDORS)} disabled={seeding}>
              {seeding ? "Importing…" : `Import the ${SEED_VENDORS.length} vendors from your list`}
            </button>
          )}
          {col.key === "milestones" && (
            <button className="btn ghost" onClick={() => seed(SUGGESTED_MILESTONES.map((title) => ({ title, status: "Not started" })))} disabled={seeding}>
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
                  <th key={f.key} onClick={() => toggleSort(f.key)} className={NUMERIC.includes(f.type) ? "num" : f.key === "priority" && col.priorityDot ? "dot-col" : ""}>
                    {f.tableLabel ?? f.label}
                    {sort?.key === f.key ? (sort.dir === 1 ? " ↑" : " ↓") : ""}
                  </th>
                ))}
                {col.computed?.map((c) => (
                  <th key={c.key} className="num" onClick={() => toggleSort(c.key)}>
                    {c.label}
                    {sort?.key === c.key ? (sort.dir === 1 ? " ↑" : " ↓") : ""}
                  </th>
                ))}
                {!col.hideUpdated && <th>Updated</th>}
              </tr>
            </thead>
            <tbody>
              {visible.map((r) => {
                const overdue = isOverdue(col.key, r);
                const closed = col.key === "vendors" && asArray(r.status).includes("Cancelled");
                return (
                  <tr key={r.id} onClick={() => setEditing(r)} className={[overdue ? "overdue" : "", closed ? "dim" : ""].join(" ")}>
                    {tableFields.map((f, i) => (
                      <td key={f.key} data-label={f.tableLabel ?? f.label} className={NUMERIC.includes(f.type) ? "num" : i === 0 ? "first" : f.type === "multi" ? "wide-cell" : f.key === "priority" && col.priorityDot ? "dot-col" : f.key === col.titleField ? "title-col" : ""}>
                        {renderCell(f, r, overdue)}
                        {i === 0 && subtitle && r[subtitle.key] ? <div className="subtitle">{cellText(subtitle, r[subtitle.key])}</div> : null}
                      </td>
                    ))}
                    {col.computed?.map((c) => (
                      <td key={c.key} data-label={c.label} className="num strong">{cellText(c, c.fn(r))}</td>
                    ))}
                    {!col.hideUpdated && (
                      <td className="muted small nowrap updated" data-label="Updated" title={r.updatedAt}>
                        {timeAgo(r.updatedAt)}
                        {r.updatedBy ? ` · ${r.updatedBy}` : ""}
                      </td>
                    )}
                  </tr>
                );
              })}
              {visible.length === 0 && (
                <tr>
                  <td colSpan={colCount} className="muted center">Nothing matches this search or filter.</td>
                </tr>
              )}
            </tbody>
            {hasMoneyCols && visible.length > 0 && (
              <tfoot>
                <tr>
                  {tableFields.map((f, i) => (
                    <td key={f.key} data-label={f.type === "money" ? `Total ${f.label.toLowerCase()}` : undefined} className={f.type === "money" ? "num" : i === 0 ? "total-label" : ""}>
                      {i === 0 ? `Total · ${visible.length} shown` : f.type === "money" && f.key !== "unitPrice" ? (
                        f.key === "cost" && tableFields.some((x) => x.key === "budget") && sumField("cost") > sumField("budget") && sumField("budget") > 0 ? (
                          <strong className="late">{fmtMoney(sumField(f.key))}</strong>
                        ) : (
                          <strong>{fmtMoney(sumField(f.key))}</strong>
                        )
                      ) : null}
                    </td>
                  ))}
                  {col.computed?.map((c) => (
                    <td key={c.key} className="num" data-label={`Total ${c.label.toLowerCase()}`}>
                      {c.type === "money" ? <strong>{fmtMoney(visible.reduce((s, r) => s + (c.fn(r) ?? 0), 0))}</strong> : null}
                    </td>
                  ))}
                  {!col.hideUpdated && <td />}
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
          upload={upload}
          name={name}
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

// isClosed is re-exported for convenience in other views
export { isClosed };
