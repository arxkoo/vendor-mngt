import { NextResponse } from "next/server";
import { handleUpload, type HandleUploadBody } from "@vercel/blob/client";
import { blobConfigured } from "@/lib/blob";
import { FILE_PREFIX } from "@/lib/validate";

// Issues short-lived upload tokens. Only reachable when signed in (see proxy.ts).
export async function POST(request: Request) {
  if (!blobConfigured()) {
    return NextResponse.json(
      { error: "File storage isn't connected. Add a Blob store in Vercel → Storage, then redeploy." },
      { status: 500 }
    );
  }
  const body = (await request.json()) as HandleUploadBody;
  try {
    const result = await handleUpload({
      body,
      request,
      onBeforeGenerateToken: async (pathname) => {
        if (!pathname.startsWith(FILE_PREFIX)) throw new Error("Invalid upload path");
        return {
          allowedContentTypes: [
            "application/pdf",
            "image/*",
            "application/msword",
            "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
            "application/vnd.ms-excel",
            "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
            "text/csv",
          ],
          maximumSizeInBytes: 25 * 1024 * 1024,
          addRandomSuffix: true,
        };
      },
    });
    return NextResponse.json(result);
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message }, { status: 400 });
  }
}
