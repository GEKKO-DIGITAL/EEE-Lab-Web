import type { Metadata } from "next";

import { PeoplePage } from "@/features/people/components/people-page";

export const metadata: Metadata = {
  title: "Alumni",
  description: "Graduates of the department and where they are now.",
};

export default function AlumniPage() {
  return <PeoplePage segment="alumni" />;
}
