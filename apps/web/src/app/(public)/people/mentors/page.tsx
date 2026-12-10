import type { Metadata } from "next";

import { PeoplePage } from "@/features/people/components/people-page";
import { buildPageMetadata } from "@/lib/seo";

export const metadata: Metadata = buildPageMetadata({
  title: "Mentors",
  description:
    "Senior alumni who mentor students of the Materials Research and Simulation Lab (MRSL), Department of EEE, IIUC in research, thesis work and graduate study.",
  path: "/people/mentors",
});

export default async function MentorsPage({
  searchParams,
}: {
  searchParams: Promise<{ view?: string; batch?: string; gender?: string }>;
}) {
  const { view, batch, gender } = await searchParams;
  return <PeoplePage segment="mentors" view={view} batch={batch} gender={gender} />;
}
