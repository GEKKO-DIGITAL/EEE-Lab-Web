import { describe, expect, it } from "vitest";

import {
  canSubmitGraduationRequest,
  COLLECTIONS,
  DEFAULT_PROGRAM_YEARS,
  deriveGraduationYearFromSignUp,
  expectedGraduationFromBatch,
  FINAL_SEMESTERS,
  getDhakaYear,
  getExtensionPauseDeadline,
  graduationExtendInput,
  graduationUpgradeInput,
  isExtensionPauseActive,
  isInGraduationGraceWindow,
  isOverdueForAlumniTransition,
  MAX_EXTENSION_YEARS,
  parseStudentIdAdmissionYear,
  shouldAutoTransitionStudent,
  signUpInput,
  validateExtensionTargetYear,
} from "./index";

describe("graduation collection & schemas", () => {
  it("registers graduationRequests as an isolated collection", () => {
    expect(COLLECTIONS.graduationRequests).toBe("graduationRequests");
  });

  it("validates upgrade input and rejects mass-assigned fields", () => {
    const valid = graduationUpgradeInput.safeParse({
      finalSemester: "Spring 2026",
      thesisTitle: "Grid-Tied PV Inverter MPPT Control",
      supervisorName: "Dr. Mahbubur Rahman",
      currentPosition: "Junior Engineer",
      currentOrganization: "DESCO",
      declarationConfirmed: true,
    });
    expect(valid.success).toBe(true);

    const massAssigned = graduationUpgradeInput.safeParse({
      finalSemester: "Spring 2026",
      thesisTitle: "Grid-Tied PV Inverter MPPT Control",
      supervisorName: "Dr. Mahbubur Rahman",
      declarationConfirmed: true,
      status: "approved",
      personId: "other-person",
    });
    expect(massAssigned.success).toBe(false);

    const unconfirmed = graduationUpgradeInput.safeParse({
      finalSemester: "Spring 2026",
      thesisTitle: "Grid-Tied PV Inverter MPPT Control",
      supervisorName: "Dr. Mahbubur Rahman",
      declarationConfirmed: false,
    });
    expect(unconfirmed.success).toBe(false);

    const badSemester = graduationUpgradeInput.safeParse({
      finalSemester: "2026",
      thesisTitle: "Grid-Tied PV Inverter MPPT Control",
      supervisorName: "Dr. Mahbubur Rahman",
      declarationConfirmed: true,
    });
    expect(badSemester.success).toBe(false);

    expect(FINAL_SEMESTERS).toContain("Fall");
    expect(
      graduationUpgradeInput.safeParse({
        finalSemester: "Fall 2026",
        thesisTitle: "Grid-Tied PV Inverter MPPT Control",
        supervisorName: "Dr. Mahbubur Rahman",
        declarationConfirmed: true,
      }).success,
    ).toBe(true);

    // signUpInput strips client-supplied requestedGraduationYear so a direct POST cannot spoof it.
    const parsedSignUp = signUpInput.parse({
      displayName: "Test Student",
      requestedRole: "student",
      requestedStudentId: "E221022",
      requestedBatch: "2022",
      requestedGraduationYear: 2099,
    });
    expect("requestedGraduationYear" in parsedSignUp).toBe(false);
  });

  it("validates extend input and rejects mass-assigned fields", () => {
    const ok = graduationExtendInput.safeParse({
      requestedGraduationYear: 2027,
      reason: "Thesis defense scheduled for Spring 2027 due to lab equipment delay.",
    });
    expect(ok.success).toBe(true);

    const shortReason = graduationExtendInput.safeParse({
      requestedGraduationYear: 2027,
      reason: "delay",
    });
    expect(shortReason.success).toBe(false);

    const massAssigned = graduationExtendInput.safeParse({
      requestedGraduationYear: 2027,
      reason: "Thesis defense scheduled for Spring 2027.",
      role: "admin",
    });
    expect(massAssigned.success).toBe(false);
  });
});

