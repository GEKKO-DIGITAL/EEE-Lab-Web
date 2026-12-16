import { describe, expect, it } from "vitest";

import { isPaperOnAuthorProfile, normalizeDoi } from "@eee/schemas";

import {
  matchesAuthorName,
  mergeDoiMetadata,
  normalizeIssn,
  parseClarivateQuartile,
  parseDoiWork,
  parseElsevierScopusQuartile,
  pickScopusQuartile,
  parseOpenAlexWork,
  percentileToQuartile,
  reconstructOpenAlexAbstract,
  stripXmlTags,
} from "@/features/papers/doi-parser";

describe("normalizeDoi", () => {
  it("normalizes bare DOIs and doi.org links to lowercase", () => {
    expect(normalizeDoi("10.1016/J.SolMat.2025.113001")).toBe("10.1016/j.solmat.2025.113001");
    expect(normalizeDoi("https://doi.org/10.1109/ACCESS.2026.123456.")).toBe(
      "10.1109/access.2026.123456",
    );
    expect(normalizeDoi("http://dx.doi.org/10.1039/D6TC01420A")).toBe("10.1039/d6tc01420a");
    expect(normalizeDoi("doi: 10.1007/s12345-025-001")).toBe("10.1007/s12345-025-001");
  });

  it("rejects invalid or non-DOI URLs", () => {
    expect(normalizeDoi("")).toBeNull();
    expect(normalizeDoi("not-a-doi")).toBeNull();
    expect(normalizeDoi("https://example.com/10.1016/abc")).toBeNull();
    expect(normalizeDoi("10.1016/has spaces")).toBeNull();
  });
});

describe("parseDoiWork", () => {
  it("extracts Crossref work fields, strips JATS XML, and maps types", () => {
    const parsed = parseDoiWork(
      {
        DOI: "10.1039/D6TC01420A",
        ISSN: ["2050-7526", "2050-7534"],
        title: ["First-Principles Study of <italic>Lead-Free</italic> Perovskites"],
        "container-title": ["Journal of Materials Chemistry C"],
        type: "journal-article",
        "published-online": { "date-parts": [[2026, 3, 14]] },
        abstract: "<jats:p>Abstract: We report &amp; analyze novel absorbers.</jats:p>",
        URL: "https://pubs.rsc.org/en/content/articlelanding/2026/tc/d6tc01420a",
        author: [
          { given: "Md. Zahid", family: "Hasan" },
          { given: "Sample", family: "Student" },
          { literal: "MRSL Consortium" },
        ],
      },
      "10.1039/d6tc01420a",
    );

    expect(parsed).toEqual({
      doi: "10.1039/D6TC01420A",
      doiNormalized: "10.1039/d6tc01420a",
      title: "First-Principles Study of Lead-Free Perovskites",
      year: 2026,
      venue: "Journal of Materials Chemistry C",
      type: "journal",
      abstract: "We report & analyze novel absorbers.",
      externalUrl: "https://pubs.rsc.org/en/content/articlelanding/2026/tc/d6tc01420a",
      authors: ["Md. Zahid Hasan", "Sample Student", "MRSL Consortium"],
      issns: ["2050-7526", "2050-7534"],
    });
  });

  it("maps conference proceedings and falls back to doi.org URL", () => {
    const parsed = parseDoiWork(
      {
        title: "Smart Grid Inverter Control",
        "container-title": "IEEE Region 10 Conference",
        type: "proceedings-article",
        issued: { "date-parts": [[2025]] },
        author: [{ given: "A.", family: "Rahman" }],
      },
      "10.1109/tencon.2025.001",
    );

    expect(parsed?.type).toBe("conference");
    expect(parsed?.year).toBe(2025);
    expect(parsed?.externalUrl).toBe("https://doi.org/10.1109/tencon.2025.001");
  });

  it("strips XML entities cleanly", () => {
    expect(stripXmlTags("<jats:title>Abstract</jats:title><jats:p>A &lt; B</jats:p>")).toBe(
      "A < B",
    );
  });
});

describe("isPaperOnAuthorProfile", () => {
  it("defaults legacy papers (profileAuthorIds undefined) to visible for all authorIds", () => {
    expect(isPaperOnAuthorProfile({ authorIds: ["p1", "p2"] }, "p2")).toBe(true);
    expect(isPaperOnAuthorProfile({ authorIds: ["p1", "p2"] }, "p3")).toBe(false);
  });

  it("respects opt-in profileAuthorIds for tagged co-authors", () => {
    const paper = { authorIds: ["p1", "p2"], profileAuthorIds: ["p1"] };
    expect(isPaperOnAuthorProfile(paper, "p1")).toBe(true);
    expect(isPaperOnAuthorProfile(paper, "p2")).toBe(false);
  });
});

