import type { Metadata } from "next";

import { PeoplePage } from "@/features/people/components/people-page";
import { buildPageMetadata } from "@/lib/seo";

export const metadata: Metadata = buildPageMetadata({
  title: "Running Students",
  description:
    "Current thesis students and student researchers at the Materials Research and Simulation Lab (MRSL), Department of EEE, IIUC, organized by supervisor and batch.",
  path: "/people/students",
});

// Filtered / searchable view of /people/students, reached only through the query rewrite in next.config.ts.
export const dynamic = "force-dynamic";

export default async function StudentsPage({
  searchParams,
}: {
  searchParams: Promise<{ view?: string; batch?: string; gender?: string; supervisor?: string }>;
}) {
  const { view, batch, gender, supervisor } = await searchParams;
  return (
    <PeoplePage
      segment="students"
      view={view}
      batch={batch}
      gender={gender}
      supervisor={supervisor}
    />
  );
}
