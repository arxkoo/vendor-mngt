import { NextResponse } from "next/server";
import { getCollection } from "@/lib/schema";
import { listRecords, saveRecord } from "@/lib/db";
import { cleanInput, cleanName, missingRequired } from "@/lib/validate";

export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ collection: string }> };

export async function GET(_req: Request, ctx: Ctx) {
  const { collection } = await ctx.params;
  const col = getCollection(collection);
  if (!col) return NextResponse.json({ error: "Unknown list" }, { status: 404 });
  return NextResponse.json({ records: await listRecords(col.key) });
}

export async function POST(req: Request, ctx: Ctx) {
  const { collection } = await ctx.params;
  const col = getCollection(collection);
  if (!col) return NextResponse.json({ error: "Unknown list" }, { status: 404 });

  const body = (await req.json().catch(() => ({}))) as Record<string, unknown>;
  const data = cleanInput(col, body);
  const err = missingRequired(col, data);
  if (err) return NextResponse.json({ error: err }, { status: 400 });

  const now = new Date().toISOString();
  const rec = {
    ...data,
    id: crypto.randomUUID(),
    createdAt: now,
    updatedAt: now,
    updatedBy: cleanName(body.__by),
  };
  await saveRecord(col.key, rec);
  return NextResponse.json({ record: rec }, { status: 201 });
}
