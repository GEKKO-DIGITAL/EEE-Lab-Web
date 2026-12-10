/**
 * Fill the DEV project with real content so it works as a full test copy of the site.
 *
 *   pnpm seed:dev-content --yes
 *
 * - Refuses any project whose id does not end in `-dev` or `-demo`.
 * - Publications are real: the Joint Directors' works from their public ORCID records, with
 *   authors, venue and abstract from Crossref. Lab members are linked when their name matches.
 * - Research areas are derived from those publications' topics.
 * - News is factual (counts and real papers). Events are left out: that section is switched off.
 * - Fixed ids and DOI-based paper ids, so re-running updates in place instead of duplicating.
 */
import { createHash } from "node:crypto";

import {
  newsToSearchDoc,
  paperToSearchDoc,
  researchAreaToSearchDoc,
  buildTextTokens,
  normalize,
} from "@eee/search";
import {
  COLLECTIONS,
  newsSchema,
  paperSchema,
  researchAreaSchema,
  type News,
  type Paper,
  type Person,
  type ResearchArea,
} from "@eee/schemas";

import { initAdmin, requireConfirm } from "./_admin";

const ORCIDS: Record<string, string> = {
  dmzh: "0000-0001-8616-1830",
  mrz: "0009-0007-6389-0599",
};
const UA = { "User-Agent": "mrsl-dev-seed/1.0", Accept: "application/json" };

type Work = { doi: string; title: string; year: number; type: string; venue: string | null };

async function orcidWorks(orcid: string): Promise<Work[]> {
  const res = await fetch(`https://pub.orcid.org/v3.0/${orcid}/works`, { headers: UA });
  type Summary = {
    type: string;
    title: { title: { value: string } };
    "journal-title"?: { value: string } | null;
    "publication-date"?: { year?: { value: string } | null } | null;
    "external-ids"?: {
      "external-id": Array<{ "external-id-type": string; "external-id-value": string }>;
    };
  };
  const data = (await res.json()) as { group: Array<{ "work-summary": Summary[] }> };
  const out: Work[] = [];
  for (const g of data.group) {
    const s = g["work-summary"][0]!;
    const doi = (s["external-ids"]?.["external-id"] ?? []).find(
      (e) => e["external-id-type"] === "doi",
    )?.["external-id-value"];
    const year = Number(s["publication-date"]?.year?.value);
    if (!doi || !year || s.type === "other") continue; // skip preprints and undated items
    out.push({
      doi: String(doi).toLowerCase(),
      title: s.title.title.value,
      year,
      type: s.type,
      venue: s["journal-title"]?.value ?? null,
    });
  }
  return out;
}

type CrossrefWork = {
  title?: string[];
  author?: Array<{ given?: string; family?: string; name?: string }>;
  "container-title"?: string[];
  abstract?: string;
  "is-referenced-by-count"?: number;
};

async function crossref(doi: string): Promise<CrossrefWork | null> {
  try {
    const res = await fetch(`https://api.crossref.org/works/${encodeURIComponent(doi)}`, {
      headers: UA,
    });
    if (!res.ok) return null;
    return ((await res.json()) as { message: CrossrefWork }).message;
  } catch {
    return null;
  }
}

// Crossref returns HTML-escaped text ("Optics &amp; Laser Technology"); decode it once so
// React doesn't display the entity literally. `&amp;` goes last to avoid double-decoding.
const decodeEntities = (s: string) =>
  s
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#0?39;|&apos;/g, "'")
    .replace(/&amp;/g, "&");
const clean = (s: string) =>
  decodeEntities(
    s
      .replace(/<[^>]+>/g, " ")
      .replace(/\s+/g, " ")
      .trim(),
  );
const nameKey = (s: string) =>
  normalize(s.replace(/\b(dr|prof|engr|md|mohammad|mohammed|muhammad)\b\.?/gi, " "))
    .replace(/[^a-z ]/g, "")
    .replace(/\s+/g, " ")
    .trim();

