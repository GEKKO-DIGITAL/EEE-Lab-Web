import { anonymousViewer } from "@/lib/routes/viewer-source";
import {
  generateMetadata as metadataFor,
  renderNewsItemPage,
  type Props,
} from "@/features/news/routes/news-item-page";

// Anonymous visitors get this ISR page from the CDN; signed-in requests are rewritten to
// /v/news/[slug] (see next.config.ts), which renders per request with the session.
export const revalidate = 3600;

export function generateStaticParams() {
  return [];
}

export function generateMetadata(props: Props) {
  return metadataFor(props);
}

export default function Page(props: Props) {
  return renderNewsItemPage(props, anonymousViewer);
}
