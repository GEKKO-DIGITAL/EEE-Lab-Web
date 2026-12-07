/**
 * Decides whether a click on a link starts an in-app page change that should
 * show the route progress bar. Pure so it can be unit-tested.
 */
export type ClickInfo = {
  button: number;
  metaKey: boolean;
  ctrlKey: boolean;
  shiftKey: boolean;
  altKey: boolean;
  defaultPrevented: boolean;
};

export type AnchorInfo = {
  href: string;
  target?: string | null;
  hasDownload?: boolean;
};

export function isTrackableNavigation(
  click: ClickInfo,
  anchor: AnchorInfo,
  current: { origin: string; pathname: string; search: string },
): boolean {
  if (click.defaultPrevented || click.button !== 0) return false;
  if (click.metaKey || click.ctrlKey || click.shiftKey || click.altKey) return false;
  if (anchor.hasDownload) return false;
  if (anchor.target && anchor.target !== "_self") return false;

  let url: URL;
  try {
    url = new URL(anchor.href, current.origin);
  } catch {
    return false;
  }
  if (url.origin !== current.origin) return false;
  if (url.protocol !== "http:" && url.protocol !== "https:") return false;
  // Same page (including hash-only jumps) is not a page change.
  return url.pathname !== current.pathname || url.search !== current.search;
}
