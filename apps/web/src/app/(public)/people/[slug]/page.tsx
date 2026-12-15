import { anonymousViewer } from "@/lib/routes/viewer-source";
import {
  generateMetadata as metadataFor,
  renderPersonPage,
  type Props,
} from "@/features/people/routes/person-page";

// Anonymous visitors get this ISR page from the CDN; signed-in requests are rewritten to
// /v/people/[slug] (see next.config.ts), which renders per request with the session.
export const revalidate = 3600;

export function generateStaticParams() {
  return [];
}

export function generateMetadata(props: Props) {
  return metadataFor(props, anonymousViewer);
}

export default function Page(props: Props) {
  return renderPersonPage(props, anonymousViewer);
}
