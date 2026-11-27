/**
 * Shared bootstrap for CLI scripts (run with `tsx --conditions=react-server`
 * so `server-only` modules resolve to no-ops outside Next.js).
 */
import { cert, getApps, initializeApp } from "firebase-admin/app";
import { getAuth } from "firebase-admin/auth";
import { getFirestore } from "firebase-admin/firestore";

export function initAdmin() {
  if (getApps().length === 0) {
    const projectId =
      process.env.FIREBASE_PROJECT_ID ?? process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID;
    const b64 = process.env.FIREBASE_SERVICE_ACCOUNT_BASE64;
    if (b64) {
      const json = JSON.parse(Buffer.from(b64, "base64").toString("utf8"));
      initializeApp({ credential: cert(json), projectId: json.project_id ?? projectId });
    } else {
      initializeApp({ projectId });
    }
  }
  const firestore = getFirestore();
  firestore.settings({ ignoreUndefinedProperties: true });
  return { auth: getAuth(), firestore };
}

export function arg(name: string): string | undefined {
  const i = process.argv.indexOf(`--${name}`);
  if (i === -1) return undefined;
  return process.argv[i + 1] ?? "true";
}

export function hasFlag(name: string) {
  return process.argv.includes(`--${name}`);
}

export function requireConfirm(message: string) {
  if (hasFlag("yes")) return;
  console.error(`\n${message}\nRe-run with --yes to confirm.\n`);
  process.exit(1);
}
