import type { Metadata } from "next";

import { PeoplePage } from "@/features/people/components/people-page";

export const metadata: Metadata = {
  title: "Students",
  description: "Current students of the department by batch.",
};

export default async function StudentsPage({
  searchParams,
}: {
  searchParams: Promise<{ view?: string }>;
}) {
  const { view } = await searchParams;
  return <PeoplePage segment="students" view={view} />;
}
