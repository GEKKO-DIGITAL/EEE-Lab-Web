import type { Metadata } from "next";

import { PeoplePage } from "@/features/people/components/people-page";
import { buildPageMetadata } from "@/lib/seo";

export const revalidate = 3600;

export const metadata: Metadata = buildPageMetadata({
  title: "Supervisors",
  description:
    "Faculty supervisors and Joint Directors leading computational and materials research at the Materials Research and Simulation Lab (MRSL), Department of EEE, IIUC.",
  path: "/people/teachers",
});

export default function TeachersPage() {
  return <PeoplePage segment="teachers" />;
}
