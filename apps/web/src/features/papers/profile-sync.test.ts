// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";

import { COLLECTIONS, type Paper, type Person } from "@eee/schemas";

vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({
  revalidatePath: vi.fn(),
  revalidateTag: vi.fn(),
  unstable_cache: <T extends (...args: never[]) => unknown>(fn: T) => fn,
}));
vi.mock("@/env", () => ({
  env: {
    DATA_SOURCE: "memory",
    AUTH_MODE: "demo",
  },
}));

import {
  getHeroPublicationStats,
  getPaper,
  listPapers,
  listPapersByAuthor,
  listRecentPapers,
  savePaper,
} from "@/features/papers/papers.repo";
import { profilePaperIdFor, syncProfileMrslPublications } from "@/features/papers/profile-sync";
import { MemoryDb } from "@/lib/db/memory";

const NOW = "2026-12-10T00:00:00.000Z";

function resetMemoryDb() {
  globalThis.__eeeMemoryDb = new MemoryDb();
  globalThis.__eeeMemorySeeded = Promise.resolve();
}

const DMZH: Pick<Person, "id" | "fullName" | "lastName" | "slug"> = {
  id: "mrsl-dr-md-zahid-hasan",
  fullName: "Dr. Md. Zahid Hasan",
  lastName: "Hasan",
  slug: "dr-md-zahid-hasan",
};

const MRZ: Pick<Person, "id" | "fullName" | "lastName" | "slug"> = {
  id: "mrsl-md-rasheduzzaman",
  fullName: "Md. Rasheduzzaman",
  lastName: "Rasheduzzaman",
  slug: "md-rasheduzzaman",
};

