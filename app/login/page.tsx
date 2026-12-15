"use client";

import { useState } from "react";

export default function LoginPage() {
  const [passcode, setPasscode] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError("");
    const res = await fetch("/api/login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ passcode }),
    });
    if (res.ok) {
      window.location.href = "/";
    } else {
      const j = await res.json().catch(() => ({}));
      setError(j.error || "Could not sign in");
      setBusy(false);
    }
  }

  return (
    <main className="login">
      <form className="login-card" onSubmit={submit}>
        <div className="brand big">
          <span className="brand-mark">🏗️</span>
          <div>
            <div className="brand-title">New Office Tracker</div>
            <div className="muted small">Enter the team passcode to continue</div>
          </div>
        </div>
        <input
          type="password"
          autoFocus
          placeholder="Passcode"
          value={passcode}
          onChange={(e) => setPasscode(e.target.value)}
        />
        {error && <div className="error">{error}</div>}
        <button className="btn primary" disabled={busy || !passcode}>
          {busy ? "Checking…" : "Open tracker"}
        </button>
      </form>
    </main>
  );
}