const AREAS: Array<{
  id: string;
  name: string;
  icon: string;
  summary: string;
  description: string;
  match: RegExp;
}> = [
  {
    id: "area-perovskite-pv",
    name: "Perovskite solar cells",
    icon: "sun",
    summary:
      "Device simulation of lead-free and halide perovskite solar cells: absorber, ETL and HTL design.",
    description:
      "Thesis teams model complete perovskite solar-cell stacks, mostly with SCAPS-1D, to study how absorber thickness, defect density, doping and the choice of electron and hole transport layers change efficiency. Much of the work focuses on lead-free and double perovskites.",
    match: /solar|photovoltaic|scaps|\bETL\b|\bHTL\b|absorber/i,
  },
  {
    id: "area-first-principles",
    name: "First-principles materials modelling",
    icon: "flask-conical",
    summary:
      "DFT studies of structural, electronic, optical, mechanical and thermal properties of new materials.",
    description:
      "Density functional theory (DFT) calculations predict how a material behaves before it is made: band structure, optical response, elastic constants and thermodynamic stability. Studies cover perovskites, chalcogenides and other compounds, often under pressure.",
    match: /\bDFT\b|first[- ]principles|density functional|elastic|optical|thermodynamic|band gap/i,
  },
  {
    id: "area-heusler-intermetallics",
    name: "Heusler alloys and intermetallics",
    icon: "network",
    summary: "Half-Heusler, inverse-Heusler and MAX-phase compounds for electronic and energy use.",
    description:
      "Computational work on Heusler-type alloys and related intermetallics, including MAX phases, examining their stability, electronic structure and mechanical behaviour.",
    match: /heusler|MAX phase|intermetallic|alloy/i,
  },
  {
    id: "area-electronics-embedded",
    name: "Electronics and embedded systems",
    icon: "cpu",
    summary:
      "Low-power circuits, robotics and embedded control from the lab's engineering projects.",
    description:
      "Engineering projects in circuit design and embedded systems: low-power SRAM, smartphone-controlled devices and autonomous robots.",
    match: /SRAM|robot|smart ?phone|control|forecasting/i,
  },
];

