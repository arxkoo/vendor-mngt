import { NextResponse } from "next/server";
import { getCollection } from "@/lib/schema";
import { deleteRecord, getRecord, saveRecord } from "@/lib/db";
import { cleanInput, cleanName, filesOf, missingRequired } from "@/lib/validate";
import { deleteFiles } from "@/lib/blob";

export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ collection: string; id: string }> };

export async function PUT(req: Request, ctx: Ctx) {
  const { collection, id } = await ctx.params;
  const col = getCollection(collection);
  if (!col) return NextResponse.json({ error: "Unknown list" }, { status: 404 });

  const existing = await getRecord(col.key, id);
  if (!existing) return NextResponse.json({ error: "This entry was deleted by someone else." }, { status: 404 });

  const body = (await req.json().catch(() => ({}))) as Record<string, unknown>;
  const rec = {
    ...existing,
    ...cleanInput(col, body),
    id,
    updatedAt: new Date().toISOString(),
    updatedBy: cleanName(body.__by) ?? existing.updatedBy,
  };
  const err = missingRequired(col, rec);
  if (err) return NextResponse.json({ error: err }, { status: 400 });

  await saveRecord(col.key, rec);

  // Remove files that were taken off this entry.
  const kept = new Set(filesOf(col, rec));
  await deleteFiles(filesOf(col, existing).filter((p) => !kept.has(p)));

  return NextResponse.json({ record: rec });
}

export async function DELETE(_req: Request, ctx: Ctx) {
  const { collection, id } = await ctx.params;
  const col = getCollection(collection);
  if (!col) return NextResponse.json({ error: "Unknown list" }, { status: 404 });
  const existing = await getRecord(col.key, id);
  await deleteRecord(col.key, id);
  await deleteFiles(filesOf(col, existing));
  return NextResponse.json({ ok: true });
}
