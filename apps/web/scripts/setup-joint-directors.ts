/**
 * Provision (or update) the two MRSL Joint Director admin accounts and link each one
 * to its own directory profile (`mrsl-dr-md-zahid-hasan` and `mrsl-md-rasheduzzaman`).
 *
 *   pnpm --filter @eee/web setup:directors \
 *     --zahid zahid@iiuc.ac.bd \
 *     --rasheduzzaman rasheduzzaman@iiuc.ac.bd \
 *     --out ../../secrets/joint-director-accounts.md --yes
 *
 * - Both accounts get `role: "admin"` and full portal administration access.
 * - Each account is linked exclusively to its own `people/{id}` profile so each Joint
 *   Director can edit their own profile while peer-admin guards prevent either from
 *   modifying the other's profile or account.
 * - Idempotent: safe to re-run; only generates a fresh password when creating a new
 *   Auth user or when `--reset-passwords` is passed.
 */
import { randomBytes } from "node:crypto";
import { writeFileSync } from "node:fs";
import { resolve } from "node:path";

import { COLLECTIONS, type Person, type User } from "@eee/schemas";
import { personToSearchDoc } from "@eee/search";

import { buildMrslPeople } from "../src/lib/mrsl/build-members";
import { arg, hasFlag, initAdmin, requireConfirm } from "./_admin";

type DirectorSpec = {
  flag: "zahid" | "rasheduzzaman";
  personId: string;
  fullName: string;
};

const DIRECTORS: readonly DirectorSpec[] = [
  {
    flag: "zahid",
    personId: "mrsl-dr-md-zahid-hasan",
    fullName: "Dr. Md. Zahid Hasan",
  },
  {
    flag: "rasheduzzaman",
    personId: "mrsl-md-rasheduzzaman",
    fullName: "Md. Rasheduzzaman",
  },
];

function generatePassword(): string {
  const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789";
  const bytes = randomBytes(14);
  const body = [...bytes].map((b) => alphabet[b % alphabet.length]).join("");
  return `${body}#${(bytes[0]! % 8) + 2}`;
}

