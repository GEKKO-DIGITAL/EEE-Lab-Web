// @vitest-environment node
import { describe, expect, it } from "vitest";

import type { EventPublic, NewsPublic, PaperPublic, PersonPublic } from "@eee/schemas";

import {
  absoluteUrl,
  buildBreadcrumbJsonLd,
  buildEventJsonLd,
  buildGoogleScholarMeta,
  buildNewsArticleJsonLd,
  buildOrganizationJsonLd,
  buildPaperJsonLd,
  buildPersonJsonLd,
  buildWebSiteJsonLd,
  serializeJsonLd,
} from "./seo";

describe("SEO & JSON-LD helpers", () => {
  it("escapes < characters in JSON-LD to prevent script-tag breakout", () => {
    const out = serializeJsonLd({ name: "</script><script>alert(1)</script>" });
    expect(out).not.toContain("</script>");
    expect(out).toContain("\\u003c/script>");
  });

  it("builds canonical absolute URLs cleanly", () => {
    expect(absoluteUrl("/papers/123")).toMatch(/\/papers\/123$/);
    expect(absoluteUrl("/")).not.toMatch(/\/\/$/);
    expect(absoluteUrl("https://example.com/img.webp")).toBe("https://example.com/img.webp");
  });

  it("builds ResearchOrganization, WebSite, and BreadcrumbList JSON-LD", () => {
    const org = buildOrganizationJsonLd();
    expect(org["@type"]).toBe("ResearchOrganization");
    expect(org.parentOrganization.name).toContain("International Islamic University Chittagong");

    const site = buildWebSiteJsonLd();
    expect(site["@type"]).toBe("WebSite");
    expect(site.potentialAction["@type"]).toBe("SearchAction");

    const bc = buildBreadcrumbJsonLd([
      { name: "Home", path: "/" },
      { name: "Leadership", path: "/leadership" },
    ]);
    expect(bc.itemListElement).toHaveLength(2);
    expect(bc.itemListElement[1]?.position).toBe(2);
  });

  it("builds Person JSON-LD with academic sameAs links and Google Scholar paper metadata", () => {
    const person = {
      id: "p1",
      slug: "dr-md-zahid-hasan",
      type: "teacher",
      firstName: "Dr. Md. Zahid",
      lastName: "Hasan",
      fullName: "Dr. Md. Zahid Hasan",
      designation: "Joint Director, MRSL",
      headline: "Associate Professor, Dept. of EEE, IIUC",
      bio: null,
      interests: ["DFT", "Perovskites"],
      links: {
        scholar: "https://scholar.google.com/citations?user=test",
        orcid: "https://orcid.org/0000-0000-0000-0000",
      },
      publicEmail: "zahid@iiuc.ac.bd",
      photoPath: "https://cdn.example.com/zahid.webp",
      currentPosition: null,
      currentOrganization: null,
    } as unknown as PersonPublic;

    const pLd = buildPersonJsonLd(person);
    expect(pLd["@type"]).toBe("Person");
    expect(pLd.sameAs).toHaveLength(2);
    expect(pLd.jobTitle).toBe("Joint Director, MRSL");

    const paper = {
      id: "paper-1",
      title: "DFT study of double perovskites",
      abstract: "First-principles investigation.",
      year: 2026,
      venue: "Materials Today Communications",
      type: "journal",
      doi: "10.1016/j.mtcomm.2026.000001",
      externalUrl: null,
      authors: [
        {
          personId: "p1",
          name: "Dr. Md. Zahid Hasan",
          slug: "dr-md-zahid-hasan",
          order: 0,
          external: false,
          corresponding: true,
        },
      ],
      authorIds: ["p1"],
      authorNames: ["Dr. Md. Zahid Hasan"],
      tags: ["DFT", "Perovskites"],
      hasPdf: false,
    } as unknown as PaperPublic;

    const paperLd = buildPaperJsonLd(paper, [person]);
    expect(paperLd["@type"]).toBe("ScholarlyArticle");
    expect(paperLd.identifier?.value).toBe("10.1016/j.mtcomm.2026.000001");

    const scholarMeta = buildGoogleScholarMeta(paper);
    expect(scholarMeta.citation_title).toBe(paper.title);
    expect(scholarMeta.citation_journal_title).toBe(paper.venue);
    expect(scholarMeta.citation_doi).toBe(paper.doi);
    expect(scholarMeta.citation_author).toEqual(["Dr. Md. Zahid Hasan"]);
  });

  it("builds NewsArticle and Event JSON-LD with attendance modes", () => {
    const news = {
      slug: "portal-launch",
      title: "Official Launch of MRSL Portal",
      excerpt: "Centralized research portal launched.",
      publishedAt: "2026-12-12T04:00:00.000Z",
      updatedAt: "2026-12-12T04:00:00.000Z",
      authorName: "MRSL Admin",
      coverUrl: "https://cdn.example.com/news.webp",
    } as unknown as NewsPublic;
    const newsLd = buildNewsArticleJsonLd(news);
    expect(newsLd["@type"]).toBe("NewsArticle");
    expect(newsLd.image).toEqual(["https://cdn.example.com/news.webp"]);

    const ev = {
      slug: "dft-workshop",
      title: "DFT Workshop 2026",
      summary: "Hands-on materials simulation seminar.",
      startAt: "2026-12-15T09:00:00+06:00",
      endAt: "2026-12-15T13:00:00+06:00",
      format: "hybrid",
      isOnline: true,
      location: "EEE Seminar Room, IIUC",
      coverUrl: null,
    } as unknown as EventPublic;
    const evLd = buildEventJsonLd(ev, []);
    expect(evLd["@type"]).toBe("Event");
    expect(evLd.eventAttendanceMode).toBe("https://schema.org/MixedEventAttendanceMode");
    expect(Array.isArray(evLd.location)).toBe(true);
  });
});
