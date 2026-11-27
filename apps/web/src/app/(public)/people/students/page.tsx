import type { Metadata } from "next";

import { PeoplePage } from "@/features/people/components/people-page";

export const metadata: Metadata = {
  title: "Students",
  description: "Current students of the department by batch.",
};

export default function StudentsPage() {
  return <PeoplePage segment="students" />;
}
