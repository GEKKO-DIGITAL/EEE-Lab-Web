import "server-only";

import { cert, getApps, initializeApp, type App } from "firebase-admin/app";
import { getAuth } from "firebase-admin/auth";
import { getFirestore } from "firebase-admin/firestore";
import { getStorage } from "firebase-admin/storage";

import { env } from "@/env";

/**
 * Firebase Admin singleton. All privileged access to Firestore, Auth and
 * Storage goes through here, from server code only (`server-only` guard).
 */
function init(): App {
  const existing = getApps()[0];
  if (existing) return existing;

  const projectId = env.FIREBASE_PROJECT_ID ?? env.NEXT_PUBLIC_FIREBASE_PROJECT_ID;
  const storageBucket = env.FIREBASE_STORAGE_BUCKET ?? env.NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET;

  if (env.FIREBASE_SERVICE_ACCOUNT_BASE64) {
    const json = JSON.parse(
      Buffer.from(env.FIREBASE_SERVICE_ACCOUNT_BASE64, "base64").toString("utf8"),
    );
    return initializeApp({
      credential: cert(json),
      projectId: json.project_id ?? projectId,
      storageBucket,
    });
  }
  // Application Default Credentials (GOOGLE_APPLICATION_CREDENTIALS, Cloud Run, emulators).
  return initializeApp({ projectId, storageBucket });
}

const app = init();

export const adminApp = app;
export const adminAuth = getAuth(app);
export const adminFirestore = getFirestore(app);
export const adminStorage = getStorage(app);

// settings() may run only once per Firestore instance, but this module can be evaluated more than
// once (dev hot reload, or separate server bundles sharing one firebase-admin app).
const g = globalThis as { __mrslFirestoreSettings?: boolean };
if (!g.__mrslFirestoreSettings) {
  try {
    adminFirestore.settings({ ignoreUndefinedProperties: true });
  } catch {
    // Already configured by an earlier evaluation; nothing to do.
  }
  g.__mrslFirestoreSettings = true;
}