describe("MRSL-affiliated publication sync and filtering", () => {
  beforeEach(() => {
    resetMemoryDb();
  });

  it("syncs checked MRSL profile publications into papers, deduplicates co-authors, and removes when unchecked", async () => {
    const sharedPub = {
      title: "DFT based computational investigations of SrXO3 perovskites",
      year: 2024,
      type: "journal" as const,
      venue: "Materials Today Communications",
      doi: "10.1016/j.mtcomm.2023.107650",
      authors: ["Nusrat Jamila", "Md. Rasheduzzaman", "Md. Zahid Hasan"],
      abstract: "",
      tags: [],
      url: "https://doi.org/10.1016/j.mtcomm.2023.107650",
      mrslAffiliated: true,
    };
    const nonMrslPub = {
      title: "Pre-MRSL study on floating zone growth",
      year: 2021,
      type: "journal" as const,
      venue: "Journal of Flux Growth",
      doi: "",
      authors: ["Md. Zahid Hasan"],
      abstract: "",
      tags: [],
      url: "",
      mrslAffiliated: false,
    };

    const r1 = await syncProfileMrslPublications({
      person: DMZH,
      previous: [],
      next: [sharedPub, nonMrslPub],
      actorUid: "uid-dmzh",
      canPublish: true,
    });
    expect(r1).toEqual({ synced: 1, removed: 0 });

    // Co-author marks the same paper MRSL affiliated -> merges into the exact same paper doc
    const r2 = await syncProfileMrslPublications({
      person: MRZ,
      previous: [],
      next: [sharedPub],
      actorUid: "uid-mrz",
      canPublish: true,
    });
    expect(r2).toEqual({ synced: 1, removed: 0 });

    const pubList = await listPapers({ limit: 20 });
    expect(pubList.items).toHaveLength(1);
    const id = profilePaperIdFor(sharedPub);
    expect(pubList.items[0]?.id).toBe(id);
    expect(pubList.items[0]?.authorIds).toEqual(expect.arrayContaining([DMZH.id, MRZ.id]));

    // DMZH unchecks -> MRZ still keeps it in MRSL publications
    await syncProfileMrslPublications({
      person: DMZH,
      previous: [sharedPub, nonMrslPub],
      next: [{ ...sharedPub, mrslAffiliated: false }, nonMrslPub],
      actorUid: "uid-dmzh",
      canPublish: true,
    });
    const afterOneUncheck = await listPapers({ limit: 20 });
    expect(afterOneUncheck.items).toHaveLength(1);
    expect(afterOneUncheck.items[0]?.authorIds).toEqual([MRZ.id]);

    // MRZ unchecks -> removed from MRSL publications
    await syncProfileMrslPublications({
      person: MRZ,
      previous: [sharedPub],
      next: [{ ...sharedPub, mrslAffiliated: false }],
      actorUid: "uid-mrz",
      canPublish: true,
    });
    const afterBothUncheck = await listPapers({ limit: 20 });
    expect(afterBothUncheck.items).toHaveLength(0);
  });

  it("hides mrslAffiliated=false papers from public /papers and recent lists while keeping them on author profiles", async () => {
    const base: Omit<Paper, "id" | "title" | "titleLower" | "mrslAffiliated"> = {
      tenantId: "eee",
      createdAt: NOW,
      updatedAt: NOW,
      createdBy: "u1",
      abstract: null,
      year: 2025,
      venue: "IEEE Access",
      type: "journal",
      doi: null,
      externalUrl: null,
      pdfPath: null,
      authors: [
        {
          personId: "student-1",
          name: "Test Student",
          slug: "test-student",
          order: 0,
          external: false,
          corresponding: true,
        },
      ],
      authorIds: ["student-1"],
      authorNames: ["Test Student"],
      researchAreaIds: [],
      tags: [],
      status: "published",
      featured: false,
      citationCount: null,
      publishedAt: NOW,
      searchTokens: ["paper"],
    };

    await savePaper({
      ...base,
      id: "p-mrsl",
      title: "MRSL Perovskite Paper",
      titleLower: "mrsl perovskite paper",
      mrslAffiliated: true,
    });
    await savePaper({
      ...base,
      id: "p-external",
      title: "External Non-MRSL Paper",
      titleLower: "external non-mrsl paper",
      mrslAffiliated: false,
    });

    const publicArchive = await listPapers({ limit: 20 });
    expect(publicArchive.items.map((p) => p.id)).toEqual(["p-mrsl"]);

    const publicAuthorFilter = await listPapers({
      limit: 20,
      authorId: "student-1",
      mrslOnly: true,
    });
    expect(publicAuthorFilter.items.map((p) => p.id)).toEqual(["p-mrsl"]);

    const recent = await listRecentPapers(6);
    expect(recent.map((p) => p.id)).toEqual(["p-mrsl"]);

    const byAuthor = await listPapersByAuthor("student-1", 20);
    expect(byAuthor.map((p) => p.id)).toEqual(expect.arrayContaining(["p-mrsl", "p-external"]));
    expect(COLLECTIONS.papers).toBe("papers");
  });

  it("skips unchanged MRSL publications on profile saves and only upserts modified ones", async () => {
    const pubA = {
      title: "First MRSL study on double perovskites",
      year: 2025,
      type: "journal" as const,
      venue: "Materials Today Communications",
      doi: "10.1016/j.mtcomm.2025.000001",
      authors: ["Md. Zahid Hasan"],
      abstract: "Initial abstract",
      tags: ["DFT"],
      url: "",
      mrslAffiliated: true,
    };
    const pubB = {
      title: "Second MRSL study on halide perovskites",
      year: 2025,
      type: "journal" as const,
      venue: "Scientific Reports",
      doi: "10.1038/s41598-025-000002",
      authors: ["Md. Zahid Hasan"],
      abstract: "",
      tags: [],
      url: "",
      mrslAffiliated: true,
    };

    const initial = await syncProfileMrslPublications({
      person: DMZH,
      previous: [],
      next: [pubA, pubB],
      actorUid: "uid-dmzh",
      canPublish: true,
    });
    expect(initial).toEqual({ synced: 2, removed: 0 });

    // Unrelated profile edit (bio/phone/CV) passes identical previous & next -> 0 synced, 0 removed
    const noop = await syncProfileMrslPublications({
      person: DMZH,
      previous: [pubA, pubB],
      next: [{ ...pubA }, { ...pubB }],
      actorUid: "uid-dmzh",
      canPublish: true,
    });
    expect(noop).toEqual({ synced: 0, removed: 0 });

    // Editing only pubA's venue upserts only 1 paper
    const edited = await syncProfileMrslPublications({
      person: DMZH,
      previous: [pubA, pubB],
      next: [{ ...pubA, venue: "Journal of Alloys and Compounds" }, pubB],
      actorUid: "uid-dmzh",
      canPublish: true,
    });
    expect(edited).toEqual({ synced: 1, removed: 0 });
  });
});

