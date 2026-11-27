import type { Metadata } from "next";
import { Suspense } from "react";

import { Container, PageHeader } from "@/components/shared/page-header";
import { SearchResults } from "@/features/search/components/search-results";

export const metadata: Metadata = { title: "Search", robots: { index: false } };

export default function SearchPage() {
  return (
    <Container className="flex flex-col gap-8 py-10 sm:py-14" size="lg">
      <PageHeader
        eyebrow="Find anything"
        title="Search"
        description="People, publications, events, news, projects and research areas in one place."
      />
      <Suspense>
        <SearchResults />
      </Suspense>
    </Container>
  );
}
