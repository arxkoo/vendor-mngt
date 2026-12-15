"use client";

import { useState } from "react";
import { COLLECTIONS, type CollectionKey, type Rec, type Settings } from "@/lib/schema";
import { daysBetween, fmtDate, fmtMoney, fmtMoneyShort, timeAgo, todayISO } from "@/lib/format";
import { asArray, dueField, isClosed, isOverdue, num, purchaseTotal, vendorWaiting } from "@/lib/logic";
import type { Actions, DataMap, Run } from "./Tracker";
import Pill from "./Pill";

export default function Overview({
  data,
  settings,
  actions,
  run,
  go,
}: {
  data: DataMap;
  settings: Settings;
  actions: Actions;
  run: Run;
  go: (v: CollectionKey | "overview") => void;
}) {
  const today = todayISO();
  const [editing, setEditing] = useState(false);
  const [form, setForm] = useState({
    officeName: settings.officeName ?? "",
    budget: settings.budget?.toString() ?? "",
    moveInDate: settings.moveInDate ?? "",
  });

  // Money
  const approvedQuotes = data.quotations.filter((q) => q.status === "Approved");
  const committedQuotes = approvedQuotes.reduce((s, q) => s + num(q.amount), 0);
  const committedPurchases = data.purchases.reduce((s, p) => s + purchaseTotal(p), 0);
  const committed = committedQuotes + committedPurchases;
  const paid = data.payments.filter((p) => p.status === "Paid").reduce((s, p) => s + num(p.amount), 0);
  const outstanding = Math.max(0, committedQuotes - paid);
  const budget = settings.budget ?? 0;
  const left = budget - committed;
  const usedPct = budget > 0 ? Math.min(100, (committed / budget) * 100) : 0;

  // Work
  const jobs = data.jobs;
  const jobsDone = jobs.filter((j) => j.status === "Done").length;
  const progress = jobs.length ? Math.round(jobs.reduce((s, j) => s + (j.status === "Done" ? 100 : num(j.progress)), 0) / jobs.length) : 0;
  const openSnags = data.snags.filter((s) => s.status === "Open" || s.status === "In progress").length;
  const pendingQuotes = data.quotations.filter((q) => q.status === "Pending" || q.status === "Under review").length;
  const itemsWaiting = data.purchases.filter((p) => p.status === "To order" || p.status === "Ordered" || p.status === "To move").length;

  const activeVendors = data.vendors.filter((v) => !asArray(v.status).includes("Cancelled"));
  const waitingVendors = data.vendors.filter((v) => vendorWaiting(v).length > 0);
  const prioRank: Record<string, number> = { High: 0, Medium: 1, Low: 2 };
  const urgentVendors = waitingVendors
    .filter((v) => v.priority === "High" || v.priority === "Medium")
    .sort((a, b) => (prioRank[String(a.priority)] ?? 9) - (prioRank[String(b.priority)] ?? 9));

  const daysToMoveIn = settings.moveInDate ? daysBetween(today, settings.moveInDate) : null;

  // Attention list: overdue + due in next 14 days, across lists
  type Item = { c: CollectionKey; r: Rec; date: string; overdue: boolean };
  const attention: Item[] = [];
  for (const c of ["jobs", "payments", "purchases", "milestones"] as CollectionKey[]) {
    const f = dueField(c)!;
    for (const r of data[c]) {
      const d = r[f];
      if (typeof d !== "string" || isClosed(r)) continue;
      const diff = daysBetween(today, d);
      if (diff <= 14) attention.push({ c, r, date: d, overdue: isOverdue(c, r, today) });
    }
  }
  attention.sort((a, b) => a.date.localeCompare(b.date));

  // Spend by category
  const byCat = new Map<string, number>();
  for (const q of approvedQuotes) byCat.set(String(q.category || "Uncategorised"), (byCat.get(String(q.category || "Uncategorised")) ?? 0) + num(q.amount));
  for (const p of data.purchases) {
    const k = `Purchases · ${p.category || "Other"}`;
    byCat.set(k, (byCat.get(k) ?? 0) + purchaseTotal(p));
  }
  const cats = [...byCat.entries()].filter(([, v]) => v > 0).sort((a, b) => b[1] - a[1]);
  const maxCat = cats[0]?.[1] ?? 0;

  // Jobs by status
  const jobStatuses = ["Not started", "In progress", "On hold", "Done"];

  // Recent activity
  const recent = COLLECTIONS.flatMap((col) => data[col.key].map((r) => ({ col, r })))
    .sort((a, b) => String(b.r.updatedAt).localeCompare(String(a.r.updatedAt)))
    .slice(0, 8);

  const milestones = [...data.milestones].sort((a, b) => String(a.target || "9999").localeCompare(String(b.target || "9999")));
  const msDone = milestones.filter((m) => m.status === "Done").length;

  async function saveSettings(e: React.FormEvent) {
    e.preventDefault();
    await run(() => actions.saveSettings({ officeName: form.officeName, budget: form.budget === "" ? null as unknown as number : Number(form.budget), moveInDate: form.moveInDate }));
    setEditing(false);
  }

  const titleOf = (c: CollectionKey, r: Rec) => {
    const col = COLLECTIONS.find((x) => x.key === c)!;
    return String(r[col.titleField] ?? "(untitled)");
  };

  return (
    <div className="overview">
      {/* Headline cards */}
      <div className="cards">
        <div className="card hero">
          <div className="card-label">Overall progress</div>
          <div className="card-value">{progress}%</div>
          <div className="bar big"><span style={{ width: `${progress}%` }} /></div>
          <div className="muted small">
            {jobsDone} of {jobs.length} jobs done
          </div>
        </div>
        <div className="card">
          <div className="card-label">Move-in</div>
          <div className="card-value">
            {daysToMoveIn === null ? "—" : daysToMoveIn > 0 ? `${daysToMoveIn} days` : daysToMoveIn === 0 ? "Today!" : "Moved in"}
          </div>
          <div className="muted small">{settings.moveInDate ? fmtDate(settings.moveInDate) : <button className="link inline" onClick={() => setEditing(true)}>Set a move-in date</button>}</div>
        </div>
        <div className="card">
          <div className="card-label">Budget left</div>
          <div className={`card-value ${budget && left < 0 ? "neg" : ""}`}>{budget ? fmtMoneyShort(left) : "—"}</div>
          {budget ? (
            <>
              <div className={`bar ${usedPct >= 100 ? "over" : usedPct > 85 ? "warn" : ""}`}><span style={{ width: `${usedPct}%` }} /></div>
              <div className="muted small">{Math.round((committed / budget) * 100)}% of {fmtMoneyShort(budget)} committed</div>
            </>
          ) : (
            <div className="muted small"><button className="link inline" onClick={() => setEditing(true)}>Set a budget</button></div>
          )}
        </div>
        <div className="card">
          <div className="card-label">Paid / to pay</div>
          <div className="card-value">{fmtMoneyShort(paid)}</div>
          <div className="muted small">{fmtMoney(outstanding)} still owed on approved quotes</div>
        </div>
      </div>

      <div className="stats">
        <button onClick={() => go("quotations")}><strong>{pendingQuotes}</strong> quotes to decide</button>
        <button onClick={() => go("snags")}><strong>{openSnags}</strong> open snags</button>
        <button onClick={() => go("purchases")}><strong>{itemsWaiting}</strong> items to order, arrive or move</button>
        <button onClick={() => go("vendors")}><strong>{waitingVendors.length}</strong> of {activeVendors.length} vendors waiting on something</button>
        <button onClick={() => setEditing((e) => !e)} className="settings-btn">⚙ Budget & dates</button>
      </div>

      {editing && (
        <form className="panel settings" onSubmit={saveSettings}>
          <label>
            <span>Office / project name</span>
            <input value={form.officeName} placeholder="e.g. ARx New HQ" onChange={(e) => setForm({ ...form, officeName: e.target.value })} />
          </label>
          <label>
            <span>Total budget (RM)</span>
            <input type="number" step="0.01" value={form.budget} onChange={(e) => setForm({ ...form, budget: e.target.value })} />
          </label>
          <label>
            <span>Target move-in date</span>
            <input type="date" value={form.moveInDate} onChange={(e) => setForm({ ...form, moveInDate: e.target.value })} />
          </label>
          <div className="settings-actions">
            <button type="button" className="btn ghost" onClick={() => setEditing(false)}>Cancel</button>
            <button className="btn primary">Save</button>
          </div>
        </form>
      )}

      <div className="grid2">
        <div className="panel">
          <div className="panel-head">
            <h3>Needs attention</h3>
            <span className="muted small">priority vendors, overdue & due in 14 days</span>
          </div>
          {attention.length === 0 && urgentVendors.length === 0 ? (
            <p className="muted">Nothing due in the next two weeks.</p>
          ) : (
            <ul className="list">
              {urgentVendors.slice(0, 6).map((v) => (
                <li key={"v" + v.id} onClick={() => go("vendors")}>
                  <Pill value={v.priority} />
                  <span className="grow">
                    {String(v.company)}
                    <span className="muted"> · {vendorWaiting(v).join(", ")}</span>
                  </span>
                </li>
              ))}
              {attention.slice(0, 10).map(({ c, r, date, overdue }) => (
                <li key={c + r.id} onClick={() => go(c)}>
                  <span className="tag">{COLLECTIONS.find((x) => x.key === c)!.singular}</span>
                  <span className="grow">{titleOf(c, r)}{c === "payments" && r.amount ? ` · ${fmtMoney(r.amount)}` : ""}</span>
                  <span className={overdue ? "late" : "muted"}>
                    {overdue ? `${-daysBetween(today, date)}d overdue` : daysBetween(today, date) === 0 ? "today" : `in ${daysBetween(today, date)}d`}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </div>

        <div className="panel">
          <div className="panel-head">
            <h3>Jobs by status</h3>
            <button className="link" onClick={() => go("jobs")}>Open jobs →</button>
          </div>
          {jobs.length === 0 ? (
            <p className="muted">No jobs yet. <button className="link inline" onClick={() => go("jobs")}>Add the first job</button></p>
          ) : (
            <>
              <div className="stack">
                {jobStatuses.map((s) => {
                  const n = jobs.filter((j) => j.status === s).length;
                  return n ? <span key={s} className={`seg s-${s.replace(/\s/g, "")}`} style={{ flex: n }} title={`${s}: ${n}`} /> : null;
                })}
              </div>
              <ul className="legend">
                {jobStatuses.map((s) => (
                  <li key={s}><Pill value={s} /> {jobs.filter((j) => j.status === s).length}</li>
                ))}
              </ul>
            </>
          )}
        </div>

        <div className="panel">
          <div className="panel-head">
            <h3>Committed spend</h3>
            <span className="muted small">{fmtMoney(committed)}</span>
          </div>
          {cats.length === 0 ? (
            <p className="muted">Approved quotations and purchases will show here.</p>
          ) : (
            <ul className="bars">
              {cats.slice(0, 10).map(([k, v]) => (
                <li key={k}>
                  <span className="bars-label">{k}</span>
                  <span className="bars-track"><span style={{ width: `${(v / maxCat) * 100}%` }} /></span>
                  <span className="bars-val">{fmtMoneyShort(v)}</span>
                </li>
              ))}
            </ul>
          )}
        </div>

        <div className="panel">
          <div className="panel-head">
            <h3>Milestones</h3>
            <button className="link" onClick={() => go("milestones")}>{milestones.length ? `${msDone}/${milestones.length} done →` : "Set up →"}</button>
          </div>
          {milestones.length === 0 ? (
            <p className="muted">Add key dates, or load a suggested list on the Milestones page.</p>
          ) : (
            <ol className="timeline">
              {milestones.slice(0, 8).map((m) => (
                <li key={m.id} className={m.status === "Done" ? "done" : isOverdue("milestones", m, today) ? "late-item" : ""}>
                  <span className="dot" />
                  <span className="grow">{String(m.title)}</span>
                  <span className="muted small">{fmtDate(m.target)}</span>
                </li>
              ))}
            </ol>
          )}
        </div>
      </div>

      <div className="panel">
        <div className="panel-head">
          <h3>Recent activity</h3>
        </div>
        {recent.length === 0 ? (
          <p className="muted">Changes from you and your partners will appear here.</p>
        ) : (
          <ul className="list">
            {recent.map(({ col, r }) => (
              <li key={col.key + r.id} onClick={() => go(col.key)}>
                <span className="tag">{col.icon} {col.singular}</span>
                <span className="grow">{titleOf(col.key, r)}</span>
                {col.statusField && asArray(r[col.statusField]).slice(-1).map((x) => <Pill key={x} value={x} />)}
                <span className="muted small nowrap">{timeAgo(r.updatedAt)}{r.updatedBy ? ` · ${r.updatedBy}` : ""}</span>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
