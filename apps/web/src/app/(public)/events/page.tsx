import { DEFAULT_PAGE_SIZE } from "@eee/schemas";
import type { Metadata } from "next";

import { Container, PageHeader } from "@/components/shared/page-header";
import { EventsBrowser } from "@/features/events/components/events-browser";
import { listEvents } from "@/features/events/events.repo";

export const metadata: Metadata = {
  title: "Events",
  description: "Seminars, workshops, competitions and reunions hosted by the department.",
};
export const revalidate = 300;

export default async function EventsPage() {
  const initialPage = await listEvents({ scope: "upcoming", limit: DEFAULT_PAGE_SIZE });
  return (
    <Container className="flex flex-col gap-8 py-10 sm:py-14">
      <PageHeader
        eyebrow="Community"
        title="Events"
        description="Seminars, workshops, competitions and reunions. Members can register from their portal."
      />
      <EventsBrowser initialPage={initialPage} />
    </Container>
  );
}
