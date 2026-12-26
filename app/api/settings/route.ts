import { NextResponse } from "next/server";
import { ROLE_HEADER } from "@/lib/auth";
import { getSettings, saveSettings, usingMemory } from "@/lib/db";
import { blobConfigured, uploadMode, SERVER_UPLOAD_MAX } from "@/lib/blob";
import type { Settings } from "@/lib/schema";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const role = req.headers.get(ROLE_HEADER) === "purchases" ? "purchases" : "full";
  return NextResponse.json({ settings: await getSettings(), usingMemory, filesEnabled: blobConfigured(), uploadMode: uploadMode(), serverUploadMax: SERVER_UPLOAD_MAX, role });
}

export async function PUT(req: Request) {
  const body = (await req.json().catch(() => ({}))) as Record<string, unknown>;
  const current = await getSettings();
  const next: Settings = { ...current };
  if ("budget" in body) {
    const n = Number(body.budget);
    next.budget = body.budget === null || body.budget === "" || !Number.isFinite(n) ? undefined : n;
  }
  if ("moveInDate" in body) {
    const d = String(body.moveInDate ?? "");
    next.moveInDate = /^\d{4}-\d{2}-\d{2}$/.test(d) ? d : undefined;
  }
  if ("officeName" in body) {
    next.officeName = String(body.officeName ?? "").trim().slice(0, 80) || undefined;
  }
  await saveSettings(next);
  return NextResponse.json({ settings: next });
}
