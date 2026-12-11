import type { ViewerChip } from "@eee/schemas";

/**
 * Browser-side cache of the signed-in user's header chip (name, email, role, photo), so the
 * public header can show the avatar on first paint instead of flashing "Sign in" while
 * `/api/auth/session` loads. It is only trusted while the `eee_signed_in` hint cookie exists;
 * the session endpoint still refreshes it in the background.
 */
export const VIEWER_CHIP_QUERY_KEY = ["auth", "viewer-chip"] as const;
const STORAGE_KEY = "eee.viewer-chip";
const HINT_COOKIE_RE = /(?:^|;\s*)eee_signed_in=1(?:;|$)/;

export function hasSignedInHint(): boolean {
  return typeof document !== "undefined" && HINT_COOKIE_RE.test(document.cookie);
}

function isViewerChip(v: unknown): v is ViewerChip {
  if (!v || typeof v !== "object") return false;
  const o = v as Record<string, unknown>;
  return (
    typeof o.displayName === "string" &&
    typeof o.email === "string" &&
    typeof o.role === "string" &&
    (o.photoURL === null || typeof o.photoURL === "string")
  );
}

export function readCachedViewer(): ViewerChip | null {
  try {
    if (!hasSignedInHint()) {
      window.localStorage.removeItem(STORAGE_KEY);
      return null;
    }
    const parsed: unknown = JSON.parse(window.localStorage.getItem(STORAGE_KEY) ?? "null");
    return isViewerChip(parsed) ? parsed : null;
  } catch {
    return null;
  }
}

export function writeCachedViewer(viewer: ViewerChip | null): void {
  try {
    if (viewer) {
      const { displayName, email, role, photoURL } = viewer;
      window.localStorage.setItem(
        STORAGE_KEY,
        JSON.stringify({ displayName, email, role, photoURL }),
      );
    } else {
      window.localStorage.removeItem(STORAGE_KEY);
    }
  } catch {
    // Storage disabled (private mode, quota): the header just falls back to fetching.
  }
}

/** Pre-paint script for the public header: hides "Sign in / Join" when the hint cookie is set. */
export const SIGNED_IN_HINT_SCRIPT = `try{if(${HINT_COOKIE_RE.toString()}.test(document.cookie))document.documentElement.setAttribute("data-signed-in","")}catch(e){}`;
