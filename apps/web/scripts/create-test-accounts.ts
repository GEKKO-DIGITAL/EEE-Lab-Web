/**
 * Create (or reset) the shared test accounts on the DEV Firebase project.
 *
 *   pnpm test-accounts --out ../../secrets/dev-test-accounts.md --yes
 *
 * - Refuses any project whose id does not end in `-dev` or `-demo`: never run this against production.
 * - Admin gets full access (masteradmin) so the team can check every screen.
 * - Student and alumni each get a hidden test profile, so editing a profile never touches a real
 *   member's page.
 * - Passwords are generated fresh on every run and written only to the `--out` file (keep it in
 *   the gitignored `secrets/` folder); nothing secret is printed.
 */
import { randomBytes } from "node:crypto";
import { writeFileSync } from "node:fs";

import { personSchema, type User } from "@eee/schemas";

import { arg, initAdmin, requireConfirm } from "./_admin";

type Spec = {
  key: string;
  label: string;
  email: string;
  role: User["role"];
  person?: { type: "student" | "alumni"; firstName: string; lastName: string };
};

const SPECS: Spec[] = [
  { key: "admin", label: "Admin (full access)", email: "admin@mrsl-dev.test", role: "masteradmin" },
  {
    key: "student",
    label: "Student",
    email: "student@mrsl-dev.test",
    role: "student",
    person: { type: "student", firstName: "Test", lastName: "Student" },
  },
  {
    key: "alumni",
    label: "Alumni",
    email: "alumni@mrsl-dev.test",
    role: "alumni",
    person: { type: "alumni", firstName: "Test", lastName: "Alumni" },
  },
];

/** 16 characters from an unambiguous alphabet, with at least one digit and one symbol. */
function password(): string {
  const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789";
  const bytes = randomBytes(14);
  const body = [...bytes].map((b) => alphabet[b % alphabet.length]).join("");
  return `${body}#${(bytes[0]! % 8) + 2}`;
}

async function main() {
  const projectId = process.env.FIREBASE_PROJECT_ID ?? process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID;
  if (!projectId || !(projectId.endsWith("-dev") || projectId.endsWith("-demo"))) {
    console.error(
      `Refusing to run: project "${projectId ?? "(unset)"}" is not a -dev or -demo project.`,
    );
    process.exit(1);
  }
  const out = arg("out");
  if (!out) {
    console.error("Provide --out <file> (inside the gitignored secrets/ folder).");
    process.exit(1);
  }
  requireConfirm(`About to create or reset ${SPECS.length} test accounts on ${projectId}.`);

  const { auth, firestore } = initAdmin();
  const now = new Date().toISOString();
  const rows: Array<{ spec: Spec; password: string; profile: string | null }> = [];

  for (const spec of SPECS) {
    const pw = password();
    const existing = await auth.getUserByEmail(spec.email).catch(() => null);
    const record = existing
      ? await auth.updateUser(existing.uid, { password: pw, emailVerified: true, disabled: false })
      : await auth.createUser({
          email: spec.email,
          password: pw,
          emailVerified: true,
          displayName: spec.label,
        });

    let personId: string | null = null;
    if (spec.person) {
      personId = `test-${spec.key}`;
      const fullName = `${spec.person.firstName} ${spec.person.lastName}`;
      const person = personSchema.parse({
        id: personId,
        slug: personId,
        type: spec.person.type,
        firstName: spec.person.firstName,
        lastName: spec.person.lastName,
        fullName,
        firstNameLower: spec.person.firstName.toLowerCase(),
        lastNameLower: spec.person.lastName.toLowerCase(),
        fullNameLower: fullName.toLowerCase(),
        sortName: `${spec.person.lastName} ${spec.person.firstName}`.toLowerCase(),
        visibility: "hidden",
        userUid: record.uid,
        headline: "Test profile for the dev environment. Safe to edit.",
        createdAt: now,
        updatedAt: now,
      });
      await firestore.collection("people").doc(personId).set(person, { merge: true });
    }

    const ref = firestore.collection("users").doc(record.uid);
    const prev = (await ref.get()).data() as User | undefined;
    const user: User = {
      uid: record.uid,
      tenantId: "eee",
      email: spec.email,
      emailVerified: true,
      displayName: spec.label,
      photoURL: null,
      role: spec.role,
      status: "active",
      personId,
      providers: ["password"],
      requestedRole: null,
      requestedStudentId: null,
      requestedBatch: null,
      requestedGraduationYear: null,
      note: "Shared dev test account",
      proof: null,
      sessionVersion: (prev?.sessionVersion ?? 0) + 1,
      lastLoginAt: prev?.lastLoginAt ?? null,
      approvedAt: now,
      approvedBy: "create-test-accounts",
      createdAt: prev?.createdAt ?? now,
      updatedAt: now,
    };
    await ref.set({ ...user, id: record.uid }, { merge: true });
    await auth.setCustomUserClaims(record.uid, {
      role: spec.role,
      status: "active",
      tenantId: "eee",
      personId,
    });
    rows.push({ spec, password: pw, profile: personId });
    console.info(`[test-accounts] ${spec.key}: ready (${spec.role})`);
  }

  const site = process.env.DEV_SITE_URL ?? "https://mrsl-portal-git-dev-qbitkernels.vercel.app";
  const md = [
    "# MRSL dev test accounts",
    "",
    `Dev site: ${site}/sign-in  ·  Firebase project: \`${projectId}\``,
    "",
    `Generated ${now}. Running \`pnpm test-accounts\` again resets these passwords.`,
    "These work on the dev site only. Never reuse them anywhere else.",
    "",
    "| Account | Email | Password | Role | Test profile |",
    "| --- | --- | --- | --- | --- |",
    ...rows.map(
      (r) =>
        `| ${r.spec.label} | ${r.spec.email} | \`${r.password}\` | ${r.spec.role} | ${r.profile ?? "-"} |`,
    ),
    "",
  ].join("\n");
  writeFileSync(out, md, { encoding: "utf8", mode: 0o600 });
  console.info(`[test-accounts] credentials written to ${out}`);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
