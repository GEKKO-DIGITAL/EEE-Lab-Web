import type { Metadata } from "next";
import { Suspense } from "react";

import { Container, PageHeader } from "@/components/shared/page-header";
import { RowListSkeleton } from "@/components/shared/skeletons";
import { Skeleton } from "@/components/ui/skeleton";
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
      <Suspense
        fallback={
          <div className="flex flex-col gap-6">
            <Skeleton className="h-10 w-full max-w-2xl" />
            <div className="flex flex-wrap gap-2">
              {Array.from({ length: 5 }, (_, i) => (
                <Skeleton key={i} className="h-8 w-20 rounded-full" />
              ))}
            </div>
            <RowListSkeleton count={6} />
          </div>
        }
      >
        <SearchResults />
      </Suspense>
    </Container>
  );
}
