export type UploadResponse<T> =
  { ok: true; data: T } | { ok: false; error: { title: string; description: string } };

/**
 * Shared multipart file uploader for client components. Sends `file` in FormData
 * to `url` and normalises the server's `{ ok, data | error }` JSON envelope.
 */
export async function uploadFile<T = unknown>(
  url: string,
  file: File,
  fallbackError = "We couldn't upload that file. Check your connection and try again.",
): Promise<{ ok: true; data: T } | { ok: false; error: string }> {
  const body = new FormData();
  body.set("file", file);
  try {
    const res = await fetch(url, { method: "POST", body });
    const json = (await res.json()) as UploadResponse<T>;
    if (!json.ok) {
      return { ok: false, error: json.error.description };
    }
    return { ok: true, data: json.data };
  } catch {
    return { ok: false, error: fallbackError };
  }
}
