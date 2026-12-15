"use client";

import { useEffect, useState } from "react";
import type { Collection, Rec } from "@/lib/schema";
import { fmtMoney, timeAgo, todayISO } from "@/lib/format";
import type { DataMap } from "./Tracker";

export default function RecordModal({
  col,
  record,
  data,
  onClose,
  onSave,
  onDelete,
}: {
  col: Collection;
  record: Rec | null;
  data: DataMap;
  onClose: () => void;
  onSave: (values: Record<string, unknown>) => Promise<void>;
  onDelete?: () => Promise<void>;
}) {
  const [values, setValues] = useState<Record<string, unknown>>(() => {
    const v: Record<string, unknown> = {};
    for (const f of col.fields) {
      const cur = record?.[f.key];
      v[f.key] = cur === null || cur === undefined ? "" : cur;
    }
    if (!record) {
      // sensible defaults for new entries
      const status = col.fields.find((f) => f.key === col.statusField);
      if (status?.options) v[status.key] = status.options[0];
      if (col.key === "quotations") v.received = todayISO();
      if (col.key === "snags") v.raised = todayISO();
      if (col.key === "purchases") v.qty = 1;
      if (col.key === "jobs") v.progress = 0;
    }
    return v;
  });
  const [busy, setBusy] = useState(false);
  const [confirmDel, setConfirmDel] = useState(false);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const vendorNames = Array.from(new Set(data.vendors.map((v) => String(v.company ?? "")).filter(Boolean))).sort();

  function set(key: string, v: unknown) {
    setValues((s) => {
      const next = { ...s, [key]: v };
      // Marking a job Done fills in progress and completed date.
      if (col.key === "jobs" && key === "status" && v === "Done") {
        next.progress = 100;
        if (!next.completed) next.completed = todayISO();
      }
      if (col.key === "payments" && key === "status" && v === "Paid" && !next.paidOn) next.paidOn = todayISO();
      if (col.key === "snags" && key === "status" && (v === "Fixed" || v === "Verified") && !next.fixedOn) next.fixedOn = todayISO();
      return next;
    });
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    await onSave(values);
    setBusy(false);
  }

  const computedPreview =
    col.computed?.map((c) => ({ label: c.label, value: c.fn({ ...(values as Rec) }) })) ?? [];

  return (
    <div className="modal-bg" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <form className="modal" onSubmit={submit}>
        <div className="modal-head">
          <h2>
            {record ? "Edit" : "New"} {col.singular.toLowerCase()}
          </h2>
          <button type="button" className="x" onClick={onClose} aria-label="Close">×</button>
        </div>

        <div className="form-grid">
          {col.fields.map((f) => {
            const id = `f-${f.key}`;
            const v = values[f.key] as string | number;
            const wide = f.type === "textarea" || f.key === col.titleField;
            return (
              <label key={f.key} htmlFor={id} className={wide ? "wide" : ""}>
                <span>
                  {f.label}
                  {f.required && <b className="req"> *</b>}
                </span>
                {f.type === "textarea" ? (
                  <textarea id={id} rows={3} value={v ?? ""} onChange={(e) => set(f.key, e.target.value)} />
                ) : f.type === "select" ? (
                  <select id={id} value={v ?? ""} onChange={(e) => set(f.key, e.target.value)}>
                    <option value="">—</option>
                    {f.options!.map((o) => (
                      <option key={o}>{o}</option>
                    ))}
                  </select>
                ) : f.type === "vendor" ? (
                  <>
                    <input
                      id={id}
                      list="vendor-list"
                      value={v ?? ""}
                      required={f.required}
                      placeholder={vendorNames.length ? "Pick or type a vendor" : "Type a vendor name"}
                      onChange={(e) => set(f.key, e.target.value)}
                    />
                    <datalist id="vendor-list">
                      {vendorNames.map((n) => (
                        <option key={n} value={n} />
                      ))}
                    </datalist>
                  </>
                ) : f.type === "percent" ? (
                  <div className="range-row">
                    <input
                      id={id}
                      type="range"
                      min={0}
                      max={100}
                      step={5}
                      value={Number(v) || 0}
                      onChange={(e) => set(f.key, Number(e.target.value))}
                    />
                    <span className="range-val">{Number(v) || 0}%</span>
                  </div>
                ) : (
                  <input
                    id={id}
                    type={
                      f.type === "date"
                        ? "date"
                        : f.type === "number" || f.type === "money"
                        ? "number"
                        : f.type === "email"
                        ? "email"
                        : f.type === "phone"
                        ? "tel"
                        : "text"
                    }
                    step={f.type === "money" ? "0.01" : f.type === "number" ? "any" : undefined}
                    inputMode={f.type === "money" ? "decimal" : undefined}
                    placeholder={f.type === "money" ? "RM" : undefined}
                    required={f.required}
                    value={v ?? ""}
                    onChange={(e) => set(f.key, e.target.value)}
                  />
                )}
              </label>
            );
          })}
          {computedPreview.map((c) => (
            <div key={c.label} className="computed">
              <span>{c.label}</span>
              <strong>{c.value === null ? "—" : fmtMoney(c.value)}</strong>
            </div>
          ))}
        </div>

        {record && (
          <p className="muted small meta">
            Created {timeAgo(record.createdAt)} · Last updated {timeAgo(record.updatedAt)}
            {record.updatedBy ? ` by ${record.updatedBy}` : ""}
          </p>
        )}

        <div className="modal-foot">
          {onDelete &&
            (confirmDel ? (
              <span className="confirm">
                Delete for everyone?
                <button type="button" className="btn danger" onClick={onDelete}>Yes, delete</button>
                <button type="button" className="btn ghost" onClick={() => setConfirmDel(false)}>No</button>
              </span>
            ) : (
              <button type="button" className="btn ghost danger-text" onClick={() => setConfirmDel(true)}>
                Delete
              </button>
            ))}
          <span className="spacer" />
          <button type="button" className="btn ghost" onClick={onClose}>Cancel</button>
          <button className="btn primary" disabled={busy}>{busy ? "Saving…" : "Save"}</button>
        </div>
      </form>
    </div>
  );
}
