import { HomeSkeleton } from "@/components/shared/skeletons";

/**
 * Root fallback of the public site. Every other public route has its own `loading.tsx`, so this
 * one stands in for the home page: on a first visit it is what sits under the intro until the
 * page streams in.
 */
export default function Loading() {
  return <HomeSkeleton />;
}
