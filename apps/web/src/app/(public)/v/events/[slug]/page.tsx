import { getViewer } from "@/lib/auth/session";
import {
  generateMetadata as metadataFor,
  renderEventPage,
  type Props,
} from "@/features/events/routes/event-page";

// Signed-in variant of /events/[slug], reached only through the session-cookie rewrite in next.config.ts.
export const dynamic = "force-dynamic";

export function generateMetadata(props: Props) {
  return metadataFor(props);
}

export default function Page(props: Props) {
  return renderEventPage(props, getViewer);
}