describe("getDhakaYear & extension pause deadline", () => {
  it("switches year at midnight Asia/Dhaka (18:00 UTC on Dec 31)", () => {
    expect(getDhakaYear(new Date("2026-12-31T17:59:59.000Z"))).toBe(2026);
    expect(getDhakaYear(new Date("2026-12-31T18:00:00.000Z"))).toBe(2027);
  });

  it("anchors the 60-day extension backstop to Jan 1 Asia/Dhaka of (graduationYear + 1)", () => {
    const deadline = getExtensionPauseDeadline(2026);
    // 2027 is not a leap year: Jan (31) + Feb (28) = 59 days -> 60th day starts March 2 00:00+06:00 = March 1 18:00Z
    expect(deadline.toISOString()).toBe("2027-03-01T18:00:00.000Z");
  });
});

describe("parseStudentIdAdmissionYear & expectedGraduationFromBatch", () => {
  it("does not parse a year from canonical E + 6 digit IDs", () => {
    expect(parseStudentIdAdmissionYear("E112233", 2026)).toBeNull();
    expect(parseStudentIdAdmissionYear("e221022", 2026)).toBeNull();
    expect(parseStudentIdAdmissionYear("E241322", 2026)).toBeNull();
  });

  it("still parses legacy IIUC / hyphenated IDs when present in historical data", () => {
    expect(parseStudentIdAdmissionYear("C221022", 2026)).toBe(2022);
    expect(parseStudentIdAdmissionYear("ET241322", 2026)).toBe(2024);
    expect(parseStudentIdAdmissionYear("EEE231005", 2026)).toBe(2023);
    expect(parseStudentIdAdmissionYear("2019-1-60-042", 2026)).toBe(2019);
    expect(parseStudentIdAdmissionYear("2023/01/042", 2026)).toBe(2023);
  });

  it("rejects out-of-range or unrecognizable Student IDs", () => {
    expect(parseStudentIdAdmissionYear("", 2026)).toBeNull();
    expect(parseStudentIdAdmissionYear("C991022", 2026)).toBe(1999);
    expect(parseStudentIdAdmissionYear("C851022", 2026)).toBeNull(); // 2085 > 2027
    expect(parseStudentIdAdmissionYear("C291022", 2026)).toBeNull(); // 2029 > 2027
    expect(parseStudentIdAdmissionYear("ABCD12", 2026)).toBeNull();
    expect(parseStudentIdAdmissionYear("123456", 2026)).toBeNull();
  });

  it("derives batch + 4 expected graduation year safely (4-digit & 2-digit batch)", () => {
    expect(expectedGraduationFromBatch("2022", 2026)).toBe(2022 + DEFAULT_PROGRAM_YEARS);
    expect(expectedGraduationFromBatch("24", 2026)).toBe(2024 + DEFAULT_PROGRAM_YEARS);
    expect(expectedGraduationFromBatch("54th", 2026)).toBeNull();
    expect(expectedGraduationFromBatch("2099", 2026)).toBeNull();
  });

  it("derives graduation year from Batch (canonical IDs do not encode a year)", () => {
    expect(
      deriveGraduationYearFromSignUp(
        { requestedRole: "student", requestedStudentId: "E221022", requestedBatch: "54th" },
        2026,
      ),
    ).toBeNull();
    expect(
      deriveGraduationYearFromSignUp(
        { requestedRole: "student", requestedStudentId: "E241322", requestedBatch: "24" },
        2026,
      ),
    ).toBe(2028);
    expect(
      deriveGraduationYearFromSignUp(
        { requestedRole: "student", requestedStudentId: "E231042", requestedBatch: "2023" },
        2026,
      ),
    ).toBe(2027);
    expect(
      deriveGraduationYearFromSignUp(
        { requestedRole: "alumni", requestedStudentId: "E181022", requestedBatch: "2022" },
        2026,
      ),
    ).toBe(2022);
    expect(
      deriveGraduationYearFromSignUp(
        { requestedRole: "alumni", requestedStudentId: "E181022", requestedBatch: "48th" },
        2026,
      ),
    ).toBeNull();
    // Legacy IDs still contribute a year when reading historical data.
    expect(
      deriveGraduationYearFromSignUp(
        { requestedRole: "student", requestedStudentId: "C221022", requestedBatch: "54th" },
        2026,
      ),
    ).toBe(2026);
  });
});

