import type { Metadata } from "next";

import { PeoplePage } from "@/features/people/components/people-page";
import { buildPageMetadata } from "@/lib/seo";

export const metadata: Metadata = buildPageMetadata({
  title: "Mentors",
  description:
    "Senior alumni who mentor students of the Materials Research and Simulation Lab (MRSL), Department of EEE, IIUC in research, thesis work and graduate study.",
  path: "/people/mentors",
});

// The default view is static and CDN-cached. Filter and search URLs (?batch=, ?view=, …) are
// rewritten to /v/people/mentors in next.config.ts, so only real filter use renders per request.
export const revalidate = 3600;

export default function MentorsPage() {
  return <PeoplePage segment="mentors" />;
}
