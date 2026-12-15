"use client";

import { useEffect, useRef, useState } from "react";
import { upload } from "@vercel/blob/client";
import type { Collection, Field, FileRef, Rec } from "@/lib/schema";
import { fmtMoney, timeAgo, todayISO } from "@/lib/format";
import { asArray, whatsappLink } from "@/lib/logic";
import type { DataMap, UploadInfo } from "./Tracker";
import { fileHref } from "./DataTable";

function fmtSize(n?: number) {
  if (!n) return "";
  return n > 1024 * 1024 ? `${(n / 1024 / 1024).toFixed(1)} MB` : `${Math.max(1, Math.round(n / 1024))} KB`;
}

function FilesInput({
  col,
  value,
  onChange,
  upload: uploadInfo,
  name,
  onBusy,
}: {
  col: Collection;
  value: FileRef[];
  onChange: (v: FileRef[]) => void;
  upload: UploadInfo;
  name: string;
  onBusy: (b: boolean) => void;
}) {
  const [progress, setProgress] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [drag, setDrag] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const latest = useRef(value);
  latest.current = value;

  async function handle(files: FileList | File[]) {
    setError("");
    const list = Array.from(files);
    if (!list.length) return;
    onBusy(true);
    try {
      for (const [i, file] of list.entries()) {
        const max = uploadInfo.mode === "client" ? 25 * 1024 * 1024 : uploadInfo.serverMax;
        if (file.size > max) throw new Error(`${file.name} is over ${Math.floor(max / 1024 / 1024)} MB`);
        const viaServer = async () => {
          setProgress(`Uploading ${i + 1}/${list.length}…`);
          const fd = new FormData();
          fd.append("file", file);
          fd.append("collection", col.key);
          const r = await fetch("/api/upload", { method: "POST", body: fd });
          const j = await r.json().catch(() => ({}));
          if (!r.ok) throw new Error(j.error || `Upload failed (${r.status})`);
          return j as { pathname: string; url: string; contentType?: string };
        };
        let res: { pathname: string; url: string; contentType?: string };
        if (uploadInfo.mode === "client") {
          const safe = file.name.replace(/[^\w.\-() ]+/g, "_");
          try {
            res = await upload(`office-files/${col.key}/${safe}`, file, {
              access: "private",
              handleUploadUrl: "/api/upload",
              onUploadProgress: (p) => setProgress(`Uploading ${i + 1}/${list.length} · ${Math.round(p.percentage)}%`),
            });
          } catch (err) {
            // Direct upload unavailable: send small files through the server instead.
            if (file.size > uploadInfo.serverMax) throw err;
            res = await viaServer();
          }
        } else {
          res = await viaServer();
        }
        const ref: FileRef = {
          name: file.name,
          pathname: res.pathname,
          url: res.url,
          size: file.size,
          contentType: res.contentType,
          uploadedAt: new Date().toISOString(),
          by: name || undefined,
        };
        latest.current = [...latest.current, ref];
        onChange(latest.current);
      }
    } catch (e) {
      setError((e as Error).message || "Upload failed");
    } finally {
      setProgress(null);
      onBusy(false);
      if (inputRef.current) inputRef.current.value = "";
    }
  }

  return (
    <div className="files">
      {value.length > 0 && (
        <ul className="file-list">
          {value.map((f) => (
            <li key={f.pathname}>
              <a href={fileHref(f)} target="_blank" rel="noreferrer">📄 {f.name}</a>
              <span className="muted small">
                {fmtSize(f.size)}
                {f.by ? ` · ${f.by}` : ""}
                {f.uploadedAt ? ` · ${timeAgo(f.uploadedAt)}` : ""}
              </span>
              <a className="small" href={fileHref(f, true)}>Download</a>
              <button
                type="button"
                className="link danger-text small"
                onClick={() => {
                  if (confirm(`Remove ${f.name}? It is deleted when you save.`)) onChange(value.filter((x) => x.pathname !== f.pathname));
                }}
              >
                Remove
              </button>
            </li>
          ))}
        </ul>
      )}
      {uploadInfo.mode !== "none" ? (
        <div
          className={`dropzone ${drag ? "drag" : ""}`}
          onDragOver={(e) => {
            e.preventDefault();
            setDrag(true);
          }}
          onDragLeave={() => setDrag(false)}
          onDrop={(e) => {
            e.preventDefault();
            setDrag(false);
            handle(e.dataTransfer.files);
          }}
          onClick={() => inputRef.current?.click()}
        >
          {progress ?? `Drop PDF, image or Office files here, or click to choose (max ${uploadInfo.mode === "client" ? 25 : Math.floor(uploadInfo.serverMax / 1024 / 1024)} MB each)`}
          <input
            ref={inputRef}
            type="file"
            multiple
            hidden
            accept=".pdf,image/*,.doc,.docx,.xls,.xlsx,.csv"
            onChange={(e) => e.target.files && handle(e.target.files)}
          />
        </div>
      ) : (
        <div className="dropzone off">File uploads turn on once a Blob store is connected in Vercel → Storage.</div>
      )}
      {error && <div className="error small">{error}</div>}
    </div>
  );
}

