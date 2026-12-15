import { del } from "@vercel/blob";

export function blobConfigured(): boolean {
  return !!(process.env.BLOB_READ_WRITE_TOKEN || process.env.BLOB_STORE_ID);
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
