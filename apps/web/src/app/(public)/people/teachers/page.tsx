import type { Metadata } from "next";

import { PeoplePage } from "@/features/people/components/people-page";

export const metadata: Metadata = {
  title: "Faculty",
  description: "Professors, lecturers and adjunct faculty of the department.",
};

export default function TeachersPage() {
  return <PeoplePage segment="teachers" />;
}