describe("ISI / Scopus quartiles and profile opt-in on synced papers", () => {
  beforeEach(() => {
    resetMemoryDb();
  });

  const pub = {
    title: "Quartile-tagged MRSL study on chalcogenide perovskites",
    year: 2026,
    type: "journal" as const,
    venue: "Materials Today Communications",
    doi: "https://doi.org/10.1016/J.MTCOMM.2026.000123",
    authors: ["Md. Zahid Hasan", "Md. Rasheduzzaman"],
    abstract: "",
    tags: [],
    url: "",
    mrslAffiliated: true,
    quartile: "Q1" as const,
    isiQuartile: "Q2" as const,
  };

  it("keeps co-author opt-outs, doiNormalized and both quartiles when a profile re-syncs", async () => {
    await syncProfileMrslPublications({
      person: DMZH,
      previous: [],
      next: [pub],
      actorUid: "uid-dmzh",
      canPublish: true,
    });
    await syncProfileMrslPublications({
      person: MRZ,
      previous: [],
      next: [pub],
      actorUid: "uid-mrz",
      canPublish: true,
    });
    const id = profilePaperIdFor(pub);
    const synced = await getPaper(id);
    expect(synced).toMatchObject({
      quartile: "Q1",
      isiQuartile: "Q2",
      doiNormalized: "10.1016/j.mtcomm.2026.000123",
    });

    // MRZ removes it from their profile, then DMZH edits the venue (a full re-sync of the doc).
    await savePaper({ ...synced!, profileAuthorIds: [DMZH.id] });
    await syncProfileMrslPublications({
      person: DMZH,
      previous: [pub],
      next: [{ ...pub, venue: "Journal of Alloys and Compounds" }],
      actorUid: "uid-dmzh",
      canPublish: true,
    });
    const after = await getPaper(id);
    expect(after?.venue).toBe("Journal of Alloys and Compounds");
    expect(after?.profileAuthorIds).toEqual([DMZH.id]);
    expect(after).toMatchObject({
      quartile: "Q1",
      isiQuartile: "Q2",
      doiNormalized: "10.1016/j.mtcomm.2026.000123",
    });

    // The opt-out holds on MRZ's profile and on the public author-filtered list.
    expect((await listPapersByAuthor(MRZ.id)).map((p) => p.id)).not.toContain(id);
    expect(
      (await listPapers({ limit: 20, authorId: MRZ.id })).items.map((p) => p.id),
    ).not.toContain(id);
    expect((await listPapers({ limit: 20, authorId: DMZH.id })).items.map((p) => p.id)).toContain(
      id,
    );
  });

  it("tallies ISI and Scopus quartiles separately on top of the shared baseline", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2026-12-20T00:00:00.000Z"));
    try {
      await syncProfileMrslPublications({
        person: DMZH,
        previous: [],
        next: [
          { ...pub, quartile: "Q3", isiQuartile: "Q1" },
          {
            ...pub,
            title: "Scopus-indexed MRSL note without a quartile",
            doi: "10.1016/j.mtcomm.2026.000124",
            quartile: "scopus",
            isiQuartile: null,
          },
        ],
        actorUid: "uid-dmzh",
        canPublish: true,
      });
      const stats = await getHeroPublicationStats(2026);
      expect(stats.isi).toEqual({ q1: 16, q2: 17, q3: 0, q4: 0, total: 33 });
      expect(stats.scopus).toEqual({ q1: 15, q2: 17, q3: 1, q4: 0, total: 34, indexedOnly: 1 });
      expect(stats.totalPapers).toBe(82);
    } finally {
      vi.useRealTimers();
    }
  });
});

describe("research areas on profile-synced papers", () => {
  beforeEach(() => {
    resetMemoryDb();
  });

  async function seedArea(id: string) {
    const { getDb } = await import("@/lib/db");
    const db = await getDb();
    await db.collection(COLLECTIONS.researchAreas).set(id, {
      id,
      tenantId: "eee",
      createdAt: NOW,
      updatedAt: NOW,
      createdBy: null,
      slug: id,
      name: id,
      summary: "",
      description: "",
      icon: "cpu",
      order: 0,
      active: true,
      headPersonId: null,
      memberCount: 0,
      paperCount: 0,
    } as never);
    return db;
  }

  const pub = {
    title: "Strain-tuned band gaps in lead-free halide perovskites",
    year: 2025,
    type: "journal" as const,
    venue: "Computational Materials Science",
    doi: "10.1000/area-test",
    authors: ["Md. Zahid Hasan"],
    abstract: "",
    tags: [],
    url: "",
    mrslAffiliated: true,
  };

  it("tags the paper with the author's areas, drops unknown ids, and updates area counts", async () => {
    const db = await seedArea("perovskite");
    await syncProfileMrslPublications({
      person: DMZH,
      previous: [],
      next: [{ ...pub, researchAreaIds: ["perovskite", "no-such-area"] }],
      actorUid: "uid-dmzh",
      canPublish: true,
    });
    const paper = await db.collection<Paper>(COLLECTIONS.papers).get(profilePaperIdFor(pub));
    expect(paper?.researchAreaIds).toEqual(["perovskite"]);
    const area = await db
      .collection<{ id: string; paperCount: number }>(COLLECTIONS.researchAreas)
      .get("perovskite");
    expect(area?.paperCount).toBe(1);
  });

  it("keeps staff-set areas when the author saves without changing the publication's areas", async () => {
    const db = await seedArea("perovskite");
    await seedArea("dft");
    const first = { ...pub, researchAreaIds: ["perovskite"] };
    await syncProfileMrslPublications({
      person: DMZH,
      previous: [],
      next: [first],
      actorUid: "uid-dmzh",
      canPublish: true,
    });
    const papers = db.collection<Paper>(COLLECTIONS.papers);
    const id = profilePaperIdFor(pub);
    await papers.update(id, { researchAreaIds: ["perovskite", "dft"] }); // staff edit in Papers form

    await syncProfileMrslPublications({
      person: DMZH,
      previous: [first],
      next: [{ ...first, abstract: "Now with an abstract." }],
      actorUid: "uid-dmzh",
      canPublish: true,
    });
    expect((await papers.get(id))?.researchAreaIds).toEqual(["perovskite", "dft"]);

    await syncProfileMrslPublications({
      person: DMZH,
      previous: [{ ...first, abstract: "Now with an abstract." }],
      next: [{ ...first, abstract: "Now with an abstract.", researchAreaIds: ["dft"] }],
      actorUid: "uid-dmzh",
      canPublish: true,
    });
    expect((await papers.get(id))?.researchAreaIds).toEqual(["dft"]);
  });
});