async function main() {
  const projectId = process.env.FIREBASE_PROJECT_ID ?? process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID;
  if (!projectId || !(projectId.endsWith("-dev") || projectId.endsWith("-demo"))) {
    console.error(
      `Refusing to run: project "${projectId ?? "(unset)"}" is not a -dev or -demo project.`,
    );
    process.exit(1);
  }
  requireConfirm(`About to write real publications, areas and news to ${projectId}.`);
  const { firestore } = initAdmin();
  const now = new Date().toISOString();

  // People, for linking authors.
  const people = (await firestore.collection(COLLECTIONS.people).get()).docs.map(
    (d) => ({ ...d.data(), id: d.id }) as Person,
  );
  const directors = Object.fromEntries(
    people.filter((p) => p.leadershipGroup === "joint-director").map((p) => [p.supervisorKey!, p]),
  ) as Record<string, Person>;
  const byKey = new Map(
    people.filter((p) => p.visibility !== "hidden").map((p) => [nameKey(p.fullName), p]),
  );
  const resolveAuthor = (given: string, family: string): Person | null => {
    const full = `${given} ${family}`;
    if (/rasheduzzaman/i.test(full)) return directors.mrz ?? null;
    if (/hasan/i.test(family) && /zahid/i.test(given)) return directors.dmzh ?? null;
    return byKey.get(nameKey(full)) ?? null;
  };

  // Works from both ORCID records, de-duplicated by DOI.
  const works = new Map<string, Work>();
  for (const orcid of Object.values(ORCIDS)) {
    for (const w of await orcidWorks(orcid)) if (!works.has(w.doi)) works.set(w.doi, w);
  }
  console.info(`[seed] ${works.size} works with DOIs`);

  const papers: Paper[] = [];
  for (const w of works.values()) {
    const cr = await crossref(w.doi);
    await new Promise((r) => setTimeout(r, 120)); // be polite to Crossref
    const title = clean(cr?.title?.[0] ?? w.title);
    const authorsRaw = (cr?.author ?? []).map((a) => ({
      given: a.given ?? "",
      family: a.family ?? a.name ?? "",
    }));
    const authors = authorsRaw.map((a, i) => {
      const p = resolveAuthor(a.given, a.family);
      return {
        personId: p?.id,
        slug: p?.slug,
        name: p?.fullName ?? `${a.given} ${a.family}`.trim(),
        order: i,
        external: !p,
        corresponding: false,
      };
    });
    if (authors.length === 0) continue;
    const venue = clean(cr?.["container-title"]?.[0] ?? w.venue ?? "") || null;
    const text = `${title} ${venue ?? ""}`;
    const areaIds = AREAS.filter((a) => a.match.test(text)).map((a) => a.id);
    const id = `doi-${createHash("sha1").update(w.doi).digest("hex").slice(0, 16)}`;
    const authorNames = authors.map((a) => a.name);
    papers.push(
      paperSchema.parse({
        id,
        tenantId: "eee",
        createdAt: now,
        updatedAt: now,
        createdBy: "seed-dev-content",
        title,
        titleLower: normalize(title),
        abstract: cr?.abstract
          ? clean(cr.abstract)
              .replace(/^abstract\s*/i, "")
              .slice(0, 4000)
          : null,
        year: w.year,
        venue,
        type: w.type === "conference-paper" ? "conference" : "journal",
        doi: w.doi,
        externalUrl: null,
        pdfPath: null,
        authors,
        authorIds: authors.flatMap((a) => (a.personId ? [a.personId] : [])),
        authorNames,
        researchAreaIds: areaIds,
        tags: [],
        status: "published",
        featured: false,
        citationCount: cr?.["is-referenced-by-count"] ?? null,
        publishedAt: now,
        searchTokens: buildTextTokens(title, [...authorNames, venue ?? ""]),
      }),
    );
  }
  // Feature three recent papers from well-known journals.
  const featuredVenues = [/scientific reports/i, /langmuir/i, /solar energy/i];
  for (const re of featuredVenues) {
    const p = papers
      .filter((x) => x.venue && re.test(x.venue) && !x.featured)
      .sort((a, b) => b.year - a.year)[0];
    if (p) p.featured = true;
  }
  console.info(`[seed] ${papers.length} papers built`);

  // Research areas with counts and a head (the director with most papers in it).
  const areas: ResearchArea[] = AREAS.map((a, i) => {
    const inArea = papers.filter((p) => p.researchAreaIds.includes(a.id));
    const counts = Object.values(directors).map((d) => ({
      d,
      n: inArea.filter((p) => p.authorIds.includes(d.id)).length,
    }));
    const head = counts.sort((x, y) => y.n - x.n)[0]?.d ?? null;
    const members = new Set(inArea.flatMap((p) => p.authorIds));
    return researchAreaSchema.parse({
      id: a.id,
      tenantId: "eee",
      createdAt: now,
      updatedAt: now,
      createdBy: "seed-dev-content",
      slug: a.id.replace(/^area-/, ""),
      name: a.name,
      summary: a.summary,
      description: a.description,
      headPersonId: head?.id ?? null,
      headName: head?.fullName ?? null,
      coverPath: null,
      icon: a.icon,
      memberCount: members.size,
      paperCount: inArea.length,
      projectCount: 0,
      order: i + 1,
      active: true,
    });
  }).filter((a) => a.paperCount > 0);

  // Write papers, areas and their search docs.
  const batchWrite = async (col: string, rows: Array<{ id: string }>) => {
    for (let i = 0; i < rows.length; i += 400) {
      const b = firestore.batch();
      for (const r of rows.slice(i, i + 400)) b.set(firestore.collection(col).doc(r.id), r);
      await b.commit();
    }
  };
  await batchWrite(COLLECTIONS.papers, papers);
  await batchWrite(COLLECTIONS.researchAreas, areas);

  // People: paper counts and research areas for everyone linked as an author.
  const areaName = new Map(areas.map((a) => [a.id, a.name]));
  for (const person of people) {
    const mine = papers.filter((p) => p.authorIds.includes(person.id));
    if (mine.length === 0) continue;
    const ids = [...new Set(mine.flatMap((p) => p.researchAreaIds))].filter((id) =>
      areaName.has(id),
    );
    await firestore
      .collection(COLLECTIONS.people)
      .doc(person.id)
      .update({
        paperCount: mine.length,
        researchAreaIds: ids,
        researchAreaNames: ids.map((id) => areaName.get(id)!),
        updatedAt: now,
      });
  }

  // News: factual items only.
  const thisYear = new Date().getFullYear();
  const lastYear = thisYear - 1;
  const recentCount = papers.filter((p) => p.year === lastYear || p.year === thisYear).length;
  const latestFeatured = papers.filter((p) => p.featured).sort((a, b) => b.year - a.year);
  const newsInputs: Array<Pick<News, "id" | "title" | "excerpt" | "body" | "kind" | "pinned">> = [
    {
      id: "news-dev-test-site",
      title: "This is the MRSL test site",
      excerpt: "Everything here can be edited or deleted. Changes do not affect the live website.",
      body: "This copy of the portal is for testing. Sign in with a test account, try the dashboard, and check that every page works before changes go live.",
      kind: "notice",
      pinned: true,
    },
    {
      id: "news-publications-count",
      title: `${recentCount} journal and conference papers in ${lastYear}–${thisYear}`,
      excerpt:
        "Recent work spans perovskite solar cells, DFT materials modelling and Heusler alloys.",
      body: `MRSL members and supervisors published ${recentCount} papers in ${lastYear} and ${thisYear}, with venues including ${[
        ...new Set(latestFeatured.map((p) => p.venue).filter(Boolean)),
      ].join(", ")}. See the Publications page for the full list.`,
      kind: "achievement",
      pinned: false,
    },
    ...latestFeatured.slice(0, 2).map((p, i) => ({
      id: `news-paper-${i + 1}`,
      title: `New paper in ${p.venue}`,
      excerpt: p.title,
      body: `"${p.title}" by ${p.authorNames.join(", ")} was published in ${p.venue} (${p.year}). DOI: https://doi.org/${p.doi}`,
      kind: "news" as const,
      pinned: false,
    })),
  ];
  const news: News[] = newsInputs.map((n, i) =>
    newsSchema.parse({
      ...n,
      tenantId: "eee",
      createdAt: now,
      updatedAt: now,
      createdBy: "seed-dev-content",
      slug: n.id.replace(/^news-/, ""),
      coverPath: null,
      audience: "public",
      status: "published",
      // Stagger so the ticker order is stable: the notice is newest.
      publishedAt: new Date(Date.now() - i * 3600_000).toISOString(),
      authorName: "MRSL",
      searchTokens: buildTextTokens(n.title, [n.excerpt ?? "", n.kind]),
    }),
  );
  await batchWrite(COLLECTIONS.news, news);

  // Search index.
  const docs = [
    ...papers.map((p) => paperToSearchDoc(p, now)),
    ...areas.map((a) => researchAreaToSearchDoc(a, now)),
    ...news.map((n) => newsToSearchDoc(n, now)),
  ].filter((d): d is NonNullable<typeof d> => d !== null);
  await batchWrite(COLLECTIONS.searchDocs, docs);

  // "About the lab", from the topics above (no claims beyond the publication record).
  await firestore
    .collection(COLLECTIONS.settings)
    .doc("site")
    .set(
      {
        about: {
          title: "Computing materials for energy and electronics",
          body: "The Materials Research and Simulation Lab (MRSL) in the Department of EEE at IIUC studies materials by simulation. Students work in thesis teams under the two Joint Directors, using first-principles (DFT) calculations to predict the properties of new compounds and device simulation to design efficient, lead-free perovskite solar cells.\n\nThe lab's publications appear in international journals, and many of its graduates continue to postgraduate research abroad.",
          established: "",
          tools: [
            "DFT",
            "First-principles calculations",
            "SCAPS-1D",
            "Perovskite device modelling",
          ],
        },
        updatedAt: now,
      },
      { merge: true },
    );

  console.info(
    `[seed] wrote ${papers.length} papers (${papers.filter((p) => p.featured).length} featured, ${papers.filter((p) => p.authorIds.length > 1).length} with lab co-authors), ${areas.length} areas, ${news.length} news`,
  );
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