async function main() {
  const zahidEmail = arg("zahid")?.trim().toLowerCase();
  const rashedEmail = arg("rasheduzzaman")?.trim().toLowerCase();
  if (!zahidEmail && !rashedEmail) {
    console.error("Provide at least one of --zahid <email> or --rasheduzzaman <email> (or both).");
    process.exit(1);
  }
  if (zahidEmail && rashedEmail && zahidEmail === rashedEmail) {
    console.error("Both Joint Directors must have distinct email addresses.");
    process.exit(1);
  }

  const resetPasswords = hasFlag("reset-passwords");
  const outPath = arg("out");
  const targets = DIRECTORS.map((spec) => ({
    ...spec,
    email: spec.flag === "zahid" ? zahidEmail : rashedEmail,
  })).filter((t): t is DirectorSpec & { email: string } => Boolean(t.email));

  const projectId =
    process.env.FIREBASE_PROJECT_ID ?? process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID ?? "(default)";
  requireConfirm(
    `About to provision ${targets.length} Joint Director admin account(s) on ${projectId}: ${targets.map((t) => `${t.fullName} <${t.email}>`).join(", ")}.`,
  );

  const { auth, firestore } = initAdmin();
  const now = new Date().toISOString();
  const seededById = new Map(buildMrslPeople(now).map((p) => [p.id, p]));
  const rows: Array<{
    fullName: string;
    email: string;
    personId: string;
    passwordNote: string;
  }> = [];

  for (const target of targets) {
    const personRef = firestore.collection(COLLECTIONS.people).doc(target.personId);
    const personSnap = await personRef.get();
    const person = personSnap.exists
      ? (personSnap.data() as Person)
      : seededById.get(target.personId);
    if (!person) {
      throw new Error(`Unknown Joint Director profile id "${target.personId}".`);
    }

    let authUser = await auth.getUserByEmail(target.email).catch(() => null);
    let generatedPassword: string | null = null;
    if (!authUser) {
      generatedPassword = generatePassword();
      authUser = await auth.createUser({
        email: target.email,
        emailVerified: true,
        password: generatedPassword,
        displayName: target.fullName,
      });
    } else if (resetPasswords) {
      generatedPassword = generatePassword();
      authUser = await auth.updateUser(authUser.uid, {
        password: generatedPassword,
        displayName: target.fullName,
        emailVerified: true,
      });
    } else if (authUser.displayName !== target.fullName) {
      authUser = await auth.updateUser(authUser.uid, { displayName: target.fullName });
    }

    // If a different user previously held this profile link, clear that stale pointer.
    if (person.userUid && person.userUid !== authUser.uid) {
      await firestore
        .collection(COLLECTIONS.users)
        .doc(person.userUid)
        .set({ personId: null, updatedAt: now }, { merge: true });
    }

    const userRef = firestore.collection(COLLECTIONS.users).doc(authUser.uid);
    const existingSnap = await userRef.get();
    const existing = existingSnap.exists ? (existingSnap.data() as User) : null;

    const userDoc: User = {
      uid: authUser.uid,
      tenantId: "eee",
      email: target.email,
      emailVerified: true,
      displayName: target.fullName,
      photoURL: existing?.photoURL ?? authUser.photoURL ?? null,
      role: "admin",
      status: "active",
      personId: target.personId,
      providers: Array.from(
        new Set([...(existing?.providers ?? []), "password"]),
      ) as User["providers"],
      requestedRole: null,
      requestedStudentId: null,
      requestedBatch: null,
      requestedGraduationYear: null,
      note: existing?.note ?? null,
      proof: null,
      sessionVersion: (existing?.sessionVersion ?? 0) + 1,
      lastLoginAt: existing?.lastLoginAt ?? null,
      approvedAt: existing?.approvedAt ?? now,
      approvedBy: existing?.approvedBy ?? "setup-joint-directors",
      createdAt: existing?.createdAt ?? now,
      updatedAt: now,
    };

    const claimEmails = Array.from(
      new Set([...(person.claimEmails ?? []), target.email.toLowerCase()]),
    );

    const nextPerson: Person = {
      ...person,
      photoPath: person.photoPath?.startsWith("/people/") ? null : (person.photoPath ?? null),
      userUid: authUser.uid,
      claimEmails,
      updatedAt: now,
    };

    const batch = firestore.batch();
    batch.set(userRef, { ...userDoc, id: authUser.uid }, { merge: true });
    if (personSnap.exists) {
      batch.set(
        personRef,
        {
          userUid: authUser.uid,
          claimEmails,
          photoPath: nextPerson.photoPath,
          updatedAt: now,
        },
        { merge: true },
      );
    } else {
      batch.set(personRef, nextPerson);
    }
    const searchDoc = personToSearchDoc(nextPerson, now);
    if (searchDoc) {
      batch.set(firestore.collection(COLLECTIONS.searchDocs).doc(searchDoc.id), searchDoc);
    }
    await batch.commit();

    await auth.setCustomUserClaims(authUser.uid, {
      role: "admin",
      status: "active",
      tenantId: "eee",
      personId: target.personId,
    });

    console.info(
      `[setup-directors] ${target.fullName} <${target.email}> -> admin linked to ${target.personId}`,
    );

    rows.push({
      fullName: target.fullName,
      email: target.email,
      personId: target.personId,
      passwordNote: generatedPassword
        ? `\`${generatedPassword}\``
        : "(unchanged — existing password or Google sign-in)",
    });
  }

  if (outPath) {
    const abs = resolve(outPath);
    const lines = [
      "# MRSL Joint Director Admin Accounts",
      "",
      `Firebase project: \`${projectId}\` · Provisioned: ${now}`,
      "",
      "Keep this file inside the gitignored `secrets/` folder. Share each password privately with its owner.",
      "",
      "| Director | Email | Password | Role | Linked profile |",
      "| --- | --- | --- | --- | --- |",
      ...rows.map(
        (r) => `| ${r.fullName} | ${r.email} | ${r.passwordNote} | admin | \`${r.personId}\` |`,
      ),
      "",
    ];
    writeFileSync(abs, lines.join("\n"), "utf8");
    console.info(`[setup-directors] wrote summary to ${outPath}`);
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