describe("matchesAuthorName", () => {
  it("matches exact and title-prefixed academic names", () => {
    expect(matchesAuthorName("Md. Zahid Hasan", "Dr. Md. Zahid Hasan")).toBe(true);
    expect(matchesAuthorName("Arka Deb Nath", "Arka Deb Nath")).toBe(true);
    expect(matchesAuthorName("John Smith", "Jane Doe")).toBe(false);
  });
});

describe("OpenAlex parser & Crossref merge", () => {
  it("reconstructs inverted-index abstracts and parses OpenAlex works", () => {
    const abstract = reconstructOpenAlexAbstract({
      We: [0],
      study: [1],
      perovskite: [2],
      solar: [3],
      "cells.": [4],
    });
    expect(abstract).toBe("We study perovskite solar cells.");

    const oa = parseOpenAlexWork(
      {
        doi: "https://doi.org/10.1016/j.solmat.2026.113001",
        title: "Lead-Free Halide Perovskites",
        publication_year: 2026,
        type: "article",
        primary_location: {
          landing_page_url: "https://www.sciencedirect.com/science/article/pii/S092702482600001",
          source: {
            display_name: "Solar Energy Materials and Solar Cells",
            issn: ["0927-0248"],
            issn_l: "0927-0248",
          },
        },
        authorships: [
          { author: { display_name: "Avishek Das" } },
          { raw_author_name: "Md. Zahid Hasan" },
        ],
        abstract_inverted_index: { High: [0], efficiency: [1], "absorber.": [2] },
      },
      "10.1016/j.solmat.2026.113001",
    );

    expect(oa).toEqual({
      doi: "10.1016/j.solmat.2026.113001",
      doiNormalized: "10.1016/j.solmat.2026.113001",
      title: "Lead-Free Halide Perovskites",
      year: 2026,
      venue: "Solar Energy Materials and Solar Cells",
      type: "journal",
      abstract: "High efficiency absorber.",
      externalUrl: "https://www.sciencedirect.com/science/article/pii/S092702482600001",
      authors: ["Avishek Das", "Md. Zahid Hasan"],
      issns: ["0927-0248"],
    });

    // When Crossref omits abstract (common for Elsevier/IEEE), merge backfills from OpenAlex.
    const crossrefWithoutAbstract = {
      ...oa!,
      abstract: "",
      venue: "Solar Energy Materials & Solar Cells",
    };
    const merged = mergeDoiMetadata(crossrefWithoutAbstract, oa);
    expect(merged?.venue).toBe("Solar Energy Materials & Solar Cells");
    expect(merged?.abstract).toBe("High efficiency absorber.");
    expect(merged?.issns).toEqual(["0927-0248"]);
  });
});

