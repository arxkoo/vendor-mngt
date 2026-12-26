"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { COLLECTIONS, COLLECTION_KEYS, type CollectionKey, type Rec, type Settings } from "@/lib/schema";
import Overview from "./Overview";
import DataTable from "./DataTable";

export type DataMap = Record<CollectionKey, Rec[]>;
type View = "overview" | CollectionKey;

const emptyData = () => Object.fromEntries(COLLECTION_KEYS.map((k) => [k, []])) as unknown as DataMap;

async function api<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, {
    ...init,
    headers: { "Content-Type": "application/json", ...(init?.headers || {}) },
    cache: "no-store",
  });
  if (res.status === 401) {
    window.location.href = "/login";
    throw new Error("Signed out");
  }
  const j = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(j.error || `Request failed (${res.status})`);
  return j as T;
}

export default function Tracker() {
  const [data, setData] = useState<DataMap>(emptyData);
  const [settings, setSettings] = useState<Settings>({});
  const [loaded, setLoaded] = useState(false);
  const [usingMemory, setUsingMemory] = useState(false);
  const [upload, setUpload] = useState<UploadInfo>({ mode: "none", serverMax: 4 * 1024 * 1024 });
  const [view, setView] = useState<View>("overview");
  const [role, setRole] = useState<"full" | "purchases">("full");
  const [name, setName] = useState("");
  const [toast, setToast] = useState<{ msg: string; kind: "ok" | "err" } | null>(null);
  const [navOpen, setNavOpen] = useState(false);
  const toastTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const notify = useCallback((msg: string, kind: "ok" | "err" = "ok") => {
    setToast({ msg, kind });
    if (toastTimer.current) clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setToast(null), 3200);
  }, []);

  const loadAll = useCallback(async () => {
    try {
      const s = await api<{ settings: Settings; usingMemory: boolean; uploadMode: UploadInfo["mode"]; serverUploadMax: number; role?: "full" | "purchases" }>("/api/settings");
      const r = s.role === "purchases" ? "purchases" : "full";
      // The Purchases-only passcode loads (and may only load) the Purchases list.
      const keys: CollectionKey[] = r === "purchases" ? ["purchases"] : COLLECTION_KEYS;
      const lists = await Promise.all(keys.map((k) => api<{ records: Rec[] }>(`/api/data/${k}`).then((x) => [k, x.records] as const)));
      setData({ ...emptyData(), ...(Object.fromEntries(lists) as Partial<DataMap>) });
      setRole(r);
      if (r === "purchases") setView("purchases");
      setSettings(s.settings);
      setUsingMemory(s.usingMemory);
      setUpload({ mode: s.uploadMode ?? "none", serverMax: s.serverUploadMax ?? 4 * 1024 * 1024 });
      setLoaded(true);
    } catch (e) {
      notify((e as Error).message, "err");
    }
  }, [notify]);

  // Initial load, restore name and last view.
  useEffect(() => {
    setName(localStorage.getItem("office_name") || "");
    const v = (location.hash.slice(1) || "overview") as View;
    if (v === "overview" || COLLECTION_KEYS.includes(v as CollectionKey)) setView(v);
    loadAll();
  }, [loadAll]);

  // Keep partners' edits in sync: refresh on focus and every 30s while visible.
  useEffect(() => {
    const onFocus = () => loadAll();
    window.addEventListener("focus", onFocus);
    const t = setInterval(() => {
      if (document.visibilityState === "visible") loadAll();
    }, 30_000);
    return () => {
      window.removeEventListener("focus", onFocus);
      clearInterval(t);
    };
  }, [loadAll]);

  function go(v: View) {
    if (role === "purchases") v = "purchases";
    setView(v);
    setNavOpen(false);
    history.replaceState(null, "", v === "overview" ? "/" : `#${v}`);
    window.scrollTo({ top: 0 });
  }

  function askName() {
    const n = prompt("Your name (shown as 'updated by' on your changes):", name);
    if (n !== null) {
      const clean = n.trim().slice(0, 60);
      setName(clean);
      localStorage.setItem("office_name", clean);
    }
  }

  const actions = useMemo(
    () => ({
      async create(c: CollectionKey, values: Record<string, unknown>) {
        const { record } = await api<{ record: Rec }>(`/api/data/${c}`, {
          method: "POST",
          body: JSON.stringify({ ...values, __by: name }),
        });
        setData((d) => ({ ...d, [c]: [...d[c], record] }));
        notify("Saved");
        return record;
      },
      async update(c: CollectionKey, id: string, values: Record<string, unknown>) {
        const { record } = await api<{ record: Rec }>(`/api/data/${c}/${id}`, {
          method: "PUT",
          body: JSON.stringify({ ...values, __by: name }),
        });
        setData((d) => ({ ...d, [c]: d[c].map((r) => (r.id === id ? record : r)) }));
        notify("Saved");
        return record;
      },
      async remove(c: CollectionKey, id: string) {
        await api(`/api/data/${c}/${id}`, { method: "DELETE" });
        setData((d) => ({ ...d, [c]: d[c].filter((r) => r.id !== id) }));
        notify("Deleted");
      },
      async saveSettings(patch: Partial<Settings>) {
        const { settings: s } = await api<{ settings: Settings }>("/api/settings", {
          method: "PUT",
          body: JSON.stringify(patch),
        });
        setSettings(s);
        notify("Saved");
      },
    }),
    [name, notify]
  );

  const runAction = useCallback(
    async <T,>(fn: () => Promise<T>): Promise<T | undefined> => {
      try {
        return await fn();
      } catch (e) {
        notify((e as Error).message, "err");
        loadAll();
        return undefined;
      }
    },
    [notify, loadAll]
  );

  async function logout() {
    await fetch("/api/logout", { method: "POST" });
    window.location.href = "/login";
  }

  async function copyLink() {
    try {
      await navigator.clipboard.writeText(location.origin);
      notify("Link copied. Share it with the passcode.");
    } catch {
      prompt("Copy this link:", location.origin);
    }
  }

  const shownView: View = role === "purchases" ? "purchases" : view;
  const current = shownView === "overview" ? null : COLLECTIONS.find((c) => c.key === shownView)!;
  const navCollections = role === "purchases" ? COLLECTIONS.filter((c) => c.key === "purchases") : COLLECTIONS;
  const officeName = settings.officeName || "New Office";

  return (
    <div className="app">
      <aside className={`sidebar ${navOpen ? "open" : ""}`}>
        <div className="brand">
          <span className="brand-mark">🏗️</span>
          <div>
            <div className="brand-title">{officeName}</div>
            <div className="muted small">{role === "purchases" ? "Purchases access" : "Progress tracker"}</div>
          </div>
        </div>
        <nav>
          {role === "full" && (
            <button className={shownView === "overview" ? "active" : ""} onClick={() => go("overview")}>
              <span>📊</span> Overview
            </button>
          )}
          {navCollections.map((c) => (
            <button key={c.key} className={shownView === c.key ? "active" : ""} onClick={() => go(c.key)}>
              <span>{c.icon}</span> {c.label}
              <em>{data[c.key].length || ""}</em>
            </button>
          ))}
        </nav>
        <div className="sidebar-foot">
          <button className="link" onClick={askName}>
            👤 {name ? name : "Set your name"}
          </button>
          <button className="link" onClick={copyLink}>🔗 Copy share link</button>
          <button className="link" onClick={logout}>↩ Sign out</button>
        </div>
      </aside>
      {navOpen && <div className="scrim" onClick={() => setNavOpen(false)} />}

      <main className="content">
        <header className="topbar">
          <button className="menu-btn" onClick={() => setNavOpen(true)} aria-label="Menu">☰</button>
          <div>
            <h1>{current ? `${current.icon} ${current.label}` : `📊 ${officeName} — Overview`}</h1>
            <p className="muted">{current ? current.description : "Where the new office stands today."}</p>
          </div>
          <button className="btn ghost" onClick={loadAll} title="Refresh">⟳</button>
        </header>

        {usingMemory && (
          <div className="banner warn">
            No database connected: changes are kept in memory only and will be lost. Add Upstash Redis from your
            Vercel project&apos;s Storage tab, then redeploy.
          </div>
        )}
        {loaded && !name && (
          <div className="banner">
            Tip: <button className="link inline" onClick={askName}>set your name</button> so partners can see who
            updated what.
          </div>
        )}

        {!loaded ? (
          <div className="loading">Loading…</div>
        ) : current ? (
          <DataTable key={current.key} col={current} data={data} actions={actions} run={runAction} upload={upload} name={name} />
        ) : (
          <Overview data={data} settings={settings} actions={actions} run={runAction} go={go} />
        )}
      </main>

      {toast && <div className={`toast ${toast.kind}`}>{toast.msg}</div>}
    </div>
  );
}

export type Actions = {
  create: (c: CollectionKey, v: Record<string, unknown>) => Promise<Rec>;
  update: (c: CollectionKey, id: string, v: Record<string, unknown>) => Promise<Rec>;
  remove: (c: CollectionKey, id: string) => Promise<void>;
  saveSettings: (p: Partial<Settings>) => Promise<void>;
};

export type UploadInfo = { mode: "client" | "server" | "none"; serverMax: number };

export type Run = <T>(fn: () => Promise<T>) => Promise<T | undefined>;
