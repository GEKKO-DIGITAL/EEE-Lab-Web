import type { Metadata } from "next";

import { PeoplePage } from "@/features/people/components/people-page";
import { buildPageMetadata } from "@/lib/seo";

export const metadata: Metadata = buildPageMetadata({
  title: "Mentors",
  description:
    "Senior alumni who mentor students of the Materials Research and Simulation Lab (MRSL), Department of EEE, IIUC in research, thesis work and graduate study.",
  path: "/people/mentors",
});

// Filtered / searchable view of /people/mentors, reached only through the query rewrite in next.config.ts.
export const dynamic = "force-dynamic";

export default async function MentorsPage({
  searchParams,
}: {
  searchParams: Promise<{ view?: string; gender?: string; country?: string }>;
}) {
  const { view, gender, country } = await searchParams;
  return <PeoplePage segment="mentors" view={view} gender={gender} country={country} />;
}
