import { DEFAULT_PAGE_SIZE } from "@eee/schemas";
import type { Metadata } from "next";

import { Container, PageHeader } from "@/components/shared/page-header";
import { EventsBrowser } from "@/features/events/components/events-browser";
import { listEvents } from "@/features/events/events.repo";
import { PrerenderedQueryList } from "@/components/shared/prerendered-query-list";
import { buildPageMetadata } from "@/lib/seo";

export const metadata: Metadata = buildPageMetadata({
  title: "Events",
  description:
    "Seminars, workshops, conferences, talks, and lab sessions hosted by the Materials Research and Simulation Lab (MRSL), Department of EEE, IIUC.",
  path: "/events",
});
export const revalidate = 600;

export default async function EventsPage() {
  const initialPage = await listEvents({ scope: "upcoming", limit: DEFAULT_PAGE_SIZE });
  return (
    <Container className="flex flex-col gap-8 py-10 sm:py-14">
      <PageHeader
        eyebrow="Community"
        title="Events"
        description="Seminars, workshops, competitions and reunions. Members can register from their portal."
      />
      <PrerenderedQueryList>
        <EventsBrowser initialPage={initialPage} />
      </PrerenderedQueryList>
    </Container>
  );
}
