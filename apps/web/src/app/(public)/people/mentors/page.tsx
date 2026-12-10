import type { Metadata } from "next";

import { PeoplePage } from "@/features/people/components/people-page";

export const metadata: Metadata = {
  title: "Mentors",
  description:
    "Senior alumni who mentor MRSL students in research, thesis work and graduate study.",
};

export default async function MentorsPage({
  searchParams,
}: {
  searchParams: Promise<{ view?: string }>;
}) {
  const { view } = await searchParams;
  return <PeoplePage segment="mentors" view={view} />;
}
