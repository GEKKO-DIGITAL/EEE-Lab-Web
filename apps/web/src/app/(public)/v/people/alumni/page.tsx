import type { Metadata } from "next";

import { PeoplePage } from "@/features/people/components/people-page";
import { buildPageMetadata } from "@/lib/seo";

export const metadata: Metadata = buildPageMetadata({
  title: "Alumni",
  description:
    "Graduates of the Materials Research and Simulation Lab (MRSL), Department of EEE, IIUC pursuing PhD, Master's, and engineering careers worldwide.",
  path: "/people/alumni",
});

// Filtered / searchable view of /people/alumni, reached only through the query rewrite in next.config.ts.
export const dynamic = "force-dynamic";

export default async function AlumniPage({
  searchParams,
}: {
  searchParams: Promise<{ view?: string; batch?: string; gender?: string; country?: string }>;
}) {
  const { view, batch, gender, country } = await searchParams;
  return (
    <PeoplePage segment="alumni" view={view} batch={batch} gender={gender} country={country} />
  );
}