export default function RecordModal({
  col,
  record,
  data,
  upload,
  name,
  onClose,
  onSave,
  onDelete,
}: {
  col: Collection;
  record: Rec | null;
  data: DataMap;
  upload: UploadInfo;
  name: string;
  onClose: () => void;
  onSave: (values: Record<string, unknown>) => Promise<void>;
  onDelete?: () => Promise<void>;
}) {
  const [values, setValues] = useState<Record<string, unknown>>(() => {
    const v: Record<string, unknown> = {};
    for (const f of col.fields) {
      const cur = record?.[f.key];
      if (f.type === "multi") v[f.key] = asArray(cur);
      else if (f.type === "files") v[f.key] = Array.isArray(cur) ? cur : [];
      else v[f.key] = cur === null || cur === undefined ? "" : cur;
    }
    if (!record) {
      const status = col.fields.find((f) => f.key === col.statusField);
      if (status?.type === "select" && status.options) v[status.key] = status.options[0];
      if (col.key === "quotations") v.received = todayISO();
      if (col.key === "snags") v.raised = todayISO();
      if (col.key === "purchases") v.qty = 1;
      if (col.key === "jobs") v.progress = 0;
    }
    return v;
  });
  const [busy, setBusy] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [confirmDel, setConfirmDel] = useState(false);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && !uploading && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose, uploading]);

  const vendorNames = Array.from(new Set(data.vendors.map((v) => String(v.company ?? "")).filter(Boolean))).sort();

  function set(key: string, v: unknown) {
    setValues((s) => {
      const next = { ...s, [key]: v };
      if (col.key === "jobs" && key === "status" && v === "Done") {
        next.progress = 100;
        if (!next.completed) next.completed = todayISO();
      }
      if (col.key === "payments" && key === "status" && v === "Paid" && !next.paidOn) next.paidOn = todayISO();
      if (col.key === "snags" && key === "status" && (v === "Fixed" || v === "Verified") && !next.fixedOn) next.fixedOn = todayISO();
      return next;
    });
  }

  function toggleTag(key: string, tag: string) {
    const cur = asArray(values[key]);
    set(key, cur.includes(tag) ? cur.filter((x) => x !== tag) : [...cur, tag]);
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (uploading) return;
    setBusy(true);
    await onSave(values);
    setBusy(false);
  }

  function suggestionsFor(f: Field): string[] {
    const used = data[col.key].map((r) => String(r[f.key] ?? "")).filter(Boolean);
    return Array.from(new Set([...used, ...(f.options ?? [])]));
  }

  const computedPreview = col.computed?.map((c) => ({ label: c.label, value: c.fn({ ...(values as Rec) }) })) ?? [];
  const wa = whatsappLink(values.phone);

  return (
    <div className="modal-bg" onMouseDown={(e) => e.target === e.currentTarget && !uploading && onClose()}>
      <form className="modal" onSubmit={submit}>
        <div className="modal-head">
          <h2>
            {record ? "Edit" : "New"} {col.singular.toLowerCase()}
            {record && col.titleField && record[col.titleField] ? <span className="muted"> · {String(record[col.titleField])}</span> : null}
          </h2>
          <button type="button" className="x" onClick={onClose} aria-label="Close" disabled={uploading}>×</button>
        </div>

        <div className="form-grid">
          {col.fields.map((f) => {
            const id = `f-${f.key}`;
            const v = values[f.key] as string | number;
            // A <label> would swallow clicks meant for the tag buttons and file picker.
            const Wrap = (f.type === "multi" || f.type === "files" ? "div" : "label") as "label";
            const wide = f.type === "textarea" || f.type === "multi" || f.type === "files" || f.key === col.titleField;
            return (
              <Wrap key={f.key} htmlFor={id} className={`field ${wide ? "wide" : ""}`}>
                <span>
                  {f.label}
                  {f.required && <b className="req"> *</b>}
                  {f.type === "phone" && wa && (
                    <a className="wa inline" href={wa} target="_blank" rel="noreferrer">WhatsApp</a>
                  )}
                </span>
                {f.type === "textarea" ? (
                  <textarea id={id} rows={3} value={v ?? ""} onChange={(e) => set(f.key, e.target.value)} />
                ) : f.type === "multi" ? (
                  <div className="tag-picker">
                    {f.options!.map((o) => {
                      const on = asArray(values[f.key]).includes(o);
                      return (
                        <button type="button" key={o} className={`tag-opt ${on ? "on" : ""}`} onClick={() => toggleTag(f.key, o)}>
                          {on ? "✓ " : ""}{o}
                        </button>
                      );
                    })}
                  </div>
                ) : f.type === "files" ? (
                  <FilesInput
                    col={col}
                    value={(values[f.key] as FileRef[]) ?? []}
                    onChange={(files) => set(f.key, files)}
                    upload={upload}
                    name={name}
                    onBusy={setUploading}
                  />
                ) : f.type === "select" ? (
                  <select id={id} value={v ?? ""} onChange={(e) => set(f.key, e.target.value)}>
                    <option value="">—</option>
                    {f.options!.map((o) => (
                      <option key={o}>{o}</option>
                    ))}
                  </select>
                ) : f.type === "vendor" || f.type === "suggest" ? (
                  <>
                    <input
                      id={id}
                      list={`${id}-list`}
                      value={v ?? ""}
                      required={f.required}
                      placeholder={f.type === "vendor" ? (vendorNames.length ? "Pick or type a vendor" : "Type a vendor name") : "Pick or type"}
                      onChange={(e) => set(f.key, e.target.value)}
                    />
                    <datalist id={`${id}-list`}>
                      {(f.type === "vendor" ? vendorNames : suggestionsFor(f)).map((n) => (
                        <option key={n} value={n} />
                      ))}
                    </datalist>
                  </>
                ) : f.type === "percent" ? (
                  <div className="range-row">
                    <input id={id} type="range" min={0} max={100} step={5} value={Number(v) || 0} onChange={(e) => set(f.key, Number(e.target.value))} />
                    <span className="range-val">{Number(v) || 0}%</span>
                  </div>
                ) : (
                  <input
                    id={id}
                    type={f.type === "date" ? "date" : f.type === "number" || f.type === "money" ? "number" : f.type === "email" ? "email" : f.type === "phone" ? "tel" : "text"}
                    step={f.type === "money" ? "0.01" : f.type === "number" ? "any" : undefined}
                    inputMode={f.type === "money" ? "decimal" : undefined}
                    placeholder={f.type === "money" ? "RM" : undefined}
                    required={f.required}
                    value={v ?? ""}
                    onChange={(e) => set(f.key, e.target.value)}
                  />
                )}
              </Wrap>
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
                Delete for everyone{col.fields.some((f) => f.type === "files") ? ", with its files" : ""}?
                <button type="button" className="btn danger" onClick={onDelete}>Yes, delete</button>
                <button type="button" className="btn ghost" onClick={() => setConfirmDel(false)}>No</button>
              </span>
            ) : (
              <button type="button" className="btn ghost danger-text" onClick={() => setConfirmDel(true)}>Delete</button>
            ))}
          <span className="spacer" />
          <button type="button" className="btn ghost" onClick={onClose} disabled={uploading}>Cancel</button>
          <button className="btn primary" disabled={busy || uploading}>{uploading ? "Uploading…" : busy ? "Saving…" : "Save"}</button>
        </div>
      </form>
    </div>
  );
}