describe("transition eligibility & fixed 60-day extension pause", () => {
  const jan15_2027 = new Date("2027-01-15T06:00:00.000Z");
  const mar05_2027 = new Date("2027-03-05T06:00:00.000Z");
  const jun15_2026 = new Date("2026-06-15T06:00:00.000Z");

  it("shows grace banner during graduation year without auto-transitioning early", () => {
    const senior = { type: "student", graduationYear: 2026 };
    expect(isInGraduationGraceWindow(senior, jun15_2026)).toBe(true);
    expect(isOverdueForAlumniTransition(senior, jun15_2026)).toBe(false);
    expect(shouldAutoTransitionStudent(senior, null, jun15_2026)).toBe(false);
  });

  it("never transitions non-students or students with null graduationYear", () => {
    expect(
      shouldAutoTransitionStudent({ type: "student", graduationYear: null }, null, jan15_2027),
    ).toBe(false);
    expect(
      shouldAutoTransitionStudent({ type: "alumni", graduationYear: 2024 }, null, jan15_2027),
    ).toBe(false);
    expect(
      shouldAutoTransitionStudent({ type: "teacher", graduationYear: 2010 }, null, jan15_2027),
    ).toBe(false);
  });

  it("auto-transitions overdue students when no active extension pause exists", () => {
    const grad2026 = { type: "student", graduationYear: 2026 };
    expect(shouldAutoTransitionStudent(grad2026, null, jan15_2027)).toBe(true);
    expect(
      shouldAutoTransitionStudent(
        grad2026,
        { kind: "upgrade", status: "pending", currentGraduationYear: 2026 },
        jan15_2027,
      ),
    ).toBe(true);
    expect(
      shouldAutoTransitionStudent(
        grad2026,
        { kind: "extend", status: "rejected", currentGraduationYear: 2026 },
        jan15_2027,
      ),
    ).toBe(true);
  });

  it("pauses auto-transition for a pending extend request only until the fixed 60-day deadline", () => {
    const grad2026 = { type: "student", graduationYear: 2026 };
    const pendingExtend = {
      kind: "extend" as const,
      status: "pending" as const,
      currentGraduationYear: 2026,
    };

    expect(isExtensionPauseActive(2026, pendingExtend, jan15_2027)).toBe(true);
    expect(shouldAutoTransitionStudent(grad2026, pendingExtend, jan15_2027)).toBe(false);

    // After March 2, 2027 (60 days past Jan 1 2027 Asia/Dhaka), pause expires even if still pending
    expect(isExtensionPauseActive(2026, pendingExtend, mar05_2027)).toBe(false);
    expect(shouldAutoTransitionStudent(grad2026, pendingExtend, mar05_2027)).toBe(true);

    // Stale extension from a previous graduation year does NOT pause a later cycle
    expect(
      isExtensionPauseActive(
        2026,
        { kind: "extend", status: "pending", currentGraduationYear: 2025 },
        jan15_2027,
      ),
    ).toBe(false);
  });
});

