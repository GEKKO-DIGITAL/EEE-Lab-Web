import type { Metadata } from "next";

import type {
  EventPublic,
  NewsPublic,
  PaperPublic,
  PersonPublic,
  SiteSettings,
} from "@eee/schemas";
import { PAPER_TYPE_LABEL, resolveEventFormat } from "@eee/schemas";

import { siteConfig } from "@/config/site";

/** Canonical base origin without trailing slash. */
export function siteOrigin(): string {
  return siteConfig.url.replace(/\/$/, "");
}

/** Build an absolute canonical URL for a site path (or pass through an existing https URL). */
export function absoluteUrl(pathOrUrl: string): string {
  if (/^https?:\/\//i.test(pathOrUrl)) return pathOrUrl;
  const p = pathOrUrl.startsWith("/") ? pathOrUrl : `/${pathOrUrl}`;
  return `${siteOrigin()}${p === "/" ? "" : p}`;
}

/**
 * Safely serialize JSON-LD for embedding inside `<script type="application/ld+json">`.
 * Escapes `<` to `\u003c` so user-authored titles/bios can never break out of the script tag.
 */
export function serializeJsonLd(data: unknown): string {
  return JSON.stringify(data).replace(/</g, "\\u003c");
}

/** Resolve an image URL to an absolute HTTPS/HTTP URL suitable for OpenGraph/JSON-LD, or null. */
export function seoImageUrl(url: string | null | undefined): string | null {
  if (!url) return null;
  if (/^https?:\/\//i.test(url)) return url;
  if (url.startsWith("/")) return absoluteUrl(url);
  return null;
}

export type BreadcrumbItem = { name: string; path: string };

export function buildBreadcrumbJsonLd(items: BreadcrumbItem[]) {
  return {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: items.map((item, idx) => ({
      "@type": "ListItem",
      position: idx + 1,
      name: item.name,
      item: absoluteUrl(item.path),
    })),
  };
}

export function buildOrganizationJsonLd(settings?: Partial<SiteSettings> | null) {
  const origin = siteOrigin();
  const social = settings?.social;
  const sameAs = [social?.facebook, social?.linkedin, social?.youtube, social?.twitter].filter(
    (v): v is string => Boolean(v && /^https?:\/\//i.test(v)),
  );
  const email = settings?.contactEmail || siteConfig.contact.email;
  const phone = settings?.contactPhone || siteConfig.contact.phone;
  const address = settings?.address || siteConfig.contact.address;

  return {
    "@context": "https://schema.org",
    "@type": "ResearchOrganization",
    "@id": `${origin}/#organization`,
    name: settings?.name || siteConfig.name,
    alternateName: settings?.shortName || siteConfig.shortName,
    description: siteConfig.description,
    url: origin,
    logo: `${origin}/icon.svg`,
    image: `${origin}/opengraph-image`,
    ...(email ? { email } : {}),
    ...(phone ? { telephone: phone } : {}),
    address: {
      "@type": "PostalAddress",
      streetAddress: address,
      addressLocality: "Chattogram",
      addressCountry: "BD",
    },
    parentOrganization: {
      "@type": "CollegeOrUniversity",
      name: siteConfig.institution,
      department: {
        "@type": "EducationalOrganization",
        name: siteConfig.department,
      },
    },
    ...(sameAs.length > 0 ? { sameAs } : {}),
  };
}

export function buildWebSiteJsonLd(settings?: Partial<SiteSettings> | null) {
  const origin = siteOrigin();
  return {
    "@context": "https://schema.org",
    "@type": "WebSite",
    "@id": `${origin}/#website`,
    name: settings?.name || siteConfig.name,
    alternateName: settings?.shortName || siteConfig.shortName,
    url: origin,
    publisher: { "@id": `${origin}/#organization` },
    potentialAction: {
      "@type": "SearchAction",
      target: {
        "@type": "EntryPoint",
        urlTemplate: `${origin}/search?q={search_term_string}`,
      },
      "query-input": "required name=search_term_string",
    },
  };
}

export function buildPersonJsonLd(person: PersonPublic) {
  const origin = siteOrigin();
  const url = absoluteUrl(`/people/${person.slug}`);
  const image = seoImageUrl(person.photoPath);
  const sameAs = Object.values(person.links ?? {}).filter(
    (v): v is string => typeof v === "string" && /^https?:\/\//i.test(v),
  );
  const jobTitle =
    person.designation ||
    person.currentPosition ||
    (person.type === "student"
      ? "Student Researcher"
      : person.type === "alumni"
        ? "Alumni"
        : undefined);

  return {
    "@context": "https://schema.org",
    "@type": "Person",
    "@id": `${url}#person`,
    name: person.fullName,
    givenName: person.firstName,
    familyName: person.lastName,
    url,
    ...(jobTitle ? { jobTitle } : {}),
    ...(person.headline || person.bio
      ? { description: (person.headline || person.bio || "").slice(0, 300) }
      : {}),
    ...(image ? { image } : {}),
    ...(person.publicEmail ? { email: `mailto:${person.publicEmail}` } : {}),
    affiliation: {
      "@type": "ResearchOrganization",
      "@id": `${origin}/#organization`,
      name: siteConfig.name,
    },
    ...(person.currentOrganization
      ? { worksFor: { "@type": "Organization", name: person.currentOrganization } }
      : {}),
    ...(person.interests.length > 0 ? { knowsAbout: person.interests.slice(0, 15) } : {}),
    ...(sameAs.length > 0 ? { sameAs } : {}),
  };
}

export function buildPaperJsonLd(paper: PaperPublic, authors: PersonPublic[]) {
  const origin = siteOrigin();
  const url = absoluteUrl(`/papers/${paper.id}`);
  const byId = new Map(authors.map((a) => [a.id, a]));
  const doiUrl = paper.doi ? `https://doi.org/${paper.doi}` : null;

  return {
    "@context": "https://schema.org",
    "@type": "ScholarlyArticle",
    "@id": `${url}#article`,
    headline: paper.title,
    name: paper.title,
    url,
    datePublished: String(paper.year),
    ...(paper.abstract ? { abstract: paper.abstract.slice(0, 1500) } : {}),
    author: paper.authors.map((a) => {
      const person = a.personId ? byId.get(a.personId) : undefined;
      return person
        ? {
            "@type": "Person",
            name: person.fullName,
            url: absoluteUrl(`/people/${person.slug}`),
          }
        : { "@type": "Person", name: a.name };
    }),
    ...(paper.venue
      ? {
          isPartOf: {
            "@type": paper.type === "conference" ? "PublicationEvent" : "Periodical",
            name: paper.venue,
          },
        }
      : {}),
    ...(paper.doi
      ? {
          identifier: {
            "@type": "PropertyValue",
            propertyID: "DOI",
            value: paper.doi,
          },
        }
      : {}),
    ...(doiUrl || paper.externalUrl ? { sameAs: doiUrl ?? paper.externalUrl } : {}),
    ...(paper.tags.length > 0 ? { keywords: paper.tags.join(", ") } : {}),
    publisher: { "@id": `${origin}/#organization` },
  };
}

/** Highwire Press meta tags read by Google Scholar to index lab papers. */
export function buildGoogleScholarMeta(paper: PaperPublic): NonNullable<Metadata["other"]> {
  const meta: Record<string, string | string[]> = {
    citation_title: paper.title,
    citation_publication_date: String(paper.year),
    citation_public_url: absoluteUrl(`/papers/${paper.id}`),
  };
  if (paper.authorNames.length > 0) {
    meta.citation_author = paper.authorNames;
  }
  if (paper.venue) {
    if (paper.type === "conference") meta.citation_conference_title = paper.venue;
    else if (paper.type === "thesis")
      meta.citation_dissertation_institution = siteConfig.institution;
    else meta.citation_journal_title = paper.venue;
  }
  if (paper.doi) meta.citation_doi = paper.doi;
  if (paper.tags.length > 0) meta.citation_keywords = paper.tags.join("; ");
  return meta;
}

export function buildNewsArticleJsonLd(item: NewsPublic) {
  const origin = siteOrigin();
  const url = absoluteUrl(`/news/${item.slug}`);
  const image = seoImageUrl(item.coverUrl) ?? `${origin}/opengraph-image`;

  return {
    "@context": "https://schema.org",
    "@type": "NewsArticle",
    "@id": `${url}#article`,
    headline: item.title,
    description: item.excerpt || siteConfig.description,
    url,
    mainEntityOfPage: url,
    image: [image],
    ...(item.publishedAt ? { datePublished: item.publishedAt } : {}),
    ...(item.updatedAt ? { dateModified: item.updatedAt } : {}),
    author: item.authorName
      ? { "@type": "Person", name: item.authorName }
      : { "@id": `${origin}/#organization` },
    publisher: {
      "@type": "Organization",
      "@id": `${origin}/#organization`,
      name: siteConfig.name,
      logo: {
        "@type": "ImageObject",
        url: `${origin}/icon.svg`,
      },
    },
  };
}

export function buildEventJsonLd(event: EventPublic, organizers: PersonPublic[]) {
  const origin = siteOrigin();
  const url = absoluteUrl(`/events/${event.slug}`);
  const image = seoImageUrl(event.coverUrl) ?? `${origin}/opengraph-image`;

  const fmt = resolveEventFormat(event);
  const attendanceMode =
    fmt === "online"
      ? "https://schema.org/OnlineEventAttendanceMode"
      : fmt === "hybrid"
        ? "https://schema.org/MixedEventAttendanceMode"
        : "https://schema.org/OfflineEventAttendanceMode";

  const virtualLocation =
    fmt === "online" || fmt === "hybrid"
      ? {
          "@type": "VirtualLocation",
          url,
        }
      : null;

  const physicalLocation =
    fmt === "onsite" || fmt === "hybrid"
      ? {
          "@type": "Place",
          name: event.location || siteConfig.department,
          address: {
            "@type": "PostalAddress",
            streetAddress: event.location || siteConfig.contact.address,
            addressLocality: "Chattogram",
            addressCountry: "BD",
          },
        }
      : null;

  const location =
    virtualLocation && physicalLocation
      ? [physicalLocation, virtualLocation]
      : (physicalLocation ?? virtualLocation);

  return {
    "@context": "https://schema.org",
    "@type": "Event",
    "@id": `${url}#event`,
    name: event.title,
    ...(event.summary ? { description: event.summary } : {}),
    url,
    startDate: event.startAt,
    ...(event.endAt ? { endDate: event.endAt } : {}),
    eventStatus: "https://schema.org/EventScheduled",
    eventAttendanceMode: attendanceMode,
    ...(location ? { location } : {}),
    image: [image],
    organizer:
      organizers.length > 0
        ? organizers.map((o) => ({
            "@type": "Person",
            name: o.fullName,
            url: absoluteUrl(`/people/${o.slug}`),
          }))
        : { "@id": `${origin}/#organization` },
  };
}

/** Shared helper for clean index-page metadata with canonical + OpenGraph + Twitter. */
export function buildPageMetadata(opts: {
  title: string;
  description: string;
  path: string;
  image?: string | null;
}): Metadata {
  const canonical = opts.path;
  const img = seoImageUrl(opts.image);
  return {
    title: opts.title,
    description: opts.description,
    alternates: { canonical },
    openGraph: {
      title: `${opts.title} · ${siteConfig.shortName}`,
      description: opts.description,
      url: canonical,
      ...(img ? { images: [{ url: img, alt: opts.title }] } : {}),
    },
    twitter: {
      card: "summary_large_image",
      title: `${opts.title} · ${siteConfig.shortName}`,
      description: opts.description,
      ...(img ? { images: [img] } : {}),
    },
  };
}

export function paperDescription(paper: Pick<PaperPublic, "abstract" | "venue" | "type" | "year">) {
  if (paper.abstract?.trim()) return paper.abstract.trim().slice(0, 160);
  return `${paper.venue ?? PAPER_TYPE_LABEL[paper.type]} · ${paper.year} · ${siteConfig.name}`;
}
