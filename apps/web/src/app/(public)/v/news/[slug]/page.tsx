import { getViewer } from "@/lib/auth/session";
import {
  generateMetadata as metadataFor,
  renderNewsItemPage,
  type Props,
} from "@/features/news/routes/news-item-page";

// Signed-in variant of /news/[slug], reached only through the session-cookie rewrite in next.config.ts.
export const dynamic = "force-dynamic";

export function generateMetadata(props: Props) {
  return metadataFor(props);
}

export default function Page(props: Props) {
  return renderNewsItemPage(props, getViewer);
}
