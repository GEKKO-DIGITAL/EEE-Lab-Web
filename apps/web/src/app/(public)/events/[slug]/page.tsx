import { anonymousViewer } from "@/lib/routes/viewer-source";
import {
  generateMetadata as metadataFor,
  renderEventPage,
  type Props,
} from "@/features/events/routes/event-page";

// Anonymous visitors get this ISR page from the CDN; signed-in requests are rewritten to
// /v/events/[slug] (see next.config.ts), which renders per request with the session.
export const revalidate = 900;

export function generateStaticParams() {
  return [];
}

export function generateMetadata(props: Props) {
  return metadataFor(props);
}

export default function Page(props: Props) {
  return renderEventPage(props, anonymousViewer);
}
