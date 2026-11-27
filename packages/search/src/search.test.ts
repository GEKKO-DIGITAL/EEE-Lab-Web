import { describe, expect, it } from "vitest";

import { buildPersonTokens, buildTextTokens, normalize, queryTokens } from "./index";

describe("normalize", () => {
  it("strips diacritics and punctuation", () => {
    expect(normalize("Md. Rafiul-Islam  ")).toBe("md rafiul islam");
    expect(normalize("Zoë  Ångström")).toBe("zoe angstrom");
  });
});

describe("person tokens", () => {
  const tokens = buildPersonTokens({
    firstName: "Tahmid",
    lastName: "Rahman",
    studentId: "2019-1-60-045",
  });

  it("matches first name, last name, full name and reversed full name by prefix", () => {
    expect(tokens).toContain("t");
    expect(tokens).toContain("tah");
    expect(tokens).toContain("rah");
    expect(tokens).toContain("tahmid r");
    expect(tokens).toContain("tahmid rahman");
    expect(tokens).toContain("rahman tah");
  });

  it("matches student id prefixes of 3+ chars without separators", () => {
    expect(tokens).toContain("201");
    expect(tokens).toContain("2019160045");
    expect(tokens).not.toContain("20");
  });
});

describe("text tokens", () => {
  it("indexes whole-title prefix and significant words", () => {
    const t = buildTextTokens("A Low-Power CMOS Amplifier for Biomedical Sensors");
    expect(t).toContain("a low power cmos");
    expect(t).toContain("cmos");
    expect(t).toContain("amp");
    expect(t).not.toContain("for");
  });
});

describe("query tokens", () => {
  it("prefers the phrase, falls back to the longest word", () => {
    expect(queryTokens("Tahmid Rah")).toEqual({ primary: "tahmid rah", fallback: "tahmid" });
    expect(queryTokens("cmos")).toEqual({ primary: "cmos", fallback: null });
  });
  it("treats digit-leading input as an id", () => {
    expect(queryTokens("2019-1-60").primary).toBe("2019160");
  });
});
