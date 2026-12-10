"use client";

import { useCallback, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { useQueryClient } from "@tanstack/react-query";

import type { SignUpInput } from "@eee/schemas";

import { exchangeIdToken, friendlyAuthError } from "@/features/auth/client";

type Mode = "sign-in" | "sign-up";

/**
 * Wraps the Firebase client SDK flows (email/password + Google) and the
 * ID-token → session exchange. All errors are translated to user-facing copy.
 */
export function useFirebaseAuth(mode: Mode, opts: { invite?: string } = {}) {
  const router = useRouter();
  const qc = useQueryClient();
  const [busy, setBusy] = useState<null | "email" | "google">(null);
  const [redirecting, setRedirecting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const inFlightRef = useRef(false);

  const finish = useCallback(
    async (idToken: string, signUp?: SignUpInput) => {
      const result = await exchangeIdToken(idToken, signUp, opts.invite);
      if (!result.ok) {
        setError(result.error.description);
        return;
      }
      setRedirecting(true);
      qc.clear();
      router.replace(result.data.redirectTo);
      router.refresh();
    },
    [router, qc, opts.invite],
  );

  const withEmail = useCallback(
    async (
      email: string,
      password: string,
      signUp?: SignUpInput,
      options: { mode?: Mode; displayName?: string } = {},
    ) => {
      if (inFlightRef.current) return;
      inFlightRef.current = true;
      const effective = options.mode ?? mode;
      setBusy("email");
      setError(null);
      try {
        const { getFirebaseAuth } = await import("@/lib/firebase/client");
        const { createUserWithEmailAndPassword, signInWithEmailAndPassword, updateProfile } =
          await import("firebase/auth");
        const auth = getFirebaseAuth();
        const cred =
          effective === "sign-up"
            ? await createUserWithEmailAndPassword(auth, email, password)
            : await signInWithEmailAndPassword(auth, email, password);
        const displayName = options.displayName ?? signUp?.displayName;
        if (effective === "sign-up" && displayName) await updateProfile(cred.user, { displayName });
        await finish(await cred.user.getIdToken(true), signUp);
      } catch (e) {
        setError(friendlyAuthError((e as { code?: string })?.code));
      } finally {
        inFlightRef.current = false;
        setBusy(null);
      }
    },
    [finish, mode],
  );

  const withGoogle = useCallback(
    async (signUp?: SignUpInput) => {
      if (inFlightRef.current) return;
      inFlightRef.current = true;
      setBusy("google");
      setError(null);
      try {
        const { getFirebaseAuth, googleProvider } = await import("@/lib/firebase/client");
        const { signInWithPopup } = await import("firebase/auth");
        const cred = await signInWithPopup(getFirebaseAuth(), googleProvider);
        await finish(await cred.user.getIdToken(true), signUp);
      } catch (e) {
        setError(friendlyAuthError((e as { code?: string })?.code));
      } finally {
        inFlightRef.current = false;
        setBusy(null);
      }
    },
    [finish],
  );

  return { busy, redirecting, error, setError, withEmail, withGoogle };
}
