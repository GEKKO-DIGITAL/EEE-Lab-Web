import type { Metadata } from "next";

import { PeoplePage } from "@/features/people/components/people-page";

export const metadata: Metadata = {
  title: "Alumni",
  description: "Graduates of the department and where they are now.",
};

export default async function AlumniPage({
  searchParams,
}: {
  searchParams: Promise<{ view?: string }>;
}) {
  const { view } = await searchParams;
  return <PeoplePage segment="alumni" view={view} />;
}
