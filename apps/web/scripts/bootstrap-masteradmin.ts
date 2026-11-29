/**
 * Promote (or create) the first masteradmin. Run once per project.
 *
 *   pnpm bootstrap:masteradmin --email head@dept.edu --yes
 *   # or set MASTERADMIN_EMAIL in .env.local and omit --email
 *
 * - Creates the Firebase Auth user if missing (password reset link is printed).
 * - Writes/updates `users/{uid}` with role=masteradmin, status=active.
 * - Sets custom claims so Functions / rules can trust the role.
 */
import type { User } from "@eee/schemas";

import { arg, initAdmin, requireConfirm } from "./_admin";

async function main() {
  const email = (arg("email") ?? process.env.MASTERADMIN_EMAIL)?.toLowerCase();
  if (!email) {
    console.error("Provide --email <address> or set MASTERADMIN_EMAIL.");
    process.exit(1);
  }
  requireConfirm(
    `About to make ${email} a masteradmin on ${process.env.FIREBASE_PROJECT_ID ?? process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID ?? "(ADC default)"}.`,
  );

  const { auth, firestore } = initAdmin();

  let record = await auth.getUserByEmail(email).catch(() => null);
  let created = false;
  if (!record) {
    record = await auth.createUser({
      email,
      emailVerified: false,
      displayName: arg("name") ?? email.split("@")[0],
    });
    created = true;
  }

  const ref = firestore.collection("users").doc(record.uid);
  const snap = await ref.get();
  const now = new Date().toISOString();
  const existing = snap.exists ? (snap.data() as User) : null;
  const user: User = {
    uid: record.uid,
    tenantId: "eee",
    email,
    emailVerified: record.emailVerified,
    displayName: existing?.displayName ?? record.displayName ?? email,
    photoURL: existing?.photoURL ?? record.photoURL ?? null,
    role: "masteradmin",
    status: "active",
    personId: existing?.personId ?? null,
    providers: existing?.providers ?? ["password"],
    requestedRole: null,
    requestedStudentId: null,
    requestedBatch: null,
    requestedGraduationYear: null,
    note: existing?.note ?? null,
    proof: existing?.proof ?? null,
    sessionVersion: (existing?.sessionVersion ?? 0) + 1,
    lastLoginAt: existing?.lastLoginAt ?? null,
    approvedAt: now,
    approvedBy: "bootstrap",
    createdAt: existing?.createdAt ?? now,
    updatedAt: now,
  };
  await ref.set({ ...user, id: record.uid }, { merge: true });
  await auth.setCustomUserClaims(record.uid, {
    role: "masteradmin",
    status: "active",
    tenantId: "eee",
    personId: user.personId,
  });

  console.info(
    `[bootstrap] ${email} is now masteradmin (${created ? "new auth user" : "existing auth user"}).`,
  );
  if (created) {
    const link = await auth.generatePasswordResetLink(email).catch(() => null);
    if (link) console.info(`[bootstrap] Set a password via:\n${link}`);
    else console.info("[bootstrap] Use 'Forgot password' on the sign-in page to set a password.");
  }
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
