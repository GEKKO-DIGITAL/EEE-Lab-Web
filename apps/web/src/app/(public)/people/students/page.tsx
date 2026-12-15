import type { Metadata } from "next";

import { PeoplePage } from "@/features/people/components/people-page";
import { buildPageMetadata } from "@/lib/seo";

export const metadata: Metadata = buildPageMetadata({
  title: "Running Students",
  description:
    "Current thesis students and student researchers at the Materials Research and Simulation Lab (MRSL), Department of EEE, IIUC, organized by supervisor and batch.",
  path: "/people/students",
});

// The default view is static and CDN-cached. Filter and search URLs (?batch=, ?view=, …) are
// rewritten to /v/people/students in next.config.ts, so only real filter use renders per request.
export const revalidate = 3600;

export default function StudentsPage() {
  return <PeoplePage segment="students" />;
}
