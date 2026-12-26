import { NextResponse } from "next/server";
import { put } from "@vercel/blob";
import { handleUpload, type HandleUploadBody } from "@vercel/blob/client";
import { blobConfigured, uploadMode, SERVER_UPLOAD_MAX } from "@/lib/blob";
import { FILE_PREFIX } from "@/lib/validate";
import { ROLE_HEADER } from "@/lib/auth";

// Only reachable when signed in (see proxy.ts).
//
// Two ways in:
// - JSON body: client-upload token request (needs BLOB_READ_WRITE_TOKEN; files go straight
//   from the browser to Blob, up to 25 MB).
// - multipart/form-data: the file comes through this function and is stored with put().
//   Works with Vercel's OIDC store connection too, but Vercel caps the request at ~4.5 MB.

const ALLOWED = [
  "application/pdf",
  "application/msword",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  "application/vnd.ms-excel",
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  "text/csv",
];
const allowedType = (t: string) => t.startsWith("image/") || ALLOWED.includes(t);

export async function GET() {
  return NextResponse.json({ mode: uploadMode(), serverMax: SERVER_UPLOAD_MAX });
}

export async function POST(request: Request) {
  if (!blobConfigured()) {
    return NextResponse.json(
      { error: "File storage isn't connected. Add a Blob store in Vercel → Storage, then redeploy." },
      { status: 500 }
    );
  }

  const ct = request.headers.get("content-type") || "";
  // The Purchases-only passcode may upload only to Purchases.
  const purchasesOnly = request.headers.get(ROLE_HEADER) === "purchases";

  if (ct.startsWith("multipart/form-data")) {
    try {
      const form = await request.formData();
      const file = form.get("file");
      const collection = purchasesOnly ? "purchases" : String(form.get("collection") || "misc").replace(/[^a-z]/g, "") || "misc";
      if (!(file instanceof File)) return NextResponse.json({ error: "No file received" }, { status: 400 });
      if (file.size > SERVER_UPLOAD_MAX) {
        return NextResponse.json({ error: `${file.name} is too large (max ${Math.floor(SERVER_UPLOAD_MAX / 1024 / 1024)} MB)` }, { status: 413 });
      }
      const type = file.type || "application/octet-stream";
      if (!allowedType(type)) return NextResponse.json({ error: `${file.name}: this file type isn't allowed` }, { status: 415 });
      const safe = file.name.replace(/[^\w.\-() ]+/g, "_").slice(0, 120) || "file";
      const blob = await put(`${FILE_PREFIX}${collection}/${safe}`, file, {
        access: "private",
        addRandomSuffix: true,
        contentType: type,
      });
      return NextResponse.json({ pathname: blob.pathname, url: blob.url, contentType: blob.contentType });
    } catch (e) {
      console.error("Upload failed", e);
      return NextResponse.json({ error: `Upload failed: ${(e as Error).message}` }, { status: 500 });
    }
  }

  if (uploadMode() !== "client") {
    return NextResponse.json({ error: "Direct uploads need BLOB_READ_WRITE_TOKEN; send the file as form data instead." }, { status: 400 });
  }
  const body = (await request.json()) as HandleUploadBody;
  try {
    const result = await handleUpload({
      body,
      request,
      onBeforeGenerateToken: async (pathname) => {
        if (!pathname.startsWith(purchasesOnly ? `${FILE_PREFIX}purchases/` : FILE_PREFIX)) throw new Error("Invalid upload path");
        return {
          allowedContentTypes: ["image/*", ...ALLOWED],
          maximumSizeInBytes: 25 * 1024 * 1024,
          addRandomSuffix: true,
        };
      },
    });
    return NextResponse.json(result);
  } catch (e) {
    console.error("Upload token failed", e);
    return NextResponse.json({ error: (e as Error).message }, { status: 400 });
  }
}
