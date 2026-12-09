"use client";

import { getApp, getApps, initializeApp, type FirebaseApp } from "firebase/app";
import { connectAuthEmulator, getAuth, GoogleAuthProvider, type Auth } from "firebase/auth";

import { env } from "@/env";

/**
 * Browser Firebase SDK, used for *authentication only*. Firestore is never
 * touched from the browser (Admin SDK on the server). Images/proofs use
 * Supabase Storage on the server only — never a browser Supabase client.
 */
let app: FirebaseApp | undefined;
let auth: Auth | undefined;

export function hasFirebaseClientConfig() {
  return Boolean(env.NEXT_PUBLIC_FIREBASE_API_KEY && env.NEXT_PUBLIC_FIREBASE_PROJECT_ID);
}

export function getFirebaseAuth(): Auth {
  if (auth) return auth;
  app =
    getApps().length > 0
      ? getApp()
      : initializeApp({
          apiKey: env.NEXT_PUBLIC_FIREBASE_API_KEY,
          authDomain: env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN,
          projectId: env.NEXT_PUBLIC_FIREBASE_PROJECT_ID,
          storageBucket: env.NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET,
          messagingSenderId: env.NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID,
          appId: env.NEXT_PUBLIC_FIREBASE_APP_ID,
        });
  auth = getAuth(app);
  if (env.NEXT_PUBLIC_USE_AUTH_EMULATOR && typeof window !== "undefined") {
    connectAuthEmulator(auth, "http://127.0.0.1:9099", { disableWarnings: true });
  }
  return auth;
}

export const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: "select_account" });
