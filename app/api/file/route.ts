import { get } from "@vercel/blob";
import { blobConfigured } from "@/lib/blob";
import { FILE_PREFIX } from "@/lib/validate";
import { ROLE_HEADER } from "@/lib/auth";

export const dynamic = "force-dynamic";

// Streams a private file to a signed-in user. /api/file?p=<pathname>[&download=1]
export async function GET(req: Request) {
  const url = new URL(req.url);
  const pathname = url.searchParams.get("p") || "";
  const purchasesOnly = req.headers.get(ROLE_HEADER) === "purchases";
  if (!pathname.startsWith(purchasesOnly ? `${FILE_PREFIX}purchases/` : FILE_PREFIX) || pathname.includes("..")) {
    return new Response("Not found", { status: 404 });
  }
  if (!blobConfigured()) return new Response("File storage isn't connected", { status: 500 });

  const result = await get(pathname, { access: "private" });
  if (!result || result.statusCode !== 200) return new Response("Not found", { status: 404 });

  const name = (url.searchParams.get("name") || pathname.split("/").pop() || "file").replace(/["\r\n]/g, "");
  const disposition = url.searchParams.get("download") ? "attachment" : "inline";
  return new Response(result.stream, {
    headers: {
      "Content-Type": result.blob.contentType || "application/octet-stream",
      "Content-Disposition": `${disposition}; filename="${name.replace(/[^\x20-\x7e]/g, "_")}"; filename*=UTF-8''${encodeURIComponent(name)}`,
      "Cache-Control": "private, max-age=300",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
