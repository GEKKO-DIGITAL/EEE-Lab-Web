import { getViewer } from "@/lib/auth/session";
import {
  generateMetadata as metadataFor,
  renderPersonPage,
  type Props,
} from "@/features/people/routes/person-page";

// Signed-in variant of /people/[slug], reached only through the session-cookie rewrite in next.config.ts.
export const dynamic = "force-dynamic";

export function generateMetadata(props: Props) {
  return metadataFor(props, getViewer);
}

export default function Page(props: Props) {
  return renderPersonPage(props, getViewer);
}