describe("ISSN -> Clarivate ISI & Elsevier Scopus quartile parsers", () => {
  it("normalizes ISSNs and maps Scopus CiteScore percentiles accurately", () => {
    expect(normalizeIssn("09270248")).toBe("0927-0248");
    expect(normalizeIssn("2050-753x")).toBe("2050-753X");
    expect(normalizeIssn("bad")).toBeNull();

    expect(percentileToQuartile(92)).toBe("Q1");
    expect(percentileToQuartile(75)).toBe("Q1");
    expect(percentileToQuartile(61)).toBe("Q2");
    expect(percentileToQuartile(30)).toBe("Q3");
    expect(percentileToQuartile(12)).toBe("Q4");
  });

  it("extracts highest JIF quartile from Clarivate Journals API", () => {
    const res = parseClarivateQuartile({
      hits: [
        {
          ranks: {
            jif: [{ quartile: "Q2" }, { quartile: "Q1" }],
          },
        },
      ],
    });
    expect(res).toEqual({ quartile: "Q1", source: "Clarivate JCR (Q1)" });
  });

  it("extracts highest CiteScore percentile from Elsevier Scopus Serial Title API", () => {
    const res = parseElsevierScopusQuartile({
      "serial-metadata-response": {
        entry: [
          {
            citeScoreYearInfoList: {
              citeScoreYearInfo: [
                {
                  citeScoreInformationList: [
                    {
                      citeScoreInfo: [
                        {
                          citeScoreSubjectRank: [{ percentile: "68" }, { percentile: "89" }],
                        },
                      ],
                    },
                  ],
                },
              ],
            },
          },
        ],
      },
    });
    expect(res).toEqual({
      quartile: "Q1",
      source: "Scopus CiteScore (percentile 89 → Q1)",
    });

    // Indexed in Scopus without percentile falls back cleanly to "scopus".
    const indexedOnly = parseElsevierScopusQuartile({
      "serial-metadata-response": { entry: [{ "dc:title": "Sample Journal" }] },
    });
    expect(indexedOnly).toEqual({ quartile: "scopus", source: "Scopus indexed" });
  });

  it("without a publication year, uses the latest complete CiteScore year", () => {
    const year = (y: string, status: string, pct: string) => ({
      "@year": y,
      "@status": status,
      citeScoreInformationList: [
        { citeScoreInfo: [{ citeScoreSubjectRank: [{ percentile: pct }] }] },
      ],
    });
    const res = parseElsevierScopusQuartile({
      "serial-metadata-response": {
        entry: [
          {
            citeScoreYearInfoList: {
              citeScoreYearInfo: [
                year("2025", "In-Progress", "91"),
                year("2024", "Complete", "55"),
                year("2019", "Complete", "95"),
              ],
            },
          },
        ],
      },
    });
    expect(res).toEqual({
      quartile: "Q2",
      source: "Scopus CiteScore 2024 (percentile 55 → Q2)",
    });
  });

  it("uses the CiteScore of the paper's publication year, falling back to the nearest complete year", () => {
    // Materials Today Communications-like history: Q2 until 2024, Q1 from 2025.
    const years = [
      { year: 2026, pct: 85, complete: false },
      { year: 2025, pct: 80, complete: true },
      { year: 2024, pct: 72, complete: true },
      { year: 2021, pct: 58, complete: true },
      { year: 2016, pct: 39, complete: true },
    ];
    // Exact publication year.
    expect(pickScopusQuartile(years, 2024).quartile).toBe("Q2");
    expect(pickScopusQuartile(years, 2025).quartile).toBe("Q1");
    expect(pickScopusQuartile(years, 2021)).toEqual({
      quartile: "Q2",
      source: "Scopus CiteScore 2021 (percentile 58 → Q2)",
    });
    // Current year is still in progress: latest complete year.
    expect(pickScopusQuartile(years, 2026).source).toContain("2025");
    // Missing year: nearest complete year, the earlier one on a tie.
    expect(pickScopusQuartile(years, 2023).source).toContain("2024");
    expect(pickScopusQuartile(years, 2022).source).toContain("2021");
    // Before the journal's coverage: earliest year.
    expect(pickScopusQuartile(years, 2010).source).toContain("2016");
    // Indexed without any CiteScore.
    expect(pickScopusQuartile([], 2024)).toEqual({ quartile: "scopus", source: "Scopus indexed" });
  });
});

describe("matchesAuthorName", () => {
  it("matches title and Md./Mohammad prefix variants accurately", () => {
    expect(matchesAuthorName("Md. Zahid Hasan", "Dr. Md. Zahid Hasan")).toBe(true);
    expect(matchesAuthorName("Mohammad Hasin Ishraq", "Md. Hasin Ishraq")).toBe(true);
    expect(matchesAuthorName("Md Tarekuzzaman", "Md. Tarekuzzaman")).toBe(true);
    expect(matchesAuthorName("Sajjadur Rahman", "Md. Sajjadur Rahman")).toBe(true);
    expect(matchesAuthorName("Md. Zillur Rahman", "Md Zillur Rahman Naim")).toBe(true);
  });

  it("never collides distinct Bangladeshi names sharing Md. and surname", () => {
    expect(matchesAuthorName("Md Akib Hasan", "Dr. Md. Zahid Hasan")).toBe(false);
    expect(matchesAuthorName("Md. Atikur Rahman", "Md. Sajjadur Rahman")).toBe(false);
    expect(matchesAuthorName("Md. Azizur Rahman", "Md. Sajjadur Rahman")).toBe(false);
    expect(matchesAuthorName("Md. Mukter Hossain", "Md. Shahadat Hossain")).toBe(false);
    expect(matchesAuthorName("Md. Shoriful Islam", "Prof. Dr. Md. Thowhidul Islam")).toBe(false);
  });

  it("supports unambiguous abbreviated initials only when allowInitials is true", () => {
    expect(matchesAuthorName("M. H. Mia", "Md. Hasan Mia")).toBe(false);
    expect(matchesAuthorName("M. H. Mia", "Md. Hasan Mia", { allowInitials: true })).toBe(true);
    expect(matchesAuthorName("M. Z. Hasan", "Dr. Md. Zahid Hasan", { allowInitials: true })).toBe(
      true,
    );
    expect(matchesAuthorName("M. Tarekuzzaman", "Md. Tarekuzzaman", { allowInitials: true })).toBe(
      true,
    );
    // Too broad: missing middle initial should NOT match
    expect(matchesAuthorName("M. Hasan", "Dr. Md. Zahid Hasan", { allowInitials: true })).toBe(
      false,
    );
    expect(matchesAuthorName("M. Rahman", "Md. Sajjadur Rahman", { allowInitials: true })).toBe(
      false,
    );
  });
});
