import { del } from "@vercel/blob";

/** Vercel caps a function's request body at about 4.5 MB. */
export const SERVER_UPLOAD_MAX = 4 * 1024 * 1024;

export type UploadMode = "client" | "server" | "none";

export function blobConfigured(): boolean {
  return !!(process.env.BLOB_READ_WRITE_TOKEN || process.env.BLOB_STORE_ID);
}

/**
 * "client": the browser uploads straight to Blob (needs BLOB_READ_WRITE_TOKEN, up to 25 MB).
 * "server": files go through /api/upload (works with Vercel's OIDC store connection, up to 4 MB).
 */
export function uploadMode(): UploadMode {
  if (process.env.BLOB_READ_WRITE_TOKEN) return "client";
  if (process.env.BLOB_STORE_ID) return "server";
  return "none";
}

/** Best-effort delete of files that are no longer referenced. */
export async function deleteFiles(pathnames: string[]): Promise<void> {
  if (!pathnames.length || !blobConfigured()) return;
  try {
    await del(pathnames);
  } catch (e) {
    console.error("Could not delete files", e);
  }
}
