import type { Metadata } from "next";

import { PeoplePage } from "@/features/people/components/people-page";

export const metadata: Metadata = {
  title: "Students",
  description: "Current students of the department by batch.",
};

export default async function StudentsPage({
  searchParams,
}: {
  searchParams: Promise<{ view?: string; batch?: string; gender?: string }>;
}) {
  const { view, batch, gender } = await searchParams;
  return <PeoplePage segment="students" view={view} batch={batch} gender={gender} />;
}
