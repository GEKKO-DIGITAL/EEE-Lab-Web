import { describe, expect, it } from "vitest";

import { isTrackableNavigation } from "./navigation";

const click = {
  button: 0,
  metaKey: false,
  ctrlKey: false,
  shiftKey: false,
  altKey: false,
  defaultPrevented: false,
};
const here = { origin: "https://eee.example", pathname: "/news", search: "" };

describe("isTrackableNavigation", () => {
  it("tracks a plain internal link to another page", () => {
    expect(isTrackableNavigation(click, { href: "/papers" }, here)).toBe(true);
    expect(isTrackableNavigation(click, { href: "https://eee.example/events?x=1" }, here)).toBe(
      true,
    );
  });

  it("ignores the current page, hash jumps and external links", () => {
    expect(isTrackableNavigation(click, { href: "/news" }, here)).toBe(false);
    expect(isTrackableNavigation(click, { href: "/news#top" }, here)).toBe(false);
    expect(isTrackableNavigation(click, { href: "https://elsewhere.test/news" }, here)).toBe(false);
    expect(isTrackableNavigation(click, { href: "mailto:office@eee.example" }, here)).toBe(false);
  });

  it("ignores new-tab, modified, prevented and download clicks", () => {
    expect(isTrackableNavigation({ ...click, ctrlKey: true }, { href: "/papers" }, here)).toBe(
      false,
    );
    expect(isTrackableNavigation({ ...click, button: 1 }, { href: "/papers" }, here)).toBe(false);
    expect(
      isTrackableNavigation({ ...click, defaultPrevented: true }, { href: "/papers" }, here),
    ).toBe(false);
    expect(isTrackableNavigation(click, { href: "/papers", target: "_blank" }, here)).toBe(false);
    expect(isTrackableNavigation(click, { href: "/x.pdf", hasDownload: true }, here)).toBe(false);
  });
});