describe("canSubmitGraduationRequest & validateExtensionTargetYear", () => {
  const nov2026 = new Date("2026-11-29T12:00:00.000Z");

  it("blocks non-students, null graduationYear, and premature (future-year) students", () => {
    expect(
      canSubmitGraduationRequest({ type: "alumni", graduationYear: 2026 }, null, "upgrade", nov2026)
        .allowed,
    ).toBe(false);
    expect(
      canSubmitGraduationRequest({ type: "student", graduationYear: null }, null, "extend", nov2026)
        .allowed,
    ).toBe(false);
    expect(
      canSubmitGraduationRequest(
        { type: "student", graduationYear: 2028 },
        null,
        "upgrade",
        nov2026,
      ).allowed,
    ).toBe(false);
  });

  it("blocks duplicate pending requests and post-rejection extension re-submissions", () => {
    const senior = { type: "student", graduationYear: 2026 };
    expect(
      canSubmitGraduationRequest(
        senior,
        { kind: "extend", status: "pending", currentGraduationYear: 2026 },
        "upgrade",
        nov2026,
      ).allowed,
    ).toBe(false);

    // Rejected extension blocks another extension for the same year (prevents pause-loop abuse)
    expect(
      canSubmitGraduationRequest(
        senior,
        { kind: "extend", status: "rejected", currentGraduationYear: 2026 },
        "extend",
        nov2026,
      ).allowed,
    ).toBe(false);

    // Rejected extension still allows submitting an upgrade request
    expect(
      canSubmitGraduationRequest(
        senior,
        { kind: "extend", status: "rejected", currentGraduationYear: 2026 },
        "upgrade",
        nov2026,
      ).allowed,
    ).toBe(true);

    // Sticky rejectedExtensionYear blocks re-submitting an extension even after a later rejected upgrade.
    expect(
      canSubmitGraduationRequest(
        senior,
        {
          kind: "upgrade",
          status: "rejected",
          currentGraduationYear: 2026,
          rejectedExtensionYear: 2026,
        },
        "extend",
        nov2026,
      ).allowed,
    ).toBe(false);

    // Rejected upgrade allows re-submitting upgrade with corrected details
    expect(
      canSubmitGraduationRequest(
        senior,
        { kind: "upgrade", status: "rejected", currentGraduationYear: 2026 },
        "upgrade",
        nov2026,
      ).allowed,
    ).toBe(true);
  });

  it("enforces +1..+3 extension year caps", () => {
    expect(validateExtensionTargetYear(2026, 2026, nov2026).ok).toBe(false);
    expect(validateExtensionTargetYear(2026, 2027, nov2026).ok).toBe(true);
    expect(validateExtensionTargetYear(2026, 2026 + MAX_EXTENSION_YEARS, nov2026).ok).toBe(true);
    expect(validateExtensionTargetYear(2026, 2026 + MAX_EXTENSION_YEARS + 1, nov2026).ok).toBe(
      false,
    );
  });
});

describe("signUpInput Student ID format", () => {
  it("accepts E + 6 digits (case-insensitive) with any batch", () => {
    for (const [requestedStudentId, requestedBatch] of [
      ["E112233", "2024"],
      ["e112233", "24"],
      ["E221022", "2022"],
      ["E241322", "54th"],
    ] as const) {
      const res = signUpInput.safeParse({
        displayName: "Test Student",
        requestedRole: "student",
        requestedStudentId,
        requestedBatch,
      });
      expect(res.success, `${requestedStudentId} + ${requestedBatch}`).toBe(true);
    }
  });

  it("accepts legacy and free-form Student IDs without format restrictions", () => {
    for (const requestedStudentId of [
      "C221022",
      "ET241322",
      "2019-1-60-042",
      "E11223",
      "E1122334",
      "A112233",
      "112233",
      "E11223A",
    ]) {
      const res = signUpInput.safeParse({
        displayName: "Test Student",
        requestedRole: "student",
        requestedStudentId,
        requestedBatch: "2024",
      });
      expect(res.success, requestedStudentId).toBe(true);
    }

    const tooLong = signUpInput.safeParse({
      displayName: "Test Student",
      requestedRole: "student",
      requestedStudentId: "E".repeat(41),
      requestedBatch: "2024",
    });
    expect(tooLong.success).toBe(false);
    if (!tooLong.success) {
      expect(tooLong.error.issues.some((i) => i.path.join(".") === "requestedStudentId")).toBe(
        true,
      );
    }
  });

  it("allows optional empty ID and alumni with a graduation year", () => {
    for (const extra of [
      { requestedStudentId: "" },
      { requestedStudentId: "", requestedBatch: "" },
      { requestedStudentId: "E221022" },
      { requestedStudentId: "", requestedBatch: "2022" },
      { requestedStudentId: "E221022", requestedBatch: "54th" },
    ]) {
      expect(
        signUpInput.safeParse({
          displayName: "Test Student",
          requestedRole: "student",
          ...extra,
        }).success,
      ).toBe(true);
    }
    expect(
      signUpInput.safeParse({
        displayName: "Alumni Member",
        requestedRole: "alumni",
        requestedStudentId: "E171022",
        requestedBatch: "2021",
      }).success,
    ).toBe(true);
  });
});
