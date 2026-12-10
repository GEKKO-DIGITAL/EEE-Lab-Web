import type { Metadata } from "next";

import { PeoplePage } from "@/features/people/components/people-page";

export const revalidate = 1800;

export const metadata: Metadata = {
  title: "Supervisors",
  description: "The faculty who direct and supervise work in the lab.",
};

export default function TeachersPage() {
  return <PeoplePage segment="teachers" />;
}
